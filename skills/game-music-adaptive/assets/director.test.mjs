import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accent, arrangement, barTime, compose, cues, events, moods, pivotNotes, tour, unit, voices} from './score.mjs';
import {director} from './director.mjs';
import {encodeMidi} from './midi.mjs';

function checkNote({voice, at, len, midi, velocity}, span = 6) {
  assert(voices.includes(voice));
  assert(at >= 0 && at < span && Number.isFinite(len) && len > 0);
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
      bars.flat().forEach(note => checkNote(note));
      assert.equal(bars.flat().length === 0, id === 'quiet');
      assert(encodeMidi(bars).length > 0);
      const pitches = bars.map(bar => bar.filter(n => n.voice === moods[id].line).map(n => n.midi));
      melodies.add(JSON.stringify(pitches));
      for (const key of Object.keys(cues)) {
        for (const seconds of [1.25, 2.5, 5]) {
          const notes = accent(key, id, seed, 3, 0, seconds);
          assert.equal(notes[0].at, 0);
          notes.forEach(note => checkNote(note, seconds/unit));
          const end = Math.max(...notes.map(n => n.at + n.len));
          assert(Math.abs(end * unit - seconds) < 1e-9, key);
        }
      }
    }
    if (id !== 'quiet') assert(melodies.size > 1, id);
  }
});

function rig(mood = 'calm') {
  const clock = {currentTime: 1, state: 'running'}, bars = [], sounds = [], late = [];
  const transitions = [];
  const score = director(clock, (note, start, cue) => sounds.push({note, start, cue}),
    {mood, seed: 71, onBar: bar => bars.push(bar), onLate: info => late.push(info),
      onTransition: (from, to, seconds) => transitions.push({from, to, seconds})});
  function advance() {
    clock.currentTime = score.state().next - .09;
    score.pump();
    score.pump();
    clock.currentTime = bars.at(-1).start;
    return score.state().live;
  }
  return {clock, score, bars, sounds, late, transitions, advance};
}

test('every pair of moods shares the clock, including transitions to and from silence', () => {
  for (const from of Object.keys(moods)) for (const to of Object.keys(moods)) {
    const {score, bars, sounds, transitions, advance} = rig(from);
    score.start();
    score.setMood(to);
    const live = advance();
    assert.equal(bars.length, 2);
    assert.equal(live.id, to);
    assert.equal(transitions.length, Number(from !== to));
    if (from !== to) {
      const [edge] = transitions;
      assert.equal(edge.from.id, from);
      assert.deepEqual(edge.to, live);
      assert.equal(edge.seconds, 2.5);
      const pivots = pivotNotes(edge.from, edge.to, edge.seconds);
      assert.equal(pivots.length === 0, from === 'quiet');
      for (const note of pivots) {
        checkNote(note);
        assert.equal(note.at, 0);
        assert.equal(note.len * unit, edge.seconds);
      }
    }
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
  clock.currentTime += .40;
  assert.equal(score.handle('solved'), false);
  clock.currentTime += .04;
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

test('tour defaults to eight bars per mood and yields to a manual choice', () => {
  const {score, bars, advance} = rig();
  score.setTour(true);
  score.start();
  for (let i = 0; i < tour.length * 8; i++) advance();
  assert.deepEqual(bars.map(b => b.id), [...tour.flatMap(id => Array(8).fill(id)), tour[0]]);
  score.setMood('quiet');
  assert.equal(score.state().tour, false);
  assert.equal(advance().id, 'quiet');
});

test('a pivot holds common tones or connects to the closest destination note', () => {
  // D major to D minor keeps D and A. C major has no common pitch with D major.
  const d = {id:'calm', seed:71, bar:0};
  const shared = pivotNotes(d, {...d, id:'scary'}, 5);
  assert.deepEqual(new Set(shared.map(n => n.midi % 12)), new Set([2, 9]));
  assert(shared.every(n => n.len * unit === 5));
  const step = pivotNotes(d, {...d, seed:72}, 1.25);
  assert.deepEqual(step.map(n => n.midi % 12), [7]); // F sharp to G
  assert.equal(step[0].len * unit, 1.25);
});

test('live timing changes apply to the current tour section without restarting it', () => {
  const {score, transitions, advance} = rig();
  score.setTour(true);
  score.start();
  for (let i = 0; i < 6; i++) advance();
  score.setTiming({tourBars:4, transitionSeconds:5});
  assert.equal(score.state().live.bar, 6);
  assert.equal(advance().id, tour[1]);
  assert.equal(transitions[0].seconds, 5);
  assert.equal(transitions[0].from.bar, 6);
  for (let i = 0; i < 3; i++) advance();
  score.setTiming({tourBars:9});
  for (let i = 4; i < 9; i++) assert.equal(advance().bar, i);
  assert.equal(advance().id, tour[2]);
  assert.equal(transitions.length, 2);
  assert.equal(transitions[1].seconds, 5);
  for (const changes of [{tourBars:3}, {tourBars:65}, {tourBars:4.2}, {cueSeconds:1},
                         {cueSeconds:NaN}, {transitionSeconds:5.1}])
    assert.throws(() => score.setTiming(changes));
  assert.deepEqual(score.state().timing, {tourBars:9, transitionSeconds:5, cueSeconds:2.5});
});

test('cue duration scales both the written response and the same-event cooldown', () => {
  for (const seconds of [1.25, 2.5, 5]) {
    const {score, clock, bars, sounds, advance} = rig();
    score.start();
    clock.currentTime = bars[0].start;
    score.setTiming({cueSeconds: seconds});
    const t = clock.currentTime;
    assert(score.react('success'));
    const first = sounds.filter(s => s.cue);
    assert.deepEqual(first.map(s => s.note), accent('success', 'calm', 71, 0, 0, seconds));
    assert(first.every(s => s.start === t + .015));
    if (seconds * .72 > barTime) advance();
    clock.currentTime = t + seconds * .72 - .01;
    assert.equal(score.react('success'), false);
    clock.currentTime += .02;
    assert(score.react('success'));
  }
});

test('revisiting a mood gives a repeatable variation and changing seed resets visits', () => {
  const {score, bars, transitions, advance} = rig();
  score.start();
  score.setMood('mystery');
  assert.equal(advance().visit, 0);
  score.setMood('calm');
  assert.equal(advance().visit, 1);
  assert.deepEqual(bars.at(-1).notes, arrangement('calm', 71, 1, 1)[0]);
  score.setSeed(72);
  assert.equal(advance().visit, 0);
  assert.deepEqual(bars.at(-1).notes, arrangement('calm', 72, 1)[0]);
  assert.equal(transitions.at(-1).to.seed, 72);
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
  assert.throws(() => score.start());
  assert.equal(bars.length, 2);
});
