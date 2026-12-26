/* ===================== SCORED RUNS =====================
   The one scoring tier shared by the scored drills. It owns: the mic toggle (hidden
   where onset detection can't run), the HEARD times from 14-onset.ts, turning heard vs
   expected into a latency-corrected score, and the panel, status line and toggle.

   The drill keeps what is drill-specific: which slots you are expected to play, the
   tolerance, and what the count row is called. Expected times come from the drill's
   own tick (mark(when)), because only the scheduler knows when a sound was actually
   scheduled — after swing, meter and any tempo change mid-run.

   Slot 13, before the slot-14 drills that use it: `const SC_*` would be in the TDZ
   for a drill touching it at load time. */
import { t } from '../core/03-i18n.ts';
import { ico } from '../core/04-icons.ts';
import { actx } from '../audio/05-audio.ts';
import { btnTxt } from './13-drill-registry.ts';
import type { PitchListen } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { calDevSig, calMeasured, calOffer, calOffsetSec, calSnapDevices } from './14-calibration.ts';
import {
  onOnset, onsetFeel, onsetMatch, onsetScore, onsetSelfHeard, onsetStart, onsetStop,
  onsetSupported, onsetVerdict,
} from './14-onset.ts';


/** what onsetMatch / onsetScore (14-onset.ts) return; the note check adds wrong/unheard */
export interface OnsetHit { expected: number; actual: number; err: number }
export interface OnsetMatch { hits: OnsetHit[]; missed: number[]; extra: number[]; wrong?: number; unheard?: number }
export interface OnsetScore { n: number; meanAbsMs: number; biasMs: number; spreadMs: number; hitRate: number; extra: number; wrong?: number; unheard?: number }
interface PitchMark { t: number; midi: number }
interface ScoredCfg {
  micId: string; statusId: string; scoreId: string;
  tol?: () => number; countKey?: string | (() => string);
  onChange?: () => void; pitch?: boolean;
}
/** the test seam's listening window: what was asked, heard and sounded, and its edges */
interface ScoredWin { want?: (number | null)[]; pitches?: PitchMark[]; sounds?: number[]; from?: number | null; to?: number | null }
export const SC_TOL_MAX = 0.12;    // s — past this a "hit" stops meaning the slot you aimed at
const SC_MAX_MARKS = 512;   // ring cap per run, so a long session can't grow without bound

/* The `extra` a scored drill hands recordSession: the run's mean absolute error in ms,
   or undefined when there is nothing honest to record — no mic tier, no hits, a run the
   self-hearing guard refused, or an uncalibrated run. Storing those would chart the
   app's own click, or a device change, as progress. */
export function scoredErr(score: OnsetScore | null | undefined): { err: number } | undefined {
  if(!score || !score.n || !isFinite(score.meanAbsMs)) return undefined;
  if(onsetSelfHeard(score)) return undefined;
  if(!calMeasured()) return undefined;
  return { err: score.meanAbsMs };
}

/* The slots a run can honestly be scored on (pure, for the tests): inside the listening
   window [from, to] — both already on the corrected clock — and with no sound of the
   app's own within `tol` of them. Slots outside are dropped, not missed: a slot the mic
   could not have heard is not a slot the player failed to play. */
export function scoredSlots(grid: number[], sounds: number[], from: number, to: number, tol: number): number[] {
  return grid.filter(g => g >= from && g <= to && !sounds.some(x => Math.abs(x - g) < tol));
}

/* THE NOTE CHECK (pure, for the tests). A drill that asks for particular notes (the
   fretboard run) passes the note it expects at each slot; onsets alone say only that
   something was played on time, so a wrong note on the beat would score as a hit. The
   pitch listener (13-pitch.ts) locks one note per pluck, a little after its attack: a
   locked pitch belongs to the latest heard attack before it, no more than SC_PITCH_LAG
   earlier. A hit stays a hit only if a pitch heard for it is the note asked for, or that
   note an octave off (the detector's one common slip on a low string). A hit whose note
   was wrong, or whose pitch was never heard, becomes a missed slot: the slot was not
   shown to have been played right. `wantAt` maps a slot's time to its MIDI note (a slot
   with none is not checked); `pitches` are [{ t, midi }] on the hits' clock. */
const SC_PITCH_LAG = 0.4;     // s: attack → locked pitch, at most (~80 ms lock + the analyser's window, with room)
const SC_PITCH_EARLY = 0.015; // s: a pitch timestamped a hair before its attack still belongs to it
export function scoredNoteCheck(match: OnsetMatch, wantAt: Map<number, number>, pitches: PitchMark[] | null | undefined): OnsetMatch & { wrong: number; unheard: number } {
  const hits = match.hits.slice().sort((a,b) => a.actual - b.actual);
  const got = hits.map((): number[] => []);
  (pitches || []).forEach(p => {
    let k = -1;
    for(let i = 0; i < hits.length; i++){ if(hits[i].actual <= p.t + SC_PITCH_EARLY) k = i; else break; }
    if(k >= 0 && p.t - hits[k].actual <= SC_PITCH_LAG) got[k].push(p.midi);
  });
  const out = { hits:[] as OnsetHit[], missed:match.missed.slice(), extra:match.extra.slice(), wrong:0, unheard:0 };
  hits.forEach((h, i) => {
    const want = wantAt.get(h.expected);
    if(want == null || got[i].some(m => m === want || Math.abs(m - want) === 12)){ out.hits.push(h); return; }
    out.missed.push(h.expected);
    if(got[i].length) out.wrong++; else out.unheard++;
  });
  out.hits.sort((a,b) => a.expected - b.expected);
  return out;
}

/* A scored-run controller for one drill.
     micId/statusId/scoreId — the drill's DOM ids
     tol()                  — half a slot, in seconds, from the drill's own clock
     countKey               — i18n key for the hit-count row (or a function returning one)
     onChange()             — repaint the drill (when we turn ourselves off)
     pitch                  — true: the drill names a note per slot (mark(when, midi)),
                              so the run also listens for pitch and a hit must be that
                              note (scoredNoteCheck)

   The mic opens when it is switched ON (that press is the gesture the permission prompt
   needs), not at ▶: the button says "Listening" only once the mic is really open, and a
   missing or refused mic is said at once, with the drill carrying on unscored.

   Only what could be heard is scored. A slot counts when its sound would have reached the
   detector inside the listening window (the mic was open; the run had not stopped), and
   when the app put no sound of its own inside its window (sounded()): on speakers the mic
   hears that sound exactly on the grid and would score it instead of the player. */
export function scoredRun(cfg: ScoredCfg) {
  const st = { on:false, ready:false, asking:false, live:false, grid:[] as number[], heard:[] as number[], sounds:[] as number[],
               want:[] as (number | null)[], pitches:[] as PitchMark[], pitchLive:null as Extract<PitchListen, { ok: true }> | null, pitchAsking:false,
               off:null as (() => void) | null, held:false, from:Infinity, to:Infinity, pinned:false, score:null as OnsetScore | null };

  function available(){ return onsetSupported(); }
  function now(): number { const ctx = actx as AudioContext | undefined; return ctx ? ctx.currentTime : 0; }

  /* An error is a reason plus what happens now: the drill goes on without a score, and
     pressing the mic again tries again. */
  function status(key: string | null, err?: boolean){
    const el = document.getElementById(cfg.statusId); if(!el) return;
    if(key) el.dataset.key = key; else delete el.dataset.key;
    if(err) el.dataset.err = '1'; else delete el.dataset.err;
    el.textContent = key ? statusText(key, err) : '';
    el.classList.toggle('is-err', !!(key && err));
    el.hidden = !key;
  }
  function statusText(key: string, err: boolean | undefined){ return t(key) + (err ? ' ' + t('mic_unscored') : ''); }

  /* open the mic (the gesture is the toggle's press) and subscribe once */
  function open(){
    if(st.held || st.asking) return;
    st.asking = true;
    status('mic_asking');
    if(!st.off) st.off = onOnset((when: number) => { if(st.live && st.heard.length < SC_MAX_MARKS) st.heard.push(when); });
    onsetStart().then((r: { ok: boolean; key?: string }) => {
      st.asking = false;
      if(!st.on){ if(r.ok) onsetStop(); return; }   // switched off while the prompt was up
      if(!r.ok){
        st.on = false;
        if(st.off){ st.off(); st.off = null; }
        status(r.key!, true);
        if(cfg.onChange) cfg.onChange();
        return;
      }
      st.held = true; st.ready = true;
      if(cfg.pitch) openPitch();
      if(!calDevSig) calSnapDevices();     // this visit's devices, so a change mid-session is caught
      if(st.live && !isFinite(st.from)) st.from = now();   // ▶ was pressed during the prompt
      status(calMeasured() ? null : 'on_needcal');
      if(cfg.onChange) cfg.onChange();
    });
  }
  /* the pitch listener beside the onsets: one note per pluck, stamped on the audio clock */
  function openPitch(){
    if(st.pitchLive || st.pitchAsking) return;
    st.pitchAsking = true;
    const locker = pitchLocker(midi => { if(st.live && st.pitches.length < SC_MAX_MARKS) st.pitches.push({ t:now(), midi }); });
    pitchListen((m, lv) => locker.feed(m, undefined, lv)).then(r => {
      st.pitchAsking = false;
      if(!r.ok) return;               // onsets still score the timing; the note check then finds no pitch
      if(!st.held){ r.stop(); return; }
      st.pitchLive = r;
    });
  }
  function close(){
    if(st.pitchLive){ st.pitchLive.stop(); st.pitchLive = null; }
    if(st.off){ st.off(); st.off = null; }
    if(st.held){ st.held = false; onsetStop(); }
    st.ready = false;
  }

  /* a detected onset is late by the whole round trip: subtract it, or every player
     reads as dragging by the buffer size */
  function compute(): OnsetScore | null {
    if(!st.on || !st.grid.length || !st.heard.length) return null;
    const offSec = calOffsetSec();
    const tol = Math.min(cfg.tol ? cfg.tol() : SC_TOL_MAX, SC_TOL_MAX);
    const grid = scoredSlots(st.grid, st.sounds, st.from - offSec, st.to - offSec - tol, tol);
    if(!grid.length) return null;
    const actual = st.heard.map(x => x - offSec);
    let match: OnsetMatch = onsetMatch(grid, actual, tol);
    if(cfg.pitch && st.want.some(m => m != null)){
      const wantAt = new Map<number, number>();
      st.grid.forEach((g, i) => { if(st.want[i] != null) wantAt.set(g, st.want[i]!); });
      match = scoredNoteCheck(match, wantAt, st.pitches.map(p => ({ t:p.t - offSec, midi:p.midi })));
    }
    const score: OnsetScore = onsetScore(match);
    if(match.wrong != null){ score.wrong = match.wrong; score.unheard = match.unheard; }
    return score;
  }
  /* the note check's line on the panel: how many slots were played on time but not as the note */
  function notesRow(s: OnsetScore){
    return s.wrong ? `<div class="sc-row"><span>${t('on_wrong_notes')}</span><b>${s.wrong}</b></div>` : '';
  }

  function countKeyNow(){ const k = typeof cfg.countKey==='function' ? cfg.countKey() : cfg.countKey; return k || 'on_played'; }

  function renderPanel(){
    const box = document.getElementById(cfg.scoreId); if(!box) return;
    const s = st.score;
    if(!s || (!s.n && !s.wrong)){ box.hidden = true; return; }
    box.hidden = false;
    // on time, but never the note asked for: there is no timing to report
    if(!s.n){
      box.innerHTML = `<div class="sc-verdict sc-warn">${t('on_wrong_all')}</div>` + notesRow(s);
      return;
    }
    // a run scored against the app's own speakers is not a result (onsetSelfHeard)
    if(onsetSelfHeard(s)){
      box.innerHTML = `<div class="sc-verdict sc-warn">${t('on_selfheard')}</div>`;
      return;
    }
    /* Uncalibrated: calOffsetSec() is 0, which is not a latency but the absence of one,
       so every absolute reading is shifted by the audio stack. The spread survives an
       unknown CONSTANT offset (it is a difference between hits), so report that, name
       what can't be judged, and point at the measurement. */
    if(!calMeasured()){
      box.innerHTML = [
        `<div class="sc-main"><b>±${Math.round(s.spreadMs)}</b> <span>${t('on_ms')}</span></div>`,
        `<div class="sc-verdict">${t('on_evenness')}</div>`,
        `<div class="sc-row"><span>${t(countKeyNow())}</span>` +
          `<b>${s.n}/${Math.round(s.n / Math.max(s.hitRate, 0.0001))}</b></div>`,
        notesRow(s),
        `<div class="sc-verdict sc-warn">${t('on_needcal')}</div>`,
      ].join('');
      return;
    }
    const feel = onsetFeel(s);
    box.innerHTML = [
      `<div class="sc-main"><b>${Math.round(s.meanAbsMs)}</b> <span>${t('on_ms_off')}</span></div>`,
      `<div class="sc-verdict">${t(onsetVerdict(s))}${feel ? ' · ' + t(feel) : ''}</div>`,
      `<div class="sc-row"><span>${t('on_evenness')}</span><b>±${Math.round(s.spreadMs)} ${t('on_ms')}</b></div>`,
      `<div class="sc-row"><span>${t(countKeyNow())}</span>` +
        `<b>${s.n}/${Math.round(s.n / Math.max(s.hitRate, 0.0001))}</b></div>`,
      notesRow(s),
    ].join('');
  }

  return {
    on: () => st.on,
    /* the mic is really open: only then does the button say "Listening" */
    listening: () => st.on && st.ready,
    available,
    /* switching tiers mid-run would change what a score in progress measures, so the
       drill stops first */
    /* switching the mic ON says what is still missing (calibration) before a note is
       played, not after a run has been spent */
    toggle(){
      st.on = !st.on; st.score = null;
      if(st.on){ open(); if(!calMeasured()) calOffer(); }
      else { close(); status(null); }
    },
    setOn(v: unknown){ st.on = !!v; },
    /* called from the drill's play(); a scored run with the latency unknown offers the box */
    begin(){
      st.grid = []; st.heard = []; st.sounds = []; st.want = []; st.pitches = []; st.score = null; st.live = true;
      st.from = st.ready ? now() : Infinity; st.to = Infinity; st.pinned = false;
      if(st.on){ if(!calMeasured()) calOffer(); if(!st.held) open(); }
    },
    /* called from the drill's tick with the time it scheduled the slot for */
    mark(when: number, midi?: number | null){
      if(!st.on || !st.live || st.grid.length >= SC_MAX_MARKS) return;
      st.grid.push(when); st.want.push(midi == null ? null : midi);
    },
    /* called from the drill's tick for a sound the app itself makes while scoring (a click
       it keeps): no slot inside that sound's window is scored */
    sounded(when: number){ if(st.on && st.live && st.sounds.length < SC_MAX_MARKS) st.sounds.push(when); },
    /* called from the drill's stop() — returns the score and keeps it for the panel */
    end(){ st.live = false; if(!st.pinned) st.to = now(); st.score = compute(); return st.score; },
    /* belt and braces on exit: never leave the mic open behind a closed drill. The toggle
       goes off with it, so a reopened drill doesn't claim to listen. */
    release(){ st.live = false; st.on = false; close(); },
    score: () => st.score,
    clearScore(){ st.score = null; status(null); },
    /* The mic button is the drill header's; this paints its label and pressed state (only
       the running scoredRun knows if it is listening). Visibility is applyDrillCtx()'s,
       via the drill's mic(). */
    render(){
      const mb = document.getElementById(cfg.micId);
      if(mb){
        mb.innerHTML = ico('mic')+btnTxt(t(st.on && st.ready ? 'drill_mic_on' : 'drill_mic'));
        mb.setAttribute('aria-label', t('on_listen')); mb.title = t('on_listen');
        mb.classList.toggle('active', st.on);
        mb.setAttribute('aria-pressed', st.on ? 'true' : 'false');
      }
      renderPanel();
    },
    /* re-translate a message already on screen when the language flips */
    refreshLang(){
      const el = document.getElementById(cfg.statusId);
      if(el && !el.hidden && el.dataset.key) el.textContent = statusText(el.dataset.key, !!el.dataset.err);
    },
    // test seams — the harness drives a scored run with no microphone attached
    _set(grid: number[], heard: number[], win?: ScoredWin){
      st.grid = grid.slice(); st.heard = heard.slice();
      // win.want: the note asked at each slot (parallel to grid); win.pitches: [{ t, midi }]
      st.want = (win && win.want) ? win.want.slice() : [];
      st.pitches = (win && win.pitches) ? win.pitches.slice() : [];
      st.sounds = (win && win.sounds) ? win.sounds.slice() : [];
      st.from = (win && win.from!=null) ? win.from : -Infinity;
      st.to = (win && win.to!=null) ? win.to : Infinity;
      st.pinned = true;      // the window is the test's, not the clock's
    },
    _state: () => ({ on:st.on, ready:st.ready, asking:st.asking }),
    _compute: compute,
  };
}
