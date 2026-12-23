// One man in a fight: turns orders (from the player or from src/fight/mind.js) into moves of a HeroMan, and keeps his breath and his wounds.
// Player and opponent obey the same rules: an order is the only thing that either of them may give. No three.js here, tools/fight/sim.mjs runs it.
// Every number is S (assumed) and was tuned in simulated fights.
import { clamp, wrap, rnd } from '../arena_man.js';
import { KINDS, BLOWS, PARTS_OF_BODY } from './kinds.js';
import { Blade, lookedAt } from './contact.js';
import { Netting, NET, entangle, struggle } from './nets.js';

const BRAKE = 34; // S  metres a second squared with which two men who run at each other stop themselves
const LOW = 0.26; // S  the same while he does not cover himself
const SEE = 0.06, UP = [0, 0, 0]; // S  metres from his eyes down to the rim of his shield at least, so that he sees the other man
export const order = () => ({ right: 0, forward: 0, yaw: 0, pitch: 0, cover: false, strike: false, line: null, bash: false, dash: false, net: false, yield: false, side: 0 });
// right, forward: -1..1 in his own frame. yaw, pitch: where he looks, radians (yaw as HeroMan, pitch up). cover: shield up. strike: held while the arm is drawn, let go to
// drive it home. net: the arm goes back with the net, let go to throw; again to draw it home by its cord. A man under a net throws it off with strike, dash or bash. line: 'thrust' 'low' 'over' 'cut', or null: chosen from the pitch. side: -1..1, the shield to his right or left.

export const TUNE = {
  draw: 0.2, drive: 0.24, recover: 0.36, hold: 1.1, heavy: 0.45,  // seconds: arm back, arm forward, open after it, longest time held, held for a full blow
  parry: 0.15,                                                   // a shield raised at most this long before the blow turns it aside
  harm: 1.3,                                                    // S  how much every blow counts: sets how many wounds decide a fight
  deep: 58,                                                      // S  no blow takes more than this of a man's strength: nobody goes down at the first exchange
  dregs: 0.3, drop: 40,                                          // breath a second by which a man on his last strength becomes easier to finish; seconds of it after which he drops by himself
  trained: 0.75, raw: 0.5, // a man of skill 0.75 pays the plain price for an effort; a raw one tenses and pays more, a master less
  breath: 15, coverCost: 3.5, dashCost: 11, blockCost: 6.5, spent: 14, // of 100
  wind: 0.062, windLeast: 10, collapse: 50, sink: 0.28,                      // share of every effort that does not come back in this fight; least that is left; below this a man without breath goes down; and sooner by this share of what is missing
  easy: 0.6, run: 3, runBack: 12,                                 // metres a second that cost nothing; breath for each metre beyond, forward or round, and backwards
  lunge: 0.62, dash: [2.5, 0.25, 0.8], buffer: 0.28,
  near: 0.62, board: 0.26,                                       // metres between two men breast to breast, and more for each shield between them
  braced: 1.6,                                                   // seconds after a shove in which another one finds him braced
  late: 0.07,                                                    // seconds before contact in which nothing stops a blow any more
};
// Where a shield is while its man is busy with something else: metres to his left, metres up, degrees turned to the left
const ASIDE = { drive: [0.05, -0.02, 6], back: [0.09, -0.05, 10], missed: [0.16, -0.08, 18], foiled: [0.33, -0.17, 34], stagger: [0.27, -0.2, 30] };
const TURN = { free: 5, draw: 4.5, hold: 4.5, drive: 2.4, back: 1.9, reel: 1.5, cast: 3, haul: 2.6 }; // radians a second
const HURT = { head: 'hitHead', neck: 'hitHead', chest: 'hitChest', belly: 'hitBelly', armR: 'hitArmR', handR: 'hitArmR', armL: 'hit2', handL: 'hit2', thighL: 'hitLegL', shinL: 'hitLegL', thighR: 'hitLegR', shinR: 'hitLegR' };
const PLACE = {}; for (const [n, , , , k] of PARTS_OF_BODY) PLACE[n] = k;
const MIDDLE = 0.75; // S  a blow is turned aside only when it is caught well inside the board
const T_MISS = 0.22, T_FOILED = 0.8; // S  seconds: how much longer a man is open whose blow met nothing; how long one whose blow was turned aside
const push = (k) => k.weight + 2 * k.shieldWeight; // what stands behind a shove
const AIM = new Float64Array(3), AID = 0.13; // S  a look that passes a part of the body at this many metres still finds it

const LATE = 0.05, MOST = 0.5, ARM = 6; // S  seconds before the contact from which he corrects by eye; metres the hand may leave the recorded way; metres a second

const PASS = { gap: 0.2, far: 0.8, slow: 1.45, breath: 25, step: 0.8 }; // S  a thrust with a step of the right foot: metres beyond his reach from which he takes it, up to this far; how much slower; breath he needs; metres it carries him
const TIRED = 45;                                           // S  breath below which his shield begins to sink
const OTHER = 0.35;                                         // S  how often a blow is given in its second form
const SINK = [14, 26], LAME = [0.9, 0.7];                   // S  breath, and wounds of the legs, at which his stance changes, and at which it is the old one again

export class Fighter {
  constructor(man, { skill = TUNE.trained } = {}) { // skill: 0..1, how well trained his body is; it only sets what an effort costs him
    Object.assign(this, { man, kind: KINDS[man.kind], skill, order: order(), foe: null, on: null }); this.blade = new Blade(man); this.nets = man.thrown ? new Netting(this) : null; this.reset();
    this.hook = (m, dt) => { if (dt > 0) this.after(dt); }; man.hooks.push(this.hook);
  }
  reset() {
    Object.assign(this, { strength: 100, breath: 100, wind: 100, dregs: 0, state: 'free', t: 0, busy: 0, reel: 0, sore: 0, coverT: 99, cover: 0, duck: 0.2, sink: 0, rim: 0, dashT: 0, dashWait: 0, ran: 0, pushT: 0, held: false, wasBash: false, wasDash: false, wasCover: false, queued: 0, charge: 0, landed: false, move: null, line: null, clip: null, passing: false, bad: '', aside: null, toward: 9,
      wounds: {}, bleeding: 0, gaveUp: false, why: null, stats: { thrown: 0, hits: 0, blocked: 0, parried: 0, taken: 0, missed: 0 }, sinceBlow: 9, sinceShove: 9, sag: 0, caught: null }); this.man.lean.fill(0); this.nets?.reset();
  }
  free() { const i = this.man.hooks.indexOf(this.hook); if (i >= 0) this.man.hooks.splice(i, 1); this.man.lean.fill(0); this.caught = null; this.nets?.reset(); }
  tell(kind, data = {}) { this.on?.(kind, this, data); }
  get spent() { return this.breath < TUNE.spent; }
  get limp() { const w = this.wounds; return (w.thighL ?? 0) + (w.thighR ?? 0) + (w.shinL ?? 0) + (w.shinR ?? 0); }
  get attacking() { return this.state === 'draw' || this.state === 'hold' || this.state === 'drive'; }
  has(name) { return !!this.man.kit.moves[name]; }
  far() { return this.foe ? Math.hypot(this.foe.man.x - this.man.x, this.foe.man.z - this.man.z) : 9; }
  // the distance between the two at which his blow arrives
  reach(move) { const r = this.kind.reach; return r[move] ?? r[this.kind.line[0]]; }
  // the distance at which the two, or their boards, touch
  least() { const b = (m) => (m.modeL === 1 ? TUNE.board : 0); return TUNE.near + b(this.man) + (this.foe ? b(this.foe.man) : 0); }
  // breath that goes into work: some of it does not come back
  work(n) { n *= 1 + TUNE.raw * (TUNE.trained - this.skill); this.breath = Math.max(0, this.breath - n); this.wind = Math.max(TUNE.windLeast, this.wind - n * TUNE.wind); }

  // ---- before the figures move
  before(dt) {
    const m = this.man, o = this.order; this.t += dt; this.sinceBlow += dt; this.sinceShove += dt; this.dashWait -= dt; this.reel -= dt; const was = this.busy; this.busy = Math.max(0, this.busy - dt); m.fatigue = clamp(1.05 - this.breath / 100);
    m.wantYaw = o.yaw - (this.attacking && this.line !== 'bash' ? clamp((0.7 * this.ends(this.clip)[0]) / this.ends(this.clip)[2], -0.25, 0.25) : 0); m.turnRate = this.busy > 0 && this.reel > 0 ? TURN.reel : TURN[this.state]; const foe = this.foe?.man; if (foe) m.watch(foe.head[0], foe.head[1] - 0.12, foe.head[2]);
    // a blow that by nature ends beside the middle is given from a body turned a little the other way
    if (this.gaveUp) { m.wantX = m.wantZ = 0; m.lean.fill(0); return; }
    if (was > 0 && !this.busy) { if (this.state === 'free') { this.aside = null; if (m.act && !this.move) m.cancel(0.14); } } // he has himself in hand again
    const cover = o.cover && this.busy < 0.05 && this.state === 'free' && !this.caught?.tearing && m.modeL > 0; if (cover) this.coverT = this.coverT > 90 ? 0 : this.coverT + dt; else this.coverT = 99; if (this.caught) this.coverT = 99; this.cover += ((cover ? (this.caught ? NET.bound : 1) : 0) - this.cover) * (1 - Math.exp(-dt * (this.kind.shieldWeight > 5 ? 15 : 22)));
    this.act(dt, o); this.stance(cover); this.shield(o, dt, cover); this.walk(o, dt); this.air(dt, cover); this.wasCover = o.cover;
  }
  // a man without breath, or lame, stands and steps like one, until he covers himself or strikes
  stance(cover) {
    const m = this.man, g = m.kit.guard; if (!m.names || (m.base !== g && m.base.name !== this.bad)) return; const lame = this.limp > LAME[this.bad === 'limp' ? 1 : 0], out = this.breath < SINK[this.bad === 'spent' ? 1 : 0], n = this.move || cover ? '' : lame && m.names.limp ? 'limp' : out && m.names.spent ? 'spent' : ''; if (n === this.bad) return;
    if (n && (this.busy > 0 || m.act)) return; this.bad = n; m.setBase(n || g, n ? 0.6 : 0.3);
  }
  act(dt, o) {
    const m = this.man, T = TUNE, pressed = o.strike && !this.held; this.held = o.strike; if (pressed) this.queued = T.buffer; else this.queued -= dt;
    if (this.caught) { this.wasBash = o.bash; this.wasDash = o.dash; return struggle(this, dt, o); } if (this.nets?.act(dt, o)) { this.wasBash = o.bash; this.wasDash = o.dash; return; }
    if (this.state === 'free' && this.busy <= 0) {
      if (o.bash && !this.wasBash && this.breath > 8 && this.has('bash')) this.shove(); else if (o.dash && !this.wasDash && this.dashWait <= 0 && this.breath > T.dashCost * 0.7) this.leap(o); else if (this.queued > 0) this.draw(o);
    }
    this.wasBash = o.bash; this.wasDash = o.dash; const mv = this.move; if (!mv) return;
    if (this.state === 'draw' || this.state === 'hold') {
      if (o.cover && !this.wasCover) { this.show(); this.work(3); this.tell('feint', { line: this.line }); return; }
      this.point(dt); if (this.state === 'draw' && m.t >= this.top) { this.state = 'hold'; this.t = 0; m.speed = 0; } if (this.state === 'hold') { this.charge = clamp(this.t / T.heavy); if (!o.strike || this.t > T.hold) this.drive(); }
    } else if (this.state === 'drive') this.home(dt, mv); else if (this.state === 'back' && this.t > this.open) { if (m.act === mv) m.cancel(0.13); this.end(this.sore); this.sore = 0; this.aside = null; }
  }
  // a blow that is only shown: the arm starts and comes back
  show() { const m = this.man, f = m.kit.moves.feint; if (!f || this.line === 'low' || m.t < this.top * 0.6) { m.cancel(0.09); return this.end(0.1); } m.play('feint', 1.5); m.t = f.ready; this.end(0.16); }
  end(busy) { this.state = 'free'; this.move = null; this.busy = Math.max(this.busy, busy); this.t = 0; }
  draw(o) {
    const L = this.kind.line, list = this.man.kit.moves; let line = o.line; if (!line || !list[line]) line = o.pitch < -0.2 ? 'low' : o.pitch > 0.1 ? 'over' : L[0]; if (!list[line]) line = L.find((n) => list[n]);
    const d = this.far(), long = this.reach(line); this.passing = line === 'thrust' && !!list.thrust2 && !this.man.fork && o.forward > 0.3 && this.breath > PASS.breath && d > long + PASS.gap && d < long + PASS.far;
    this.clip = this.passing ? 'thrust2' : list[`${line}2`] && (line !== 'thrust' || this.man.fork) && (line !== 'cut' || o.pitch < -0.15) && rnd() < OTHER ? `${line}2` : line; const mv = list[this.clip], T = TUNE, ready = mv.ready ?? mv.hit - mv.by, r = ready / mv.hit; this.top = (mv.hit * (1.45 - Math.sqrt(1.45 * 1.45 - 1.8 * r))) / 0.9; // HeroMan.beat() runs ahead of the clock: the moment at which the arm is back
    const slow = 1 + 0.35 * clamp((T.spent * 2 - this.breath) / (T.spent * 2)) + 0.25 * (this.wounds.armR ?? 0) + (this.passing ? 0.2 : 0); this.line = line; this.move = mv; this.state = 'draw'; this.t = 0; this.charge = 0; this.landed = false; this.queued = 0; this.slow = slow; this.aside = null; this.man.play(this.clip, this.top / (T.draw * slow)); this.tell('draw', { line });
  }
  drive() {
    const mv = this.move, b = BLOWS[this.line]; this.state = 'drive'; this.t = 0; this.toward = TUNE.drive * this.slow * (this.passing ? PASS.slow / 1.2 : 1); this.man.speed = (mv.hit - this.top) / this.toward; this.work(b.cost * (0.8 + 0.5 * this.charge) * (0.6 + this.kind.weight / 42)); this.stats.thrown++; this.sinceBlow = 0; this.aside = ASIDE.drive; this.tell('drive', { line: this.line, charge: this.charge });
  }
  shove() { const mv = this.man.kit.moves.bash; this.line = this.clip = 'bash'; this.passing = false; this.move = mv; this.state = 'drive'; this.t = 0; this.landed = false; this.charge = 0.5; this.slow = this.spent ? 1.3 : 1; this.top = 0; this.toward = (mv.hit * this.slow) / 1.25; this.aside = null; this.queued = 0; this.work(BLOWS.bash.cost); this.man.play('bash', 1.25 / this.slow); this.tell('drive', { line: 'bash', charge: 0.5 }); }
  leap(o) {
    const T = TUNE, l = Math.hypot(o.right, o.forward); this.dashR = l > 0.2 ? o.right / l : 0; this.dashF = l > 0.2 ? o.forward / l : -1; this.dashT = T.dash[1] * (1 - 0.3 * clamp(this.limp)); this.dashWait = T.dash[2]; this.work(T.dashCost * (0.7 + this.kind.weight / 50));
    const n = this.dashF < -0.5 ? 'voidBack' : this.dashR < -0.5 ? 'slipLeft' : this.dashR > 0.5 ? 'slipRight' : null; if (n && this.has(n)) this.man.play(n, 1); this.busy = 0.2; this.tell('dash');
    const m = this.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw), x = -this.dashR * c + this.dashF * s, z = this.dashR * s + this.dashF * c, back = (q) => (q.x - m.x) * x + (q.z - m.z) * z, i = back(m.feet[0]) < back(m.feet[1]) ? 0 : 1; // the foot that would hold him back goes first
    if (!m.act && m.feet[0].on && m.feet[1].on) { m.begin(m.feet[i], i, T.dash[1] * 0.75, 0.1); m.feet[i].clip = null; }
  }
  // the blow is on its way: the point is led to the place he looked at
  home(dt, mv) {
    const m = this.man, left = (mv.hit - m.t) / Math.max(0.2, m.speed), foe = this.foe?.man; if (!foe) return; this.toward = left;
    if (!this.landed && mv.aim !== 'push' && left > -0.05) { const a = this.aim(AIM); if (a) this.lead(a, left, dt, foe); }
    if (mv.aim === 'push' && !this.landed && left < 0.06 && left > -0.12) { const gap = Math.abs(wrap(Math.atan2(foe.x - m.x, foe.z - m.z) - m.yaw)); if (this.far() < this.least() + 0.26 && gap < 0.6) { this.landed = true; m.struck = true; this.foe.shoved(this); } }
    if (this.state === 'drive' && (left < -0.09 || (this.landed && left < 0))) {
      this.state = 'back'; this.t = 0; m.speed = 1.15 / this.slow; this.open = (mv.free !== undefined ? (mv.free - m.t) / m.speed : TUNE.recover) * this.slow + (this.landed ? 0 : T_MISS); this.aside = mv.aim === 'push' ? null : this.landed ? ASIDE.back : ASIDE.missed; if (!this.landed) { this.stats.missed++; this.tell('miss', { line: this.line }); }
    }
  }
  // The recorded blow ends somewhere; he aims somewhere else. From the first moment of the drive the arm goes over to the difference, so that the point arrives where he looked and not beside it.
  lead(a, left, dt, foe) {
    const m = this.man, F = m.fix, c = Math.cos(m.yaw), s = Math.sin(m.yaw), t = Math.max(0, left); const dx = a[0] + foe.vx * t - m.x - m.vx * t, dy = a[1] - m.y, dz = a[2] + foe.vz * t - m.z - m.vz * t, x = dx * c - dz * s, z = dx * s + dz * c, e = this.ends(this.clip); // his own frame: x to his left
    if (left > LATE) { const u = clamp((this.t + dt) / Math.max(0.05, this.t + left - LATE * 0.5)), k = u * u * (3 - 2 * u), w = [x - e[0], dy - e[1], clamp(z - e[2], -0.12, 0.12)], l = Math.hypot(...w), n = k * Math.min(1, MOST / (l || 1)) * Math.exp(13 * dt); for (let i = 0; i < 3; i++) { const g = w[i] * n - F[i]; F[i] += clamp(g, -ARM * dt, ARM * dt); } }
    else { const k = clamp(dt / Math.max(dt, t + 0.02)), y = [(a[0] - m.tip[0]) * c - (a[2] - m.tip[2]) * s, a[1] - m.tip[1]]; for (let i = 0; i < 2; i++) F[i] = clamp(F[i] + clamp(y[i] * k, -ARM * dt, ARM * dt), -MOST, MOST) * Math.exp(13 * dt); }
  }
  // where the point of his weapon is at the end of a recorded blow, in his own frame
  ends(line) {
    const T = (this.tips ??= {}); if (T[line]) return T[line]; const m = this.man, was = m.cur, q = was.slice(), key = m.kit.moves[line].keys[1][1]; m.cur.set(key); const hooks = m.hooks; m.hooks = []; m.solve(0); const x = m.tip[0] - m.x, y = m.tip[1] - m.y, z = m.tip[2] - m.z, c = Math.cos(m.yaw), s = Math.sin(m.yaw); T[line] = [x * c - z * s, y, x * s + z * c]; m.cur.set(q); m.solve(0); m.hooks = hooks; return T[line];
  }
  // while the arm is back the weapon already points at the mark: low for a low blow, high for a high one
  point(dt) { const m = this.man, a = this.foe && this.aim(AIM); if (!a || this.t + (this.state === 'hold' ? 1 : 0) < 0.06) return; const w = m.gear.weapon.length, x = a[0] - m.mid[0], y = a[1] - m.mid[1], z = a[2] - m.mid[2], l = Math.hypot(x, y, z) || 1, low = this.line === 'low' ? clamp((1.1 - a[1] + m.y) * 0.5, 0, 0.35) : 0, k = Math.min(0.5, dt * 14); m.steer(m.tip[0], m.mid[1] + (y / l) * w - low, m.tip[2], k); }
  // The place in the world he strikes at: the part of the other man that his look passes, drawn a little to its middle. Past him when he looks past him; null when he looks away.
  aim(out) {
    const m = this.man, f = this.foe.man, o = this.order, dx = f.x - m.x, dz = f.z - m.z, off = wrap(o.yaw - Math.atan2(dx, dz)); if (Math.abs(off) > 0.5) return null;
    const cp = Math.cos(o.pitch), lx = Math.sin(o.yaw) * cp, ly = Math.sin(o.pitch), lz = Math.cos(o.yaw) * cp, d = lookedAt(f, m.head, lx, ly, lz, out); if (d < AID) return out;
    const far = Math.hypot(dx, dz) / cp; out[0] = m.head[0] + lx * far; out[1] = clamp(m.head[1] + ly * far, f.y + 0.1, f.head[1] + 0.2); out[2] = m.head[2] + lz * far; return out;
  }
  // ---- shield: follows the look, higher and firmer when he covers himself; swings aside with his own blows; sinks when he has no breath
  shield(o, dt, cover) {
    const L = this.man.lean, m = this.man; if (m.modeL === 2) this.shaft(cover); if (m.modeL !== 1) { L.fill(0, 21, 27); return; }
    const c = this.cover, big = this.kind.shieldWeight > 5, tired = clamp((TIRED - this.breath) / TIRED) + 0.4 * (this.wounds.armL ?? 0); this.sag += (tired - this.sag) * Math.min(1, dt * 2); const a = this.aside; if (a) { const s = big ? 1 : 0.85; L[21] = a[0] * s; L[22] = a[1] * s - 0.06 * this.sag; L[23] = 0; L[24] = 0; L[25] = a[2]; L[1] = 0; L[6] = 5 * this.sag; this.rimLow(dt, 0); return; }
    const up = clamp(o.pitch * 2.4 + (big ? 0 : 0.1), -1, 1), k = (0.35 + 0.65 * c) * (this.caught ? NET.bound : 1), side = clamp(o.side, -1, 1), rest = 1 - c; // a man who does not cover himself lets the heavy board rest lower and to his left
    L[21] = side * (big ? 0.14 : 0.24) * k + (big ? 0.18 : 0.17) * rest; L[22] = up * (up > 0 ? (big ? 0.2 : 0.27) : big ? 0.16 : 0.42) * k + 0.05 * c - (big ? 0.2 : 0.15) * rest - 0.13 * this.sag; L[23] = 0.07 * c - 0.05 * rest; L[24] = -up * 9 * k + 5 * this.sag; L[25] = side * 16 * k; L[26] = 0; if (this.caught) { const [x, y, a] = NET.drag; L[21] += x; L[22] += y; L[24] += a; } L[1] = -0.035 * c; L[6] = 4 * c + 5 * this.sag;
    this.rimLow(dt, c);
  }
  // he looks over the rim, and his helmet guards what is above it. While he covers himself the rim stays just under his eyes (duck); at all other times, in his own blows too, further down (sink), or the board would jump up before him and drop again
  rimLow(dt, c) {
    const m = this.man, L = m.lean, p = m.body.plate; m.toDir(p.up, UP); const rim = m.shieldC[1] + Math.abs(UP[1]) * p.hh - m.head[1], rise = 0.08 * clamp((rim - this.rim) / dt, 0, 4), go = (was, over) => clamp(was + over * Math.min(1, dt * (over > 0 ? 16 : 5)), 0, 0.45); this.rim = rim;
    if (c > 0.3) this.duck = go(this.duck, rim + SEE + rise); else this.sink = go(this.sink, rim + LOW + rise); L[22] -= this.duck * c + this.sink * (1 - c);
  }
  // a man with a trident wards off with the shaft
  shaft(cover) { const m = this.man, p = m.kit.moves.parry; if (!p) return; if (cover) { if (m.act !== p && !this.move) m.play('parry', 1.5); else if (m.act === p && m.t >= p.meet) m.speed = 0; } else if (m.act === p && m.speed === 0) m.cancel(0.12); }
  walk(o, dt) {
    const m = this.man, K = this.kind, T = TUNE, c = Math.cos(m.yaw), s = Math.sin(m.yaw), foe = this.foe?.man; let r = clamp(o.right, -1, 1), f = clamp(o.forward, -1, 1); const l = Math.hypot(r, f); if (l > 1) { r /= l; f /= l; }
    let top = K.pace * (1 - 0.32 * this.cover) * (1 - 0.45 * clamp(this.limp)) * (this.spent ? 0.75 : 1); if (this.attacking) top *= this.state === 'drive' ? 0.6 : 0.75; if (this.busy > 0 || this.state === 'back') top *= 0.55; if (this.caught) top *= NET.slow; else if (this.state === 'cast') top *= 0.4; else if (this.state === 'haul') top *= 0.55; f *= f > 0 ? 1 : 0.74; r *= 0.85; m.accel = this.dashWait > T.dash[2] - T.dash[1] - 0.2 ? 20 : 11; // he stops himself after a dash
   
    let vf = f * top, vr = r * top; if (this.dashT > 0) { this.dashT -= dt; vf = this.dashF * T.dash[0]; vr = this.dashR * T.dash[0]; m.accel = 26; }
    if (this.state === 'drive' && foe && !this.landed && this.toward > 0.015) { // he steps into his blow, as far as one step goes
      const d = this.far(), goal = this.line === 'bash' ? this.least() : this.reach(this.line) - 0.12 + (this.passing ? clamp(this.ends('thrust2')[2] - this.ends('thrust')[2], -0.1, 0.3) : 0), gap = d - goal, off = Math.abs(wrap(o.yaw - Math.atan2(foe.x - m.x, foe.z - m.z))); if (off < 0.5 && f > -0.3) { vf = clamp(clamp(gap, -0.3, this.passing ? PASS.step : T.lunge) / (this.toward + 0.03), -1.2, 3.4); m.accel = 24; }
    }
    m.wantX = -vr * c + vf * s; m.wantZ = vr * s + vf * c; this.pace = this.dashT > 0 ? 0 : Math.hypot(vf, vr); this.backs = vf < -0.3; // his left is +x: right is minus
    if (this.pushT > 0) { this.pushT -= dt; m.wantX = this.pushX; m.wantZ = this.pushZ; m.accel = 16; }
    if (foe) { // nobody walks through the other man
      const dx = foe.x - m.x, dz = foe.z - m.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d, room = d - this.least(), v = m.wantX * ux + m.wantZ * uz, his = -(foe.vx * ux + foe.vz * uz), both = Math.max(0, m.vx * ux + m.vz * uz) + his, soon = his > 0.4 && room < (both * both) / (4 * BRAKE), most = Math.max(-1.2, room * (soon ? 3.5 : 7)); /* soon: both come, and only braking hard keeps them apart */ if (soon) m.accel = BRAKE; if (v > most) { m.wantX += ux * (most - v); m.wantZ += uz * (most - v); if (room < 0.05) m.accel = Math.max(26, m.accel); }
    }
  }
  air(dt, cover) {
    const T = TUNE, moving = clamp((this.pace ?? 0) / 1.5), rest = T.breath * this.kind.air * (1 - 0.45 * moving) * (this.sinceBlow < 0.8 ? 0.35 : 1) * (0.55 + 0.45 * (this.strength / 100)) * (0.5 + this.wind / 200); this.breath = clamp(this.breath + (cover ? rest * 0.32 : this.attacking ? (this.state === 'hold' ? -9 : 0) : rest) * dt, 0, Math.min(100, this.wind + 25));
    if (this.breath < 3 || this.wind < T.windLeast + 0.5) this.dregs += dt; if (this.dregs > T.drop && this.breath < 1) return this.beaten('breath'); // nobody goes on for ever on nothing
    const run = (this.pace ?? 0) - T.easy; this.ran = clamp(this.ran + (run > 0 ? dt : -2 * dt), 0, 3); if (run > 0) this.work(run * (0.3 + this.kind.weight / 24) * (this.backs ? T.runBack : T.run) * clamp(this.ran - 0.8) * dt); // a few steps cost nothing, running does
    if (cover) this.work(T.coverCost * (0.2 + this.kind.shieldWeight / 12) * dt); if (this.bleeding > 0) { this.strength -= this.bleeding * dt; if (this.strength <= 0) this.beaten('wounds'); }
  }
  pushed(x, z, v, t) { this.pushX = x * v; this.pushZ = z * v; this.pushT = t; }
  // No breath left to stand up against this blow. True when that ends his fight: the more he has spent for good, the sooner.
  empty() { if (this.wind > TUNE.collapse || this.breath > 0.5 + (TUNE.collapse - this.wind) * TUNE.sink + Math.max(0, this.dregs - 10) * TUNE.dregs) return false; this.beaten('breath'); return true; }

  // ---- after his figure has moved: what did the blade meet?
  after(dt) {
    this.blade.follow(dt); if (this.state !== 'drive' || this.landed || !this.foe || this.foe.gaveUp || this.line === 'bash') return; const m = this.man; if (m.t < this.top + (this.move.hit - this.top) * 0.35) return;
    const h = this.blade.meets(this.foe.man, !!BLOWS[this.line].edge); if (!h) return; this.landed = true; m.struck = true; this.foe.struck(this, h);
  }
  // a blade arrives at this man
  struck(by, h) {
    const m = this.man, a = by.man, b = BLOWS[by.line], dx = m.x - a.x, dz = m.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, k = b.force * (0.7 + 0.6 * by.charge) * (by.spent ? 0.7 : 1);
    if (h.what === 'shield' || h.what === 'shaft') {
      const turned = this.coverT < TUNE.parry * (this.kind.shieldWeight > 5 ? 1 : 1.3) && Math.max(Math.abs(h.u), Math.abs(h.v)) < MIDDLE; // a light shield is quicker
      by.stats.blocked++; m.jolt(ux * k * (turned ? 0.35 : 0.8), h.v > 0.3 ? -0.3 : 0.2, uz * k * (turned ? 0.35 : 0.8), 1); m.vel[25] += h.u * 90 * k; a.jolt(-ux * 0.45, 0.1, -uz * 0.45, 1);
      if (turned) { this.stats.parried++; by.foiled(ux, uz); this.breath = Math.min(100, this.breath + 6); this.tell('parry', { ...h, by, k }); return; }
      this.work(TUNE.blockCost * k * (this.cover > 0.5 ? 1 : 1.35) * (this.kind.shieldWeight > 5 ? 0.9 : 0.95)); this.tell('block', { ...h, by, k }); if (a.gear.weapon.length > 1) this.pushed(ux, uz, 0.9, 0.2); // a long point against the board holds a man off
      if (!this.empty() && this.breath <= 0) this.stagger(ux, uz, 0.7); return;
    }
    const armour = this.kind.armour[h.what] ?? 0, raw = TUNE.harm * b.harm * (by.kind.point ?? 1) * (0.65 + 0.7 * by.charge) * PLACE[h.what] * (1 - armour) * (by.spent ? 0.75 : 1) * rnd(0.9, 1.1), wound = TUNE.deep * (1 - Math.exp(-raw / TUNE.deep)), bare = wound > 7; by.stats.hits++; this.stats.taken++; this.strength -= wound; this.wounds[h.what] = clamp((this.wounds[h.what] ?? 0) + wound / 40); if (bare) this.bleeding = Math.min(0.9, this.bleeding + wound * 0.006);
    const late = this.state === 'drive' && !this.landed && this.toward < TUNE.late, stun = armour > 0.8 ? 0.22 : 0.42, leg = /thigh|shin/.test(h.what), n = HURT[h.what]; // his own blow is as good as there: both are hit
    if (late) this.sore = stun; else {
      if (this.attacking) m.cancel(0.08); this.end(stun); this.aside = armour > 0.8 ? null : ASIDE.back; this.reel = stun; if (this.has(n)) m.play(n, 1); else if (!leg || bare) m.play(rnd() < 0.5 && this.has('hit1') ? 'hit1' : 'hit2', 1.1); this.pushed(ux, uz, 0.9 * k, 0.16);
    }
    this.work((armour > 0.8 ? 3.5 : 8) * k); m.jolt(ux * k, leg ? -0.4 : 0.2, uz * k, armour > 0.8 ? 0.55 : 0.9); a.jolt(-ux * 0.25, 0, -uz * 0.25, 1); this.tell(armour > 0.8 ? 'armour' : 'wound', { ...h, by, k, wound, bare }); if (this.strength <= 0) this.beaten('wounds'); else this.empty();
  }
  entangle(net) { entangle(this, net); }
  foiled(ux, uz) { const m = this.man; if (this.has('foiled')) m.play('foiled', 1); else { m.vel[13] += 1.6; m.vel[12] += 2.4; m.vel[14] -= 3; m.vel[15] -= 200; } this.end(T_FOILED); this.reel = T_FOILED; this.aside = ASIDE.foiled; this.work(8); this.pushed(-ux, -uz, 0.7, 0.14); this.tell('foiled'); }
  stagger(ux, uz, t) { const m = this.man; m.cancel(0.08); if (this.has('stagger')) m.play('stagger', 1.2); this.end(t); this.reel = t; this.aside = ASIDE.stagger; this.pushed(ux, uz, 1.5, 0.28); this.tell('stagger'); }
  // thrown back: he stumbles away from the shove, if that is behind him
  thrown(ux, uz, t) { const m = this.man; if (!this.has('pushed') || ux * Math.sin(m.yaw) + uz * Math.cos(m.yaw) > -0.7) return this.stagger(ux, uz, t); this.end(t * 1.25); this.reel = t * 1.25; this.aside = ASIDE.stagger; m.play('pushed', 1.15); this.tell('stagger', { thrown: true }); }
  shoved(by) {
    const m = this.man, a = by.man, dx = m.x - a.x, dz = m.z - a.z, l = Math.hypot(dx, dz) || 1, heavy = clamp(push(by.kind) / push(this.kind), 0.7, 1.4), firm = (this.cover > 0.5 && this.breath > 25) || this.sinceShove < TUNE.braced || by.spent; this.sinceShove = 0; this.work((firm ? 8 : 13) * heavy); m.jolt((dx / l) * 1.3, 0.1, (dz / l) * 1.3, firm ? 0.7 : 1.1); this.tell('shove', { by, firm, at: [(m.x + a.x) / 2, m.y + 1.1, (m.z + a.z) / 2] });
    if (firm) { this.pushed(dx / l, dz / l, 0.9, 0.2); by.busy = Math.max(by.busy, 0.45); return; } if (this.empty()) return; this.thrown(dx / l, dz / l, 0.55 * heavy);
  }
  beaten(why = 'wounds') { if (this.gaveUp) return; this.strength = Math.max(0, this.strength); this.gaveUp = true; this.why = why; this.man.cancel?.(); this.end(9); this.aside = null; this.tell('beaten', { why }); }
}
