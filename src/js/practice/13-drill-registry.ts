/* ===================== Drill registry =====================
   Every drill announces itself here, so the shell (mode switch, home view, language
   repaint, drill header, the strip) iterates DRILLS instead of keeping its own list.

   An entry:
     { id, area:'<area element id>',
       begin:fn(arg),              // set up its state + paint its stage (the shell does the rest)
       end:fn,                     // stop its clocks, release the mic, drop its state
       isActive:()=>boolean,       // is this drill running right now?
       refreshLang:fn|undefined,   // optional: re-paint an in-flight drill
       onKey:fn|undefined,         // optional: re-derive from a new key or chord
       key:true|fn|undefined,      // optional: it reads the key → the strip's key chip
       chord:true|fn|undefined,    // optional: it reads the chord → the strip's chord chip
                                   //   (a function when it depends on the drill's setup)
       tempo:true|undefined,       // optional: it runs on the shared tempo → the tempo chip
       play:fn|undefined,          // optional: the strip's ▶ in this drill
       playing:()=>boolean|undefined,  // optional: ▶ is a play/stop toggle (■ while true)
       playKey:()=>'<i18n key>'|undefined,  // optional: what ▶ says (Start, Replay …)
       setup:'<element id>'|undefined,  // optional: the disclosure the shell folds
       mic:()=>boolean|undefined,  // optional: does it offer a scored tier right now?
       micOn:()=>boolean|undefined,  // optional: is that tier switched on?
       onMic:fn|undefined,         // optional: the shared mic button was pressed
       latency:false|undefined,    // optional: false = it listens for pitch, not timing, so
                                   //   the latency calibration is not offered
       tracks:[...] }              // what this drill teaches + how its result is measured

   The learner model works in TRACKS, not drills: ear training is one drill with two
   tracks, and the note drill has both kinds (per-item recall AND a per-round score).

     { id:'note',                 // stable track id
       kind:'recall'|'perf',      // recall → SRS-scheduled · perf → trended, with a best
       items:'note',              // recall only: the item-id namespace ("note:E")
       sess:'notes',              // the session drill-id namespace ("timing:8ths")
       reads:['strum',…],         // optional: older namespaces this track carries on
       better:'high'|'low',       // perf only: which direction is improvement
       unit:'pct'|'bars',         // perf only: what the number is, for the readout
       metric:'err',              // optional: the headline and trend are the timing error
       scored:'mic',              // optional: it listens — the card's 🎤
       first:true,                // optional: Next up on a fresh profile (one track)
       arg:any }                  // optional: handed to the drill's begin()

   `scored` is declared, not derived from mic(): mic() says whether the tier can run on
   this device right now, the card's 🎤 says what kind of drill this is on any device.

   Slot 13 is load-bearing: DRILLS is a const, so it must exist before the slot-14
   drill files register into it. */
import { t } from '../core/03-i18n.ts';
import { ico } from '../core/04-icons.ts';
import { motionOK } from '../board/07-render-shared.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { GOAL_MIN_BARS, learner, recordSession, sessCounts, trendScore } from './13-learner.ts';
import { applyCalBox } from './14-calibration.ts';
import { closePopSheets, renderStrip } from '../ui/15-0-strip.ts';
import { renderPractice } from '../ui/15-1-context.ts';


/** a track as a drill declares it (see the comment above) */
interface TrackDef {
  id: string; kind: 'recall' | 'perf'; label?: string;
  items?: string; sess?: string; reads?: string[];
  better?: 'high' | 'low'; unit?: 'pct' | 'bars'; metric?: 'err'; scored?: 'mic';
  first?: boolean; arg?: unknown;
}
/** a registered drill (see the comment above) */
interface Drill {
  id: string; area?: string; setup?: string;
  begin: (arg?: any) => void; end: () => void; isActive: () => boolean;
  refreshLang?: () => void; onKey?: () => void;
  key?: true | (() => boolean); chord?: true | (() => boolean); tempo?: true;
  play?: () => void; playing?: () => boolean; playKey?: () => string;
  mic?: () => boolean; micOn?: () => boolean; micListening?: () => boolean; onMic?: () => void;
  latency?: false; tracks?: TrackDef[];
}
/** a track as the learner model reads it: the declaration plus the drill that hosts it */
export type DrillTrack = TrackDef & { drill: Drill };
/** one "go back to what teaches this" button on a finished drill's summary */
export interface ReviewItem { label: string; open: () => void }

export const DRILLS: Drill[] = [];

export function registerDrill(d: Drill): Drill { DRILLS.push(d); return d; }

// guarded, so one broken drill can never take down a mode switch
function drillIsActive(d: Drill): boolean { try{ return !!d.isActive(); }catch(_){ return false; } }

// the running drill, or null
export function activeDrill(): Drill | null {
  return DRILLS.find(drillIsActive) || null;
}

// end every running drill (leaving Practice)
export function exitAllDrills(): void {
  DRILLS.forEach(d=>{ if(drillIsActive(d)) drillClose(d); });
  drillShellLeft();
}
/* The header's Quit: the player abandons the drill. Both ways out (this and exitAllDrills) end in drillShellLeft(), so the header never keeps
   naming a drill that isn't running. Focus goes back to the card that opened it. */
export function quitDrill(): void {
  const d=activeDrill(), tr=curTrack;
  closePopSheets();   // a picker opened inside the drill does not follow you out
  if(d) drillClose(d);
  drillShellLeft();
  focusTrackCard(tr);
}
/* Quit and a mode switch: the header stops naming a drill */
function drillShellLeft(): void {
  setCurTrack(null); applyDrillCtx();
}

/* ---- the lifecycle: the registry opens and closes every drill ----
   A drill provides begin(arg) (its state and the first paint of its stage) and end()
   (stop its clocks, release the mic, drop its state). Everything around them is here:
   one area shown and the home hidden, the header named and focused; on the way out the
   area hidden, the home repainted, focus back on the card. */
export function drillOpen(d: Drill | null | undefined, arg?: unknown): void {
  if(!d) return;
  DRILLS.forEach(o=>{ if(drillIsActive(o)) o.end(); });   // one drill at a time; Again restarts
  const home=document.getElementById('practice-home'); if(home) home.hidden=true;
  DRILLS.forEach(o=>{ const a=o.area && document.getElementById(o.area); if(a) a.hidden = o!==d; });
  closePopSheets();
  clearStaleFeedback(d);
  d.begin(arg);
  drillShellEnter();
  const nm=document.getElementById('drill-ctx-name'); if(nm && nm.textContent) nm.focus();
}
/* A drill reopened later must not greet you with the last run's verdict ("Here it is:
   fret 7"), painted in whatever language was on then. Its live lines are emptied before
   begin(), which paints what the new run needs; a tone class (ok / warn / bad) goes too. */
function clearStaleFeedback(d: Drill | null | undefined): void {
  const a=d && d.area && document.getElementById(d.area); if(!a) return;
  a.querySelectorAll('.ff-feedback, .ec-feedback, .ear-feedback').forEach(el=>{ el.textContent=''; el.className=el.classList[0]; });
}
function drillClose(d: Drill): void {
  if(drillIsActive(d)) d.end();
  const a=d.area && document.getElementById(d.area); if(a) a.hidden=true;
  const home=document.getElementById('practice-home'); if(home) home.hidden=false;
  renderPractice();
}
/* A finished drill's Done: closes it like Quit, back to its card */
export function drillDone(d?: Drill | null): void {
  d = d || activeDrill(); if(!d) return;
  const tr=curTrack;
  closePopSheets();
  drillClose(d);
  setCurTrack(null); applyDrillCtx();
  focusTrackCard(tr);
}
function focusTrackCard(id: string | null): void {
  if(!id) return;
  const card=document.querySelector<HTMLElement>('#practice-home .drill-card[data-track="'+id+'"]');
  if(card && !card.closest('[hidden]')) card.focus();
}
export function drillById(id: string): Drill | null { return DRILLS.find(d=>d.id===id) || null; }

/* A run that counts: recorded, saved, the home behind the drill repainted, and the
   result said aloud in the live region — the summary and score lines are only seen. */
export function drillRecord(sessId: string, score: number, err?: { err: number } | null): void {
  recordSession(sessId, score, undefined, err);
  saveState();
  renderPractice();
  const tr=trackBySess(sessNs(sessId));
  // a track scored on its timing error says that, when the run has one
  const said = tr && tr.metric==='err' && err ? { last:err.err, unit:'ms' } : { last:score, unit:tr ? tr.unit : '' };
  const live=document.getElementById('drill-live');
  // a run too short for the day's goal says so, rather than quietly not counting
  const short = learner.sessions.length && !sessCounts(learner.sessions[learner.sessions.length-1]);
  if(live) live.textContent=(tr && tr.label ? t(tr.label)+': ' : '')+trendScore(said)+
    (short ? ' · '+t('td_too_short').replace('{n}', GOAL_MIN_BARS) : '');
}

/* The finite drills' summary (notes, ear): stats, a way back to what teaches the misses,
   Again and Done. `stats` is [[value, label]…]; Again reopens the same track. */
export function renderDrillSummary(hostId: string, activeId: string, o: { stats: [string | number, string][]; review?: ReviewItem[]; again: () => void }): void {
  const el=document.getElementById(hostId); if(!el) return;
  const act=document.getElementById(activeId); if(act) act.hidden=true;
  const stat=(v: string | number,l: string)=>'<div class="pp-stat"><div class="pp-val">'+v+'</div><div class="pp-lab">'+l+'</div></div>';
  const review=o.review || [];
  el.innerHTML='<div class="drill-done-title">'+t('drill_complete')+'</div>'+
    '<div class="pp-stats">'+o.stats.map(s=>stat(s[0], s[1])).join('')+'</div>'+
    drillReviewHTML(review)+
    '<div class="drill-actions"><button class="btn play" data-sum="again"></button><button class="btn" data-sum="done"></button></div>';
  el.hidden=false;
  wireDrillReview(el, review);
  const ag=el.querySelector<HTMLElement>('[data-sum="again"]')!; ag.textContent=t('drill_again'); ag.onclick=o.again;
  const dn=el.querySelector<HTMLElement>('[data-sum="done"]')!;  dn.textContent=t('drill_done');  dn.onclick=()=>drillDone();
  el.querySelectorAll('.pp-val').forEach(countUp);
}
/* a result counts up to its value, so the summary lands like a score; only with motion,
   so the text is final at once under reduced motion and in tests */
function countUp(el: Element): void {
  if(!motionOK()) return;
  const txt=el.textContent!, m=txt.match(/-?\d+(\.\d+)?/); if(!m) return;
  const to=parseFloat(m[0]), dec=m[1] ? m[1].length-1 : 0, t0=performance.now(), D=650;
  const step=(now: number)=>{
    const k=Math.min(1, (now-t0)/D), e=1-Math.pow(1-k, 3);
    el.textContent=txt.replace(m[0], (to*e).toFixed(dec));
    if(k<1) requestAnimationFrame(step); else el.textContent=txt;
  };
  requestAnimationFrame(step);
}

/* The shared key picker changed the context key: tell the running drill to re-derive
   (bars, round, board). Drills with nothing key-dependent omit onKey. */
export function drillKeyChanged(): void {
  const d=activeDrill();
  if(d && typeof d.onKey==='function'){ try{ d.onKey(); }catch(_){} }
}

/* ---- THE DRILL SHELL ----
   Which track is running. Every door into a drill goes through startTrack(), so the
   header can name the TRACK the player picked — not the drill hosting it (ear
   training hosts two). */
export let curTrack: string | null = null;
export function setCurTrack(id: string | null | undefined): void { curTrack = id || null; }
function curTrackObj(): DrillTrack | null { return curTrack ? trackById(curTrack) : null; }

// the setup and hint disclosures; one drill runs at a time, re-derived on every start
let drillSetupOpen = true, drillHintOpen = false;
/* Tracks the player has run at least once (persisted). The hint opens only on a
   first meeting: it is the only instruction a first-timer has. */
export let drillSeen: Record<string, number> = {};
export function assignDrillSeen(v: typeof drillSeen): void { drillSeen=v; }

// every drill's start(): the setup opens, the hint opens only if this track is new
function drillShellEnter(): void {
  drillSetupOpen = true;
  const tr = curTrack;
  drillHintOpen = !(tr && drillSeen[tr]);
  if(tr && !drillSeen[tr]){ drillSeen[tr]=1; saveState(); }
  applyDrillCtx();
}
/* Called when a run actually begins (▶): fold the setup and the hint — a picker you have
   already used and a paragraph you have already read are the least useful things on
   screen while playing, and the stage moves up under the strip. Re-opening either
   mid-run is one tap. */
export function drillRunStarted(): void {
  if(!drillSetupOpen && !drillHintOpen) return;
  drillSetupOpen=false; drillHintOpen=false;
  applyDrillCtx();
}

/* A header button's word beside its icon: shown where the row has room (CSS hides it on
   a phone, where the icon and its tooltip/label carry it), so "what is this?" has an
   answer on sight. */
export function btnTxt(s: string): string { return '<span class="btn-txt">'+s+'</span>'; }
/* the setup handle's sliders */
const SETUP_ICON='<svg class="ico-setup" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">'+
  '<path d="M3 5h14M3 10h14M3 15h14"/><circle cx="7" cy="5" r="2" fill="var(--bg-panel)"/><circle cx="13" cy="10" r="2" fill="var(--bg-panel)"/><circle cx="9" cy="15" r="2" fill="var(--bg-panel)"/></svg>';
/* The header and the strip are derived from the running drill: the strip's key, chord
   and tempo chips and its ▶ from what the entry declares, the mic only when mic() says
   so. A drill declares what it needs and never touches this markup. */
export function applyDrillCtx(): void {
  const d=activeDrill();
  const q=document.getElementById('drill-ctx-quit');
  if(q){ q.setAttribute('aria-label', t('drill_quit')); q.title=t('drill_quit'); }

  // the name comes from the track the player opened, not from the drill that hosts it
  const nm=document.getElementById('drill-ctx-name');
  if(nm){ const tr=curTrackObj(); nm.textContent = tr && tr.label ? t(tr.label) : ''; }

  /* the setup handle, only for a drill that HAS a setup — a disclosure over an empty
     box is worse than none. An icon (sliders), so a long drill name keeps its room on a
     phone; its name is the label and the tooltip. */
  const hasSetup=!!(d && d.setup && document.getElementById(d.setup));
  const sb=document.getElementById('drill-ctx-setup');
  if(sb){
    sb.hidden=!hasSetup;
    if(hasSetup){
      sb.innerHTML=SETUP_ICON+btnTxt(t('drill_setup'));
      sb.setAttribute('aria-label', t('drill_setup')); sb.title=t('drill_setup');
      sb.classList.toggle('active', drillSetupOpen);
      sb.setAttribute('aria-expanded', drillSetupOpen?'true':'false');
      if(d.setup) sb.setAttribute('aria-controls', d.setup);
    }
  }
  if(document.body){
    // the panel's own heading would sit above the drill header that already names it
    document.body.classList.toggle('drill-running', !!d);
    document.body.classList.toggle('drill-setup-open', hasSetup && drillSetupOpen);
    document.body.classList.toggle('drill-help-open', drillHintOpen);
  }
  const hb=document.getElementById('drill-ctx-help');
  if(hb){ hb.innerHTML='<span class="drill-help-q" aria-hidden="true">?</span>'+btnTxt(t('drill_help'));
    hb.setAttribute('aria-label', t('drill_help')); hb.title=t('drill_help');
    hb.classList.toggle('on', drillHintOpen); hb.setAttribute('aria-expanded', drillHintOpen?'true':'false'); }

  /* the mic: visibility is the shell's call; the label and pressed state belong to
     13-scored.ts, which knows whether it is listening */
  const mb=document.getElementById('drill-ctx-mic');
  if(mb){
    let on=false;
    if(d && typeof d.mic==='function'){ try{ on=!!d.mic(); }catch(_){ on=false; } }
    mb.hidden=!on;
    // its face and pressed state, for every drill (a scored run repaints the same)
    if(on){
      // pressed as soon as it is switched on; "Listening" only once the mic is really open
      const pressed=drillMicOn(), live=pressed && drillMicListening();
      mb.innerHTML=ico('mic')+btnTxt(t(live ? 'drill_mic_on' : 'drill_mic'));
      mb.setAttribute('aria-label', t('on_listen')); mb.title=t('on_listen');
      mb.classList.toggle('active', pressed); mb.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    }
  }
  // the latency, in the mic flow: its button while the mic is on, its box when offered
  applyCalBox(drillMicOn() && !(d && d.latency===false));
  renderStrip();
}
/* is the running drill's mic really open (not just switched on, waiting on a prompt)?
   A drill that doesn't say is taken at its micOn(). */
function drillMicListening(): boolean {
  const d=activeDrill();
  if(!d) return false;
  const f = typeof d.micListening==='function' ? d.micListening : d.micOn;
  if(typeof f!=='function') return false;
  try{ return !!f(); }catch(_){ return false; }
}
/* is the running drill's scored tier switched on? */
function drillMicOn(): boolean {
  const d=activeDrill();
  if(!d || typeof d.micOn!=='function') return false;
  try{ return !!d.micOn(); }catch(_){ return false; }
}
// the shared mic button was pressed → hand it to whichever drill is running
export function drillMicToggle(): void {
  const d=activeDrill();
  if(d && typeof d.onMic==='function'){ try{ d.onMic(); }catch(_){} }
}
// the setup / hint disclosures, from the two header buttons
export function drillSetupToggle(): void { drillSetupOpen=!drillSetupOpen; applyDrillCtx(); }
export function drillHintToggle(): void { drillHintOpen=!drillHintOpen; applyDrillCtx(); }

/* ---- tracks: the learner model's view of the registry ----
   Read lazily (never cached): drills register at slot 14, after this file. */
export function drillTracks(): DrillTrack[] {
  const out: DrillTrack[]=[];
  DRILLS.forEach(d=>{ (d.tracks||[]).forEach(tr=>{ out.push(Object.assign({ drill:d }, tr)); }); });
  return out;
}
// the track whose recall items live under this id namespace ("note", "interval")
export function trackByItems(ns: string): DrillTrack | null { return drillTracks().find(tr => tr.items===ns) || null; }
// the track whose sessions are recorded under this drill-id namespace ("timing"), or
// that carries it on from a drill it replaced ("comp" → rhythm)
export function trackBySess(ns: string): DrillTrack | null { return drillTracks().find(tr => tr.sess===ns || (tr.reads||[]).includes(ns)) || null; }
// the namespaces a track's history lives under: its own, then the ones it carries on
export function sessFamily(ns: string): string[] { const tr=drillTracks().find(x=>x.sess===ns); return tr ? [tr.sess!].concat(tr.reads||[]) : [ns]; }
// a track by its own id
export function trackById(id: string): DrillTrack | null { return drillTracks().find(tr => tr.id===id) || null; }
/* Does this track listen? The card's one 🎤, derived from the registry, so a card can't
   claim a mic its drill doesn't have. */
export function trackMic(tr: DrillTrack | null | undefined): boolean { return !!(tr && tr.scored==='mic'); }
/* Session ids are "<namespace>:<variant>" ("timing:8ths"), except the ear tracks,
   which have no variant. One splitter, so every reader agrees. */
export function sessNs(drillId: unknown): string {
  const s=String(drillId||''), i=s.indexOf(':');
  return i<0 ? s : s.slice(0,i);
}

/* A finished drill's way back to what teaches the misses: "Review on the neck" and one
   button per missed thing, each {label, open} where open() goes to that Reference view.
   Nothing missed, no row. */
function drillReviewHTML(items: ReviewItem[]): string {
  if(!items.length) return '';
  return '<div class="drill-review"><span class="ctrl-label">'+t('sum_review')+'</span><div class="group">'+
    items.map((it,i)=>'<button type="button" class="btn dia" data-rv="'+i+'">'+it.label+' →</button>').join('')+'</div></div>';
}
function wireDrillReview(host: HTMLElement, items: ReviewItem[]): void {
  host.querySelectorAll<HTMLElement>('[data-rv]').forEach(b=>{ b.onclick=()=>items[+b.dataset.rv!].open(); });
}

// show the practice home and hide every drill area
export function showDrillHome(): void {
  const home=document.getElementById('practice-home');
  if(home) home.hidden=false;
  setCurTrack(null);
  DRILLS.forEach(d=>{
    if(!d.area) return;
    const a=document.getElementById(d.area); if(a) a.hidden=true;
  });
  applyDrillCtx();
}

/* re-paint the drill in flight, on a language switch or a meter change */
export function refreshDrillsLang(): void {
  DRILLS.forEach(d=>{ if(typeof d.refreshLang==='function' && drillIsActive(d)) d.refreshLang(); });
}
