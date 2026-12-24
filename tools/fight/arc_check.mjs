// Sweep the displayed blade through camera space on the actual first-person rig.
// Prints normalized device coordinates. A full screen spans two units.
import assert from 'node:assert/strict';
import { THREE, stage } from './own_stage.mjs';
const cases = {cutR:'KeyJ', cutL:'KeyH', cutD:'KeyR', cutU:'KeyT', thrust:'KeyE'};
const tip = new THREE.Vector3();
for (const kind of process.argv.length > 2 ? process.argv.slice(2) : ['murmillo','thraex','secutor','retiarius']) {
  const S = await stage(kind), {f, camera, hero} = S;
  const {o,local,box} = hero.hold.weapon, blade = local.clone().invert();
  for (const [line,key] of Object.entries(cases)) {
    if (kind==='retiarius' && line==='cutU') continue;
    if (f.mode!=='off') f.leave();
    S.again(); f.settings.cutBy='buttons'; f.start(kind,1);
    f.bout.minds[f.bout.minds.findIndex(Boolean)] = { think() {
      const me=f.me.man, m=f.foe.man;
      Object.assign(f.foe.order,{yaw:Math.atan2(me.x-m.x,me.z-m.z),pitch:-.1,right:0,forward:0,cover:false,strike:false,net:false,bash:false});
    }};
    for (let i=0;i<1200 && f.bout.state!=='fight';i++) S.go(1/60);
    assert.equal(f.bout.state,'fight');
    for(let i=0;i<22;i++) S.go(1/60);
    const trace=[];
    let active=false;
    for(let n=0;n<57;n++) {
      if(n===1) f.input.down(key);
      if(n===11) f.input.up(key);
      S.go(1/60);
      camera.updateMatrixWorld(true); o.updateWorldMatrix(true,false);
      tip.set(0,0,box.max.z).applyMatrix4(blade).applyMatrix4(o.matrixWorld).project(camera);
      assert.ok(tip.toArray().every(Number.isFinite));
      if(f.me.state==='drive') {
        active=true;
        if(line==='thrust') assert.ok(['low','over','thrust'].includes(f.me.line)); else assert.equal(f.me.line,line);
      }
      trace.push([n,f.me.state, ...tip.toArray().map(v=>+v.toFixed(4))]);
    }
    assert.ok(active,kind+' '+line);
    console.log(JSON.stringify({kind,line,trace}));
  }
}
