// The net of the retiarius: about 3 m across, lead weights round its edge, a cord from its middle to his right wrist.
// Class Net is pure arithmetic (node can run it): a disc of points that hangs from his fist, flies, falls, drapes over a man, is dragged home by the cord.
// netMesh() at the end draws one. Games.update calls net.update(dt); a fight gives the orders:
//   net.cast(man, target, { off: [x, z] }) with man.play('netCast'): it leaves the hand at the hit of that move. target: a man, or [x, z] on the sand
//   net.state  'held' in his hand | 'swing' about to go | 'fly' | 'on' somebody | 'lies' on the sand | 'haul' | 'gather' | 'dropped'
//   net.on(man)  he is under it now     net.tear(dx, dz)  he throws it off     net.haul()  with man.play('netHaul'), again and again until 'held'     net.take()  back in his hand at once
// Grades: a net and its weights R (the type's name, later pictures); the cord by which he draws it back after a miss R; how it was folded, held and looked in the air S.
import { BONE } from './arena_man.js';
const { sin, cos, hypot, min, max, sqrt, PI } = Math, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
export const RADIUS = 1.5, RINGS = 12, SECTORS = 48, POINTS = 1 + RINGS * SECTORS, CORD = 18, LINE = 4.6; // LINE: S  length of the cord, metres
const STEP = 1 / 120, GAP = RADIUS / RINGS, FLIGHT = 0.46, FOLD = 0.7, THICK = 0.03; // FLIGHT: S  seconds in the air. FOLD: metres of net taken up in the loop at the fist
const LIMBS = [['spine_03', 'pelvis', 0.2], ['head', 'neck_01', 0.17], ['upperarm_l', 'lowerarm_l', 0.075], ['lowerarm_l', 'hand_l', 0.06], ['upperarm_r', 'lowerarm_r', 0.08], ['lowerarm_r', 'hand_r', 0.07], ['thigh_l', 'calf_l', 0.1], ['calf_l', 'foot_l', 0.075], ['thigh_r', 'calf_r', 0.1], ['calf_r', 'foot_r', 0.075]].map(([a, b, r]) => [BONE[a], BONE[b], r]);
// his own trunk and legs, which the net in his fist hangs against: [bone, bone, half thickness of the flesh and what he wears on it]
const OWN = [['pelvis', 'spine_03', 0.165], ['thigh_l', 'calf_l', 0.105], ['calf_l', 'foot_l', 0.08], ['thigh_r', 'calf_r', 0.105], ['calf_r', 'foot_r', 0.08]].map(([a, b, r]) => [BONE[a], BONE[b], r]), CAPS = new Float64Array(OWN.length * 7);
// puts a point outside of them, more: so far that the whole bundle has room
const clear = (P, o, more) => { for (let c = 0; c < CAPS.length; c += 7) { const x = CAPS[c + 3], y = CAPS[c + 4], z = CAPS[c + 5], r = CAPS[c + 6] + more, X = P[o] - CAPS[c], Y = P[o + 1] - CAPS[c + 1], Z = P[o + 2] - CAPS[c + 2], t = clamp((X * x + Y * y + Z * z) / (x * x + y * y + z * z)), a = X - x * t, b = Y - y * t, e = Z - z * t, d2 = a * a + b * b + e * e; if (d2 >= r * r || d2 < 1e-9) continue; const k = r / sqrt(d2) - 1; P[o] += a * k; P[o + 1] += b * k; P[o + 2] += e * k; } };
// ---- ties between neighbours: cords pull, they do not push
const TIE = [], REST = []; for (let j = 1; j <= RINGS; j++) for (let i = 0; i < SECTORS; i++) { const p = 1 + (j - 1) * SECTORS + i; if (j > 1 || i % 4 === 0) { TIE.push(j > 1 ? p - SECTORS : 0, p); REST.push(GAP); } TIE.push(p, 1 + (j - 1) * SECTORS + ((i + 1) % SECTORS)); REST.push(((2 * PI * j * GAP) / SECTORS) * 1.02); }
const V = new Float64Array(3), W = new Float64Array(3), Q = new Float64Array(3);

export class Net {
  constructor(man, seed = 1) {
    this.man = man; this.P = new Float64Array(POINTS * 3); this.O = new Float64Array(POINTS * 3); this.C = new Float64Array(CORD * 3); this.D = new Float64Array(CORD * 3); this.A = new Float64Array(3); this.bob = new Float64Array(6); this.caps = new Float64Array(LIMBS.length * 12); this.version = 0; this.odd = Float64Array.from({ length: SECTORS }, () => { seed = (seed * 16807 + 11) % 2147483647; return seed / 2147483647; }); this.ready = false; this.go('held');
  }
  go(state) { this.state = state; this.t = 0; }
  // ---- orders
  cast(man, target, { off = [0, 0], open = 1 } = {}) { this.man = man; this.target = target; this.off = off; this.open = open; this.go('swing'); }
  haul() { if (this.state === 'lies' || this.state === 'on') { this.go('haul'); this.fist(1, V); this.reel = max(0.4, hypot(this.P[0] - V[0], this.P[1] - V[1], this.P[2] - V[2])); } }
  tear(dx = 1, dz = 0) { if (this.state !== 'on') return; const l = hypot(dx, dz) || 1, t = this.target; dx /= l; dz /= l; for (let i = 0; i < POINTS; i++) { const o = i * 3, h = clamp((this.P[o + 1] - t.y) / 1.5); this.O[o] = this.P[o] - dx * (1.6 + 3.0 * h) * STEP; this.O[o + 1] = this.P[o + 1] - (0.7 + 1.5 * h) * STEP; this.O[o + 2] = this.P[o + 2] - dz * (1.6 + 3.0 * h) * STEP; } this.free = 0.4; this.go('lies'); }
  take() { this.go('held'); this.ready = false; }
  on(man) { return this.state === 'on' && this.target === man; }
  // ---- places
  fist(s, out) { const m = this.man, B = m.body; if (B.hand) { const h = B.hand(s); return m.toWorld(h[0], h[1], h[2], out); } return m.world(s ? BONE.hand_r : BONE.hand_l, null, out); }
  // gathered in folds below a place: the middle is taken up in a loop, the edge with its weights hangs lowest
  hang(ax, ay, az, dx, dy, dz, out, k = 1) {
    const l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const c = cos(this.man.yaw), s = sin(this.man.yaw); let ux = c, uz = -s, d = ux * dx + uz * dz, uy = -dy * d; ux -= dx * d; uz -= dz * d; const n = hypot(ux, uy, uz) || 1; ux /= n; uy /= n; uz /= n; const wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux;
    const put = (o, x, z, y) => { const X = ax + ux * x + wx * z + dx * y, Y = ay + uy * x + wy * z + dy * y, Z = az + uz * x + wz * z + dz * y; out[o] += (X - out[o]) * k; out[o + 1] += (max(Y, this.man.y + 0.02) - out[o + 1]) * k; out[o + 2] += (Z - out[o + 2]) * k; }; put(0, 0.01, 0.02, -0.035);
    for (let j = 1; j <= RINGS; j++) { const r = j * GAP, loop = r < FOLD, u = loop ? r / FOLD : (r - FOLD) / (RADIUS - FOLD), y = loop ? 0.17 * sin(PI * u) ** 0.8 * 1.6 : u * (RADIUS - FOLD) * 0.93, fat = loop ? 0.018 + 0.045 * sin(PI * u) : 0.022 + 0.105 * u ** 0.62; for (let i = 0; i < SECTORS; i++) { const a = (i / SECTORS) * 2 * PI, q = this.odd[i], e = [0, 1, 0, -1][i & 3] + 0.5 * sin(5 * a + 2), f = fat * (1 + (0.42 + 0.2 * q) * e * (loop ? 0.6 : 0.5 + 0.5 * u) + 0.22 * sin(3 * a + 1) * u), tw = 0.5 * u + 0.25 * sin(2 * a) * u; put((1 + (j - 1) * SECTORS + i) * 3, cos(a + tw) * f * 1.1 + (loop ? -0.05 * sin(PI * u) : 0.02 * sin(u * 3)), sin(a + tw) * f * 0.85 + (loop ? 0.035 * sin(PI * u) : 0), y * (1 + (loop ? 0.1 : 0.09 * u) * sin(a * 2 + q * 1.5) + (loop ? 0 : 0.05 * (q - 0.5) * u))); } }
  }
  // ---- time
  update(dt) {
    const m = this.man; if (!m.shown) { this.ready = false; if (this.state !== 'held') this.go('held'); return; } if (!(dt > 0)) return;
    if (m.net && this.state !== 'dropped' && this.state !== 'lies' && this.state !== 'on') { this.go('dropped'); this.O.set(this.P); this.calm = 0; } else if (!m.net && this.state === 'dropped') this.take(); else if (m.net && this.state === 'lies') this.state = 'dropped';
    dt = min(dt, 0.05); this.t += dt; const s = this.state, act = m.act?.name; if (s === 'swing') { const at = m.act?.name === 'netCast' ? m.t : this.t * 1, hit = m.act?.name === 'netCast' ? m.act.hit : 0.66; if (at >= hit) this.leave(); else if (this.t > 2.5) this.take(); }
    if (this.state === 'held' || this.state === 'swing') this.carried(dt);
    else if (this.state === 'gather') { this.pendulum(dt, 0); const k = ease(this.t / 0.55), q = this.from; for (let i = 0; i < this.P.length; i++) this.P[i] = q[i]; const A = this.A, b = this.bob; this.hang(A[0], A[1], A[2], b[0] - A[0], b[1] - A[1], b[2] - A[2], this.P, k); this.O.set(this.P); this.version++; if (this.t >= 0.55) this.go('held'); }
    else { if (this.state === 'haul') { const pull = act === 'netHaul' ? PULLS(m.t) : 0; this.reel = max(0.12, this.reel - 3.1 * pull * dt); } if ((this.calm ?? 0) < 0.5) { let n = 0; this.rest = (this.rest ?? 0) + dt; this.body(dt); for (; this.rest >= STEP && n < 6; this.rest -= STEP, n++) this.step(); if (n === 6) this.rest = 0; this.version++; }
      if (this.state === 'haul') { this.calm = 0; this.fist(1, V); if (hypot(this.P[0] - V[0], this.P[1] - V[1], this.P[2] - V[2]) < 0.6 && this.reel < 0.6) { this.from = this.P.slice(); this.go('gather'); } } }
    this.cord(dt);
  }
  pendulum(dt, right) { // a weight on a string below the fist gives the direction in which the net hangs
    const A = this.A, b = this.bob, L = 0.5; this.fist(0, A); if (right > 0) { this.fist(1, W); for (let i = 0; i < 3; i++) A[i] = mix(A[i], W[i], right); } if (!this.ready) { this.ready = true; for (let i = 0; i < 3; i++) b[i] = b[i + 3] = A[i] - (i === 1 ? L : 0); }
    const n = max(1, Math.round(dt / STEP)), h = dt / n; for (let k = 0; k < n; k++) { const d = Math.exp(-h * 3.2); for (let i = 0; i < 3; i++) { const v = (b[i] - b[i + 3]) * d; b[i + 3] = b[i]; b[i] += v - (i === 1 ? 9.8 * h * h : 0); } const x = b[0] - A[0], y = b[1] - A[1], z = b[2] - A[2], l = L / (hypot(x, y, z) || 1); b[0] = A[0] + x * l; b[1] = A[1] + y * l; b[2] = A[2] + z * l; if (b[1] > A[1] + 0.2) b[1] = A[1] + 0.2; }
  }
  own() { OWN.forEach(([a, b, r], i) => { const c = i * 7; this.man.world(a, null, V); this.man.world(b, null, W); for (let j = 0; j < 3; j++) { CAPS[c + j] = V[j]; CAPS[c + 3 + j] = W[j] - V[j]; } CAPS[c + 6] = r; }); }
  carried(dt) { const go = this.state === 'swing' ? ease((this.man.act?.name === 'netCast' ? this.man.t : this.t) / 0.28) : 0; this.pendulum(dt, go); const A = this.A, b = this.bob; this.own(); for (let i = 0; i < 3; i++) Q[i] = b[i]; clear(Q, 0, 0.07); this.hang(A[0], A[1], A[2], Q[0] - A[0], Q[1] - A[1], Q[2] - A[2], this.P); for (let i = 0; i < this.P.length; i += 3) { clear(this.P, i, 0); this.P[i + 1] = max(this.P[i + 1], this.man.y + 0.012); } this.O.set(this.P); this.version++; }
  leave() { const T = this.target, p = this.from3 = [this.P[0], this.P[1], this.P[2]], man = T.head, x = (man ? T.x : T[0]) + this.off[0], z = (man ? T.z : T[1]) + this.off[1], dx = x - p[0], dz = z - p[2], l = hypot(dx, dz) || 1; this.on3 = man && hypot(...this.off) < 0.6; this.to3 = [x, this.man.y + (this.on3 ? 1.72 : 0.25), z]; this.dir = [dx / l, dz / l]; this.air = 0; this.rest = 0; this.calm = 0; this.free = 0; this.go('fly'); this.follow = this.on3 ? T : null; }
  // the limbs and the shield of the man it falls on, with their speed
  body(dt) { const T = this.target; if (!T?.world || !T.shown) { this.solid = false; return; } const c = this.caps, was = this.solid; let o = 0; for (const [a, b] of LIMBS) { for (const e of [a, b]) { T.world(e, null, V); if (e === BONE.head) V[1] += 0.11; for (let i = 0; i < 3; i++) { c[o + 3 + i] = was ? clamp((V[i] - c[o + i]) / dt, -6, 6) : 0; c[o + i] = V[i]; } o += 6; } } this.solid = true; const p = T.modeL === 1 ? T.body.plate : null; this.plate = p; if (p) { const q = (this.pl ??= { n: new Float64Array(3), u: new Float64Array(3), v: new Float64Array(3) }); T.toDir(p.n, q.n); T.toDir(p.ac, q.u); T.toDir(p.up, q.v); } }
  step() {
    const { P, O } = this, h = STEP, g = 9.8 * h * h, y0 = this.man.y + 0.012; const drag = this.state === 'haul'; let fly = this.state === 'fly', fast = 0; if (fly) { this.air += h; if (this.air > FLIGHT) { fly = false; this.settling = 0; this.go(this.on3 ? 'on' : 'lies'); } }
    const e = fly ? this.air / FLIGHT : 1, f = this.from3, t = this.to3;
    if (fly && this.follow) { t[0] += (this.follow.head[0] + this.off[0] - t[0]) * 0.05; t[2] += (this.follow.head[2] + this.off[1] - t[2]) * 0.05; }
    for (let i = 0; i < POINTS; i++) { const o = i * 3, rim = i > POINTS - 1 - SECTORS, k = drag ? 0.965 : rim ? 0.9985 : 0.991; for (let a = 0; a < 3; a++) { const v = clamp((P[o + a] - O[o + a]) * k, -0.09, 0.09); O[o + a] = P[o + a]; P[o + a] += v - (a === 1 ? g : 0); } }
    if (fly) { // in the air it follows the throw: it goes over in an arc, opens by its turn, and tips from upright to level
      const up = 0.5 * (this.on3 ? 1 : 0.8), cx = mix(f[0], t[0], e), cz = mix(f[2], t[2], e), cy = mix(f[1], t[1], e) + 4 * up * e * (1 - e) * 0.8, open = ease(e * 1.25) * this.open, tip = (0.25 + 1.32 * ease(e * 1.1)), [dx, dz] = this.dir, fx = dx * sin(tip), fy = cos(tip), fz = dz * sin(tip), sx = dz, sz = -dx, turn = 1.1 * e, k = (0.03 + 0.27 * ease(e * 3.2)) * (1 - 0.65 * ease((e - 0.6) / 0.4)), shut = 1 - open;
      for (let i = 0; i < POINTS; i++) { const j = i ? Math.floor((i - 1) / SECTORS) + 1 : 0, q = i ? (i - 1) % SECTORS : 0, a = (q / SECTORS) * 2 * PI + turn, w = j / RINGS, fold = shut * 0.35 * sin(8 * a + 6 * this.odd[q]), r = j * GAP * (0.2 + 0.78 * open) * (0.92 + 0.1 * this.odd[q] + 0.06 * sin(3 * a + 1) + fold), x = cos(a) * r, z = sin(a) * r, sag = 0.30 * open * (1 - w * w) - 0.65 * shut * w * (0.85 + 0.3 * this.odd[q]) + open * w * w * (0.10 * sin(3 * a + 5 * e) + 0.06 * sin(7 * a - 9 * e)), o = i * 3, X = cx + sx * x + fx * z - dx * sag * cos(tip), Y = cy + fy * z + sag * sin(tip), Z = cz + sz * x + fz * z - dz * sag * cos(tip); P[o] += (X - P[o]) * k; P[o + 1] += (Y - P[o + 1]) * k; P[o + 2] += (Z - P[o + 2]) * k; }
    }
    if (this.state === 'on' && this.solid && this.t > 0.3) { // it hangs caught on brim, ridge and shoulders until he throws it off
      const T = this.target, H = T.head, s = sin(T.yaw), c = cos(T.yaw); if (!this.snag) { this.snag = []; for (let i = 0; i < POINTS; i++) { const o = i * 3, x = P[o] - H[0], y = P[o + 1] - H[1], z = P[o + 2] - H[2]; if (hypot(x, z) < 0.42 && y > -0.5) this.snag.push([o, x * c - z * s, y, x * s + z * c]); } }
      for (const [o, x, y, z] of this.snag) { const X = H[0] + x * c + z * s - P[o], Y = H[1] + y - P[o + 1], Z = H[2] - x * s + z * c - P[o + 2]; P[o] += X * 0.5; P[o + 1] += Y * 0.5; P[o + 2] += Z * 0.5; O[o] += X * 0.45; O[o + 1] += Y * 0.45; O[o + 2] += Z * 0.45; } } else if (this.state !== 'on') this.snag = null;
    if (this.free > 0) this.free -= h; const hold = this.state === 'haul' || this.state === 'lies' || this.state === 'on'; let R = null; if (hold && !this.man.net) { R = V; this.fist(1, R); } const reach = this.state === 'haul' ? this.reel : LINE;
    for (let n = 0; n < (fly ? 2 : 6); n++) {
      if (R) { const x = P[0] - R[0], y = P[1] - R[1], z = P[2] - R[2], l = hypot(x, y, z); if (l > reach) { const k = reach / l; P[0] = R[0] + x * k; P[1] = R[1] + y * k; P[2] = R[2] + z * k; } }
      const lead = this.state === 'haul' ? 0.12 : 1; for (let k = 0, q = 0; k < REST.length; k++, q += 2) { const a = TIE[q] * 3, b = TIE[q + 1] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d2 = x * x + y * y + z * z, r = REST[k]; if (d2 <= r * r) continue; const d = sqrt(d2), rim = TIE[q + 1] > POINTS - 1 - SECTORS && TIE[q] <= POINTS - 1 - SECTORS, wa = TIE[q] === 0 ? lead * 0.5 : rim ? 0.75 : 0.5, wb = 1 - wa, c = (d - r) / d; P[a] += x * c * wa; P[a + 1] += y * c * wa; P[a + 2] += z * c * wa; P[b] -= x * c * wb; P[b + 1] -= y * c * wb; P[b + 2] -= z * c * wb; }
      if (this.solid && !(this.free > 0)) this.touch(h, n);
    }
    for (let i = 0; i < POINTS; i++) { const o = i * 3; if (P[o + 1] < y0) { P[o + 1] = y0; const k = this.state === 'haul' ? 0.25 : this.state === 'on' ? 0.15 : 0.6; O[o] += (P[o] - O[o]) * k; O[o + 2] += (P[o + 2] - O[o + 2]) * k; O[o + 1] = y0; } const v = Math.abs(P[o] - O[o]) + Math.abs(P[o + 1] - O[o + 1]) + Math.abs(P[o + 2] - O[o + 2]); if (v > fast) fast = v; }
    if (this.state === 'lies' || this.state === 'dropped') this.calm = fast < 0.0016 ? (this.calm ?? 0) + h : this.t > 5 ? 1 : 0; else this.calm = 0;
  }
  // off the skin and off the wood; it clings a little and goes along with them
  touch(h) {
    const { P, O, caps: c, pl } = this, T = this.target, p = this.plate, S = T.shieldC, x0 = T.x, z0 = T.z;
    for (let i = 0; i < POINTS; i++) { const o = i * 3; let x = P[o], y = P[o + 1], z = P[o + 2]; if ((x - x0) ** 2 + (z - z0) ** 2 > 1.3) continue;
      if (p) { const X = x - S[0], Y = y - S[1], Z = z - S[2], u = X * pl.u[0] + Y * pl.u[1] + Z * pl.u[2], v = X * pl.v[0] + Y * pl.v[1] + Z * pl.v[2]; if (Math.abs(u) < p.hw + 0.02 && Math.abs(v) < p.hh + 0.02) { const q = u / p.hw, d = X * pl.n[0] + Y * pl.n[1] + Z * pl.n[2] - p.front + p.sag * q * q, m = d > -0.05 ? THICK - d : -THICK - 0.03 - d; if (Math.abs(d + 0.01) < 0.08 && (d > -0.05 ? m > 0 : m < 0)) { const X = pl.n[0] * m, Y = pl.n[1] * m, Z = pl.n[2] * m; x += X; y += Y; z += Z; O[o] += X; O[o + 1] += Y; O[o + 2] += Z; O[o] += (x - O[o]) * 0.5; O[o + 1] += (y - O[o + 1]) * 0.5; O[o + 2] += (z - O[o + 2]) * 0.5; } } }
      for (let k = 0, q = 0; k < LIMBS.length; k++, q += 12) { const bx = c[q + 6] - c[q], by = c[q + 7] - c[q + 1], bz = c[q + 8] - c[q + 2], l = bx * bx + by * by + bz * bz, s = l > 1e-6 ? clamp(((x - c[q]) * bx + (y - c[q + 1]) * by + (z - c[q + 2]) * bz) / l) : 0, X = x - c[q] - bx * s, Y = y - c[q + 1] - by * s, Z = z - c[q + 2] - bz * s, r = LIMBS[k][2] + THICK, d2 = X * X + Y * Y + Z * Z; if (d2 >= r * r || d2 < 1e-8) continue; const d = sqrt(d2), m = r / d - 1; x += X * m; y += Y * m; z += Z * m; O[o] += X * m; O[o + 1] += Y * m; O[o + 2] += Z * m; const F = 0.5; for (let a = 0; a < 3; a++) { const v = mix(c[q + 3 + a], c[q + 9 + a], s) * h, now = a ? (a > 1 ? z : y) : x; O[o + a] += (now - v - O[o + a]) * F; } }
      P[o] = x; P[o + 1] = y; P[o + 2] = z; }
  }
  // the line from the wrist: a few points on a string
  cord(dt) {
    const { C, D, P } = this, held = this.state === 'held' || this.state === 'gather' || this.state === 'swing', n = CORD - 1; this.fist(1, V); if (this.man.net) { for (let i = 0; i < 3; i++) V[i] = this.wrist?.[i] ?? V[i]; V[1] = max(this.man.y + 0.015, V[1] - dt * 2.2); } (this.wrist ??= new Float64Array(3)).set(V); if (held) { const sag = 0.16; for (let i = 0; i <= n; i++) { const s = i / n, o = i * 3; for (let a = 0; a < 3; a++) C[o + a] = mix(V[a], P[a], s) - (a === 1 ? 4 * sag * s * (1 - s) : 0); } D.set(C); return; }
    const y0 = this.man.y + 0.01, d0 = hypot(P[0] - V[0], P[1] - V[1], P[2] - V[2]), len = max(d0 * 1.004, this.state === 'haul' ? this.reel : min(LINE, d0 + 0.5)) / n, m = max(1, min(4, Math.round(dt / STEP))), h = dt / m; for (let k = 0; k < m; k++) { for (let i = 1; i < n; i++) { const o = i * 3; for (let a = 0; a < 3; a++) { const v = (C[o + a] - D[o + a]) * 0.985; D[o + a] = C[o + a]; C[o + a] += v - (a === 1 ? 9.8 * h * h : 0); } } for (let q = 0; q < 12; q++) { for (let a = 0; a < 3; a++) { C[a] = V[a]; C[n * 3 + a] = P[a]; } for (let i = 0; i < n; i++) { const a = i * 3, b = a + 3, x = C[b] - C[a], y = C[b + 1] - C[a + 1], z = C[b + 2] - C[a + 2], d = hypot(x, y, z); if (d <= len) continue; const c = (0.5 * (d - len)) / d; C[a] += x * c; C[a + 1] += y * c; C[a + 2] += z * c; C[b] -= x * c; C[b + 1] -= y * c; C[b + 2] -= z * c; } } for (let i = 1; i < n; i++) { const o = i * 3; if (C[o + 1] < y0) { C[o + 1] = y0; D[o] += (C[o] - D[o]) * 0.6; D[o + 2] += (C[o + 2] - D[o + 2]) * 0.6; } } } for (let a = 0; a < 3; a++) { C[a] = V[a]; C[n * 3 + a] = P[a]; }
  }
}
// when the arm draws in the clip netHaul (moves_react.py): twice
const PULLS = (t) => { const p = t < 0.85 ? t / 0.85 : (t - 0.85) / 0.95; return p > 0.38 && p < 0.92 ? sin(((p - 0.38) / 0.54) * PI) : 0; };

// ---- the picture: the net itself, and in a second mesh the cord round its edge, its weights and the line. mat: { net, cord } materials
// Cast lead sinkers with a pinched waist where the cord is tied.
const LEADS = 24, SIDES = 8;
const sinker = [];
for (const [y,r,shade] of [[.009,0,.12],[.006,.007,.19],[.002,.009,.15],
  [0,.007,.065],[-.004,.009,.12],[-.019,.011,.16],[-.027,.007,.12],[-.029,0,.08]]) {
  for (let i=0;i<SIDES;i++) {
    const a=2*PI*i/SIDES;
    sinker.push([r*cos(a),y,r*sin(a),shade*(1+.1*sin(17*a))]);
  }
}
export function netMesh(THREE, net, mat) {
  const group = new THREE.Group(), g = new THREE.BufferGeometry(), pos = new Float32Array(POINTS * 3), nor = new Float32Array(POINTS * 3), uv = new Float32Array(POINTS * 2), idx = [], at = (j, i) => (j ? 1 + (j - 1) * SECTORS + (i % SECTORS) : 0); for (let j = 0; j <= RINGS; j++) for (let i = 0; i < (j ? SECTORS : 1); i++) { const a = (i / SECTORS) * 2 * PI, o = at(j, i) * 2; uv[o] = cos(a) * j * GAP; uv[o + 1] = sin(a) * j * GAP; } for (let j = 0; j < RINGS; j++) for (let i = 0; i < SECTORS; i++) { if (j) idx.push(at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i), at(j + 1, i + 1), at(j, i + 1)); else idx.push(0, at(1, i), at(1, i + 1)); }
  const dyn = (a, n) => { const b = new THREE.BufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; }; g.setAttribute('position', dyn(pos, 3)); g.setAttribute('normal', dyn(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  const tubes = (SECTORS + CORD) * SIDES, total = tubes + LEADS * sinker.length, p2 = new Float32Array(total * 3), n2 = new Float32Array(total * 3), col = new Float32Array(total * 3), i2 = []; for (let i = 0; i < SECTORS; i++) for (let s = 0; s < SIDES; s++) { const a = i * SIDES + s, b = i * SIDES + ((s + 1) % SIDES), c = ((i + 1) % SECTORS) * SIDES; i2.push(a, b, c + s, b, c + ((s + 1) % SIDES), c + s); } for (let i = 0; i < CORD - 1; i++) for (let s = 0; s < SIDES; s++) { const q = SECTORS * SIDES + i * SIDES, a = q + s, b = q + ((s + 1) % SIDES); i2.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  for (let i=0;i<tubes;i++) {
    const f = .8+.23*cos(i*2.35);
    col.set([.17*f,.112*f,.052*f],3*i);
  }
  for (let k=0;k<LEADS;k++) {
    const start=tubes+k*sinker.length;
    for (let i=0;i<sinker.length;i++) {
      const [x,y,z,shade]=sinker[i], a=start+i, l=hypot(x,y+.01,z);
      col.set([shade*.88,shade*.95,shade],3*a);
      n2.set([x/l,(y+.01)/l,z/l],3*a);
      if (i<SIDES) continue;
      const b = (i+1)%SIDES ? a+1 : a+1-SIDES;
      i2.push(a-SIDES,b-SIDES,a,b-SIDES,b,a);
    }
  }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', dyn(p2, 3)); g2.setAttribute('normal', dyn(n2, 3)); g2.setAttribute('color', new THREE.BufferAttribute(col, 3)); g2.setIndex(i2); g2.boundingSphere = g.boundingSphere;
  const web = new THREE.Mesh(g, mat.net), line = new THREE.Mesh(g2, mat.cord); for (const m of [web, line]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); } web.name = 'net'; line.name = 'net cord'; let seen = -1;
  const ring = (k, x, y, z, tx, ty, tz, r) => { const l = 1 / (hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l; let ax = -tz, ay = 0, az = tx, n = hypot(ax, az); if (n < 0.1) { ax = 1; az = 0; n = 1; } ax /= n; az /= n; const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax; for (let s = 0; s < SIDES; s++) { const a = ((s + 0.5) / SIDES) * 2 * PI, c = cos(a), d = sin(a), o = (k + s) * 3, X = ax * c + bx * d, Y = ay * c + by * d, Z = az * c + bz * d; n2[o] = X; n2[o + 1] = Y; n2[o + 2] = Z; p2[o] = x + X * r; p2[o + 1] = y + Y * r; p2[o + 2] = z + Z * r; } };
  return { group, web, line, draw(far = 0) {
    const P = net.P, C = net.C; if (seen === net.version && net.state !== 'haul' && net.state !== 'lies') return; seen = net.version; const X = P[0], Y = P[1], Z = P[2]; group.position.set(X, Y, Z); for (let i = 0; i < POINTS * 3; i += 3) { pos[i] = P[i] - X; pos[i + 1] = P[i + 1] - Y; pos[i + 2] = P[i + 2] - Z; }
    for (let j = 1; j <= RINGS; j++) for (let i = 0; i < SECTORS; i++) { const o = at(j, i) * 3, a = at(j, i + 1) * 3, b = at(j, i + SECTORS - 1) * 3, c = at(j - 1, i) * 3, d = at(min(RINGS, j + 1), i) * 3, ux = pos[a] - pos[b], uy = pos[a + 1] - pos[b + 1], uz = pos[a + 2] - pos[b + 2], vx = pos[d] - pos[c], vy = pos[d + 1] - pos[c + 1], vz = pos[d + 2] - pos[c + 2]; let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const l = 1 / (hypot(x, y, z) || 1); nor[o] = x * l; nor[o + 1] = y * l; nor[o + 2] = z * l; } nor[1] = 1;
    const thick = 0.0055 + min(0.008, far * 0.0005), e = (i) => at(RINGS, i + SECTORS) * 3; for (let i = 0; i < SECTORS; i++) { const o = e(i), a = e(i + 1), b = e(i - 1); ring(i * SIDES, pos[o], pos[o + 1], pos[o + 2], pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2], thick); } for (let i = 0; i < CORD; i++) { const o = i * 3, a = min(CORD - 1, i + 1) * 3, b = max(0, i - 1) * 3; ring((SECTORS + i) * SIDES, C[o] - X, C[o + 1] - Y, C[o + 2] - Z, C[a] - C[b], C[a + 1] - C[b + 1], C[a + 2] - C[b + 2], thick * 0.95); }
    for (let k=0;k<LEADS;k++) {
      const o=e(k*2), start=tubes+k*sinker.length;
      for (let i=0;i<sinker.length;i++) {
        const w=sinker[i], q=(start+i)*3;
        p2[q]=pos[o]+w[0];
        p2[q+1]=max(pos[o+1]+w[1],net.man.y+.002-Y);
        p2[q+2]=pos[o+2]+w[2];
      }
    }
    for (const a of [g.attributes.position, g.attributes.normal, g2.attributes.position, g2.attributes.normal]) a.needsUpdate = true;
  } };
}
