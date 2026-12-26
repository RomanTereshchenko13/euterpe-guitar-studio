/* ===================== THE BAND'S RECORDINGS (v3.1) =====================
   Recorded drums and bass for the backing band, decoded with the guitar (05-samples):
   drums from the Versilian Community Sample Library, bass from Karoryfer's Growlybass,
   both CC0 (src/samples/README.md). kickHit, snareHit, hatHit, openHatHit, crashHit,
   tomHit and bassNote play these when they are decoded and fall back to their
   synthesized voices otherwise (tests, or a decoder that can't read them).
   Each piece has velocity layers (a soft hit is a different sound, not only a quieter
   one) and round robins: the same recording twice in a row is what makes a programmed
   drum part sound like a machine gun, so a hit never repeats the one before it. */
import { actx, bass, groove, sharedPanner } from './05-audio.ts';
import { bandBufs, bandOnset } from './05-samples.ts';

export type DrumKind = 'kick' | 'snare' | 'hat' | 'ohat' | 'crash' | 'tom0' | 'tom1' | 'tom2';
/** a voice the next one may cut short (the same drum piece, or the bass's next note) */
interface Voice { src: AudioBufferSourceNode; g: GainNode; end: number }
export const DRUM_LAYERS: Record<DrumKind, string[][]>={
  kick:  [['bd-kick-1'], ['bd-kick-2','bd-kick-3'], ['bd-kick-4']],
  snare: [['bd-snare-1'], ['bd-snare-2','bd-snare-3'], ['bd-snare-4','bd-snare-5']],
  hat:   [['bd-hat-1','bd-hat-2'], ['bd-hat-3','bd-hat-4'], ['bd-hat-5']],
  ohat:  [['bd-ohat-1']],
  crash: [['bd-crash-1']],
  tom0:  [['bd-tom-0']],
  tom1:  [['bd-tom-0']],
  tom2:  [['bd-tom-2']],
};
/* level, place in the stereo field and pitch per piece; the mid tom is the high one tuned
   down, the recordings having two */
const DRUM_MIX: Record<DrumKind, { g: number; pan: number; rate?: number }>={
  kick:  { g:0.72, pan:0 },     snare: { g:0.72, pan:0.04 },
  hat:   { g:0.34, pan:0.2 },   ohat:  { g:0.3, pan:0.2 },    crash: { g:0.42, pan:-0.3 },
  tom0:  { g:0.66, pan:0.22 },  tom1:  { g:0.66, pan:0, rate:0.84 }, tom2: { g:0.7, pan:-0.2 },
};
const _rrLast: Partial<Record<DrumKind, string>>={};
/* which recording a hit plays: the velocity picks the layer, then any but the last one */
export function drumPick(kind: DrumKind, vel: number): string | null {
  const L=DRUM_LAYERS[kind]; if(!L) return null;
  const li = L.length===1 ? 0 : Math.min(L.length-1, vel<0.42 ? 0 : vel<0.8 ? 1 : 2);
  let opts=L[li].filter(k=>bandBufs[k]);
  if(!opts.length) opts=([] as string[]).concat(...L).filter(k=>bandBufs[k]);
  if(!opts.length) return null;
  if(opts.length>1) opts=opts.filter(k=>k!==_rrLast[kind]);
  const k=opts[Math.floor(Math.random()*opts.length)];
  _rrLast[kind]=k;
  return k;
}
/* one recorded drum hit; null when there is no recording to play (the synth takes over) */
export function drumSample(kind: DrumKind, when: number, vel: number): Voice | null {
  const k=drumPick(kind, vel); if(!k || !actx) return null;
  const mix=DRUM_MIX[kind], buf=bandBufs[k], ctx=actx;
  const src=ctx.createBufferSource(); src.buffer=buf;
  if(mix.rate) src.playbackRate.value=mix.rate;
  const g=ctx.createGain(), peak=mix.g*(0.22+0.78*vel);
  g.gain.setValueAtTime(peak, when);
  const len=(buf.duration||1)/(mix.rate||1), end=when+len;
  const out=sharedPanner(mix.pan, groove) || groove;
  src.connect(g); g.connect(out);
  src.start(when, bandOnset[k]||0); src.stop(end+0.02);
  return { src, g, end };
}
/* ---- bass ----
   Recordings every three semitones, two takes each, played at the nearest; one bass
   voice at a time, as a bassist's next note stops the last. A lighter touch is darker. */
let _bassMidis: number[] | null=null, _bassVoice: Voice | null=null;
const _bassRr: Record<number, number>={};
function bassSampleMidis(): number[] {
  if(_bassMidis && _bassMidis.length) return _bassMidis;
  const s=new Set<number>(); Object.keys(bandBufs).forEach(k=>{ const m=/^bs-(\d+)-\d+$/.exec(k); if(m) s.add(+m[1]); });
  _bassMidis=[...s].sort((a,b)=>a-b);
  return _bassMidis;
}
export function bassSample(when: number, midi: number, dur: number, vel: number): boolean {
  const ms=bassSampleMidis(); if(!ms.length || !actx) return false;
  let base=0, d=99; ms.forEach(m=>{ const dd=Math.abs(midi-m); if(dd<d){ d=dd; base=m; } });
  if(d>1.5) return false;
  const takes=[1,2].map(r=>'bs-'+base+'-'+r).filter(k=>bandBufs[k]);
  if(!takes.length) return false;
  const k=takes.length>1 ? takes[(_bassRr[base]=((_bassRr[base]||0)+1)%takes.length)] : takes[0];
  const ctx=actx, src=ctx.createBufferSource(); src.buffer=bandBufs[k];
  src.playbackRate.value=Math.pow(2, (midi-base)/12);
  const lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.Q.value=0.6; lp.frequency.value=700+2600*vel;
  const g=ctx.createGain(), peak=0.54*(0.35+0.65*vel);
  const end=when+Math.max(0.08, dur);
  g.gain.setValueAtTime(peak, when);
  g.gain.setValueAtTime(peak, end);
  g.gain.setTargetAtTime(0.0001, end, 0.05);                 // the finger lifts
  const prev=_bassVoice;
  if(prev && prev.end>when){ try{ prev.g.gain.cancelScheduledValues(when); prev.g.gain.setTargetAtTime(0.0001, when, 0.015); prev.src.stop(when+0.12); }catch(e){ /* gone */ } }
  src.connect(lp); lp.connect(g); g.connect(bass);
  src.start(when, bandOnset[k]||0); src.stop(end+0.4);
  _bassVoice={ src, g, end:end+0.4 };
  return true;
}
