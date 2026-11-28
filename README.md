# Rudiment Practicer

A browser-based drum rudiment trainer: two pads, an always-on metronome, and timing feedback in milliseconds. See [docs/PLAN.md](docs/PLAN.md) for the full plan.

## Status: Phase 0 (timing spike)

What works now:
- **Metronome:** a lookahead scheduler on the Web Audio clock. Start/stop with Space, set BPM (30–300), tap tempo, choose quarters/8ths/triplets/16ths, adjust volume, and watch the beat dots.
- **Two pads:** keyboard (F / J, rebindable), mouse, or touch. Each pad can be Click, Snare, Hi-hat or Bass drum (all synthesized).
- **Timing log:** every hit is measured against the nearest click, showing avg offset (rushing or dragging), std dev, and a per-hand split.
- **Calibration:** tap along to 16 clicks at 90 BPM. The app takes the robust median as your device latency. Keyboard, mouse and touch are calibrated separately. Recent runs are shown so you can check stability (Phase 0 exit criteria: runs agree within 5 ms).
- **Settings:** pad→hand mapping, key bindings, volumes, calibration values. Saved in the browser.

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
