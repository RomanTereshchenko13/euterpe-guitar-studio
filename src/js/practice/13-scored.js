/* ===================== SCORED RUNS =====================
   The one scoring tier shared by the scored drills. It owns: the mic toggle (hidden
   where onset detection can't run), the HEARD times from 14-onset.js, turning heard vs
   expected into a latency-corrected score, and the panel, status line and toggle.

   The drill keeps what is drill-specific: which slots you are expected to play, the
   tolerance, and what the count row is called. Expected times come from the drill's
   own tick (mark(when)), because only the scheduler knows when a sound was actually
   scheduled — after swing, meter and any tempo change mid-run.

   Slot 13, before the slot-14 drills that use it: `const SC_*` would be in the TDZ
   for a drill touching it at load time. */

const SC_TOL_MAX = 0.12;    // s — past this a "hit" stops meaning the slot you aimed at
const SC_MAX_MARKS = 512;   // ring cap per run, so a long session can't grow without bound

/* The `extra` a scored drill hands recordSession: the run's mean absolute error in ms,
   or undefined when there is nothing honest to record — no mic tier, no hits, a run the
   self-hearing guard refused, or an uncalibrated run. Storing those would chart the
   app's own click, or a device change, as progress. */
function scoredErr(score){
  if(!score || !score.n || !isFinite(score.meanAbsMs)) return undefined;
  if(onsetSelfHeard(score)) return undefined;
  if(!calMeasured()) return undefined;
  return { err: score.meanAbsMs };
}

/* The slots a run can honestly be scored on (pure, for the tests): inside the listening
   window [from, to] — both already on the corrected clock — and with no sound of the
   app's own within `tol` of them. Slots outside are dropped, not missed: a slot the mic
   could not have heard is not a slot the player failed to play. */
function scoredSlots(grid, sounds, from, to, tol){
  return grid.filter(g => g >= from && g <= to && !sounds.some(x => Math.abs(x - g) < tol));
}

/* A scored-run controller for one drill.
     micId/statusId/scoreId — the drill's DOM ids
     tol()                  — half a slot, in seconds, from the drill's own clock
     countKey               — i18n key for the hit-count row (or a function returning one)
     onChange()             — repaint the drill (when we turn ourselves off)

   The mic opens when it is switched ON (that press is the gesture the permission prompt
   needs), not at ▶: the button says "Listening" only once the mic is really open, and a
   missing or refused mic is said at once, with the drill carrying on unscored.

   Only what could be heard is scored. A slot counts when its sound would have reached the
   detector inside the listening window (the mic was open; the run had not stopped), and
   when the app put no sound of its own inside its window (sounded()): on speakers the mic
   hears that sound exactly on the grid and would score it instead of the player. */
function scoredRun(cfg){
  const st = { on:false, ready:false, asking:false, live:false, grid:[], heard:[], sounds:[],
               off:null, held:false, from:Infinity, to:Infinity, pinned:false, score:null };

  function available(){ return onsetSupported(); }
  function now(){ return actx ? actx.currentTime : 0; }

  /* An error is a reason plus what happens now: the drill goes on without a score, and
     pressing the mic again tries again. */
  function status(key, err){
    const el = document.getElementById(cfg.statusId); if(!el) return;
    if(key) el.dataset.key = key; else delete el.dataset.key;
    if(err) el.dataset.err = '1'; else delete el.dataset.err;
    el.textContent = key ? statusText(key, err) : '';
    el.classList.toggle('is-err', !!(key && err));
    el.hidden = !key;
  }
  function statusText(key, err){ return t(key) + (err ? ' ' + t('mic_unscored') : ''); }

  /* open the mic (the gesture is the toggle's press) and subscribe once */
  function open(){
    if(st.held || st.asking) return;
    st.asking = true;
    status('mic_asking');
    if(!st.off) st.off = onOnset(when => { if(st.live && st.heard.length < SC_MAX_MARKS) st.heard.push(when); });
    onsetStart().then(r => {
      st.asking = false;
      if(!st.on){ if(r.ok) onsetStop(); return; }   // switched off while the prompt was up
      if(!r.ok){
        st.on = false;
        if(st.off){ st.off(); st.off = null; }
        status(r.key, true);
        if(cfg.onChange) cfg.onChange();
        return;
      }
      st.held = true; st.ready = true;
      if(!calDevSig) calSnapDevices();     // this visit's devices, so a change mid-session is caught
      if(st.live && !isFinite(st.from)) st.from = now();   // ▶ was pressed during the prompt
      status(calMeasured() ? null : 'on_needcal');
      if(cfg.onChange) cfg.onChange();
    });
  }
  function close(){
    if(st.off){ st.off(); st.off = null; }
    if(st.held){ st.held = false; onsetStop(); }
    st.ready = false;
  }

  /* a detected onset is late by the whole round trip: subtract it, or every player
     reads as dragging by the buffer size */
  function compute(){
    if(!st.on || !st.grid.length || !st.heard.length) return null;
    const offSec = calOffsetSec();
    const tol = Math.min(cfg.tol ? cfg.tol() : SC_TOL_MAX, SC_TOL_MAX);
    const grid = scoredSlots(st.grid, st.sounds, st.from - offSec, st.to - offSec - tol, tol);
    if(!grid.length) return null;
    const actual = st.heard.map(x => x - offSec);
    return onsetScore(onsetMatch(grid, actual, tol));
  }

  function countKeyNow(){ const k = typeof cfg.countKey==='function' ? cfg.countKey() : cfg.countKey; return k || 'on_played'; }

  function renderPanel(){
    const box = document.getElementById(cfg.scoreId); if(!box) return;
    const s = st.score;
    if(!s || !s.n){ box.hidden = true; return; }
    box.hidden = false;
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
    setOn(v){ st.on = !!v; },
    /* called from the drill's play(); a scored run with the latency unknown offers the box */
    begin(){
      st.grid = []; st.heard = []; st.sounds = []; st.score = null; st.live = true;
      st.from = st.ready ? now() : Infinity; st.to = Infinity; st.pinned = false;
      if(st.on){ if(!calMeasured()) calOffer(); if(!st.held) open(); }
    },
    /* called from the drill's tick with the time it scheduled the slot for */
    mark(when){ if(st.on && st.live && st.grid.length < SC_MAX_MARKS) st.grid.push(when); },
    /* called from the drill's tick for a sound the app itself makes while scoring (a click
       it keeps): no slot inside that sound's window is scored */
    sounded(when){ if(st.on && st.live && st.sounds.length < SC_MAX_MARKS) st.sounds.push(when); },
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
    _set(grid, heard, win){
      st.grid = grid.slice(); st.heard = heard.slice();
      st.sounds = (win && win.sounds) ? win.sounds.slice() : [];
      st.from = (win && win.from!=null) ? win.from : -Infinity;
      st.to = (win && win.to!=null) ? win.to : Infinity;
      st.pinned = true;      // the window is the test's, not the clock's
    },
    _state: () => ({ on:st.on, ready:st.ready, asking:st.asking }),
    _compute: compute,
  };
}
