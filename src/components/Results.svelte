<script lang="ts">
  import type { TestRecord } from '../lib/db';
  import { getRudiment } from '../lib/rudiments/library';
  import { PASS_ACCURACY, PASS_MEAN_ABS, PASS_SCORE, type NoteResult } from '../lib/timing/analyze';

  let { record, onRetry, onClose }: { record: TestRecord; onRetry: (bpmDelta: number) => void; onClose: () => void } =
    $props();

  let a = $derived(record.analysis);
  let rudiment = $derived(getRudiment(record.rudimentId));

  const ms = (s: number) => (Number.isFinite(s) ? `${s >= 0 ? '+' : ''}${(s * 1000).toFixed(1)}` : '—');
  const abs = (s: number) => (Number.isFinite(s) ? (s * 1000).toFixed(1) : '—');

  // ---- Per-note chart ------------------------------------------------------
  const W = 640;
  const H = 200;
  const PAD = { l: 44, r: 12, t: 12, b: 26 };
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;

  let yMax = $derived.by(() => {
    const m = Math.max(30, ...a.notes.filter((n) => n.offset !== null).map((n) => Math.abs(n.offset!) * 1000));
    return Math.ceil(m / 10) * 10;
  });
  const x = (i: number) => PAD.l + (a.notes.length <= 1 ? plotW / 2 : (i / (a.notes.length - 1)) * plotW);
  const y = (offMs: number) => PAD.t + plotH / 2 - (offMs / yMax) * (plotH / 2);
  let ticks = $derived([-yMax, -yMax / 2, 0, yMax / 2, yMax]);
  let barStarts = $derived(
    a.notes.map((n, i) => ({ n, i })).filter(({ n, i }) => i > 0 && n.bar !== a.notes[i - 1].bar),
  );

  let hover = $state<{ i: number; n: NoteResult } | null>(null);
  function onMove(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    if (!a.notes.length) return;
    const i = Math.round(((px - PAD.l) / plotW) * (a.notes.length - 1));
    const ci = Math.max(0, Math.min(a.notes.length - 1, i));
    hover = { i: ci, n: a.notes[ci] };
  }
</script>

<section class="results" aria-labelledby="results-title">
  <header>
    <div>
      <h2 id="results-title">{rudiment?.name ?? record.rudimentId} · {record.bpm} BPM</h2>
      <p class="dim">{record.testBars} silent bars · {a.expected} notes scored</p>
    </div>
    <div class="score" class:pass={a.pass}>
      <span class="num">{a.score}</span>
      <span class="badge">{a.pass ? '✓ Pass' : '✗ Not yet'}</span>
    </div>
  </header>

  {#if !record.calibrated}
    <p class="banner">Some hits came from an uncalibrated input, so these numbers include device latency.</p>
  {/if}

  <div class="headline">
    <strong>{a.verdict}</strong>
    {#if Number.isFinite(a.stats.meanOffset)}
      <span class="dim">· avg {ms(a.stats.meanOffset)} ms ({a.stats.meanOffset < 0 ? 'early' : 'late'})</span>
    {/if}
  </div>

  <div class="tiles">
    <div class="tile">
      <span class="v">±{abs(a.stats.stdDev)}<small> ms</small></span>
      <span class="k">consistency</span>
    </div>
    <div class="tile">
      <span class="v">{abs(a.stats.meanAbsOffset)}<small> ms</small></span>
      <span class="k">avg distance</span>
    </div>
    <div class="tile">
      <span class="v">{Math.round(a.accuracy * 100)}<small>%</small></span>
      <span class="k">{a.matched}/{a.expected} hit · {a.extras} extra</span>
    </div>
    <div class="tile">
      <span class="v">{a.driftBpm >= 0 ? '+' : ''}{a.driftBpm.toFixed(1)}<small> BPM</small></span>
      <span class="k">{Math.abs(a.driftBpm) < 0.5 ? 'steady tempo' : a.driftBpm > 0 ? 'sped up' : 'slowed down'}</span>
    </div>
  </div>

  <table class="hands">
    <thead><tr><th>Hand</th><th>Avg offset</th><th>Consistency</th><th>Notes</th></tr></thead>
    <tbody>
      {#each ['L', 'R'] as const as h}
        <tr>
          <td><span class="key key-{h}" aria-hidden="true"></span>{h === 'L' ? 'Left' : 'Right'}</td>
          <td>{ms(a.perHand[h].meanOffset)} ms</td>
          <td>±{abs(a.perHand[h].stdDev)} ms</td>
          <td>{a.perHand[h].n}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if a.stickingErrors > 0}
    <p class="warn">{a.stickingErrors} sticking {a.stickingErrors === 1 ? 'error' : 'errors'} (wrong hand).</p>
  {/if}

  <figure>
    <figcaption>
      <span>Offset per note (ms) · early below the line, late above</span>
      <span class="legend">
        <span><span class="key key-L" aria-hidden="true"></span>Left</span>
        <span><span class="key key-R" aria-hidden="true"></span>Right</span>
        <span><span class="miss-key" aria-hidden="true">×</span>Missed</span>
      </span>
    </figcaption>
    <div class="chart-wrap">
      <svg
        viewBox="0 0 {W} {H}"
        role="img"
        aria-label="Timing offset of each note"
        onpointermove={onMove}
        onpointerleave={() => (hover = null)}
      >
        <rect class="band" x={PAD.l} width={plotW} y={y(PASS_MEAN_ABS * 1000)} height={y(-PASS_MEAN_ABS * 1000) - y(PASS_MEAN_ABS * 1000)} />
        {#each ticks as t}
          <line class:zero={t === 0} class="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          <text class="tick" x={PAD.l - 6} y={y(t)} dy="0.32em" text-anchor="end">{t > 0 ? '+' : ''}{t}</text>
        {/each}
        {#each barStarts as b}
          <line class="barline" x1={(x(b.i) + x(b.i - 1)) / 2} x2={(x(b.i) + x(b.i - 1)) / 2} y1={PAD.t} y2={H - PAD.b} />
        {/each}
        <text class="tick" x={PAD.l} y={H - 6}>start</text>
        <text class="tick" x={W - PAD.r} y={H - 6} text-anchor="end">end</text>
        {#if hover}
          <line class="cross" x1={x(hover.i)} x2={x(hover.i)} y1={PAD.t} y2={H - PAD.b} />
        {/if}
        {#each a.notes as n, i}
          {#if n.offset === null}
            <text class="miss" x={x(i)} y={H - PAD.b - 2} text-anchor="middle">×</text>
          {:else if n.hand === 'L'}
            <circle class="dot L" cx={x(i)} cy={y(n.offset * 1000)} r="4.5" />
          {:else}
            <rect class="dot R" x={x(i) - 4} y={y(n.offset * 1000) - 4} width="8" height="8" rx="1.5" />
          {/if}
        {/each}
      </svg>
      {#if hover}
        <div class="tip" style="left: {Math.min(85, Math.max(15, (x(hover.i) / W) * 100))}%">
          Note {hover.i + 1} · {hover.n.hand}{hover.n.accent ? ' (accent)' : ''}<br />
          {hover.n.offset === null ? 'missed' : `${ms(hover.n.offset)} ms`}
          {#if hover.n.handOk === false}<br /><span class="warn">wrong hand</span>{/if}
        </div>
      {/if}
    </div>
  </figure>

  <p class="dim small">
    Pass = score ≥ {PASS_SCORE}, ≥ {PASS_ACCURACY * 100}% of notes hit, avg distance ≤ {PASS_MEAN_ABS * 1000} ms (shaded band).
  </p>

  <div class="actions">
    <button class="primary" onclick={() => onRetry(0)}>Retry</button>
    <button onclick={() => onRetry(-4)}>−4 BPM</button>
    <button onclick={() => onRetry(4)}>+4 BPM</button>
    <button onclick={onClose}>Done</button>
  </div>
</section>

<style>
  .results {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    padding: 16px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }
  h2 {
    margin: 0;
    font-size: 1.15rem;
  }
  header p {
    margin: 2px 0 0;
  }
  .score {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .score .num {
    font-size: 2.4rem;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .badge {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--warn);
  }
  .score.pass .badge {
    color: var(--good);
  }
  .banner {
    padding: 8px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--warn) 15%, transparent);
  }
  .headline {
    font-size: 1.2rem;
    margin: 12px 0;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 10px;
  }
  .tile {
    display: flex;
    flex-direction: column;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .v {
    font-size: 1.4rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .v small {
    font-size: 0.75rem;
    font-weight: 400;
    color: var(--text-dim);
  }
  .k {
    font-size: 0.8rem;
    color: var(--text-dim);
  }
  .hands {
    width: 100%;
    margin: 14px 0 4px;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
  }
  .hands th,
  .hands td {
    text-align: left;
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
  }
  .hands th {
    color: var(--text-dim);
    font-weight: 500;
  }
  .key {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    vertical-align: baseline;
  }
  .key-L {
    background: var(--hand-l);
    border-radius: 50%;
  }
  .key-R {
    background: var(--hand-r);
    border-radius: 2px;
  }
  figure {
    margin: 16px 0 0;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 12px;
    font-size: 0.85rem;
    color: var(--text-dim);
    margin-bottom: 6px;
  }
  .legend {
    display: flex;
    gap: 12px;
    color: var(--text);
  }
  .miss-key {
    color: var(--text-dim);
    margin-right: 4px;
  }
  .chart-wrap {
    position: relative;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
    touch-action: pan-y;
  }
  .band {
    fill: color-mix(in srgb, var(--good) 10%, transparent);
  }
  .grid {
    stroke: var(--border);
    stroke-width: 1;
  }
  .grid.zero {
    stroke: var(--text-dim);
  }
  .barline {
    stroke: var(--border);
    stroke-dasharray: 3 3;
  }
  .cross {
    stroke: var(--text-dim);
    stroke-width: 1;
  }
  .tick {
    fill: var(--text-dim);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
  .dot {
    stroke: var(--surface);
    stroke-width: 2;
  }
  .dot.L {
    fill: var(--hand-l);
  }
  .dot.R {
    fill: var(--hand-r);
  }
  .miss {
    fill: var(--danger);
    font-size: 13px;
    font-weight: 700;
  }
  .tip {
    position: absolute;
    top: 0;
    transform: translateX(-50%);
    padding: 6px 8px;
    font-size: 0.8rem;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    pointer-events: none;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
