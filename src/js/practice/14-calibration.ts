/* ===================== LATENCY CALIBRATION =====================
   A detected onset arrives late by however long the whole audio stack takes, so without
   this offset every timing score measures the browser and the buffer size, and every
   player reads as dragging.

   It measures the ROUND TRIP (output + air + input) with no human in the loop: play a
   click, catch it with the onset detector, take the delta — a tap test would add your
   reaction time. Median over several clicks, so one stray noise can't shift it.

   On headphones the mic can't hear the speaker, so there is nothing to measure; it says
   so rather than storing a wrong number, and the manual slider covers that case.

   It lives in the mic flow, not in Settings: the box is offered when a scored run is
   switched on or started with the round trip unknown, and the drill header's ⏱ (shown
   while the mic is on) brings it back to re-measure. */
import { t } from '../core/03-i18n.ts';
import { actx, audio, dry } from '../audio/05-audio.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import { activeDrill, applyDrillCtx } from './13-drill-registry.ts';
import { micSupported } from './13-mic.ts';
import { onOnset, onsetStart, onsetStop } from './14-onset.ts';


const CAL_CLICKS = 7;        // clicks per run; median of what comes back
const CAL_SPACING = 0.55;    // s between clicks — beyond any plausible round trip
const CAL_WINDOW = 0.45;     // s after a click to still count an echo as that click
export const CAL_MIN_HITS = 3;      // fewer than this and we refuse to store a number
export const CAL_MAX_MS = 400;      // sanity ceiling: beyond this it isn't latency, it's a bug
/* the clicks must agree: their median distance from the median (MAD) above this means a
   stray noise or the room's echo is in the numbers, and the median isn't the round trip */
export const CAL_MAX_MAD = 10;      // ms

export let calMs = 0;               // the stored round-trip offset, ms (persisted)
export function assignCalMs(v: typeof calMs): void { calMs=v; }
export let calKnown = false;        // ever ESTABLISHED — measured or set by hand? (persisted)
export function assignCalKnown(v: typeof calKnown): void { calKnown=v; }
let calRun: { cancelled: boolean } | null = null;           // in-flight run
export let calOpen = false;         // the box is up: offered, or opened from the header's ⏱
let calDeclined = false;     // "Not now", this visit: not offered again until a reload
/* The round trip belongs to the audio devices it was measured on: Bluetooth headphones
   add 150–250 ms the speaker never had. Two guards:
   - calOutMs (persisted): what the browser reported as its output latency then. Where it
     reports one now, the stored trip follows the difference.
   - calDevSig (this visit): the audio devices then. When they change (a headset plugged
     in, Bluetooth connected), the trip is stale until it is measured again: no score is
     recorded against it, and the box asks for a new measurement. */
export let calOutMs = -1;           // ms; -1 = not reported (persisted)
export function assignCalOutMs(v: typeof calOutMs): void { calOutMs=v; }
export let calDevSig = '';          // the device list it was measured against ('' = unknown)
export function assignCalDevSig(v: typeof calDevSig): void { calDevSig=v; }
export let calStale = false;        // the devices changed since
export function assignCalStale(v: typeof calStale): void { calStale=v; }

/* what the browser says the output side adds right now, in ms, or null */
export function calOutNow(): number | null {
  if(!actx) return null;
  const o=actx.outputLatency, b=actx.baseLatency;
  if(typeof o!=='number' || !isFinite(o) || o<0) return null;
  return (o + (typeof b==='number' && isFinite(b) && b>0 ? b : 0))*1000;
}
/* The accessor the scorers use, in seconds like everything on the audio clock. */
export function calOffsetSec(): number {
  let ms=calMs;
  const cur=calOutNow();
  if(calOutMs>=0 && cur!=null) ms += cur - calOutMs;
  return Math.max(0, Math.min(CAL_MAX_MS, ms))/1000;
}
/* Pure: the clicks' delays (ms) → { ok:true, ms } or { ok:false, key }. Too few heard, a
   spread too wide to trust, or a trip past the ceiling: no number is stored. */
type CalVerdict = { ok: true; ms: number; key?: undefined } | { ok: false; key: string; ms?: undefined };
export function calVerdict(deltas: number[] | null | undefined): CalVerdict {
  if(!deltas || deltas.length<CAL_MIN_HITS) return { ok:false, key:'cal_unheard' };
  const ms=calMedian(deltas);
  if(!(ms>=0 && ms<=CAL_MAX_MS)) return { ok:false, key:'cal_unheard' };
  const mad=calMedian(deltas.map(d=>Math.abs(d-ms)));
  if(mad>CAL_MAX_MAD) return { ok:false, key:'cal_unsteady' };
  return { ok:true, ms };
}
/* the audio inputs and outputs, as one string; '' before the mic was allowed (the list
   has no labels then, and would "change" the moment it was) */
function calDevices(): Promise<string> {
  const md=typeof navigator!=='undefined' && navigator.mediaDevices;
  if(!md || !md.enumerateDevices) return Promise.resolve('');
  return md.enumerateDevices().then(list=>{
    const a=list.filter(d=>d.kind==='audioinput' || d.kind==='audiooutput');
    if(!a.some(d=>d.label)) return '';
    return a.map(d=>d.kind+':'+d.deviceId+':'+d.label).sort().join('|');
  }).catch(()=>'');
}
export function calSnapDevices(): void { calDevices().then(sig=>{ if(sig) calDevSig=sig; }); }
/* a device change: stale if the list really differs from the one measured against */
export function calDevicesChanged(): Promise<boolean> {
  if(!calKnown || !calDevSig) return Promise.resolve(false);
  return calDevices().then(sig=>{
    if(!sig || sig===calDevSig || calStale) return false;
    calStale=true;
    calOpen=true;
    calStatus('cal_stale');
    applyDrillCtx();
    return true;
  });
}

/* a short broadband click, sharper than the metronome tick, so the detector catches it */
function calClick(when: number): void {
  const ctx=audio(); if(!ctx) return;
  const o=ctx.createOscillator(), g=ctx.createGain();
  o.type='square'; o.frequency.setValueAtTime(2400, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.5, when+0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.03);
  o.connect(g).connect(dry); o.start(when); o.stop(when+0.05);   // dry: sounds whatever the part volumes
}

/* Run the round trip. Resolves { ok:true, ms, hits } or { ok:false, key }.
   Gesture-gated (it starts the mic). */
type CalResult = { ok: true; ms: number; hits: number; key?: undefined } | { ok: false; key: string; ms?: undefined; hits?: undefined };
async function calRunTest(onProgress?: (frac: number) => void): Promise<CalResult> {
  if(calRun) return { ok:false, key:'cal_busy' };
  const ctx=audio();
  if(!ctx) return { ok:false, key:'mic_unsupported' };
  const started = await onsetStart();
  if(!started.ok) return started;

  const emitted: number[]=[], heard: number[]=[];
  const off = onOnset(t=>{ heard.push(t); });
  calRun = { cancelled:false };
  let wasCancelled = false;
  try{
    // schedule every click up front on the audio clock: we compare against the SCHEDULED
    // times, then wait out the run in wall time
    const t0 = ctx.currentTime + 0.3;
    for(let i=0;i<CAL_CLICKS;i++){
      const when = t0 + i*CAL_SPACING;
      emitted.push(when);
      calClick(when);
    }
    for(let i=0;i<CAL_CLICKS;i++){
      await calSleep(CAL_SPACING*1000);
      if(calRun && calRun.cancelled) break;
      if(onProgress) try{ onProgress((i+1)/CAL_CLICKS); }catch(_){}
    }
    await calSleep(CAL_WINDOW*1000);
  } finally {
    // teardown only — a `return` in a finally would swallow an exception thrown above
    off();
    onsetStop();
    wasCancelled = !!(calRun && calRun.cancelled);
    calRun = null;
  }
  if(wasCancelled) return { ok:false, key:'cal_cancelled' };

  // pair each click with the first onset inside its window; an unheard click adds nothing
  const deltas: number[]=[];
  emitted.forEach(when=>{
    const hit = heard.find(t=> t>=when && t-when<=CAL_WINDOW);
    if(hit!=null) deltas.push((hit-when)*1000);
  });
  const v = calVerdict(deltas);
  if(!v.ok) return v;
  calSetMs(v.ms, true);
  return { ok:true, ms:v.ms, hits:deltas.length };
}

export function calCancel(): void { if(calRun) calRun.cancelled=true; }
function calSleep(ms: number): Promise<void> { return new Promise(r=>setTimeout(r, ms)); }
export function calMedian(a: number[]): number { const s=a.slice().sort((x,y)=>x-y); const n=s.length;
  return n%2 ? s[(n-1)/2] : (s[n/2-1]+s[n/2])/2; }

/* Bounds-checked wherever it is set (measurement, slider, restored state).
   `known` separates "established" from the 0 it starts at: 0 would claim an instant
   round trip, and a player who never measured would be told, as fact, that they drag.
   A hand-set value counts as known — the player asserted it. */
export function calSetMs(ms: unknown, known?: boolean): void {
  calMs = Math.max(0, Math.min(CAL_MAX_MS, Math.round(Number(ms)||0)));
  if(known !== undefined) calKnown = !!known;
  if(calKnown){
    // the devices it now belongs to
    const cur=calOutNow(); calOutMs = cur!=null ? Math.round(cur) : -1;
    calStale=false; calSnapDevices();
  }
  saveState();
  calRender();
}
/* Has the round trip been established, on the devices in use? (13-scored.ts) */
export function calMeasured(): boolean { return calKnown && !calStale; }

function calRender(): void {
  const v=document.getElementById('cal-val'); if(v) v.textContent=calMs+' '+t('on_ms');
  const s=document.getElementById('cal-slider') as HTMLInputElement | null; if(s && String(s.value)!==String(calMs)) s.value=String(calMs);
  const b=document.getElementById('drill-ctx-cal');
  if(b){ b.textContent='⏱ '+(calMeasured() ? calMs+' '+t('on_ms') : '?'); b.setAttribute('aria-label', t('cal_label')); b.title=t('cal_label'); }
  const c=document.getElementById('cal-close'); if(c) c.textContent=t(calMeasured() ? 'drill_done' : 'cal_later');
}
/* A scored tier is about to measure the player with the round trip unknown: offer the
   box (13-scored.ts). The drill's own repaint shows it. */
export function calOffer(): void { if(!calMeasured() && !calDeclined) calOpen=true; }
/* the header's ⏱, and the box's own Not now / Done */
export function calBoxToggle(): void {
  calOpen=!calOpen;
  if(!calOpen && !calMeasured()) calDeclined=true;
  applyDrillCtx();
}
/* the box and its ⏱ follow the running drill's mic: no mic tier, no latency */
export function applyCalBox(micOn: boolean): void {
  const box=document.getElementById('cal-box'); if(box) box.hidden=!(micOn && calOpen);
  const b=document.getElementById('drill-ctx-cal');
  if(b){ b.hidden=!micOn; b.setAttribute('aria-expanded', micOn && calOpen ? 'true' : 'false'); }
  calRender();
}
/* the measured number stays in `ms`, so a language switch re-localizes the sentence
   and keeps the reading */
function calStatus(key: string | null, ms?: number | null): void {
  const el=document.getElementById('cal-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  if(ms!=null) el.dataset.ms=String(Math.round(ms)); else delete el.dataset.ms;
  el.textContent = key ? calStatusText(key, ms) : '';
  el.hidden = !key;
}
function calStatusText(key: string, ms: number | null | undefined): string {
  return t(key) + (ms!=null ? ' ' + Math.round(ms) + ' ' + t('on_ms') : '');
}
/* re-localize a message already on screen */
export function calRefreshLang(): void {
  calRender();
  const el=document.getElementById('cal-status');
  if(el && !el.hidden && el.dataset.key)
    el.textContent=calStatusText(el.dataset.key, el.dataset.ms!=null ? Number(el.dataset.ms) : null);
  const b=document.getElementById('cal-run'); if(b) b.textContent=t('cal_run');
}

(function initCalibration(){
  const box=document.getElementById('cal-box');
  // no mic path: the measurement can't run, and an offset you can't verify is worse than
  // none — nothing uses it without the mic anyway. Remove the box and its ⏱.
  if(!box) return;
  if(!micSupported()){
    ['cal-box','drill-ctx-cal'].forEach(id=>{ const el=document.getElementById(id); if(el && el.parentNode) el.parentNode.removeChild(el); });
    return;
  }
  const run=document.getElementById('cal-run') as HTMLButtonElement | null;
  const slider=document.getElementById('cal-slider') as HTMLInputElement | null;
  const close=document.getElementById('cal-close'); if(close) close.onclick=calBoxToggle;
  if(slider) slider.oninput=()=>calSetMs(slider.value, true);
  if(run) run.onclick=async ()=>{
    // the clicks would land inside a run being scored: stop it first
    const d=activeDrill(); if(d && d.play && typeof d.playing==='function' && d.playing()){ d.play(); applyDrillCtx(); }
    run!.disabled=true;
    calStatus('cal_running');
    const r=await calRunTest();
    run!.disabled=false;
    if(r.ok) calStatus('cal_done', r.ms);
    else calStatus(r.key);
  };
  // a headset or Bluetooth connected after measuring changes the trip
  if(navigator.mediaDevices && navigator.mediaDevices.addEventListener)
    navigator.mediaDevices.addEventListener('devicechange', ()=>{ calDevicesChanged(); });
  calRender();
})();
