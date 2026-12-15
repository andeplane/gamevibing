// Run with Node 22+ to create a portable demo. No network or dependencies.
// Only handles this example's named imports and top-level exports.
import {readFileSync,writeFileSync} from 'node:fs';
const output=process.argv[2];
if(!output) throw Error('Pass a new HTML output path');
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const bank=JSON.parse(read('recordings/index.json'));
for(const sample of bank.samples) {
  if(!/^[a-z]+-\d+\.mp3$/.test(sample.file))throw Error('Unexpected recording path');
  sample.data=readFileSync(new URL('recordings/'+sample.file,import.meta.url)).toString('base64');
}
const scripts=['pieces','playlist','score','midi','ensemble','director','sea','tides'].map(id=>{
  const file=read(id+'.mjs').replace('const embedded = null;',()=> 'const embedded = '+JSON.stringify(bank)+';');
  const names=[...file.matchAll(/^export (?:const|(?:async )?function) (\w+)/gm)].map(m=>m[1]);
  const code=file.replace(/^import (\{[^\n]+\}) from '\.\/(\w+)\.mjs';/gm,'const $1=modules.$2;')
    .replace(/^export /gm,'');
  if(/^(import|export) /m.test(code) || /<\/script/i.test(code)) throw Error('Check module '+id);
  return 'modules.'+id+'=(()=>{\n'+code+'\nreturn {'+names.join(',')+'};})();';
});
const html=read('tides.html');
const tag='<script type="module" src="./tides.mjs"></script>';
if(!html.includes(tag)) throw Error('Check the entry point');
const code='const modules={};\n'+scripts.join('\n');
writeFileSync(output,html.replace(tag,()=>'<script type="module">\n'+code+'\n</script>'),{flag:'wx'});
