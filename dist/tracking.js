// Planar direct registration. A pose maps centred normalised coordinates from
// the original keyframe to the live image. Never accumulate inter-frame drift.
const {abs,min,max,sqrt,floor,round}=Math;
export const identity=()=>[1,0,0,0,1,0,0,0];
export function project(m,x,y){
  x-=.5;y-=.5;
  const z=1+m[6]*x+m[7]*y;
  return [.5+(m[0]*x+m[1]*y+m[2])/z,.5+(m[3]*x+m[4]*y+m[5])/z];
}
export function unproject(m,u,v){
  u-=.5;v-=.5;
  const a=m[0]-u*m[6],b=m[1]-u*m[7],c=u-m[2];
  const d=m[3]-v*m[6],e=m[4]-v*m[7],f=v-m[5],det=a*e-b*d;
  return [.5+(c*e-b*f)/det,.5+(a*f-d*c)/det];
}
export function plausible(m){
  if(!m.every(Number.isFinite))return false;
  const [a,b,c,d,e,f,g,h]=m,det=a*e-b*d;
  return a>.36&&e>.36&&a<2.1&&e<2.1&&abs(b)<1.55&&abs(d)<1.55&&
    det>.22&&det<4&&abs(g)+abs(h)<1.05&&abs(c)<.65&&abs(f)<.65;
}
export function luminance(rgba){
  const y=new Uint8Array(rgba.length/4);
  for(let i=0;i<y.length;i++)y[i]=(rgba[4*i]+2*rgba[4*i+1]+rgba[4*i+2])>>2;
  return y;
}
function pyramid(gray,w,h){
  const out=[{gray,w,h}];
  while(min(w,h)>=42&&out.length<4){
    const W=w>>1,H=h>>1,next=new Uint8Array(W*H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=2*(x+y*w);
      next[x+y*W]=(gray[i]+gray[i+1]+gray[i+w]+gray[i+w+1]+2)>>2;
    }
    out.push({gray:next,w:W,h:H});
    gray=next;w=W;h=H;
  }
  return out;
}
// Use mostly the drawing, plus peripheral paper edges for scale and tilt.
function keypoints({gray:p,w,h},roi){
  const cell=max(1,round(max(w,h)/49)),inside=[],outside=[];
  for(let y=1;y<h-1;y+=cell)for(let x=1;x<w-1;x+=cell){
    let high=36,q;
    for(let v=y;v<min(h-1,y+cell);v++)for(let u=x;u<min(w-1,x+cell);u++){
      const i=v*w+u,dx=(p[i+1]-p[i-1])*.5,dy=(p[i+w]-p[i-w])*.5;
      const power=dx*dx+dy*dy;
      if(power>high){
        high=power;q={x:(u+.5)/w-.5,y:(v+.5)/h-.5,value:p[i],dx,dy,power};
      }
    }
    if(!q)continue;
    const central=q.x+.5>=roi[0]&&q.x+.5<=roi[2]&&q.y+.5>=roi[1]&&q.y+.5<=roi[3];
    (central?inside:outside).push(q);
  }
  const prefer=(a,b)=>b.power-a.power;
  const features=inside.sort(prefer).slice(0,780);
  return {features:features.concat(outside.sort(prefer).slice(0,min(245,round(features.length*.48)))),count:features.length};
}
function sample(p,i,dx,dy,w){
  const a=p[i]+dx*(p[i+1]-p[i]),b=p[i+w]+dx*(p[i+w+1]-p[i+w]);
  return a+dy*(b-a);
}
// Solve the small damped normal equations by Cholesky factorisation.
function solve(A,b,n){
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let s=A[i*8+j];
    for(let k=0;k<j;k++)s-=A[i*8+k]*A[j*8+k];
    if(i===j){if(s<=1e-10)return false;A[i*8+j]=sqrt(s)}
    else A[i*8+j]=s/A[j*8+j];
  }
  for(let i=0;i<n;i++){
    for(let j=0;j<i;j++)b[i]-=A[i*8+j]*b[j];
    b[i]/=A[i*8+i];
  }
  for(let i=n-1;i>=0;i--){
    for(let j=i+1;j<n;j++)b[i]-=A[j*8+i]*b[j];
    b[i]/=A[i*8+i];
  }
  return true;
}
function optimise(ref,level,initial,iterations,stage){
  const {w,h,gray:p}=level,{features}=ref;
  let m=initial.slice();
  const A=new Float64Array(64),b=new Float64Array(8),J=new Float64Array(8);
  const dim=stage>=2?4:stage===1?6:8,limit=stage>1?64:38;
  for(let loop=0;loop<iterations;loop++){
    A.fill(0);b.fill(0);
    let count=0;
    for(const pt of features){
      const {x,y}=pt,k=1/(1+m[6]*x+m[7]*y);
      const u=(m[0]*x+m[1]*y+m[2])*k,v=(m[3]*x+m[4]*y+m[5])*k;
      const X=(u+.5)*w-.5,Y=(v+.5)*h-.5;
      if(X<1||X>=w-2||Y<1||Y>=h-2)continue;
      const i=floor(Y)*w+floor(X),s=X-floor(X),t=Y-floor(Y);
      const f=sample(p,i,s,t,w);
      const dx=(sample(p,i+1,s,t,w)-sample(p,i-1,s,t,w))*.5;
      const dy=(sample(p,i+w,s,t,w)-sample(p,i-w,s,t,w))*.5;
      const residual=pt.value-f;
      count++;
      const gx=(dx*.7+pt.dx*.3)*k*w,gy=(dy*.7+pt.dy*.3)*k*h;
      J[0]=gx;J[1]=gy;
      if(dim===4){
        J[2]=gx*x+gy*y;J[3]=-gx*y*h/w+gy*x*w/h;
      }else{
        J[2]=gx*x;J[3]=gx*y;J[4]=gy*x;J[5]=gy*y;
        J[6]=-(gx*u+gy*v)*x;J[7]=-(gx*u+gy*v)*y;
      }
      const weight=1/(1+(residual/limit)**2);
      for(let j=0;j<dim;j++){
        const a=J[j]*weight;
        b[j]+=a*residual;
        for(let l=0;l<=j;l++)A[j*8+l]+=a*J[l];
      }
    }
    if(count<10)break;
    const damping=(A[0]+A[9])*.000015;
    for(let i=0;i<dim;i++)A[i*8+i]+=damping*(i>=6?9:1);
    if(!solve(A,b,dim))break;
    const next=m.slice();
    next[2]+=b[0];next[5]+=b[1];
    if(dim===4){
      next[0]+=b[2];next[4]+=b[2];next[1]-=b[3]*h/w;next[3]+=b[3]*w/h;
    }else{
      next[0]+=b[2];next[1]+=b[3];next[3]+=b[4];next[4]+=b[5];
      if(dim===8){next[6]+=b[6];next[7]+=b[7]}
    }
    if(!plausible(next))break;
    m=next;
    let size=0;
    for(let i=0;i<dim;i++)size+=abs(b[i])*(i<2?1:i<6?.2:.04);
    if(size*max(w,h)<.032)break;
  }
  return m;
}
// Only the subject can validate a lock. A bare desk must fail even when
// the peripheral features of the scene are still present.
function score(ref,level,m){
  const {w,h,gray:p}=level,{features,count}=ref;
  if(count<10)return 0;
  let agree=0,visible=0,matched=0;
  for(let j=0;j<count;j++){
    const {x,y,dx,dy,power}=features[j],k=1/(1+m[6]*x+m[7]*y);
    const X=((m[0]*x+m[1]*y+m[2])*k+.5)*w-.5,Y=((m[3]*x+m[4]*y+m[5])*k+.5)*h-.5;
    if(X<1||X>=w-2||Y<1||Y>=h-2)continue;
    visible++;
    const i=floor(Y)*w+floor(X),s=X-floor(X),t=Y-floor(Y);
    const gx=(sample(p,i+1,s,t,w)-sample(p,i-1,s,t,w))*.5;
    const gy=(sample(p,i+w,s,t,w)-sample(p,i-w,s,t,w))*.5;
    const ax=gx*m[0]+gy*m[3]*h/w,ay=gx*m[1]*w/h+gy*m[4];
    const alignment=2*(ax*dx+ay*dy)/(ax*ax+ay*ay+power+8);
    if(alignment>.34)matched++;
    agree+=max(-.5,alignment);
  }
  if(visible<count*.38||matched<count*.24)return 0;
  return (agree*.72+matched*.28)/visible*min(1,visible/(count*.7));
}
function locate(ref,level,last){
  let best=last,bestScore=score(ref,level,last);
  const start=identity();
  for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++){
    start[2]=i*1.5/level.w;start[5]=j*1.5/level.h;
    const s=score(ref,level,start);
    if(s>bestScore){bestScore=s;best=start.slice()}
  }
  return best;
}
export function createTracker(frame,w,h,roi=[0,0,1,1]){
  const ref=pyramid(frame,w,h).map(level=>keypoints(level,roi));
  let pose=identity(),misses=0;
  function update(gray){
    const levels=pyramid(gray,w,h);
    const top=levels.length-1;
    let m=pose;
    if(misses>=2){
      const coarse=ref[top].count>=12?top:max(0,top-1);
      m=locate(ref[coarse],levels[coarse],pose);
    }
    for(let j=top;j>=0;j--){
      if(ref[j].count<10)continue;
      m=optimise(ref[j],levels[j],m,j===top?8:5,j);
    }
    const quality=score(ref[0],levels[0],m);
    if(quality>=(misses>1?.50:.37)&&plausible(m)){
      pose=m;misses=0;
    }else misses++;
    return {pose,quality,tracked:!misses,misses};
  }
  return {update,ready:ref[0].count>=15};
}

// Small independent shifts are possible for separate pieces of paper. Keep
// the common plane for walking, but refine where to cover each original.
// Fit translation only, using both the ink edge and the paper beside it.
export function patchAlignment(reference,w,h,bounds){
  const [l,t,r,b]=bounds;
  const samples=[];
  const step=max(1,round(max((r-l)*w,(b-t)*h)/44));
  for(let y=max(2,floor(t*h)-2);y<min(h-2,b*h+2);y+=step){
    for(let x=max(2,floor(l*w)-2);x<min(w-2,r*w+2);x+=step){
      const i=x+y*w;
      const gx=reference[i+1]-reference[i-1],gy=reference[i+w]-reference[i-w];
      if(abs(gx)+abs(gy)<32)continue;
      samples.push({x,y,value:reference[i],dx:abs(gx)>abs(gy)?1:0});
    }
  }
  const points=[];
  for(let k=0;k<samples.length;k+=max(1,samples.length/42)){
    const {x,y,dx}=samples[floor(k)];
    for(const d of [-2,0,2]){
      const u=x+d*dx,v=y+d*(1-dx);
      points.push({x:(u+.5)/w,y:(v+.5)/h,value:reference[u+v*w]});
    }
  }
  return (pose,frame)=>{
    if(points.length<15)return [0,0];
    const valid=[];
    const radius=7;
    for(const p of points){
      const [u,v]=project(pose,p.x,p.y);
      const x=floor(u*w),y=floor(v*h);
      if(x>=radius&&x<w-radius&&y>=radius&&y<h-radius)valid.push({i:y*w+x,value:p.value});
    }
    if(valid.length<15)return [0,0];
    const cost=(offset,limit=Infinity)=>{
      let sum=0;
      for(const {i,value} of valid){
        sum+=min(90,abs(value-frame[i+offset]));
        if(sum>=limit)return sum;
      }
      return sum;
    };
    const original=cost(0);
    if(original<valid.length*12)return [0,0];
    let best=original,ox=0,oy=0;
    for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
      const penalty=valid.length*.42*(abs(x)+abs(y));
      const loss=cost(y*w+x,best-penalty)+penalty;
      if(loss<best){best=loss;ox=x;oy=y}
    }
    return best<original*.66&&best<valid.length*25?[ox/w,oy/h]:[0,0];
  };
}
