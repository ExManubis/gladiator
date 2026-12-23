// The last touches inside, each one mesh: numbers painted by hand, soot above the lamps, thin beams of daylight below the arena.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, clamp, float, min, mix, mrt, mx_noise_float, positionLocal, positionView, positionWorld, smoothstep, step, time, uv, vec2, vec3, vec4 } from 'three/tsl';
import { HYPO, ARENA_Y, L1 } from './spec.js';
import { LAMPS, LAMP_SPOTS, UNDER } from './building.js';
import { LIFT_BAYS, LIFT_D } from './common.js';
import { CENTRE, point, locate } from './plan.js';
import { along, outward } from './geom.js';
import { HANGING } from './interior-rooms.js';
import { sunDirection } from './sun.js';
import { ROOF, ropeY } from './roof.js';
import { SUNLIGHT } from './lightgrid.js';

const SPOT = 26, WASH = 3.4; // S  how many times brighter the floor is where the sun lands, and round it
const at = positionWorld; // soot and beams give their colour as emissive light, so that post.js counts them as soft light
class Quads {
  constructor(names) { this.data = Object.fromEntries(Object.keys(names).map((n) => [n, []])); this.size = names; this.n = 0; this.index = []; }
  add(corners) { for (const c of corners) for (const k in this.data) this.data[k].push(...[c[k]].flat()); const i = this.n; this.index.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4; }
  geometry() { const g = new THREE.BufferGeometry(); for (const k in this.data) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this.data[k]), this.size[k])); g.setIndex(this.index); return g; }
}

export function finish(ctx, m, show) { numbers(ctx, m.painted ?? [], show); soot(ctx, show); halos(show); beams(ctx, show); above(ctx); }

// Down in the underground nothing of the building above can be seen, except from below the open stair. It moves to a layer that only the still
// shadow maps look at: hundreds of draws less, and no stray bright dots from edges far behind the walls.
function above({ scene, player, updates }) {
  const box = new THREE.Box3(), LIFTED = 5; let list = null, gone = false; // 5: SPARE in shadows.js
  updates.push(() => {
    const c = player.pos, hide = c.y < -5.8 && (Math.abs(c.z) > 2.6 ? Math.abs(c.x - 13) > 7 || Math.abs(c.z) > 5 : c.x < 7.5 || c.x > 18.5); if (hide === gone) return; gone = hide;
    if (hide && !list) { list = []; scene.traverse((o) => { if (!o.isMesh || o.layers.mask !== 1) return; if (o.isInstancedMesh) { if (!o.boundingBox) { if (!o.geometry.boundingBox && !o.geometry.attributes.position.array.length) return; o.computeBoundingBox(); } box.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) return; box.copy(o.geometry.boundingBox); } if (box.isEmpty() || !Number.isFinite(box.min.y)) return; o.updateMatrixWorld(); if (box.applyMatrix4(o.matrixWorld).min.y > -0.95 && box.max.y < 200) list.push(o); }); }
    for (const o of list) o.layers.set(gone ? LIFTED : 0);
  });
}

// Red numbers: broad strokes of a brush on rough stone. The edges waver by a few millimetres, the paint is thin and rubbed.
export function numbers({ mats }, list, show) {
  if (!list.length) return; const q = new Quads({ position: 3, normal: 3, uv: 2, reach: 2, grade: 1 }), E = 0.014;
  for (const { P, o, a, b, w } of list) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], X = l / 2 + E, Y = w / 2 + E;
    q.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ position: P(c[0] + t[0] * i * X - t[1] * j * Y, c[1] + t[1] * i * X + t[0] * j * Y), normal: o, uv: [i * X, j * Y], reach: [l / 2, w / 2], grade: 0 }))); }
  const p = mats.make('paintedNumber', { tint: '#8a2a1b', rough: 0.88, vary: 0.1, off: 1.75 }), half = attribute('reach', 'vec2'), u = uv(), n = (k, s = 0) => mx_noise_float(at.mul(k).add(s));
  const waver = n(17).mul(0.0045).add(n(75, 3).mul(0.0022)), end = half.sub(u.abs()), edge = min(end.x.add(n(30, 9).mul(0.004)), end.y).add(waver), soft = u.x.fwidth().max(u.y.fwidth()).mul(0.7).add(0.0012);
  const bristle = mx_noise_float(vec3(u.x.mul(7), u.y.mul(170), at.y.mul(3))), worn = smoothstep(0.1, 0.62, n(13, 5).mul(0.55).add(n(48).mul(0.4)).add(n(130).mul(0.25)).add(bristle.mul(0.18)));
  p.transparent = true; p.depthWrite = false; p.polygonOffset = true; p.polygonOffsetFactor = -2; p.polygonOffsetUnits = -2; p.side = THREE.DoubleSide;
  p.opacityNode = smoothstep(soft.negate(), soft, edge).mul(worn.mul(-0.62).add(0.88)).mul(bristle.mul(0.1).add(1)).clamp(0, 1); show(new THREE.Mesh(q.geometry(), p), 'painted numbers', 'numeral').renderOrder = 2;
}

// Lampblack on the wall above every flame.
export function soot(ctx, show, spots = LAMP_SPOTS) {
  const q = new Quads({ position: 3, normal: 3, uv: 2 }), W = 0.34, H = 1.15; // S
  for (const [x, y, z, nx, nz] of spots) { const e = Math.abs(y - L1 - 2) < 0.01 ? 0.05 : 0.016; q.add([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => ({ position: [x + nx * e - nz * i * W, y + 0.03 + j * H, z + nz * e + nx * i * W], normal: [nx, 0, nz], uv: [i, j] }))); } // e: in the senators' corridor the lamps hang on flat pilasters
  const p = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), u = uv(), n = mx_noise_float(at.mul(vec3(5, 2.2, 5))), wide = u.y.mul(0.55).add(0.2), x = u.x.add(n.mul(0.13).mul(u.y.add(0.3))).div(wide);
  p.colorNode = vec3(0); p.emissiveNode = vec3(0.004, 0.003, 0.0022); p.opacityNode = x.mul(x).mul(-2.2).exp().mul(smoothstep(0, 0.12, u.y)).mul(smoothstep(1, 0.18, u.y)).mul(n.mul(0.4).add(0.75)).mul(0.9).clamp(0, 1); show(new THREE.Mesh(q.geometry(), p), 'soot', 'flame').renderOrder = 1;
}

// The air round a flame is bright: one soft disc for each lamp, turned to the visitor.
export function halos(show) {
  const q = new Quads({ position: 3, uv: 2 }); for (const p of [...LAMPS.map(([x, y, z]) => [x, y - 0.205, z]) /* the light of these is worked out a hand above the wick; the flame itself burns here */, ...HANGING.map(([x, y, z]) => [x, y + 0.04, z])]) q.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map((uv) => ({ position: p, uv }))); if (!q.n) return;
  const p = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), u = uv(), to = cameraPosition.sub(positionLocal), l = to.length(), n = to.div(l), r = vec3(n.z, 0, n.x.negate()).normalize();
  p.positionNode = positionLocal.add(n.mul(0.07)).add(r.mul(u.x).add(n.cross(r).mul(u.y)).mul(0.42).mul(smoothstep(5, 22, l).mul(step(1, positionLocal.y).mul(1.2).add(0.9)).add(1)).mul(smoothstep(60, 42, l))); p.colorNode = vec3(0); const d = u.length();
  p.emissiveNode = vec3(1, 0.5, 0.2).mul(d.mul(-10).exp().mul(0.55).add(d.mul(-3.2).exp().mul(0.075)).sub(0.0067).max(0)).mul(smoothstep(1, 0.7, d)); show(new THREE.Mesh(q.geometry(), p), 'halos', 'flame').renderOrder = 4;
}

// Sunlight through the cracks round the trapdoors: a faint sheet of lit dust, and a soft bright line where it lands. S
export function beams(ctx, show) {
  const { bvh } = ctx, d = new THREE.Vector3(...sunDirection()), down = d.clone().negate(), ray = new THREE.Ray(), top = ARENA_Y - 0.37, sheet = new Quads({ position: 3, other: 3, uv: 2, cloth: 1, wide: 1 }), line = new Quads({ position: 3, uv: 2, cloth: 1, kind: 1 }), V = (p) => new THREE.Vector3(...p);
  const cloth = (p) => { let y = ROOF.ringY, a; for (let k = 0; k < 2; k++) { const t = (y - p.y) / d.y; a = locate(p.x + d.x * t, p.z + d.z * t).d; y = ropeY(Math.max(0, Math.min(ROOF.to, a))); } return a > ROOF.from && a < ROOF.to ? 1 : 0; };
  const splash = (q, r, cloth) => { // the light that a lit patch gives back: a wide pool round it, and a glow on the walls close by
    const o = q.clone().add(new THREE.Vector3(0, 0.3, 0)), put = (c, e, g, k) => line.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ position: c.clone().addScaledVector(e, x * k).addScaledVector(g, z * k).toArray(), uv: [x, z], cloth, kind: 1 }))); put(q, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), 0.9 + r * 1.6);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ray.origin.copy(o); ray.direction.set(x, 0, z); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0.05, 1.5); if (!h) continue; const f = h.face.normal.clone(); if (f.dot(ray.direction) > 0) f.negate(); if (Math.abs(f.y) > 0.3) continue; const e = new THREE.Vector3(0, 1, 0).cross(f).normalize(), k = 1.25 - h.distance * 0.45; put(h.point.clone().addScaledVector(f, 0.02).add(new THREE.Vector3(0, k * 0.35, 0)), e, new THREE.Vector3(0, 1, 0), k); }
  };
  // Each lit stretch of a crack sends down one soft shaft that always turns its broad side to the visitor.
  const crack = (a, b, n) => { let l = []; const close = () => { if (l.length > 1) { const A = l[0], Z = l.at(-1), c = l.reduce((s, q) => s + q.s, 0) / l.length, wide = Math.min(0.62, 0.2 + A.p.distanceTo(Z.p) * 0.3), parts = Math.max(1, Math.round(A.p.distanceTo(Z.p) / 1.3)); for (let i = 0; i < parts; i++) { const M = l[Math.min(l.length - 1, Math.round(((i + 0.5) / parts) * (l.length - 1)))], P = M.p.toArray(), Q = M.q.toArray();
      sheet.add([[P, Q, -1, 0], [P, Q, 1, 0], [Q, P, 1, 1], [Q, P, -1, 1]].map(([at_, to, u, v]) => ({ position: at_, other: to, uv: [u, v], cloth: c, wide }))); const r = wide * 1.9, t = Math.abs(M.f.y) > 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), e = new THREE.Vector3().crossVectors(M.f, t).normalize(), g = new THREE.Vector3().crossVectors(e, M.f);
      const ground = M.f.y > 0.8 && M.q.y < HYPO.floor + 0.1; if (ground) line.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ({ position: M.q.clone().addScaledVector(e, x * r).addScaledVector(g, z * r).toArray(), uv: [x, z], cloth: c, kind: 0 }))); if (ground) splash(M.q, r, c); } } l = []; };
    for (let i = 0; i <= n; i++) { const p = V(a).lerp(V(b), i / n), up = p.clone(); up.y = ARENA_Y + 0.05; let now = null; ray.origin.copy(up); ray.direction.copy(d);
      if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0.01, 300)) { ray.origin.copy(p); ray.direction.copy(down); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0.02, 30); if (h) { const f = h.face.normal.clone(); if (f.dot(down) > 0) f.negate(); now = { p, q: h.point.clone().addScaledVector(f, 0.008), f, s: cloth(up) }; } }
      const was = l.at(-1); if (was && !(now && was.q.distanceTo(now.q) < 0.6 && was.f.dot(now.f) > 0.9)) close(); if (now) l.push(now); } close(); };
  const xs = UNDER.platforms ?? [], half = HYPO.central / 2 - 0.25; for (let i = 0; i + 1 < xs.length; i++) if (xs[i + 1] - xs[i] < 3) { const x = (xs[i] + xs[i + 1]) / 2; crack([x, top, -half], [x, top, half], 24); }
  const s = HYPO.liftSize / 2; for (const k of LIFT_BAYS) { const p = point(CENTRE[k], LIFT_D, top), t = along(CENTRE[k]), o = outward(CENTRE[k]), C = (a, b) => [p[0] + t[0] * a * s + o[0] * b * s, top, p[2] + t[2] * a * s + o[2] * b * s]; for (const e of [-1.12, 1.12]) { crack(C(-1, e), C(1, e), 8); crack(C(e, -1), C(e, 1), 8); } }
  const sun = new THREE.Color(...SUNLIGHT.colour), free = attribute('cloth', 'float').mul(ctx.awningOn).oneMinus(), ends = (u) => smoothstep(0, 0.06, u).mul(smoothstep(1, 0.94, u)), glow = (name, q, c, set) => { if (!q.n) return; const p = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); p.colorNode = vec3(0); p.emissiveNode = vec3(sun.r, sun.g * 0.98, sun.b * 0.96).mul(c).mul(free); set?.(p); show(new THREE.Mesh(q.geometry(), p), name, 'flame').renderOrder = 3; }, u = uv(), dust = mx_noise_float(at.mul(vec3(1.1, 0.5, 1.1))).mul(0.45).add(0.75), uneven = clamp(mx_noise_float(vec3(at.x.add(at.z).mul(2.7), 1, 2)).mul(0.9).add(0.62), 0, 1.2);
  const fall = smoothstep(1.0, 0.55, u.y).mul(0.75).add(0.25).mul(smoothstep(1, 0.93, u.y)).mul(smoothstep(0, 0.05, u.y)), core = u.x.mul(u.x).mul(-5).exp().sub(0.0067).max(0), drift = mx_noise_float(at.mul(vec3(2.3, 0.8, 2.3)).add(vec3(0, time.mul(-0.05), time.mul(0.04)))).mul(0.55).add(0.8);
  glow('daylight beams', sheet, core.mul(fall).mul(drift).mul(smoothstep(0.6, 2.4, positionView.length())).mul(smoothstep(42, 8, positionView.length()).mul(0.75).add(0.25)).mul(0.032), (p) => { const o = attribute('other', 'vec3'), to = o.sub(positionLocal).mul(mix(float(1), float(-1), u.y)).normalize(), side = to.cross(cameraPosition.sub(positionLocal)).normalize(); p.positionNode = positionLocal.add(side.mul(u.x).mul(attribute('wide', 'float')).mul(u.y.mul(0.5).add(0.7))); });
  // What the sun lands on is lit many times over, and sends some of it to the ground and walls beside it. These patches multiply what is
  // already there, so bricks and dirt keep their drawing.
  if (line.n) { const p = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); Object.assign(p, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); p.mrtNode = mrt({ share: vec4(0) });
    const kind = attribute('kind', 'float'), r = u.length(), torn = mx_noise_float(at.mul(9)).mul(0.22).add(mx_noise_float(at.mul(31)).mul(0.12)), spot = smoothstep(0.62, 0.2, u.mul(vec2(0.95, 2.1)).length().add(torn)).mul(SPOT).add(u.mul(vec2(1, 1.7)).length().pow(2).mul(-7).exp().mul(SPOT * 0.18)), wash = r.pow(2).mul(-3.2).exp().sub(0.041).max(0).mul(WASH);
    p.colorNode = vec3(1, 0.96, 0.88).mul(mix(spot, wash, kind)).mul(free).mul(smoothstep(1, 0.85, r)); show(new THREE.Mesh(line.geometry(), p), 'daylight on the floor', 'flame').renderOrder = 2; }
}
