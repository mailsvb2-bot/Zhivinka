// Take a synchronous copy of the last composited frame. Display and download
// it even if the device has no File constructor or native share UI.
export function snapshot(canvas){
  const url=canvas.toDataURL('image/jpeg',.94);
  if(!url.startsWith('data:image/'))throw Error('Empty picture');
  return url;
}
export function shareFile(url){
  const [header,data]=url.split(',');
  const type=header.slice(5,header.indexOf(';'));
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  return new File([bytes],type==='image/png'?'zhivinka.png':'zhivinka.jpg',{type});
}
export function postcard(card){
  const image=card.querySelector('img'),save=card.querySelector('a');
  const share=card.querySelector('#shareSnapshot');
  let file,url;
  function clear(){
    if(url)URL.revokeObjectURL(url);
    file=url=null;share.hidden=true;
    image.removeAttribute('src');save.removeAttribute('href');
  }
  card.onclose=()=>{if(!card.open)clear()};
  share.onclick=async()=>{
    try{await navigator.share({files:[file]})}
    catch(e){if(e.name!=='AbortError')share.hidden=true}
  };
  return canvas=>{
    clear();
    const data=snapshot(canvas);
    image.src=save.href=data;
    card.showModal();
    try{
      file=shareFile(data);
      url=URL.createObjectURL(file);save.href=url;save.download=file.name;
      share.hidden=!navigator.share||!navigator.canShare?.({files:[file]});
    }catch{share.hidden=true}
  };
}
