import { LIFT, LAND, REST, CRACK, timber } from './beam.js';
// The men of the way in (docs/INTRO.md): the attendants and the second referee of the games, borrowed for as long as the intro runs, and the man who waits beside the player.
// One sharpens at the whetstone, then brings the player his helmet; one arms the other man; two open the leaves of the gate. Then they draw back to the walls:
// digressisque in diversum ministris (Pseudo-Quintilian 9, fiction, later than AD 95). Who did which of these things, and how, is a guess (S).
// makeMen(ctx) gives { begin, beat, update, end, ready, hands, holding, tend, pull }.
import { CORE as BONES } from '../hero_moves.js';
import { clamp, ease, wrap, rnd } from '../arena_man.js';
import { GATES } from '../arena_fight.js';

const { sin, cos, hypot, max, min, abs, sqrt, exp, PI, atan2, acos } = Math, RADIAN = PI / 180;
const BONE_AT = Object.fromEntries(BONES.map((b, i) => [b, i])), FLOOR_Y = 0.38;
// ---- places, world, metres. All S. The stand of the helmets, the whetstone and the posts of the gate are those of props.js and set.js
const BLADE = [51.91, 1.55, 0.81, -0.58], STONE_HIGH = 0.525, ASIDE = [51.3, 0.2, 2.3], STAND = [51.94, -1.64], RACK_HIGH = 1.235; // the sword on the block: its shoulder, then the way its point lies; how high; the helmet on its stand, and the hands under its rim, over the floor
const AT_STONE = [51.4, 1.38, 1.62], AT_STAND = [52.02, -1.1], WAITS = [52.02, -0.98]; // the third number: how he is turned on his knee
const HINGE = [44.37, 1.98], LEAF = [1.95, 1.83], BAR_HIGH = 1.34;              // post of a leaf (z to both sides), its length shut and open, height at which it is taken hold of, over the ramp at the posts (the men go up the ramp with it)
const NEAR = { aside: 0.12, late: 0.2, far: 0.86, close: 0.52 };                          // how the man with the helmet stands to the wearer: beside his middle, on the side of the sword (the board is on the other), and before him
const WALL = { bring: [50.9, -1.56], tend: [51.2, 1.56], pull: [46.72, 1.58] }; // where they stand when the pair walks out. pull: z to both sides
const HELM = { wide: 0.167, slim: 0.149, tie: 0.119, under: 0.075, told: 0.025, foot: 0.035 }; // half the way between the palms under the rim, broad or narrow, and under the chin; so far the palms lie below the middle of the helmet, and so far helm.js believes they do; how high they lie over the root of the skull
const HAND = { along: 0.078, out: 0.027 };                                     // from the wrist to the middle of the palm, along the fingers and out of the palm, for a hand of the size that hero_moves.js counts as 1
const FAST = 1.8, FAST_GATE = 2.3, TURNS = 9, QUIET = 0.5;                                                // m/s that a guided hand never passes, and at a leaf that pulls it along; radians a second that it turns; s in which it goes over from the clip to its work and back

// ---- the arms. The clips know nothing of helmets and gates: after the figure is solved, hands with work are led to their place and elbow, forearm and wrist follow within what they can do
const vec = () => new Float64Array(3), GA = vec(), GB = vec(), GC = vec(), GD = vec(), GF = vec(), GN = vec(), GS = vec(), GT = vec(), GW = vec(), GE = vec(), GP = vec(), GR = vec(), QA = new Float64Array(4), QB = new Float64Array(4);
const vset = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; }, vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vcross = (o, a, b) => vset(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const vunit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; }, flatten = (a, n) => { const k = vdot(a, n); a[0] -= n[0] * k; a[1] -= n[1] * k; a[2] -= n[2] * k; return vunit(a); };
const spin = (o, a, n, w) => { const c = cos(w), s = sin(w), k = vdot(a, n) * (1 - c), x = n[1] * a[2] - n[2] * a[1], y = n[2] * a[0] - n[0] * a[2], z = n[0] * a[1] - n[1] * a[0]; return vset(o, a[0] * c + x * s + n[0] * k, a[1] * c + y * s + n[1] * k, a[2] * c + z * s + n[2] * k); }; // a turned about n
const toward = (a, b, most) => { let d = clamp(vdot(a, b), -1, 1); const w = acos(d); if (w <= most) { a.set(b); return; } vcross(GB, a, b); if (hypot(GB[0], GB[1], GB[2]) < 1e-3) vset(GB, a[1], -a[0], 0.01); vunit(GB); spin(GC, a, GB, most); a.set(GC); }; // a turns to b
function turnTo(G, i, m, x, y) { // bone i lies along x (its own side: m) with its upper side to y
  const a0 = m * x[0], a1 = m * x[1], a2 = m * x[2], b0 = y[0], b1 = y[1], b2 = y[2], c0 = a1 * b2 - a2 * b1, c1 = a2 * b0 - a0 * b2, c2 = a0 * b1 - a1 * b0, t = a0 + b1 + c2, p = i * 4; let s;
  if (t > 0) { s = sqrt(t + 1) * 2; G[p + 3] = s / 4; G[p] = (b2 - c1) / s; G[p + 1] = (c0 - a2) / s; G[p + 2] = (a1 - b0) / s; }
  else if (a0 > b1 && a0 > c2) { s = sqrt(1 + a0 - b1 - c2) * 2; G[p + 3] = (b2 - c1) / s; G[p] = s / 4; G[p + 1] = (b0 + a1) / s; G[p + 2] = (c0 + a2) / s; }
  else if (b1 > c2) { s = sqrt(1 + b1 - a0 - c2) * 2; G[p + 3] = (c0 - a2) / s; G[p] = (b0 + a1) / s; G[p + 1] = s / 4; G[p + 2] = (c1 + b2) / s; }
  else { s = sqrt(1 + c2 - a0 - b1) * 2; G[p + 3] = (a1 - b0) / s; G[p] = (c0 + a2) / s; G[p + 1] = (c1 + b2) / s; G[p + 2] = s / 4; }
}
const along = (o, G, i, x, y, z) => { const p = i * 4, a = G[p], b = G[p + 1], c = G[p + 2], w = G[p + 3], u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x); return vset(o, x + w * u + b * t - c * v, y + w * v + c * u - a * t, z + w * t + a * v - b * u); };
const twist = (up, was, axis, k) => { along(GD, was, 0, 0, 1, 0); flatten(GD, axis); for (let j = 0; j < 3; j++) up[j] = up[j] * k + GD[j] * (1 - k); flatten(up, axis); }; // the upper side of a bone, partly still as the clip had it
const premul = (G, i, q) => { const p = i * 4, x = q[0], y = q[1], z = q[2], w = q[3], X = G[p], Y = G[p + 1], Z = G[p + 2], W = G[p + 3]; G[p] = w * X + x * W + y * Z - z * Y; G[p + 1] = w * Y - x * Z + y * W + z * X; G[p + 2] = w * Z + x * Y - y * X + z * W; G[p + 3] = w * W - x * X - y * Y - z * Z; };

const LIMIT = { roll: 80 * RADIAN, wrist: 38 * RADIAN, straight: 0.985 };      // S  a forearm turns so far to either side of thumb up; a wrist bends so far; an arm is never quite straight
class Hand { // one hand of a borrowed man. want, palm, fingers: where the middle of its palm shall be, where it faces, and where its fingers point if they may choose; all in the frame of the man
  constructor(side) { this.s = side; this.m = side ? -1 : 1; this.want = vec(); this.palm = vset(vec(), -this.m, 0, 0); this.fingers = vset(vec(), 0, 0.3, 1); this.at = vec(); this.v = vec(); this.face = vec(); this.world = vec(); this.palmNow = vset(vec(), -this.m, 0, 0); this.fingNow = vset(vec(), 0, 0.3, 1); this.on = false; this.w = 0; this.curl = 0.25; this.curlNow = 0.25; this.out = 0.55; this.sharp = 13; this.fast = FAST; this.first = true; this.miss = 0; this.a = vec(); this.n = vec(); this.off = vec(); this.clipA = vec(); this.clipN = vec(); this.rolled = 0; }
}
class Helper { // a man of the games who works for the intro
  constructor(man, name) {
    this.m = man; this.name = name; this.L = new Hand(0); this.R = new Hand(1); this.hands = [this.L, this.R]; this.goal = { x: man.x, z: man.z, yaw: man.yaw, top: 1.3, vx: 0, vz: 0, back: false }; this.lean = new Float64Array(8); this.base = 'stand'; this.free = false; this.eyes = vec(); this.looks = false; this.busy = false;
    const m = man; m.busy = true; this.was = { x: m.x, y: m.y, z: m.z, yaw: m.yaw, base: m.base, pace: m.pace, modeL: m.modeL, modeR: m.modeR, walks: m.walks, job: m.job, holds: m.holds, palm: m.palm, shown: m.shown, through: m.through, friend: m.friend, nod: m.nod, wary: m.wary, fatigue: m.fatigue, accel: m.accel, turnRate: m.turnRate, look: m.look, pair: m.pair, rest: m.rest, away: m.away, still: m.still, passing: m.passing, lean: m.lean.slice(), names: m.names };
    this.hook = (o, dt) => this.guide(dt); this.run = (dt) => { this.drive(dt); Object.getPrototypeOf(m).update.call(m, dt); }; this.none = () => {};
    m.job = null; m.holds = null; m.palm = false; m.friend = null; m.pair = null; m.through = true; m.nod = 0; m.names = { ...m.names, stand2: ['people/stand2', 'people/walk'] };
    m.update = this.run; m.left = this.none; m.hooks.push(this.hook); // the games go on giving him orders in every step; these come last
  }
  hollow() { const m = this.m; delete m.left; m.left(0); m.left = this.none; m.modeR = 0; } // nothing in his hands
  put(x, z, yaw, games) { const m = this.m; m.base = null; m.setBase(this.base); m.place(x, z, yaw, FLOOR_Y); m.y = games.ground?.(x, z, FLOOR_Y) ?? m.y; Object.assign(this.goal, { x, z, yaw, vx: 0, vz: 0, back: false, carry: false }); for (const h of this.hands) { h.w = 0; h.first = true; h.pin = null; h.on = false; } }
  release() { // everything as it was; where he stands is settled by the caller
    const m = this.m, w = this.was; if (m.update === this.run) delete m.update; if (m.left === this.none) delete m.left; const i = m.hooks.indexOf(this.hook); if (i >= 0) m.hooks.splice(i, 1);
    if (m.modeL !== w.modeL) m.left(w.modeL); m.modeR = w.modeR; m.names = w.names; const alive = w.job && (w.job.pair ? !!w.job.pair.men : true) && (w.job.man ? w.job.man.shown || w.job.man.carried : true); m.job = alive ? w.job : null; m.holds = w.holds?.free?.[0]?.by === m ? w.holds : null;
    for (const k of ['walks', 'palm', 'through', 'nod', 'wary', 'fatigue', 'accel', 'turnRate', 'look', 'pair', 'rest', 'away', 'still', 'passing']) m[k] = w[k]; m.busy = false; m.friend = null; m.lean.set(w.lean); m.pace = 1; m.setBase(w.base, 0.5); m.wantX = m.wantZ = 0;
  }
  // ---- orders for the body, in every step of the games
  drive(dt) {
    const m = this.m, g = this.goal, dx = g.x - m.x, dz = g.z - m.z, d = hypot(dx, dz), far = d > (this.walks ? 0.42 : 1.3) && !g.back; this.walks = far; m.wary = .2 + .55 * (this.effort ?? 0); m.setBase(this.base, 0.5); m.nod = this.nod ?? 0; this.busy = d > 0.06 || m.speedNow > 0.12;
    if (this.returnTime != null) {
      // The outside carrier has the long way back. Step off sideways
      // while turning, then walk through, braking into the gate stance.
      const yaw = atan2(dx, dz), end = ease((.72 - d) / .55);
      const turn = abs(wrap(yaw - m.yaw));
      const speed = min(g.top, sqrt(12 * d), d / max(.17, this.returnTime - .38));
      const v = d < .04 ? 0 : speed * (1 - .6 * ease((turn - .48) / 1.13));
      m.walks = d > .34 && turn < .94;
      m.accel = 8;
      m.turnRate = 4.55;
      m.wantYaw = yaw + wrap(g.yaw - yaw) * end;
      m.wantX = v * sin(yaw);
      m.wantZ = v * cos(yaw);
      m.stop = this.halt(g.x, g.z);
    } else if (far) { m.walks = true; m.accel = 4.5; m.turnRate = 3.6; const yaw = atan2(dx, dz), k = clamp(1.2 - abs(wrap(yaw - m.yaw)) * 0.9), v = min(g.top, 0.35 + d * 1.25) * k; m.wantYaw = yaw; m.wantX = sin(m.yaw) * v; m.wantZ = cos(m.yaw) * v; }
    else { m.walks = false; m.turnRate = 3.0; const top = min(g.top, g.carry ? 2.65 : this.atGate ? 1.85 : this.hurry ? 1.6 : 1.15); m.accel = g.carry ? 8 : this.atGate ? 7 : 5; if (d < 0.035 && hypot(g.vx, g.vz) < 0.05) { m.wantX = m.wantZ = 0; m.stop = this.halt(g.x, g.z); } else { const follow = g.carry ? 4.6 : 2.6; let x = g.vx + dx * follow, z = g.vz + dz * follow; const l = hypot(x, z); if (l > top) { x *= top / l; z *= top / l; } m.wantX = x; m.wantZ = z; if (!g.back) m.stop = this.halt(g.x, g.z); } m.wantYaw = g.yaw; }
    for (let i = 0; i < 8; i++) m.lean[i] = this.lean[i]; if (this.looks) m.watch(this.eyes[0], this.eyes[1], this.eyes[2]); else m.look = null;
  }
  halt(x, z) { const s = (this.stopAt ??= [0, 0, 0]); s[0] = x; s[1] = z; s[2] = this.m.ph; return s; }
  go(x, z, yaw, top = 1.3) { const g = this.goal; g.x = x; g.z = z; g.yaw = yaw; g.top = top; g.vx = g.vz = 0; g.back = false; }
  bend(hipUp, hipOn, pelvis, spine, turn = 0) { const l = this.lean; l[1] = hipUp; l[2] = hipOn; l[3] = pelvis; l[6] = spine; l[7] = turn; }
  see(x, y, z) { this.looks = true; vset(this.eyes, x, y, z); }
  at(x, z, r = 0.12) { return hypot(this.m.x - x, this.m.z - z) < r; }
  // ---- orders for the hands
  let(i) { this.hands[i].on = false; } rest() { this.L.on = this.R.on = false; }
  // world: a place in the world, or left, up, forward of the man himself
  hold(i, world, x, y, z, px, py, pz, fx, fy, fz, curl = 0.25, sharp = 13, out = 0.55) { // palm faces p, fingers point to f
    const h = this.hands[i], m = this.m, c = cos(m.yaw), s = sin(m.yaw); if (world) { const a = x - m.x, b = z - m.z; vset(h.want, a * c - b * s, y - m.y, a * s + b * c); } else vset(h.want, x, y, z); h.on = true; h.curl = curl; h.sharp = sharp; h.out = out;
    if (world) { vset(h.palm, px * c - pz * s, py, px * s + pz * c); vset(h.fingers, fx * c - fz * s, fy, fx * s + fz * c); } else { vset(h.palm, px, py, pz); vset(h.fingers, fx, fy, fz); } vunit(h.palm); vunit(h.fingers);
  }
  guide(dt) { // after the figure is solved, before it is drawn
    const m = this.m, B = m.body, { G, X } = B; let any = false;
    for (const h of this.hands) {
      const i = h.s ? BONE_AT.hand_r : BONE_AT.hand_l, k = B.palm; along(GA, G, i, h.m * HAND.along * k, -HAND.out * k, 0); for (let j = 0; j < 3; j++) GA[j] += X[i * 3 + j]; // where the clip has this palm
      along(h.clipN, G, i, 0, -1, 0); along(h.clipA, G, i, h.m, 0, 0); if (dt > 0) { h.w = clamp(h.w + (h.on ? dt / (this.atGate ? .31 : QUIET) : -dt / (this.atGate ? .4 : QUIET / .45))); if (h.w > 0 && h.first) { h.at.set(GA); h.v.fill(0); h.first = false; h.palmNow.set(h.clipN); h.fingNow.set(h.clipA); h.rolled = 0; h.a.set(h.fingNow); h.n.set(h.palmNow); for (let j = 0; j < 3; j++) h.off[j] = X[i * 3 + j] - GA[j]; } if (h.w <= 0) h.first = true;
        if (!h.first) { const a = h.sharp, n = dt * a > 0.3 ? 2 : 1, t = dt / n; for (let q = 0; q < n; q++) { for (let j = 0; j < 3; j++) { h.v[j] += (a * a * ((h.on ? h.want[j] : h.at[j]) - h.at[j]) - 2 * a * h.v[j]) * t; } const l = hypot(h.v[0], h.v[1], h.v[2]); if (l > h.fast) for (let j = 0; j < 3; j++) h.v[j] *= h.fast / l; for (let j = 0; j < 3; j++) h.at[j] += h.v[j] * t; }
          const e = 1 - exp(-dt * 8); if (!h.on) { h.palm.set(h.clipN); h.fingers.set(h.clipA); } for (let j = 0; j < 3; j++) { h.palmNow[j] += (h.palm[j] - h.palmNow[j]) * e; h.fingNow[j] += (h.fingers[j] - h.fingNow[j]) * e; } } h.curlNow += (h.curl - h.curlNow) * (1 - exp(-dt * 9)); }
      if (h.pin && h.on) {
        const c = cos(m.yaw), s = sin(m.yaw), x = h.pin[0]-m.x, z = h.pin[2]-m.z;
        vset(h.at, x*c-z*s, h.pin[1]-m.y, x*s+z*c);
        h.v.fill(0);
      }
      if (h.w > 0) { this.arm(h, ease(h.w), dt); any = true; }
    }
    if (any) { for (const h of this.hands) if (h.w > 0) B.curl(h.s, m.f.curl[h.s] * (1 - ease(h.w)) + h.curlNow * ease(h.w), false); B.finish(m); m.dangle(0); m.points(); }
    const c = cos(m.yaw), s = sin(m.yaw), k = B.palm; for (const h of this.hands) { const i = h.s ? BONE_AT.hand_r : BONE_AT.hand_l; along(GA, G, i, h.m * HAND.along * k, -HAND.out * k, 0); const x = X[i * 3] + GA[0], z = X[i * 3 + 2] + GA[2]; vset(h.world, m.x + x * c + z * s, m.y + X[i * 3 + 1] + GA[1], m.z - x * s + z * c); }
  }
  roll(h, m, n) { vset(GR, n[0], n[1], n[2]); flatten(GR, GF); for (let j = 0; j < 3; j++) GD[j] = m * GC[j]; vcross(GB, GD, GR); return clamp(h.rolled + wrap(atan2(vdot(GB, GF), vdot(GD, GR)) - h.rolled), -LIMIT.roll, LIMIT.roll); } // the palm n faces along the hinge GC when the thumb is up; GF is the forearm
  arm(h, w, dt) {
    const B = this.m.body, { G, X } = B, m = h.m, cl = h.s ? BONE_AT.clavicle_r : BONE_AT.clavicle_l, u = cl + 1, f = cl + 2, i = cl + 3, k = B.palm, [lu, lf] = B.lens[u], was = this.keep ??= Array.from({ length: 4 }, () => new Float64Array(4)); for (let n = 0; n < 4; n++) for (let j = 0; j < 4; j++) was[n][j] = G[(cl + n) * 4 + j];
    along(GA, G, i, m * HAND.along * k, -HAND.out * k, 0); for (let j = 0; j < 3; j++) GT[j] = (X[i * 3 + j] + GA[j]) * (1 - w) + h.at[j] * w; // the place of the palm now
    // The gate turns his whole body while he is still holding on. A
    // local speed limit cannot account for this, especially on release.
    // Bring last frame's palm into the current frame before limiting
    // the reach. Solve the arm to the bounded target, not a trailing prop.
    if (dt > 0 && h.fast === FAST_GATE && h.w > .02) {
      const body = this.m, c = cos(body.yaw), s = sin(body.yaw);
      const x = h.world[0] - body.x, z = h.world[2] - body.z;
      const dx = GT[0] - (x * c - z * s), dy = GT[1] - (h.world[1] - body.y), dz = GT[2] - (z * c + x * s);
      const d = hypot(dx, dy, dz), limit = 3.25 * dt;
      if (d > limit && d < .4) {
        const trim = 1 - limit / d;
        GT[0] -= dx * trim; GT[1] -= dy * trim; GT[2] -= dz * trim;
      }
    }
    // a raised arm lifts its shoulder, a stretched one brings it forward
    const up = clamp((GT[1] - X[u * 3 + 1] + 0.12) / 0.55) * 24 * RADIAN * w, on = clamp((hypot(GT[0] - X[u * 3], GT[2] - X[u * 3 + 2]) - 0.3) / 0.25) * 12 * RADIAN * w; vset(QA, 0, 0, 0); QA[2] = sin((m * up) / 2); QA[0] = QA[1] = 0; QA[3] = cos(up / 2); premul(G, cl, QA); QB[0] = QB[2] = 0; QB[1] = sin((-m * on) / 2); QB[3] = cos(on / 2); premul(G, cl, QB); B.place3(u);
    for (let j = 0; j < 3; j++) GS[j] = X[u * 3 + j]; vset(GP, m * h.out, -1, -0.25); vunit(GP); { for (let j = 0; j < 3; j++) { GB[j] = X[f * 3 + j] - X[u * 3 + j]; GC[j] = X[i * 3 + j] - X[u * 3 + j]; } vunit(GC); flatten(GB, GC); for (let j = 0; j < 3; j++) GP[j] = GB[j] * (1 - w) + GP[j] * w; } // the elbow hangs down and outwards
    let far = 0; for (let j = 0; j < 3; j++) GW[j] = GT[j] + h.off[j]; // the wrist, from that of the last picture. Four rounds find how the hand would like to lie; then it turns there no faster than a hand turns, and a last round leads the arm to it
    for (let n = 0; n < 5; n++) {
      vset(GD, GW[0] - GS[0], GW[1] - GS[1], GW[2] - GS[2]); let D = hypot(GD[0], GD[1], GD[2]); const most = (lu + lf) * LIMIT.straight; far = max(0, D - most); vunit(GD); D = clamp(D, abs(lu - lf) + 0.09, most); for (let j = 0; j < 3; j++) GW[j] = GS[j] + GD[j] * D;
      vset(GC, GP[0], GP[1], GP[2]); flatten(GC, GD); const ca = clamp((lu * lu + D * D - lf * lf) / (2 * lu * D), -1, 1), sa = sqrt(1 - ca * ca); for (let j = 0; j < 3; j++) GE[j] = GS[j] + (GD[j] * ca + GC[j] * sa) * lu; // the elbow
      for (let j = 0; j < 3; j++) GF[j] = GW[j] - GE[j]; vunit(GF); if (n === 4) { GA.set(h.a); GN.set(h.n); break; } // the forearm. The fingers go on in its line, or as far towards their wish as the wrist allows
      vset(GA, h.fingNow[0], h.fingNow[1], h.fingNow[2]); vunit(GA); vcross(GB, GF, GA); const s = hypot(GB[0], GB[1], GB[2]), bend = min(atan2(s, vdot(GF, GA)), LIMIT.wrist); if (s > 1e-5) { vunit(GB); spin(GA, GF, GB, bend); } else GA.set(GF);
      vset(GN, h.palmNow[0], h.palmNow[1], h.palmNow[2]); vunit(GN); { const q = ease((abs(vdot(GN, GA)) - 0.65) / 0.3); if (q > 0) { for (let j = 0; j < 3; j++) GB[j] = GE[j] - GS[j]; vcross(GC, GB, GF); vunit(GC); for (let j = 0; j < 3; j++) GN[j] = GN[j] * (1 - q) + m * GC[j] * q; } } flatten(GN, GA); /* where the wish lies along the fingers it says nothing: then the thumb is up */ { // no further round than a forearm turns. Beyond that it stays on the side where it is
        for (let j = 0; j < 3; j++) GB[j] = GE[j] - GS[j]; vunit(GB); vcross(GC, GB, GF); vunit(GC); const roll = this.roll(h, m, GN); for (let j = 0; j < 3; j++) GB[j] = m * GC[j]; spin(GN, GB, GF, roll); flatten(GN, GA); if (n === 3) h.rolled = roll; }
      if (n === 3) { if (w < 0.6) { const q = ease(w / 0.6); for (let j = 0; j < 3; j++) { GA[j] = GA[j] * q + h.clipA[j] * (1 - q); GN[j] = GN[j] * q + h.clipN[j] * (1 - q); } vunit(GA); flatten(GN, GA); } toward(h.a, GA, TURNS * dt); toward(h.n, GN, TURNS * dt); flatten(h.n, h.a); GA.set(h.a); GN.set(h.n); } for (let j = 0; j < 3; j++) { const o = -GA[j] * HAND.along * k - GN[j] * HAND.out * k; h.off[j] = n === 3 ? o : h.off[j] + (o - h.off[j]) * 0.6; GW[j] = GT[j] + h.off[j]; }
    }
    h.miss = far; for (let j = 0; j < 3; j++) GB[j] = GE[j] - GS[j]; vunit(GB); vcross(GC, GB, GF); vunit(GC); // GB: the upper arm, GC: the hinge of the elbow
    vset(GP, -m * GC[0], -m * GC[1], -m * GC[2]); if (w < 1) twist(GP, was[1], GB, w); turnTo(G, u, m, GB, GP); const roll = this.roll(h, m, GN);
    spin(GB, GP, GF, roll * 0.5); if (w < 1) twist(GB, was[2], GF, w); turnTo(G, f, m, GF, GB); flatten(GN, GA); vset(GP, -GN[0], -GN[1], -GN[2]); turnTo(G, i, m, GA, GP);
    B.place3(u); B.place3(f); B.place3(i);
  }
}
// a smooth way through [second, a, b, c ...]; it stands still at both ends
function way(keys, t, out) {
  const n = keys.length, w = keys[0].length - 1; if (t <= keys[0][0]) { for (let j = 0; j < w; j++) out[j] = keys[0][j + 1]; return out; } if (t >= keys[n - 1][0]) { for (let j = 0; j < w; j++) out[j] = keys[n - 1][j + 1]; return out; }
  let i = 0; while (keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u; for (let j = 1; j <= w; j++) { const s = (b[j] - a[j]) / h, l = i ? (a[j] - keys[i - 1][j]) / (a[0] - keys[i - 1][0]) : 0, r = i < n - 2 ? (keys[i + 2][j] - b[j]) / (keys[i + 2][0] - b[0]) : 0, ta = l * s > 0 ? (2 * l * s) / (l + s) : 0, tb = r * s > 0 ? (2 * r * s) / (r + s) : 0; out[j - 1] = (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * h * ta + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * h * tb; } return out;
}
// [seconds, distance ahead of the brow, height above the eyes]. Leave
// room for the lower edge to pass the face before bringing it over the
// crown. Lead the helmet by the palm spring's ~0.1s response time.
const HELMET_PATH = [
  [1.1, .41, -.35], [1.7, .345, -.12], [2.1, .315, .064],
  [2.53, .25, .199], [2.97, .119, .263], [3.34, .019, .233],
  [3.98, .024, -.048], [4.25, .093, -.17],
], TIE = [.093, -.17];
const CARRY = [0.157, 1.06, 0.35];                                               // the helmet before his chest: palms to the left and right, up, forward

export function makeMen(ctx) {
  const games = ctx?.arena?.games, PT = new Float64Array(4), hands = [[0, 0, 0], [0, 0, 0]], tendHands = [[0, 0, 0], [0, 0, 0]], C3 = vec(); let on = false, S0 = null, bring = null, tend = null, pull = [], all = [], clock = 0, tendT = -1, crown = null, rake = null, foe = null, holding = false, waits = null, went = 0;
  const copy = (o, h) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) o[i][j] = h.hands[i].world[j]; };
  const seen = (x, z, y = 1) => { const c = ctx.camera; if (!c?.matrixWorld) return false; const e = c.matrixWorld.elements, dx = x - e[12], dy = y - e[13], dz = z - e[14], f = -(dx * e[8] + dy * e[9] + dz * e[10]), l = hypot(dx, dy, dz) || 1; return f / l > 0.45; }; // rather too often than too seldom
  const wearer = (m, o) => { // his brow and the way he looks, for a hand that dresses him
    o.x = m.head[0] + sin(m.yaw) * 0.02; o.y = m.head[1]; o.z = m.head[2] + cos(m.yaw) * 0.02; o.fx = sin(m.yaw); o.fz = cos(m.yaw); o.lx = cos(m.yaw); o.lz = -sin(m.yaw); return o; }, W1 = {}, W2 = {};

  // ---- the helmet of the other man: the very one he fights in, carried before it is worn
  class Crown {
    constructor(hero) { this.hero = hero; this.nodes = ['helmet', 'crest'].map((k) => hero?.nodes?.[k]).filter((o) => o?.parent); this.was = this.nodes.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone(), v: o.visible })); this.hair = hero?.b?.hair ?? null; this.hairWas = this.hair?.visible; this.k = 0; const n = this.nodes[0]; if (n) { this.H = n.matrixWorld.clone(); this.I = n.matrixWorld.clone(); this.M = n.matrixWorld.clone(); this.Q = n.quaternion.clone(); this.V = n.position.clone(); this.V2 = n.position.clone(); this.Y = n.position.clone().set(0, 1, 0); this.s = n.scale.clone(); const b = hero.b, r = b.rest?.[b.bones?.indexOf(b.B.head)]; this.up = n.quaternion.clone().set(...(r?.q ?? [0, 0, 0, 1])); } }
    carry(h, man, seated, before) { // between the hands of the man who carries it, upright, its face the way it will look. seated: 0 in the hands, 1 on the head
      if (!this.nodes.length) return; const head = this.nodes[0].parent, a = h.L.world, b = h.R.world; head.updateWorldMatrix(true, false); this.Q.setFromAxisAngle(this.Y, man.yaw).multiply(this.up); this.V.set((a[0] + b[0]) / 2 - sin(man.yaw) * before, (a[1] + b[1]) / 2 - HELM.foot, (a[2] + b[2]) / 2 - cos(man.yaw) * before);
      const q = ease(seated); if (q > 0) { this.V.lerp(this.V2.setFromMatrixPosition(head.matrixWorld), q); this.I.copy(head.matrixWorld); this.q2 ??= this.Q.clone(); this.q2.setFromRotationMatrix(this.I); this.Q.slerp(this.q2, q); }
      this.H.compose(this.V, this.Q, this.s.set(1, 1, 1)); this.I.copy(head.matrixWorld).invert().multiply(this.H); this.nodes.forEach((o, i) => { const w = this.was[i]; this.M.compose(w.p, w.q, o.scale); this.M.premultiply(this.I); this.M.decompose(o.position, o.quaternion, this.s); o.visible = true; }); if (this.hair) this.hair.visible = q < 0.05 && this.bald !== true;
    }
    sit() { this.nodes.forEach((o, i) => { const w = this.was[i]; o.position.copy(w.p); o.quaternion.copy(w.q); o.visible = true; }); if (this.hair) this.hair.visible = false; }
    back() { this.nodes.forEach((o, i) => { const w = this.was[i]; o.position.copy(w.p); o.quaternion.copy(w.q); o.visible = w.v; }); if (this.hair) this.hair.visible = this.hairWas; }
  }

  // ---- who does what, by beat and second. Everything is said anew in every picture, so a beat may begin or break off at any time
  const stands = (m, far, beside) => { const s = sin(m.yaw), c = cos(m.yaw); C3[0] = m.x + s * far - c * beside; C3[2] = m.z + c * far + s * beside; return C3; }; // a place before a man, and to his right
  function lift(h, m, t, bare, o) { // h dresses m; t: seconds of the timetable
    const e = wearer(m, o);
    const load = beatWindow(t, .44, 1.03, 1.18, 1.62);
    const settle = beatWindow(t, 3.64, 4.12, 4.27, 4.64);
    let close = NEAR.far + (NEAR.close - NEAR.far) * (0.24 * ease((t - 0.7) / 1.0) + 0.76 * ease((t - 2.12) / .95)); if (bare) close = max(close, 0.76); else close += 0.09 * ease((t - 3.3) / 0.8); /* clear of the brim */ if (t > 5) close += 0.16 * ease((t - 5) / 0.6); const p = stands(m, close, bare ? 0.02 : NEAR.aside + (NEAR.late - NEAR.aside) * ease((t - 2.2) / 0.9)), yaw = atan2(m.x + e.fx * 0.05 - p[0], m.z + e.fz * 0.05 - p[2]); h.go(p[0], p[2], yaw, 1.25);
    if (bare) { // the net goes into his left hand, low; for the other man: a last pull at the strap of the shoulder guard
      const u = ease((t - 1.1) / 1.6), v = ease((t - 4.4) / 0.6), offset = h === tend ? .16 : .24, x = e.x + e.lx * offset * u + e.fx * (0.42 - 0.18 * u), z = e.z + e.lz * offset * u + e.fz * (0.42 - 0.18 * u), y = m.y + 1.2 - 0.06 * u; h.bend(-0.05 * u, 0, 2 * u, 9 * u); /* so upright that his head stays out of the wearer's view */ h.see(x, y, z);
      if (t < 1.1) carry(h);
      else for (const q of h.hands) {
        const tug = q.s ? beatWindow(t,4.04,4.22,4.28,4.52) : beatWindow(t,3.55,3.77,3.85,4.03);
        const loose = ease((t-4.42-.11*q.s)/.29);
        if (loose >= 1) { h.let(q.s); continue; }
        const s = q.m * (.11 + .019*tug + .024*loose);
        const reach = .027*tug + .06*loose;
        h.hold(q.s,true,x-e.lx*s+e.fx*reach,y+.019*tug-.05*loose,z-e.lz*s+e.fz*reach,
          e.lx*q.m*.6,.6,e.lz*q.m*.6,-e.fx,.1,-e.fz,.45+.21*tug-.23*loose);
      }
      return;
    }
    const high = clamp((t - 1.2) / 1.6) * (1 - ease((t - 3.3) / 0.9)); const over = ease((t - 2.2) / 0.8), sx = -cos(h.m.yaw), sz = sin(h.m.yaw), q0 = ease((t - 3.2) / 0.9), wx = sx + (e.lx - sx) * q0, wz = sz + (e.lz - sz) * q0; h.bend(0.055 * high - .033 * load - .018 * settle, 0.04 * high * over + .012 * load, (1 + 2 * high) * over + 2 * load, 4 * load + 3 * settle + 7 * over * (1 - ease((t - 3.4) / 0.7)) - 5 * ease((t - 1.1) / 0.4) * (1 - over)); // his face stays behind the helmet until it is above; his hands lie to his own left and right of it, at the end to those of the wearer
    if (t < 1.1) {
      // Take the load with bent knees, look up to judge the brim, then lift.
      carry(h, .032 * load);
      h.see(e.x, e.y - .035 - .32 * beatWindow(t, .15, .48, .6, .95), e.z);
      return;
    }
    if (t < 4.25) {
      way(HELMET_PATH, t, PT);
      const f = PT[0], y = e.y + PT[1];
      // Centre the weight between his shoulders first. Swinging directly to
      // the wearer's centreline would pull the far hand through the shell.
      const centre = .062*(1-ease((t-1.1)/1.13));
      const underRim = beatWindow(t,1.15,1.55,2.1,2.6);
      const w = m.kind === 'secutor' || m.kind === 'provocator' ? HELM.slim : HELM.wide;
      const u = ease((t - 1.4) / 1.0), slide = ease((t-3.91)/.34);
      // Cup the rim from below. Keep the fingers tangent to the cheeks,
      // then slide down the outside before pinching the strap below the jaw.
      for (const q of h.hands) {
        const span = CARRY[0] + (w-CARRY[0])*ease((t-1.1)/.4) - .01*underRim;
        const s = -q.m * (span + (HELM.tie-w)*ease((t-4.1)/.15));
        const lead = q.m * .017 * beatWindow(t, 1.1, 1.58, 1.82, 2.64);
        const along = .94 - .78*u + .72*slide;
        h.hold(q.s, true, e.x + e.fx*f + wx*s - e.lx*centre, y + lead, e.z + e.fz*f + wz*s - e.lz*centre,
          wx*q.m*(.6+.4*u), .8-.65*u, wz*q.m*(.6+.4*u),
          -e.fx*along - wx*q.m*.06, .23+.74*u-1.42*slide, -e.fz*along - wz*q.m*.06,
          .32+.08*u-.19*settle+.24*underRim, 17, .35+.2*u);
      }
      h.see(e.x, t < 3.3 ? y+.02 : e.y-.11*slide, e.z);
    }
    else if (t < 5) {
      // Anchor one end while tightening the other. The right hand
      // follows through after the knot, the left steadies the chin.
      const tug = beatWindow(t, 4.25, 4.34, 4.39, 4.49);
      const pull = beatWindow(t, 4.43, 4.57, 4.64, 4.82);
      const release = ease((t - 4.71) / .28);
      for (const q of h.hands) {
        const free = ease((t - 4.63 - .08*q.s)/.29);
        const force = q.s ? tug * .35 + pull : tug + pull * .27;
        const side = -q.m * (HELM.tie + .026 * force + .043 * free);
        const forward = TIE[0] + .018 * force + .078 * free;
        h.hold(q.s, true, e.x + e.fx * forward + e.lx * side,
          e.y + TIE[1] - .015 * force - .071 * free, e.z + e.fz * forward + e.lz * side,
          e.lx * q.m, .2, e.lz * q.m, -e.fx, -.51, -e.fz, .42 + .23 * force - .26 * free, 16);
      }
      h.see(e.x, e.y - .13 * (1 - release), e.z);
    }
    else { h.rest(); h.see(e.x, e.y, e.z); }
  }
  const rack = (here) => { try { ctx.intro?.parts?.props?.helmet?.(1, here); } catch { /* no stand */ } }; // the one he takes is gone from the stand
  const carry = (h, low = 0) => {
    const shift = .014 * h.m.support, draw = .033 * h.m.travel;
    for (const q of h.hands) h.hold(q.s, false, q.m * CARRY[0] + shift,
      CARRY[1] - low + q.m * shift * .42, CARRY[2] - draw, -q.m * .6, .8, 0,
      q.m * .06, .2, 1, .34 + .12 * h.m.travel, 13, .4);
  };
  const wallMan = (h, x, z, S, back = 0) => { // at the wall, out of the way, looking after the pair
    { const p = S.me?.man; if (p && abs(z) > 1.5 && p.z * z > 0 && abs(p.z) > 1 && abs(p.x - h.m.x) < 1.6) z = z > 0 ? 1.7 : -1.7; } /* the player comes close along the wall: flat against it */ h.base = back ? 'stand2' : 'stand'; h.go(x, z, z > 0 ? PI : 0, 1.45); h.rest(); h.bend(0, 0, 0, 0); const o = S.me?.man, q = S.foe?.man; if (o) { const a = o.x + 0.6 < h.m.x && q && q.x > o.x ? q : o; const near = h.at(x, z, 0.4) ? 0.5 : 1.2; h.goal.yaw = clamp(wrap(atan2(a.x - h.m.x, a.z - h.m.z) - h.goal.yaw), -near, near) + h.goal.yaw; h.see(a.head[0], a.head[1], a.head[2]); } else h.looks = false;
    // Waiting men do something with their arms: one folds them, the other holds
    // his wrist before his belt.
    if (h.at(x,z,.3) && h.m.kind !== 'referee' && !back) {
      if (h === tend) h.base = 'listen';
      else {
        const ease_ = .012*sin(clock*1.1);
        h.hold(0,false,.028,.985+ease_,.232,-.25,-.12,-1,-1,-.42,.1,.5,9,.62);
        h.hold(1,false,-.034,.955+ease_,.196,.2,.05,-1,1,-.5,.12,.62,9,.62);
      }
    }
    // The attendant nearest the rack watches the load all the way down.
    // His partner follows the sound, then checks the other fighter.
    if (S.beat === 'call' && !S.short && (h === tend || h === bring) && h.at(x,z,.38)) {
      const t = S.t, rackSide = h === tend;
      const watch = rackSide ? beatWindow(t,1.08,1.92,REST+.17,REST+.97)
        : beatWindow(t,2.1,2.85,3.8,4.7);
      const knock = beatWindow(t,LAND+.055,LAND+.21,LAND+.24,REST+.61);
      const open = ease((t-CRACK+(rackSide ? .3 : -.12))/.86);
      const interest = max(watch,open), load = timber(t);
      const target = rackSide ? q : o;
      if (target) {
        const [ax,ay,az] = target.head;
        const gx = load.x+(44.37-load.x)*open, gz = load.z*(1-open);
        h.see(ax+(gx-ax)*interest,ay+(load.y-ay)*interest-.08*knock,az+(gz-az)*interest);
      }
      const side = z > 0 ? 1 : -1;
      h.goal.yaw = (z > 0 ? PI : 0) + side*(.41*interest-.34*(1-interest));
      h.bend(-.012*knock,.014*watch,0,2*watch+3.2*knock,side*8*interest);
    }
  };
  function whet(h, t) { // on one knee at the block, a small stone in his left hand: long strokes away from him along the edge, shorter ones back, the grip held down with the right; between two rounds he looks along it
    h.base = 'kneel'; h.go(AT_STONE[0], AT_STONE[1], AT_STONE[2], 1.2); const round = 3.6, u = t % round, looks = u > 2.8, v = (u / 0.7) % 1, s = looks ? -1 : v < 0.62 ? -cos((v / 0.62) * PI) : cos(((v - 0.62) / 0.38) * PI), [bx, bz, dx, dz] = BLADE, y = FLOOR_Y + STONE_HIGH;
    const up = looks ? 0.05 * ease((u - 2.8) / 0.25) * (1 - ease((u - 3.35) / 0.25)) : v >= 0.62 ? 0.022 * sin(((v - 0.62) / 0.38) * PI) : 0, a = 0.17 + 0.1 * s; const press = looks ? 0 : beatWindow(v, 0, .14, .51, .7);
    h.bend(-.012 * press, .018 * press, 1.5 * press, looks ? 6 : 10 + 3 * s + 2 * press, looks ? 0 : -4 * s);
    h.hold(0, true, bx + dx * a, y + 0.035 + up, bz + dz * a, 0.1, -1, 0, 0.75, -0.2, 0.55, .46 + .22 * press, 20, 0.8); h.hold(1, true, bx - dx * 0.07, y + 0.03, bz - dz * 0.07, 0, -1, 0, 1, -0.15, -0.25, 0.55, 14, 0.8); h.see(bx + dx * (looks ? 0.35 : a), y, bz + dz * (looks ? 0.35 : a)); h.whet = !looks;
  }
  function bringIt(h, t, S) { // from the stone to the stand, takes the helmet up, turns, waits with it before his chest
    h.base = 'stand'; if (h.m.base === 'stand' && h.m.intro) { h.go(h.m.x, h.m.z, h.m.yaw); h.rest(); h.bend(0, 0, 0, 0); return; } if (!h.got) { h.go(AT_STAND[0], AT_STAND[1], atan2(STAND[0] - AT_STAND[0], STAND[1] - AT_STAND[1]), 1.35); if (!h.at(AT_STAND[0], AT_STAND[1], 0.2)) { h.rest(); h.bend(0, 0, 0, 0); h.took = 0; h.see(STAND[0], 1.35, STAND[1]); return; }
      h.took = (h.took || 0) + S.dt;
      const dx = STAND[0] - AT_STAND[0], dz = STAND[1] - AT_STAND[1], l = hypot(dx, dz), fx = dx/l, fz = dz/l;
      // Lift clear of the peg before drawing in. Keep both hands on the
      // same path all the way to the carry height as the shoulders rise.
      const clear = ease((h.took-.68)/.25), draw = ease((h.took-.85)/.4);
      const lower = S.bare ? draw : ease((h.took-1.02)/.32);
      const y = h.m.y + (S.bare ? .86+.2*draw : RACK_HIGH+.133*clear+(CARRY[1]-RACK_HIGH-.133)*lower);
      const inset = (l-CARRY[2])*draw + (S.bare ? .045*(1-draw) : 0);
      const load = beatWindow(h.took,.42,.67,.72,.95);
      h.bend(-.03*(1-draw)-.021*load, .011*load, 4*(1-draw), (S.bare ? 34 : 17)*(1-draw)+2*load);
      for (const q of h.hands) {
        const open = 1-ease((h.took-.36-.06*q.s)/.24);
        const side = q.m*(CARRY[0]+.048*open);
        h.hold(q.s,true, STAND[0]-fx*inset+fz*side, y-.054*open, STAND[1]-fz*inset-fx*side,
          -fz*q.m*.6,.8,fx*q.m*.6, fx+fz*q.m*.06,.2,fz-fx*q.m*.06,.34-.21*open,16,.4);
      }
      h.see(STAND[0], y+.05, STAND[1]);
      if (h.took > .7 && !holding) { holding = true; if (!S.bare) rack(false); }
      if (h.took > 1.25) h.got = true;
      return;
    }
    const o = S.me?.man; h.bend(0, 0, 0, 0); carry(h); h.go(WAITS[0], WAITS[1], o ? atan2(o.x - WAITS[0], o.z - WAITS[1]) : PI / 2, 1); if (o) h.see(o.head[0], o.head[1], o.head[2]);
  }
  function arms(h, S, dt) { // the man who dresses the other one
    const m = S.foe?.man, bare = m?.kind === 'retiarius'; if (!m) return wallMan(h, WALL.tend[0], WALL.tend[1], S);
    const early = S.beat === 'dark' || (S.beat === 'wait' && S.t < 7.4); if (tendT < 0 && early) { // he waits with it, and once sets a strap right
      const e = wearer(m, W2), tug = S.beat === 'wait' ? S.t : 0, p = tug > ASIDE[2] ? stands(m, NEAR.far + 0.05, NEAR.aside) : vset(C3, ASIDE[0], 0, ASIDE[1]); h.go(p[0], p[2], atan2(m.x - p[0], m.z - p[2]), 1); h.bend(0, 0, 0, 1); carry(h, 0.08 + 0.01 * sin(clock * 0.9)); if (tug > 1.2 && tug < 3) h.see(S.me?.man?.x ?? 53, 1.6, S.me?.man?.z ?? -0.75); else if (tug > 4.6 && tug < 6) h.see(44.5, 1.6, 0); else h.see(e.x, e.y - 0.2, e.z); return;
    }
    if (S.beat === 'walk' || S.beat === 'sand' || (S.beat === 'call' && S.t > 2.6)) tendT = 9; if (tendT < 0) tendT = S.beat === 'wait' || S.beat === 'helmet' ? 0.2 : 9; tendT += dt * (S.beat === 'wait' || S.beat === 'helmet' ? 1 : 1.6); if (tendT < 5.4) return lift(h, m, tendT, bare, W2);
    const out = h.m.x > 51.6; h.hurry = S.beat === 'walk'; wallMan(h, out ? h.m.x - (h.m.z < 1 ? 0.3 : 0.9) : WALL.tend[0], out ? 1.22 : WALL.tend[1], S); // first out of his way, then past the block to the wall
  }
  const leaf = (S) => { const o = ctx.intro?.parts?.set?.open; return S.gate > 0 && S.gate < 1 && Number.isFinite(o) ? o : S.gate ?? 0; }; // how far the leaves really are: set.js knows better than S.gate
  function carryBeam(h, side, t) {
    const late = side > 0 ? 0 : .09, time = t-late;
    const setDown = ease((t - LAND) / (REST - LAND));
    const leave = side < 0 ? 1 : .68;
    const beam = timber(t), at = .84*side;
    const travel = beatWindow(t,2.13,2.9,4.87,5.64);
    const step = ease(time/.85), depth = .34 + .11*(1-step) - .039*travel;
    const [x,,z] = beam.point(at,0,depth);
    const [nx,,nz] = timber(t+.075).point(at,0,depth);
    // Lead with the outside foot through the turn while keeping the shoulders
    // nearly square to the load. The inner man has a shorter arc.
    const lead = (side > 0 ? .25 : .13)*beatWindow(t,2.39,3.55,4.01,5.37);
    h.go(x, z - side*.41*(1-step), atan2(-beam.c, beam.s) + lead - .56 * setDown * leave, 2.65);
    Object.assign(h.goal, { back:true, carry:true, vx:(nx-x)/.075, vz:(nz-z)/.075 });
    const nod = sin(PI*ease((time-.34)/.48));
    const crouch = ease((time-.52)/.75)*(1-ease((t-LIFT)/.71));
    const squat = ease((t-5.38)/.69)*(1-ease((time-LAND)/.52));
    const strain = ease((time-1.1)/.42)*(1-ease((t-2.24)/.54));
    const down = crouch + squat, weight = ease((t-LIFT)/.25)*(1-ease((t-LAND)/.18));
    h.effort = max(weight, strain, down * .6);
    h.nod = 6 * nod;
    const stepLoad = travel*h.m.support;
    const brace = beatWindow(time,1.22,1.52,1.66,1.92);
    const catchLoad = beatWindow(time,2.23,2.42,2.49,2.73);
    const brake = beatWindow(t,5.08,5.48,5.61,5.9);
    h.lean[0] = .021*stepLoad - side*.016*brace;
    h.lean[4] = -3.4*stepLoad;
    h.bend(-.216*crouch-.14*squat-.038*weight-.027*brace-.024*catchLoad-.018*brake,
      -.026*down-.023*travel+.018*brake, 11*down+2*brace,
      19*crouch+14*squat+4*strain+3*nod-4*weight+4*catchLoad+5*brake,
      side*(5*nod+2*strain)+3*stepLoad - 9*setDown - 36*lead);
    // Look to the other man for the lift, pick out the rack before
    // rounding the corner, then turn the head ahead of the feet.
    if (time < .76) h.see(x, h.m.y+1.52,-side*.85);
    else if (t > LAND + .04) h.see(44.66, 1.49, .43 * side);
    else if (t > 2.58 && t < 5.3) h.see(...timber(min(5.62,t+.71)).point(at,.18));
    else h.see(...beam.point(at*.7,.08));
    for (const q of h.hands) {
      if (time < .65+q.s*.09) { h.let(q.s); continue; }
      const release = ease((t - LAND - .025 * q.s) / .23);
      // Feed the fingers underneath first and roll the palms up against
      // the underside before either end leaves its hooks.
      const scoop = 1-ease((time-.85-q.s*.07)/.42);
      const grip = beam.point(at+q.m*.165,-.081-.036*release-.052*scoop,.012+.11*release+.115*scoop);
      q.fast = FAST_GATE;
      h.hold(q.s,true,...grip,-beam.s*beam.u,beam.v,-beam.c*beam.u,
        -beam.c,.08,beam.s,.43+.2*weight-.24*release-.26*scoop,18,.48);
      if (time > 1.37) q.pin = grip;
    }
  }

  function opens(h, side, S, dt) { // side: 1 south, -1 north. S.gate says how far the leaf is; he goes with it
    const panel = ctx.intro?.parts?.set?.leaves?.find(l => l.side === side);
    const g = clamp(panel?.f ?? leaf(S)), before = S.beat === 'dark' || S.beat === 'wait' || S.beat === 'helmet', done = g > 0.985 || S.beat === 'walk' || S.beat === 'sand' || S.beat === 'ready'; h.base = h.m.kind === 'referee' ? 'staffwalk' : 'stand';
    for (const q of h.hands) q.pin = null;
    h.goal.carry = false;
    h.lean[0] = h.lean[4] = 0;
    h.returnTime = undefined;
    h.atGate = !done;
    h.effort = h.nod = 0;
    if (!S.short && !done) {
      h.base = 'stand';
      if (before) {
        h.go(45.03,side*.43,-PI/2);
        const ready = S.beat === 'helmet' ? ease((S.t-4.6)/1.15) : 0;
        const glance = (clock + (side < 0 ? 2.2 : 0)) % 6.7;
        h.rest();
        h.bend(-.017 * ready,0,0,3*ready,side*3*sin(.94*clock));
        if (glance < 1.5 || ready > .3) h.see(44.66,1.53,-side*.49);
        else if (glance < 3.2) h.see(44.52,1.8,side*1.65);
        else h.see(44.51,1.12,side*.84);
        return;
      }
      if (S.t < REST) { carryBeam(h,side,S.t); return; }
      const distance = hypot(h.m.x - 44.83,h.m.z - side*.41);
      if (S.t < CRACK && distance > .19 && !h.arrived) {
        const r = S.t - REST;
        h.returnTime = CRACK - .29 - S.t;
        h.go(44.83,side*.41,-PI/2,side > 0 ? 2.74 : 2.38);
        h.see(44.46,1.38,side*.31);
        h.rest();
        const rise = 1 - ease(r/.34);
        h.bend(-.09*rise,0,0,9*rise+3, -6*rise);
        // Open the fingers and bring the palms back under the elbows
        // before allowing the walk to take over.
        for (const q of h.hands) q.curl = .14;
        return;
      }
      h.arrived = true;
    }
    if (done) { const x = WALL.pull[0], z = WALL.pull[1] * side; wallMan(h, x, z, S); h.base = h.m.kind === 'referee' ? 'staffwalk' : 'stand'; return; }
    // Match the actual stretched leaf. Its free edge lurches forward
    // before the long pull and the two leaves move at different times.
    const a = g * PI/2, sx = sin(a), cz = cos(a);
    const len = LEAF[0] + (LEAF[1] - LEAF[0]) * g;
    const ex = panel?.tx ?? HINGE[0] + len*sx;
    const ez = panel?.tz ?? side*(HINGE[1] - len*cz);
    const hx = ex - .11*sx, hz = ez + side*.11*cz;
    const phi = (-34 + 116 * ease(g*1.05)) * RADIAN;
    const away = .45 + .035*sin(PI*g) - .04*g;
    const x = hx + away*(cos(phi)*cz + sin(phi)*sx);
    const z = side*min(1.58, hz*side + away*(cos(phi)*sx - sin(phi)*cz));
    const yaw = atan2(hx - sx*.24 - h.m.x, hz + cz*.24*side - h.m.z);
    h.go(x,z,yaw,1.85);
    if (g > .001 && dt > 0 && h.px != null) {
      h.goal.back = true;
      h.goal.vx = clamp((x-h.px)/dt,-1.85,1.85);
      h.goal.vz = clamp((z-h.pz)/dt,-1.65,1.65);
    }
    h.px = x; h.pz = z;
    const y = (games.ground?.(44.7,0,h.m.y) ?? h.m.y) + BAR_HIGH;
    const reach = S.t - (S.short ? 0 : CRACK-.52);
    const ready = ease(reach/.33);
    const effort = ready * (1 - ease((g-.65)/.25));
    const draw = effort * ease(g/.09);
    h.effort = effort;
    h.bend(-.033*effort-.036*draw,-.042*draw,3*effort,6*effort-9*draw,side*7*draw);
    for (const q of h.hands) {
      const outer = q.m * side > 0;
      const release = ease((g - (outer ? .64 : .74))/.125);
      q.fast = FAST_GATE;
      if (before || reach < (outer ? .065 : 0) || release >= 1) {
        h.let(q.s); q.curl = .16;
        continue;
      }
      const inset = outer ? .155 : 0;
      const depth = .071 + .095*release;
      const grip = [hx - sx*inset + cz*depth, y + (outer ? -.105 : .064) - .065*release,
        hz + side*(cz*inset + sx*depth)];
      h.hold(q.s,true,...grip,-cz,0,-sx*side, -.5*sx,.64,.5*side*cz,
        .29 + .39*ready*(1-release),21,.43);
      if (ready > .86 && release < .75) q.pin = grip;
    }
    if (g < .035) h.see(hx,y+.065,hz);
    else if (g < .57) h.see(hx+.25,y+.11,hz+side*.17);
    else h.see(WALL.pull[0],h.m.y+1.39,side*1.28);
  }
  const beatWindow = (t, from, peak, hold, end) => ease((t - from) / (peak - from)) * (1 - ease((t - hold) / (end - hold)));
  // ---- the other man. He breathes, his weight goes from one leg to the other, he settles the board on his arm; a glance to his neighbour, short, and away
  const GLANCE = { // [second, what he looks at, how long]
    dark: [[0, 'floor']], wait: [[0, 'floor'], [1.6, 'gate'], [3.2, 'you'], [4.15, 'floor'], [5.6, 'hands'], [6.9, 'helm']], helmet: [[0, 'helm'], [2.2, 'gate'], [3.9, 'gate'], [4.6, 'low']], call: [[0, 'low'], [0.9, 'gate'], [2.9, 'you'], [3.7, 'gate']] };
  function wait(m, S, dt) {
    const profile = S.profile ?? {}, nerves = profile.nerves ?? .35;
    const list = GLANCE[S.beat]; if (!list) { if (waits) free(); return; } if (!waits) { waits = { lean: m.lean.slice(), nod: m.nod, wary: m.wary, fatigue: m.fatigue, pant: m.pant, now: null, k: 0, roll: 0, at: rnd(1.2, 2.4), L: new Float64Array(36) }; }
    m.setBase(m.fork ? 'lowerFork' : 'lower', 0.5); m.wary = .15 + .35 * nerves; m.fatigue += ((profile.injured ? .52 : .25) - m.fatigue) * min(1, dt * 0.7); m.pant += (.06 + .32 * nerves - m.pant) * min(1, dt); let what = list[0][1]; for (const q of list) if (S.t >= q[0]) what = q[1]; const you = S.me?.man, fx = sin(m.yaw), fz = cos(m.yaw), w = waits, L = w.L, side = you ? (you.x - m.x) * cos(m.yaw) - (you.z - m.z) * sin(m.yaw) : 0; let nod = 0, turn = 0;
    const contact = S.beat === 'wait' ? S.t - 3.2 : S.beat === 'call' ? S.t - 2.9 : -1;
    const reply = S.beat === 'wait';
    const hold = profile.aggressive ? (reply ? 1.94 : 1.08) : profile.friend ? (reply ? 1.58 : 1.03) : profile.veteran ? 1.16 : 1.08 - .46 * nerves;
    if (contact >= 0 && contact < hold) what = 'you';
    else if (what === 'you') what = S.beat === 'wait' ? 'floor' : 'gate';
    if (profile.friend && what === 'you') nod = 7 * beatWindow(contact, .24, .52, .59, .93);
    if (profile.aggressive && what === 'you') nod = -4 * beatWindow(contact, .32, .62, 1.2, 1.63);
    // The rack catches his eye on impact. A nervous fighter braces
    // before the doors give and breaks his stare at the first flash.
    const impact = S.beat === 'call' && !S.short ? beatWindow(S.t, LAND, LAND+.09, LAND+.16, LAND+.55) : 0;
    const flare = S.beat === 'call' ? beatWindow(S.gate, .005, .07, .14, .38) : 0;
    nod += (2 + 5*nerves) * impact + (2 + 4*nerves) * flare;
    if (S.beat === 'call' && !S.short && S.t > LAND-.48 && S.t < LAND+.56) what = 'rack';
    if (what === 'you' && you) { m.watch(you.head[0], you.head[1] - 0.05, you.head[2]); turn = (side > 0 ? 1 : -1) * (profile.aggressive ? 19 : profile.friend ? 14 : 10); } else if (what === 'rack') m.watch(...timber(S.t).point(.35,.07));
    else if (what === 'gate') m.watch(44.2, 1.35, 0); else if (what === 'helm') { const o = tend?.L.world; if (o && tendT < 4.4) m.watch((tend.L.world[0] + tend.R.world[0]) / 2, min(m.head[1] + 0.1, (tend.L.world[1] + tend.R.world[1]) / 2), (tend.L.world[2] + tend.R.world[2]) / 2); else m.watch(m.x + fx * 3, 1.0, m.z + fz * 3); } else if (what === 'hands') m.watch(m.x + fx * 0.6 - cos(m.yaw) * 0.3, m.y + 0.8, m.z + fz * 0.6 + sin(m.yaw) * 0.3); else m.watch(m.x + fx * (what === 'low' ? 5 : 2.6), m.y, m.z + fz * (what === 'low' ? 5 : 2.6) - side * 0.1);
    if (tendT > 2.2 && tendT < 4.2 && m.kind !== 'retiarius') nod = 9 * ease((tendT - 2.2) / 0.7) * (1 - ease((tendT - 3.6) / 0.6)); m.nod += (nod - m.nod) * min(1, dt * 6); // he bows his head a little to the helmet
    if ((w.at -= dt) < 0) { w.at = rnd(3.2, 5.6); w.roll = 1; w.kind = (w.kind ?? -1) + 1; } w.roll = max(0, w.roll - dt / 1.3); const u = 1 - w.roll, b = w.roll > 0 ? sin(PI * u) ** 2 : 0, arm = w.kind % 3; // now and then: the board is set higher on the arm, the shoulders are loosened, the grip on the hilt is tried
    L.fill(0); L[7] = turn; if (b) { if (arm === 0) { if (m.modeL === 1) { L[22] = 0.055 * b; L[23] = 0.02 * b; } L[6] = -2 * b; L[1] = 0.008 * b; } else if (arm === 1) { L[6] = 5 * b; L[8] = 3 * b; L[1] = -0.012 * b; } else { L[13] = 0.05 * b; L[15] = 9 * sin(PI * 2 * u) * b; L[7] += 3 * b; } } if (S.beat === 'call' && S.t > 3) L[2] = 0.02 * ease((S.t - 3) / 1.5); const fit = !m.fork ? beatWindow(tendT, 1.8, 2.8, 3.96, 4.75) : 0;
    // The eyes meet first, then the weight comes forward across
    // the front foot. Relax the sword shoulder before the fitting.
    if (reply && profile.aggressive) {
      const close = beatWindow(contact, .2, .79, 1.16, 1.83);
      L[0] += .023 * Math.sign(side) * close;
      L[2] += .037 * close;
      L[6] += 4.5 * close;
      L[13] += .051 * close;
      L[16] += (m.fork ? 2 : 6) * close;
    }
    L[1] -= .015 * impact;
    L[6] += 2.4 * impact + 2.1 * flare;
    if (m.modeL === 1) L[22] += .033 * flare;
    for (let i = 0; i < 36; i++) m.entrancePose[i] += L[i] * (1 - fit * .85);
  }
  function free() { const m = foe, w = waits; waits = null; if (!m || !w) return; m.lean.set(w.lean); m.nod = w.nod; m.wary = w.wary; m.pant = w.pant; m.fatigue = w.fatigue; m.look = null; }

  // Body orders clear the ordinary lean every simulation step. Keep
  // these offsets until the next picture so they survive that reset.
  const dressed = [];
  function posture(m, S, own) {
    if (!m?.entrancePose) return;
    const L = m.entrancePose, t = S.t, p = own ? {} : S.profile ?? {};
    const nerves = p.nerves ?? .3, hurt = p.injured ? 1 : 0;
    L.fill(0);
    const walking = S.beat === 'walk' || S.beat === 'sand';
    const brace = S.beat === 'call' ? ease((S.gate ?? 0) * 2.6) : 0;
    const fitTime = own ? (S.beat === 'helmet' ? t : -1) : tendT;
    const bow = !m.fork ? beatWindow(fitTime, 2.04, 2.95, 3.74, 4.44) : 0;
    const pull = beatWindow(fitTime, 4.27, 4.49, 4.58, 4.91);
    const tryGrip = S.beat === 'wait' ? beatWindow(t, .75, 1.48, 1.88, 2.68) + beatWindow(t, 5.12, 5.7, 5.98, 6.54) : 0;
    const steady = walking ? clamp(m.speedNow / 1.4) : 0;
    const [left, right] = m.feet;
    const stride = steady * clamp(((left.x - right.x) * sin(m.yaw) +
      (left.z - right.z) * cos(m.yaw)) * 1.65, -1, 1);
    const long = m.fork || m.kind === 'hoplomachus';
    const shift = walking ? 0 : sin(clock * (1.14 + nerves * .55) + (own ? 1.8 : 0)) * (1 - bow);
    const lift = (own ? .24 : .13) * tryGrip + .087 * brace;
    L[0] = .024 * shift - .012 * hurt;
    L[1] = -.016 * bow - .012 * brace - .012 * hurt;
    L[2] = .021 * brace + .014 * bow;
    L[6] = 3.5 * bow + 2 * brace + 3 * hurt + (p.aggressive ? 2 : 0);
    L[8] = -1.7 * shift + 1.7 * hurt;
    L[12] = .036 * bow + .018 * shift;
    L[13] = lift - .025 * bow + .045 * steady - .022 * hurt;
    L[14] = .093 * tryGrip + .055 * brace + .028 * stride;
    L[15] = (long ? .36 : 1) * (8 * tryGrip - 4 * pull - 3 * stride);
    L[16] = (long ? .38 : 1) * (21 * tryGrip + 9 * brace + 4 * steady - 3 * stride);
    if (m.modeL === 1) {
      L[21] = .026 * bow;
      L[22] = .048 * brace - .032 * bow - .017 * shift + .018 * stride;
      L[23] = .036 * brace;
    }
  }

  function begin(S) {
    if (on || !games?.staff?.length) return; on = true; S0 = S; clock = 0; rack(true); tendT = -1; holding = false; foe = S?.foe?.man ?? null; const [raker, porter, bearer] = games.staff, taken = new Set([S?.me?.man, foe]), two = games.refs?.[1], ok = (m) => m && !taken.has(m) && m.hooks && m.body?.G; const make = (m, n) => (ok(m) ? new Helper(m, n) : null);
    for (const m of [S?.me?.man, foe]) if (m) {
      m.entrancePose = new Float64Array(36);
      dressed.push(m);
    }
    bring = make(porter, 'bring'); tend = make(bearer, 'tend'); pull = [make(two, 'north'), make(raker, 'south')]; all = [bring, tend, ...pull].filter(Boolean); for (const h of all) h.hollow(); // only three attendants: the second referee opens the other leaf, and goes to his place on the sand when the pair is out
    const P = ctx.arena.props; if (P?.set && raker) { rake = { P, set: P.set }; P.hide?.(0); P.set = function (slot, ...a) { if (slot !== 0) return rake?.set.call(P, slot, ...a); }; } // 0: the rake (THING in arena_props.js), which is drawn in the raker's hand
    if (S?.foeHero && foe?.kind !== 'retiarius') crown = new Crown(S.foeHero); const beat = S?.beat || (S?.short ? 'call' : 'dark'); /* intro.js begins before the first beat has a name */ set(S ?? {}, beat);
  }
  function set(S, beat) { // where they are when nobody has looked yet
    const late = /call|walk|sand|ready/.test(beat); if (bring) { if (late) bring.put(WALL.bring[0], WALL.bring[1], 0, games); else { bring.base = 'kneel'; bring.put(AT_STONE[0], AT_STONE[1], AT_STONE[2], games); } } if (tend) { const m = foe; if (late || !m) { tend.put(WALL.tend[0], WALL.tend[1], PI, games); tendT = 9; crown?.sit(); } else { const p = vset(C3, ASIDE[0], 0, ASIDE[1]); tend.put(p[0], p[2], atan2(m.x - p[0], m.z - p[2]), games); } }
    pull.forEach((h, i) => { const s = i ? 1 : -1; h?.put(HINGE[0] + 0.46, 0.43 * s, -PI / 2, games); }); if (bring && bring.m && S.me?.man) bring.m.friend = S.me.man; if (tend && foe) tend.m.friend = foe;
  }
  function beat(name, S) {
    if (!on) return; if ((name === 'walk' || name === 'sand') && went < 0.9) pull.forEach((h, i) => h && !h.gone && h.put(WALL.pull[0], WALL.pull[1] * (i ? 1 : -1), i ? PI : 0, games)); /* skipped: the leaves are open at once, and nobody stands in them */ if (name === 'helmet' && bring && !bring.got) { const m = S?.me?.man; bring.got = holding = true; bring.base = 'stand'; if (!S?.bare) rack(false); if (m) { const p = stands(m, NEAR.far + 0.35, NEAR.aside); bring.put(p[0], p[2], atan2(m.x - p[0], m.z - p[2]), games); } } // the wait was skipped: he is here already
  }
  function update(dt, S) {
    if (!on || !S) return; clock += dt; S0 = S; went = clamp(leaf(S)); const b = S.beat, t = S.t; S.dt = dt;
    if (bring) { const m = S.me?.man; if (b === 'dark') whet(bring, clock); else if (b === 'wait') { if (t < 3.5) whet(bring, clock); else bringIt(bring, t, S); } else if (b === 'helmet' && m && t < 5.25) { lift(bring, m, t, S.bare, W1); } else { { const by = bring.m.x > 51.15; wallMan(bring, by ? bring.m.x - 0.9 : WALL.bring[0], by ? -1.06 : WALL.bring[1], S); } /* past the stand, then to the wall */ bring.m.friend = m ?? null; } if (b !== 'dark' && !(b === 'wait' && t < 3.5)) bring.whet = false; if (b === 'helmet' ? t > 4.3 : b !== 'wait') holding = false; copy(hands, bring); if (!S.bare) { hands[0][1] += HELM.under - HELM.told; hands[1][1] += HELM.under - HELM.told; } }
    if (tend) { arms(tend, S, dt); copy(tendHands, tend); if (crown) { const o = foe, k = clamp((tendT - 3.75) / 0.45); if (tendT > 4.25) { if (!crown.on) { crown.on = true; crown.sit(); } } else if (o) crown.carry(tend, o, k, 0.02); } }
    pull.forEach((h, i) => { if (!h) return; if (h.gone) return; opens(h, i ? 1 : -1, S, dt); if (h.m.kind === 'referee' && b === 'sand' && (S.me?.man?.x ?? 99) < 43.4 && (S.foe?.man?.x ?? 0) < 43.4) { h.gone = true; h.release(); h.m.wary = 0; h.m.pair = games.pairs?.[0] ?? null; } }); // the referee follows: from here the bout says where he goes
    posture(S.me?.man, S, true);
    posture(foe, S, false);
    if (foe) {
      wait(foe, S, dt);
      if (b === 'walk') {
        // Glance across the lane without turning the feet or looking
        // backwards when the other man has been left far behind.
        const you = S.me?.man, p = S.profile ?? {};
        const glance = beatWindow(t, .35, .9, p.friend ? 1.7 : 1.2, 2.15);
        const near = you ? 1 - ease((abs(you.x - foe.x) - 1.3) / 1.6) : 0;
        const across = glance * near * (p.veteran && !p.friend ? .3 : 1);
        const side = (you?.z ?? foe.z) - foe.z;
        foe.watch(foe.x - 3 + 2.2 * across, foe.head[1] - .12, foe.z + side * across);
        foe.entrancePose[7] += clamp(side * 7, -10, 10) * across;
      } else if (b === 'sand' && foe.walks) foe.look = null;
    }
  }
  function end() {
    if (!on) return; on = false; free();
    if (S0?.beat === 'walk' && foe) foe.look = null;
    for (const m of dressed) delete m.entrancePose;
    dressed.length = 0;
    crown?.back(); crown = null; if (rake) { rake.P.set = rake.set; rake = null; } holding = false; rack(true);
    for (const h of all) { if (h.gone) continue; const m = h.m, w = h.was, y = w.y; h.release(); if (m.kind === 'referee' && m.x < 43) continue; const looks = w.shown && seen(w.x, w.z) && hypot(w.x - m.x, w.z - m.z) > 1; m.shown = w.shown; if (!w.shown) { m.x = w.x; m.z = w.z; m.y = w.y; continue; } if (looks) { const g = GATES[0], [x, z] = g.door; m.place(x, z + (w.z > 0 ? 0.8 : -0.8), PI / 2, y); m.through = false; } else m.place(w.x, w.z, w.yaw, y); } // nobody appears out of nothing on the sand: who would be seen comes in by the other gate and walks to his place
    S0 = null; all = []; bring = tend = null; pull = [];
  }
  return { begin, beat, update, end, hands, tend: { hands: tendHands, get t() { return tendT; } }, get pull() { return pull.map((h) => h && [h.L.world, h.R.world]); }, get men() { return all; }, get holding() { return holding; }, get whetting() { return !!bring?.whet; },
    get ready() { if (!on) return true; for (const h of all) { if (h.gone) continue; const m = h.m; if (m.x > 44 && abs(m.z) < 1.3 && hypot(h.goal.x - m.x, h.goal.z - m.z) > 0.25) return false; if (S0?.beat === 'helmet' || S0?.beat === 'wait' || S0?.beat === 'dark') { if (h === bring || (h === tend && tendT < 5.4)) return false; } } return true; } };
}
