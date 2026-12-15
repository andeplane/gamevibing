// Small, asset-free audition instruments. Replace this adapter with a sampler
// or MIDI output without changing either the composer or the game logic.
import { voices, unit } from './score.mjs';

const patches = {
  // gain, pan, attack, release, harmonic amplitudes
  piano: [.145,-.12,.008,.45,[1,.45,.15,.085,.05,.025,.03,.01]],
  harp: [.122,.28,.006,.43,[1,.32,.42,.07,.06,.04,.02]],
  strings: [.072,-.25,.36,.53,[1,.57,.34,.18,.21,.1,.065,.04,.04,.023,.016]],
  cello: [.109,.16,.074,.26,[1,.61,.29,.41,.16,.13,.09,.05,.095,.04,.02,.014]],
  bells: [.09,.32,.012,.56,[1,.07,.04,.01]],
  bass: [.119,0,.052,.25,[1,.42,.24,.14,.08,.04,.025]],
  drums: [.25,0,.005,.09,[1]],
};

export function ensemble(ctx, output) {
  const gain = (value,dest) => {
    const node=ctx.createGain();
    node.gain.value=value;
    if (dest) node.connect(dest);
    return node;
  };
  const master=gain(1,output), dry=gain(1);
  const compressor=ctx.createDynamicsCompressor();
  compressor.threshold.value=-16;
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
  const impulse=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*2.6),ctx.sampleRate);
  for(let ch=0;ch<2;ch++) {
    const data=impulse.getChannelData(ch);
    let low=0;
    for(let i=Math.round(.021*ctx.sampleRate);i<data.length;i++) {
      low=.62*low+.38*noise();
      data[i]=low*(1-i/data.length)**3.4;
    }
  }
  space.buffer=impulse;
  const wet=gain(.38,compressor);
  space.connect(wet);
  const beatNoise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.34),ctx.sampleRate);
  const data=beatNoise.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=noise();

  const parts={}, active=new Set();
  for(const role of voices) {
    const [,pan,,,harmonics]=patches[role];
    const mix=gain(1);
    const place=ctx.createStereoPanner();
    place.pan.value=pan;
    mix.connect(place);
    place.connect(dry);
    const send=gain(['bass','drums'].includes(role) ? .16 : 1,space);
    place.connect(send);
    const wave=ctx.createPeriodicWave(new Float32Array(harmonics.length+1),new Float32Array([0,...harmonics]));
    parts[role]={mix,wave};
  }

  function play(note, origin, accent=false) {
    const {voice,at,len,midi,velocity}=note;
    const part=parts[voice];
    const [level,,attack,release]=patches[voice];
    const t=origin+at*unit, duration=len*unit, f=440*2**((midi-69)/12);
    const v=level*velocity*(accent ? 1.36 : 1);
    const swell=note.bend && note.bend < -30;
    const sustained=['strings','cello','bass'].includes(voice);
    const drum=voice==='drums', hat=drum && midi===42;
    const tone=ctx.createBiquadFilter();
    tone.type=hat ? 'highpass' : 'lowpass';
    const bright=voice==='strings' ? 4.6 : voice==='cello' ? 6 : voice==='bass' ? 4 : 9;
    const cutoff=Math.min(12300,Math.max(650,f*bright*(.75+velocity)));
    tone.frequency.setValueAtTime(hat ? 5900 : cutoff,t);
    if(!sustained && !drum) tone.frequency.exponentialRampToValueAtTime(Math.max(450,cutoff*.37),t+.24);
    const env=gain(0,part.mix);
    tone.connect(env);
    const end=t+duration+release;
    const a=swell ? duration*.52 : Math.min(attack,duration*.37);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(v,t+a);
    if(sustained) {
      env.gain.linearRampToValueAtTime(v*.79,t+duration*.57);
      env.gain.linearRampToValueAtTime(v*.93,t+duration*.84);
    } else {
      const decay=drum ? (hat ? .027 : .081) : voice==='harp' ? .36 : voice==='bells' ? .73 : .68;
      env.gain.setTargetAtTime(0,t+a,decay);
      env.gain.setValueAtTime(v*Math.exp(-(duration-a)/decay),t+duration);
    }
    if(sustained) env.gain.setValueAtTime(v*.93,t+duration);
    env.gain.exponentialRampToValueAtTime(.00001,end);
    const nodes=[];
    const osc=(hz,volume,detune=0,fall=0,stop=end)=>{
      const o=ctx.createOscillator();
      o.setPeriodicWave(part.wave);
      o.frequency.setValueAtTime(hz,t);
      if(fall) o.frequency.exponentialRampToValueAtTime(fall,t+.089);
      o.detune.setValueAtTime(detune,t);
      if(note.bend) o.detune.linearRampToValueAtTime(detune+note.bend,t+duration);
      if(voice==='piano') {
        o.detune.setValueAtTime(detune+3.5,t);
        o.detune.exponentialRampToValueAtTime(.05+detune,t+.084);
      }
      o.connect(gain(volume,tone));
      nodes.push({o,stop});
    };
    if(drum) {
      const hz=({36:49,41:66,43:79,45:104,76:740})[midi]||100;
      if(!hat) {
        osc(hz*(midi===76 ? 1.15 : 2.15),1,0,hz);
        osc(hz*2.35,.48,0,hz*2.01);
      }
      const n=ctx.createBufferSource();
      n.buffer=beatNoise;
      const click=gain(hat ? .25 : .24,tone);
      click.gain.setValueAtTime(click.gain.value,t);
      click.gain.exponentialRampToValueAtTime(.0001,t+(hat ? .16 : .034));
      n.connect(click);
      nodes.push({o:n,stop:t+.18});
    } else if(voice==='strings') {
      osc(f,.53,-6);osc(f,.49,5);osc(f,.25,1);if(swell) osc(f*2,.21,3);
    } else if(voice==='cello') {
      osc(f,.78);osc(f,.33,-4);
    } else if(voice==='bells') {
      osc(f,.86);osc(f*2.013,.26);osc(f*3.984,.11);
    } else if(voice==='piano') {
      osc(f,.76);osc(f,.32,3.4);osc(f*2.006,.11);
    } else osc(f,1);
    if(voice==='piano'||voice==='harp') {
      const n=ctx.createBufferSource(), touch=gain(voice==='piano' ? .19 : .26,tone);
      n.buffer=beatNoise;
      touch.gain.setValueAtTime(touch.gain.value,t);
      touch.gain.exponentialRampToValueAtTime(.0001,t+.056);
      n.connect(touch);
      nodes.push({o:n,stop:t+.06});
    }
    let remaining=nodes.length;
    for(const {o,stop} of nodes) {
      active.add(o);
      o.onended=()=>{
        active.delete(o);
        o.disconnect();
        if(!--remaining) {tone.disconnect();env.disconnect()}
      };
      o.start(t);
      o.stop(stop+.004);
    }
  }

  function mix(energy=.5, solo=null, volume=.8) {
    if(![energy,volume].every(x=>Number.isFinite(x) && x>=0 && x<=1) ||
       (solo!==null && !voices.includes(solo))) throw Error('Invalid mix');
    const e=energy;
    const levels={piano:1.15-.37*e,harp:.98-.28*e,strings:.44+e*.85,cello:.48+e*.78,
      bells:.52+1.44*e*(1-e),bass:.46+e*.77,drums:.12+e*1.05};
    for(const [role,{mix}] of Object.entries(parts))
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
  return {play,mix,dispose};
}
