import {expect} from '@playwright/test';

// Observe real Web Audio nodes without replacing playback or simulating a
// successful play. The audio buffers must contain non-silent speech.
export async function inspectVoice(page,method='click'){
  await page.evaluate(()=>{
    Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});
    const stats=window.narrationTest={active:0,peak:0,played:[],stops:0};
    const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop;
    const active=new Set();
    proto.start=function(...args){
      const samples=this.buffer.getChannelData(0);
      const power=samples.reduce((n,x)=>n+x*x,0)/samples.length;
      const result=start.apply(this,args);
      active.add(this);
      stats.active=active.size;stats.peak=Math.max(stats.active,stats.peak);
      stats.played.push([this.context.state,this.buffer.duration,power,args[1]||0]);
      this.addEventListener('ended',()=>{active.delete(this);stats.active=active.size});
      return result;
    };
    proto.stop=function(...args){
      active.delete(this);stats.stops++;stats.active=active.size;
      return stop.apply(this,args);
    };
  });
  const button=page.locator('#homeStory'),box=page.locator('#storyBox');
  await expect(button).toBeInViewport();
  await button[method]();
  await expect(box).toHaveAttribute('data-state','playing');
  await expect(page.locator('#storyText')).toContainText('Звёздочка');
  await expect.poll(()=>page.locator('#storyProgress').evaluate(el=>el.value)).toBeGreaterThan(0);
  await page.locator('#readStory')[method]();
  await expect(box).toHaveAttribute('data-state','paused');
  await page.locator('#readStory')[method]();
  await expect(box).toHaveAttribute('data-state','playing');
  await page.locator('#nextStory')[method]();
  await expect(page.locator('#storyTitle')).toHaveText('Ракета и тишина');
  await expect(box).toHaveAttribute('data-state','playing');
  await page.locator('[data-book=plane]')[method]();
  await expect(page.locator('#storyTitle')).toHaveText('Письмо из моря');
  await expect(box).toHaveAttribute('data-state','playing');
  await box.locator('[data-dismiss]')[method]();
  await expect.poll(()=>page.evaluate(()=>window.narrationTest.active)).toEqual(0);
  const stats=await page.evaluate(()=>window.narrationTest);
  expect(stats.played).toHaveLength(4);
  expect(stats.peak).toEqual(1);
  expect(stats.played[1][3]).toBeGreaterThan(0);
  for(const [state,duration,power] of stats.played){
    expect(state).toEqual('running');
    expect(duration).toBeGreaterThan(15);
    expect(power).toBeGreaterThan(.0001);
  }
}
