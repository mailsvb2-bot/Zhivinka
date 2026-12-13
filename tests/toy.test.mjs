import test from 'node:test';
import assert from 'node:assert/strict';
import {outlineMask,toyDrawing,toyMask,steadyToy} from '../dist/toy.js';
import {skin} from '../dist/motion.js';

function image(width,height,pixel){
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...pixel(x/width,y/height),255],4*(x+y*width));
  return {data,width,height};
}
function plush(x,y){
  const bg=[52+y*28,96+y*18,140+y*23];
  const oval=(u,v,a,b)=>((x-u)/a)**2+((y-v)/b)**2<1;
  if(oval(.1,.8,.046,.09))return [210,21,32];
  if(oval(.44,.38,.04,.03))return bg;
  if(oval(.5,.4,.21,.17)||oval(.5,.65,.195,.18)||
    oval(.4,.225,.045,.155)||oval(.6,.225,.045,.155))return [242-y*48,195-y*50,160-y*65];
  return bg;
}
test('a shaded toy on a dark gradient keeps ears, eyes and original colour',()=>{
  const photo=image(512,690,plush);
  const old=photo.data.slice();
  const mask=toyMask(photo);
  assert.ok(mask);
  const alpha=(x,y)=>mask[Math.floor(y*690)*512+Math.floor(x*512)];
  assert.equal(alpha(.4,.15),255);assert.equal(alpha(.6,.15),255);
  assert.equal(alpha(.5,.15),0);assert.equal(alpha(.44,.38),255);
  assert.equal(alpha(.1,.8),0);assert.equal(alpha(.8,.3),0);
  assert.ok(mask.some(a=>a>0&&a<255));
  const result=toyDrawing(photo,mask);
  assert.equal(result.toy,true);assert.equal(result.items.length,1);
  const s=result.items[0];
  const i=4*(256+345*512),j=4*(256-s.x+(345-s.y)*s.width);
  assert.equal(s.toy,true);
  assert.deepEqual(s.pixels.slice(j,j+4),old.slice(i,i+4));
  assert.deepEqual(photo.data,old);
  assert.ok(result.background[i]<99);
  assert.equal(result.background[i+3],255);
  assert.equal(result.hidden.size,0);
});
test('a white plush does not require dark outline or white paper',()=>{
  const photo=image(185,230,(x,y)=>Math.hypot(x-.5,y-.5)<.31?[252,252,252]:[52,52,52]);
  const {items:[s]}=toyDrawing(photo);
  assert.ok(s.width>105&&s.width<123);
  assert.ok(s.height>130&&s.height<155);
});
test('a blank frame is not a toy and a dark or moving frame is not auto-captured',()=>{
  const blank=image(64,64,()=>[85,108,116]),toy=image(64,64,plush),dark=image(64,64,()=>[10,12,16]);
  assert.equal(steadyToy(dark.data,dark.data),'dark');
  assert.equal(steadyToy(blank.data,blank.data),'aim');
  assert.equal(steadyToy(toy.data,null),'moving');
  assert.equal(steadyToy(toy.data,blank.data),'moving');
  assert.equal(steadyToy(toy.data,toy.data),'steady');
  assert.equal(toyDrawing(blank),null);
});
test('freehand outline closes automatically and handles a same-colour background',()=>{
  const photo=image(100,100,()=>[195,155,121]);
  const m=outlineMask(100,100,[[15,10],[85,10],[85,80],[55,60],[15,80]]);
  assert.ok(m);assert.equal(m[3050],255);assert.equal(m[7655],0);
  const {items:[s]}=toyDrawing(photo,m);
  assert.equal(s.x,15);assert.equal(s.y,10);
  assert.equal(s.width,70);
  assert.equal(s.pixels[3],255);
  assert.equal(outlineMask(100,100,[[1,1],[3,8]]),null);
  assert.equal(outlineMask(100,100,[[1,1],[1,3],[3,8]]),null);
  assert.equal(outlineMask(100,100,[[0,0],[100,0],[100,100],[0,100]]),null);
});
test('plush limbs and ears move on a catch while retaining a solid centre',()=>{
  const {items:[s]}=toyDrawing(image(190,205,plush));
  const rig=skin(s.pixels,s.width,s.height,true);
  const idle=rig.frame(3,0,0,0).slice(),catching=rig.frame(3,.25,.95,1);
  let changes=0,solid=0;
  for(let i=0;i<idle.length;i++){
    if(catching[i]!==idle[i])changes++;
    if((catching[i]>>>24)>220)solid++;
  }
  assert.ok(changes>350);assert.ok(solid>s.width*s.height*.32);
});
const pale=(x,y,delta)=>{
  const oval=(u,v,a,b)=>((x-u)/a)**2+((y-v)/b)**2<1;
  const toy=oval(.5,.4,.21,.17)||oval(.5,.65,.195,.18)||
    oval(.4,.225,.045,.155)||oval(.6,.225,.045,.155);
  const c=222-(toy?delta:0);
  return [c,c,c];
};
test('manual shutter followed by Automatic picks a weak contour missed on opening',()=>{
  const shot=image(510,640,(x,y)=>pale(x,y,9));
  const mask=toyMask(shot,null,true);
  assert.ok(mask);
  const sample=(x,y)=>mask[Math.floor(y*640)*510+Math.floor(x*510)];
  assert.ok(sample(.4,.2)>200);assert.ok(sample(.5,.4)>200);
  assert.ok(sample(.5,.65)>200);assert.equal(sample(.9,.6),0);
  assert.ok(toyDrawing(shot,mask).items[0].height>440);
});
test('auto shutter and large photo find a light toy on a similar background',()=>{
  const small=image(64,64,(x,y)=>pale(x,y,18));
  assert.equal(steadyToy(small.data,small.data),'steady');
  const big=image(490,570,(x,y)=>pale(x,y,18));
  assert.ok(toyDrawing(big));
});
test('tapping a second toy selects it without the larger central one',()=>{
  const frame=image(320,400,plush);
  const result=toyDrawing(frame,toyMask(frame,[.1,.8],true));
  assert.ok(result.items[0].width<50);
  assert.ok(result.items[0].x<32);
  assert.equal(toyMask(frame,[.95,.44],true),null);
});
test('extended search refuses empty and gently shaded frames',()=>{
  for(const frame of [image(280,320,()=>[100,100,100]),image(310,255,(x,y)=>[120+x*23,142+y*24,130+x*30])]){
    assert.equal(toyMask(frame,null,true),null);
  }
});
