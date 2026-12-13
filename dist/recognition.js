import {model} from './model.js';

// Pool alpha coverage, discarding the white paper inside photographed outlines.
// The model only sees a normalised 16×16 shape and its aspect ratio.
function describe({pixels,width:w,height:h,toy}){
  if(!pixels||w<8||h<8||pixels.length!==4*w*h)return null;
  let l=w,r=-1,t=h,b=-1;
  const mask=new Uint8Array(w*h);
  for(let i=0;i<mask.length;i++){
    const p=4*i;
    if(pixels[p+3]<100)continue;
    if(!toy&&Math.min(pixels[p],pixels[p+1],pixels[p+2])>218)continue;
    mask[i]=1;
    const x=i%w,y=Math.floor(i/w);
    if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
  }
  const W=r-l+1,H=b-t+1;
  if(W<7||H<7)return null;
  const grid=[];
  for(let v=0;v<16;v++)for(let u=0;u<16;u++){
    const x0=l+Math.floor(u*W/16),x1=l+Math.ceil((u+1)*W/16);
    const y0=t+Math.floor(v*H/16),y1=t+Math.ceil((v+1)*H/16);
    let sum=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)sum+=mask[y*w+x];
    grid.push(sum/((x1-x0)*(y1-y0)));
  }
  const peak=Math.max(.12,grid.slice().sort((a,b)=>b-a).slice(0,16).reduce((a,b)=>a+b,0)/16);
  return [...grid.map(n=>Math.min(1,n/peak)),Math.max(-3.2,Math.min(3.2,2*Math.log(W/H)))];
}
function predict(input){
  let a=input;
  for(const [i,[scale,weights]] of model.layers.entries()){
    const out=[];
    for(let k=0;k<weights.length;){
      let sum=0;
      for(let j=0;j<a.length;j++)sum+=weights[k++]*a[j];
      sum=(sum+weights[k++])*scale;
      out.push(i===model.layers.length-1?sum:Math.max(0,sum));
    }
    a=out;
  }
  const max=Math.max(...a),score=1/a.reduce((s,n)=>s+Math.exp(n-max),0);
  return {role:model.roles[a.indexOf(max)],score};
}

const key='zhivinka.shapes.v1';
function distance(a,b){
  let err=0;
  for(let i=0;i<a.length;i++)err+=(a[i]-b[i])**2;
  return err/256;
}
// One entry per near-identical example. Only a deliberate confirmation
// with opt-in writes anything. Older examples expire when the limit is reached.
export function recognizer(storage=()=>window.localStorage){
  function read(){
    try{
      const data=JSON.parse(storage().getItem(key));
      if(!Array.isArray(data))return [];
      return data.slice(-32).filter(row=>model.roles.includes(row?.role)&&Array.isArray(row.grid)&&
        row.grid.length===257&&row.grid.every(Number.isFinite));
    }catch{return []}
  }
  return {
    get count(){return read().length},
    clear(){try{storage().removeItem(key);return true}catch{return false}},
    learn(sample,role){
      if(!sample.grid||!model.roles.includes(role))return false;
      const rows=read().filter(row=>distance(row.grid,sample.grid)>.008);
      rows.push({role,grid:sample.grid.map(n=>Math.round(n*31)/31)});
      try{storage().setItem(key,JSON.stringify(rows.slice(-32)));return true}catch{return false}
    },
    guess(item){
      const grid=describe(item);
      if(!grid)return {role:null,grid};
      let best=.032,match;
      for(const row of read()){
        const delta=distance(row.grid,grid);
        if(delta<=best){match=row.role;best=delta}
      }
      if(match)return {role:match,personal:true,grid};
      // Photographic toy silhouettes and lines are outside the training set.
      if(item.toy||Math.abs(grid[256])>2.65)return {role:null,grid};
      const {role,score}=predict(grid);
      return {role:score>=.86&&role!=='friend'?role:null,grid};
    }
  };
}
export function defaultMotion(role,personal=false){
  if(role==='car')return 'drive';
  if(role==='fish')return 'swim';
  if(personal&&['sunny','storm','balloon'].includes(role))return 'fly';
  return 'walk';
}
