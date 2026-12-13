import test from 'node:test';
import assert from 'node:assert/strict';
import {warp,expandMask,pixelBackend} from '../dist/pixels.js';
test('Rust WebAssembly preserves RGBA, negative boundaries and edge transparency',()=>{
  assert.equal(pixelBackend,'wasm');
  for(const [w,h,step] of [[37,12,4],[423,303,9],[64,91,5]]){
    const src=Uint32Array.from({length:w*h},(_,i)=>Math.imul(i+1,2654435761));
    const nx=Math.ceil(w/step)+3,ny=Math.ceil(h/step)+2;
    const run=portable=>{
      const buf=new Uint32Array(nx*ny*step*step),n=(nx+1)*(ny+1);
      const x=Float32Array.from({length:n},(_,i)=>(i%(nx+1)-1)*step+.5+Math.sin(i*.09));
      const y=Float32Array.from({length:n},(_,i)=>(Math.floor(i/(nx+1))-1)*step+Math.cos(i*.17));
      warp(src,w,h,x,y,nx,ny,step,buf,portable);return buf;
    };
    assert.deepEqual(run(false),run(true));
    const mask=Uint8Array.from({length:Math.ceil(w/step)*Math.ceil(h/step)},(_,i)=>i%3===0?1:0);
    assert.deepEqual(expandMask(mask,w,h,step),expandMask(mask,w,h,step,true));
  }
});
