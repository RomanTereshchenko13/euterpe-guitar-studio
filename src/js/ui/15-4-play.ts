/* ===================== PLAY: the reference ▶, and the fallback when there is no Web Audio ===================== */
import { t } from '../core/03-i18n.ts';
import { devWarn } from '../core/04-constants.ts';
import { audioOut } from '../platform/04-audio-out.ts';
import { audio } from '../audio/05-audio.ts';
import {
  loopClock, loopToggle, playSrc, seq, seqClock, seqPlay, seqStop, stopLoop,
} from '../audio/06-backing.ts';
import { renderPlayBtn } from './15-0-strip.ts';

/* ---- the one ▶ in Reference: a play/stop toggle for the backing ----
   It plays what the drawer says — the chord on a loop, or the progression when there is
   one — with whatever band the drawer has on (the Jam). Whatever is sounding, the same
   press stops it. */
export function refPlayToggle(){
  if(seqClock) seqStop();
  else if(loopClock) stopLoop();
  else { audio(); if(playSrc==='prog' && seq.length) seqPlay(); else loopToggle(); }
  renderPlayBtn();
}

/* ---- no Web Audio: disable the playback controls with a hint, not dead buttons ---- */
export function applyAudioAvailability(){
  if(typeof window==='undefined') return true;
  const ok = audioOut.supported();
  if(ok){ const w=document.getElementById('audio-warn'); if(w) w.remove(); return true; }
  ['g-play','tb-metro','cof-cadence'].forEach(id=>{
    const el=document.getElementById(id); if(el){ (el as HTMLButtonElement).disabled=true; el.setAttribute('aria-disabled','true'); el.title=t('audio_off'); }
  });
  const row=document.getElementById('strip-row');
  if(row && !document.getElementById('audio-warn')){
    const w=document.createElement('span'); w.id='audio-warn'; w.className='audio-warn'; w.textContent=t('audio_off'); row.appendChild(w);
  }
  devWarn('Web Audio unavailable; playback controls disabled');
  return false;
}
