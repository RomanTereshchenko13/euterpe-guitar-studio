/* ===================== Drill stages =====================
   A drill with stages walks you from the easy version of a skill to the hard one: each
   stage is a preset of the drill's own setup (a subdivision, a chord set, a string set,
   how often the chord changes). A stage is passed by two qualifying runs in a row at it,
   and passing it moves the drill on to the next one.

   What qualifies is the drill's to say, and it has to measure the skill: a recall drill
   counts a round of ST_PASS_PCT or better; a drill scored by ear (timing, rhythm, the
   fretboard run) counts only a mic run the scoring tier trusts (calibrated, not
   self-heard) that hit ST_PASS_PCT of the slots and stayed close to the grid. Without the
   mic such a drill cannot see you play, so it never advances itself — and stages are
   never locked: any stage can be picked, and picking one starts its count afresh.

   Saved under `stageProg` as { <track id>: { at, ok, top } }: the stage you are on, the
   qualifying runs in a row at it, and how many stages are passed (0 … the stage count).
   Slot 13, before the slot-14 drills that read ST_* at load. */
import { t } from '../core/03-i18n.ts';
import { segButtons } from '../board/07-render-shared.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import type { OnsetScore } from './13-scored.ts';
import { scoredErr } from './13-scored.ts';


export const ST_PASS_PCT = 85;     // a round (or a scored run's hit rate) at or above this qualifies
export const ST_PASS_RUNS = 2;     // in a row
const ST_MAX_MS = 45;       // a scored run must also stay this close to the grid (onsetVerdict's "close")
const ST_MIN_BARS = 4;      // and last at least this many bars

/** Per drill: the stage it is on, qualifying runs in a row there, stages passed. */
export interface StageRec { at: number; ok: number; top: number }

export let stageProg: Record<string, StageRec> = {};
export function assignStageProg(v: typeof stageProg): void { stageProg=v; }

export function stageRec(id: string): StageRec { const r=stageProg[id]; return r ? { at:r.at, ok:r.ok, top:r.top } : { at:0, ok:0, top:0 }; }
/* the stage a drill with n stages is on, clamped (a save from a build with more stages) */
export function stageAt(id: string, n: number): number { return Math.max(0, Math.min(stageRec(id).at, n-1)); }
export function stagePick(id: string, i: number): void { const r=stageRec(id); r.at=i; r.ok=0; stageProg[id]=r; saveState(); }
/* One run at the current stage. Returns 'up' when it moved the drill to the next stage,
   'top' when it passed the last one, or null. */
export function stageRun(id: string, pass: boolean, n: number): 'up' | 'top' | null {
  const r=stageRec(id);
  r.at=Math.max(0, Math.min(r.at, n-1));
  if(!pass){ r.ok=0; stageProg[id]=r; return null; }
  r.ok++;
  let out: 'up' | 'top' | null = null;
  if(r.ok>=ST_PASS_RUNS){
    r.top=Math.max(r.top, r.at+1);
    r.ok=0;
    if(r.at<n-1){ r.at++; out='up'; } else out='top';
  }
  stageProg[id]=r;
  return out;
}
/* a scored run (13-scored.ts) that counts toward a stage */
export function stageScoredPass(score: OnsetScore | null, bars: number): boolean {
  if(!scoredErr(score) || bars<ST_MIN_BARS) return false;
  return score!.hitRate*100>=ST_PASS_PCT && score!.meanAbsMs<=ST_MAX_MS;
}
/* A stage row: numbered buttons (a passed stage carries ✓), and under it what the stage
   is and what moves you on. `stages` is [{ name }…] (already localized); `how` is the
   i18n key that says what qualifies; `fresh` names a stage just opened; `matches` false
   says the drill is set up off the stage, where a run does not count toward it. */
export function renderStageRow(hostId: string, descId: string, id: string, stages: { name: string }[], how: string,
                        onPick: (i: number) => void, fresh?: boolean, matches?: boolean): void {
  const n=stages.length, at=stageAt(id, n), r=stageRec(id);
  segButtons(hostId, stages.map((s,i)=>({ label:(i<r.top ? '✓ ' : '')+(i+1), title:s.name,
    aria:t('st_n').replace('{n}', i+1).replace('{m}', n)+': '+s.name })), at, (i: number)=>{ stagePick(id, i); onPick(i); });
  const d=document.getElementById(descId); if(!d) return;
  const head=t('st_n').replace('{n}', at+1).replace('{m}', n)+' · '+stages[at].name;
  const tail = matches===false ? t('st_off') : r.top>=n && at===n-1 ? t('st_all') : t(how).replace('{p}', ST_PASS_PCT).replace('{k}', ST_PASS_RUNS - r.ok);
  d.innerHTML='<b>'+(fresh ? t('st_new')+' ' : '')+head+'</b> <span>'+tail+'</span>';
}
