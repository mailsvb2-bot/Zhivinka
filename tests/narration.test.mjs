import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {intro,promptEnd,followUp,books,threads} from '../dist/books.js';
import {decodeVoice,narrator} from '../dist/narration.js';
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

test('retry after a paused story loses its audio output keeps the same position',async t=>{
  const starts=[],states=[];
  let audio,failResume=false,fetches=0;
  t.mock.method(globalThis,'fetch',async()=>{
    fetches++;
    return new Response(new Uint8Array(160000),{headers:{'Content-Type':'application/octet-stream'}});
  });
  const windowBefore=globalThis.window,contextBefore=globalThis.AudioContext;
  globalThis.window={setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){}};
  globalThis.AudioContext=class {
    currentTime=0;
    state='running';
    destination={};
    constructor(){audio=this}
    resume(){
      if(failResume){failResume=false;return Promise.reject(Error('output unavailable'))}
      return Promise.resolve();
    }
    close(){this.state='closed';return Promise.resolve()}
    createBuffer(){return {duration:20,copyToChannel(){}}}
    createBufferSource(){return {connect(){},disconnect(){},stop(){},start(_when,offset){starts.push(offset)}}}
  };
  try{
    const voice=narrator((state,progress)=>states.push([state,progress]));
    await voice.play(['book-start']);audio.currentTime=5;voice.pause();
    assert.deepEqual(states.at(-1),['paused',.25]);
    const failed=audio;failResume=true;await voice.play(['book-start']);
    assert.deepEqual(states.at(-1),['error',.25]);
    await voice.play(['book-start']);
    assert.notEqual(audio,failed);assert.equal(failed.state,'closed');
    assert.deepEqual(starts,[0,5]);assert.equal(fetches,1);
    voice.stop();await voice.play(['book-next']);
    assert.deepEqual(starts,[0,5,0]);assert.equal(fetches,2);
    voice.stop();
  }finally{globalThis.window=windowBefore;globalThis.AudioContext=contextBefore}
});

test('retry replaces a timed-out interrupted audio device without losing the story',async t=>{
  const starts=[],states=[];
  let audio,created=0,fetches=0,expire,release;
  t.mock.method(globalThis,'fetch',async()=>{
    fetches++;
    return new Response(new Uint8Array(160000),{headers:{'Content-Type':'application/octet-stream'}});
  });
  const windowBefore=globalThis.window,contextBefore=globalThis.AudioContext;
  globalThis.window={setTimeout:fn=>{expire=fn;return 1},clearTimeout(){},setInterval:()=>1,clearInterval(){}};
  globalThis.AudioContext=class {
    currentTime=0;
    state='running';
    destination={};
    constructor(){audio=this;created++}
    resume(){
      if(this.state==='interrupted')return new Promise(resolve=>{release=resolve});
      return Promise.resolve();
    }
    close(){this.state='closed';return Promise.resolve()}
    createBuffer(){return {duration:20,copyToChannel(){}}}
    createBufferSource(){return {connect(){},disconnect(){},stop(){},start(_when,offset){starts.push(offset)}}}
  };
  try{
    const voice=narrator((state,progress)=>states.push([state,progress]));
    await voice.play(['book-start']);const old=audio;
    old.currentTime=5;voice.pause();old.state='interrupted';
    const pending=voice.play(['book-start']);
    assert.deepEqual(states.at(-1),['loading',.25]);expire();
    assert.deepEqual(states.at(-1),['error',.25]);assert.equal(old.state,'closed');
    await voice.play(['book-start']);
    assert.equal(created,2);assert.equal(fetches,1);assert.deepEqual(starts,[0,5]);
    release();await pending;
    assert.deepEqual(starts,[0,5],"retired output cannot start another source");
    assert.deepEqual(states.at(-1),['playing',.25]);voice.stop();
  }finally{globalThis.window=windowBefore;globalThis.AudioContext=contextBefore}
});

test('backgrounding an unresolved resume retires the device without moving the bookmark',async t=>{
  const starts=[],states=[];
  let audio,stuck,complete,fetches=0;
  t.mock.method(globalThis,'fetch',async()=>{
    fetches++;
    return new Response(new Uint8Array(160000),{headers:{'Content-Type':'application/octet-stream'}});
  });
  const windowBefore=globalThis.window,contextBefore=globalThis.AudioContext;
  globalThis.window={setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){}};
  globalThis.AudioContext=class {
    currentTime=0;
    state='running';
    destination={};
    constructor(){audio=this}
    resume(){
      return this===stuck?new Promise(resolve=>{complete=resolve}):Promise.resolve();
    }
    close(){this.state='closed';return Promise.resolve()}
    createBuffer(){return {duration:20,copyToChannel(){}}}
    createBufferSource(){return {connect(){},disconnect(){},stop(){},start(_when,offset){starts.push(offset)}}}
  };
  try{
    const voice=narrator((state,progress)=>states.push([state,progress]));
    await voice.play(['book-start']);audio.currentTime=5;voice.pause();
    stuck=audio;const pending=voice.play(['book-start']);
    assert.deepEqual(states.at(-1),['loading',.25]);voice.pause();
    assert.deepEqual(states.at(-1),['paused',.25]);
    assert.equal(stuck.state,'closed');
    await voice.play(['book-start']);
    assert.deepEqual(starts,[0,5]);assert.equal(fetches,1);
    complete();await pending;
    assert.deepEqual(starts,[0,5]);
    assert.deepEqual(states.at(-1),['playing',.25]);voice.stop();
  }finally{globalThis.window=windowBefore;globalThis.AudioContext=contextBefore}
});

test('a reset audio clock preserves the last observed story position on a fresh output',async t=>{
  const starts=[],states=[];
  let audio,tick,fetches=0;
  t.mock.method(globalThis,'fetch',async()=>{
    fetches++;
    return new Response(new Uint8Array(160000),{headers:{'Content-Type':'application/octet-stream'}});
  });
  const windowBefore=globalThis.window,contextBefore=globalThis.AudioContext;
  globalThis.window={setTimeout,clearTimeout,setInterval:fn=>{tick=fn;return 1},clearInterval(){}};
  globalThis.AudioContext=class {
    currentTime=0;
    state='running';
    destination={};
    constructor(){audio=this}
    resume(){return Promise.resolve()}
    close(){this.state='closed';return Promise.resolve()}
    createBuffer(){return {duration:20,copyToChannel(){}}}
    createBufferSource(){return {connect(){},disconnect(){},stop(){},start(_when,offset){starts.push(offset)}}}
  };
  try{
    const voice=narrator((state,progress)=>states.push([state,progress]));
    await voice.play(['book-start']);const old=audio;
    old.currentTime=5;tick();assert.deepEqual(states.at(-1),['playing',.25]);
    old.currentTime=0;tick();assert.deepEqual(states.at(-1),['error',.25]);
    assert.equal(old.state,'closed');
    await voice.play(['book-start']);
    assert.notEqual(audio,old);assert.equal(fetches,1);assert.deepEqual(starts,[0,5]);
    assert.deepEqual(states.at(-1),['playing',.25]);
    voice.stop();await voice.play(['book-next']);assert.deepEqual(starts,[0,5,0]);voice.stop();
  }finally{globalThis.window=windowBefore;globalThis.AudioContext=contextBefore}
});
