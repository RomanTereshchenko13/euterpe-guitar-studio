/* ===================== Drill: improvise over the changes =====================
   The band plays a chord or a progression; the neck follows it bar by bar: the key's
   scale as quiet dots, the chord that is sounding as the bright ones, and on the bar's
   last beat the next chord's tones ringed — so you see where to land before you get
   there. Improvising is choosing notes against moving harmony; this puts the harmony on
   the neck while it moves.

   With the mic on it listens to what you play: each note flashes on the neck as a chord
   tone, a scale tone or outside, and every chord change asks one thing — did the first
   note you played in it land on a target (any chord tone, the 3rd, or the guide tones 3
   and 7)? A run of 4+ changes records the share you landed.

   Honest hearing: the guide guitar goes quiet while the mic listens (it plays chord
   tones, and would score itself), and the bass drops an octave, below where the pitch
   detector listens — headphones still help. Timing is judged in beats, not
   milliseconds: a note counts for a change from a quarter beat before it to one beat
   after, with the mic's own delay taken off.

   Stages (13-stages.ts) climb a harmony ladder with a target ladder beside it: a one-chord
   vamp where you land the root and leave rests (play two bars, rest two), two chords and
   any chord tone, the blues, the 3rd in a pop progression, then the 3rd or 7th through
   ii–V–I. The hints fade as you climb: the whole picture, then only the targets, then
   nothing but what you play. A stage counts a mic run of 8+ changes at ST_PASS_PCT that
   kept the rests quiet, two in a row. */
import { t } from '../core/03-i18n.ts';
import {
  NOTES, OPEN_MIDI, barBeats, mod, noteTxt, pulseSec, simpleName, spellNote,
} from '../core/04-constants.ts';
import type { ClockSpec } from '../audio/05-audio.ts';
import { addClock, audio, clearVisualQ, enqueueVisual, removeClock, strumMidi } from '../audio/05-audio.ts';
import type { BarChord, SeqPreset } from '../audio/06-backing.ts';
import {
  SEQ_PRESETS, bassNote, bassOn, clickOn, fifthInterval, grooveOn, hatHit, kickHit, metroClick,
  seq, seqStop, snareHit, stopLoop,
} from '../audio/06-backing.ts';
import {
  makeDot, renderBoard, renderNums, revealFrets, segButtons, withFretsFor,
} from '../board/07-render-shared.ts';
import {
  QUALITIES, chLbl, chQual, chRoot, gripsFor, keyLbl, keyRoot, labClass,
} from '../theory/08-chords.ts';
import { SCALES, boxWindow, isMajorFamily, scIdx } from '../theory/10-scales.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { applyDrillCtx, drillRecord, drillRunStarted, registerDrill } from './13-drill-registry.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import {
  ST_PASS_PCT, ST_PASS_RUNS, renderStageRow, stageAt, stageProg, stageRec, stageRun,
} from './13-stages.ts';
import { calMeasured, calOffsetSec } from './14-calibration.ts';
import { presetBars } from './14-drill-rhythm-2-guitar.ts';
import { LV_JAM_PCT, lvAfterJam, lvName, lvNow } from './14-levels.ts';


const IV_LAND_BEATS = 1;        // a change is landed by a target played within this many beats of it
const IV_EARLY_BEATS = 0.25;    // ...or this little ahead of it (anticipating the change is good playing)
export const IV_LOCK_LAT = 0.1;        // s: a lock fires ~this long after the note began (frames held + window)
const IV_FLASH_MS = 650;
export const IV_MIN_CHANGES = 4;       // fewer changes than this is not a result worth charting
export const IV_STAGE_MIN = 8;         // a stage counts runs of at least this many judged changes
const IV_TARGETS = ['root', 'chord', 'third', 'guide'];
const IV_HINTS = ['all', 'target', 'none'];
const IV_OVERS = ['stage', 'chord', 'prog'];

// saved
export let ivOver = 'stage';           // 'stage' (the stage's harmony) | 'chord' (the strip's chord) | 'prog'
export function assignIvOver(v: typeof ivOver): void { ivOver=v; }
export let ivProg = 0;                 // a SEQ_PRESETS index (default ii–V–I), or -1 = the ▶ drawer's
export function assignIvProg(v: typeof ivProg): void { ivProg=v; }
export let ivTarget = 'chord';
export function assignIvTarget(v: typeof ivTarget): void { ivTarget=v; }
export let ivPos = 1;                  // 0 = the whole neck, 1..5 = a scale position of the key
export function assignIvPos(v: typeof ivPos): void { ivPos=v; }
export let ivLabels = 'deg';           // 'deg' (against the chord) | 'names'
export function assignIvLabels(v: typeof ivLabels): void { ivLabels=v; }
export let ivHints = 'all';            // what the neck shows: 'all' · 'target' (only the targets) · 'none'
export function assignIvHints(v: typeof ivHints): void { ivHints=v; }
export let ivRest = false;             // play two bars, rest two
export function assignIvRest(v: typeof ivRest): void { ivRest=v; }

/** what a heard note is against the chord */
type IvKind = 'target' | 'chord' | 'scale' | 'out';
/** a chord change of the run: when, which bar, and whether a target landed on it */
interface IvChange { t: number; bar: number; ch: BarChord; judged: boolean; landed: boolean; rest: boolean }
interface IvScore { changes: number; landed: number; pct: number; restNoise: number; notes: number; chordPct: number; scalePct: number; short?: boolean }
interface IvStage { id: string; target: string; hints: string; rest: boolean; penta: boolean; maj: SeqPreset['steps']; min: SeqPreset['steps'] }
interface IvRun {
  bars: BarChord[]; bar: number; barN: number; pulse: number; playing: boolean; clock: ClockSpec | null;
  changes: IvChange[]; notes: number; chordN: number; scaleN: number; restNoise: number;
  grips: (number[][] & { bars?: BarChord[] }) | null; showNext: boolean; lastRun: IvScore | null; fresh: boolean;
  lvMoved?: ReturnType<typeof lvAfterJam>;
}
export let iv: IvRun | null = null;
export const ivMic: DrillMic = { on:false, live:null, starting:false, locker:null };

/* ---- what it is played over ----
   A major key takes the band's presets; a minor key gets its own, so a ii–V–I in A minor
   is Bm7♭5 · E7 · Am7 and not a major I that clashes with the scale. Same count, so the
   saved index means "the n-th progression of the key's family". */
export const IV_MINOR_PRESETS: SeqPreset[] = [
  { name:'iiø–V–i',      steps:[[2,9,1],[7,6,1],[0,8,2]] },
  { name:'i–VI–III–VII', steps:[[0,1,1],[8,0,1],[3,0,1],[10,0,1]] },
  { name:'i–iv–v',       steps:[[0,1,1],[5,1,1],[7,1,1]] },
  { name:'i–iv–V',       steps:[[0,1,1],[5,1,1],[7,6,1]] },
  { name:'Minor blues',  steps:[[0,8,1],[0,8,1],[0,8,1],[0,8,1],[5,8,1],[5,8,1],[0,8,1],[0,8,1],[8,6,1],[7,6,1],[0,8,1],[7,6,1]] },
];
function ivPresets(): SeqPreset[] { return isMajorFamily(scIdx) ? SEQ_PRESETS : IV_MINOR_PRESETS; }
/* the stages: harmony in the key's family, the target, how much the neck shows, rests */
export const IV_STAGES: IvStage[] = [
  { id:'root',  target:'root',  hints:'all',    rest:true,  penta:true,  maj:[[0,0,4]],          min:[[0,1,4]] },
  { id:'two',   target:'chord', hints:'target', rest:false, penta:true,  maj:[[0,0,2],[5,0,2]],  min:[[0,1,2],[5,1,2]] },
  { id:'blues', target:'chord', hints:'target', rest:false, penta:true,  maj:SEQ_PRESETS[4].steps, min:IV_MINOR_PRESETS[4].steps },
  { id:'third', target:'third', hints:'target', rest:false, penta:false, maj:SEQ_PRESETS[1].steps, min:IV_MINOR_PRESETS[1].steps },
  { id:'guide', target:'guide', hints:'none',   rest:false, penta:false, maj:SEQ_PRESETS[0].steps, min:IV_MINOR_PRESETS[0].steps },
];
export function ivStageNow(): number { return stageAt('improv', IV_STAGES.length); }
function ivStage(): IvStage { return IV_STAGES[ivStageNow()]; }
export function ivStageName(st: IvStage): string { return t('iv_st_'+st.id); }
/* picking a stage sets the drill up as the stage asks */
export function ivApplyStage(i: number): void {
  const st=IV_STAGES[i];
  ivOver='stage'; ivTarget=st.target; ivHints=st.hints; ivRest=st.rest;
}
/* a run counts toward the stage only when the drill is set up as the stage (fewer hints
   than it shows are fine) */
export function ivMatchesStage(): boolean {
  const st=ivStage();
  return ivOver==='stage' && ivTarget===st.target && ivRest===st.rest && IV_HINTS.indexOf(ivHints)>=IV_HINTS.indexOf(st.hints);
}
function ivYoursOffered(): boolean { return seq.length>0; }
export function ivBars(): BarChord[] {
  if(ivOver==='stage'){ const st=ivStage(); return presetBars({ steps: isMajorFamily(scIdx) ? st.maj : st.min }); }
  if(ivOver!=='prog') return [{ pc:chRoot, qi:chQual, lbl:chLbl }];
  if(ivProg<0 && ivYoursOffered()){
    const out: BarChord[]=[]; seq.forEach(st=>{ for(let k=0;k<Math.max(1,st.bars);k++) out.push({ pc:st.pc, qi:st.qi, lbl:st.lbl }); });
    return out;
  }
  const ps=ivPresets();
  return presetBars(ps[ivProg] || ps[0]);
}
export function ivChordName(ch: BarChord | null | undefined): string { return ch ? noteTxt(ch.lbl)+QUALITIES[ch.qi].short : ''; }
/* the chord's tones as pc → { lab, deg } */
function ivTones(ch: { pc: number; qi: number }): Record<number, { lab: string; deg: number }> {
  const q=QUALITIES[ch.qi], m: Record<number, { lab: string; deg: number }>={};
  q.iv.forEach((x,i)=>{ m[mod(ch.pc+x,12)]={ lab:q.lab[i], deg:q.deg[i] }; });
  return m;
}
/* is pc a target of chord ch under the current setting? */
export function ivIsTarget(pc: number, ch: { pc: number; qi: number }, target?: string): boolean {
  const m=ivTones(ch)[pc]; if(!m) return false;
  target=target||ivTarget;
  if(target==='root') return m.deg===1;
  if(target==='third') return m.deg===3;
  if(target==='guide') return m.deg===3 || m.deg===7;
  return true;
}
/* the scale the neck shows: the key's, or on the early stages its pentatonic */
function ivPenta(): boolean { return ivOver==='stage' && ivStage().penta; }
export function ivScalePcs(): Set<number> {
  const iv = ivPenta() ? (isMajorFamily(scIdx) ? [0,2,4,7,9] : [0,3,5,7,10]) : SCALES[scIdx].iv;
  return new Set(iv.map(x=>mod(keyRoot+x,12)));
}
/* what a heard note is against the chord: 'target' · 'chord' · 'scale' · 'out' */
export function ivClassify(pc: number, ch: { pc: number; qi: number }): IvKind {
  if(ivIsTarget(pc, ch)) return 'target';
  if(ivTones(ch)[pc]) return 'chord';
  if(ivScalePcs().has(pc)) return 'scale';
  return 'out';
}
/* the change a note heard at audio time `tt` belongs to: the last one begun, or the next
   one if it is only a little away (an anticipated landing) */
function ivChangeAt(tt: number): IvChange | null {
  if(!iv || !iv.changes.length) return null;
  const early=IV_EARLY_BEATS*pulseSec();
  let c=null;
  for(const ch of iv.changes){ if(ch.t <= tt+early) c=ch; else break; }
  return c;
}
/* changes whose landing window has closed by audio time `now` */
function ivClosed(now: number): IvChange[] { const w=IV_LAND_BEATS*pulseSec(); return iv!.changes.filter(c=>!c.rest && c.t+w < now); }
export function ivScore(now: number): IvScore {
  const closed=ivClosed(now), landed=closed.filter(c=>c.landed).length;
  return { changes:closed.length, landed, pct: closed.length ? Math.round(landed/closed.length*100) : 0, restNoise:iv!.restNoise,
           notes:iv!.notes, chordPct: iv!.notes ? Math.round(iv!.chordN/iv!.notes*100) : 0,
           scalePct: iv!.notes ? Math.round(iv!.scaleN/iv!.notes*100) : 0 };
}

/* ---- lifecycle ---- */
function beginImprov(): void {
  // a first visit on the stages starts set up as the stage
  if(ivOver==='stage' && !stageProg.improv) ivApplyStage(ivStageNow());
  iv={ bars:ivBars(), bar:0, barN:0, pulse:-1, playing:false, clock:null, changes:[], notes:0, chordN:0, scaleN:0, restNoise:0, grips:null, showNext:false, lastRun:null, fresh:false };
  renderImprov();
}
function endImprov(): void {
  ivStop();
  ivMicStop();
  iv=null;
}
export function ivToggle(): void { if(iv && iv.playing) ivStop(); else ivPlay(); }
export function ivPlay(): void {
  if(!iv || iv.playing) return;
  audio();
  stopLoop(); seqStop();
  drillRunStarted();
  Object.assign(iv, { bars:ivBars(), bar:0, barN:0, pulse:-1, playing:true, changes:[], notes:0, chordN:0, scaleN:0, restNoise:0, grips:null, showNext:false, lastRun:null, fresh:false });
  iv.clock={ interval:()=>pulseSec(), tick:(time,count)=>ivTick(time,count) };
  addClock(iv.clock);
  renderImprov();
}
export function ivStop(): void {
  if(!iv || !iv.playing) return;
  if(iv.clock){ removeClock(iv.clock); iv.clock=null; }
  clearVisualQ();
  iv.playing=false; iv.pulse=-1; iv.showNext=false;
  const ctx=audio(), sc=ivScore(ctx ? ctx.currentTime+60 : Infinity);   // every window has closed now
  if(ivMic.on && sc.changes>=IV_MIN_CHANGES){
    const over = ivOver==='stage' ? 'stage-'+ivStage().id : ivOver==='prog' ? (ivProg<0 ? 'yours' : ivPresets()[ivProg].name) : 'chord';
    drillRecord('improv:'+over+':'+ivTarget, sc.pct);
    iv.lastRun=sc;
    // a stage counts a long enough run set up as the stage
    if(ivMatchesStage() && sc.changes>=IV_STAGE_MIN){
      const pass = sc.pct>=ST_PASS_PCT && !(ivRest && sc.restNoise>0);
      const moved=stageRun('improv', pass, IV_STAGES.length);
      if(moved==='up'){ ivApplyStage(ivStageNow()); iv.fresh=true; }
      saveState();
    }
  } else iv.lastRun = ivMic.on && sc.changes ? Object.assign({ short:true }, sc) : null;
  // the level's jam (14-levels.ts): what the run did for the level, said under the result
  iv.lvMoved = ivMic.on ? lvAfterJam(iv.lastRun) : null;
  iv.bar=0; iv.barN=0;
  renderImprov();
}
function ivMidis(): number[] {
  if(!iv!.grips || iv!.grips.bars!==iv!.bars){ iv!.grips=gripsFor(iv!.bars); iv!.grips.bars=iv!.bars; }
  return iv!.grips[iv!.bar] || [];
}
/* The band under an improvisation, one pulse: the guide guitar strums on the change and
   softer mid-bar (quiet while the mic listens: it plays chord tones and would score
   itself), the drawer's Bass and Drums, the bass an octave down while the mic listens
   (below where the pitch detector hears), and the click when asked — or when the mic
   listens with no band, so there is still a beat. Shared by Improvise within limits. */
export function ivBand(time: number, pulse: number, n: number, ch: { pc: number; qi: number }, midis: () => number[], micOn: boolean): void {
  const p=pulseSec(), mid=Math.floor(n/2);
  if(!micOn){
    if(pulse===0) strumMidi(midis(), time, 0.62, 0.026, +1);
    else if(pulse===mid) strumMidi(midis(), time, 0.38, 0.02, +1);
  }
  const bassOct = micOn ? 24 : 36;
  if(bassOn){
    if(pulse===0) bassNote(time, bassOct+ch.pc, p*(mid||1)*0.95, 0.95);
    if(pulse===mid && mid>0) bassNote(time, bassOct+ch.pc+fifthInterval(ch.qi), p*(n-mid)*0.9, 0.8);
  }
  if(grooveOn){
    hatHit(time, pulse===0 ? 1 : 0.6);
    if(pulse===0 || pulse===mid) kickHit(time, pulse===0 ? 1 : 0.85);
    if(n>=4 && pulse%2===1) snareHit(time, 0.8);
  }
  if((clickOn || (!bassOn && !grooveOn && micOn))) metroClick(time, pulse===0);
}
export function ivTick(time: number, count: number): void {
  if(!iv) return;
  const n=barBeats(), pulse=count%n;
  if(pulse===0 && count>0){ iv.bar=(iv.bar+1)%iv.bars.length; iv.barN++; }
  iv.pulse=pulse;
  const ch=iv.bars[iv.bar], nxt=ivNextChord(iv.bar);
  const rest=ivRestBar(iv.barN);
  if(pulse===0) iv.changes.push({ t:time, bar:iv.bar, ch, judged:false, landed:false, rest });
  ivBand(time, pulse, n, ch, ivMidis, ivMic.on);
  enqueueVisual(time, ()=>{
    if(!iv) return;
    iv.showNext = pulse===n-1 && ivChangesNext(iv.bar) && !ivRestBar(iv.barN+1);
    if(pulse===0 || iv.showNext) ivPaintBoard();
    ivPaintStage(ch, nxt, pulse, rest);
  });
}
/* play two bars, rest two: is bar n (counted from the start) a rest? */
export function ivRestBar(n: number): boolean { return ivRest && Math.floor(n/2)%2===1; }
/* the chord the next change brings (the next bar with a different chord), or none when
   the whole loop is one chord */
export function ivNextChord(bar: number): BarChord | null {
  const bs=iv!.bars, cur=bs[bar];
  for(let k=1;k<bs.length;k++){ const c=bs[(bar+k)%bs.length]; if(c.pc!==cur.pc || c.qi!==cur.qi) return c; }
  return null;
}
/* does the chord change at the next bar line? */
function ivChangesNext(bar: number): boolean { const bs=iv!.bars, a=bs[bar], b=bs[(bar+1)%bs.length]; return a.pc!==b.pc || a.qi!==b.qi; }

/* ---- the mic ---- */
function ivMicToggle(): void { if(ivMic.on) ivMicStop(); else ivMicStart(); if(iv) renderImprov(); }
function ivMicStart(): void {
  if(ivMic.on || ivMic.starting) return;
  ivMic.on=true; ivMic.starting=true;
  ivStatus('mic_asking');
  const locker=pitchLocker(m=>ivHeard(m));
  ivMic.locker=locker;
  pitchListen(m=>locker.feed(m)).then(r=>{
    ivMic.starting=false;
    if(!ivMic.on || !iv || ivMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ ivMic.on=false; ivMic.locker=null; ivStatus(r.key); renderImprov(); return; }
    ivMic.live=r; ivStatus(null); renderImprov();
  });
}
function ivMicStop(): void {
  ivMic.on=false; ivMic.starting=false; ivMic.locker=null;
  if(ivMic.live){ ivMic.live.stop(); ivMic.live=null; }
  ivStatus(null);
}
function ivStatus(key: string | null): void {
  const el=document.getElementById('iv-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : ''; el.hidden=!key;
}
/* One note heard. `at` is the audio time the note began (tests pass it; live it is now,
   less the lock's own delay and the measured round trip). */
export function ivHeard(midi: number, at?: number): IvKind | 'rest' | null {
  if(!iv) return null;
  // below the lowest open string is the bass bleeding in, not the guitar
  if(midi < Math.min(...OPEN_MIDI)) return null;
  const ctx=audio();
  const tt = (typeof at==='number') ? at : (ctx ? ctx.currentTime : 0) - IV_LOCK_LAT - (calMeasured() ? calOffsetSec() : 0);
  const pc=mod(midi,12);
  const c=iv.playing ? ivChangeAt(tt) : null;
  const ch=c ? c.ch : iv.bars[iv.bar];
  const kind=ivClassify(pc, ch);
  if(iv.playing){
    iv.notes++;
    if(kind==='target' || kind==='chord') iv.chordN++;
    if(kind!=='out') iv.scaleN++;
    // a note in a rest breaks it; otherwise the first note inside a change's window decides it
    if(c && c.rest){ iv.restNoise++; ivFlash(midi, 'out'); ivPaintHud(); return 'rest'; }
    if(c && !c.judged && tt <= c.t + IV_LAND_BEATS*pulseSec()){ c.judged=true; c.landed = kind==='target'; }
  }
  ivFlash(midi, kind);
  ivPaintHud();
  return kind;
}

/* ---- DOM paint ---- */
function ivWindow(): [number, number] | null { return ivPos ? boxWindow(ivPos) : null; }
export function ivPaintBoard(): void {
  const el=document.getElementById('iv-board'); if(!el || !iv) return;
  const ch=iv.bars[iv.bar], nxt=ivNextChord(iv.bar);
  const cur=ivTones(ch), next=iv.showNext && nxt ? ivTones(nxt) : null, scale=ivScalePcs(), win=ivWindow();
  // the hints: every dot is drawn, so what you play still lights up; the ones the
  // setting hides are invisible until heard
  const hid = (cls: string) => ivHints==='none' || (ivHints==='target' && cls!=='target' && cls!=='next') ? ' iv-hid' : '';
  const inWin=(f: number)=>!win || (f>=win[0] && f<=win[1]);
  const label=(pc: number, m: { lab: string; deg: number }, c: BarChord)=> ivLabels==='names' ? spellNote(c.lbl, pc, m.deg) : m.lab;
  withFretsFor(win, ()=>{
    renderBoard(el, (pc,si,f)=>{
      if(!inWin(f)) return null;
      const m=cur[pc], nm=next && next[pc];
      let d=null;
      if(m){
        const tg=ivIsTarget(pc, ch);
        d=makeDot(labClass(m.lab)+' iv-tone'+(tg ? ' iv-target' : '')+hid(tg ? 'target' : 'chord'), label(pc, m, ch), OPEN_MIDI[si]+f);
      } else if(nm && (ivHints==='all' || ivIsTarget(pc, nxt!))){
        d=makeDot('iv-ghost'+hid('next'), label(pc, nm, nxt!), OPEN_MIDI[si]+f);
      } else if(scale.has(pc)){
        // unlabelled in degree mode: their degrees would be the key's, the bright ones' the chord's
        d=makeDot('iv-scale'+hid('scale'), ivLabels==='names' ? simpleName(pc, keyLbl) : '', OPEN_MIDI[si]+f);
      }
      if(d){ d.dataset.si=String(si); d.dataset.f=String(f); if(nm) d.classList.add('iv-next'); if(!d.textContent) d.setAttribute('aria-label', simpleName(pc, keyLbl)); }
      return d;
    });
    renderNums(document.getElementById('iv-nums')!);
    if(win) revealFrets(el, win);
  });
}
function ivFlash(midi: number, kind: IvKind): void {
  document.querySelectorAll<HTMLElement>('#iv-board .dot[data-midi="'+midi+'"]').forEach(d=>{
    d.classList.remove('iv-heard-target','iv-heard-chord','iv-heard-scale','iv-heard-out');
    void d.offsetWidth;    // restart the animation on a repeated note
    d.classList.add('iv-heard-'+kind);
    setTimeout(()=>d.classList.remove('iv-heard-'+kind), IV_FLASH_MS);
  });
  const fb=document.getElementById('iv-heard');
  if(fb){ fb.className='iv-heard '+kind; fb.textContent=noteTxt(NOTES[mod(midi,12)])+' · '+t('iv_kind_'+kind); }
}
function ivPaintStage(ch: BarChord, nxt: BarChord | null, pulse: number, rest: boolean): void {
  const now=document.getElementById('iv-now'), nx=document.getElementById('iv-next');
  if(now) now.textContent=ivChordName(ch);
  if(nx) nx.textContent = nxt ? ivChordName(nxt) : '';
  const nb=document.getElementById('iv-next-box'); if(nb) nb.hidden = !nxt;
  const ph=document.getElementById('iv-phase');
  if(ph){ ph.hidden=!ivRest; ph.textContent=t(rest ? 'iv_rest_bar' : 'iv_play_bar'); ph.classList.toggle('rest', !!rest); }
  const bt=document.getElementById('iv-beats');
  if(bt){
    const n=barBeats();
    if(bt.children.length!==n) bt.innerHTML=Array.from({length:n},(_,k)=>'<span class="co-beat" data-k="'+k+'"></span>').join('');
    bt.querySelectorAll<HTMLElement>('.co-beat').forEach(d=>d.classList.toggle('on', +d.dataset.k! ===pulse));
  }
}
function ivPaintHud(): void {
  const el=document.getElementById('iv-hud'); if(!el || !iv) return;
  const ctx=audio();
  const sc = iv.playing ? ivScore(ctx ? ctx.currentTime : 0) : iv.lastRun;
  const show = ivMic.on && (iv.playing || !!iv.lastRun);
  el.hidden=!show;
  if(!show || !sc) { if(show) el.innerHTML=''; return; }
  const stat=(v: string | number,l: string)=>'<div class="pp-stat"><div class="pp-val">'+v+'</div><div class="pp-lab">'+l+'</div></div>';
  el.innerHTML='<div class="pp-stats">'+
    stat(sc.landed+' / '+sc.changes, t('iv_landed_'+ivTarget))+
    (ivRest ? stat(sc.restNoise, t('iv_rest_noise')) : '')+
    stat(sc.chordPct+'%', t('iv_chord_pct'))+
    stat(sc.scalePct+'%', t('iv_scale_pct'))+
    stat(sc.notes, t('iv_notes'))+'</div>'+
    (!iv.playing && sc.short ? '<p class="iv-note">'+t('iv_too_short')+'</p>' : '')+
    (!iv.playing && iv.lvMoved ? '<p class="iv-note lv-note">'+(iv.lvMoved==='up' ? t('lv_up').replace('{x}', lvName(lvNow()))
      : iv.lvMoved==='top' ? t('lv_top') : iv.lvMoved==='wait' ? t('lv_jam_wait_run') : iv.lvMoved==='miss' ? t('lv_jam_miss').replace('{p}', LV_JAM_PCT)
      : t('lv_jam_count').replace('{k}', stageRec('levels').ok).replace('{n}', ST_PASS_RUNS))+'</p>' : '');
}
export function renderImprov(): void {
  if(!iv) return;
  renderStageRow('iv-stages', 'iv-stage-desc', 'improv', IV_STAGES.map(s=>({ name:ivStageName(s) })), 'st_how_scored',
    i=>{ ivSet(()=>ivApplyStage(i)); if(iv) iv.fresh=false; }, iv.fresh, ivMatchesStage());
  segButtons('iv-over', IV_OVERS.map(k=>({label:t(k==='stage' ? 'iv_over_stage' : k==='prog' ? 'pl_prog' : 'pl_chord')})), IV_OVERS.indexOf(ivOver), i=>ivSet(()=>{ ivOver=IV_OVERS[i]; }));
  segButtons('iv-hints', IV_HINTS.map(k=>({label:t('iv_hints_'+k)})), IV_HINTS.indexOf(ivHints), i=>ivSet(()=>{ ivHints=IV_HINTS[i]; }));
  segButtons('iv-rest', [{label:t('iv_rest_off')},{label:t('iv_rest_on')}], ivRest?1:0, i=>ivSet(()=>{ ivRest=!!i; }));
  const pr=document.getElementById('iv-progs-row'); if(pr) pr.hidden = ivOver!=='prog';
  const yours=ivYoursOffered(), cur=(ivProg<0 && !yours) ? 0 : ivProg;
  const progs=ivPresets().map(p=>({label:p.name}));
  if(yours) progs.push({label:t('sp_yours')});
  segButtons('iv-progs', progs, cur<0 ? progs.length-1 : cur, i=>ivSet(()=>{ ivProg = (yours && i===progs.length-1) ? -1 : i; }));
  segButtons('iv-targets', IV_TARGETS.map(k=>({label:t('iv_target_'+k)})), IV_TARGETS.indexOf(ivTarget), i=>ivSet(()=>{ ivTarget=IV_TARGETS[i]; }));
  segButtons('iv-pos', [{label:t('frets_all')}].concat([1,2,3,4,5].map(n=>({label:String(n)}))), ivPos, i=>ivSet(()=>{ ivPos=i; }));
  segButtons('iv-labels', [{label:t('iv_labels_deg')},{label:t('iv_labels_names')}], ivLabels==='names'?1:0, i=>ivSet(()=>{ ivLabels=i?'names':'deg'; }));
  const hint=document.getElementById('iv-hint');
  if(hint) hint.textContent=t(ivMic.on ? 'iv_hint_mic' : (micSupported() ? 'iv_hint' : 'iv_hint_nomic'));
  const st=document.getElementById('iv-status'); if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
  const lg=document.getElementById('iv-legend');
  if(lg){
    lg.hidden = ivHints==='none';
    lg.innerHTML='<span><i class="dot iv-leg-target"></i>'+t('iv_leg_target')+'</span>'+
      (ivHints==='all' ? '<span><i class="dot iv-leg-chord"></i>'+t('iv_leg_chord')+'</span>'+
                         '<span><i class="dot iv-scale"></i>'+t(ivPenta() ? 'iv_leg_penta' : 'iv_leg_scale')+'</span>' : '')+
      '<span><i class="dot iv-ghost iv-next"></i>'+t('iv_leg_next')+'</span>';
  }
  const hd=document.getElementById('iv-heard'); if(hd && !ivMic.on){ hd.textContent=''; hd.className='iv-heard'; }
  if(!iv.playing){ iv.bars=ivBars(); if(iv.bar>=iv.bars.length) iv.bar=0; }
  ivPaintBoard();
  ivPaintStage(iv.bars[iv.bar], ivNextChord(iv.bar), iv.pulse, iv.playing && ivRestBar(iv.barN));
  ivPaintHud();
  applyDrillCtx();
}
/* a setup change: saved; a run in progress follows along (the score is kept — the
   target is per change, judged when it happens) */
function ivSet(fn: () => void): void {
  fn(); saveState();
  if(iv){
    if(iv.playing){ iv.bars=ivBars(); iv.grips=null; if(iv.bar>=iv.bars.length) iv.bar=0; }
    renderImprov();
  }
}

registerDrill({ id:'improv', area:'iv-area', tempo:true, setup:'iv-setup',
                // a progression is laid on the key; one chord is the strip's chord. The scale
                // under it is always the key's.
                key:true, chord:()=>ivOver==='chord',
                play:ivToggle, playing:()=>!!(iv && iv.playing),
                begin:beginImprov, end:endImprov, isActive:()=>!!iv, refreshLang:renderImprov,
                latency:false,
                mic:()=>micSupported(), micOn:()=>ivMic.on, onMic:ivMicToggle,
                onKey:()=>{ if(!iv) return; ivSet(()=>{}); },
                tracks:[{ id:'improv', kind:'perf', sess:'improv', label:'iv_title',
                          better:'high', unit:'pct', scored:'mic' }] });

(function initImprov(){
  if(!document.getElementById('iv-area')) return;
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && ivMic.on){ ivMicStop(); if(iv) renderImprov(); } });
})();
