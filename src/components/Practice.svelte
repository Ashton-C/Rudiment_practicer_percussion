<script lang="ts">
  import Notation from './Notation.svelte';
  import Results from './Results.svelte';
  import HitLog from './HitLog.svelte';
  import { FAMILY_LABEL, RUDIMENTS } from '../lib/rudiments/library';
  import {
    audio,
    currentRudiment,
    estimatedOutputLatencyMs,
    HIGH_LATENCY_MS,
    settings,
    transport,
  } from '../lib/state.svelte';
  import { COUNT_IN_BARS, cancel, dismissResult, session, startDemo, startTest } from '../lib/practice/session.svelte';
  import { recentTests, type TestRecord } from '../lib/db';

  let { onCalibrate }: { onCalibrate: () => void } = $props();

  let rudiment = $derived(currentRudiment());
  let families = $derived(
    (Object.keys(FAMILY_LABEL) as (keyof typeof FAMILY_LABEL)[]).map((f) => ({
      f,
      label: FAMILY_LABEL[f],
      items: RUDIMENTS.filter((r) => r.family === f),
    })),
  );
  let busy = $derived(session.phase === 'countin' || session.phase === 'testing' || session.phase === 'demo');
  let calibrated = $derived(Object.keys(settings.calibration).length > 0);
  // Re-check latency when calibration changes or the metronome starts (outputLatency settles once audio runs).
  let latencyMs = $derived.by(() => {
    void settings.calibration;
    void transport.running;
    return audio.ready ? estimatedOutputLatencyMs() : 0;
  });
  let showLatencyTip = $derived(
    latencyMs > HIGH_LATENCY_MS && settings.padSounds && !settings.latencyTipDismissed,
  );

  let recent = $state<TestRecord[]>([]);
  $effect(() => {
    const id = rudiment.id;
    void session.saved;
    recentTests(id).then((r) => (recent = r));
  });

  function pick(id: string) {
    if (busy) cancel();
    dismissResult();
    settings.rudimentId = id;
  }

  function test() {
    dismissResult();
    startTest(rudiment);
  }

  function retry(delta: number) {
    settings.bpm = Math.min(300, Math.max(30, settings.bpm + delta));
    test();
  }

  function useTempo(bpm: number) {
    settings.bpm = bpm;
  }
</script>

<div class="practice">
  <div class="top">
    <select value={rudiment.id} onchange={(e) => pick(e.currentTarget.value)} aria-label="Rudiment">
      {#each families as fam}
        <optgroup label={fam.label}>
          {#each fam.items as r}
            <option value={r.id}>{r.name}</option>
          {/each}
        </optgroup>
      {/each}
    </select>
    <span class="meta dim">
      PAS #{rudiment.pasNumber} · start at
      <button class="link" onclick={() => useTempo(rudiment.defaultBpm)} disabled={transport.locked}>{rudiment.defaultBpm}</button>
      · goal
      <button class="link" onclick={() => useTempo(rudiment.masteryBpm)} disabled={transport.locked}>{rudiment.masteryBpm}</button>
      BPM{#if rudiment.tempoSource === 'provisional'}<span title="Provisional tempo, still to be checked against published benchmarks">*</span>{/if}
    </span>
  </div>

  {#if showLatencyTip}
    <div class="banner latency" role="status">
      <span>
        Your audio looks delayed by about <strong>{Math.round(latencyMs)} ms</strong> (usually Bluetooth). Scoring
        compensates, but pad sounds will feel late. Wired headphones fix it. Otherwise, try playing with pad sounds off.
      </span>
      <span class="banner-actions">
        <button onclick={() => (settings.padSounds = false)}>Turn pad sounds off</button>
        <button onclick={() => (settings.latencyTipDismissed = true)}>Dismiss</button>
      </span>
    </div>
  {/if}

  <Notation {rudiment} />

  {#if rudiment.tips}<p class="tips dim">{rudiment.tips}</p>{/if}

  {#if session.phase === 'countin' || session.phase === 'testing'}
    <div class="status" aria-live="polite">
      {#if session.phase === 'countin'}
        <span class="big">Count-in · {session.bar}</span>
        <span class="dim">Start playing whenever you're ready. The click stops after {COUNT_IN_BARS} bars.</span>
      {:else}
        <span class="big">Bar {Math.min(session.bar, session.totalBars)} / {session.totalBars}</span>
        <span class="dim">Click is off. Keep the time.</span>
      {/if}
      {#if session.lastOffsetMs !== null}
        <span class="live" class:early={session.lastOffsetMs < 0}>
          {session.lastOffsetMs >= 0 ? '+' : ''}{session.lastOffsetMs.toFixed(0)} ms
        </span>
      {/if}
      <button onclick={cancel}>Cancel</button>
    </div>
  {:else if session.phase === 'demo'}
    <div class="status">
      <span class="big">{session.bar <= 0 ? 'Listen…' : `Demo · bar ${session.bar}/2`}</span>
      <button onclick={cancel}>Stop</button>
    </div>
  {:else if session.phase === 'done' && session.result}
    <Results record={session.result} onRetry={retry} onClose={dismissResult} />
  {:else}
    <div class="actions">
      <button class="primary" onclick={test}>Timing test · {settings.bpm} BPM</button>
      <button onclick={() => startDemo(rudiment)}>▶ Demo</button>
      <span class="dim small">{COUNT_IN_BARS} bars of click, then {settings.testBars} bars on your own.</span>
    </div>
    {#if !calibrated}
      <p class="banner">
        Not calibrated yet, so results will include your device's latency.
        <button onclick={onCalibrate}>Calibrate</button>
      </p>
    {/if}
  {/if}

  {#if recent.length && session.phase !== 'done'}
    <div class="recent">
      <span class="dim small">Recent tests:</span>
      {#each recent as t}
        <span class="chip" class:pass={t.analysis.pass} title={new Date(t.at).toLocaleString()}>
          {t.analysis.score} @ {t.bpm}
        </span>
      {/each}
    </div>
  {/if}

  {#if !busy && session.phase !== 'done'}
    <details class="free" open={transport.running}>
      <summary>Free play stats</summary>
      <HitLog {onCalibrate} />
    </details>
  {/if}
</div>

<style>
  .practice {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }
  .top select {
    font-weight: 600;
    font-size: 1.05rem;
  }
  .meta {
    font-size: 0.9rem;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline dotted;
    font-variant-numeric: tabular-nums;
  }
  .tips {
    margin: 0;
    font-size: 0.9rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    padding: 12px 14px;
    border: 1px solid var(--accent);
    border-radius: 10px;
    background: var(--surface);
  }
  .status button {
    margin-left: auto;
  }
  .big {
    font-size: 1.3rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .live {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--warn);
  }
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 0;
    padding: 8px 12px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--warn) 15%, transparent);
  }
  .banner-actions {
    display: flex;
    gap: 8px;
  }
  .recent {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .chip {
    font-size: 0.8rem;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid var(--border);
    font-variant-numeric: tabular-nums;
  }
  .chip.pass {
    border-color: var(--good);
    color: var(--good);
  }
  .free summary {
    cursor: pointer;
    color: var(--text-dim);
    margin-bottom: 8px;
  }
  .small {
    font-size: 0.85rem;
  }
</style>
