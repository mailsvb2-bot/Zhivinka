import test from 'node:test';
import assert from 'node:assert/strict';
import {identity,project,unproject,createTracker,plausible} from '../dist/tracking.js';
import {walker,inverseQuad,route} from '../dist/walk.js';
const w=192,h=288;
function frame(m=identity(),light=0,occlusion=false){
  const data=new Uint8ClampedArray(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const [u,v]=unproject(m,(x+.5)/w,(y+.5)/h);
    const a=u*w-96,b=v*h-136;
    let c=Math.abs(a)<71&&Math.abs(b)<87?231:120+15*Math.sin(.63*b);
    const r=Math.hypot(a*.91,b*.68);
    if(r<37)c=r>33?39:170;
    if(Math.hypot(Math.abs(a)-15,b+20)<9)c=30;
    if(Math.hypot(a,b-2)<19&&b>12)c=27;
    if(Math.abs(Math.abs(a)-19)<3&&b>46&&b<67)c=38;
    if(Math.abs(b+.25*Math.abs(a)-8)<2&&Math.abs(a)>36&&Math.abs(a)<60)c=32;
    if(occlusion&&a<-25&&b>0)c=98;
    data[y*w+x]=c+light+Math.sin(x*y+1)*1.3;
  }
  return data;
}
function error(actual,target){
  let e=0;
  for(const [x,y] of [[.5,.5],[.2,.25],[.8,.22],[.8,.77],[.18,.75]]){
    const [a,b]=project(actual,x,y),[c,d]=project(target,x,y);
    e=Math.max(e,Math.hypot((a-c)*w,(b-d)*h));
  }
  return e;
}
const roi=[.17,.23,.83,.76];
const tracking=()=>createTracker(frame(),w,h,roi);
test('taps invert projective foreshortening, not just translation',()=>{
  const pose=[.96,-.24,.099,.085,.93,-.024,.12,-.17];
  assert.ok(plausible(pose));
  const xy=unproject(pose,...project(pose,.84,.68));
  assert.ok(Math.hypot(xy[0]-.84,xy[1]-.68)<1e-8);
  assert.ok(!plausible([1,0,0,0,-1,0,0,0]));
});
test('track a moving drawing under zoom, rotation and perspective',()=>{
  const tr=tracking();assert.ok(tr.ready);
  for(let i=0;i<24;i++){
    const s=i/23,pose=[1+.17*s,-.22*s,.132*s,.099*s,1+.12*s,-.079*s,.09*s,.11*s];
    const out=tr.update(frame(pose,-8*s,i>=13&&i<17));
    const err=error(out.pose,pose);
    assert.ok(out.tracked&&err<4,'frame '+i+', error '+err+' confidence '+out.quality);
  }
});
test('loss of all details pauses the pose and the same paper can be found again',()=>{
  const tr=tracking();
  for(let i=0;i<4;i++)assert.equal(tr.update(new Uint8Array(w*h).fill(182)).tracked,false);
  const target=[1,0,.14,0,1,.088,0,0];
  const out=tr.update(frame(target));
  assert.ok(out.tracked&&error(out.pose,target)<3,JSON.stringify(out));
});
test('smooth paper alone is never a reference',()=>{
  assert.equal(createTracker(new Uint8Array(w*h).fill(243),w,h,roi).ready,false);
});
test('texture corner coordinates survive inverse perspective mapping',()=>{
  const quad=[[33,11],[150,20],[162,138],[25,120]];
  const [a,b,c,d,e,f,g,j,k]=inverseQuad(quad);
  quad.forEach(([x,y],i)=>{
    const u=(a*x+b*y+c)/(g*x+j*y+k),v=(d*x+e*y+f)/(g*x+j*y+k);
    assert.ok(Math.abs(u-Number(i===1||i===2))<.001);
    assert.ok(Math.abs(v-Number(i>=2))<.001);
  });
});
test('hero unfolds at the ink, walks to a world target and stays there when camera moves',()=>{
  const player=walker(600,800,{x:200,y:200,width:200,height:300},[[120,660],[480,690]]);
  const start=player.pose(identity());
  assert.deepEqual(start.point(0,0).map(Math.round),[200,200]);
  assert.deepEqual(start.point(1,1).map(Math.round),[400,500]);
  for(let i=0;i<64;i++)player.advance(.032);
  assert.ok(player.pose(identity()).base[0]<295);
  const m=[1,.05,.04,0,1,-.03,.12,.02];
  const dest=project(m,.8,.71);
  assert.equal(player.go(m,...dest),'walk');
  for(let i=0;i<120;i++)player.advance(.032);
  const standing=player.pose(identity());
  assert.deepEqual(standing.base.map(Math.round),[480,568]);
  assert.equal(player.go(identity(),standing.screen.x/600,standing.screen.y/800),'jump');
  player.advance(.32);assert.ok(player.pose(identity()).hop>.94);
  player.reset();assert.deepEqual(player.pose(identity()).base.map(Math.round),[300,500]);
});
test('automatic walk prefers the exposed desk near the bottom of the view',()=>{
  const pixels=new Uint8ClampedArray(w*h*4).fill(240);
  pixels.fill(96,4*w*230);
  const pts=route({width:w,height:h,data:pixels},[w/2,h/2],[240,240,240],[40,60]);
  assert.ok(pts[0][1]>230&&pts[1][1]>230);
});

test('route ignores the drawing itself when looking for exposed desk',()=>{
  const data=new Uint8ClampedArray(w*h*4).fill(240);
  for(let y=90;y<185;y++)for(let x=45;x<147;x++)data.fill(34,(w*y+x)*4,(w*y+x+1)*4);
  data.fill(168,w*241*4);
  const pts=route({width:w,height:h,data},[96,185],[240,240,240],[40,60],{width:102,height:95});
  assert.ok(pts.every(p=>p[1]>241));
});
