/* ===================== SCALES ===================== */
import { lang, t } from '../core/03-i18n.ts';
import {
  FLAT_MAP, LET_PC, NOTES, OPEN_MIDI, mod, noteAscii, noteTxt, rootParts, spellNote,
} from '../core/04-constants.ts';
import { isBoardMode, makeDot, paintBoard, scaleLegendHTML, segButtons } from '../board/07-render-shared.ts';
import {
  QUALITIES, assignChLbl, assignKeyLbl, chLbl, chQual, chRoot, gMode, keyLbl, keyRoot, labClass,
} from './08-chords.ts';
import { TRI_TO_QUAL } from './09-triads.ts';
import { MAJ_IV, MIN_IV, assignNtRoot, ntRoot } from './11-notes-circle-lang.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { drillKeyChanged } from '../practice/13-drill-registry.ts';
import { renderStrip } from '../ui/15-0-strip.ts';
import { renderActiveContext } from '../ui/15-1-context.ts';

const SDEG=['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7'];
/* A scale's own name for an interval: six semitones are a raised fourth in a scale that
   has a fifth but no perfect fourth (Lydian's ♯4), and a ♭5 everywhere else (Locrian, the
   blues note). */
function scDeg(iv: number, ivs: number[]): string { return (iv===6 && ivs.includes(7) && !ivs.includes(5)) ? '♯4' : SDEG[iv]; }
/* the letter degree of each interval in a 5- or 6-note scale, so a pentatonic or the
   blues scale is spelled like the key it comes from (C minor pentatonic: E♭ and B♭, not
   D♯ and A♯; the blues note is the ♭5) */
export const GAP_DEG: Record<number, number>={0:1,1:2,2:2,3:3,4:3,5:4,6:5,7:5,8:6,9:6,10:7,11:7};
/* Never reorder: scIdx is saved. `grp` is the key sheet's tier (the common keys, then
   "more"); `kn` is the short form the key chip reads ("A minor"). */
/* `parent`, on a mode of harmonic or melodic minor: the scale it comes from (`si`), that
   scale's tonic `off` semitones up on letter `deg`, and the major its key signature is
   written in, `sigOff` semitones up on letter `sigDeg` */
interface ScaleParent { si: number; off: number; deg: number; sigOff: number; sigDeg: number }
interface Scale { iv: number[]; en: string; uk: string; grp: 'basic' | 'mode'; kn: { en: string; uk: string }; parent?: ScaleParent }
export const SCALES: Scale[]=[
  {iv:[0,2,4,5,7,9,11],en:'Major (Ionian)',uk:'Мажор (іонійський)',             grp:'basic', kn:{en:'major',uk:'мажор'}},
  {iv:[0,2,3,5,7,9,10],en:'Dorian',uk:'Дорійський',                             grp:'mode',  kn:{en:'Dorian',uk:'дорійський'}},
  {iv:[0,1,3,5,7,8,10],en:'Phrygian',uk:'Фригійський',                          grp:'mode',  kn:{en:'Phrygian',uk:'фригійський'}},
  {iv:[0,2,4,6,7,9,11],en:'Lydian',uk:'Лідійський',                             grp:'mode',  kn:{en:'Lydian',uk:'лідійський'}},
  {iv:[0,2,4,5,7,9,10],en:'Mixolydian',uk:'Міксолідійський',                    grp:'mode',  kn:{en:'Mixolydian',uk:'міксолідійський'}},
  {iv:[0,2,3,5,7,8,10],en:'Aeolian (natural minor)',uk:'Еолійський (нат. мінор)', grp:'basic', kn:{en:'minor',uk:'мінор'}},
  {iv:[0,1,3,5,6,8,10],en:'Locrian',uk:'Локрійський',                           grp:'mode',  kn:{en:'Locrian',uk:'локрійський'}},
  {iv:[0,3,5,7,10],en:'Minor pentatonic',uk:'Мінорна пентатоніка',              grp:'basic', kn:{en:'minor pent.',uk:'мін. пентатоніка'}},
  {iv:[0,2,4,7,9],en:'Major pentatonic',uk:'Мажорна пентатоніка',               grp:'basic', kn:{en:'major pent.',uk:'маж. пентатоніка'}},
  {iv:[0,3,5,6,7,10],en:'Blues (minor)',uk:'Блюзова (мінорна)',                 grp:'basic', kn:{en:'blues',uk:'блюз'}},
  {iv:[0,2,3,5,7,8,11],en:'Harmonic minor',uk:'Гармонічний мінор',              grp:'mode',  kn:{en:'harmonic minor',uk:'гарм. мінор'}},
  {iv:[0,2,3,5,7,9,11],en:'Melodic minor',uk:'Мелодичний мінор',                grp:'mode',  kn:{en:'melodic minor',uk:'мел. мінор'}},
  // appended, so saved indices keep their meaning
  {iv:[0,1,4,5,7,8,10],en:'Phrygian dominant',uk:'Фригійський домінантовий',      grp:'mode',  kn:{en:'Phrygian dominant',uk:'фриг. домінантовий'},
   parent:{ si:10, off:5, deg:4, sigOff:8, sigDeg:6 }},
  {iv:[0,2,4,6,7,9,10],en:'Lydian dominant',uk:'Лідійський домінантовий',         grp:'mode',  kn:{en:'Lydian dominant',uk:'лід. домінантовий'},
   parent:{ si:11, off:7, deg:5, sigOff:10, sigDeg:7 }},
];
export function sName(s: { en: string; uk: string }): string { return lang==='en'?s.en:s.uk; }
export function sKeyName(s: Scale): string { return lang==='en'?s.kn.en:s.kn.uk; }
/* mode family: a major third puts a scale on the circle's major ring, a minor third
   on the minor ring */
export function isMajorFamily(i: number): boolean { return SCALES[i].iv.includes(4); }
/* indices of the scales (rooted at rootPc) that contain every chord tone — what you
   can play over that chord */
export function scalesOverChord(rootPc: number, chordPcs: number[]): number[] {
  const need=chordPcs.map(pc=>mod(pc,12));
  const out: number[]=[];
  SCALES.forEach((s,i)=>{
    const sp=new Set(s.iv.map(iv=>mod(rootPc+iv,12)));
    if(need.every(pc=>sp.has(pc))) out.push(i);
  });
  return out;
}
/* a diatonic triad's intervals → the Harmony chord-quality index, so a scale chord or
   the circle's tonic can open in Chord tones; a non-tertian triad ('?') reads as major */
export function triadQi(iv: number[]): number {
  const t3=iv[1], t5=iv[2];
  const tri = (t3===3&&t5===6) ? 2 : (t3===4&&t5===8) ? 3 : (t3===3) ? 1 : 0;
  return TRI_TO_QUAL[tri];
}
export const MODE_OFF: Record<number, number>={1:2,2:4,3:5,4:7,5:9,6:11};
/* the seven notes a key is written in: its own, or for a 5- or 6-note scale its family's
   (major or natural minor) */
function keySeven(si: number): number[] { const s=SCALES[si].iv; return s.length===7 ? s : (isMajorFamily(si) ? MAJ_IV : MIN_IV); }
/* accidentals the key needs when its tonic is spelled `lbl` (a double sharp counts two) */
function keyAccidentals(pc: number, si: number, lbl: string): number {
  const {li, acc}=rootParts(lbl);
  if(li<0 || mod(LET_PC[li]+acc,12)!==pc) return Infinity;
  return keySeven(si).reduce((n,iv,d)=>{ let a=mod(pc+iv-LET_PC[(li+d)%7],12); if(a>6) a-=12; return n+Math.abs(a); }, 0);
}
/* The tonic's name for a key: of its spellings, the one written with fewer accidentals,
   as musicians write it (C♯ major is D♭ major, A♭ minor is G♯ minor); on a tie (F♯ / G♭,
   D♯ minor / E♭ minor) the one picked stays. ASCII, like every label in data. */
export function keySpell(pc: number, si: number, lbl: string): string {
  const names=[NOTES[pc]]; if(FLAT_MAP[pc]) names.push(FLAT_MAP[pc]);
  const keep=names.includes(lbl) ? lbl : names[0];
  let best=keep, bestN=keyAccidentals(pc, si, keep);
  names.forEach(n=>{ const k=keyAccidentals(pc, si, n); if(k<bestN){ best=n; bestN=k; } });
  return best;
}
/* the major key a mode shares its notes with, spelled from the mode's own letters
   (C Dorian → B♭ major, never A♯): its tonic is the mode's (8 − mode)th degree */
export function parentMajorLbl(): string {
  const off=MODE_OFF[scIdx]; if(off===undefined) return keyLbl;
  return noteAscii(spellNote(keyLbl, mod(keyRoot-off,12), 8-scIdx));
}
const BOX_OFFSETS=[0,3,5,7,10];
/* CAGED: positions 1..5 land on the E·D·C·A·G shapes up the neck. Exact only for the
   major scale — modes anchor the boxes to the mode root, not the parent major — so
   the letters show for Ionian only (isCAGEDScale). */
export const CAGED_BY_POS=['E','D','C','A','G'];
export function isCAGEDScale(): boolean { return scIdx===0; }
function cagedShapeName(letter: string): string { return lang==='en' ? letter+'-shape' : 'форма '+letter; }
export let scIdx=5, scPos=0;
export function assignScIdx(v: typeof scIdx): void { scIdx=v; }
export function assignScPos(v: typeof scPos): void { scPos=v; }
export let scView: 'scale' | 'notes'='scale';   // Scales sub-view: 'scale' | 'notes'
export function assignScView(v: typeof scView): void { scView=v; }
export let scShowChord=false;   // the strip's chord over the scale; UI-only, not saved
export function assignScShowChord(v: typeof scShowChord): void { scShowChord=v; }
/* Colour the 1·3·5·7 skeleton with the interval colours and leave 2·4·6 neutral. The
   fifth is iv 7, or iv 6 only when there is no perfect fifth (Locrian, blues); Lydian's
   ♯4 and any ♭6 stay passing tones. */
export function scClass(iv: number, ivs: number[]): string {
  if(iv===0) return 'd-root';
  if(iv===3||iv===4) return 'd-third';
  if(iv===7 || (iv===6 && !ivs.includes(7))) return 'd-fifth';
  if(iv===10||iv===11) return 'd-sev';
  return 'd-other';
}
export function boxWindow(pos: number): [number, number] | null { if(!pos) return null; const anchor=(keyRoot-4+12)%12; const start=anchor+BOX_OFFSETS[pos-1]; return [start, start+4]; }
function renderScChordBtn(): void {
  const b=document.getElementById('sc-chord'); if(!b) return;
  b.textContent=t('sc_show_chord').replace('{ch}', noteTxt(chLbl)+QUALITIES[chQual].short);
  b.classList.toggle('active', scShowChord); b.setAttribute('aria-pressed', scShowChord?'true':'false');
}
export function renderScales(): void {
  const s=SCALES[scIdx];
  const seven = s.iv.length===7;
  const map: Record<number, number>={}, deg: Record<number, number>={}; s.iv.forEach((iv,di)=>{ const pc=(keyRoot+iv)%12; map[pc]=iv; deg[pc]=seven ? di+1 : GAP_DEG[iv]; });
  const scName = (pc: number) => spellNote(keyLbl, pc, deg[pc]);
  // panel content (info + diatonic)
  const notes=s.iv.map(iv=>scName((keyRoot+iv)%12)).join(' – ');
  const degs=s.iv.map(iv=>scDeg(iv, s.iv)).join(' ');
  let html=`<div class="big">${noteTxt(keyLbl)} ${sName(s)}: ${notes}</div><div class="sub">${t('degrees_word')}: ${degs}</div>`;
  if(MODE_OFF[scIdx]!==undefined) html+=`<div class="sub">${t('samenotes')} ${noteTxt(parentMajorLbl())} ${t('major_word')} ${t('mode_tail')}</div>`;
  if(isCAGEDScale() && scPos>0){ const letter=CAGED_BY_POS[scPos-1]; html+=`<div class="sub">CAGED · ${cagedShapeName(letter)} — ${t('caged_desc')}</div>`; }
  document.getElementById('sc-info')!.innerHTML=html;
  renderScChordBtn();
  // the shared board, only in the Scale view
  if(isBoardMode('scale')){
    const win=boxWindow(scPos);
    // the chord over the scale: its tones in their chord colours — one outside the scale
    // too, spelled from the chord — and the rest of the scale dimmed
    const q=QUALITIES[chQual];
    let chMap: Record<number, number> | null=null; if(scShowChord){ chMap={}; q.iv.forEach((iv,i)=>{ chMap![mod(chRoot+iv,12)]=i; }); }
    paintBoard((pc: number, si: number, f: number)=>{
      const inSc=map[pc]!==undefined, inCh=!!chMap && chMap[pc]!==undefined;
      if(!inSc && !inCh) return null;
      if(win && (f<win[0]||f>win[1])) return null;
      const cls = !chMap ? scClass(map[pc], s.iv) : inCh ? labClass(q.lab[chMap[pc]]) : 'd-dim';
      const lbl = gMode==='names' ? (inSc ? scName(pc) : spellNote(chLbl, pc, q.deg[chMap![pc]])) : scDeg(mod(pc-keyRoot,12), s.iv);
      return makeDot(cls, lbl, OPEN_MIDI[si]+f);
    }, scaleLegendHTML(), '', win);
  }
}
/* The key sheet's scale picker: the common keys, the modes behind "more" — which opens
   by itself when the key is in it, like the chord-quality picker. UI-only, not saved. */
export let scFamsAdv=false;
export function assignScFamsAdv(v: typeof scFamsAdv): void { scFamsAdv=v; }
export function buildScFams(): void {
  const c=document.getElementById('sc-fams'); if(!c) return;
  const adv = scFamsAdv || SCALES[scIdx].grp!=='basic';
  const grp=(g: Scale['grp'])=>'<div class="group">'+SCALES.map((s,i)=>s.grp!==g ? '' :
    `<button type="button" class="btn${i===scIdx?' active':''}" data-sc="${i}" aria-pressed="${i===scIdx}">${sName(s)}</button>`).join('')+'</div>';
  c.innerHTML = grp('basic') + (adv ? grp('mode') : '');
  const tog=document.getElementById('sc-fams-toggle');
  if(tog){ tog.setAttribute('aria-expanded', adv?'true':'false'); tog.textContent=(adv?t('qual_less')+' ▴':t('qual_more')+' ▾'); }
}
/* The key's scale moves, the root stays — and so does the chord: a mode change is not
   a new tonic. */
export function setScale(i: number): void {
  if(!SCALES[i]) return;
  scIdx=i;
  // the same tonic may read better under the new scale (C♯ minor, but D♭ major)
  const nl=keySpell(keyRoot, i, keyLbl);
  if(nl!==keyLbl){ if(chRoot===keyRoot && chLbl===keyLbl) assignChLbl(nl); if(ntRoot===keyLbl) assignNtRoot(nl); assignKeyLbl(nl); }
  renderActiveContext(); renderStrip(); drillKeyChanged();
  saveState();
}
export function buildScPos(): void {
  const caged=isCAGEDScale();
  const items=[t('pos_all'),'1','2','3','4','5'].map((lab,i)=>{
    if(caged && i>=1){ const letter=CAGED_BY_POS[i-1]; const title=t('lbl_pos')+' '+i+' · '+cagedShapeName(letter); return {label:letter, title, aria:title}; }
    return {label:lab, aria:lab};
  });
  segButtons('sc-pos', items, scPos, (i: number)=>{ scPos=i; buildScPos(); renderScales(); saveState(); });
}

