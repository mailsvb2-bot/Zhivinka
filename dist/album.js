import {surface} from './motion.js';

// Store only cutouts the user expressly saves. No camera frame or audio.
export function shelf(action,key,value,storage=window.indexedDB){
  return new Promise((resolve,reject)=>{
    const req=storage.open('zhivinka-heroes',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('heroes',{autoIncrement:true});
    req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('blocked'));
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('heroes',action==='list'?'readonly':'readwrite');
      const table=tx.objectStore('heroes'),rows=[];
      tx.oncomplete=()=>{db.close();resolve(rows)};
      tx.onabort=()=>{db.close();reject(tx.error)};
      if(action==='list')table.openCursor(null,'prev').onsuccess=e=>{
        const cursor=e.target.result;if(!cursor)return;
        rows.push({key:cursor.key,...cursor.value});cursor.continue();
      };
      else if(action==='save')table.add(value);
      else if(action==='delete')table.delete(key);
    };
  });
}
export function sprite(item){
  const c=surface(item.width,item.height);
  c.getContext('2d').putImageData(new ImageData(item.pixels,item.width,item.height),0,0);
  return c;
}
export function resizeHero(item,limit=400){
  const k=Math.min(1,limit/Math.max(item.width,item.height));
  const width=Math.max(1,Math.round(item.width*k)),height=Math.max(1,Math.round(item.height*k));
  const c=surface(width,height).getContext('2d');
  c.drawImage(sprite(item),0,0,width,height);
  return {width,height,pixels:c.getImageData(0,0,width,height).data,toy:!!item.toy,
    role:item.role,style:item.style||'walk',name:item.name||'',hat:item.hat||'',tint:item.tint||''};
}
export function joinScene(drawing,item){
  const {width:w,height:h}=drawing.photo;
  const hero=resizeHero(item,Math.min(w,h)*.42);
  const slot=drawing.items.length%6;
  hero.x=Math.floor((w-hero.width)*[.5,.08,.92,.25,.75,.5][slot]);
  hero.y=Math.floor((h-hero.height)*[.5,.25,.75,.85,.18,.1][slot]);hero.guest=true;
  drawing.items.push(hero);return drawing.items.length-1;
}
export function newScene(item){
  const c=surface(700,900).getContext('2d');
  c.fillStyle='#fffbef';c.fillRect(0,0,700,900);
  const photo=c.getImageData(0,0,700,900);
  const drawing={photo,background:photo.data.slice(),items:[],hidden:new Set(),studio:true};
  joinScene(drawing,item);return drawing;
}
export function fromStrokes(photo){
  let l=photo.width,r=-1,t=photo.height,b=-1;
  for(let i=0;i<photo.data.length;i+=4)if(photo.data[i+3]){
    const x=i/4%photo.width,y=Math.floor(i/4/photo.width);
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  if(r-l<6||b-t<6)return null;
  const width=r-l+1,height=b-t+1,pixels=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++){
    const i=((t+y)*photo.width+l)*4;
    pixels.set(photo.data.subarray(i,i+width*4),y*width*4);
  }
  return {pixels,width,height};
}
export function sketchbook(){
  const box=document.getElementById('sketch'),board=document.getElementById('pad');
  const ctx=board.getContext('2d',{willReadFrequently:true}),hint=document.getElementById('penHelp');
  let done,pen='#352451',id,last,history=[];
  function clear(){ctx.clearRect(0,0,board.width,board.height)}
  function remember(){
    history.push(ctx.getImageData(0,0,board.width,board.height));if(history.length>10)history.shift();
  }
  function draw(e){
    if(id!==e.pointerId)return;
    const rect=board.getBoundingClientRect();
    const p=[(e.clientX-rect.x)*board.width/rect.width,(e.clientY-rect.y)*board.height/rect.height];
    ctx.lineWidth=pen?12:38;ctx.strokeStyle=pen||'#fff';
    ctx.globalCompositeOperation=pen?'source-over':'destination-out';
    ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(...(last||[p[0]-.1,p[1]]));ctx.lineTo(...p);ctx.stroke();last=p;
  }
  board.onpointerdown=e=>{
    if(!e.isPrimary||id!=null)return;
    id=e.pointerId;board.setPointerCapture(id);remember();last=null;draw(e);
  };
  board.onpointermove=draw;
  board.onpointerup=board.onpointercancel=e=>{if(id===e.pointerId)id=null};
  const colors=document.getElementById('swatches');
  for(const [name,color] of Object.entries({'Чернила':'#352451','Розовый':'#ef4276','Жёлтый':'#ffb300','Зелёный':'#159c75','Синий':'#2686e9','Фиолетовый':'#8145df','Ластик':''})){
    const b=document.createElement('button');b.title=name;b.setAttribute('aria-label',name);
    b.style.background=color||'white';b.textContent=color?'':'⌫';
    b.setAttribute('aria-pressed',String(color===pen));
    b.onclick=()=>{pen=color;for(const btn of colors.children)btn.setAttribute('aria-pressed',String(btn===b))};
    colors.append(b);
  }
  document.getElementById('undoPen').onclick=()=>{if(history.length)ctx.putImageData(history.pop(),0,0)};
  document.getElementById('clearPen').onclick=()=>{remember();clear()};
  document.getElementById('finishPen').onclick=()=>{
    const item=fromStrokes(ctx.getImageData(0,0,board.width,board.height));
    if(!item){hint.textContent='Нарисуй что-нибудь покрупнее';return}
    const fn=done;done=null;box.close();fn(item);
  };
  box.onclose=()=>{if(!box.open){done?.(null);done=null;history=[];id=null;clear()}};
  return (label)=>new Promise(resolve=>{
    done=resolve;hint.textContent=label==='auto'?'Нарисуй один предмет. Попробую угадать!':label?'Добавляем в игру «'+label+'». Нарисуй предмет целиком.':'Нарисуй одного героя. Все штрихи оживут вместе.';box.showModal();
  });
}
