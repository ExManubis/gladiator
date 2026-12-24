// A close overhead can put the fitted fist on the wrong side of the
// visible scutum even when the collision rig correctly caught the edge.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
globalThis.self ??= globalThis;
registerHooks({resolve(name,at,next) {
  if (name==='three/webgpu') return {
    url:new URL('../../vendor/three.webgpu.js',import.meta.url).href,
    shortCircuit:true,format:'module'
  };
  return next(name,at);
}});
const { Object3D, Vector3, Matrix4 }=await import('three/webgpu');
const { intercept }=await import('../../src/own/intercept.js');
const position=o=>o.getWorldPosition(new Vector3());
const grip=(hand,blade)=>{
  hand.updateWorldMatrix(true,false);
  blade.updateWorldMatrix(true,false);
  return hand.matrixWorld.clone().invert().multiply(blade.matrixWorld);
};
for (const yaw of [0,1.3,-2.8]) for (const active of [false,true]) {
  const scene=new Object3D(), root=new Object3D(), wall=new Object3D();
  scene.position.set(-7,1.2,3);
  scene.rotation.y=yaw;
  scene.add(root,wall);
  const up=new Object3D(), low=new Object3D(), hand=new Object3D(), sword=new Object3D();
  root.add(up,sword);
  up.add(low);
  low.add(hand);
  up.position.set(-.1,.07,.45);
  low.position.set(.13,-.11,-.26);
  hand.position.set(-.06,.1,-.23);
  sword.position.set(-.03,.06,-.12);
  sword.rotation.x=-1.85;
  sword.updateMatrix();
  sword.matrixAutoUpdate=false;
  const plate={hw:.36,hh:.516,front:-.021,sag:.15};
  const shield={piece:wall,plate,top:.516,back:new Matrix4(),kept:{set:true},on:1};
  const weapon={o:sword,box:{max:{z:.38}},local:new Matrix4()};
  const B={upperarm_r:up,lowerarm_r:low,hand_r:hand};
  const hero={man:{modeR:1},root,hold:{weapon},b:{B,arms:[null,{turn(){}}]}};
  const me={cover:1,man:{bladeWard:active},foe:{man:hero.man,state:'drive'}};
  const before=grip(hand,sword);
  const start=position(hand), sim=structuredClone(me);
  for (const cover of [0,.15]) {
    intercept(shield,hero,{...me,cover});
    assert.ok(start.distanceTo(position(hand))<1e-8);
  }
  intercept(shield,hero,me);
  assert.ok(wall.worldToLocal(position(hand)).z>.06,'knuckles clear the shield');
  assert.ok(wall.worldToLocal(position(sword)).z>.06,'hilt stays outside');
  assert.ok(Math.abs(position(hand).distanceTo(position(low))-hand.position.length())<1e-7);
  assert.ok(Math.abs(position(low).distanceTo(position(up))-low.position.length())<1e-7);
  const after=grip(hand,sword);
  for(let i=0;i<16;i++) assert.ok(Math.abs(before.elements[i]-after.elements[i])<1e-7);
  assert.deepEqual(me,sim,'no additional block or simulated movement');
}
console.log('Overhead cleared both guards with grip and bone lengths intact');
