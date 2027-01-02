/* ===================== SETTINGS: language, the Settings sheet, tempo, the band ===================== */
import type { Lang } from '../core/03-i18n.ts';
import type { Theme } from '../core/04-constants.ts';
import { assignLang, lang, t } from '../core/03-i18n.ts';
import {
  OPEN_MIDI, TUNINGS, applyTuning, assignCapo, assignCbPalette, assignCustomTuning, assignFnShapes,
  assignFretRangeIdx, assignKbdOn, assignLefty, assignTuningIdx, cbPalette, customTuning, fnShapes,
  kbdOn, lefty, setMeter, tempo, tuningIdx, theme, assignTheme,
} from '../core/04-constants.ts';
import {
  actx, applyPartVolumes, assignClickVol, assignFxVol, assignGuitarVol, assignMasterVol, clickVol,
  fxVol, guitarVol, masterOut, masterVol, playCue,
} from '../audio/05-audio.ts';
import { sampleBufs, samplesState } from '../audio/05-samples.ts';
import { bassToggle, clickToggle, drumsToggle, shuffleToggle } from '../audio/06-backing.ts';
import { markScrollables } from '../board/07-render-shared.ts';
import { assignChQualsAdv, buildChQuals, chQualsAdv } from '../theory/08-chords.ts';
import { applyLang } from '../theory/11-notes-circle-lang.ts';
import {
  applyCustomTuningVis, buildCustomTuning, renderAllBoards, saveState, setTempo,
} from '../state/12-toolbar-state.ts';
import { refreshDrillsLang } from '../practice/13-drill-registry.ts';
import { buildTuner } from '../practice/14-mic-tuner.ts';
import { paintTempoChip } from './15-0-strip.ts';

document.getElementById('lang-switch')!.addEventListener('click',e=>{
  const b=(e.target as Element).closest<HTMLElement>('.langbtn'); if(!b||b.dataset.lang===lang) return;
  assignLang(b.dataset.lang as Lang); applyLang(); saveState();
});

/* ---- toolbar wiring ---- */
document.getElementById('tb-tuning')!.onchange=function(){
  const prevMidi=OPEN_MIDI.slice();
  assignTuningIdx(+(this as HTMLInputElement).value);
  if(TUNINGS[tuningIdx].custom) assignCustomTuning(prevMidi);   // seed Custom from the tuning you were on
  applyTuning(); buildTuner(); buildCustomTuning(); applyCustomTuningVis(); renderAllBoards(); saveState();
};
/* custom tuning: one select per string; re-apply so board, tuner and labels follow */
{ const cs=document.getElementById('tb-custom-strings');
  if(cs) cs.addEventListener('change', e=>{ const s=(e.target as Element).closest<HTMLElement>('.custom-str'); if(!s) return;
    customTuning[+s.dataset.i!]=+(s as HTMLSelectElement).value; applyTuning(); buildTuner(); renderAllBoards(); saveState(); }); }
/* master volume scales everything (masterOut, before the limiter). Before the first
   sound the bus doesn't exist, so masterVol is stashed for setupBus; a live change
   ramps, so dragging is click-free. */
{ const v=document.getElementById('tb-vol');
  if(v){ v.oninput=function(){ assignMasterVol((+(this as HTMLInputElement).value)/100);
      const vv=document.getElementById('tb-vol-val'); if(vv) vv.textContent=(+(this as HTMLInputElement).value)+'%';
      if(masterOut && actx) masterOut.gain.setTargetAtTime(masterVol, actx.currentTime, 0.01);
    };
    v.onchange=function(){ saveState(); }; } }
/* the three part volumes: same click-free ramp, each on its own bus */
function partVolGet(part: string): number { return part==='guitar' ? guitarVol : part==='click' ? clickVol : fxVol; }
function partVolSet(part: string, v: number): void { if(part==='guitar') assignGuitarVol(v); else if(part==='click') assignClickVol(v); else assignFxVol(v); }
/* say which guitar plays: the recordings once any decoded; before the first sound they
   are still waiting; where they cannot decode, the synthesized string */
export function paintGuitarSource(){
  const el=document.getElementById('tb-gtr-src'); if(!el) return;
  el.textContent=t(Object.keys(sampleBufs).length ? 'gtr_rec' : samplesState==='off' ? 'gtr_syn' : 'gtr_wait');
}
export function paintPartVolumes(){
  ['guitar','click','fx'].forEach(part=>{
    const r=document.getElementById('tb-vol-'+part) as HTMLInputElement | null, val=document.getElementById('tb-vol-'+part+'-val');
    const pc=Math.round(partVolGet(part)*100);
    if(r) r.value=String(pc); if(val) val.textContent=pc+'%';
  });
  paintGuitarSource();
}
document.querySelectorAll<HTMLInputElement>('.tb-part-vol input[type=range]').forEach(r=>{
  r.oninput=function(){ const part=(this as HTMLInputElement).dataset.part!; partVolSet(part, (+(this as HTMLInputElement).value)/100);
    const val=document.getElementById('tb-vol-'+part+'-val'); if(val) val.textContent=(+(this as HTMLInputElement).value)+'%';
    applyPartVolumes();
    if(part==='fx' && +(this as HTMLInputElement).value>0) playCue('correct');   // a sample, so the level can be set by ear
  };
  r.onchange=function(){ saveState(); };
});
document.getElementById('tb-frets')!.onchange=function(){ assignFretRangeIdx(+(this as HTMLInputElement).value); renderAllBoards(); saveState(); };
{ const cp=document.getElementById('tb-capo'); if(cp) cp.onchange=function(){ assignCapo(+(this as HTMLInputElement).value); renderAllBoards(); saveState(); }; }
/* a meter change alters bar length and beat grid, so re-paint the running drill */
{ const mt=document.getElementById('tb-meter'); if(mt) mt.onchange=function(){ setMeter(+(this as HTMLInputElement).value); paintTempoChip(); refreshDrillsLang(); saveState(); }; }
/* accessibility: a colour-blind-safe palette and per-function dot shapes, both pure
   body-class switches, both persisted */
/* the colour theme: 'auto' follows the system and keeps following it while the app is
   open; the resolved theme goes on <html> as data-theme, and the browser chrome
   (theme-color) follows it */
const THEME_BAR: Record<'dark'|'light', string> = { dark:'#12110E', light:'#F4F0E7' };
const lightQuery = typeof matchMedia==='function' ? matchMedia('(prefers-color-scheme: light)') : null;
export function resolvedTheme(): 'dark'|'light' {
  return theme==='auto' ? (lightQuery && lightQuery.matches ? 'light' : 'dark') : theme;
}
export function applyTheme(){
  if(typeof document==='undefined') return;
  const r=resolvedTheme();
  document.documentElement.dataset.theme=r;
  const m=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'); if(m) m.content=THEME_BAR[r];
  document.querySelectorAll<HTMLElement>('.themebtn').forEach(b=>{
    const on=b.dataset.theme===theme;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', on?'true':'false');
  });
}
if(lightQuery){ const re=()=>{ if(theme==='auto') applyTheme(); };
  if(typeof lightQuery.addEventListener==='function') lightQuery.addEventListener('change', re); }
{ const ts=document.getElementById('theme-switch');
  if(ts) ts.onclick=function(e){
    const b=(e.target as Element).closest<HTMLElement>('.themebtn'); if(!b) return;
    assignTheme(b.dataset.theme as Theme); applyTheme(); saveState();
  }; }
export function applyA11y(){
  if(typeof document==='undefined' || !document.body) return;
  applyTheme();
  document.body.classList.toggle('cb-palette', cbPalette);
  document.body.classList.toggle('fn-shapes', fnShapes);
  const p=document.getElementById('tb-cbpalette'); if(p){ p.classList.toggle('active', cbPalette); p.setAttribute('aria-pressed', cbPalette?'true':'false'); }
  const s=document.getElementById('tb-shapes');    if(s){ s.classList.toggle('active', fnShapes);  s.setAttribute('aria-pressed', fnShapes?'true':'false'); }
  const k=document.getElementById('tb-kbd');       if(k){ k.classList.toggle('active', kbdOn);     k.setAttribute('aria-pressed', kbdOn?'true':'false'); }
}
{ const p=document.getElementById('tb-cbpalette'); if(p) p.onclick=function(){ assignCbPalette(!cbPalette); applyA11y(); saveState(); };
  const s=document.getElementById('tb-shapes');    if(s) s.onclick=function(){ assignFnShapes(!fnShapes);  applyA11y(); saveState(); };
  const k=document.getElementById('tb-kbd');       if(k) k.onclick=function(){ assignKbdOn(!kbdOn);        applyA11y(); saveState(); }; }

document.getElementById('tb-lefty')!.onclick=function(){ assignLefty(!lefty); (this as HTMLElement).classList.toggle('active',lefty); (this as HTMLElement).setAttribute('aria-pressed',String(lefty)); renderAllBoards(); saveState(); };
/* the tempo sheet: the clocks read beat() live, so the tempo glides without restarting;
   the slider and the ±5 steppers share the one setter */
document.getElementById('tb-tempo')!.oninput=function(){ setTempo(+(this as HTMLInputElement).value); };
document.getElementById('tb-tempo')!.onchange=function(){ saveState(); };
{ const step=(d: number)=>{ setTempo(tempo+d); saveState(); };
  const sl=document.getElementById('tb-slower'); if(sl) sl.onclick=()=>step(-5);
  const fa=document.getElementById('tb-faster'); if(fa) fa.onclick=()=>step(5); }
document.getElementById('tb-metro')!.onclick=clickToggle;
document.getElementById('tb-bass')!.onclick=bassToggle;
document.getElementById('tb-drums')!.onclick=drumsToggle;
document.getElementById('tb-shuffle')!.onclick=shuffleToggle;
/* the chord sheet's "more" */
{ const a=document.getElementById('ch-quals-toggle'); if(a) a.onclick=()=>{ assignChQualsAdv(!chQualsAdv); buildChQuals(); markScrollables(); }; }
