/* ===================== KEYBOARD SHORTCUTS ===================== */
import { ROOTS, kbdOn, mod } from '../core/04-constants.ts';
import { clickToggle } from '../audio/06-backing.ts';
import { keyRoot } from '../theory/08-chords.ts';
import { activeDrill } from '../practice/13-drill-registry.ts';
import { chipOffered, stripPlay, toggleSheet } from './15-0-strip.ts';
import { setKey } from './15-1-context.ts';
import { navTo } from './15-3-nav.ts';
import { openKbd } from './15-6-modals.ts';

/* ---- keyboard shortcuts ----
   Space=the strip's ▶ · M=click with ▶ · 1–3=nav · K=key sheet · A–G=key · [ ]=transpose · ?=help.
   1–3, K, A–G and [ ] wait while a drill is open. Settings → Display turns them all off.
   Ignored while typing, while a modal is open, or with Ctrl/Meta/Alt (browser shortcuts
   survive). Space is taken only when focus is NOT on a control, so a focused dot or
   button keeps its native Space. */
const NOTE_KEY: Record<string, number> = { a:9, b:11, c:0, d:2, e:4, f:5, g:7 };
function transposeKey(delta: number): void { const pc=mod(keyRoot+delta,12); setKey(pc, ROOTS[pc]); }
/* The key a shortcut means, whatever the layout: a Latin letter or digit as typed, else
   the physical key — in a Ukrainian layout A types "ф", and e.code is still "KeyA". */
export function shortcutKey(e: KeyboardEvent): string {
  const k=e.key||'';
  if(/^[a-z0-9]$/i.test(k)) return k.toLowerCase();
  const c=e.code||'';
  let m=c.match(/^Key([A-Z])$/); if(m) return m[1].toLowerCase();
  m=c.match(/^(?:Digit|Numpad)([0-9])$/); if(m) return m[1];
  if(c==='BracketLeft') return '[';
  if(c==='BracketRight') return ']';
  return k;
}
document.addEventListener('keydown',e=>{
  if(!kbdOn) return;
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  const tg=e.target as HTMLElement | null;
  if(tg && (tg.tagName==='INPUT'||tg.tagName==='SELECT'||tg.tagName==='TEXTAREA'||tg.isContentEditable)) return;
  // a modal is open — the tuner counts too, or "a" would retune the key mid-tuning
  if(!document.getElementById('cl-overlay')!.hidden || !document.getElementById('kbd-overlay')!.hidden) return;
  { const mo=document.getElementById('mic-overlay'); if(mo && !mo.hidden) return; }
  const k=e.key;
  if(k===' '||k==='Spacebar'){
    if(tg && tg.closest && tg.closest('button,a,[role="button"],[tabindex]')) return;   // let the focused control keep Space
    // the strip's ▶ — the backing in Reference, the running drill's verb in Practice
    const gp=document.getElementById('g-play') as HTMLButtonElement | null;
    if(!gp || gp.disabled || gp.closest('[hidden]')) return;
    e.preventDefault();
    stripPlay();
    return;
  }
  if(k==='?'){ e.preventDefault(); openKbd(); return; }
  const lk=shortcutKey(e);
  // M is the tempo sheet's click, wherever the strip offers the tempo
  if(lk==='m'){ const mb=document.getElementById('tb-metro') as HTMLButtonElement | null; if(chipOffered('tempo') && mb && !mb.disabled) clickToggle(); return; }
  /* Inside a drill the hands are on the guitar: a stray number would leave the drill and
     lose the round, a letter would move its key. Navigation and the key wait until it
     closes (Quit, or the drill's own end). */
  if(activeDrill()) return;
  // the number keys are the nav, in nav order
  if(lk==='1'){ navTo('practice'); return; }
  if(lk==='2'){ navTo('harmony'); return; }
  if(lk==='3'){ navTo('scales'); return; }
  if(lk==='['){ transposeKey(-1); return; }
  if(lk===']'){ transposeKey(1); return; }
  // K opens the key sheet (where the circle lives) wherever the strip offers the key
  if(lk==='k'){ if(chipOffered('key')) toggleSheet('key'); return; }
  if(NOTE_KEY[lk]!==undefined){ const pc=NOTE_KEY[lk]; setKey(pc, ROOTS[pc]); }
});
