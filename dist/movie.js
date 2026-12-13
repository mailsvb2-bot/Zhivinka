// Only the composited scene is captured. Voice is an explicit, per-take
// permission, independent of the clap detector and voice commands.
export function movie(source,notice){
  const btn=document.getElementById('finishMovie'),box=document.getElementById('movieBox');
  const video=document.getElementById('moviePreview'),save=document.getElementById('downloadMovie');
  let active=null,url;
  function release(take){
    cancelAnimationFrame(take.frame);clearTimeout(take.timer);
    const tracks=new Set([...(take.stream?.getTracks()||[]),...(take.voice?.getTracks()||[])]);
    for(const track of tracks)track.stop();
    if(active===take){active=null;btn.hidden=true}
  }
  box.onclose=()=>{
    if(box.open)return;
    video.pause();video.removeAttribute('src');video.load();
    if(url)URL.revokeObjectURL(url);
    url=null;save.removeAttribute('href');
  };
  function stop(discard=false){
    const take=active;if(!take)return;
    const r=take.recorder;
    if(!r){release(take);return}
    if(discard)r.onstop=r.ondataavailable=r.onerror=null;
    if(r.state!=='inactive')r.stop();
    take.voice?.getTracks().forEach(x=>x.stop());
    if(discard)release(take);
  }
  btn.onclick=()=>stop();
  async function start(withVoice=false){
    if(active)return;
    const take=active={};
    try{
      if(!source.captureStream||typeof MediaRecorder==='undefined')throw Error('unsupported');
      if(withVoice){
        btn.textContent='Отменить запись';btn.hidden=false;
        take.voice=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
        if(active!==take){release(take);return}
        if(!take.voice.getAudioTracks().some(t=>t.readyState==='live'))throw Error('no audio');
      }
      const out=document.createElement('canvas'),ctx=out.getContext('2d');
      out.width=source.width&~1;out.height=source.height&~1;
      const {width:w,height:h}=out;
      const chunks=[];
      function render(){
        const k=Math.min(w/source.width,h/source.height),a=source.width*k,b=source.height*k;
        ctx.fillStyle='#241838';ctx.fillRect(0,0,w,h);ctx.drawImage(source,(w-a)/2,(h-b)/2,a,b);
        take.frame=requestAnimationFrame(render);
      }
      render();take.stream=out.captureStream(24);
      if(take.voice)for(const track of take.voice.getAudioTracks())take.stream.addTrack(track);
      const types=withVoice?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4']:['video/mp4','video/webm;codecs=vp8','video/webm'];
      const mimeType=types.find(t=>MediaRecorder.isTypeSupported(t));
      const r=take.recorder=new MediaRecorder(take.stream,mimeType?{mimeType}:undefined);
      r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      r.onerror=()=>{if(active===take){stop(true);notice('Запись недоступна. Попробуй «Снимок»')}};
      r.onstop=()=>{
        if(active!==take)return;
        release(take);
        if(!chunks.length){notice('Видео пустое. Попробуй ещё раз');return}
        const type=r.mimeType||chunks[0].type;
        url=URL.createObjectURL(new Blob(chunks,{type}));
        save.download='zhivinka.'+(type.includes('mp4')?'mp4':'webm');
        video.src=save.href=url;box.showModal();
      };
      r.start();btn.textContent=withVoice?'● Голос и видео · Стоп':'■ Стоп';btn.hidden=false;
      take.timer=setTimeout(()=>stop(),20000);
      if(withVoice)notice('Идёт запись голоса и видео');
    }catch{
      if(active!==take)return;
      stop(true);
      notice(withVoice?'Не удалось записать голос. Попробуй видео без звука.':'Браузер не поддерживает запись видео');
    }
  }
  return {stop,start,get active(){return !!active}};
}
