/* ===================== THE TUNER =====================
   Play any note; see which note it is and how many cents sharp or flat, and which way
   to turn the peg. Under the meter, the tuning's six strings: the one you are tuning
   lights up as you play, a tick shows once it is in tune, and a tap plays its reference
   tone (tunerTone, 05-audio.ts) to tune by ear — the whole panel when there is no mic.

   getUserMedia exists only on https / localhost, so on file:// and in jsdom the mic
   half hides itself rather than offering a control that can only fail.

   Slot 14, not 17: applyLang (11) calls micRefreshLang and first runs from 15, and
   `let mt` below is not hoisted — loaded after 15, that first call hits the TDZ. */
import { t } from '../core/03-i18n.ts';
import { NOTES, OPEN_MIDI, SNAMES, mod } from '../core/04-constants.ts';
import { audio, tunerStop, tunerTone } from '../audio/05-audio.ts';
import { midiLabel } from '../state/12-toolbar-state.ts';
import { micAcquire, micRelease, micReleaseAll, micSupported } from './13-mic.ts';
import { pitchDetectorFor } from './13-pitch.ts';


/* 2048 samples @44.1kHz ≈ 46 ms ≈ 3.8 periods of low E: MPM wants at least two
   periods of the lowest pitch, and this is the smallest power of two that has them. */
export const MT_FFT = 2048;
/* Clarity is MPM's confidence: a clean string sits ~0.95+, white noise measured ~0.41.
   RMS ignores near-silence between plucks. */
export const MT_CLARITY = 0.9, MT_RMS = 0.008;
/* guitar range with headroom (Drop D's 73 Hz up past the 12th fret); outside is a
   harmonic or a mis-read */
export const MT_HZ_LO = 60, MT_HZ_HI = 1400;
/* A tuning below Drop D (a custom tuning reaches B♭1, 58 Hz) widens the band to its
   lowest string and doubles the window, so MPM still sees two periods of it. */
export function micBand(): { lo: number; fft: number } {
  const low=440*Math.pow(2,(Math.min(...OPEN_MIDI)-69)/12);
  return { lo:Math.min(MT_HZ_LO, low*0.85), fft: low<70 ? MT_FFT*2 : MT_FFT };
}
/* readings in the median filter: ~0.1 s, enough to kill a one-frame octave flip */
const MT_HIST = 7;
/* |cents| within this reads as in tune — the standard ±5 */
export const MT_IN_TUNE = 5;
/* frames of silence before the readout clears (~0.7 s), so it doesn't blank between plucks */
const MT_HOLD = 40;
/* A note this close (semitones) to the nearest open string is that string being tuned:
   the direction then points to the string's own note, not to the nearest semitone. */
export const MT_STRING_NEAR = 2.5;

/** the tuner's live session */
interface TunerSession {
  src: MediaStreamAudioSourceNode; analyser: AnalyserNode; detector: PitchDetector;
  buf: Float32Array<ArrayBuffer>; rate: number; lo: number; raf: number | null; hist: number[]; quiet: number;
}
export let mt: TunerSession | null = null;
/* Needle smoothing lives outside the session, so the readout can be driven (and
   tested) with no mic attached. null = no reading yet. */
let mtCents: number | null = null;
/* the note the needle is easing on: a new note starts the needle where it reads, rather
   than sweeping it through "in tune" on the way */
let mtNear: number | null = null;
/* Stop/close while an acquire is still awaiting the permission prompt: micStart()
   gives the mic back instead of starting. */
let mtClosing = false;

/* Acquisition, permission and errors live in 13-mic.ts (one mic, one prompt, shared
   with onset detection and calibration). */

/* ---- pitch → musical readout ---------------------------------------------- */
export function micMidiFromHz(hz: number): number { return 69 + 12*Math.log2(hz/440); }
/* Cents off the nearest equal-tempered semitone, in [-50, +50). */
export function micCentsOff(midi: number): number { return (midi - Math.round(midi))*100; }
/* Nearest open string of the CURRENT tuning, so Drop D and the rest re-label. */
export function micNearestString(midi: number): number {
  let best=0, bestD=Infinity;
  for(let i=0;i<OPEN_MIDI.length;i++){ const d=Math.abs(midi-OPEN_MIDI[i]); if(d<bestD){ bestD=d; best=i; } }
  return best;
}

/* ---- the live loop -------------------------------------------------------- */
/* MPM sometimes latches a harmonic for one frame (an octave jump); a median drops it,
   an average would smear it across the needle. */
export function micMedian(a: number[]): number { const s=a.slice().sort((x,y)=>x-y); return s[(s.length-1)>>1]; }

function micFrame(): void {
  if(!mt) return;
  mt.raf = requestAnimationFrame(micFrame);
  mt.analyser.getFloatTimeDomainData(mt.buf);
  const [hz, clarity] = mt.detector.findPitch(mt.buf, mt.rate);
  const good = hz>=mt.lo && hz<=MT_HZ_HI && clarity>=MT_CLARITY;
  if(good){
    mt.quiet = 0;
    mt.hist.push(micMidiFromHz(hz));
    if(mt.hist.length>MT_HIST) mt.hist.shift();
    micPaint(micMedian(mt.hist));
  } else if(mt.hist.length){
    // nothing usable: hold the last reading briefly, then fall back to "play a string"
    if(++mt.quiet > MT_HOLD){ mt.hist.length=0; micPaintIdle(); }
  }
}

/* ---- rendering ------------------------------------------------------------ */
function micEl(id: string): HTMLElement | null { return document.getElementById(id); }

export function micPaintIdle(): void {
  mtCents=null; mtNear=null;       // next reading starts the easing fresh
  const n=micEl('mt-note'); if(n) n.textContent='—';
  const o=micEl('mt-oct');  if(o) o.textContent='';
  const c=micEl('mt-cents');if(c) c.textContent='';
  const s=micEl('mt-string');if(s) s.textContent=t('mic_play_hint');
  const nd=micEl('mt-needle'); if(nd) nd.style.left='50%';
  const g=micEl('mt-gauge'); if(g){ g.classList.remove('in-tune'); g.removeAttribute('data-dir'); }
  const d=micEl('mt-dir'); if(d){ d.textContent=''; d.removeAttribute('data-dir'); }
  micMarkString(null, false);
}
/* Which way to turn: towards the nearest open string's note when the note is that
   string being tuned (within MT_STRING_NEAR semitones), else towards the nearest
   semitone. Returns 'ok' · 'up' · 'down' and the target the advice names. */
export function micDirection(midi: number): { dir: 'ok' | 'up' | 'down'; target: number; si: number } {
  const si=micNearestString(midi), open=OPEN_MIDI[si];
  const off = Math.abs(midi-open)<=MT_STRING_NEAR ? midi-open : micCentsOff(midi)/100;
  const target = Math.abs(midi-open)<=MT_STRING_NEAR ? open : Math.round(midi);
  const dir = Math.abs(off*100)<=MT_IN_TUNE ? 'ok' : off<0 ? 'up' : 'down';
  return { dir, target, si };
}
/* light the string being tuned on the row; a tick once it is in tune */
function micMarkString(si: number | null, ok: boolean): void {
  document.querySelectorAll<HTMLElement>('#mt-strings .tuner-str').forEach(b=>{
    const on = si!==null && Number(b.dataset.si)===si;
    b.classList.toggle('near', on);
    b.classList.toggle('ok', on && ok);
  });
}

export function micPaint(midi: number): void {
  const near=Math.round(midi), cents=micCentsOff(midi);
  // ease the needle so it glides; the number shows the eased value too, so they agree
  mtCents = (mtCents==null || near!==mtNear) ? cents : mtCents + (cents-mtCents)*0.35;
  mtNear = near;
  const shown=mtCents;
  const n=micEl('mt-note');
  if(n) n.textContent=NOTES[mod(near,12)].replace('#','♯');
  const o=micEl('mt-oct');
  if(o) o.textContent=String(Math.floor(near/12)-1);
  const c=micEl('mt-cents');
  if(c) c.textContent=(shown>0?'+':'')+shown.toFixed(0)+' ' + t('mic_cents');
  const si=micNearestString(near);
  const s=micEl('mt-string');
  if(s) s.textContent = t('mic_string')+': '+SNAMES[si]+' ('+midiLabel(OPEN_MIDI[si])+')';
  const nd=micEl('mt-needle');
  if(nd) nd.style.left = (50 + Math.max(-50, Math.min(50, shown))).toFixed(1)+'%';
  const g=micEl('mt-gauge');
  if(g){
    const inTune=Math.abs(shown)<=MT_IN_TUNE;
    g.classList.toggle('in-tune', inTune);
    if(inTune) g.removeAttribute('data-dir');
    else g.setAttribute('data-dir', shown<0 ? 'flat' : 'sharp');
  }
  // which way to turn the peg, and to what
  const dv=micDirection(near+shown/100), d=micEl('mt-dir');
  if(d){
    const nm=NOTES[mod(dv.target,12)].replace('#','♯');
    d.textContent = dv.dir==='ok' ? t('mic_dir_ok') : t(dv.dir==='up' ? 'mic_dir_up' : 'mic_dir_down').replace('{n}', nm);
    d.setAttribute('data-dir', dv.dir);
  }
  const onString = dv.target===OPEN_MIDI[dv.si];
  micMarkString(onString ? dv.si : null, onString && dv.dir==='ok');
}

/* Every "why isn't this working" line. The key is kept on the element so a language
   switch can re-render it (micRefreshLang). */
export function micStatus(key: string | null): void {
  const el=micEl('mt-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent = key ? t(key) : '';
  el.hidden = !key;
}

/* ---- lifecycle ------------------------------------------------------------ */
/* Gesture-gated: only ever called from a click. */
async function micStart(): Promise<void> {
  if(mt) return;
  if(!micSupported()){ micStatus('mic_unsupported'); return; }
  const ctx=audio();
  if(!ctx){ micStatus('mic_unsupported'); return; }
  // the reference tone is the loudest thing the app can be playing — silence it first
  tunerStop();
  micStatus('mic_asking');
  mtClosing = false;               // a Stop/close from before this start doesn't count
  const got = await micAcquire();
  // no mic after all (denied, missing, busy): the by-ear strings are the way on
  if(!got.ok){ micStatus(got.key); micSyncButtons(false); tunerEarShow(true); return; }
  // the user may have hit Stop or closed the panel during the permission prompt
  if(mtClosing){ mtClosing=false; micRelease(); micSyncButtons(false); return; }
  const band=micBand();
  const analyser=ctx.createAnalyser();
  analyser.fftSize=band.fft;
  // NOT connected to the speakers: that would be a feedback loop, not a monitor
  got.src.connect(analyser);
  const detector=pitchDetectorFor(analyser.fftSize);
  mt={ src:got.src, analyser, detector,
       buf:new Float32Array(analyser.fftSize), rate:ctx.sampleRate, lo:band.lo,
       raf:null, hist:[], quiet:0 };
  micStatus(null);
  micPaintIdle();
  micSyncButtons(true);
  mt.raf=requestAnimationFrame(micFrame);
}

function micStop(): void {
  if(!mt){
    // an acquire may be mid-prompt: record the intent, micStart() unwinds on resolve
    mtClosing = true;
    micSyncButtons(false);
    return;
  }
  const s=mt;
  mt=null;
  if(s.raf) cancelAnimationFrame(s.raf);
  // disconnect OUR analyser only: the source is shared (13-mic.ts), and micRelease()
  // stops the device once the last consumer lets go
  try{ s.analyser.disconnect(); }catch(_){}
  try{ s.src.disconnect(s.analyser); }catch(_){}
  micRelease();
  micSyncButtons(false);
  micPaintIdle();
}

function micSyncButtons(on: boolean): void {
  const b=micEl('mt-toggle');
  if(b){ b.textContent = on ? t('mic_stop') : t('mic_start'); b.classList.toggle('play', !on); }
  const g=micEl('mt-gauge'); if(g) g.classList.toggle('live', on);
}

/* ---- overlay open / close ------------------------------------------------- */
/* Like the other modals: `hidden` for assistive tech and the keyboard guard, `.open`
   for the CSS that shows it. Always both. */
export function micOpen(): void {
  const o=micEl('mic-overlay'); if(!o) return;
  o.hidden=false; o.classList.add('open');
  micStatus(null);
  micPaintIdle();
  micSyncButtons(!!mt);
  const b=micSupported() ? micEl('mt-toggle') : document.querySelector<HTMLElement>('#mt-strings .tuner-str');
  if(b) try{ b.focus(); }catch(_){}
}
export function micClose(): void {
  micStop();                       // closing the panel always releases the mic
  tunerStop();                     // ...and silences a reference tone
  const o=micEl('mic-overlay'); if(!o) return;
  o.classList.remove('open'); o.hidden=true;
}

/* ---- tune by ear ----------------------------------------------------------- */
/* One button per open string, low → high, each holding a reference pitch. Rebuilt
   on a tuning change. OPEN_MIDI / SNAMES are stored high → low, hence the reverse. */
export function buildTuner(): void {
  const ts=micEl('mt-strings'); if(!ts) return;
  ts.innerHTML = OPEN_MIDI.map((m,i)=>({m, si:i, nm:SNAMES[i]})).reverse()
    .map(o=>`<button class="btn tuner-str" data-midi="${o.m}" data-si="${o.si}" aria-label="${t('tuner_str_aria').replace('{n}', String(o.si+1)).replace('{nm}', midiLabel(o.m))}">`+
            `<span class="ts-n">${o.si+1}</span><span class="ts-nm">${o.nm}</span></button>`).join('');
}
/* The strings are always on show: they are the tuner's map as you play and its
   reference tones by ear. Only the by-ear hint folds away, behind its toggle; with no
   mic the hint stays open and the toggle hides. */
export function tunerEarShow(on: boolean): void {
  const body=micEl('mt-ear-body'), tg=micEl('mt-ear-toggle'), always=!micSupported();
  if(body) body.hidden = false;
  const hint=micEl('mt-ear-hint'); if(hint) hint.hidden = !(on || always);
  if(tg){ tg.hidden=always; tg.textContent=t('tuner_ear')+(on?' ▴':' ▾'); tg.setAttribute('aria-expanded', on?'true':'false'); }
}
export function tunerEarOpen(): boolean { const h=micEl('mt-ear-hint'); return !!h && !h.hidden; }

/* re-localize an open panel on a language switch (from applyLang) */
export function micRefreshLang(): void {
  micSyncButtons(!!mt);
  if(!mt) micPaintIdle();
  const st=micEl('mt-status');
  if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
  tunerEarShow(tunerEarOpen());
  buildTuner();
}

/* ---- wiring --------------------------------------------------------------- */
(function(){
  const open=micEl('tb-tuner'); if(open) open.onclick=micOpen;
  const close=micEl('mt-close'); if(close) close.onclick=micClose;
  const strings=micEl('mt-strings');
  // a reference tone with the mic listening would just move the needle, so it stops it
  if(strings) strings.addEventListener('click', e=>{ const b=(e.target as Element).closest<HTMLElement>('[data-midi]'); if(!b) return; if(mt) micStop(); tunerTone(+b.dataset.midi!); });
  // no mic path: hide the mic half; the panel is the by-ear strings
  if(!micSupported()){
    const m=micEl('mt-mic'); if(m) m.hidden=true;
  } else {
    const tog=micEl('mt-toggle'); if(tog) tog.onclick=()=>{ mt ? micStop() : micStart(); };
    const et=micEl('mt-ear-toggle'); if(et) et.onclick=()=>tunerEarShow(!tunerEarOpen());
  }
  tunerEarShow(false);
  const ov=micEl('mic-overlay');
  // click the backdrop (not the panel) to dismiss
  if(ov) ov.addEventListener('click', e=>{ if(e.target===ov) micClose(); });
  document.addEventListener('keydown', e=>{
    const o=micEl('mic-overlay');
    if(e.key==='Escape' && o && !o.hidden){ e.preventDefault(); micClose(); }
  });
  // never keep the mic open in a hidden tab — the hard release overrides the refcount
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden){ micStop(); micReleaseAll(); } });
  addEventListener('pagehide', ()=>{ micStop(); micReleaseAll(); });
})();
