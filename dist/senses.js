import {differentFrame} from './characters.js';
export function command(text){
  const words=text.toLowerCase().replace(/ё/g,'е').split(/[^а-я]+/);
  const verbs={прыгай:'jump',прыжок:'jump',танцуй:'dance',спать:'sleep',проснись:'wake',лети:'fly',сюда:'come',разбегайтесь:'scatter'};
  for(const w of words)if(verbs[w])return verbs[w];
}
export function tale(name,world,friend,index=0){
  const hero=name||'Крошка';
  const place={sea:'на дне океана',space:'у колец Сатурна',garden:'среди лиан',snow:'в снежном лесу',castle:'у замка',moon:'под луной',storm:'под дождём',sunny:'на лугу'};
  const guest=friend||'Крошечный дракон';
  const where=place[world]||'на краю листа';
  if(index%3===1)return 'Как-то раз '+where+' погасли все огоньки. «Я знаю, кто нам поможет!» — говорит '+hero+'. На листе появляется крошечное солнце. «Теперь у нас целое утро в кармане!» — смеётся '+guest+'. Нарисуй своё солнце и добавь его в игру.';
  if(index%3===2)return 'Слышишь? Это '+where+' шуршит бумажный лес. «Давай построим здесь дом», — мечтает '+hero+'. «А в окошке поселим звезду», — шепчет '+guest+'. Какого цвета будет крыша? Нарисуй домик для друзей.';
  return 'Однажды '+where+' появился волшебный карандаш. «Нарисуем лодку?» — предлагает '+hero+'. «А давай с парусом!» — отвечает '+guest+'. Один взмах карандашом, и друзья уже плывут по радуге. Что они встретят дальше? Нарисуй это!';
}
export function senses(react,notify){
  let stream,audio,frame,rec,epoch=0,last=0,previous,tick=0,darkAt=0,asleep=false,watch=false;
  const board=document.createElement('canvas');board.width=32;board.height=24;
  const c=board.getContext('2d',{willReadFrequently:true});
  function stopMic(){
    ++epoch;cancelAnimationFrame(frame);stream?.getTracks().forEach(x=>x.stop());
    stream=null;audio?.close().catch(()=>{});audio=null;
    if(rec){rec.onend=rec.onerror=rec.onresult=null;rec.abort();rec=null}
  }
  async function microphone(){
    stopMic();const ticket=epoch;
    try{
      const ctx=new (window.AudioContext||window.webkitAudioContext)();audio=ctx;
      await ctx.resume();
      if(ticket!==epoch)return false;
      const s=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(ticket!==epoch){s.getTracks().forEach(x=>x.stop());return false}
      stream=s;const meter=ctx.createAnalyser();meter.fftSize=1024;
      ctx.createMediaStreamSource(s).connect(meter);
      const data=new Uint8Array(meter.fftSize);
      let loud=0,quiet=0;
      function listen(t){
        if(ticket!==epoch)return;
        frame=requestAnimationFrame(listen);meter.getByteTimeDomainData(data);
        let power=0;
        for(const v of data)power+=(v-128)**2;
        if(Math.sqrt(power/data.length)>10){
          quiet=0;loud||=t;
          if(t-loud>380&&t-last>1000){react('wind');last=t}
        }else if(loud&&++quiet>2){
          if(t-loud<350&&t-last>500){react('jump');last=t}
          loud=0;
        }
      }
      frame=requestAnimationFrame(listen);return true;
    }catch{if(ticket===epoch)stopMic();return false}
  }
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  async function listenOnce(){
    stopMic();const ticket=epoch;
    try{
      if(!Speech||!('processLocally' in Speech.prototype)||!Speech.available||
        await Speech.available({langs:['ru-RU'],processLocally:true})!=='available')throw Error();
      if(ticket!==epoch)return false;
      rec=new Speech();rec.processLocally=true;rec.lang='ru-RU';rec.continuous=false;
      rec.onresult=e=>{
        const action=command(e.results[0][0].transcript);
        if(action)react(action);else notify('Попробуй «прыгай» или «танцуй»');
      };
      rec.onerror=()=>notify('Не удалось услышать команду');
      rec.onend=()=>{rec=null};rec.start();return true;
    }catch{if(ticket===epoch)stopMic();return false}
  }
  let lean=0;
  function shake(e){
    const a=e.acceleration;
    const now=performance.now();
    if(a&&Math.hypot(a.x,a.y,a.z)>16&&now-last>1100){last=now;react('scatter');return}
    const gravity=e.accelerationIncludingGravity;
    if(!gravity)return;
    const angle=(window.screen.orientation?.angle||window.orientation||0)*Math.PI/180;
    const roll=gravity.x*Math.cos(angle)-gravity.y*Math.sin(angle);
    if(Math.abs(roll)<2)lean=0;
    if(Math.abs(roll)>4&&Math.sign(roll)!==lean&&now-last>650){
      lean=Math.sign(roll);last=now;react('come',lean>0?.85:.15,.88);
    }
  }
  function look(video,now){
    if(!watch||now-tick<130||video.readyState<2)return;
    tick=now;c.drawImage(video,0,0,32,24);
    const data=c.getImageData(0,0,32,24).data,{dark,spot}=differentFrame(data,previous,32,24);previous=data;
    if(dark){darkAt||=now;if(now-darkAt>540&&!asleep){react('sleep');asleep=true}}
    else{
      darkAt=0;
      if(asleep){react('wake');asleep=false}
      else if(spot&&now-last>540){react('come',...spot);last=now}
    }
  }
  return {microphone,listenOnce,stopMic,look,
    get listening(){return !!(stream||rec)},
    get watching(){return watch},
    async toggleWatch(){
      const ticket=epoch;
      watch=!watch;previous=null;darkAt=0;
      if(!watch){window.removeEventListener('devicemotion',shake);if(asleep)react('wake');asleep=false;return}
      try{
        const event=window.DeviceMotionEvent;
        if(event?.requestPermission&&await event.requestPermission()!=='granted')return;
        if(watch&&ticket===epoch)window.addEventListener('devicemotion',shake);
      }catch{}
    },
    stop(){watch=false;asleep=false;previous=null;stopMic();window.removeEventListener('devicemotion',shake);window.speechSynthesis?.cancel()}
  };
}
