import { moods, cues, events, tour, compose, barTime, accent } from './score.mjs';

// Use a running AudioContext as clock. Keep suspend/resume policy in the host.
// The renderer accepts (note, originSeconds, isAccent). Dispose its voices separately.
export const defaults={tourBars:8,transitionSeconds:2.5,cueSeconds:2.5};
export function director(clock, play, options={}) {
  const {mood='calm',seed=1,onBar=()=>{},onLate=()=>{},onTransition=()=>{}}=options;
  if(!Object.hasOwn(moods,mood) || !Number.isSafeInteger(seed)) throw Error('Invalid score');
  let want=mood, desired=seed, visit=0, current, pending, next, running=false;
  let route=false, routeStart=0, position=0, lastCue=-Infinity, closed=false;
  let timing;
  function setTiming(changes) {
    const next={...(timing??defaults),...changes};
    if(!Number.isInteger(next.tourBars) || next.tourBars<4 || next.tourBars>64 ||
       ![next.transitionSeconds,next.cueSeconds].every(x=>Number.isFinite(x) && x>=1.25 && x<=5))
      throw Error('Invalid phrase, transition or cue duration');
    timing=next;
  }
  setTiming(options.timing);
  const fired=new Map(), visits=new Map();
  function now() {
    if(pending && pending.start<=clock.currentTime) {current=pending;pending=undefined}
    return current;
  }
  function pump() {
    if(!running || clock.state!=='running') return;
    const time=clock.currentTime;
    now();
    if(pending || next>time+.13) return;
    if(next<time+.018) {
      onLate({missed:Math.max(0,time-next)});
      next=time+.055;
    }
    if(route && position-routeStart>=timing.tourBars) {
      want=tour[(tour.indexOf(want)+1)%tour.length];
    }
    const changed=!current || current.id!==want || current.seed!==desired;
    if(changed) {
      routeStart=position;
      if(current && desired!==current.seed) visits.clear();
      visit=visits.get(want) ?? 0;
      visits.set(want,visit+1);
    }
    const bar=changed ? 0 : current.bar+1;
    const notes=compose(want,desired,bar,visit);
    pending={id:want,seed:desired,bar,visit,start:next,position};
    if(changed && current)onTransition({...current},{...pending},timing.transitionSeconds);
    for(const note of notes) play(note,next,false);
    next+=barTime;
    position++;
    onBar({...pending,notes});
  }
  function start() {
    if(running || closed || clock.state!=='running') throw Error('Start once after unlocking audio');
    running=true;
    next=clock.currentTime+.065;
    pump();
  }
  function setMood(id) {
    if(!Object.hasOwn(moods,id)) throw Error('Unknown mood');
    route=false;
    want=id;
  }
  function setSeed(n) {
    if(!Number.isSafeInteger(n)) throw Error('Invalid theme number');
    desired=n;
  }
  function setTour(enabled) {
    route=Boolean(enabled);
    routeStart=Math.max(0,position-1);
    if(route && want==='quiet') want=tour[0];
  }
  function react(key) {
    if(!Object.hasOwn(cues,key)) throw Error('Unknown cue');
    const t=clock.currentTime, state=now()||pending;
    if(!running || !state || clock.state!=='running' ||
      t-lastCue<.42 || t<(fired.get(key) ?? -Infinity)) return false;
    const onset=Math.max(t+.015,state.start);
    for(const note of accent(key,state.id,state.seed,state.bar,state.visit,timing.cueSeconds)) play(note,onset,true);
    fired.set(key,t+timing.cueSeconds*.72);
    lastCue=t;
    return true;
  }
  function handle(event) {
    if(!Object.hasOwn(events,event)) throw Error('Unknown game event');
    const value=events[event];
    if(Object.hasOwn(cues,value)) return react(value);
    setMood(value);
    return true;
  }
  function state() {
    const live=now();
    return {live:live && {...live},pending:pending && {...pending},target:want,seed:desired,
      tour:route,routeStart,timing:{...timing},next};
  }
  function dispose() {closed=true;running=false;pending=undefined;current=undefined}
  return {start,pump,setTiming,setMood,setSeed,setTour,react,handle,state,dispose};
}
