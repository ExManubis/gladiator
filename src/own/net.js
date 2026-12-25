import {closeGrip} from '../hero_wrist.js';
import { forkWind } from './wind.js';
// What the net man sees of himself: the trident lies steadily before him with his left fist on it, the net hangs from that fist, his throwing hand passes well before his face, and the bronze on his shoulder keeps clear of his eye.
// Only for the eye: runs after his figure is placed and the camera stands (View.update), moves the bones of both arms, the trident, the net and the shoulder guard, and puts all back when he is seen from outside.
// The fight never hears of it: HeroMan, its hooks and net.js keep their own places. In a blow the point is where the fight has it when it arrives.
// All numbers S. Places are [right, up, forward] from his eye in metres, on the level, turned with his look.
import * as THREE from 'three/webgpu';

const REAR = [0.24, -0.46, -0.3], POINT = [-0.05, -0.13, 1.2]; // where the right fist and the point are at rest
const FRONT = 0.47;                         // metres before the eye at which the left fist holds the shaft; it slides through this fist when he draws
const LIFT = 0.1;                           // metres by which the right fist comes up in a blow or a parry, so that the left one stays in the picture
const NOD = 0.45, NODS = [-0.5, 0.4];       // share of his look up and down that the trident follows, and how far
const TURN = 0.45;                          // radians between his body and his look that his arms make up for
const SPIN = 1.0;                           // radians by which a hand goes round the shaft at most, so that its wrist is not bent
const REACH = 0.985, SHRUG = 0.05;          // share of the length of an arm that is used; metres that the shoulder gives
const THROW = [[0.45, .46, .02, -.09], [.53, .42, .12, .11], [.60, .34, .11, .33], [.67, .22, .02, .51], [.78, .03, -.14, .55], [.93, -.08, -.34, .41], [1.15, .12, -.46, .22]]; // the right fist in the clip netCast: second, place
const HAUL = [0.03, 0.2, 0.2];              // how much higher and further forward it takes the cord in netHaul
const FOLLOW = 0.28;                        // seconds in which the flying net goes over from the hand he sees to its true way
const GUARD = { clear: 0.265, look: -0.55, edge: 0.07, most: 0.46 }, AWAY = [0.35, -0.75, -0.56]; // the bronze gives way along AWAY (to his left, up, forward) until no point of it is nearer to the eye than clear, and until it is below the picture by edge (radians) while he looks no further down than look
const STEADY = /\/(guard\d?|bounce|advance|retreat|left|right|dash|threat|press|limp|spent|tired)$/, BLOW = /^(thrust|low)2?$|^(feint|hook)$/, STEP = /^(slip|void)/;
const { min, max, abs, exp } = Math, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion();
const [G, A, T, R, P, D, S, E, W, U, L, N, C, H, K, TO, TP] = Array.from({ length: 17 }, v3), [Q, QU, QL, QH, QP, QT, TQ] = Array.from({ length: 7 }, q4), M = new THREE.Matrix4(), M2 = new THREE.Matrix4();

export class OwnNet {
  offsets = new Float64Array(6);
  constructor(hero, view) {
    const { b } = hero; Object.assign(this, { hero, view, man: hero.man, on: false, fresh: false, w: new Float64Array(5), v: new Float64Array(5), gone: v3(), fly: 0, dl: v3(), dr: v3() }); // w: [the place at rest, along the shaft, lift, left fist, haul], v: their speeds
    this.bones = ['l', 'r'].flatMap((q) => [b.B[`upperarm_${q}`], b.B[`lowerarm_${q}`], b.B[`hand_${q}`], ...hero.fists[q].joints]); this.was = this.bones.map(() => ({ q: q4(), p: v3() })); this.shaft = new THREE.Matrix4(); this.back = hero.hold.weapon.local.clone().invert(); this.long = hero.man.gear.weapon.length; this.net = { at: v3(), ring: null };
    this.up = ['l', 'r'].map((q) => b.B[`upperarm_${q}`]); this.upAt = this.up.map((x) => x.position.clone()); const draw = hero.draw; hero.draw = (...a) => { if (this.kept) this.up.forEach((x, i) => x.position.copy(this.upAt[i])); draw.apply(hero, a); this.fresh = true; }; // from now on the bones are the true ones again
  }
  static of(hero, view) { const o = (hero.own ??= new OwnNet(hero, view)); o.off(); o.view = view; return o; } // one for each figure: a new bout has a new View
  // the true pose: kept after each draw, given back before the next change and when somebody else looks
  keep() { this.bones.forEach((x, i) => { this.was[i].q.copy(x.quaternion); this.was[i].p.copy(x.position); }); this.shaft.copy(this.hero.hold.weapon.o.matrix); const g = this.hero.apart; if (g) { const a = this.cord(g).array; (this.net.ring ??= new Float32Array(CORD.n * CORD.sides * 3)).set(a.subarray(CORD.from, CORD.from + this.net.ring.length)); this.net.at.copy(g.position); } this.fresh = false; this.kept = true; }
  restore() { if (!this.kept) return; this.bones.forEach((x, i) => { x.quaternion.copy(this.was[i].q); x.position.copy(this.was[i].p); }); const o = this.hero.hold.weapon.o; o.matrix.copy(this.shaft); o.matrixWorldNeedsUpdate = true; const g = this.hero.apart; if (g) { const c = this.cord(g); c.array.set(this.net.ring, CORD.from); c.needsUpdate = true; g.position.copy(this.net.at); } this.settle(false); }
  cord(g) { return g.children[1].geometry.attributes.position; }
  off() { if (this.on && !this.fresh) this.restore(); this.on = false; this.kept = false; this.offsets.fill(0); this.w.fill(0); this.v.fill(0); }
  settle(own) { const { b } = this.hero; for (const a of b.arms) a.turn(); b.galerus?.sit(); if (own) this.guard(); }
  // ---- how much of each change holds now
  want() {
    const m = this.man, o = [0, 1, 0, 0, 0], two = m.modeL === 2 && m.modeR && m.now?.both && !m.now.raw && !(m.cross > 0.5), a = m.act, n = a?.name ?? ''; let q = 9; if (n === 'netHaul') o[4] = 1; if (!two) return [o, 12];
    if (!a) { if (!STEADY.test(m.now.name) && !STEADY.test(m.base?.name ?? '')) return [o, 7]; o[0] = 0.88; o[3] = 1; }
    else if (/^cut[LRD]$/.test(n)) {
      const t = m.t-a.hit;
      o[0] = .70 - .46*ease((t+.195)/.13)*(1-ease(t/.105)) - .17*ease(t/.105);
      o[1] = .63;
      o[2] = .9;
      o[3] = 1;
      q = 38;
    }
    else if (n==='parry') { o[0] = .85; o[2] = .8; o[3] = 1; q = 30; }
    else if (BLOW.test(n)) { const go = m.t > (a.ready ?? 0) + 0.01, home = m.t > (a.hit ?? 0) + 0.08; o[0] = go && !home ? .28 : .70; o[1] = go ? .18 : .5; o[2] = go && !home ? 1 : .45; o[3] = 1; q = go ? (home ? 15 : 22) : 18; }
    else { o[0] = STEP.test(n) ? 0.65 : 0.4; o[1] = 0.5; o[2] = 0.7; o[3] = 1; q = 12; } return [o, q];
  }
  update(dt) {
    const { hero, man: m, view, w, v } = this, { b } = hero, root = b.root, c = view.camera, e = c.position; if (this.fresh) this.keep(); else this.restore(); if (!this.kept) return;
    const [to, q] = this.want(), first = !this.on; this.on = true; for (let n = max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) for (let i = 0; i < 5; i++) { v[i] += (q * q * (to[i] - w[i]) - 2 * q * v[i]) * h; w[i] += v[i] * h; } if (first) to.forEach((x, i) => { w[i] = x; });
    // the frame of his look
    let turn = view.yaw - m.yaw - Math.PI; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI)); const yaw = m.yaw + Math.PI + clamp(turn, -TURN, TURN), nod = clamp(view.pitch, ...NODS) * NOD, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(nod), sp = Math.sin(nod);
    const place = (o, x, y, z) => { const f = z * cp - y * sp, u = z * sp + y * cp; return o.set(e.x + x * cy - f * sy, e.y + u, e.z - x * sy - f * cy); }, ahead = (p) => -(p.x - e.x) * sy - (p.z - e.z) * cy;
    root.updateMatrixWorld(true); const F = hero.fists, hand = { l: b.B.hand_l, r: b.B.hand_r }, l0 = F.l.palm.clone().applyMatrix4(hand.l.matrixWorld), r0 = F.r.palm.clone().applyMatrix4(hand.r.matrixWorld);
    // ---- the trident
    M.multiplyMatrices(root.matrixWorld, this.shaft).multiply(this.back); G.setFromMatrixPosition(M); A.setFromMatrixColumn(M, 2).normalize(); const one = 1 - clamp(m.cross ?? 0), k = w[0] * one, up = w[2] * LIFT * one, left = clamp(w[3]) * one; let moved = false;
    if (k > 1e-3 || up > 1e-3 || left > 1e-3) {
      moved = true; T.copy(G).addScaledVector(A, this.long); forkWind(m, view.ctx.fight?.me, P, R, place, POINT, REAR, this.offsets, dt, view.weight); D.subVectors(P, R).normalize(); const go = (1 - clamp(w[1])) * D.dot(S.subVectors(T, P)); P.addScaledVector(D, go); R.addScaledVector(D, go); P.lerp(T, 1 - k); R.lerp(S.copy(G).setY(G.y + up), 1 - k); D.subVectors(P, R).normalize(); // go: in a blow it slides as the fight has it, on the line of his guard
      Q.setFromUnitVectors(A, D); R.copy(P).addScaledVector(D, -this.long); M2.makeRotationFromQuaternion(Q).setPosition(S.copy(R).sub(E.copy(G).applyQuaternion(Q))); M.copy(root.matrixWorld).invert().multiply(M2).multiply(root.matrixWorld); const o = hero.hold.weapon.o; o.matrix.multiplyMatrices(M, this.shaft); o.matrixWorldNeedsUpdate = true; // R: the grip, D: along the shaft
      const s = L.subVectors(l0, G).dot(A), z0 = ahead(R), dz = ahead(P) - z0, level = ease((dz / this.long - 0.35) / 0.35), front = ((FRONT - z0) / max(dz, 0.3)) * this.long, share = one * left;
      QT.copy(Q); this.hold('r', R, D, 0, QT, share); this.hold('l', R, D, s + (clamp(front, 0.2, this.long - 0.35) - s) * left * level, QT, share); // level: a shaft held across has no front
      if (m.act?.name==='cutD') {
        const grip=share*ease(m.t/.12)*(1-ease((m.t-m.act.hit-.28)/Math.max(.01,m.act.clip.time-m.act.hit-.28)));
        closeGrip(F.r,m,grip,true);
        closeGrip(F.l,m,grip*.7,true);
      }
    }
    // ---- the throwing hand, and the hand on the cord
    let hw = 0; if (m.act?.name === 'netCast' && m.cross > 0) { const t = m.t; let i = 0; while (i < THROW.length - 2 && t > THROW[i + 1][0]) i++; const a = THROW[i], z = THROW[i + 1], u = ease((t - a[0]) / (z[0] - a[0])); hw = ease((t - 0.42) / 0.16) * (1 - ease((t - 0.95) / 0.22)); if (hw > 0) place(C, a[1] + (z[1] - a[1]) * u, a[2] + (z[2] - a[2]) * u, a[3] + (z[3] - a[3]) * u).sub(r0).multiplyScalar(hw); }
    if (hw <= 0) { hw = clamp(w[4]) * clamp(m.cross ?? 0); C.set(0, 0, 0); if (hw > 1e-3) { place(C, ...HAUL).sub(e).multiplyScalar(hw); } } if (hw > 1e-3) { moved = true; S.setFromMatrixPosition(hand.r.matrixWorld).add(C); this.arm('r', S, -0.5); }
    if (moved) root.updateMatrixWorld(true); this.dl.copy(F.l.palm).applyMatrix4(hand.l.matrixWorld).sub(l0); this.dr.copy(F.r.palm).applyMatrix4(hand.r.matrixWorld).sub(r0); this.settle(true); this.hang(dt);
  }
  // one fist on the shaft, s metres before the grip. g, d: grip and direction in the world; turn: how the shaft has turned; k: how much of this holds, for a hand that is about to let go
  hold(side, g, d, s, turn, k) {
    const { hero } = this, { b } = hero, f = hero.fists[side], hand = b.B[`hand_${side}`], up = b.B[`upperarm_${side}`], low = b.B[`lowerarm_${side}`], root = b.root; TP.copy(f.palm).applyMatrix4(hand.matrixWorld); hand.getWorldQuaternion(TQ); S.setFromMatrixPosition(up.matrixWorld); const l = REACH * (low.position.length() + hand.position.length() + 0.05); // the fist reaches further than the wrist
    N.copy(g).addScaledVector(d, s).sub(S); const h = N.dot(d), far = N.lengthSq() - h * h, r = Math.sqrt(max(0, l * l - far)); s += clamp(h, -r, r) - h; H.copy(g).addScaledVector(d, s); // where the arm is too short, the fist takes the shaft nearer to him
    hand.getWorldQuaternion(QH).premultiply(turn);
    const forearm = this.arm(side, H);
    L.copy(f.along).applyQuaternion(QH);
    L.addScaledVector(d, -L.dot(d));
    N.copy(forearm).addScaledVector(d, -forearm.dot(d));
    const c = L.dot(N), v = K.crossVectors(L, N).dot(d);
    let spin = N.length() > .05 ? clamp(Math.atan2(v,c), -SPIN, SPIN)*ease(N.length()/.4) : 0;
    // Let the forward wrist roll around the shaft as the rear hand
    // lifts it. The two grips retain their separation on the same axis.
    const a=this.man.act;
    if (a?.name==='cutD' && !this.man.checkBlade && !this.man.struck) {
      const t=this.man.t, u=t-a.hit;
      const wind=ease(t/a.ready)*(1-ease((u+.20)/.20));
      const follow=ease(u/.13)*(1-ease((u-.13)/.21));
      spin+=(side==='l' ? .24 : -.15)*(wind-.64*follow);
    }
    QH.premultiply(Q.setFromAxisAngle(d,clamp(spin,-SPIN,SPIN)));
    this.face(hand,QH);
    for (let n = 0; n < 3; n++) { W.setFromMatrixPosition(hand.matrixWorld); if (n) { U.copy(H); root.worldToLocal(U); L.copy(d).transformDirection(M2.copy(root.matrixWorld).invert()); f.free = 0; f.hold(U, L, side === 'l' ? null : false, K); const w9 = K.length(); K.transformDirection(root.matrixWorld).multiplyScalar(w9); hand.updateWorldMatrix(false, true); hand.getWorldQuaternion(QH); W.setFromMatrixPosition(hand.matrixWorld); } if (n) W.sub(K); else W.add(H).sub(N.copy(f.palm).applyMatrix4(hand.matrixWorld)); this.arm(side, W); this.face(hand, QH); }
    // With both hands engaged the forward hand slides on the wood.
    // Keep its finger pose fitted even near the reach limit, where the
    // generic reach solver otherwise starts opening the fingers.
    if (side==='l' && a?.name==='cutD' && f.grip) {
      L.copy(d).applyQuaternion(Q.copy(QH).invert());
      const angle=Math.atan2(L.dot(f.along)*Math.sign(L.dot(f.across)),Math.abs(L.dot(f.across)))*180/Math.PI;
      const poses=f.grip;
      let j=0;
      while(j<poses.length-2 && angle>poses[j+1].slant) j++;
      const lo=poses[j], hi=poses[j+1] ?? lo;
      const blend=lo===hi ? 0 : clamp((angle-lo.slant)/(hi.slant-lo.slant));
      f.joints.forEach((bone,i)=>bone.quaternion.copy(lo.q[i]).slerp(hi.q[i],blend));
    }
    if (k > 0.999) return; const first = this.bones.indexOf(hand); f.joints.forEach((j, i) => j.quaternion.slerp(this.was[first + 1 + i].q, 1 - k)); N.copy(f.palm).applyMatrix4(hand.matrixWorld); QH.slerp(TQ, 1 - k); this.face(hand, QH); W.setFromMatrixPosition(hand.matrixWorld).add(N.lerp(TP, 1 - k)).sub(L.copy(f.palm).applyMatrix4(hand.matrixWorld)); this.arm(side, W); this.face(hand, QH);
  }
  // shoulder and elbow bring the wrist to a place; the elbow stays on its side, the hand keeps its bend. at: in the world
  arm(side, at, lift = side === 'l' ? -0.12 : 0.19 * this.w[0] - 0.08) { // lift: so far the elbow is drawn up or down
    const to = TO.copy(at), { b } = this.hero, up = b.B[`upperarm_${side}`], low = b.B[`lowerarm_${side}`], hand = b.B[`hand_${side}`]; S.setFromMatrixPosition(up.matrixWorld); E.setFromMatrixPosition(low.matrixWorld); W.setFromMatrixPosition(hand.matrixWorld); const a = low.position.length(), c = hand.position.length(); U.subVectors(to, S); let l = U.length(); const most = (a + c) * REACH;
    if (l > most) { const go = min(l - most, SHRUG); up.parent.getWorldQuaternion(QP); up.position.add(K.copy(U).multiplyScalar(go / l).applyQuaternion(Q.copy(QP).invert())); S.addScaledVector(U, go / l); E.addScaledVector(U, go / l); W.addScaledVector(U, go / l); l = min(l - go, most); } l = max(l, abs(a - c) + 0.02); U.normalize();
    const x = (a * a + l * l - c * c) / (2 * l), h = Math.sqrt(max(0, a * a - x * x)); N.subVectors(E, S); N.y += lift; N.addScaledVector(U, -N.dot(U)).normalize(); L.copy(S).addScaledVector(U, x).addScaledVector(N, h); // the new elbow
    up.getWorldQuaternion(QU); low.getWorldQuaternion(QL); up.parent.getWorldQuaternion(QP); Q.setFromUnitVectors(K.subVectors(E, S).normalize(), N.subVectors(L, S).normalize()); QU.premultiply(Q); QL.premultiply(Q); K.subVectors(W, E).normalize().applyQuaternion(Q); N.copy(S).addScaledVector(U, l).sub(L).normalize(); QL.premultiply(Q.setFromUnitVectors(K, N)); up.quaternion.copy(QP.invert()).multiply(QU); low.quaternion.copy(QU.invert()).multiply(QL); up.updateWorldMatrix(false, true); return N; // the way of the forearm
  }
  face(hand, q) { hand.parent.getWorldQuaternion(QP); hand.quaternion.copy(QP.invert()).multiply(q); hand.updateWorldMatrix(false, true); }
  // ---- the bronze gives way, not the eye
  guard() {
    const g = this.hero.b.galerus; if (!g) return; const n = g.node, { view } = this, e = view.camera.position, yaw = view.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw), by = this.man.yaw, X = AWAY[0] * Math.cos(by) + AWAY[2] * Math.sin(by), Y = AWAY[1], Z = AWAY[2] * Math.cos(by) - AWAY[0] * Math.sin(by);
    const a = clamp(view.camera.rotation.x, GUARD.look, 0.9) - (view.fov * Math.PI) / 360 - GUARD.edge, ny = Math.cos(a), nf = -Math.sin(a), nx = -sy * nf, nz = -cy * nf, along = -(X * nx + Y * ny + Z * nz); let far = 0; // the plane of the lower edge of the picture
    n.updateMatrix(); n.updateWorldMatrix(true, false); for (const q of (this.rim ??= spread(n))) { S.copy(q).applyMatrix4(n.matrixWorld).sub(e); const out = along > 0.2 ? (S.x * nx + S.y * ny + S.z * nz) / along : 0; if (out > far && S.x * -sy - S.z * cy > -0.02 - out) far = out; const h = S.x * X + S.y * Y + S.z * Z, c = GUARD.clear * GUARD.clear - S.lengthSq() + h * h; if (c > 0) far = max(far, Math.sqrt(c) - h); }
    this.far = far = min(far, GUARD.most); if (!far) return; n.parent.getWorldQuaternion(Q).invert(); n.position.add(S.set(X, Y, Z).multiplyScalar(far).applyQuaternion(Q));
  }
  // ---- the net goes where his fists are in the picture
  hang(dt) {
    const g = this.hero.apart, n = this.man.thrown; if (!g || !n) return; const s = n.state, m = this.man; let k = 0; D.set(0, 0, 0);
    if (s === 'held') D.copy(this.dl); else if (s === 'gather') D.copy(this.dl).multiplyScalar(ease(n.t / 0.55)); else if (s === 'swing') D.copy(this.dl).lerp(this.dr, ease((m.act?.name === 'netCast' ? m.t : n.t) / 0.28));
    else if (s === 'fly') { k = 1 - ease(n.t / FOLLOW); D.copy(this.gone).multiplyScalar(k); } if (s !== 'fly') this.gone.copy(D); g.position.copy(this.net.at).add(D); const p = this.cord(g), a = p.array, r = this.net.ring; N.copy(this.dr).sub(D); for (let i = 0; i < CORD.n; i++) { const f = 1 - i / (CORD.n - 1); for (let j = 0; j < CORD.sides; j++) { const o = (i * CORD.sides + j) * 3, q = CORD.from + o; a[q] = r[o] + N.x * f; a[q + 1] = r[o + 1] + N.y * f; a[q + 2] = r[o + 2] + N.z * f; } } p.needsUpdate = true;
  }
}
// points spread over a piece, in its own frame
function spread(o) {
  const all = [], out = []; o.updateWorldMatrix(true, true); const back = o.matrixWorld.clone().invert(); o.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) all.push(v3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(back)); });
  let far = all[0]; const free = all.map(() => 1e9); while (out.length < 110 && far) { out.push(far); let best = 0, next = null; all.forEach((p, i) => { free[i] = min(free[i], p.distanceToSquared(far)); if (free[i] > best) { best = free[i]; next = p; } }); far = next; } return out;
}
const CORD = { n: 18, sides: 4, from: 48 * 4 * 3 }; // the line to his wrist in the second mesh of netMesh (src/net.js): CORD rings of SIDES points, after the SECTORS rings of the edge
