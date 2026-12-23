// The yard of the gladiator school. It stands round the middle of the world in place of the amphitheatre, on the same sand, so that light, footprints,
// dust and the fence of a bout work there unchanged. While it is shown the building, the city and the people wait in a hidden group.
// The amphitheatre behind the west wall is a picture drawn once from the game's own model: tools/school/view.mjs.
// Evidence and guesses: docs/SCHOOL.md. Everything without another grade is S.
import * as THREE from 'three/webgpu';
import { float, mix, mrt, mx_noise_float, positionWorld, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Builder } from '../geom.js';
import { geometry } from '../mesh.js';
import { PART } from '../spec.js';
import { loadPicture } from '../assets.js';

export const COURT = { x0: -29, x1: 7, z0: -12, z1: 12 };
const POSTS = [{ x: -15, z: -6 }, { x: -15, z: 6 }], FOOT = 0.2963;          // m  a Roman foot
const POST = { high: 6 * FOOT, r: 0.095 };                                     // height R (Vegetius 1.11), thickness S
const DEEP = 3.5, STEP = 0.16, COLUMN = 3.55, BEAM = 0.4, UPPER = 7.3, BAYS = [12, 7]; // S  m  depth of the walk, its step, height of a column, of the beam on it, of the wall over the sand; bays along the long and the short sides
const WEST = 4.95;                                                             // S  m  the west side has one storey, so that the amphitheatre is seen over it
const VIEW = { wide: 1.12, low: 0.04, high: 0.86, full: 4, far: 58 };          // as in tools/school/view.mjs; far: metres from the middle of the yard to the picture
const ROOM = { wall: 0.8, brake: 2.5 };                                        // S  m, 1/s  how near a man comes to the columns, and how hard he is held back
const random = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- the building
function build(F, solid) {
  const b = new Builder(), R = random(4711), { x0, x1, z0, z1 } = COURT, S = PART.schoolYard, Q = PART.schoolCell, box = (mat, part, x, y, z, w, h, d) => b.box(mat, part, [x, F + y, z], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, d / 2]);
  // each side has its own frame: u along it, t outwards from the yard, y over the sand
  const sides = [
    { P: (u, t, y) => [u, F + y, z0 - t], n: [0, 0, 1], a: x0, z: x1, bays: BAYS[0], from: x0 - DEEP, to: x1, mitre: [0, 1], cut: [x0 - DEEP - 0.35, 0], high: UPPER },
    { P: (u, t, y) => [u, F + y, z1 + t], n: [0, 0, -1], a: x0, z: x1, bays: BAYS[0], from: x0 - DEEP, to: x1, mitre: [0, 1], cut: [x0 - DEEP - 0.35, 0], high: UPPER },
    { P: (u, t, y) => [x1 + t, F + y, u], n: [-1, 0, 0], a: z0, z: z1, bays: BAYS[1], from: z0 - 0.06, to: z1 + 0.06, back: DEEP, mitre: [1, 1], high: UPPER },
    { P: (u, t, y) => [x0 - t, F + y, u], n: [1, 0, 0], a: z0, z: z1, bays: BAYS[1], from: z0, to: z1, mitre: [0, 0], cut: [z0, z1], high: 0 },
  ];
  const rect = (s, mat, part, u0, u1, t, y0, y1, hint = s.n) => { if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return; b.quad(mat, part, s.P(u0, t, y0), s.P(u1, t, y0), s.P(u1, t, y1), s.P(u0, t, y1), hint, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]); };
  const lying = (s, mat, part, u0, u1, t0, t1, y, up) => b.quad(mat, part, s.P(u0, t0, y), s.P(u1, t0, y), s.P(u1, t1, y), s.P(u0, t1, y), [0, up, 0], [[u0, t0], [u1, t0], [u1, t1], [u0, t1]]);
  // a wall with openings, plaster above and a red foot below; holes: { u, w, y, h, deep }
  const wall = (s, u0, u1, t, y0, y1, holes, foot = 0) => {
    const face = (a, z, lo, hi) => { if (foot && lo < y0 + foot) { rect(s, 'schoolFoot', S, a, z, t, lo, Math.min(hi, y0 + foot)); lo = y0 + foot; } if (hi > lo) rect(s, 'schoolWall', S, a, z, t, lo, hi); }; let at = u0;
    for (const o of holes.toSorted((p, q) => p.u - q.u)) { const l = o.u - o.w / 2, r = o.u + o.w / 2, d = t + (o.deep ?? 0.2); face(at, l, y0, y1); face(l, r, y0, o.y); face(l, r, o.y + o.h, y1); at = r;
      const jamb = (u, sign) => b.quad('schoolWall', S, s.P(u, t, o.y), s.P(u, d, o.y), s.P(u, d, o.y + o.h), s.P(u, t, o.y + o.h), s.P(sign, 0, 0).map((v, i) => v - s.P(0, 0, 0)[i]), [[0, 0], [0.2, 0], [0.2, o.h], [0, o.h]]); jamb(l, 1); jamb(r, -1); lying(s, 'schoolWall', S, l, r, t, d, o.y + o.h, -1); lying(s, 'schoolStone', S, l, r, t, d, o.y, 1); }
    face(at, u1, y0, y1);
  };
  const plank = (s, mat, part, u, t, y, w, d, h) => { const c = s.P(u, t, y), e = s.P(u + w / 2, t, y), f = s.P(u, t + d / 2, y); b.box(mat, part, c, e.map((v, i) => v - c[i]), [0, h / 2, 0], f.map((v, i) => v - c[i])); };
  const door = (s, u, t, y, w, h) => { const n = Math.round(w / 0.24), k = w / n; for (let i = 0; i < n; i++) plank(s, 'timber', Q, u - w / 2 + k * (i + 0.5), t + 0.02 * (R() * 0.3), y + h / 2, k - 0.008, 0.05, h - 0.03); for (const q of [0.17, 0.5, 0.83]) plank(s, 'timber', Q, u, t - 0.04, y + h * q, w - 0.05, 0.035, 0.11); plank(s, 'iron', Q, u + w * 0.36, t - 0.07, y + h * 0.5, 0.03, 0.03, 0.16); };
  const frame = (s, u, t, y, w, h, k = 0.12) => { plank(s, 'timber', Q, u - w / 2 - k / 2, t, y + h / 2, k, 0.1, h); plank(s, 'timber', Q, u + w / 2 + k / 2, t, y + h / 2, k, 0.1, h); plank(s, 'timber', Q, u, t, y + h + k / 2, w + 2.6 * k, 0.12, k); };
  // Tuscan column without flutes, travertine: [radius, height]
  const column = (x, z, h) => { const r = 0.235, p = [[r * 1.36, 0.1], [r * 1.4, 0.13], [r * 1.42, 0.17], [r * 1.38, 0.21], [r * 1.24, 0.235], [r * 1.12, 0.245], [r * 1.12, 0.265], [r * 1.02, 0.3], [r, 0.36], [r * 0.99, h * 0.4], [r * 0.93, h * 0.68], [r * 0.85, h - 0.42], [r * 0.9, h - 0.38], [r * 0.93, h - 0.36], [r * 0.93, h - 0.34], [r * 0.86, h - 0.32], [r * 0.86, h - 0.22], [r * 0.95, h - 0.2], [r * 1.13, h - 0.15], [r * 1.22, h - 0.1]]; b.lathe('schoolStone', S, [x, F + STEP, z], p, 22); box('schoolStone', S, x, STEP + 0.05, z, r * 2.9, 0.1, r * 2.9); box('schoolStone', S, x, STEP + h - 0.05, z, r * 2.56, 0.1, r * 2.56); solid.push([x, z, r * 1.45]); };
  // tiles: flat ones as a sloping plane, and the round ones over their joints as real half pipes
  const roof = (s, t0, y0, t1, y1) => {
    const lim = (t, e) => (s.mitre[e] ? (e ? s.z + t : s.a - t) : s.cut[e]), A = s.P(lim(t0, 0), t0, y0), B = s.P(lim(t0, 1), t0, y0), C = s.P(lim(t1, 1), t1, y1), D = s.P(lim(t1, 0), t1, y1), l = Math.hypot(t1 - t0, y1 - y0); b.quad('schoolTile', PART.schoolRoof, A, B, C, D, [0, 1, 0], [[lim(t0, 0), 0], [lim(t0, 1), 0], [lim(t1, 1), l], [lim(t1, 0), l]]);
    rect(s, 'schoolTile', PART.schoolRoof, lim(t0, 0), lim(t0, 1), t0, y0 - 0.05, y0); b.quad('timber', PART.schoolRoof, ...[[0, t0], [1, t0], [1, 0.05], [0, 0.05]].map(([e, t]) => s.P(lim(t, e), t, y0 - 0.05 + ((y1 - y0) * (t - t0)) / (t1 - t0))), [0, -1, 0], [[0, 0], [30, 0], [30, 1], [0, 1]]);
    const dt = (t1 - t0) / l, dy = (y1 - y0) / l, up = (t, y) => [t - dy * 0, y]; void up; const lo = Math.min(lim(t0, 0), lim(t1, 0)), hi = Math.max(lim(t0, 1), lim(t1, 1)), r0 = 0.085;
    for (let u = lo + 0.24; u < hi - 0.1; u += 0.48) { let q0 = 0, q1 = l; if (s.mitre[0] && u < s.a - t0) q0 = Math.max(0, (s.a - u - t0) / dt); if (s.mitre[1] && u > s.z + t0) q0 = Math.max(q0, (u - s.z - t0) / dt); if (q0 > l - 0.2) continue;
      for (let q = q0; q < q1 - 0.05; q += 0.5) { const e = Math.min(q + 0.54, q1), n = 5, at = (w, a, r) => { const h = Math.sin(w) * r; return s.P(u + Math.cos(w) * r, t0 + dt * a - dy * h, y0 + dy * a + dt * h); }, nn = (w) => { const h = Math.sin(w), p = s.P(Math.cos(w), -dy * h, dt * h), o = s.P(0, 0, 0); return p.map((v, i) => v - o[i]); };
        for (let i = 0; i < n; i++) { const w0 = (Math.PI * i) / n, w1 = (Math.PI * (i + 1)) / n; b.quad('schoolTile', PART.schoolRoof, at(w0, q, r0 * 1.12), at(w1, q, r0 * 1.12), at(w1, e, r0 * 0.9), at(w0, e, r0 * 0.9), nn((w0 + w1) / 2), [[u + w0 * r0, q], [u + w1 * r0, q], [u + w1 * r0, e], [u + w0 * r0, e]], [nn(w0), nn(w1), nn(w1), nn(w0)]); if (q === 0) { const o = s.P(u, t0, y0 - 0.02); b.tri('schoolTile', PART.schoolRoof, o, at(w0, 0, r0 * 1.12), at(w1, 0, r0 * 1.12), s.n, [0, 0], [0.1, 0], [0, 0.1]); } } } }
  };
  for (const s of sides) {
    const n = s.bays, w = (s.z - s.a) / n, west = !s.high, gate = west ? s.a + w * 3.5 : null, mids = Array.from({ length: n }, (_, i) => s.a + w * (i + 0.5)), top = STEP + COLUMN;
    // floor, step, beam, ceiling
    lying(s, 'schoolFloor', S, s.from, s.to + (s.high && s.n[2] ? DEEP : 0), 0.3, DEEP, STEP, 1); lying(s, 'schoolStone', S, s.a - 0.35, s.z + 0.35, -0.35, 0.3, STEP, 1); rect(s, 'schoolStone', S, s.a - 0.35 + 0.7, s.z + 0.35 - 0.7, -0.35, -0.1, STEP);
    for (let i = 0; i < n; i++) plank(s, 'timber', S, s.a + w * (i + 0.5), 0, top + BEAM / 2, w - 0.012, 0.36, BEAM); lying(s, 'timber', S, s.from, s.to + (s.high && s.n[2] ? DEEP : 0), 0.15, DEEP, top + BEAM - 0.02, -1); for (let i = 0; i < n * 2; i++) plank(s, 'timber', S, s.a + (w * (i + 0.5)) / 2, DEEP / 2 + 0.1, top + BEAM - 0.13, 0.15, DEEP - 0.1, 0.2);
    if (s.n[2] || west) for (let i = s.n[2] ? 0 : 1; i <= n - (s.n[2] ? 0 : 1); i++) { const c = s.P(s.a + w * i, 0, 0); column(c[0], c[2], COLUMN); } else for (let i = 1; i < n; i++) { const c = s.P(s.a + w * i, 0, 0); column(c[0], c[2], COLUMN); }
    { const u0 = s.from - (s.back ?? 0) - 0.3, u1 = s.to + (s.high && s.n[2] ? DEEP : s.back ?? 0) + 0.3, t = DEEP + 0.75, y = west ? WEST : s.high; rect(s, 'schoolWall', Q, u0, u1, t, -0.1, y); lying(s, 'schoolWall', Q, u0, u1, DEEP + 0.02, t, west ? WEST - 0.02 : top + BEAM + 0.05, 1); } // the back of the rooms: without it the sun shines through every chink beside a door
    // the rooms behind
    const holes = [], y = STEP; mids.forEach((u, i) => { if (u === gate || Math.abs(u - gate) < 0.1) holes.push({ u, w: 2.7, y, h: 3.05, deep: 0.45, gate: true }); else holes.push({ u: u + (i % 2 ? 0.5 : -0.5), w: 0.94, y, h: 2.02, deep: 0.2 }, { u: u + (i % 2 ? -0.75 : 0.75), w: 0.42, y: 2.35, h: 0.5, deep: 0.3, slit: true }); });
    wall(s, s.from - (s.back ?? 0), s.to + (s.high && s.n[2] ? DEEP : s.back ?? 0), DEEP, STEP, west ? WEST : top + BEAM, holes, 1.3);
    for (const o of holes) if (o.gate) { rect(s, 'schoolDark', Q, o.u - o.w / 2, o.u + o.w / 2, DEEP + 0.449, o.y, o.y + o.h); for (const k of [-1, 1]) door(s, o.u + (k * o.w) / 4, DEEP + 0.4, o.y, o.w / 2 - 0.01, o.h); frame(s, o.u, DEEP - 0.02, o.y, o.w, o.h, 0.2); } else if (o.slit) { rect(s, 'schoolDark', Q, o.u - o.w / 2, o.u + o.w / 2, DEEP + 0.3, o.y, o.y + o.h); for (const k of [-0.1, 0.1]) plank(s, 'iron', Q, o.u + k, DEEP + 0.1, o.y + o.h / 2, 0.022, 0.022, o.h); } else { rect(s, 'schoolDark', Q, o.u - o.w / 2, o.u + o.w / 2, DEEP + 0.199, o.y, o.y + o.h); door(s, o.u, DEEP + 0.16, o.y, o.w, o.h); frame(s, o.u, DEEP, o.y, o.w, o.h); }
    if (west) { roof(s, -0.5, top + BEAM + 0.02, DEEP, WEST + 0.02); plank(s, 'schoolTile', PART.schoolRoof, (s.a + s.z) / 2, DEEP + 0.12, WEST + 0.08, s.z - s.a, 0.5, 0.12); continue; }
    // the storey above, with a small window in each bay
    const lo = top + BEAM, up = [], u0 = s.from, u1 = s.to; for (const u of mids) up.push({ u, w: 0.66, y: 5.25, h: 0.86, deep: 0.26, slit: true }); if (s.n[2]) up.push({ u: s.a - DEEP / 2, w: 0.5, y: 5.4, h: 0.6, deep: 0.26 }); wall(s, u0, u1 + (s.n[2] ? 0.07 : 0), 0.06, lo, s.high, up); rect(s, 'schoolFoot', S, u0, u1, 0.045, lo, lo + 0.14);
    for (const o of up) { rect(s, 'schoolDark', Q, o.u - o.w / 2, o.u + o.w / 2, 0.06 + o.deep, o.y, o.y + o.h); plank(s, 'schoolStone', S, o.u, 0.02, o.y - 0.04, o.w + 0.2, 0.2, 0.08); plank(s, 'timber', S, o.u, 0.06, o.y + o.h + 0.06, o.w + 0.3, 0.09, 0.12); if (R() < 0.62) for (const k of [-1, 1]) if (R() < 0.8) { const open = R() < 0.5; if (open) plank(s, 'timber', S, o.u + k * (o.w * 0.75 + 0.02), 0.03, o.y + o.h / 2, o.w / 2, 0.035, o.h); else plank(s, 'timber', S, o.u + k * o.w * 0.25, 0.12, o.y + o.h / 2, o.w / 2 - 0.01, 0.035, o.h); } }
    roof(s, -0.55, s.high - 0.02, DEEP + 0.4, s.high + 1.55); for (let u = u0 + 0.3; u < u1; u += 0.6) plank(s, 'timber', PART.schoolRoof, u, -0.22, s.high - 0.02, 0.09, 0.6, 0.11);
    if (s.n[2]) { const g = (t, yy) => s.P(s.from, t, yy), end = (mat, a, c) => b.quad(mat, S, g(-0.1, a), g(DEEP, a), g(DEEP, c), g(-0.1, c), [1, 0, 0], [[0, a], [3.6, a], [3.6, c], [0, c]]); end('schoolFoot', STEP, STEP + 1.3); end('schoolWall', STEP + 1.3, lo); b.quad('schoolWall', S, g(0.06, lo - 0.3), g(DEEP + 0.4, lo - 0.3), g(DEEP + 0.4, s.high + 1.5), g(0.06, s.high + 0.1), [-1, 0, 0], [[0, 0], [4, 0], [4, 4], [0, 3]]); }
  }
  // ---- what stands in the yard
  for (const p of POSTS) { const q = []; for (let i = 0; i <= 14; i++) { const h = (POST.high * i) / 14, worn = Math.exp(-(((h - 1.15) / 0.24) ** 2)) * 0.012 + Math.exp(-(((h - 0.45) / 0.15) ** 2)) * 0.006; q.push([POST.r - worn + (i % 3) * 0.0016, h - (i ? 0 : 0.4)]); } b.lathe('schoolPost', PART.schoolPost, [p.x, F, p.z], [...q, [POST.r - 0.02, POST.high + 0.012], [0.0005, POST.high + 0.018]], 18); for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.2, c = Math.cos(a), t = Math.sin(a), r = POST.r + 0.055; b.box('schoolStone', PART.schoolPost, [p.x + c * r, F - 0.005, p.z + t * r], [c * 0.05, 0, t * 0.05], [0, 0.035 + R() * 0.02, 0], [-t * 0.065, 0, c * 0.065]); } solid.push([p.x, p.z, POST.r + 0.3]); }
  // S  wooden swords: blade, guard, grip, knob. o: lower end, d: direction upwards, f: across the flat
  const sword = (o, d, f) => { const g = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], part = PART.schoolArms, put = (at, l, w, k) => b.box('schoolPost', part, o.map((v, i) => v + d[i] * at), d.map((v) => (v * l) / 2), f.map((v) => (v * w) / 2), g.map((v) => (v * k) / 2)); put(0.24, 0.46, 0.055, 0.018); put(0.49, 0.045, 0.1, 0.045); put(0.56, 0.11, 0.032, 0.032); put(0.635, 0.05, 0.06, 0.05); };
  // S  wicker shield: bent across, w and h in metres. o: middle, n: outwards, bend: depth
  const shield = (o, n, w, h, bend, lean = 0) => { const l = Math.hypot(n[0], n[2]), nx = n[0] / l, nz = n[2] / l, ax = [nz, 0, -nx], N = [nx * Math.cos(lean), Math.sin(lean), nz * Math.cos(lean)], U = [-nx * Math.sin(lean), Math.cos(lean), -nz * Math.sin(lean)], K = 10, at = (i, j, e = 0) => { const u = (i / K) * 2 - 1, d = -bend * u * u + e; return [0, 1, 2].map((c) => o[c] + ax[c] * u * w * 0.5 + U[c] * j * h * 0.5 + N[c] * d); }; for (let i = 0; i < K; i++) for (const [e, sg] of [[0, 1], [-0.025, -1]]) b.quad('schoolWicker', PART.schoolArms, at(i, -1, e), at(i + 1, -1, e), at(i + 1, 1, e), at(i, 1, e), N.map((v) => v * sg), [[(i / K) * w, 0], [((i + 1) / K) * w, 0], [((i + 1) / K) * w, h], [(i / K) * w, h]]);
    for (const j of [-1, 1]) for (let i = 0; i < K; i++) { const p = at(i, j, -0.012), q = at(i + 1, j, -0.012), c = p.map((v, k) => (v + q[k]) / 2); b.box('schoolPost', PART.schoolArms, c, q.map((v, k) => (v - p[k]) / 2), U.map((v) => v * 0.02), N.map((v) => v * 0.022)); } for (const i of [0, K]) { const p = at(i, 0, -0.012); b.box('schoolPost', PART.schoolArms, p, ax.map((v) => v * 0.02), U.map((v) => (v * h) / 2), N.map((v) => v * 0.022)); } };
  { // the rack, before the columns of the north side, where the sun falls
    const x = -3.5, z = z0 + 0.95, L = 3; for (const k of [-L / 2, 0, L / 2]) { box('timber', PART.schoolArms, x + k, 0.62, z, 0.09, 1.3, 0.09); box('timber', PART.schoolArms, x + k, 0.05, z + 0.12, 0.1, 0.1, 0.75); } box('timber', PART.schoolArms, x, 1.2, z + 0.02, L + 0.2, 0.09, 0.07); box('timber', PART.schoolArms, x, 0.32, z + 0.09, L + 0.2, 0.07, 0.12);
    for (let i = 0; i < 7; i++) { const a = 0.05 * (R() - 0.5); sword([x - 1.35 + i * 0.2, F + 1.03 - 0.62 + 0.0, z + 0.17], [a, 0.985, -0.17], [1, 0, 0]); } shield([x + 0.45, F + 0.88, z + 0.24], [0, 0, 1], 0.62, 1.02, 0.1, 0.12); shield([x + 1.12, F + 0.72, z + 0.22], [0, 0, 1], 0.52, 0.56, 0.05, 0.14); shield([x + 1.86, F + 0.56, z + 0.12], [0.35, 0, 1], 0.64, 1.02, 0.1, 0.2); solid.push([x - 1, z, 0.65], [x, z, 0.65], [x + 1, z, 0.65], [x + 1.9, z, 0.6]);
  }
  const bench = (x, z, l, along = true) => { const w = 0.34; box('timber', S, x, 0.44, z, along ? l : w, 0.055, along ? w : l); for (const k of [-0.38, 0.38]) box('timber', S, x + (along ? k * l : 0), 0.21, z + (along ? 0 : k * l), along ? 0.07 : w - 0.04, 0.42, along ? w - 0.04 : 0.07); for (const k of [-0.33, 0, 0.33]) solid.push([x + (along ? k * l : 0), z + (along ? 0 : k * l), 0.36]); };
  bench(-11, z0 + 0.85, 2.1); bench(-19, z0 + 0.85, 2.1); bench(-9.5, z1 - 0.85, 2.1); bench(x1 - 0.85, 3.4, 1.9, false);
  const jar = (x, z, k = 1, y = 0) => { const p = [[0.1, 0], [0.13, 0.01], [0.2, 0.12], [0.27, 0.3], [0.285, 0.42], [0.25, 0.56], [0.17, 0.66], [0.115, 0.71], [0.11, 0.76], [0.15, 0.8], [0.155, 0.83], [0.12, 0.83], [0.1, 0.72]].map((q) => q.map((v) => v * k)), c = []; p.forEach((q, i) => { const a = p[i - 1] ?? q, d = p[i + 1] ?? q, e = p[i + 2] ?? d; for (let n = 0; n < (i < p.length - 1 ? 4 : 1); n++) { const t = n / 4; c.push([0, 1].map((j) => 0.5 * (2 * q[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * q[j] + 4 * d[j] - e[j]) * t * t + (3 * q[j] - a[j] - 3 * d[j] + e[j]) * t ** 3))); } }); b.lathe('clay', S, [x, F + y, z], c, 24); solid.push([x, z, 0.3 * k + 0.05]); };
  const bucket = (x, z) => { b.lathe('timber', S, [x, F, z], [[0.001, 0.02], [0.13, 0.02], [0.13, 0], [0.165, 0.29], [0.15, 0.29], [0.122, 0.04]], 16); b.lathe('iron', S, [x, F, z], [[0.139, 0.06], [0.142, 0.085]], 16); b.lathe('iron', S, [x, F, z], [[0.16, 0.22], [0.163, 0.245]], 16); b.lathe('schoolWater', S, [x, F, z], [[0.152, 0.23], [0.001, 0.231]], 16); solid.push([x, z, 0.22]); };
  jar(-13.2, z0 + 0.7, 1.05); jar(-13.85, z0 + 0.62, 0.8); jar(-7.2, z1 - 0.7, 1); bucket(-12.55, z0 + 1.0); bucket(-7.9, z1 - 0.95); jar(x1 - 0.75, 5.2, 1.1); bucket(x1 - 1.0, 5.85); jar(-22, z1 + 1.2, 1.1, STEP); jar(-21.3, z1 + 1.5, 0.9, STEP);
  // S  a sail over the north east corner, for shade
  { const X0 = -0.6, X1 = 5.6, Z0 = z0 + 0.25, Z1 = z0 + 4.6, nx = 14, nz = 10, y = (u, v) => 3.42 - 0.75 * v - 0.55 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) - 0.05 * Math.sin(u * 21) * v * (1 - v), p = (i, j) => { const u = i / nx, v = j / nz; return [X0 + (X1 - X0) * u, F + y(u, v), Z0 + (Z1 - Z0) * v + 0.25 * Math.sin(Math.PI * u) * (v - 0.5) * -1]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.quad('schoolCloth', S, p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), [0, 1, 0], [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => [u * 0.44, v * 0.43]));
    for (const x of [X0, X1]) { b.lathe('schoolPost', S, [x, F, Z1 + 0.05], [[0.045, -0.2], [0.04, 2.85], [0.001, 2.87]], 10); const a = [x, F + 2.75, Z1 + 0.05], c = [x + (x === X0 ? -0.5 : 0.35), F, Z1 + 1.5], d = c.map((v, i) => v - a[i]), l = Math.hypot(...d), e = d.map((v) => v / 2), k = 0.008; b.box('schoolPost', S, a.map((v, i) => (v + c[i]) / 2), e, [k, 0, 0], [0, (-k * d[2]) / l, (k * d[1]) / l]); solid.push([x, Z1 + 0.05, 0.3], [c[0], c[2], 0.25], [(a[0] + c[0]) / 2, (a[2] + c[2]) / 2, 0.25]); } }
  { // S  a rake against a column, and a heap of things for the sand
    const c = [-23, F, z1 - 0.45]; b.box('schoolPost', S, [c[0], F + 0.95, c[2]], [0.017, 0, 0], [0, 0.95, 0.12], [0, -0.002, 0.017]); b.box('schoolPost', S, [c[0], F + 1.92, c[2] + 0.12], [0.3, 0, 0], [0, 0.025, 0], [0, 0, 0.025]); for (let i = -5; i <= 5; i++) b.box('schoolPost', S, [c[0] + i * 0.055, F + 1.92, c[2] + 0.05], [0.007, 0, 0], [0, 0.007, 0], [0, 0, 0.055]); solid.push([c[0], c[2], 0.3]); }
  return b;
}
// How open a place is to the sky, 0..1: the walk is dark at the back and under its ceiling
function open(x, y, z, down) { const t = Math.max(COURT.x0 - x, x - COURT.x1, COURT.z0 - z, z - COURT.z1); if (t <= 0.02) return 1; if (y > STEP + COLUMN + BEAM + 0.01 && (x > COURT.x0 || Math.abs(z) > COURT.z1)) return 0.92; const k = Math.min(1, t / DEEP), under = down ? 0.16 : 0; return 1 - 0.38 * k - under; } // the same at every height, or the pieces of a wall would show

// ---- materials: those of the building where there are any, plain ones on the test stage
function stuff(ctx) {
  const { mats } = ctx, made = {}, own = (name, colour, rough = 0.9, o = {}) => { const m = new THREE.MeshStandardNodeMaterial({ roughness: rough, side: THREE.DoubleSide }); m.name = name; m.colorNode = colour; ctx.addSoftLight(m, o.shade === false ? colour : colour.mul(shade)); return m; }, shade = new THREE.AttributeNode('shade', 'float'), p = positionWorld, n = mx_noise_float(p.mul(2.3)).mul(0.5).add(mx_noise_float(p.mul(11)).mul(0.25)).toVar();
  const plain = { schoolStone: [0.56, 0.49, 0.38], schoolWall: [0.62, 0.53, 0.39], schoolFoot: [0.33, 0.085, 0.05], schoolFloor: [0.34, 0.24, 0.16], timber: [0.2, 0.125, 0.075], schoolTile: [0.4, 0.19, 0.11], iron: [0.07, 0.065, 0.06], clay: [0.43, 0.24, 0.14] };
  const like = { schoolStone: { tex: 'travertine', detail: 0.6, bump: 0.45, rough: 0.8, tint: '#e2dac9', fade: 0.65, vary: 0.16, weather: 0.5 }, schoolWall: { tex: 'plaster', world: true, detail: 0.5, rough: 0.88, tint: '#eadbbd', vary: 0.22, weather: 0.9, foot: 1 }, schoolFoot: { tex: 'plaster', world: true, detail: 0.5, rough: 0.86, tint: '#96402c', vary: 0.28, weather: 0.6 }, schoolFloor: { tex: 'herringbone', size: 1.3, rough: 0.9, turn: Math.PI / 4, tint: '#f0dcc0', vary: 0.2, fade: 0.5 }, schoolTile: { tex: 'plaster', detail: 0.5, rough: 0.9, tint: '#a87860', vary: 0.55, weather: 1 } };
  return (name) => (made[name] ??= (() => {
    if (name === 'schoolWicker') { const q = uv().mul(vec2(1 / 0.045, 1 / 0.013)), row = q.y.floor(), over = q.x.add(row.mod(2)).mul(Math.PI).sin(), round = q.y.fract().sub(0.5).mul(2).abs().pow(2).oneMinus(), k = round.mul(0.7).add(0.3).mul(over.mul(0.33).add(0.72)); return own(name, vec3(0.44, 0.29, 0.14).mul(k).mul(mx_noise_float(vec3(row.mul(0.7), q.x.mul(0.13), 1)).mul(0.35).add(1)), 0.85); }
    if (name === 'schoolPost') { const g = mx_noise_float(p.mul(vec3(46, 3.2, 46))).mul(0.5).add(mx_noise_float(p.mul(vec3(130, 9, 130))).mul(0.3)), cut = smoothstep(0.42, 0.6, mx_noise_float(p.mul(vec3(9, 38, 9)))).mul(smoothstep(0.2, 0.5, p.y.sub(ctx.arena?.sand ?? 0))).mul(smoothstep(1.85, 1.5, p.y.sub(ctx.arena?.sand ?? 0))); return own(name, mix(vec3(0.29, 0.2, 0.125).mul(g.mul(0.55).add(1)), vec3(0.47, 0.33, 0.19), cut.mul(0.7)), 0.86); }
    if (name === 'schoolCloth') return own(name, vec3(0.6, 0.53, 0.4).mul(uv().x.mul(2.3).fract().sub(0.5).abs().sub(0.485).step(0).mul(0.0).add(1)).mul(n.mul(0.14).add(1)).mul(uv().x.mul(0.72).fract().sub(0.5).abs().smoothstep(0.497, 0.489).mul(0.22).add(0.78)), 1);
    if (name === 'schoolDark') return own(name, vec3(0.012, 0.01, 0.008), 1); if (name === 'schoolWater') return own(name, vec3(0.03, 0.04, 0.035), 0.08);
    if (mats[name]) return mats[name]; if (mats.make && like[name]) return mats.make(name, like[name]) ?? mats[name];
    const m = own(name, vec3(...(plain[name] ?? [0.5, 0.4, 0.3])).mul(n.mul(0.22).add(1)), name === 'iron' ? 0.6 : 0.9); return m;
  })());
}
// The amphitheatre and the roofs round it: one picture, light in the upper two thirds, what is not sky in the lower third.
async function view(F, plain) {
  const t = loadPicture('assets/school_view.jpg'); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; await t.ready; if (!t.image) return null; const { wide, low, high, full, far } = VIEW, g = new THREE.PlaneGeometry(2 * wide * far, (low + high) * far), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), q = uv(), c = texture(t, vec2(q.x, q.y.clamp(0.004, 0.996).mul(2 / 3).add(1 / 3))).rgb, a = texture(t, vec2(q.x, q.y.clamp(0.004, 0.99).div(3))).r;
  m.colorNode = c.mul(c).mul(full); m.opacityNode = a.mul(smoothstep(0, 0.05, q.x)).mul(smoothstep(1, 0.95, q.x)); if (!plain) m.mrtNode = mrt({ share: vec4(0) }); /* see leave() in post.js */ const o = new THREE.Mesh(g, m); o.name = 'school view'; o.rotation.y = Math.PI / 2; o.position.set((COURT.x0 + COURT.x1) / 2 - far, F + 1.7 + ((high - low) / 2) * far, 0); o.renderOrder = -5; o.updateMatrix(); o.matrixAutoUpdate = false; return o;
}

const KEEP = /^(sky|arena games|school|fight|gore|blood)/;                      // what stays when the building goes. What is added to the scene later stays as well
export async function makePlace(ctx) {
  const { scene } = ctx, F = ctx.arena?.sand ?? 0, solid = [], b = build(F, solid), group = new THREE.Group(), use = stuff(ctx); group.name = 'school'; group.visible = false;
  for (const [k, g] of Object.entries(b.groups)) { const q = geometry(g), P = q.attributes.position.array, S = q.attributes.shade.array, N = q.attributes.normal.array; for (let i = 0; i < S.length; i++) S[i] *= open(P[i * 3], P[i * 3 + 1] - F, P[i * 3 + 2], N[i * 3 + 1] < -0.5); const m = new THREE.Mesh(q, use(k)); m.name = k; m.castShadow = k !== 'schoolDark'; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  const far = await view(F, !!ctx.params?.has?.('plain')); if (far) group.add(far); scene.add(group); await ctx.warm?.(group);

  let on = false, was = null; const rest = new THREE.Group(); rest.name = 'behind the school'; rest.visible = false; rest.matrixAutoUpdate = false;
  const lit = (o) => { let l = false; o.traverse((q) => { l ||= q.isLight || q.isCamera; }); return l; }, yard = (o) => { if (o.name !== 'sand' || !o.isMesh) return false; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere, c = s.center; return Math.abs(c.y - F) < 1.5 && (c.x / 44) ** 2 + (c.z / 27) ** 2 < 1; };
  // the musicians, the organ and the lift belong to the amphitheatre
  function games(hide) {
    const A = ctx.arena, all = scene.getObjectByName('arena games'); if (!A || !all || !A.band) return;
    if (hide) {
      const known = new Set(A.games.men), band = A.actors.filter((a) => !known.has(a.man) && a.man.shown).map((a) => a.man); for (const m of band) m.shown = false;
      const lift = A.scenery, props = A.props?.mesh, shafts = all.children.filter((c) => c.isMesh && c.visible && c.name === 'arena shaft'), holes = A.games.holes.filter((h) => h.r === 1.1), sceneryUpdate = lift?.update; if (lift) lift.update = () => {}; for (const h of holes) A.games.holes.splice(A.games.holes.indexOf(h), 1); const p = props?.visible; if (props) props.visible = false; for (const s of shafts) s.visible = false;
      was.games = () => { for (const m of band) m.shown = true; if (lift) lift.update = sceneryUpdate; A.games.holes.push(...holes); if (props) props.visible = p; for (const s of shafts) s.visible = true; };
    } else was.games?.();
  }
  function show(to) {
    if (to === on) return; on = to;
    if (on) {
      was = { order: scene.children.slice(), awning: ctx.awningOn.value, games: null }; for (const o of was.order) if (!KEEP.test(o.name) && !lit(o) && !yard(o) && !(ctx.stage && o.name !== 'stage')) rest.add(o); scene.add(rest); games(true);
      ctx.awningOn.value = 0; ctx.light.show?.(false); group.visible = true;
    } else {
      games(false); group.visible = false; scene.remove(rest); const late = scene.children.filter((o) => !was.order.includes(o)), back = was.order.filter((o) => o.parent === scene || o.parent === rest); for (const o of rest.children.slice()) scene.add(o); scene.children.length = 0; scene.children.push(...back, ...late); // the old order
      ctx.awningOn.value = was.awning; ctx.light.show?.(was.awning > 0.5); was = null;
    }
    ctx.redrawShadows?.();
  }
  // keeps a man in the yard and out of what stands there; call it after his wish is known, as Bout.fence
  function block(m) {
    const near = (gap, x, z, room) => { if (gap > room + 1.2) return; if (m.act?.clip?.path && gap < room + 0.2) m.cancel?.(0.12); const out = m.wantX * x + m.wantZ * z, least = (room - gap) * ROOM.brake; if (out >= least) return; m.wantX += x * (least - out); m.wantZ += z * (least - out); m.accel = Math.max(m.accel ?? 0, 14); };
    for (const [px, pz, r] of solid) { const x = m.x - px, z = m.z - pz, l = Math.hypot(x, z) || 0.01; if (l < r + 1.6) near(l, x / l, z / l, r + 0.22); }
    near(m.x - COURT.x0, 1, 0, ROOM.wall); near(COURT.x1 - m.x, -1, 0, ROOM.wall); near(m.z - COURT.z0, 0, 1, ROOM.wall); near(COURT.z1 - m.z, 0, -1, ROOM.wall); // last, so that no bench pushes him through a wall
  }
  return { group, show, posts: POSTS.map((p) => ({ ...p })), court: { ...COURT }, block };
}
