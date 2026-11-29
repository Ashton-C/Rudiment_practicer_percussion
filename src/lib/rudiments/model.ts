// Rudiment data model (PLAN.md §8) and expansion into timed notes.
//
// Rudiments are written in a tiny grid notation, one token per grid slot:
//   R / L      tap with that hand
//   >R         accented
//   fR         flam: grace note by the other hand just before
//   dR         drag: two grace notes by the other hand just before
//   zR         buzz (multiple-bounce) stroke; scored on its attack
//   -          rest
// Modifiers combine: ">fR" is an accented flam. Bars are separated by "|".

import type { ExpectedNote, Hand } from '../timing/stats';

export type Family = 'roll' | 'diddle' | 'flam' | 'drag';

export interface RudimentDef {
  id: string;
  name: string;
  family: Family;
  /** Number in the PAS International Drum Rudiments list. */
  pasNumber: number;
  beatsPerBar: number;
  /** Grid slots per beat: 2 = 8ths, 3 = 8th triplets, 4 = 16ths. */
  subdivision: number;
  /** Two bars of grid tokens separated by "|". */
  pattern: string;
  defaultBpm: number;
  /** Benchmark tempo for "Mastered" (PLAN.md §8.2). */
  masteryBpm: number;
  /** Where masteryBpm came from. 'provisional' = not yet checked against published sources. */
  tempoSource: string;
  tips?: string;
}

export interface Slot {
  /** Slot index across both bars. */
  index: number;
  bar: number;
  /** Slot within the bar. */
  pos: number;
  hand: Hand | null;
  accent: boolean;
  grace: 'flam' | 'drag' | null;
  buzz: boolean;
}

export interface Rudiment extends RudimentDef {
  slots: Slot[];
  slotsPerBar: number;
}

const other = (h: Hand): Hand => (h === 'R' ? 'L' : 'R');

const TOKEN = /^(>)?([fdz])?([RL])$/;

export function parseRudiment(def: RudimentDef): Rudiment {
  const slotsPerBar = def.beatsPerBar * def.subdivision;
  const bars = def.pattern.split('|').map((b) => b.trim().split(/\s+/).filter(Boolean));
  if (bars.length !== 2) throw new Error(`${def.id}: expected 2 bars, got ${bars.length}`);
  const slots: Slot[] = [];
  bars.forEach((tokens, bar) => {
    if (tokens.length !== slotsPerBar) {
      throw new Error(`${def.id}: bar ${bar + 1} has ${tokens.length} slots, expected ${slotsPerBar}`);
    }
    tokens.forEach((tok, pos) => {
      const base = { index: bar * slotsPerBar + pos, bar, pos };
      if (tok === '-') {
        slots.push({ ...base, hand: null, accent: false, grace: null, buzz: false });
        return;
      }
      const m = TOKEN.exec(tok);
      if (!m) throw new Error(`${def.id}: bad token "${tok}"`);
      const grace = m[2] === 'f' ? 'flam' : m[2] === 'd' ? 'drag' : null;
      slots.push({ ...base, hand: m[3] as Hand, accent: !!m[1], grace, buzz: m[2] === 'z' });
    });
  });
  return { ...def, slots, slotsPerBar };
}

/** Grace-note offsets before the primary stroke, in seconds. Fixed, not tempo-scaled. */
export const FLAM_GRACE = [0.03];
export const DRAG_GRACE = [0.055, 0.03];

export interface TimedNote extends ExpectedNote {
  accent: boolean;
  /** Which bar of the performance (0-based, counting from `startTime`). */
  bar: number;
  /** Slot index within the 2-bar pattern, for mapping back to the notation. */
  slot: number;
}

/**
 * Lay the 2-bar pattern out in time, looping it for `bars` bars from `startTime`.
 * Includes grace notes (marked `grace: true`) so they can be played and absorbed.
 */
export function expandRudiment(r: Rudiment, bpm: number, startTime: number, bars: number): TimedNote[] {
  const slotDur = 60 / bpm / r.subdivision;
  const out: TimedNote[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const patternBar = bar % 2;
    for (const s of r.slots) {
      if (s.bar !== patternBar || !s.hand) continue;
      const time = startTime + (bar * r.slotsPerBar + s.pos) * slotDur;
      if (s.grace) {
        const offsets = s.grace === 'flam' ? FLAM_GRACE : DRAG_GRACE;
        for (const g of offsets) {
          out.push({ time: time - g, hand: other(s.hand), grace: true, accent: false, bar, slot: s.index });
        }
      }
      out.push({ time, hand: s.hand, accent: s.accent, bar, slot: s.index });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

/** Seconds per bar at this tempo. */
export function barDuration(r: Pick<RudimentDef, 'beatsPerBar'>, bpm: number): number {
  return (60 / bpm) * r.beatsPerBar;
}
