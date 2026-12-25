// The fighters, referees and helpers as seen from close by: body and kit of hero_body.js, moved by hero_moves.js.
import * as THREE from 'three/webgpu';
import { Expression } from './hero_expression.js';
import { connectWeapon } from './own/intercept.js';
import { alignGrip } from './hero_wrist.js';
import { makeBody, netMaterials } from './hero_body.js';
import { Net, netMesh } from './net.js';
import { HeroMan, HeroSkin } from './hero_moves.js';
import { BONE, WEAPON, SHIELD } from './arena_man.js';
import { ARENA_Y } from './spec.js';
import { GRIPS } from './hero_grips.js';

const SINK = 0.021, TOES = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.13); // S  how far a bare foot goes into raked sand, and how he presses his toes down in it: on the scan they stand up, and their tips showed as holes
const THICK = { sword: 0.0132, trident: 0.0135, spear: 0.0125, staff: 0.0104, shield: 0.0125 }; // half the thickness of each haft where the hand is, metres (kit_arms.py)
const HELD = { sword: 'weapon', trident: 'weapon', spear: 'weapon', staff: 'weapon', shield: 'shield' };
// from the frame of the kit's grips (+y along the haft, +z out of the back of the hand) to the frames of gearAt
const S2 = Math.SQRT1_2, BLADE = new THREE.Quaternion(S2, 0, 0, S2), PLATE = new THREE.Quaternion(0, 0, S2, S2);
const LEVEL = new THREE.Matrix4().makeRotationX((-22 * Math.PI) / 180); // TILT of kit_arms.py: there the board leans away from the forearm, but the clips say how the board itself stands. It turns about its bar, so the fist stays where it is
function gearOf(nodes, J) { // sizes of the things in his hands, for the man who swings them
  const gear = {}, hold = {}; for (const [name, use] of Object.entries(HELD)) {
    const o = nodes[name]; if (!o || name === 'dagger') continue; const grip = o.getObjectByName(use === 'weapon' ? 'grip_r' : 'grip_l'); if (!grip) throw new Error(`hero: ${name} has no grip`); o.removeFromParent(); o.position.set(0, 0, 0); o.quaternion.identity(); o.updateMatrixWorld(true);
    const back = grip.matrixWorld.clone().invert(), turn = new THREE.Matrix4().makeRotationFromQuaternion(use === 'weapon' ? BLADE : PLATE), local = (use === 'shield' ? turn.premultiply(LEVEL) : turn).multiply(back), box = new THREE.Box3(), V = new THREE.Vector3(), pts = []; // local: from the piece to the frame of the hand
    // Keep the actual point for the visible parry. On a sica it sits
    // over a hand's breadth to one side of the haft's forward axis.
    const point = use === 'weapon' ? new THREE.Vector3() : null;
    o.traverse((m) => {
      if (!m.isMesh || m.name === 'shield fittings') return;
      const p = m.geometry.attributes.position, M = local.clone().multiply(m.matrixWorld), step = Math.max(1, Math.floor(p.count / 4000));
      for (let i = 0; i < p.count; i += step) {
        V.fromBufferAttribute(p, i).applyMatrix4(M);
        box.expandByPoint(V);
        if (point && V.z > 0 && V.lengthSq() > point.lengthSq()) point.copy(V);
        if (use === 'shield' && !(i % (step * 10))) pts.push(V.toArray());
      }
    });
    hold[use] = { o, local, box, point };
    if (use === 'weapon') { const h = J[BONE.hand_r]; gear.weapon = { grip: h, tip: [h[0], h[1], h[2] + box.max.z], axis: [0, 0, 1], length: box.max.z, back: Math.max(0.05, -box.min.z) }; }
    else { const h = J[BONE.hand_l], c = [h[0], h[1], h[2] + 0.1]; gear.shield = { bone: BONE.lowerarm_l, centre: c, face: [0, 0, 1], tall: [0, 1, 0], pts: pts.map((p) => [p[0] + h[0], p[1] + h[1], p[2] + h[2] + 0.045]) }; }
  } return { gear, hold };
}
// ---- the hands. The clips give the place of a haft in the fist and a rough curl. Here each finger bends joint by joint until it lies on the haft, whatever its thickness and slant,
// and the thumb closes over it. Without this a gap showed between fist and hilt.
const D2 = Math.PI / 180, PAD = [0.0038, 0.0062, 0.0060], MOST = [92, 105, 68], LEAST = [4, 4, 4], CLOSED = [70, 100, 60], SPOTS = [0.12, 0.25, 0.4, 0.55, 0.75, 1], FINGERS = ['index', 'middle', 'ring', 'pinky'], CLOSE = [6, 0, 0, 0], GATHER = [-8, 0, 3, 12], OVER = { along: 0.45, across: 0.85, off: 0.0128, tip: 1.1, up: 0.35 }, NAIL = 60, THUMB = [[7.7, 16.1, -15], [0, 32.4, -10.3], [0, 31.4, -2.2]]; // S  half thickness of the three finger bones in metres; furthest and least bend and the bend of an empty fist, degrees; CLOSE: so far the root of a finger turns to the middle one, GATHER: so far it rolls about its own length, which brings its tip to the others, degrees. An open hand spreads its fingers; bent as they stand they left gaps on the haft; OVER: where the thumb lies: share of the way along the middle bones of fore and middle finger and from the one to the other, metres from bone to bone, bend of its tip against that of its knuckle, how far the knuckle goes to the side of the thumb; THUMB as in hero_moves.js; NAIL: on the scan the nail looks 60 degrees past the line that the clips bend the thumb about. Bent about that line it lay on its edge, stretched past the guard, and from the front the fist looked like an open palm
const STEEP = 58; // S  degrees between hand and board at least
const CLEAR9 = 0.09; // S  metres from the haft to the middle of a fist that does not hold it
const WRIST = 45 * D2; // S  most that a wrist gives to lie well on a haft
class Fist {
  constructor(b, side, grip) { // rest: all bones of the body unturned, so an axis found there serves every joint of a finger
    const at = (n) => b.joints[b.bones.indexOf(b.B[`${n}_${side}`])], v = () => new THREE.Vector3(), hand = b.B[`hand_${side}`], mid = at('middle_01'), across = at('index_01').clone().sub(at('pinky_01')), along = mid.clone().sub(at('hand')), out = across.clone().cross(along).normalize(), droop = at('middle_03').clone().sub(mid); if (out.dot(droop.clone().addScaledVector(along, -droop.dot(along) / along.lengthSq())) < 0) out.negate(); // out: from the palm outwards
    this.k = along.length() / 0.0945; this.hand = hand; this.root = b.root; this.edge = at('index_01').distanceTo(mid) + 0.0105 * this.k; this.m = -1; this.side = side === 'l' ? 1 : -1;
    const chain = (f) => { const P = [1, 2, 3].map((i) => at(`${f}_0${i}`)), d = [P[1].clone().sub(P[0]), P[2].clone().sub(P[1])]; d.push(d[1].clone().setLength(d[1].length() * 0.92)); return { bones: [1, 2, 3].map((i) => b.B[`${f}_0${i}_${side}`]), from: P[0].clone().sub(at('hand')), d, axis: d[0].clone().cross(out).normalize() }; };
    this.fingers = FINGERS.map(chain); this.thumb = chain('thumb'); this.out = out; this.fingers.forEach((f, n) => { f.near = new THREE.Quaternion().setFromAxisAngle(out, CLOSE[n] * D2 * -this.side); f.roll = new THREE.Quaternion().setFromAxisAngle(f.d[0].clone().normalize(), GATHER[n] * D2 * -this.side); }); this.thumb.bend = new THREE.Vector3(0, THUMB[1][1] * this.side, THUMB[1][2] * this.side).normalize().applyAxisAngle(this.thumb.d[1].clone().normalize(), -this.side * NAIL * D2); this.along = along.clone().normalize(); this.across = across.addScaledVector(this.along, -across.dot(this.along)).normalize(); this.lean = new THREE.Quaternion(); this.palm = mid.clone().sub(at('hand')).addScaledVector(out, 0.028 * this.k); this.q = new THREE.Quaternion(); this.t = [v(), v(), v(), v(), v()]; this.joints = [...this.fingers, this.thumb].flatMap((f) => f.bones);
    this.grip = grip?.map(([slant, haft, q]) => ({ slant, haft: new THREE.Vector3(...haft), q: this.joints.map((_, i) => { const [x, y, z] = q.slice(i * 3, i * 3 + 3); return new THREE.Quaternion(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))); }) }));
  }
  // The way by which a haft must move to lie well in the palm: a wrist that bends far leaves it on the roots of the fingers, and they cannot close there. A hand on a haft that lies
  // aslant first turns in the wrist, by a third of the slant and 9 degrees at most: else the forefinger stands open. At most 14 mm across the haft and 25 mm along it; the fight does not know of it.
  seat(c, a, r, out) {
    const [C, A, u, e, w] = this.t, k = this.k, H = () => { M2.copy(this.hand.matrixWorld).premultiply(M1.copy(this.root.matrixWorld).invert()); M1.copy(M2).invert(); C.copy(c).applyMatrix4(M1); A.copy(a).transformDirection(M1); w.copy(this.palm).sub(C); }; H(); const s = w.dot(A), x = A.dot(this.along), y = A.dot(this.across);
    if (Math.abs(x) > 0.05) { const turn = -Math.min(9 * D2, 0.35 * Math.atan2(Math.abs(x), Math.abs(y))) * Math.sign(x * y) * Math.sign(u.copy(this.out).cross(this.along).dot(this.across)); this.hand.quaternion.multiply(this.q.setFromAxisAngle(this.out, turn)); this.hand.updateWorldMatrix(false, true); H(); }
    const go = Math.max(-0.025, Math.min(0.025, w.dot(A) - s)); w.addScaledVector(A, -w.dot(A)); // from the haft to the middle of the palm
    e.copy(this.out).multiplyScalar(w.dot(this.out) + r + (0.0185 - 0.028) * k).addScaledVector(this.along, w.dot(this.along) - 0.013 * k).clampLength(0, 0.014).addScaledVector(A, go); const l = e.length(); return out.copy(e).transformDirection(M2).multiplyScalar(l);
  }
  // The same for a man whose grip was worked out beforehand on his own skin and his own gear (tools/hero/grip_fit.mjs): the wrist turns a little, then place of the haft and all joints are mixed from the
  // two nearest slants. slide: also along the haft, until the guard sits on the forefinger, or the hand behind the middle of the board; null: the second hand, whose wrist stays as it is. Returns the way of the haft into the palm. A haft that lies further off is not in this hand: it opens
  hold(c, a, slide, out, n = null) {
    const [C, A, u, e, w] = this.t, Q = this.q, H = () => { M2.copy(this.hand.matrixWorld).premultiply(M1.copy(this.root.matrixWorld).invert()); M1.copy(M2).invert(); C.copy(c).applyMatrix4(M1); A.copy(a).transformDirection(M1); }; H();
    if (!n) { // a haft that runs aslant out of the palm goes through the fingers: the wrist lays the palm along it, as far as a wrist bends. The second hand also takes the slant it can close on. Not for a hand that is not at the haft
      u.copy(this.palm).sub(C); u.addScaledVector(A, -u.dot(A)); const near = (1 - THREE.MathUtils.smoothstep(u.length(), 0.09, 0.14)) * (1 - (this.free ?? 0)), bend = (ax, a) => { if (Math.abs(a) < 0.002) return; this.hand.quaternion.multiply(Q.setFromAxisAngle(ax, a)); this.hand.updateWorldMatrix(false, true); H(); };
      if (near > 0) { const z = Math.asin(Math.max(-1, Math.min(1, A.dot(this.out)))); w.copy(A).addScaledVector(this.out, -A.dot(this.out)).normalize().cross(this.out).normalize(); bend(w, near * Math.max(-WRIST, Math.min(WRIST, z)));
        if (slide === null) { const p = A.dot(this.along), q = A.dot(this.across), a = Math.atan2(q < 0 ? -p : p, Math.abs(q)), to = Math.max(0, Math.min(27 * D2, a)), go = Math.max(-WRIST, Math.min(WRIST, a - to)); bend(this.out, near * go * Math.sign(u.copy(this.across).cross(this.along).dot(this.out))); } } }
    let x = A.dot(this.along), y = A.dot(this.across);
    const G = this.grip, at = () => Math.atan2(y < 0 ? -x : x, Math.abs(y)) / D2; let s = at(); const turn = slide === null ? 0 : G.length < 2 ? G[0].slant - s : -Math.sign(s) * Math.min(9, 0.35 * Math.abs(s)); // the bar of a shield lies straight across the hand, where the little finger cannot close: there the wrist gives all of the slant
    if (Math.abs(turn) > 1) { this.hand.quaternion.multiply(Q.setFromAxisAngle(this.out, -turn * D2 * Math.sign(u.copy(this.across).cross(this.along).dot(this.out)))); this.hand.updateWorldMatrix(false, true); H(); x = A.dot(this.along); y = A.dot(this.across); s = at(); }
    if (n) { u.copy(n).transformDirection(M1); const l = Math.atan2(u.dot(this.along), -u.dot(this.out)) / D2, go = Math.min(45, Math.max(0, STEEP - l)); if (go > 0) { this.hand.quaternion.multiply(Q.setFromAxisAngle(w.copy(this.out).cross(this.along).normalize(), go * D2)); this.hand.updateWorldMatrix(false, true); H(); } } // n: outwards from the board. A hand that hangs flat behind it would go through its wood: the wrist lifts the fist into the boss
    let i = 0; while (i < G.length - 2 && s > G[i + 1].slant) i++; const p = G[i], q = G[Math.min(i + 1, G.length - 1)], k = p === q ? 0 : Math.max(0, Math.min(1, (s - p.slant) / (q.slant - p.slant)));
    e.copy(p.haft).lerp(q.haft, k).add(this.palm).sub(C); if (!slide) e.addScaledVector(A, -e.dot(A)); const l = e.length(), on = n ? 1 : slide === null ? 1 - THREE.MathUtils.smoothstep(l, 0.09, 0.14) : 1 - THREE.MathUtils.smoothstep(l, 0.12, 0.2); // a shield never leaves the hand
    for (let j = 0; j < 15; j++) { const b = this.joints[j]; b.quaternion.copy(p.q[j]).slerp(q.q[j], k); if (on < 1) b.quaternion.slerp(NONE, 0.55 * (1 - on)); }
    return out.copy(e.multiplyScalar(on)).transformDirection(M2).multiplyScalar(e.length());
  }
  // The solved fist already touches the haft. Ease just the last two
  // fingers between blows, then tighten them again around the pommel.
  // The supporting fingers and the web of the thumb stay on the grip.
  relax(amount) {
    for (let i=2; i<4; i++) {
      const {bones,axis} = this.fingers[i];
      const angle = -(i===3 ? .13 : .067)*amount;
      bones[1].quaternion.multiply(this.q.setFromAxisAngle(axis,angle));
      bones[2].quaternion.multiply(this.q.setFromAxisAngle(axis,angle*.64));
    }
  }
  // The hand that has the net while the other holds the trident: it does not take the haft but stays clear of it. k: how much of that holds now
  beside(c, a, d, k) { const [p, u, v] = this.t; this.hand.localToWorld(p.copy(this.palm)); this.root.worldToLocal(p); u.copy(c).sub(p); u.addScaledVector(a, -u.dot(a)); const l = u.length() || 1; d.multiplyScalar(1 - k).add(v.copy(u).multiplyScalar((k * Math.max(0, CLEAR9 - l)) / l)); }
  // c, a: a point of the haft and its direction in the frame of the man, r: its half thickness
  close(c, a, r) {
    const [C, A, p, e, w] = this.t, H = M2.copy(this.hand.matrixWorld).premultiply(M1.copy(this.root.matrixWorld).invert()).invert(); C.copy(c).applyMatrix4(H); A.copy(a).transformDirection(H); // now all in the frame of the hand
    const off = (x) => { w.copy(x).sub(C); const s = w.dot(A); return Math.sqrt(Math.max(0, w.lengthSq() - s * s)); }, Q = this.q, k = this.k;
    const x0 = A.dot(this.along), y0 = A.dot(this.across), sg = y0 < 0 ? -1 : 1; w.copy(this.across).cross(this.along); this.lean.setFromAxisAngle(this.out, Math.max(-14, Math.min(14, (Math.atan2(x0 * sg, y0 * sg) / D2) * 0.4)) * D2 * Math.sign(w.dot(this.out))); // on a haft that lies aslant the fingers lean with it
    this.fingers.forEach((f, n) => { const G = (f.G ??= new THREE.Quaternion()).copy(this.lean).multiply(f.near), first = (f.first ??= new THREE.Quaternion()).copy(G); f.at ??= [0, 1, 2, 3].map(() => new THREE.Vector3()); f.at[0].copy(p.copy(f.from)); let gone = false; for (let j = 0; j < 3; j++) { const need = Math.min(r + PAD[j] * k * (n === 3 ? 0.88 : 1), off(p) - 0.0004), gap = (deg) => { Q.setFromAxisAngle(f.axis, deg * D2).premultiply(G); let least = 9; for (const s of SPOTS) { e.copy(f.d[j]).multiplyScalar(s).applyQuaternion(Q).add(p); least = Math.min(least, off(e)); } return least - need; };
        let lo = LEAST[j], hi = -1; if (!gone) { if (gap(lo) < 0) hi = lo; else for (let d = lo + 7; d <= MOST[j]; d += 7) { if (gap(d) < 0) { hi = d; break; } lo = d; } } let deg; if (hi < 0) { deg = CLOSED[j]; if (!j) gone = true; } else { for (let i = 0; i < 5 && hi > lo; i++) { const m = (lo + hi) / 2; if (gap(m) < 0) hi = m; else lo = m; } deg = lo; }
        f.bones[j].quaternion.setFromAxisAngle(f.axis, deg * D2); if (!j) f.bones[0].quaternion.multiply(f.roll); G.multiply(f.bones[j].quaternion); if (!j) f.bones[0].quaternion.premultiply(first); f.at[j + 1].copy(p.add(e.copy(f.d[j]).applyQuaternion(G))); } });
    this.oppose(C, A, r);
  }
  // The thumb comes round from the other side and lies over the fingers: its pad on the middle bone of the forefinger, its tip reaching the middle finger. The place is found first; then the two
  // outer joints bend until the thumb is as long as the way there, and the joint at the wrist turns it so that its knuckle stands away from the haft.
  oppose(C, A, r) {
    const T = this.thumb, k = this.k, [f, g] = this.fingers, [p, e, w, u, to] = (this.tt ??= Array.from({ length: 5 }, () => new THREE.Vector3())), Q = this.q, [b0, b1, b2] = T.bones, away = (x, o) => { o.copy(x).sub(C); return o.addScaledVector(A, -o.dot(A)).normalize(); };
    to.copy(f.at[1]).lerp(f.at[2], OVER.along).lerp(p.copy(g.at[1]).lerp(g.at[2], OVER.along), OVER.across); to.addScaledVector(away(to, w), OVER.off * k); // where the last bone of the thumb ends, on the fingers
    const reach = to.distanceTo(T.from), at = (deg) => { Q.setFromAxisAngle(T.bend, deg * D2); e.copy(T.d[1]).applyQuaternion(Q).add(T.d[0]); Q.setFromAxisAngle(T.bend, deg * D2 * (1 + OVER.tip)); return e.add(p.copy(T.d[2]).applyQuaternion(Q)); };
    let lo = 0, hi = 62; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (at(m).length() > reach) lo = m; else hi = m; } at(lo); b1.quaternion.setFromAxisAngle(T.bend, lo * D2); b2.quaternion.setFromAxisAngle(T.bend, lo * OVER.tip * D2);
    u.copy(to).sub(T.from).normalize(); b0.quaternion.setFromUnitVectors(e.normalize(), u); // then it is turned about the line to its place
    p.copy(T.d[0]).applyQuaternion(b0.quaternion); p.addScaledVector(u, -p.dot(u)).normalize(); away(w.copy(T.from).lerp(to, 0.5), w); w.addScaledVector(this.across, OVER.up); w.addScaledVector(u, -w.dot(u)).normalize(); b0.quaternion.premultiply(Q.setFromAxisAngle(u, Math.atan2(e.copy(p).cross(w).dot(u), p.dot(w))));
  }
}
// Strap, flap and binding of the arm guard were laid on an open hand and moved with its middle bone. In the fist the ball of the thumb swells and the skin came up through the leather. Here every point of them on the hand is
// tied to the skin below it in the closed fist, as high above it as it was made. Once for each kit; the bones move it, so it costs nothing afterwards.
function onSkin(b, side, fist) {
  if (!fist.grip) return; const hand = fist.hand, ids = new Map(fist.joints.map((x, i) => [x, i])), G = fist.grip[Math.min(2, fist.grip.length - 1)], own = new Set([hand, ...fist.joints]), M = fist.joints.map(() => new THREE.Matrix4()), at = (x) => b.joints[b.bones.indexOf(x)], O = at(hand); G.q.forEach((q, i) => { M[i].makeRotationFromQuaternion(q).setPosition(fist.joints[i].position); if (i % 3) M[i].premultiply(M[i - 1]); });
  const V = new THREE.Vector3(), W = new THREE.Vector3(), N = new THREE.Vector3(), bent = (p, J, S, i, bones, o) => { o.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = S.getComponent(i, k); if (!w) continue; const x = bones[J.getComponent(i, k)], m = ids.get(x); if (m === undefined) W.copy(p).sub(O); else W.copy(p).sub(at(x)).applyMatrix4(M[m]); o.addScaledVector(W, w); } return o; };
  const share = (J, S, i, bones) => { let s = 0; for (let k = 0; k < 4; k++) if (own.has(bones[J.getComponent(i, k)])) s += S.getComponent(i, k); return s; }; let skin = null;
  for (const m of b.root.children) { if (!m.isSkinnedMesh || m.name !== 'kit soft') continue; const g = m.geometry, J = g.attributes.skinIndex, S = g.attributes.skinWeight, P = g.attributes.position, bones = m.skeleton.bones, I = m.skeleton.boneInverses, done = (g.userData.onSkin ??= {}); if (done[side]) continue; done[side] = true; const list = []; for (let i = 0; i < P.count; i++) if (share(J, S, i, bones) > 0.6) list.push(i); if (!list.length) continue;
    skin ??= (() => { const K = b.whole.attributes, Z = K.rest, L = { p: [], q: [], n: [], i: [] }, tri = b.whole.index.array, no = new Map(); for (let i = 0; i < Z.count; i++) if (share(K.skinIndex, K.skinWeight, i, b.bones) > 0.5) { V.fromBufferAttribute(Z, i); no.set(i, L.i.length); L.i.push(i); L.p.push(V.x, V.y, V.z); bent(V, K.skinIndex, K.skinWeight, i, b.bones, N); L.q.push(N.x, N.y, N.z); }
      const A = new THREE.Vector3(), B = new THREE.Vector3(); for (const [k, src] of [['np', 'p'], ['nq', 'q']]) { const a = new Float32Array(L.i.length * 3), X = L[src]; for (let f = 0; f < tri.length; f += 3) { const [x, y, z] = [tri[f], tri[f + 1], tri[f + 2]].map((v) => no.get(v)); if (x === undefined || y === undefined || z === undefined) continue; V.fromArray(X, x * 3); A.fromArray(X, y * 3).sub(V); B.fromArray(X, z * 3).sub(V).cross(A).negate(); for (const e of [x, y, z]) { a[e * 3] += B.x; a[e * 3 + 1] += B.y; a[e * 3 + 2] += B.z; } } for (let i = 0; i < a.length; i += 3) { const l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; } L[k] = a; } return L; })();
    const cell = (x, y, z) => Math.floor(x * 80) * 4e6 + Math.floor(y * 80) * 2e3 + Math.floor(z * 80), near = (X, v) => { const C = (X.cells ??= (() => { const c = new Map(); for (let i = 0; i < X.length; i += 3) { const k = cell(X[i], X[i + 1], X[i + 2]); if (c.has(k)) c.get(k).push(i); else c.set(k, [i]); } return c; })()); let d = 9, q = -1; for (let a = -1; a < 2; a++) for (let b1 = -1; b1 < 2; b1++) for (let c = -1; c < 2; c++) for (const i of C.get(cell(v.x + a / 80, v.y + b1 / 80, v.z + c / 80)) ?? []) { const x = X[i] - v.x, y = X[i + 1] - v.y, z = X[i + 2] - v.z, e = x * x + y * y + z * z; if (e < d) { d = e; q = i; } } return q; }, high = (X, n, q, v) => (v.x - X[q]) * n[q] + (v.y - X[q + 1]) * n[q + 1] + (v.z - X[q + 2]) * n[q + 2], names = new Map(bones.map((x, i) => [x, i])), D = new THREE.Matrix4(), back = new THREE.Matrix4(), rest = new THREE.Vector3(), K = b.whole.attributes; { const x = bones.indexOf(hand); D.makeTranslation(O.x, O.y, O.z).multiply(I[x]); } back.copy(D).invert();
    // The strap was laid straight through the flesh between thumb and forefinger. It has to pass before it: on that side it runs up towards the fingers. The strap is the piece with points deep in the hand
    const X = g.index.array, up = new Map(list.map((i) => [i, i])), top = (i) => { while (up.get(i) !== i) { up.set(i, up.get(up.get(i))); i = up.get(i); } return i; }, spot = new Map(), strap = new Set(); for (const i of list) { const k = cell(P.getX(i) * 40, P.getY(i) * 40, P.getZ(i) * 40); if (spot.has(k)) up.set(top(i), top(spot.get(k))); else spot.set(k, i); } for (let f = 0; f < X.length; f += 3) if (up.has(X[f]) && up.has(X[f + 1]) && up.has(X[f + 2])) { up.set(top(X[f]), top(X[f + 1])); up.set(top(X[f + 2]), top(X[f + 1])); }
    for (const i of list) { rest.fromBufferAttribute(P, i).applyMatrix4(D); const a = near(skin.p, rest); if (a >= 0 && high(skin.p, skin.np, a, rest) < -0.009) strap.add(top(i)); }
    for (const i of list) { rest.fromBufferAttribute(P, i).applyMatrix4(D); if (strap.has(top(i))) { V.copy(rest).sub(O); rest.addScaledVector(fist.along, PAST[side] * fist.k * THREE.MathUtils.smoothstep(V.dot(fist.across), 0.012, 0.034)); } const a = near(skin.p, rest); if (a < 0) continue; const h = high(skin.p, skin.np, a, rest); if (h > 0.009) continue; const c = near(skin.q, bent(rest, J, S, i, bones, N)); if (c < 0) continue; const v = skin.i[c / 3], need = Math.max(h, LIE) - high(skin.q, skin.nq, c, N); let ok = true; for (let k = 0; k < 4; k++) if (K.skinWeight.getComponent(v, k) > 0 && !names.has(b.bones[K.skinIndex.getComponent(v, k)])) ok = false; if (!ok) continue;
      if (need > 0) N.addScaledVector(V.fromArray(skin.nq, c), Math.min(need, 0.03)); // now back to the open hand, by the very shares that will close it
      const E = back9.elements.fill(0); for (let k = 0; k < 4; k++) { const w = K.skinWeight.getComponent(v, k), x = b.bones[K.skinIndex.getComponent(v, k)], n = ids.get(x); J.setComponent(i, k, w > 0 ? names.get(x) : 0); S.setComponent(i, k, w); if (!w) continue; const o = n === undefined ? O : at(x); M1.makeTranslation(-o.x, -o.y, -o.z); if (n !== undefined) M1.premultiply(M[n]); for (let e = 0; e < 16; e++) E[e] += M1.elements[e] * w; }
      N.applyMatrix4(M2.copy(back9).invert()).applyMatrix4(back); P.setXYZ(i, N.x, N.y, N.z); }
    P.needsUpdate = J.needsUpdate = S.needsUpdate = true;
  }
}
const PAST = { r: 0.033, l: 0.01 }, LIE = 0.0009, back9 = new THREE.Matrix4(); // metres: how far the strap runs up before the thumb; that leather lies above skin at least
// Who plays whom. Nobody has the face of the man who was scanned: body.py gives every body its own face and build.
export const CAST = {
  murmillo: [{ body: 'mur', skin: 'm1', tone:[.695,.602,.626], eyes:[.038,.017,.007] }, { body: 'mur', skin: 'y1', portrait:'mur2', tone:[.746,.617,.536], eyes:[.103,.057,.019] }, { body: 'mur', skin: 'm1', tone: [1.12, 1.1, 1.08] }], thraex: [{ body: 'thr', skin: 'y1', tone:[.739,.637,.565], eyes:[.058,.047,.03] }], secutor: [{ body: 'sec', skin: 'r1', tone:[.706,.561,.462], eyes:[.071,.041,.016] }], hoplomachus: [{ body: 'thr', skin: 'm1', portrait:'hop', tone:[.912,.729,.574], eyes:[.058,.026,.008] }],
  provocator: [{ body: 'sec', skin: 'y1', portrait:'pro', tone:[.746,.618,.528], eyes:[.071,.048,.022] }, { body: 'sec', skin: 'm1', portrait:'pro2', tone:[.726,.583,.498], eyes:[.041,.019,.009] }], retiarius: [{ body: 'ret', skin: 'y1', eyes: [.083,.049,.024], tone:[.771,.653,.572] }],
  referee: [{ body: 'ref', skin: 'r1', tone: [.785,.694,.63], eyes: [.050,.024,.009] }, { body: 'ref2', skin: 'y1', tone: [.805,.746,.705], eyes: [.075,.045,.02] }], attendant: [{ body: 'att', skin: 'y1', tone: [1.1, 1.12, 1.15] }, { body: 'att2', skin: 'm1', tone: [.89,.80,.84], eyes: [.042,.022,.013] }, { body: 'att', skin: 'r1', tone:[.793,.688,.622], eyes:[.051,.025,.013] }],
};
// The two horn players, trumpeter and organist follow the three
// attendants in arena.js. Only the first two carry a cornu.
const BAND = [
  {body:'att', skin:'y1', portrait:'horn', tone:[.723,.639,.572], eyes:[.058,.031,.011]},
  {body:'att2', skin:'m1', portrait:'horn2', tone:[.801,.727,.688], eyes:[.051,.023,.009]},
  {body:'att', skin:'r1', portrait:'tuba', tone:[.765,.647,.532], eyes:[.051,.029,.012]},
];

// The horn rests against the closed lips of the individual player.
// The head joint alone does not account for the shape of the mouth.
function lipSeat(b) {
  const H=b.H, pos=b.body.geometry.attributes.position;
  const boundary=H.get('mouth_like'), head=H.joint[H.bones.indexOf('head')];
  let x=0, y=0;
  for (const i of boundary) { x+=pos.getX(i); y+=pos.getY(i); }
  x/=boundary.length; y/=boundary.length;
  let z=-Infinity;
  for (let i=0; i<pos.count; i++) {
    if (Math.abs(pos.getY(i)-y)<.0045 && Math.abs(pos.getX(i)-x)<.008)
      z=Math.max(z,pos.getZ(i));
  }
  return new THREE.Vector3(x-head[0],y-head[1],z-head[2]);
}
const HORN = { mouth: new THREE.Vector3(-0.051, 0.090, -0.344), bar: new THREE.Vector3(0.066, -0.026, 0.042), bell: new THREE.Vector3(-0.271, 0.311, -0.190), along: new THREE.Vector3(-0.149, 0.330, 0.932), up: new THREE.Vector3(0, 0.95, -0.3) }; // points of the piece cornu in kit_musician: nodes mouth_cornu and grip_l, and the bell. Measure again whenever that kit is built on another body
// The middle line of the tube near the mouth, in the frame of the horn: from 7 to 26 cm off the lips
function tubeOf(horn) {
  const N = 20, at = Array.from({ length: N }, () => new THREE.Vector3()), n = new Array(N).fill(0), V = new THREE.Vector3(); horn.updateMatrixWorld(true); const I = horn.matrixWorld.clone().invert();
  horn.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position, M = I.clone().multiply(m.matrixWorld); for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); const k = Math.floor((V.distanceTo(HORN.mouth) - 0.07) * 100); if (k >= 0 && k < N) { at[k].add(V); n[k]++; } } });
  return at.filter((p, i) => n[i] > 5 && p.divideScalar(n[i])).slice(0, N);
}
// A hand takes the tube, or the bar, where it is nearest: the hand turns to lie across it, and elbow and shoulder bring it there
const HELD2 = { l: false, r: false }, NONE = new THREE.Quaternion(), TP = new THREE.Vector3(), TD = new THREE.Vector3(), TA = new THREE.Vector3(), TB = new THREE.Vector3(), TQ = new THREE.Quaternion(), TH = new THREE.Quaternion(), TW = new THREE.Quaternion();
function grasp(b, f, tube, horn, q, R) {
  if (tube.length < 5) return; const hand = b.B[`hand_${q}`], arm = [b.B[`lowerarm_${q}`], b.B[`upperarm_${q}`]], k = f.k, palm = TB; horn.updateWorldMatrix(true, false); b.root.updateMatrixWorld(true); hand.localToWorld(palm.copy(f.palm));
  let best = 9, i = 0; tube.forEach((p, n) => { const d = TA.copy(p).applyMatrix4(horn.matrixWorld).distanceTo(palm); if (d < best) { best = d; i = n; } }); i = Math.max(1, Math.min(tube.length - 2, i)); TP.copy(tube[i]).applyMatrix4(horn.matrixWorld); TD.copy(tube[i + 1]).sub(tube[i - 1]).transformDirection(horn.matrixWorld);
  hand.getWorldQuaternion(TH); TA.copy(f.across).applyQuaternion(TH); if (TA.dot(TD) < 0) TD.negate(); TH.premultiply(TQ.setFromUnitVectors(TA, TD)); // how the hand stands in the world from now on
  const place = () => { hand.parent.getWorldQuaternion(TW); hand.quaternion.copy(TW.invert()).multiply(TH); hand.updateWorldMatrix(false, true); }; place();
  for (let n = 0; n < 8; n++) for (const j of arm) { hand.localToWorld(palm.copy(f.palm).addScaledVector(f.out, R + (0.0185 - 0.028) * k).addScaledVector(f.along, -0.013 * k)); j.getWorldPosition(TA); palm.sub(TA).normalize(); TA.subVectors(TP, TA).normalize(); TQ.setFromUnitVectors(palm, TA); j.parent.getWorldQuaternion(TW); j.quaternion.premultiply(TQ.multiply(TW).premultiply(TW.invert())); j.updateWorldMatrix(false, true); place(); }
  b.twist(); b.root.updateMatrixWorld(true); b.root.worldToLocal(TP); f.close(TP, TD.transformDirection(TW2.copy(b.root.matrixWorld).invert()), R);
}
// The hand goes to the haft, not the haft to the hand: weapon and shield stay where the fight has them, and elbow and shoulder bring the fist there, by 2 cm mostly. The hand keeps its turn. d: the way of the
// haft into the palm (Fist.hold), in the frame of the man; what the arm is too short for is left in it
const IK = Array.from({ length: 5 }, () => new THREE.Vector3()), IQ = Array.from({ length: 6 }, () => new THREE.Quaternion());
function reach(b, side, d, a = null) { // a: along this line he may also take the haft nearer to himself, where his arm is too short
  const l = d.length(), hand = b.B[`hand_${side}`], low = b.B[`lowerarm_${side}`], up = b.B[`upperarm_${side}`], [S, E, W, G, U] = IK, [q, qu, ql, hq, lq, pq] = IQ; if (l < 2e-4) return; hand.updateWorldMatrix(true, false); S.setFromMatrixPosition(up.matrixWorld); E.setFromMatrixPosition(low.matrixWorld); W.setFromMatrixPosition(hand.matrixWorld);
  hand.getWorldQuaternion(hq); low.getWorldQuaternion(lq); up.parent.getWorldQuaternion(pq); G.copy(d).transformDirection(b.root.matrixWorld).multiplyScalar(-l).add(W); qu.identity(); ql.identity();
  if (a) { U.copy(a).transformDirection(b.root.matrixWorld); d.subVectors(G, S); const L = 0.99 * (S.distanceTo(E) + E.distanceTo(W)), c = d.lengthSq() - L * L, h = d.dot(U), q2 = h * h - c; if (c > 0 && q2 > 0) G.addScaledVector(U, Math.max(-0.3, Math.min(0.3, h > 0 ? -h + Math.sqrt(q2) : -h - Math.sqrt(q2)))); }
  for (let n = 0; n < 5; n++) { q.setFromUnitVectors(W.sub(E).normalize(), U.subVectors(G, E).normalize()); ql.premultiply(q); W.copy(U).multiplyScalar(low.userData.long ??= hand.position.length()).add(E); q.setFromUnitVectors(U.subVectors(W, S).normalize(), d.subVectors(G, S).normalize()); qu.premultiply(q); ql.premultiply(q); E.sub(S).applyQuaternion(q).add(S); W.sub(S).applyQuaternion(q).add(S); }
  lq.premultiply(ql); q.copy(pq).invert(); up.quaternion.premultiply(q.multiply(qu).multiply(pq)); q.copy(pq).multiply(up.quaternion).invert(); low.quaternion.copy(q).multiply(lq); q.copy(lq).invert(); hand.quaternion.copy(q).multiply(hq); up.updateWorldMatrix(false, true);
  d.subVectors(W, G); let k = d.length(); if (a && k > 5e-4) { const go = Math.min(k, 0.035); U.copy(d).multiplyScalar(-go / k); d.multiplyScalar(1 - go / k); k -= go; up.position.add(U.applyQuaternion(q.copy(pq).invert())); up.updateWorldMatrix(false, true); } // the shoulder goes forward with the second arm
  if (k > 1e-6) d.transformDirection(TW2.copy(b.root.matrixWorld).invert()).multiplyScalar(k);
}
const TW2 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), V1 = new THREE.Vector3(), BOSS = 0.055, qm3 = (m, R, o, x, y, z) => m.set(R[o], R[o + 1], R[o + 2], x, R[o + 3], R[o + 4], R[o + 5], y, R[o + 6], R[o + 7], R[o + 8], z, 0, 0, 0, 1);
export async function makeHero(kind, { n = 0, body, skin, eyes, tone, base = 'assets/hero/', kit = kind, gear: own, calm, extra } = {}) {
  const c = (kind==='attendant' && BAND[n-3]) || CAST[kind]?.[n % CAST[kind].length] || {};
  // Only the first gate attendant wears the rake carrier’s head. Later cast slots
  // reuse the original body and complexion.
  if (kind === 'attendant' && n === 0 && !body) {
    body = 'att3';
    tone ??= [.767, .728, .681];
    eyes ??= [.048, .022, .009];
  }
  body ??= c.body ?? 'm1'; skin ??= c.skin ?? body; eyes ??= c.eyes; tone ??= c.tone;
  const portrait = c.body===body && c.skin===skin ? c.portrait : undefined;
  const b = await makeBody(body, { base, skin, eyes, tone, portrait }), nodes = kit ? await b.wear(kit) : {};
  const horn = extra ? (await b.wear(...extra))[extra[1]] : null; if (horn) b.root.add(horn); const seat = horn && lipSeat(b).add(new THREE.Vector3(-.006,.0035,-.0018)), tube = horn && tubeOf(horn), bar = horn && Array.from({ length: 41 }, (_, i) => HORN.bar.clone().addScaledVector(HORN.along, (i - 20) * 0.02)); // one piece of another kit: the horn of a musician
  const bones = b.bones.filter((x) => !/twist|jaw|eye/.test(x.name)), heroSkin = new HeroSkin(bones, bones.map((x) => b.rest[b.bones.indexOf(x)])), { gear, hold } = gearOf(nodes, heroSkin.joints), man = new HeroMan(kind, heroSkin.joints, typeof own === 'function' ? own(heroSkin.joints) : own ?? gear, { calm }); if (portrait==='tuba') {
    // The tuba is a free prop. Supply its player with the head-local
    // contact point, just as for each man's own cornu.
    const tip=lipSeat(b);
    man.mouthpiece=[tip.x,tip.y,tip.z-.0013];
  }
  if (kit === 'referee' || kit === 'attendant') man.loose = [0.37, 0.3];
  const grips = body === CAST[kind]?.[0].body && kit === kind && !own ? GRIPS[kind] : null, fists = { r: new Fist(b, 'r', grips?.r), l: new Fist(b, 'l', grips?.l) }, HC = new THREE.Vector3(), HA = new THREE.Vector3(), HN = new THREE.Vector3(), slide = hold.weapon?.o.name === 'sword' && !grips?.r ? 0.0455 - fists.r.edge : 0; // a hilt is pushed up until its guard sits on the forefinger
  if (grips) for (const side of ['r', 'l']) onSkin(b, side, fists[side]);
  // the dagger in the belt goes with the hips, its hilt lies on the waist: when he bends, the hilt leans with him about the edge of the belt
  let lean = null; if (nodes.dagger) { const D = nodes.dagger, g = D.getObjectByName('grip_r_dagger'), at = new THREE.Vector3(0, 0.05, 0).applyQuaternion(g.quaternion).add(g.position), S1 = b.B.spine_01, S2 = b.B.spine_02, was = S1.quaternion.clone().multiply(S2.quaternion).invert(), no = new THREE.Quaternion(), q = new THREE.Quaternion(); lean = () => { q.copy(S1.quaternion).multiply(S2.quaternion).multiply(was); D.quaternion.copy(no).slerp(q, 0.7); D.position.copy(at).applyQuaternion(D.quaternion).negate().add(at); }; }
  const back = {}, B = man.body; for (const [use, h] of Object.entries(hold)) { h.o.matrixAutoUpdate = false; h.o.traverse((m) => { if (m.isMesh) m.frustumCulled = false; }); b.root.add(h.o); back[use] = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...(use === 'weapon' ? B.wq : B.sq))).invert(); }
  let net = null; if (nodes.net) { nodes.net.removeFromParent(); man.thrown = new Net(man, n + 7); net = netMesh(THREE, man.thrown, await netMaterials(base)); man.hooks.push((m, dt) => man.thrown.update(dt)); } const expression = new Expression(n, kind); let far = 0, last = 0, release = 0; const meshes = []; b.root.traverse((m) => { if (m.isMesh) meshes.push(m); }); if (net) meshes.push(net.web, net.line);
  return { kind, man, b, nodes, hold, fists, root: b.root, meshes, hero: true, apart: net?.group, // apart: his net lies in the world, not on him
    show(on) { b.root.visible = on; if (net) net.group.visible = on; }, level(d) { far = d; b.detail?.(man.ceremony && d < 11 ? Math.min(d,7) : d); },
    // the picture is taken from inside his head: helmet, eyes and lashes are not drawn (his shadow lacks the helmet too)
    inside(on) { man.firstPerson = on; man.mine = on && !!nodes.galerus; for (const m of [b.mouth, b.lash, ...b.eye]) m.visible = !on; if (on || !nodes.helmet) b.hair.visible = !on; for (const k of ['helmet', 'crest']) if (nodes[k]) nodes[k].visible = !on; },
    draw(t = last) { const dt = Math.min(0.1, Math.max(0, t - last)); last = t; const deep = Math.abs(man.y - ARENA_Y) < 0.05 ? SINK : 0; b.root.position.set(man.x, man.y - deep, man.z); b.root.rotation.y = man.yaw; heroSkin.apply(man); if (nodes.shoe_l) { b.B.ball_l.quaternion.identity(); b.B.ball_r.quaternion.identity(); } else if (deep) { b.B.ball_l.quaternion.multiply(TOES); b.B.ball_r.quaternion.multiply(TOES); } HELD2.r = !!man.modeR && !!hold.weapon; HELD2.l = (man.modeL === 1 && !!hold.shield) || man.modeL === 2; b.twist(HELD2); lean?.(); b.look(man.eyes[0], -man.eyes[1]);
      const a = man.act, strain = Math.min(1,Math.max(0,((man.fatigue || 0)-.42)/.58));
      // the things in his hands, or on the sand where he let them go: arena_rig keeps their place as two more bones
      if (far < 12 && fists.l.grip) { const up = b.B.upperarm_l; up.position.copy(up.userData.at ??= up.position.clone()); } // reach() may have moved the shoulder
      const { R, P } = B; let moved = false; for (const [use, h] of Object.entries(hold)) { const w = use === 'weapon', i = w ? WEAPON : SHIELD, o = i * 9, held = w ? man.modeR : man.modeL === 1; h.o.visible = !!held || !!man.free[w ? 0 : 1]; if (!h.o.visible) continue; qm3(M1, R, o, 0, 0, 0); const r = w ? B.grip0 : B.plate.rel; V1.set(r[0], r[1], r[2]).applyMatrix4(M1); M1.multiply(back[use]); M1.multiply(M2.makeTranslation(0, 0, w ? -slide : -BOSS)); const e = M1.elements; e[12] += P[i * 3] + V1.x; e[13] += P[i * 3 + 1] + V1.y + (held ? 0 : deep); e[14] += P[i * 3 + 2] + V1.z; h.o.matrix.copy(M1).multiply(h.local); h.o.matrixWorldNeedsUpdate = true;
        if (held && far < 12) { b.root.updateWorldMatrix(true, false); const m = M3.copy(M1), k = m.elements, side = w ? 'r' : 'l'; HC.set(k[12], k[13], k[14]); b.B[`hand_${side}`].updateWorldMatrix(true, false); if (w) HA.set(k[8], k[9], k[10]); else HA.set(k[0], k[1], k[2]); const f = fists[side], r = THICK[h.o.name] ?? 0.0135; if (f.grip) { f.free = w ? man.cross : 0; f.hold(HC, HA, !w || h.o.name === 'sword', V1, w ? null : HN.set(k[8], k[9], k[10])); if (w && man.cross > 0) f.beside(HC, HA, V1, man.cross); reach(b, side, V1); moved = true; } else f.seat(HC, HA, r, V1); HC.add(V1); { const e = h.o.matrix.elements; e[12] += V1.x; e[13] += V1.y; e[14] += V1.z; } if (!f.grip) f.close(HC, HA, r); if (w && man.modeL === 2) { b.B.hand_l.updateWorldMatrix(true, false); if (fists.l.grip) { fists.l.hold(HC, HA, null, V1); reach(b, 'l', V1, HA); const open = THREE.MathUtils.smoothstep(V1.length(), 0.004, 0.03); if (open > 0) for (const j of fists.l.joints) j.quaternion.slerp(NONE, 0.85 * open); /* still too far: he lets go of it */ } else fists.l.close(HC, HA, r); } } }
      if (moved) b.twist(HELD2);
      if (far < 12) alignGrip(this, fists.r, hold.weapon?.o);
      const flinch = this.boutPose && far<12 ? this.boutPose.draw(this,dt) : 0;
      expression.draw(this,dt,t,flinch,horn);
      if (far<12 && man.modeR && hold.weapon && !man.fork && man.base===man.kit?.guard) {
        const loose = .64 + .14*Math.sin(t*3.1) + .22*strain;
        const close = a?.hit ? 1 : man.bladeWard ? .9 : 0;
        release += ((1-close)*loose-release)*(1-Math.exp(-dt*(close ? 28 : 8)));
        fists.r.relax(release);
      }
      if (net) { if (!net.group.parent) b.root.parent?.add(net.group); net.group.visible = b.root.visible && man.thrown.ready; net.draw(far); }
      if (horn) { // the mouthpiece at the lips, the bar in the left fist, the bell over the head
        const lips=V1.copy(seat); b.root.updateMatrixWorld(true); b.root.worldToLocal(b.B.head.localToWorld(lips)); const fist = b.root.worldToLocal(b.B.hand_l.localToWorld(fists.l.palm.clone()));
        const frame = (o, axis, up, m) => { const x = axis.clone().normalize(), y = up.clone().addScaledVector(x, -up.dot(x)).normalize(); return m.makeBasis(x, y, x.clone().cross(y)).setPosition(o); }; { const v = HORN.bar.clone().sub(HORN.mouth), t = v.dot(HORN.along), past = fist.distanceToSquared(lips) - v.lengthSq() + t * t, at = Math.max(-0.29, Math.sqrt(Math.max(0, past)) - t); horn.rest = frame(HORN.mouth, v.addScaledVector(HORN.along, at), HORN.bell.clone().sub(HORN.mouth), new THREE.Matrix4()).invert(); } // he holds the bar where his hand is as far from the lips as the bar is from the mouthpiece
        HC.copy(fist); frame(lips, fist.sub(lips), HORN.up, M1).multiply(horn.rest).decompose(horn.position, horn.quaternion, horn.scale); if (far < 12) { grasp(b, fists.l, bar, horn, 'l', 0.0125); grasp(b, fists.r, tube, horn, 'r', 0.0095); } }
      if (!man.firstPerson && far < 12) connectWeapon(this);
      b.sway(dt, undefined, man.ceremony?.wind, man.gait ? man.speedNow : 0);
    } };
}
