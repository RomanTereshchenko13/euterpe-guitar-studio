/* ===================== Drill: Ear training =====================
   Recognition by sound, two multiple-choice drills on one engine: hear a prompt, pick
   the answer, get cue feedback.
     • interval — two notes played melodically; name the interval.
     • chordq   — a chord arpeggiated then strummed; name its quality.
   A multiple-choice answer, never a timing window, so it is scored on accuracy. Each
   prompt is a learner item (interval:P5 / chordq:m7), so due items come back first.

     • degree — functional ear training: the key's cadence sets the tonic, then one note;
       name its scale degree. Hearing a note as "the 3rd of this key" is what playing by
       ear and improvising rest on, which an interval between two random notes doesn't
       teach (the approach of functional ear trainers).

   All start narrow and widen with mastery (EAR_LEVELS): the pool — and the answer grid —
   is every level up to the first one not yet mastered, and mastering an item means
   answering it right twice in a row. Intervals add direction as they widen: ascending
   from the start, descending from level 2, played together (harmonic) from level 3. */

/* The twelve ascending intervals. `name` (m2…P8) is the button label and the stable id
   tail (interval:P5); en/uk carry the full name, inline so the i18n check only guards
   the I18N table. */
const INTERVALS = [
  {st:1,  name:'m2', en:'Minor 2nd',   uk:'Мала секунда'},
  {st:2,  name:'M2', en:'Major 2nd',   uk:'Велика секунда'},
  {st:3,  name:'m3', en:'Minor 3rd',   uk:'Мала терція'},
  {st:4,  name:'M3', en:'Major 3rd',   uk:'Велика терція'},
  {st:5,  name:'P4', en:'Perfect 4th', uk:'Чиста кварта'},
  {st:6,  name:'TT', en:'Tritone',     uk:'Тритон'},
  {st:7,  name:'P5', en:'Perfect 5th', uk:'Чиста квінта'},
  {st:8,  name:'m6', en:'Minor 6th',   uk:'Мала секста'},
  {st:9,  name:'M6', en:'Major 6th',   uk:'Велика секста'},
  {st:10, name:'m7', en:'Minor 7th',   uk:'Мала септима'},
  {st:11, name:'M7', en:'Major 7th',   uk:'Велика септима'},
  {st:12, name:'P8', en:'Octave',      uk:'Октава'},
];
function earIvName(iv){ return lang==='en' ? iv.en : iv.uk; }

/* The qualities recognized, by index into QUALITIES. The id uses the short symbol
   ('maj' for the empty major suffix). */
const EAR_QUAL_IDX = [0, 1, 10, 12, 6, 7, 8, 9];   // maj · m · dim · aug · 7 · maj7 · m7 · m7♭5
function earQualKey(qi){ const q=QUALITIES[qi]; return 'chordq:'+(q.short||'maj'); }

/* The levels, cumulative: each adds its items once every item before it is mastered. */
const EAR_LEVELS = {
  interval: [['M3','P5','P8'], ['m3','P4'], ['M2','M6','m7'], ['m2','m6','M7','TT']].map(l=>l.map(n=>'interval:'+n)),
  chordq:   [[0,1], [10,12], [6,7,8], [9]].map(l=>l.map(earQualKey)),   // maj m · dim aug · 7 maj7 m7 · m7♭5
};
/* Scale degrees by ear: the levels follow the key's own scale — its 1 3 5, then 2 4,
   then 6 7, then the five notes outside it — so in A minor the first level is 1 ♭3 5.
   An item is the degree's distance from the tonic ("sdeg:b3"), the same ear fact in
   every key. A 5- or 6-note scale is heard against its family's seven. */
function earDegScale(){ const s=SCALES[scIdx].iv; return s.length===7 ? s : (isMajorFamily(scIdx) ? MAJ_IV : MIN_IV); }
function earDegKey(st){ return 'sdeg:'+DG_NAMES[st]; }
function earDegLevels(){
  const sc=earDegScale(), out=[[sc[0],sc[2],sc[4]], [sc[1],sc[3]], [sc[5],sc[6]], [...Array(12).keys()].filter(x=>!sc.includes(x))];
  return out.map(l=>l.map(earDegKey));
}
function earLevels(type){ return type==='degree' ? earDegLevels() : EAR_LEVELS[type]; }
const EAR_MASTERED = 2;      // right this many times in a row
function earMastered(key){ const it=learner.items[key]; return !!it && it.streak>=EAR_MASTERED; }
/* 0-based: the first level with an item not yet mastered (the last when all are) */
function earLevel(type){
  const lv=earLevels(type); let k=0;
  while(k<lv.length-1 && lv[k].every(earMastered)) k++;
  return k;
}
function earPool(type){ return [].concat(...earLevels(type).slice(0, earLevel(type)+1)); }
function earKeyName(){ return noteTxt(keyLbl)+' '+sKeyName(SCALES[scIdx]); }
/* the ways an interval can be played, by the level they arrive at */
const EAR_DIRS = [{ id:'up', from:0 }, { id:'down', from:1 }, { id:'harm', from:2 }];

/* per-type config; the engine below only reads cfg.pool/make/play/choices/prompt */
const EAR = {
  interval: {
    len:8, sess:'ear-interval',
    prompt:cur=>t('ear_int_prompt')+(cur && cur.dir!=='up' ? ' · '+t('ear_dir_'+cur.dir) : ''),
    pool:()=>earPool('interval'),
    make(key){ const iv=INTERVALS.find(x=>'interval:'+x.name===key);
      const lv=earLevel('interval'), dirs=EAR_DIRS.filter(d=>d.from<=lv);
      const dir=dirs[Math.floor(Math.random()*dirs.length)].id;
      const base=(dir==='down' ? 60 : 48)+Math.floor(Math.random()*13); return {key, iv, base, dir}; },
    play(cur){
      const lo=cur.dir==='down' ? cur.base-cur.iv.st : cur.base, hi=lo+cur.iv.st;
      if(cur.dir==='harm'){ pluck(lo, 0, 1.8); pluck(hi, 0.01, 1.8); }                         // together
      else if(cur.dir==='down'){ pluck(hi, 0, 1.5); pluck(lo, 0.6, 1.5); }                    // melodic, descending
      else { pluck(lo, 0, 1.5); pluck(hi, 0.6, 1.5); } },                                       // melodic, ascending
    choices(){ const pool=earPool('interval');
      return INTERVALS.filter(iv=>pool.includes('interval:'+iv.name)).map(iv=>({ key:'interval:'+iv.name, html:iv.name, label:earIvName(iv) })); }
  },
  degree: {
    len:10, sess:'ear-degree',
    prompt:()=>t('ear_deg_prompt').replace('{k}', earKeyName()),
    pool:()=>earPool('degree'),
    make(key){ return { key, st:DG_NAMES.indexOf(key.slice(5)) }; },
    /* the cadence on real grips, then the note. Read from the key at play time, so a key
       picked mid-round is heard at once; the tonic sits in the guitar's middle (E3–D♯4). */
    play(cur){
      const ctx=audio(); if(!ctx) return;
      const bt=0.48, cad=keyCadence(), now=ctx.currentTime+0.02;
      gripsFor(cad.map(c=>({ pc:mod(keyRoot+c.off,12), qi:c.qi }))).forEach((m,i)=>strumMidi(m, now+i*bt, i===3?0.8:0.7, 0.018, +1, i===3?1.2:bt*1.3));
      let tonic=48+keyRoot; if(tonic<52) tonic+=12;
      pluck(tonic+cur.st, 4*bt+0.75, 1.8, 1); },
    choices(){ const pool=earPool('degree');
      return [...Array(12).keys()].filter(st=>pool.includes(earDegKey(st)))
        .map(st=>({ key:earDegKey(st), html:degTxt(DG_NAMES[st]), label:t('ear_deg_n').replace('{d}', degTxt(DG_NAMES[st])) })); }
  },
  chordq: {
    len:8, sess:'ear-chordq', prompt:()=>t('ear_chord_prompt'),
    pool:()=>earPool('chordq'),
    make(key){ const qi=EAR_QUAL_IDX.find(i=>earQualKey(i)===key); const root=Math.floor(Math.random()*12); return {key, qi, root, base:48+root}; },
    play(cur){ const q=QUALITIES[cur.qi], n=q.iv.length;
      q.iv.forEach((iv,i)=>pluck(cur.base+iv, i*0.16, 1.6));                                    // arpeggio up
      q.iv.forEach(iv=>pluck(cur.base+iv, n*0.16+0.28, 1.9)); },                                // then the block
    choices(){ const pool=earPool('chordq');
      return EAR_QUAL_IDX.filter(qi=>pool.includes(earQualKey(qi))).map(qi=>{ const q=QUALITIES[qi]; return { key:earQualKey(qi), html:(q.short||'maj'), label:qName(q) }; }); }
  }
};

let ear = null;
// ear = { type, cfg, queue:[itemKey…], total, done, correctPrompts, totalWrong,
//         startT, finished, cur, answered, missed:[cur…] }

function earShuffle(a){ a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const tmp=a[i]; a[i]=a[j]; a[j]=tmp; } return a; }
/* SRS-weighted queue: due items first, then the rest, each shuffled; a narrow pool is
   dealt again (never the same prompt twice running) until the round is full */
function buildEarQueue(keys, len){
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

function beginEar(type){
  const cfg=EAR[type]; if(!cfg) return;
  ear={ type, cfg, queue:buildEarQueue(cfg.pool(), cfg.len), total:0, done:0, correctPrompts:0, totalWrong:0, startT:Date.now(), finished:false, cur:null, answered:false, missed:[] };
  ear.total=ear.queue.length;
  const act=document.getElementById('ear-active'), sum=document.getElementById('ear-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  nextEarPrompt();
}
function endEar(){ ear=null; }
function nextEarPrompt(){
  if(!ear.queue.length){ finishEar(); return; }
  ear.answered=false;
  ear.cur=ear.cfg.make(ear.queue.shift());
  renderEarPrompt();
  earReplay();                 // auto-play the prompt (rides the start/Next click gesture)
}
function earReplay(){ if(ear && ear.cur){ audio(); ear.cfg.play(ear.cur); } }

// one guess: score it, record it, reveal the answer + Next; the last Next finishes
function earAnswer(key){
  if(!ear || ear.finished || ear.answered) return;
  ear.answered=true;
  const correct = key===ear.cur.key;
  recordAttempt(ear.cur.key, correct);
  ear.done++; if(correct) ear.correctPrompts++; else { ear.totalWrong++; ear.missed.push(ear.cur); }
  playCue(correct?'correct':'wrong');
  renderEarAnswered(key, correct);
}
function earNext(){ if(!ear || !ear.answered) return; nextEarPrompt(); }
function finishEar(){
  ear.finished=true;
  const elapsed=Math.max(0, Math.round((Date.now()-ear.startT)/1000));
  const acc=ear.total ? ear.correctPrompts/ear.total : 0;
  drillRecord(ear.cfg.sess, Math.round(acc*100));
  renderEarSummary(elapsed, acc);
}

// human label of the current correct answer, for the feedback line
function earAnswerLabel(){
  if(!ear || !ear.cur) return '';
  if(ear.type==='interval') return earIvName(ear.cur.iv);
  if(ear.type==='chordq')   return noteTxt(ROOTS[ear.cur.root])+' '+qName(QUALITIES[ear.cur.qi]);
  if(ear.type==='degree')   return degTxt(DG_NAMES[ear.cur.st])+' ('+noteTxt(NOTES[mod(keyRoot+ear.cur.st,12)])+')';
  return '';
}

/* ---- DOM paint ---- */
function renderEarPrompt(){
  const p=document.getElementById('ear-prompt'); if(p) p.textContent=ear.cfg.prompt(ear.cur);
  // the count, and the level the pool has widened to
  const lv=earLevels(ear.type);
  const c=document.getElementById('ear-count'); if(c) c.textContent=t('ear_level').replace('{n}', earLevel(ear.type)+1).replace('{m}', lv.length)+' · '+Math.min(ear.done+1, ear.total)+' / '+ear.total;
  // the first-run instruction, folded behind ? for a regular
  const h=document.getElementById('ear-hint'); if(h) h.textContent=t('ear_hint');
  const fb=document.getElementById('ear-feedback'); if(fb){ fb.textContent=''; fb.className='ear-feedback'; }
  const nx=document.getElementById('ear-next'); if(nx) nx.hidden=true;
  renderEarChoices();
}
function renderEarChoices(){
  const host=document.getElementById('ear-choices'); if(!host) return;
  const list=ear.cfg.choices();
  host.className='ear-choices ear-'+ear.type;
  host.innerHTML=list.map(o=>{
    const aria=o.label || o.html;
    return `<button type="button" class="btn ear-choice" data-key="${o.key}" aria-label="${aria}"${o.label?` title="${o.label}"`:''}>${o.html}</button>`;
  }).join('');
}
function renderEarAnswered(chosenKey, correct){
  const host=document.getElementById('ear-choices');
  if(host) host.querySelectorAll('.ear-choice').forEach(b=>{
    b.disabled=true;
    if(b.dataset.key===ear.cur.key) b.classList.add('correct');
    if(b.dataset.key===chosenKey && !correct) b.classList.add('wrong');
  });
  const fb=document.getElementById('ear-feedback');
  if(fb){ fb.textContent = correct ? t('ear_right') : (t('ear_wrong')+' · '+earAnswerLabel()); fb.className='ear-feedback '+(correct?'good':'bad'); }
  const nx=document.getElementById('ear-next');
  if(nx){ nx.hidden=false; nx.innerHTML = ear.queue.length ? (t('ear_next')+' &rarr;') : t('drill_done'); }
}
function renderEarSummary(elapsed, acc){
  const type=ear.type;
  renderDrillSummary('ear-summary', 'ear-active', { review:earReview(), again:()=>drillOpen(drillById('ear'), type), stats:[
    [Math.round(acc*100)+'%', t('drill_score')],
    [ear.correctPrompts+' / '+ear.total, t('ear_got')],
    [elapsed+'s', t('drill_time')] ] });
}
/* Where the misses are taught: intervals are Chord tones read as intervals (the
   Intervals display); a missed chord quality opens Chord tones on that quality, in the
   player's own key. One button per distinct miss. */
function earReview(){
  if(!ear || !ear.missed.length) return [];
  if(ear.type==='interval') return [{ label:t('view_chords'),
    open:()=>{ openReference('harmony','chords'); setGMode('deg'); } }];
  // a missed degree is read on the key's scale, shown as degrees
  if(ear.type==='degree') return [{ label:earKeyName(),
    open:()=>{ openReference('scales','scale'); setGMode('deg'); } }];
  const qis=[...new Set(ear.missed.map(c=>c.qi))];
  return qis.map(qi=>({ label:noteTxt(keyLbl)+(QUALITIES[qi].short||''),
    open:()=>{ chVoicing=0; chTriads=false; setChord(keyRoot, keyLbl, qi); openReference('harmony','chords'); } }));
}
// re-localize an in-flight prompt on a language switch
function refreshEarLang(){ if(ear && !ear.finished && !ear.answered) renderEarPrompt(); }

/* in-drill controls, wired once at load */
registerDrill({ id:'ear', area:'ear-area',
                begin:beginEar, end:endEar, isActive:()=>!!ear, refreshLang:refreshEarLang,
                // the strip's ▶ hears the prompt again — not a toggle
                play:earReplay, playKey:()=>'ear_replay',
                // scale degrees are heard in the key: the strip offers it, and a new key is heard at the next replay
                key:()=>!!ear && ear.type==='degree',
                onKey:()=>{ if(ear && ear.type==='degree' && !ear.answered) renderEarPrompt(); },
                /* three tracks, three SRS queues; session ids keep their historic `ear-` prefix */
                tracks:[
                  { id:'scaledeg', kind:'recall', items:'sdeg',     sess:'ear-degree',   label:'ear_degrees',   arg:'degree' },
                  { id:'interval', kind:'recall', items:'interval', sess:'ear-interval', label:'ear_intervals', arg:'interval' },
                  { id:'chordq',   kind:'recall', items:'chordq',   sess:'ear-chordq',   label:'ear_chords',    arg:'chordq' }
                ] });

(function initEar(){
  const area=document.getElementById('ear-area'); if(!area) return;
  const wire=(id,fn)=>{ const el=document.getElementById(id); if(el) el.onclick=fn; };
  wire('ear-next',   earNext);
  const ch=document.getElementById('ear-choices');
  if(ch) ch.addEventListener('click', e=>{ const b=e.target.closest('.ear-choice'); if(b && !b.disabled) earAnswer(b.dataset.key); });
})();
