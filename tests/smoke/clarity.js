/* Euterpe smoke suite — clarity: what each control is, on sight.
   Run by ../smoke.js, last, against its one booted page. */
'use strict';
module.exports = function (ctx) {
  const { ok, win, T } = ctx;
  const doc = win.document;
  const L = () => T.I18N[T.state().lang];

  (function clarity() {
    T.setMode('reference');

    /* --- Settings is a cog, a drill's Setup is sliders: one icon, one meaning --- */
    const gearPath = doc.querySelector('#tb-toggle svg path').getAttribute('d');
    ok('clarity: the Settings button is a cog, not the Setup sliders', /^M19\.32/.test(gearPath) && !/M4 7h10/.test(gearPath));

    /* --- a picker left open does not follow the player to the next section --- */
    T.toggleSheet('key');
    ok('clarity: the key sheet opens', T.sheetShown('key'));
    doc.querySelector('.navbtn[data-panel="scales"]').click();
    ok('clarity: moving to another section shuts the key sheet', !T.sheetShown('key') && doc.getElementById('sheet-key').hidden);
    T.toggleSheet('settings');
    doc.querySelector('.navbtn[data-panel="practice"]').click();
    ok('clarity: …and Settings', !T.sheetShown('settings'));

    /* --- a reopened drill starts clean: no verdict left from the last run --- */
    T.startFretFind();
    const fb = doc.getElementById('ff-feedback');
    fb.textContent = 'Here it is: fret 7. Play it'; fb.className = 'ff-feedback warn';
    T.quitDrill();
    T.startFretFind();
    ok('clarity: a reopened drill shows no stale feedback', fb.textContent === '' && fb.className === 'ff-feedback');

    /* --- the drill header's buttons carry a word (CSS hides it on a phone) --- */
    const hb = doc.getElementById('drill-ctx-help'), mb = doc.getElementById('drill-ctx-mic');
    ok('clarity: the hint button says what it opens', hb.querySelector('.btn-txt').textContent === L().drill_help
       && hb.getAttribute('aria-label') === L().drill_help);
    ok('clarity: the mic button names itself', mb.hidden || mb.querySelector('.btn-txt').textContent === L().drill_mic);
    T.toggleSheet('settings');
    T.quitDrill();
    ok('clarity: quitting a drill shuts a sheet opened inside it', !T.sheetShown('settings'));

    /* --- the chord legend lists only the colours on the neck --- */
    T.setMode('reference');
    const legNames = () => [...doc.querySelectorAll('#legend .leg-nm')].map(e => e.textContent);
    T.setKey(9, 'A', 5); T.setChQual(1);   // Am: a triad
    T.selectTab('harmony'); T.setHView('chords');
    const tri = legNames();
    ok('clarity: a triad\'s legend has no Seventh or Extensions', tri.includes(L().leg_root) && !tri.includes(L().leg_seventh) && !tri.includes(L().leg_ext), tri.join(','));
    const m7 = T.QUALITIES.findIndex(q => q.short === 'm7');
    T.setChQual(m7); T.setHView('chords');
    ok('clarity: a seventh chord\'s legend gains the Seventh', legNames().includes(L().leg_seventh) && !legNames().includes(L().leg_ext), legNames().join(','));

    /* --- each drill on Today has its own picture: Echo is not Improvise's note --- */
    T.setMode('practice');
    const icoOf = id => (doc.querySelector('#practice-home .drill-card[data-track="' + id + '"] .dc-ico') || {}).innerHTML;
    ok('clarity: Echo and Improvise show different icons', icoOf('echo') && icoOf('improv') && icoOf('echo') !== icoOf('improv'));
    ok('clarity: Timing and Rhythm guitar show different icons', icoOf('timing') && icoOf('rhythm-guitar') && icoOf('timing') !== icoOf('rhythm-guitar'));
    T.setMode('reference');
  })();
};
