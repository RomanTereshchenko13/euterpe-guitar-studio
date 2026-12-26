/* Euterpe smoke suite — the backing band (v3.1): the recorded guitar is ready for the
   first ▶, and the band plays an arrangement (comping, a bass line that walks into the
   next chord, fills, crashes, an ending) rather than one strum and a fixed beat.
   The arrangement is pure data (bandBarPlan), checked here on the shared page; the
   recordings' readiness boots a page of its own with a decoder the test resolves by hand. */
'use strict';
module.exports = function (ctx) {
  const { ok, html, T, win } = ctx;
  const doc = win.document;
  const { JSDOM } = require('jsdom');
  const { buildAudioStub } = require('../boot.js');
  const mod = (n, m) => ((n % m) + m) % m;

  /* ---- B1: the first ▶ plays the recordings, not the synthesized string ---- */
  (function firstPlay() {
    const pending = [];
    let offlineMade = 0;
    const dom = new JSDOM(html, {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.test/',
      beforeParse(window) {
        window.__GS_ALLOW_TEST__ = true;
        const AC = buildAudioStub();
        window.AudioContext = AC; window.webkitAudioContext = AC; window.__AC = AC;
        // decoding happens off the audio output, and finishes when the test says so
        window.OfflineAudioContext = function () {
          offlineMade++;
          return { decodeAudioData(buf, okCb) { pending.push(okCb); } };
        };
        window.console.warn = () => {};
        try { window.localStorage.clear(); } catch (e) {}
      }
    });
    const w = dom.window, P = w.__GS_TEST__;
    if (!P) { ok('B1: a second page boots for the samples check', false); return; }
    P.samplesPrewarm();
    ok('B1: the recordings start decoding before any sound, in an offline context',
       P.getSamplesState() === 'loading' && offlineMade === 1 && pending.length >= 10, P.getSamplesState() + ' ' + pending.length);
    ok('B1: ...without opening the audio output', !P.getBuses().sampleBus);
    const n0 = pending.length;
    P.initAudio();
    ok('B1: the live context does not decode them a second time', pending.length === n0 && P.getSamplesState() === 'loading');
    ok('B1: the guitar\'s 15 notes decode with the band\'s drums and bass', n0 === 15 + P.bandSampleCount(), String(n0));

    P.applyPreset(P.SEQ_PRESETS[1]);
    P.seqPlay();
    ok('B1: ▶ while they decode reads as playing at once', P.state().seq === true);
    ok('B1: ...but schedules nothing on the synth yet', P.getClockCount() === 0 && P.getSeqClock().waiting === true);
    P.seqPlay();                                        // Stop while it waits
    ok('B1: Stop while it waits cancels the start', P.state().seq === false && P.getClockCount() === 0);

    const fakeBufs = [];
    pending.forEach(cb => { const b = { duration: 4, sampleRate: 44100, fake: true }; fakeBufs.push(b); cb(b); });
    ok('B1: decoded, the recordings are ready', P.getSamplesState() === 'ready' && Object.keys(P.getSampleBufs()).length === 15);
    ok('B1: ...the band\'s too: a kit and a bass', ['bd-kick-1', 'bd-snare-2', 'bd-hat-1', 'bd-crash-1', 'bs-36-1', 'bs-45-2'].every(k => !!P.getBandBufs()[k]));
    ok('B1: ...and the cancelled ▶ did not start on its own', P.getClockCount() === 0 && P.state().seq === false);

    const ac = w.__AC.__ctx, made = [], real = ac.createBufferSource;
    ac.createBufferSource = function () { const n = real.apply(this, arguments); made.push(n); return n; };
    ac.currentTime = 0;
    P.seqPlay();
    ok('B1: ▶ once they are ready starts at once', P.state().seq === true && P.getClockCount() === 1);
    for (let tms = 0; tms <= 2000; tms += 25) { ac.currentTime = tms / 1000; P.schedAdvance(); }
    const withBuf = made.filter(n => n.buffer && n.buffer.fake);
    ok('B1: the first bar is played on the recordings', withBuf.length >= 6, String(withBuf.length));
    P.seqPlay();
    ac.createBufferSource = real;

    // the recorded kit: velocity layers and round robins, never the same take twice running
    const seq = []; for (let i = 0; i < 12; i++) seq.push(P.drumPick('snare', 0.6));
    ok('B6: a snare never repeats the take before it', seq.every((k, i) => i === 0 || k !== seq[i - 1]), seq.join(' '));
    ok('B6: a soft hit plays the soft layer, a hard one the hard layer',
       P.drumPick('kick', 0.2) === 'bd-kick-1' && P.drumPick('kick', 0.95) === 'bd-kick-4' && P.DRUM_LAYERS.hat[0].includes(P.drumPick('hat', 0.3)));
    const madeK = [], realK = ac.createBufferSource;
    ac.createBufferSource = function () { const n = realK.apply(this, arguments); madeK.push(n); return n; };
    P.initAudio();
    const bk = P.getBandBufs();
    ['kick', 'snare', 'hat', 'ohat', 'crash', 'tom0', 'tom2'].forEach(kind => { madeK.length = 0; P.drumSample(kind, 1, 0.7);
      ok('B6: ' + kind + ' plays a recording', madeK.some(n => n.buffer && Object.values(bk).includes(n.buffer))); });
    madeK.length = 0;
    ok('B6: the bass plays a recording near its pitch', P.bassSample(1, 37, 0.5, 0.8) === true && madeK.some(n => n.buffer === bk['bs-36-1'] || n.buffer === bk['bs-36-2']));
    ok('B6: ...and leaves a note out of its range to the synth', P.bassSample(1, 70, 0.5, 0.8) === false);
    ac.createBufferSource = realK;
    ok('B6: the recordings\' sources and licences are written down',
       /VCSL[\s\S]*CC0/.test(require('fs').readFileSync(require('path').join(__dirname, '../../src/samples/README.md'), 'utf8'))
       && /Growlybass[\s\S]*CC0/.test(require('fs').readFileSync(require('path').join(__dirname, '../../src/samples/README.md'), 'utf8')));

    // where they can't be decoded at all, ▶ doesn't wait
    let ran = false;
    P.samplesWhenReady(() => { ran = true; });
    ok('B1: nothing loading: a waiter runs at once', ran === true);
    w.close();
  })();

  /* ---- B2: the arrangement ---- */
  (function arrangement() {
    const m44 = T.METERS.find(m => m.id === '4/4');
    const plan = o => T.bandBarPlan(Object.assign({ meter: m44, count: 0, pc: 2, qi: 8, nextPc: 7, fill: 'none',
      crash: false, ending: false, comp: true, drums: true, bass: true }, o));

    const p0 = plan({});
    ok('B2: the guitar comps a pattern, downs and ups, not one strum a bar',
       p0.comp.length >= 4 && p0.comp.some(c => c.dir < 0) && p0.comp[0].s === 0 && p0.comp[0].dir > 0, JSON.stringify(p0.comp));
    ok('B2: an upstrum is lighter than the downbeat', p0.comp.filter(c => c.dir < 0).every(c => c.vel < p0.comp[0].vel));
    ok('B2: each strum rings until the next one', p0.comp.every((c, i, a) => i + 1 >= a.length || c.s + c.len === a[i + 1].s));
    ok('B2: alone, the loop strums once a bar to hear the voicing', plan({ comp: false }).comp.length === 1);

    const root = 36 + 2;
    ok('B2: the bass starts on the root on beat 1', p0.bass[0].s === 0 && p0.bass[0].midi === root);
    const app = p0.bass.filter(b => b.role === 'A');
    ok('B2: ...and walks a semitone into the next chord\'s root',
       app.length === 1 && [1, 11].includes(mod(app[0].midi - 7, 12)) && app[0].s === 7, JSON.stringify(app));
    ok('B2: the fifth is the chord\'s own (♭5 in m7♭5)', plan({ qi: T.QUALITIES.findIndex(q => q.short === 'm7♭5') }).bass.some(b => b.role === '5' && b.midi === root + 6));
    const same = plan({ nextPc: 2 }).bass.filter(b => b.role === 'A');
    ok('B2: over the same chord the pickup is a chord tone, not a passing note',
       same.every(b => [0, 7].includes(mod(b.midi - root, 12))), JSON.stringify(same));

    const kinds = p => p.drums.map(d => d.kind);
    ok('B2: the groove is hats, kick and a backbeat snare', ['hat', 'kick', 'snare'].every(k => kinds(p0).includes(k)));
    ok('B2: the backbeat lands on 2 and 4', p0.drums.filter(d => d.kind === 'snare').map(d => d.s).join() === '2,6');
    ok('B2: hats lean on the beat, lighter on the "and"',
       p0.drums.filter(d => d.kind === 'hat' && d.s % 2 === 0 && d.s > 0).every(h => h.vel > Math.max(...p0.drums.filter(d => d.kind === 'hat' && d.s % 2).map(x => x.vel))));
    ok('B2: the busier bar adds a kick and a ghost note', (() => { const p1 = plan({ count: 1 });
      return p1.drums.filter(d => d.kind === 'kick').length > p0.drums.filter(d => d.kind === 'kick').length && kinds(p1).includes('ghost'); })());
    ok('B2: bars differ across a phrase', JSON.stringify(plan({ count: 0 }).bass) !== JSON.stringify(plan({ count: 1 }).bass));

    ok('B2: the 4th bar gets a small fill, the 8th a big one', T.barForm(3, 0, 0).fill === 'small' && T.barForm(7, 0, 0).fill === 'big' && T.barForm(1, 0, 0).fill === 'none');
    ok('B2: a progression of 4+ bars fills into its repeat, and crashes on its top',
       T.barForm(2, 6, 5).fill === 'big' && T.barForm(6, 6, 0).crash === true);
    ok('B2: the first bar and every 8th crash', T.barForm(0, 0, 0).crash && T.barForm(8, 0, 0).crash && !T.barForm(5, 0, 0).crash);
    const big = plan({ count: 7, fill: 'big' }), fillAt = big.drums.filter(d => d.kind.startsWith('tom'));
    ok('B2: a big fill rolls snare into toms over the last two beats, louder as it goes',
       fillAt.length >= 4 && fillAt.every(d => d.s >= 4) && fillAt[fillAt.length - 1].vel > big.drums.filter(d => d.kind === 'snare' && d.s >= 4)[0].vel);
    ok('B2: ...with no hats under it', !big.drums.some(d => d.kind === 'hat' && d.s >= 4));
    // fills: several of each length, never the same twice running, the big ones busier
    ok('B7: at least four fills of each length', T.FILLS.small.length >= 4 && T.FILLS.big.length >= 4);
    const picks = { small: [], big: [] };
    for (let i = 0; i < 40; i++) { picks.small.push(T.pickFill('small')); picks.big.push(T.pickFill('big')); }
    ok('B7: a fill never repeats the one before it', ['small', 'big'].every(z => picks[z].every((k, i) => i === 0 || k !== picks[z][i - 1])), picks.small.join(''));
    ok('B7: ...and every one of them comes up', ['small', 'big'].every(z => new Set(picks[z]).size === T.FILLS[z].length));
    const fillHits = f => f.filter(x => x[1] !== 'kick').length, avg = z => T.FILLS[z].reduce((a, f) => a + fillHits(f), 0) / T.FILLS[z].length;
    ok('B7: a big fill is busier than a small one', avg('big') > avg('small'), avg('big') + ' vs ' + avg('small'));
    ok('B7: every fill stays inside its region', T.FILLS.small.every(f => f.every(x => x[0] >= 0 && x[0] < 2)) && T.FILLS.big.every(f => f.every(x => x[0] >= 0 && x[0] < 4)));
    const fv = k => plan({ count: 7, fill: 'big', fillVariant: k }).drums.filter(d => d.s >= 4).map(d => d.kind + '@' + d.s).join();
    ok('B7: different fills play differently', new Set(T.FILLS.big.map((_, k) => fv(k))).size === T.FILLS.big.length);
    T.METERS.forEach(m => T.FILLS.big.forEach((_, k) => { const p = T.bandBarPlan({ meter: m, count: 7, pc: 0, qi: 0, nextPc: 5, fill: 'big', fillVariant: k, crash: false, ending: false, comp: true, drums: true, bass: true });
      if (!p.drums.every(d => d.s < p.slots)) ok('B7: ' + m.id + ' big fill ' + k + ' fits the bar', false); }));
    ok('B2: the guitar holds the turnaround\'s last strum for the fill', big.comp[big.comp.length - 1].hold === true);
    ok('B2: the 4th bar opens the hat on its last "and"', plan({ count: 2 }).drums.some(d => d.kind === 'ohat') === false
       && T.bandBarPlan({ meter: m44, count: 3, pc: 0, qi: 0, nextPc: 5, fill: 'none', crash: false, ending: false, comp: true, drums: true, bass: true }).drums.some(d => d.kind === 'ohat' && d.s === 7));
    const crashed = plan({ crash: true });
    ok('B2: a crash replaces the downbeat hat', kinds(crashed).includes('crash') && !crashed.drums.some(d => d.kind === 'hat' && d.s === 0));

    const end = plan({ ending: true, count: 5 });
    ok('B2: the ending is one held strum, the root, a crash and a kick',
       end.comp.length === 1 && end.comp[0].hold && end.bass.length === 1 && end.bass[0].midi === root
       && kinds(end).sort().join() === 'crash,kick');
    ok('B2: the band\'s toggles still decide: drums off, no drums; bass off, no bass',
       plan({ drums: false }).drums.length === 0 && plan({ bass: false }).bass.length === 0);

    // the strums: no stutter (v3.1 fix after a listen)
    const grip = [40, 47, 52, 56, 59, 64], notes = T.compNotes(p0, grip);
    const up = p0.comp.find(c => c.dir < 0), down0 = notes.filter(x => x.s === 0);
    ok('B3: an upstrum hits only the top strings', notes.filter(x => x.s === up.s).every(x => grip.indexOf(x.midi) >= 2));
    // 4/4: D(1) · D(2) U(2&) · U(3&) D(4) U(4&): the down on 2 rings its low strings to the down on 4
    const d2 = notes.filter(x => x.s === 2);
    ok('B3: ...so the low strings of a down ring under the ups, to the next down',
       d2.filter(x => x.midi <= 47).every(x => x.endS === 6), JSON.stringify(d2.map(x => [x.midi, x.endS])));
    ok('B3: a string rings until the strum that hits it again', d2.filter(x => x.midi >= 52).every(x => x.endS === 3) && down0.every(x => x.endS === 2));
    const width = s => { const xs = notes.filter(x => x.s === s); return Math.max(...xs.map(x => x.at)) - Math.min(...xs.map(x => x.at)); };
    ok('B3: a strum crosses the strings in under 60 ms (slower reads as a rolled, stumbling chord)',
       p0.comp.every(c => width(c.s) < 0.06), p0.comp.map(c => Math.round(width(c.s) * 1000)).join(','));
    ok('B3: a down crosses low to high, an up high to low',
       down0[0].midi === 40 && notes.filter(x => x.s === up.s)[0].midi === 64);
    // the recordings' lead-in is measured, so every note's attack lands on its beat
    const fakeBuf = (lead, rate) => { const d = new Float32Array(rate); for (let i = Math.round(lead * rate); i < rate; i++) d[i] = 0.5 * Math.sin(i / 7); return { sampleRate: rate, getChannelData: () => d }; };
    ok('B3: a recording\'s lead-in is measured (43 ms of silence → start ~40 ms in)', Math.abs(T.measureOnset(fakeBuf(0.043, 44100)) - 0.040) < 0.002, String(T.measureOnset(fakeBuf(0.043, 44100))));
    ok('B3: ...and one that starts at once starts at 0', T.measureOnset(fakeBuf(0, 44100)) === 0);
    ok('B3: a buffer that can\'t be read starts at 0', T.measureOnset({}) === 0);

    // the groove: fixed offsets per part, not scatter; the downbeat on the grid
    ok('B4: the downbeat sits on the grid for every part', Object.keys(T.GROOVE).every(k => T.grooveAt(k, 0, 2) === 0));
    ok('B4: the snare sits behind the beat, the hats ahead', T.grooveAt('snare', 2, 2) > 0 && T.grooveAt('hat', 3, 2) < 0 && T.grooveAt('hat', 2, 2) < 0);
    ok('B4: offsets stay small (under 10 ms, below the point where groove ratings drop)',
       Object.values(T.GROOVE).every(g => Math.abs(g.on) < 0.01 && Math.abs(g.off) < 0.01));
    // swing
    ok('B4: shuffle at 2:1 puts the second eighth on the last triplet', Math.abs(T.swingSlot(1, 2, 2) - 4 / 3) < 1e-9 && Math.abs(T.swingSlot(3, 2, 2) - (2 + 4 / 3)) < 1e-9);
    ok('B4: ...and leaves the beats where they are', T.swingSlot(0, 2, 2) === 0 && T.swingSlot(2, 2, 2) === 2 && T.swingSlot(6, 2, 2) === 6);
    ok('B4: a fill\'s sixteenths bend with it, in order', [0, 0.5, 1, 1.5, 2].map(x => T.swingSlot(x, 2, 2)).every((v, i, a) => i === 0 || v > a[i - 1]));
    ok('B4: straight, or in x/8, nothing moves', T.swingSlot(1, 2, 0) === 1 && T.swingSlot(1, 1, 2) === 1);
    ok('B4: the swing evens out as the tempo rises', T.swingRatio(80) === 2 && T.swingRatio(140) < 2 && T.swingRatio(200) >= 1.4 && T.swingRatio(200) < T.swingRatio(140));
    const blues = T.SEQ_PRESETS.find(p => p.name === 'Blues 12'), pop = T.SEQ_PRESETS.find(p => p.name === 'I–V–vi–IV');
    T.applyPreset(blues);
    ok('B4: the 12-bar blues comes shuffled', T.getShuffle() === true && doc.getElementById('tb-shuffle').getAttribute('aria-pressed') === 'true');
    T.applyPreset(pop);
    ok('B4: ...a pop progression straight', T.getShuffle() === false);
    doc.getElementById('tb-shuffle').click();
    ok('B4: the drawer\'s Shuffle switches it, and it is saved', T.getShuffle() === true && /"shuffleOn":true/.test(win.localStorage.getItem('guitarStudio.v1')));
    doc.getElementById('tb-shuffle').click();
    ok('B4: the Shuffle button is named in both languages', !!T.I18N.uk.tb_shuffle && !!T.I18N.en.tb_shuffle);
    // noise: long enough for a crash, read from anywhere
    ok('B4: a crash fits in the noise without looping', T.noiseAt(1.85) >= 0 && T.noiseAt(1.85) <= 0.1 && !/src\.loop\s*=\s*true/.test(html));

    // every meter: on the grid, in range, and light enough for a phone
    T.METERS.forEach(m => {
      [0, 1, 3, 7].forEach(count => {
        const f = T.barForm(count, 0, 0);
        const p = T.bandBarPlan({ meter: m, count, pc: 9, qi: 1, nextPc: 4, fill: f.fill, crash: f.crash, ending: false, comp: true, drums: true, bass: true });
        const n = p.slots, all = [].concat(p.comp, p.bass, p.drums);
        ok('B2: ' + m.id + ' bar ' + (count + 1) + ': every part on the bar\'s grid', n > 0 && all.every(e => e.s >= 0 && e.s < n), JSON.stringify(all.filter(e => e.s >= n)));
        ok('B2: ' + m.id + ' bar ' + (count + 1) + ': the bass stays in a bass register', p.bass.length > 0 && p.bass.every(b => b.midi >= 28 && b.midi <= 60));
        const voices = p.comp.reduce((a, c) => a + (c.top ? 4 : 6), 0) + p.drums.length * 2 + p.bass.length * 3;
        ok('B2: ' + m.id + ' bar ' + (count + 1) + ': a bar stays within a phone\'s budget of voices', voices <= 120, String(voices));
      });
    });

    // played for real on the stub: a progression bar with the band makes sound on every bus
    T.initAudio();
    const was = [T.state().bassOn, T.state().grooveOn];
    if (!was[0]) T.bassToggle(); if (!was[1]) T.drumsToggle();
    const pl = T.scheduleBar({ midis: [40, 45, 50, 55, 59, 64], pc: 4, qi: 1, nextPc: 9, count: 7, progBars: 4, progBar: 3, comp: true }, 1);
    ok('B2: scheduleBar plays the plan it built (a big fill into the repeat)', pl.drums.filter(d => d.s >= 4).length >= 4 && !pl.drums.some(d => d.kind === 'hat' && d.s >= 4) && pl.bass.length > 2);
    if (!was[0]) T.bassToggle(); if (!was[1]) T.drumsToggle();

    // voices are built a beat ahead, not the whole bar at the bar line; Stop drops the rest
    let ran = 0; T.deferVoice(5, () => { ran++; });
    ok('B5: outside a bar\'s tick a voice is built at once', ran === 1);
    const ac = win.__AC.__ctx;
    if (!T.state().bassOn) T.bassToggle(); if (!T.state().grooveOn) T.drumsToggle();
    T.setMode('reference'); T.selectTab('harmony');
    ac.currentTime = 10; T.loopToggle();
    const lc = T.getLoopClock();
    const queued = lc && lc.deferred ? lc.deferred.length : 0;
    ok('B5: a bar with the band queues most of its voices for later', queued > 5, String(queued));
    ac.currentTime = 10 + T.barSec() * 0.6; T.schedAdvance();
    ok('B5: ...and builds them as their time comes', lc.deferred.length < queued, lc.deferred.length + ' of ' + queued);
    T.loopToggle();
    ok('B5: Stop drops what was not built yet', !lc.deferred && T.state().loop === false);
    if (!was[0]) T.bassToggle(); if (!was[1]) T.drumsToggle();
    ac.currentTime = 0;
  })();
};
