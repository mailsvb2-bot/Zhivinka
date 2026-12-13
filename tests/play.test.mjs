import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceMode,tiltFilter,tiltSensor} from '../dist/tilt.js';
import {advanceTarget,gameMode,catchGame,goal,touches} from '../dist/catch.js';
import {walker} from '../dist/walk.js';
import {identity} from '../dist/tracking.js';
import {gestures} from '../dist/interactions.js';

test('physical tilt uses both device axes, including landscape pointed at a wall',()=>{
  for(const [beta,gamma] of [[85,0],[-80,1],[0,89],[0,-75]])assert.equal(surfaceMode(beta,gamma),'sky');
  for(const [beta,gamma] of [[0,0],[12,-20],[176,0]])assert.equal(surfaceMode(beta,gamma),'ball');
  assert.equal(surfaceMode(null,0),null);
  assert.equal(surfaceMode(46,0,'ball'),'ball');
  assert.equal(surfaceMode(46,0,'sky'),'sky');
  const sample=tiltFilter();
  assert.equal(sample(10,0,0),'ball');
  assert.equal(sample(82,0,100),'ball');
  assert.equal(sample(34,0,295),'ball');
  assert.equal(sample(88,0,490),'ball');
  assert.equal(sample(88,0,760),'sky');
  assert.equal(sample(44,0,1510),'sky');
  assert.equal(sample(4,0,1590),'sky');
  assert.equal(sample(4,0,2000),'ball');
});
test('manual settings override tilt, and fallback works without sensor values',()=>{
  assert.equal(gameMode('off','sky',false,false),'off');
  assert.equal(gameMode('ball','sky',false,false),'ball');
  assert.equal(gameMode('sky','ball',true,true),'sky');
  assert.equal(gameMode('auto','sky',true,true),'sky');
  assert.equal(gameMode('auto','ball',false,false),'ball');
  assert.equal(gameMode('auto',null,false,true),'ball');
  assert.equal(gameMode('auto',null,false,false),'sky');
  assert.equal(gameMode('auto',null,true,false),'ball');
});
test('sensor is only authorised on user action, tolerates refusal and detaches cleanly',async()=>{
  const env=new EventTarget();
  let requests=0;
  env.DeviceOrientationEvent={requestPermission:async()=>++requests===1?'denied':'granted'};
  const sensor=tiltSensor(env);
  const send=()=>env.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:89,gamma:1}));
  sensor.start();send();
  assert.equal(requests,0);assert.equal(sensor.value,null);
  assert.equal(await sensor.allow(),false);
  assert.equal(sensor.denied,true);
  sensor.start();send();assert.equal(sensor.value,null);
  assert.equal(await sensor.allow(),true);
  sensor.start();send();assert.equal(sensor.value,'sky');
  assert.equal(sensor.needsTap,false);assert.equal(sensor.denied,false);
  sensor.stop();send();assert.equal(sensor.value,null);
  sensor.start();send();assert.equal(sensor.value,'sky');assert.equal(requests,2);
  sensor.stop();
});
const W=410,H=660;
const player=(x=20,y=620,id=0)=>({id,screen:{x,y,w:42,h:56}});
function setup(mode='sky',count=0){
  const progress={round:1,count};
  const game=catchGame(W,H,progress,()=>.5);
  game.choose(mode);game.advance(.03,[player()]);
  return {game,progress};
}
test('stars and balloons move and a tap selects the nearest visible catcher without awarding points',()=>{
  const {game,progress}=setup(),heroes=[player(),player(335,420,1)];
  const o=game.targets[0],x=o.x,y=o.y;
  assert.equal(o.kind,'star');
  assert.equal(game.at(x/W,y/H),o.id);
  assert.equal(game.aim(o.id,heroes),true);
  assert.equal(game.steer(heroes).id,1);
  assert.equal(game.at(0,0),null);
  for(let i=0;i<25;i++)game.advance(.033,heroes);
  assert.ok(o.x!==x&&o.y<y);
  assert.equal(game.targets[1].kind,'balloon');
  const balloon=game.targets[1],before=balloon.y;
  game.advance(.05,heroes);assert.ok(balloon.y<before);
  assert.equal(progress.count,0);
  assert.equal(game.steer([heroes[0]]),null);
  game.choose('ball');game.advance(.02,heroes);
  assert.equal(game.targets.length,1);assert.equal(game.targets[0].kind,'ball');
  assert.equal(game.aim(o.id,heroes),false);
});
test('balls roll, fall and bounce inside the playable region',()=>{
  const {game}=setup('ball'),o=game.targets[0];
  const y=o.y,angle=o.angle;let up=false,down=false;
  for(let i=0;i<250;i++){
    advanceTarget(o,.016,W,H);
    if(o.vy<0)up=true;
    if(o.vy>0&&o.y>y)down=true;
    assert.ok(o.y<=o.floor&&o.y>=o.r&&o.x>=o.r&&o.x<=W-o.r);
  }
  assert.ok(up&&down&&angle!==o.angle);
});
test('pause, empty cast and disabled game do not score or move targets',()=>{
  const {game,progress}=setup();
  const o=game.targets[0];o.age=.4;
  const near=player(o.x,o.y);
  assert.ok(touches(o,near));assert.ok(!touches(o,player()));
  const saved=structuredClone(o);
  assert.deepEqual(game.advance(0,[near]),[]);
  assert.deepEqual(game.advance(.1,[]),[]);
  assert.deepEqual(o,saved);
  game.choose('off');
  assert.deepEqual(game.advance(.1,[near]),[]);
  assert.equal(game.targets.length,0);
  assert.equal(progress.count,0);
});
test('a contact scores once even when several characters touch the same target',()=>{
  const {game,progress}=setup(),o=game.targets[0];o.age=.4;
  const crowd=[player(o.x,o.y),player(o.x,o.y,1)];
  assert.deepEqual(game.advance(.016,crowd),[{kind:'star',actor:0,win:false}]);
  assert.equal(game.pops.length,1);
  assert.equal(game.aim(o.id,crowd),false);
  game.advance(.016,crowd);game.choose('ball');
  assert.equal(progress.count,1);
});
test('ten catches trigger a single celebration that survives resize and photo mode',()=>{
  const {game,progress}=setup('sky',goal-1),o=game.targets[0];o.age=.4;
  const crowd=[player(o.x,o.y)];
  assert.equal(game.advance(.016,crowd)[0].win,true);
  assert.equal(progress.count,goal);
  assert.equal(game.targets.length,0);assert.ok(game.celebration>0);
  const next=catchGame(H,W,progress);next.choose('ball');
  assert.ok(next.celebration>0);
  for(let i=0;i<24;i++)assert.deepEqual(next.advance(.1,crowd),[]);
  assert.deepEqual(progress,{round:2,count:0});
  next.advance(.05,crowd);assert.equal(next.targets[0].kind,'ball');
});
for(const mode of ['sky','ball'])test('walker intercepts a moving '+mode+' target after a tap',()=>{
  const {game,progress}=setup(mode),o=game.targets[0];
  Object.assign(o,{x:300,y:150,age:.5});
  const m=identity(),actor=walker(W,H,{x:20,y:510,width:70,height:95},[[95,550]]);
  for(let i=0;i<40;i++)actor.advance(.033);
  const hero=()=>[{id:0,screen:actor.pose(m).screen}];
  assert.ok(game.aim(o.id,hero()));
  assert.equal(progress.count,0);
  for(let i=0;i<80&&game.pursued;i++){
    const s=game.steer(hero());
    actor.go(m,s.u,s.v,true,true);actor.advance(.025);game.advance(.025,hero());
  }
  assert.equal(game.pursued,undefined);assert.equal(progress.count,1);
});
test('dragging a character cancels the tap and does not hide it',()=>{
  const c={getBoundingClientRect:()=>({left:0,top:0,width:400,height:500}),setPointerCapture(){}};
  const moved=[];
  const cancel=gestures(c,{hit:()=>2,drag:(...coords)=>moved.push(coords),single:assert.fail,double:assert.fail});
  const p={clientX:40,clientY:100,pointerId:1,isPrimary:true,button:0};
  c.onpointerdown(p);c.onpointermove({...p,clientX:200});
  c.onpointerup({...p,clientX:240,clientY:250});
  assert.deepEqual(moved,[[2,.5,.2],[2,.6,.5]]);cancel();
});
