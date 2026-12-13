import test from 'node:test';
import assert from 'node:assert/strict';
import {cutout,steadyFrame,framing} from '../dist/paper.js';
import {legSplit,skin} from '../dist/motion.js';
import {encoder} from '../dist/gif.js';

function image(w=180,h=240){
  const data=new Uint8ClampedArray(w*h*4).fill(255);
  const fill=(x1,y1,x2,y2,rgb)=>{
    for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++)data.set(rgb,4*(x+y*w));
  };
  return {width:w,height:h,data,fill};
}
const dark=[40,20,40],pink=[251,84,108];
test('blank page, dark frame and camera motion never satisfy the hold condition',()=>{
  const im=image(64,64),blank=im.data.slice();
  assert.equal(steadyFrame(im.data,blank),'aim');
  im.fill(21,19,45,46,pink);
  assert.equal(steadyFrame(im.data,blank),'moving');
  assert.equal(steadyFrame(im.data,im.data),'steady');
  im.fill(0,0,64,64,dark);
  assert.equal(steadyFrame(im.data,im.data),'dark');
});
test('camera capture matches object-fit cover for landscape and portrait video',()=>{
  assert.deepEqual(framing(1920,1080,360,540,20,40,320,460),[640,80,640,920]);
  assert.deepEqual(framing(1080,1920,540,360,20,40,500,280),[40,680,1000,560]);
});
test('empty image and smooth paper shading have no movable ink',()=>{
  const im=image();
  assert.equal(cutout(im),null);
  for(let y=0;y<240;y++)im.fill(0,y,180,y+1,Array(3).fill(190+y/4));
  assert.equal(cutout(im),null);
});
test('closed outlines keep their white interiors, and nearby eyes remain on the sprite',()=>{
  const im=image();im.fill(40,40,135,187,dark);im.fill(44,44,131,183,[255,255,255]);im.fill(64,76,80,91,pink);
  const {x,y,width,pixels,background}=cutout(im);
  const get=(u,v)=>[...pixels.slice(((v-y)*width+u-x)*4,((v-y)*width+u-x)*4+4)];
  assert.deepEqual(get(70,80),[...pink,255]);
  assert.deepEqual(get(100,109),[255,255,255,255]);
  assert.ok(background.every(x=>x===255));
  assert.equal(im.data[(80*180+70)*4],251);
});
test('detached decoration near the bounding box stays on the page',()=>{
  const im=image();
  im.fill(71,40,130,194,dark);im.fill(25,112,83,117,dark);
  im.fill(20,25,33,39,pink);
  im.fill(0,228,180,240,[105,63,38]);
  const s=cutout(im);
  assert.ok(s.y>=38&&s.height<=160);
  assert.deepEqual([...s.background.slice((29*180+25)*4,(29*180+25)*4+3)],pink);
  assert.equal(s.background[4*(230*180+80)],105);
});
test('manual region can animate the smaller of two separate drawings',()=>{
  const im=image();im.fill(17,21,111,200,dark);im.fill(135,45,157,110,pink);
  const a=cutout(im,[125,29,166,135]);
  assert.ok(a.x>130&&a.width<30);
  assert.equal(a.background[(100*180+50)*4],dark[0]);
});
test('walking rig recognises a silhouette with two separated feet',()=>{
  const im=image(100,100);im.fill(28,66,72,100,[0,0,0,0]);
  assert.equal(legSplit(im.data,100,100).amount,1);
  assert.equal(legSplit(image(100,100).data,100,100).amount,0);
  const rig=skin(im.data,100,100);
  const first=rig.frame(0,0,0).slice();
  assert.notDeepEqual(first,rig.frame(0,.5,0));
  assert.notDeepEqual(first,rig.frame(1,.25,0));
});
test('GIF is a looping binary image',async()=>{
  const enc=encoder(64,64),im=image(64,64);
  im.fill(20,20,40,40,pink);enc.add(im.data);im.fill(6,7,28,21,dark);enc.add(im.data);
  const data=Buffer.from(await enc.finish().arrayBuffer());
  assert.equal(data.subarray(0,6).toString(),'GIF89a');
  assert.equal(data.at(-1),59);
  assert.ok(data.includes('NETSCAPE2.0'));
});
test('a circle close to the head stays on paper while detached feet follow the figure',()=>{
  const im=image(560,640);
  im.fill(201,195,359,397,dark);
  im.fill(248,410,269,437,dark);
  im.fill(295,410,316,437,dark);
  im.fill(168,155,190,175,pink);
  const a=cutout(im);
  assert.ok(a.y>=192&&a.y+a.height>437);
  assert.deepEqual([...a.background.slice((165*560+175)*4,(165*560+175)*4+3)],pink);
});
test('a sheet in warm light is treated as paper',()=>{
  const im=image();im.fill(0,0,180,240,[249,229,193]);im.fill(40,70,133,166,pink);
  const s=cutout(im);
  assert.ok(s.x>35&&s.width<103&&s.height<105);
});
