// Lookahead metronome (PLAN.md §5.1). A JS timer wakes every ~25 ms and
// schedules every click in the next ~100 ms on the sample-accurate audio clock.

import type { AudioEngine, ClickKind } from './engine';

const TICK_MS = 25;
const LOOKAHEAD_S = 0.1;
const START_DELAY_S = 0.12;

export interface MetronomeConfig {
  bpm: number;
  beatsPerBar: number;
  /** Clicks per beat: 1 = quarters, 2 = 8ths, 3 = triplets, 4 = 16ths. */
  subdivision: number;
  accentDownbeat: boolean;
}

export class Metronome {
  config: MetronomeConfig = { bpm: 100, beatsPerBar: 4, subdivision: 1, accentDownbeat: true };
  /** Clicks from this index on are tracked on the grid but not played (timing-test silence). */
  muteFrom = Infinity;

  private timer: ReturnType<typeof setInterval> | null = null;
  private start0 = 0;
  private nextIndex = 0;

  constructor(private readonly engine: AudioEngine) {}

  get running(): boolean {
    return this.timer !== null;
  }

  /** Seconds between clicks. */
  get clickInterval(): number {
    return 60 / this.config.bpm / this.config.subdivision;
  }
  get beatInterval(): number {
    return 60 / this.config.bpm;
  }

  /** Audio-clock time of click 0. Click i is at startTime + i * clickInterval. */
  get startTime(): number {
    return this.start0;
  }

  /**
   * Start the metronome; returns the audio time of the first click.
   * `muteFrom`: clicks from this index on are silent (timing test).
   */
  start(muteFrom = Infinity): number {
    this.stop();
    this.muteFrom = muteFrom;
    this.start0 = this.engine.ctx.currentTime + START_DELAY_S;
    this.nextIndex = 0;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return this.start0;
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.muteFrom = Infinity;
  }

  /** Change settings. If running, the grid is re-anchored so the next click stays put. */
  update(patch: Partial<MetronomeConfig>): void {
    if (!this.running) {
      this.config = { ...this.config, ...patch };
      return;
    }
    const nextTime = this.timeOf(this.nextIndex);
    const oldSub = this.config.subdivision;
    this.config = { ...this.config, ...patch };
    // Keep the bar position the same when the subdivision changes.
    const beatsDone = this.nextIndex / oldSub;
    this.nextIndex = Math.ceil(beatsDone * this.config.subdivision);
    this.start0 = nextTime - (beatsDone * this.config.subdivision) * this.clickInterval;
  }

  timeOf(index: number): number {
    return this.start0 + index * this.clickInterval;
  }

  /** Position at audio time t: fractional beat count since click 0 (can be negative). */
  beatAt(t: number): number {
    return (t - this.start0) / this.beatInterval;
  }

  private tick(): void {
    this.engine.sampleClock();
    const horizon = this.engine.ctx.currentTime + LOOKAHEAD_S;
    while (this.timeOf(this.nextIndex) < horizon) {
      if (this.nextIndex < this.muteFrom) this.engine.click(this.timeOf(this.nextIndex), this.kindOf(this.nextIndex));
      this.nextIndex++;
    }
  }

  private kindOf(index: number): ClickKind {
    const { subdivision, beatsPerBar, accentDownbeat } = this.config;
    if (index % subdivision !== 0) return 'sub';
    const beat = index / subdivision;
    return accentDownbeat && beat % beatsPerBar === 0 ? 'downbeat' : 'beat';
  }
}
