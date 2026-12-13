type Aim=number|{target:number;at:number};
interface Press {id:number|null;pointer:number;x:number;y:number;u:number;v:number;target?:Aim|null;moved?:boolean}
type Tap=(press:Press)=>void;
interface Controls {
  hit:(u:number,v:number)=>number|null; single:Tap; double:Tap;
  swipe?:(dir:1|-1)=>void; aim?:(u:number,v:number)=>Aim|null;
  drag?:(id:number,u:number,v:number)=>void; feed?:(target:Aim,u:number,v:number)=>boolean;
}
export interface HitLayer {
  id:number;w:number;h:number;cx:number;cy:number;alpha:Uint32Array;
  local(x:number,y:number):number[];
}
// Take the hit on the first press. A walking character may have already
// left that spot when the second finger tap arrives.
export function tapSequence(single:Tap,double:Tap,delay=330){
  let pending:Press|null=null,timer:number|undefined;
  function cancel(){
    clearTimeout(timer);
    pending=null;
  }
  function flush(){
    const first=pending;
    cancel();
    if(first)single(first);
  }
  function tap(event:Press){
    if(pending){
      const same=event.id!==null&&event.id===pending.id;
      const close=Math.hypot(event.x-pending.x,event.y-pending.y)<40;
      if(same||close){
        const first=pending;
        cancel();
        double(first);
        return;
      }
      flush();
    }
    pending=event;
    timer=setTimeout(flush,delay);
  }
  return {tap,cancel,flush};
}

export function visibility(drawing:{hidden:Set<number>;items:unknown[]},id:number|null){
  const hidden=drawing.hidden;
  if(id===null)hidden.clear();
  else if(Number.isInteger(id)&&id>=0&&id<drawing.items.length)hidden.add(id);
  return drawing.items.length-hidden.size;
}

export function gestures(canvas:HTMLCanvasElement,{hit,single,double,swipe,aim,drag,feed}:Controls){
  const actions=tapSequence(single,double);
  let press:Press|null=null;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    const r=canvas.getBoundingClientRect();
    const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
    const id=hit(u,v);
    press={x:e.clientX,y:e.clientY,u,v,id,target:aim?.(u,v),pointer:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  };
  function move(e:PointerEvent){
    if(!drag||!press||e.pointerId!==press.pointer)return;
    if(press.id===null&&press.target==null)return;
    if(!press.moved&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<9)return;
    const r=canvas.getBoundingClientRect();
    const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
    const fed=press.target!=null&&feed?.(press.target,u,v);
    if(!fed&&press.id===null)return;
    actions.cancel();press.moved=true;
    if(!fed&&press.id!==null)drag(press.id,u,v);
  }
  canvas.onpointermove=move;
  canvas.onpointercancel=()=>{press=null};
  canvas.onpointerup=e=>{
    if(!press||e.pointerId!==press.pointer)return;
    move(e);
    const first=press;press=null;
    if(first.moved)return;
    const dx=e.clientX-first.x,dy=e.clientY-first.y;
    if(swipe&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)){
      actions.cancel();swipe(dx<0?1:-1);
    }else if(Math.hypot(dx,dy)<36)actions.tap(first);
  };
  return ()=>{press=null;actions.cancel()};
}

// Small objects need forgiving targets on touchscreens. Prefer the actual
// visible ink over transparent margins or a neighbouring object's halo.
export function pick(layers:HitLayer[],x:number,y:number,slop:number){
  let near=null,distance=slop;
  for(let i=layers.length-1;i>=0;i--){
    const layer=layers[i];
    const [u,v]=layer.local(x,y);
    if(u>=0&&v>=0&&u<layer.w&&v<layer.h&&(layer.alpha[Math.floor(v)*layer.w+Math.floor(u)]>>>24)>45)return layer.id;
    const d=Math.hypot(x-layer.cx,y-layer.cy);
    if(d<distance){near=layer.id;distance=d}
  }
  return near;
}
