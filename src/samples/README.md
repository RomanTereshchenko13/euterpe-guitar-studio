# Guitar samples

Fifteen notes of a steel-string acoustic guitar, one every three semitones from E2 (MIDI 40)
to A♯5 (MIDI 82), each on the string a player would reach first near the nut. `build.js`
embeds them in `index.html` as base64, so the app still fetches nothing at runtime and
works offline; `05-samples.ts` plays the nearest one at the asked pitch.

Source: **Meta Steel Guitar** from Meta Open Sound
(github.com/facebookincubator/Meta-open-sound, `systems/instruments/meta-steel-guitar`),
the medium layer (`Vel02`), released under **CC0 1.0 Universal** (public domain; no
credit required, credited here anyway).

Processing (ffmpeg): leading silence trimmed, cut to 3 s with a 0.8 s fade-out, peak
normalized to −3 dBFS, mono 44.1 kHz, MP3 at 64 kbps. File name = MIDI note: `gs-<midi>.mp3`.

# Band samples (v3.1)

The backing band's drums and bass, embedded by `build.js` the same way (token
`@@BAND_SAMPLES@@`, keyed by file name) and played by `src/js/audio/06-band-samples.ts`.
Until they decode, or where they can't, the band's synthesized voices play.

**Drums, `bd-<piece>-<n>.mp3`:** from the **Versilian Community Sample Library (VCSL)**
(github.com/sgossner/VCSL), released under **CC0 1.0 Universal**.

| File | VCSL source |
|---|---|
| `bd-kick-1…4` | `Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v3_rr1`, `v5_rr1`, `v5_rr2`, `v7_rr1` |
| `bd-snare-1…5` | `…/Snare Drum, Modern 1/Snare2_HitSN_v3_rr1`, `v5_rr1`, `v5_rr2`, `v7_rr1`, `v7_rr2` |
| `bd-hat-1…5` | `Idiophones/Struck Idiophones/Hi-Hat Cymbal/HiHat_HitC_v2_rr1`, `v2_rr2`, `v3_rr1`, `v3_rr2`, `v4_rr1` |
| `bd-ohat-1` | `…/Hi-Hat Cymbal/HiHat_HitO_rr1` |
| `bd-crash-1` | `…/Suspended Cymbal 1/susCymb1_hit_stick_f1` |
| `bd-tom-0`, `bd-tom-2` | `…/Tom 1/Stick/TomH_HitS_v3_rr1`, `…/Tom 2/Stick/TomL_HitS_v3_rr1` |

**Bass, `bs-<midi>-<take>.mp3`:** from **Growlybass** by Karoryfer Lecolds, a Squier Jazz
Bass recorded direct (github.com/sfzinstruments/karoryfer.growlybass), released under
**CC0 1.0 Universal**: the `sustain/<note>_f_rr1` and `_rr2` takes of E1…A3 (MIDI 28–57,
every three semitones). The file name is the sounding MIDI note (Growlybass names them an
octave up: its `e2` is MIDI 28).

Processing: `tools/make-band-samples.sh` (ffmpeg): leading silence trimmed, cut short with a
fade-out (kick 0.45 s, snare 0.4–0.5 s, hat 0.25 s, open hat 0.9 s, crash 2.4 s, toms
0.6–0.7 s, bass 1.6 s), peak normalized to −3 dBFS, mono 44.1 kHz, MP3 at 64 kbps (bass
56 kbps). About 400 KB in all.
