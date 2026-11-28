// Pure timing math. No DOM, no audio. All times are in seconds unless noted.

export type Hand = 'L' | 'R';

export function mean(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/** Sample standard deviation (n − 1). Returns 0 for a single value. */
export function stdDev(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  if (xs.length === 1) return 0;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += (x - m) ** 2;
  return Math.sqrt(s / (xs.length - 1));
}

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Median with outlier rejection via median absolute deviation.
 * Values further than `k` scaled MADs from the median are dropped, then the
 * median of what's left is returned. Used for latency calibration.
 */
export function robustMedian(
  xs: readonly number[],
  k = 3,
): { median: number; kept: number[]; rejected: number[] } {
  if (xs.length === 0) return { median: NaN, kept: [], rejected: [] };
  const m = median(xs);
  // 1.4826 scales MAD to match std dev for normal data.
  const mad = 1.4826 * median(xs.map((x) => Math.abs(x - m)));
  // Floor the threshold so a very tight set doesn't reject sub-ms noise.
  const limit = Math.max(k * mad, 0.002);
  const kept: number[] = [];
  const rejected: number[] = [];
  for (const x of xs) (Math.abs(x - m) <= limit ? kept : rejected).push(x);
  return { median: median(kept), kept, rejected };
}

/** Least-squares slope of ys against xs. */
export function linearSlope(xs: readonly number[], ys: readonly number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const mx = mean(xs.slice(0, n));
  const my = mean(ys.slice(0, n));
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/** Offset of time `t` from the nearest point on a grid `start + k * interval` (k ≥ 0). */
export function nearestGridOffset(
  t: number,
  start: number,
  interval: number,
): { index: number; offset: number } {
  const index = Math.max(0, Math.round((t - start) / interval));
  return { index, offset: t - (start + index * interval) };
}

export interface ExpectedNote {
  time: number;
  hand: Hand;
  /** Grace notes (flams/drags) aren't scored but absorb nearby hits. */
  grace?: boolean;
}

export interface Hit {
  time: number;
  hand: Hand;
}

export interface Match {
  noteIndex: number;
  hitIndex: number;
  /** hit.time − note.time; negative = early. */
  offset: number;
  handOk: boolean;
}

export interface MatchResult {
  matches: Match[];
  /** Indices of scored (non-grace) notes with no hit. */
  misses: number[];
  /** Indices of hits that matched nothing and weren't absorbed by a grace note. */
  extras: number[];
}

export interface MatchOptions {
  /** Upper bound on the matching window either side of a note. */
  maxWindow?: number;
  /** If true, a hit only matches a note played with the same hand. */
  strictHands?: boolean;
  /** Hits this close to a grace note are absorbed instead of counted as extras. */
  graceAbsorb?: number;
}

/**
 * Match hits to expected notes (PLAN.md §7.1).
 * Each scored note gets a window of ± half the gap to its scored neighbours,
 * capped at `maxWindow`. Pairs are assigned greedily, closest first, and each
 * hit and note is used at most once.
 */
export function matchHits(
  expected: readonly ExpectedNote[],
  hits: readonly Hit[],
  { maxWindow = 0.1, strictHands = false, graceAbsorb = 0.03 }: MatchOptions = {},
): MatchResult {
  const scored = expected
    .map((n, i) => ({ n, i }))
    .filter(({ n }) => !n.grace)
    .sort((a, b) => a.n.time - b.n.time);

  const windows = new Map<number, number>();
  scored.forEach(({ i, n }, k) => {
    const prev = k > 0 ? n.time - scored[k - 1].n.time : Infinity;
    const next = k < scored.length - 1 ? scored[k + 1].n.time - n.time : Infinity;
    windows.set(i, Math.min(maxWindow, prev / 2, next / 2));
  });

  const candidates: Match[] = [];
  for (const { n, i } of scored) {
    const w = windows.get(i)!;
    hits.forEach((h, j) => {
      const offset = h.time - n.time;
      if (Math.abs(offset) > w) return;
      const handOk = h.hand === n.hand;
      if (strictHands && !handOk) return;
      candidates.push({ noteIndex: i, hitIndex: j, offset, handOk });
    });
  }
  candidates.sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset));

  const usedNotes = new Set<number>();
  const usedHits = new Set<number>();
  const matches: Match[] = [];
  for (const c of candidates) {
    if (usedNotes.has(c.noteIndex) || usedHits.has(c.hitIndex)) continue;
    usedNotes.add(c.noteIndex);
    usedHits.add(c.hitIndex);
    matches.push(c);
  }
  matches.sort((a, b) => expected[a.noteIndex].time - expected[b.noteIndex].time);

  const graceTimes = expected.filter((n) => n.grace).map((n) => n.time);
  const misses = scored.map(({ i }) => i).filter((i) => !usedNotes.has(i));
  const extras = hits
    .map((_, j) => j)
    .filter((j) => !usedHits.has(j))
    .filter((j) => !graceTimes.some((g) => Math.abs(hits[j].time - g) <= graceAbsorb));

  return { matches, misses, extras };
}

export interface TimingStats {
  n: number;
  meanOffset: number;
  meanAbsOffset: number;
  stdDev: number;
}

export function offsetStats(offsets: readonly number[]): TimingStats {
  return {
    n: offsets.length,
    meanOffset: mean(offsets),
    meanAbsOffset: mean(offsets.map(Math.abs)),
    stdDev: stdDev(offsets),
  };
}

/** Human verdict for a signed mean offset in seconds (PLAN.md §7.3). */
export function verdict(meanOffset: number): string {
  const ms = meanOffset * 1000;
  if (!Number.isFinite(ms)) return '—';
  const a = Math.abs(ms);
  if (a < 5) return 'Dead on';
  const dir = ms < 0 ? 'rushing' : 'dragging';
  return a <= 15 ? `Slightly ${dir}` : dir[0].toUpperCase() + dir.slice(1);
}
