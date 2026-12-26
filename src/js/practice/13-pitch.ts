/* ===================== PITCH LISTENING =====================
   What a drill needs to hear a NOTE played on the guitar: the shared mic (13-mic.ts),
   the vendored pitch detector, and a "lock" that turns ~60 readings a second into one
   event per note played.

   The tuner keeps its own loop (it wants every reading, to move a needle); a drill wants
   to know "the player just played G3", once, and nothing while the string rings on.

   Slot 13, after 13-mic and before the slot-14 drills: `const PL_*` would be in the TDZ
   for a drill reading it at load time. */
import { audio } from '../audio/05-audio.ts';
import type { MicAcquired } from './13-mic.ts';
import { micAcquire, micRelease, micSupported } from './13-mic.ts';
import { MT_HZ_HI, MT_RMS, micBand, micMedian, micMidiFromHz } from './14-mic-tuner.ts';


/* A reading must hold this many frames (~80 ms) to count as a played note: a pick's
   attack, a slide passing through frets and a one-frame octave flip all read shorter. */
export const PL_LOCK_FRAMES = 5;
/* silence that ends a note (~100 ms): the next reading of the same pitch is a new pluck */
export const PL_RELEASE_FRAMES = 6;
/* a reading this far (in semitones) from the nearest note is between frets: a bend, a
   slide or a badly tuned string — not a note to judge */
const PL_MAX_DEV = 0.4;
/* clarity below this is noise; a drill is more forgiving than the tuner's 0.9, because a
   decaying note still names its pitch long after it stops being clean enough to tune by */
const PL_CLARITY = 0.85;
/* readings in the median filter: drops a one-frame harmonic before it reaches the lock */
const PL_MEDIAN = 3;

/* A ringing string is not a new answer: a note already locked locks again only after a
   fresh attack. The level is a frame's RMS; a re-pluck lifts it this much over the
   quietest the held note has been since it locked (~6 dB), which a decaying string,
   vibrato or a cue's echo never does. */
export const PL_REATTACK = 2;

/* The lock, pure: feed it one reading per frame (a MIDI number, or null for nothing
   usable, plus the frame's RMS level when there is one) and it calls onLock(midi) once
   per note played. deafen(ms) ignores readings for a while — the app's own cue sounds are
   pitched and the mic hears the speakers. reset() starts a new question: the candidate
   is dropped, but the note still ringing stays "held", or it would answer the next
   question too (a string rings for seconds; a question lasts one). */
interface PitchLocker {
  /** one reading per frame: a MIDI number (null: nothing usable), the time, the frame's RMS */
  feed(midi: number | null | undefined, now?: number, level?: number | null): void;
  /** ignore readings for `ms` (the app's own sound is pitched and the mic hears it) */
  deafen(ms: number, now?: number): void;
  /** a new question: drop the candidate, keep the note still ringing as held */
  reset(): void;
  /** the note locked and still ringing, if any */
  held(): number | null;
}
/** a drill's own pitch listener: switched on, live once the mic opens, its lock */
export interface DrillMic { on: boolean; live: Extract<PitchListen, { ok: true }> | null; starting: boolean; locker: PitchLocker | null }
export function pitchLocker(onLock: (midi: number) => void): PitchLocker {
  let cand: number | null = null, run=0, held: number | null = null, quiet=0, deafUntil=0, floor=Infinity;
  const hist: number[]=[];
  function reset(){ cand=null; run=0; quiet=0; hist.length=0; }
  function release(){ held=null; floor=Infinity; quiet=0; }
  function feed(midi: number | null | undefined, now?: number, level?: number | null): void {
    now = (typeof now==='number') ? now : Date.now();
    const lv = (typeof level==='number' && isFinite(level)) ? level : null;
    if(now < deafUntil){ cand=null; run=0; hist.length=0; return; }
    if(midi==null || !isFinite(midi)){
      hist.length=0; cand=null; run=0;
      if(held!==null && ++quiet>=PL_RELEASE_FRAMES) release();
      return;
    }
    quiet=0;
    hist.push(midi); if(hist.length>PL_MEDIAN) hist.shift();
    const m=micMedian(hist), near=Math.round(m);
    if(Math.abs(m-near)>PL_MAX_DEV){ cand=null; run=0; return; }
    // the held note picked again: it may lock again (a repeated note is a real answer)
    if(held!==null && lv!==null){
      if(lv > floor*PL_REATTACK){ release(); cand=null; run=0; }
      else floor=Math.min(floor, lv);
    }
    if(near!==cand){ cand=near; run=1; } else run++;
    // a new pitch (or the first) held long enough; a ringing note never locks twice
    if(run===PL_LOCK_FRAMES && near!==held){ held=near; floor=(lv!==null ? lv : Infinity); onLock(near); }
  }
  function deafen(ms: number, now?: number): void { now=(typeof now==='number')?now:Date.now(); deafUntil=Math.max(deafUntil, now+ms); reset(); }
  return { feed, deafen, reset, held:()=>held };
}

/* The detector with the drill's noise gate. Pitchy reads minVolumeDecibels as a POWER
   ratio (10^(dB/10)), so 20·log10 of an RMS set a gate ~42 dB below the one meant: room
   tone, mains hum and the app's own tails read as notes. The absolute RMS is the unit it
   compares against, so it is set directly. */
export function pitchDetectorFor(size: number): PitchDetector {
  const d=PitchDetector.forFloat32Array(size);
  d.minVolumeAbsolute=MT_RMS;
  return d;
}
/* a frame's RMS, the level the lock watches for a fresh attack */
export function frameRms(buf: ArrayLike<number>): number { let s=0; for(let i=0;i<buf.length;i++) s+=buf[i]*buf[i]; return Math.sqrt(s/Math.max(1, buf.length)); }

/* The live listener: the mic → an analyser → the detector → onMidi(midi|null) per frame.
   onMidi also gets the frame's RMS, for the lock's re-attack test.
   Resolves { ok:true, stop } or { ok:false, key } (an i18n key saying why). Gesture-gated
   like every mic start; stop() gives the device back (refcounted). A caller that was
   closed while the permission prompt was up calls stop() as soon as this resolves. */
/** What pitchListen resolves to: listening (stop() hands the mic back), or why not (an
   i18n key). Each side names the other's field as absent, so the plain-JS callers, which
   test `r.ok` and then read `r.key` or `r.stop`, type-check too. */
export type PitchListen = { ok: true; stop(): void; key?: undefined } | { ok: false; key: string; stop?: undefined };
export function pitchListen(onMidi: (midi: number | null, rms: number) => void): Promise<PitchListen> {
  if(!micSupported()) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  const ctx=audio();
  if(!ctx) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  let stopped=false;
  return micAcquire().then((got: MicAcquired): PitchListen => {
    if(!got.ok) return { ok:false, key:got.key };
    const band=micBand();
    const analyser=ctx.createAnalyser();
    analyser.fftSize=band.fft;
    got.src.connect(analyser);          // never to the speakers: that is a feedback loop
    const detector=pitchDetectorFor(analyser.fftSize);
    const buf=new Float32Array(analyser.fftSize);
    let raf: number | null = null;
    const frame=()=>{
      if(stopped) return;
      raf=requestAnimationFrame(frame);
      analyser.getFloatTimeDomainData(buf);
      const [hz, clarity]=detector.findPitch(buf, ctx.sampleRate);
      onMidi(hz>=band.lo && hz<=MT_HZ_HI && clarity>=PL_CLARITY ? micMidiFromHz(hz) : null, frameRms(buf));
    };
    raf=requestAnimationFrame(frame);
    return { ok:true, stop(){
      if(stopped) return; stopped=true;
      if(raf) cancelAnimationFrame(raf);
      try{ analyser.disconnect(); }catch(_){}
      try{ got.src.disconnect(analyser); }catch(_){}
      micRelease();
    } };
  });
}
