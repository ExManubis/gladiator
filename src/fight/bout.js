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
import { RefereeGaze } from './referee.js';
import { clamp, wrap, rnd } from '../arena_man.js';
import { GATES, inside } from '../arena_fight.js';
import { order } from './fighter.js';
import { hang } from './ending.js';

// Events, on(kind, who, data), data.say is for the screen: enter ready begin warn foul stop resume appeal hush clamour box verdict order blow spared end palm gone fine, and all of the fighters.
// fine: who struck, data.what 'riposte' (an answer to a blow he turned aside), 'feint' (after a blow he only showed, or one that turned into another) or 'flow' (one blow out of another), data.on the man who was hit. Comes right after the wound.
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
  fine: { riposte: [1.3, 2], feint: [1.4, 1.5], flow: [0, 1] }, look: 0.9, // S  seconds within which the blow must land, and what it gains with the house; seconds the referee looks at him
  stroll: 22,                                   // S  seconds after which the player's body finds the way out by itself
};
const REF = { r: [2.9, 3.3], safe: 1.75, walk: 1.1, run: 2.9 }; // S  where referees stand and how fast they give way
export const BOX = [0, 9, -30];                         // the emperor's box, north, at the middle of the long side
export const CRIER = [-5.77, 4.18, -25.67];                 // S  m  the mouth of the crier, on the landing beside the box (R, Suetonius, Domitian 13.1: a crier bids the house be silent, at another contest)
export const BLOW = { reach: 0.1, near: 0.05, most: 5, sure: 5, press: 1.1 }; // S  the death blow: metres and seconds within which he takes his place; from how far off the player's order is carried out; metres a second. reach: how much nearer he stands than the recorded man
export const LAND = 1; // seconds of all/takeblow at which the body meets the sand
const EXTRA = { fall: ['all/lie', 'people/walk', 'all/fall'] }; // clips that no pose of arena_man.js names
export const turn = (a, x, z) => Math.atan2(x - a.x, z - a.z), gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const halt = (m) => { m.wantX = m.wantZ = 0; }, face = (m, x, z) => { m.wantYaw = turn(m, x, z); };
export const step = (m, x, z, top, gain = 2.4) => { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz), v = Math.min(top, d * gain); if (d < 0.05) return halt(m); m.wantX = (dx / d) * v; m.wantZ = (dz / d) * v; };
export const pose = (m, name, pace = 0.45) => m.setBase(m.fork && /^(lower|raise|threat|carry)$/.test(name) ? `${name}Fork` : name, pace);

// ---- a referee: he stands and looks on, takes a few steps when the fight turns, and is never in the way
class Referee {
  constructor(man, bout, n) { this.gaze = new RefereeGaze(n); Object.assign(this, { m: man, bout, n, phi: 0, r: REF.r[n], think: 0, going: false }); }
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
    const saw = this.bout.saw?.m; m.wary = 0.2; face(m, mx, mz); this.gaze.update(this.bout, dt, m, say || saw); if (say) face(m, say.x, say.z); pose(m, say ? 'point' : near < 2.1 || (saw && !this.n) ? 'signal' : 'watch');
  }
  // to a place, eyes on a man
  go(x, z, at, look = 'watch', top = 1.5) { const m = this.m, d = Math.hypot(x - m.x, z - m.z); m.accel = 9; m.turnRate = 4.5;
    const far = look !== 'stepIn' && d > (m.walks ? 0.8 : 1.6); if (!far) top = Math.min(top, look === 'stepIn' ? 1.7 : 1.15); else m.accel = 5; // S  a longer way he walks, turned to where he goes; steps to the side are short and slow, or his head runs ahead of his feet
    if (far) { m.walks = true; face(m, x, z); const k = clamp(1.1 - Math.abs(wrap(m.wantYaw - m.yaw))); m.wantX = Math.sin(m.yaw) * top * k; m.wantZ = Math.cos(m.yaw) * top * k; pose(m, 'staffwalk'); } else { m.walks = false; step(m, x, z, top); face(m, at.x, at.z); pose(m, d < 1.2 || look === 'stepIn' ? look : 'watch', 0.65); }
    if (this.n || !/bar|stepIn|holdBack|holdArm|resume/.test(look)) for (const { man: f } of this.bout.fighters) { const dx = m.x - f.x, dz = m.z - f.z, l = Math.hypot(dx, dz) || 0.01, v = (1.45 - l) * 5, out = (m.wantX * dx + m.wantZ * dz) / l; if (!f.shown || l > 1.45 || out > v) continue; const s = dx * m.wantZ - dz * m.wantX > 0 ? 1 : -1; m.wantX += (dx / l) * (v - out) - (dz / l) * s * 0.7; m.wantZ += (dz / l) * (v - out) + (dx / l) * s * 0.7; } // round a man, not through him
    m.watch(at.x, 1.4, at.z); }
}

export class Bout {
  // fighters: [a, b]. minds: [mind or null, ...]. player: 0, 1 or null. on(kind, who, data).
  // quick: they stand on their marks at once. alone: the other pair leaves the sand and its referee helps here. at: [x, z] of the middle.
  constructor({ pair, fighters, minds = [null, null], player = null, on = null, quick = true, alone = true, at = [-4, 0] }) {
    Object.assign(this, { pair, world: pair.world, fighters, minds, player, on, state: 'enter', t: 0, s: 0, fought: 0, favour: [50, 50], result: null, quick, dark: false, gone: false, stage: '', cues: new Set(), rests: 0, lastRest: 0, scene: null });
    this.log = fighters.map(() => ({ run: 0, idle: 0, warned: 0, drives: 0, paid: 0, parried: -9, feinted: -9, foul: 0, will: 100, spent: 0, last: 0 })); this.saved = { x0: pair.x0, z0: pair.z0, bout: pair.bout }; [pair.x0, pair.z0] = at; pair.x = at[0]; pair.z = at[1];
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
  name(i, big = true) { if (this.player !== null && i !== this.player && this.names?.foe) return this.names.foe; const [a, b] = this.fighters.map((f) => f.kind.name), s = a !== b ? `the ${this.fighters[i].kind.name}` : this.player !== null ? 'your opponent' : `the ${i ? 'second' : 'first'} ${a}`; return big ? s[0].toUpperCase() + s.slice(1) : s; }
  text(i, you, he) { return this.you(i) ? you : he.replace('#', this.name(i)).replace('@', this.name(i, false)); }
  give(i, n) { const f = this.favour; f[i] = clamp(f[i] + (n > 0 ? n * RULES.gain * clamp((100 - f[i]) / 50, 0, 1) ** 1.6 : n * clamp((f[i] + 4) / 40, 0.05, 1)), 0, 100); }
  get steers() { return this.player !== null && !this.sure && (this.loser !== this.player || (this.state === 'end' && !!this.out?.[this.player].walks)); } // does the player move his own body now?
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
  update(dt) { this.t += dt; this.s += dt; this[this.state === 'end' ? 'after' : this.state](dt); if (/appeal|verdict|end/.test(this.state)) for (const f of this.fighters) f.nets?.end(dt); if (this.state !== 'end' && this.state !== 'enter') for (const f of this.fighters) this.fence(f.man); if (this.said && (this.said.t -= dt) < 0) this.said = null; if (this.saw && (this.saw.t -= dt) < 0) this.saw = null; return false; } // false: the referees are placed here

  enter(dt) { // each comes in by his own gate
    if (this.cue('open', 0)) { this.world.say('enter', 0, 0, 0); this.tell('enter', null, this.player === null ? 'Both gladiators enter the arena.' : 'Approach the referee.'); }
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
    const [a, b] = this.fighters.map((f) => f.man), ref = this.refs[0], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i, ['strike', 'bash', 'dash']); else { const m = this.body(i, dt); step(m, ...this.mark[i], 0.7); face(m, this.fighters[1 - i].man.x, this.fighters[1 - i].man.z); const p = this.entrance, other = this.fighters[1 - i].man;
      const lock = p ? clamp((this.s - (p.aggressive ? 0.55 : 1.55)) / 0.55) : 0;
      const nod = p?.friend || p?.meetings ? Math.sin(Math.PI * clamp((this.s - 2.1) / 0.72)) ** 2 : 0;
      const look = j => ref.m.head[j] * (1 - lock) + other.head[j] * lock;
      m.watch(look(0), look(1) - nod * 0.7, look(2));
      if (p) {
        const brace = Math.sin(Math.PI * clamp((this.s - 1.3) / 2.6)) ** 2;
        m.lean[6] = 3 * nod + (p.aggressive ? 5 : 2) * brace;
        m.lean[1] = -0.024 * brace;
        m.lean[7] = (p.aggressive ? -6 : 3) * brace;
      }
    } });
    if (this.cue('lower', 0)) { a.guard(1); b.guard(1); if (!this.you(0)) pose(a, 'lower'); if (!this.you(1)) pose(b, 'lower'); }
    if (this.cue('word', 0.4)) this.tell('ready', null, this.player === null ? 'The referee speaks to both gladiators.' : 'Wait for the referee’s signal.'); if (this.cue('guard', 2)) for (const f of this.fighters) f.man.guard(0.6);
    if (this.cue('horns', 2.6)) { this.sound('ready'); this.sound('hush', null, 0.5); } this.part(2.8, 0.9);
    const turn = clamp((this.s - 1.05) / 0.85), w = { x: a.x + (b.x - a.x) * turn, z: a.z + (b.z - a.z) * turn };
    const retreat = 0.55 + 0.65 * (1 - clamp(this.s / 0.85)) + 1.12 * clamp((this.s - 1.85) / 1.15);
    if (this.s < 3) ref.go(mx, mz + retreat, w, 'bar'); else ref.go(mx, mz + 3, { x: mx, z: mz }, 'signal', 2.4); this.refs[1]?.go(mx + 0.8, mz - 3.2, { x: mx, z: mz });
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
    this.tell('warn', i, why === 'run' ? this.text(i, 'The referee warns you to stand and fight.', 'The referee shouts at @ to stand and fight.') : this.text(i, 'Attack!', 'The referee orders @ to attack.'), { why, n: L.warned });
  }
  stop(why, i = null) {
    this.go('pause'); this.stops = (this.stops ?? 0) + 1; this.why = why; this.long = why === 'rest' ? rnd(...RULES.rest) : why === 'gear' ? 5 : why === 'wall' ? 3 : 2.6; if (why === 'rest') { this.rests++; } for (let k = 0; k < 2; k++) this.drop(k); const s = this.sayStop(why, i); this.lost = i; this.tell('stop', i, s, { why }); this.sound(why === 'rest' ? 'clap' : 'hush', null, 0.6);
  }
  sayStop(why, i) { return why === 'rest' ? 'Rest. Wait for the signal.' : why === 'gear' ? this.text(i, 'The referee pauses the bout. Retrieve your weapon.', 'The referee pauses the bout so @ can retrieve a weapon.') : why === 'wall' ? (this.player === null ? 'The referee calls them away from the wall.' : 'Return to the centre.') : 'The referee parts you.'.replace('you', this.player === null ? 'them' : 'you'); }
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
    const i = this.fighters.indexOf(who), j = 1 - i, L = this.log[i], by = data.by ? this.fighters.indexOf(data.by) : j; let say = data.say; this.note(kind, i, by, data);
    if (this.state === 'fight') {
      if (!data.same && data.at && /^(wound|armour|block|parry)$/.test(kind)) {
        this.lastContact = { man: who.man, time: this.t, at: [...data.at], hold: kind === 'wound' ? .6 : .28 };
      }
      const hurt = who.strength < 55; if (/block|parry|wound|armour|shove|hooked/.test(kind)) L.last = Math.min(L.last, RULES.stall * 0.5); // he is busy enough
      if (kind === 'drive') { L.drives++; if (L.drives > (L.shown ?? 0) + 1) L.feinted = -9; L.last = L.idle = L.sat = 0; if (gap(who.man, who.foe.man) < 3) this.give(i, hurt ? 1.3 : 0.4); }
      else if (kind === 'feint' || (kind === 'change' && !data.free)) { L.feinted = this.t; L.shown = L.drives; }
      else if (kind === 'wound') { const B = this.log[by], more = B.paid === B.drives && B.drives > 0; /* another part of the same cut */ B.paid = B.drives; if (!more) { this.give(by, 4); this.give(i, -1.5); } L.will -= data.wound * RULES.heart[0]; if (data.bare && !more) say ??= this.text(i, 'You are hit.', '# is hit.'); }
      else if (kind === 'armour') this.give(by, 1.5); else if (kind === 'block') { this.give(by, 0.2); this.give(i, 0.6); } else if (kind === 'parry') { this.give(i, 3); L.parried = this.t; } else if (kind === 'shove') this.give(by, data.firm ? 0.8 : 2.2); else if (kind === 'stagger') this.give(i, -1); else if (kind === 'hooked') this.give(by, 1.5); else if (kind === 'netted') this.give(by, 5); else if (kind === 'untangled') this.give(i, 2.5); else if (/^(cast|haul|home)$/.test(kind)) L.last = Math.min(L.last, RULES.stall * 0.5);
      else if (kind === 'miss' && who.foe.state === 'free' && gap(who.man, who.foe.man) < 2.6) this.give(j, 1.2);
    } else if (kind === 'drive' && !(this.state === 'verdict' && this.stage === 'order' && i === this.winner) && this.state !== 'end' && this.s > 0.35) this.wrong(i);
    if (kind === 'beaten') { this.on?.(kind, who, { ...data, say: null }); return this.beaten(i, 'beaten'); }
    this.on?.(kind, who, say ? { ...data, say } : data); if (kind === 'wound' && data.bare && this.state === 'fight') this.fine(by, i);
  }
  // A blow that a house of judges likes to see. Once for each blow; it moves the favour a little and changes nothing in the course.
  fine(by, i) {
    const B = this.log[by], f = this.fighters[by], F = RULES.fine; if (B.praised === B.drives && B.drives > 0) return; const what = this.t - B.parried < F.riposte[0] ? 'riposte' : this.t - B.feinted < F.feint[0] ? 'feint' : (f.flow ?? 0) > 1 ? 'flow' : ''; if (!what) return;
    B.praised = B.drives; B.parried = B.feinted = -9; this.give(by, F[what][1]); this.saw = { m: f.man, t: RULES.look }; this.tell('fine', by, null, { what, on: this.fighters[i], flow: f.flow ?? 0 });
  }
  // struck while the fight is stopped, or at a man who has given in: the staff takes the blow
  wrong(i) {
    const L = this.log[i], yielded = this.state === 'appeal' || this.state === 'verdict'; L.foul++; this.give(i, yielded ? -22 : -9); this.foul = { i, t: this.t + 1.5 }; this.sound('groan', this.fighters[i].man, 0.8); this.tell('foul', i, yielded ? this.text(i, 'Your opponent surrendered. Stop attacking.', 'The referee holds the arm of @.') : this.text(i, 'Stop attacking while the bout is paused.', '# strikes while the fight is stopped.'), { yielded });
  }
  vain(by, f, h) {
    if (this.state === 'verdict' && this.stage === 'order' && this.fighters.indexOf(by) === this.winner && by.line !== 'bash') return this.blow(h); by.man.struck = false; by.man.cancel?.(0.1); by.end(0.5); this.sound('clash', by.man, 0.4);
  }

  // ---- the end
  yield(i) { const f = this.fighters[i]; if (this.state !== 'fight' && this.state !== 'pause') return false; f.gaveUp = true; this.beaten(i, 'gave in'); return true; }
  beaten(i, how) {
    if (this.state === 'pause' || this.state === 'fight') { const twin = this.state === 'fight' && this.fighters[1 - i].gaveUp; if (twin) return this.both('together'); } else return; // both at once, as Priscus and Verus
    const j = 1 - i; this.loser = i; this.winner = j; this.how = how; const f = this.fighters[i], g = this.fighters[j], p = this.pair, B = f.man; for (const k of [0, 1]) this.drop(k); f.gaveUp = true; if (this.log[i].warned > 1) this.give(i, -6); this.go('appeal'); p.winner = g.man; p.beaten = B; p.wounded = f.strength < 22 || f.limp > 0.9; p.did = 0; p.home = null;
    const hit = how==='beaten' && f.lastHit?.age<.45 ? f.lastHit : null;
    this.fallHit = hit;
    const leg = /thigh|shin/.test(hit?.part);
    if (how==='beaten' && B.kit?.moves.dropKnee) {
      this.sunk=true;
      B.play('dropKnee', hit ? (leg ? 1.36 : 1+.17*hit.force) : 1.1);
      pose(B,'downGuard');
    }
    const u=turn(g.man,B.x,B.z), back=hit ? (leg ? .18 : .35+.27*hit.force) : .5;
    const across=hit ? hit.side*hit.force*.47 : 0;
    B.vx += Math.sin(u)*back + Math.cos(B.yaw)*across;
    B.vz += Math.cos(u)*back - Math.sin(B.yaw)*across;
    this.sound('down', B); this.tell('appeal', i, how === 'gave in' ? this.text(i, 'You surrender.', '# surrenders. Stop attacking.') : how === 'would not fight' ? this.text(i, 'The referee ends the bout because you refused to fight.', 'The referee ends the bout because @ refused to fight.') : this.text(i, 'You fall to one knee.', this.player === j ? '# is down. Stop attacking.' : '# is down.'), { how });
  }
  // Gives everything back. Call it in any state; both men leave the picture if they are still on the sand.
  end() {
    const p = this.pair; if (p.held !== this.held) return; p.held = null; this.staff?.end(); delete this.world.rake; for (const f of this.fighters) { delete f.struck; delete f.shoved; f.on = null; f.free(); f.gaveUp = false; f.man.finger = false; f.man.nod = 0; f.man.palm = false; f.man.shown = false; f.man.cancel?.(); } this.clear(p, []); Object.assign(p, this.saved); p.again = undefined; if (this.other) { delete this.other.referee; this.other.again = undefined; this.other.ref.pair = this.other; }
  }
}
hang(Bout); // the ending: from the word of the referee to the way out
