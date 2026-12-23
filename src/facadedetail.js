// Repeated carved pieces of the outside wall, drawn as instances: columns with bases and capitals, pilaster
// capitals, arch rings of wedge blocks, brackets and shields. Shapes stand at the origin: x along the wall,
// y up, z outwards. Every piece takes its stone from one painted block, so no painted joint crosses it.
import { Builder } from './geom.js';
import { geometry } from './mesh.js';
import { PART, FACADE as F, L1, L2, L4 } from './spec.js';
import { point, radius, EDGE, CENTRE, isAxis } from './plan.js';
import { bays } from './common.js';
import { LOCAL as Z, FACING, block, profile, run, turn, patch, lid, ovolo, cavetto, cyma, reversa, torus, coarse, isCoarse } from './moulding.js';
import { ORDER, COLUMN, PILASTER, MODILLION, FRIEZE_BRACKET, PORCH, archOf } from './facade.js';

const T = 'travertine', TAU = Math.PI * 2, SHIELD_Y = L4 + 6.6;

// ---- the leaf of an unfinished Corinthian capital: a smooth tongue that bends over at the tip
// at(s, out, y): s metres sideways, out from the ground of the capital.
function leaf(b, mat, part, sp, at, y0, h, w, { out = 0.02, curl = 0.075, win, base = 0, nv = 7, nu = 4 } = {}) {
  const f = (u, v) => {
    const a = u * 2 - 1, k = 0.74; let y, o; if (v < k) { const t = v / k; y = h * 0.86 * t; o = out + 0.035 * t * t + base * t; } else { const p = ((v - k) / (1 - k)) * 2.5; y = h * 0.86 + h * 0.14 * Math.sin(p) - (p > 1.57 ? (p - 1.57) * 0.02 : 0); o = out + 0.035 + base + curl * (1 - Math.cos(p)) * 0.62; }
    const wide = w * (0.8 + 0.2 * Math.sin(Math.min(1, v / 0.6) * Math.PI * 0.5)) * (v < 0.6 ? 1 : Math.sqrt(Math.max(0.03, 1 - ((v - 0.6) / 0.42) ** 2)));
    return at(a * wide * 0.5, o + 0.022 * (1 - a * a) - 0.012, y0 + y);
  };
  patch(b, mat, part, sp, f, nu, nv, { win, shade: (u, v) => (0.42 + 0.58 * Math.min(1, v * 1.25)) * (1 - 0.25 * (u * 2 - 1) ** 2) });
}
// Plain Corinthian capital, height h, on a round shaft of radius r (or flat, when width is given).
function corinthian(b, mat, part, sp, d, r, y, h, { half = true, width = 0, seed = 0 } = {}) {
  const bell = (t) => 0.02 + 0.1 * t ** 3, reach = r * 1.62, ab = 0.15 * h, H = h - ab, W = (i) => block(seed + i);
  const round = (th) => (s, o, yy) => { const R = r + o + bell((yy - y) / H) * 0.75, a = th + s / R; return [R * Math.sin(a), d - R * Math.cos(a), yy]; }, flat = (x0) => (s, o, yy) => [x0 + s, d - o - bell((yy - y) / H) * 0.75, yy];
  const from = half ? -1.75 : -Math.PI, to = -from;
  // ring under the leaves, and the bell
  const ring = profile([[-0.03, -0.075], [0.0, -0.075], ...torus(0.004, -0.07, -0.015, 4), [0.004, 0]]), body = profile(Array.from({ length: 7 }, (_, i) => [bell(i / 6), (H * i) / 6]).concat([[0.135, H], [0.135, H + 0.03], [-0.05, H + 0.03]]), { floor: 0.4 });
  if (width) { const p = [[-width / 2, d + ORDER.pilaster], [-width / 2, d], [width / 2, d], [width / 2, d + ORDER.pilaster]]; run(b, mat, part, sp, p, ring, { y, win: W(1), ease: 0.008 }); run(b, mat, part, sp, p, body, { y, win: W(2), ease: 0.008 }); } else {
    const add = (pr) => { const q = pr.map((f) => ({ ...f, a: [f.a[0] + r, f.a[1]], b: [f.b[0] + r, f.b[1]] })); q.total = pr.total; return q; };
    turn(b, mat, part, sp, [0, d], add(ring), { y, from, to, seg: half ? 16 : 24, win: W(1) }); turn(b, mat, part, sp, [0, d], add(body), { y, from, to, seg: half ? 12 : 20, win: W(2) });
  }
  // two rows of leaves, then the tall ones that carry the corners and the middle of the top slab
  const L1h = 0.36 * h, L2h = 0.62 * h;
  if (width) {
    const n = width / 3; for (let i = 0; i < 4; i++) leaf(b, mat, part, sp, flat((i - 1.5) * n * 0.98), y, L2h, n * 0.88, { out: 0.018, curl: 0.09, win: W(i + 3), nu: 3 }); for (let i = 0; i < 3; i++) leaf(b, mat, part, sp, flat((i - 1) * n), y, L1h, n * 0.98, { out: 0.048, curl: 0.085, win: W(i + 8) });
    for (const s of [-1, 1]) { corner(b, mat, part, sp, [s * (width / 2 + 0.17), d - 0.13], [s * 0.22, d - 0.03], y + 0.42 * h, y + H, W(12 + s)); leaf(b, mat, part, sp, flat(s * 0.12), y + 0.42 * h, 0.4 * h, 0.12, { out: 0.02, curl: 0.1, win: W(15 + s), nu: 2, nv: 6 }); }
  } else {
    const k = half ? [-2, -1, 0, 1, 2] : [0, 1, 2, 3, 4, 5, 6, 7], st = Math.PI / 4, w = ((r + 0.03) * TAU) / 8;
    for (const i of half ? [-2, -1, 0, 1] : k) leaf(b, mat, part, sp, round((i + 0.5) * st), y, L2h, w * 0.94, { out: 0.02, curl: 0.1, win: W(i + 6) }); for (const i of k) leaf(b, mat, part, sp, round(i * st), y, L1h, w * 0.98, { out: 0.052, curl: 0.095, win: W(i + 14) });
    const cs = half ? [-1, 1] : [-3, -1, 1, 3]; for (const s of cs) { const a = (s * Math.PI) / 4, q = reach * 1.32; for (const e of [-1, 1]) { if (half && s * e > 0 && Math.abs(s) === 1) continue; const f = a + e * 0.5; corner(b, mat, part, sp, [q * Math.sin(a), d - q * Math.cos(a)], [(r + 0.06) * Math.sin(f), d - (r + 0.06) * Math.cos(f)], y + 0.42 * h, y + H, W(s + 20 + e)); } }
    for (const i of half ? [0] : [0, 2, 4, 6]) for (const e of [-1, 1]) leaf(b, mat, part, sp, round(i * st + e * 0.24), y + 0.42 * h, 0.4 * h, 0.12, { out: 0.02, curl: 0.1, win: W(i + 25 + e), nu: 2, nv: 6 });
  }
  // top slab with hollow sides and cut corners
  const q = width ? width / 2 + 0.17 : reach, dip = 0.13 * q, dd = width ? d - 0.13 + q : d, side = (n) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 - 1; return [t * (q - 0.055), -q + dip * (1 - t * t)]; }), rot = (p, m) => { for (let i = 0; i < m; i++) p = p.map(([x, z]) => [-z, x]); return p; };
  let path = half ? [[-q, dd + (width ? -q + 0.36 : 0.02)], [-q, dd - q + 0.055], ...side(8).map(([x, z]) => [x, dd + z]), [q, dd - q + 0.055], [q, dd + (width ? -q + 0.36 : 0.02)]] : [0, 1, 2, 3].flatMap((m) => rot(side(8), m)).map(([x, z]) => [x, dd + z]); if (!half) path.push(path[0]);
  run(b, mat, part, sp, path, profile([[-0.03, 0], ...cavetto(-0.028, 0.004, 0, ab * 0.52, 3), [0.008, ab * 0.56], ...ovolo(0.012, ab * 0.6, 0.03, ab * 0.85, 2), [0.03, ab]]), { y: y + H, win: W(27), ease: 0.006 }); lid(b, mat, part, sp, half ? path : path.slice(0, -1), y + h - 0.001, 1, W(3)); lid(b, mat, part, sp, half ? path : path.slice(0, -1), y + H + 0.001, -1, W(3));
  // plain boss in the middle of each side
  for (const m of half ? [0] : [0, 1, 2, 3]) { const [[x, z]] = rot([[0, -q + dip]], m), a = m * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); patch(b, mat, part, sp, (u, v) => { const e = u * Math.PI, g = v * Math.PI, rr = Math.sin(g) * 0.075, sx = -Math.cos(e) * rr, sz = -Math.sin(e) * rr * 0.45; return [x + sx * c - sz * s, dd + z + sx * s + sz * c, y + H + ab * 0.5 - Math.cos(g) * ab * 0.5]; }, 6, 6, { win: W(28), flip: -1 }); }
}
// The plain stem that rises to a corner of the top slab and curls under it.
function corner(b, mat, part, sp, [x1, d1], [x0, d0], y0, y1, win) {
  const l = Math.hypot(x1 - x0, d1 - d0), t = [(x1 - x0) / l, (d1 - d0) / l], n = [-t[1], t[0]], C = 0.055, w = 0.085, pts = [];
  for (let i = 0; i <= 5; i++) { const q = i / 5; pts.push([l * (q ** 1.7) * 0.97, y0 + (y1 - 0.012 - y0) * (1 - (1 - q) ** 1.5)]); } // rises, then leans out
  const e = pts.at(-1); for (let i = 1; i <= 6; i++) { const a = (i / 6) * 4.4; pts.push([e[0] + C * Math.sin(a) * (1 - i * 0.06), e[1] - C + C * Math.cos(a) * (1 - i * 0.06)]); }
  const at = (v) => { const f = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; };
  const V = (u, v) => { const [a, y] = at(v), s = (u - 0.5) * w * (0.75 + 0.5 * v), h = 0.012 * (1 - (2 * u - 1) ** 2); return [x0 + t[0] * (a + h) + n[0] * s, d0 + t[1] * (a + h) + n[1] * s, y - h * 0.5]; };
  patch(b, mat, part, sp, V, 2, 11, { win, shade: (u, v) => 0.5 + 0.45 * Math.min(1, v * 1.3) });
  // flat sides of the curl
  for (const s of [-1, 1]) { const m = [e[0], e[1] - C], o = s * w * 0.6, P = (a, r) => [x0 + t[0] * (m[0] + r * Math.sin(a)) + n[0] * o, d0 + t[1] * (m[0] + r * Math.sin(a)) + n[1] * o, m[1] + r * Math.cos(a)], nn = sp.n(n[0] * s, n[1] * s, 0, 0); for (let i = 0; i < 8; i++) b.tri(mat, part, sp.p(...P(0, 0)), sp.p(...P((i / 8) * TAU, C)), sp.p(...P(((i + 1) / 8) * TAU, C)), nn, [win[0] + 0.1, win[1] + 0.1], [win[0] + 0.15, win[1] + 0.1], [win[0] + 0.15, win[1] + 0.15], nn, nn, nn, [0.9, 0.8, 0.8]); }
}

// ---- half-columns: base, shaft of separate drums, capital
function shaft(b, r, d, y0, y1, seed, a, seg) {
  const h = y1 - y0, n = Math.round(h / 0.92), cut = Array.from({ length: n + 1 }, (_, i) => i / n + (i && i < n ? 0.025 * Math.sin(i * 7.3 + seed) : 0)), rad = (t) => r * (1 - (1 - ORDER.taper) * Math.max(0, (t - 0.12) / 0.88) ** 1.7), g = 0.0045;
  if (isCoarse()) { turn(b, T, PART.column, Z, [0, d], profile([0, 0.12, 0.6, 1].map((t) => [rad(t), t * h])), { y: y0, from: -a, to: a, seg, win: block(seed * 5), shade: (w) => 1 - 0.45 * Math.max(0, Math.abs(w) / a - 0.55) / 0.45 }); return; }
  for (let i = 0; i < n; i++) { const t0 = cut[i], t1 = cut[i + 1], e = 0.006 / h, p = [[rad(t0) - (i ? g : 0), t0 * h], [rad(t0), (t0 + e) * h], [rad((t0 + t1) / 2), ((t0 + t1) / 2) * h], [rad(t1), (t1 - e) * h], [rad(t1) - (i < n - 1 ? g : 0), t1 * h]]; const q = profile(p, { ease: 0, floor: 0.5 }); turn(b, T, PART.column, Z, [0, d], q, { y: y0, from: -a, to: a, seg, win: block(seed * 5 + i * 7), shade: (w) => 1 - 0.45 * Math.max(0, Math.abs(w) / a - 0.55) / 0.45 }); }
}
function plinth(b, w, d, h, y, seed) { run(b, T, PART.column, Z, [[-w, 0], [-w, d - w], [w, d - w], [w, 0]], profile([[0, 0], [0, h], [-0.2, h]]), { y, win: block(seed) }); }
export function column(s) {
  const b = new Builder(), { h, d, r } = COLUMN[s], a = [1.92, 1.92, 1.6][s], rt = r * ORDER.taper, seg = 20;
  const base = [
    [[1.36, 0.16], [1.3, 0.165], ...torus(1.27, 0.165, 0.33, 6, 0.9 / r), [1.24, 0.34], [1.24, 0.385], ...cavetto(1.23, 0.385, 1.0, 0.5, 4).map((p) => p)],                             // ground: plinth, one round, fillet
    [[1.36, 0.15], [1.27, 0.155], ...torus(1.26, 0.155, 0.27, 6, 1 / r), [1.24, 0.275], [1.24, 0.295], [1.17, 0.315], [1.145, 0.34], [1.15, 0.365], [1.19, 0.385], [1.19, 0.4], ...torus(1.16, 0.4, 0.475, 5, 1 / r), [1.09, 0.48], [1.09, 0.505], [1.03, 0.52], [1.0, 0.56]], // Attic: two rounds and a hollow
    [[1.36, 0.16], [1.3, 0.165], ...torus(1.26, 0.165, 0.34, 6, 0.95 / r), [1.2, 0.35], [1.2, 0.39], [1.08, 0.41], [1.02, 0.45], [1.0, 0.5]],                                              // Tuscan
  ][s].map(([o, y]) => [o * r, y]);
  plinth(b, r * 1.36, d, [0.16, 0.15, 0.16][s], 0, s); turn(b, T, PART.column, Z, [0, d], profile(base, { ease: 0.006 }), { from: -a, to: a, seg, win: block(s + 9) });
  const foot = base.at(-1)[1], P = PART.capital;
  if (s === 0) { // Doric: ring, neck, a cyma where the three small rings would be, round cushion, square slab
    const c = 0.56, y = h - c, w = r * 1.27; shaft(b, r, d, foot, y, 1, a, seg);
    turn(b, T, P, Z, [0, d], profile([[rt, 0], [rt + 0.03, 0.005], ...torus(rt + 0.022, 0.005, 0.055, 4), [rt + 0.012, 0.06], [rt + 0.012, 0.075], [rt, 0.095], [rt, 0.215], ...reversa(rt + 0.004, 0.215, rt + 0.055, 0.275), [rt + 0.06, 0.275], ...ovolo(rt + 0.062, 0.28, w - 0.02, 0.4, 5), [w - 0.03, 0.41]], { ease: 0.005 }), { y, from: -a, to: a, seg, win: block(17) });
    run(b, T, P, Z, [[-w, 0], [-w, d - w], [w, d - w], [w, 0]], profile([[-0.15, 0.4], [0, 0.4], [0, 0.5], ...reversa(0.004, 0.5, 0.035, 0.535, 2), [0.04, 0.535], [0.04, c]]), { y, win: block(4) }); lid(b, T, P, Z, [[-w - 0.04, 0], [-w - 0.04, d - w - 0.04], [w + 0.04, d - w - 0.04], [w + 0.04, 0]], y + c);
  }
  if (s === 1) { // Ionic, left in the rough: smooth discs without a spiral, plain rolls between them
    const c = 0.4, y = h - c, w = r * 1.16, R = 0.235, xe = rt * 1.12, ye = y + c - 0.12 - R + 0.02, zf = d - rt - 0.115; shaft(b, r, d, foot, y - 0.02, 2, a, seg);
    turn(b, T, P, Z, [0, d], profile([[rt, -0.03], [rt + 0.03, -0.025], ...torus(rt + 0.022, -0.025, 0.03, 4), [rt + 0.01, 0.04], ...ovolo(rt + 0.012, 0.05, rt + 0.12, 0.19, 5), [rt + 0.12, 0.24]], { ease: 0.004 }), { y, from: -a, to: a, seg, win: block(11) });
    run(b, T, P, Z, [[-xe, zf + 0.012], [xe, zf + 0.012]], profile([[-0.12, 0.165], [0, 0.165], [0, 0.265], [0.014, 0.275], [0.014, 0.3], [-0.1, 0.3]], { ease: 0.005 }), { y, win: block(6) }); // band joining the scrolls
    for (const q of [-1, 1]) {
      const disc = profile([[R, -0.05], [R, -0.008], [R - 0.01, 0], [R - 0.045, 0.0], [R - 0.055, -0.01], [0.085, -0.006], [0.075, 0.004], [0.05, 0.012], [0, 0.015]].reverse().map(([o, h]) => [o, h]), { ease: 0, floor: 0.6 }), sp = { p: (x, z, h) => [q * xe + x, ye + z, -zf + h], n: FACING.n };
      const flipN = disc.map((f) => ({ ...f, na: f.na.map((v) => -v), nb: f.nb.map((v) => -v) })); flipN.total = disc.total; turn(b, T, P, sp, [0, 0], flipN, { seg: 24, win: block(21 + q) });
      const roll = profile([[R, 0], [R - 0.004, -0.04], [R - 0.03, -0.09], [R * 0.72, -0.2], [R * 0.66, -0.27], [R * 0.7, -0.275], [R * 0.7, -0.33], [R * 0.66, -0.335], [R * 0.72, -0.4], [R - 0.03, -0.5], [R, -0.55], [R, -0.66]].reverse(), { ease: 0 }), rs = { p: (x, z, h) => [q * xe + x, ye + z, -zf - 0.05 + h], n: FACING.n };
      turn(b, T, P, rs, [0, 0], roll, { seg: 16, win: block(25 + q) });
    }
    run(b, T, P, Z, [[-w, 0], [-w, d - w], [w, d - w], [w, 0]], profile([[-0.15, 0.29], [0, 0.29], ...reversa(0.002, 0.295, 0.05, 0.355), [0.055, 0.355], [0.055, c]]), { y, win: block(2) }); lid(b, T, P, Z, [[-w - 0.055, 0], [-w - 0.055, d - w - 0.055], [w + 0.055, d - w - 0.055], [w + 0.055, 0]], y + c);
  }
  if (s === 2) { const c = 0.98; shaft(b, r, d, foot, h - c - 0.075, 3, a, seg); corinthian(b, T, P, Z, d, rt, h - c, c, { seed: 3 }); }
  return b;
}
export function pilasterCapital() { const b = new Builder(); corinthian(b, T, PART.capital, Z, -ORDER.pilaster, 0, 0, 1.0, { width: PILASTER.w, seed: 11 }); return b; }

// ---- arch ring: wedge blocks with open joints that point at the centre, moulded on the face
export function archRing(w, seed) {
  const b = new Builder(), n = ORDER.voussoirs, W = ORDER.ring, r = w / 2 - 0.022, g = 0.003;
  const pts = [[0, -0.05], [0, 0.06], [0.2, 0.06], [0.2, 0.085], [0.38, 0.085], ...cavetto(0.385, 0.088, 0.43, 0.125, 2), [0.45, 0.13], [0.5, 0.13], [0.5, -0.02]]; // [across the ring, out]
  const pr = profile(pts.map(([a, o]) => [o, a]).reverse().map(([o, a]) => [o, W - a]), { ease: 0.01, floor: 0.5 }), grp = b.group(T); void grp;
  for (let i = 0; i < n; i++) {
    const a0 = (Math.PI * i) / n + g / 2 / r, a1 = (Math.PI * (i + 1)) / n - g / 2 / r, win = block(seed * 3 + i * 5), e = 0.007 / r;
    const sp = { p: (x, d, y) => { const rr = r + W - y; return [rr * Math.cos(x), rr * Math.sin(x), -d]; }, n: (nx, nd, ny, x) => { const c = Math.cos(x), s = Math.sin(x); return [-ny * c - nx * s, -ny * s + nx * c, -nd]; } };
    // three strips: a small slope at each joint, and the block between
    const st = [[a0, 0.007, -0.7], [a0 + e, 0, 0], [(a0 + a1) / 2, 0, 0], [a1 - e, 0, 0], [a1, 0.007, 0.7]], U = (x, l) => [win[0] + (l / pr.total) * Math.min(0.75, win[2]), win[1] + ((x - a0) / (a1 - a0)) * win[3]];
    if (isCoarse()) { st.splice(0, 5, [a0, 0, 0], [a1, 0, 0]); }
    for (let j = 0; j + 1 < st.length; j++) for (const f of pr) {
      const [x0, s0, t0] = st[j], [x1, s1, t1] = st[j + 1], P = (x, s, q, m) => sp.p(x, -(q[0] - s * m[0]), q[1] - s * m[1]), N = (x, t, m) => { const c = Math.sqrt(1 - t * t); return sp.n(t, -m[0] * c, m[1] * c, x); };
      const A = st.length < 3 ? 0 : j === 0 ? -0.5 : j === 3 ? 0.5 : 0;
      b.quad(T, PART.archRing, P(x0, s0, f.a, f.na), P(x1, s1, f.a, f.na), P(x1, s1, f.b, f.nb), P(x0, s0, f.b, f.nb), N((x0 + x1) / 2, 0, f.na), [U(x0, f.la), U(x1, f.la), U(x1, f.lb), U(x0, f.lb)], [N(x0, A || t0, f.na), N(x1, A || t1, f.na), N(x1, A || t1, f.nb), N(x0, A || t0, f.nb)], [f.sa * (s0 ? 0.35 : 1), f.sa * (s1 ? 0.35 : 1), f.sb * (s1 ? 0.35 : 1), f.sb * (s0 ? 0.35 : 1)]);
    }
  }
  return b;
}
// ---- blocks under the cornices, with a plain S-shaped underside
export function bracket(o, seed) {
  const b = new Builder(), L = o.d0 - o.d1, w = o.w / 2, h = o.h, under = [[0, 0.02], ...cyma(0.01, 0.02, L * 0.92, h * 0.62, 3), [L, h * 0.64], [L, h]], pr = profile(under), win = block(seed);
  run(b, T, PART.cornice, Z, [[-w, o.d0], [w, o.d0]], pr, { win, shade: 0.8 });
  for (const s of [-1, 1]) for (let i = 0; i + 1 < pr.pts.length; i++) { const [p, q] = [pr.pts[i], pr.pts[i + 1]], P = ([a, y]) => [s * w, y, -o.d0 + a], U = ([a, y]) => [win[0] + 0.1 + a, win[1] + Math.min(0.5, y)]; b.quad(T, PART.cornice, P([p[0], h]), P(p), P(q), P([q[0], h]), [s, 0, 0], [U([p[0], h]), U(p), U(q), U([q[0], h])], [], [0.45, 0.7, 0.7, 0.45]); }
  return b;
}
// ---- bronze shield: raised rim with a bead, a laurel wreath in low relief, ribs round a central boss. All assumed.
export function shield() {
  const b = new Builder(), R = F.shieldDiameter / 2, M = 'shield', P = PART.shield;
  const line = [[0, 0.3], [0.06, 0.296], [0.13, 0.27], [0.18, 0.225], [0.2, 0.205], [0.225, 0.2], [0.235, 0.212], [0.26, 0.216], [0.28, 0.206], [0.29, 0.192], [0.45, 0.182], [0.6, 0.163], [0.615, 0.172], [0.635, 0.175], [0.655, 0.168], [0.665, 0.152], [0.78, 0.128], [0.89, 0.096], [0.9, 0.108], [0.92, 0.112], [0.94, 0.104], [0.95, 0.088], [0.975, 0.082], [0.985, 0.1], [1.01, 0.122], [1.045, 0.126], [1.075, 0.112], [1.095, 0.085], [1.1, 0.05], [1.09, 0]].map(([r, h]) => [(r / 1.1) * R, h]);
  const pr = profile(line, { ease: 0, floor: 0.75 }), up = pr.map((f) => ({ ...f, na: [-f.na[0], -f.na[1]], nb: [-f.nb[0], -f.nb[1]] })); up.total = pr.total; turn(b, M, P, FACING, [0, 0], up, { seg: 56, us: 1, v0: 0, v1: 1 });
  const put = (r, h, a, u, v, lift) => { const c = Math.cos(a), s = Math.sin(a), x = r + v, y = u; return [x * c - y * s, x * s + y * c, h + lift]; };
  const h = (r) => { for (let i = 0; i + 1 < line.length; i++) if (r >= line[i][0] && r <= line[i + 1][0]) return line[i][1] + ((line[i + 1][1] - line[i][1]) * (r - line[i][0])) / (line[i + 1][0] - line[i][0] || 1); return 0; };
  const r0 = (0.78 / 1.1) * R, n = 26; // pairs of leaves that run up both sides and meet at the top
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU, dir = a > -Math.PI / 2 && a < Math.PI / 2 ? 1 : -1, tilt = side * 0.5;
    patch(b, M, P, FACING, (u, v) => { const l = (v - 0.1) * 0.15, w = (u - 0.5) * 0.058 * Math.sin(Math.PI * Math.min(0.98, v * 0.9 + 0.06)), along = dir * (l * Math.cos(tilt)), off = side * l * Math.sin(Math.abs(tilt)) + w, z = 0.017 * (1 - (2 * u - 1) ** 2) * Math.sin(Math.PI * Math.min(1, v + 0.12)); return put(r0, h(Math.min(R * 0.86, r0 + off)), a, along, off, z + 0.001); }, 2, 4, { flip: dir }); }
  return b;
}
// free-standing column parts of the porch
function porchCapital() { const b = new Builder(), r = PORCH.r * 0.86; corinthian(b, 'marble', PART.porch, Z, 0, r, 0, 0.96, { half: false, seed: 5 }); return b; }
function porchBase() { const b = new Builder(), r = PORCH.r, w = r * 1.36; const k = (l) => l.map(([o, y]) => [o * r, y]); run(b, 'marble', PART.porch, Z, [[0, w], [-w, w], [-w, -w], [w, -w], [w, w], [0, w]], profile([[0, 0], [0, 0.12], [-0.2, 0.12]]), {}); turn(b, 'marble', PART.porch, Z, [0, 0], profile(k([[1.3, 0.12], ...torus(1.24, 0.125, 0.225, 6, 1 / r), [1.22, 0.23], [1.15, 0.25], [1.13, 0.275], [1.17, 0.3], ...torus(1.13, 0.3, 0.36, 5, 1 / r), [1.06, 0.365], [1.06, 0.385], [1.0, 0.41]]), { ease: 0.004 }), { seg: 28 }); return b; }

// ---- places
const NEAR = 45; // metres from the edge of a sector at which the fine shapes take over
export function addFacadeDetail({ THREE, scene, mats, camera, updates }) {
  const o = new THREE.Object3D(), SECTORS = 16, groups = Array.from({ length: SECTORS }, () => ({ fine: [], far: [], ball: new THREE.Sphere(), near: null }));
  // spots: [phi, depth, height]. Split into parts of the ring so that what is behind the viewer is skipped,
  // and so that far parts can use shapes with fewer faces.
  const place = (make, spots, name) => {
    const fine = make(); coarse(true); const far = make(); coarse(false);
    for (const [kind, builder] of [['fine', fine], ['far', far]]) for (const [mat, g] of Object.entries(builder.groups)) {
      const geo = geometry(g); for (let q = 0; q < SECTORS; q++) {
        const mine = spots.filter(([phi]) => Math.floor(((phi / TAU) * SECTORS + SECTORS * 4 + 1e-6) % SECTORS) === q); if (!mine.length) continue;
        const m = new THREE.InstancedMesh(geo, mats[mat], mine.length); m.name = name;
        mine.forEach(([phi, d, y], i) => { o.position.set(...point(phi, d, y)); o.rotation.y = Math.PI / 2 - phi; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
        m.computeBoundingSphere(); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = kind === 'far'; scene.add(m); groups[q][kind].push(m);
        const s = groups[q].ball; if (s.isEmpty() || s.radius <= 0) s.copy(m.boundingSphere); else s.union(m.boundingSphere);
      }
    }
  };
  for (let s = 0; s < 3; s++) place(() => column(s), EDGE.slice(0, 80).map((p) => [p, 0, COLUMN[s].y]), `column ${s + 1}`);
  place(() => pilasterCapital(), EDGE.slice(0, 80).map((p) => [p, 0, PILASTER.y + PILASTER.h - 1.0]), 'pilaster capital');
  const ring = (axis) => bays.filter((k) => isAxis(k) === axis), at = (k, s) => { const a = archOf(k, s); return [CENTRE[k], 0, a.y + a.h - a.w / 2]; };
  place(() => archRing(F.arch[0][0], 2), [...ring(false).map((k) => at(k, 0)), ...bays.flatMap((k) => [at(k, 1), at(k, 2)])], 'arch ring'); place(() => archRing(F.axialArch, 7), ring(true).map((k) => at(k, 0)), 'arch ring, axis');
  const row = (n) => bays.flatMap((k) => Array.from({ length: n }, (_, i) => EDGE[k] + ((EDGE[k + 1] - EDGE[k]) * (i + 0.5)) / n));
  place(() => bracket(MODILLION, 9), row(MODILLION.perBay).map((p) => [p, 0, MODILLION.y]), 'cornice bracket'); place(() => bracket(FRIEZE_BRACKET, 14), row(FRIEZE_BRACKET.perBay).map((p) => [p, 0, FRIEZE_BRACKET.y]), 'frieze bracket');
  place(() => shield(), bays.filter((k) => k % 2 === 0).map((k) => [CENTRE[k], -0.03, SHIELD_Y]), 'shield');
  const c = CENTRE[PORCH.k], spots = [-1, 1].flatMap((s) => PORCH.x.map((x) => [c + (s * x) / radius(c, PORCH.d), PORCH.d]));
  place(() => porchBase(), spots.map(([p, d]) => [p, d, L1 + PORCH.ped]), 'porch base'); place(() => porchCapital(), spots.map(([p, d]) => [p, d, L2 - ORDER.entablature[0] - 0.96]), 'porch capital');
  updates.push(() => { for (const g of groups) { const near = g.ball.distanceToPoint(camera.position) < NEAR; if (near === g.near) continue; g.near = near; for (const m of g.fine) m.visible = near; for (const m of g.far) m.visible = !near; } });
}
