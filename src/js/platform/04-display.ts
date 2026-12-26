/* ===================== Platform: the display =====================
   Keeping the screen awake and going fullscreen. The app does both only through `display`,
   so another shell can do them its own way by replacing this module with one that has the
   same exports. Where the browser lacks an API the call does nothing (no wake lock on
   iOS < 16.4 or over http; no Fullscreen API on iPhone). */
export interface Display {
  /** keep the screen on (true) or let it sleep again (false); safe to call repeatedly */
  keepAwake(on: boolean): void;
  /** enter or leave fullscreen; a refusal is ignored */
  fullscreen(on: boolean): void;
  isFullscreen(): boolean;
  /** fn runs whenever fullscreen is entered or left, by the app or by the player (Esc, back) */
  onFullscreenChange(fn: () => void): void;
}

/* The browser drops a wake lock while the page is hidden: the caller asks again when it
   is visible (06-backing.ts syncWakeLock). */
let wakeLock: WakeLockSentinel | null=null, wakeReq=false, wakeOn=false;

export const display: Display = {
  keepAwake(on){
    if(typeof navigator==='undefined' || !navigator.wakeLock) return;
    wakeOn=on;
    if(on && !wakeLock && !wakeReq){
      wakeReq=true;
      navigator.wakeLock.request('screen').then(wl=>{
        wakeReq=false;
        if(!wakeOn){ wl.release().catch(()=>{}); return; }   // let go while the request was in flight
        wakeLock=wl; wl.addEventListener('release', ()=>{ wakeLock=null; });
      }).catch(()=>{ wakeReq=false; });                       // permission / gesture / unsupported: ignore
    } else if(!on && wakeLock){
      const wl=wakeLock; wakeLock=null; wl.release().catch(()=>{});
    }
  },
  fullscreen(on){
    const fsEl = document.fullscreenElement;
    if(on && !fsEl && document.documentElement.requestFullscreen){
      document.documentElement.requestFullscreen().catch(()=>{});
    } else if(!on && fsEl && document.exitFullscreen){
      document.exitFullscreen().catch(()=>{});
    }
  },
  isFullscreen: ()=>!!document.fullscreenElement,
  onFullscreenChange: fn=>{ document.addEventListener('fullscreenchange', fn); },
};
