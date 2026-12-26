# Euterpe (guitar-studio)

Guitar theory & practice app: chords, scales, circle of fifths, fretboard, guitar audio
from recorded samples (Karplus-Strong fallback), backing band, practice drills with mic scoring. UI in Ukrainian + English. Brand
**Euterpe**; package slug and internal ids stay `guitar-studio`. Plan: `PLAN.md`.
Architecture write-up: `README.md`.

## Rules

- **Edit `src/`, never generated files.** `build.js` (string assembly, no bundler) writes:
  `index.html` (template + CSS + `src/js/**/*.{ts,js}`, types stripped; JS/CSS/HTML comments stripped, changelog
  sliced to the newest releases), `sw.js`, `manifest.webmanifest` (from
  `src/manifest.webmanifest`), `CHANGELOG.md`, `icons/icon.svg`, `dist/*`.
  `icons/*.png` come from `tools/make-icons.js`. Served icon URLs carry `?v=<hash of the
  file>` (manifest, apple-touch link, SW precache), so a new icon reaches installed apps.
- **One file, fetches nothing at runtime, works offline** (Google Fonts is the one remote
  load). The PWA layer (`sw.js`, manifest) is additive and dormant off HTTPS.
- **Third-party code** only if permissively licensed (never copyleft), vendored into `src/`,
  and solving a genuinely hard problem. Today: `00-vendor-fft.js` (fft.js 4.0.4) +
  `00-vendor-pitchy.js` (pitchy 4.1.0). Don't edit them; an upgrade re-applies the IIFE
  wrapper (an unwrapped `'use strict'` would turn the whole app strict).
- **TypeScript, strict.** Every app module is `NN-name.ts`, except `01-version.js` and
  `02-changelog.js` (plain data: build.js, the release step and the static tests read them
  with regexes) and the vendored libraries.
- **Modules in the source, one script in the bundle.** Each module imports what it uses
  (`import { a } from '../core/04-constants.ts';`, `import type` for types) and exports
  what others use, so the type checker sees real module boundaries: a name you didn't
  import is an error, and another module's variable can't be assigned (call the owner's
  `assign<Name>()` or another function it exports). The build still concatenates the
  modules in `NN-` order into one classic script: `tools/sources.js → toScript` removes
  each top-level `import … from '…';` and `export` keyword, so the bundle is what it was
  before modules. Hence: top-level names stay unique across all modules, and only
  `import { … } from '…';` and `export function|class|const|let|var` are allowed at the top
  level (no `export default`, `export { … }`, re-exports or side-effect imports).
- **The browser only through `platform/`.** Storage (`store`), the screen (`display`: wake
  lock, fullscreen), sound (`audioOut`: contexts, the iOS audio session, the device route)
  and the mic (`micIn`) are the four adapters in `src/js/platform/`. Lint fails on
  `localStorage`, `wakeLock`, Fullscreen, `AudioContext`, `getUserMedia` and the like
  anywhere else: add what you need to an adapter instead.
- The build strips a `.ts` file's types with amaro
  (`tools/sources.js → readJs`), which keeps every line and column, so only erasable
  TypeScript is allowed (no `enum`/`namespace`; `erasableSyntaxOnly`). `npm run typecheck`
  runs two passes: `tsconfig.strict.json` checks the `.ts` modules under `strict` (any error
  fails), and `tsconfig.json` checks the remaining `.js` loosely against
  `tools/ts-baseline.json`, which is empty: keep it so. Use `!` only where the code already
  assumes a value exists (an element of index.html, a run object inside its own handler).
  `src/types/*.d.ts` declares browser APIs lib.dom lacks and the vendored libraries' surface.
  Shared shapes live beside the code that owns them (`Drill`/`TrackDef` in
  `13-drill-registry.ts`, `DrillMic` in `13-pitch.ts`, `NeckNote` in `07-render-shared.ts`,
  `ClockSpec` in `05-audio.ts`, `BarChord`/`SeqPreset` in `06-backing.ts`).
- **Every UI string in both `uk` and `en`** (`03-i18n.ts`; lint + tests enforce it).
- **Saved data is never lost.** A change to saved data or session ids ships an additive
  migration, tested against old saves: `tests/compat.js` boots real saves captured from
  past releases (`tests/fixtures/`, written by `tools/capture-fixtures.js`). A change meant to
  show something different lists itself in its `MIGRATED` / `RETIRED` tables.
- **Versioning:** `APP_VERSION` in `01-version.js` is the only version (`package.json` has
  none). Each release gets a paired EN/UK entry in `02-changelog.js`, which holds the 5
  releases the app ships; older ones live in English in `src/changelog-archive.md`.
  Fix/polish = patch, new feature = minor. Use the `release` skill.

## Commands

```bash
node build.js      # regenerate everything from src/
npm run lint       # src/js linted as ONE concatenated scope + hygiene checks
npm run typecheck  # tsc over src/js: the .ts strict (tsconfig.strict.json), the .js against the empty tools/ts-baseline.json
node tools/audit.js  # cleanup candidates: unused declarations, CSS selectors written twice, large files
npm test           # rebuilds, then the jsdom suites: tests/smoke.js (+ smoke/*.js by area) + tests/compat.js (old saves)
```

One-time: `npm install` (root, ESLint + TypeScript), `cd tests && npm install` (jsdom),
`git config core.hooksPath tools/githooks` (pre-commit: lint → typecheck → build+test → generated
files in sync with `src/`). CI runs the same gates (`.github/workflows/test.yml`, Node from `.nvmrc`).

Browser tools (system Edge/Chrome, headless; build first):
`tools/shoot.js` (screenshots + overflow probe; tokens: `tabs`, `practice`, `settings`,
`key`/`chord`/`tempo`/`drawer` (strip sheets), drill names, `WxH` sizes), `tools/scroll-check.js`, `tools/kbd-check.js`,
`tools/mic-check.js`, `tools/onset-check.js`. Orientation matrix for layout changes:
`node tools/shoot.js tabs 390x844 844x390 360x740 768x1024 1024x768 1280x800 1920x1080`.

Skills: `release`, `preflight` (every gate), `visual-review`, `add-i18n-string`,
`project-review`.

## File map (`src/js/<area>/`, `.js` or `.ts`, loaded in `NN-` order across the folders into one script scope)

`tools/sources.js` is the one list of source files and their order (build, lint and audit
all read it). Folders are for finding things: `vendor/`, `core/`, `audio/`, `board/`,
`theory/`, `state/`, `practice/`, `ui/`, `platform/`. Module names stay unique across folders.

| File | What |
|---|---|
| `00-vendor-*` | pitch detection (vendored) |
| `01-version` · `02-changelog` · `03-i18n` | version, release notes, strings |
| `04-constants` | music tables, tuning, meter model, `noteTxt` (♭/♯ for display) |
| `04-store` · `04-display` · `04-audio-out` · `04-mic-in` | the platform adapters: everything the app asks of the browser for storage, the screen (wake lock, fullscreen), sound (contexts, iOS audio session, the device route) and the mic goes through these four, so another shell (a native app) replaces them without touching the rest |
| `05-audio` · `05-samples` · `06-backing` · `06-band-arrange` · `06-band-samples` | synth engine, scheduler (`deferVoice`: voices built a beat ahead); recorded guitar (decoded ahead, `samplesWhenReady`); band, metronome, sequencer, transport; the band's arrangement (`bandBarPlan`: comping, bass line, fills, ending; `GROOVE` offsets, shuffle); recorded drums and bass (layers, round robins) |
| `07-render-shared` | fretboard renderer, legends, root buttons |
| `08-chords` · `09-triads` · `10-scales` · `11-notes-circle-lang` | reference views, circle, `applyLang` |
| `12-toolbar-state` | settings; `savedFields()` (every saved field, one row each), `migrateSave`, save/load; progress under its own key; old share-link cleanup |
| `13-backup` | progress export/import, storage persistence, failed-save notice |
| `13-drill-registry` | `DRILLS`/`registerDrill`, the drill lifecycle (`drillOpen`/`drillDone`/`quitDrill`), header, summary, `drillRecord` |
| `13-learner` | learner model (SRS items, sessions, bests), `nextUp`, progress card |
| `13-mic` · `13-scored` | shared mic (refcounted) · shared scored-run layer |
| `13-stages` | drill stages: two qualifying runs in a row move a drill on (`stageRun`, `renderStageRow`) |
| `14-calibration` · `14-onset` · `14-mic-tuner` | latency, onset detection, tuner |
| `14-drill-*` | the drills (each self-registers) |
| `15-0-strip` | the context strip (key · chord · tempo · ▶ · tuner · ⚙), its sheets, `placeStrip`, the one ▶ |
| `15-1-context` | `setKey` (the key), sub-views, `renderActiveContext` (only the view on screen paints) |
| `15-2-panels` · `15-3-nav` · `15-4-play` | reference panel wiring, progression drawer · tabs, mode, seams · the reference ▶, no-audio fallback |
| `15-5-settings` · `15-6-modals` · `15-7-shortcuts` | toolbar · changelog/welcome · keyboard |
| `15-8-init` | restore, first render, `__GS_TEST__` hook |
| `16-pwa` | service worker + install prompt |

Also: `src/css/NN-*.css` (cascade order: base, practice, board, strip-sheets-header,
responsive, dialogs, the v3 layer, the clarity layer, motion), `src/samples/` (CC0 guitar notes `gs-*`, drums `bd-*`, bass `bs-*`; `tools/make-band-samples.sh`), `src/index.template.html` (markers `@@STYLES@@` `@@SCRIPT@@`
`@@FAVICON@@` `@@VERSION@@` `@@ICON:<file>@@`), `src/sw.template.js`, `src/icons/*.svg` (app icon, maskable icon, favicon, logo).

## Traps

- **One shared scope in the bundle, load order matters for `let`/`const` only.** Imports
  don't change the order: it is the `NN-` prefix. Top-level functions are
  hoisted across all files, so `typeof fn==='function'` guards are dead (lint rejects
  them). A `let`/`const` read by code that runs at load time before its file executes is a
  TDZ error — that is why the registry sits at slot 13 and the mic tuner at 14.
- **`[hidden]` always wins** via one global `!important` rule. Rules keyed on body classes
  (`.drill-setup`, `.drill-hint`) are invisible to jsdom — the suite pins them by regex.
- **Adding a drill** = one `practice/14-drill-*.ts` calling `registerDrill({begin, end, ...tracks})` +
  its `*-area` markup + a practice card with `data-track`. The suite fails if an area or card
  has no registered drill. What the strip offers in it is declared (`key`, `chord`, `tempo`,
  `play`/`playing`/`playKey`); a drill has no Play button of its own. Drills open through
  `startTrack()`; the registry shows the area, focuses the header and closes back to the
  card. A drill records a run with `drillRecord()` (saves, repaints, announces) and a finite
  one ends on `renderDrillSummary()`.
- **Key ≠ chord.** `setKey()` moves the key (`keyRoot`/`keyLbl`/`scIdx`) and brings the chord
  to its tonic root; `setChord()` moves only the chord (`chRoot`/`chLbl`/`chQual`). Scales,
  the circle, Notes and scale drills read the key; Harmony, the loop, the progression's
  playback and "play over this" read the chord. The key's save names stay `gRoot`/`gRootLbl`.
- **Note labels:** data stays ASCII (`'Eb'`, `'C#'` — saves, session ids);
  render through `noteTxt()`. Root buttons carry `data-pc`; never parse labels back.
- **Mic features** need a secure context; they remove their controls on `file://`/jsdom.
  `getUserMedia` is checked by `tools/mic-check.js`/`onset-check.js`, not the jsdom suite.
- **Scoring honesty:** never score tap timing; mic tiers subtract `calOffsetSec()`, refuse
  uncalibrated, stale-device or self-heard runs (`scoredErr`), and make no sound on a slot
  they score (a sound they keep is reported with `sounded()`, and its slot goes unscored).
  Only slots inside the listening window count. The pitch lock keeps a ringing note held
  across questions; only a fresh attack (or silence) lets it lock again.
- **Stop means silence:** clocks play through per-clock gates (`clockTick`), so
  `removeClock()` fades what a bar already queued; `removeClock(c, true)` lets it ring.
