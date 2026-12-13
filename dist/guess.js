import {recognizer,defaultMotion} from './recognition.js';
import {sprite} from './album.js';

const $=id=>document.getElementById(id);
const actions={
  friend:['Друг','Оживить друга','Новый герой присоединится к игре.'],
  house:['Домик','Позвать домой','Герои побегут к твоему домику.'],
  car:['Машина','Поехали!','Выбранный герой сядет в машину.'],
  balloon:['Шарик','Полетели!','Шарик поднимет героя в воздух.'],
  sunny:['Солнце','Включить солнце','Над героями засияет твоё солнце.'],
  storm:['Тучка','Вызвать дождь','Из тучки польётся дождик.'],
  food:['Угощение','Покормить','Перетащи угощение к герою.'],
  fish:['Рыбка','Пустить плавать','Рыбка поплывёт рядом с друзьями.']
};
export function guessing(apply,notice){
  const box=$('guess'),book=recognizer(),forget=$('forgetShapes'),options=$('guessOptions');
  let sample,item,role;
  function refresh(){
    const n=book.count;
    forget.hidden=!n;forget.textContent='Забыть примеры ('+n+')';
  }
  forget.onclick=()=>{
    if(!confirm('Забыть все примеры для угадывания? Герои в альбоме останутся.'))return;
    if(!book.clear())$('hubNote').textContent='Браузер запретил очистку примеров.';
    refresh();
  };
  function choose(key){
    role=key;
    for(const b of options.children)b.setAttribute('aria-pressed',String(b.dataset.role===key));
    $('acceptGuess').textContent=actions[key][1];
    $('guessHint').textContent=actions[key][2];
  }
  for(const [key,[name]] of Object.entries(actions)){
    const b=document.createElement('button');
    b.type='button';b.textContent=name;b.dataset.role=key;
    b.onclick=()=>choose(key);options.append(b);
  }
  $('acceptGuess').onclick=()=>{
    if(!box.open||!item)return;
    const remember=$('learnShape').checked;
    if(!apply(item,role)){$('guessHint').textContent='Уже 20 героев. Можно выбрать предмет.';return}
    if(remember)notice(book.learn(sample,role)?'Запомнили на этом устройстве!':'Играем без сохранения примера');
    box.close();
  };
  box.onclose=()=>{if(!box.open){item=sample=null;$('guessArt').replaceChildren();refresh()}};
  return {
    refresh,
    motion(hero){
      if(hero.style)return;
      const {role,personal}=book.guess(hero);
      hero.style=defaultMotion(role,personal);
    },
    offer(next){
      item=next;sample=book.guess(next);
      $('guessTitle').textContent=sample.role?(sample.personal?'Узнаю! Это ':'Это ')+actions[sample.role][0].toLowerCase()+'?':'Что получилось?';
      $('guessArt').replaceChildren(sprite(next));
      $('learnShape').checked=false;$('learnChoice').hidden=!sample.grid;
      choose(sample.role||'friend');box.showModal();box.scrollTop=0;
    }
  };
}
