# Guitar samples

Fifteen notes of a steel-string acoustic guitar, one every three semitones from E2 (MIDI 40)
to A♯5 (MIDI 82), each on the string a player would reach first near the nut. `build.js`
embeds them in `index.html` as base64, so the app still fetches nothing at runtime and
works offline; `05-audio.js` plays the nearest one at the asked pitch.

Source: **Meta Steel Guitar** from Meta Open Sound
(github.com/facebookincubator/Meta-open-sound, `systems/instruments/meta-steel-guitar`),
the medium layer (`Vel02`), released under **CC0 1.0 Universal** (public domain; no
credit required, credited here anyway).

Processing (ffmpeg): leading silence trimmed, cut to 3 s with a 0.8 s fade-out, peak
normalized to −3 dBFS, mono 44.1 kHz, MP3 at 64 kbps. File name = MIDI note: `gs-<midi>.mp3`.
