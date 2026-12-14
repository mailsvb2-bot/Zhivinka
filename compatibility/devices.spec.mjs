import {test,expect} from '@playwright/test';
import {origin} from './origin.mjs';
for(const [size,width,height] of [['phone',390,844],['tablet',1180,820]]){
  test(size+' caches, reopens offline, draws, animates, saves, reads and takes a photo',async({playwright,browserName},info)=>{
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
      await drawHouse(page);
      await page.locator('#kind').selectOption('fly');
      await page.locator('#rememberHero').tap();
      await expect(page.locator('#hubNote')).toContainText('Запомнили');
      await page.locator('#storeHero').tap();
      await expect(page.locator('#hubNote')).toContainText('сохранён');
      await page.locator('[data-page=magic]').tap();
      await page.locator('#story').tap();
      await expect(page.locator('#storyText')).not.toBeEmpty();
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
      expect(external).toEqual([]);
      expect(errors).toEqual([]);
    }finally{await disconnect();await context.close()}
  });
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
