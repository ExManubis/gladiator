// The air of the pictures behind the screens: daylight that stands in the dust, haze between near and far, motes, a fire basket with flame and sparks.
// Nothing here casts light by itself; the lamps of the shot do that (stage.js). Everything is measured like the shot: right, up, towards the camera, in metres, from the middle of the set.
// haze: [right, up, towards, half width, half height, colour, power]; shafts: [right at the top, up, towards, right at the floor, half width at the top, at the floor, colour, power]; motes: [count, middle, half size, colour, power, metres a second upwards]; fire: [right, towards, size]
import * as THREE from 'three/webgpu';
import { attribute, float, mix, mx_noise_float, mrt, positionLocal, smoothstep, time, uniform, uv, vec3, vec4 } from 'three/tsl';

const glowing = (emit, more) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }); m.colorNode = vec3(0); m.emissiveNode = emit; m.mrtNode = mrt({ share: vec4(0) }); Object.assign(m, more); return m; };
const CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
function sheet(quads) { // each: { p: four places, uv, tint: [r, g, b], seed }
  const g = new THREE.BufferGeometry(), P = [], U = [], T = [], S = [], I = [], C = []; quads.forEach((q, i) => { for (let k = 0; k < 4; k++) { P.push(...q.p[k]); U.push(...(q.uv?.[k] ?? CORNER[k])); T.push(...q.tint); S.push(q.seed ?? i * 7.3); C.push(...CORNER[k]); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  for (const [n, a, k] of [['position', P, 3], ['uv', U, 2], ['tint', T, 3], ['seed', S, 1], ['corner', C, 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); g.setIndex(I); return g;
}
const show = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; return o; };

export function makeAir(shot) {
  const root = new THREE.Group(), u = uv(), seed = attribute('seed', 'float'), tint = attribute('tint', 'vec3'), dim = uniform(1); root.name = 'air of the picture'; root.userData.dim = dim;
  if (shot.haze?.length) { // soft banks of lit dust; posts and men before them stay dark
    const q = shot.haze.map(([x, y, z, w, h, c, k]) => ({ p: CORNER.map(([i, j]) => [x + i * w, y + j * h, z]), tint: c.map((v) => v * k) })), r = u.length(), n = mx_noise_float(vec3(positionLocal.x.mul(0.55).add(time.mul(0.03)), positionLocal.y.mul(0.9).sub(time.mul(0.02)), seed.add(time.mul(0.02)))).mul(0.45).add(0.8);
    root.add(show(sheet(q), glowing(tint.mul(r.mul(r).mul(-3.2).exp().sub(0.041).max(0)).mul(n).mul(smoothstep(-0.2, 1.5, positionLocal.y)).mul(dim)), 5));
  }
  if (shot.shafts?.length) {
    const q = shot.shafts.map(([x, y, z, x0, a, b, c, k]) => ({ p: [[x0 - b, 0, z], [x0 + b, 0, z], [x + a, y, z], [x - a, y, z]], tint: c.map((v) => v * k) }));
    const across = u.x.mul(u.x).mul(-3.6).exp().sub(0.027).max(0), up = u.y.mul(0.5).add(0.5), streak = mx_noise_float(vec3(u.x.mul(3.1), seed, time.mul(0.03))).mul(0.55).add(0.8).mul(mx_noise_float(vec3(u.x.mul(9), seed.add(3), time.mul(0.05))).mul(0.3).add(0.95)), drift = mx_noise_float(vec3(u.x.mul(1.4), up.mul(3).add(time.mul(0.05)), seed.add(time.mul(0.03)))).mul(0.35).add(0.85);
    root.add(show(sheet(q), glowing(tint.mul(across).mul(streak).mul(drift).mul(mix(float(0.42), float(1.15), up.mul(up))).mul(smoothstep(0, 0.12, up)).mul(dim)), 6));
  }
  for (const [n, at, half, c, k, rise, size = 0.004] of shot.motes ?? []) { // small lights that drift; upwards they are sparks
    let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, q = Array.from({ length: n }, () => { const p = at.map((v, i) => v + (r() * 2 - 1) * half[i]), b = k * (0.25 + r() ** 3 * 1.6); return { p: CORNER.map(() => p), tint: c.map((v) => v * b), seed: r() * 100 }; });
    const t = time, cor = attribute('corner', 'vec2'), wide = seed.mul(7.7).fract().pow(2).mul(1.6).add(0.6).mul(size), low = at[1] - half[1], tall = half[1] * 2, y = positionLocal.y.sub(low).add(t.mul(rise).mul(seed.fract().mul(0.7).add(0.65))).mod(tall), life = y.div(tall);
    const m = glowing(tint.mul(u.length().mul(u.length()).mul(-3).exp().sub(0.05).max(0)).mul(attribute('seed', 'float').mul(9).add(t.mul(1.7)).sin().mul(0.35).add(0.65)).mul(dim)); m.positionNode = vec3(positionLocal.x.add(seed.add(t.mul(0.21)).sin().mul(0.09)).add(seed.mul(3).add(y.mul(4)).sin().mul(rise > 0.1 ? 0.07 : 0.02)), y.add(low), positionLocal.z.add(seed.mul(1.7).add(t.mul(0.17)).cos().mul(0.08))).add(vec3(cor.x.mul(wide), cor.y.mul(wide).mul(rise > 0.1 ? 1.8 : 1), 0).mul(smoothstep(0, 0.1, life).mul(smoothstep(1, 0.6, life)))); root.add(show(sheet(q), m, 7));
  }
  if (shot.fire) root.add(basket(...shot.fire, dim));
  return root;
}

// A basket of iron bars on three legs with burning charcoal and wood. Fire baskets of this form are known out of Pompeii in bronze and iron; this one is our own drawing (S).
function basket(x, z, size, dim) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(size); const iron = new THREE.MeshStandardNodeMaterial({ color: 0x1b1613, roughness: 0.62, metalness: 0.75 }), coal = new THREE.MeshStandardNodeMaterial({ color: 0x120c09, roughness: 1 }), parts = new Map([[iron, []], [coal, []]]), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), put = (geo, m, p = [0, 0, 0], r = [0, 0, 0]) => { const f = geo.index ? geo.toNonIndexed() : geo; f.applyMatrix4(M.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), one)); parts.get(m).push(f); };
  for (const [y, r, t] of [[0.42, 0.2, 0.011], [0.56, 0.255, 0.012], [0.7, 0.3, 0.017]]) put(new THREE.TorusGeometry(r, t, 8, 40), iron, [0, y, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), pts = [[0.05, 0.37], [0.2, 0.42], [0.255, 0.56], [0.3, 0.7], [0.315, 0.76]].map(([r, y]) => new THREE.Vector3(c * r, y, s * r)); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.0085, 6), iron); put(new THREE.SphereGeometry(0.016, 8, 6), iron, [c * 0.317, 0.775, s * 0.317]); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * Math.PI + 0.5, c = Math.cos(a), s = Math.sin(a), pts = [[0.2, 0.42], [0.24, 0.3], [0.19, 0.14], [0.27, 0.02], [0.33, 0.015]].map(([r, y]) => new THREE.Vector3(c * r, y, s * r)); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.017, 8), iron); }
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; { const n = mx_noise_float(positionLocal.mul(26)).mul(0.5).add(0.5), beat = mx_noise_float(vec3(positionLocal.x.mul(7), positionLocal.z.mul(7), time.mul(0.5))).mul(0.5).add(0.6); coal.emissiveNode = vec3(1, 0.23, 0.035).mul(smoothstep(0.42, 0.8, n)).mul(beat).mul(5).mul(dim); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.23; put(new THREE.IcosahedronGeometry(0.035 + r() * 0.035, 1), coal, [Math.cos(a) * d, 0.55 + r() * 0.13 - d * 0.12, Math.sin(a) * d], [r() * 3, r() * 3, 0]); } for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(0.022, 0.028, 0.42, 9), coal, [(r() - 0.5) * 0.16, 0.74, (r() - 0.5) * 0.16], [(r() - 0.5) * 1.5, r() * 3, (r() - 0.5) * 1.5]);
  for (const [m, list] of parts) { const all = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(list.reduce((l, f) => l + f.attributes[n].array.length, 0)); let at = 0; for (const f of list) { a.set(f.attributes[n].array, at); at += f.attributes[n].array.length; } all.setAttribute(n, new THREE.BufferAttribute(a, k)); } for (const f of list) f.dispose(); g.add(new THREE.Mesh(all, m)); } // two things to draw instead of ninety
  const q = [[0, 0, 0.27, 0.8, 1], [-0.1, 0.05, 0.17, 0.56, 0.8], [0.11, 0.08, 0.16, 0.5, 0.8], [0.02, -0.08, 0.2, 0.64, 0.8]].map(([a, b, w, h, k], i) => ({ p: [[a - w, 0.58, b], [a + w, 0.58, b], [a + w, 0.58 + h, b], [a - w, 0.58 + h, b]], tint: [k, k, k], seed: i * 3.7 + 1 })), u = uv(), sd = attribute('seed', 'float'), y = u.y.mul(0.5).add(0.5), t = time;
  const w1 = mx_noise_float(vec3(u.x.mul(1.6), y.mul(2.1).sub(t.mul(1.5)), sd)), w2 = mx_noise_float(vec3(u.x.mul(4.2), y.mul(4.6).sub(t.mul(2.6)), sd.add(9))), X = u.x.add(w1.mul(y).mul(0.75)).add(w2.mul(y).mul(0.3)), body = float(1).sub(X.abs().div(mix(float(0.66), float(0.06), y.pow(0.8)))).add(w2.mul(0.5).mul(y)).clamp(0, 1), f = body.mul(smoothstep(0, 0.1, y)).mul(smoothstep(1, 0.5, y));
  g.add(show(sheet(q), glowing(mix(vec3(1, 0.16, 0.015), vec3(1, 0.62, 0.2), smoothstep(0.1, 0.75, f)).mul(f.pow(1.3)).mul(3.2).mul(attribute('tint', 'vec3')).mul(dim)), 8)); return g;
}
