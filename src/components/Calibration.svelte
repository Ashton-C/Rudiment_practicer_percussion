<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    CAL_BPM,
    CAL_LEAD_IN,
    CAL_TAP_BEATS,
    computeCalibration,
  } from '../lib/timing/calibration';
  import { stdDev } from '../lib/timing/stats';
  import {
    capture,
    getEngine,
    getMetronome,
    onHit,
    settings,
    transport,
    type InputSource,
    type StoredCalibration,
  } from '../lib/state.svelte';

  const SOURCE_LABEL: Record<InputSource, string> = { keyboard: 'Keyboard', mouse: 'Mouse', touch: 'Touch' };
  const END_BEAT = CAL_LEAD_IN + CAL_TAP_BEATS;

  let phase = $state<'idle' | 'running' | 'done'>('idle');
  let taps = $state<{ source: InputSource; offset: number }[]>([]);
  let result = $state<StoredCalibration | null>(null);
  let failReason = $state<string | null>(null);
  let unsub: (() => void) | null = null;

  let outputLatencyMs = $derived(phase !== 'running' ? getEngine().reportedOutputLatency * 1000 : 0);
  let clockMode = $derived(phase === 'idle' || phase === 'done' ? getEngine().clockMode : 'output');

  function start() {
    const m = getMetronome();
    m.stop();
    transport.locked = true;
    capture.active = true;
    taps = [];
    result = null;
    failReason = null;
    m.update({ bpm: CAL_BPM, subdivision: 1, beatsPerBar: 4 });
    m.start();
    unsub = onHit((h) => {
      const beat = Math.round(m.beatAt(h.time));
      if (beat < CAL_LEAD_IN || beat >= END_BEAT) return;
      taps.push({ source: h.source, offset: h.time - m.timeOf(beat) });
    });
    phase = 'running';
  }

  function cleanup() {
    unsub?.();
    unsub = null;
    if (phase === 'running') getMetronome().stop();
    capture.active = false;
    transport.locked = false; // App's effect restores the user's metronome settings
  }

  function cancel() {
    cleanup();
    phase = 'idle';
  }

  function finish() {
    cleanup();
    phase = 'done';
    // Calibrate whichever input the user mostly tapped with.
    const counts = new Map<InputSource, number>();
    for (const t of taps) counts.set(t.source, (counts.get(t.source) ?? 0) + 1);
    const source = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!source) {
      failReason = 'No taps registered. Tap a pad (or press F / J) along with the click.';
      return;
    }
    const r = computeCalibration(taps.filter((t) => t.source === source).map((t) => t.offset));
    if (!r.ok) {
      failReason = r.reason ?? 'Calibration failed.';
      return;
    }
    const stored: StoredCalibration = { ...r, source, at: new Date().toISOString() };
    settings.calibration[source] = stored;
    settings.calibrationHistory.push(stored);
    if (settings.calibrationHistory.length > 50) settings.calibrationHistory.shift();
    result = stored;
  }

  $effect(() => {
    if (phase === 'running' && transport.beat >= END_BEAT) finish();
  });

  onDestroy(() => {
    if (phase === 'running') cleanup();
  });

  let beat = $derived(transport.beat);
  let historyBySource = $derived(
    (['keyboard', 'mouse', 'touch'] as InputSource[])
      .map((s) => {
        const runs = settings.calibrationHistory.filter((c) => c.source === s).slice(-5);
        return { source: s, runs, spread: runs.length >= 2 ? stdDev(runs.map((r) => r.offsetMs)) : NaN };
      })
      .filter((h) => h.runs.length > 0),
  );

  const fmt = (ms: number) => `${ms >= 0 ? '+' : ''}${ms.toFixed(1)} ms`;
</script>

<div class="cal">
  {#if phase === 'running'}
    <div class="stage">
      {#if beat < CAL_LEAD_IN}
        <p class="label">Listen…</p>
        <p class="count">{Math.max(1, CAL_LEAD_IN - Math.max(0, beat))}</p>
        <p class="label">then tap along on every click</p>
      {:else}
        <p class="label">Tap on every click</p>
        <p class="count">{Math.min(CAL_TAP_BEATS, beat - CAL_LEAD_IN + 1)}<span>/{CAL_TAP_BEATS}</span></p>
        <p class="label">{taps.length} taps</p>
      {/if}
      <button onclick={cancel}>Cancel</button>
    </div>
  {:else}
    <p>
      Every device adds its own delay between your tap and the app seeing it. Calibration measures that delay
      so the timing numbers reflect <em>you</em>, not your hardware.
    </p>
    <ol>
      <li>Use the same input you'll practise with (keyboard, mouse, or touch). Each is calibrated separately.</li>
      <li>You'll hear {CAL_LEAD_IN} clicks at {CAL_BPM} BPM, then tap along for {CAL_TAP_BEATS} more.</li>
      <li>Tap exactly on the click, as steadily as you can.</li>
    </ol>

    {#if outputLatencyMs > 100}
      <p class="warn">
        Your browser reports {outputLatencyMs.toFixed(0)} ms of output latency. That usually means Bluetooth
        audio. Calibration will compensate, but wired headphones are far more consistent.
      </p>
    {/if}

    <button class="primary" onclick={start}>{phase === 'done' ? 'Run again' : 'Start calibration'}</button>

    {#if phase === 'done'}
      {#if result}
        <div class="result">
          <h3>{SOURCE_LABEL[result.source]} calibrated</h3>
          <dl>
            <dt>Latency</dt>
            <dd>{fmt(result.offsetMs)}</dd>
            <dt>Spread</dt>
            <dd>±{result.spreadMs.toFixed(1)} ms</dd>
            <dt>Taps used</dt>
            <dd>{result.kept} ({result.rejected} rejected)</dd>
          </dl>
          {#if result.spreadMs > 20}
            <p class="warn">That was a bit uneven. Run it again for a steadier reading.</p>
          {/if}
        </div>
      {:else}
        <p class="warn">{failReason}</p>
      {/if}
    {/if}

    {#if historyBySource.length}
      <h3>Recent runs</h3>
      <p class="dim">
        Phase 0 exit check: run calibration 3+ times on the same setup. The runs should agree within 5 ms.
      </p>
      {#each historyBySource as h}
        <div class="hist">
          <strong>{SOURCE_LABEL[h.source]}</strong>
          <span class="runs">{h.runs.map((r) => r.offsetMs.toFixed(1)).join(' · ')} ms</span>
          {#if Number.isFinite(h.spread)}
            <span class:ok={h.runs.length >= 3 && h.spread < 5} class="spread">
              run-to-run ±{h.spread.toFixed(1)} ms
              {#if h.runs.length >= 3}{h.spread < 5 ? '✓ stable' : '✗ unstable'}{/if}
            </span>
          {/if}
        </div>
      {/each}
    {/if}

    <p class="dim small">Clock mapping: {clockMode === 'output' ? 'audio output timestamps' : 'fallback (reported latency)'}</p>
  {/if}
</div>

<style>
  .cal {
    max-width: 640px;
  }
  .stage {
    text-align: center;
    padding: 24px 0;
  }
  .count {
    font-size: 4.5rem;
    font-weight: 800;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .count span {
    font-size: 1.5rem;
    color: var(--text-dim);
  }
  .label {
    color: var(--text-dim);
    margin: 4px 0;
  }
  ol {
    padding-left: 20px;
    color: var(--text-dim);
  }
  .result {
    margin-top: 16px;
    padding: 12px 16px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
  }
  .result h3 {
    margin: 0 0 8px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 16px;
    margin: 0;
  }
  dt {
    color: var(--text-dim);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .hist {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
  }
  .runs {
    color: var(--text-dim);
  }
  .spread {
    color: var(--warn);
  }
  .spread.ok {
    color: var(--good);
  }
  .small {
    font-size: 0.8rem;
    margin-top: 24px;
  }
</style>
