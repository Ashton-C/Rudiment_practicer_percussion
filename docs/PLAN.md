# Rudiment Practicer — Planning Document

Status: Draft v2 · 2026-11-28 (open questions resolved, see §15)

## 1. What we're building

A browser-based practice tool for drum rudiments. You see a rudiment written out over two bars, play it on two virtual pads (left and right hand by default), and the app tells you how tight your timing is. Over time it tracks which rudiments you've mastered and tells you what to practice next, using spaced repetition.

### Goals
- **Timing feedback you can trust.** The headline feature is the "metronome drops out" test. If the millisecond numbers are wrong, nothing else matters.
- **Low friction.** Open the page and start playing. No account, no install.
- **Structured progress.** A rudiment library with mastery levels, plus a daily "practice these" queue.

### Non-goals (for now)
- Accounts, cloud sync, social features
- Native mobile apps (we'll make it a PWA later if needed)
- Full drum-kit notation or song playback
- Audio-input hit detection with a mic (possible later, see §12)

## 2. Core features

| # | Feature | Summary |
|---|---------|---------|
| F1 | Rudiment display | Two bars of notation with sticking (R/L), accents, grace notes, diddles. A playhead follows the beat. |
| F2 | Two pads | Left and right pads. Each one can be set to **Click, Snare, Hi-hat, or Bass drum**. Triggered by keyboard, touch/mouse, or MIDI (later). |
| F3 | Metronome | Always visible. Start/stop, BPM (30–300), tap tempo, subdivision clicks, accent on beat 1, volume. |
| F4 | Timing practice mode | 2 bars of count-in with the click, then the click goes silent. Report avg ms offset, rushing or dragging, consistency, misses. |
| F5 | Mastery library | All rudiments, grouped by family, each with a mastery level and best clean tempo. |
| F6 | Interval-based suggestions | A spaced-repetition queue of what's due today, at what BPM. |

## 3. User flows

### 3.1 Free practice
1. Pick a rudiment from the library (or today's queue).
2. Notation shows. The metronome bar sits pinned at the top.
3. Hit Start on the metronome and play on the pads. Each hit lights up its note and gets a quick early/late tick mark (optional live feedback).

### 3.2 Timing test (F4)
1. Pick a rudiment and BPM, then press **Start Test**.
2. **Count-in:** 2 bars of click, with a visual countdown ("1 2 3 4 / 1 2 3 4"). The user can start playing during the count-in. Those hits are recorded but not scored. Setting: "score count-in bars" (off by default).
3. **Test:** the click goes silent for N bars (default 4, adjustable 2–16 in Settings). The playhead keeps moving by default, with a "blind" option that hides it. Live early/late feedback is **hidden during tests by default**. A Settings toggle turns it on.
4. **Results screen:**
   - Avg offset: e.g. **−12 ms (rushing)** or **+8 ms (dragging)**
   - Consistency: std dev of offsets, e.g. **±14 ms**
   - Tempo drift: slope of offset over time ("you sped up ~3 BPM by the end")
   - Accuracy: hits matched / expected, plus extra hits
   - Per-hand split: L vs R avg offset (this is very useful for rudiments)
   - Per-note chart: offset of every note in the bar layout, colored by hand
   - Score 0–100 and pass/fail against the mastery threshold
5. Retry, bump the BPM, or save to history.

### 3.3 Daily session (F6)
1. The home screen shows "Today: 5 rudiments due · ~12 min".
2. Each item gives a rudiment and a target BPM. Run the timing test.
3. The result feeds into the scheduler, which sets the next due date and the next target BPM.

## 4. Technical architecture

### 4.1 Stack (recommended)
- **Vite + TypeScript + Svelte 5.** Svelte's code is easier to read and has less scaffolding. The app state is moderate (settings, cards, the current session, metronome state), and Svelte 5 runes and stores handle that comfortably. The timing-critical code (audio, input, matching) is plain TS outside any framework, so the choice of UI framework doesn't touch the hard part. Plain Svelte + Vite is enough. We don't need SvelteKit, since there's no server or routing beyond a few screens.
- **App state:** Svelte stores and runes, in `.svelte.ts` modules.
- **Dexie (IndexedDB)** for persistence: history, mastery, settings. Plus JSON export/import.
- **VexFlow** for notation. It handles grace notes, accents, tremolo slashes (diddles/buzz) and sticking annotations. Building our own SVG for flams/drags is a rabbit hole.
- **Vitest** for unit tests, **Playwright** for E2E.
- Hosted as static files (GitHub Pages, Netlify or Vercel). No backend.

### 4.2 Module layout
```
src/
  audio/        AudioEngine, Scheduler, voices (click/snare/hat/kick)
  input/        InputManager (keyboard, pointer, MIDI), latency calibration
  timing/       Matcher, stats, scoring (pure functions, heavily tested)
  rudiments/    data definitions, pattern -> event expansion
  notation/     VexFlow rendering, playhead
  srs/          spaced-repetition scheduler
  store/        Svelte stores/runes + Dexie persistence
  ui/           screens & components
```

The `timing/`, `rudiments/` and `srs/` modules are pure TS with no DOM. That keeps them easy to test.

## 5. Audio engine

### 5.1 Scheduling
`setInterval` or `setTimeout` metronomes jitter by 5–50 ms, which is useless for a timing app. Instead we use the standard **lookahead scheduler** pattern:
- A JS timer wakes up every ~25 ms.
- It schedules every click that falls in the next ~100 ms using `AudioContext.currentTime` and `source.start(when)`.
- The audio clock is sample-accurate, so the clicks land exactly where they should.

All "expected note times" are computed on the **audio clock** (`ctx.currentTime`). Those same timestamps drive the metronome, the playhead and the scoring.

### 5.2 Sounds
- MVP: **synthesized voices** with Web Audio, so there are no sample licensing issues and nothing to download.
  - Click: short sine/square blip, with a higher pitch on the downbeat
  - Snare: noise burst through a bandpass, plus a short tone body
  - Hi-hat: highpassed noise with a very short decay
  - Bass drum: sine with a pitch sweep from 150 Hz to 50 Hz
- Later: optional CC0 one-shot samples loaded into `AudioBuffer`s.
- Pad hits play immediately, without going through the scheduler.
- Accented notes play louder. The velocity comes from MIDI or is fixed for keyboard and touch.

### 5.3 iOS/Safari gotchas
- The AudioContext has to be resumed on the first user gesture. Show a "Tap to enable audio" overlay.
- iOS silent switch: use the `navigator.audioSession.type = 'playback'` hint where it's supported, and document it.

## 6. Input & latency (the hard part)

### 6.1 Input sources
- **Keyboard:** default bindings `F` = left, `J` = right (configurable). Ignore key-repeat. Use `keydown` only.
- **Pointer/touch:** use `pointerdown` on the pad elements, not `click` (which adds delay). Set `touch-action: none`.
- **Web MIDI (Phase 2):** map any note to L or R. MIDI velocity drives accent detection. Chromium supports it. Safari doesn't.

### 6.2 Timestamping
- Capture `event.timeStamp` (a high-res DOMHighResTimeStamp on the `performance.now()` clock). Don't use the time the handler happened to run.
- Convert to the audio clock with `ctx.getOutputTimestamp()`, which returns a `{contextTime, performanceTime}` pair. Refresh that pair regularly.

### 6.3 Latency compensation
The offset the user sees has to strip out two system delays:
- **Output latency:** clicks reach the ear `ctx.outputLatency + ctx.baseLatency` after they're scheduled. Bluetooth headphones can add 150–300 ms.
- **Input latency:** keyboard and touchscreen delay, usually 5–40 ms, and it varies by device.

Browser-reported values are unreliable, so we add a **calibration wizard** (it's required before the first timing test and can be re-run any time):
1. Play a click at 90 BPM for 16 beats, and the user taps along.
2. Take the median offset after dropping outliers. That number is the **total system latency** for this device and input combo.
3. Store it per input type (keyboard, touch, MIDI). Show a warning if Bluetooth output is detected or likely.

`corrected_offset = raw_offset − calibration_offset`

Calibration only measures latency. It doesn't tell you anything about the user's skill, and it assumes they tap on the beat. We'll say so in the UI and suggest headphones over speakers.

## 7. Timing analysis

### 7.1 Matching hits to notes
Given a list of expected events `{time, hand, isGrace}` and a list of hits `{time, hand}`:
1. **Ignore grace notes for scoring by default**, because flam and drag grace notes are deliberately "off". Score only the primary strokes. (Phase 3: optionally score flam spacing.)
2. Each expected note gets a **matching window** of ± half the gap to its neighbor notes, capped at ±100 ms.
3. Match greedily by closest time. Each hit matches at most one note.
4. **Hand matching:** by default a hit on the wrong pad still counts for timing but is flagged as a sticking error. Strict mode counts it as a miss.
5. Unmatched expected notes count as **misses**. Unmatched hits count as **extras**. Hits within ~30 ms of a grace note's expected time are absorbed and don't count as extras.

### 7.2 Stats
- `meanOffset`: signed mean (−ms = early/rushing, +ms = late/dragging)
- `meanAbsOffset`: how far off on average
- `stdDev`: consistency
- `drift`: linear regression of offset against note time, converted to BPM change
- `perHand`: mean and std dev for L and R separately
- `accuracy`: matched / expected

### 7.3 Verdict wording
- |mean| < 5 ms: "Dead on"
- 5–15 ms: "Slightly rushing/dragging"
- \>15 ms: "Rushing/dragging"
- Also show std dev, because a mean of 0 with a std dev of 40 ms means you're sloppy but centered.

### 7.4 Score (0–100)
A first-pass formula, to be tuned during playtesting:
```
score = accuracy * 100
        - clamp(meanAbsOffset - 5, 0, 30)      // tightness penalty
        - clamp(stdDev - 8, 0, 30) * 0.7        // consistency penalty
        - stickingErrors * 2
```
Tighten the thresholds relative to the subdivision length at high tempos, because 15 ms at 200 BPM 32nds is a bigger deal than at 60 BPM quarters.

## 8. Rudiment data model

```ts
type Hand = 'L' | 'R';

interface NoteEvent {
  tick: number;            // position in ticks; 1 beat = 480 ticks
  hand: Hand;
  accent?: boolean;
  grace?: 'flam' | 'drag'; // drag = two grace notes
  stroke?: 'tap' | 'diddle' | 'buzz';
  tupletGroup?: string;    // for notation grouping
}

interface Rudiment {
  id: string;              // 'paradiddle-single'
  name: string;
  family: 'roll' | 'diddle' | 'flam' | 'drag';
  pasNumber?: number;      // PAS 40 index
  timeSignature: [number, number];
  subdivision: number;     // notes per beat, e.g. 4 = 16ths, 3 = triplets
  bars: NoteEvent[][];     // exactly 2 bars
  defaultBpm: number;
  masteryBpm: number;      // standard benchmark tempo (see §8.2)
  notes?: string;          // practice tips
}
```

- Rudiments are stored as **data** (JSON/TS) and expanded into timed events at runtime. The same source feeds the notation, the playback ("demo" button) and the scoring.
- A diddle in the data is one notated event with `stroke: 'diddle'` that expands to two scored strokes.
- The two-bar requirement holds even for rudiments that are naturally one bar (repeat them) or that don't fit evenly. The data defines the full two bars explicitly.

### 8.1 Content plan
The source is the **PAS 40 International Drum Rudiments**. The rudiment names and patterns are standard teaching material. We'll write our own notation data and tips.

- **MVP (12):** single stroke roll, double stroke roll, single paradiddle, double paradiddle, paradiddle-diddle, five-stroke roll, single stroke four, single stroke seven, flam, flam tap, flam accent, drag (ruff)
- **v1.1:** the rest of the 40
- **Later:** user-created custom rudiments using a simple grid editor

### 8.2 Mastery tempos
Each rudiment gets a **standard benchmark tempo** for its `masteryBpm`. PAS doesn't publish official targets, so we take commonly cited benchmarks from established method books and teaching resources. Each rudiment's data records where its number came from, and the numbers get checked against more than one source before content is locked. Example: single stroke roll, 16ths at ~160 BPM. Users can't change these per rudiment in v1, which keeps "Mastered" meaning the same thing for everyone.

## 9. Mastery & spaced repetition

### 9.1 Mastery levels per rudiment
| Level | Name | Criteria |
|-------|------|----------|
| 0 | New | Never practiced |
| 1 | Learning | Has done at least one test |
| 2 | Comfortable | Passed at ≥ 60% of mastery BPM |
| 3 | Solid | Passed at ≥ 85% of mastery BPM, twice, on separate days |
| 4 | Mastered | Passed at ≥ 100% of mastery BPM, on 3 separate days |

A **pass** means score ≥ 80, accuracy ≥ 95%, and meanAbs ≤ 15 ms. These are tunable.

### 9.2 Scheduler
Based on **SM-2**, with tempo added. Each rudiment has a card:
```ts
interface Card {
  rudimentId: string;
  ease: number;          // starts at 2.5, min 1.3
  intervalDays: number;
  due: string;           // ISO date
  targetBpm: number;
  bestCleanBpm: number;
  reps: number;
  lapses: number;
}
```

After each timing test:
- Map the score to an SM-2 quality grade: ≥ 90 → 5, 80–89 → 4, 70–79 → 3, 55–69 → 2, < 55 → 1.
- **Quality ≥ 3 (pass):** interval goes 1 → 3 → interval × ease. Raise targetBpm by +4% (rounded to 2 BPM steps), capped at 110% of masteryBpm for overlearning.
- **Quality < 3 (fail):** interval resets to 1 day, ease drops 0.2, and targetBpm drops 5%. No penalty below 60% of the default BPM.
- **New rudiments:** introduce at most 2 per day, unlocked by family order (singles, then doubles, then diddles, then flams, then drags). The user can override this.
- **Daily queue:** overdue cards first (most overdue at the top), then due today, then new ones. Cap it at a time budget the user sets, 10 min by default. Estimate time per rudiment as count-in + test + reset ≈ 1.5 min.

Free practice doesn't change the schedule. Only timing tests count, so the data stays honest.

### 9.3 Why tempo is part of the card
Classic SRS answers "do you remember it?" With rudiments, the question is "can you play it clean at tempo X?" The interval controls how often a rudiment comes back. The target BPM controls how hard it is when it does. Together they act as a tempo ladder that drives itself.

## 10. Persistence

IndexedDB, through Dexie:
- `settings`: see §10.1
- `cards`: SRS state per rudiment
- `sessions`: every timing test, with the raw hit list. Raw data lets us re-score when the algorithm changes, and it's small (~100 hits).

### 10.1 Settings
| Setting | Default | Options |
|---------|---------|---------|
| Pad → hand mapping | Left pad = L, right pad = R | Swapped (left pad = R), or **free** (either pad can be either hand, and only timing is scored, not sticking) |
| Pad sounds | Snare / Snare | Click, Snare, Hi-hat, Bass drum, set per pad |
| Key bindings | F = left pad, J = right pad | Any key |
| Silent test length | 4 bars | 2–16 bars |
| Score count-in bars | Off | On/Off |
| Live feedback during tests | **Off** | On/Off (it's always on in free practice) |
| Blind mode (hide playhead in test) | Off | On/Off |
| Sticking strictness | Lenient (wrong hand flagged) | Strict (wrong hand = miss) |
| Calibration offsets | Measured | Per input type, with re-run calibration |
| Volumes | — | Metronome, pads |
| Theme | Dark | Dark / Light / System |
| Daily practice budget | 10 min | 5–60 min |

Export/import as a JSON file from Settings, as a backup, since browser storage can be cleared.

## 11. UI layout

```
┌──────────────────────────────────────────────┐
│ ▶ Start   ♩= 100  [−][+]  Tap  🔊   Sub: 8ths │ ← metronome bar, always visible
├──────────────────────────────────────────────┤
│  Single Paradiddle              Level: Solid │
│  ┌────────────────────────────────────────┐  │
│  │  𝄀 ♬♬♬♬ ♬♬♬♬ 𝄀 ♬♬♬♬ ♬♬♬♬ 𝄀          │  │ ← 2 bars, VexFlow
│  │   R L R R L R L L ...                   │  │    sticking below
│  └────────────────────────────────────────┘  │
│        [ Timing Test ]   [ Demo ]            │
├──────────────────────────────────────────────┤
│   ┌──────────────┐      ┌──────────────┐     │
│   │   LEFT (F)   │      │  RIGHT (J)   │     │ ← big pads
│   │   Snare ▾    │      │   Snare ▾    │     │
│   └──────────────┘      └──────────────┘     │
└──────────────────────────────────────────────┘
Nav: Today · Library · History · Settings
```

- Each pad flashes on hit, colored by timing (green = tight, amber = off, red = miss).
- Mobile: notation on top, pads take up the bottom half, metronome bar is sticky.
- Dark mode by default (practice rooms are dim). Light mode is available.
- The keyboard shortcut for start/stop is `Space`.

## 12. Roadmap

### Phase 0: Spike (validate the hard parts)
_Status: built. Needs real-device validation._
- Lookahead metronome, plus keyboard and touch pads, plus raw offset logging
- Calibration wizard
- **Exit criteria:** on a laptop with wired headphones, repeated self-tests give a stable calibrated offset (std dev of the calibration median < 5 ms across runs)

### Phase 1: MVP
_Status: built. Needs real-device playtesting (score formula, thresholds, latency)._
- F1–F4 with the 12 MVP rudiments
- Results screen with full stats
- Local persistence and settings

### Phase 2: Progress
- F5 library with mastery levels, plus a history view with charts
- F6 SRS scheduler and the Today queue
- Web MIDI input
- JSON export/import

### Phase 3: Polish & depth
- All PAS 40 rudiments
- Flam spacing analysis, accent dynamics (MIDI velocity)
- Sample-based sounds, PWA/offline install
- Custom rudiment editor
- Mic-based hit detection (onset detection on a practice pad). Latency calibration gets harder here.

## 13. Testing strategy
- **Unit (Vitest):** the matcher, stats, scoring, SRS transitions and rudiment expansion. These are pure functions, so we can feed in synthetic hit lists with known offsets, jitter and missing notes.
- **Golden tests:** fixed hit recordings → snapshot of the results, so a scoring change can't sneak through unnoticed.
- **E2E (Playwright):** flows like calibration → test → results, using synthetic key events with controlled timestamps.
- **Manual timing QA:** a checklist on Chrome, Safari and Firefox, desktop and iOS/Android, with wired vs Bluetooth audio.

## 14. Risks
| Risk | Impact | Mitigation |
|------|--------|-----------|
| Input/output latency varies a lot by device | Wrong ms numbers | Required calibration, re-calibrate prompt on device change, Bluetooth warning |
| Touch screens add jitter | Noisy results on mobile | Use `pointerdown` with `event.timeStamp`, and show a "Touch input is less precise" note |
| Main-thread jank delays pad sounds | Feels laggy | Keep rendering light, timestamps come from the event rather than the handler, and notation re-renders only when the rudiment changes |
| VexFlow learning curve for flams/drags | Slows down F1 | Spike it in Phase 0, with a simple fallback grid view |
| Score formula feels unfair | Users ignore it | Store raw hits, re-score after tuning, show the underlying stats next to the score |

## 15. Decisions (resolved open questions)
1. **Pad = hand:** the default is left pad = L, right pad = R. A Settings toggle offers swapped and free mappings (§10.1).
2. **Silent test length:** the default is 4 bars, adjustable in Settings. The count-in stays fixed at 2 bars.
3. **Live feedback during tests:** hidden by default, with a Settings toggle to show it.
4. **Mastery tempo:** standard benchmark tempos per rudiment (§8.2).
5. **Framework:** Svelte 5. The state load is moderate and the timing-critical code is framework-free.
