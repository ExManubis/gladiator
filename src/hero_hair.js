// Hair of the men seen without a helmet: some 1400 flat locks laid over the scalp, combed from the crown forwards into a fringe, as on portraits of about AD 95. hero_body.js plants and lights them.
// Before, the hair was eight shells of the whole scalp with holes of noise in them; its outline was made of dots, and each point of the picture went through up to eight costly layers.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, modelViewMatrix, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

const CLUMPS = 480, EACH = 3, ROWS = 5; // S  tufts, locks in each, rows of points along a lock
const LONG = { top: 0.037, side: 0.026, nape: 0.022 }; // S  metres, combed: the fringe reaches a finger's breadth over the brow
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, spread = () => rnd() + rnd() - 1;

// The scalp as a smooth surface: the planes of the points near p, the nearest counting most. Gives the height over it and its normal.
class Scalp {
  constructor(P, N, use) { this.P = P; this.N = N; this.cell = new Map(); for (const i of use) { const k = this.key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (!this.cell.has(k)) this.cell.set(k, []); this.cell.get(k).push(i); } }
  key(x, y, z) { return (Math.floor(x / 0.014) + 512) * 1048576 + (Math.floor(y / 0.014) + 512) * 1024 + Math.floor(z / 0.014) + 512; }
  at(p, n) { const { P, N } = this, R = 0.014 ** 2; let s = 0, h = 0, x = 0, y = 0, z = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const i of this.cell.get(this.key(p.x + a * 0.014, p.y + b * 0.014, p.z + c * 0.014)) ?? []) { const u = p.x - P[i * 3], v = p.y - P[i * 3 + 1], w = p.z - P[i * 3 + 2], d = (u * u + v * v + w * w) / R; if (d >= 1) continue; const k = (1 - d) ** 3; s += k; h += k * (u * N[i * 3] + v * N[i * 3 + 1] + w * N[i * 3 + 2]); x += k * N[i * 3]; y += k * N[i * 3 + 1]; z += k * N[i * 3 + 2]; } if (s < 1e-4) return null; n.set(x, y, z).normalize(); return h / s; }
}
// pos, nor, idx: the skin at rest. hair: 0 to 255, how much grows at each point (tools/hero/body/hairline.py). J: the joint of the head, eye: an eye
export function locks(pos, nor, idx, hair, J, eye, body) {
  // Shape the cut once per body, sharing its cards between all instances.
  const [start, length, lift, part] = ({
    ret: [326, .69, .79, -.22], ref: [521, .74, .64, .48],
    ref2: [319, .92, .8, -.49], att: [819, 1.08, 1.10, .19]
  })[body] ?? [4711, 1, 1, 0];
  seed = start; const ear = (x, y, z) => { y -= eye[1]; z -= eye[2]; return y > -0.07 && y < 0.010 && z > -0.118 && z < -0.062 && Math.abs(x) > 0.055; }, V = () => new THREE.Vector3(), near = []; for (let i = 0; i < pos.length / 3; i++) if (pos[i * 3 + 1] > eye[1] + 0.012 || (pos[i * 3 + 2] < eye[2] - 0.075 && pos[i * 3 + 1] > eye[1] - 0.13)) if (Math.abs(pos[i * 3]) < 0.12 && (hair[i] || !ear(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]))) near.push(i); const S = new Scalp(pos, nor, near);
  let crown = 0, best = -9; for (const i of near) { const v = pos[i * 3 + 1] * 0.8 - pos[i * 3 + 2] * 0.6 - Math.abs(pos[i * 3]); if (hair[i] && v > best) { best = v; crown = i; } } const C = V().fromArray(pos, crown * 3); C.x += 0.012; // the whorl sits a little to one side
  const faces = [], sum = [0]; for (let f = 0; f < idx.length; f += 3) { const [a, b, c] = [idx[f], idx[f + 1], idx[f + 2]]; if (hair[a] + hair[b] + hair[c] < 24) continue; const A = V().fromArray(pos, a * 3), B = V().fromArray(pos, b * 3).sub(A), D = V().fromArray(pos, c * 3).sub(A); faces.push([a, b, c]); sum.push(sum[sum.length - 1] + B.cross(D).length() / 2); }
  const all = sum[sum.length - 1], root = (t, p) => { const x = t * all; let lo = 0, hi = faces.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sum[m] <= x) lo = m; else hi = m - 1; } let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } p.set(0, 0, 0); let h = 0; faces[lo].forEach((i, k) => { const w = [1 - u - v, u, v][k]; p.x += pos[i * 3] * w; p.y += pos[i * 3 + 1] * w; p.z += pos[i * 3 + 2] * w; h += hair[i] * w; }); return h / 255; };
  const n = V(), comb = (p, n, turn, o) => { const back = THREE.MathUtils.smoothstep(C.z - p.z, 0, 0.03), side = Math.min(1, Math.abs(n.x) * 1.3); o.subVectors(p, C).normalize().multiplyScalar(1); o.z += 0.55 * (1 - back) - 0.0 * back; o.y -= 0.5 * side + 0.7 * back; o.addScaledVector(n, -o.dot(n)).normalize(); return o.applyAxisAngle(n, turn); };
  const count = CLUMPS * EACH, Q = count * ROWS * 2, at = new Float32Array(Q * 3), nn = new Float32Array(Q * 3), tt = new Float32Array(Q * 3), uu = new Float32Array(Q * 2), oo = new Float32Array(Q * 3), I = [], tip = V(), p = V(), q = V(), d = V(), side = V(), w = V(); let k = 0;
  const line = (from, long, turn, curl, rise, end) => { from = from.clone(); { let l = 0; for (p.copy(from); l < long; l += 0.003) { const h = S.at(p, n); if (h === null || ear(p.x, p.y, p.z)) break; p.addScaledVector(n, -h).addScaledVector(comb(p, n, turn, d), 0.003); } if (l < 0.0031) return []; long = Math.min(long, Math.max(l, 0.011)); } /* the hair is cut round the ear */ p.copy(from); const out = []; for (let r = 0; r < ROWS; r++) { const s = r / (ROWS - 1); let h = S.at(p, n); if (h === null) break; comb(p, n, turn + curl * s * s, d); out.push({ p: p.clone().addScaledVector(n, -h), n: n.clone(), d: d.clone() }); p.copy(out[r].p).addScaledVector(d, long / (ROWS - 1)); } while (out.length && out.length < ROWS) { const l = out[out.length - 1]; out.push({ p: l.p.clone().addScaledVector(l.d, long / (ROWS - 1)), n: l.n, d: l.d }); } for (let r = 0; r < out.length; r++) { const s = r / (ROWS - 1); out[r].p.addScaledVector(out[r].n, rise * Math.sin(Math.min(1, s * 1.5) * 1.5708) * (1 - 0.35 * s * s) + end * s * s - 0.0006); } return out; };
  for (let c = 0; c < CLUMPS; c++) {
    const full = root((c + rnd()) / CLUMPS, q), base = q.clone(); if (S.at(base, n) === null) continue; const top = THREE.MathUtils.smoothstep(n.y, 0.15, 0.7), nape = THREE.MathUtils.smoothstep(C.z - base.z, 0, 0.04) * (1 - top), long = (LONG.side * (1 - top) + LONG.top * top) * (1 - nape) + LONG.nape * nape, L = length * long * (0.8 + 0.4 * rnd()), turn = part * top + spread() * 0.42, curl = spread() * 1.1, rise = lift * (0.0035 + 0.0045 * rnd()) * (0.75 + 0.45 * top), tone = rnd();
    for (let e = 0; e < EACH; e++) {
      p.copy(base); if (e) p.add(w.set(spread(), spread(), spread()).multiplyScalar(0.0085)); const thin = 0.45 + 0.55 * full, main = line(p, L * thin * (0.85 + 0.3 * rnd()), turn + spread() * 0.22, curl + spread() * 0.35, rise * (0.35 + 0.65 * thin) * (0.55 + 0.3 * e), 0.001 + 0.0045 * rnd() * rnd()); if (!main.length) continue; if (e === 0) tip.copy(main[ROWS - 1].p);
      const wide = (0.0036 + 0.0028 * rnd()) * (0.75 + 0.25 * full), roll = spread() * 0.55, page = Math.floor(rnd() * 4), id = rnd(), flip = rnd() < 0.5;
      main.forEach((m, r) => { const s = r / (ROWS - 1); if (e) m.p.lerp(tip, 0.28 * s * s); w.copy(r ? main[r - 1].p : m.p).sub(r < ROWS - 1 ? main[r + 1].p : m.p).negate().normalize(); side.crossVectors(m.n, w).normalize().applyAxisAngle(w, roll); const half = wide * (0.95 + 0.4 * s - 0.65 * s * s); for (const g of [-1, 1]) { const o = k * 3; at[o] = m.p.x + side.x * half * g - J[0]; at[o + 1] = m.p.y + side.y * half * g - J[1]; at[o + 2] = m.p.z + side.z * half * g - J[2]; q.copy(m.n).addScaledVector(side, 0.55 * g).addScaledVector(w, 0.35 * (s - 0.35)).normalize().toArray(nn, o); w.toArray(tt, o); uu[k * 2] = (page + ((flip ? -g : g) * 0.47 + 0.5)) / 4; uu[k * 2 + 1] = s; oo[o] = tone * 0.65 + id * 0.35; oo[o + 1] = s * (0.6 + 0.4 * Math.min(1, e / 2)); oo[o + 2] = full; k++; } });
      const b = k - ROWS * 2; for (let r = 0; r < ROWS - 1; r++) I.push(b + r * 2, b + r * 2 + 1, b + r * 2 + 2, b + r * 2 + 1, b + r * 2 + 3, b + r * 2 + 2);
    }
  }
  const g = new THREE.BufferGeometry(), put = (a, name, c) => g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, k * c), c)); put(at, 'position', 3); put(nn, 'normal', 3); put(tt, 'along', 3); put(uu, 'uv', 2); put(oo, 'lock', 3); const low = []; for (let i = I.length - 24; i >= 0; i -= 24) low.push(...I.slice(i, i + 24)); g.setIndex(low); return g;
}
// Four locks side by side. r: tone of the single hair, g: how deep it lies in the lock, a: there is hair
let strands = null; function lockPicture() {
  if (strands) return strands; const W = 512, H = 256, o = new Float32Array(W * H * 3), D = new Float32Array(W * H).fill(-1); seed = 99;
  for (let page = 0; page < 4; page++) for (let i = 0; i < [95, 70, 80, 48][page]; i++) { const a = rnd(), x0 = 0.07 + 0.86 * rnd(), end = Math.min(1, 1.06 - 0.5 * rnd() ** 1.5 - 0.35 * Math.abs(x0 - 0.5)), gather = 0.55 + 0.4 * rnd(), goal = 0.5 + spread() * 0.16 + [0, 0.12, -0.12, 0][page], wave = spread() * 0.05, ph = rnd() * 6, z = rnd(), from = rnd() < 0.15 ? rnd() * 0.3 : 0;
    for (let y = Math.floor(from * H); y < end * H; y++) { const s = y / H, x = (page + x0 + (goal - x0) * gather * s ** 1.6 + Math.sin(s * 5 + ph) * wave * s) * (W / 4), r = 1.15 * Math.min(1, (end - s) * 4 + 0.2); for (let q = Math.floor(x - 2); q <= x + 2; q++) { if (q < page * (W / 4) + 1 || q > (page + 1) * (W / 4) - 2) continue; const c = Math.min(1, Math.max(0, r + 0.5 - Math.abs(q + 0.5 - x))), k = y * W + q; if (c <= 0) continue; o[k * 3 + 2] = Math.max(o[k * 3 + 2], c); if (z > D[k] && c > 0.35) { D[k] = z; o[k * 3] = a; o[k * 3 + 1] = z * (0.55 + 0.45 * c); } } } }
  const b = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { b[i * 4] = D[i] < 0 ? 128 : o[i * 3] * 255; b[i * 4 + 1] = D[i] < 0 ? 90 : o[i * 3 + 1] * 255; b[i * 4 + 3] = o[i * 3 + 2] * 255; }
  const t = new THREE.DataTexture(b, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (strands = t);
}
// Light on hair (Kajiya and Kay): it shines in a band across the strands, once white from their surface, once wide in their own colour from within.
class HairLight extends THREE.PhysicalLightingModel {
  constructor(set) { super(); this.set = set; }
  direct({ lightDirection: L, lightColor, reflectedLight }) {
    const { along, normal, view, colour, gloss, deep } = this.set, H = L.add(view).normalize(), nl = normal.dot(L), day = nl.add(0.3).div(1.3).clamp(0, 1), lobe = (shift, k) => { const c = along.add(normal.mul(shift)).normalize().dot(H); return c.mul(c).oneMinus().max(0.0001).pow(k); };
    reflectedLight.directDiffuse.addAssign(lightColor.mul(colour).mul(day).mul(1 / Math.PI)); reflectedLight.directSpecular.addAssign(lightColor.mul(lobe(gloss.x.add(-0.12), 54).mul(0.0075).add(colour.mul(lobe(gloss.x.add(0.16), 9)).mul(0.13))).mul(smoothstep(-0.05, 0.35, nl)).mul(deep));
  }
}
class HairMaterial extends THREE.MeshStandardNodeMaterial { static get type() { return 'HeroHairMaterial'; } setupLightingModel() { return new HairLight(this.set); } }
// dark, pale: the colours of single hairs, linear. inPlace: the soft light of the arena, hero_body.js
const COLOUR = { r1: [[0.045, 0.040, 0.036], [0.305, 0.29, 0.27]], y1: [[0.011, 0.007, 0.0047], [0.062, 0.038, 0.024]] };
export function lockMaterial(name, tone, inPlace) {
  const k = new HairMaterial({ side: THREE.DoubleSide, alphaTest: 0.12, alphaToCoverage: true }), at = uv(), q = texture(lockPicture(), at), l = varying(attribute('lock', 'vec3')), [dark, pale] = COLOUR[name] ?? COLOUR.y1, lod = at.mul(vec2(512, 256)).fwidth().length().max(1).log2();
  const a = q.a.mul(lod.mul(0.28).add(1)).sub(smoothstep(0.75, 1, at.y).mul(0.12)).mul(smoothstep(-0.02, 0.3, at.y.add(l.z.mul(0.32)))); /* where the hair begins, locks have no cut end */ k.opacityNode = a.sub(0.42).div(a.fwidth().max(0.16)).add(0.5).clamp(0, 1);
  const hue = q.r.mul(0.62).add(l.x.mul(0.38)), deep = q.g.mul(0.55).add(0.45).mul(smoothstep(-0.15, 0.62, l.y).mul(0.72).add(0.28)), base = mix(vec3(...dark), vec3(...pale), smoothstep(0.12, 0.88, hue)).mul(tone.r.mul(0.5).add(0.5)).mul(deep);
  const view = varying(modelViewMatrix.mul(vec4(attribute('along', 'vec3'), 0)).xyz), n = varying(modelViewMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz).normalize(); k.colorNode = base; k.normalNode = n; k.roughness = 0.6; k.metalness = 0;
  const p = varying(modelViewMatrix.mul(vec4(attribute('position', 'vec3'), 1)).xyz); k.set = { along: view.normalize(), normal: n, view: p.negate().normalize(), colour: base, gloss: vec2(q.r.sub(0.5).mul(0.28), 0), deep }; return inPlace(k, base, { rough: float(0.55), open: deep.mul(0.85).add(0.1), shine: 0.3 });
}
