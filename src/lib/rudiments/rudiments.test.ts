import { describe, expect, it } from 'vitest';
import { RUDIMENTS, getRudiment } from './library';
import { DRAG_GRACE, FLAM_GRACE, expandRudiment, parseRudiment } from './model';
import { analyzeTest, scoreOf } from '../timing/analyze';
import type { Hit } from '../timing/stats';

describe('rudiment library', () => {
  it('has 39 PAS rudiments (all but #35), all parseable 2-bar patterns', () => {
    expect(RUDIMENTS).toHaveLength(39);
    expect(RUDIMENTS.map((r) => r.pasNumber).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 40 }, (_, i) => i + 1).filter((n) => n !== 35),
    );
    for (const r of RUDIMENTS) {
      expect(r.slots).toHaveLength(2 * r.slotsPerBar);
      expect(r.slots.some((s) => s.hand)).toBe(true);
      expect(r.masteryBpm).toBeGreaterThan(r.defaultBpm);
    }
    expect(new Set(RUDIMENTS.map((r) => r.id)).size).toBe(39);
  });

  it('paradiddle sticking and accents', () => {
    const r = getRudiment('single-paradiddle')!;
    expect(r.slots.slice(0, 8).map((s) => s.hand).join('')).toBe('RLRRLRLL');
    expect(r.slots.filter((s) => s.accent).map((s) => s.pos)).toEqual([0, 4, 8, 12, 0, 4, 8, 12]);
  });

  it('spot-checks stickings against the PAS sheet', () => {
    const stick = (id: string, bar = 0) =>
      getRudiment(id)!.slots.filter((s) => s.bar === bar && s.hand).map((s) => (s.grace ? s.grace[0] : '') + s.hand).join(' ');
    expect(stick('single-flammed-mill')).toBe('fR R L R fL L R L fR R L R fL L R L');
    expect(stick('pataflafla')).toMatch(/^fR L R fL fR L R fL/);
    expect(stick('lesson-25')).toMatch(/^dR L R dL R L/);
    expect(stick('double-ratamacue', 0)).toBe('dR dR L R L');
    expect(stick('triple-paradiddle')).toBe('R L R L R L R R L R L R L R L L');
  });

  it('parses buzz strokes', () => {
    const r = getRudiment('multiple-bounce-roll')!;
    expect(r.slots.every((s) => s.buzz && !s.grace)).toBe(true);
  });

  it('rejects malformed patterns', () => {
    const base = { id: 'x', name: 'x', family: 'roll' as const, pasNumber: 0, beatsPerBar: 4, subdivision: 1, defaultBpm: 60, masteryBpm: 100, tempoSource: 't' };
    expect(() => parseRudiment({ ...base, pattern: 'R L R L' })).toThrow(/2 bars/);
    expect(() => parseRudiment({ ...base, pattern: 'R L R | R L R L' })).toThrow(/3 slots/);
    expect(() => parseRudiment({ ...base, pattern: 'R L R X | R L R L' })).toThrow(/bad token/);
  });
});

describe('expandRudiment', () => {
  it('lays out 16ths at the right times and loops the pattern', () => {
    const r = getRudiment('single-paradiddle')!;
    const notes = expandRudiment(r, 120, 10, 4);
    expect(notes).toHaveLength(64);
    expect(notes[0].time).toBe(10);
    expect(notes[1].time).toBeCloseTo(10.125);
    // Bar 3 (index 2) repeats bar 1 of the pattern.
    const bar2 = notes.filter((n) => n.bar === 2);
    expect(bar2[0].time).toBeCloseTo(10 + 2 * 2);
    expect(bar2[0].slot).toBe(0);
  });

  it('skips rests', () => {
    const notes = expandRudiment(getRudiment('five-stroke-roll')!, 60, 0, 1);
    expect(notes.map((n) => n.time)).toEqual([0, 0.25, 0.5, 0.75, 1, 2, 2.25, 2.5, 2.75, 3]);
  });

  it('adds grace notes from the other hand', () => {
    const flam = expandRudiment(getRudiment('flam')!, 60, 1, 1);
    expect(flam[0]).toMatchObject({ hand: 'L', grace: true });
    expect(flam[0].time).toBeCloseTo(1 - FLAM_GRACE[0]);
    expect(flam[1]).toMatchObject({ hand: 'R', time: 1 });
    const drag = expandRudiment(getRudiment('drag')!, 60, 1, 1);
    expect(drag.slice(0, 3).map((n) => n.hand).join('')).toBe('LLR');
    expect(drag[0].time).toBeCloseTo(1 - DRAG_GRACE[0]);
  });
});

describe('analyzeTest', () => {
  const r = getRudiment('single-paradiddle')!;
  const bpm = 100;
  const bar = 2.4;
  // 2 count-in bars + 4 test bars, starting at t = 0.
  const notes = expandRudiment(r, bpm, 0, 6);
  const window = { bpm, scoreFrom: 2 * bar, scoreTo: 6 * bar };
  const play = (fn: (t: number, i: number) => number): Hit[] =>
    notes.map((n, i) => ({ hand: n.hand, time: fn(n.time, i) }));

  it('perfect playing passes with 100', () => {
    const a = analyzeTest(notes, play((t) => t), window);
    expect(a.expected).toBe(64);
    expect(a.matched).toBe(64);
    expect(a.score).toBe(100);
    expect(a.pass).toBe(true);
    expect(a.extras).toBe(0);
    expect(a.verdict).toBe('Dead on');
  });

  it('only scores the test window', () => {
    // Sloppy during count-in, perfect during the test.
    const a = analyzeTest(notes, play((t) => (t < window.scoreFrom ? t + 0.05 : t)), window);
    expect(a.stats.meanOffset).toBeCloseTo(0);
  });

  it('detects rushing and per-hand differences', () => {
    const a = analyzeTest(notes, play((t, i) => t - (notes[i].hand === 'L' ? 0.03 : 0.005)), window);
    expect(a.verdict).toBe('Rushing'); // mean ≈ −17.5 ms
    expect(a.perHand.L.meanOffset).toBeCloseTo(-0.03);
    expect(a.perHand.R.meanOffset).toBeCloseTo(-0.005);
    expect(a.pass).toBe(false);
  });

  it('detects drift (slowing down)', () => {
    // Play at 99.5 BPM instead of 100 from the start of the test.
    const ratio = 100 / 99.5;
    const a = analyzeTest(
      notes,
      play((t) => (t < window.scoreFrom ? t : window.scoreFrom + (t - window.scoreFrom) * ratio)),
      window,
    );
    expect(a.driftBpm).toBeCloseTo(-0.5, 1);
    expect(a.matched).toBe(a.expected);
  });

  it('counts misses, extras and sticking errors', () => {
    const hits = play((t) => t).filter((_, i) => i !== 40); // drop a test-window note
    hits.push({ time: window.scoreFrom + 0.07, hand: 'R' }); // between notes
    hits[33] = { ...hits[33], hand: hits[33].hand === 'R' ? 'L' : 'R' }; // wrong hand
    const a = analyzeTest(notes, hits, window);
    expect(a.misses).toBe(1);
    expect(a.extras).toBe(1);
    expect(a.stickingErrors).toBe(1);
    const strict = analyzeTest(notes, hits, { ...window, strictHands: true });
    expect(strict.misses).toBe(2);
    const free = analyzeTest(notes, hits, { ...window, ignoreHands: true });
    expect(free.stickingErrors).toBe(0);
  });

  it('nothing played scores 0', () => {
    const a = analyzeTest(notes, [], window);
    expect(a.score).toBe(0);
    expect(a.accuracy).toBe(0);
    expect(a.pass).toBe(false);
  });
});

describe('scoreOf', () => {
  it('penalises looseness and inconsistency', () => {
    expect(scoreOf(1, 0.004, 0.006, 0)).toBe(100);
    expect(scoreOf(1, 0.015, 0.008, 0)).toBe(90);
    expect(scoreOf(1, 0.005, 0.018, 0)).toBe(93);
    expect(scoreOf(0.9, 0.005, 0.008, 1)).toBe(88);
  });
});
