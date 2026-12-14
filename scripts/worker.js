// Resources belong to one registration scope. Never open the album database.
const root=self.registration.scope, database='zhivinka-offline:'+root;
const assets=new Map(Object.entries(files).map(([name,hash])=>[new URL(name,root).href,hash]));
const allowedHeaders=['content-type','content-security-policy','permissions-policy',
  'referrer-policy','cross-origin-embedder-policy','cross-origin-opener-policy','x-content-type-options'];

function openDatabase(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('resources');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
// Queue requests synchronously and wait for commit, not individual put successes.
async function transact(mode,run){
  const db=await openDatabase();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('resources',mode);
      tx.onabort=()=>reject(tx.error||Error('Interrupted transaction'));
      let result;
      tx.oncomplete=()=>resolve(Array.isArray(result)?result.map(req=>req.result):result?.result);
      try{result=run(tx.objectStore('resources'))}catch(error){tx.abort();reject(error)}
    });
  }finally{db.close()}
}
async function verify(entry,url){
  if(!entry||entry.url!==url||!assets.has(url))throw Error('Missing resource');
  const digest=await crypto.subtle.digest('SHA-256',entry.bytes);
  if(btoa(String.fromCharCode(...new Uint8Array(digest)))!==assets.get(url))throw Error('Resource changed');
  return entry;
}
async function download(url){
  const response=await fetch(url,{cache:'no-store',redirect:'error',credentials:'same-origin'});
  if(!response.ok)throw Error('Resource unavailable');
  const headers=allowedHeaders.filter(name=>response.headers.has(name)).map(name=>[name,response.headers.get(name)]);
  return verify({url,headers,bytes:await response.arrayBuffer()},url);
}
async function read(url){
  return verify(await transact('readonly',store=>store.get([revision,url])),url);
}
async function verifyAll(){
  const urls=Array.from(assets.keys());
  const entries=await transact('readonly',store=>urls.map(url=>store.get([revision,url])));
  await Promise.all(urls.map((url,i)=>verify(entries[i],url)));
}
async function populate(){
  // No writes until the entire release has passed its digest checks.
  const queue=Array.from(assets.keys()),entries=[];
  async function fill(){
    for(let url;(url=queue.shift());)entries.push(await download(url));
  }
  await Promise.all(Array.from({length:5},fill));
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
  if(assets.has(address))event.respondWith(serve(address));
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
