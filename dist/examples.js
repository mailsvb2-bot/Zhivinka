import {parts} from './art.js';

const images = {};
for(const name of Object.keys(parts)){
  const img = new Image();
  img.src='art/'+name+'.webp';
  images[name]=img;
}
const {sin,cos,PI}=Math;
export function drawExample(canvas,index,t,boost,alone=false){
  const c=canvas.getContext('2d');
  const w=canvas.width, h=canvas.height;
  c.setTransform(w/800,0,0,h/440,0,0);
  c.clearRect(0,0,800,440);
  const piece=(key,x,y,r=0,s=1,sy=s)=>{
    let img=images[key];
    if(!img.naturalWidth)return;
    c.save();c.translate(x,y);c.rotate(r);c.scale(s,sy);
    c.drawImage(img,...parts[key]);c.restore();
  };
  const accent=(x,y,r,s,col)=>{
    c.save();c.translate(x,y);c.rotate(r);c.scale(s,s);
    c.strokeStyle=col;c.lineWidth=6;c.lineCap='round';
    c.beginPath();c.moveTo(6,-16);c.lineTo(22,-30);c.moveTo(12,2);c.lineTo(39,-3);
    c.moveTo(4,17);c.lineTo(24,25);c.stroke();c.restore();
  };
  const wave=sin(3*t),bounce=Math.max(0,1-((t*1.04%1-.5)*2.36)**2);
  if(index!==2){
    if(!alone){
    piece('cloud',192+sin(t*.7)*9,145,-.06,.58);
    piece('cloud',651+cos(t*.6)*13,106,.05,.79);
    piece('sun',104,85,.15*wave,.9);
    piece('grass',400,375,0,1.04,.91);
    piece('daisy',115,326,.08+.08*wave,.39);
    piece('bloom',675,320,.1*wave,.45);
    piece('daisy',623,351,-.21+.06*wave,.26);
    piece('heart',556,83+6*wave,.27,.54+.05*wave);
    piece('star',214,265+cos(t*3)*6,-.26,.36+.025*wave);
    piece('star',628,206+wave*5,.25,.27);
    c.save();c.translate(400,378);c.scale(1-bounce*.23,1);c.fillStyle='#61892136';
    c.beginPath();c.ellipse(0,0,90,10,0,0,2*PI);c.fill();c.restore();
    }
    c.save();
    const jump=37*bounce+38*boost;
    c.translate(398+9*wave,272-jump);
    c.rotate(.056*wave-.09*boost);
    const stretch=.96+.045*bounce;
    c.scale(1.02-.045*bounce,stretch);
    if(index===0){
      piece('kit-tail',50,32,-.69+.22*sin(5*t),1.08);
      piece('kit-leg',-36,53,2.1+.36*wave+.28*bounce,.96);
      piece('kit-leg',36,53,1.11+.32*wave-.38*bounce,.97);
      piece('kit-arm',-52,3,PI+.12+.38*wave,1.15);
      piece('kit-arm',52,2,-.18-.39*cos(5*t),1.13);
      piece('kit-body',0,1);
      c.save();c.translate(-2,-88);c.rotate(-.07+.088*sin(3*t+.4));
      piece('kit-face',0,0);
      piece('kit-eyes',0,2,0,1,1-.94*Math.max(0,1-Math.abs(t%3.55-3.1)*12));
      c.restore();
      if(!alone)accent(-148,-55,-2.62,.75+.08*wave,'#ffb11a');
      if(!alone)accent(143,-78,-.54,.8+.08*wave,'#ffb11a');
    }else{
      piece('rex-tail',-47,5,.36*wave,-1.16,1.08);
      piece('rex-leg',-33,57,2.12+.55*wave);
      piece('rex-leg',36,57,.83+.53*wave);
      piece('rex-body',0,-2);
      piece('rex-leg',-46,-9,PI+.22-.48*wave,.82);
      piece('rex-leg',49,-4,-.23+.46*wave,.75);
      piece('rex-head',-15,-108,.14*wave,1.13);
      accent(137,-55,-.4,.7,'#ac78ed');
    }
    c.restore();
  }else{
    for(let i=0;i<8;i++){
      const side=i%2?1:-1;
      piece('star',400+side*(166+65*(i%3)),(i*129+t*39)%510-35,sin(t+i),.19+.23*Math.abs(sin(i)));
    }
    piece('cloud',122+wave*9,258,-.08);
    piece('cloud',645+wave*6,347,.04,.68);
    piece('cloud',572+wave*10,74,-.08,.57);
    c.save();c.translate(400+sin(t*1.8)*60,199+wave*14-boost*46);
    c.rotate(cos(t*1.8)*.29+.18);
    piece('fire',0,104,.06*wave,.92,.78+.17*sin(24*t)+.18*boost);
    piece('rocket',0,0);
    c.restore();
  }
}
