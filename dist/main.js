import {offline} from './install.js';
import {toyEditor} from './outline.js';
import {drawExample} from './examples.js';
import {splitDrawing} from './paper.js';
import {gestures,visibility} from './interactions.js';
import {surface,makePlayer,burst} from './motion.js';
import {setupCamera} from './camera.js';
import {selection} from './selection.js';
import {encoder} from './gif.js';

const $=id=>document.getElementById(id);
const demo=$('example'),scene=$('scene'),home=$('home'),result=$('result');
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
let audio,withSound=true,toastTimer;
let sample=0,mode=0,photo,region,paint,extra,clock=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let last=0,dirty=true,touch,exporting=false,drawing,source;

function sound(notes){
  if(!withSound)return;
  try{
    audio??=new (window.AudioContext||window.webkitAudioContext)();
    audio.resume().catch(()=>{});
    notes.forEach((f,i)=>{
      const start=audio.currentTime+i*.088;
      const osc=audio.createOscillator(),gain=audio.createGain();
      osc.type='sine';osc.frequency.setValueAtTime(f,start);
      osc.frequency.exponentialRampToValueAtTime(f*1.03,start+.16);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(.076,start+.016);
      gain.gain.exponentialRampToValueAtTime(.0001,start+.3);
      osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+.31);
    });
  }catch{ /* Sound is optional. */ }
}
function notify(text){
  clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=text;
  toastTimer=setTimeout(()=>$('toast').hidden=true,4500);
}
function icon(button,name,description){
  button.querySelector('use').setAttribute('href','#'+name);
  button.title=description;button.setAttribute('aria-label',description);
}
$('audio').onclick=()=>{
  withSound=!withSound;
  $('audio').setAttribute('aria-pressed',String(withSound));
  icon($('audio'),withSound?'sound':'muted',withSound?'Выключить звук':'Включить звук');
  sound([587,784]);
};
document.querySelectorAll('[data-dismiss]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
$('guide').onclick=()=>$('helpBox').showModal();
function setPlaying(next){
  playing=next;dirty=true;
  const control=paint?$('scenePause'):$('demoPause');
  icon(control,playing?'pause':'play',playing?'Приостановить':'Продолжить');
}
$('scenePause').onclick=$('demoPause').onclick=()=>setPlaying(!playing);
setPlaying(playing);
function buttons(group,index){
  [...$(group).children].forEach((el,i)=>el.setAttribute('aria-pressed',String(index===i)));
}
function changeSample(i){
  sample=(i+3)%3;
  demo.setAttribute('aria-label',['Поиграть с котёнком','Поиграть с динозавриком','Поиграть с ракетой'][sample]);
  buttons('dots',sample);clock=0;extra=null;setPlaying(true);
  sound([[698,880],[392,523],[659,880,1175]][sample]);
}
function changeMode(i,quiet=false){
  mode=i;buttons('moves',i);clock=0;extra=null;setPlaying(true);
  if(!quiet)sound([[587,880],[523,659,784],[784,988,1175]][i]);
}
[...$('dots').children].forEach((b,i)=>b.onclick=()=>changeSample(i));
[...$('moves').children].forEach((b,i)=>b.onclick=()=>changeMode(i));
function jump(x=.5,y=.5,id=null){
  extra={x,y,id,progress:0};setPlaying(true);sound([659,988,1319]);
}
{
  const el=demo;
  el.onpointerdown=e=>{touch=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId)};
  el.onpointercancel=()=>touch=null;
  el.onpointerup=e=>{
    if(!touch)return;
    const dx=e.clientX-touch[0],dy=e.clientY-touch[1],rect=el.getBoundingClientRect();
    touch=null;
    if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)){
      const d=dx<0?1:-1;
      changeSample(sample+d);
    }else if(Math.abs(dy)<36)jump((e.clientX-rect.x)/rect.width,(e.clientY-rect.y)/rect.height);
  };
  el.onkeydown=e=>{
    if(['Enter',' '].includes(e.key)){e.preventDefault();jump()}
  };
}
function photoHint(){
  const n=drawing.hidden.size;
  $('restorePhoto').hidden=!n;
  $('restorePhoto').textContent='Вернуть ('+n+')';
  $('photoHint').textContent=n?'Дважды коснись пустого места, чтобы всех вернуть':'Коснись героя дважды, чтобы его спрятать';
}
// The live view shares visibility with the photo beneath it. Repaint on
// every dismissal, even if the photo had been paused before opening AR.
$('cameraBox').addEventListener('close',()=>{
  if(drawing&&!result.hidden){photoHint();dirty=true}
});
function togglePhoto(id){
  if(!drawing||document.querySelector('dialog[open]'))return;
  visibility(drawing,id);
  photoHint();dirty=true;extra=null;
  sound(id===null?[587,784,988]:[659,440]);
}
const cancelPhotoTaps=gestures(scene,{
  hit:(u,v)=>paint?paint.hit(u,v,18*scene.width/scene.clientWidth):null,
  single:({id,u,v})=>{if(paint&&!document.querySelector('dialog[open]'))jump(u,v,id)},
  double:({id})=>togglePhoto(id),
  swipe:d=>changeMode((mode+d+3)%3)
});
$('restorePhoto').onclick=()=>{cancelPhotoTaps();togglePhoto(null)};
scene.onkeydown=e=>{
  if(['Enter',' '].includes(e.key)){e.preventDefault();jump()}
};
function animate(now){
  requestAnimationFrame(animate);
  if(now-last<30&&!dirty)return;
  const dt=Math.min(.06,(now-last)/1000);last=now;
  if((!playing&&!dirty)||document.querySelector('dialog[open]'))return;
  dirty=false;
  if(playing){
    clock+=dt;
    if(extra&&(extra.progress+=dt/.72)>=1)extra=null;
  }
  if(paint)paint(scene,mode,clock,extra);
  else{
    drawExample(demo,sample,clock,extra?Math.sin(extra.progress*Math.PI):0);
    if(extra)burst(demo.getContext('2d'),extra.x*800,extra.y*440,extra.progress,182);
  }
}
window.addEventListener('load',()=>dirty=true);
requestAnimationFrame(animate);

const editToy=toyEditor();
const picker=selection($('selection'),rect=>processPhoto(rect));
function crop(error=false){picker(photo,region?.slice(),error)}
$('edit').onclick=()=>crop();
function busy(msg,allowCancel=false){
  $('message').textContent=msg;$('cancel').hidden=!allowCancel;
  $('busy').showModal();
}
async function processPhoto(rect=null,saved=null){
  cancelPhotoTaps();
  busy(saved?.toy?'Оживляем игрушку…':'Оживляем рисунок…');
  await nextPaint();await nextPaint();
  try{
    const next=saved||splitDrawing(photo,rect);
    if(!next){
      $('busy').close();
      picker(photo,rect,true);
      return;
    }
    const render=makePlayer(next);
    drawing=next;
    const subject=drawing.items[0];
    photoHint();
    $('allObjects').hidden=!rect;
    $('photoToy').querySelector('span').textContent=drawing.toy?'Обвести игрушку':'Выделить игрушку';
    const custom=drawing.items.every(item=>item.guest);
    $('edit').hidden=!!drawing.toy||custom;
    $('photoToy').hidden=custom;
    const margin=Math.max(9,Math.round(Math.max(subject.width,subject.height)*.12));
    region=rect||[Math.max(0,subject.x-margin),Math.max(0,subject.y-margin),
      Math.min(photo.width,subject.x+subject.width+margin),Math.min(photo.height,subject.y+subject.height+margin)];
    scene.width=photo.width;scene.height=photo.height;
    paint=render;
    home.hidden=true;result.hidden=false;changeMode(rect?mode:0,true);
    jump(.5,.46);window.scrollTo(0,0);
  }catch{
    notify('Не получилось оживить рисунок. Попробуй другое фото.');
  }finally{$('busy').close()}
}
const returnLive=setupCamera((data,saved=null,origin=null)=>{
  if(saved&&saved===drawing){
    source=origin;photoHint();dirty=true;
    return;
  }
  photo=data;source=origin;
  region=null;mode=0;processPhoto(null,saved);
},notify,sound,editToy);
$('photoToy').onclick=$('cropToy').onclick=async()=>{
  if(!photo)return;
  const fromCrop=$('cropBox').open;
  const next=await editToy(photo);
  if(!next)return;
  if(fromCrop)$('cropBox').close();
  if(drawing?.photo===photo)next.progress=drawing.progress;
  processPhoto(null,next);
};
$('playOffline').onclick=()=>{if(drawing)returnLive(drawing,{studio:true})};
$('backToAR').onclick=()=>{
  cancelPhotoTaps();
  if(drawing)returnLive(drawing,source);
};
$('allObjects').onclick=()=>processPhoto();
$('new').onclick=()=>{
  home.hidden=false;result.hidden=true;
  cancelPhotoTaps();drawing=null;source=null;
  photo=null;region=null;paint=null;extra=null;scene.width=1;
  clock=0;setPlaying(true);window.scrollTo(0,0);sound([523,659]);
};
$('cropBox').addEventListener('close',()=>{
  if(!$('busy').open&&!$('cropBox').open)photo=drawing?.photo??null;
});

let gifFile,url;
$('busy').oncancel=e=>{e.preventDefault();exporting=false};
$('cancel').onclick=()=>exporting=false;
$('saveGif').onclick=async()=>{
  if(exporting||!paint)return;
  cancelPhotoTaps();exporting=true;busy('Собираем мультик…',true);
  try{
    const k=Math.min(1,480/Math.max(scene.width,scene.height));
    const w=Math.round(scene.width*k),h=Math.round(scene.height*k);
    const canvas=surface(w,h),c=canvas.getContext('2d',{willReadFrequently:true});
    const gif=encoder(w,h);
    for(let i=0;i<25;i++){
      await nextPaint();if(!exporting)return;
      paint(canvas,mode,i*.08);
      gif.add(c.getImageData(0,0,w,h).data);
      $('message').textContent='Собираем мультик… '+(i+1)*4+'%';
    }
    gifFile=new File([gif.finish()],'zhivinka.gif',{type:'image/gif'});
    url=URL.createObjectURL(gifFile);
    $('gif').src=$('download').href=url;
    $('share').hidden=!navigator.canShare?.({files:[gifFile]});
    $('busy').close();$('saved').showModal();sound([659,784,1047]);
  }catch{notify('Не удалось собрать GIF. Попробуй ещё раз.')}
  finally{exporting=false;$('busy').close();dirty=true}
};
$('saved').onclose=()=>{
  URL.revokeObjectURL(url);gifFile=url=null;
  $('gif').removeAttribute('src');$('download').removeAttribute('href');
};
$('share').onclick=async()=>{
  try{await navigator.share({files:[gifFile]})}
  catch(e){if(e.name!=='AbortError')notify('Скачай GIF и отправь его из галереи.')}
};

offline();
