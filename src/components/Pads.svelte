<script lang="ts">
  import { VOICES } from '../lib/audio/engine';
  import { audio, handFor, padFlash, registerHit, settings, type PadId } from '../lib/state.svelte';

  const PADS: PadId[] = ['left', 'right'];

  function keyLabel(code: string) {
    return code.replace(/^Key/, '').replace(/^Digit/, '');
  }

  function down(pad: PadId, e: PointerEvent) {
    if (!audio.ready) return;
    e.preventDefault();
    registerHit(pad, e.pointerType === 'mouse' ? 'mouse' : 'touch', e.timeStamp);
  }
</script>

<div class="pads">
  {#each PADS as pad}
    <div class="pad-wrap">
      {#key padFlash[pad].n}
        <button
          class="pad fb-{padFlash[pad].level}"
          class:flash={padFlash[pad].n > 0}
          onpointerdown={(e) => down(pad, e)}
          aria-label="{pad} pad"
        >
          <span class="hand">{settings.handMapping === 'free' ? 'L/R' : handFor(pad)}</span>
          <span class="key">{keyLabel(settings.keys[pad])}</span>
        </button>
      {/key}
      <select bind:value={settings.pads[pad]} aria-label="{pad} pad sound" disabled={!settings.padSounds} title={settings.padSounds ? '' : 'Pad sounds are off (Settings)'}>
        {#each VOICES as v}
          <option value={v.id}>{v.label}</option>
        {/each}
      </select>
    </div>
  {/each}
</div>

<style>
  .pads {
    position: sticky;
    bottom: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    padding: 16px;
    background: var(--bg);
    border-top: 1px solid var(--border);
  }
  .pad-wrap {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .pad {
    height: clamp(96px, 22vh, 220px);
    border-radius: 18px;
    border: 2px solid var(--border);
    background: radial-gradient(circle at 50% 40%, var(--pad-hi), var(--pad));
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .pad {
    --flash: var(--accent);
  }
  .pad.fb-good {
    --flash: var(--good);
  }
  .pad.fb-warn {
    --flash: var(--warn);
  }
  .pad.fb-bad {
    --flash: var(--danger);
  }
  .pad.flash {
    animation: hit 160ms ease-out;
  }
  @keyframes hit {
    from {
      border-color: var(--flash);
      box-shadow: 0 0 0 5px color-mix(in srgb, var(--flash) 45%, transparent);
      transform: scale(0.985);
    }
  }
  .hand {
    font-size: 2.4rem;
    font-weight: 800;
  }
  .key {
    font-size: 0.85rem;
    color: var(--text-dim);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 1px 6px;
  }
</style>
