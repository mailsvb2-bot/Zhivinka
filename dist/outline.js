import {toyDrawing,toyMask,outlineMask} from './toy.js';
import {surface} from './motion.js';

// Exactly one editor for a captured frame, a photograph or a correction.
export function toyEditor(){
  const $=id=>document.getElementById(id);
  const modal=$('toyBox'),view=$('traceToy'),c=view.getContext('2d');
  const apply=$('useToy'),auto=$('autoToy'),hint=$('toyHint');
  let photo,points,mask,drag,resolve,preview,focus,request=0;
  function draw(){
    c.drawImage(preview,0,0);
    if(!points.length)return;
    const k=view.width/view.getBoundingClientRect().width;
    c.lineJoin=c.lineCap='round';
    c.beginPath();c.moveTo(...points[0]);points.forEach(p=>c.lineTo(...p));
    c.lineWidth=k*6;c.strokeStyle='#fff';c.stroke();
    c.lineWidth=k*3;c.strokeStyle='#7d3ff6';c.stroke();
  }
  function show(next){
    mask=next;points=[];
    const image=new ImageData(photo.data.slice(),photo.width,photo.height);
    if(mask){
      for(let i=0;i<mask.length;i++){
        const a=.65*(1-mask[i]/255);
        image.data[i*4]=image.data[i*4]*(1-a)+27*a;
        image.data[i*4+1]=image.data[i*4+1]*(1-a)+15*a;
        image.data[i*4+2]=image.data[i*4+2]*(1-a)+53*a;
      }
    }
    preview.getContext('2d').putImageData(image,0,0);
    hint.textContent=mask?'Светлая часть оживёт. Можно коснуться другой игрушки или обвести её.':'Нажми «Автоматически», коснись игрушки или обведи её пальцем.';
    apply.disabled=!mask;
    draw();
  }
  function point(e){
    const r=view.getBoundingClientRect();
    return [(e.clientX-r.left)*view.width/r.width,(e.clientY-r.top)*view.height/r.height];
  }
  view.onpointerdown=e=>{
    if(!e.isPrimary||drag!=null||auto.disabled)return;
    view.setPointerCapture(e.pointerId);drag=e.pointerId;
    preview.getContext('2d').putImageData(photo,0,0);
    points=[point(e)];draw();
  };
  view.onpointermove=e=>{
    if(e.pointerId!==drag)return;
    const p=point(e),q=points.at(-1);
    if(Math.hypot(p[0]-q[0],p[1]-q[1])<2)return;
    points.push(p);draw();
  };
  view.onpointerup=e=>{
    if(e.pointerId!==drag)return;
    drag=null;
    const [x,y]=points[0],tol=8*view.width/view.getBoundingClientRect().width;
    points.push(point(e));
    const tap=points.every(([u,v])=>Math.hypot(x-u,y-v)<=tol);
    const seed=tap?[x/photo.width,y/photo.height]:null;
    const next=tap?toyMask(photo,seed,true):outlineMask(photo.width,photo.height,points);
    if(next)focus=seed;
    show(next||mask);
    if(!next)hint.textContent=tap?'Здесь не видно игрушки. Коснись её середины или обведи по краю.':'Обведи предмет целиком, не отрывая палец.';
  };
  view.onpointercancel=()=>{drag=null;show(mask)};
  function finish(selected){
    if(!resolve||!modal.open||!selected)return false;
    const drawing=toyDrawing(photo,selected);
    if(!drawing)return false;
    const done=resolve;resolve=null;modal.close();done(drawing);
    return true;
  }
  apply.onclick=()=>{
    if(!finish(mask))hint.textContent='Выдели игрушку покрупнее.';
  };
  auto.onclick=()=>{
    if(!resolve||auto.disabled||drag!=null)return;
    const version=++request;
    auto.disabled=apply.disabled=true;auto.textContent='Ищу…';
    hint.textContent='Ищу игрушку по цвету и контуру…';
    requestAnimationFrame(()=>{
      if(version!==request||!modal.open||!resolve)return;
      try{
        if(finish(toyMask(photo,focus,true)))return;
        hint.textContent=mask?'Не удалось выделить автоматически. Твой контур сохранён. Нажми «Оживить!».':
          'Не вижу границ игрушки. Обведи её пальцем или пересними на другом фоне.';
      }catch{hint.textContent='Не удалось обработать кадр. Обведи игрушку пальцем.'}
      finally{auto.disabled=false;auto.textContent='Автоматически';apply.disabled=!mask}
    });
  };
  modal.addEventListener('close',()=>{
    if(modal.open)return;
    request++;resolve?.(null);resolve=null;drag=mask=photo=preview=focus=null;
    view.width=1;
  });
  return input=>new Promise(done=>{
    photo=input;resolve=done;focus=drag=null;request++;
    auto.disabled=false;auto.textContent='Автоматически';
    view.width=input.width;view.height=input.height;preview=surface(input.width,input.height);
    modal.showModal();show(toyMask(photo));
  });
}
