/* ===================== Drill: Song chords by ear =====================
   Hear a short progression in the key and name its chords, the way you work out a song
   by ear: the first chord is always the tonic (it gives you the key), then each chord
   after it is named by its degree — "I–vi–IV–V". This is what Chord quality by ear grew
   into: hearing one chord's quality on its own is a step towards it, but the skill a
   guitarist takes away from the app is "that song goes I–V–vi–IV, so in G it is G D Em C".

   The progressions are the ones songs are built on, in stages: I IV V; then vi; then
   ii (ii–V–I); then iii; then the same functions as seventh chords. A minor key has its
   own: i iv V (harmonic minor's major V, as songs play it); then ♭VI ♭VII; then ♭III;
   then ii°; then sevenths. A stage is passed by two rounds in a row at ST_PASS_PCT or
   better (13-stages.js).

   Each named chord is a learner item ("sch:IV", "sch:bVI"), the round a session
   (songchords:<stage>). */

const SCH_LEN = 6;              // progressions in a round
const SCH_CHORD_SEC = 1.15;     // each chord sounds this long (two strums)
/* by scale degree (0-based); the minor V is the major one, as songs play it */
const SCH_STAGES = {
  maj: [
    { id:'145',  degs:[0,3,4],         progs:[[0,3,4,0],[0,4,3,0],[0,3,0,4],[0,4,0,3],[0,3,4,3],[0,0,3,4]] },
    { id:'vi',   degs:[0,3,4,5],       progs:[[0,5,3,4],[0,4,5,3],[0,3,5,4],[0,5,4,3],[0,3,4,5],[0,5,3,0]] },
    { id:'ii',   degs:[0,1,3,4,5],     progs:[[0,1,4,0],[0,5,1,4],[0,3,1,4],[0,1,3,4],[0,5,3,1],[0,1,4,5]] },
    { id:'iii',  degs:[0,1,2,3,4,5],   progs:[[0,2,3,4],[0,2,5,3],[0,4,5,2],[0,2,1,4],[0,5,2,3],[0,3,2,5]] },
    { id:'sev',  degs:[0,1,2,3,4,5],   sev:true, progs:[[0,1,4,0],[0,5,1,4],[0,3,1,4],[0,2,5,1],[0,5,3,4],[0,1,2,3]] },
  ],
  min: [
    { id:'145',  degs:[0,3,4],         progs:[[0,3,4,0],[0,4,3,0],[0,3,0,4],[0,4,0,3],[0,3,4,3],[0,0,3,4]] },
    { id:'67',   degs:[0,3,4,5,6],     progs:[[0,5,6,0],[0,6,5,6],[0,3,6,0],[0,5,3,4],[0,6,5,4],[0,5,6,4]] },
    { id:'III',  degs:[0,2,3,4,5,6],   progs:[[0,5,2,6],[0,2,6,3],[0,6,2,5],[0,2,3,4],[0,5,2,4],[0,6,5,2]] },
    { id:'ii',   degs:[0,1,2,3,4,5,6], progs:[[0,1,4,0],[0,3,1,4],[0,5,1,4],[0,1,5,4],[0,6,1,4],[0,2,1,4]] },
    { id:'sev',  degs:[0,1,2,3,4,5,6], sev:true, progs:[[0,1,4,0],[0,3,1,4],[0,5,1,4],[0,5,6,0],[0,2,5,1],[0,3,6,2]] },
  ],
};
/* a triad's seventh chord: major → maj7 (the dominant → 7), minor → m7, dim → m7♭5 */
const QI_MAJ=0, QI_MIN=1, QI_DOM7=6, QI_MAJ7=7, QI_MIN7=8, QI_HDIM7=9, QI_DIM=10;

let sch = null;
// sch = { stage, queue:[[deg…]…], total, done, cur:{prog, slot, picks:[deg|null]}, answered,
//         right, slots, wrong:{}, finished, fresh }

function schMode(){ return isMajorFamily(scIdx) ? 'maj' : 'min'; }
function schStages(){ return SCH_STAGES[schMode()]; }
function schStageId(){ return 'songchords-'+schMode(); }
function schStageNow(){ return stageAt(schStageId(), schStages().length); }
function schStageName(st){ return t('sch_st_'+schMode()+'_'+st.id); }
/* The key's chords by degree, from its plain major or natural minor (a mode is heard as
   its family: songs in Dorian or Mixolydian are still worked out against I or i), with a
   minor key's v made the major V. */
function schDegrees(){
  const sc=schMode()==='maj' ? MAJ_IV : MIN_IV;
  return diatonicTriads(keyRoot, sc).map(c=>{
    const off=sc[c.deg]-MAJ_IV[c.deg];
    let r=ROMAN[c.deg]; if(c.iv[1]===3) r=r.toLowerCase();
    r=(off<0?'♭':off>0?'♯':'')+r+(c.suf==='dim'?'°':c.suf==='aug'?'+':'');
    let qi=triadQi(c.iv);
    if(schMode()==='min' && c.deg===4 && qi===QI_MIN){ qi=QI_MAJ; r='V'; }
    return { deg:c.deg, roman:r, rootPc:c.rootPc, lbl:noteAscii(spellNote(keyLbl, c.rootPc, c.deg+1)), qi };
  });
}
function schKeyName(){ return noteTxt(keyLbl)+' '+t(schMode()==='maj' ? 'sch_key_maj' : 'sch_key_min'); }
function schSeventh(deg, qi){
  if(qi===QI_DIM) return QI_HDIM7;
  if(qi===QI_MIN) return QI_MIN7;
  if(qi===QI_MAJ) return (deg===4 || (schMode()==='min' && deg===6)) ? QI_DOM7 : QI_MAJ7;
  return qi;
}
/* the chord a degree is played as at this stage */
function schChord(deg, sev){
  const d=schDegrees()[deg]; const qi=sev ? schSeventh(deg, d.qi) : d.qi;
  return { deg, pc:d.rootPc, lbl:d.lbl, qi, roman:d.roman };
}
/* an item id is the roman numeral in ASCII ("sch:bVI", "sch:iio") */
function schItemId(deg){ return 'sch:'+schDegrees()[deg].roman.replace('♭','b').replace('♯','#').replace('°','o').replace('+','aug'); }
function schChordTxt(c){ return noteTxt(c.lbl)+QUALITIES[c.qi].short; }
/* the numeral as it is written: V7, Imaj7, ii7 (lower case already says minor), iiø7 */
function schRomanTxt(c){
  const s=QUALITIES[c.qi].short;
  if(QUALITIES[c.qi].grp!=='seventh') return c.roman;
  if(s==='m7♭5') return c.roman.replace('°','')+'ø7';
  return c.roman+(s==='m7' ? '7' : s);
}
function schBuildQueue(st){
  const out=[]; let last=null;
  while(out.length<SCH_LEN){
    let deal=earShuffle(st.progs);
    if(last && deal[0]===last && deal.length>1) deal=deal.slice(1).concat(deal[0]);
    deal.forEach(p=>{ if(out.length<SCH_LEN) out.push(p); });
    last=out[out.length-1];
  }
  return out;
}

/* ---- the round ---- */
function schBegin(){
  sch={ stage:schStageNow(), queue:[], total:0, done:0, cur:null, answered:false, right:0, slots:0, wrong:{}, finished:false, fresh:false };
  const act=document.getElementById('sch-active'), sum=document.getElementById('sch-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  schStart();
}
function schEnd(){ sch=null; }
function schStart(){
  if(!sch) return;
  const st=schStages()[schStageNow()];
  Object.assign(sch, { stage:schStageNow(), queue:schBuildQueue(st), done:0, right:0, slots:0, wrong:{}, finished:false, cur:null });
  sch.total=sch.queue.length;
  const act=document.getElementById('sch-active'), sum=document.getElementById('sch-summary');
  if(act) act.hidden=false; if(sum) sum.hidden=true;
  schNext();
}
function schNext(){
  if(!sch) return;
  if(!sch.queue.length){ schFinish(); return; }
  sch.cur={ prog:sch.queue.shift(), slot:1, picks:[] };
  sch.cur.picks[0]=0;           // the tonic is given: it is how you hear the key
  sch.answered=false;
  schRender();
  schReplay();
}
/* the progression on real grips that stay near each other, two strums a chord, and a
   bass root under each so the function is heard, not only the top note */
function schReplay(){
  if(!sch || !sch.cur) return;
  const ctx=audio(); if(!ctx) return;
  const st=schStages()[sch.stage], chords=sch.cur.prog.map(d=>schChord(d, st.sev));
  const grips=gripsFor(chords.map(c=>({ pc:c.pc, qi:c.qi })));
  const now=ctx.currentTime+0.05, L=SCH_CHORD_SEC;
  grips.forEach((m,i)=>{
    const t0=now+i*L;
    strumMidi(m, t0, 0.8, 0.02, +1, L*0.55);
    strumMidi(m, t0+L*0.5, 0.6, 0.016, +1, L*0.6);
    pluckAt(36+chords[i].pc+(chords[i].pc<4 ? 12 : 0), t0, L*0.95, 0.7);
  });
}
function schPick(deg){
  if(!sch || !sch.cur || sch.answered) return;
  const c=sch.cur, want=c.prog[c.slot], ok=deg===want;
  recordAttempt(schItemId(want), ok);
  sch.slots++; if(ok) sch.right++; else sch.wrong[want]=1;
  c.picks[c.slot]=deg;
  playCue(ok ? 'correct' : 'wrong');
  c.slot++;
  if(c.slot>=c.prog.length){ sch.answered=true; sch.done++; }
  schRender();
}
function schFinish(){
  sch.finished=true; sch.cur=null;
  const pct=sch.slots ? Math.round(sch.right/sch.slots*100) : 0;
  const st=schStages()[sch.stage];
  drillRecord('songchords:'+schMode()+'-'+st.id, pct);
  const moved=stageRun(schStageId(), pct>=ST_PASS_PCT, schStages().length);
  saveState();
  sch.fresh = moved==='up';
  schRenderSummary(pct);
}

/* ---- DOM paint ---- */
function schRender(){
  if(!sch) return;
  const stages=schStages(), st=stages[sch.stage];
  renderStageRow('sch-stages', 'sch-stage-desc', schStageId(), stages.map(s=>({ name:schStageName(s) })), 'st_how_round',
    ()=>{ if(sch){ sch.fresh=false; schStart(); } }, sch.fresh);
  const p=document.getElementById('sch-prompt');
  if(p) p.textContent=t('sch_prompt').replace('{k}', schKeyName());
  const cnt=document.getElementById('sch-count');
  if(cnt) cnt.textContent=sch.cur ? Math.min(sch.done+1, sch.total)+' / '+sch.total : '';
  const h=document.getElementById('sch-hint'); if(h) h.textContent=t('sch_hint');
  // the slots: the tonic given, the ones named so far marked right or wrong, the next one open
  const slots=document.getElementById('sch-slots');
  if(slots && sch.cur){
    const c=sch.cur;
    slots.innerHTML=c.prog.map((d,i)=>{
      const real=schChord(d, st.sev), picked=c.picks[i];
      let cls='sch-slot', txt='?';
      if(i===0){ cls+=' given'; txt=schRomanTxt(real); }
      else if(picked!=null){ cls+=picked===d ? ' right' : ' wrong'; txt=schRomanTxt(schChord(picked, st.sev)); }
      else if(i===c.slot) cls+=' now';
      const under = (i===0 || picked!=null) ? '<span class="sch-name">'+(sch.answered || i===0 ? schChordTxt(real) : '')+'</span>' : '<span class="sch-name"></span>';
      const fix = sch.answered && picked!=null && picked!==d ? '<span class="sch-fix">'+schRomanTxt(real)+'</span>' : '';
      return '<div class="'+cls+'" aria-label="'+t('sch_slot').replace('{n}', i+1)+'"><b>'+txt+'</b>'+fix+under+'</div>';
    }).join('<span class="sch-dash" aria-hidden="true">–</span>');
  }
  // the choices: the stage's chords, as numeral and name in this key
  const host=document.getElementById('sch-choices');
  if(host){
    host.innerHTML=st.degs.filter(d=>d!==0 || st.progs.some(pr=>pr.slice(1).includes(0))).map(d=>{
      const c=schChord(d, st.sev);
      return '<button type="button" class="btn ear-choice sch-choice" data-deg="'+d+'"'+(sch.answered||!sch.cur?' disabled':'')+
        ' aria-label="'+schRomanTxt(c)+' ('+schChordTxt(c)+')"><b>'+schRomanTxt(c)+'</b><small>'+schChordTxt(c)+'</small></button>';
    }).join('');
  }
  const fb=document.getElementById('sch-feedback');
  if(fb){
    if(sch.answered && sch.cur){
      const ok=sch.cur.prog.every((d,i)=>sch.cur.picks[i]===d);
      fb.textContent=(ok ? t('ear_right') : t('ear_wrong'))+' · '+sch.cur.prog.map(d=>schChordTxt(schChord(d, st.sev))).join(' – ');
      fb.className='ear-feedback '+(ok ? 'good' : 'bad');
    } else { fb.textContent=''; fb.className='ear-feedback'; }
  }
  const nx=document.getElementById('sch-next');
  if(nx){ nx.hidden=!sch.answered; nx.innerHTML=sch.queue.length ? t('ear_next')+' &rarr;' : t('drill_done'); }
  applyDrillCtx();
}
function schRenderSummary(pct){
  const missed=Object.keys(sch.wrong).map(Number);
  const st=schStages()[sch.stage];
  const review=missed.length ? missed.map(d=>{ const c=schChord(d, st.sev);
    return { label:schRomanTxt(c)+' · '+schChordTxt(c), open:()=>{ chVoicing=0; chTriads=false; setChord(c.pc, c.lbl, c.qi); openReference('harmony','chords'); } }; }) : [];
  renderDrillSummary('sch-summary', 'sch-active', { review, again:schStart, stats:[
    [pct+'%', t('drill_score')],
    [sch.right+' / '+sch.slots, t('sch_named')],
    [t('st_n').replace('{n}', schStageNow()+1).replace('{m}', schStages().length), sch.fresh ? t('st_new') : schStageName(schStages()[schStageNow()])] ] });
}
function schRefreshLang(){ if(sch && !sch.finished) schRender(); }

registerDrill({ id:'songchords', area:'sch-area', setup:'sch-setup',
                begin:schBegin, end:schEnd, isActive:()=>!!sch, refreshLang:schRefreshLang,
                // the strip's ▶ hears the progression again
                play:schReplay, playKey:()=>'ear_replay',
                // the chords are the key's: a new key is heard from the next progression on
                key:true, onKey:()=>{ if(sch && !sch.finished){ if(sch.stage!==schStageNow()) schStart(); else schRender(); } },
                tracks:[{ id:'songchords', kind:'recall', items:'sch', sess:'songchords', label:'sch_title' }] });

(function initSongChords(){
  const area=document.getElementById('sch-area'); if(!area) return;
  const ch=document.getElementById('sch-choices');
  if(ch) ch.addEventListener('click', e=>{ const b=e.target.closest('.sch-choice'); if(b && !b.disabled) schPick(+b.dataset.deg); });
  const nx=document.getElementById('sch-next'); if(nx) nx.onclick=()=>{ if(sch && sch.answered) schNext(); };
})();
