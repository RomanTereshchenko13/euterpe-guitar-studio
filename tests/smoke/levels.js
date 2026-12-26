/* Euterpe smoke suite — levels: eight levels built from harmony, each a key, a tempo,
   steps from the drills and a jam; Today follows the current level.
   Run by ../smoke.js, against its one booted page. */
'use strict';
module.exports = function (ctx) {
  const { ok, win, T } = ctx;
  const doc = win.document;
  const vis = id => { const e = doc.getElementById(id); return !!e && !e.hidden && !e.closest('[hidden]'); };

  (function levels() {
    const was = T.state(), tempo0 = T.getTempo(), prog0 = JSON.parse(JSON.stringify(T.getStageProg()));
    const L = T.I18N[T.state().lang];
    T.resetLearner(); T.setStageProg({});

    ok('levels: eight, from one chord to every key', T.LEVELS.length === 8
       && T.LEVELS.map(l => l.id).join() === 'vamp,two,blues,pop,minor,iiVI,iiVImin,keys');
    ok('levels: every step names a drill that exists, in one of four groups, and says what it asks',
       T.LEVELS.every(l => l.steps.every(s => !!T.trackById(s.track) && ['fret', 'ear', 'rhythm', 'improv'].includes(s.cat) && /·/.test(T.lvStepTxt(s)))));
    ok('levels: no technique group: the fretboard run counts as a fretboard step',
       T.LEVELS.every(l => l.steps.filter(s => s.track === 'fretrun').every(s => s.cat === 'fret')));
    ok('levels: every jam is a stage of Improvise, and the jams climb with the harmony',
       T.LEVELS.every((l, i) => l.jam >= 0 && l.jam < 5 && (i === 0 || l.jam >= T.LEVELS[i - 1].jam)));
    ok('levels: a fresh profile is on level 1, none passed', T.lvNow() === 0 && T.lvPassed() === 0);
    ok('levels: level 1 is A minor pentatonic at 70 BPM', T.lvKey(0).pc === 9 && T.lvKey(0).sc === 7 && T.LEVELS[0].bpm === 70);
    const k1 = T.lvKey(7, 0), k2 = T.lvKey(7, 86400000);
    ok('levels: the last level moves a fourth a day', ((k2.pc - k1.pc) + 12) % 12 === 5);

    // a step is passed when its drill says so
    const lim = T.LEVELS[0].steps.find(s => s.track === 'limits');
    ok('levels: a stage step is open until its stage carries ✓', !T.lvStepDone(lim));
    T.stageRun('limits', true, 4); T.stageRun('limits', true, 4);
    ok('levels: ...and passed once it does', T.lvStepDone(lim) && T.lvStepsDone(0) === 1);
    const deg = T.LEVELS[0].steps.find(s => s.track === 'degfind');
    T.recordAttempt('deg:1', true); T.recordAttempt('deg:1', true);
    ok('levels: a degrees step is passed once its sets are mastered', T.lvSetsDone('degfind') === 1 && T.lvStepDone(deg));
    T.recordAttempt('deg:1', false);
    ok('levels: ...and one later miss does not take it back', T.lvStepDone(deg));
    const ff = T.LEVELS[0].steps.find(s => s.track === 'fretfind');
    T.recordSession('fretfind:string', 60, Date.now());
    ok('levels: a round step needs a round at the pass mark', !T.lvStepDone(ff));
    T.recordSession('fretfind:string', 90, Date.now());
    ok('levels: ...and is passed by one', T.lvStepDone(ff));

    // Today follows the level
    T.setMode('practice'); T.renderPractice();
    ok('levels: Today names the level, its goal, key and tempo', /\S/.test(doc.querySelector('#next-up .lv-name').textContent)
       && doc.querySelector('#next-up .lv-name').textContent === L.lv_vamp && /70 BPM/.test(doc.querySelector('#next-up .lv-meta').textContent));
    ok('levels: ...and lists its steps, the passed ones ticked', doc.querySelectorAll('#next-up .lv-step').length === T.LEVELS[0].steps.length
       && doc.querySelectorAll('#next-up .lv-step.done').length === 3);
    const plan = T.lvPlan();
    ok('levels: the plan is a warm-up, open steps from two groups, and the jam last',
       plan[0].kind === 'warm' && plan[plan.length - 1].kind === 'jam' && plan.filter(r => r.kind === 'new').length === 2
       && (() => { const n = plan.filter(r => r.kind === 'new').map(r => T.LEVELS[0].steps[r.step]); return n[0].cat !== n[1].cat && !n.some(T.lvStepDone); })(), JSON.stringify(plan));
    ok('levels: ...one row per drill', new Set(plan.map(r => r.track)).size === plan.length);
    ok('levels: until every step is passed the jam says it does not count yet', !plan[plan.length - 1].ready
       && doc.querySelector('#next-up .td-row.td-jam .td-why').textContent === L.lv_jam_wait);

    // opening a step sets the drill up as the level asks
    T.setKey(0, 'C', 0); T.setTempo(120);
    T.stagePick('timing', 3);
    doc.querySelector('#next-up .lv-step[data-track="timing"]').click();
    ok('levels: a step opens in the level\'s key and tempo, on its stage', T.getCurTrack() === 'timing' && T.state().keyRoot === 9 && T.state().scIdx === 7
       && T.getTempo() === 70 && T.stageAt('timing', 6) === 0);
    T.quitDrill(); T.renderPractice();
    // the jam
    doc.querySelector('#next-up .td-row.td-jam').click();
    ok('levels: the jam opens Improvise on the level\'s stage', T.getCurTrack() === 'improv' && T.getIvSetup2().stage === T.LEVELS[0].jam
       && T.getIvSetup2().over === 'stage' && T.getLvJamFor() === 0);
    const good = { changes: 8, landed: 7, pct: 88, restNoise: 0 }, bad = { changes: 8, landed: 4, pct: 50, restNoise: 0 };
    ok('levels: a jam before the steps are passed is practice', T.lvAfterJam(good) === 'wait' && T.stageRec('levels').ok === 0);
    // pass every step of level 1
    T.LEVELS[0].steps.forEach(s => {
      if (s.stage != null) { const id = s.sid || s.track; for (let k = 0; k <= s.stage; k++) { T.stagePick(id, k); T.stageRun(id, true, 6); T.stageRun(id, true, 6); } }
      if (s.sets != null) (s.track === 'degfind' ? T.DG_LEVELS.slice(0, s.sets).flat().map(T.dgItemId) : T.earLevels().slice(0, s.sets).flat())
        .forEach(id => { T.recordAttempt(id, true); T.recordAttempt(id, true); });
      if (s.best) T.recordSession(s.best, 95, Date.now());
    });
    T.setKey(9, 'A', 7);
    ok('levels: with every step passed the jam counts', T.lvAllDone(0) && T.lvPlan().pop().ready);
    T.stagePick('improv', T.LEVELS[0].jam);
    ok('levels: a jam under ' + T.LV_JAM_PCT + '% takes nothing away', T.lvAfterJam(bad) === 'miss' && T.lvNow() === 0 && T.lvAllDone(0));
    ok('levels: one passing jam is not enough', T.lvAfterJam(good) === 'counted' && T.lvNow() === 0);
    ok('levels: two in a row open the next level', T.lvAfterJam(good) === 'up' && T.lvNow() === 1 && T.lvPassed() === 1);
    T.quitDrill();
    T.renderPractice();
    ok('levels: Today moves on with it', doc.querySelector('#next-up .lv-name').textContent === L.lv_two);
    doc.querySelector('#next-up [data-lvgo="-1"]').click();
    ok('levels: any level can be picked, and a passed one says so', T.lvNow() === 0 && /✓/.test(doc.querySelector('#next-up .lv-head .td-lab').textContent));
    ok('levels: the previous button is off on level 1', doc.querySelector('#next-up [data-lvgo="-1"]').disabled);
    ok('levels: the level is kept with the stages, so the save keeps it', !!T.getStageProg().levels && T.snapshotState().stageProg.levels.top === 1);

    T.setMode('reference');
    T.setStageProg(prog0); T.resetLearner();
    T.setKey(was.keyRoot, was.keyLbl, was.scIdx); T.setTempo(tempo0);
  })();
};
