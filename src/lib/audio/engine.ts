// Web Audio engine: synthesized voices + clock mapping between the
// performance.now() clock (input events) and the audio clock (scheduled sounds).

import { median } from '../timing/stats';

export type Voice = 'click' | 'snare' | 'hihat' | 'kick';
export type ClickKind = 'downbeat' | 'beat' | 'sub';

export const VOICES: { id: Voice; label: string }[] = [
  { id: 'click', label: 'Click' },
  { id: 'snare', label: 'Snare' },
  { id: 'hihat', label: 'Hi-hat' },
  { id: 'kick', label: 'Bass drum' },
];

export class AudioEngine {
  readonly ctx: AudioContext;
  private readonly metroBus: GainNode;
  private readonly padBus: GainNode;
  private readonly noise: AudioBuffer;
  private clockSamples: number[] = [];
  /** 'output' = getOutputTimestamp mapping; 'fallback' = currentTime + reported latency. */
  clockMode: 'output' | 'fallback' = 'fallback';

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.metroBus = new GainNode(this.ctx, { gain: 0.7 });
    this.padBus = new GainNode(this.ctx, { gain: 0.8 });
    this.metroBus.connect(this.ctx.destination);
    // Soft clipper as a safety limiter: overlapping hits can't hard-clip.
    // A WaveShaper adds no latency (a DynamicsCompressor has ~6 ms lookahead).
    // Input is halved so the curve covers ±2; output is tanh(x): unity gain near 0, saturating smoothly toward ±1.
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 2);
    const pre = new GainNode(this.ctx, { gain: 0.5 });
    const limiter = new WaveShaperNode(this.ctx, { curve });
    this.padBus.connect(pre).connect(limiter).connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 0.5);
    this.noise = new AudioBuffer({ length: len, sampleRate: this.ctx.sampleRate });
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  set metronomeVolume(v: number) {
    this.metroBus.gain.value = v;
  }
  set padVolume(v: number) {
    this.padBus.gain.value = v;
  }

  /** Total output latency the browser reports, in seconds. */
  get reportedOutputLatency(): number {
    return (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0);
  }

  // ---- Clock mapping -------------------------------------------------------

  /** Sample the audio/performance clock relationship. Call regularly (the scheduler does). */
  sampleClock(): void {
    const ts = this.ctx.getOutputTimestamp?.();
    if (!ts || !ts.performanceTime || !ts.contextTime) return;
    // performanceTime (ms) is when the sample at contextTime (s) reaches the output.
    this.clockSamples.push(ts.performanceTime - ts.contextTime * 1000);
    if (this.clockSamples.length > 40) this.clockSamples.shift();
    this.clockMode = 'output';
  }

  /**
   * Convert a performance.now()-clock timestamp (e.g. event.timeStamp) to the
   * audio-clock time of the sound that was *being heard* at that moment.
   * That makes it directly comparable to the `when` a sound was scheduled at.
   */
  perfToAudio(perfMs: number): number {
    if (this.clockSamples.length >= 3) {
      return (perfMs - median(this.clockSamples)) / 1000;
    }
    const nowAudio = this.ctx.currentTime - (performance.now() - perfMs) / 1000;
    return nowAudio - this.reportedOutputLatency;
  }

  // ---- Voices --------------------------------------------------------------

  click(when: number, kind: ClickKind): void {
    const freq = kind === 'downbeat' ? 2000 : kind === 'beat' ? 1500 : 1000;
    const peak = kind === 'sub' ? 0.35 : kind === 'beat' ? 0.7 : 1;
    const osc = new OscillatorNode(this.ctx, { type: 'square', frequency: freq });
    const g = this.env(when, peak, 0.03);
    osc.connect(g).connect(this.metroBus);
    osc.start(when);
    osc.stop(when + 0.05);
  }

  /**
   * Play a pad voice. `when` defaults to right now. Returns the source nodes so
   * pre-scheduled sounds (demo playback) can be cancelled.
   */
  play(voice: Voice, when = this.ctx.currentTime, velocity = 1): AudioScheduledSourceNode[] {
    switch (voice) {
      case 'click':
        return [this.padTone('square', 1700, 1700, when, 0.6 * velocity, 0.03)];
      case 'snare':
        return [
          // Stick transient: a very short, bright broadband crack. This is the attack.
          this.padNoise(when, 0.75 * velocity, 0.018, this.filter('highpass', 2500, 0.7), 0.0003),
          // Head: pitched body that drops fast.
          this.padTone('triangle', 340, 185, when, 0.4 * velocity, 0.07, 0.0003),
          // Snare wires: band-limited noise tail.
          this.padNoise(when, 0.38 * velocity, 0.14, this.filter('bandpass', 4200, 0.6), 0.0008),
        ];
      case 'hihat':
        return [this.padNoise(when, 0.5 * velocity, 0.05, this.filter('highpass', 7000), 0.0003)];
      case 'kick':
        return [this.padTone('sine', 150, 45, when, 1 * velocity, 0.4)];
    }
  }

  private filter(type: BiquadFilterType, frequency: number, Q = 1): BiquadFilterNode {
    return new BiquadFilterNode(this.ctx, { type, frequency, Q });
  }

  /** Gain envelope: `attack` s linear rise to `peak`, then exponential decay. */
  private env(when: number, peak: number, decay: number, attack = 0.001): GainNode {
    const g = new GainNode(this.ctx, { gain: 0 });
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.001, when + decay);
    return g;
  }

  private padTone(type: OscillatorType, f0: number, f1: number, when: number, peak: number, decay: number, attack?: number) {
    const osc = new OscillatorNode(this.ctx, { type, frequency: f0 });
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, when + decay * 0.6);
    osc.connect(this.env(when, peak, decay, attack)).connect(this.padBus);
    osc.start(when);
    osc.stop(when + decay + 0.02);
    return osc;
  }

  private padNoise(when: number, peak: number, decay: number, filter: BiquadFilterNode, attack?: number) {
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.noise });
    src.connect(filter).connect(this.env(when, peak, decay, attack)).connect(this.padBus);
    // Random start point so consecutive hits don't sound machine-identical.
    src.start(when, Math.random() * 0.3);
    src.stop(when + decay + 0.02);
    return src;
  }
}
