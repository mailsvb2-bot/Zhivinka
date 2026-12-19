import {exampleStream} from './sample.js';
import {stage} from './session.js';
import {steadyToy,toyDrawing} from './toy.js';
import {steadyFrame,framing,splitDrawing} from './paper.js';
import {surface} from './motion.js';

const $=id=>document.getElementById(id);
function read(src,x,y,w,h){
  const k=Math.min(1,930/Math.max(w,h));
  const canvas=surface(Math.round(w*k),Math.round(h*k));
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);
  c.imageSmoothingQuality='high';
  c.drawImage(src,x,y,w,h,0,0,canvas.width,canvas.height);
  return c.getImageData(0,0,canvas.width,canvas.height);
}
// Capture a new paper prop without discarding the active cast and its score.
// Both the preview and recognition use the same square of the raw camera.
function scanPaper(video){
  const box=$('paperScan'),preview=$('scanPreview'),ctx=preview.getContext('2d');
  const use=$('usePaper'),hint=$('scanHint');
  return new Promise(resolve=>{
    let frame,item;
    const rect=()=>framing(video.videoWidth,video.videoHeight,1,1);
    function show(){
      if(!box.open)return;
      frame=requestAnimationFrame(show);
      use.disabled=video.readyState<2||!video.videoWidth;
      if(!use.disabled)ctx.drawImage(video,...rect(),0,0,preview.width,preview.height);
    }
    use.onclick=()=>{
      if(use.disabled)return;
      try{
        const photo=read(video,...rect());
        // One drawing per square. Keep detached rays and raindrops together.
        item=splitDrawing(photo,[0,0,photo.width,photo.height],true)?.items[0];
        if(!item){hint.textContent='Не вижу штрихов. Поднеси лист поближе.';return}
        box.close();
      }catch{hint.textContent='Подожди, пока камера будет готова.'}
    };
    box.onclose=()=>{
      cancelAnimationFrame(frame);ctx.clearRect(0,0,preview.width,preview.height);
      use.onclick=box.onclose=null;resolve(item);
    };
    hint.textContent='Помести один рисунок на белой бумаге в квадрат.';
    box.showModal();show();
  });
}
async function fromFile(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    if(Math.min(img.naturalWidth,img.naturalHeight)<24)throw new Error();
    return read(img,0,0,img.naturalWidth,img.naturalHeight);
  }finally{URL.revokeObjectURL(url)}
}

export function setupCamera(receive,notify,play,editToy,openStream=options=>navigator.mediaDevices.getUserMedia(options)){
  const modal=$('cameraBox'),video=$('video'),guide=$('frame'),shutter=$('capture');
  const probe=surface(64,64).getContext('2d',{willReadFrequently:true});
  let epoch=0,timer,facing='environment',stream,prior,since,opened;
  let toy=false,asToy=false,manualOnly=false;
  let live=true,hold=0,example=false,frames=0;
  function status(text){
    if($('status').textContent!==text)$('status').textContent=text;
  }
  const ar=stage({video,modal,play,status,rescan,startStudio,
    async extract(paper){
      if(video.readyState<2||!stream)return;
      if(paper)return scanPaper(video);
      const frame=read(video,...bounds(true));
      return (await editToy(frame))?.items[0];
    }
  });
  function startStudio(drawing){
    stop();example=false;kind(!!drawing.toy);setMode(true);
    $('switch').style.visibility='hidden';$('exampleLabel').hidden=true;
    $('captureKind').classList.remove('exampleOnly');
    if(!modal.open)modal.showModal();
    ar.start({...drawing,studio:true});
  }
  let fallback;
  $('useOffline').onclick=()=>{$('noCam').close();if(fallback)startStudio(fallback)};
  function setMode(next){
    live=next;frames=0;prior=null;since=0;hold=0;opened=performance.now();
    $('liveMode').setAttribute('aria-pressed',String(live));
    $('stillMode').setAttribute('aria-pressed',String(!live));
    guide.classList.remove('steady');
  }
  function kind(value){
    toy=value;manualOnly=false;
    modal.classList.toggle('toy',toy);
    $('paperMode').setAttribute('aria-pressed',String(!toy));
    $('toyMode').setAttribute('aria-pressed',String(toy));
    setMode(live);
  }
  $('toyMode').onclick=()=>kind(true);
  $('paperMode').onclick=()=>kind(false);
  const toyHelp='Покажи игрушку целиком на однотонном фоне';
  function rescan(message,manual=false){
    manualOnly=manual;
    ar.stop();clearInterval(timer);prior=null;since=0;
    shutter.disabled=false;opened=performance.now();hold=message?opened+1800:0;
    status(message||(toy?toyHelp:'Покажи героев в рамке и немного стола вокруг'));
    if(modal.open&&stream)timer=setInterval(inspect,155);
  }
  function release(s){s?.getTracks().forEach(t=>t.stop())}
  function stop(){
    ++epoch;clearInterval(timer);ar.stop();
    if($('toyBox').open)$('toyBox').close();
    release(stream);stream=null;video.srcObject=null;
    shutter.disabled=true;guide.classList.remove('steady');prior=null;since=0;
  }
  function close(){
    if(modal.open)modal.close();
    stop();
  }
  function showPhoto(data,drawing=null){
    const source={side:facing,demo:example};
    close();play([880,1175]);receive(data,drawing,source);
  }
  function bounds(full=false){
    const a=video.getBoundingClientRect(),b=guide.getBoundingClientRect();
    if(full)return framing(video.videoWidth,video.videoHeight,a.width,a.height);
    return framing(video.videoWidth,video.videoHeight,a.width,a.height,b.left-a.left,b.top-a.top,b.width,b.height);
  }
  async function capture(){
    if(!modal.open||video.readyState<2||!video.videoWidth||shutter.disabled)return;
    const token=epoch;
    clearInterval(timer);shutter.disabled=true;
    status(toy?'Оживляем игрушку…':'Оживляем рисунок…');
    try{
      const data=read(video,...bounds(true));
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if(token!==epoch||!modal.open)return;
      let drawing;
      if(toy){
        drawing=toyDrawing(data)||await editToy(data);
        if(token!==epoch||!modal.open)return;
        if(!drawing){rescan('Нажми белую кнопку, чтобы снять ещё раз',true);return}
      }else if(live){
        drawing=splitDrawing(data);
        if(!drawing){rescan('Не видно рисунка. Для игрушки нажми «Игрушка»');return}
      }
      if(live)ar.start(drawing);
      else showPhoto(data,drawing);
    }catch{if(token===epoch&&modal.open)rescan('Попробуй снять ещё раз или выбери фото')}
  }
  $('fixToy').onclick=async()=>{
    if(!ar.drawing)return;
    const current=ar.drawing,token=epoch;
    const fixed=await editToy(current.photo);
    if(fixed&&token===epoch&&ar.drawing===current){
      fixed.progress=current.progress;fixed.studio=current.studio;fixed.world=current.world;
      fixed.items.push(...current.items.filter(item=>item.guest));
      ar.start(fixed);
    }
  };
  function inspect(){
    if(!modal.open||video.readyState<2||!video.videoWidth||document.hidden||performance.now()<hold)return;
    probe.drawImage(video,...bounds(toy),0,0,64,64);
    const pixels=probe.getImageData(0,0,64,64).data;
    const state=toy?steadyToy(pixels,prior):steadyFrame(pixels,prior);
    prior=pixels;
    const now=performance.now();
    // Never auto-capture a stalled video element.
    if(frames===video.currentTime){since=0;return}
    frames=video.currentTime;
    if(manualOnly){guide.classList.remove('steady');status('Нажми белую кнопку, чтобы снять игрушку');return}
    const steady=state==='steady'&&now-opened>850;
    guide.classList.toggle('steady',steady);
    if(!steady)since=0;
    else if(!since)since=now;
    else if(now-since>=1150){capture();return}
    const help=steady?'Замри на секунду…':state==='dark'?'Добавь немного света':state==='moving'?'Держи телефон ровно':toy?toyHelp:'Помести рисунок в рамку';
    status(state==='aim'?(toy?(now-opened>4300?'Нажми белую кнопку и обведи игрушку пальцем':toyHelp):example?'Смотри, как котёнок выйдет на стол':live?'Покажи героя в рамке и немного стола вокруг':'Наведи на рисунок. Снимок сделается сам'):help);
  }
  function fail(err){
    close();
    if(example){
      notify('Пример недоступен. Попробуй выбрать фото.');
      return;
    }
    $('cameraError').textContent=err?.name==='NotAllowedError'?
      'Разреши доступ к камере в настройках браузера или выбери снимок из галереи.':
      'Браузер не смог открыть камеру. Попробуй сделать снимок через телефон или выбери готовое фото.';
    $('noCam').showModal();
  }
  async function start(side,demo=false,saved=null){
    stop();
    example=demo;fallback=saved;$('useOffline').hidden=!saved;
    $('captureKind').classList.toggle('exampleOnly',demo);
    $('exampleLabel').hidden=!demo;
    $('switch').style.visibility=demo?'hidden':'';
    facing=side;hold=0;
    const token=epoch;
    status(demo?'Готовим пример…':'Разреши доступ к камере');
    $('switch').disabled=true;
    if(!modal.open)modal.showModal();
    try{
      const s=demo?await exampleStream(video,guide):await openStream({video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080}},audio:false});
      if(epoch!==token||!modal.open){release(s);return}
      stream=s;video.srcObject=s;
      s.getVideoTracks()[0].onended=()=>{if(token===epoch)fail()};
      await video.play();
      if(token!==epoch||!modal.open)return;
      if(saved&&live){
        ar.start(saved);
      }else{
        shutter.disabled=false;
        opened=performance.now();status(toy?toyHelp:'Помести рисунок в рамку');timer=setInterval(inspect,155);
      }
      if(demo)return;
      $('switch').disabled=false;
      navigator.mediaDevices?.enumerateDevices?.().then(list=>{
        if(token===epoch)$('switch').disabled=list.filter(i=>i.kind==='videoinput').length<2;
      }).catch(()=>{});
    }catch(err){if(epoch===token&&modal.open)fail(err)}
  }
  document.querySelectorAll('.tryTable').forEach(button=>{
    button.hidden=!HTMLCanvasElement.prototype.captureStream;
    button.onclick=()=>{
      button.closest('dialog')?.close();kind(false);setMode(true);start('environment',true);
    };
  });
  $('open').onclick=()=>{kind(false);setMode(true);start('environment')};
  $('openToy').onclick=()=>{kind(true);setMode(true);start('environment')};
  $('liveMode').onclick=()=>{if(!live)setMode(true)};
  $('stillMode').onclick=()=>{
    if(ar.drawing)showPhoto(ar.drawing.photo,ar.drawing);
    else if(live)setMode(false);
  };
  $('switch').onclick=()=>start(facing==='environment'?'user':'environment',false,ar.drawing);
  shutter.onclick=capture;
  modal.addEventListener('close',()=>{if(!modal.open)stop()});
  function releaseHiddenCamera(){
    // An idle camera must not reset a story opened independently from Home.
    if(modal.open||stream||ar.drawing)close();
  }
  window.addEventListener('pagehide',releaseHiddenCamera);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)releaseHiddenCamera();
  });
  document.querySelectorAll('.choose').forEach(button=>button.onclick=()=>{
    asToy=toy&&(modal.open||$('noCam').open);
    close();$('noCam').close();$('file').click();
  });
  $('native').onclick=()=>{asToy=toy;$('noCam').close();$('snap').click()};
  for(const name of ['file','snap']){
    $(name).onchange=async e=>{
      const file=e.target.files[0];e.target.value='';
      if(!file)return;
      try{
        const data=await fromFile(file);
        if(asToy){
          const drawing=toyDrawing(data)||await editToy(data);
          if(drawing)receive(data,drawing);
        }else receive(data);
      }catch{notify('Не получилось открыть фото. Попробуй выбрать JPEG или PNG.')}
    };
  }
  return (drawing,source)=>{
    kind(!!drawing.toy);setMode(true);
    if(source?.studio){startStudio(drawing);return}
    start(source?.side||'environment',source?.demo||false,{...drawing,studio:false});
  };
}
