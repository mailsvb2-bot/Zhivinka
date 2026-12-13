import {tale} from './senses.js';

const $=id=>document.getElementById(id);
const threads={
  sunny:'Солнце высушило на листе крошечную лужу. Под ней оказалась карта! На карте крестиком отмечена поляна. На чём туда поедем?',
  storm:'Дождик застучал по листу. Раз, два, три! Из каждой капли вырос цветок. Где бы друзьям укрыться от дождя?',
  house:'В окошке вспыхнула звёздочка. А за дверью кто-то тихо шепчет «Я тоже хочу играть». Кто же там?',
  fish:'Рыбка вильнула хвостиком и нарисовала на воде круг. Из круга вышла радуга прямо к облакам. Как на неё забраться?',
  balloon:'Шарик поднялся выше облаков. На самом пушистом из них спал великан. Чем угостим его, когда он проснётся?',
  car:'Машина примчалась на поляну. Под листочком дрожит крохотный жучок. Как бы его согреть?',
  food:'Угощение пахло так вкусно, что все собрались за большим столом. Остался один свободный стул. Кто на нём будет сидеть?',
  friend:'У друзей теперь целая команда! В траве они нашли серебряный ключик. Что откроется этим ключом?'
};
export function continuation(role,name){
  return threads[role]+' «У меня есть идея!» — говорит '+(name||'Крошка')+'. Нарисуй, что будет дальше.';
}
export function storybook(actor,scene,draw){
  const box=$('storyBox'),back=$('storyReturn'),line=$('storyText');
  let page=0,waiting=false;
  function show(){
    window.speechSynthesis?.cancel();
    if(!box.open)box.showModal();
    box.scrollTop=0;
  }
  $('story').onclick=$('nextStory').onclick=()=>{
    const s=actor();
    waiting=false;back.hidden=true;
    line.textContent=tale(s.name,scene().world,scene().items.find(h=>h!==s&&h.name&&h.name!==s.name)?.name,page++);
    show();
  };
  back.onclick=show;
  $('drawStory').onclick=async()=>{
    box.close();$('role').value='auto';
    waiting=true;back.hidden=true;
    const completed=await draw();
    if(!completed&&waiting){waiting=false;show()}
  };
  $('readStory').onclick=()=>{
    const s=window.speechSynthesis,v=s?.getVoices().find(v=>v.localService&&/^ru/i.test(v.lang));
    if(!v){$('readHint').textContent='На устройстве нет локального русского голоса.';return}
    const msg=new SpeechSynthesisUtterance(line.textContent);msg.voice=v;msg.lang=v.lang;msg.rate=.93;msg.pitch=1.15;
    s.cancel();s.speak(msg);
  };
  box.onclose=()=>{window.speechSynthesis?.cancel();$('readHint').textContent=''};
  return {
    placed(role){
      if(!waiting)return;
      waiting=false;line.textContent=continuation(role,actor().name);back.hidden=false;
    },
    cancel(){if(waiting){waiting=false;back.hidden=false}},
    reset(){page=0;waiting=false;back.hidden=true;line.textContent='';if(box.open)box.close()}
  };
}
