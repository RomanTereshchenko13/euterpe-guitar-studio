/* ===================== Drill: find the note on the guitar =====================
   The app names a note and a string; you find it, on the guitar (the mic hears the pitch)
   or by tapping the neck. Knowing the fretboard means finding a note fast, so a find
   counts as known only when it is clean (no wrong note first) and inside the time limit.
   Seconds, not milliseconds: at this scale neither touch nor mic latency matters.

   Two ways to drill:
     • On a string — random notes on the strings you pick (start with the bass strings:
       they are where chord roots live).
     • Every string — one note on all six strings, low to high: the octave map that lets
       you see the same note everywhere.

   Each string × note is its own learner item ("fret:A2:G"), named by the open string's
   pitch so another tuning is another set of facts. A round starts with what is due.

   The mic hears pitch, not which string: G3 on the D string reads the same as G3 on the
   A string. On one string within frets 0–12 a note has one pitch (two at the open string
   and the 12th fret), so the right pitch is the right place unless you played the same
   pitch on a neighbouring string — the hint says so rather than pretend otherwise. */
import { t } from '../core/03-i18n.ts';
import {
  FLAT_MAP, NOTES, OPEN_MIDI, assignFretZoomOff, capo, fretZoomOff, mod, noteTxt, spellNote,
  withFretCap,
} from '../core/04-constants.ts';
import { playCue, pluck } from '../audio/05-audio.ts';
import { renderBoard, renderNums, rippleDot, segButtons } from '../board/07-render-shared.ts';
import { keyLbl, keyRoot } from '../theory/08-chords.ts';
import { GAP_DEG, SCALES, sKeyName, scIdx } from '../theory/10-scales.ts';
import { NAT, assignNtRoot } from '../theory/11-notes-circle-lang.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import {
  applyDrillCtx, drillRecord, drillRunStarted, registerDrill, renderDrillSummary,
} from './13-drill-registry.ts';
import { learner, recordAttempt } from './13-learner.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { openReference } from '../ui/15-3-nav.ts';


/** one prompt: a string and a note on it */
interface FfAsk { si: number; pc: number }
interface FfResult { si: number; pc: number; ms: number; ok: boolean; revealed: boolean; skipped?: boolean }
/** a round, while the drill is open */
interface FfRound {
  running: boolean; queue: FfAsk[]; total: number; done: number;
  cur: { si: number; pc: number; midis: Set<number>; frets: number[] } | null; lastSi?: number;
  t0: number; wrong: number; wrongThis: number; revealed: boolean; results: FfResult[];
  timer: ReturnType<typeof setTimeout> | null; nextTimer: ReturnType<typeof setTimeout> | null; finished: boolean;
}
export const FF_LEN = 12;                 // prompts in a round
export const FF_LIMITS = [8, 5, 3];       // seconds: a find inside this counts as known
const FF_FRET_SPAN = 12;           // frets above the capo (or the nut): every note once, open/12 twice
const FF_NEXT_MS = 700;            // a hit stays on screen this long before the next prompt
const FF_DEAF_MS = 450;            // after the app's own cue the mic ignores the speakers
const FF_NOTESETS = ['nat', 'all', 'key'];

// saved
export let ffMode = 'string';             // 'string' | 'across'
export function assignFfMode(v: typeof ffMode): void { ffMode=v; }
export let ffStrings = [false, false, false, false, true, true];   // per si (high → low): 6th + 5th
export function assignFfStrings(v: typeof ffStrings): void { ffStrings=v; }
export let ffNotes = 'nat';
export function assignFfNotes(v: typeof ffNotes): void { ffNotes=v; }
export let ffLimit = 1;
export function assignFfLimit(v: typeof ffLimit): void { ffLimit=v; }

export let ffx: FfRound | null = null;
const ffMic: DrillMic = { on:false, live:null, starting:false, locker:null };

/* ---- pure helpers ---- */
function drillShuffle<T>(a: T[]): T[] { a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const tmp=a[i]; a[i]=a[j]; a[j]=tmp; } return a; }
function ffStringId(si: number): string { const m=OPEN_MIDI[si]; return NOTES[mod(m,12)]+(Math.floor(m/12)-1); }
export function ffItemId(si: number, pc: number): string { return 'fret:'+ffStringId(si)+':'+NOTES[pc]; }
function ffLo(): number { return capo; }
function ffHi(): number { return capo+FF_FRET_SPAN; }
/* every fret of `pc` on string si inside the drill's span, and the pitch each sounds */
export function ffTargets(si: number, pc: number): { frets: number[]; midis: Set<number> } {
  const frets: number[]=[], midis=new Set<number>();
  for(let f=ffLo(); f<=ffHi(); f++){ if(mod(OPEN_MIDI[si]+f,12)===pc){ frets.push(f); midis.add(OPEN_MIDI[si]+f); } }
  return { frets, midis };
}
/* the notes a round asks for: naturals, all twelve, or the key's own scale */
function ffPcs(): number[] {
  if(ffNotes==='all') return NOTES.map((_,pc)=>pc);
  if(ffNotes==='key') return SCALES[scIdx].iv.map(iv=>mod(keyRoot+iv,12));
  return NAT.map(n=>NOTES.indexOf(n));
}
/* a note as the round names it: in the key, as the key spells it; otherwise a natural,
   or both names of a sharp/flat (you need to find F♯ when a chart says G♭) */
export function ffNoteName(pc: number): string {
  if(ffNotes==='key'){
    const s=SCALES[scIdx], seven=s.iv.length===7, i=s.iv.findIndex(iv=>mod(keyRoot+iv,12)===pc);
    if(i>=0) return spellNote(keyLbl, pc, seven ? i+1 : GAP_DEG[s.iv[i]]);
  }
  return FLAT_MAP[pc] ? noteTxt(NOTES[pc])+'/'+noteTxt(FLAT_MAP[pc]) : noteTxt(NOTES[pc]);
}
function ffStringList(): number[] { const a: number[]=[]; ffStrings.forEach((on,si)=>{ if(on) a.push(si); }); return a.length ? a : [5]; }
function ffDue(si: number, pc: number, now: number): boolean { const it=learner.items[ffItemId(si,pc)]; return !it || it.due<=now; }
function ffSeenItem(si: number, pc: number): boolean { return !!learner.items[ffItemId(si,pc)]; }

/* A round's prompts. On a string: due items first (most overdue, then never seen), then
   the rest, never the same string and note twice running. Every string: two notes, each
   on all six strings low → high, the notes with most strings due first. */
export function ffBuildQueue(now?: number): FfAsk[] {
  now=(typeof now==='number')?now:Date.now();
  const pcs=ffPcs();
  if(ffMode==='across'){
    const order=drillShuffle(pcs).map(pc=>({ pc, due:OPEN_MIDI.reduce((n,_,si)=>n+(ffDue(si,pc,now)?1:0), 0) }))
      .sort((a,b)=>b.due-a.due);
    const out: FfAsk[]=[];
    order.slice(0, Math.max(1, Math.floor(FF_LEN/6))).forEach(o=>{ for(let si=5; si>=0; si--) out.push({ si, pc:o.pc }); });
    return out;
  }
  const all: FfAsk[]=[]; ffStringList().forEach(si=>pcs.forEach(pc=>all.push({ si, pc })));
  const item=(x: FfAsk)=>learner.items[ffItemId(x.si,x.pc)];
  const due=drillShuffle(all.filter(x=>ffSeenItem(x.si,x.pc) && item(x).due<=now)).sort((a,b)=>item(a).due-item(b).due);
  const fresh=drillShuffle(all.filter(x=>!ffSeenItem(x.si,x.pc)));
  const rest=drillShuffle(all.filter(x=>ffSeenItem(x.si,x.pc) && item(x).due>now));
  const pool=due.concat(fresh, rest), out=[];
  // a small pool (one string, the key's 5 notes) repeats rather than end the round short
  while(out.length<FF_LEN && pool.length){
    const prev=out[out.length-1];
    let i=pool.findIndex(x=>!prev || x.pc!==prev.pc);
    if(i<0) i=0;
    out.push(pool.splice(i,1)[0]);
    if(!pool.length && out.length<FF_LEN && all.length>1) pool.push(...drillShuffle(all));
  }
  return out;
}

/* ---- the round ---- */
function beginFretFind(): void {
  ffx={ running:false, queue:[], total:0, done:0, cur:null, t0:0, wrong:0, wrongThis:0, revealed:false, results:[], timer:null, nextTimer:null, finished:false };
  const act=document.getElementById('ff-active'), sum=document.getElementById('ff-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  ffRenderBoard();
  renderFretFind();
}
function endFretFind(): void {
  ffClearTimers();
  ffMicStop();
  ffx=null;
}
function ffClearTimers(): void {
  if(!ffx) return;
  if(ffx.timer){ clearTimeout(ffx.timer); ffx.timer=null; }
  if(ffx.nextTimer){ clearTimeout(ffx.nextTimer); ffx.nextTimer=null; }
}
/* ▶: start a round, or stop the one running */
export function ffToggle(): void {
  if(!ffx) return;
  if(ffx.running){ ffStop(); return; }
  ffStart();
}
export function ffStart(): void {
  if(!ffx) return;
  ffClearTimers();
  Object.assign(ffx, { running:true, finished:false, queue:ffBuildQueue(), done:0, wrong:0, results:[], cur:null });
  ffx.total=ffx.queue.length;
  const act=document.getElementById('ff-active'), sum=document.getElementById('ff-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  drillRunStarted();
  ffRenderBoard();
  ffNext();
  renderFretFind();
}
export function ffStop(): void {
  if(!ffx) return;
  ffClearTimers();
  ffx.running=false; ffx.cur=null;
  ffRenderBoard();
  renderFretFind();
}
export function ffNext(): void {
  if(!ffx || !ffx.running) return;
  ffClearTimers();
  if(!ffx.queue.length){ ffFinish(); return; }
  const q=ffx.queue.shift(), tg=ffTargets(q!.si, q!.pc);
  ffx.cur={ si:q!.si, pc:q!.pc, midis:tg.midis, frets:tg.frets }; ffx.lastSi=q!.si;
  ffx.wrongThis=0; ffx.revealed=false; ffx.t0=Date.now();
  if(ffMic.locker) ffMic.locker.reset();
  ffClearMarks();
  ffFeedback('', '');
  ffPaintPrompt();
  ffx.timer=setTimeout(ffReveal, FF_LIMITS[ffLimit]*1000);
}
/* time is up: show where it is; the prompt waits until you play (or tap) it, or Skip */
export function ffReveal(): void {
  if(!ffx || !ffx.cur) return;
  ffx.timer=null; ffx.revealed=true;
  ffx.cur.frets.forEach(f=>ffMarkDot(ffx!.cur!.si, f, 'reveal'));
  ffFeedback('ff_reveal', 'warn', ffx.cur.frets.join(' · '));
  ffPaintPrompt();
}
/* one answer, from the mic (a pitch) or a tap (a place) */
export function ffHeard(midi: number): void {
  if(!ffx || !ffx.cur) return;
  const c=ffx.cur;
  if(c.midis.has(midi)){ ffHit(midi-OPEN_MIDI[c.si]); return; }
  if(mod(midi,12)===c.pc){ ffFeedback('ff_octave', 'warn', ffStringLabel(c.si)); return; }
  ffMiss(mod(midi,12));
}
export function ffTap(si: number, f: number): void {
  if(!ffx || !ffx.cur) return;
  const c=ffx.cur, pc=mod(OPEN_MIDI[si]+f,12);
  if(si===c.si && pc===c.pc && c.frets.includes(f)){ ffHit(f); return; }
  if(pc===c.pc){ ffFeedback('ff_octave', 'warn', ffStringLabel(c.si)); return; }
  ffMiss(pc, si, f);
}
function ffMiss(pc: number, si?: number, f?: number): void {
  ffx!.wrongThis++; ffx!.wrong++;
  if(si!=null) ffMarkDot(si, f!, 'miss');
  ffFeedback('ff_wrong', 'bad', ffNoteName(pc));
  ffCue('wrong');
}
function ffHit(f?: number): void {
  const c=ffx!.cur, ms=Date.now()-ffx!.t0;
  const ok=ffx!.wrongThis===0 && !ffx!.revealed && ms<=FF_LIMITS[ffLimit]*1000;
  recordAttempt(ffItemId(c!.si, c!.pc), ok);
  ffx!.results.push({ si:c!.si, pc:c!.pc, ms, ok, revealed:ffx!.revealed });
  ffx!.done++;
  ffClearTimers();
  ffMarkDot(c!.si, f!, 'hit');
  if(!ffMic.on) pluck(OPEN_MIDI[c!.si]+f!);
  ffCue(ok ? 'correct' : null);
  ffFeedback(ok ? 'ff_found' : 'ff_found_slow', ok ? 'good' : 'warn', (ms/1000).toFixed(1));
  ffx!.cur=null;
  ffPaintPrompt();
  ffx!.nextTimer=setTimeout(ffNext, FF_NEXT_MS);
}
/* a skipped prompt is a miss; the answer shows on the way out */
export function ffSkip(): void {
  if(!ffx || !ffx.cur) return;
  const c=ffx.cur;
  recordAttempt(ffItemId(c.si, c.pc), false);
  ffx.results.push({ si:c.si, pc:c.pc, ms:Date.now()-ffx.t0, ok:false, revealed:true, skipped:true });
  ffx.done++;
  ffNext();
}
/* the cue is pitched and the mic hears the speakers: it goes deaf for the cue */
function ffCue(kind: string | null): void {
  if(!kind) return;
  if(ffMic.locker) ffMic.locker.deafen(FF_DEAF_MS);
  playCue(kind);
}
function ffMedianMs(rs: FfResult[]): number { const a=rs.map(r=>r.ms).sort((x,y)=>x-y); return a.length ? a[(a.length-1)>>1] : 0; }
function ffFinish(): void {
  ffClearTimers();
  ffx!.running=false; ffx!.finished=true; ffx!.cur=null;
  const n=ffx!.results.length, okN=ffx!.results.filter(r=>r.ok).length;
  const pct=n ? Math.round(okN/n*100) : 0;
  drillRecord('fretfind:'+ffMode, pct);
  ffRenderSummary(pct, okN, n);
  renderFretFind();
}

/* ---- the mic: the header's 🎤 switches between playing and tapping ---- */
function ffMicToggle(): void { if(ffMic.on) ffMicStop(); else ffMicStart(); }
function ffMicStart(): void {
  if(ffMic.on || ffMic.starting) return;
  ffMic.starting=true; ffMic.on=true;
  ffStatus('mic_asking');
  ffMic.locker=pitchLocker(m=>ffHeard(m));
  const locker=ffMic.locker;
  pitchListen(m=>locker.feed(m)).then(r=>{
    ffMic.starting=false;
    // switched off (or the drill closed) while the prompt was up
    if(!ffMic.on || !ffx || ffMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ ffMic.on=false; ffMic.locker=null; ffStatus(r.key); renderFretFind(); return; }
    ffMic.live=r;
    ffStatus(null);
    renderFretFind();
  });
  renderFretFind();
}
function ffMicStop(): void {
  ffMic.on=false; ffMic.starting=false; ffMic.locker=null;
  if(ffMic.live){ ffMic.live.stop(); ffMic.live=null; }
  ffStatus(null);
  if(ffx) renderFretFind();
}
function ffStatus(key: string | null): void {
  const el=document.getElementById('ff-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : '';
  el.hidden=!key;
}

/* ---- the fretboard map: what you know, string by string ----
   Frets 0–11 of every string (each note once), coloured by that string × note item:
   not met · missed last time · learning (found 1–2 times running) · known (3+). */
export function ffItemState(si: number, pc: number): string {
  const it=learner.items[ffItemId(si,pc)];
  if(!it || !it.seen) return 'new';
  if(it.streak>=3) return 'known';
  if(it.streak>=1) return 'learning';
  return 'weak';
}
export function ffMapStats(): { known: number; met: number; total: number } {
  let known=0, met=0;
  for(let si=0; si<6; si++) for(let pc=0; pc<12; pc++){ const s=ffItemState(si,pc); if(s==='known') known++; if(s!=='new') met++; }
  return { known, met, total:72 };
}
function ffMapHTML(): string {
  const st=ffMapStats();
  let rows='';
  for(let si=0; si<6; si++){
    let cells='';
    for(let f=0; f<12; f++){
      const pc=mod(OPEN_MIDI[si]+f,12), s=ffItemState(si,pc);
      cells+='<span class="ffm-cell ffm-'+s+'" title="'+ffStringLabel(si)+' · '+noteTxt(NOTES[pc])+'">'+noteTxt(NOTES[pc])+'</span>';
    }
    rows+='<div class="ffm-row"><span class="ffm-lab">'+(si+1)+'</span>'+cells+'</div>';
  }
  return '<div class="ffm-head"><span>'+t('ff_map')+'</span><span class="ffm-count">'+
    t('ff_map_known').replace('{k}', st.known).replace('{n}', st.total)+'</span></div>'+
    '<div class="ffm-grid">'+rows+'</div>'+
    '<div class="ffm-legend"><span class="ffm-cell ffm-known"></span>'+t('ff_map_k')+
    '<span class="ffm-cell ffm-learning"></span>'+t('ff_map_l')+
    '<span class="ffm-cell ffm-weak"></span>'+t('ff_map_w')+
    '<span class="ffm-cell ffm-new"></span>'+t('ff_map_n')+'</div>';
}
function ffRenderMap(hostId: string): void { const el=document.getElementById(hostId); if(el) el.innerHTML=ffMapHTML(); }

/* ---- DOM paint ---- */
function ffStringLabel(si: number): string { return t('ff_string_n').replace('{n}', si+1).replace('{s}', noteTxt(NOTES[mod(OPEN_MIDI[si],12)])); }
/* the drill's own window, whatever the saved zoom: the nut (or the capo) to 12 above it */
function ffPaint(fn: () => void): void {
  const was=fretZoomOff; assignFretZoomOff(true);
  try{ return withFretCap(ffHi(), fn); } finally{ assignFretZoomOff(was); }
}
function ffRenderBoard(): void {
  const el=document.getElementById('ff-board'); if(!el) return;
  ffPaint(()=>{
    renderBoard(el, (pc,si,f)=>{
      if(f<ffLo() && !(f===0 && capo===0)) return null;
      const d=document.createElement('div'); d.className='dot quiz';
      d.dataset.si=String(si); d.dataset.f=String(f); d.tabIndex=-1; d.setAttribute('role','button');
      d.setAttribute('aria-label', ffStringLabel(si)+', '+t('ff_fret_n').replace('{n}', f));
      return d;
    });
    renderNums(document.getElementById('ff-nums')!);
  });
  ffMarkString();
}
/* the target string stands out, and only its dots take a tap or the keyboard */
function ffMarkString(): void {
  // between prompts the string just found stays lit, with its find on it
  const si=ffx && ffx.cur ? ffx.cur.si : (ffx && ffx.running && ffx.lastSi!=null ? ffx.lastSi : -1);
  document.querySelectorAll('#ff-board .srow').forEach((row,i)=>{
    row.classList.toggle('ff-target', i===si);
    row.querySelectorAll<HTMLElement>('.dot.quiz').forEach(d=>{ d.tabIndex = i===si ? 0 : -1; });
  });
}
function ffClearMarks(): void {
  document.querySelectorAll('#ff-board .dot.quiz').forEach(d=>{ d.classList.remove('hit','miss','reveal'); d.textContent=''; });
  ffMarkString();
}
function ffMarkDot(si: number, f: number, kind: string): void {
  const d=document.querySelector('#ff-board .dot.quiz[data-si="'+si+'"][data-f="'+f+'"]'); if(!d) return;
  if(kind==='miss'){ d.classList.add('miss'); setTimeout(()=>d.classList.remove('miss'), 480); return; }
  d.classList.remove('reveal');
  d.classList.add(kind);
  d.textContent=ffNoteName(mod(OPEN_MIDI[si]+f,12)).split('/')[0];
  if(kind==='hit') rippleDot(d);
}
function ffFeedback(key: string, tone: string, arg?: string | number): void {
  const el=document.getElementById('ff-feedback'); if(!el) return;
  el.className='ff-feedback'+(tone?' '+tone:'');
  el.textContent=key ? t(key).replace('{x}', arg==null?'':arg) : '';
}
function ffPaintPrompt(): void {
  const p=document.getElementById('ff-prompt'), cnt=document.getElementById('ff-count');
  const clock=document.getElementById('ff-clock'), skip=document.getElementById('ff-skip');
  const c=ffx && ffx.cur;
  if(p){
    if(c) p.innerHTML='<span class="drill-target">'+ffNoteName(c.pc)+'</span> <span class="ff-on">'+ffStringLabel(c.si)+'</span>';
    else if(!ffx || !ffx.running) p.textContent=t('ff_ready');
  }
  if(cnt) cnt.textContent = ffx && ffx.running ? Math.min(ffx.done+1, ffx.total)+' / '+ffx.total : '';
  if(clock){
    clock.hidden=!(c && !ffx!.revealed);
    // restart the bar: a fresh element, so the animation runs from full each prompt
    if(c && !ffx!.revealed) clock.innerHTML='<i style="animation-duration:'+FF_LIMITS[ffLimit]+'s"></i>';
  }
  if(skip){ skip.hidden=!c; skip.textContent=t('ff_skip'); }
  ffMarkString();
}
function renderFretFind(): void {
  if(!ffx) return;
  segButtons('ff-modes', [{label:t('ff_mode_string')}, {label:t('ff_mode_across')}], ffMode==='across'?1:0,
    i=>ffSet(()=>{ ffMode = i ? 'across' : 'string'; }));
  // the strings, 6th first (as a player counts them); at least one stays on
  const sh=document.getElementById('ff-strings');
  if(sh){
    sh.closest<HTMLElement>('.row')!.hidden = ffMode!=='string';
    sh.innerHTML='';
    for(let si=5; si>=0; si--){
      const b=document.createElement('button'); b.type='button';
      b.className='btn'+(ffStrings[si]?' active':''); b.setAttribute('aria-pressed', ffStrings[si]?'true':'false');
      b.textContent=(si+1)+' '+noteTxt(NOTES[mod(OPEN_MIDI[si],12)]);
      b.onclick=()=>ffSet(()=>{ const next=ffStrings.slice(); next[si]=!next[si]; if(next.some(Boolean)) ffStrings=next; });
      sh.appendChild(b);
    }
  }
  segButtons('ff-notes', [{label:t('ff_notes_nat')}, {label:t('ff_notes_all')},
    {label:t('ff_notes_key').replace('{k}', noteTxt(keyLbl)+' '+sKeyName(SCALES[scIdx]))}],
    FF_NOTESETS.indexOf(ffNotes), i=>ffSet(()=>{ ffNotes=FF_NOTESETS[i]; }));
  segButtons('ff-limits', FF_LIMITS.map(s=>({label:s+' '+t('cm_sec')})), ffLimit, i=>ffSet(()=>{ ffLimit=i; }));
  ffRenderMap('ff-map');
  const hint=document.getElementById('ff-hint');
  if(hint) hint.textContent=t(ffMic.on ? 'ff_hint_mic' : (micSupported() ? 'ff_hint_tap' : 'ff_hint_tap_nomic'));
  const st=document.getElementById('ff-status');
  if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
  ffPaintPrompt();
  applyDrillCtx();
}
/* a setup change: saved, and a round in progress starts over on the new setup */
function ffSet(fn: () => void): void {
  fn(); saveState();
  if(ffx && ffx.running) ffStart(); else renderFretFind();
}
function ffRenderSummary(pct: number, okN: number, n: number): void {
  const rs=ffx!.results, med=ffMedianMs(rs.filter(r=>!r.skipped));
  // what to look at again: the misses and the slow finds, once each, slowest first
  const seen: Record<string, 1>={}, review=rs.filter(r=>!r.ok).sort((a,b)=>b.ms-a.ms).filter(r=>{ const k=r.si+':'+r.pc; if(seen[k]) return false; seen[k]=1; return true; })
    .slice(0, 6).map(r=>({ label:ffNoteName(r.pc).split('/')[0]+' · '+(r.si+1),
      open:()=>{ assignNtRoot(NOTES[r.pc]); openReference('scales','notes'); saveState(); } }));
  renderDrillSummary('ff-summary', 'ff-active', { review, again:ffStart, stats:[
    [pct+'%', t('ff_known')],
    [okN+' / '+n, t('ff_in_time')],
    [(med/1000).toFixed(1)+' '+t('cm_sec'), t('ff_median')],
    [ffx!.wrong, t('ff_wrong_notes')] ] });
  // the map, after the round: where this round moved it
  const sum=document.getElementById('ff-summary');
  if(sum){ const m=document.createElement('div'); m.className='ff-map'; m.innerHTML=ffMapHTML(); sum.insertBefore(m, sum.querySelector('.drill-actions')); }
}

registerDrill({ id:'fretfind', area:'ff-area', setup:'ff-setup',
                key:()=>ffNotes==='key',
                play:ffToggle, playing:()=>!!(ffx && ffx.running), playKey:()=>(ffx && ffx.running) ? 'cm_stop' : 'cm_start',
                begin:beginFretFind, end:endFretFind, isActive:()=>!!ffx, refreshLang:renderFretFind,
                // the mic hears pitch: no latency to measure, so no calibration offer
                latency:false,
                mic:()=>micSupported(), micOn:()=>ffMic.on, onMic:ffMicToggle,
                onKey:()=>{ if(!ffx) return; if(ffNotes==='key' && ffx.running) ffStart(); else renderFretFind(); },
                // it replaced Name notes (v2.21.0): that drill's rounds stay in its history
                tracks:[{ id:'fretfind', kind:'recall', items:'fret', sess:'fretfind', reads:['notes'], label:'ff_title',
                          better:'high', unit:'pct', scored:'mic', first:true }] });

(function initFretFind(){
  const b=document.getElementById('ff-board'); if(!b) return;
  const fire=(d: HTMLElement | null)=>{ if(d) ffTap(parseInt(d.dataset.si!,10), parseInt(d.dataset.f!,10)); };
  b.addEventListener('click', e=>fire((e.target as Element).closest<HTMLElement>('.dot.quiz')));
  b.addEventListener('keydown', e=>{ if(e.key!=='Enter'&&e.key!==' ') return; const d=(e.target as Element).closest<HTMLElement>('.dot.quiz'); if(!d) return; e.preventDefault(); fire(d); });
  const sk=document.getElementById('ff-skip'); if(sk) sk.onclick=ffSkip;
  // a hidden tab gives the mic back (the tuner releases every user then); 🎤 turns it on again
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && ffMic.on) ffMicStop(); });
})();
