import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,course,turn,nextStage,scores} from '../dist/adventure.js';
import {catchGame} from '../dist/catch.js';

const plan={stages:['sky','bubble','ball'],pair:true,target:3};
test('three short games use real catches, turns and their own celebrations',()=>{
  let value=null;
  const stats=scores(()=>({getItem:()=>value,setItem:(_,s)=>value=s,removeItem:()=>value=null}));
  stats.record('sky',true);assert.equal(value,null);
  assert.equal(stats.enable(),true);
  const journey=begin(plan),progress={round:1,count:0,limit:3};
  let mode=plan.stages[0];
  const game=catchGame(390,620,progress,()=>.5);
  const players=[{id:0,screen:{x:190,y:310,w:120,h:150}}];
  for(let i=0;i<3;i++){
    assert.equal(mode,plan.stages[i]);
    game.choose(mode);
    assert.equal(turn(journey,0),i===1?'🐰':'🐱');
    for(let frame=0;!journey.won&&frame<600;frame++){
      const target=game.targets[0];
      if(target)Object.assign(players[0].screen,{x:target.x,y:target.y});
      for(const event of game.advance(.05,players)){
        stats.record(mode,event.win);
        journey.won=event.win;
      }
    }
    assert.equal(progress.count,3);assert.equal(journey.won,true);
    assert.equal(nextStage(journey,progress.count),undefined);
    for(let k=0;k<48&&game.celebration;k++)game.advance(.05,players);
    mode=nextStage(journey,progress.count);
  }
  assert.equal(mode,'off');
  for(const name of plan.stages)assert.deepEqual(stats.read()[name],{points:3,rounds:1});
  assert.equal(stats.clear(),true);assert.equal(stats.read(),null);
});
test('a malformed or obsolete game selection is rejected before use',()=>{
  for(const stages of [['off','letters','size'],['count'],['__proto__','paint','tag']]){
    assert.throws(()=>course({...plan,stages}));
  }
  assert.throws(()=>course({...plan,target:0}));
});
