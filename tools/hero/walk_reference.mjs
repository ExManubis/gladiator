// Feed posed joint centres to walk_reference.py without warming the renderer.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Quaternion, Vector3 } from '../../vendor/three.core.js';
import { arena, man, moves } from '../fight/setup.mjs';

arena.setSeed(8);
const data = inflateSync(readFileSync(new URL('../../assets/hero/body_att.bin.z',import.meta.url)));
const h = JSON.parse(data.subarray(4,4+data.readUInt32LE(0)));
const joints = moves.jointList(Object.fromEntries(h.bones.map((name,i)=>[name,h.joint[i]])));
const actor = new moves.HeroMan('attendant',joints,man('attendant').gear);
actor.setBase('walk');
actor.place(0,0,0);
actor.walks = true;
actor.wantZ = 1.65;
const frames = [];
for(let i=0;i<360;i++){
  actor.update(1/60);
  if(i<90) continue;
  const {X,G,toe,toeR} = actor.body;
  const points = moves.CORE.map((_,j)=>Array.from(X.slice(j*3,j*3+3)));
  for (const [j,offset] of [[16,toe],[19,toeR]]) {
    const turn = new Quaternion().fromArray(G,j*4);
    points.push(new Vector3(...offset).applyQuaternion(turn).add(new Vector3(...points[j])).toArray());
  }
  frames.push({points,z:actor.z});
}
console.log(JSON.stringify(frames));
