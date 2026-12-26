/* ===================== Learner model =====================
   What you know: per-item history + an SM-2-lite spaced-repetition queue, plus a
   bounded buffer of recent sessions. It grows by ADDING id namespaces ("note:E",
   "interval:P5"), never by reshaping; a `v` bump + migration in normalizeLearner()
   is the only way the shape changes.

   Saved verbatim under its own key (LS_PROGRESS) and restored through normalizeLearner(), which
   bounds-checks everything — a tampered or garbage blob degrades to a fresh model,
   never throws. */
import { t } from '../core/03-i18n.ts';
import { progressPersist } from '../state/13-backup.ts';
import type { DrillTrack } from './13-drill-registry.ts';
import {
  drillOpen, drillTracks, sessFamily, sessNs, setCurTrack, trackById, trackByItems, trackBySess,
} from './13-drill-registry.ts';


export const LEARNER_V = 2;
const SRS_EASE_MIN = 1.3, SRS_EASE_MAX = 3.0, SRS_EASE_START = 2.5;
export const DAY_MS = 86400000;
/* Retention is PER SESSION ID (newest kept), so a drill practised daily can't evict
   the history of one practised weekly; the global cap is only a safety ceiling. */
export const SESS_MAX = 300;       // global safety ceiling (newest last)
export const SESS_PER_ID = 20;     // per-session-id history depth — what a trend reads
export const PERF_STALE_DAYS = 5;  // a performance track goes "due" when it's this cold
const PERF_TREND_N = 3;     // how many recent runs make up "recently"
const ITEMS_MAX = 5000;     // hard cap so a tampered store can't grow unbounded
const IDS_MAX = 400;        // ditto for the per-id best table
const ID_MAX = 64;          // max stable-id length

/** one recall item's history: SM-2-lite state, plus `top` (best streak) since 3.0.3 */
interface LItem { seen: number; correct: number; streak: number; ease: number; due: number; top?: number }
/** one finished run; `err` is a scored run's mean absolute timing error in ms */
interface LSession { t: number; drill: string; score: number; err?: number }
interface LBest { score: number; t: number; err?: number }
interface Learner { v: number; items: Record<string, LItem>; sessions: LSession[]; best: Record<string, LBest> }
type TrendDir = 'up' | 'down' | 'flat';
interface Trend {
  id: string; n: number; scored: number; unit: string; better: 'low' | 'high';
  last: number | null; lastT: number; best: number | null; bestErr: number | null; lastErr: number | null;
  dir: TrendDir; staleDays: number | null;
}
interface DueEntry { track: string; ns: string; kind: 'recall' | 'perf'; n: number; reason: 'due' | 'new' | 'stale' | 'slipping' }
interface NextUp { track: string; reason: DueEntry['reason'] | 'any'; n: number }
export function newLearner(): Learner { return { v: LEARNER_V, items: {}, sessions: [], best: {} }; }
// loadState() replaces this with the normalized saved model at boot
export let learner = newLearner();
export function assignLearner(v: typeof learner): void { learner=v; }

// fetch-or-create the per-item record for a stable id
function learnerItem(id: string): LItem {
  let it = learner.items[id];
  if(!it) it = learner.items[id] = { seen:0, correct:0, streak:0, ease:SRS_EASE_START, due:0 };
  return it;
}

// SM-2-lite interval: 1d, 6d, then ×ease each rep. Derived from streak + ease rather
// than stored, so the item shape stays {seen,correct,streak,ease,due}.
export function srsInterval(streak: number, ease: number): number {
  if(streak<=1) return DAY_MS;
  if(streak===2) return 6*DAY_MS;
  return Math.round(6*DAY_MS * Math.pow(ease, streak-2));
}

// Record one attempt. A hit grows ease and pushes `due` out by the interval; a miss
// zeroes the streak, lowers ease and re-queues the item within the minute.
// `top` is the longest streak the item ever had (optional: an item saved before 3.0.3
// has none, and reads as its current streak). The review queue still runs on `streak`;
// a drill's level reads `top`, so one miss sends the item back for review without
// taking a level away (itemTop).
export function recordAttempt(id: string, correct: boolean, now?: number): LItem {
  now = (typeof now==='number') ? now : Date.now();
  const it = learnerItem(id);
  it.seen++;
  if(correct){
    it.correct++; it.streak++;
    it.top = Math.max(it.top || 0, it.streak);
    it.ease = Math.min(SRS_EASE_MAX, it.ease + 0.1);
    it.due = now + srsInterval(it.streak, it.ease);
  } else {
    it.streak = 0;
    it.ease = Math.max(SRS_EASE_MIN, it.ease - 0.2);
    it.due = now + 60000;
  }
  return it;
}

/* the longest streak an item ever had: what a drill's level is counted on */
export function itemTop(id: string): number { const it=learner.items[id]; return it ? Math.max(it.streak, it.top || 0) : 0; }

// ids due now (optionally by id prefix), most overdue first
export function dueItems(now?: number, prefix?: string): string[] {
  now = (typeof now==='number') ? now : Date.now();
  return Object.keys(learner.items)
    .filter(id => (!prefix || id.indexOf(prefix)===0) && learner.items[id].due <= now)
    .sort((a,b) => learner.items[a].due - learner.items[b].due);
}

/* Append a finished session (newest last), update the personal best, then prune.
   `extra.err` is a scored run's mean absolute timing error in ms, kept alongside the
   score rather than replacing it, so `score` means the same thing in old history. */
export function recordSession(drill: string, score: number, now?: number, extra?: { err?: number } | null): void {
  now = (typeof now==='number') ? now : Date.now();
  const id = String(drill);
  const s: LSession = { t: now, drill: id, score: lNum(score, 0) };
  if(extra && typeof extra==='object' && typeof extra.err==='number' && isFinite(extra.err))
    s.err = Math.max(0, extra.err);
  learner.sessions.push(s);
  learnerNoteBest(id, s);
  pruneSessions();
  progressPersist();   // 13-backup.ts: there is now something worth keeping
}
/* Keep the newest SESS_PER_ID of each session id, then trim to the global ceiling. */
function pruneSessions(): void {
  const seen: Record<string, number> = {};
  const keep: LSession[] = [];
  for(let i=learner.sessions.length-1; i>=0; i--){        // newest → oldest
    const s = learner.sessions[i], n = (seen[s.drill]||0);
    if(n >= SESS_PER_ID) continue;
    seen[s.drill] = n+1; keep.push(s);
  }
  keep.reverse();                                          // back to oldest → newest
  learner.sessions = keep.length > SESS_MAX ? keep.slice(-SESS_MAX) : keep;
}
/* The personal best is STORED, not derived: it must outlive the history it came
   from. Direction comes from the registry track, defaulting to "higher is better". */
function learnerNoteBest(id: string, s: LSession): void {
  const tr = trackBySess(sessNs(id));
  const low = !!(tr && tr.better==='low');
  const cur = learner.best[id];
  if(!cur){
    if(Object.keys(learner.best).length >= IDS_MAX) return;
    learner.best[id] = { score: s.score, t: s.t };
  } else if(low ? s.score < cur.score : s.score > cur.score){
    cur.score = s.score; cur.t = s.t;
  }
  // the timing error is always "lower is better", whatever the track's own metric is
  const b = learner.best[id];
  if(typeof s.err==='number' && (typeof b.err!=='number' || s.err < b.err)) b.err = s.err;
}
// the stored personal best for one session id, or null
export function learnerBest(id: string): LBest | null { return learner.best[String(id)] || null; }

/* ---- the trend ----
   Turns a session id (or a whole namespace) into: latest, best, timing error and
   `dir` — the mean of the last PERF_TREND_N runs against the runs before them,
   oriented by the track's `better`. Within TREND_EPS it reads 'flat': a 1% wobble is
   not improvement.

   A track's namespace includes the ones it carries on (`reads`: rhythm reads strum and
   comp). A track with `metric:'err'` (timing) is read on its timing error, lower is
   better, from the runs that have one; its other runs still count for when it was last
   played (`n`, staleness), so a coach run keeps it from falling due. */
const TREND_EPS = 0.03;
export function learnerTrend(idOrNs: string, now?: number): Trend {
  now = (typeof now==='number') ? now : Date.now();
  const key = String(idOrNs);
  // exact session id first; fall back to every session in that namespace (and its family)
  let runs = learner.sessions.filter(s => s.drill===key);
  const exact = runs.length>0;
  if(!exact){ const fam=sessFamily(key); runs = learner.sessions.filter(s => fam.includes(sessNs(s.drill))); }
  const tr = trackBySess(exact ? sessNs(key) : key);
  const byErr = !!(tr && tr.metric==='err');
  const low = byErr || !!(tr && tr.better==='low');
  const val = byErr ? ((s: LSession)=>s.err!) : ((s: LSession)=>s.score);
  const scored = byErr ? runs.filter(s=>typeof s.err==='number') : runs;
  const out: Trend = { id:key, n:runs.length, scored:scored.length, unit:byErr ? 'ms' : (tr&&tr.unit)||'', better:low?'low':'high',
                last:null, lastT:0, best:null, bestErr:null, lastErr:null,
                dir:'flat', staleDays:null };
  if(!runs.length) return out;
  const last = runs[runs.length-1];
  out.lastT = last.t;
  out.lastErr = (typeof last.err==='number') ? last.err : null;
  out.staleDays = Math.max(0, (now - last.t) / DAY_MS);
  // the stored best when there is one (it outlives the buffer), else the buffer's own
  const stored = exact ? learnerBest(key) : null;
  const errs = runs.filter(s=>typeof s.err==='number').map(s=>s.err!);
  if(stored && typeof stored.err==='number') errs.push(stored.err);
  if(errs.length) out.bestErr = Math.min.apply(null, errs);
  if(!scored.length) return out;
  out.last = val(scored[scored.length-1]);
  out.best = byErr ? out.bestErr : stored ? stored.score
    : scored.reduce<number | null>((b,s)=> b===null ? s.score : (low ? Math.min(b,s.score) : Math.max(b,s.score)), null);
  // direction: recent mean vs the mean of what came before it
  if(scored.length >= 2){
    const cut = Math.max(1, scored.length - PERF_TREND_N);
    const mean = (a: LSession[]) => a.reduce((x,s)=>x+val(s), 0) / a.length;
    const recent = mean(scored.slice(cut)), earlier = mean(scored.slice(0, cut));
    const delta = (recent - earlier) * (low ? -1 : 1);
    const scale = Math.abs(earlier) || 1;
    out.dir = Math.abs(delta)/scale < TREND_EPS ? 'flat' : (delta > 0 ? 'up' : 'down');
  }
  return out;
}

// aggregates for the progress card's footer
export function learnerStats(){
  const ids = Object.keys(learner.items);
  let seen=0, correct=0, bestStreak=0;
  ids.forEach(id => { const it=learner.items[id]; seen+=it.seen; correct+=it.correct; if(it.streak>bestStreak) bestStreak=it.streak; });
  return { items: ids.length, seen, correct, accuracy: seen ? correct/seen : 0, bestStreak, sessions: learner.sessions.length };
}

/* What to practise next. Recall namespaces come from the registry and count their
   overdue items; a performance track has no SRS date, so it falls due on its own
   terms:
     • STALENESS — PERF_STALE_DAYS since you last ran it, or you never have.
     • SLIPPAGE  — the recent runs trend down against the ones before them.
   `due` is the ordered queue (recall first — an overdue item is a fact, a cold drill a
   suggestion). Tracks no longer registered are skipped, so a cut drill's history stays
   stored but is never offered. */
function reviewNamespaces(): string[] {
  return drillTracks()
    .filter(tr => tr.kind==='recall' && tr.items).map(tr => tr.items!);
}
export function learnerReview(now?: number): { total: number; by: Record<string, number>; top: string | null; due: DueEntry[] } {
  now=(typeof now==='number')?now:Date.now();
  const nss=reviewNamespaces();
  const by: Record<string, number>={}; nss.forEach(ns=>by[ns]=0); let total=0;
  Object.keys(learner.items).forEach(id=>{
    if(learner.items[id].due>now!) return;
    const ns=id.slice(0, id.indexOf(':'));
    if(by[ns]===undefined) return;
    by[ns]++; total++;
  });
  let top: string | null=null, max=0; nss.forEach(ns=>{ if(by[ns]>max){ max=by[ns]; top=ns; } });
  // the ordered queue: overdue recall namespaces, then cold or slipping performance tracks
  const due: DueEntry[]=[];
  nss.slice().sort((a,b)=>by[b]-by[a]).forEach(ns=>{
    if(by[ns]>0){ const tr=trackByItems(ns); due.push({ track:tr?tr.id:ns, ns, kind:'recall', n:by[ns], reason:'due' }); }
  });
  drillTracks().forEach(tr=>{
    if(tr.kind!=='perf' || !tr.sess) return;
    const tn=learnerTrend(tr.sess, now);
    if(!tn.n){ due.push({ track:tr.id, ns:tr.sess, kind:'perf', n:0, reason:'new' }); return; }
    if(tn.staleDays! >= PERF_STALE_DAYS) due.push({ track:tr.id, ns:tr.sess, kind:'perf', n:0, reason:'stale' });
    else if(tn.dir==='down') due.push({ track:tr.id, ns:tr.sess, kind:'perf', n:0, reason:'slipping' });
  });
  return { total, by, top, due };
}
/* What to practise next: the head of the review queue (overdue recall first, then an
   untried, cold or slipping performance track); with nothing due, the first drill. */
export function nextUp(now?: number): NextUp | null {
  /* a fresh profile starts where the app's foundation is: the track that says it comes
     first (the fretboard), not whichever untried drill registered first */
  if(!learner.sessions.length && !Object.keys(learner.items).length){
    const first=drillTracks().find(tr=>tr.first);
    if(first) return { track:first.id, reason:'new', n:0 };
  }
  const d=(learnerReview(now).due||[]).find(x=>trackById(x.track));
  if(d) return { track:d.track, reason:d.reason, n:d.n };
  const tr=drillTracks()[0];
  return tr ? { track:tr.id, reason:'any', n:0 } : null;
}
/* Open a track by id, via the registry's own `start`. */
export function startTrack(id: string): boolean {
  const tr = trackById(id);
  if(!tr) return false;
  /* The ONE door into a drill (cards, Next up, progress rows, seams), so the header can
     name what was opened. */
  setCurTrack(tr.id);
  drillOpen(tr.drill, tr.arg);
  return true;
}
/* ---- the progress readout ----
   A row per track you have run — latest, direction, best, and the timing error for mic
   tiers — then the aggregates as a footer. What to do next is the Next-up card's. */

// a track's latest score, in its own unit
export function trendScore(tn: { last: number | null; unit?: string }): string {
  if(tn.last===null) return '';
  const v=Math.round(tn.last);
  if(tn.unit==='pct') return v+'%';
  if(tn.unit==='bars') return v+' '+t('unit_bars');
  if(tn.unit==='ms') return '±'+v+' '+t('on_ms');
  return String(v);
}
// ▲ / ▼ / → , already oriented by the track's `better`
export function trendArrow(dir: TrendDir): string { return dir==='up' ? '▲' : dir==='down' ? '▼' : '→'; }

export function renderProgressInto(hostId: string): void {
  const host=document.getElementById(hostId); if(!host) return;
  const s=learnerStats();
  // nothing to show yet: the whole card stands down rather than say "no practice yet"
  const card=host.closest<HTMLElement>('.practice-progress-card');
  const empty=!s.seen && !s.sessions;
  if(card) card.hidden=empty;
  if(empty){ host.innerHTML=''; return; }
  const esc=(x: unknown)=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  let html='';

  /* a row per track you have run, most recent first; untouched tracks are left to the
     cards below */
  const rows=drillTracks()
    .filter(tr=>tr.sess)
    .map(tr=>({ tr, tn:learnerTrend(tr.sess!) }))
    .filter(x=>x.tn.n>0)
    .sort((a,b)=>b.tn.lastT-a.tn.lastT);
  if(rows.length){
    html+='<div class="pp-sec">'+t('prog_yours')+'</div>';
    html+=rows.map(({tr,tn})=>{
      const sub=[];
      if(tn.best!==null) sub.push(t('prog_best')+' '+trendScore({ last:tn.best, unit:tn.unit }));
      // a mic tier's best timing error, unless that is the headline already
      if(tn.bestErr!==null && tn.unit!=='ms') sub.push(t('prog_timing')+' ±'+Math.round(tn.bestErr)+' '+t('on_ms'));
      sub.push(tn.n+' '+t('prog_runs'));
      /* a real <button> with data-track, so the row opens its drill (the delegated
         #practice-home listener handles it) */
      return '<button type="button" class="pp-row" data-track="'+esc(tr.id)+'">'+
        '<span class="pp-row-name">'+esc(t(tr.label!))+'</span>'+
        '<span class="pp-row-val">'+(tn.last===null ? esc(t('prog_unscored')) : esc(trendScore(tn))+
          ' <span class="pp-dir '+tn.dir+'">'+trendArrow(tn.dir)+'</span>')+'</span>'+
        '<span class="pp-row-sub">'+esc(sub.join(' · '))+'</span>'+
      '</button>';
    }).join('');
  }

  const stat=(val: string | number,lab: string)=>'<div class="pp-stat"><div class="pp-val">'+val+'</div><div class="pp-lab">'+lab+'</div></div>';
  const act=learnerActivity();
  html+='<div class="pp-stats">'+
    // with no answer judged yet (only bars-counted runs) there is no accuracy to show
    stat(s.seen ? Math.round(s.accuracy*100)+'%' : '—', t('prog_accuracy'))+
    stat(s.bestStreak, t('prog_streak'))+
    stat(act.days, t('prog_active'))+
    stat(s.sessions, t('prog_sessions'))+
  '</div>';
  host.innerHTML=html;
}

// distinct calendar days practised in the last `win` days (default 7)
export function learnerActivity(now?: number, win?: number): { days: number; window: number } {
  now=(typeof now==='number')?now:Date.now(); win=win||7;
  const cutoff=now-win*DAY_MS, days: Record<number, 1>={};
  learner.sessions.forEach(s=>{ if(s.t>=cutoff && sessCounts(s)) days[Math.floor(s.t/DAY_MS)]=1; });
  return { days: Object.keys(days).length, window: win };
}

/* ---- Today (v3): a daily goal, a run of days, and a short plan ----
   All derived from the sessions already stored, so nothing new is saved. Days are the
   player's LOCAL calendar days, so midnight is theirs and not UTC's. */
const DAILY_GOAL = 3;          // drills a day
/* A run counted in bars goes toward the day's goal and the run of days only from this
   many bars (~16 s at 120 BPM): opening a drill, pressing ▶ and leaving after a few bars
   is not a practised drill. It is still kept in the history, as what it was. */
export const GOAL_MIN_BARS = 8;
export function localDay(t: number): number { const d=new Date(t); return d.getFullYear()*10000 + (d.getMonth()+1)*100 + d.getDate(); }
export function sessCounts(s: LSession): boolean {
  const tr=trackBySess(sessNs(s.drill));
  if(tr && tr.kind==='perf' && tr.unit==='bars') return s.score >= GOAL_MIN_BARS;
  return true;
}
export function trackRunOn(tr: DrillTrack | null | undefined, day: number): boolean {
  if(!tr || !tr.sess) return false;
  const fam=sessFamily(tr.sess);
  return learner.sessions.some(s => localDay(s.t)===day && fam.includes(sessNs(s.drill)) && sessCounts(s));
}
// drills finished today, and the run of consecutive days with practice (today, or up to
// yesterday while today is still open)
export function learnerToday(now?: number): { done: number; goal: number; streak: number } {
  now=(typeof now==='number')?now:Date.now();
  const counted=learner.sessions.filter(sessCounts);
  const today=localDay(now), days=new Set(counted.map(s=>localDay(s.t)));
  const done=counted.filter(s=>localDay(s.t)===today).length;
  let streak=0;
  for(let i=days.has(today)?0:1; i<400; i++){
    if(days.has(localDay(now! - i*DAY_MS))) streak++; else break;
  }
  return { done, goal:DAILY_GOAL, streak };
}

// ---- bounds-checked restore ----
function lInt(v: unknown, def?: number): number { return (Number.isFinite(v) && Math.floor(v as number)===v) ? v as number : (def||0); }
function lNum(v: unknown, def?: number): number { return (typeof v==='number' && isFinite(v)) ? v : (def||0); }
function lClampNum(v: unknown, lo: number, hi: number, def: number): number { return (typeof v==='number' && isFinite(v)) ? Math.min(hi, Math.max(lo, v)) : def; }
export function normalizeLearner(raw: any): Learner {
  const out = newLearner();
  if(!raw || typeof raw!=='object') return out;
  /* Version gate: v1 → v2 is purely additive (see below); anything older or newer than
     we know degrades to a fresh model rather than guessing. */
  if(raw.v !== LEARNER_V && raw.v !== 1) return out;
  if(raw.items && typeof raw.items==='object'){
    let n=0;
    for(const id of Object.keys(raw.items)){
      if(typeof id!=='string' || !id.length || id.length>ID_MAX) continue;
      if(++n > ITEMS_MAX) break;
      const it = raw.items[id];
      if(!it || typeof it!=='object') continue;
      const seen = Math.max(0, lInt(it.seen, 0));
      out.items[id] = {
        seen,
        correct: Math.min(seen, Math.max(0, lInt(it.correct, 0))),   // can't be correct more than seen
        streak:  Math.max(0, lInt(it.streak, 0)),
        ease:    lClampNum(it.ease, SRS_EASE_MIN, SRS_EASE_MAX, SRS_EASE_START),
        due:     Math.max(0, lInt(it.due, 0))
      };
      // optional since 3.0.3 (the best streak a level is counted on); absent on older items
      if(it.top!==undefined){ const top=Math.max(0, lInt(it.top, 0)); if(top) out.items[id].top=top; }
    }
  }
  if(Array.isArray(raw.sessions)){
    out.sessions = raw.sessions
      .filter((s: any) => s && typeof s==='object' && Number.isFinite(s.t))
      .slice(-SESS_MAX)
      .map((s: any) => {
        const o: LSession = { t: s.t, drill: typeof s.drill==='string' ? s.drill.slice(0,32) : '', score: lNum(s.score, 0) };
        // optional since v2; a v1 entry simply doesn't have one
        if(typeof s.err==='number' && isFinite(s.err)) o.err = Math.max(0, s.err);
        return o;
      });
  }
  if(raw.best && typeof raw.best==='object'){
    let n=0;
    for(const id of Object.keys(raw.best)){
      if(typeof id!=='string' || !id.length || id.length>ID_MAX) continue;
      if(++n > IDS_MAX) break;
      const b=raw.best[id];
      if(!b || typeof b!=='object' || !Number.isFinite(b.score)) continue;
      const o: LBest = { score: b.score, t: Math.max(0, lInt(b.t, 0)) };
      if(typeof b.err==='number' && isFinite(b.err)) o.err = Math.max(0, b.err);
      out.best[id] = o;
    }
  }
  /* v1 → v2: a v1 store has no `best` table, so rebuild it from the sessions that
     survived. learnerNoteBest only replaces a strictly better number, so replaying is
     safe on a v2 store too. Retention is applied on read for the same reason. Both
     write through the module-level `learner`, so swap it for the duration. */
  const keep = learner;
  learner = out;
  try{
    out.sessions.forEach(s => learnerNoteBest(s.drill, s));
    pruneSessions();
  } finally { learner = keep; }
  return out;
}
