import { accent } from './hero_action.js';
// Recorded movement for the people who are close: loads assets/hero/moves.bin, blends it and fits it to any body with the bone names of
// docs/HERO.md. No three.js in here, so node can run it. HeroMan answers to everything that Man in
// arena_man.js answers to, so arena_fight.js can direct either. Format and use: docs/MOVES.md. Clips: tools/hero/moves.py.
import { Man, POSES, RAD, WEAPON, SHIELD, BONE, PRY, clamp, ease, wrap, rnd } from './arena_man.js';
import { Body } from './arena_rig.js';
import { BONES as PEOPLE, PARENT as PEOPLE_PARENT } from './people_clips.js';
import { GaitData } from './gait/data.js';
import { Gait } from './gait/gait.js';
import { ankleAt } from './gait/feet.js';
import { Wear, middle, goes } from './gait/wear.js';

const F = (n) => new Float64Array(n), { sin, cos, hypot, max, min, abs, sqrt, exp, PI } = Math;
export const CORE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const UP = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18], C = Object.fromEntries(CORE.map((b, i) => [b, i])), N = CORE.length, QW = N, QS = N + 1, NQ = N + 2; // QW, QS: weapon and shield in the hand
const GRIP = [0.085, -0.026], BOSS = 0.055; // from the wrist to the middle of the fist, along the fingers and to the palm; from the fist to the shield. As in moves.py

// ---- turns as four numbers, in place
const qm = (o, p, a, i, b, j) => { const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], W = b[j + 3]; o[p] = w * X + x * W + y * Z - z * Y; o[p + 1] = w * Y - x * Z + y * W + z * X; o[p + 2] = w * Z + x * Y - y * X + z * W; o[p + 3] = w * W - x * X - y * Y - z * Z; };
const qc = (o, p, a, i, b, j) => { const x = -a[i], y = -a[i + 1], z = -a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], W = b[j + 3]; o[p] = w * X + x * W + y * Z - z * Y; o[p + 1] = w * Y - x * Z + y * W + z * X; o[p + 2] = w * Z + x * Y - y * X + z * W; o[p + 3] = w * W - x * X - y * Y - z * Z; }; // inverse of a, then b
const qv = (o, p, q, i, x, y, z) => { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x); o[p] = x + w * u + b * t - c * v; o[p + 1] = y + w * v + c * u - a * t; o[p + 2] = z + w * t + a * v - b * u; };
const qa = (o, p, x, y, z, a) => { const s = sin(a / 2); o[p] = x * s; o[p + 1] = y * s; o[p + 2] = z * s; o[p + 3] = cos(a / 2); };
const qe = (o, p, x, y, z) => { const a = hypot(x, y, z), s = a > 1e-7 ? sin(a / 2) / a : 0.5; o[p] = x * s; o[p + 1] = y * s; o[p + 2] = z * s; o[p + 3] = cos(a / 2); }; // from a turn vector
const ql = (o, p, q, i) => { let x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } const s = hypot(x, y, z), k = s > 1e-7 ? 2 * Math.atan2(s, w) / s : 2; o[p] = x * k; o[p + 1] = y * k; o[p + 2] = z * k; }; // to a turn vector
const qn = (q, i) => { const l = 1 / (hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; };
const qs = (o, p, ax, ay, az, bx, by, bz) => { const l = 1 / ((hypot(ax, ay, az) * hypot(bx, by, bz)) || 1), d = (ax * bx + ay * by + az * bz) * l; if (d < -0.9999) { o[p] = 1; o[p + 1] = o[p + 2] = o[p + 3] = 0; return; } o[p] = (ay * bz - az * by) * l; o[p + 1] = (az * bx - ax * bz) * l; o[p + 2] = (ax * by - ay * bx) * l; o[p + 3] = 1 + d; qn(o, p); }; // shortest turn from a to b
const qmat = (o, p, q, i) => { const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3]; o[p] = 1 - 2 * (y * y + z * z); o[p + 1] = 2 * (x * y - z * w); o[p + 2] = 2 * (x * z + y * w); o[p + 3] = 2 * (x * y + z * w); o[p + 4] = 1 - 2 * (x * x + z * z); o[p + 5] = 2 * (y * z - x * w); o[p + 6] = 2 * (x * z - y * w); o[p + 7] = 2 * (y * z + x * w); o[p + 8] = 1 - 2 * (x * x + y * y); };
function matq(m) { const [a, b, c, d, e, f, g, h, i] = m, t = a + e + i, q = [0, 0, 0, 1]; if (t > 0) { const s = sqrt(t + 1) * 2; q[3] = s / 4; q[0] = (h - f) / s; q[1] = (c - g) / s; q[2] = (d - b) / s; } else if (a > e && a > i) { const s = sqrt(1 + a - e - i) * 2; q[3] = (h - f) / s; q[0] = s / 4; q[1] = (b + d) / s; q[2] = (c + g) / s; } else if (e > i) { const s = sqrt(1 + e - a - i) * 2; q[3] = (c - g) / s; q[0] = (b + d) / s; q[1] = s / 4; q[2] = (f + h) / s; } else { const s = sqrt(1 + i - a - e) * 2; q[3] = (d - b) / s; q[0] = (c + g) / s; q[1] = (f + h) / s; q[2] = s / 4; } return q; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const frameq = (a0, b0, a1, b1) => { const f = (a, b) => { a = unit(a); b = unit(sub(b, a.map((v) => v * dot(a, b)))); const c = cross(a, b); return [a, b, c]; }, A = f(a0, b0), B = f(a1, b1), m = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(B[0][i] * A[0][j] + B[1][i] * A[1][j] + B[2][i] * A[2][j]); return matq(m); };
const mul = (a, b) => { const o = [0, 0, 0, 1]; qm(o, 0, a, 0, b, 0); return o; }, turnv = (q, v) => { const o = [0, 0, 0]; qv(o, 0, q, 0, ...v); return o; }, swing = (a, b) => { const o = [0, 0, 0, 1]; qs(o, 0, ...a, ...b); return o; };

// ---- the clips
const ROOT = 1 / (sqrt(2) * 16383);
export class Moves {
  constructor(head, buffer) { Object.assign(this, head); this.data = new Uint16Array(buffer); this.map = CORE.map((b) => head.bones.indexOf(b)).concat(head.bones.length, head.bones.length + 1); this.hips = (head.bones.length + 2) * 3; this.names = Object.keys(head.clips); this.names.forEach((n, i) => { const c = head.clips[n]; c.name = n; c.id = i; c.time = (c.loop ? c.n : c.n - 1) / head.fps; }); this.byId = this.names.map((n) => head.clips[n]); this.d = F(16); this.k = F(4); }
  get(name) { const c = this.clips[name]; if (!c) throw new Error(`moves: no clip ${name}`); return c; }
  turn(frame, b, o, p) { const D = this.data, i = frame * this.frame + b * 3, a = D[i], c = D[i + 1], e = D[i + 2], big = (a >> 15) | ((c >> 15) << 1), x = ((a & 32767) - 16384) * ROOT, y = ((c & 32767) - 16384) * ROOT, z = ((e & 32767) - 16384) * ROOT, w = sqrt(max(0, 1 - x * x - y * y - z * z)); if (big === 0) { o[p] = w; o[p + 1] = x; o[p + 2] = y; o[p + 3] = z; } else if (big === 1) { o[p] = x; o[p + 1] = w; o[p + 2] = y; o[p + 3] = z; } else if (big === 2) { o[p] = x; o[p + 1] = y; o[p + 2] = w; o[p + 3] = z; } else { o[p] = x; o[p + 1] = y; o[p + 2] = z; o[p + 3] = w; } }
  // four neighbouring pictures and their shares: a smooth curve through the recorded ones, no jerk thirty times a second
  spot(c, t) { let f = t * this.fps; const n = c.n; if (c.loop) f -= n * Math.floor(f / n); else f = clamp(f, 0, n - 1); const i = min(Math.floor(f), c.loop ? n - 1 : max(0, n - 2)), u = f - i, at = (j) => c.at + (c.loop ? (j + n) % n : clamp(j, 0, n - 1)), k = this.k; this.a = at(i - 1); this.b = at(i); this.c = at(i + 1); this.e = at(i + 2); const u2 = u * u, u3 = u2 * u; k[0] = -0.5 * u + u2 - 0.5 * u3; k[1] = 1 - 2.5 * u2 + 1.5 * u3; k[2] = 0.5 * u + 2 * u2 - 1.5 * u3; k[3] = -0.5 * u2 + 0.5 * u3; this.u = u; }
  // out: { q: turns against the parent, hip, foot: [x, z, y, heading, heel] twice, curl, shaft, on }
  sample(c, t, out) { this.spot(c, t); const { d, k } = this, q = out.q; for (let b = 0; b < NQ; b++) { const m = this.map[b]; this.turn(this.b, m, d, 4); this.turn(this.a, m, d, 0); this.turn(this.c, m, d, 8); this.turn(this.e, m, d, 12); const p = b * 4; for (let j = 0; j < 4; j++) q[p + j] = d[4 + j] * k[1]; for (let r = 0; r < 4; r++) { if (r === 1) continue; const s = d[r * 4] * d[4] + d[r * 4 + 1] * d[5] + d[r * 4 + 2] * d[6] + d[r * 4 + 3] * d[7] < 0 ? -k[r] : k[r]; for (let j = 0; j < 4; j++) q[p + j] += d[r * 4 + j] * s; } qn(q, p); } this.rest(out); }
  num(j) { const s = (f) => (this.data[f * this.frame + j] << 16) >> 16, k = this.k; return s(this.a) * k[0] + s(this.b) * k[1] + s(this.c) * k[2] + s(this.e) * k[3]; }
  rest(out) { const h = this.hips, L = this.unit / 10000; for (let i = 0; i < 3; i++) out.hip[i] = this.num(h + i) * L; this.ground(out); const b = this.data[this.b * this.frame + h + 13]; out.on = b & 3; out.curl[0] = ((b >> 2) & 31) / 31; out.curl[1] = ((b >> 7) & 31) / 31; out.shaft = this.num(h + 14) * L; }
  ground(out) { const h = this.hips + 3, L = this.unit / 10000, f = out.foot, lin = (j) => { const s = (q) => (this.data[q * this.frame + j] << 16) >> 16, a = s(this.b); let d = s(this.c) - a; if (d > 28274) d -= 56549; else if (d < -28274) d += 56549; return a + d * this.u; }; for (let i = 0; i < 2; i++) { const j = h + i * 5; f[i * 5] = lin(j) * L; f[i * 5 + 2] = max(0, lin(j + 1) * L); f[i * 5 + 1] = lin(j + 2) * L; f[i * 5 + 3] = lin(j + 3) / 9000; f[i * 5 + 4] = lin(j + 4) / 9000; } }
  feet(c, t, out) { this.spot(c, t); this.ground(out); }
}
export const frame = () => ({ q: F(NQ * 4), hip: F(3), foot: F(10), curl: F(2), shaft: 0, on: 3 });
// More clips from a file of their own, laid behind those that are there: bones, picture and measures must be the same. buffer: ArrayBuffer. mark: name of the file, kept in each clip
export function addMoves(M, head, buffer, mark = 'more') { if (!head?.clips || !buffer) return M; if (head.frame !== M.frame || head.fps !== M.fps || head.unit !== M.unit) { console.warn(`moves: ${mark} does not fit moves.bin`); return M; } const more = new Uint16Array(buffer), at = M.data.length / M.frame, all = new Uint16Array(M.data.length + more.length); all.set(M.data); all.set(more, M.data.length); M.data = all; for (const n of Object.keys(head.clips)) { const c = { ...head.clips[n], name: n, from: mark, at: head.clips[n].at + at }; c.time = (c.loop ? c.n : c.n - 1) / M.fps; c.id = M.clips[n]?.id ?? M.names.push(n) - 1; M.clips[n] = c; } M.byId = M.names.map((n) => M.clips[n]); return M; }
// The files beside moves.bin; each may be missing. read(name): the ArrayBuffer of a file in assets/hero, or null. The same for the page and for node (tools/hero/node_moves.mjs)
const NEW_WALK = globalThis.location ? new URLSearchParams(location.search).has('newwalk') : !!globalThis.process?.env.NEWWALK;
export const MORE = ['end', 'cuts']; export async function readMoves(read) { const js = (b) => JSON.parse(new TextDecoder().decode(b)), M = new Moves(js(await read('moves.json')), await read('moves.bin')); for (const n of MORE) { const h = await read(`${n}.json`), b = h && await read(`${n}.bin`); if (b) try { addMoves(M, js(h), b, n); } catch (e) { console.warn(`moves: ${n}`, e.message); } }
  // Walking on recorded legs (src/gait) is switched off: seen side by side it was judged worse than the older steps. ?newwalk in the address, or NEWWALK=1 in node, turns it on for a look
  if (!NEW_WALK) return M; const h = await read('gait.json'), b = h && await read('gait.bin'); if (b) M.gait = new GaitData(js(h), b); // how everybody walks: src/gait
  return M; }
let shared; export function loadMoves(base = 'assets/hero/') { return (shared ??= import('./assets.js').then(({ getFile }) => readMoves((n) => { const f = getFile(base + n).then((r) => (r.ok === false ? null : r.arrayBuffer())); return n.startsWith('moves.') ? f : f.catch(() => null); }))); }

// The outer face of a board as a curve, front - sag u u (u: across, -1 to 1), without its boss; boss: how far that stands out; back: how far the inner side lies behind the outer one. q: for each point |across|, |up|, out
function boardOf(q, hw, hh) {
  let f = -9, s = 0, w = q.map(() => 1); const free = q.map((v) => v[1] > 0.36 * hh); for (let n = 0; n < 24; n++) { let a = 0, b = 0, c = 0, d = 0, e = 0; q.forEach((v, i) => { if (!free[i]) return; const x = (v[0] / hw) ** 2, k = w[i]; a += k; b += k * x; c += k * x * x; d += k * v[2]; e += k * x * v[2]; }); const det = a * c - b * b || 1e-9; f = (d * c - b * e) / det; s = (b * d - a * e) / det; w = q.map((v) => (v[2] > f - s * (v[0] / hw) ** 2 ? 1 : 0.03)); }
  let boss = 0; for (const v of q) if (v[0] < 0.36 * hw && v[1] < 0.36 * hh) boss = Math.max(boss, v[2] - f + s * (v[0] / hw) ** 2); return { hw, hh, front: f, sag: Math.max(0, s), boss, back: 0.016 };
}
// ---- a body: any rest pose with these bone names. rest: { name: [x, y, z] }
export function toTpose(J) { // for each bone the turn from its rest pose to arms out, palms down, feet forward. The same as tpose() in mocap.py
  const T = {}, up = [0, 1, 0]; void up; for (const [s, m] of [['l', 1], ['r', -1]]) {
    let c = [0, 0, 0, 1]; for (const [b, e] of [['upperarm', 'lowerarm'], ['lowerarm', 'hand']]) { c = mul(swing(turnv(c, sub(J[`${e}_${s}`], J[`${b}_${s}`])), [m, 0, 0]), c); T[`${b}_${s}`] = c; } T[`hand_${s}`] = c;
    if (J[`middle_01_${s}`]) { const f = sub(J[`middle_01_${s}`], J[`hand_${s}`]), a = sub(J[`pinky_01_${s}`], J[`index_01_${s}`]); T[`hand_${s}`] = frameq(f, cross(a, f).map((v) => v * m), [m, 0, 0], [0, -1, 0]); }
    c = [0, 0, 0, 1]; for (const [b, e] of [['thigh', 'calf'], ['calf', 'foot']]) { c = mul(swing(turnv(c, sub(J[`${e}_${s}`], J[`${b}_${s}`])), [0, -1, 0]), c); T[`${b}_${s}`] = c; } const f = sub(J[`ball_${s}`], J[`foot_${s}`]), y = -Math.atan2(f[0], f[2]); T[`foot_${s}`] = T[`ball_${s}`] = [0, sin(y / 2), 0, cos(y / 2)]; }
  return T;
}
export function jointList(rest) { // the 53 joints of people_clips.js out of a map by name; a spine of five is measured at thirds
  const J = { ...rest }, sp = Object.keys(rest).filter((b) => /^spine_\d+$/.test(b)).sort(); if (sp.length > 3) { const P = [rest.pelvis, ...sp.map((b) => rest[b])]; for (let i = 1; i < 4; i++) { const f = (i / 3) * sp.length, a = Math.floor(f), k = f - a, b = min(a + 1, sp.length); J[`spine_0${i}`] = P[a].map((v, j) => v + (P[b][j] - v) * k); } } return PEOPLE.map((b) => J[b] ?? J.hand_l);
}
const T0 = F(4), T1 = F(4), T2 = F(4), V0 = F(3), V1 = F(3), V2 = F(3), V3 = F(3);
export class HeroBody extends Body {
  constructor(joints, gear = {}) {
    super(joints, gear); const J = Object.fromEntries(PEOPLE.map((b, i) => [b, joints[i] ?? joints[9]])), T = (this.T = toTpose(J)), id = [0, 0, 0, 1]; this.off = CORE.map((b, i) => (UP[i] < 0 ? [0, 0, 0] : turnv(T[CORE[UP[i]]] ?? id, sub(J[b], J[CORE[UP[i]]])))); this.toe = turnv(T.foot_l, sub(J.ball_l, J.foot_l)); this.toeR = turnv(T.foot_r, sub(J.ball_r, J.foot_r)); this.flat = J.ball_l[1]; this.palm = hypot(...sub(J.middle_01_l, J.hand_l)) / 0.09;
    this.G = F((NQ + 2) * 4); this.X = F(N * 3); this.lens = [7, 11, 14, 17].reduce((o, i) => ({ ...o, [i]: [hypot(...this.off[i + 1]), hypot(...this.off[i + 2])] }), {}); this.arms = this.lens[7][0] + this.lens[7][1]; this.legs = this.lens[14][0] + this.lens[14][1];
    // which core bone moves each bone of the list, and the turn that comes before it
    this.src = PEOPLE.map((b) => { const m = b.match(/^(thumb|index|middle|ring|pinky)_0(\d)_([lr])$/); if (m) return -1; return b === 'hang_l' ? C.hand_l : b.startsWith('ball') ? C[`foot_${b[5]}`] : C[b]; }); this.pre = PEOPLE.map((b) => T[b] ?? id); this.order = PEOPLE.map((_, i) => i).sort((a, b) => depth(a) - depth(b)); this.fing = []; for (const [s, m] of [['l', 1], ['r', -1]]) this.fing.push(['thumb', 'index', 'middle', 'ring', 'pinky'].map((f) => [1, 2, 3].map((k) => PEOPLE.indexOf(`${f}_0${k}_${s}`)))); this.fq = F(PEOPLE.length * 4); this.Q = F(PEOPLE.length * 4);
    const w = gear?.weapon; if (w) { const palm = turnv([-T.hand_r[0], -T.hand_r[1], -T.hand_r[2], T.hand_r[3]], [0, -1, 0]); this.wq = frameq(w.axis, palm, [0, 0, 1], [0, 1, 0]); } if (this.plate) { this.sq = frameq([...this.plate.up0], [...this.plate.n0], [0, 1, 0], [0, 0, 1]); // fitShield measures the plate in the guard of the older man, where it hangs askew: measured again along its own axes
      const g = gear.shield, u = unit(g.tall), n = unit(g.face), a = cross(u, n), q = g.pts.map((p) => { const v = sub(p, g.centre); return [Math.abs(dot(v, a)), Math.abs(dot(v, u)), dot(v, n)]; }), top = (l) => l.reduce((m, v) => Math.max(m, v), -9), hw = top(q.map((v) => v[0])), hh = top(q.map((v) => v[1])), f0 = top(q.filter((v) => v[0] < 0.35 * hw).map((v) => v[2])), f1 = top(q.filter((v) => v[0] > 0.85 * hw).map((v) => v[2])); void f0; void f1; Object.assign(this.plate, boardOf(q, hw, hh)); } this.gotW = this.gotS = false;
  }
  fk(from = 0) { const { G, X, off, L } = this; for (let i = from; i < N; i++) { const p = UP[i]; if (p < 0) { for (let k = 0; k < 4; k++) G[k] = L[k]; continue; } qm(G, i * 4, G, p * 4, L, i * 4); const o = off[i]; qv(V0, 0, G, p * 4, o[0], o[1], o[2]); X[i * 3] = X[p * 3] + V0[0]; X[i * 3 + 1] = X[p * 3 + 1] + V0[1]; X[i * 3 + 2] = X[p * 3 + 2] + V0[2]; } }
  place3(i) { const p = UP[i], o = this.off[i], { G, X } = this; qv(V0, 0, G, p * 4, o[0], o[1], o[2]); for (let k = 0; k < 3; k++) X[i * 3 + k] = X[p * 3 + k] + V0[k]; }
  // two bones from joint a on: the end goes to the target, the joint between stays on the side where it was recorded. stiff: least share of the length
  reachTo(a, x, y, z, most = 0.996) {
    const { G, X } = this, b = a + 1, c = a + 2, [u, l] = this.lens[a], ax = X[a * 3], ay = X[a * 3 + 1], az = X[a * 3 + 2]; let ux = X[b * 3] - ax, uy = X[b * 3 + 1] - ay, uz = X[b * 3 + 2] - az, fx = X[c * 3] - X[b * 3], fy = X[c * 3 + 1] - X[b * 3 + 1], fz = X[c * 3 + 2] - X[b * 3 + 2]; let nx = uy * fz - uz * fy, ny = uz * fx - ux * fz, nz = ux * fy - uy * fx, n = hypot(nx, ny, nz); const s = n / (u * l);
    // nearly straight: the hinge itself says where the joint goes
    qv(V1, 0, G, a * 4, ...(a > 13 ? [1, 0, 0] : [0, a === 7 ? -1 : 1, 0])); const was = this.track?.[a]; if (was?.on) { V1[0] = was[0]; V1[1] = was[1]; V1[2] = was[2]; } const k = clamp((0.3 - s) / 0.25); if (n < 1e-9) n = 1; nx = (nx / n) * (1 - k) + V1[0] * k; ny = (ny / n) * (1 - k) + V1[1] * k; nz = (nz / n) * (1 - k) + V1[2] * k; n = hypot(nx, ny, nz) || 1; nx /= n; ny /= n; nz /= n; if (a > 13 && was?.on && this.slow) { const c0 = nx * was[0] + ny * was[1] + nz * was[2], most2 = this.slow; if (c0 < cos(most2)) { let tx = nx - was[0] * c0, ty = ny - was[1] * c0, tz = nz - was[2] * c0; const tl = hypot(tx, ty, tz) || 1, q = sin(most2) / tl, c1 = cos(most2); nx = was[0] * c1 + tx * q; ny = was[1] * c1 + ty * q; nz = was[2] * c1 + tz * q; } } if (this.track) { const w = was ?? (this.track[a] = Object.assign(F(3), { on: false })); w[0] = nx; w[1] = ny; w[2] = nz; w.on = true; } // or where it was a moment ago, so that it never swaps sides
    const dx = x - ax, dy = y - ay, dz = z - az, D = clamp(hypot(dx, dy, dz), abs(u - l) + 0.05, (u + l) * most), want = PI - Math.acos(clamp((u * u + l * l - D * D) / (2 * u * l), -1, 1)), have = Math.atan2(hypot(uy * fz - uz * fy, uz * fx - ux * fz, ux * fy - uy * fx) * ((uy * fz - uz * fy) * nx + (uz * fx - ux * fz) * ny + (ux * fy - uy * fx) * nz < 0 ? -1 : 1), ux * fx + uy * fy + uz * fz);
    qa(T0, 0, nx, ny, nz, want - have); qm(T1, 0, T0, 0, G, b * 4); for (let i = 0; i < 4; i++) G[b * 4 + i] = T1[i]; qv(V1, 0, T0, 0, fx, fy, fz); const ex = ux + V1[0], ey = uy + V1[1], ez = uz + V1[2]; qs(T0, 0, ex, ey, ez, dx, dy, dz);
    for (const i of [a, b]) { qm(T1, 0, T0, 0, G, i * 4); for (let j = 0; j < 4; j++) G[i * 4 + j] = T1[j]; } this.place3(b); this.place3(c);
    if (a > 13 && abs(hypot(X[c * 3] - X[a * 3], X[c * 3 + 1] - X[a * 3 + 1], X[c * 3 + 2] - X[a * 3 + 2]) - D) > 0.002) this.bend(a, x, y, z, D);
  }
  // the left hand to a place that may lie past the end of the arm: then the shoulder goes that way too, on its collar bone, as every man's does who reaches out. most: metres it gives
  stretch(x, y, z, most) {
    const { G, X } = this, a = C.upperarm_l, h = C.hand_l * 3, c = C.clavicle_l, i = a * 3, j = c * 3; this.reachTo(a, x, y, z); let dx = x - X[h], dy = y - X[h + 1], dz = z - X[h + 2]; const d = hypot(dx, dy, dz); if (d < 1e-3) return; const k = (most * (1 - exp(-(d - 1e-3) / most))) / d, px = X[i] - X[j], py = X[i + 1] - X[j + 1], pz = X[i + 2] - X[j + 2];
    qs(T0, 0, px, py, pz, px + dx * k, py + dy * k, pz + dz * k); qm(T1, 0, T0, 0, G, c * 4); for (let n = 0; n < 4; n++) G[c * 4 + n] = T1[n]; this.place3(a); this.place3(a + 1); this.place3(a + 2); this.reachTo(a, x, y, z);
  }
  // the knee was turning to another side, so the leg came out too long or too short: once more, in the plane it lies in now
  bend(a, x, y, z, D) {
    const { G, X } = this, b = a + 1, c = a + 2, [u, l] = this.lens[a], p = [0, 1, 2].map((k) => X[b * 3 + k] - X[a * 3 + k]), f = [0, 1, 2].map((k) => X[c * 3 + k] - X[b * 3 + k]), n = cross(p, f), m = hypot(...n); if (m < 1e-6) return; const want = PI - Math.acos(clamp((u * u + l * l - D * D) / (2 * u * l), -1, 1)), have = Math.atan2(m, dot(p, f));
    qa(T0, 0, n[0] / m, n[1] / m, n[2] / m, want - have); qm(T1, 0, T0, 0, G, b * 4); for (let i = 0; i < 4; i++) G[b * 4 + i] = T1[i]; qv(V1, 0, T0, 0, f[0], f[1], f[2]); qs(T0, 0, p[0] + V1[0], p[1] + V1[1], p[2] + V1[2], x - X[a * 3], y - X[a * 3 + 1], z - X[a * 3 + 2]); for (const i of [a, b]) { qm(T1, 0, T0, 0, G, i * 4); for (let j = 0; j < 4; j++) G[i * 4 + j] = T1[j]; } this.place3(b); this.place3(c);
  }
  hand(s) { const i = s ? C.hand_r : C.hand_l, g = GRIP[0] * this.palm; qv(V3, 0, this.G, i * 4, s ? -g : g, GRIP[1], 0); for (let k = 0; k < 3; k++) V3[k] += this.X[i * 3 + k]; return V3; } // middle of the fist
  curl(s, k, finger) { const m = s ? -1 : 1, q = this.fq, id = this.fing[s]; for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) { const o = id[f][j] * 4; if (o < 0) continue; if (!f) { const t = THUMB[j], r = RAD * k; qe(q, o, t[0] * r, t[1] * r * m, t[2] * r * m); } else { const c = finger && f === 1 ? 0.02 : finger ? max(k, 0.8) : k * (0.94 + 0.03 * f); qa(q, o, 0, 0, -m, RAD * (c * [64, 86, 46][j] + 3 + f)); } } }
  // writes the turns against the rest pose and the places, as Body does
  finish(man) {
    const { G, X, Q, R, P, J, pre, src } = this; for (let i = 0; i < 6; i++) { }
    for (const i of this.order) { const s = src[i], b = PEOPLE[i]; if (s < 0) { const h = /_l$/.test(b) ? C.hand_l : C.hand_r, p = PEOPLE_PARENT[i], first = PEOPLE[p].startsWith('hand'); if (first) qm(T0, 0, G, h * 4, this.fq, i * 4); else qm(T0, 0, this.G2 ??= F(PEOPLE.length * 4), p * 4, this.fq, i * 4); this.G2 ??= F(PEOPLE.length * 4); for (let k = 0; k < 4; k++) this.G2[i * 4 + k] = T0[k]; qm(Q, i * 4, T0, 0, pre[BONE[`hand_${b.slice(-1)}`]], 0); }
      else if (b.startsWith('ball')) { const f = b[5] === 'l' ? 0 : 1; qa(T0, 0, 0, 1, 0, man.toeYaw[f]); qa(T1, 0, 1, 0, 0, min(0, man.toePitch[f])); qm(T2, 0, T0, 0, T1, 0); qm(Q, i * 4, T2, 0, pre[i], 0); } else qm(Q, i * 4, G, s * 4, pre[i], 0);
      qmat(R, i * 9, Q, i * 4); if (i === 0) { P[0] = X[0]; P[1] = X[1]; P[2] = X[2]; } else this.set(i); }
  }
}
const THUMB = [[7.7, 16.1, -15], [0, 32.4, -10.3], [0, 31.4, -2.2]]; // turns of the left thumb that lay it over the first two fingers of a fist, degrees
const depth = (i) => { let n = 0; while ((i = PEOPLE_PARENT[i]) >= 0) n++; return n; };

// ---- what each order of the fight means in clips
const LIES = [[C.upperarm_l, 0.05], [C.upperarm_r, 0.05], [C.lowerarm_l, 0.044], [C.lowerarm_r, 0.044], [C.hand_l, 0.034], [C.hand_r, 0.034], [C.head, 0.09]]; // how high these joints are when flesh touches the sand
const base = (k, M) => ({ stand: ['people/stand', 'people/walk'], listen: ['people/folded', 'people/walk'], lower: [`${k}/lower`, `${k}/carry`], carry: [`${k}/lower`, `${k}/carry`], threat: [`${k}/threat`, `${k}/carry`], raise: [`${k}/raise`, `${k}/carry`], kneel: FIGHTERS.includes(k) ? [`${k}/kneel`, 'people/walk', `${k}/kneelDown`, 'all/rise'] : ['all/kneel', 'people/walk', 'all/kneelDown', 'all/rise'], kneelBare: ['all/kneel', 'people/walk', FIGHTERS.includes(k) ? `${k}/kneelDown` : 'all/kneelDown', 'all/rise'], appeal: ['all/appeal', 'people/walk', FIGHTERS.includes(k) ? `${k}/kneelDown` : 'all/kneelDown', 'all/rise'], press: [`${k}/press`, `${k}/carry`], tired: ['people/tired', 'people/walk'], hurt: ['people/hurt', 'people/hurtwalk'], walk: ['people/stand', 'people/walk'], watch: ['referee/watch', 'referee/walk'], across: ['referee/watch2', 'referee/walk'], lean: ['referee/lean', 'referee/part'], staffwalk: ['referee/watch', 'referee/walk'], bar: ['referee/bar', 'referee/part'], show: ['referee/show', 'referee/walk'], point: ['referee/point', 'referee/walk'], signal: ['referee/signal', 'referee/walk'], rake0: ['staff/rake0', 'staff/rakewalk'], rake1: ['staff/rake1', 'staff/rakewalk'], rakewalk: ['staff/rakestand', 'staff/rakewalk'], stoop: ['staff/stoop', 'people/walk', 'staff/stoopDown'], load: ['staff/load', 'staff/loadwalk'], palm: ['staff/palm', 'staff/palmwalk'], give: ['staff/give', 'staff/palmwalk'], hold: ['staff/hold', 'staff/holdwalk'], play: ['music/organ', 'people/walk'], tuba: ['music/tuba', 'people/walk'], tubaRest: ['music/tubaRest', 'people/walk'], cornu: ['music/cornu', 'music/cornuwalk'], procession: [`${k}/lower`, `${k}/procession`], limp: [`${k}/limp`, `${k}/limpwalk`], spent: [`${k}/spent`, `${k}/spentwalk`], down: [`${k}/down`, `${k}/carry`], downGuard: [`${k}/downGuard`, `${k}/carry`], dead: ['all/lieface', 'people/walk'], caught: [`${k}/caught`, `${k}/carry`], stepIn: ['referee/stepIn', 'referee/part'], holdBack: ['referee/holdBack', 'referee/part'], resume: ['referee/resume', 'referee/walk'], ...(M ? after(k, M) : null) });
// poses of the ending (assets/hero/end.bin): standing or kneeling, walking, how he gets down into it, how he gets up. A pose is there only if its clip is; the kinds with a long shaft have their own `kind/palmHigh`
function after(k, M) {
  const o = {}, down = FIGHTERS.includes(k) ? `${k}/kneelDown` : 'all/kneelDown', own = (n) => (M.clips[`${k}/${n}`] ? `${k}/${n}` : `all/${n}`), put = (name, a, ...more) => { if (M.clips[a]) o[name] = [a, ...more.map((c) => (!c || M.clips[c] ? c : undefined))]; };
  put('breathe', 'all/breathe', 'people/walk', down, 'all/rise'); put('pleaHigh', 'all/pleaHigh', 'people/walk', down, 'all/rise'); put('offerHold', 'all/offerHold', 'people/walk', 'all/offer', 'all/rise');
  for (const n of ['lieback', 'lieside', 'lieleft']) put(n, `all/${n}`, 'people/walk');
  put('palmHigh', own('palmHigh'), own('palmWalk')); put('palmWalk', own('palmHigh'), own('palmWalk')); put('palmRun', own('palmHigh'), own('palmRun'));
  put('holdArm', 'referee/holdArm', 'referee/walk'); put('grant', 'referee/grant', 'referee/walk'); put('offerThing', 'staff/offerThing', 'staff/offerWalk');
  put('helpLow', 'staff/helpLow', 'people/walk'); put('helpUp', 'staff/helpUp', 'staff/helpWalk'); put('helpArm', 'staff/helpArm', 'staff/helpWalk');
  for (const n of ['Front', 'Back']) put(`bier${n}`, `staff/bier${n}`, `staff/bier${n}Walk`); put('bierLift', 'staff/lift', 'staff/bierFrontWalk'); put('bierLower', 'staff/lower', 'people/walk');
  for (const n of ['sit', 'look', 'lean', 'rise', 'stand', 'grant', 'refuse', 'down']) put(`box${n[0].toUpperCase()}${n.slice(1)}`, `box/${n}`, 'people/walk');
  return o;
}
const EVEN = [0, 0, 0], PACES = { from: 0.18, full: 0.5, air: [0.37, 0.055], both: [0.12, 0.03] }; // S  metres a second at which he begins to walk instead of shuffle, and at which he walks in full; seconds a foot is in the air and both stand, and how much less for each metre a second
const ease3 = (p) => p * p * p * (p * (p * 6 - 15) + 10);
const STRIDE = 0.74; // S  metres that a foot of the referee or an attendant goes in one step outside a walk
const OPEN = 0.5; // S  seconds that a board stays open whose rim was pulled
const SPARE = 0.055; // metres that the leg behind must have left before the front foot may go home over it
const LANDS = 0.055; // S  seconds before the hit at which the front foot is down
const REAR = 0.6; // metres from the ball of the rear foot to the hips that a lunge can stretch to
let LEAD = 0.8; export const setLead = (v) => { LEAD = v; }; // share of half a stride by which a walking foot lands ahead
const FROM = new Map(Object.entries(POSES).map(([n, v]) => [v, n.replace(/Fork$/, '')])), FIGHTERS = ['murmillo', 'secutor', 'provocator', 'thraex', 'hoplomachus', 'retiarius'], SIZE = 45, SPRUNG = 36, CODE = 43; // the last two numbers of a pose name a clip and a moment
// Relative to the retargeted ACCAD B3 walk. The attendant moves
// briskly, the referee takes measured steps, and the shield bearer
// keeps a wider base. Chest and pelvis corrections supplement the take.
const WALK_STYLE = {
  attendant: { length: 1.012, width: .073, shift: .008, twist: .008, roll: .017, pitch: .021, shoulder: .023 },
  referee:   { length: 1.055, width: .079, shift: .011, twist: .004, roll: .014, pitch: .007, shoulder: .045 },
  fighter:   { length: .987, width: .098, shift: .017, twist: .007, roll: .019, pitch: .013, shoulder: .062 }
};
const QUICK = [11, 11, 11, 11, 11, 11, 12, 12, 12, 10, 10, 10, 20, 20, 20, 18, 18, 18, 16, 16, 16, 16, 16, 16, 15, 15, 15, 20, 20, 20, 16, 16, 16, 16, 16, 16], HALF = { act: 0.075, guard: 0.11, step: 0.085, walk: 0.13, base: 0.2 }; // seconds in which half of a change is done
const STEADY = new Set(['high', 'drop', 'side', 'brace', 'duck', 'pushed']); // moves in which the board is there to take a blow
// S  how the men wait. rest: seconds in which arms or legs do nothing; of: how often the point probes, draws a circle, the shield is set anew, the point changes its line, the fist comes forward beside the shield and stays there, is drawn up to the ribs; size: how large all of it is.
// arm: how far the hand with the weapon wanders all the while, in arm lengths (across, up, forward) and degrees (point to the side, up), and how quickly
const ALIVE = { murmillo: { rest: [0.12, 0.42], of: [2, 1, 4, 2, 4, 3], size: 1.1, arm: { far: [0.04, 0.06, 0.09], turn: [5, 7], pace: 0.9 } }, secutor: { rest: [0.1, 0.35], of: [2, 1, 4, 2, 4, 3], size: 1.2, arm: { far: [0.04, 0.06, 0.09], turn: [5, 7], pace: 1.05 } }, provocator: { rest: [0.12, 0.4], of: [2, 2, 3, 2, 3, 3], size: 1.1, arm: { far: [0.04, 0.06, 0.07], turn: [6, 6], pace: 0.9 } }, thraex: { rest: [0.05, 0.28], of: [2, 4, 3, 2, 2, 2], size: 1.35, arm: { far: [0.05, 0.05, 0.06], turn: [8, 7], pace: 1.2 } }, hoplomachus: { rest: [0.08, 0.32], of: [5, 2, 3, 3, 2, 2], size: 1.25, arm: { far: [0.03, 0.05, 0.08], turn: [3, 3], pace: 0.95 } }, retiarius: { rest: [0.05, 0.28], of: [5, 2, 0, 4, 2, 0], size: 1.1, arm: { far: [0.03, 0.04, 0.06], turn: [3, 3], pace: 1.1 } } };
const pulse = (u, a, b) => (u < a ? ease(u / a) : u < b ? 1 : 1 - ease((u - b) / (1 - b)));
// places of the numbers as in cur: 0-2 hips, 6-8 breast, 12-14 right hand in arm lengths, 15, 16 the weapon to the left and up in degrees, 21-23 shield, 24-26 its turn
const DEEDS = {
  probe: { T: 0.42, go(w, u, s, k, m) { const p = pulse(u, 0.35, 0.5) * k, two = m.modeL === 2 ? 0.7 : 1; w[14] += 0.24 * p * two; w[13] += 0.05 * s * p; w[16] += (s > 0 ? -4 : 5) * p - (m.kind === 'thraex' ? 12 * p : 0); w[7] += 6 * p; w[6] += 3 * p; w[2] += 0.03 * p; } },
  circle: { T: 0.8, go(w, u, s, k, m) { const a = u * 2 * PI * s, p = Math.min(1, 4 * u, 4 * (1 - u)) * k, q = m.gear?.weapon?.length > 1 ? 0.45 : 1; w[15] += 13 * q * sin(a) * p; w[16] += 10 * q * (cos(a) - 0.3) * p; w[12] += 0.03 * sin(a) * p; w[13] += 0.04 * cos(a) * p; } },
  reset: { T: 0.5, go(w, u, s, k) { const p = pulse(u, 0.3, 0.45) * k; w[22] += 0.055 * p; w[23] += (s > 0 ? 0.05 : -0.02) * p; w[24] += -2 * p; w[25] += 6 * s * p; w[8] += -1.5 * p; w[1] += -0.012 * p; } },
  line: { T: 0.75, go(w, u, s, k, m) { const p = pulse(u, 0.25, 0.75) * k, q = m.gear?.weapon?.length > 1 ? 0.6 : 1; w[13] += 0.09 * s * p; w[16] += -9 * s * q * p; w[12] += 0.03 * p; w[1] += s > 0 ? 0 : -0.02 * p; w[22] += -0.03 * s * p; } },
  // the fist leaves the hip and comes forward past the edge of the board, looks for a gap, and goes home; or it is drawn up under the shoulder, as if the blow were coming
  threat: { T: 0.95, go(w, u, s, k, m) { const p = pulse(u, 0.28, 0.62) * k, two = m.modeL === 2 ? 0.45 : m.gear?.weapon?.length > 1 ? 0.6 : 1; w[14] += 0.36 * p * two; w[13] += (0.10 + 0.05 * s) * p * two; w[12] += 0.03 * s * sin(u * 9) * p; w[16] += -4 * p * two; w[7] += 7 * p; w[6] += 2 * p; w[2] += 0.02 * p; } },
  cock: { T: 0.9, go(w, u, s, k, m) { const p = pulse(u, 0.3, 0.6) * k, two = m.modeL === 2 ? 0.4 : 1; w[13] += 0.24 * p * two; w[14] -= 0.12 * p * two; w[12] += 0.04 * p; w[16] += (m.gear?.weapon?.length > 1 ? -5 : 5) * p; w[7] -= 7 * p; w[1] -= 0.015 * p; } },
  // the other comes on: the point goes down between them and the shield up, he sets himself
  level: { T: 0.7, go(w, u, s, k, m) { const p = pulse(u, 0.22, 0.6), two = m.modeL === 2 ? 0.7 : 1; w[14] += 0.20 * p * two; w[16] += (m.kind === 'thraex' ? -24 : m.gear?.weapon?.length > 1 ? -5 : -3) * p; w[13] += 0.05 * p; w[22] += 0.05 * p; w[23] += 0.05 * p; w[1] -= 0.035 * p; w[2] += 0.02 * p; w[6] += 4 * p; } },
};
const NOMOVE = new Set(['raise', 'lower', 'threat']), cached = new Map(); let ALL = null; export const useMoves = (m) => { ALL = m; cached.clear(); };
const shot = (c) => !!c.from && !c.loop && c.name.startsWith('all/') && c.n > 4; // moves of every man out of the files that came later; four pictures are a pose, not a move
const factsOf = (c) => ({ name: c.name.slice(4), clip: c, hit: c.hit, by: c.by, aim: c.aim, meet: c.meet, ready: c.ready, free: c.free ?? c.time, keys: [] }); // for a man without a kit: referees, attendants
export function heroKit(kind, M = ALL) { // moves with the same facts as KIT in arena_man.js
  if (!FIGHTERS.includes(kind)) return undefined; if (cached.has(kind)) return cached.get(kind); const code = (c, t) => { const a = F(SIZE); a[CODE] = c.id + 1; a[CODE + 1] = t; const o = frame(); M.feet(c, t, o); a.set([o.foot[0], o.foot[1], -o.foot[5], o.foot[6], o.foot[3] / RAD, -o.foot[8] / RAD, 0], 36); return a; }; const g = code(M.get(`${kind}/guard`), 0); g[CODE] = 0; g.clip = `${kind}/guard`; const o = { guard: g, moves: {} };
  for (const c of Object.values(M.clips)) { const all = c.name === 'all/takeblow' || shot(c), n = all ? c.name.slice(4) : c.name.slice(kind.length + 1); if ((!all && !c.name.startsWith(`${kind}/`)) || c.loop || NOMOVE.has(n)) continue; const at = c.hit ?? c.meet ?? c.time * 0.4; o.moves[n] = { name: n, clip: c, hit: c.hit, by: c.by, aim: c.aim, meet: c.meet, ready: c.ready ?? (c.hit ? max(0.1, c.hit - (c.by ?? 0.2) * 1.6) : undefined), free: c.free ?? min(c.time, (c.hit ?? c.meet ?? 0.3) + 0.35), keys: [[0, g], [at, code(c, at)], [at + 0.03, code(c, at + 0.03)], [at + 0.1, code(c, at + 0.1)], [c.time, g]] }; } cached.set(kind, o); return o;
}
const V = F(3), Q = F(4), A = F(4), NEXT = frame(), SOON = frame();
export class HeroMan extends Man {
  constructor(kind, joints, gear, opt = {}) {
    super(kind, joints, gear, opt); this.M = opt.moves ?? ALL; if (!this.M) throw new Error('hero_moves: call useMoves(await loadMoves()) first'); this.body = new HeroBody(joints, gear); this.kit = heroKit(kind, this.M); this.names = base(kind, this.M); this.fighter = !!this.kit; this.base = this.kit?.guard ?? POSES.stand; this.was = null;
    this.walkStyle = WALK_STYLE[kind] ?? WALK_STYLE.fighter;
    this.paceOn = false;
    this.walkShift = 0;
    this.carryLag = this.travel = this.bank = this.twist = this.support = this.turnLead = this.absorb = this.balance = this.swingBack = this.swingOut = this.crossStep = 0;
    this.f = frame(); this.body.L = this.f.q; this.prev = { q: F(NQ * 4), hip: F(3), curl: F(2) }; this.old = { q: F(NQ * 4), hip: F(3) }; this.dq = F(NQ * 3); this.wq = F(NQ * 3); this.dh = F(3); this.wh = F(3); this.dc = F(2); this.half = 0.1; this.blend = 0; this.head2 = F(4); this.eyes = F(2); this.toeYaw = F(2); this.toePitch = F(2); this.now = null; this.ct = 0; this.rate = 1; this.intro = null; this.lastDt = 1 / 60; this.idleN = 0; this.hooks = []; this.sway = F(6); this.scaleLeg = this.body.legs / this.M.leg; this.cur.fill(0); this.fidgetT = rnd(4, 9); this.blink = 0; this.saccade = F(3); this.fixWas = F(3); this.lean = F(SPRUNG); this.pant = 0; this.droop = 0; /* set by the fight when it is over: how hard he fights for breath, 0 to 1; how far the raised left arm has sunk, radians */ this.live = F(SPRUNG); this.want9 = F(SPRUNG); this.wary = 0; this.capped = 0; this.acc = F(2); this.hw = F(3); this.hv = F(3); this.ha = F(3); this.ht = F(3); this.hipOn = false; this.short = 0; this.last2 = 1; this.load = F(2); this.load[0] = 0.5; this.next = -1; this.rest2 = 9; this.even = 0; this.tilt = F(4); this.face2 = F(4); this.faceOn = false; for (const f of this.feet) { f.tipV = 0; f.piv = 0; f.y0 = 0; }
  }
  // ---- orders
  meaning() { const b = this.base; if (b === this.kit?.guard) return null; const n = FROM.get(b) ?? b.name; if (!n && b[CODE]) return b; return this.names[n ?? 'stand'] ?? this.names.stand; }
  setBase(name, pace = 0.42) { const p = typeof name === 'string' ? POSES[name] ?? ((HeroMan.extra ??= {})[name] ??= Object.assign(F(SIZE), { name })) : name; if (p === this.base) return; this.base = p; this.pace = pace; }
  // the run of a blow: it gathers speed sooner than recorded and arrives less like a whip, and a weapon that struck something stays there for a moment
  beat(t) { const h = this.act.hit; if (!h) return t; if (t < h) { if (this.act.clip.ready !== undefined) return t; const u = t / h; return h * u * (1.45 - 0.45 * u); } return this.struck ? min(t, h + (t - h) - 0.032 * (1 - exp(-(t - h) / 0.045))) : t; }
  play(name, speed = 1) { const k = this.M.clips[`all/${name}`], m = this.kit?.moves[name] ?? (k && shot(k) ? factsOf(k) : null); if (!m) throw new Error(`arena: ${this.kind} cannot ${name}`); this.act = m; this.struck = this.checkBlade = false; this.t = name === 'pushed' ? 0.12 : 0; this.shoveT = 0; if (name === 'pushed' || name === 'brace') this.shoved = 0.9; this.speed = speed; this.whooshed = false; this.lunged = this.drawn = this.homed = false; if (!m.hit) this.carry = undefined; this.intro = null; this.enter(m.clip, this.t, name === 'foiled' ? 0.13 : name.startsWith('hit') ? 0.045 : m.clip.half ?? HALF.act); return m; } // a wound is not waited for: back and arms are where it throws them within a tenth of a second
  // breaks off what he is doing; the spring back to the guard carries on from the pose he is in. true if there was something to break off
  cancel(half = 0.1) { if (!this.act) return false; this.preparing = false; this.act = null; this.wasAct = false; this.idle(half); return true; }
  left(mode) { if (mode === this.modeL) return; this.keepPose(); this.modeL = mode; this.fresh = true; }
  jolt(x, y, z, k = 1, at = null) { const v0 = at && this.modeL === 1 ? this.vel.slice() : null; super.jolt(x, y, z, k * 2.4, at); if (v0) this.heft(v0); // the pull back to the clip is stiff: a blow has to be this strong to push a breast back by a hand's breadth
    if (!this.act && this.fighter && this.base === this.kit.guard && hypot(x, z) * k > 1.25 && this.kit.moves.stagger) this.play('stagger', 1.15); }
  // A shield has weight: what a blow gave to the body since v0 does not come at once but over a tenth of a second, the board turns less than a light one would, and what it does not turn goes into the shoulder and the hips
  heft(v0, more = 1) {
    const p = this.body.plate, big = p && p.hh > 0.36, T = big ? 0.13 : 0.05, d = F(SPRUNG); for (let i = 0; i < SPRUNG; i++) { d[i] = this.vel[i] - v0[i]; this.vel[i] = v0[i]; } const turn = big ? 0.5 : 0.95, lost = (abs(d[24]) + abs(d[25])) * (1 - turn) * 0.0016; d[24] *= turn; d[25] *= turn; const back = min(d[2], d[23]) < 0 ? -1 : 1, body = more * clamp(hypot(d[0], d[2]) / 1.2); d[2] += back * (0.35 + lost) * body; d[23] += back * lost * 1.2; d[1] -= 0.22 * body; (this.blows ??= []).push({ t: 0, T, d });
  }
  bear(dt) { const l = this.blows; if (!l?.length) return; for (const b of l) { const u = clamp(b.t / b.T); b.t += dt; const w = clamp(b.t / b.T), g = (cos(PI * u) - cos(PI * w)) / 2; for (let i = 0; i < SPRUNG; i++) this.vel[i] += b.d[i] * g; } if (l[0].t >= l[0].T) l.shift(); }
  // the rim is caught and pulled: the shield swings open like a door, stays open for a fifth of a second and draws his shoulder after it. x, z: the way to the man who pulls
  pry(x, z, at) { if (this.modeL !== 1 || !this.lever(at, ...this.own(x, z))) return; this.pried = { t: 0, s: PRY() }; }
  own(x, z) { const c = cos(this.yaw), s = sin(this.yaw); return [x * c - z * s, x * s + z * c]; }
  // ---- what a man does while he waits. The fight says every step that he is in one (wary, seconds); then arms and legs each find themselves something to do, with short rests between.
  show(name, side = rnd() < 0.5 ? -1 : 1) { const d = DEEDS[name]; if (d) this.deed = { d, t: 0, T: d.T * rnd(0.85, 1.2), s: side, k: rnd(0.8, 1.15), name }; }
  alive(dt) {
    const L = this.live, w = this.want9.fill(0), A = ALIVE[this.kind], on = A && this.wary > 0 && !this.act && this.base === this.kit.guard && this.modeR && !this.intro; this.wary -= dt; let r = 13;
    if (on) {
      if (this.deed) { const q = this.deed; q.t += dt; if (q.t > q.T) { this.deed = null; this.idleA = rnd(A.rest[0], A.rest[1]); } else q.d.go(w, q.t / q.T, q.s, q.k * A.size, this); } else if ((this.idleA = (this.idleA ?? rnd(0.5)) - dt) < 0) { let x = rnd(A.of.reduce((p, q) => p + q)), i = 0; while (i < 5 && (x -= A.of[i]) > 0) i++; this.show(['probe', 'circle', 'reset', 'line', 'threat', 'cock'][i]); }
      if (this.sway2) { const q = this.sway2; q.t += dt; if (q.t > q.T) { this.sway2 = null; this.idleB = rnd(A.rest[0], A.rest[1]) * 0.8; } else { w[0] += q.x; w[1] += q.y; w[2] += q.z; w[7] += q.turn; w[6] += q.bow; } } else if ((this.idleB = (this.idleB ?? rnd(0.5)) - dt) < 0) { const x = rnd(-1, 1), z = rnd(-1, 1); this.sway2 = { t: 0, T: rnd(0.35, 0.8), x: (0.02 * Math.sign(x) + 0.03 * x) * A.size, z: (0.014 * Math.sign(z) + 0.036 * z) * A.size, y: -rnd(0, 0.03) * A.size, turn: 5 * rnd(-1, 1), bow: 3 * z }; }
    } else { this.deed = this.sway2 = null; if ((!this.kind || this.base !== this.kit?.guard) && this.wary > 0 && !this.act && !this.now.raw) { r = 5; /* a referee, or a fighter whose work is done: his weight goes over to the other leg */ const q = (this.sway2r ??= { t: 9, T: 0 }); if ((q.t += dt) > q.T) { q.t = 0; q.T = rnd(0.9, 2.3); q.s = -(q.s ?? 1); q.x = q.s * rnd(0.03, 0.065); q.y = -rnd(0, 0.025); q.turn = rnd(-7, 7); q.bow = rnd(0, 6); } w[0] = q.x; w[1] = q.y; w[7] = q.turn; w[6] = q.bow; w[8] = -q.s * 2.5; } }
    // referees and attendants: a man who walks fast holds himself upright, and when he brakes his breast stays behind his feet. The bent back of `watch` is for him who stands. busy: src/intro/men.js leads his trunk and hands itself
    if (this.kind === 'referee' && !this.gait && !this.act && !this.now.raw && !this.busy) { const v = this.speedNow, brakes = clamp((v - hypot(this.wantX, this.wantZ)) / 0.7); const on = v > 0.05 ? (this.vx * sin(this.yaw) + this.vz * cos(this.yaw)) / v : 0; w[6] -= (5 * clamp(v / 0.7) + 3 * brakes) * on; r = 9; }
    // the hand with the weapon never sleeps, whatever the feet and the board do: it wanders, slowly, in the guard of its type, and in a block as well
    const a3 = this.act, up3 = A && this.wary > 0 && this.modeR && !this.intro && this.kit && this.base === this.kit.guard && (!a3 || (this.modeL === 1 && /^(high|drop|side|brace)$/.test(a3.name))); if (up3) { const q = (this.hand9 ??= { p: Array.from({ length: 6 }, () => rnd(6.28)), t: 0, r: rnd(0.85, 1.15) }), B9 = A.arm; q.t += dt * q.r * B9.pace; const f = (i, a, b) => 0.65 * sin(q.t * a + q.p[i]) + 0.35 * sin(q.t * b + q.p[(i + 2) % 6]), k = a3 ? 0.7 : 1; w[12] += B9.far[0] * k * f(0, 4.1, 7.3); w[13] += B9.far[1] * k * f(1, 5.3, 8.9); w[14] += B9.far[2] * k * f(2, 4.7, 9.7); w[15] += B9.turn[0] * k * f(3, 4.4, 8.1); w[16] += B9.turn[1] * k * f(4, 5.1, 7.7); }
    if (this.pried) { const q = this.pried; q.t += dt; if (q.t > OPEN || this.modeL !== 1) this.pried = null; else { r = 60; const h = q.t < 0.05 ? 1.25 : 1; w[25] += 20 * q.s * h; w[23] += 0.09; w[21] -= 0.03; w[7] -= 17 * h; w[6] += 12; w[2] += 0.05; } }
    const k = 1 - exp(-dt * r); for (let i = 0; i < SPRUNG; i++) L[i] += (w[i] - L[i]) * k;
  }
  place(x, z, yaw, y = this.y) { this.walkShift = this.carryLag = this.travel = this.bank = this.twist = this.support = this.turnLead = this.absorb = this.balance = this.swingBack = this.swingOut = this.crossStep = 0; this.reaction = null; this.preparing = false; this.strideRoom = this.even = 0; this.pant = this.droop = 0; Object.assign(this, { x, z, y, yaw, vx: 0, vz: 0, turnV: 0, wantX: 0, wantZ: 0, wantYaw: yaw, act: null, gait: false, shown: true, gone: false, mixT: 9, intro: null, moving: null }); this.free[0] = this.free[1] = null; this.cur.fill(0); this.vel.fill(0); this.live.fill(0); this.blows = null; this.pried = null; this.fix.fill(0); this.dq.fill(0); this.wq.fill(0); this.dh.fill(0); this.wh.fill(0); this.dc.fill(0); this.blend = 0; this.acc.fill(0); this.hipOn = this.faceOn = false; if (this.beam) this.beam.on = false; this.poles = []; this.load[0] = 0.5; this.load[1] = 0; this.next = -1; this.rest2 = 9; this.stop = null; this.last2 = 1; this.tilt.fill(0); this.was = this.base; const b = this.meaning(); this.now = b && b[CODE] ? this.M.byId[b[CODE] - 1] : this.M.get(b ? b[0] : `${this.kind}/guard`); this.ct = this.now.loop ? rnd(this.now.time) : this.now.time; this.M.sample(this.now, this.ct, this.f); if (this.pacer) this.pacer.on = false; this.paceOn = false; if (this.mayPace() && !this.inGuard()) this.M.gait.standing(this.f); this.feetFrom(this.f); for (let i = 0; i < 2; i++) { const f = this.feet[i]; this.want(i, 0, V); f.x = V[0]; f.z = V[1]; f.yaw = V[2]; f.on = true; f.y = 0; f.tip = this.f.foot[i * 5 + 4]; f.since = 9; f.strike = 0; f.tipV = 0; f.piv = 0; f.turnStep = false; f.plan = false; } this.keepPose(); this.solve(0); }
  feetFrom(o) { const s = this.stance, f = o.foot, k = this.scaleLeg; s[0] = f[0] * k; s[1] = f[1] * k; s[2] = -f[5] * k; s[3] = f[6] * k; s[4] = f[3] / RAD; s[5] = -f[8] / RAD; }
  // ---- changes: the difference between the old pose and the new clip dies away like a spring, with the speed the body had
  keepPose() { this.prev.q.set(this.f.q); this.prev.hip.set(this.f.hip); this.prev.curl.set(this.f.curl); }
  enter(clip, t, half) { if (this.now === clip && !this.act) { this.ct = t; } this.now = clip; this.ct = t; this.half = half; this.fresh = true; }
  carryOver(dt) { // called with this.f holding the new clip at this moment
    const { f, prev: last, old, dq, wq } = this, back = max(1e-3, this.lastDt); for (let i = 0; i < NQ; i++) { const p = i * 4, r = i * 3; let s = 0; for (let k = 0; k < 4; k++) s += last.q[p + k] * f.q[p + k]; const g = s < 0 ? -1 : 1; Q[0] = -f.q[p]; Q[1] = -f.q[p + 1]; Q[2] = -f.q[p + 2]; Q[3] = f.q[p + 3]; for (let k = 0; k < 4; k++) A[k] = last.q[p + k] * g; qm(T0, 0, A, 0, Q, 0); ql(dq, r, T0, 0); Q[0] = -old.q[p]; Q[1] = -old.q[p + 1]; Q[2] = -old.q[p + 2]; Q[3] = old.q[p + 3]; qm(T0, 0, last.q, p, Q, 0); ql(V, 0, T0, 0); for (let k = 0; k < 3; k++) wq[r + k] = clamp(V[k] / back, -14, 14) * 0.9; }
    for (let k = 0; k < 3; k++) { this.dh[k] = last.hip[k] - f.hip[k]; this.wh[k] = clamp((last.hip[k] - old.hip[k]) / back, -1.5, 1.5) * 0.9; } this.dc[0] = last.curl[0] - f.curl[0]; this.dc[1] = last.curl[1] - f.curl[1]; this.blend = 1; this.fresh = false; void dt;
  }
  settle(dt) {
    if (!this.blend) return; const { dq, wq, f } = this; let most = 0; const die = (d, w, i, half) => { const y = 1.386 / half, e = exp(-y * dt), j = w[i] + d[i] * y; d[i] = e * (d[i] + j * dt); w[i] = e * (w[i] - j * y * dt); };
    const hurt = this.act?.name.startsWith('hit'), trunk = hurt ? 0.045 : max(0.12, this.half * 1.5), arm = hurt ? 0.13 : this.half, /* the blow throws the trunk; the arm with the shield sinks after it, and not onto the blade */ hips = max(0.14, this.half * 1.7); for (let i = 0; i < NQ; i++) { const h = i < 6 ? trunk : i < 10 || i === QS ? arm : this.half; for (let k = i * 3; k < i * 3 + 3; k++) { die(dq, wq, k, h); most = max(most, abs(dq[k])); } }
    for (let i = 0; i < 3; i++) { die(this.dh, this.wh, i, hips); f.hip[i] += this.dh[i]; } const e = exp((-1.386 / this.half) * dt); this.dc[0] *= e; this.dc[1] *= e; f.curl[0] += this.dc[0]; f.curl[1] += this.dc[1];
    for (let i = 0; i < NQ; i++) { qe(T0, 0, dq[i * 3], dq[i * 3 + 1], dq[i * 3 + 2]); qm(T1, 0, T0, 0, f.q, i * 4); f.q.set(T1, i * 4); } if (most < 4e-4 && hypot(...this.dh) < 2e-4) this.blend = 0;
  }
  // ---- which clip runs now
  choose(dt) {
    const M = this.M, v = this.speedNow, k = this.kind; if (this.was !== this.base) { const a = this.was, b = this.meaning(), from = this.was2; this.was = this.base; if (!this.act) { const down = b && !b[CODE] && b[2], up = from && from[2]; if (down && !(up === down)) { const spent = this.pace > 0.8; this.intro = { clip: M.get(down), t: down === 'all/kneelDown' ? 0.35 : spent ? 0.26 : 0, rate: down === 'all/kneelDown' ? 1.45 : 1.3, to: b[0], spent }; this.enter(this.intro.clip, this.intro.t, 0.14); } else if (up && !down) { const c = M.get(from[3] ?? up), own = !!from[3]; this.intro = { clip: c, t: own ? 0 : c.time, rate: own ? 1 : -1.3, to: null }; this.enter(c, this.intro.t, 0.16); } else { this.intro = null; this.idle(HALF.base * clamp(0.42 / max(this.pace, 0.2), 0.6, 1.6)); } } this.was2 = b && !b[CODE] ? b : null; void a; }
    if (this.act) { this.moving = null; this.ct = this.beat(this.t); return; } // a step before the blow is over: its feet are those of the blow from now on
    if (this.intro) { const I = this.intro; I.t += dt * (I.spent ? (I.t < 0.56 ? 0.85 : I.t < 0.66 ? 0.4 : 1.15) : I.rate); /* a man whose legs fail (pace above 0.8) sinks, holds himself up for a moment, and drops */ this.ct = I.t; if (I.rate > 0 ? I.t >= I.clip.time - 0.03 : I.t <= 0.25) { this.intro = null; this.idle(0.16); } return; }
    const b = this.meaning(), walks = this.gait && !(b === null && !this.walks); if (walks) { const c = M.get(b ? (b[CODE] ? `${k}/carry` : b[1]) : `${k}/carry`); if (this.now !== c) { const same = this.now?.name.includes('walk') || this.now?.name.includes('carry'); if (same) this.enter(c, (this.ct / this.now.time) * c.time, HALF.walk); else this.setOff(c); }
      // ACCAD B3 covers 1.66 m per two steps. Scale the comfortable
      // step to the rig and shorten it on bends and at procession speed.
      const regular = this.regularWalk(c);
      const leg = this.scaleLeg;
      const room = 1 - .19 * ease(clamp(abs(this.turnV)/1.9));
      const length = this.firstPerson || this.busy ? 1 : this.walkStyle.length;
      const stride = min(.84*leg, (.37*leg + .25*v)*length) * room;
      // Blend back to shorter, quicker steps at a jog to avoid
      // overreaching the trailing leg on the way out onto the sand.
      const quick = this.fighter ? min(.66*leg,.34*leg+.19*v) : min(.64*leg,.31*leg+.18*v);
      const L = regular ? stride + (quick-stride)*ease((v-1.9)/.65) : .42 + .21*v;
      // Do not slow a foot to half-time in mid-air when braking. He
      // still has to get that foot underneath him before he settles.
      const stopping = regular && !this.firstPerson && !this.busy && hypot(this.wantX, this.wantZ) < .15;
      this.rate = clamp((c.time * v) / (2 * L), stopping ? 1.06 : .5, regular ? 2.55 : 1.7);
      this.moving = c;
    }
    else if (b === null && this.moving && this.stepClip === this.moving) { // the steps of a fighter: the clip runs so that its feet lift and land with his
      const c = this.moving, air = this.feet[0].on ? (this.feet[1].on ? -1 : 1) : 0, to = (x) => { let d = x - this.ct; d -= c.time * Math.floor(d / c.time + 0.25); return d; }; if (air >= 0) { const f = this.feet[air], s = c.steps.find((q) => q[0] === air), d = to(s[1] + s[2]); this.rate = clamp(d / max(dt, f.T - f.t), 0.3, 3); } else { const s = c.steps.find((q) => q[0] === 1 - this.last2), d = to(s[1]); this.rate = clamp(d / 0.09, 0, 1.6); if (this.rest2 > 0.2) { this.moving = null; this.idle(0.17); } } }
    else { if (this.moving) { this.moving = null; this.idle(HALF.guard); } this.rate = 1; const c = this.now; if (c.loop && b === null && (this.fidgetT -= dt) < 0) { this.fidgetT = rnd(5, 11); const bounce = this.light && this.fatigue < 0.7 && M.clips[`${k}/bounce`]; this.idleN = Math.floor(rnd(bounce ? 5 : 3)); const d = this.idleN > 2 ? bounce : M.get(`${k}/${this.fatigue > 0.82 && this.clockOut ? 'tired' : ['guard', 'guard2', 'guard3'][this.idleN]}`); if (d !== c) this.enter(d, rnd(d.time), 0.22); } if (b && b[CODE]) { const d = M.byId[b[CODE] - 1]; if (this.now !== d) this.enter(d, b[CODE + 1], HALF.guard); this.ct = b[CODE + 1]; return; } }
    const t0 = this.ct; this.ct += dt * this.rate; const c = this.now; if (c.loop && this.ct >= c.time) this.ct -= c.time; else if (!c.loop) this.ct = min(this.ct, c.time); this.stepsOf(c, t0, this.ct);
  }
  regularWalk(c) {
    if (!this.fighter) return c.name === 'people/walk' || c.name === 'referee/walk' || c.name === 'staff/rakewalk' || c.name === 'staff/palmwalk';
    return this.fighter && (c.name.endsWith('/carry') || c.name === 'people/walk' || c.name.endsWith('/palmWalk') || c.name.endsWith('/palmRun'));
  }
  // the first step of a walk is a short one: the foot that is further back swings through at once
  setOff(c) { const F2 = this.feet, back = (f) => (f.x - this.x) * sin(this.yaw) + (f.z - this.z) * cos(this.yaw); let i = !F2[0].on ? 0 : !F2[1].on ? 1 : back(F2[0]) < back(F2[1]) ? 0 : 1; const s = c.steps.find((q) => q[0] === i), f = F2[i], skip = 0.45 * s[2]; this.next = -1; this.enter(c, (s[1] + skip) % c.time, HALF.walk); if (f.on || f.plan) { this.begin(f, i, 0.4, 0.3); f.clip = c; f.len = 0.42 * c.time - skip; } else { f.clip = c; f.len = 0.42 * c.time; } }
  idle(half) { const b = this.meaning(); const c = this.M.get(b ? (b[CODE] ? this.M.names[b[CODE] - 1] : b[0]) : `${this.kind}/guard`); this.enter(c, b?.[CODE] ? b[CODE + 1] : c.loop ? rnd(c.time) : 0, half); }
  // feet lift when they lifted in the recording; where they come down is worked out for the ground covered now
  stepsOf(c, t0, t1) { if (!c.steps || !this.gait || this.moving !== c) return; const r = this.act ? this.speed : this.rate; for (const [i, a, T] of c.steps) { const hit = t1 >= t0 ? a > t0 && a <= t1 : a > t0 || a <= t1; const f = this.feet[i], o = this.feet[1 - i]; if (hit) f.due = 0.16; else if (!(f.due > 0)) continue; else f.due -= abs(t1 - t0) / r; if (f.on && (o.on || o.t > (this.gait ? 0.92 : 0.75) * o.T)) { f.due = 0; const cycle = this.moving === c ? c.time / r : 0, air = min(T / r, cycle ? cycle * (this.gait ? 0.42 : 0.6) : 9); this.begin(f, i, max(0.12, air), cycle ? (cycle - air) / 2 : 0); f.clip = c; f.len = air * r; } } }
  want(i, ahead, out, lead = 0) { return super.want(i, ahead, out, lead); }
  steps(dt) {
    if (this.now.raw) return this.rawFeet(dt); this.rawT = 0;
    const F2 = this.feet, v = this.speedNow, along = v > 0.05 ? (this.vx * sin(this.yaw) + this.vz * cos(this.yaw)) / v : 0; this.clock += dt; const walked = this.gait; this.gait = !!this.walks && (this.gait ? v > 0.2 && along > 0.4 : v > 0.4 && along > 0.75); void walked;
    if (!this.gait) this.plan(dt); else { this.next = -1;
      const c = this.now; for (let i = 0; i < 2; i++) { const f = F2[i], o = F2[1 - i]; if (!f.on || !(f.pull > 0.035 && hypot(f.x - this.x, f.z - this.z) > 0.3) || f.since < 0.05) continue; if (!o.on) { o.T = max(o.t + 0.05, o.T - dt * 1.2); if (o.len) o.len = o.T * this.rate; continue; } // no leg is pulled out straight: that foot goes at once and comes down where the recording has it
        const s = c === this.moving && c.steps?.find((q) => q[0] === i); f.pull = 0; f.due = 0; if (s) { let r = s[1] + s[2] - this.ct; r -= c.time * Math.floor(r / c.time); if (r > 0.65 * c.time || r < 0.12) r = 0.42 * c.time; this.begin(f, i, r / this.rate, (c.time - r) / this.rate / 2); f.clip = c; f.len = r; } else { this.begin(f, i, 0.3, 0.2); f.clip = null; } break; }
      if (F2[0].on && F2[1].on) { let best = -1, worst = 0.8; for (let i = 0; i < 2; i++) { const f = F2[i]; if (f.since < 0.06) continue; this.want(i, 0.12, V); const e = hypot(V[0] - f.x, V[1] - f.z) * (this.last2 === i ? 0.8 : 1); if (e > worst) { worst = e; best = i; } } if (best >= 0) { this.begin(F2[best], best, 0.3, 0.09); F2[best].clip = null; } } }
    // Exact critically damped spring. Euler integration rang at 30 Hz and diverged at 15 Hz.
    const walk = this.gait && this.regularWalk(this.now);
    const tip2 = (f, w, k) => {
      // Entrance attendants have authored steps timed to the 60 Hz toe spring.
      // Substep it at low frame rates so a late frame cannot overshoot.
      if (!this.fighter && !walk) {
        const n = Math.max(1, Math.ceil(dt * 60)), h = dt / n;
        for (let j = 0; j < n; j++) {
          f.tipV += (k * k * (w - f.tip) - 2 * k * f.tipV) * h;
          f.tip += f.tipV * h;
        }
        return;
      }
      const offset = f.tip - w, impulse = f.tipV + k * offset, decay = exp(-k * dt);
      f.tip = w + (offset + impulse * dt) * decay;
      f.tipV = (f.tipV - k * impulse * dt) * decay;
    };
    for (let i = 0; i < 2; i++) { const f = F2[i], c = this.f.foot, tip = c[i * 5 + 4]; if (f.on) { f.since += dt; f.y = 0; f.strike = 0; let w = walk ? clamp(tip, 0, .7) : tip; if (!this.gait && tip < 0.03) w = 0; if (!this.gait && !this.act && this.fighter) w = min(w, 0.35);
        if (walk && !this.act) {
          // ACCAD B3: the ball stays planted as the pelvis passes it.
          // Let the heel rise progressively, before leg reach forces it up.
          const back = ((this.x-f.x)*sin(this.yaw) + (this.z-f.z)*cos(this.yaw))/this.scaleLeg;
          const push = .16*ease((back+.06)/.25) + .52*ease((back-.15)/.29);
          const roll = ease((v-.35)/.8)*(1-ease((v-1.9)/.65));
          w = max(w*ease(f.since/.12), roll*push);
        }
        if (!this.act && !this.firstPerson && (F2[1-i].turnStep || (walk || !this.gait && !this.preparing) && abs(this.turnV) > .6)) {
          // Release the heel as the other foot steps around. The ball
          // remains fixed, preventing the knee twisting past the toes.
          const yaw = this.yaw + (i ? -this.stance[5] : this.stance[4]) * RAD;
          const slip = wrap(yaw - f.yaw);
          f.yaw += clamp(slip, -2.9 * dt, 2.9 * dt) * ease((abs(slip) - .22) / .4);
          w = max(w, .19 * ease(abs(slip) / .6));
        } else if (f.piv > 0) { f.piv = max(0, f.piv - dt / f.pT); const e = ease3(1 - f.piv); f.yaw = f.py + wrap(f.pg - f.py) * e; w = max(w, 0.10 * sin(PI * (1 - f.piv)) + (i ? 0.06 : 0)); } tip2(f, w, this.gait ? 34 : 22); continue; }
      if (f.plan) { f.t += dt; const p = clamp(f.t / f.T); if (p < 0.8) { this.aim(i, f.T - f.t, f.lead, V); if (f.goal) { V[0] = f.goal[0]; V[1] = f.goal[1]; } const k = f.turnStep ? (1 - exp(-dt * 22)) : !this.fighter ? (1 - exp(-dt * 18)) * (1 - ease((p - .48) / .31)) : (1 - exp(-dt * 18)) * (1 - ease(clamp((p - 0.42) / 0.38))); f.tx += (V[0] - f.tx) * k; f.tz += (V[1] - f.tz) * k; f.ty += wrap(V[2] - f.ty) * k; } const e = ease3(p); f.x = f.sx + (f.tx - f.sx) * e; f.z = f.sz + (f.tz - f.sz) * e; f.yaw = f.sy + wrap(f.ty - f.sy) * e; // Peel off the sand early and flatten the foot into the plant.
        if (!this.fighter && !f.goal && !this.act) {
          const arc = sin(PI * p ** .88);
          f.y = .92 * f.high * arc ** 1.65 + f.y0 * (1 - e);
          tip2(f, (f.st + f.peel) * (1 - ease((p - .22) / .53)), 28);
        } else if (this.fighter && !f.goal && (!this.act || this.preparing || f.blow === this.act)) {
          const drive = f.blow === this.act && !!this.act;
          const arc = sin(PI * p ** (drive ? .86 : .94));
          f.y = f.high * (drive ? 1.12 : .86) * arc ** 1.45 + f.y0 * (1 - e);
          tip2(f, (f.st + f.peel + (drive ? .22 : .09)) * (1 - ease(clamp((p - .23) / .54))), 36);
        } else {
          f.y = f.high * sin(PI * p ** 0.9) ** 2 + f.y0 * (1 - e);
          tip2(f, p < 0.4 ? f.st + f.peel : i && this.fighter ? 0.14 : 0.0, 26);
        } if (p >= 1) this.land(f, i, v); continue; }
      if (f.clip && f.clip === this.moving && f.len) { const q = f.t / f.T; f.T = max(0.12, f.len / this.rate); f.t = q * f.T; f.lead = ((f.clip.time / this.rate - f.T) / 2) * (this.gait ? LEAD : 1); } f.t += dt; const p = clamp(f.t / f.T);
      const remains = max(0, f.T - f.t), stride = f.gw && f.clip && this.regularWalk(f.clip);
      // The ground target is the ball, not the ankle. Centre the
      // ankle's travel around the hip so the back leg can push off
      // without being dragged forward by the reach constraint.
      const settle = stride ? ease(clamp((v-.35)/.8))*clamp((2.55-v)/.65) : 0;
      this.want(i, remains, V, f.lead + settle*(.13*f.lead + .058*this.scaleLeg));
      const turn = stride && !this.act && !this.firstPerson ? this.corner(i, remains, V) : 0;
      if (stride && !this.firstPerson && !this.busy && !this.act && !turn && p < .8 && hypot(this.wantX, this.wantZ) < .15)
        this.brake(i, p, V);
      this.beside(V);
      // A foot leaving a walk must finish its stride rather than snap
      // sideways to the new idle stance. During a turn give it room to steer.
      const lock = stride && !walk;
      const k = (1 - exp(-dt * (16 + 9 * turn))) * (lock ? 1 - ease((p - .35 - .36 * turn) / .4) : 1);
      f.tx += (V[0] - f.tx) * k; f.tz += (V[1] - f.tz) * k; f.ty += wrap(V[2] - f.ty) * k; const e = ease3(p), g = walk || stride ? e : f.gw ? .35 * p + .65 * ease(p) : e, h = sin(PI * p), y9 = f.y; f.x = f.sx + (f.tx - f.sx) * g; f.z = f.sz + (f.tz - f.sz) * g; f.yaw = f.sy + wrap(f.ty - f.sy) * e; const mine = f.clip && f.clip === this.now; f.y = mine ? max(c[i * 5 + 2], 0.012 * h) * ease(min(p, 1 - p) * 6) : f.high * h;
      // The clip clock can run ahead of a foot that had to wait for
      // support. Keep the toe clear of the sand until its own landing.
      if (walk) {
        // Early heel lift, low toe passing the support ankle, then
        // dorsiflex to present the heel as the shin reaches forward.
        // Two clearance peaks in B3: toe-off, then the toes turn up
        // for contact. The ball passes low between them.
        const push = .069*ease(p/.24)*(1-ease((p-.24)/.36));
        const reach = .068*ease((p-.59)/.28)*(1-ease((p-.87)/.13));
        const lift = (.019*h + push + reach)*this.scaleLeg;
        const original = max(f.y,.062*h);
        f.y = original + (lift-original)*settle;
      }
      f.y += f.y0 * (1 - e); if (f.y - y9 > 1.6 * dt) f.y = y9 + 1.6 * dt; else if (p < 0.97 && y9 - f.y > 1.6 * dt) f.y = y9 - 1.6 * dt;
      if (walk) {
        // Keep the toes up through heel strike. The support spring then
        // lowers them to the sand over the first tenth of stance.
        const peel = .81*(1-ease((p-.10)/.48));
        const strike = .31*ease((p-.55)/.25);
        const recorded = clamp(tip,-.12,.76)*(1-ease((p-.65)/.35));
        tip2(f, recorded + (peel-strike-recorded)*settle, 40);
      }
      else if (mine) tip2(f, tip, 34); else tip2(f, 0.2 * h, 26);
      if (p >= 1) this.land(f, i, v); }
    // where his weight is: 0 on the left foot, 1 on the right. It goes over to the standing foot before the other one lifts, and on to the new foot as it lands
    const L = this.load, a = F2[0].on ? (F2[1].on ? -1 : 1) : 0; let w = 0.5; if (this.next >= 0) w = this.next ? 0 : 1; else if (a >= 0 && !this.gait) { const p = F2[a].t / F2[a].T; w = a ? 0 : 1; if (p > 0.45) w += (0.5 - w) * ease((p - 0.45) / 0.55) * (v > 0.5 ? 1.5 : 1); } L[1] += (196 * (w - L[0]) - 26 * L[1]) * dt; L[0] += L[1] * dt;
  }
  land(f, i, v) { f.on = true; f.y = 0; f.since = 0; f.slip = 0; f.clip = null; f.turnStep = false; f.plan = false; this.rest2 = 0; this.emit?.('step', f.x, f.z, f.yaw, this.gait ? 0.4 : clamp(v * 0.6 + 0.2)); }
  // Predict the remaining yaw of a turn from the same acceleration used
  // by update. On a standing turn the opening foot leads the hips, with
  // a short step around the ball of the foot that's still on the ground.
  pivotLead(r) {
    const gap = wrap(this.wantYaw - this.yaw);
    const rate = min(this.turnRate, sqrt(36 * abs(gap)));
    return clamp(gap, -rate * r, rate * r);
  }
  // Step into the resting stance during the last swing. A braking
  // stride should not leave both feet needing another adjustment.
  brake(i, p, out) {
    const b = this.meaning();
    if (b?.[CODE] || b?.[2]) return;
    const c = this.M.get(b ? b[0] : `${this.kind}/guard`), j = i * 5;
    this.M.feet(c, 0, NEXT);
    const x = NEXT.foot[j] * this.scaleLeg, z = NEXT.foot[j + 1] * this.scaleLeg;
    const cy = cos(this.yaw), sy = sin(this.yaw);
    const t = min(.23, this.speedNow / (2 * this.accel) + .035);
    const k = 1 - ease((p - .55) / .25);
    out[0] += k * (this.x + t * this.vx + x * cy + z * sy - out[0]);
    out[1] += k * (this.z + t * this.vz - x * sy + z * cy - out[1]);
    out[2] += k * wrap(this.yaw + NEXT.foot[j + 3] - out[2]);
  }
  // Walk around a corner instead of crossing the inside leg behind
  // the outside one. The planted leg stays there for the other foot's
  // next push, so allow for the remaining turn after touchdown too.
  corner(i, t, out) {
    const turn = this.pivotLead(t + .17);
    const k = ease((abs(turn) - .01) / .22);
    if (!k) return 0;
    const yaw = this.yaw + turn, c = cos(yaw), n = sin(yaw);
    const sx = i ? -1 : 1, other = this.feet[1-i];
    const x = out[0] - other.x, z = out[1] - other.z;
    const width = sx * (c * x - n * z);
    // Only steer outward. The outside foot is already clear and
    // drawing it in would leave both legs on one side of the hips.
    const open = sx * clamp(.173 * this.scaleLeg - width, 0, .38);
    out[0] += open * c * k;
    out[1] -= open * n * k;
    out[2] += wrap(yaw + sx * .12 - out[2]) * k;
    return k;
  }
  // where foot i has to come down: the ground he will have covered by then, and half of what he covers while he stands on it
  aim(i, r, lead, out) {
    const pivot = !!this.feet[i].turnStep;
    const wx = this.wantX, wz = this.wantZ, g = r - (1 - exp(-9 * r)) / 9, s = this.stance, yaw = this.yaw + (pivot ? this.pivotLead(r + .105) : clamp(wrap(this.wantYaw - this.yaw), -0.7, 0.7) * min(1, r * 4)), c = cos(yaw), n = sin(yaw), E0 = this.evened(i), sx = (i ? -s[2] : s[0]) + E0[0], sz = (i ? s[3] : s[1]) + E0[1]; let dx = this.vx * r + (wx - this.vx) * g + wx * lead, dz = this.vz * r + (wz - this.vz) * g + wz * lead; const S = this.stop; if (S && this.ph - S[2] < 0.05) { const X = S[0] - this.x, Z = S[1] - this.z, l = hypot(X, Z), d = hypot(dx, dz); if (d > l + 0.02) { const k = (l + 0.02) / d; dx *= k; dz *= k; } }
    out[0] = this.x + dx + sx * c + sz * n; out[1] = this.z + dz - sx * n + sz * c; out[2] = yaw + (i ? -s[5] : s[4]) * RAD * (1 - E0[2]); const f = this.feet[i]; if (f.plan && f.add) { out[0] += f.add * n; out[1] += f.add * c; } const q = this.feet[1 - i]; if (f.plan && q.on) { const x = out[0] - q.x, z = out[1] - q.z, l = hypot(x, z), most = this.act?.hit ? 1.02 : this.fighter ? 0.78 : 0.6; if (l > most) { out[0] = q.x + (x * most) / l; out[1] = q.z + (z * most) / l; } } // no wider than his legs allow
    if (pivot && q.on) {
      // Narrow the fore-and-aft stagger briefly to let the rear leg
      // catch up. The resting guard is recovered on the last step.
      const k = ease(abs(this.pivotLead(r + .2)) / .85);
      const sign = i ? -1 : 1;
      const x = (sign * .18 * this.scaleLeg - sx) * k;
      const z = -sz * .89 * k;
      out[0] += x * c + z * n;
      out[1] += z * c - x * n;
      out[2] += sign * .12 * k;
    }
    if (this.fighter && f.plan && q.on && (!this.act || this.preparing) && !this.gait && this.even < 1) {
      // The trailing foot closes the stance without passing the planted
      // foot. Measure across the facing at touchdown, including the turn.
      const side = wx * cos(this.yaw) - wz * sin(this.yaw);
      const turn = clamp(this.turnV * r, -.42, .42);
      const heading = this.yaw + turn, u = cos(heading), v = sin(heading);
      const sign = i ? -1 : 1;
      const width = sign * ((out[0] - q.x) * u - (out[1] - q.z) * v);
      const lateral = (1 - this.even) * ease(clamp((abs(side) - .12) / .48));
      // Backing up, bring the lead leg underneath the hips sooner.
      // Keep the rear leg staggered so it can push off for a counter.
      const back = -(wx * sin(this.yaw) + wz * cos(this.yaw));
      if (back > .15) {
        const gather = (1 - this.even) * ease(clamp((back - .15) / .8)) * (i ? .045 : -.095);
        out[0] += gather * v;
        out[1] += gather * u;
      }
      if (lateral > 0) {
        // Square the stance on a circle. The outside foot reaches out
        // far enough for the hips to travel over it as the other gathers.
        const depth = sign * ((out[0] - q.x) * v + (out[1] - q.z) * u);
        const square = clamp(depth - .31 * this.scaleLeg, 0, .22) * lateral * sign;
        out[0] -= square * v;
        out[1] -= square * u;
        const span = sign * side > 0 ? min(.74, .36 + abs(side) * .32) : .15;
        const open = max(0, span * this.scaleLeg - width) * lateral * sign;
        out[0] += open * u;
        out[1] -= open * v;
        out[2] += lateral * (heading - yaw);
      }
    }
    if (this.fighter && !this.act && !this.firstPerson && !this.preparing && f.plan && q.on && !f.goal && !pivot && abs(this.turnV) > .6) {
      // Leaving a walk for a staggered guard, plant the front leg on
      // its own side of the rear foot, even as the retreat winds down.
      const heading = this.yaw + this.pivotLead(r + .16);
      const u = cos(heading), v = sin(heading), sign = i ? -1 : 1;
      const span = sign * ((out[0] - q.x) * u - (out[1] - q.z) * v);
      const shift = sign * clamp(.14 * this.scaleLeg - span, 0, .24);
      out[0] += shift * u;
      out[1] -= shift * v;
    }
    if (!this.fighter && f.plan && q.on && !f.goal) {
      // Gather the trailing foot beneath him, never through the standing leg.
      // Moving sideways takes a push into an open stance, then a short close.
      const sign = i ? -1 : 1, side = wx * c - wz * n;
      const weight = ease((abs(side) - .08) / .55);
      const width = sign * ((out[0] - q.x) * c - (out[1] - q.z) * n);
      // The ankle sits about 5 cm inboard of the ball on these turned-out feet.
      // Leave room for both sandals when the trailing leg closes.
      const open = sign * side > 0 ? min(.62, .35 + abs(side) * .27) : .235;
      const shift = sign * max(0, .09 + weight * (open - .09) - width);
      const depth = sign * ((out[0] - q.x) * n + (out[1] - q.z) * c);
      const square = weight * sign * clamp(depth - .17, 0, .18);
      out[0] += shift * c - square * n;
      out[1] -= shift * n + square * c;
      out[2] += weight * clamp(side * .22, -.26, .26);
    }
    if (!this.fighter && f.plan) { const x = out[0] - f.sx, z = out[1] - f.sz, l = hypot(x, z); if (l > STRIDE) { out[0] = f.sx + (x * STRIDE) / l; out[1] = f.sz + (z * STRIDE) / l; } } return this.beside(out); // a man who does not fight takes ordinary steps
  }
  // no foot comes down on a board or a blade that lies in the sand. litter: circles [x, z, radius] that the fight sets
  beside(out) { const l = this.litter; if (l) for (const [x, z, r] of l) { const a = out[0] - x, b = out[1] - z, d = hypot(a, b); if (d < r && d > 1e-3) { const k = min(r / d, 1 + 0.3 / d); out[0] = x + a * k; out[1] = z + b * k; } } return out; }
  // On the move he walks: one foot passes the other and both go equally far. In the guard the left foot stands half a metre ahead; carried along like that, one leg strides and the other is only drawn after it, and that looks like a limp.
  // So the faster he goes, the more of that half metre is taken out along his way (even: 0 in the guard, 1 on the move); across his way the feet stay as wide apart as they stand. out: metres to his left and forward, and the share of the turn of his toes that goes
  evened(i) {
    const o = EVEN, s = this.stance, k = this.act?.hit || this.act?.path || this.act?.clip.path ? 0 : this.even; o[0] = o[1] = o[2] = 0; if (!(k > 0)) return o; const w = hypot(this.wantX, this.wantZ), a = w > 0.15 ? this.wantX : this.vx, b = w > 0.15 ? this.wantZ : this.vz, l = hypot(a, b); if (l < 0.05) return o;
    const cy = cos(this.yaw), sy = sin(this.yaw), x = (a * cy - b * sy) / l, z = (a * sy + b * cy) / l, H = this.guardHip ??= this.middle(), mine = (i ? -s[2] : s[0]) * x + (i ? s[3] : s[1]) * z, hips = (H[0] * x + H[1] * z) * this.scaleLeg, go = (hips - mine) * k; /* both feet land under his hips as they travel, neither ahead nor behind */ o[0] = go * x; o[1] = go * z; o[2] = 0.6 * k * abs(z) * (i ? 1 : 0); return o;
  }
  middle() { const c = this.M.clips[`${this.kind}/go`] ?? this.M.get(`${this.kind}/guard`), o = [0, 0], n = 8; for (let i = 0; i < n; i++) { this.M.sample(c, (i / n) * c.time, SOON); o[0] += SOON.hip[0] / n; o[1] += SOON.hip[2] / n; } return o; } // where his hips are over the ground, on the mean
  strides(dt) { const w = max(hypot(this.wantX, this.wantZ), this.speedNow * 0.9), to = this.fighter && !this.gait && this.strideRoom ? this.strideRoom * ease(clamp((w - PACES.from) / (PACES.full - PACES.from))) : 0; this.even += (to - this.even) * (1 - exp(-dt * (to > this.even ? 14 : 15))); }
  // Steps outside a walk. The feet lead: the foot on the side he wants to go lifts first, the other follows, weight first over the foot that stays.
  plan(dt) {
    const F2 = this.feet, A = this.act, v = this.speedNow, w = hypot(this.wantX, this.wantZ), rush = A?.hit && this.speed > 0.05 ? (A.hit - this.t) / this.speed : 9, blow = !this.preparing && A?.hit && this.speed > 0.05 && rush > -0.12, both = F2[0].on && F2[1].on, vs = max(w, v * 0.8);
    // At a fast retreat the front foot otherwise reaches the end of the leg
    // and skids before its turn. Shorten both halves of the stride together.
    const retreat = -(this.wantX * sin(this.yaw) + this.wantZ * cos(this.yaw));
    const quickBack = ease(clamp((retreat - 1.35) / .37)), cadence = 1 - .14 * quickBack;
    if (both) this.rest2 += dt; else this.rest2 = 0;
    // Begin a stationary turn while he still has both legs under him.
    // Once the first step opens, alternate with the leg furthest behind.
    if (!A && !this.preparing && both && !this.firstPerson && !this.intro && vs < .38 && this.next < 0) {
      const turn = this.pivotLead(.38);
      if (abs(turn) > .27 || abs(this.turnV) > 1.15) {
        const heading = this.yaw + turn, s = this.stance;
        const dl = abs(wrap(heading + s[4] * RAD - F2[0].yaw));
        const dr = abs(wrap(heading - s[5] * RAD - F2[1].yaw));
        const i = this.rest2 > .16 && abs(dl - dr) < .24 ? (turn > 0 ? 0 : 1) : dl > dr ? 0 : 1;
        if (max(dl, dr) > .35 && F2[i].since > .07) {
          this.lift2(i, clamp(.31 - .03 * this.turnRate, .17, .24), 0, true);
          return;
        }
      }
    }
    const sy0 = sin(this.yaw), cy0 = cos(this.yaw), fore = (i) => (F2[i].x - this.hw[0]) * sy0 + (F2[i].z - this.hw[2]) * cy0, fr = fore(0) >= fore(1) ? 0 : 1;
    if (A?.name === 'pushed' && this.shoveT < 0.5) { // thrown back: the rear foot catches him first, then the front one is drawn after it
      const q = this.caught9 ??= 0; if (!q && this.shoveT >= 0.065) { this.next = -1; const f = F2[1 - fr], o = F2[fr], v9 = hypot(this.vx, this.vz) || 1, ux = this.vx / v9, uz = this.vz / v9; this.lift2(1 - fr, 0.19, 0.03); const l = clamp(0.38 - max(0, ((this.hw[0] - f.x) * -ux + (this.hw[2] - f.z) * -uz) - 0.45), 0.24, 0.38); f.goal = [f.x + ux * l, f.z + uz * l]; if (!o.on) { o.goal = [o.x, o.z]; Object.assign(o, { plan: true, clip: null, sx: o.x, sz: o.z, sy: o.yaw, tx: o.x, tz: o.z, ty: o.yaw, y0: o.y, high: 0, t: 0, T: 0.06 }); } this.caught9 = 1; } else if (q === 1 && this.shoveT > 0.28 && both) { this.next = -1; this.lift2(fr, 0.2, 0.05); this.caught9 = 2; } else if (q === 2 && both && F2[1 - fr].since > 0.12) { this.lift2(1 - fr, 0.2, 0.06); this.caught9 = 3; } return; }
    if (A?.name === 'voidBack') { const q = this.gone9 ??= { n: 0 }, c = A.clip, g = this.kit.guard, s = this.scaleLeg; if (!q.x) { const [l, f] = c.travel; q.x = [this.x + l * cy0 + f * sy0, this.z - l * sy0 + f * cy0, this.yaw]; } // the rear foot goes far back at once, the front foot after it: he lands as wide as he stood, not on one line
      const at = (i) => { const u = (i ? -g[38] : g[36]) * s, v = (i ? g[39] : g[37]) * s, cy = cos(q.x[2]), sy = sin(q.x[2]); return [q.x[0] + u * cy + v * sy, q.x[1] - u * sy + v * cy]; }, go = (i, T) => { this.next = -1; this.lift2(i, T, 0.03); F2[i].goal = at(i); };
      if (!q.n && F2[0].on && (F2[1].on || F2[1].plan)) { if (F2[1].on) go(1, 0.19); else { F2[1].goal = at(1); } q.n = 1; } else if (q.n === 1 && F2[1].on && F2[0].on && this.t > 0.12) { go(0, 0.2); q.n = 2; } if (q.n || this.t < 0.1) return; } else this.gone9 = null;
    this.caught9 = 0;
    if (A?.name === 'foiled' && both && !this.homed && this.t > 0.1 && this.t < 0.4 && F2[1 - fr].room > SPARE) { const g = this.kit.guard; if (hypot(F2[0].x - F2[1].x, F2[0].z - F2[1].z) > hypot(g[36] + g[38], g[37] - g[39]) + 0.1) { this.homed = true; this.next = -1; this.lift2(fr, 0.24, 0.02); return; } } // beaten aside: the front foot comes home at once
    if (A?.name === 'foiled' && both && this.t < 0.06 && (F2[1 - fr].room < SPARE || hypot(F2[0].x - F2[1].x, F2[0].z - F2[1].z) < 0.8 * this.scaleLeg)) { const r = hypot(F2[0].x - this.hw[0], F2[0].z - this.hw[2]) > hypot(F2[1].x - this.hw[0], F2[1].z - this.hw[2]) ? 0 : 1; if (hypot(F2[r].x - this.hw[0], F2[r].z - this.hw[2]) > 0.46 * this.scaleLeg) { this.next = -1; this.lift2(r, 0.2, 0.02); return; } } // beaten aside in a long step: the foot behind comes after him
    if (both && !blow && !(A?.hit && this.t < A.hit + 0.35) && F2[fr].since > 0.03) { // he does not lean back from a foot that he left standing: the front foot comes after the hips at once
      const k = this.scaleLeg, wide = hypot(F2[0].x - F2[1].x, F2[0].z - F2[1].z), f = fore(fr), back = (this.x - this.hw[0]) * sy0 + (this.z - this.hw[2]) * cy0; const go9 = this.even * 0.2 * k; /* a stride is wider than a shuffle, and no foot goes twice */ if (!(this.even > 0.5 && fr === this.last2) && ((wide > 0.75 * k + go9 && f > 0.38 * k + go9) || f > 0.46 * k + go9)) { this.next = -1; this.lift2(fr, 0.17, 0.03); F2[fr].add = -clamp(back - 0.05, 0, 0.2); return; } }
    if (!both) { const a = F2[0].on ? 1 : 0, s = F2[1 - a]; if (s.on && s.slip > 0.002 && a !== (A?.clip.lead ?? 0)) { if (F2[a].T - F2[a].t > 0.06 && !(this.even > 0.5 && !A?.hit)) F2[a].T -= dt * 1.5; s.slip = max(0, s.slip - dt * 0.05); } } // the standing foot begins to drag: the other comes down sooner
    if (blow && !this.lunged) this.next = -1;
    if (this.next >= 0) { this.wait2 -= dt; if (!both) this.next = -1; else if (this.wait2 <= 0) { const i = this.next; this.next = -1; const e = A?.hit ? 0 : this.even, t0 = this.nextT * 0.5 + 0.03, t1 = this.nextT * .5 + PACES.both[0] * cadence - .052 * quickBack; this.lift2(i, this.nextT, t0 + (t1 - t0) * e); } return; }
    if (both) for (let i = 0; i < 2; i++) if ((F2[i].slip > 0.025 && F2[i].since > 0.03) || (!A && F2[i].room < 0.024 && F2[i].since > 0.1)) { if (this.even > 0.5 && !A?.hit) { if (i === this.last2) continue; this.next = -1; const Ts = cadence * clamp(PACES.air[0] - PACES.air[1] * vs, 0.26, 0.37); this.lift2(i, Ts, Ts * 0.5 + PACES.both[0] * cadence - .052 * quickBack); return; } this.next = -1; this.lift2(i, 0.2, 0.04); return; } // a foot that is pulled along steps up, or better a moment before the leg is at its end
    const thigh = (i) => hypot(F2[i].x - this.hw[0], F2[i].z - this.hw[2]), l = A?.clip.lead ?? 0, o = 1 - l, set = A?.clip.ready !== undefined ? A.clip.hit - A.clip.ready + 0.04 : 0.34; // l: the foot that goes with the blow, the right one when he passes
    if (blow && !l && !this.lunged && !this.drawn && !F2[1].on && F2[1].plan && F2[1].t < 0.6 * F2[1].T) { this.drawn = true; F2[1].add = this.gather(A.clip, (F2[1].tx - this.x) * sin(this.yaw) + (F2[1].tz - this.z) * cos(this.yaw)); } // that step is on its way already: it goes further
    // A release during a lead step uses that footfall for the strike.
    // Keep its current position and shorten the remaining swing to contact.
    if (blow && !this.lunged && rush > 0 && !F2[l].on && F2[l].plan && !F2[l].goal) {
      this.lunged = 1;
      F2[l].blow = A;
      F2[l].lead = 0;
    }
    // Passing blows reach the target earlier in the recorded swing.
    const plant = LANDS + (l ? .035 : 0);
    if (blow && this.lunged === 1 && !F2[l].on && F2[l].plan && F2[l].blow === A) { const q = F2[l], T = q.t + max(0.02, rush - plant); if (T < q.T) q.T = max(T, q.T - dt * 8); } // it was lifted while the arm still went back, and the blow comes sooner than it looked then
    if (!both && blow && !l && this.lunged === 1 && F2[1].on && F2[1].room < 0.035 && v > 0.8 && F2[0].t > 0.5 * F2[0].T) { this.lift2(1, 0.2, 0.03); return; } // a long lunge: the rear foot has pushed him off and comes after him
    if (!both) { const a = F2[0].on ? 1 : 0, s = 1 - a; if (F2[s].on && !blow && thigh(s) > 0.52 && F2[a].t > 0.8 * F2[a].T && v > 1) this.lift2(s, 0.2); return; }
    if (blow && !l && !this.lunged && !this.drawn && rush > 0.26) { // the rear foot closes up first, as far as this blow will carry him past the reach of that leg
      const far = this.gather(A.clip, (F2[1].x - this.x) * sin(this.yaw) + (F2[1].z - this.z) * cos(this.yaw)); if (far > 0.03 || thigh(1) > 0.46) { this.drawn = true; this.lift2(1, clamp(rush - set, 0.12, 0.17), 0.02); F2[1].add = far; return; } }
    if (blow) { // the front foot belongs to the blow; the rear one may follow when the body has gone far. It stands before the blade arrives: the weight goes onto it, then comes the turn, then the hand
      if (rush > 0.08 && !this.lunged && (rush < set || (w > 0.5 && rush < set + 0.16) || (thigh(l) > 0.45 && this.ct > A.ready - 0.03))) { this.lift2(l, max(0.1, rush - plant), 0); F2[l].blow = A; return; } if (this.lunged && (thigh(o) > 0.63 || F2[o].room < 0.02) && F2[l].since > 0.01) this.lift2(o, 0.22, 0.05); return; }
    if (A?.hit && this.lunged === 1 && this.t > A.hit) { const q = F2[l], k = (q.x - this.x) * sin(this.yaw) + (q.z - this.z) * cos(this.yaw), home = l ? -this.kit.guard[39] : this.stance[1]; if (this.t > A.hit + 0.1 + 0.1 * this.speed && k > home + 0.05) { this.lunged = 2; this.lift2(l, l ? 0.34 : 0.24, 0.02); return; } if (this.t < A.hit + 0.35) { if (thigh(o) > 0.63) this.lift2(o, 0.22, 0.03); return; } } // back out of the lunge: the foot that went forward pushes off first
    const E9 = A?.hit ? 0 : this.even, first = this.rest2 > 0.16 ? 1 : 0, Ta = clamp(0.33 - 0.1 * vs, 0.18, 0.33), Tb = cadence * clamp(PACES.air[0] - PACES.air[1] * vs, 0.27, 0.37) - 0.07 * first, dsa = clamp(0.1 - 0.05 * vs, 0.025, 0.1), dsb = cadence * clamp(PACES.both[0] - PACES.both[1] * vs, 0.05, 0.12); // a stride takes longer than a shuffle; the first one is quick, or he would answer late
    // A guarded shuffle opens quickly and gathers before the next push.
    const across = abs(this.wantX * cy0 - this.wantZ * sy0);
    const shuffle = this.fighter && (!A || this.preparing) ? (1 - E9) * ease(clamp((max(across, retreat) - .18) / .65)) : 0;
    const circle = shuffle * ease(clamp((across - .35) / .55));
    const sidestep = this.fighter ? 0 : ease((across - .14) / .65);
    const settle = !this.firstPerson && !this.fighter && !A && w < .1;
    const T = settle ? .22 : Ta + (Tb - Ta) * E9 - shuffle * .035 - circle * .025 - .048 * sidestep;
    const ds = settle ? .055 : dsa + (dsb - dsa) * E9 - shuffle * .015 - circle * .02 - .024 * sidestep;
    const since = min(F2[0].since, F2[1].since); if (since < ds) return;
    const go = w > 0.15 || v > 0.2, e = [0, 0], f = [0, 0], S = this.stance; let i = -1;
    for (let k = 0; k < 2; k++) { this.aim(k, 0.2, go ? 0.05 : 0, V); const ex = V[0] - F2[k].x, ez = V[1] - F2[k].z; e[k] = hypot(ex, ez); f[k] = wrap(V[2] - F2[k].yaw); if (go) { const ux = (w > 0.15 ? this.wantX : this.vx) / (w > 0.15 ? w : v), uz = (w > 0.15 ? this.wantZ : this.vz) / (w > 0.15 ? w : v); e[k] = max(ex * ux + ez * uz, e[k] * 0.45); } }
    if (go) { const fresh = this.rest2 > 0.16 || this.last2 === undefined, cy = cos(this.yaw), sy = sin(this.yaw), ux = w > 0.15 ? this.wantX : this.vx, uz = w > 0.15 ? this.wantZ : this.vz, bx = ux * cy - uz * sy, bz = ux * sy + uz * cy, lead = (S[0] + S[2]) * bx + (S[1] - S[3]) * bz >= 0 ? 0 : 1, turn = fresh ? lead : 1 - this.last2; if (e[turn] > 0.045) i = turn; else if (e[1 - turn] > 0.075) i = 1 - turn; }
    else { const lim = A ? 0.10 : this.fighter ? 0.07 : 0.085, q = [0, 1].map((k) => e[k] + max(0, abs(f[k]) - 0.5) * 0.2); const k = q[0] > q[1] ? 0 : 1; if (q[k] > lim && F2[k].since > 0.12) i = k; }
    if (i >= 0) { const fresh = this.rest2 > 0.16; this.next = i; this.nextT = T + (go ? 0 : 0.02) + min(0.08, e[i] * 0.08) * (1 - E9) * (1 - .85 * sidestep); this.wait2 = fresh ? clamp(0.09 - 0.03 * vs, 0.04, 0.09) : 0.012; if (!A && this.fighter && go && this.base === this.kit.guard) this.stepping(i); return; }
    // small turns: the foot turns on its ball
    if (!blow) for (let k = 0; k < 2; k++) if (!(F2[k].piv > 0) && !(F2[1 - k].piv > 0.4) && abs(f[k]) > 0.13) { const q = F2[k]; q.piv = 1; q.py = q.yaw; q.pg = q.yaw + clamp(f[k], -0.6, 0.6); q.pT = clamp(0.16 + abs(f[k]) * 0.3, 0.18, 0.32); break; }
  }
  // how far the rear foot (rear: where it stands, metres ahead of him) has to come up so that its leg still reaches when this blow lands. carry: the ground the fight wants him to cover, if it says so
  gather(c, rear) { const ahead = this.carry ?? min(0.4, max(0, this.wantX * sin(this.yaw) + this.wantZ * cos(this.yaw)) * 0.42); return clamp(ahead + this.hipAt(c) - rear - REAR, 0, 0.28); }
  // how far ahead of the middle of his feet the hips are when this blow lands
  hipAt(c) { if (c.hipZ === undefined) { this.M.sample(c, c.hit, SOON); c.hipZ = SOON.hip[2]; } return c.hipZ * this.scaleLeg; }
  lift2(i, T, lead = T * 0.5 + 0.03, pivot = false) { const f = this.feet[i]; this.begin(f, i, T, lead); f.turnStep = pivot; f.blow = null; f.plan = true; f.add = 0; f.goal = null; f.piv = 0; f.clip = null; f.lead = lead; this.aim(i, T, lead, V); f.tx = V[0]; f.tz = V[1]; f.ty = V[2]; f.high = clamp(0.022 + 0.07 * hypot(f.tx - f.x, f.tz - f.z), 0.024, 0.075); f.peel = this.fighter ? (i ? .22 : .05) : clamp(.05 + (f.tx - f.x) * sin(this.yaw) * .25 + (f.tz - f.z) * cos(this.yaw) * .25, .02, .24); }
  // into the clinch: the front foot goes first, as far as the hips will come, and the hips follow it
  // He does not walk away from a foot that still stands: 1 while it is near, less beyond far metres
  stood(u, v, far, over) { const w = hypot(u, v); let k = 1; if (w > 0.3) for (const f of this.feet) if (f.on) k = min(k, clamp(1 - (((this.x - f.x) * u + (this.z - f.z) * v) / w - far) / over, 0.3, 1)); return k; }
  press2(dx, dz, far) { const F2 = this.feet, i = (F2[0].x - F2[1].x) * dx + (F2[0].z - F2[1].z) * dz >= 0 ? 0 : 1, o = F2[1 - i]; if (!F2[i].on || !o.on) return; const x = this.wantX, z = this.wantZ, v = far / 0.3; this.next = -1; this.wantX = dx * v; this.wantZ = dz * v; this.lift2(i, 0.24, 0.09); this.wantX = x; this.wantZ = z; }
  // both feet under him: from here he can lunge
  get gathered() { const [a, b] = this.feet; const s = this.stance; return a.on && b.on && this.next < 0 && hypot(a.x - b.x, a.z - b.z) < hypot(s[0] + s[2], s[1] - s[3]) + 0.16; }
  // the clip that goes with a step of foot i in this direction, from the moment that foot lifts
  stepping(i) {
    const M = this.M, k = this.kind, cy = cos(this.yaw), sy = sin(this.yaw), w = hypot(this.wantX, this.wantZ), a = w > 0.15 ? this.wantX : this.vx, b = w > 0.15 ? this.wantZ : this.vz, x = a * cy - b * sy, z = a * sy + b * cy, on = (q) => (this.moving?.name === `${k}/${q}` ? 0.15 : 0), s = [['advance', z + on('advance')], ['retreat', -z + on('retreat')], ['left', x * 1.05 + on('left')], ['right', -x * 1.05 + on('right')]]; let n = s.sort((p, q) => q[1] - p[1])[0][0]; if (w > (/\/(dash|flee)$/.test(this.moving?.name) ? 1.14 : 1.30)) { if (n === 'advance' && M.clips[`${k}/dash`]) n = 'dash'; if (n === 'retreat' && M.clips[`${k}/flee`]) n = 'flee'; }
    if (this.even > 0.5 && M.clips[`${k}/go`]) n = z > 0.5 * w ? 'go' : z < -0.5 * w ? 'goback' : 'goside'; // he walks: a recorded walk, the same to the left and to the right
    const c = M.get(`${k}/${n}`), q = c.steps.find((r) => r[0] === i); if (!q) return; if (this.now !== c) this.enter(c, max(0, q[1] - 0.03), 0.1); else { let d = q[1] - this.ct; d -= c.time * Math.round(d / c.time); if (abs(d) > 0.16) this.enter(c, max(0, q[1] - 0.03), 0.11); } this.moving = this.stepClip = c; this.rest2 = 0;
  }
  begin(f, i, T, lead = 0) { f.turnStep = false; f.y0 = f.y; super.begin(f, i, T, lead); f.lead = lead; f.gw = this.gait; this.last2 = i; f.plan = false; f.piv = 0; if (!this.preparing && i === (this.act?.clip.lead ?? 0) && !this.lunged) this.lunged = 1; if (this.fighter && !this.gait) f.high *= 0.7; }
  // a clip with a way of its own (voids, falls, stumbles) moves him; the wish of the fight waits until it is over
  led(dt) {
    const c = this.act?.clip, own = c?.path && !(this.act.name.startsWith('hit') && this.t > 0.42); if (c?.path && !own && this.t > this.act.free && hypot(this.wantX, this.wantZ) > 0.3) { this.ledBy = null; this.cancel(0.16); return; } if (c?.path && !own && this.ledBy) { this.ledBy = null; return; } // hurt, but he can give ground again
    if (!own || !(dt > 0)) { if (this.ledBy) { this.ledBy = null; this.wantX = this.wantZ = 0; } return; }
    if (this.act.name === 'pushed') { // a shove is a blow: he is fastest at once, then his feet catch him
      const t = this.shoveT = (this.shoveT ?? 0) + dt, [l, f] = c.travel, v = t < 0.9 ? 2.9 * min(1, t / 0.05) * exp(-t / 0.34) : 0, cy = cos(this.yaw), sy = sin(this.yaw), x = l * v, z = f * v; const X = x * cy + z * sy, Z = -x * sy + z * cy, h = t > 0.1 ? this.stood(X, Z, 0.45, 0.15) : 1, q = this.held3 = t > 0.1 ? h + ((this.held3 ?? 1) - h) * exp(-dt * 20) : 1; this.vx = this.wantX = X * q; this.vz = this.wantZ = Z * q; this.acc.fill(0); this.ledBy = c; return; }
    const p = c.path, at = (t, k) => { let i = 1; while (i < p.length - 1 && p[i][0] < t) i++; const a = p[i - 1], b = p[i], u = clamp((t - a[0]) / (b[0] - a[0])); return a[k] + (b[k] - a[k]) * u; }, t0 = this.t, t1 = t0 + dt * this.speed, x = (at(t1, 1) - at(t0, 1)) / dt, z = (at(t1, 2) - at(t0, 2)) / dt, cy = cos(this.yaw), sy = sin(this.yaw);
    this.vx = this.wantX = x * cy + z * sy; this.vz = this.wantZ = -x * sy + z * cy; this.acc.fill(0); this.ledBy = c;
  }
  // men who lie, sit or kneel have their feet where the clip has them, not where a standing man would set them
  rawFeet(dt) {
    this.rawT = (this.rawT ?? 0) + dt; const k = 1 - exp(-dt * (8 + 90 * min(1, this.rawT / 0.25))), c = this.f.foot, s = this.scaleLeg, cy = cos(this.yaw), sy = sin(this.yaw); this.next = -1;
    for (let i = 0; i < 2; i++) { const f = this.feet[i], j = i * 5, x = c[j] * s, z = c[j + 1] * s; f.x += (this.x + x * cy + z * sy - f.x) * k; f.z += (this.z - x * sy + z * cy - f.z) * k; f.y += (c[j + 2] * s - f.y) * k; f.yaw += wrap(this.yaw + c[j + 3] - f.yaw) * k; f.tip += (c[j + 4] - f.tip) * k; f.on = !!(this.f.on & (1 << i)); f.since = 9; f.clip = null; f.turnStep = false; f.plan = false; f.piv = 0; f.tipV = 0; }
  }
  update(dt) {
    if (!this.shown) return; this.ph += dt; if (this.shoved > 0) this.shoved -= dt; this.led(dt); const A2 = this.acc, soft = 1 - exp(-dt * 26); const hold = !this.gait && !this.act?.clip?.path ? this.stood(this.wantX, this.wantZ, 0.4, 0.12) : 1; let ax = (this.wantX * hold - this.vx) * 11, az = (this.wantZ * hold - this.vz) * 11; const a = hypot(ax, az), m = this.accel; if (a > m) { ax *= m / a; az *= m / a; } A2[0] += (ax - A2[0]) * soft; A2[1] += (az - A2[1]) * soft; // a body gathers speed, it does not have it
    this.vx += A2[0] * dt; this.vz += A2[1] * dt; for (const f of this.feet) if (f.on && !this.gait) { const h = this.hipOn, dx = (h ? this.hw[0] : this.x) - f.x, dz = (h ? this.hw[2] : this.z) - f.z, d = hypot(dx, dz); const far = this.act?.clip.path ? 0.22 : 0; if (d > 0.48 + far) { const out = (this.vx * dx + this.vz * dz) / d, top = max(0.05, 0.64 + far - d) * 9; if (out > top) { const k = (out - top) / d; this.vx -= dx * k; this.vz -= dz * k; } } } // no further than a leg is long, and not with a jerk
    this.x += this.vx * dt; this.z += this.vz * dt;
    const gap = wrap(this.wantYaw - this.yaw), tv = clamp(gap * 7, -this.turnRate, this.turnRate); this.turnV += clamp(tv - this.turnV, -18 * dt, 18 * dt); this.yaw += this.turnV * dt;
    if (this.act) { const t0 = this.t; this.t += dt * this.speed; const c = this.act.clip; if (!this.whooshed && c.whoosh !== undefined && this.t > c.whoosh) { this.whooshed = true; this.emit?.('whoosh', this.x, this.z, c.speed ?? 5, 1); } if (this.t > c.time - 0.02) { this.act = null; this.idle(0.15); this.fidgetT = rnd(4, 9); } void t0; void c; } else if (this.now && this.kit && this.wasAct) { this.idle(HALF.guard); } this.wasAct = !!this.act;
    this.choose(dt); const M = this.M, f = this.f; this.layers(); this.old.q.set(this.prev.q); this.old.hip.set(this.prev.hip); this.keepPose(); M.sample(this.now, this.ct, f); if (this.paceOn && goes(this.now)) { const c = middle(M, this.now, frame); f.q.set(c.q); f.hip.set(c.hip); } this.arms(); if (this.fresh) this.carryOver(dt); this.settle(dt); this.lastDt = dt; this.pacing(dt);
    // where the feet belong: a blow is read a little ahead, walking uses the middle of the stride
    if (this.gait) { const s = this.stance, k = this.scaleLeg; const width = this.regularWalk(this.now) && !this.firstPerson && !this.busy ? this.walkStyle.width : .085; s[0] = width * k; s[1] = 0.03; s[2] = width * k; s[3] = 0.03; s[4] = 6; s[5] = 7; } else if ((this.moving || this.preparing) && this.fighter) { M.feet(M.get(`${this.kind}/guard`), 0, NEXT); this.feetFrom(NEXT); } else { if (this.act) { M.feet(this.now, clamp(this.act.hit && this.t < this.act.hit ? this.act.hit : this.ct + 0.12, 0, this.now.time), NEXT); this.feetFrom(NEXT); } else this.feetFrom(f); } if (!this.paceOn) { this.strides(dt); this.steps(dt); } this.bear(dt); this.alive(dt);
    const recoil = this.reaction?.step(dt);
    if (this.reaction && !recoil) this.reaction = null;
    const c = this.cur, v = this.vel, b = this.base[CODE] > 0 && !FROM.has(this.base) ? this.base : null; for (let i = 0; i < SPRUNG; i++) { const w = QUICK[i], g = (b ? b[i] : 0) + this.lean[i] + this.live[i] + (this.entrancePose?.[i] ?? 0) + (recoil?.[i] ?? 0); v[i] += (w * w * (g - c[i]) - 1.1 * w * v[i]) * dt; c[i] += v[i] * dt; } for (let i = 0; i < 3; i++) this.fix[i] *= exp(-dt * 13); this.fixWas.set(this.fix);
    const rate = 1.7 + 2.6 * this.fatigue + 0.9 * this.pant; this.breath += dt * rate; this.solve(dt);
  }
  // Follow the feet actually on the sand, including short lateral steps where
  // the torso clip is a stationary watch or guard. Keep both hands on props.
  transfer(dt, L, cy, sy) {
    const [left, right] = this.feet;
    const walking = this.gait && this.regularWalk(this.now);
    const free = !this.act && !this.intro && !this.preparing && !this.now.raw &&
      (walking || (!this.gait && (!this.fighter || this.base === this.kit.guard)));
    const follow = 1 - exp(-dt * 13);
    const effort = free ? clamp(this.speedNow / 1.25) : 0;
    this.travel += (effort - this.travel) * follow;
    const stance = left.on === right.on ? 0 : left.on ? 1 : -1;
    const lead = ((left.x - right.x) * sy + (left.z - right.z) * cy);
    const gap = wrap(this.wantYaw - this.yaw);
    const target = free ? clamp(.34 * this.turnV + .85 * gap, -1, 1) : 0;
    this.turnLead += (target - this.turnLead) * (1 - exp(-dt * 19));
    const stop = clamp((this.speedNow - hypot(this.wantX, this.wantZ)) / .8);
    const weight = free ? max(stop, .6 * abs(this.turnLead), .55 * clamp(hypot(...this.acc) / 5)) : 0;
    this.absorb += (weight - this.absorb) * (1 - exp(-dt * (weight > this.absorb ? 15 : 8)));
    const side = (this.vx * cy - this.vz * sy);
    const moving = max(this.travel, .80 * abs(this.turnLead));
    // Let weight peak as the free ankle passes the supporting foot.
    // Avoid holding a hard sideways lean until the instant of contact.
    const swingFoot = left.on ? right : left;
    const supportArc = walking && stance ? sin(PI*clamp(swingFoot.t/swingFoot.T)) : 0;
    const support = walking ? stance*(.3+.7*supportArc) : stance;
    this.support += (support * moving - this.support) * follow;
    const style = this.walkStyle;
    // Anticipate contact with the lead leg so filtered hip motion
    // starts crossing before the trailing foot leaves the sand.
    const transfer = .48*stance*supportArc + .72*clamp(lead*1.35,-1,1);
    const shift = walking && free ? transfer*moving*style.shift*(this.busy ? .35 : 1) : 0;
    this.walkShift += (shift-this.walkShift)*(1-exp(-dt*22));
    // In a side step the depth between the feet hardly changes.
    // The opening and gathering of the stance supply the missing beat.
    const width = (left.x - right.x) * cy - (left.z - right.z) * sy;
    const crossing = free && !walking ? clamp(side, -1, 1) : 0;
    const spread = crossing * clamp((width - .37) * 4.7, -1, 1);
    this.crossStep += (spread - this.crossStep) * follow;
    const loose = free && (this.now.name === 'people/stand' || this.now.name === 'people/stand2' || this.now.name === 'referee/watch');
    const swing = loose ? (this.busy ? .36 : this.kind === 'referee' ? .64 : 1) : 0;
    this.balance += (swing * moving - this.balance) * follow;
    this.swingBack += (swing * (.32 * this.twist + .15 * this.crossStep - .17 * this.turnLead) - this.swingBack) * follow;
    this.swingOut += (swing * (.09 * this.support + .055 * this.turnLead) - this.swingOut) * follow;
    this.twist += (clamp(lead * 1.65, -1, 1) * this.travel - this.twist) * follow;
    this.bank += ((free ? clamp(this.turnV * .32 + side * .22, -1, 1) : 0) - this.bank) * follow;
    if (this.act || this.intro || this.preparing || this.now.raw) return;
    const scale = this.busy ? .35 : walking ? 1 : this.fighter ? .58 : 1;
    const roll = this.support * scale, yaw = (this.twist + .74 * this.crossStep) * scale, turn = this.bank * scale;
    // Left is +X. The free hip drops, shoulders oppose the leading hip,
    // eyes lead the turn. Counter-roll the neck to steady the gaze.
    const hip = clamp((2.5 - this.speedNow) * 2);
    const swivel = this.turnLead * (this.busy ? .36 : this.fighter ? .58 : 1);
    // The recorded pelvis already leads the step. Keep its reversal
    // ahead of the chest, with less added twist up the spine than in guard.
    const turnHip = walking ? .023 : .058;
    const tiltHip = walking ? style.roll : .056;
    // ACCAD B3: shoulders tilt most near heel contact, well before
    // midstance. Let the ribcage follow the pelvis, then steady the head.
    const stride = walking && (this.now.name === 'people/walk' || this.now.name === 'referee/walk' ||
      (this.now.name.endsWith('/carry') && !this.fork && this.modeL !== 2));
    this.carryLag += ((stride ? this.twist : 0) - this.carryLag) * (1-exp(-dt*11));
    const tilt = stride ? style.shoulder * (.82*yaw + .18*this.carryLag*scale - .32*roll) : 0;
    const settle = stride ? .023*(yaw*yaw - .52*this.travel*scale) : 0;
    const chest = stride ? style.twist : walking ? (this.fighter ? .016 : .018) : .049;
    const pitch = stride ? style.pitch : walking && this.fighter ? .013 : .009;
    add(L, 0, 0, -turnHip*yaw*hip, tiltHip*roll*hip);
    for (let i = 1; i <= 3; i++)
      add(L, i*4, pitch*this.travel*scale + settle*(i/6), chest*yaw + .035*turn + .057*swivel,
        -(walking ? .012 : .038)*roll - .029*turn - tilt*(i/6));
    add(L, C.neck_01*4, -2.45*pitch*this.travel*scale - .72*settle,
      -(walking ? .021 : .058)*yaw + .075*turn, (walking ? .016 : .044)*roll + .065*turn + .78*tilt);
    // Let the hands counter the stride, then carry through the stop.
    // Turn the collar in chest space so the elbow keeps its recorded bend.
    if (!this.fighter && (loose || this.now.name === 'people/walk' || this.now.name === 'referee/walk') && this.balance > .001) {
      for (let i = 0; i < 2; i++) {
        const p = (i ? C.clavicle_r : C.clavicle_l) * 4;
        const sign = i ? -1 : 1, staff = i && this.kind === 'referee' ? .36 : 1;
        qe(T0, 0, sign * staff * this.swingBack, 0, staff * (.085 * sign * this.balance + this.swingOut));
        qm(T1, 0, T0, 0, L, p);
        L.set(T1, p);
      }
    }
  }
  // a man who keeps his shield while the clip knows of none: the left arm comes from the clip in which he carries it
  arms() {
    const f = this.f;
    // Once upright, support the gladiator with the right arm only. The lift's
    // left-hand elbow grip folds behind the porter when the pair walks away.
    const walkingEscort = this.now.name === 'staff/helpWalk';
    if (walkingEscort || this.now.name === 'staff/helpArm') {
      const free = this.M.get(walkingEscort ? 'people/walk' : 'people/stand');
      this.M.sample(free, this.ct / this.now.time * free.time, SOON);
      for (let i = C.clavicle_l * 4; i < (C.hand_l + 1) * 4; i++) f.q[i] = SOON.q[i];
      f.curl[0] = SOON.curl[0];
    }
    if (this.modeL === 1 && !this.now.shield && this.kit) { const c = this.M.get(`${this.kind}/${this.gait ? 'carry' : 'lower'}`); this.M.sample(c, this.gait ? (this.ct / this.now.time) * c.time : this.ct, SOON); for (let i = C.clavicle_l * 4; i < (C.hand_l + 1) * 4; i++) f.q[i] = SOON.q[i]; for (let i = 0; i < 4; i++) f.q[QS * 4 + i] = SOON.q[QS * 4 + i]; f.curl[0] = 1; } if (this.modeR && !this.now.weapon) { qa(f.q, QW * 4, 1, 0, 0, 0.5); f.curl[1] = 1; } if (this.modeL === 0 && this.now.shield) f.curl[0] = 0.4; if (!this.modeR && this.now.weapon) f.curl[1] = 0.4; }
  // Legs and hips out of recorded walking (src/gait) for as long as he is on his feet and does nothing with his whole body; what his arms hold comes from the clip that runs.
  mayPace() {
    const c = this.now, D = this.M.gait; if (!D || this.intro || c.raw || this.shoved > 0) return false; if (this.act) return this.fighter && !!this.preparing;
    if (this.inGuard()) return true; return !(this.base[CODE] > 0 && !FROM.has(this.base)) && (c.upright ??= middle(this.M, c, frame).hip[1] > 1.01 * this.M.leg);
  }
  inGuard() { return this.fighter && (this.act ? !!this.preparing : this.base === this.kit.guard && !this.walks); }
  // the clip has a pose of its own under the one that is shown: changes between clips are smoothed there. shown: the last two poses as seen
  layers() {
    const may = this.mayPace(), S = (this.shown9 ??= [F(NQ * 4), F(NQ * 4), F(3), F(3)]); S[1].set(S[0]); S[3].set(S[2]); S[0].set(this.f.q); S[2].set(this.f.hip);
    if (this.paceOn && may) { this.f.q.set(this.under.q); this.f.hip.set(this.under.hip); } else if (this.paceOn) { this.prev.q.set(S[1]); this.prev.hip.set(S[3]); this.paceOn = this.pacer.on = false; this.fresh = true; this.half = max(this.half, this.act || this.intro ? .1 : .2); this.next = -1; this.last2 = undefined; this.gait = false; this.takeOver(); } else if (may) { this.fresh = true; this.half = .18; this.wear = new Wear(); }
    this.paceOn = may;
  }
  // the recorded walk ends with a foot in the air: whoever moves him now brings that foot down where he needs it
  takeOver() {
    for (let i = 0; i < 2; i++) { const p = this.pacer.feet[i], t = this.feet[i]; t.room = 9; t.ux = t.uz = t.ex = t.slip = t.pull = 0; if (t.on) continue; const y = t.y, tip = t.tip; this.lift2(i, clamp(p.T - p.t, .14, .26), .03); t.y = t.y0 = y; t.tip = tip; }
  }
  pacing(dt) {
    if (!this.paceOn) return; const D = this.M.gait, P = (this.pacer ??= new Gait(this, D)), S = this.shown9, U = (this.under ??= { q: F(NQ * 4), hip: F(3) });
    U.q.set(this.f.q); U.hip.set(this.f.hip); const b = this.base, set = this.inGuard() ? 'guard' : this.fighter && D.part.lame && (b.name === 'limp' || b === POSES.hurt) ? 'lame' : 'walk'; if (set !== P.set) { P.set = set; P.due = 0; }
    if (set === 'guard') { U.foot ??= F(10); U.foot.set(this.f.foot); if (this.act) { this.M.feet(this.M.get(`${this.kind}/guard`), 0, NEXT); U.foot.set(NEXT.foot); } P.rest = U; } else P.rest = null;
    P.update(dt, S[0], S[2]);
    const v = this.speedNow, along = v > .05 ? (this.vx * sin(this.yaw) + this.vz * cos(this.yaw)) / v : 0; this.gait = !!this.walks && (this.gait ? v > .2 && along > .4 : v > .4 && along > .75); this.clock += dt;
    this.wear.put(this.now, this.f.q, P.f.q, D.mean(P.set), dt, set === 'guard', this.speedNow, this.fighter && this.modeL === 1); this.f.hip.set(P.f.hip);
  }
  solveWalk(dt) {
    if (this.kept) { const { q, hip, foot, curl } = this.kept; this.f.q.set(q); this.f.hip.set(hip); this.f.foot.set(foot); this.f.curl.set(curl); this.kept = null; } // a look ahead at another clip had borrowed his pose
    const B = this.body, { G, X } = B, f = this.f, P = this.pacer, c = this.cur, k = this.scaleLeg, cy = cos(this.yaw), sy = sin(this.yaw), L = (B.L = this.L2 ??= F(NQ * 4)); L.set(f.q); B.track = this.poles ??= []; B.slow = dt * 24; this.stepT = dt;
    const fat = this.fatigue, br = (sin(this.breath) + 0.25 * sin(2 * this.breath)) * (1 + 1.7 * this.pant);
    if (this.act) accent(this, L, C, add);
    add(L, 0, c[3] * RAD, c[4] * RAD, c[5] * RAD); for (let i = 1; i < 4; i++) add(L, i * 4, (c[6] / 3) * RAD + (i > 1 ? -br * (.004 + .016 * fat) : 0), (c[7] / 3) * RAD, (c[8] / 3) * RAD); add(L, C.clavicle_l * 4, 0, 0, br * (.008 + .03 * fat)); add(L, C.clavicle_r * 4, 0, 0, -br * (.008 + .03 * fat));
    const lx = P.lag[0] * cy - P.lag[1] * sy, lz = P.lag[0] * sy + P.lag[1] * cy; X[0] = f.hip[0] * k + lx + c[0]; X[1] = f.hip[1] * k + c[1]; X[2] = f.hip[2] * k + lz + c[2]; B.fk();
    // a leg is only so long: first the heel comes up, then the hips come down. Neither may snap: the heel rises at a speed, and the hips stay down a moment
    const A9 = (this.at3 ??= [F(3), F(3)]), full = B.legs * .9985, keep = (this.sunk ?? 0) * exp(-dt * 12); let drop = 0; for (let i = 0; i < N; i++) X[i * 3 + 1] -= keep;
    for (let i = 0; i < 2; i++) { const t = this.feet[i], h = (i ? C.thigh_r : C.thigh_l) * 3, dx = t.x - this.x, dz = t.z - this.z, x = dx * cy - dz * sy, z = dx * sy + dz * cy, o = A9[i], far = () => { ankleAt(o, x, z, t.y, wrap(t.yaw - this.yaw), t.tip + t.ex, i ? B.toeR : B.toe, B.flat, k); return hypot(o[0] - X[h], o[1] - X[h + 1], o[2] - X[h + 2]); };
      const was = t.heel ?? 0, most = min(.6, was + dt * 9); t.ex = max(0, was - dt * 5); let d = far(); if (d > full - .006 && z < X[h + 2] - .05) for (let n = 0; n < 12 && d > full - .006 && t.ex < most; n++) { t.ex = min(most, t.ex + min(.08, (d - full + .006) * 5 + .002)); d = far(); }
      t.heel = t.ex; { const fl = hypot(o[0] - X[h], o[2] - X[h + 2]), over = X[h + 1] - o[1] - sqrt(max(.04, full * full - fl * fl)), soft = .004; if (!t.on && z > X[h + 2] && over > 0) { P.feet[i].near = min(.12, P.feet[i].near + min(dt * .8, over * 1.2)); } if (over > -.05) drop = max(drop, soft * Math.log1p(exp(over / soft))); } } // he begins to sink a little before the leg is straight
    if (drop > 0) for (let i = 0; i < N; i++) X[i * 3 + 1] -= drop; this.sunk = keep + max(0, drop);
    for (let i = 0; i < 2; i++) { const t = this.feet[i], a = i ? C.thigh_r : C.thigh_l, o = A9[i], yaw = wrap(t.yaw - this.yaw), p = t.tip + t.ex; B.reachTo(a, o[0], o[1], o[2], .9995); qa(T0, 0, 0, 1, 0, yaw); qa(T1, 0, 1, 0, 0, p); qm(G, (a + 2) * 4, T0, 0, T1, 0); this.toeYaw[i] = yaw; this.toePitch[i] = p; }
    { const H = this.hw, U = this.hv, x = this.x + X[0] * cy + X[2] * sy, y = X[1], z = this.z - X[0] * sy + X[2] * cy; if (this.hipOn && dt > 0) { U[0] = (x - H[0]) / dt; U[1] = (y - H[1]) / dt; U[2] = (z - H[2]) / dt; } H[0] = x; H[1] = y; H[2] = z; this.ht.set(H); this.ha.fill(0); this.hipOn = true; } // whoever moves him next takes the hips over as they go
    this.gaze(dt); this.weapon(c, false); B.curl(0, f.curl[0], this.finger || this.now?.finger); B.curl(1, f.curl[1], false); B.finish(this); this.gear3(); this.dangle(dt); this.outside(dt); this.points(); for (const h of this.hooks) h(this, dt);
  }
  solve(dt) {
    if (this.paceOn && !(this.cur[CODE] > 0)) return this.solveWalk(dt);
    const B = this.body, { G, X } = B, f = this.f, c = this.cur, cy = cos(this.yaw), sy = sin(this.yaw), probe = c[CODE] > 0; B.track = probe ? null : (this.poles ??= []); B.slow = probe ? 0 : dt * 24; this.stepT = dt; if (probe) { if (!this.kept) this.kept = { q: f.q.slice(), hip: f.hip.slice(), foot: f.foot.slice(), curl: f.curl.slice() }; this.M.sample(this.M.byId[c[CODE] - 1], c[CODE + 1], f); } else if (this.kept) { for (const k in this.kept) f[k].set(this.kept[k]); this.kept = null; }
    const L = (B.L = this.L2 ??= F(NQ * 4)), k = this.scaleLeg, o = probe ? Z36 : c; L.set(f.q); const fat = probe ? 0 : this.fatigue, br = probe ? 0 : (sin(this.breath) + 0.25 * sin(2 * this.breath)) * (1 + 1.7 * this.pant) * (this.now.own ? 0.25 : 1 - this.lifeless());
    if (!probe && !this.firstPerson) this.transfer(dt, L, cy, sy);
    if (!probe && this.act) accent(this, L, C, add);
    // additions: blows that shake him, breath
    add(L, 0, o[3] * RAD, o[4] * RAD, o[5] * RAD); for (let i = 1; i < 4; i++) add(L, i * 4, (o[6] / 3) * RAD + (i > 1 ? -br * (0.006 + 0.016 * fat) : 0), (o[7] / 3) * RAD, (o[8] / 3) * RAD); if (br) { add(L, C.clavicle_l * 4, 0, 0, br * (0.010 + 0.03 * fat)); add(L, C.clavicle_r * 4, 0, 0, -br * (0.010 + 0.03 * fat)); add(L, C.neck_01 * 4, br * (0.006 + 0.012 * fat), 0, 0); }
    if (this.mine && !probe) add(L, C.clavicle_l * 4, 0, AWAY[0], -AWAY[1]);
    if (!probe) { const w = this.tilt, bx = this.acc[0] * cy - this.acc[1] * sy, bz = this.acc[0] * sy + this.acc[1] * cy; if (dt > 0) for (const [i, g] of [[0, clamp(bz * 0.011, -0.1, 0.12)], [1, clamp(-bx * 0.011, -0.1, 0.1)]]) { w[i + 2] += (140 * (g - w[i]) - 22 * w[i + 2]) * dt; w[i] += w[i + 2] * dt; } qa(T0, 0, 1, 0, 0, w[0]); qa(T1, 0, 0, 0, 1, w[1]); qm(T2, 0, T0, 0, T1, 0); qm(T1, 0, T2, 0, L, 0); L.set(T1, 0); } // he leans the way he is about to go
    if (!probe) { // the hips are held back by a planted foot while the blow lands: trunk and arm give what is missing
      const A = this.act, near = A?.hit && this.speed > 0.05 && !this.now.path ? clamp(1 - (A.hit - this.t) / 0.22) * clamp(1 - (this.t - A.hit) / 0.12) : 0, lag = this.hipOn && near > 0 ? clamp((this.ht[0] - this.hw[0]) * sy + (this.ht[2] - this.hw[2]) * cy - 0.03, 0, 0.26) * near : 0; if (dt > 0) this.short += (lag - this.short) * (1 - exp(-dt * 22)); if (this.short > 1e-3) for (let i = 0; i < 4; i++) add(L, i * 4, this.short * 0.33, 0, 0); }
    // The retargeted walk exaggerates vertical travel at mid-stance.
    // Soften the crest without raising the hips at full extension.
    const height = f.hip[1];
    const soften = !probe && !this.firstPerson && this.gait && this.regularWalk(this.now)
      ? .48 * max(0, height - .875) * this.travel * clamp(2.6 - this.speedNow) : 0;
    const give = !probe && !this.firstPerson && !this.act && !this.now.raw ? this.absorb * (this.busy ? .012 : this.fighter ? .021 : .041) : 0;
    const hy = (height - soften - give) * k + o[1] + br * (0.0015 + 0.003 * fat); X[0] = f.hip[0] * k + o[0];
    if (!probe && !this.firstPerson && !this.act) X[0] += this.walkShift*k;
     X[2] = f.hip[2] * k + o[2]; if (!probe) { const [p, r] = this.feet, s = (this.load[0] - 0.5) * (this.gait ? 0.15 : 0.42 - 0.26 * min(1.35, hypot(this.wantX, this.wantZ))), dx = (r.x - p.x) * s, dz = (r.z - p.z) * s; X[0] += dx * cy - dz * sy; X[2] += dx * sy + dz * cy; } X[1] = hy; B.fk();
    if (!probe && this.lifeless() > 0) this.onSand();
    // legs: hips go no higher than the standing legs allow; heels rise first. The hips have weight: they follow with the speed and the force a man has
    const foot = this.at2 ??= F(10); if (probe) { for (let i = 0; i < 10; i++) foot[i] = f.foot[i] * (i % 5 < 3 ? k : 1); const d = this.legs2(foot, B.legs * 0.99, true); if (d > 1e-4) for (let i = 0; i < N; i++) X[i * 3 + 1] -= d; }
    else {
      const set = () => { for (let i = 0; i < 2; i++) { const t = this.feet[i], j = i * 5, dx = t.x - this.x, dz = t.z - this.z; foot[j] = dx * cy - dz * sy; foot[j + 1] = dx * sy + dz * cy; foot[j + 2] = t.y; foot[j + 3] = wrap(t.yaw - this.yaw); foot[j + 4] = t.tip; } }; set(); const H = this.hw, U = this.hv, A3 = this.ha, W = this.ht, x0 = X[0], z0 = X[2], deep = this.legs2(foot, B.legs * 0.982, false), drop = deep < 0.07 ? deep : 0.07 + 0.07 * (1 - exp((0.07 - deep) / 0.07)); this.sink = drop; const tx = this.x + x0 * cy + z0 * sy, ty = X[1] - drop, tz = this.z - x0 * sy + z0 * cy;
      if (!this.hipOn) { if (dt > 0) this.hipOn = true; H[0] = tx; H[1] = ty; H[2] = tz; U.fill(0); A3.fill(0); W.set(H); }
      else if (dt > 0) { // the speed that brings him there without overshooting, reached with a limited force
        const shove = this.act?.name === 'pushed' && this.shoveT < 0.35, blow = this.act?.hit || shove, up9 = this.now.raw ? 3.5 : this.gait ? 1.6 : this.act ? 1.1 : 0.8, w = blow ? 13 : 9, most = shove ? 42 : this.act?.hit ? 26 : this.act ? 20 : 13, ex = tx - H[0], ez = tz - H[2], ey = ty - H[1], l = hypot(ex, ez) || 1e-9, go = min(w * l, sqrt(1.1 * most * l), blow ? 2.4 : 0.8) / l, near = shove ? 1 : 0.7, hold = shove ? 0.25 : 1, r = (g, i, v) => { const q = clamp((g - W[i]) / dt, -3, 3); W[i] = g; return v + near * clamp(q - v, blow ? -3 : -0.9, blow ? 3 : 0.9); }, a = V2; a[0] = 2.4 * w * (r(tx, 0, this.vx) + ex * go * hold - U[0]); a[2] = 2.4 * w * (r(tz, 2, this.vz) + ez * go * hold - U[2]); a[1] = 40 * (r(ty, 1, 0) + clamp(ey * (this.gait ? 26 : 17), -up9, up9) - U[1]);
        const n = hypot(a[0], a[2]); if (n > most) { a[0] *= most / n; a[2] *= most / n; } a[1] = clamp(a[1], this.gait || this.now.raw ? -24 : -12, this.gait || this.now.raw ? 18 : 12); const q = 1 - exp(-dt * 60); for (let i = 0; i < 3; i++) { A3[i] += (a[i] - A3[i]) * q; U[i] += A3[i] * dt; } if (!this.gait) this.tether(U, 11); for (let i = 0; i < 3; i++) H[i] += U[i] * dt; }
      const dx = H[0] - this.x, dz = H[2] - this.z, mx = dx * cy - dz * sy - x0, mz = dx * sy + dz * cy - z0, my = H[1] - X[1]; for (let i = 0; i < N; i++) { X[i * 3] += mx; X[i * 3 + 1] += my; X[i * 3 + 2] += mz; } set();
      // Absorb small reach corrections at the hip before sliding a planted foot.
      const need = this.legs2(foot, B.legs * 0.997, false);
      const give = this.gait && this.regularWalk(this.now) ? .012 : 0;
      if (dt > 0) this.lowV = need > 0 ? min(1.3, (this.lowV ?? 0) + 40 * dt) : 0;
      const low = dt > 0 ? min(need, this.lowV * dt + give) : need;
      if ((this.gait || (!this.fighter && !this.now.raw)) && low > 0) { for (let i = 0; i < N; i++) X[i * 3 + 1] -= low; if (dt > 0) H[1] -= low; } for (let i = 0; i < 2; i++) { const t = this.feet[i], up = foot[i * 5 + 4] - t.tip; if (this.gait) { t.ex = up; continue; } if (dt > 0) t.ex = max(up, (t.ex ?? 0) * exp(-dt * 9)); foot[i * 5 + 4] = t.tip + max(up, t.ex ?? 0); } { const w = (this.pull3 ??= F(4)); if (dt > 0) { w[3] += clamp(w[2] - w[3], -30 * dt, 45 * dt); if (w[3] > 0) { const b = w[0] * w[3] * dt, z = w[1] * w[3] * dt; for (let i = 0; i < N; i++) { X[i * 3] += b; X[i * 3 + 2] += z; } H[0] += b * cy + z * sy; H[2] += -b * sy + z * cy; } } } let far = 0, px = 0, pz = 0; for (let i = 0; i < 2; i++) { // a foot that is still out of reach is dragged after him rather than pull him down with a jerk
        const t = this.feet[i], j = i * 5, h = (i ? C.thigh_r : C.thigh_l) * 3; this.ankle(foot, j, i ? B.toeR : B.toe, B.flat, V2); const ex = V2[0] - X[h], ez = V2[2] - X[h + 2], ey = V2[1] - X[h + 1], l = hypot(ex, ez), top = sqrt(max(0.01, (B.legs * 0.997) ** 2 - ey * ey)); if (dt > 0) { const p = foot[j + 4]; foot[j + 4] = max(p, !this.fighter || i || this.act?.clip.lead ? 0.8 : 0.28); this.ankle(foot, j, i ? B.toeR : B.toe, B.flat, V1); foot[j + 4] = p; const fx = V1[0] - X[h], fy = V1[1] - X[h + 1], fz = V1[2] - X[h + 2], r = hypot(fx, fz) || 1; t.room = sqrt(max(0.01, (B.legs * 0.997) ** 2 - fy * fy)) - r; t.ux = -(fx * cy + fz * sy) / r; t.uz = -(-fx * sy + fz * cy) / r; } if (l > top) { let q = (l - top) / l; if (t.on && dt > 0 && !this.gait && !this.now.raw) { const w = this.pull3; q *= 1 - min(1, max(0, (w[3] * dt * (w[0] * ex + w[1] * ez)) / l / (l - top))); px += (ex / l) * (l - top); pz += (ez / l) * (l - top); } const gx = ex * q, gz = ez * q; // the hips give way too, not the foot alone
        foot[j] -= gx; foot[j + 1] -= gz; if (dt > 0) { const wx = gx * cy + gz * sy, wz = -gx * sy + gz * cy; t.x -= wx; t.z -= wz; t.sx -= wx; t.sz -= wz; if (t.on) t.slip = (t.slip ?? 0) + hypot(wx, wz); } far = max(far, l - top); } } this.forced = far; if (dt > 0) { const w = this.pull3, l = hypot(px, pz); w[2] = min(2.2, (0.9 * l) / dt); if (l > 1e-5) { w[0] = px / l; w[1] = pz / l; } }
    }
    for (let i = 0; i < 2; i++) { const j = i * 5, a = i ? C.thigh_r : C.thigh_l, toe = i ? B.toeR : B.toe; this.ankle(foot, j, toe, B.flat, V2); // half of the turn of the foot goes to the knee
      qm(T2, 0, G, (a + 2) * 4, Z4, 0); qv(V, 0, T2, 0, 0, 0, 1); const y0 = Math.atan2(V[0], V[2]), t0 = wrap(foot[j + 3] - y0), tw = t0 * 0.45 * clamp((hypot(V[0], V[2]) - 0.25) / 0.4) * clamp((3 - abs(t0)) / 1.2); if (abs(tw) > 0.01) { const dx = X[a * 3 + 6] - X[a * 3], dy = X[a * 3 + 7] - X[a * 3 + 1], dz = X[a * 3 + 8] - X[a * 3 + 2], l = -1 / hypot(dx, dy, dz); qa(T0, 0, dx * l, dy * l, dz * l, clamp(tw, -0.6, 0.6)); for (const b of [a, a + 1]) { qm(T1, 0, T0, 0, G, b * 4); G.set(T1, b * 4); } B.place3(a + 1); B.place3(a + 2); }
      B.reachTo(a, V2[0], V2[1], V2[2], 0.998); qa(T0, 0, 0, 1, 0, foot[j + 3]); qa(T1, 0, 1, 0, 0, foot[j + 4]); qm(G, (a + 2) * 4, T0, 0, T1, 0); this.toeYaw[i] = foot[j + 3]; this.toePitch[i] = foot[j + 4]; }
    if (!probe) this.gaze(dt); if (!probe && this.droop > 1e-3 && this.modeL === 0) { qa(T0, 0, 1, 0, 0, this.droop); for (const i of [C.upperarm_l, C.lowerarm_l, C.hand_l]) { qm(T1, 0, T0, 0, G, i * 4); G.set(T1, i * 4); if (i > C.upperarm_l) B.place3(i); } } // the arm grows heavy
    this.weapon(o, probe); B.curl(0, f.curl[0], this.finger || this.now?.finger); B.curl(1, f.curl[1], false); B.finish(this); this.gear3(); this.dangle(probe ? 0 : dt); this.outside(probe ? 0 : dt); this.points(); if (!probe) for (const h of this.hooks) h(this, dt);
  }
  // the clip of a fall is made for one body: a man with shorter legs has his hips lower and his trunk as long as before, and his arms went 5 cm into the sand. He is lifted until they lie on it
  onSand() { const { X } = this.body; let low = 0; for (const [j, r] of LIES) low = max(low, r - X[j * 3 + 1]); low *= this.lifeless(); if (low > 0) for (let i = 0; i < N; i++) X[i * 3 + 1] += low; }
  // a leg is only so long: the speed away from a standing foot fades as its leg comes near to its full reach (room: what is left of it with the heel up, metres; ux, uz: from the foot to the hip)
  tether(U, k) { for (const f of this.feet) if (f.on && f.room < 0.4) { const out = U[0] * f.ux + U[2] * f.uz, top = max(0, f.room - 0.004) * k; if (out > top) { U[0] -= (out - top) * f.ux; U[2] -= (out - top) * f.uz; } } }
  // how much the hips have to come down so that both legs reach their feet; foot[4], foot[9]: heels are raised where that is enough
  legs2(foot, most, probe) {
    const B = this.body, { X } = B; let drop = 0; for (let i = 0; i < 2; i++) { const t = this.feet[i], j = i * 5, h = (i ? C.thigh_r : C.thigh_l) * 3, toe = i ? B.toeR : B.toe; const top0 = probe || !this.fighter || i || this.gait || this.act?.clip.lead ? 0.85 : 0.3; for (let n = 0; n < 14; n++) { this.ankle(foot, j, toe, B.flat, V2); const d = hypot(V2[0] - X[h], V2[1] - X[h + 1], V2[2] - X[h + 2]); if (d <= most || foot[j + 4] > top0 || (this.gait && foot[j + 4] < -0.02)) break; foot[j + 4] += min(0.12, (d - most) * 6 + 0.002); } const fl = hypot(V2[0] - X[h], V2[2] - X[h + 2]), top = V2[1] + sqrt(max(0.04, most * most - fl * fl)); if (!probe) t.pull = X[h + 1] - top; if (t.on || probe) drop = max(drop, X[h + 1] - top); } return drop;
  }
  ankle(f, j, toe, flat, out) {
    const y = f[j+3], p = f[j+4];
    qa(T0,0,0,1,0,y); qa(T1,0,1,0,0,p); qm(T2,0,T0,0,T1,0);
    qv(out,0,T2,0,toe[0],toe[1],toe[2]);
    out[0] = f[j]-out[0]; out[1] = flat+f[j+2]-out[1]; out[2] = f[j+1]-out[2];
    if (this.gait && p < 0 && this.regularWalk(this.now)) {
      // Roll about the grounded heel rather than sliding it when the
      // toes lower. Account for the height of the ball joint above the sole.
      const length = toe[2] + .045*this.scaleLeg;
      const forward = length*(cos(p)-1) + flat*sin(p);
      out[0] += forward*sin(y);
      out[2] += forward*cos(y);
      out[1] += max(0, flat*(cos(p)-1) - length*sin(p) - f[j+2]);
    }
    return out;
  }
  // hands: blows are guided to their mark, the shield gives way, the second hand stays on the shaft
  walkArms() {
    if (this.paceOn || !this.gait || this.firstPerson || this.act || this.intro || this.preparing || this.now.raw) return;
    const ref = this.now.name === 'referee/walk';
    const carry = this.fighter && this.now.name.endsWith('/carry') && !this.fork && this.modeL !== 2;
    if (!ref && !carry && this.now.name !== 'people/walk') return;
    const B = this.body, { G } = B;
    const gain = (this.busy ? .3 : 1) * ease(clamp((this.speedNow - .2) / .65));
    // ACCAD Male2 B3: the opposite hand continues for about 70 ms after
    // heel contact. The filtered foot lead already supplies that delay.
    for (let i = 0; i < 2; i++) {
      const a = i ? C.upperarm_r : C.upperarm_l;
      const staff = i && ref && this.modeR, sword = i && carry && this.modeR;
      const shield = !i && carry && this.modeL === 1;
      const side = i ? 1 : -1;
      const swing = side * gain * this.twist, lag = side * gain * this.support;
      // A loaded upper arm drives the carry. The bent elbow yields as
      // the shield catches up, with the grip and board moving as one.
      const trail = side * gain * this.carryLag;
      const sweep = shield ? .208*swing + .045*lag :
        staff ? .085*swing : sword ? .11*swing : .025*swing + .063*max(0,-swing);
      const elbow = shield ? .135*trail + .075*lag :
        sweep + .035*max(0,swing) + .022*lag + (staff || sword ? 0 : .055*(trail-swing));
      // Rotate in body space before grip alignment and ground clearance.
      // Hold the staff nearly upright and let the heavier shield trail the turn.
      const wrist = staff ? .018 * swing + .035 * lag :
        shield ? .095 * trail + .054 * lag : sword ? .074 * swing + .065 * lag : elbow + .04 * lag;
      for (let j = 0; j < 3; j++) {
        const p = (a + j) * 4;
        const yaw = j === 2 && shield ? -.055*gain*this.turnLead - .072*trail : 0;
        const cant = shield ? .042*lag + .035*gain : -side*.024*abs(lag);
        qe(T0, 0, -(j === 0 ? sweep : j === 1 ? elbow : wrist), yaw, cant);
        qm(T1, 0, T0, 0, G, p);
        G.set(T1, p);
        if (j) B.place3(a + j);
      }
    }
  }
  // During recovery the heavy shaft lags behind the turning chest. Carry
  // the rear fist forward and tip the shaft clear before fitting the lead
  // hand. Sliding alone cannot clear a line that passes through the ribs.
  clearTrident() {
    const B = this.body, { G, X } = B, r = C.hand_r, ch = C.spine_03;
    const chest = G.subarray(ch*4,ch*4+4);
    const inverse = [-chest[0],-chest[1],-chest[2],chest[3]];
    const grip = turnv(inverse,sub(B.hand(1),X.subarray(ch*3,ch*3+3)));
    const shaft = G.subarray(QW*4,QW*4+4);
    const axis = turnv(inverse,turnv(shaft,[0,0,1]));
    const spacing = clamp(this.shaft2 || this.f.shaft || .4, .28, .52);
    const need = .254 - grip[2] - axis[2]*spacing;
    if (need <= 0) return;
    const lift = min(.19,need*.76)*ease(need/.05);
    const [x,y,z] = turnv(chest,[0,0,lift]);
    const i = r*3;
    B.reachTo(C.upperarm_r,X[i]+x,X[i+1]+y,X[i+2]+z);
    const pitch = min(.31,(need-lift)/spacing)*ease(need/.06);
    const turn = swing(turnv(chest,axis),turnv(chest,[axis[0],axis[1],axis[2]+pitch]));
    for (const bone of [QW,r]) {
      qm(T0,0,turn,0,G,bone*4);
      G.set(T0,bone*4);
    }
  }

  // Swivel about shoulder-to-wrist so the palm stays on the shaft.
  // Choose the outside of the rib cage in chest space even when the
  // wrist crosses the centre line on the way back to guard.
  guideSupport() {
    const B = this.body, { G, X } = B;
    const point = b => X.subarray(b*3,b*3+3);
    const shoulder = point(C.upperarm_l), elbow = point(C.lowerarm_l);
    const arm = sub(point(C.hand_l),shoulder), axis = unit(arm);
    const chest = G.subarray(C.spine_03*4,C.spine_03*4+4);
    const forward = turnv(chest,[0,0,1]);
    const depth = dot(arm,forward);
    const weight = ease((.31-depth)/.20)*ease((B.arms-hypot(...arm))/.07);
    if (!weight) return;
    const pole = turnv(chest,[.75,-.72,1]);
    const project = v => sub(v,axis.map(d=>d*dot(axis,v)));
    const from = project(sub(elbow,shoulder)), to = project(pole);
    if (hypot(...from)<.001 || hypot(...to)<.01) return;
    const angle = Math.atan2(dot(axis,cross(from,to)),dot(from,to));
    qa(T0,0,...axis,angle*weight);
    for (const bone of [C.upperarm_l,C.lowerarm_l]) {
      qm(T1,0,T0,0,G,bone*4);
      G.set(T1,bone*4);
    }
    B.place3(C.lowerarm_l);
    B.place3(C.hand_l);
  }
  weapon(o, probe) {
    if (!probe) this.walkArms();
    const dt2 = this.stepT;
    const B = this.body, { G, X, L } = B, k = B.arms, r = C.hand_r, l = C.hand_l, ch = C.spine_03 * 4, fx = probe ? 0 : this.fix[0], fy = probe ? 0 : this.fix[1], fz = probe ? 0 : this.fix[2] + this.short * 0.75; qv(V, 0, G, ch, -o[12] * k, o[13] * k, o[14] * k); let dx = V[0] + fx, dy = V[1] + fy, dz = V[2] + fz; const keep = (h) => { for (let i = 0; i < 4; i++) A[i] = G[h * 4 + i]; };
    if (abs(dx) + abs(dy) + abs(dz) > 1e-4) { keep(r); { const a = C.upperarm_r * 3, most = 0.6 * hypot(X[r * 3] - X[a], X[r * 3 + 1] - X[a + 1], X[r * 3 + 2] - X[a + 2]), l = hypot(dx, dy, dz); if (l > most) { dx *= most / l; dy *= most / l; dz *= most / l; } } // a hand does not go round its own shoulder
      const u = C.upperarm_r * 3, px = X[r * 3] - X[u], py = X[r * 3 + 1] - X[u + 1], pz = X[r * 3 + 2] - X[u + 2], was = hypot(px, py, pz), now = hypot(px + dx, py + dy, pz + dz), least = min(was, 0.36 * B.arms); if (now < least) { const m = least / max(now, 1e-3); dx = (px + dx) * m - px; dy = (py + dy) * m - py; dz = (pz + dz) * m - pz; } // the arm does not fold up when the other stands too near
      B.reachTo(C.upperarm_r, X[r * 3] + dx, X[r * 3 + 1] + dy, X[r * 3 + 2] + dz); G.set(A, r * 4); } if (abs(o[15]) + abs(o[16]) > 0.05) { qe(T0, 0, -o[16] * RAD, o[15] * RAD, 0); qm(T1, 0, T0, 0, G, r * 4); G.set(T1, r * 4); }
    if (this.loose && !probe) { this.clear(C.upperarm_r, r); if (this.modeL === 0) this.clear(C.upperarm_l, l); }
    qm(G, QW * 4, G, r * 4, L, QW * 4); if (!probe && !(this.cross > 0)) this.mass(r, dt2); if (!probe && !(this.cross > 0)) this.turned9(r, dt2); if (!probe && this.fighter && this.modeR && (!this.now.raw || X[1] > 0.4)) this.flesh(r, dt2); if (!probe && this.modeR && this.gear?.weapon) this.sand(r);
    { const w = this.modeL === 2 && this.now.both ? 1 : 0; this.grab = probe || !(this.stepT > 0) || this.grab === undefined ? w : clamp(this.grab + clamp(w - this.grab, -this.stepT * 5, this.stepT * 5)); }
    const support = !probe && this.fork && this.modeR && this.modeL === 2 &&
      this.now.both && this.grab > .99 && !this.now.raw && this.base === this.kit?.guard &&
      (!this.act || this.act.name === 'cutD');
    if (support) this.clearTrident();
    if (this.modeL === 2 && this.grab > 0) {
      // Both calls to hand() share a scratch vector.
      const [hx,hy,hz] = B.hand(1);
      qv(V1, 0, G, QW * 4, 0, 0, 1);
      keep(l);
      const w = B.hand(0), a = C.upperarm_l * 3;
      const ox = X[l*3]-w[0]+hx, oy = X[l*3+1]-w[1]+hy, oz = X[l*3+2]-w[2]+hz;
      let s = this.f.shaft || .6;
      // Slide the supporting palm down the shaft as it nears full reach.
      for (let i=0; i<12 && s>.2; i++) {
        if (hypot(ox+V1[0]*s-X[a], oy+V1[1]*s-X[a+1], oz+V1[2]*s-X[a+2]) <= B.arms*.985) break;
        s -= .03;
      }
      if (!probe && this.stepT > 0) {
        const slide = this.stepT*1.6;
        if (this.shaft2) s = this.shaft2 + clamp(s-this.shaft2,-slide,slide);
        this.shaft2 = s;
      } else if (!probe && this.hipOn && this.shaft2) s = this.shaft2;
      const e = ease(this.grab), q = 1-e;
      B.reachTo(C.upperarm_l, (ox+V1[0]*s)*e+X[l*3]*q,
        (oy+V1[1]*s)*e+X[l*3+1]*q, (oz+V1[2]*s)*e+X[l*3+2]*q);
      G.set(A, l * 4);
      if (support) this.guideSupport();
    }
    // while the right hand throws or hauls the net, the left alone carries the trident (netCast, netHaul: its place on the left hand is kept where a shield has its own)
    { const w = this.now.trident === 'left' ? 1 : 0; this.cross = probe || !(this.stepT > 0) || this.cross === undefined ? w : clamp(this.cross + clamp(w - this.cross, -this.stepT * 6, this.stepT * 6)); if (w) for (let i = 0; i < 4; i++) (this.q3 ??= F(4))[i] = this.f.q[QS * 4 + i]; }
    if (this.cross > 0 && this.q3) { qm(T0, 0, G, l * 4, this.q3, 0); const e = ease(this.cross), q = QW * 4, s = T0[0] * G[q] + T0[1] * G[q + 1] + T0[2] * G[q + 2] + T0[3] * G[q + 3] < 0 ? -e : e; let n = 0; for (let i = 0; i < 4; i++) { G[q + i] = G[q + i] * (1 - e) + T0[i] * s; n += G[q + i] ** 2; } n = 1 / sqrt(n); for (let i = 0; i < 4; i++) G[q + i] *= n; if (!probe) { this.mass(-1, dt2); if (this.modeR && this.gear?.weapon) this.sand(-1); } }
    if (this.modeL === 1) { dx = o[21]; dy = o[22]; dz = o[23]; if (abs(dx) + abs(dy) + abs(dz) > 1e-4) { keep(l); B.reachTo(C.upperarm_l, X[l * 3] + dx, X[l * 3 + 1] + dy, X[l * 3 + 2] + dz); G.set(A, l * 4); } qm(G, QS * 4, G, l * 4, L, QS * 4); if (abs(o[24]) + abs(o[25]) + abs(o[26]) > 0.05) { qe(T0, 0, o[24] * RAD, o[25] * RAD, o[26] * RAD); qm(T1, 0, T0, 0, G, QS * 4); G.set(T1, QS * 4); } if (this.shoved > 0 && !probe) this.upright(G, 0.42 + 0.6 * clamp(1 - this.shoved / 0.2)); if (!probe && this.fighter && B.plate) { const on = this.act ? STEADY.has(this.act.name) : this.base === this.kit.guard; if (dt2 > 0) this.capped = clamp(this.capped + (on ? 9 : -9) * dt2); if (dt2 > 0) this.strict = clamp((this.strict ?? 0) + (this.act?.name === 'high' ? 9 : -5) * dt2); if (this.capped > 0) this.steady(G, this.capped); if (!this.now.raw) { this.elbow(dt2); this.brow(); this.knees(dt2); } else if (X[1] > 0.4) this.elbow(dt2); this.rest5(); } }
  }
  // A long shaft does not turn as fast as the hand that holds it would like: it gathers speed and loses it again, with the force that two arms have. Hands and shoulders go ahead, the shaft comes after them; the fist turns with it.
  // d: where it points in the world, w: how it turns, t: where the hand wanted it a moment ago. Without a step of time (dt 0) it stays where it is
  mass(r, dt) {
    const m = MASS[this.kind]; if (!m || !this.hipOn) return; if (!this.modeR) { if (this.beam) this.beam.on = false; return; } const S = (this.beam ??= { on: false, d: F(3), w: F(3), t: F(3) }), { d, w, t } = S, { G } = this.body, q = QW * 4, cy = cos(this.yaw), sy = sin(this.yaw); qv(V1, 0, G, q, 0, 0, 1); const lx = V1[0], ly = V1[1], lz = V1[2], x = lx * cy + lz * sy, y = ly, z = -lx * sy + lz * cy;
    if (!S.on) { if (dt > 0) { S.on = true; d[0] = t[0] = x; d[1] = t[1] = y; d[2] = t[2] = z; w.fill(0); } return; }
    if (dt > 0) {
      const own = this.act?.hit && this.t < this.act.hit + 0.02, top = m[0] * (own ? DRIVE[0] : 1), most = m[1] * (own ? DRIVE[1] : 1), g = [t[1] * z - t[2] * y, t[2] * x - t[0] * z, t[0] * y - t[1] * x], gl = hypot(...g) / dt, gk = (gl > top ? top / gl : 1) / dt; // how the hand turns
      const e = [d[1] * z - d[2] * y, d[2] * x - d[0] * z, d[0] * y - d[1] * x], el = hypot(...e), a = Math.atan2(el, d[0] * x + d[1] * y + d[2] * z), v = el > 1e-9 ? min(24 * a, sqrt(1.5 * most * a)) / el : 0; let ux = g[0] * gk + e[0] * v, uy = g[1] * gk + e[1] * v, uz = g[2] * gk + e[2] * v; const u = hypot(ux, uy, uz); if (u > top) { ux *= top / u; uy *= top / u; uz *= top / u; }
      ux -= w[0]; uy -= w[1]; uz -= w[2]; const n = hypot(ux, uy, uz), k = n > most * dt ? (most * dt) / n : 1; w[0] += ux * k; w[1] += uy * k; w[2] += uz * k; const o = w[0] * d[0] + w[1] * d[1] + w[2] * d[2]; for (let i = 0; i < 3; i++) w[i] -= d[i] * o; qe(T0, 0, w[0] * dt, w[1] * dt, w[2] * dt); qv(V1, 0, T0, 0, d[0], d[1], d[2]); const l = 1 / hypot(V1[0], V1[1], V1[2]); for (let i = 0; i < 3; i++) d[i] = V1[i] * l; t[0] = x; t[1] = y; t[2] = z;
    }
    const bx = d[0] * cy - d[2] * sy, bz = d[0] * sy + d[2] * cy; if (abs(bx - lx) + abs(d[1] - ly) + abs(bz - lz) < 1e-4) return; qs(T0, 0, lx, ly, lz, bx, d[1], bz); for (const i of r < 0 ? [q] : [q, r * 4]) { qm(T1, 0, T0, 0, G, i); G.set(T1, i); }
  }
  // a blow against the shaft, x, y, z in the world: it turns that way at once
  knock(x, y, z) { const S = this.beam; if (!S?.on) return; const { d, w } = S; w[0] += d[1] * z - d[2] * y; w[1] += d[2] * x - d[0] * z; w[2] += d[0] * y - d[1] * x; }
  // ---- knees and shins stay behind the board. LEGS: places on both legs, each a ball; `wants` says for each how far the board has to go forward there. All of it is a smooth function of the pose, so nothing jumps
  wants(out) { // the most that any of them needs; out: for each place the need, and how far above the middle of the board it lies
    const B = this.body, { G, X } = B, p = B.plate, g = B.hand(0), q = QS * 4; qv(V1, 0, G, q, 0, 0, 1); const nx = V1[0], ny = V1[1], nz = V1[2]; qv(V1, 0, G, q, 1, 0, 0); const ax = V1[0], ay = V1[1], az = V1[2]; qv(V1, 0, G, q, 0, 1, 0); const ux = V1[0], uy = V1[1], uz = V1[2], cx = g[0] + nx * BOSS, cy = g[1] + ny * BOSS, cz = g[2] + nz * BOSS; let most = -9;
    for (let i = 0; i < LEGS.length; i++) { const [a, k, r] = LEGS[i], b = a + 3, h = a * 3, x = X[h] + (X[b] - X[h]) * k - cx, y = X[h + 1] + (X[h + 4] - X[h + 1]) * k - cy, z = X[h + 2] + (X[h + 5] - X[h + 2]) * k - cz; void b;
      const u = (x * ax + y * ay + z * az) / p.hw, v = x * ux + y * uy + z * uz, w = clamp(((1 - abs(u)) * p.hw + 0.06) / 0.05) * clamp((p.hh - abs(v) + 0.06) / 0.05), e = w > 0 ? x * nx + y * ny + z * nz - p.front + p.back + p.sag * u * u + r * sqrt(1 + (2 * p.sag * u / p.hw) ** 2) : -9; out[i * 2] = w > 0 ? (e + 0.05) * w - 0.05 : -9; out[i * 2 + 1] = v; if (out[i * 2] > most) most = out[i * 2]; } return most;
  }
  knees(dt) {
    const B = this.body, { G, X } = B, W = this.need9 ??= F(LEGS.length * 2), p = B.plate, l = C.hand_l, q = QS * 4; const T = this.turned ??= F(4); for (let s = 0; s < 2; s++) if (abs(T[s]) > 1e-4) this.kneeTo(s, T[s]); const e = this.wants(W); let gone = 0, a = 0;
    if (e > -SOFT) { let far = min(ROOM, soft(e)); qv(V1, 0, G, q, 0, 0, 1); const x = V1[0], y = V1[1], z = V1[2], h = l * 3, was = X[h] * x + X[h + 1] * y + X[h + 2] * z; for (let i = 0; i < 4; i++) { A[i] = G[l * 4 + i]; (this.keepS ??= F(4))[i] = G[q + i]; } B.reachTo(C.upperarm_l, X[h] + x * far, X[h + 1] + y * far, X[h + 2] + z * far); G.set(A, l * 4); G.set(this.keepS, q); gone = X[h] * x + X[h + 1] * y + X[h + 2] * z - was; void 0; // the arm has gone as far as it can: the foot of the board swings out for the rest
      let up = 0; for (let i = 0; i < LEGS.length; i++) { const r = W[i * 2] - gone; if (r > 0) up = max(up, min(r * 1.5, 0.09) * clamp((-W[i * 2 + 1] - p.hh + 0.2) / 0.08)); } if (up > 1e-4) { qv(V1, 0, G, q, 0, 1, 0); const x = V1[0], y = V1[1], z = V1[2], b = X[h] * x + X[h + 1] * y + X[h + 2] * z; B.reachTo(C.upperarm_l, X[h] + x * up, X[h + 1] + y * up, X[h + 2] + z * up); G.set(A, l * 4); G.set(this.keepS, q); up = X[h] * x + X[h + 1] * y + X[h + 2] * z - b; for (let i = 0; i < LEGS.length; i++) { W[i * 2 + 1] -= up; if (W[i * 2] > -1) W[i * 2] = W[i * 2] - gone > 0 ? gone + (W[i * 2] - gone) * clamp((W[i * 2 + 1] + p.hh + 0.03) / 0.03) : W[i * 2]; } } // near its foot it is quicker to lift it over the knee
      for (let i = 0; i < LEGS.length; i++) if (W[i * 2 + 1] < -0.06) a = max(a, soft(W[i * 2] - gone) / max(0.2, -W[i * 2 + 1])); if (a > 1e-4) { a = LEAN2 * (1 - exp(-a / LEAN2)); qa(T0, 0, -1, 0, 0, a); qm(T1, 0, G, q, T0, 0); G.set(T1, q); } }
    if (!(dt > 0)) return; // and what is still in the board makes that knee turn away from it, within a tenth of a second: to the middle, where a curved board has more room, or out past its edge
    qv(V1, 0, G, q, 0, 0, 1); const nx = V1[0], ny = V1[1], nz = V1[2]; qv(V1, 0, G, q, 1, 0, 0); const ax = V1[0], ay = V1[1], az = V1[2], g = B.hand(0);
    for (let s = 0; s < 2; s++) { let r = 0; if (e > 0) for (let i = 0; i < LEGS.length / 2; i++) { const j = (i + (s * LEGS.length) / 2) * 2; r = max(r, W[j] - gone + min(0, W[j + 1]) * a); } let to = 0; if (r > 0.003) { this.kneeWay(s); const u = clamp(((X[KNEE[s]] - g[0]) * ax + (X[KNEE[s] + 1] - g[1]) * ay + (X[KNEE[s] + 2] - g[2]) * az) / p.hw, -1, 1), d = V2[0] * nx + V2[1] * ny + V2[2] * nz + (2 * p.sag * u * (V2[0] * ax + V2[1] * ay + V2[2] * az)) / p.hw; to = (-(r + 0.01) * d) / (d * d + 0.004); }
      const v = clamp(to * 26 - T[s] * (r > 0.003 ? 0 : 3), -7, 7); T[s + 2] += (v - T[s + 2]) * (1 - exp(-dt * 40)); T[s] = clamp(T[s] + T[s + 2] * dt, -0.5, 0.5); }
  }
  // ---- and the board stays out of his face. BROW: brim and visor as a ring round the head; the board goes forward before them, and where the arm is too short for that its rim sinks. A smooth function of the pose, as above
  butts(out, breast) { // how far the board has to go forward for the point that needs it most; out: how far that point lies above the middle of the board
    const B = this.body, { G, X } = B, p = B.plate, g = B.hand(0), q = QS * 4, h = C.head, ring = BROW[/secutor|provocator/.test(this.kind) ? 1 : 0]; qv(V1, 0, G, q, 0, 0, 1); const nx = V1[0], ny = V1[1], nz = V1[2]; qv(V1, 0, G, q, 1, 0, 0); const ax = V1[0], ay = V1[1], az = V1[2]; qv(V1, 0, G, q, 0, 1, 0); const ux = V1[0], uy = V1[1], uz = V1[2]; let most = -9; out[1] = out[2] = 0;
    for (const c of ring) { qv(V1, 0, G, h * 4, c[0], c[1], c[2]); const x = X[h * 3] + V1[0] - g[0] - nx * BOSS, y = X[h * 3 + 1] + V1[1] - g[1] - ny * BOSS, z = X[h * 3 + 2] + V1[2] - g[2] - nz * BOSS, u = (x * ax + y * ay + z * az) / p.hw, v = x * ux + y * uy + z * uz, w = clamp(((1 - abs(u)) * p.hw + 0.05) / 0.05) * clamp((p.hh - v + 0.04) / 0.05); if (w <= 0) continue;
      const e = (x * nx + y * ny + z * nz - p.front + p.back + p.sag * u * u + 0.03 + 0.05) * w - 0.05; if (e > most) { most = e; out[0] = v; } }
    if (breast) for (const [a, b, k, r, down, ahead] of BREAST) { qv(V1, 0, G, C.spine_03 * 4, 0, down, ahead); const x = X[a] + (X[b] - X[a]) * k + V1[0] - g[0] - nx * BOSS, y = X[a + 1] + (X[b + 1] - X[a + 1]) * k + V1[1] - g[1] - ny * BOSS, z = X[a + 2] + (X[b + 2] - X[a + 2]) * k + V1[2] - g[2] - nz * BOSS, u = (x * ax + y * ay + z * az) / p.hw, v = x * ux + y * uy + z * uz, w = clamp(((1 - abs(u)) * p.hw + r + 0.02) / 0.08) * clamp((p.hh - abs(v) + r + 0.02) / 0.08); if (w > 0) { const e = (x * nx + y * ny + z * nz - p.front + p.back + p.sag * u * u + r + 0.05) * w - 0.05; most = max(most, e); if (e > 0 && v > 0.12) out[2] = max(out[2], e / v); if (e > 0) out[1] = max(out[1], min(e * 2, p.hh - v + r) * clamp((v / p.hh - 0.6) / 0.2)); } } // and the shoulder with the weapon, when he bows or turns behind it
    return most;
  }
  brow() {
    const B = this.body, { G, X } = B, l = C.hand_l, h = l * 3, q = QS * 4, O = this.rimAt ??= F(3), O2 = this.rimAt2 ??= F(3), move = (x, y, z) => { for (let i = 0; i < 4; i++) { A[i] = G[l * 4 + i]; (this.keepS ??= F(4))[i] = G[q + i]; } B.stretch(X[h] + x, X[h + 1] + y, X[h + 2] + z, GIVE); G.set(A, l * 4); G.set(this.keepS, q); };
    let e = this.butts(O, true); if (e <= -SOFT) return; const far = min(0.5, soft(e)); qv(V1, 0, G, q, 0, 0, 1); const m = 1 / max(0.6, hypot(V1[0], V1[2])); move(V1[0] * far * m, 0, V1[2] * far * m);
    e = this.butts(O, true); const top = this.butts(O2); e = max(O[1], top > 0 ? min(top * 1.6, max(0, this.body.plate.hh - O2[0] + 0.02)) : 0); if (e > 1e-4) move(0, -min(0.13, e), 0); // a shoulder that leans out over the upper corner needs only a lower rim
    if (O[1] > 1e-4) { this.butts(O, true); const a = 0.4 * (1 - exp(-O[2] / 0.4)); if (a > 1e-3) { qa(T0, 0, 1, 0, 0, a); qm(T1, 0, G, q, T0, 0); G.set(T1, q); } } // and where his arm is already stretched, the head of the board tips away from him
  }
  // ---- and it makes room for his own arm with the weapon: shoulder and arm go past its right edge, so when they come through the board it slides to his left, no faster than an arm can
  elbow(dt) {
    const B = this.body, { G, X } = B, p = B.plate, g = B.hand(0), q = QS * 4, l = C.hand_l, h = l * 3; qv(V1, 0, G, q, 0, 0, 1); const nx = V1[0], ny = V1[1], nz = V1[2]; qv(V1, 0, G, q, 0, 1, 0); const ux = V1[0], uy = V1[1], uz = V1[2]; qv(V1, 0, G, q, 1, 0, 0); const ax = V1[0], ay = V1[1], az = V1[2], cx = g[0] + nx * BOSS, cy = g[1] + ny * BOSS, cz = g[2] + nz * BOSS; let need = 0;
    for (const [a, b, k, r] of ARM) { const x = X[a] + (X[b] - X[a]) * k - cx, y = X[a + 1] + (X[b + 1] - X[a + 1]) * k - cy, z = X[a + 2] + (X[b + 2] - X[a + 2]) * k - cz, u = min(1, abs((x * ax + y * ay + z * az) / p.hw)), side = x * ax + y * ay + z * az, v = x * ux + y * uy + z * uz, e = x * nx + y * ny + z * nz - p.front + p.back + p.sag * u * u + r; if (side > 0) continue; need = max(need, (side + p.hw + r) * clamp((e + 0.03) / 0.05) * clamp((p.hh + r - abs(v)) / 0.05)); }
    if (this.modeR && this.gear?.weapon) { // and his blade, where it passes the board
      const L = this.gear.weapon.length, w = B.hand(1), wx = w[0] - cx, wy = w[1] - cy, wz = w[2] - cz; qv(V1, 0, G, QW * 4, 0, 0, 1); const s0 = wx * ax + wy * ay + wz * az, v0 = wx * ux + wy * uy + wz * uz, e0 = wx * nx + wy * ny + wz * nz, s1 = V1[0] * ax + V1[1] * ay + V1[2] * az, v1 = V1[0] * ux + V1[1] * uy + V1[2] * uz, e1 = V1[0] * nx + V1[1] * ny + V1[2] * nz, bend = this.kind === 'thraex' ? 0.1 : 0;
      let t = e1 > 0.1 ? (p.front - e0) / e1 : 9; for (let i = 0; i < 2 && t < 9; i++) { const u = min(1, abs((s0 + s1 * t) / p.hw)); t = (p.front - p.sag * u * u - e0) / e1; } const side = s0 + s1 * t, top = p.hh - (v0 + v1 * t); if (t > -0.05 && t < L + 0.08 && side < 0) need = max(need, (side + p.hw + 0.035 + bend * clamp(t / L)) * clamp((top + 0.02) / 0.06) * clamp((L + 0.08 - t) / 0.08) * clamp((t + 0.05) / 0.05)); }
    need = min(need, 0.24); if (dt > 0) this.aside9 = (this.aside9 ?? 0) + clamp((need - (this.aside9 ?? 0)) * (1 - exp(-dt * 45)), -1.2 * dt, 5 * dt); const s = this.aside9 ?? 0; if (s < 1e-4) return;
    for (let i = 0; i < 4; i++) { A[i] = G[l * 4 + i]; (this.keepS ??= F(4))[i] = G[q + i]; } B.reachTo(C.upperarm_l, X[h] + ax * s, X[h + 1] + ay * s, X[h + 2] + az * s); G.set(A, l * 4); G.set(this.keepS, q);
  }
  // ---- what he holds stays out of his own flesh and out of the sand
  // the weapon turns about the fist, from the way it points to the way x, y, z; r: the hand that turns with it, or -1
  point9(r, lx, ly, lz, x, y, z) { const { G } = this.body, q = QW * 4; qs(T0, 0, lx, ly, lz, x, y, z); for (const i of r < 0 ? [q] : [q, r * 4]) { qm(T1, 0, T0, 0, G, i); G.set(T1, i); } }
  // Butt and blade against his trunk and legs (FLESH): the place that is deepest is turned out of the way about the fist; near the fist, where turning does not help, the arm goes outward.
  // aim9: how far the weapon is turned, off5: how far the hand is moved. Each picture begins with what the last one found, so it stays on the same side of the leg, and changes no faster than an arm
  flesh(r, dt) {
    const B = this.body, { G, X } = B, w = this.gear?.weapon, h = r * 3, fat = this.kind === 'retiarius' ? -0.02 : 0; if (!w) return; const O = this.aim9 ??= F(3), S = this.off5 ??= F(3), n0 = this.free9 ??= F(3), D = this.way9 ??= F(3), M = this.move9 ??= F(3), k = exp(-dt * 5), most9 = this.modeL === 2 ? 0.3 : 0.6;
    qv(n0, 0, G, QW * 4, 0, 0, 1); const g = B.hand(1), hx = g[0], hy = g[1], hz = g[2]; for (let i = 0; i < 3; i++) { D[i] = n0[i] + O[i] * k; M[i] = S[i] * k; }
    if (dt > 0) for (let n = 0; n < 3; n++) {
      const l = hypot(D[0], D[1], D[2]) || 1, x = D[0] / l, y = D[1] / l, z = D[2] / l, gx = hx + M[0], gy = hy + M[1], gz = hz + M[2]; let most = 0.004, at = 0, ox = 0, oy = 0, oz = 0;
      for (const [b, e, k, u, f, side, R] of FLESH) { qv(V2, 0, G, b * 4, side, u, f); const i = b * 3, j = e * 3, px = X[i] + (X[j] - X[i]) * k + V2[0] - gx, py = X[i + 1] + (X[j + 1] - X[i + 1]) * k + V2[1] - gy, pz = X[i + 2] + (X[j + 2] - X[i + 2]) * k + V2[2] - gz, a = clamp(px * x + py * y + pz * z, -w.back, w.length); if (abs(a) < 0.07) continue; const dx = x * a - px, dy = y * a - py, dz = z * a - pz, d = hypot(dx, dy, dz) || 1e-6, m = R + (R > 0.12 ? fat : 0) - d; if (m > most) { most = m; at = a; ox = dx / d; oy = dy / d; oz = dz / d; } }
      if (!at) break; const o = ox * x + oy * y + oz * z; ox -= x * o; oy -= y * o; oz -= z * o; const turn = clamp((abs(at) - 0.07) / 0.2), t = min(0.45, (most * turn) / abs(at)) * (at < 0 ? -1 : 1), m = min(0.09, most * (1 - turn)); D[0] = x + ox * t; D[1] = y + oy * t; D[2] = z + oz * t; M[0] += ox * m; M[1] += oy * m; M[2] += oz * m;
    }
    if (dt > 0) { for (let i = 0; i < 3; i++) { D[i] -= n0[i]; } let l = hypot(D[0], D[1], D[2]), c = l > most9 ? most9 / l : 1; for (let i = 0; i < 3; i++) D[i] = D[i] * c - O[i]; l = hypot(D[0], D[1], D[2]); c = min(1, (3 * dt) / (l || 1)); for (let i = 0; i < 3; i++) O[i] += D[i] * c; l = hypot(M[0], M[1], M[2]); c = l > 0.1 ? 0.1 / l : 1; for (let i = 0; i < 3; i++) M[i] = M[i] * c - S[i]; l = hypot(M[0], M[1], M[2]); c = min(1, (0.9 * dt) / (l || 1)); for (let i = 0; i < 3; i++) S[i] += M[i] * c; }
    if (abs(O[0]) + abs(O[1]) + abs(O[2]) > 1e-3) this.point9(r, n0[0], n0[1], n0[2], n0[0] + O[0], n0[1] + O[1], n0[2] + O[2]);
    if (abs(S[0]) + abs(S[1]) + abs(S[2]) > 1e-3) { for (let i = 0; i < 4; i++) A[i] = G[r * 4 + i]; B.reachTo(C.upperarm_r, X[h] + S[0], X[h + 1] + S[1], X[h + 2] + S[2]); G.set(A, r * 4); }
  }
  // a point or a butt that would go into the ground is held up by it
  sand(r) {
    const { G } = this.body, w = this.gear.weapon, g = this.body.hand(r < 0 ? 0 : 1), y0 = g[1] - 0.012; if (y0 < 0.03) return; qv(V1, 0, G, QW * 4, 0, 0, 1); const s = r < 0 ? this.shaft2 || 0.6 : 0, len = w.length - s, back = w.back + s, x = V1[0], y = V1[1], z = V1[2], up = y > 0 ? min(y, y0 / back) : max(y, -y0 / max(0.1, len)); if (abs(up - y) < 1e-4) return; let h = hypot(x, z), a = x, b = z; if (h < 0.02) { a = 0; b = 1; h = 1; } const k = sqrt(max(0, 1 - up * up)) / h; this.point9(r, x, y, z, a * k, up, b * k);
  }
  // the lower rim stands on the sand, not in it
  rest5() {
    const B = this.body, { G, X } = B, p = B.plate, g = B.hand(0), q = QS * 4, l = C.hand_l, h = l * 3; qv(V1, 0, G, q, 1, 0, 0); const ay = abs(V1[1]); qv(V1, 0, G, q, 0, 1, 0); const uy = abs(V1[1]); qv(V1, 0, G, q, 0, 0, 1); const round = p.hh < 0.36 && this.kind === 'hoplomachus', low = g[1] + V1[1] * (BOSS + p.front - p.sag) - (round ? hypot(ay * p.hw, uy * p.hh) : ay * p.hw + uy * p.hh), up = -0.012 - low; if (up <= 0) return;
    for (let i = 0; i < 4; i++) { A[i] = G[l * 4 + i]; (this.keepS ??= F(4))[i] = G[q + i]; } B.reachTo(C.upperarm_l, X[h], X[h + 1] + up, X[h + 2]); G.set(A, l * 4); G.set(this.keepS, q);
  }
  // V2: where the knee of leg s goes when it is turned about the line from hip to ankle, metres for each radian; V0: that line
  kneeWay(s) { const X = this.body.X, h = KNEE[s] - 3, k = h + 3, f = h + 6, x = X[f] - X[h], y = X[f + 1] - X[h + 1], z = X[f + 2] - X[h + 2], l = hypot(x, y, z) || 1, a = X[k] - X[h], b = X[k + 1] - X[h + 1], c = X[k + 2] - X[h + 2]; V0[0] = x / l; V0[1] = y / l; V0[2] = z / l; V2[0] = V0[1] * c - V0[2] * b; V2[1] = V0[2] * a - V0[0] * c; V2[2] = V0[0] * b - V0[1] * a; }
  kneeTo(s, angle) { const { G } = this.body, B = this.body, a = s ? C.thigh_r : C.thigh_l; this.kneeWay(s); qa(T0, 0, V0[0], V0[1], V0[2], angle); for (const i of [a, a + 1]) { qm(T1, 0, T0, 0, G, i * 4); G.set(T1, i * 4); } B.place3(a + 1); }
  // a shield that is pushed leans no further than 25 degrees: his forearm is behind it
  upright(G, most) { const q = QS * 4; qv(V1, 0, G, q, 0, 1, 0); const a = Math.acos(clamp(V1[1], -1, 1)); if (a <= most) return; const l = hypot(V1[2], V1[0]) || 1; qa(T0, 0, -V1[2] / l, 0, V1[0] / l, a - most); qm(T1, 0, T0, 0, G, q); G.set(T1, q); }
  // and one that takes a blow, no further than 25: from 15 on every degree is harder to get. k: how much of this holds now. Raised before the face (strict) no further than 15, or its rim comes down on his helmet
  steady(G, k) { const q = QS * 4; qv(V1, 0, G, q, 0, 1, 0); const a = Math.acos(clamp(V1[1], -1, 1)), u = this.strict ?? 0, a0 = (15 - 7 * u) * RAD, m = (10 - 3 * u) * RAD; if (a <= a0) return; const to = a0 + m * (1 - exp((a0 - a) / m)), l = hypot(V1[2], V1[0]) || 1; qa(T0, 0, -V1[2] / l, 0, V1[0] / l, (a - to) * k); qm(T1, 0, T0, 0, G, q); G.set(T1, q); }
  // wide clothes: a hand that hangs at the hip stays outside the cloth. loose: half width and half depth of the skirt with the hand, in metres
  clear(a, h) {
    const B = this.body, { G, X } = B, [w, d] = this.loose, x = X[h * 3] - X[0], y = X[h * 3 + 1] - X[1], z = X[h * 3 + 2] - X[2], near = clamp((0.42 - y) / 0.16), q = hypot(x / w, z / d); if (!near || q >= 1.15 || q < 0.2) return;
    const m = 1 + (near * (q < 0.85 ? 1 - q : ((1.15 - q) ** 2) / 0.6)) / q; for (let i = 0; i < 4; i++) A[i] = G[h * 4 + i]; B.reachTo(a, X[0] + x * m, X[h * 3 + 1], X[2] + z * m); G.set(A, h * 4);
  }
  get CORE() { return C; } // number of each bone in body.G and body.X
  points() { super.points(); if (this.gear?.weapon) { this.worldOf(WEAPON, this.body.tip0, this.tip); this.worldOf(WEAPON, this.body.grip0, this.mid); } }
  // the arm gives way when the point meets something, but no faster than an arm can
  yield(o) {
    let r = super.yield(o); const f = this.fix, g = this.fixWas, x = f[0] - g[0], y = f[1] - g[1], z = f[2] - g[2], d = hypot(x, y, z), deep = this.pierced(o), most = (deep > 0.1 ? 16 : 9) * this.lastDt; if (d > most) { const k = most / d; f[0] = g[0] + x * k; f[1] = g[1] + y * k; f[2] = g[2] + z * k; r = 0.0045; } return max(r, deep > 0.02 ? 0.0045 : 0);
  }
  // How much of his weapon stands through the board of the other man, metres. When it is much, and the arm cannot draw it back so quickly, the board turns the weapon aside, past the edge that is nearest
  pierced(o) {
    const w = this.gear?.weapon; if (!w || !this.modeR || o.modeL !== 1 || !o.body.plate || this.cross > 0) return 0; const p = o.body.plate, e = this.edge9 ??= [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [n, a, u, d] = e, c = o.shieldC, m = this.mid; o.toDir(p.n, n); o.toDir(p.ac, a); o.toDir(p.up, u); this.toDir(this.axisNow(d), d); const dn = dot(d, n), dx = m[0] - c[0], dy = m[1] - c[1], dz = m[2] - c[2], s0 = dx * a[0] + dy * a[1] + dz * a[2], v0 = dx * u[0] + dy * u[1] + dz * u[2], e0 = dx * n[0] + dy * n[1] + dz * n[2]; if (dn > -0.05 || e0 < p.front) return 0;
    let t = (p.front - e0) / dn; const da = dot(d, a), du = dot(d, u); for (let i = 0; i < 2; i++) { const q = min(1, abs((s0 + da * t) / p.hw)); t = (p.front - p.sag * q * q - e0) / dn; } const s = s0 + da * t, v = v0 + du * t, L = w.length; if (!(t > 0 && t < L) || abs(s) > p.hw || abs(v) > p.hh) return 0; const deep = L - t; if (deep < 0.06 || !(this.lastDt > 0)) return deep;
    const side = p.hw - abs(s) + 0.03, top = p.hh - v + 0.03, low = v < -0.3 * p.hh ? p.hh + v + 0.03 : 9, k = min(side, top, low), [E, sg] = k === side ? [a, s < 0 ? -1 : 1] : [u, k === top ? 1 : -1], turn = min(k / max(0.35, t), 11 * this.lastDt) * sg, cy = cos(this.yaw), sy = sin(this.yaw), O = this.off9 ??= F(3); O[0] += (E[0] * cy - E[2] * sy) * turn; O[1] += E[1] * turn; O[2] += (E[0] * sy + E[2] * cy) * turn; const l = hypot(O[0], O[1], O[2]); if (l > 0.7) for (let i = 0; i < 3; i++) O[i] *= 0.7 / l; return deep;
  }
  turned9(r, dt) { const O = this.off9; if (!O || abs(O[0]) + abs(O[1]) + abs(O[2]) < 1e-3) return; const k = exp(-dt * 7); for (let i = 0; i < 3; i++) O[i] *= k; qv(V1, 0, this.body.G, QW * 4, 0, 0, 1); this.point9(r, V1[0], V1[1], V1[2], V1[0] + O[0], V1[1] + O[1], V1[2] + O[2]); }
  axisNow(out) { qv(out, 0, this.body.G, QW * 4, 0, 0, 1); return out; }
  gear3() { // the two things in his hands, as bones of their own
    const B = this.body, { G, R, P } = B, w = this.gear?.weapon, p = B.plate; if (w) { const g = B.hand(1); if (this.cross > 0) { const e = ease(this.cross), s = this.shaft2 || 0.6, h = B.hand(0); qv(V1, 0, G, QW * 4, 0, 0, 1); for (let i = 0; i < 3; i++) g[i] += (h[i] - V1[i] * s - g[i]) * e; } qm(T0, 0, G, QW * 4, B.wq, 0); qmat(R, WEAPON * 9, T0, 0); const v = B.grip0, m = WEAPON * 9; for (let i = 0; i < 3; i++) P[WEAPON * 3 + i] = g[i] - (R[m + i * 3] * v[0] + R[m + i * 3 + 1] * v[1] + R[m + i * 3 + 2] * v[2]); }
    if (p) { const g = B.hand(0); if (this.modeL === 1) { qm(T0, 0, G, QS * 4, B.sq, 0); qmat(R, SHIELD * 9, T0, 0); qv(V1, 0, G, QS * 4, 0, 0, BOSS); const m = SHIELD * 9; for (let i = 0; i < 3; i++) P[SHIELD * 3 + i] = g[i] + V1[i] - (R[m + i * 3] * p.rel[0] + R[m + i * 3 + 1] * p.rel[1] + R[m + i * 3 + 2] * p.rel[2]); } B.shieldFace(); }
  }
  // eyes first, then the head, then a little of the back; the small movements of the recording stay
  watchPoint(out) { const c = this.lookAt; const cy = cos(this.yaw), sy = sin(this.yaw), dx = c[0] - this.x, dz = c[2] - this.z; out[0] = dx * cy - dz * sy; out[1] = c[1] - this.y; out[2] = dx * sy + dz * cy; return out; }
  // 0 alive, 1 dead: he holds his head no more and does not breathe. limp: [from, to] in the clip of the fall, dead: 1 in the poses after it
  lifeless() { const c = this.act?.clip, z = c ? c.limp ?? (c.name === 'all/takeblow' ? [0.2, 0.7] : null) : null; return z ? ease(clamp((this.t - z[0]) / (z[1] - z[0]))) : !c && (this.now?.dead || this.now?.name === 'all/lieface') ? 1 : 0; }
  gaze(dt) {
    const B = this.body, { G, X } = B, h = C.head, H = this.head2; let y = 0, p = 0, ey = 0, ep = 0; qv(V, 0, G, h * 4, 0, 0, 1); const hy = Math.atan2(V[0], V[2]), hp = Math.asin(clamp(V[1], -1, 1)); if (this.look) { this.watchPoint(V1); const dx = V1[0] - X[h * 3], dy = V1[1] - X[h * 3 + 1] - 0.08, dz = V1[2] - X[h * 3 + 2], ty = Math.atan2(dx, dz), tp = Math.atan2(dy, hypot(dx, dz)); qv(V, 0, G, C.spine_03 * 4, 0, 0, 1); const cy = Math.atan2(V[0], V[2]); y = clamp(wrap(ty - cy), -1.15, 1.15) + cy - hy; y = wrap(y) * 0.86; p = clamp(tp * 0.85 - 0.03, -0.75, 0.6) - hp; p *= 0.8; ey = wrap(ty - hy); ep = tp - hp; } if (!this.look && !this.firstPerson && !this.act && !this.now.raw) {
      // With no explicit target the gaze should reach a bend before
      // the shoulders do. Compensate for the world-space spring below.
      const k = abs(this.turnLead);
      const side = !this.fighter && !this.gait ? .32 * this.bank * (1 - k) : 0;
      y += this.turnLead * .58 + side - hy * max(k * .68, this.travel * .76);
      ey += this.turnLead * .66 + side;
    }
    if (this.paceOn && !this.look) p -= .8 * (hp + .03); // eyes on where he goes, not on his feet
    p -= this.nod * RAD * 0.8;
    // the head is held still in the world while the breast below it twists: the spring works on where the face points, not on the turn of the neck
    const w = this.look ? 11 : this.firstPerson ? 16 : 16 + 5 * abs(this.turnLead), W = this.face2, gy = this.yaw + hy + y, gp = hp + p; if (!this.faceOn) { if (dt > 0) this.faceOn = true; W[0] = gy; W[1] = gp; W[2] = W[3] = 0; } else if (dt > 0) for (const [i, g] of [[0, W[0] + wrap(gy - W[0])], [1, gp]]) { W[i + 2] = clamp(W[i + 2] + (w * w * (g - W[i]) - 1.9 * w * W[i + 2]) * dt, -7, 7); W[i] += W[i + 2] * dt; } H[0] = clamp(wrap(W[0] - this.yaw - hy), -1.4, 1.4); H[1] = clamp(W[1] - hp, -1, 1); { const g = this.lifeless(); if (g > 0) { H[0] *= 1 - g; H[1] *= 1 - g; if (g > 0.99) { W[0] = this.yaw + hy; W[1] = hp; W[2] = W[3] = 0; } } const z = this.act?.clip.dazed; if (z && this.speed > 0) { const s = max(clamp(1 - this.t / z[0]), ease(clamp((this.t - z[1]) / (z[2] - z[1])))); H[0] *= s; H[1] *= s; } } // hurt: for as long as the clip says (dazed: gone, begins to look, looks again) his head goes where the blow throws it and hangs there. The wish to look at the other man had pulled it upright within a tenth of a second
    // Place the impact after gaze stabilisation so tracking cannot
    // cancel a hit. Return control to the finishing clip on a fall.
    if (this.reaction) {
      const o = this.reaction.out, k = RAD*(1-this.lifeless());
      H[0] = clamp(H[0]+o[10]*k,-1.4,1.4);
      H[1] = clamp(H[1]+o[9]*k,-1,1);
    }
    if (dt > 0) { if ((this.saccade[2] -= dt) < 0) { this.saccade[2] = rnd(0.4, 2.2); this.saccade[0] = rnd(-0.035, 0.035); this.saccade[1] = rnd(-0.02, 0.02); } }
    this.eyes[0] = clamp(ey - H[0] + this.saccade[0], -0.55, 0.55); this.eyes[1] = clamp(ep - H[1] + this.saccade[1], -0.35, 0.3); // left and up, for the eyeballs
    const n = C.neck_01, turn = (i, s) => { qa(T0, 0, 0, 1, 0, H[0] * s); qa(T1, 0, cos(hy), 0, -sin(hy), -H[1] * s); qm(T2, 0, T0, 0, T1, 0); qm(T1, 0, T2, 0, G, i * 4); G.set(T1, i * 4); }; turn(n, 0.45); B.place3(h); turn(h, 1);
    if (this.kind) { const lim = 1.35; qc(T0, 0, G, C.spine_03 * 4, G, h * 4); ql(V, 0, T0, 0); const l = hypot(V[0], V[1], V[2]); if (l > lim) { const s = lim / l; qe(T1, 0, V[0] * s, V[1] * s, V[2] * s); qm(T2, 0, G, C.spine_03 * 4, T1, 0); G.set(T2, h * 4); } }
  }
  dangle(dt) { const w = this.swing; if (dt > 0) { const cy = cos(this.yaw), sy = sin(this.yaw), bx = this.vx * cy - this.vz * sy, bz = this.vx * sy + this.vz * cy; for (let i = 0; i < 2; i++) { const pull = i ? (bx - (this.bx ?? bx)) / dt : (bz - (this.bz ?? bz)) / dt; w[i + 2] += (-38 * w[i] - 2.2 * w[i + 2] + clamp(pull, -8, 8) * 3.2) * dt; w[i] += w[i + 2] * dt; } this.bx = bx; this.bz = bz; } const R = this.body.R, a = clamp(w[0], -0.7, 0.7), b = -clamp(w[1], -0.7, 0.7); qe(T0, 0, a, 0, b); qmat(R, 52 * 9, T0, 0); }
}
// from joint a, share of the bone below it, half thickness with the greave, metres
const KNEE = [C.calf_l * 3, C.calf_r * 3], LEGS = [C.thigh_l, C.thigh_r].flatMap((t) => [[t, 0.55, 0.08], [t, 0.78, 0.075], [t + 1, 0, 0.076], [t + 1, 0.2, 0.072], [t + 1, 0.45, 0.066], [t + 1, 0.7, 0.06]]), SOFT = 0.02, ROOM = 0.22, LEAN2 = 0.3; // S  metres before the touch at which the board begins to go; how far it goes, metres; and how far its foot swings out, radians
const BROW = [[0.17, 0.21, 0.125, 0.1, 0.15], [0.125, 0.15, 0.1, 0.09, 0.14]].map(([w, d, y, w2, d2]) => [-1.5, -1.1, -0.75, -0.4, 0, 0.4, 0.75, 1.1, 1.5].flatMap((a) => [[sin(a) * w, y, cos(a) * d], [sin(a) * w2, 0.03, cos(a) * d2]])); // S  brimmed helmets, round helmets: metres from the joint of the head to his left, up, forward
const FLESH = [[C.pelvis, C.pelvis, 0, 0, 0.03, 0, 0.17], [C.pelvis, C.pelvis, 0, 0.12, 0.05, 0, 0.16], [C.spine_03, C.spine_03, 0, 0, 0.06, 0.05, 0.17], [C.spine_03, C.spine_03, 0, 0, 0.06, -0.05, 0.17], [C.spine_03, C.spine_03, 0, 0.12, 0.06, 0.07, 0.15], [C.spine_03, C.spine_03, 0, 0.12, 0.06, -0.07, 0.15], ...[C.thigh_l, C.thigh_r].flatMap((t) => [[t, t + 1, 0.35, 0, 0, 0, 0.09], [t, t + 1, 0.7, 0, 0, 0, 0.085], [t, t + 1, 1, 0, 0, 0, 0.078], [t + 1, t + 2, 0.33, 0, 0, 0, 0.074], [t + 1, t + 2, 0.7, 0, 0, 0, 0.062]])]; // S  his trunk and legs as balls: from joint, to joint, share of the way, up, forward and to his left in the frame of the bone, radius (measured on body_*.bin.z)
const BREAST = [[C.upperarm_r, C.head, 0, 0.088, 0, 0], [C.upperarm_r, C.upperarm_l, 0.22, 0.1, -0.09, 0.1], [C.upperarm_r, C.upperarm_l, 0.5, 0.1, -0.09, 0.11], [C.upperarm_r, C.upperarm_l, 0.78, 0.1, -0.09, 0.1], [C.upperarm_r, C.upperarm_l, 0.25, 0.1, -0.2, 0.1], [C.upperarm_r, C.upperarm_l, 0.6, 0.1, -0.2, 0.11]].map(([a, b, ...q]) => [a * 3, b * 3, ...q]); // shoulder and breast, each a ball, as ARM; the last two numbers: up and forward in the frame of the breast. The bodies' breast stands 21 to 22 cm before the line of the shoulders (measured on body_*.bin.z)
const ARM = [[0, 0, 0.088], [0, 0.35, 0.074], [0, 0.7, 0.06], [1, 0, 0.052], [1, 0.3, 0.05], [1, 0.65, 0.044], [1, 1, 0.042]].map(([n, k, r]) => [[C.upperarm_r, C.lowerarm_r][n] * 3, [C.lowerarm_r, C.hand_r][n] * 3, k, r]); // S  places on the arm with the weapon, each a ball: from joint, to joint, how far between them, radius with the padding
const soft = (e) => (e <= -SOFT ? 0 : e < SOFT ? (e + SOFT) ** 2 / (4 * SOFT) : e);
const GIVE = 0.05; // S  metres by which the left shoulder goes forward with a board that the arm alone cannot hold clear of the breast
const AWAY = [0.22, 0.18]; // S  the net man as the player (mine): his left shoulder is drawn back and down by so many radians, about 4 cm each. The bronze stands beside his cheek as before, but he looks past it, as he had to
// S  how fast a long shaft may turn, radians a second, and how soon it gets there, radians a second and second: two hands on the trident, one on the spear. In a man's own blow both are higher, because he throws his body into it
const MASS = { retiarius: [4.6, 48], hoplomachus: [5.0, 52] }, DRIVE = [1.5, 2.2];
const Z36 = F(SIZE), Z4 = F(4); Z4[3] = 1;
const add = (L, p, x, y, z) => { if (x === 0 && y === 0 && z === 0) return; qe(T0, 0, x, y, z); qm(T1, 0, L, p, T0, 0); L.set(T1, p); };
HeroBody.prototype.shieldFace = function () { const p = this.plate, b = SHIELD, m = b * 9, R = this.R; for (let i = 0; i < 3; i++) p.c[i] = this.P[b * 3 + i] + R[m + i * 3] * p.rel[0] + R[m + i * 3 + 1] * p.rel[1] + R[m + i * 3 + 2] * p.rel[2]; for (const [o, v] of [[p.n, p.n0], [p.up, p.up0], [p.ac, p.ac0]]) for (let i = 0; i < 3; i++) o[i] = R[m + i * 3] * v[0] + R[m + i * 3 + 1] * v[1] + R[m + i * 3 + 2] * v[2]; };

// ---- for a model with a skeleton of its own (glTF): sets the turn of every bone, whatever its rest turn. bones: three.js Bones.
export class HeroSkin {
  constructor(bones, restWorld) { // restWorld: for each bone { p: [x, y, z], q: [x, y, z, w] } in the rest pose, in metres
    const n = bones.map((b) => b.name), J = Object.fromEntries(n.map((b, i) => [b, restWorld[i].p])), sp = n.filter((b) => /^spine_\d+$/.test(b)).sort(), nk = n.filter((b) => /^neck_\d+$/.test(b)).sort(), T = toTpose(J); this.joints = jointList(J); this.bones = bones; this.rest = restWorld; this.par = bones.map((b) => bones.indexOf(b.parent)); this.order = bones.map((_, i) => i).sort((a, b) => this.deep(a) - this.deep(b)); this.W = F(n.length * 4); this.sp = sp.length; this.pelvis = n.indexOf('pelvis'); this.local = bones.map((_, i) => (this.par[i] < 0 ? restWorld[i].q : mul([-restWorld[this.par[i]].q[0], -restWorld[this.par[i]].q[1], -restWorld[this.par[i]].q[2], restWorld[this.par[i]].q[3]], restWorld[i].q)));
    this.kind = n.map((b) => (/^spine_\d+$/.test(b) ? ['mix', C.pelvis, (sp.indexOf(b) + 1) / sp.length] : /^neck_\d+$/.test(b) && nk.length > 1 ? ['neck', (nk.indexOf(b) + 1) / (nk.length + 1)] : PEOPLE.includes(b) && b !== 'hang_l' ? ['list', PEOPLE.indexOf(b)] : ['stay'])); void T; }
  deep(i) { let n = 0; while ((i = this.par[i]) >= 0) n++; return n; }
  // man: a HeroMan made with new HeroMan(kind, skin.joints, gear). The model's root stands at (x, y, z) turned by yaw.
  apply(man) {
    const B = man.body, { Q, G, X } = B, W = this.W; for (const i of this.order) { const k = this.kind[i], b = this.bones[i], p = this.par[i]; if (k[0] === 'stay') { if (p >= 0) qm(W, i * 4, W, p * 4, this.local[i], 0); else W.set(this.local[i], i * 4); continue; }
      if (k[0] === 'mix') { const f = k[2] * 3, a = min(2, Math.floor(f)), s = f - a; for (let j = 0; j < 4; j++) T0[j] = G[a * 4 + j]; let d = 0; for (let j = 0; j < 4; j++) d += T0[j] * G[(a + 1) * 4 + j]; for (let j = 0; j < 4; j++) T0[j] = T0[j] * (1 - s) + G[(a + 1) * 4 + j] * (d < 0 ? -s : s); qn(T0, 0); } else if (k[0] === 'neck') { let d = 0; const a = C.spine_03 * 4, h = C.head * 4; for (let j = 0; j < 4; j++) d += G[a + j] * G[h + j]; for (let j = 0; j < 4; j++) T0[j] = G[a + j] * (1 - k[1]) + G[h + j] * (d < 0 ? -k[1] : k[1]); qn(T0, 0); if (!man.fighter) upright(T0, G, a, h, k[1]); } else for (let j = 0; j < 4; j++) T0[j] = Q[k[1] * 4 + j];
      qm(W, i * 4, T0, 0, this.rest[i].q, 0); if (p >= 0) qc(T1, 0, W, p * 4, W, i * 4); else for (let j = 0; j < 4; j++) T1[j] = W[i * 4 + j]; b.quaternion.set(T1[0], T1[1], T1[2], T1[3]); if (i === this.pelvis) { const r = p >= 0 ? this.rest[p] : null; V[0] = X[0]; V[1] = X[1]; V[2] = X[2]; if (r) { Q0[0] = -r.q[0]; Q0[1] = -r.q[1]; Q0[2] = -r.q[2]; Q0[3] = r.q[3]; qv(V1, 0, Q0, 0, X[0] - r.p[0], X[1] - r.p[1], X[2] - r.p[2]); b.position.set(V1[0], V1[1], V1[2]); } else b.position.set(V[0], V[1], V[2]); } }
  }
}
const Q0 = F(4);
// Men who do not fight carry the head over the shoulders. In the recordings the neck leans on with the breast, and with the head level again on top of it the chin was thrust out: the line of nape and ear stood at 40 degrees, men who stand well have 50. The neck keeps only a part of that lean and gives more where he bows his head; deep bends stay as they are.
const HOLD = 0.3; // S  most that is taken back, radians
function upright(q, G, breast, head, k) {
  const down = (o, at) => { qv(V1, 0, o, at, 0, 0, 1); return -Math.asin(clamp(V1[1], -1, 1)); }, b = down(G, breast), e = down(q, 0) - max(-0.12, k * 0.8 * down(G, head) + 0.05 * b - 0.09), w = clamp((0.95 - b) / 0.5); if (e <= 0 || w <= 0) return;
  qa(T1, 0, 1, 0, 0, -HOLD * Math.tanh(e / HOLD) * w * w * (3 - 2 * w)); qm(T2, 0, q, 0, T1, 0); for (let j = 0; j < 4; j++) q[j] = T2[j];
}
// The place and turn of the weapon (grip, z along the blade, y to the palm) and of the shield (middle, z outward, y up), in the man's own frame. For kit that hangs on bones "weapon" and "shield".
export function gearAt(man, which, p, q) { const B = man.body, g = B.hand(which ? 0 : 1), o = (which ? QS : QW) * 4; for (let i = 0; i < 4; i++) q[i] = B.G[o + i]; for (let i = 0; i < 3; i++) p[i] = g[i]; if (which) { qv(V1, 0, q, 0, 0, 0, BOSS); for (let i = 0; i < 3; i++) p[i] += V1[i]; } }
// A thing that hangs and swings: crest, tail of a loincloth, strap. Give it to man.hooks: hooks.push(swinger('head', { stiff: 90, damp: 6 }, (x, z) => bone.rotation.set(x, 0, z)))
export function swinger(bone, { stiff = 80, damp = 5, pull = 0.05, most = 0.6, drop = 0.1 } = {}, set) { const s = F(9), at = F(3), i = BONE[bone]; let ready = false; return (man, dt) => { if (!(dt > 0)) return; man.world(i, null, at); if (!ready) { ready = true; s.set(at, 4); } for (const k of [0, 2]) { const v = clamp((at[k] - s[4 + k]) / dt, -8, 8), a = clamp((v - s[k ? 8 : 7]) / dt, -60, 60); s[k ? 8 : 7] = v; const j = k ? 1 : 0; s[2 + j] += (-stiff * s[j] - damp * s[2 + j] - a * pull * 10 - v * drop * 10) * dt; s[j] = clamp(s[j] + s[2 + j] * dt, -most, most); s[4 + k] = at[k]; } const c = cos(man.yaw), n = sin(man.yaw), x = s[0] * c - s[1] * n, z = s[0] * n + s[1] * c; set(z, -x, man); }; }
