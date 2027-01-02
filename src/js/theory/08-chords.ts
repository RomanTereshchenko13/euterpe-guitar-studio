/* ===================== CHORD TONES ===================== */
import { lang, t } from '../core/03-i18n.ts';
import {
  OPEN_MIDI, diatonicTriads, mod, noteAscii, noteTxt, simpleName, spellNote, tuningIdx,
} from '../core/04-constants.ts';
import {
  chordFingers, chordLegendHTML, fretGrid, isBoardMode, makeDot, paintBoard, segButtons,
} from '../board/07-render-shared.ts';
import { renderTriads, triadsOn } from './09-triads.ts';
import { SCALES, boxWindow, isMajorFamily, sName, scIdx, scalesOverChord, triadQi } from './10-scales.ts';
import { MAJ_IV, MIN_IV } from './11-notes-circle-lang.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { drillKeyChanged } from '../practice/13-drill-registry.ts';
import { renderStrip } from '../ui/15-0-strip.ts';
import { paintHarmonyLens, renderActiveContext } from '../ui/15-1-context.ts';

export const DEG_LABEL: Record<number, string>={0:'1',3:'♭3',4:'3',6:'♭5',7:'5',8:'♯5',10:'♭7',11:'7'};  // triad/overlay use (interval -> label)
/* Three parallel arrays per quality, because one semitone interval means different
   things in different chords:
     iv  — semitone offsets (octave-aware: 9=14, 11=17, 13=21) for highlighting + audio
     lab — display label per tone ('1','♭3','♭7','9','♯9','13', …); colour derives from it
     deg — diatonic letter degree (1-7) that drives spelling (9→2nd letter, 11→4th …) */
/* `grp` is the picker tier (basic · sevenths & sixths · extended). Never reorder this
   list: chQual indices are saved and used by the presets. */
export interface Quality {
  short: string; grp: 'basic' | 'seventh' | 'ext';
  iv: number[]; lab: string[]; deg: number[]; en: string; uk: string;
}
export const QUALITIES: Quality[]=[
  {short:'',     grp:'basic',   iv:[0,4,7],          lab:['1','3','5'],                deg:[1,3,5],         en:'Major',uk:'Мажор'},
  {short:'m',    grp:'basic',   iv:[0,3,7],          lab:['1','♭3','5'],               deg:[1,3,5],         en:'Minor',uk:'Мінор'},
  {short:'sus2', grp:'basic',   iv:[0,2,7],          lab:['1','2','5'],                deg:[1,2,5],         en:'Sus2',uk:'Sus2'},
  {short:'sus4', grp:'basic',   iv:[0,5,7],          lab:['1','4','5'],                deg:[1,4,5],         en:'Sus4',uk:'Sus4'},
  {short:'6',    grp:'seventh', iv:[0,4,7,9],        lab:['1','3','5','6'],            deg:[1,3,5,6],       en:'Major 6th',uk:'Мажорний з секстою'},
  {short:'m6',   grp:'seventh', iv:[0,3,7,9],        lab:['1','♭3','5','6'],           deg:[1,3,5,6],       en:'Minor 6th',uk:'Мінорний з секстою'},
  {short:'7',    grp:'seventh', iv:[0,4,7,10],       lab:['1','3','5','♭7'],           deg:[1,3,5,7],       en:'Dom 7',uk:'Домінантсептакорд'},
  {short:'maj7', grp:'seventh', iv:[0,4,7,11],       lab:['1','3','5','7'],            deg:[1,3,5,7],       en:'Maj 7',uk:'Великий мажорний септакорд'},
  {short:'m7',   grp:'seventh', iv:[0,3,7,10],       lab:['1','♭3','5','♭7'],          deg:[1,3,5,7],       en:'Min 7',uk:'Малий мінорний септакорд'},
  {short:'m7♭5', grp:'seventh', iv:[0,3,6,10],       lab:['1','♭3','♭5','♭7'],         deg:[1,3,5,7],       en:'Half-dim (m7♭5)',uk:'Напівзменшений септакорд'},
  {short:'dim',  grp:'basic',   iv:[0,3,6],          lab:['1','♭3','♭5'],              deg:[1,3,5],         en:'Dim',uk:'Зменшений'},
  {short:'dim7', grp:'seventh', iv:[0,3,6,9],        lab:['1','♭3','♭5','♭♭7'],        deg:[1,3,5,7],       en:'Dim 7',uk:'Зменшений септакорд'},
  {short:'aug',  grp:'basic',   iv:[0,4,8],          lab:['1','3','♯5'],               deg:[1,3,5],         en:'Aug',uk:'Збільшений'},
  {short:'add9', grp:'ext',     iv:[0,4,7,14],       lab:['1','3','5','9'],            deg:[1,3,5,2],       en:'Add 9',uk:'Add 9'},
  {short:'9',    grp:'ext',     iv:[0,4,7,10,14],    lab:['1','3','5','♭7','9'],       deg:[1,3,5,7,2],     en:'Dom 9',uk:'Домінантовий 9'},
  {short:'maj9', grp:'ext',     iv:[0,4,7,11,14],    lab:['1','3','5','7','9'],        deg:[1,3,5,7,2],     en:'Maj 9',uk:'Мажорний 9'},
  {short:'m9',   grp:'ext',     iv:[0,3,7,10,14],    lab:['1','♭3','5','♭7','9'],      deg:[1,3,5,7,2],     en:'Min 9',uk:'Мінорний 9'},
  {short:'11',   grp:'ext',     iv:[0,7,10,14,17],   lab:['1','5','♭7','9','11'],      deg:[1,5,7,2,4],     en:'Dom 11',uk:'Домінантовий 11'},
  {short:'13',   grp:'ext',     iv:[0,4,7,10,14,21], lab:['1','3','5','♭7','9','13'],  deg:[1,3,5,7,2,6],   en:'Dom 13',uk:'Домінантовий 13'},
  {short:'7♭9',  grp:'ext',     iv:[0,4,7,10,13],    lab:['1','3','5','♭7','♭9'],      deg:[1,3,5,7,2],     en:'7♭9',uk:'7♭9'},
  {short:'7♯9',  grp:'ext',     iv:[0,4,7,10,15],    lab:['1','3','5','♭7','♯9'],      deg:[1,3,5,7,2],     en:'7♯9 (Hendrix)',uk:'7♯9 (Гендрікс)'},
];
export function qName(q: { en: string; uk: string }): string { return lang==='en'?q.en:q.uk; }
/* colour by degree label */
export function labClass(lab: string): string {
  if(lab==='1') return 'd-root';
  if(lab==='3'||lab==='♭3') return 'd-third';
  if(lab==='5'||lab==='♭5'||lab==='♯5') return 'd-fifth';
  if(lab==='7'||lab==='♭7'||lab==='♭♭7') return 'd-sev';
  return 'd-ext';   // 2 · 4 · 6 · 9 · ♭9 · ♯9 · 11 · ♯11 · 13 · ♭13
}
/* ---- the persisted musical state ----
   A small set of top-level lets, each next to the view that owns it, all saved through
   savedFields() (12-toolbar-state.ts) with a bounds-checked restore:
     key       : keyRoot, keyLbl + scIdx (its scale)          (set via setKey)
     chord     : chRoot, chLbl + chQual, chVoicing, chTriads   (set via setChord)
     display   : gMode (note-names vs degrees)
     view      : hView (chords|arp), scView (scale|notes)
     triads    : trSet, trInv                      (the Chord-tones Triads toggle)
     scales    : scPos
     notes     : ntFilter, ntRoot
     transport : tempo, lefty, bassOn, grooveOn, seqLoopOn, seq[] (the progression), playSrc
     ui        : lang, currentTab, tuningIdx, fretRangeIdx, toolbarOpen, backingOpen
   The key is what Scales, the circle and Notes show; the chord is what Harmony shows,
   the band loops and "play over this" reads. A new key brings the chord to its tonic
   root (quality kept); a degree of the key, a progression step or a scale's chord moves
   the chord and leaves the key alone. The circle's selection is derived from
   (keyRoot, scIdx), never stored. */
/* gMode is the note-name/degree display toggle, not the musical mode (that is scIdx) */
export let keyRoot=9, keyLbl='A', gMode='names';
export function assignKeyRoot(v: typeof keyRoot): void { keyRoot=v; }
export function assignKeyLbl(v: typeof keyLbl): void { keyLbl=v; }
export function assignGMode(v: typeof gMode): void { gMode=v; }
export let chRoot=9, chLbl='A';
export function assignChRoot(v: typeof chRoot): void { chRoot=v; }
export function assignChLbl(v: typeof chLbl): void { chLbl=v; }
export let chQual=1;
export function assignChQual(v: typeof chQual): void { chQual=v; }
export let chVoicing=0;   // index of the selected voicing card (open / E-barre / A-barre / computed)
export function assignChVoicing(v: typeof chVoicing): void { chVoicing=v; }
export let chShapesExpanded=false;   // collapsed by default: show the first few shapes, expand for the rest
export function assignChShapesExpanded(v: typeof chShapesExpanded): void { chShapesExpanded=v; }
export let chTriads=false;   // Chord tones shows the chord's triad shapes instead of every chord tone
export function assignChTriads(v: typeof chTriads): void { chTriads=v; }
export let arpPos=0;      // Arpeggio view: isolated practice box (0 = whole neck, 1..5)
export function assignArpPos(v: typeof arpPos): void { arpPos=v; }

/* The chord the "Play over this" suggester reacts to: the chosen root + quality,
   shared by Chord tones (and its triads) and Arpeggio. */
export function currentHarmonyChord(): { rootPc: number; rootLbl: string; short: string; pcs: number[] } {
  const q=QUALITIES[chQual]; return {rootPc:chRoot, rootLbl:chLbl, short:q.short, pcs:q.iv.map(iv=>mod(chRoot+iv,12))};
}

/* ---- the key's chords ----
   The seven triads of the key, as degrees: roman numeral (♭/♯ against the major scale,
   lower case for minor, ° dim, + aug), the root spelled in the key, and the quality
   index. A 5- or 6-note scale has no seven chords of its own, so it borrows its
   family's (major or natural minor). */
export const ROMAN=['I','II','III','IV','V','VI','VII'];
/** one chord of the key: its degree (0-6), semitones above the tonic, roman numeral,
    root (pitch class and spelled label) and QUALITIES index */
interface KeyDegree { deg: number; off: number; roman: string; rootPc: number; lbl: string; qi: number }
export function keyDegrees(): KeyDegree[] {
  const s=SCALES[scIdx].iv, sc = s.length===7 ? s : (isMajorFamily(scIdx) ? MAJ_IV : MIN_IV);
  return diatonicTriads(keyRoot, sc).map(c=>{
    const off=sc[c.deg]-MAJ_IV[c.deg];
    let r=ROMAN[c.deg]; if(c.iv[1]===3) r=r.toLowerCase();
    r=(off<0?'♭':off>0?'♯':'')+r+(c.suf==='dim'?'°':c.suf==='aug'?'+':'');
    return { deg:c.deg, off:sc[c.deg], roman:r, rootPc:c.rootPc, lbl:noteAscii(spellNote(keyLbl, c.rootPc, c.deg+1)), qi:triadQi(c.iv) };
  });
}
/* The key's cadence, I–IV–V–I from its own chords: i–iv–v in natural minor, i–iv–V in
   harmonic minor, I–IV–v in Mixolydian. Returns [{off, iv}]: semitones above the
   tonic, and the triad. */
export function keyCadence(): { off: number; iv: number[]; qi: number; roman: string }[] {
  const d=keyDegrees();
  return [0,3,4,0].map((k,i)=>({ off: i===3 ? 12 : d[k].off, iv:QUALITIES[d[k].qi].iv, qi:d[k].qi, roman:d[k].roman }));
}
export function keyCadenceName(): string { return keyCadence().slice(0,3).map(c=>c.roman).join('–'); }
/* The one way the chord changes without the key: a degree, a progression step, a
   scale's chord. Paints only what is on screen, and tells a drill that reads it. */
export function setChord(pc: number, lbl: string, qi: number): void {
  chRoot=pc; chLbl=lbl; chQual=qi;
  renderActiveContext(); renderStrip(); drillKeyChanged();
}
/* the chord sheet's quality picker: same root, another quality */
export function setChordQual(i: number): void {
  chVoicing=0; chShapesExpanded=false;
  setChord(chRoot, chLbl, i);
  saveState();
}
/* the degree row (the chord sheet): the chord's place in the key, one tap to another degree */
export function renderDegrees(): void {
  const c=document.getElementById('h-degrees'); if(!c) return;
  c.innerHTML=keyDegrees().map(d=>{
    const on=d.rootPc===chRoot;
    return `<button class="btn dia${on?' active':''}" data-deg="${d.deg}" aria-pressed="${on}">`+
      `<span class="deg-rn">${d.roman}</span> ${noteTxt(d.lbl)}${QUALITIES[d.qi].short}</button>`;
  }).join('');
}
/* Only the basic tier shows by default; sevenths and extensions sit behind "more".
   They reveal themselves when the active quality lives in them, so the selection is
   never hidden. chQualsAdv is UI-only (not saved). */
export let chQualsAdv=false;
export function assignChQualsAdv(v: typeof chQualsAdv): void { chQualsAdv=v; }
function qualSeg(g: Quality['grp'], onPick: (i: number) => void, showLabel: boolean): HTMLDivElement {
  const seg=document.createElement('div'); seg.className='qual-grp';
  if(showLabel){ const lab=document.createElement('span'); lab.className='qual-grp-lab'; lab.textContent=t('qg_'+g); seg.appendChild(lab); }
  const wrap=document.createElement('div'); wrap.className='group';
  QUALITIES.forEach((q,i)=>{ if(q.grp!==g) return;
    const b=document.createElement('button'); b.className='btn'+(i===chQual?' active':'');
    b.textContent=q.short||'maj'; b.title=qName(q); b.setAttribute('aria-label', qName(q)); b.setAttribute('aria-pressed', String(i===chQual));
    b.onclick=()=>onPick(i);
    wrap.appendChild(b);
  });
  seg.appendChild(wrap); return seg;
}
/* Tier captions appear only once expanded — the lone Basic tier needs none. */
function renderQualPicker(containerId: string, toggleId: string, onPick: (i: number) => void): void {
  const c=document.getElementById(containerId); if(!c) return; c.innerHTML='';
  const adv = chQualsAdv || QUALITIES[chQual].grp!=='basic';   // keep the active quality visible
  c.appendChild(qualSeg('basic', onPick, adv));
  if(adv){ c.appendChild(qualSeg('seventh', onPick, adv)); c.appendChild(qualSeg('ext', onPick, adv)); }
  const tog=document.getElementById(toggleId);
  if(tog){ tog.setAttribute('aria-expanded', adv?'true':'false'); tog.textContent=(adv?t('qual_less')+' ▴':t('qual_more')+' ▾'); }
}
export function buildChQuals(): void { renderQualPicker('ch-quals','ch-quals-toggle', setChordQual); }
export function renderChords(): void {
  const q=QUALITIES[chQual];
  const notes=q.iv.map((iv,i)=>spellNote(chLbl,(chRoot+iv)%12,q.deg[i])).join(' – ');
  const degs=q.lab.join('  ');
  document.getElementById('ch-info')!.innerHTML=`<div class="big">${noteTxt(chLbl)}${q.short} · ${qName(q)}: ${notes}</div><div class="sub">${t('intervals_word')}: ${degs}</div>`;
  renderChordDiagram();
  paintHarmonyLens();   // a chord with no triad disables Triads
  { const rows=document.getElementById('ch-triad-rows'); if(rows) rows.hidden=!triadsOn(); }
  if(triadsOn()) renderTriads();
  // the shared board, only when this is the active view
  if(isBoardMode('chords')){
    const map: Record<number, { lab: string; deg: number }>={}; q.iv.forEach((iv,i)=>{ map[(chRoot+iv)%12]={lab:q.lab[i], deg:q.deg[i]}; });
    const shape=shapeOnNeck();
    paintBoard((pc: number, si: number, f: number)=>{
      const m=map[pc]; if(m===undefined) return null;
      const d=makeDot(labClass(m.lab), gMode==='names'?spellNote(chLbl,pc,m.deg):m.lab, OPEN_MIDI[si]+f);
      if(shape && shape.cells.has(si+'_'+f)) d.classList.add('in-shape');
      return d;
    }, chordLegendHTML(q.lab), t('ch_hint'), shape && shape.win);
  }
  renderSuggester();
}


/* ---- Arpeggios ----
   The same chord tones framed as an arpeggio, which can be isolated to one box. Reads
   the chord like Chord tones, so switching keeps it. */
export function buildArpPos(): void {
  segButtons('arp-pos', [t('pos_all'),'1','2','3','4','5'].map(label=>({label})), arpPos,
    (i: number)=>{ arpPos=i; buildArpPos(); renderArp(); saveState(); });
}
export function renderArp(): void {
  const q=QUALITIES[chQual];
  const notes=q.iv.map((iv,i)=>spellNote(chLbl,(chRoot+iv)%12,q.deg[i])).join(' – ');
  const degs=q.lab.join('  ');
  const info=document.getElementById('arp-info');
  if(info) info.innerHTML=`<div class="big">${noteTxt(chLbl)}${q.short} ${t('arp_word')} · ${qName(q)}: ${notes}</div><div class="sub">${t('intervals_word')}: ${degs}</div>`;
  if(isBoardMode('arp')){
    const map: Record<number, { lab: string; deg: number }>={}; q.iv.forEach((iv,i)=>{ map[(chRoot+iv)%12]={lab:q.lab[i], deg:q.deg[i]}; });
    const win=boxWindow(arpPos);
    paintBoard((pc: number, si: number, f: number)=>{
      const m=map[pc]; if(m===undefined) return null;
      if(win && (f<win[0]||f>win[1])) return null;
      return makeDot(labClass(m.lab), gMode==='names'?spellNote(chLbl,pc,m.deg):m.lab, OPEN_MIDI[si]+f);
    }, chordLegendHTML(q.lab), t('arp_hint'), win);
  }
  renderSuggester();
}

/* "Play over this": the chord's arpeggio plus every scale that contains it, each a
   chip that opens that scale on that root. */
function renderSuggester(): void {
  const body=document.getElementById('suggest-body'); if(!body) return;
  const ch=currentHarmonyChord();
  const q=QUALITIES.find(x=>x.short===ch.short);
  const arp = q ? q.iv.map((iv,i)=>spellNote(ch.rootLbl, mod(ch.rootPc+iv,12), q.deg[i])).join(' · ')
                : ch.pcs.map(pc=>simpleName(pc, ch.rootLbl)).join(' · ');
  const chips = scalesOverChord(ch.rootPc, ch.pcs)
    .map(i=>`<button class="btn dia" data-scale="${i}">${sName(SCALES[i])}</button>`).join('') || `<span class="muted">—</span>`;
  body.innerHTML =
    `<div class="sug-chord">${noteTxt(ch.rootLbl)}${ch.short}</div>`+
    `<div class="sug-row"><span class="ctrl-label">${t('suggest_arp')}</span> ${arp}</div>`+
    `<div class="sug-row"><span class="ctrl-label">${t('suggest_scales')}</span></div>`+
    `<div class="group sug-scales">${chips}</div>`+
    `<button type="button" class="btn dia sug-improv" data-seam="improv">${t('sug_improv')}</button>`;
}

/* ---- Open / barre chord diagrams (standard-tuning reference) ----
   Movable templates per quality, root on the 6th ("E") or 5th ("A") string; offsets
   from the root's fret (a finger may sit a fret behind it, as in the A-shape 9th), null =
   muted. These are the grips guitarists actually use — a 9th or 13th drops the 5th
   (and the 9th in a 13th) rather than the 3rd or 7th that name it. The lowest-sitting
   shape wins, open at fret 0. */
/** a grip: one fret per string, low 6th → high 1st; null = muted */
export type Grip = (number | null)[];
/** a shape card: the grip, the fret it is named by, its kind ('open', 'E', 'A',
    'computed', 'pos'), and whether it was computed rather than curated */
interface Voicing { frets: Grip; barre: number; shape: string; generated: boolean }
const CHORD_SHAPES: Record<string, { E?: Grip; A?: Grip }> = {
  '':     { E:[0,2,2,1,0,0],          A:[null,0,2,2,2,0] },
  'm':    { E:[0,2,2,0,0,0],          A:[null,0,2,2,1,0] },
  'sus2': {                           A:[null,0,2,2,0,0] },
  'sus4': { E:[0,2,2,2,0,0],          A:[null,0,2,2,3,0] },
  '6':    { E:[0,null,-1,1,0,null],   A:[null,0,2,2,2,2] },
  'm6':   { E:[0,null,-1,0,0,null],   A:[null,0,2,2,1,2] },
  '7':    { E:[0,2,0,1,0,0],          A:[null,0,2,0,2,0] },
  'maj7': { E:[0,null,1,1,0,null],    A:[null,0,2,1,2,0] },
  'm7':   { E:[0,2,0,0,0,0],          A:[null,0,2,0,1,0] },
  'm7♭5': { E:[0,null,0,0,-1,null],   A:[null,0,1,0,1,null] },
  'dim':  {                           A:[null,0,1,2,1,null] },
  'dim7': { E:[0,null,-1,0,-1,null],  A:[null,0,1,-1,1,null] },
  'aug':  {                           A:[null,0,3,2,2,1] },
  'add9': { E:[0,null,2,1,0,2],       A:[null,0,-1,-3,0,null] },
  '9':    { E:[0,2,0,1,0,2],          A:[null,0,-1,0,0,0] },
  'maj9': {                           A:[null,0,-1,1,0,null] },
  'm9':   { E:[0,2,0,0,0,2],          A:[null,0,-2,0,0,null] },
  '11':   {                           A:[null,0,0,0,0,0] },
  '13':   { E:[0,null,0,1,2,null],    A:[null,0,null,0,2,2] },
  '7♭9':  { E:[0,null,0,1,0,1],       A:[null,0,-1,0,-1,null] },
  '7♯9':  {                           A:[null,0,-1,0,1,null] },
};
const STD_LOW6 = [4,9,2,7,11,4];        // string6..string1 pitch classes (low->high)
/* curated open-position shapes (low6 -> high1; null = muted). Keyed pc_quality. */
const OPEN_OVERRIDES: Record<string, Grip> = {
  '0_':[null,3,2,0,1,0], '9_':[null,0,2,2,2,0], '7_':[3,2,0,0,0,3], '4_':[0,2,2,1,0,0], '2_':[null,null,0,2,3,2],
  '9_m':[null,0,2,2,1,0], '4_m':[0,2,2,0,0,0], '2_m':[null,null,0,2,3,1],
  '9_7':[null,0,2,0,2,0], '11_7':[null,2,1,2,0,2], '0_7':[null,3,2,3,1,0], '2_7':[null,null,0,2,1,2], '4_7':[0,2,0,1,0,0], '7_7':[3,2,0,0,0,1],
  '0_maj7':[null,3,2,0,0,0], '9_maj7':[null,0,2,1,2,0], '2_maj7':[null,null,0,2,2,2], '4_maj7':[0,2,1,1,0,0], '5_maj7':[null,null,3,2,1,0], '7_maj7':[3,2,0,0,0,2],
  '9_m7':[null,0,2,0,1,0], '2_m7':[null,null,0,2,1,1], '4_m7':[0,2,0,0,0,0],
  '2_sus2':[null,null,0,2,3,0], '9_sus2':[null,0,2,2,0,0],
  '2_sus4':[null,null,0,2,3,3], '9_sus4':[null,0,2,2,3,0], '4_sus4':[0,2,2,2,0,0],
  '0_add9':[null,3,2,0,3,0], '7_add9':[3,null,0,2,0,3],
  '4_9':[0,2,0,1,0,2], '4_m9':[0,2,0,0,0,2],
};
/* MIDI of each string at fret 0, string6 -> string1 (standard tuning). The chord
   diagrams are an explicit standard-tuning reference, so card playback is voiced
   from here regardless of the board's current (possibly alternate) tuning. */
export const STD_LOW6_MIDI = [40,45,50,55,59,64];   // E2 A2 D3 G3 B3 E4
export function voicingMidi(v: { frets: Grip }): number[] { const out: number[]=[]; v.frets.forEach((fr,s)=>{ if(fr!=null) out.push(STD_LOW6_MIDI[s]+fr); }); return out; }  // low -> high

/* The voicing set for a chord: the open shape where one exists, plus the E- and A-shape
   barres, deduped by fret array; qualities with no template get one computed voicing.
   Rendering and Listen/Loop both read THIS list, so they always agree. */
export function chordVoicings(rootPc: number, short: string, ivs: number[]): Voicing[] {
  const out: Voicing[]=[], seen: Record<string, number>={};
  const add=(frets: Grip | null | undefined, barre: number, shape: string, generated?: boolean)=>{
    if(!frets) return;
    const key=frets.map(f=>f==null?'x':f).join(',');
    if(seen[key]) return; seen[key]=1;
    out.push({frets:frets.slice(), barre, shape, generated:!!generated});
  };
  const ov=OPEN_OVERRIDES[rootPc+'_'+short];
  if(ov) add(ov, 0, 'open', false);
  const tmpl=CHORD_SHAPES[short];
  if(tmpl){
    // the root's fret on its string; a grip with a finger behind the root moves up an
    // octave when that finger would fall off the nut (so fret 0 is always a true open shape)
    const place=(offs: Grip, rootFret: number, letter: string)=>{
      const lo=Math.min(...offs.filter((o): o is number => o!=null));
      const fr = rootFret+lo<0 ? rootFret+12 : rootFret;
      const frets=offs.map(o=>o==null?null:fr+o);
      add(frets, fr, fr===0?'open':letter, false);   // named by the root's fret, as a barre is
    };
    if(tmpl.E) place(tmpl.E, mod(rootPc-4,12), 'E');
    if(tmpl.A) place(tmpl.A, mod(rootPc-9,12), 'A');
  }
  if(out.length===0){ const g=genVoicing(rootPc, ivs); if(g) add(g.frets, g.barre, 'computed', true); }
  // Add movable shapes found up the neck so the card shows several positions — triads
  // and sevenths only; extended chords have no neat movable form.
  if(new Set(ivs.map(i=>mod(rootPc+i,12))).size<=4){
    for(const v of upNeckVoicings(rootPc, ivs)){
      if(out.length>=MAX_VOICINGS) break;
      add(v.frets, v.barre, v.shape, true);
    }
  }
  out.sort((a,b)=> (a.shape==='open'?-1:b.shape==='open'?1:0) || (a.barre-b.barre) );
  return out;
}
/* The grips a run of chords is strummed with (the progression, the Rhythm guitar drill
   over one, the key's cadence): the first chord takes its first card, and each next chord
   the card nearest where the hand already is, so I–V–vi–IV stays in open position and a
   ii–V–I in B♭ doesn't leap between the nut and the 8th fret. Real MIDI, low → high. */
function voicingCentre(v: { frets: Grip }): number { const f=v.frets.filter((x): x is number => x!=null); return f.reduce((a,b)=>a+b,0)/Math.max(1,f.length); }
export function gripsFor(steps: { pc: number; qi: number }[]): number[][] {
  let prev: Voicing | null=null;
  return steps.map(st=>{
    const q=QUALITIES[st.qi], list=chordVoicings(st.pc, q.short, q.iv);
    if(!list.length) return q.iv.map(iv=>48+st.pc+iv);
    let v=list[0];
    if(prev){
      const c=voicingCentre(prev); let bd=Infinity;
      // a card further down the list costs a little, so ties keep the plainer grip
      list.forEach((x,i)=>{ const d=Math.abs(voicingCentre(x)-c)+i*0.25; if(d<bd){ bd=d; v=x; } });
    }
    prev=v;
    return voicingMidi(v);
  });
}
/* The voicing the transport should sound: the selected card (clamped). Returns
   real MIDI (low->high) plus the pitch classes to light on the board. */
export function currentChordVoicing(): { midis: number[]; pcs: number[]; list: Voicing[]; idx: number } {
  const q=QUALITIES[chQual];
  const list=chordVoicings(chRoot, q.short, q.iv);
  if(!list.length){                                   // safety net: stacked from the root
    const base=48+chRoot, midis=q.iv.map(iv=>base+iv);
    return {midis, pcs:[...new Set(midis.map(m=>mod(m,12)))], list, idx:0};
  }
  const idx=Math.max(0, Math.min(chVoicing, list.length-1));
  const midis=voicingMidi(list[idx]);
  return {midis, pcs:[...new Set(midis.map(m=>mod(m,12)))], list, idx};
}
/* The selected shape card on the neck: its cells ("si_fret", board rows run high → low)
   and its fret window. The cards are a standard-tuning reference, so on any other
   tuning their frets would mark the wrong notes — null there. */
function shapeOnNeck(): { cells: Set<string>; win: [number, number] } | null {
  if(OPEN_MIDI.join()!==STD_LOW6_MIDI.slice().reverse().join()) return null;
  const {list, idx}=currentChordVoicing(), v=list[idx]; if(!v) return null;
  const cells=new Set<string>(), played: number[]=[];
  v.frets.forEach((fr,li)=>{ if(fr!=null){ cells.add((5-li)+'_'+fr); played.push(fr); } });
  return played.length ? {cells, win:[Math.min(...played), Math.max(...played)]} : null;
}
/* One 4-fret window [base, base+3]: on each string the lowest fret that is a chord
   tone, then leading strings muted until the bass is the root. Returns the frets
   (low6→high1) with coverage stats, or null when no root reaches the bass. */
/** one 4-fret window of scanWindow: the grip, the pitch classes it covers, how many
    strings sound, and the fretted (non-open) frets with their spread */
interface ScanWin { frets: Grip; cov: Set<number>; count: number; span: number[]; width: number }
function scanWindow(base: number, need: number[], rootPc: number): ScanWin | null {
  const frets: Grip=[];                                   // index 0..5 = string6..string1 (low->high)
  for(let s=0;s<6;s++){
    const openPc=mod(STD_LOW6[s],12); let chosen: number | null=null;
    for(let f=Math.max(0,base); f<=base+3; f++){ if(need.includes(mod(openPc+f,12))){ chosen=f; break; } }
    frets.push(chosen);
  }
  // mute leading strings until the bass note is the root
  let lo=0; while(lo<6 && (frets[lo]==null || mod(STD_LOW6[lo]+frets[lo]!,12)!==rootPc)){ frets[lo]=null; lo++; }
  if(lo>=6) return null;                             // no root in the bass within this window
  const cov=new Set<number>(); let count=0; const span: number[]=[];
  for(let s=0;s<6;s++){ const fr=frets[s]; if(fr!=null){ cov.add(mod(STD_LOW6[s]+fr,12)); count++; if(fr>0) span.push(fr); } }
  const width=span.length?Math.max(...span)-Math.min(...span):0;
  return {frets, cov, count, span, width};
}
/* For qualities with no curated shape: the best window by coverage, string count,
   compactness and low position. Every note is a chord tone by construction. */
/* What a voicing loses by leaving a tone out: the 5th is the one guitarists drop first,
   then the 9th under a 13th; the 3rd, the 7th and the top extension name the chord. */
function omitCost(iv: number, ivs: number[]): number {
  if(iv===7) return 20;
  if(iv===14 && ivs.includes(21)) return 40;
  return 100;
}
function genVoicing(rootPc: number, ivs: number[]): { frets: Grip; barre: number; generated: boolean } | null {
  const need=[...new Set(ivs.map(i=>mod(rootPc+i,12)))];
  let best: { frets: Grip; base: number } | null=null, bestScore=-1e9;
  for(let base=0; base<=12; base++){
    const w=scanWindow(base, need, rootPc);
    if(!w || w.count<3 || w.width>4) continue;        // no root-in-bass / too thin / too wide
    const missing=ivs.reduce((n,iv)=>n+(w.cov.has(mod(rootPc+iv,12)) ? 0 : omitCost(iv, ivs)), 0);
    const score=-missing + w.count*8 - base*1.5 - w.width*2;
    if(score>bestScore){ bestScore=score; best={frets:w.frets.slice(), base}; }
  }
  if(!best) return null;
  const played=best.frets.filter((x): x is number => x!=null&&x>0);
  return {frets:best.frets, barre:played.length?Math.min(...played):0, generated:true};
}
/* Most shape cards for one chord; also keeps the saved card index in range. */
const MAX_VOICINGS = 6;
/* Cards shown before "More shapes". */
const CHORD_SHAPES_COLLAPSED = 3;
/* Full, playable shapes up the neck (root in the bass, every chord tone, ≥4 strings,
   ≤3-fret span), low position first; the caller dedupes against the curated ones. */
function upNeckVoicings(rootPc: number, ivs: number[]): Voicing[] {
  const need=[...new Set(ivs.map(i=>mod(rootPc+i,12)))];
  const out: Voicing[]=[], seen: Record<string, number>={};
  for(let base=0; base<=9; base++){
    const w=scanWindow(base, need, rootPc);
    if(!w || w.count<4) continue;                        // no root-in-bass / a full-sounding shape, not a thin grip
    if(need.some(pc=>!w.cov.has(pc))) continue;          // every chord tone present
    if(w.width>3) continue;                              // comfortably inside a 4-fret box
    const key=w.frets.map(f=>f==null?'x':f).join(',');
    if(seen[key]) continue; seen[key]=1;
    out.push({frets:w.frets.slice(), barre:w.span.length?Math.min(...w.span):0, shape:'pos', generated:true});
  }
  return out.sort((a,b)=>a.barre-b.barre);
}
/* One chord-box SVG; funcMap colours each dot by its role, like the fretboard. */
export function chordBoxSVG(v: Voicing, funcMap: Record<number, string>): string {
  const frets=v.frets;                      // low6 .. high1
  const {svg, x, y, gh, baseFret, rows, padTop}=fretGrid(frets, 6, {W:120,H:140,padX:16,padTop:26,padBot:18,span:4,posDX:9});
  let s=svg;
  const fing=chordFingers(frets);
  frets.forEach((fr: number | null, li: number)=>{
    const sx=x(li);                          // low E at left
    const stringPc=mod(STD_LOW6[li],12);
    if(fr===null){ s+=`<text class="cd-mark" x="${sx}" y="${padTop-9}" text-anchor="middle">×</text>`; return; }
    if(fr===0){ s+=`<text class="cd-mark" x="${sx}" y="${padTop-9}" text-anchor="middle">○</text>`; return; }
    const r=fr-baseFret; if(r<0||r>=rows) return;
    const cy=y(r)+gh/2;
    const notePc=mod(stringPc+fr,12);
    const cls=funcMap[notePc] || 'd-fifth';
    const midi=STD_LOW6_MIDI[li]+fr;
    s+=`<circle class="cd-dot ${cls}" data-midi="${midi}" cx="${sx}" cy="${cy}" r="7.5"/>`;
    if(fing[li]) s+=`<text class="cd-fing" x="${sx}" y="${cy}" text-anchor="middle">${fing[li]}</text>`;
  });
  s+=`</svg>`; return s;
}
function voicingCaption(v: Voicing): string {
  if(v.shape==='pos') return `${t('cd_pos')} · ${t('cd_fret')} ${v.barre}`;
  if(v.generated) return v.barre>0 ? `${t('cd_calc')} · ${t('cd_barre')} ${v.barre}` : t('cd_calc');
  if(v.shape==='open') return t('cd_open');
  const name = v.shape==='E' ? t('cd_eshape') : v.shape==='A' ? t('cd_ashape') : t('cd_barre');
  const tail = tuningIdx!==0 ? ` · ${t('cd_std')}` : '';
  return `${name} · ${t('cd_fret')} ${v.barre}${tail}`;
}
export function renderChordDiagram(): void {
  const cont=document.getElementById('ch-diagram')!;
  const q=QUALITIES[chQual], short=q.short;
  const funcMap: Record<number, string>={}; q.iv.forEach((iv,i)=>{ funcMap[mod(chRoot+iv,12)]=labClass(q.lab[i]); });
  const list=chordVoicings(chRoot, short, q.iv);
  if(!list.length){ cont.innerHTML=`<div class="chordbox"><div class="cb-name">${noteTxt(chLbl)}${short}</div><div class="cb-cap">${t('cd_na')}</div></div>`; return; }
  if(chVoicing>list.length-1) chVoicing=0;             // clamp after a quality change
  // A few shapes by default; "More shapes" reveals the rest — but the selected shape
  // always shows, or its highlight would vanish while Listen / Loop still use it.
  const collapsed = !chShapesExpanded && list.length>CHORD_SHAPES_COLLAPSED && chVoicing<CHORD_SHAPES_COLLAPSED;
  cont.innerHTML = list.map((v,i)=>{
    const hide = collapsed && i>=CHORD_SHAPES_COLLAPSED;
    return `<button type="button" class="chordbox${i===chVoicing?' sel':''}" data-v="${i}" aria-pressed="${i===chVoicing}"${hide?' hidden':''}>`+
      `<div class="cb-name">${noteTxt(chLbl)}${short}</div>${chordBoxSVG(v, funcMap)}`+
      `<div class="cb-cap">${voicingCaption(v)}</div>${i===chVoicing?`<div class="cb-plays">${t('cd_plays')}</div>`:''}</button>`;
  }).join('');
  const more=document.getElementById('cd-more');
  if(more){
    // hidden when there's no tail, or when a tail shape is selected (forced visible above)
    if(list.length<=CHORD_SHAPES_COLLAPSED || chVoicing>=CHORD_SHAPES_COLLAPSED){ more.hidden=true; }
    else { more.hidden=false; more.textContent = chShapesExpanded ? t('cd_less') : `${t('cd_more')} (${list.length-CHORD_SHAPES_COLLAPSED})`; more.setAttribute('aria-expanded', String(chShapesExpanded)); }
  }
}

