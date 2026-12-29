/* ===================== NAVIGATION: help, tabs, the mode axis, seams into and out of Practice ===================== */
import { stopReferenceTransport } from '../audio/06-backing.ts';
import { motionOK } from '../board/07-render-shared.ts';
import { scView } from '../theory/10-scales.ts';
import {
  applyAsideState, assignCurrentMode, assignCurrentTab, currentMode, currentTab, saveState,
} from '../state/12-toolbar-state.ts';
import { activeDrill, exitAllDrills, showDrillHome } from '../practice/13-drill-registry.ts';
import { startTrack } from '../practice/13-learner.ts';
import { closePopSheets, placeStrip, renderStrip } from './15-0-strip.ts';
import {
  applyBoardRegion, applyHarmonyExtras, renderActiveContext, renderPractice, setHView, setScView,
} from './15-1-context.ts';

/* One ? folds both the view's description and the board hint. A body class drives it
   because the two texts live in different subtrees (.main vs .board-meta). */
let helpOpen = false;
function applyHelpState(): void {
  document.body.classList.toggle('help-open', helpOpen);
  document.querySelectorAll('.ph-help').forEach(b=>{ b.classList.toggle('on', helpOpen); b.setAttribute('aria-expanded', helpOpen?'true':'false'); });
}
document.querySelectorAll('.ph-help').forEach(btn=>{ btn.addEventListener('click',()=>{ helpOpen=!helpOpen; applyHelpState(); }); });
applyHelpState();

export function selectTab(name: string): void {
  // Playback persists across tabs on purpose — it is a backing track; the strip's ▶,
  // on both tabs, stops it.
  assignCurrentTab(name==='scales' ? 'scales' : 'harmony');
  document.querySelectorAll('.panel').forEach(x=>x.classList.toggle('active', x.id==='panel-'+currentTab));
  applyNav();
  applyAsideState();
  applyBoardRegion();
  applyHarmonyExtras();
  renderActiveContext();
  saveState();
}
// The mode axis: Reference vs Practice, orthogonal to selectTab; body classes drive
// the show/hide CSS. Leaving Practice ends the running drill.
//
// Playback does NOT persist across modes: a drill brings its own click, bed and
// scheduler, and a surviving reference loop would play over it with its controls
// hidden. Reference owns the transport, Practice owns the drill.
export function setMode(mode: string): void {
  assignCurrentMode(mode==='practice' ? 'practice' : 'reference');
  document.body.classList.toggle('mode-reference', currentMode==='reference');
  document.body.classList.toggle('mode-practice', currentMode==='practice');
  applyNav();
  placeStrip();   // above the neck, or under the drill header
  if(currentMode==='reference'){
    // leaving Practice ends whatever was running
    exitAllDrills();
    applyAsideState(); applyBoardRegion(); applyHarmonyExtras(); renderActiveContext();
  } else {
    stopReferenceTransport();
    // entering Practice with no drill running: show the home (a drill starter swaps it
    // for its own area right after)
    if(!activeDrill()) showDrillHome();
    renderPractice();
  }
  renderStrip();
  saveState();
}
/* One navigation: two reference subjects and Practice, each a real tabpanel.
   navTo() sets the mode the destination belongs to and, for a reference one, the tab. */
/* Each section keeps its own place on the page, as a phone's tab bar does: coming back
   to Chords finds the shapes you were reading, a section seen for the first time opens
   at its top (not halfway down, where the last one was left), and tapping the section
   you are already in takes you back to its top. */
const NAV_SCROLL: Record<string, number> = {};
export function navTo(panel: string): void {
  const se=document.scrollingElement || document.documentElement;
  const from = currentMode==='practice' ? 'practice' : currentTab;
  if(from!==panel) NAV_SCROLL[from]=se.scrollTop;
  if(panel==='practice'){ setMode('practice'); }
  else { if(currentMode!=='reference') setMode('reference'); selectTab(panel); }
  applyNav();
  se.scrollTop = from===panel ? 0 : (NAV_SCROLL[panel] || 0);
}
// painted from the live state, so the nav follows shortcuts and seam jumps too
function applyNav(): void {
  const cur = currentMode==='practice' ? 'practice' : currentTab;
  document.querySelectorAll<HTMLElement>('.navbtn').forEach(b=>{
    const on = b.dataset.panel===cur;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on?'true':'false');
    b.tabIndex = on?0:-1;
  });
}
(function initNav(){
  const nav=document.getElementById('mainnav'); if(!nav) return;
  nav.setAttribute('role','tablist');
  document.querySelectorAll<HTMLElement>('.navbtn').forEach(b=>{
    b.setAttribute('role','tab'); b.id='tab-'+b.dataset.panel;
    b.setAttribute('aria-controls','panel-'+b.dataset.panel);
  });
  document.querySelectorAll('.panel, .practice-panel').forEach(p=>{
    p.setAttribute('role','tabpanel'); p.setAttribute('aria-labelledby','tab-'+p.id.replace('panel-',''));
  });
  nav.addEventListener('keydown',e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft') return;
    const btns=[...document.querySelectorAll<HTMLElement>('.navbtn')], cur=btns.findIndex(x=>x.classList.contains('active'));
    const nxt=btns[(cur+(e.key==='ArrowRight'?1:btns.length-1))%btns.length];
    navWithMotion(nxt.dataset.panel!); nxt.focus(); e.preventDefault();
  });
  nav.addEventListener('click',e=>{
    const b=(e.target as Element).closest<HTMLElement>('.navbtn'); if(!b) return;
    navWithMotion(b.dataset.panel!);
  });
  applyNav();
})();
/* Switching sections cross-fades the page where the browser has view transitions
   (Chrome, Edge, Safari 18+); elsewhere, under reduced motion and in tests it switches
   at once. A short tick on phones that vibrate. */
function navWithMotion(panel: string): void {
  // the player moved on: a picker or Settings left open from the last section shuts
  // (a restored save still opens with its sheet up — that path is navTo, not this)
  closePopSheets();
  const go=()=>navTo(panel);
  if(typeof navigator!=='undefined' && navigator.vibrate){ try{ navigator.vibrate(6); }catch(e){ /* not allowed */ } }
  if(motionOK() && typeof document.startViewTransition==='function'){ try{ document.startViewTransition(go); return; }catch(e){ /* fall through */ } }
  go();
}
/* ---- "Drill this": a reference view opens the drill about what is on screen ----
   The one curated view → track map:

     chord tones (+ triads) → rhythm-guitar   the chord on screen, strummed in time
     scale                  → timing   this scale, walked in one box on the beat
     notes                  → fretfind find the note on the guitar, string by string

     "play over this"       → improv   improvise over the chord with the band, the neck following it

   Arpeggio has no drill seam of its own: its notes are what Improvise lands on.
   Everything else goes through startTrack(), like every door. */
export const SEAM_TRACKS: Record<string, string> = { chords:'rhythm-guitar', scale:'timing', notes:'fretfind', improv:'improv' };
document.addEventListener('click', e=>{
  const b=(e.target as Element).closest<HTMLElement>('[data-seam]'); if(!b) return;
  const track=SEAM_TRACKS[b.dataset.seam!]; if(!track) return;
  setMode('practice');
  startTrack(track);
});
/* ---- the way back: a drill summary's "Review on the neck" ----
   Leaving Practice ends the drill; the page starts at the top, where the view's heading
   and neck are. */
export function openReference(tab: string, sub: string): void {
  navTo(tab);
  if(tab==='harmony') setHView(sub); else setScView(sub as typeof scView);
  (document.scrollingElement || document.documentElement).scrollTop = 0;
}
