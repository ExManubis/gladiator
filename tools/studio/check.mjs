// Exercise the real two-pane Studio in Chromium. Start npm run studio first.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1100,height:720}});
page.setDefaultTimeout(480000);
const errors=[];
const warn=msg=>{console.error(msg);errors.push(msg);};
page.on('pageerror',e=>warn(e.message));
page.on('console',m=>{if(m.type()==='error')warn(m.text().slice(0,200));});
page.on('response',r=>{if(r.status()>=400)warn(r.url());});
const ready=async()=>{
  await page.waitForFunction(()=>window.studioReady||document.querySelector('#busy')?.textContent.includes('retry'));
  assert.ok(await page.evaluate(()=>window.studioReady),await page.textContent('#busy'));
  console.log('Ready',await page.textContent('#name'),await page.textContent('#info'));
};
const snap=async name=>{
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+name+'.png'});
};
const at=async n=>page.waitForFunction(n=>document.getElementById('time').textContent.endsWith(' '+n+'f'),n);
try {
  const fast=process.argv.includes('--joints');
  const base='http://127.0.0.1:'+(process.env.PORT||5198)+'/';
  const path=base+(fast?'?joints=1&':'?');
  if(!process.argv.includes('--bout')){
  await page.goto(path+'mode=motion&who=referee&scene=watch&compare=1&f=64');
  await ready();
  await at(64);
  assert.equal(await page.locator('iframe').count(),2);
  await snap('compare');
  assert.match(await page.textContent('#distances'),/Working/);
  assert.ok(await page.locator('#landings button').count()>0);
  await page.click('#next');await at(65);
  await page.click('#prev');await at(64);
  await page.click('#link');
  assert.equal(new URL(page.url()).searchParams.get('f'),'64');
  const download=page.waitForEvent('download');await page.click('#snap');
  const png=await download;
  assert.equal(await png.failure(),null);
  if(process.env.CAPTURE)await png.saveAs(process.env.CAPTURE+'/capture.png');
  console.log('Comparison, step, rewind, link and PNG OK');
  await page.goto(path+'mode=model&who=attendant&view=face&f=10');
  await ready();await snap('portrait');
  await page.click('#play');
  await page.waitForFunction(()=>Number(document.querySelector('#frame').value)>10);
  await page.click('#play');
  await page.click('#entrance');
  }else await page.goto(path+'mode=entrance&who=murmillo&view=gate&f=95');
  await ready();await snap('entrance');
  await page.click('#combat');await ready();
  await page.locator('#frame').evaluate(x=>{x.value=90;x.dispatchEvent(new Event('input'));});
  await at(90);
  assert.match(await page.textContent('#info'),/2 attacks/);
  await snap('combat');
  const outcome=()=>page.frames()[1].evaluate(()=>{
    const f=window.colosseum.fight;
    const {thrown,hits,blocked,missed}=f.me.stats;
    return [thrown,hits,blocked,missed,f.me.state,Math.round(f.me.far()*100)];
  });
  const first=await outcome();
  await page.click('#start');await ready();await at(0);
  await page.locator('#frame').evaluate(x=>{x.value=90;x.dispatchEvent(new Event('input'));});
  await at(90);
  assert.deepEqual(await outcome(),first,'Input replay changed the exchange');
  await page.click('#record');await ready();await page.keyboard.down('j');
  await page.waitForFunction(()=>Number(document.querySelector('#frame').value)>12);
  await page.keyboard.up('j');await page.click('#record');
  const events=await page.evaluate(()=>JSON.parse(localStorage['gladiatores.take']));
  assert.deepEqual(events.map(x=>x.slice(1)),[['KeyJ',1],['KeyJ',0]]);
  assert.deepEqual(errors,[]);
  console.log('Studio passed');
}finally{await browser.close();}
