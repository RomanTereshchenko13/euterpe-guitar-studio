/* ===================== CONTEXT: the one key, the views that read it, the view on screen ===================== */
import { t } from '../core/03-i18n.ts';
import { mod } from '../core/04-constants.ts';
import { ico } from '../core/04-icons.ts';
import { audio, playCue, strumMidi } from '../audio/05-audio.ts';
import { buildRootBtns, markScrollables, motionOK } from '../board/07-render-shared.ts';
import {
  assignChLbl, assignChRoot, assignChTriads, assignChVoicing, assignGMode, assignKeyLbl,
  assignKeyRoot, buildArpPos, chTriads, gMode, gripsFor, keyCadence, keyRoot, renderArp,
  renderChords,
} from '../theory/08-chords.ts';
import { chTriadIdx, triadsOn } from '../theory/09-triads.ts';
import {
  SCALES, assignScIdx, assignScView, buildScPos, keySpell, renderScales, scIdx, scView,
} from '../theory/10-scales.ts';
import { assignNtRoot, renderNotes } from '../theory/11-notes-circle-lang.ts';
import { applyShapesPanel, currentMode, currentTab, saveState } from '../state/12-toolbar-state.ts';
import { drillKeyChanged, trackById, trackMic } from '../practice/13-drill-registry.ts';
import {
  learnerReview, learnerToday, learnerTrend, nextUp, renderProgressInto, trendArrow, trendScore,
} from '../practice/13-learner.ts';
import type { LvRow } from '../practice/14-levels.ts';
import {
  LEVELS, lvGoal, lvKeyTxt, lvName, lvNow, lvPassed, lvPlan, lvRowWhy, lvStepDone, lvStepTxt,
  lvStepsDone,
} from '../practice/14-levels.ts';
import { renderPlayBtn, renderStrip } from './15-0-strip.ts';

/* ---- shared root picker, display mode, sub-view toggle ---- */
/* Only the view on screen paints, controls and board both. A hidden view is stale until
   it is shown, and every way of showing one — selectTab, setHView, setScView, setMode —
   ends here, so a key, tuning or language change costs one view, not five. The strip's
   sheets follow the same rule (paintSheets). */
export function renderActiveContext(){
  if(currentMode!=='reference') return;
  if(currentTab==='harmony'){
    if(hView==='arp'){ buildArpPos(); renderArp(); paintHarmonyLens(); }
    else renderChords();
  }
  else if(currentTab==='scales'){
    if(scView==='notes') renderNotes();
    else { buildScPos(); renderScales(); }
  }
  markScrollables();
}
/* The Practice home, painted from the model in one pass: Next up and progress from the
   learner model, the cards from the registry. Re-run on a mode switch and a language
   change. */
export function renderPractice(){
  renderNextUp();
  renderProgressInto('practice-progress');
  paintDrillCards();
}
/* Next up: the drill the review queue puts first, and why — one press away. Its button
   carries data-track, so the home's one listener opens it like a card. */
/* The Today card (v3, in the Next-up card's place): the daily goal as a ring, the run of
   days, today's plan, and one Start into the head of the plan. The plan and the goal are
   derived from stored sessions (learnerToday / todayPlan), so nothing new is saved. */
const TRACK_ICONS: Record<string, string> = { note:'grid', fretfind:'grid', degfind:'target', timing:'metronome', 'rhythm-guitar':'rhythm',
                      scaledeg:'ear', interval:'ear', chordq:'ear', songchords:'ear', triads:'grid', fretrun:'grid', improv:'note', echo:'echo', limits:'note' };
// roughly how long one run takes, for the cards
const TRACK_MINUTES: Record<string, number> = { note:3, fretfind:4, degfind:4, timing:5, 'rhythm-guitar':5, scaledeg:3, interval:2, chordq:2, songchords:3, triads:4, fretrun:4, improv:6, echo:4, limits:5 };
function trackIcon(id: string): string { return ico(TRACK_ICONS[id] || 'target'); }
export function renderNextUp(): void {
  const host=document.getElementById('next-up'); if(!host) return;
  const nx=nextUp(), tr=nx ? trackById(nx.track) : null;
  host.hidden=!tr; if(!tr){ host.innerHTML=''; return; }
  const esc=(x: unknown)=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const td=learnerToday(), plan=lvPlan();
  const left=Math.max(0, td.goal-td.done), frac=Math.min(1, td.done/td.goal);
  const C=2*Math.PI*30, dash=(C*frac).toFixed(1)+' '+C.toFixed(1);
  const ring='<div class="td-ring" role="img" aria-label="'+esc(t('td_ring').replace('{d}', Math.min(td.done, td.goal)).replace('{g}', td.goal))+'">'+
    '<svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true"><circle cx="36" cy="36" r="30" class="td-track"/>'+
    '<circle cx="36" cy="36" r="30" class="td-fill'+(frac>0?'':' zero')+'" stroke-dasharray="'+dash+'" transform="rotate(-90 36 36)"/></svg>'+
    '<span class="td-ring-n">'+Math.min(td.done, td.goal)+'/'+td.goal+'</span></div>';
  /* The level leads (14-levels.ts): its name and goal, its key and tempo, its steps; the
     plan is the level's (warm-up, review, two new steps, the jam). The head is the plan's
     first row not done today, or the jam. */
  const lv=lvNow(), L=LEVELS[lv], nSteps=L.steps.length, kDone=lvStepsDone(lv);
  const lvAttr=(r: LvRow)=>r.kind==='jam' ? ' data-lv="jam"' : r.step!=null ? ' data-lv="step:'+r.step+'"' : '';
  const head=plan.find(p=>!p.done) || plan[plan.length-1];
  const htr=trackById(head.track) || tr;
  const headName=head.kind==='jam' ? t('lv_jam') : t(htr.label!);
  const level=
    '<div class="lv-head">'+
      '<button type="button" class="btn lv-go" data-lvgo="-1" aria-label="'+esc(t('lv_prev'))+'"'+(lv===0?' disabled':'')+'>‹</button>'+
      '<div class="lv-txt"><div class="td-lab">'+esc(t('lv_n').replace('{n}', lv+1).replace('{m}', LEVELS.length))+(lvPassed()>lv ? ' · ✓' : '')+'</div>'+
        '<div class="lv-name">'+esc(lvName(lv))+'</div>'+
        '<div class="lv-goal">'+esc(lvGoal(lv))+'</div>'+
        '<div class="lv-meta">'+esc(lvKeyTxt(lv)+' · '+L.bpm+' BPM')+'</div></div>'+
      '<button type="button" class="btn lv-go" data-lvgo="1" aria-label="'+esc(t('lv_next'))+'"'+(lv===LEVELS.length-1?' disabled':'')+'>›</button>'+
    '</div>'+
    '<details class="lv-steps"><summary>'+esc(t('lv_steps').replace('{k}', kDone).replace('{n}', nSteps))+'</summary>'+
      L.steps.map((s,k)=>'<button type="button" class="lv-step'+(lvStepDone(s)?' done':'')+'" data-track="'+esc(s.track)+'" data-lv="step:'+k+'">'+
        '<span class="lv-mark">'+(lvStepDone(s) ? ico('check') : '')+'</span><span>'+esc(lvStepTxt(s))+'</span></button>').join('')+
    '</details>';
  host.innerHTML=level+
    '<div class="td-head">'+ring+
      '<div class="td-goal"><div class="td-lab">'+esc(t('td_goal').replace('{n}', td.goal))+'</div>'+
      '<div class="td-big">'+esc(left===0 ? t('td_reached') : left===1 ? t('td_left_1') : t('td_left_n').replace('{n}', left))+'</div></div>'+
      (td.streak ? '<span class="td-streak">'+ico('flame')+'<span>'+esc(t('td_streak').replace('{n}', td.streak))+'</span></span>' : '')+
    '</div>'+
    '<div class="pp-title td-plan-h">'+esc(t('td_plan'))+'</div>'+
    '<div class="td-plan">'+plan.map(p=>{
      const ptr=trackById(p.track);
      return '<button type="button" class="td-row'+(p.done?' done':'')+(p===head?' next':'')+(p.kind==='jam'?' td-jam':'')+'" data-track="'+esc(p.track)+'"'+lvAttr(p)+'>'+
        '<span class="td-ico">'+trackIcon(p.track)+'</span>'+
        '<span class="td-txt"><span class="td-name">'+esc(p.kind==='jam' ? t('lv_jam') : t(ptr!.label!))+'</span><span class="td-why">'+esc(lvRowWhy(p))+'</span></span>'+
        (p.done ? '<span class="td-check">'+ico('check')+'</span>' : '')+
      '</button>';
    }).join('')+'</div>'+
    '<button type="button" class="btn play next-go" data-track="'+esc(htr.id)+'"'+lvAttr(head)+'>'+ico('play')+'<span>'+esc(t('td_start'))+' · '+esc(headName)+'</span></button>';
  // the moment the day's goal is reached in this visit: a short chime and a burst of
  // colour on the card (renderNextUp remembers the last count it painted)
  const memo=renderNextUp as { _done?: number };
  const prev=memo._done;
  memo._done=td.done;
  if(prev!=null && prev<td.goal && td.done>=td.goal) celebrateGoal(host);
}
function celebrateGoal(host: HTMLElement): void {
  playCue('goal');
  if(!motionOK()) return;
  const card=host.querySelector('.td-head') || host;
  const colors=['var(--root)','var(--third)','var(--fifth)','var(--accent)','var(--seventh)'];
  const burst=document.createElement('div'); burst.className='td-burst'; burst.setAttribute('aria-hidden','true');
  for(let i=0;i<14;i++){
    const s=document.createElement('span'), a=(i/14)*Math.PI*2, r=46+Math.random()*26;
    s.style.setProperty('--dx', (Math.cos(a)*r).toFixed(0)+'px');
    s.style.setProperty('--dy', (Math.sin(a)*r).toFixed(0)+'px');
    s.style.background=colors[i%colors.length];
    s.style.animationDelay=(Math.random()*80).toFixed(0)+'ms';
    burst.appendChild(s);
  }
  card.appendChild(burst);
  host.classList.add('td-win');
  setTimeout(()=>{ burst.remove(); host.classList.remove('td-win'); }, 1200);
}
/* Each card says, from the model and never from markup: whether the drill listens (one
   🎤), whether it is due (a dot — overdue items, gone cold, or slipping; not merely
   new), and its last result with the direction of travel. */
export function paintDrillCards(){
  const due=new Set((learnerReview().due||[]).filter(d=>d.reason!=='new').map(d=>d.track));
  document.querySelectorAll<HTMLElement>('#practice-home .drill-card[data-track]').forEach(card=>{
    const tr=trackById(card.dataset.track!);
    const tags=card.querySelector('.dc-tags'), last=card.querySelector('.dc-last');
    if(tr && !card.querySelector('.dc-ico')) card.insertAdjacentHTML('afterbegin', '<span class="dc-ico" aria-hidden="true">'+trackIcon(tr.id)+'</span>');
    if(tags) tags.innerHTML = !tr ? '' :
      (TRACK_MINUTES[tr.id] ? '<span class="dc-dur">'+ico('clock')+t('td_min').replace('{n}', TRACK_MINUTES[tr.id])+'</span>' : '')+
      (trackMic(tr) ? '<span class="dc-mic" title="'+t('badge_mic')+'" role="img" aria-label="'+t('badge_mic')+'">'+ico('mic')+'</span>' : '')+
      (due.has(tr.id) ? '<span class="dc-due" title="'+t('prog_due')+'" role="img" aria-label="'+t('prog_due')+'"></span>' : '');
    if(!last) return;
    const tn = tr && tr.sess ? learnerTrend(tr.sess) : null;
    if(!tn || !tn.n){ last.textContent=''; return; }
    last.innerHTML = tn.last===null ? t('prog_unscored')
      : trendScore(tn)+(tn.scored>1 ? ' <span class="pp-dir '+tn.dir+'">'+trendArrow(tn.dir)+'</span>' : '');
  });
}

/* ---- one key ----
   keyRoot/keyLbl (key center) and scIdx (its scale) are what Scales, the circle and Notes
   show, and setKey() is the ONE place they change, so the views never drift. Pass
   `mode` to also move the scale (a circle click); omit it to keep it. A new key brings
   the chord home to its tonic root, quality kept (setChord moves it within the key). A
   running drill that reads the key re-derives from it. */
export function setKey(pc: number, lbl: string, mode?: number): void {
  if(Number.isInteger(mode) && SCALES[mode!]) assignScIdx(mode!);
  lbl=keySpell(pc, scIdx, lbl);   // the key's conventional spelling (D♭ major, G♯ minor)
  assignKeyRoot(pc); assignKeyLbl(lbl);
  assignChRoot(pc); assignChLbl(lbl);
  assignChVoicing(0);
  assignNtRoot(lbl);                                   // Notes follows the shared root
  renderActiveContext(); renderStrip(); drillKeyChanged();
  saveState();
}
buildRootBtns(document.getElementById('g-roots')!, keyRoot, (pc,r)=>{ setKey(pc,r); });

/* Names | Intervals, on the board's lens */
export function setGMode(m: typeof gMode): void { assignGMode(m);
  const on=document.getElementById(m==='names'?'g-names':'g-deg'), off=document.getElementById(m==='names'?'g-deg':'g-names');
  on!.classList.add('active'); on!.setAttribute('aria-pressed','true'); off!.classList.remove('active'); off!.setAttribute('aria-pressed','false');
  renderActiveContext(); saveState();
}
document.getElementById('g-names')!.onclick=()=>setGMode('names');
document.getElementById('g-deg')!.onclick=()=>setGMode('deg');

export let hView='chords';
export function assignHView(v: typeof hView): void { hView=v; }
export function setHView(v: string): void { hView = v==='arp' ? 'arp' : 'chords'; v=hView;
  document.getElementById('sub-chords')!.hidden = v!=='chords';
  document.getElementById('sub-arp')!.hidden = v!=='arp';
  paintHarmonyLens(); paintViewDesc();
  applyHarmonyExtras();
  renderActiveContext(); saveState();
}
/* Harmony's one switch: Chord tones · Triads · Arpeggio. Triads is Chord tones with
   chTriads on (both saved as they were), and disabled for a chord with no triad (sus, 11)
   rather than hidden, so the row doesn't jump as you move through the qualities. */
function harmonyLens(){ return hView==='arp' ? 'arp' : triadsOn() ? 'triads' : 'chords'; }
function setHarmonyLens(k: 'chords' | 'triads' | 'arp'): void {
  if(k==='triads' && chTriadIdx()<0) return;
  if(k!=='arp'){ const on=k==='triads'; if(chTriads!==on){ assignChTriads(on); assignChVoicing(0); } }
  setHView(k==='arp' ? 'arp' : 'chords');
  renderPlayBtn();
}
export function paintHarmonyLens(){
  const cur=harmonyLens();
  ['chords','triads','arp'].forEach(k=>{ const b=document.getElementById('hv-'+k); if(b){ b.classList.toggle('active', k===cur); b.setAttribute('aria-pressed', k===cur?'true':'false'); } });
  const tb=document.getElementById('hv-triads') as HTMLButtonElement | null;
  if(tb){ const has=chTriadIdx()>=0; tb.disabled=!has; tb.title = has ? '' : t('shape_no_triad'); }
}
(['chords','triads','arp'] as const).forEach(k=>{ document.getElementById('hv-'+k)!.onclick=()=>setHarmonyLens(k); });
/* the view's description, under the neck behind the lens's ? */
function paintViewDesc(){
  const el=document.getElementById('view-desc'); if(!el) return;
  el.textContent = t(currentTab==='scales' ? (scView==='notes'?'nt_p':'sc_p') : (hView==='arp'?'arp_p':'ch_p'));
}

/* Scales sub-view: Scale | Notes. Notes reuses the shared board and root. */
export function setScView(v: typeof scView): void { assignScView(v);
  document.getElementById('sub-scale')!.hidden = v!=='scale';
  document.getElementById('sub-notes')!.hidden = v!=='notes';
  ['scale','notes'].forEach(k=>{ const b=document.getElementById('sv-'+k)!; b.classList.toggle('active', k===v); b.setAttribute('aria-pressed', k===v?'true':'false'); });
  paintViewDesc();
  applyBoardRegion();   // the Names/Intervals switch does nothing in Notes
  renderActiveContext(); saveState();
}
document.getElementById('sv-scale')!.onclick=()=>setScView('scale');
document.getElementById('sv-notes')!.onclick=()=>setScView('notes');

/* Both reference subjects show the neck; the lens shows the active subject's view
   switch, and Names/Intervals wherever the dots have labels to switch (not Notes). */
export function applyBoardRegion(){
  const vh=document.getElementById('ctx-view-harmony'); if(vh) vh.hidden = currentTab!=='harmony';
  const vs=document.getElementById('ctx-view-scales');  if(vs) vs.hidden = currentTab!=='scales';
  const cd=document.getElementById('ctx-display');      if(cd) cd.hidden = currentTab==='scales' && scView==='notes';
  paintViewDesc();
}
/* the voicing cards belong only to Harmony's chord-tones view. With triads on, the
   triad cards in the panel stand in for the chord shapes. */
export function applyHarmonyExtras(){
  const on = currentTab==='harmony' && hView==='chords';
  const sc=document.getElementById('shapes-card'); if(sc) sc.hidden = !on || triadsOn();
  applyShapesPanel();
}
/* the key sheet's cadence: the key's own I–IV–V–I, strummed on real grips at a fixed
   pace independent of the tempo */
export function playCadence(){
  const ctx=audio(); if(!ctx) return;
  const bt=0.5, cad=keyCadence(), now=ctx.currentTime+0.02;
  gripsFor(cad.map(c=>({ pc:mod(keyRoot+c.off,12), qi:c.qi }))).forEach((m,i)=>strumMidi(m, now+i*bt, i===3?0.95:0.85, 0.018, +1, Math.max(0.9, bt*1.4)));
}
