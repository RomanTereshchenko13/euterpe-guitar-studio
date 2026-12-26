/* ===================== Levels =====================
   Eight levels lead from one chord to ii–V–I in every key. A level is one musical goal:
   a key, a tempo, the harmony of its jam, and the steps that goal needs from the drills
   (each step a stage of a drill, a set of degrees, or a round passed in a setup). Today
   follows the current level: a warm-up, something due for review, two of the level's
   open steps from different groups, and the jam.

   The jam is Improvise over the changes on the stage whose harmony the level is about.
   It counts toward the level only once every step of the level is passed (until then it
   is practice with the hints on): a mic run of 8+ judged changes that landed
   LV_JAM_PCT of them and kept any rests quiet, two in a row, opens the next level. A
   failed jam takes nothing away: passed steps stay passed and the level never drops.

   Levels are never locked, like stages: any can be picked. The current level is kept in
   the stage store under 'levels' ({ at, ok, top }, 13-stages.ts), so nothing new is
   saved. A step is passed when its drill says so:
     { stage:k }    the drill's stage k carries ✓ (stageRec(id).top > k)
     { sets:k }     Degrees on the neck / by ear: the first k sets of degrees mastered
     { best:sess }  a round recorded as `sess` scored ST_PASS_PCT or better
   Slot 14, after the drills: it reads their tables at run time only. */
import { t } from '../core/03-i18n.ts';
import { mod, noteTxt, tempo } from '../core/04-constants.ts';
import { keyRoot } from '../theory/08-chords.ts';
import { SCALES, sKeyName, scIdx } from '../theory/10-scales.ts';
import { saveState, setTempo } from '../state/12-toolbar-state.ts';
import { sessFamily, sessNs, trackById } from './13-drill-registry.ts';
import { DAY_MS, itemTop, learner, learnerReview, localDay, startTrack, trackRunOn } from './13-learner.ts';
import { ST_PASS_PCT, stageAt, stagePick, stageProg, stageRec, stageRun } from './13-stages.ts';
import { DG_LEVELS, assignDgSet, dgItemId, dgTxt } from './14-drill-degrees.ts';
import { EAR_MASTERED, earLevels } from './14-drill-ear.ts';
import { ECHO_SIZES, assignEchoMotion, assignEchoSize } from './14-drill-echo.ts';
import { assignFfMode, assignFfNotes, assignFfStrings } from './14-drill-fretfind.ts';
import { RN_STAGES, rnStageName } from './14-drill-fretrun.ts';
import {
  IV_STAGES, IV_STAGE_MIN, iv, ivApplyStage, ivMatchesStage, ivRest, ivStageName, ivStageNow,
  renderImprov,
} from './14-drill-improv.ts';
import { LM_STAGES, lmStageName } from './14-drill-limits.ts';
import { SP_STAGES, spApplyStage, spDrill, spStageName } from './14-drill-rhythm-2-guitar.ts';
import { SCH_STAGES } from './14-drill-songchords.ts';
import { SD_STAGES, renderTiming, sd, sdApplyStage, sdStageName } from './14-drill-timing.ts';
import { TS_STAGES, tsStageName } from './14-drill-triads.ts';
import { setKey } from '../ui/15-1-context.ts';


export const LV_JAM_PCT = 75;          // a jam lands this share of the changes
/** one step of a level (see the comment above): which drill, and what passes it */
interface LvStep {
  cat: 'fret' | 'ear' | 'rhythm' | 'improv'; track: string;
  stage?: number; sets?: number; best?: string; sid?: string;
  set?: { mode?: string; strings?: boolean[]; notes?: string; size?: number; motion?: string };
}
interface Level { id: string; pc?: number; lbl?: string; cycle?: boolean; sc: number; bpm: number; jam: number; steps: LvStep[] }
/** a row of Today's plan */
export interface LvRow {
  kind: 'warm' | 'review' | 'new' | 'jam'; track: string; step: number | null; done: boolean;
  n?: number; reason?: string; ready?: boolean;
}
const LV_KEYS_CYCLE: [pc: number, lbl: string][] = [[0,'C'],[5,'F'],[10,'Bb'],[3,'Eb'],[8,'Ab'],[1,'Db'],[6,'Gb'],[11,'B'],[4,'E'],[9,'A'],[2,'D'],[7,'G']];
/* sc: a SCALES index (0 major, 4 Mixolydian, 5 natural minor, 7 minor pentatonic) */
export const LEVELS: Level[] = [
  { id:'vamp',  pc:9, lbl:'A', sc:7, bpm:70, jam:0, steps:[
      { cat:'fret',   track:'fretfind', best:'fretfind:string', set:{ mode:'string', strings:[false,false,false,false,true,true], notes:'nat' } },
      { cat:'fret',   track:'degfind',  sets:1 },
      { cat:'ear',    track:'scaledeg', sets:1 },
      { cat:'rhythm', track:'timing',   stage:0 },
      { cat:'fret',   track:'fretrun',  stage:0 },
      { cat:'improv', track:'limits',   stage:0 } ] },
  { id:'two',   pc:9, lbl:'A', sc:7, bpm:80, jam:1, steps:[
      { cat:'fret',   track:'fretfind', best:'fretfind:across', set:{ mode:'across', notes:'nat' } },
      { cat:'fret',   track:'degfind',  sets:2 },
      { cat:'ear',    track:'scaledeg', sets:2 },
      { cat:'ear',    track:'songchords', stage:0, sid:'songchords-min' },
      { cat:'rhythm', track:'timing',   stage:1 },
      { cat:'rhythm', track:'rhythm-guitar', stage:0 },
      { cat:'improv', track:'limits',   stage:1 } ] },
  { id:'blues', pc:9, lbl:'A', sc:4, bpm:80, jam:2, steps:[
      { cat:'fret',   track:'degfind',  sets:3 },
      { cat:'fret',   track:'triads',   stage:0 },
      { cat:'ear',    track:'echo',     best:'echo:3:step', set:{ size:0, motion:'step' } },
      { cat:'rhythm', track:'timing',   stage:2 },
      { cat:'rhythm', track:'rhythm-guitar', stage:1 },
      { cat:'fret',   track:'fretrun',  stage:1 },
      { cat:'improv', track:'limits',   stage:2 } ] },
  { id:'pop',   pc:7, lbl:'G', sc:0, bpm:90, jam:3, steps:[
      { cat:'fret',   track:'triads',   stage:2 },
      { cat:'ear',    track:'songchords', stage:1, sid:'songchords-maj' },
      { cat:'ear',    track:'scaledeg', sets:3 },
      { cat:'ear',    track:'echo',     best:'echo:4:step', set:{ size:1, motion:'step' } },
      { cat:'rhythm', track:'timing',   stage:3 },
      { cat:'rhythm', track:'rhythm-guitar', stage:2 },
      { cat:'fret',   track:'fretrun',  stage:2 },
      { cat:'improv', track:'limits',   stage:3 } ] },
  { id:'minor', pc:9, lbl:'A', sc:5, bpm:90, jam:3, steps:[
      { cat:'fret',   track:'degfind',  sets:4 },
      { cat:'fret',   track:'triads',   stage:3 },
      { cat:'ear',    track:'echo',     best:'echo:5:skip', set:{ size:2, motion:'skip' } },
      { cat:'ear',    track:'songchords', stage:1, sid:'songchords-min' },
      { cat:'rhythm', track:'timing',   stage:4 },
      { cat:'rhythm', track:'rhythm-guitar', stage:3 },
      { cat:'fret',   track:'fretrun',  stage:3 } ] },
  { id:'iiVI',  pc:0, lbl:'C', sc:0, bpm:90, jam:4, steps:[
      { cat:'fret',   track:'degfind',  sets:5 },
      { cat:'fret',   track:'triads',   stage:4 },
      { cat:'ear',    track:'songchords', stage:2, sid:'songchords-maj' },
      { cat:'ear',    track:'scaledeg', sets:4 },
      { cat:'rhythm', track:'timing',   stage:5 },
      { cat:'rhythm', track:'rhythm-guitar', stage:4 },
      { cat:'fret',   track:'fretrun',  stage:4 } ] },
  { id:'iiVImin', pc:9, lbl:'A', sc:5, bpm:90, jam:4, steps:[
      { cat:'fret',   track:'fretfind', best:'fretfind:across', set:{ mode:'across', notes:'all' } },
      { cat:'ear',    track:'songchords', stage:3, sid:'songchords-min' },
      { cat:'ear',    track:'songchords', stage:4, sid:'songchords-min' },
      { cat:'ear',    track:'echo',     best:'echo:5:skip', set:{ size:2, motion:'skip' } },
      { cat:'fret',   track:'fretrun',  stage:2 } ] },
  { id:'keys',  cycle:true, sc:0, bpm:90, jam:4, steps:[
      { cat:'ear',    track:'songchords', stage:4, sid:'songchords-maj' },
      { cat:'fret',   track:'fretfind', best:'fretfind:across', set:{ mode:'across', notes:'all' } },
      { cat:'fret',   track:'degfind',  sets:5 },
      { cat:'fret',   track:'fretrun',  stage:2 } ] },
];

/* the level you are on (0-based), and how many are passed */
export function lvNow(): number { return stageAt('levels', LEVELS.length); }
export function lvPassed(): number { return stageRec('levels').top; }
export function lvName(i: number): string { return t('lv_'+LEVELS[i].id); }
export function lvGoal(i: number): string { return t('lv_'+LEVELS[i].id+'_goal'); }
/* The level's key. The last one moves round the circle of fourths a key a day, so the
   same ii–V–I is played everywhere in turn. */
export function lvKey(i: number, now?: number): { pc: number; lbl: string; sc: number } {
  const L=LEVELS[i];
  if(!L.cycle) return { pc:L.pc!, lbl:L.lbl!, sc:L.sc };
  now=(typeof now==='number') ? now : Date.now();
  const k=LV_KEYS_CYCLE[mod(Math.floor(now/DAY_MS), 12)];
  return { pc:k[0], lbl:k[1], sc:L.sc };
}
export function lvKeyTxt(i: number): string { const k=lvKey(i); return noteTxt(k.lbl)+' '+sKeyName(SCALES[k.sc]); }

/* ---- a step ---- */
function lvStageId(s: LvStep): string { return s.sid || s.track; }
/* how many sets of degrees are mastered, in order (a set counts once all its degrees are) */
export function lvSetsDone(track: string): number {
  const sets = track==='degfind' ? DG_LEVELS.map(l=>l.map(dgItemId)) : earLevels();
  let k=0; while(k<sets.length && sets[k].every(id=>itemTop(id)>=EAR_MASTERED)) k++;
  return k;
}
function lvBest(sess: string): number { const b=learner.best[sess]; return b ? b.score : 0; }
export function lvStepDone(s: LvStep): boolean {
  if(s.stage!=null) return stageRec(lvStageId(s)).top > s.stage;
  if(s.sets!=null) return lvSetsDone(s.track) >= s.sets;
  if(s.best) return lvBest(s.best) >= ST_PASS_PCT;
  return false;
}
export function lvStepsDone(i: number): number { return LEVELS[i].steps.filter(lvStepDone).length; }
export function lvAllDone(i: number): boolean { return LEVELS[i].steps.every(lvStepDone); }
/* what a step asks, in a few words: the drill's own name for the stage or set */
export function lvStepTxt(s: LvStep): string {
  const tr=trackById(s.track); if(!tr) return '';
  let what='';
  if(s.stage!=null){
    const name=({ timing:()=>sdStageName(SD_STAGES[s.stage!]), 'rhythm-guitar':()=>spStageName(SP_STAGES[s.stage!]),
      triads:()=>tsStageName(TS_STAGES[s.stage!]), fretrun:()=>rnStageName(RN_STAGES[s.stage!]),
      limits:()=>lmStageName(LM_STAGES[s.stage!]), improv:()=>ivStageName(IV_STAGES[s.stage!]),
      songchords:()=>{ const m=s.sid!.slice(-3); return t('sch_st_'+m+'_'+(SCH_STAGES as Record<string, { id: string }[]>)[m][s.stage!].id); } } as Record<string, () => string>)[s.track];
    what=t('st_n').replace('{n}', s.stage+1).replace('{m}', lvStageCount(s))+' · '+name();
  } else if(s.sets!=null){
    what = s.track==='degfind' ? t('lv_sets_deg').replace('{d}', ([] as string[]).concat(...DG_LEVELS.slice(0, s.sets)).map(dgTxt).join(' '))
                               : t('lv_sets_ear').replace('{n}', s.sets).replace('{m}', earLevels().length);
  } else if(s.track==='fretfind') what=t('ff_mode_'+s.set!.mode)+(s.set!.notes==='all' ? ' · '+t('lv_all12') : '');
  else if(s.track==='echo') what=t('lv_echo_n').replace('{n}', ECHO_SIZES[s.set!.size!])+' · '+t('ec_motion_'+s.set!.motion);
  return t(tr.label!)+' · '+what;
}
function lvStageCount(s: LvStep): number {
  if(s.track==='songchords') return (SCH_STAGES as Record<string, unknown[]>)[s.sid!.slice(-3)].length;
  return ({ timing:SD_STAGES, 'rhythm-guitar':SP_STAGES, triads:TS_STAGES, fretrun:RN_STAGES, limits:LM_STAGES, improv:IV_STAGES } as Record<string, unknown[]>)[s.track].length;
}

/* ---- opening a step or the jam, set up as the level asks ---- */
export let lvJamFor: number | null = null;            // the level whose jam is open (null: improvise freely)
export function assignLvJamFor(v: typeof lvJamFor): void { lvJamFor=v; }
function lvApplyKey(i: number): void {
  const k=lvKey(i);
  if(keyRoot!==k.pc || scIdx!==k.sc) setKey(k.pc, k.lbl, k.sc);
  if(tempo!==LEVELS[i].bpm) setTempo(LEVELS[i].bpm);
}
function lvPickStage(id: string, n: number, k: number): void { if(stageAt(id, n)!==k || !stageProg[id]) stagePick(id, k); }
function lvOpenStep(i: number, s: LvStep): void {
  lvJamFor=null;
  lvApplyKey(i);
  if(s.stage!=null) lvPickStage(lvStageId(s), lvStageCount(s), s.stage);
  if(s.track==='fretfind'){ assignFfMode(s.set!.mode!); assignFfNotes(s.set!.notes!); if(s.set!.strings) assignFfStrings(s.set!.strings.slice()); }
  if(s.track==='echo'){ assignEchoSize(s.set!.size!); assignEchoMotion(s.set!.motion!); }
  if(s.track==='degfind') assignDgSet('grow');
  saveState();
  startTrack(s.track);
  if(s.track==='timing' && sd){ sdApplyStage(); renderTiming(); }
  if(s.track==='rhythm-guitar' && spDrill) spApplyStage();
}
function lvOpenJam(i: number): void {
  lvApplyKey(i);
  const k=LEVELS[i].jam;
  lvPickStage('improv', IV_STAGES.length, k);
  ivApplyStage(k);
  saveState();
  startTrack('improv');
  lvJamFor=i;
  if(iv) renderImprov();
}
/* An improvisation run just ended (14-drill-improv.ts): if it was this level's jam, set
   up as its stage, it counts toward the level once the steps are passed. Returns 'up'
   when the next level opened, 'top' when the last was passed, 'counted' for a passing
   jam that is not yet the second in a row, 'miss' for one that did not pass, 'wait'
   when the steps are not all passed yet, or null when it was no jam of the level. */
export function lvAfterJam(run: { short?: boolean; changes: number; pct: number; restNoise: number } | null | undefined): 'up' | 'top' | 'counted' | 'miss' | 'wait' | null {
  const i=lvJamFor;
  if(i==null || !run || run.short || i!==lvNow()) return null;
  if(ivStageNow()!==LEVELS[i].jam || !ivMatchesStage() || run.changes<IV_STAGE_MIN) return null;
  if(!lvAllDone(i)) return 'wait';
  const pass = run.pct>=LV_JAM_PCT && !(ivRest && run.restNoise>0);
  const moved=stageRun('levels', pass, LEVELS.length);
  saveState();
  if(moved==='up') lvJamFor=null;
  return moved || (pass ? 'counted' : 'miss');
}

/* ---- Today's plan for the level ----
   Rows: [warm-up] [review] [new] [new] [jam]; at most one per drill, the jam always last.
   The new steps are the level's open ones, the group played longest ago first, the two
   from different groups. With every step passed the jam is the whole plan's point: the
   new rows give way to a second go at it. */
function lvLastPlayed(track: string): number {
  const tr=trackById(track); if(!tr || !tr.sess) return 0;
  const fam=sessFamily(tr.sess); let t0=0;
  learner.sessions.forEach(s=>{ if(fam.includes(sessNs(s.drill)) && s.t>t0) t0=s.t; });
  return t0;
}
export function lvPlan(now?: number): LvRow[] {
  now=(typeof now==='number')?now:Date.now();
  const i=lvNow(), L=LEVELS[i], today=localDay(now), out: LvRow[]=[], used=new Set<string>();
  const row=(kind: LvRow['kind'], track: string, step: number | null)=>{ const tr=trackById(track); if(!tr || used.has(track)) return;
    used.add(track); out.push({ kind, track, step, done:trackRunOn(tr, today) }); };
  const open=L.steps.map((s,k)=>({ s, k })).filter(x=>!lvStepDone(x.s));
  // warm-up: the level's rhythm step still open, else its first rhythm step
  const warm=open.find(x=>x.s.cat==='rhythm') || L.steps.map((s,k)=>({ s, k })).find(x=>x.s.cat==='rhythm');
  if(warm) row('warm', warm.s.track, warm.k);
  // review: the head of the review queue, if something is due
  const due=(learnerReview(now).due||[]).find(d=>d.reason!=='new' && trackById(d.track) && !used.has(d.track));
  if(due){ row('review', due.track, null); Object.assign(out[out.length-1], { n:due.n, reason:due.reason }); }
  // new: two open steps from different groups, the group played longest ago first
  const byAge=open.filter(x=>!used.has(x.s.track)).sort((a,b)=>lvLastPlayed(a.s.track)-lvLastPlayed(b.s.track));
  const first=byAge[0];
  if(first){ row('new', first.s.track, first.k);
    const second=byAge.find(x=>x.s.cat!==first.s.cat && !used.has(x.s.track)) || byAge.find(x=>!used.has(x.s.track));
    if(second) row('new', second.s.track, second.k); }
  out.push({ kind:'jam', track:'improv', step:null, done:lvJamDoneToday(today), ready:lvAllDone(i) });
  return out;
}
function lvJamDoneToday(day: number): boolean {
  return learner.sessions.some(s=>localDay(s.t)===day && /^improv:stage-/.test(s.drill));
}
export function lvRowWhy(r: LvRow): string {
  if(r.done) return t('td_done_row');
  if(r.kind==='jam') return r.ready ? t('lv_jam_counts').replace('{p}', LV_JAM_PCT) : t('lv_jam_wait');
  if(r.kind==='review') return t('lv_review')+' · '+(r.reason==='due' ? t('next_due').replace('{n}', r.n!) : t('next_'+r.reason));
  const s=LEVELS[lvNow()].steps[r.step!];
  return (r.kind==='warm' ? t('lv_warm')+' · ' : '')+lvStepTxt(s).split(' · ').slice(1).join(' · ');
}
/* a plan row or a step pressed on Today: opened set up as the level asks */
export function lvOpenRow(code: string): void {
  const i=lvNow(), L=LEVELS[i];
  if(code==='jam'){ lvOpenJam(i); return; }
  const m=/^step:(\d+)$/.exec(code);
  if(m && L.steps[+m[1]]){ lvOpenStep(i, L.steps[+m[1]]); return; }
  lvJamFor=null;
}
export function lvPick(i: number): void { stagePick('levels', Math.max(0, Math.min(LEVELS.length-1, i))); lvJamFor=null; }
