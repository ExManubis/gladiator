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

const SLOW = 1.2, POINT = 0.2, FORK = 0.05, SHAFT = 0.05, ROUND = 0.9, OVER = 0.9; // S  metres a second below which a point only touches; how far behind the point it still wounds; half the width of a trident; half the thickness of a shaft that parries, by itself; shares of a board's half width and half height that stop a curved sica
const FIST = 0.08; // S  metres that a fist may be pressed into a board and still stand before it
const WARD = 0.13; // S  metres further from which a man who wards himself brings the shaft into the way
const BEND = 0.9, EDGE = 0.4, HEAD = 0.34, STEP = 0.025, MOST = 24; // S  share of a board's half width and height that stops a swept sica; share of the blade from the fist that does not cut; metres of iron at the end of a shaft: the wood wounds nobody; metres the point moves between two looks at a sweep, and the most looks in one picture
const BONES = PARTS_OF_BODY.map(() => [V(), V()]), M = V(), X = V(), T = V(), P0 = V(), P1 = V();
const at3 = (p, q, s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
// Follows the blade of one man from picture to picture.
export class Blade {
  constructor(man) { this.man = man; this.was = SAMPLES.map(V); this.now = SAMPLES.map(V); this.fresh = true; this.speed = 0; this.mid0 = V(); this.mid1 = V(); this.axis0 = V(); this.axis1 = V(); }
  // after each solve of the man
  follow(dt) {
    const m = this.man, w = m.gear?.weapon; if (!w || !m.modeR) { this.fresh = true; return; } m.toDir(m.axisNow(O), O); this.dt = Math.max(dt, 1e-3);
    this.mid0.set(this.mid1); this.axis0.set(this.axis1); this.mid1.set(m.mid); this.axis1.set(O);
    for (let i = 0; i < SAMPLES.length; i++) { this.was[i].set(this.now[i]); const s = w.length * SAMPLES[i]; for (let k = 0; k < 3; k++) this.now[i][k] = m.mid[k] + O[k] * s; }
    if (this.fresh) { this.fresh = false; this.mid0.set(this.mid1); this.axis0.set(this.axis1); for (let i = 0; i < SAMPLES.length; i++) this.was[i].set(this.now[i]); }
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
  // ---- a cut: the edge as a surface between two pictures
  // sweep: { done: parts already wounded by this blow }. What the edge meets, in order: [{ what, at, u, v, s: share of the blade, speed, dir, part }]; a board or a shaft ends it. bent: a curved blade reaches round the side.
  // touching: it is still in one of the parts it has wounded
  sweeps(o, sweep, bent = false) {
    const m = this.man, L = m.gear.weapon.length, E = Math.max(EDGE, 1 - HEAD / L), a = this.was[0], b = this.now[0], n = Math.min(MOST, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / STEP))), out = [], plate = o.modeL === 1 ? o.body.plate : null, side = bent ? BEND : 1.02, top = bent ? BEND : 1.02, wide = m.fork ? FORK : 0; sweep.touching = false;
    if (plate) { o.toDir(plate.n, N); o.toDir(plate.ac, U); o.toDir(plate.up, W); } PARTS_OF_BODY.forEach(([, p, q], i) => { ends(o, p, q); BONES[i][0].set(A); BONES[i][1].set(B); });
    for (let j = 1; j <= n; j++) {
      const u = j / n; let l = 0; for (let k = 0; k < 3; k++) { M[k] = this.mid0[k] + (this.mid1[k] - this.mid0[k]) * u; X[k] = this.axis0[k] + (this.axis1[k] - this.axis0[k]) * u; l += X[k] * X[k]; } l = L / Math.sqrt(l || 1); for (let k = 0; k < 3; k++) { X[k] *= l; P0[k] = M[k] + X[k] * E; P1[k] = M[k] + X[k]; } // X: from the fist to the point
      if (plate) { const s = this.pierces(o, plate, side, top); if (s >= 0) { out.push(this.touch(o, { what: 'shield', at: at3(M, P1, s), u: P[1], v: P[2], s, part: -1 })); return out; } }
      if (o.bladeWard && o.modeR && o.modeL===1) {
        const s = this.bladeCrossing(o,E);
        if (s>=0) {
          const h = this.touch(o,{what:'shaft',blade:true,at:at3(M,P1,s),u:0,v:0,s,part:-1});
          if (h.speed>=SLOW) { out.push(h); return out; }
        }
      }
      if (o.modeL === 2 && this.crosses(o)) { out.push(this.touch(o, { what: 'shaft', at: [...P], u: 0, v: 0, s: 0.7, part: -1 })); return out; }
      for (let i = 0; i < PARTS_OF_BODY.length; i++) {
        A.set(BONES[i][0]); B.set(BONES[i][1]); const r = PARTS_OF_BODY[i][3] + 0.012 + wide, c = closest(P0, P1); if (c.d > r) continue; if (sweep.done.includes(i) || out.some((h) => h.part === i)) { if (j === n) sweep.touching = true; continue; }
        const s = E + (1 - E) * c.s, p = at3(P0, P1, c.s), vx = B[0] - A[0], vy = B[1] - A[1], vz = B[2] - A[2], t = clamp(((p[0] - A[0]) * vx + (p[1] - A[1]) * vy + (p[2] - A[2]) * vz) / (vx * vx + vy * vy + vz * vz || 1)), h = this.touch(o, { what: PARTS_OF_BODY[i][0], at: p, u: 0, v: 0, s, part: i }), x = p[0] - A[0] - vx * t, y = p[1] - A[1] - vy * t, z = p[2] - A[2] - vz * t; if (h.speed < SLOW || h.dir[0] * x + h.dir[1] * y + h.dir[2] * z > 0.6 * c.d) continue; // slow, or on its way out
        h.fist = [...M]; h.edge = p; this.skin(h, A[0] + vx * t, A[1] + vy * t, A[2] + vz * t, x, y, z, c.d, PARTS_OF_BODY[i][3], vx, vy, vz); out.push(h); if (j === n) sweep.touching = true;
      }
    } return out;
  }
  // Does the weapon, from the fist M along X, stand through this board? The share of its length at which it does, with the place in P, or -1
  pierces(o, p, side, top) {
    const c = o.shieldC, dx = M[0] - c[0], dy = M[1] - c[1], dz = M[2] - c[2], z0 = dx * N[0] + dy * N[1] + dz * N[2] - p.front, dn = X[0] * N[0] + X[1] * N[1] + X[2] * N[2], u0 = (dx * U[0] + dy * U[1] + dz * U[2]) / p.hw, du = (X[0] * U[0] + X[1] * U[1] + X[2] * U[2]) / p.hw, v0 = (dx * W[0] + dy * W[1] + dz * W[2]) / p.hh, dv = (X[0] * W[0] + X[1] * W[1] + X[2] * W[2]) / p.hh;
    const qa = p.sag * du * du, qb = dn + 2 * p.sag * u0 * du, qc = z0 + p.sag * u0 * u0, is = (s) => { if (!(s >= 0 && s <= 1)) return false; P[1] = u0 + du * s; P[2] = v0 + dv * s; return Math.abs(P[1]) < side && P[2] < top && P[2] > -1.02; }; // z along the blade is a parabola, because the board is curved
    if (Math.abs(qa) < 1e-6) { const s = -qc / (qb || 1e-9); return is(s) ? s : -1; } const D = qb * qb - 4 * qa * qc; if (D < 0) return -1; const w = Math.sqrt(D), s1 = (-qb - w) / (2 * qa), s2 = (-qb + w) / (2 * qa); return is(Math.min(s1, s2)) ? Math.min(s1, s2) : is(Math.max(s1, s2)) ? Math.max(s1, s2) : -1;
  }
  // How far the weapon stands behind the front of this board, in metres of the shortest way out (written to way). 0 when it is before it, or has come round the rim. edge: [across, up] of the place it struck, so that it goes back the way it came and not on over the board
  depth(o, way, edge = null) {
    const p = o.body.plate, m = this.man, w = m.gear.weapon; m.toDir(m.axisNow(T), T); let was = 9, wu = 0, wv = 0, deep = 0, inside = false, cu = 0, cv = 0;
    for (let i = 0; i <= 24; i++) { const s = (w.length * i) / 24; onShield(o, m.mid[0] + T[0] * s, m.mid[1] + T[1] * s, m.mid[2] + T[2] * s, P); if (i && !inside && was > 0 && P[0] <= 0) { const k = was / (was - P[0]); cu = wu + (P[1] - wu) * k; cv = wv + (P[2] - wv) * k; if (Math.abs(cu) > 1 || Math.abs(cv) > 1) return 0; inside = true; } if (inside) deep = Math.max(deep, -P[0]); was = P[0]; wu = P[1]; wv = P[2]; }
    if (!deep) return 0; const sx = Math.sign(edge ? edge[0] : cu) || 1, sy = Math.sign(edge ? edge[1] : cv) || 1, across = (1.02 - cu * sx) * p.hw, along = (1.02 - cv * sy) * p.hh, least = Math.min(deep, across, along); // the shortest way out: back before the front, or off the edge it has struck
    if (least === deep) o.toDir(p.n, way); else { const side = least === across ? sx : sy; o.toDir(least === across ? p.ac : p.up, way); if (side < 0) for (let k = 0; k < 3; k++) way[k] = -way[k]; } return least + 0.006;
  }
  bladeCrossing(o, edge) {
    const length = o.gear.weapon.length;
    o.toDir(o.axisNow(T),T);
    for (let k=0;k<3;k++) {
      A[k] = o.mid[k]+T[k]*.085;
      B[k] = o.mid[k]+T[k]*length;
    }
    const n = closest(P0,P1);
    return n.d<.042 ? edge+(1-edge)*n.s : -1;
  }
  crosses(o) { const w = o.gear?.weapon; if (!w || !o.modeR) return false; o.toDir(o.axisNow(T), T); for (let k = 0; k < 3; k++) { A[k] = o.mid[k] - T[k] * w.back; B[k] = o.mid[k] + T[k] * w.length * 0.9; } const n = closest(M, P1); for (let k = 0; k < 3; k++) P[k] = M[k] + X[k] * n.s; return n.d < 0.6 * SHAFT + WARD * (o.wards ?? 0); }
  // what else belongs to a contact: speed and way of that part of the blade against the other man, and where the blade points
  touch(o, h) {
    const L = this.man.gear.weapon.length * h.s, d = [0, 0, 0]; let l = 0; for (let k = 0; k < 3; k++) { d[k] = (this.mid1[k] - this.mid0[k] + (this.axis1[k] - this.axis0[k]) * L) / this.dt - (k === 0 ? o.vx : k === 2 ? o.vz : 0); l += d[k] * d[k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) d[k] /= l; h.speed = l; h.dir = d; h.axis = [this.axis1[0], this.axis1[1], this.axis1[2]]; return h;
  }
  // the way of the edge over the skin: from where it touches, along its way, round the limb. c: nearest place on the bone, x y z: from there to the blade, v: along the bone
  skin(h, cx, cy, cz, x, y, z, d, r, vx, vy, vz) {
    d = d || 1; const b = Math.hypot(vx, vy, vz) || 1, bx = vx / b, by = vy / b, bz = vz / b, D = h.dir, on = D[0] * bx + D[1] * by + D[2] * bz; let ax = D[0] - bx * on, ay = D[1] - by * on, az = D[2] - bz * on; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; // across the limb
    let nx = x / d, ny = y / d, nz = z / d; const face = -(h.axis[0] * nx + h.axis[1] * ny + h.axis[2] * nz); if (face < 0.2) { nx -= h.axis[0] * (0.2 - face); ny -= h.axis[1] * (0.2 - face); nz -= h.axis[2] * (0.2 - face); } const k = nx * ax + ny * ay + nz * az, nb = nx * bx + ny * by + nz * bz; let fx = nx - ax * k - bx * nb, fy = ny - ay * k - by * nb, fz = nz - az * k - bz * nb; let fl = Math.hypot(fx, fy, fz); if (fl < 0.15) { fx = -h.axis[0]; fy = -h.axis[1]; fz = -h.axis[2]; fl = 1; } fx /= fl; fy /= fl; fz /= fl; // the side of the limb that looks at the striker
    const from = Math.asin(clamp(k, -0.95, 0.2)), to = Math.min(1.1, from + 1.7), slope = clamp(on / Math.max(0.3, al), -0.8, 0.8), path = []; for (let i = 0; i < 5; i++) { const q = from + ((to - from) * i) / 4, u = Math.sin(q) * r, w = Math.cos(q) * r, g = (u - Math.sin(from) * r) * slope; path.push([cx + ax * u + fx * w + bx * g, cy + ay * u + fy * w + by * g, cz + az * u + fz * w + bz * g]); } let len = 0; for (let i = 1; i < 5; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]); h.path = path; h.len = len; h.at = path[0].slice();
  }
  // The whole of the weapon from the fist to this place: does it stand through the board? Then the board has caught it. Board is curved, so the place is worked out and not guessed from the two ends
  board(o, to, side, top) {
    const p = o.body.plate, m = this.man.mid; onShield(o, m[0], m[1], m[2], P); if (P[0] <= -FIST) return null; if (P[0] <= 0) return Math.abs(P[1]) < side && P[2] < top && P[2] > -1.02 ? { what: 'shield', at: [m[0], m[1], m[2]], u: P[1], v: P[2] } : null; // the fist itself lies on the board
    for (let k = 0; k < 3; k++) { M[k] = m[k]; X[k] = to[k] - m[k]; } const s = this.pierces(o, p, side, top); return s < 0 ? null : { what: 'shield', at: at3(m, to, s), u: P[1], v: P[2] };
  }
  // the shaft of a man who holds it with both hands, against this blade
  barred(o) { const w = o.gear?.weapon; if (!w || !o.modeR) return false; o.toDir(o.axisNow(N), N); for (let k = 0; k < 3; k++) { A[k] = o.mid[k] - N[k] * w.back; B[k] = o.mid[k] + N[k] * w.length; } const n = closest(this.man.mid, this.now[0]); for (let k = 0; k < 3; k++) P[k] = this.man.mid[k] + (this.now[0][k] - this.man.mid[k]) * n.s; return n.d < SHAFT + WARD * (o.wards ?? 0); }
}
// Which part of him would this look meet, at the height y above his feet?
export function partAt(o, name, out) { const p = PARTS_OF_BODY.find((q) => q[0] === name); ends(o, p[1], p[2]); for (let i = 0; i < 3; i++) out[i] = (A[i] + B[i]) / 2; return out; }

// Which part does a look from e along (x, y, z) pass? Writes the place to strike at, and returns how far outside of the part the look passes (below 0: through it).
export function lookedAt(o, e, x, y, z, out) {
  let best = 9; for (const [, a, b, r] of PARTS_OF_BODY) { ends(o, a, b); for (let i = 0; i <= 4; i++) { const t = i / 4, px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t, pz = A[2] + (B[2] - A[2]) * t, s = (px - e[0]) * x + (py - e[1]) * y + (pz - e[2]) * z; if (s < 0.2) continue; const ox = e[0] + x * s - px, oy = e[1] + y * s - py, oz = e[2] + z * s - pz, d = Math.hypot(ox, oy, oz), k = Math.min(0.5, (0.5 * r) / (d + 1e-6)); if (d - r < best) { best = d - r; out[0] = px + ox * k; out[1] = py + oy * k; out[2] = pz + oz * k; } } } return best;
}
