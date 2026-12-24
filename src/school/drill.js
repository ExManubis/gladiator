// A lesson on the sand. It takes the place of a Bout (src/fight/bout.js) for play.js and keeps its rules for men, trainer and fence, but nobody loses heart, bleeds or dies here:
// the weapons are of wood. Runs the steps of lessons.js, the partner who gives the player what the step needs, and the post. No three.js here: tools/school/lesson_check.mjs plays it through.
// Every number is S.
import { BONE, clamp, wrap, rnd } from '../arena_man.js';
import { Bout } from '../fight/bout.js';
import { order } from '../fight/fighter.js';
import { KINDS } from '../fight/kinds.js';
import { Mind } from '../fight/mind.js';

export const POST = { high: 1.78, r: 0.095 };
const SAY = 1.0, BETWEEN = 1.3, SLOW = 25, OPEN = 60, HEAL = 14; // seconds: before a step counts, between two steps, before the hint, before he may go on without it; breath a second he gets back more than in a fight
const REST = 1.7;                                                // seconds they step apart after a touch
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), turn = (a, x, z) => Math.atan2(x - a.x, z - a.z);

// ---- the post, as something a Fighter can have before him: every part of a body lies on its axis, at the height it has in a man
const LATE = [0.4, 0.55, 0.7], SLOWER = 2.91; // S  the lesson of turning aside: how fast the time runs in which a raised shield still turns a blow, by successes; how much slower his blow comes
const SPAR = { murmillo: 0.12, thraex: 0.12, secutor: 0.12, retiarius: 0 }; // S  skill of the partner in the practice bout, by the man of the player: SEED=1..8 SKILL=0.12 node tools/school/lesson_check.mjs TYPE spar
const HEIGHT = { head: 1.55, neck: 1.42, spine_03: 1.32, spine_02: 1.12, pelvis: 0.92, upperarm: 1.3, lowerarm: 1.1, hand: 0.95, thigh: 0.88, calf: 0.48, foot: 0.08 }, BY = [];
for (const n in BONE) { const k = Object.keys(HEIGHT).find((h) => n === h || n.startsWith(`${h}_`)); if (k) BY[BONE[n]] = HEIGHT[k]; }
export class Post {
  constructor(x, z, y, lesson) {
    const at = (h) => new Float64Array([x, y + h, z]); this.lesson = lesson; this.kind = { ...KINDS.murmillo, armour: {}, shieldWeight: 0, name: 'post' }; this.order = order(); this.state = 'free'; this.cover = this.reel = this.t = this.limp = 0; this.breath = this.strength = 100; this.attacking = this.gaveUp = false; this.caught = this.nets = null; this.wounds = {}; this.stats = { taken: 0 };
    this.man = { post: true, kind: 'post', x, y, z, vx: 0, vz: 0, yaw: 0, modeL: 0, modeR: 0, hasShield: false, fatigue: 0, shown: true, head: at(HEIGHT.head), chest: at(HEIGHT.spine_03), kit: { moves: {} }, gear: null, world(b, p, out) { out[0] = x; out[1] = y + (BY[b] ?? 1); out[2] = z; return out; }, jolt() {} };
  }
  struck(by, h) { const a = by.man, l = gap(a, this.man) || 1, ux = (this.man.x - a.x) / l, uz = (this.man.z - a.z) / l; by.stats.hits++; a.jolt(-ux * 0.45, 0.1, -uz * 0.45, 1); this.lesson.event('post', by, { by, at: h.at, y: h.at[1] - this.man.y, what: h.what, line: by.line, charge: by.charge, k: 0.7 + 0.6 * by.charge }); }
  shoved(by) { this.lesson.event('post', by, { by, at: [this.man.x, this.man.y + 1.1, this.man.z], y: 1.1, what: 'chest', line: 'bash', charge: 0, k: 1 }); }
  entangle() {} foiled() {} far() { return 9; } reach() { return 0; } least() { return 0.5; }
}

// ---- the partner: gives the player what the step needs, slowly and with open eyes. what: the word `foe` of the step
const GIVE = { thrusts: ['thrust', 'over'], mixed: ['over', 'low', 'thrust'], jabs: ['thrust', 'low'], opens: ['thrust', 'over'] }, WIDE = 0.75, AIM = { thrust: -0.12, over: 0.08, low: -0.42 };
// WIDE: he has struck too far, and his shield stands beside him: radians
export class Partner {
  constructor(fighter, lesson) { Object.assign(this, { f: fighter, L: lesson, what: 'away', t: 0, next: 2, blow: null, n: 0, spar: new Mind(fighter, { skill: globalThis.SPAR_SKILL ?? SPAR[lesson.me.man.kind] }), net: 0 }); }
  set(what) { this.what = what; this.t = 0; this.next = 1.6; this.blow = null; this.net = 0; this.f.order = Object.assign(this.f.order, order()); if (what === 'spar') this.spar.reset(); this.fright = 0; }
  think(dt) {
    const f = this.f, m = f.man, e = this.L.me.man, w = this.what; this.t += dt; if (this.L.calm) return this.stand(e, 3.0); if (w === 'spar') { this.spar.think(dt); if (f.caught) { f.order.yaw = turn(m, e.x, e.z) + WIDE; f.order.dash = (this.under = (this.under ?? 0) + dt) > 2.6; } else this.under = 0; return; } // S  the net drags his shield aside, and he takes his time: without that a scripted retiarius lost seven of eight
    const o = Object.assign(f.order, order()); o.yaw = turn(m, e.x, e.z); o.pitch = -0.1; if (f.caught) { const held = this.L.step?.id === 'caught'; if (held) o.yaw += WIDE; o.dash = held ? this.t % 5 < 0.1 : this.t % 0.5 < 0.1; return; } // the net drags his shield aside
    if (w === 'away') return this.stand(e, 0, true);
    if (w === 'open') {
      // The short sword lesson starts inside the points. The trident
      // partner must not keep retreating to his own striking distance.
      const distance = this.L.step.id === 'stay' ? this.L.me.reach() - .12 : f.reach() + .15;
      return this.stand(e, distance);
    }
    if (w === 'stand') return this.stand(e, f.reach() + .5); if (w === 'flinch') { this.stand(e, 1.75); f.order.cover = (this.fright -= dt) > 0; f.order.pitch = 0.1; return; } if (w === 'cover') { this.stand(e, 1.75); f.order.cover = true; return; }
    if (w === 'slow' || w === 'comes') { this.keep(e, w === 'slow' ? 2.7 : 1.5, w === 'slow' ? 0.45 : 0.6); if (w === 'comes') { if (!this.blow && this.t % 3.4 > 1.3) { f.order.yaw += WIDE; f.order.pitch = 0; } else this.strikes(dt, ['thrust'], 3.4); } return; } // he comes carelessly, and his shield swings aside now and then
    if (w === 'net' || w === 'catch') return this.throws(dt, e, w === 'catch');
    // Close decisively for the unshielded pupil, who waits outside
    // sword range for the cue to dodge. Avoid a deadlock at the edge.
    const approach = w === 'opens' && !this.L.me.man.hasShield;
    this.keep(e, f.reach() - (approach ? .25 : .02), approach ? 1 : .8);
    this.strikes(dt, GIVE[w] ?? GIVE.thrusts, w === 'jabs' ? 2.2 : 2.6);
  }
  stand(e, d, aside = false) { const o = Object.assign(this.f.order, order()), m = this.f.man; o.yaw = turn(m, e.x, e.z); o.pitch = -0.1; if (aside) { const [x, z] = this.L.wait, l = Math.hypot(x - m.x, z - m.z); if (l > 0.35) { const a = Math.atan2(x - m.x, z - m.z) - m.yaw, k = Math.min(1, l) * 0.8; o.forward = Math.cos(a) * k; o.right = -Math.sin(a) * k; } return; } this.keep(e, d, 0.7); }
  keep(e, d, top) { const m = this.f.man, l = gap(m, e), v = clamp((l - d) * 1.8, -top, top); this.f.order.forward = Math.abs(l - d) < 0.12 ? 0 : v; }
  // a blow that can be read: the arm goes back, waits, and comes
  strikes(dt, lines, every) {
    const f = this.f, o = f.order; if (this.blow) { const b = this.blow; b.t += dt; o.line = b.line; o.pitch = AIM[b.line] ?? -0.1; o.forward = Math.max(0, o.forward) * 0.5; o.strike = b.t < b.hold; if (this.L.step?.id === 'parry' && f.state === 'hold') f.slow = SLOWER; const open = this.what === 'opens' && b.t > b.hold + 0.25; if (open) { o.yaw += WIDE; o.forward = 0; } if (b.t > b.hold + (this.what === 'opens' ? 1.9 : 0.9)) this.blow = null; return; }
    if ((this.next -= dt) > 0 || f.state !== 'free' || f.busy > 0 || gap(f.man, this.L.me.man) > f.reach() + 0.25) return; const list = lines.filter((l) => f.has(l)), line = list[this.n++ % list.length] ?? f.kind.line[0]; this.next = every * rnd(0.85, 1.2); this.blow = { line, t: 0, hold: 0.55 };
  }
  throws(dt, e, sure) { // sure: he stands too far off to be escaped only by luck, and the lesson sees to it that the net falls true
    const f = this.f, N = f.nets, o = f.order; this.keep(e, 3, 0.8); if (!N) return; if (f.state === 'cast') { o.net = f.t < 0.35; if (sure) this.L.me.man.accel = 4; return; } if (/lies|haul/.test(N.state)) { o.net = f.state !== 'haul' && this.t % 0.6 < 0.1; if (f.state === 'haul') o.forward = 0; return; }
    if (N.state === 'on') return; if ((this.next -= dt) > 0 || !N.ready || f.state !== 'free' || f.busy > 0) return; const d = gap(f.man, e); if (d > 1.9 && d < 3.9) { o.net = true; this.next = 2.4; }
  }
}

// ---- the lesson
export class Lesson extends Bout {
  // o: { lesson: of lessonOf(), place: of place.js or null, post: [x, z], wait: [x, z] where the partner stands aside, can(name), tell(kind, data) }. The rest is what a Bout gets.
  constructor(args, o) {
    super({ ...args, quick: true, alone: true }); Object.assign(this, { lesson: o.lesson, place: o.place ?? null, wait: o.wait ?? [args.at[0] + 5, args.at[1] - 5], hear: o.tell ?? (() => {}), t: 0, i: -1, count: 0, faults: 0, lost: 0, mem: {}, calm: false, finished: false, step: null, since: 0, gapT: 0, holdT: 0, hinted: false, open: false });
    this.me = this.fighters[this.player]; this.foe = this.fighters[1 - this.player]; this.can = (n) => this.me.has(n) && (o.can?.(n) ?? true); this.partner = new Partner(this.foe, this); this.minds[1 - this.player] = this.partner; this.minds[this.player] = null;
    this.post = new Post(...(o.post ?? [args.at[0] - 6, args.at[1] - 6]), this.me.man.y, this); const real = this.me.struck; this.me.struck = (by, h) => real.call(this.me, by, this.step?.id === 'parry' && h.what === 'shield' ? { ...h, u: h.u * 0.7, v: h.v * 0.7 } : h); /* while he learns to turn a blow aside, the middle of the shield is larger; Bout.end takes this away again */ this.steps = this.lesson.steps.filter((s) => !s.if || s.if(this));
    this.hid = []; for (const m of [...this.world.staff, this.refs[1]?.m]) if (m) { this.hid.push([m, m.shown]); m.shown = false; } this.refs.length = 1; if (this.steps[0]?.post) { const m = this.me.man, p = this.post.man; m.place(args.at[0], args.at[1], turn({ x: args.at[0], z: args.at[1] }, p.x, p.z) + 0.4); this.foe.man.place(...this.wait, turn({ x: this.wait[0], z: this.wait[1] }, ...args.at)); } this.state = 'fight'; this.shape(); for (const f of this.fighters) f.man.guard(0.4); this.advance();
  }
  // what a step may ask
  get target() { return this.step?.post ? this.post : this.foe; }
  get gap() { return gap(this.me.man, this.target.man); }
  get cover() { return this.me.cover; }
  get offPost() { const m = this.me.man, p = this.post.man; return Math.abs(wrap(this.me.order.yaw - turn(m, p.x, p.z))); }
  steady(s, yes, dt) { this.holdT = yes ? this.holdT + dt : 0; return this.holdT >= s; }
  free() { this.freeT = 2.2; }                                                  // the net has done its work: he is let out of it
  apart(s = REST) { this.calm = true; if (this.foe.caught) this.freeT = 0.3; this.calmT = s; this.hear('apart', {}); }

  advance() {
    this.i++; this.count = 0; this.mem = {}; this.since = 0; this.holdT = 0; this.hinted = this.open = false; this.gapT = 0; this.step = this.steps[this.i] ?? null; if (!this.step) return this.over(); const s = this.step; this.calm = false; this.me.foe = s.post ? this.post : this.foe; this.partner.set(s.foe); s.begin?.(this); this.hear('step', { step: s, i: this.i, of: this.steps.length });
  }
  over() { if (this.finished) return; this.finished = true; this.me.foe = this.foe; this.partner.set('away'); const spar = this.lesson.id === 'spar'; this.report = { lesson: this.lesson.id, passed: spar ? this.count0 >= 3 : (this.skipped ?? 0) < this.steps.length / 2, score: spar ? clamp((this.count0 - Math.min(3, this.lost) / 2 + 1.5) / 4.5) : clamp(1 - 0.05 * this.faults - 0.8 * ((this.skipped ?? 0) / this.steps.length), 0.1, 1) }; this.hear('done', this.report); }
  // the player goes on without having done it
  skip() { if (!this.step || this.gapT > 0) return false; this.skipped = (this.skipped ?? 0) + 1; this.advance(); return true; }
  judge_(r) {
    const s = this.step; if (!s || this.finished || this.gapT > 0 || r === undefined || (this.since < SAY && r !== true)) return; if (typeof r === 'string') return this.hear('remark', { step: s, text: r });
    if (r) { this.count++; this.fails = 0; this.hear('good', { step: s, count: this.count }); if (this.count >= s.n) { this.count0 = this.count; this.gapT = BETWEEN; } }
    else { this.faults++; this.fails = (this.fails ?? 0) + 1; this.hear('fault', { step: s, fails: this.fails }); if (s.foe === 'spar') { if (this.lost >= s.n) { this.count0 = this.count; this.gapT = BETWEEN; } } else if (this.fails % 3 === 1) this.hint(); }
  }
  hint() { if (!this.step?.hint) return; this.hinted = true; this.hear('hint', { step: this.step }); }

  // ---- in place of the course of a bout
  update(dt) { this.t += dt; this.s += dt; this.fight(dt); for (const f of this.fighters) this.fence(f.man); return false; }
  fight(dt) {
    const s = this.step; this.fought += dt; if (this.calm && (this.calmT -= dt) <= 0) { this.calm = false; this.hear('go', {}); } this.partner.think(dt);
    for (const f of this.fighters) { f.wind = 100; f.dregs = 0; f.bleeding = 0; f.strength = 100; if (s?.id !== 'breath') f.breath = Math.min(100, f.breath + HEAL * dt); }
    this.steer(dt, this.player, this.calm ? ['strike', 'bash', 'net'] : s?.post ? ['net'] : []); this.foe.before(dt); if (s?.id === 'parry' && this.me.coverT < 90 && this.me.coverT > 0) this.me.coverT -= dt * (1 - LATE[Math.min(this.count, 2)]); if (this.calm) this.part(2.4);
    if (this.freeT > 0 && (this.freeT -= dt) <= 0 && this.foe.caught) { this.foe.order.dash = true; this.foe.caught.t = 9; }
    this.trainer(dt); if (!s) return; if (this.gapT > 0) { if ((this.gapT -= dt) <= 0) this.advance(); return; }
    this.since += dt; if (this.since > (s.slow ?? SLOW) && !this.hinted) this.hint(); if (!this.open && s.foe !== 'spar' && this.since > (s.slow ?? SLOW) + OPEN - SLOW) { this.open = true; this.hear('open', { step: s }); }
    if (this.since > 0.3) this.judge_(s.tick?.(dt, this) || undefined);
  }
  // the trainer stands where the player sees him and is not in the way
  trainer(dt) {
    const r = this.refs[0], m = this.me.man, t = this.target.man; if (!this.step?.post) return r.attend(dt, m, this.foe.man, null); const u = turn(t, m.x, m.z), side = this.side ??= 1; if ((this.moveT = (this.moveT ?? 0) - dt) < 0) { this.moveT = 2.5; this.spot = [t.x + Math.sin(u - 1.15 * side) * 1.7, t.z + Math.cos(u - 1.15 * side) * 1.7]; } r.go(...this.spot, m, 'watch', 1.4); if (this.place) this.place.block(r.m);
  }
  fence(m) { if (this.place) this.place.block(m); else super.fence(m); const p = this.post.man, x = m.x - p.x, z = m.z - p.z, l = Math.hypot(x, z) || 0.01; if (l < 0.62) { const out = (m.wantX * x + m.wantZ * z) / l, least = (0.62 - l) * 5; if (out < least) { m.wantX += (x / l) * (least - out); m.wantZ += (z / l) * (least - out); } } }
  event(kind, who, data = {}) {
    // The post has several hit volumes. A slash can cross three in one drive.
    // Score it once so the second volume cannot fault the next instruction.
    if (who === this.me && kind === 'drive') this.postHit = false;
    if (who === this.me && kind === 'post') {
      if (this.postHit) return;
      this.postHit = true;
    }
    if (kind === 'beaten') { who.gaveUp = false; who.breath = Math.max(who.breath, 30); who.strength = 100; return; } let k = kind; if (kind === 'wound') { k = 'touch'; who.strength = 100; who.wounds = {}; who.bleeding = 0; } // wood: it hurts, it does not cut
    if (kind === 'feint' && who === this.me) this.partner.fright = 0.8; if (this.calm && /touch|armour|block|parry/.test(k)) return; this.on?.(k, who, { ...data, wound: k === 'touch' ? 0 : data.wound, bare: false }); if (this.step?.on && !this.calm) this.judge_(this.step.on(k, who, data, this));
  }
  yield() { if (this.step?.foe !== 'spar' || this.gapT > 0) return false; this.lost = this.step.n; this.count0 = this.count; this.gapT = BETWEEN; return true; }
  beaten() {} warn() {} stop() {}
  get steers() { return true; } set steers(v) { /* always his own body here */ }
  end() { this.me.foe = this.foe; super.end(); for (const [m, was] of this.hid ?? []) m.shown = was; }
}
