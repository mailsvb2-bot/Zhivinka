import test from 'node:test';
import assert from 'node:assert/strict';
import {splitDrawing} from '../dist/paper.js';
import {tapSequence,pick,visibility} from '../dist/interactions.js';
import {formation,follow} from '../dist/placement.js';
import {identity,patchAlignment} from '../dist/tracking.js';
import {walker} from '../dist/walk.js';
import {snapshot,shareFile} from '../dist/postcard.js';

const violet=[45,15,66],rose=[239,70,133],gold=[251,158,20];
function canvas(width=360,height=420){
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  const mark=(x,y,w,h,ink)=>{
    for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++)data.set(ink,(width*i+j)*4);
  };
  return {data,width,height,mark};
}
function figures(){
  const p=canvas();
  p.mark(112,110,126,180,violet);p.mark(117,115,116,170,[255,255,255]);
  p.mark(130,152,23,22,rose);p.mark(188,152,23,22,gold);
  p.mark(10,26,34,32,rose);p.mark(265,340,65,57,gold);
  return p;
}
test('three distinct drawings across the frame share one clean background, eyes do not detach',()=>{
  const p=figures(),before=p.data.slice();
  const {items,background}=splitDrawing(p);
  assert.equal(items.length,3);
  assert.ok(background.every(x=>x===255));
  assert.deepEqual(p.data,before);
  const main=items[0],j=((160-main.y)*main.width+140-main.x)*4;
  assert.deepEqual([...main.pixels.slice(j,j+3)],rose);
});
test('two decorations close to a large character animate separately',()=>{
  const p=canvas();
  p.mark(100,125,145,185,violet);p.mark(55,125,36,39,rose);p.mark(251,127,37,35,gold);
  assert.equal(splitDrawing(p).items.length,3);
});
test('detach real items, ignore scanner dust and a border-connected wood surface',()=>{
  const p=canvas();
  p.mark(0,0,360,38,[134,80,40]);p.mark(10,135,210,210,violet);
  p.mark(282,105,19,19,gold);
  for(let i=0;i<200;i+=10)p.mark(i+20,80,1,1,violet);
  const drawing=splitDrawing(p);
  assert.equal(drawing.items.length,2);
  assert.equal(drawing.background[0],134);
});
test('manual region keeps the unselected figures on the original sheet',()=>{
  const {items,background}=splitDrawing(figures(),[246,320,350,410]);
  assert.equal(items.length,1);assert.ok(items[0].x>250);
  assert.equal(background[(32*360+24)*4],rose[0]);
});
test('double tap targets moving object at first press and cancels pending single actions',()=>{
  const actions=[];
  const gestures=tapSequence(e=>actions.push('single '+e.id),e=>actions.push('double '+e.id));
  gestures.tap({x:20,y:90,id:0});gestures.tap({x:22,y:96,id:null});
  gestures.tap({x:67,y:15,id:null});gestures.tap({x:69,y:14,id:null});
  gestures.tap({x:15,y:22,id:2});gestures.flush();
  gestures.tap({x:25,y:20,id:1});gestures.cancel();gestures.flush();
  assert.deepEqual(actions,['double 0','double null','single 2']);
});
test('a transparent foreground corner passes the hit to the object beneath',()=>{
  const layer=(id,alpha)=>({id,w:1,h:1,alpha:[alpha],cx:.5,cy:.5,local:(x,y)=>[x,y]});
  assert.equal(pick([layer(0,0xff000000),layer(1,0)],.2,.3,.2),0);
  assert.equal(pick([layer(0,0xff000000),layer(1,0xff000000)],.2,.3,.2),1);
  assert.equal(pick([layer(1,0xff000000)],5,5,.3),null);
});
test('hide several, hide all and restore from empty space without resegmenting',()=>{
  const d=splitDrawing(figures());
  assert.equal(visibility(d,0),2);
  assert.equal(visibility(d,2),1);
  assert.equal(visibility(d,1),0);
  assert.equal(visibility(d,null),3);
  assert.equal(d.hidden.size,0);
});
test('moving the camera off paper keeps the actors in view and moving, then reacquires',()=>{
  const place=follow(),layout=formation(400,680,3);
  const cast=[0,1,2].map(i=>walker(400,680,{x:135,y:230,width:80,height:130},layout.path(i),layout));
  const transform=[1,0,.03,0,1,.02,0,0];
  const camera={tracked:true,pose:transform};
  assert.deepEqual(place(camera,cast),transform);
  const frames=[];
  for(let n=0;n<120;n++){
    cast.forEach(a=>a.advance(.04));
    const m=place({tracked:false},cast);
    frames.push(cast.map(a=>a.pose(m).screen));
  }
  for(const frame of frames)for(const {x,y} of frame)assert.ok(x>0&&x<400&&y>0&&y<680);
  for(let i=0;i<3;i++)assert.notDeepEqual(frames[30][i],frames[110][i]);
  for(let i=0;i<25;i++)place(camera,cast);
  assert.deepEqual(place(camera,cast),transform);
  assert.deepEqual(place({tracked:true,pose:[1,0,.54,0,1,.64,0,0]},cast),identity());
});
test('a grouped tap gives every visible object a different in-frame destination',()=>{
  for(const [w,h] of [[420,810],[810,420]]){
    for(let count=2;count<25;count++){
      const group=formation(w,h,count);
      const points=Array.from({length:count},(_,i)=>group.target(i,.99,.02));
      assert.ok(points.flat().every(v=>v>0&&v<1));
      assert.equal(new Set(points.map(p=>p.join(','))).size,count);
    }
  }
});
test('postcard captures a JPEG and preserves bytes for download and native sharing',async()=>{
  const image=snapshot({toDataURL(type,quality){
    assert.equal(type,'image/jpeg');assert.ok(quality>.9);
    return 'data:image/jpeg;base64,/9j/2Q==';
  }});
  const file=shareFile(image);
  assert.equal(file.name,'zhivinka.jpg');assert.equal(file.type,'image/jpeg');
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())],[255,216,255,217]);
  assert.throws(()=>snapshot({toDataURL:()=> 'data:,'}));
});

test('a separate shape can move relative to the main drawing without leaving its edge behind',()=>{
  const w=184,h=288;
  function sheet(dx){
    const p=new Uint8Array(w*h).fill(248);
    for(let y=48;y<72;y++)p.fill(100,y*w+124+dx,y*w+148+dx);
    for(let y=142;y<201;y++)p.fill(35,y*w+50,y*w+103);
    return p;
  }
  const base=sheet(0);
  const square=patchAlignment(base,w,h,[124/w,48/h,148/w,72/h]);
  const main=patchAlignment(base,w,h,[50/w,142/h,103/w,201/h]);
  const shifted=sheet(-6);
  assert.deepEqual(square(identity(),shifted),[-6/w,0]);
  assert.deepEqual(main(identity(),shifted),[0,0]);
  assert.deepEqual(square(identity(),base),[0,0]);
  assert.deepEqual(square(identity(),new Uint8Array(w*h).fill(220)),[0,0]);
});
