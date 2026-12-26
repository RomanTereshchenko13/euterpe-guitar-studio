/* ===================== RECORDED GUITAR =====================
   The sampled steel-string voice that pluckAt (05-audio) plays when a recording is near
   the pitch; split out of 05-audio in v3.1. */
import { devWarn } from '../core/04-constants.ts';
import { actx, panForMidi, sampleBus, sharedPanner } from './05-audio.ts';
import { paintGuitarSource } from '../ui/15-5-settings.ts';

/* ---- recorded guitar (v3.0) ----
   Fifteen steel-string notes (Meta Steel Guitar, CC0; src/samples/README.md), one every
   three semitones, embedded by build.js as base64 so nothing is fetched. Each note plays
   the nearest recording at its pitch (at most a semitone and a half away). Until they are
   decoded, or where decoding is missing (tests), the Karplus-Strong string below plays
   instead.
   v3.1: decoding used to start on the first sound, so the first ▶ (a progression above
   all) was scheduled before any recording was ready and played on the synthesized
   string. Now they decode ahead of time, in an OfflineAudioContext shortly after load:
   no gesture is needed for that and it doesn't wake the audio output (on iOS a live
   context would pause the player's own music). An AudioBuffer belongs to no context, so
   the live one plays them. Where that is missing, they decode on the live context as
   before, and the transport waits for them (samplesWhenReady) instead of starting on
   the synth. */
/** build.js puts the recordings here (base64 by MIDI note) */
const SAMPLE_DATA = '@@SAMPLES@@' as unknown as Record<string, string>;
export const sampleBufs: Record<number, AudioBuffer> = {};
/* the band's recordings (v3.1, CC0; src/samples/README.md): drums `bd-<piece>-<n>` from
   the Versilian Community Sample Library and bass `bs-<midi>-<rr>` from Karoryfer's
   Growlybass. They decode beside the guitar; until they do (or where they can't), the
   band's synthesized voices play. */
/** build.js puts the band's recordings here (base64 by file name) */
export const BAND_SAMPLE_DATA = '@@BAND_SAMPLES@@' as unknown as Record<string, string>;
export const bandBufs: Record<string, AudioBuffer> = {}, bandOnset: Record<string, number> = {};
/* where each recording's attack starts (s into the buffer): the notes were cut with
   0–45 ms of lead-in that differs per note, so a strum came out smeared and late, and a
   new note that damps the one ringing left a gap before its own attack (v3.1) */
const sampleOnset: Record<number, number> = {};
export function measureOnset(b: AudioBuffer): number {
  try{
    const d=b.getChannelData(0), n=Math.min(d.length, Math.floor(b.sampleRate*0.3));
    let pk=0; for(let i=0;i<n;i++){ const a=Math.abs(d[i]); if(a>pk) pk=a; }
    if(!pk) return 0;
    let i=0; while(i<n && Math.abs(d[i])<pk*0.05) i++;
    return Math.max(0, i/b.sampleRate - 0.003);     // keep 3 ms ahead of it: the pick's own click
  }catch(e){ return 0; }
}
function keepSample(k: number | string, b: AudioBuffer | null | undefined): void {
  if(!b) return;
  if(typeof k==='number'){ if(sampleBufs[k]) return; sampleBufs[k]=b; sampleOnset[k]=measureOnset(b); }
  else { if(bandBufs[k]) return; bandBufs[k]=b; bandOnset[k]=measureOnset(b); }
}
export let samplesState: 'idle' | 'loading' | 'ready' | 'off' = 'idle';
let _samplesWaiters: (() => void)[]=[];
function samplesSettled(): void {
  const w=_samplesWaiters; _samplesWaiters=[];
  w.forEach(fn=>{ try{ fn(); }catch(e){ devWarn('samples waiter failed', e); } });
  paintGuitarSource();
}
/* decode with `ctx` (the live context, or an offline one ahead of time). An offline pass
   that decodes nothing hands over to the live context instead of giving up. */
export function loadSamples(ctx: BaseAudioContext | null | undefined, offline: boolean): void {
  if(samplesState!=='idle') return;
  if(!ctx || typeof ctx.decodeAudioData!=='function' || !SAMPLE_DATA || typeof SAMPLE_DATA!=='object' || typeof atob!=='function'){ if(!offline){ samplesState='off'; samplesSettled(); } return; }
  samplesState='loading';
  const band = BAND_SAMPLE_DATA && typeof BAND_SAMPLE_DATA==='object' ? BAND_SAMPLE_DATA : {};
  /** guitar notes by MIDI number, the band's by name */
  const entries: [number | string, string][]=[];
  Object.keys(SAMPLE_DATA).forEach(k=>entries.push([+k, SAMPLE_DATA[k]]));
  Object.keys(band).forEach(k=>entries.push([k, band[k]]));
  let left=entries.length;
  const finish=()=>{
    if(Object.keys(sampleBufs).length) samplesState='ready';
    else if(offline){ samplesState='idle'; if(actx) return loadSamples(actx, false); }
    else samplesState='off';
    samplesSettled();
  };
  entries.forEach(([k, b64])=>{
    try{
      const bin=atob(b64), bytes=new Uint8Array(bin.length);
      for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
      let once=false;
      const done=()=>{ if(once) return; once=true; if(--left===0) finish(); };
      const p=ctx.decodeAudioData(bytes.buffer, b=>{ keepSample(k, b); done(); }, done);
      if(p && p.then) p.then(b=>{ keepSample(k, b); done(); }, done);
    }catch(e){ if(--left===0) finish(); }
  });
}
/* ahead of time, off the audio output: an offline context only decodes */
export function samplesPrewarm(): void {
  if(samplesState!=='idle' || actx || typeof window==='undefined') return;
  const OAC=window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if(!OAC) return;
  let oc: OfflineAudioContext | null=null;
  try{ oc=new OAC(1, 1, 44100); }catch(e){ return; }
  loadSamples(oc, true);
}
/* run fn once the recordings are decoded (or can't be), at most maxMs from now; at once
   when nothing is loading. Returns true when fn ran now. */
export function samplesWhenReady(fn: () => void, maxMs?: number): boolean {
  if(samplesState!=='loading'){ fn(); return true; }
  let done=false;
  const go=()=>{ if(done) return; done=true; fn(); };
  _samplesWaiters.push(go);
  setTimeout(go, maxMs||2500);
  return false;
}
if(typeof window!=='undefined' && typeof document!=='undefined'){
  // shortly after the page settles (the first paint comes first), or on the first touch
  const kick=()=>samplesPrewarm();
  if(typeof window.requestIdleCallback==='function') window.requestIdleCallback(kick, { timeout:1500 });
  else setTimeout(kick, 600);
  ['pointerdown','keydown','touchstart'].forEach(ev=>document.addEventListener(ev, kick, { capture:true, passive:true, once:true }));
}
export function nearestSample(midi: number): number | null {
  let best: number | null=null, d=99;
  for(const k in sampleBufs){ const dd=Math.abs(midi-(+k)); if(dd<d){ d=dd; best=+k; } }
  return d<=1.5 ? best : null;
}
/* one recorded note. A real string rings until something stops it, so a note rings for
   the whole recording (about 4 s) unless the caller asks for a short one (a timing
   grid, or `exact`: a comping strum that the next one cuts off); a lighter touch is
   softer and darker; and the same pitch struck again damps the one still ringing, as a
   finger on the string would, instead of doubling it. */
const sampleVoices: Record<number, { src: AudioBufferSourceNode; g: GainNode; end: number }>={};
export function samplePluck(midi: number, base: number, when: number, dur: number, vel: number, exact?: boolean): void {
  const ctx=actx!, src=ctx.createBufferSource(); src.buffer=sampleBufs[base];
  src.playbackRate.value=Math.pow(2, (midi-base)/12);
  if(src.detune) src.detune.value=(Math.random()*4-2);
  const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=0.5;
  lp.frequency.value=2600+8400*vel;
  const g=ctx.createGain(), peak=0.7*(0.45+0.55*vel);
  const ring = exact ? Math.min(3.9, Math.max(0.05, dur)) : (dur<0.8 ? dur : 3.9);   // short notes stay short; the rest ring out
  const end=when+ring;
  g.gain.setValueAtTime(peak, when);
  if(ring<3.9){ g.gain.setValueAtTime(peak, end); if(exact) g.gain.setTargetAtTime(0.0001, end, 0.045); else g.gain.exponentialRampToValueAtTime(0.0001, end+0.12); }
  const prev=sampleVoices[midi];
  if(prev && prev.end>when){ try{ prev.g.gain.cancelScheduledValues(when); prev.g.gain.setTargetAtTime(0.0001, when, 0.035); prev.src.stop(when+0.25); }catch(e){ /* already stopped */ } }
  const pan=sharedPanner(panForMidi(midi), sampleBus);
  src.connect(lp); lp.connect(g);
  g.connect(pan || sampleBus);
  src.start(when, sampleOnset[base]||0); src.stop(end+0.3);
  sampleVoices[midi]={ src, g, end:end+0.3 };
}
