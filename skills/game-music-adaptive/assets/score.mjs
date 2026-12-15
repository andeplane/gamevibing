import {pieceFor,motif} from './pieces.mjs';
// Tides. A bar is six eighth notes. All modes in a theme share a tonic and an audio clock.
// The seed chooses a theme. Bar number, visit and mood choose its treatment.
export const bpm = 72;
export const unit = 30 / bpm;
export const barTime = 6 * unit;
export const voices = ['piano','harp','strings','cello','bells','bass','drums'];

const scales = {
  major: [0,2,4,5,7,9,11], lydian: [0,2,4,6,7,9,11],
  minor: [0,2,3,5,7,8,10], dorian: [0,2,3,5,7,9,10],
  dark: [0,1,3,5,7,8,10], open: [0,2,4,5,7,9,10],
};
const mode = (name, hint, scale, chords, rhythm, line, register, arc, color) =>
  ({name, hint, scale, chords, rhythm, line, register, arc, color});

// Diatonic roots before transposition, relative to D. Two approaches to each cadence.
// The rhythm digits choose a chord tone in each eighth-note slot.
// A dot is a rest. The arc is the melodic density across eight bars.
export const moods = {
  calm: mode('Calm','Safe waters','major',['04535040','02541340'],'0.2.1.','piano',0,'32103020','#75e3cf'),
  wonder: mode('Wonder','A new world','lydian',['01350140','03145010'],'0.213.','bells',7,'33023210','#90cbff'),
  playful: mode('Playful','A little mischief','major',['01240540','50430140'],'0.1.21','harp',0,'24234321','#fbc980'),
  adventure: mode('Adventure','Setting out','open',['06340140','03546430'],'012.21','piano',0,'34232431','#fea977'),
  mystery: mode('Mystery','Something hidden','dorian',['02560310','06145260'],'..2.0.','bells',0,'20301203','#c1adef'),
  suspense: mode('Suspense','Being watched','minor',['05452410','01354540'],'0..1..','harp',-7,'10202012','#efaa83'),
  scary: mode('Scary','Something lurking','dark',['01051010','05103110'],'...0..','piano',-7,'01200201','#fa8499'),
  chase: mode('Chase','Race to safety','dorian',['06540360','03562010'],'012102','harp',0,'24322431','#ff916c'),
  battle: mode('Battle','Hold your ground','minor',['05365040','06534340'],'0.1021','piano',-7,'33243042','#f57779'),
  sorrow: mode('Sorrow','A loss','minor',['06532540','05236530'],'0..1..','piano',0,'21023100','#8dace1'),
  relief: mode('Relief','Safe again','major',['35041540','54023140'],'0.12..','harp',0,'23102010','#a3d6ac'),
  triumph: mode('Triumph','The summit','major',['03405340','50403140'],'012321','piano',0,'43423231','#f6d786'),
  quiet: mode('Quiet','Space for the world','major',['00000000'],'......','piano',0,'00000000','#a4bcca'),
};

export const cues = {
  discovery: 'Discovery', secret: 'Secret', reward: 'Reward', warning: 'Warning',
  surprise: 'Surprise', escape: 'Close call', loss: 'Setback', success: 'Success',
};

// Typical events at the game boundary. Choose priorities in the host game.
export const events = {
  safe:'calm', explore:'adventure', vista:'wonder', play:'playful', clueNearby:'mystery',
  stalked:'suspense', horror:'scary', pursuit:'chase', encounter:'battle',
  mourn:'sorrow', regroup:'relief', win:'triumph', dialogue:'quiet',
  found:'discovery', solved:'secret', pickup:'reward', danger:'warning',
  startled:'surprise', dodged:'escape', failed:'loss', checkpoint:'success',
};
export const tour = ['calm','wonder','mystery','suspense','scary','chase','battle',
  'sorrow','relief','playful','adventure','triumph'];

function random(seed, ...parts) {
  let v = seed >>> 0;
  for (const c of parts.join('/')) v = Math.imul(v ^ c.charCodeAt(0), 16777619);
  return () => {
    v = (v + 0x9e3779b9) >>> 0;
    let x = Math.imul(v ^ v >>> 16, 0x21f0aaad);
    x = Math.imul(x ^ x >>> 15, 0x735a2d97);
    return ((x ^ x >>> 15) >>> 0) / 4294967296;
  };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const mod = (x, n) => ((x % n) + n) % n;
const degree = (scale, n) => 62 + 12 * Math.floor(n/7) + scales[scale][mod(n,7)];
const fold = (n, bottom, top) => {
  while (n < bottom) n += 12;
  while (n > top) n -= 12;
  return n;
};

// Generate a call and its answer in scale degrees. Preserve a leap, a step back
// and a cadence. Reuse these contours across the whole piece, including cues.
export function theme(seed,track='lantern') {
  const piece=pieceFor(track);
  if(piece.motifs)return [0,1].map(i=>motif(piece,seed,i,0).map(n=>n[1]));
  const rng = random(seed, 'theme');
  const leap = pick(rng, [2,3,4,5]);
  const rise = pick(rng, [1,2,4]);
  const call = [0, leap, leap-1, rise, pick(rng,[0,2,4])];
  const reply = [4, 4-rise, 5-rise, pick(rng,[1,-1,2]), 0];
  return [call, reply];
}

const rhythms = [
  [[0,2.65],[3,1.85],[5,0.8]],
  [[0,1.45],[1.5,0.45],[2,1],[3,2.75]],
  [[0,1.92],[2,0.83],[3,1.4],[4.5,0.85],[5.5,0.45]],
  [[0.5,1],[1.5,1.36],[3,2.65]],
  [[0,1.65],[2,3.6]],
  [[0.5,0.88],[1.5,0.4],[2,0.75],[3.5,1.3],[5,0.7]],
];

// Keep a single tonic across an entire visit, including overlays.
export const transpose = seed => [0,-2,3,-3,2,1,4,-4][mod(seed-71,8)];
export function harmony(id, seed, bar, visit = 0, track = 'lantern') {
  if (!Object.hasOwn(moods,id)) throw Error('Unknown mood');
  const m = moods[id], section = Math.floor(bar / 8);
  const piece=pieceFor(track);
  if(piece.harmony && id!=='quiet') {
    const calm=id==='calm';
    const path=piece.harmony[(seed+section+visit)&1];
    const own=Number(path[bar%8]);
    // The hook follows its own route. Let the mood steer the response.
    const root=calm || bar%8<4 ? own : Number(m.chords[(section+visit)%2][bar%8]);
    return {scale:calm ? piece.scale : m.scale,root};
  }
  const path = pick(random(seed, id, visit, section, 'cadence'), m.chords);
  return {scale:m.scale, root:Number(path[bar%8])};
}

// Arrange one of the through-written themes in the requested mood. The same
// accompaniment, register and rhythmic signature survive changes of harmony.
function arrangePiece(piece,track,id,seed,bar,visit,root,scale) {
  const notes=[], step=bar%8, cycle=Math.floor(bar/8);
  const rng=random(seed,track,id,visit,bar,'players');
  const pitch=(offset,lo)=>fold(degree(scale,(root>3 ? root-7 : root)+offset),lo,lo+19);
  const night=['mystery','suspense','scary'].includes(id);
  const fast=['chase','battle','triumph','adventure'].includes(id);
  const thin=cycle%4===2 && step%2;
  const rest=step===7 && !fast;
  const put=(voice,at,len,midi,amp)=>{
    const key=voice==='drums'?midi:midi+transpose(seed);
    notes.push({voice,at,len,midi:key,velocity:Math.min(.97,amp*(.95+rng()*.1))});
  };
  const low=fold(degree(scale,root),31,42);
  const pedal=night && step%4!==3 ? 38 : low;
  if(track!=='north'||step%2===0||fast||night){
    for(const t of piece.bass) {
      if(t && (rest||night))continue;
      if(track==='shoals')put('cello',t,.79,t ? pitch(4,38) : fold(pedal,36,48),t ? .41:.62);
      else put('bass',t,fast?2.68:5.68,pedal,night ? .65:.42);
    }
  }
  if(!thin && (!rest || track==='north')){
    for(const [i,n] of piece.bed.entries()) {
      if(track==='reef' && step<2 && !night && !fast)continue;
      put('strings',.04*i,5.95,pitch(n,i===2?61:50),track==='north' ? .40:.24);
    }
  }
  if(!thin && (!night || step%2===0)){
    for(const [at,offset] of piece.figures){
      if(rest && at>1 || track==='north' && step%2===0)continue;
      put(piece.accompaniment,at+.018*rng(),track==='harbor' ? .96:1.9,
        pitch(offset,track==='north'?65:49),night ? .20:track==='harbor' ? .36:.32);
    }
  }
  const row=motif(piece,seed,bar,visit);
  const lead=piece.lead;
  const short=id==='playful' || id==='chase';
  const tail=cycle%4===3 && step>=4;
  const count=rest?1:thin || night && step%2===1 ? Math.ceil(row.length/2) : row.length;
  for(let i=0;i<count;i++) {
    const [at,offset]=row[i];
    const next=i===count-1 ? 5.97 : row[i+1][0];
    const len=short ? Math.min(lead==='strings'?1.2:.69,next-at) : next-at;
    const lo=piece.low+(night && lead!=='cello'?-8:0);
    const key=pitch(offset,lo);
    put(lead,at+.019*rng(),len,key,(night ? .47:lead==='strings' ? .77:.65)*(1-.2*i/count));
    if((tail || id==='wonder') && i===0 && lead!=='bells')
      put('bells',at+.095,1.6,fold(key,66,82),.26);
  }
  if(fast || id==='playful'){
    const pulses=id==='chase'?[0,1,1.5,3,4,5]:id==='battle'?[0,1.5,2,3,4.5]:[0,3];
    for(const t of pulses){
      const strong=t%3===0;
      put('drums',t,.7,id==='playful'?76:strong?36:t%1?42:45,strong ? .60:.33);
      if(lead!=='cello' && track!=='shoals' && id!=='playful')
        put('cello',t,.69,pitch(strong?0:4,37),strong ? .51:.34);
    }
    if(id==='triumph'||id==='adventure')put('harp',2.52,1.85,pitch(7,60),.42);
  }
  if(night) {
    if(id==='mystery')put('bells',3.44,1.7,pitch(8,65),.31);
    else for(const t of id==='scary'?[0,.72,3,3.72]:[0,.88])put('drums',t,.83,t%1?43:41,t%1 ? .39:.75);
    if(id==='scary'){
      put('strings',.56,5.3,63,.4);
      put('strings',1.72,3.97,69,.35);
      notes.at(-1).bend=-90;
    }
  }
  if(id==='sorrow' || id==='relief')put('strings',.37,5.44,pitch(id==='sorrow'?2:4,51),.35);
  if(id==='relief')put('harp',3.1,2.36,pitch(7,62),.4);
  if(rest)put('strings',.02,6.14,pitch(4,53),.34);
  return notes.sort((a,b)=>a.at-b.at);
}

export function compose(id, seed, bar, visit = 0, track = 'lantern') {
  const {root,scale} = harmony(id, seed, bar, visit,track);
  if (id === 'quiet') return [];
  if(track!=='lantern')return arrangePiece(pieceFor(track),track,id,seed,bar,visit,root,scale);
  const m = moods[id], notes = [], step = bar % 8, phrase = Math.floor(bar/4);
  const rng = random(seed,id,visit,bar,'performance');
  const lineRng = random(seed,id,visit,phrase,'melody');
  const put = (voice, at, len, midi, velocity) => {
    notes.push({voice,at,len,midi:voice==='drums' ? midi : midi+transpose(seed),velocity:Math.min(1,velocity*(0.94+0.12*rng()))});
  };
  const chord = n => degree(scale,root + n);
  const pulse = ['suspense','battle','chase','triumph','adventure'].includes(id);
  const night = ['scary','suspense','mystery'].includes(id);
  const soft = ['calm','wonder','relief','sorrow'].includes(id);
  const light = id === 'playful';
  const tension = id === 'scary';
  const breath = step === 7 && !pulse;
  const section=Math.floor(bar/8);
  // Open, develop, thin out, return. A seeded inner voice answers the theme.
  // Keep the first two bars recognizable when comparing different moods.
  const form=section%4;
  const dyn = (0.86 + 0.14*Math.sin(Math.PI*step/7)) * [1,1.05,.78,.96][form];
  const bass = fold(chord(0),31,42);

  // A bass pedal unifies the darkest passages. Change articulation and register
  // to separate steady exploration from pursuit, even at the same tempo.
  if (!light || step%2 === 0)
    put('bass',0,pulse ? 2.3 : 5.5,night && step%4 !== 3 ? 38 : bass, (night ? .75 : soft ? .42 : .62)*dyn);
  if (pulse || light) {
    const pattern = id === 'chase' ? [0,1,1.5,3,4,5] :
      id === 'battle' ? [0,1.5,2,3,4.5] : id === 'suspense' ? [0,0.75,3,3.75] : [0,3,5];
    for (const t of pattern) {
      const accent = t%3 === 0;
      const key = id === 'suspense' ? 38 : fold(chord(accent ? 0 : 4),38,53);
      put('cello',t,accent ? .84 : .37,key,(accent ? .7 : .36)*dyn);
    }
  } else if (!breath) {
    put('cello',0, step%3===1 ? 3.74 : 5.65,fold(chord(0),38,49),night ? .68 : .43);
    if (step%3===1) put('cello',4,1.9,fold(chord(4),43,56),.41);
  }

  if (!light && (!breath || tension) && !(form===2 && step%4===2)) {
    const shape = tension ? [0,1,4] : night ? [0,4,8] : soft ? [2,4,8] : [0,2,4];
    for (let i=0; i<shape.length; i++) {
      const key = fold(chord(shape[i]), i === 2 ? 60 : 52, i === 2 ? 75 : 65);
      put('strings',.034*i,5.78,key,(tension ? .54 : night ? .33 : soft ? .37 : .43)*dyn);
    }
    if (tension) {
      // Rise into a tritone above the pedal. The upper shadow slides into it.
      put('strings',.8,4.94,80,.37);
      put('strings',1.6,4.14,81,.32);
    }
  }

  // A breathing space with a quiet cadence. Hold the fifth into the next bar.
  if(breath && !tension) {
    put('strings',.03,6.38,fold(chord(4),55,66),.45);
    put('strings',.15,5.86,fold(chord(0),58,69),.33);
    put('harp',.13,3.82,fold(chord(0),56,67),.43);
    put('piano',2.88,3.42,fold(chord(4),62,73),.34);
  }

  const figures = form===1 ? [0,7,4,11] : form===3 ? [0,2,7,4] : [0,4,7,9];
  const turn = rng()<.5;
  for (let t=0; t<6; t++) {
    if (m.rhythm[t] === '.' || breath || (form===2 && step%2===1) || (soft && t>0 && rng()<.23)) continue;
    let n = Number(m.rhythm[t]);
    if (turn && n>0) n = n===2 ? 1 : 2;
    const key = fold(chord(figures[n]),night ? 46 : 54,night ? 65 : 73);
    if (id==='chase' || light) {
      put('piano',t+.025,.53,key,t%3===0 ? .47 : .28);
      if (id==='chase' && t%3===1) put('piano',t+.52,.39,key+12,.23);
    } else {
      put(m.line==='harp' ? 'piano' : 'harp', t+.024*rng(), pulse ? .84 : 1.76,key, (.29 + (t%3===0 ? .13 : 0))*dyn);
    }
  }

  // A phrase has a call, a varied reply and room for the resonance to decay.
  // The scale changes across moods. The intervals that identify the theme stay.
  const density = Math.max(0,Number(m.arc[step])-(form===2 ? 1 : 0));
  const [call, reply] = theme(seed);
  const cell = (step%4<2)!==(form===1 && step<4) ? call : reply;
  const mirror = lineRng()<.32 && phrase>0 ? -1 : 1;
  const rhythm = pick(lineRng,light || id==='chase' ? [2,5,1] :
    soft || night ? [0,4,3,1] : [0,1,2,5]);
  const shape = rhythms[(step%2 && density>2) ? (rhythm+1)%rhythms.length : rhythm];
  const count = Math.min(shape.length,density+(density>1 ? 1 : 0));
  const base = root>3 ? root-7 : root;
  for (let i=0;i<count;i++) {
    let [at,len] = shape[i];
    if (i===count-1 && !light) len = Math.max(len,5.72-at);
    const offset = i===0 ? (step%4<2 ? 0 : 4) : i===count-1 ? (step>=6 ? 0 : 2) : cell[i]*mirror;
    const key = degree(scale,base + offset + m.register);
    put(m.line,at+.018*rng(),light ? Math.min(.53,len) : len,
      fold(key,m.line==='bells' ? 65 : 46,m.line==='bells' ? 88 : 82),(.66 - .045*i)*dyn);
  }
  if ((form===1 || form===3) && !breath && step%2===1) {
    const answer=pick(rng, [[4,2,0],[0,4,7],[7,4,2]]);
    for (const [i,n] of answer.entries()) {
      const at=3+i*.85;
      put(m.line==='bells' ? 'piano' : 'bells',at,.79,fold(chord(n),65,81),.29);
    }
  }
  if (tension) {
    const t = pick(rng,[1,2.5,3,4]);
    put('bells',t,.7,pick(rng,[63,75,81,87]),.29);
    for (const t of step%3===2 ? [0,.67,2.5,3.2,5] : [0,.76,3,3.76])
      put('drums',t,.94,t%1 ? 43 : 41,t%1 ? .54 : .96);
  }
  if (pulse || light) {
    const beat = id==='battle' ? [0,1.5,2,3,4,4.5,5] :
      id==='chase' ? [0,1,2.5,3,4,5.5] : id==='suspense' ? [0,.75] : [0,3];
    for (const t of beat) {
      const down = t%3===0;
      const midi = light ? 76 : down ? 36 : t%1===0 ? 45 : 42;
      put('drums',t,.65,midi,(down ? .74 : .39)*(light || id==='suspense' ? .5 : 1));
    }
  }
  if ((id==='triumph'||id==='wonder'||id==='relief') && step%4===0)
    put('bells',.07,2,fold(chord(4),77,88),.38);
  if (tension || id==='suspense') {
    for(const note of notes) if(note.voice==='strings') {
      note.bend=tension ? (note.midi>=79+transpose(seed) ? -96 : 29) : -14;
    }
  }
  return notes.sort((a,b)=>a.at-b.at);
}

// Prefer shared chord tones in a narrow register. Without a common tone,
// resolve the closest voice by step. A key change may need a fresh attack.
export function pivotNotes(from,to,seconds) {
  if(from.id==='quiet')return [];
  const chord=({id,seed,bar,visit,track})=>{
    const {root,scale}=harmony(id,seed,bar,visit,track);
    return [0,4,2].map(delta=>mod(degree(scale,root+delta)+transpose(seed),12));
  };
  const a=chord(from);
  const b=to.id==='quiet' ? a : chord(to);
  const shared=a.filter(x=>b.includes(x));
  const distance=(x,y)=>Math.min(mod(x-y,12),mod(y-x,12));
  const nearest=Math.min(...b.flatMap(x=>a.map(y=>distance(x,y))));
  const keys=shared.length ? shared : [b.find(x=>a.some(y=>distance(x,y)===nearest))];
  return keys.slice(0,2).map((pitch,i)=>({
    voice:i ? 'cello' : 'strings',midi:fold(48+pitch,i ? 43 : 55,i ? 54 : 66),
    at:0,len:seconds/unit,velocity:i ? .29 : .52,
  }));
}

// Durations refer to the written cue. The natural release continues beyond it.
// Scale the rhythm while keeping the first note on the event.
export function accent(key, id, seed, bar, visit=0, seconds=barTime, track='lantern') {
  if(!Object.hasOwn(cues,key) || !(seconds>=1.25 && seconds<=5))throw Error('Invalid cue');
  const {root,scale}=harmony(id,seed,bar,visit,track);
  const d=n=>fold(degree(scale,root+n),58,86);
  const leap=theme(seed,track)[0][1];
  const gestures={
    discovery:['harp',[d(0),d(leap),d(4),d(7)],[0,.13,.29,.54],'bells',d(9)],
    secret:['harp',[d(9),d(7),d(4),d(8),d(9)],[0,.085,.22,.46,.61],'piano',d(0)],
    reward:['bells',[d(7),d(11),d(9)],[0,.11,.48],'harp',d(4)],
    warning:['cello',[50,51,50],[0,.18,.39],'piano',45],
    surprise:['piano',[d(0)-12,d(4),d(7),d(11)],[0,.04,.11,.29],'strings',d(4)],
    escape:['harp',[d(7),d(4),d(2),d(0)],[0,.10,.25,.5],'piano',d(0)-12],
    loss:['piano',[d(2),d(0),d(0)-5,d(0)-12],[0,.19,.36,.58],'cello',d(0)-12],
    success:['bells',[d(0),d(2),d(4),d(7),d(9)],[0,.1,.21,.38,.55],'harp',d(7)],
  };
  const [voice,pitches,times,answer,reply]=gestures[key];
  const span=seconds/unit;
  const notes=pitches.map((midi,i)=>({
    voice,at:times[i]*span,len:((times[i+1]??1)-times[i])*span,
    midi:midi+transpose(seed),velocity:(i===0 ? .86 : i===pitches.length-1 ? .76 : .61)*(key==='loss' ? .78 : 1),
  }));
  notes.push({voice:answer,at:span*.62,len:span*.38,midi:reply+transpose(seed),velocity:.48});
  return notes;
}

export function arrangement(id, seed, count=32, visit=0, track='lantern') {
  if (!Number.isInteger(count) || count<1 || count>512) throw Error('Choose 1–512 bars');
  return Array.from({length:count},(_,bar)=>compose(id,seed,bar,visit,track));
}
