import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {packAlbum,unpackAlbum} from '../dist/backup.js';
import {recognizer} from '../dist/recognition.js';

const item={name:'Мишка',width:1,height:1,pixels:new Uint8ClampedArray([233,27,18,127]),role:'bear',toy:true,style:'walk',hat:'🎀',tint:''};
const example={role:'bear',toy:true,style:'walk',grid:Array(257).fill(.25)};
function signed(body){
  const sha256=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  return new Blob([JSON.stringify({body,sha256})]);
}
test('portable album keeps exact RGBA, shape and motion, excluding source frames and audio',async()=>{
  const text=await packAlbum([{...item,photo:'secret frame',voice:'private clip',key:166}],[example]);
  assert.ok(!/secret frame|private clip|"key"/.test(text));
  assert.deepEqual(await unpackAlbum(new Blob([text])),{items:[item],examples:[example]});
  await assert.rejects(unpackAlbum(new Blob([text.replace('Мишка','Бобёр')])));
});
test('a valid checksum cannot smuggle wrong dimensions, names, roles or bad examples',async()=>{
  const {body}=JSON.parse(await packAlbum([item],[example]));
  for(const patch of [{width:1e9},{height:-1},{pixels:'!!!!'},{style:'mimic'},{role:'__proto__'},{name:'Я'.repeat(19)},{tint:'url(https://example.org)'}]){
    await assert.rejects(unpackAlbum(signed({...body,heroes:[body.heroes[0],{...body.heroes[0],...patch}]})));
  }
  await assert.rejects(unpackAlbum(signed({...body,examples:[{...example,grid:[1]}]})));
  await assert.rejects(unpackAlbum(signed({...body,heroes:Array(17).fill(body.heroes[0])})));
});
test('importing examples twice never replaces familiar shapes or evicts the oldest',()=>{
  let saved='[]';
  const memory=recognizer(()=>({getItem:()=>saved,setItem:(_,s)=>saved=s}));
  assert.equal(memory.merge([example]),true);
  assert.equal(memory.merge([{...example,role:'fish'}]),true);
  assert.equal(memory.count,1);assert.equal(memory.examples()[0].role,'bear');
  saved=JSON.stringify(Array(32).fill(example));
  assert.equal(memory.merge([{...example,grid:Array(257).fill(1)}]),false);
  assert.deepEqual(memory.examples(),Array(32).fill(example));
});
