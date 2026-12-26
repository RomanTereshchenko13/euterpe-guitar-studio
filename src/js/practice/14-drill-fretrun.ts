/* ===================== Drill: Fretboard run =====================
   The key's scale played to the metronome along a path that grows from one hand
   position to the whole neck, one note per 8th: up and down one position; up one
   position and down the next, so the shift between them is part of the line; the
   scale three notes a string (two for a pentatonic) diagonally across the neck; along
   one string; along two strings. Knowing a scale in five separate boxes is how players
   get stuck in a box when they solo; this drill is the joining-up.

   A fretboard drill, not a speed one: what it checks is that you play the scale's notes
   along the path. The lit dot is the note to play now; the rest of the path stays dim.
   With the mic on, a scored run (13-scored.ts): every 8th is a slot you are expected to
   play, and the run listens for pitch too, so a slot counts only when its note is the one
   on the path (scoredNoteCheck): a wrong note on time is a miss, not a hit. Stages
   (13-stages.ts) advance only on a scored run the scoring trusts, two in a row
   (stageScoredPass); without the mic the drill cannot hear you, so you move on yourself. */
import { t } from '../core/03-i18n.ts';
import { OPEN_MIDI, beat, capo, mod, noteTxt } from '../core/04-constants.ts';
import type { ClockSpec } from '../audio/05-audio.ts';
import {
  addClock, audio, clearVisualQ, enqueueVisual, pluckAt, removeClock, woodClick,
} from '../audio/05-audio.ts';
import { seqStop, stopLoop } from '../audio/06-backing.ts';
import type { NeckNote } from '../board/07-render-shared.ts';
import {
  renderBoard, renderNums, revealFrets, rippleDot, segButtons, withFretsFor,
} from '../board/07-render-shared.ts';
import { keyLbl, keyRoot } from '../theory/08-chords.ts';
import { SCALES, boxWindow, sName, scIdx } from '../theory/10-scales.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { applyDrillCtx, drillRecord, drillRunStarted, registerDrill } from './13-drill-registry.ts';
import { scoredErr, scoredRun } from './13-scored.ts';
import { renderStageRow, stageAt, stageRun, stageScoredPass } from './13-stages.ts';


/** a run, while the drill is open */
interface RnRun { playing: boolean; clock: ClockSpec | null; path: NeckNote[]; idx: number; ticks: number; bars: number; stage: number; fresh: boolean }
export const RN_STAGES: { id: string }[] = [
  { id:'box' }, { id:'two' }, { id:'neck' }, { id:'one' }, { id:'pair' },
];
const RN_DIV = 2;               // notes per beat: 8ths
const RN_TOP_FRET = 15;

export let rnPos = 1;                  // the position (box 1–5) the first two stages start in
export function assignRnPos(v: typeof rnPos): void { rnPos=v; }
export let rnStr = 3;                  // the string (board row, 0 = 1st) the one- and two-string stages run on
export function assignRnStr(v: typeof rnStr): void { rnStr=v; }
export let rn: RnRun | null = null;
let rnLit: HTMLElement | null = null;

export const rnScore = scoredRun({
  micId:'drill-ctx-mic', statusId:'rn-status', scoreId:'rn-score', countKey:'on_played',
  tol:()=>beat()/RN_DIV/2,
  pitch:true,                   // each slot asks for the path's note
  onChange:()=>{ if(rn) rnRender(); },
});

function rnStageNow(): number { return stageAt('fretrun', RN_STAGES.length); }
export function rnStageName(st: { id: string }): string { return t('rn_st_'+st.id); }
function rnScalePcs(): Set<number> { const s=SCALES[scIdx]; return new Set(s.iv.map(iv=>mod(keyRoot+iv,12))); }
function rnInScale(si: number, f: number, pcs: Set<number>): boolean { return pcs.has(mod(OPEN_MIDI[si]+f,12)); }
/* the scale inside one box, lowest first */
export function rnBoxUp(pos: number): NeckNote[] {
  const win=boxWindow(pos)||[0,4], pcs=rnScalePcs(), out: NeckNote[]=[];
  for(let si=5; si>=0; si--) for(let f=win[0]; f<=win[1]; f++){
    if(f<0 || !rnInScale(si, f, pcs)) continue;
    const midi=OPEN_MIDI[si]+f;
    if(out.length && midi<=out[out.length-1].midi) continue;   // a unison on the next string is played once
    out.push({ si, f, midi });
  }
  return out;
}
/* k notes a string, from the lowest scale note on the 6th string at or above `from`:
   the next string starts on the next scale note, so the line climbs the neck */
export function rnDiagonal(k: number, from: number): NeckNote[] {
  const pcs=rnScalePcs(), out: NeckNote[]=[];
  let si=5, f=from;
  while(f<=RN_TOP_FRET && !rnInScale(si, f, pcs)) f++;
  let midi=OPEN_MIDI[si]+f;
  for(si=5; si>=0; si--){
    for(let n=0; n<k; n++){
      // the next scale pitch at or above `midi`
      while(!pcs.has(mod(midi,12))) midi++;
      const fr=midi-OPEN_MIDI[si];
      if(fr<0 || fr>RN_TOP_FRET+4) return out;
      out.push({ si, f:fr, midi });
      midi++;
    }
  }
  return out;
}
/* along one string: every scale note from the nut (or capo) to RN_TOP_FRET */
export function rnString(si: number): NeckNote[] {
  const pcs=rnScalePcs(), out: NeckNote[]=[];
  for(let f=capo; f<=RN_TOP_FRET; f++) if(rnInScale(si, f, pcs)) out.push({ si, f, midi:OPEN_MIDI[si]+f });
  return out;
}
/* along two strings: two notes on the lower, two on the upper, climbing */
export function rnPair(hi: number): NeckNote[] {
  const lo=Math.min(5, hi+1), pcs=rnScalePcs(), out: NeckNote[]=[];
  let midi=OPEN_MIDI[lo]+capo, onLow=true, n=0;
  while(out.length<40){
    while(!pcs.has(mod(midi,12))) midi++;
    // the upper string takes over only once the note sits on it above the nut / capo
    if(!onLow && midi-OPEN_MIDI[hi]<capo) onLow=true;
    const si=onLow ? lo : hi, fr=midi-OPEN_MIDI[si];
    if(fr>RN_TOP_FRET) break;
    out.push({ si, f:fr, midi }); n++;
    if(n===2){ n=0; onLow=!onLow; }
    midi++;
  }
  return out;
}
function rnUpDown(up: NeckNote[]): NeckNote[] { return up.length<2 ? up : up.concat(up.slice(1,-1).reverse()); }
/* the stage's whole lap, as played */
export function rnPath(stageIdx: number): NeckNote[] {
  const id=RN_STAGES[stageIdx].id, k=SCALES[scIdx].iv.length>=7 ? 3 : 2;
  if(id==='box') return rnUpDown(rnBoxUp(rnPos));
  if(id==='two'){
    // up one position, on up into the next, then down that one: the shift is part of the line
    const a=rnBoxUp(rnPos), b=rnBoxUp(rnPos%5+1), top=a.length ? a[a.length-1].midi : -1;
    const up=a.concat(b.filter(n=>n.midi>top));
    const down=b.slice().reverse().slice(b.filter(n=>n.midi>top).length ? 1 : 0).filter((n,i)=>i>0 || n.midi<up[up.length-1].midi);
    return up.concat(down);
  }
  if(id==='neck'){ const w=boxWindow(1)||[0,4]; return rnUpDown(rnDiagonal(k, Math.max(capo, w[0]))); }
  if(id==='one') return rnUpDown(rnString(rnStr));
  return rnUpDown(rnPair(Math.min(rnStr, 4)));
}

/* ---- lifecycle ---- */
function rnBegin(): void {
  rn={ playing:false, clock:null, path:rnPath(rnStageNow()), idx:0, ticks:0, bars:0, stage:rnStageNow(), fresh:false };
  rnScore.clearScore();
  rnRenderBoard();
  rnRender();
}
function rnEnd(): void { rnStop(); rnScore.release(); rn=null; rnLit=null; }
function rnToggle(): void { if(rn && rn.playing) rnStop(); else rnPlay(); }
export function rnPlay(): void {
  if(!rn || rn.playing) return;
  audio(); stopLoop(); seqStop();
  drillRunStarted();
  Object.assign(rn, { playing:true, idx:0, ticks:0, bars:0, stage:rnStageNow(), path:rnPath(rnStageNow()), fresh:false });
  rnRenderBoard();
  rnScore.begin();
  rn.clock={ interval:()=>beat()/RN_DIV, tick:(time,count)=>rnTick(time,count) };
  addClock(rn.clock);
  rnRender();
}
export function rnStop(): void {
  if(!rn || !rn.playing) return;
  if(rn.clock){ removeClock(rn.clock); rn.clock=null; }
  clearVisualQ();
  rn.playing=false;
  if(rnLit){ rnLit.classList.remove('on'); rnLit=null; }
  const sc=rnScore.end();
  if(rn.bars>=1){
    drillRecord('fretrun:'+RN_STAGES[rn.stage].id, rn.bars, scoredErr(sc));
    const moved=stageRun('fretrun', stageScoredPass(sc, rn.bars), RN_STAGES.length);
    if(moved==='up'){ rn.fresh=true; rn.stage=rnStageNow(); rn.path=rnPath(rn.stage); rnRenderBoard(); }
    saveState();
  }
  rnRender();
}
export function rnTick(when: number, count: number): void {
  if(!rn) return;
  const perBar=RN_DIV*4, pos=count%perBar;
  if(pos===0 && count>0) rn.bars++;
  /* Scored, the app sounds nothing on the slots it measures (on speakers the mic would
     score its own click): the click keeps the bar's downbeat only, which is not scored,
     and the guide notes go silent. */
  const scored=rnScore.on();
  if(!scored || pos===0){ woodClick(when, pos===0 ? 2 : pos%RN_DIV===0 ? 1 : 0); if(scored && rn.playing) rnScore.sounded(when); }
  const n=rn.path.length ? rn.path[rn.idx % rn.path.length] : null;
  if(rn.playing) rnScore.mark(when, n ? n.midi : null);
  if(n && !scored) pluckAt(n.midi, when, Math.min(0.5, beat()/RN_DIV*0.9), 0.8);
  if(n) enqueueVisual(when, ()=>rnLight(n.si, n.f));
  rn.idx++;
}

/* ---- DOM paint ---- */
function rnWin(): number[] {
  if(!rn || !rn.path.length) return [capo, capo+4];
  const fs=rn.path.map(n=>n.f); return [Math.min(...fs), Math.max(...fs)];
}
function rnRenderBoard(): void {
  const el=document.getElementById('rn-board'); if(!el) return;
  const onPath: Record<string, 1>={};
  (rn ? rn.path : []).forEach(n=>{ onPath[n.si+'_'+n.f]=1; });
  withFretsFor(rnWin(), ()=>{
    renderBoard(el, (pc,si,f)=>{ const d=document.createElement('div'); d.className='dot sd-dot'+(onPath[si+'_'+f] ? ' pal' : ''); d.dataset.si=String(si); d.dataset.f=String(f); return d; });
    renderNums(document.getElementById('rn-nums')!);
    revealFrets(el, rnWin());
  });
  rnLit=null;
}
function rnLight(si: number, f: number): void {
  if(rnLit) rnLit.classList.remove('on');
  const d=document.querySelector<HTMLElement>('#rn-board .sd-dot[data-si="'+si+'"][data-f="'+f+'"]');
  if(d){ d.classList.add('on'); rippleDot(d); }
  rnLit=d||null;
}
function rnRender(): void {
  if(!rn) return;
  const pick=()=>{ if(!rn) return; if(rn.playing) rnStop(); rn.fresh=false; rn.stage=rnStageNow(); rn.path=rnPath(rn.stage); rnRenderBoard(); rnRender(); };
  renderStageRow('rn-stages', 'rn-stage-desc', 'fretrun', RN_STAGES.map(s=>({ name:rnStageName(s) })), 'st_how_scored', pick, rn.fresh);
  const id=RN_STAGES[rnStageNow()].id;
  const posRow=document.getElementById('rn-pos-row'), strRow=document.getElementById('rn-str-row');
  if(posRow) posRow.hidden=!(id==='box' || id==='two');
  if(strRow) strRow.hidden=!(id==='one' || id==='pair');
  const reset=()=>{ saveState(); if(!rn) return; if(rn.playing) rnStop(); rn.path=rnPath(rnStageNow()); rnRenderBoard(); rnRender(); };
  segButtons('rn-pos', ['1','2','3','4','5'].map(label=>({label})), rnPos-1, i=>{ rnPos=i+1; reset(); });
  const strs=id==='pair' ? [0,1,2,3,4] : [0,1,2,3,4,5];
  segButtons('rn-strs', strs.map(si=>({ label:id==='pair' ? (si+1)+'·'+(si+2) : String(si+1) })), strs.indexOf(Math.min(rnStr, strs.length-1)), i=>{ rnStr=strs[i]; reset(); });
  const tt=document.getElementById('rn-title'); if(tt) tt.textContent=noteTxt(keyLbl)+' · '+sName(SCALES[scIdx])+' · '+t('rn_notes').replace('{n}', rn.path.length);
  const hint=document.getElementById('rn-hint'); if(hint) hint.textContent=t(rnScore.on() ? 'rn_hint_scored' : 'rn_hint');
  rnScore.render();
  applyDrillCtx();
}

registerDrill({ id:'fretrun', area:'rn-area', tempo:true, key:true, setup:'rn-setup',
                play:rnToggle, playing:()=>!!(rn && rn.playing),
                tracks:[{ id:'fretrun', kind:'perf', sess:'fretrun', label:'rn_title',
                          better:'high', unit:'bars', metric:'err', scored:'mic' }],
                begin:rnBegin, end:rnEnd, isActive:()=>!!rn, refreshLang:()=>{ if(rn){ rnRender(); rnScore.refreshLang(); } },
                mic:()=>rnScore.available(), micOn:()=>rnScore.on(), micListening:()=>rnScore.listening(),
                onMic:()=>{ if(rn && rn.playing) rnStop(); rnScore.toggle(); rnRender(); },
                onKey:()=>{ if(!rn) return; if(rn.playing) rnStop(); rn.path=rnPath(rnStageNow()); rnRenderBoard(); rnRender(); } });
