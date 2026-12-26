/* Euterpe smoke suite — scoring honesty and the breakages around it (v3.0.2).
   One block per fix: the noise gate, the ringing note, what a timing run may score, the
   calibration's devices, Stop, the wake lock, the shortcuts, the mic's states, the day's
   goal and the saved labels. Run by ../smoke.js on its one booted page. */
'use strict';
module.exports = function (ctx) {
  const { ok, win, T } = ctx;
  const doc = win.document;
  const sine = (hz, rms, n, rate) => {
    const a = new Float32Array(n), amp = rms * Math.SQRT2;
    for (let i = 0; i < n; i++) a[i] = amp * Math.sin(2 * Math.PI * hz * i / rate);
    return a;
  };

  /* ---- M1: the noise gate is the RMS it says ---- */
  (function noiseGate() {
    const d = T.pitchDetectorFor(2048);
    ok('M1: the detector gate is the absolute RMS, not a dB value read as power',
       Math.abs(d._minVolumeAbsolute - T.MT_RMS) < 1e-12, String(d._minVolumeAbsolute));
    // −62 dBFS hum at 100 Hz (a mains harmonic) used to read as G2
    const quiet = d.findPitch(sine(100, 0.0008, 2048, 44100), 44100);
    ok('M1: a quiet 100 Hz hum is not a note', quiet[1] === 0, JSON.stringify(quiet));
    const loud = d.findPitch(sine(110, 0.05, 2048, 44100), 44100);
    ok('M1: a played A2 still is', Math.abs(loud[0] - 110) < 1 && loud[1] > 0.9, JSON.stringify(loud));
    ok('M1: nothing sets the gate in decibels any more (tuner and drills share one gate)', !/\.minVolumeDecibels\s*=/.test(ctx.html));
    ok('M1: frameRms measures a frame', Math.abs(T.frameRms(sine(200, 0.1, 4410, 44100)) - 0.1) < 0.002);
  })();

  /* ---- M2: a ringing string answers one question, not the next ---- */
  (function ringingNote() {
    const locks = [];
    const L = T.pitchLocker(m => locks.push(m));
    let lv = 0.2, now = 0;
    const frame = (m) => { L.feed(m, now, lv); now += 16; lv *= 0.985; };
    for (let i = 0; i < 60; i++) frame(64);
    ok('M2: a played note locks once', locks.length === 1 && locks[0] === 64);
    // the round moves on (dgNext → reset) and a cue deafens the lock; the string rings on
    for (let q = 0; q < 4; q++) { L.reset(); if (q % 2) L.deafen(650, now); for (let i = 0; i < 60; i++) frame(64); }
    ok('M2: ...and never again while it rings, across new questions and cues', locks.length === 1, JSON.stringify(locks));
    // a fresh pick of the same note is a new answer
    lv = 0.25;
    for (let i = 0; i < 10; i++) frame(64);
    ok('M2: picking the same note again locks again', locks.length === 2);
    // another note locks at once, ringing or not
    for (let i = 0; i < 10; i++) frame(67);
    ok('M2: a different note locks', locks.length === 3 && locks[2] === 67);
    // silence ends the note: the same pitch after it is a new pluck, even with no level
    for (let i = 0; i < T.PL_RELEASE_FRAMES + 1; i++) L.feed(null, now += 16);
    for (let i = 0; i < 10; i++) L.feed(67, now += 16);
    ok('M2: after silence the same note locks again', locks.length === 4);
    ok('M2: vibrato and decay never read as a re-pick (the threshold is a doubling)', T.PL_REATTACK >= 2);
  })();

  /* ---- M3: only what could be heard is scored ---- */
  (function scoredWindow() {
    const grid = [1, 1.25, 1.5, 1.75, 2];
    ok('M3: slots outside the listening window are dropped, not missed',
       JSON.stringify(T.scoredSlots(grid, [], 1.2, 1.8, 0.06)) === JSON.stringify([1.25, 1.5, 1.75]));
    ok('M3: a slot with the app\'s own sound inside its window is not scored',
       JSON.stringify(T.scoredSlots(grid, [1, 2], -Infinity, Infinity, 0.06)) === JSON.stringify([1.25, 1.5, 1.75]));
    // the guard bypass: the app alone on speakers, the last two slots past the stop
    T.calSetMs(0, true);
    T.setCalOut(-1);
    const g = [], heard = [];
    for (let i = 0; i < 32; i++) { g.push(1 + i * 0.25); if (i < 30) heard.push(1 + i * 0.25 + 0.0005 * (i % 3)); }
    T.sdScore.setOn(true);
    T.sdScore._set(g, heard, { from: 0.9, to: 1 + 29 * 0.25 + 0.07 });
    const sc = T.sdScore._compute();
    ok('M3: the unheard tail no longer lowers the hit rate', sc && sc.hitRate === 1, JSON.stringify(sc));
    ok('M3: ...so the app hearing itself is caught, not scored "Tight"', T.onsetSelfHeard(sc));
    ok('M3: ...and such a run records no timing', T.scoredErr(sc) === undefined);
    T.sdScore.setOn(false);

    // what the timing drill sounds while scored: the downbeat's click, nothing else
    const actx = T.initAudio();
    let made = 0; const real = actx.createBufferSource;
    actx.createBufferSource = function () { made++; return real.apply(this, arguments); };
    T.setMode('practice');
    T.startTiming(); T.setSdSub(1); T.setSdNotes(true);
    T.sdToggle();                           // a run, unscored
    made = 0; T.sdTickNow(0.5, 1);
    const unscored = made;
    T.sdToggle();
    T.sdScore.setOn(true);
    T.sdToggle();
    made = 0; const c0 = T.getClickCount(); T.sdTickNow(0.5, 1);
    ok('M3: unscored, a timing slot sounds its click and note', unscored > 0);
    ok('M3: scored, a slot off the downbeat sounds nothing', made === 0 && T.getClickCount() === c0);
    T.sdTickNow(1.0, 16);
    ok('M3: scored, the bar\'s downbeat still clicks', T.getClickCount() === c0 + 1);
    T.sdScore.setOn(false); T.sdToggle(); T.exitTiming();

    // rhythm guitar: the band and the click go quiet on the scored slots
    T.startRhythm(); T.setSpPattern(1); T.setSpBand(true);
    T.spScore.setOn(true);
    T.spToggle();
    made = 0; const c1 = T.getClickCount(); T.spTickNow(0.5, 2);
    ok('M3: scored rhythm guitar: no hat, kick, snare, bass or guide on a scored slot', made === 0 && T.getClickCount() === c1);
    T.spToggle(); T.spScore.setOn(false);
    T.spToggle();
    made = 0; T.spTickNow(0.5, 2);
    ok('M3: unscored, the band plays as before', made > 0);
    T.spToggle(); T.setSpBand(false); T.exitRhythm();
    actx.createBufferSource = real;
  })();

  /* ---- M4: the round trip belongs to its devices ---- */
  (function calibrationDevices() {
    ok('M4: a steady set of clicks is a measurement', T.calVerdict([40, 41, 42, 40, 43]).ok === true);
    ok('M4: ...its median is the round trip', T.calVerdict([40, 41, 42, 40, 43]).ms === 41);
    const wild = T.calVerdict([40, 90, 15, 160, 60]);
    ok('M4: clicks that disagree are refused, not averaged', !wild.ok && wild.key === 'cal_unsteady');
    ok('M4: too few heard is still refused', T.calVerdict([40, 41]).key === 'cal_unheard');
    // output latency reported then and now: the stored trip follows the difference
    T.calSetMs(100, true);
    const actx = T.initAudio();
    actx.outputLatency = 0.05; actx.baseLatency = 0;
    T.setCalOut(20);
    ok('M4: a 30 ms longer output path adds 30 ms to the round trip', Math.abs(T.calOffsetSec() - 0.13) < 1e-9, String(T.calOffsetSec()));
    T.setCalOut(-1);
    ok('M4: with nothing reported then, the stored trip stands', Math.abs(T.calOffsetSec() - 0.1) < 1e-9);
    delete actx.outputLatency; delete actx.baseLatency;
    // a stale trip is not "measured": no score is recorded against it
    T.setCalStale(true);
    ok('M4: after a device change the trip is not established', T.calMeasured() === false);
    ok('M4: ...so a scored run records no timing', T.scoredErr({ n: 10, meanAbsMs: 20, spreadMs: 12, hitRate: 0.8 }) === undefined);
    T.calSetMs(90, true);
    ok('M4: measuring (or setting it by hand) again clears it', T.calMeasured() === true && T.getCalStale() === false);
    ok('M4: the reported output latency is saved with it', 'calOutMs' in JSON.parse(win.localStorage.getItem('guitarStudio.v1')));
  })();

  /* ---- A1: Stop silences what a clock already queued ---- */
  (function stopSilences() {
    T.initAudio();
    const realCue = T.getBuses().cue;
    let seen = null;
    const c = { interval: () => 0.5, tick: () => { seen = T.getBuses().cue; } };
    T.addClock(c);
    ok('A1: a clock plays through gates of its own', !!c.gates && seen === c.gates.cue && seen !== realCue);
    ok('A1: ...and the buses are the real ones again outside its tick', T.getBuses().cue === realCue);
    let ramp = null;
    c.gates.cue.gain.linearRampToValueAtTime = (v, t) => { ramp = v; return c.gates.cue.gain; };
    T.removeClock(c);
    ok('A1: stopping it fades its gates to silence', ramp === 0 && c.gates === null);
    const c2 = { interval: () => 0.5, tick: () => {} };
    T.addClock(c2);
    let ramp2 = null;
    c2.gates.backing.gain.linearRampToValueAtTime = (v) => { ramp2 = v; return c2.gates.backing.gain; };
    T.removeClock(c2, true);
    ok('A1: a progression\'s last bar is left to ring out', ramp2 === null);
  })();

  /* ---- A3: the screen stays awake through a drill ---- */
  (function wakeLock() {
    let asked = 0;
    const lock = { release: () => Promise.resolve(), addEventListener() {} };
    Object.defineProperty(win.navigator, 'wakeLock', { configurable: true, value: { request: () => { asked++; return Promise.resolve(lock); } } });
    const c = { interval: () => 0.5, tick: () => {} };
    T.addClock(c);
    ok('A3: any running clock (a drill\'s too) wants the screen awake', T.wakeWanted() === true && asked === 1);
    T.removeClock(c);
    ok('A3: ...and lets it go when nothing keeps time', T.wakeWanted() === false);
    delete win.navigator.wakeLock;
  })();

  /* ---- В1/В2: the shortcuts ---- */
  (function shortcuts() {
    const press = (key, code) => doc.dispatchEvent(new win.KeyboardEvent('keydown', { key, code, bubbles: true }));
    ok('В2: a Ukrainian layout\'s "ф" is the A key', T.shortcutKey({ key: 'ф', code: 'KeyA' }) === 'a');
    ok('В2: a Latin letter is taken as typed (AZERTY keeps its letters)', T.shortcutKey({ key: 'a', code: 'KeyQ' }) === 'a');
    ok('В2: a digit is the digit on any layout', T.shortcutKey({ key: '"', code: 'Digit2' }) === '2');
    T.setMode('reference');
    T.setKey(0, 'C');
    press('ф', 'KeyA');
    ok('В2: A–G work in a Ukrainian layout', T.state().keyRoot === 9);
    T.setMode('practice');
    T.startTiming();
    press('2', 'Digit2');
    ok('В1: a number key inside a drill does not leave it', !!T.getSd() && T.state().currentMode === 'practice');
    press('g', 'KeyG');
    ok('В1: a letter inside a drill does not move its key', T.state().keyRoot === 9);
    T.exitTiming();
    T.setMode('reference');
    T.setKbdOn(false);
    press('d', 'KeyD');
    ok('В2: switched off in Settings, no single key does anything', T.state().keyRoot === 9);
    T.setKbdOn(true);
    const b = doc.getElementById('tb-kbd');
    ok('В2: Settings has the switch', !!b && b.getAttribute('aria-pressed') === 'true');
    b.click();
    ok('В2: ...which turns them off and is saved', T.getKbdOn() === false && JSON.parse(win.localStorage.getItem('guitarStudio.v1')).kbdOn === false);
    b.click();
    T.setKey(0, 'C');
  })();

  /* ---- В3: "Listening" only when the mic is open ---- */
  (function micStates() {
    ok('В3: a scored tier switched on is not yet listening', (() => { T.sdScore.setOn(true); const r = T.sdScore.listening() === false; T.sdScore.setOn(false); return r; })());
    ok('В3: a failed mic says the drill goes on unscored (uk)', /без оцінки/.test(T.I18N.uk.mic_unscored));
    ok('В3: ...and in English', /unscored/.test(T.I18N.en.mic_unscored));
    ok('В3: the errors say how to try again', /ще раз/.test(T.I18N.uk.mic_nodev) && /again/.test(T.I18N.en.mic_busy));
    ok('В3: an extra stop never takes the onset refcount below zero', (() => { T.onsetStop(); T.onsetStop(); return T.getOnsetUsers() >= 0; })());
  })();

  /* ---- В4: the day's goal counts practice, not a few bars ---- */
  (function goal() {
    T.resetLearner();
    const now = Date.now();
    T.recordSession('rhythm:chord:downs', 3, now);
    let td = T.learnerToday(now);
    ok('В4: three bars and out is not a drill for the day', td.done === 0 && td.streak === 0);
    T.recordSession('rhythm:chord:downs', T.GOAL_MIN_BARS, now + 1);
    td = T.learnerToday(now + 2);
    ok('В4: a run of ' + T.GOAL_MIN_BARS + ' bars is', td.done === 1 && td.streak === 1);
    T.recordSession('notes:find', 80, now + 3);
    ok('В4: a finished round always is', T.learnerToday(now + 4).done === 2);
    T.renderProgressInto('practice-progress');
    const host = doc.getElementById('practice-progress');
    ok('В4: with no answer judged there is no "0%" accuracy', !!host && !/\b0%/.test(host.textContent));
    T.resetLearner();
    T.renderProgressInto('practice-progress');
  })();

  /* ---- S1: a saved label is a spelling, never markup ---- */
  (function labels() {
    ok('S1: real spellings fit their root', T.lblSpells('F#', 6) && T.lblSpells('Gb', 6) && T.lblSpells('E#', 5) && T.lblSpells('Cb', 11) && T.lblSpells('C', 0));
    ok('S1: a wrong root or anything else does not', !T.lblSpells('C#', 2) && !T.lblSpells('C<b>', 0) && !T.lblSpells('', 0) && !T.lblSpells('H', 11));
    const saved = win.localStorage.getItem('guitarStudio.v1');
    const bad = Object.assign(JSON.parse(saved || '{}'), {
      gRoot: 7, gRootLbl: 'G<img id="pwn1" src="x">',
      chRoot: 2, chLbl: 'D<b id="pwn2">x</b>',
      seq: [{ pc: 9, lbl: 'A<i id="pwn3"></i>', qi: 0, bars: 1 }],
    });
    win.localStorage.setItem('guitarStudio.v1', JSON.stringify(bad));
    T.loadState();
    const st = T.state();
    ok('S1: a hostile key label falls back to the root\'s spelling', st.keyRoot === 7 && st.keyLbl === 'G');
    ok('S1: ...so does a chord label', st.chRoot === 2 && st.chLbl === 'D');
    ok('S1: ...and a progression step\'s', T.getSeq()[0].lbl === 'A');
    T.renderStrip(); T.setSeq(T.getSeq());
    ok('S1: nothing from the save became an element', !doc.getElementById('pwn1') && !doc.getElementById('pwn2') && !doc.getElementById('pwn3'));
    if (saved) win.localStorage.setItem('guitarStudio.v1', saved); else win.localStorage.removeItem('guitarStudio.v1');
    T.loadState(); T.setSeq([]);
  })();
};
