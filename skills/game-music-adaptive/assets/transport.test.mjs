import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScore, layers, phrasePicker } from './transport.mjs';

const keys = ['reach','arch','turn','rest'];
const sections = keys.map(id => ({
  id, next:keys.filter(x => x!==id), sampleRate:44100, bodyFrames:529200,
  buffers: Array.from({length:5}, () => ({sampleRate:44100,length:617400,numberOfChannels:2})),
}));

test('two visits can open differently, deterministic 30-minute traversal exercises every join', () => {
  function walk(seed) {
    const pick=phrasePicker(sections,seed), log=[];
    for(let i=0;i<150;i++) {
      const last=log.slice(-2), id=pick(last);
      assert(!last.includes(id));
      log.push(id);
    }
    return log;
  }
  // Keep the first-visit listening pass in references/audition.md reproducible.
  const visit=walk(1).slice(0,21);
  assert.equal(visit[0],'turn');
  assert.equal(new Set(visit.slice(1).map((s,i)=>visit[i]+'>'+s)).size,12);
  const a=walk(17);
  assert.deepEqual(a,walk(17));
  assert(new Set([1,2,3,4,5].map(x=>walk(x)[0])).size>1);
  assert.equal(new Set(a.slice(1).map((s,i)=>a[i]+'>'+s)).size,12);
  const forced=phrasePicker([{id:'hold',next:['hold']}]);
  assert.equal(forced(['hold']),'hold');
  assert.throws(()=>phrasePicker([{id:'a',next:['missing']}]));
});

test('continuous levels are finite and reversible',()=>{
  for(let i=0;i<=100;i++)assert(layers(i/100).every(x=>x>=0&&x<=1));
  assert.throws(()=>layers(NaN));
  assert.deepEqual(layers(-1),layers(0));
  assert.deepEqual(layers(1),layers(2));
});

test('one clock, no re-triggers, tail overlap, hitches and teardown',t=>{
  const log=[],sources=[], scheduled=[];
  const ctx={currentTime:2,state:'running',
    createGain:()=>({connect(){},disconnect(){},gain:{setTargetAtTime(...args){log.push(args)}}}),
    createBufferSource:()=>({connect(){},disconnect(){},start(at){this.at=at;sources.push(this)},stop(){this.stopped=true}})};
  let pump,closed=false;
  t.mock.method(globalThis,'setInterval',fn=>{pump=fn;return 1});
  t.mock.method(globalThis,'clearInterval',()=>{closed=true});
  const args={context:ctx,output:{context:ctx},sections,onSchedule:e=>scheduled.push(e)};
  const score=createScore(args);
  score.start(layers(0));
  assert.throws(()=>score.start(layers(0)));
  assert.equal(sources.length,5);
  assert(sources.every(s=>s.at===2.1));
  for(const x of [0.2,0.7,0.49,0.51,0.49])score.setLevels(layers(x));
  assert.equal(sources.length,5);
  assert.equal(log.length,30);
  ctx.currentTime=13.9;
  pump();pump();
  assert.equal(sources.length,10);
  assert(sources.slice(5).every(s=>s.at===14.1));
  assert.equal(scheduled[1].late,false);
  assert(!sources[0].stopped);
  ctx.currentTime=150;
  pump();
  assert.equal(scheduled.length,3);
  assert.equal(scheduled[2].late,true);
  assert.equal(scheduled[2].start,150.1);
  score.dispose();score.dispose();pump();
  assert(closed && sources.every(s=>s.stopped));
  assert.equal(scheduled.length,3);
  assert.throws(()=>createScore({...args,sections:[{...sections[0],id:'a',next:['a'],
    buffers:[sections[0].buffers[0],{...sections[0].buffers[1],length:617399}]}]}));
});
