import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {intro,promptEnd,followUp,books,threads} from '../dist/books.js';
import {decodeVoice} from '../dist/narration.js';
import {worlds} from '../dist/worlds.js';
import {promptScripts} from '../dist/prompts.js';
import {propScripts,suggestions,treasures} from '../dist/treasures.js';
import {actions} from '../dist/guess.js';

test('all books, worlds and drawing branches have matching, non-silent offline narration',()=>{
  const scripts=Object.fromEntries(books.map(b=>['book-'+b.id,b.text]));
  assert.equal(books.length,6);
  assert.deepEqual(Object.keys(threads).sort(),Object.keys(actions).sort());
  for(const role of Object.keys(threads))scripts['draw-'+role]=followUp(role);
  for(let i=0;i<3;i++){
    scripts['end-'+i]=promptEnd(i);
    for(const world of Object.keys(worlds))scripts['start-'+world+'-'+i]=intro(world,i);
  }
  Object.assign(scripts,promptScripts(),propScripts());
  const texts=JSON.parse(readFileSync('design/narration.json'));
  const worker=readFileSync('dist/sw.js','utf8');
  assert.deepEqual(readdirSync('dist/voice').sort(),Object.keys(scripts).map(k=>k+'.ima').sort());
  for(const [id,text] of Object.entries(scripts)){
    const path='voice/'+id+'.ima';
    assert.equal(texts[id],createHash('sha256').update(text).digest('hex'),id);
    const bytes=readFileSync('dist/'+path);
    assert.ok(worker.includes('"'+path+'": "'+createHash('sha256').update(bytes).digest('base64')+'"'),path);
    const samples=decodeVoice(bytes);
    assert.ok(samples.length>16000&&samples.length<16000*60,path);
    const power=samples.reduce((n,x)=>n+x*x,0)/samples.length;
    assert.ok(power>.0001&&power<.22,id+' '+power);
  }
});
test('IMA starts at zero on every clip and reads high nibble first',()=>{
  for(let i=0;i<2;i++)assert.deepEqual(Array.from(decodeVoice(Uint8Array.of(0x71,0xf0)),n=>n*32768),[11,17,-8,-5]);
});
test('every drawing and new item has three valid replies, including a chest for the key',()=>{
  assert.equal(Object.keys(treasures).length,24);
  for(const key of [...Object.keys(actions),...Object.keys(treasures)]){
    assert.equal(new Set(suggestions[key]).size,3,key);
    for(const answer of suggestions[key])assert.ok(Object.hasOwn(treasures,answer));
  }
  for(const [, ,role] of Object.values(treasures))assert.ok(Object.hasOwn(actions,role));
  assert.equal(suggestions.friend[0],'chest');
  assert.equal(suggestions.key[0],'chest');
});
