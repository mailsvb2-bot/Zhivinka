import test from 'node:test';
import assert from 'node:assert/strict';
import {toyEditor} from '../dist/outline.js';
import {skin} from '../dist/motion.js';

// Exercise the real event handlers with a deterministic frame queue. The
// canvas is only an output surface; the editor reads actual RGBA pixels.
function setup(t){
  const frames=[],nodes={},canvas=()=>({
    getContext:()=>({drawImage(){},putImageData(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}}),
    getBoundingClientRect:()=>({left:0,top:0,width:160,height:200}),setPointerCapture(){}
  });
  const doc={getElementById:name=>nodes[name]??={},createElement:canvas};
  nodes.traceToy=canvas();
  nodes.toyBox={showModal(){this.open=true},close(){this.open=false;this.onclose()},addEventListener(key,fn){this['on'+key]=fn}};
  for(const [name,value] of Object.entries({document:doc,requestAnimationFrame:cb=>frames.push(cb),
      ImageData:class{constructor(data){this.data=data}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  function pointer(type,x,y){
    nodes.traceToy['onpointer'+type]({pointerId:5,isPrimary:true,clientX:x,clientY:y});
  }
  return {edit:toyEditor(),nodes,frames,pointer};
}
function scene(delta,second=false){
  const width=160,height=200,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let c=220;
    if(Math.hypot((x-80)/32,(y-94)/60)<1)c-=delta;
    if(second&&Math.hypot(x-22,y-155)<16)c=80;
    data.set([c,c,c,255],(y*width+x)*4);
  }
  return {width,height,data};
}

test('Automatic directly resolves the editor with an animatable toy after the first pass missed it',async t=>{
  const {edit,nodes,frames}=setup(t);
  const result=edit(scene(9));
  assert.equal(nodes.useToy.disabled,true);
  nodes.autoToy.onclick();nodes.autoToy.onclick();
  assert.equal(frames.length,1);assert.equal(nodes.autoToy.disabled,true);
  frames.shift()();
  assert.equal(nodes.toyBox.open,false);
  const drawing=await result;
  assert.equal(drawing.toy,true);assert.equal(drawing.items.length,1);
  const s=drawing.items[0];
  const rig=skin(s.pixels,s.width,s.height,true);
  const idle=rig.frame(3,0,0,0).slice();
  assert.notDeepEqual(rig.frame(3,.25,.95,1),idle);
});
test('Automatic reports failure, remains retryable and preserves a manual outline',async t=>{
  const {edit,nodes,frames,pointer}=setup(t);
  const result=edit(scene(0));
  nodes.autoToy.onclick();frames.shift()();
  assert.equal(nodes.toyBox.open,true);assert.match(nodes.toyHint.textContent,/Не вижу/);
  assert.equal(nodes.autoToy.disabled,false);assert.equal(nodes.useToy.disabled,true);
  pointer('down',20,30);pointer('move',130,30);pointer('move',130,160);pointer('up',20,160);
  assert.equal(nodes.useToy.disabled,false);
  nodes.autoToy.onclick();frames.shift()();
  assert.match(nodes.toyHint.textContent,/сохранён/);
  assert.equal(nodes.useToy.disabled,false);nodes.useToy.onclick();
  const hero=(await result).items[0];assert.equal(hero.width,110);assert.equal(hero.height,130);
});
test('a queued Automatic cannot finish the wrong photo after closing and reopening',async t=>{
  const {edit,nodes,frames}=setup(t);
  const first=edit(scene(90));nodes.autoToy.onclick();nodes.toyBox.close();
  assert.equal(await first,null);
  const second=edit(scene(65));frames.shift()();
  assert.ok(nodes.toyBox.open);assert.ok(!nodes.autoToy.disabled);
  nodes.autoToy.onclick();frames.shift()();
  assert.ok((await second).toy);
});
test('tap then Automatic returns the indicated toy rather than the central one',async t=>{
  const {edit,nodes,frames,pointer}=setup(t);
  const result=edit(scene(80,true));
  pointer('down',22,155);pointer('up',23,154);
  nodes.autoToy.onclick();frames.shift()();
  const s=(await result).items[0];
  assert.ok(s.x<12&&s.width<40&&s.y>130);
});
