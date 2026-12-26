/* ===================== SHARED MIC INPUT =====================
   One microphone for every consumer (tuner, onset detection, calibration): one
   permission prompt, one stream, one recording indicator.

   REFCOUNTED: the tuner and a scored drill can be open at once, and whoever stops last
   releases the device. micRelease() stops the tracks at zero — only that clears the
   browser's recording dot; a disconnected-but-live stream still reads as listening.

   getUserMedia exists only on https / localhost, so everything here degrades to
   "unsupported" rather than throwing; callers check micSupported() and hide their
   entry points.

   Slot 13, ahead of every slot-14 consumer: `let micStream` and friends aren't hoisted. */
import { devWarn } from '../core/04-constants.ts';
import { audio, audioSessionType } from '../audio/05-audio.ts';
import { syncWakeLock } from '../audio/06-backing.ts';


/* Can this build ask for a mic at all? Secure context + the API + Web Audio. */
export function micSupported(): boolean {
  if(typeof window==='undefined' || typeof navigator==='undefined') return false;
  if(!window.isSecureContext) return false;
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
  return !!(window.AudioContext || window.webkitAudioContext);
}

/** what micAcquire resolves to: the shared source node, or why not (an i18n key). Each
    side names the other's field as absent, so plain-JS callers can read either. */
export type MicAcquired = { ok: true; src: MediaStreamAudioSourceNode; key?: undefined } | { ok: false; key: string; src?: undefined };
let micStream: MediaStream | null = null;    // the one live MediaStream
let micSrc: MediaStreamAudioSourceNode | null = null;       // its MediaStreamAudioSourceNode, shared by all consumers
let micUsers = 0;        // refcount
let micPending: Promise<MicAcquired> | null = null;   // in-flight acquire, so two simultaneous callers share one prompt

/* A getUserMedia rejection as an i18n key: the user's next step differs in each case
   (re-allow in site settings, plug a mic in, quit the other app). */
export function micErrKey(err: unknown): string {
  const name = err && (err as { name?: string }).name;
  if(name==='NotAllowedError' || name==='SecurityError') return 'mic_denied';
  if(name==='NotFoundError' || name==='OverconstrainedError') return 'mic_nodev';
  if(name==='NotReadableError' || name==='AbortError') return 'mic_busy';
  return 'mic_err';
}

/* Acquire (or join) the shared mic: { ok:true, src } or { ok:false, key }. Only ever
   from a user gesture — the prompt must be something the user asked for. */
export function micAcquire(): Promise<MicAcquired> {
  if(!micSupported()) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  const ctx = audio();
  if(!ctx) return Promise.resolve({ ok:false, key:'mic_unsupported' });
  if(micSrc){ micUsers++; return Promise.resolve({ ok:true, src:micSrc }); }
  if(micPending) return micPending.then(r=>{ if(r.ok) micUsers++; return r; });
  // Ask for the raw signal: AGC pumps the level (destroys onset dynamics), noise
  // suppression carves out sustained tones (destroys pitch), and echo cancellation can
  // gate the string entirely.
  audioSessionType('play-and-record');
  micPending = navigator.mediaDevices.getUserMedia({
    audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false }
  }).then((stream): MicAcquired=>{
    micStream = stream;
    const src = micSrc = ctx.createMediaStreamSource(stream);
    micUsers = 1;
    micPending = null;
    syncWakeLock();
    return { ok:true, src };
  }).catch((err): MicAcquired=>{
    micPending = null;
    audioSessionType('playback');
    devWarn('mic: getUserMedia failed', err);
    return { ok:false, key:micErrKey(err) };
  });
  return micPending;
}

/* Drop one reference. At zero the device is genuinely released. */
export function micRelease(): void {
  if(micUsers>0) micUsers--;
  if(micUsers>0 || !micStream) return;
  try{ if(micSrc) micSrc.disconnect(); }catch(_){}
  try{ micStream.getTracks().forEach(tr=>tr.stop()); }catch(_){}
  micSrc = null; micStream = null;
  audioSessionType('playback');
  syncWakeLock();
}

/* Hard release regardless of the refcount, for a hidden tab or pagehide; consumers
   re-acquire when they next start. */
export function micReleaseAll(): void { micUsers = 0; micRelease(); }

export function micLive(): boolean { return !!micSrc; }
