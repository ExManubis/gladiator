// The player's own body when he bends his head to look at himself. Only for his eyes: nothing here touches the man of the fight, his hits or his balance.
// 1. The eyes stand a little before the front of his breast, wherever the pose has it. A fixed way forward showed the open neck in one pose and no body at all in another.
// 2. On guard he leans forward by a hand or two, so that breast and shoulder hide everything below them. While he looks down, hips and legs come forward under the breast, as in a man who straightens up to look at himself: belt, loincloth, greaves and feet appear.
// 3. A calm eye: SHARE in view.js.
import * as THREE from 'three/webgpu';
import { MOVING } from '../shadows.js';

export const LOOK = { from: 0.3, to: 0.95, out: 0.11, up: 0.05, neck: 0.2, deep: 0.3, spare: 0.04, quick: 0.045, slow: 0.16, least: 0, most: 0.5, under: -0.04, shift: 0.32 }; // S  radians below the horizon at which it starts and is complete; metres before the breast and above the level eye; the most that the hole of the neck asks for, how far it lies below the eyes, and a little more: in a blow the breast turns away under it; seconds over which the eyes make way for it, and over which they follow the breast; limits of the way forward from the joint of the head; metres by which the belly stays behind the breast, and the most by which the hips move
const BAND = [0.04, 0.24], WIDE = 0.17, RAYS = 7, V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), CHAIN = ['spine_01', 'spine_02', 'spine_03'], BEND = [0, 0, 1]; // which share of the way each joint takes back: none at the belt, or a gap opened above it

export class Look {
  constructor(hero) {
    const { b } = hero, at = (n) => b.joints[b.bones.indexOf(b.B[n])], P = b.body.geometry.attributes.position, ring = (n, lo, hi) => { const J = at(n), far = Array.from({ length: RAYS }, () => ({ d: -9, p: new THREE.Vector3() })); for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).sub(J); if (V.y < lo || V.y > hi || Math.abs(V.x) > WIDE) continue; far.forEach((f, k) => { const a = (k / (RAYS - 1) - 0.5) * 2.4, d = V.x * Math.sin(a) + V.z * Math.cos(a); if (d > f.d) { f.d = d; f.p.copy(V); } }); } return far.map((f) => f.p); }; // the furthest points in a few directions, at rest, from a joint
    Object.assign(this, { b, breast: ring('spine_03', ...BAND), hips: ring('pelvis', 0, 0.12), rest: CHAIN.map((n) => b.B[n].position.clone()), last: new THREE.Vector3(9, 9, 9), front: null, speed: 0, neck: 0, neckV: 0, way: 0, dive: 0 });
  }
  far(bone, points, x, z, dx, dz) { const M = this.b.B[bone].matrixWorld; let s = -9; for (const p of points) { V.copy(p).applyMatrix4(M); s = Math.max(s, (V.x - x) * dx + (V.z - z) * dz); } return s; } // metres from x, z along a direction
  // metres by which the eyes stand before the joint of the head, along the look. x, z: that joint in the world; level: the same for a level look; fov: degrees from top to bottom
  ahead(yaw, pitch, fov, x, z, level, dt) {
    const { B } = this.b, t = Math.min(1, Math.max(0, (-pitch - LOOK.from) / (LOOK.to - LOOK.from))), dive = (this.dive = t * t * (3 - 2 * t)), dx = -Math.sin(yaw), dz = -Math.cos(yaw), k = this.front === null ? 1 : 1 - Math.exp(-dt / LOOK.slow), rim = this.b.apart?.lid?.userData.rim; B.neck_01.updateWorldMatrix(true, false); let s = this.far('spine_03', this.breast, x, z, dx, dz);
    if (B.pelvis.position.distanceToSquared(this.last) > 1e-12) { // drawn anew since the last time: the hips stand where the fight has them
      const need = Math.min(LOOK.shift, Math.max(0, s - LOOK.under - this.far('pelvis', this.hips, x, z, dx, dz))); this.way += (need - this.way) * k; const m = this.way * dive; CHAIN.forEach((n, i) => B[n].position.copy(this.rest[i]));
      if (m > 1e-4) { for (const [i, n] of CHAIN.entries()) { const step = -m * BEND[i]; if (!step) continue; B[n].parent.getWorldQuaternion(Q).invert(); B[n].position.add(W.set(dx * step, 0, dz * step).applyQuaternion(Q)); } B.pelvis.position.add(W.set(dx * m, 0, dz * m).applyQuaternion(B.pelvis.parent ? B.pelvis.parent.getWorldQuaternion(Q).invert() : Q.identity())); this.b.root.updateMatrixWorld(true); for (const l of this.b.loin?.bones ?? []) { l.matrixWorld.elements[12] += dx * m; l.matrixWorld.elements[14] += dz * m; } }
      this.last.copy(B.pelvis.position);
    }
    if (this.front === null) { this.front = s; this.speed = this.neck = this.neckV = 0; }
    const least = rim ? this.far('neck_01', rim, x, z, dx, dz) + Math.min(LOOK.neck, LOOK.deep * Math.tan(Math.min(1.2, Math.max(-1.2, -pitch + fov * Math.PI / 360 - Math.PI / 2))) + LOOK.spare) : -9; // so far the lower edge of the picture stays clear of the hole
    for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { const q = 1 / LOOK.slow; this.speed += (q * q * (s - this.front) - 2 * q * this.speed) * h; this.front += this.speed * h; }
    const want = level + (Math.min(LOOK.most, Math.max(LOOK.least, this.front + LOOK.out)) - level) * dive, more = Math.max(0, least - want); for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { const q = 1 / (more > this.neck ? LOOK.quick : LOOK.slow); this.neckV += (q * q * (more - this.neck) - 2 * q * this.neckV) * h; this.neck += this.neckV * h; } return want + this.neck;
  }
  clear() { CHAIN.forEach((n, i) => this.b.B[n].position.copy(this.rest[i])); } // the onlookers see him as he stands
}

// The skin ends at the neck, because his head is only in his shadow. Over the hole lies a lid in the tone of the skin beside it, a little hollow. trunk, head: the two lists of triangles
export function lid(b, trunk, head) {
  const from = b.body.geometry, P = from.attributes.position, key = (i) => `${Math.round(P.getX(i) * 2e4)} ${Math.round(P.getY(i) * 2e4)} ${Math.round(P.getZ(i) * 2e4)}`, edges = new Set(), rim = []; for (let f = 0; f < head.length; f += 3) for (let k = 0; k < 3; k++) edges.add(`${key(head[f + k])}|${key(head[f + ((k + 1) % 3)])}`);
  for (let f = 0; f < trunk.length; f += 3) for (let k = 0; k < 3; k++) { const i = trunk[f + k], j = trunk[f + ((k + 1) % 3)]; if (edges.has(`${key(j)}|${key(i)}`)) rim.push(j, i); } if (!rim.length) return null;
  const front = rim.reduce((a, i) => (P.getZ(i) > P.getZ(a) ? i : a)), n = rim.length, g = new THREE.BufferGeometry(), O = new THREE.Vector3(), U = new THREE.Vector3(0, 0.8, 0.6); for (const i of rim) O.add(V.fromBufferAttribute(P, i)); O.multiplyScalar(1 / n); O.y -= 0.012;
  for (const k in from.attributes) { const a = from.attributes[k], q = new a.array.constructor((n + 1) * a.itemSize), t = new THREE.BufferAttribute(q, a.itemSize, a.normalized); if (a.gpuType !== undefined) t.gpuType = a.gpuType; for (let i = 0; i <= n; i++) for (let c = 0; c < a.itemSize; c++) t.setComponent(i, c, a.getComponent(k === 'uv' || i === n ? front : rim[i], c)); g.setAttribute(k, t); }
  g.attributes.position.setXYZ(n, O.x, O.y, O.z); for (let i = 0; i <= n; i++) g.attributes.normal?.setXYZ(i, U.x, U.y, U.z); const idx = []; for (let i = 0; i < n; i += 2) idx.push(i, i + 1, n); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
  const m = new THREE.SkinnedMesh(g, b.body.material); m.bind(b.skeleton, new THREE.Matrix4()); m.name = 'own neck'; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.layers.set(MOVING); m.visible = false; m.userData.rim = rim.filter((_, i) => i % 6 === 0).map((i) => new THREE.Vector3().fromBufferAttribute(P, i).sub(b.joints[b.bones.indexOf(b.B.neck_01)])); b.root.add(m); return m;
}

// Under belt and cloth the skin is left out of the model. From above one looks behind the belt, and there was sand where his belly should be: these triangles come back for his own eyes. seen: the list that is drawn
export function waist(b, seen) {
  const all = b.whole?.index?.array, out = []; if (!all || all.length <= seen.length) return out; const { skinIndex: J, skinWeight: S, position: P } = b.whole.attributes, n = P.count, on = new Uint8Array(n), use = new Set(['pelvis', 'spine_01', 'spine_02'].map((x) => b.bones.indexOf(b.B[x]))), have = new Set(), top = b.joints[b.bones.indexOf(b.B.pelvis)].y;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) if (use.has(J.getComponent(i, k))) s += S.getComponent(i, k); on[i] = s > 0.35 && P.getZ(i) > -0.05 && P.getY(i) > top - 0.14 ? 1 : 0; } const key = (a, c, d) => (a * n + c) * n + d; for (let f = 0; f < seen.length; f += 3) have.add(key(seen[f], seen[f + 1], seen[f + 2]));
  for (let f = 0; f < all.length; f += 3) if (on[all[f]] && on[all[f + 1]] && on[all[f + 2]] && !have.has(key(all[f], all[f + 1], all[f + 2]))) out.push(all[f], all[f + 1], all[f + 2]); return out;
}

// Belt and loincloth have no inner side in the model, and nobody else can look in from above. The same mesh with the inner side of its upper part: { m, plain, both }
export function inside(b) {
  const hang = b.loin?.bones[0], m = hang && b.root.children.find((o) => o.isSkinnedMesh && o.skeleton.bones.includes(hang)); if (!m) return null; const g = m.geometry, P = g.attributes.position, J = g.attributes.skinIndex, S = g.attributes.skinWeight, I = g.index.array, low = b.joints[b.bones.indexOf(b.B.pelvis)].y - 0.6, use = new Set([...b.loin.bones, b.B.pelvis, b.B.spine_01, b.B.spine_02].map((x) => m.skeleton.bones.indexOf(x))), on = new Uint8Array(P.count), more = [];
  for (let i = 0; i < P.count; i++) { let s = 0; for (let k = 0; k < 4; k++) if (use.has(J.getComponent(i, k))) s += S.getComponent(i, k); on[i] = s > 0.5 && P.getY(i) > low ? 1 : 0; } for (let f = 0; f < I.length; f += 3) if (on[I[f]] && on[I[f + 1]] && on[I[f + 2]]) more.push(I[f], I[f + 2], I[f + 1]);
  const both = new THREE.BufferGeometry(), all = new I.constructor(I.length + more.length); for (const k in g.attributes) both.setAttribute(k, g.attributes[k]); all.set(I); all.set(more, I.length); both.setIndex(new THREE.BufferAttribute(all, 1)); both.boundingSphere = g.boundingSphere; both.boundingBox = g.boundingBox; return { m, plain: g, both };
}
