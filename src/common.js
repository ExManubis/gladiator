// Constants and small helpers shared by the parts of the building.
import { ShapeUtils, Vector2 } from 'three';
import { HYPO, LAYOUT } from './spec.js';
import { point, EDGE, fromShort, ARENA } from './plan.js';

export const TAU = Math.PI * 2, bays = [...Array(80).keys()], start = EDGE[0];
export const toLong = (k) => (k % 40 < 20 ? 1 : -1);               // +1 if the next bay is nearer the long axis
export const bayAt = (q, j) => [j, 40 - j, 40 + j, (80 - j) % 80][q]; // bay j from the short axis, in quarter q
// What stands in bay k, by the lists in spec.js LAYOUT. e counts from the long axis (0) to the short axis (20).
export const eOf = (k) => 20 - fromShort(((k % 80) + 80) % 80);
export const has = (list, k) => LAYOUT[list].includes(eOf(k));
export const isUp = (k) => LAYOUT.pairs.some((p) => p[0] === eOf(k)), isBack = (k) => LAYOUT.pairs.some((p) => p[1] === eOf(k));
export const partner = (k) => { const p = LAYOUT.pairs.find((q) => q[0] === eOf(k)); return (k + (p[1] > p[0] ? -1 : 1) * toLong(k) + 80) % 80; }; // the returning stair of a pair
export function disc(b, mat, part, c, r, n, bulge = 0, seg = 14) {
  const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [-n[2], 0, n[0]], u = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const P = (a, q, h) => c.map((v, i) => v + (t[i] * Math.cos(a) + u[i] * Math.sin(a)) * r * q + n[i] * h), rings = bulge ? 6 : 1;
  for (let j = 0; j < rings; j++) {
    const q0 = j / rings, q1 = (j + 1) / rings, h = (q) => bulge * Math.sqrt(Math.max(0, 1 - q * q * 0.96));
    for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU, e = ((i + 1) / seg) * TAU; b.quad(mat, part, P(a, q0, h(q0)), P(e, q0, h(q0)), P(e, q1, h(q1)), P(a, q1, h(q1)), n, [[a, q0], [e, q0], [e, q1], [a, q1]]); }
  }
}
export function fullColumn(b, mat, part, at, h, r, seg = 14, capMat = 'marble') {
  const cap = r * 2.3, s = h - cap, e = r * 0.85;
  b.lathe(capMat, part, at, [[r * 1.35, 0], [r * 1.35, 0.1], [r * 1.4, 0.16], [r * 1.12, 0.26], [r * 1.18, 0.34], [r * 1.02, 0.42]], seg);
  b.lathe(mat, part, at, [[r, 0.42], [r * 0.99, s * 0.35], [r * 0.93, s * 0.7], [e, s]], seg);
  b.lathe(capMat, part, at, [[e * 1.1, s], [e * 1.02, s + cap * 0.06], [e * 1.2, s + cap * 0.36], [e * 1.38, s + cap * 0.4], [e * 1.14, s + cap * 0.44], [e * 1.3, s + cap * 0.68], [e * 1.52, s + cap * 0.74], [e * 1.25, s + cap * 0.78], [e * 1.6, s + cap * 0.9]], seg);
  b.box(capMat, part, [at[0], at[1] + h - cap * 0.05, at[2]], [e * 1.6, 0, 0], [0, cap * 0.05, 0], [0, 0, e * 1.6]);
}

export const half = (rise, spring, d0, d1, n = 12) => [...Array(n + 1).keys()].map((i) => { const a = Math.PI * (1 - i / n), m = (d0 + d1) / 2, w = (d1 - d0) / 2; return [m + w * Math.cos(a), spring + rise * Math.sin(a)]; });
export const clipVault = (p, d) => p.filter((q) => q[0] >= d); // keep the inner part of a vault, beside a stair hole
export function flatPoly(b, mat, part, outer, holes, y, up, uv = (p) => p) {
  const V = (l) => l.map((p) => new Vector2(...p)), all = outer.concat(...holes);
  for (const t of ShapeUtils.triangulateShape(V(outer), holes.map(V))) { const p = t.map((i) => all[i]); b.tri(mat, part, ...p.map((q) => [q[0], y, q[1]]), [0, up, 0], ...p.map(uv)); }
}
export const oval = (d, n) => [...Array(n).keys()].map((i) => { const p = point((i / n) * TAU, d); return [p[0], p[2]]; });
export const HY = ARENA + HYPO.inside;                              // depth of the brick wall round the underground
export const LIFT_BAYS = bays.filter((k) => [2, 4, 6, 8, 10, 14, 19].includes(fromShort(k))); // S: about 6 m apart, 14 on each side
export const LIFT_D = HY + HYPO.A + HYPO.wall + HYPO.others / 2;    // in the middle of corridor B
