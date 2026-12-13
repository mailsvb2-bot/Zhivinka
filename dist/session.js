import {studio} from './studio.js';
import {playbar} from './playbar.js';
import {framing} from './paper.js';
import {buildTable} from './table.js';
import {gestures,visibility} from './interactions.js';
import {postcard} from './postcard.js';

const $=id=>document.getElementById(id);
const hints={
  empty:'Дважды коснись пустого места, чтобы всех вернуть',
  paused:'Пауза. Нажми «Пуск», чтобы продолжить',
  rising:'Смотри, кто проснулся!',
  walking:'Уже иду!',
  free:'Можно унести героев с собой! Коснись экрана, чтобы позвать их',
  ready:'Коснись стола, чтобы позвать героя'
};

export function stage({video,modal,play,status,rescan,startStudio,extract}){
  const canvas=$('augmented'),pause=$('walkPause'),shot=$('picture');
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const card=$('postcard'),capture=postcard(card);
  let group,drawing,raf,prev,ratio,messageUntil=0,started;
  const restore=$('restoreAR'),games=playbar(canvas,play,message);
  const lab=studio({extract,get:()=>drawing,group:()=>group,game:games,notice:message,sound:play,start:startStudio,
    refresh(){
      cancelTaps();group=buildTable(canvas,drawing,games.fit(),games.caught);showPause(false);updateCount();
      prev=0;message('Друг присоединился!');
    }
  });
  card.addEventListener('close',()=>{prev=0});
  function showPause(isPaused){
    const text=isPaused?'Продолжить':'Пауза';
    pause.querySelector('span').textContent=isPaused?'Пуск':'Пауза';
    pause.title=text;pause.setAttribute('aria-label',text);
    pause.querySelector('use').setAttribute('href',isPaused?'#play':'#pause');
  }
  function stop(){
    cancelAnimationFrame(raf);cancelTaps();games.stop();lab.stop();
    canvas.hidden=true;canvas.width=1;canvas.height=1;
    modal.classList.remove('live');$('liveMode').textContent='На столе';
    $('scanControls').hidden=false;$('arControls').hidden=true;
    $('castInfo').hidden=true;$('captureKind').hidden=false;
    group=null;drawing=null;prev=0;messageUntil=0;showPause(false);
  }
  function resize(){
    const a=video.getBoundingClientRect();
    const scale=Math.min(2,920/Math.max(a.width,a.height));
    ratio=a.width/a.height;
    canvas.width=Math.max(1,Math.round(a.width*scale));canvas.height=Math.max(1,Math.round(a.height*scale));
  }
  function readLive(){
    const w=canvas.width,h=canvas.height;
    if(drawing.studio){c.fillStyle='#fffae7';c.fillRect(0,0,w,h);return}
    const rect=framing(video.videoWidth,video.videoHeight,w,h);
    c.drawImage(video,...rect,0,0,w,h);
  }
  function message(text){
    messageUntil=performance.now()+2400;status(text);
  }
  function updateCount(){
    const hidden=drawing.hidden.size;
    $('castCount').textContent='В кадре · '+(drawing.items.length-hidden);
    restore.hidden=!hidden;restore.textContent='Вернуть ('+hidden+')';
  }
  function tick(now){
    if(!modal.open||!group)return;
    raf=requestAnimationFrame(tick);
    if(lab.busy||card.open||$('toyBox').open||document.hidden||(!drawing.studio&&video.readyState<2)||now-prev<32||!video.clientHeight)return;
    const dt=prev?(now-prev)/1000:0;prev=now;
    try{
      if(Math.abs(video.clientWidth/video.clientHeight-ratio)>.105){
        const paused=group.paused;
        resize();group=buildTable(canvas,drawing,games.fit(),games.caught);
        if(paused)group.toggle();
      }
      readLive();lab.look(video,now);
      if(!group.paused)games.update(now,group.attached,drawing.sleeping);
      const state=group.render(dt);
      if(now<messageUntil)return;
      if(drawing.sleeping){status('Тихий час. Коснись экрана, чтобы разбудить');return}
      if(state==='ready'||state==='free'){
        if(drawing.hidden.size&&(now-started)%14000<2300)status('Дважды коснись пустого места, чтобы всех вернуть');
        else if(games.hint(now))status(games.hint(now));
        else if((now-started)%11500<5750)status('Коснись героя дважды, чтобы его спрятать');
        else status(state==='ready'&&drawing.items.length>1?'Коснись стола, чтобы позвать всех':hints[state]);
      }else status(hints[state]);
    }catch{rescan('Не удалось показать рисунок. Сними ещё раз')}
  }
  function start(saved){
    stop();
    drawing=saved;drawing.sleeping=false;lab.prepare(drawing.items);
    $('again').hidden=!!drawing.studio;
    $('liveMode').textContent=drawing.studio?'На сцене':'На столе';
    $('captureKind').hidden=true;
    $('gameBar').hidden=false;
    $('fixToy').hidden=!drawing.toy;
    resize();readLive();
    group=buildTable(canvas,drawing,games.start(drawing),games.caught);
    // Paint before enabling the shutter, including on a return from Photo.
    group.render(.035);games.update(performance.now(),group.attached);
    $('scanControls').hidden=true;$('arControls').hidden=false;
    $('castInfo').hidden=false;updateCount();
    modal.classList.add('live');
    canvas.hidden=false;
    play([659,784,1047]);status(hints.rising);
    started=performance.now();prev=0;raf=requestAnimationFrame(tick);
    return true;
  }
  function toggle(id){
    if(!group||card.open)return;
    const count=visibility(drawing,id);
    updateCount();
    message(id===null?'Все снова здесь!':count?'Спрятали! Дважды коснись пустого места, чтобы вернуть':hints.empty);
    play(id===null?[587,784,988]:[659,440]);
  }
  const cancelTaps=gestures(canvas,{
    hit:(x,y)=>group?.hit(x,y)??null,
    aim:(u,v)=>group?.aim(u,v),
    feed:(id,u,v)=>group?.feed(id,u,v),
    drag:(id,u,v)=>group?.drag(id,u,v),
    double:({id})=>toggle(id),
    single:tap=>{
      if(!group||card.open||lab.busy)return;
      if(drawing.sleeping){drawing.sleeping=false;message('Доброе утро!');return}
      const action=group.tap(tap);
      if(action){messageUntil=0;if(action!=='catch')play(action==='jump'?[784,1175]:[587,784])}
    }
  });
  restore.onclick=()=>{cancelTaps();toggle(null)};
  pause.onclick=()=>{cancelTaps();messageUntil=0;if(group)showPause(group.toggle())};
  $('again').onclick=()=>{if(drawing?.studio)$('createHero').click();else rescan()};
  $('replay').onclick=()=>{
    if(!group)return;
    cancelTaps();messageUntil=0;group.restart();showPause(false);play([659,784]);
  };
  shot.onclick=()=>{
    if(!group||card.open)return;
    cancelTaps();
    try{capture(canvas);play([880,1175])}
    catch{message('Не удалось сохранить снимок. Попробуй ещё раз')}
  };
  return {start,stop,get drawing(){return drawing}};
}
