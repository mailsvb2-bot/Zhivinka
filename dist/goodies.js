import {propImage} from './worlds.js';
import {paints,rhythm} from './quests.js';
const {cos,sin,PI,min,max}=Math;
const tau=2*PI;
const colors=[
  ['#ffd4e9','#ff548f','#cc1c6b'],['#bdefff','#419cf9','#1955cf'],
  ['#bdfff3','#17d3ba','#028486'],['#f5cbff','#b774ff','#7a39c5']
];
function oval(c,x,y,rx,ry,fill,angle=0){
  c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fillStyle=fill;c.fill();
}
function shine(c,x,y,w,h,angle=0){
  oval(c,x,y,w,h,'#ffffffcd',angle);
}
function star(c){
  c.beginPath();
  for(let i=0;i<10;i++){
    const a=PI*i/5-PI*.5,r=i%2?.54:1;
    c.lineTo(cos(a)*r,sin(a)*r);
  }
  c.closePath();
  const g=c.createLinearGradient(0,-.8,0,.8);
  g.addColorStop(0,'#fff797');g.addColorStop(.52,'#ffde25');g.addColorStop(1,'#ff9918');
  c.lineWidth=.21;c.strokeStyle='#fff9dc';c.stroke();
  c.lineWidth=.094;c.strokeStyle='#ee8d10';c.stroke();
  c.fillStyle=g;c.fill();
  shine(c,-.38,-.24,.185,.054,-.19);
  for(const x of [-.21,.21])oval(c,x,-.055,.052,.086,'#743418');
  c.beginPath();c.arc(0,.045,.147,.38,PI-.38);
  c.strokeStyle='#743418';c.lineWidth=.063;c.stroke();
}
function balloon(c,o){
  const [light,mid,dark]=colors[o.color];
  c.beginPath();c.moveTo(0,1.12);
  c.bezierCurveTo(.48,1.66,-.48,1.92,.38*sin(o.age*3),2.65);
  c.strokeStyle='#4b365995';c.lineWidth=.043;c.stroke();
  c.beginPath();c.moveTo(0,.98);c.lineTo(-.15,1.33);c.lineTo(.18,1.33);c.closePath();
  c.fillStyle=dark;c.fill();
  const g=c.createRadialGradient(-.36,-.45,.04,0,0,1.14);
  g.addColorStop(0,light);g.addColorStop(.57,mid);g.addColorStop(1,dark);
  c.beginPath();c.moveTo(0,1.07);
  c.bezierCurveTo(-.4,1.07,-1,.44,-1,-.17);
  c.bezierCurveTo(-1,-1.58,1,-1.58,1,-.17);
  c.bezierCurveTo(1,.44,.4,1.07,0,1.07);
  c.strokeStyle='#fffffff2';c.lineWidth=.116;c.stroke();c.fillStyle=g;c.fill();
  shine(c,-.47,-.54,.12,.28,.66);shine(c,-.64,-.18,.065,.09);
  oval(c,.66,.28,.045,.25,'#ffffff64',.38);
}
function ball(c,o){
  const color=colors[o.color];
  c.beginPath();c.arc(0,0,1,0,tau);c.lineWidth=.117;c.strokeStyle='#fff';c.stroke();
  c.fillStyle='#fffbec';c.fill();
  c.save();c.clip();
  // Curved beach-ball panels rotate around an off-axis hub.
  const pal=[color[1],'#ffbd19',o.color===0?'#29b5ee':'#fc5987'];
  for(let i=0;i<3;i++){
    const a=tau*i/3;
    c.beginPath();c.moveTo(-.25,-.28);
    c.quadraticCurveTo(cos(a)*.64,sin(a)*.64,1.12*cos(a+.06),1.12*sin(a+.06));
    c.arc(0,0,1.12,a+.06,a+1.4);
    c.quadraticCurveTo(.71*cos(a+.96),.71*sin(a+.96),-.25,-.28);
    c.fillStyle=pal[i];c.fill();
  }
  oval(c,-.25,-.28,.177,.165,'#fff8df');
  c.rotate(-o.angle);
  const g=c.createRadialGradient(-.37,-.43,.04,0,0,1.1);
  g.addColorStop(0,'#ffffff88');g.addColorStop(.61,'#ffffff00');g.addColorStop(1,'#30114d56');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);
  shine(c,-.47,-.55,.18,.066,-.63);
  c.restore();
}
function special(c,o,t){
  const {kind:k}=o;
  if(o.cloud){
    c.fillStyle=o.wrong?'#ffa0ba':'white';c.shadowColor='#5769ac9c';c.shadowBlur=6;
    for(const [x,y,r] of [[-.52,.11,.48],[.5,.1,.49],[0,-.22,.72],[0,.19,.56]])oval(c,x,y,r,r,c.fillStyle);
    if(o.correct&&o.age<1.6){c.scale(.7,.7);star(c)}
    return;
  }
  if(k==='bubble'){
    const g=c.createRadialGradient(-.2,-.25,.25,0,0,1);
    g.addColorStop(0,'#ffffff08');g.addColorStop(.7,'#66daf64d');g.addColorStop(.94,'#eaa6ffc7');g.addColorStop(1,'#ffffff');
    oval(c,0,0,1,1,g);shine(c,-.44,-.58,.29,.092,-.54);shine(c,.55,.57,.16,.08,-.53);return;
  }
  if(k==='wing')c.scale(.66+.34*Math.cos(12*t),1);
  if(k==='paint'||k==='answer'||k==='dance'){
    oval(c,0,.07,1.08,1.08,'#38295630');oval(c,0,0,1.06,1.06,'white');
    oval(c,0,0,1,1,o.wrong?'#e34257':k==='dance'?(rhythm(t)?'#169958':'#7751de'):paints[o.color]);
    if(k==='paint'){shine(c,-.4,-.54,.28,.11,-.72);return}
    if(k==='dance'){const v=1.1+Math.abs(t/.8-Math.round(t/.8));c.lineWidth=.07;c.strokeStyle='#fff';c.beginPath();c.arc(0,0,v,0,tau);c.stroke()}
  }
  const glyph={wing:'🦋',tag:'🐝',rain:'💧',food:['🍎','🥕','🍓','🍐'][o.color],dance:'♫',race:'🏁',soccer:'⚽',answer:o.wrong?'↻':o.label};
  c.font='900 '+(k==='answer'?1.18:1.75)+'px Nunito, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
  c.fillText(glyph[k]||'',0,.09);
}
export function paintGame(c,game,W,H,snack){
  if(game.mode==='off')return;
  c.save();c.lineJoin='round';c.lineCap='round';
  if(game.mode==='soccer'){
    c.fillStyle='#36285280';c.fillRect(W*.34,H*.12,W*.32,H*.12);
    c.strokeStyle='white';c.lineWidth=3;c.strokeRect(W*.34,H*.12,W*.32,H*.12);
    c.lineWidth=1;
    for(let i=1;i<8;i++){c.beginPath();c.moveTo(W*(.34+.04*i),H*.12);c.lineTo(W*(.34+.04*i),H*.24);c.stroke()}
  }
  for(const o of game.targets){
    const r=o.r*min(1,o.age*4.5);
    if(r<.1)continue;
    if(o.kind==='race'){
      const x=o.x+(W-2*o.x)*(1-min(1,o.age/game.raceTime));
      c.save();c.translate(x,o.y);c.scale(o.x<W*.5?1:-1,1);
      c.font=(r*1.6)+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('🐌',0,0);c.restore();
    }
    if(o.kind==='ball'){
      const depth=max(.18,1-(o.floor-o.y)/H*2);
      oval(c,o.x,o.floor+r*.92,r*depth,.24*r*depth,'#27174032');
    }
    c.save();c.translate(o.x,o.y);c.scale(r,r);
    if(o.id===game.pursued){
      c.strokeStyle='#fff';c.lineWidth=.09;
      c.beginPath();c.arc(0,0,1.37+.08*cos(o.age*8),0,tau);c.stroke();
      c.strokeStyle='#8c55f5';c.lineWidth=.045;c.stroke();
    }
    c.rotate(o.angle);
    if(o.kind==='star')star(c);
    else if(o.kind==='balloon')balloon(c,o);
    else if(o.kind==='ball')ball(c,o);
    else if(o.kind==='food'&&snack)propImage(c,snack,0,0,2.25);
    else special(c,o,game.time);
    c.restore();
  }
  for(const o of game.pops){
    c.save();c.translate(o.x,o.y);
    const k=o.age/.68,r=o.r;
    c.globalAlpha=1-k*k;
    for(let j=0;j<14;j++){
      const a=j*tau/14,dist=r*(.45+3*k)*(j%3===0?1:.75);
      oval(c,cos(a)*dist,sin(a)*dist+r*k*k, r*.14,r*.07,j%2?'#ffcd27':colors[j%4][1],a);
    }
    c.font='900 '+r*.91+'px Nunito, sans-serif';c.textAlign='center';
    c.lineWidth=r*.16;c.strokeStyle='#fff';c.fillStyle='#632bc8';
    c.strokeText('+1',0,-r*k*1.6);c.fillText('+1',0,-r*k*1.6);c.restore();
  }
  if(game.celebration>0){
    const k=2.3-game.celebration,unit=min(W,H);
    for(let i=0;i<58;i++){
      c.save();
      const p=(k*.6+i*.037)%1;
      c.translate(W*(.5+.46*sin(i*1.714))+.04*W*sin(i+k*5),p*H);
      c.rotate(i+k*5);c.fillStyle=i%4?colors[i%4][1]:'#ffd128';
      c.fillRect(0,0,unit*.013,unit*.026);c.restore();
    }
    c.font='900 '+unit*.084+'px Nunito, sans-serif';c.textAlign='center';
    c.lineWidth=unit*.022;c.strokeStyle='#fff';c.fillStyle='#7538e1';
    c.strokeText('Ура! Все 10!',W*.5,H*.33);c.fillText('Ура! Все 10!',W*.5,H*.33);
  }
  c.restore();
}
