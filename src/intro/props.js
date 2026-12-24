// The things that lie ready in the dark passage of the east gate: block with whetstone and blade, brazier, bench, stand with helmets, shield, bier, jug, and the bar of the gate.
// All of it that is made here is one mesh and one draw; helmets and shield come from the fighters' own kit. Built once, drawn only while the intro runs.
// Grades (references from memory, not yet looked up): water whetstones A (Pliny, Natural History 36), iron or bronze braziers on four feet A (Pompeii), a brazier and biers standing ready before a bout A-later (Decl. 9), short sword of the Pompeii form A.
// Their places here, the block, the bench, the stand, the plain bier and the form of the bar are guesses, S. No turning grindstone: none is certain for this date.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraViewMatrix, color, faceDirection, float, int, mix, mx_noise_float, mx_noise_vec3, normalLocal, positionGeometry, positionLocal, positionWorld, reflectVector, pmremTexture, smoothstep, step, texture, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { Mason, V3, rand } from '../mason.js';
import { loadKit } from '../hero_body.js';
import { softLight, evidence, GRADE } from '../materials.js';

const FLOOR = 0.38, WALL = 1.95, HINGE = [44.37, 2.0], LEAF = 0.055;                                    // m  floor of the passage, its side walls, the posts of the leaves, half the thickness of a leaf
export const PROP_SPOTS = { whet: [52.0, 0.38, 1.6], seat: [52.62, 0.82, 1.62], bench: [53.1, 0.38, 1.66], jug: [53.98, 0.38, 1.66], brazier: [54.4, 0.38, -1.52], bier: [56.5, 0.38, 1.6], helm: [51.7, 0.38, -1.64], shield: [52.72, 0.38, -1.62], latch: [[44.7, 0, -0.5], [44.7, 0, 0.5]] }; // S
const HELMETS = ['thraex', 'murmillo'], SHIELD = 'murmillo', HEAD = 1.2;                                 // S  what hangs on the stand, and how high the root of the skull would be over the floor
const BAR = { long: 3.1, high: 0.15, thick: 0.11, x: HINGE[0] + LEAF + 0.085, y: 1.12, hooks: [0.42, 1.28] }; // S  m  a squared beam in four iron hooks
const LIE = [48.72, FLOOR + 0.058, 2.36, 1.54];                                                         // S  where the bar is laid down: across corridor IV, clear of the way; the last number is its turn
const SLOT = { still: 0, bar: 1, left: 2, right: 3, blade: 4 }, SLOTS = 5, A = 0, S = 3;
// tint (linear), roughness, metal, pattern, grade. Patterns: 0 mineral or metal, 1 wood, 2 cloth and cord, 3 embers, 4 end of a log, 5 thrown clay, 6 iron in the fire
const LOOKS = {
  oak: [[0.215, 0.15, 0.092], 0.72, 0, 1, S], old: [[0.135, 0.093, 0.06], 0.62, 0, 1, S], pale: [[0.31, 0.225, 0.145], 0.7, 0, 1, S], end: [[0.27, 0.175, 0.1], 0.86, 0, 4, S],
  iron: [[0.085, 0.076, 0.07], 0.56, 0.75, 0, S], brazier: [[0.075, 0.066, 0.06], 0.6, 0.72, 0, A], steel: [[0.52, 0.53, 0.54], 0.27, 1, 0, A], edge: [[0.74, 0.75, 0.76], 0.17, 1, 0, A], bronze: [[0.55, 0.35, 0.15], 0.38, 0.95, 0, A], bone: [[0.55, 0.47, 0.33], 0.45, 0, 0, A],
  stone: [[0.2, 0.205, 0.19], 0.62, 0, 0, A], wet: [[0.075, 0.08, 0.075], 0.13, 0, 0, A], water: [[0.02, 0.022, 0.02], 0.04, 0, 0, A], clay: [[0.42, 0.2, 0.105], 0.84, 0, 5, A], pale_clay: [[0.5, 0.36, 0.22], 0.86, 0, 5, A],
  ash: [[0.055, 0.051, 0.047], 0.98, 0, 0, A], ember: [[0.012, 0.0105, 0.01], 0.95, 0, 3, A], hot: [[0.09, 0.075, 0.068], 0.7, 0.5, 6, S], cord: [[0.36, 0.27, 0.16], 0.92, 0, 2, S], linen: [[0.42, 0.36, 0.27], 0.94, 0, 2, S], dark: [[0.1, 0.075, 0.066], 0.95, 0, 2, S], leather: [[0.17, 0.075, 0.035], 0.6, 0, 0, S],
};
const { add, sub, mul, cross, unit } = V3, T = Math.PI * 2, lerp = (a, b, k) => a + (b - a) * k;

// Shapes, on top of those of mason.js. The look of a piece stands behind ~ in the name of its group, its slot behind that.
class Joiner extends Mason {
  look(name, slot = SLOT.still) { this.sector = `~${name}~${slot}`; return this; }
  box(o, a, b, c, r = 0.006, opt) { this.bevelBox('timber', 0, o, [a, 0, 0], [0, b, 0], [0, 0, c], r, opt); }
  stick(a, b, w, h, r = 0.006, opt) { this.beam('timber', 0, a, b, w, h, r, opt); }
  turn(at, prof, seg = 24) { this.turned('m', 0, at, prof, seg); }
  // Skin over a grid of points P(u, v), u and v from 0 to 1. Texture runs in metres su, sv. closed: u comes back to where it began.
  skin(P, nu, nv, su, sv, closed = false, shade = () => 1) {
    const p = [], n = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) p.push(P(i / nu, j / nv)); const at = (i, j) => p[(closed ? (i + nu) % nu : Math.max(0, Math.min(nu, i))) * (nv + 1) + Math.max(0, Math.min(nv, j))];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) n.push(unit(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)))));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], ns = k.map(([a, b]) => n[a * (nv + 1) + b]); this.quad('m', 0, ...k.map(([a, b]) => at(a, b)), ns.reduce(add), k.map(([a, b]) => [(a / nu) * su, (b / nv) * sv]), ns, k.map(([a, b]) => shade(a / nu, b / nv))); }
  }
  // Round bar along a line of points; r: one radius, or r(t). The ends are closed.
  rod(pts, r, seg = 8, capped = true) {
    const R = typeof r === 'function' ? r : () => r, n = pts.length, f = []; let up = [0.013, 1, 0.021], run = 0;
    for (let i = 0; i < n; i++) { const t = unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])); if (Math.abs(t[0] * up[0] + t[1] * up[1] + t[2] * up[2]) > 0.95) up = [1, 0.02, 0.01]; const x = unit(cross(up, t)), y = cross(t, x); up = y; if (i) run += Math.hypot(...sub(pts[i], pts[i - 1])); f.push({ p: pts[i], x, y, t, run, r: R(i / (n - 1)) }); }
    const N = (q, a) => add(mul(q.x, Math.cos(a)), mul(q.y, Math.sin(a))), at = (q, a) => add(q.p, mul(N(q, a), q.r));
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) { const a = (j / seg) * T, b = ((j + 1) / seg) * T, p = f[i], q = f[i + 1]; this.quad('m', 0, at(p, a), at(q, a), at(q, b), at(p, b), N(p, (a + b) / 2), [[p.run, a * p.r], [q.run, a * p.r], [q.run, b * p.r], [p.run, b * p.r]], [N(p, a), N(q, a), N(q, b), N(p, b)]); }
    if (capped) for (const [q, s] of [[f[0], -1], [f[n - 1], 1]]) if (q.r > 0.002) for (let j = 0; j < seg; j++) { const a = (j / seg) * T, b = ((j + 1) / seg) * T; this.tri('m', 0, q.p, at(q, a), at(q, b), mul(q.t, s), [0, 0], [q.r, 0], [q.r, q.r]); }
  }
  lump(o, r, seed, squash = 0.8) { // broken piece: a ball of twenty faces with its corners pushed in and out
    LUMP ??= new THREE.IcosahedronGeometry(1, 0).attributes.position; const P = (i) => { const v = [LUMP.getX(i), LUMP.getY(i), LUMP.getZ(i)], h = Math.round(v[0] * 91 + v[1] * 57 + v[2] * 23), k = r * (0.72 + 0.5 * rand(seed + h)); return [o[0] + v[0] * k * (1 + 0.5 * rand(seed)), o[1] + v[1] * k * squash, o[2] + v[2] * k]; };
    for (let i = 0; i < LUMP.count; i += 3) { const a = P(i), b = P(i + 1), c = P(i + 2); this.tri('m', 0, a, b, c, sub(mul(add(add(a, b), c), 1 / 3), o), [a[0], a[2]], [b[0], b[2]], [c[0], c[2]]); }
  }
}
let LUMP = null;
const arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

function block(m) { // a length of an oak trunk, hooped with iron, and what the man needs on it. Middle of its foot at 0
  const R = 0.205, H = 0.47, side = (a, y) => R * (1 + 0.035 * Math.sin(a * 3 + 1) + 0.022 * Math.sin(a * 7 + 2) + 0.006 * Math.sin(a * 23)) * (1.09 - 0.09 * Math.min(1, (y / H) * 2.4));
  m.look('old').skin((u, v) => { const a = -u * T, y = v * (H - 0.012), r = side(a, y); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, 40, 6, 1.3, 0.01, true, (u, v) => 0.45 + 0.55 * Math.min(1, v * 3)); // the grain is turned upright in the picture below
  const rim = (a, q, y) => { const r = side(a, H) * q; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  m.look('end').skin((u, v) => { const a = -u * T, q = v < 0.12 ? 1 - v * 0.2 : (1 - v) * 1.109; return rim(a, Math.max(0.001, q), H - (v < 0.12 ? 0.012 * (1 - v / 0.12) : 0) - (v > 0.5 ? 0.004 * Math.sin(v * 9) : 0)); }, 40, 8, 1, 1, true);
  m.look('iron'); for (const y of [0.1, 0.37]) m.skin((u, v) => { const a = -u * T, r = side(a, y) + (v > 0.1 && v < 0.9 ? 0.0055 : 0.0005); return [Math.cos(a) * r, y + v * 0.032, Math.sin(a) * r]; }, 40, 4, 1.3, 0.032, true);
  // whetstone in a bed of two battens, hollowed by use, wet on top
  const y = H - 0.002, L = 0.15; m.look('pale'); for (const s of [-1, 1]) m.box([0.0, y + 0.014, 0.02 + s * 0.047], 0.165, 0.015, 0.012, 0.003); for (const s of [-1, 1]) m.box([s * 0.158, y + 0.012, 0.02], 0.009, 0.013, 0.036, 0.003);
  m.look('stone').box([0, y + 0.02, 0.02], L - 0.004, 0.019, 0.032, 0.004); m.look('wet').skin((u, v) => { const x = (u - 0.5) * 2, z = (v - 0.5) * 2; return [x * (L - 0.004), y + 0.047 - 0.007 * (1 - x * x) - 0.004 * Math.max(0, Math.abs(z) - 0.8) * 5 - 0.004 * Math.max(0, Math.abs(x) - 0.92) * 12, 0.02 - z * 0.033]; }, 20, 8, 0.3, 0.07);
  // little pot with water, a wet ring under it, a rag
  m.look('clay').turn([-0.045, y, -0.105], [[0, 0.001], [0.03, 0], [0.034, 0.004], [0.05, 0.022], [0.056, 0.042], [0.053, 0.058], [0.0555, 0.064], [0.053, 0.0675], [0.049, 0.065], [0.048, 0.055], [0.05, 0.04]], 28); m.look('water').turn([-0.045, y, -0.105], [[0.0495, 0.05], [0.02, 0.0502], [0, 0.0502]], 20); m.look('wet').turn([-0.04, y, -0.1], [[0.072, 0.0004], [0.05, 0.0012], [0, 0.0012]], 22);
  m.look('dark').skin((u, v) => { const x = 0.095 + 0.09 * (u - 0.5) + 0.012 * Math.sin(v * 9), z = -0.09 + 0.12 * (v - 0.5) + 0.01 * Math.sin(u * 8 + 1), out = Math.hypot(x, z) - R * 0.97; return [x + Math.min(0, -out) * 0.4, y + 0.006 + 0.009 * (Math.sin(u * 13 + v * 3) * 0.5 + 0.5) + 0.006 * Math.sin(v * 15 + u * 4) - Math.max(0, out) * 1.2, z]; }, 18, 18, 0.12, 0.14);
}
function sword(m) { // short straight sword of the Pompeii form, on its flat: point along +x, hand at 0
  const L = 0.47, W = 0.0225, wide = (x) => (x < L - 0.075 ? W : W * Math.max(0, (L - x) / 0.075)), Y = 0.0035;
  const n = [0, 0.1, 0.2, 0.3, L - 0.075, L - 0.05, L - 0.025, L]; for (const s of [-1, 1]) for (let i = 0; i + 1 < n.length; i++) for (const q of [-1, 1]) { const a = n[i], b = n[i + 1], e = 0.72, P = (x, k, y) => [x, y * s, q * wide(x) * k]; const up = [0, s, 0.13 * q], ed = [0, s, 0.5 * q].map((v) => v / 1.118); m.look('steel', SLOT.blade).quad('m', 0, P(a, 0, Y), P(b, 0, x0(b, L) * Y), P(b, e, x0(b, L) * Y * 0.6), P(a, e, Y * 0.6), up, [[a, 0], [b, 0], [b, 0.02], [a, 0.02]], [0, 1, 2, 3].map(() => unit(up))); m.look('edge', SLOT.blade).quad('m', 0, P(a, e, Y * 0.6), P(b, e, x0(b, L) * Y * 0.6), P(b, 1, 0), P(a, 1, 0), ed, [[a, 0], [b, 0], [b, 0.01], [a, 0.01]]); }
  m.look('old', SLOT.blade).skin((u, v) => { const a = -u * T, c = [-0.024, -0.02, -0.004, 0, 0][Math.round(v * 4)], r = [0.02, 0.031, 0.034, 0.031, 0.001][Math.round(v * 4)]; return [c, Math.sin(a) * r * 0.62, Math.cos(a) * r]; }, 20, 4, 0.2, 0.03, true);
  m.look('bone', SLOT.blade).rod(arc(28, (t) => [-0.024 - t * 0.086, 0, 0]), (t) => 0.0125 + 0.0022 * Math.cos(t * T * 4) ** 2 - 0.001, 14); m.look('old', SLOT.blade).rod(arc(10, (t) => [-0.109 - 0.046 * (0.5 - 0.5 * Math.cos(t * Math.PI)), 0, 0]), (t) => 0.004 + 0.021 * Math.sin(t * Math.PI) ** 0.7, 16); m.look('bronze', SLOT.blade).rod([[-0.153, 0, 0], [-0.16, 0, 0], [-0.163, 0, 0]], (t) => 0.007 - 0.004 * t, 10);
}
const x0 = (x, L) => Math.max(0, Math.min(1, (L - x) / 0.06));

function brazier(m) { // open iron tray on four feet, as at Pompeii, without ornament. Middle of its foot at 0
  const X = 0.27, Z = 0.2, y0 = 0.4, y1 = 0.53, t = 0.007; m.look('brazier');
  m.box([0, y0, 0], X, 0.006, Z, 0.002); for (const s of [-1, 1]) { m.box([0, (y0 + y1) / 2, s * Z], X + t, (y1 - y0) / 2, t, 0.003); m.box([s * X, (y0 + y1) / 2, 0], t, (y1 - y0) / 2, Z, 0.003); m.box([0, y1, s * Z], X + 0.016, 0.008, 0.015, 0.004); m.box([s * X, y1, 0], 0.015, 0.008, Z, 0.004); m.box([0, y0 + 0.012, s * (Z + 0.004)], X + 0.012, 0.012, 0.007, 0.003); m.box([s * (X + 0.004), y0 + 0.012, 0], 0.007, 0.012, Z, 0.003); }
  for (const i of [-1, 1]) for (const k of [-1, 1]) { // a leg bends out, in, and ends in a spread foot
    const at = (o, y) => [i * (X - 0.018 + o), y, k * (Z - 0.018 + o * 0.8)]; m.rod([at(0.012, y0 + 0.07), at(0.022, y0), at(0.028, y0 - 0.06), at(0.016, 0.25), at(0.004, 0.15), at(0.008, 0.07), at(0.026, 0.025), at(0.034, 0.008)], (u) => 0.0155 - 0.004 * Math.sin(u * Math.PI) + 0.006 * Math.max(0, u - 0.8) * 5, 8); m.lump(at(0.034, 0.012), 0.024, i * 3 + k, 0.5);
    for (const y of [y0 + 0.045, y0 + 0.095]) { m.lump([i * (X - 0.05), y, k * (Z + t)], 0.0085, y * 90, 0.9); m.lump([i * (X + t), y, k * (Z - 0.05)], 0.0085, y * 70, 0.9); } }
  m.rod([[-X + 0.02, 0.13, -Z + 0.015], [X - 0.02, 0.13, Z - 0.015]], 0.007, 6); m.rod([[-X + 0.02, 0.13, Z - 0.015], [X - 0.02, 0.13, -Z + 0.015]], 0.007, 6);
  for (const s of [-1, 1]) { m.rod(arc(5, (u) => [s * (X + t + 0.014 * Math.sin(u * Math.PI)), y0 + 0.085, -0.016 + 0.032 * u]), 0.0045, 6); m.rod(arc(18, (u) => [s * (X + 0.019 + 0.006 * Math.cos(u * T)), y0 + 0.045 - 0.04 * Math.cos(u * T), 0.04 * Math.sin(u * T)]), 0.005, 6, false); } // rings to lift it by
  const top = (x, z) => y1 - 0.03 + 0.055 * Math.max(0, 1 - (x / X) ** 2 - (z / Z) ** 2); m.look('ember').skin((u, v) => { const x = (0.5 - u) * 2 * (X - 0.008), z = (v - 0.5) * 2 * (Z - 0.008); return [x, top(x, z) - 0.03 + 0.012 * rand(Math.round(u * 24) * 31 + Math.round(v * 18)), z]; }, 24, 18, 0.5, 0.4);
  for (let i = 0; i < 150; i++) { const a = rand(i) * T, q = Math.sqrt(rand(i + 300)) * 0.95, x = Math.cos(a) * q * (X - 0.03), z = Math.sin(a) * q * (Z - 0.03); m.look(rand(i + 77) < 0.09 ? 'ash' : 'ember').lump([x, top(x, z) - 0.008 + 0.012 * rand(i + 9), z], 0.017 + 0.019 * rand(i + 600), i * 7, 0.7); }
  for (const [x, z, d, l] of [[0.05, -0.02, [0.62, 0.34, 0.5], 0.62], [-0.02, 0.03, [0.72, 0.28, 0.28], 0.68]]) { const u = unit(d), a = [x - u[0] * 0.08, y1 - 0.012 - u[1] * 0.08, z - u[2] * 0.08], P = (k) => add(a, mul(u, k)); m.look('hot').rod(arc(14, (q) => P(q * l)), (q) => (q < 0.12 ? 0.0105 : 0.0065), 8); m.look('old').rod(arc(6, (q) => P(l - 0.01 + q * 0.15)), (q) => 0.0105 + 0.005 * Math.sin(q * Math.PI), 10); } // two irons in the fire: S for this place
}
function bench(m) { // one plank on four splayed legs, whose ends show on top. Along x
  const L = 0.62, y = 0.44; m.look('oak').box([0, y - 0.026, 0], L, 0.026, 0.135, 0.011, { low: 0.7 });
  for (const i of [-1, 1]) for (const k of [-1, 1]) { m.look('old').rod([[i * (L - 0.05), 0, k * 0.155], [i * (L - 0.105), 0.2, k * 0.122], [i * (L - 0.16), y - 0.03, k * 0.085]], (t) => 0.023 - 0.003 * t, 9); m.look('end').turn([i * (L - 0.165), y - 0.004, k * 0.082], [[0.0165, 0], [0.015, 0.0062], [0, 0.0068]], 12); }
  for (const i of [-1, 1]) m.look('old').rod([[i * (L - 0.085), 0.155, -0.128], [i * (L - 0.085), 0.155, 0.128]], 0.0125, 8); m.rod([[-L + 0.085, 0.155, 0], [L - 0.085, 0.155, 0]], 0.012, 8);
  // left on it: a cup and a folded cloth
  m.look('pale_clay').turn([0.36, y, 0.03], [[0, 0.001], [0.021, 0], [0.023, 0.006], [0.036, 0.02], [0.041, 0.05], [0.0395, 0.078], [0.037, 0.0785], [0.038, 0.05], [0.03, 0.02], [0, 0.014]], 24);
  m.look('linen'); for (let i = 0; i < 4; i++) m.skin((u, v) => { const a = -u * T, e = 0.32, c = Math.cos(a), s = Math.sin(a), hx = 0.115 - i * 0.004, hz = 0.085 - i * 0.003; const w = (v - 0.5) * 2, h = 0.0105 + 0.002 * Math.sin(w * 5 + i); return [0.13 + Math.sign(c) * Math.abs(c) ** e * hx + 0.004 * Math.sin(w * 7 + i * 2), y + 0.011 + i * 0.019 + Math.sign(s) * Math.abs(s) ** 0.8 * h - 0.003 * w * w, 0.01 + w * hz]; }, 24, 10, 0.5, 0.17, true, () => 0.92);
}
function jug(m) { // coarse one-handled jug, as in any kitchen of the time
  m.look('pale_clay').turn([0, 0, 0], [[0, 0.004], [0.05, 0], [0.056, 0.006], [0.082, 0.05], [0.1, 0.105], [0.102, 0.145], [0.088, 0.192], [0.058, 0.226], [0.036, 0.248], [0.032, 0.272], [0.035, 0.296], [0.045, 0.306], [0.0465, 0.314], [0.042, 0.317], [0.034, 0.305], [0.027, 0.28], [0.027, 0.24]], 36);
  m.rod(arc(16, (t) => { const a = t * Math.PI; return [0.034 + 0.058 * Math.sin(a) + 0.052 * t, 0.292 - 0.098 * t + 0.022 * Math.sin(a), 0]; }), (t) => 0.0095 + 0.003 * Math.abs(t - 0.5), 9);
}
function stand(m) { // two posts on a sledge foot, a rail, a shelf; round heads of wood carry the helmets. Along x, front towards +z
  const X = 0.24, h = HEAD - 0.06; for (const s of [-1, 1]) { m.look('old').box([s * X, 0.035, 0], 0.038, 0.035, 0.225, 0.009, { low: 0.6 }); m.look('oak').stick([s * X, 0.06, 0], [s * X, h, 0], 0.062, 0.062, 0.008); m.look('old').stick([s * X, 0.07, 0.17], [s * X, 0.3, 0.025], 0.03, 0.036, 0.005); m.stick([s * X, 0.07, -0.17], [s * X, 0.3, -0.025], 0.03, 0.036, 0.005);
    m.look('pale').turn([s * X, h - 0.03, 0], [[0.032, 0], [0.05, 0.012], [0.07, 0.05], [0.078, 0.1], [0.07, 0.15], [0.045, 0.185], [0, 0.198]], 20); }
  m.look('oak').box([0, 0.78, 0], X + 0.1, 0.028, 0.021, 0.006); m.box([0, 0.4, 0.0], X + 0.13, 0.014, 0.15, 0.006, { low: 0.7 }); m.look('old').box([0, 0.374, 0], X + 0.03, 0.013, 0.02, 0.004);
  for (const s of [-1, 1]) for (const y of [0.78]) m.look('pale').rod([[s * X, y, 0.018], [s * X, y, 0.041]], 0.0085, 8); // pegs of the joints
  // on the shelf: rolls of linen wrapping for arm and leg, tied, and a loop of straps on the rail
  for (const [x, z, r, a] of [[-0.12, 0.02, 0.05, 0.2], [0.0, 0.05, 0.043, -0.35], [-0.055, -0.045, 0.047, 0.1]]) { const c = Math.cos(a), s = Math.sin(a), n = 90; m.look('linen').skin((u, v) => { const w = u * T * 6, q = r * (0.12 + 0.88 * u) + 0.0008 * Math.sin(w * 3), e = (v - 0.5) * 0.105; return [x + Math.cos(w) * q * c - e * s, 0.414 + r + Math.sin(w) * q, z + Math.cos(w) * q * s + e * c]; }, n, 2, 1.6, 0.1); m.look('cord').rod(arc(20, (u) => [x + Math.cos(u * T) * (r + 0.002) * c, 0.414 + r + Math.sin(u * T) * (r + 0.002), z + Math.cos(u * T) * (r + 0.002) * s]), 0.0028, 5, false); }
  m.look('leather'); for (let i = 0; i < 3; i++) m.skin((u, v) => { const t = u * T, d = 0.2 + 0.03 * i; return [0.03 + i * 0.03 + 0.032 * Math.sin(t) + (v - 0.5) * 0.006, 0.81 - d / 2 + (d / 2 + 0.002) * Math.cos(t), 0.027 * Math.max(-1, Math.min(1, 1.6 * Math.cos(t * 0.5 + 0.01) * (i % 2 ? 1 : 1))) + (v - 0.5) * 0.017 + i * 0.003]; }, 30, 1, 0.5, 0.017);
  // The spare chin ties are folded back through bronze keepers. Leave the
  // second shelf free where the attendant reaches in for the helmet.
  for (let i=0;i<3;i++) {
    const x=.03+i*.03, y=.693-i*.018, z=.043+i*.003;
    m.look('leather').box([x,y,.031+i*.003],.010,.061,.003,.0015);
    m.look('bronze').rod([[x-.012,y-.007,z],[x+.012,y-.007,z],
      [x+.012,y+.007,z],[x-.012,y+.007,z],[x-.012,y-.007,z]],.0018,6,false);
    m.rod([[x,y-.007,z],[x,y+.009,z+.001]],.0013,6,false);
    for(const dy of [-.041,.039]) m.rod([[x,y+dy,z-.011],[x,y+dy,z-.006]],.0033,8);
  }
  // Waxed cord and the awl for punching a replacement tie.
  m.look('old').turn([.136,.414,.075],[[.024,0],[.024,.006],[.012,.008],[.012,.052],[.024,.054],[.024,.06],[0,.06]],14);
  const coil=[];
  for(let i=0;i<=108;i++) {
    const angle=T*i/12;
    coil.push([.136+.017*Math.cos(angle),.424+.039*i/108,.075+.017*Math.sin(angle)]);
  }
  m.look('cord').rod(coil,.0024,5);
  m.look('pale').rod([[.17,.423,.113],[.231,.423,.102]],t=>.006+.004*Math.sin(t*Math.PI),10);
  m.look('iron').rod([[.23,.423,.102],[.268,.416,.095]],t=>.003*(1-t)+.00035,7);

}
function bier(m) { // two carrying poles, cross pieces, a net of cord; no ornament. Along x, its long edge on the floor and leaning back to the wall: y is across it, z out of it
  const L = 1.12, W = 0.6, sag = (x, y) => -0.045 * (1 - (x / 0.86) ** 2) * Math.sin((y / W) * Math.PI);
  for (const y of [0.028, W]) m.look('oak').rod(arc(12, (t) => [(t - 0.5) * 2 * L, y + 0.004 * Math.sin(t * 7 + y * 9), 0.003 * Math.sin(t * 11)]), (t) => 0.0255 - 0.006 * Math.max(0, Math.abs(t - 0.5) * 2 - 0.78) * 4.5, 12);
  for (const x of [-0.86, 0.86]) { m.look('old').stick([x, 0.0, 0], [x, W + 0.03, 0], 0.05, 0.034, 0.007); for (const y of [0.028, W]) { m.look('old').rod([[x, y, -0.12], [x, y, 0.045]], 0.017, 9); m.look('cord').rod(arc(46, (t) => { const a = t * T * 6; return [x + (t - 0.5) * 0.13, y + Math.cos(a) * 0.031, Math.sin(a) * 0.031]; }), 0.0048, 5); } }
  m.look('cord'); const n = 11, wrap = (x, y) => m.rod(arc(9, (t) => [x + (t - 0.5) * 0.014, y + Math.cos(t * T) * 0.03, Math.sin(t * T) * 0.03]), 0.0044, 5); for (let i = 0; i <= n; i++) { const x = -0.78 + (1.56 * i) / n; m.rod(arc(8, (t) => { const y = 0.028 + t * (W - 0.028); return [x, y, sag(x, y) + 0.004 * (i % 2 ? 1 : -1) * Math.cos(t * T * 2)]; }), 0.0046, 5); wrap(x, 0.028); wrap(x, W); }
  for (let j = 1; j <= 4; j++) { const y = 0.028 + (j * (W - 0.028)) / 5; m.rod(arc(33, (t) => { const x = (t - 0.5) * 1.72; return [x, y + 0.004 * Math.sin(x * 9 + j), sag(x, y) + 0.0075 * Math.cos(((x + 0.78) / 1.56) * n * Math.PI + (j % 2) * Math.PI)]; }), 0.0046, 5); }
  // a dark cloth thrown over the upper pole
  m.look('dark').skin((u, v) => { const x = 0.2 + (u - 0.5) * 0.62 + 0.03 * Math.sin(v * 5), s = v * 0.62 - 0.2, r = 0.031, f = 0.011 * Math.sin(u * 27 + v * 2) + 0.007 * Math.sin(u * 51 + 1); let y, z; if (s < 0) { y = W + s; z = -r - 0.004 + f * Math.min(1, -s * 9) * 0.4; } else if (s < r * Math.PI) { const a = s / r; y = W + Math.sin(a) * (r + 0.002); z = -Math.cos(a) * (r + 0.002); } else { const d = s - r * Math.PI; y = W - d * (0.98 + 0.06 * Math.sin(u * 4)); z = r + 0.004 + f * Math.min(1, d * 7) + 0.012 * Math.min(1, d * 5); } return [x, y, z]; }, 64, 34, 0.62, 0.62);
}
function bar(m) { // squared beam, worn round where hands and hooks hold it; along z, middle at 0
  m.look('old', SLOT.bar).bevelBox('timber', 0, [0, 0, 0], [0, 0, BAR.long / 2], [0, BAR.high / 2, 0], [BAR.thick / 2, 0, 0], 0.014); m.look('iron', SLOT.bar); for (const s of [-1, 1]) m.bevelBox('m', 0, [0, 0, s * (BAR.long / 2 - 0.09)], [BAR.thick / 2 + 0.004, 0, 0], [0, BAR.high / 2 + 0.004, 0], [0, 0, 0.022], 0.005);
}
function hooks(m, s) { // iron hooks nailed to one leaf. Hinge at 0, the leaf shut runs along -s z, its inner face at x = LEAF
  m.look('iron', s < 0 ? SLOT.left : SLOT.right); for (const q of BAR.hooks) { const z = -s * (HINGE[1] - q), f = LEAF, d = BAR.thick + 0.036, y = BAR.y - BAR.high / 2, B = (x, yy, a, b, c = 0.021) => m.bevelBox('m', 0, [x, yy, z], [a, 0, 0], [0, b, 0], [0, 0, c], 0.004); B(f + 0.006, y + 0.07, 0.007, 0.19); B(f + d / 2, y - 0.011, d / 2 + 0.006, 0.0085); B(f + d, y + 0.045, 0.0075, 0.062); for (const h of [-0.09, 0.2, 0.235]) m.lump([f + 0.014, y + h, z], 0.0115, h * 50 + q, 0.9); }
}

// All groups into one shape. pattern and slot of each corner stand in its attributes.
function gather(m) {
  const list = Object.entries(m.groups).map(([k, g]) => [k.split('~'), g]), n = list.reduce((s, [, g]) => s + g.nv, 0), ni = list.reduce((s, [, g]) => s + g.ni, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 4), K = new Float32Array(n * 4), G = new Float32Array(n), I = new Uint32Array(ni); let b = 0, c = 0;
  for (const [[, look, slot], g] of list) { const [t, rough, metal, kind, grade] = LOOKS[look], v = g.v; for (let i = 0; i < g.nv; i++) { const o = i * 9, j = b + i; P.set(v.subarray(o, o + 3), j * 3); N.set(v.subarray(o + 3, o + 6), j * 3); U.set(v.subarray(o + 6, o + 8), j * 2); C[j * 4] = t[0]; C[j * 4 + 1] = t[1]; C[j * 4 + 2] = t[2]; C[j * 4 + 3] = v[o + 8]; K[j * 4] = rough; K[j * 4 + 1] = metal; K[j * 4 + 2] = +slot; K[j * 4 + 3] = kind; G[j] = grade; } for (let i = 0; i < g.ni; i++) I[c + i] = g.i[i] + b; b += g.nv; c += g.ni; }
  const g = new THREE.BufferGeometry(), at = (name, a, w) => g.setAttribute(name, new THREE.BufferAttribute(a, w)); at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('tint', C, 4); at('kind', K, 4); at('grade', G, 1); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

function propsMaterial(ctx, rows, fire) {
  const table = uniformArray(rows, 'vec4'), m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), tint = attribute('tint', 'vec4'), kind = attribute('kind', 'vec4'), vN = varying(vec3(0, 1, 0), 'ipN'), vP = varying(vec3(0), 'ipP'); m.name = 'intro props';
  m.positionNode = Fn(() => { const s = int(kind.z.add(0.5)).mul(3), a = table.element(s).toVar(), b = table.element(s.add(1)).toVar(), c = table.element(s.add(2)).toVar(), p = vec4(positionGeometry, 1), n = attribute('normal', 'vec3'), w = vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)); normalLocal.assign(w); vN.assign(w); vP.assign(positionGeometry); return vec3(a.dot(p), b.dot(p), c.dot(p)); })();
  const is = (k) => step(kind.w.sub(k).abs(), 0.5), wood = is(1), cloth = is(2), ember = is(3), end = is(4), clay = is(5), hot = is(6), plain = is(0), at = uv(), N0 = vN.normalize().mul(faceDirection).toVar(), noise = (k, s = 0) => mx_noise_float(vP.mul(k).add(s));
  const big = noise(7).toVar(), mid = noise(31, 5).toVar(), fine = noise(150, 9).toVar(), near = smoothstep(4.5, 1.2, positionWorld.sub(cameraPosition).length());
  // wood: the board picture, once at its size and once finer; dark in its hollows, rubbed on top
  const tex = ctx.load('timber.jpg', true), nor = ctx.load('timber_n.jpg'), W = texture(tex, at.div(1.1)).rgb, w1 = W.dot(vec3(0.21, 0.72, 0.07)).div(0.29), w2 = texture(tex, at.div(0.47).add(0.37)).g.div(0.27), grain = mix(vec3(1), W.div(W.dot(vec3(0.33)).max(0.02)), 0.3).mul(w1.mul(0.62).add(w2.mul(0.5)).sub(0.08)).mul(big.mul(0.22).add(1));
  const R = vP.xz.length().toVar(), age = R.mul(620).add(noise(16).mul(7)).sin().mul(0.13).add(0.94), crack = smoothstep(0.1, 0.02, mx_noise_float(vP.xz.div(R.max(0.01)).mul(5.5)).abs()).mul(smoothstep(0.03, 0.14, R)).mul(0.55), log = age.mul(crack.oneMinus()).mul(mid.mul(0.25).add(0.95)).mul(fine.mul(0.2).add(1));
  const weave = at.x.mul(1150).sin().mul(at.y.mul(1150).sin()).mul(0.22).mul(smoothstep(1.7, 0.7, positionWorld.sub(cameraPosition).length())).add(1).mul(big.mul(0.3).add(1)).mul(mid.mul(0.2).add(1));
  const pot = vP.y.mul(760).add(big.mul(3)).sin().mul(0.035).add(1).mul(big.mul(0.3).add(0.98)).mul(fine.mul(0.16).add(1)), scale = smoothstep(0.05, 0.5, big.mul(0.7).add(mid.mul(0.6))), metal = mix(vec3(1), vec3(1.9, 1.05, 0.62), scale.mul(step(tint.r, 0.2)).mul(0.65)).mul(mid.mul(0.22).add(1)).mul(fine.mul(0.15).add(1));
  let c = tint.rgb.mul(vec3(1).mul(plain.add(hot).add(ember)).mul(metal).add(grain.mul(wood)).add(log.mul(end)).add(weave.mul(cloth)).add(pot.mul(clay)));
  const ash = smoothstep(0.15, 0.75, N0.y.add(mid.mul(0.7)).add(fine.mul(0.35))).mul(ember); c = mix(c, vec3(0.05, 0.045, 0.041).mul(fine.mul(0.5).add(0.85)), ash.mul(0.6)); // darker than ash is: the lamp that plays the fire hangs close above
  // relief: the picture of the boards for wood, small unevenness for the rest
  const q0 = positionWorld.dFdx(), q1 = positionWorld.dFdy(), s0 = at.dFdx(), s1 = at.dFdy(), p1 = q1.cross(N0), p0 = N0.cross(q0), Tn = p1.mul(s0.x).add(p0.mul(s1.x)), Bn = p1.mul(s0.y).add(p0.mul(s1.y)), k = Tn.dot(Tn).max(Bn.dot(Bn)).max(1e-20).inverseSqrt(), t = texture(nor, at.div(1.1)).xy.add(texture(nor, at.div(0.47).add(0.37)).xy).sub(1).mul(wood).mul(1.15);
  const forged = mx_noise_vec3(vP.mul(46)).mul(plain.add(hot)).mul(kind.y.mul(step(tint.r, 0.2)).mul(0.13).add(0.03)).add(mx_noise_vec3(vP.mul(260)).mul(near).mul(plain.add(ember).add(end).add(clay)).mul(0.07).mul(smoothstep(0.1, 0.4, kind.x))), n = N0.add(Tn.mul(k).mul(t.x)).add(Bn.mul(k).mul(t.y)).add(forged).normalize().toVar();
  const g = color(GRADE[0]).mul(step(attribute('grade', 'float'), 0.5)).add(color(GRADE[3]).mul(step(0.5, attribute('grade', 'float')))), rough = kind.x.add(mid.mul(0.1).mul(smoothstep(0.1, 0.4, kind.x))).add(scale.mul(0.16).mul(kind.y).mul(step(tint.r, 0.2))).clamp(0.03, 1), low = smoothstep(-0.04, 0.16, positionWorld.y.sub(FLOOR)).mul(0.45).add(0.55), open = tint.w.mul(mix(low, 1, step(0.5, kind.z)));
  m.colorNode = mix(c, g.mul(c.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82)).mul(open.mul(0.5).add(0.5)); m.roughnessNode = rough; m.metalnessNode = kind.y; m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();
  const L = softLight(ctx.light, 0.3, n).light, env = ctx.env ?? ctx.mats?.bronze?.envMap; let glow = m.colorNode.mul(L).div(Math.PI).mul(open).mul(kind.y.mul(0.6).oneMinus());
  const F = mix(vec3(0.04), m.colorNode, kind.y).mul(smoothstep(0.9, 0.2, rough)); if (env) glow = glow.add(pmremTexture(env, reflectVector, rough).rgb.dot(vec3(0.21, 0.72, 0.07)).mul(L.div(L.g.max(1e-3)).clamp(0, 1.6)).mul(F).mul(L.g.mul(1.2).clamp(0, 0.7))); // how bright from the sky, in the colour of the light down here
  // embers: bright where one looks down between them, dark and ashy on top; slow waves of heat run through them
  const wave = mx_noise_float(vec3(vP.xz.mul(9), fire.y.mul(0.35))).mul(0.5).add(0.62), deep = N0.y.mul(-0.75).add(0.62).add(mid.mul(0.55)).add(fine.mul(0.2)).clamp(0, 1), heat = deep.mul(wave).mul(ash.mul(0.6).oneMinus()).mul(smoothstep(0.27, 0.12, vP.xz.sub(vec2(PROP_SPOTS.brazier[0], PROP_SPOTS.brazier[2])).mul(vec2(1, 1.3)).length()).mul(0.75).add(0.25)).toVar();
  glow = glow.add(mix(vec3(0.55, 0.035, 0.004), vec3(1.5, 0.42, 0.07), heat).mul(heat.mul(heat)).mul(17).mul(ember).mul(fire.x)); const tip = smoothstep(0.17, 0.03, at.x).mul(hot); glow = glow.add(vec3(1.1, 0.13, 0.015).mul(tip.mul(tip)).mul(0.8).mul(fire.x)); m.emissiveNode = glow; return m;
}

// Soft dark under things, and the warm light that the walls throw about. Flat pieces a few millimetres off the stone.
class Cards { constructor() { this.p = []; this.u = []; this.c = []; } add(o, x, y, k) { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.p.push(...add(o, add(mul(x, i), mul(y, j)))); this.u.push(i, j); this.c.push(k); } } mesh(m, name) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('force', new THREE.Float32BufferAttribute(this.c, 1)); const o = new THREE.Mesh(g, m); o.name = m.name = name; o.castShadow = o.receiveShadow = false; return o; } }

export function makeProps(ctx) {
  const P = PROP_SPOTS, rows = Array.from({ length: SLOTS * 3 }, (_, i) => new THREE.Vector4(+(i % 3 === 0), +(i % 3 === 1), +(i % 3 === 2), 0)), fire = uniform(new THREE.Vector2(1, 0)), all = new THREE.Group(), meshes = []; all.name = 'intro props';
  const set = (i, c, s, x, y, z) => { rows[i * 3].set(c, 0, s, x); rows[i * 3 + 1].set(0, 1, 0, y); rows[i * 3 + 2].set(-s, 0, c, z); }; // turned about the upright line
  const shop = new Joiner(), put = (fn, at, yaw = 0, tilt = 0) => { const m = new Joiner(); fn(m); shop.sector = ''; shop.append(m, new THREE.Matrix4().makeTranslation(...at).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationX(tilt)).elements); };
  put(block, P.whet, 0.25); put(brazier, P.brazier, 0.06); put(bench, P.bench, 0.02); put(jug, P.jug, 2.5); put(stand, P.helm); put(bier, [P.bier[0], FLOOR, P.bier[2] - 0.03], Math.PI, -0.36); put(bar, [0, 0, 0]); put(sword, [0, 0, 0]); put((m) => hooks(m, -1), [0, 0, 0]); put((m) => hooks(m, 1), [0, 0, 0]);
  const main = new THREE.Mesh(gather(shop), propsMaterial(ctx, rows, fire)); main.name = 'intro props'; main.receiveShadow = true; main.castShadow = false; main.frustumCulled = false; meshes.push(main);
  const dark = new Cards(), warm = new Cards(), F = FLOOR + 0.004, flat = (q, x, z, k) => dark.add([q[0], F, q[2]], [x, 0, 0], [0, 0, z], k); flat(P.whet, 0.36, 0.33, 0.8); flat(P.brazier, 0.5, 0.4, 0.72); flat(P.bench, 0.78, 0.29, 0.62); flat(P.jug, 0.17, 0.17, 0.75); flat(P.helm, 0.46, 0.33, 0.62); flat(P.bier, 1.2, 0.3, 0.7); flat(P.shield, 0.42, 0.24, 0.7);
  const [bx, , bz] = P.brazier; warm.add([bx, F + 0.002, bz + 0.35], [1.7, 0, 0], [0, 0, 1.0], 0.5); warm.add([bx, 1.12, -WALL + 0.012], [1.35, 0, 0], [0, 1.0, 0], 1); // floor and the wall behind
  const u = uv(), force = attribute('force', 'float'), cloud = mx_noise_float(positionLocal.mul(3)).mul(0.2).add(0.95), off = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide };
  const shade = new THREE.MeshBasicNodeMaterial(off), light = new THREE.MeshBasicNodeMaterial({ ...off, blending: THREE.AdditiveBlending }), e = smoothstep(1, 0.25, u.x.abs()).mul(smoothstep(1, 0.2, u.y.abs())); shade.colorNode = vec3(0.004, 0.003, 0.002); shade.opacityNode = e.mul(force);
  light.colorNode = vec3(0); light.emissiveNode = vec3(1, 0.36, 0.09).mul(u.dot(u).mul(-3.2).exp().sub(0.041).max(0)).mul(smoothstep(1, 0.6, u.length())).mul(force).mul(cloud).mul(0.028).mul(fire.x);
  const under = dark.mesh(shade, 'intro props shade'), pool = warm.mesh(light, 'intro props warmth'); under.renderOrder = 1; pool.renderOrder = 2; meshes.push(under, pool); all.add(...meshes);

  // helmets and shield, from the lighter kit of the fighters
  const kit = [], helmets = []; let on = false, over = false; const show = () => { for (const m of meshes) m.visible = on; for (const g of helmets) g.traverse((m) => { if (m.isMesh) m.visible = on && g.userData.here; }); };
  const wear = async () => {
    const own = (o) => { const g = new THREE.Group(); o.updateMatrixWorld(true); const back = o.matrixWorld.clone().invert(); o.traverse((m) => { if (!m.isMesh) return; const c = new THREE.Mesh(m.geometry, m.material); c.name = m.name; Object.assign(c.userData, { sway: new THREE.Vector3(), swayAt: new THREE.Vector2(), swayTurn: 0 }); /* the horsehair asks for its lag */ c.receiveShadow = true; c.castShadow = false; c.matrixAutoUpdate = false; c.matrix.copy(back).multiply(m.matrixWorld); g.add(c); }); return g; };
    for (const [i, kind] of HELMETS.entries()) { const K = await loadKit(kind, undefined, '_lod'), o = K.root.userData.nodes.helmet, g = own(o); g.name = `helmet ${kind}`; g.userData.here = true; g.position.set(P.helm[0] + (i ? 0.24 : -0.24), FLOOR + HEAD, P.helm[2]); g.rotation.y = i ? 0.62 : 0.38; helmets.push(g); kit.push(g); }
    const K = await loadKit(SHIELD, undefined, '_lod'), o = K.root.userData.nodes.shield, g = own(o), grip = o.getObjectByName('grip_l'), M = grip.matrixWorld.clone().premultiply(o.matrixWorld.clone().invert()).invert().premultiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(0, 0, Math.SQRT1_2, Math.SQRT1_2))).premultiply(new THREE.Matrix4().makeRotationX(-22 * Math.PI / 180)); // as in src/hero.js: then it stands upright, its face towards +z
    const box = new THREE.Box3(), v = new THREE.Vector3(); for (const m of g.children) { m.matrix.premultiply(M); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrix)); } for (const m of g.children) m.matrix.premultiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -box.min.z));
    g.name = 'shield'; g.rotation.set(-0.2, 0.1, 0, 'YXZ'); g.position.set(P.shield[0], FLOOR + 0.004, P.shield[2]); helmets.push(g); g.userData.here = true; kit.push(g); all.add(...kit);
  };
  const ready = wear().catch((e) => console.warn('intro props: no helmets:', e.message)).then(() => ctx.warm?.(all)).then(() => { show(); }); // the shapes above show at once; compile makes hidden ones too

  // ---- the bar: 0 in its hooks, lifted, carried back, turned, 1 laid down in corridor IV
  const WAY = [[0, BAR.x, BAR.y, 0, 0], [0.2, BAR.x + 0.02, BAR.y + 0.2, 0, 0], [0.45, 45.5, 1.38, 0, 0.12], [0.8, 48.0, 1.3, 1.3, 1.2], [1, ...LIE]], pose = [0, 0, 0, 0], ends = [[0, 0, 0], [0, 0, 0]], last = { k: -1 };
  function lift(k) { k = Math.max(0, Math.min(1, k)); if (k === last.k) return ends; last.k = k; let i = 0; while (i < WAY.length - 2 && k > WAY[i + 1][0]) i++; const a = WAY[i], b = WAY[i + 1]; let t = (k - a[0]) / (b[0] - a[0]); t = i === 0 ? t * (2 - t) : t * t * (3 - 2 * t); for (let j = 0; j < 4; j++) pose[j] = lerp(a[j + 1], b[j + 1], t); const c = Math.cos(pose[3]), s = Math.sin(pose[3]); set(SLOT.bar, c, s, pose[0], pose[1], pose[2]); for (const [n, q] of [[0, -0.75], [1, 0.75]]) { ends[n][0] = pose[0] + s * q; ends[n][1] = pose[1] - BAR.high / 2; ends[n][2] = pose[2] + c * q; } return ends; }
  let swung = -1; const swing = (g) => { if (g === swung) return; swung = g; const w = Math.max(0, Math.min(1, g)) * Math.PI / 2; for (const s of [-1, 1]) set(s < 0 ? SLOT.left : SLOT.right, Math.cos(w), -s * Math.sin(w), HINGE[0], 0, s * HINGE[1]); };
  const blade = (here) => (here ? set(SLOT.blade, Math.cos(Math.PI + 0.37), Math.sin(Math.PI + 0.37), P.whet[0] + 0.21, FLOOR + 0.519, P.whet[2] - 0.061) : set(SLOT.blade, 1, 0, 0, -50, 0));
  // Three of the eight lamps that always move to the nearest flames come to the embers: no light more than before.
  const flames = [[bx, FLOOR + 0.92, bz + 0.16], [bx - 0.3, FLOOR + 1.25, bz + 0.1], [bx - 0.1, FLOOR + 1.3, bz + 0.35]], lamps = ctx.LAMPS, light_ = (yes) => { if (!lamps) return; for (const f of flames) { const i = lamps.indexOf(f); if (yes && i < 0) lamps.push(f); if (!yes && i >= 0) lamps.splice(i, 1); } };
  let clock = 0; lift(0); swing(0); blade(true); show(); ctx.scene?.add(all);
  return {
    spots: P, ready, mesh: main, group: all, triangles: main.geometry.index.count / 3, barEnds: ends, get barFree() { return last.k >= 0.62; }, // barEnds: where two hands go under it; barFree: the leaves may swing
    bar: lift, blade, helmet(i, here) { if (helmets[i]) { helmets[i].userData.here = here; show(); } },
    begin(q) { if (over) return; on = true; clock = 0; lift(q?.short ? 1 : 0); swing(q?.gate ?? 0); blade(true); light_(true); show(); },
    beat() {},
    update(dt, q) { if (!on) return; clock += dt; fire.value.set(1 + 0.07 * Math.sin(clock * 5.1) * Math.sin(clock * 1.7) + 0.05 * Math.sin(clock * 11.3 + 1), clock); if (q?.gate !== undefined) swing(q.gate); },
    end() { on = false; light_(false); show(); },
    dispose() { over = true; this.end(); all.removeFromParent(); },
  };
}
