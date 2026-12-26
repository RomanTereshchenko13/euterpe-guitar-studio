/* ===================== Platform: sound out =====================
   Everything the app plays goes through Web Audio. This module is where its contexts come
   from and how the phone's audio session is set, so another shell (a native app whose
   WebView needs a different setup, say) changes that here by replacing this module with
   one that has the same exports. The graph and the scheduler (05-audio.ts) stay as they
   are. */
export interface AudioOut {
  /** can this browser play at all */
  supported(): boolean;
  /** a new context to play through, or null if the browser refuses */
  createContext(): AudioContext | null;
  /** an offline context that only decodes (the recordings, ahead of time), or null */
  createOffline(channels: number, length: number, rate: number): OfflineAudioContext | null;
  /** iOS's audio session: 'playback' plays through the ring/silent switch, as a music app
      should; 'play-and-record' while the mic is open, or Safari picks it itself and moves
      the sound to the earpiece. Where there is no Audio Session API it does nothing. */
  session(type: AudioSession['type']): void;
  /** the audio inputs and outputs as one string, to tell when they change; '' until the mic
      has been allowed (the list has no labels before that, and would "change" the moment
      it was) */
  route(): Promise<string>;
  /** fn runs when a device is connected or removed (a headset, Bluetooth) */
  onRouteChange(fn: () => void): void;
}

export const audioOut: AudioOut = {
  supported: ()=>!!(window.AudioContext || window.webkitAudioContext),
  createContext(){
    try{ return new (window.AudioContext||window.webkitAudioContext!)(); }catch(e){ return null; }
  },
  createOffline(channels, length, rate){
    const OAC=window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if(!OAC) return null;
    try{ return new OAC(channels, length, rate); }catch(e){ return null; }
  },
  session(type){
    try{ if(typeof navigator!=='undefined' && navigator.audioSession && navigator.audioSession.type!==type) navigator.audioSession.type=type; }catch(_){}
  },
  route(){
    const md=typeof navigator!=='undefined' && navigator.mediaDevices;
    if(!md || !md.enumerateDevices) return Promise.resolve('');
    return md.enumerateDevices().then(list=>{
      const a=list.filter(d=>d.kind==='audioinput' || d.kind==='audiooutput');
      if(!a.some(d=>d.label)) return '';
      return a.map(d=>d.kind+':'+d.deviceId+':'+d.label).sort().join('|');
    }).catch(()=>'');
  },
  onRouteChange(fn){
    if(navigator.mediaDevices && navigator.mediaDevices.addEventListener)
      navigator.mediaDevices.addEventListener('devicechange', fn);
  },
};
