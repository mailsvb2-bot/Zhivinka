import {project,unproject} from './tracking.js';
import {clamp} from './paper.js';

const {min,max,cos,sin,PI,hypot,round}=Math;
const mix=(x,y,k)=>x+(y-x)*k;
function ease(k){const u=clamp(k,0,1);return u*u*(3-2*u)}

// Prefer a patch of exposed table that differs from paper behind the figure.
export function route(frame,anchor,base,footprint,source){
  const {width:w,height:h,data}=frame;
  const [x,y]=anchor;
  const rx=max(.13,footprint[0]*.63/w),ry=max(.26,footprint[1]*1.3/h);
  const candidates=[];
  for(const u of [rx,.5,1-rx])for(const v of [.91,.75,max(.44,ry),ry]){
    const distance=hypot(u-x/w,(v-y/h)*h/w);
    if(distance<.13)continue;
    // The ink is high-contrast too. It vanishes when the actor stands up.
    const onInk=source && Math.abs(u*w-x)<source.width*.5+.03*w
      && v*h>y-source.height-.03*h && v*h<y+.03*h;
    let contrast=0;
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const index=(round((u+.014*i)*w)+round((v+.012*j)*h)*w)*4;
      const diff=hypot(data[index]-base[0],data[index+1]-base[1],data[index+2]-base[2]);
      contrast+=clamp((diff-44)/90,0,1)/25;
    }
    const score=onInk?-1:contrast*2+distance*.21+v*.63;
    candidates.push({x:u*w,y:v*h,score});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const first=candidates[0];
  const second=candidates.find(p=>Math.abs(p.x-first.x)>.35*w)||candidates.at(-1);
  return [first,second].map(p=>[p.x,p.y]);
}

// A paper cutout has a hinge at its feet. The feet, shadow and touch
// destinations use the same reference plane. Camera pitch is approximate.
export function walker(W,H,rect,waypoints,limits=null){
  const {x,y,width:w,height:h}=rect;
  const origin=[x+w*.5,y+h];
  const scale=min(.86,(limits?.width??W*.265)/w,(limits?.height??H*.292)/h);
  const fw=w*scale,fh=h*scale,focal=max(W,H)*1.13;
  let pursuing,px,py,target,clock,step,progress,leap,auto,wait,index,tilt,pace,age,screen;
  function reset(){
    [px,py]=origin;pursuing=false;clock=0;step=0;progress=0;leap=1;index=0;tilt=0;pace=0;
    wait=.12;target=null;auto=true;age=0;screen=null;
  }
  reset();
  function hop(){leap=0}
  function go(m,u,v,force=false,chase=false){
    pursuing=chase;
    if(!force&&screen&&hypot((u*W-screen.x)/screen.w,(v*H-screen.y)/screen.h)<.53){hop();return 'jump'}
    const [a,b]=unproject(m,clamp(u,fw*.53/W,1-fw*.53/W),clamp(v,fh*1.13/H,.95));
    target=[clamp(a*W,fw*.53,W-fw*.53),clamp(b*H,fh*1.13,H*.95)];
    auto=false;age=0;return 'walk';
  }
  function advance(dt){
    clock+=dt;progress=ease((clock-.08)/1.16);
    leap=min(1,leap+dt/.73);age+=dt;
    let velocity=0,direction=0;
    if(progress===1){
      wait-=dt;
      if(auto&&!target&&wait<=0)target=waypoints[index++%waypoints.length];
      if(target){
        const dx=target[0]-px,dy=target[1]-py,d=hypot(dx,dy);
        const speed=pursuing?max(W,H)*1.32:max(min(W,H)*.24,fh*.91);
        const move=min(d,dt*speed*min(1,.38+d/50));
        if(d>0){
          direction=dx/d;px+=direction*move;py+=dy/d*move;
          velocity=move/max(.01,speed*dt);
          step+=move/max(fh*.60,min(W,H)*.17);
        }
        if(d<=move+.01){target=null;wait=1.15;if(!auto&&!pursuing)leap=0}
      }
    }
    pace=mix(pace,velocity,1-Math.exp(-dt*15));
    tilt=mix(tilt,direction,1-Math.exp(-dt*9));
  }
  function pose(m,style){
    const map=(u,v)=>{
      const [a,b]=project(m,u/W,v/H);
      return [a*W,b*H];
    };
    const f=progress,angle=f*PI*.5;
    const near=clamp(1+.36*(py-origin[1])/H,.72,1.28);
    const bw=mix(w,fw*near,f),bh=mix(h,fh*near,f);
    const wave=sin(step*2*PI),stride=pace*wave;
    const jump=4*leap*(1-leap);
    const hover=style==='fly'?.16+.14*sin(clock*3):style==='swim'?.08+.08*sin(clock*3.7):0;
    const bob=bh*hover*f+bh*(.046*pace*wave*wave+.012*(1-cos(clock*3))+.31*jump)*f;
    const yaw=.34*tilt;
    const roll=f*(.05*stride+.064*tilt+jump*.15);
    const base=map(px,py);
    const sx=sin(angle),cy=cos(angle);
    function point(u,v){
      const X=(u-.5)*bw,Y=(1-v)*bh;
      const a=X*cos(roll)-Y*sin(roll),b=Y*cos(roll)+X*sin(roll);
      const depth=f*(b*sx*.52+a*sin(yaw)+bob*.55);
      const k=focal/max(.46*focal,focal-depth);
      return map(px+a*cos(yaw)*k,py-(b*(cy+.84*sx)+bob)*k);
    }
    const top=point(.5,0),bottom=point(.5,1),left=point(0,.5),right=point(1,.5);
    const height=hypot(top[0]-bottom[0],top[1]-bottom[1]);
    const width=hypot(right[0]-left[0],right[1]-left[1]);
    screen={x:(top[0]+bottom[0])*.5,y:(top[1]+bottom[1])*.5,w:max(width,30),h:max(height,30)};
    const side=map(px+bw*.48,py),depth=map(px,py+bh*.12);
    return {point,base,side,depth,f,step,pace,hop:jump,clock,screen,auto,age,
      destination:!auto&&!pursuing&&target?map(...target):null,position:[px,py]};
  }
  return {W,H,advance,pose,go,reset,hop,
    release(){if(pursuing){pursuing=false;target=null;auto=true;wait=.9}}
  };
}

// Map a screen quadrilateral back to UV space without seams across strokes.
export function inverseQuad([[x0,y0],[x1,y1],[x2,y2],[x3,y3]]){
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3;
  const dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1;
  if(Math.abs(det)<.01)return null;
  const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
  const a=x1-x0+g*x1,b=x3-x0+h*x3,c=x0;
  const d=y1-y0+g*y1,e=y3-y0+h*y3,f=y0;
  return [e-f*h,c*h-b,b*f-c*e,f*g-d,a-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d];
}
