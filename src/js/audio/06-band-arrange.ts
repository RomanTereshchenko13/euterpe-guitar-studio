/* ===================== THE BAND'S ARRANGEMENT (v3.1) =====================
   What the backing band plays bar by bar, so ▶ sounds like a backing track rather than
   a machine: the drum voices a band needs beyond kick, snare and hat (open hat, crash,
   toms), the arrangement as data (bandBarPlan, barForm) and the player (playBandPlan,
   scheduleBar) that loopStrum / seqStrumStep in 06-backing call once a bar. */
import type { Meter } from '../core/04-constants.ts';
import { barSec, curMeter, meterGroupStarts, tempo } from '../core/04-constants.ts';
import { actx, audio, deferVoice, groove, makePanner, pluckAt } from './05-audio.ts';
import {
  bassNote, bassOn, fifthInterval, grooveOn, hatHit, kickHit, noiseAt, noiseBuf, snareHit,
} from './06-backing.ts';
import type { DrumKind } from './06-band-samples.ts';
import { drumSample } from './06-band-samples.ts';
import { QUALITIES } from '../theory/08-chords.ts';

/* open hi-hat: the same metal, left to ring ~0.3 s; the next closed hat chokes it */
/* ---- the shapes the arrangement is written in ---- */
type BassRole = 'R' | '5' | '8' | '3' | 'A';
type DrumHitKind = DrumKind | 'ghost';
type FillSize = 'small' | 'big';
/** [slot, direction (1 down, -1 up), velocity, hold (1: rings to the bar's end)] */
type CompHit = [slot: number, dir: number, vel: number, hold?: number];
/** [slot, role, length in slots] */
type BassStep = [slot: number, role: BassRole, len: number];
/** [offset in the fill's slots, drum, velocity] */
type FillHit = [at: number, kind: DrumHitKind, vel: number];
interface PlanComp { s: number; dir: number; vel: number; len: number; hold: boolean; top: boolean }
interface PlanBass { s: number; len: number; midi: number; vel: number; role: BassRole }
interface PlanDrum { s: number; kind: DrumHitKind; vel: number }
/** one bar of the band, as data (bandBarPlan) */
interface BandPlan { slots: number; comp: PlanComp[]; bass: PlanBass[]; drums: PlanDrum[] }
interface BarPlanOpts {
  meter: Meter; count: number; pc: number; qi: number; nextPc?: number | null;
  fill: FillSize | 'none'; fillVariant?: number; crash?: boolean; ending?: boolean;
  comp?: boolean; drums?: boolean; bass?: boolean;
}
/** what loopStrum / seqStrumStep ask scheduleBar for */
interface BarRequest {
  midis: number[]; pc: number; qi: number; nextPc?: number | null; count: number;
  progBars?: number; progBar?: number; ending?: boolean; comp?: boolean;
}
interface CompNote { s: number; midi: number; endS: number; hold: boolean; at: number; vel: number; dir: number }

let _openHat: { g: GainNode; end: number } | null=null;
function openHatHit(when: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?0.6:vel;
  const rec=drumSample('ohat', when, vel); if(rec){ _openHat=rec; return; }
  const src=ctx.createBufferSource(); src.buffer=noiseBuf();
  const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=6800;
  const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=9000; bp.Q.value=0.9;
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.2*vel, when+0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.32);
  const pan=makePanner(0.18);
  src.connect(hp).connect(bp).connect(g); if(pan){ g.connect(pan); pan.connect(groove); } else { g.connect(groove); }
  src.start(when, noiseAt(0.36)); src.stop(when+0.36);
  _openHat={ g, end:when+0.36 };
}
export function chokeOpenHat(when: number): void {
  const o=_openHat; if(!o || o.end<=when) return; _openHat=null;
  try{ o.g.gain.cancelScheduledValues(when); o.g.gain.setTargetAtTime(0.0001, when, 0.012); }catch(e){ /* gone */ }
}
/* crash: a long, bright wash of noise to mark the top of a phrase */
function crashHit(when: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?0.8:vel;
  if(drumSample('crash', when, vel)) return;
  const src=ctx.createBufferSource(); src.buffer=noiseBuf();
  const hp=ctx.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=4200;
  const pk=ctx.createBiquadFilter(); pk.type='peaking'; pk.frequency.value=7500; pk.Q.value=0.8; pk.gain.value=5;
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.24*vel, when+0.004);
  g.gain.exponentialRampToValueAtTime(0.07*vel, when+0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, when+1.8);
  const pan=makePanner(-0.3);
  src.connect(hp).connect(pk).connect(g); if(pan){ g.connect(pan); pan.connect(groove); } else { g.connect(groove); }
  src.start(when, noiseAt(1.85)); src.stop(when+1.85);
}
/* tom: a sine falling in pitch with a little skin noise; pitch 0 = high, 1 = mid, 2 = floor */
function tomHit(when: number, pitch: number, vel?: number | null): void {
  const ctx=audio(); if(!ctx) return; vel=vel==null?0.8:vel;
  if(drumSample(('tom'+pitch) as DrumKind, when, vel)) return;
  const f=[220, 165, 115][pitch]||165;
  const o=ctx.createOscillator(); o.type='sine';
  o.frequency.setValueAtTime(f*1.35, when); o.frequency.exponentialRampToValueAtTime(f, when+0.05);
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.55*vel, when+0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, when+0.32);
  const pan=makePanner([0.22, 0, -0.22][pitch]||0);
  o.connect(g); if(pan){ g.connect(pan); pan.connect(groove); } else { g.connect(groove); }
  o.start(when); o.stop(when+0.35);
  const n=ctx.createBufferSource(); n.buffer=noiseBuf();
  const bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=f*6; bp.Q.value=1;
  const ng=ctx.createGain();
  ng.gain.setValueAtTime(0.0001, when);
  ng.gain.exponentialRampToValueAtTime(0.12*vel, when+0.002);
  ng.gain.exponentialRampToValueAtTime(0.0001, when+0.04);
  n.connect(bp).connect(ng).connect(groove); n.start(when, Math.random()*0.04); n.stop(when+0.05);
}

/* ---- the arrangement: what each part plays in one bar ----
   The bar is a grid of eighth notes (slots): 2 per beat in x/4, 1 per pulse in x/8.
   Patterns are written per meter in slots; a slot may be fractional (a sixteenth in a
   fill). Which variant plays follows the bar's place in the phrase (count), so a phrase
   of 4 bars breathes: a plain bar, a busier one, a plain one, then a turnaround with a
   small fill; every 8th bar (and the last bar before a progression of 4+ bars repeats)
   gets the big fill, and the bar after it a crash. Roles in a bass line: R root, 5 the
   chord's own fifth, 8 the octave, 3 the chord's third (its fifth where it has none),
   A an approach note a semitone from the next chord's root. */
export const COMP_PATTERNS: Record<string, CompHit[][]>={
  '2/4':  [ [[0,1,0.9],[1,-1,0.42],[2,1,0.7],[3,-1,0.45]], [[0,1,0.9],[2,1,0.66],[3,-1,0.45]], [[0,1,0.9],[2,1,0.82,1]] ],
  '3/4':  [ [[0,1,0.9],[2,1,0.64],[3,-1,0.42],[4,1,0.64],[5,-1,0.45]], [[0,1,0.9],[2,1,0.6],[4,1,0.62]], [[0,1,0.9],[2,1,0.66],[4,1,0.82,1]] ],
  '4/4':  [ [[0,1,0.9],[2,1,0.68],[3,-1,0.48],[5,-1,0.5],[6,1,0.7],[7,-1,0.45]],
            [[0,1,0.92],[3,-1,0.5],[4,1,0.76],[5,-1,0.44],[7,-1,0.46]],
            [[0,1,0.9],[2,1,0.66],[3,-1,0.48],[4,1,0.86,1]] ],
  '6/8':  [ [[0,1,0.9],[2,-1,0.42],[3,1,0.7],[5,-1,0.45]], [[0,1,0.9],[3,1,0.7],[4,-1,0.42],[5,-1,0.44]], [[0,1,0.9],[3,1,0.84,1]] ],
  '12/8': [ [[0,1,0.9],[2,-1,0.42],[3,1,0.68],[5,-1,0.44],[6,1,0.78],[8,-1,0.42],[9,1,0.68],[11,-1,0.45]],
            [[0,1,0.9],[3,1,0.66],[4,-1,0.4],[5,-1,0.42],[6,1,0.76],[9,1,0.66],[10,-1,0.4],[11,-1,0.44]],
            [[0,1,0.9],[2,-1,0.42],[3,1,0.68],[5,-1,0.44],[6,1,0.76],[9,1,0.86,1]] ],
};
export const BASS_LINES: Record<string, BassStep[][]>={
  '2/4':  [ [[0,'R',2],[2,'5',1],[3,'A',1]], [[0,'R',3],[3,'A',1]], [[0,'R',2],[2,'5',2]] ],
  '3/4':  [ [[0,'R',2],[2,'5',2],[4,'R',1],[5,'A',1]], [[0,'R',3],[3,'5',2],[5,'A',1]], [[0,'R',2],[2,'8',2],[4,'5',2]] ],
  '4/4':  [ [[0,'R',3],[3,'R',1],[4,'5',2],[6,'R',1],[7,'A',1]],
            [[0,'R',2],[2,'8',2],[4,'5',2],[6,'3',1],[7,'A',1]],
            [[0,'R',4],[4,'5',3],[7,'A',1]] ],
  '6/8':  [ [[0,'R',2],[2,'R',1],[3,'5',2],[5,'A',1]], [[0,'R',3],[3,'5',2],[5,'A',1]], [[0,'R',3],[3,'5',3]] ],
  '12/8': [ [[0,'R',3],[3,'5',2],[5,'R',1],[6,'8',3],[9,'5',2],[11,'A',1]],
            [[0,'R',2],[2,'R',1],[3,'5',3],[6,'R',2],[8,'R',1],[9,'3',2],[11,'A',1]],
            [[0,'R',3],[3,'5',3],[6,'R',3],[9,'5',2],[11,'A',1]] ],
};
/* extra kicks a bar may add to the meter's own, by variant (never on the backbeat) */
const KICK_EXTRA: Record<string, number[][]>={ '2/4':[[],[3],[]], '3/4':[[],[5],[3]], '4/4':[[],[5],[3,7]], '6/8':[[],[5],[2]], '12/8':[[],[5,11],[8]] };
function slotsPerPulse(m: Meter): number { return m.unit===4 ? 2 : 1; }
/* everything the band plays in one bar, as data (slots, roles, velocities). o:
   { meter, count (bars since ▶), pc, qi, nextPc, fill:'none'|'small'|'big', crash, ending,
     comp (strum a pattern; otherwise one strum), drums, bass } */
export function bandBarPlan(o: BarPlanOpts): BandPlan {
  const m=o.meter, id=COMP_PATTERNS[m.id] ? m.id : '4/4', spp=slotsPerPulse(m), n=m.beats*spp;
  const inPhrase=o.count%4, turn=o.fill!=='none', ending=!!o.ending;
  const variant = turn ? 2 : (inPhrase===1 ? 1 : 0);
  // the phrase breathes: a touch softer in its middle, leaning into its last bar
  const dyn=[1, 0.93, 0.97, 1.03][inPhrase] * (o.count%8>=4 ? 1.03 : 1);
  const plan: BandPlan={ slots:n, comp:[], bass:[], drums:[] };
  // ---- guitar ----
  const pat: CompHit[] = ending ? [[0,1,0.95,1]] : (o.comp ? COMP_PATTERNS[id][variant] : [[0,1,0.9,1]]);
  if(COMP_PATTERNS[m.id] || !o.comp) pat.forEach((h,i)=>{
    const next = h[3] ? n : (i+1<pat.length ? pat[i+1][0] : n);
    plan.comp.push({ s:h[0], dir:h[1], vel:h[2]*dyn, len:next-h[0], hold:!!h[3], top:h[1]<0 });
  }); else {   // a meter with no pattern: a down on each group start
    meterGroupStarts().forEach(pi=>plan.comp.push({ s:pi*spp, dir:1, vel:(pi?0.7:0.9)*dyn, len:0, hold:false, top:false }));
    plan.comp.forEach((c,i,a)=>{ c.len=(i+1<a.length ? a[i+1].s : n)-c.s; });
  }
  // ---- bass ----
  if(o.bass){
    const q=QUALITIES[o.qi], k3=q.deg.indexOf(3), root=36+o.pc, fifth=fifthInterval(o.qi);
    const third = k3>=0 ? q.iv[k3] : fifth;
    const line: BassStep[] = ending ? [[0,'R',n]] : (BASS_LINES[id][variant] || BASS_LINES['4/4'][0]);
    line.forEach(([sl,role,len],i)=>{
      let midi=root;
      if(role==='5') midi=root+fifth;
      else if(role==='8') midi=root+12;
      else if(role==='3') midi=root+third;
      else if(role==='A'){
        if(o.nextPc==null || o.nextPc===o.pc) midi=root+(i%2 ? fifth : 12);     // the same chord again: the fifth or the octave
        else {
          let tgt=36+o.nextPc; if(Math.abs(tgt-root)>6) tgt += tgt>root ? -12 : 12;   // the next root, nearest to this one
          const below=(o.count%2===0);
          midi = below ? tgt-1 : tgt+1;
          if(midi<31 || midi>52) midi = below ? tgt+1 : tgt-1;
        }
      }
      if(sl<n) plan.bass.push({ s:sl, len:Math.min(len, n-sl), midi, vel:(sl===0 ? 0.95 : role==='A' ? 0.72 : 0.8)*dyn, role });
    });
  }
  // ---- drums ----
  if(o.drums){
    const kicks=new Set(m.kick.map(p=>p*spp)), snares=new Set(m.snare.map(p=>p*spp));
    if(!ending) (KICK_EXTRA[id]||[[]])[variant].forEach(sl=>{ if(sl<n && !snares.has(sl)) kicks.add(sl); });
    const region = o.fill==='big' ? (spp===2 ? 4 : 3) : o.fill==='small' ? 2 : 0;   // slots at the bar's end
    const fillFrom = n-region;
    if(ending){
      plan.drums.push({ s:0, kind:'crash', vel:0.95 }, { s:0, kind:'kick', vel:1 });
      return plan;
    }
    if(o.crash) plan.drums.push({ s:0, kind:'crash', vel:0.85*dyn });
    for(let sl=0; sl<n; sl++){
      if(region && sl>=fillFrom) break;
      const onBeat = sl%spp===0;
      if(!(o.crash && sl===0)){
        const openIt = !region && sl===n-1 && inPhrase===3 && !onBeat;
        plan.drums.push({ s:sl, kind:openIt ? 'ohat' : 'hat', vel:(sl===0 ? 0.95 : onBeat ? 0.72 : 0.46)*dyn });
      }
      if(kicks.has(sl)) plan.drums.push({ s:sl, kind:'kick', vel:(sl===0 ? 1 : onBeat ? 0.88 : 0.74)*dyn });
      if(snares.has(sl)) plan.drums.push({ s:sl, kind:'snare', vel:(inPhrase===3 ? 0.95 : 0.88)*dyn });
    }
    // a ghost note on the snare before a backbeat, every other bar
    if(variant===1) snares.forEach(sl=>{ const g=sl-0.5; if(g>0 && (!region || g<fillFrom)) plan.drums.push({ s:g, kind:'ghost', vel:0.2 }); });
    if(region){
      const lib=FILLS[o.fill as FillSize], f=lib[Math.max(0, Math.min(lib.length-1, o.fillVariant!|0))], scale=region/(o.fill==='big' ? 4 : 2);
      f.forEach(([at, kind, v])=>plan.drums.push({ s:fillFrom+at*scale, kind, vel:v*dyn }));
    }
  }
  return plan;
}
/* ---- fills ----
   Several of each length, so a turnaround isn't the same every time (v3.1): written over
   the fill's region in eighth-note slots (2 for a small fill, the bar's last beat in x/4;
   4 for a big one, its last two beats), scaled to the region the meter gives. A big fill
   is busier than a small one. pickFill() never plays the same one twice running. */
export const FILLS: Record<FillSize, FillHit[][]>={
  small: [
    [[0,'kick',0.85],[0,'snare',0.6],[0.5,'snare',0.7],[1,'tom0',0.8],[1.5,'tom2',0.9]],          // snare into toms
    [[0,'kick',0.8],[0,'snare',0.55],[0.5,'snare',0.65],[1,'snare',0.78],[1.5,'snare',0.92]],      // a snare build
    [[0,'kick',0.9],[0,'snare',0.95],[1,'kick',0.85],[1,'snare',0.95]],                            // two hits, room between
    [[0,'kick',0.85],[0.5,'snare',0.75],[1,'tom0',0.8],[1.5,'tom2',0.9]],                          // off the beat, then down
    [[0,'kick',0.8],[0,'tom0',0.75],[0.5,'tom1',0.8],[1,'tom2',0.85],[1.5,'kick',0.85],[1.5,'tom2',0.9]],   // toms only
  ],
  big: [
    [[0,'kick',0.85],[0,'snare',0.55],[0.5,'snare',0.6],[1,'tom0',0.65],[1.5,'tom0',0.7],[2,'tom1',0.75],[2.5,'tom1',0.8],[3,'tom2',0.88],[3.5,'tom2',0.95]],
    [[0,'kick',0.8],[0,'snare',0.5],[0.5,'snare',0.55],[1,'snare',0.6],[1.5,'snare',0.67],[2,'snare',0.74],[2.5,'snare',0.81],[3,'snare',0.88],[3.5,'snare',0.95]],
    [[0,'kick',0.9],[0,'snare',0.85],[1.5,'snare',0.8],[2,'tom0',0.8],[2.5,'tom0',0.82],[3,'kick',0.85],[3,'tom2',0.9],[3.5,'tom2',0.95]],   // syncopated
    [[0,'kick',0.85],[0,'snare',0.6],[2/3,'snare',0.66],[4/3,'snare',0.72],[2,'tom0',0.78],[8/3,'tom1',0.85],[10/3,'tom2',0.92]],          // triplets
    [[0,'kick',0.95],[0,'snare',0.95],[1,'kick',0.9],[2,'kick',0.95],[2,'snare',0.98],[3,'tom2',0.85],[3.5,'snare',0.9]],                // hits, a breath, then in
  ],
};
const _lastFill: Partial<Record<FillSize, number>>={};
export function pickFill(size: FillSize): number {
  const n=(FILLS[size]||[]).length; if(n<2) return 0;
  let k=Math.floor(Math.random()*(n-1));
  if(k>=(_lastFill[size]??-1)) k++;          // any but the last one
  if(k>=n) k=0;
  _lastFill[size]=k;
  return k;
}
/* which fill and crash a bar gets: count = bars since ▶; progBars/progBar place it in a
   progression (null for the single-chord loop) */
export function barForm(count: number, progBars: number, progBar: number): { fill: FillSize | 'none'; crash: boolean } {
  const lastOfProg = progBars>=4 && progBar===progBars-1;
  const fill = ((count+1)%8===0 || lastOfProg) ? 'big' : ((count+1)%4===0 ? 'small' : 'none');
  const crash = count===0 || count%8===0 || (progBars>=4 && progBar===0);
  return { fill, crash };
}
/* The arrangement plays many more notes than one strum and root–fifth a bar, so each part
   is trimmed to keep the old loudness into the bus compressor: hotter, it pumped (the mix
   ducking on every hit), which reads as the band choking. */
const BAND_TRIM={ comp:0.5, bass:1, drums:1 };
/* The guitar's notes for one bar's strums. Each string rings until the next strum that
   hits it again (or the bar ends): an upstrum catches only the top strings, so the low
   ones keep ringing under it, as on a real guitar; cutting every string at every strum
   made the chord stutter. A strum crosses the strings in ~25–50 ms (`at`, from the
   strum's time), starting a little early so the middle of the chord lands on the beat:
   slower reads as a rolled chord, and at eighth notes the strums blur into each other.
   Loudness comes from the pattern's accents; on top of them, one small variation per
   strum (±4 %) and a smaller one per string, not three stacked random ones. */
export function compNotes(plan: BandPlan, midis: number[]): CompNote[] {
  if(!midis.length) return [];
  const hits=plan.comp.map(c=>({ c, strings: c.top ? midis.slice(-Math.min(4, midis.length)) : midis.slice() }));
  const out: CompNote[]=[];
  hits.forEach((h, hi)=>{
    const c=h.c;
    const spread = c.top ? 0.005 : (c.s===0 || c.hold ? 0.009 : 0.007);
    const order = c.dir<0 ? h.strings.slice().reverse() : h.strings, n=order.length;
    const lead = -spread*(n-1)*0.4;                                                  // the chord's middle on the beat
    const vel=BAND_TRIM.comp*c.vel*(0.96+Math.random()*0.08);
    order.forEach((m, i)=>{
      let endS=plan.slots;
      if(!c.hold) for(let j=hi+1; j<hits.length; j++){ if(hits[j].strings.includes(m)){ endS=hits[j].c.s; break; } }
      let v=vel*(0.975+Math.random()*0.05) - i*0.01;
      if(c.dir>=0 && i>=n-2) v+=0.04;                                                 // brighten the top of a downstroke
      out.push({ s:c.s, midi:m, endS, hold:c.hold, at:lead+i*spread, vel:Math.max(0.2, v), dir:c.dir });
    });
  });
  return out;
}
/* ---- the groove: where each part sits against the beat ----
   Not random jitter: a fixed offset per part and place in the bar, as a rhythm section
   plays (hats a hair ahead push the time, the snare a hair behind makes it sit, the
   bass with the kick), and the downbeat on the grid. On top, one slow drift the whole
   band shares, bar to bar, a few ms: a band breathes together, it doesn't scatter.
   Offsets in seconds; `on` = on the beat, `off` = between beats. */
export const GROOVE: Record<string, { on: number; off: number }>={
  kick:  { on:0,      off:-0.002 },
  snare: { on:0.007,  off:0.005 },
  ghost: { on:0.004,  off:0.004 },
  hat:   { on:-0.002, off:-0.004 },
  ohat:  { on:-0.002, off:-0.004 },
  crash: { on:0,      off:0 },
  tom:   { on:0.002,  off:0.002 },
  bass:  { on:0.003,  off:0.001 },   // just after the kick it lands with: the two read as one hit
  comp:  { on:0,      off:0.002 },
};
let _bandDrift=0;
function bandDrift(count: number): number {
  if(count===0) _bandDrift=0;
  _bandDrift = Math.max(-0.004, Math.min(0.004, 0.6*_bandDrift + (Math.random()*2-1)*0.0016));
  return count===0 ? 0 : _bandDrift;
}
export function grooveAt(part: string, s: number, spp: number): number { const g=GROOVE[part]||GROOVE.comp; return s===0 ? 0 : (Math.abs(s/spp - Math.round(s/spp))<1e-6 ? g.on : g.off); }
/* ---- swing / shuffle ----
   In x/4 meters the second eighth of each beat moves late, towards a triplet: about 2:1
   at slow and medium tempos, closer to even as the tempo rises (drummers swing less
   when fast). x/8 meters are already in threes. A fill's sixteenths follow the same
   bend. Returns the slot position, in slots, where slot `s` is played. */
export function swingRatio(bpm: number): number { return bpm<=100 ? 2 : bpm>=180 ? 1.4 : 2-0.6*(bpm-100)/80; }
export function swingSlot(s: number, spp: number, ratio: number): number {
  if(spp!==2 || !ratio || ratio<=1) return s;
  const beat=Math.floor(s/2), b=s-2*beat;                   // b in [0, 2): where in the beat
  const split=2*ratio/(ratio+1);                            // where the beat's second eighth lands
  return 2*beat + (b<1 ? b*split : split+(b-1)*(2-split));
}
export let shuffleOn=false;
export function assignShuffleOn(v: typeof shuffleOn): void { shuffleOn=v; }
/* play one bar's plan from `when`. midis: the chord's grip, low → high. Each voice is built
   a beat or so before it sounds (deferVoice), not the whole bar at the bar line. */
function playBandPlan(plan: BandPlan, when: number, midis: number[], count?: number): void {
  const slot=barSec()/plan.slots, m=curMeter(), spp=slotsPerPulse(m);
  const ratio = shuffleOn ? swingRatio(tempo) : 0, drift=bandDrift(count||0);
  const at=(s: number, part: string)=>when + swingSlot(s, spp, ratio)*slot + grooveAt(part, s, spp) + (s===0 ? 0 : drift);
  const hv=()=>0.96+Math.random()*0.08;
  compNotes(plan, midis).forEach(x=>{
    const t0=at(x.s, 'comp'), ring = x.hold ? barSec()-x.s*slot+0.6 : Math.max(0.05, at(x.endS, 'comp')-t0)+0.06;
    deferVoice(t0, ()=>pluckAt(x.midi, Math.max(actx!.currentTime, t0+x.at), ring, x.vel, true));
  });
  const kickAt: Record<number, number>={}; plan.drums.forEach(d=>{ if(d.kind==='kick') kickAt[d.s]=at(d.s, 'kick'); });
  plan.bass.forEach(b=>{
    const t=(kickAt[b.s]!=null ? kickAt[b.s]+GROOVE.bass.on : at(b.s, 'bass'));
    const dur=Math.max(slot*0.6, (swingSlot(b.s+b.len, spp, ratio)-swingSlot(b.s, spp, ratio))*slot*0.9);
    const v=BAND_TRIM.bass*b.vel*hv();
    deferVoice(t, ()=>bassNote(t, b.midi, dur, v));
  });
  let tomN=0;
  plan.drums.forEach(d=>{
    const tom=d.kind.startsWith('tom');
    const t=at(d.s, tom ? 'tom' : d.kind) + (tom ? 0.0015*(tomN++) : 0);        // a fill drags a little, hit by hit
    const v=Math.min(1, BAND_TRIM.drums*d.vel*hv());
    deferVoice(t, ()=>{
      if(d.kind==='kick') kickHit(t, v);
      else if(d.kind==='snare' || d.kind==='ghost') snareHit(t, v);
      else if(d.kind==='hat') hatHit(t, v);
      else if(d.kind==='ohat') openHatHit(t, v);
      else if(d.kind==='crash') crashHit(t, v);
      else if(tom) tomHit(t, +d.kind.slice(3), v);
    });
  });
}
/* One bar under ▶ for a chord: the guitar's strums, and the bass and drums when they are
   on (`force` lays the bed whatever the toggles say). o: { midis, pc, qi, nextPc, count,
   progBars, progBar, ending, comp } */
export function scheduleBar(o: BarRequest, when: number, force?: boolean): BandPlan {
  const form=barForm(o.count, o.progBars||0, o.progBar||0);
  const plan=bandBarPlan({ meter:curMeter(), count:o.count, pc:o.pc, qi:o.qi, nextPc:o.nextPc,
    fill:form.fill, fillVariant:form.fill==='none' ? 0 : pickFill(form.fill),
    crash:form.crash, ending:!!o.ending, comp:!!o.comp, drums:force||grooveOn, bass:force||bassOn });
  playBandPlan(plan, when, o.midis, o.count);
  return plan;
}
