// Offline-capable VSCO 2 CE sampler. Source, edits and root mapping live in
// recordings/index.json. The portable build inlines the same compressed files.
import { voices, unit, pivotNotes } from './score.mjs';

const embedded = null;
async function local(file,signal) {
  const r=await fetch('./recordings/'+file,{signal});
  if(!r.ok) throw Error('Missing recording '+file);
  return r;
}

export async function loadBank(ctx,signal) {
  const index=embedded ?? await (await local('index.json',signal)).json();
  const bank={};
  let cursor=0;
  async function decode() {
    while(cursor<index.samples.length) {
      signal?.throwIfAborted();
      const {voice,root,file,data}=index.samples[cursor++];
      let bytes;
      if(data) {
        const s=atob(data), a=new Uint8Array(s.length);
        for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
        bytes=a.buffer;
      } else bytes=await (await local(file,signal)).arrayBuffer();
      const buffer=await ctx.decodeAudioData(bytes);
      signal?.throwIfAborted();
      if(!buffer.length) throw Error('Empty recording '+file);
      (bank[voice]??=[]).push({root,buffer});
    }
  }
  await Promise.all(Array.from({length:4},decode));
  for(const role of [...voices,'short','wood']){
    if(!bank[role]?.length)throw Error('Missing instrument '+role);
    bank[role].sort((a,b)=>a.root-b.root);
  }
  return bank;
}

const patches = {
  // level, pan, attack, release, low-pass corner
  piano:   [.84,-.12,.004,1.12,5500],
  harp:    [.74,.26,.005,1.35,5200],
  strings: [.37,-.22,.19,1.24,3600],
  cello:   [.49,.14,.085,1.1,3100],
  short:   [.55,.14,.009,.39,3700],
  bells:   [.19,.20,.019,1.75,3500],
  wood:    [.54,.22,.012,1.44,3700],
  bass:    [.54,0,.085,.55,1600],
  drums:   [.83,0,.005,.38,3600],
};
const clamp=x=>Math.max(0,Math.min(1,x));

export function ensemble(ctx, output, bank) {
  if(!bank)throw Error('Load the recordings before creating the ensemble');
  const gain = (value,dest) => {
    const node=ctx.createGain();
    node.gain.value=value;
    if (dest) node.connect(dest);
    return node;
  };
  const master=gain(1,output), dry=gain(1);
  const compressor=ctx.createDynamicsCompressor();
  compressor.threshold.value=-13;
  compressor.ratio.value=4;
  compressor.knee.value=10;
  compressor.attack.value=.005;
  compressor.release.value=.21;
  compressor.connect(master);
  dry.connect(compressor);

  // Deterministic, diffuse stereo return with a short pre-delay.
  let state=107;
  const noise=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1};
  const space=ctx.createConvolver();
  const impulse=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*3.25),ctx.sampleRate);
  for(let ch=0;ch<2;ch++) {
    const data=impulse.getChannelData(ch);
    let low=0;
    for(let i=Math.round(.021*ctx.sampleRate);i<data.length;i++) {
      low=.62*low+.38*noise();
      data[i]=low*(1-i/data.length)**3.4;
    }
  }
  space.buffer=impulse;
  const wet=gain(.42,compressor);
  space.connect(wet);

  const parts={}, active=new Set();
  let entry, bridge;
  for(const role of voices) {
    const mix=gain(1), place=ctx.createStereoPanner();
    place.pan.value=patches[role][1];
    mix.connect(place);
    place.connect(dry);
    place.connect(gain(['bass','drums'].includes(role) ? .17 : role==='bells' ? 1.48 : 1,space));
    parts[role]=mix;
  }

  // All note times and fades live on the audio clock. A struck sample contains
  // its own decay. Sustains are long enough to release without looping.
  function sound(note,origin,cue,role,weight,carry=null) {
    const {voice,at,len,midi,velocity}=note;
    const [level,,attack,release,cutoff]=patches[role];
    const t=origin+at*unit;
    const samples=bank[role];
    const sample=samples.reduce((a,b)=>Math.abs(b.root-midi)<Math.abs(a.root-midi)?b:a);
    const rate=role==='drums' ? 1 : 2**((midi-sample.root)/12);
    const src=ctx.createBufferSource();
    src.buffer=sample.buffer;
    src.playbackRate.value=rate;
    const duration=Math.min(len*unit,src.buffer.duration/rate*.89);
    const end=Math.min(t+src.buffer.duration/rate-.008,t+duration+release);
    const sustained=['strings','cello','bass'].includes(role);
    const strength=level*velocity*weight*(cue?1.13:1);
    const env=gain(0,parts[voice]);
    const tone=ctx.createBiquadFilter();
    tone.type='lowpass';
    tone.frequency.value=cutoff*(.64+.48*velocity);
    tone.Q.value=.1;
    src.connect(tone);
    const expression=gain(1,env);
    tone.connect(expression);
    if(note.bend) {
      src.detune.setValueAtTime(0,t);
      src.detune.linearRampToValueAtTime(note.bend*.43,t+duration);
    }
    const peak=t+Math.min(attack,duration*.43);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(strength,peak);
    if(sustained)env.gain.linearRampToValueAtTime(strength*.86,t+duration*.72);
    env.gain.setValueAtTime(strength*(sustained ? .86 : 1),t+duration);
    // A single exponential to silence spends most of its time nearly inaudible.
    // Keep the early release audible over the next attack, then end at zero.
    const off=t+duration, fade=end-off;
    env.gain.linearRampToValueAtTime(strength*(sustained ? .5 : .57),off+.28*fade);
    env.gain.exponentialRampToValueAtTime(strength*.047,off+.8*fade);
    env.gain.linearRampToValueAtTime(0,end);

    if(carry) {
      // A held pitch from the outgoing harmony releases under the new phrase.
      expression.gain.setValueAtTime(1,t);
      expression.gain.setValueAtTime(1,t+carry.duration*.14);
      expression.gain.linearRampToValueAtTime(0,t+carry.duration);
      carry.nodes.add(expression);
    } else if(!cue && entry && t<entry.end) {
      // Let the common tone lead, then bring back rhythm and low frequencies.
      const delayed=role==='drums'||role==='short';
      const floor=entry.silence ? .015 : delayed ? .04 : sustained ? .22 : .4;
      const begin=entry.start+(delayed ? entry.duration*.26 : 0);
      const amount=at=>floor+(1-floor)*Math.sin(Math.PI/2*clamp((at-begin)/(entry.end-begin)));
      expression.gain.setValueAtTime(amount(t),t);
      for(let i=1;i<=12;i++){
        const at=t+(entry.end-t)*i/12;
        expression.gain.linearRampToValueAtTime(amount(at),at);
      }
    }
    active.add(src);
    src.onended=()=>{
      active.delete(src);
      carry?.nodes.delete(expression);
      src.disconnect();tone.disconnect();expression.disconnect();env.disconnect();
    };
    src.start(t);
    src.stop(end+.004);
  }

  function play(note,origin,cue=false) {
    const {voice,len,midi}=note;
    if(voice==='bells') {
      sound(note,origin,cue,'wood',.9);
      if(midi>=69) sound(note,origin,cue,'bells',.47);
    } else if(voice==='drums' && midi===76) {
      sound(note,origin,cue,'wood',.53);
    } else {
      const role=voice==='cello' && len<1.12 ? 'short' : voice;
      sound(note,origin,cue,role,1);
    }
  }
  function transition(from,to,duration) {
    const start=to.start;
    if(bridge && bridge.end>start) {
      for(const node of bridge.nodes) {
        const a=node.gain;
        const progress=clamp(((start-bridge.start)/bridge.duration-.14)/.86);
        a.cancelScheduledValues(start);
        a.setValueAtTime(1-progress,start);
        a.linearRampToValueAtTime(0,start+.28);
      }
    }
    entry={start,duration,end:start+duration,silence:from.id==='quiet'};
    bridge={...entry,nodes:new Set()};
    if(entry.silence) return;
    for(const note of pivotNotes(from,to,duration))
      sound(note,start,false,note.voice,1,bridge);
  }

  function mix(energy=.5, solo=null, volume=.8) {
    if(![energy,volume].every(x=>Number.isFinite(x) && x>=0 && x<=1) ||
       (solo!==null && !voices.includes(solo))) throw Error('Invalid mix');
    const e=energy;
    const levels={piano:1.15-.37*e,harp:.98-.28*e,strings:.44+e*.85,cello:.48+e*.78,
      bells:.52+1.44*e*(1-e),bass:.46+e*.77,drums:.12+e*1.05};
    for(const [role,mix] of Object.entries(parts))
      mix.gain.setTargetAtTime(solo ? Number(solo===role) : levels[role],ctx.currentTime,.086);
    master.gain.setTargetAtTime(volume*1.4,ctx.currentTime,.028);
  }
  function dispose() {
    for(const o of active) {o.stop();o.disconnect()}
    active.clear();
    master.disconnect();
    space.disconnect();
    space.buffer=null;
  }
  return {play,mix,transition,dispose};
}
