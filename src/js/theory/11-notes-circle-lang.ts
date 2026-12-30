/* ===================== ALL NOTES ===================== */
import { I18N, lang, t } from '../core/03-i18n.ts';
import {
  ENHARM, FLAT_ROOTS, NOTES, OPEN_MIDI, ROOTS, mod, noteAscii, noteTxt, spellNote,
} from '../core/04-constants.ts';
import {
  buildSeqPresets, renderSeq, setBackingToggle, setBandLabels, setMetroLabel, setSeqTransport,
} from '../audio/06-backing.ts';
import { isBoardMode, makeDot, notesLegendHTML, paintBoard } from '../board/07-render-shared.ts';
import { QUALITIES, buildArpPos, chQual, chRoot, gMode, keyLbl, keyRoot } from './08-chords.ts';
import { buildTrInvs, buildTrSets } from './09-triads.ts';
import {
  MODE_OFF, SCALES, buildScPos, isMajorFamily, parentMajorLbl, sKeyName, scIdx, scView,
} from './10-scales.ts';
import { buildToolbar } from '../state/12-toolbar-state.ts';
import { applyDrillCtx, refreshDrillsLang } from '../practice/13-drill-registry.ts';
import { calRefreshLang } from '../practice/14-calibration.ts';
import { micRefreshLang } from '../practice/14-mic-tuner.ts';
import { renderStrip } from '../ui/15-0-strip.ts';
import { hView, renderPractice, setHView, setScView } from '../ui/15-1-context.ts';
import { applyNtFilter } from '../ui/15-2-panels.ts';
import { applyAudioAvailability } from '../ui/15-4-play.ts';
import { renderChangelog } from '../ui/15-6-modals.ts';
import { paintNeckFocus } from '../ui/15-9-focus.ts';

export const NAT=['C','D','E','F','G','A','B'], SHARP=['C#','D#','F#','G#','A#'], FLAT=['Db','Eb','Gb','Ab','Bb'];
export let ntFilter='all', ntRoot='';
export function assignNtFilter(v: typeof ntFilter): void { ntFilter=v; }
export function assignNtRoot(v: typeof ntRoot): void { ntRoot=v; }
function ntMatch(note: string){ if(!ntRoot) return false; if(note===ntRoot) return true; if(ENHARM[note]===ntRoot) return true; const rev=Object.entries(ENHARM).find(([,v])=>v===ntRoot); return rev && rev[0]===note; }
export function renderNotes(): void {
  if(!isBoardMode('notes')) return;
  paintBoard((pc: number, si: number, f: number)=>{
    const note=NOTES[pc], sharp=note.includes('#'), root=ntMatch(note);
    if(ntFilter==='nat' && sharp && !root) return null;
    let label=note; if(root && ENHARM[note] && FLAT.includes(ntRoot)) label=ENHARM[note];
    return makeDot(root?'d-root':(sharp?'d-sharp':'d-natural'), noteTxt(label), OPEN_MIDI[si]+f);
  }, notesLegendHTML(), '');
}

/* ===================== CIRCLE OF FIFTHS ===================== */
/** one position on the circle: its major key and relative minor, with pitch classes and
    the major key's signature (+ sharps, − flats); `enh` names an enharmonic pair */
interface CofKey { i: number; maj: string; majPc: number; sig: number; min: string; minPc: number; enh?: string }
export const COF: CofKey[]=[
  {i:0,  maj:'C',  majPc:0,  sig:0,  min:'Am',  minPc:9},
  {i:1,  maj:'G',  majPc:7,  sig:1,  min:'Em',  minPc:4},
  {i:2,  maj:'D',  majPc:2,  sig:2,  min:'Bm',  minPc:11},
  {i:3,  maj:'A',  majPc:9,  sig:3,  min:'F♯m', minPc:6},
  {i:4,  maj:'E',  majPc:4,  sig:4,  min:'C♯m', minPc:1},
  {i:5,  maj:'B',  majPc:11, sig:5,  min:'G♯m', minPc:8},
  {i:6,  maj:'G♭', majPc:6,  sig:6,  min:'E♭m', minPc:3, enh:'F♯ / G♭'},
  {i:7,  maj:'D♭', majPc:1,  sig:-5, min:'B♭m', minPc:10},
  {i:8,  maj:'A♭', majPc:8,  sig:-4, min:'Fm',  minPc:5},
  {i:9,  maj:'E♭', majPc:3,  sig:-3, min:'Cm',  minPc:0},
  {i:10, maj:'B♭', majPc:10, sig:-2, min:'Gm',  minPc:7},
  {i:11, maj:'F',  majPc:5,  sig:-1, min:'Dm',  minPc:2},
];
const SHARP_ORDER=['F','C','G','D','A','E','B'], FLAT_ORDER=['B','E','A','D','G','C','F'];
export const MAJ_IV=[0,2,4,5,7,9,11], MIN_IV=[0,2,3,5,7,8,10];
/* a major key's signature by its spelled tonic: + sharps, − flats */
const KEY_SIG: Record<string, number>={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4,Db:-5,Gb:-6,Cb:-7};
function sigText(sig: number): string {
  if(sig===0) return t('cof_sig0');
  if(sig>0) return sig+' ♯ — '+SHARP_ORDER.slice(0,sig).map(x=>x+'♯').join(' ');
  const a=-sig; return a+' ♭ — '+FLAT_ORDER.slice(0,a).map(x=>x+'♭').join(' ');
}
/* The wheel is the key picker (the strip's key sheet) and shows the current key
   instead of keeping its own selection: the ring comes from the mode (major third →
   outer ring), the node from the root. Clicks go through setKey(); nothing here persists. The chord is marked on top of the key: a
   major- or minor-triad chord rings its node (ii in C rings Dm). */
export function ctxCofMinor(): boolean { return !isMajorFamily(scIdx); }
export function ctxCofSel(): number { const minor=ctxCofMinor(); const i=COF.findIndex(c=>(minor?c.minPc:c.majPc)===keyRoot); return i<0?0:i; }
export function pcToRootLabel(pc: number): string { const i=ROOTS.findIndex(r=> (FLAT_ROOTS[r]!==undefined?FLAT_ROOTS[r]:NOTES.indexOf(r))===pc ); return ROOTS[i]; }
export function activateRoot(container: Element, pc: number): void { [...container.children].forEach(b=>{ const on=+(b as HTMLElement).dataset.pc! ===pc; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on?'true':'false'); }); }
/* the ring the chord sits on, or null: unmarked when it is the key's own tonic chord
   (the key already shows it) or has no plain major/minor triad (sus, dim, aug, 11) */
function cofChordRing(): 'maj' | 'min' | null {
  const iv=QUALITIES[chQual].iv, ring = iv[2]!==7 ? null : iv[1]===4 ? 'maj' : iv[1]===3 ? 'min' : null;
  return (chRoot===keyRoot && ring===(ctxCofMinor()?'min':'maj')) ? null : ring;
}
let _cofArcKey='';
function cofXY(i: number, r: number): [number, number] { const a=(-90+i*30)*Math.PI/180; return [180+r*Math.cos(a), 180+r*Math.sin(a)]; }
export function renderCircle(): void {
  const cofSel=ctxCofSel(), cofMinor=ctxCofMinor();
  const RO=132, RI=85, rMaj=27, rMin=21, dom=(cofSel+1)%12, sub=(cofSel+11)%12, ring=cofChordRing();
  // the arc draws in on a new key only; a chord moving under the same key leaves it drawn
  const arcKey=keyRoot+':'+scIdx, still=arcKey===_cofArcKey; _cofArcKey=arcKey;
  let s=`<circle cx="180" cy="180" r="${RO}" fill="none" stroke="var(--border)" stroke-width="1"/><circle cx="180" cy="180" r="${RI}" fill="none" stroke="var(--border)" stroke-width="1"/>`;
  // an arc through subdominant → tonic → dominant, behind the nodes, animated on each
  // render so a key change reads as a visible relation
  const arcR=cofMinor?RI:RO;
  const [asx,asy]=cofXY(sub,arcR), [atx,aty]=cofXY(cofSel,arcR), [adx,ady]=cofXY(dom,arcR);
  s+=`<path class="cof-arc${still?' still':''}" d="M ${asx.toFixed(1)} ${asy.toFixed(1)} L ${atx.toFixed(1)} ${aty.toFixed(1)} L ${adx.toFixed(1)} ${ady.toFixed(1)}"/>`;
  /* The colours mean on the circle what they mean on the neck: the tonic is the root's
     green, V the fifth's blue. IV and the relative key carry no colour of their own,
     only a ring. */
  const MARK='var(--text-dim)';
  COF.forEach(c=>{
    const i=c.i;
    let mfill='var(--bg-panel-2)', mtext='var(--text)', nfill='var(--bg-panel)', ntext='var(--text-dim)';
    let mstroke='var(--border-strong)', mw=1.5, nstroke='var(--border)', nw=1.2;
    const role = i===cofSel ? ['var(--root)','#0e1408'] : i===dom ? ['var(--fifth)','#07203a'] : null;
    if(!cofMinor){
      if(role){ mfill=role[0]; mtext=role[1]; }
      if(i===sub){ mstroke=MARK; mw=2.5; }
      if(i===cofSel){ nstroke=MARK; nw=2.5; ntext='var(--text)'; }
    } else {
      if(role){ nfill=role[0]; ntext=role[1]; }
      if(i===sub){ nstroke=MARK; nw=2.5; ntext='var(--text)'; }
      if(i===cofSel){ mstroke=MARK; mw=2.5; }
    }
    const [mx,my]=cofXY(i,RO), [nx,ny]=cofXY(i,RI);
    const majCh=ring==='maj' && c.majPc===chRoot, minCh=ring==='min' && c.minPc===chRoot;
    s+=`<g class="cof-node${majCh?' cof-chord':''}" data-i="${i}" data-type="maj" tabindex="0" role="button" aria-label="${c.maj} ${t('major_word')}"><circle cx="${mx}" cy="${my}" r="${rMaj}" fill="${mfill}" stroke="${mstroke}" stroke-width="${mw}"/><text x="${mx}" y="${my}" text-anchor="middle" dominant-baseline="central" font-size="17" fill="${mtext}">${c.maj}</text></g>`;
    s+=`<g class="cof-node${minCh?' cof-chord':''}" data-i="${i}" data-type="min" tabindex="0" role="button" aria-label="${c.min}"><circle cx="${nx}" cy="${ny}" r="${rMin}" fill="${nfill}" stroke="${nstroke}" stroke-width="${nw}"/><text x="${nx}" y="${ny}" text-anchor="middle" dominant-baseline="central" font-size="12.5" fill="${ntext}">${c.min}</text></g>`;
  });
  document.getElementById('cof-svg')!.innerHTML=s;
  renderCofInfo();
}
/* The key panel: the key by its own name, the signature it is written in, its relative
   (for a mode, the major it shares its notes with) and its neighbours on the circle. The
   key's chords are the chord sheet's degree row (keyDegrees), not repeated here. */
export function renderCofInfo(): void {
  const cofMinor=ctxCofMinor();
  const off=MODE_OFF[scIdx], mode=off!==undefined && scIdx!==5;
  // the major the key is written in: a mode's parent, spelled from the key's own letters
  // (C Dorian → B♭, C♯ Dorian → B); any other scale (pentatonic, blues, harmonic or
  // melodic minor) its family's major or relative major
  // a mode of harmonic or melodic minor is written in its parent minor's signature
  const par=SCALES[scIdx].parent;
  const sigLbl = par ? noteAscii(spellNote(keyLbl, mod(keyRoot+par.sigOff,12), par.sigDeg))
    : off!==undefined ? parentMajorLbl()
    : cofMinor ? noteAscii(spellNote(keyLbl, mod(keyRoot+3,12), 3)) : keyLbl;
  const sig = KEY_SIG[sigLbl]!==undefined ? KEY_SIG[sigLbl] : COF.find(k=>k.majPc===mod(keyRoot-(off!==undefined?off:cofMinor?9:0),12))!.sig;
  const rel = par ? `${t('samenotes')} ${spellNote(keyLbl, mod(keyRoot+par.off,12), par.deg)} ${sKeyName(SCALES[par.si])} ${t('mode_tail')}`
    : mode ? `${t('samenotes')} ${noteTxt(sigLbl)} ${t('major_word')} ${t('mode_tail')}`
    : cofMinor ? `${t('cof_rel_major')}: ${noteTxt(sigLbl)} ${t('major_word')}`
    : `${t('cof_rel_minor')}: ${spellNote(keyLbl, mod(keyRoot+9,12), 6)}m`;
  // the neighbours on the circle: its IV and V, on the key's own ring, spelled in the key
  const ring=cofMinor?'m':'';
  const subL=spellNote(keyLbl, mod(keyRoot+5,12), 4)+ring, domL=spellNote(keyLbl, mod(keyRoot+7,12), 5)+ring;
  document.getElementById('cof-info')!.innerHTML=
    `<div class="big">${noteTxt(keyLbl)} ${sKeyName(SCALES[scIdx])}</div>`+
    `<div class="sub">${t('cof_sig')}: ${sigText(sig)}</div>`+
    `<div class="sub">${rel}</div>`+
    `<div class="sub">${t('cof_neighbors')}: ${subL} (${t('cof_subdom')}) · ${domL} (${t('cof_dom')})</div>`;
}

/* ===================== APPLY LANGUAGE ===================== */
export function applyLang(): void {
  document.documentElement.lang = lang;
  const dict=I18N[lang] as Record<string, string>;
  document.querySelectorAll('[data-i18n]').forEach(el=>{ const k=el.getAttribute('data-i18n')!; if(dict[k]!==undefined) el.textContent=dict[k]; });
  /* names that only a screen reader hears (icon buttons, sliders, the nav) speak the language too */
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{ const k=el.getAttribute('data-i18n-aria')!; if(dict[k]!==undefined) el.setAttribute('aria-label', dict[k]); });
  document.title = lang==='en' ? 'Euterpe — Guitar Studio' : 'Euterpe — Гітарна студія';
  const setPair=(onId: string, offId: string)=>{ const a=document.getElementById(onId),b=document.getElementById(offId); if(a){a.classList.add('active');a.setAttribute('aria-pressed','true');} if(b){b.classList.remove('active');b.setAttribute('aria-pressed','false');} };
  gMode==='names'?setPair('g-names','g-deg'):setPair('g-deg','g-names');
  applyNtFilter();
  buildArpPos(); buildTrSets(); buildTrInvs(); buildScPos();
  buildToolbar(); setMetroLabel(); setBandLabels(); setBackingToggle();
  buildSeqPresets(); renderSeq(); setSeqTransport();
  { const o=document.getElementById('cl-overlay'); if(o && !o.hidden) renderChangelog(); }
  renderPractice();
  refreshDrillsLang();   // re-localize the drill in flight, and the drill header, whose name and setup handle
  // are painted from i18n, not data-i18n
  applyDrillCtx();
  setHView(hView); setScView(scView);
  renderStrip();   // chip labels, ▶ and any open sheet are painted from i18n
  paintNeckFocus();
  applyAudioAvailability();
  micRefreshLang();
  calRefreshLang();
  document.querySelectorAll<HTMLElement>('.langbtn').forEach(b=>b.classList.toggle('active', b.dataset.lang===lang));
  document.querySelectorAll('.ph-help').forEach(b=>b.setAttribute('aria-label', t('ph_help')));
  /* the view switch has no visible label (its buttons name themselves next to the
     neck), so the group is named for screen readers */
  { const bl=document.getElementById('board-lens'); if(bl) bl.setAttribute('aria-label', t('lbl_view')); }
}

