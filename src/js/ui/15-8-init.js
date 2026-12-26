/* ===================== INIT: restore, render, restore the tab; the test hook ===================== */
/* ---- init: restore saved state, apply tuning, render, restore tab ---- */
const hadState = loadState();
if(!hadState){
  // First visit: Ukrainian if the browser asks for it, English otherwise; the EN/UK
  // toggle takes over from the next visit on.
  try{ const nav=(navigator.languages&&navigator.languages[0])||navigator.language||''; lang = /^uk\b/i.test(nav) ? 'uk' : 'en'; }catch(_){ /* keep the 'uk' default */ }
}
// On a phone the sheets are overlays over the page, so a sheet left open last time
// would greet the next visit with the page covered: start with them shut there.
try{ if(window.matchMedia && window.matchMedia('(max-width: 940px)').matches){ toolbarOpen=false; backingOpen=false; keySheetOpen=false; chordSheetOpen=false; tempoSheetOpen=false; } }catch(_){ /* no matchMedia: keep what was saved */ }
ntRoot=keyLbl;   // Notes follows the shared root from the first paint
applyTuning();
applyLang();
selectTab(currentTab);
setMode(currentMode);   // apply the restored mode axis after the reference shell is up
markScrollables();
// re-measure swipe-group overflow on resize and once the webfont has loaded (button
// widths change on the font swap)
window.addEventListener('resize', markScrollables);
try{ if(document.fonts && document.fonts.ready) document.fonts.ready.then(markScrollables); }catch(_){}
applyAudioAvailability();
applyA11y();   // apply restored accessibility prefs (palette / shapes) on load
{ const dq=document.getElementById('drill-ctx-quit'); if(dq) dq.onclick=quitDrill; }
/* Every drill starts inside #practice-home — a card or the progress card's Review —
   through one listener: each carries data-track, and startTrack() opens it. */
{ const ph=document.getElementById('practice-home');
  if(ph) ph.addEventListener('click', e=>{
    // Today's level: ‹ › pick another level; a row or step of it opens set up as the level asks
    const go=e.target.closest('[data-lvgo]');
    if(go){ lvPick(lvNow()+(+go.dataset.lvgo)); renderPractice(); return; }
    const card=e.target.closest('[data-track]');
    if(card && card.dataset.lv) lvOpenRow(card.dataset.lv);
    else if(card){ lvJamFor=null; startTrack(card.dataset.track); }
    applyDrillCtx();
  }); }
/* the drill header's own controls. The mic goes to the running drill: each scored
   drill has its own tier semantics. */
{ const wire=(id,fn)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
  wire('drill-ctx-setup', drillSetupToggle);
  wire('drill-ctx-help',  drillHintToggle);
  wire('drill-ctx-mic',   drillMicToggle);
  wire('drill-ctx-cal',   calBoxToggle); }
clearOldShareHash();
document.getElementById('app-ver').textContent = 'v' + APP_VERSION;
// only a genuinely first visit leaves welcomeSeen false (see loadState)
if(!welcomeSeen) showWelcome();

/* ---- test introspection hook ----
   Built ONLY when a harness sets window.__GS_ALLOW_TEST__ before load, so production
   carries none of it. Never set this flag in the shipped app. */
if (typeof window!=='undefined' && window.__GS_ALLOW_TEST__) {
  window.__GS_TEST__ = {
    APP_VERSION, I18N, QUALITIES, TRIADS, SCALES, COF, FRET_RANGES, SEQ_PRESETS,
    fifthInterval, spellNote, rootParts, simpleName,
    diatonicTriads, isMajorFamily, ctxCofSel, ctxCofMinor, renderCofInfo, setKey, noteTxt, keyDegrees, keyCadence,
    // the context strip
    renderStrip, toggleSheet, closeSheets, sheetShown, chipOffered, placeStrip, stripPlay, refPlayToggle,
    setScale, setChordQual, setPlaySrc, playCadence, clickToggle, getClickOn:()=>clickOn, getClickCount:()=>clickCount, bandActive, bassToggle, drumsToggle,
    getPlaySrc:()=>playSrc,
    scalesOverChord, triadQi, currentHarmonyChord,
    chordVoicings, voicingMidi, gripsFor, currentChordVoicing, currentTriadVoicing, STD_LOW6_MIDI, TRI_TO_QUAL,
    cellW, boardWidth, leftFixed, FRET_LO, FRET_HI,
    schedAdvance, clocks, beat,
    // custom tuning
    TUNINGS, applyTuning, tuningMidi, TUNE_LO, TUNE_HI,
    getOpenMidi:()=>OPEN_MIDI.slice(), getCustomTuning:()=>customTuning.slice(),
    setCustomTuning:(arr)=>{ customTuning=arr.slice(); }, setTuningIdx:(i)=>{ tuningIdx=i; applyTuning(); },
    // learner review + activity
    learnerReview, learnerActivity, nextUp, renderNextUp,
    clearOldShareHash,
    // drill registry
    DRILLS, activeDrill, showDrillHome, drillOpen, drillDone, drillById, renderDrillSummary, exitAllDrills, refreshDrillsLang, drillKeyChanged, applyDrillCtx,
    // one drill shell
    drillSetupToggle, drillHintToggle, drillMicToggle, drillRunStarted, setCurTrack, quitDrill,
    getCurTrack:()=>curTrack, getDrillSeen:()=>drillSeen, setDrillSeen:(o)=>{ drillSeen=o||{}; },
    // the practice model
    drillTracks, trackById, trackBySess, trackByItems, sessNs, startTrack, learnerTrend, learnerBest, scoredErr,
    // the seams
    SEAM_TRACKS,
    // progress narrative + card badges
    trackMic, paintDrillCards, renderProgressInto, renderPractice, trendScore, sessFamily,
    selectTab, setMode, setHView, setScView, isBoardMode, loopToggle, seqPlay, seqAddCurrent, applyPreset, setChord, seqClear,
    getSeq:()=>seq, setSeq:(a)=>{ seq=a; renderSeq(); },
    // shell
    setTempo, getTempo:()=>tempo, stopReferenceTransport, transportActive, applyBoardRegion,
    renderAllBoards,
    // learner model
    recordAttempt, itemTop, dueItems, recordSession, learnerStats, srsInterval, normalizeLearner,
    getLearner:()=>learner, resetLearner:()=>{ learner=newLearner(); }, LEARNER_V,
    setLearner:(l)=>{ learner=l; }, SESS_PER_ID, SESS_MAX, PERF_STALE_DAYS,
    // progress backup
    saveState, loadState, snapshotState, migrateSave, progressPayload, progressParse, progressApply, progressFileName, saveFailed,
    BACKUP_FORMAT, getSaveBlocked:()=>saveBlocked, setSaveBlocked:(v)=>{ saveBlocked=!!v; },
    resetSaveFailShown:()=>{ saveFailShown=false; },
    // the drills, opened and closed through the registry (drillOpen / drillDone)
    // note-naming drill
    // degrees on the neck
    startDegrees:()=>startTrack('degfind'), dgStart, dgNext, dgStop, dgTap, dgHeard, dgSkip, dgReveal, dgPlaces, dgPool, dgLevel, dgItemId,
    getDg:()=>dg, DG_LEN, DG_LEVELS, DG_NAMES,
    setDg:(o)=>{ if(o.set) dgSet=o.set; if(o.roots) dgRoots=o.roots; if(o.limit!=null) dgLimit=o.limit; },
    getDgSetup:()=>({ set:dgSet, roots:dgRoots, limit:dgLimit, rootPc:dgRootPc }), setDgRootPc:(v)=>{ dgRootPc=v; }, dgPickRoot, DG_LIMITS,
    // levels and Today by level
    LEVELS, LV_JAM_PCT, lvNow, lvPassed, lvPick, lvPlan, lvStepDone, lvStepsDone, lvAllDone, lvStepTxt, lvKey, lvSetsDone, lvOpenRow, lvAfterJam,
    getLvJamFor:()=>lvJamFor, getIvSetup2:()=>({ stage:ivStageNow(), over:ivOver }),
    // improvise within limits
    startLimits:()=>startTrack('limits'), getLm:()=>lm, lmPlay, lmStop, lmHeard, lmAllowed, lmInside, lmRestBar, lmScore, LM_STAGES,
    lmTickNow:(t,c)=>lmTick(t,c), lmDetach:()=>{ if(lm && lm.clock){ removeClock(lm.clock); lm.clock=null; } if(lm){ lm.bars=[]; lm.barN=0; } }, setLmMic:(v)=>{ lmMic.on=!!v; }, setLmStr:(v)=>{ lmStr=v; },
    // echo the phrase
    echoStart, echoToggle, echoHeard, echoTap, echoSkip, echoPhrase, echoPool, echoTonicPcs, getEcho:()=>echo, ECHO_LEN,
    echoListen:()=>{ if(echo){ if(echo.timer){ clearTimeout(echo.timer); echo.timer=null; } echoTryAgain(); } },
    echoNextNow:()=>{ if(echo){ if(echo.timer){ clearTimeout(echo.timer); echo.timer=null; } echoNext(); } },
    setEcho:(o)=>{ if(o.size!=null) echoSize=o.size; if(o.motion) echoMotion=o.motion; if(o.pos!=null) echoPos=o.pos; },
    ffMapStats, ffItemState,
    // improvise over the changes
    ivPlay, ivStop, ivToggle, ivHeard, ivClassify, ivIsTarget, ivBars, getIv:()=>iv,
    ivTickNow:(t,c)=>ivTick(t,c), ivDetach:()=>{ if(iv && iv.clock){ removeClock(iv.clock); iv.clock=null; } if(iv){ iv.changes=[]; iv.bar=0; } }, setIvMic:(v)=>{ ivMic.on=!!v; },
    ivShowNext:()=>{ if(iv){ iv.showNext=true; ivPaintBoard(); } },
    setIv:(o)=>{ if(o.over) ivOver=o.over; if(o.prog!=null) ivProg=o.prog; if(o.target) ivTarget=o.target; if(o.pos!=null) ivPos=o.pos; if(o.labels) ivLabels=o.labels; if(o.hints) ivHints=o.hints; if(o.rest!=null) ivRest=!!o.rest; if(iv) renderImprov(); },
    getIvSetup:()=>({ over:ivOver, target:ivTarget, hints:ivHints, rest:ivRest, pos:ivPos }), IV_STAGES, ivStageNow, ivApplyStage, ivMatchesStage, ivNextChord, ivRestBar, ivScore, ivScalePcs,
    // find the note on the guitar (pitch lock is pure; the mic loop needs a browser)
    startFretFind:()=>startTrack('fretfind'), ffStart, ffStop, ffToggle, ffTap, ffHeard, ffSkip, ffReveal, ffNext, ffTargets, ffItemId, ffBuildQueue, ffNoteName,
    getFx:()=>ffx, FF_LEN, FF_LIMITS,
    setFf:(o)=>{ if(o.mode) ffMode=o.mode; if(o.strings) ffStrings=o.strings.slice(); if(o.notes) ffNotes=o.notes; if(o.limit!=null) ffLimit=o.limit; },
    getFf:()=>({ mode:ffMode, strings:ffStrings.slice(), notes:ffNotes, limit:ffLimit }),
    // ear-training drills
    startEar:(type)=>drillOpen(drillById('ear'), type), earAnswer, earNext, earReplay, exitEar:()=>drillDone(drillById('ear')), getEar:()=>ear,
    earChoices:()=>(ear?ear.cfg.choices():[]), earHeard, earMicOn:()=>earMic.on, earCadence, earPromptSec,
    // chord-change fluency drill
    // rhythm guitar (strumming & comping as one drill)
    startRhythm:()=>drillOpen(drillById('rhythm-guitar')), spPlay, spStop, spToggle, exitRhythm:()=>drillDone(drillById('rhythm-guitar')), getSp:()=>spDrill,
    STRUM_PATTERNS, setSpPattern:(i)=>spSet(()=>{ spIdx=i; }), presetBars, spBars, spSessId:()=>spSessId(),
    setSpOver:(v)=>spSet(()=>{ spOver=v; }), setSpProg:(i)=>spSet(()=>{ spProg=i; }),
    SP_SWINGS, setSpSwing:(i)=>{ spSwing=i; }, setSpAccent:(v)=>{ spAccent=!!v; },
    setSpMute:(v)=>{ spMute=!!v; }, setSpBand:(v)=>{ bassOn=!!v; grooveOn=!!v; },
    spTickNow:(t,c)=>spTick(t,c), SP_CHANGES, SP_STAGES, setSpChange:(i)=>spSet(()=>{ spChange=i; }), getSpChange:()=>spChange, spApplyStage, spUnits,
    // ear levels
    earLevels, earLevel, earPool,
    // drill stages (13-stages.js)
    stageRec, stageAt, stagePick, stageRun, stageScoredPass, getStageProg:()=>stageProg, setStageProg:(v)=>{ stageProg=v; },
    ST_PASS_PCT, ST_PASS_RUNS,
    // song chords by ear
    startSongChords:()=>startTrack('songchords'), getSch:()=>sch, schPick, schNext, schReplay, schStart, schDegrees, schChord, schItemId, schRomanTxt, SCH_STAGES, SCH_LEN,
    // triads on strings
    startTriads:()=>startTrack('triads'), getTs:()=>ts, tsStart, tsStop, tsTap, tsHeard, tsMicFrets, tsSkip, tsNext, tsShapes, tsShapeInv, tsOrder, tsBuildQueue, TS_STAGES, TS_LEN,
    // fretboard run
    startFretRun:()=>startTrack('fretrun'), getRn:()=>rn, rnPlay, rnStop, rnPath, rnBoxUp, rnDiagonal, rnString, rnPair, RN_STAGES, rnScore,
    setRn:(o)=>{ if(o.pos) rnPos=o.pos; if(o.str!=null) rnStr=o.str; }, rnTickNow:(t,c)=>rnTick(t,c),
    // subdivision & timing drill
    startTiming:()=>drillOpen(drillById('timing')), sdToggle, exitTiming:()=>drillDone(drillById('timing')), getSd:()=>sd, SUBDIVS, SD_BEATS, sdPath, sdSequence, SD_SEQS, SD_RAMP_STEP, SD_RAMP_BARS,
    setSdSeq:(i,r)=>{ sdSeq=i; if(r!=null) sdRamp=!!r; },
    setSdSub:(i)=>{ sdSub=i; }, setSdPos:(i)=>{ sdPos=i; }, setSdNotes:(v)=>{ sdNotes=!!v; },
    setSdGroup:(g)=>{ sdGroup=g; }, getSdSetup:()=>({ sub:sdSub, group:sdGroup, notes:sdNotes }), SD_STAGES, SD_GROUPS, sdApplyStage,
    sdTickNow:(t,c)=>sdTick(t,c),
    CAGED_BY_POS, isCAGEDScale,
    setFret:(i)=>{ fretRangeIdx=i; },
    setCapo:(i)=>{ capo=i; }, getCapo:()=>capo,
    // time signature / meter
    METERS, setMeter, curMeter, barBeats, pulseSec, barSec, midPulseSec,
    meterGroupStarts:()=>[...meterGroupStarts()], getMeterIdx:()=>meterIdx,
    // mic tuner: the pitch maths is pure; capture needs a browser (tools/mic-check.js)
    micSupported, micMidiFromHz, micCentsOff, micNearestString,
    micOpen, micClose, micStatus, micPaint, micPaintIdle, getMic:()=>mt, buildTuner, tunerEarShow, tunerEarOpen,
    MT_FFT, MT_CLARITY, MT_IN_TUNE, MT_HZ_LO, MT_HZ_HI, micBand,
    // shared mic layer + onset detection; capture needs a browser (tools/onset-check.js)
    micAcquire, micRelease, micReleaseAll, micLive, micErrKey,
    onsetSupported, scoredNoteCheck, onsetMatch, onsetScore, onsetVerdict, onsetFeel, onsetSelfHeard,
    onOnset, onsetActive, onsetRecent, onsetClear, onsetProcessorSrc,
    ON_REFRACTORY, ON_RATIO, ON_FLOOR, ON_HUMAN_MS, ON_SELF_HITRATE, ON_SELF_MIN_N,
    // latency calibration
    calOffsetSec, calSetMs, calCancel, calMedian, getCalMs:()=>calMs, CAL_MAX_MS, CAL_MIN_HITS,
    calMeasured, setCalKnown:(v)=>{ calKnown=!!v; }, calOffer, calBoxToggle, getCalOpen:()=>calOpen,
    // the shared scored-run layer and its consumers; _set() injects a run, so scoring
    // is driven end to end with no microphone
    scoredRun, SC_TOL_MAX,
    sdScore, spScore,
    // scoring honesty and the fixes around it (v3.0.2)
    pitchLocker, pitchDetectorFor, frameRms, MT_RMS, PL_LOCK_FRAMES, PL_RELEASE_FRAMES, PL_REATTACK,
    scoredSlots, calVerdict, CAL_MAX_MAD, calDevicesChanged, calOutNow,
    getCalOut:()=>calOutMs, setCalOut:(v)=>{ calOutMs=v; }, setCalDevSig:(v)=>{ calDevSig=v; }, setCalStale:(v)=>{ calStale=!!v; }, getCalStale:()=>calStale,
    onsetStart, onsetStop, getOnsetUsers:()=>onsetUsers,
    addClock, removeClock, getBuses:()=>({ backing, cue, fx, sampleBus, bass, groove, leadTarget }), wakeWanted,
    lblSpells, sessCounts, learnerToday, GOAL_MIN_BARS, shortcutKey,
    getKbdOn:()=>kbdOn, setKbdOn:(v)=>{ kbdOn=!!v; },
    // accessibility + onboarding
    applyA11y, showWelcome, dismissWelcome,
    setCbPalette:(v)=>{ cbPalette=!!v; }, setFnShapes:(v)=>{ fnShapes=!!v; }, setWelcomeSeen:(v)=>{ welcomeSeen=!!v; },
    getA11y:()=>({ cbPalette, fnShapes, welcomeSeen }),
    setChQual:(i)=>{ chQual=i; chVoicing=0; }, setChVoicing:(i)=>{ chVoicing=i; },
    setTriad:(set,inv)=>{ trSet=set; trInv=inv; }, setChTriads:(v)=>{ chTriads=!!v; },
    chTriadIdx, triadsOn,
    initAudio:()=>audio(),
    // the band's arrangement and the recordings' readiness (v3.1)
    bandBarPlan, barForm, scheduleBar, FILLS, pickFill, compNotes, measureOnset, swingSlot, swingRatio, grooveAt, GROOVE, shuffleToggle, getShuffle:()=>shuffleOn, deferVoice, noiseAt, COMP_PATTERNS, BASS_LINES, samplesPrewarm, samplesWhenReady,
    getSamplesState:()=>samplesState, getSampleBufs:()=>sampleBufs, getBandBufs:()=>bandBufs,
    bandSampleCount:()=>Object.keys(BAND_SAMPLE_DATA||{}).length, drumPick, drumSample, bassSample, DRUM_LAYERS, getClockCount:()=>clocks.size,
    getSeqClock:()=>seqClock, getLoopClock:()=>loopClock,
    setCtxNow:(t)=>{ if(actx) /** @type {any} */ (actx).currentTime=t; },   // the test harness drives a fake clock
    setGMode, revealFrets,
    state:()=>({ keyRoot, keyLbl, chRoot, chLbl, scIdx, scView, chQual, chVoicing, chTriads, currentTab, currentMode, hView, gMode, ntRoot,
                 loop:!!loopClock, loopMode, seq:!!seqClock, fretRangeIdx, lang, tempo, playSrc, bassOn, grooveOn,
                 toolbarOpen, backingOpen, keySheetOpen, chordSheetOpen, tempoSheetOpen,
                 cbPalette, fnShapes, welcomeSeen })
  };
}
