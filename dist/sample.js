// Explicitly labelled demonstration input. Feed a moving drawing through
// the same segmentation, camera tracking and compositing as a real stream.
import {drawExample} from './examples.js';
import {surface} from './motion.js';
export async function exampleStream(video,guide){
  const view=video.getBoundingClientRect(),box=guide.getBoundingClientRect();
  const k=Math.min(2,980/Math.max(view.width,view.height));
  const w=Math.round(k*view.width),h=Math.round(k*view.height);
  const scene=surface(w,h),base=surface(w,h),drawing=surface(1200,660);
  const c=base.getContext('2d'),out=scene.getContext('2d');
  const paperW=Math.round(box.width*k*.76),paperH=Math.round(box.height*k*.75);
  const unit=Math.min(paperW,paperH);
  const assets=await Promise.all(['pencil-red','pencil-violet','pencil-yellow','kit-face','kit-body','kit-leg','kit-arm','kit-tail','kit-eyes','heart','star'].map(async name=>{
    const img=new Image();img.src='art/'+name+'.webp';await img.decode();return img;
  }));
  const wood=c.createLinearGradient(0,0,w,h);
  wood.addColorStop(0,'#e9b27c');wood.addColorStop(.7,'#d79865');wood.addColorStop(1,'#c4824b');
  c.fillStyle=wood;c.fillRect(0,0,w,h);
  c.save();
  for(let i=0;i<420;i++){
    const y=h*(.5+.55*Math.sin(i*12.165));
    c.beginPath();c.moveTo(0,y);
    for(let x=0;x<=w+10;x+=10)c.lineTo(x,y+5*Math.sin(.013*x+i)*Math.cos(y*.14)-.024*x);
    c.strokeStyle=i%3?'#7b371011':'#ffffdf28';c.lineWidth=.5+(i%7)*.23;c.stroke();
  }
  c.restore();
  c.save();c.translate(w/2,h/2);c.rotate(-.048);
  c.shadowBlur=23;c.shadowColor='#43280f54';c.shadowOffsetY=9;
  c.fillStyle='#fffcf2';c.fillRect(-paperW/2,-paperH/2,paperW,paperH);
  c.restore();
  drawExample(drawing,0,.39,0,true);
  const s=unit/585;
  c.drawImage(drawing,w*.5-s*409,h*.5-s*171,800*s,440*s);
  c.drawImage(assets[9],w*.5-.407*unit,h*.5-.396*unit,.18*unit,.165*unit);
  c.drawImage(assets[10],w*.5+.226*unit,h*.5-.365*unit,.177*unit,.178*unit);
  for(let j=0;j<3;j++){
    c.save();c.translate(w*.094+unit*j*.105,h*.19+unit*.029*j);c.rotate(2.67+j*.09);
    c.drawImage(assets[j],-unit*.05,0,unit*.1,unit*.43);c.restore();
  }
  const stream=scene.captureStream(24);
  const start=performance.now();
  function draw(){
    const t=(performance.now()-start)/1000;
    const move=Math.min(1,Math.max(0,t-3));
    out.save();out.translate(w*(.5+.039*move*Math.sin(t*.84)),h*(.5+.021*move*Math.cos(t)));
    out.rotate(.044*move*Math.sin(.83*t));
    const zoom=1.14+move*.014*Math.sin(t*.72);
    out.scale(zoom,zoom);out.drawImage(base,-w/2,-h/2);out.restore();
    if(stream.active)requestAnimationFrame(draw);
  }
  draw();
  return stream;
}
