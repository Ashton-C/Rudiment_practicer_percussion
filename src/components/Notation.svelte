<script lang="ts">
  import { onMount } from 'svelte';
  import type { Rudiment } from '../lib/rudiments/model';
  import type { NotationLayout } from '../lib/notation/render';
  import { getMetronome, settings, transport } from '../lib/state.svelte';
  import { session } from '../lib/practice/session.svelte';

  let { rudiment }: { rudiment: Rudiment } = $props();

  let host: HTMLDivElement;
  let svgHost: HTMLDivElement;
  let width = $state(0);
  let layout = $state<NotationLayout | null>(null);
  let error = $state<string | null>(null);
  let renderSeq = 0;

  onMount(() => {
    const ro = new ResizeObserver(([e]) => (width = Math.floor(e.contentRect.width)));
    ro.observe(host);
    return () => ro.disconnect();
  });

  $effect(() => {
    const r = rudiment;
    const w = width;
    if (!w) return;
    const seq = ++renderSeq;
    const css = getComputedStyle(host);
    import('../lib/notation/render')
      .then(({ renderRudiment }) =>
        renderRudiment(svgHost, r, {
          width: w,
          color: css.getPropertyValue('--text').trim() || '#000',
          dimColor: css.getPropertyValue('--text-dim').trim() || '#666',
        }),
      )
      .then((l) => {
        if (seq === renderSeq) {
          layout = l;
          error = null;
        }
      })
      .catch((e) => {
        console.error(e);
        error = 'Could not render notation.';
      });
  });

  // Playhead: where in the 2-bar loop the heard audio is right now.
  let playhead = $derived.by(() => {
    if (!layout || !transport.running || !Number.isFinite(transport.beatPos) || transport.beatPos < 0) return null;
    if (settings.blindMode && session.phase === 'testing') return null;
    const r = rudiment;
    const slotPos = (transport.beatPos * r.subdivision) % (2 * r.slotsPerBar);
    const bar = Math.floor(slotPos / r.slotsPerBar);
    const inBar = slotPos - bar * r.slotsPerBar;
    const b = layout.bars[bar];
    const i = Math.floor(inBar);
    const x = b.slotX[i] + (b.slotX[i + 1] - b.slotX[i]) * (inBar - i);
    return { x, top: b.top, height: b.bottom - b.top };
  });
</script>

<div class="notation" bind:this={host}>
  <div bind:this={svgHost} class="svg" aria-hidden="true"></div>
  {#if playhead}
    <div class="playhead" style="transform: translateX({playhead.x}px); top: {playhead.top}px; height: {playhead.height}px"></div>
  {/if}
  {#if error}<p class="warn">{error}</p>{/if}
  <p class="sr-only">
    {rudiment.name}, sticking: {rudiment.slots.map((s) => (s.hand ? (s.accent ? 'accent ' : '') + s.hand : 'rest')).join(' ')}
  </p>
</div>

<style>
  .notation {
    position: relative;
    width: 100%;
    min-height: 140px;
  }
  .svg :global(svg) {
    display: block;
    overflow: visible;
  }
  /* VexFlow hardcodes black on some parts (stems, beams). Theme everything. */
  .svg :global(svg [fill]:not([fill='none'])) {
    fill: var(--text);
  }
  .svg :global(svg [stroke]:not([stroke='none'])) {
    stroke: var(--text);
  }
  .playhead {
    position: absolute;
    left: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--accent);
    border-radius: 1px;
    opacity: 0.85;
    pointer-events: none;
    will-change: transform;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
</style>
