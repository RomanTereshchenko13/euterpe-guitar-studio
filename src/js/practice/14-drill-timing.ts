/* ===================== Drill: Subdivision & timing =====================
   Pick a subdivision (quarters → 16ths) and a tempo; an accented click ticks the grid
   (bar downbeat > beat > subdivision), a visual grid pulses each slot, and the key's
   scale is walked note by note in one box so there is something to play. With the mic
   on, a scored run (13-scored.ts). A run of ≥1 bar records a session: its score is the
   bars, its `err` the mean timing error — and the track is read on that error (metric
   'err'), so a coach run is recorded unscored, which still keeps it from falling due.
   Stages (SD_STAGES) walk the subdivisions and then groupings across the barline. */
import { lang, t } from '../core/03-i18n.ts';
import { OPEN_MIDI, beat, mod, noteTxt, tempo } from '../core/04-constants.ts';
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
import { saveState, setTempo } from '../state/12-toolbar-state.ts';
import { applyDrillCtx, drillRecord, drillRunStarted, registerDrill } from './13-drill-registry.ts';
import { scoredErr, scoredRun } from './13-scored.ts';
import { renderStageRow, stageAt, stageRun, stageScoredPass } from './13-stages.ts';


/* subdivisions per beat; en/uk inline so the i18n check only guards the I18N table */
interface Subdiv { id: string; div: number; en: string; uk: string }

/** a timing run, while the drill is open */
interface SdRun {
  playing: boolean; clock: ClockSpec | null; count: number; bars: number; div: number;
  path: NeckNote[]; pathIdx: number; fresh: boolean; tempo0?: number; top?: number; topShown?: number;
}
export const SUBDIVS: Subdiv[] = [
  { id:'quarter',   div:1, en:'Quarter notes', uk:'Чвертки' },
  { id:'eighth',    div:2, en:'Eighth notes',  uk:'Вісімки' },
  { id:'triplet',   div:3, en:'Triplets',      uk:'Тріолі' },
  { id:'sixteenth', div:4, en:'Sixteenths',    uk:'Шістнадцятки' },
];
function sdSubName(s: Subdiv): string { return lang==='en'?s.en:s.uk; }
/* What the walk plays: the scale straight, or one of the sequences every teacher gives
   to turn a scale into lines — in 3rds, groups of 3, groups of 4 — up, then back down. */
export const SD_SEQS = [
  { id:'line',   en:'Straight',     uk:'Підряд' },
  { id:'thirds', en:'In 3rds',      uk:'Терціями' },
  { id:'threes', en:'Groups of 3',  uk:'Групи по 3' },
  { id:'fours',  en:'Groups of 4',  uk:'Групи по 4' },
];
/* the speed trainer: the tempo climbs this much every SD_RAMP_BARS bars, to SD_RAMP_MAX,
   and goes back where it started when the run stops */
export const SD_RAMP_STEP = 5, SD_RAMP_BARS = 4, SD_RAMP_MAX = 200;
export const SD_BEATS = 4;   // the grid is always one 4/4 bar — it does not follow the time signature
/* Groupings across the barline (Saindon's odd groupings): the notes are played in groups
   of 3 or 5 and the first of each group is accented, while the click keeps the beat. A
   group of 3 sixteenths lands on a different part of the beat each time, and only comes
   back to the downbeat after three bars — the feel of a phrase that ignores the barline,
   which is what playing "over the bar" in a solo needs. */
export const SD_GROUPS = [0, 3, 5];
/* The stages (13-stages.ts): the subdivision ladder, then the groupings over sixteenths.
   A stage counts a mic run the scoring trusts (stageScoredPass), at its own settings. */
export const SD_STAGES: { id: string; sub: number; group: number }[] = [
  { id:'q',  sub:0, group:0 }, { id:'8', sub:1, group:0 }, { id:'3', sub:2, group:0 },
  { id:'16', sub:3, group:0 }, { id:'g3', sub:3, group:3 }, { id:'g5', sub:3, group:5 },
];

export let sdSub = 1;        // index into SUBDIVS (default eighths)
export function assignSdSub(v: typeof sdSub): void { sdSub=v; }
let sdPos = 1;        // neck box (1–5, boxWindow) the scale is walked inside
export function assignSdPos(v: typeof sdPos): void { sdPos=v; }
export let sdNotes = true;   // walk a scale note per tick (off = pure metronome grid)
export function assignSdNotes(v: typeof sdNotes): void { sdNotes=v; }
export let sdSeq = 0;        // index into SD_SEQS
export function assignSdSeq(v: typeof sdSeq): void { sdSeq=v; }
export let sdRamp = false;   // the speed trainer
export function assignSdRamp(v: typeof sdRamp): void { sdRamp=v; }
export let sdGroup = 0;      // SD_GROUPS value: 0 = accents on the beat, 3 / 5 = groups across the barline
export function assignSdGroup(v: typeof sdGroup): void { sdGroup=v; }
export let sd: SdRun | null = null;
let sdLit: HTMLElement | null = null;     // the currently-lit board dot (so we can clear it next tick)
// sd = { playing, clock, count, bars, div, path, pathIdx }

/* Every grid tick is a slot you're expected to play, so the tolerance is half a
   subdivision — wider would steal the neighbouring slot's note. */
export const sdScore = scoredRun({
  micId:'drill-ctx-mic', statusId:'sd-status', scoreId:'sd-score', countKey:'on_played',
  tol:()=>beat()/(sd?sd.div:2)/2,
  onChange:()=>{ if(sd) renderTiming(); },
});

/* the key's scale notes inside the box, walked up then down (turnarounds not repeated),
   so consecutive notes are neighbours. Returns [{si,f,midi}…]. */
function sdWin(): [number, number] { return boxWindow(sdPos)||[0,4]; }
export function sdPath(): NeckNote[] {
  const s=SCALES[scIdx], win=sdWin(), lo=win[0], hi=win[1];
  const scPcs=new Set(s.iv.map(iv=>mod(keyRoot+iv,12))), pool: NeckNote[]=[];
  for(let si=0; si<6; si++) for(let f=lo; f<=hi; f++){ const midi=OPEN_MIDI[si]+f; if(scPcs.has(midi%12)) pool.push({si, f, midi}); }
  pool.sort((a,b)=>a.midi-b.midi);
  if(pool.length<2) return pool;
  // a grouping plays the scale in its own groups, so the accent starts each group of notes
  const seq = sdGroup===3 ? 'threes' : sdGroup===5 ? 'fives' : (SD_SEQS[sdSeq] ? SD_SEQS[sdSeq].id : 'line');
  return sdSequence(pool.length, seq).map(i=>pool[i]);
}
/* the walk as indices into the box's n notes (lowest first): up, then the mirror image
   down, the turnaround not played twice */
export function sdSequence(n: number, id: string): number[] {
  if(n<2) return [...Array(n).keys()];
  const up: number[]=[], down: number[]=[];
  if(id==='thirds' && n>=3){
    for(let i=0; i+2<n; i++) up.push(i, i+2);
    for(let i=n-1; i-2>=0; i--) down.push(i, i-2);
  } else if((id==='threes' && n>=3) || (id==='fours' && n>=4) || (id==='fives' && n>=5)){
    const g=id==='threes' ? 3 : id==='fours' ? 4 : 5;
    for(let i=0; i+g<=n; i++) for(let k=0; k<g; k++) up.push(i+k);
    for(let i=n-1; i-g+1>=0; i--) for(let k=0; k<g; k++) down.push(i-k);
  } else {
    const line=[...Array(n).keys()];
    return line.concat(line.slice(1,-1).reverse());
  }
  // as the method books write them: the top turns the pattern around, so it sounds twice
  return up.concat(down);
}

/* a 3-level click on the cue bus: bar downbeat (2) > beat (1) > subdivision (0) */
function sdClick(when: number, level: 0 | 1 | 2): void { woodClick(when, level); }

/* ---- lifecycle ---- */
function beginTiming(): void {
  sd={ playing:false, clock:null, count:0, bars:0, div:SUBDIVS[sdSub].div, path:[], pathIdx:0, fresh:false };
  sdScore.clearScore();
  sdApplyStage();          // the drill opens on its stage; the rows below can still change it
  sdRenderBoard();
  renderTiming();
}
function endTiming(): void {
  sdStop();
  sdScore.release();     // never leave the mic open behind a closed drill
  sd=null; sdLit=null;
}
export function sdToggle(): void { if(sd && sd.playing) sdStop(); else sdPlay(); }
function sdPlay(): void {
  if(!sd || sd.playing) return;
  audio();
  stopLoop();   // don't fight the reference loop / progression
  seqStop();
  drillRunStarted();                             // fold the setup — the run owns the screen
  sd.playing=true; sd.count=0; sd.bars=0; sd.pathIdx=0; sd.tempo0=tempo; sd.top=tempo; sd.topShown=0;
  sd.div=SUBDIVS[sdSub].div; sd.path=sdPath();
  sdScore.begin();                               // before the clock: a tick must not
  sd.clock={ interval:()=>beat()/sd!.div, tick:(time,count)=>sdTick(time,count) };
  addClock(sd.clock);       // ...land in a run we then reset
  renderTiming();
}
function sdStop(): void {
  if(!sd || !sd.playing) return;
  if(sd.clock){ removeClock(sd.clock); sd.clock=null; }
  clearVisualQ();
  sd.playing=false;
  // the speed trainer hands the tempo back; the top it reached stays on screen
  if(sd.tempo0 && tempo!==sd.tempo0){ sd.topShown=sd.top; setTempo(sd.tempo0); }
  if(sdLit){ sdLit.classList.remove('on'); sdLit=null; }
  document.querySelectorAll('#sd-grid .sd-cell.on').forEach(c=>c.classList.remove('on'));
  const sc=sdScore.end();
  if(sd.bars>=1){
    // The score stays "bars played", and a scored run's timing error rides alongside as
    // `err`, so the timing trend can be charted.
    drillRecord('timing:'+SUBDIVS[sdSub].id+(sdGroup ? '-g'+sdGroup : ''), sd.bars, scoredErr(sc));
    // a run counts toward its stage only at that stage's own settings
    const st=SD_STAGES[sdStageNow()];
    if(st.sub===sdSub && st.group===sdGroup){
      if(stageRun('timing', stageScoredPass(sc, sd.bars), SD_STAGES.length)==='up'){ sd.fresh=true; sdApplyStage(); }
      saveState();
    }
  }
  renderTiming();
}
/* a subdivision / box / key change applies live, without dropping the bar count */
function sdRestart(): void {
  if(!sd || !sd.playing) return;
  if(sd.clock) removeClock(sd.clock);
  clearVisualQ();
  sd.div=SUBDIVS[sdSub].div; sd.path=sdPath(); sd.pathIdx=0;
  sd.clock={ interval:()=>beat()/sd!.div, tick:(time,count)=>sdTick(time,count) };
  addClock(sd.clock);
}
export function sdTick(when: number, count: number): void {
  if(!sd) return;
  const div=sd.div, perBar=div*SD_BEATS, pos=count%perBar, sub=pos%div;
  if(pos===0 && count>0){
    sd.bars++;
    if(sdRamp && sd.playing && sd.bars%SD_RAMP_BARS===0 && tempo<SD_RAMP_MAX){
      setTempo(Math.min(SD_RAMP_MAX, tempo+SD_RAMP_STEP)); sd.top=tempo;
      enqueueVisual(when, ()=>{ if(sd) renderSdTitle(); });
    }
  }
  const level = pos===0 ? 2 : sub===0 ? 1 : 0;                 // bar downbeat > beat > subdivision
  /* Scored, the app sounds nothing on the slots it measures: on speakers the mic hears
     its click and note exactly on the grid and would score them instead of you. So the
     click keeps the bar's downbeat only (that slot is not scored), the note walk goes
     silent and the grid still pulses every slot. */
  const scored=sdScore.on();
  if(!scored || pos===0){ sdClick(when, level); if(scored && sd.playing) sdScore.sounded(when); }
  // remember where the grid WAS on the audio clock: scoring compares against these
  // scheduled times, never wall-clock guesses
  if(sd.playing) sdScore.mark(when);
  // a grouping accents the first note of each group, counted from the run's first note
  const acc = sdGroup>0 && count%sdGroup===0;
  if(sdNotes && sd.path.length){
    const n=sd.path[sd.pathIdx % sd.path.length]; sd.pathIdx++;
    if(!scored) pluckAt(n.midi, when, Math.min(0.5, beat()/div*0.9), sdGroup ? (acc ? 1 : 0.62) : 0.82);
    enqueueVisual(when, ()=>sdLightNote(n.si, n.f));
  }
  enqueueVisual(when, ()=>sdHighlightCell(pos, acc));
}

/* ---- DOM paint (no-ops cleanly when the panel isn't in the DOM, e.g. some tests) ---- */
/* the stage's subdivision and grouping, set on the drill (a run in progress follows) */
function sdStageNow(): number { return stageAt('timing', SD_STAGES.length); }
export function sdApplyStage(): void {
  const st=SD_STAGES[sdStageNow()];
  sdSub=st.sub; sdGroup=st.group;
  if(sd && sd.playing) sdRestart();
}
export function sdStageName(st: { id: string }): string { return t('sd_st_'+st.id); }
export function renderTiming(): void {
  if(!sd) return;
  renderStageRow('sd-stages', 'sd-stage-desc', 'timing', SD_STAGES.map(s=>({ name:sdStageName(s) })), 'st_how_scored',
    ()=>{ if(!sd) return; sd.fresh=false; sdApplyStage(); renderTiming(); }, sd.fresh,
    SD_STAGES[sdStageNow()].sub===sdSub && SD_STAGES[sdStageNow()].group===sdGroup);
  segButtons('sd-subs', SUBDIVS.map(s=>({label:sdSubName(s)})), sdSub, i=>{ sdSub=i; renderSdGrid(); sdRestart(); renderTiming(); });
  // a grouping sets the walk itself (groups of 3 or 5 notes), so the pattern row steps aside
  const sr=document.getElementById('sd-seqs-row'); if(sr) sr.hidden=sdGroup>0;
  segButtons('sd-groups', SD_GROUPS.map(g=>({label:g ? t('sd_group_'+g) : t('sd_group_beat')})), SD_GROUPS.indexOf(sdGroup),
    i=>{ sdGroup=SD_GROUPS[i]; if(sdGroup && sdSub<1) sdSub=3; saveState(); sdRestart(); renderTiming(); });
  segButtons('sd-pos', ['1','2','3','4','5'].map(label=>({label})), sdPos-1, i=>{ sdPos=i+1; sdRenderBoard(); sdRestart(); });
  segButtons('sd-seqs', SD_SEQS.map(q=>({label:lang==='en'?q.en:q.uk})), sdSeq, i=>{ sdSeq=i; saveState(); sdRestart(); renderTiming(); });
  renderSdTitle();
  // what the toggle does is said on it: on, the app plays the scale with you; off, only the click and the grid
  const nb=document.getElementById('sd-notes'); if(nb){ nb.textContent=t(sdNotes ? 'sd_notes_on' : 'sd_notes_off'); nb.title=t('sd_notes_tip'); nb.classList.toggle('active', sdNotes); nb.setAttribute('aria-pressed', sdNotes?'true':'false'); }
  const rb=document.getElementById('sd-ramp'); if(rb){ rb.textContent=t('sd_ramp').replace('{n}', SD_RAMP_STEP).replace('{b}', SD_RAMP_BARS); rb.classList.toggle('active', sdRamp); rb.setAttribute('aria-pressed', sdRamp?'true':'false'); }
  renderSdGrid();
  // with the mic off this is a coach that cannot hear you, and the hint says so
  const hint=document.getElementById('sd-hint');
  if(hint) hint.textContent=t(sdScore.on() ? 'sd_hint_scored' : sdNotes ? 'sd_hint' : 'sd_hint_nonotes')+(sdGroup ? ' '+t('sd_hint_group').replace('{n}', sdGroup) : '');
  sdScore.render();
  applyDrillCtx();     // the mic's visibility and the strip's ▶ are the shell's
}
/* the stage's title: the key and scale, and the speed trainer's tempo while it climbs
   (or the top it reached, after the run) */
function renderSdTitle(): void {
  const tt=document.getElementById('sd-title'); if(!tt) return;
  let s=noteTxt(keyLbl)+' · '+sName(SCALES[scIdx]);
  if(sd && sd.playing && sdRamp) s+=' · '+t('sd_ramp_now').replace('{a}', sd.tempo0!).replace('{b}', tempo);
  else if(sd && !sd.playing && sd.topShown) s+=' · '+t('sd_ramp_top').replace('{b}', sd.topShown);
  tt.textContent=s;
}
/* one grid row of SD_BEATS·div cells; downbeat and beats read stronger, with the beat
   number under each beat cell */
function renderSdGrid(): void {
  const g=document.getElementById('sd-grid'); if(!g) return;
  const div=SUBDIVS[sdSub].div, n=SD_BEATS*div, cur=(sd&&sd.playing)?-2:-1, cells=[];
  for(let pos=0; pos<n; pos++){
    const sub=pos%div, beatIdx=Math.floor(pos/div);
    const cls = pos===0 ? 'down' : sub===0 ? 'beat' : 'sub';
    cells.push(`<div class="sd-cell ${cls}${pos===cur?' on':''}" data-pos="${pos}"><span class="sd-lab">${sub===0?(beatIdx+1):''}</span></div>`);
  }
  g.style.gridTemplateColumns='repeat('+n+', 1fr)';
  g.innerHTML=cells.join('');
}
function sdHighlightCell(pos: number, acc: boolean): void {
  document.querySelectorAll<HTMLElement>('#sd-grid .sd-cell').forEach(c=>{ const on=+c.dataset.pos! ===pos; c.classList.toggle('on', on); c.classList.toggle('acc', on && !!acc); });
}
function sdRenderBoard(): void {
  const el=document.getElementById('sd-board'); if(!el) return;
  // repainted per box: a zoomed range that can't hold the box gives way to the whole neck
  withFretsFor(sdWin(), ()=>{
    renderBoard(el, (pc,si,f)=>{ const d=document.createElement('div'); d.className='dot sd-dot'; d.dataset.si=String(si); d.dataset.f=String(f); return d; });
    renderNums(document.getElementById('sd-nums')!);
    revealFrets(el, sdWin());
  });
  sdLit=null;
  sdPaintScale();
}
/* dim-light the box palette so you always see the shape you're walking (even paused) */
function sdPaintScale(): void {
  const s=SCALES[scIdx], win=sdWin(), lo=win[0], hi=win[1];
  const scPcs=new Set(s.iv.map(iv=>mod(keyRoot+iv,12)));
  document.querySelectorAll<HTMLElement>('#sd-board .sd-dot').forEach(d=>{
    const si=+d.dataset.si!, f=+d.dataset.f!, inBox=f>=lo&&f<=hi&&scPcs.has((OPEN_MIDI[si]+f)%12);
    d.classList.toggle('pal', inBox);
  });
}
function sdLightNote(si: number, f: number): void {
  if(sdLit) sdLit.classList.remove('on');
  const d=document.querySelector<HTMLElement>('#sd-board .sd-dot[data-si="'+si+'"][data-f="'+f+'"]');
  if(d){ d.classList.add('on'); rippleDot(d); }
  sdLit=d||null;
}
// re-localize an in-flight drill on a language switch
function refreshTimingLang(): void {
  if(!sd) return;
  renderTiming();
  sdScore.refreshLang();
}

registerDrill({ id:'timing', area:'sd-area', tempo:true, key:true, setup:'sd-setup',
                play:sdToggle, playing:()=>!!(sd && sd.playing),
                tracks:[{ id:'timing', kind:'perf', sess:'timing', label:'drill_timing',
                          better:'high', unit:'bars', metric:'err', scored:'mic' }],
                begin:beginTiming, end:endTiming, isActive:()=>!!sd, refreshLang:refreshTimingLang,
                // the header's mic, offered wherever onset detection can run
                mic:()=>sdScore.available(), micOn:()=>sdScore.on(), micListening:()=>sdScore.listening(),
                // stop first: switching tiers mid-run would change what a score in progress measures
                onMic:()=>{ if(sd&&sd.playing) sdStop(); sdScore.toggle(); renderTiming(); },
                // the grid walks the key's scale, so a key change repaints the board and restarts
                onKey:()=>{ if(!sd) return; sdRenderBoard(); sdRestart(); renderTiming(); } });

(function initTiming(){
  const area=document.getElementById('sd-area'); if(!area) return;
  const wire=(id: string,fn: () => void)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
  wire('sd-notes',  ()=>{ sdNotes=!sdNotes; if(!sdNotes && sdLit){ sdLit.classList.remove('on'); sdLit=null; } renderTiming(); });
  wire('sd-ramp',   ()=>{ sdRamp=!sdRamp; saveState(); renderTiming(); });
})();
