# Rudiment Practicer

A browser-based drum rudiment trainer: two pads, an always-on metronome, and timing feedback in milliseconds. See [docs/PLAN.md](docs/PLAN.md) for the full plan.

## Status: Phase 1+ (MVP practice loop)

- **39 PAS rudiments:** all except #35 Single Dragadiddle, which is pending a sticking check. Each shows 2 bars of notation (VexFlow) with sticking, accents, grace notes and a playhead.
- **Metronome:** always visible. Lookahead scheduler on the Web Audio clock, with BPM, tap tempo, subdivisions and volume. Space starts and stops it.
- **Two pads:** keyboard (F / J, rebindable), mouse or touch. Each pad can be Click, Snare, Hi-hat or Bass drum. A pad flashes green, amber or red by timing.
- **Timing test:** 2 bars of click, then N silent bars (default 4). The results show score, pass/fail, rushing/dragging, consistency, accuracy, tempo drift, a left vs right split, and a per-note chart. Results are saved to IndexedDB.
- **Demo:** plays the rudiment through the pads.
- **Free play:** with the metronome running, each hit is scored against the nearest note of the selected rudiment. Wrong-hand hits are flagged.
- **Calibration:** measures device latency per input type (keyboard, mouse, touch).
- **Bluetooth help:** a pad sounds on/off toggle, a visual beat pulse, and a warning when audio looks delayed.
- **Settings:** pad→hand mapping (normal, swapped or free), silent bars, live feedback during tests (off by default), blind mode, scoring the count-in, strict sticking, keys, volumes.

The mastery tempos are **provisional** (marked with * in the UI) until they're checked against published benchmarks.

## Develop

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # unit tests (timing math, calibration)
npm run check   # svelte-check / TypeScript
npm run build   # static build in dist/
```

Stack: Vite, Svelte 5, TypeScript, Vitest. No backend.

## Deploy

`.github/workflows/pages.yml` deploys `main` to GitHub Pages. To turn it on, set **Settings → Pages → Source** to "GitHub Actions".
