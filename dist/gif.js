// Fixed palette for the whole loop prevents background colours flashing.
function palette(frame){
  const hist=new Uint32Array(32768),bins=[];
  for(let i=0;i<frame.length;i+=4){
    const key=((frame[i]>>3)<<10)|((frame[i+1]>>3)<<5)|(frame[i+2]>>3);
    hist[key]++;
  }
  for(let k=0;k<hist.length;k++)if(hist[k])bins.push([k>>10,k>>5&31,k&31,Math.sqrt(hist[k])]);
  function box(items){
    const lo=[32,32,32],hi=[0,0,0];
    let weight=0;
    for(const c of items){
      weight+=c[3];
      for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],c[d]);hi[d]=Math.max(hi[d],c[d])}
    }
    const ranges=hi.map((n,i)=>n-lo[i]),width=Math.max(...ranges);
    return {items,weight,dim:ranges.indexOf(width),score:width*weight};
  }
  const boxes=[box(bins)];
  while(boxes.length<256){
    let idx=0;
    for(let i=1;i<boxes.length;i++)if(boxes[i].score>boxes[idx].score)idx=i;
    const {items,weight,dim,score}=boxes[idx];
    if(!score)break;
    items.sort((a,b)=>a[dim]-b[dim]);
    let split=0,sum=0;
    while(sum<weight*.5 && split<items.length-1)sum+=items[split++][3];
    boxes[idx]=box(items.slice(0,split));boxes.push(box(items.slice(split)));
  }
  const rgb=new Uint8Array(768);
  boxes.forEach(({items,weight},i)=>{
    for(let j=0;j<3;j++)rgb[3*i+j]=Math.min(255,Math.round(items.reduce((s,c)=>s+c[j]*c[3],0)/weight*8+4));
  });
  const lut=new Uint8Array(32768);
  for(let k=0;k<lut.length;k++){
    const r=(k>>10)*8+4,g=(k>>5&31)*8+4,b=(k&31)*8+4;
    let dist=Infinity;
    for(let j=0;j<boxes.length;j++){
      const d=(rgb[j*3]-r)**2+(rgb[j*3+1]-g)**2+(rgb[j*3+2]-b)**2;
      if(d<dist){dist=d;lut[k]=j;if(!d)break}
    }
  }
  return {rgb,lut};
}
function lzw(pixels,lut){
  const bytes=[],dict=new Map();
  let bits=9,free=258,acc=0,size=0;
  function code(num){
    acc|=num<<size;size+=bits;
    while(size>=8){bytes.push(acc&255);size-=8;acc>>>=8}
  }
  const at=i=>lut[((pixels[i]>>3)<<10)|((pixels[i+1]>>3)<<5)|(pixels[i+2]>>3)];
  code(256);
  let prefix=at(0);
  for(let i=4;i<pixels.length;i+=4){
    const c=at(i),key=prefix*256+c;
    const val=dict.get(key);
    if(val!==undefined){prefix=val;continue}
    code(prefix);
    if(free===1<<bits&&bits<12)bits++;
    if(free===4096){
      code(256);dict.clear();free=258;bits=9;
    }else dict.set(key,free++);
    prefix=c;
  }
  code(prefix);
  if(free===1<<bits&&bits<12)bits++;
  code(257);if(size)bytes.push(acc&255);
  const out=[];
  for(let i=0;i<bytes.length;i+=255)out.push(Math.min(255,bytes.length-i),...bytes.slice(i,i+255));
  out.push(0);
  return new Uint8Array(out);
}
export function encoder(w,h){
  const parts=[];
  let colors;
  const bytes=(...values)=>parts.push(new Uint8Array(values));
  const size=()=>bytes(w,w>>8,h,h>>8);
  return {
    add(pixels,delay=8){
      if(!colors){
        colors=palette(pixels);
        parts.push('GIF89a');size();bytes(247,0,0);parts.push(colors.rgb);
        bytes(33,255,11);parts.push('NETSCAPE2.0');bytes(3,1,0,0,0);
      }
      bytes(33,249,4,4,delay,delay>>8,0,0);
      bytes(44,0,0,0,0);size();bytes(0,8);parts.push(lzw(pixels,colors.lut));
    },
    finish(){bytes(59);return new Blob(parts,{type:'image/gif'})}
  };
}
