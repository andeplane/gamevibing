import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accent, arrangement, barTime, compose, cues, events, moods, tour, unit, voices} from './score.mjs';
import {director} from './director.mjs';
import {encodeMidi} from './midi.mjs';

function checkNote({voice, at, len, midi, velocity}) {
  assert(voices.includes(voice));
  assert(at >= 0 && at < 6 && Number.isFinite(len) && len > 0);
  assert(Number.isInteger(midi) && midi >= 0 && midi <= 127);
  assert(velocity > 0 && velocity <= 1);
}

test('seeds change the melody and reproduce the same take', () => {
  assert.equal(barTime, 6 * unit);
  assert.deepEqual([...tour].sort(), Object.keys(moods).filter(id => id !== 'quiet').sort());
  assert.deepEqual(new Set(Object.values(events)), new Set([...Object.keys(moods), ...Object.keys(cues)]));
  for (const id of Object.keys(moods)) {
    const melodies = new Set();
    for (const seed of [1, 2, 17, 71, 103]) {
      const bars = arrangement(id, seed, 16);
      assert.deepEqual(bars, arrangement(id, seed, 16));
      bars.flat().forEach(checkNote);
      assert.equal(bars.flat().length === 0, id === 'quiet');
      assert(encodeMidi(bars).length > 0);
      const pitches = bars.map(bar => bar.filter(n => n.voice === moods[id].line).map(n => n.midi));
      melodies.add(JSON.stringify(pitches));
      for (const key of Object.keys(cues)) {
        const notes = accent(key, id, seed, 3);
        assert(notes.length);
        notes.forEach(checkNote);
      }
    }
    if (id !== 'quiet') assert(melodies.size > 1, id);
  }
});

function rig(mood = 'calm') {
  const clock = {currentTime: 1, state: 'running'}, bars = [], sounds = [], late = [];
  const score = director(clock, (note, start, cue) => sounds.push({note, start, cue}),
    {mood, seed: 71, onBar: bar => bars.push(bar), onLate: info => late.push(info)});
  function advance() {
    clock.currentTime = score.state().next - .09;
    score.pump();
    score.pump();
    clock.currentTime = bars.at(-1).start;
    return score.state().live;
  }
  return {clock, score, bars, sounds, late, advance};
}

test('every pair of moods shares the clock, including transitions to and from silence', () => {
  for (const from of Object.keys(moods)) for (const to of Object.keys(moods)) {
    const {score, bars, sounds, advance} = rig(from);
    score.start();
    score.setMood(to);
    const live = advance();
    assert.equal(bars.length, 2);
    assert.equal(live.id, to);
    assert.equal(live.bar, Number(from === to));
    assert.equal(live.start, bars[0].start + barTime);
    assert.deepEqual(sounds.filter(s => s.start === live.start && !s.cue).map(s => s.note),
      compose(to, live.seed, live.bar, live.visit));
  }
});

test('latest request wins until scheduling, then changes wait for the following bar', () => {
  const {clock, score, bars, advance} = rig();
  score.start();
  clock.currentTime = bars[0].start;
  score.setMood('scary');
  score.setMood('chase');
  score.setSeed(313);
  clock.currentTime = score.state().next - .08;
  score.pump();
  score.setMood('relief');
  assert.equal(score.state().live.id, 'calm');
  assert.equal(score.state().pending.id, 'chase');
  assert.equal(score.state().pending.seed, 313);
  assert.equal(advance().id, 'relief');
  assert.deepEqual(bars.map(b => b.id), ['calm','chase','relief']);
});

test('game events request moods or trigger short accents with global and per-cue cooldowns', () => {
  const {clock, score, bars, sounds, advance} = rig();
  score.start();
  clock.currentTime = bars[0].start + .1;
  assert(score.handle('found'));
  assert.equal(score.handle('solved'), false);
  clock.currentTime += .24;
  assert.equal(score.handle('found'), false);
  assert(score.handle('solved'));
  assert.equal(score.state().target, 'calm');
  assert.equal(advance().bar, 1);
  for (const [event, key] of Object.entries(events)) {
    const start = sounds.length;
    assert(score.handle(event));
    if (Object.hasOwn(moods, key)) {
      assert.equal(advance().id, key);
    } else {
      const {id, seed, bar, visit} = score.state().live;
      assert.deepEqual(sounds.slice(start).filter(s => s.cue).map(s => s.note),
        accent(key, id, seed, bar, visit));
      advance();
    }
  }
  assert.throws(() => score.handle('unknown'));
});

test('tour plays four bars per mood and yields to a manual choice', () => {
  const {score, bars, advance} = rig();
  score.setTour(true);
  score.start();
  for (let i = 0; i < tour.length * 4; i++) advance();
  assert.deepEqual(bars.map(b => b.id), [...tour.flatMap(id => Array(4).fill(id)), tour[0]]);
  score.setMood('quiet');
  assert.equal(score.state().tour, false);
  assert.equal(advance().id, 'quiet');
});

test('pause blocks music and cues, recovery skips a backlog, disposal stops scheduling', () => {
  const {clock, score, bars, late} = rig();
  clock.state = 'suspended';
  assert.throws(() => score.start());
  clock.state = 'running';
  score.start();
  assert.throws(() => score.start());
  clock.currentTime += 90;
  clock.state = 'suspended';
  score.pump();
  assert.equal(score.react('warning'), false);
  assert.equal(bars.length, 1);
  clock.state = 'running';
  score.pump();
  score.pump();
  assert.equal(late.length, 1);
  assert.equal(bars.length, 2);
  assert(bars[1].start > clock.currentTime);
  score.dispose();
  clock.currentTime += 12;
  score.pump();
  assert.equal(score.react('reward'), false);
  assert.equal(bars.length, 2);
});
