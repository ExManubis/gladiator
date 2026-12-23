// The opponent: decides for one man by writing his order, as the player does with his hands. No three.js here.
// He knows only what a man could see, and he knows it late: every look at the other man goes through see(), which answers with a picture that is a fifth to a third of a second old.
// Every number is S (assumed) and was tuned with tools/fight/sim.mjs.
import { clamp, wrap, rnd } from '../arena_man.js';
import { BLOWS, PARTS_OF_BODY } from './kinds.js';
import { partAt } from './contact.js';

const LATE = [0.41, 0.29], TIRED_LATE = 0.07;    // seconds: how old his picture is at skill 0, how much better at skill 1, and how much worse without breath
const LOOK = 1 / 45, KEEP = 32;                  // he takes a picture this often, and remembers so many
const HAND = 0.02, RAW = 0.24;                   // seconds that a finger or a wrist needs for a tap; a raw man (skill 0) keeps his arm back so much longer before every blow, and it can be read
const INSIDE = 2;                              // S  how much more often a man with a short blade goes in when the other has a long one: at the other's distance he only loses
const SPREAD = [0.25, 1.25];                     // S  the lowest level of the game, and how much further than their numbers say the others lie above it
const WALK = 1.7;                                // S  seconds after which he stops for a moment, however far he still has to go
const TARGETS = ['neck', 'chest', 'belly', 'armR', 'armL', 'thighL', 'thighR', 'head', 'shinR', 'shinL'], PLACE = Object.fromEntries(PARTS_OF_BODY.map(([n, , , , k]) => [n, k]));
// Where a blow comes from: metres to his right, up, forward, and how far beside the board it must pass. Found by trying 260 single blows for each pair and line: tells right what the board stops in 90 of 100.
const FROM = {
  straight: { thrust: [0.3, 1.2, 0.1, 0.05], low: [0.3, 0.8, 0.3, 0.05], over: [0.3, 1.7, 0.3, 0.1] }, bent: { thrust: [0.3, 1.4, 0.1, 0.05], low: [0.3, 1.3, 0.3, 0.05], over: [0.4, 1.6, 0.3, 0.05], cut: [0.4, 1.4, 0.7, 0] },
  long: { thrust: [0.1, 0.9, 0.7, 0], low: [0.1, 0.7, 0.7, 0], over: [0.2, 1.8, 0.7, 0.1] },
};
const HIGH = { thrust: 0.05, low: -0.4, over: 0.4, cut: 0.2 }, AT = { thrust: 0, low: 0, over: 0, cut: 0.6 }, ACROSS = -0.9; // where a shield belongs against it: pitch and side of the order. A bent blade comes from the other's right hand, round the board to his left; across: a low trident seeks the right thigh, which the board leaves open

// How each type fights. out: metres he keeps beyond the other man's reach while he waits. fire: attacks a second when he is in the mood. close: how much he likes to be near.
// shy: how readily he springs back from a man who got inside his point. answers to a drawn arm: board, void (back out), slip (aside), hit (strike into it), shove. hold, feint, combo, bash: shares. guard: share of the time near the other man with the shield up. calm: [how often he steps off after an exchange and looks the other over, least and most seconds of it]. rest: breath at which he wants to rest.
export const STYLES = {
  murmillo: { out: 0.4, fire: 0.42, round: 0.25, board: 0.72, void: 0.1, slip: 0.03, hit: 0.12, shove: 0.12, hold: 0.25, feint: 0.12, combo: 0.32, bash: 0.3, guard: 0.6, calm: [0.85, 1.8, 4.5], rest: 30, retire: 0.5, like: { thrust: 1.25, low: 1.05, over: 0.85 } },
  secutor: { out: 0.1, fire: 1.2, round: 0.12, board: 0.75, void: 0.02, slip: 0.08, hit: 0.2, shove: 0.3, hold: 0.15, feint: 0.08, combo: 0.6, bash: 0.55, guard: 0.6, calm: [0.35, 0.8, 2], rest: 24, retire: 0.12, like: { thrust: 1.2, low: 1.1, over: 0.9 } },
  provocator: { out: 0.35, fire: 0.55, round: 0.3, board: 0.8, void: 0.14, slip: 0.06, hit: 0.1, shove: 0.06, hold: 0.28, feint: 0.18, combo: 0.32, bash: 0.18, guard: 0.6, calm: [0.7, 1.4, 3.6], rest: 34, retire: 0.45, like: { thrust: 1.2, low: 1, over: 0.95 } },
  thraex: { out: 0.15, fire: 0.6, round: 0.6, board: 0.72, void: 0.15, slip: 0.18, hit: 0.2, shove: 0.02, hold: 0.2, feint: 0.25, combo: 0.45, bash: 0.06, guard: 0.5, calm: [0.6, 1, 2.6], rest: 28, retire: 0.3, like: { cut: 1.35, over: 1.1, thrust: 0.9, low: 0.9 } },
  hoplomachus: { legs: 1.8, stop: 0.4, out: 0.7, fire: 0.6, round: 0.35, board: 0.45, void: 0.36, slip: 0.12, hit: 0.4, shove: 0.02, hold: 0.05, feint: 0.08, combo: 0.28, bash: 0.03, guard: 0.45, calm: [0.65, 1.2, 3.2], rest: 30, retire: 0.9, like: { over: 1.1, low: 1.1 } },
  retiarius: { shy: 1.3, legs: 1.8, stop: 0.5, out: 0.9, fire: 0.52, round: 0.45, board: 0.12, void: 0.6, slip: 0.35, hit: 0.2, shove: 0, hold: 0.15, feint: 0.25, combo: 0.35, bash: 0, guard: 0, calm: [0.65, 1, 3], rest: 32, retire: 0.9, like: { low: 1.1, thrust: 1.05 } },
};
// The net (src/fight/nets.js). rate: casts a second when the distance is right. haul: how readily he goes to fetch it. safe: metres beyond the other's reach at which he dares to. bold: how much more a man attacks whose foe has no net in his hand.
const CAST = { rate: 0.3, haul: 1.1, safe: 1.0, bold: 1.5, near: 2.3, far: 3.9, lull: [7, 16] };
const shot = () => ({ t: -9, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, state: 'free', line: null, age: 0, cover: 0, reel: false, tired: 0, limp: 0, board: false, net: '', caught: false, c: new Float64Array(3), n: new Float64Array(3), ac: new Float64Array(3), up: new Float64Array(3), hw: 0, hh: 0, parts: TARGETS.map(() => new Float64Array(3)) });
const HEAD = TARGETS.indexOf('head'), HELMET = -9, SURE = { neck: 0.45, head: 0.8, armR: 0.6, armL: 0.75 }, BOARD = 0.3; // how often a blow at so small a mark arrives there; worth of a blow that only shakes the shield
const V = new Float64Array(3), pick = (list) => { let s = 0; for (const [, w] of list) s += Math.max(0, w); let r = rnd(s); for (const [n, w] of list) if ((r -= Math.max(0, w)) <= 0) return n; return list[0][0]; };

export class Mind {
  // style: a name or an object as in STYLES. mood: 0..1, how loud the house wants blood; the bout may write it at any time. place: [x, z, r] where he would like the fight to stay
  constructor(fighter, { skill = 0.5, style = null, mood = 0.5, place = null } = {}) {
    skill = clamp(SPREAD[0] + (skill - SPREAD[0]) * SPREAD[1]); Object.assign(this, { f: fighter, skill, style: typeof style === 'string' ? STYLES[style] : style ?? STYLES[fighter.man.kind] ?? STYLES.murmillo, mood, place }); fighter.skill = skill; this.wit = 1 - (1 - skill) ** 1.6; /* S  how well he reads the other man: most of it is learned in the first years */ this.from = fighter.man.gear.weapon.length > 1 ? FROM.long : fighter.man.kit.moves.cut ? FROM.bent : FROM.straight; this.reset();
  }
  reset() {
    this.now = 0; this.pics = Array.from({ length: KEEP }, shot); this.last = 0; this.lookT = 0; this.lull = 0; this.walked = 0; this.saw = 'free'; this.sawReel = false; this.path = []; this.stand = rnd(0.3, 1); this.mode = 'wait'; this.modeT = 0; this.plan = null; this.next = null; this.guard = null; this.nextT = 0; this.calm = 0; this.turn = rnd() < 0.5 ? -1 : 1; this.drift = rnd(6);
    this.habit = { thrust: 1, low: 1, over: 1, cut: this.f.foe?.man.kit.moves.cut ? 1 : 0, bash: 0.5 }; this.heart = rnd(0.8, 1.2); this.hurt = 0; this.threat = 0; this.yaw = this.f.man.yaw; this.pitch = 0; this.err = [0, 0]; this.tap = 0; this.quiet = 0; this.was = this.f.state; this.resting = false; this.caught = 0; this.reeled = 0; this.parries = 0; this.missed = 0; this.known = 100; this.chance = 0; this.wide = 0; this.flees = 0; this.netT = rnd(3, 9); this.net = null; this.sawNet = ''; this.under = false; this.round = 0;
  }
  // ---- eyes: a picture now, to be known later
  look(dt) {
    if ((this.lookT -= dt) > 0) return; this.lookT = LOOK; const e = this.f.foe, o = e.man, p = this.pics[(this.last = (this.last + 1) % KEEP)]; p.t = this.now; p.x = o.x; p.z = o.z; p.vx = o.vx; p.vz = o.vz; p.yaw = o.yaw; p.state = e.dashT > 0 ? 'dash' : e.state; p.line = e.attacking || e.state === 'back' ? e.line : null; p.age = e.t; p.cover = e.cover; p.reel = e.reel > 0; p.tired = o.fatigue; p.limp = e.limp; p.board = o.modeL === 1; p.net = e.nets?.state ?? ''; p.caught = !!e.caught;
    if (p.board) { const b = o.body.plate; p.c.set(o.shieldC); o.toDir(b.n, p.n); o.toDir(b.ac, p.ac); o.toDir(b.up, p.up); p.hw = b.hw; p.hh = b.hh; } TARGETS.forEach((n, i) => partAt(o, n, p.parts[i]));
  }
  see() { const t = this.now - (LATE[0] - LATE[1] * this.skill + TIRED_LATE * this.f.man.fatigue); let best = this.pics[this.last]; for (let i = 0; i < KEEP; i++) { const p = this.pics[(this.last + KEEP - i) % KEEP]; if (p.t < -1) break; best = p; if (p.t <= t) break; } return best; }

  // ---- each step
  think(dt) {
    const f = this.f, o = f.order; this.now += dt; this.dt = dt; this.look(dt); const s = this.see(), m = f.man, lag = this.now - s.t, ex = s.x + s.vx * lag * 0.7, ez = s.z + s.vz * lag * 0.7, d = Math.hypot(ex - m.x, ez - m.z); this.s = s; this.d = d; this.ex = ex; this.ez = ez; this.lag = lag;
    const away = (s.vx * (ex - m.x) + s.vz * (ez - m.z)) / (d || 1); this.flees = clamp((this.flees ?? 0) + (away > 0.45 && d > f.reach() ? dt * 0.4 : -dt * 0.4)); this.quiet += dt; this.nextT -= dt; this.modeT -= dt; this.threat -= dt; this.calm -= dt; this.lull -= dt; o.dash = false; o.bash = false; o.yield = false; o.cover = false; o.strike = false; o.net = false; o.side = 0;
    this.feel(dt); this.watch(s, d); this.strike(dt, o); if (!this.plan && f.state === 'free' && this.nextT < 0) this.choose(s, d); this.shield(o, d); this.feet(dt, o, d); if (f.nets) this.fisher(dt, o, s, d); if (f.foe.nets) this.prey2(dt, o, s, d); this.gaze(dt, o);
  }
  // ---- the net, for the man who has it
  fisher(dt, o, s, d) {
    const f = this.f, N = f.nets, st = N.state, k = this.wit; this.netT -= dt; if (this.net && f.state !== 'cast') this.net = null;
    if (f.state === 'cast') { const n = this.net; if (n && !N.gone) { n.t += dt; o.net = n.t < n.hold; if (s.state === 'dash' && n.t < n.hold && rnd() < k * 6 * dt) n.hold = Math.min(0.85, n.t + 0.35); } return; } // he waits when the other jumps too soon
    const safe = d > f.foe.reach() + CAST.safe; if (f.state === 'haul') { if (d < f.foe.reach() + 0.45 || (s.state === 'drive' && d < f.foe.reach() + 0.8)) { this.leap = [this.turn * rnd(0.1, 0.8), -1]; o.dash = true; this.set('out', 0.6); this.netT = rnd(0.8, 2); } return; }
    if (s.caught && !this.had) { this.had = true; this.guard = null; this.lull = 0; this.set('in', 1.8); this.chance = this.now + 1.8; this.nextT = 0.05; } else if (!s.caught) this.had = false;
    if (f.state !== 'free' || f.busy > 0 || this.plan || this.netT > 0) return;
    if (st === 'held') { if (d < CAST.near || d > CAST.far || f.breath < 25 || s.caught) return; const ripe = s.tired > 0.6 || s.state === 'back' || s.reel ? 2.2 : 1; if (rnd() < CAST.rate * ripe * this.spirit * dt * 2) { this.net = { t: 0, hold: rnd() < 0.35 ? rnd(0.3, 0.75) : 0.03 }; const e = 0.05 + 0.16 * (1 - this.skill); this.aside = rnd(-e, e); o.net = true; this.guard = null; this.netT = rnd(...CAST.lull); } }
    else if (/lies|haul/.test(st) && safe && rnd() < CAST.haul * (s.reel || s.state === 'back' ? 2 : 1) * dt) { o.net = true; this.guard = null; }
  }
  // ---- the net, for the man it is meant for
  prey2(dt, o, s, d) {
    const f = this.f, k = this.wit, c = f.caught, was = this.sawNet; this.sawNet = s.net;
    if (c) { this.plan = null; this.leap = null; if (!this.under) { this.under = true; this.calmT = rnd(0.1, 0.5) * (1.4 - k); } o.right = o.forward = 0; o.dash = o.bash = o.strike = false; const danger = /draw|hold|drive/.test(s.state) && d < f.foe.reach() + 0.6; o.cover = !c.tearing; this.pitch = danger && s.line === 'low' ? -0.35 : 0; this.calmT -= dt * (danger ? 0.4 : 1); if (this.calmT < 0 && !c.tearing) { o.dash = true; this.calmT = 0.12; } return; }
    this.under = false; if (this.round > 0) { this.round -= dt; if (!this.plan) { o.right = this.turn; o.forward = 0.2; } }
    if (s.net === 'swing' && was !== 'swing' && rnd() < 0.25 + 0.7 * k && d < 4.6) { this.round = 0.7; if (rnd() < 0.3) this.turn = -this.turn; this.read = true; } // the arm goes back: he moves off the line
    if (s.net === 'fly' && was !== 'fly' && f.state === 'free' && f.busy <= 0 && rnd() < 0.15 + 0.75 * k) { if (rnd() < 0.72) this.leap = [this.turn, rnd(-0.1, 0.5)]; else this.raise('over', 0.6); }
    if (/lies|haul/.test(s.net) && !/lies|haul/.test(was)) { this.lull = 0; this.chance = this.now + 0.8; this.set('in', 1.4); this.nextT = Math.min(this.nextT, 0.2); } // no net in his hand: now or never
  }
  // what his own body tells him
  feel(dt) {
    const f = this.f, st = f.state; if (f.strength < this.known - 1.5) { this.hurt = 1; if (this.guard) this.guard = null; this.set('out', rnd(0.4, 1)); this.rests(1.5); this.nextT = rnd(0.25, 0.6); } this.known = f.strength; this.hurt = Math.max(0, this.hurt - dt * 0.25);
    const cap = Math.min(100, f.wind + 25), low = Math.min(this.style.rest - 8 + 20 * this.skill, cap * 0.6); if (!this.resting && f.breath < low) this.resting = true; else if (this.resting && f.breath > Math.min(cap * 0.85, low + 32)) this.resting = false;
    if (f.reel > this.reeled + 0.3 && f.strength >= this.known) this.caught = Math.min(3, this.caught + 1); this.reeled = Math.max(0, f.reel); this.caught = Math.max(0, this.caught - dt / 25); // his quick blows are turned aside: he holds them back or shows them first
    if (f.stats.parried > this.parries) { if (rnd() < 0.1 + 0.9 * this.wit) { this.combo = false; this.turnedAt = this.now; this.wide = this.now + 0.75; this.chance = this.now + 0.7; this.nextT = rnd(0, 0.16) * (1.3 - this.skill); this.guard = null; this.plan = null; } } this.parries = f.stats.parried; // he feels it in his arm when the other's blow slides off
    if (st === 'drive') this.quiet = 0; this.was = st;
  }
  get spirit() { // how much he wants to strike: wounds make him careful, the last strength makes some men wild, the house and long waiting push him on
    const f = this.f, w = 1 - f.strength / 100, wild = this.heart > 1.05 && f.strength < 35 ? 0.5 : 0; return clamp((1 - 0.45 * w + wild - 0.4 * this.hurt) * this.heart * (0.75 + 0.5 * this.mood) + clamp((this.quiet - 3) * 0.3, 0, 2), 0.15, 2.4);
  }
  set(mode, t) { this.mode = mode; this.modeT = t; this.path.length = 0; this.stand = Math.min(this.stand, 0.05); }

  // ---- what the other man does, as far as he has seen it
  watch(s, d) {
    const f = this.f, S = this.style, e = f.foe, k = this.wit, st = s.state, was = this.saw; this.saw = st; const range = e.reach(s.line && s.line !== 'bash' ? s.line : undefined) + 0.95, near = d < range;
    if ((st === 'draw' && was !== 'draw' && s.line) || (s.line === 'bash' && st === 'drive' && was !== 'drive')) {
      for (const n in this.habit) this.habit[n] *= 0.93; this.habit[s.line] = (this.habit[s.line] ?? 0) + 1; this.due = true; }
    if (this.due && st !== 'draw' && st !== 'hold' && st !== 'drive') this.due = false; else if (this.due && near) { this.due = false; this.answer(s, d); } // a man who draws far off and then comes in is answered when he is near
    if (st === 'hold' && this.guard) { if (s.age > this.guard.patience) { if (!this.guard.fooled) { this.guard.fooled = true; this.guard.until = this.now + rnd(0, 0.1); } } else this.guard.until = Math.max(this.guard.until, this.now + 0.2); } // an arm that stays back: at some moment he takes the shield away too soon
    if (st === 'drive' && was !== 'drive' && s.line !== 'bash') { if (this.guard) { this.guard.until = this.now + 0.22; if (rnd() < 0.3 + 0.65 * k) this.raise(s.line, 0.22); } else if (near && f.state === 'free' && !this.plan && rnd() < 0.35 + 0.5 * k) this.raise(s.line, 0.25); }
    if (was === 'draw' || was === 'hold') if (st === 'free' && this.guard) { this.guard.until = Math.min(this.guard.until, this.now + rnd(0.05, 0.35) * (1.4 - k)); this.nextT = Math.min(this.nextT, rnd(0.1, 0.4)); } // it was a feint
    if (S.stop && this.nextT < 0.3 && f.state === 'free' && !this.plan && -((s.vx * (s.x - f.man.x) + s.vz * (s.z - f.man.z)) / (d || 1)) > 0.6 && d < f.reach() + 0.5 && d > f.reach() - 0.5 && this.now > (this.stopT ?? 0)) { this.stopT = this.now + 1.8; if (rnd() < S.stop * (0.5 + k)) return this.begin(this.best(s, d), 0, 'stop'); if (d < e.reach() + 0.35 && rnd() < S.void) { this.leap = [this.turn * rnd(0.2, 1), -1]; this.set('out', 0.5); } } // the point meets him on his way in
    if (S.out > 0.6 && !this.plan && f.state === 'free' && f.dashWait <= 0 && f.breath > 28 && d < e.reach() + 0.2 && st !== 'back' && !s.reel && (this.nextT < 0.3 || S.shy > 1) && rnd() < (0.02 + 0.1 * k) * 60 * this.dt * (S.shy ?? 0.5)) { this.leap = [this.turn * rnd(0.1, 0.9), -1]; this.set('out', 0.5); this.chance = this.now + 0.9; this.nextT = 0.25; } // a long weapon is of no use so near
    // he sees an opening: the other's blow is spent, or he reels
    const reel = s.reel && !this.sawReel; this.sawReel = s.reel; if ((reel || (st === 'drive' && was !== 'drive' && this.guard) || (st === 'back' && was !== 'back')) && !this.plan && f.breath > 12 && rnd() < (reel ? 0.1 + 0.9 * k : 0.34 - 0.24 * k + (s.line === 'bash' ? 0.4 : 0))) { this.combo = false; this.after = reel ? 0.7 : 0.45; this.nextT = Math.min(this.nextT, st === 'drive' ? 0.1 : rnd(0, 0.06)); this.chance = this.now + this.after; }
  }
  raise(line, t) { const j = (1 - this.skill) * 0.3; this.guard = { until: this.now + t, pitch: HIGH[line] + rnd(-j, j), side: line === 'low' && this.f.foe.man.fork ? ACROSS : AT[line], patience: rnd(0.25, 0.5) + 0.55 * this.wit, line }; }
  // an arm goes back: board, ground, or a blow of his own
  answer(s, d) {
    const f = this.f, k = this.wit, S = this.style, tired = f.man.fatigue; if (rnd() > 0.24 + 0.74 * k - 0.2 * clamp(tired - 0.5)) return; // he did not notice
    let line = s.line; const best = Object.keys(this.habit).sort((a, b) => this.habit[b] - this.habit[a])[0], sum = Object.values(this.habit).reduce((a, b) => a + b, 0), sure = this.habit[best] / sum; // what this man does often he expects
    if (line !== 'bash' && rnd() > 0.36 + 0.6 * k + (sure > 0.45 && best === line ? 0.3 : 0)) line = rnd() < sure && best !== 'bash' ? best : pick([['thrust', 1], ['low', 1], ['over', 1]]);
    if (this.plan) { const own = f.state; if ((own === 'draw' || own === 'hold') && rnd() < 0.15 + 0.85 * k) { this.plan = null; this.cut = true; } else return; }
    const far = f.foe.reach(s.line === 'bash' ? undefined : s.line) + 0.15 - d, known = sure > 0.4 && best === line ? 0.25 * k : 0, w = [['board', f.man.modeL > 0 ? S.board : 0.02], ['void', S.void * (f.breath < 45 ? 1 - 0.7 * k : 1) + (far < 0.05 ? 0.3 : 0) + (s.line === 'bash' ? 1 : 0)], ['slip', S.slip + (s.line === 'bash' ? 0.6 : 0) + known * 0.5], ['hit', (S.hit * (1.3 - k) + known * 0.5) * (s.age > 0.3 ? 2 : 1)], ['shove', d < f.least() + 0.45 ? S.shove : 0]], n = f.breath < 20 ? 'board' : pick(w); this.threat = 0.5;
    if (n === 'board') { this.raise(line === 'bash' ? 'thrust' : line, 0.45); if (d < f.foe.reach() - 0.1 && rnd() < 0.3) this.set('out', 0.5); } else if (n === 'void') { this.leap = [rnd(-0.4, 0.4), -1]; this.set('out', 0.5); this.raise(line === 'bash' ? 'thrust' : line, 0.4); this.chance = this.now + 0.9; this.nextT = 0.25; } else if (n === 'slip') { const r = rnd() < 0.8 ? -1 : 1; this.leap = [r, rnd(-0.1, 0.35)]; this.raise(line === 'bash' ? 'thrust' : line, 0.4); this.chance = this.now + 0.9; this.nextT = 0.2; }
    else if (n === 'hit') this.begin(this.best(s, d, true), 0, 'hit'); else { this.shoveNow = true; }
  }

  // ---- choice of a blow
  // How far beside the board a blow of this line to this place passes, in metres (below 0: into the board)
  gap(s, line, i) {
    const m = this.f.man, c = Math.cos(m.yaw), n = Math.sin(m.yaw), w = this.now < (this.wide ?? 0) || s.reel ? 0.2 : s.state === 'back' ? 0.1 : 0, q = s.parts[i], h = s.parts[HEAD], a = this.from[line], px = m.x - a[0] * c + a[2] * n, py = m.y + a[1], pz = m.z + a[0] * n + a[2] * c; if (i !== HEAD && i > 0) { const x = q[0] - px, y = q[1] - py, z = q[2] - pz, t = clamp(((h[0] - px) * x + (h[1] - py) * y + (h[2] - pz) * z) / (x * x + y * y + z * z)); if (Math.hypot(px + x * t - h[0], py + y * t - h[1], pz + z * t - h[2]) < 0.17) return HELMET; } // his head is in the way
    if (!s.board) return 0.2; const d0 = (px - s.c[0]) * s.n[0] + (py - s.c[1]) * s.n[1] + (pz - s.c[2]) * s.n[2], d1 = (q[0] - s.c[0]) * s.n[0] + (q[1] - s.c[1]) * s.n[1] + (q[2] - s.c[2]) * s.n[2]; if (d0 * d1 >= 0) return 0.2; const t = d0 / (d0 - d1), x = px + (q[0] - px) * t - s.c[0], y = py + (q[1] - py) * t - s.c[1], z = pz + (q[2] - pz) * t - s.c[2];
    return Math.max(Math.abs(x * s.ac[0] + y * s.ac[1] + z * s.ac[2] - w) - s.hw, Math.abs(x * s.up[0] + y * s.up[1] + z * s.up[2] + w * 0.6) - s.hh) - a[3]; // w: a man who reels is about to lose his shield to the left and down
  }
  // he aims at that half of the mark which is farther from the board
  beside(s, q) { return s.board && (s.reel || this.now < (this.wide ?? 0)) && (q[1] - this.f.man.y) < 1.4 ? clamp(((q[0] - s.c[0]) * s.ac[0] + (q[1] - s.c[1]) * s.ac[1] + (q[2] - s.c[2]) * s.ac[2]) * 4, -1, 1) * 0.12 * (0.2 + 0.8 * this.skill) : 0; }
  best(s, d, quick = false) {
    const f = this.f, K = f.foe.kind, S = this.style, moves = f.man.kit.moves; let best = null, top = -1;
    for (const line of Object.keys(this.from)) { if (!moves[line]) continue; const r = f.reach(line) + 0.35; for (let i = 0; i < TARGETS.length; i++) {
      const n = TARGETS[i], high = s.parts[i][1] - this.f.man.y; if ((line === 'low' && high > 1.35) || (line === 'over' && high < 0.95) || (line === 'cut' && high < 0.7) || (line === 'thrust' && high < 0.75)) continue; const g = this.gap(s, line, i), open = clamp((g + 0.02) / 0.06), v = ((line === 'over' || line === 'cut') && (s.state === 'back' || s.state === 'drive') ? 1.1 : 1) * (g === HELMET ? 1 - (K.armour.head ?? 0) : 1) * BLOWS[line].harm * PLACE[n] * (1 - (K.armour[n] ?? 0)) * (SURE[n] ?? 1) * (BOARD + open) * (S.like[line] ?? 1) * (high < 0.75 ? S.legs ?? 1 : 1) * (d > r ? 0.6 : 1) * (this.said === line ? 0.75 : 1) * rnd(0.15 + 0.6 * this.skill, 1); if (v > top) { top = v; best = { line, i, open, v }; } } }
    if (quick) best.quick = true; return best;
  }
  choose(s, d) {
    const f = this.f, S = this.style, k = this.skill; this.nextT = rnd(0.1, 0.22); const spent = s.tired > 0.82 || s.limp > 1.2; this.prey = spent; if (f.busy > 0) return; const open = this.now < (this.chance ?? 0), reach = f.reach() + 0.3;
    if (this.shoveNow || (d < f.least() + 0.42 && f.has('bash') && f.breath > 35 && !this.resting && rnd() < S.bash * (spent ? 0.6 : 0.3))) { this.shoveNow = false; this.bash = true; this.chance = this.now + 0.9; this.nextT = 0.35; return; }
    if (open) { if (d < reach + 0.15) { const b = this.best(s, d, true); if (b.open < 0.4 && rnd() < 0.25 + 0.6 * k) return; this.chance = 0; const reply = this.now - (this.turnedAt ?? -9) < 0.8; return this.begin(b, reply || s.reel || s.caught ? 0 : k, this.combo ? 'combo' : reply ? 'reply' : 'open'); } if (d < reach + 0.7 && this.mode !== 'in') this.set('in', 0.6); return; }
    if (this.guard) return; if (this.lull > 0 && !spent) { if (this.mode === 'in') this.set('wait', 1); return; } if (this.resting && !(spent && f.breath > 22)) { if (this.mode !== 'rest') this.set('rest', 3); return; } if (this.mode === 'rest') this.set('wait', 1);
    if (this.mode === 'in') { if (this.modeT < 0) return this.set('wait', 1); const b = this.best(s, d); if (d < f.reach(b.line) + 0.24 && this.worth(b)) this.begin(b, 1, 'in'); return; }
    const near = d < reach ? 1.5 : 1; if (rnd() < S.fire * (/lies|haul/.test(s.net) ? CAST.bold : 1) * (f.foe.reach() > f.reach() + 0.4 ? INSIDE : 1) * this.spirit * (spent ? 2.2 : 1) * near * 0.07 * (1.2 - 0.3 * k)) { if (d < reach) { const b = this.best(s, d); if (this.worth(b)) this.begin(b, 1, 'fire'); } else this.set('in', rnd(1, 1.9)); }
  }
  // a good man seldom wastes breath on a closed shield; when he strikes at one, he knows what for
  worth(b) { this.art = b.open < 0.4; return !this.art || this.quiet > 5 || rnd() > 0.05 + 0.95 * this.skill; }
  // a plan: one blow, straight, held or only shown, and perhaps another after it. free: 0 when there is no time for art
  begin(b, free, why = 'open') { // why: what made him strike, for the simulator
    const S = this.style, k = this.skill; if (!b) return; const r = rnd(); let hold = 0, feint = false, lurk = false; if (free && rnd() < free) { const shut = b.open < 0.4 || (why === 'open' || why === 'combo'); const c = this.caught * 0.16 * k, F = S.feint * (shut ? 1.6 : 0.7) * (0.4 + k) + c * 0.5; if (r < F) feint = true; else if (r < F + S.hold * (shut ? 0.9 + 1.3 * k : 0.8) + c) { hold = rnd(0.12, 0.62); lurk = rnd() < k * 1.1; } }
    const e = (0.015 + 0.11 * (1 - k)) * (1 + this.f.man.fatigue); this.f.aimed = TARGETS[b.i]; this.f.reason = why; this.plan = { line: b.line, i: b.i, hold, feint, lurk, t: 0, stage: 0 }; this.err = [rnd(-e, e), rnd(-e, e)]; this.guard = null; this.said = b.line; this.f.artful = feint ? ' feint' : lurk ? ' lurk' : hold ? ' hold' : ' quick'; this.more = rnd() < S.combo * (0.5 + 0.6 * k) * (this.f.breath > 40 ? 1 : 0.3); if (this.mode === 'wait') this.modeT = 0.3;
  }
  strike(dt, o) {
    const p = this.plan, f = this.f, k = this.skill; if (this.cut) { this.cut = false; if (f.state === 'draw' || f.state === 'hold') { o.cover = true; this.tap = 0; } } if (!p) return; p.t += dt; o.line = p.line; const st = f.state;
    if (p.stage === 0) { if (st === 'free') { o.strike = p.t > 0.004; if (p.t > 0.3) this.plan = null; } else if (st === 'draw') { p.stage = 1; p.t = 0; o.strike = true; } return; }
    if (st === 'draw' || st === 'hold') {
      if (p.feint) { o.strike = true; if (p.t > 0.17) { o.cover = true; o.strike = false; this.plan = null; this.said = p.line; this.after2(rnd(0.02, 0.12) + this.lag * k); this.guard = null; } return; }
      if (p.lurk) { // the arm stays back until he sees the shield sink again, or until he can wait no longer
        if (p.t > 0.3 + this.lag) { const s = this.s; let i = -1, top = 0.02; for (const j of [p.i, 1, 2, 0, 3, 4, 5, 6]) { const h = s.parts[j][1] - f.man.y; if ((p.line === 'low' ? h > 1.35 : p.line === 'over' ? h < 0.95 : h < 0.75) || (f.foe.kind.armour[TARGETS[j]] ?? 0) > 0.5) continue; const g = this.gap(s, p.line, j); if (g > top) { top = g; i = j; } } if (i >= 0) { p.i = i; p.lurk = false; p.hold = 0; } } o.strike = p.lurk && p.t < 0.95; return; }
      o.strike = p.t < HAND + RAW * (1 - k) ** 2 + (p.hold ? 0.2 + p.hold : 0); return;
    }
    if (st === 'drive') return; this.plan = null; // it is over: hit, stopped, or beaten off
    if (st === 'back') { const b = f.stats.missed !== this.missed; this.missed = f.stats.missed; if (this.more && !b && f.breath > 25) { this.after2(0.02); return; } if (!this.prey) this.rests(1); if (rnd() < this.style.retire && !this.prey) this.set('out', rnd(0.45, 0.9)); else this.set('wait', 0.5); this.nextT = rnd(0.15, 0.6); if (this.d < f.foe.reach() + 0.4) this.raise(pick(Object.entries(this.habit).filter((q) => q[0] !== 'bash')), rnd(0.35, 0.8)); }
  }
  // the exchange is over: often he steps off and looks the other man over before the next one
  rests(k) { const c = this.style.calm; if (rnd() < c[0] * k * (1.15 - 0.3 * this.mood)) this.lull = rnd(c[1], c[2]); }
  after2(t) { this.combo = true; this.chance = this.now + 0.75; this.nextT = t; }

  // ---- shield, feet, eyes
  shield(o, d) {
    const f = this.f, g = this.guard, S = this.style; if (this.bash) { this.bash = false; o.bash = true; return; } if (this.leap) { if (f.state === 'free' && f.busy <= 0) { o.dash = true; [o.right, o.forward] = this.leap; this.dashing = 0.3; } this.leap = null; }
    if (g && this.now > g.until) this.guard = null; else if (g) { this.pitch = g.pitch; o.side = g.side; if (!this.plan) o.cover = true; return; }
    if (this.plan || f.man.modeL !== 1 || f.attacking) return; const near = d < f.foe.reach() + 0.45; if (this.calm < 0) { this.calm = rnd(0.5, 1.4); this.up = rnd() < S.guard * (1.25 - 0.75 * this.skill) * (this.resting ? 0.5 : 1) * (this.mode === 'in' ? 1.4 : 1) + (this.habit.bash > 1.5 ? 0.5 : 0); } o.cover = near && this.up; this.pitch = 0.02;
  }
  feet(dt, o, d) {
    const f = this.f, S = this.style; if ((this.dashing = (this.dashing ?? 0) - dt) > 0) return; o.right = o.forward = 0; if (Math.hypot(f.man.vx, f.man.vz) > 0.25) this.walked += dt; else this.walked = 0; if (this.walked > WALK && this.mode !== 'out' && !f.attacking && this.threat < 0) { this.walked = 0; this.path.length = 0; this.stand = rnd(0.25, 0.6); }
    if (this.modeT < 0 && this.mode !== 'wait' && this.mode !== 'rest') this.set('wait', 1);
    const p = this.path[0]; if (p) { if ((p[2] -= dt) < 0) { this.path.shift(); if (!this.path.length) this.stand = this.mode === 'in' ? rnd(0, 0.12) : this.mode === 'out' ? rnd(0.05, 0.25) : rnd(0.12, 0.85) * (this.prey ? 0.4 : this.lull > 0 ? 2.2 : 1); } else { o.right = p[0]; o.forward = p[1]; if (this.mode === 'in' && d < f.reach() + 0.02) o.forward = Math.min(0, p[1]); return; } }
    if ((this.stand -= dt) > 0 && !(this.flees > 0.7) && !(this.mode === 'wait' && d < this.want() - (S.out > 0.6 ? 0.22 : 0.45))) return;
    if (this.flees > 0.7 && !this.resting && d > f.reach() + 0.1) { this.path.push([rnd(-0.15, 0.15), 1, rnd(0.45, 0.8)]); this.stand = 0; return; } const want = this.want(), off = d - want, pace = f.kind.pace * 0.85, q = rnd(0.8, 1), side = this.side(d);
    if (off > 0.14) this.path.push([side * rnd(0, 0.35), q, clamp(off / pace, 0.2, 0.55)]); else if (off < -0.14 && (this.mode !== 'wait' || rnd() < 0.8)) this.path.push([side * rnd(0, 0.5), -q, clamp(-off / (pace * 0.74), 0.2, 0.5)]);
    else { const r = rnd(); if (r < S.round) this.path.push([side * q, rnd(-0.12, 0.2), rnd(0.28, 0.6)]); else if (r < S.round + 0.16) this.path.push([0, q, rnd(0.18, 0.26)], [0, 0, rnd(0.02, 0.1)], [side * 0.2, -q, rnd(0.2, 0.32)]); else if (r < S.round + 0.3) this.path.push([side * 0.3, -q, rnd(0.18, 0.3)]); else this.stand = rnd(0.15, 0.6); }
  }
  want() { const f = this.f, S = this.style, r = f.foe.reach(), own = f.reach(); return this.mode === 'in' ? own + 0.12 : this.mode === 'rest' ? r + 0.95 : this.mode === 'out' ? r + S.out + 0.3 : this.prey ? own + 0.35 : this.lull > 0 ? r + S.out + 0.35 : this.habit.bash > 2 ? Math.max(f.least() + 0.9, own + 0.2) : r + S.out + 0.12 * Math.sin(this.now * 0.5 + this.drift); }
  // which way round: he keeps to one way for a while, turns when it leads away from the place of the fight
  side() { const m = this.f.man, P = (this.place ??= [(m.x + this.ex) / 2, (m.z + this.ez) / 2, 4]), dx = P[0] - m.x, dz = P[1] - m.z, l = Math.hypot(dx, dz); if (l > P[2]) { const r = -dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw); this.turn = r > 0 ? 1 : -1; } else if (rnd() < (this.turn > 0 ? 0.2 : 0.08)) this.turn = -this.turn; // the open side is behind the other's sword
    return this.turn; }
  gaze(dt, o) {
    const f = this.f, m = f.man, p = this.plan, s = this.s; let y, q; if (p || f.state === 'drive') { const i = p?.i ?? 1, a = s.parts[i]; const e = this.beside(s, a); V[0] = a[0] + e * s.ac[0] + this.ex - s.x + this.err[0]; V[1] = a[1] + this.err[1]; V[2] = a[2] + e * s.ac[2] + this.ez - s.z; const dx = V[0] - m.head[0], dz = V[2] - m.head[2]; y = Math.atan2(dx, dz); q = Math.atan2(V[1] - m.head[1], Math.hypot(dx, dz)); } else { y = Math.atan2(this.ex - m.x, this.ez - m.z); q = this.pitch; if (this.net) y += this.aside; }
    const w = 1 - Math.exp(-dt * 14), up = 1 - Math.exp(-dt * (10 + 22 * this.skill)); this.yaw += wrap(y - this.yaw) * w; this.look2 = (this.look2 ?? 0) + (q - (this.look2 ?? 0)) * up; o.yaw = this.yaw; o.pitch = this.look2;
  }
}
