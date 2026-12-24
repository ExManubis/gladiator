import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
registerHooks({resolve(name,at,next) {
  if (name==='three/webgpu' || name==='three/tsl') return {
    url:new URL('../../vendor/'+name.replace('/','.')+'.js',import.meta.url).href,
    shortCircuit:true,format:'module'
  };
  return next(name,at);
}});
const { Scene, Vector3 } = await import('three/webgpu');
const { sparks } = await import('../../src/fight/sparks.js');
const scene=new Scene(), defender={man:{yaw:0}}, eye=new Vector3(0,1.67,1);
const d={by:{}, at:[0,1.5,0], k:1, dir:[.9,-.3,-.25]};
for (const hz of [30,60,144]) {
  const effects=sparks(scene), mesh=scene.children[0];
  const draw=()=>effects.update(1/hz,eye);
  for (const kind of ['miss','block','wound','parry']) {
    effects.strike(kind,defender,d);
    for(let i=0;i<5;i++){draw();assert.equal(mesh.visible,false);}
  }
  for(const [kind,more] of [['armour',{}],['block',{rim:true}],['parry',{blade:true}]]) {
    effects.strike(kind,defender,{...d,...more});
    effects.strike(kind,defender,{...d,...more,same:true});
    let shown=0;
    for(let i=0;i<hz*.27;i++){
      draw();
      if (!mesh.visible) continue;
      shown++;
      const g=mesh.geometry, count=g.drawRange.count;
      assert.ok(count>0 && count<=3*(more.rim?2:more.blade?7:5));
      for(let j=0;j<count;j++){
        const w=new Vector3().fromBufferAttribute(g.attributes.position,j);
        assert.ok(w.distanceTo(new Vector3(...d.at))<.64);
        assert.ok(g.attributes.color.getX(j)>=0);
      }
    }
    assert.ok(shown>0 && shown/hz<.2);
    assert.equal(mesh.visible,false);
  }
  for(let n=0;n<128;n++) effects.strike('armour',defender,d);
  effects.update(.02,eye);
  assert.equal(mesh.geometry.drawRange.count,24*3);
  assert.ok(mesh.material.depthTest && !mesh.material.depthWrite);
  effects.clear();
  assert.equal(scene.children.length,0);
}
console.log('Metal-only particles stay local, expire and release the geometry at 30, 60 and 144 Hz');
