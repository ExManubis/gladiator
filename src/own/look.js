// The player's own body when he bends his head to look at himself. Only for his eyes: nothing here touches the man of the fight, his hits or his balance.
// 1. The eyes stand a little before the front of his breast, wherever the pose has it. A fixed way forward showed the open neck in one pose and no body at all in another.
// 2. On guard he leans forward by a hand or two, so that breast and shoulder hide everything below them. While he looks down, hips and legs come forward under the breast, as in a man who straightens up to look at himself: belt, loincloth, greaves and feet appear.
// 3. A calm eye: SHARE in view.js.
import * as THREE from 'three/webgpu';
import { MOVING } from '../shadows.js';

// S  from, to: radians below the horizon at which it starts and is complete. out, up: metres before the breast and above the level eye. slow: seconds over which the eyes follow the breast. least, most: limits of the way forward from the joint of the head
// under: metres by which the belly may stand before the breast, shift: the most by which the hips move for that. bend: seconds in which he bends his head
export const LOOK = { from: 0.3, to: 0.95, out: 0.06, up: 0.05, slow: 0.16, least: 0, most: 0.5, under: 0.06, shift: 0.26, bend: 0.09 };
// S  his feet while he looks at himself: metres by which both come forward under him, how far each stands to its side of his middle, and the share of their distance from the hips that is left while he stands still. calm: metres a second at which he counts as walking, slow: seconds of the change
const FEET = { on: 0.31, near: 0.35, wide: 0.13, calm: 0.35, slow: 0.25 };
// S  what must stay out of the picture at a level look: metres before the lower edge that stay free, a soft start, the most that his trunk goes back
const AWAY = { spare: 0.02, soft: 0.03, most: 0.24 };
const HELD = { l: true, r: true }, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();
const [S, E, U, N, K, L] = Array.from({ length: 6 }, v3), [QP, QU, QL, QE, QT] = Array.from({ length: 5 }, q4);
const BAND = [0.04, 0.24], WIDE = 0.17, RAYS = 7, V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), CHAIN = ['spine_01', 'spine_02', 'spine_03'], BEND = [0, 0, 1]; // which share of the way each joint takes back: none at the belt, or a gap opened above it

export class Look {
  constructor(hero) {
    const { b } = hero, at = (n) => b.joints[b.bones.indexOf(b.B[n])], P = b.body.geometry.attributes.position, ring = (n, lo, hi) => { const J = at(n), far = Array.from({ length: RAYS }, () => ({ d: -9, p: new THREE.Vector3() })); for (let i = 0; i < P.count; i++) { V.fromBufferAttribute(P, i).sub(J); if (V.y < lo || V.y > hi || Math.abs(V.x) > WIDE) continue; far.forEach((f, k) => { const a = (k / (RAYS - 1) - 0.5) * 2.4, d = V.x * Math.sin(a) + V.z * Math.cos(a); if (d > f.d) { f.d = d; f.p.copy(V); } }); } return far.map((f) => f.p); }; // the furthest points in a few directions, at rest, from a joint
    Object.assign(this, { b, breast: ring('spine_03', ...BAND), hips: ring('pelvis', 0, 0.12), rest: CHAIN.map((n) => b.B[n].position.clone()), last: new THREE.Vector3(9, 9, 9), front: null, speed: 0, way: 0, dive: 0, diveV: 0, still: 1, fresh: false, hero });
    this.trunk = ['spine_03', 'clavicle_l', 'clavicle_r'].map((n) => ({ n, points: edge(b, n) }));
    this.limbs = ['l', 'r'].map((q) => ({ up: b.B[`upperarm_${q}`], low: b.B[`lowerarm_${q}`], end: b.B[`hand_${q}`], slip: v3(), at: b.B[`upperarm_${q}`].position.clone(), to: v3() })); b.slip = { l: this.limbs[0].slip, r: this.limbs[1].slip };
    this.legs = ['l', 'r'].map((q) => ({ up: b.B[`thigh_${q}`], low: b.B[`calf_${q}`], end: b.B[`foot_${q}`], to: v3() }));
  }
  far(bone, points, x, z, dx, dz) { const M = this.b.B[bone].matrixWorld; let s = -9; for (const p of points) { V.copy(p).applyMatrix4(M); s = Math.max(s, (V.x - x) * dx + (V.z - z) * dz); } return s; } // metres from x, z along a direction
  // how far he has bent his head, 0..1. A quick hand on the mouse may not throw the eyes forward
  bow(to, dt) { if (this.front === null) { this.dive = to; this.diveV = 0; } const q = 1 / LOOK.bend; for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { this.diveV += (q * q * (to - this.dive) - 2 * q * this.diveV) * h; this.dive += this.diveV * h; } return (this.dive = clamp(this.dive)); }
  // metres by which the eyes stand before the joint of the head, along the look. x, z: that joint in the world; level: the same for a level look; fov: degrees from top to bottom
  ahead(yaw, pitch, fov, x, z, level, dt) {
    const { B } = this.b, t = Math.min(1, Math.max(0, (-pitch - LOOK.from) / (LOOK.to - LOOK.from))), dive = this.bow(t * t * (3 - 2 * t), dt), dx = -Math.sin(yaw), dz = -Math.cos(yaw), k = this.front === null ? 1 : 1 - Math.exp(-dt / LOOK.slow);
    B.neck_01.updateWorldMatrix(true, false); let s = this.far('spine_03', this.breast, x, z, dx, dz);
    if (B.pelvis.position.distanceToSquared(this.last) > 1e-12) { // drawn anew since the last time: the hips stand where the fight has them
      const need = Math.min(LOOK.shift, Math.max(0, s - LOOK.under - this.far('pelvis', this.hips, x, z, dx, dz))); this.way += (need - this.way) * k; const m = this.way * dive; CHAIN.forEach((n, i) => B[n].position.copy(this.rest[i]));
      if (m > 1e-4) { for (const [i, n] of CHAIN.entries()) { const step = -m * BEND[i]; if (!step) continue; B[n].parent.getWorldQuaternion(Q).invert(); B[n].position.add(W.set(dx * step, 0, dz * step).applyQuaternion(Q)); } B.pelvis.position.add(W.set(dx * m, 0, dz * m).applyQuaternion(B.pelvis.parent ? B.pelvis.parent.getWorldQuaternion(Q).invert() : Q.identity())); this.b.root.updateMatrixWorld(true); for (const l of this.b.loin?.bones ?? []) { l.matrixWorld.elements[12] += dx * m; l.matrixWorld.elements[14] += dz * m; } }
      if (dive > 1e-3) this.step(dx, dz, dive, dt);
      this.last.copy(B.pelvis.position); this.fresh = true;
    }
    if (this.front === null) { this.front = s; this.speed = 0; }
    for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { const q = 1 / LOOK.slow; this.speed += (q * q * (s - this.front) - 2 * q * this.speed) * h; this.front += this.speed * h; }
    return level + (clamp(this.front + LOOK.out, LOOK.least, LOOK.most) - level) * dive;
  }
  // both feet come forward under him, on the sand where they were high. While he walks their distance stays, or they would slide
  step(dx, dz, dive, dt) {
    const m = this.hero.man, B = this.b.B, go = Math.hypot(m.vx, m.vz) / FEET.calm; this.still += (Math.exp(-go * go) - this.still) * (1 - Math.exp(-dt / FEET.slow)); const share = (1 - FEET.near) * this.still; V.setFromMatrixPosition(B.pelvis.matrixWorld);
    for (const [i, l] of this.legs.entries()) { l.to.setFromMatrixPosition(l.end.matrixWorld); const f = (l.to.x - V.x) * dx + (l.to.z - V.z) * dz, go = (FEET.on - f * share) * dive; const side = ((i ? FEET.wide : -FEET.wide) - (l.to.x - V.x) * -dz - (l.to.z - V.z) * dx) * dive * this.still * 0.8; l.to.x += dx * go - dz * side; l.to.z += dz * go + dx * side; bend(l, l.to); } this.b.twist(HELD); this.b.root.updateMatrixWorld(true);
  }
  // At a level look nothing of breast, shoulders and neck may stand before his eye. In a thrust they came in from below, a hand's breadth away. Not the eye makes way, which would jerk, but his trunk goes back under it; both fists stay where they are.
  // Called when the camera stands, before shield and arms are placed
  back(camera, yaw, pitch, fov) { // pitch: with the nod of a kick
    if (!this.fresh) return; this.fresh = false; const { b } = this, B = b.B, e = camera.position, dx = -Math.sin(yaw), dz = -Math.cos(yaw), T = Math.tan(clamp(Math.PI / 2 + pitch - (fov * Math.PI) / 360, -1.2, 1.2)), rim = b.apart?.lid?.userData.rim; let far = -9; // T: how far before him the lower edge of the picture lies, for each metre below his eye
    const see = (n, points, less) => { const M = B[n].matrixWorld; for (const p of points) { V.copy(p).applyMatrix4(M).sub(e); far = Math.max(far, V.x * dx + V.z * dz + V.y * T - less); } }; if (rim) see('neck_01', rim, 0); for (const t of this.trunk) see(t.n, t.points, this.dive * 0.6);
    const x = far + AWAY.spare, go = Math.min(AWAY.most, x > AWAY.soft ? x : x > -AWAY.soft ? (x + AWAY.soft) ** 2 / (4 * AWAY.soft) : 0); for (const l of this.limbs) l.slip.set(0, 0, 0); this.gone = go; if (go < 1e-4) return;
    for (const l of this.limbs) l.to.setFromMatrixPosition(l.end.matrixWorld); const P = B.pelvis; P.position.add(W.set(-dx * go, 0, -dz * go).applyQuaternion(P.parent ? P.parent.getWorldQuaternion(Q).invert() : Q.identity())); b.root.updateMatrixWorld(true); for (const l of b.loin?.bones ?? []) { l.matrixWorld.elements[12] -= dx * go; l.matrixWorld.elements[14] -= dz * go; }
    for (const l of this.limbs) bend(l, l.to, l.slip); b.twist(HELD); this.last.copy(P.position);
  }
  clear() { CHAIN.forEach((n, i) => this.b.B[n].position.copy(this.rest[i])); for (const l of this.limbs) { l.slip.set(0, 0, 0); l.up.position.copy(l.at); } } // the onlookers see him as he stands
}

// a limb of two bones to a new place of its end. The end keeps its turn in the world, the joint between stays on its side. slip: takes up what the limb is too short for, by which its root moves
function bend({ up, low, end }, to, slip = null) {
  S.setFromMatrixPosition(up.matrixWorld); E.setFromMatrixPosition(low.matrixWorld); W.setFromMatrixPosition(end.matrixWorld); up.getWorldQuaternion(QU); low.getWorldQuaternion(QL); end.getWorldQuaternion(QE); up.parent.getWorldQuaternion(QP).invert(); const a = S.distanceTo(E), c = E.distanceTo(W), most = Math.max(S.distanceTo(W), (a + c) * 0.985); U.subVectors(to, S); let l = U.length(); U.divideScalar(l || 1); N.subVectors(E, S); K.subVectors(W, E).normalize();
  if (l > most) { if (slip) { S.addScaledVector(U, l - most); up.position.add(slip.copy(U).multiplyScalar(l - most).applyQuaternion(QP)); } l = most; } l = Math.max(l, Math.abs(a - c) + 0.02); const x = (a * a + l * l - c * c) / (2 * l), h = Math.sqrt(Math.max(0, a * a - x * x)); L.copy(N).normalize(); N.addScaledVector(U, -N.dot(U)).normalize(); N.multiplyScalar(h).addScaledVector(U, x); // N: from the root to the new joint
  QT.setFromUnitVectors(L, V.copy(N).normalize()); QU.premultiply(QT); QL.premultiply(QT); K.applyQuaternion(QT); L.copy(U).multiplyScalar(l).sub(N).normalize(); QL.premultiply(QT.setFromUnitVectors(K, L)); up.quaternion.copy(QP).multiply(QU); low.quaternion.copy(QU.invert()).multiply(QL); end.quaternion.copy(QL.invert()).multiply(QE); up.updateWorldMatrix(false, true);
}
// the outermost points of the skin that hangs on a bone, forward and up, at rest and from its joint: enough to know when any of it crosses a plane
function edge(b, name) {
  const { position: P, skinIndex: I, skinWeight: G } = (b.whole ?? b.body.geometry).attributes, k = b.bones.indexOf(b.B[name]), J = b.joints[k], best = []; for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) for (const y of [0.1, 0.5, 0.9, 1.4]) best.push({ d: -9, w: new THREE.Vector3(x, y, 1 - y / 2), p: v3() });
  for (let i = 0; i < P.count; i++) { let s = 0; for (let c = 0; c < 4; c++) if (I.getComponent(i, c) === k) s += G.getComponent(i, c); if (s < 0.4) continue; V.fromBufferAttribute(P, i).sub(J); for (const o of best) { const d = V.dot(o.w); if (d > o.d) { o.d = d; o.p.copy(V); } } } return best.filter((o) => o.d > -9).map((o) => o.p);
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
