// The same bytes must run from HTTPS, file://, and in the self-contained HTML.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
const target='wasm32-unknown-unknown';
execFileSync('cargo',['build','--manifest-path','engine/Cargo.toml','--target',target,'--release','--locked','--target-dir','engine/target'],{stdio:'inherit'});
const wasm=readFileSync('engine/target/'+target+'/release/zhivinka_pixels.wasm');
const mod=new WebAssembly.Module(wasm);
if(WebAssembly.Module.imports(mod).length)throw Error('Pixel engine must be self-contained');
const exports=new Set(WebAssembly.Module.exports(mod).map(e=>e.name));
for(const key of ['memory','warp','reserve','alpha'])if(!exports.has(key))throw Error(key);
writeFileSync('dist/engine-bytes.js',"// Generated from engine/src/lib.rs by scripts/engine.mjs\nexport const bytes='"+wasm.toString('base64')+"';\n");
console.log('Rust/Wasm',wasm.length,'bytes');
