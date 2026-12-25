/* Euterpe smoke suite — the drills: note naming, ear, chord changes, rhythm guitar, timing; the registry and the shared drill key.
   Run by ../smoke.js, in order, against its one booted page: the blocks share that page's
   state, so an area may rely on what an earlier one left behind. */
'use strict';
module.exports = function (ctx) {
  const { ok, approx, html, dom, win, T, byShort } = ctx;


  /* (the note-naming drill's checks went with it in v2.21.0: Find the note below replaces it) */

  /* ---- v2.21.0: find the note on the guitar — a note and a string, by mic or tap ---- */
  (function fretFind() {
    const doc = win.document;
    const vis = id => { const el = doc.getElementById(id); return !!el && !el.hidden && !el.closest('[hidden]'); };
    const std = T.getOpenMidi();
    // targets: one pitch per string inside frets 0–12, two at the open string and the 12th
    const gA = T.ffTargets(4, 7);           // G on the A string
    ok('ff: G on the A string is fret 10 only', gA.frets.join() === '10' && [...gA.midis].join() === String(std[4] + 10), gA.frets.join());
    const eE = T.ffTargets(5, 4);           // E on the low E string
    ok('ff: E on the low E string is the open string and the 12th fret', eE.frets.join() === '0,12' && eE.midis.size === 2);
    ok('ff: items are named by the open string\'s pitch, so a tuning is its own set of facts',
       T.ffItemId(4, 7) === 'fret:A2:G' && T.ffItemId(0, 0) === 'fret:E4:C');

    /* the lock: one event per note played, however long it rings */
    const got = []; const L = T.pitchLocker(m => got.push(m));
    let now = 1000;
    for (let i = 0; i < 20; i++) L.feed(55.1, now += 16);
    ok('ff lock: a held note locks once', got.join() === '55', got.join());
    for (let i = 0; i < T.PL_LOCK_FRAMES + 2; i++) L.feed(57, now += 16);
    ok('ff lock: a new pitch (a hammer-on) is a new note', got.join() === '55,57', got.join());
    for (let i = 0; i < T.PL_RELEASE_FRAMES + 1; i++) L.feed(null, now += 16);
    for (let i = 0; i < T.PL_LOCK_FRAMES; i++) L.feed(57, now += 16);
    ok('ff lock: the same note plucked again after silence counts again', got.join() === '55,57,57', got.join());
    const g2 = []; const L2 = T.pitchLocker(m => g2.push(m)); now = 5000;
    [55, 55, 67, 55, 55, 55, 55, 55].forEach(m => L2.feed(m, now += 16));
    ok('ff lock: a one-frame octave flip neither locks nor breaks the note', g2.join() === '55', g2.join());
    const g3 = []; const L3 = T.pitchLocker(m => g3.push(m)); now = 9000;
    for (let i = 0; i < 12; i++) L3.feed(55 + i * 0.25, now += 16);   // a slide/bend through frets
    ok('ff lock: a slide passing through frets locks nothing it only passes', g3.length <= 1, g3.join());
    const g4 = []; const L4 = T.pitchLocker(m => g4.push(m)); now = 20000;
    L4.deafen(450, now);
    for (let i = 0; i < 10; i++) L4.feed(76, now += 16);              // the app's own cue
    ok('ff lock: deaf while the app\'s own cue plays', g4.length === 0);

    /* the queue: the strings picked, due items first, never the same note twice running */
    T.resetLearner();
    T.setFf({ mode: 'string', strings: [false, false, false, false, true, false], notes: 'nat', limit: 1 });
    const q = T.ffBuildQueue();
    ok('ff queue: a round is FF_LEN prompts on the picked string', q.length === T.FF_LEN && q.every(x => x.si === 4), q.map(x => x.si).join());
    ok('ff queue: naturals only', q.every(x => [0, 2, 4, 5, 7, 9, 11].includes(x.pc)));
    ok('ff queue: never the same note twice running', q.every((x, i) => !i || x.pc !== q[i - 1].pc));
    const NOW = Date.now();
    T.recordAttempt('fret:A2:D', false, NOW - 120000);      // missed two minutes ago: due
    ['C', 'E', 'F', 'G', 'A', 'B'].forEach(n => T.recordAttempt('fret:A2:' + n, true, NOW));
    ok('ff queue: a due item comes first', T.ffBuildQueue()[0].pc === 2, T.ffBuildQueue().map(x => x.pc).join());
    T.setFf({ mode: 'across' });
    const qa = T.ffBuildQueue();
    ok('ff queue: every string = a note on all six strings, low to high', qa.length === 12 &&
       qa.slice(0, 6).map(x => x.si).join() === '5,4,3,2,1,0' && qa.slice(0, 6).every(x => x.pc === qa[0].pc), qa.map(x => x.si + ':' + x.pc).join(' '));
    T.setFf({ notes: 'key' });
    const was = T.state();
    T.setKey(10, 'Bb', 0);
    ok('ff: the key\'s notes are spelled as the key writes them (B♭ major: E♭, not D♯)', T.ffNoteName(3) === 'E♭' && T.ffNoteName(10) === 'B♭', T.ffNoteName(3));
    T.setKey(was.keyRoot, was.keyLbl, was.scIdx);
    T.setFf({ mode: 'string', notes: 'all' });
    ok('ff: a sharp is shown with its flat name, both being what a chart may say', T.ffNoteName(6) === 'F♯/G♭', T.ffNoteName(6));
    T.setFf({ notes: 'nat' });

    /* the drill: a card, the setup, ▶ starts a round */
    T.resetLearner();
    T.setMode('practice');
    doc.getElementById('start-fretfind').click();
    ok('ff: the card opens its area', vis('ff-area') && !vis('practice-home'));
    ok('ff: nothing runs until ▶ — the setup comes first', T.getFx() && !T.getFx().running && vis('ff-setup'));
    ok('ff: ▶ says Start', doc.getElementById('chip-play') && !doc.getElementById('chip-play').hidden);
    ok('ff: the setup offers the two ways, the strings and the notes',
       doc.querySelectorAll('#ff-modes .btn').length === 2 && doc.querySelectorAll('#ff-strings .btn').length === 6 && doc.querySelectorAll('#ff-notes .btn').length === 3);
    ok('ff: the strings read 6 first, as a player counts them', doc.querySelector('#ff-strings .btn').textContent.indexOf('6') === 0);
    ok('ff: no latency box — the mic hears pitch, not timing', T.DRILLS.find(d => d.id === 'fretfind').latency === false);
    T.ffToggle();
    let fx = T.getFx();
    ok('ff: ▶ starts a round', fx.running && fx.cur && fx.total === T.FF_LEN);
    ok('ff: the prompt names the note and the string', /drill-target/.test(doc.getElementById('ff-prompt').innerHTML) && /5/.test(doc.getElementById('ff-prompt').textContent));
    ok('ff: the board lights the string to play', doc.querySelectorAll('#ff-board .srow.ff-target').length === 1 &&
       [...doc.querySelectorAll('#ff-board .srow')].indexOf(doc.querySelector('#ff-board .srow.ff-target')) === fx.cur.si);

    // a wrong note: a miss, the prompt stays, and the player hears what they played
    const c0 = fx.cur, wrongPc = (c0.pc + 1) % 12;
    T.ffHeard(std[c0.si] + ((wrongPc - std[c0.si] % 12 + 12) % 12) + 0);
    ok('ff: a wrong pitch is a miss, and the prompt stays', T.getFx().wrongThis === 1 && T.getFx().cur === c0);
    ok('ff: ...and it says which note that was', doc.getElementById('ff-feedback').textContent.length > 2);
    // the same note in another octave: a hint, not a miss
    T.ffHeard([...c0.midis][0] + 12);
    ok('ff: the right note in another octave is a hint, not a miss', T.getFx().wrongThis === 1 && /ff-feedback warn/.test(doc.getElementById('ff-feedback').className));
    // the right pitch: found, recorded as not known (there was a wrong note first)
    T.ffHeard([...c0.midis][0]);
    fx = T.getFx();
    ok('ff: the right pitch finds it', fx.done === 1 && fx.results[0].ok === false && !fx.cur);
    ok('ff: ...recorded on its string × note item', T.getLearner().items[T.ffItemId(c0.si, c0.pc)].seen === 1);
    T.ffNext();
    // a tap on the right place, first time, in time: known
    const c1 = T.getFx().cur;
    T.ffTap(c1.si, c1.frets[0]);
    ok('ff: a clean tap in time counts as known', T.getFx().results[1].ok === true);
    T.ffNext();
    // a tap on the same note on another string: a hint only
    const c2 = T.getFx().cur, other = c2.si === 5 ? 4 : 5, of = T.ffTargets(other, c2.pc).frets[0];
    T.ffTap(other, of);
    ok('ff: the same note on another string is a hint, not a find', T.getFx().cur === c2 && T.getFx().wrongThis === 0);
    // time is up: the answer shows, and the find no longer counts
    T.ffReveal();
    ok('ff: a time-out shows where it is', doc.querySelectorAll('#ff-board .dot.quiz.reveal').length === c2.frets.length);
    T.ffTap(c2.si, c2.frets[0]);
    ok('ff: a find after the reveal is not known', T.getFx().results[2].ok === false && T.getFx().results[2].revealed === true);
    T.ffNext();
    // skip: a miss
    T.ffSkip();
    ok('ff: Skip records a miss and moves on', T.getFx().results.length === 4 && T.getFx().results[3].ok === false && T.getFx().done === 4);
    // finish the round cleanly
    let guard = 0;
    while (T.getFx().running && guard++ < 40) { const c = T.getFx().cur; if (!c) { T.ffNext(); continue; } T.ffTap(c.si, c.frets[0]); T.ffNext(); }
    fx = T.getFx();
    ok('ff: the round finishes after FF_LEN prompts', fx.finished && fx.results.length === T.FF_LEN);
    ok('ff: the summary shows', vis('ff-summary') && !vis('ff-active'));
    const pct = Math.round(fx.results.filter(r => r.ok).length / T.FF_LEN * 100);
    ok('ff: the round is recorded as % known', T.learnerTrend('fretfind:' + T.getFf().mode).last === pct, T.learnerTrend('fretfind:string').last + ' vs ' + pct);
    ok('ff: the summary offers the misses for review on the neck', doc.querySelectorAll('#ff-summary [data-rv]').length >= 1);
    ok('ff: the track is a recall namespace for Next up', T.learnerReview().by.fret !== undefined);
    doc.querySelector('#ff-summary [data-sum="again"]').click();
    ok('ff: Again starts a fresh round in place', T.getFx().running && T.getFx().results.length === 0 && vis('ff-active') && !vis('ff-summary'));
    T.ffStop();
    ok('ff: ■ stops the round and keeps the drill open', T.getFx() && !T.getFx().running && vis('ff-area'));

    /* the setup is saved, and an old save without it opens on the defaults */
    T.setFf({ mode: 'across', limit: 2 });
    const snap = T.snapshotState();
    ok('ff: the setup is saved', snap.ffMode === 'across' && snap.ffLimit === 2 && Array.isArray(snap.ffStrings));
    T.setFf({ mode: 'string', limit: 1 });
    T.exitAllDrills && T.exitAllDrills();
    T.resetLearner();
  })();

  /* ---- v2.21.0: improvise over the changes — the neck follows the band, the mic hears the landings ---- */
  (function improv() {
    const doc = win.document;
    const vis = id => { const el = doc.getElementById(id); return !!el && !el.hidden && !el.closest('[hidden]'); };
    const was = T.state();
    T.setKey(0, 'C', 0);                                  // C major
    T.resetLearner();
    T.setIv({ over: 'prog', prog: 0, target: 'third', pos: 0, labels: 'deg' });   // ii–V–I
    T.setMode('practice');
    doc.getElementById('start-improv').click();
    ok('iv: the card opens its area, nothing playing yet', vis('iv-area') && T.getIv() && !T.getIv().playing);
    const bars = T.ivBars().map(b => b.lbl + b.qi);
    ok('iv: ii–V–I is laid on the key, one chord per bar (I held two)', bars.join() === 'D8,G6,C7,C7', bars.join());
    T.setKey(9, 'A', 5);
    ok('iv: a minor key gets minor progressions (iiø–V–i: Bm7♭5 · E7 · Am7)', T.ivBars().map(b => b.lbl + b.qi).join() === 'B9,E6,A8,A8', T.ivBars().map(b => b.lbl + b.qi).join());
    T.setKey(0, 'C', 0);
    ok('iv: the neck shows the chord sounding and the key\'s scale under it',
       doc.querySelectorAll('#iv-board .dot.iv-tone').length > 0 && doc.querySelectorAll('#iv-board .dot.iv-scale').length > 0);
    ok('iv: the 3rd is marked as the target', [...doc.querySelectorAll('#iv-board .dot.iv-target')].every(d => d.textContent === '♭3') &&
       doc.querySelectorAll('#iv-board .dot.iv-target').length > 0);
    T.ivShowNext();
    ok('iv: on the last beat the next chord\'s tones are ringed', doc.querySelectorAll('#iv-board .dot.iv-next').length > 0);
    ok('iv: NOW names the chord sounding, NEXT the one coming', doc.getElementById('iv-now').textContent === 'Dm7' && doc.getElementById('iv-next').textContent === 'G7');
    // classification against the chord
    const Dm7 = { pc: 2, qi: 8, lbl: 'D' };
    ok('iv: F over Dm7 is the target (its 3rd)', T.ivClassify(5, Dm7) === 'target');
    ok('iv: D over Dm7 is a chord tone', T.ivClassify(2, Dm7) === 'chord');
    ok('iv: E over Dm7 is in the scale', T.ivClassify(4, Dm7) === 'scale');
    ok('iv: F♯ over Dm7 is outside', T.ivClassify(6, Dm7) === 'out');
    ok('iv: guide tones are the 3rd and the 7th', T.ivIsTarget(0, Dm7, 'guide') && T.ivIsTarget(5, Dm7, 'guide') && !T.ivIsTarget(2, Dm7, 'guide'));

    // a scored run: five changes, landed on three
    T.setIvMic(true);
    T.ivPlay();
    ok('iv: ▶ starts the band', T.getIv().playing);
    T.ivDetach();                     // the test drives the clock itself
    const p = 60 / T.getTempo() * (4 / T.curMeter().unit);
    for (let c = 0; c < 20; c++) T.ivTickNow(c * p, c);
    T.ivHeard(65, 0.1 * p);           // F over Dm7, on the change: landed
    T.ivHeard(71, 4 * p - 0.1 * p);   // B over G7, a hair early: anticipated, landed
    T.ivHeard(67, 8 * p + 0.2 * p);   // G over Cmaj7: a chord tone, not the 3rd
    T.ivHeard(64, 8 * p + 0.5 * p);   // ...the 3rd after that does not count — the first note decides
    T.ivHeard(64, 12 * p + 0.5 * p);  // E over Cmaj7 (bar 2): landed
    ok('iv: a note below the lowest string is the bass, not the guitar', T.ivHeard(30, 16 * p) === null);
    T.ivHeard(66, 16 * p + 2 * p);    // F♯ two beats into Dm7: outside, and too late to decide the change
    T.ivStop();
    const iv = T.getIv();
    ok('iv: the run is scored on the changes landed', iv.lastRun && iv.lastRun.changes === 5 && iv.lastRun.landed === 3 && iv.lastRun.pct === 60, JSON.stringify(iv.lastRun));
    ok('iv: ...and on what share of notes were chord tones / in the scale', iv.lastRun.notes === 6 && iv.lastRun.chordPct === 83 && iv.lastRun.scalePct === 83, JSON.stringify(iv.lastRun));
    const ss = T.getLearner().sessions;
    ok('iv: a scored run is recorded by progression and target', ss.length && ss[ss.length - 1].drill === 'improv:ii–V–I:third' && ss[ss.length - 1].score === 60);
    ok('iv: the result shows under the neck', vis('iv-hud') && /3 \/ 5/.test(doc.getElementById('iv-hud').textContent));
    // without the mic it is a jam companion: nothing is recorded
    T.setIvMic(false);
    T.ivPlay(); T.ivDetach(); for (let c = 0; c < 20; c++) T.ivTickNow(c * p, c); T.ivStop();
    ok('iv: a run without the mic records nothing', T.getLearner().sessions.length === ss.length);
    // the setup is saved
    T.setIv({ target: 'guide', pos: 2, labels: 'names' });
    const snap = T.snapshotState();
    ok('iv: the setup is saved', snap.ivTarget === 'guide' && snap.ivPos === 2 && snap.ivLabels === 'names' && snap.ivOver === 'prog' && snap.ivProg === 0);
    { const fr = [...doc.querySelectorAll('#iv-board .dot')].map(d => +d.dataset.f);
      ok('iv: a position shows only that box', fr.length > 0 && Math.max.apply(null, fr) - Math.min.apply(null, fr) <= 4, fr.join()); }
    T.setIv({ target: 'chord', pos: 0, labels: 'deg' });
    T.exitAllDrills();
    // Reference: "Play over this" opens it
    T.setMode('reference'); T.selectTab('harmony');
    const seam = doc.querySelector('#suggest-body [data-seam="improv"]');
    ok('iv: Play over this offers Improvise over this', !!seam);
    if (seam) seam.click();
    ok('iv: ...which opens the drill', T.getIv() && vis('iv-area'));
    T.exitAllDrills(); T.setMode('reference');
    T.setKey(was.keyRoot, was.keyLbl, was.scIdx);
    T.resetLearner();
  })();

  /* ---- v2.21.0: echo the phrase — hear a line, play it back in position ---- */
  (function echoDrill() {
    const doc = win.document;
    const vis = id => { const el = doc.getElementById(id); return !!el && !el.hidden && !el.closest('[hidden]'); };
    const was = T.state();
    T.setKey(9, 'A', 7);                                  // A minor pentatonic
    T.resetLearner();
    T.setEcho({ size: 1, motion: 'step', pos: 1 });     // 4 notes, steps, position 1
    const pool = T.echoPool();
    const pent = new Set([9, 0, 2, 4, 7]);
    ok('echo: the pool is the key\'s scale inside the position', pool.length >= 10 && pool.every(n => pent.has(n.midi % 12)) && pool.every(n => n.f >= 5 && n.f <= 9), pool.map(n => n.f).join());
    ok('echo: one place per pitch, lowest first', pool.every((n, i) => !i || n.midi > pool[i - 1].midi));
    let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const home = T.echoTonicPcs();
    let fine = true, bad = '';
    for (let k = 0; k < 40; k++) {
      const ph = T.echoPhrase(4, 'step', rnd);
      const idx = ph.map(n => pool.findIndex(p => p.midi === n.midi));
      const steps = idx.slice(1).every((x, i) => Math.abs(x - idx[i]) <= 2 && x !== idx[i]);
      const zigzag = idx.slice(2).some((x, i) => x === idx[i]);
      if (ph.length !== 4 || !home.has(ph[0].midi % 12) || !steps || zigzag) { fine = false; bad = idx.join(); break; }
    }
    ok('echo: a phrase starts on a tonic-chord tone and moves by step, never repeating a note or rocking between two', fine, bad);
    const ends = Array.from({ length: 30 }, () => T.echoPhrase(4, 'step', rnd)).filter(ph => home.has(ph[ph.length - 1].midi % 12)).length;
    ok('echo: ...and nearly always comes home to one', ends >= 24, ends + '/30');
    const skips = Array.from({ length: 30 }, () => T.echoPhrase(5, 'skip', rnd)).some(ph => {
      const idx = ph.map(n => pool.findIndex(p => p.midi === n.midi)); return idx.slice(1).some((x, i) => Math.abs(x - idx[i]) >= 2); });
    ok('echo: the skip level leaps', skips);

    T.setMode('practice');
    doc.getElementById('start-echo').click();
    ok('echo: the card opens its area', vis('ec-area') && T.getEcho() && !T.getEcho().running);
    ok('echo: the neck shows the position before a phrase', doc.querySelectorAll('#ec-board .dot').length === pool.length + 0 || doc.querySelectorAll('#ec-board .dot').length >= pool.length);
    T.echoStart();
    let e = T.getEcho();
    ok('echo: ▶ plays a phrase and waits for you', e.running && e.phrase.length === 4 && !e.listening);
    T.echoHeard(e.phrase[0].midi);
    ok('echo: notes played while the app plays are not taken', T.getEcho().played.length === 0);
    T.echoListen();
    // a wrong first note: the try ends, and the octave is named when it is only the octave
    T.echoHeard(e.phrase[0].midi + 12);
    ok('echo: the right note in the wrong octave ends the try, and says so', T.getEcho().tries === 1 && /ec-feedback bad/.test(doc.getElementById('ec-feedback').className) && !T.getEcho().listening);
    ok('echo: after a try the phrase is shown on the neck, numbered', doc.querySelectorAll('#ec-board .dot.ec-step').length === new Set(T.getEcho().phrase.map(n => n.si + ':' + n.f)).size, doc.querySelectorAll('#ec-board .dot').length + ' dots, ' + JSON.stringify(T.getEcho().phrase));
    T.echoListen();
    e.phrase.forEach(n => T.echoHeard(n.midi));
    e = T.getEcho();
    ok('echo: played back right on the second try: counted, not first time', e.done === 1 && e.okN === 0 && e.results[0].ok === false && e.results[0].tries === 2, JSON.stringify({ d: e.done, ok: e.okN, r: e.results, p: e.played, l: e.listening }));
    T.echoNextNow();
    T.echoListen();
    T.getEcho().phrase.forEach(n => T.echoTap(n.si, n.f));
    ok('echo: tapped right first time counts', T.getEcho().okN === 1);
    let guard = 0;
    while (T.getEcho().running && guard++ < 40) { T.echoNextNow(); if (!T.getEcho().running) break; T.echoListen(); T.getEcho().phrase.forEach(n => T.echoHeard(n.midi)); }
    e = T.getEcho();
    ok('echo: a round is ECHO_LEN phrases, then the summary', e.finished && e.results.length === T.ECHO_LEN && vis('ec-summary'));
    const ss = T.getLearner().sessions;
    ok('echo: the round is recorded as % right first time', ss[ss.length - 1].drill === 'echo:4:step' && ss[ss.length - 1].score === Math.round(e.okN / T.ECHO_LEN * 100), ss[ss.length - 1].drill + ' ' + ss[ss.length - 1].score);
    ok('echo: the setup is saved', T.snapshotState().echoSize === 1 && T.snapshotState().echoMotion === 'step' && T.snapshotState().echoPos === 1);
    T.exitAllDrills(); T.setMode('reference');
    T.setKey(was.keyRoot, was.keyLbl, was.scIdx);
    T.resetLearner();
  })();

  /* ---- v2.21.0: the fretboard map, new tunings and two dominant scales ---- */
  (function mapTuningsScales() {
    const doc = win.document;
    T.resetLearner();
    ok('map: a fresh profile knows nothing yet', T.ffMapStats().known === 0 && T.ffMapStats().met === 0 && T.ffMapStats().total === 72);
    const NOW = Date.now();
    ['fret:A2:C'].forEach(id => { T.recordAttempt(id, true, NOW); T.recordAttempt(id, true, NOW); T.recordAttempt(id, true, NOW); });
    T.recordAttempt('fret:A2:D', true, NOW);
    T.recordAttempt('fret:A2:E', false, NOW);
    ok('map: states follow the item (3 in a row = known, 1–2 = learning, a miss = missed)',
       T.ffItemState(4, 0) === 'known' && T.ffItemState(4, 2) === 'learning' && T.ffItemState(4, 4) === 'weak' && T.ffItemState(5, 0) === 'new');
    T.setMode('practice'); doc.getElementById('start-fretfind').click();
    ok('map: the setup shows the map, 6 strings × 12 notes', doc.querySelectorAll('#ff-map .ffm-row').length === 6 && doc.querySelectorAll('#ff-map .ffm-cell:not(.ffm-legend .ffm-cell)').length >= 72
       && doc.querySelectorAll('#ff-map .ffm-grid .ffm-known').length === 1);
    T.exitAllDrills(); T.setMode('reference');
    T.resetLearner();
    // tunings: three added after Custom, listed before it
    const ids = T.TUNINGS.map(tu => tu.id);
    ok('tunings: E♭ standard, D standard and Drop C exist', ['ebstd', 'dstd', 'dropc'].every(id => ids.includes(id)));
    ok('tunings: Custom keeps its saved index (4)', T.TUNINGS[4].custom === true);
    ok('tunings: the picker lists Custom last', T.TUNINGS[T.tuningOrder()[T.tuningOrder().length - 1]].custom === true);
    const opts = [...doc.querySelectorAll('#tb-tuning option')];
    ok('tunings: ...and the select follows that order', opts.length === T.TUNINGS.length && /Custom|Власний/.test(opts[opts.length - 1].textContent));
    ok('tunings: Drop C is C G C F A D', T.TUNINGS.find(tu => tu.id === 'dropc').midi.join() === '62,57,53,48,43,36');
    // scales
    const pd = T.SCALES.findIndex(s => s.en === 'Phrygian dominant'), ld = T.SCALES.findIndex(s => s.en === 'Lydian dominant');
    ok('scales: Phrygian dominant and Lydian dominant are appended (saved indices keep their meaning)', pd === 12 && ld === 13);
    const was = T.state();
    T.setKey(4, 'E', pd);
    T.selectTab('scales'); T.setScView('scale'); T.renderAllBoards();
    ok('scales: E Phrygian dominant is E F G♯ A B C D', /E – F – G♯ – A – B – C – D/.test(doc.getElementById('sc-info').textContent), doc.getElementById('sc-info').textContent);
    T.renderCofInfo && T.renderCofInfo();
    const ci = doc.getElementById('cof-info').textContent;
    ok('scales: ...written in A minor\'s signature, the notes of A harmonic minor', /A (harmonic minor|гарм\. мінор)/.test(ci), ci);
    T.setKey(0, 'C', ld); T.renderCofInfo && T.renderCofInfo();
    const ci2 = doc.getElementById('cof-info').textContent;
    ok('scales: C Lydian dominant shares its notes with G melodic minor', /G (melodic minor|мел\. мінор)/.test(ci2), ci2);
    T.setKey(was.keyRoot, was.keyLbl, was.scIdx);
  })();




  /* ---- Phase 4: the three recognition drills, now an Ear group under Practice ---- */
  (function earMode() {
    const doc = win.document;
    const nav = doc.getElementById('mainnav');
    const dests = [...nav.querySelectorAll('.navbtn')].map(b => b.dataset.panel);
    // Ear was a top-level mode once; it is a Practice pillar, and after A2 the nav
    // holds four destinations — three reference subjects and Practice — not five.
    ok('P4: ear folded into Practice — no ear destination in the nav',
       dests.length === 3 && dests.indexOf('ear') < 0, dests.join(','));
    ok('P4: the separate ear panel + home are gone',
       !doc.getElementById('panel-ear') && !doc.getElementById('ear-home')
       && !doc.getElementById('ear-progress') && !doc.querySelector('.ear-panel'));
    ok('P4: ear drill area now lives inside the practice panel',
       !!doc.querySelector('#panel-practice #ear-area'));
    ok('P4: reference shell: 2 subjects / 2 reference panels',
       dests.filter(d => d !== 'practice').length === 2 && doc.querySelectorAll('.main > .panel').length === 2);
    // two ear drill starters, now cards in the practice home
    ['start-interval', 'start-chordq'].forEach(id =>
      ok('P4: ear drill starter present in practice home: ' + id,
         !!doc.querySelector('#practice-home #' + id)));

    // the ear drills ride the Practice mode: body classes + button state + persistence
    T.setMode('practice');
    ok('P4: body marks practice mode only',
       doc.body.classList.contains('mode-practice')
       && !doc.body.classList.contains('mode-ear') && !doc.body.classList.contains('mode-activity')
       && !doc.body.classList.contains('mode-reference'));
    const eBtn = nav.querySelector('.navbtn[data-panel="practice"]');
    ok('P4: the Practice destination reads as current',
       eBtn.classList.contains('active') && eBtn.getAttribute('aria-selected') === 'true');
    ok('P4: state() / persistence carry mode practice',
       T.state().currentMode === 'practice' &&
       JSON.parse(win.localStorage.getItem('guitarStudio.v1') || '{}').mode === 'practice');

    // ---- interval drill: ids namespaced interval:*, fixed 12-choice grid ----
    T.resetLearner();
    T.startEar('interval');
    let e = T.getEar();
    ok('P4: interval drill starts active', !!e && !e.finished && e.type === 'interval');
    ok('P4: interval session length = 8 (a narrow pool is dealt again)', e.total === 8);
    ok('P4: interval prompt has an interval + base midi',
       e.cur && typeof e.cur.iv === 'object' && Number.isInteger(e.cur.base));
    ok('P4: interval id is namespaced interval:*', /^interval:/.test(e.cur.key));
    ok('step 9: a new player starts narrow: three intervals (M3, P5, P8)', T.earChoices().map(c => c.html).join() === 'M3,P5,P8');

    // a wrong guess records a miss and never the prompt's item as correct
    const wrongKey = T.INTERVALS.map(iv => 'interval:' + iv.name).find(k => k !== e.cur.key);
    T.earAnswer(wrongKey);
    e = T.getEar();
    ok('P4: wrong guess counts a miss + marks answered', e.totalWrong === 1 && e.answered === true);
    ok('P4: a second guess on the same prompt is ignored', (T.earAnswer(e.cur.key), T.getEar().correctPrompts === 0));
    T.earNext();
    ok('P4: Next advances to a fresh prompt', T.getEar().answered === false && T.getEar().done === 1);

    // drive the rest correctly
    let guard = 0;
    while (!T.getEar().finished && guard++ < 50) {
      const cur = T.getEar().cur; T.earAnswer(cur.key); T.earNext();
    }
    const fin = T.getEar();
    ok('P4: interval drill finishes after all prompts', fin.finished && fin.done === fin.total);
    ok('P4: exactly one prompt was non-clean (the wrong guess)', fin.correctPrompts === fin.total - 1);
    ok('P4: every prompt is an attempt in the learner, on the narrow pool',
       T.learnerStats().seen === fin.total && T.learnerStats().items <= 3);
    const sess = T.getLearner().sessions;
    ok('P4: an ear session was recorded with ear-interval label',
       sess.length === 1 && sess[0].drill === 'ear-interval');
    ok('P4: session score = correct-prompt accuracy %',
       sess[0].score === Math.round((fin.correctPrompts / fin.total) * 100));

    // ---- chord-quality drill: chordq:* ids, 8-choice grid ----
    T.resetLearner();
    T.startEar('chordq');
    const ec = T.getEar();
    ok('P4: chordq drill starts, 8 prompts', ec.type === 'chordq' && ec.total === 8);
    ok('P4: chordq id is namespaced chordq:*', /^chordq:/.test(ec.cur.key));
    ok('step 9: ...and major vs minor', T.earChoices().map(c => c.html).join() === 'maj,m');
    ok('P4: chordq prompt carries a quality index + root', Number.isInteger(ec.cur.qi) && Number.isInteger(ec.cur.root));

    // the rhythm-ear drill was cut in step 1: no starter, no card
    T.exitEar();
    ok('step 1: rhythm ear no longer starts', (T.startEar('rhythm'), T.getEar() === null));

    T.exitEar();
    ok('P4: exit clears the active ear drill', T.getEar() === null);
    T.setMode('reference');
    T.resetLearner();
  })();

  /* ---- step 3: quick UI fixes ---- */
  (function quickUiFixes() {
    const doc = win.document;
    T.setMode('reference'); T.setKey(9, 'A'); T.setGMode('names');

    /* step 11: no heading above the neck — the lens names the view; its description
       folds under the neck behind the lens's ? and follows the view */
    const L = T.I18N[T.state().lang], desc = () => doc.getElementById('view-desc').textContent;
    T.selectTab('harmony'); T.setHView('arp');
    ok('step 11: no view heading above the neck', !doc.getElementById('view-head') && !doc.getElementById('harmony-h') && !doc.getElementById('scales-h'));
    ok('step 11: the ? sits in the lens row', !!doc.querySelector('#board-lens .ph-help'));
    ok('step 11: the description follows the view (Arpeggio)', desc() === L.arp_p);
    T.setHView('chords');
    T.selectTab('scales'); T.setScView('notes');
    ok('step 11: ...and the sub-view (Notes)', desc() === L.nt_p);
    T.setScView('scale');

    /* chord-shape cards: selectable, and the selected one rings its notes on the neck */
    T.selectTab('harmony'); T.setHView('chords'); T.setChTriads(false); T.setChQual(1);
    T.renderAllBoards();
    const cards = () => [...doc.querySelectorAll('#ch-diagram .chordbox')];
    ok('step 3: only the selected card says it plays',
       cards().filter(c => c.querySelector('.cb-plays')).map(c => c.dataset.v).join() === '0');
    const ringCount = v => v.frets.filter(f => f != null).length;
    const list = T.currentChordVoicing().list;
    ok('step 3: the selected shape is ringed on the neck, one ring per played string',
       doc.querySelectorAll('#board .dot.in-shape').length === ringCount(list[0]));
    cards()[1].click();
    ok('step 3: a card click selects that voicing', T.state().chVoicing === 1);
    ok('step 3: ...moves the "plays" label to it', !!cards()[1].querySelector('.cb-plays') && !cards()[0].querySelector('.cb-plays'));
    const rings = [...doc.querySelectorAll('#board .dot.in-shape')].map(d => +d.dataset.midi).sort((a, b) => a - b);
    ok('step 3: ...and the rings to its notes', rings.join() === T.voicingMidi(list[1]).sort((a, b) => a - b).join(), rings.join());
    ok('step 3: ...keeping keyboard focus on the chosen card', doc.activeElement === cards()[1]);
    T.setTuningIdx(1);   // Drop D: the standard-tuning cards no longer match the neck
    T.renderAllBoards();
    ok('step 3: on another tuning nothing is ringed', !doc.querySelector('#board .dot.in-shape'));
    T.setTuningIdx(0); T.setChVoicing(0); T.renderAllBoards();
    ok('step 3: revealFrets is a no-op without layout', (T.revealFrets(doc.getElementById('board'), [5, 9]), true));

    /* a zoomed range that can't hold the picked box gives way to the whole neck */
    const fretCells = id => doc.querySelectorAll('#' + id + ' .srow:first-child .cell').length;
    T.setFret(1); T.selectTab('scales'); T.setScView('scale');
    doc.querySelectorAll('#sc-pos .btn')[0].click();
    ok('step 3: the 1–5 zoom paints 5 frets for the whole-neck view', fretCells('board') === 5);
    doc.querySelectorAll('#sc-pos .btn')[4].click();   // A minor pos 4: frets 12–16
    ok('step 3: a box outside the zoom paints the whole neck', fretCells('board') === T.FRET_RANGES[0].hi);
    ok('step 3: ...without touching the saved range', T.state().fretRangeIdx === 1 && T.FRET_HI() === 5);
    doc.querySelectorAll('#sc-pos .btn')[1].click();   // pos 1: frets 5–9, still outside 1–5
    doc.querySelectorAll('#sc-pos .btn')[0].click();
    ok('step 3: back to the whole-neck view, the zoom returns', fretCells('board') === 5);
    T.setMode('practice'); T.startTrack('timing');
    doc.querySelectorAll('#sd-pos .btn')[3].click();
    ok('step 3: the timing drill’s box gets the whole neck too', fretCells('sd-board') === T.FRET_RANGES[0].hi
       && doc.querySelectorAll('#sd-board .sd-dot.pal').length > 0);
    T.exitAllDrills(); T.setMode('reference');
    T.setFret(0); T.selectTab('harmony'); T.renderAllBoards();

    /* drill summaries lead back to the view that teaches the misses */
    T.resetLearner();
    T.setMode('practice'); T.startTrack('fretfind'); T.ffStart();
    const missed = T.getFx().cur.pc;
    T.ffSkip();
    let guard = 0;
    while (T.getFx().running && guard++ < 50) { const c = T.getFx().cur; if (!c) { T.ffNext(); continue; } if (c.pc === missed) T.ffSkip(); else { T.ffTap(c.si, c.frets[0]); T.ffNext(); } }
    let rv = [...doc.querySelectorAll('#ff-summary [data-rv]')];
    const nm = T.noteTxt(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][missed]);
    ok('step 3: the find-the-note summary offers the missed note', rv.length >= 1 && rv.every(b => b.textContent.startsWith(nm)), rv.map(b => b.textContent).join());
    rv[0].click();
    ok('step 3: ...which opens Scales ▸ Notes with that note lit',
       T.state().currentMode === 'reference' && T.state().currentTab === 'scales' && T.state().scView === 'notes'
       && T.state().ntRoot === ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][missed] && T.getFx() === null);
    ok('step 3: ...and leaves the key alone', T.state().keyRoot === 9);
    T.setScView('scale');

    T.setMode('practice'); T.startTrack('fretfind'); T.ffStart();
    guard = 0;
    while (T.getFx().running && guard++ < 50) { const c = T.getFx().cur; if (!c) { T.ffNext(); continue; } T.ffTap(c.si, c.frets[0]); T.ffNext(); }
    ok('step 3: a clean round has no review row', !doc.querySelector('#ff-summary .drill-review'));
    T.exitAllDrills();

    T.startEar('interval');
    guard = 0;
    while (!T.getEar().finished && guard++ < 50) {
      const cur = T.getEar().cur;
      T.earAnswer(T.getEar().done === 0 ? T.INTERVALS.map(iv => 'interval:' + iv.name).find(k => k !== cur.key) : cur.key); T.earNext();
    }
    rv = [...doc.querySelectorAll('#ear-summary [data-rv]')];
    ok('step 3: a missed interval offers Chord tones', rv.length === 1);
    rv[0].click();
    ok('step 3: ...opened with the Intervals display',
       T.state().currentTab === 'harmony' && T.state().hView === 'chords' && T.state().gMode === 'deg');
    T.setGMode('names');

    T.setMode('practice'); T.startEar('chordq');
    let missQ = null; guard = 0;
    while (!T.getEar().finished && guard++ < 50) {
      const cur = T.getEar().cur;
      if (T.getEar().done === 0) { missQ = cur.qi; T.earAnswer(T.earChoices().map(c => c.key).find(k => k !== cur.key)); }
      else T.earAnswer(cur.key);
      T.earNext();
    }
    rv = [...doc.querySelectorAll('#ear-summary [data-rv]')];
    ok('step 3: a missed chord quality offers that chord', rv.length === 1);
    rv[0].click();
    ok('step 3: ...opened in Chord tones on that quality, in the player’s key',
       T.state().currentTab === 'harmony' && T.state().chQual === missQ && T.state().keyRoot === 9 && T.state().chRoot === 9);
    T.setChQual(1); T.renderAllBoards();
    T.resetLearner();
  })();

  /* ---- Phase 5a: chord-change fluency (one-minute changes) coach drill ---- */
  (function changesDrill() {
    const doc = win.document;
    // home gains the Rhythm group + the new card; the drill area exists
    ok('5a: rhythm drill card present (start-changes)', !!doc.getElementById('start-changes'));
    ok('5a: chord-change area present (cm-area)', !!doc.getElementById('cm-area'));
    ok('step 11: the practice home is one list of eight cards, no section labels or intro',
       doc.querySelectorAll('#practice-home .practice-list').length === 1 && doc.querySelectorAll('#practice-home .practice-list .drill-card').length === 8
       && !doc.querySelector('#practice-home .ps-label, #practice-home .practice-soon'));
    // the drill uses chord-diagram SVGs, not a fretboard, so the board count is unchanged
    // (3 total: reference #board + the note-naming and timing drill boards)
    ok('5a: no extra fretboard added', doc.querySelectorAll('.fretboard').length === 5);

    // presets + durations are sane
    ok('5a: at least 6 chord pairs', T.CM_PAIRS.length >= 6);
    ok('5a: 60s is a duration option', T.CM_DURS.indexOf(60) >= 0);

    // setup → run lifecycle
    T.resetLearner();
    T.setMode('practice');
    T.startChanges();
    ok('5a: startChanges opens setup phase', T.getCm() && T.getCm().phase === 'setup');
    T.setCmPair(3); T.setCmDur(0);          // pair index 3, 30 s
    T.cmBegin();
    let cm = T.getCm();
    ok('5a: cmBegin enters the running phase', cm.phase === 'run' && cm.pairIdx === 3 && cm.dur === 30);
    ok('5a: count starts at zero', cm.count === 0);

    // tally counts taps; undo floors at zero
    T.cmTap(); T.cmTap(); T.cmTap();
    ok('5a: each tap counts a change', T.getCm().count === 3);
    T.cmUntap();
    ok('5a: undo removes one change', T.getCm().count === 2);
    T.cmUntap(); T.cmUntap(); T.cmUntap();   // over-undo
    ok('5a: undo floors at zero', T.getCm().count === 0);

    // a 30s run with 5 changes = 10 changes/minute; finish records a session + sets a best
    for (let i = 0; i < 5; i++) T.cmTap();
    T.finishChanges();
    cm = T.getCm();
    ok('5a: finish computes changes-per-minute (5 in 30s = 10)', cm.cpm === 10);
    ok('5a: finish marks a new personal best', cm.newBest === true && cm.best === 10);
    const sessId = T.cmPairId(3);
    const sess = T.getLearner().sessions;
    ok('5a: a session is recorded under the pair id', sess.length === 1 && sess[0].drill === sessId);
    ok('5a: session score is the changes-per-minute', sess[0].score === 10);
    ok('5a: cmPairBest reads the best from sessions', T.cmPairBest(3) === 10);

    // a weaker run does not beat the best
    T.cmBegin();
    T.cmTap();                 // 1 change in 30s = 2 cpm
    T.finishChanges();
    cm = T.getCm();
    ok('5a: a weaker run is not a new best', cm.newBest === false && cm.cpm === 2);
    ok('5a: best stays at the prior record', T.cmPairBest(3) === 10);

    // changes drill writes sessions, not per-item SRS (accuracy stays about recognition)
    ok('5a: changes drill mints no learner items', T.learnerStats().items === 0);

    // exit clears the drill; leaving Practice mode also exits it
    T.exitChanges();
    ok('5a: exit clears the active drill', T.getCm() === null);
    T.startChanges();
    T.setMode('reference');
    ok('5a: leaving Practice exits a running changes drill', T.getCm() === null);
    T.resetLearner();
  })();

  /* ---- PLAN step 9: rhythm guitar — strumming & feel and comp, one drill ----
     A pattern of down/up strums, or your own rhythm, over one chord or a progression (a
     preset in the key, or the one built in the ▶ drawer); the feel layer (swing, accent,
     palm mute, band) over all of it. It records rhythm:<over>:<pattern>, and its track
     reads the strum:* and comp:* history of the two drills it replaced. */
  (function rhythmGuitar() {
    const doc = win.document;
    ok('step 9: one rhythm card instead of two', !!doc.getElementById('start-rhythm-guitar')
       && !doc.getElementById('start-strum') && !doc.getElementById('start-comp') && !doc.getElementById('start-rhythm'));
    ok('step 9: the comp drill and its area are gone', !doc.getElementById('tg-area') && !T.DRILLS.some(d => d.id === 'overchanges' || d.id === 'strum' || d.id === 'rhythm'));
    ok('step 9: the rhythm area carries the grid, the NOW/NEXT stage and the beats',
       ['sp-area', 'sp-grid', 'sp-stage', 'sp-now', 'sp-next', 'sp-beats', 'sp-over', 'sp-progs'].every(id => !!doc.getElementById(id)));
    ok('step 9: the feel controls are still there', ['sp-swings', 'sp-accent', 'sp-mute', 'sp-bass', 'sp-drums'].every(id => !!doc.getElementById(id)));
    // patterns are well-formed: 8 eighth-note slots, only D/U/'' and inline en+uk names
    ok('5b: at least 4 strum patterns', T.STRUM_PATTERNS.length >= 4);
    ok('5b: every pattern is one 4/4 bar of 8 slots',
       T.STRUM_PATTERNS.every(p => p.seg.length === 8 && p.seg.every(s => s === 'D' || s === 'U' || s === '')));
    ok('5b: every pattern carries en + uk names', T.STRUM_PATTERNS.every(p => p.en && p.uk));
    ok('5d: three swing feels, straight first', T.SP_SWINGS.length === 3 && T.SP_SWINGS[0].amt === 0 && T.SP_SWINGS[2].amt > 0
       && T.SP_SWINGS.every(s => s.en && s.uk));
    // the track carries the old history on
    const tr = T.trackById('rhythm-guitar');
    ok('step 9: one rhythm track, reading the strum and comp history', !!tr && tr.sess === 'rhythm'
       && tr.reads.join() === 'strum,comp' && !T.trackById('strum') && !T.trackById('comp'));
    ok('step 9: an old strum or comp session belongs to it', T.trackBySess('strum').id === tr.id && T.trackBySess('comp').id === tr.id);

    // a preset is laid on the key, spelled in it
    T.setKey(0, 'C');
    const bars = T.presetBars(T.SEQ_PRESETS[1]);
    ok('5c: I–V–vi–IV is four bars in the key (C G Am F)', bars.map(b => b.lbl).join(' ') === 'C G A F'
       && bars.map(b => b.qi).join() === '0,0,1,0', JSON.stringify(bars));

    T.resetLearner();
    T.initAudio();
    T.setCtxNow(0);
    T.setMode('practice');
    T.startRhythm();
    ok('step 9: it opens over the chord, not yet playing', !!T.getSp() && T.getSp().playing === false && T.getSp().over === 'chord');
    ok('step 9: ...so the strip offers the chord, not the key', !doc.getElementById('chip-chord').hidden && doc.getElementById('chip-key').hidden);
    // a pattern over one chord, with the whole feel layer on
    T.setSpPattern(2); T.setSpSwing(2); T.setSpAccent(true); T.setSpMute(true); T.setSpBand(true);
    T.spPlay();
    ok('5b: play starts the loop on the chosen pattern', T.getSp().playing === true && T.getSp().patIdx === 2);
    for (let s = 0; s <= 10; s += 0.05) { T.setCtxNow(s); T.schedAdvance(); }
    ok('5b: the playhead stays in the bar', T.getSp().slot >= 0 && T.getSp().slot < 8);
    ok('5b: at least one bar elapses with the feel layer on', T.getSp().barsPlayed >= 1);
    T.spStop();
    let ss = T.getLearner().sessions;
    ok('step 9: a run records rhythm:<over>:<pattern>', ss.length === 1 && ss[0].drill === 'rhythm:chord:common' && ss[0].score >= 1, ss.map(s => s.drill).join());
    T.setSpSwing(0); T.setSpAccent(false); T.setSpMute(false); T.setSpBand(false);

    // the progression, with your own rhythm
    T.setSpOver('prog'); T.setSpProg(2); T.setSpPattern(-1);
    ok('step 9: over a preset progression the strip offers the key, not the chord',
       !doc.getElementById('chip-key').hidden && doc.getElementById('chip-chord').hidden);
    ok('step 9: ...the stage shows NOW and NEXT, and free shows beats, not a pattern grid',
       !doc.getElementById('sp-stage').hidden && doc.getElementById('sp-grid').hidden && !doc.getElementById('sp-beats').hidden
       && /^C/.test(doc.getElementById('sp-now').textContent));
    T.setCtxNow(0);
    T.spPlay();
    ok('step 9: I–IV–V is three bars', T.getSp().bars.length === 3);
    for (let s = 0; s <= 10; s += 0.05) { T.setCtxNow(s); T.schedAdvance(); }
    ok('step 9: the bar moves through the progression', T.getSp().barsPlayed >= 3 && T.getSp().bar >= 0 && T.getSp().bar < 3);
    T.spStop();
    ss = T.getLearner().sessions;
    ok('step 9: ...and records under its name', ss[ss.length - 1].drill === 'rhythm:I–IV–V:free', ss[ss.length - 1].drill);
    // the drawer's own progression, once there is one
    const seq0 = JSON.parse(JSON.stringify(T.getSeq()));
    T.setSeq([{ pc: 2, lbl: 'D', qi: 1, bars: 2 }, { pc: 7, lbl: 'G', qi: 6, bars: 1 }]);
    T.setSpProg(-1);
    ok('step 9: "yours" is the ▶ drawer\'s progression, bar for bar', T.spBars().map(b => b.lbl).join() === 'D,D,G'
       && !!doc.querySelector('#sp-progs [data-i="-1"].active'));
    T.setSeq([]);
    T.setSpProg(-1);
    ok('step 9: ...and with none built it is not offered', !doc.querySelector('#sp-progs [data-i="-1"]') && T.spBars().length === 4);
    T.setSeq(seq0);
    // a key change re-lays a preset progression
    T.setSpProg(1);
    T.setKey(7, 'G');
    ok('step 9: a new key re-lays the progression (G D Em C)', T.getSp().bars.map(b => b.lbl).join(' ') === 'G D E C');
    T.setKey(0, 'C');
    T.setSpOver('chord'); T.setSpPattern(0);

    // the history it carries on
    T.resetLearner();
    T.recordSession('strum:common', 8, 1700000000000);
    T.recordSession('comp:ii–V–I', 12, 1700000001000);
    T.recordSession('rhythm:chord:folk', 10, 1700000002000);
    ok('step 9: the track\'s trend reads all three namespaces', T.learnerTrend('rhythm', 1700000003000).n === 3);
    T.renderPractice();
    ok('step 9: ...so the progress card has one rhythm row', [...doc.querySelectorAll('#practice-progress .pp-row')].map(r => r.dataset.track).join() === 'rhythm-guitar');

    // leaving Practice stops + clears a running drill
    T.spPlay();
    T.setMode('reference');
    ok('5b: leaving Practice exits a running rhythm drill', T.getSp() === null);
    T.setCtxNow(0);
    T.resetLearner();
  })();

  /* ---- PLAN step 9: timing by its error, your own pair, ear that widens, a home that
     says how you are doing ---- */
  (function practiceStep9() {
    const doc = win.document, DAY = 86400000, T0 = Date.now() - 3 * DAY;

    /* --- timing: with the mic the score and trend are the timing error; without, a run
       is recorded unscored and still keeps the track from falling due --- */
    T.resetLearner();
    T.recordSession('timing:eighth', 9, T0);                         // a coach run: bars, no error
    let tn = T.learnerTrend('timing');
    ok('step 9: a coach timing run is recorded but unscored', tn.n === 1 && tn.last === null && tn.unit === 'ms');
    ok('step 9: ...and keeps the track from falling due', !T.learnerReview().due.some(d => d.track === 'timing'));
    [40, 34, 30, 24].forEach((e, i) => T.recordSession('timing:eighth', 9, T0 + (i + 1) * 1000, { err: e }));
    tn = T.learnerTrend('timing');
    ok('step 9: scored runs are read on their timing error, lower is better',
       tn.last === 24 && tn.best === 24 && tn.dir === 'up' && tn.better === 'low', JSON.stringify(tn));
    T.setMode('practice');
    T.startTiming(); T.sdScore.setOn(true); T.setCalKnown(true);
    T.getSd().bars = 2; T.getSd().playing = true;
    T.sdScore._set([1, 2, 3], [1.01, 2.01, 3.01]);
    T.sdToggle();
    ok('step 9: a scored run is said aloud as its timing error', /±\d+ ms$/.test(doc.getElementById('drill-live').textContent), doc.getElementById('drill-live').textContent);
    T.sdScore.setOn(false); T.exitTiming();

    /* --- the practice home: last result, trend and a due dot on each card --- */
    T.renderPractice();
    const card = id => doc.querySelector('#practice-home .drill-card[data-track="' + id + '"]');
    ok('step 9: a card shows its last result and the direction of travel',
       /^±\d+ ms/.test(card('timing').querySelector('.dc-last').textContent) && !!card('timing').querySelector('.dc-last .pp-dir.up'));
    ok('step 9: an untouched drill shows no result, and no dot for merely being new',
       card('changes').querySelector('.dc-last').textContent === '' && !card('changes').querySelector('.dc-due'));
    T.recordAttempt('interval:M3', false, Date.now() - 120000);   // overdue
    T.recordSession('changes:C-G', 30, Date.now() - 9 * DAY);     // gone cold
    T.renderPractice();
    ok('step 9: a due dot on a drill with overdue items, and on one gone cold',
       !!card('interval').querySelector('.dc-due') && !!card('changes').querySelector('.dc-due') && !card('timing').querySelector('.dc-due'));

    /* --- one-minute changes: any two chords, barre chords included --- */
    T.startChanges();
    T.setCmPair(-1); T.setCmCustom([[6, 1], [11, 0]]);   // F♯m – B
    T.cmBegin();
    ok('step 9: your own pair runs, shapes and all', T.getCm().phase === 'run'
       && /F♯m/.test(doc.getElementById('cm-chord-a').textContent) && !!doc.querySelector('#cm-chord-b svg'));
    ok('step 9: ...under its own session id', T.cmPairId(-1) === 'changes:F#m-B');
    T.finishChanges(); T.exitChanges();
    T.startChanges();
    T.setCmPair(-1);
    doc.querySelector('#cm-pairs [data-i="-1"]').click();
    ok('step 9: the pair picker offers it, with a root and quality per chord',
       !doc.getElementById('cm-custom').hidden && doc.querySelectorAll('#cm-custom select').length === 4);
    const sel = doc.querySelector('#cm-custom select[data-k="0"][data-part="pc"]');
    sel.value = '5'; sel.dispatchEvent(new win.Event('change', { bubbles: true }));
    ok('step 9: ...and it is remembered', T.getCmCustom()[0][0] === 5
       && JSON.stringify(JSON.parse(win.localStorage.getItem('guitarStudio.v1')).cmCustom) === JSON.stringify(T.getCmCustom()));
    T.exitChanges(); T.setCmPair(0);

    /* --- ear: narrow first, wider as each level is mastered, more directions with it --- */
    T.resetLearner();
    ok('step 9: intervals start at level 1 of 4', T.earLevel('interval') === 0 && T.earPool('interval').length === 3);
    T.EAR_LEVELS.interval[0].forEach(k => { T.recordAttempt(k, true); T.recordAttempt(k, true); });
    ok('step 9: mastering a level widens the pool', T.earLevel('interval') === 1 && T.earPool('interval').length === 5);
    T.startEar('interval');
    const dirs = new Set(); for (let i = 0; i < 40; i++) { dirs.add(T.getEar().cfg.make('interval:P5').dir); }
    ok('step 9: descending joins ascending at level 2, harmonic not yet', dirs.has('up') && dirs.has('down') && !dirs.has('harm'), [...dirs].join());
    ok('step 9: the drill says the level', new RegExp('^' + T.I18N[T.state().lang].ear_level.replace('{n}', '2').replace('{m}', '4')).test(doc.getElementById('ear-count').textContent),
       doc.getElementById('ear-count').textContent);
    T.exitEar();
    T.EAR_LEVELS.chordq.forEach(l => l.forEach(k => { T.recordAttempt(k, true); T.recordAttempt(k, true); }));
    ok('step 9: chord quality widens to all eight', T.earPool('chordq').length === 8);
    T.setMode('reference');
    T.resetLearner();
    T.setCalKnown(true);
  })();

  /* ---- PLAN step 1: three drills cut, their history kept ----
     Rhythm ear, Chord-tone targeting and Call & response are gone: no card, no area, no
     track. Their history stays in the store, untouched, and nothing that reads the
     registry (review, the progress card, the session planner) trips over it. Checked
     against a captured save that holds all three. */
  (function cutDrills() {
    const doc = win.document;
    ['start-target', 'start-callresp', 'start-rhythm', 'cr-area', 'cr-board', 'tg-board']
      .forEach(id => ok('step 1: removed from the markup: #' + id, !doc.getElementById(id)));
    /* v2.21.0 raised the cap to 8 on purpose: the fretboard and improvisation are the
       app's foundation, and three of the eight cards are theirs */
    ok('step 1: Practice has 8 cards or fewer (8 since v2.21.0: improvise, echo, find the note)',
       doc.querySelectorAll('#practice-home .drill-card').length <= 8);
    ok('step 1: no Lead group left behind', !doc.querySelector('[data-i18n="practice_grp_lead"]'));

    const NOW = 1760000000000, DAY = 86400000;
    // the live state, with the cut drills' history put in — so loading it changes nothing
    // else under the assertions that follow, and restoring it afterwards is exact
    const before = JSON.parse(JSON.stringify(T.snapshotState()));
    const oldSave = Object.assign(JSON.parse(JSON.stringify(before)), {
      drillSeen: { rhythm: 1, target: 1, callresp: 1, timing: 1 },
      learner: {
        v: 2,
        items: {
          'rhythm:r3':  { seen: 4, correct: 2, streak: 0, ease: 2.1, due: NOW - DAY },
          'interval:P5': { seen: 3, correct: 3, streak: 3, ease: 2.8, due: NOW + 9 * DAY }
        },
        sessions: [
          { t: NOW - 3 * DAY, drill: 'ear-rhythm', score: 50 },
          { t: NOW - 2 * DAY, drill: 'target:I–V–vi–IV', score: 72 },
          { t: NOW - DAY,     drill: 'callresp:A', score: 80 },
          { t: NOW - DAY + 1, drill: 'timing:8ths', score: 12 }
        ],
        best: { 'target:I–V–vi–IV': { score: 72, t: NOW - 2 * DAY }, 'callresp:A': { score: 80, t: NOW - DAY } }
      }
    });
    // an old build kept progress inside the settings: no progress key of its own yet
    win.localStorage.removeItem('guitarStudio.progress.v1');
    win.localStorage.setItem('guitarStudio.v1', JSON.stringify(oldSave));
    ok('step 1: the old save loads', T.loadState() === true);
    const L = T.getLearner();
    ok('step 1: recall items of the cut drills are kept', !!L.items['rhythm:r3'] && L.items['rhythm:r3'].seen === 4);
    ok('step 1: ...and their sessions', ['ear-rhythm', 'target:I–V–vi–IV', 'callresp:A']
         .every(id => L.sessions.some(x => x.drill === id)));
    ok('step 1: ...and their personal bests', L.best['target:I–V–vi–IV'].score === 72 && L.best['callresp:A'].score === 80);
    const rev = T.learnerReview(NOW);
    ok('step 1: an overdue item of a cut track is not offered for review',
       rev.total === 0 && !rev.due.some(d => /^(rhythm|target|callresp)$/.test(d.track)), JSON.stringify(rev.due));
    ok('step 1: Next up only offers registered tracks', !!T.trackById(T.nextUp(NOW).track));
    T.setMode('practice');
    const rows = [...doc.querySelectorAll('#practice-progress .pp-row')].map(r => r.dataset.track);
    ok('step 1: the progress card has rows only for registered tracks',
       rows.length === 1 && rows[0] === 'timing', rows.join(','));
    // a save → reload keeps every byte of the cut drills' history
    T.saveState();
    const again = JSON.parse(win.localStorage.getItem('guitarStudio.progress.v1'));
    ok('step 1: saving again keeps the history of the cut drills',
       !!again.items['rhythm:r3'] && again.sessions.length === 4 && !!again.best['callresp:A']);
    win.localStorage.setItem('guitarStudio.v1', JSON.stringify(before));
    T.loadState();
    T.setMode('reference');
    T.resetLearner();
    T.setDrillSeen({});
  })();

  /* ---- Phase 7a: subdivision & timing (Foundations coach) ---- */
  (function timing() {
    const doc = win.document;
    ok('7a: timing card + area + board present',
       !!doc.getElementById('start-timing') && !!doc.getElementById('sd-area') && !!doc.getElementById('sd-board'));
    ok('7a: a Timing card sits in the practice home',
       !!doc.querySelector('#practice-home .practice-list [data-i18n="drill_timing"]'));
    ok('7a: four subdivisions (quarter → sixteenth) with the right per-beat divisions',
       T.SUBDIVS.length === 4 && T.SUBDIVS.map(s => s.div).join(',') === '1,2,3,4');

    T.resetLearner();
    T.initAudio();
    T.setCtxNow(0);
    T.setMode('practice');
    T.setKey(0, 'C');       // C Aeolian by default context
    T.setSdPos(1);
    T.setSdSub(1);          // eighths
    T.startTiming();
    let s = T.getSd();
    ok('7a: start opens the drill (paused)', s && s.playing === false);

    // the walked path is the box scale ascended then descended (a smooth run, no leaps)
    const path = T.sdPath();
    ok('7a: the walk builds a note path from the scale box', path.length >= 4);
    let asc = true; for (let i = 1; i < path.length; i++) { if (path[i].midi < path[i-1].midi) { asc = false; break; } }
    ok('7a: the path is not strictly ascending (it turns around)', !asc);

    // play, then drive one full 4/4 bar of eighths (8 ticks) + the downbeat of the next
    T.sdToggle();
    s = T.getSd();
    ok('7a: play arms the clock and captures div = 2 for eighths', s.playing === true && s.div === 2);
    for (let c = 0; c <= 8; c++) T.sdTickNow(0.01 * c, c);
    s = T.getSd();
    ok('7a: a full bar of subdivisions counts one bar', s.bars === 1);

    // stopping after ≥1 bar records a coach session and mints no per-item SRS
    T.sdToggle();
    const ss = T.getLearner().sessions;
    ok('7a: a timing session is recorded (bars played)',
       ss.length >= 1 && /^timing:eighth$/.test(ss[ss.length - 1].drill));
    ok('7a: timing mints no per-item SRS', T.learnerStats().items === 0);

    T.setMode('reference');
    ok('7a: leaving Practice exits the timing drill', T.getSd() === null);
    T.setCtxNow(0);
    T.resetLearner();
  })();

  /* ---- Drill registry: the shell must never carry a hand-written drill list ----
     Every drill self-registers (13-drill-registry.js) and setMode/applyLang iterate
     DRILLS. These checks are the drift guard: before the registry, two inline lists
     in setMode had already gone stale (the 7a timing drill was missing from both),
     which painted the practice home ON TOP of the running drill. */
  (function drillRegistry() {
    const doc = win.document;
    const R = T.DRILLS;

    // no drill-count literal here on purpose: merging or adding a drill changes the
    // count legitimately, and the markup-vs-registry check below already pins it
    // exactly. This one guards the SHAPE of each registration.
    ok('registry: every drill is registered with an id + area + isActive + begin + end',
       Array.isArray(R) && R.length > 0 &&
       R.every(d => d.id && d.area && typeof d.isActive === 'function' &&
                    typeof d.begin === 'function' && typeof d.end === 'function'));

    // the `mode` field went away with the Ear mode — every drill lives under Practice
    ok('registry: no drill carries a mode field any more',
       R.every(d => d.mode === undefined));

    ok('registry: drill ids are unique',
       new Set(R.map(d => d.id)).size === R.length);

    ok('registry: every registered area element exists in the DOM',
       R.every(d => !!doc.getElementById(d.area)));

    // the real drift guard: an area in the markup that no drill claims means a
    // drill was added without registering it — exactly the 7a failure mode.
    const domAreas = [...doc.querySelectorAll('[id$="-area"]')].map(e => e.id).sort();
    const regAreas = R.map(d => d.area).sort();
    ok('registry: every *-area in the markup is claimed by a registered drill',
       domAreas.join(',') === regAreas.join(','),
       'markup: ' + domAreas.join(',') + '  |  registry: ' + regAreas.join(','));

    const vis = id => { const e = doc.getElementById(id); return !!e && !e.hidden; };

    // Re-entering the mode you are already in must not disturb a running drill.
    // Reproduces the fixed bug: modenav has no same-mode guard, so clicking the
    // active "Practice" button re-runs setMode('practice') with a drill open.
    T.setMode('practice');
    T.startTiming();
    ok('registry: starting a drill hides the practice home',
       vis('sd-area') && !vis('practice-home'));
    T.setMode('practice');
    ok('registry: re-entering Practice leaves the running drill alone (no home on top)',
       vis('sd-area') && !vis('practice-home'));
    ok('registry: re-entering Practice does not tear the drill down', T.getSd() !== null);

    // and the generic teardown still works for a drill the old list DID cover
    T.setMode('reference');
    ok('registry: leaving Practice exits the drill and restores the home',
       T.getSd() === null && !vis('sd-area') && vis('practice-home'));

    // the ear drills are ordinary practice drills now: same home, same teardown
    T.setMode('practice');
    T.startEar('interval');
    ok('registry: an ear drill hides the shared practice home',
       vis('ear-area') && !vis('practice-home'));
    T.setMode('reference');
    ok('registry: leaving Practice exits the ear drill and restores the home',
       T.getEar() === null && !vis('ear-area') && vis('practice-home'));

    // activeDrill() reports the running drill
    T.setMode('practice');
    T.startRhythm();
    const a = T.activeDrill();
    ok('registry: activeDrill() finds the running drill', !!a && a.id === 'rhythm-guitar');

    // refreshDrillsLang is what applyLang now calls — it must repaint, not throw
    let threw = false;
    try { T.refreshDrillsLang(); } catch (e) { threw = true; }
    ok('registry: refreshDrillsLang repaints an in-flight drill without throwing', !threw);

    T.setMode('reference');
    ok('registry: no drill is left running after the mode returns to reference',
       T.activeDrill() === null);
    T.resetLearner();
  })();

  /* ---- one shared drill key: the strip's key chip (step 8; it replaced six per-drill
     key rows, then the drill header's own picker) ---- */
  (function sharedDrillKey() {
    const doc = win.document;
    ok('drill ctx: the strip\'s key chip exists', !!doc.getElementById('chip-key'));
    // the whole point: no drill carries its own copy of the key row any more
    ok('drill ctx: no per-drill key pickers remain',
       ['sp-key', 'co-key', 'gf-key', 'tg-key', 'cr-key', 'sd-key', 'drill-ctx-key', 'drill-ctx-keylbl']
         .every(id => !doc.getElementById(id)));
    ok('drill ctx: its sheet holds the root buttons',
       doc.getElementById('g-roots').children.length >= 12 && !!doc.querySelector('#sheet-key #g-roots'));
    // Quit was a seventh identical per-drill button; the shell owns it now
    ok('drill ctx: one shared Quit button', !!doc.getElementById('drill-ctx-quit'));
    // with Ear folded in, the ear drill drops its own quit too — the strip serves all
    ok('drill ctx: no per-drill quit buttons remain at all',
       ['cm-quit', 'sp-quit', 'tg-quit', 'cr-quit', 'sd-quit', 'drill-quit', 'ear-quit']
         .every(id => !doc.getElementById(id)));
    // the shared Quit must end whichever drill is up
    T.setMode('practice');
    T.startTiming();
    doc.getElementById('drill-ctx-quit').click();
    ok('drill ctx: the shared Quit exits the running drill', T.activeDrill() === null);
    ok('drill ctx: quitting restores the practice home',
       doc.getElementById('practice-home').hidden === false);
    // ...including an ear drill, which used to carry its own
    T.setMode('practice');
    T.startEar('interval');
    doc.getElementById('drill-ctx-quit').click();
    ok('drill ctx: the shared Quit exits an ear drill too',
       T.getEar() === null && doc.getElementById('practice-home').hidden === false);

    /* The key chip is only shown to a drill that declares `key`. The ear / note-naming /
       one-minute-changes drills don't re-derive from the key, so parking a key picker in
       front of them would be a control that adjusts nothing — the same defect the
       timing-calibration slider was removed for. */
    const keyShown = () => !doc.getElementById('chip-key').hidden;
    T.startTiming();
    T.applyDrillCtx();
    ok('drill ctx: a key-dependent drill (timing) shows the key picker', keyShown());
    T.exitTiming();
    T.startEar('interval');
    T.applyDrillCtx();
    ok('drill ctx: a key-independent drill (ear) hides the key picker', !keyShown());
    /* B2: no dividers left in the strip. The key picker is twelve buttons and wraps at
       phone widths, so a divider between the groups reliably landed at the START of a
       line — where it is not a separator but a stray vertical rule, the same defect B2
       fixed under PROGRESSION. The group labels do the separating. */
    ok('drill ctx: no stray vertical rules in the header',
       doc.querySelectorAll('#drill-ctx .divider').length === 0);
    T.exitEar();
    ok('drill ctx: returning to the home hides the key picker', !keyShown());

    // drillKeyChanged() must reach the RUNNING drill's onKey — for the comp
    // drill that means its bars are re-resolved into the new key, which is the behaviour
    // the drill's own picker used to own.
    T.initAudio();
    T.setMode('practice');
    T.setKey(0, 'C');
    T.startRhythm();
    T.setSpOver('prog'); T.setSpProg(1);     // I–V–vi–IV
    ok('drill ctx: bars start in the context key (C)', T.getSp().bars[0].pc === 0);
    T.setKey(7, 'G');
    T.drillKeyChanged();
    ok('drill ctx: a key change re-resolves the running drill into the new key (G)',
       T.getSp().bars[0].pc === 7, String(T.getSp().bars[0].pc));

    // a drill with nothing key-dependent simply omits onKey — that must not throw
    T.setSpOver('chord');
    T.exitRhythm();
    T.startChanges();
    let threw = false;
    try { T.drillKeyChanged(); } catch (e) { threw = true; }
    ok('drill ctx: a drill without onKey is skipped, not crashed', !threw);

    T.setMode('reference');
    T.setKey(0, 'C');
    T.resetLearner();
  })();
};
