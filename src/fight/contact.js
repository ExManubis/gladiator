// Where a blade is, against the shield and the body of the other man. Works on the real shapes of this moment, never on a die roll.
import { BONE, clamp } from '../arena_man.js';
import { PARTS_OF_BODY } from './kinds.js';

const V = () => new Float64Array(3), N = V(), U = V(), W = V(), A = V(), B = V(), P = V(), O = V();
const SAMPLES = [1, 0.8, 0.6, 0.4]; // shares of the blade that are followed

// Distance of a point from the front of a shield, and where on it: out = [distance, across -1..1, up -1..1]
export function onShield(o, x, y, z, out) {
  const p = o.body.plate, c = o.shieldC; o.toDir(p.n, N); o.toDir(p.ac, U); o.toDir(p.up, W); const dx = x - c[0], dy = y - c[1], dz = z - c[2];
  out[1] = (dx * U[0] + dy * U[1] + dz * U[2]) / p.hw; out[2] = (dx * W[0] + dy * W[1] + dz * W[2]) / p.hh; out[0] = dx * N[0] + dy * N[1] + dz * N[2] - (p.front - p.sag * out[1] * out[1]); return out;
}
const ends = (o, a, b) => { o.world(BONE[a], null, A); if (b === 'crown') { B[0] = A[0]; B[1] = A[1] + 0.17; B[2] = A[2]; } else o.world(BONE[b], null, B); };
// nearest approach of the segment p-q to the segment A-B: the squared distance, with the share along p-q in near.s
const near = { s: 0, d: 0 };
function closest(p, q) {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = B[0] - A[0], vy = B[1] - A[1], vz = B[2] - A[2], wx = p[0] - A[0], wy = p[1] - A[1], wz = p[2] - A[2];
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, D = a * c - b * b;
  let s = D > 1e-9 ? clamp((b * e - c * d) / D) : 0, t = c > 1e-9 ? clamp((b * s + e) / c) : 0; s = a > 1e-9 ? clamp((b * t - d) / a) : 0; t = c > 1e-9 ? clamp((b * s + e) / c) : 0;
  near.s = s; near.d = Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t); return near;
}

const SLOW = 1.2, POINT = 0.2, FORK = 0.05, SHAFT = 0.05, ROUND = 0.74, OVER = 0.8; // S  metres a second below which a point only touches; how far behind the point it still wounds; half the width of a trident; thickness of a shaft that parries; shares of a board's half width and half height that stop a curved sica
const at3 = (p, q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
// Follows the blade of one man from picture to picture.
export class Blade {
  constructor(man) { this.man = man; this.was = SAMPLES.map(V); this.now = SAMPLES.map(V); this.fresh = true; this.speed = 0; }
  // after each solve of the man
  follow(dt) {
    const m = this.man, w = m.gear?.weapon; if (!w || !m.modeR) { this.fresh = true; return; } m.toDir(m.axisNow(O), O); this.dt = Math.max(dt, 1e-3);
    for (let i = 0; i < SAMPLES.length; i++) { this.was[i].set(this.now[i]); const s = w.length * SAMPLES[i]; for (let k = 0; k < 3; k++) this.now[i][k] = m.mid[k] + O[k] * s; }
    if (this.fresh) { this.fresh = false; for (let i = 0; i < SAMPLES.length; i++) this.was[i].set(this.now[i]); }
    const a = this.was[0], b = this.now[0]; this.speed = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / this.dt;
  }
  // The first thing the blade met since the last picture: { what: 'shield' | 'shaft' | part of the body, at: [x, y, z], u, v } or null
  // edge: a curved blade swung at the side of a board gets its point round the side or over the top
  meets(o, edge = false) {
    const side = edge ? ROUND : 1.02, top = edge ? OVER : 1.02; let best = null, first = 2; const plate = o.modeL === 1 ? o.body.plate : null, long = this.man.gear.weapon.length, wide = this.man.fork ? FORK : 0;
    for (let i = 0; i < SAMPLES.length; i++) {
      const p = this.was[i], q = this.now[i];
      if (plate) { // through the board, or already a little inside it
        onShield(o, p[0], p[1], p[2], P); const d0 = P[0]; onShield(o, q[0], q[1], q[2], P); const d1 = P[0]; if (d1 < 0.015 && d0 > -0.12 && d1 < d0 + 0.02) { const s = d0 > d1 && d0 > 0.015 ? clamp((d0 - 0.015) / (d0 - d1)) : 0, c = at3(p, q, s); onShield(o, c[0], c[1], c[2], P); if (Math.abs(P[1]) < side && P[2] < top && P[2] > -1.02 && s < first) { first = s; best = { what: 'shield', at: c, u: P[1], v: P[2] }; } }
      }
      if (long * (1 - SAMPLES[i]) > POINT || Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < SLOW * this.dt) continue; // only the forward end of a blade that still moves wounds
      for (const [name, a, b, r] of PARTS_OF_BODY) {
        ends(o, a, b); const n = closest(p, q); if (n.d > r + 0.012 + wide || n.s >= first) continue; const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]; if ((q[0] - p[0]) * (mid[0] - p[0]) + (q[1] - p[1]) * (mid[1] - p[1]) + (q[2] - p[2]) * (mid[2] - p[2]) <= 0) continue; // a blade that is drawn back does no harm
        first = n.s; best = { what: name, at: at3(p, q, n.s), u: 0, v: 0 };
      }
    }
    if (o.modeL === 2 && best && this.barred(o)) return { what: 'shaft', at: [...P], u: 0, v: 0 };
    if (best && best.what !== 'shield' && plate) { const c = this.board(o, best.at, edge ? ROUND : 0.97, edge ? OVER : 0.97); if (c) return c; } return best;
  }
  // The whole of the weapon from the fist to this place: does it stand through the board? Then the board has caught it.
  board(o, to, side, top) {
    const m = this.man.mid; onShield(o, m[0], m[1], m[2], P); const d0 = P[0]; onShield(o, to[0], to[1], to[2], P); const d1 = P[0]; if (d0 <= 0 || d1 >= -0.02) return null; const c = at3(m, to, d0 / (d0 - d1)); onShield(o, c[0], c[1], c[2], P);
    return Math.abs(P[1]) < side && P[2] < top && P[2] > -0.97 ? { what: 'shield', at: c, u: P[1], v: P[2] } : null;
  }
  // the shaft of a man who holds it with both hands, against this blade
  barred(o) { const w = o.gear?.weapon; if (!w || !o.modeR) return false; o.toDir(o.axisNow(N), N); for (let k = 0; k < 3; k++) { A[k] = o.mid[k] - N[k] * w.back; B[k] = o.mid[k] + N[k] * w.length; } const n = closest(this.man.mid, this.now[0]); for (let k = 0; k < 3; k++) P[k] = this.man.mid[k] + (this.now[0][k] - this.man.mid[k]) * n.s; return n.d < SHAFT; }
}
// Which part of him would this look meet, at the height y above his feet?
export function partAt(o, name, out) { const p = PARTS_OF_BODY.find((q) => q[0] === name); ends(o, p[1], p[2]); for (let i = 0; i < 3; i++) out[i] = (A[i] + B[i]) / 2; return out; }

// Which part does a look from e along (x, y, z) pass? Writes the place to strike at, and returns how far outside of the part the look passes (below 0: through it).
export function lookedAt(o, e, x, y, z, out) {
  let best = 9; for (const [, a, b, r] of PARTS_OF_BODY) { ends(o, a, b); for (let i = 0; i <= 4; i++) { const t = i / 4, px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t, pz = A[2] + (B[2] - A[2]) * t, s = (px - e[0]) * x + (py - e[1]) * y + (pz - e[2]) * z; if (s < 0.2) continue; const ox = e[0] + x * s - px, oy = e[1] + y * s - py, oz = e[2] + z * s - pz, d = Math.hypot(ox, oy, oz), k = Math.min(0.5, (0.5 * r) / (d + 1e-6)); if (d - r < best) { best = d - r; out[0] = px + ox * k; out[1] = py + oy * k; out[2] = pz + oz * k; } } } return best;
}
