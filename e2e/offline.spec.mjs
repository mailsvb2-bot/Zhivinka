import {inspectVoice} from '../compatibility/audio.mjs';
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {test,expect} from '@playwright/test';
import {origin} from '../compatibility/origin.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
async function drawHouse(page){
  await page.locator('#createHero').click();
  const pad=page.locator('#pad');
  await expect(pad).toBeVisible();
  const {x,y,width,height}=await pad.boundingBox();
  for(const path of [
    [[30,90],[105,24],[181,90],[30,90],[30,181],[181,181],[181,90]],
    [[93,181],[93,131],[123,131],[123,181]]
  ]){
    for(const [i,[u,v]] of path.entries()){
      await page.mouse.move(x+u*width/210,y+v*height/210,{steps:i?6:1});
      if(!i)await page.mouse.down();
    }
    await page.mouse.up();
  }
  await page.locator('#finishPen').click();
  await expect(page.locator('#augmented')).toBeVisible();
  await page.locator('#moreGames').click();
  await page.locator('[data-page=friends]').click();
  await expect(page.locator('#heroRole')).toHaveValue('house');
}
async function ready(page){
  await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:15000});
}
test('offline on subsequent launch, recognition, album, a local story and photo',async({page,context})=>{
  const errors=[],cloud=[];
  context.on('request',req=>{if(req.url().includes('/api/'))cloud.push(req.url())});
  await page.goto('/dist/');
  await ready(page);
  await page.close();
  await context.setOffline(true);
  const reopened=await context.newPage();
  reopened.on('pageerror',err=>errors.push(err.message));
  await reopened.goto('/dist/index.html');
  await ready(reopened);
  await drawHouse(reopened);
  await reopened.locator('#storeHero').click();
  await expect(reopened.locator('#hubNote')).toContainText('сохранён');
  await reopened.locator('[data-page=magic]').click();
  await reopened.locator('#story').click();
  await expect(reopened.locator('#storyText')).not.toBeEmpty();
  await reopened.locator('#storyBox [data-dismiss]').click();
  await reopened.locator('#hub [data-dismiss]').click();
  await reopened.locator('#picture').click();
  await expect(reopened.locator('#getSnapshot')).toHaveAttribute('href',/^(blob:|data:)/);
  await reopened.reload();await ready(reopened);
  await reopened.locator('#openAlbum').click();
  await reopened.locator('#collection button').first().click();
  await expect(reopened.locator('#augmented')).toBeVisible();
  expect(cloud).toEqual([]);expect(errors).toEqual([]);
});
// Edit the real resource database, never the album or the active worker.
async function modelState(page,operation='inspect'){
  return page.evaluate(async operation=>{
    const {scope}=await navigator.serviceWorker.ready;
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('zhivinka-offline:'+scope);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction('resources','readwrite');
        const store=tx.objectStore('resources'),scan=store.openCursor();
        let size=null;
        scan.onsuccess=()=>{
          const cursor=scan.result;
          if(!cursor)return;
          if(cursor.key[1]===scope+'model.js'){
            const row=cursor.value;
            size=row.bytes.byteLength;
            if(operation==='delete')cursor.delete();
            if(operation==='corrupt')cursor.update({...row,bytes:new ArrayBuffer(7)});
          }
          cursor.continue();
        };
        tx.oncomplete=()=>{db.close();resolve(size)};
        tx.onabort=()=>{db.close();reject(tx.error)};
      };
    });
  },operation);
}
test('a missing offline model clears readiness and can be repaired',async({page})=>{
  await page.goto('/dist/');await ready(page);
  const size=await modelState(page,'delete');
  expect(size).toBeGreaterThan(7);
  expect(await modelState(page)).toBeNull();
  await page.locator('#offline').click();
  await expect(page.locator('#retryCache')).toBeVisible();
  await page.locator('#retryCache').click();await ready(page);
  expect(await modelState(page)).toBe(size);
});
test('a corrupt release cannot partly repair storage or remove the album',async({page,context})=>{
  const {site,faults,disconnect}=await origin();
  try{
    await page.goto(site);await ready(page);await drawHouse(page);
    await page.locator('#storeHero').click();
    await expect(page.locator('#hubNote')).toContainText('сохранён');
    await page.reload();await ready(page);
    const size=await modelState(page,'corrupt');
    expect(size).toBeGreaterThan(7);
    await page.locator('#offline').click();
    const retry=page.locator('#retryCache');
    await expect(retry).toBeVisible();
    await expect(page.locator('#offline')).not.toHaveAttribute('data-ready','');
    // Simulate a proxy returning a sign-in page for another file near the end.
    faults.set('walk.js','<html>login</html>');
    await retry.click();
    await expect(retry).toBeVisible();
    expect(await modelState(page)).toBe(7);
    faults.clear();
    await retry.click();await ready(page);
    expect(await modelState(page)).toBe(size);
    await disconnect();await context.setOffline(true);
    await page.reload();await ready(page);
    await page.locator('#openAlbum').click();
    await page.locator('#collection button').first().click();
    await expect(page.locator('#augmented')).toBeVisible();
  }finally{await disconnect()}
});
test('cold launch with a damaged model explains recovery and restores the saved hero',async({page,context})=>{
  await page.goto('/dist/');await ready(page);await drawHouse(page);
  await page.locator('#storeHero').click();
  await expect(page.locator('#hubNote')).toContainText('сохранён');
  const bytes=await modelState(page,'corrupt');
  expect(bytes).toBeGreaterThan(7);
  await page.close();
  await context.setOffline(true);
  const reopened=await context.newPage();
  const response=await reopened.goto('/dist/index.html');
  expect(response.status()).toBe(503);
  await expect(reopened.locator('body')).toContainText('сохранить альбом');
  await context.setOffline(false);
  await reopened.getByRole('link',{name:'Попробовать снова'}).click();
  await ready(reopened);
  expect(await modelState(reopened)).toBe(bytes);
  await context.setOffline(true);
  await reopened.reload();await ready(reopened);
  await reopened.locator('#openAlbum').click();
  await reopened.locator('#collection button').first().click();
  await expect(reopened.locator('#augmented')).toBeVisible();
});
test('bundled HTML boots offline, without any connections or service worker',async({page,context})=>{
  await context.setOffline(true);
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  await page.goto(pathToFileURL(resolve('Zhivinka.html')).href);
  await ready(page);await drawHouse(page);
  expect(errors).toEqual([]);expect(external).toEqual([]);
  await expect(page.locator('#askAI')).toBeHidden();
});
test('adult chooses provider, inspects text and accepts it explicitly',async({page})=>{
  const payloads=[];
  await page.route('**/api/ai/**',async route=>{
    const req=route.request();
    if(req.url().endsWith('/providers'))return route.fulfill({json:{providers:[{id:'yandex',label:'YandexGPT'}]}});
    payloads.push(req.postDataJSON());
    return route.fulfill({json:{text:'Домик нашёл друга. <b>Кто это?</b>'}});
  });
  await page.goto('/dist/');await ready(page);await drawHouse(page);
  await page.locator('#nickname').fill('Личное имя');
  await page.locator('[data-page=magic]').click();await page.locator('#story').click();
  const original=await page.locator('#storyText').textContent();
  await page.locator('#askAI').click();await page.locator('#aiCode').fill('not-a-provider-key');
  await page.locator('#aiStory').click();await expect(page.locator('#aiAccept')).toBeVisible();
  expect(payloads).toEqual([{task:'story',provider:'yandex',world:'plain',role:'house'}]);
  await expect(page.locator('#storyText')).toHaveText(original);
  await page.locator('#aiAccept').click();await expect(page.locator('#storyText')).toContainText('<b>Кто');
  await expect(page.locator('#aiCode')).toHaveValue('');
});
test('camera capture and automatic toy selection run with network disconnected',async({page,context})=>{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/dist/camera-test.html');await ready(page);
  await context.setOffline(true);
  await page.evaluate(()=>window.postMessage('plush',location.origin));
  await page.locator('#openToy').click();
  await expect(page.locator('#fixToy')).toBeVisible({timeout:15000});
  await page.locator('#fixToy').click();await page.locator('#autoToy').click();
  await expect(page.locator('#toyBox')).not.toBeVisible();
  await expect(page.locator('#castCount')).toContainText('1');
  for(const [tilt,mode] of [['flat','ball'],['upright','sky'],['flat','ball']]){
    await page.evaluate(value=>window.postMessage(value,location.origin),tilt);
    await expect(page.locator('#gameBar')).toHaveAttribute('data-active',mode,{timeout:10000});
    await expect(page.locator('#score')).toBeVisible();
  }
  await page.locator('#stillMode').click();
  await expect(page.locator('#backToAR')).toBeVisible();
  await page.locator('#backToAR').click();
  await expect(page.locator('#fixToy')).toBeVisible();
  await page.locator('#picture').click();
  await expect(page.locator('#getSnapshot')).toHaveAttribute('href',/^(blob:|data:)/);
  expect(errors).toEqual([]);
});
test('a cached page still releases the active camera stream',async({page})=>{
  await page.goto('/dist/camera-test.html');await ready(page);
  await page.locator('#open').click();
  await expect.poll(()=>page.locator('#video').evaluate(video=>video.srcObject?.getVideoTracks().length)).toBe(1);
  const outcome=await page.locator('#video').evaluate(video=>{
    const track=video.srcObject.getVideoTracks()[0];
    const before=track.readyState;
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    return [before,track.readyState,video.srcObject===null];
  });
  expect(outcome).toEqual(['live','ended',true]);
  await expect(page.locator('#cameraBox')).not.toBeVisible();
});
test('camera recognises paper, keeps the cast on a blank wall and works without Wasm',async({page,context})=>{
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{window.WebAssembly=undefined});
  await page.goto('/dist/camera-test.html');await ready(page);
  await context.setOffline(true);
  await page.evaluate(()=>window.postMessage('house',location.origin));
  await page.locator('#open').click();
  await expect(page.locator('#castCount')).toContainText('1',{timeout:15000});
  await page.locator('#moreGames').click();
  await page.locator('[data-page=friends]').click();
  await expect(page.locator('#heroRole')).toHaveValue('house');
  await page.locator('#hub [data-dismiss]').click();
  await page.evaluate(()=>{
    for(const mode of ['house','wall','upright'])window.postMessage(mode,location.origin);
  });
  await expect(page.locator('#augmented')).toBeVisible();
  await page.locator('#picture').click();
  await expect(page.locator('#getSnapshot')).toHaveAttribute('href',/^(blob:|data:)/);
  expect(errors).toEqual([]);
});
test('from adult consent to real Python service and a local compatible provider',async({page})=>{
  await page.goto('http://127.0.0.1:48269/');await ready(page);await drawHouse(page);
  await page.locator('#nickname').fill('Личное имя');
  await page.locator('[data-page=magic]').click();await page.locator('#story').click();
  await page.locator('#askAI').click();await page.locator('#aiCode').fill('incorrect');
  await page.locator('#aiStory').click();await expect(page.locator('#aiNote')).toContainText('Проверьте код');
  await page.locator('#aiCode').fill('browser-test-only');await page.locator('#aiStory').click();
  await expect(page.locator('#aiPreview')).toContainText('были крылья');
  await page.locator('#aiAccept').click();
  await expect(page.locator('#storyText')).toContainText('были крылья');
});
test('cold restart of a saved profile into airplane mode',async({playwright},info)=>{
  const profile=info.outputPath('profile');
  const launch=offline=>playwright.chromium.launchPersistentContext(profile,{
    executablePath:process.env.CHROMIUM||undefined,offline,viewport:{width:360,height:800}
  });
  const first=await launch(false);
  try{
    const firstPage=await first.newPage();
    await firstPage.goto('http://127.0.0.1:48268/dist/');
    await ready(firstPage);
  }finally{await first.close()}
  const second=await launch(true);
  try{
    const restart=await second.newPage();
    await restart.goto('http://127.0.0.1:48268/dist/index.html');
    await ready(restart);await drawHouse(restart);
  }finally{await second.close()}
});
test('the signed Android package contains the standalone game and streams a valid snapshot',async({page,context})=>{
  const apk='android/build/Zhivinka-9.1-Android.apk';
  test.skip(!existsSync(apk),'Build the Android preview first');
  const html=execFileSync('unzip',['-p',apk,'assets/index.html'],{maxBuffer:18*1024*1024});
  const url='https://appassets.androidplatform.net/index.html';
  const unexpected=[];
  page.on('request',req=>{if(/^https?:/.test(req.url())&&req.url()!==url)unexpected.push(req.url())});
  await context.setOffline(true);
  await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.addInitScript(()=>{
    window.saved={data:''};
    window.ZhivinkaExport={
      start(mime){window.saved.mime=mime;return true},
      append(chunk){window.saved.data+=atob(chunk);return true},
      finish(ok){window.saved.done=ok}
    };
  });
  await page.goto(url);await ready(page);await inspectVoice(page);await drawHouse(page);
  await page.locator('#hub [data-dismiss]').click();
  await page.locator('#picture').click();await page.locator('#getSnapshot').click();
  await page.waitForFunction(()=>window.saved.done===true);
  expect(await page.evaluate(()=>[window.saved.mime,...Array.from(window.saved.data.slice(0,2),c=>c.charCodeAt(0))]))
    .toEqual(['image/jpeg',255,216]);
  expect(unexpected).toEqual([]);
});
test('album backup across separate installs preserves a learned motion and rejects partial or duplicate imports',async({page,browser})=>{
  await page.goto('/dist/');await ready(page);await drawHouse(page);
  await page.locator('#nickname').fill('Домик');
  await page.locator('#kind').selectOption('fly');
  await page.locator('#rememberHero').click();
  await page.locator('#storeHero').click();
  await expect(page.locator('#hubNote')).toContainText('сохранён');
  await page.reload();await ready(page);
  await page.locator('#openAlbum').click();
  await page.locator('#transfer summary').click();
  await page.locator('#backupAlbum').click();
  const link=page.locator('#backupFiles a');
  await expect(link).toBeVisible();
  const file=await link.evaluate(async a=>(await fetch(a.href)).text());
  const copy=JSON.parse(file);
  expect(copy.body.examples).toHaveLength(1);
  expect(copy.body.heroes).toHaveLength(1);
  const target=await browser.newContext({viewport:{width:360,height:740}});
  try{
    const app=await target.newPage();
    await app.goto('/dist/');await ready(app);await target.setOffline(true);
    app.on('dialog',dialog=>dialog.accept());
    await app.locator('#openAlbum').click();
    await app.locator('#transfer summary').click();
    const upload=async text=>app.locator('#restoreAlbum').setInputFiles({name:'zhivinka.json',mimeType:'application/json',buffer:Buffer.from(text)});
    await upload(file);
    await expect(app.locator('#transferNote')).toContainText('Добавлено героев — 1');
    await expect(app.locator('#collection button').first()).toHaveText('Домик');
    await upload(file);
    await expect(app.locator('#transferNote')).toContainText('Добавлено героев — 0');
    await upload(file.replace('Домик','Иное имя'));
    await expect(app.locator('#transferNote')).toContainText('не загружена');
    await expect(app.locator('#collection>div')).toHaveCount(1);
    await app.reload();await ready(app);await drawHouse(app);
    await expect(app.locator('#kind')).toHaveValue('fly');
  }finally{await target.close()}
});
test('a bedtime book leads to the right playable drawing and another voiced page offline',async({page,context})=>{
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  await page.locator('[data-book=plane]').tap();
  await page.locator('#drawStory').tap();
  const pad=page.locator('#pad');
  await expect(pad).toBeVisible();
  const {x,y,width,height}=await pad.boundingBox();
  await page.mouse.move(x+width*.2,y+height*.3);await page.mouse.down();
  await page.mouse.move(x+width*.7,y+height*.7,{steps:10});await page.mouse.up();
  await page.locator('#finishPen').tap();
  await page.locator('#guessOptions [data-role="bear"]').tap();
  await page.locator('#acceptGuess').tap();
  await page.locator('#storyReturn').tap();
  await expect(page.locator('#storyText')).toContainText('Мишка');
  await expect(page.locator('#storyBox')).toHaveAttribute('data-state','playing');
  await page.locator('#storyBox [data-dismiss]').tap();
  await page.locator('#moreGames').tap();
  await page.locator('[data-page=places]').tap();
  await expect(page.locator('#worlds [data-id="sea"]')).toHaveAttribute('aria-pressed','true');
});
test('create a world, run a family adventure, switch back and keep only the chosen rules',async({page,context})=>{
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#guide').click();await page.locator('#familyReport summary').click();
  await expect(page.locator('#familyScores')).toContainText('выключен');
  await page.locator('#countGames').click();
  await expect(page.locator('#familyScores')).toContainText('нет очков');
  await page.locator('#helpBox .corner').click();
  await page.locator('#homeWorlds').tap();
  await page.locator('#drawWorld').tap();
  const pad=page.locator('#pad');
  const {x,y,width,height}=await pad.boundingBox();
  await page.mouse.move(x+width*.2,y+height*.3);await page.mouse.down();
  await page.mouse.move(x+width*.8,y+height*.7,{steps:10});await page.mouse.up();
  await page.locator('#finishPen').tap();
  await expect(page.locator('#status')).toContainText('частью мира');
  await page.locator('#moreGames').tap();
  await page.locator('#adventure summary').tap();
  await page.locator('#lessonPlan').tap();
  await expect(page.locator('#stageOne')).toHaveValue('size');
  await page.locator('#familyPlan').tap();
  await page.locator('#stageOne').selectOption('count');
  await page.locator('#startAdventure').tap();
  await expect(page.locator('#points')).toHaveText('🐱 1/3 · 0/3');
  await expect(page.locator('#gameBar')).toHaveAttribute('data-active','count');
  await page.locator('[data-game=ball]').tap();
  await expect(page.locator('#points')).toHaveText('0 / 10');
  await page.locator('#moreGames').tap();await page.locator('[data-page=places]').tap();
  await page.locator('#clearWorld').tap();
  await page.reload();await ready(page);await page.locator('#homeWorlds').tap();
  await page.locator('[data-page=games]').tap();
  await page.locator('#adventure summary').tap();
  await expect(page.locator('#stageOne')).toHaveValue('count');
  await expect(page.locator('#twoPlayers')).toBeChecked();
});
test('APK with speech synthesis disabled opens the silver key chest and voices the next choice',async({page,context})=>{
  const apk='android/build/Zhivinka-9.1-Android.apk';
  test.skip(!existsSync(apk),'Build the Android preview first');
  const html=execFileSync('unzip',['-p',apk,'assets/index.html'],{maxBuffer:18*1024*1024});
  const url='https://appassets.androidplatform.net/index.html';
  const unexpected=[];
  page.on('request',req=>{if(/^https?:/.test(req.url())&&req.url()!==url)unexpected.push(req.url())});
  await context.setOffline(true);
  await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.goto(url);await ready(page);await inspectVoice(page,'tap');
  await page.locator('#tour').tap();
  await expect(page.locator('#homeStory')).toHaveClass(/pointed/);
  await expect(page.locator('#tour')).toHaveAttribute('data-state','playing');
  await page.locator('#homeStory').tap();
  await expect(page.locator('#homeStory')).not.toHaveClass(/pointed/);
  await page.locator('#drawStory').tap();
  const pad=page.locator('#pad');
  const {x,y,width,height}=await pad.boundingBox();
  await page.mouse.move(x+width*.2,y+height*.3);await page.mouse.down();
  await page.mouse.move(x+width*.8,y+height*.7,{steps:10});await page.mouse.up();
  await page.locator('#finishPen').tap();
  await expect(page.locator('#guessOptions button')).toHaveCount(41);
  await expect(page.locator('#guessOptions [data-role="chest"]')).toBeVisible();
  await page.locator('#guessOptions [data-role="friend"]').tap();
  await page.locator('#acceptGuess').tap();
  await page.locator('#storyReturn').tap();
  await expect(page.locator('#storyText')).toContainText('серебряный ключик');
  await expect(page.locator('#paths button').first()).toHaveText(/Сундук/);
  await page.locator('#paths [data-prop="chest"]').tap();
  await expect(page.locator('#storyTitle')).toHaveText('Сундук открылся!');
  await expect(page.locator('#storyText')).toContainText('монетки');
  await expect(page.locator('#storyBox')).toHaveAttribute('data-state','playing');
  await expect(page.locator('#propArt')).toBeVisible();
  await page.locator('#paths [data-prop="island"]').tap();
  await expect(page.locator('#storyText')).toContainText('пальмой');
  await expect(page.locator('#storyBox')).toHaveAttribute('data-state','playing');
  await page.locator('#storyBox [data-dismiss]').tap();
  await expect.poll(()=>page.evaluate(()=>window.narrationTest.active)).toEqual(0);
  expect(await page.evaluate(()=>window.narrationTest.peak)).toEqual(1);
  expect(unexpected).toEqual([]);
});

test('a failed audio start can be retried offline without losing the story',async({page,context})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.evaluate(()=>{
    const proto=AudioBufferSourceNode.prototype,start=proto.start;
    proto.start=function(...args){
      proto.start=start;
      throw new DOMException('Audio device could not start', 'InvalidStateError');
    };
  });
  const box=page.locator('#storyBox');
  await page.locator('#homeStory').tap();
  await expect(box).toHaveAttribute('data-state','error');
  await expect(page.locator('#storyText')).toContainText('Звёздочка');
  await expect(page.locator('#readStory')).toContainText('Повторить');
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','playing');
  await expect.poll(()=>page.locator('#storyProgress').evaluate(el=>el.value)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

for(const background of ['visibility','native','bfcache'])test(`${background}: backgrounding suspends the same recorded story at its current position`,async({page,context})=>{
 await page.goto('/dist/');
 await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:15000});
 await context.setOffline(true);
 await page.evaluate(()=>{
   window.starts=[];
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){window.starts.push(args[1]||0);return start.apply(this,args)};
 });
 const box=page.locator('#storyBox');
 await page.locator('#homeStory').tap();
 await expect(box).toHaveAttribute('data-state','playing');
 await expect.poll(()=>page.locator('#storyProgress').evaluate(el=>el.value)).toBeGreaterThan(0);
 await page.evaluate(mode=>{
   if(mode==='native')window.dispatchEvent(new Event('zhivinka:background'));
   else if(mode==='bfcache')window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
   else{
     Object.defineProperty(document,'hidden',{value:true,configurable:true});
     document.dispatchEvent(new Event('visibilitychange'));
   }
 },background);
 await expect(box).toHaveAttribute('data-state','paused');
 const title=await page.locator('#storyTitle').textContent();
 const bookmark=await page.locator('#storyProgress').evaluate(el=>el.value);
 await page.evaluate(mode=>{
   if(mode==='bfcache')window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
 },background);
 await expect(box).toHaveAttribute('data-state','paused');
 expect(await page.locator('#storyProgress').evaluate(el=>el.value)).toBe(bookmark);
 if(background==='native'){
   const progress=await page.locator('#storyProgress').evaluate(el=>el.value);
   await page.evaluate(()=>{
     const original=AudioContext.prototype.resume;
     AudioContext.prototype.resume=function(){
       AudioContext.prototype.resume=original;
       return new Promise(resolve=>{window.finishResume=resolve});
     };
   });
   await page.locator('#readStory').tap();
   await expect(box).toHaveAttribute('data-state','loading');
   await page.evaluate(()=>window.dispatchEvent(new Event('zhivinka:background')));
   await expect(box).toHaveAttribute('data-state','paused');
   expect(await page.locator('#storyProgress').evaluate(el=>el.value)).toBe(progress);
   await page.evaluate(()=>window.finishResume());
   await expect(box).toHaveAttribute('data-state','paused');
 }
 await page.locator('#readStory').tap();
 await expect(box).toHaveAttribute('data-state','playing');
 expect(await page.locator('#storyTitle').textContent()).toBe(title);
 const offsets=await page.evaluate(()=>window.starts);
 expect(offsets.length).toBe(2);
 expect(offsets[1]).toBeGreaterThan(0);
});

test('retrying failed playback after a pause resumes from the bookmark offline',async({page,context})=>{
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.evaluate(()=>{
    const p=AudioBufferSourceNode.prototype,start=p.start;
    const made=new Set();let failed;
    window.resumeOffsets=[];window.outputCount=()=>made.size;
    p.start=function(...args){
      window.resumeOffsets.push(args[1]||0);
      made.add(this.context);
      if(window.resumeOffsets.length===2)failed=this.context;
      if(failed===this.context)throw new DOMException('Output unavailable','InvalidStateError');
      return start.apply(this,args);
    };
  });
  const box=page.locator('#storyBox'),read=page.locator('#readStory'),progress=page.locator('#storyProgress');
  await page.locator('#homeStory').tap();
  await expect(box).toHaveAttribute('data-state','playing');
  const story=await page.locator('#storyText').textContent();
  await expect.poll(()=>progress.evaluate(el=>el.value)).toBeGreaterThan(0);
  await read.tap();await expect(box).toHaveAttribute('data-state','paused');
  const bookmark=await progress.evaluate(el=>el.value);
  await read.tap();await expect(box).toHaveAttribute('data-state','error');
  expect(await progress.evaluate(el=>el.value)).toBeCloseTo(bookmark,6);
  await read.tap();await expect(box).toHaveAttribute('data-state','playing');
  const offsets=await page.evaluate(()=>window.resumeOffsets);
  expect(await page.evaluate(()=>window.outputCount())).toBe(2);
  expect(offsets).toHaveLength(3);expect(offsets[1]).toBeGreaterThan(0);expect(offsets[2]).toBeCloseTo(offsets[1],6);
  expect(await page.locator('#storyText').textContent()).toBe(story);
});

test('backgrounding cancels the adult preview and ignores late generated text',async({page})=>{
  let started,release;
  const generating=new Promise(resolve=>{started=resolve});
  const providerAnswer=new Promise(resolve=>{release=resolve});
  await page.route('**/api/ai/**',async route=>{
    if(route.request().url().endsWith('/providers'))return route.fulfill({json:{providers:[{id:'yandex',label:'YandexGPT'}]}});
    started();await providerAnswer;
    await route.fulfill({json:{text:'Позднее продолжение'}}).catch(()=>{});
  });
  await page.goto('/dist/');await ready(page);await drawHouse(page);
  await page.locator('[data-page=magic]').click();await page.locator('#story').click();
  const original=await page.locator('#storyText').textContent();
  await page.locator('#askAI').click();await page.locator('#aiCode').fill('temporary-access-code');
  await page.locator('#aiStory').click();await generating;
  try{
    await page.evaluate(()=>window.dispatchEvent(new Event('zhivinka:background')));
    await expect(page.locator('#assistantBox')).not.toBeVisible({timeout:1500});
    await expect(page.locator('#aiCode')).toHaveValue('');
  }finally{release();}
  await expect(page.locator('#storyBox')).toBeVisible();
  await expect(page.locator('#storyText')).toHaveText(original);
  await page.locator('#askAI').click();
  await expect(page.locator('#aiAccept')).toBeHidden();
  await expect(page.locator('#aiPreview')).not.toContainText('Позднее продолжение');
});

test('retry opens a new audio context after device loss without losing an offline bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  await expect.poll(()=>page.locator('#storyProgress').evaluate(m=>m.value)).toBeGreaterThan(0);
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','paused');
  const title=await page.locator('#storyTitle').textContent();
  await page.evaluate(()=>window.storyDevices[0].close());
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
});

test('losing the audio device during playback offers an offline retry from the same bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  await expect.poll(()=>page.locator('#storyProgress').evaluate(m=>m.value)).toBeGreaterThan(0);
  await page.evaluate(()=>window.storyDevices[0].close());
  await expect(box).toHaveAttribute('data-state','error',{timeout:2500});
  await expect.poll(()=>page.locator('#storyProgress').evaluate(m=>m.value)).toBeGreaterThan(0);
  expect(await page.evaluate(()=>window.storyOffsets)).toHaveLength(1);
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
});

test('suspended output during an offline story can be resumed with a single tap',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){window.storyOutput=this;return resume.call(this);};
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  await expect.poll(()=>page.locator('#storyProgress').evaluate(m=>m.value)).toBeGreaterThan(0);
  await page.evaluate(()=>window.storyOutput.suspend());
  await expect(box).toHaveAttribute('data-state','error',{timeout:2500});
  expect(await page.evaluate(()=>window.storyOffsets)).toHaveLength(1);
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  const offsets=await page.evaluate(()=>window.storyOffsets);
  expect(offsets).toHaveLength(2);
  expect(offsets[1]).toBeGreaterThan(0);
});

test('one offline retry restores the story when the suspended output can no longer resume',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      if(this===window.failedStoryOutput)return new Promise(()=>{});
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const proof=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  const before=await position();
  await page.evaluate(async()=>{
    window.failedStoryOutput=window.storyDevices[0];
    await window.failedStoryOutput.suspend();
  });
  await expect(box).toHaveAttribute('data-state','error',{timeout:2500});
  expect(await position()).toBeGreaterThanOrEqual(before);
  expect(await page.evaluate(()=>window.storyOffsets)).toHaveLength(1);
  await page.getByRole('button',{name:'Повторить'}).tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(proof);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('repeated taps do not restart an offline story while the audio output opens',async({page,context})=>{
  await page.addInitScript(()=>{
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    window.unlockCalls=0;window.storyCalls=[];
    AudioContext.prototype.resume=function(){
      window.unlockCalls++;
      return new Promise(resolve=>{(window.releaseUnlocks??=[]).push(()=>resume.call(this).then(resolve))});
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyCalls.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','loading');
  const title=await page.locator('#storyTitle').textContent();
  await page.locator('#readStory').tap();
  await page.locator('#readStory').tap();
  expect(await page.evaluate(()=>window.unlockCalls)).toBe(1);
  await page.evaluate(()=>window.releaseUnlocks.forEach(release=>release()));
  await expect(box).toHaveAttribute('data-state','playing');
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyCalls)).toEqual([0]);
  await page.getByRole('button',{name:'Пауза'}).tap();
  await expect(box).toHaveAttribute('data-state','paused');
});

test('a stuck unlock on a running output recovers the same offline bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    const schedule=window.setTimeout.bind(window);
    window.setTimeout=(callback,delay,...args)=>schedule(callback,delay===9000?300:delay,...args);
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      if(this===window.failedStoryOutput)return new Promise(()=>{});
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  await page.getByRole('button',{name:'Пауза'}).tap();
  const before=await position();
  expect(await page.evaluate(()=>{
    window.failedStoryOutput=window.storyDevices[0];
    return window.failedStoryOutput.state;
  })).toBe('running');
  await page.getByRole('button',{name:'Дальше'}).tap();
  await expect(box).toHaveAttribute('data-state','error');
  expect(await position()).toBe(before);
  expect(await page.evaluate(()=>window.storyOffsets)).toHaveLength(1);
  await page.getByRole('button',{name:'Повторить'}).tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('backgrounding a stuck resume offers one-tap offline recovery at the same bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      if(this===window.failedStoryOutput)return new Promise(resolve=>{window.finishStuckResume=resolve});
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  // The shipped self-contained build isolates the audio lifecycle from cache installation.
  await page.goto('/Zhivinka.html');
  await ready(page);
  await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  await page.getByRole('button',{name:'Пауза'}).tap();
  const before=await position();
  await page.evaluate(()=>{window.failedStoryOutput=window.storyDevices[0]});
  await page.getByRole('button',{name:'Дальше'}).tap();
  await expect(box).toHaveAttribute('data-state','loading');
  await page.evaluate(()=>window.dispatchEvent(new Event('zhivinka:background')));
  await expect(box).toHaveAttribute('data-state','paused');
  expect(await position()).toBe(before);
  await page.getByRole('button',{name:'Дальше'}).tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:3000});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
  await page.evaluate(()=>window.finishStuckResume());
  expect(await page.evaluate(()=>window.storyOffsets.length)).toBe(2);
  await expect.poll(position).toBeGreaterThan(before);
});

test('a frozen audio clock offers an offline retry from the same story position',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyOffsets=[];
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyOffsets.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  await expect.poll(()=>page.locator('#storyProgress').evaluate(m=>m.value)).toBeGreaterThan(0);
  await page.evaluate(()=>{
    const device=window.storyDevices[0],last=device.currentTime;
    Object.defineProperty(device,'currentTime',{get:()=>last});
  });
  await expect(box).toHaveAttribute('data-state','error',{timeout:4500});
  expect(await page.evaluate(()=>window.storyOffsets)).toHaveLength(1);
  await page.locator('#readStory').tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2500});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyOffsets)).at(-1)).toBeGreaterThan(0);
});

test('late offline installation is recognized without asking the user to download again',async({page,context})=>{
  await page.addInitScript(()=>{
    const realTimeout=window.setTimeout.bind(window);
    window.setTimeout=(callback,delay,...args)=>realTimeout(callback,delay===25000?300:delay,...args);
    const worker=navigator.serviceWorker;
    const register=worker.register.bind(worker);
    const release=new Promise(resolve=>{window.releaseOfflineInstall=resolve});
    worker.register=async(...args)=>{await release;return register(...args)};
  });
  await page.goto('/dist/');
  await expect(page.locator('#offlineState')).toHaveText(/Загрузка не завершена/);
  await page.evaluate(()=>window.releaseOfflineInstall());
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',null,{timeout:35000});
  await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:35000});
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:15000});
});

test('a controller change invalidates a stale offline verification and preserves the album',async({page})=>{
  await page.goto('/dist/');await ready(page);
  await drawHouse(page);
  await page.locator('#storeHero').click();
  await expect(page.locator('#hubNote')).toContainText('сохранён');
  await page.reload();await ready(page);
  await page.evaluate(()=>{
    const send=ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage=function(message,ports){
      if(message!=='verify')return send.call(this,message,ports);
      ServiceWorker.prototype.postMessage=send;
      window.finishOldCheck=()=>ports[0].postMessage(true);
    };
  });
  await page.locator('#offline').click();
  await page.waitForFunction(()=>typeof window.finishOldCheck==='function');
  const size=await modelState(page,'delete');
  expect(size).toBeGreaterThan(7);
  await page.evaluate(()=>{
    // Browser lifecycle boundary: the old worker's in-flight result cannot
    // authorize readiness for a different controller.
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
    window.finishOldCheck();
  });
  const retry=page.locator('#retryCache');
  await expect(retry).toBeVisible();
  await expect(page.locator('#offline')).not.toHaveAttribute('data-ready','');
  await retry.click();await ready(page);
  expect(await modelState(page)).toBe(size);
  await page.reload();await ready(page);
  await page.locator('#openAlbum').click();
  await expect(page.locator('#collection button').first()).toBeVisible();
});

test('regaining internet during a failed offline check retries without an extra tap',async({page,context})=>{
  await page.goto('/dist/');await ready(page);
  await page.evaluate(()=>{
    const send=ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage=function(message,ports){
      if(message!=='verify')return send.call(this,message,ports);
      ServiceWorker.prototype.postMessage=send;
      window.finishInterruptedOfflineCheck=()=>ports[0].postMessage(false);
    };
    window.offlineOnlineEvents=0;
    window.addEventListener('online',()=>window.offlineOnlineEvents++);
  });
  await context.setOffline(true);
  await page.locator('#offline').click();
  await page.waitForFunction(()=>typeof window.finishInterruptedOfflineCheck==='function');
  await context.setOffline(false);
  await page.waitForFunction(()=>window.offlineOnlineEvents===1);
  await page.evaluate(()=>window.finishInterruptedOfflineCheck());
  await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:5000});
  await expect(page.locator('#retryCache')).toBeHidden();
});

test('offline retry replaces an audio graph that fails to allocate a source, without losing the bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    window.storyDevices=[];window.storyStarts=[];
    const create=AudioContext.prototype.createBufferSource,start=AudioBufferSourceNode.prototype.start;
    AudioContext.prototype.createBufferSource=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      if(this===window.failedStoryOutput)throw new DOMException('unavailable audio output','InvalidStateError');
      return create.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyStarts.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  await page.getByRole('button',{name:'Пауза'}).tap();
  const before=await position();
  expect(await page.evaluate(()=>{
    window.failedStoryOutput=window.storyDevices[0];return window.failedStoryOutput.state;
  })).toBe('running');
  await page.getByRole('button',{name:'Дальше'}).tap();
  await expect(box).toHaveAttribute('data-state','error');
  expect(await position()).toBe(before);
  expect(await page.evaluate(()=>window.storyStarts)).toHaveLength(1);
  await page.getByRole('button',{name:'Повторить'}).tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:3000});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyStarts)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('a story cut short by its output retries from the same offline bookmark',async({page,context})=>{
  await page.addInitScript(()=>{
    const start=AudioBufferSourceNode.prototype.start;
    window.storyStarts=[];
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storySource=this;window.storyStarts.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  const before=await position();
  await page.evaluate(()=>window.storySource.stop());
  await expect(box).toHaveAttribute('data-state','error');
  expect(await position()).toBeGreaterThanOrEqual(before);
  expect(await position()).toBeLessThan(.5);
  await page.getByRole('button',{name:'Повторить'}).tap();
  await expect(box).toHaveAttribute('data-state','playing');
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect((await page.evaluate(()=>window.storyStarts)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('pause during an output interruption stays paused and the next tap resumes offline',async({page,context})=>{
  await page.addInitScript(()=>{
    const interval=window.setInterval.bind(window);
    window.setInterval=(callback,delay,...args)=>interval((...values)=>{
      if(delay!==200||!window.holdStoryPoll)callback(...values);
    },delay,...args);
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    window.storyDevices=[];window.storyStarts=[];
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      if(this===window.interruptedStoryOutput)return new Promise(()=>{});
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyStarts.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  const before=await position();
  await page.evaluate(async()=>{
    window.holdStoryPoll=true;
    window.interruptedStoryOutput=window.storyDevices[0];
    await window.interruptedStoryOutput.suspend();
  });
  await page.getByRole('button',{name:'Пауза'}).tap();
  await expect(box).toHaveAttribute('data-state','paused',{timeout:1500});
  expect(await position()).toBeGreaterThanOrEqual(before);
  expect(await page.evaluate(()=>window.storyStarts)).toHaveLength(1);
  await page.evaluate(()=>{window.holdStoryPoll=false});
  await page.getByRole('button',{name:'Дальше'}).tap();
  await expect(box).toHaveAttribute('data-state','playing',{timeout:2000});
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyStarts)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('a reset output clock can retry the same story offline without losing its place',async({page,context})=>{
  await page.addInitScript(()=>{
    const clock=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'currentTime');
    const resume=AudioContext.prototype.resume,start=AudioBufferSourceNode.prototype.start;
    window.storyDevices=[];window.storyStarts=[];
    Object.defineProperty(BaseAudioContext.prototype,'currentTime',{...clock,get(){
      return this===window.resetStoryOutput?0:clock.get.call(this);
    }});
    AudioContext.prototype.resume=function(){
      if(!window.storyDevices.includes(this))window.storyDevices.push(this);
      return resume.call(this);
    };
    AudioBufferSourceNode.prototype.start=function(...args){
      window.storyStarts.push(args[1]||0);
      return start.apply(this,args);
    };
  });
  await page.goto('/dist/');await ready(page);await context.setOffline(true);
  await page.locator('#homeStory').tap();
  const box=page.locator('#storyBox');
  await expect(box).toHaveAttribute('data-state','playing');
  const title=await page.locator('#storyTitle').textContent();
  const position=()=>page.locator('#storyProgress').evaluate(m=>m.value);
  await expect.poll(position).toBeGreaterThan(.015);
  const before=await position();
  await page.evaluate(()=>{window.resetStoryOutput=window.storyDevices[0]});
  await expect(box).toHaveAttribute('data-state','error');
  expect(await position()).toBeGreaterThanOrEqual(before);
  await page.getByRole('button',{name:'Повторить'}).tap();
  await expect(box).toHaveAttribute('data-state','playing');
  await expect(page.locator('#storyTitle')).toHaveText(title);
  expect(await page.evaluate(()=>window.storyDevices.length)).toBe(2);
  expect((await page.evaluate(()=>window.storyStarts)).at(-1)).toBeGreaterThan(0);
  await expect.poll(position).toBeGreaterThan(before);
});

test('multipart album links appear only when all parts are ready and restore all heroes offline',async({page,browser})=>{
  await page.goto('/dist/');await ready(page);
  await page.evaluate(async()=>{
    const {shelf}=await import('/dist/album.js');
    const heroes=Array.from({length:17},(_,i)=>({width:8,height:8,
      pixels:new Uint8ClampedArray(8*8*4).fill(255),name:'Герой '+i,role:'friend',style:'walk',
      toy:false,hat:'',tint:''}));
    await shelf('import',null,heroes);
  });
  await page.locator('#openAlbum').click();
  await page.locator('#transfer summary').click();
  await page.evaluate(()=>{
    const original=crypto.subtle.digest.bind(crypto.subtle);
    let calls=0;
    crypto.subtle.digest=async(...args)=>{
      if(++calls===3){await new Promise(resolve=>{window.releaseSecondPart=resolve;});}
      return original(...args);
    };
  });
  await page.locator('#backupAlbum').click();
  await page.waitForFunction(()=>typeof window.releaseSecondPart==='function');
  const links=page.locator('#backupFiles a');
  await expect(links).toHaveCount(0);
  await page.evaluate(()=>window.releaseSecondPart());
  await expect(links).toHaveCount(2);
  const copies=await links.evaluateAll(async rows=>Promise.all(rows.map(async a=>(await fetch(a.href)).text())));
  const other=await browser.newContext({viewport:{width:360,height:740}});
  try{
    const app=await other.newPage();
    await app.goto('/dist/');await ready(app);await other.setOffline(true);
    app.on('dialog',dialog=>dialog.accept());
    await app.locator('#openAlbum').click();
    await app.locator('#transfer summary').click();
    const file=(contents,index)=>({name:'Zhivinka-album-'+(index+1)+'.json',mimeType:'application/json',buffer:Buffer.from(contents)});
    const input=app.locator('#restoreAlbum');
    expect(await input.getAttribute('multiple')).not.toBeNull();
    await input.setInputFiles([file(copies[0],0),file('{"damaged":true}',1)]);
    await expect(app.locator('#transferNote')).toContainText('Копия не загружена');
    await expect(app.locator('#collection>div')).toHaveCount(0);
    await input.setInputFiles(copies.map(file));
    await expect(app.locator('#transferNote')).toContainText('Добавлено героев — 17');
    await input.setInputFiles(copies.map(file));
    await expect(app.locator('#transferNote')).toContainText('Добавлено героев — 0');
    await expect(app.locator('#collection>div')).toHaveCount(17);
    await app.reload();await ready(app);await app.locator('#openAlbum').click();
    await expect(app.locator('#collection>div')).toHaveCount(17);
  }finally{await other.close();}
});
