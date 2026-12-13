import {halo} from './characters.js';
import {sky,decorate,paintProps,scenery} from './worlds.js';
import {paints} from './quests.js';
import {paintGame} from './goodies.js';
import {formation,follow} from './placement.js';
import {pick} from './interactions.js';
import {createTracker,luminance,project,identity,patchAlignment} from './tracking.js';
import {surface,bindDrawing,burst} from './motion.js';
import {inverseQuad,route,walker} from './walk.js';
const {min,max,ceil,floor,round,sin,PI}=Math;

// Only rasterise projected texture bounds. The live video is the background.
function projector(W,H){
  const layer=surface(W,H),ink=layer.getContext('2d');
  const raw=ink.createImageData(W,H),out=new Uint32Array(raw.data.buffer);
  return (ctx,pixels,w,h,corners,opacity=1)=>{
    if(opacity<=0)return;
    const m=inverseQuad(corners);
    if(!m)return;
    const xs=corners.map(v=>v[0]),ys=corners.map(v=>v[1]);
    const l=max(0,floor(min(...xs))),t=max(0,floor(min(...ys)));
    const r=min(W,ceil(max(...xs))),b=min(H,ceil(max(...ys)));
    if(l>=r||t>=b)return;
    const [a,c,e,d,f,g,i,j,k]=m;
    for(let y=t;y<b;y++){
      let u=a*(l+.5)+c*(y+.5)+e,v=d*(l+.5)+f*(y+.5)+g,z=i*(l+.5)+j*(y+.5)+k;
      for(let x=l,p=y*W+l;x<r;x++,p++,u+=a,v+=d,z+=i){
        const scale=1/z,px=floor(w*u*scale),py=floor(h*v*scale);
        out[p]=px>=0&&px<w&&py>=0&&py<h?pixels[py*w+px]:0;
      }
    }
    ink.putImageData(raw,0,0,l,t,r-l,b-t);
    ctx.save();ctx.globalAlpha*=opacity;
    ctx.drawImage(layer,l,t,r-l,b-t,l,t,r-l,b-t);ctx.restore();
  };
}

// A soft margin absorbs registration error and prevents a dark halo.
function paperPatch({photo,background},subject){
  const {width:w,height:h,x,y,pixels}=subject;
  const pad=7,W=w+pad*2,H=h+pad*2;
  const cover=new Uint8ClampedArray(W*H*4);
  for(let v=0;v<H;v++)for(let u=0;u<W;u++){
    const dx=u-pad,dy=v-pad;
    const q=(v*W+u)*4;
    const pos=(max(0,min(photo.height-1,y+dy))*photo.width+max(0,min(photo.width-1,x+dx)))*4;
    cover[q]=background[pos];cover[q+1]=background[pos+1];cover[q+2]=background[pos+2];
    if(dx>=0&&dy>=0&&dx<w&&dy<h&&pixels[(dy*w+dx)*4+3])cover[q+3]=255;
  }
  for(let j=0;j<pad-1;j++){
    const before=cover.slice();
    for(let i=4*W+3;i<cover.length-4*W;i+=4){
      if(!before[i]&&(before[i-4]||before[i+4]||before[i-4*W]||before[i+4*W]))cover[i]=min(255,60*(pad-j-1));
    }
  }
  return {pixels:new Uint32Array(cover.buffer),w:W,h:H,pad};
}
function shadow(c,{base,side,depth,f,hop}){
  const [x,y]=base;
  c.save();
  c.transform(side[0]-x,side[1]-y,depth[0]-x,depth[1]-y,x,y);
  c.scale(1.08+hop*.24,1.08+hop*.24);
  const gradient=c.createRadialGradient(0,0,0,0,0,1.1);
  gradient.addColorStop(0,'#1c1125');gradient.addColorStop(.55,'#1c112574');gradient.addColorStop(1,'#1c112500');
  c.globalAlpha*=f*(.36-hop*.21);c.fillStyle=gradient;
  c.fillRect(-1.2,-1.2,2.4,2.4);c.restore();
}
function marker(c,{destination,age},unit){
  if(!destination)return;
  c.save();c.translate(...destination);c.scale(1,.46);
  c.lineWidth=unit*.006;c.strokeStyle='#fff';c.fillStyle='#9562ffab';
  c.beginPath();c.arc(0,0,unit*(.042+.011*sin(8*age)),0,2*PI);
  c.fill();c.stroke();c.restore();
}

function referenceTracker(drawing){
  const {photo}=drawing,items=drawing.items.filter(s=>!s.guest),{width:W,height:H}=photo;
  if(!items.length||drawing.studio)return ()=>({tracked:false});
  const tw=max(48,round(W*36/max(W,H))*8),th=max(48,round(H*36/max(W,H))*8);
  const probe=surface(tw,th).getContext('2d',{willReadFrequently:true});
  const reference=surface(W,H);
  reference.getContext('2d').putImageData(photo,0,0);
  function analyse(canvas){
    probe.drawImage(canvas,0,0,tw,th);
    return luminance(probe.getImageData(0,0,tw,th).data);
  }
  const area=[1,1,0,0];
  for(const s of items){
    area[0]=min(area[0],(s.x-4)/W);area[1]=min(area[1],(s.y-4)/H);
    area[2]=max(area[2],(s.x+s.width+4)/W);area[3]=max(area[3],(s.y+s.height+4)/H);
  }
  const gray=analyse(reference);
  const tracker=createTracker(gray,tw,th,area);
  const align=items.length>1?items.map(s=>patchAlignment(gray,tw,th,
    [s.x/W,s.y/H,(s.x+s.width)/W,(s.y+s.height)/H])):[];
  let skip=0;
  return canvas=>{
    if(!tracker.ready||Math.abs(Math.log((W/H)/(canvas.width/canvas.height)))>.14)return {tracked:false};
    // Keep rendering every frame on a wall. Only the search for the
    // missing sheet runs at a lower rate, saving CPU for the animation.
    if(skip>0){skip--;return {tracked:false}}
    const frame=analyse(canvas);
    const lock=tracker.update(frame);
    if(lock.tracked)lock.offsets=align.map(refine=>refine(lock.pose,frame));
    if(lock.misses>3)skip=3;
    return lock;
  };
}

function prepare(drawing,id,W,H,layout){
  const {photo,items,background}=drawing;
  const item=items[id];
  const {x,y,width:sw,height:sh}=item;
  // Fit a gallery picture or a previous orientation inside the new viewport.
  const scale=min(W/photo.width,H/photo.height);
  const rect={x:(W-photo.width*scale)*.5+x*scale,y:(H-photo.height*scale)*.5+y*scale,
    width:sw*scale,height:sh*scale};
  const patch=item.guest||drawing.studio?null:paperPatch(drawing,item);
  const {w,h,rig}=bindDrawing(item,items.length>3?215:355);
  const mid=(floor(y+sh*.5)*photo.width+floor(x+sw*.5))*4;
  const base=background.subarray(mid,mid+3);
  const size=min(1,photo.width*.265/sw,photo.height*.292/sh);
  const path=layout?layout.path(id):route(photo,[x+sw*.5,y+sh],base,[sw*size,sh*size],item)
    .map(([u,v])=>[u*W/photo.width,v*H/photo.height]);
  const actor=walker(W,H,rect,path,layout);
  // The grid rounds up to whole cells, so the two margins may differ.
  const l=-rig.pad/w,t=-rig.pad/h,r=(rig.W-rig.pad)/w,b=(rig.H-rig.pad)/h;
  const x0=x-(patch?.pad||0),y0=y-(patch?.pad||0);
  const corners=patch&&[[x0,y0],[x0+patch.w,y0],[x0+patch.w,y0+patch.h],[x0,y0+patch.h]];
  function sprite(c,draw,a,unit){
    const q=a.point;
    const rgba=rig.frame(3,a.step,a.hop,a.pace,a.clock,item.style);
    if(item.tint){
      const rgb=parseInt(item.tint.slice(1),16);
      const p=new Uint8ClampedArray(rgba.buffer);
      for(let i=0;i<p.length;i+=4)if(p[i+3]){
        for(let j=0;j<3;j++)p[i+j]=p[i+j]*.58+.42*((rgb>>(16-j*8))&255);
      }
    }
    const quad=[q(l,t),q(r,t),q(r,b),q(l,b)];
    const m=inverseQuad(quad);
    if(!m)return;
    if(['space','moon'].includes(drawing.world)||drawing.sleeping)halo(rgba,rig.W,rig.H);
    draw(c,rgba,rig.W,rig.H,quad,min(1,a.clock*12));
    if(a.clock<1.6){
      burst(c,a.screen.x,a.screen.y,a.clock/1.6,max(rect.width,rect.height)*.57);
    }
    if(a.hop>.02)burst(c,...a.base,1-a.hop*.92,unit*.17);
    return {id,cx:a.screen.x,cy:a.screen.y,alpha:rgba,w:rig.W,h:rig.H,local(x,y){
      const k=1/(m[6]*x+m[7]*y+m[8]);
      return [rig.W*(m[0]*x+m[1]*y+m[2])*k,rig.H*(m[3]*x+m[4]*y+m[5])*k];
    }};
  }
  return {actor,patch,corners,sprite,id};
}

export function buildTable(canvas,drawing,game,caught){
  const {width:W,height:H}=canvas;
  const c=canvas.getContext('2d',{alpha:false});
  const {photo,items,hidden}=drawing;
  const track=referenceTracker(drawing),cameraPose=follow();
  const draw=projector(W,H),unit=min(W,H);
  const layout=items.length>1?formation(W,H,items.length):null;
  const cast=items.map((_,id)=>prepare(drawing,id,W,H,layout));
  let time=0,beat=-1,pose=identity(),paused=false,hits=[],attached=false,heroes=[],dragging=null;
  function render(dt){
    const lock=track(canvas);
    attached=lock.tracked;
    const active=cast.filter(p=>!hidden.has(p.id));
    const delta=paused||drawing.sleeping?0:min(.1,dt);
    time+=delta;
    if(game.mode==='dance'&&delta&&beat!==Math.floor(game.time/.8)){
      beat=Math.floor(game.time/.8);active.forEach(p=>p.actor.hop());
    }
    if(!paused&&!drawing.sleeping){
      const chase=game.steer(heroes);
      if(dragging)dragging.ttl-=delta;
      if(dragging?.ttl<=0)dragging=null;
      for(const {actor,id} of active){
        const aim=dragging?.id===id?dragging:chase?.id===id?chase:null;
        if(aim)actor.go(pose,aim.u,aim.v,true,true);
        else actor.release();
        actor.advance(delta);
      }
    }
    pose=cameraPose(lock,active.map(p=>p.actor));
    // Mask all original ink (including a hidden character) only when an
    // alignment really exists. On a wall the live background stays intact.
    if(attached){
      for(const {id,patch,corners} of cast){
        if(!patch)continue;
        const [dx,dy]=lock.offsets[id]||[0,0];
        const q=corners.map(([x,y])=>{
          const [u,v]=project(lock.pose,x/photo.width,y/photo.height);
          return [(u+dx)*W,(v+dy)*H];
        });
        draw(c,patch.pixels,patch.w,patch.h,q);
      }
    }
    sky(c,W,H,time,drawing.sleeping?'moon':drawing.world||'plain',drawing.studio);
    scenery(c,drawing,W,H,time);
    hits=[];
    if(!active.length){heroes=[];game.release();return 'empty'}
    const layers=active.map(p=>({p,a:p.actor.pose(pose,items[p.id].style)})).sort((x,y)=>x.a.base[1]-y.a.base[1]);
    for(const {a} of layers){shadow(c,a);marker(c,a,unit)}
    for(const {p,a} of layers){
      const hit=p.sprite(c,draw,a,unit);
      if(hit)hits.push(hit);
      const s=a.screen;
      const friend=layers.some(v=>v.p!==p&&Math.hypot(v.a.screen.x-s.x,v.a.screen.y-s.y)<.78*(v.a.screen.w+s.w));
      if(a.f===1)decorate(c,a,items[p.id],time,friend);
    }
    paintProps(c,drawing,W,H,layers);
    heroes=layers.map(({p,a})=>({id:p.id,screen:a.screen}));
    const rising=layers.some(v=>v.a.f<1);
    if(!rising&&!drawing.sleeping){
      for(const event of game.advance(delta,heroes)){
        if(event.color!=null)items[event.actor].tint=paints[event.color];
        if(event.kind==='dance')active.forEach(p=>p.actor.hop());
        else cast[event.actor].actor.hop();
        caught(event);
      }
      paintGame(c,game,W,H,drawing.snack);
    }
    return paused?'paused':rising?'rising':layers.some(v=>v.a.destination)?'walking':attached?'ready':'free';
  }
  return {
    render,
    feed:(id,u,v)=>!paused&&game.feed(id,u,v),
    react(action,u=.5,v=.72){
      if(paused)return;
      game.release();dragging=null;
      const active=cast.filter(p=>!hidden.has(p.id));
      active.forEach(({actor},i)=>{
        if(action==='jump')actor.hop();
        else if(action==='scatter')actor.go(pose,i%2?.15:.85,.4+.5*Math.random(),true);
        else if(action==='wind')actor.go(pose,.9,.42+.4*Math.random(),true);
        else actor.go(pose,u+(i-(active.length-1)/2)*.09,v,true);
      });
    },
    restart(){game.release();dragging=null;cast.forEach(p=>p.actor.reset());paused=false},
    get attached(){return attached},
    toggle(){paused=!paused;return paused},
    get paused(){return paused},
    hit(u,v){return pick(hits,u*W,v*H,18*W/max(1,canvas.clientWidth))},
    aim(u,v){
      const target=game.at(u,v);
      return game.mode==='dance'&&target!=null?{target,at:game.time}:target;
    },
    drag(id,u,v){
      if(paused||hidden.has(id))return;
      game.release();
      const h=heroes.find(hero=>hero.id===id);
      if(h)dragging={id,u,v:v+h.screen.h*.46/H,ttl:.8};
    },
    tap({id,u,v,target}){
      if(paused)return;
      dragging=null;
      if(target!=null&&game.aim(target.target??target,heroes,target.at))return 'catch';
      game.release();
      if(id!==null){
        if(!hidden.has(id)){cast[id].actor.hop();return 'jump'}
        return;
      }
      const active=cast.filter(p=>!hidden.has(p.id));
      if(!active.length)return;
      const group=active.length>1?formation(W,H,active.length):null;
      active.forEach(({actor},i)=>{
        const [x,y]=group?group.target(i,u,v):[u,v];
        actor.go(pose,x,y,true);
      });
      return 'walk';
    }
  };
}
