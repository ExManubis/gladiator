import { forgeWeapon } from './hero_weapons.js';
// Work in rest space, keeping the kit's grip, reach and helmet mounts.
const ramp = x => Math.min(1, Math.max(0, x));
const bell = x => Math.exp(-x*x);
export function finishKit(T, root, kind, kitMaterial, far) {
  root.updateMatrixWorld(true);
  const grip = root.getObjectByName('grip_r');
  const blade = new T.Matrix4().makeRotationX(Math.PI/2);
  const local = grip && blade.multiply(grip.matrixWorld.clone().invert());
  const p = new T.Vector3(), q = new T.Vector3();
  let changed = 0, most = 0;
  root.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.name === 'hair') return;
    const name = m.parent.name, helmet = name === 'helmet_q';
    if (!helmet) {
      const type = name==='sword_q' ? (kind==='thraex' ? 'sica' : 'gladius')
        : ({spear_q:'spear', trident_q:'trident', dagger_q:'dagger'})[name];
      if (!type) return;
      const dagger = type==='dagger' && root.getObjectByName('grip_r_dagger');
      const frame = dagger ? new T.Matrix4().makeRotationX(Math.PI/2).multiply(dagger.matrixWorld.clone().invert()) : local;
      if (frame) forgeWeapon(T,m,frame.clone().multiply(m.matrixWorld),kitMaterial,far,type);
      return;
    }
    const to = m.parent.parent.matrixWorld.clone().invert().multiply(m.matrixWorld);
    const back = to.clone().invert(), g = m.geometry, N = g.attributes.normal;
    // The rolled front edge can already be at +32767 in the packed
    // mesh. Moving it even a fraction further wrapped it through the cap.
    const packed = g.attributes.position;
    const P = new T.Float32BufferAttribute(new Float32Array(packed.count * 3), 3);
    for (let i=0; i<packed.count; i++) P.setXYZ(i, packed.getX(i), packed.getY(i), packed.getZ(i));
    g.setAttribute('position', P);
    const weight = new Float32Array(P.count);
    let used = false;
    for (let i=0; i<P.count; i++) {
      p.fromBufferAttribute(P,i).applyMatrix4(to);
      const {x,y,z} = p;
      // The pursuit fighter's pupils sit 80 mm above the head
      // joint. The centres of the two openings were above his upper
      // lids. Move rim, lining and cheek together at both resolutions.
      const fit=kind==='secutor' ? ramp((z-.045)/.052)
        *ramp((y-.009)/.061)*ramp((.178-y)/.066) : 0;
      p.y-=.0116*fit;
      p.x-=Math.sign(x)*.0037*ramp(Math.abs(x)/.019)
        *ramp((.107-Math.abs(x))/.047)*fit;
      // A low raised rib on the crown and two short flanking ridges.
      if (!fit && (y<.10 || z<-.125)) continue;
      q.fromBufferAttribute(N,i).transformDirection(to);
      const outer = ramp((q.y-.12)*2) * ramp((y-.10)/.06) * ramp((.242-y)/.038);
      const rib = bell(x/.009) + .52*bell((Math.abs(x)-.038)/.007);
      // Chased band around the dome, with recessed channels framing it.
      const band = bell((y-.133)/.004)-.56*bell((y-.141)/.003);
      p.addScaledVector(q,outer*(.0031*rib+.0017*band*ramp((Math.abs(x)-.05)/.025)));
      const d = Math.hypot(p.x-x,p.y-y,p.z-z);
      if (d<.00003) continue;
      most=Math.max(most,d); changed++; used=true;
      p.applyMatrix4(back);
      P.setXYZ(i,p.x,p.y,p.z);
      weight[i]=ramp(d/.0004)*.75;
    }
    if (!used) return;
    // Keep baked seam normals outside the worked surface.
    const temp = new T.BufferGeometry();
    temp.setAttribute('position',P); temp.setIndex(g.index); temp.computeVertexNormals();
    for (let i=0;i<P.count;i++) if (weight[i]) {
      p.fromBufferAttribute(N,i); q.fromBufferAttribute(temp.attributes.normal,i);
      if (p.dot(q) > .5) p.lerp(q,weight[i]).normalize();
      N.setXYZ(i,p.x,p.y,p.z);
    }
    g.boundingBox = g.boundingSphere = null;
  });
  return {changed, most};
}
