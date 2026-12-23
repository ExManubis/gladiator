// The course of one bout: the way in, a word from the referee, the fight with its rests, the appeal, the decision, the way out.
// Drives both men and two referees through pair.held of src/arena_fight.js. No three.js here: tools/fight/bout_check.mjs runs hundreds of bouts.
// Grades: A attested, R reconstructed, D disputed, S assumed. What each stage rests on:
//   A  the beaten man lets his shield go and raises a finger (tomb reliefs, Pompeii painting). An official holds the winner back (Scaurus tomb; the Zliten mosaic is later or undated).
//   A  the house calls for release, the giver of the games decides, and he may refuse a draw at first; both can go free, both with a palm (Martial, Spectacles 29).
//   A  an official on the sand, but not his title; palm. R  two referees, staffs, horns. R  about one loser in five died in the first century (Ville, second hand).
//   R  a pause, and a rare one: the emperor sent gifts during one long fight in this building. Rounds are unknown. S  the emperor's open hand. S  draws at about one in twenty.
//   A  the one thrust to the neck of a man who offers it. S  how it is given, and that the player's own blow cannot miss there.
//   S  every second, metre and share below, that warnings can end a fight, what the referee says, that rests and warnings looked like this, what a winner may refuse to do.
// Left out on purpose: the salute of those about to die, a thumb that points up or down, later titles of the referees.
import { clamp, wrap, rnd } from '../arena_man.js';
import { GATES, inside } from '../arena_fight.js';
import { order } from './fighter.js';
import { partAt } from './contact.js';

// Events, on(kind, who, data), data.say is for the screen: enter ready begin warn foul stop resume appeal hush clamour box verdict order blow spared end palm gone, and all of the fighters.
// To read: state, stage ('order': the winner may strike once), favour, share (of the house for release), steers (the player moves his own body), dark, result, gone, fought.
// Kinds for games.on: enter ready down appeal mitte release palm clash, and new ones: hush clamour groan against clap (x, y, z, strength).
export const RULES = {
  marks: 3.6, near: 2.2, apart: 3.1,            // metres between the men: on their marks, no nearer while stopped, sent back to
  rest: [8, 15], spent: [34, 60], fresh: 62,    // S  seconds of a rest; breath under which each, and both together, count as spent; breath at which they go on
  restFrom: 100, restOdds: 0.3, restMost: 1,    // S  no rest before this second; how often the referee grants one when both are spent; rests in one bout. No rounds are known, so rests are rare
  asks: 0.002,                                  // S  chance in each second after that that the house asks for a draw; with it about one bout in twenty ends so
  fence: [1.7, 1, 4], brake: 2.5,               // S  metres from the wall, from the edge of a hole, and from the men of another fight, that nobody passes while they fight; how hard he is held back, 1/s
  between: 5,                                   // S  seconds between two warnings, whoever gets them
  run: 3, stall: 13, turtle: 34, warnings: 5,   // S  seconds of running, of standing idle, of only defending before a warning; the last warning ends his fight
  forgive: 35, wall: 3.2, inner: 6.5,           // S  seconds that wipe out a warning; metres from the wall at which they are called back, and where they go on
  clinch: 3.5,                                  // S  seconds breast to breast before the staff parts them
  draw: 140, equal: 24, over: 360,              // S  seconds before the house asks for a draw; how equal they must be; the longest fight
  heart: [0.4, 0.05, 3],                        // S  what takes his will to go on: a wound, for each point of strength; each second for each point below 40; each second hurt and out of breath
  wait: 14,                                     // S  a winner who does not strike in this time has refused
  house: 0.9, mercy: 0.85,                      // S  how often the editor does as the house wishes; how often he lets a man live when he decides alone
  pity: 6, early: [20, 17], gain: 0.55,         // S  what a wounded man gains with the house; seconds under which a man who gives in has not fought, and what the usual mercy is still worth to him: about one in two lives; how quickly favour grows
  liked: 67,                                    // S  favour at which the house is divided
  stroll: 22,                                   // S  seconds after which the player's body finds the way out by itself
};
const REF = { r: [2.9, 3.3], safe: 1.75, walk: 1.1, run: 2.9 }; // S  where referees stand and how fast they give way
const BOX = [0, 9, -30];                         // the emperor's box, north, at the middle of the long side
const BLOW = { reach: 0.1, near: 0.05, most: 5, sure: 5, press: 1.1 }; // S  the death blow: metres and seconds within which he takes his place; from how far off the player's order is carried out; metres a second. reach: how much nearer he stands than the recorded man
const LAND = 1; // seconds of all/takeblow at which the body meets the sand
const EXTRA = { fall: ['all/lie', 'people/walk', 'all/fall'] }; // clips that no pose of arena_man.js names
const turn = (a, x, z) => Math.atan2(x - a.x, z - a.z), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const halt = (m) => { m.wantX = m.wantZ = 0; }, face = (m, x, z) => { m.wantYaw = turn(m, x, z); };
const step = (m, x, z, top, gain = 2.4) => { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), v = Math.min(top, d * gain); if (d < 0.05) return halt(m); m.wantX = (dx / d) * v; m.wantZ = (dz / d) * v; };
const pose = (m, name, pace = 0.45) => m.setBase(m.fork && /^(lower|raise|threat|carry)$/.test(name) ? `${name}Fork` : name, pace);

// ---- a referee: he stands and looks on, takes a few steps when the fight turns, and is never in the way
class Referee {
  constructor(man, bout, n) { Object.assign(this, { m: man, bout, n, phi: 0, r: REF.r[n], think: 0, going: false }); }
  // while they fight. A place is an angle round the middle of the two, so it travels with them.
  attend(dt, a, b, say = null) {
    const m = this.m, w = this.bout.world, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, axis = Math.atan2(b.x - a.x, b.z - a.z), other = this.bout.refs[1 - this.n];
    const across = (p) => Math.abs(Math.cos(p - axis)); // 0 beside the fight, 1 behind one of the men
    const radius = (p) => { let r = this.r; for (let i = 0; i < 12; i++) { const x = mx + Math.sin(p) * r, z = mz + Math.cos(p) * r; if (Math.min(Math.hypot(x - a.x, z - a.z), Math.hypot(x - b.x, z - b.z)) > REF.safe + 0.35) break; r += 0.2; } return r; };
    const free = (p) => { const r = radius(p), x = mx + Math.sin(p) * r, z = mz + Math.cos(p) * r; return inside(x, z) > 1.9 && w.holes.every((h) => Math.hypot(x - h.x, z - h.z) > h.r + 0.7); };
    if ((this.think -= dt) < 0 || across(this.phi) > 0.72 || (this.think < 2 && !free(this.phi))) {
      let best = 1e9; const now = Math.atan2(m.x - mx, m.z - mz); this.think = rnd(3, 7);
      for (let k = 0; k < 20; k++) { const p = axis + (k * Math.PI) / 10; let c = 6 * across(p) ** 2 + 1.1 * Math.abs(wrap(p - now)) + rnd(0.7) + (across(p) > 0.68 ? 8 : 0) + (free(p) ? 0 : 30); if (other) { const q = Math.atan2(other.m.x - mx, other.m.z - mz); c += 5 * Math.max(0, Math.cos(p - (this.n ? q : other.phi))); } if (c < best) { best = c; this.phi = wrap(p); } }
    }
    const now = Math.atan2(m.x - mx, m.z - mz), left = wrap(this.phi - now), p = now + clamp(left, -0.55, 0.55), r = radius(p), x = mx + Math.sin(p) * r, z = mz + Math.cos(p) * r, d = Math.hypot(x - m.x, z - m.z);
    let near = 9; m.accel = 8; m.walks = false; m.turnRate = 4.5;
    if (d > (this.going ? 0.15 : 0.55)) { this.going = true; step(m, x, z, Math.abs(left) > 0.9 || d > 1.2 ? 1.7 : REF.walk, 2); } else { this.going = false; halt(m); }
    for (const f of [a, b]) { // gives way before he is run down: looks a moment ahead
      const fx = f.x + f.vx * 0.3, fz = f.z + f.vz * 0.3, dx = m.x - fx, dz = m.z - fz, l = Math.hypot(dx, dz) || 0.01; near = Math.min(near, l); if (l > REF.safe) continue;
      const v = Math.min(REF.run, (REF.safe - l) * 7 + 0.3), out = (m.wantX * dx + m.wantZ * dz) / l; if (out < v) { m.wantX += (dx / l) * (v - out); m.wantZ += (dz / l) * (v - out); m.accel = 16; this.going = true; }
    }
    m.wary = 0.2; face(m, mx, mz); m.watch(say ? say.x : mx, 1.3, say ? say.z : mz); if (say) face(m, say.x, say.z); pose(m, say ? 'point' : near < 2.1 ? 'signal' : 'watch');
  }
  // to a place, eyes on a man
  go(x, z, at, look = 'watch', top = 1.5) { const m = this.m, d = Math.hypot(x - m.x, z - m.z); m.accel = 9; m.turnRate = 4.5; if (d > 3.2) { m.walks = true; face(m, x, z); const k = clamp(1.1 - Math.abs(wrap(m.wantYaw - m.yaw))); m.wantX = Math.sin(m.yaw) * top * k; m.wantZ = Math.cos(m.yaw) * top * k; pose(m, 'staffwalk'); } else { m.walks = false; step(m, x, z, top); face(m, at.x, at.z); pose(m, d < 1.2 || look === 'stepIn' ? look : 'watch', 0.65); }
    if (this.n || !/bar|stepIn|holdBack|resume/.test(look)) for (const { man: f } of this.bout.fighters) { const dx = m.x - f.x, dz = m.z - f.z, l = Math.hypot(dx, dz) || 0.01, v = (1.45 - l) * 5, out = (m.wantX * dx + m.wantZ * dz) / l; if (!f.shown || l > 1.45 || out > v) continue; const s = dx * m.wantZ - dz * m.wantX > 0 ? 1 : -1; m.wantX += (dx / l) * (v - out) - (dz / l) * s * 0.7; m.wantZ += (dz / l) * (v - out) + (dx / l) * s * 0.7; } // round a man, not through him
    m.watch(at.x, 1.4, at.z); }
}

export class Bout {
  // fighters: [a, b]. minds: [mind or null, ...]. player: 0, 1 or null. on(kind, who, data).
  // quick: they stand on their marks at once. alone: the other pair leaves the sand and its referee helps here. at: [x, z] of the middle.
  constructor({ pair, fighters, minds = [null, null], player = null, on = null, quick = true, alone = true, at = [-4, 0] }) {
    Object.assign(this, { pair, world: pair.world, fighters, minds, player, on, state: 'enter', t: 0, s: 0, fought: 0, favour: [50, 50], result: null, quick, dark: false, gone: false, stage: '', cues: new Set(), rests: 0, lastRest: 0, scene: null });
    this.log = fighters.map(() => ({ run: 0, idle: 0, warned: 0, foul: 0, will: 100, spent: 0, last: 0 })); this.saved = { x0: pair.x0, z0: pair.z0, bout: pair.bout }; [pair.x0, pair.z0] = at; pair.x = at[0]; pair.z = at[1];
    const men = fighters.map((f) => f.man), other = this.world.pairs.find((p) => p !== pair); for (const p of alone ? this.world.pairs : [pair]) this.clear(p, men);
    this.refs = [new Referee(pair.ref, this, 0)]; if (alone && other?.ref) { this.other = other; other.referee = () => {}; other.again = Infinity; this.refs.push(new Referee(other.ref, this, 1)); }
    const w = this.world, k = w.raker; w.rake = () => { k.job = null; k.left(2); k.accel = 3; k.nod = 0; k.setBase('rakewalk', 0.4); w.home(k, 0); }; // S  nobody rakes while they fight
    fighters[0].foe = fighters[1]; fighters[1].foe = fighters[0]; pair.start(men[0], men[1], quick); pair.angle = Math.PI / 2; pair.side = 1;
    fighters.forEach((f, i) => {
      f.reset(); f.order = Object.assign(f.order ?? {}, order()); f.on = (kind, who, data) => this.event(kind, who, data); if (f.man.names) Object.assign(f.man.names, EXTRA);
      for (const name of ['struck', 'shoved']) { const real = f[name]; f[name] = (by, h) => (this.state === 'fight' ? real.call(f, by, h) : this.vain(by, f, h)); } // a blow counts only while they fight
      f.man.nod = 0; if (quick) f.man.walks = f.man.through = false; // he may have walked out of his last bout
      if (quick) f.man.place(at[0] + (i ? 1 : -1) * RULES.marks / 2, at[1], i ? -Math.PI / 2 : Math.PI / 2);
    });
    this.refs.forEach((r, i) => { const s = i ? -1 : 1, m = r.m; m.pair = pair; m.walks = false; m.friend = null; r.phi = i ? Math.PI : 0; m.setBase('watch'); if (quick || !m.shown) m.place(at[0] + (i ? 0.8 : 0), at[1] + s * (i ? 3.2 : 1.2), i ? 0 : Math.PI); });
    this.mark = [-1, 1].map((s) => [at[0] + (s * RULES.marks) / 2, at[1]]); this.held = (dt) => this.update(dt); pair.held = this.held; this.shape();
    if (quick) this.go('ready');
  }
  // ---- small things
  clear(p, keep) { for (const m of p.men ?? []) { m.pair = null; m.through = false; m.carried = null; m.friend = null; m.free[0] = m.free[1] = null; if (!keep.includes(m)) m.shown = false; } for (const s of this.world.staff) if (s.job || s.holds) { if (s.holds) { s.holds.free[0] = null; s.holds.carried = null; } s.job = s.holds = s.friend = null; s.through = false; } p.men = null; p.home = p.beaten = p.winner = null; p.beats = null; p.set('empty'); this.world.jobs.length = 0; }
  shape() { this.pair.state = { enter: 'come', ready: 'ready', fight: 'spar', pause: 'spar', appeal: 'down', verdict: 'down', end: 'leave' }[this.state]; }
  go(state) { this.state = state; this.s = 0; this.stage = ''; this.cues.clear(); this.shape(); }
  cue(name, at) { if (this.s < at || this.cues.has(name)) return false; this.cues.add(name); return true; }
  tell(kind, i, say, data = {}) { this.on?.(kind, i === null || i === undefined ? null : this.fighters[i], { say, i, ...data }); }
  sound(kind, m = null, k = 1) { const p = this.pair; this.world.say(kind, m?.x ?? p.x, 1, m?.z ?? p.z, k); }
  you(i) { return i === this.player; }
  name(i, big = true) { const [a, b] = this.fighters.map((f) => f.kind.name), s = a !== b ? `the ${this.fighters[i].kind.name}` : this.player !== null ? 'the other man' : `the ${i ? 'second' : 'first'} ${a}`; return big ? s[0].toUpperCase() + s.slice(1) : s; }
  text(i, you, he) { return this.you(i) ? you : he.replace('#', this.name(i)).replace('@', this.name(i, false)); }
  give(i, n) { const f = this.favour; f[i] = clamp(f[i] + (n > 0 ? n * RULES.gain * clamp((100 - f[i]) / 50, 0, 1) ** 1.6 : n * clamp((f[i] + 4) / 40, 0.05, 1)), 0, 100); }
  get steers() { return this.player !== null && !this.sure && (this.loser !== this.player || (this.state === 'end' && this.result?.released)); } // does the player move his own body now?
  // the player's orders, with those taken out that mean nothing now
  steer(dt, i, mask = ['strike', 'bash']) { if (this.foul?.i === i && this.foul.t > this.t) mask = ['strike', 'bash', 'dash']; const f = this.fighters[i], o = f.order, was = mask.map((k) => o[k]); for (const k of mask) o[k] = false; f.before(dt); mask.forEach((k, n) => { o[k] = was[n]; }); }
  // the body of a man who only stands, walks or kneels
  body(i, dt) { const f = this.fighters[i], m = f.man; m.lean.fill(0); m.turnRate = 3.4; m.accel = 5; f.breath = Math.min(100, f.breath + dt * 7); m.fatigue += (clamp(1.05 - f.breath / 100) - m.fatigue) * Math.min(1, dt); return m; }
  drop(i) { const f = this.fighters[i]; if (f.attacking || f.man.act) f.man.cancel?.(0.12); f.end(0.3); f.queued = 0; f.held = true; f.nets?.keep(); }
  // the staff between them: nobody comes nearer than this
  part(d, hard = 1.2) { const [a, b] = this.fighters.map((f) => f.man), dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; if (l > d + 0.4) return; for (const [m, s] of [[a, -1], [b, 1]]) { const out = ((m.wantX * dx + m.wantZ * dz) / l) * s, least = l < d ? hard * clamp((d - l) * 2) : -(l - d) * 2; if (out < least) { m.wantX += (dx / l) * s * (least - out); m.wantZ += (dz / l) * s * (least - out); m.accel = Math.max(m.accel, 7); } } }

  // The wall and the open trapdoors: last word on where a man goes. A step that carries him by itself is broken off there.
  fence(m, slide = false) {
    const near = (gap, x, z, room) => { // x, z: the way out of danger
      const out = m.wantX * x + m.wantZ * z, least = (room - gap) * RULES.brake; if (gap > room + 1.2) return; if (m.act?.clip?.path && gap < room + 0.4) m.cancel(0.12); if (out >= least) return; m.wantX += x * (least - out); m.wantZ += z * (least - out); m.accel = Math.max(m.accel, 14);
      if (slide && gap < room + 0.3) { const s = m.wantX * z - m.wantZ * x >= 0 ? 1 : -1; m.wantX += z * s; m.wantZ -= x * s; } // walks round it
    };
    const e = 0.2, g = inside(m.x, m.z); if (g < RULES.fence[0] + 1.2) { const x = inside(m.x + e, m.z) - inside(m.x - e, m.z), z = inside(m.x, m.z + e) - inside(m.x, m.z - e), l = Math.hypot(x, z) || 1; near(g, x / l, z / l, RULES.fence[0]); }
    for (const h of this.world.holes) { const x = m.x - h.x, z = m.z - h.z, l = Math.hypot(x, z) || 1; near(l - h.r, x / l, z / l, RULES.fence[1]); }
    for (const p of this.world.pairs) if (p !== this.pair && p.men) for (const o of p.men) { if (!o.shown) continue; const x = m.x - o.x, z = m.z - o.z, l = Math.hypot(x, z) || 1; near(l, x / l, z / l, RULES.fence[2]); } // a second fight on the sand, if the bout was asked to leave one there
  }

  // ---- every step, before the figures move
  update(dt) { this.t += dt; this.s += dt; this[this.state === 'end' ? 'after' : this.state](dt); if (/appeal|verdict|end/.test(this.state)) for (const f of this.fighters) f.nets?.end(dt); if (this.state !== 'end' && this.state !== 'enter') for (const f of this.fighters) this.fence(f.man); if (this.said && (this.said.t -= dt) < 0) this.said = null; return false; } // false: the referees are placed here

  enter(dt) { // each comes in by his own gate
    if (this.cue('open', 0)) { this.world.say('enter', 0, 0, 0); this.tell('enter', null, this.player === null ? 'The two men come in.' : 'Walk to the referee in the middle.'); }
    const p = this.pair, men = this.fighters.map((f) => f.man), there = men.map((m, i) => Math.hypot(m.x - this.mark[i][0], m.z - this.mark[i][1]) < (this.you(i) ? 1.8 : 0.45)); p.t = Math.min(p.t, 80);
    if (there[0] && there[1] && this.s > 1) { for (const m of men) { m.walks = false; m.through = false; } return this.go('ready'); }
    p.come(dt, men[0], men[1], this.world); men.forEach((m, i) => { m.turnRate = 3.2; if (there[i] && !this.you(i)) halt(m); }); const i = this.player;
    if (i !== null) { const m = men[i], walks = m.walks; this.steer(dt, i, ['strike', 'bash', 'dash', 'cover']); m.wantX *= 1.15; m.wantZ *= 1.15; m.walks = walks || !there[i]; this.rail(m, GATES[i]); if (inside(m.x, m.z) > 4) this.fence(m, true); if (this.cue('call', 50)) this.tell('word', i, 'The referee waves you on.'); if (this.s > 75) { p.come(dt, men[0], men[1], this.world); } }
    const x = (this.mark[0][0] + this.mark[1][0]) / 2, z = this.mark[0][1], o = men[0].x < men[1].x ? men[0] : men[1]; this.refs[0].go(x, z + 1.2, { x, z }, 'watch', 1.3); this.refs[1]?.go(x + 0.8, z - 3.2, { x: o.x, z: o.z }, 'watch', 1.3);
  }
  rail(m, g) { // the passage of the gate, for a man who steers himself
    const ux = g.in[0] - g.out[0], uz = g.in[1] - g.out[1], l = Math.hypot(ux, uz), x = ux / l, z = uz / l, on = (m.x - g.out[0]) * x + (m.z - g.out[1]) * z, off = (m.x - g.out[0]) * z - (m.z - g.out[1]) * x, d = inside(m.x, m.z);
    if (on < 0.3) { const v = m.wantX * x + m.wantZ * z; if (v < 0) { m.wantX -= x * v; m.wantZ -= z * v; } } if (d < 1 && on < l && Math.abs(off) > 0.9) { const s = Math.sign(off), v = (m.wantX * z - m.wantZ * x) * s, k = Math.max(0, v + 0.6); m.wantX -= z * s * k; m.wantZ += x * s * k; }
  }
  ready(dt) { // a word, the horns, begin
    const [a, b] = this.fighters.map((f) => f.man), ref = this.refs[0], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i, ['strike', 'bash', 'dash']); else { const m = this.body(i, dt); step(m, ...this.mark[i], 0.7); face(m, this.fighters[1 - i].man.x, this.fighters[1 - i].man.z); m.watch(ref.m.head[0], ref.m.head[1], ref.m.head[2]); } });
    if (this.cue('lower', 0)) { a.guard(1); b.guard(1); if (!this.you(0)) pose(a, 'lower'); if (!this.you(1)) pose(b, 'lower'); }
    if (this.cue('word', 0.4)) this.tell('ready', null, this.player === null ? 'The referee has a word with both.' : 'Stand. Shield up. Wait for the word.'); if (this.cue('guard', 2)) for (const f of this.fighters) f.man.guard(0.6);
    if (this.cue('horns', 2.6)) { this.sound('ready'); this.sound('hush', null, 0.5); } this.part(2.8, 0.9);
    const w = { x: this.s < 1.5 ? a.x : b.x, z: this.s < 1.5 ? a.z : b.z }; if (this.s < 3) ref.go(mx, mz + 0.55 + 0.25 * this.s, w, 'bar'); else ref.go(mx, mz + 3, { x: mx, z: mz }, 'signal', 2.4); this.refs[1]?.go(mx + 0.8, mz - 3.2, { x: mx, z: mz });
    if (this.s > 4.4 && Math.hypot(ref.m.x - a.x, ref.m.z - a.z) > 1.7 && Math.hypot(ref.m.x - b.x, ref.m.z - b.z) > 1.7) { a.walks = b.walks = false; this.go('fight'); this.sound('clamour', null, 0.6); this.tell('begin', null, 'Begin.'); for (const r of this.refs) { r.phi = Math.atan2(r.m.x - mx, r.m.z - mz); r.think = 2; } }
  }

  // ---- the fight
  fight(dt) {
    this.fought += dt; this.minds.forEach((m, i) => { if (!this.you(i)) m?.think(dt); }); for (const f of this.fighters) f.before(dt); const [f, g] = this.fighters, a = f.man, b = g.man; for (const r of this.refs) r.attend(dt, a, b, r.n === 0 ? this.said : null);
    this.watch(dt); if (this.state !== 'fight') return; const y = this.fighters.findIndex((q) => q.order.yield && !q.gaveUp); if (y >= 0) return this.yield(y);
    const lost = this.fighters.findIndex((q) => (q.man.hasShield && q.man.modeL !== 1) || !q.man.modeR); if (lost >= 0) return this.stop('gear', lost);
    if (this.rests < RULES.restMost && this.fought > Math.max(RULES.restFrom, this.lastRest) && Math.max(f.breath, g.breath) < RULES.spent[0] && f.breath + g.breath < RULES.spent[1] && !f.attacking && !g.attacking) { this.lastRest = this.fought + 40; if (rnd() < RULES.restOdds) return this.stop('rest'); } // he looks again after a while
    this.edge = Math.min(inside(a.x, a.z), inside(b.x, b.z)) < RULES.wall || this.world.holes.some((h) => Math.min(Math.hypot(a.x - h.x, a.z - h.z), Math.hypot(b.x - h.x, b.z - h.z)) < h.r + 1) ? (this.edge ?? 0) + dt : 0; if (this.edge > 0.8 && this.fought > (this.called ?? 0) && !f.attacking && !g.attacking) { this.edge = 0; this.called = this.fought + 12; return this.stop('wall'); }
    this.close = gap(a, b) < 1.0 && !f.attacking && !g.attacking ? (this.close ?? 0) + dt : 0; if (this.close > RULES.clinch) return this.stop('clinch');
    if ((this.look = (this.look ?? 1) - dt) < 0) { this.look = 1; if (this.even()) { if (this.fought > RULES.over) return this.both('time'); if (this.fought > RULES.draw && this.fought > (this.asked ?? 0) && Math.min(...this.favour) > 60 && rnd() < RULES.asks) return this.both('house'); } else if (this.fought > RULES.over * 1.15) return this.both('time'); }
  }
  even() { const [f, g] = this.fighters; return Math.abs(f.strength - g.strength) < RULES.equal && Math.abs(this.favour[0] - this.favour[1]) < 26; }
  // the referee looks for men who run or do nothing; the house sees courage; a man loses heart
  watch(dt) {
    const men = this.fighters.map((f) => f.man), d = gap(men[0], men[1]);
    for (let i = 0; i < 2 && this.state === 'fight'; i++) {
      const f = this.fighters[i], m = men[i], o = men[1 - i], L = this.log[i], ux = (o.x - m.x) / (d || 1), uz = (o.z - m.z) / (d || 1), to = m.vx * ux + m.vz * uz, his = -(o.vx * ux + o.vz * uz);
      const runs = (d > 3 && to < -0.45) || (d > 4.6 && to < 0.25 && his > 0.3); L.run = Math.max(0, L.run + (runs ? dt : -dt * 0.5)); if (runs) this.give(i, -1.6 * dt); L.last += dt; L.sat = (L.sat ?? 0) + dt; if ((L.clean = (L.clean ?? 0) + dt) > RULES.forgive && L.warned) { L.warned--; L.clean = 0; } if (d < 3 && !f.spent) this.give(i, 0.06 * dt);
      if (L.last > RULES.stall && (to < 0.2 || d < 3) && L.last >= this.log[1 - i].last) L.idle += dt; else L.idle = 0;
      if (this.fought < (this.warned ?? 0)) continue; if (L.run > RULES.run) { L.run = 0; this.warn(i, 'run'); } else if (L.idle > 1 || L.sat > RULES.turtle) { L.idle = L.sat = 0; L.last = RULES.stall * 0.45; this.warn(i, 'stall'); }
      L.spent = f.spent ? L.spent + dt : Math.max(0, L.spent - dt * 2); L.will -= dt * (f.strength < 40 ? (40 - f.strength) * RULES.heart[1] : 0) + (L.spent > 1.5 && f.strength < 70 ? dt * RULES.heart[2] : 0); // S  hurt and out of breath: his heart goes
      if (this.minds[i] && !this.you(i) && L.will <= 0 && !f.attacking) { f.gaveUp = true; this.beaten(i, 'gave in'); }
    }
  }
  warn(i, why) {
    const L = this.log[i]; this.warned = this.fought + RULES.between; L.warned++; L.clean = 0; this.give(i, -9); this.said = { x: this.fighters[i].man.x, z: this.fighters[i].man.z, t: 1.8 }; this.sound('groan', this.fighters[i].man, 0.5 + 0.1 * L.warned);
    if (L.warned >= RULES.warnings) { this.fighters[i].gaveUp = true; return this.beaten(i, 'would not fight'); }
    this.tell('warn', i, why === 'run' ? this.text(i, 'The referee shouts: stand and fight.', 'The referee shouts at @ to stand and fight.') : this.text(i, 'The referee points at you: attack.', 'The referee points at @: attack.'), { why, n: L.warned });
  }
  stop(why, i = null) {
    this.go('pause'); this.stops = (this.stops ?? 0) + 1; this.why = why; this.long = why === 'rest' ? rnd(...RULES.rest) : why === 'gear' ? 5 : why === 'wall' ? 3 : 2.6; if (why === 'rest') { this.rests++; } for (let k = 0; k < 2; k++) this.drop(k); const s = this.sayStop(why, i); this.lost = i; this.tell('stop', i, s, { why }); this.sound(why === 'rest' ? 'clap' : 'hush', null, 0.6);
  }
  sayStop(why, i) { return why === 'rest' ? 'The referee steps in. Both men are spent. Rest.' : why === 'gear' ? this.text(i, 'The referee stops the fight. Take up your arms.', 'The referee stops the fight. # may take up his arms.') : why === 'wall' ? (this.player === null ? 'The referee calls them away from the wall.' : 'Away from the wall. Back to the middle.') : 'The referee parts you.'.replace('you', this.player === null ? 'them' : 'you'); }
  // stopped: they step apart and breathe, the staff is between them
  pause(dt) {
    const [f, g] = this.fighters, men = [f.man, g.man]; this.fighters.forEach((q, i) => { if (q.gaveUp) return; if (this.you(i)) return this.steer(dt, i, []); const o = Object.assign(q.order, order()), m = men[i], e = men[1 - i]; o.yaw = turn(m, e.x, e.z); o.forward = gap(m, e) < RULES.apart - 0.1 ? -0.7 : 0; o.pitch = -0.1; if (q.caught) o.dash = this.s % 0.4 < 0.2; if (this.why === 'wall') { const [x, z] = this.back(i), k = Math.min(1, Math.hypot(x - m.x, z - m.z)), u = turn(m, x, z) - m.yaw; if (k > 0.2) { o.forward = Math.cos(u) * k; o.right = -Math.sin(u) * k; } } q.before(dt); }); this.part(RULES.near + (this.s > 0.4 ? 0.5 : 0));
    if (this.state !== 'pause') return; const y = this.fighters.findIndex((q) => q.order.yield && !q.gaveUp); if (y >= 0) return this.yield(y); this.between(0, 1, this.s < 1.3 ? 'stepIn' : this.s < this.long - 1.3 ? 'bar' : 'resume', this.s > this.long - 1.2 ? 2.2 : 0.35);
    if (this.why === 'gear' && this.cue('gear', this.long * 0.6)) { const m = this.fighters[this.lost].man; if (m.hasShield && m.modeL !== 1) { m.free[1] = null; m.left(1); } if (!m.modeR) { m.free[0] = null; m.modeR = 1; } } // S  he gets his arms back
    const clear = this.refs.every((r) => men.every((m) => gap(m, r.m) > 1.5)); let fit = this.why !== 'rest' || (f.breath > RULES.fresh && g.breath > RULES.fresh) || this.s > RULES.rest[1]; if (this.why === 'wall' && this.s > this.long - 1.5 && this.s < 14 && men.some((m) => inside(m.x, m.z) < RULES.inner - 1.2)) this.long = this.s + 1.5; if (this.s > this.long && fit && clear && gap(men[0], men[1]) > 1.9) { this.go('fight'); for (const L of this.log) L.last = L.idle = 0; this.sound('clamour', null, 0.4); this.tell('resume', null, 'Go on.'); } else if (this.s > this.long + 8) this.long = this.s - 0.5;
  }
  // where each goes when they were too near the wall: the same two places, moved towards the middle of the sand
  back(i) { const [a, b] = this.fighters.map((f) => f.man); this.inward ??= {}; if (this.inward.n !== this.stops) { const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, h = this.world.holes[0]; let x = mx, z = mz; for (let k = 0; k < 60 && (inside(x, z) < RULES.inner + 1 || (h && Math.hypot(x - h.x, z - h.z) < h.r + 3)); k++) { const l = Math.hypot(x + 4, z) || 1; x -= ((x + 4) / l) * 0.4; z -= (z / l) * 0.4; } const d = gap(a, b) || 1, ux = (b.x - a.x) / d, uz = (b.z - a.z) / d; this.inward = { n: this.stops, at: [-1.5, 1.5].map((s) => [x + ux * s, z + uz * s]) }; } return this.inward.at[i]; }
  // the first referee stands between two men, a little to his own side; the second one beside them
  between(i, j, look, side = 0.35, share = 0.5) {
    const a = this.fighters[i].man, b = this.fighters[j].man, r = this.refs[0], q = this.refs[1], d = gap(a, b) || 1, ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, s = (r.m.x - a.x) * uz - (r.m.z - a.z) * ux > 0 ? 1 : -1, x = a.x + ux * d * share, z = a.z + uz * d * share; r.go(x + uz * s * side, z - ux * s * side, this.foul?.t > this.t ? this.fighters[this.foul.i].man : a, look, REF.run); if (q) q.go(x - uz * s * 2.3, z + ux * s * 2.3, { x, z }, 'watch', 1.5);
  }

  // ---- what the fighters tell. Every event is passed on
  event(kind, who, data = {}) {
    const i = this.fighters.indexOf(who), j = 1 - i, L = this.log[i], by = data.by ? this.fighters.indexOf(data.by) : j; let say = data.say;
    if (this.state === 'fight') {
      const hurt = who.strength < 55; if (/block|parry|wound|armour|shove/.test(kind)) L.last = Math.min(L.last, RULES.stall * 0.5); // he is busy enough
      if (kind === 'drive') { L.last = L.idle = L.sat = 0; if (gap(who.man, who.foe.man) < 3) this.give(i, hurt ? 1.3 : 0.4); }
      else if (kind === 'wound') { this.give(by, 4); this.give(i, -1.5); L.will -= data.wound * RULES.heart[0]; if (data.bare) say ??= this.text(i, 'You are hit.', '# is hit.'); }
      else if (kind === 'armour') this.give(by, 1.5); else if (kind === 'block') { this.give(by, 0.2); this.give(i, 0.6); } else if (kind === 'parry') this.give(i, 3); else if (kind === 'shove') this.give(by, data.firm ? 0.8 : 2.2); else if (kind === 'stagger') this.give(i, -1); else if (kind === 'netted') this.give(by, 5); else if (kind === 'untangled') this.give(i, 2.5); else if (/^(cast|haul|home)$/.test(kind)) L.last = Math.min(L.last, RULES.stall * 0.5);
      else if (kind === 'miss' && who.foe.state === 'free' && gap(who.man, who.foe.man) < 2.6) this.give(j, 1.2);
    } else if (kind === 'drive' && !(this.state === 'verdict' && this.stage === 'order' && i === this.winner) && this.state !== 'end' && this.s > 0.35) this.wrong(i);
    if (kind === 'beaten') { this.on?.(kind, who, { ...data, say: null }); return this.beaten(i, 'beaten'); }
    this.on?.(kind, who, say ? { ...data, say } : data);
  }
  // struck while the fight is stopped, or at a man who has given in: the staff takes the blow
  wrong(i) {
    const L = this.log[i], yielded = this.state === 'appeal' || this.state === 'verdict'; L.foul++; this.give(i, yielded ? -22 : -9); this.foul = { i, t: this.t + 1.5 }; this.sound('groan', this.fighters[i].man, 0.8); this.tell('foul', i, yielded ? this.text(i, 'He has given in. The referee holds your arm.', 'The referee holds the arm of @.') : this.text(i, 'The fight is stopped. The house does not like that.', '# strikes while the fight is stopped.'), { yielded });
  }
  vain(by, f, h) {
    if (this.state === 'verdict' && this.stage === 'order' && this.fighters.indexOf(by) === this.winner && by.line !== 'bash') return this.blow(h); by.man.struck = false; by.man.cancel?.(0.1); by.end(0.5); this.sound('clash', by.man, 0.4);
  }

  // ---- the end
  yield(i) { const f = this.fighters[i]; if (this.state !== 'fight' && this.state !== 'pause') return false; f.gaveUp = true; this.beaten(i, 'gave in'); return true; }
  beaten(i, how) {
    if (this.state === 'pause' || this.state === 'fight') { const twin = this.state === 'fight' && this.fighters[1 - i].gaveUp; if (twin) return this.both('together'); } else return; // both at once, as Priscus and Verus
    const j = 1 - i; this.loser = i; this.winner = j; this.how = how; const f = this.fighters[i], g = this.fighters[j], p = this.pair, B = f.man; for (const k of [0, 1]) this.drop(k); f.gaveUp = true; if (this.log[i].warned > 1) this.give(i, -6); this.go('appeal'); p.winner = g.man; p.beaten = B; p.wounded = f.strength < 22 || f.limp > 0.9; p.did = 0; p.home = null;
    if (how === 'beaten' && B.kit?.moves.dropKnee) { this.sunk = true; B.play('dropKnee', 1.1); pose(B, 'downGuard'); } const u = turn(g.man, B.x, B.z); B.vx += Math.sin(u) * 0.5; B.vz += Math.cos(u) * 0.5; this.sound('down', B); this.tell('appeal', i, how === 'gave in' ? this.text(i, 'You give in. The referee is between you.', '# gives in. The referee holds the winner back.') : how === 'would not fight' ? this.text(i, 'The referee ends it. You would not fight.', 'The referee ends it. # would not fight.') : this.text(i, 'You can do no more. You go down on your knee.', '# goes down. Hold your hand.'.replace(' Hold your hand.', this.player === j ? ' Hold your hand.' : '')), { how });
  }
  // Both stop, standing. The house has asked for it, or they gave in at the same moment, or it has lasted too long.
  both(why) { this.go('appeal'); this.draw = true; this.how = why; this.loser = this.winner = null; const p = this.pair; p.did = 0; p.home = null; p.wounded = false; p.winner = this.fighters[0].man; p.beaten = this.fighters[1].man; for (const k of [0, 1]) this.drop(k); this.share = 1; this.tell('appeal', null, why === 'together' ? 'Both men raise a finger at the same moment.' : why === 'time' ? 'The referee stops the fight. Neither has won.' : 'The house shouts for both men. The referee stops the fight.', { how: why, draw: true }); this.sound('clamour', null, 1); }
  // how much of the house wants him to live: 0 to 1
  // A long fight and wounds move the house; a man who gives in before he has fought has only the usual mercy to hope for.
  judge(i) { const f = this.fighters[i], long = Math.min(1, this.fought / 100) * 7, hurt = f.strength < 50 ? RULES.pity : 0, early = this.how === 'gave in' && this.fought < RULES.early[0] ? RULES.early[1] : 0; return 1 / (1 + Math.exp(-(this.favour[i] + long + hurt + early + rnd(-24, 24) - RULES.liked) / 8)); }

  appeal(dt) {
    if (this.draw) return this.standing(dt); const i = this.loser, B = this.kneel(dt), s = this.s; this.waits(dt);
    if (this.cue('down', this.sunk ? 1 : 0.3)) { if (this.sunk) this.settle(B, 'kneel'); else pose(B, 'kneel', 0.55); B.nod = 12; } if (this.cue('shield', 1.1)) { if (B.hasShield && B.modeL === 1) B.release(1); else if (B.fork) { B.net = 1; B.left(0); } pose(B, B.names?.kneelBare ? 'kneelBare' : 'kneel', 0.3); }
    if (this.cue('finger', 2)) { pose(B, 'appeal'); B.finger = true; B.nod = 0; this.sound('appeal', B); this.sound('hush', B, 0.8); this.tell('hush', i, this.text(i, 'You raise a finger. It is not yours to decide now.', '# raises a finger. He asks to be let go.')); } if (this.cue('arm', 3.2) && B.modeR && (B.fork || rnd() < 0.5)) B.release(0); // A  images show both: the sword laid down, or still in his lowered hand
    if (this.cue('shout', 4.4)) { this.share = this.judge(i); const yes = this.share > 0.5; this.sound(yes ? 'mitte' : 'against', B, 0.5 + Math.abs(this.share - 0.5)); this.tell('clamour', i, this.shout(i), { share: this.share, release: yes }); }
    if (this.cue('box', 6.6)) { this.tell('box', i, 'All look to the box of the emperor.'); this.sound('hush', B, 0.6); } this.guardLoser(0.62, s); if (s > 9) { this.decide(i); this.go('verdict'); this.announce(); }
  }
  // what they shout, and why
  shout(i) {
    const him = this.loser === this.player ? 'you' : 'him', n = this.share, w = this.how === 'would not fight' ? 'would not fight' : this.fought < RULES.early[0] ? 'early' : ''; if (n > 0.85) return 'The whole house shouts: let him go.'; if (n > 0.5) return w === 'early' ? 'It was short. Most of the house shouts all the same: let him go.' : 'Most of the house shouts: let him go.';
    if (w) return w === 'early' ? `The house has seen no fight. It shouts against ${him}.` : 'The house shouts against a man who would not fight.'; return n < 0.2 ? `The house shouts against ${him}.` : `The house is divided. More shout against ${him}.`;
  }
  decide(i) { const yes = this.share > 0.5, follows = rnd() < RULES.house + 0.1 * Math.abs(this.share - 0.5), own = RULES.mercy - (this.fighters[i].man.kind === 'thraex' ? 0.12 : 0); this.released = follows ? yes : rnd() < own; this.with = this.released === yes; } // Domitian cared little for a thraex (Suetonius, Domitian 10): S as a number
  announce() {
    const i = this.loser, r = this.released; if (r) { this.sound('release', this.fighters[i].man); this.tell('verdict', i, this.with ? this.text(i, 'The emperor opens his hand. You are released.', 'The emperor opens his hand. # is released.') : this.text(i, 'The emperor lets you go, against the house.', 'The emperor lets @ go, against the house.'), { released: true }); }
    else { this.sound('hush', this.fighters[i].man, 1); this.tell('verdict', i, this.with ? this.text(i, 'The emperor refuses. You will not be released.', 'The emperor refuses. # will not be released.') : 'The house asks for release. The emperor refuses.', { released: false }); }
  }
  // from the knee he is on into another pose of a kneeling man, without getting up in between
  settle(m, name) { pose(m, name); if (!m.meaning) return; m.was = m.base; m.was2 = m.meaning(); m.intro = null; m.idle(0.3); }
  // the beaten man on his knee, the winner a few steps off
  kneel(dt) { const i = this.loser, B = this.body(i, dt), A = this.fighters[1 - i].man; B.accel = 4; halt(B); if (this.s < 3 && this.state === 'appeal') { face(B, A.x, A.z); B.watch(A.head[0], A.head[1], A.head[2]); } else B.watch(...BOX); return B; }
  waits(dt, far = 2.7) {
    const j = this.winner, f = this.fighters[j], A = f.man, B = this.fighters[1 - j].man; if (this.you(j)) { this.steer(dt, j, []); this.part(RULES.near, 1.1); halt(B); return A; }
    this.body(j, dt); if (this.state === 'appeal') { if (this.cue('threat', 0.4)) pose(A, 'threat'); if (this.cue('lower', 3)) pose(A, 'lower', 0.3); } face(A, B.x, B.z); const d = gap(A, B), v = clamp((d - far) * 1.6, -1, 0.7); A.wantX = Math.abs(v) > 0.1 ? ((B.x - A.x) / d) * v : 0; A.wantZ = Math.abs(v) > 0.1 ? ((B.z - A.z) / d) * v : 0; if (this.s < 5 && this.state === 'appeal') A.watch(B.head[0], B.head[1], B.head[2]); else A.watch(...BOX); return A;
  }
  guardLoser(share) { const s = this.s; this.between(this.winner, this.loser, s < 1.3 ? 'stepIn' : s < 6.5 && this.state === 'appeal' ? 'holdBack' : 'bar', s < 1.4 ? 0.8 : 0.5, share); }
  // a draw: both stand, weapons down
  standing(dt) {
    this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i, []); else { const m = this.body(i, dt), o = this.fighters[1 - i].man, d = gap(m, o); halt(m); if (d < 2.7) { m.wantX = ((m.x - o.x) / d) * 0.6; m.wantZ = ((m.z - o.z) / d) * 0.6; } if (this.s < 2.5) { face(m, o.x, o.z); m.watch(o.head[0], o.head[1], o.head[2]); } else { m.wantYaw = Math.PI + (i ? 0.35 : -0.35); m.watch(...BOX); } } f.gaveUp = false; }); this.part(RULES.near, 1); const men = this.fighters.map((f) => f.man);
    if (this.cue('low', 0.8)) men.forEach((m, i) => { if (!this.you(i)) pose(m, 'lower', 0.35); }); if (this.cue('call', 2.6)) { this.sound('mitte'); this.tell('clamour', null, 'The house calls for both to be released.', { share: 1, release: true, draw: true }); } this.between(0, 1, this.s < 5 ? 'bar' : 'watch', this.s < 5 ? 0.4 : 1.6); if (this.s < 8.5) return;
    if (this.how === 'house' && !this.asked && rnd() < 0.4) { this.asked = this.fought + rnd(25, 45); this.draw = false; this.go('pause'); this.why = 'refused'; this.long = 3.2; for (const m of men) m.guard(0.6); return this.tell('verdict', null, 'The emperor holds to the rule: until one raises a finger. Fight on.', { released: null, draw: true }); }
    this.released = true; this.go('verdict'); this.sound('release'); this.tell('verdict', null, 'Both are released standing. Neither is beaten.', { released: true, draw: true });
  }

  verdict(dt) {
    if (this.draw) { this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i); else { const m = this.body(i, dt); halt(m); if (this.cue(`raise${i}`, 1 + 0.4 * i)) pose(m, 'raise', 0.35); } }); this.between(0, 1, 'show', 1.7); if (this.s > 4.5) this.finish('draw'); return; }
    if (!this.released || this.stage) return this.refused(dt); const B = this.kneel(dt), i = this.loser; this.waits(dt, 3.2); this.guardLoser(0.72); if (this.s > 1) { const r = this.refs[0]; r.go(...this.beside(B, 1.35, r), B, 'show', 1.4); }
    if (this.cue('thanks', 1)) { B.finger = false; pose(B, B.names?.kneelBare ? 'kneelBare' : 'kneel', 0.35); } if (this.cue('up', 2.4) && B.modeR) B.release(0); if (this.cue('rise', 2.6)) pose(B, this.pair.wounded ? 'hurt' : 'tired', 0.3); if (this.s > 4.6) this.finish(this.how);
  }
  beside(m, d, r) { const A = this.fighters[this.winner].man, u = turn(m, A.x, A.z), s = (r.m.x - m.x) * Math.cos(u) - (r.m.z - m.z) * Math.sin(u) > 0 ? 1 : -1; return [m.x + Math.cos(u) * d * s, m.z - Math.sin(u) * d * s]; }
  // Release is refused. Short and without show: he kneels, offers his neck, one thrust. The winner may stand still instead.
  refused(dt) {
    const i = this.loser, j = this.winner, f = this.fighters[j], A = f.man, B = this.body(i, dt), mine = this.you(j); halt(B); face(B, A.x, A.z); B.watch(A.x, 0.4, A.z); this.refs.forEach((r) => r.go(...this.beside(B, r.n ? 2.6 : 2.1, r), B, 'watch', 1.6)); if (this.cue('still', 0.6)) { if (B.modeR) B.release(0); B.finger = false; pose(B, B.names?.kneelBare ? 'kneelBare' : 'kneel', 0.35); B.nod = 26; }
    if (!mine && this.stage === 'order' && this.opts?.promise && this.s - this.since > 1.2) return this.spare(); // they had given each other their hand: src/career
    if (this.stage === '') { this.waits(dt, 1.9); if (this.s < 2.6) return; this.stage = 'order'; this.since = this.s; this.pressed = true; /* a button that is still down from before is no order */ this.fighters[i].gaveUp = false; /* or no blade would meet him */ if (!mine) A.guard(0.5); return this.tell('order', j, this.text(j, 'Strike once, or stand still and lower your sword.', 'The referee steps aside.')); }
    let t = this.s - this.since; if (this.stage === 'order') {
      if (mine && !this.sure) { const d = gap(A, B), u = Math.abs(wrap(turn(A, B.x, B.z) - A.yaw)); if (f.order.strike && !this.pressed && d < BLOW.sure && u < 1) { this.sure = true; this.since = this.s; t = 0; } this.pressed = f.order.strike; if (!this.sure) { this.steer(dt, j, ['strike', 'bash']); this.part(1.2, 0.8); halt(B); if (t > RULES.wait) this.spare(); return; } }
      return this.strikes(dt, j, A, B, mine ? t : t - 1.4);
    }
    if (mine && !(this.sure && this.s < this.fell + 1.6)) { this.sure = false; this.steer(dt, j); } else { this.body(j, dt); halt(A); const d = gap(A, B); if (this.stage === 'dead' && this.s > this.fell + 0.45 && d < 1.9) { A.wantX = ((A.x - B.x) / d) * 0.7; A.wantZ = ((A.z - B.z) / d) * 0.7; } if (!A.act) face(A, B.x, B.z); } if (this.stage === 'dead') { if (B.kit?.moves.takeblow) { if (this.cue('take', this.fell)) { B.nod = 0; B.look = null; if (B.modeL) B.release(1); B.play('takeblow', 1); pose(B, 'dead'); } if (this.cue('fall', this.fell + LAND)) { this.tell('fall', this.loser, null, { back: 0 }); this.sound('down', B, 0.4); } }
      else if (this.cue('fall', this.fell + 0.35)) { this.tell('fall', this.loser, null, { back: 1 }); pose(B, 'fall', 0.5); B.look = null; B.nod = 0; this.sound('down', B, 0.4); } if (this.cue('sword', this.fell + 1.9) && !mine) pose(A, 'lower', 0.3); if (this.s > this.fell + 5) this.finish('killed'); } else if (this.s > this.fell + 4) this.finish('spared');
  }
  // One blow that does not miss: he takes his place before the kneeling man, sets the point and drives it down. For the player too, once he has given the order: nobody should have to aim at a man who offers his neck.
  strikes(dt, j, A, B, t) {
    const D = A.kit.moves.deathblow, N = this.neck ??= [0, 0, 0]; partAt(B, 'neck', N); this.body(j, dt); if (A.modeL === 1) { A.lean[21] = 0.34; A.lean[22] = -0.3; } /* no need of the shield now, and he has to see */ if (t < 0) { halt(A); face(A, N[0], N[2]); return; } const m = A.act;
    if (!D) { halt(A); if (t > 1) this.blow({ what: 'neck', at: [...N], u: 0, v: 0 }); return; }
    if (m !== D) { const dx = A.x - N[0], dz = A.z - N[2], l = Math.hypot(dx, dz) || 1, [mx, , mz] = this.fighters[j].ends('deathblow'), ux = dx / l, uz = dz / l, x = N[0] + ux * (mz - BLOW.reach) + uz * mx, z = N[2] + uz * (mz - BLOW.reach) - ux * mx, off = Math.hypot(x - A.x, z - A.z); this.fighters[j].end(0); face(A, N[0], N[2]); if (A.wantYaw !== undefined) A.watch(...N); step(A, x, z, BLOW.press, 3); if ((off < BLOW.near && Math.abs(wrap(A.wantYaw - A.yaw)) < 0.08) || t > BLOW.most) { A.stop = null; A.guard(0.3); A.play('deathblow', 1); } return; }
    halt(A); A.wantYaw = A.yaw; A.watch(...N); if (A.t > D.hit - 0.14) A.steer(N[0], N[1], N[2], Math.min(1, dt * 25)); if (A.t >= D.hit) { A.struck = true; this.off = Math.hypot(A.tip[0] - N[0], A.tip[1] - N[1], A.tip[2] - N[2]); this.blow({ what: 'neck', at: [...N], u: 0, v: 0 }); }
  }
  blow(h) { const j = this.winner; this.fighters[this.loser].gaveUp = true; this.stage = 'dead'; this.fell = this.s; this.dark = this.you(this.loser); this.released = false; this.sound('hush', this.fighters[this.loser].man, 1); this.tell('blow', this.loser, this.text(this.loser, 'You offer your neck. It is quick.', 'One thrust. It is over.'), { ...h, by: this.fighters[j], dark: this.dark }); }
  spare() { const i = this.loser; this.fighters[i].gaveUp = true; const B = this.fighters[i].man; this.stage = 'spared'; this.fell = this.s; this.released = true; pose(B, 'tired', 0.3); B.nod = 0; this.sound('mitte', B, 0.7); this.tell('spared', this.winner, this.text(this.winner, 'You do not strike. The referee lifts his staff, and the man is led away alive.', 'He does not strike. The referee lifts his staff, and you are led away alive.')); } // S  no text tells of this

  finish(how) {
    const p = this.pair, w = this.world, palm = this.draw ? [0, 1].filter((i) => this.log[i].foul < 2) : this.log[this.winner].foul < 2 ? [this.winner] : []; this.result = { winner: this.draw ? null : this.winner, loser: this.draw ? null : this.loser, how, released: this.released, draw: !!this.draw, palm: palm.slice(), fought: this.fought, favour: this.favour.slice(), share: this.share };
    this.go('end'); this.palms = palm; this.freed = this.s; p.set('leave'); p.home = this.fighters[this.loser ?? 1].man.x < 0 ? 0 : 1; this.out = [0, 1].map(() => ({ t: 0, did: 0 })); if (this.draw && this.fighters[1].man.modeR) { const m = this.fighters[1].man; if (!this.you(1)) pose(m, 'lower', 0.35); m.release(0); this.out[1].did = 1; }
    const win = this.fighters[this.winner ?? 0].man, B = this.fighters[this.loser ?? 1].man; p.winner = win; p.beaten = B; if (how === 'killed') p.wounded = false; w.collect(p); if (!palm.length) w.bearer.job = null;
    this.tell('end', this.winner ?? null, this.draw ? 'A draw. Both go out with honour.' : !palm.length ? this.text(this.winner, 'You have won, but there is no palm for you.', '# has won, but gets no palm.') : this.you(this.winner) ? 'You have won. A palm is brought to you.' : this.you(this.loser) ? (this.released ? 'You have lost, and you live. Walk to the gate.' : 'You have lost.') : `${this.name(this.winner)} has won.`, { result: this.result });
  }

  // ---- the way out
  after(dt) {
    const men = this.fighters.map((f) => f.man); if (this.gone) return;
    men.forEach((m, i) => { if (!m.shown) return; if (i === this.loser && !this.released) { this.body(i, dt); halt(m); return; } if (i === this.loser) this.leave(dt, m, i, this.pair.home, 0); else this.winnerGoes(dt, m, i); }); this.lead(dt, men);
    if (men.every((m, i) => !m.shown || (i === this.loser && !this.released)) || this.s > 170) { this.gone = true; this.tell('gone', null, null, { result: this.result }); }
  }
  leave(dt, m, i, g, wait) {
    const o = this.out[i], p = this.pair, G = GATES[g]; o.t += dt; const mine = this.you(i) && !o.auto; if (mine) { this.steer(dt, i, ['strike', 'bash', 'dash']); m.walks = true; if (Math.hypot(m.x - G.in[0], m.z - G.in[1]) < 5 || o.t > RULES.stroll + wait) { o.auto = true; pose(m, m.palm ? 'palm' : p.wounded && i === this.loser ? 'hurt' : 'tired'); } return; }
    this.body(i, dt); if (i === this.loser && p.wounded && !this.world.helped(p) && o.t < 26 && this.world.porter.job?.pair === p) { halt(m); return; } m.walks = true; m.look = null; p.away(m, g, i === this.loser ? (p.wounded ? 0.62 : 1.1) : 1.2);
  }
  winnerGoes(dt, m, i) {
    const o = this.out[i], w = this.world, k = w.bearer, due = this.palms.includes(i), g = this.draw ? i : 1 - this.pair.home; if (due && !m.palm) { // he waits for his palm
      o.t += dt; if (this.draw && i === 1) { if (this.fighters[0].man.palm && !k.job && !o.sent) { if (!k.holds) { o.sent = true; k.palm = true; k.job = { pair: this.pair, man: m, stage: 0, t: 0 }; } else if (o.t > 70) m.palm = true; } } if (o.t > 95) m.palm = true;
      if (this.you(i)) this.steer(dt, i, ['strike', 'bash', 'dash']); else { this.body(i, dt); halt(m); if (k.job?.man === m && gap(k, m) < 4) { face(m, k.x, k.z); m.watch(k.head[0], k.head[1], k.head[2]); if (!o.near) { o.near = true; pose(m, 'lower', 0.35); m.nod = 0; } } else { m.wantYaw = turn(m, BOX[0], BOX[2]) + 0.8 * Math.sin(o.t * 0.35); m.watch(...BOX); if (o.did === 0 && o.t > 1) { o.did = 1; pose(m, 'raise', 0.35); } } } if (m.palm) o.t = 0; return;
    }
    if (!o.has) { o.has = true; o.t = 0; if (due) { if (!m.modeR) m.modeR = 1; this.sound('palm', m); this.tell('palm', i, this.text(i, 'You have the palm. The house shouts your name.', '# has the palm.')); } } o.t += dt; if (this.you(i)) { o.t -= dt; return this.leave(dt, m, i, g, 8); }
    if (due && o.t < 5.5) { this.body(i, dt); halt(m); pose(m, 'raise', 0.4); m.wantYaw = turn(m, BOX[0], BOX[2]) + 0.8 * Math.sin(o.t * 0.6); return; } if (!o.off) { o.off = true; pose(m, due ? 'palm' : 'carry', 0.4); } o.t -= dt; this.leave(dt, m, i, g, 0);
  }
  lead(dt, men) { // the referees go to their old places, clear of everybody
    this.refs.forEach((r) => { const x = this.mark[0][0] + RULES.marks / 2, z = this.mark[0][1] + (r.n ? -3.4 : 3.2), at = men.find((m) => m.shown) ?? { x, z }; const near = men.some((m) => m.shown && Math.hypot(m.x - x, m.z - z) < 1.6); if (this.s < 1.5 || near) { halt(r.m); r.m.walks = false; pose(r.m, 'watch'); face(r.m, at.x, at.z); } else r.go(x, z, at, 'watch', 1.1); });
  }
  // Gives everything back. Call it in any state; both men leave the picture if they are still on the sand.
  end() {
    const p = this.pair; if (p.held !== this.held) return; p.held = null; delete this.world.rake; for (const f of this.fighters) { delete f.struck; delete f.shoved; f.on = null; f.free(); f.gaveUp = false; f.man.finger = false; f.man.nod = 0; f.man.palm = false; f.man.shown = false; f.man.cancel?.(); } this.clear(p, []); Object.assign(p, this.saved); p.again = undefined; if (this.other) { delete this.other.referee; this.other.again = undefined; this.other.ref.pair = this.other; }
  }
}
