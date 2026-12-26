/* Euterpe smoke suite — the 3.1 exercise set: drill stages, Song chords by ear, Triads on
   strings, the Fretboard run, and the stages of Timing and Rhythm guitar.
   Run by ../smoke.js, against its one booted page. */
'use strict';
module.exports = function (ctx) {
  const { ok, win, T } = ctx;
  const doc = win.document;
  const OM = T.getOpenMidi();
  const mod = (n, m) => ((n % m) + m) % m;
  const vis = id => { const e = doc.getElementById(id); return !!e && !e.hidden && !e.closest('[hidden]'); };
  /* a scored run a player could have played: most slots hit, a human spread, calibrated */
  const humanRun = (n, hitEvery) => {
    const grid = [], heard = [];
    for (let i = 0; i < n; i++) {
      const t = 1 + i * 0.25; grid.push(t);
      if (i % hitEvery !== hitEvery - 1) heard.push(t + (((i * 7) % 5) - 2) * 0.008);
    }
    return { grid, heard };
  };

  /* ---- stages: two qualifying runs in a row move you on; never locked ---- */
  (function stages() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    T.setStageProg({});
    ok('stages: a drill starts on stage 1', T.stageAt('x', 5) === 0 && T.stageRec('x').top === 0);
    ok('stages: one qualifying run is not enough', T.stageRun('x', true, 3) === null && T.stageAt('x', 3) === 0 && T.stageRec('x').ok === 1);
    ok('stages: a miss in between starts the count again', T.stageRun('x', false, 3) === null && T.stageRec('x').ok === 0);
    T.stageRun('x', true, 3);
    ok('stages: two in a row open the next stage', T.stageRun('x', true, 3) === 'up' && T.stageAt('x', 3) === 1 && T.stageRec('x').top === 1);
    T.stagePick('x', 2);
    ok('stages: any stage can be picked, and picking starts its count afresh', T.stageAt('x', 3) === 2 && T.stageRec('x').ok === 0);
    T.stageRun('x', true, 3);
    ok('stages: passing the last stage says so and stays there', T.stageRun('x', true, 3) === 'top' && T.stageAt('x', 3) === 2 && T.stageRec('x').top === 3);
    ok('stages: a save from a build with more stages is clamped', (T.stagePick('y', 9), T.stageAt('y', 4) === 3));
    // what a scored run must be to count
    T.setCalKnown(true);
    ok('stages: a good mic run counts', T.stageScoredPass({ n: 30, meanAbsMs: 18, spreadMs: 14, biasMs: 2, hitRate: 0.9 }, 8));
    ok('stages: ...but not one that missed too many slots', !T.stageScoredPass({ n: 20, meanAbsMs: 18, spreadMs: 14, biasMs: 2, hitRate: 0.7 }, 8));
    ok('stages: ...or drifted far off the grid', !T.stageScoredPass({ n: 30, meanAbsMs: 60, spreadMs: 20, biasMs: 2, hitRate: 0.9 }, 8));
    ok('stages: ...or was too short', !T.stageScoredPass({ n: 30, meanAbsMs: 18, spreadMs: 14, biasMs: 2, hitRate: 0.9 }, 2));
    ok('stages: ...or was the app hearing itself', !T.stageScoredPass({ n: 32, meanAbsMs: 1, spreadMs: 1, biasMs: 0, hitRate: 1 }, 8));
    ok('stages: no mic run at all never counts', !T.stageScoredPass(null, 8));
    T.setCalKnown(false);
    ok('stages: ...nor an uncalibrated one', !T.stageScoredPass({ n: 30, meanAbsMs: 18, spreadMs: 14, biasMs: 2, hitRate: 0.9 }, 8));
    T.setCalKnown(true);
    // saved, and a tampered save is rebuilt key by key
    T.setStageProg({ timing: { at: 2, ok: 1, top: 2 } });
    T.saveState();
    ok('stages: saved with the settings', JSON.stringify(T.snapshotState().stageProg) === '{"timing":{"at":2,"ok":1,"top":2}}');
    const raw = JSON.parse(win.localStorage.getItem('guitarStudio.v1'));
    raw.stageProg = { timing: { at: 1, ok: 0, top: 1 }, bad: { at: 'x' }, worse: 5, ['k'.repeat(40)]: { at: 0, ok: 0, top: 0 } };
    win.localStorage.setItem('guitarStudio.v1', JSON.stringify(raw));
    T.loadState();
    ok('stages: a bad save keeps only its good rows', JSON.stringify(T.getStageProg()) === '{"timing":{"at":1,"ok":0,"top":1}}', JSON.stringify(T.getStageProg()));
    T.setStageProg(prog0); T.saveState();
  })();

  /* ---- Song chords by ear ---- */
  (function songChords() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    T.resetLearner(); T.setStageProg({});
    T.setMode('practice');
    T.setKey(0, 'C', 0);
    const deg = T.schDegrees();
    ok('song chords: the key\'s chords by degree (C: I ii iii IV V vi vii°)',
       deg.map(d => d.roman).join(' ') === 'I ii iii IV V vi vii°' && deg[4].lbl === 'G', deg.map(d => d.roman + ':' + d.lbl).join(' '));
    ok('song chords: sevenths are written as players write them',
       [0, 1, 4, 6].map(d => T.schRomanTxt(T.schChord(d, true))).join(' ') === 'Imaj7 ii7 V7 viiø7');
    ok('song chords: item ids are the numeral in ASCII', T.schItemId(3) === 'sch:IV' && T.schItemId(6) === 'sch:viio');
    T.setKey(9, 'A', 5);
    const md = T.schDegrees();
    ok('song chords: a minor key plays the major V, as songs do (A minor: E)', md[4].roman === 'V' && md[4].qi === 0 && md[4].lbl === 'E' && md[5].roman === '♭VI');
    ok('song chords: ...and its own stages (i iv V, then ♭VI ♭VII …)', T.SCH_STAGES.min[1].degs.includes(5) && T.SCH_STAGES.min[1].degs.includes(6));
    T.setKey(0, 'C', 0);
    ok('song chords: every progression starts on the tonic, and uses only its stage\'s chords',
       ['maj', 'min'].every(m => T.SCH_STAGES[m].every(st => st.progs.every(p => p[0] === 0 && p.every(d => st.degs.includes(d))))));

    T.startSongChords();
    let s = T.getSch();
    ok('song chords: the card opens a round on stage 1', vis('sch-area') && !!s && s.stage === 0 && s.total === T.SCH_LEN && !!s.cur);
    ok('song chords: the tonic is given, the next slot is open', s.cur.picks[0] === 0 && s.cur.slot === 1
       && doc.querySelector('#sch-slots .sch-slot.given') && doc.querySelector('#sch-slots .sch-slot.now'));
    ok('song chords: stage 1 offers I, IV and V', [...doc.querySelectorAll('#sch-choices .sch-choice')].map(b => b.querySelector('b').textContent).join() === 'I,IV,V');
    ok('song chords: the stage row shows the stage and what moves you on', doc.querySelectorAll('#sch-stages .btn').length === 5
       && doc.getElementById('sch-stage-desc').textContent.indexOf(T.I18N[T.state().lang].sch_st_maj_145) >= 0);
    // one wrong pick, the rest right
    const want = s.cur.prog[1];
    T.schPick(want === 3 ? 4 : 3);
    ok('song chords: a wrong chord is marked, and recorded as a miss', !!doc.querySelector('#sch-slots .sch-slot.wrong') && T.getLearner().items[T.schItemId(want)].streak === 0);
    while (!T.getSch().answered) T.schPick(T.getSch().cur.prog[T.getSch().cur.slot]);
    ok('song chords: when all are named, the answer and Next show', vis('sch-next') && /\S/.test(doc.getElementById('sch-feedback').textContent));
    let guard = 0;
    while (!T.getSch().finished && guard++ < 60) { if (T.getSch().answered) T.schNext(); else T.schPick(T.getSch().cur.prog[T.getSch().cur.slot]); }
    s = T.getSch();
    const sess = T.getLearner().sessions.filter(x => x.drill === 'songchords:maj-145');
    ok('song chords: a round records its score by stage', sess.length === 1 && sess[0].score < 100 && sess[0].score >= 90, JSON.stringify(sess));
    ok('song chords: the summary offers the missed chord', !!doc.querySelector('#sch-summary [data-rv]') && !doc.getElementById('sch-summary').hidden);
    ok('song chords: one good round is a step toward the next stage', T.stageRec('songchords-maj').ok === 1 && T.stageAt('songchords-maj', 5) === 0);
    T.schStart();
    guard = 0;
    while (!T.getSch().finished && guard++ < 60) { if (T.getSch().answered) T.schNext(); else T.schPick(T.getSch().cur.prog[T.getSch().cur.slot]); }
    ok('song chords: a second one in a row opens stage 2 (+ vi), and the summary says so',
       T.stageAt('songchords-maj', 5) === 1 && doc.getElementById('sch-summary').textContent.indexOf(T.I18N[T.state().lang].st_new) >= 0);
    T.schStart();
    ok('song chords: the next round plays the new stage', T.getSch().stage === 1 && doc.querySelectorAll('#sch-choices .sch-choice').length === 4);
    ok('song chords: a recorded round reads as the track', T.trackBySess(T.sessNs('songchords:maj-145')).id === 'songchords');
    T.quitDrill();
    T.setMode('reference');
    T.resetLearner(); T.setStageProg(prog0);
  })();

  /* ---- Triads on strings ---- */
  (function triads() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    T.resetLearner(); T.setStageProg({});
    const C = { pc: 0, lbl: 'C', tri: 0, set: 0 };
    ok('triads: C in root position on strings 1·2·3 is frets 5·5·3 (G B e)', T.tsShapeInv(Object.assign({ inv: 0 }, C), [5, 5, 3]) === 0);
    ok('triads: ...first inversion 9·8·8', T.tsShapeInv(Object.assign({ inv: 1 }, C), [9, 8, 8]) === 1);
    ok('triads: ...second inversion 0·1·0 (and 12·13·12)', T.tsShapeInv(Object.assign({ inv: 2 }, C), [0, 1, 0]) === 2 && T.tsShapeInv(Object.assign({ inv: 2 }, C), [12, 13, 12]) === 2);
    ok('triads: a shape wider than the hand is no shape', T.tsShapeInv(Object.assign({ inv: 0 }, C), [5, 5, 15]) === -1);
    ok('triads: wrong notes are no shape', T.tsShapeInv(Object.assign({ inv: 0 }, C), [5, 4, 3]) === -1);
    const sh = T.tsShapes(Object.assign({ inv: -1 }, C, { set: 2 }));
    ok('triads: every place of it on a set, all three inversions, each a real shape',
       sh.length >= 3 && new Set(sh.map(x => x.inv)).size === 3 && sh.every(x => T.tsShapeInv(Object.assign({}, C, { set: 2, inv: x.inv }), x.frets) === x.inv));
    ok('triads: a minor triad in order (Am, 1st inversion: C E A)', T.tsOrder({ pc: 9, tri: 1, inv: 1 }).join() === '0,4,9');
    ok('triads: stages: major on top → all sets → minor → diminished → a progression', T.TS_STAGES.map(s => s.id).join() === 'maj-top,maj-all,min,dim,prog');
    ok('triads: stage 1 asks only major triads on strings 1·2·3', T.tsBuildQueue(T.TS_STAGES[0]).every(p => p.tri === 0 && p.set === 0 && p.inv >= 0 && p.inv <= 2));

    T.setMode('practice');
    T.startTriads();
    ok('triads: the card opens on its setup, no round yet', vis('ts-area') && !T.getTs().running);
    T.tsStart();
    let c = T.getTs().cur;
    ok('triads: a round names a triad, an inversion and a string set', !!c && /\S/.test(doc.getElementById('ts-prompt').textContent)
       && doc.querySelectorAll('#ts-board .dot.quiz.ts-on').length > 0 && doc.querySelectorAll('#ts-board .dot.quiz.ts-off').length > 0);
    const strs = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]][c.set];
    T.tsTap(5 === strs[0] ? 0 : 5, 3);
    ok('triads: a tap off the set is no answer', !T.getTs().answered);
    const good = T.tsShapes(c)[0];
    T.tsTap(strs[0], good.frets[0]); T.tsTap(strs[1], good.frets[1]);
    ok('triads: two strings tapped is not an answer yet', !T.getTs().answered && doc.querySelectorAll('#ts-board .ts-pick').length === 2);
    T.tsTap(strs[2], good.frets[2]);
    ok('triads: the third string answers, and the right shape is right', T.getTs().answered && T.getTs().lastOk === true && T.getTs().right === 1);
    T.tsNext(); c = T.getTs().cur;
    const s2 = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]][c.set], g2 = T.tsShapes(c)[0];
    T.tsTap(s2[0], g2.frets[0]); T.tsTap(s2[1], g2.frets[1]); T.tsTap(s2[2], g2.frets[2] + 1);
    ok('triads: a wrong shape is wrong, and the right one is shown on the neck', T.getTs().lastOk === false && doc.querySelectorAll('#ts-board .dg-reveal').length === 3);
    // the mic: three notes low to high, the pitches of a shape on the named strings
    const SETS = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]];
    const pitchesOf = (p, frets) => SETS[p.set].map((si, i) => OM[si] + frets[i]);
    const L = T.I18N[T.state().lang];
    T.tsNext(); c = T.getTs().cur;
    const right = pitchesOf(c, T.tsShapes(c)[0].frets);
    ok('3.0.3 triads: heard pitches become the frets of the named strings', T.tsMicFrets(c, right).join() === T.tsShapes(c)[0].frets.join());
    T.tsHeard(right[0]); T.tsHeard(right[1]);
    ok('triads: the mic waits for three notes', !T.getTs().answered);
    ok('3.0.3 triads: ...and names the notes it has heard so far', doc.getElementById('ts-feedback').textContent.indexOf('2/3') >= 0
       && doc.getElementById('ts-feedback').textContent.indexOf(T.noteTxt(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][mod(right[1], 12)])) >= 0,
       doc.getElementById('ts-feedback').textContent);
    T.tsHeard(right[2]);
    ok('triads: three notes in the asked order answer it', T.getTs().answered && T.getTs().lastOk === true);
    ok('3.0.3 triads: the answer says what the mic heard', doc.getElementById('ts-feedback').textContent.indexOf(L.ear_heard.replace('{x}', '')) > 0);
    T.tsNext(); c = T.getTs().cur;
    const other = Object.assign({}, c, { inv: (c.inv + 1) % 3 }), wrongInv = pitchesOf(c, T.tsShapes(other)[0].frets);
    wrongInv.forEach(m => T.tsHeard(m));
    ok('triads: ...and the wrong inversion is wrong', T.getTs().answered && T.getTs().lastOk === false);
    // what the mic now checks as a tap does: the notes must lie on the named strings, in one hand
    T.tsNext(); c = T.getTs().cur;
    const shLow = T.tsShapes(c).find(x => x.frets[0] < 12);
    if (shLow) {
      const low = pitchesOf(c, shLow.frets);
      [low[0] - 12, low[1], low[2]].forEach(m => T.tsHeard(m));
      ok('3.0.3 triads: the right notes an octave below the named strings are wrong, and it says why',
         T.getTs().lastOk === false && doc.getElementById('ts-feedback').textContent.indexOf(L.ts_wrong_strings.split('{s}')[0]) === 0,
         doc.getElementById('ts-feedback').textContent);
    } else { T.tsSkip(); ok('3.0.3 triads: (no shape low enough on this neck)', true); }
    T.tsNext(); c = T.getTs().cur;
    const shTop = T.tsShapes(c).find(x => x.frets[2] + 12 <= T.getCapo() + 15) || T.tsShapes(c)[0], wide = pitchesOf(c, shTop.frets);
    if (shTop.frets[2] + 12 <= T.getCapo() + 15) {
      [wide[0], wide[1], wide[2] + 12].forEach(m => T.tsHeard(m));
      ok('3.0.3 triads: a top note an octave up spreads the shape past one hand, so it is wrong', T.getTs().lastOk === false);
    } else ok('3.0.3 triads: (no room for the octave-up shape)', true);
    let guard = 0;
    while (T.getTs().running && guard++ < 40) { T.tsNext(); const k = T.getTs().cur; if (k) T.tsSkip(); }
    ok('triads: a round records its stage, and ends on the summary', T.getLearner().sessions.some(x => x.drill === 'triads:maj-top') && !doc.getElementById('ts-summary').hidden);

    // the progression stage: the first triad any inversion, then the nearest
    T.stagePick('triads', 4); T.setKey(0, 'C', 0);
    T.tsStart();
    c = T.getTs().cur;
    ok('triads: the last stage plays the key\'s progression, starting anywhere', c.prog && c.first && c.inv === -1 && /\S/.test(c.roman));
    ok('triads: ...and the key chip is offered for it', T.chipOffered('key'));
    const sp = [[2, 1, 0], [3, 2, 1], [4, 3, 2], [5, 4, 3]][c.set], first = T.tsShapes(c)[0];
    sp.forEach((si, i) => T.tsTap(si, first.frets[i]));
    ok('triads: the first chord in any inversion is right', T.getTs().lastOk === true);
    T.tsNext(); c = T.getTs().cur;
    const cen = f => (Math.min(...f) + Math.max(...f)) / 2, from = cen(first.frets);
    const shapes = T.tsShapes(c);
    const far = shapes.find(x => Math.abs(cen(x.frets) - from) > 3), near = shapes.find(x => Math.abs(cen(x.frets) - from) <= 3);
    ok('triads: a next chord always has a shape near the last one', !!near);
    if (far) {
      sp.forEach((si, i) => T.tsTap(si, far.frets[i]));
      ok('triads: the right chord with the hand jumping far is not the nearest inversion', T.getTs().lastOk === false
         && doc.getElementById('ts-feedback').textContent === T.I18N[T.state().lang].ts_wrong_far);
    } else ok('triads: (no far shape on this neck)', true);
    T.quitDrill();
    T.setMode('reference');
    T.resetLearner(); T.setStageProg(prog0);
  })();

  /* ---- 3.0.3: the note check a scored run makes when the drill asks for notes ---- */
  (function noteCheck() {
    const hit = (e, a) => ({ expected: e, actual: a, err: a - e });
    const m = { hits: [hit(1, 1.01), hit(1.25, 1.24), hit(1.5, 1.52), hit(1.75, 1.75)], missed: [2], extra: [] };
    const want = new Map([[1, 60], [1.25, 62], [1.5, 64], [1.75, 65], [2, 67]]);
    const r = T.scoredNoteCheck(m, want, [{ t: 1.12, midi: 60 }, { t: 1.36, midi: 63 }, { t: 1.6, midi: 52 }]);
    ok('3.0.3 notes: the asked note is a hit, an octave off too (the detector\'s slip on a low string)',
       r.hits.map(h => h.expected).join() === '1,1.5', JSON.stringify(r));
    ok('3.0.3 notes: a wrong note on time is a miss; an attack with no pitch heard is unverified, so a miss',
       r.wrong === 1 && r.unheard === 1 && r.missed.slice().sort().join() === '1.25,1.75,2');
    const late = T.scoredNoteCheck({ hits: [hit(1, 1)], missed: [], extra: [] }, new Map([[1, 60]]), [{ t: 1.6, midi: 60 }]);
    ok('3.0.3 notes: a pitch heard long after the attack belongs to no slot', late.hits.length === 0 && late.unheard === 1);
    const free = T.scoredNoteCheck({ hits: [hit(1, 1)], missed: [], extra: [] }, new Map(), []);
    ok('3.0.3 notes: a slot that asks for no note is not checked', free.hits.length === 1 && free.wrong === 0);
  })();

  /* ---- Fretboard run ---- */
  (function fretRun() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    T.resetLearner(); T.setStageProg({});
    T.setKey(9, 'A', 5);    // A natural minor
    const pcs = new Set([9, 11, 0, 2, 4, 5, 7]);
    const inScale = n => pcs.has(mod(OM[n.si] + n.f, 12));
    const asc = a => a.every((n, i) => i === 0 || n.midi > a[i - 1].midi);
    const box = T.rnBoxUp(1);
    ok('run: one position is the scale in that box, low to high, each pitch once', box.length >= 10 && asc(box) && box.every(inScale));
    T.setRn({ pos: 1 });
    const two = T.rnPath(1);
    const peak = two.reduce((k, n, i) => n.midi > two[k].midi ? i : k, 0), box2 = T.rnBoxUp(2);
    ok('run: two positions go up one, on into the next, and come down that one',
       asc(two.slice(0, peak + 1)) && two.slice(peak).every((n, i, a) => i === 0 || n.midi < a[i - 1].midi)
       && two.slice(0, box.length).every((n, i) => n.midi === box[i].midi)
       && two.slice(peak).every(n => box2.some(x => x.si === n.si && x.f === n.f)), two.map(n => n.midi).join(' '));
    const diag = T.rnDiagonal(3, 5);
    const perStr = {}; diag.forEach(n => { perStr[n.si] = (perStr[n.si] || 0) + 1; });
    ok('run: across the neck is three notes a string, climbing', diag.length === 18 && asc(diag) && diag.every(inScale) && Object.values(perStr).every(k => k === 3)
       && diag[17].f > diag[0].f);
    const one = T.rnString(2);
    ok('run: one string is every scale note along it', one.length >= 8 && asc(one) && one.every(n => n.si === 2) && one.every(inScale));
    const pair = T.rnPair(1);
    ok('run: two strings stay on the two, climbing', pair.length >= 8 && asc(pair) && pair.every(n => n.si === 1 || n.si === 2) && pair.every(inScale) && pair[pair.length - 1].f >= 10);
    ok('run: a lap comes back down', (p => p[0].midi === p[p.length - 1].midi - 0 || p[p.length - 1].midi < p[Math.floor(p.length / 2)].midi)(T.rnPath(3)));

    T.setMode('practice');
    T.initAudio(); T.setCtxNow(0);
    T.startFretRun();
    ok('run: the card opens on stage 1 with its path dim on the neck', vis('rn-area') && T.getRn().stage === 0 && doc.querySelectorAll('#rn-board .sd-dot.pal').length === box.length);
    ok('run: the position row shows for a position stage, the string row does not', vis('rn-pos-row') && !vis('rn-str-row'));
    ok('run: it rides the tempo and the key', T.chipOffered('tempo') && T.chipOffered('key'));
    T.rnPlay();
    for (let i = 0; i <= 8 * 4; i++) T.rnTickNow(i * 0.25, i);
    T.rnStop();
    ok('run: a run records its bars by stage', T.getLearner().sessions.some(x => x.drill === 'fretrun:box' && x.score === 4));
    ok('run: without the mic a run moves no stage', T.stageRec('fretrun').ok === 0);
    // a scored run a player could have played counts toward the stage
    T.setCalKnown(true); T.calSetMs(0);
    T.rnScore.setOn(true);
    const hr = humanRun(40, 10);
    // the notes the path asks for, and the pitch the listener locked for each pluck (~0.1 s after it)
    const pathMidi = T.rnPath(0).map(n => n.midi);
    const want = hr.grid.map((g, i) => pathMidi[i % pathMidi.length]);
    const pitchesFor = (notes) => hr.heard.map(h => { const i = hr.grid.findIndex(g => Math.abs(g - h) < 0.1); return { t: h + 0.1, midi: notes(i) }; });
    const rightPitches = pitchesFor(i => want[i]);
    // a run on time but with every note a semitone off: timing alone would call it perfect
    T.rnPlay(); T.getRn().bars = 5; T.rnScore._set(hr.grid, hr.heard, { want, pitches: pitchesFor(i => want[i] + 1) }); T.rnStop();
    const wrongSc = T.rnScore.score();
    ok('3.0.3 run: a wrong note on time is not a hit', wrongSc.n === 0 && wrongSc.wrong === hr.heard.length && T.stageRec('fretrun').ok === 0, JSON.stringify(wrongSc));
    ok('3.0.3 run: ...and the panel says the notes were wrong', !doc.getElementById('rn-score').hidden
       && doc.getElementById('rn-score').textContent.indexOf(T.I18N[T.state().lang].on_wrong_all) >= 0);
    // a few wrong notes in a good run: those slots are missed, the rest still count
    T.rnPlay(); T.getRn().bars = 5; T.rnScore._set(hr.grid, hr.heard, { want, pitches: pitchesFor(i => i % 4 === 0 ? want[i] + 2 : want[i]) }); T.rnStop();
    const someSc = T.rnScore.score();
    ok('3.0.3 run: wrong notes are counted as misses and shown, the right ones still score', someSc.wrong > 0 && someSc.n === hr.heard.length - someSc.wrong
       && doc.getElementById('rn-score').textContent.indexOf(T.I18N[T.state().lang].on_wrong_notes) >= 0, JSON.stringify(someSc));
    for (let k = 0; k < 2; k++) {
      T.rnPlay(); T.getRn().bars = 5; T.rnScore._set(hr.grid, hr.heard, { want, pitches: rightPitches }); T.rnStop();
    }
    ok('run: two good mic runs in a row open the next stage', T.stageAt('fretrun', 5) === 1 && T.getRn().stage === 1
       && doc.getElementById('rn-stage-desc').textContent.indexOf(T.I18N[T.state().lang].st_new) >= 0, JSON.stringify(T.stageRec('fretrun')));
    T.rnScore.setOn(false);
    T.stagePick('fretrun', 3);
    T.quitDrill(); T.startFretRun();
    ok('run: a string stage shows the string row instead', !vis('rn-pos-row') && vis('rn-str-row') && T.getRn().path.every(n => n.si === T.getRn().path[0].si));
    T.quitDrill();
    T.setMode('reference');
    T.resetLearner(); T.setStageProg(prog0);
  })();

  /* ---- Timing: stages, groupings across the barline, the Notes toggle said plainly ---- */
  (function timingStages() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    T.resetLearner(); T.setStageProg({});
    ok('timing: the stages climb the subdivisions, then groups of 3 and 5', T.SD_STAGES.map(s => s.id).join() === 'q,8,3,16,g3,g5');
    ok('timing: a group of 5 walks the scale in fives', T.sdSequence(7, 'fives').slice(0, 10).join() === '0,1,2,3,4,1,2,3,4,5');
    T.setMode('practice'); T.initAudio(); T.setCtxNow(0);
    T.stagePick('timing', 4);
    T.startTiming();
    ok('timing: the drill opens on its stage (sixteenths in groups of 3)', T.getSdSetup().sub === 3 && T.getSdSetup().group === 3);
    ok('timing: the walk follows the grouping', T.sdPath().length > 0);
    const nb = doc.getElementById('sd-notes');
    ok('timing: the Notes toggle says what it does, in words', nb.textContent === T.I18N[T.state().lang].sd_notes_on && nb.title === T.I18N[T.state().lang].sd_notes_tip);
    T.setSdNotes(false); doc.getElementById('sd-notes').click(); doc.getElementById('sd-notes').click();
    ok('timing: ...off, it says the click is all that plays', doc.getElementById('sd-notes').textContent === T.I18N[T.state().lang].sd_notes_off
       && doc.getElementById('sd-hint').textContent.indexOf(T.I18N[T.state().lang].sd_hint_nonotes) === 0);
    T.setSdNotes(true);
    T.sdToggle();
    for (let i = 0; i <= 16 * 2; i++) T.sdTickNow(i * 0.125, i);
    T.sdToggle();
    ok('timing: a grouped run is recorded under its own id', T.getLearner().sessions.some(x => x.drill === 'timing:sixteenth-g3'));
    T.setSdSub(1);
    T.setCalKnown(true); T.calSetMs(0); T.sdScore.setOn(true);
    const hr = humanRun(40, 10);
    T.sdToggle(); T.getSd().bars = 5; T.sdScore._set(hr.grid, hr.heard); T.sdToggle();
    ok('timing: a run off the stage\'s own settings does not count toward it', T.stageRec('timing').ok === 0);
    T.sdApplyStage();
    T.sdToggle(); T.getSd().bars = 5; T.sdScore._set(hr.grid, hr.heard); T.sdToggle();
    ok('timing: a good mic run at the stage counts', T.stageRec('timing').ok === 1);
    T.sdScore.setOn(false);
    T.exitTiming();
    T.setMode('reference');
    T.resetLearner(); T.setStageProg(prog0);
  })();

  /* ---- Rhythm guitar: how often the chord changes, and the stages ---- */
  (function rhythmStages() {
    const prog0 = JSON.parse(JSON.stringify(T.getStageProg())), tempo0 = T.state().tempo;
    T.resetLearner(); T.setStageProg({});
    ok('rhythm: changes every 4, 2, 1 bars or twice a bar', T.SP_CHANGES.join() === '4,2,1,0.5');
    T.setMode('practice'); T.initAudio(); T.setCtxNow(0);
    T.setKey(0, 'C', 0);
    T.startRhythm();
    T.setSpOver('chord');
    ok('rhythm: set up off its stage, the stage line says a run there will not count', doc.getElementById('sp-stage-desc').textContent.indexOf(T.I18N[T.state().lang].st_off) >= 0);
    T.setSpOver('prog'); T.setSpProg(0);
    const bars = T.getSp().bars.length;
    T.setSpChange(0);
    ok('rhythm: every 4 bars, each chord lasts eight half bars', T.getSp().units.length === bars * 8);
    T.setSpChange(3);
    ok('rhythm: twice a bar, each chord lasts half a bar', T.getSp().units.length === bars);
    T.spPlay();
    T.spTickNow(0, 0);
    const b0 = T.getSp().bar;
    for (let i = 1; i <= 4; i++) T.spTickNow(i * 0.25, i);
    ok('rhythm: ...so the chord moves on at beat 3', T.getSp().bar === (b0 + 1) % bars && T.getSp().barsPlayed === 0);
    T.spStop();
    T.stagePick('rhythm-guitar', 4);
    T.spApplyStage();
    ok('rhythm: a stage sets the progression, the change rate and the tempo', T.getSp().over === 'prog' && T.getSpChange() === 3 && T.state().tempo === T.SP_STAGES[4].bpm);
    ok('rhythm: the stage row and the change row show over a progression', doc.querySelectorAll('#sp-stages .btn').length === 5 && vis('sp-changes-row'));
    T.setCalKnown(true); T.calSetMs(0); T.spScore.setOn(true);
    const hr = humanRun(40, 10);
    T.spPlay(); T.getSp().barsPlayed = 5; T.spScore._set(hr.grid, hr.heard); T.spStop();
    ok('rhythm: a good mic run at the stage counts toward it', T.stageRec('rhythm-guitar').ok === 1);
    T.setTempo(60);
    T.spPlay(); T.getSp().barsPlayed = 5; T.spScore._set(hr.grid, hr.heard); T.spStop();
    ok('rhythm: ...but not below the stage\'s tempo', T.stageRec('rhythm-guitar').ok === 1);
    T.spScore.setOn(false);
    T.setSpChange(2);
    T.exitRhythm();
    T.setTempo(tempo0);
    T.setMode('reference');
    T.resetLearner(); T.setStageProg(prog0);
  })();

  /* ---- the new settings are saved ---- */
  (function savedFields() {
    const snap = T.snapshotState();
    ok('3.1 set: the new settings are saved', ['dgRootPc', 'sdGroup', 'rnPos', 'rnStr', 'spChange', 'stageProg'].every(k => k in snap),
       ['dgRootPc', 'sdGroup', 'rnPos', 'rnStr', 'spChange', 'stageProg'].filter(k => !(k in snap)).join(','));
  })();
};
