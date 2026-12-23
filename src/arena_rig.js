// Puts one body into a pose, sixty times a second, without making garbage. Same bones and axes as people_clips.js
// (x to the figure's left, y up, z forward; metres and degrees), but the weapon has its own direction, a shield keeps
// its own angle, and the feet are given as places on the sand, so they cannot slide.
import { BONES, PARENT, Rig, CLIPS } from './people_clips.js';

const N = BONES.length, RAD = Math.PI / 180, ID = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const WEAPON = N, SHIELD = N + 1, COUNT = N + 2; // two more bones: things that can leave the hand
const F = (n) => new Float64Array(n);

// ---- matrices in place: a, b and out are arrays with an offset
function mul(o, p, a, i, b, j) {
  for (let r = 0; r < 9; r += 3) { const x = a[i + r], y = a[i + r + 1], z = a[i + r + 2]; o[p + r] = x * b[j] + y * b[j + 3] + z * b[j + 6]; o[p + r + 1] = x * b[j + 1] + y * b[j + 4] + z * b[j + 7]; o[p + r + 2] = x * b[j + 2] + y * b[j + 5] + z * b[j + 8]; }
}
const rx = (m, i, x, y, z) => m[i] * x + m[i + 1] * y + m[i + 2] * z;
function euler(o, p, ax, ay, az) { // turn round y, then x, then z, as in people_clips.js
  const a = Math.cos(ax * RAD), b = Math.sin(ax * RAD), c = Math.cos(ay * RAD), d = Math.sin(ay * RAD), e = Math.cos(az * RAD), f = Math.sin(az * RAD);
  o[p] = c * e + d * b * f; o[p + 1] = -c * f + d * b * e; o[p + 2] = d * a; o[p + 3] = a * f; o[p + 4] = a * e; o[p + 5] = -b; o[p + 6] = -d * e + c * b * f; o[p + 7] = d * f + c * b * e; o[p + 8] = c * a;
}
function turn(o, p, x, y, z, deg) { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), t = 1 - c; o[p] = t * x * x + c; o[p + 1] = t * x * y - s * z; o[p + 2] = t * x * z + s * y; o[p + 3] = t * x * y + s * z; o[p + 4] = t * y * y + c; o[p + 5] = t * y * z - s * x; o[p + 6] = t * x * z - s * y; o[p + 7] = t * y * z + s * x; o[p + 8] = t * z * z + c; }
function basis(o, p, dx, dy, dz, nx, ny, nz, flip = false) { // columns: along, across, normal; flip gives the transpose
  let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let k = nx * dx + ny * dy + nz * dz; nx -= dx * k; ny -= dy * k; nz -= dz * k; l = Math.hypot(nx, ny, nz);
  if (l < 1e-6) { nx = Math.abs(dy) < 0.9 ? 0 : 1; ny = Math.abs(dy) < 0.9 ? 1 : 0; nz = 0; k = nx * dx + ny * dy; nx -= dx * k; ny -= dy * k; nz -= dz * k; l = Math.hypot(nx, ny, nz); } nx /= l; ny /= l; nz /= l;
  const bx = ny * dz - nz * dy, by = nz * dx - nx * dz, bz = nx * dy - ny * dx;
  if (flip) { o[p] = dx; o[p + 1] = dy; o[p + 2] = dz; o[p + 3] = bx; o[p + 4] = by; o[p + 5] = bz; o[p + 6] = nx; o[p + 7] = ny; o[p + 8] = nz; } else { o[p] = dx; o[p + 1] = bx; o[p + 2] = nx; o[p + 3] = dy; o[p + 4] = by; o[p + 5] = ny; o[p + 6] = dz; o[p + 7] = bz; o[p + 8] = nz; }
}
export function tidy(m, i) { basis(m, i, m[i], m[i + 3], m[i + 6], m[i + 2], m[i + 5], m[i + 8]); } // makes a mixed matrix a rotation again
const T1 = F(9), T2 = F(9), T3 = F(9), B1 = F(9), E3 = F(3), W3 = F(3), N3 = F(3), G3 = F(3);
function bend(ax, ay, az, tx, ty, tz, u, l, px, py, pz) { // two bones: joint in E3, end in W3, normal of their plane in N3
  let dx = tx - ax, dy = ty - ay, dz = tz - az; const D = Math.hypot(dx, dy, dz) || 1e-6, c = Math.min((u + l) * 0.998, Math.max(Math.abs(u - l) + 0.03, D)); dx /= D; dy /= D; dz /= D;
  const x = (u * u - l * l + c * c) / (2 * c), h = Math.sqrt(Math.max(1e-6, u * u - x * x)), k = px * dx + py * dy + pz * dz; let qx = px - dx * k, qy = py - dy * k, qz = pz - dz * k; const q = Math.hypot(qx, qy, qz) || 1; qx /= q; qy /= q; qz /= q;
  E3[0] = ax + dx * x + qx * h; E3[1] = ay + dy * x + qy * h; E3[2] = az + dz * x + qz * h; W3[0] = ax + dx * c; W3[1] = ay + dy * c; W3[2] = az + dz * c;
  const ex = E3[0] - ax, ey = E3[1] - ay, ez = E3[2] - az, fx = W3[0] - E3[0], fy = W3[1] - E3[1], fz = W3[2] - E3[2]; N3[0] = ey * fz - ez * fy; N3[1] = ez * fx - ex * fz; N3[2] = ex * fy - ey * fx;
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// Finds the sword and the shield in the triangles of a figure. d: { pos, skin, index, verts } as people.js reads it.
// Gives back the corners with their own bones, and where grip, point and face are at rest.
export function findGear(d, joints) {
  const S = 2.6 / 32767, P = (i) => [d.pos[i * 8] * S, d.pos[i * 8 + 1] * S, d.pos[i * 8 + 2] * S], n = d.verts, up = new Int32Array(n).map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const only = (i, b) => d.skin[i * 12] === b && d.skin[i * 12 + 4] > 250 && d.skin[i * 12 + 8] === 4, seen = new Map();
  for (let i = 0; i < n; i++) { const k = `${d.pos[i * 8] >> 2},${d.pos[i * 8 + 1] >> 2},${d.pos[i * 8 + 2] >> 2},${d.skin[i * 12]}`; if (seen.has(k)) up[root(i)] = root(seen.get(k)); else seen.set(k, i); }
  for (let t = 0; t < d.index.length; t += 3) { const a = root(d.index[t]), b = root(d.index[t + 1]), c = root(d.index[t + 2]); up[a] = b; up[root(c)] = root(b); }
  const J = (b) => joints[ID[b]], skin = d.skin.slice(), out = { skin, weapon: null, shield: null }, parts = (b) => { const m = new Map(); for (let i = 0; i < n; i++) if (only(i, b)) { const r = root(i); if (!m.has(r)) m.set(r, []); m.get(r).push(i); } return [...m.values()]; };
  // weapon: the longest piece in the right hand gives the axis, other pieces close to that axis belong to it
  const hand = J('hand_r'), pieces = parts(ID.hand_r); let far = 0, tip = null; for (const l of pieces) for (const i of l) { const p = P(i), q = Math.hypot(...sub(p, hand)); if (q > far) { far = q; tip = p; } }
  if (far > 0.25) {
    let end = tip, best = 0; for (const l of pieces) for (const i of l) { const p = P(i), q = Math.hypot(...sub(p, tip)); if (q > best) { best = q; end = p; } } const ax = norm(sub(tip, end)), list = [];
    for (const l of pieces) { let m = 0; for (const i of l) { const v = sub(P(i), end), k = dot(v, ax); m += Math.hypot(...sub(v, ax.map((x) => x * k))); } if (m / l.length < 0.045 || l.some((i) => Math.hypot(...sub(P(i), hand)) > 0.3)) list.push(...l); }
    let s = [0, 0, 0], k = 0; const mid = J('middle_01_r'); for (const i of list) { const p = P(i); if (Math.hypot(...sub(p, mid)) < 0.09) { s = s.map((v, j) => v + p[j]); k++; } } const grip = k ? s.map((v) => v / k) : mid, aim = norm(sub(tip, grip)); for (const i of list) skin[i * 12] = WEAPON;
    out.weapon = { grip, tip, axis: aim, length: Math.hypot(...sub(tip, grip)), back: Math.hypot(...sub(end, grip)) };
  }
  for (const b of ['lowerarm_l', 'hand_l']) {
    const list = []; const a = J('lowerarm_l'), f = norm(sub(J('hand_l'), a)); for (const l of parts(ID[b])) if (l.some((i) => { const v = sub(P(i), a), k = dot(v, f); return Math.hypot(...sub(v, f.map((x) => x * k))) > 0.17; })) list.push(...l); if (list.length < 40) continue;
    const all = parts(ID[b]).flat(), pts = list.map(P), c = [0, 1, 2].map((j) => { let lo = 9, hi = -9; for (const p of pts) { lo = Math.min(lo, p[j]); hi = Math.max(hi, p[j]); } return (lo + hi) / 2; });
    // smallest spread is the way it faces
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0], m = [0, 1, 2].map((j) => pts.reduce((q, p) => q + p[j], 0) / pts.length); for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] += (p[i] - m[i]) * (p[j] - m[j]); const tr = C[0] + C[4] + C[8]; let v = [0.3, 0.2, 1]; for (let i = 0; i < 200; i++) v = norm([0, 1, 2].map((r) => tr * v[r] - (C[r * 3] * v[0] + C[r * 3 + 1] * v[1] + C[r * 3 + 2] * v[2])));
    let w = norm([0.4, 1, 0.1]); for (let i = 0; i < 200; i++) w = norm([0, 1, 2].map((r) => C[r * 3] * w[0] + C[r * 3 + 1] * w[1] + C[r * 3 + 2] * w[2]));
    for (const i of all) if (list.includes(i)) skin[i * 12] = SHIELD; out.shield = { bone: ID[b], centre: c, face: v, tall: w, pts }; break;
  }
  return out;
}

// Input of the solver. Everything is in the body's own frame: origin on the ground, z forward.
export class Pose {
  constructor() {
    this.hip = F(3); this.pelvis = F(3); this.spine = F(3); this.neck = F(3); // hip: place of the pelvis joint
    this.handR = F(3); this.dirR = F(3); this.rollR = 0; this.elbowR = F(3).fill(0); this.gripR = 1; this.palmR = F(3); this.fixR = F(3); // wrist from the shoulder, share of the arm, in the frame of the chest; dirR: where the weapon points
    this.modeL = 0; this.handL = F(3); this.palmL = F(3); this.fingL = F(3); this.elbowL = F(3); this.gripL = 1; this.finger = 0; // 0 free hand, 1 shield, 2 on the shaft
    this.shieldAt = F(3); this.shieldTurn = F(3); this.shaft = 0.6; this.modeR = 1; // 0 free hand, 1 weapon
    this.foot = F(6); this.footYaw = F(2); this.footTip = F(2); this.knee = F(2); this.hang = F(3); this.mix = 0; this.fingR = F(3);
  }
}
const STEPS = 10;
export class Body {
  constructor(joints, gear = {}) {
    const j = (this.J = F(N * 3)); joints.forEach((p, i) => { if (i < N) j.set(p, i * 3); }); if (joints.length < N) j.set(joints[9], (N - 1) * 3); const J = (n) => joints[ID[n]]; this.R = F(COUNT * 9); this.P = F(COUNT * 3); this.gear = gear;
    this.arm = ['l', 'r'].map((s) => {
      const a = J(`upperarm_${s}`), b = J(`lowerarm_${s}`), c = J(`hand_${s}`), A = { s, m: s === 'l' ? 1 : -1, c: ID[`clavicle_${s}`], u: Math.hypot(...sub(b, a)), l: Math.hypot(...sub(c, b)) }, n = cross(sub(b, a), sub(c, b)), f = sub(J(`middle_01_${s}`), c), ac = sub(J(`pinky_01_${s}`), J(`index_01_${s}`)); let palm = cross(f, ac).map((v) => v * (s === 'l' ? 1 : -1)); if (dot(palm, [s === 'l' ? -1 : 1, -1, 0]) < 0) palm = palm.map((v) => -v);
      A.f = norm(f); A.palm = norm(palm); A.fl = Math.hypot(...f); A.up0 = F(9); A.lo0 = F(9); A.ha0 = F(9); basis(A.up0, 0, ...sub(b, a), ...n, true); basis(A.lo0, 0, ...sub(c, b), ...n, true); basis(A.ha0, 0, ...f, ...palm, true); A.fore = sub(c, b);
      // the fingers at ten stages of closing
      const ax = norm(ac).map((v) => v * (s === 'l' ? 1 : -1)), sg = dot(cross(ax, A.f), A.palm) > 0 ? 1 : -1; A.fing = F(15 * 9 * (STEPS + 1)); A.id = [];
      for (const t of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const k of [1, 2, 3]) A.id.push(ID[`${t}_0${k}_${s}`]);
      for (let g = 0; g <= STEPS; g++) { const v = g / STEPS; for (let k = 0; k < 3; k++) { turn(T1, 0, ...A.f, sg * A.m * -v * [24, 6, 0][k]); turn(T2, 0, ...ax, sg * v * [6, 26, 34][k]); mul(A.fing, (g * 15 + k) * 9, T1, 0, T2, 0); for (let q = 0; q < 4; q++) { turn(T2, 0, ...ax, sg * (v * [62, 88, 50][k] + 6 + q * 2)); turn(T1, 0, ...A.palm, k ? 0 : sg * (q - 1.2) * -7); mul(A.fing, (g * 15 + 3 + q * 3 + k) * 9, T1, 0, T2, 0); } } } return A;
    });
    this.leg = ['l', 'r'].map((s) => { const h = J(`thigh_${s}`), k = J(`calf_${s}`), f = J(`foot_${s}`), G = { h: ID[`thigh_${s}`], u: Math.hypot(...sub(k, h)), l: Math.hypot(...sub(f, k)), up0: F(9), lo0: F(9), ball: sub(J(`ball_${s}`), f) }; const n = cross(sub(k, h), [0, 0, 1]); basis(G.up0, 0, ...sub(k, h), ...n, true); basis(G.lo0, 0, ...sub(f, k), ...n, true); return G; });
    this.reach = this.arm[0].u + this.arm[0].l; this.legs = this.leg[0].u + this.leg[0].l; this.hipY = joints[0][1]; this.ankle = J('foot_l')[1]; this.k = this.legs / 0.84; this.old = F(27);
    const w = gear.weapon; if (w) { const p = this.arm[1].palm, q = dot(p, w.axis); this.axis0 = F(9); this.palm0 = norm(sub(p, w.axis.map((v) => v * q))); basis(this.axis0, 0, ...w.axis, ...this.palm0, true); this.grip0 = sub(w.grip, J('hand_r')); this.tip0 = sub(w.tip, J('hand_r')); }
    if (gear.shield) this.fitShield(joints);
  }
  // The angle at which the arm carries the shield comes from the guard pose for which it was made.
  fitShield(joints) {
    const rig = new Rig(joints); rig.seatUp = 0.1; const p = structuredClone(CLIPS.guard.base); rig.solve(p, new Float32Array(N * 12)); const g = this.gear.shield, e = ID.lowerarm_l, A = this.arm[0];
    A.g = F(9); A.g.set(rig.R[e]); A.gh = F(9); T1.set(rig.R[e]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T2[r * 3 + c] = T1[c * 3 + r]; mul(A.gh, 0, T2, 0, F(9).map((_, i) => rig.R[ID.hand_l][i]), 0); A.hang = g.bone === ID.hand_l;
    const R = rig.R[g.bone], o = rig.P[g.bone], j = joints[g.bone], put = (v) => [0, 1, 2].map((r) => R[r * 3] * v[0] + R[r * 3 + 1] * v[1] + R[r * 3 + 2] * v[2]); const c = put(sub(g.centre, j)).map((v, i) => v + o[i]); this.shield0 = F(3); this.shield0.set(c); this.hip0 = F(3); this.hip0.set(rig.P[0]);
    // face, height and width in the guard pose, then the same in the frame of the bone
    let n = put(g.face); if (n[2] < 0) n = n.map((v) => -v); let up = put(g.tall); if (Math.abs(up[1]) < 0.75) up = norm(cross(n, cross([0, 1, 0], n))); if (up[1] < 0) up = up.map((v) => -v); const across = norm(cross(up, n)), back = (v) => [0, 1, 2].map((r) => R[r] * v[0] + R[3 + r] * v[1] + R[6 + r] * v[2]);
    let hw = 0, hh = 0, f0 = -9, f1 = -9; const q = g.pts.map((p) => { const v = put(sub(p, g.centre)); return [dot(v, across), dot(v, up), dot(v, n)]; }); for (const [a, b] of q) { hw = Math.max(hw, Math.abs(a)); hh = Math.max(hh, Math.abs(b)); } for (const [a, b, d] of q) { if (Math.abs(a) < 0.35 * hw && Math.abs(b) > 0.45 * hh) f0 = Math.max(f0, d); if (Math.abs(a) > 0.85 * hw) f1 = Math.max(f1, d); }
    this.plate = { hw, hh, front: f0, sag: Math.max(0, f0 - f1), n: F(3), up: F(3), ac: F(3), c: F(3), n0: back(n), up0: back(up), ac0: back(across), rel: sub(g.centre, j), bone: g.bone, nose: n, lift: n[1] }; this.low = q.reduce((m, p) => Math.min(m, p[2]), 9);
    A.e0 = sub(g.centre, joints[e]); // centre from the elbow at rest; for a shield in the hand it moves with the hand
    if (A.hang) { const h = sub(g.centre, joints[ID.hand_l]), v = put(h), w = [0, 1, 2].map((i) => rig.P[ID.hand_l][i] + v[i] - rig.P[e][i]), Q = rig.R[e]; A.e0 = [0, 1, 2].map((r) => Q[r] * w[0] + Q[3 + r] * w[1] + Q[6 + r] * w[2]); }
  }
  set(i) { const q = PARENT[i], R = this.R, P = this.P, J = this.J, a = i * 3, b = q * 3, x = J[a] - J[b], y = J[a + 1] - J[b + 1], z = J[a + 2] - J[b + 2], m = q * 9; P[a] = P[b] + rx(R, m, x, y, z); P[a + 1] = P[b + 1] + rx(R, m + 3, x, y, z); P[a + 2] = P[b + 2] + rx(R, m + 6, x, y, z); }
  at(bone, v, out, o = 0) { const m = bone * 9, a = bone * 3, R = this.R; out[o] = this.P[a] + rx(R, m, v[0], v[1], v[2]); out[o + 1] = this.P[a + 1] + rx(R, m + 3, v[0], v[1], v[2]); out[o + 2] = this.P[a + 2] + rx(R, m + 6, v[0], v[1], v[2]); return out; } // a point given from the joint of a bone at rest
  hand(A, grip, S) { // orientation in T3 goes to the hand; fingers follow
    const R = this.R, h = A.c + 3; for (let i = 0; i < 9; i++) R[h * 9 + i] = T3[i]; this.P[h * 3] = W3[0]; this.P[h * 3 + 1] = W3[1]; this.P[h * 3 + 2] = W3[2]; const g = Math.max(0, Math.min(STEPS - 0.001, grip * STEPS)), lo = Math.floor(g), f = g - lo;
    for (let i = 0; i < 15; i++) { const q = A.id[i]; for (let c = 0; c < 9; c++) T1[c] = A.fing[(lo * 15 + i) * 9 + c] * (1 - f) + A.fing[((lo + 1) * 15 + i) * 9 + c] * f; if (S.finger && i >= 3 && i < 6 && A.m > 0) { for (let c = 0; c < 9; c++) T1[c] = c % 4 ? 0 : 1; } this.set(q); mul(R, q * 9, R, PARENT[q] * 9, T1, 0); }
  }
  // the hand turns, and the forearm takes part of the turn
  forearm(A, m) { // T3: hand. Sets the forearm from E3, W3, N3
    const R = this.R, i = A.c + 2, fx = W3[0] - E3[0], fy = W3[1] - E3[1], fz = W3[2] - E3[2], l = Math.hypot(fx, fy, fz) || 1, x = fx / l, y = fy / l, z = fz / l; basis(B1, 0, fx, fy, fz, N3[0], N3[1], N3[2]); mul(T1, 0, B1, 0, A.lo0, 0); const p = A.palm;
    let ax = rx(T1, 0, ...p), ay = rx(T1, 3, ...p), az = rx(T1, 6, ...p), bx = rx(T3, 0, ...p), by = rx(T3, 3, ...p), bz = rx(T3, 6, ...p), k = ax * x + ay * y + az * z; ax -= x * k; ay -= y * k; az -= z * k; k = bx * x + by * y + bz * z; bx -= x * k; by -= y * k; bz -= z * k;
    const a = Math.atan2((ay * bz - az * by) * x + (az * bx - ax * bz) * y + (ax * by - ay * bx) * z, ax * bx + ay * by + az * bz) / RAD; turn(T2, 0, x, y, z, a * 0.55); mul(R, i * 9, T2, 0, T1, 0); this.P[i * 3] = E3[0]; this.P[i * 3 + 1] = E3[1]; this.P[i * 3 + 2] = E3[2];
  }
  upper(A) { const u = A.c + 1, R = this.R, P = this.P; basis(B1, 0, E3[0] - P[u * 3], E3[1] - P[u * 3 + 1], E3[2] - P[u * 3 + 2], N3[0], N3[1], N3[2]); mul(R, u * 9, B1, 0, A.up0, 0); }
  solve(S) {
    const { R, P, reach: L } = this; P[0] = S.hip[0]; P[1] = S.hip[1]; P[2] = S.hip[2]; euler(R, 0, S.pelvis[0], S.pelvis[1], S.pelvis[2]); euler(T1, 0, S.spine[0] / 3, S.spine[1] / 3, S.spine[2] / 3); for (let i = 1; i < 4; i++) { this.set(i); mul(R, i * 9, R, (i - 1) * 9, T1, 0); }
    this.set(4); euler(T1, 0, S.neck[0] * 0.4, S.neck[1] * 0.4, S.neck[2] * 0.4); mul(R, 36, R, 27, T1, 0); this.set(5); euler(T1, 0, S.neck[0] * 0.6, S.neck[1] * 0.6, S.neck[2] * 0.6); mul(R, 45, R, 36, T1, 0);
    // right arm first: the left hand may hold the same shaft
    for (let q = 1; q >= 0; q--) {
      const A = this.arm[q], m = A.m, h = q ? S.handR : S.handL, el = q ? S.elbowR : S.elbowL, c = A.c, u = c + 1; let hy = h[1], hz = h[2]; if (!q && S.modeL === 1) { hy = 0; hz = 0.5; } this.set(c); euler(T1, 0, 0, -m * Math.max(0, hz - 0.35) * 22, m * (Math.max(0, hy) * 26 + (S.shrug ?? 0))); mul(R, c * 9, R, 27, T1, 0); this.set(u);
      const ux = P[u * 3], uy = P[u * 3 + 1], uz = P[u * 3 + 2]; let tx = ux + rx(R, 27, h[0] * m * L, h[1] * L, h[2] * L), ty = uy + rx(R, 30, h[0] * m * L, h[1] * L, h[2] * L), tz = uz + rx(R, 33, h[0] * m * L, h[1] * L, h[2] * L); const ex = rx(R, 27, el[0] * m, el[1], el[2]), ey = rx(R, 30, el[0] * m, el[1], el[2]), ez = rx(R, 33, el[0] * m, el[1], el[2]);
      if (q && S.modeR === 1) {
        tx += S.fixR[0]; ty += S.fixR[1]; tz += S.fixR[2]; bend(ux, uy, uz, tx, ty, tz, A.u, A.l, ex, ey, ez);
        const d = S.dirR, dl = Math.hypot(d[0], d[1], d[2]) || 1, dx = d[0] / dl, dy = d[1] / dl, dz = d[2] / dl; basis(B1, 0, dx, dy, dz, S.palmR[0] * m, S.palmR[1], S.palmR[2]); mul(T3, 0, B1, 0, this.axis0, 0);
        // a wrist bends 65 degrees and no more; the weapon gives way
        const fx = W3[0] - E3[0], fy = W3[1] - E3[1], fz = W3[2] - E3[2], fl = Math.hypot(fx, fy, fz), gx = rx(T3, 0, ...A.f), gy = rx(T3, 3, ...A.f), gz = rx(T3, 6, ...A.f), co = (fx * gx + fy * gy + fz * gz) / fl; if (co < 0.42) { const a = Math.acos(Math.max(-1, co)) / RAD - 65; let x = gy * fz - gz * fy, y = gz * fx - gx * fz, z = gx * fy - gy * fx; const l = Math.hypot(x, y, z) || 1; turn(T1, 0, x / l, y / l, z / l, a); mul(T2, 0, T1, 0, T3, 0); T3.set(T2); }
        this.upper(A); this.forearm(A, m); this.hand(A, S.gripR, S);
      } else if (!q && S.modeL === 1) {
        euler(T1, 0, S.shieldTurn[0], S.shieldTurn[1], S.shieldTurn[2]); mul(T3, 0, T1, 0, A.g, 0); const e = A.e0, H = this.hip0, C = this.shield0; // T3: forearm
        let vx = C[0] + S.shieldAt[0] + (P[0] - H[0]) - rx(T3, 0, e[0], e[1], e[2]) - ux, vy = C[1] + S.shieldAt[1] + (P[1] - H[1]) - rx(T3, 3, e[0], e[1], e[2]) - uy, vz = C[2] + S.shieldAt[2] + (P[2] - H[2]) - rx(T3, 6, e[0], e[1], e[2]) - uz; const vl = Math.hypot(vx, vy, vz) || 1; vx *= A.u / vl; vy *= A.u / vl; vz *= A.u / vl;
        E3[0] = ux + vx; E3[1] = uy + vy; E3[2] = uz + vz; const f = A.fore, fx = rx(T3, 0, f[0], f[1], f[2]), fy = rx(T3, 3, f[0], f[1], f[2]), fz = rx(T3, 6, f[0], f[1], f[2]); W3[0] = E3[0] + fx; W3[1] = E3[1] + fy; W3[2] = E3[2] + fz; N3[0] = vy * fz - vz * fy; N3[1] = vz * fx - vx * fz; N3[2] = vx * fy - vy * fx;
        this.upper(A); const i = c + 2; for (let k = 0; k < 9; k++) R[i * 9 + k] = T3[k]; P[i * 3] = E3[0]; P[i * 3 + 1] = E3[1]; P[i * 3 + 2] = E3[2]; mul(T1, 0, T3, 0, A.gh, 0); T3.set(T1); this.hand(A, S.gripL, S);
      } else {
        let px, py, pz, fx, fy, fz;
        if (!q && S.modeL === 2) { // on the shaft: palm from below
          const w = this.gear.weapon, hr = this.arm[1].c + 3; for (let k = 0; k < 3; k++) G3[k] = this.grip0[k] + w.axis[k] * S.shaft; this.at(hr, G3, G3); const a = hr * 9; const ax = rx(R, a, ...w.axis), ay = rx(R, a + 3, ...w.axis), az = rx(R, a + 6, ...w.axis);
          fx = G3[0] - ux; fy = G3[1] - uy; fz = G3[2] - uz; let k = fx * ax + fy * ay + fz * az; fx -= ax * k; fy -= ay * k; fz -= az * k; k = Math.hypot(fx, fy, fz) || 1; fx = fx / k - 0.35 * ax; fy = fy / k - 0.35 * ay; fz = fz / k - 0.35 * az; k = Math.hypot(fx, fy, fz); fx /= k; fy /= k; fz /= k;
          px = fy * az - fz * ay; py = fz * ax - fx * az; pz = fx * ay - fy * ax; if (py < 0) { px = -px; py = -py; pz = -pz; } const g = A.fl * 0.86, o = 0.030; tx = G3[0] - fx * g - px * o; ty = G3[1] - fy * g - py * o; tz = G3[2] - fz * g - pz * o; bend(ux, uy, uz, tx, ty, tz, A.u, A.l, ex, ey, ez);
        } else {
          if (q) { tx += S.fixR[0]; ty += S.fixR[1]; tz += S.fixR[2]; } bend(ux, uy, uz, tx, ty, tz, A.u, A.l, ex, ey, ez); const p = q ? S.palmR : S.palmL, f = q ? S.fingR : S.fingL; px = rx(R, 27, p[0] * m, p[1], p[2]); py = rx(R, 30, p[0] * m, p[1], p[2]); pz = rx(R, 33, p[0] * m, p[1], p[2]); const l = Math.hypot(W3[0] - E3[0], W3[1] - E3[1], W3[2] - E3[2]); fx = (W3[0] - E3[0]) / l; fy = (W3[1] - E3[1]) / l; fz = (W3[2] - E3[2]) / l;
          fx += 3 * rx(R, 27, f[0] * m, f[1], f[2]); fy += 3 * rx(R, 30, f[0] * m, f[1], f[2]); fz += 3 * rx(R, 33, f[0] * m, f[1], f[2]);
        }
        basis(B1, 0, fx, fy, fz, px, py, pz); mul(T3, 0, B1, 0, A.ha0, 0); this.upper(A); this.forearm(A, m); this.hand(A, q ? S.gripR : S.gripL, S);
      }
    }
    if (S.mix > 0) { const c = this.arm[0].c + 1; for (let b = 0; b < 3; b++) { const o = (c + b) * 9; for (let i = 0; i < 9; i++) R[o + i] = R[o + i] * (1 - S.mix) + this.old[b * 9 + i] * S.mix; tidy(R, o); if (b < 2) this.set(c + b + 1); } const h = (c + 2) * 9; for (let i = 0; i < 9; i++) T3[i] = R[h + i]; for (let i = 0; i < 3; i++) W3[i] = P[(c + 2) * 3 + i]; this.hand(this.arm[0], S.gripL, S); }
    for (let q = 0; q < 2; q++) {
      const G = this.leg[q], t = G.h; this.set(t); const yaw = S.footYaw[q], pit = S.footTip[q]; turn(T1, 0, 0, 1, 0, yaw); turn(T2, 0, 1, 0, 0, pit); mul(T3, 0, T1, 0, T2, 0); let x = S.foot[q * 3], y = this.ankle + S.foot[q * 3 + 1], z = S.foot[q * 3 + 2]; const b = G.ball;
      if (pit > 0) { x -= rx(T3, 0, ...b) - rx(T1, 0, ...b); y -= rx(T3, 3, ...b) - rx(T1, 3, ...b); z -= rx(T3, 6, ...b) - rx(T1, 6, ...b); } // up on the ball of the foot, which stays where it is
      const kn = (yaw + S.knee[q]) * RAD, kx = Math.sin(kn), ky = 0.15, kz = Math.cos(kn), hx = P[t * 3], hy = P[t * 3 + 1], hz = P[t * 3 + 2]; bend(hx, hy, hz, x, y, z, G.u, G.l, kx, ky, kz);
      const ax = W3[0] - hx, ay = W3[1] - hy, az = W3[2] - hz, sx = ay * kz - az * ky, sy = az * kx - ax * kz, sz = ax * ky - ay * kx; basis(B1, 0, E3[0] - hx, E3[1] - hy, E3[2] - hz, sx, sy, sz); mul(R, t * 9, B1, 0, G.up0, 0); basis(B1, 0, W3[0] - E3[0], W3[1] - E3[1], W3[2] - E3[2], sx, sy, sz); mul(R, (t + 1) * 9, B1, 0, G.lo0, 0);
      P[t * 3 + 3] = E3[0]; P[t * 3 + 4] = E3[1]; P[t * 3 + 5] = E3[2]; P[t * 3 + 6] = W3[0]; P[t * 3 + 7] = W3[1]; P[t * 3 + 8] = W3[2]; for (let i = 0; i < 9; i++) { R[(t + 2) * 9 + i] = T3[i]; R[(t + 3) * 9 + i] = pit > 0 ? T1[i] : T3[i]; } this.set(t + 3);
    }
    this.set(52); euler(R, 52 * 9, S.hang[0], S.hang[1], S.hang[2]); const hr = this.arm[1].c + 3, sb = this.gear.shield?.bone ?? this.arm[0].c + 2; for (let i = 0; i < 9; i++) { R[WEAPON * 9 + i] = R[hr * 9 + i]; R[SHIELD * 9 + i] = R[sb * 9 + i]; } for (let i = 0; i < 3; i++) { P[WEAPON * 3 + i] = P[hr * 3 + i]; P[SHIELD * 3 + i] = P[sb * 3 + i]; }
    if (this.plate) this.face();
  }
  face() { const p = this.plate, b = p.bone; this.at(b, p.rel, p.c); const m = b * 9, R = this.R; for (const [o, v] of [[p.n, p.n0], [p.up, p.up0], [p.ac, p.ac0]]) { o[0] = rx(R, m, v[0], v[1], v[2]); o[1] = rx(R, m + 3, v[0], v[1], v[2]); o[2] = rx(R, m + 6, v[0], v[1], v[2]); } }
  keepArm() { const c = this.arm[0].c + 1; for (let i = 0; i < 27; i++) this.old[i] = this.R[c * 9 + i]; }
  // Rows for the shader: rotation and shift against the rest pose. to: a function for the number format, or none.
  write(out, to) {
    const { R, P, J } = this; let o = 0; for (let i = 0; i < COUNT; i++) { const j = (i === WEAPON ? this.arm[1].c + 3 : i === SHIELD ? this.gear.shield?.bone ?? 0 : i) * 3, x = J[j], y = J[j + 1], z = J[j + 2]; for (let a = 0; a < 3; a++) { const m = i * 9 + a * 3, t = P[i * 3 + a] - rx(R, m, x, y, z); out[o] = to(R[m]); out[o + 1] = to(R[m + 1]); out[o + 2] = to(R[m + 2]); out[o + 3] = to(t); o += 4; } }
    out[o] = 0; return out;
  }
}
export { ID as BONE, norm, sub, dot, cross };
