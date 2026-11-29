<script lang="ts">
  import { onMount } from 'svelte';
  import MetronomeBar from './components/MetronomeBar.svelte';
  import Pads from './components/Pads.svelte';
  import Calibration from './components/Calibration.svelte';
  import Practice from './components/Practice.svelte';
  import Settings from './components/Settings.svelte';
  import {
    audio,
    getEngine,
    getMetronome,
    initAudio,
    registerHit,
    settings,
    transport,
    currentRudiment,
    type PadId,
  } from './lib/state.svelte';
  import { session, tickSession } from './lib/practice/session.svelte';

  // Visual beat pulse: helps when audio is delayed (Bluetooth) or pad sounds are off.
  // Hidden during the silent bars of a test, since that would defeat the test.
  let showPulse = $derived(
    settings.visualPulse && transport.running && transport.beat >= 0 && session.phase !== 'testing',
  );

  let tab = $state<'practice' | 'calibrate' | 'settings'>('practice');

  // Push metronome settings into the engine whenever they change.
  $effect(() => {
    if (!audio.ready || transport.locked) return;
    getMetronome().update({
      bpm: settings.bpm,
      subdivision: settings.subdivision,
      beatsPerBar: settings.beatsPerBar,
    });
  });
  // The metronome's bar length follows the selected rudiment (some are in 3/4).
  $effect(() => {
    settings.beatsPerBar = currentRudiment().beatsPerBar;
  });
  $effect(() => {
    if (!audio.ready) return;
    getEngine().metronomeVolume = settings.metronomeVolume;
    getEngine().padVolume = settings.padVolume;
  });

  // Animation loop: expose the as-heard beat position to the UI.
  onMount(() => {
    let raf = 0;
    const loop = () => {
      if (audio.ready) {
        const m = getMetronome();
        const now = getEngine().perfToAudio(performance.now());
        transport.heardNow = now;
        transport.running = m.running;
        transport.beatPos = m.running ? m.beatAt(now) : NaN;
        transport.beat = m.running ? Math.floor(transport.beatPos) : -1;
        tickSession(now);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });

  // Keyboard input. event.timeStamp is when the key went down, not when we got here.
  function onKeydown(e: KeyboardEvent) {
    if (e.repeat || !audio.ready) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el?.closest('input, select, textarea, [data-capture-keys]')) return;
    const pad = (Object.keys(settings.keys) as PadId[]).find((p) => settings.keys[p] === e.code);
    if (pad) {
      e.preventDefault();
      registerHit(pad, 'keyboard', e.timeStamp);
      return;
    }
    if (e.code === 'Space' && !transport.locked) {
      e.preventDefault();
      toggleMetronome();
    }
  }

  function toggleMetronome() {
    const m = getMetronome();
    if (m.running) m.stop();
    else m.start();
    transport.running = m.running;
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if !audio.ready}
  <div class="unlock">
    <div class="unlock-card">
      <h1>Rudiment Practicer</h1>
      <p>Browsers need a tap before they'll play sound.</p>
      <button class="primary big" onclick={initAudio}>Tap to enable audio</button>
      <p class="hint">Wired headphones give the most accurate timing.</p>
    </div>
  </div>
{/if}

{#if showPulse}
  {#key transport.beat}
    <div class="pulse" class:down={transport.beat % settings.beatsPerBar === 0} aria-hidden="true"></div>
  {/key}
{/if}

<div class="shell">
  <MetronomeBar onToggle={toggleMetronome} />

  <main>
    <nav class="tabs" aria-label="Sections">
      <button class:active={tab === 'practice'} onclick={() => (tab = 'practice')}>Practice</button>
      <button class:active={tab === 'calibrate'} onclick={() => (tab = 'calibrate')}>Calibrate</button>
      <button class:active={tab === 'settings'} onclick={() => (tab = 'settings')}>Settings</button>
    </nav>

    <section class="panel">
      {#if tab === 'practice'}
        <Practice onCalibrate={() => (tab = 'calibrate')} />
      {:else if tab === 'calibrate'}
        <Calibration />
      {:else}
        <Settings />
      {/if}
    </section>
  </main>

  <Pads />
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    max-width: 960px;
    margin: 0 auto;
  }
  main {
    flex: 1;
    padding: 0 16px;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .tabs {
    display: flex;
    gap: 4px;
    margin: 12px 0 14px;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    padding: 8px 12px;
    color: var(--text-dim);
    font-weight: 500;
  }
  .tabs button.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  .panel {
    flex: 1;
  }
  .pulse {
    position: fixed;
    inset: 0;
    z-index: 50;
    pointer-events: none;
    animation: pulse 180ms ease-out forwards;
    --pulse: var(--accent);
  }
  .pulse.down {
    --pulse: var(--warn);
  }
  @keyframes pulse {
    from {
      box-shadow: inset 0 0 0 10px color-mix(in srgb, var(--pulse) 85%, transparent);
    }
    to {
      box-shadow: inset 0 0 0 10px transparent;
    }
  }
  .unlock {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(4px);
    padding: 16px;
  }
  .unlock-card {
    text-align: center;
    max-width: 360px;
  }
  .unlock h1 {
    margin: 0 0 8px;
    font-size: 1.6rem;
  }
  .unlock p {
    color: var(--text-dim);
  }
  .hint {
    font-size: 0.85rem;
  }
  .big {
    font-size: 1.1rem;
    padding: 14px 24px;
    margin: 12px 0;
  }
</style>
