/* ===== Neck focus (v3): the neck alone, filling the screen =====
   One button on the lens. On a phone turned sideways this is the whole screen for the
   fretboard: the header, strip, controls and nav step aside (body.neck-focus) and the
   rows grow to fill the height. Where the browser allows it the page also goes
   fullscreen; leaving fullscreen (Esc, the system back) leaves focus too. Nothing is
   saved: focus is a moment, not a setting. */
let neckFocus = false;
function paintNeckFocus(){
  const b = document.getElementById('neck-focus'); if(!b) return;
  b.innerHTML = ico(neckFocus ? 'shrink' : 'expand');
  const lab = t(neckFocus ? 'neck_exit' : 'neck_full');
  b.setAttribute('aria-label', lab); b.title = lab;
  b.setAttribute('aria-pressed', neckFocus ? 'true' : 'false');
}
function setNeckFocus(on){
  neckFocus = !!on;
  document.body.classList.toggle('neck-focus', neckFocus);
  const fsEl = document.fullscreenElement;
  if(neckFocus && !fsEl && document.documentElement.requestFullscreen){
    document.documentElement.requestFullscreen().catch(()=>{});
  } else if(!neckFocus && fsEl && document.exitFullscreen){
    document.exitFullscreen().catch(()=>{});
  }
  paintNeckFocus();
}
{ const b = document.getElementById('neck-focus');
  if(b) b.addEventListener('click', ()=>setNeckFocus(!neckFocus));
  document.addEventListener('fullscreenchange', ()=>{ if(!document.fullscreenElement && neckFocus) setNeckFocus(false); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && neckFocus) setNeckFocus(false); });
  paintNeckFocus(); }
