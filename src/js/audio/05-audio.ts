/* ===================== AUDIO =====================
   Karplus-Strong plucked strings: a noise burst through a short delay line with a
   damping low-pass in the loop, so trebles fade faster than basses, like real strings.
   Voices share a bus: a gentle compressor (chords don't clip) + a small convolution
   reverb for body and room. All offline. */
import { barSec, devWarn, mod } from '../core/04-constants.ts';
import { loadSamples, nearestSample, samplePluck } from './05-samples.ts';
import { noiseBuf, syncWakeLock, updateGlobalTransport } from './06-backing.ts';

/* actx exists from the first audio() on (a gesture); the buses from setupBus(), right
   after it. Code past either point reads them as built. */
export let actx: AudioContext | undefined, master!: GainNode, backing!: GainNode, leadTarget!: GainNode, cue!: GainNode, fx!: GainNode,
    dry!: AudioNode, sampleBus!: GainNode, bass!: GainNode, groove!: GainNode, masterOut!: GainNode, busReady=false;
/** a clock's own gate per bus, so Stop can silence what it already queued (clockGates) */
type Gates = { backing: GainNode; leadTarget: GainNode; cue: GainNode; fx: GainNode; sampleBus: GainNode; bass: GainNode; groove: GainNode };
/** what a caller hands addClock: interval() is read live; tick(time, count) queues one step */
export interface ClockSpec { interval(): number; tick(time: number, count: number): void; waiting?: boolean }
/** a running clock, as the scheduler keeps it */
interface Clock extends ClockSpec {
  next: number; count: number; gates?: Gates | null;
  deferred?: { time: number; fn: () => void }[] | null;
}
/* master volume (0..1), persisted; read into masterOut.gain when the bus is built
   (audio is created lazily on the first gesture) */
export let masterVol=1;
export function assignMasterVol(v: typeof masterVol): void { masterVol=v; }
/* per-part volumes (0..1), persisted: the guitar (plucks, strums, the loop), the click
   (metronome and count-in) and the effects (right / wrong answers) */
export let guitarVol=1, clickVol=1, fxVol=1;
export function assignGuitarVol(v: typeof guitarVol): void { guitarVol=v; }
export function assignClickVol(v: typeof clickVol): void { clickVol=v; }
export function assignFxVol(v: typeof fxVol): void { fxVol=v; }
export function applyPartVolumes(){
  if(!busReady) return;
  const now=actx!.currentTime;
  backing.gain.setTargetAtTime(guitarVol, now, 0.01);
  sampleBus.gain.setTargetAtTime(guitarVol, now, 0.01);
  leadTarget.gain.setTargetAtTime(guitarVol, now, 0.01);
  cue.gain.setTargetAtTime(0.9*clickVol, now, 0.01);
  fx.gain.setTargetAtTime(0.9*fxVol, now, 0.01);
}
export function audio(): AudioContext | null {
  if(!actx){
    try{ actx = new (window.AudioContext||window.webkitAudioContext!)(); }catch(e){ return null; }
    setupBus(); loadSamples(actx, false);
    audioSessionType('playback');
    // iOS: a call or Siri leaves the context 'interrupted' — ▶ would claim to play in
    // silence. Repaint on any change; the next touch or return to the app resumes it.
    actx.onstatechange=()=>updateGlobalTransport();
  }
  audioResume();
  return actx;
}
/* 'suspended' (autoplay rules) and Safari's 'interrupted' both mean "resume on a gesture" */
function audioResume(){
  if(actx && (actx.state==='suspended' || actx.state==='interrupted')){ try{ const p=actx.resume(); if(p && p.catch) p.catch(()=>{}); }catch(_){} }
}
/* iOS: 'playback' plays through the ring/silent switch, as a music app should;
   'play-and-record' while the mic is open, or Safari picks it itself and moves the sound
   to the earpiece. Absent elsewhere. */
export function audioSessionType(type: AudioSession['type']): void {
  try{ if(typeof navigator!=='undefined' && navigator.audioSession && navigator.audioSession.type!==type) navigator.audioSession.type=type; }catch(_){}
}
if(typeof document!=='undefined'){
  ['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev, audioResume, { capture:true, passive:true }));
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') audioResume(); });
}
/* The reverb's impulse response: a shaped small wooden room, not flat white noise
   (which fizzes): sparse early reflections over a diffuse tail that decays
   exponentially and darkens as it goes, as air and surfaces damp the highs first.
   Reflections are sign-flipped and skewed per channel for a stereo image. The
   convolver normalizes, so this shapes colour only; revGain sets the wet amount. */
function makeIR(dur: number, decay: number): AudioBuffer {
  const rate=actx!.sampleRate, len=Math.max(1,Math.floor(rate*dur));
  const buf=actx!.createBuffer(2,len,rate);
  const ER: [number, number][]=[[7,0.30],[13,0.26],[19,0.20],[29,0.15],[41,0.10],[55,0.07]];   // [delayMs, gain]
  for(let ch=0; ch<2; ch++){
    const d=buf.getChannelData(ch), sign=ch?-1:1, skew=ch?Math.round(rate*0.0006):0;
    let lp=0;
    for(let i=0;i<len;i++){
      const t=i/len;
      const env=Math.exp(-decay*t);                         // exponential diffuse decay
      const a=0.06+0.5*t;                                   // LP coeff grows with t → tail loses treble
      lp += a*((Math.random()*2-1)*env - lp);
      d[i]=lp;
    }
    ER.forEach(([ms,g],k)=>{ const idx=Math.floor(rate*ms/1000)+skew; if(idx<len) d[idx]+=sign*g*(k%2?0.85:1); });
  }
  return buf;
}
function setupBus(){
  if(busReady) return; busReady=true;
  master=actx!.createGain(); master.gain.value=0.8;
  const comp=actx!.createDynamicsCompressor();
  comp.threshold.value=-16; comp.knee.value=22; comp.ratio.value=3.2;
  comp.attack.value=0.003; comp.release.value=0.25;
  const rev=actx!.createConvolver(); rev.buffer=makeIR(1.3, 5.5);   // ~1.3s small-room tail, exponential decay
  const revGain=actx!.createGain(); revGain.gain.value=0.14;
  // body resonance: fixed peaking modes colour every note like a guitar box
  // (air ~100 Hz, top plate ~200 Hz, mid cluster ~430 Hz)
  const body=([ [100,1.1,4.0], [200,1.6,3.0], [430,2.2,2.6] ] as const).map(([f,q,g])=>{
    const b=actx!.createBiquadFilter(); b.type='peaking'; b.frequency.value=f; b.Q.value=q; b.gain.value=g; return b;
  });
  // master volume, then a brickwall limiter so loud settings or dense chords can't clip
  masterOut=actx!.createGain(); masterOut.gain.value=masterVol;
  const limiter=actx!.createDynamicsCompressor();
  limiter.threshold.value=-1.5; limiter.knee.value=0; limiter.ratio.value=20;
  limiter.attack.value=0.002; limiter.release.value=0.12;
  master.connect(body[0]); body[0].connect(body[1]); body[1].connect(body[2]);  // dry, through the body
  body[2].connect(comp); comp.connect(masterOut); masterOut.connect(limiter); limiter.connect(actx!.destination);
  master.connect(revGain); revGain.connect(rev); rev.connect(comp);             // wet (room)
  // Named buses, so features can balance independently:
  //   backing    — the guitar voice (plucks, loop, sequencer); body + room.
  //   leadTarget — same colour as backing, kept separate for lead tones.
  //   cue        — clicks and cues; skips body + reverb so it stays dry, shares the limiter.
  //   fx         — right / wrong answer sounds; dry like cue, with its own volume.
  //   dry        — straight into the compressor, for the latency probe, which must sound
  //                whatever the part volumes are.
  backing=actx!.createGain();    backing.gain.value=guitarVol;    backing.connect(master);
  leadTarget=actx!.createGain(); leadTarget.gain.value=guitarVol; leadTarget.connect(master);
  cue=actx!.createGain();        cue.gain.value=0.9*clickVol;     cue.connect(comp);
  fx=actx!.createGain();         fx.gain.value=0.9*fxVol;         fx.connect(comp);
  dry=comp;
  //   sampleBus  — the recorded guitar: it already carries its body, so it skips the
  //                body EQ and goes to the compressor dry, with a lighter room send.
  sampleBus=actx!.createGain(); sampleBus.gain.value=guitarVol; sampleBus.connect(comp);
  const sampleRoom=actx!.createGain(); sampleRoom.gain.value=0.09; sampleBus.connect(sampleRoom); sampleRoom.connect(rev);
  // the band skips body + room and (v3.1) the guitar's compressor, where every kick
  // ducked the guitar: bass and drums share a gentler one (slower attack keeps the snap),
  // then the master volume and the one limiter.
  const bandComp=actx!.createDynamicsCompressor();
  bandComp.threshold.value=-14; bandComp.knee.value=10; bandComp.ratio.value=2.5;
  bandComp.attack.value=0.015; bandComp.release.value=0.18;
  bandComp.connect(masterOut);
  bass=actx!.createGain();       bass.gain.value=1.1;       bass.connect(bandComp);
  groove=actx!.createGain();     groove.gain.value=0.85;    groove.connect(bandComp);
}
/* stereo width by register (low strings centred, trebles wider), plus a little jitter
   so repeated notes don't stack on one spot. Mono where StereoPannerNode is missing. */
export function makePanner(p: number): StereoPannerNode | null { if(!actx!.createStereoPanner) return null; const n=actx!.createStereoPanner(); n.pan.value=Math.max(-1,Math.min(1,p)); return n; }
/* a shared panner per position and bus, for voices that only need a place in the stereo
   field (the recorded guitar): one node fewer per note (v3.1). Keyed per bus node, so a
   clock's gates get their own and Stop still silences them. */
const _panCache=new WeakMap<AudioNode, Map<number, StereoPannerNode | null>>();
export function sharedPanner(p: number, out: AudioNode | null | undefined): StereoPannerNode | null {
  if(!actx!.createStereoPanner || !out) return null;
  let m=_panCache.get(out); if(!m){ m=new Map(); _panCache.set(out, m); }
  const k=Math.round(Math.max(-1, Math.min(1, p))*20);
  let n=m.get(k); if(!n){ n=makePanner(k/20)!; n.connect(out); m.set(k, n); }
  return n;
}
export function panForMidi(midi: number): number { return Math.max(-0.35, Math.min(0.35, (midi-57)/55)) + (Math.random()*0.06-0.03); }
/* Karplus-Strong buffer, cached per (pitch, string character); the voice envelope
   decides how long it rings. A pick-position comb on the excitation, a fractional-
   delay allpass for tuning (integer delay alone goes 10–20 cents flat up high), and a
   woundness bias: low wound strings ring longer and more metallic, trebles rounder. */
const ksCache: Record<string, AudioBuffer>={};
function ksBuffer(freq: number, wound: number): AudioBuffer {
  const rate=actx!.sampleRate, key=Math.round(freq*10)+'_'+wound;
  if(ksCache[key]) return ksCache[key];
  const a0=0.5 + 0.12*wound;            // loss-filter mix; higher = brighter, more metallic sustain
  const baseDelay=1 - a0;               // loss filter averages with a newer neighbor → it SHORTENS the loop by ~(1-a0)
  const Dtarget=rate/freq;
  let residual=Dtarget + baseDelay;     // ...so aim long by that much; the allpass takes the fractional remainder
  let N=Math.floor(residual);
  let delta=residual - N;               // fractional remainder handled by the allpass
  if(N<2){ N=2; delta=0; }
  const c=(1-delta)/(1+delta);          // first-order allpass coefficient for fractional delay
  const len=Math.floor(rate*2.8);
  const buf=actx!.createBuffer(1, len, rate), out=buf.getChannelData(0);
  // excitation: white noise softened twice → warmer pick, less banjo-like
  const burst=new Float32Array(N);
  let s1=0, s2=0;
  for(let i=0;i<N;i++){ const w=Math.random()*2-1; s1=0.55*s1+0.45*w; s2=0.5*s2+0.5*s1; burst[i]=s2; }
  // pick position: comb the burst (null harmonics at ~1/pickPos); trebles a touch nearer the bridge
  const pickPos=0.12 + 0.05*(1-wound);
  const pd=Math.max(1, Math.round(N*pickPos));
  const delay=new Float32Array(N);
  for(let i=0;i<N;i++){ delay[i]=burst[i] - 0.9*(i>=pd?burst[i-pd]:0); }
  const decay=0.9965 - Math.min(0.02, freq/45000) + 0.0008*wound;   // lower/wound strings ring a little longer
  let idx=0, xprev=0, yprev=0;
  for(let n=0;n<len;n++){
    const cur=delay[idx]; out[n]=cur;
    const nxt=delay[(idx+1)%N];
    const v=decay*(a0*cur + (1-a0)*nxt);   // loss low-pass = string damping
    const y=c*v + xprev - c*yprev;         // fractional-delay allpass = accurate tuning
    xprev=v; yprev=y;
    delay[idx]=y;
    idx=(idx+1)%N;
  }
  ksCache[key]=buf; return buf;
}
export function pluck(midi: number, t0?: number, dur?: number, vel?: number | null): void { const ctx=audio(); if(!ctx) return; pluckAt(midi, ctx.currentTime+(t0||0), dur, vel); }
export function pluckAt(midi: number, when: number, dur?: number, vel?: number | null, exact?: boolean): void {
  const ctx=audio(); if(!ctx) return;
  dur=dur||1.5;
  // a touch of humanization; a comped note (`exact`) already carries the band's own
  vel=Math.max(0.05, Math.min(1, (vel==null?0.82:vel) * (exact ? 1 : 0.94+Math.random()*0.12)));
  const now=when;
  const sm=nearestSample(midi);
  if(sm!=null){ samplePluck(midi, sm, now, dur, vel, exact); return; }
  const freq=440*Math.pow(2,(midi-69)/12);
  const wound = freq<185 ? 1 : (freq<300 ? 0.5 : 0);     // register-based string character (wound low → plain high)
  const src=ctx.createBufferSource(); src.buffer=ksBuffer(freq, wound);
  src.detune.value=(Math.random()*8-4);                 // tiny human detune (cents)
  const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=85;
  const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=0.4;
  const open=Math.min(9000, (freq*7+2200)*(0.7+0.5*vel));  // harder pluck = brighter
  lp.frequency.setValueAtTime(open, now);
  lp.frequency.exponentialRampToValueAtTime(Math.max(650, freq*3), now+Math.min(dur,1.6)); // ...mellowing
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.5*(0.4+0.6*vel), now+0.006);  // harder pluck = louder
  g.gain.exponentialRampToValueAtTime(0.0001, now+dur+0.35);
  const pan=makePanner(panForMidi(midi));
  src.connect(hp); hp.connect(lp); lp.connect(g);
  if(pan){ g.connect(pan); pan.connect(backing); } else { g.connect(backing); }
  src.start(now); src.stop(now+Math.min(dur+0.5, 2.7));
  pickAttack(now, freq, vel, pan||backing);
}
/* the pick leaving the string: a few milliseconds of bright, band-limited noise ahead
   of the note, a little louder on a harder pluck and on the plain treble strings. It is
   what makes a synthesized string read as played rather than switched on. */
function pickAttack(when: number, freq: number, vel: number, out: AudioNode): void {
  const ctx=actx!, src=ctx.createBufferSource(); src.buffer=noiseBuf();
  const bp=ctx.createBiquadFilter(); bp.type='bandpass';
  bp.frequency.value=Math.min(6000, 2600+freq*2); bp.Q.value=1.1;
  const g=ctx.createGain(), peak=0.05*(0.35+0.65*vel);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when+0.0015);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.018);
  src.connect(bp); bp.connect(g); g.connect(out);
  src.start(when, Math.random()*0.03); src.stop(when+0.03);
}
/* ---- reference tone: one open string, to tune by ear ----
   Triangle + sine with a soft attack and release, ~2.6 s, through the guitar bus so it
   follows the master volume. A fresh tap fades out the previous tone. */
let _tunerVoice: { o: OscillatorNode; o2: OscillatorNode; g: GainNode } | null=null;
export function tunerStop(){
  if(!_tunerVoice) return;
  const v=_tunerVoice; _tunerVoice=null;
  try{ const now=actx!.currentTime;
    v.g.gain.cancelScheduledValues(now); v.g.gain.setValueAtTime(Math.max(0.0001, v.g.gain.value), now);
    v.g.gain.exponentialRampToValueAtTime(0.0001, now+0.08);
    v.o.stop(now+0.1); v.o2.stop(now+0.1);
  }catch(e){ /* already stopped */ }
}
export function tunerTone(midi: number): void {
  const ctx=audio(); if(!ctx) return; tunerStop();
  const now=ctx.currentTime, freq=440*Math.pow(2,(midi-69)/12), dur=2.6;
  const o=ctx.createOscillator();  o.type='triangle'; o.frequency.setValueAtTime(freq, now);
  const o2=ctx.createOscillator(); o2.type='sine';    o2.frequency.setValueAtTime(freq, now); o2.detune.value=3;  // faint shimmer
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.3, now+0.03);          // soft attack
  g.gain.setValueAtTime(0.3, now+dur-0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, now+dur);        // soft release
  o.connect(g); o2.connect(g); g.connect(backing);
  o.start(now); o2.start(now); o.stop(now+dur+0.05); o2.stop(now+dur+0.05);
  _tunerVoice={o, o2, g};
}
/* ---- synced visual highlighting ---- */
export function clearPlayHighlights(){ document.querySelectorAll('.dot.playing').forEach(d=>d.classList.remove('playing')); }
export function setDotPlaying(boardEl: ParentNode, pc: number, on: boolean): void { boardEl.querySelectorAll<HTMLElement>('.dot').forEach(d=>{ if(d.dataset.midi!=null && mod(parseInt(d.dataset.midi),12)===pc) d.classList.toggle('playing', on); }); }

/* ===================== TRANSPORT SCHEDULER =====================
   "Two clocks": a coarse timer wakes every SCHED_MS and queues audio events up to
   LOOKAHEAD seconds ahead on the sample-accurate audio clock, so nothing drifts the way
   bare setInterval playback does (worst on mobile and in background tabs). A "clock" is
   { interval():seconds, tick(time,count), next, count }; interval() is read live, so a
   tempo change glides. Dot-lighting rides the same times through a rAF queue, so the
   visuals stay locked to the sound. */
const SCHED_MS=25, LOOKAHEAD=0.1, SCHED_LEAD=0.06;
/* A hidden tab's wake-ups can come late even from the worker below, so it looks further
   ahead; back on screen the short lookahead returns (a stop or a tempo change then takes
   effect within ~0.1 s again). */
const LOOKAHEAD_HIDDEN=0.4;
export const clocks=new Set<Clock>();
let schedTimer: ReturnType<typeof setInterval> | null=null, schedWorker: (Worker & { running?: boolean }) | null=null, schedWorkerOK=true;
export function schedAdvance(){
  if(!actx) return;
  const ahead=(typeof document!=='undefined' && document.hidden) ? LOOKAHEAD_HIDDEN : LOOKAHEAD;
  const horizon=actx.currentTime+ahead;
  clocks.forEach(c=>{ while(c.next<horizon){ clockTick(c); c.count++; c.next+=Math.max(0.02, c.interval()); } });
  clocks.forEach(c=>drainDeferred(c, horizon+DEFER_AHEAD));
}
/* A bar is planned at its start, but its voices are built a beat or so before they sound
   (v3.1): building a whole bar of the band at once (a few hundred nodes) at the bar line
   is a burst of work a phone can miss its audio deadline over. Inside a clock's tick,
   deferVoice(time, fn) queues fn on that clock; the scheduler runs it once its time is
   within reach, on the same gates (so Stop still silences it), or drops it on Stop. */
const DEFER_AHEAD=0.25;
let _tickClock: Clock | null=null;
export function deferVoice(time: number, fn: () => void): void {
  const c=_tickClock;
  if(!c || !actx || time<=actx.currentTime+LOOKAHEAD+DEFER_AHEAD){ fn(); return; }
  (c.deferred||(c.deferred=[])).push({ time, fn });
}
function drainDeferred(c: Clock, upTo: number): void {
  const q=c.deferred; if(!q || !q.length) return;
  q.sort((a,b)=>a.time-b.time);
  let k=0; while(k<q.length && q[k].time<=upTo) k++;
  if(!k) return;
  const due=q.splice(0, k);
  withClockBuses(c, ()=>due.forEach(e=>{ try{ e.fn(); }catch(err){ devWarn('deferred voice failed', err); } }));
}
function withClockBuses(c: Clock, fn: () => void): void {
  const gt=c.gates, wasClock=_tickClock; _tickClock=c;
  if(!gt){ try{ fn(); }finally{ _tickClock=wasClock; } return; }
  const was=[backing, leadTarget, cue, fx, sampleBus, bass, groove];
  backing=gt.backing; leadTarget=gt.leadTarget; cue=gt.cue; fx=gt.fx; sampleBus=gt.sampleBus; bass=gt.bass; groove=gt.groove;
  try{ fn(); }
  finally{ [backing, leadTarget, cue, fx, sampleBus, bass, groove]=was; _tickClock=wasClock; }
}
/* The wake-up beat. The page's own timers are throttled hard in a background tab or with
   the screen off (to once a second, later once a minute), which starves the lookahead:
   the band stutters, then stops. A dedicated worker's timer isn't throttled that way, so
   the beat comes from a tiny worker built from a blob (no file to fetch, so it works
   offline and on file://), and from setInterval where workers aren't available. */
function schedStart(){
  if(schedTimer || schedWorker && schedWorker.running) return;
  if(schedWorkerOK && typeof Worker!=='undefined' && typeof Blob!=='undefined' && typeof URL!=='undefined' && URL.createObjectURL){
    try{
      if(!schedWorker){
        const src='let t=null;onmessage=e=>{clearInterval(t);t=null;if(e.data>0)t=setInterval(()=>postMessage(0),e.data);};';
        const url=URL.createObjectURL(new Blob([src], {type:'text/javascript'}));
        schedWorker=new Worker(url);
        URL.revokeObjectURL(url);
        schedWorker.onmessage=schedAdvance;
        // a worker that can't run (a strict policy): fall back to the page timer for good
        schedWorker.onerror=()=>{ schedWorkerOK=false; schedWorker=null; if(clocks.size && !schedTimer) schedTimer=setInterval(schedAdvance, SCHED_MS); };
      }
      schedWorker.postMessage(SCHED_MS); schedWorker.running=true;
      return;
    }catch(e){ schedWorkerOK=false; schedWorker=null; devWarn('scheduler worker unavailable', e); }
  }
  schedTimer=setInterval(schedAdvance, SCHED_MS);
}
function schedStop(){
  if(schedWorker && schedWorker.running){ schedWorker.postMessage(0); schedWorker.running=false; }
  if(schedTimer){ clearInterval(schedTimer); schedTimer=null; }
}
/* Every clock plays through gates of its own, one per bus, so stopping it can silence what
   it has already scheduled: a loop strum or a band bar is queued a whole bar ahead, and
   without this "Stop" let 2–6 s of it play on. During a tick the bus names point at the
   clock's gates (the voices connect to whatever they name), and back after. */
function clockGates(){
  const g=(bus: AudioNode)=>{ const n=actx!.createGain(); n.gain.value=1; n.connect(bus); return n; };
  return { backing:g(backing), leadTarget:g(leadTarget), cue:g(cue), fx:g(fx), sampleBus:g(sampleBus), bass:g(bass), groove:g(groove) };
}
function clockTick(c: Clock): void { withClockBuses(c, ()=>c.tick(c.next, c.count)); }
const GATE_FADE=0.03;   // s: fast enough to read as a stop, slow enough not to click
function closeGates(gt: Gates | null | undefined, hush: boolean): void {
  if(!gt) return;
  const now=actx!.currentTime, nodes=Object.values(gt);
  if(hush) nodes.forEach(n=>{ try{
    n.gain.cancelScheduledValues(now); n.gain.setValueAtTime(n.gain.value, now); n.gain.linearRampToValueAtTime(0, now+GATE_FADE);
  }catch(_){} });
  // a tail allowed to ring keeps its gates until it has; a hushed one, until the fade is done
  setTimeout(()=>nodes.forEach(n=>{ try{ n.disconnect(); }catch(_){} }), hush ? 200 : 12000);
}
export function addClock(spec: ClockSpec): void { const c=spec as Clock; audio(); c.count=0; c.next=actx!.currentTime+SCHED_LEAD; c.gates=busReady ? clockGates() : null; clocks.add(c); schedStart(); schedAdvance(); syncWakeLock(); }
/* keepTail: the bar already queued rings out (a progression's last bar); otherwise it is
   silenced */
export function removeClock(spec: ClockSpec, keepTail?: boolean): void {
  const c=spec as Clock;
  c.waiting=false;          // a clock still waiting for the recordings (startWhenReady) never starts
  if(c.deferred){ if(keepTail && actx) drainDeferred(c, Infinity); c.deferred=null; }   // a tail kept rings out whole; a stop drops what wasn't built yet
  clocks.delete(c);
  if(c.gates){ closeGates(c.gates, !keepTail); c.gates=null; }
  if(clocks.size===0) schedStop();
  syncWakeLock();
}

/* visual events scheduled on the audio clock, drained by rAF (not setTimeout) */
const visualQ: { time: number; fn: () => void }[]=[]; let visRAF: number | null=null;
export function enqueueVisual(time: number, fn: () => void): void { visualQ.push({time, fn}); if(!visRAF) visRAF=requestAnimationFrame(visualDrain); }
export function clearVisualQ(){ visualQ.length=0; }
function visualDrain(){
  visRAF=null;
  if(!actx) return;
  const now=actx.currentTime;
  visualQ.sort((a,b)=>a.time-b.time);
  while(visualQ.length && visualQ[0].time<=now){ const v=visualQ.shift()!; try{ v.fn(); }catch(e){ devWarn('visual callback failed', e); } }
  if(visualQ.length || clocks.size) visRAF=requestAnimationFrame(visualDrain);
}


/* ---- cue sounds: short UI feedback ----
   v3.1 replaces the square and sawtooth beeps with acoustic-feeling ones: a wood-block
   click for the metronome and count-in (cue bus), a soft two-note mallet chime for a
   right answer and a muted low knock for a wrong one (fx bus). */
export let clickCount=0;   // how many clicks were scheduled (the tests count the metronome by it)
/* a wood block: a sine that drops in pitch over a few ms, plus a short band of noise
   for the strike. level 2 = bar downbeat, 1 = beat, 0 = subdivision. */
export function woodClick(when: number, level: 0 | 1 | 2): void {
  const ctx=audio(); if(!ctx) return; clickCount++;
  const f = level===2 ? 1250 : level===1 ? 920 : 760;
  const peak = level===2 ? 0.42 : level===1 ? 0.3 : 0.16;
  const o=ctx.createOscillator(), g=ctx.createGain();
  o.type='sine'; o.frequency.setValueAtTime(f, when); o.frequency.exponentialRampToValueAtTime(f*0.72, when+0.03);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when+0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.06);
  o.connect(g).connect(cue); o.start(when); o.stop(when+0.08);
  const n=ctx.createBufferSource(); n.buffer=noiseBuf();
  const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=f*2.4; bp.Q.value=2.5;
  const ng=ctx.createGain();
  ng.gain.setValueAtTime(0.0001, when);
  ng.gain.exponentialRampToValueAtTime(peak*0.7, when+0.0008);
  ng.gain.exponentialRampToValueAtTime(0.0001, when+0.012);
  n.connect(bp); bp.connect(ng); ng.connect(cue); n.start(when, Math.random()*0.03); n.stop(when+0.02);
}
/* a soft mallet note: a sine with a quickly fading fourth partial, like a marimba bar */
function malletNote(when: number, freq: number, peak: number, len: number): void {
  const ctx=actx!;
  ([[1, peak, len], [4, peak*0.22, len*0.25]] as [number, number, number][]).forEach(([mult, pk, l])=>{
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type='sine'; o.frequency.setValueAtTime(freq*mult, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(pk, when+0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when+l);
    o.connect(g).connect(fx); o.start(when); o.stop(when+l+0.02);
  });
}
/* a muted knock: a low sine falling in pitch under a dull thud of filtered noise */
function mutedKnock(when: number): void {
  const ctx=actx!, o=ctx.createOscillator(), g=ctx.createGain();
  o.type='sine'; o.frequency.setValueAtTime(190, when); o.frequency.exponentialRampToValueAtTime(110, when+0.12);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.32, when+0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.17);
  o.connect(g).connect(fx); o.start(when); o.stop(when+0.2);
  const n=ctx.createBufferSource(); n.buffer=noiseBuf();
  const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=700;
  const ng=ctx.createGain();
  ng.gain.setValueAtTime(0.0001, when);
  ng.gain.exponentialRampToValueAtTime(0.18, when+0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, when+0.05);
  n.connect(lp); lp.connect(ng); ng.connect(fx); n.start(when, Math.random()*0.03); n.stop(when+0.06);
}
/* a short buzz under the right/wrong cue on a phone that has one (v3); count-in ticks stay
   silent to the hand, so a scored run's timing never feels them */
function haptic(kind: string): void {
  if(typeof navigator==='undefined' || !navigator.vibrate) return;
  try{ navigator.vibrate(kind==='correct' ? 12 : [22, 40, 22]); }catch(e){ /* not allowed here */ }
}
export function playCue(kind: string, when?: number): void {
  if(kind==='correct' || kind==='wrong') haptic(kind);
  const ctx=audio(); if(!ctx) return; when=when||ctx.currentTime;
  if(kind==='correct'){ malletNote(when, 1046.5, 0.22, 0.32); malletNote(when+0.09, 1318.5, 0.22, 0.42); }  // C6 → E6, rising
  else if(kind==='wrong'){ mutedKnock(when); }
  else if(kind==='goal'){ [1046.5, 1318.5, 1568, 2093].forEach((f,i)=>malletNote(when+i*0.09, f, 0.2, 0.5)); }  // C E G C: the day's goal
  else { woodClick(when, 2); }                                                                              // count-in tick
}

/* a strum sweeps low → high (down) or high → low (up), with a small inter-string delay,
   jitter and a brighter top on downstrokes — a sweep, not a stack. Each note rings for
   `dur`, or about a bar of the current meter. */
export function strumMidi(midis: number[], when: number, vel: number, spread: number, dir: number, dur?: number, exact?: boolean): void {
  if(!midis.length) return;
  const order = dir<0 ? midis.slice().reverse() : midis.slice();
  const n=order.length, ring=dur || Math.min(barSec()+0.4,2.4);
  order.forEach((m,i)=>{
    const tt=when + i*spread + (Math.random()*0.005-0.0025);
    let v=vel*(0.9+Math.random()*0.14) - i*0.012;
    if(dir>=0 && i>=n-2) v+=0.05;                 // brighten the top of a downstroke
    pluckAt(m, tt, ring, Math.max(0.2, v), exact);
  });
}
