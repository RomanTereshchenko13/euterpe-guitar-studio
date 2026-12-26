/* ===================== Drill: degrees on the neck =====================
   A root is lit on the neck and a degree is named ("♭7 from A"); you find that degree
   within reach of the root, on the guitar (the mic hears the pitch) or by tapping. This
   is the fretboard knowledge an improviser actually uses: not "where is G" but "where is
   the 3rd of the chord I'm on", from wherever the hand is. Fretboard-interval trainers
   teach the same shapes; this one adds the guitar itself as the answer.

   The reach is the hand around the root: three frets below it to four above, on every
   string. Any place of the degree's pitch inside it counts, in either octave — a 5th is
   two frets up on the next string or the same fret on the one below, and both are the
   shape. After a find every place of it in the reach is shown, so the shape is learnt as
   a family, not a single dot. The mic hears pitch, not place, so with it any octave of
   the degree counts.

   Each degree is a learner item ("deg:b7"). The ladder starts with the octave alone —
   the two octave shapes are the frame every other degree is found from — then the 5th
   and the two 3rds, and widens like the ear drills once each is found cleanly twice in a
   row. A level reached is kept: a later miss sends that degree back for review, but does
   not narrow the round again; "chord tones" and "all twelve" skip the ladder. The root starts on the key's
   tonic, so the degrees are the key's; "any root" moves it round all twelve. */
import { t } from '../core/03-i18n.ts';
import {
  NOTES, OPEN_MIDI, assignFretZoomOff, capo, fretZoomOff, mod, noteTxt, withFretCap,
} from '../core/04-constants.ts';
import { playCue, pluck } from '../audio/05-audio.ts';
import { renderBoard, renderNums, revealFrets, rippleDot, segButtons } from '../board/07-render-shared.ts';
import { keyLbl, keyRoot } from '../theory/08-chords.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import {
  applyDrillCtx, drillRecord, drillRunStarted, registerDrill, renderDrillSummary,
} from './13-drill-registry.ts';
import { itemTop, recordAttempt } from './13-learner.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { EAR_MASTERED, buildEarQueue } from './14-drill-ear.ts';
import { setGMode } from '../ui/15-1-context.ts';
import { openReference } from '../ui/15-3-nav.ts';


interface DgPlace { si: number; f: number }
/** one prompt: the degree, the root it is found from, and where it sits in reach */
interface DgPrompt { deg: string; st: number; rootSi: number; rootF: number; pc: number; lo: number; hi: number; places: DgPlace[] }
interface DgResult { deg: string; ms: number; ok: boolean; skipped?: boolean }
/** a round, while the drill is open */
interface DgRound {
  running: boolean; queue: string[]; total: number; done: number; cur: DgPrompt | null; last?: DgPrompt | null;
  t0: number; wrong: number; wrongThis: number; revealed: boolean; results: DgResult[];
  timer: ReturnType<typeof setTimeout> | null; nextTimer: ReturnType<typeof setTimeout> | null; finished: boolean;
}
export const DG_LEN = 12;                  // prompts in a round
export const DG_LIMITS = [5, 3, 2];        // seconds: a find inside this counts as known (2 s is playing speed)
const DG_BELOW = 3, DG_ABOVE = 4;   // the reach, in frets around the root
const DG_ROOT_FRETS = [1, 8];       // the root's fret above the capo: the reach stays inside frets 0–12
const DG_NEXT_MS = 900;             // a find stays on screen this long (its shape is the lesson)
const DG_DEAF_MS = 650;           // the "correct" chime rings ~0.5 s, plus the speakers' own delay
/* the twelve degrees by semitone; the ASCII name is the item id tail */
export const DG_NAMES = ['1','b2','2','b3','3','4','b5','5','b6','6','b7','7'];
export const DG_LEVELS: string[][] = [['1'], ['5','3','b3'], ['b7','7','4'], ['2','6','b6'], ['b2','b5']];
const DG_CHORD = ['1','b3','3','5','b7','7'];
const DG_SETS = ['grow', 'chord', 'all'];
const DG_ROOTSETS = ['low', 'any'];   // root on the 6th/5th strings (where chord roots live) | 6th to 2nd
const DG_ROOTPCS = ['key', 'any'];    // the root is the key's tonic | any of the twelve

// saved
export let dgSet = 'grow';
export function assignDgSet(v: typeof dgSet): void { dgSet=v; }
export let dgRoots = 'low';
export function assignDgRoots(v: typeof dgRoots): void { dgRoots=v; }
export let dgLimit = 1;
export function assignDgLimit(v: typeof dgLimit): void { dgLimit=v; }
export let dgRootPc = 'key';
export function assignDgRootPc(v: typeof dgRootPc): void { dgRootPc=v; }

export let dg: DgRound | null = null;
const dgMic: DrillMic = { on:false, live:null, starting:false, locker:null };

/* ---- pure helpers ---- */
/* as the neck drill names a degree: the root is lit, so its "1" is the octave, said as a
   word — a bare "8" reads as the 8th fret */
export function dgTxt(name: string): string { return name==='1' ? t('dg_octave') : name.replace('b','♭'); }
export function degTxt(name: string): string { return name.replace('b','♭'); }
function dgSt(name: string): number { return DG_NAMES.indexOf(name); }
export function dgItemId(name: string): string { return 'deg:'+name; }
/* mastered once found clean twice in a row, ever: a later miss brings the degree back
   for review, but the level you reached stays (itemTop) */
function dgMastered(name: string): boolean { return itemTop(dgItemId(name))>=EAR_MASTERED; }
export function dgLevel(): number { let k=0; while(k<DG_LEVELS.length-1 && DG_LEVELS[k].every(dgMastered)) k++; return k; }
/* the degrees a round deals */
export function dgPool(): string[] {
  if(dgSet==='chord') return DG_CHORD.slice();
  if(dgSet==='all') return DG_NAMES.slice();
  return ([] as string[]).concat(...DG_LEVELS.slice(0, dgLevel()+1));
}
function dgRootStrings(): number[] { return dgRoots==='any' ? [5,4,3,2,1] : [5,4]; }   // si: 5 = the 6th string
/* every place of the degree inside the reach of a root at (si, f) */
export function dgPlaces(rootSi: number, rootF: number, st: number): { pc: number; lo: number; hi: number; places: DgPlace[] } {
  const pc=mod(OPEN_MIDI[rootSi]+rootF+st, 12), lo=Math.max(capo, rootF-DG_BELOW), hi=rootF+DG_ABOVE, out: DgPlace[]=[];
  for(let si=0; si<6; si++) for(let f=lo; f<=hi; f++){
    if(si===rootSi && f===rootF) continue;   // the root itself is not its own octave
    if(mod(OPEN_MIDI[si]+f,12)===pc) out.push({ si, f });
  }
  return { pc, lo, hi, places:out };
}
/* a root that leaves the degree reachable: a string from the set, fret 1..8 above the
   capo; on the key's tonic when the root follows the key (every pitch class sits in that
   range on the 6th or the 5th string, so a place always exists) */
function dgRootSpots(st: number): { rootSi: number; rootF: number }[] {
  const out: { rootSi: number; rootF: number }[]=[];
  dgRootStrings().forEach(si=>{
    for(let f=capo+DG_ROOT_FRETS[0]; f<=capo+DG_ROOT_FRETS[1]; f++){
      if(dgRootPc==='key' && mod(OPEN_MIDI[si]+f,12)!==keyRoot) continue;
      if(dgPlaces(si, f, st).places.length) out.push({ rootSi:si, rootF:f });
    }
  });
  return out;
}
export function dgPickRoot(st: number, prev: DgPrompt | null | undefined): { rootSi: number; rootF: number } {
  let spots=dgRootSpots(st);
  if(!spots.length && dgRootPc==='key'){ const was=dgRootPc; dgRootPc='any'; spots=dgRootSpots(st); dgRootPc=was; }
  if(!spots.length) return { rootSi:dgRootStrings()[0], rootF:capo+3 };
  const fresh=spots.filter(s=>!(prev && prev.rootSi===s.rootSi && prev.rootF===s.rootF));
  const from=fresh.length ? fresh : spots;
  return from[Math.floor(Math.random()*from.length)];
}
function dgBuildQueue(): string[] { return buildEarQueue(dgPool(), DG_LEN); }
export function dgStringLabel(si: number): string { return t('dg_string_n').replace('{n}', si+1).replace('{s}', noteTxt(NOTES[mod(OPEN_MIDI[si],12)])); }
function dgMedianMs(rs: DgResult[]): number { const a=rs.map(r=>r.ms).sort((x,y)=>x-y); return a.length ? a[(a.length-1)>>1] : 0; }
function dgRootName(c: DgPrompt): string { return noteTxt(NOTES[mod(OPEN_MIDI[c.rootSi]+c.rootF,12)]); }

/* ---- the round ---- */
function dgBegin(): void {
  dg={ running:false, queue:[], total:0, done:0, cur:null, t0:0, wrong:0, wrongThis:0, revealed:false, results:[], timer:null, nextTimer:null, finished:false };
  const act=document.getElementById('dg-active'), sum=document.getElementById('dg-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  dgRenderBoard();
  dgRender();
}
function dgEnd(): void { dgClearTimers(); dgMicStop(); dg=null; }
function dgClearTimers(): void {
  if(!dg) return;
  if(dg.timer){ clearTimeout(dg.timer); dg.timer=null; }
  if(dg.nextTimer){ clearTimeout(dg.nextTimer); dg.nextTimer=null; }
}
function dgToggle(): void { if(!dg) return; if(dg.running) dgStop(); else dgStart(); }
export function dgStart(): void {
  if(!dg) return;
  dgClearTimers();
  Object.assign(dg, { running:true, finished:false, queue:dgBuildQueue(), done:0, wrong:0, results:[], cur:null });
  dg.total=dg.queue.length;
  const act=document.getElementById('dg-active'), sum=document.getElementById('dg-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  drillRunStarted();
  dgNext();
  dgRender();
}
export function dgStop(): void {
  if(!dg) return;
  dgClearTimers();
  dg.running=false; dg.cur=null;
  dgRenderBoard();
  dgRender();
}
export function dgNext(): void {
  if(!dg || !dg.running) return;
  dgClearTimers();
  if(!dg.queue.length){ dgFinish(); return; }
  const deg=dg.queue.shift()!, st=dgSt(deg), r=dgPickRoot(st, dg.cur || dg.last);
  const p=dgPlaces(r.rootSi, r.rootF, st);
  dg.cur={ deg, st, rootSi:r.rootSi, rootF:r.rootF, pc:p.pc, lo:p.lo, hi:p.hi, places:p.places };
  dg.wrongThis=0; dg.revealed=false; dg.t0=Date.now();
  if(dgMic.locker) dgMic.locker.reset();
  dgRenderBoard();
  dgFeedback('', '');
  dgPaintPrompt();
  if(!dgMic.on) pluck(OPEN_MIDI[r.rootSi]+r.rootF, 0, 1.2);   // the root sounds, so the ear has the reference too
  dg.timer=setTimeout(dgReveal, DG_LIMITS[dgLimit]*1000);
}
export function dgReveal(): void {
  if(!dg || !dg.cur) return;
  dg.timer=null; dg.revealed=true;
  dg.cur.places.forEach(p=>dgMarkDot(p.si, p.f, 'dg-reveal'));
  dgFeedback('dg_reveal', 'warn');
  dgPaintPrompt();
}
/* one answer, from the mic (a pitch: any octave of the degree) or a tap (a place in reach) */
export function dgHeard(midi: number): void {
  if(!dg || !dg.cur) return;
  const c=dg.cur, pc=mod(midi,12);
  if(pc===c.pc){ dgHit(); return; }
  if(pc===mod(OPEN_MIDI[c.rootSi]+c.rootF,12)) return;   // sounding the root to get your bearings is no answer
  dgMiss(pc);
}
export function dgTap(si: number, f: number): void {
  if(!dg || !dg.cur) return;
  const c=dg.cur;
  if(si===c.rootSi && f===c.rootF) return;              // the root: no answer
  if(f<c.lo || f>c.hi) return;                          // out of reach: not offered
  const pc=mod(OPEN_MIDI[si]+f,12);
  if(pc===c.pc){ dgHit(si, f); return; }
  dgMiss(pc, si, f);
}
function dgMiss(pc: number, si?: number, f?: number): void {
  const round=dg!, c=round.cur!;
  round.wrongThis++; round.wrong++;
  if(si!=null) dgMarkDot(si, f!, 'miss');
  const rootPc=mod(OPEN_MIDI[c.rootSi]+c.rootF,12);
  dgFeedback('dg_wrong', 'bad', dgTxt(DG_NAMES[mod(pc-rootPc,12)]));
  dgCue('wrong');
}
function dgHit(si?: number, f?: number): void {
  const round=dg!, c=round.cur!, ms=Date.now()-round.t0;
  const ok=round.wrongThis===0 && !round.revealed && ms<=DG_LIMITS[dgLimit]*1000;
  recordAttempt(dgItemId(c.deg), ok);
  round.results.push({ deg:c.deg, ms, ok });
  round.done++;
  dgClearTimers();
  // the lesson: every place of it in reach, the one you found ringed
  c.places.forEach(p=>dgMarkDot(p.si, p.f, 'shape'));
  if(si!=null){ dgMarkDot(si, f!, 'hit'); if(!dgMic.on) pluck(OPEN_MIDI[si]+f!); }
  dgCue(ok ? 'correct' : null);
  dgFeedback(ok ? 'dg_found' : 'dg_found_slow', ok ? 'good' : 'warn', (ms/1000).toFixed(1));
  round.last=c; round.cur=null;
  dgPaintPrompt();
  round.nextTimer=setTimeout(dgNext, DG_NEXT_MS);
}
export function dgSkip(): void {
  if(!dg || !dg.cur) return;
  const c=dg.cur;
  recordAttempt(dgItemId(c.deg), false);
  dg.results.push({ deg:c.deg, ms:Date.now()-dg.t0, ok:false, skipped:true });
  dg.done++; dg.last=c;
  dgNext();
}
function dgCue(kind: string | null): void {
  if(!kind) return;
  if(dgMic.locker) dgMic.locker.deafen(DG_DEAF_MS);
  playCue(kind);
}
function dgFinish(): void {
  dgClearTimers();
  const round=dg!;
  round.running=false; round.finished=true; round.cur=null;
  const n=round.results.length, okN=round.results.filter(r=>r.ok).length;
  const pct=n ? Math.round(okN/n*100) : 0;
  drillRecord('degfind:'+dgSet, pct);
  dgRenderSummary(pct, okN, n);
  dgRender();
}

/* ---- the mic ---- */
function dgMicToggle(): void { if(dgMic.on) dgMicStop(); else dgMicStart(); }
function dgMicStart(): void {
  if(dgMic.on || dgMic.starting) return;
  dgMic.starting=true; dgMic.on=true;
  dgStatus('mic_asking');
  const locker=dgMic.locker=pitchLocker(m=>dgHeard(m));
  pitchListen((m, lv)=>locker.feed(m, undefined, lv)).then(r=>{
    dgMic.starting=false;
    if(!dgMic.on || !dg || dgMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ dgMic.on=false; dgMic.locker=null; dgStatus(r.key, true); dgRender(); return; }
    dgMic.live=r;
    dgStatus(null);
    dgRender();
  });
  dgRender();
}
function dgMicStop(): void {
  dgMic.on=false; dgMic.starting=false; dgMic.locker=null;
  if(dgMic.live){ dgMic.live.stop(); dgMic.live=null; }
  dgStatus(null);
  if(dg) dgRender();
}
/* an error says why and that the round goes on by tapping; the mic button tries again */
function dgStatus(key: string | null, err?: boolean): void {
  const el=document.getElementById('dg-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  if(err) el.dataset.err='1'; else delete el.dataset.err;
  el.textContent=key ? t(key)+(err ? ' '+t('mic_unscored_tap') : '') : '';
  el.classList.toggle('is-err', !!(key && err));
  el.hidden=!key;
}

/* ---- DOM paint ---- */
function dgPaint(fn: () => void): void {
  const was=fretZoomOff; assignFretZoomOff(true);
  try{ return withFretCap(capo+12, fn); } finally{ assignFretZoomOff(was); }
}
/* the neck: the root lit, the reach around it open to a tap, the rest of the neck quiet */
function dgRenderBoard(): void {
  const el=document.getElementById('dg-board'); if(!el) return;
  const c=dg && (dg.cur || (dg.running ? dg.last : null));
  dgPaint(()=>{
    renderBoard(el, (pc,si,f)=>{
      if(f<capo && !(f===0 && capo===0)) return null;
      const d=document.createElement('div');
      const inReach=!!c && f>=c.lo && f<=c.hi;
      if(c && si===c.rootSi && f===c.rootF){
        d.className='dot dg-root'; d.textContent=noteTxt(NOTES[pc]);
        d.setAttribute('aria-label', t('dg_root_at').replace('{n}', noteTxt(NOTES[pc])).replace('{s}', si+1).replace('{f}', f));
        return d;
      }
      d.className='dot quiz'+(inReach?' dg-reach':'');
      d.dataset.si=String(si); d.dataset.f=String(f); d.tabIndex=inReach ? 0 : -1; d.setAttribute('role','button');
      d.setAttribute('aria-label', dgStringLabel(si)+', '+t('dg_fret_n').replace('{n}', f));
      return d;
    });
    renderNums(document.getElementById('dg-nums')!);
    if(c) revealFrets(el, [c.lo, c.hi]);
  });
  // the found shape stays on the neck between prompts
  if(dg && !dg.cur && dg.running && dg.last) dg.last.places.forEach(p=>dgMarkDot(p.si, p.f, 'shape'));
}
function dgMarkDot(si: number, f: number, kind: string): void {
  const d=document.querySelector<HTMLElement>('#dg-board .dot.quiz[data-si="'+si+'"][data-f="'+f+'"]'); if(!d) return;
  if(kind==='miss'){ d.classList.add('miss'); setTimeout(()=>d.classList.remove('miss'), 480); return; }
  d.classList.remove('dg-reveal');
  d.classList.add(kind);
  const c=dg!.cur || dg!.last;
  if(c) d.textContent=dgTxt(c.deg);
  if(kind==='hit') rippleDot(d);
}
function dgFeedback(key: string, tone: string, arg?: string | number): void {
  const el=document.getElementById('dg-feedback'); if(!el) return;
  el.className='dg-feedback'+(tone?' '+tone:'');
  el.textContent=key ? t(key).replace('{x}', arg==null?'':arg) : '';
}
function dgPaintPrompt(): void {
  const p=document.getElementById('dg-prompt'), cnt=document.getElementById('dg-count');
  const clock=document.getElementById('dg-clock'), skip=document.getElementById('dg-skip');
  const c=dg && dg.cur;
  if(p){
    if(c) p.innerHTML='<span class="drill-target">'+dgTxt(c.deg)+'</span> <span class="dg-on">'+t('dg_from').replace('{r}', dgRootName(c))+'</span>';
    else if(!dg || !dg.running) p.textContent=t('dg_ready');
  }
  if(cnt) cnt.textContent = dg && dg.running ? Math.min(dg.done+1, dg.total)+' / '+dg.total : '';
  if(clock){
    clock.hidden=!(c && !dg!.revealed);
    if(c && !dg!.revealed) clock.innerHTML='<i style="animation-duration:'+DG_LIMITS[dgLimit]+'s"></i>';
  }
  if(skip){ skip.hidden=!c; skip.textContent=t('dg_skip'); }
}
function dgRender(): void {
  if(!dg) return;
  const lv=dgLevel();
  segButtons('dg-sets', [{label:t('dg_set_grow').replace('{n}', lv+1).replace('{m}', DG_LEVELS.length)}, {label:t('dg_set_chord')}, {label:t('dg_set_all')}],
    DG_SETS.indexOf(dgSet), i=>dgSetup(()=>{ dgSet=DG_SETS[i]; }));
  segButtons('dg-roots', [{label:t('dg_roots_low')}, {label:t('dg_roots_any')}], DG_ROOTSETS.indexOf(dgRoots),
    i=>dgSetup(()=>{ dgRoots=DG_ROOTSETS[i]; }));
  segButtons('dg-rootpcs', [{label:t('dg_rootpc_key').replace('{k}', noteTxt(keyLbl))}, {label:t('dg_rootpc_any')}], DG_ROOTPCS.indexOf(dgRootPc),
    i=>dgSetup(()=>{ dgRootPc=DG_ROOTPCS[i]; }));
  segButtons('dg-limits', DG_LIMITS.map(s=>({label:s+' '+t('cm_sec')})), dgLimit, i=>dgSetup(()=>{ dgLimit=i; }));
  const pool=document.getElementById('dg-pool');
  if(pool) pool.textContent=t('dg_pool').replace('{d}', dgPool().map(dgTxt).join(' · '));
  const hint=document.getElementById('dg-hint');
  if(hint) hint.textContent=t(dgMic.on ? 'dg_hint_mic' : (micSupported() ? 'dg_hint_tap' : 'dg_hint_tap_nomic'));
  const st=document.getElementById('dg-status');
  if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
  dgPaintPrompt();
  applyDrillCtx();
}
function dgSetup(fn: () => void): void {
  fn(); saveState();
  if(dg && dg.running) dgStart(); else dgRender();
}
function dgRenderSummary(pct: number, okN: number, n: number): void {
  const round=dg!, rs=round.results, med=dgMedianMs(rs.filter(r=>!r.skipped));
  // the degrees to look at again: missed or slow, once each, as chord tones on the neck
  const missed=[...new Set(rs.filter(r=>!r.ok).map(r=>r.deg))];
  const review=missed.length ? [{ label:t('dg_review').replace('{d}', missed.map(dgTxt).join(' ')),
    open:()=>{ openReference('harmony','chords'); setGMode('deg'); } }] : [];
  renderDrillSummary('dg-summary', 'dg-active', { review, again:dgStart, stats:[
    [pct+'%', t('dg_known')],
    [okN+' / '+n, t('dg_in_time')],
    [(med/1000).toFixed(1)+' '+t('cm_sec'), t('dg_median')],
    [round.wrong, t('dg_wrong_notes')] ] });
}

registerDrill({ id:'degfind', area:'dg-area', setup:'dg-setup',
                play:dgToggle, playing:()=>!!(dg && dg.running), playKey:()=>(dg && dg.running) ? 'cm_stop' : 'cm_start',
                begin:dgBegin, end:dgEnd, isActive:()=>!!dg, refreshLang:dgRender,
                latency:false,
                // the root follows the key: the strip offers it, and a new key is the next prompt's root
                key:()=>dgRootPc==='key', onKey:()=>{ if(dg) dgRender(); },
                mic:()=>micSupported(), micOn:()=>dgMic.on, micListening:()=>!!dgMic.live, onMic:dgMicToggle,
                tracks:[{ id:'degfind', kind:'recall', items:'deg', sess:'degfind', label:'dg_title',
                          better:'high', unit:'pct', scored:'mic' }] });

(function initDegrees(){
  const b=document.getElementById('dg-board'); if(!b) return;
  const fire=(d: HTMLElement | null)=>{ if(d) dgTap(parseInt(d.dataset.si!,10), parseInt(d.dataset.f!,10)); };
  b.addEventListener('click', e=>fire((e.target as Element).closest<HTMLElement>('.dot.quiz')));
  b.addEventListener('keydown', e=>{ if(e.key!=='Enter'&&e.key!==' ') return; const d=(e.target as Element).closest<HTMLElement>('.dot.quiz'); if(!d) return; e.preventDefault(); fire(d); });
  const sk=document.getElementById('dg-skip'); if(sk) sk.onclick=dgSkip;
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && dgMic.on) dgMicStop(); });
})();
