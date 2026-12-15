// Generate a directory of game music MIDI files from a theme number.
// node generate.mjs NEW_DIRECTORY [theme] [bars per mood] [variations] [piece ID or all]
import {pieces} from './pieces.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {accent,arrangement,bpm,cues,events,theme,tour,transpose} from './score.mjs';
import {encodeMidi} from './midi.mjs';

const [directory, key='71', size='32', variations='1', which='lantern', ...extra]=process.argv.slice(2);
const seed=Number(key), count=Number(size), takes=Number(variations);
if(!directory || (which!=='all' && !Object.hasOwn(pieces,which)) || extra.length || !/^\d{1,6}$/.test(key) ||
  !Number.isInteger(count) || count<1 || count>512 ||
  !Number.isInteger(takes) || takes<1 || takes>16) {
  throw Error('Usage: node generate.mjs NEW_DIRECTORY [theme 0–999999] [bars 1–512] [variations 1–16] [piece ID or all]');
}
mkdirSync(directory);
const files=[];
function write(name,bars) {
  const file=name+'.mid';
  writeFileSync(join(directory,file), encodeMidi(bars,{bpm,name}),{flag:'wx'});
  files.push(file);
}
const tracks=which==='all'?Object.keys(pieces):[which];
for(const track of tracks) {
  const prefix=which==='all'||track!=='lantern'?track+'-':'';
  for(const id of tour) {
    for(let v=0;v<takes;v++) write(prefix+id+'-v'+(v+1),arrangement(id,seed,count,v,track));
  }
  // Preview the gestures in the starting harmony. The live version follows the
  // harmony at the moment of the event, so prefer accent() for a changing score.
  for(const key of Object.keys(cues)) write(prefix+'cue-'+key,[accent(key,'calm',seed,0,0,undefined,track)]);
}
const manifest={seed,bpm,meter:'6/8',tonicMidi:62+transpose(seed),motifDegrees:theme(seed,tracks[0]),
  tracks:tracks.map(id=>({id,name:pieces[id].name,motifDegrees:theme(seed,id)})),
  barsPerMood:count,variations:takes,events,files};
writeFileSync(join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log('Wrote '+files.length+' MIDI files for theme '+seed);
