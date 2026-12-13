import test from 'node:test';
import assert from 'node:assert/strict';
import {catchGame} from '../dist/catch.js';
import {lesson,question,quests,rhythm} from '../dist/quests.js';
import {eyes,blink,differentFrame,halo} from '../dist/characters.js';
import {command,tale} from '../dist/senses.js';
import {fromStrokes} from '../dist/album.js';
import {worlds} from '../dist/worlds.js';
import {readFileSync} from 'node:fs';

const hero=(x=0,y=0,id=0)=>({id,screen:{x,y,w:34,h:38}});
function scene(mode,count=0){
  const progress={count,round:1};
  const game=catchGame(390,640,progress,()=>.46);game.choose(mode);
  for(let i=0;i<10;i++)game.advance(.033,[hero()]);
  return {game,progress};
}
for(const mode of Object.keys(quests))test(mode+' pauses and clears without leaking targets',()=>{
  const {game,progress}=scene(mode);
  if(mode!=='off')assert.ok(game.targets.length);
  for(let j=0;j<320;j++){
    game.advance(.04,[hero()]);
    for(const o of game.targets){
      assert.ok(Number.isFinite(o.x+o.y+o.angle+o.r));
      assert.ok(o.x>0&&o.x<390&&o.y>0&&o.y<640);
    }
  }
  const before=structuredClone(game.targets);
  game.advance(0,[hero()]);assert.deepEqual(before,game.targets);
  game.choose('off');assert.equal(game.targets.length,0);assert.equal(progress.count,0);
});
for(const key of ['count','letters','english','size'])test(key+' has one correct option and requires intentional choice and contact',()=>{
  for(let n=0;n<10;n++){
    const q=question(key,n,()=>.89);
    assert.equal(q.filter(o=>o.correct).length,1);assert.ok(q[2].correct);
    if(key!=='size'){
      assert.equal(new Set(q.map(o=>o.label)).size,3);
      assert.equal(q[2].label,lesson(key,n).values[n]);
    }else assert.ok(q.every(o=>o.size<=q[2].size));
  }
  const {game,progress}=scene(key);
  const a=game.targets.find(o=>o.correct),bad=game.targets.find(o=>!o.correct);
  const player=hero(a.x,a.y);
  game.advance(.05,[player]);assert.equal(progress.count,0);
  game.aim(bad.id,[player]);game.advance(.05,[player]);
  assert.ok(game.mistake);assert.equal(progress.count,0);
  game.aim(a.id,[player]);assert.equal(progress.count,0);
  game.advance(.05,[player]);assert.equal(progress.count,1);assert.equal(game.targets.length,0);
});
test('soccer scores after ball reaches goal, never at kick',()=>{
  const {game,progress}=scene('soccer');
  const ball=game.targets[0],player=hero(ball.x,ball.y);
  game.advance(.05,[player]);assert.equal(progress.count,0);assert.ok(ball.kick);
  for(let i=0;i<12;i++)game.advance(.05,[player]);
  assert.equal(progress.count,1);assert.ok(ball.y<=128);
});
test('food can be dragged to a character while unrelated targets cannot',()=>{
  const {game,progress}=scene('food');
  assert.ok(game.feed(game.targets[0].id,.45,.5));game.advance(.05,[hero(175,320)]);
  assert.equal(progress.count,1);game.choose('sky');game.advance(.05,[hero()]);
  assert.equal(game.feed(game.targets[0].id,.5,.5),false);
});
test('the rhythm game uses touch-down time despite double tap delay',()=>{
  const {game,progress}=scene('dance'),id=game.targets[0].id;
  assert.ok(rhythm(.8));assert.equal(rhythm(.4),false);
  game.aim(id,[hero()],.4);game.advance(.04,[hero()]);assert.equal(progress.count,0);
  game.aim(id,[hero()],0);game.advance(.04,[hero()]);assert.equal(progress.count,1);
});
test('paint carries the contacted colour and only the catching hero',()=>{
  const {game}=scene('paint'),o=game.targets[0];
  const [event]=game.advance(.03,[hero(),hero(o.x,o.y,4)]);
  assert.equal(event.color,o.color);assert.equal(event.actor,4);
});
test('stroke bounds keep disconnected lines as one hero without white background',()=>{
  const data=new Uint8ClampedArray(100*100*4);
  assert.equal(fromStrokes({data,width:100,height:100}),null);
  for(const [x,y] of [[15,17],[83,59]])data.set([5,90,120,255],4*(x+y*100));
  const hero=fromStrokes({data,width:100,height:100});
  assert.equal(hero.width,69);assert.equal(hero.height,43);
  assert.equal(hero.pixels[3],255);assert.equal(hero.pixels.at(-1),255);
  assert.equal(hero.pixels[7],0);
});
test('paired eye candidates blink without erasing unconnected strokes',()=>{
  const pixels=new Uint8ClampedArray(100*100*4).fill(255);
  for(const x of [30,64])for(let a=x;a<x+7;a++)for(let y=27;y<36;y++)pixels.set([0,0,0,255],(y*100+a)*4);
  const pair=eyes(pixels,100,100);assert.equal(pair.length,2);
  const view=new Uint32Array(pixels.buffer);blink(view,100,100,0,pair,2.305);
  assert.equal(view[2833],0xffffffff);assert.notEqual(view[3133],0xffffffff);
  assert.deepEqual(eyes(pixels,10,10),[]);
});
test('dark scenes add a local outline without flooding the whole sprite',()=>{
  const data=new Uint32Array(400);data[210]=0xffffffff;halo(data,20,20);
  assert.equal(data[210],0xffffffff);assert.ok(data[212]);assert.ok(data[214]);assert.equal(data[216],0);
});
test('motion detection rejects global camera changes and detects sustained darkness input',()=>{
  const a=new Uint8Array(32*24*4),b=a.slice().fill(255);
  assert.ok(differentFrame(a,b,32,24).dark);assert.equal(differentFrame(b,a,32,24).spot,null);
  const frame=b.slice();
  for(let y=3;y<10;y++)for(let x=6;x<13;x++)frame[4*(y*32+x)+1]=0;
  assert.deepEqual(differentFrame(frame,b,32,24).spot,[9/32,6/24]);
});
test('voice command vocabulary is bounded and stories include the chosen cast',()=>{
  assert.equal(command('Иди сюда!'),'come');assert.equal(command('ПРЫГАЙ!'),'jump');
  assert.equal(command('танцуй'),'dance');assert.equal(command('погода'),undefined);
  for(const key of Object.keys(worlds)){
    const story=tale('Кит',key,'Заяц');assert.ok(story.includes('Кит')&&story.includes('Заяц'));
  }
});
test('every fixed UI binding points to one existing element',()=>{
  const ids=[...readFileSync('dist/index.html','utf8').matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const name of ['studio','main','camera','movie','session','playbar','album','story','guess','outline','install','connector']){
    const js=readFileSync('dist/'+name+'.js','utf8');
    for(const m of js.matchAll(/(?:\$|element|getElementById)\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);
  }
});
test('hide-and-seek cannot be won during the reveal',()=>{
  const {game,progress}=scene('hide'),right=game.targets.find(t=>t.correct);
  const player=hero(right.x,right.y);
  game.aim(right.id,[player]);assert.equal(game.pursued,undefined);
  for(let i=0;i<15;i++)game.advance(.1,[player]);
  assert.equal(progress.count,0);
  game.aim(right.id,[player]);game.advance(.05,[player]);assert.equal(progress.count,1);
});
test('in a group the bee moves with the leader who cannot tag themselves',()=>{
  const {game,progress}=scene('tag');
  const group=[hero(80,270,7),hero(280,340,9)];
  game.advance(.04,group);const o=game.targets[0];assert.equal(o.leader,7);
  game.aim(o.id,group);assert.equal(game.steer(group).id,9);
  assert.equal(progress.count,0);
  group[1].screen=group[0].screen;assert.equal(game.advance(.04,group)[0].actor,9);
});
test('losing a flag race starts another chance with no phantom point',()=>{
  const {game,progress}=scene('race');
  const id=game.targets[0].id;
  for(let i=0;i<Math.ceil(game.raceTime*10);i++)game.advance(.1,[hero()]);
  assert.ok(game.mistake);assert.equal(progress.count,0);
  for(let i=0;i<12;i++)game.advance(.1,[hero()]);
  assert.notEqual(game.targets[0].id,id);
});
test('three story prompts rotate and can be repeated',()=>{
  const prompts=Array.from({length:4},(_,i)=>tale('Кит','space','Кот',i));
  assert.equal(new Set(prompts).size,3);
  assert.equal(prompts[0],prompts[3]);
});
