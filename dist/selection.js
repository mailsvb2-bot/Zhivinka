import {clamp} from './paper.js';
export function selection(canvas,apply){
  const box=canvas.closest('dialog'),c=canvas.getContext('2d');
  let rect,drag,photo;
  function draw(){
    c.putImageData(photo,0,0);
    const [l,t,r,b]=rect,k=canvas.width/canvas.getBoundingClientRect().width;
    c.fillStyle='#24143a97';c.beginPath();c.rect(0,0,canvas.width,canvas.height);c.rect(l,t,r-l,b-t);c.fill('evenodd');
    c.strokeStyle='#7644eb';c.lineWidth=3*k;c.strokeRect(l,t,r-l,b-t);
    for(const x of [l,r])for(const y of [t,b]){
      c.fillStyle='#fff';c.beginPath();c.arc(x,y,9*k,0,Math.PI*2);c.fill();c.stroke();
    }
  }
  function coords(e){
    const bounds=canvas.getBoundingClientRect(),k=canvas.width/bounds.width;
    return [(e.clientX-bounds.left)*k,(e.clientY-bounds.top)*k,k];
  }
  canvas.onpointerdown=e=>{
    if(drag)return;
    const [x,y,k]=coords(e);
    const [l,t,r,b]=rect;
    const ix=x<(l+r)/2?0:2,iy=y<(t+b)/2?1:3;
    const move=x>l&&x<r&&y>t&&y<b&&Math.hypot(rect[ix]-x,rect[iy]-y)>34*k;
    drag={x,y,ix,iy,move,start:rect.slice(),id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const [x,y,k]=coords(e),{start,ix,iy,move}=drag;
    const dx=Math.round(x-drag.x),dy=Math.round(y-drag.y);
    const [l,t,r,b]=start;
    const {width:w,height:h}=canvas;
    const size=Math.round(Math.min(w*.33,h*.33,54*k));
    if(move){
      const vx=clamp(dx,-l,w-r),vy=clamp(dy,-t,h-b);
      rect=[l+vx,t+vy,r+vx,b+vy];
    }else{
      rect[ix]=ix?clamp(r+dx,l+size,w):clamp(l+dx,0,r-size);
      rect[iy]=iy===3?clamp(b+dy,t+size,h):clamp(t+dy,0,b-size);
    }
    draw();
  };
  canvas.onlostpointercapture=()=>drag=null;
  document.getElementById('apply').onclick=()=>{box.close();apply(rect.slice())};
  box.addEventListener('close',()=>{drag=null;if(!box.open){photo=null;canvas.width=1}});
  window.addEventListener('resize',()=>{if(box.open&&photo)draw()});
  return (input,current=null,error=false)=>{
    photo=input;
    const {width:w,height:h}=photo;
    canvas.width=w;canvas.height=h;
    rect=current||[.09*w,.09*h,.91*w,.91*h].map(Math.round);
    document.getElementById('cropHint').textContent=error?
      'Не вижу контур. Обведи рисунок рамкой или попробуй более светлый снимок.':
      'Передвинь углы рамки. Оставь вокруг героя немного бумаги.';
    box.showModal();draw();
  };
}
