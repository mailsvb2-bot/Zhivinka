import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {once} from 'node:events';

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.woff':'font/woff','.webmanifest':'application/manifest+json','.png':'image/png',
  '.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};

// Each test can physically disconnect the whole origin without affecting other workers.
export async function origin(){
  const faults=new Map();
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const name=path==='/'?'index.html':path.slice(1);
    try{
      if(!/^(?:(?:art|fonts|voice)\/)?[\w-]+\.[\w]+$/.test(name))throw Error();
      const bytes=await readFile('dist/'+name);
      res.setHeader('content-type',types[extname(name)]||'application/octet-stream');
      res.setHeader('cache-control','no-store');
      res.end(faults.get(name)??bytes);
    }catch{res.writeHead(404);res.end()}
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const site='http://127.0.0.1:'+server.address().port+'/';
  async function disconnect(){
    if(!server.listening)return;
    const closed=once(server,'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
  return {site,faults,disconnect};
}
