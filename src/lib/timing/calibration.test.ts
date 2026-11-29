import { describe, expect, it } from 'vitest';
import { computeCalibration } from './calibration';

describe('computeCalibration', () => {
  it('returns the median latency and ignores wild taps', () => {
    const taps = [0.04, 0.042, 0.038, 0.041, 0.039, 0.04, 0.043, 0.037, 0.04, 0.041, 0.039, 0.2, -0.3];
    const r = computeCalibration(taps);
    expect(r.ok).toBe(true);
    expect(r.offsetMs).toBeCloseTo(40, 0);
    expect(r.rejected).toBe(2);
    expect(r.spreadMs).toBeLessThan(3);
  });

  it('fails with too few taps', () => {
    const r = computeCalibration([0.03, 0.03, 0.03]);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/need at least/);
  });
});
