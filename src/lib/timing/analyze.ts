// Timing-test analysis (PLAN.md §7): match hits to the rudiment's notes,
// then compute stats, drift, score and a pass/fail.

import type { TimedNote } from '../rudiments/model';
import { linearSlope, matchHits, offsetStats, verdict, type Hand, type Hit, type TimingStats } from './stats';

export interface AnalyzeOptions {
  bpm: number;
  /** Only notes in [scoreFrom, scoreTo) are scored. Audio-clock seconds. */
  scoreFrom: number;
  scoreTo: number;
  /** Wrong-hand hits count as misses instead of being flagged. */
  strictHands?: boolean;
  /** Free pad mapping: hands aren't checked at all. */
  ignoreHands?: boolean;
}

export interface NoteResult {
  time: number;
  slot: number;
  bar: number;
  hand: Hand;
  accent: boolean;
  /** Seconds; null = missed. */
  offset: number | null;
  handOk: boolean | null;
}

export interface TestAnalysis {
  expected: number;
  matched: number;
  misses: number;
  extras: number;
  stickingErrors: number;
  accuracy: number;
  stats: TimingStats;
  perHand: Record<Hand, TimingStats>;
  /** Estimated tempo change over the test, BPM. Positive = sped up. */
  driftBpm: number;
  verdict: string;
  score: number;
  pass: boolean;
  notes: NoteResult[];
}

export const PASS_SCORE = 80;
export const PASS_ACCURACY = 0.95;
export const PASS_MEAN_ABS = 0.015;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** PLAN.md §7.4 first-pass formula. Inputs in seconds. Tune during playtesting. */
export function scoreOf(accuracy: number, meanAbs: number, sd: number, stickingErrors: number): number {
  const absMs = Number.isFinite(meanAbs) ? meanAbs * 1000 : 30;
  const sdMs = Number.isFinite(sd) ? sd * 1000 : 30;
  const s =
    accuracy * 100 -
    clamp(absMs - 5, 0, 30) -
    clamp(sdMs - 8, 0, 30) * 0.7 -
    stickingErrors * 2;
  return Math.round(clamp(s, 0, 100));
}

export function analyzeTest(expected: readonly TimedNote[], hits: readonly Hit[], opts: AnalyzeOptions): TestAnalysis {
  const { bpm, scoreFrom, scoreTo, strictHands = false, ignoreHands = false } = opts;
  // Match against everything (so count-in hits don't spill into the test as
  // extras), then only count what falls inside the scoring window.
  const r = matchHits(expected, hits, { strictHands: strictHands && !ignoreHands });
  const inWindow = (t: number) => t >= scoreFrom && t < scoreTo;

  const byNote = new Map(r.matches.map((m) => [m.noteIndex, m]));
  const notes: NoteResult[] = [];
  expected.forEach((n, i) => {
    if (n.grace || !inWindow(n.time)) return;
    const m = byNote.get(i);
    notes.push({
      time: n.time,
      slot: n.slot,
      bar: n.bar,
      hand: n.hand,
      accent: n.accent,
      offset: m ? m.offset : null,
      handOk: m ? (ignoreHands ? true : m.handOk) : null,
    });
  });

  // Ignore stray hits well outside the window (e.g. still playing after the end).
  const slack = 60 / bpm / 2;
  const extras = r.extras.filter((j) => hits[j].time >= scoreFrom - slack && hits[j].time < scoreTo + slack).length;

  const played = notes.filter((n) => n.offset !== null);
  const offsets = played.map((n) => n.offset!);
  const stickingErrors = played.filter((n) => n.handOk === false).length;
  const accuracy = notes.length ? played.length / notes.length : 0;
  const stats = offsetStats(offsets);

  const perHand = Object.fromEntries(
    (['L', 'R'] as Hand[]).map((h) => [h, offsetStats(played.filter((n) => n.hand === h).map((n) => n.offset!))]),
  ) as Record<Hand, TimingStats>;

  // Offsets growing over time = playing slower than the click.
  const k = played.length >= 4 ? linearSlope(played.map((n) => n.time), offsets) : 0;
  const driftBpm = bpm / (1 + k) - bpm;

  const score = scoreOf(accuracy, stats.meanAbsOffset, stats.stdDev, stickingErrors);
  const pass =
    score >= PASS_SCORE &&
    accuracy >= PASS_ACCURACY &&
    Number.isFinite(stats.meanAbsOffset) &&
    stats.meanAbsOffset <= PASS_MEAN_ABS;

  return {
    expected: notes.length,
    matched: played.length,
    misses: notes.length - played.length,
    extras,
    stickingErrors,
    accuracy,
    stats,
    perHand,
    driftBpm,
    verdict: verdict(stats.meanOffset),
    score,
    pass,
    notes,
  };
}
