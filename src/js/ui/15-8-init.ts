/* ===================== INIT: restore, render, restore the tab; the test hook ===================== */
import { APP_VERSION } from '../core/01-version.js';
import { I18N, assignLang, lang } from '../core/03-i18n.ts';
import {
  FRET_HI, FRET_LO, FRET_RANGES, METERS, OPEN_MIDI, TUNE_HI, TUNE_LO, TUNINGS, applyTuning, tuningOrder,
  assignBackingOpen, assignCapo, assignCbPalette, assignTheme, theme, assignChordSheetOpen, assignCustomTuning,
  assignFnShapes, assignFretRangeIdx, assignKbdOn, assignKeySheetOpen, assignTempoSheetOpen,
  assignToolbarOpen, assignTuningIdx, assignWelcomeSeen, backingOpen, barBeats, barSec, beat, capo,
  cbPalette, chordSheetOpen, curMeter, customTuning, diatonicTriads, fnShapes, fretRangeIdx, kbdOn,
  keySheetOpen, meterGroupStarts, meterIdx, midPulseSec, noteTxt, pulseSec, rootParts, setMeter,
  simpleName, spellNote, tempo, tempoSheetOpen, toolbarOpen, tuningMidi, welcomeSeen,
} from '../core/04-constants.ts';
import {
  actx, addClock, audio, backing, bass, clickCount, clocks, cue, deferVoice, fx, groove,
  leadTarget, removeClock, sampleBus, schedAdvance,
} from '../audio/05-audio.ts';
import {
  BAND_SAMPLE_DATA, bandBufs, measureOnset, sampleBufs, samplesPrewarm, samplesState,
  samplesWhenReady,
} from '../audio/05-samples.ts';
import {
  SEQ_PRESETS, applyPreset, assignBassOn, assignGrooveOn, assignSeq, bandActive, bassOn,
  bassToggle, clickOn, clickToggle, drumsToggle, fifthInterval, grooveOn, loopClock, loopMode,
  loopToggle, noiseAt, playSrc, renderSeq, seq, seqAddCurrent, seqClear, seqClock, seqPlay,
  shuffleToggle, stopReferenceTransport, transportActive, wakeWanted,
} from '../audio/06-backing.ts';
import {
  BASS_LINES, COMP_PATTERNS, FILLS, GROOVE, bandBarPlan, barForm, compNotes, grooveAt, pickFill,
  scheduleBar, shuffleOn, swingRatio, swingSlot,
} from '../audio/06-band-arrange.ts';
import { DRUM_LAYERS, bassSample, drumPick, drumSample } from '../audio/06-band-samples.ts';
import {
  boardWidth, cellW, isBoardMode, leftFixed, markScrollables, revealFrets,
} from '../board/07-render-shared.ts';
import {
  QUALITIES, STD_LOW6_MIDI, chordBoxSVG, assignChQual, assignChTriads, assignChVoicing, chLbl, chQual, chRoot,
  chTriads, chVoicing, chordVoicings, currentChordVoicing, currentHarmonyChord, gMode, gripsFor,
  keyCadence, keyDegrees, keyLbl, keyRoot, setChord, setChordQual, voicingMidi,
} from '../theory/08-chords.ts';
import {
  TRIADS, TRI_TO_QUAL, assignTrInv, assignTrSet, chTriadIdx, currentTriadVoicing, triadsOn,
} from '../theory/09-triads.ts';
import {
  CAGED_BY_POS, SCALES, isCAGEDScale, isMajorFamily, scIdx, scView, scalesOverChord, setScale,
  triadQi,
} from '../theory/10-scales.ts';
import {
  COF, applyLang, assignNtRoot, ctxCofMinor, ctxCofSel, ntRoot, renderCofInfo, renderCircle,
} from '../theory/11-notes-circle-lang.ts';
import {
  assignSaveBlocked, clearOldShareHash, currentMode, currentTab, lblSpells, loadState, migrateSave,
  renderAllBoards, saveBlocked, saveState, setTempo, snapshotState,
} from '../state/12-toolbar-state.ts';
import {
  BACKUP_FORMAT, assignSaveFailShown, progressApply, progressFileName, progressParse,
  progressPayload, saveFailed,
} from '../state/13-backup.ts';
import {
  DRILLS, activeDrill, applyDrillCtx, assignDrillSeen, curTrack, drillById, drillDone,
  drillHintToggle, drillKeyChanged, drillMicToggle, drillOpen, drillRunStarted, drillSeen,
  drillSetupToggle, drillTracks, exitAllDrills, quitDrill, refreshDrillsLang, renderDrillSummary,
  sessFamily, sessNs, setCurTrack, showDrillHome, trackById, trackByItems, trackBySess, trackMic,
} from '../practice/13-drill-registry.ts';
import {
  GOAL_MIN_BARS, LEARNER_V, PERF_STALE_DAYS, SESS_MAX, SESS_PER_ID, assignLearner, dueItems,
  itemTop, learner, learnerActivity, learnerBest, learnerReview, learnerStats, learnerToday,
  learnerTrend, newLearner, nextUp, normalizeLearner, recordAttempt, recordSession,
  renderProgressInto, sessCounts, srsInterval, startTrack, trendScore,
} from '../practice/13-learner.ts';
import {
  micAcquire, micErrKey, micLive, micRelease, micReleaseAll, micSupported,
} from '../practice/13-mic.ts';
import {
  PL_LOCK_FRAMES, PL_REATTACK, PL_RELEASE_FRAMES, frameRms, pitchDetectorFor, pitchLocker,
} from '../practice/13-pitch.ts';
import { SC_TOL_MAX, scoredErr, scoredNoteCheck, scoredRun, scoredSlots } from '../practice/13-scored.ts';
import {
  ST_PASS_PCT, ST_PASS_RUNS, assignStageProg, stageAt, stagePick, stageProg, stageRec, stageRun,
  stageScoredPass,
} from '../practice/13-stages.ts';
import {
  CAL_MAX_MAD, CAL_MAX_MS, CAL_MIN_HITS, assignCalDevSig, assignCalKnown, assignCalOutMs,
  assignCalStale, calBoxToggle, calCancel, calDevicesChanged, calMeasured, calMedian, calMs,
  calOffer, calOffsetSec, calOpen, calOutMs, calOutNow, calSetMs, calStale, calVerdict,
} from '../practice/14-calibration.ts';
import {
  DG_LEN, DG_LEVELS, DG_LIMITS, DG_NAMES, assignDgLimit, assignDgRootPc, assignDgRoots,
  assignDgSet, dg, dgHeard, dgItemId, dgLevel, dgLimit, dgNext, dgPickRoot, dgPlaces, dgPool,
  dgReveal, dgRootPc, dgRoots, dgSet, dgSkip, dgStart, dgStop, dgTap,
} from '../practice/14-drill-degrees.ts';
import {
  ear, earAnswer, earCadence, earHeard, earLevel, earLevels, earMic, earNext, earPool,
  earPromptSec, earReplay,
} from '../practice/14-drill-ear.ts';
import {
  ECHO_LEN, assignEchoMotion, assignEchoPos, assignEchoSize, echo, echoHeard, echoNext, echoPhrase,
  echoPool, echoSkip, echoStart, echoTap, echoToggle, echoTonicPcs, echoTryAgain,
} from '../practice/14-drill-echo.ts';
import {
  FF_LEN, FF_LIMITS, assignFfLimit, assignFfMode, assignFfNotes, assignFfStrings, ffBuildQueue,
  ffHeard, ffItemId, ffItemState, ffLimit, ffMapStats, ffMode, ffNext, ffNoteName, ffNotes,
  ffReveal, ffSkip, ffStart, ffStop, ffStrings, ffTap, ffTargets, ffToggle, ffx,
} from '../practice/14-drill-fretfind.ts';
import {
  RN_STAGES, assignRnPos, assignRnStr, rn, rnBoxUp, rnDiagonal, rnPair, rnPath, rnPlay, rnScore,
  rnStop, rnString, rnTick,
} from '../practice/14-drill-fretrun.ts';
import {
  IV_STAGES, assignIvHints, assignIvLabels, assignIvOver, assignIvPos, assignIvProg, assignIvRest,
  assignIvTarget, iv, ivApplyStage, ivBars, ivClassify, ivHeard, ivHints, ivIsTarget,
  ivMatchesStage, ivMic, ivNextChord, ivOver, ivPaintBoard, ivPlay, ivPos, ivRest, ivRestBar,
  ivScalePcs, ivScore, ivStageNow, ivStop, ivTarget, ivTick, ivToggle, renderImprov,
} from '../practice/14-drill-improv.ts';
import {
  LM_STAGES, assignLmStr, lm, lmAllowed, lmHeard, lmInside, lmMic, lmPlay, lmRestBar, lmScore,
  lmStop, lmTick,
} from '../practice/14-drill-limits.ts';
import {
  SP_CHANGES, SP_STAGES, SP_SWINGS, STRUM_PATTERNS, assignSpAccent, assignSpChange, assignSpIdx,
  assignSpMute, assignSpOver, assignSpProg, assignSpSwing, presetBars, spApplyStage, spBars,
  spChange, spDrill, spPlay, spScore, spSessId, spSet, spStop, spTick, spToggle, spUnits,
} from '../practice/14-drill-rhythm-2-guitar.ts';
import {
  SCH_LEN, SCH_STAGES, sch, schChord, schDegrees, schItemId, schNext, schPick, schReplay,
  schRomanTxt, schStart,
} from '../practice/14-drill-songchords.ts';
import {
  SD_BEATS, SD_GROUPS, SD_RAMP_BARS, SD_RAMP_STEP, SD_SEQS, SD_STAGES, SUBDIVS, assignSdGroup,
  assignSdNotes, assignSdPos, assignSdRamp, assignSdSeq, assignSdSub, sd, sdApplyStage, sdGroup,
  sdNotes, sdPath, sdScore, sdSequence, sdSub, sdTick, sdToggle,
} from '../practice/14-drill-timing.ts';
import {
  TS_LEN, TS_STAGES, ts, tsBuildQueue, tsHeard, tsMicFrets, tsNext, tsOrder, tsShapeInv, tsShapes,
  tsSkip, tsStart, tsStop, tsTap,
} from '../practice/14-drill-triads.ts';
import {
  LEVELS, LV_JAM_PCT, assignLvJamFor, lvAfterJam, lvAllDone, lvJamFor, lvKey, lvNow, lvOpenRow,
  lvPassed, lvPick, lvPlan, lvSetsDone, lvStepDone, lvStepTxt, lvStepsDone,
} from '../practice/14-levels.ts';
import {
  MT_CLARITY, MT_FFT, MT_HZ_HI, MT_HZ_LO, MT_IN_TUNE, MT_RMS, buildTuner, micBand, micCentsOff, micDirection,
  micClose, micMidiFromHz, micNearestString, micOpen, micPaint, micPaintIdle, micStatus, mt,
  tunerEarOpen, tunerEarShow,
} from '../practice/14-mic-tuner.ts';
import {
  ON_FLOOR, ON_HUMAN_MS, ON_RATIO, ON_REFRACTORY, ON_SELF_HITRATE, ON_SELF_MIN_N, onOnset,
  onsetActive, onsetClear, onsetFeel, onsetMatch, onsetProcessorSrc, onsetRecent, onsetScore,
  onsetSelfHeard, onsetStart, onsetStop, onsetSupported, onsetUsers, onsetVerdict,
} from '../practice/14-onset.ts';
import {
  chipOffered, closeSheets, placeStrip, renderStrip, setPlaySrc, sheetShown, stripPlay,
  toggleSheet,
} from './15-0-strip.ts';
import {
  applyBoardRegion, hView, paintDrillCards, playCadence, renderNextUp, renderPractice, setGMode,
  setHView, setKey, setScView,
} from './15-1-context.ts';
import { SEAM_TRACKS, navTo, selectTab, setMode } from './15-3-nav.ts';
import { applyAudioAvailability, refPlayToggle } from './15-4-play.ts';
import { applyA11y, applyTheme, resolvedTheme } from './15-5-settings.ts';
import { dismissWelcome, showWelcome } from './15-6-modals.ts';
import { shortcutKey } from './15-7-shortcuts.ts';

/* ---- init: restore saved state, apply tuning, render, restore tab ---- */
const hadState = loadState();
if(!hadState){
  // First visit: Ukrainian if the browser asks for it, English otherwise; the EN/UK
  // toggle takes over from the next visit on.
  try{ const nav=(navigator.languages&&navigator.languages[0])||navigator.language||''; assignLang(/^uk\b/i.test(nav) ? 'uk' : 'en'); }catch(_){ /* keep the 'uk' default */ }
}
// On a phone the sheets are overlays over the page, so a sheet left open last time
// would greet the next visit with the page covered: start with them shut there.
try{ if(window.matchMedia && window.matchMedia('(max-width: 940px)').matches){ assignToolbarOpen(false); assignBackingOpen(false); assignKeySheetOpen(false); assignChordSheetOpen(false); assignTempoSheetOpen(false); } }catch(_){ /* no matchMedia: keep what was saved */ }
assignNtRoot(keyLbl);   // Notes follows the shared root from the first paint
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
    const go=(e.target as Element).closest<HTMLElement>('[data-lvgo]');
    if(go){ lvPick(lvNow()+(+go.dataset.lvgo!)); renderPractice(); return; }
    const card=(e.target as Element).closest<HTMLElement>('[data-track]');
    if(card && card.dataset.lv) lvOpenRow(card.dataset.lv);
    else if(card){ assignLvJamFor(null); startTrack(card.dataset.track!); }
    applyDrillCtx();
  }); }
/* the drill header's own controls. The mic goes to the running drill: each scored
   drill has its own tier semantics. */
{ const wire=(id: string,fn: () => void)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
  wire('drill-ctx-setup', drillSetupToggle);
  wire('drill-ctx-help',  drillHintToggle);
  wire('drill-ctx-mic',   drillMicToggle);
  wire('drill-ctx-cal',   calBoxToggle); }
clearOldShareHash();
document.getElementById('app-ver')!.textContent = 'v' + APP_VERSION;
// only a genuinely first visit leaves welcomeSeen false (see loadState)
if(!welcomeSeen) showWelcome();

/* ---- test introspection hook ----
   Built ONLY when a harness sets window.__GS_ALLOW_TEST__ before load, so production
   carries none of it. Never set this flag in the shipped app. */
if (typeof window!=='undefined' && window.__GS_ALLOW_TEST__) {
  /* the harness hands these setters whatever a test needs, so they take `any` */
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
    TUNINGS, tuningOrder, applyTuning, tuningMidi, TUNE_LO, TUNE_HI,
    getOpenMidi:()=>OPEN_MIDI.slice(), getCustomTuning:()=>customTuning.slice(),
    setCustomTuning:(arr: any)=>{ assignCustomTuning(arr.slice()); }, setTuningIdx:(i: any)=>{ assignTuningIdx(i); applyTuning(); },
    // learner review + activity
    learnerReview, learnerActivity, nextUp, renderNextUp,
    clearOldShareHash,
    // drill registry
    DRILLS, activeDrill, showDrillHome, drillOpen, drillDone, drillById, renderDrillSummary, exitAllDrills, refreshDrillsLang, drillKeyChanged, applyDrillCtx,
    // one drill shell
    drillSetupToggle, drillHintToggle, drillMicToggle, drillRunStarted, setCurTrack, quitDrill,
    getCurTrack:()=>curTrack, getDrillSeen:()=>drillSeen, setDrillSeen:(o: any)=>{ assignDrillSeen(o||{}); },
    // the practice model
    drillTracks, trackById, trackBySess, trackByItems, sessNs, startTrack, learnerTrend, learnerBest, scoredErr,
    // the seams
    SEAM_TRACKS,
    // progress narrative + card badges
    trackMic, paintDrillCards, renderProgressInto, renderPractice, trendScore, sessFamily,
    navTo, selectTab, setMode, setHView, setScView, isBoardMode, loopToggle, seqPlay, seqAddCurrent, applyPreset, setChord, seqClear,
    getSeq:()=>seq, setSeq:(a: any)=>{ assignSeq(a); renderSeq(); },
    // shell
    setTempo, getTempo:()=>tempo, stopReferenceTransport, transportActive, applyBoardRegion,
    renderAllBoards,
    // learner model
    recordAttempt, itemTop, dueItems, recordSession, learnerStats, srsInterval, normalizeLearner,
    getLearner:()=>learner, resetLearner:()=>{ assignLearner(newLearner()); }, LEARNER_V,
    setLearner:(l: any)=>{ assignLearner(l); }, SESS_PER_ID, SESS_MAX, PERF_STALE_DAYS,
    // progress backup
    saveState, loadState, snapshotState, migrateSave, progressPayload, progressParse, progressApply, progressFileName, saveFailed,
    BACKUP_FORMAT, getSaveBlocked:()=>saveBlocked, setSaveBlocked:(v: any)=>{ assignSaveBlocked(!!v); },
    resetSaveFailShown:()=>{ assignSaveFailShown(false); },
    // the drills, opened and closed through the registry (drillOpen / drillDone)
    // note-naming drill
    // degrees on the neck
    startDegrees:()=>startTrack('degfind'), dgStart, dgNext, dgStop, dgTap, dgHeard, dgSkip, dgReveal, dgPlaces, dgPool, dgLevel, dgItemId,
    getDg:()=>dg, DG_LEN, DG_LEVELS, DG_NAMES,
    setDg:(o: any)=>{ if(o.set) assignDgSet(o.set); if(o.roots) assignDgRoots(o.roots); if(o.limit!=null) assignDgLimit(o.limit); },
    getDgSetup:()=>({ set:dgSet, roots:dgRoots, limit:dgLimit, rootPc:dgRootPc }), setDgRootPc:(v: any)=>{ assignDgRootPc(v); }, dgPickRoot, DG_LIMITS,
    // levels and Today by level
    LEVELS, LV_JAM_PCT, lvNow, lvPassed, lvPick, lvPlan, lvStepDone, lvStepsDone, lvAllDone, lvStepTxt, lvKey, lvSetsDone, lvOpenRow, lvAfterJam,
    getLvJamFor:()=>lvJamFor, getIvSetup2:()=>({ stage:ivStageNow(), over:ivOver }),
    // improvise within limits
    startLimits:()=>startTrack('limits'), getLm:()=>lm, lmPlay, lmStop, lmHeard, lmAllowed, lmInside, lmRestBar, lmScore, LM_STAGES,
    lmTickNow:(t: any,c: any)=>lmTick(t,c), lmDetach:()=>{ if(lm && lm.clock){ removeClock(lm.clock); lm.clock=null; } if(lm){ lm.bars=[]; lm.barN=0; } }, setLmMic:(v: any)=>{ lmMic.on=!!v; }, setLmStr:(v: any)=>{ assignLmStr(v); },
    // echo the phrase
    echoStart, echoToggle, echoHeard, echoTap, echoSkip, echoPhrase, echoPool, echoTonicPcs, getEcho:()=>echo, ECHO_LEN,
    echoListen:()=>{ if(echo){ if(echo.timer){ clearTimeout(echo.timer); echo.timer=null; } echoTryAgain(); } },
    echoNextNow:()=>{ if(echo){ if(echo.timer){ clearTimeout(echo.timer); echo.timer=null; } echoNext(); } },
    setEcho:(o: any)=>{ if(o.size!=null) assignEchoSize(o.size); if(o.motion) assignEchoMotion(o.motion); if(o.pos!=null) assignEchoPos(o.pos); },
    ffMapStats, ffItemState,
    // improvise over the changes
    ivPlay, ivStop, ivToggle, ivHeard, ivClassify, ivIsTarget, ivBars, getIv:()=>iv,
    ivTickNow:(t: any,c: any)=>ivTick(t,c), ivDetach:()=>{ if(iv && iv.clock){ removeClock(iv.clock); iv.clock=null; } if(iv){ iv.changes=[]; iv.bar=0; } }, setIvMic:(v: any)=>{ ivMic.on=!!v; },
    ivShowNext:()=>{ if(iv){ iv.showNext=true; ivPaintBoard(); } },
    setIv:(o: any)=>{ if(o.over) assignIvOver(o.over); if(o.prog!=null) assignIvProg(o.prog); if(o.target) assignIvTarget(o.target); if(o.pos!=null) assignIvPos(o.pos); if(o.labels) assignIvLabels(o.labels); if(o.hints) assignIvHints(o.hints); if(o.rest!=null) assignIvRest(!!o.rest); if(iv) renderImprov(); },
    getIvSetup:()=>({ over:ivOver, target:ivTarget, hints:ivHints, rest:ivRest, pos:ivPos }), IV_STAGES, ivStageNow, ivApplyStage, ivMatchesStage, ivNextChord, ivRestBar, ivScore, ivScalePcs,
    // find the note on the guitar (pitch lock is pure; the mic loop needs a browser)
    startFretFind:()=>startTrack('fretfind'), ffStart, ffStop, ffToggle, ffTap, ffHeard, ffSkip, ffReveal, ffNext, ffTargets, ffItemId, ffBuildQueue, ffNoteName,
    getFx:()=>ffx, FF_LEN, FF_LIMITS,
    setFf:(o: any)=>{ if(o.mode) assignFfMode(o.mode); if(o.strings) assignFfStrings(o.strings.slice()); if(o.notes) assignFfNotes(o.notes); if(o.limit!=null) assignFfLimit(o.limit); },
    getFf:()=>({ mode:ffMode, strings:ffStrings.slice(), notes:ffNotes, limit:ffLimit }),
    // ear-training drills
    startEar:(type: any)=>drillOpen(drillById('ear'), type), earAnswer, earNext, earReplay, exitEar:()=>drillDone(drillById('ear')), getEar:()=>ear,
    earChoices:()=>(ear?ear.cfg.choices():[]), earHeard, earMicOn:()=>earMic.on, earCadence, earPromptSec,
    // chord-change fluency drill
    // rhythm guitar (strumming & comping as one drill)
    startRhythm:()=>drillOpen(drillById('rhythm-guitar')), spPlay, spStop, spToggle, exitRhythm:()=>drillDone(drillById('rhythm-guitar')), getSp:()=>spDrill,
    STRUM_PATTERNS, setSpPattern:(i: any)=>spSet(()=>{ assignSpIdx(i); }), presetBars, spBars, spSessId:()=>spSessId(),
    setSpOver:(v: any)=>spSet(()=>{ assignSpOver(v); }), setSpProg:(i: any)=>spSet(()=>{ assignSpProg(i); }),
    SP_SWINGS, setSpSwing:(i: any)=>{ assignSpSwing(i); }, setSpAccent:(v: any)=>{ assignSpAccent(!!v); },
    setSpMute:(v: any)=>{ assignSpMute(!!v); }, setSpBand:(v: any)=>{ assignBassOn(!!v); assignGrooveOn(!!v); },
    spTickNow:(t: any,c: any)=>spTick(t,c), SP_CHANGES, SP_STAGES, setSpChange:(i: any)=>spSet(()=>{ assignSpChange(i); }), getSpChange:()=>spChange, spApplyStage, spUnits,
    // ear levels
    earLevels, earLevel, earPool,
    // drill stages (13-stages.ts)
    stageRec, stageAt, stagePick, stageRun, stageScoredPass, getStageProg:()=>stageProg, setStageProg:(v: any)=>{ assignStageProg(v); },
    ST_PASS_PCT, ST_PASS_RUNS,
    // song chords by ear
    startSongChords:()=>startTrack('songchords'), getSch:()=>sch, schPick, schNext, schReplay, schStart, schDegrees, schChord, schItemId, schRomanTxt, SCH_STAGES, SCH_LEN,
    // triads on strings
    startTriads:()=>startTrack('triads'), getTs:()=>ts, tsStart, tsStop, tsTap, tsHeard, tsMicFrets, tsSkip, tsNext, tsShapes, tsShapeInv, tsOrder, tsBuildQueue, TS_STAGES, TS_LEN,
    // fretboard run
    startFretRun:()=>startTrack('fretrun'), getRn:()=>rn, rnPlay, rnStop, rnPath, rnBoxUp, rnDiagonal, rnString, rnPair, RN_STAGES, rnScore,
    setRn:(o: any)=>{ if(o.pos) assignRnPos(o.pos); if(o.str!=null) assignRnStr(o.str); }, rnTickNow:(t: any,c: any)=>rnTick(t,c),
    // subdivision & timing drill
    startTiming:()=>drillOpen(drillById('timing')), sdToggle, exitTiming:()=>drillDone(drillById('timing')), getSd:()=>sd, SUBDIVS, SD_BEATS, sdPath, sdSequence, SD_SEQS, SD_RAMP_STEP, SD_RAMP_BARS,
    setSdSeq:(i: any,r: any)=>{ assignSdSeq(i); if(r!=null) assignSdRamp(!!r); },
    setSdSub:(i: any)=>{ assignSdSub(i); }, setSdPos:(i: any)=>{ assignSdPos(i); }, setSdNotes:(v: any)=>{ assignSdNotes(!!v); },
    setSdGroup:(g: any)=>{ assignSdGroup(g); }, getSdSetup:()=>({ sub:sdSub, group:sdGroup, notes:sdNotes }), SD_STAGES, SD_GROUPS, sdApplyStage,
    sdTickNow:(t: any,c: any)=>sdTick(t,c),
    CAGED_BY_POS, isCAGEDScale,
    setFret:(i: any)=>{ assignFretRangeIdx(i); },
    setCapo:(i: any)=>{ assignCapo(i); }, getCapo:()=>capo,
    // time signature / meter
    METERS, setMeter, curMeter, barBeats, pulseSec, barSec, midPulseSec,
    meterGroupStarts:()=>[...meterGroupStarts()], getMeterIdx:()=>meterIdx,
    // mic tuner: the pitch maths is pure; capture needs a browser (tools/mic-check.js)
    micSupported, micMidiFromHz, micCentsOff, micNearestString,
    micOpen, micClose, micStatus, micPaint, micPaintIdle, getMic:()=>mt, buildTuner, tunerEarShow, tunerEarOpen, micDirection,
    MT_FFT, MT_CLARITY, MT_IN_TUNE, MT_HZ_LO, MT_HZ_HI, micBand,
    // shared mic layer + onset detection; capture needs a browser (tools/onset-check.js)
    micAcquire, micRelease, micReleaseAll, micLive, micErrKey,
    onsetSupported, scoredNoteCheck, onsetMatch, onsetScore, onsetVerdict, onsetFeel, onsetSelfHeard,
    onOnset, onsetActive, onsetRecent, onsetClear, onsetProcessorSrc,
    ON_REFRACTORY, ON_RATIO, ON_FLOOR, ON_HUMAN_MS, ON_SELF_HITRATE, ON_SELF_MIN_N,
    // latency calibration
    calOffsetSec, calSetMs, calCancel, calMedian, getCalMs:()=>calMs, CAL_MAX_MS, CAL_MIN_HITS,
    calMeasured, setCalKnown:(v: any)=>{ assignCalKnown(!!v); }, calOffer, calBoxToggle, getCalOpen:()=>calOpen,
    // the shared scored-run layer and its consumers; _set() injects a run, so scoring
    // is driven end to end with no microphone
    scoredRun, SC_TOL_MAX,
    sdScore, spScore,
    // scoring honesty and the fixes around it (v3.0.2)
    pitchLocker, pitchDetectorFor, frameRms, MT_RMS, PL_LOCK_FRAMES, PL_RELEASE_FRAMES, PL_REATTACK,
    scoredSlots, calVerdict, CAL_MAX_MAD, calDevicesChanged, calOutNow,
    getCalOut:()=>calOutMs, setCalOut:(v: any)=>{ assignCalOutMs(v); }, setCalDevSig:(v: any)=>{ assignCalDevSig(v); }, setCalStale:(v: any)=>{ assignCalStale(!!v); }, getCalStale:()=>calStale,
    onsetStart, onsetStop, getOnsetUsers:()=>onsetUsers,
    addClock, removeClock, getBuses:()=>({ backing, cue, fx, sampleBus, bass, groove, leadTarget }), wakeWanted,
    lblSpells, sessCounts, learnerToday, GOAL_MIN_BARS, shortcutKey,
    getKbdOn:()=>kbdOn, setKbdOn:(v: any)=>{ assignKbdOn(!!v); },
    // accessibility + onboarding
    applyA11y, showWelcome, dismissWelcome,
    setCbPalette:(v: any)=>{ assignCbPalette(!!v); }, setFnShapes:(v: any)=>{ assignFnShapes(!!v); }, setWelcomeSeen:(v: any)=>{ assignWelcomeSeen(!!v); },
    getA11y:()=>({ cbPalette, fnShapes, welcomeSeen }),
    chordBoxSVG, renderCircle, applyTheme, resolvedTheme, getTheme:()=>theme, setTheme:(v: any)=>{ assignTheme(v); },
    setChQual:(i: any)=>{ assignChQual(i); assignChVoicing(0); }, setChVoicing:(i: any)=>{ assignChVoicing(i); },
    setTriad:(set: any,inv: any)=>{ assignTrSet(set); assignTrInv(inv); }, setChTriads:(v: any)=>{ assignChTriads(!!v); },
    chTriadIdx, triadsOn,
    initAudio:()=>audio(),
    // the band's arrangement and the recordings' readiness (v3.1)
    bandBarPlan, barForm, scheduleBar, FILLS, pickFill, compNotes, measureOnset, swingSlot, swingRatio, grooveAt, GROOVE, shuffleToggle, getShuffle:()=>shuffleOn, deferVoice, noiseAt, COMP_PATTERNS, BASS_LINES, samplesPrewarm, samplesWhenReady,
    getSamplesState:()=>samplesState, getSampleBufs:()=>sampleBufs, getBandBufs:()=>bandBufs,
    bandSampleCount:()=>Object.keys(BAND_SAMPLE_DATA||{}).length, drumPick, drumSample, bassSample, DRUM_LAYERS, getClockCount:()=>clocks.size,
    getSeqClock:()=>seqClock, getLoopClock:()=>loopClock,
    setCtxNow:(t: any)=>{ if(actx) (actx as any).currentTime=t; },   // the test harness drives a fake clock
    setGMode, revealFrets,
    state:()=>({ keyRoot, keyLbl, chRoot, chLbl, scIdx, scView, chQual, chVoicing, chTriads, currentTab, currentMode, hView, gMode, ntRoot,
                 loop:!!loopClock, loopMode, seq:!!seqClock, fretRangeIdx, lang, tempo, playSrc, bassOn, grooveOn,
                 toolbarOpen, backingOpen, keySheetOpen, chordSheetOpen, tempoSheetOpen,
                 cbPalette, fnShapes, welcomeSeen })
  };
}
