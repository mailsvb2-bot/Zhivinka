import {defaultMotion} from './recognition.js';
import {transfers} from './backup.js';
import {quests} from './quests.js';
import {worlds} from './worlds.js';
import {newScene,joinScene,shelf,sketchbook,sprite,resizeHero} from './album.js';
import {storybook} from './story.js';
import {senses} from './senses.js';
import {actions,guessing} from './guess.js';
import {treasures,isTreasure} from './treasures.js';
import {movie} from './movie.js';

const $=id=>document.getElementById(id);
function button(parent,label,click,selected){
  const b=document.createElement('button');b.textContent=label;
  if(selected!==undefined)b.setAttribute('aria-pressed',String(selected));
  b.onclick=click;parent.append(b);return b;
}
function picture(parent,item,click,selected){
  const b=button(parent,item.name||'Герой',click,selected);
  b.prepend(sprite(item));return b;
}
export function studio({extract,get,group,refresh,start,game,notice,sound}){
  const hub=$('hub'),pad=sketchbook(),album=$('album'),rows=$('collection');
  const capture=movie($('augmented'),notice);
  function visit({id,world},play=false){
    const c=document.createElement('canvas'),ctx=c.getContext('2d');
    const image=$('books').querySelector('[data-book="'+id+'"] img');
    const ready=image?.naturalWidth>0;
    c.width=240;c.height=ready?Math.round(240*image.naturalHeight/image.naturalWidth):240;
    if(ready)ctx.drawImage(image,0,0,c.width,c.height);
    else{
      // First tap during image loading still starts a playable companion.
      ctx.fillStyle='#ffbb2a';ctx.beginPath();
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5-Math.PI/2,r=i%2?54:118;
        ctx.lineTo(120+r*Math.cos(a),120+r*Math.sin(a));
      }
      ctx.fill();ctx.fillStyle='#3d244c';
      for(const x of [100,140])ctx.fillRect(x,104,10,18);
    }
    const role=({rocket:'plane',cloud:'storm',sun:'sunny'})[id]||id;
    const hero={width:c.width,height:c.height,pixels:ctx.getImageData(0,0,c.width,c.height).data,role,style:'fly'};
    start({...newScene(hero),world});
    if(play)game.pick(({star:'sky',rocket:'race',cloud:'rain',plane:'bubble',sun:'wing',heart:'food'})[id]||'sky');
  }
  const story=storybook(actor,get,()=>draw(true),visit);
  $('homeWorlds').onclick=()=>{
    visit({id:'rocket',world:'space'});
    hub.showModal();chooseTab('places');
  };
  const guess=guessing(place,notice);
  $('guess').addEventListener('close',()=>story.cancel());
  let current=0,token=0,tab='games',adding=false;
  function actor(){return get().items[current]}
  function react(action,x,y){
    const d=get();if(!d||hub.open||$('sketch').open||album.open)return;
    if(action==='sleep'||action==='wake'){
      d.sleeping=action==='sleep';notice(d.sleeping?'Тихо… Коснись экрана, чтобы разбудить':'Доброе утро!');return;
    }
    d.sleeping=false;
    if(action==='dance')game.pick('dance');
    else if(action==='fly'){actor().style='fly';group().react('jump')}
    else group().react(action,x,y);
  }
  const input=senses(react,notice);
  function chooseTab(next){
    tab=next;
    for(const b of $('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.page===next));
    for(const p of hub.querySelectorAll('section'))p.hidden=p.id!==next;
    $('hubNote').textContent='';
    if(next==='friends')characters();
    if(next==='magic'){
      $('watch').textContent=input.watching?'Выключить движение':'Движение и темнота';
      $('clap').textContent=input.listening?'Выключить микрофон':'Хлопок и ветер';
      for(const id of ['voiceMovie','talk','clap'])$(id).disabled=capture.active;
      $('record').textContent=capture.active?'Завершить запись':'Записать видео';
      $('watch').disabled=get().studio;
    }
    if(next==='games')for(const el of $('quests').children)el.setAttribute('aria-pressed',String(el.dataset.id===game.preference));
    if(next==='places')$('clearWorld').hidden=!get().landscape;
    if(next==='places')for(const el of $('worlds').children)el.setAttribute('aria-pressed',String(el.dataset.id===(get().world||'plain')));
    hub.scrollTop=0;
  }
  for(const b of $('tabs').children)b.onclick=()=>chooseTab(b.dataset.page);
  function characters(){
    guess.refresh();
    const d=get();$('liveAdd').hidden=!!d.studio;$('castList').replaceChildren();
    d.items.forEach((s,i)=>picture($('castList'),s,()=>{current=i;characters()},current===i));
    $('heroRole').value=actor().role||'friend';
    $('nickname').value=actor().name||'';$('kind').value=actor().style||'walk';
    for(const b of $('hats').children)b.setAttribute('aria-pressed',String((actor().hat||'')===b.dataset.hat));
    $('hubNote').textContent='';
  }
  for(const hat of ['','👑','🎩','🎀','🧢','🌸']){
    button($('hats'),hat||'Снять',()=>{actor().hat=hat;actor().tint='';characters()}).dataset.hat=hat;
  }
  for(const [role,[name]] of Object.entries(actions))$('heroRole').add(new Option(name,role));
  $('heroRole').onchange=()=>{
    const s=actor();s.role=$('heroRole').value;
    s.style=defaultMotion(s.role,true);$('kind').value=s.style;
    s.ride=s.lift=null;
  };
  $('rememberHero').onclick=()=>guess.remember(actor());
  $('nickname').oninput=e=>{actor().name=e.target.value.trim().slice(0,18)};
  $('kind').onchange=e=>{
    actor().style=e.target.value;
    $('hubNote').textContent='Закрой меню, чтобы увидеть движение. Можно запомнить свой выбор.';
  };
  $('storeHero').onclick=async()=>{
    const d=get(),s=actor();
    try{
      await shelf('save',null,resizeHero(s));
      if(get()===d){$('hubNote').textContent='Герой сохранён в альбоме';sound([523,784])}
    }catch{$('hubNote').textContent='Хранилище недоступно. Разрешите сохранение данных в браузере.'}
  };
  function add(item){
    if(!item)return;
    if(!adding){guess.motion(item);start(newScene(item));return}
    if(!get())return;
    const role=$('role').value;
    if(role==='auto')guess.offer(item,story.suggested);
    else place(item,role);
  }
  function place(item,choice){
    const role=isTreasure(choice)?treasures[choice][2]:choice;
    const d=get();if(!d)return false;
    if(!['friend','fish','heart','plane','butterfly','cat','rabbit','bear'].includes(role)){
      const art=sprite(resizeHero(item));
      d.sleeping=false;
      if(role==='star'){d.world='moon';d.weather=art;game.pick('sky')}
      if(role==='tree'||role==='flower'){
        d.house=art;d.world='garden';d.weather=null;
        if(role==='flower')game.pick('wing');else group().react('come',.5,.75);
      }
      if(role==='food'){d.snack=art;game.pick('food')}
      if(role==='house'){d.house=art;group().react('come',.5,.75)}
      if(role==='sunny'||role==='storm'){d.world=role;d.weather=art}
      if(role==='balloon'){actor().style='fly';actor().lift=art;group().react('jump')}
      if(role==='car'){actor().style='drive';actor().ride=art;group().react('come',.77,.82)}
      story.placed(role,choice);$('role').value='auto';hub.close();sound([659,784]);return true;
    }
    if(d.items.length>=20){$('hubNote').textContent='В этой сцене уже 20 героев';return}
    story.placed(role,choice);
    current=joinScene(d,{...item,role,style:role==='heart'?'fly':role==='friend'?(item.style||'walk'):defaultMotion(role,true)});
    $('role').value='auto';d.sleeping=false;
    hub.close();refresh();sound([659,784,1047]);return true;
  }
  async function draw(guest){
    const version=token;adding=guest;
    const mode=$('role');
    const label=mode.value==='auto'?'auto':mode.selectedOptions[0].textContent;
    const item=await pad(guest?label:null);
    if(version!==token)return false;
    add(item);return !!item;
  }
  async function fromCamera(paper){
    const version=token;adding=true;
    try{const item=await extract(paper);if(version===token)add(item)}
    catch{$('hubNote').textContent='Попробуй ещё раз, когда камера будет готова.'}
  };
  $('fromFrame').onclick=()=>fromCamera(false);
  $('fromPaper').onclick=()=>fromCamera(true);
  $('clearProps').onclick=()=>{
    const d=get();d.snack=d.weather=d.house=null;d.world='plain';
    for(const s of d.items){
      if(s.ride||s.lift)s.style='walk';
      s.ride=s.lift=null;s.tint='';
    }
    hub.close();
  };
  $('createHero').onclick=()=>draw(false);
  const extras=document.createElement('optgroup');extras.label='Из сказок';
  for(const [key,[name,icon]] of Object.entries(treasures))extras.append(new Option(icon+' '+name,key));
  $('role').append(extras);
  $('drawFriend').onclick=()=>draw(true);
  async function browse(guest){
    adding=guest;const version=token;
    rows.replaceChildren();$('albumNote').textContent='Загружаем…';
    if(!album.open)album.showModal();
    try{
      const saved=await shelf('list');
      if(!album.open||token!==version)return;
      $('albumNote').textContent=saved.length?(guest?'Выбери друга для этой сцены':'Нажми на героя, чтобы начать игру без камеры'):'В игре открой «Игры» → «Герои» и сохрани своего героя.';
      for(const row of saved){
        const div=document.createElement('div');rows.append(div);
        picture(div,row,()=>{album.close();add(row)});
        button(div,'Удалить',async()=>{
          if(!confirm('Удалить этого героя из альбома на устройстве?'))return;
          try{await shelf('delete',row.key);if(album.open)browse(guest)}
          catch{$('albumNote').textContent='Не удалось удалить героя'}
        });
      }
    }catch{$('albumNote').textContent='Браузер запретил доступ к альбому.'}
  }
  transfers(guess.book,async()=>{await browse(adding);guess.refresh()});
  $('openAlbum').onclick=()=>browse(false);
  $('addFriend').onclick=()=>browse(true);
  $('moreGames').onclick=()=>{hub.showModal();chooseTab('games')};
  for(const [key,[icon,label,hint]] of Object.entries(quests)){
    const b=button($('quests'),label,()=>{get().sleeping=false;hub.close();game.pick(key);notice(hint||game.hint(performance.now())||'Свободная игра')});
    b.dataset.id=key;
    const mark=document.createElement('span');mark.textContent=icon;b.prepend(mark);
  }
  for(const [key,[name,top,bottom,icon]] of Object.entries(worlds)){
    const b=button($('worlds'),name,()=>{get().world=key;get().weather=null;get().sleeping=false;hub.close()});
    const mark=document.createElement('span');mark.textContent=icon||'✧';
    mark.style.background='linear-gradient('+top+','+bottom+')';b.prepend(mark);b.dataset.id=key;
  }
  $('drawWorld').onclick=async()=>{
    const d=get(),version=token;
    const item=await pad('Фон');
    if(!item||version!==token||get()!==d)return;
    d.landscape=sprite(item);d.sleeping=false;hub.close();
    notice('Твой рисунок стал частью мира!');
  };
  $('clearWorld').onclick=()=>{get().landscape=null;hub.close()};
  $('record').onclick=()=>{hub.close();if(capture.active)capture.stop();else capture.start()};
  $('voiceMovie').onclick=()=>{
    if(!confirm('Для взрослых. Разрешить запись голоса и звуков вокруг в этот ролик? Видео останется в браузере до скачивания или закрытия просмотра.'))return;
    input.stopMic();$('stopSound').hidden=true;hub.close();capture.start(true);
  };
  $('watch').onclick=async()=>{await input.toggleWatch();if(get()){hub.close();notice(input.watching?'Помаши рукой или прикрой камеру':'Реакции выключены')}};
  $('clap').onclick=async()=>{
    if(input.listening){input.stopMic();chooseTab('magic');return}
    if(!confirm('Для взрослых. Разрешить микрофон до выхода из игры? Обрабатываем только громкость на устройстве.'))return;
    if(await input.microphone()){hub.close();notice('Хлопни, чтобы все прыгнули. Подуй, чтобы поднялся ветер')}
    else $('hubNote').textContent='Микрофон недоступен. Используй кнопки ниже.';
  };
  $('talk').onclick=async()=>{
    if(!confirm('Для взрослых. Включить микрофон для одной команды? Используем только локальное распознавание.'))return;
    if(await input.listenOnce()){hub.close();notice('Скажи «прыгай», «танцуй», «спать» или «сюда»')}
    else $('hubNote').textContent='Нет локального распознавания русской речи. Используй кнопки ниже.';
  };
  $('stopSound').onclick=()=>{input.stopMic();$('stopSound').hidden=true;notice('Микрофон выключен')};
  for(const [key,label] of Object.entries({jump:'Прыгай',dance:'Танцуй',scatter:'Разбегайтесь',sleep:'Спать',come:'Ко мне',fly:'Лети'}))
    button($('commands'),label,()=>{hub.close();react(key)});
  return {
    prepare(items){for(const s of items)guess.motion(s)},
    look(video,now){
      if($('stopSound').hidden===input.listening)$('stopSound').hidden=!input.listening;
      if(!get().studio)input.look(video,now);
    },
    get busy(){return hub.open||$('guess').open||album.open||$('sketch').open||$('movieBox').open||$('storyBox').open},
    stop(){
      $('role').value='auto';token++;story.reset();capture.stop(true);input.stop();current=0;tab='games';$('stopSound').hidden=true;
      for(const box of [$('paperScan'),$('guess'),hub,album,$('sketch'),$('movieBox'),$('storyBox')])if(box.open)box.close();
    }
  };
}
