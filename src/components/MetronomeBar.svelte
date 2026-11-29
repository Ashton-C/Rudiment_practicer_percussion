<script lang="ts">
  import { settings, transport } from '../lib/state.svelte';

  let { onToggle }: { onToggle: () => void } = $props();

  const SUBDIVISIONS = [
    { value: 1, label: '♩ Quarters' },
    { value: 2, label: '♪ 8ths' },
    { value: 3, label: '³ Triplets' },
    { value: 4, label: '𝅘𝅥𝅯 16ths' },
  ];

  function setBpm(v: number) {
    settings.bpm = Math.round(Math.min(300, Math.max(30, v)));
  }

  // Tap tempo: average of the last few tap intervals, reset after a 2 s gap.
  let taps: number[] = [];
  function tap(e: PointerEvent) {
    const t = e.timeStamp;
    if (taps.length && t - taps[taps.length - 1] > 2000) taps = [];
    taps.push(t);
    if (taps.length > 5) taps.shift();
    if (taps.length >= 2) {
      const avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      setBpm(60000 / avg);
    }
  }

  let beatInBar = $derived(transport.beat >= 0 ? transport.beat % settings.beatsPerBar : -1);
</script>

<header class="bar" class:locked={transport.locked}>
  <button
    class="startstop"
    class:running={transport.running}
    onclick={onToggle}
    disabled={transport.locked}
    aria-label={transport.running ? 'Stop metronome' : 'Start metronome'}
    title="Space"
  >
    {transport.running ? '■ Stop' : '▶ Start'}
  </button>

  <div class="bpm">
    <button onclick={() => setBpm(settings.bpm - 1)} disabled={transport.locked} aria-label="BPM down">−</button>
    <label>
      <span class="bpm-value">{settings.bpm}</span>
      <span class="unit">BPM</span>
      <input
        type="range"
        min="30"
        max="300"
        value={settings.bpm}
        oninput={(e) => setBpm(+e.currentTarget.value)}
        disabled={transport.locked}
        aria-label="Tempo"
      />
    </label>
    <button onclick={() => setBpm(settings.bpm + 1)} disabled={transport.locked} aria-label="BPM up">+</button>
  </div>

  <button class="tap" onpointerdown={tap} disabled={transport.locked}>Tap</button>

  <select
    value={settings.subdivision}
    onchange={(e) => (settings.subdivision = +e.currentTarget.value)}
    disabled={transport.locked}
    aria-label="Click subdivision"
  >
    {#each SUBDIVISIONS as s}
      <option value={s.value}>{s.label}</option>
    {/each}
  </select>

  <label class="vol" title="Metronome volume">
    🔊
    <input type="range" min="0" max="1" step="0.01" bind:value={settings.metronomeVolume} aria-label="Metronome volume" />
  </label>

  <div class="beats" aria-hidden="true">
    {#each Array(settings.beatsPerBar) as _, i}
      <span class="dot" class:on={beatInBar === i} class:down={i === 0}></span>
    {/each}
  </div>
</header>

<style>
  .bar {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    padding: 10px 16px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }
  .startstop {
    min-width: 96px;
    font-weight: 600;
    background: var(--accent);
    color: var(--on-accent);
    border-color: transparent;
  }
  .startstop.running {
    background: var(--danger);
  }
  .bpm {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .bpm label {
    display: grid;
    grid-template-columns: auto auto;
    align-items: baseline;
    column-gap: 4px;
  }
  .bpm-value {
    font-size: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    min-width: 3ch;
    text-align: right;
  }
  .unit {
    color: var(--text-dim);
    font-size: 0.8rem;
  }
  .bpm input {
    grid-column: 1 / -1;
    width: 120px;
  }
  .bpm > button {
    width: 36px;
    padding: 6px 0;
  }
  .vol {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .vol input {
    width: 80px;
  }
  .beats {
    display: flex;
    gap: 6px;
    margin-left: auto;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--border);
    transition: background 40ms;
  }
  .dot.down {
    outline: 1px solid var(--text-dim);
  }
  .dot.on {
    background: var(--accent);
  }
  .dot.on.down {
    background: var(--warn);
  }
  .locked {
    opacity: 0.85;
  }
</style>
