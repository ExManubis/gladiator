// Collects triangles per material, and draws walls, tunnels and mouldings along the oval.
import { ShapeUtils, Vector2 } from 'three';
import { PARTS } from './spec.js';
import { point, radius, arc, EDGE, CENTRE } from './plan.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const outward = (phi) => [Math.cos(phi), 0, Math.sin(phi)];
export const along = (phi) => [-Math.sin(phi), 0, Math.cos(phi)];
const neg = (a) => [-a[0], -a[1], -a[2]];

export class Builder {
  constructor() { this.groups = {}; }
  group(mat) { return (this.groups[mat] ??= { pos: [], nor: [], uv: [], part: [], ao: [] }); }

  // One triangle. hint is roughly the visible side; it fixes the winding. ns are optional smooth normals.
  tri(mat, part, a, b, c, hint, ua, ub, uc, na, nb, nc, s = [1, 1, 1]) {
    let n = cross(sub(b, a), sub(c, a));
    if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-14) return;
    n = unit(n);
    if (dot(n, hint) < 0) { n = neg(n); [b, c] = [c, b]; [ub, uc] = [uc, ub]; [nb, nc] = [nc, nb]; s = [s[0], s[2], s[1]]; }
    const g = this.group(mat);
    g.pos.push(...a, ...b, ...c);
    g.nor.push(...(na ?? n), ...(nb ?? n), ...(nc ?? n));
    g.uv.push(...ua, ...ub, ...uc);
    g.part.push(part, part, part);
    g.ao.push(...s);
  }
  quad(mat, part, a, b, c, d, hint, uv, ns = [], s = [1, 1, 1, 1]) { // s: hand-set corner shading, 1 is open
    this.tri(mat, part, a, b, c, hint, uv[0], uv[1], uv[2], ns[0], ns[1], ns[2], [s[0], s[1], s[2]]);
    this.tri(mat, part, a, c, d, hint, uv[0], uv[2], uv[3], ns[0], ns[2], ns[3], [s[0], s[2], s[3]]);
  }
  // Flat quad with texture coordinates in metres.
  flat(mat, part, a, b, c, d, hint) {
    const w = Math.hypot(...sub(b, a)), h = Math.hypot(...sub(d, a));
    const uv = [[0, 0], [w, 0], [w, h], [0, h]];
    this.quad(mat, part, a, b, c, d, hint, mat === 'timber' && h > w ? uv.map(([u, v]) => [v, u]) : uv); // the grain follows the long side
  }
  // Box given by a centre, half sizes along three axes.
  box(mat, part, o, ax, ay, az) {
    const p = (i, j, k) => [0, 1, 2].map((t) => o[t] + i * ax[t] + j * ay[t] + k * az[t]);
    for (const s of [-1, 1]) {
      this.flat(mat, part, p(s, -1, -1), p(s, -1, 1), p(s, 1, 1), p(s, 1, -1), ax.map((v) => v * s));
      this.flat(mat, part, p(-1, s, -1), p(1, s, -1), p(1, s, 1), p(-1, s, 1), ay.map((v) => v * s));
      this.flat(mat, part, p(-1, -1, s), p(1, -1, s), p(1, 1, s), p(-1, 1, s), az.map((v) => v * s));
    }
  }
  // Box standing on the oval: x metres along, d inwards, y up.
  ringBox(mat, part, phi, d0, d1, y0, y1, halfW) {
    const c = point(phi, (d0 + d1) / 2, (y0 + y1) / 2), t = along(phi), o = outward(phi);
    this.box(mat, part, c, t.map((v) => v * halfW), [0, (y1 - y0) / 2, 0], o.map((v) => (v * (d1 - d0)) / 2));
  }
  // Moulding or vault: a line of [d, y] points swept from phi0 to phi1. side(+1/-1) picks the visible face.
  sweep(mat, part, prof, phi0, phi1, seg, side = 1, smooth = false) {
    const lens = [0]; for (let i = 1; i < prof.length; i++) lens.push(lens[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const segN = prof.slice(1).map((p, i) => { const dd = p[0] - prof[i][0], dy = p[1] - prof[i][1], l = Math.hypot(dd, dy) || 1; return [(-dy / l) * side, (dd / l) * side]; });
    const vn = (i) => { const a = segN[Math.max(0, i - 1)], b = segN[Math.min(segN.length - 1, i)]; const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    const world = (nd, phi) => { const o = outward(phi); return [-o[0] * nd[0], nd[1], -o[2] * nd[0]]; };
    for (let s = 0; s < seg; s++) {
      const p0 = phi0 + ((phi1 - phi0) * s) / seg, p1 = phi0 + ((phi1 - phi0) * (s + 1)) / seg;
      for (let i = 0; i + 1 < prof.length; i++) {
        const [d0, y0] = prof[i], [d1, y1] = prof[i + 1];
        const u = (p, d) => arc(p, d);
        const n0 = smooth ? vn(i) : segN[i], n1 = smooth ? vn(i + 1) : segN[i];
        this.quad(mat, part, point(p0, d0, y0), point(p1, d0, y0), point(p1, d1, y1), point(p0, d1, y1), world(segN[i], (p0 + p1) / 2),
          [[u(p0, d0), lens[i]], [u(p1, d0), lens[i]], [u(p1, d1), lens[i + 1]], [u(p0, d1), lens[i + 1]]],
          [world(n0, p0), world(n0, p1), world(n1, p1), world(n1, p0)]);
      }
    }
  }

  // Wall face of one bay at depth d, with holes. dir +1 faces outwards, -1 inwards.
  face(mat, part, k, d, y0, y1, holes, dir, range, uvOf) { // uvOf(u, y): optional own texture place
    const c = CENTRE[k], e0 = range?.[0] ?? EDGE[k], e1 = range?.[1] ?? EDGE[k + 1], r = radius(c, d);
    const x0 = (e0 - c) * r, x1 = (e1 - c) * r;
    const low = holes.filter((o) => o.y <= y0 + 1e-6).sort((a, b) => a.x - b.x), inner = holes.filter((o) => o.y > y0 + 1e-6);
    const pts = [[x0, y0]];
    for (const o of low) { const l = outline(o); l[0][1] = y0; l[l.length - 1][1] = y0; pts.push(...l); }
    pts.push([x1, y0]);
    const rows = 3; for (let i = 1; i < rows; i++) pts.push([x1, y0 + ((y1 - y0) * i) / rows]);
    for (let i = 0; i <= 6; i++) pts.push([x1 + ((x0 - x1) * i) / 6, y1]);
    for (let i = rows - 1; i > 0; i--) pts.push([x0, y0 + ((y1 - y0) * i) / rows]);
    const V = (l) => l.map((p) => new Vector2(p[0], p[1]));
    const ho = inner.map((o) => outline(o));
    const tris = ShapeUtils.triangulateShape(V(pts), ho.map(V));
    const all = pts.concat(...ho), hint = outward(c).map((v) => v * dir);
    const P = (p) => point(c + p[0] / r, d, p[1]), base = arc(c, d);
    const N = (p) => outward(c + p[0] / r).map((v) => v * dir), U = (p) => (uvOf ? uvOf(base + p[0], p[1]) : [base + p[0], p[1]]);
    for (const [i, j, l] of tris) { const a = all[i], b = all[j], q = all[l]; this.tri(mat, part, P(a), P(b), P(q), hint, U(a), U(b), U(q), N(a), N(b), N(q)); }
  }
  // Inside surface of an opening that runs from d0 to d1.
  reveal(mat, part, k, o, d0, d1, floor = false, vs = 1) { // vs: scale of the courses
    const c = CENTRE[k], l = outline(o); if (o.sill || floor) l.push(l[0]);
    const mid = [o.x ?? 0, o.y + (o.spring ?? o.h) * 0.6]; let run = 0;
    for (let i = 0; i + 1 < l.length; i++) {
      const a = l[i], b = l[i + 1], P = (p, d) => point(c + p[0] / radius(c, d), d, p[1]);
      const A = P(a, d0), B = P(b, d0), C = P(b, d1), D = P(a, d1), M = P(mid, (d0 + d1) / 2), len = Math.hypot(b[0] - a[0], b[1] - a[1]) * vs;
      this.quad(mat, part, A, B, C, D, sub(M, A.map((v, t) => (v + C[t]) / 2)), [[d0, run], [d0, run + len], [d1, run + len], [d1, run]], bendOf(o, a, b, (n) => along(c).map((v, t) => v * n[0] + (t === 1 ? n[1] : 0))));
      run += len;
    }
  }
  // A full wall bay: both faces and the insides of the openings.
  wallBay(mat, part, k, d0, d1, y0, y1, holes, inside = mat, range) {
    this.face(mat, part, k, d0, y0, y1, holes, 1, range);
    this.face(inside, part, k, d1, y0, y1, holes, -1, range);
    for (const o of holes) this.reveal(o.mat ?? mat, part, k, o, d0, d1);
  }

  // Radial passage or stair, seen from inside. Runs from depth d0 (floor y0) to d1 (floor y1).
  tunnel(o) {
    const { k, d0, d1, y0, y1 = y0, hw, x = 0, spring = 2.6, rise = hw, steps = 0, wall = 'plaster', floor = 'paving', vault = 'plaster', part, noVault = false, noFloor = false } = o;
    const c = CENTRE[k], P = (px, d, y) => point(c + px / radius(c, d), d, y), n = Math.max(1, Math.round(Math.abs(d1 - d0) / 3));
    const t = along(c), up = [0, 1, 0], y = (d) => y0 + ((y1 - y0) * (d - d0)) / (d1 - d0);
    for (let i = 0; i < n; i++) {
      const a = d0 + ((d1 - d0) * i) / n, b = d0 + ((d1 - d0) * (i + 1)) / n, drop = steps || noFloor ? 0.35 : 0;
      for (const s of [-1, 1]) {
        const q = [[a, y(a) - drop], [b, y(b) - drop], [b, y(b) + spring], [a, y(a) + spring]];
        this.quad(wall, part, ...q.map(([d, h]) => P(x + s * hw, d, h)), t.map((v) => -s * v), q);
      }
      if (!steps && !noFloor) this.quad(floor, part, P(x - hw, a, y(a)), P(x + hw, a, y(a)), P(x + hw, b, y(b)), P(x - hw, b, y(b)), up, [[-hw, a], [hw, a], [hw, b], [-hw, b]]);
      if (!noVault) {
        const m = rise > 0.01 ? 14 : 1; // 14, like outline(), so that the edges meet
        for (let j = 0; j < m; j++) {
          const w0 = Math.PI * (1 - j / m), w1 = Math.PI * (1 - (j + 1) / m), v = (w, d) => P(x + hw * Math.cos(w), d, y(d) + spring + rise * Math.sin(w));
          const nn = (w) => { const cx = -Math.cos(w), cy = -Math.sin(w) - (m === 1 ? 1 : 0); return unit([t[0] * cx, cy, t[2] * cx]); };
          this.quad(vault, part, v(w0, a), v(w1, a), v(w1, b), v(w0, b), nn((w0 + w1) / 2), [[a, j * 0.3], [a, j * 0.3 + 0.3], [b, j * 0.3 + 0.3], [b, j * 0.3]], m === 1 ? [] : [nn(w0), nn(w1), nn(w1), nn(w0)]);
        }
      }
    }
    if (steps) this.flight(o);
  }
  // Steps between d0 and d1. The floor starts at y0 and ends at y1.
  flight({ k, d0, d1, y0, y1, hw, x = 0, steps, part, floor = 'paving' }) {
    const c = CENTRE[k], P = (px, d, y) => point(c + px / radius(c, d), d, y), dir = Math.sign(d1 - d0), lowFirst = y1 > y0;
    for (let i = 0; i < steps; i++) {
      const a = d0 + ((d1 - d0) * i) / steps, b = d0 + ((d1 - d0) * (i + 1)) / steps;
      const h = y0 + ((y1 - y0) * (lowFirst ? i + 1 : i)) / steps, h2 = h - Math.abs(y1 - y0) / steps, f = lowFirst ? a : b;
      this.quad(floor, part, P(x - hw, a, h), P(x + hw, a, h), P(x + hw, b, h), P(x - hw, b, h), [0, 1, 0], [[-hw, a], [hw, a], [hw, b], [-hw, b]]);
      this.quad(floor, part, P(x - hw, f, h2), P(x + hw, f, h2), P(x + hw, f, h), P(x - hw, f, h), outward(c).map((v) => v * dir * (lowFirst ? 1 : -1)), [[-hw, h2], [hw, h2], [hw, h], [-hw, h]]);
    }
  }
  // A stair that runs along the curve, solid below, between depths d0 and d1.
  ringFlight({ phi0, phi1, d0, d1, y0, y1, steps, part, base = y0, floor = 'paving', side = 'plaster' }) {
    for (let i = 0; i < steps; i++) {
      const a = phi0 + ((phi1 - phi0) * i) / steps, b = phi0 + ((phi1 - phi0) * (i + 1)) / steps, h = y0 + ((y1 - y0) * (i + 1)) / steps, h2 = h - (y1 - y0) / steps;
      const back = along((a + b) / 2).map((v) => -v * Math.sign(phi1 - phi0));
      this.quad(floor, part, point(a, d0, h), point(a, d1, h), point(b, d1, h), point(b, d0, h), [0, 1, 0], [[0, 0], [d1 - d0, 0], [d1 - d0, 0.3], [0, 0.3]]);
      this.quad(floor, part, point(a, d0, h2), point(a, d1, h2), point(a, d1, h), point(a, d0, h), back, [[0, 0], [d1 - d0, 0], [d1 - d0, 0.2], [0, 0.2]]);
      for (const [d, s] of [[d0, 1], [d1, -1]]) {
        const u = (p) => arc(p, d);
        this.quad(side, part, point(a, d, base), point(b, d, base), point(b, d, h), point(a, d, h), outward(a).map((v) => v * s), [[u(a), base], [u(b), base], [u(b), h], [u(a), h]]);
      }
    }
    this.flat(side, part, point(phi1, d0, base), point(phi1, d1, base), point(phi1, d1, y1), point(phi1, d0, y1), along(phi1).map((v) => v * Math.sign(phi1 - phi0)));
  }
  // Turned shape standing at a point: profile of [radius, height]. from/to limit the turn for half-columns.
  lathe(mat, part, at, prof, seg = 16, from = 0, to = Math.PI * 2) {
    for (let i = 0; i < seg; i++) {
      const a = from + ((to - from) * i) / seg, b = from + ((to - from) * (i + 1)) / seg;
      const v = (w, [r, y]) => [at[0] + r * Math.cos(w), at[1] + y, at[2] + r * Math.sin(w)];
      for (let j = 0; j + 1 < prof.length; j++) {
        const p = prof[j], q = prof[j + 1], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
        const nn = (w) => [(Math.cos(w) * dy) / l, -dr / l, (Math.sin(w) * dy) / l], m = (a + b) / 2;
        this.quad(mat, part, v(a, p), v(b, p), v(b, q), v(a, q), nn(m), [[a * p[0], p[1]], [b * p[0], p[1]], [b * q[0], q[1]], [a * q[0], q[1]]], [nn(a), nn(b), nn(b), nn(a)]);
      }
    }
  }
  count() { return Object.values(this.groups).reduce((s, g) => s + g.pos.length / 9, 0); }
}

// Outline of an opening, from its bottom left, over the top, to its bottom right.
// arch: h is the full height and the head is a half circle; spring and rise give a flatter head; rect has a flat head. n: pieces of the arch.
export function outline(o) {
  const x = o.x ?? 0, w = o.w / 2;
  if (o.rect) return [[x - w, o.y], [x - w, o.y + o.h], [x + w, o.y + o.h], [x + w, o.y]];
  const spring = o.spring ?? o.h - w, rise = o.rise ?? w, n = o.n ?? 14, l = [[x - w, o.y]];
  for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n); l.push([x + w * Math.cos(a), o.y + spring + rise * Math.sin(a)]); }
  l.push([x + w, o.y]);
  return l;
}
// Normals of the round part of an arch made of many pieces (n), so that it is shaded as one curve; the flat jambs keep theirs.
function bendOf(o, a, b, to) { if (!o.n || o.rect) return []; const x = o.x ?? 0, y = o.y + (o.spring ?? o.h - o.w / 2); if (Math.min(a[1], b[1]) < y - 1e-6) return []; const N = (p) => { const e = [x - p[0], y - p[1]], l = Math.hypot(...e) || 1; return to([e[0] / l, e[1] / l]); }; return [N(a), N(b), N(b), N(a)]; }
export { PARTS };

// Round bar along a line of points.
Builder.prototype.tube = function (mat, part, pts, r, sides = 6) {
  const frame = (i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = unit(sub(b, a));
    const u = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(t, u);
    return (w) => u.map((q, j) => q * Math.cos(w) + v[j] * Math.sin(w));
  };
  const rad = (i) => (Array.isArray(r) ? r[i] : r);
  let run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const f = frame(i), g = frame(i + 1), len = Math.hypot(...sub(pts[i + 1], pts[i]));
    for (let j = 0; j < sides; j++) {
      const w0 = (j / sides) * Math.PI * 2, w1 = ((j + 1) / sides) * Math.PI * 2;
      const at = (p, q, R) => p.map((c, t) => c + q[t] * R);
      this.quad(mat, part, at(pts[i], f(w0), rad(i)), at(pts[i], f(w1), rad(i)), at(pts[i + 1], g(w1), rad(i + 1)), at(pts[i + 1], g(w0), rad(i + 1)), f((w0 + w1) / 2),
        (mat === 'timber' ? (l) => l.map(([x, y]) => [y, x]) : (l) => l)([[w0 * 0.2, run], [w1 * 0.2, run], [w1 * 0.2, run + len], [w0 * 0.2, run + len]]), [f(w0), f(w1), g(w1), g(w0)]);
    }
    run += len;
  }
};
// Straight wall in the x direction with openings, for the underground.
Builder.prototype.straightWall = function (mat, part, x0, x1, z0, z1, y0, y1, holes) {
  const pts = [[x0, y0]];
  for (const o of holes) { const l = outline(o); l[0][1] = y0; l[l.length - 1][1] = y0; pts.push(...l); }
  pts.push([x1, y0], [x1, y1], [x0, y1]);
  const tris = ShapeUtils.triangulateShape(pts.map((p) => new Vector2(...p)), []);
  for (const [z, s] of [[z0, -1], [z1, 1]]) for (const t of tris) { const p = t.map((i) => pts[i]); this.tri(mat, part, ...p.map((q) => [q[0], q[1], z]), [0, 0, s], ...p); }
  for (const o of holes) {
    const l = outline(o), m = [o.x, y0 + 1.5]; let run = 0;
    for (let i = 0; i + 1 < l.length; i++) { const [a, b] = [l[i], l[i + 1]], from = run; run += Math.hypot(b[0] - a[0], b[1] - a[1]); this.quad(mat, part, [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [m[0] - a[0], m[1] - a[1], 0], [[z0, from], [z0, run], [z1, run], [z1, from]], bendOf(o, a, b, (n) => [n[0], n[1], 0])); }
  }
  for (const [x, s] of [[x0, -1], [x1, 1]]) this.flat(mat, part, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], [s, 0, 0]);
};

// Cross vault over one bay of a ring corridor, from depth d0 to d1: a barrel along the ring, cut by one across it that is
// 2 * hw wide. y: springing, rise: height of both crowns above it.
Builder.prototype.crossVault = function (mat, part, k, d0, d1, y, rise, hw, n = 12) {
  const c = CENTRE[k], m = (d0 + d1) / 2, w = (d1 - d0) / 2, D = [...Array(n + 1).keys()].map((i) => m - w * Math.cos((Math.PI * i) / n)), o = outward(c), t = along(c), r = radius(c, m);
  const X = [...Array(n + 1).keys()].map((i) => -hw * Math.cos((Math.PI * i) / n)), e0 = EDGE[k] - c, e1 = EDGE[k + 1] - c;
  const phi = (i, d) => (i < 0 ? e0 : i > n ? e1 : X[i] / Math.max(radius(c, d0) * 0, r)), hump = (q, h) => rise * Math.sqrt(Math.max(0, 1 - (q / h) ** 2));
  for (let i = -1; i <= n; i++) for (let j = 0; j < n; j++) {
    const xm = i < 0 || i === n ? hw : (X[i] + X[i + 1]) / 2, dm = (D[j] + D[j + 1]) / 2, across = hump(xm, hw) > hump(dm - m, w);
    const V = (a, b) => { const x = a < 0 || a > n ? hw : X[a], h = Math.max(hump(x, hw), hump(D[b] - m, w)); return point(c + phi(a, D[b]), D[b], y + h); };
    const N = (a, b) => { const x = a < 0 || a > n ? 0 : X[a], q = D[b] - m, v = across ? [t, -x / hw / hw] : [o, q / w / w], h = across ? Math.sqrt(Math.max(1e-3, 1 - (x / hw) ** 2)) / rise : Math.sqrt(Math.max(1e-3, 1 - (q / w) ** 2)) / rise; return unit([v[0][0] * v[1], -h, v[0][2] * v[1]]); };
    const s0 = arc(c, m) + X[Math.max(0, i)], U = (a, b) => [s0 + (a - i) * 0.4, D[b]];
    // split along the groin
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], flip = (i < n / 2) === (j < n / 2) ? 0 : 1, l = [...q.slice(flip), ...q.slice(0, flip)], hint = [0, -1, 0];
    const cross2 = Math.abs(hump(xm, hw) - hump(dm - m, w)) < 1e-6;
    for (const f of [[0, 1, 2], [0, 2, 3]]) { const p = f.map((g) => l[g]); this.tri(mat, part, ...p.map((g) => V(...g)), hint, ...p.map((g) => U(...g)), ...(cross2 ? [] : p.map((g) => N(...g)))); }
  }
};
