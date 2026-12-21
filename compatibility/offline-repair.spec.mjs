import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {expect,test} from '@playwright/test';

test('two tabs share one verified repair and can reopen offline',async({playwright,browserName},info)=>{
  const assets={
    'index.html':`<!doctype html><meta charset="utf-8"><button id="offline"><span id="offlineLabel">Играть без интернета</span></button>
      <dialog id="offlineBox"><p id="offlineState"></p><p id="installHint"></p><button id="install">Установить</button>
      <button id="retryCache" hidden>Скачать заново</button></dialog>
      <script type="module">import {offline} from './install.js';offline()</script>`,
    'install.js':readFileSync('dist/install.js'),
    'dom.js':readFileSync('dist/dom.js'),
    'model.js':'export const model = "checked";',
  };
  const manifest=Object.fromEntries(Object.entries(assets).map(([name,bytes])=>
    [name,createHash('sha256').update(bytes).digest('base64')]));
  const revision='isolated-offline-repair';
  const sw=`const revision=${JSON.stringify(revision)},files=${JSON.stringify(manifest)};\n`+readFileSync('scripts/worker.js','utf8');
  let hold=false,downloads=0,release;
  const gate=new Promise(resolve=>{release=resolve});
  const server=createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
    const body=name==='sw.js'?sw:assets[name];
    if(!body){res.writeHead(404).end();return}
    if(hold&&name==='model.js'){downloads++;await gate}
    res.writeHead(200,{'content-type':name.endsWith('.html')?'text/html; charset=utf-8':'application/javascript',
      'cache-control':'no-store'}).end(body);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  let context;
  const disconnect=async()=>{
    if(!server.listening)return;
    const closed=once(server,'close');
    server.close();server.closeAllConnections();
    await closed;
  };
  try{
    const browser=info.project.name;
    context=await playwright[browserName].launchPersistentContext(info.outputPath('profile'),{
      channel:['chrome','msedge'].includes(browser)?browser:undefined,
      executablePath:browser==='chromium'?process.env.CHROMIUM:undefined,
    });
    const page=await context.newPage();
    await context.addInitScript(()=>{
      window.repairsSent=0;
      const send=ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage=function(data,...args){
        if(data==='repair')window.repairsSent++;
        return send.call(this,data,...args);
      };
    });
    const origin='http://127.0.0.1:'+server.address().port+'/';
    const ready=tab=>expect(tab.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:15000});
    await page.goto(origin);await ready(page);
    const second=await context.newPage();await second.goto(origin);await ready(second);
    // Drop a real resource row, not the worker or unrelated origin storage.
    await page.evaluate(async revision=>{
      const scope=(await navigator.serviceWorker.ready).scope;
      const db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('zhivinka-offline:'+scope);
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      try{
        await new Promise((resolve,reject)=>{
          const tx=db.transaction('resources','readwrite');
          tx.objectStore('resources').delete([revision,scope+'model.js']);
          tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
        });
      }finally{db.close()}
    },revision);
    for(const tab of [page,second]){
      await tab.locator('#offline').click();
      await expect(tab.locator('#retryCache')).toBeVisible();
    }
    hold=true;
    await page.locator('#retryCache').click();
    await expect.poll(()=>downloads).toBe(1);
    await second.locator('#retryCache').click();
    await expect.poll(()=>second.evaluate(()=>window.repairsSent)).toBe(1);
    release();
    await Promise.all([ready(page),ready(second)]);
    expect(downloads).toBe(1);
    await Promise.all([page.close(),second.close()]);
    await disconnect();
    await expect(fetch(origin+'index.html')).rejects.toThrow();
    // With no origin, WebKit can dispatch navigation to the worker without
    // its protocol offline switch failing the navigation first.
    if(browserName!=='webkit')await context.setOffline(true);
    const reopened=await context.newPage();
    const response=await reopened.goto(origin+'index.html');
    expect(response.fromServiceWorker()).toBe(true);
    await ready(reopened);
    const model=await reopened.evaluate(async()=>await (await fetch('./model.js')).text());
    expect(model).toBe(assets['model.js']);
    expect(await reopened.evaluate(()=>fetch('./uncached-probe').then(()=>false,()=>true))).toBe(true);
  }finally{
    release();
    await disconnect();
    await context?.close();
  }
});
