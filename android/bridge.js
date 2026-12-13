// Only present in the Android offline package. Send one bounded chunk at a time.
document.addEventListener('click',async event=>{
  const link=event.target.closest('a[download]');
  if(!link||!event.isTrusted||!window.ZhivinkaExport)return;
  event.preventDefault();
  const writer=window.ZhivinkaExport;
  let started=false;
  try{
    if(!/^(blob:|data:image\/)/.test(link.href))throw Error();
    const blob=await (await fetch(link.href)).blob();
    if(!blob.size||blob.size>64*1024*1024||!writer.start(blob.type.split(';')[0]))throw Error();
    started=true;
    for(let i=0;i<blob.size;i+=65536){
      const encoded=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=reject;
        reader.readAsDataURL(blob.slice(i,i+65536));
      });
      if(!writer.append(encoded))throw Error();
    }
    writer.finish(true);
  }catch{
    if(started)writer.finish(false);
    alert('Не удалось сохранить файл. Проверьте свободное место или запишите более короткий ролик.');
  }
});
