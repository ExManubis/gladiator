// Turns as four numbers in flat arrays: only what src/gait needs. No three.js, no allocation in the loops.
export const { sin, cos, hypot, max, min, abs, sqrt, exp, PI, atan2, asin } = Math;
export const F = (n) => new Float64Array(n), clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), wrap = (a) => a - PI * 2 * Math.round(a / (PI * 2)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export function qmul(o, p, a, i, b, j) {
  const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], W = b[j + 3];
  o[p] = w * X + x * W + y * Z - z * Y; o[p + 1] = w * Y - x * Z + y * W + z * X; o[p + 2] = w * Z + x * Y - y * X + z * W; o[p + 3] = w * W - x * X - y * Y - z * Z;
}
export function qexp(o, p, x, y, z) { const a = hypot(x, y, z), s = a > 1e-7 ? sin(a / 2) / a : 0.5; o[p] = x * s; o[p + 1] = y * s; o[p + 2] = z * s; o[p + 3] = cos(a / 2); }
// the turn vector that leads from b to a: a = exp(v) b
export function qdiff(o, p, a, i, b, j) {
  const X = -b[j], Y = -b[j + 1], Z = -b[j + 2], W = b[j + 3], x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3];
  let u = w * X + x * W + y * Z - z * Y, v = w * Y - x * Z + y * W + z * X, t = w * Z + x * Y - y * X + z * W, r = w * W - x * X - y * Y - z * Z;
  if (r < 0) { u = -u; v = -v; t = -t; r = -r; } const s = hypot(u, v, t), k = s > 1e-7 ? (2 * atan2(s, r)) / s : 2; o[p] = u * k; o[p + 1] = v * k; o[p + 2] = t * k;
}
// o = the way from a to b by the share k, over the shorter side
export function qmix(o, p, a, i, b, j, k) {
  const d = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3], s = d < 0 ? -k : k, r = 1 - k; let l = 0;
  for (let n = 0; n < 4; n++) { const v = a[i + n] * r + b[j + n] * s; o[p + n] = v; l += v * v; } l = 1 / sqrt(l || 1); for (let n = 0; n < 4; n++) o[p + n] *= l;
}
export function qvec(o, p, q, i, x, y, z) {
  const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x);
  o[p] = x + w * u + b * t - c * v; o[p + 1] = y + w * v + c * u - a * t; o[p + 2] = z + w * t + a * v - b * u;
}
