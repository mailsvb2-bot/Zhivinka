// The registration scope can be a subdirectory. A failed install must leave
// both the previous cache and running tabs intact.
const root=self.registration.scope,prefix='zhivinka:'+root+':',key=prefix+revision;
const assets=new Map(Object.entries(files).map(([name,hash])=>[new URL(name,root).href,hash]));
const checked=url=>new Request(url,{integrity:'sha256-'+assets.get(url),cache:'no-store',redirect:'error',credentials:'same-origin'});
async function populate(){
  const cache=await caches.open(key);
  await cache.addAll(Array.from(assets.keys(),checked));
}
self.addEventListener('install',event=>event.waitUntil(populate()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==key)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('authorization'))return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  url.search='';url.hash='';
  const address=url.href===root?root+'index.html':url.href;
  if(!assets.has(address))return;
  event.respondWith((async()=>{
    const cache=await caches.open(key);
    const hit=await cache.match(address);
    if(hit)return hit;
    const response=await fetch(checked(address));
    try{await cache.put(address,response.clone())}catch{}
    return response;
  })());
});
self.addEventListener('message',event=>{
  const port=event.ports[0];
  if(!port||!['verify','repair'].includes(event.data))return;
  event.waitUntil((async()=>{
    try{
      if(event.data==='repair')await populate();
      const cache=await caches.open(key);
      for(const [url,hash] of assets){
        const hit=await cache.match(url);
        if(!hit?.ok)throw Error();
        const digest=await crypto.subtle.digest('SHA-256',await hit.arrayBuffer());
        if(btoa(String.fromCharCode(...new Uint8Array(digest)))!==hash)throw Error();
      }
      port.postMessage(true);
    }catch{port.postMessage(false)}
  })());
});
