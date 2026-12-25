// Small changes to the cross sections in rest space. Length, edge path,
// grip and the mounting point of each helmet stay as supplied by the kit.
const ramp = x => Math.min(1, Math.max(0, x));
const bell = x => Math.exp(-x*x);
export function finishKit(T, root, kind) {
  root.updateMatrixWorld(true);
  const grip = root.getObjectByName('grip_r');
  const blade = new T.Matrix4().makeRotationX(Math.PI/2);
  const local = grip && blade.multiply(grip.matrixWorld.clone().invert());
  const p = new T.Vector3(), q = new T.Vector3();
  let changed = 0, most = 0;
  root.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.name === 'hair') return;
    const name = m.parent.name, helmet = name === 'helmet_q';
    if (!helmet && !(local && /^(sword|trident)_q$/.test(name))) return;
    const to = helmet ? m.parent.parent.matrixWorld.clone().invert() : local.clone();
    to.multiply(m.matrixWorld);
    const back = to.clone().invert(), g = m.geometry, P = g.attributes.position, N = g.attributes.normal;
    const weight = new Float32Array(P.count);
    let used = false;
    for (let i=0; i<P.count; i++) {
      p.fromBufferAttribute(P,i).applyMatrix4(to);
      const {x,y,z} = p;
      if (helmet) {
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
      } else if (name==='trident_q') {
        // Give the three tines a distinct ridge and taper away before their tips.
        if (z<1.225 || Math.abs(y)>.007) continue;
        const u=Math.min(Math.abs(x),Math.abs(Math.abs(x)-.052));
        p.y *= 1 + .26*bell(u/.004)*ramp((z-1.225)/.035)*ramp((1.45-z)/.048);
      } else {
        if (z<.093 || Math.abs(y)>.005) continue;
        const bent=kind==='thraex', centre=bent ? .38*Math.max(0,z-.17)**2 * 5 : 0;
        const u=Math.abs(x-centre)/(bent?.018:.0234);
        const taper=ramp((z-.093)/.024)*ramp(((bent?.35:.48)-z)/.055);
        // The narrow groove beside the central ridge dies out above
        // the point, leaving a continuous bevel to catch the light.
        const fuller=bell((u-.46)/.13)*ramp((z-.125)/.025)*ramp(((bent?.30:.40)-z)/.045);
        p.y *= 1+taper*(.36*bell(u/.21)-.21*fuller-.12*bell((u-.68)/.19));
      }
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
