// Latency calibration (PLAN.md §6.3): user taps along to a click, we take the
// robust median of their offsets as the device's total system latency.

import { robustMedian, stdDev } from './stats';

export const CAL_BPM = 90;
/** Beats of click before taps start counting. */
export const CAL_LEAD_IN = 4;
/** Beats of taps that count. */
export const CAL_TAP_BEATS = 16;
/** Taps further than this from a beat are ignored outright. */
export const CAL_MAX_OFFSET = 0.25;
export const CAL_MIN_TAPS = 10;

export interface CalibrationResult {
  ok: boolean;
  /** Median latency in ms (positive = taps register late). */
  offsetMs: number;
  /** Std dev of the kept taps in ms. Lower = more trustworthy. */
  spreadMs: number;
  kept: number;
  rejected: number;
  reason?: string;
}

export function computeCalibration(offsets: readonly number[]): CalibrationResult {
  const inRange = offsets.filter((o) => Math.abs(o) <= CAL_MAX_OFFSET);
  const r = robustMedian(inRange);
  const result = {
    offsetMs: r.median * 1000,
    spreadMs: stdDev(r.kept) * 1000,
    kept: r.kept.length,
    rejected: offsets.length - r.kept.length,
  };
  if (r.kept.length < CAL_MIN_TAPS) {
    return { ...result, ok: false, reason: `Only ${r.kept.length} usable taps — need at least ${CAL_MIN_TAPS}.` };
  }
  return { ...result, ok: true };
}
