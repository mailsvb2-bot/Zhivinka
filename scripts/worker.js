// Resources belong to one registration scope. Never open the album database.
const root=self.registration.scope, database='zhivinka-offline:'+root;
const assets=new Map(Object.entries(files).map(([name,hash])=>[new URL(name,root).href,hash]));
const allowedHeaders=['content-type','content-security-policy','permissions-policy',
  'referrer-policy','cross-origin-embedder-policy','cross-origin-opener-policy','x-content-type-options'];

// A full page imports many modules at once. Share the connection while this
// worker is alive, and reopen it if the browser retires it in the background.
let opening;
function openDatabase(){
  if(opening)return opening;
  const pending=new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('resources');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      db.onversionchange=db.onclose=()=>{
        if(opening===pending)opening=undefined;
        db.close();
      };
      resolve(db);
    };
  });
  opening=pending;
  pending.catch(()=>{if(opening===pending)opening=undefined});
  return pending;
}
// Queue requests synchronously and wait for commit, not individual put successes.
async function transact(mode,run){
  const db=await openDatabase();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('resources',mode);
    tx.onabort=()=>reject(tx.error||Error('Interrupted transaction'));
    let result;
    tx.oncomplete=()=>resolve(Array.isArray(result)?result.map(req=>req.result):result?.result);
    try{result=run(tx.objectStore('resources'))}catch(error){tx.abort();reject(error)}
  });
}
async function verify(entry,url){
  if(!entry||entry.url!==url||!assets.has(url))throw Error('Missing resource');
  const digest=await crypto.subtle.digest('SHA-256',entry.bytes);
  if(btoa(String.fromCharCode(...new Uint8Array(digest)))!==assets.get(url))throw Error('Resource changed');
  return entry;
}
async function download(url){
  const response=await fetch(url===root+'index.html'?root:url,{cache:'no-store',redirect:'error',credentials:'same-origin'});
  if(!response.ok)throw Error('Resource unavailable');
  const headers=allowedHeaders.filter(name=>response.headers.has(name)).map(name=>[name,response.headers.get(name)]);
  return verify({url,headers,bytes:await response.arrayBuffer()},url);
}
async function read(url){
  return verify(await transact('readonly',store=>store.get([revision,url])),url);
}
async function verifyAll(urls=Array.from(assets.keys())){
  const entries=await transact('readonly',store=>urls.map(url=>store.get([revision,url])));
  return Promise.all(urls.map((url,i)=>verify(entries[i],url)));
}
// Installation, navigation repair and open tabs ask for the same verified
// revision. Share the download and commit, not the caller's reply channel.
let population;
function populate(){
  if(!population)population=downloadRelease().finally(()=>{population=undefined});
  return population;
}
async function downloadRelease(){
  // No writes until the entire release has passed its digest checks. After
  // a fault, let existing fetches settle before a retry can start.
  const queue=Array.from(assets.keys()),entries=[];
  let failed=false;
  async function fill(){
    try{
      for(let url;!failed&&(url=queue.shift());)entries.push(await download(url));
    }catch(error){failed=true;throw error}
  }
  const results=await Promise.allSettled(Array.from({length:5},fill));
  const failure=results.find(result=>result.status==='rejected');
  if(failure)throw failure.reason;
  await transact('readwrite',store=>{
    for(const entry of entries)store.put(entry,[revision,entry.url]);
  });
  await verifyAll();
}
self.addEventListener('install',event=>event.waitUntil(populate()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // The old release remains usable by open tabs until activation.
  await verifyAll();
  await transact('readwrite',store=>{
    const scan=store.openKeyCursor();
    scan.onsuccess=()=>{
      const cursor=scan.result;
      if(!cursor)return;
      if(cursor.key[0]!==revision)store.delete(cursor.key);
      cursor.continue();
    };
  });
  try{
    for(const name of await caches.keys())if(name.startsWith('zhivinka:'+root+':'))await caches.delete(name);
  }catch{/* Legacy CacheStorage may be unavailable. */}
  await self.clients.claim();
})()));
// An incomplete script graph leaves a child looking at buttons that do nothing.
// Check the entry document and boot dependencies together before navigation.
const boot=Array.from(assets.keys()).filter(url=>/\.(?:js|html|css)$/.test(url));
async function startPage(){
  try{
    let entries;
    try{entries=await verifyAll(boot)}catch{
      await populate();
      entries=await verifyAll(boot);
    }
    const page=entries.find(entry=>entry.url===root+'index.html');
    return new Response(page.bytes,{headers:page.headers});
  }catch{
    return new Response(`<!doctype html><html lang="ru"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Живинка</title><style>body{font:1.15rem/1.5 system-ui;background:#fffaf0;color:#352451;
      margin:12vh auto;padding:1.5rem;max-width:27rem}a{display:inline-block;background:#6234bd;
      border-radius:1rem;color:white;padding:.8rem;text-decoration:none}</style>
      <h1>Живинка</h1><p>Часть игры не сохранилась. Подключись к интернету и попробуй снова.</p>
      <p>Не очищай данные сайта, чтобы сохранить альбом.</p>
      <a href="./">Попробовать снова</a></html>`,
      {status:503,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
  }
}
async function serve(url){
  let entry;
  try{entry=await read(url)}catch{
    entry=await download(url);
    try{
      await transact('readwrite',store=>store.put(entry,[revision,url]));
      await read(url);
    }catch{/* A verified network copy can still be used when storage is full. */}
  }
  return new Response(entry.bytes,{headers:entry.headers});
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('authorization'))return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  url.search='';url.hash='';
  const address=url.href===root?root+'index.html':url.href;
  if(request.mode==='navigate'&&address===root+'index.html')event.respondWith(startPage());
  else if(assets.has(address))event.respondWith(serve(address));
});
self.addEventListener('message',event=>{
  const port=event.ports[0];
  if(!port||!['verify','repair'].includes(event.data))return;
  event.waitUntil((async()=>{
    try{
      if(event.data==='repair')await populate();else await verifyAll();
      port.postMessage(true);
    }catch{port.postMessage(false)}
  })());
});
