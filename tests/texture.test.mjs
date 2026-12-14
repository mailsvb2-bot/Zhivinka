import test from 'node:test';
import assert from 'node:assert/strict';
import {toyMask,steadyToy} from '../dist/toy.js';
import {textureMask} from '../dist/texture.js';

// Same hue and mean lightness, different grain. These generated masks are
// independent of the frame-local fit and provide exact, known silhouettes.
function scene(width,height,coat,ground,cx=.5,seed=217) {
  const data=new Uint8ClampedArray(width*height*4),truth=new Uint8Array(width*height);
  const texture=(type,x,y,r)=>type==='fur'?r*12:type==='flat'?r*1.25:type==='stripe'?Math.sign(Math.cos(x*1.16))*9+r*.5:type==='woven'?Math.sin(y*.95)*Math.cos(x*1.3)*9+r*1.3:Math.sin(y*.43)*10+r*.66;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=x/width-cx,v=y/height;
    const ring=(du,dv,a,b)=>((u-du)/a)**2+((v-dv)/b)**2<1;
    const fg=ring(0,.4,.21,.17)||ring(0,.65,.195,.18)||ring(-.12,.245,.05,.15)||ring(.12,.245,.05,.15)||ring(-.214,.58,.085,.085)||ring(.214,.58,.085,.085);
    const i=y*width+x;
    truth[i]=Number(fg);
    const rnd=(seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1;
    const c=161+texture(fg?coat:ground,x,y,rnd)+u*7+v*9;
    data.set([c+27,c+10,c,255],4*i);
  }
  return {photo:{width,height,data},truth};
}
function iou(mask,truth){
 if(!mask)return 0;
 let i=0,u=0;
 for(let j=0;j<truth.length;j++){
  const m=mask[j]>127,t=truth[j];
  if(m&&t)i++;if(m||t)u++;
 }
 return +(i/u).toFixed(3);
}

test('a same-colour soft toy separates from striped and woven furniture without a colour boundary',()=>{
  for(const ground of ['stripe','flat','wave','woven'])for(const n of [64,200,300]){
    const {photo,truth}=scene(n,n,'fur',ground);
    const score=iou(toyMask(photo),truth);
    assert.ok(score>(n===64?.75:.86),ground+' at '+n+' scored '+score);
    if(n===64)assert.equal(steadyToy(photo.data,photo.data),'steady');
  }
});
test('texture fitting follows a tap, is deterministic and refuses uniform noise',()=>{
  const {photo,truth}=scene(240,265,'fur','stripe',.35,1291);
  const input=photo.data.slice();
  const result=toyMask(photo,[.35,.49],true);
  assert.ok(iou(result,truth)>.86);
  assert.deepEqual(result,toyMask(photo,[.35,.49],true));
  assert.deepEqual(photo.data,input);
  for(const kind of ['stripe','fur','flat']){
    const {photo}=scene(150,160,kind,kind);
    assert.equal(textureMask(photo.data.filter((_,i)=>i%4!==3),150,160,null),null);
  }
});
