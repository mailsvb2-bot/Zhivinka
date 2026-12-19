export const worlds={
 plain:['Без эффектов','#c5eafb','#fff5d5',''],
 space:['Космос','#171044','#564099','🪐'],
 sea:['Океан','#2fcaeb','#175598','🐠'],
 snow:['Зима','#96c7f5','#f5fbff','❄'],
 garden:['Джунгли','#90e3c2','#3b956a','🌿'],
 castle:['Сказка','#a687f9','#ffbfc7','🏰'],
 moon:['Ночь','#1f2456','#655ca0','🌙'],
 sunny:['Солнце','#95dafa','#ffe297','☀️'],
 storm:['Ливень','#8995c8','#5f6996','☁️']
};
const {sin,cos,min,PI}=Math;
export function sky(c,w,h,t,key,solid=false){
  if(key==='plain'&&!solid)return;
  const [,top,bottom,icon]=worlds[key],unit=min(w,h);
  c.save();
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,top);g.addColorStop(1,bottom);
  c.globalAlpha=solid?1:key==='moon'?.65:.42;c.fillStyle=g;c.fillRect(0,0,w,h);
  c.globalAlpha=.88;
  const sea=key==='sea',forest=key==='garden',night=key==='moon'||key==='space',rain=key==='storm';
  if(solid||sea||forest||key==='snow'||key==='castle'){
    for(let i=0;i<3;i++){
      c.fillStyle=sea?'#19379447':night?'#19115352':forest?'#065f4144':key==='snow'?'#fffe':'#fff6';
      c.beginPath();c.moveTo(0,h);
      for(let j=0;j<=32;j++)c.lineTo(w*j/32,h*(.78+.086*i+.06*sin(j*.19+i*3+t*.3)));
      c.lineTo(w,h);c.fill();
    }
  }
  if(key!=='plain'){
    const size=unit*(key==='castle'?.23:.14);
    c.font=size+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
    if(sea){
      for(let j=0;j<4;j++)c.fillText(icon,w*(1.15-(t*.048+.3*j)%1.3),h*(.27+j*.16+.043*sin(t+j)));
    }else if(forest){
      for(let i=0;i<12;i++)c.fillText(icon,i%2?w*.97:w*.03,h*(.05+.175*(i>>1)+.022*cos(i+t)));
    }else c.fillText(icon,w*(.72+.05*cos(t*.3)),h*((key==='castle'?.75:.22)+.014*sin(t)));
    c.lineWidth=unit*.004;
    for(let i=1;i<=53;i++){
      const radius=unit*(.003+.002*(i%4));
      const x=w*((i*.618+.027*sin(i+t*(rain?2:.62))+1)%1);
      const y=h*((i*.414+t*(rain?.54:sea?-.064:night?0:.05)+1e3)%1);
      c.globalAlpha=.56+.35*sin(i+t*2);
      c.fillStyle=night||forest?'#ffed93':'white';c.strokeStyle='#e3faff';
      c.beginPath();
      if(rain){c.moveTo(x,y);c.lineTo(x-unit*.015,y+unit*.055);c.stroke()}
      else if(night&&i%3===0){c.fillRect(x-radius*2,y-radius*.5,4*radius,radius);c.fillRect(x-radius*.5,y-radius*2,radius,radius*4)}
      else{c.arc(x,y,radius*(sea?3:1),0,2*PI);if(sea)c.stroke();else c.fill()}
    }
  }
  c.restore();
}
export function decorate(c,a,hero,t,friend){
  const {x,y,w,h}=a.screen;
  const size=Math.max(24,Math.min(w,h)*.54);
  c.save();c.textAlign='center';c.textBaseline='middle';
  c.font=size+'px sans-serif';
  if(hero.hat)c.fillText(hero.hat,x,y-h*.5);
  if(friend)c.fillText('💕',x+w*.48,y-h*.49+.08*h*sin(t*4));
  if(hero.style==='fly'){
    for(const dir of [-1,1]){
      c.save();c.translate(x+dir*w*.44,y);c.scale(dir,1);c.rotate(-.5+.45*sin(t*10));
      c.fillStyle='#fffb';c.strokeStyle='#b595ed';c.lineWidth=2;
      for(let i=0;i<3;i++){c.beginPath();c.ellipse(w*.18,0,w*.26,h*.076,0,0,2*PI);c.fill();c.stroke();c.rotate(.4)}
      c.restore();
    }
  }
  if(hero.style==='drive'){
    for(const side of [-1,1]){
      c.fillStyle='#413352';c.beginPath();c.arc(x+w*.29*side,y+h*.45,size*.29,0,2*PI);c.fill();
      c.fillStyle='#f9ecbb';c.beginPath();c.arc(x+w*.29*side,y+h*.45,size*.14,0,2*PI);c.fill();
    }
  }
  if(hero.name){
    const fs=Math.min(24,Math.max(14,size*.36));
    c.font='900 '+fs+'px Nunito, sans-serif';c.lineWidth=5;c.strokeStyle='#fff';c.fillStyle='#482570';
    c.strokeText(hero.name,x,y+h*.55+fs*.6,3*w);c.fillText(hero.name,x,y+h*.55+fs*.6,3*w);
  }
  c.restore();
}

export function propImage(c,img,x,y,size){
  const k=size/Math.max(img.width,img.height),w=img.width*k,h=img.height*k;
  c.drawImage(img,x-w/2,y-h/2,w,h);
}

export function scenery(c,d,w,h,t){
  const unit=Math.min(w,h);
  if(d.landscape){
    const pic=d.landscape;
    const scale=Math.min(w*.96/pic.width,h*.82/pic.height);
    const pw=pic.width*scale,ph=pic.height*scale;
    c.save();c.globalAlpha=.87;c.drawImage(pic,(w-pw)/2,h*.94-ph,pw,ph);c.restore();
  }
  if(d.weather)propImage(c,d.weather,w*.32,h*.21+unit*.035*Math.sin(t),unit*.2);
  if(d.house)propImage(c,d.house,w*.5,h*.68,unit*.38);
}
export function paintProps(c,d,w,h,layers){
  const unit=Math.min(w,h);
  for(const {p,a} of layers){
    const hero=d.items[p.id],s=a.screen;
    if(hero.ride&&hero.style==='drive')propImage(c,hero.ride,s.x,s.y+s.h*.27,s.w*1.52);
    if(hero.lift&&hero.style==='fly'){
      const x=s.x+s.w*.46,y=Math.max(unit*.1,s.y-s.h*.91);
      c.save();c.strokeStyle='#694380';c.lineWidth=2;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(x,y);c.stroke();c.restore();
      propImage(c,hero.lift,x,y,unit*.16);
    }
  }
}
