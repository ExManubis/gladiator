// Take matched portrait stills with the game's camera, skin and animation.
import {chromium} from 'playwright-core';
import {mkdirSync, writeFileSync} from 'node:fs';
const dir = process.argv[2] ?? '/tmp/portraits';
mkdirSync(dir, {recursive:true});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage({viewport:{width:600,height:700}});
  await page.route('**/src/features.js', route => route.fulfill({
    contentType:'text/javascript',body:"export const FEATURES=[['Arena','./arena.js','addArena']];"
  }));
  await page.goto(`http://localhost:${process.env.PORT || 5240}/?webgl&low&still&nowarm&plain`);
  await page.waitForFunction(()=>document.body.classList.contains('ready'), null, {timeout:900000});
  const pics = await page.evaluate(async () => {
    const {THREE:T,scene,camera,renderer:r,arena,sun} = colosseum.ctx;
    const {setSeed} = await import('/src/arena_man.js');
    const {makeHero} = await import('/src/hero.js');
    const stage = new T.Scene();
    for (const o of [...scene.children]) if (o.name==='sand') stage.add(o);
    const key = new T.DirectionalLight(sun.color,sun.intensity);
    key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.bias=-.00035;
    key.shadow.normalBias=.003;
    Object.assign(key.shadow.camera,{left:-.55,right:.55,top:.55,bottom:-.55,near:1,far:45});
    key.shadow.camera.updateProjectionMatrix();
    stage.add(key,key.target);
    stage.background=new T.Color('#867156');
    r.toneMappingExposure=.30;
    const result = {};
    for (const [label, opts] of [['before',{body:'att'}],['after',{}]]) {
      setSeed(8);
      const h=await makeHero('attendant',opts);
      stage.add(h.root);
      h.show(true);
      h.level(4);
      h.man.setBase('stand');
      h.man.place(-12,10,Math.PI,arena.sand);
      for(let i=0;i<45;i++){h.man.update(1/60);h.draw(i/60)}
      h.root.updateMatrixWorld(true);
      const head=h.b.B.head, rot=head.getWorldQuaternion(new T.Quaternion());
      const target=head.localToWorld(new T.Vector3(0,.076,.063));
      camera.fov=26;
      camera.aspect=600/700;
      camera.near=.025;
      camera.updateProjectionMatrix();
      key.target.position.copy(target);
      key.position.copy(target).add(new T.Vector3(-7,9,10).applyQuaternion(rot));
      for(const [view,a] of [['front',0],['turn',-.72],['profile',-1.53]]) {
        camera.position.copy(target).add(new T.Vector3(.82*Math.sin(a),.154,.82*Math.cos(a)).applyQuaternion(rot));
        camera.lookAt(target);
        r.render(stage,camera);
        result[label+'-'+view]=r.domElement.toDataURL();
      }
      stage.remove(h.root);
    }
    return result;
  });
  for (const [name,data] of Object.entries(pics))
    writeFileSync(`${dir}/${name}.png`, Buffer.from(data.split(',')[1],'base64'));
} finally {
  await browser.close();
}
