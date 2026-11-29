// Timing test (PLAN.md §3.2) and demo playback. Both take over the metronome.

import { saveTest, type TestRecord } from '../db';
import { barDuration, expandRudiment, type Rudiment, type TimedNote } from '../rudiments/model';
import { analyzeTest } from '../timing/analyze';
import type { Hit } from '../timing/stats';
import {
  calibrationSeconds,
  capture,
  getEngine,
  getMetronome,
  levelFor,
  onHit,
  padFlash,
  padFor,
  settings,
  transport,
} from '../state.svelte';

export const COUNT_IN_BARS = 2;

type Phase = 'idle' | 'countin' | 'testing' | 'done' | 'demo';

export const session = $state({
  phase: 'idle' as Phase,
  /** Count-in: bars left. Testing: current bar (1-based). */
  bar: 0,
  beatInBar: 0,
  totalBars: 0,
  /** Live feedback: last hit's offset in ms. */
  lastOffsetMs: null as number | null,
  result: null as TestRecord | null,
  /** Bumps when a result is saved, so history views can refresh. */
  saved: 0,
});

interface Running {
  rudiment: Rudiment;
  start: number;
  bpm: number;
  scoreStart: number;
  end: number;
  expected: TimedNote[];
  hits: Hit[];
  uncalibrated: boolean;
  unsub: () => void;
  /** Demo only: scheduled pad sounds, so Stop can cancel them. */
  scheduled: AudioScheduledSourceNode[];
}

let run: Running | null = null;

function takeOver(r: Rudiment, bpm: number) {
  const m = getMetronome();
  m.stop();
  transport.locked = true;
  m.update({ bpm, beatsPerBar: r.beatsPerBar });
  return m;
}

function release() {
  if (!run) return;
  run.unsub();
  for (const n of run.scheduled) {
    try {
      n.stop();
    } catch {
      /* already stopped */
    }
  }
  getMetronome().stop();
  capture.active = false;
  transport.locked = false;
  run = null;
}

export function startTest(r: Rudiment): void {
  if (run) release();
  const bpm = settings.bpm;
  const m = takeOver(r, bpm);
  capture.active = true;

  const clicksPerBar = r.beatsPerBar * m.config.subdivision;
  const start = m.start(COUNT_IN_BARS * clicksPerBar);
  const bar = barDuration(r, bpm);
  const totalBars = COUNT_IN_BARS + settings.testBars;
  const expected = expandRudiment(r, bpm, start, totalBars);

  run = {
    rudiment: r,
    start,
    bpm,
    scoreStart: start + COUNT_IN_BARS * bar,
    end: start + totalBars * bar,
    expected,
    hits: [],
    uncalibrated: false,
    scheduled: [],
    unsub: onHit((h) => {
      if (!run) return;
      if (!settings.calibration[h.source]) run.uncalibrated = true;
      const time = h.time - calibrationSeconds(h.source);
      run.hits.push({ time, hand: h.hand });

      // Live feedback: offset to the nearest primary note.
      let best: TimedNote | null = null;
      for (const n of run.expected) {
        if (n.grace) continue;
        if (!best || Math.abs(n.time - time) < Math.abs(best.time - time)) best = n;
      }
      const ms = best ? (time - best.time) * 1000 : null;
      const show = settings.liveFeedback || time < run.scoreStart;
      session.lastOffsetMs = show ? ms : null;
      padFlash[h.pad].level = show ? levelFor(ms) : 'neutral';
    }),
  };

  Object.assign(session, {
    phase: 'countin',
    bar: COUNT_IN_BARS,
    beatInBar: 0,
    totalBars: settings.testBars,
    lastOffsetMs: null,
    result: null,
  });
}

export function startDemo(r: Rudiment): void {
  if (run) release();
  const bpm = settings.bpm;
  const m = takeOver(r, bpm);
  const start = m.start();
  const bar = barDuration(r, bpm);
  const engine = getEngine();
  const scheduled: AudioScheduledSourceNode[] = [];
  // One bar of click, then the two pattern bars.
  for (const n of expandRudiment(r, bpm, start + bar, 2)) {
    const velocity = n.grace ? 0.35 : n.accent ? 1 : 0.6;
    scheduled.push(...engine.play(settings.pads[padFor(n.hand)], n.time, velocity));
  }
  run = {
    rudiment: r,
    start,
    bpm,
    scoreStart: start + bar,
    end: start + 3 * bar,
    expected: [],
    hits: [],
    uncalibrated: false,
    scheduled,
    unsub: () => {},
  };
  Object.assign(session, { phase: 'demo', bar: 0, beatInBar: 0, totalBars: 2, result: null });
}

export function cancel(): void {
  release();
  session.phase = 'idle';
  session.lastOffsetMs = null;
}

export function dismissResult(): void {
  session.result = null;
  session.phase = 'idle';
}

/** Called every animation frame with the as-heard audio time. */
export function tickSession(now: number): void {
  if (!run) return;
  const r = run.rudiment;
  const beatDur = 60 / run.bpm;
  const beat = Math.floor((now - run.start) / beatDur);
  session.beatInBar = beat >= 0 ? beat % r.beatsPerBar : 0;
  const barIdx = beat >= 0 ? Math.floor(beat / r.beatsPerBar) : -1;

  if (session.phase === 'demo') {
    session.bar = barIdx; // 0 = count-in bar, 1–2 = pattern
    if (now >= run.end) cancel();
    return;
  }

  if (now < run.scoreStart) {
    session.phase = 'countin';
    session.bar = COUNT_IN_BARS - Math.max(0, barIdx);
  } else {
    if (session.phase === 'countin' && !settings.liveFeedback) session.lastOffsetMs = null;
    session.phase = 'testing';
    session.bar = barIdx - COUNT_IN_BARS + 1;
  }

  // Let the last note's window close before scoring.
  const slot = beatDur / r.subdivision;
  if (now >= run.end + Math.min(0.1, slot / 2) + 0.05) finishTest();
}

function finishTest(): void {
  if (!run) return;
  const { rudiment: r, start, bpm, expected, hits, scoreStart, end, uncalibrated } = run;
  release();

  const analysis = analyzeTest(expected, hits, {
    bpm,
    scoreFrom: settings.scoreCountIn ? start : scoreStart,
    scoreTo: end,
    strictHands: settings.strictSticking,
    ignoreHands: settings.handMapping === 'free',
  });
  // Store times relative to the first click so records are self-contained.
  analysis.notes = analysis.notes.map((n) => ({ ...n, time: n.time - start }));

  const rec: TestRecord = {
    rudimentId: r.id,
    at: new Date().toISOString(),
    bpm,
    countInBars: COUNT_IN_BARS,
    testBars: settings.testBars,
    options: {
      strictSticking: settings.strictSticking,
      freeHands: settings.handMapping === 'free',
      scoreCountIn: settings.scoreCountIn,
      liveFeedback: settings.liveFeedback,
      blindMode: settings.blindMode,
    },
    calibrated: !uncalibrated,
    hits: hits.map((h) => ({ ...h, time: h.time - start })),
    analysis,
  };
  session.result = rec;
  session.phase = 'done';
  session.lastOffsetMs = null;
  void saveTest($state.snapshot(rec) as TestRecord).then(() => session.saved++);
}
