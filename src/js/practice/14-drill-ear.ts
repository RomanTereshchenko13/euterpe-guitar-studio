/* ===================== Drill: Scale degrees by ear =====================
   Functional ear training: the key's cadence sets the tonic, then one note; name its
   scale degree. Hearing a note as "the 3rd of this key" is what playing by ear and
   improvising rest on, which an interval between two random notes doesn't teach (the
   approach of functional ear trainers). Answered by a button — or, with the mic on, by
   playing the note on the guitar, any octave: hearing it and finding it on the neck is
   the skill the drill is for, and the first note you play is the answer.

   A multiple-choice answer, never a timing window, so it is scored on accuracy. Each
   prompt is a learner item ("sdeg:b3"), so due items come back first. The pool starts
   narrow and widens with mastery (earDegLevels): every level up to the first one not yet
   mastered, mastering an item meaning answering it right twice in a row. One miss later
   does not take the level away: the item comes back for review, the pool stays wide.

   Intervals by ear and Chord quality by ear lived here until 3.1: the intervals drill
   was retired (it built the least for the neck and improvising), and chord quality grew
   into Song chords by ear (14-drill-songchords.ts). Their items (interval:*, chordq:*)
   and sessions (ear-interval, ear-chordq) stay in the learner store. */
import { t } from '../core/03-i18n.ts';
import { NOTES, mod, noteTxt } from '../core/04-constants.ts';
import { audio, playCue, pluck, strumMidi } from '../audio/05-audio.ts';
import { QUALITIES, gripsFor, keyCadence, keyLbl, keyRoot } from '../theory/08-chords.ts';
import { SCALES, isMajorFamily, sKeyName, scIdx } from '../theory/10-scales.ts';
import { MAJ_IV, MIN_IV } from '../theory/11-notes-circle-lang.ts';
import type { ReviewItem } from './13-drill-registry.ts';
import { applyDrillCtx, drillRecord, registerDrill, renderDrillSummary } from './13-drill-registry.ts';
import { itemTop, learner, recordAttempt, startTrack } from './13-learner.ts';
import { micSupported } from './13-mic.ts';
import type { DrillMic } from './13-pitch.ts';
import { pitchListen, pitchLocker } from './13-pitch.ts';
import { DG_NAMES, degTxt } from './14-drill-degrees.ts';
import { setGMode } from '../ui/15-1-context.ts';
import { openReference } from '../ui/15-3-nav.ts';


/* Scale degrees by ear: the levels follow the key's own scale — its 1 3 5, then 2 4,
   then 6 7, then the five notes outside it — so in A minor the first level is 1 ♭3 5.
   An item is the degree's distance from the tonic ("sdeg:b3"), the same ear fact in
   every key. A 5- or 6-note scale is heard against its family's seven. */
function earDegScale(): readonly number[] { const s=SCALES[scIdx].iv; return s.length===7 ? s : (isMajorFamily(scIdx) ? MAJ_IV : MIN_IV); }
function earDegKey(st: number): string { return 'sdeg:'+DG_NAMES[st]; }
function earDegLevels(): string[][] {
  const sc=earDegScale(), out=[[sc[0],sc[2],sc[4]], [sc[1],sc[3]], [sc[5],sc[6]], [...Array(12).keys()].filter(x=>!sc.includes(x))];
  return out.map(l=>l.map(earDegKey));
}
export function earLevels(): string[][] { return earDegLevels(); }
export const EAR_MASTERED = 2;      // right this many times in a row
/* mastered once answered right twice in a row, ever: a later miss brings it back for
   review (its streak), but the level you reached stays (itemTop) */
function earMastered(key: string): boolean { return itemTop(key)>=EAR_MASTERED; }
/* 0-based: the first level with an item not yet mastered (the last when all are) */
export function earLevel(): number {
  const lv=earLevels(); let k=0;
  while(k<lv.length-1 && lv[k].every(earMastered)) k++;
  return k;
}
export function earPool(): string[] { return ([] as string[]).concat(...earLevels().slice(0, earLevel()+1)); }
function earKeyName(): string { return noteTxt(keyLbl)+' '+sKeyName(SCALES[scIdx]); }
/* The cadence that sets the tonic: the key's own I–IV–V–I, except that a minor key's
   minor v becomes the major V (harmonic minor's), because a minor dominant barely leads
   home and the tonic is the one thing the cadence is for. */
export function earCadence(): ReturnType<typeof keyCadence> {
  return keyCadence().map((c,i)=>i===2 && QUALITIES[c.qi].iv[1]===3 && !isMajorFamily(scIdx) ? Object.assign({}, c, { qi:0 }) : c);
}
const EAR_BEAT = 0.48;       // the cadence's chord length, s
/* how long a prompt sounds (cadence, gap, the note ringing): the mic is deaf for this,
   or it would hear the app's own note and answer for you */
export function earPromptSec(): number { return 4*EAR_BEAT+0.75+2.0; }

/* the one prompt type (the engine below only reads cfg.pool/make/play/choices/prompt) */
/** one prompt of an ear round: the item, and the degree it asks for */
interface EarAsk { key: string; st: number }
/** a prompt type: what the round engine reads */
interface EarCfg {
  len: number; sess: string; prompt: (cur: EarAsk | null) => string; pool: () => string[];
  make(key: string): EarAsk; play(cur: EarAsk): void; choices(): { key: string; html: string; label?: string }[];
}
/** a round, while the drill is open */
interface EarRound {
  type: string; cfg: EarCfg; queue: string[]; total: number; done: number; correctPrompts: number; totalWrong: number;
  startT: number; finished: boolean; cur: EarAsk | null; answered: boolean; missed: EarAsk[]; heard?: number | null;
}
const EAR: Record<string, EarCfg> = {
  degree: {
    len:10, sess:'ear-degree',
    prompt:()=>t('ear_deg_prompt').replace('{k}', earKeyName()),
    pool:()=>earPool(),
    make(key){ return { key, st:DG_NAMES.indexOf(key.slice(5)) }; },
    /* the cadence on real grips, then the note. Read from the key at play time, so a key
       picked mid-round is heard at once; the tonic sits in the guitar's middle (E3–D♯4). */
    play(cur){
      const ctx=audio(); if(!ctx) return;
      const bt=EAR_BEAT, cad=earCadence(), now=ctx.currentTime+0.02;
      gripsFor(cad.map(c=>({ pc:mod(keyRoot+c.off,12), qi:c.qi }))).forEach((m,i)=>strumMidi(m, now+i*bt, i===3?0.8:0.7, 0.018, +1, i===3?1.2:bt*1.3));
      let tonic=48+keyRoot; if(tonic<52) tonic+=12;
      pluck(tonic+cur.st, 4*bt+0.75, 1.8, 1); },
    choices(){ const pool=earPool();
      return [...Array(12).keys()].filter(st=>pool.includes(earDegKey(st)))
        .map(st=>({ key:earDegKey(st), html:degTxt(DG_NAMES[st]), label:t('ear_deg_n').replace('{d}', degTxt(DG_NAMES[st])) })); }
  }
};
export const earMic: DrillMic = { on:false, live:null, starting:false, locker:null };

export let ear: EarRound | null = null;

export function earShuffle<T>(a: T[]): T[] { a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const tmp=a[i]; a[i]=a[j]; a[j]=tmp; } return a; }
/* SRS-weighted queue: due items first, then the rest, each shuffled; a narrow pool is
   dealt again (never the same prompt twice running) until the round is full */
export function buildEarQueue(keys: string[], len: number): string[] {
  const now=Date.now();
  const due=keys.filter(k=>((learner.items[k]||{due:0}).due)<=now);
  const rest=keys.filter(k=>due.indexOf(k)<0);
  const q=earShuffle(due).concat(earShuffle(rest)).slice(0, len);
  while(keys.length && q.length<len){
    let deal=earShuffle(keys);
    if(deal.length>1 && deal[0]===q[q.length-1]) deal=deal.slice(1).concat(deal[0]);
    q.push(...deal.slice(0, len-q.length));
  }
  return q;
}

function beginEar(type: string): void {
  const cfg=EAR[type]; if(!cfg) return;
  ear={ type, cfg, queue:buildEarQueue(cfg.pool(), cfg.len), total:0, done:0, correctPrompts:0, totalWrong:0, startT:Date.now(), finished:false, cur:null, answered:false, missed:[] };
  ear.total=ear.queue.length;
  const act=document.getElementById('ear-active'), sum=document.getElementById('ear-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  nextEarPrompt();
}
function endEar(): void { earMicStop(); ear=null; }
function nextEarPrompt(): void {
  if(!ear!.queue.length){ finishEar(); return; }
  ear!.answered=false;
  ear!.cur=ear!.cfg.make(ear!.queue.shift()!);
  renderEarPrompt();
  earReplay();                 // auto-play the prompt (rides the start/Next click gesture)
}
export function earReplay(): void {
  if(!ear || !ear.cur) return;
  audio(); ear.cfg.play(ear.cur);
  if(earMic.locker) earMic.locker.deafen(earPromptSec()*1000);
}

// one guess: score it, record it, reveal the answer + Next; the last Next finishes.
// `midi` is the note the mic heard, when the guitar answered: it is shown either way.
export function earAnswer(key: string, midi?: number): void {
  if(!ear || ear.finished || ear.answered) return;
  ear.answered=true;
  ear.heard=(typeof midi==='number' && isFinite(midi)) ? midi : null;
  const correct = key===ear.cur!.key;
  recordAttempt(ear.cur!.key, correct);
  ear.done++; if(correct) ear.correctPrompts++; else { ear.totalWrong++; ear.missed.push(ear.cur!); }
  playCue(correct?'correct':'wrong');
  renderEarAnswered(key, correct);
}
export function earNext(): void { if(!ear || !ear.answered) return; nextEarPrompt(); }
function finishEar(): void {
  ear!.finished=true;
  const elapsed=Math.max(0, Math.round((Date.now()-ear!.startT)/1000));
  const acc=ear!.total ? ear!.correctPrompts/ear!.total : 0;
  drillRecord(ear!.cfg.sess, Math.round(acc*100));
  renderEarSummary(elapsed, acc);
}

// human label of the current correct answer, for the feedback line
function earAnswerLabel(): string {
  if(!ear || !ear.cur) return '';
  return degTxt(DG_NAMES[ear.cur.st])+' ('+noteTxt(NOTES[mod(keyRoot+ear.cur.st,12)])+')';
}
/* what the mic heard, as a note and its degree in the key ("F (4)"): said even when the
   degree is not among the round's buttons, so a wrong answer on the guitar is never a
   mystery */
function earHeardLabel(midi: number): string {
  const pc=mod(midi,12);
  return noteTxt(NOTES[pc])+' ('+degTxt(DG_NAMES[mod(pc-keyRoot,12)])+')';
}
/* a note played on the guitar: its degree in the key, any octave, is the answer */
export function earHeard(midi: number): void {
  if(!ear || ear.finished || ear.answered || !ear.cur) return;
  earAnswer(earDegKey(mod(midi-keyRoot,12)), midi);
}

/* ---- DOM paint ---- */
function renderEarPrompt(): void {
  const p=document.getElementById('ear-prompt'); if(p) p.textContent=ear!.cfg.prompt(ear!.cur);
  // the count, and the level the pool has widened to
  const lv=earLevels();
  const c=document.getElementById('ear-count'); if(c) c.textContent=t('ear_level').replace('{n}', earLevel()+1).replace('{m}', lv.length)+' · '+Math.min(ear!.done+1, ear!.total)+' / '+ear!.total;
  // the first-run instruction, folded behind ? for a regular; with the mic, the guitar answers
  const h=document.getElementById('ear-hint'); if(h) h.textContent=t(earMic.on ? 'ear_hint_mic' : (micSupported() ? 'ear_hint' : 'ear_hint_nomic'));
  const fb=document.getElementById('ear-feedback'); if(fb){ fb.textContent=''; fb.className='ear-feedback'; }
  const nx=document.getElementById('ear-next'); if(nx) nx.hidden=true;
  renderEarChoices();
}
function renderEarChoices(): void {
  const host=document.getElementById('ear-choices'); if(!host) return;
  const list=ear!.cfg.choices();
  host.className='ear-choices ear-'+ear!.type;
  host.innerHTML=list.map(o=>{
    const aria=o.label || o.html;
    return `<button type="button" class="btn ear-choice" data-key="${o.key}" aria-label="${aria}"${o.label?` title="${o.label}"`:''}>${o.html}</button>`;
  }).join('');
}
function renderEarAnswered(chosenKey: string, correct: boolean): void {
  const host=document.getElementById('ear-choices');
  if(host) host.querySelectorAll<HTMLButtonElement>('.ear-choice').forEach(b=>{
    b.disabled=true;
    if(b.dataset.key===ear!.cur!.key) b.classList.add('correct');
    if(b.dataset.key===chosenKey && !correct) b.classList.add('wrong');
  });
  const fb=document.getElementById('ear-feedback');
  if(fb){
    const heard=ear!.heard!=null ? t('ear_heard').replace('{x}', earHeardLabel(ear!.heard)) : null;
    fb.textContent = correct ? (t('ear_right')+(heard ? ' · '+heard : ''))
                   : heard ? heard+' · '+t('ear_answer_was').replace('{x}', earAnswerLabel())
                   : (t('ear_wrong')+' · '+earAnswerLabel());
    fb.className='ear-feedback '+(correct?'good':'bad');
  }
  const nx=document.getElementById('ear-next');
  if(nx){ nx.hidden=false; nx.innerHTML = ear!.queue.length ? (t('ear_next')+' &rarr;') : t('drill_done'); }
}
function renderEarSummary(elapsed: number, acc: number): void {
  renderDrillSummary('ear-summary', 'ear-active', { review:earReview(), again:()=>startTrack('scaledeg'), stats:[
    [Math.round(acc*100)+'%', t('drill_score')],
    [ear!.correctPrompts+' / '+ear!.total, t('ear_got')],
    [elapsed+'s', t('drill_time')] ] });
}
/* Where the misses are taught: a missed degree is read on the key's scale, shown as
   degrees. */
function earReview(): ReviewItem[] {
  if(!ear || !ear.missed.length) return [];
  return [{ label:earKeyName(), open:()=>{ openReference('scales','scale'); setGMode('deg'); } }];
}

/* ---- the mic: the guitar answers ---- */
function earMicToggle(): void { if(earMic.on) earMicStop(); else earMicStart(); }
function earMicStart(): void {
  if(earMic.on || earMic.starting) return;
  earMic.starting=true; earMic.on=true;
  earStatus('mic_asking');
  earMic.locker=pitchLocker(m=>earHeard(m));
  const locker=earMic.locker;
  // the prompt may be sounding right now: deaf until it has rung out
  locker.deafen(earPromptSec()*1000);
  pitchListen(m=>locker.feed(m)).then(r=>{
    earMic.starting=false;
    if(!earMic.on || !ear || earMic.locker!==locker){ if(r.ok) r.stop(); return; }
    if(!r.ok){ earMic.on=false; earMic.locker=null; earStatus(r.key); earRenderMic(); return; }
    earMic.live=r;
    earStatus(null);
    earRenderMic();
  });
  earRenderMic();
}
function earMicStop(): void {
  earMic.on=false; earMic.starting=false; earMic.locker=null;
  if(earMic.live){ earMic.live.stop(); earMic.live=null; }
  earStatus(null);
  if(ear) earRenderMic();
}
function earStatus(key: string | null): void {
  const el=document.getElementById('ear-status'); if(!el) return;
  if(key) el.dataset.key=key; else delete el.dataset.key;
  el.textContent=key ? t(key) : '';
  el.hidden=!key;
}
function earRenderMic(): void {
  const h=document.getElementById('ear-hint');
  if(h && ear && !ear.finished) h.textContent=t(earMic.on ? 'ear_hint_mic' : (micSupported() ? 'ear_hint' : 'ear_hint_nomic'));
  applyDrillCtx();
}
// re-localize an in-flight prompt on a language switch
function refreshEarLang(): void {
  if(ear && !ear.finished && !ear.answered) renderEarPrompt();
  const st=document.getElementById('ear-status');
  if(st && !st.hidden && st.dataset.key) st.textContent=t(st.dataset.key);
}

/* in-drill controls, wired once at load */
registerDrill({ id:'ear', area:'ear-area',
                begin:beginEar, end:endEar, isActive:()=>!!ear, refreshLang:refreshEarLang,
                // the strip's ▶ hears the prompt again — not a toggle
                play:earReplay, playKey:()=>'ear_replay',
                // scale degrees are heard in the key: the strip offers it, and a new key is heard at the next replay
                key:true,
                onKey:()=>{ if(ear && !ear.answered && !ear.finished) renderEarPrompt(); },
                // the guitar can answer: it listens for pitch, so latency calibration is not offered
                latency:false,
                mic:()=>micSupported(), micOn:()=>earMic.on, micListening:()=>!!earMic.live, onMic:earMicToggle,
                /* the track keeps its historic session id `ear-degree` */
                tracks:[
                  { id:'scaledeg', kind:'recall', items:'sdeg', sess:'ear-degree', label:'ear_degrees', arg:'degree', scored:'mic' }
                ] });

(function initEar(){
  const area=document.getElementById('ear-area'); if(!area) return;
  const wire=(id: string,fn: () => void)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
  wire('ear-next',   earNext);
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden && earMic.on) earMicStop(); });
  const ch=document.getElementById('ear-choices');
  if(ch) ch.addEventListener('click', e=>{ const b=(e.target as Element).closest<HTMLButtonElement>('.ear-choice'); if(b && !b.disabled) earAnswer(b.dataset.key!); });
})();
