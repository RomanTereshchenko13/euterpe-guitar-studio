/* Euterpe smoke suite — the drills: note naming, ear, degrees, rhythm guitar, timing; the registry and the shared drill key.
   Run by ../smoke.js, in order, against its one booted page: the blocks share that page's
   state, so an area may rely on what an earlier one left behind. */
'use strict';
module.exports = function (ctx) {
  const { ok, approx, html, dom, win, T, byShort } = ctx;


  /* ---- 3c: note-naming drill — target positions, scoring, learner writes ---- */
  (function noteDrill() {
    // drillTargetsFor mirrors the board's cell set (open strings + window)
    const eT = T.drillTargetsFor(4);   // pc 4 = E
    ok('3c: targets include both open E strings', eT.has('0:0') && eT.has('5:0'));
    ok('3c: targets find E on the A string at fret 7', eT.has('4:7'));
    ok('3c: targets exclude a wrong position', !eT.has('1:0'));   // B string open = B, not E

    T.resetLearner();
    T.startDrill();
    let d = T.getDrill();
    ok('3c: drill starts active', !!d && !d.finished);
    ok('3c: session length = DRILL_LEN', d.total === T.DRILL_LEN);
    ok('3c: first prompt has a target pc', Number.isInteger(d.targetPc));

    // a wrong tap (a position of a DIFFERENT note) registers a miss, never advances
    const wrongPos = [...T.drillTargetsFor((d.targetPc + 1) % 12)][0];
    const [wsi, wf] = wrongPos.split(':').map(Number);
    const wrongBefore = T.getDrill().totalWrong;
    T.drillAnswer(wsi, wf);
    ok('3c: wrong tap counts a miss', T.getDrill().totalWrong === wrongBefore + 1);
    ok('3c: wrong tap does not advance the prompt', T.getDrill().done === 0);

    // drive the whole session correctly: answer every target of each prompt
    let guard = 0;
    while (!T.getDrill().finished && guard++ < 50) {
      const cur = T.getDrill();
      for (const key of T.drillTargetsFor(cur.targetPc)) { const [si, f] = key.split(':').map(Number); T.drillAnswer(si, f); }
    }
    const fin = T.getDrill();
    ok('3c: drill finishes after all prompts', fin.finished);
    ok('3c: every prompt scored', fin.done === fin.total);
    // only the first prompt had a wrong tap, so exactly one prompt is non-clean
    ok('3c: clean prompts = total - 1 (the one with a wrong tap)', fin.correctPrompts === fin.total - 1);

    // learner writes: one item per distinct note prompt + one bounded session
    ok('3c: per-note attempts recorded to learner', T.learnerStats().items === fin.total);
    const sessions = T.getLearner().sessions;
    ok('3c: a session was recorded', sessions.length === 1);
    ok('3c: session score = clean-prompt accuracy %',
       sessions[0].score === Math.round((fin.correctPrompts / fin.total) * 100));

    T.exitDrill();
    ok('3c: exit clears the active drill', T.getDrill() === null);
    T.resetLearner();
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
    // v3.1: the ear group is Scale degrees by ear and Song chords by ear; Intervals and
    // Chord quality by ear are retired (their items and sessions stay in the store)
    ['start-scaledeg', 'start-songchords'].forEach(id =>
      ok('P4: ear drill starter present in practice home: ' + id,
         !!doc.querySelector('#practice-home #' + id)));
    ok('v3.1: no Intervals or Chord quality card any more',
       !doc.getElementById('start-interval') && !doc.getElementById('start-chordq'));
    // ---- the ear engine, on its one prompt type: scale degrees (sdeg:*) ----
    T.resetLearner();
    T.startEar('degree');
    let e = T.getEar();
    ok('P4: the ear drill starts active on scale degrees', !!e && !e.finished && e.type === 'degree');
    ok('P4: a round is 10 prompts (a narrow pool is dealt again)', e.total === 10);
    ok('P4: a prompt id is namespaced sdeg:*', /^sdeg:/.test(e.cur.key));
    ok('step 9: a new player starts narrow: the key\'s 1, 3rd and 5th', T.earChoices().length === 3);

    // a wrong guess records a miss and never the prompt's item as correct
    const wrongKey = T.earChoices().map(c => c.key).find(k => k !== e.cur.key);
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
    ok('P4: the round finishes after all prompts', fin.finished && fin.done === fin.total);
    ok('P4: exactly one prompt was non-clean (the wrong guess)', fin.correctPrompts === fin.total - 1);
    ok('P4: every prompt is an attempt in the learner, on the narrow pool',
       T.learnerStats().seen === fin.total && T.learnerStats().items <= 3);
    const sess = T.getLearner().sessions;
    ok('P4: an ear session was recorded under its historic id ear-degree',
       sess.length === 1 && sess[0].drill === 'ear-degree');
    ok('P4: session score = correct-prompt accuracy %',
       sess[0].score === Math.round((fin.correctPrompts / fin.total) * 100));
    T.exitEar();
    ok('v3.1: the retired prompt types no longer start', (T.startEar('interval'), T.getEar() === null) && (T.startEar('chordq'), T.getEar() === null));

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
    T.setMode('practice'); T.startDrill();
    const missed = T.getDrill().targetPc;
    const [wsi, wf] = [...T.drillTargetsFor((missed + 1) % 12)][0].split(':').map(Number);
    T.drillAnswer(wsi, wf);
    let guard = 0;
    while (!T.getDrill().finished && guard++ < 50) {
      for (const key of T.drillTargetsFor(T.getDrill().targetPc)) { const [si, f] = key.split(':').map(Number); T.drillAnswer(si, f); }
    }
    let rv = [...doc.querySelectorAll('#drill-summary [data-rv]')];
    ok('step 3: the note summary offers the one missed note', rv.length === 1 && rv[0].textContent.startsWith(T.noteTxt(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][missed])));
    rv[0].click();
    ok('step 3: ...which opens Scales ▸ Notes with that note lit',
       T.state().currentMode === 'reference' && T.state().currentTab === 'scales' && T.state().scView === 'notes'
       && T.state().ntRoot === ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][missed] && T.getDrill() === null);
    ok('step 3: ...and leaves the key alone', T.state().keyRoot === 9);
    T.setScView('scale');

    T.setMode('practice'); T.startDrill();
    guard = 0;
    while (!T.getDrill().finished && guard++ < 50) {
      for (const key of T.drillTargetsFor(T.getDrill().targetPc)) { const [si, f] = key.split(':').map(Number); T.drillAnswer(si, f); }
    }
    ok('step 3: a clean round has no review row', !doc.querySelector('#drill-summary .drill-review'));
    T.exitDrill();

    T.startEar('degree');
    guard = 0;
    while (!T.getEar().finished && guard++ < 50) {
      const cur = T.getEar().cur;
      T.earAnswer(T.getEar().done === 0 ? T.earChoices().map(c => c.key).find(k => k !== cur.key) : cur.key); T.earNext();
    }
    rv = [...doc.querySelectorAll('#ear-summary [data-rv]')];
    ok('step 3: a missed degree offers the key\'s scale', rv.length === 1);
    rv[0].click();
    ok('step 3: ...opened as degrees',
       T.state().currentTab === 'scales' && T.state().gMode === 'deg');
    T.setGMode('names');

    // song chords: a missed chord offers that chord, in the key
    T.setMode('practice'); T.startSongChords();
    let missC = null; guard = 0;
    while (!T.getSch().finished && guard++ < 80) {
      const c = T.getSch().cur;
      if (T.getSch().answered) { T.schNext(); continue; }
      const want = c.prog[c.slot];
      if (missC === null) { missC = want; T.schPick(want === 0 ? 3 : 0); }
      else T.schPick(want);
    }
    rv = [...doc.querySelectorAll('#sch-summary [data-rv]')];
    ok('step 3: a missed song chord offers that chord', rv.length >= 1);
    rv[0].click();
    const mc = T.schChord(missC, false);
    ok('step 3: ...opened in Chord tones on that chord, in the player’s key',
       T.state().currentTab === 'harmony' && T.state().chRoot === mc.pc && T.state().chQual === mc.qi, JSON.stringify([T.state().chRoot, mc]));
    T.setChQual(1); T.renderAllBoards();
    T.resetLearner();
  })();

  /* ---- v3.1.0: One-minute changes retired; Degrees on the neck added ----
     The tap-counted changes drill heard nothing; Rhythm guitar over a progression, with
     the mic, scores the same skill (landing the change) for real. Its sessions stay in
     the store. Degrees on the neck: a root lit, a degree named, found within reach. */
  (function degreesDrill() {
    const doc = win.document, OM = T.getOpenMidi();
    ok('v3.1: One-minute changes is gone: no card, no area, no drill',
       !doc.getElementById('start-changes') && !doc.getElementById('cm-area') && !T.DRILLS.some(d => d.id === 'changes'));
    ok('step 11: the practice home is one list of eight cards, no section labels or intro',
       doc.querySelectorAll('#practice-home .practice-list').length === 1 && doc.querySelectorAll('#practice-home .practice-list .drill-card').length === 8
       && !doc.querySelector('#practice-home .ps-label, #practice-home .practice-soon'));
    ok('v3.1: a degrees card and area', !!doc.getElementById('start-degfind') && !!doc.getElementById('dg-area') && !!doc.getElementById('dg-board'));
    ok('v3.1: the degrees card sits next to note naming',
       doc.getElementById('start-degfind').closest('li').previousElementSibling.querySelector('[data-track="note"]') !== null);

    T.resetLearner(); T.setMode('practice');
    T.setDg({ set: 'grow', roots: 'low', limit: 1 });
    ok('3.1 set: degrees start on the octave alone, the frame every other degree is found from', T.dgLevel() === 0 && T.dgPool().join() === '1' && T.DG_LEVELS.length === 5);
    T.DG_LEVELS[0].forEach(d => { T.recordAttempt(T.dgItemId(d), true); T.recordAttempt(T.dgItemId(d), true); });
    ok('3.1 set: ...then the 5th and both 3rds, once the octave is found clean twice running', T.dgLevel() === 1 && T.dgPool().join() === '1,5,3,b3');
    T.DG_LEVELS[1].forEach(d => { T.recordAttempt(T.dgItemId(d), true); T.recordAttempt(T.dgItemId(d), true); });
    ok('v3.1: ...and widen again', T.dgLevel() === 2 && T.dgPool().length === 7);
    // 3.0.3: one miss sends a degree back for review, but does not take the level away
    T.recordAttempt(T.dgItemId('3'), false);
    ok('3.0.3: a miss on a mastered degree keeps the level (it is counted on the best streak)',
       T.dgLevel() === 2 && T.dgPool().length === 7 && T.getLearner().items['deg:3'].streak === 0 && T.itemTop('deg:3') === 2);
    ok('3.0.3: ...and the missed degree is due again for review', T.getLearner().items['deg:3'].due <= Date.now() + 60000);
    const nl = T.normalizeLearner({ v: 2, items: { 'deg:5': { seen: 3, correct: 2, streak: 0, ease: 2.3, due: 0, top: 2 },
                                                   'deg:1': { seen: 1, correct: 1, streak: 1, ease: 2.6, due: 0 } }, sessions: [], best: {} });
    ok('3.0.3: the best streak is saved and restored; an older item has none and reads as its streak',
       nl.items['deg:5'].top === 2 && !('top' in nl.items['deg:1']), JSON.stringify(nl.items));
    ok('3.1 set: the time per note goes down to 2 s, playing speed', T.DG_LIMITS.join() === '5,3,2');
    T.setDg({ set: 'chord' });
    ok('v3.1: "chord tones" skips the ladder', T.dgPool().join() === '1,b3,3,5,b7,7');
    T.setDg({ set: 'all' });
    ok('v3.1: "all twelve" is every degree', T.dgPool().length === 12);
    T.setDg({ set: 'grow' }); T.resetLearner();

    // the reach: a 5th from A on the 6th string (si 5, fret 5) — E on the 5th string fret 7, E on the 4th string fret 2
    const p = T.dgPlaces(5, 5, 7);
    ok('v3.1: the reach is three frets below the root to four above', p.lo === 2 && p.hi === 9);
    ok('v3.1: every place of the degree in reach, either octave', p.places.some(x => x.si === 4 && x.f === 7) && p.places.some(x => x.si === 3 && x.f === 2)
       && p.places.every(x => (OM[x.si] + x.f) % 12 === 4), JSON.stringify(p.places));
    const oct = T.dgPlaces(5, 5, 0);
    ok('v3.1: the root is not its own octave', !oct.places.some(x => x.si === 5 && x.f === 5) && oct.places.length > 0);

    T.DG_LEVELS[0].forEach(d => { T.recordAttempt(T.dgItemId(d), true); T.recordAttempt(T.dgItemId(d), true); });
    T.startDegrees();
    const octW = T.I18N[T.state().lang].dg_octave;
    ok('3.1 set: the setup lists the round\'s degrees, the octave as a word (a bare 8 reads as a fret)',
       doc.getElementById('dg-pool').textContent.indexOf(octW + ' · 5 · 3 · ♭3') >= 0 && !/(^|\s)8(\s|$)/.test(doc.getElementById('dg-pool').textContent), doc.getElementById('dg-pool').textContent);
    ok('v3.1: it opens on its setup, no round yet', !!T.getDg() && !T.getDg().running && !doc.getElementById('dg-setup').hidden);
    ok('3.1 set: the root follows the key, so the key chip is offered', T.getDgSetup().rootPc === 'key' && T.chipOffered('key'));
    let keyRootsOk = true;
    for (let i = 0; i < 40; i++) { const r = T.dgPickRoot(7, null); if ((OM[r.rootSi] + r.rootF) % 12 !== T.state().keyRoot || r.rootF < 1 || r.rootF > 8) keyRootsOk = false; }
    ok('3.1 set: every root is the key\'s tonic, on the 6th or 5th string, frets 1–8', keyRootsOk);
    T.setDgRootPc('any');
    ok('3.1 set: "any note" frees the root and drops the key chip', !T.chipOffered('key') && new Set(Array.from({ length: 60 }, () => { const r = T.dgPickRoot(7, null); return (OM[r.rootSi] + r.rootF) % 12; })).size > 1);
    T.setDgRootPc('key');
    T.dgStart();
    let c = T.getDg().cur;
    ok('v3.1: a round names a degree from a lit root', !!c && c.places.length > 0 && !!doc.querySelector('#dg-board .dot.dg-root')
       && doc.getElementById('dg-prompt').textContent.indexOf(T.noteTxt(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][(OM[c.rootSi] + c.rootF) % 12])) >= 0);
    ok('v3.1: the root sits on the 6th or 5th string', c.rootSi === 5 || c.rootSi === 4);
    const wrong = (() => { for (let si = 0; si < 6; si++) for (let f = c.lo; f <= c.hi; f++) { if ((OM[si] + f) % 12 !== c.pc && !(si === c.rootSi && f === c.rootF)) return { si, f }; } })();
    T.dgTap(wrong.si, wrong.f);
    ok('v3.1: a wrong place is a wrong note, named as a degree', T.getDg().wrong === 1 && /\S/.test(doc.getElementById('dg-feedback').textContent));
    T.dgTap(c.places[0].si, c.places[0].f);
    ok('v3.1: a find after a miss is recorded, but not as known', T.getDg().results[0].ok === false && T.getDg().cur === null);
    ok('v3.1: ...and every place of it in reach is shown', doc.querySelectorAll('#dg-board .dot.quiz.shape').length === c.places.length);
    T.dgNext(); c = T.getDg().cur;
    if (c.st !== 0) {   // the root itself: bearings, not an answer
      T.dgHeard(OM[c.rootSi] + c.rootF + 24);
      ok('v3.1: the mic ignores the root itself', T.getDg().wrong === 1 && T.getDg().cur === c);
    }
    T.dgHeard(OM[c.rootSi] + c.rootF + c.st + 12);
    ok('v3.1: the mic takes the degree in any octave', T.getDg().results.length === 2 && T.getDg().results[1].ok === true);
    while (T.getDg().running) { T.dgNext(); const k = T.getDg().cur; if (k) T.dgTap(k.places[0].si, k.places[0].f); }
    ok('v3.1: a round ends on the shared summary and records a session', !doc.getElementById('dg-summary').hidden
       && T.getLearner().sessions.some(x => x.drill === 'degfind:grow') && !!T.getLearner().items['deg:' + c.deg]);
    T.dgStart(); T.dgSkip();
    ok('v3.1: a skip is a miss', T.getDg().results[0].ok === false && T.getDg().results[0].skipped === true);
    T.exitAllDrills();
    ok('v3.1: leaving clears it', T.getDg() === null);
    T.setMode('reference');
    T.resetLearner();
  })();

  /* ---- v3.1.0: scale degrees by ear; the timing walk's sequences and speed trainer ---- */
  (function degreesByEarAndSequences() {
    const doc = win.document;
    T.resetLearner(); T.setMode('practice');
    T.setKey(9, 'A', 1);   // A natural minor (scIdx 1)
    const minorFirst = T.earPool('degree');
    ok('v3.1: degrees by ear start on the key\'s own 1 3 5 (A minor: 1 ♭3 5)', minorFirst.join() === 'sdeg:1,sdeg:b3,sdeg:5', minorFirst.join());
    T.setKey(0, 'C', 0);
    ok('v3.1: ...and in a major key on 1 3 5', T.earPool('degree').join() === 'sdeg:1,sdeg:3,sdeg:5');
    ['sdeg:1', 'sdeg:3', 'sdeg:5'].forEach(k => { T.recordAttempt(k, true); T.recordAttempt(k, true); });
    ok('v3.1: ...then 2 and 4', T.earLevel('degree') === 1 && T.earPool('degree').join() === 'sdeg:1,sdeg:3,sdeg:5,sdeg:2,sdeg:4');
    T.recordAttempt('sdeg:5', false);
    ok('3.0.3: degrees by ear keep their level after one miss', T.earLevel('degree') === 1 && T.earPool('degree').length === 5);
    ok('v3.1: a track of its own, an SRS queue of its own', T.trackById('scaledeg') && T.trackById('scaledeg').kind === 'recall' && T.trackById('scaledeg').drill.id === 'ear');
    doc.getElementById('start-scaledeg').click();
    ok('v3.1: the card opens the ear drill on degrees', T.getEar() && T.getEar().type === 'degree' && T.getEar().total === 10);
    ok('v3.1: the prompt names the key', doc.getElementById('ear-prompt').textContent.indexOf('C') >= 0);
    ok('v3.1: the answers are the degrees in play, as degrees', T.earChoices().map(c => c.html).join() === '1,2,3,4,5');
    while (T.getEar() && !T.getEar().finished) { T.earAnswer(T.getEar().cur.key); T.earNext(); }
    ok('v3.1: a round records ear-degree', T.getLearner().sessions.some(x => x.drill === 'ear-degree'));
    T.exitEar();

    // the walk's sequences: indices into the box's notes, up then back down
    ok('v3.1: the straight walk is unchanged', T.sdSequence(5, 'line').join() === '0,1,2,3,4,3,2,1');
    ok('v3.1: in 3rds', T.sdSequence(5, 'thirds').join() === '0,2,1,3,2,4,4,2,3,1,2,0');
    ok('v3.1: in groups of 3', T.sdSequence(4, 'threes').join() === '0,1,2,1,2,3,3,2,1,2,1,0');
    ok('v3.1: in groups of 4', T.sdSequence(5, 'fours').join() === '0,1,2,3,1,2,3,4,4,3,2,1,3,2,1,0');
    ok('v3.1: a box too small for the pattern walks straight', T.sdSequence(2, 'fours').join() === '0,1');
    T.startTiming();
    T.setSdSeq(1, false);
    const box = T.sdPath();
    ok('v3.1: the path follows the pattern (each 3rd two notes up)', box.length > 4 && box[1].midi > box[2].midi && box[2].midi > box[0].midi);
    // the speed trainer: +5 every 4 bars, handed back when the run stops
    const t0 = T.getTempo();
    T.setSdSeq(0, true); T.initAudio(); T.sdToggle();
    const sd = T.getSd(), per = sd.div * T.SD_BEATS;
    for (let c = 0; c <= per * T.SD_RAMP_BARS; c++) T.sdTickNow(0, c);
    ok('v3.1: the speed trainer climbs every few bars', T.getTempo() === t0 + T.SD_RAMP_STEP, T.getTempo() + ' vs ' + t0);
    T.sdToggle();
    ok('v3.1: ...and hands the tempo back when the run stops', T.getTempo() === t0);
    ok('v3.1: ...saying how high it got', doc.getElementById('sd-title').textContent.indexOf(String(t0 + T.SD_RAMP_STEP)) >= 0);
    T.setSdSeq(0, false); T.exitTiming();
    T.setMode('reference'); T.resetLearner();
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
    T.getSd().bars = 8; T.getSd().playing = true;   // long enough to count toward the day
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
       card('rhythm-guitar').querySelector('.dc-last').textContent === '' && !card('rhythm-guitar').querySelector('.dc-due'));
    T.recordAttempt('sdeg:b3', false, Date.now() - 120000);   // overdue
    T.recordSession('rhythm:chord:common', 6, Date.now() - 9 * DAY);     // gone cold
    T.renderPractice();
    ok('step 9: a due dot on a drill with overdue items, and on one gone cold',
       !!card('scaledeg').querySelector('.dc-due') && !!card('rhythm-guitar').querySelector('.dc-due') && !card('timing').querySelector('.dc-due'));

    /* --- ear: narrow first, wider as each level is mastered --- */
    T.resetLearner();
    T.setKey(0, 'C', 0);
    ok('step 9: degrees by ear start at level 1 of 4', T.earLevel() === 0 && T.earPool().length === 3);
    T.earLevels()[0].forEach(k => { T.recordAttempt(k, true); T.recordAttempt(k, true); });
    ok('step 9: mastering a level widens the pool', T.earLevel() === 1 && T.earPool().length === 5);
    T.startEar('degree');
    ok('step 9: the drill says the level', new RegExp('^' + T.I18N[T.state().lang].ear_level.replace('{n}', '2').replace('{m}', '4')).test(doc.getElementById('ear-count').textContent),
       doc.getElementById('ear-count').textContent);
    /* v3.1: the guitar answers. A played note is its degree in the key, any octave; the
       mic is deaf while the prompt sounds, or it would answer with the app's own note */
    const cur = T.getEar().cur;
    T.earHeard(60 + cur.st + 12);   // C major: the degree an octave up
    ok('v3.1: a note played on the guitar answers, in any octave', T.getEar().answered && T.getEar().correctPrompts === 1);
    T.earNext();
    const cur2 = T.getEar().cur;
    T.earHeard(60 + ((cur2.st + 1) % 12));
    ok('v3.1: ...and a wrong note is a wrong answer', T.getEar().answered && T.getEar().totalWrong === 1);
    const L = T.I18N[T.state().lang], nn = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
    const fb2 = doc.getElementById('ear-feedback').textContent;
    ok('3.0.3: a wrong note on the guitar says which note it heard, and what it should have been',
       fb2.indexOf(L.ear_heard.replace('{x}', T.noteTxt(nn[(cur2.st + 1) % 12]))) === 0 && fb2.indexOf(L.ear_answer_was.replace('{x}', '')) > 0, fb2);
    T.earNext();
    const cur3 = T.getEar().cur, outside = [1, 3, 6, 8, 10].find(st => st !== cur3.st && !T.earChoices().some(o => o.key === 'sdeg:' + T.DG_NAMES[st]));
    T.earHeard(48 + outside);
    const fb3 = doc.getElementById('ear-feedback').textContent;
    ok('3.0.3: ...even a note that is not one of the buttons is named, with its degree',
       T.getEar().answered && fb3.indexOf(T.noteTxt(nn[outside])) >= 0 && fb3.indexOf(T.DG_NAMES[outside].replace('b', '♭')) >= 0, fb3);
    T.earNext();
    const cur4 = T.getEar().cur;
    T.earHeard(60 + cur4.st);
    ok('3.0.3: ...and a right one says what it heard too', doc.getElementById('ear-feedback').textContent.indexOf(L.ear_right + ' · ' + L.ear_heard.replace('{x}', T.noteTxt(nn[cur4.st]))) === 0,
       doc.getElementById('ear-feedback').textContent);
    T.earNext();
    doc.getElementById('ear-choices').querySelector('.ear-choice').click();
    ok('3.0.3: a button answer says nothing about the mic', doc.getElementById('ear-feedback').textContent.indexOf(L.ear_heard.replace('{x}', '')) < 0);
    ok('v3.1: the mic stays deaf for the whole prompt (cadence, then the note ringing)', T.earPromptSec() >= 4 * 0.48 + 0.75 + 1.8);
    ok('v3.1: the scale-degrees card listens (🎤), the drill offers the mic', T.trackById('scaledeg').scored === 'mic' && T.DRILLS.find(d => d.id === 'ear').mic() === T.micSupported());
    T.setKey(9, 'A', 5);   // A natural minor (Aeolian)
    const cad = T.earCadence();
    ok('v3.1: in a minor key the cadence leans on the major V (A minor: E, not Em)', cad[2].qi === 0 && cad[1].qi === 1, JSON.stringify(cad.map(c => c.qi)));
    T.setKey(0, 'C', 0);
    T.exitEar();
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
    /* v3.1.0: degrees on the neck and by ear came in, One-minute changes went out */
    ok('step 1: Practice has 8 cards or fewer (the v3.1 set: 4 fretboard, 2 rhythm, 2 ear)',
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
    T.startTiming();
    T.setSdSub(1);          // eighths (the drill opens on its stage; the row below can still change it)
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
    T.startEar('degree');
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
    T.startEar('degree');
    doc.getElementById('drill-ctx-quit').click();
    ok('drill ctx: the shared Quit exits an ear drill too',
       T.getEar() === null && doc.getElementById('practice-home').hidden === false);

    /* The key chip is only shown to a drill that declares `key`. The ear / note-naming /
       degrees-on-the-neck drills don't re-derive from the key, so parking a key picker in
       front of them would be a control that adjusts nothing — the same defect the
       timing-calibration slider was removed for. */
    const keyShown = () => !doc.getElementById('chip-key').hidden;
    T.startTiming();
    T.applyDrillCtx();
    ok('drill ctx: a key-dependent drill (timing) shows the key picker', keyShown());
    T.exitTiming();
    T.startDrill();
    T.applyDrillCtx();
    ok('drill ctx: a key-independent drill (note naming) hides the key picker', !keyShown());
    T.exitDrill(); T.startEar('degree'); T.applyDrillCtx();
    ok('drill ctx: ...but scale degrees by ear are heard in the key, so it shows', keyShown());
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
    T.startDegrees();
    let threw = false;
    try { T.drillKeyChanged(); } catch (e) { threw = true; }
    ok('drill ctx: a drill without onKey is skipped, not crashed', !threw);

    T.setMode('reference');
    T.setKey(0, 'C');
    T.resetLearner();
  })();
};
