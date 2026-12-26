/* ===================== Drill: Triads on strings =====================
   A triad is named — "Am, first inversion, strings 2·3·4" — and you play it there: tap
   one fret on each of the three strings, or play its three notes low to high into the
   mic. Three-note shapes on three adjacent strings are how a guitarist plays chords
   anywhere on the neck without barres, and what comping, chord-melody and targeting
   chord tones in a solo are built from.

   Stages (13-stages.ts): major on the top three strings, all three inversions; major on
   all four string sets; minor too; diminished too; then the key's own progression,
   each next triad in the inversion nearest the last one — voice leading, which is how
   triads are used in a song. A stage is passed by two rounds in a row at ST_PASS_PCT.

   A tap answer is a shape: one fret per string of the set, the three pitch classes in
   the asked order low to high, inside a span the hand can hold (TS_SPAN). The mic hears
   exact pitches, not strings, so it asks the same of them: the lowest note heard must sit
   on the set's lowest string, the next on the middle one, the top on the highest, each
   on the neck the drill uses, and the three frets that gives are judged as a tapped shape
   would be (notes, inversion, span, and in a progression the nearest inversion). A shape
   with the same pitches on other strings is the same voicing and counts; the same notes
   an octave off, or spread wider than a hand, do not. Each (quality, inversion) is a
   learner item ("tri:m-1"). */
import { t } from '../core/03-i18n.ts';
import {
  NOTES, OPEN_MIDI, ROOTS, assignFretZoomOff, capo, diatonicTriads, fretZoomOff, mod, noteAscii,
  noteTxt, spellNote, withFretCap,
} from '../core/04-constants.ts';
import { playCue, pluck } from '../audio/05-audio.ts';
import { renderBoard, renderNums } from '../board/07-render-shared.ts';
import { ROMAN, assignChTriads, assignChVoicing, keyLbl, keyRoot, setChord } from '../theory/08-chords.ts';
import { ROT, STRING_SETS, TRIADS, assignTrInv, assignTrSet, nearestFret } from '../theory/09-triads.ts';
import { isMajorFamily, scIdx } from '../theory/10-scales.ts';
import { MAJ_IV, MIN_IV } from '../theory/11-notes-circle-lang.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import {
  applyDrillCtx, drillRecord, drillRunStarted, registerDrill, renderDrillSummary,
} from './13-drill-registry.ts';
import { recordAttempt } from './13-learner.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { ST_PASS_PCT, renderStageRow, stageAt, stageRun } from './13-stages.ts';
import { dgStringLabel } from './14-drill-degrees.ts';
import { openReference } from '../ui/15-3-nav.ts';


export const TS_LEN = 8;               // prompts in a round
const TS_SPAN = 4;              // frets: a shape wider than this is not one hand position
const TS_TOP_FRET = 15;         // the neck the drill uses, above the capo
const TS_NEAR = 3;              // frets: "the nearest inversion" moves the hand no further
const TS_NEXT_MS = 1100;
const TS_DEAF_MS = 450;
interface TsStage { id: string; quals?: string[]; sets: number[]; prog?: boolean }
/** one prompt: a triad (root, TRIADS index) in an inversion (-1: any) on a string set */
interface TsPrompt { pc: number; lbl: string; tri: number; inv: number; set: number; prog: boolean; roman?: string; first?: boolean }
/** what the mic heard for an answer, and whether those notes would not lie on the set */
interface TsMicAnswer { heard: number[]; offSet?: boolean }
interface TsRound {
  stage: number; queue: TsPrompt[]; total: number; done: number; right: number; cur: TsPrompt | null;
  picks: Record<number, number>; answered: boolean; prev: number | null; missed: Record<string, TsPrompt>;
  timer: ReturnType<typeof setTimeout> | null; finished: boolean; fresh: boolean; running: boolean;
  micAns?: TsMicAnswer | null; far?: boolean; shown?: number[] | null; lastOk?: boolean;
}
const TS_QUALS = [{ id:'maj', tri:0 }, { id:'m', tri:1 }, { id:'dim', tri:2 }];   // TRIADS indices
export const TS_STAGES: TsStage[] = [
  { id:'maj-top', quals:['maj'],          sets:[0] },
  { id:'maj-all', quals:['maj'],          sets:[0,1,2,3] },
  { id:'min',     quals:['maj','m'],      sets:[0,1,2,3] },
  { id:'dim',     quals:['maj','m','dim'], sets:[0,1,2,3] },
  { id:'prog',    prog:true,              sets:[0,1,2,3] },
];
/* the progressions of the last stage, by scale degree of the key's plain major / minor */
const TS_PROGS: Record<'maj' | 'min', number[][]> = { maj:[[0,3,4,0],[0,5,3,4],[0,4,5,3],[1,4,0,0]], min:[[0,3,4,0],[0,5,6,0],[0,6,5,4],[0,3,6,2]] };

export let ts: TsRound | null = null;
const tsMic: DrillMic & { heard: number[] } = { on:false, live:null, starting:false, locker:null, heard:[] };

function tsStageId(): string { return 'triads'; }
function tsStageNow(): number { return stageAt(tsStageId(), TS_STAGES.length); }
export function tsStageName(st: TsStage): string { return t('ts_st_'+st.id.replace('-','_')); }
function tsItemId(p: TsPrompt): string { return 'tri:'+TS_QUALS.find(q=>q.tri===p.tri)!.id+'-'+p.inv; }
/* the triad's pitch classes low → high in its inversion */
export function tsOrder(p: TsPrompt): number[] { const iv=TRIADS[p.tri].iv; return ROT[p.inv].map(i=>mod(p.pc+iv[i],12)); }
function tsInvName(inv: number): string { return t('ts_inv_'+inv); }
function tsSetStrings(set: number): number[] { return STRING_SETS[set].idx; }    // [low, mid, high] board rows (si)

/* a random prompt of the stage */
function tsRandomPrompt(st: TsStage, last: TsPrompt | undefined): TsPrompt {
  for(let k=0; k<20; k++){
    const q=TS_QUALS.find(x=>x.id===st.quals![Math.floor(Math.random()*st.quals!.length)])!;
    const pc=Math.floor(Math.random()*12), inv=Math.floor(Math.random()*3), set=st.sets[Math.floor(Math.random()*st.sets.length)];
    const p: TsPrompt={ pc, lbl:ROOTS[pc], tri:q.tri, inv, set, prog:false };
    if(last && last.pc===pc && last.tri===p.tri && last.inv===inv && last.set===set) continue;
    return p;
  }
  return { pc:0, lbl:'C', tri:0, inv:0, set:0, prog:false };
}
/* the key's progression on one string set: the first triad in any inversion, then
   each in the inversion nearest the one before */
function tsProgPrompts(): TsPrompt[] {
  const mode=isMajorFamily(scIdx) ? 'maj' : 'min', sc=mode==='maj' ? MAJ_IV : MIN_IV;
  const degs=diatonicTriads(keyRoot, sc).map(c=>{
    let tri=TRIADS.findIndex(x=>x.iv[1]===c.iv[1] && x.iv[2]===c.iv[2]);
    let r=ROMAN[c.deg]; if(c.iv[1]===3) r=r.toLowerCase();
    const off=sc[c.deg]-MAJ_IV[c.deg]; r=(off<0?'♭':'')+r+(c.suf==='dim'?'°':'');
    if(mode==='min' && c.deg===4 && tri===1){ tri=0; r='V'; }
    return { pc:c.rootPc, lbl:noteAscii(spellNote(keyLbl, c.rootPc, c.deg+1)), tri, roman:r };
  });
  const progs=TS_PROGS[mode], out: TsPrompt[]=[];
  while(out.length<TS_LEN){
    const pr=progs[Math.floor(Math.random()*progs.length)], set=TS_STAGES[4].sets[Math.floor(Math.random()*4)];
    pr.forEach((d,i)=>{ if(out.length<TS_LEN) out.push(Object.assign({}, degs[d], { inv:-1, set, prog:true, first:i===0 })); });
  }
  return out;
}
export function tsBuildQueue(st: TsStage): TsPrompt[] {
  if(st.prog) return tsProgPrompts();
  const out: TsPrompt[]=[]; while(out.length<TS_LEN) out.push(tsRandomPrompt(st, out[out.length-1]));
  return out;
}
/* Is three frets on the set's strings (low, mid, high) the asked triad? Returns the
   inversion it is in (0–2), or -1. */
export function tsShapeInv(p: TsPrompt, frets: (number | null | undefined)[]): number {
  const strs=tsSetStrings(p.set);
  if(frets.some(f=>f==null)) return -1;
  const fr=frets as number[];
  if(Math.max(...fr)-Math.min(...fr)>TS_SPAN) return -1;
  const pcs=fr.map((f,i)=>mod(OPEN_MIDI[strs[i]]+f,12));
  for(let inv=0; inv<3; inv++){
    const want=tsOrder(Object.assign({}, p, { inv }));
    if(want.every((x,i)=>x===pcs[i])) return inv;
  }
  return -1;
}
/* every place of the triad on the set within the neck: [{inv, frets:[l,m,h]}] */
export function tsShapes(p: TsPrompt): { inv: number; frets: number[] }[] {
  const strs=tsSetStrings(p.set), out=[];
  for(let inv=0; inv<3; inv++){
    if(p.inv>=0 && inv!==p.inv) continue;
    const o=tsOrder(Object.assign({}, p, { inv }));
    for(let lf=capo; lf<=capo+TS_TOP_FRET; lf++){
      if(mod(OPEN_MIDI[strs[0]]+lf,12)!==o[0]) continue;
      const mf=nearestFret(OPEN_MIDI[strs[1]], o[1], lf), hf=nearestFret(OPEN_MIDI[strs[2]], o[2], mf);
      const fr=[lf, mf, hf];
      if(fr.some(f=>f<capo || f>capo+TS_TOP_FRET) || Math.max(...fr)-Math.min(...fr)>TS_SPAN) continue;
      out.push({ inv, frets:fr });
    }
  }
  return out;
}
/* a note of the triad by its job in it, so the shape teaches the inversion: 1, 3 or ♭3, 5 or ♭5 */
function tsFuncTxt(p: TsPrompt, pc: number): string { const st=mod(pc-p.pc,12); return st===0 ? '1' : st===4 ? '3' : st===3 ? '♭3' : st===7 ? '5' : st===6 ? '♭5' : noteTxt(NOTES[pc]); }
function tsCentre(fr: number[]): number { return (Math.min(...fr)+Math.max(...fr))/2; }
/* a progression step after the first: the right triad, and the hand moved no more than TS_NEAR */
function tsNearOk(frets: number[]): boolean { return !ts!.prev || Math.abs(tsCentre(frets)-ts!.prev)<=TS_NEAR; }

/* ---- the round ---- */
function tsBegin(): void {
  ts={ stage:tsStageNow(), queue:[], total:0, done:0, right:0, cur:null, picks:{}, answered:false, prev:null, missed:{}, timer:null, finished:false, fresh:false, running:false };
  const act=document.getElementById('ts-active'), sum=document.getElementById('ts-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  tsRender();
}
function tsEnd(): void { if(ts && ts.timer) clearTimeout(ts.timer); tsMicStop(); ts=null; }
function tsToggle(): void { if(!ts) return; if(ts.running) tsStop(); else tsStart(); }
export function tsStart(): void {
  if(!ts) return;
  if(ts.timer){ clearTimeout(ts.timer); ts.timer=null; }
  const st=TS_STAGES[tsStageNow()];
  Object.assign(ts, { stage:tsStageNow(), queue:tsBuildQueue(st), done:0, right:0, cur:null, prev:null, missed:{}, finished:false, running:true });
  ts.total=ts.queue.length;
  const act=document.getElementById('ts-active'), sum=document.getElementById('ts-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  drillRunStarted();
  tsNext();
}
export function tsStop(): void {
  if(!ts) return;
  if(ts.timer){ clearTimeout(ts.timer); ts.timer=null; }
  ts.running=false; ts.cur=null;
  tsRender();
}
export function tsNext(): void {
  if(!ts || !ts.running) return;
  ts.timer=null;
  if(!ts.queue.length){ tsFinish(); return; }
  ts.cur=ts.queue.shift()!; ts.picks={}; ts.answered=false;
  if(ts.cur.prog && ts.cur.first) ts.prev=null;
  tsMic.heard=[]; if(tsMic.locker) tsMic.locker.reset();
  tsRender();
}
/* a tap: one fret per string of the set; the third string answers */
export function tsTap(si: number, f: number): void {
  if(!ts || !ts.cur || ts.answered) return;
  const strs=tsSetStrings(ts.cur.set);
  if(!strs.includes(si)) return;
  ts.picks[si]=f;
  if(!tsMic.on) pluck(OPEN_MIDI[si]+f, 0, 0.9, 0.8);
  if(strs.every(s=>ts!.picks[s]!=null)) tsJudge(strs.map(s=>ts!.picks[s]));
  else tsRenderBoard();
}
/* Three heard pitches, low to high, as frets on the set's strings (low, mid, high): the
   only place each pitch has on its string. null when one of them is off that string's
   part of the neck — the notes cannot be this shape on these strings. */
export function tsMicFrets(p: TsPrompt, midis: number[]): number[] | null {
  const strs=tsSetStrings(p.set);
  const frets=midis.map((m,i)=>m-OPEN_MIDI[strs[i]]);
  return frets.every(f=>f>=capo && f<=capo+TS_TOP_FRET) ? frets : null;
}
/* the right notes in the asked order (any octave), the old, pitch-class-only test: here
   it only names why a heard triad that is no shape on the set was wrong */
function tsPcsOk(p: TsPrompt, midis: number[]): boolean {
  const pcs=midis.map(m=>mod(m,12));
  for(let k=0; k<3; k++){
    if(p.inv>=0 && k!==p.inv) continue;
    if(tsOrder(Object.assign({}, p, { inv:k })).every((x,i)=>x===pcs[i])) return true;
  }
  return false;
}
/* the mic: three notes low to high, judged as the shape they make on the set */
export function tsHeard(midi: number): void {
  if(!ts || !ts.cur || ts.answered) return;
  const h=tsMic.heard;
  if(h.length && midi<=h[h.length-1]){ tsMic.heard=[midi]; tsRender(); return; }   // starting again from the bottom
  h.push(midi);
  if(h.length<3){ tsRender(); return; }
  const p=ts.cur, heard=h.slice(), frets=tsMicFrets(p, heard);
  if(frets){ tsResolve(tsShapeOk(p, frets), frets, { heard }); return; }
  tsResolve(false, null, { heard, offSet:tsPcsOk(p, heard) });
}
/* a shape on the set: the asked triad, in the asked inversion (any, first in a
   progression), and after the first chord of a progression, near the last one */
function tsShapeOk(p: TsPrompt, frets: number[]): boolean {
  const inv=tsShapeInv(p, frets);
  let ok=inv>=0 && (p.inv<0 || inv===p.inv);
  if(ok && p.prog && !p.first && !tsNearOk(frets)) ok=false;
  return ok;
}
function tsJudge(frets: number[]): void { tsResolve(tsShapeOk(ts!.cur!, frets), frets); }
/* `mic` is { heard:[midi…], offSet } when the guitar answered: what was heard is shown,
   and offSet says the notes were right but would not lie on the named strings */
function tsResolve(ok: boolean, frets: number[] | null, mic?: TsMicAnswer): void {
  const p=ts!.cur!;
  ts!.answered=true; ts!.done++;
  ts!.micAns=mic || null;
  // the right chord, played far from the last one: a progression's nearest-inversion miss
  ts!.far=!ok && !!frets && p.prog && !p.first && tsShapeInv(p, frets)>=0;
  if(ok) ts!.right++; else ts!.missed[p.prog ? p.roman! : tsItemId(p)]=p;
  recordAttempt(p.prog ? 'tri:prog' : tsItemId(p), ok);
  if(tsMic.locker) tsMic.locker.deafen(TS_DEAF_MS);
  playCue(ok ? 'correct' : 'wrong');
  // the shape that was meant: the one tapped when it was right, else the nearest place of it
  let shape=null;
  if(ok && frets) shape={ frets };
  else {
    const all=tsShapes(p), ref=frets ? tsCentre(frets) : (ts!.prev!=null ? ts!.prev : 5);
    if(all.length) shape=all.reduce((a,b)=>Math.abs(tsCentre(b.frets)-ref)<Math.abs(tsCentre(a.frets)-ref) ? b : a);
  }
  if(shape){ ts!.prev=tsCentre(shape.frets); ts!.shown=shape.frets; } else ts!.shown=null;
  if(shape && !tsMic.on){ const strs=tsSetStrings(p.set); shape.frets.forEach((f,i)=>pluck(OPEN_MIDI[strs[i]]+f, 0.05+i*0.12, 1.2, 0.8)); }
  ts!.lastOk=ok;
  tsRender();
  ts!.timer=setTimeout(tsNext, ok ? TS_NEXT_MS : TS_NEXT_MS*1.8);
}
export function tsSkip(): void { if(ts && ts.cur && !ts.answered) tsResolve(false, null); }
function tsFinish(): void {
  ts!.running=false; ts!.finished=true; ts!.cur=null;
  const pct=ts!.total ? Math.round(ts!.right/ts!.total*100) : 0;
  const st=TS_STAGES[ts!.stage];
  drillRecord('triads:'+st.id, pct);
  const moved=stageRun(tsStageId(), pct>=ST_PASS_PCT, TS_STAGES.length);
  saveState();
  ts!.fresh = moved==='up';
  tsRenderSummary(pct);
  tsRender();
}

/* ---- the mic ---- */
function tsMicToggle(): void { if(tsMic.on) tsMicStop(); else tsMicStart(); }
function tsMicStart(): void {
  if(tsMic.on || tsMic.starting) return;
  tsMic.starting=true; tsMic.on=true; tsMic.heard=[];
  tsStatus('mic_asking');
  tsMic.locker=pitchLocker(m=>tsHeard(m));
  const locker=tsMic.locker;
  pitchListen(m=>locker.feed(m)).then(r=>{
    tsMic.starting=false;
    if(!tsMic.on || !ts || tsMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ tsMic.on=false; tsMic.locker=null; tsStatus(r.key); tsRender(); return; }
    tsMic.live=r; tsStatus(null); tsRender();
  });
  tsRender();
}
function tsMicStop(): void {
  tsMic.on=false; tsMic.starting=false; tsMic.locker=null; tsMic.heard=[];
  if(tsMic.live){ tsMic.live.stop(); tsMic.live=null; }
  tsStatus(null);
  if(ts) tsRender();
}
function tsStatus(key: string | null): void {
  const el=document.getElementById('ts-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : '';
  el.hidden=!key;
}

/* ---- DOM paint ---- */
/* heard notes, low to high, with their octave so a wrong register reads as one ("C4 E4 G4") */
function tsNotesTxt(midis: number[]): string { return midis.map(m=>noteTxt(NOTES[mod(m,12)])+(Math.floor(m/12)-1)).join(' '); }
function tsQualTxt(p: TsPrompt): string { return t('ts_q_'+TS_QUALS.find(q=>q.tri===p.tri)!.id); }
function tsPromptText(p: TsPrompt): string {
  const name=noteTxt(p.lbl)+TRIADS[p.tri].short+' <small class="ts-q">'+tsQualTxt(p)+'</small>';
  const where=t('ts_on_set').replace('{s}', STRING_SETS[p.set].label);
  if(p.prog) return '<span class="drill-target">'+p.roman+' · '+name+'</span> <span class="dg-on">'+
    (p.first ? t('ts_any_inv') : t('ts_nearest'))+' · '+where+'</span>';
  return '<span class="drill-target">'+name+'</span> <span class="dg-on">'+tsInvName(p.inv)+' · '+where+'</span>';
}
function tsRenderBoard(): void {
  const el=document.getElementById('ts-board'); if(!el) return;
  const p=ts && ts.cur, strs=p ? tsSetStrings(p.set) : [];
  const shownStrs=p ? strs : [];
  const was=fretZoomOff; assignFretZoomOff(true);
  try{ withFretCap(capo+TS_TOP_FRET, ()=>{
    renderBoard(el, (pc,si,f)=>{
      if(f<capo && !(f===0 && capo===0)) return null;
      const d=document.createElement('div');
      const on=shownStrs.includes(si);
      d.className='dot quiz'+(on ? ' ts-on' : ' ts-off');
      d.dataset.si=String(si); d.dataset.f=String(f); d.tabIndex=on ? 0 : -1; d.setAttribute('role','button');
      d.setAttribute('aria-label', dgStringLabel(si)+', '+t('dg_fret_n').replace('{n}', f));
      if(p && ts!.picks[si]===f && !ts!.answered){ d.classList.add('ts-pick'); d.textContent=noteTxt(NOTES[pc]); }
      if(p && ts!.answered && ts!.shown){
        const k=strs.indexOf(si);
        if(k>=0 && ts!.shown[k]===f){ d.classList.add(ts!.lastOk ? 'shape' : 'dg-reveal'); d.textContent=tsFuncTxt(p, pc); }
        else if(ts!.picks[si]===f && !ts!.lastOk) d.classList.add('ts-wrong');
      }
      return d;
    });
    renderNums(document.getElementById('ts-nums')!);
  }); } finally{ assignFretZoomOff(was); }
}
function tsRender(): void {
  if(!ts) return;
  const st=TS_STAGES[ts.stage];
  renderStageRow('ts-stages', 'ts-stage-desc', tsStageId(), TS_STAGES.map(s=>({ name:tsStageName(s) })), 'st_how_round',
    ()=>{ if(ts){ ts.fresh=false; if(ts.running) tsStart(); else { ts.stage=tsStageNow(); tsRender(); } } }, ts.fresh);
  const pr=document.getElementById('ts-prompt');
  if(pr){
    if(ts.cur) pr.innerHTML=tsPromptText(ts.cur);
    else pr.textContent=ts.running ? '' : t('ts_ready');
  }
  const cnt=document.getElementById('ts-count'); if(cnt) cnt.textContent=ts.running ? Math.min(ts.done+1, ts.total)+' / '+ts.total : '';
  const fb=document.getElementById('ts-feedback');
  if(fb){
    if(ts.cur && ts.answered){ fb.className='dg-feedback '+(ts.lastOk ? 'good' : 'bad');
      const m=ts.micAns;
      const verdict=ts.lastOk ? t('ts_right') : m && m.offSet ? t('ts_wrong_strings').replace('{s}', STRING_SETS[ts.cur.set].label)
        : ts.far ? t('ts_wrong_far') : t('ts_wrong');
      fb.textContent=verdict+(m ? ' · '+t('ear_heard').replace('{x}', tsNotesTxt(m.heard)) : ''); }
    else if(ts.cur && (tsMic.on || tsMic.heard.length)){ fb.className='dg-feedback';
      fb.textContent=t('ts_heard').replace('{n}', tsMic.heard.length).replace('{x}', tsMic.heard.length ? ': '+tsNotesTxt(tsMic.heard) : ''); }
    else { fb.className='dg-feedback'; fb.textContent=''; }
  }
  const skip=document.getElementById('ts-skip'); if(skip){ skip.hidden=!(ts.cur && !ts.answered); skip.textContent=t('dg_skip'); }
  const hint=document.getElementById('ts-hint');
  if(hint) hint.textContent=t(tsMic.on ? 'ts_hint_mic' : (st.prog ? 'ts_hint_prog' : 'ts_hint'));
  const s=document.getElementById('ts-status'); if(s && !s.hidden && s.dataset.key) s.textContent=t(s.dataset.key);
  tsRenderBoard();
  applyDrillCtx();
}
function tsRenderSummary(pct: number): void {
  const review=Object.values(ts!.missed).slice(0, 4).map(p=>({ label:noteTxt(p.lbl)+TRIADS[p.tri].short+(p.prog ? '' : ' · '+tsInvName(p.inv)),
    open:()=>{ const qi=[0,1,10][p.tri]; assignChVoicing(0); assignChTriads(true); assignTrSet(p.set); assignTrInv(p.inv>=0 ? p.inv+1 : 0); setChord(p.pc, p.lbl, qi); openReference('harmony','chords'); } }));
  renderDrillSummary('ts-summary', 'ts-active', { review, again:tsStart, stats:[
    [pct+'%', t('drill_score')],
    [ts!.right+' / '+ts!.total, t('ts_played')],
    [t('st_n').replace('{n}', tsStageNow()+1).replace('{m}', TS_STAGES.length), ts!.fresh ? t('st_new') : tsStageName(TS_STAGES[tsStageNow()])] ] });
}

registerDrill({ id:'triads', area:'ts-area', setup:'ts-setup',
                play:tsToggle, playing:()=>!!(ts && ts.running), playKey:()=>(ts && ts.running) ? 'cm_stop' : 'cm_start',
                begin:tsBegin, end:tsEnd, isActive:()=>!!ts, refreshLang:()=>{ if(ts) tsRender(); },
                latency:false,
                // the last stage plays the key's progression
                key:()=>TS_STAGES[tsStageNow()].prog===true,
                onKey:()=>{ if(ts && ts.running && TS_STAGES[ts.stage].prog) tsStart(); },
                mic:()=>micSupported(), micOn:()=>tsMic.on, micListening:()=>!!tsMic.live, onMic:tsMicToggle,
                tracks:[{ id:'triads', kind:'recall', items:'tri', sess:'triads', label:'ts_title', scored:'mic' }] });

(function initTriads(){
  const b=document.getElementById('ts-board'); if(!b) return;
  const fire=(d: HTMLElement | null)=>{ if(d) tsTap(parseInt(d.dataset.si!,10), parseInt(d.dataset.f!,10)); };
  b.addEventListener('click', e=>fire((e.target as Element).closest<HTMLElement>('.dot.quiz')));
  b.addEventListener('keydown', e=>{ if(e.key!=='Enter'&&e.key!==' ') return; const d=(e.target as Element).closest<HTMLElement>('.dot.quiz'); if(!d) return; e.preventDefault(); fire(d); });
  const sk=document.getElementById('ts-skip'); if(sk) sk.onclick=tsSkip;
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && tsMic.on) tsMicStop(); });
})();
