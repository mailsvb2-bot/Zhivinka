// Bundle the static app's named ES imports for browsers that reject module
// imports from file URLs. No eval, external dependencies or runtime fetches.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=name=>readFileSync('dist/'+name,'utf8');
const data=(name,mime)=>'data:'+mime+';base64,'+readFileSync('dist/'+name).toString('base64');
const art=Object.fromEntries(readdirSync('dist/art').filter(n=>n.endsWith('.webp')).map(n=>[n.slice(0,-5),data('art/'+n,'image/webp')]));
const clips=Object.fromEntries(readdirSync('dist/voice').filter(n=>n.endsWith('.ima')).map(n=>[n.slice(0,-4),readFileSync('dist/voice/'+n).toString('base64')]));
const seen=new Set(),pending=new Set(),output=[];
function bundle(name){
  if(seen.has(name))return;
  if(pending.has(name))throw Error('Cycle '+name);
  pending.add(name);
  const names=[];
  const src=read(name)
    .replace(/^import \{([^}]+)\} from '\.\/([\w-]+\.js)';/gm,(_,symbols,dep)=>{
      bundle(dep);return 'const {'+symbols+'}=modules["'+dep+'"];';
    })
    .replace(/^export ((?:async )?function|const) (\w+)/gm,(_,type,key)=>{names.push(key);return type+' '+key})
    .replace(/'art\/'\s*\+\s*name\s*\+\s*'\.webp'/g,'artFiles[name]')
    .replace('const embedded = null;',()=> 'const embedded = '+JSON.stringify(clips)+';');
  if(name==='narration.js'&&(!src.includes('const embedded = {"')||Object.keys(clips).length===0))throw Error('Missing narration');
  if(/^(import |export )/m.test(src))throw Error('Unexpected declaration in '+name);
  output.push('modules["'+name+'"]=(()=>{\n'+src+'\nreturn {'+names.join(',')+'};})();');
  seen.add(name);pending.delete(name);
}
bundle('main.js');
const code='(()=>{"use strict";const modules={},artFiles='+JSON.stringify(art)+';\n'+output.join('\n')+'\n})();';
new Script(code);
const page=read('index.html')
 .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]+>/g,'')
 .replace('<head>','<head><meta name="zhivinka-standalone" content="1">')
 .replace(/<link rel="preload"[^>]+>/,'')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replaceAll('logo.svg',data('logo.svg','image/svg+xml')).replaceAll('paper.svg',data('paper.svg','image/svg+xml'))
 .replaceAll('fonts/nunito.woff',data('fonts/nunito.woff','font/woff'))
 .replace(/art\/([\w-]+)\.webp/g,(_,key)=>art[key])
 .replace('<script type="module" src="main.js"></script>',()=>'<script>'+code.replaceAll('</script','<\\/script')+'</script>\n<!--\n'+read('fonts/OFL.txt')+'\n-->');
if(/(?:src|href)="(?!data:|#)[^"]+"/.test(page)||page.includes('mockStream'))throw Error('Unbundled asset or test code');
writeFileSync(process.argv[2]||'Zhivinka.html',page);
console.log(seen.size,'modules',Object.keys(art).length,'images');
