// Original four-bar studies. Edit the parts here, or edit each resulting Type 1 MIDI.
// Each row is a bar of 6/8. Tempo is quarter notes per minute. Middle C is 60.
const { Midi } = require('@tonejs/midi');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const directory = process.argv[2];
if (!directory) throw Error('Usage: node phrases.cjs NEW_DIRECTORY');
mkdirSync(directory);

// All four start in D minor and leave A and E over the bar line. Only those two
// pitches are sustained into the next entry. A new chord deserves a new join test.
const chords = {
  d: [38,45,53,57,62,65], f: [41,48,53,57,60,65], b: [34,46,53,57,62,65],
  c: [36,43,52,55,60,64], g: [43,50,55,59,62,67], a: [33,45,52,57,64,69],
};
// Each melody event is [offset in eighths, pitch, length in eighths, velocity].
const forms = {
  reach: ['dfca', [
    [[0,65,2,54],[2,69,1,43],[3,74,2.5,61]], [[0,72,4,58],[4,69,1.5,44]],
    [[1,67,2,47],[3,64,2,42]], [[0,69,4,47]],
  ]],
  arch: ['dgba', [
    [[1,74,1,46],[2,76,1,51],[3,77,2.6,62]], [[0,79,3,58],[4,74,1.7,46]],
    [[0,70,2,54],[2,69,1,44],[3,65,2,49]], [[0,64,3.5,42]],
  ]],
  turn: ['dbfa', [
    [[0,69,3.5,53],[4,65,2,42]], [[0,62,2,47],[3,65,1,44],[4,69,1.6,48]],
    [[0,72,2,57],[2,69,1,45],[3,65,2.4,43]], [[1,64,1.5,41],[3,69,2,45]],
  ]],
  rest: ['dcga', [
    [[0,62,4,43]], [], [[3,67,2,39]], [[0,69,2,36]],
  ]],
};
const parts = [['Piano',0],['Nylon guitar',24],['Strings',49],['Cello',42],['Celesta',8]];
for (const [name, [changes, tune]] of Object.entries(forms)) {
  const m = new Midi();
  m.header.name = name;
  m.header.setTempo(60);
  m.header.timeSignatures.push({ticks:0,timeSignature:[6,8]});
  const tracks = parts.map(([label,program],i)=>{
    const track = m.addTrack();
    track.name = label;
    track.channel = i;
    track.instrument.number = program;
    return track;
  });
  const eighth = m.header.ppq / 2;
  for (const [bar,key] of [...changes].entries()) {
    const h = chords[key], quiet = name === 'rest', end = bar === 3;
    const tick = at => Math.round((bar * 6 + at) * eighth);
    function note(track, at, pitch, length, v) {
      tracks[track].addNote({ticks:tick(at),midi:pitch,durationTicks:Math.round(length*eighth),velocity:v/127});
    }
    for (const pitch of tune[bar]) note(0,...pitch);
    const pattern = quiet ? [1,-1,-1,3] : bar % 2 ? [1,2,3,-1,4] : [1,3,-1,2,4,3];
    pattern.forEach((j,k)=>{
      if (j>=0) note(1,k+0.025,h[j],k===0?2.7:1.32,[55,41,40,48,38,40][k]-(quiet?10:0));
    });
    [2,3,4].forEach((j,k)=>note(2,k*0.037,h[j],end?5.9:5.7,51-4*k));
    // Fingered bass motion under the high melody, a longer bow under the sparse answer.
    const root = h[0] < 36 ? h[0]+12 : h[0]; // Cello low C is MIDI 36.
    note(3,0,root,!end && name==='arch'?3.6:5.55,quiet?44:57);
    if (!end && name==='arch') note(3,4,h[1]===root?h[2]:h[1],1.65,48);
    if (bar===1 || (bar===2 && !quiet)) note(4,3.1,h[4]+12,2.15,quiet?40:51);
    for (let j=0;j<30;j++) {
      const swell = Math.sin((j/30)*Math.PI);
      for (const i of [2,3]) tracks[i].addCC({
        number:11,ticks:tick(j/5),value:Math.round((quiet?64:79)+(i===2?23:15)*swell)/127,
      });
    }
  }
  const bytes = m.toArray();
  const roundTrip = new Midi(bytes);
  if (roundTrip.tracks.length!==tracks.length || roundTrip.tracks.some((t,i)=>
    t.name!==tracks[i].name || t.notes.length!==tracks[i].notes.length || t.duration>12))
    throw Error('Unexpected MIDI round trip for '+name);
  writeFileSync(path.join(directory,name+'.mid'),bytes,{flag:'wx'});
}
