// Masts, ropes and the awning cloth (velarium).
// Attested: 240 masts on brackets, passing through the cornice. Reconstructed: about 10.5 m of mast above it (D'Anna and
// Molari, Bologna 2020). Assumed: everything else. Here a rope runs from every mast head to an oval ring rope over the
// arena, and strips of undyed linen hang between the ropes over the seats. No ropes run to the stones around the
// building: those had no foundations and are now read as fence posts (same authors).
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, color, float, max, mix, mx_noise_float, normalLocal, normalMap, normalView, positionLocal, positionView, positionWorld, sin, smoothstep, step, time, uv, vec2, vec3 } from 'three/tsl';
import { FACADE as F, L4, TOP, PART, PARTS } from './spec.js';
import { point, radius, EDGE, CENTRE } from './plan.js';
import { D } from './seating.js';
import { TAU, bays, start } from './common.js';
import { Builder } from './geom.js';
import { geometry, collision } from './mesh.js';
import { finish } from './statue.js';
import { ropeY, AWNING } from './roof.js';
import { ringAt } from './oval.js';
import { sunDirection } from './sun.js';

const A = AWNING, d0 = -A.mastOut, dRing = D(A.ring.in), FOOT = L4 + 9.7, HEAD = TOP + F.mastAbove, IN = d0 + 0.24;
const P = (p, d, dy = 0) => point(p, d, ropeY(d) + dy);
const MASTS = (() => { const m = []; for (const k of bays) for (const t of [-1, 0, 1]) m.push(CENTRE[k] + (t * (EDGE[k + 1] - EDGE[k])) / 3); return m.sort((p, q) => p - q); })();
const next = (i) => (i + 1 < MASTS.length ? MASTS[i + 1] : MASTS[0] + TAU);
// A point of the strip between ropes i and i + 1. x goes across from 0 to 1, d inwards from the wall.
function cloth(i, x, d) {
  const p = MASTS[i], q = next(i), wide = (q - p) * radius((p + q) / 2, d), full = 1 + 0.16 * Math.sin(i * 12.9898) + 0.1 * Math.sin(d * 0.35 + i * 2.1);
  return P(p + (q - p) * x, d, -A.cloth.below - 4 * x * (1 - x) * wide * A.cloth.dip * full);
}

// Coarse shapes, used for the baked light and for walking. The fine ones below take their place on screen.
export function velarium(a, b) {
  const u = 4, v = 14, { from, to } = A.cloth;
  MASTS.forEach((p, i) => {
    b.tube('timber', PART.mast, [point(p, d0, FOOT), point(p, d0, HEAD - 0.1)], [A.foot * 0.8, A.head * 0.8], 5); // hidden inside the fine mast
    for (let f = 0; f < u; f++) for (let g = 0; g < v; g++) { const x0 = f / u, x1 = (f + 1) / u, e0 = from + ((to - from) * g) / v, e1 = from + ((to - from) * (g + 1)) / v; a.quad('cloth', PART.awning, cloth(i, x0, e0), cloth(i, x1, e0), cloth(i, x1, e1), cloth(i, x0, e1), [0, 1, 0], [[x0 * 2, e0], [x1 * 2, e0], [x1 * 2, e1], [x0 * 2, e1]]); }
  });
}

// ---- fine shapes
function mastParts() { // stands at the origin, the building lies towards -x
  const b = new Builder(), h = HEAD - FOOT, r = (y) => A.foot + (A.head - A.foot) * Math.max(0, (y - 4) / (h - 4)) ** 1.15, at = [0, 0, 0], M = PART.mast, T = PART.mastTop, wall = TOP - FOOT;
  b.box('timber', M, [0, 0.62, 0], [A.foot, 0, 0], [0, 0.62, 0], [0, 0, A.foot]);
  const n = 7; b.lathe('timber', M, at, [...Array(n + 1).keys()].map((i) => { const y = 1.1 + ((h - 1.1) * i) / n; return [r(y), y]; }).concat([[r(h) * 0.6, h + 0.05], [0, h + 0.06]]), 10);
  for (const y of [1.3, wall + 0.55, wall + 4.2, h - 2.4, h - 0.12]) b.lathe('iron', T, at, [[r(y), y - 0.045], [r(y) + 0.014, y - 0.04], [r(y) + 0.014, y + 0.04], [r(y), y + 0.045]], 10);
  // pulley block on the inner side, hung from the top band
  const x = -(r(h) + 0.13), y = h - 0.42;
  for (const s of [-1, 1]) b.box('timber', T, [x, y, s * 0.052], [0.085, 0, 0], [0, 0.15, 0], [0, 0, 0.016]);
  const wheel = [[0.03, -0.03], [0.092, -0.03], [0.074, 0], [0.092, 0.03], [0.03, 0.03]];
  for (let i = 0; i < 12; i++) for (let j = 0; j + 1 < wheel.length; j++) { const W = (k, [q, z]) => [x + q * Math.cos((k / 12) * TAU), y + q * Math.sin((k / 12) * TAU), z], p = wheel[j], q = wheel[j + 1], o = [Math.cos(((i + 0.5) / 12) * TAU), Math.sin(((i + 0.5) / 12) * TAU), j === 0 ? -9 : j === 3 ? 9 : 0]; b.quad('bronze', T, W(i, p), W(i + 1, p), W(i + 1, q), W(i, q), o, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]); }
  b.tube('iron', T, [[x, y + 0.13, 0], [x, y + 0.22, 0], [-r(h), h - 0.12, 0]], 0.013, 4);
  // the rope comes over the pulley and down to a cleat behind the cornice; a second one lifts the cloth
  const line = (a0, z0, a1, z1, y1, bow) => [0, 0.25, 0.5, 0.75, 1].map((t) => [a0 + (a1 - a0) * t - bow * 4 * t * (1 - t), y + (y1 - y) * t, z0 + (z1 - z0) * t]);
  b.tube('rope', PART.rigging, line(x + 0.085, 0, -0.98, 0.05, wall + 0.42, 0.05), A.rope, 4); b.tube('rope', PART.rigging, line(-r(h - 1) - 0.02, 0.03, -0.98, 0.3, wall + 0.42, 0.12), A.tie, 4);
  b.box('timber', T, [-1.02, wall + 0.2, 0.17], [0.07, 0, 0], [0, 0.2, 0], [0, 0, 0.05]); b.tube('timber', T, [[-0.98, wall + 0.36, -0.12], [-0.98, wall + 0.36, 0.46]], 0.035, 6);
  b.lathe('rope', PART.rigging, [-0.98, wall, 0.17], [[0.05, 0.02], [0.2, 0.03], [0.21, 0.09], [0.08, 0.12]], 10); // the coiled end
  for (const g of [b.groups.timber]) for (let i = 0; i < g.uv.length; i += 2) [g.uv[i], g.uv[i + 1]] = [g.uv[i + 1], g.uv[i]]; // grain runs up the mast
  return b;
}
function ropes() {
  const b = new Builder(), R = PART.rigging, n = 26, { from, to } = A.cloth;
  MASTS.forEach((p, i) => {
    b.tube('rope', R, [...Array(n + 1).keys()].map((j) => P(p, IN + ((dRing - IN) * j) / n)), A.rope, 5);
    b.tube('rope', R, [P(p, dRing - 0.16, 0), P(p, dRing + 0.05, 0.05), P(p, dRing + 0.07, -0.05)], A.rope * 2.1, 5); // lashing at the ring
    for (const d of [from + (to - from) * 0.33, from + (to - from) * 0.68, to]) { const q = next(i); b.tube('rope', R, [0, 1 / 3, 2 / 3, 1].map((x) => (d === to ? cloth(i, x, d) : P(p + (q - p) * x, d, -0.02 - 0.12 * 4 * x * (1 - x)))), A.tie, 4); } // cross lines, and the hem rope
    b.tube('timber', PART.mastTop, [point(p, d0 + 0.16, TOP + 5.1), point(next(i), d0 + 0.16, TOP + 5.1)], 0.06, 6); // rail that ties the masts together
  });
  const g = b.groups.timber; for (let i = 0; i < g.uv.length; i += 2) [g.uv[i], g.uv[i + 1]] = [g.uv[i + 1], g.uv[i]];
  const m = 480; for (let s = 0; s < 3; s++) b.tube('rope', R, [...Array(m + 1).keys()].map((i) => { const a = (i / 3) * TAU / 2 + (s / 3) * TAU; return P(start + (i / m) * TAU, dRing + Math.cos(a) * A.ringRope, Math.sin(a) * A.ringRope); }), A.ringRope, 5);
  return b;
}
function sheet() { // 240 strips
  const U = 6, N = 40, { from, to } = A.cloth, n = MASTS.length * (U + 1) * (N + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tex = new Float32Array(n * 2), strip = new Float32Array(n * 4), idx = []; let o = 0;
  MASTS.forEach((p, i) => {
    const seed = (Math.sin(i * 78.233) * 43758.5453) % 1, flip = i % 4 > 1;
    for (let g = 0; g <= N; g++) for (let f = 0; f <= U; f++, o++) {
      const x = f / U, d = from + ((to - from) * g) / N, c = cloth(i, x, d), a = cloth(i, x - 0.02, d), b = cloth(i, x + 0.02, d), e = cloth(i, x, d - 0.1), h = cloth(i, x, d + 0.1), s = b.map((v, t) => v - a[t]), t = h.map((v, q) => v - e[q]), m = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], l = Math.hypot(...m) * (m[1] < 0 ? -1 : 1), run = (d - from) * 1.1;
      pos.set(c, o * 3); nor.set(m.map((v) => v / l), o * 3); tex.set([(i % 2) / 2 + (flip ? 1 - x : x) / 2, run / 6 + (i * 7 % 4) / 4], o * 2); strip.set([x, (next(i) - p) * radius(p, d), run, seed], o * 4);
      if (f < U && g < N) { const q = o, r = o + U + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
    }
    // faces look up
    const [q, r, s] = idx.slice(-3).map((v) => pos.subarray(v * 3, v * 3 + 3)), up = (r[2] - q[2]) * (s[0] - q[0]) - (r[0] - q[0]) * (s[2] - q[2]); if (up < 0) for (let k = idx.length - U * N * 6; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', tex, 2], ['strip', strip, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); return g;
}

// ---- materials
class Linen extends THREE.PhysicalLightingModel { // sunlight on the far side comes through, with the shadows that fall there
  constructor(let_) { super(); this.let_ = let_; }
  direct(input, builder) { super.direct(input, builder); input.reflectedLight.directDiffuse.addAssign(input.lightColor.mul(input.lightDirection.dot(normalView).negate().saturate()).mul(this.let_).div(Math.PI)); }
}
export function linen(ctx) {
  // Everything is worked out from the place on the strip: x across (0 to 1), its width, the metres along it and a random number.
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95 }), s = attribute('strip', 'vec4'), X = s.x.mul(s.y), R = s.z, seed = s.w; m.name = 'awning';
  const px = X.fwidth().max(R.fwidth()).max(1e-4).toVar(), seen = (size) => smoothstep(size * 0.7, size * 0.2, px), line = (d, w) => smoothstep(px.mul(0.5).add(w), px.mul(-0.5).add(w), d.abs()).mul(px.add(w).reciprocal().mul(w).clamp(0, 1)), n = (x, y, z = 0) => mx_noise_float(vec3(x, y, seed.mul(17).add(z)));
  const side = s.x.min(s.x.oneMinus()).mul(s.y).toVar(), phase = R.mul(TAU / A.loops).toVar();
  // sewing: a flat seam down the middle, hems at the sides, a joint across every 9 m
  const seam = line(X.sub(s.y.mul(0.5)), 0.018), hem = line(side.sub(0.035), 0.03), joint = line(R.div(9).add(seed.mul(3)).fract().sub(0.5).mul(9), 0.022), sewn = max(seam, hem, joint).toVar();
  // tension: long shallow folds along the pull, short ones that fan out from every tie, a little unevenness of the hand-woven cloth
  const long_ = n(X.mul(4.6), R.mul(0.16)).toVar(), short_ = n(X.mul(11), R.mul(0.5), 3), pull = side.mul(-3.2).exp().toVar(), fan = phase.add(n(X.mul(3), R.mul(1.3), 6).mul(1.6)).sin().toVar(), rough = n(X.mul(24), R.mul(9), 9);
  const slope = vec2(long_.mul(0.2).mul(seen(0.22)).add(short_.mul(0.1).mul(seen(0.09))).add(sewn.mul(0.12)), fan.mul(pull).mul(0.16).mul(seen(0.7)).add(rough.mul(0.045).mul(seen(0.05))));
  m.normalNode = normalMap(vec3(slope, 1).normalize().mul(0.5).add(0.5));
  // the rope hangs just above each side and throws its shadow on the cloth
  const phi = ringAt().phi, T = vec2(phi.sin().negate(), phi.cos()), sun = ctx.sun ? sunDirection() : [0, 1, 0], k = vec2(sun[0], sun[2]).dot(T).div(-sun[1]).toVar(), off = k.abs().mul(A.cloth.below).div(k.abs().mul(A.cloth.dip * 4).oneMinus().max(0.3)), rope = max(line(X.sub(off), A.rope).mul(step(0, k)), line(s.y.sub(X).sub(off), A.rope).mul(step(k, 0))).mul(0.75);
  // the turned hem is double cloth, and the lacing pulls it to the rope: seen from afar a soft darker line, near by loops of cord
  const edge = line(side, 0.045).toVar(), lace = line(R.div(0.3).fract().sub(0.5).mul(0.3).add(side.mul(0.5)), 0.008).mul(smoothstep(0.09, 0.06, side)).toVar();
  const threads = n(X.mul(55), R.mul(2.2), 12).mul(seen(0.02)).add(n(X.mul(2.2), R.mul(55), 14).mul(seen(0.02))).mul(0.06), stain = n(X.mul(0.8), R.mul(0.28), 21), tone = seed.sub(0.5).mul(0.13).add(stain.mul(0.08)).add(threads).add(long_.mul(0.04)).add(1).mul(rope.oneMinus()).mul(edge.mul(0.42).oneMinus()).mul(lace.mul(0.3).oneMinus());
  const c = color(A.linen).mul(tone).mul(mix(vec3(1), vec3(1.03, 0.985, 0.92), seed.mul(2.3).fract())), let_ = color(A.through).mul(A.letThrough).mul(tone).mul(stain.mul(0.1).add(1)).mul(max(sewn, edge).mul(0.5).oneMinus()).mul(lace.mul(0.5).oneMinus());
  // open slits beside the ropes, between one tie and the next. They let no sharp light through, see shadows.js
  const slit = phase.cos().oneMinus().mul(0.012).add(0.006); m.maskNode = side.greaterThan(slit.mul(smoothstep(26, 9, positionWorld.sub(cameraPosition).length()))); // too thin to draw far away
  // a light wind, strongest in the middle of each strip and near the arena
  const belly = s.x.mul(s.x.oneMinus()).mul(4), wave = sin(time.mul(0.9).add(R.mul(-0.42)).add(seed.mul(20))).mul(0.6).add(sin(time.mul(1.7).add(R.mul(-1.1)).add(seed.mul(31))).mul(0.4)); m.positionNode = positionLocal.add(normalLocal.mul(wave.mul(belly).mul(R.mul(0.012).add(0.45)).mul(A.wind)));
  m.setupLightingModel = () => new Linen(let_);
  return finish(ctx, m, c, PARTS[PART.awning][1], float(1), () => let_.mul(vec3(0.62, 0.78, 1).mul(3 / Math.PI)));
}
function ropeStuff(ctx) { // three strands, seen from near by
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 }), q = uv(), strand = sin(q.x.mul(5).add(q.y.mul(TAU / 0.14)).mul(1.5)).abs(), near = smoothstep(14, 4, positionView.z.negate()); m.name = 'awning rope';
  return finish(ctx, m, color('#a8906a').mul(mix(float(0.8), strand.pow(0.6).mul(0.7).add(0.35), near)), PARTS[PART.rigging][1]);
}
function iron(ctx) { const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.4 }); m.name = 'awning iron'; return finish(ctx, m, color('#4b4540'), PARTS[PART.mastTop][1]); }

export async function addAwning(ctx) {
  const { scene, awning, mats, world } = ctx, root = new THREE.Group(), use = { ...mats, rope: ropeStuff(ctx), iron: iron(ctx) }; root.name = 'rigging'; scene.add(root);
  const o = new THREE.Object3D(), inner = MASTS.map((p) => { o.position.set(...point(p, d0, FOOT)); o.rotation.y = -p; o.updateMatrix(); return o.matrix.clone(); });
  for (const [k, g] of Object.entries(mastParts().groups)) { const m = new THREE.InstancedMesh(geometry(g), use[k], inner.length); inner.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; m.name = `mast ${k}`; root.add(m); }
  for (const [k, g] of Object.entries(ropes().groups)) { const m = new THREE.Mesh(geometry(g), use[k]); m.name = `awning ${k}`; root.add(m); }
  root.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = !/rope/.test(m.name); // too thin and too far up for a shadow on the seats; on the cloth it is drawn by the cloth
    m.matrixAutoUpdate = false; } });
  for (const m of [...awning.children]) { awning.remove(m); m.geometry.dispose(); }
  const m = new THREE.Mesh(sheet(), linen(ctx)); m.castShadow = false; m.receiveShadow = true; // its shadow is worked out in shadows.js
  m.frustumCulled = false; m.name = 'awning'; awning.add(m);
  // labels under the crosshair
  const net = collision(world.awning).bvh, a = new THREE.Vector3(), b = new THREE.Vector3(), near = new THREE.Vector3();
  ctx.picks.push((ray, far) => {
    let best = null; const hit = awning.visible && net.raycastFirst(ray, THREE.DoubleSide, 0, far); if (hit) best = { distance: (far = hit.distance), part: PART.awning };
    for (const p of MASTS) for (let i = 0; i < 6; i++) { a.set(...P(p, IN + ((dRing - IN) * i) / 6)); b.set(...P(p, IN + ((dRing - IN) * (i + 1)) / 6)); const q = ray.distanceSqToSegment(a, b, near), t = near.distanceTo(ray.origin); if (t < far && q < (0.05 + t * 0.004) ** 2) best = { distance: (far = t), part: PART.rigging }; }
    return best;
  });
}
