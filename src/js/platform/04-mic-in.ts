/* ===================== Platform: the microphone =====================
   Where the mic's signal comes from. The app opens it only through `micIn` (13-mic.ts
   shares the one stream among the drills and the tuner), so another shell can bring the
   signal in its own way by replacing this module with one that has the same exports. */
export interface MicIn {
  /** can this page ask for a mic at all: a secure context and the API */
  supported(): boolean;
  /** ask for the raw signal; rejects with the browser's error (13-mic.ts micErrKey names it) */
  open(): Promise<MediaStream>;
}

export const micIn: MicIn = {
  supported(){
    if(typeof window==='undefined' || typeof navigator==='undefined') return false;
    if(!window.isSecureContext) return false;
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  },
  /* The raw signal: AGC pumps the level (destroys onset dynamics), noise suppression
     carves out sustained tones (destroys pitch), and echo cancellation can gate the string
     entirely. */
  open: ()=>navigator.mediaDevices.getUserMedia({
    audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false }
  }),
};
