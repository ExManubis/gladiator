// How a man goes: his legs and hips always come out of recorded walking. The game says where he is and where he wants to go; ten times a second the
// recording is searched for the moment that goes on best from how his feet stand now to where he is about to go, and it plays from there.
// Three things keep his feet honest: a foot that stands does not move, a foot in the air comes down where the recording and the game agree,
// and the length and the time of a step both give a little when the game wants another speed than was recorded.
import { F, clamp, ease, wrap, qmul, qexp, qdiff, sin, cos, hypot, max, min, abs, sqrt, exp, PI, atan2 } from './turns.js';
import { BONES, AHEAD, FEATURES, SCALE, picture } from './data.js';

const PACE = { slow: 0.84, fast: 1.24 }, SEARCH = 0.1, STILL = 0.12;
const NEXT = F(FEATURES), T0 = F(4), T1 = F(4), V = F(3), W3 = F(3);
class Step { // one foot
  constructor() { Object.assign(this, { on: true, x: 0, z: 0, y: 0, yaw: 0, tip: 0, tx: 0, tz: 0, ty: 0, tyaw: 0, ox: 0, oz: 0, oy: 0, oa: 0, vx: 0, vz: 0, va: 0, t: 0, T: .3, wx: 0, wz: 0, px: 0, pz: 0, dip: 0, dipV: 0, since: 9, lift: 0, near: 0 }); }
}
export class Gait {
  constructor(man, data) { this.m = man; this.D = data; this.f = picture(); this.on = false; this.at = 0; this.set = 'walk'; this.rate = 1; this.long = 1; this.due = 0; this.feet = [new Step(), new Step()]; this.last = F(BONES * 4); this.was = F(BONES * 4); this.lastHip = F(3); this.wasHip = F(3); this.off = F(BONES * 3); this.vel = F(BONES * 3); this.offHip = F(3); this.velHip = F(3); this.lag = F(2); this.asked = F(3); this.go = F(3); this.still = 0; this.half = .11; this.k = man.scaleLeg; }
  // where he will be: the same rule by which update() in hero_moves.js moves him, looked at some steps ahead
  ahead(out) {
    const m = this.m, h = .05, c = cos(m.yaw), s = sin(m.yaw), k = 1 / this.k; let x = 0, z = 0, a = 0, vx = m.vx, vz = m.vz, w = m.turnV, n = 0, t = 0; const S = m.stop, near = S && m.ph - S[2] < .06 ? hypot(S[0] - m.x, S[1] - m.z) : 1e9, turnTo = wrap(m.wantYaw - m.yaw);
    for (let e = 0; e < 3; e++) { const to = AHEAD[e] / 30; while (t < to - 1e-6) { t += h; const g = wrap(turnTo - a), rw = clamp(g * 7, -m.turnRate, m.turnRate); w += clamp(rw - w, -18 * h, 18 * h); a += w * h; let wx = m.wantX, wz = m.wantZ; if (m.along) { const v = hypot(wx, wz), y = m.yaw + a; wx = sin(y) * v; wz = cos(y) * v; } if (hypot(x, z) > near - .04) wx = wz = 0; const ax = wx - vx, az = wz - vz, l = hypot(ax, az) || 1, q = min(1 - exp(-8 * h), (m.accel * h) / l); vx += ax * q; vz += az * q; x += vx * h; z += vz * h; } const o = 11 + e * 3; out[o] = (x * c - z * s) * k; out[o + 1] = (x * s + z * c) * k; out[o + 2] = a; n++; }
    out[8] = (m.vx * c - m.vz * s) * k; out[9] = (m.vx * s + m.vz * c) * k; out[10] = m.turnV; return out;
  }
  // his feet as they are now, in his own frame and in the measure of the recording
  stand(out) { const m = this.m, c = cos(m.yaw), s = sin(m.yaw), k = 1 / this.k; for (let i = 0; i < 2; i++) { const f = this.feet[i], x = f.x - m.x, z = f.z - m.z, u = f.wx - m.vx, v = f.wz - m.vz; out[i * 2] = (x * c - z * s) * k; out[i * 2 + 1] = (x * s + z * c) * k; out[4 + i * 2] = (u * c - v * s) * k; out[5 + i * 2] = (u * s + v * c) * k; } return out; }
  // may he stay as he stands? Feet about as wide as his hips, neither far apart nor crossed nor twisted, and he between them
  stands() {
    if (this.rest) return !this.astray(.13, .5);
    const m = this.m, [l, r] = this.feet, k = this.k, c = cos(m.yaw), s = sin(m.yaw), dx = l.x - r.x, dz = l.z - r.z, wide = (dx * c - dz * s) / k, deep = (dx * s + dz * c) / k, mx = (l.x + r.x) / 2 - m.x, mz = (l.z + r.z) / 2 - m.z, a = wrap(l.yaw - m.yaw), b = wrap(m.yaw - r.yaw);
    return l.on && r.on && wide > .09 && wide < .46 && abs(deep) < .34 && hypot(mx, mz) < .17 * k && a > -.35 && a < .8 && b > -.35 && b < .8;
  }
  // is a foot further from its place in the guard than that, when he stands between his feet?
  astray(far, turned) { const m = this.m, c = cos(m.yaw), s = sin(m.yaw), k = this.k, q = this.rest.foot, d = this.feet.map((p, i) => [p.x - m.x - (q[i * 5] * c + q[i * 5 + 1] * s) * k, p.z - m.z - (-q[i * 5] * s + q[i * 5 + 1] * c) * k]), x = (d[0][0] + d[1][0]) / 2, z = (d[0][1] + d[1][1]) / 2; return hypot(x, z) > .12 * k || hypot(d[0][0] - x, d[0][1] - z) > far * k * .7 || this.feet.some((p, i) => abs(wrap(p.yaw - m.yaw - q[i * 5 + 3])) > turned); }
  start() { // out of standing, or out of any other movement: his feet and his pose go over as they are
    const m = this.m; this.on = true; this.hold = false; this.at = -1; this.due = 0; for (let i = 0; i < 2; i++) { const a = m.feet[i], f = this.feet[i]; f.x = a.x; f.z = a.z; f.y = a.y; f.yaw = a.yaw; f.tip = a.tip; f.on = a.on; f.since = a.since; f.wx = f.wz = 0; f.dip = 0; f.dipV = 0; f.t = 0; f.T = .3; }
    this.lag[0] = this.lag[1] = 0;
  }
  // the difference between the pose he is in and the recording from here on dies away like a spring
  jump(q, hip, dt) { const back = max(dt, 1 / 120); for (let b = 0; b < BONES; b++) { const p = b * 4, r = b * 3; qdiff(this.off, r, this.last, p, q, p); qdiff(V, 0, this.last, p, this.was, p); for (let e = 0; e < 3; e++) this.vel[r + e] = clamp(V[e] / back, -9, 9) * .8 - (this.turning?.[r + e] ?? 0); } for (let e = 0; e < 3; e++) { this.offHip[e] = this.lastHip[e] - hip[e]; this.velHip[e] = clamp((this.lastHip[e] - this.wasHip[e]) / back, -1.5, 1.5) * .8; } }
  settle(q, hip, dt) {
    const y = 1.386 / this.half, e = exp(-y * dt), die = (d, v, i) => { const j = v[i] + d[i] * y; d[i] = e * (d[i] + j * dt); v[i] = e * (v[i] - j * y * dt); };
    for (let b = 0; b < BONES; b++) { const p = b * 4, r = b * 3; die(this.off, this.vel, r); die(this.off, this.vel, r + 1); die(this.off, this.vel, r + 2); qexp(T0, 0, this.off[r], this.off[r + 1], this.off[r + 2]); qmul(T1, 0, T0, 0, q, p); for (let n = 0; n < 4; n++) q[p + n] = T1[n]; }
    for (let i = 0; i < 3; i++) { die(this.offHip, this.velHip, i); hip[i] += this.offHip[i]; }
  }
  // is there anything to do for his legs? A small turn or push is taken standing
  wants() { const m = this.m, v = hypot(m.vx, m.vz), w = hypot(m.wantX, m.wantZ); return w > .1 || v > .14 || abs(wrap(m.wantYaw - m.yaw)) > .3 || abs(m.turnV) > .8; }
  update(dt, pose, hipNow) { // pose, hipNow: the turns and hips he showed last, needed when he begins. 
    const m = this.m, D = this.D, f = this.f, k = this.k; if (!this.on) { this.start(); this.last.set(pose.subarray(0, BONES * 4)); this.was.set(this.last); this.lastHip.set(hipNow); this.wasHip.set(hipNow); }
    const c = cos(m.yaw), s = sin(m.yaw), gx = (m.vx * c - m.vz * s) / k, gz = (m.vx * s + m.vz * c) / k, v = hypot(gx, gz);
    // ---- the clock
    let fresh = false; if (this.at >= 0) this.at += dt * D.fps * this.rate; this.due -= dt;
    const y0 = wrap(m.wantYaw - m.yaw), sharp = hypot(m.wantX - this.asked[0], m.wantZ - this.asked[1]) > .3 || abs(wrap(m.wantYaw - this.asked[2])) > .35, take = this.at >= 0 ? D.takes[this.id] : null, over = !take || take.set !== this.set || this.at > take.at + take.n - 12;
    // he stands: feet stay where they are, the rest is a recording of a man who waits
    if (!this.wants() && v < STILL) {
      const t = D.take_(this.set, '_ID'); if (this.hold ? this.at > t.at + t.n - 8 : this.feet[0].on || this.feet[1].on) { this.half = this.hold ? .5 : .24; this.hold = true; this.at = t.at + 4 + (this.hold ? 0 : (m.ph * 97) % (t.n * .6)); this.id = t.id; fresh = true; }
      this.mend = this.hold && this.feet[0].on && this.feet[1].on && min(this.feet[0].since, this.feet[1].since) > (this.rest && (m.act || this.astray(.4, 9)) ? .02 : .1) && !this.stands();
    } else if (this.hold) { this.hold = false; this.due = 0; this.half = .13; } else if (this.half > .11) this.half = max(.11, this.half - dt * .3);
    if (!this.hold && (over || sharp || this.due <= 0)) {
      this.due = SEARCH; this.asked[0] = m.wantX; this.asked[1] = m.wantZ; this.asked[2] = m.wantYaw; this.ahead(NEXT); this.stand(NEXT); for (let i = 0; i < FEATURES; i++) NEXT[i] /= SCALE[i];
      const here = over || (take && take.name.endsWith('_ID')) ? -1 : Math.round(this.at), to = D.find(this.set, NEXT, here, .42); if (to !== here) { this.at = to; this.id = D.take[to]; fresh = true; this.jumps = (this.jumps ?? 0) + 1; }
    }
    D.sample(this.at, f);
    if (this.rest) { // behind his shield he waits as the clip of his guard has it, and moves about as low as he waits
      if (this.hold) { f.q.set(this.rest.q.subarray(0, BONES * 4)); f.hip.set(this.rest.hip); f.foot.set(this.rest.foot); f.on = 3; f.go.fill(0); } else f.hip[1] += min(0, this.rest.hip[1] - 1.05 * D.leg) * .35;
    }
    // ---- how fast it runs and how long the steps are: as recorded where that is right; else first the time gives, then the length.
    // Sideways he takes quick short steps: long ones would pull him down into a straddle
    { const [a, b] = f.go, r = hypot(a, b), along = r > .12 && v > .12 ? (a * gx + b * gz) / (r * v) : 0, q = along > .5 ? v / r : 1, side = v > .1 ? max(0, abs(gx) / v - .35) / .65 : 0, brisk = min(1, v / 1.2) * side, rate = clamp(sqrt(q) * (q > 1.3 ? q / 1.3 : 1) ** .5 * (1 + .3 * brisk), PACE.slow, PACE.fast + .5 * brisk), e = 1 - exp(-dt * 9); this.rate += (rate - this.rate) * e; this.long += (clamp(q / this.rate, .6, 1.7 - .9 * brisk) - this.long) * e; if (v > .1) { this.go[0] += (gx / v - this.go[0]) * e; this.go[1] += (gz / v - this.go[1]) * e; } }
    if (fresh) this.jump(f.q, f.hip, dt); this.settle(f.q, f.hip, dt);
    this.was.set(this.last); this.last.set(f.q); this.wasHip.set(this.lastHip); this.lastHip.set(f.hip);
    this.step(dt, fresh, c, s);
  }
  // one foot goes over to where it belongs when he has come to a stand with his feet too close, too far apart or crossed
  step(dt, fresh, c, s) {
    const m = this.m, D = this.D, k = this.k, f = this.f, at = min(D.n - 1, Math.round(this.at)), ln = hypot(this.go[0], this.go[1]) || 1, ux = this.go[0] / ln, uz = this.go[1] / ln, more = (this.long - 1) * min(1, ln * 1.2); let ex = 0, ez = 0, nw = 0, worst = -1; if (this.mend) { const e = [0, 1].map((i) => { const p = this.feet[i], x = f.foot[i * 5] * k, z = f.foot[i * 5 + 1] * k; return hypot(p.x - m.x - x * c - z * s, p.z - m.z + x * s - z * c) + .15 * abs(wrap(p.yaw - m.yaw - f.foot[i * 5 + 3])); }); worst = e[0] > e[1] ? 0 : 1; this.mend = false; }
    for (let i = 0; i < 2; i++) {
      const p = this.feet[i], j = i * 5, on = !!((f.on >> i) & 1), left = D.swing[i][at] / (D.fps * this.rate); let x = f.foot[j], z = f.foot[j + 1]; const al = (x * ux + z * uz) * more; x = (x + ux * al) * k; z = (z + uz * al) * k;
      const tx = m.x + x * c + z * s, tz = m.z - x * s + z * c, ta = m.yaw + f.foot[j + 3], ty = f.foot[j + 2] * k, sx = p.x, sz = p.z; let tip = f.foot[j + 4];
      const fu = D.footSpeed(at, i, 0) * k * this.rate, fv = D.footSpeed(at, i, 1) * k * this.rate, vx = m.vx + fu * c + fv * s, vz = m.vz - fu * s + fv * c; p.tx = tx; p.tz = tz;
      if (p.on) {
        p.since += dt; const dx = p.x - tx, dz = p.z - tz, far = hypot(dx, dz), turned = wrap(p.yaw - ta);
        if (i === worst || (!this.hold && (!on || far > .24 * k || abs(turned) > .75))) { // it goes, because it goes in the recording, or because it was left behind
          p.on = false; p.near = 0; p.t = 0; p.soon = i === worst || on ? 0 : .12 + .3 * far; p.T = i === worst ? (this.rest ? (m.act ? .19 : .24) : .34) : on ? .24 : max(.12 + .3 * far, left); p.lift = on ? 1 : 0; p.ox = dx; p.oz = dz; p.oy = 0; p.oa = turned; p.vx = -vx * (on ? 1 : 0); p.vz = -vz * (on ? 1 : 0); p.va = 0;
        } else { ex += dx; ez += dz; nw++; }
      } else if (fresh) { p.ox = p.x - tx; p.oz = p.z - tz; p.oy = p.y - ty; p.oa = wrap(p.yaw - ta); p.vx = p.wx - vx; p.vz = p.wz - vz; p.va = 0; p.soon = .1 + .3 * hypot(p.ox, p.oz); if (!on) p.T = max(p.soon, left); else if (this.hold) { p.T = clamp(.13 + .55 * hypot(p.ox, p.oz), .15, .36); p.lift = p.y < .03 ? .7 : 0; } else p.T = p.lands ? max(.03, p.T - p.t) : .16; p.t = 0; p.lands = on; }
      if (!p.on) {
        p.t += dt; if (!on && !p.lift) { const T = max(p.soon ?? 0, p.t + .02, p.t + left); if (T < p.T + .12) p.T = max(p.t + .01, p.T + (T - p.T) * .35); /* else the recording is already at the step after this one */ }; const u = clamp(p.t / p.T), a = (1 + 2 * u) * (1 - u) ** 2, b = p.t * (1 - u) ** 2, up = p.lift * .055 * k * sin(PI * u) ** 1.5;
        p.x = tx + p.ox * a + p.vx * b; p.z = tz + p.oz * a + p.vz * b; if (p.near) { const l = hypot(p.x - m.x, p.z - m.z) || 1, n = min(p.near, l * .4) / l; p.x -= (p.x - m.x) * n; p.z -= (p.z - m.z) * n; } /* the leg is too short to reach that far */ p.yaw = ta + p.oa * a; p.y = max(0, ty + p.oy * a + up); if (p.lift) tip = max(tip, .35 * sin(PI * u) * (1 - u));
        if (on && (u >= 1 || (p.y < .004 && !p.lift && hypot(p.ox * a, p.oz * a) < .02))) { p.on = true; p.y = 0; p.since = 0; p.lift = 0; m.emit?.('step', p.x, p.z, p.yaw, .4); } else { const w = ease(u); ex += (p.x - tx) * .5 * (1 - w); ez += (p.z - tz) * .5 * (1 - w); nw += .5 * (1 - w); }
      }
      // the pitch of the sole follows the recording; after a jump the difference dies away
      if (fresh) { p.dip = p.tip - tip; p.dipV = 0; } { const y = 26, e = exp(-y * dt), q = p.dipV + p.dip * y; p.dip = e * (p.dip + q * dt); p.dipV = e * (p.dipV - q * y * dt); } p.tip = tip + p.dip; if (dt > 0) { p.wx = (p.x - sx) / dt; p.wz = (p.z - sz) / dt; }
      const o = m.feet[i]; o.x = p.x; o.z = p.z; o.y = p.y; o.yaw = p.yaw; o.tip = p.tip; o.on = p.on; o.since = p.since; o.plan = false; o.clip = null; o.turnStep = false; o.piv = 0; o.tipV = 0; o.ex = 0;
    }
    // feet that stand a little off carry the hips with them, half of the way
    const e = 1 - exp(-dt * (this.hold ? 7 : 14)), w = nw ? (this.hold ? 1 : .62) / nw : 0, most = this.hold ? .3 : .12; let lx = clamp(ex * w, -most, most), lz = clamp(ez * w, -most, most); this.lag[0] += (lx - this.lag[0]) * e; this.lag[1] += (lz - this.lag[1]) * e;
  }
}
