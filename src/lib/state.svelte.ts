// App state (Svelte 5 runes) and the audio/metronome singletons.

import { AudioEngine, type Voice } from './audio/engine';
import { Metronome } from './audio/metronome';
import type { CalibrationResult } from './timing/calibration';
import { nearestGridOffset, type Hand } from './timing/stats';

export type PadId = 'left' | 'right';
export type InputSource = 'keyboard' | 'mouse' | 'touch';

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
  handMapping: 'normal' | 'swapped';
  calibration: Partial<Record<InputSource, StoredCalibration>>;
  calibrationHistory: StoredCalibration[];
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
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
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
  /** Audio-clock time "now" as heard, for UI that needs it. */
  heardNow: 0,
  /** True while calibration (or a test) owns the metronome; UI controls are disabled. */
  locked: false,
});

// ---- Hit log ---------------------------------------------------------------

export interface HitRecord {
  id: number;
  pad: PadId;
  hand: Hand;
  source: InputSource;
  /** Audio-clock time of the hit (as-heard frame). */
  time: number;
  /** Offset to nearest metronome click before calibration, ms. Null if metronome off. */
  rawMs: number | null;
}

/** rawMs minus the input's *current* calibration, so recalibrating re-scores old hits. */
export function calibratedMs(h: HitRecord): number | null {
  const cal = settings.calibration[h.source];
  return h.rawMs !== null && cal ? h.rawMs - cal.offsetMs : null;
}

export const hitLog = $state({ hits: [] as HitRecord[] });
export const padFlash = $state({ left: 0, right: 0 } as Record<PadId, number>);

type HitListener = (hit: HitRecord) => void;
const listeners = new Set<HitListener>();

/** Subscribe to every pad hit (used by calibration). Returns an unsubscribe fn. */
export function onHit(fn: HitListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Exclusive mode: while set, hits go to this listener and not to the free-play log. */
export const capture = $state({ active: false });

let nextId = 1;

export function handFor(pad: PadId): Hand {
  const normal = pad === 'left' ? 'L' : 'R';
  if (settings.handMapping === 'normal') return normal;
  return normal === 'L' ? 'R' : 'L';
}

/** Called by the input layer with the event's own timestamp. */
export function registerHit(pad: PadId, source: InputSource, eventTimeStamp: number): void {
  if (!engine || !metronome) return;
  engine.play(settings.pads[pad]);
  engine.sampleClock();
  padFlash[pad]++;

  const time = engine.perfToAudio(eventTimeStamp);
  let rawMs: number | null = null;
  if (metronome.running && time > metronome.startTime - metronome.clickInterval / 2) {
    rawMs = nearestGridOffset(time, metronome.startTime, metronome.clickInterval).offset * 1000;
  }
  const hit: HitRecord = { id: nextId++, pad, hand: handFor(pad), source, time, rawMs };
  for (const fn of listeners) fn(hit);
  if (!capture.active) {
    hitLog.hits.push(hit);
    if (hitLog.hits.length > 500) hitLog.hits.shift();
  }
}
