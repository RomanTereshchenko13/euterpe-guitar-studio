/* ===================== SHARED ===================== */
import { t } from '../core/03-i18n.ts';
import {
  DOTS, FLAT_ROOTS, FRET_HI, FRET_LO, FRET_RANGES, NOTES, OPEN, ROOTS, SNAMES, assignFretZoomOff,
  capo, fretRangeIdx, lefty, noteTxt,
} from '../core/04-constants.ts';
import { clearPlayHighlights, pluck } from '../audio/05-audio.ts';
import type { Grip } from '../theory/08-chords.ts';
import { QUALITIES, chQual, labClass } from '../theory/08-chords.ts';
import { triadsOn } from '../theory/09-triads.ts';
import { SCALES, scClass, scIdx, scShowChord, scView } from '../theory/10-scales.ts';
import { currentTab } from '../state/12-toolbar-state.ts';
import { hView } from '../ui/15-1-context.ts';

/* JS-driven motion checks reduced-motion itself (the CSS reset only covers CSS
   animation). False where matchMedia is missing (jsdom), so motion is skipped there. */
export function motionOK(): boolean {
  if(typeof window==='undefined' || typeof window.matchMedia!=='function') return false;
  try{ return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){ return true; }
}
/* Whether the next board paint should play the change-stagger. Default on;
   playback-driven repaints (the progression following its chords) turn it off so
   the neck doesn't re-fade on every bar. */
let _boardStagger=true;
export function assignBoardStagger(v: typeof _boardStagger): void { _boardStagger=v; }
export function renderNums(el: HTMLElement): void {
  const lo=FRET_LO(), hi=FRET_HI();
  let html='';
  for(let f=lo; f<=hi; f++){ html+=`<div class="fretnum ${DOTS.includes(f)?'mark':''}">${f}</div>`; }
  el.innerHTML=html;
  /* the numbers start where the fret cells start (after the string names, the open
     column and the nut) and span exactly the cells, so each sits under its own fret;
     left-handed, the mirrored board has its cells first, so the numbers start at 0 */
  el.style.marginLeft = (lefty?0:leftFixed())+'px';
  el.style.paddingLeft = '0px';
  el.style.minWidth = (boardWidth()-leftFixed())+'px';
  el.classList.toggle('lefty', lefty);
}
/* Fret-cell width comes from the width actually available, with a readable floor: a
   ≤5-fret window fits with no horizontal scroll, and only "All frets" falls below the
   floor and scrolls. .board and .fretnums share boardWidth(), so dots and numbers
   stay aligned. */
const CELL_MIN = 34, CELL_MAX = 200;
/* Measured from the board's own .scroll container (the board's column differs from
   the controls' between layouts); .main, then the viewport, for jsdom. */
function availW(): number {
  if(typeof document==='undefined') return 976;
  const el=document.querySelector('.board-region .scroll') || document.querySelector('.main');
  const w = el && el.clientWidth ? el.clientWidth : ((typeof window!=='undefined'?window.innerWidth:1024) - 48);
  return Math.max(280, w);
}
export function leftFixed(): number { return FRET_LO()<=1 ? 67 : 30; }
export function cellW(): number {
  const n = FRET_HI() - FRET_LO() + 1;
  const fit = Math.floor((availW() - leftFixed()) / Math.max(1,n));
  return Math.max(CELL_MIN, Math.min(CELL_MAX, fit));
}
export function boardWidth(): number { return leftFixed() + (FRET_HI()-FRET_LO()+1)*cellW(); }
/** what a board view paints at (pitch class, string row, fret): a dot, or nothing */
/** a note at a place on the neck: string row (0 = 1st), fret, pitch */
export interface NeckNote { si: number; f: number; midi: number }
type CellFn = (pc: number, si: number, f: number) => HTMLElement | null | undefined;
/** a fret window [lo, hi]; fret 0 is the open column */
type FretWin = readonly number[];
export function renderBoard(boardEl: HTMLElement, cellFn: CellFn): void {
  clearPlayHighlights();
  boardEl.innerHTML='';
  const lo=FRET_LO(), hi=FRET_HI(), showOpen=lo<=1, stag=_boardStagger;
  const delay=(col: number)=>Math.min(col*12,150)+'ms';        // left-to-right change-stagger
  SNAMES.forEach((sn,si)=>{
    const row=document.createElement('div'); row.className='srow';
    const lab=document.createElement('div'); lab.className='slabel'; lab.textContent=sn; row.appendChild(lab);
    if(showOpen){
      const open=document.createElement('div'); open.className='ocell'+(capo>0?' subcapo':'');
      const odot=cellFn(OPEN[si]%12, si, 0);
      if(odot){ if(stag) odot.style.animationDelay=delay(0); open.appendChild(odot); }
      row.appendChild(open);
      const nut=document.createElement('div'); nut.className='nut'; row.appendChild(nut);
    }
    for(let f=lo; f<=hi; f++){
      const pc=(OPEN[si]+f)%12;
      const cell=document.createElement('div'); cell.className='cell';
      // capo: dim the frets behind it and mark its fret as the new nut — pitches don't move,
      // so the lit tones stay put
      if(capo>0){ if(f<capo) cell.classList.add('subcapo'); else if(f===capo) cell.classList.add('capo-at'); }
      // inlays: a single dot between the centre strings, a double one at 12/24
      if(INLAY_DOUBLE.has(f)){ if(si===2||si===4) cell.classList.add('inlay'); }
      else if(INLAY_SINGLE.has(f)){ if(si===3) cell.classList.add('inlay'); }
      const dot=cellFn(pc,si,f);
      if(dot){ if(stag) dot.style.animationDelay=delay(showOpen?f-lo+1:f-lo); cell.appendChild(dot); }
      row.appendChild(cell);
    }
    boardEl.appendChild(row);
  });
  const panel=boardEl.closest<HTMLElement>('.board'); if(panel){ panel.style.minWidth=boardWidth()+'px'; panel.classList.toggle('lefty', lefty); panel.classList.toggle('anim', stag); }
  // hint that the neck scrolls (only the wide "All frets" view overflows)
  const sc=boardEl.closest('.scroll'); if(sc){ sc.classList.toggle('scrollable', sc.scrollWidth > sc.clientWidth + 1); }
}
/* ---- neck auto-scroll ----
   A board with an active window (scale position, arpeggio box, chord shape, drill box)
   brings it into view when the window changes: smoothly, only when it is off-screen, and
   never while the player holds or flings the neck. A repaint of the same window leaves
   the neck where the player put it. */
const NECK_FLING_MS = 700;   // a released swipe keeps scrolling for about this long
/** the neck's scroll container, which remembers whether the player holds it */
type NeckScroll = HTMLElement & { _held?: boolean; _heldUntil?: number };
function neckHeld(sc: NeckScroll): boolean { return !!sc._held || Date.now() < (sc._heldUntil||0); }
(function wireNeckHold(){
  if(typeof document==='undefined') return;
  document.querySelectorAll<NeckScroll>('.scroll').forEach(sc=>{
    const hold=()=>{ sc._held=true; }, release=()=>{ sc._held=false; sc._heldUntil=Date.now()+NECK_FLING_MS; };
    ['pointerdown','touchstart'].forEach(ev=>sc.addEventListener(ev, hold, {passive:true}));
    ['pointerup','pointercancel','touchend','touchcancel','wheel'].forEach(ev=>sc.addEventListener(ev, release, {passive:true}));
  });
})();
/* A zoomed fret range that can't hold the view's active window gives way to the whole
   neck for that one paint, so a picked box never lands on an empty board. The saved
   range is untouched; FRET_LO/HI read the override only inside paint(). */
export function withFretsFor(win: FretWin | null | undefined, paint: () => void): void {
  const r=FRET_RANGES[fretRangeIdx];
  assignFretZoomOff(!!win && (win[0] < (r.lo<=1 ? 0 : r.lo) || win[1] > r.hi));
  try{ paint(); } finally { assignFretZoomOff(false); }
}
/* win = [loFret, hiFret] (fret 0 = the open column) or null for the whole neck; call it
   inside the withFretsFor() that painted the board */
export function revealFrets(boardEl: HTMLElement | null, win: FretWin | null): void {
  const sc=boardEl && boardEl.closest<NeckScroll>('.scroll'); if(!sc || !sc.clientWidth) return;   // hidden or jsdom
  const lo0=FRET_LO(), showOpen=lo0<=1;
  const key = win ? [win[0],win[1],lo0,FRET_HI(),lefty].join(':') : '';
  if(sc.dataset.win===key) return;
  sc.dataset.win=key;
  if(!win || neckHeld(sc) || sc.scrollWidth <= sc.clientWidth+1) return;
  const lo=Math.max(win[0], showOpen?0:lo0), hi=Math.min(win[1], FRET_HI()); if(lo>hi) return;
  // a row's columns: label, [open cell, nut,] then one cell per fret from lo0
  const row=boardEl!.querySelector('.srow'); if(!row) return;
  const col=(f: number)=>row.children[f===0 ? 1 : f-lo0+(showOpen?3:1)];
  const a=col(lo), b=col(hi); if(!a || !b) return;
  // measured, not computed, so the mirrored left-handed neck needs no special case
  const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect(), base=sc.getBoundingClientRect().left-sc.scrollLeft;
  const left=Math.min(ra.left,rb.left)-base, right=Math.max(ra.right,rb.right)-base, view=sc.clientWidth;
  if(left>=sc.scrollLeft && right<=sc.scrollLeft+view) return;
  const pad=16;
  const x = right-left+2*pad <= view ? (left+right-view)/2      // fits: centre it
          : lefty ? right-view+pad : left-pad;                   // too wide: lead with the low frets
  sc.scrollTo({ left:Math.max(0, Math.round(x)), behavior: motionOK() ? 'smooth' : 'auto' });
}
const INLAY_SINGLE = new Set(DOTS.filter(f=>f!==12&&f!==24));
const INLAY_DOUBLE = new Set([12,24]);
/* swipe affordance (phone): a control row that overflows its track fades its right
   edge so the clipped buttons read as "more — swipe →". A no-op where groups wrap.
   Re-run after a context change rebuilds the groups. */
export function markScrollables(): void {
  if(typeof document==='undefined') return;
  document.querySelectorAll('.row > .group, #ch-quals .group, #sc-fams .group').forEach(g=>{
    g.classList.toggle('scrollable', g.scrollWidth > g.clientWidth + 1);
  });
}
/* Heuristic fingering for a fretted shape (`frets` by display column; null = muted,
   0 = open). An index barre when the lowest fret is played on 2+ strings with a higher
   fret above it; otherwise fingers ascend by fret, then string. Returns {col: 1..4}. */
export function chordFingers(frets: Grip): Record<number, number> {
  const fretted=frets.map((fr,i)=>({i,fr})).filter((o): o is { i: number; fr: number } => o.fr!=null&&o.fr>0)
                     .sort((a,b)=> a.fr-b.fr || a.i-b.i);
  const map: Record<number, number>={};
  if(!fretted.length) return map;
  const minF=fretted[0].fr;
  const atMin=fretted.filter(o=>o.fr===minF);
  const higher=fretted.filter(o=>o.fr>minF);
  let next=1;
  // the index bars the lowest fret when the hand has no other way (five or six fretted
  // notes), or when the strings at that fret sit side by side (xx3211). Split by a
  // higher note, as in D (xx0232), they get fingers of their own: 1-3-2, not 1-2-1.
  const ix=atMin.map(o=>o.i), side=Math.max(...ix)-Math.min(...ix)+1===ix.length;
  if(atMin.length>=2 && higher.length>=1 && (fretted.length>4 || side)){
    atMin.forEach(o=>{ map[o.i]=1; }); next=2;
    higher.forEach(o=>{ map[o.i]=Math.min(next++,4); });
  } else {
    fretted.forEach(o=>{ map[o.i]=Math.min(next++,4); });
  }
  return map;
}
/* Chord/triad diagram scaffold: the SVG frame, fret and string lines, the nut (when
   the box starts at fret 1) and the "from fret N" label for `cols` strings. Returns the markup
   plus coordinate helpers so each caller draws its own dots. `dims.span` fixes the row
   count (chord boxes: 4); omit it to fit the shape (triad cards). */
/** a chord-box frame's size (px) and, for chord boxes, a fixed row count */
interface GridDims { W: number; H: number; padX: number; padTop: number; padBot: number; posDX: number; span?: number }
export function fretGrid(frets: Grip, cols: number, dims: GridDims) {
  const played=frets.filter((x): x is number => x!=null && x>0);
  const minF=played.length?Math.min(...played):0;
  const maxF=played.length?Math.max(...played):0;
  const baseFret=(maxF<=4?1:minF);
  const rows=dims.span!=null ? dims.span : Math.max(3, maxF-baseFret+1);
  const {W,H,padX,padTop,padBot,posDX}=dims;
  const gw=(W-padX*2)/(cols-1), gh=(H-padTop-padBot)/rows;
  const x=(i: number)=>padX+i*gw, y=(r: number)=>padTop+r*gh;
  let svg=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">`;
  for(let r=0;r<=rows;r++){ const isNut=(baseFret===1 && r===0); svg+=`<line class="${isNut?'cd-nut':'cd-fret'}" x1="${x(0)}" y1="${y(r)}" x2="${x(cols-1)}" y2="${y(r)}"/>`; }
  for(let i=0;i<cols;i++){ svg+=`<line class="cd-string" x1="${x(i)}" y1="${y(0)}" x2="${x(i)}" y2="${y(rows)}"/>`; }
  /* where the box sits on the neck, under the grid: beside the top row there is no room,
     and the number was cut off at the frame's edge */
  if(baseFret>1){ svg+=`<text class="cd-pos" x="${x(0)-posDX/2}" y="${y(rows)+12}" text-anchor="start">${t('cd_from').replace('{n}', String(baseFret))}</text>`; }
  return {svg, x, y, gh, baseFret, rows, padTop};
}
export function makeDot(cls: string, text: string, midi?: number | null): HTMLDivElement {
  const d=document.createElement('div'); d.className='dot '+cls; d.textContent=text;
  if(midi!=null){ d.dataset.midi=String(midi); d.tabIndex=0; d.setAttribute('role','button'); }
  else { d.setAttribute('role','img'); }
  d.setAttribute('aria-label',text);
  return d;
}
/* pluck ripple: a one-shot halo from a tapped dot, skipped under reduced motion */
export function rippleDot(d: Element | null): void {
  if(!d || !motionOK()) return;
  const r=document.createElement('span'); r.className='ripple';
  d.appendChild(r);
  setTimeout(()=>{ if(r.parentNode) r.parentNode.removeChild(r); }, 640);
}
export function wirePlay(boardEl: HTMLElement): void {
  const trigger=(d: HTMLElement | null)=>{ if(d==null||d.dataset.midi==null) return; pluck(parseInt(d.dataset.midi)); d.classList.add('playing'); rippleDot(d); setTimeout(()=>d.classList.remove('playing'), 420); };
  boardEl.addEventListener('click',e=>{ trigger((e.target as Element).closest<HTMLElement>('.dot')); });
  boardEl.addEventListener('keydown',e=>{ if(e.key!=='Enter'&&e.key!==' ') return; const d=(e.target as Element).closest<HTMLElement>('.dot'); if(d&&d.dataset.midi!=null){ e.preventDefault(); trigger(d); } });
}
/* ---- one shared board ----
   Every board view paints into #board. isBoardMode() says whether a render function
   owns it right now (so cross-view passes paint once); paintBoard() draws the board,
   numbers, legend and hint, and brings the view's active window (or null) into view. */
export function isBoardMode(mode: 'chords' | 'triads' | 'arp' | 'scale' | 'notes'): boolean {
  if(mode==='chords')   return currentTab==='harmony' && hView==='chords' && !triadsOn();
  if(mode==='triads')   return currentTab==='harmony' && hView==='chords' && triadsOn();
  if(mode==='arp')      return currentTab==='harmony' && hView==='arp';
  if(mode==='scale')    return currentTab==='scales'  && scView==='scale';
  if(mode==='notes')    return currentTab==='scales'  && scView==='notes';
  return false;
}
export function paintBoard(cellFn: CellFn, legendHTML?: string, hintHTML?: string, win?: FretWin | null): void {
  const board=document.getElementById('board')!;
  withFretsFor(win, ()=>{
    renderBoard(board, cellFn);
    renderNums(document.getElementById('nums')!);
    revealFrets(board, win || null);
  });
  document.getElementById('legend')!.innerHTML = legendHTML || '';
  document.getElementById('hint')!.innerHTML = hintHTML || '';
}
/* A legend chip: swatch + name + an optional degree ("3 / ♭3") in its own span, which
   phones drop so the legend fits one line. */
function legChip(varName: string, key: string, deg?: string): string { return `<div class="leg"><span class="leg-dot" style="background:var(${varName})"></span><span class="leg-nm">${t(key)}</span>${deg?`<span class="leg-deg">${deg}</span>`:''}</div>`; }
/* The chord legend names only the colours on the neck: a triad shows no Seventh and no
   Extensions chip, a sus chord no Third. `labs` is the chord's degree labels
   (QUALITIES[i].lab); without it, every role is listed. */
export function chordLegendHTML(labs?: string[]): string {
  const has=labs ? new Set(labs.map(labClass)) : null, on=(c: string)=>!has || has.has(c);
  return (on('d-root')  ? legChip('--root','leg_root','1') : '')+
         (on('d-third') ? legChip('--third','leg_third','3 / ♭3') : '')+
         (on('d-fifth') ? legChip('--fifth','leg_fifth','5') : '')+
         (on('d-sev')   ? legChip('--seventh','leg_seventh','7 / ♭7') : '')+
         (on('d-ext')   ? legChip('--ext','leg_ext','6 · 9 · 11 · 13') : '');
}
export function triadLegendHTML(): string { return legChip('--root','leg_root','1')+legChip('--third','leg_third','3 / ♭3')+legChip('--fifth','leg_fifth','5'); }
export function notesLegendHTML(): string { return legChip('--natural','leg_nat')+legChip('--sharp','leg_sharpflat')+legChip('--root','leg_highlight'); }
export function scaleLegendHTML(): string {
  if(scShowChord) return chordLegendHTML(QUALITIES[chQual].lab)+
    `<div class="leg"><span class="leg-dot" style="background:rgba(220,200,160,0.4)"></span><span class="leg-nm">${t('leg_sc_other')}</span></div>`;
  const ivs=SCALES[scIdx].iv;
  const present=new Set(ivs.map(iv=>scClass(iv, ivs)));
  let out=legChip('--root','leg_tonic','1')+legChip('--third','leg_third','3 / ♭3');
  if(present.has('d-fifth')) out+=legChip('--fifth','leg_fifth','5');
  if(present.has('d-sev')) out+=legChip('--seventh','leg_seventh','7 / ♭7');
  if(present.has('d-other')) out+=`<div class="leg"><span class="leg-dot" style="background:var(--sc-other)"></span><span class="leg-nm">${t('leg_sc_other')}</span></div>`;
  return out;
}
export function buildRootBtns(container: HTMLElement, current: number, onPick: (pc: number, lbl: string) => void): void {
  container.innerHTML='';
  ROOTS.forEach(r=>{
    const pc = FLAT_ROOTS[r]!==undefined ? FLAT_ROOTS[r] : NOTES.indexOf(r);
    const b=document.createElement('button'); b.className='btn'+(pc===current?' active':''); b.textContent=noteTxt(r); b.dataset.pc=String(pc); b.setAttribute('aria-pressed', String(pc===current));
    b.onclick=()=>{ [...container.children].forEach(x=>{x.classList.remove('active');x.setAttribute('aria-pressed','false');}); b.classList.add('active'); b.setAttribute('aria-pressed','true'); onPick(pc,r); };
    container.appendChild(b);
  });
}
/* Segmented buttons: one .btn per item, the active one marked (class + aria-pressed),
   each wired to onPick(i). title/aria are set only when given. */
/** one segmented button: its text, and an optional tooltip and accessible name */
interface SegItem { label: string; title?: string; aria?: string }
export function segButtons(containerId: string, items: SegItem[], activeIdx: number, onPick: (i: number) => void): void {
  const c=document.getElementById(containerId); if(!c) return; c.innerHTML='';
  items.forEach((it,i)=>{
    const b=document.createElement('button');
    b.className='btn'+(i===activeIdx?' active':'');
    b.textContent=it.label;
    if(it.title!=null) b.title=it.title;
    if(it.aria!=null) b.setAttribute('aria-label', it.aria);
    b.setAttribute('aria-pressed', String(i===activeIdx));
    b.onclick=()=>onPick(i);
    c.appendChild(b);
  });
}

