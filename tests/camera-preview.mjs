// Run from the project root against a local preview only. Remove with --clean.
// Use a synthetic video track to exercise the exact user-facing camera pipeline.
import {readFileSync,writeFileSync,rmSync} from 'node:fs';
const generated=['dist/camera-test.html','dist/fixture.js','dist/phone.html'];
if(process.argv.includes('--clean')){
  generated.forEach(path=>rmSync(path,{force:true}));
  process.exit();
}
const page=readFileSync('dist/index.html','utf8').replace('src="main.js"','src="fixture.js"');
const mock=`
let wall=false,plush=false,tilt=null,house=false,pale=false;
function lowContrast(c){
  c.fillStyle='#dedede';c.fillRect(0,0,800,1000);
  c.fillStyle='#d5d5d5';
  for(const [x,y,a,b] of [[315,280,50,154],[485,280,50,154],[400,421,172,140],[400,620,128,160],[325,756,68,57],[475,756,68,57]]){
    c.beginPath();c.ellipse(x,y,a,b,0,0,7);c.fill();
  }
  c.fillStyle='#333333';
  for(const x of [342,458]){c.beginPath();c.arc(x,409,12,0,7);c.fill()}
}
function rabbit(c){
  const bg=c.createLinearGradient(0,0,800,1000);
  bg.addColorStop(0,'#42678c');bg.addColorStop(.59,'#5892a9');bg.addColorStop(1,'#5588a7');
  c.fillStyle=bg;c.fillRect(0,0,800,1000);
  function soft(x,y,w,h,angle=0,light='#fff7e2',dark='#b1765b'){
    c.save();c.translate(x,y);c.rotate(angle);
    c.scale(w,h);
    const g=c.createRadialGradient(-.34,-.48,.08,0,0,1.04);
    g.addColorStop(0,light);g.addColorStop(1,dark);
    c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,7);c.fill();c.restore();
  }
  soft(400,801,165,23,0,'#19324f75','#214e6700');
  soft(322,284,54,149,-.25);soft(478,284,54,149,.25);
  soft(323,276,31,116,-.25,'#ffcfcf','#ed928c');soft(477,276,31,116,.25,'#ffcfcf','#ed928c');
  soft(400,626,121,154);soft(400,629,87,104,0,'#fffefa','#f7ded6');
  soft(283,583,51,106,.62);soft(517,583,51,106,-.62);
  soft(328,756,68,57,-.2);soft(472,756,68,57,.2);
  soft(400,429,173,148);
  for(const x of [342,458]){soft(x,425,15,19,0,'#695460','#291731');soft(x-4,419,5,5,0,'white','white')}
  soft(400,494,75,46,0,'#fff7ef','#ffe3cc');soft(400,474,18,12,0,'#eea1a1','#a45566');
  c.beginPath();c.moveTo(400,484);c.lineTo(400,501);c.quadraticCurveTo(382,517,372,500);
  c.moveTo(400,501);c.quadraticCurveTo(417,517,428,500);c.strokeStyle='#6d4140';c.lineWidth=4;c.stroke();
  soft(377,562,38,27,.42,'#ff5773','#b30236');soft(423,562,38,27,-.42,'#ff5773','#b30236');
  soft(400,562,16,19,0,'#ff5773','#b30236');
}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin)return;
  if(e.data==='pale')pale=!pale;
  if(e.data==='house')house=!house;
  if(e.data==='wall')wall=!wall;
  if(e.data==='plush'){plush=!plush;wall=false}
  if(e.data==='flat'||e.data==='upright')tilt=e.data==='flat'?3:86;
});
async function mockStream(){
  const source=surface(800,1000), c=source.getContext('2d');
  const stream=source.captureStream(16);
  const started=performance.now();
  function draw(){
    const t=performance.now()-started;
    c.fillStyle='#fffcf6';c.fillRect(0,0,800,1000);
    if(tilt!==null)window.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:tilt,gamma:1}));
    if(pale)lowContrast(c);
    else if(house){
      c.beginPath();c.strokeStyle='#442166';c.lineWidth=17;
      for(const [x,y] of [[165,425],[400,224],[635,425],[165,425],[165,774],[635,774],[635,425]])c.lineTo(x,y);
      c.moveTo(361,774);c.lineTo(361,584);c.lineTo(459,584);c.lineTo(459,774);c.stroke();
    }
    else if(wall){c.fillStyle='#9dc9d8';c.fillRect(0,0,800,1000)}
    else if(plush)rabbit(c);
    else if(t>600){
      c.fillStyle='#ec5079';c.fillRect(520,175,88,82);
      c.save();c.translate(t<2200?65*Math.sin(t/140):t>=12200?28:0,0);
      c.fillStyle='#ff9526';c.beginPath();c.arc(296,380,14,0,7);c.fill();
      c.lineCap=c.lineJoin='round';c.lineWidth=7;c.strokeStyle='#341746';
      c.beginPath();c.moveTo(359,570);c.lineTo(352,620);c.lineTo(330,619);
      c.moveTo(442,567);c.lineTo(449,622);c.lineTo(475,618);
      c.moveTo(336,507);c.lineTo(286,499);c.lineTo(274,465);
      c.moveTo(458,503);c.lineTo(510,488);c.lineTo(522,453);c.stroke();
      c.fillStyle='#61d8b0';c.beginPath();c.ellipse(400,495,83,98,0,0,7);c.fill();c.stroke();
      for(const x of [369,431]){
        c.fillStyle='#fff';c.beginPath();c.arc(x,442,22,0,7);c.fill();c.stroke();
        c.fillStyle='#301834';c.beginPath();c.arc(x,443,9,0,7);c.fill();
      }
      c.beginPath();c.arc(400,478,28,.3,Math.PI-.3);c.stroke();
      c.fillStyle='#ffe680';c.beginPath();c.ellipse(400,547,44,31,0,0,7);c.fill();
      c.restore();
    }
    if(stream.active)requestAnimationFrame(draw);
  }
  draw();
  return stream;
}
`;
const app=readFileSync('dist/main.js','utf8').replace('},notify,sound,editToy);','},notify,sound,editToy,mockStream);');
writeFileSync(generated[0],page);
writeFileSync(generated[1],app+mock);
const controls=[['pale','Светлая игрушка'],['house','Лист с домиком'],['wall','Стена или лист'],['plush','Игрушка в кадре'],['flat','Наклон к столу'],['upright','Поднять к стене']]
  .map(([command,name])=>`<button onclick="frames[0].postMessage('${command}',location.origin)">${name}</button>`).join('');
const rotate='<button onclick="const f=document.querySelector(&quot;iframe&quot;);[f.width,f.height]=[f.height,f.width]">Повернуть экран</button>';
writeFileSync(generated[2],'<title>Тест камеры</title><div style="display:flex"><iframe src="camera-test.html" width="390" height="844"></iframe><div>'+controls+rotate+'</div></div>');
