import {recognizer} from '../dist/recognition.js';
const width=300,height=300,pixels=new Uint8ClampedArray(width*height*4);
const book=recognizer(()=>({getItem:()=>null}));
const stats={};
let rest=Buffer.alloc(0);
for await(const chunk of process.stdin){
  rest=Buffer.concat([rest,chunk]);
  while(rest.length>=90016){
    const label=rest.toString('utf8',0,16).trim();
    for(let i=0;i<90000;i++)pixels[i*4+3]=rest[i+16];
    const {role}=book.guess({pixels,width,height});
    const row=stats[label]??={checked:0,suggested:0,correct:0};
    row.checked++;if(role)row.suggested++;if(role===label)row.correct++;
    rest=rest.subarray(90016);
  }
}
if(rest.length)throw Error('Incomplete raster');
console.table(stats);
for(const field of ['checked','suggested','correct'])console.log(field,Object.values(stats).reduce((n,r)=>n+r[field],0));
