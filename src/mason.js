// Fine stone and timber work: like Builder, but indexed, in typed arrays, and with shapes that have
// softened edges. What it makes is only drawn. Walking uses the plain shapes of building.js.
import { BufferGeometry, BufferAttribute } from 'three';
import { Builder, outward, along, outline } from './geom.js';
import { PARTS } from './spec.js';
import { point, radius, arc, CENTRE } from './plan.js';

const GRADES = 'ARDS', UP = [0, 1, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V3 = { sub, mul, add, cross, unit };
export const rand = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }; // the same every time

// How open each point of a moulding is, from 0.35 deep in a hollow to 1 on the outer edges: the soft contact shade of carved work.
const OPEN = new WeakMap(), REACH = 0.16, RAYS = 7;
function openness(prof, side) {
  const known = OPEN.get(prof); if (known) return known; const n = prof.length; if (n < 4) return undefined;
  const seg = []; for (let i = 0; i + 1 < n; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = Math.hypot(a, b) || 1; seg.push([(b / l) * side, (-a / l) * side]); }
  const out = prof.map((p, i) => {
    const s = seg[Math.max(0, i - 1)], t = seg[Math.min(n - 2, i)], l = Math.hypot(s[0] + t[0], s[1] + t[1]); if (l < 0.1) return 1; const q = [(s[0] + t[0]) / l, (s[1] + t[1]) / l], o = [p[0] + q[0] * 0.002, p[1] + q[1] * 0.002]; let got = 0, all = 0;
    for (let r = 0; r < RAYS; r++) { const w = ((r + 0.5) / RAYS - 0.5) * Math.PI, c = Math.cos(w), z = Math.sin(w), v = [q[0] * c - q[1] * z, q[0] * z + q[1] * c]; let hit = REACH;
      for (let j = 0; j + 1 < n; j++) { const e = [prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]], k = v[0] * e[1] - v[1] * e[0]; if (Math.abs(k) < 1e-9) continue; const b = [prof[j][0] - o[0], prof[j][1] - o[1]], d = (b[0] * e[1] - b[1] * e[0]) / k, u = (b[0] * v[1] - b[1] * v[0]) / k; if (d > 1e-4 && d < hit && u >= 0 && u <= 1) hit = d; }
      got += c * (hit / REACH); all += c; }
    return Math.min(1, 0.35 + 0.72 * (got / all)); });
  OPEN.set(prof, out); return out;
}
class Group {
  constructor() { this.v = new Float32Array(9 * 4096); this.nv = 0; this.i = new Uint32Array(3 * 8192); this.ni = 0; this.part = new Uint8Array(4096); }
  vert(p, n, t, part, s) {
    const k = this.nv++; if ((k + 1) * 9 > this.v.length) { const a = new Float32Array(this.v.length * 2); a.set(this.v); this.v = a; const b = new Uint8Array(this.part.length * 2); b.set(this.part); this.part = b; }
    const v = this.v, o = k * 9; v[o] = p[0]; v[o + 1] = p[1]; v[o + 2] = p[2]; v[o + 3] = n[0]; v[o + 4] = n[1]; v[o + 5] = n[2]; v[o + 6] = t[0]; v[o + 7] = t[1]; v[o + 8] = s; this.part[k] = part; return k;
  }
  face(a, b, c) { if (this.ni + 3 > this.i.length) { const q = new Uint32Array(this.i.length * 2); q.set(this.i); this.i = q; } this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  geometry() {
    const o = new BufferGeometry(), n = this.nv, v = this.v, take = (from, w) => { const a = new Float32Array(n * w); for (let i = 0, k = 0, s = from; i < n; i++, s += 9) for (let j = 0; j < w; j++) a[k++] = v[s + j]; return new BufferAttribute(a, w); };
    o.setAttribute('position', take(0, 3)); o.setAttribute('normal', take(3, 3)); o.setAttribute('uv', take(6, 2)); o.setAttribute('shade', take(8, 1));
    const g = new Float32Array(n), look = PARTS.map((p) => GRADES.indexOf(p[1])); for (let i = 0; i < n; i++) g[i] = look[this.part[i]]; o.setAttribute('grade', new BufferAttribute(g, 1));
    o.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1)); return o;
  }
}

export class Mason extends Builder {
  constructor() { super(); this.sector = ''; }
  group(mat) { return (this.groups[mat + this.sector] ??= new Group()); }
  tri(mat, part, a, b, c, hint, ua, ub, uc, na, nb, nc, s = [1, 1, 1]) {
    const n = cross(sub(b, a), sub(c, a)); if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-16) return;
    const m = unit(n), flip = m[0] * hint[0] + m[1] * hint[1] + m[2] * hint[2] < 0, f = flip ? mul(m, -1) : m, g = this.group(mat);
    const i = g.vert(a, na ?? f, ua, part, s[0]), j = g.vert(b, nb ?? f, ub, part, s[1]), k = g.vert(c, nc ?? f, uc, part, s[2]);
    flip ? g.face(i, k, j) : g.face(i, j, k);
  }
  quad(mat, part, a, b, c, d, hint, uv, ns = [], s = [1, 1, 1, 1]) {
    const n = cross(sub(c, a), sub(d, b)); if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-16) return;
    const m = unit(n), flip = m[0] * hint[0] + m[1] * hint[1] + m[2] * hint[2] < 0, f = flip ? mul(m, -1) : m, g = this.group(mat);
    const i = g.vert(a, ns[0] ?? f, uv[0], part, s[0]), j = g.vert(b, ns[1] ?? f, uv[1], part, s[1]), k = g.vert(c, ns[2] ?? f, uv[2], part, s[2]), l = g.vert(d, ns[3] ?? f, uv[3], part, s[3]);
    if (flip) { g.face(i, k, j); g.face(i, l, k); } else { g.face(i, j, k); g.face(i, k, l); }
  }
  triangles() { return Object.values(this.groups).reduce((s, g) => s + g.ni / 3, 0); }

  // Box with softened edges. ax, ay, az are half axes. low: shading at the bottom (contact shadow).
  bevelBox(mat, part, o, ax, ay, az, r = 0.012, { low = 1, skip = '', seed = o[0] * 3.1 + o[2] * 1.7 + o[1] } = {}) {
    const A = [ax, ay, az], L = A.map((a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])), N = A.map(unit), e = Math.min(r, ...L.map((l) => l * 0.45)), I = L.map((l) => l - e);
    const [X, Y, Z] = N, P = (i, j, k) => [o[0] + X[0] * i + Y[0] * j + Z[0] * k, o[1] + X[1] * i + Y[1] * j + Z[1] * k, o[2] + X[2] * i + Y[2] * j + Z[2] * k], sh = (y) => (y < 0 ? low : 1);
    const wood = mat === 'timber', at0 = [rand(seed) * 4.8, rand(seed + 5) * 4.8], own = (n) => (wood ? [at0[0] + rand(seed + n * 7.7) * 9.6, at0[1] + Math.floor(rand(seed + n * 3.1) * 40) * 0.24] : at0), uo = at0, swap = (m) => m === 'timber' || m === 'timberDark';
    for (let f = 0; f < 3; f++) {
      const u = (f + 1) % 3, v = (f + 2) % 3, turn = swap(mat) ? L[v] > L[u] : v !== 1 && u === 1; // v is the upright one, or grain along the length
      for (const s of [-1, 1]) {
        if (skip.includes('xyz'[f] + (s < 0 ? '-' : '+'))) continue;
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const w = [0, 0, 0]; w[f] = s * L[f]; w[u] = p * I[u]; w[v] = q * I[v]; return w; });
        const uo = own(1 + f * 2 + (s > 0)); this.quad(mat, part, ...c.map((w) => P(...w)), mul(N[f], s), c.map((w) => (turn ? [uo[0] + w[v], uo[1] + w[u]] : [uo[0] + w[u], uo[1] + w[v]])), [], c.map((w) => sh(w[1])));
      }
      // the four edges that run along axis f
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const c = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([p, q]) => { const w = [0, 0, 0]; w[f] = p * I[f]; w[u] = s * (q ? I[u] : L[u]); w[v] = t * (q ? L[v] : I[v]); return w; }), nu = mul(N[u], s), nv = mul(N[v], t);
        this.quad(mat, part, ...c.map((w) => P(...w)), add(nu, nv), c.map((w, i) => [uo[0] + w[f], uo[1] + (i > 1 ? e : 0)]), [nu, nu, nv, nv], c.map((w) => sh(w[1])));
      }
    }
    if (e > 0.009) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) this.tri(mat, part, P(i * L[0], j * I[1], k * I[2]), P(i * I[0], j * L[1], k * I[2]), P(i * I[0], j * I[1], k * L[2]), P(i, j, k).map((v, t) => v - o[t]), uo, uo, uo, mul(N[0], i), mul(N[1], j), mul(N[2], k), [sh(j), sh(j), sh(j)]);
  }
  // The same, standing on the oval: x metres along, from depth d0 to d1, height y0 to y1.
  block(mat, part, phi, x, d0, d1, y0, y1, hw, r, opt) {
    const p = phi + x / radius(phi, (d0 + d1) / 2), o = outward(p), t = along(p);
    this.bevelBox(mat, part, point(p, (d0 + d1) / 2, (y0 + y1) / 2), mul(t, hw), [0, (y1 - y0) / 2, 0], mul(o, Math.abs(d1 - d0) / 2), r, opt);
  }
  // Beam between two points.
  beam(mat, part, a, b, w, h, r = 0.008, opt) {
    const d = sub(b, a), l = Math.hypot(...d), t = unit(d), s = unit(cross(Math.abs(t[1]) > 0.95 ? [1, 0, 0] : UP, t)), u = cross(t, s);
    this.bevelBox(mat, part, mul(add(a, b), 0.5), mul(t, l / 2), mul(u, h / 2), mul(s, w / 2), r, opt);
  }

  // Profile swept along a line of points. frame(i) gives { p, u, v }: a profile point [a, b] lands at p + a*u + b*v.
  // Corners sharper than about 40 degrees stay sharp, softer ones are rounded in the shading.
  loft(mat, part, prof, frames, { side = 1, closed = false, uvScale = 1, shade, sharp = 0.75, uv0 = 0 } = {}) {
    shade ??= openness(prof, side); const n = prof.length, seg = [], len = [0], near = (a, b) => a[0] * b[0] + a[1] * b[1] > sharp;
    for (let i = 0; i + 1 < n; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = Math.hypot(a, b) || 1; seg.push([(b / l) * side, (-a / l) * side]); len.push(len[i] + l); }
    const mix = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const ns = seg.map((s, i) => [i && near(seg[i - 1], s) ? mix(seg[i - 1], s) : s, i + 1 < seg.length && near(s, seg[i + 1]) ? mix(s, seg[i + 1]) : s]);
    const at = (f, q) => { const { p, u, v } = f, a = q[0], b = q[1]; return [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b]; }, dir = (f, q) => { const { u, v } = f, a = q[0], b = q[1]; return unit([u[0] * a + v[0] * b, u[1] * a + v[1] * b, u[2] * a + v[2] * b]); };
    let run = uv0; const m = closed ? frames.length : frames.length - 1;
    for (let k = 0; k < m; k++) {
      const F = frames[k], G = frames[(k + 1) % frames.length], w = Math.hypot(...sub(G.p, F.p)) * uvScale;
      for (let i = 0; i + 1 < n; i++) {
        const [na, nb] = ns[i], sh = shade ? [shade[i], shade[i], shade[i + 1], shade[i + 1]] : undefined;
        this.quad(mat, part, at(F, prof[i]), at(G, prof[i]), at(G, prof[i + 1]), at(F, prof[i + 1]), dir(F, seg[i]), [[run, len[i]], [run + w, len[i]], [run + w, len[i + 1]], [run, len[i + 1]]], [dir(F, na), dir(G, na), dir(G, nb), dir(F, nb)], sh);
      }
      run += w;
    }
  }
  // Moulding along the oval at depth d. prof: [out, y], out towards the arena if dir is -1, outwards if +1.
  ring(mat, part, prof, d, dir, phi0, phi1, seg, opt) {
    const frames = [...Array(seg + 1).keys()].map((i) => { const p = phi0 + ((phi1 - phi0) * i) / seg; return { p: point(p, d, 0), u: mul(outward(p), dir), v: UP }; });
    this.loft(mat, part, prof, frames, { uvScale: 1, uv0: arc(phi0, d), ...opt });
  }
  // Moulding round a block whose corners are given in order as [x, z] world points. prof: [out, y].
  band(mat, part, corners, prof, opt) {
    const n = corners.length, cx = corners.reduce((s, c) => s + c[0], 0) / n, cz = corners.reduce((s, c) => s + c[1], 0) / n;
    const nrm = corners.map((c, i) => { const q = corners[(i + 1) % n]; let e = unit([q[1] - c[1], 0, c[0] - q[0]]); if (e[0] * ((c[0] + q[0]) / 2 - cx) + e[2] * ((c[1] + q[1]) / 2 - cz) < 0) e = mul(e, -1); return e; });
    for (let i = 0; i < n; i++) { // each side by itself, so that corners stay sharp
      const c = corners[i], q = corners[(i + 1) % n], e = nrm[i], miter = (a, b) => { const s = add(a, b), k = 1 + a[0] * b[0] + a[2] * b[2]; return mul(s, 1 / Math.max(0.3, k)); };
      const ua = miter(nrm[(i + n - 1) % n], e), ub = miter(e, nrm[(i + 1) % n]);
      this.straight(mat, part, prof, { p: [c[0], 0, c[1]], u: ua, v: UP }, { p: [q[0], 0, q[1]], u: ub, v: UP }, e, UP, opt);
    }
  }
  // One straight, mitred length of moulding between frames F and G. The shading uses u and v.
  straight(mat, part, prof, F, G, u, v, { side = 1, shade } = {}) {
    shade ??= openness(prof, side); const n = prof.length, seg = []; for (let i = 0; i + 1 < n; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = Math.hypot(a, b) || 1; seg.push([(b / l) * side, (-a / l) * side]); }
    const at = (f, q) => [0, 1, 2].map((t) => f.p[t] + f.u[t] * q[0] + f.v[t] * q[1]), dir = (q) => unit([0, 1, 2].map((t) => u[t] * q[0] + v[t] * q[1])), w = Math.hypot(...sub(G.p, F.p)); let run = 0;
    for (let i = 0; i + 1 < n; i++) {
      const l = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), s = seg[i], soft = (q) => (q && q[0] * s[0] + q[1] * s[1] > 0.75 ? dir([q[0] + s[0], q[1] + s[1]]) : dir(s)), na = soft(seg[i - 1]), nb = soft(seg[i + 1]);
      this.quad(mat, part, at(F, prof[i]), at(G, prof[i]), at(G, prof[i + 1]), at(F, prof[i + 1]), dir(s), [[0, run], [w, run], [w, run + l], [0, run + l]], [na, na, nb, nb], shade ? [shade[i], shade[i], shade[i + 1], shade[i + 1]] : undefined); run += l;
    }
  }
  // Raised frame round an opening of bay k at depth d. prof: [away from the opening, out of the wall]. close: all four sides.
  frame(mat, part, k, d, dir, o, prof, close = false) {
    const c = CENTRE[k], l = outline(o), r = radius(c, d), n = l.length, last = close ? n : n - 1, mid = [o.x ?? 0, o.y + o.h / 2];
    const nor = (i) => { const a = l[i % n], b = l[(i + 1) % n], e = [b[1] - a[1], a[0] - b[0]], q = Math.hypot(...e) || 1, m = [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1]], s = e[0] * m[0] + e[1] * m[1] < 0 ? -1 : 1; return [(s * e[0]) / q, (s * e[1]) / q]; };
    const F = (i, a, b) => { const phi = c + l[i % n][0] / r, t = along(phi), k2 = a && b ? 1 / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]) : 1, w = a && b ? [(a[0] + b[0]) * k2, (a[1] + b[1]) * k2] : a ?? b; return { p: point(phi, d, l[i % n][1]), u: [t[0] * w[0], w[1], t[2] * w[0]], v: mul(outward(phi), dir) }; };
    for (let i = 0; i < last; i++) {
      const e = nor(i), t = along(c), before = i || close ? nor((i + n - 1) % n) : null, after = i + 1 < last || close ? nor(i + 1) : null;
      this.straight(mat, part, prof, F(i, before, e), F(i + 1, e, after), [t[0] * e[0], e[1], t[2] * e[0]], mul(outward(c), dir), { side: -1 });
    }
  }
}

export const PROFILE = {
  // [away from the opening, out of the wall]
  architrave: [[0, 0], [0, 0.03], [0.09, 0.03], [0.095, 0.045], [0.19, 0.045], [0.2, 0.065], [0.225, 0.075], [0.245, 0.07], [0.25, 0.0]],
  panel: [[0, 0], [0.004, 0.012], [0.016, 0.014], [0.022, 0.026], [0.04, 0.032], [0.056, 0.024], [0.06, 0.014], [0.08, 0.024], [0.096, 0.024], [0.1, 0]],
};

// Flat slab: a convex outline (3D points in order) pushed back by the vector back, with softened edges on both faces.
Mason.prototype.slab = function (mat, part, pts, back, r = 0.012, opt = {}) { // opt.shade: tone of this one stone; opt.sides: which edges are seen, the others are buried in stone
  const t = opt.shade ?? 1, n = pts.length, nz = unit(mul(back, -1)), mid = mul(pts.reduce(add), 1 / n), e = pts.map((p, i) => { const d = unit(sub(pts[(i + 1) % n], p)); let q = cross(d, nz); const h = sub(mul(add(p, pts[(i + 1) % n]), 0.5), mid); if (q[0] * h[0] + q[1] * h[1] + q[2] * h[2] < 0) q = mul(q, -1); return q; });
  const inset = pts.map((p, i) => { const a = e[(i + n - 1) % n], b = e[i], k = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return add(p, mul(add(a, b), -r / Math.max(0.3, k))); });
  const u = unit(sub(pts[1], pts[0])), v = cross(nz, u), uv = (p) => { const d = sub(p, pts[0]); return [d[0] * u[0] + d[1] * u[1] + d[2] * u[2] + (opt.u ?? 0), d[0] * v[0] + d[1] * v[1] + d[2] * v[2] + (opt.v ?? 0)]; };
  for (const [off, nn] of [[[0, 0, 0], nz], [back, mul(nz, -1)]]) {
    const f = inset.map((p) => add(p, off)), o = pts.map((p) => add(add(p, off), mul(nn, -r)));
    for (let i = 1; i + 1 < n; i++) this.tri(mat, part, f[0], f[i], f[i + 1], nn, uv(inset[0]), uv(inset[i]), uv(inset[i + 1]), undefined, undefined, undefined, [t, t, t]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(mat, part, f[i], f[j], o[j], o[i], add(nn, e[i]), [uv(pts[i]), uv(pts[j]), uv(pts[j]), uv(pts[i])], [nn, nn, unit(add(mul(nn, 1.3), e[i])), unit(add(mul(nn, 1.3), e[i]))], [t, t, t * 0.86, t * 0.86]); }
  }
  let run = opt.u ?? 0; const v0 = opt.v ?? 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = add(pts[i], mul(nz, -r)), b = add(pts[j], mul(nz, -r)), thick = add(back, mul(nz, 2 * r)), w = Math.hypot(...sub(b, a)), d = Math.hypot(...thick); if (!opt.sides || opt.sides(i)) this.quad(mat, part, a, b, add(b, thick), add(a, thick), e[i], [[run, v0], [run + w, v0], [run + w, v0 + d], [run, v0 + d]], [], [t, t, t, t]); run += w; }
};
// Raised frame that follows a flat outline from the inside, at the distance gap. normal points to the viewer.
Mason.prototype.panelFrame = function (mat, part, pts, normal, gap, prof = PROFILE.panel) {
  const n = pts.length, mid = mul(pts.reduce(add), 1 / n), e = pts.map((p, i) => { const q = pts[(i + 1) % n]; let c = unit(cross(sub(q, p), normal)); const h = sub(mid, mul(add(p, q), 0.5)); if (c[0] * h[0] + c[1] * h[1] + c[2] * h[2] < 0) c = mul(c, -1); return c; });
  const miter = pts.map((_, i) => { const a = e[(i + n - 1) % n], b = e[i], k = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return mul(add(a, b), 1 / Math.max(0.3, k)); });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.straight(mat, part, prof, { p: add(pts[i], mul(miter[i], gap)), u: miter[i], v: normal }, { p: add(pts[j], mul(miter[j], gap)), u: miter[j], v: normal }, e[i], normal, { side: -1 }); }
};
// Low relief: a waving stem with a scroll and a flower in each bend, w wide and h high, centred on p.
Mason.prototype.scrolls = function (mat, part, p, u, v, n, w, h, count) {
  const cell = w / count, R = Math.min(cell * 0.46, h * 0.44), P = (x, y, z) => [0, 1, 2].map((t) => p[t] + u[t] * x + v[t] * y + n[t] * z), N = (a, b, c) => unit([0, 1, 2].map((t) => u[t] * a + v[t] * b + n[t] * c));
  const cord = (pts, r) => { for (let i = 0; i + 1 < pts.length; i++) { const q = pts[i], s = pts[i + 1], f = (j) => { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, a = f(i), b = f(i + 1), ra = r * (1 - (0.6 * i) / pts.length), rb = r * (1 - (0.6 * (i + 1)) / pts.length);
    for (let k = 0; k < 3; k++) { const w0 = (Math.PI * k) / 3, w1 = (Math.PI * (k + 1)) / 3, V = (o, g, rr, W) => P(o[0] + g[0] * rr * Math.cos(W), o[1] + g[1] * rr * Math.cos(W), rr * Math.sin(W)), M = (g, W) => N(g[0] * Math.cos(W), g[1] * Math.cos(W), Math.sin(W)); this.quad(mat, part, V(q, a, ra, w0), V(q, a, ra, w1), V(s, b, rb, w1), V(s, b, rb, w0), M(a, (w0 + w1) / 2), [[0, 0], [0.01, 0], [0.01, 0.05], [0, 0.05]], [M(a, w0), M(a, w1), M(b, w1), M(b, w0)]); } } };
  const leaf = (x, y, a, l, b) => { const c = Math.cos(a), s = Math.sin(a), Q = (i, j) => { const t = i / 4, g = b * Math.sin(Math.PI * Math.pow(t, 0.7)) * j, z = 0.034 * Math.sin(Math.PI * (0.15 + 0.8 * t)) * (1 - 0.8 * j * j); return [P(x + c * l * t - s * g, y + s * l * t + c * g, z), N(-s * j * 0.7, c * j * 0.7, 1)]; }; for (let i = 0; i < 4; i++) for (const j of [-1, 0]) { const q = [Q(i, j), Q(i + 1, j), Q(i + 1, j + 1), Q(i, j + 1)]; this.quad(mat, part, ...q.map((k) => k[0]), n, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], q.map((k) => k[1])); } };
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + cell * (i + 0.5), s = i % 2 ? 1 : -1, turn = [];
    for (let k = 0; k <= 22; k++) { const t = k / 22, a = Math.PI + t * Math.PI * 2.6, r = R * (1 - 0.72 * t); turn.push([x + r * Math.cos(a), s * r * Math.sin(a)]); }
    cord([[x - cell / 2, 0], ...turn], 0.026);
    for (let k = 0; k < 6; k++) leaf(x, 0, (k * Math.PI) / 3, R * 0.27, R * 0.11);
    for (const [q, l] of [[0.6, 0.34], [2.1, 0.3], [3.8, 0.32], [5.3, 0.3]]) leaf(x + R * 0.97 * Math.cos(q), s * R * 0.97 * Math.sin(q), s * (q + 0.9), R * l * 1.4, R * 0.16);
  }
};
// Column with an Attic base: plinth, two rounds with a hollow between, a shaft that swells a little, and the ring under the capital.
Mason.prototype.shaft = function (mat, baseMat, part, at, r, h, seg = 20) { // h: up to the underside of the capital
  const b = r * 0.98; this.bevelBox(baseMat, part, [at[0], at[1] + b * 0.17, at[2]], [r * 1.38, 0, 0], [0, b * 0.17, 0], [0, 0, r * 1.38], 0.01, { low: 0.7 });
  const round = (y, R, t, n = 6) => [...Array(n + 1).keys()].map((i) => { const a = -Math.PI / 2 + (Math.PI * i) / n; return [R + t * Math.cos(a), y + t * Math.sin(a)]; });
  this.turned(baseMat, part, at, [...round(b * 0.5, r * 1.2, b * 0.16), [r * 1.2, b * 0.68], [r * 1.13, b * 0.71], [r * 1.09, b * 0.78], [r * 1.13, b * 0.85], [r * 1.16, b * 0.86], ...round(b * 0.94, r * 1.08, b * 0.08), [r * 1.06, b * 1.03]], seg);
  const p = [[r * 1.05, b * 1.03], [r * 1.05, b * 1.09], [r * 1.0, b * 1.2]]; for (let i = 1; i <= 7; i++) { const t = i / 7; p.push([r * (1 - 0.15 * t ** 1.9), b * 1.2 + (h - b * 1.2 - r * 0.2) * t]); } p.push([r * 0.9, h - r * 0.13], [r * 0.93, h - r * 0.08], [r * 0.93, h - r * 0.02], [r * 0.86, h]);
  this.turned(mat, part, at, p, seg);
};
// Turned shape with normals smoothed along the profile where it bends gently.
Mason.prototype.turned = function (mat, part, at, prof, seg = 16, opt) {
  const f = [...Array(seg + 1).keys()].map((i) => { const a = (i / seg) * Math.PI * 2; return { p: [at[0], at[1], at[2]], u: [Math.cos(a), 0, Math.sin(a)], v: UP }; }), R = Math.max(...prof.map((q) => q[0])), len = [0]; for (let i = 0; i + 1 < prof.length; i++) len.push(len[i] + Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]));
  const ns = prof.slice(1).map((q, i) => { const a = q[0] - prof[i][0], b = q[1] - prof[i][1], l = Math.hypot(a, b) || 1; return [b / l, -a / l]; }), mixN = (a, b) => { if (!a || !b || a[0] * b[0] + a[1] * b[1] < 0.5) return b ?? a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
  const at3 = (F, q) => [F.p[0] + F.u[0] * q[0], F.p[1] + q[1], F.p[2] + F.u[2] * q[0]], nn = (F, q) => [F.u[0] * q[0], q[1], F.u[2] * q[0]];
  for (let k = 0; k < seg; k++) for (let i = 0; i + 1 < prof.length; i++) { const F = f[k], G = f[k + 1], a = mixN(ns[i - 1], ns[i]), b = mixN(ns[i + 1], ns[i]), u0 = (k / seg) * 6.283 * R, u1 = ((k + 1) / seg) * 6.283 * R; const m = [(F.u[0] + G.u[0]) / 2, 0, (F.u[2] + G.u[2]) / 2];
    this.quad(mat, part, at3(F, prof[i]), at3(G, prof[i]), at3(G, prof[i + 1]), at3(F, prof[i + 1]), [m[0] * ns[i][0], ns[i][1], m[2] * ns[i][0]], (mat === 'timber' ? (l) => l.map(([x, y]) => [y, x]) : (l) => l)([[u0, at[1] + len[i]], [u1, at[1] + len[i]], [u1, at[1] + len[i + 1]], [u0, at[1] + len[i + 1]]]), [nn(F, a), nn(G, a), nn(G, b), nn(F, b)], opt?.shade ? [opt.shade, opt.shade, opt.shade, opt.shade] : undefined); }
};
// Corinthian capital: bell, two rows of eight smooth leaves, corner scrolls and a hollow-sided slab. r is the shaft radius below it.
Mason.prototype.corinthian = function (mat, part, at, r, h, fine = true) {
  const T = Math.PI * 2, bell = (y) => r * (0.98 + 0.05 * y + 0.34 * y ** 4), O = (a, q, y) => [at[0] + Math.cos(a) * q, at[1] + y, at[2] + Math.sin(a) * q];
  this.turned(mat, part, at, [0, 0.3, 0.6, 0.78, 0.86].map((y) => [bell(y), y * h]), fine ? 16 : 10, { shade: 0.6 });
  const leaf = (a, top, wide) => { // rises along the bell, then curls out and down
    const rows = fine ? 6 : 3, turnAt = fine ? 5 : 2, line = [...Array(rows + 1).keys()].map((i) => { const t = i / rows; if (t < 0.7) { const y = (t / 0.7) * top * 0.93; return [bell(y / h) + 0.02 * r + r * 0.1 * t, y]; } const c = ((t - 0.7) / 0.3) * 2.4, q = r * 0.17; return [bell(top / h) + r * 0.09 + q - q * Math.cos(c), top * 0.93 + q * 0.7 * Math.sin(c)]; });
    const Q = (i, j) => { const t = i / rows, w = wide * (0.8 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 0.55 * Math.max(0, t - 0.6)) * (1 - 0.13 * (i % 2)) * (Math.abs(j) === 2 ? 1 : 0.55), g = a + ((Math.sign(j) * w) / 2 / r) * (j ? 1 : 0), dip = (Math.abs(j) === 1 ? 0.035 : 0) * r - (Math.abs(j) === 2 ? 0.03 * r : 0); return O(g, line[i][0] + dip, line[i][1] - (Math.abs(j) === 2 ? 0.02 * h : 0)); };
    const nor = (i, j) => { const p = Q(Math.max(0, i - 1), j), q = Q(Math.min(rows, i + 1), j), s = Q(i, Math.max(-2, j - 1)), t = Q(i, Math.min(2, j + 1)); let n = unit(cross(sub(q, p), sub(t, s))); const o = [Math.cos(a), 0, Math.sin(a)]; if (i < turnAt && n[0] * o[0] + n[2] * o[2] < 0) n = mul(n, -1); if (i >= turnAt && n[1] < 0) n = mul(n, -1); return n; };
    for (let i = 0; i < rows; i++) for (let j = -2; j < 2; j++) { const n = [nor(i, j), nor(i, j + 1), nor(i + 1, j + 1), nor(i + 1, j)]; const s0 = 0.6 + (0.4 * i) / rows, s1 = 0.6 + (0.4 * (i + 1)) / rows; this.quad(mat, part, Q(i, j), Q(i, j + 1), Q(i + 1, j + 1), Q(i + 1, j), add(add(n[0], n[1]), add(n[2], n[3])), [[0, 0], [0.05, 0], [0.05, 0.05], [0, 0.05]], n, [s0, s0, s1, s1]); }
  };
  for (let i = 0; i < 8; i++) { leaf(((i + 0.5) / 8) * T, h * 0.6, r * 0.62); leaf((i / 8) * T, h * 0.33, r * 0.7); }
  for (let c = 0; c < 4; c++) for (const s of [-1, 1]) { // corner scrolls, a pair at each corner
    const a = ((c + 0.5) / 4) * T, pts = []; const A5 = fine ? 5 : 3, A7 = fine ? 7 : 5; for (let i = 0; i <= A5; i++) { const t = i / A5; pts.push(O(a + s * 0.5 * (1 - t) ** 1.3 + s * 0.05, r * (1.12 + 0.42 * t * t), h * (0.5 + 0.33 * Math.sqrt(t)))); }
    for (let i = 1; i <= A7; i++) { const g = (i / A7) * 4.4, q = r * 0.13 * (1 - i / 9); pts.push(O(a + s * 0.05, r * 1.54 + q * Math.sin(g) - r * 0.02, h * 0.83 - r * 0.13 + q * Math.cos(g))); }
    this.tube(mat, part, pts, r * 0.055, fine ? 5 : 3);
  }
  for (let c = 0; c < 4; c++) { // slab with hollow sides
    const a0 = ((c - 0.5) / 4) * T + 0.07, a1 = ((c + 0.5) / 4) * T - 0.07, m = fine ? 6 : 4, R = r * 1.72, E = (i, g) => { const t = i / m, a = a0 + (a1 - a0) * t, mid = (c / 4) * T, dx = Math.cos(a - mid), side = R * Math.cos(a1 - mid) * (1 - 0.15 * Math.sin(Math.PI * t)); return (side / dx) * g; };
    const y = [[0.86, 0.94], [0.92, 0.97], [0.935, 1.0], [0.985, 1.02], [1, 1.0]];
    for (let i = 0; i < m; i++) { const A = a0 + ((a1 - a0) * i) / m, B = a0 + ((a1 - a0) * (i + 1)) / m, o = (q) => [Math.cos(q), 0, Math.sin(q)], face = o((c / 4) * T); for (let j = 0; j + 1 < y.length; j++) this.quad(mat, part, O(A, E(i, y[j][1]), h * y[j][0]), O(B, E(i + 1, y[j][1]), h * y[j][0]), O(B, E(i + 1, y[j + 1][1]), h * y[j + 1][0]), O(A, E(i, y[j + 1][1]), h * y[j + 1][0]), face, [[0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05]]);
      this.quad(mat, part, O(A, 0.5 * r, h * 0.86), O(B, 0.5 * r, h * 0.86), O(B, E(i + 1, 0.94), h * 0.86), O(A, E(i, 0.94), h * 0.86), [0, -1, 0], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [], [0.5, 0.5, 0.8, 0.8]); }
    const c0 = a1, c1 = a1 + 0.14; for (let j = 0; j + 1 < y.length; j++) this.quad(mat, part, O(c0, E(m, y[j][1]), h * y[j][0]), O(c1, E(0, y[j][1]), h * y[j][0]), O(c1, E(0, y[j + 1][1]), h * y[j + 1][0]), O(c0, E(m, y[j + 1][1]), h * y[j + 1][0]), O((c0 + c1) / 2, 1, 0).map((q, t) => q - at[t]), [[0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05]]);
    this.tube(mat, part, [O((c / 4) * T, r * 1.22, h * 0.9), O((c / 4) * T, r * 1.4, h * 0.93)], r * 0.16, 7); // the flower
  }
};
// Copy everything from another Mason, moved by a 4 x 4 matrix (column order, as in three.js).
Mason.prototype.append = function (from, e) {
  const s = [0, 1, 2].map((c) => 1 / (e[c * 4] ** 2 + e[c * 4 + 1] ** 2 + e[c * 4 + 2] ** 2));
  for (const [mat, g] of Object.entries(from.groups)) {
    const t = this.group(mat), base = t.nv, v = g.v; for (let i = 0; i < g.nv; i++) { const o = i * 9, x = v[o], y = v[o + 1], z = v[o + 2], a = v[o + 3] * s[0], b = v[o + 4] * s[1], c = v[o + 5] * s[2];
      t.vert([e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]], unit([e[0] * a + e[4] * b + e[8] * c, e[1] * a + e[5] * b + e[9] * c, e[2] * a + e[6] * b + e[10] * c]), [v[o + 6], v[o + 7]], g.part[i], v[o + 8]); }
    for (let i = 0; i < g.ni; i += 3) t.face(base + g.i[i], base + g.i[i + 1], base + g.i[i + 2]);
  }
};
