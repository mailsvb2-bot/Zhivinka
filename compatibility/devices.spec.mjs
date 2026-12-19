import {inspectVoice} from './audio.mjs';
import {test,expect} from '@playwright/test';
import {origin} from './origin.mjs';

async function offlineGame({playwright,browserName},info,width,height,play){
  const channel=info.project.name;
  const context=await playwright[browserName].launchPersistentContext(info.outputPath('profile'),{
    channel:['chrome','msedge'].includes(channel)?channel:undefined,
    executablePath:channel==='chromium'?process.env.CHROMIUM:undefined,
    viewport:{width,height},hasTouch:true,isMobile:browserName!=='firefox'
  });
  const {site,disconnect}=await origin();
  try{
    const errors=[];context.on('weberror',issue=>console.error(issue.error()));
    context.on('page',p=>p.on('pageerror',err=>errors.push(err.message)));
    const online=await context.newPage();
    await online.goto(site);
    await expect(online.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:30000});
    await online.close();
    await disconnect();
    await expect(fetch(site+'index.html')).rejects.toThrow();
    // WebKit's protocol offline switch fails navigation before dispatch to
    // the worker. Use a stopped origin and require a worker response below.
    if(browserName!=='webkit')await context.setOffline(true);
    const external=[];
    context.on('request',req=>{
      if(/^https?:/.test(req.url())&&!req.url().startsWith(site))external.push(req.url());
    });
    const page=await context.newPage();
    const response=await page.goto(site+'index.html');
    expect(response.fromServiceWorker()).toBe(true);
    expect(await page.evaluate(()=>fetch('./uncached-probe').then(()=>false,()=>true))).toBe(true);
    await expect(page.locator('#offlineLabel')).toHaveText('Готово без интернета',{timeout:15000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await play(page);
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  }finally{await disconnect();await context.close()}
}

for(const [size,width,height] of [['phone',390,844],['tablet',1180,820]]){
  test(size+' caches, reopens offline, draws, animates, saves, reads and takes a photo',async({playwright,browserName},info)=>{
    await offlineGame({playwright,browserName},info,width,height,drawingAndAlbum);
  });
  test(size+' opens a low-contrast plush from a file when camera access is denied',async({playwright,browserName},info)=>{
    await offlineGame({playwright,browserName},info,width,height,plushAndGames);
  });
}

async function drawingAndAlbum(page){
  await inspectVoice(page,'tap');
  await page.locator('#homeWorlds').tap();
  await expect(page.locator('#worlds button')).toHaveCount(9);
  await page.locator('#worlds [data-id=sea]').tap();
  await expect(page.locator('#augmented')).toBeVisible();
  await page.locator('#cameraBox .camBar [data-dismiss]').tap();
  await drawHouse(page);
  await page.locator('#kind').selectOption('fly');
  await page.locator('#rememberHero').tap();
  await expect(page.locator('#hubNote')).toContainText('Запомнили');
  await page.locator('#storeHero').tap();
  await expect(page.locator('#hubNote')).toContainText('сохранён');
  await page.locator('[data-page=magic]').tap();
  await page.locator('#story').tap();
  await expect(page.locator('#storyText')).not.toBeEmpty();
  await expect(page.locator('#storyBox')).toHaveAttribute('data-state','playing');
  await expect.poll(()=>page.evaluate(()=>window.narrationTest.played.length)).toEqual(5);
  await page.locator('#storyBox [data-dismiss]').tap();
  await page.locator('#hub [data-dismiss]').tap();
  await page.locator('#picture').tap();
  await expect(page.locator('#getSnapshot')).toHaveAttribute('href',/^(blob:|data:image)/);
  await page.reload();
  await page.locator('#openAlbum').tap();
  await page.locator('#collection button').first().tap();
  await expect(page.locator('#augmented')).toBeVisible();
  await page.locator('#moreGames').tap();
  await page.locator('[data-page=friends]').tap();
  await expect(page.locator('#kind')).toHaveValue('fly');
  await page.reload();
  await drawHouse(page);
  await expect(page.locator('#kind')).toHaveValue('fly');
}

async function drawHouse(page){
  await page.locator('#createHero').tap();
  const pad=page.locator('#pad');
  await expect(pad).toBeVisible();
  await pad.scrollIntoViewIfNeeded();
  const rect=await pad.boundingBox();
  for(const path of [
    [[30,90],[105,24],[181,90],[30,90],[30,181],[181,181],[181,90]],
    [[93,181],[93,131],[123,131],[123,181]]
  ]){
    for(const [i,[u,v]] of path.entries()){
      await page.mouse.move(rect.x+u*rect.width/210,rect.y+v*rect.height/210,{steps:i?5:1});
      if(!i)await page.mouse.down();
    }
    await page.mouse.up();
  }
  await page.locator('#finishPen').tap();
  await expect(page.locator('#augmented')).toBeVisible();
  await page.locator('#moreGames').tap();
  await page.locator('[data-page=friends]').tap();
  await expect(page.locator('#heroRole')).toHaveValue('house');
}

async function plushAndGames(page){
  // Supply an entirely synthetic image through the real file chooser.
  const data=await page.evaluate(()=>{
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      async getUserMedia(){throw new DOMException('Denied','NotAllowedError')}
    }});
    const canvas=document.createElement('canvas');
    canvas.width=400;canvas.height=500;
    const c=canvas.getContext('2d');
    c.fillStyle='#dedede';c.fillRect(0,0,400,500);
    c.fillStyle='#d5d5d5';
    for(const [x,y,a,b] of [[158,140,25,77],[242,140,25,77],[200,210,86,70],[200,310,64,80],[162,378,34,29],[238,378,34,29]]){
      c.beginPath();c.ellipse(x,y,a,b,0,0,7);c.fill();
    }
    c.fillStyle='#333';
    for(const x of [171,229]){c.beginPath();c.arc(x,205,6,0,7);c.fill()}
    return canvas.toDataURL().split(',')[1];
  });
  await page.locator('#openToy').tap();
  await expect(page.locator('#cameraError')).toContainText('Разреши доступ');
  const pending=page.waitForEvent('filechooser');
  await page.locator('#noCam .choose').tap();
  await (await pending).setFiles({name:'plush.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  const editor=page.locator('#toyBox');
  await expect(page.locator('#photoToy:visible, #toyBox:visible')).toBeVisible();
  if(!await editor.isVisible())await page.locator('#photoToy').tap();
  await page.locator('#autoToy').tap();
  await expect(editor).toBeHidden();
  await expect(page.locator('#photoToy')).toHaveText('Обвести игрушку');
  await page.locator('#playOffline').tap();
  await expect(page.locator('#fixToy')).toBeVisible();
  await expect(page.locator('#castCount')).toContainText('1');
  for(const mode of ['sky','ball']){
    await page.locator('[data-game='+mode+']').tap();
    await expect(page.locator('#gameBar')).toHaveAttribute('data-active',mode);
    await expect(page.locator('#score')).toBeVisible();
  }
  await page.locator('#moreGames').tap();
  await page.locator('#quests [data-id=bubble]').tap();
  await expect(page.locator('#gameBar')).toHaveAttribute('data-active','bubble');
  await page.locator('#picture').tap();
  await expect(page.locator('#getSnapshot')).toHaveAttribute('href',/^(blob:|data:image)/);
  await expect.poll(()=>page.locator('#snapshot').evaluate(img=>img.naturalWidth)).toBeGreaterThan(100);
}
