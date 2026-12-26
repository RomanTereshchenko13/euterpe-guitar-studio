/* ===================== BACKING BAND =====================
   Turns the loop / sequencer into a jam-along bed: a strummed guitar comp, a bass line
   and an optional groove (kick, snare, hats, crash, toms). Everything is scheduled per bar
   from loopStrum / seqStrumStep, so it shares the bar start and the chord and can't drift.
   v3.1 plays it as a band rather than a machine: the bar's parts come from bandBarPlan()
   (a pure plan: strum pattern, bass line, drum pattern, a fill every 4th and 8th bar, a
   crash into each phrase, an ending) and are played with small timing and velocity
   offsets, the snare a hair behind the beat as drummers lay it. */
import { t } from '../core/03-i18n.ts';
import { ROOTS, barBeats, barSec, meterGroupStarts, mod, noteTxt, pulseSec } from '../core/04-constants.ts';
import type { ClockSpec } from './05-audio.ts';
import {
  actx, addClock, audio, bass, clearVisualQ, clocks, enqueueVisual, groove, makePanner,
  removeClock, setDotPlaying, woodClick,
} from './05-audio.ts';
import { samplesWhenReady } from './05-samples.ts';
import { assignShuffleOn, chokeOpenHat, scheduleBar, shuffleOn } from './06-band-arrange.ts';
import { bassSample, drumSample } from './06-band-samples.ts';
import { assignBoardStagger, isBoardMode } from '../board/07-render-shared.ts';
import {
  QUALITIES, chLbl, chQual, chRoot, currentChordVoicing, gripsFor, keyDegrees, keyRoot, setChord,
} from '../theory/08-chords.ts';
import { TRI_TO_QUAL, chTriadIdx, curTriad, currentTriadVoicing } from '../theory/09-triads.ts';
import type { SeqStep } from '../state/12-toolbar-state.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { micLive } from '../practice/13-mic.ts';
import { renderPlayBtn, renderStrip } from '../ui/15-0-strip.ts';

export let bassOn=false, grooveOn=false;
export function assignBassOn(v: typeof bassOn): void { bassOn=v; }
export function assignGrooveOn(v: typeof grooveOn): void { grooveOn=v; }
/* what the strip's ▶ plays in Reference: the chord on a loop, or the progression */
export let playSrc='chord';
export function assignPlaySrc(v: typeof playSrc): void { playSrc=v; }

/* the chord's actual fifth — perfect, ♭5 (dim / dim7 / m7♭5) or ♯5 (aug) — so the
   bass never clashes */
export function fifthInterval(qi: number): number { const q=QUALITIES[qi]; const k=q.deg.indexOf(5); return k>=0 ? q.iv[k] : 7; }

/* white-noise buffer, cached: the hats, snare, cymbals, the pick, the wood click, the knock.
   v3.1: 2 s, read from a random place each hit. The old 0.1 s one, looped under a crash,
   repeated ten times a second (a flutter), and every hat started on the same grain of it
   (one hat, copied: the "machine gun" sound). */
const NOISE_SEC=2;
let _noiseBuf: AudioBuffer | null=null;
export function noiseBuf(): AudioBuffer { if(_noiseBuf) return _noiseBuf;
  const n=Math.floor(actx!.sampleRate*NOISE_SEC), b=actx!.createBuffer(1,n,actx!.sampleRate), d=b.getChannelData(0);
  for(let i=0;i<n;i++) d[i]=Math.random()*2-1; _noiseBuf=b; return b; }
/* where a hit of `len` seconds starts in the noise */
export function noiseAt(len?: number): number { return Math.random()*Math.max(0, NOISE_SEC-(len||0.2)-0.05); }

/* bass: triangle + a quieter sine an octave down, through a plucky low-pass that opens
   with velocity then closes */
export function bassNote(when: number, midi: number, dur: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return;
  vel=Math.max(0.2, Math.min(1, vel==null?0.9:vel));
  if(bassSample(when, midi, dur, vel)) return;              // the recorded bass, once decoded (v3.1)
  const freq=440*Math.pow(2,(midi-69)/12);
  const tri=ctx.createOscillator(); tri.type='triangle'; tri.frequency.setValueAtTime(freq, when); tri.detune.value=(Math.random()*6-3);
  const sub=ctx.createOscillator(); sub.type='sine';     sub.frequency.setValueAtTime(freq/2, when);
  const subG=ctx.createGain(); subG.gain.value=0.45;
  const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=0.7;
  const open=Math.min(2600, freq*6+420)*(0.6+0.5*vel);
  lp.frequency.setValueAtTime(open, when);
  lp.frequency.exponentialRampToValueAtTime(Math.max(170, freq*2.2), when+Math.min(dur,0.7));
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.42*(0.5+0.5*vel), when+0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, when+dur+0.12);
  tri.connect(lp); sub.connect(subG); subG.connect(lp); lp.connect(g); g.connect(bass);
  tri.start(when); tri.stop(when+dur+0.2); sub.start(when); sub.stop(when+dur+0.2);
  // v3.1: the finger on the string: a few ms of low thump ahead of the note, and the
  // string a few cents sharp at the attack, settling (a plucked string does both)
  tri.detune.setValueAtTime(tri.detune.value+9*vel, when);
  tri.detune.setTargetAtTime(tri.detune.value, when+0.004, 0.03);
  const th=ctx.createBufferSource(); th.buffer=noiseBuf();
  const thl=ctx.createBiquadFilter(); thl.type='lowpass'; thl.frequency.value=900;
  const thg=ctx.createGain();
  thg.gain.setValueAtTime(0.0001, when);
  thg.gain.exponentialRampToValueAtTime(0.12*vel, when+0.002);
  thg.gain.exponentialRampToValueAtTime(0.0001, when+0.025);
  th.connect(thl); thl.connect(thg); thg.connect(bass); th.start(when, Math.random()*0.05); th.stop(when+0.04);
}
/* kick: a sine dropping in pitch with a fast decay, plus a short high-passed noise
   click so the attack reads on small speakers */
export function kickHit(when: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?1:vel;
  if(drumSample('kick', when, vel)) return;                 // the recorded kit, once decoded (v3.1)
  const o=ctx.createOscillator(); o.type='sine';
  o.frequency.setValueAtTime(130, when); o.frequency.exponentialRampToValueAtTime(45, when+0.1);   // a touch more punch
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.9*vel, when+0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.16);
  o.connect(g).connect(groove); o.start(when); o.stop(when+0.2);
  const click=ctx.createBufferSource(); click.buffer=noiseBuf();
  const chp=ctx.createBiquadFilter(); chp.type='highpass'; chp.frequency.value=1800;
  const cg=ctx.createGain();
  cg.gain.setValueAtTime(0.45*vel, when);
  cg.gain.exponentialRampToValueAtTime(0.0001, when+0.02);
  click.connect(chp).connect(cg).connect(groove); click.start(when, noiseAt(0.03)); click.stop(when+0.03);
}
/* snare: bandpassed noise over a short tonal body, the backbeat */
export function snareHit(when: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?0.9:vel;
  if(drumSample('snare', when, vel)) return;
  const src=ctx.createBufferSource(); src.buffer=noiseBuf();
  const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1850; bp.Q.value=0.8;
  const ng=ctx.createGain();
  ng.gain.setValueAtTime(0.0001, when);
  ng.gain.exponentialRampToValueAtTime(0.5*vel, when+0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, when+0.13);
  src.connect(bp).connect(ng).connect(groove); src.start(when, noiseAt(0.16)); src.stop(when+0.16);
  // a brighter high-passed noise layer for snap
  const src2=ctx.createBufferSource(); src2.buffer=noiseBuf();
  const hp2=ctx.createBiquadFilter(); hp2.type='highpass'; hp2.frequency.value=3500;
  const ng2=ctx.createGain();
  ng2.gain.setValueAtTime(0.0001, when);
  ng2.gain.exponentialRampToValueAtTime(0.26*vel, when+0.002);
  ng2.gain.exponentialRampToValueAtTime(0.0001, when+0.10);
  src2.connect(hp2).connect(ng2).connect(groove); src2.start(when, noiseAt(0.12)); src2.stop(when+0.12);
  const o=ctx.createOscillator(); o.type='triangle'; o.frequency.setValueAtTime(190, when);
  const og=ctx.createGain();
  og.gain.setValueAtTime(0.0001, when);
  og.gain.exponentialRampToValueAtTime(0.3*vel, when+0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, when+0.09);
  o.connect(og).connect(groove); o.start(when); o.stop(when+0.12);
}
/* hi-hat: filtered white noise, very short */
export function hatHit(when: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?0.6:vel;
  chokeOpenHat(when);
  if(drumSample('hat', when, vel)) return;
  const src=ctx.createBufferSource(); src.buffer=noiseBuf();
  const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=7200;
  const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=10000; bp.Q.value=1.1;   // metallic edge, less pure white
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.22*vel, when+0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.05);
  const pan=makePanner(0.18);   // hats sit slightly off-centre (kick/snare/bass stay centred, as in a real mix)
  src.connect(hp).connect(bp).connect(g); if(pan){ g.connect(pan); pan.connect(groove); } else { g.connect(groove); }
  src.start(when, noiseAt(0.08)); src.stop(when+0.08);
}
export function bandActive(): boolean { return bassOn || grooveOn; }

/* ---- the click: one metronome, "click with ▶" ----
   Not a transport of its own: a flag (the tempo sheet, or M) that whatever ▶ starts
   honours — the reference loop and progression schedule it bar by bar beside the band,
   and a drill with a tempo ticks it on its own clock. Persisted. */
export let clickOn=false;
export function assignClickOn(v: typeof clickOn): void { clickOn=v; }
export function metroClick(when: number, accent: boolean): void { woodClick(when, accent ? 2 : 1); }
/* one bar of clicks from `when`, accented on the meter's group starts */
function scheduleClick(when: number): void {
  const p=pulseSec(), starts=meterGroupStarts();
  for(let k=0;k<barBeats();k++) metroClick(when+k*p, k===0 || starts.has(k));
}
export function clickToggle(){ clickOn=!clickOn; setMetroLabel(); setBackingToggle(); renderStrip(); saveState(); }
export function setMetroLabel(){
  const b=document.getElementById('tb-metro'); if(!b) return;
  b.innerHTML='&#9833; '+t('tb_click'); b.title=t('tb_click_tip');
  b.classList.toggle('active', clickOn); b.setAttribute('aria-pressed', clickOn?'true':'false');
}
/* tint the strip while something it hides is on: the drawer's caret for the band, the
   tempo chip for the click */
export function setBackingToggle(){
  const b=document.getElementById('backing-toggle'); if(b) b.classList.toggle('on', bandActive());
  const tc=document.getElementById('chip-tempo'); if(tc) tc.classList.toggle('on', clickOn);
}
/* ---- bass + drums: what the band adds under ▶ ----
   Settings for the next ▶, not a start of their own; while something plays they join
   on the next bar. Persisted. */
export function setBandLabels(){
  const bb=document.getElementById('tb-bass');
  if(bb){ bb.innerHTML='&#9834; '+t('tb_bass'); bb.classList.toggle('active', bassOn); bb.setAttribute('aria-pressed', bassOn?'true':'false'); bb.setAttribute('aria-label', t('tb_bass')); }
  const db=document.getElementById('tb-drums');
  if(db){ db.innerHTML='&#9835; '+t('tb_drums'); db.classList.toggle('active', grooveOn); db.setAttribute('aria-pressed', grooveOn?'true':'false'); db.setAttribute('aria-label', t('tb_drums')); }
  const sb=document.getElementById('tb-shuffle');
  if(sb){ sb.textContent=t('tb_shuffle'); sb.title=t('tb_shuffle_tip'); sb.classList.toggle('active', shuffleOn); sb.setAttribute('aria-pressed', shuffleOn?'true':'false'); sb.setAttribute('aria-label', t('tb_shuffle_tip')); }
}
export function bassToggle(){ bassOn=!bassOn; setBandLabels(); setBackingToggle(); saveState(); }
export function drumsToggle(){ grooveOn=!grooveOn; setBandLabels(); setBackingToggle(); saveState(); }
/* the band's feel (v3.1): straight or shuffled eighths; a preset may set it (the blues) */
export function shuffleToggle(){ assignShuffleOn(!shuffleOn); setBandLabels(); saveState(); }

/* ---- single-chord / single-triad loop: re-strums the current voicing every bar ----
   loopMode (chord vs triad) is captured at start, but the voicing is read live, so a
   change of root, quality, card or triad shape mid-loop follows along. */
export let loopClock: ClockSpec | null=null, loopMode: 'chord' | 'triad'='chord';
function loopStrum(when: number, count: number): void {
  const ctx=audio(); if(!ctx) return;
  const bs=barSec();
  let midis: number[], pcs: number[], boardId='board', pc: number, qi: number;
  if(loopMode==='triad' && chTriadIdx()>=0){   // the chord may have lost its triad mid-loop (sus)
    const v=currentTriadVoicing();
    midis=v.midis; pcs=v.pcs; pc=chRoot; qi=TRI_TO_QUAL[chTriadIdx()];
  } else {
    const v=currentChordVoicing();
    midis=v.midis; pcs=v.pcs; pc=chRoot; qi=chQual;
  }
  // alone, one strum a bar to hear the voicing; with the band, a comping pattern
  scheduleBar({ midis, pc, qi, nextPc:pc, count, comp:bandActive() }, when);
  if(clickOn) scheduleClick(when);
  enqueueBeats(when);                                     // transport beat pulse
  enqueueVisual(when, ()=>{ const b=document.getElementById(boardId); if(b) pcs.forEach(p=>setDotPlaying(b, p, true)); updateGlobalTransport(); });
  enqueueVisual(when+bs*0.85, ()=>{ const b=document.getElementById(boardId); if(b) pcs.forEach(p=>setDotPlaying(b, p, false)); });
}
function stopLoopVisual(){ document.querySelectorAll('#board .dot.playing').forEach(d=>d.classList.remove('playing')); }
export function loopToggle(){
  if(loopClock){ stopLoop(); return; }
  seqStop();
  loopMode = isBoardMode('triads') ? 'triad' : 'chord';
  audio();
  loopClock={ interval:()=>barSec(), tick:(time, count)=>loopStrum(time, count||0) };
  startWhenReady(loopClock);
  updateGlobalTransport();
}
/* Start a transport clock once the recorded guitar can play it: the first ▶ after load
   would otherwise be queued on the synthesized string (v3.1). ▶ reads as playing at once;
   a Stop while it waits cancels it. Rarely more than a moment: the recordings decode
   ahead of time (samplesPrewarm). */
const SAMPLE_WAIT_MS=2500;
function startWhenReady(c: ClockSpec): void {
  c.waiting=true;
  samplesWhenReady(()=>{ if(!c.waiting) return; c.waiting=false; addClock(c); updateGlobalTransport(); }, SAMPLE_WAIT_MS);
}
export function stopLoop(){ if(!loopClock) return; removeClock(loopClock); loopClock=null; clearVisualQ(); stopLoopVisual(); updateGlobalTransport(); }

/* Stop everything the reference transport owns, on entering Practice: a drill brings
   its own click and bed on its own scheduler, and the reference loop would play over it. */
export function stopReferenceTransport(){
  if(seqClock) seqStop();
  stopLoop();
}

/* ---- what is sounding: the strip's ▶ says it, from either tab ---- */
/* beat pulse: pump the ▶'s dot on each scheduled beat, from the same per-bar enqueue as
   the dot-lighting, so the tempo is seen in step with the sound */
function pulseTransport(strong: boolean): void {
  const d=document.querySelector<HTMLElement>('#g-play .strip-pulse'); if(!d) return;
  d.classList.remove('bp','bp-strong'); void d.offsetWidth;     // restart the animation
  d.classList.add(strong?'bp-strong':'bp');
}
function enqueueBeats(when: number): void { const p=pulseSec(), n=barBeats(), starts=meterGroupStarts(); for(let k=0;k<n;k++) enqueueVisual(when+k*p, ()=>pulseTransport(k===0 || starts.has(k))); }
export function loopChordLabel(){ return noteTxt(chLbl)+(loopMode==='triad' && chTriadIdx()>=0 ? curTriad().short : QUALITIES[chQual].short); }
export function updateGlobalTransport(){
  renderPlayBtn();
  syncWakeLock();
}

/* ---- screen wake lock ----
   Keep a phone awake while anything sounds; re-acquired on return to visibility (the
   browser drops it when hidden). Silently absent where the API is (iOS < 16.4, http). */
let _wakeLock: WakeLockSentinel | null=null, _wakeReq=false;
export function transportActive(){ return !!(loopClock || seqClock); }
/* awake while anything keeps time — a drill's clock as much as the loop — or the mic
   listens: both hands are on the guitar */
export function wakeWanted(){ return clocks.size>0 || micLive(); }
export function syncWakeLock(){
  if(typeof navigator==='undefined' || !navigator.wakeLock) return;
  const want=wakeWanted();
  if(want && !_wakeLock && !_wakeReq){
    _wakeReq=true;
    navigator.wakeLock.request('screen').then(wl=>{
      _wakeReq=false;
      if(!wakeWanted()){ wl.release().catch(()=>{}); return; }   // stopped while the request was in flight
      _wakeLock=wl; wl.addEventListener('release', ()=>{ _wakeLock=null; });
    }).catch(()=>{ _wakeReq=false; });                                 // permission / gesture / unsupported — ignore
  } else if(!want && _wakeLock){
    const wl=_wakeLock; _wakeLock=null; wl.release().catch(()=>{});
  }
}
if(typeof document!=='undefined'){
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') syncWakeLock(); });
}

/* ---- chord progression sequencer ----
   The progression is state of its own (seq, saved): steps {pc,lbl,qi,bars}, absolute,
   a preset laid on the key when picked (spelled in it) or chords added one by one.
   Walked bar by bar: re-strums each bar, moves the CHORD (never the key) so Harmony
   follows it, highlights the chip, optionally cycles; Stop puts the chord back.
   Mutually exclusive with the single-chord loop. */
/** a preset progression: steps [semitones above the key, quality, bars], laid on the key */
/** one bar's chord, as a drill lays a progression out bar by bar */
export interface BarChord { pc: number; qi: number; lbl: string }
export interface SeqPreset { name: string; feel?: string; steps: [off: number, qi: number, bars: number][] }
export const SEQ_PRESETS: SeqPreset[] = [
  { name:'ii–V–I',     steps:[[2,8,1],[7,6,1],[0,7,2]] },                 // Dm7 · G7 · Cmaj7
  { name:'I–V–vi–IV',  steps:[[0,0,1],[7,0,1],[9,1,1],[5,0,1]] },         // C · G · Am · F
  { name:'I–IV–V',     steps:[[0,0,1],[5,0,1],[7,0,1]] },                 // C · F · G
  { name:'i–iv–V',     steps:[[0,1,1],[5,1,1],[7,6,1]] },                 // Cm · Fm · G7
  { name:'Blues 12',   feel:'shuffle', steps:[[0,6,1],[0,6,1],[0,6,1],[0,6,1],[5,6,1],[5,6,1],[0,6,1],[0,6,1],[7,6,1],[5,6,1],[0,6,1],[7,6,1]] },
];
export let seq: SeqStep[]=[], seqClock: ClockSpec | null=null, seqLoopOn=true, seqBar=0, seqStepIdx=-1, seqBarMap: number[]=[],
    seqSaved: { pc: number; lbl: string; qi: number } | null=null, seqGrips: number[][]=[];
export function assignSeq(v: typeof seq): void { seq=v; }
export function assignSeqLoopOn(v: typeof seqLoopOn): void { seqLoopOn=v; }
export function assignSeqStepIdx(v: typeof seqStepIdx): void { seqStepIdx=v; }

export function seqChordName(st: Pick<SeqStep, 'lbl' | 'qi'>): string { return noteTxt(st.lbl) + QUALITIES[st.qi].short; }
export function renderSeq(){
  const strip=document.getElementById('seq-strip'); if(!strip) return;
  if(!seq.length){ strip.innerHTML=`<span class="seq-empty">${t('seq_empty')}</span>`; return; }
  strip.innerHTML = seq.map((st,i)=>
    `<span class="seq-chip${i===seqStepIdx?' active':''}" data-i="${i}"><span class="nm">${seqChordName(st)}</span>`+
    `<span class="bars" data-bars="${i}" title="${t('seq_bars')}">${st.bars}</span>`+
    `<span class="x" data-x="${i}" aria-label="remove">×</span></span>`).join('');
}
export function buildSeqPresets(){ const c=document.getElementById('seq-presets'); if(!c) return;
  c.innerHTML=SEQ_PRESETS.map((p,i)=>`<button class="btn seq-preset" data-p="${i}">${p.name}</button>`).join(''); }
export function applyPreset(p: SeqPreset): void { assignShuffleOn(p.feel==='shuffle'); setBandLabels(); const dg=keyDegrees(); seq=p.steps.map(([off,qi,bars])=>{ const pc=mod(keyRoot+off,12), d=dg.find(x=>x.rootPc===pc); return {pc, lbl:d?d.lbl:ROOTS[pc], qi, bars}; }); seqStepIdx=-1; renderSeq(); if(seqClock) seqRebuild(); saveState(); }
export function seqAddCurrent(){ seq.push({pc:chRoot, lbl:chLbl, qi:chQual, bars:1}); renderSeq(); if(seqClock) seqRebuild(); saveState(); }
function seqBuildMap(){ seqBarMap=[]; seq.forEach((st,i)=>{ for(let b=0;b<Math.max(1,st.bars);b++) seqBarMap.push(i); }); seqGrips=gripsFor(seq); }
function seqStrumStep(i: number, when: number, bar?: { count: number; at: number; ending: boolean }): void {
  const st=seq[i]; if(!st) return;
  const midis=seqGrips[i] || gripsFor([st])[0], bs=barSec();
  bar=bar||{ count:0, at:0, ending:false };
  // the next bar's chord, so the bass can walk into it; the progression comps as a
  // backing track always, its last bar (no loop) ends on one held strum and a hit
  const nextAt=bar.at+1, nxt = nextAt<seqBarMap.length ? seq[seqBarMap[nextAt]] : (seqLoopOn ? seq[seqBarMap[0]] : null);
  scheduleBar({ midis, pc:st.pc, qi:st.qi, nextPc:nxt ? nxt.pc : null, count:bar.count,
                progBars:seqBarMap.length, progBar:bar.at, ending:bar.ending, comp:true }, when);
  if(clickOn) scheduleClick(when);
  enqueueBeats(when);                                     // transport beat pulse
  const pcs=[...new Set(midis.map(m=>mod(m,12)))];
  enqueueVisual(when, ()=>{
    // chord changed → follow on board + chip, without the board-change stagger:
    // this is playback, not a user edit
    if(i!==seqStepIdx){ seqStepIdx=i; assignBoardStagger(false); setChord(st.pc, st.lbl, st.qi); assignBoardStagger(true); renderSeq(); updateGlobalTransport(); }
    const b=document.getElementById('board')!; pcs.forEach(pc=>setDotPlaying(b, pc, true));
  });
  enqueueVisual(when+bs*0.85, ()=>{ const b=document.getElementById('board')!; pcs.forEach(pc=>setDotPlaying(b, pc, false)); });
}
function seqTick(when: number, count: number): void {
  if(!seqBarMap.length){ seqStop(); return; }
  const last = !seqLoopOn && seqBar===seqBarMap.length-1;
  seqStrumStep(seqBarMap[seqBar], when, { count:count||0, at:seqBar, ending:last && seqBarMap.length>1 });
  seqBar++;
  if(seqBar>=seqBarMap.length){
    if(seqLoopOn){ seqBar=0; }
    else { removeClock(seqClock!, true); seqClock=null; setSeqTransport(); enqueueVisual(when+barSec(), ()=>seqStop()); }  // stop after the final bar rings
  }
}
export function seqPlay(){
  if(!seq.length) return;
  if(seqClock){ seqStop(); return; }      // transport is a play/stop toggle
  stopLoop(); audio();
  seqSaved={pc:chRoot, lbl:chLbl, qi:chQual};
  seqBuildMap(); seqBar=0; seqStepIdx=-1;
  seqClock={ interval:()=>barSec(), tick:(time, count)=>seqTick(time, count) };
  startWhenReady(seqClock);
  setSeqTransport();
}
export function seqStop(){
  if(seqClock){ removeClock(seqClock); seqClock=null; }
  clearVisualQ(); stopLoopVisual();
  seqStepIdx=-1;
  if(seqSaved){ setChord(seqSaved.pc, seqSaved.lbl, seqSaved.qi); seqSaved=null; }
  renderSeq(); setSeqTransport();
}
export function seqRebuild(){ if(seqClock){ seqBuildMap(); if(seqBar>=seqBarMap.length) seqBar=0; } }  // clock keeps ticking; just refresh the map
export function seqLoopToggle(){ seqLoopOn=!seqLoopOn; setSeqTransport(); saveState(); }
export function seqClear(){ seq=[]; if(seqClock) seqStop(); seqStepIdx=-1; renderSeq(); saveState(); }
export function setSeqTransport(){
  const l=document.getElementById('seq-loopbtn'); if(l){ l.innerHTML='&#8635; '+t('seq_loop'); l.setAttribute('aria-label', t('seq_loop_tip')); l.title=t('seq_loop_tip'); l.classList.toggle('active', seqLoopOn); l.setAttribute('aria-pressed', seqLoopOn?'true':'false'); }
  updateGlobalTransport();
}

