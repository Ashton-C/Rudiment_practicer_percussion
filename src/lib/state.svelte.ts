// App state (Svelte 5 runes) and the audio/metronome singletons.

import { AudioEngine, type Voice } from './audio/engine';
import { Metronome } from './audio/metronome';
import { getRudiment, RUDIMENTS } from './rudiments/library';
import { expandRudiment, type Rudiment } from './rudiments/model';
import type { CalibrationResult } from './timing/calibration';
import { nearestGridOffset, type Hand } from './timing/stats';

export type PadId = 'left' | 'right';
export type InputSource = 'keyboard' | 'mouse' | 'touch';
export type HandMapping = 'normal' | 'swapped' | 'free';

export interface StoredCalibration extends CalibrationResult {
  source: InputSource;
  at: string;
}

interface Settings {
  bpm: number;
  beatsPerBar: number;
  subdivision: number;
  metronomeVolume: number;
  padVolume: number;
  pads: Record<PadId, Voice>;
  keys: Record<PadId, string>;
  handMapping: HandMapping;
  calibration: Partial<Record<InputSource, StoredCalibration>>;
  calibrationHistory: StoredCalibration[];
  rudimentId: string;
  /** Silent bars in a timing test (PLAN.md §10.1). */
  testBars: number;
  /** Show early/late feedback while a test is running. */
  liveFeedback: boolean;
  /** Hide the playhead during the silent bars. */
  blindMode: boolean;
  scoreCountIn: boolean;
  /** Wrong-hand hits count as misses. */
  strictSticking: boolean;
  /** Play a sound when a pad is hit. Off = silent pads (Bluetooth, or a real practice pad). */
  padSounds: boolean;
  /** Flash the screen edge on every beat. */
  visualPulse: boolean;
  /** User dismissed the high-latency tip. */
  latencyTipDismissed: boolean;
}

const STORAGE_KEY = 'rudiment-practicer:settings:v1';

const defaults: Settings = {
  bpm: 100,
  beatsPerBar: 4,
  subdivision: 1,
  metronomeVolume: 0.7,
  padVolume: 0.8,
  pads: { left: 'snare', right: 'snare' },
  keys: { left: 'KeyF', right: 'KeyJ' },
  handMapping: 'normal',
  calibration: {},
  calibrationHistory: [],
  rudimentId: RUDIMENTS[0].id,
  testBars: 4,
  liveFeedback: false,
  blindMode: false,
  scoreCountIn: false,
  strictSticking: false,
  padSounds: true,
  visualPulse: false,
  latencyTipDismissed: false,
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = { ...structuredClone(defaults), ...JSON.parse(raw) } as Settings;
      if (!getRudiment(s.rudimentId)) s.rudimentId = defaults.rudimentId;
      return s;
    }
  } catch {
    /* storage unavailable or corrupt: use defaults */
  }
  return structuredClone(defaults);
}

export const settings: Settings = $state(load());

$effect.root(() => {
  $effect(() => {
    const snap = JSON.stringify($state.snapshot(settings));
    try {
      localStorage.setItem(STORAGE_KEY, snap);
    } catch {
      /* ignore */
    }
  });
});

export function currentRudiment(): Rudiment {
  return getRudiment(settings.rudimentId) ?? RUDIMENTS[0];
}

// ---- Audio singletons (created on the first user gesture) ------------------

let engine: AudioEngine | null = null;
let metronome: Metronome | null = null;

export const audio = $state({ ready: false });

export async function initAudio(): Promise<void> {
  if (!engine) {
    engine = new AudioEngine();
    metronome = new Metronome(engine);
  }
  await engine.resume();
  audio.ready = true;
}

/** Above this much output delay, pad sounds feel detached from the hit. */
export const HIGH_LATENCY_MS = 80;

/** Best guess at how late audio reaches the ears, ms: reported latency or a calibration hint. */
export function estimatedOutputLatencyMs(): number {
  const reported = engine ? engine.reportedOutputLatency * 1000 : 0;
  const calibrated = Math.max(0, ...Object.values(settings.calibration).map((c) => c?.offsetMs ?? 0));
  return Math.max(reported, calibrated);
}

export function getEngine(): AudioEngine {
  if (!engine) throw new Error('Audio not initialised');
  return engine;
}

export function getMetronome(): Metronome {
  if (!metronome) throw new Error('Audio not initialised');
  return metronome;
}

// ---- Live transport state, updated by the animation loop -------------------

export const transport = $state({
  running: false,
  /** Integer beat currently sounding (−1 = before start). */
  beat: -1,
  /** Fractional beat position as heard (NaN when stopped). */
  beatPos: NaN,
  /** Audio-clock time "now" as heard. */
  heardNow: 0,
  /** True while calibration, a test or a demo owns the metronome; its controls are disabled. */
  locked: false,
});

// ---- Pads & hit log --------------------------------------------------------

export interface HitRecord {
  id: number;
  pad: PadId;
  hand: Hand;
  source: InputSource;
  /** Audio-clock time of the hit (as-heard frame), uncalibrated. */
  time: number;
  /**
   * Free play: offset to the nearest rudiment note (or click, if the hit is far
   * from any note), before calibration, ms. Null if the metronome is off.
   */
  rawMs: number | null;
  /** Free play: the hand the nearest rudiment note expects. */
  expectedHand: Hand | null;
}

/** Calibration offset for an input source, in seconds (0 if uncalibrated). */
export function calibrationSeconds(source: InputSource): number {
  return (settings.calibration[source]?.offsetMs ?? 0) / 1000;
}

/** rawMs minus the input's *current* calibration, so recalibrating re-scores old hits. */
export function calibratedMs(h: HitRecord): number | null {
  const cal = settings.calibration[h.source];
  return h.rawMs !== null && cal ? h.rawMs - cal.offsetMs : null;
}

export const hitLog = $state({ hits: [] as HitRecord[] });

export type FeedbackLevel = 'neutral' | 'good' | 'warn' | 'bad';

/** Per-pad flash: `n` increments on every hit, `level` colours it. */
export const padFlash = $state({
  left: { n: 0, level: 'neutral' as FeedbackLevel },
  right: { n: 0, level: 'neutral' as FeedbackLevel },
});

export function levelFor(offsetMs: number | null): FeedbackLevel {
  if (offsetMs === null) return 'neutral';
  const a = Math.abs(offsetMs);
  return a < 10 ? 'good' : a < 25 ? 'warn' : 'bad';
}

type HitListener = (hit: HitRecord) => void;
const listeners = new Set<HitListener>();

/** Subscribe to every pad hit (calibration, tests). Returns an unsubscribe fn. */
export function onHit(fn: HitListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Exclusive mode: while active, hits go to listeners only, not to the free-play log. */
export const capture = $state({ active: false });

let nextId = 1;

/** The hand a pad plays. In free mapping it's nominal (the pad's side). */
export function handFor(pad: PadId): Hand {
  const natural = pad === 'left' ? 'L' : 'R';
  if (settings.handMapping !== 'swapped') return natural;
  return natural === 'L' ? 'R' : 'L';
}

export function padFor(hand: Hand): PadId {
  return handFor('left') === hand ? 'left' : 'right';
}

/** Free-play offset: nearest rudiment note when one is close, else nearest click. */
function freePlayOffset(time: number): { rawMs: number | null; expectedHand: Hand | null } {
  const m = metronome!;
  if (!m.running || time < m.startTime - m.clickInterval / 2) return { rawMs: null, expectedHand: null };
  const r = currentRudiment();
  const bpm = m.config.bpm;
  const loop = (60 / bpm) * r.beatsPerBar * 2;
  const k = Math.floor((time - m.startTime) / loop);
  const notes = expandRudiment(r, bpm, m.startTime + (k - 1) * loop, 6).filter((n) => !n.grace);
  let best = notes[0];
  for (const n of notes) if (Math.abs(n.time - time) < Math.abs(best.time - time)) best = n;
  const slot = 60 / bpm / r.subdivision;
  if (best && Math.abs(best.time - time) <= Math.min(0.1, slot / 2)) {
    return { rawMs: (time - best.time) * 1000, expectedHand: best.hand };
  }
  return { rawMs: nearestGridOffset(time, m.startTime, m.clickInterval).offset * 1000, expectedHand: null };
}

/** Called by the input layer with the event's own timestamp. */
export function registerHit(pad: PadId, source: InputSource, eventTimeStamp: number): void {
  if (!engine || !metronome) return;
  if (settings.padSounds) engine.play(settings.pads[pad]);
  engine.sampleClock();

  const time = engine.perfToAudio(eventTimeStamp);
  const free = capture.active ? { rawMs: null, expectedHand: null } : freePlayOffset(time);
  const hit: HitRecord = { id: nextId++, pad, hand: handFor(pad), source, time, ...free };

  padFlash[pad].n++;
  padFlash[pad].level = capture.active ? 'neutral' : levelFor(calibratedMs(hit) ?? hit.rawMs);

  for (const fn of listeners) fn(hit);
  if (!capture.active) {
    hitLog.hits.push(hit);
    if (hitLog.hits.length > 500) hitLog.hits.shift();
  }
}
