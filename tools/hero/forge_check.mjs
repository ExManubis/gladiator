import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { loadGlb } from '../../src/hero_glb.js';
import { finishKit } from '../../src/hero_forge.js';
globalThis.fetch = async path => new Response(await readFile(new URL(path)));
const material = new T.MeshStandardMaterial();
for (const kind of ['murmillo','thraex','secutor','retiarius','provocator','hoplomachus']) {
  for (const lod of ['', '_lod']) {
    const root = await loadGlb(T,'assets/hero/kit_'+kind+lod+'.glb.z',()=>material);
    const grip = root.getObjectByName('grip_r').matrixWorld.clone();
    const {changed, most} = finishKit(T,root,kind);
    assert.ok(changed>0 && most<=.00321, kind+' displacement '+most);
    root.updateMatrixWorld(true);
    assert.ok(root.getObjectByName('grip_r').matrixWorld.equals(grip));
    root.traverse(m => {
      if (!m.isMesh) return;
      m.geometry.computeBoundingSphere();
      assert.ok(Number.isFinite(m.geometry.boundingSphere.radius));
    });
    console.log(kind+lod,changed,'vertices, max', (1000*most).toFixed(2),'mm');
  }
}
