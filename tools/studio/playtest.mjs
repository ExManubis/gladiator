// Check the packed build on loopback. npm run playtest -- --logic
// skips reflection baking, warmup and final draw for software-only CI hosts.
// The default path exercises the packed page unchanged.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const E=process.env, browser=await chromium.launch({executablePath:E.CHROME||'/usr/bin/chromium',timeout:120000,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const logic=process.argv.includes('--logic');
const pg=await browser.newPage({viewport:{width:720,height:432},deviceScaleFactor:1});
pg.setDefaultTimeout(750000);
const t0=Date.now(),errors=[], stamp=()=>Math.round((Date.now()-t0)/1000);
const warn=(s)=>{errors.push(s);console.log('ERROR',stamp(),s.slice(0,320))};
pg.on('pageerror',e=>warn(e.message+e.stack?.slice(0,312)));
pg.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))warn(m.text());else if(m.type()==='warning'&&!/GPU stall|ReadPixels|iridescenceThicknessRange|_DEBUG_RENDERER_INFO|deprecated|Texture .*resized/.test(m.text()))console.log('warning',m.text().slice(0,113));});
pg.on('response',resp=>{if(resp.status()>=400&&!resp.url().endsWith('favicon.ico'))warn(resp.url()+' status '+resp.status());});
pg.on('crash',()=>warn('page crashed'));
let line='';
await pg.exposeFunction('progressMsg',s=>{if(s!==line){line=s;console.log(stamp(),s)}});
await pg.addInitScript(()=>{
 addEventListener('securitypolicyviolation',e=>window.progressMsg('SECURITY '+e.violatedDirective+' '+e.blockedURI));
 document.addEventListener('DOMContentLoaded',()=>{
   let e=document.getElementById('step');if(e)new MutationObserver(()=>window.progressMsg(e.textContent)).observe(e,{childList:true,subtree:true,characterData:true});
 });
});
const data=()=>pg.evaluate(()=>{
 const g=window.colosseum,c=g?.ctx,f=c?.fight;
 return {missing:g?.missing,ready:g?.state?.ready,failed:g?.state?.failed,fight:f?.mode,bout:f?.bout?.state,step:document.getElementById('step')?.textContent,
  buttons:[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')).map(e=>[e.textContent.trim().slice(0,55),e.disabled]).slice(0,16),
  body:document.body.className};
});
try{
 if(logic)await pg.route('**/src/game.js',async route=>{
  const result=await route.fetch({timeout:300000});
  const body=await result.text();
  const patched=body.replace('async function warm(ctx){','async function warm(ctx){return;')
    .replace('function arenaEnv(renderer,sky,dir){','function arenaEnv(renderer,sky,dir){return null;')
    .replace('ctx.env=pm.fromScene(s2,0,1,3e3).texture','ctx.env=null');
  if(patched===body){warn('Could not skip warmup');return route.continue();}
  await route.fulfill({response:result,body:patched});
 });
 const route=E.ROUTE||(logic?'?webgl&still&low&least&nowarm&without=addCity,addSchool':'?webgl&still&low');
 await pg.goto('http://127.0.0.1:'+(E.PORT||5197)+'/'+route,{waitUntil:'domcontentloaded'});
 await pg.waitForFunction(()=>window.colosseum?.state?.ready||document.getElementById('step')?.textContent?.includes('could not start'),null,{timeout:2400000});
 const first=await data();
 assert.ok(await pg.evaluate(()=>document.documentElement.hasAttribute('data-packed')),'Use a packed build');
 console.log(stamp(),'initial',JSON.stringify(first));
 assert.ok(first.ready && !first.failed);assert.deepEqual(first.missing,[]);
 await pg.waitForFunction(()=>document.getElementById('fight')?.getClientRects().length>0);await pg.locator('#fight').click({timeout:65000});
 await pg.waitForFunction(()=>window.colosseum.ctx.fight.mode==='menu');
 console.log(stamp(),'choose',JSON.stringify(await data()));
 await pg.evaluate(()=>{let f=window.colosseum.ctx.fight;
 if(f.settings.cutBy!=='directional')throw Error('wrong default');
});
 for(let i=0;i<3;i++){
   let mode=await pg.evaluate(()=>window.colosseum.ctx.fight.mode);
   if(mode!=='menu')break;
   await pg.waitForTimeout(950);
   const entered=await pg.evaluate(()=>{
    const opts=[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length&&!e.closest('[hidden]')&&!e.disabled&&e.textContent.includes('Into the arena'));
    if(!opts.length)return false;
    const button=opts.find(b=>b.closest('.brief'))||opts.find(b=>b.closest('.pick'))||opts[0]; button.click();return button.closest('section')?.className||'closed';
   });
   console.log(stamp(),'enter',i,entered,JSON.stringify(await data()));
 }
 await pg.waitForFunction(()=>window.colosseum.ctx.fight.mode==='bout',null,{timeout:35000});
 console.log(stamp(),'started');
 let log=await pg.evaluate(()=>{
   const g=window.colosseum,c=g.ctx,f=c.fight;
   let t=0;
   const tick=()=>{for(const u of c.updates)u(1/60,t);c.view?.();t+=1/60;};
   const firstStage=f.bout.state;
   for (let i=0;i<1120&&f.bout.state!=='fight';i++){
    if(i===4)f.input.down('Space');
    if(i===60)f.input.up('Space');
    if(i===90)f.input.tap('Space');
    if(i===130&&f.bout.state==='enter')c.intro?.skip(true);
    if(i===160&&f.bout.state==='enter')c.intro?.skip(false);
    if(i%45===0)window.progressMsg('in '+i+' '+f.bout.state+' '+c.intro?.beat+' '+f.me.man.x);
    tick();
   }
   if(f.bout.state!=='fight')throw Error('entrance did not end');
   const meters=[...document.querySelectorAll('.vitals [role=meter]')].map(e=>[e.getAttribute('aria-label'),e.getAttribute('aria-valuenow')]);
   const strikeVia=(k,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:k,bubbles:true}));
   const a=f.me.man,b=f.foe.man,dir=Math.atan2(b.x-a.x,b.z-a.z);
   b.place(a.x+Math.sin(dir)*1.47,a.z+Math.cos(dir)*1.47,dir+Math.PI);
   f.view.pitch=-.15;

   const thrown=f.me.stats.thrown,report=[];
   const mat=()=>[...g.camera.matrixWorld.elements, ...c.arena.actors.find(x=>x.man===b).root.matrixWorld.elements].every(Number.isFinite);
   if(!mat())throw Error('invalid pose');
   for(let j=0;j<90;j++){
     if(j===1) f.input.turn(.145,0,f.input.now);
     if(j===5)strikeVia('KeyJ',true);
     if(j===15)f.input.turn(.016,-.024,f.input.now);
     if(j===24)strikeVia('KeyJ',false);
     if(j===33){strikeVia('KeyE',true);strikeVia('KeyE',false);}
     tick();if(!mat())throw Error("Nonfinite matrix "+j);
     if(j%8===0)report.push([j,f.me.state,f.me.line,f.me.impact?.material,f.foe.state,f.me.stats.thrown]);
   }
   const audio=c.sound?.mixer;
   return {firstStage,meters,controls:f.settings.cutBy,thrown:f.me.stats.thrown-thrown,mode:f.mode,state:f.bout.state,cam:g.camera.position.toArray(),pose:!!c.arena.actors.find(x=>x.man===b)?.boutPose,report,audio:!!audio,contact:audio?.buf?.contact?.duration};
 });
 console.log(stamp(),'attacks',JSON.stringify(log));
 console.log('attack check',log.thrown,log.pose,log.cam.every(Number.isFinite));
 if(!logic){
   console.log(stamp(),'drawing the arena');
   await pg.evaluate(async ()=>{const g=window.colosseum;g.adapt(9);await g.render(0);console.log('drawn')});
   if(E.CAPTURE)await pg.screenshot({path:E.CAPTURE});
   console.log(stamp(),'drawn');
 }
 await pg.waitForTimeout(650);await pg.keyboard.press('Escape');
 await pg.evaluate(()=>{const c=window.colosseum.ctx;for(let i=0;i<3;i++){for (const u of c.updates)u(1/60,1/60);c.view?.();}});
 let paused=await data();
 console.log(stamp(),'paused',JSON.stringify(paused));
 assert.equal(paused.fight,'pause');
 await pg.waitForTimeout(650);await pg.keyboard.press('Escape');
 await pg.evaluate(()=>{const c=window.colosseum.ctx;for(let i=0;i<3;i++){for (const u of c.updates)u(1/60,1/60);c.view?.();}});
 console.log(stamp(),'resume',JSON.stringify(await data()));
 assert.equal((await data()).fight,'bout');
 const cleanup=await pg.evaluate(()=>{
 const g=window.colosseum,c=g.ctx,f=c.fight,actors=c.arena.actors;
 const state=()=>[actors.filter(a=>!!a.boutPose).length,g.scene.children.filter(a=>a.name==='struck metal').length];
 let samples=[state()]; f.again();samples.push(state());
 f.leave();samples.push(state());return samples;
 });
 console.log('cleanup',JSON.stringify(cleanup));
 console.log(stamp(),'leave',JSON.stringify(await data()));
 assert.equal((await data()).fight,'off');
 assert.equal(errors.length,0);assert.equal(log.controls,'directional');assert.equal(log.meters.length,2);
 assert.deepEqual(cleanup,[[1,1],[1,1],[0,0]]);assert.ok(log.thrown>=2&&log.pose&&log.cam.every(Number.isFinite));
 console.log('Packed playtest passed',logic?'(logic only)':'(rendered)',stamp());
} catch(e) {console.error('test error',e.message,e.stack?.slice(0,460));console.log('state',JSON.stringify(await data().catch(()=>({}))));process.exitCode=1;}
finally{await browser.close();}
