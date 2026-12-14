import test from 'node:test';
import assert from 'node:assert/strict';
import {movie} from '../dist/movie.js';
import {continuation} from '../dist/story.js';
import {model} from '../dist/model.js';

function setup(t,request){
  const screen={width:375,height:521,captureStream(){return stream}};
  const ids={},messages=[],takes=[];
  const track={stop(){this.closed=true}};
  const stream={tracks:[track],getTracks(){return this.tracks},addTrack(x){this.tracks.push(x)}};
  class Recorder{
    static isTypeSupported(){return true}
    constructor(source,{mimeType}){this.source=source;this.mimeType=mimeType;takes.push(this)}
    start(){this.state='recording'}
    stop(){
      this.state='inactive';
      queueMicrotask(()=>{this.ondataavailable?.({data:new Blob(['clip'])});this.onstop?.()});
    }
  }
  const doc={
    getElementById(id){return ids[id]??={hidden:true,showModal(){this.open=true},pause(){},load(){},removeAttribute(k){delete this[k]}}},
    createElement(){return {...screen,getContext(){return {drawImage(){},fillRect(){}}}}}
  };
  for(const [k,value] of Object.entries({document:doc,navigator:{mediaDevices:{getUserMedia:request}},MediaRecorder:Recorder,requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,value});
    t.after(()=>prior?Object.defineProperty(globalThis,k,prior):delete globalThis[k]);
  }
  const capture=movie(screen,s=>messages.push(s));
  t.after(()=>{capture.stop(true);ids.movieBox.onclose()});
  return {capture,ids,messages,takes,track};
}
function microphone(){
  const audio={readyState:'live',stop(){this.readyState='ended'}};
  return {audio,getTracks:()=>[audio],getAudioTracks:()=>[audio]};
}
test('default movie never requests audio and yields downloadable video',async t=>{
  let requested=false;
  const {capture,takes,ids,track}=setup(t,()=>{requested=true});
  await capture.start();assert.equal(requested,false);assert.equal(takes[0].source.tracks.length,1);
  ids.finishMovie.onclick();await Promise.resolve();
  assert.ok(ids.movieBox.open);assert.ok(track.closed);assert.match(ids.downloadMovie.href,/^blob:/);
});
test('voice is mixed with canvas only for this take and released at Stop',async t=>{
  const mic=microphone();
  const {capture,ids,takes,track}=setup(t,async options=>{assert.deepEqual(options,{audio:true,video:false});return mic});
  await capture.start(true);assert.deepEqual(takes[0].source.tracks,[track,mic.audio]);
  assert.match(ids.finishMovie.textContent,/Голос/);
  capture.stop();assert.equal(mic.audio.readyState,'ended');await Promise.resolve();
  assert.ok(ids.movieBox.open);assert.equal(capture.active,false);
});
test('late microphone permission after exit cannot resume filming',async t=>{
  const mic=microphone(),gate=Promise.withResolvers();
  const {capture,takes,ids}=setup(t,()=>gate.promise);
  const started=capture.start(true);
  capture.stop(true);gate.resolve(mic);await started;
  assert.equal(takes.length,0);assert.equal(mic.audio.readyState,'ended');assert.ok(ids.finishMovie.hidden);
});
test('denial never silently falls back to another recording mode',async t=>{
  const {capture,takes,ids,messages}=setup(t,async()=>{throw Error('denied')});
  await capture.start(true);assert.equal(takes.length,0);assert.equal(capture.active,false);
  assert.ok(ids.finishMovie.hidden);assert.match(messages[0],/без звука/);
});
test('leaving a scene discards its pending preview and stops all tracks',async t=>{
  const mic=microphone(),{capture,ids,track}=setup(t,async()=>mic);
  await capture.start(true);capture.stop(true);await Promise.resolve();
  assert.equal(mic.audio.readyState,'ended');assert.ok(track.closed);assert.ok(!ids.movieBox.open);
});
test('each confirmed role leads to its own next scene with the hero’s name',()=>{
  const texts=model.roles.map(role=>continuation(role,'Трик'));
  assert.ok(model.roles.length>=8);
  assert.equal(new Set(texts).size,model.roles.length);
  assert.ok(texts.every(text=>text.includes('Трик')&&!text.includes('undefined')));
});
