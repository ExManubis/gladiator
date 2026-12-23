// The things that are handed over and carried at the end: palm, purse, dish of gold, wreath, wooden sword, and the bier. Shapes: things_shape.js.
// A thing in a hand hangs on the bone of that hand, set after the man is drawn, so it is never a picture late; the fingers close on it (Fist of hero.js).
// makePalms(ctx): one set for the page, ctx.things. draw(men, dt, bout): men: the drawn figures ({ man, b, fists, root }) of arena.js or of the test stage.
//   bout.hands = { 0: [{ what, hand, since }], 1: [...], carriers: [{ man, what, hand }] }; without it man.palm says who has a palm. bout.bier = { x, z, yaw, h, on, state, cover }: h: height of the bed, on: more than 0 when bout.killed lies on it, cover 0..1: how far the cloth is drawn over him, from the feet (missing: no cloth)
// S  who holds what: the winner keeps the sword in his right hand and takes the palm in the left, as winners do on the reliefs; so his shield should be put down first. If it is still on his arm, the palm stands between thumb and grip and rises behind its rim.
import * as THREE from 'three/webgpu';
import { inside } from '../arena_fight.js';
import { PALM, BIER, COVER, clock, palmShape, palmMaterial, goodsMaterial, purseShape, dishShape, crownShape, swordShape, bierShape, coverShape } from './things_shape.js';

const ROOM = { palm: 5, money: 2, dish: 1, crown: 1, sword: 1 }, R = { palm: PALM.r, money: 0.0125, dish: 0.004, crown: 0.006, sword: 0.0138 }; // how many at once; half the thickness where the hand is
const SLANT = { palm: 14, sword: 16 }, NEAR = 14, SPRING = { palm: [13, 0.16], money: [7, 0.12] }; // degrees that a rod leans to the finger tips in a fist; metres; quickness and damping
const v3 = () => new THREE.Vector3(), m4 = () => new THREE.Matrix4(), qn = () => new THREE.Quaternion(), D = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const A = v3(), B = v3(), C = v3(), X = v3(), Y = v3(), Z = v3(), S = v3(), E = v3(), W = v3(), G = v3(), U = v3(), L = v3(), H = v3(), M = m4(), N = m4(), Q = qn(), Q1 = qn(), Q2 = qn(), Q3 = qn(), Qr = qn();
const turn = (z, x, out) => { X.copy(x).addScaledVector(z, -x.dot(z)).normalize(); return out.setFromRotationMatrix(M.makeBasis(X, Y.crossVectors(z, X), z)); }; // frame with z along z, x as near to x as may be

// where a rod lies in the closed hand, in the frame of the hand bone: middle of the grip, z to the thumb, x across the palm, y back to the wrist
function seat(f, r, slant) { const k = f.k, a = slant * D, o = m4(); C.copy(f.palm).addScaledVector(f.out, r + (0.0185 - 0.028) * k).addScaledVector(f.along, -0.013 * k); Z.copy(f.across).multiplyScalar(Math.cos(a)).addScaledVector(f.along, Math.sin(a)).normalize(); X.copy(f.out).multiplyScalar(-f.side); X.addScaledVector(Z, -X.dot(Z)).normalize(); return o.makeBasis(X, Y.crossVectors(Z, X), Z).setPosition(C); }

// ---- an arm that holds a palm, for clips that know nothing of it: the fist before the shoulder, or raised. w: 0 as the clip has it, 1 as here; high 0..1
const armed = (a) => a.man.modeR && !a.man.free?.[0] && !!a.hold?.weapon; // his own weapon is in his right hand. One that was let go stays his `mid`: that is why the old palm lay metres away
const REST = new WeakMap(); function rest(b, s) {
  let all = REST.get(b); if (!all) REST.set(b, (all = {})); if (all[s]) return all[s]; const at = (n) => b.joints[b.bones.indexOf(b.B[`${n}_${s}`])], S0 = at('upperarm'), E0 = at('lowerarm'), W0 = at('hand'), u = E0.clone().sub(S0), l = W0.clone().sub(E0), h = u.clone().cross(l); if (h.length() < 0.004) h.set(0, s === 'l' ? -1 : 1, 0); h.normalize();
  const o = { U: u.length(), L: l.length(), u: turn(u.clone().normalize(), h, qn()).invert(), l: turn(l.clone().normalize(), h, qn()).invert() }; return (all[s] = o);
}
const LOW = [0.1, -0.24, 0.31], HIGH = [0.13, 0.4, 0.25], MINE = [0.19, -0.11, 0.47], TILT = [-0.12, 0.84, 0.42]; // S  from the shoulder to the fist: outwards, up, forward. MINE: a player's own, raised so that he has it in his eye
// S  his own palm: he carries it before his left shoulder, where he sees it, and lifts it over his head for a moment when he comes near the wall: at once, then every few seconds
const LIFT = { near: 6, long: 1.5, again: 6.5 }; const raised = (r, m, dt) => { r.gone = (r.gone ?? 9) + dt; if (r.gone > LIFT.again && r.w > 0.9 && inside(m.x, m.z) < LIFT.near) r.gone = 0; return r.gone < LIFT.long ? 1 : 0; };
function hold(a, s, grip, w, high, mine) {
  const { b, fists } = a, f = fists[s], o = rest(b, s), m = s === 'l' ? 1 : -1, up = b.B[`upperarm_${s}`], low = b.B[`lowerarm_${s}`], hand = b.B[`hand_${s}`], root = b.root; root.updateMatrixWorld(true); root.getWorldQuaternion(Qr).invert(); N.copy(root.matrixWorld).invert(); S.setFromMatrixPosition(up.matrixWorld).applyMatrix4(N);
  const T = mine ? MINE : LOW, g = (i) => T[i] + (HIGH[i] - T[i]) * high; G.set(m * g(0), g(1), g(2)).add(S);
  // the way the rod stands, and the knuckles forward and a little inwards
  Z.set(m * 0.2, 0.95, 0.04 + 0.1 * high); if (mine) Z.lerp(H.set(m * TILT[0], TILT[1], TILT[2]), 1 - high); Z.normalize(); // S  his own leans away from him and to the middle, so that the frond stands in the picture and not over it
   H.set(-m * 0.38, 0, 0.92).addScaledVector(Z, -H.dot(Z)).normalize(); const e = grip.elements, z0 = A.set(e[8], e[9], e[10]), y0 = B.set(-e[4], -e[5], -e[6]); Q3.copy(turn(Z, H, Q1)).multiply(turn(z0, y0, Q2).invert()); // the hand, in the frame of the man
  W.set(e[12], e[13], e[14]).applyQuaternion(Q3); W.subVectors(G, W); A.subVectors(W, S); const far = A.length(), d = clamp(far, 0.12, (o.U + o.L) * 0.985); A.divideScalar(far || 1); W.copy(S).addScaledVector(A, d); const along = (o.U * o.U - o.L * o.L + d * d) / (2 * d), off = Math.sqrt(Math.max(0, o.U * o.U - along * along));
  B.set(m * (0.5 + 0.5 * high), -0.85 + 0.4 * high, -0.35); B.addScaledVector(A, -B.dot(A)).normalize(); E.copy(S).addScaledVector(A, along).addScaledVector(B, off); U.subVectors(E, S).normalize(); L.subVectors(W, E).normalize(); H.crossVectors(U, L).normalize();
  turn(U, H, Q1).multiply(o.u); turn(L, H, Q2).multiply(o.l); const k = w; up.parent.getWorldQuaternion(Q).premultiply(Qr).invert(); up.quaternion.slerp(Q.multiply(Q1), k); low.quaternion.slerp(Q.copy(Q1).invert().multiply(Q2), k); hand.quaternion.slerp(Q.copy(Q2).invert().multiply(Q3), k); void f; up.updateWorldMatrix(false, true);
}

export function makePalms(ctx) {
  if (ctx.things) return ctx.things; const root = new THREE.Group(), pool = {}, held = new Map(), arms = new Map(), palm = palmMaterial(), goods = goodsMaterial(); root.name = 'things of the ending'; ctx.scene.add(root);
  const put = (what, g, mat, n) => { pool[what] = Array.from({ length: n }, () => { const m = new THREE.Mesh(g, mat), box = new THREE.Group(); m.name = what; m.matrixAutoUpdate = false; m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.userData.bend = v3(); m.visible = false; box.add(m); root.add(box); ctx.markDynamic?.(box); return m; }); };
  put('palm', palmShape(), palm, ROOM.palm); put('money', purseShape(), goods, ROOM.money); put('dish', dishShape(), goods, ROOM.dish); put('crown', crownShape(), goods, ROOM.crown); put('sword', swordShape(), goods, ROOM.sword); put('bier', bierShape(), goods, 1); const cover = coverShape(); cover.attributes.position.usage = cover.attributes.normal.usage = THREE.DynamicDrawUsage; put('cover', cover, goods, 1);
  const all = Object.values(pool).flat(), T = { ready: false, root, pool, draw, hide: () => { for (const m of all) m.visible = false; held.clear(); arms.clear(); } }; (async () => { await ctx.warm?.(root); T.ready = true; })(); if (!ctx.warm) T.ready = true;

  // one thing in one hand. h: what is remembered of it: { mesh, was, at, v, t }
  function place(a, s, what, h, dt, near) {
    const f = a.fists?.[s], m = h.mesh, W4 = m.matrix, man = a.man;
    if (f) { const g = ((f.seats ??= {})[what] ??= seat(f, R[what], SLANT[what] ?? 0)); a.b.root.updateWorldMatrix(true, false); f.hand.updateWorldMatrix(true, false);
      const n = [0, 0, 0], u = [0, 0, 0], p = man.body.plate, board = s === 'l' && man.modeL === 1 && p && what !== 'dish', full = s === 'r' && armed(a);
      // beside the bar of a shield, upright behind its boards, under the thumb
      if (board) { man.toDir(p.up, u); man.toDir(p.n, n); H.set(-n[0], -n[1], -n[2]); Z.set(u[0], u[1], u[2]).addScaledVector(H, 0.16).normalize(); X.crossVectors(H, Z).normalize(); Y.crossVectors(Z, X); C.copy(f.palm).addScaledVector(f.out, 0.003 * f.k).addScaledVector(f.along, -0.013 * f.k).addScaledVector(f.across, f.edge + 0.004).applyMatrix4(f.hand.matrixWorld).addScaledVector(H, 0.0125 + R[what] * 0.6); W4.makeBasis(X, Y, Z).setPosition(C); }
      else W4.multiplyMatrices(f.hand.matrixWorld, g); if (full) { C.copy(f.across).multiplyScalar(f.edge + 0.004).transformDirection(f.hand.matrixWorld).multiplyScalar(f.edge + 0.004); W4.elements[12] += C.x; W4.elements[13] += C.y; W4.elements[14] += C.z; }
      if (!board && !full && near) { N.copy(a.root.matrixWorld).invert(); C.setFromMatrixPosition(W4).applyMatrix4(N); Z.setFromMatrixColumn(W4, 2).transformDirection(N); f.close(C, Z, R[what]); }
    } else { const d = man.axisNow([0, 0, 0]); man.toDir(d, d); Z.set(d[0], d[1], d[2]).normalize(); X.set(Math.cos(man.yaw), 0, -Math.sin(man.yaw)); X.addScaledVector(Z, -X.dot(Z)).normalize(); W4.makeBasis(X, Y.crossVectors(Z, X), Z).setPosition(man.mid[0], man.mid[1], man.mid[2]); }
    // from one hand to the other it goes in a third of a second; then it is his
    if (h.from && h.t < 0.35) { const k = smooth(h.t / 0.35, 0, 1); h.from.decompose(A, Q1, B); W4.decompose(C, Q2, B); if (A.distanceTo(C) < 1.6) W4.compose(A.lerp(C, k), Q1.slerp(Q2, k), B.set(1, 1, 1)); } h.t += dt;
    if (what === 'money' || what === 'dish') { C.setFromMatrixPosition(W4); A.set(Math.sin(man.yaw), 0, Math.cos(man.yaw)); if (what === 'dish') W4.makeBasis(X.crossVectors(A, UP).normalize(), A, UP).setPosition(C); else { sway(h, C, C, dt, SPRING.money, 0.16); Z.set(-h.off.x / 0.13, -1, -h.off.z / 0.13).multiplyScalar(1).normalize(); Z.x = h.off.x / 0.13; Z.z = h.off.z / 0.13; Z.normalize(); X.copy(A).addScaledVector(Z, -A.dot(Z)).normalize(); W4.makeBasis(X, Y.crossVectors(Z, X), Z).setPosition(C); } }
    if (what === 'palm') { A.set(0, 0, PALM.to).applyMatrix4(W4); C.setFromMatrixPosition(W4); Z.setFromMatrixColumn(W4, 2); // its tip swings after the hand, and its weight draws it down
      sway(h, A, C, dt, SPRING.palm, 0.2); U.copy(h.off); U.y -= 0.045 * Math.sqrt(Math.max(0, 1 - Z.y * Z.y)); const b = m.userData.bend; b.set(U.dot(X.setFromMatrixColumn(W4, 0)), U.dot(Y.setFromMatrixColumn(W4, 1)), 0.0012 + Math.min(0.012, h.v.length() * 0.006)); }
    m.matrixWorldNeedsUpdate = true; m.parent.children[0].position.setFromMatrixPosition(W4); m.visible = true;
  }
  function sway(h, tip, at, dt, [w, z], most) { h.p ??= tip.clone(); h.v ??= v3(); h.off ??= v3(); if (h.p.distanceTo(tip) > 1.2) { h.p.copy(tip); h.v.set(0, 0, 0); } for (let n = Math.max(1, Math.ceil(dt / 0.01)), s = dt / n; n > 0; n--) { h.v.addScaledVector(A1.subVectors(tip, h.p), w * w * s).multiplyScalar(Math.exp(-2 * z * w * s)); h.p.addScaledVector(h.v, s); } h.off.subVectors(h.p, tip); if (h.off.length() > most) { h.off.setLength(most); h.p.copy(tip).add(h.off); h.v.multiplyScalar(0.6); } }
  const A1 = v3(), seen = new Set(), list = [];

  function draw(men, dt = 0, bout = null) {
    clock.value += dt; if (!T.ready) return; const hands = bout?.hands, find = (m) => men.find((a) => a.man === m), own = ctx.fight?.on && !ctx.fight.view?.outside ? ctx.fight.me?.man : null; list.length = 0; seen.clear();
    if (hands) { for (const i of [0, 1]) for (const x of hands[i] ?? []) if (x?.what) { const m = bout.fighters?.[i]?.man, a = m && find(m); if (a) list.push([a, x.what, x.hand]); } for (const c of hands.carriers ?? []) if (c?.man && c.what) { const a = find(c.man); if (a) list.push([a, c.what, c.hand ?? (c.what === 'palm' || !hands.carriers.some((o) => o !== c && o.man === c.man && o.what === 'palm') ? 'r' : 'l')]); } }
    for (const a of men) if (a.man.palm && a.man.shown && !list.some((l) => l[0] === a && l[1] === 'palm')) if (!hands || !bout.fighters?.some((f) => f.man === a.man)) list.push([a, 'palm', null]);
    const count = {}, c = ctx.camera.position; for (const h of held.values()) h.on = false; const fresh = [];
    for (const [a, what, hand] of list) { const { man } = a; if (!man.shown || !pool[what]) continue; const s = hand ?? (man.fighter && armed(a) ? 'l' : 'r'), key = `${man.thing ??= ++ids}${s}${what}`; let h = held.get(key); if (!h) { h = { key, what, t: 1 }; fresh.push(h); held.set(key, h); } Object.assign(h, { on: true, a, s }); }
    for (const h of fresh) { const old = [...held.values()].find((o) => !o.on && o.what === h.what && o.mesh); if (old) { h.from = old.mesh.matrix.clone(); h.t = 0; } } for (const [k, h] of held) if (!h.on) held.delete(k);
    for (const l of Object.values(pool)) for (const m of l) if (m !== pool.bier[0] && m !== pool.cover[0]) m.visible = false;
    for (const h of held.values()) { const { a, s, what } = h, m = a.man, near = Math.hypot(m.x - c.x, m.z - c.z) < NEAR; h.mesh = pool[what][(count[what] = (count[what] ?? 0) + 1) - 1]; if (!h.mesh) continue;
      const second = what !== 'palm' && held.has(`${m.thing}${s}palm`); // S  the purse hangs from the fist that holds the palm: the arm and the fingers belong to the palm
      if (a.b && m.fighter && !second) { const key = `${m.thing}${s}`, r = arms.get(key) ?? { w: 0, high: 0, t: 0 }, knows = /palm|takeThing/i.test(m.now?.name ?? '') && !/^staff/.test(m.now.name), free = s === 'r' ? !armed(a) : m.modeL !== 1; r.t += dt; const me = own === m, mine = me && what === 'palm', to = free && (!knows || (mine && !/take/i.test(m.now.name))) ? 1 : 0, high = mine ? raised(r, m, dt) : me || what !== 'palm' ? 0 : r.t < 6 || /raise/i.test(m.now?.name ?? '') ? 1 : 0, q = 1 - Math.exp(-dt * 5); r.w += (to - r.w) * q; r.high += (high - r.high) * q * 0.7; r.on = true; arms.set(key, r); if (r.w > 0.01 && near) { const f = a.fists[s], g = ((f.seats ??= {})[what] ??= seat(f, R[what], SLANT[what] ?? 0)); hold(a, s, g, smooth(r.w, 0, 1), r.high, me); a.b.twist(); } }
      place(a, s, what, h, dt, near && !second); if (a.b) a.root.updateMatrixWorld(true); }
    for (const [k, r] of arms) { if (!r.on) arms.delete(k); r.on = false; } bier(bout?.bier, find, bout, dt);
  }

  // ---- the bier, and the cloth over the man on it
  let laid = null; function bier(o, find, bout) {
    const m = pool.bier[0], k = pool.cover[0], on = !!o && Number.isFinite(o.x) && o.show !== false && !/^(away|gone)$/.test(o.state ?? ''); m.visible = on; if (!on) { k.visible = false; laid = null; return; }
    const y = (o.y ?? ctx.arena?.sand ?? 0) + Math.max(o.h ?? 0, 0.08) + 0.045; m.matrix.makeRotationFromEuler(EU.set(o.pitch ?? 0, o.yaw ?? 0, 0, 'YXZ')).setPosition(o.x, y, o.z); m.matrixWorldNeedsUpdate = true; m.parent.children[0].position.setFromMatrixPosition(m.matrix);
    const dead = bout?.killed ?? bout?.fighters?.[bout.loser], who = !o.on ? null : typeof dead === 'number' ? bout.fighters?.[dead]?.man : dead?.man ?? dead, a = who && find(who), share = clamp(+(o.cover ?? 0), 0, 1); k.visible = !!a?.b && share > 0.02; if (!k.visible) { laid = null; return; }
    if (laid?.a !== a) laid = { a, share: -1, ...drape(a, m.matrix) }; if (Math.abs(laid.share - share) > 0.003) { laid.share = share; spread(laid, share); } k.matrix.copy(m.matrix); k.matrixWorldNeedsUpdate = true;
  }
  const EU = new THREE.Euler(), { nx, nz, wide, long } = COVER, cols = nx + 1, rows = nz + 1, BONES = [['head', 'neck_01', 0.105, 0.09], ['neck_01', 'spine_03', 0.09, 0.13], ['spine_03', 'spine_01', 0.135, 0.12], ['spine_01', 'pelvis', 0.12, 0.125], ...['l', 'r'].flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`, 0.06, 0.05], [`lowerarm_${s}`, `hand_${s}`, 0.05, 0.05], [`thigh_${s}`, `calf_${s}`, 0.095, 0.065], [`calf_${s}`, `foot_${s}`, 0.062, 0.05], [`foot_${s}`, `ball_${s}`, 0.055, 0.045]])];
  // heights of a cloth over his bones, in the frame of the bier: a tent over the highest points, sinking between them, hanging down past the poles
  function drape(a, at) {
    const h = new Float32Array(cols * rows), I = m4().copy(at).invert(), P = (n) => v3().setFromMatrixPosition(a.b.B[n].matrixWorld).applyMatrix4(I), edge = BIER.wide + BIER.r + 0.012; a.root.updateMatrixWorld(true); const caps = BONES.filter(([p, q]) => a.b.B[p] && a.b.B[q]).map(([p, q, r0, r1]) => [P(p), P(q), r0 + 0.034, r1 + 0.034]); if (a.nodes?.helmet?.visible) caps[0][2] = caps[0][3] = 0.17;
    const top = caps[0][0].z, foot = (P('ball_l').z + P('ball_r').z) / 2, dir = top > foot ? 1 : -1, off = (top + foot) / 2 + dir * 0.09, body = new Float32Array(h.length).fill(-9); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = (i / nx - 0.5) * wide, z = off + dir * (j / nz - 0.5) * long; let y = Math.abs(x) < edge ? 0.03 - BIER.sag * (1 - (x / edge) ** 2) : -9; for (const [p, q, r0, r1] of caps) for (let t = 0; t <= 1; t += 0.1) { const r = r0 + (r1 - r0) * t, dx = x - p.x - (q.x - p.x) * t, dz = z - p.z - (q.z - p.z) * t, d = r * r - dx * dx - dz * dz; if (d > 0) y = Math.max(y, p.y + (q.y - p.y) * t + Math.sqrt(d) * 0.95); } body[j * cols + i] = y; }
    { const raw = body.slice(); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { let y = raw[j * cols + i]; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = raw[clamp(j + v, 0, nz) * cols + clamp(i + u, 0, nx)]; if (q > y) y = Math.max(y, q - 0.006); } body[j * cols + i] = y; } } // one point wider, or knees and hip come through between the points
    h.set(body.map((v) => Math.max(v, -0.32))); for (let n = 0; n < 90; n++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const o = j * cols + i, l = h[j * cols + Math.max(0, i - 1)], r = h[j * cols + Math.min(nx, i + 1)], u = h[Math.max(0, j - 1) * cols + i], d = h[Math.min(nz, j + 1) * cols + i], x = Math.abs((i / nx - 0.5) * wide), sink = x > edge ? 0.012 : 0.0016; h[o] = Math.max(body[o] + 0.004, Math.max(-0.3, (l + r + u + d) / 4 - sink)); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = (i / nx - 0.5) * wide, z = (j / nz - 0.5) * long; h[j * cols + i] += 0.004 * Math.sin(z * 19 + x * 8) + 0.003 * Math.sin(x * 37 - z * 6); } return { h, off, dir };
  }
  // share: how far it is drawn from the feet to the head; what is not yet spread lies in a fold
  function spread({ h, off, dir }, share) { const p = cover.attributes.position, last = share * nz, side = (x) => Math.min(Math.abs(x), BIER.wide + 0.06 + 0.12 * Math.max(0, Math.abs(x) - BIER.wide - 0.06)) * Math.sign(x); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const J = Math.min(j, last), j0 = Math.floor(J), k = J - j0, y = h[j0 * cols + i] * (1 - k) + h[Math.min(nz, j0 + 1) * cols + i] * k, past = Math.max(0, j - last), x = (i / nx - 0.5) * wide; p.setXYZ(j * cols + i, side(x) + (x - side(x)) * smooth(y, -0.24, -0.06) + 0.012 * Math.sin(j * 0.45) * smooth(Math.abs(x), BIER.wide, BIER.wide + 0.2), y + Math.min(0.05, past * 0.0025) * (0.6 + 0.4 * Math.sin(past * 1.9 + i * 0.3)), off + dir * (J / nz - 0.5) * long + 0.022 * Math.sin(past * 0.8)); } p.needsUpdate = true; cover.computeVertexNormals(); cover.attributes.normal.needsUpdate = true; }
  return (ctx.things = T);
}
let ids = 0;

// The part of the ending: on the test stage it draws them itself, in the page arena.js does so for everybody
export function makeThings(ctx) {
  const T = makePalms(ctx); return { update(dt, E) { if (!T.arena) T.draw(ctx.arena.actors, dt, E.bout); }, stop() { if (!T.arena) T.hide(); } };
}
