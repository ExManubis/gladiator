// Geometry kit for the city: indexed quads that carry a texture layer, a colour and an evidence grade on every corner,
// so that a whole house, or all monuments together, are one draw call.
import { BufferGeometry, BufferAttribute } from 'three';

export const LAYERS = ['plaster', 'brick', 'roof', 'timber', 'ashlar', 'marble', 'tuff', 'basalt', 'earth', 'grass', 'worn'];
export const TILE = [4, 2.4, 3.6, 2.4, 4.8, 4.8, 4.8, 4.8, 3, 3.4, 5];                    // metres for one repeat
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// A surface: texture layer, colour, whether the colour of the house multiplies it, gloss 0-1 (1 is wet)
export const mat = (layer, hex = '#ffffff', own = 0, gloss = 0) => { const v = parseInt(hex.slice(1), 16); return { l: LAYERS.indexOf(layer), c: [v >> 16, (v >> 8) & 255, v & 255, Math.round(own * 255)], gloss: Math.round(gloss * 255) }; };
export const M = {
  wall: mat('plaster', '#ffffff', 1), dado: mat('plaster', '#a4503c', 0), brick: mat('brick', '#eadccb'), brickArch: mat('brick', '#dcc4ae'), sill: mat('plaster', '#c9b998'), counter: mat('plaster', '#a4604a'), linen: mat('plaster', '#e2dac8', 0, 0.04), cloth2: mat('plaster', '#b58a4e', 0, 0.04), plant: mat('grass', '#8fa878'), basket: mat('timber', '#d8bc8c'), terrace: mat('plaster', '#b09478'), roof: mat('roof', '#ffffff'), wood: mat('timber', '#c4a688'), dark: mat('plaster', '#1c1612'), dim: mat('plaster', '#4a3d31'), shutter: mat('timber', '#a98a6b'), shutter2: mat('timber', '#7d5140'), shutter3: mat('timber', '#6d7a66'),
  painted: mat('plaster', '#ffffff', 0.96), paintedBrick: mat('brick', '#eadccb', 0.02), // own of 0.02 or 0.96: the shader paints windows
  stone: mat('ashlar', '#e8dabf'), trim: mat('plaster', '#d3c2a2'), marble: mat('marble', '#ebe1cf', 0, 0.3), tuff: mat('tuff', '#ffffff'), white: mat('plaster', '#e6d5b6'), court: mat('ashlar', '#c9b896'), bark: mat('earth', '#8f8272'), ochre: mat('plaster', '#d6a45e'), rose: mat('plaster', '#cf9478'), basalt: mat('basalt', '#ffffff'), earth: mat('earth', '#ffffff'), grass: mat('grass', '#ffffff'), bronze: mat('plaster', '#77593a', 0, 0.72), gold: mat('plaster', '#d8a850', 0, 0.79), green: mat('plaster', '#4c5a34'), giltroof: mat('roof', '#ffe2a0', 0, 0.55),
  cloth: mat('plaster', '#cbb48c', 0, 0.04), clothRed: mat('plaster', '#8f4a36', 0, 0.04), clothBlue: mat('plaster', '#66737a', 0, 0.04), fruit: mat('plaster', '#a5552e'), fig: mat('plaster', '#4b3540'), leaf: mat('plaster', '#66743e'), grain: mat('plaster', '#c2a468'), clay: mat('plaster', '#b9714c'), wet: mat('marble', '#cdc4b0', 0, 1), column: mat('plaster', '#eaddc4', 0, 0.12),
};

export class Kit {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.idx = []; this.n = 0; this.grade = 3; this.t = [1, 0, 0, 0, 0]; this.tris = 0; this.sag = null; }
  // Following parts are placed at x, y, z and turned: local x lies at the angle rot in the x,z plane.
  at(x, y, z, rot = 0) { this.t = [Math.cos(rot), Math.sin(rot), x, y, z]; return this; }
  quad(m, a, b, c, d, hint, uv, s = [1, 1, 1, 1], ns) { // hint: roughly the visible side
    let n = cross(sub(b, a), sub(d, a)); if (dot(n, n) < 1e-12) n = cross(sub(c, b), sub(d, b)); n = unit(n); const flip = dot(n, hint) < 0; if (flip) n = [-n[0], -n[1], -n[2]];
    const [co, si, X, Y, Z] = this.t, q = TILE[m.l], P = [a, b, c, d], i0 = this.n;
    for (let i = 0; i < 4; i++) {
      const p = P[i], k = ns ? ns[i] : n; this.pos.push(X + p[0] * co - p[2] * si, Y + p[1], Z + p[0] * si + p[2] * co); this.nor.push(k[0] * co - k[2] * si, k[1], k[0] * si + k[2] * co);
      const w = uv ? uv[i] : Math.abs(n[1]) > 0.8 ? [p[0], p[2]] : Math.abs(n[0]) > Math.abs(n[2]) ? [p[2], p[1]] : [p[0], p[1]]; this.uv.push(w[0] / q, w[1] / q);
      this.col.push(...m.c); this.mat.push(m.l, Math.round(Math.min(1, s[i]) * 255), this.grade, m.gloss);
    }
    if (flip) this.idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2); else this.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); this.n += 4; this.tris += 2;
  }
  box(m, x0, x1, y0, y1, z0, z1, skip = '', s = 1) { // skip: faces to leave out, of 'xXyYzZ' (small letter: the low side)
    const S = [s, s, s, s], long = m.l === 3 && x1 - x0 < Math.max(y1 - y0, z1 - z0) ? 1 : 0, U = (q) => (long ? q.map(([u, v]) => [v, u]) : q), r = (a, b, c, d) => U([[a, c], [b, c], [b, d], [a, d]]);
    if (!skip.includes('z')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], r(x0, x1, y0, y1), S);
    if (!skip.includes('Z')) this.quad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], r(x0, x1, y0, y1), S);
    if (!skip.includes('x')) this.quad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], r(z0, z1, y0, y1), S);
    if (!skip.includes('X')) this.quad(m, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], r(z0, z1, y0, y1), S);
    if (!skip.includes('y')) this.quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], r(x0, x1, z0, z1), S.map((v) => v * 0.5));
    if (!skip.includes('Y')) this.quad(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], r(x0, x1, z0, z1), S);
  }
  // Turned shape: profile of [radius, height]; round the point x, z.
  lathe(m, x, y, z, prof, seg = 10, s = 1) {
    for (let j = 0; j + 1 < prof.length; j++) { const p = prof[j], q = prof[j + 1], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
      for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, V = (w, [r, h]) => [x + r * Math.cos(w), y + h, z + r * Math.sin(w)], N = (w) => [(Math.cos(w) * dy) / l, -dr / l, (Math.sin(w) * dy) / l], na = N(a), nb = N(b), R = Math.max(p[0], q[0]); if (Math.max(p[0], q[0]) > 1e-4) this.quad(m, V(a, p), V(b, p), V(b, q), V(a, q), N((a + b) / 2), [[a * R, p[1]], [b * R, p[1]], [b * R, q[1]], [a * R, q[1]]], [s, s, s, s], [na, nb, nb, na]); } }
  }
  column(m, x, y, z, h, r, seg = 9, cap = 'c') { // cap: c Corinthian shape, t Tuscan
    const top = cap === 'c' ? r * 2.2 : r * 0.9, e = r * 0.86;
    if (seg < 7) { this.lathe(m, x, y, z, [[r * 1.2, 0], [r, r * 0.8], [e, h - top]], seg); this.box(m, x - e * 1.5, x + e * 1.5, y + h - top * 0.55, y + h, z - e * 1.5, z + e * 1.5, 'Y'); return; }
    this.box(m, x - r * 1.4, x + r * 1.4, y, y + r * 0.35, z - r * 1.4, z + r * 1.4, 'y');
    this.lathe(m, x, y, z, [[r * 1.25, r * 0.35], [r * 1.22, r * 0.6], [r, r * 0.8], [r * 0.98, h * 0.35], [e, h - top]], seg);
    this.lathe(m, x, y, z, cap === 'c' ? [[e, h - top], [e * 1.25, h - top * 0.62], [e * 1.12, h - top * 0.58], [e * 1.45, h - top * 0.2], [e * 1.7, h - top * 0.14]] : [[e, h - top], [e * 1.35, h - top * 0.4]], seg, 0.9);
    this.box(m, x - e * 1.55, x + e * 1.55, y + h - top * 0.14, y + h, z - e * 1.55, z + e * 1.55, 'Y');
  }
  // Wall face in the plane through o, along the unit vector u, seen from n. Holes are [x0, y0, x1, y1]. shade(y) darkens.
  wall(m, o, u, n, w, y0, y1, holes = [], shade = () => 1, cuts = []) {
    const ys = [...new Set([y0, y1, ...cuts.filter((v) => v > y0 && v < y1), ...holes.flatMap((h) => [h[1], h[3]])].map((v) => +v.toFixed(3)))].filter((v) => v >= y0 - 1e-3 && v <= y1 + 1e-3).sort((a, b) => a - b), P = (x, y) => [o[0] + u[0] * x, o[1] + y, o[2] + u[2] * x];
    for (let j = 0; j + 1 < ys.length; j++) { const a = ys[j], b = ys[j + 1], mid = (a + b) / 2, hs = holes.filter((h) => h[1] < mid && h[3] > mid).sort((p, q) => p[0] - q[0]); let x = 0; const sa = shade(a), sb = shade(b);
      for (const h of [...hs, [w, 0, w, 0]]) { if (h[0] > x + 1e-3) this.quad(m, P(x, a), P(h[0], a), P(h[0], b), P(x, b), n, [[x, a], [h[0], a], [h[0], b], [x, b]], [sa, sa, sb, sb]); x = Math.max(x, h[2]); } }
  }
  // Insides of a hole, depth t inwards, and what closes it.
  hole(m, o, u, n, [x0, y0, x1, y1], t, back, floor = true) {
    const P = (x, y, d) => [o[0] + u[0] * x - n[0] * d, o[1] + y, o[2] + u[2] * x - n[2] * d], neg = [-u[0], 0, -u[2]], S = [0.95, 0.5, 0.5, 0.95];
    this.quad(m, P(x0, y0, 0), P(x0, y0, t), P(x0, y1, t), P(x0, y1, 0), u, [[0, y0], [t, y0], [t, y1], [0, y1]], S); this.quad(m, P(x1, y0, 0), P(x1, y0, t), P(x1, y1, t), P(x1, y1, 0), neg, [[0, y0], [t, y0], [t, y1], [0, y1]], S);
    this.quad(m, P(x0, y1, 0), P(x0, y1, t), P(x1, y1, t), P(x1, y1, 0), [0, -1, 0], [[0, 0], [0, t], [x1 - x0, t], [x1 - x0, 0]], [0.6, 0.35, 0.35, 0.6]); if (floor) this.quad(m, P(x0, y0, 0), P(x0, y0, t), P(x1, y0, t), P(x1, y0, 0), [0, 1, 0], [[0, 0], [0, t], [x1 - x0, t], [x1 - x0, 0]], S);
    if (back) this.quad(back, P(x0, y0, t), P(x1, y0, t), P(x1, y1, t), P(x0, y1, t), n, undefined, [0.9, 0.9, 0.6, 0.6]);
  }
  // Round head for a hole that was cut as a rectangle: fills the corners above the springing and adds the curved inside.
  archHead(m, o, u, n, x0, x1, y1, t, seg = 8) {
    const r = (x1 - x0) / 2, c = x0 + r, s = y1 - r, P = (x, y, d) => [o[0] + u[0] * x - n[0] * d, o[1] + y, o[2] + u[2] * x - n[2] * d], A = (i) => { const a = Math.PI * (1 - i / seg); return [c + r * Math.cos(a), s + r * Math.sin(a), a]; };
    for (let i = 0; i < seg; i++) { const a = A(i), b = A(i + 1); this.quad(m, P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], y1, 0), P(a[0], y1, 0), n, [[a[0], a[1]], [b[0], b[1]], [b[0], y1], [a[0], y1]]); if (t) { const N = (q) => [-u[0] * Math.cos(q), -Math.sin(q), -u[2] * Math.cos(q)]; this.quad(m, P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], t), P(a[0], a[1], t), N((a[2] + b[2]) / 2), [[i * r * 0.4, 0], [(i + 1) * r * 0.4, 0], [(i + 1) * r * 0.4, t], [i * r * 0.4, t]], [0.8, 0.8, 0.45, 0.45]); } }
  }
  // One slope of a tiled roof. a, b: ends of the eave; up: unit vector up the slope; len: its length; i0, i1: how far the ridge
  // is shorter at each end (negative: longer, for the inside of a court). relief: real cover tiles.
  slope(m, a, b, up, len, i0 = 0, i1 = 0, relief = 0) {
    const e = sub(b, a), L = Math.hypot(...e), u = unit(e), n0 = cross(u, up), n = n0[1] < 0 ? n0.map((v) => -v) : n0, P = (t, s, h = 0) => { const p = [0, 1, 2].map((k) => a[k] + u[k] * t + up[k] * s + n[k] * h); if (this.sag) p[1] += this.sag(p); return p; };
    const C = this.sag ? Math.max(1, Math.ceil(L / 3.2)) : 1, D = this.sag ? 2 : 1, F = (i, j) => { const s = (len * j) / D, l = i0 * (j / D), r = L - i1 * (j / D), t = l + ((r - l) * i) / C; return [t, s]; };
    for (let i = 0; i < C; i++) for (let j = 0; j < D; j++) { const q = [F(i, j), F(i + 1, j), F(i + 1, j + 1), F(i, j + 1)]; this.quad(m, ...q.map((v) => P(...v)), n, q); }
    if (relief) { let c = 0; for (let t = Math.min(0, i0) + 0.225; t < L - Math.min(0, i1); t += 0.45) {
      const s0 = t < 0 ? (t / i0) * len : t > L ? ((t - L) / -i1) * len : 0, s1 = Math.min(len, i0 > 0 ? (t / i0) * len : len, i1 > 0 ? ((L - t) / i1) * len : len); if (s1 - s0 < 0.3) continue;
      const wob = (q) => 0.022 * Math.sin(q * 12.9 + t * 7.3) * Math.sin(q * 4.1 + t), nl = unit([0, 1, 2].map((k) => n[k] * 0.55 - u[k])), nr = unit([0, 1, 2].map((k) => n[k] * 0.55 + u[k])), K = this.sag ? 3 : 1, w = 0.1; c++;
      for (let i = 0; i < K; i++) { const p = s0 + ((s1 - s0) * i) / K - (i ? 0.05 : 0.03 + 0.03 * Math.sin(c * 5.1)), r = s0 + ((s1 - s0) * (i + 1)) / K, ta = t + wob(p), tb = t + wob(r + 9), lo = 0.075, hi = 0.092 + 0.008 * Math.sin(c * 3.7 + i), A = P(ta - w, p, 0.01), B = P(ta, p, hi), E = P(ta + w, p, 0.01), A2 = P(tb - w, r, 0.01), B2 = P(tb, r, lo), E2 = P(tb + w, r, 0.01);
        this.quad(m, A, B, B2, A2, nl, [[t - w, p], [t, p], [t, r], [t - w, r]], [0.8, 1, 1, 0.8], [nl, n, n, nl]); this.quad(m, B, E, E2, B2, nr, [[t, p], [t + w, p], [t + w, r], [t, r]], [1, 0.8, 0.8, 1], [n, nr, nr, n]); if (!i) this.quad(m, A, E, B, B, up.map((v) => -v), [[t, p], [t + 0.1, p], [t + 0.05, p + 0.05], [t, p]], [0.5, 0.5, 0.6, 0.6]); }
    } }
  }
  // Line of ridge tiles
  ridge(m, a, b, r = 0.13) { if (this.sag) { const N = Math.max(1, Math.ceil(Math.hypot(...sub(b, a)) / 3.2)), g = this.sag, Q = (t) => { const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t); p[1] += g(p); return p; }; this.sag = null; for (let i = 0; i < N; i++) this.ridge(m, Q(i / N), Q((i + 1) / N), r); this.sag = g; return; } const u = unit(sub(b, a)), s = unit(cross(u, [0, 1, 0])), L = Math.hypot(...sub(b, a)); const V = (p, q, h) => [p[0] + s[0] * q, p[1] + h, p[2] + s[2] * q]; for (const k of [-1, 1]) { const n = [s[0] * k * 0.7, 0.7, s[2] * k * 0.7]; this.quad(m, V(a, k * r, -0.05), V(b, k * r, -0.05), V(b, 0, r), V(a, 0, r), n, [[0.8, 0], [0.8, L], [0.95, L], [0.95, 0]]); } }
  // Roof over a rectangle with the eaves at y. long side along x (axis 0) or z (axis 1).
  roof(m, x0, x1, z0, z1, y, { pitch = 0.42, over = 0.5, hip = false, relief = 0, gable = M.wall, edge = true, rafters = 0, axis } = {}) {
    const ax = axis ?? (x1 - x0 >= z1 - z0 ? 0 : 1), W = ax ? x1 - x0 : z1 - z0, h = (W / 2 + over) * pitch, c = Math.cos(Math.atan(pitch)), s = Math.sin(Math.atan(pitch)), X0 = x0 - over, X1 = x1 + over, Z0 = z0 - over, Z1 = z1 + over, len = (W / 2 + over) / c, yb = y - over * pitch + 0.12, in0 = hip ? W / 2 + over : 0;
    if (!ax) { this.slope(m, [X0, yb, Z1], [X1, yb, Z1], [0, s, -c], len, in0, in0, relief); this.slope(m, [X1, yb, Z0], [X0, yb, Z0], [0, s, c], len, in0, in0, relief); }
    else { this.slope(m, [X1, yb, Z1], [X1, yb, Z0], [-c, s, 0], len, in0, in0, relief); this.slope(m, [X0, yb, Z0], [X0, yb, Z1], [c, s, 0], len, in0, in0, relief); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, T = yb + h, ra = ax ? [cx, T, Z0 + in0] : [X0 + in0, T, cz], rb = ax ? [cx, T, Z1 - in0] : [X1 - in0, T, cz];
    if (hip) { if (!ax) { this.slope(m, [X1, yb, Z1], [X1, yb, Z0], [-c, s, 0], len, in0, in0, relief); this.slope(m, [X0, yb, Z0], [X0, yb, Z1], [c, s, 0], len, in0, in0, relief); } else { this.slope(m, [X0, yb, Z1], [X1, yb, Z1], [0, s, -c], len, in0, in0, relief); this.slope(m, [X1, yb, Z0], [X0, yb, Z0], [0, s, c], len, in0, in0, relief); }
      if (relief || edge) for (const [p, q] of [[ra, [X0, yb, Z0]], [rb, [X1, yb, Z1]], ax ? [ra, [X1, yb, Z0]] : [ra, [X0, yb, Z1]], ax ? [rb, [X0, yb, Z1]] : [rb, [X1, yb, Z0]]]) this.ridge(m, p, q); }
    else for (const k of [0, 1]) { const e = ax ? [[x0, y, k ? z1 : z0], [x1, y, k ? z1 : z0], [cx, y + (W / 2) * pitch, k ? z1 : z0]] : [[k ? x1 : x0, y, z0], [k ? x1 : x0, y, z1], [k ? x1 : x0, y + (W / 2) * pitch, cz]]; this.quad(gable, e[0], e[1], e[2], e[2], ax ? [0, 0, k * 2 - 1] : [k * 2 - 1, 0, 0]); }
    this.ridge(m, ra, rb);
    if (edge) { // tile ends and the shaded underside of the eaves
      const f = 0.13, D = M.wood, z = [[X0, X1, Z1, 1], [X0, X1, Z0, -1]], q = [[Z0, Z1, X1, 1], [Z0, Z1, X0, -1]];
      if (!ax || hip) for (const [a, b, v, k] of z) { this.quad(m, [a, yb - f, v], [b, yb - f, v], [b, yb, v], [a, yb, v], [0, 0, k], undefined, [0.6, 0.6, 0.85, 0.85]); this.quad(D, [a, yb - f, v], [b, yb - f, v], [b, y, k > 0 ? z1 : z0], [a, y, k > 0 ? z1 : z0], [0, -1, 0], undefined, [0.6, 0.6, 0.28, 0.28]); if (rafters) for (let x = x0 + 0.3; x < x1; x += 0.95) this.box(D, x - 0.05, x + 0.05, yb - f - 0.09, yb - f + 0.06, Math.min(v - k * 0.06, k > 0 ? z1 : z0), Math.max(v - k * 0.06, k > 0 ? z1 : z0), 'Y' + (k > 0 ? 'z' : 'Z'), 0.7); }
      if (ax || hip) for (const [a, b, v, k] of q) { this.quad(m, [v, yb - f, a], [v, yb - f, b], [v, yb, b], [v, yb, a], [k, 0, 0], undefined, [0.6, 0.6, 0.85, 0.85]); this.quad(D, [v, yb - f, a], [v, yb - f, b], [k > 0 ? x1 : x0, y, b], [k > 0 ? x1 : x0, y, a], [0, -1, 0], undefined, [0.6, 0.6, 0.28, 0.28]); if (rafters) for (let x = z0 + 0.3; x < z1; x += 0.95) this.box(D, Math.min(v - k * 0.06, k > 0 ? x1 : x0), Math.max(v - k * 0.06, k > 0 ? x1 : x0), yb - f - 0.09, yb - f + 0.06, x - 0.05, x + 0.05, 'Y' + (k > 0 ? 'x' : 'X'), 0.7); }
    }
    return T;
  }
  geometry() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('ccol', new BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('cmat', new BufferAttribute(new Uint8Array(this.mat), 4, true)); g.setIndex(new BufferAttribute(new Uint32Array(this.idx), 1)); return g;
  }
}
