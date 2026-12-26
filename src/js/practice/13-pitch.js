/* ===================== PITCH LISTENING =====================
   What a drill needs to hear a NOTE played on the guitar: the shared mic (13-mic.js),
   the vendored pitch detector, and a "lock" that turns ~60 readings a second into one
   event per note played.

   The tuner keeps its own loop (it wants every reading, to move a needle); a drill wants
   to know "the player just played G3", once, and nothing while the string rings on.

   Slot 13, after 13-mic and before the slot-14 drills: `const PL_*` would be in the TDZ
   for a drill reading it at load time. */

/* A reading must hold this many frames (~80 ms) to count as a played note: a pick's
   attack, a slide passing through frets and a one-frame octave flip all read shorter. */
const PL_LOCK_FRAMES = 5;
/* silence that ends a note (~100 ms): the next reading of the same pitch is a new pluck */
const PL_RELEASE_FRAMES = 6;
/* a reading this far (in semitones) from the nearest note is between frets: a bend, a
   slide or a badly tuned string — not a note to judge */
const PL_MAX_DEV = 0.4;
/* clarity below this is noise; a drill is more forgiving than the tuner's 0.9, because a
   decaying note still names its pitch long after it stops being clean enough to tune by */
const PL_CLARITY = 0.85;
/* readings in the median filter: drops a one-frame harmonic before it reaches the lock */
const PL_MEDIAN = 3;

/* The lock, pure: feed it one reading per frame (a MIDI number, or null for nothing
   usable) and it calls onLock(midi) once per note played. deafen(ms) ignores readings for
   a while — the app's own cue sounds are pitched and the mic hears the speakers. */
function pitchLocker(onLock){
  let cand=null, run=0, held=null, quiet=0, deafUntil=0;
  const hist=[];
  function reset(){ cand=null; run=0; held=null; quiet=0; hist.length=0; }
  function feed(midi, now){
    now = (typeof now==='number') ? now : Date.now();
    if(now < deafUntil){ reset(); return; }
    if(midi==null || !isFinite(midi)){
      hist.length=0; cand=null; run=0;
      if(held!==null && ++quiet>=PL_RELEASE_FRAMES){ held=null; quiet=0; }
      return;
    }
    quiet=0;
    hist.push(midi); if(hist.length>PL_MEDIAN) hist.shift();
    const m=micMedian(hist), near=Math.round(m);
    if(Math.abs(m-near)>PL_MAX_DEV){ cand=null; run=0; return; }
    if(near!==cand){ cand=near; run=1; } else run++;
    // a new pitch (or the first) held long enough; a ringing note never locks twice
    if(run===PL_LOCK_FRAMES && near!==held){ held=near; onLock(near); }
  }
  function deafen(ms, now){ now=(typeof now==='number')?now:Date.now(); deafUntil=Math.max(deafUntil, now+ms); reset(); }
  return { feed, deafen, reset, held:()=>held };
}

/* The live listener: the mic → an analyser → the detector → onMidi(midi|null) per frame.
   Resolves { ok:true, stop } or { ok:false, key } (an i18n key saying why). Gesture-gated
   like every mic start; stop() gives the device back (refcounted). A caller that was
   closed while the permission prompt was up calls stop() as soon as this resolves. */
function pitchListen(onMidi){
  if(!micSupported()) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  const ctx=audio();
  if(!ctx) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  let stopped=false;
  return micAcquire().then(got=>{
    if(!got.ok) return { ok:false, key:got.key };
    const band=micBand();
    const analyser=ctx.createAnalyser();
    analyser.fftSize=band.fft;
    got.src.connect(analyser);          // never to the speakers: that is a feedback loop
    const detector=PitchDetector.forFloat32Array(analyser.fftSize);
    detector.minVolumeDecibels=20*Math.log10(MT_RMS);
    const buf=new Float32Array(analyser.fftSize);
    let raf=null;
    const frame=()=>{
      if(stopped) return;
      raf=requestAnimationFrame(frame);
      analyser.getFloatTimeDomainData(buf);
      const [hz, clarity]=detector.findPitch(buf, ctx.sampleRate);
      onMidi(hz>=band.lo && hz<=MT_HZ_HI && clarity>=PL_CLARITY ? micMidiFromHz(hz) : null);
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
