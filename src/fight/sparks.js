// A handful of hot fragments at a real metal contact. All live streaks
// share one buffer. No emitters, lights or timers survive a bout.
import * as THREE from 'three/webgpu';
import { SUNLIGHT } from '../lightgrid.js';

const CAPACITY = 24, G = 9.81;
const sun = SUNLIGHT.power/Math.PI;
const v = new THREE.Vector3(), right = new THREE.Vector3(), ray = new THREE.Vector3();
const point = new THREE.Vector3(), x = new THREE.Vector3();

export function sparks(scene) {
  const geo = new THREE.BufferGeometry();
  const buffer = () => new THREE.BufferAttribute(new Float32Array(CAPACITY*3*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  const position = buffer(), color = buffer();
  geo.setAttribute('position',position);
  geo.setAttribute('color',color);
  const mat = new THREE.MeshBasicNodeMaterial({ transparent:true, depthWrite:false,
    side:THREE.DoubleSide, vertexColors:true, blending:THREE.AdditiveBlending, fog:false });
  mat.forceSinglePass = true;
  const mesh = new THREE.Mesh(geo,mat);
  mesh.name = mat.name = 'struck metal';
  mesh.renderOrder = 5;
  mesh.visible = mesh.frustumCulled = false;
  scene.add(mesh);
  const pool = Array.from({length:CAPACITY},()=>({
    origin:new THREE.Vector3(), speed:new THREE.Vector3(),age:0,end:0
  }));
  let head=0, seed=7;
  // Do not advance the bout's random sequence when rendering an effect.
  const random = () => (seed = (1664525*seed+1013904223)>>>0)/4294967296;
  function strike(kind,defender,d) {
    if (!d.at || d.same || !d.by) return;
    const edge = (kind==='block' || kind==='parry') && d.blade;
    const rim = kind==='block' && d.rim;
    if (!edge && !rim && kind!=='armour') return;
    const force = Math.min(1.3,Math.max(.35,d.k ?? 1));
    const count = rim ? 2 : d.knock ? 3 : Math.round((edge ? 7 : 5)*force);
    const m = defender.man;
    // Keep the initial spray outside the struck surface. The leading
    // particles follow the cut. The rest tumble away more slowly.
    const facing = x.set(Math.sin(m.yaw),0,Math.cos(m.yaw));
    if (d.dir) v.fromArray(d.dir).normalize();
    else v.copy(facing).negate();
    v.addScaledVector(facing,-v.dot(facing));
    for (let j=0;j<count;j++) {
      const p=pool[head];
      head=(head+1)%CAPACITY;
      p.origin.fromArray(d.at).addScaledVector(facing,.016);
      p.speed.set(random()*2-1,random()*1.8-.68,random()*2-1)
        .addScaledVector(v,j===0 ? 1.65 : .69).addScaledVector(facing,.6).normalize()
        .multiplyScalar((1.05+random()*1.87)*(.67+.34*force));
      p.age = -.014; // the edge takes a fraction of a picture to bite
      p.end = (.066+.091*random())*(rim ? .7 : 1);
      p.width = .002+.003*random();
      p.hot = (edge ? 4.7 : 3.5)*sun*(.6+.6*random());
      p.steel = !!edge;
    }
  }
  function update(dt,eye) {
    let n=0;
    for (const p of pool) {
      if (p.age>=p.end) continue;
      const t = p.age += dt;
      if (t<0 || t>=p.end) continue;
      point.copy(p.origin).addScaledVector(p.speed,t);
      point.y -= .5*G*t*t;
      ray.subVectors(eye,point);
      if (ray.lengthSq()<.29*.29) continue;
      v.copy(p.speed);
      v.y -= G*t;
      const fade=1-t/p.end, heat=p.hot*fade*fade;
      right.crossVectors(v,ray).setLength(p.width*fade);
      position.setXYZ(n,point.x-right.x,point.y-right.y,point.z-right.z);
      position.setXYZ(n+1,point.x+right.x,point.y+right.y,point.z+right.z);
      point.addScaledVector(v,-Math.min(.016,.006+t)*(.4+.6*fade));
      position.setXYZ(n+2,point.x,point.y,point.z);
      const green=(.29+.49*fade)*heat, blue=(p.steel ? .56 : .17)*heat*fade;
      color.setXYZ(n,heat,green,blue);
      color.setXYZ(n+1,heat,green,blue);
      color.setXYZ(n+2,0,0,0);
      n+=3;
    }
    mesh.visible = n>0;
    if (!n) return;
    geo.setDrawRange(0,n);
    position.needsUpdate = color.needsUpdate = true;
  }
  function clear() { scene.remove(mesh); geo.dispose(); mat.dispose(); }
  return {strike,update,clear};
}
