import {lesson,quests} from './quests.js';
import {tiltSensor} from './tilt.js';
import {catchGame,goal,gameMode} from './catch.js';

const $=id=>document.getElementById(id);
export function playbar(canvas,sound,message){
  const sensor=tiltSensor(window),bar=$('gameBar'),score=$('score'),number=$('points');
  const buttons=[...bar.querySelectorAll('[data-game]')];
  let game,progress,preference='auto',pending,since=0,mode,session=0,beat=-1;
  function refresh(){
    const hidden=!game||mode==='off';
    if(score.hidden!==hidden)score.hidden=hidden;
    if(progress){
      const label=progress.count+' / '+goal;
      if(number.textContent!==label)number.textContent=label;
      const title='Раунд '+progress.round;
      if(score.title!==title)score.title=title;
    }
  }
  function select(next){
    preference=next;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.game===next));
  }
  function switchTo(next){
    pending=null;mode=next;game.choose(next);
    bar.dataset.active=mode;refresh();
  }
  for(const button of buttons)button.onclick=async()=>{
    if(!game)return;
    const token=session;
    select(button.dataset.game);
    if(preference==='auto'&&sensor.needsTap){
      const granted=await sensor.allow();
      if(session!==token||!game)return;
      if(granted){sensor.start();message('Наклоняй телефон, чтобы менять игру')}
      else message('Выбери «Небо» или «Мячи» вручную');
    }else if(preference!=='auto')switchTo(preference);
  };
  function fit(){
    game=catchGame(canvas.width,canvas.height,progress);
    if(mode)game.choose(mode);
    return game;
  }
  return {
    pick(next){select(next);switchTo(next)},
    get preference(){return preference},
    start(drawing){
      session++;progress=drawing.progress??={round:1,count:0};
      bar.hidden=false;mode=null;pending=null;select(preference);
      sensor.start();return fit();
    },
    fit,
    stop(){
      session++;sensor.stop();bar.hidden=score.hidden=true;progress=game=null;
    },
    update(now,attached,asleep){
      if(mode==='dance'&&!asleep&&!game.celebration){
        const index=Math.floor(game.time/.8);
        if(beat!==index){beat=index;sound([[523,659,784,659,587,698,880,698][index%8]])}
      }else beat=-1;
      const next=gameMode(preference,sensor.value,window.innerWidth>window.innerHeight,attached);
      if(next===mode)pending=null;
      else if(!mode||preference!=='auto')switchTo(next);
      else if(next!==pending){pending=next;since=now}
      else if(now-since>(sensor.value?110:590))switchTo(next);
      refresh();
    },
    caught(event){
      sound(event.win?[523,659,784,1047,1319]:event.kind==='balloon'?[1175,523,262]:event.kind==='star'?[988,1319]:[494,740]);
      if(score.animate)score.animate([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],{duration:280});
      refresh();
    },
    hint(now){
      if(mode==='off')return '';
      if(game.celebration>0)return 'Отлично! Сейчас начнётся новый раунд';
      if(preference==='auto'&&sensor.needsTap&&!sensor.denied&&now%15000<4200)return 'Нажми «Авто», чтобы разрешить управление наклоном';
      if(game.mistake&&mode==='race')return 'Улитка успела! Попробуй ещё раз';
      if(mode==='hide'&&game.targets[0]?.age<1.6)return 'Где звезда? Запомни облако!';
      if(game.mistake)return mode==='dance'?'Попробуй попасть в ритм!':'Попробуй другую цель';
      const task=lesson(mode,progress.count);
      if(task)return task.title;
      if(mode!=='sky'&&mode!=='ball')return quests[mode][2];
      if(now%13000<3500)return 'Веди героя пальцем или коснись цели';
      return mode==='sky'?'Лови звёзды и лопай шарики!':'Коснись мячика, чтобы герой его поймал';
    }
  };
}
