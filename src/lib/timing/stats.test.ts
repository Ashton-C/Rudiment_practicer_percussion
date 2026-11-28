import { describe, expect, it } from 'vitest';
import {
  linearSlope,
  matchHits,
  mean,
  median,
  nearestGridOffset,
  offsetStats,
  robustMedian,
  stdDev,
  verdict,
  type ExpectedNote,
  type Hit,
} from './stats';

describe('basic stats', () => {
  it('mean / median / stdDev', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(stdDev([3])).toBe(0);
    expect(mean([])).toBeNaN();
  });

  it('linearSlope', () => {
    expect(linearSlope([0, 1, 2, 3], [1, 3, 5, 7])).toBeCloseTo(2);
    expect(linearSlope([0], [1])).toBe(0);
  });
});

describe('robustMedian', () => {
  it('rejects outliers', () => {
    const xs = [0.03, 0.031, 0.029, 0.032, 0.03, 0.028, 0.25, -0.2];
    const r = robustMedian(xs);
    expect(r.rejected.sort()).toEqual([-0.2, 0.25].sort());
    expect(r.median).toBeCloseTo(0.0300, 4);
  });

  it('keeps everything when tight', () => {
    const r = robustMedian([0.02, 0.02, 0.02]);
    expect(r.kept).toHaveLength(3);
  });
});

describe('nearestGridOffset', () => {
  it('finds the closest grid point', () => {
    expect(nearestGridOffset(1.02, 1, 0.5)).toEqual({ index: 0, offset: expect.closeTo(0.02) });
    expect(nearestGridOffset(1.48, 1, 0.5).index).toBe(1);
    expect(nearestGridOffset(1.48, 1, 0.5).offset).toBeCloseTo(-0.02);
  });

  it('clamps to the first grid point', () => {
    expect(nearestGridOffset(0.9, 1, 0.5)).toEqual({ index: 0, offset: expect.closeTo(-0.1) });
  });
});

// 16th notes at 120 BPM → 0.125 s apart. Single paradiddle sticking.
const sticking = 'RLRRLRLL'.split('') as ('L' | 'R')[];
const grid: ExpectedNote[] = sticking.map((hand, i) => ({ time: i * 0.125, hand }));

describe('matchHits', () => {
  it('matches a perfect performance', () => {
    const hits: Hit[] = grid.map((n) => ({ ...n }));
    const r = matchHits(grid, hits);
    expect(r.matches).toHaveLength(8);
    expect(r.misses).toEqual([]);
    expect(r.extras).toEqual([]);
    expect(r.matches.every((m) => m.offset === 0 && m.handOk)).toBe(true);
  });

  it('reports consistent early playing', () => {
    const hits = grid.map((n) => ({ hand: n.hand, time: n.time - 0.01 }));
    const r = matchHits(grid, hits);
    const s = offsetStats(r.matches.map((m) => m.offset));
    expect(s.meanOffset).toBeCloseTo(-0.01);
    expect(s.stdDev).toBeCloseTo(0);
    expect(verdict(s.meanOffset)).toBe('Slightly rushing');
  });

  it('counts misses and extras', () => {
    const hits = grid
      .filter((_, i) => i !== 3)
      .map((n) => ({ ...n }))
      .concat({ time: 0.5 + 0.06, hand: 'L' }); // between notes 4 and 5, outside both windows
    const r = matchHits(grid, hits);
    expect(r.misses).toEqual([3]);
    expect(r.extras).toHaveLength(1);
  });

  it('caps the window at maxWindow', () => {
    const sparse: ExpectedNote[] = [
      { time: 0, hand: 'R' },
      { time: 1, hand: 'L' },
    ];
    const r = matchHits(sparse, [{ time: 0.15, hand: 'R' }], { maxWindow: 0.1 });
    expect(r.matches).toHaveLength(0);
    expect(r.extras).toEqual([0]);
  });

  it('flags wrong hand in lenient mode, misses it in strict mode', () => {
    const hits: Hit[] = [{ time: 0, hand: 'L' }]; // note 0 is R
    expect(matchHits(grid.slice(0, 1), hits).matches[0].handOk).toBe(false);
    const strict = matchHits(grid.slice(0, 1), hits, { strictHands: true });
    expect(strict.matches).toHaveLength(0);
    expect(strict.misses).toEqual([0]);
  });

  it('prefers the closest hit when two compete', () => {
    const notes: ExpectedNote[] = [{ time: 1, hand: 'R' }];
    const r = matchHits(notes, [
      { time: 0.97, hand: 'R' },
      { time: 1.01, hand: 'R' },
    ]);
    expect(r.matches[0].hitIndex).toBe(1);
    expect(r.extras).toEqual([0]);
  });

  it('ignores grace notes for scoring and absorbs grace hits', () => {
    // Flam: L grace 30 ms before the R primary.
    const notes: ExpectedNote[] = [
      { time: 0.97, hand: 'L', grace: true },
      { time: 1, hand: 'R' },
    ];
    const r = matchHits(notes, [
      { time: 0.975, hand: 'L' },
      { time: 1.002, hand: 'R' },
    ]);
    expect(r.matches).toHaveLength(1);
    expect(r.matches[0].noteIndex).toBe(1);
    expect(r.misses).toEqual([]);
    expect(r.extras).toEqual([]);
  });
});

describe('verdict', () => {
  it('words the mean offset', () => {
    expect(verdict(0.002)).toBe('Dead on');
    expect(verdict(0.012)).toBe('Slightly dragging');
    expect(verdict(-0.03)).toBe('Rushing');
    expect(verdict(NaN)).toBe('—');
  });
});
