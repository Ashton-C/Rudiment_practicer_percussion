<script lang="ts">
  import { offsetStats, verdict } from '../lib/timing/stats';
  import { calibratedMs, hitLog, settings, transport, type HitRecord } from '../lib/state.svelte';

  let { onCalibrate }: { onCalibrate: () => void } = $props();

  /** The offset we show: calibrated when possible, raw otherwise. */
  const shown = (h: HitRecord) => calibratedMs(h) ?? h.rawMs;

  let timed = $derived(hitLog.hits.filter((h) => shown(h) !== null));
  let stats = $derived(offsetStats(timed.map((h) => shown(h)! / 1000)));
  let byHand = $derived(
    (['L', 'R'] as const).map((hand) => {
      const xs = timed.filter((h) => h.hand === hand).map((h) => shown(h)! / 1000);
      return { hand, ...offsetStats(xs) };
    }),
  );
  let uncalibrated = $derived(timed.some((h) => calibratedMs(h) === null));
  let recent = $derived(hitLog.hits.slice(-12).reverse());
  let anyCalibration = $derived(Object.keys(settings.calibration).length > 0);

  const ms = (s: number) => (Number.isFinite(s) ? `${s >= 0 ? '+' : ''}${(s * 1000).toFixed(1)}` : '—');
  const abs = (s: number) => (Number.isFinite(s) ? (s * 1000).toFixed(1) : '—');
  const cls = (v: number | null) =>
    v === null ? '' : Math.abs(v) < 10 ? 'good' : Math.abs(v) < 25 ? 'warn' : 'bad';
</script>

<div class="log">
  {#if !anyCalibration}
    <div class="banner">
      Not calibrated yet. Offsets below include your device's latency.
      <button onclick={onCalibrate}>Calibrate now</button>
    </div>
  {/if}

  {#if !transport.running && hitLog.hits.length === 0}
    <p class="dim">Start the metronome (Space) and play on the pads (F / J, or tap them). Every hit is measured against the nearest click.</p>
  {/if}

  <div class="summary">
    <div class="big">
      <span class="v">{ms(stats.meanOffset)}<small> ms</small></span>
      <span class="k">avg offset · {verdict(stats.meanOffset)}</span>
    </div>
    <div class="big">
      <span class="v">±{abs(stats.stdDev)}<small> ms</small></span>
      <span class="k">consistency (std dev)</span>
    </div>
    <div class="big">
      <span class="v">{abs(stats.meanAbsOffset)}<small> ms</small></span>
      <span class="k">avg distance from click</span>
    </div>
    <div class="big">
      <span class="v">{stats.n}</span>
      <span class="k">timed hits</span>
    </div>
  </div>

  <div class="hands">
    {#each byHand as h}
      <span><strong>{h.hand}</strong> {ms(h.meanOffset)} ms · ±{abs(h.stdDev)} · n={h.n}</span>
    {/each}
    <button onclick={() => (hitLog.hits = [])} disabled={hitLog.hits.length === 0}>Reset</button>
  </div>
  {#if uncalibrated && anyCalibration}
    <p class="dim small">Some hits came from an input you haven't calibrated, so they show raw offsets.</p>
  {/if}

  {#if recent.length}
    <table>
      <thead>
        <tr><th>Hand</th><th>Input</th><th>Raw</th><th>Calibrated</th></tr>
      </thead>
      <tbody>
        {#each recent as h (h.id)}
          {@const c = calibratedMs(h)}
          <tr>
            <td>{h.hand}</td>
            <td>{h.source}</td>
            <td>{h.rawMs === null ? '—' : `${h.rawMs >= 0 ? '+' : ''}${h.rawMs.toFixed(1)}`}</td>
            <td class={cls(c)}>{c === null ? '—' : `${c >= 0 ? '+' : ''}${c.toFixed(1)}`}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--warn) 15%, transparent);
    margin-bottom: 12px;
  }
  .summary {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
  }
  .big {
    display: flex;
    flex-direction: column;
    padding: 12px;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .v {
    font-size: 1.6rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .v small {
    font-size: 0.8rem;
    font-weight: 400;
    color: var(--text-dim);
  }
  .k {
    font-size: 0.8rem;
    color: var(--text-dim);
  }
  .hands {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 20px;
    margin: 12px 0;
    font-variant-numeric: tabular-nums;
  }
  .hands button {
    margin-left: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: 0.9rem;
  }
  th,
  td {
    text-align: left;
    padding: 4px 8px;
    border-bottom: 1px solid var(--border);
  }
  th {
    color: var(--text-dim);
    font-weight: 500;
  }
  .good {
    color: var(--good);
  }
  .warn {
    color: var(--warn);
  }
  .bad {
    color: var(--danger);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
