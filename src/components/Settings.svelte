<script lang="ts">
  import { settings, type InputSource, type PadId } from '../lib/state.svelte';

  let rebinding = $state<PadId | null>(null);

  function captureKey(e: KeyboardEvent) {
    if (!rebinding) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== 'Escape' && e.code !== 'Space') settings.keys[rebinding] = e.code;
    rebinding = null;
  }

  function clearCalibration(source: InputSource) {
    delete settings.calibration[source];
  }

  const label = (code: string) => code.replace(/^Key/, '').replace(/^Digit/, '');
</script>

<svelte:window onkeydowncapture={captureKey} />

<div class="settings">
  <fieldset>
    <legend>Pad → hand</legend>
    <label><input type="radio" bind:group={settings.handMapping} value="normal" /> Left pad = left hand (default)</label>
    <label><input type="radio" bind:group={settings.handMapping} value="swapped" /> Swapped (left pad = right hand)</label>
    <label><input type="radio" bind:group={settings.handMapping} value="free" /> Free (either pad, any hand; sticking not checked)</label>
  </fieldset>

  <fieldset>
    <legend>Sound &amp; feel</legend>
    <label><input type="checkbox" bind:checked={settings.padSounds} /> Pad sounds</label>
    <p class="dim hint">
      Turn off when using Bluetooth headphones (pad sounds arrive 150–300 ms late) or when playing on a real practice
      pad. Timing is scored the same either way.
    </p>
    <label><input type="checkbox" bind:checked={settings.visualPulse} /> Visual beat pulse (flashes the screen edge on each beat)</label>
  </fieldset>

  <fieldset>
    <legend>Timing test</legend>
    <label class="row">
      <span>Silent bars</span>
      <input type="range" min="2" max="16" step="1" bind:value={settings.testBars} />
      <span class="num">{settings.testBars}</span>
    </label>
    <label><input type="checkbox" bind:checked={settings.liveFeedback} /> Show early/late feedback during the test</label>
    <label><input type="checkbox" bind:checked={settings.blindMode} /> Blind mode (hide the playhead once the click stops)</label>
    <label><input type="checkbox" bind:checked={settings.scoreCountIn} /> Score the count-in bars too</label>
    <label>
      <input type="checkbox" bind:checked={settings.strictSticking} disabled={settings.handMapping === 'free'} />
      Strict sticking (a wrong-hand hit counts as a miss)
    </label>
  </fieldset>

  <fieldset>
    <legend>Keys</legend>
    {#each ['left', 'right'] as const as pad}
      <div class="row">
        <span>{pad === 'left' ? 'Left' : 'Right'} pad</span>
        <button data-capture-keys onclick={() => (rebinding = pad)}>
          {rebinding === pad ? 'Press a key…' : label(settings.keys[pad])}
        </button>
      </div>
    {/each}
  </fieldset>

  <fieldset>
    <legend>Volume</legend>
    <label class="row">
      <span>Pads</span>
      <input type="range" min="0" max="1" step="0.01" bind:value={settings.padVolume} />
    </label>
    <label class="row">
      <span>Metronome</span>
      <input type="range" min="0" max="1" step="0.01" bind:value={settings.metronomeVolume} />
    </label>
  </fieldset>

  <fieldset>
    <legend>Calibration</legend>
    {#each ['keyboard', 'mouse', 'touch'] as const as source}
      <div class="row">
        <span>{source}</span>
        {#if settings.calibration[source]}
          <span class="num">{settings.calibration[source]!.offsetMs.toFixed(1)} ms</span>
          <button onclick={() => clearCalibration(source)}>Clear</button>
        {:else}
          <span class="dim">not calibrated</span>
        {/if}
      </div>
    {/each}
  </fieldset>

</div>

<style>
  .settings {
    max-width: 520px;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: 10px;
    margin: 0 0 14px;
    padding: 10px 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  legend {
    padding: 0 6px;
    font-weight: 600;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .row > span:first-child {
    min-width: 90px;
    text-transform: capitalize;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .hint {
    margin: -4px 0 4px 24px;
    font-size: 0.85rem;
  }
</style>
