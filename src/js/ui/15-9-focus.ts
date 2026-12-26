/* ===== Neck focus (v3): the neck alone, filling the screen =====
   One button on the lens. On a phone turned sideways this is the whole screen for the
   fretboard: the header, strip, controls and nav step aside (body.neck-focus) and the
   rows grow to fill the height. Where the browser allows it the page also goes
   fullscreen; leaving fullscreen (Esc, the system back) leaves focus too. Nothing is
   saved: focus is a moment, not a setting. The state is the body class itself, so
   applyLang can paint the button before this module has run. */
import { t } from '../core/03-i18n.ts';
import { assignFretCap, fretRange } from '../core/04-constants.ts';
import { ico } from '../core/04-icons.ts';
import { renderAllBoards } from '../state/12-toolbar-state.ts';

function neckFocusOn(){ return !!document.body && document.body.classList.contains('neck-focus'); }
export function paintNeckFocus(){
  const b = document.getElementById('neck-focus'); if(!b) return;
  const on = neckFocusOn();
  b.innerHTML = ico(on ? 'shrink' : 'expand');
  const lab = t(on ? 'neck_exit' : 'neck_full');
  b.setAttribute('aria-label', lab); b.title = lab;
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}
/* In focus the neck shows the first twelve frets from where the range starts (fewer if
   the range is shorter), so they fit the screen without scrolling. */
function neckFocusCap(){ const r = fretRange(); return Math.min(r.hi, Math.max(r.lo, 1) + 11); }
function setNeckFocus(on: boolean): void {
  on = !!on;
  document.body.classList.toggle('neck-focus', on);
  assignFretCap(on ? neckFocusCap() : 0);
  requestAnimationFrame(()=>renderAllBoards());
  const fsEl = document.fullscreenElement;
  if(on && !fsEl && document.documentElement.requestFullscreen){
    document.documentElement.requestFullscreen().catch(()=>{});
  } else if(!on && fsEl && document.exitFullscreen){
    document.exitFullscreen().catch(()=>{});
  }
  paintNeckFocus();
}
{ const b = document.getElementById('neck-focus');
  if(b) b.addEventListener('click', ()=>setNeckFocus(!neckFocusOn()));
  document.addEventListener('fullscreenchange', ()=>{ if(!document.fullscreenElement && neckFocusOn()) setNeckFocus(false); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && neckFocusOn()) setNeckFocus(false); });
  /* going fullscreen or turning the phone changes the room the neck has: refit it */
  let rz: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', ()=>{ if(!neckFocusOn()) return; clearTimeout(rz); rz = setTimeout(()=>renderAllBoards(), 150); });
  paintNeckFocus(); }
