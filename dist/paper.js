// Inputs are opaque, oriented RGBA photos. No camera, browser or network dependencies.
const {min,max,abs,round,ceil,floor,hypot}=Math;
export const clamp=(n,lo,hi)=>min(hi,max(lo,n));
export function framing(vw,vh,cw,ch,fx=0,fy=0,fw=cw,fh=ch){
  const k=min(vw/cw,vh/ch);
  return [(vw-cw*k)*.5+fx*k,(vh-ch*k)*.5+fy*k,fw*k,fh*k];
}
export function steadyFrame(rgba,last){
  let paper=0,marks=0,center=0,delta=0,bright=0;
  const n=rgba.length>>2;
  for(let i=0;i<n;i++){
    const j=i*4, r=rgba[j],g=rgba[j+1],b=rgba[j+2],l=(r+2*g+b)*.25;
    if(l>143 && max(r,g,b)-min(r,g,b)<43) paper++;
    if(l<128 || max(r,g,b)-min(r,g,b)>52){
      marks++;
      if(i>n*.18&&i<n*.82 && i%64>11 && i%64<53)center++;
    }
    bright+=l;
    if(last)delta+=abs(l-(last[j]+2*last[j+1]+last[j+2])*.25);
  }
  if(bright/n<104)return 'dark';
  if(paper<n*.46||marks<n*.009||center<n*.005||marks>n*.52)return 'aim';
  return last&&delta/n<6.2?'steady':'moving';
}

// Estimate the smooth illumination of the paper. Dark fills are not used as
// background, even when they take up an entire tile.
function ink(data,w,h){
  const n=w*h, gray=new Uint8Array(n), hist=new Uint32Array(256);
  const a=new Uint8Array(n);
  for(let i=0,k=0;i<n;i++,k+=4){
    const l=gray[i]=(data[k]+2*data[k+1]+data[k+2])>>2;
    hist[l]++;
  }
  let light=255,total=0;
  while(light>0 && (total+=hist[light])<n*.14)light--;
  if(light<74)return a;
  // A warm lamp can tint a whole sheet. Measure chroma relative to the
  // highlights before testing any pixel for marker or pencil colour.
  let rg=0,bg=0,seen=0;
  for(let i=0;i<n;i+=3)if(gray[i]>=light-6){
    const j=i*4;
    rg+=data[j]-data[j+1];bg+=data[j+2]-data[j+1];seen++;
  }
  rg=clamp(rg/max(seen,1),-45,45);bg=clamp(bg/max(seen,1),-55,55);
  const step=max(14,round(min(w,h)/9)),nx=ceil(w/step)+1,ny=ceil(h/step)+1;
  const surface=new Float32Array(nx*ny);
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    hist.fill(0);total=0;
    for(let v=max(0,(y-1)*step);v<min(h,(y+1)*step);v+=2){
      for(let u=max(0,(x-1)*step);u<min(w,(x+1)*step);u+=2){
        hist[gray[v*w+u]]++;total++;
      }
    }
    let top=255,count=0;
    while(top>0 && (count+=hist[top])<total*.19)top--;
    surface[y*nx+x]=max(top,light-47);
  }
  for(let y=0;y<h;y++){
    const ty=y/step, j=floor(ty), v=ty-j;
    for(let x=0;x<w;x++){
      const tx=x/step,i=floor(tx),u=tx-i,k=j*nx+i;
      const base=(1-v)*(surface[k]*(1-u)+surface[k+1]*u)+v*(surface[k+nx]*(1-u)+surface[k+nx+1]*u);
      const q=y*w+x,o=q*4;
      const r=data[o]-rg,g=data[o+1],b=data[o+2]-bg,sat=max(r,g,b)-min(r,g,b);
      const darkness=base-gray[q];
      if(darkness>27||sat>44||darkness+sat*.6>35)a[q]=1;
    }
  }
  return a;
}
function grow(mask,w,h,d){
  const out=new Uint8Array(mask.length);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    if(mask[i]||(x>=d&&mask[i-d])||(x+d<w&&mask[i+d])||mask[i-w*d]||mask[i+w*d])out[i]=1;
  }
  return out;
}
// Connect broken outlines, label groups, reject the desk touching the outer
// frame and rank by ink area and distance from the optical centre.
function components(binary,w,h,manual){
  let mask=grow(binary,w,h,1);
  if(min(w,h)>340)mask=grow(mask,w,h,1);
  const n=mask.length, labels=new Int32Array(n), queue=new Int32Array(n), list=[];
  let id=0, end=0;
  function enqueue(p){
    if(mask[p]&&!labels[p]){queue[end++]=p;labels[p]=id}
  }
  for(let start=0;start<n;start++){
    if(!mask[start]||labels[start])continue;
    id++;end=0;enqueue(start);
    let l=w,r=0,t=h,b=0,area=0,border=0;
    for(let j=0;j<end;j++){
      const p=queue[j],x=p%w,y=(p-x)/w;
      l=min(l,x);r=max(r,x);t=min(t,y);b=max(b,y);
      area+=binary[p];
      if(x===0||x===w-1||y===0||y===h-1)border++;
      if(x>0)enqueue(p-1);
      if(x<w-1)enqueue(p+1);
      if(y>0)enqueue(p-w);
      if(y<h-1)enqueue(p+w);
    }
    if(area<max(3,n*.000014)||(!manual&&border>max(5,min(w,h)*.037))||area>n*.87)continue;
    const dist=hypot((l+r-w)/w,(t+b-h)/h);
    list.push({id,l,r,t,b,area,score:area/(1+dist*dist*4)});
  }
  return {list,labels};
}

// Build a silhouette in the local bounds of a group. Flooding from its
// outside keeps the white interior, pupils and other marks inside the drawing.
function silhouette(labels,w,parts){
  let l=w,r=0,t=labels.length/w,b=0;
  const ids=new Set();
  for(const item of parts){
    ids.add(item.id);
    l=min(l,item.l);r=max(r,item.r);t=min(t,item.t);b=max(b,item.b);
  }
  const width=r-l+1,height=b-t+1,n=width*height;
  const mask=new Uint8Array(n),queue=new Int32Array(n);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    mask[y*width+x]=Number(ids.has(labels[(t+y)*w+l+x]));
  }
  let end=0;
  function flood(i){if(!mask[i]){mask[i]=2;queue[end++]=i}}
  for(let x=0;x<width;x++){flood(x);flood(n-width+x)}
  for(let y=0;y<height;y++){flood(y*width);flood(y*width+width-1)}
  for(let j=0;j<end;j++){
    const p=queue[j],x=p%width;
    if(x>0)flood(p-1);
    if(x<width-1)flood(p+1);
    if(p>=width)flood(p-width);
    if(p<n-width)flood(p+width);
  }
  for(let i=0;i<n;i++)mask[i]=Number(mask[i]!==2);
  return {mask,l,t,width,height};
}

// Join small detached details to the closest outline. A neighbouring object
// of similar size remains independent, even when both fit inside one box.
function groups(binary,w,h,manual){
  const {list,labels}=components(binary,w,h,manual);
  if(!list.length)return [];
  if(manual){
    const parts=list.filter(i=>i.area>=5);
    return parts.length?[silhouette(labels,w,parts)]:[];
  }
  const side=min(w,h),minimum=max(8,w*h*.00016);
  const large=list.filter(i=>i.area>=minimum&&max(i.r-i.l,i.b-i.t)>=side*.033)
    .sort((a,b)=>(b.r-b.l)*(b.b-b.t)-(a.r-a.l)*(a.b-a.t));
  const taken=new Set(),out=[];
  for(const main of large){
    if(taken.has(main.id))continue;
    const {l,t,r,b}=main;
    const extent=max(r-l,b-t);
    const near=clamp(extent*.085,side*.012,side*.057);
    const parts=[main];
    taken.add(main.id);
    for(const i of list){
      if(taken.has(i.id)||i.area<max(4,main.area*.0007))continue;
      const dx=max(0,l-i.r,i.l-r),dy=max(0,t-i.b,i.t-b);
      if(hypot(dx,dy)>near)continue;
      const small=max(i.r-i.l,i.b-i.t)<extent*.16;
      if(!small||i.area>main.area*.24)continue;
      // Do not absorb a decoration in the empty corner of an L-shaped figure.
      let close=false;
      for(let y=max(t,ceil(i.t-near));y<=min(b,floor(i.b+near))&&!close;y++){
        for(let x=max(l,ceil(i.l-near));x<=min(r,floor(i.r+near));x++){
          if(labels[y*w+x]!==main.id)continue;
          if(hypot(max(0,i.l-x,x-i.r),max(0,i.t-y,y-i.b))<=near){close=true;break}
        }
      }
      if(close){taken.add(i.id);parts.push(i)}
    }
    const shape=silhouette(labels,w,parts);
    let count=0;
    for(let y=0;y<shape.height;y++)for(let x=0;x<shape.width;x++){
      if(!shape.mask[y*shape.width+x])continue;
      count++;
      const id=labels[(y+shape.t)*w+x+shape.l];
      if(id)taken.add(id);
    }
    if(count<w*h*.935)out.push({...shape,score:main.score});
  }
  return out.sort((a,b)=>b.score-a.score);
}

// Reconstruct the unmarked paper with a push-pull pyramid. Missing pixels
// inherit the local light and shadow of neighbouring unmarked areas.
export function restore(data,w,h){
  if(w===1&&h===1){
    if(!data[3])data.set([248,246,241,255]);
    return;
  }
  const W=ceil(w/2),H=ceil(h/2),small=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
    let r=0,g=0,b=0,count=0;
    for(let v=y;v<min(h,y+2);v++)for(let u=x;u<min(w,x+2);u++){
      let i=4*(u+v*w);
      if(data[i+3]){r+=data[i];g+=data[i+1];b+=data[i+2];count++}
    }
    if(count){
      let j=2*(x+y*W);
      small[j]=r/count;small[j+1]=g/count;small[j+2]=b/count;small[j+3]=255;
    }
  }
  restore(small,W,H);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const o=(y*w+x)*4;
    if(data[o+3])continue;
    const ix=x>>1,iy=y>>1,i=(iy*W+ix)*4;
    const a=4*(clamp(ix+(x%2?1:-1),0,W-1)-ix);
    const b=4*W*(clamp(iy+(y%2?1:-1),0,H-1)-iy);
    for(let k=0;k<3;k++)data[o+k]=(small[i+k]*9+small[i+a+k]*3+small[i+b+k]*3+small[i+a+b+k])/16;
    data[o+3]=255;
  }
}
// Each object owns only its sprite. The whole cast shares one clean plate.
export function splitDrawing(photo,rect,single=false){
  const {width:W,height:H,data:original}=photo;
  const [left,top,right,bottom]=rect||[0,0,W,H];
  const w=right-left,h=bottom-top;
  if(w<12||h<12)return null;
  let data=original;
  if(rect){
    data=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++){
      const start=((y+top)*W+left)*4;
      data.set(original.subarray(start,start+w*4),y*w*4);
    }
  }
  const marks=ink(data,w,h);
  const found=groups(marks,w,h,!!rect);
  if(!found.length)return null;
  const background=original.slice(),all=new Uint8Array(w*h),items=[];
  for(const {l,t,width,height,mask} of found){
    const pixels=new Uint8ClampedArray(width*height*4),strokes=new Uint8Array(width*height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const j=y*width+x,p=(t+y)*w+l+x;
      if(!mask[j])continue;
      // Preserve the locally corrected stroke map for classification. White
      // paper inside the outline still belongs to the animated sprite.
      all[p]=1;strokes[j]=marks[p];
      pixels[j*4]=data[p*4];pixels[j*4+1]=data[p*4+1];pixels[j*4+2]=data[p*4+2];
      pixels[j*4+3]=marks[p]||mask[j+1]&&mask[j-1]&&mask[j+width]&&mask[j-width]?255:89;
    }
    items.push({width,height,x:left+l,y:top+t,pixels,strokes});
    if(single)break;
  }
  const erase=grow(all,w,h,1);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(erase[y*w+x])background[((y+top)*W+x+left)*4+3]=0;
  }
  restore(background,W,H);
  return {photo,items,background,hidden:new Set()};
}

// Single-subject editing preserves the rest of the original photograph.
export function cutout(photo,rect){
  const drawing=splitDrawing(photo,rect,true);
  return drawing?{...drawing.items[0],background:drawing.background}:null;
}
