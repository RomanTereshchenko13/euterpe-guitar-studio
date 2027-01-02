/* ===================== TOOLBAR + PERSISTENCE ===================== */
import { assignLang, lang, t } from '../core/03-i18n.ts';
import { store } from '../platform/04-store.ts';
import {
  ASIDE_TABS, FRET_RANGES, METERS, NOTES, ROOTS, TUNE_HI, TUNE_LO, TUNINGS, assignBackingOpen, tuningOrder,
  assignCapo, assignCbPalette, assignCustomTuning, assignFnShapes, assignFretRangeIdx, assignKbdOn,
  assignKeySheetOpen, assignLefty, assignMeterIdx, assignShapesOpen, assignTempo,
  assignToolbarOpen, assignTuningIdx, assignWelcomeSeen, backingOpen, capo, cbPalette, theme, assignTheme,
  customTuning, devWarn, fnShapes, fretRangeIdx, kbdOn, lefty, meterIdx, mod, shapesOpen, tempo,
  toolbarOpen, tuningIdx, welcomeSeen,
} from '../core/04-constants.ts';
import {
  assignClickVol, assignFxVol, assignGuitarVol, assignMasterVol, clickVol, fxVol, guitarVol,
  masterVol,
} from '../audio/05-audio.ts';
import {
  SEQ_PRESETS, assignBassOn, assignClickOn, assignGrooveOn, assignPlaySrc, assignSeq,
  assignSeqLoopOn, bassOn, clickOn, grooveOn, playSrc, seq, seqLoopOn,
} from '../audio/06-backing.ts';
import { assignShuffleOn, shuffleOn } from '../audio/06-band-arrange.ts';
import {
  QUALITIES, arpPos, assignArpPos, assignChLbl, assignChQual, assignChRoot, assignChTriads,
  assignChVoicing, assignGMode, assignKeyLbl, assignKeyRoot, chLbl, chQual, chRoot, chTriads,
  chVoicing, gMode, keyLbl, keyRoot,
} from '../theory/08-chords.ts';
import {
  STRING_SETS, TRIADS, TRI_TO_QUAL, assignTrInv, assignTrSet, trInv, trSet,
} from '../theory/09-triads.ts';
import { SCALES, assignScIdx, assignScPos, assignScView, scIdx, scPos, scView } from '../theory/10-scales.ts';
import {
  FLAT, NAT, SHARP, assignNtFilter, assignNtRoot, ntFilter, ntRoot,
} from '../theory/11-notes-circle-lang.ts';
import { saveFailed } from './13-backup.ts';
import { assignDrillSeen, drillSeen } from '../practice/13-drill-registry.ts';
import { LEARNER_V, assignLearner, learner, normalizeLearner } from '../practice/13-learner.ts';
import type { StageRec } from '../practice/13-stages.ts';
import { assignStageProg, stageProg } from '../practice/13-stages.ts';
import {
  CAL_MAX_MS, assignCalKnown, assignCalMs, assignCalOutMs, calKnown, calMs, calOutMs,
} from '../practice/14-calibration.ts';
import {
  DG_LIMITS, assignDgLimit, assignDgRootPc, assignDgRoots, assignDgSet, dgLimit, dgRootPc, dgRoots,
  dgSet,
} from '../practice/14-drill-degrees.ts';
import {
  ECHO_SIZES, assignEchoMotion, assignEchoPos, assignEchoSize, echoMotion, echoPos, echoSize,
} from '../practice/14-drill-echo.ts';
import {
  FF_LIMITS, assignFfLimit, assignFfMode, assignFfNotes, assignFfStrings, ffLimit, ffMode, ffNotes,
  ffStrings,
} from '../practice/14-drill-fretfind.ts';
import { assignRnPos, assignRnStr, rnPos, rnStr } from '../practice/14-drill-fretrun.ts';
import {
  IV_MINOR_PRESETS, assignIvHints, assignIvLabels, assignIvOver, assignIvPos, assignIvProg,
  assignIvRest, assignIvTarget, ivHints, ivLabels, ivOver, ivPos, ivProg, ivRest, ivTarget,
} from '../practice/14-drill-improv.ts';
import { assignLmStr, lmStr } from '../practice/14-drill-limits.ts';
import { SP_CHANGES, assignSpChange, spChange } from '../practice/14-drill-rhythm-2-guitar.ts';
import {
  SD_GROUPS, SD_SEQS, assignSdGroup, assignSdRamp, assignSdSeq, sdGroup, sdRamp, sdSeq,
} from '../practice/14-drill-timing.ts';
import { buildTuner } from '../practice/14-mic-tuner.ts';
import { applySheets, paintTempoChip } from '../ui/15-0-strip.ts';
import { assignHView, hView, renderActiveContext } from '../ui/15-1-context.ts';
import { applyA11y, paintPartVolumes } from '../ui/15-5-settings.ts';

export function buildToolbar(): void {
  const tun=document.getElementById('tb-tuning')!;
  tun.innerHTML=tuningOrder().map(i=>{ const tu=TUNINGS[i]; return `<option value="${i}"${i===tuningIdx?' selected':''}>${lang==='en'?tu.en:tu.uk}</option>`; }).join('');
  const fr=document.getElementById('tb-frets')!;
  fr.innerHTML=FRET_RANGES.map((r,i)=>`<option value="${i}"${i===fretRangeIdx?' selected':''}>${r.key?t(r.key):r.label}</option>`).join('');
  const cp=document.getElementById('tb-capo');
  if(cp) cp.innerHTML=Array.from({length:8},(_,i)=>`<option value="${i}"${i===capo?' selected':''}>${i===0?t('capo_off'):i}</option>`).join('');
  const mt=document.getElementById('tb-meter');
  if(mt) mt.innerHTML=METERS.map((m,i)=>`<option value="${i}"${i===meterIdx?' selected':''}>${m.id}</option>`).join('');
  buildCustomTuning(); applyCustomTuningVis();
  const tp=document.getElementById('tb-tempo') as HTMLInputElement; tp.value=String(tempo);
  document.getElementById('tb-bpm')!.textContent=tempo+' BPM';
  const vol=document.getElementById('tb-vol') as HTMLInputElement | null; if(vol) vol.value=String(Math.round(masterVol*100));
  const vv=document.getElementById('tb-vol-val'); if(vv) vv.textContent=Math.round(masterVol*100)+'%';
  paintPartVolumes();
  buildTuner();
  const lb=document.getElementById('tb-lefty')!; lb.classList.toggle('active', lefty); lb.setAttribute('aria-pressed', String(lefty));
  applyA11y();   // keep the accessibility toggles in sync after a rebuild (language switch)
  applySheets();
}
/* ---- tempo: one setter, every readout ----
   The strip's tempo sheet is the one control (slider and ±5 steppers, in Reference and
   drills alike); this clamps to the slider's own range and repaints the chip too. */
export function setTempo(bpm: number): void {
  assignTempo(Math.max(40, Math.min(200, Math.round(bpm))));
  const r=document.getElementById('tb-tempo') as HTMLInputElement | null;  if(r) r.value=String(tempo);
  const b=document.getElementById('tb-bpm');    if(b) b.textContent=tempo+' BPM';
  paintTempoChip();
}
/* custom tuning: six per-string selects (high → low, like the board), shown only for
   the Custom tuning; each option is a MIDI pitch labelled note + octave. */
export function midiLabel(m: number): string { return NOTES[mod(m,12)].replace('#','♯') + (Math.floor(m/12)-1); }
export function buildCustomTuning(): void {
  const host=document.getElementById('tb-custom-strings'); if(!host) return;
  host.innerHTML = customTuning.map((m,i)=>{
    let opts='';
    for(let v=TUNE_HI; v>=TUNE_LO; v--) opts += `<option value="${v}"${v===m?' selected':''}>${midiLabel(v)}</option>`;
    return `<select class="custom-str" data-i="${i}" aria-label="string ${i+1}">${opts}</select>`;
  }).join('');
}
export function applyCustomTuningVis(): void { const g=document.getElementById('tb-custom'); if(g) g.hidden = !TUNINGS[tuningIdx].custom; }
/* the chord-shape card's open/closed state is persisted (shapesOpen) */
export function applyShapesPanel(): void {
  const body=document.getElementById('shapes-body'), tg=document.getElementById('shapes-toggle');
  if(body) body.style.display = shapesOpen ? '' : 'none';
  if(tg){ tg.textContent = shapesOpen ? '−' : '+'; tg.setAttribute('aria-expanded', String(shapesOpen)); }
}
export function applyAsideState(): void {
  const show = ASIDE_TABS.includes(currentTab);
  const aside=document.querySelector<HTMLElement>('.aside');
  if(aside) aside.style.display = show ? '' : 'none';
  // drop the suggester column on tabs that don't use it, so the board takes the width
  const layout=document.querySelector('.layout'); if(layout) layout.classList.toggle('no-aside', !show);
}
/* After a tuning / fret-range / capo / lefty change: the view on screen repaints now,
   the others when they are shown (renderActiveContext). */
export function renderAllBoards(): void { renderActiveContext(); }
/* re-fit the fret cells when the viewport width changes */
if(typeof window!=='undefined'){
  let _rzT: ReturnType<typeof setTimeout> | undefined, _rzW=window.innerWidth;
  window.addEventListener('resize', ()=>{
    if(window.innerWidth===_rzW) return;          // ignore height-only changes (mobile URL bar)
    _rzW=window.innerWidth;
    clearTimeout(_rzT); _rzT=setTimeout(()=>{ renderAllBoards(); }, 150);
  });
}

/* When the header last condensed or expanded: the magnetic neck waits for that
   animation, or its own nudge lands as a second little jump. */
let _hdrToggleAt=0;

/* magnetic neck (phone portrait): when a scroll comes to rest with the sticky neck
   just barely unpinned, settle it back into place. Only within a narrow band, so a
   deliberate scroll up to the controls is never trapped. */
if(typeof window!=='undefined'){
  let _magT: ReturnType<typeof setTimeout> | undefined;
  const magnetNeck=()=>{
    if(window.innerWidth>940 || window.innerHeight<=500) return;   // portrait single-column only (landscape un-pins the neck)
    if(Date.now()-_hdrToggleAt < 400) return;                  // don't nudge over a header condense/expand transition
    const br=document.getElementById('board-region');
    if(!br || br.hidden) return;
    const pin=parseFloat(getComputedStyle(br).top)||0;         // sticky offset (0, or the safe-area inset in a PWA)
    const d=br.getBoundingClientRect().top - pin;              // how far the neck top sits below the pin line
    if(d>1 && d<=64) window.scrollBy({top:d, left:0, behavior:'smooth'});
  };
  window.addEventListener('scroll', ()=>{ clearTimeout(_magT); _magT=setTimeout(magnetNeck, 110); }, {passive:true});
}

/* condensing sticky header (phone): past the brand the header slims (.scrolled) so the
   nav stays reachable, and --hdr-h tracks its live height every frame so the board
   pinned below it follows smoothly. */
if(typeof window!=='undefined'){
  const hdr=document.querySelector('header');
  // A bottom spacer keeps the total page height constant as the header condenses.
  // Without it, shrinking the sticky header shortens the page; near the bottom that
  // clamps scrollY back across the trigger and the header flaps between states.
  let spacer: HTMLDivElement | null=null, baseH=0;
  if(hdr){
    spacer=document.createElement('div');
    spacer.setAttribute('aria-hidden','true');
    spacer.style.cssText='width:100%;height:0;pointer-events:none;';
    document.body.appendChild(spacer);
  }
  const setHdrH=(h?: number)=>{
    if(!hdr) return;
    if(h==null) h=hdr.offsetHeight;                                  // explicit calls (init/resize); the per-frame path passes the size in
    document.documentElement.style.setProperty('--hdr-h', h+'px');   // sticky board offsets below the live header height
    if(spacer) spacer.style.height=Math.max(0, baseH-h)+'px';        // backfill the condensed delta → constant page height
  };
  // Two sentinels at fixed document offsets give hysteresis (condense past ~64px, expand
  // under ~16px), and resizing the header never moves them. baseH is captured at the
  // moment of condensing, while the header is still at its full height.
  if(hdr && typeof IntersectionObserver!=='undefined'){
    const mk=(h: number)=>{ const s=document.createElement('div'); s.setAttribute('aria-hidden','true');
      s.style.cssText='position:absolute;top:0;left:0;width:1px;height:'+h+'px;pointer-events:none;';
      document.body.appendChild(s); return s; };
    new IntersectionObserver(es=>{ if(!es[0].isIntersecting && !hdr.classList.contains('scrolled') && window.innerHeight>500){
      baseH=hdr.offsetHeight; hdr.classList.add('scrolled'); _hdrToggleAt=Date.now(); setHdrH();   // capture the expanded height, then condense (portrait only)
    } }, {threshold:0}).observe(mk(64));
    new IntersectionObserver(es=>{ if(es[0].isIntersecting && hdr.classList.contains('scrolled')){
      hdr.classList.remove('scrolled'); _hdrToggleAt=Date.now();
    } }, {threshold:0}).observe(mk(16));
  }
  window.addEventListener('resize', ()=>{
    // rotating into landscape: expand and reset the spacer, or a portrait condense would
    // leave a phantom gap at the bottom
    if(window.innerHeight<=500 && hdr && hdr.classList.contains('scrolled')){ hdr.classList.remove('scrolled'); _hdrToggleAt=Date.now(); }
    setHdrH();
  });
  // the entry's size, not offsetHeight: reading that would force a reflow every frame
  if(typeof ResizeObserver!=='undefined' && hdr) new ResizeObserver(es=>{
    const box=es[0].borderBoxSize && es[0].borderBoxSize[0];
    setHdrH(box ? box.blockSize : undefined);
  }).observe(hdr);
  if(hdr) baseH=hdr.offsetHeight;   // expanded height at load (recaptured on each condense)
  setHdrH();
}

export const LS_KEY='guitarStudio.v1';
export let currentTab='harmony';
export function assignCurrentTab(v: typeof currentTab): void { currentTab=v; }
// the mode axis, orthogonal to currentTab; a save with no `mode` opens on Reference
export let currentMode='reference';
export function assignCurrentMode(v: typeof currentMode): void { currentMode=v; }
/* ---- what is saved: declared once ----
   One row per saved field: [key in the save, read, get, set]. `read` takes the value
   out of a save, bounds-checked, and returns undefined to keep the default, so a
   tampered or half-written save can't set a value the UI has no state for.
   snapshotState() and loadState() are both derived from this list, and export
   (13-backup.ts) reads the same snapshot, so a backup can't drift from what the browser
   keeps. Adding a saved setting is one row here. Built per call: the tables the checks
   name live in later files. */
/** a save as parsed from JSON: anything at all; each field's reader checks its own key */
export type SaveRaw = Record<string, any>;
/** reads one field out of a save: the checked value, or undefined to keep the default */
type Reader<T> = (v: any, s?: SaveRaw) => T | undefined;
/** one saved field: [key in the save, read, get, set] */
type SavedField = [key: string, read: Reader<unknown>, get: () => unknown, set: (v: any) => void];
/** one chord of the progression: root (pitch class and spelled label), QUALITIES index, bars */
export interface SeqStep { pc: number; lbl: string; qi: number; bars: number }
/* One row of savedFields(). T ties the three together, so the type checker sees that a
   reader can only fill the variable its row is for, with a value of that variable's type. */
function sf<T>(key: string, read: Reader<T>, get: () => T, set: (v: T) => void): SavedField { return [key, read, get, set]; }
const svBool: Reader<boolean> = v => typeof v==='boolean' ? v : undefined;
const svOneOf = <T extends string | number>(...xs: T[]): Reader<T> => v => xs.includes(v) ? v : undefined;
const svInt = (lo: number, hi: number): Reader<number> => v => Number.isInteger(v) && v>=lo && v<=hi ? v : undefined;
const svNum = (lo: number, hi: number): Reader<number> => v => typeof v==='number' && v>=lo && v<=hi ? v : undefined;
const svIdx = (arr: readonly unknown[]): Reader<number> => v => Number.isInteger(v) && arr[v]!==undefined ? v : undefined;
/* A saved note label is data, and goes on screen through innerHTML (the strip's chips, the
   chord box, the progression drawer). Only a real spelling of its own root is taken —
   a letter and up to two ♯ or ♭, naming that pitch class; anything else (an old bug, a
   hand-edited or hostile backup file) falls back to the root's plain spelling, so the
   save still opens on the right root. */
const LBL_RE = /^[A-G](?:#{1,2}|b{1,2})?$/;
const LBL_LETTER: Record<string, number> = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
export function lblSpells(v: unknown, pc: number): v is string {
  if(typeof v!=='string' || !LBL_RE.test(v)) return false;
  const acc=v.slice(1), shift=acc[0]==='#' ? acc.length : -acc.length;
  return mod(LBL_LETTER[v[0]]+shift, 12)===pc;
}
const svLbl = (rootKey: string): Reader<string> => (v, s) => {
  const pc=svInt(0, 11)(s![rootKey]);
  if(typeof v!=='string' || pc===undefined) return undefined;
  return lblSpells(v, pc) ? v : ROOTS[pc];
};
function savedFields(): SavedField[] { return [
  sf('lang',         svOneOf('uk','en'),                    ()=>lang,         v=>{ assignLang(v); }),
  sf('mode',         svOneOf('reference','practice'),       ()=>currentMode,  v=>{ currentMode=v; }),
  // any other tab would open on no panel at all
  sf('tab',          svOneOf('harmony','scales'),           ()=>currentTab,   v=>{ currentTab=v; }),
  sf('tuningIdx',    svIdx(TUNINGS),                        ()=>tuningIdx,    v=>{ assignTuningIdx(v); }),
  sf('customTuning', v=>Array.isArray(v) && v.length===6 && v.every(m=>svInt(TUNE_LO, TUNE_HI)(m)!==undefined) ? v.slice() : undefined,
                                                          ()=>customTuning, v=>{ assignCustomTuning(v); }),
  sf('fretRangeIdx', svIdx(FRET_RANGES),                    ()=>fretRangeIdx, v=>{ assignFretRangeIdx(v); }),
  sf('tempo',        svNum(40, 200),                        ()=>tempo,        v=>{ assignTempo(v); }),
  sf('meterIdx',     svIdx(METERS),                         ()=>meterIdx,     v=>{ assignMeterIdx(v); }),
  sf('masterVol',    svNum(0, 1),                           ()=>masterVol,    v=>{ assignMasterVol(v); }),
  sf('guitarVol',    svNum(0, 1),                           ()=>guitarVol,    v=>{ assignGuitarVol(v); }),
  sf('clickVol',     svNum(0, 1),                           ()=>clickVol,     v=>{ assignClickVol(v); }),
  sf('fxVol',        svNum(0, 1),                           ()=>fxVol,        v=>{ assignFxVol(v); }),
  sf('lefty',        svBool,                                ()=>lefty,        v=>{ assignLefty(v); }),
  // the Settings sheet and the ▶ drawer (the Backing panel it replaced keeps its name)
  sf('toolbarOpen',  svBool,                                ()=>toolbarOpen,  v=>{ assignToolbarOpen(v); }),
  sf('backingOpen',  svBool,                                ()=>backingOpen,  v=>{ assignBackingOpen(v); }),
  sf('shapesOpen',   svBool,                                ()=>shapesOpen,   v=>{ assignShapesOpen(v); }),
  sf('capo',         svInt(0, 11),                          ()=>capo,         v=>{ assignCapo(v); }),
  sf('cbPalette',    svBool,                                ()=>cbPalette,    v=>{ assignCbPalette(v); }),
  sf('theme',        svOneOf('auto','dark','light'),        ()=>theme,        v=>{ assignTheme(v); }),
  sf('fnShapes',     svBool,                                ()=>fnShapes,     v=>{ assignFnShapes(v); }),
  sf('welcomeSeen',  svBool,                                ()=>welcomeSeen,  v=>{ assignWelcomeSeen(v); }),
  // single-key shortcuts (new in v3.0.2; absent = on)
  sf('kbdOn',        svBool,                                ()=>kbdOn,        v=>{ assignKbdOn(v); }),
  // the key keeps the save names it had when it was the only root ('gRoot', 'gRootLbl');
  // a label only means something next to the root it spells
  sf('gRoot',        svInt(0, 11),                          ()=>keyRoot,      v=>{ assignKeyRoot(v); }),
  sf('gRootLbl',     svLbl('gRoot'),
                                                          ()=>keyLbl,       v=>{ assignKeyLbl(v); }),
  sf('chRoot',       svInt(0, 11),                          ()=>chRoot,       v=>{ assignChRoot(v); }),
  sf('chLbl',        svLbl('chRoot'),
                                                          ()=>chLbl,        v=>{ assignChLbl(v); }),
  sf('gMode',        svOneOf('names','deg'),                ()=>gMode,        v=>{ assignGMode(v); }),
  sf('hView',        svOneOf('chords','arp'),               ()=>hView,        v=>{ assignHView(v); }),
  sf('scView',       svOneOf('scale','notes'),              ()=>scView,       v=>{ assignScView(v); }),
  sf('chQual',       svIdx(QUALITIES),                      ()=>chQual,       v=>{ assignChQual(v); }),
  sf('arpPos',       svInt(0, 5),                           ()=>arpPos,       v=>{ assignArpPos(v); }),
  sf('scIdx',        svIdx(SCALES),                         ()=>scIdx,        v=>{ assignScIdx(v); }),
  sf('scPos',        svInt(0, 5),                           ()=>scPos,        v=>{ assignScPos(v); }),
  // clamped again at render against the real list length
  sf('chVoicing',    svInt(0, 5),                           ()=>chVoicing,    v=>{ assignChVoicing(v); }),
  sf('chTriads',     svBool,                                ()=>chTriads,     v=>{ assignChTriads(v); }),
  sf('trSet',        svIdx(STRING_SETS),                    ()=>trSet,        v=>{ assignTrSet(v); }),
  sf('trInv',        svInt(0, 3),                           ()=>trInv,        v=>{ assignTrInv(v); }),
  sf('ntRoot',       v=>v==='' || NAT.includes(v) || SHARP.includes(v) || FLAT.includes(v) ? v : undefined,
                                                          ()=>ntRoot,       v=>{ assignNtRoot(v); }),
  sf('ntFilter',     svOneOf('all','nat'),                  ()=>ntFilter,     v=>{ assignNtFilter(v); }),
  sf('seq',          v=>Array.isArray(v) ? v
                       .filter(st=>st && svInt(0, 11)(st.pc)!==undefined && svIdx(QUALITIES)(st.qi)!==undefined)
                       .map(st=>({pc:st.pc, lbl:(lblSpells(st.lbl, st.pc)?st.lbl:ROOTS[st.pc]), qi:st.qi, bars:([1,2,4].includes(st.bars)?st.bars:1)}))
                       : undefined,                       ()=>seq,          v=>{ assignSeq(v); }),
  sf('seqLoopOn',    svBool,                                ()=>seqLoopOn,    v=>{ assignSeqLoopOn(v); }),
  sf('playSrc',      svOneOf('chord','prog'),               ()=>playSrc,      v=>{ assignPlaySrc(v); }),
  sf('bassOn',       svBool,                                ()=>bassOn,       v=>{ assignBassOn(v); }),
  sf('grooveOn',     svBool,                                ()=>grooveOn,     v=>{ assignGrooveOn(v); }),
  // the band's shuffle feel (new in v3.1 band; absent = straight)
  sf('shuffleOn',    svBool,                                ()=>shuffleOn,    v=>{ assignShuffleOn(v); }),
  // the tempo sheet's "click with ▶" (new in v2.19.0; absent = off)
  sf('clickOn',      svBool,                                ()=>clickOn,      v=>{ assignClickOn(v); }),
  // round-trip latency, bounded by the measurement's own ceiling so a bad save can't skew every score
  sf('calMs',        svNum(0, CAL_MAX_MS),                  ()=>calMs,        v=>{ assignCalMs(v); }),
  sf('calKnown',     svBool,                                ()=>calKnown,     v=>{ assignCalKnown(v); }),
  // the output latency the browser reported when it was measured (new in v3.0.2; absent = not reported)
  sf('calOutMs',     svNum(-1, 2000),                       ()=>calOutMs,     v=>{ assignCalOutMs(v); }),
  // tracks already run once (the first-run hint); rebuilt key by key and bounded
  sf('drillSeen',    v=>{ if(!v || typeof v!=='object' || Array.isArray(v)) return undefined;
                        const out: Record<string, number>={}; let n=0;
                        for(const k of Object.keys(v)){ if(!k.length || k.length>32 || ++n>64) continue; if(v[k]) out[k]=1; }
                        return out; },                    ()=>drillSeen,    v=>{ assignDrillSeen(v); }),
  // the timing drill's sequence and speed trainer (new in v3.1.0)
  sf('sdSeq',        svIdx(SD_SEQS),                        ()=>sdSeq,        v=>{ assignSdSeq(v); }),
  sf('sdRamp',       svBool,                                ()=>sdRamp,       v=>{ assignSdRamp(v); }),
  // degrees on the neck (new in v3.1.0; absent = the defaults)
  sf('dgSet',        svOneOf('grow','chord','all'),         ()=>dgSet,        v=>{ assignDgSet(v); }),
  sf('dgRoots',      svOneOf('low','any'),                  ()=>dgRoots,      v=>{ assignDgRoots(v); }),
  sf('dgLimit',      svIdx(DG_LIMITS),                      ()=>dgLimit,      v=>{ assignDgLimit(v); }),
  // find the note (new in v3.1.0; absent = the defaults)
  sf('ffMode',       svOneOf('string','across'),            ()=>ffMode,       v=>{ assignFfMode(v); }),
  sf('ffStrings',    v=>Array.isArray(v) && v.length===6 && v.every(x=>typeof x==='boolean') && v.some(Boolean) ? v.slice() : undefined,
                                                          ()=>ffStrings,    v=>{ assignFfStrings(v); }),
  sf('ffNotes',      svOneOf('nat','all','key'),            ()=>ffNotes,      v=>{ assignFfNotes(v); }),
  sf('ffLimit',      svIdx(FF_LIMITS),                      ()=>ffLimit,      v=>{ assignFfLimit(v); }),
  // improvise over the changes (new in v3.1.0)
  sf('ivOver',       svOneOf('stage','chord','prog'),       ()=>ivOver,       v=>{ assignIvOver(v); }),
  sf('ivProg',       v=>Number.isInteger(v) && v>=-1 && v<Math.min(SEQ_PRESETS.length, IV_MINOR_PRESETS.length) ? v : undefined, ()=>ivProg, v=>{ assignIvProg(v); }),
  sf('ivTarget',     svOneOf('root','chord','third','guide'), ()=>ivTarget,   v=>{ assignIvTarget(v); }),
  sf('ivPos',        svInt(0, 5),                           ()=>ivPos,        v=>{ assignIvPos(v); }),
  sf('ivLabels',     svOneOf('deg','names'),                ()=>ivLabels,     v=>{ assignIvLabels(v); }),
  sf('ivHints',      svOneOf('all','target','none'),        ()=>ivHints,      v=>{ assignIvHints(v); }),
  sf('ivRest',       svBool,                                ()=>ivRest,       v=>{ assignIvRest(v); }),
  // improvise within limits (new in v3.1.0): the string of the one-string stage
  sf('lmStr',        svInt(0, 5),                           ()=>lmStr,        v=>{ assignLmStr(v); }),
  // echo the phrase (new in v3.1.0)
  sf('echoSize',     svIdx(ECHO_SIZES),                     ()=>echoSize,     v=>{ assignEchoSize(v); }),
  sf('echoMotion',   svOneOf('step','skip'),                ()=>echoMotion,   v=>{ assignEchoMotion(v); }),
  sf('echoPos',      svInt(1, 5),                           ()=>echoPos,      v=>{ assignEchoPos(v); }),
  // the 3.1 exercise set (absent = the defaults): where the degrees' root sits, and each
  // staged drill's stage, rebuilt key by key and bounded
  sf('dgRootPc',     svOneOf('key','any'),                  ()=>dgRootPc,     v=>{ assignDgRootPc(v); }),
  sf('sdGroup',      svOneOf(...SD_GROUPS),                 ()=>sdGroup,      v=>{ assignSdGroup(v); }),
  sf('rnPos',        svInt(1, 5),                           ()=>rnPos,        v=>{ assignRnPos(v); }),
  sf('rnStr',        svInt(0, 5),                           ()=>rnStr,        v=>{ assignRnStr(v); }),
  sf('spChange',     svIdx(SP_CHANGES),                     ()=>spChange,     v=>{ assignSpChange(v); }),
  sf('stageProg',    v=>{ if(!v || typeof v!=='object' || Array.isArray(v)) return undefined;
                        const out: Record<string, StageRec>={}; let n=0;
                        for(const k of Object.keys(v)){
                          const r=v[k];
                          if(!k.length || k.length>32 || ++n>32 || !r || typeof r!=='object') continue;
                          const at=svInt(0, 19)(r.at), ok=svInt(0, 9)(r.ok), top=svInt(0, 20)(r.top);
                          if(at===undefined || ok===undefined || top===undefined) continue;
                          out[k]={ at, ok, top };
                        }
                        return out; },                    ()=>stageProg,    v=>{ assignStageProg(v); })
]; }

/* Old saves, brought up to the current shape before the fields read them. Each rule
   rewrites keys this build reads from keys an older build wrote; tests/compat.js runs
   real saves from past releases through it. */
export function migrateSave(raw: SaveRaw): SaveRaw {
  const s=Object.assign({}, raw);
  if(s.mode==='ear') s.mode='practice';                        // the ear drills moved into Practice
  if(s.tab==='chords') s.tab='harmony';                        // the Chords tab merged into Harmony
  if(s.tab==='notes'){ s.tab='scales'; s.scView='notes'; }     // Notes became a view of Scales
  // the circle became the key picker (PLAN step 8): a save on its tab opens Scales with
  // the key sheet open, where the circle now lives (`keySheet` is read once, never saved)
  if(s.tab==='circle'){ s.tab='scales'; s.keySheet=true; }
  // Triads became a toggle on Chord tones (v2.17.0): a save on the Triads tab or view opens
  // on Chord tones with triads on, on the triad it had picked
  if(s.tab==='triads' || s.hView==='triads'){
    if(s.tab==='triads') s.tab='harmony';
    s.hView='chords'; s.chTriads=true; s.chVoicing=0;
    if(svIdx(TRIADS)(s.trQual)!==undefined) s.chQual=TRI_TO_QUAL[s.trQual];
  }
  // a save from before calKnown with a real latency was measured: don't re-prompt it
  if(typeof s.calKnown!=='boolean') s.calKnown = (svNum(0, CAL_MAX_MS)(s.calMs) as number)>0;
  // a save from before onboarding is a returning visitor: no welcome
  if(typeof s.welcomeSeen!=='boolean') s.welcomeSeen=true;
  // one root was both key and chord until the chord got its own: it starts on the key's
  // tonic, so the save opens on the chord it showed
  if(svInt(0, 11)(s.chRoot)===undefined && svInt(0, 11)(s.gRoot)!==undefined){ s.chRoot=s.gRoot; s.chLbl=s.gRootLbl; }
  return s;
}

/* ---- progress under its own key ----
   The learner model is the one thing clicking around can't rebuild, so it is stored apart
   from the settings: a settings save that throws, or a settings blob that won't parse,
   can't take it along. Older builds kept it inside the settings (`learner`); that copy is
   read until the first save writes this key. */
export const LS_PROGRESS='guitarStudio.progress.v1';
/* A newer app's progress that this build can't read is left alone rather than
   overwritten with an empty model (someone opening an older copy, or a rollback). */
let progressFrozen=false;

function settingsSnapshot(): SaveRaw {
  const o: SaveRaw={};
  savedFields().forEach(([k,,get])=>{ o[k]=get(); });
  return o;
}
/* Everything that is saved, settings and progress, in one object: what export writes
   and import reads. */
export function snapshotState(): SaveRaw { return Object.assign(settingsSnapshot(), { learner }); }

/* Set by an import just before it reloads, so no save can put the old progress back. */
export let saveBlocked=false;
export function assignSaveBlocked(v: typeof saveBlocked): void { saveBlocked=v; }
export function saveState(): void { if(saveBlocked) return;
  let progressSaved=progressFrozen;
  if(!progressFrozen){
    try{ store.write(LS_PROGRESS, JSON.stringify(learner)); progressSaved=true; }
    catch(e){
      // keep the progress with the settings instead, and drop the stale copy so the next
      // load can't prefer it
      devWarn('progress could not be saved under its own key', e);
      try{ store.remove(LS_PROGRESS); }catch(_){ /* the settings copy still loads */ }
    }
  }
  try{
    const s=settingsSnapshot();
    if(!progressSaved) s.learner=learner;
    store.write(LS_KEY, JSON.stringify(s));
  }catch(e){ devWarn('state could not be saved (storage unavailable?)', e); saveFailed(); } }

/* Returns whether there were saved settings (no settings → the first-visit language guess).
   Progress loads either way. */
export function loadState(): boolean {
  let raw: SaveRaw | null=null;
  try{ raw=JSON.parse(store.read(LS_KEY)||'null'); }catch(e){ devWarn('saved settings could not be read; using defaults', e); }
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) raw=null;
  loadProgress(raw);
  if(!raw) return false;
  try{
    const s=migrateSave(raw);
    savedFields().forEach(([k,read,,set])=>{ const v=read(s[k], s); if(v!==undefined) set(v); });
    if(s.keySheet===true) assignKeySheetOpen(true);
  }catch(e){ devWarn('saved state could not be restored; using defaults', e); return false; }
  return true;
}
function loadProgress(settings: SaveRaw | null): void {
  let p: any=null;
  try{ p=JSON.parse(store.read(LS_PROGRESS)||'null'); }catch(e){ devWarn('saved progress could not be read', e); }
  if(!p || typeof p!=='object') p = settings ? settings.learner : null;   // saved by an older build, with the settings
  progressFrozen = !!p && typeof p==='object' && typeof p.v==='number' && p.v>LEARNER_V;
  assignLearner(normalizeLearner(p));   // bounds-checked (garbage → fresh model)
}

/* ---- old share links ----
   Cut in v2.17.0. An old #k=…&t=… link still opens the app: the hash is ignored and
   cleared, so it never pins or breaks anything. */
export function clearOldShareHash(): void {
  if(typeof location==='undefined') return;
  const h=(location.hash||'').replace(/^#/, ''); if(!h) return;
  let p; try{ p=new URLSearchParams(h); }catch(_){ return; }
  if(!p.has('k') && !p.has('t') && !p.has('s')) return;   // not one of ours
  try{ history.replaceState(null, '', location.pathname+location.search); }catch(_){ /* ignore */ }
}
