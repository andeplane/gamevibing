import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pieces, pieceFor} from './pieces.mjs';
import {accent, arrangement, barTime, compose, moods, voices} from './score.mjs';
import {director} from './director.mjs';
import {encodeMidi} from './midi.mjs';

const tracks = Object.keys(pieces);
const seed = 71;

test('six pieces have different melodic intervals and rhythms at the same seed and mood', () => {
  assert.equal(tracks.length, 6);
  const intervals = new Set(), rhythms = new Set();
  for (const track of tracks) {
    const lead = pieceFor(track).lead ?? moods.calm.line;
    const bars = arrangement('calm', seed, 8, 0, track);
    const head = bars.flatMap((bar, i) => bar.filter(n => n.voice === lead)
      .map(n => ({tick: Math.round((6*i + n.at)*4), key:n.midi}))).slice(0, 6);
    assert.equal(head.length, 6, track);
    // Discard instrument, register, transposition, dynamics and sub-grid timing.
    intervals.add(head.slice(1).map((n, i) => ((n.key - head[i].key) % 12 + 12) % 12).join());
    rhythms.add(head.slice(1).map((n, i) => n.tick - head[i].tick).join());
  }
  assert.equal(intervals.size, tracks.length);
  assert.equal(rhythms.size, tracks.length);
  assert.deepEqual(arrangement('calm', seed, 8), arrangement('calm', seed, 8, 0, 'lantern'));
});

test('every piece responds to mood and produces valid notes across its full form', () => {
  for (const track of tracks) {
    const scores = new Set();
    for (const id of Object.keys(moods)) {
      const bars = arrangement(id, seed, 32, 0, track);
      assert.equal(bars.every(bar => !bar.length), id === 'quiet');
      for (const bar of bars) for (const n of bar) {
        assert(voices.includes(n.voice) && Number.isInteger(n.midi) && n.midi >= 0 && n.midi <= 127);
        assert(n.at >= 0 && n.at < 6 && Number.isFinite(n.len) && n.len > 0);
        assert(n.velocity > 0 && n.velocity <= 1);
      }
      assert(encodeMidi(bars).length > 0);
      // Compare the written pitches and attacks without velocity or instrument labels.
      scores.add(JSON.stringify(bars.slice(0,8).map(bar => bar.filter(n => n.voice !== 'drums')
        .map(n => [Math.round(n.at*4), n.midi]).sort(([a,x],[b,y]) => a-b || x-y))));
    }
    assert.equal(scores.size, Object.keys(moods).length, track);
  }
});

function player(options) {
  const clock = {state:'running', currentTime:0}, bars = [], changes = [], accents = [];
  const score = director(clock, (note, start, cue) => { if (cue) accents.push(note); },
    {seed, ...options, onBar:bar => bars.push(bar), onTransition:(a,b) => changes.push([a.track,b.track])});
  score.start();
  clock.currentTime = bars[0].start;
  function advance() {
    clock.currentTime = score.state().next - .08;
    score.pump();
    clock.currentTime = bars.at(-1).start;
    return score.state().live;
  }
  return {clock, bars, changes, score, advance, accents};
}

test('revisits vary the chosen piece and its source can recreate the live take', () => {
  for (const track of tracks) {
    const {bars, score, advance} = player({track, initialVisit:2});
    assert.equal(score.state().live.visit, 2);
    score.setMood('scary');
    assert.equal(advance().visit, 0);
    score.setMood('calm');
    const live = advance();
    assert.equal(live.visit, 3);
    for (let i=1; i<8; i++) advance();
    const heard = bars.slice(-8).map(bar => bar.notes);
    assert.deepEqual(heard, arrangement('calm', seed, 8, live.visit, track));
    const pitches = notes => notes.map(bar => bar.map(n => n.midi));
    assert.notDeepEqual(pitches(heard), pitches(arrangement('calm', seed, 8, 2, track)));
  }
});

test('a pending bar keeps its piece and cues until the queued choice takes effect', () => {
  const {score, clock, bars, advance, changes, accents} = player({track:'reef'});
  score.setTrack('north');
  score.setTrack('return', 72);
  clock.currentTime = score.state().next - .1;
  score.pump();
  score.setTrack('harbor', 73);
  assert.equal(score.state().live.track, 'reef');
  assert.equal(score.state().pending.track, 'return');
  assert.equal(score.state().track, 'harbor');
  assert(score.react('discovery'));
  assert.deepEqual(accents, accent('discovery','calm',seed,0,0,barTime,'reef'));
  clock.currentTime = bars[1].start;
  assert.equal(score.state().live.seed, 72);
  const live = advance();
  assert.equal(live.track, 'harbor');
  assert.equal(live.seed, 73);
  assert(Math.abs(live.start - bars[0].start - 2*barTime) < 1e-9);
  assert.deepEqual(changes, [['reef','return'],['return','harbor']]);
  assert.deepEqual(bars[2].notes, compose('calm',73,0,0,'harbor'));
  assert.throws(() => score.setTrack('missing'));
  assert.equal(score.state().track, 'harbor');
});

test('rotation respects manual choices, the mood tour and quiet sections', () => {
  const calls = [];
  const {score, advance} = player({track:'shoals', trackBars:4, nextTrack:(track,n) => {
    calls.push([track,n]);
    return {track:'north',seed:n+1};
  }});
  for (let i=1; i<4; i++) assert.equal(advance().track, 'shoals');
  score.setTrack('reef');
  for (let i=0; i<4; i++) assert.equal(advance().track, 'reef');
  const live = advance();
  assert.deepEqual(calls, [['reef',seed]]);
  assert.equal(live.track, 'north');
  assert.equal(live.seed, seed+1);
  assert.equal(live.bar, 0);
  assert.equal(live.id, 'calm');
  score.setTour(true);
  for (let i=0; i<10; i++) assert.equal(advance().track, 'north');
  score.setMood('quiet');
  for (let i=0; i<6; i++) assert.equal(advance().id, 'quiet');
  score.setMood('scary');
  for (let i=0; i<4; i++) assert.equal(advance().track, 'north');
  score.setRotation(0);
  advance();
  assert.equal(calls.length, 1);
  assert.throws(() => score.setRotation(3));
});
