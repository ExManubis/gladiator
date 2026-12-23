// The oval, built from four circular arcs, and the 80 bays along it.
// phi is the direction of the outward normal: 0 east, 90 south, 180 west, 270 north.
// d is the distance inwards from the outside wall face. x is east, z is south, y is up.
import { PLAN, DEPTH } from './spec.js';

const A = PLAN.outerLong / 2, B = PLAN.outerShort / 2, TAU = Math.PI * 2;
const [m, n] = PLAN.centreRatio, h = Math.hypot(m, n);
const unit = (A - B) / (m + n - h);
export const CX = m * unit, CZ = n * unit;      // arc centres at (+-CX, 0) and (0, +-CZ)
const ALPHA = Math.atan2(CZ, CX);                // where the arcs meet
const R1 = A - CX, R2 = B + CZ;

const norm = (p) => ((p % TAU) + TAU) % TAU;
export const isTight = (phi) => Math.abs(Math.cos(phi)) > Math.cos(ALPHA);
export const radius = (phi, d) => (isTight(phi) ? R1 : R2) - d;

export function point(phi, d, y = 0) {
  const c = Math.cos(phi), s = Math.sin(phi), r = radius(phi, d);
  return isTight(phi) ? [Math.sign(c) * CX + r * c, y, r * s] : [r * c, y, -Math.sign(s) * CZ + r * s];
}

// Length along the curve from phi = 0, at depth d.
export function arc(phi, d = 0) {
  const turns = Math.floor(phi / TAU), p = norm(phi), H = Math.PI / 2;
  const q = Math.floor(p / H), t = p - q * H;
  const quarter = (R1 - d) * ALPHA + (R2 - d) * (H - ALPHA);
  const part = q % 2 === 0
    ? Math.min(t, ALPHA) * (R1 - d) + Math.max(0, t - ALPHA) * (R2 - d)
    : Math.min(t, H - ALPHA) * (R2 - d) + Math.max(0, t - (H - ALPHA)) * (R1 - d);
  return (turns * 4 + q) * quarter + part;
}
export const PERIMETER = arc(TAU - 1e-12, 0);

function phiAt(len) {
  let lo = -1, hi = TAU + 2;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (arc(mid) < len) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// Bay 0 is the south entrance; bays run clockwise seen from above: 20 west, 40 north, 60 east.
export const STANDARD_BAY = (PERIMETER - 4 * PLAN.axialBay) / (PLAN.bays - 4);
export const EDGE = [], CENTRE = [];
{
  const quarter = PERIMETER / 4;
  const start = (k) => { // length along the curve, from south, of the leading edge of bay k
    const q = Math.floor(k / 20), j = k - q * 20;
    return q * quarter + (j === 0 ? -PLAN.axialBay / 2 : PLAN.axialBay / 2 + (j - 1) * STANDARD_BAY);
  };
  for (let k = 0; k <= 80; k++) EDGE.push(phiAt(((quarter + start(k)) % PERIMETER + PERIMETER) % PERIMETER));
  for (let k = 1; k <= 80; k++) while (EDGE[k] < EDGE[k - 1]) EDGE[k] += TAU;
  for (let k = 0; k < 80; k++) CENTRE.push((EDGE[k] + EDGE[k + 1]) / 2);
}
export const fromShort = (k) => { const j = k % 40; return j <= 20 ? j : 40 - j; }; // 0 on the short axis, 20 on the long
export const isAxis = (k) => k % 20 === 0;
// Numbers run anticlockwise seen from above: I just east of the south entrance, XVIIII and XX beside the east one,
// LXXVI just west of the south one (A: Beste and Rea 2022, p. 349). The axis entrances have none.
export const entranceNumber = (k) => { const m = (80 - k) % 80; return isAxis(k) ? 0 : m - Math.floor(m / 20); }; // 1..76
export function roman(v) { // additive, as carved on the building: LIIII, not LIV
  let s = ''; for (const [c, w] of [['L', 50], ['X', 10], ['V', 5], ['I', 1]]) while (v >= w) { s += c; v -= w; } return s;
}
export const ARENA = DEPTH;

// Depth of a world point from the outside face, and its phi.
export function locate(x, z) {
  let cx = Math.sign(x) * CX, cz = 0;
  let phi = Math.atan2(z, x - cx);
  if (!(isTight(phi) && Math.sign(Math.cos(phi)) === Math.sign(x))) { cx = 0; cz = -Math.sign(z) * CZ; phi = Math.atan2(z - cz, x); }
  return { phi: norm(phi), d: radius(phi, 0) - Math.hypot(x - cx, z - cz) };
}
