import {pieces} from './pieces.mjs';
import {drawTrack,rememberTrack} from './playlist.mjs';
import {moods,cues,events,voices,tour,bpm,barTime,arrangement} from './score.mjs';
import {ensemble,loadBank} from './ensemble.mjs';
import {director} from './director.mjs';
import {encodeMidi} from './midi.mjs';
import {sea} from './sea.mjs';

const el=id=>document.getElementById(id);
const shapes = {
  skip:'M5 5L15 12 5 19ZM19 5V19',pin:'M7 3H17L16 10 20 14H4L8 10ZM12 14V22',
  play:'M6 4L20 12 6 20Z', pause:'M7 5V19M17 5V19', stop:'M5 5H19V19H5Z',
  fresh:'M4 6H7C11 6 13 18 17 18H21M18 15L21 18 18 21M4 18H7L10 14M14 9L17 6H21M18 3L21 6 18 9',
  export:'M12 3V15M7 10L12 15 17 10M4 15V20H20V15',
  tour:'M3 8H21L17 4M21 16H3L7 20',quiet:'M4 10V14M9 7V17M14 10V14M19 11V13',
  sound:'M3 10H7L12 5V19L7 14H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',
  discovery:'M12 2L15 9 22 12 15 15 12 22 9 15 2 12 9 9Z',
  secret:'M4 12Q12 0 20 12Q12 24 4 12ZM10 12A2 2 0 1 1 14 12A2 2 0 1 1 10 12',
  reward:'M3 9L7 4H17L21 9 12 20ZM3 9H21M9 9L12 20 15 9 12 4 9 9',
  warning:'M12 3L22 20H2ZM12 9V13M12 16V16.5',
  surprise:'M14 2L4 14H11L10 22 20 9H13Z',
  escape:'M3 12H20M14 6L20 12 14 18M3 7H8M3 17H8',
  loss:'M3 5L10 12 14 8 21 18M14 18H21V11',
  success:'M4 12L10 18 20 6',
};
const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="'+
  (id==='pause'?4:1.8)+'" stroke-linecap="round" stroke-linejoin="round" fill="'+
  (['play','stop'].includes(id)?'currentColor':'none')+'"><path d="'+shapes[id]+'"/></svg>';
for(const k of ['fresh','export','stop','tour','quiet','sound','skip','pin'])el(k).insertAdjacentHTML('afterbegin',icon(k));

let loading, ctx, band, music, timer, ticket=0, unlocking, lastArt;
let target='calm', previous='calm', seed=71, touring=false, solo=null, message;

// The library order is independent of the musical seed. Keep the heard cycle
// across reloads where storage is available. Never count a canceled load.
const ids=Object.keys(pieces);
for(const id of ids)el('piece').add(new Option(pieces[id].name,id));
function readPref(key){
  try{return JSON.parse(localStorage.getItem('tides-library-'+key))}catch{return null}
}
function savePref(key,x){try{localStorage.setItem('tides-library-'+key,JSON.stringify(x))}catch{}}
const favorite=readPref('pin');
let history=readPref('history');
let pinned=!!(favorite && ids.includes(favorite.track) && Number.isSafeInteger(favorite.seed) &&
  favorite.seed>=0 && favorite.seed<1000000);
let track=pinned ? favorite.track : drawTrack(ids,history).id;
let heard=false, replayVisit=0;
const variant=()=>1+crypto.getRandomValues(new Uint32Array(1))[0]%999999;
seed=pinned ? favorite.seed : variant();
if(pinned && Object.hasOwn(moods,favorite.mood)){
  target=favorite.mood;
  replayVisit=favorite.visit??0;
}
const savedRate=readPref('rate');
if([...el('rotate').options].some(o=>o.value===savedRate))el('rotate').value=savedRate;
function reflectPiece(){
  el('piece').value=track;
  el('seed').value=String(seed);
}
reflectPiece();
function keep(){
  savePref('pin',pinned ? {track,seed,mood:target,visit:replayVisit} : null);
}
function nextChoice(){
  // Include the displayed choice even before a first play or during a pending jump.
  const used=history?.at?.(-1)===track ? history : rememberTrack(ids,history,track);
  const pick=drawTrack(ids,used);
  return {track:pick.id,seed:variant()};
}
function requestPiece(id,n) {
  if(!ids.includes(id))throw Error('Unknown piece');
  track=id;seed=n;heard=false;replayVisit=0;
  reflectPiece();keep();
  music?.setTrack(id,n);
  draw();
}
function saveBar(bar) {
  if(bar.bar!==0)return;
  if(track!==bar.track || seed!==bar.seed){
    track=bar.track;seed=bar.seed;reflectPiece();
  }
  replayVisit=bar.visit;
  keep();
}
let lastCommit;
function rememberLive(live){
  if(!live || live.position===lastCommit)return;
  lastCommit=live.position;
  if(live.id==='quiet')return;
  if(live.track===track && live.seed===seed)heard=true;
  if(history?.at?.(-1)!==live.track){
    history=rememberTrack(ids,history,live.track);
    savePref('history',history);
  }
}
function rotation(){return pinned ? 0 : Number(el('rotate').value)}
el('rotate').onchange=()=>{
  savePref('rate',el('rotate').value);
  music?.setRotation(rotation());
};
el('piece').onchange=()=>{requestPiece(el('piece').value,seed);start()};
el('skip').onclick=()=>{
  const pick=nextChoice();
  requestPiece(pick.track,pick.seed);
  start();
};
el('pin').onclick=()=>{
  pinned=!pinned;
  music?.setRotation(rotation());
  keep();draw();
  notice(pinned?'Pinned · '+pieces[track].name:'Shuffle on');
};

const buttons=new Map([['quiet',el('quiet')]]);
const vbtn=new Map();
const canvas=document.querySelector('canvas');
function button(id,html,action){
  const b=document.createElement('button');b.innerHTML=html;b.onclick=action;
  el(id).append(b);return b;
}
for (const [id,m] of Object.entries(moods)) {
  if(id==='quiet')continue;
  const b=button('moods','<b><i></i>'+m.name+'</b><small>'+m.hint+'</small>',()=>choose(id));
  b.style.setProperty('--tint',m.color);
  b.dataset.mood=id;
  buttons.set(id,b);
}
for (const [id,label] of Object.entries(cues)){
  const b=button('reactions',icon(id)+label,()=>react(id));
  b.dataset.cue=id;
}
for(const role of voices) {
  const b=button('parts',role[0].toUpperCase()+role.slice(1),()=>{
    solo=solo===role ? null : role;
    updateMix();draw();
  });
  vbtn.set(role,b);
}
function timing(){
  return {tourBars:Number(el('length').value),transitionSeconds:Number(el('blend').value),
    cueSeconds:Number(el('cue').value)};
}
for(const id of ['length','blend','cue']){
  el(id).onchange=()=>{
    music?.setTiming(timing());
    try{localStorage.setItem('tides-timing-'+id,el(id).value)}catch{}
    draw();
  };
  try{
    const value=localStorage.getItem('tides-timing-'+id);
    if([...el(id).options].some(o=>o.value===value))el(id).value=value;
  }catch{}
}
function updateMix() {
  for(const k of ['volume','energy'])el(k).style.setProperty('--val',el(k).value+'%');
  band?.mix(el('energy').value/100,solo,el('volume').value/100);
  for(const [v,b] of vbtn)b.setAttribute('aria-pressed',String(v===solo));
}
function notice(text) {
  clearTimeout(message);
  el('toast').textContent=text;
  el('toast').classList.add('visible');
  message=setTimeout(()=>el('toast').classList.remove('visible'),1450);
}
function put(id,text) { if(el(id).textContent!==text)el(id).textContent=text }
function draw() {
  const s=music?.state(), live=s?.live;
  if(s){target=s.target;touring=s.tour}
  rememberLive(live);
  if(target!=='quiet') previous=target;
  const id=live?.id??target, m=moods[id];
  const active=ctx?.state==='running';
  const label=unlocking?'Starting':active?'Pause':ctx?'Resume':'Play';
  if(!el('play').firstElementChild || el('play').textContent!==label)el('play').innerHTML=icon(active?'pause':'play')+label;
  el('play').disabled=!!unlocking;
  el('stop').disabled=!ctx && !unlocking;
  el('export').disabled=id==='quiet';
  const playing=pieces[live?.track??track];
  put('title',playing.name);
  if(el('pin').getAttribute('aria-pressed')!==String(pinned)){
    el('pin').setAttribute('aria-pressed',String(pinned));
    el('pin').innerHTML=icon('pin')+(pinned?'Pinned':'Pin');
  }
  el('rotate').disabled=pinned || touring;
  put('badge',m.name+'  /  '+(!ctx?'Ready':!active?'Paused':touring?'Mood tour':'Now playing'));
  const queued=live && (id!==target || live.seed!==seed || live.track!==track);
  const toGo=touring && live ? Math.max(1,Math.ceil(s.next-ctx.currentTime+
    (s.timing.tourBars-1-(live.position-s.routeStart)-(s.pending ? 1 : 0))*barTime)) : 0;
  const status=unlocking && !music ? 'Preparing the instruments…' : queued ? ('Next bar  →  '+(live.track!==track?pieces[track].name:live.seed!==seed?'Version '+seed:moods[target].name)) :
    !ctx ? (heard && !pinned?'Play shuffles · Pin to replay':playing.description+' · Press Play') :
    !active ? 'Resume when you’re ready.' :
    solo ? 'Solo · '+solo+'   /   Choose again to clear' :
    touring ? 'Next  →  '+moods[tour[(tour.indexOf(id)+1)%tour.length]].name+(toGo?' in '+toGo+'s':'') :
    id==='quiet' ? 'Music is resting. Try a reaction.' : playing.description+' · '+seed;
  put('status',status);
  put('now',playing.name+' · Version '+(live?.seed??seed)+' · 6/8 · 72 BPM · Variation '+((live?.visit??0)+1)+' · Bar '+((live?.bar??0)+1));
  if(lastArt!==id){
    document.documentElement.style.setProperty('--accent',m.color);
    sea(canvas,m.color);
    lastArt=id;
  }
  for(const [key,b] of buttons){
    const selected=String(target===key);
    if(b.getAttribute('aria-pressed')!==selected)b.setAttribute('aria-pressed',selected);
  }
  if(el('tour').getAttribute('aria-pressed')!==String(touring))el('tour').setAttribute('aria-pressed',String(touring));
  const elapsed=live ? Math.max(0,Math.min(1,(ctx.currentTime-live.start)/barTime)) : 0;
  el('progress').firstElementChild.style.width=(elapsed*100)+'%';
}
function stop() {
  lastCommit=undefined;
  ticket++;
  loading?.abort();loading=undefined;
  clearInterval(timer);
  unlocking=null;
  music?.dispose(); band?.dispose();
  if(ctx && ctx.state!=='closed')ctx.close().catch(console.error);
  ctx=music=band=undefined;
  touring=false;
  clearTimeout(message);el('toast').classList.remove('visible');
  draw();
}
async function start() {
  if(unlocking)return unlocking;
  if(ctx?.state==='running' && music)return true;
  if(document.hidden)return false;
  if(!ctx && heard && !pinned && target!=='quiet'){
    const next=nextChoice();
    requestPiece(next.track,next.seed);
  }
  const mine=++ticket;
  unlocking=(async()=>{
    // Yield once so that synchronous constructor failures also clear the lock.
    await Promise.resolve();
    if(mine!==ticket)return false;
    try{
      ctx??=new AudioContext();
      await ctx.resume();
      if(mine!==ticket)return false;
      if(document.hidden){stop();return false}
      if(!music) {
        loading=new AbortController();
        const bank=await loadBank(ctx,loading.signal);
        if(mine!==ticket)return false;
        loading=undefined;
        if(document.hidden){stop();return false}
        band=ensemble(ctx,ctx.destination,bank);
        updateMix();
        music=director(ctx,band.play,{
          mood:target,seed,track,trackBars:rotation(),nextTrack:nextChoice,onBar:saveBar,
          initialVisit:pinned?replayVisit:0,timing:timing(),onTransition:band.transition,onLate:e=>console.warn('Audio gap',e)});
        music.setTour(touring);
        music.start();
        timer=setInterval(()=>{music.pump();draw()},40);
      }
      return true;
    }catch(error){
      if(mine===ticket){stop();put('status','Could not start audio. Press Play to retry.');console.error(error)}
      return false;
    }finally{
      if(mine===ticket){unlocking=null;draw()}
    }
  })();
  draw();
  return unlocking;
}
async function pause() {
  if(unlocking){stop();return}
  if(!ctx || ctx.state!=='running')return;
  const mine=ticket;
  try{await ctx.suspend()}catch{if(mine===ticket)stop()}
  if(mine===ticket)draw();
}
async function choose(id) {
  if(!Object.hasOwn(moods,id))throw Error('Unknown mood');
  if(id!==target)replayVisit=0;
  target=id;
  touring=false;
  music?.setMood(id);
  draw();
  return start();
}
async function react(id) {
  if(!Object.hasOwn(cues,id))throw Error('Unknown reaction');
  if(!await start() || !music)return false;
  if(!music.react(id)){notice('Let the last cue ring');return false}
  notice(cues[id]);
  const b=document.querySelector('[data-cue="'+id+'"]');
  b.classList.add('hit');setTimeout(()=>b.classList.remove('hit'),460);
  return true;
}
function changeSeed(n) {
  if(!Number.isSafeInteger(n)||n<0||n>999999) {el('seed').value=seed;return}
  requestPiece(track,n);
}
function download() {
  const current=music?.state().live??{id:target,track,seed,visit:replayVisit};
  if(current.id==='quiet')return;
  const name=['Tides',current.track,current.id,current.seed,'v'+(current.visit+1)].join('-');
  const bars=arrangement(current.id,current.seed,32,current.visit,current.track);
  const blob=new Blob([encodeMidi(bars,{bpm,name})],{type:'audio/midi'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name+'.mid';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  notice('Saved 32 bars · '+moods[current.id].name);
}
el('play').onclick=()=>ctx?.state==='running'?pause():start();
el('stop').onclick=stop;
el('tour').onclick=()=>{
  touring=!touring;music?.setTour(touring);
  if(touring)start();draw();
};
el('quiet').onclick=()=>choose(target==='quiet' ? previous : 'quiet');
el('fresh').onclick=()=>{
  changeSeed((seed+1+crypto.getRandomValues(new Uint32Array(1))[0]%999999)%1000000);
  start();
};
el('seed').onchange=()=>changeSeed(/^\d{1,6}$/.test(el('seed').value)?Number(el('seed').value):NaN);
el('seed').onkeydown=e=>{if(e.key==='Enter')el('seed').blur()};
el('export').onclick=download;
el('volume').oninput=el('energy').oninput=updateMix;
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(unlocking)stop();else pause()}});
window.addEventListener('pagehide',stop);
new ResizeObserver(()=>{lastArt=null;draw()}).observe(canvas);
// Game events never unlock or resume audio on the player's behalf.
window.tides=Object.freeze({
  start,pause,stop,
  tracks:()=>ids.slice(),
  setTrack(id,n=seed){
    if(!Number.isSafeInteger(n)||n<0||n>999999)throw Error('Invalid version');
    requestPiece(id,n);return true;
  },
  setTiming(values){
    const controls={tourBars:'length',transitionSeconds:'blend',cueSeconds:'cue'};
    const keys=Object.keys(values);
    if(!keys.every(k=>Object.hasOwn(controls,k) && [...el(controls[k]).options].some(o=>o.value===String(values[k]))))
      throw Error('Choose values available in the timing controls');
    for(const k of keys)el(controls[k]).value=String(values[k]);
    music?.setTiming(timing());draw();return true;
  },
  setMood(id){if(!music)return false;music.setMood(id);draw();return true},
  react(id){if(!music?.react(id))return false;notice(cues[id]);return true},
  handle(event){
    if(!Object.hasOwn(events,event))throw Error('Unknown game event');
    const k=events[event];return Object.hasOwn(cues,k)?window.tides.react(k):window.tides.setMood(k);
  },
  state:()=>music?.state(),
});
updateMix();
draw();
