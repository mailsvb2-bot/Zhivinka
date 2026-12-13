import {clamp} from './paper.js';
import {identity} from './tracking.js';

// A tracked pose aligns the paper patch. When the sheet moves out of view,
// the actors can keep walking in screen space without projecting that patch.
export function follow(){
  let current=identity(),free=false;
  return (lock,cast)=>{
    let next=lock.tracked?lock.pose:identity();
    if(lock.tracked&&cast.some(actor=>{
      const s=actor.pose(next).screen;
      return s.x<s.w*.38||s.y<s.h*.38||s.x>actor.W-s.w*.38||s.y>actor.H-s.h*.38;
    }))next=identity();
    if(!lock.tracked||free){
      current=current.map((v,i)=>v+(next[i]-v)*.35);
      free=!lock.tracked||next.some((v,i)=>Math.abs(v-current[i])>.001);
    }else current=next;
    return current;
  };
}

// Reserve a separate walking lane for each item. A tap can bring the group
// towards the same destination without stacking every figure on one pixel.
export function formation(W,H,count){
  const cols=Math.min(count,Math.max(2,Math.ceil(Math.sqrt(count*W/H*1.6))));
  const rows=Math.ceil(count/cols);
  const width=Math.min(W*.25,W*.79/cols),height=Math.min(H*.245,H*.65/rows);
  function slot(id){
    const row=Math.floor(id/cols),col=id%cols;
    const length=Math.min(cols,count-row*cols);
    return {col,row,length};
  }
  function path(id){
    const {row,col,length}=slot(id);
    const x=(col+.5)/length,y=.89-row*.74/rows;
    const step=Math.min(.09,.17/length)*(id%2?1:-1);
    return [[(x+step)*W,y*H],[(x-step)*W,(y-Math.min(.28,.29/rows))*H]];
  }
  function target(id,u,v){
    const {col,row,length}=slot(id);
    const dx=width*1.12/W,dy=height*1.09/H;
    const mx=length*dx/2,baseline=clamp(v,rows*dy,.94);
    return [clamp(u,mx,1-mx)+(col-(length-1)/2)*dx,baseline-row*dy];
  }
  return {width,height,path,target};
}
