// Stone mouldings: a profile (a line of [out, up] points) carried along a path or turned round an axis.
// Outer corners are slightly rounded so that they catch the light, and hollows get darker (corner shading).
// A path is a list of [x, d] points in metres: x along the wall, d inwards. Walk it so that the outside is on
// the left hand of someone looking down with x to the right and d downwards, that is, +x along a wall.
import { point, radius } from './plan.js';
import { outward, along } from './geom.js';
import { ShapeUtils, Vector2 } from 'three';

// Joint-free part of each painted block of the travertine texture: [u, v, width, height] in metres.
// Printed by tools/blocks.py; run that again if the texture changes. Carved pieces take their stone from here.
export const BLOCKS = [[0.59,0.03,1.17,0.54],[1.82,0.03,1.14,0.54],[3.02,0.03,1.33,0.54],[4.4,0.03,0.92,0.54],[1.15,0.63,1.25,0.54],[2.46,0.63,1.18,0.54],[3.7,0.63,0.97,0.54],[4.73,0.63,1.16,0.54],[0.74,1.23,0.96,0.54],[1.76,1.23,1.2,0.54],[3.02,1.23,1.17,0.54],[4.25,1.23,1.23,0.54],[1.03,1.83,1.15,0.54],[2.24,1.83,1.51,0.54],[3.82,1.83,0.91,0.54],[4.78,1.83,0.99,0.54],[0.77,2.43,1.02,0.54],[1.85,2.43,1.02,0.54],[2.93,2.43,1.34,0.54],[4.33,2.43,1.18,0.54],[1.23,3.03,1.05,0.54],[2.34,3.03,1.34,0.54],[3.74,3.03,0.92,0.54],[4.72,3.03,1.25,0.54],[0.62,3.63,1.01,0.54],[1.68,3.63,1.4,0.54],[3.15,3.63,1.15,0.54],[4.36,3.63,1.0,0.54],[0.05,4.23,1.3,0.54],[1.41,4.23,0.84,0.54],[2.31,4.23,1.21,0.54],[3.57,4.23,1.21,0.54]];
export const block = (i) => BLOCKS[((i % BLOCKS.length) + BLOCKS.length) % BLOCKS.length];

// ---- where a piece stands. p gives a place, n turns a direction (nx along, nd inwards, ny up).
export const onWall = (phi) => ({
  p: (x, d, y) => point(phi + x / radius(phi, d), d, y),
  n: (nx, nd, ny, x) => { const a = phi + x / radius(phi, 0), t = along(a), o = outward(a); return [t[0] * nx - o[0] * nd, ny, t[2] * nx - o[2] * nd]; },
});
// The same, but x is an angle: for mouldings that pass from bay to bay and must meet whatever they project.
export const onArc = (phi) => { const w = onWall(phi), r = radius(phi, 0); return { p: (x, d, y) => point(phi + x / r, d, y), n: w.n }; };
export const LOCAL = { p: (x, d, y) => [x, y, -d], n: (nx, nd, ny) => [nx, ny, -nd] };   // for instances: z is outwards
export const FACING = { p: (x, d, y) => [x, d, y], n: (nx, nd, ny) => [nx, nd, ny] };     // turned round the outward axis

// ---- profiles
// coarse(true) makes everything after it with few faces, for pieces seen from far away
let low = false; export const coarse = (v) => { low = v; }; export const isCoarse = () => low;
const quarter = (o0, y0, o1, y1, convex, n) => ((n = low ? Math.min(n, 1 + (n > 3)) : n), 0) || Array.from({ length: n }, (_, i) => { const t = ((i + 1) / n) * Math.PI / 2, a = Math.sin(t), c = 1 - Math.cos(t); return [o0 + (o1 - o0) * (convex ? a : c), y0 + (y1 - y0) * (convex ? c : a)]; });
export const ovolo = (o0, y0, o1, y1, n = 4) => quarter(o0, y0, o1, y1, true, n);      // bulges down and out
export const cavetto = (o0, y0, o1, y1, n = 4) => quarter(o0, y0, o1, y1, false, n);   // hollow
export const cyma = (o0, y0, o1, y1, n = 3) => { const o = (o0 + o1) / 2, y = (y0 + y1) / 2; return [...ovolo(o0, y0, o, y, n), ...cavetto(o, y, o1, y1, n)]; };      // hollow above
export const reversa = (o0, y0, o1, y1, n = 3) => { const o = (o0 + o1) / 2, y = (y0 + y1) / 2; return [...cavetto(o0, y0, o, y, n), ...ovolo(o, y, o1, y1, n)]; };   // round above
export const torus = (o, y0, y1, n = 7, k = 1) => ((n = low ? Math.min(n, 3) : n), 0) || Array.from({ length: n }, (_, i) => { const a = ((i + 1) / n) * Math.PI, r = (y1 - y0) / 2; return [o + r * k * Math.sin(a), y0 + r * (1 - Math.cos(a))]; });

const SMOOTH = Math.cos((33 * Math.PI) / 180), norm2 = (a, b) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
// Turns points into short faces with normals, rounded outer corners, corner shading and distance along the line.
export function profile(pts, { ease = 0.012, occ = pts, reach = 0.9, floor = 0.3 } = {}) {
  if (low) ease = 0;
  pts = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-5);
  const n = pts.length - 1, dir = [], len = [], nor = [];
  for (let i = 0; i < n; i++) { const a = pts[i + 1][0] - pts[i][0], c = pts[i + 1][1] - pts[i][1]; len.push(Math.hypot(a, c)); dir.push(norm2(a, c)); nor.push([dir[i][1], -dir[i][0]]); }
  const out = [], end = pts.map((p) => [p, p]), nn = pts.map((_, i) => [nor[Math.max(0, i - 1)], nor[Math.min(n - 1, i)]]), cut = [];
  for (let i = 1; i < n; i++) {
    const [a, c] = [dir[i - 1], dir[i]], dt = a[0] * c[0] + a[1] * c[1], turn = a[0] * c[1] - a[1] * c[0];
    if (dt > SMOOTH) { const m = norm2(nor[i - 1][0] + nor[i][0], nor[i - 1][1] + nor[i][1]); nn[i] = [m, m]; } else if (turn > 0 && ease) { // outer corner
      const e = Math.min(ease, 0.35 * len[i - 1], 0.35 * len[i]); if (e > 0.0015) { end[i] = [[pts[i][0] - a[0] * e, pts[i][1] - a[1] * e], [pts[i][0] + c[0] * e, pts[i][1] + c[1] * e]]; cut[i] = true; }
    }
  }
  const open = (p, q) => { // share of the half circle over the face that is free, up to `reach` metres
    let got = 0, all = 0; const o = [p[0] + q[0] * 0.004, p[1] + q[1] * 0.004];
    for (let r = 0; r < 14; r++) {
      const w = ((r + 0.5) / 14 - 0.5) * Math.PI, c = Math.cos(w), s = Math.sin(w), v = [q[0] * c - q[1] * s, q[0] * s + q[1] * c]; all += c; let hit = reach;
      for (let i = 0; i + 1 < occ.length; i++) { const e = [occ[i + 1][0] - occ[i][0], occ[i + 1][1] - occ[i][1]], k = v[0] * e[1] - v[1] * e[0]; if (Math.abs(k) < 1e-9) continue; const b = [occ[i][0] - o[0], occ[i][1] - o[1]], t = (b[0] * e[1] - b[1] * e[0]) / k, u = (b[0] * v[1] - b[1] * v[0]) / k; if (t > 1e-4 && t < hit && u >= 0 && u <= 1) hit = t; }
      got += c * (hit / reach);
    }
    return floor + (1 - floor) * (got / all);
  };
  let run = 0; const add = (a, b, na, nb) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return; out.push({ a, b, na, nb, sa: open(a, na), sb: open(b, nb), la: run, lb: (run += l) }); };
  for (let i = 0; i < n; i++) {
    if (cut[i]) add(end[i][0], end[i][1], nor[i - 1], nor[i]);
    add(end[i][1], end[i + 1][0], cut[i] ? nor[i] : nn[i][1], cut[i + 1] ? nor[i] : nn[i + 1][0]);
  }
  out.total = run; out.pts = pts; return out;
}

// One four-cornered face with smooth normals; the winding follows the normals.
export function face4(g, part, P, N, U, S) {
  const [a, b, c] = P, x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = P[3][0] - a[0], y2 = P[3][1] - a[1], z2 = P[3][2] - a[2], x3 = c[0] - a[0], y3 = c[1] - a[1], z3 = c[2] - a[2];
  let nx = y1 * z3 - z1 * y3 + y3 * z2 - z3 * y2, ny = z1 * x3 - x1 * z3 + z3 * x2 - x3 * z2, nz = x1 * y3 - y1 * x3 + x3 * y2 - y3 * x2;
  const s = N[0], t = N[2], flip = nx * (s[0] + t[0]) + ny * (s[1] + t[1]) + nz * (s[2] + t[2]) < 0;
  const tri = (i, j, k) => {
    const p = P[i], q = P[j], r = P[k], ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2];
    if ((ay * bz - az * by) ** 2 + (az * bx - ax * bz) ** 2 + (ax * by - ay * bx) ** 2 < 1e-15) return;
    for (const m of flip ? [i, k, j] : [i, j, k]) { const v = P[m], w = N[m], u = U[m]; g.pos.push(v[0], v[1], v[2]); g.nor.push(w[0], w[1], w[2]); g.uv.push(u[0], u[1]); g.part.push(part); g.ao.push(S[m]); }
  };
  tri(0, 1, 2); tri(0, 2, 3);
}

// Texture place of a face: `win` squeezes the whole piece into one painted block, otherwise u runs in metres
// (times us) and the height of the profile fills v0..v1.
const uvOf = (o, L, total) => {
  if (o.win) { const [u, v, w, h] = o.win; return (l, r) => [u + (l / L) * Math.min(w, Math.max(L, w * 0.5)), v + (r / total) * Math.min(h, Math.max(total, h * 0.4))]; }
  const u0 = o.u0 ?? 0, us = o.us ?? 1, v0 = o.v0 ?? 0.04, vs = ((o.v1 ?? v0 + Math.min(0.52, total)) - v0) / total; return (l, r) => [u0 + l * us, v0 + r * vs];
};
// Carry a profile (from `profile`) along a path. o: y, seg (longest straight piece), ease, caps, shade, win or u0/us/v0/v1.
export function run(b, mat, part, sp, path, prof, o = {}) {
  const g = b.group(mat), y = o.y ?? 0, ease = low ? 0 : o.ease ?? 0.012, sh = o.shade ?? 1; let pts = path;
  if (o.seg) { pts = [path[0]]; for (let i = 1; i < path.length; i++) { const [p, q] = [path[i - 1], path[i]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / o.seg)); for (let j = 1; j <= n; j++) pts.push([p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]); } }
  const dirs = pts.slice(1).map((q, i) => norm2(q[0] - pts[i][0], q[1] - pts[i][1])), nr = dirs.map(([x, d]) => [d, -x]);
  // stations: place, how far a unit of projection moves it, and the normals before and after
  const st = [], mit = (a, c) => { const k = 1 + a[0] * c[0] + a[1] * c[1]; return [(a[0] + c[0]) / k, (a[1] + c[1]) / k]; }; let L = 0; const last = pts.length - 1;
  for (let i = 0; i <= last; i++) {
    if (i) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (!i || i === last) { const n = nr[i ? i - 1 : 0]; st.push({ p: pts[i], m: n, a: n, b: n, l: L }); continue; }
    const a = nr[i - 1], c = nr[i], dt = a[0] * c[0] + a[1] * c[1], turn = dirs[i - 1][0] * dirs[i][1] - dirs[i - 1][1] * dirs[i][0];
    if (dt > SMOOTH) { const n = norm2(a[0] + c[0], a[1] + c[1]); st.push({ p: pts[i], m: mit(a, c), a: n, b: n, l: L }); } else if (turn > 0 && ease) {
      const m = norm2(a[0] + c[0], a[1] + c[1]), p = pts[i]; st.push({ p: [p[0] - dirs[i - 1][0] * ease, p[1] - dirs[i - 1][1] * ease], m: mit(a, m), a, b: a, l: L - ease }, { p: [p[0] + dirs[i][0] * ease, p[1] + dirs[i][1] * ease], m: mit(m, c), a: c, b: c, l: L + ease });
    } else st.push({ p: pts[i], m: mit(a, c), a, b: c, l: L, inner: true });
  }
  const uv = uvOf(o, L, prof.total), at = (s, q) => sp.p(s.p[0] + s.m[0] * q[0], s.p[1] + s.m[1] * q[0], y + q[1]), nn = (n, q, s) => sp.n(n[0] * q[0], n[1] * q[0], q[1], s.p[0]);
  for (let i = 0; i + 1 < st.length; i++) {
    const s = st[i], t = st[i + 1], ka = sh * (s.inner ? 0.75 : 1), kb = sh * (t.inner ? 0.75 : 1);
    for (const f of prof) face4(g, part, [at(s, f.a), at(t, f.a), at(t, f.b), at(s, f.b)], [nn(s.b, f.na, s), nn(t.a, f.na, t), nn(t.a, f.nb, t), nn(s.b, f.nb, s)], [uv(s.l, f.la), uv(t.l, f.la), uv(t.l, f.lb), uv(s.l, f.lb)], [f.sa * ka, f.sa * kb, f.sb * kb, f.sb * ka]);
  }
  for (const [s, sign, want] of [[st[0], -1, o.caps?.[0]], [st.at(-1), 1, o.caps?.[1]]]) if (want) { // flat ends
    const p = prof.pts, ts = ShapeUtils.triangulateShape(p.map((q) => new Vector2(q[0], q[1])), []), n = [-s.a[1] * sign, s.a[0] * sign], N = sp.n(n[0], n[1], 0, s.p[0]), k = o.win ?? [0, o.v0 ?? 0.04, 1, 0.5];
    for (const t of ts) b.tri(mat, part, ...t.map((i) => at(s, p[i])), N, ...t.map((i) => [k[0] + 0.3 + Math.max(-0.28, Math.min(0.5, p[i][0])), k[1] + Math.min(0.5, Math.max(0, p[i][1] - p[0][1]) * 0.6)]), N, N, N, [sh, sh, sh]);
  }
  return L;
}
// Turn a profile of [radius, height] round an upright axis at (x, d). Angle 0 looks outwards.
export function turn(b, mat, part, sp, [x, d], prof, { y = 0, from = -Math.PI, to = Math.PI, seg = 20, shade = null, ...o } = {}) {
  if (low) seg = Math.max(6, Math.round(seg * 0.45));
  const g = b.group(mat), mean = Math.max(...prof.map((f) => f.a[0])), uv = uvOf(o, (to - from) * mean, prof.total);
  for (let i = 0; i < seg; i++) {
    const w = [from + ((to - from) * i) / seg, from + ((to - from) * (i + 1)) / seg], s = w.map(Math.sin), c = w.map(Math.cos), k = shade ? w.map(shade) : [1, 1], l = w.map((v) => (v - from) * mean);
    const P = (j, q) => sp.p(x + q[0] * s[j], d - q[0] * c[j], y + q[1]), N = (j, q) => sp.n(q[0] * s[j], -q[0] * c[j], q[1], x);
    for (const f of prof) face4(g, part, [P(0, f.a), P(1, f.a), P(1, f.b), P(0, f.b)], [N(0, f.na), N(1, f.na), N(1, f.nb), N(0, f.nb)], [uv(l[0], f.la), uv(l[1], f.la), uv(l[1], f.lb), uv(l[0], f.lb)], [f.sa * k[0], f.sa * k[1], f.sb * k[1], f.sb * k[0]]);
  }
}
// A curved patch given by a function of (i, j) in 0..1, for leaves and scrolls.
export function patch(b, mat, part, sp, fn, nu, nv, { win = block(0), shade = () => 1, flip = 1 } = {}) {
  if (low) { nu = Math.max(2, nu >> 1); nv = Math.max(3, nv >> 1); }
  const g = b.group(mat), e = 1e-3, nor = (u, v) => { const u0 = Math.min(u, 1 - e), v0 = Math.min(v, 1 - e), a = fn(u0, v0), p = fn(u0 + e, v0), q = fn(u0, v0 + e), r = p.map((t, i) => t - a[i]), s = q.map((t, i) => t - a[i]), n = [r[1] * s[2] - r[2] * s[1], r[2] * s[0] - r[0] * s[2], r[0] * s[1] - r[1] * s[0]], l = (Math.hypot(...n) || 1) * flip; return n.map((t) => t / l); };
  const V = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, q = fn(u, v), n = nor(u, v); V.push([sp.p(...q), sp.n(...n, q[0]), [win[0] + u * win[2] * 0.4, win[1] + v * win[3]], shade(u, v)]); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = [V[i * (nv + 1) + j], V[(i + 1) * (nv + 1) + j], V[(i + 1) * (nv + 1) + j + 1], V[i * (nv + 1) + j + 1]]; face4(g, part, c.map((q) => q[0]), c.map((q) => q[1]), c.map((q) => q[2]), c.map((q) => q[3])); }
}
// Flat top or bottom over a path of [x, d] points.
export function lid(b, mat, part, sp, path, y, up = 1, win = block(0)) {
  for (const t of ShapeUtils.triangulateShape(path.map((q) => new Vector2(q[0], q[1])), [])) { const q = t.map((i) => path[i]); b.tri(mat, part, ...q.map((v) => sp.p(v[0], v[1], y)), [0, up, 0], ...q.map((v) => [win[0] + 0.45 + Math.max(-0.42, Math.min(0.42, v[0] * 0.5)), win[1] + 0.27 + Math.max(-0.25, Math.min(0.25, v[1] * 0.3))])); }
}
