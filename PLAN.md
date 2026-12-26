# Euterpe — Plan

_Shipping: v3.0.2 · Branch claude/fretboard-improv-week: v3.1.0 · Updated: 2026-12-26_

## What Euterpe is

Euterpe does three things. Every feature serves at least one of them, or it needs a reason to stay.

1. **See it on the neck** — any chord, arpeggio or scale, in any key, on your tuning.
2. **Play along** — a backing band under the chord or progression you are looking at.
3. **Play it and be heard** — the microphone tunes you and scores what you actually play.

Anything that is none of these — a screen quiz that shows the answer, a second way to do
something the app already does, infrastructure built ahead of the content that would use it —
is creep.

---

## Constraints (unchanged)

- **One file, fetches nothing at runtime, works offline.** Only Google Fonts is loaded remotely.
- **No bundler, no transpile.** `build.js` concatenates `src/js/NN-*.js` into one script scope.
- **Third-party code only if** permissively licensed (MIT/BSD/0BSD/Apache-2.0, never copyleft),
  vendored into `src/`, and solving a genuinely hard problem. Today: `pitchy` + `fft.js`.
- **Edit `src/`, never generated files.** Every UI string in both `uk` and `en`.
- **Saved data is never lost.** Any step that changes saved data or session ids says so and ships
  an additive migration, asserted against captured old saves. Cutting a feature never deletes
  its stored data — the data stays in the store and is ignored.

---

## Where the app stands (2026-10-09)

**The core is good.** Fretboard reference (full-width neck, one colour per degree everywhere,
"what to play over this"), the backing band, the mic tuner, and the mic-scored timing drill with
latency calibration and the self-hearing guard. The phone bottom nav, the session card and the
one drill shell also work.

**The bloat** is in the Practice layer and in the project's own overhead, not in the reference
views:

| | Size | Note |
|---|---|---|
| App JS (excluding vendored libraries) | 7,656 lines | Reasonable for what it does |
| Comments across `src/` | 213 KB — **32 % of source** | 118 lines still narrate history ("A2:", "B3:", "Was …", "used to") |
| `02-changelog.js` | 79 KB — **12 % of source** | Each bullet is a paragraph, written twice (EN + UK) |
| `tests/smoke.js` | 186 KB | Larger than any app module; much of it pins CSS by regex |
| Bundle | 417 KB · 110 KB gzipped | |

**Too many ways to do the same thing.** One root note is shown through Harmony's four sub-views
(chord tones, triads, arpeggio, identify), a quality row plus "more", "what to play over this",
chord shapes, Scales, and the Circle — which carries its own copy of the 12-key row. Sound
starts from six places (Listen, Loop, Backing, progression Play, Cycle, Jam). There are two
tuners.

**Practice grew infrastructure ahead of content.** Ten tracks feed a registry, a shared scoring
layer, an SRS learner and a session planner — but six of the ten tracks don't involve the guitar,
and two of those light up the answer. The history repeats a pattern: a phase adds a drill, a
debloat pass merges drills, and the next phase builds more drill infrastructure. The previous
plan continued it: a large foundation rewrite (state store, lifecycle, model split) under drills
it then planned to rework with new pitch scoring, or cut.

**The rule this plan follows: cut first, then rebuild.** Every feature removed before the
foundation work makes that work smaller.

---

## Feature verdicts

| Feature | Serves | Verdict |
|---|---|---|
| Harmony ▸ Chord tones, Arpeggio | see | **Keep** |
| Harmony ▸ Triads | see | **Done (v2.17.0)** — a Full chord / Triads toggle on Chord tones |
| Harmony ▸ Identify (tap notes → name the chord) | — | **Cut (v2.17.0)** |
| Chord shapes card | see | **Keep** (make the cards look selectable — step 3) |
| "What to play over this" + Jam | see, play along | **Keep** — the best seam between the two |
| Scales (scale, positions, notes) | see | **Keep** |
| Circle of fifths as a tab | see | **Done (step 8)** — the key picker, in the strip's key sheet; nav is three tabs |
| Listen / Loop / Backing / progression Play / Cycle / Jam | play along | **Done (step 8)** — one ▶ + the progression drawer |
| Mic tuner | heard | **Keep** |
| Reference-tone tuner | — | **Merged (v2.17.0)** — "Tune by ear" inside the one tuner panel |
| Timing & subdivision | heard | **Done (step 9)** — read on its timing error |
| One-minute changes | — | **Retired (v3.1.0)** — it counted taps, not the guitar; Rhythm guitar over a progression, with the mic, scores the change for real. Its sessions stay in the store |
| Strumming & feel + Comp the progression | heard | **Done (step 9)** — one Rhythm guitar drill |
| Note naming (tap) | — | **Freeze** — keep as is, no new work |
| Interval ear · Chord-quality ear | heard (by ear) | **Done (step 9)** — narrow first, widening with mastery |
| Rhythm ear | — | **Cut (v2.17.0)** |
| Chord-tone targeting (tap, answer lit) | — | **Cut (v2.17.0)** — the lit version is Harmony ▸ Arpeggio + Jam |
| Call & response (tap, call lit) | — | **Cut (v2.17.0)** |
| SRS learner · progress card | — | **Keep** — the timed session became a "Next up" card (step 12) |
| Latency calibration | heard | **Keep** — in the mic flow since step 8 |
| Export / import · persistent storage | — | **Keep** — data safety |
| Share links | — | **Cut (v2.17.0)** — an old link opens the app, hash ignored and cleared |
| Custom tunings · time signatures · colour-blind palette + shapes | see | **Keep** — cheap, and accessibility matters |
| PWA · shortcuts · welcome · changelog modal | — | **Keep**; changelog entries get short (step 2) |

The open questions (Triads, Identify, share links) were settled for step 1 on 2026-10-09.

### Exercise audit (2026-12-26, branch claude/exercise-audit-main)

Each drill judged on what it builds for the app's core — knowing the neck and improvising —
against what established guitar teaching and trainer apps do (fretboard-interval trainers,
functional ear trainers, speed trainers).

| Drill | Builds | Verdict |
|---|---|---|
| Name notes | the absolute note map | **Keep** — tap only for now; the fretboard week's Find the note (heard by the mic) is its successor |
| Degrees on the neck | the relative map: the 3rd, 5th, ♭7 of whatever root is under the hand | **New** — what targeting chord tones rests on; the absolute map alone doesn't give it |
| Subdivision & timing | time feel; the scale in one box | **Changed** — sequences (3rds, groups of 3 and 4) turn the scale into lines; a speed trainer (+5 BPM every 4 bars) |
| Rhythm guitar | strumming and comping, heard | **Keep** — now also the home of chord-change practice |
| One-minute changes | open-chord switching, self-counted | **Retired** — a beginner coach that heard nothing; see above |
| Scale degrees by ear | hearing a note's function in a key | **New** — cadence, then a note; the ear skill improvising and playing by ear use |
| Intervals by ear | interval recognition | **Keep** — useful for transcribing, but second to degrees |
| Chord quality by ear | maj / min / 7th types | **Keep** |

### The 3.1 exercise set (2026-12-26, branch claude/exercise-set-main)

The rule (Roman's): every drill must give a skill you can show on the guitar without the
app, and every drill has stages, easy to hard. Ten drills in four groups; this branch does
the main-side part (Find the note, Improvisation, Echo phrase, the Name notes retirement and
Today by stage are on the fretboard week branch).

| Drill | Stages | Change on this branch |
|---|---|---|
| Degrees & octaves | octave → 5 3 ♭3 → ♭7 7 4 → 2 6 ♭6 → ♭2 ♭5; root on 6–5 or 6–2; 5 → 3 → 2 s | **Changed** — the octave alone as level 1, named as a word; the root is the key's tonic (or any note) |
| Triads on strings | major on 1·2·3 → major on all sets → + minor → + dim → the key's progression in the nearest inversions | **New** — tap a fret per string, or play the three notes into the mic |
| Fretboard run | one position → two neighbouring positions → 3 notes a string across the neck → one string → two strings | **New** — 8ths to the click; mic-scored runs move the stage |
| Subdivision & timing | quarters → 8ths → triplets → 16ths → 16ths in 3s → in 5s across the barline | **Changed** — groupings accent the first note of each group; the Notes toggle says what it does |
| Rhythm guitar | chord every 4 bars → 2 → 1 (80, then 100 BPM) → twice a bar | **Changed** — how often the chord changes is a setting; a stage sets it and the tempo |
| Scale degrees by ear | 1 3 5 → + 2 4 → + 6 7 → chromatic (per item, twice right) | **Changed** — answer by playing the note on the guitar (mic); a minor key's cadence uses the major V |
| Song chords by ear | I IV V → + vi → + ii → + iii → sevenths (minor: i iv V → ♭VI ♭VII → ♭III → ii° → sevenths) | **New** — replaces Chord quality by ear: hear a progression, name its chords by degree |
| Intervals by ear | — | **Retired** — the weakest link to the neck and improvising; its items and sessions stay in the store |
| Chord quality by ear | — | **Retired** into Song chords; its items and sessions stay in the store |

Stages live in `13-stages.js`: two qualifying runs in a row (a round at 85%+, or a mic run the
scoring trusts with 85%+ of slots hit within 45 ms) move a drill on; stages are never locked.

---

## The plan

Each step ships on its own, keeps all gates green (`npm run lint`, `npm test`, `tools/shoot.js`
review), and changes no saved data unless it says so.

**Order:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (done) → 10 → 11 → 12 → 13. Steps 1–3 are small; 1
goes first because every later step gets smaller after it. Step 10 goes first of the rest because
it fixes wrong output; 12 waits on its open question; 13 is done before any new drill work.

### Done
- [x] **Protect progress** (v2.16.0) — `navigator.storage.persist()`, Settings ▸ Export / Import
      progress, a failed save shown to the user once.
- [x] **Cleanup** — one global `[hidden]` rule, dead `typeof` guards removed, copy and note-glyph
      fixes, slimmer `CLAUDE.md`, HTML comments stripped from the bundle.
- [x] **Cut** (v2.17.0) — Rhythm ear, Chord-tone targeting and Call & response removed (their
      history stays in the store, tested against a captured save); Over-the-changes is Comp only;
      Arpeggio's button is Jam; one tuner (mic + "Tune by ear"; Settings ▸ Tools keeps a single
      Tuner button); Triads became a toggle on Chord tones (old Triads-view saves migrate);
      Identify and share links cut (old links open the app, hash cleared). Practice has 7 cards;
      bundle 410 → 380 KB (109 → 102 KB gzipped). The Scales seam now opens the Timing drill.
- [x] **Cut the project's overhead** — the shipped changelog entries are 3 one-sentence bullets
      each (the release skill and the smoke suite enforce it); comments rewritten to say why,
      with the history narration gone — 189 → 97 KB, 32 % → 20 % of source (stopped short of
      15 % rather than delete the why-comments that remain); the smoke suite's CSS pins are one
      table. The bundle is identical apart from the changelog and whitespace;
      it shrank 380 → 368 KB (102 → 97 KB gzipped).
- [x] **Quick UI fixes** — the neck auto-scrolls to a changed window (scale position, arpeggio
      box, selected chord shape, timing drill box): smoothly, only when off-screen, never while
      held or flung (`revealFrets` in `07-render-shared.js`). Phones now start on All frets;
      a saved zoom that can't hold the picked box gives way to the whole neck for that paint
      (`withFretsFor`), so a box is never an empty board. The Harmony / Scales heading sits above
      the view switch and neck. Shape cards carry a radio mark, the selected one says it plays
      in Listen, a click strums it and rings its notes on the neck (standard tuning only). The
      progress card hides until there is a run. Note-naming and ear summaries end with "Review
      on the neck" buttons per miss (note → Scales ▸ Notes lit on it; interval → Chord tones
      with Intervals shown; chord quality → Chord tones on it, in the player's key).
- [x] **Compatibility fixtures** — `tools/capture-fixtures.js` boots ten past releases
      (v1.11 → v2.17) out of git and lets each save a realistic state into `tests/fixtures/`,
      with what that build showed. `tests/compat.js` (part of `npm test`) asserts the current
      build shows the same (apart from listed migrations), saves every key the old one did (or
      lists it as retired), clears an old share link, and that save → load → save is
      byte-identical. It found one bug: a save with an unknown tab opened on no panel;
      `loadState` now accepts only real tabs.
- [x] **State declared once** — every saved field is one row in `savedFields()` (key,
      bounds-checked read, get, set); `snapshotState` / `loadState` derive from it, and old saves
      pass through one pure `migrateSave` first. Progress (the learner model) has its own key,
      `guitarStudio.progress.v1`: settings that won't parse or vanish can't take it along, an
      older build's copy inside the settings is read until the first save, a newer app's progress
      is never overwritten, and if its key can't be written it rides with the settings. Only the
      view on screen paints (controls and board); the others repaint when shown. The wiring file
      is eight focused `15-*` files. No subscription system was needed.
- [x] **Key and chord separated** — the key (`keyRoot`/`keyLbl` + `scIdx`) is what Scales, the
      circle and Notes show; the chord (`chRoot`/`chLbl` + `chQual`) is what Harmony shows, the
      band loops and "play over this" reads. A new key brings the chord to its tonic root
      (quality kept); a degree of the key (Harmony's new "Chords in key" row), a
      progression step, a scale's chord or the circle's "Open in chords" moves the chord and
      leaves the key alone. The circle rings the chord when it isn't the tonic. The cadence
      button plays and names the key's own I–IV–V–I (i–iv–v in natural minor, i–iv–V in
      harmonic minor). The progression (`seq`, saved) no longer moves the key while it plays,
      and presets are spelled in the key; the Rhythm guitar drill (step 9) reads `seq`.
      _Data:_ the key keeps its save names (`gRoot`, `gRootLbl`); `chRoot`/`chLbl` are new, and
      an older save's root becomes the chord root too (compat checks it against every fixture).
- [x] **Registry owns the drill lifecycle** — a drill registers `begin(arg)` (its state and
      stage) and `end()` (clocks, mic, state); the registry shows its area and hides the rest,
      names and focuses the header on start, and on Quit or Done closes back to the home with
      focus on the card that opened it (Done leaves a timed session running). One drill at a
      time: opening another ends the first. `drillRecord()` records, saves, repaints the home
      and says the result in a live region (`#drill-live`; there was none, so it is new). The
      note and ear drills share one summary (`renderDrillSummary`: stats, review, Again, Done).
- [x] **The context strip** — one row directly above the neck (Reference) or under the drill
      header (Practice): key · chord · tempo · ▶ (+ ▾ drawer) · tuner · ⚙. One element, moved
      between the two slots (`placeStrip`, `15-0-strip.js`); each chip opens a sheet, one at a
      time (a bottom sheet on a phone, so the neck stays in view). The key sheet holds the root,
      the scale (common keys, the modes behind "more") and the circle of fifths as the picker,
      with its key panel and cadence; nav is Harmony · Scales · Practice. The chord sheet holds
      the key's degrees and the quality picker (gone from under the neck). The tempo sheet holds
      BPM (slider ± 5), the meter and the metronome. One ▶ plays the chord on a loop or the
      progression (the drawer: source, presets/strip, Jam + bass/drums), replacing Listen,
      Loop, the transport chip, the Backing panel, the progression panel and the Jam buttons.
      Settings: Instrument · Sound · Display (+ language) · Progress. Latency calibration
      moved into the mic flow: offered when a scored run is switched on or started unmeasured,
      ⏱ in the drill header re-opens it. The header is the brand only on phones; the version
      badge is in the footer. Drills declare `key` / `chord` / `tempo` / `play` (+ `playing`,
      `playKey`) and lost their own Play/Start/Replay buttons; the drill header is one row
      (name · ? · setup · 🎤 · ✕); a run folds the setup and the hint. Shortcuts: 1–3 nav,
      K key sheet, Space = the strip's ▶ (a drill's too); L is gone.
      _Data:_ a save on the circle tab opens Scales with the key sheet up (compat lists it in
      MIGRATED); `playSrc` is new; `backingOpen` now means the drawer. On a 390×844 phone the
      neck starts at ~216px (Reference) and ~236px (timing run).
- [x] **Practice: fewer, better drills** — **Rhythm guitar** replaces Strumming & feel and
      Comp: a pattern or your own rhythm, over the chord or a progression (a preset in the key,
      or the one built in the ▶ drawer), the feel layer over all of it; with the mic it scores
      a pattern's strums or, free, the changes. Its track (`rhythm-guitar`, sessions
      `rhythm:<over>:<pattern>`) reads the `strum:*` and `comp:*` history (`reads`). **Timing**
      is read on its timing error (`metric:'err'`): headline, best and trend; a coach run is
      recorded unscored and still keeps the track from falling due. **One-minute changes**
      adds "your pair": any root and quality, barre chords included (`cmCustom`, saved).
      **Ear** starts narrow (M3 · P5 · P8; major vs minor) and widens a level once each item
      is answered right twice running; intervals add descending at level 2 and harmonic at 3.
      **The home**: each card shows its last result and trend, a dot when due (overdue,
      cold or slipping — not merely new), and one 🎤 where the drill listens instead of three
      badge kinds; the session card says what it will run. Practice has six cards.
      _Data:_ additive — `cmCustom` is new; old strum/comp sessions and bests are untouched
      and read by the new track. Still to do by hand: a check on a real phone.

### Next (review of v2.18.0, 2026-10-13)

The dead code is gone (no unused CSS selector or i18n key). What is left is duplication on screen:
the same choice offered in two or three places, and wrappers around little content. Three of the
findings are bugs.

- [x] **10. Wrong output, and the key's chords in one place** (patch; done 2026-10-13, unreleased)
  - The key panel (`renderCofInfo`, `11-notes-circle-lang.js`) treats every non-major scale as
    natural minor: A Dorian shows no sharps and VI F · VII G. It also titles the key "Am мінор"
    (chord name + "minor"). Fix the title; for a mode, show its parent key's signature or none.
  - Two roman-numeral systems for one key: the chord sheet says ♭III ♭VI ♭VII (`keyDegrees`),
    the key panel says III VI VII (hard-coded `ROMAN_MIN`/`ROMAN_MAJ`). One source: `keyDegrees`.
  - The key's chords are listed three times (chord sheet degrees, key panel line, Scales ▸
    "Chords in key"). Keep the chord sheet's. Cut the key panel's line. Replace the Scales row with
    one toggle, "Show the chord (Am) over the scale", reading the strip's chord — `scOverlay`, its
    row and the "Open in Harmony" link go.
  - The footer always says "standard tuning (E A D G B e)", whatever the tuning or capo. Cut it to
    the version badge (+ shortcuts on desktop); the brand isn't repeated either.
  - Inside a drill the tempo sheet's Metronome still starts the free reference click beside the
    drill's own (only the M shortcut is gated). Fixed for good by step 11's one metronome; until
    then, disable it in Practice.
  - _Data:_ `scOverlay` is retired (left in the store, listed in `RETIRED`); compat checks a
    fixture saved with an overlay on (`v2.18-overlay`). The Metronome is hidden, not disabled,
    in Practice; the chord toggle (`scShowChord`) is UI-only, not saved.

- [x] **11. Layout pass: the neck higher, one control per job** (minor; done 2026-10-13)
  - 🎵 Tuner and ⚙ Settings move into the app header (on a phone it holds only the brand). The
    strip is key · chord · tempo · ▶ and always fits one row; a drill that declares none of them
    (note naming, Practice home) has no strip row at all.
  - The reference view heading ("Тони акорду на грифі ?") goes — the active lens button already
    names the view; the `?` moves into the lens row. Target: neck at ~140px on 390×844 (now ~216).
  - Harmony's three views are one switch: Chord tones · Triads · Arpeggio. The "Показати: Full
    chord / Triads" row under the neck goes (Triads stays disabled for sus/11).
  - One metronome: the tempo sheet's Metronome becomes "click with ▶", honoured by the reference
    loop and every drill. The drills' own Metronome buttons (`cm-click`, `sp-click`) go.
  - The ▶ drawer: Jam goes (it is Bass + Drums at once — three buttons for two flags); the
    progression editor shows only when the source is Progression.
  - Practice home: the four section labels (two hold one card) and the intro paragraph go — one
    list of six cards.
  - Desktop header: nav on the brand's line (brand + subtitle + nav now take ~240px at 1280×800).
  - The drill header's "Параметри" becomes an icon so the drill name isn't cut off on a phone.
  - One-minute changes drops "оцінку з мікрофоном додамо згодом" — mic scoring is parked, not
    promised.
  - Orientation matrix review (`tools/shoot.js tabs …`) before shipping.
  - _Data:_ `sp`/`cm` click flags were never saved; the metronome-with-▶ flag is new (additive).
  - _As built:_ `clickOn` (saved, absent = off) replaces the free metronome; M toggles it wherever
    the tempo is offered. Timing keeps its own grid click (it is the drill). On a phone the lens
    uses short labels (Тони · Тризвуки · Арпеджіо, A / ♭3) to stay one row: neck at ~156px on
    360×740. The view descriptions fold under the neck behind the lens's ?.

- [x] **12. Smaller seams** (patch or minor, with 11 or after; done 2026-10-13)
  - Rhythm guitar's own "Гурт" follows the drawer's Bass/Drums instead of keeping its own flag.
  - Key sheet on a phone: the root row stays, the circle sits behind a "Circle of fifths" toggle
    (today both pick the root and the circle is below the fold). Desktop unchanged.
  - The circle's colours stop reusing the degree palette with other meanings (blue is the 5th on
    the neck, IV on the circle): V takes the fifth's colour, IV and the relative key go neutral.
  - Welcome: "Look at a chord or scale" does what "Just look around" does — two choices, or a
    one-line hint instead of the modal.
  - Note naming on a phone shows frets 0–7 of a "find all" board: fit the drill board to the
    screen, or limit it to frets 0–12.
  - **The timed session** (settled 2026-10-13: the Next-up card). Six drills don't need a planner, countdown, block
    chaining and report; on a fresh profile it proposes "Changes + Rhythm guitar, 5 min each".
    Proposal: one "Next up: ⟨most due drill⟩ →" card (`sessionQueue()` already finds it) and
    retire `14-session.js`, the header's block counter + Next, and the report. Stored session
    history stays and is ignored. Lifts the "Freeze" on sessions in the verdicts table either way.
  - _Data:_ the session cut retires `sessMins`; `seqLoopOn` only if progressions always loop.
  - _As built:_ `nextUp()` (13-learner) is the head of `learnerReview().due`, else the first
    drill; the card says why (due · new · cold · slipping). The progress card's own "what's
    next" row went with it. `sessMins` is in `RETIRED`; compat skips the old `sessionMins`
    reading (`RETIRED_SEEN`). `seqLoopOn` stays (progressions can still play once). Note naming
    is capped at frets 0–12 (`withFretCap`) rather than fitted to the screen.

- [x] **13. Project overhead + the real phone** (done 2026-10-13, but for the phone)
  - `tests/smoke.js` is 210 KB (186 KB at step 2) — larger than any app module. Split by area and
    drop pins that the steps above make moot.
  - `tools/shoot.js`'s header narrates "Phase 3 / 4 / 5 / 10/B3"; step 2 cleaned `src/`, not
    `tools/`.
  - `02-changelog.js` is 95 KB of source; the build ships only the newest entries. Older entries
    could live in `CHANGELOG.md` only.
  - The check on a real phone (left over from step 9), before any new drill work.
  - _As built:_ `tests/smoke.js` is the harness (16 KB); the runtime checks run in order from
    `tests/smoke/*.js` by area (none over 45 KB; the moot session pins went in step 12).
    `shoot.js`'s header is a token table; its `session` tokens went, `triads` clicks the lens.
    `02-changelog.js` holds the 5 shipped releases (8 KB); the rest are English in
    `src/changelog-archive.md`, appended to `CHANGELOG.md` (same history). **Still open: the
    real phone**, by hand.

- [x] **14. What it says and what it plays is right** (v2.20.0, 2026-12-25)
  - _Spelling._ The key takes the spelling with fewer accidentals (`keySpell`, 10-scales:
    C♯ major → D♭, A♭ minor → G♯, E♭ Phrygian → D♯; a tie keeps the pick), set in `setKey` /
    `setScale` only, so a save is never respelled. "Same notes as … major" is spelled from the
    mode's letters (`parentMajorLbl`), and the key panel's signature, relative key and
    neighbours come from the same spelling (`KEY_SIG`). Pentatonics and the blues scale are
    spelled by degree (`GAP_DEG`); Lydian's raised fourth reads ♯4 (`scDeg`).
  - _Grips._ Every quality has movable E/A templates (negative offsets allowed; a grip that
    would fall off the nut moves up an octave) plus common open grips; `genVoicing` may drop
    the 5th (and the 9th under a 13th) but not the 3rd, 7th or top tone. The suite checks
    every quality in every key.
  - _Sound._ The progression, Rhythm guitar and the cadence strum grips led from one chord
    to the next (`gripsFor`); a strum rings a bar of the meter. The scheduler ticks from a
    blob worker (setInterval fallback) and looks 0.4 s ahead while hidden. The tuner widens
    its band and window for tunings below Drop D, and a new note resets the needle.
  - _Data:_ none changed. A saved `chVoicing` may now name a different card (the list grew);
    it is clamped as before. Still to do by hand: hear it and look at it on a real phone.

---

## The week of 2026-12-25: the fretboard and improvisation first

Roman's direction (2026-12-25): the app's foundation is **knowing the fretboard and
improvising**; everything else serves that or is improved where needed. That un-parks the
pitch-scored drills below. Work happens on the branch `claude/fretboard-improv-week`
(based on PR #1's branch), in rounds, one draft PR.

- [x] **Round 1 — Find the note on the guitar** (v2.21.0): a note and a string, played into
      the mic (pitch, `13-pitch.js`: one lock per note played) or tapped; a find counts
      when clean and inside the time limit; one learner item per string × note
      (`fret:A2:G`). On a string / on every string; naturals, all 12, the key's notes.
      _Data:_ additive — `ffMode`, `ffStrings`, `ffNotes`, `ffLimit`; items under `fret:`,
      sessions `fretfind:<mode>`.
- [x] **Round 2 — Improvise over the changes** (same night, Roman asked for a bolder
      round): the band plays a chord or a progression (presets in the key or the ▶
      drawer's); the neck follows it bar by bar — chord tones bright, the key's scale
      quiet, the next chord ringed on the last beat; a scale position limits it to one box.
      With the mic: each note flashes as target / chord tone / scale / outside, and each
      change is landed if its first note (¼ beat early to 1 beat late) is a target (any
      chord tone, the 3rd, or 3rd/7th). The guide guitar is silent and the bass an octave
      down while it listens. Records `improv:<over>:<target>` (% landed) for 4+ changes.
      Harmony's "Play over this" opens it.
- [x] **Name notes folded into Find the note** — one fretboard-notes card; Find the note's
      track reads the old `notes` sessions; `note:*` items stay stored, unoffered. Next up
      on a fresh profile is Find the note (`first:true`). The header 🎤 is painted by the
      registry for every drill. Practice: improv · find the note · timing · changes ·
      rhythm · two ear drills (7 cards).
- [x] **Round 3 — Echo the phrase, the fretboard map, tunings and scales**:
      Echo plays a 3–5 note phrase from the key's scale inside one position (starts and
      ends on a tonic-chord tone, steps or skips, never rocking between two notes); you play
      it back (mic: exact pitch in order; or taps). A wrong note ends the try and another
      starts; the phrase is shown numbered after a try. Records `echo:<n>:<motion>` (% right
      first time). Find the note shows a 6 × 12 map of every string × note: not met /
      missed / learning / known. Tunings E♭ standard, D standard, Drop C appended after
      Custom (saved index kept; the picker lists Custom last). Scales Phrygian dominant and
      Lydian dominant appended, written in their parent minor's signature. Practice cap: 8
      cards (three are the fretboard and improvisation).
- [ ] Next candidates: connect scale positions across the neck (a path through the five
      boxes); a visual pass on phone sizes; Practice home emphasis; improvise with a
      backing in the style picker.

## Parked — only if real use asks for it

- Pitch-scored drills (note finding by string, chord-tone targeting, call & response played on
  the guitar). `pitchy` makes them possible; nothing yet shows they are needed more than the
  drills above done well.
- Lead lines scored by onset and pitch.
- Print / export of a chord & scale sheet.
- A general reactive state store (see step 5).
