/* ===================== CONSTANTS ===================== */
export const NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const ROOTS = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
export const FLAT_ROOTS: Record<string, number> = {'Eb':3,'Ab':8,'Bb':10};
export const FLAT_MAP: Record<number, string> = {1:'Db',3:'Eb',6:'Gb',8:'Ab',10:'Bb'};
export const ENHARM: Record<string, string> = {'C#':'Db','D#':'Eb','F#':'Gb','G#':'Ab','A#':'Bb'};
/* tuning state is mutable. Strings run high → low, like the board's rows. */
export let OPEN = [4,11,7,2,9,4];
export let OPEN_MIDI = [64,59,55,50,45,40];
export let SNAMES = ['e','B','G','D','A','E'];
export const FRETS = 22;
export const DOTS = [3,5,7,9,12,15,17,19,21];

/* Tunings as MIDI per string (high → low). The last entry, Custom, reads the mutable
   `customTuning` instead, so any per-string tuning works without a new preset. */
interface Tuning { id: string; en: string; uk: string; midi?: number[]; custom?: boolean }
export const TUNINGS: Tuning[] = [
  {id:'standard', en:'Standard (E A D G B e)', uk:'Стандартний (E A D G B e)', midi:[64,59,55,50,45,40]},
  {id:'dropd',    en:'Drop D (D A D G B e)',   uk:'Drop D (D A D G B e)',      midi:[64,59,55,50,45,38]},
  {id:'dadgad',   en:'DADGAD',                 uk:'DADGAD',                    midi:[62,57,55,50,45,38]},
  {id:'openg',    en:'Open G (D G D G B d)',   uk:'Open G (D G D G B d)',      midi:[62,59,55,50,43,38]},
  {id:'custom',   en:'Custom',                 uk:'Власний',                   custom:true},
  // added after Custom, so a saved index keeps its meaning; the picker lists Custom last
  {id:'ebstd',    en:'E♭ standard (half step down)', uk:'E♭ стандарт (на пів тону нижче)', midi:[63,58,54,49,44,39]},
  {id:'dstd',     en:'D standard (whole step down)', uk:'D стандарт (на тон нижче)',      midi:[62,57,53,48,43,38]},
  {id:'dropc',    en:'Drop C (C G C F A d)',   uk:'Drop C (C G C F A d)',      midi:[62,57,53,48,43,36]},
];
/* the order the tuning picker lists them in: Custom last */
export function tuningOrder(): number[] { return TUNINGS.map((_,i)=>i).sort((a,b)=>(TUNINGS[a].custom?1:0)-(TUNINGS[b].custom?1:0)); }
/* the live custom tuning (high → low MIDI), persisted */
export let customTuning = [64,59,55,50,45,40];
export function assignCustomTuning(v: typeof customTuning): void { customTuning=v; }
export const TUNE_LO = 34, TUNE_HI = 69;   // editor range: Bb1 … A4 (covers every common guitar tuning)
export let tuningIdx = 0, lefty = false;
export function assignTuningIdx(v: typeof tuningIdx): void { tuningIdx=v; }
export function assignLefty(v: typeof lefty): void { lefty=v; }
export function tuningMidi(): number[] { return TUNINGS[tuningIdx].custom ? customTuning : TUNINGS[tuningIdx].midi!; }
export function applyTuning(): void {
  const m = tuningMidi();
  OPEN_MIDI = m.slice();
  OPEN = m.map(x=>mod(x,12));
  SNAMES = m.map(x=>{ const n=NOTES[mod(x,12)]; return n.replace('#','♯'); });
}

/* fret window (mobile zoom). lo<=1 means open strings + nut are shown. */
interface FretRange { lo: number; hi: number; key?: string; label?: string }
export const FRET_RANGES: FretRange[] = [
  {lo:1, hi:22, key:'frets_all'},
  {lo:1, hi:5,  label:'1–5'},
  {lo:5, hi:9,  label:'5–9'},
  {lo:9, hi:12, label:'9–12'},
];
export let fretRangeIdx = 0;
export function assignFretRangeIdx(v: typeof fretRangeIdx): void { fretRangeIdx=v; }
/* true only while withFretsFor() paints a window the saved range can't hold */
export let fretZoomOff = false;
export function assignFretZoomOff(v: typeof fretZoomOff): void { fretZoomOff=v; }
/* a ceiling a view sets only while it paints (the note-naming drill: frets 0–12, where
   every note already appears twice); 0 = none */
let fretCap = 0;
export function assignFretCap(v: typeof fretCap): void { fretCap=v; }
export function fretRange(): FretRange { return FRET_RANGES[fretZoomOff ? 0 : fretRangeIdx]; }
export function FRET_LO(): number { return fretRange().lo; }
export function FRET_HI(): number { const hi=fretRange().hi; return fretCap ? Math.min(hi, fretCap) : hi; }
export function withFretCap<T>(cap: number, fn: () => T): T { const was=fretCap; fretCap=cap; try{ return fn(); } finally{ fretCap=was; } }

/* capo: a movable nut at fret `capo` (0 = none). It moves your hand, not the pitches,
   so the note at every fret is unchanged; the board only dims the frets behind it. */
export let capo = 0;
export function assignCapo(v: typeof capo): void { capo=v; }

/* tempo (BPM) drives all playback timing + the metronome. */
export let tempo = 90;
export function assignTempo(v: typeof tempo): void { tempo=v; }
export function beat(): number { return 60/tempo; }

/* time signature: beats per bar + the note value that gets the pulse (a pulse of
   unit 4 = beat(), unit 8 = beat()/2). `groups` start accent groups (metronome + drum
   feel); `kick`/`snare` are drum hits in pulse indices. 4/4 reproduces the plain
   beat()*4 bar exactly. */
export interface Meter { id: string; beats: number; unit: number; groups: number[]; kick: number[]; snare: number[] }
export const METERS: Meter[] = [
  { id:'2/4',  beats:2,  unit:4, groups:[2],       kick:[0],   snare:[1] },
  { id:'3/4',  beats:3,  unit:4, groups:[3],       kick:[0],   snare:[1,2] },
  { id:'4/4',  beats:4,  unit:4, groups:[4],       kick:[0,2], snare:[1,3] },
  { id:'6/8',  beats:6,  unit:8, groups:[3,3],     kick:[0,3], snare:[3] },
  { id:'12/8', beats:12, unit:8, groups:[3,3,3,3], kick:[0,6], snare:[3,9] },
];
export let meterIdx = 2;                                          // default 4/4
export function assignMeterIdx(v: typeof meterIdx): void { meterIdx=v; }
export function curMeter(): Meter { return METERS[meterIdx]; }
export function barBeats(): number { return curMeter().beats; }            // pulses per bar
export function pulseSec(): number { return beat()*(4/curMeter().unit); }  // one pulse (unit-note) duration
export function barSec(): number { return pulseSec()*curMeter().beats; }   // whole bar
export function midPulseSec(): number { return Math.floor(barBeats()/2)*pulseSec(); }   // the mid-bar "push" (beat 3 in 4/4)
/* pulse indices that start an accent group (0, 3 for 6/8 …) → metronome + beat accents */
export function meterGroupStarts(): Set<number> { const g=curMeter().groups, s=new Set<number>(); let a=0; for(const n of g){ s.add(a); a+=n; } return s; }
export function setMeter(i: number): void { if(Number.isInteger(i) && i>=0 && i<METERS.length) meterIdx=i; }

/* The strip's sheets (15-0-strip.ts). Settings start closed: they are setup, not
   actions, and one tap away is the right distance. Settings and the ▶ drawer are
   persisted; the key, chord and tempo pickers are opened for a pick and never saved. */
export let toolbarOpen = false;
export function assignToolbarOpen(v: typeof toolbarOpen): void { toolbarOpen=v; }
export let backingOpen = false;
export function assignBackingOpen(v: typeof backingOpen): void { backingOpen=v; }
export let keySheetOpen = false, chordSheetOpen = false, tempoSheetOpen = false;
export function assignKeySheetOpen(v: typeof keySheetOpen): void { keySheetOpen=v; }
export function assignChordSheetOpen(v: typeof chordSheetOpen): void { chordSheetOpen=v; }
export function assignTempoSheetOpen(v: typeof tempoSheetOpen): void { tempoSheetOpen=v; }
/* the chord-shape voicing cards (right rail) are collapsible + persisted, default open */
export let shapesOpen = true;
export function assignShapesOpen(v: typeof shapesOpen): void { shapesOpen=v; }
/* accessibility: a colour-blind-safe (Okabe–Ito) palette and per-function dot shapes,
   so note roles read without relying on hue. Body classes via applyA11y(); persisted. */
export let cbPalette = false, fnShapes = false;
export function assignCbPalette(v: typeof cbPalette): void { cbPalette=v; }
export function assignFnShapes(v: typeof fnShapes): void { fnShapes=v; }
/* the colour theme: dark, light, or whatever the system asks for ('auto', the default).
   A data-theme attribute on <html> via applyTheme(); persisted. */
export type Theme = 'auto' | 'dark' | 'light';
export let theme: Theme = 'auto';
export function assignTheme(v: Theme): void { theme=v; }
/* single-key shortcuts (Settings → Display); off for speech input and screen readers, WCAG 2.1.4 */
export let kbdOn = true;
export function assignKbdOn(v: typeof kbdOn): void { kbdOn=v; }
/* first-run welcome, shown only on a visit with no saved state */
export let welcomeSeen = false;
export function assignWelcomeSeen(v: typeof welcomeSeen): void { welcomeSeen=v; }
/* the chord-reference sidebar is only shown on chord-oriented tabs */
export const ASIDE_TABS = ['harmony'];

export function mod(n: number, m: number): number { return ((n%m)+m)%m; }
/* dev-only: surfaces errors that would otherwise be swallowed, without breaking playback */
export function devWarn(...args: unknown[]): void { try{ if(typeof console!=='undefined' && console.warn) console.warn('[GuitarStudio]', ...args); }catch(_){} }
/* Note labels stay ASCII in data ('Eb', 'C#' — saves and session ids) and get ♭/♯
   only where they reach the screen, here. */
export function noteTxt(lbl: unknown): string { return String(lbl).replace('#','♯').replace(/^([A-G])b/,'$1♭'); }
/* the reverse, for a spelled name going into data (saves, chord state) */
export function noteAscii(lbl: unknown): string { return String(lbl).replace('♯','#').replace('♭','b'); }
function noteName(pc: number, flat?: boolean): string { return noteTxt((flat && FLAT_MAP[pc]) ? FLAT_MAP[pc] : NOTES[pc]); }
function useFlatFor(label: string): boolean { return /^[A-G][b♭]/.test(label) || label === 'F'; }

/* spelling by scale degree: the right letter + accidental (Cm → Eb, not D#), ♯4 vs ♭5,
   and a plain enharmonic name instead of a double accidental */
const LET = ['C','D','E','F','G','A','B'];
export const LET_PC = [0,2,4,5,7,9,11];
const ACC: Record<string, string> = {'-1':'♭','0':'','1':'♯'};
export const DEG_OF: Record<number, number> = {0:1,3:3,4:3,6:5,7:5,8:5,10:7,11:7}; // chord interval -> diatonic degree
export function rootParts(lbl: string): { li: number; acc: number } {
  const li = LET.indexOf(lbl[0]); let acc=0;
  for(let i=1;i<lbl.length;i++){ const c=lbl[i]; if(c==='#'||c==='♯')acc++; else if(c==='b'||c==='♭')acc--; }
  return {li, acc};
}
export function simpleName(pc: number, rootLbl: string): string { return noteName(pc, useFlatFor(rootLbl)); }
export function spellNote(rootLbl: string, pc: number, degree?: number): string {
  if(!degree) return simpleName(pc, rootLbl);
  const {li}=rootParts(rootLbl);
  const idx=mod(li+(degree-1),7);
  let acc=mod(pc-LET_PC[idx],12); if(acc>6) acc-=12;
  if(acc<-1||acc>1) return simpleName(pc, rootLbl); // avoid double sharps/flats
  return LET[idx]+ACC[acc];
}

/* The seven stacked-thirds triads of a 7-note scale `sc` rooted at `rootPc`, as
   { rootPc, deg, suf, iv }: suffix ('', m, dim, aug, or '?' for a non-tertian triad)
   and intervals — quality only; spelling is the caller's (Scales by degree, the circle
   by key signature). The one diatonic source for both views. */
interface DiatonicTriad { rootPc: number; deg: number; suf: string; iv: number[] }
export function diatonicTriads(rootPc: number, sc: number[]): DiatonicTriad[] {
  const res: DiatonicTriad[]=[];
  for(let d=0; d<7; d++){
    const r=sc[d], th=sc[(d+2)%7], fi=sc[(d+4)%7];
    const t3=mod(th-r,12), t5=mod(fi-r,12);
    let suf: string, iv: number[];
    if(t3===4&&t5===7){ suf='';    iv=[0,4,7]; }
    else if(t3===3&&t5===7){ suf='m';   iv=[0,3,7]; }
    else if(t3===3&&t5===6){ suf='dim'; iv=[0,3,6]; }
    else if(t3===4&&t5===8){ suf='aug'; iv=[0,4,8]; }
    else { suf='?'; iv=[0,t3,t5]; }
    res.push({ rootPc:mod(rootPc+r,12), deg:d, suf, iv });
  }
  return res;
}

