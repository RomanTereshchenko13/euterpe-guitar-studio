# Euterpe

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/icons/logo.svg">
    <img src="src/icons/logo-on-light.svg" alt="Euterpe guitar studio" width="420">
  </picture>
</p>

A guitar practice app for learning the fretboard and improvising over harmony.
It shows any chord, arpeggio or scale on the neck in any key and tuning, plays a
backing band under what you are looking at, and listens through the microphone to
tune you and score what you actually play. The interface is in Ukrainian and English.
Named after **Euterpe**, the Greek muse of music.

**Open it:** <https://romantereshchenko13.github.io/euterpe-guitar-studio/>
(installable as an app, works offline; see [Install](#install-pwa)).

The whole app is one file, [`index.html`](./index.html): no runtime dependencies,
no server, nothing fetched at runtime apart from Google Fonts. It is generated from
small editable sources under [`src/`](./src/) by a plain string-assembly
[`build.js`](./build.js) (no bundler, no transpiler).

## What's in it

The app has three sections: **Today**, **Chords** and **Scales**. A strip above the
neck holds the key, the chord, the tempo and one ▶ button; the tuner and Settings sit
in the header.

### Today

The app opens here: a daily goal of three drills that fills a ring, your streak, a
"Next up" card with the drill that is most due, a progress card for every drill you
have run, and the drill list grouped by skill.

### Drills

| Group | Drill | What you practise | Mic |
|---|---|---|---|
| Fretboard | Name notes on the fretboard | find and name notes on the neck | |
| Fretboard | Degrees & octaves | from the tonic, find the octave, 5th, 3rd and ♭7 near it | ✓ |
| Fretboard | Triads on strings | major, minor and diminished triads, 3 inversions on 4 string sets | ✓ |
| Fretboard | Fretboard run | the scale to the metronome, from one position to the whole neck | ✓ |
| Rhythm and chords | Subdivision & timing | subdivisions, groups across the barline, a speed trainer | ✓ |
| Rhythm and chords | Rhythm guitar | a strum pattern or your own rhythm over a chord or a progression | ✓ |
| Ear | Scale degrees by ear | a cadence sets the key, then name or play the note's degree | ✓ |
| Ear | Song chords by ear | hear a progression and name its chords by degree | |

- **Stages:** Triads on strings, Fretboard run, Subdivision & timing, Rhythm guitar and
  Song chords by ear go from an easy setup to a hard one. Two qualifying runs in a row
  move a drill to its next stage, and any stage can be picked by hand.
- **Review:** the notes, degrees and chords you miss come back, and the progress card
  shows what is due.
- **Microphone scoring** needs a secure (HTTPS) page. Timing drills subtract your
  device's measured audio latency (Settings ▸ Tools ▸ Latency), and a run that only
  hears the app's own sound through the speakers is refused instead of scored. Audio
  never leaves the browser: the mic is on only while a drill or the tuner listens, and
  nothing is recorded or sent.

### Chords and Scales

- **Chords:** the chosen chord's tones, triads or arpeggio on the neck; 21 chord types
  from major to 7♯9, with movable E- and A-shape fingerings.
- **Scales:** the key's scale on the neck, as a Scale or a Notes view. 12 scales: major,
  Dorian, Phrygian, Lydian, Mixolydian, Aeolian (natural minor), Locrian, major and minor
  pentatonic, minor blues, harmonic and melodic minor. Keys are spelled the way they are
  written (C♯ major reads D♭ major).
- **Key picker** with the circle of fifths.
- **Play along:** ▶ plays the chord or your progression on a recorded acoustic guitar,
  optionally with a drums-and-bass band, and a metronome can click along. The progression
  is comped like a backing track: strum patterns, a bass line that walks into the next
  chord, fills, a crash into each phrase and an ending, on recorded drums and bass, with
  a shuffle feel for the blues.
- **Tuner:** a chromatic microphone tuner, plus *Tune by ear*, which plays each open string.

### Settings

Tunings (Standard, Drop D, DADGAD, Open G, or a custom note per string), a left-handed
neck, meter (2/4, 3/4, 4/4, 6/8, 12/8), language, separate Guitar, Click and Effects
volumes, keyboard shortcuts, and export / import of your practice history to a file.

## Run

Open `index.html` in any modern browser; there is nothing to install. The microphone
features and offline install need the HTTPS copy (the GitHub Pages link above); a
double-clicked `file://` copy runs everything else.

<a name="install-pwa"></a>
### Install (PWA)

From the hosted build:

- **Desktop (Chrome/Edge):** the install icon in the address bar, or menu → *Install*.
- **Android (Chrome):** menu → *Add to Home screen* / *Install app*.
- **iOS (Safari):** Share → *Add to Home Screen*.

Installed, it opens in its own window and works with no connection. The service
worker (`sw.js`) precaches the app shell and icons; its cache name carries
`APP_VERSION` and a hash of the build, so each release replaces the old offline copy.
Icon URLs carry a hash of the file (`icons/icon-512.png?v=…`), so a redrawn icon
reaches installed apps.

Android bakes the icon and splash screen into an installed app and checks the
manifest for changes on its own schedule; removing the app and installing it again
shows a new icon at once.

## Develop

Edit the sources under `src/`, never the generated files:

- CSS: `src/css/NN-*.css`, in cascade order by the `NN-` prefix
- JS: `src/js/<area>/NN-*.ts` (strict TypeScript, types stripped at build time; the version
  and changelog stay `.js`); each module imports what it uses, and the build
  concatenates them into one script in `NN-` order across the folders ([`tools/sources.js`](./tools/sources.js) is the one list)
- markup: `src/index.template.html`
- every UI string needs both a Ukrainian and an English entry in
  `src/js/core/03-i18n.ts` (lint and tests enforce it)

```bash
node build.js        # or: npm run build
npm run lint         # src/js linted as one concatenated scope
npm run typecheck    # strict TypeScript over the .ts modules, plus the remaining .js (must stay error-free)
node tools/audit.js  # cleanup candidates: unused code, duplicate CSS, large files
```

`build.js` writes `index.html` (committed, served by GitHub Pages), `sw.js` from
`src/sw.template.js`, `manifest.webmanifest` from `src/manifest.webmanifest`,
`icons/icon.svg`, `CHANGELOG.md`, and a versioned copy
`dist/guitar-studio-vX.Y.Z.html` (`dist/` is gitignored). The recorded guitar samples
in `src/samples/` are embedded into `index.html`.

One-time setup: `npm install` (ESLint, TypeScript), `cd tests && npm install` (jsdom), and
`git config core.hooksPath tools/githooks` for the pre-commit hook (lint, type check,
build and test, generated files in sync with `src/`).

### Icons

The icon is a guitar inside a Greek-key border. Its sources are in
[`src/icons/`](./src/icons/):

| File | Used for |
|---|---|
| `icon.svg` | the rounded tile: the manifest's `any` icon, `icon-192/512.png`, `apple-touch-icon.png` |
| `icon-maskable.svg` | full bleed for Android: `icon-maskable.png` |
| `favicon.svg` | the guitar alone, for 16–32 px; inlined as the favicon and the header mark |
| `logo.svg` / `logo-on-light.svg` | the icon plus the "Euterpe · guitar studio" wordmark, for dark and light backgrounds |

```bash
node tools/make-icons.js   # regenerate icons/*.png after editing src/icons/*.svg
```

## Test

```bash
npm test   # rebuilds index.html from src/, then runs the jsdom suites
```

The suites in [`tests/`](./tests/) boot the built `index.html` headless under
[jsdom](https://github.com/jsdom/jsdom), a dev-only dependency: `smoke.js` with its
area checks in `tests/smoke/`, and `compat.js`, which loads real saves captured from
past releases and checks that nothing a player saved is lost. The
[GitHub Action](./.github/workflows/test.yml) runs `npm test` on every push and pull
request. See [`tests/README.md`](./tests/README.md).

Browser checks (system Edge/Chrome headless, build first): `tools/shoot.js`
(screenshots at any viewport size), `tools/scroll-check.js`, `tools/kbd-check.js`,
and `tools/mic-check.js` / `tools/onset-check.js` for the real microphone pipeline.

## Versioning

`APP_VERSION` in [`src/js/core/01-version.js`](./src/js/core/01-version.js) is the
only version. Release notes are written once, in English and Ukrainian, in
[`src/js/core/02-changelog.js`](./src/js/core/02-changelog.js): the app shows the
newest five (tap the version badge), and `build.js` regenerates
[`CHANGELOG.md`](./CHANGELOG.md) from them plus `src/changelog-archive.md`.
Releases are marked with git tags. The plan and the shipping version are in
[`PLAN.md`](./PLAN.md).

## Layout

```
├── index.html              the app (generated, committed)
├── manifest.webmanifest    PWA manifest (generated)
├── sw.js                   service worker (generated)
├── icons/                  served icons (icon.svg copied, PNGs generated)
├── build.js                builds all of the above, CHANGELOG.md and dist/ from src/
├── CHANGELOG.md            generated from the changelog source (do not hand-edit)
├── PLAN.md                 the plan; shipping version at the top
├── src/
│   ├── index.template.html markup shell with @@STYLES@@ / @@SCRIPT@@ / @@FAVICON@@ markers
│   ├── css/                base, practice, board, strip-sheets-header, responsive,
│   │                       dialogs, v3 layer, clarity, motion
│   ├── samples/            recorded guitar notes (CC0), embedded by build.js
│   ├── icons/              app icon, maskable icon, favicon, logo
│   ├── sw.template.js      service-worker source
│   ├── changelog-archive.md  older release notes (English)
│   └── js/
│       ├── vendor/         pitch detection (fft.js, pitchy), vendored as-is
│       ├── core/           version, changelog, strings, constants, icons
│       ├── platform/       what the app asks of the browser: storage, screen, sound, mic
│       ├── audio/          guitar, cues, band, metronome, scheduler
│       ├── board/          fretboard renderer
│       ├── theory/         chords, triads, scales, notes, circle, language
│       ├── state/          settings, saved state, backup
│       ├── practice/       drill registry, learner model, stages, mic, scoring, the drills
│       └── ui/             strip, Today, panels, nav, settings, modals, shortcuts, focus, init, PWA
├── tools/                  dev-only: lint, audit, screenshots, browser checks, icons, fixtures
├── tests/                  dev-only jsdom suites and captured saves
└── .github/workflows/      CI: npm test on push and PR
```

## Architecture notes

- TypeScript modules (strict), concatenated by `build.js` into one script with no runtime dependencies.
- Platform adapters (`src/js/platform/`): storage, the screen (wake lock, fullscreen), sound
  (contexts, the iOS audio session, the device route) and the mic are reached only through
  four small modules, so a native shell around the same code would replace those alone.
- Web Audio: recorded guitar samples (decoded ahead of time in an OfflineAudioContext) with Karplus-Strong
  synthesis as the fallback, body-resonance EQ, compressor and convolution reverb, a
  lookahead scheduler for steady timing, and a backing band on recorded CC0 drums and bass
  (synthesized where they can't decode).
- Pitch detection with vendored [pitchy](https://github.com/ianprime0509/pitchy) and
  [fft.js](https://github.com/indutny/fft.js); onset detection in an AudioWorklet.
- `localStorage` keeps the working state and practice history; saves from older
  releases are migrated, never dropped.
- The PWA layer registers only on HTTPS, so `file://` and the tests are unaffected.

## Credits

- **Band samples:** drums from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) and bass from
  Karoryfer's [Growlybass](https://github.com/sfzinstruments/karoryfer.growlybass), both CC0; see
  [`src/samples/README.md`](./src/samples/README.md).
- **Guitar samples:** [Meta Steel Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments/meta-steel-guitar)
  from Meta Open Sound by Meta's Creative Audio team, released under
  [CC0 1.0 Universal](https://github.com/facebookincubator/Meta-open-sound/blob/main/LICENSE).
  Fifteen notes of the medium layer, trimmed and re-encoded; details in
  [`src/samples/README.md`](./src/samples/README.md).
- **Pitch detection:** [pitchy](https://github.com/ianprime0509/pitchy) 4.1.0 and
  [fft.js](https://github.com/indutny/fft.js) 4.0.4, vendored in `src/js/vendor/`.
