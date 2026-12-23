// The seats as they are drawn: single blocks with a lip, a foot channel and fine joints, the low walls between
// the zones, stairs, parapets round the openings, and the timber rows. Heights and places come from seating.js.
import { CAVEA as C, ARENA_Y, PART, SHEET } from './spec.js';
import { point, radius, CENTRE } from './plan.js';
import { along, outward } from './geom.js';
import { rand, V3, PROFILE } from './mason.js';
import { STRIPS, MOUTH, D, LEVEL as Z, EXIT_LOW, EXIT_HIGH, WOOD_EXITS, SENATOR_BAYS, BOX_STAIR_BAYS, lowerProfile, heightAt } from './seating.js';
import { FLIGHTS } from './building.js';

const TAU = Math.PI * 2, { add, mul, unit } = V3;
export const CUT = { blockLong: 2.25, plankLong: 4.8, joint: 0.005, lip: 0.085, recess: 0.05, balteus: 0.05, gutter: 0.1, sectors: 3, parapet: 0.72, parapetThick: 0.2 }; // S
const STONE = { marble: 'marbleBlock', travertine: 'travertineBlock', timber: 'timber', marbleColour: 'marbleColour', paving: 'paving' };

// Front edge of a step: [s, y, shading, b] with b marking a rounded piece. p is the level in front of it.
function lip(s, p, y) {
  const h = y - p; if (h < 0.12) return [[s, p, 0.75], [s, y - 0.014, 1], [s + 0.012, y, 1]];
  if (h > 0.7) { // low wall between two zones, with foot and crown
    const e = C.divider && CUT.balteus; return [[s - e, p - 0.01, 0.5], [s - e, p + 0.11, 0.9], [s - e * 0.8, p + 0.135, 0.9], [s - e * 0.45, p + 0.15, 0.8], [s - e * 0.2, p + 0.18, 0.85], [s, p + 0.2, 0.9], [s, y - 0.2, 0.95], [s - e * 0.3, y - 0.185, 0.85], [s - e * 0.35, y - 0.16, 0.85], [s - e * 0.8, y - 0.12, 0.8], [s - e, y - 0.095, 0.9], [s - e * 1.1, y - 0.09, 1], [s - e * 1.1, y - 0.016, 1], [s - e * 1.1 + 0.014, y, 1]];
  }
  const r = CUT.recess * Math.min(1, h / 0.4), t = Math.min(CUT.lip, h * 0.4);
  return [[s + r, p - 0.02, 0.45], [s + r, y - t - 0.055 * Math.min(1, h / 0.4), 0.8], [s, y - t, 0.8], [s, y - 0.02, 1], [s + 0.006, y - 0.006, 1], [s + 0.02, y, 1]];
}
// Slabs of the arena wall: two rows, a joint of 4 mm with a bevel of 12 mm on both sides. No source gives their size; 1.2 m is about 4 Roman feet. S
const GROOVE = { half: 0.0015, bevel: 0.013, deep: 0.005, proud: 0.003 }, JOINT = 1.92, WIDE = 1.2, UPPER = 8; // JOINT: height of the level joint over the sand; UPPER: the pieces of the profile below it
function profile(c) {
  const { s0, s1, y, prev, kind } = c, e = 0.09;
  if (kind === 'plank') { // open timber row: two seat planks, a board in front, a foot board behind
    const f = lip(s0, prev, y).slice(0, 0); f.push([s0 + 0.06, prev - 0.02, 0.4], [s0 + 0.06, y - 0.055, 0.6], [s0 + 0.004, y - 0.055, 0.7], [s0, y - 0.008, 1], [s0 + 0.008, y, 1]);
    const m = (s0 + c.seat) / 2; return [...f, [m - 0.008, y, 1], [m, y - 0.03, 0.2], [m + 0.008, y, 1], [c.seat, y, 1], [c.seat, y - 0.05, 0.5], [s1 + 0.1, y - 0.05, 0.6]];
  }
  if (kind === 'seat') return [...lip(s0, prev, y), [c.seat - 0.012, y, 1], [c.seat + 0.004, y - 0.05, 0.7], [s1 + e, y - 0.05, 0.55]];
  if (kind === 'walk') { const g = CUT.gutter, a = s1 - CUT.balteus - 0.02 - g; return [...lip(s0, prev, y), [a - 0.01, y, 1], [a, y - 0.01, 0.8], [a + 0.015, y - 0.05, 0.4], [a + g - 0.015, y - 0.05, 0.4], [a + g, y - 0.01, 0.7], [a + g + 0.01, y, 0.7], [s1 + 0.05, y, 0.5]]; }
  if (kind === 'arena') { // marble slabs over the travertine wall: foot, plain field, crown; the top is the first step
    const f = ARENA_Y; return [[s0 - 0.08, prev, 0.6], [s0 - 0.08, f + 0.34, 1], [s0 - 0.06, f + 0.375, 1], [s0 - 0.035, f + 0.39, 0.8], [s0 - 0.015, f + 0.44, 0.9], [s0, f + 0.46, 0.95], ...[[-0.0145, 0, 1], [-0.0015, GROOVE.deep, 0.62], [0.0015, GROOVE.deep, 0.62], [0.0145, 0, 1]].map(([h, d, k]) => [s0 + d, f + JOINT + h, k]), [s0, y - 0.3, 1], [s0 - 0.02, y - 0.285, 0.85], [s0 - 0.022, y - 0.25, 0.85], [s0 - 0.05, y - 0.2, 0.8], [s0 - 0.085, y - 0.165, 0.85], [s0 - 0.09, y - 0.15, 1], [s0 - 0.115, y - 0.145, 0.8], [s0 - 0.115, y - 0.018, 1], [s0 - 0.1, y, 1], [s1 + e, y, 0.9]];
  }
  return [...lip(s0, prev, y), [s1 + e, y, kind === 'step' ? 0.7 : 0.75]]; // podium steps and stairs
}

function courses(prof, first, wood) {
  const out = []; let prev = first;
  for (let i = 0; i < prof.length; i++) {
    const t = prof[i], n = prof[i + 1];
    if (t.head === Infinity) { prev = n.y - 0.1; out.length = 0; continue; } // building.js draws the wall over the gate arch
    if (t.skip) { prev = t.head; continue; }
    if (t.part === PART.boxN || t.part === PART.boxS || t.part === PART.passage) { prev = t.y; continue; }
    const seat = [PART.primum, PART.imum, PART.summum, PART.wood].includes(t.part), pair = seat && n && Math.abs(n.y - (t.y - 0.05)) < 1e-6 && n.part === t.part;
    const kind = pair ? (wood ? 'plank' : 'seat') : t.part === PART.aisle ? 'step' : t.part === PART.walk ? 'walk' : t.part === PART.arenaWall ? 'arena' : 'podium';
    const c = { s0: t.s0, s1: pair ? n.s1 : t.s1, seat: t.s1, y: t.y, prev, part: t.part, mat: STONE[t.mat], kind };
    if (kind === 'walk') for (const [z, next] of [[Z.walk1, Z.primum], [Z.walk2, Z.imum], [Z.walkIn, Z.imum2], [Z.walk3, Z.summum], [Z.walk4, Z.wood]]) if (Math.abs(z.s - t.s0) < 0.01) c.s1 = next.s; // runs on under the small steps
    if (kind === 'podium' && c.y - prev < 1e-6) { out.at(-1).s1 = t.s1; out.at(-1).key += t.s1; prev = t.y; continue; } // level with the wall top
    c.key = [kind, c.s0, c.s1, c.y, prev, t.part].map((v) => (typeof v === 'number' ? v.toFixed(3) : v)).join('|'); out.push(c); if (pair) i++; prev = pair ? n.y : t.y;
  }
  return out;
}

export function seatDetail(m, spots) {
  rows(m, STRIPS.stone, ARENA_Y - 0.02, false); rows(m, STRIPS.wood, Z.walk4.y - 0.02, true);
  uprights(m, STRIPS.stone); uprights(m, STRIPS.wood); m.sector = '';
  for (const k of EXIT_LOW) parapets(m, k, MOUTH.primum, CUT.parapet, spots);
  for (const k of EXIT_HIGH) parapets(m, k, MOUTH.imum, CUT.parapet, spots);
  for (const k of [...SENATOR_BAYS, ...BOX_STAIR_BAYS]) parapets(m, k, MOUTH.senator, 0.62);
  for (const k of WOOD_EXITS) woodRail(m, k, MOUTH.wood);
  noses(m); underWood(m);
}

function rows(m, strips, first, wood) {
  const n = strips.length, all = strips.map((s) => courses(s.drawn, first, wood)), done = new Set();
  const maps = all.map((l) => new Map(l.map((c) => [c.key, c])));
  for (let i = 0; i < n; i++) for (const c of all[i]) {
    if (done.has(`${i}/${c.key}`)) continue;
    let a = i, b = i; while (maps[(a + n - 1) % n].has(c.key) && a > i - n + 1) a--; while (maps[(b + 1) % n].has(c.key) && b < a + n - 1) b++;
    for (let q = a; q <= b; q++) done.add(`${(q + 2 * n) % n}/${c.key}`);
    const lap = (q) => Math.floor(q / n) * TAU, A = strips[(a + n) % n], B = strips[(b + 1 + n) % n], full = b - a + 1 >= n;
    course(m, c, (d) => A.phi(d) + lap(a), full ? (d) => A.phi(d) + lap(a) + TAU : (d) => B.phi(d) + lap(b + 1), !full, i * 131 + Math.round(c.s0 * 17));
  }
}
const slabCuts = (t0, t1, metre, bend) => { const a = GROOVE.half * metre, b = a + GROOVE.bevel * metre; return [t0, t0 + a, ...[...Array(bend + 1).keys()].map((i) => t0 + b + ((t1 - t0 - 2 * b) * i) / bend), t1 - a, t1]; };
function course(m, c, L, R, caps, seed) {
  const prof = profile(c), d0 = D(c.s0), len = (R(d0) - L(d0)) * radius((R(d0) + L(d0)) / 2, d0); if (len < 0.04) return;
  const n = Math.max(1, Math.round(len / (c.kind === 'plank' ? CUT.plankLong : c.kind === 'arena' ? WIDE : CUT.blockLong))), turn = c.kind === 'step' ? 0 : 0.22, cut = (i) => (i === 0 ? 0 : i === n ? 1 : (i + (rand(seed + i * 7) - 0.5) * 2 * turn) / n);
  const seg = prof.slice(1).map((q, i) => { const a = q[0] - prof[i][0], b = q[1] - prof[i][1], l = Math.hypot(a, b) || 1; return [-b / l, a / l, l]; }); // [s, y] normal, towards the arena and up
  const small = seg.map((q) => q[2] < 0.032), norm = (i, e) => { const s = seg[i], o = seg[i + (e ? 1 : -1)]; if (!small[i] || !o) return s; const w = small[o ? i + (e ? 1 : -1) : i] ? [s[0] + o[0], s[1] + o[1]] : o, l = Math.hypot(w[0], w[1]) || 1; return s[0] * o[0] + s[1] * o[1] < -0.1 ? s : [w[0] / l, w[1] / l]; };
  const N = seg.map((_, i) => [norm(i, 0), norm(i, 1)]), run = [0]; for (const q of seg) run.push(run.at(-1) + q[2]);
  for (let i = 0; i < n; i++) {
    const t0 = cut(i), t1 = cut(i + 1), e = Math.min(0.2, (c.kind === 'arena' ? 0.003 : CUT.joint) / len / Math.max(1e-6, t1 - t0)) * (t1 - t0), bend = c.kind === 'arena' ? Math.max(1, Math.round(((t1 - t0) * len) / 0.45)) : 1, ts = c.kind === 'arena' ? slabCuts(t0, t1, 1 / len, bend) : [t0, ...[...Array(bend).keys()].map((b) => t0 + e + ((t1 - t0 - e) * b) / bend), t1], last = ts.length - 1, id = seed * 3 + i, mid = L(d0) + (R(d0) - L(d0)) * ((t0 + t1) / 2);
    m.sector = `#${(((Math.floor((mid / TAU) * CUT.sectors) % CUT.sectors) + CUT.sectors) % CUT.sectors)}`;
    const ph = prof.map(([s]) => ts.map((t) => { const l = L(D(s)); return l + (R(D(s)) - l) * t; })), slab_ = c.kind === 'arena', sheets = [5, 9].map((k) => (slab_ ? SHEET * Math.floor(rand(id + k) * 64) + 0.5 : 0)), tones = slab_ ? [0.88 + 0.15 * rand(id), 0.88 + 0.15 * rand(id + 8)] : null, plainTone = 0.93 + 0.09 * rand(id), tilt = [(rand(id + 3) - 0.5) * (slab_ ? 0.05 : 0.02), (rand(id + 4) - 0.5) * 0.02], uo = [rand(id + 1) * 9, rand(id + 2) * 9], timber = c.kind === 'plank';
    const proud = [rand(id + 21), rand(id + 34)].map((v) => (v - 0.35) * GROOVE.proud), o = outward(mid), a = along(mid), dip = timber ? 0.006 : 0.004;
    const pt = prof.map(([s, y], q) => ts.map((_, j) => { const edge = j === 0 || j === last || (slab_ && (j === 1 || j === last - 1)), nn = seg[Math.min(q, seg.length - 1)], k = edge ? (slab_ ? GROOVE.deep : dip) : slab_ && q > 5 && q < 11 ? -proud[q < UPPER ? 0 : 1] : 0; return point(ph[q][j], D(s - nn[0] * k), y - nn[1] * k); }));
    const dirs = ts.map((t) => { const f = L(d0) + (R(d0) - L(d0)) * t; return slab_ ? [outward(f), along(f)] : [o, a]; }), dirOf = (v, j) => { const s = slab_ ? (j < 2 ? -0.62 : j > last - 2 ? 0.62 : 0) : j === 0 ? -0.7 : 0, [o, a] = dirs[j]; return unit([o[0] * -v[0] * -1 + a[0] * (s + tilt[0]), v[1] + tilt[1], o[2] * v[0] + a[2] * (s + tilt[0])]); };
    for (let q = 0; q < seg.length; q++) {
      const [na, nb] = N[q], hint = dirOf(seg[q], 1), row = q < UPPER ? 0 : 1, sheet = sheets[row], tone = tones ? tones[row] : plainTone, sa = prof[q][2] * tone, sb = prof[q + 1][2] * tone;
      for (let j = 0; j + 1 < ts.length; j++) {
        const u0 = uo[0] + (ph[q][j] - ph[q][0]) * radius(mid, D(prof[q][0])), u1 = uo[0] + (ph[q][j + 1] - ph[q][0]) * radius(mid, D(prof[q][0])), f = j || slab_ ? 1 : 0.8, g = (i) => (slab_ ? (i === 0 || i === last ? 0.45 : i === 1 || i === last - 1 ? 0.8 : 1) : 1), W = slab_ ? (u, v) => [u - uo[0] + sheet, v] : (u, v) => [u, v];
        m.quad(slab_ ? 'marblePodium' : c.mat, c.part, pt[q][j], pt[q][j + 1], pt[q + 1][j + 1], pt[q + 1][j], hint, [W(u0, uo[1] + run[q]), W(u1, uo[1] + run[q]), W(u1, uo[1] + run[q + 1]), W(u0, uo[1] + run[q + 1])], [dirOf(na, j), dirOf(na, j + 1), dirOf(nb, j + 1), dirOf(nb, j)], [sa * f * g(j), sa * f * g(j + 1), sb * f * g(j + 1), sb * f * g(j)]);
      }
    }
  }
  if (caps) for (const [f, s] of [[L, -1], [R, 1]]) { // cut ends
    const edge = point(f(d0), d0, 0), gate = c.s0 < 6 && Math.abs(edge[2]) < 2.6 && Math.abs(edge[0]) > 30, mat = gate ? 'marblePodium' : c.mat, w = gate ? SHEET * 3 + 0.6 : 0; // those over the gates belong to its cheeks
    const pr = c.kind === 'arena' ? [...prof.slice(0, -1), [0.02, c.y]] : prof, a = pr[0], z = pr.at(-1), low = Math.min(a[1], z[1]) - 0.02, thick = c.kind === 'walk' ? 0.12 : 0.3, slab = ['walk', 'seat', 'plank'].includes(c.kind) && c.y - low > thick + 0.1, p = slab ? [...pr, [z[0], c.y - thick], [a[0] + 0.2, c.y - thick], [a[0] + 0.2, low], [a[0], low]] : [...pr, [z[0], low], [a[0], low]], hub = slab ? [a[0] + 0.12, c.y - thick + 0.02] : [c.kind === 'arena' ? 0.01 : Math.min(z[0] - 0.02, a[0] + 0.12), low + 0.02], P = ([q, y]) => point(f(D(q)), D(q), y), h = mul(along(f(D(c.s0))), s);
    if (c.kind === 'arena') { for (let q = 0; q + 1 < prof.length; q++) { const x = prof[q], y = prof[q + 1], e = 0.02; if (y[1] - x[1] < 1e-4) continue; m.quad('marblePodium', c.part, P(x), P(y), P([e, y[1]]), P([e, x[1]]), h, [[0.5 + x[0], x[1]], [0.5 + y[0], y[1]], [0.5 + e, y[1]], [0.5 + e, x[1]]], [], [0.8, 0.8, 0.8, 0.8]); } continue; } // in level strips: a fan from one corner would cut through the hollow under the crown
    for (let q = 0; q + 1 < p.length; q++) { const x = p[q], y = p[q + 1]; if ((x[0] - hub[0]) * (y[1] - hub[1]) - (x[1] - hub[1]) * (y[0] - hub[0]) > 0) continue; m.tri(mat, c.part, P(hub), P(x), P(y), h, [hub[0] + w, hub[1]], [x[0] + w, x[1]], [y[0] + w, y[1]], h, h, h, [0.8, 0.9, 0.9]); }
  }
}

// The cheeks of the gates are clad like the wall of the arena: slabs of the same width in two rows, each with a cut of its own, and between them the same sunk joint with worn edges. One bare sheet from
// top to bottom looked like grey board. E: distance inwards and height to a point, low: the lower edge, h: the way the wall faces
function cheek(m, part, E, low, s0, s1, over, top, h, seed) {
  const n = Math.max(1, Math.round((s1 - s0) / WIDE)), J = ARENA_Y + JOINT, e = GROOVE.bevel + GROOVE.half, at = (s, y, deep) => add(E(s, y), mul(h, -deep));
  for (let i = 0; i < n; i++) {
    const cut = (j) => (j === 0 ? s0 : j === n ? s1 : s0 + ((s1 - s0) * (j + (rand(seed + j * 7) - 0.5) * 0.3)) / n), a = cut(i), b = cut(i + 1), b_ = i === n - 1 ? s1 + over : b, two = top > J + 0.25 && Math.max(low(a), low(b)) < J - 0.25;
    for (const row of two ? [0, 1] : [0]) {
      const y0 = (s) => (row ? J : low(s)), y1 = two && !row ? J : top, u = SHEET * (7 + ((seed * 3 + i * 2 + row) % 90)) + 0.6 - a, f = row ? e : 0, g = two && !row ? e : 0, l = i ? e : 0, r = i < n - 1 ? e : 0, uv = (s, y) => [s + u, y];
      const q = (A, B, C, D_, s) => m.quad('marblePodium', part, at(...A), at(...B), at(...C), at(...D_), h, [uv(A[0], A[1]), uv(B[0], B[1]), uv(C[0], C[1]), uv(D_[0], D_[1])], [], s), k = row ? 0.95 : 0.7, a2 = a + l, b2 = b_ - r, deep = GROOVE.deep;
      q([a2, y0(a) + f, 0], [b2, y0(b) + f, 0], [b2, y1 - g, 0], [a2, y1 - g, 0], [k, k, 1, 1]);
      if (l) q([a, y0(a), deep], [a2, y0(a) + f, 0], [a2, y1 - g, 0], [a, y1, deep], [0.5, 0.9, 0.9, 0.5]); if (r) q([b2, y0(b) + f, 0], [b, y0(b), deep], [b, y1, deep], [b2, y1 - g, 0], [0.9, 0.5, 0.5, 0.9]);
      if (f) q([a, y0(a), deep], [b_, y0(b), deep], [b2, y0(b) + f, 0], [a2, y0(a) + f, 0], [0.5, 0.5, 0.9, 0.9]); if (g) q([a2, y1 - g, 0], [b2, y1 - g, 0], [b_, y1, deep], [a, y1, deep], [0.9, 0.9, 0.5, 0.5]);
    }
  }
}
// Side walls of the stair openings, the boxes and the gate passages.
function uprights(m, S) {
  const n = S.length, plain = (t) => !t.skip && ![PART.boxN, PART.boxS, PART.passage].includes(t.part);
  for (let i = 0; i < n; i++) {
    const A = S[i], B = S[(i + 1) % n], turn = i + 1 === n ? TAU : 0, P = A.drawn, Q = B.drawn, door = A.door ?? B.door, cuts = [...new Set([...[...P, ...Q].flatMap((t) => [t.s0, t.s1]), ...(door ? [door.s0, door.s1] : [])].map((v) => +v.toFixed(5)))].sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const s0 = cuts[c], s1 = cuts[c + 1], mid = (s0 + s1) / 2, f = (t) => mid > t.s0 && mid < t.s1, p = P.find(f), q = Q.find(f); if (!p || !q || Math.abs(p.y - q.y) < 1e-4 || (plain(p) && plain(q))) continue;
      const hi = p.y > q.y ? p : q; let lo = Math.min(p.y, q.y); const step = (p.y > q.y ? q : p).under, low = (s) => (step ? Math.max(lo, step(s) - 0.1) : lo); if (door && mid > door.s0 && mid < door.s1 && lo === ARENA_Y) lo = door.y;
      const gate = !!door;
      const seat = [PART.primum, PART.imum, PART.summum].includes(hi.part), front = seat && hi.s1 - hi.s0 > 0.35 ? 0.055 : 0, over = door && s1 <= door.s0 + 1e-4 ? Math.min(0.055, Math.max(0, door.s0 - s1)) : s1 === door?.s1 ? 0 : 0.055, E = (s, y) => point((B.phi(D(s)) + turn), D(s), y), h = mul(along(B.phi(D(mid)) + turn), p.y > q.y ? 1 : -1), top = hi.y - 0.003;
      if (gate) { cheek(m, hi.part, E, low, s0, s1, over, top, h, i * 5 + c); continue; }
      m.quad(hi.part === PART.boxN || hi.part === PART.boxS ? 'marbleColour' : hi.mat === 'timber' ? 'timber' : 'marbleBlock', hi.part, E(s0 + front, low(s0 + front)), E(s1 + over, low(s1 + over)), E(s1 + over, top), E(s0 + front, top), h, [[s0, low(s0)], [s1, low(s1)], [s1, hi.y], [s0, hi.y]], [], [0.6, 0.6, 1, 1]);
    }
  }
}

// Marble parapets on both sides of an opening, and one across the top of it.
function parapets(m, k, q, H, spots) {
  const c = CENTRE[k], T = CUT.parapetThick, top = seatLine(q), t = along(c), P = (x, s, y) => point(c + x / radius(c, Math.min(D(s), D(6.6))), D(s), y), end = q.cover + 0.22;
  for (const s of [-1, 1]) {
    const x = s * 1.02, a = q.sTop + 0.02, pts = [[a, top(a) - 0.5], [end, top(end) - 0.5], [end, top(end) + H], [a, top(a) + H]].map(([d, y]) => P(x, d, y)), back = mul(t, s * T), out = mul(t, -s);
    m.slab('marbleBlock', PART.parapet, pts, back, 0.014, { u: k, v: s });
    // sloping rail
    const w = T / 2 + 0.03, mid = (d, y) => add(P(x, d, y), mul(back, 0.5)); m.beam('marbleBlock', PART.parapet, mid(a - 0.03, top(a - 0.03) + H + 0.03), mid(end + 0.02, top(end + 0.02) + H + 0.03), w * 2, 0.075, 0.02);
    for (const [face, nn] of [[0, out], [1, mul(out, -1)]]) { const f = pts.map((p, i) => (i < 2 ? add(p, [0, 0.55, 0]) : p)).map((p) => (face ? add(p, back) : p)); m.panelFrame('marbleBlock', PART.parapet, f, nn, 0.07); }
    // end post with a rounded head
    const e = point(c + (x + (s * T) / 2) / radius(c, Math.min(D(a), D(6.6))), D(a - 0.02), 0), y0 = top(a) - 0.45, y1 = top(a) + H + 0.1, o = outward(c), h = 0.15; m.bevelBox('marbleBlock', PART.parapet, [e[0], (y0 + y1) / 2, e[2]], mul(t, h), [0, (y1 - y0) / 2, 0], mul(o, h), 0.014);
    m.bevelBox('marbleBlock', PART.parapet, [e[0], y1 + 0.025, e[2]], mul(t, h + 0.025), [0, 0.03, 0], mul(o, h + 0.025), 0.012);
m.bevelBox('marbleBlock', PART.parapet, [e[0], y1 + 0.07, e[2]], mul(t, h - 0.02), [0, 0.04, 0], mul(o, h - 0.02), 0.035);
  }
  lintelGuard(m, k, q, spots);
}
let plainSeats; const seatLine = (q) => { // the slope of the seats beside an opening
  const z = [Z.primum, Z.imum2].find((z) => q.cover > z.s && q.cover < z.s + z.rows * C.row), e = z ? z.y + ((q.cover - z.s) / C.row) * C.rise : heightAt((plainSeats ??= lowerProfile()), q.cover - 0.02);
  return (s) => q.yTop + ((e - q.yTop) * (s - q.sTop)) / (q.cover - q.sTop) + (z ? 0.02 : 0); };
function lintelGuard(m, k, q, spots) {
  const c = CENTRE[k], y = seatLine(q)(q.cover), H = CUT.parapet, t = along(c), o = outward(c), s = q.cover - 0.004, r = radius(c, D(s)), P = (x, h) => point(c + x / r, D(s), h), w = 1.0, base = q.cut + q.clear - 0.004;
  const pts = [P(-w, base), P(w, base), P(w, y + H), P(-w, y + H)], n = mul(o, -1); m.slab('marbleBlock', PART.parapet, pts, mul(o, 0.19), 0.012, { u: k });
  m.beam('marbleBlock', PART.parapet, add(P(-w - 0.02, y + H + 0.03), mul(o, 0.085)), add(P(w + 0.02, y + H + 0.03), mul(o, 0.085)), 0.24, 0.075, 0.02);
  const f = [P(-w, y + 0.02), P(w, y + 0.02), P(w, y + H), P(-w, y + H)]; m.panelFrame('marbleBlock', PART.parapet, f, n, 0.06); if (spots) spots.scroll.push({ p: P(0, y + H / 2 + 0.01), u: t, n });
}

// Timber guard round an opening in the wooden seats.
function woodRail(m, k, q) {
  const c = CENTRE[k], slope = C.rise / C.row, y = (s) => Z.wood.y + (s - Z.wood.s) * slope, P = (x, s, h) => point(c + x / radius(c, D(s)), D(s), h), W = PART.wood, x = 1.1, a = q.sTop + 0.1, b = q.cover + 0.12;
  for (const s of [-1, 1]) { for (const v of [a, (a + b) / 2, b]) m.beam('timber', W, P(s * x, v, y(v) - 0.4), P(s * x, v, y(v) + 0.8), 0.08, 0.08, 0.01); for (const h of [0.42, 0.8]) m.beam('timber', W, P(s * x, a - 0.06, y(a) + h), P(s * x, b + 0.06, y(b) + h), 0.06, 0.07, 0.01); }
  for (const h of [0.42, 0.8]) m.beam('timber', W, P(-x, b, y(b) + h), P(x, b, y(b) + h), 0.06, 0.07, 0.01);
}

// Rounded front edge on every step of the straight flights inside.
function noses(m) { for (const f of FLIGHTS) flightNose(m, f); }
export function flightNose(m, { k, d0, d1, y0, y1, hw, x = 0, steps, mat, part }) {
  const c = CENTRE[k], up = y1 > y0, dir = Math.sign(d1 - d0) * (up ? 1 : -1), t = along(c);
  for (let i = 0; i < steps; i++) {
    const d = d0 + ((d1 - d0) * (up ? i : i + 1)) / steps, y = y0 + ((y1 - y0) * (up ? i + 1 : i)) / steps, r = radius(c, d), F = (q) => ({ p: point(c + (x + q * hw) / r, d, y), u: mul(outward(c), dir), v: [0, 1, 0] });
    m.straight(mat, part, [[0, -0.05], [0.018, -0.042], [0.024, -0.03], [0.024, -0.016], [0.016, -0.003], [0, 0.003], [-0.03, 0.0015]], F(-1), F(1), mul(outward(c), dir), [0, 1, 0]);
  }
}
// Timber frame that carries the top rows, seen at the ends beside the stairs and from the walkway below.
function underWood(m) {
  const z = Z.wood; for (let k = 0; k < 80; k++) for (const s of [-1, 1]) {
    const f = (S) => CENTRE[k] + (s * (C.woodAisle / 2 + 0.06)) / radius(CENTRE[k], D(S)), a = WOOD_EXITS.includes(k) ? MOUTH.wood.cover + 0.1 : z.s + 0.05, b = z.s + z.rows * C.row - 0.1; m.beam('timber', PART.wood, point(f(a), D(a), z.y - 0.33 + ((a - z.s - 0.05) / C.row) * C.rise), point(f(b), D(b), z.y - 0.33 + ((b - z.s - 0.05) / C.row) * C.rise), 0.08, 0.2);
  }
}
