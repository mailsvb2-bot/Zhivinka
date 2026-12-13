import test from 'node:test';
import assert from 'node:assert/strict';
import {recognizer,defaultMotion} from '../dist/recognition.js';
import {splitDrawing} from '../dist/paper.js';
import {fromStrokes} from '../dist/album.js';

function picture(kind,pen=3,paper=false){
  const width=210,height=210,data=new Uint8ClampedArray(width*height*4);
  if(paper)data.fill(255);
  function point(x,y){
    x=Math.round(x);y=Math.round(y);
    for(let i=-pen;i<=pen;i++)for(let j=-pen;j<=pen;j++)
      if(i*i+j*j<=pen*pen)data.set([25,64,151,255],((y+j)*width+x+i)*4);
  }
  function line(...p){
    for(let n=2;n<p.length;n+=2){
      for(let j=0;j<=200;j++){
        const f=j/200;point(p[n-2]*(1-f)+p[n]*f,p[n-1]*(1-f)+p[n+1]*f);
      }
    }
  }
  function circle(x,y,a,b=a){
    for(let t=0;t<6.3;t+=.01)point(x+a*Math.cos(t),y+b*Math.sin(t));
  }
  switch(kind){
    case 'house':
      line(30,90,105,24,181,90,30,90,30,181,181,181,181,90);
      line(93,181,93,131,123,131,123,181);break;
    case 'car':
      line(20,130,20,89,51,89,74,54,132,54,151,89,189,89,189,130,20,130);
      circle(58,139,17);circle(151,139,17);break;
    case 'balloon':
      circle(103,77,51,59);line(103,136,104,161,98,177,106,197);break;
    case 'sunny':
      circle(104,104,47);
      for(let i=0;i<8;i++){
        const x=Math.cos(i*Math.PI/4),y=Math.sin(i*Math.PI/4);
        line(104+x*59,104+y*59,104+x*89,104+y*89);
      }break;
    case 'fish':circle(121,105,64,36);line(57,105,18,70,19,140,57,105);circle(162,100,4);break;
    case 'food':line(63,66,143,66,97,186,63,66);line(60,27,105,66,135,17);line(105,66,104,22);break;
    case 'storm':line(22,88,31,53,60,55,80,24,116,22,141,54,168,45,190,75,170,94,22,88);
      for(let x=45;x<=168;x+=39)line(x,125,x-11,169);break;
    case 'other':line(35,35,175,175);line(35,175,175,35);break;
    case 'circle':circle(100,100,70);break;
  }
  const image={width,height,data};
  return paper?splitDrawing(image).items[0]:fromStrokes(image);
}
function memory(){
  let stored;
  const book=recognizer(()=>({getItem:()=>stored,setItem:(k,v)=>stored=v,removeItem:()=>stored=null}));
  return book;
}
for(const role of ['house','car','sunny','balloon','fish','storm','food'])test('recognise independent '+role+' sketch with two pen widths',()=>{
  const book=memory();
  for(const size of [2,5])assert.equal(book.guess(picture(role,size)).role,role);
  assert.equal(book.count,0);
});
test('photographed outline goes through normal paper segmentation',()=>{
  assert.equal(memory().guess(picture('house',3,true)).role,'house');
});
test('abstain on simple marks, blank, or untrained plush cutout',()=>{
  const book=memory();
  for(const kind of ['other','circle'])assert.equal(book.guess(picture(kind)).role,null);
  assert.equal(book.guess({...picture('house'),toy:true}).role,null);
  assert.equal(book.guess({pixels:new Uint8ClampedArray(400),width:10,height:10}).role,null);
});
test('personal corrections survive minor variation, can be replaced and forgotten',()=>{
  const book=memory(),item=picture('other');
  const sketch=book.guess(item);
  assert.ok(book.learn(sketch,'fish'));assert.equal(book.count,1);
  assert.equal(book.guess(picture('other',4)).role,'fish');
  assert.equal(book.guess(picture('house')).role,'house');
  book.learn(sketch,'friend');assert.equal(book.count,1);
  assert.equal(book.guess(item).role,'friend');book.clear();
  assert.equal(book.guess(item).role,null);assert.equal(book.count,0);
});
test('storage denial does not break play or pretend to save',()=>{
  const book=recognizer(()=>{throw Error('disabled')});
  const sample=book.guess(picture('car'));
  assert.equal(defaultMotion(sample.role),'drive');assert.equal(defaultMotion('balloon',true),'fly');
  assert.equal(defaultMotion('fish'),'swim');assert.equal(defaultMotion(null),'walk');
  assert.equal(book.learn(sample,'fish'),false);assert.equal(book.clear(),false);
});

test('an unconfirmed weather or balloon guess never gives a captured character wings',()=>{
  for(const role of ['sunny','storm','balloon'])assert.equal(defaultMotion(role),'walk');
});
