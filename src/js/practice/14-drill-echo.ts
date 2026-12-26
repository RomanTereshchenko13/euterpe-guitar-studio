/* ===================== Drill: echo the phrase =====================
   The app plays a short phrase from the key's scale, in one position of the neck; you
   play it back on the guitar (the mic hears it) or tap it on the neck. This is the
   improviser's oldest exercise — hear a line, find it under your fingers — and the bridge
   between the ear drills and the fretboard ones: a phrase is right only when every note
   is the right pitch, in the right octave, in order.

   Phrases start and end on a tone of the tonic chord, move mostly by step (skips at the
   harder level) and stay inside the chosen position, so the answer is always reachable
   without moving the hand. While the app plays, the mic is deaf (it would hear the
   phrase through the speakers).

   The answer comes from the ear, so the neck gives it away only step by step: after a
   first wrong try the phrase is played again and you try once more by ear; after a
   second, the first note is shown; after the third (ECHO_REVEAL_AFTER) the whole phrase
   is shown, numbered. A phrase played back right is shown too: that is its lesson.

   Scored on phrases echoed right first time; a round is ECHO_LEN phrases, recorded as
   echo:<notes>:<motion>. */
import { t } from '../core/03-i18n.ts';
import { NOTES, OPEN_MIDI, beat, mod, noteTxt, simpleName } from '../core/04-constants.ts';
import { audio, playCue, pluck } from '../audio/05-audio.ts';
import type { NeckNote } from '../board/07-render-shared.ts';
import {
  makeDot, renderBoard, renderNums, revealFrets, segButtons, withFretsFor,
} from '../board/07-render-shared.ts';
import { keyLbl, keyRoot } from '../theory/08-chords.ts';
import { SCALES, boxWindow, scIdx } from '../theory/10-scales.ts';
import { saveState } from '../state/12-toolbar-state.ts';
import {
  applyDrillCtx, drillRecord, drillRunStarted, registerDrill, renderDrillSummary,
} from './13-drill-registry.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';


export const ECHO_LEN = 8;
export const ECHO_SIZES = [3, 4, 5];
const ECHO_MOTIONS = ['step', 'skip'];
const ECHO_GAP_MS = 350;        // after the phrase ends, before the mic listens
const ECHO_REVEAL_AFTER = 3;    // wrong tries before the whole phrase is shown

// saved
export let echoSize = 0;               // index into ECHO_SIZES
export function assignEchoSize(v: typeof echoSize): void { echoSize=v; }
export let echoMotion = 'step';
export function assignEchoMotion(v: typeof echoMotion): void { echoMotion=v; }
export let echoPos = 1;                // a scale position of the key, 1..5
export function assignEchoPos(v: typeof echoPos): void { echoPos=v; }

/** how much of the phrase the neck shows after a try */
type EchoHint = 'all' | 'first' | 'none';
/** a round, while the drill is open */
interface EchoRound {
  running: boolean; phrase: NeckNote[]; played: number[]; tries: number; firstOk: boolean; done: number; okN: number;
  results: { ok: boolean; tries: number; skipped?: boolean; phrase: number[] }[];
  listening: boolean; timer: ReturnType<typeof setTimeout> | null; finished: boolean;
}
export let echo: EchoRound | null = null;
const echoMic: DrillMic = { on:false, live:null, starting:false, locker:null };

/* ---- the phrase ---- */
/* every scale note inside the position, lowest first, one entry per pitch (its lowest
   string place inside the box, the one a hand in position reaches) */
export function echoPool(): NeckNote[] {
  const win=boxWindow(echoPos) || [0,4], scPcs=new Set(SCALES[scIdx].iv.map(x=>mod(keyRoot+x,12)));
  const byMidi=new Map<number, NeckNote>();
  for(let si=5; si>=0; si--) for(let f=Math.max(0,win[0]); f<=win[1]; f++){
    const midi=OPEN_MIDI[si]+f;
    if(scPcs.has(mod(midi,12)) && !byMidi.has(midi)) byMidi.set(midi, { midi, si, f });
  }
  return [...byMidi.values()].sort((a,b)=>a.midi-b.midi);
}
export function echoTonicPcs(): Set<number> {
  const s=SCALES[scIdx].iv, third=s.includes(4) ? 4 : 3, fifth=s.includes(7) ? 7 : (s.includes(6) ? 6 : 8);
  return new Set([0, third, fifth].map(x=>mod(keyRoot+x,12)));
}
/* A phrase of n notes: a tonic-chord tone to start, steps of one scale note (or up to
   three at the "skip" level, never two leaps in a row), no note twice running, and a
   tonic-chord tone to end when one is in reach. `rnd` is injectable for tests. */
export function echoPhrase(n: number, motion: string, rnd?: () => number): NeckNote[] {
  rnd=rnd||Math.random;
  const pool=echoPool(), home=echoTonicPcs();
  if(pool.length<3) return pool.slice(0, n);
  const starts=pool.map((x,i)=>i).filter(i=>home.has(mod(pool[i].midi,12)));
  let i=starts.length ? starts[Math.floor(rnd()*starts.length)] : Math.floor(rnd()*pool.length);
  const out=[pool[i]];
  let leapt=false;
  for(let k=1; k<n; k++){
    const maxStep: number = motion==='skip' && !leapt ? 3 : 1;
    let step: number=1+Math.floor(rnd()*maxStep);
    let dir = rnd()<0.5 ? -1 : 1;
    if(i+dir*step<0 || i+dir*step>=pool.length) dir=-dir;
    if(i+dir*step<0 || i+dir*step>=pool.length) step=1;
    // the last note: the nearest tonic-chord tone, if it is a small move away
    if(k===n-1){
      const near=[-2,-1,1,2].map(d=>i+d).filter(j=>j>=0 && j<pool.length && home.has(mod(pool[j].midi,12)));
      const fresh=near.filter(j=>pool[j].midi!==out[out.length-1].midi && (out.length<2 || pool[j].midi!==out[out.length-2].midi));
      const pick=fresh.length ? fresh : near.filter(j=>pool[j].midi!==out[out.length-1].midi);
      if(pick.length){ i=pick[Math.floor(rnd()*pick.length)]; out.push(pool[i]); break; }
    }
    let j=Math.max(0, Math.min(pool.length-1, i+dir*step));
    // no back-and-forth on two notes (A C A C): turn the other way when it would
    if(out.length>=2 && pool[j].midi===out[out.length-2].midi){
      const back=i-dir*step, on=i+dir*(step+1);
      if(back>=0 && back<pool.length) j=back; else if(on>=0 && on<pool.length) j=on;   // at the edge: one further
    }
    i=j;
    if(pool[i].midi===out[out.length-1].midi) i = i>0 ? i-1 : i+1;
    leapt = step>1;
    out.push(pool[i]);
  }
  return out;
}

/* ---- lifecycle ---- */
function beginEcho(): void {
  echo={ running:false, phrase:[], played:[], tries:0, firstOk:false, done:0, okN:0, results:[], listening:false, timer:null, finished:false };
  const act=document.getElementById('ec-active'), sum=document.getElementById('ec-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  renderEcho();
}
function endEcho(): void {
  if(echo && echo.timer) clearTimeout(echo.timer);
  echoMicStop();
  echo=null;
}
export function echoToggle(): void {
  if(!echo) return;
  if(echo.running && echo.phrase.length){ echoPlayPhrase(); return; }   // ▶ mid-round: hear it again
  echoStart();
}
export function echoStart(): void {
  if(!echo) return;
  Object.assign(echo, { running:true, finished:false, done:0, okN:0, results:[] });
  const act=document.getElementById('ec-active'), sum=document.getElementById('ec-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  drillRunStarted();
  echoNext();
}
export function echoNext(): void {
  if(!echo || !echo.running) return;
  if(echo.done>=ECHO_LEN){ echoFinish(); return; }
  echo.phrase=echoPhrase(ECHO_SIZES[echoSize], echoMotion);
  Object.assign(echo, { played:[], tries:0, firstOk:false });
  echoRenderBoard('none');
  echoFeedback('ec_listen', '');
  echoPlayPhrase();
  renderEcho();
}
/* play the phrase (8ths at the tempo), deaf meanwhile, then listen */
function echoPlayPhrase(): void {
  if(!echo || !echo.phrase.length) return;
  const ctx=audio(), step=beat()/2;
  echo.listening=false; echo.played=[];
  echoPaintPlayed();
  echo.phrase.forEach((n,k)=>pluck(n.midi, k*step, step*1.6, 0.85));
  const ms=echo.phrase.length*step*1000 + ECHO_GAP_MS;
  if(echoMic.locker) echoMic.locker.deafen(ms + 250);
  if(echo.timer) clearTimeout(echo.timer);
  echo.timer=setTimeout(()=>{ if(!echo) return; echo.timer=null; echo.listening=true; echoFeedback('ec_your_turn', ''); renderEchoStage(); }, ctx ? ms : 0);
  renderEchoStage();
}
/* one note of the answer, heard (a pitch) or tapped (a place) */
export function echoHeard(midi: number): void {
  if(!echo || !echo.running || !echo.phrase.length) return;
  if(!echo.listening) return;
  echo.played.push(midi);
  echoPaintPlayed();
  const k=echo.played.length-1, want=echo.phrase[k].midi;
  // a wrong note ends the try at once: you hear where it went wrong
  if(midi!==want){ echoJudge(false, mod(midi,12)===mod(want,12)); return; }
  if(echo.played.length===echo.phrase.length) echoJudge(true);
}
export function echoTap(si: number, f: number): void { echoHeard(OPEN_MIDI[si]+f); }
function echoJudge(ok: boolean, octave?: boolean): void {
  echo!.listening=false;
  echo!.tries++;
  if(echo!.tries===1) echo!.firstOk=ok;
  echoRenderBoard(echoHint(ok));
  if(ok){
    echoCue('correct');
    echoFeedback(echo!.tries===1 ? 'ec_right' : 'ec_right_again', 'good');
    echo!.results.push({ ok:echo!.firstOk, tries:echo!.tries, phrase:echo!.phrase.map(n=>n.midi) });
    echo!.done++; if(echo!.firstOk) echo!.okN++;
    renderEcho();
    echo!.timer=setTimeout(()=>{ if(echo){ echo.timer=null; echoNext(); } }, 1100);
    return;
  }
  echoCue('wrong');
  const hint=echoHint(false);
  echoFeedback(octave ? 'ec_octave' : hint==='all' ? 'ec_wrong_shown' : hint==='first' ? 'ec_wrong_first' : 'ec_wrong', 'bad', String(echo!.played.length));
  renderEchoStage();
  /* another try from the first note, after a breath: the first time by ear alone, the
     phrase played again (▶ hears it again any time) */
  const again=echo!.tries===1;
  echo!.timer=setTimeout(()=>{ if(!echo || !echo.running) return; echo.timer=null; if(again) echoPlayPhrase(); else echoTryAgain(); }, 1200);
}
/* how much of the phrase the neck shows after a try: all of it once it was played right
   or after ECHO_REVEAL_AFTER wrong tries, the first note after the second, else nothing */
function echoHint(ok: boolean): EchoHint {
  if(ok || echo!.tries>=ECHO_REVEAL_AFTER) return 'all';
  return echo!.tries>=2 ? 'first' : 'none';
}
export function echoTryAgain(): void { echo!.played=[]; echo!.listening=true; renderEchoStage(); }
/* give up on this phrase: it is shown, counted as missed, and the next one comes */
export function echoSkip(): void {
  if(!echo || !echo.running || !echo.phrase.length) return;
  if(echo.timer){ clearTimeout(echo.timer); echo.timer=null; }
  echo.results.push({ ok:false, tries:echo.tries, skipped:true, phrase:echo.phrase.map(n=>n.midi) });
  echo.done++;
  echoNext();
}
function echoCue(kind: string): void { if(echoMic.locker) echoMic.locker.deafen(450); playCue(kind); }
function echoFinish(): void {
  echo!.running=false; echo!.finished=true; echo!.phrase=[]; echo!.listening=false;
  const pct=Math.round(echo!.okN/ECHO_LEN*100);
  drillRecord('echo:'+ECHO_SIZES[echoSize]+':'+echoMotion, pct);
  renderDrillSummary('ec-summary', 'ec-active', { again:echoStart, stats:[
    [pct+'%', t('ec_first_time')],
    [echo!.okN+' / '+ECHO_LEN, t('ec_phrases')],
    [echo!.results.filter(r=>!r.ok && !r.skipped).length, t('ec_after_retry')] ] });
  renderEcho();
}

/* ---- the mic ---- */
function echoMicToggle(): void { if(echoMic.on) echoMicStop(); else echoMicStart(); if(echo) renderEcho(); }
function echoMicStart(): void {
  if(echoMic.on || echoMic.starting) return;
  echoMic.on=true; echoMic.starting=true;
  echoStatus('mic_asking');
  const locker=pitchLocker(m=>echoHeard(m));
  echoMic.locker=locker;
  pitchListen(m=>locker.feed(m)).then(r=>{
    echoMic.starting=false;
    if(!echoMic.on || !echo || echoMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ echoMic.on=false; echoMic.locker=null; echoStatus(r.key); renderEcho(); return; }
    echoMic.live=r; echoStatus(null); renderEcho();
  });
}
function echoMicStop(): void {
  echoMic.on=false; echoMic.starting=false; echoMic.locker=null;
  if(echoMic.live){ echoMic.live.stop(); echoMic.live=null; }
  echoStatus(null);
}
function echoStatus(key: string | null): void {
  const el=document.getElementById('ec-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : ''; el.hidden=!key;
}

/* ---- DOM paint ---- */
/* the position on the neck; `reveal` ('all' | 'first' | falsy) numbers the phrase's
   notes in place, every one or the first alone */
function echoRenderBoard(reveal: EchoHint): void {
  const el=document.getElementById('ec-board'); if(!el) return;
  const win=boxWindow(echoPos), scPcs=new Set(SCALES[scIdx].iv.map(x=>mod(keyRoot+x,12)));
  const order: Record<string, string>={};
  if(reveal && reveal!=='none' && echo) echo.phrase.forEach((n,k)=>{
    if(reveal==='first' && k>0) return;
    const key=n.si+':'+n.f; order[key]=(order[key] ? order[key]+'·' : '')+(k+1);
  });
  withFretsFor(win, ()=>{
    renderBoard(el, (pc,si,f)=>{
      if(win && (f<win[0] || f>win[1])) return null;
      if(!scPcs.has(pc)) return null;
      const lab=order[si+':'+f];
      const d=makeDot(lab ? 'ec-step' : (pc===keyRoot ? 'd-root ec-home' : 'ec-scale'), lab || (pc===keyRoot ? '1' : ''), OPEN_MIDI[si]+f);
      d.dataset.si=String(si); d.dataset.f=String(f);
      if(!lab) d.setAttribute('aria-label', simpleName(pc, keyLbl));
      return d;
    });
    renderNums(document.getElementById('ec-nums')!);
    if(win) revealFrets(el, win);
  });
}
function echoPaintPlayed(): void {
  const el=document.getElementById('ec-played'); if(!el || !echo) return;
  const n=echo.phrase.length;
  el.innerHTML=Array.from({length:n}, (_,k)=>{
    const m=echo!.played[k];
    const cls = m==null ? '' : (m===echo!.phrase[k].midi ? ' ok' : ' bad');
    return '<span class="ec-slot'+cls+'">'+(m==null ? '' : noteTxt(NOTES[mod(m,12)]))+'</span>';
  }).join('');
}
function echoFeedback(key: string, tone: string, arg?: string): void {
  const el=document.getElementById('ec-feedback'); if(!el) return;
  el.className='ec-feedback'+(tone ? ' '+tone : '');
  el.dataset.key=key||''; el.dataset.arg=arg==null ? '' : arg;
  el.textContent=key ? t(key).replace('{n}', arg==null ? '' : arg) : '';
}
function renderEchoStage(): void {
  const cnt=document.getElementById('ec-count');
  if(cnt) cnt.textContent = echo && echo.running ? Math.min(echo.done+1, ECHO_LEN)+' / '+ECHO_LEN : '';
  const p=document.getElementById('ec-prompt');
  if(p) p.textContent = !echo || !echo.running ? t('ec_ready') : (echo.listening ? t('ec_your_turn') : t('ec_listen'));
  const sk=document.getElementById('ec-skip'); if(sk){ sk.hidden=!(echo && echo.running && echo.phrase.length); sk.textContent=t('ff_skip'); }
  const fb=document.getElementById('ec-feedback');
  if(fb && fb.dataset.key) fb.textContent=t(fb.dataset.key).replace('{n}', fb.dataset.arg||'');
  echoPaintPlayed();
}
function renderEcho(): void {
  if(!echo) return;
  segButtons('ec-sizes', ECHO_SIZES.map(n=>({label:String(n)})), echoSize, i=>echoSet(()=>{ echoSize=i; }));
  segButtons('ec-motions', ECHO_MOTIONS.map(k=>({label:t('ec_motion_'+k)})), ECHO_MOTIONS.indexOf(echoMotion), i=>echoSet(()=>{ echoMotion=ECHO_MOTIONS[i]; }));
  segButtons('ec-pos', [1,2,3,4,5].map(n=>({label:String(n)})), echoPos-1, i=>echoSet(()=>{ echoPos=i+1; }));
  const hint=document.getElementById('ec-hint');
  if(hint) hint.textContent=t(echoMic.on ? 'ec_hint_mic' : (micSupported() ? 'ec_hint' : 'ec_hint_nomic'));
  const st=document.getElementById('ec-status'); if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
  if(!echo.running || !echo.phrase.length) echoRenderBoard('none');
  renderEchoStage();
  applyDrillCtx();
}
function echoSet(fn: () => void): void {
  fn(); saveState();
  if(echo && echo.running) echoStart(); else renderEcho();
}

registerDrill({ id:'echo', area:'ec-area', setup:'ec-setup',
                key:true, tempo:true,
                play:echoToggle, playKey:()=>(echo && echo.running) ? 'ec_replay' : 'cm_start',
                begin:beginEcho, end:endEcho, isActive:()=>!!echo, refreshLang:renderEcho,
                latency:false,
                mic:()=>micSupported(), micOn:()=>echoMic.on, onMic:echoMicToggle,
                onKey:()=>{ if(!echo) return; if(echo.running) echoStart(); else renderEcho(); },
                tracks:[{ id:'echo', kind:'perf', sess:'echo', label:'ec_title',
                          better:'high', unit:'pct', scored:'mic' }] });

(function initEcho(){
  const b=document.getElementById('ec-board'); if(!b) return;
  b.addEventListener('click', e=>{ const d=(e.target as Element).closest<HTMLElement>('.dot'); if(d && d.dataset.si!=null){ if(echoMic.locker) echoMic.locker.deafen(700); pluck(+d.dataset.midi!); echoTap(+d.dataset.si, +d.dataset.f!); } });
  const sk=document.getElementById('ec-skip'); if(sk) sk.onclick=echoSkip;
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && echoMic.on){ echoMicStop(); if(echo) renderEcho(); } });
})();
