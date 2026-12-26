/* ===================== CONSTANTS ===================== */
const NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const ROOTS = ['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const FLAT_ROOTS: Record<string, number> = {'Eb':3,'Ab':8,'Bb':10};
const FLAT_MAP: Record<number, string> = {1:'Db',3:'Eb',6:'Gb',8:'Ab',10:'Bb'};
const ENHARM: Record<string, string> = {'C#':'Db','D#':'Eb','F#':'Gb','G#':'Ab','A#':'Bb'};
/* tuning state is mutable. Strings run high → low, like the board's rows. */
let OPEN = [4,11,7,2,9,4];
let OPEN_MIDI = [64,59,55,50,45,40];
let SNAMES = ['e','B','G','D','A','E'];
const FRETS = 22;
const DOTS = [3,5,7,9,12,15,17,19,21];

/* Tunings as MIDI per string (high → low). The last entry, Custom, reads the mutable
   `customTuning` instead, so any per-string tuning works without a new preset. */
interface Tuning { id: string; en: string; uk: string; midi?: number[]; custom?: boolean }
const TUNINGS: Tuning[] = [
  {id:'standard', en:'Standard (E A D G B e)', uk:'Стандартний (E A D G B e)', midi:[64,59,55,50,45,40]},
  {id:'dropd',    en:'Drop D (D A D G B e)',   uk:'Drop D (D A D G B e)',      midi:[64,59,55,50,45,38]},
  {id:'dadgad',   en:'DADGAD',                 uk:'DADGAD',                    midi:[62,57,55,50,45,38]},
  {id:'openg',    en:'Open G (D G D G B d)',   uk:'Open G (D G D G B d)',      midi:[62,59,55,50,43,38]},
  {id:'custom',   en:'Custom',                 uk:'Власний',                   custom:true},
];
/* the live custom tuning (high → low MIDI), persisted */
let customTuning = [64,59,55,50,45,40];
function assignCustomTuning(v: typeof customTuning): void { customTuning=v; }
const TUNE_LO = 34, TUNE_HI = 69;   // editor range: Bb1 … A4 (covers every common guitar tuning)
let tuningIdx = 0, lefty = false;
function assignTuningIdx(v: typeof tuningIdx): void { tuningIdx=v; }
function assignLefty(v: typeof lefty): void { lefty=v; }
function tuningMidi(): number[] { return TUNINGS[tuningIdx].custom ? customTuning : TUNINGS[tuningIdx].midi!; }
function applyTuning(): void {
  const m = tuningMidi();
  OPEN_MIDI = m.slice();
  OPEN = m.map(x=>mod(x,12));
  SNAMES = m.map(x=>{ const n=NOTES[mod(x,12)]; return n.replace('#','♯'); });
}

/* fret window (mobile zoom). lo<=1 means open strings + nut are shown. */
interface FretRange { lo: number; hi: number; key?: string; label?: string }
const FRET_RANGES: FretRange[] = [
  {lo:1, hi:22, key:'frets_all'},
  {lo:1, hi:5,  label:'1–5'},
  {lo:5, hi:9,  label:'5–9'},
  {lo:9, hi:12, label:'9–12'},
];
let fretRangeIdx = 0;
function assignFretRangeIdx(v: typeof fretRangeIdx): void { fretRangeIdx=v; }
/* true only while withFretsFor() paints a window the saved range can't hold */
let fretZoomOff = false;
function assignFretZoomOff(v: typeof fretZoomOff): void { fretZoomOff=v; }
/* a ceiling a view sets only while it paints (the note-naming drill: frets 0–12, where
   every note already appears twice); 0 = none */
let fretCap = 0;
function assignFretCap(v: typeof fretCap): void { fretCap=v; }
function fretRange(): FretRange { return FRET_RANGES[fretZoomOff ? 0 : fretRangeIdx]; }
function FRET_LO(): number { return fretRange().lo; }
function FRET_HI(): number { const hi=fretRange().hi; return fretCap ? Math.min(hi, fretCap) : hi; }
function withFretCap<T>(cap: number, fn: () => T): T { const was=fretCap; fretCap=cap; try{ return fn(); } finally{ fretCap=was; } }

/* capo: a movable nut at fret `capo` (0 = none). It moves your hand, not the pitches,
   so the note at every fret is unchanged; the board only dims the frets behind it. */
let capo = 0;
function assignCapo(v: typeof capo): void { capo=v; }

/* tempo (BPM) drives all playback timing + the metronome. */
let tempo = 90;
function assignTempo(v: typeof tempo): void { tempo=v; }
function beat(): number { return 60/tempo; }

/* time signature: beats per bar + the note value that gets the pulse (a pulse of
   unit 4 = beat(), unit 8 = beat()/2). `groups` start accent groups (metronome + drum
   feel); `kick`/`snare` are drum hits in pulse indices. 4/4 reproduces the plain
   beat()*4 bar exactly. */
interface Meter { id: string; beats: number; unit: number; groups: number[]; kick: number[]; snare: number[] }
const METERS: Meter[] = [
  { id:'2/4',  beats:2,  unit:4, groups:[2],       kick:[0],   snare:[1] },
  { id:'3/4',  beats:3,  unit:4, groups:[3],       kick:[0],   snare:[1,2] },
  { id:'4/4',  beats:4,  unit:4, groups:[4],       kick:[0,2], snare:[1,3] },
  { id:'6/8',  beats:6,  unit:8, groups:[3,3],     kick:[0,3], snare:[3] },
  { id:'12/8', beats:12, unit:8, groups:[3,3,3,3], kick:[0,6], snare:[3,9] },
];
let meterIdx = 2;                                          // default 4/4
function assignMeterIdx(v: typeof meterIdx): void { meterIdx=v; }
function curMeter(): Meter { return METERS[meterIdx]; }
function barBeats(): number { return curMeter().beats; }            // pulses per bar
function pulseSec(): number { return beat()*(4/curMeter().unit); }  // one pulse (unit-note) duration
function barSec(): number { return pulseSec()*curMeter().beats; }   // whole bar
function midPulseSec(): number { return Math.floor(barBeats()/2)*pulseSec(); }   // the mid-bar "push" (beat 3 in 4/4)
/* pulse indices that start an accent group (0, 3 for 6/8 …) → metronome + beat accents */
function meterGroupStarts(): Set<number> { const g=curMeter().groups, s=new Set<number>(); let a=0; for(const n of g){ s.add(a); a+=n; } return s; }
function setMeter(i: number): void { if(Number.isInteger(i) && i>=0 && i<METERS.length) meterIdx=i; }

/* The strip's sheets (15-0-strip.ts). Settings start closed: they are setup, not
   actions, and one tap away is the right distance. Settings and the ▶ drawer are
   persisted; the key, chord and tempo pickers are opened for a pick and never saved. */
let toolbarOpen = false;
function assignToolbarOpen(v: typeof toolbarOpen): void { toolbarOpen=v; }
let backingOpen = false;
function assignBackingOpen(v: typeof backingOpen): void { backingOpen=v; }
let keySheetOpen = false, chordSheetOpen = false, tempoSheetOpen = false;
function assignKeySheetOpen(v: typeof keySheetOpen): void { keySheetOpen=v; }
function assignChordSheetOpen(v: typeof chordSheetOpen): void { chordSheetOpen=v; }
function assignTempoSheetOpen(v: typeof tempoSheetOpen): void { tempoSheetOpen=v; }
/* the chord-shape voicing cards (right rail) are collapsible + persisted, default open */
let shapesOpen = true;
function assignShapesOpen(v: typeof shapesOpen): void { shapesOpen=v; }
/* accessibility: a colour-blind-safe (Okabe–Ito) palette and per-function dot shapes,
   so note roles read without relying on hue. Body classes via applyA11y(); persisted. */
let cbPalette = false, fnShapes = false;
function assignCbPalette(v: typeof cbPalette): void { cbPalette=v; }
function assignFnShapes(v: typeof fnShapes): void { fnShapes=v; }
/* single-key shortcuts (Settings → Display); off for speech input and screen readers, WCAG 2.1.4 */
let kbdOn = true;
function assignKbdOn(v: typeof kbdOn): void { kbdOn=v; }
/* first-run welcome, shown only on a visit with no saved state */
let welcomeSeen = false;
function assignWelcomeSeen(v: typeof welcomeSeen): void { welcomeSeen=v; }
/* the chord-reference sidebar is only shown on chord-oriented tabs */
const ASIDE_TABS = ['harmony'];

function mod(n: number, m: number): number { return ((n%m)+m)%m; }
/* dev-only: surfaces errors that would otherwise be swallowed, without breaking playback */
function devWarn(...args: unknown[]): void { try{ if(typeof console!=='undefined' && console.warn) console.warn('[GuitarStudio]', ...args); }catch(_){} }
/* Note labels stay ASCII in data ('Eb', 'C#' — saves and session ids) and get ♭/♯
   only where they reach the screen, here. */
function noteTxt(lbl: unknown): string { return String(lbl).replace('#','♯').replace(/^([A-G])b/,'$1♭'); }
/* the reverse, for a spelled name going into data (saves, chord state) */
function noteAscii(lbl: unknown): string { return String(lbl).replace('♯','#').replace('♭','b'); }
function noteName(pc: number, flat?: boolean): string { return noteTxt((flat && FLAT_MAP[pc]) ? FLAT_MAP[pc] : NOTES[pc]); }
function useFlatFor(label: string): boolean { return /^[A-G][b♭]/.test(label) || label === 'F'; }

/* spelling by scale degree: the right letter + accidental (Cm → Eb, not D#), ♯4 vs ♭5,
   and a plain enharmonic name instead of a double accidental */
const LET = ['C','D','E','F','G','A','B'];
const LET_PC = [0,2,4,5,7,9,11];
const ACC: Record<string, string> = {'-1':'♭','0':'','1':'♯'};
const DEG_OF: Record<number, number> = {0:1,3:3,4:3,6:5,7:5,8:5,10:7,11:7}; // chord interval -> diatonic degree
function rootParts(lbl: string): { li: number; acc: number } {
  const li = LET.indexOf(lbl[0]); let acc=0;
  for(let i=1;i<lbl.length;i++){ const c=lbl[i]; if(c==='#'||c==='♯')acc++; else if(c==='b'||c==='♭')acc--; }
  return {li, acc};
}
function simpleName(pc: number, rootLbl: string): string { return noteName(pc, useFlatFor(rootLbl)); }
function spellNote(rootLbl: string, pc: number, degree?: number): string {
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
function diatonicTriads(rootPc: number, sc: number[]): DiatonicTriad[] {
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

