/* ===================== Drill: improvise within limits =====================
   Making music out of almost nothing: the band vamps on the key's tonic chord and you
   improvise with one note, then two, then three, then one string. With so little to
   choose from, the choices left are the ones that make a phrase — rhythm, length,
   where you start and where you stop — and the rests between phrases.

   With the mic on it hears every note: a note inside the limit lights up, one outside it
   shows red. A run is scored on two things together, both of which the skill needs:
   the share of notes inside the limit, and the share of play bars you actually played
   in (a limit kept by not playing is not improvising). On the stages with rests a note
   in a rest bar is counted too, and keeps the run from passing.

   Stages (13-stages.ts): one note (the root) with rests · two notes (root and 5th) with
   rests · three notes (the tonic triad) · one string (the key's pentatonic along it).
   A stage counts a mic run of 8+ play bars at ST_PASS_PCT, two in a row. */
import { t } from '../core/03-i18n.ts';
import { NOTES, OPEN_MIDI, barBeats, mod, noteTxt, pulseSec, simpleName } from '../core/04-constants.ts';
import type { ClockSpec } from '../audio/05-audio.ts';
import { addClock, audio, clearVisualQ, enqueueVisual, removeClock } from '../audio/05-audio.ts';
import { seqStop, stopLoop } from '../audio/06-backing.ts';
import { makeDot, renderBoard, renderNums, segButtons, withFretsFor } from '../board/07-render-shared.ts';
import { gripsFor, keyLbl, keyRoot, labClass } from '../theory/08-chords.ts';
import { isMajorFamily, scIdx } from '../theory/10-scales.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { applyDrillCtx, drillRecord, drillRunStarted, registerDrill } from './13-drill-registry.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { ST_PASS_PCT, renderStageRow, stageAt, stageRun } from './13-stages.ts';
import { calMeasured, calOffsetSec } from './14-calibration.ts';
import { DG_NAMES, degTxt } from './14-drill-degrees.ts';
import { IV_LOCK_LAT, IV_MIN_CHANGES, ivBand, ivChordName } from './14-drill-improv.ts';


const LM_STAGE_BARS = 8;        // play bars a run needs to count toward a stage
const LM_FLASH_MS = 650;
const LM_STR_SPAN = 15;         // frets above the open string that count as "this string"
interface LmStage { id: string; degs: (number | '3')[] | 'penta'; rest: boolean; string?: boolean }
/** one bar of a run: when it starts, whether it is a rest bar, whether you played in it */
interface LmBar { t: number; rest: boolean; played: boolean }
interface LmScore { plays: number; played: number; notes: number; inN: number; inPct: number; keepPct: number; restNoise: number; pct: number; short?: boolean }
interface LmRun {
  playing: boolean; clock: ClockSpec | null; pulse: number; barN: number; bars: LmBar[]; notes: number; inN: number;
  restNoise: number; lastRun: LmScore | null; fresh: boolean; grips: number[][] | null;
}
type LmKind = 'in' | 'out' | 'rest';
export const LM_STAGES: LmStage[] = [
  { id:'one',    degs:[0],       rest:true },
  { id:'two',    degs:[0,7],     rest:true },
  { id:'three',  degs:[0,'3',7], rest:false },
  { id:'string', degs:'penta',   rest:false, string:true },
];

// saved
export let lmStr = 2;                  // the string of the one-string stage (board row; 2 = G)
export function assignLmStr(v: typeof lmStr): void { lmStr=v; }

export let lm: LmRun | null = null;
export const lmMic: DrillMic = { on:false, live:null, starting:false, locker:null };

function lmStageNow(): number { return stageAt('limits', LM_STAGES.length); }
function lmStage(): LmStage { return LM_STAGES[lmStageNow()]; }
export function lmStageName(st: LmStage): string { return t('lm_st_'+st.id); }
/* the key's tonic chord, the vamp's one chord */
function lmChord(): { pc: number; qi: number; lbl: string } {
  const maj=isMajorFamily(scIdx);
  return { pc:keyRoot, qi:maj ? 0 : 1, lbl:keyLbl };
}
/* the pitch classes inside the limit, with their degree labels */
export function lmAllowed(): Record<number, string> {
  const st=lmStage(), maj=isMajorFamily(scIdx);
  const steps = st.degs==='penta' ? (maj ? [0,2,4,7,9] : [0,3,5,7,10]) : st.degs.map(d=>d==='3' ? (maj ? 4 : 3) : d);
  const out: Record<number, string>={};
  steps.forEach(x=>{ out[mod(keyRoot+x,12)]=degTxt(DG_NAMES[x]); });
  return out;
}
/* is a heard note inside the limit? on the one-string stage it must also be playable on
   that string (the mic cannot see strings; the pitch range is what it can check) */
export function lmInside(midi: number): boolean {
  const pc=mod(midi,12);
  if(!(pc in lmAllowed())) return false;
  if(lmStage().string){ const o=OPEN_MIDI[lmStr]; return midi>=o && midi<=o+LM_STR_SPAN; }
  return true;
}
export function lmRestBar(n: number): boolean { return lmStage().rest && Math.floor(n/2)%2===1; }
export function lmScore(): LmScore {
  const run=lm!;
  const plays=run.bars.filter(b=>!b.rest), played=plays.filter(b=>b.played).length;
  const inPct = run.notes ? Math.round(run.inN/run.notes*100) : 0;
  const keepPct = plays.length ? Math.round(played/plays.length*100) : 0;
  return { plays:plays.length, played, notes:run.notes, inN:run.inN, inPct, keepPct, restNoise:run.restNoise,
           pct: Math.min(inPct, keepPct) };
}

/* ---- lifecycle ---- */
function beginLimits(): void {
  lm={ playing:false, clock:null, pulse:-1, barN:0, bars:[], notes:0, inN:0, restNoise:0, lastRun:null, fresh:false, grips:null };
  renderLimits();
}
function endLimits(): void { lmStop(); lmMicStop(); lm=null; }
function lmToggle(): void { if(lm && lm.playing) lmStop(); else lmPlay(); }
export function lmPlay(): void {
  if(!lm || lm.playing) return;
  audio();
  stopLoop(); seqStop();
  drillRunStarted();
  Object.assign(lm, { playing:true, pulse:-1, barN:0, bars:[], notes:0, inN:0, restNoise:0, lastRun:null, fresh:false });
  lm.clock={ interval:()=>pulseSec(), tick:(time,count)=>lmTick(time,count) };
  addClock(lm.clock);
  renderLimits();
}
export function lmStop(): void {
  if(!lm || !lm.playing) return;
  if(lm.clock){ removeClock(lm.clock); lm.clock=null; }
  clearVisualQ();
  lm.playing=false; lm.pulse=-1;
  const sc=lmScore();
  if(lmMic.on && sc.plays>=IV_MIN_CHANGES){
    drillRecord('limits:'+lmStage().id, sc.pct);
    lm.lastRun=sc;
    if(sc.plays>=LM_STAGE_BARS){
      const pass = sc.pct>=ST_PASS_PCT && !(lmStage().rest && sc.restNoise>0);
      lm.fresh = stageRun('limits', pass, LM_STAGES.length)==='up';
      saveState();
    }
  } else lm.lastRun = lmMic.on && sc.plays ? Object.assign({ short:true }, sc) : null;
  lm.barN=0;
  renderLimits();
}
function lmMidis(): number[] { const run=lm!; if(!run.grips) run.grips=gripsFor([lmChord()]); return run.grips[0] || []; }
export function lmTick(time: number, count: number): void {
  if(!lm) return;
  const n=barBeats(), pulse=count%n;
  if(pulse===0 && count>0) lm.barN++;
  lm.pulse=pulse;
  const rest=lmRestBar(lm.barN);
  if(pulse===0) lm.bars.push({ t:time, rest, played:false });
  ivBand(time, pulse, n, lmChord(), lmMidis, lmMic.on);
  enqueueVisual(time, ()=>{ if(lm) lmPaintPhase(pulse, rest); });
}
/* the bar a note heard at audio time tt falls in */
function lmBarAt(tt: number): LmBar | null { let b: LmBar | null=null; for(const x of lm!.bars){ if(x.t<=tt) b=x; else break; } return b; }

/* ---- the mic ---- */
function lmMicToggle(): void { if(lmMic.on) lmMicStop(); else lmMicStart(); if(lm) renderLimits(); }
function lmMicStart(): void {
  if(lmMic.on || lmMic.starting) return;
  lmMic.on=true; lmMic.starting=true;
  lmStatus('mic_asking');
  const locker=pitchLocker(m=>lmHeard(m));
  lmMic.locker=locker;
  pitchListen(m=>locker.feed(m)).then(r=>{
    lmMic.starting=false;
    if(!lmMic.on || !lm || lmMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ lmMic.on=false; lmMic.locker=null; lmStatus(r.key); renderLimits(); return; }
    lmMic.live=r; lmStatus(null); renderLimits();
  });
}
function lmMicStop(): void {
  lmMic.on=false; lmMic.starting=false; lmMic.locker=null;
  if(lmMic.live){ lmMic.live.stop(); lmMic.live=null; }
  lmStatus(null);
}
function lmStatus(key: string | null): void {
  const el=document.getElementById('lm-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : ''; el.hidden=!key;
}
/* one note heard; `at` is its audio time (tests pass it) */
export function lmHeard(midi: number, at?: number): LmKind | null {
  if(!lm) return null;
  if(midi < Math.min(...OPEN_MIDI)) return null;           // the bass, not the guitar
  const ctx=audio();
  const tt=(typeof at==='number') ? at : (ctx ? ctx.currentTime : 0) - IV_LOCK_LAT - (calMeasured() ? calOffsetSec() : 0);
  const inside=lmInside(midi);
  let kind: LmKind = inside ? 'in' : 'out';
  if(lm.playing){
    const b=lmBarAt(tt);
    if(b && b.rest){ lm.restNoise++; kind='rest'; }
    else {
      lm.notes++; if(inside) lm.inN++;
      if(b) b.played=true;
    }
  }
  lmFlash(midi, kind);
  lmPaintHud();
  return kind;
}

/* ---- DOM paint ---- */
function lmPaintBoard(): void {
  const el=document.getElementById('lm-board'); if(!el || !lm) return;
  const allowed=lmAllowed(), st=lmStage();
  withFretsFor(null, ()=>{
    renderBoard(el, (pc,si,f)=>{
      if(!(pc in allowed)) return null;
      if(st.string && si!==lmStr) return null;
      const lab=allowed[pc];
      const d=makeDot(labClass(lab)+' lm-tone', lab, OPEN_MIDI[si]+f);
      d.dataset.si=String(si); d.dataset.f=String(f);
      return d;
    });
    renderNums(document.getElementById('lm-nums')!);
  });
}
/* the classes a heard note paints, by kind (spelt out, so the styles are traceable) */
const LM_KIND_CLS: Record<LmKind, [string, string]> = { in:['lm-heard-in','lm-in'], out:['lm-heard-out','lm-out'], rest:['lm-heard-rest','lm-rest'] };
function lmFlash(midi: number, kind: LmKind): void {
  const [dotCls, txtCls]=LM_KIND_CLS[kind];
  document.querySelectorAll<HTMLElement>('#lm-board .dot[data-midi="'+midi+'"]').forEach(d=>{
    d.classList.remove('lm-heard-in','lm-heard-out','lm-heard-rest');
    void d.offsetWidth;
    d.classList.add(dotCls);
    setTimeout(()=>d.classList.remove(dotCls), LM_FLASH_MS);
  });
  const fb=document.getElementById('lm-heard');
  if(fb){ fb.className='iv-heard '+txtCls; fb.textContent=noteTxt(NOTES[mod(midi,12)])+' · '+t('lm_kind_'+kind); }
}
function lmPaintPhase(pulse: number, rest: boolean): void {
  const ph=document.getElementById('lm-phase');
  if(ph){ ph.hidden=!lmStage().rest; ph.textContent=t(rest ? 'iv_rest_bar' : 'iv_play_bar'); ph.classList.toggle('rest', !!rest); }
  const bt=document.getElementById('lm-beats');
  if(bt){
    const n=barBeats();
    if(bt.children.length!==n) bt.innerHTML=Array.from({length:n},(_,k)=>'<span class="co-beat" data-k="'+k+'"></span>').join('');
    bt.querySelectorAll<HTMLElement>('.co-beat').forEach(d=>d.classList.toggle('on', +d.dataset.k! ===pulse));
  }
}
function lmPaintHud(): void {
  const el=document.getElementById('lm-hud'); if(!el || !lm) return;
  const sc = lm.playing ? lmScore() : lm.lastRun;
  const show = lmMic.on && (lm.playing || !!lm.lastRun);
  el.hidden=!show;
  if(!show || !sc){ if(show) el.innerHTML=''; return; }
  const stat=(v: string | number,l: string)=>'<div class="pp-stat"><div class="pp-val">'+v+'</div><div class="pp-lab">'+l+'</div></div>';
  el.innerHTML='<div class="pp-stats">'+
    stat(sc.inPct+'%', t('lm_in_pct'))+
    stat(sc.played+' / '+sc.plays, t('lm_bars_played'))+
    (lmStage().rest ? stat(sc.restNoise, t('iv_rest_noise')) : '')+
    stat(sc.notes, t('iv_notes'))+'</div>'+
    (!lm.playing && sc.short ? '<p class="iv-note">'+t('iv_too_short')+'</p>' : '');
}
function renderLimits(): void {
  if(!lm) return;
  renderStageRow('lm-stages', 'lm-stage-desc', 'limits', LM_STAGES.map(s=>({ name:lmStageName(s) })), 'st_how_scored',
    ()=>{ if(lm){ lm.fresh=false; lm.grips=null; renderLimits(); } }, lm.fresh);
  const st=lmStage();
  const sr=document.getElementById('lm-str-row'); if(sr) sr.hidden=!st.string;
  segButtons('lm-str', OPEN_MIDI.map((m,si)=>({ label:String(si+1) })), lmStr, i=>{ lmStr=i; saveState(); renderLimits(); });
  const lim=document.getElementById('lm-limit');
  if(lim){
    const al=lmAllowed();
    lim.textContent=t('lm_limit_'+st.id).replace('{n}', Object.keys(al).map(pc=>noteTxt(simpleName(+pc, keyLbl))).join(' · ')).replace('{s}', lmStr+1);
  }
  const ch=lmChord(), now=document.getElementById('lm-chord'); if(now) now.textContent=ivChordName(ch);
  const hint=document.getElementById('lm-hint');
  if(hint) hint.textContent=t(lmMic.on ? 'lm_hint_mic' : (micSupported() ? 'lm_hint' : 'lm_hint_nomic'));
  const s=document.getElementById('lm-status'); if(s && !s.hidden && s.dataset.key) s.textContent=t(s.dataset.key);
  const hd=document.getElementById('lm-heard'); if(hd && !lmMic.on){ hd.textContent=''; hd.className='iv-heard'; }
  lmPaintBoard();
  lmPaintPhase(lm.pulse, lm.playing && lmRestBar(lm.barN));
  lmPaintHud();
  applyDrillCtx();
}

registerDrill({ id:'limits', area:'lm-area', tempo:true, setup:'lm-setup',
                key:true,
                play:lmToggle, playing:()=>!!(lm && lm.playing),
                begin:beginLimits, end:endLimits, isActive:()=>!!lm, refreshLang:renderLimits,
                latency:false,
                mic:()=>micSupported(), micOn:()=>lmMic.on, onMic:lmMicToggle,
                onKey:()=>{ if(lm){ lm.grips=null; renderLimits(); } },
                tracks:[{ id:'limits', kind:'perf', sess:'limits', label:'lm_title',
                          better:'high', unit:'pct', scored:'mic' }] });

(function initLimits(){
  if(!document.getElementById('lm-area')) return;
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && lmMic.on){ lmMicStop(); if(lm) renderLimits(); } });
})();
