// The attendants in the ending of a bout: one brings the palm and what goes with it, one helps the beaten man up, two carry a dead man off on a bier.
// Takes the staff of arena_fight.js over while an ending runs and gives it back. No three.js. What the things look like: src/ending/things.js reads `bout.hands` and `bout.bier`.
// Grades: A a palm and money for the winner (Martial, Spectacles 29; Suetonius, Claudius 21). R men who carry the dead off on a bier. S who walks where and when, where the bier waits, that nothing is hidden.
import { clamp, wrap, ease } from '../arena_man.js';
import { GATES, inside, walk } from '../arena_fight.js';
import { BOX, halt, face, gap, turn, step, pose } from './bout.js';

const T_BOX = 9.5, RUN = 3.1;                     // S  seconds from the blow: by now they are out of his sight (ending.js T.box); metres a second of a man who hurries across the sand
const HASTE = [1.2, 2.2], WAIT = 3.4;               // S  metres a second: a stroll, and as fast as a man walks who is waited for; metres from the winner at which the palm waits
const GIVE = { near: 0.95, reach: 1.25, still: 0.5, arm: 0.35, meet: 0.95, next: 1.1 }; // S  metres; metres a second of a man who can be handed something; seconds: his weapon is taken, the first thing is in his hand, and each one after it
const QUIET = 4;                                    // S  seconds after the blow in which nobody comes
const POLE = 1.16, LOW = 0.08, HIGH = 0.72, SIDE = 0.68; // S  metres: from the middle of the bier to each bearer; its bed on the sand and carried; how far beside the dead man it is set down
const BED = { high: 0.765, low: 0.13 };               // S  metres: the same with the real clips of the bearers (staff/lift), whose hands are there
const TIME = { down: 0.9, load: 1.9, back: 1, lift: 1.1 }; // S  seconds
const SIDE2 = 0.66;                                   // S  metres from hips to hips: he stands beside the man he lifts, not in him (BESIDE in tools/hero/moves_end.py, where his hands are laid on him)
export const has = (m, clip) => !!m.M?.clips?.[clip];
// The pose with this name if the clip is there; or else the one there is today. Straight: from the knee he is on, without getting up in between
// S  Nobody stands between the player and the box while he looks there: such a place moves round him to the nearer side
const CLEAR = 0.62; export function clearOf(bout, x, z) {
  const m = bout.fighters[bout.player ?? -1]?.man; if (!m) return [x, z]; const u = Math.atan2(BOX[0] - m.x, BOX[2] - m.z), dx = x - m.x, dz = z - m.z, r = Math.hypot(dx, dz), d = wrap(Math.atan2(dx, dz) - u);
  if (r > 9 || Math.abs(d) >= CLEAR) return [x, z]; const a = u + (d < 0 ? -CLEAR : CLEAR); return [m.x + Math.sin(a) * r, m.z + Math.cos(a) * r];
}
// ---- S  the view that stays free from the hush for the box until the blow: 20 degrees to either side of the box and of the other man, seen by the player (or by the winner when nobody plays), and the width of whoever stands there
const FREE = { half: [0.5, 0.36], body: 0.42, far: 24 };  // radians, box and man; metres from the middle of a man to the end of his elbow or staff; metres beyond which nobody covers anything
export const seer = (bout) => bout.fighters[bout.player ?? bout.winner ?? 0].man;
// the two directions, [box, the other man]
export function views(bout) { const m = seer(bout), o = bout.fighters.map((f) => f.man).find((q) => q !== m); return [Math.atan2(BOX[0] - m.x, BOX[2] - m.z), turn(m, o.x, o.z)]; }
// radians by which a man at x, z is clear of the nearer of the two; below 0 he stands in the way
export function clear(bout, x, z) { const m = seer(bout), r = Math.hypot(x - m.x, z - m.z), a = Math.atan2(x - m.x, z - m.z); return r > FREE.far ? 1 : Math.min(...views(bout).map((v, i) => Math.abs(wrap(a - v)) - FREE.half[i])) - Math.atan(FREE.body / Math.max(r, 0.4)); }
// the best place by `cost`, looked for on rings round him who looks. Kept as long as it is good enough, or men would wander about
export function place(bout, who, rings, cost, cross = 3) {
  const m = seer(bout), was = who.spot, now = turn(m, who.x, who.z), V = views(bout), price = (x, z) => { const a = Math.atan2(x - m.x, z - m.z), way = wrap(a - now); let c = cost(x, z, a) + 0.25 * Math.hypot(x - who.x, z - who.z); if (inside(x, z) < 2) c += 60; for (const h of bout.world.holes) if (Math.hypot(x - h.x, z - h.z) < h.r + 0.8) c += 60; c += 90 * Math.max(0, 0.02 - clear(bout, x, z)); for (const v of V) { const d = wrap(v - now); if (d * way > 0 && Math.abs(d) < Math.abs(way)) c += cross; } return c; };
  const old = was && was.bout === bout ? price(was.x, was.z) : 1e9; let best = 1e9, to = null; for (const r of rings) for (let k = 0; k < 48; k++) { const a = (k / 24) * Math.PI, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r, c = price(x, z); if (c < best) { best = c; to = [x, z]; } }
  if (old > best + 1.2) who.spot = { x: to[0], z: to[1], bout }; return [who.spot.x, who.spot.z];
}
// a way there that goes round him who looks and not through what he looks at: the next point of it, or null when he has to wait
export function round(bout, who, x, z, strict) {
  const m = seer(bout), r = gap(who, m), a = turn(m, who.x, who.z), b = Math.atan2(x - m.x, z - m.z), R = Math.hypot(x - m.x, z - m.z), V = views(bout), d = wrap(b - a), over = (w) => V.some((v) => { const q = wrap(v - a), s = w > 0 ? (q < 0 ? q + 2 * Math.PI : q) : (q > 0 ? q - 2 * Math.PI : q); return Math.abs(s) < Math.abs(w); });
  let w = d; if (strict && over(w)) { w = d - Math.sign(d || 1) * 2 * Math.PI; if (over(w)) { if (clear(bout, who.x, who.z) > 0) return null; const n = V.reduce((p, v) => (Math.abs(wrap(a - v)) < Math.abs(wrap(a - p)) ? v : p)), q = a + (wrap(a - n) < 0 ? -0.25 : 0.25), l = Math.max(2.2, r); return [m.x + Math.sin(q) * l, m.z + Math.cos(q) * l]; } } if (Math.abs(w) < 0.6) return [x, z];
  const t = a + Math.sign(w) * 0.5, l = Math.max(2.2, r + (R - r) * Math.min(1, 0.5 / Math.abs(w))); let p = [m.x + Math.sin(t) * l, m.z + Math.cos(t) * l], n = l; while (inside(...p) < 1.6 && n > 2.2) { n -= 0.4; p = [m.x + Math.sin(t) * n, m.z + Math.cos(t) * n]; } return p;
}
export const act = (m, name, clips, old, pace = 0.4, straight = false) => { const ok = has(m, clips[0]) && m.names; if (ok && !m.names[name]) m.names[name] = [clips[0], has(m, clips[1]) ? clips[1] : 'people/walk']; const n = ok ? name : old, was = m.base; if (n) pose(m, n, pace); if (straight && ok && m.base !== was && m.meaning) { m.was = m.base; m.was2 = m.meaning(); m.intro = null; m.idle(0.25); } return ok; };
const at = (b, s) => [b.x + Math.sin(b.yaw) * POLE * s, b.z + Math.cos(b.yaw) * POLE * s];

export class Attendants {
  constructor(bout) {
    const w = (this.w = bout.world); this.bout = bout; this.own = Object.getPrototypeOf(w); [this.raker, this.porter, this.bearer] = w.staff; this.taken = []; this.list = []; this.t = 0; this.give = null; this.mode = 'idle'; this.help = 'idle';
    w.rake = w.crown = () => {}; w.carry = (dt) => this.update(dt); for (const m of w.staff) { m.job = null; m.friend = null; m.pair = bout.pair; } // of this pair now: walk() leads everybody else in a wide ring round it
    const [x, z] = this.place(); bout.bier = { x, z, yaw: Math.atan2(-z, x), h: LOW, on: 0, men: [this.raker, this.porter], state: 'wait' }; bout.hands = { 0: [], 1: [], carriers: [] };
  }
  place() { const [a, b] = this.bout.fighters.map((f) => f.man), l = this.w.spots; let x = clamp((a.x + b.x) / 2, l[0][0] + 6, l[1][0] - 6), z = -10; while (inside(x, z) > 2.4) z -= 0.2; return [x, z]; } // S  it lies along the wall on the north side, under the box, nearest to the fight
  // what the winners will get: [[index, [things]], ...]. Known before the answer, so that nobody waits
  plan(list) { this.list = list.map(([i, l]) => [i, l.slice()]); this.carry(); }
  carry(less) { const l = this.list.flatMap(([, q]) => q); if (less) l.splice(l.indexOf(less), 1); this.bout.hands.carriers = l.map((what) => ({ man: this.bearer, what })); this.bearer.palm = l.includes('palm'); }
  set out(v) { if (v && this.mode === 'idle') this.mode = this.help = 'come'; }

  update(dt) {
    this.t += dt; const B = this.bout, w = this.w; for (const m of w.staff) { m.accel = 3.4; m.turnRate = 3.4; }
    this.brings(dt); if (/^(idle|come|help)$/.test(this.help)) this.helps(dt); this.bears(dt); this.apart(this.bearer, this.porter); for (const r of B.refs) for (const m of w.staff) if (!m.fetch) this.apart(r.m, m); if (B.bier.state === 'wait' || B.bier.state === 'gone') this.rakes();
    for (const [o, f] of this.taken) if (f.by) w.bring(this.bearer, o, f, f.which, dt);
  }
  rakes() { const k = this.raker; k.left(2); k.empty = false; k.nod = 0; pose(k, 'rakewalk', 0.4); this.w.home(k, 0); }
  // walk() of arena_fight.js, but he sees in time who stands in his way and passes at an arm's length
  walk(m, x, z, v, near = 0.12, room = 0.95) {
    const dx = x - m.x, dz = z - m.z, far = Math.hypot(dx, dz) || 1, u = dx / far, w = dz / far; let best = far, to = null; for (const o of this.w.men) { if (o === m || !o.shown || o === m.friend || o.friend === m || (o === this.bout.killed && m.fetch)) continue; const a = o.x - m.x, b = o.z - m.z, on = a * u + b * w, off = a * w - b * u; if (on < 0 || on > best || Math.abs(off) > room - 0.1 || Math.hypot(o.x - x, o.z - z) < room) continue; best = on; const s = Math.abs(off) < 0.08 ? 1 : off > 0 ? -1 : 1; to = [o.x + w * s * room, o.z - u * s * room]; }
    if (!to) return walk(this.w, m, x, z, v, near); const l = Math.hypot(to[0] - m.x, to[1] - m.z) || 1, k = Math.max(1, 1.6 / l); walk(this.w, m, m.x + (to[0] - m.x) * k, m.z + (to[1] - m.z) * k, v, 0.05); return false;
  }
  // to a place beside a man, where he does not stand between the two
  beside(m, o, r, by) {
    const f = this.bout.fighters.map((q) => q.man).find((q) => q !== o), b = turn(o, f.x, f.z); let a = turn(o, m.x, m.z); const d = wrap(a - b); if (Math.abs(d) < 1.2) a = b + (d < 0 ? -1.2 : 1.2); let x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r; for (const h of this.w.holes) { const p = x - h.x, q = z - h.z, l = Math.hypot(p, q) || 1; if (l < h.r + 0.9) { x = h.x + (p / l) * (h.r + 0.9); z = h.z + (q / l) * (h.r + 0.9); } }
    [x, z] = clearOf(this.bout, x, z); const far = Math.hypot(x - m.x, z - m.z); if (far < (m.walks ? 0.3 : 1.1)) { halt(m); m.walks = false; face(m, o.x, o.z); m.watch(o.head[0], o.head[1], o.head[2]); return true; } m.walks = true; m.look = null; this.walk(m, x, z, clamp(far / Math.max(1, by - this.t), ...HASTE), 0.15); return false;
  }

  apart(m, k) { const l = gap(m, k) || 1; if (l > 1 || m.friend === k || !k.shown) return; const v = (1 - l) * 4; k.wantX += ((k.x - m.x) / l) * v; k.wantZ += ((k.z - m.z) / l) * v; } // the helper gives way to the man with the palm
  // Until the answer they wait where he does not see them: behind him, or where they are when they would have to go through the picture. s: 1, -1 one of the two
  waits(m, s) {
    const B = this.bout, o = seer(B), V = views(B), late = B.state !== 'appeal' || B.s > T_BOX - 1; const [x, z] = place(B, m, s > 0 ? [3.6, 4.2, 4.8] : [4.6, 5.2, 5.8], (x, z, a) => { const d = Math.min(...V.map((v) => Math.abs(wrap(a - v)))), other = s > 0 ? this.porter : this.bearer, q = other.spot; return 5 * Math.max(0, 1.75 - d) + (q && q.bout === B && Math.hypot(q.x - x, q.z - z) < 1.6 ? 6 : 0) + (B.refs.some((r) => Math.hypot(r.m.x - x, r.m.z - z) < 1.1) ? 3 : 0); }, late ? 3 : 0);
    const far = Math.hypot(x - m.x, z - m.z), to = far < (m.walks ? 0.35 : 1.1) ? null : round(B, m, x, z, late); if (!to) { halt(m); m.walks = false; face(m, o.x, o.z); m.watch(...BOX); return true; } m.walks = true; m.look = null; const end = to[0] === x && to[1] === z; this.walk(m, to[0], to[1], far > 8 || (late && clear(B, m.x, m.z) < 0) ? RUN : clamp((far + (end ? 0 : 1.5)) / Math.max(1, T_BOX - 0.5 - B.s), HASTE[0], RUN), end ? 0.3 : 0.05); return false;
  }

  // ---- the palm, and what goes with it
  // how much of his pace is left to a man who is about to be handed something: he slows of himself when the bearer has come up to him
  slows(i) { const q = this.list[0], m = this.bout.fighters[i].man; return this.mode === 'go' && q?.[0] === i ? clamp((gap(this.bearer, m) - 0.9) / 2.4, 0.12, 1) : 1; }
  brings(dt) {
    const m = this.bearer, B = this.bout, w = this.w; if (this.mode === 'idle') { this.own.crown.call(w, dt); return; }
    if (this.mode === 'come') { const o = B.fighters[this.list[0]?.[0] ?? B.winner ?? 0].man; pose(m, m.palm ? 'palm' : 'stand', 0.4); if (!B.draw) { this.waits(m, 1); return; } if (o.shown) this.beside(m, o, WAIT, 11.5); return; }
    if (this.mode === 'home') { m.look = null; m.friend = null; pose(m, m.palm ? 'palm' : 'walk', 0.4); w.home(m, 2); if (Math.hypot(m.x - w.spots[2][0], m.z - w.spots[2][1]) < 0.8) { for (const [o, f] of this.taken) { if (o.free[f.which] === f) o.free[f.which] = null; o.carried = null; } this.taken = []; m.palm = true; } return; }
    const q = this.list[0]; if (!q) { this.mode = 'home'; return; } const [i, things] = q, o = B.fighters[i].man, d = gap(m, o), v = Math.hypot(o.vx, o.vz); this.chase = (this.chase ?? 0) + dt; if (!o.shown || o.through || this.chase > 45) { this.list.shift(); this.give = null; this.chase = 0; this.carry(); return; }
    if (!this.give) { m.walks = true; m.friend = d < 2.2 ? o : null; pose(m, m.palm ? 'palm' : 'walk', 0.4); const x = m.x - o.x, z = m.z - o.z; this.walk(m, o.x + (x / d) * GIVE.near + o.vx * 0.4, o.z + (z / d) * GIVE.near + o.vz * 0.4, clamp(1.4 + v + 0.4 * (d - 2), ...HASTE), 0.1); if (d < GIVE.reach && v < (this.chase > 5 ? 1.2 : GIVE.still)) this.give = { t: 0, n: 0 }; return; }
    const g = this.give; m.walks = false; m.friend = o; face(m, o.x, o.z); m.watch(o.head[0], o.head[1], o.head[2]); if (d > GIVE.reach || d < 0.7) step(m, o.x + ((m.x - o.x) / d) * GIVE.near, o.z + ((m.z - o.z) / d) * GIVE.near, 1.6); else halt(m); if (d > 2.4) { this.give = null; return; }
    if (d > GIVE.reach + 0.35) return; g.t += dt; act(m, 'offerThing', ['staff/offerThing', 'staff/offerWalk'], 'give', 0.45);
    // with the real clips he keeps the sword and has the palm in his left hand, so the shield is taken from him; without them the palm is in the right and the weapon is taken
    const what = things[0], real = has(o, 'all/takePalm') && !!o.names, right = real ? what === 'sword' : what === 'palm', n = !real ? 'takeThing' : what === 'palm' ? 'takePalm' : right ? 'takeThingR' : 'takeThing', c = o.M?.clips?.[`all/${n}`];
    if (!g.took) { g.took = true; B.takes(i); } if (g.what !== what) { g.what = what; g.at = g.t; if (real) act(o, `take-${what}`, [`all/${n}`], null, 0.3); }
    if (g.t > g.at + GIVE.arm && !g.arm?.includes(real && !right)) { if (!real || right) { if (!real || o.modeR) this.arm(o, 0); } else this.arm(o, 1); (g.arm ??= []).push(real && !right); }
    if (g.t > g.at + (real ? c.meet : g.n ? GIVE.next : GIVE.meet)) { if (!g.gave) { g.gave = true; this.hand(i, o, what, right ? 'r' : 'l', real); } if (g.t > g.at + (real && things.length > 1 ? c.free ?? c.time : 0)) { things.shift(); g.n++; g.gave = false; g.what = null; this.carry(); if (!things.length) { this.list.shift(); this.give = null; this.chase = 0; } } }
  }
  // the hand has to be free: what is in it goes to the attendant
  arm(o, w) { if (o.free[w]) return; if (w) { if (o.modeL !== 1 || !o.hasShield) { o.left(0); return; } } else if (!o.modeR) return; const f = o.release(w); if (!w) { o.modeR = 1; if (o.fork) o.left(0); } f.by = this.bearer; f.t = 0; f.p0 = f.p.slice(); f.R0.set(f.R); o.carried = this.bearer; this.taken.push([o, f]); }
  hand(i, o, what, hand, real) { if (what === 'palm') { o.palm = true; if (!o.modeR && !real) o.modeR = 1; } this.bout.hands[i].push({ what, hand, since: this.bout.t }); this.carry(what); this.bout.given(i, what); }

  // ---- the man who helps the beaten one up; then he walks with him if he is hurt, or takes up what lies there (carry() of arena_fight.js)
  helps(dt) {
    const m = this.porter, B = this.bout; if (this.help === 'come') { pose(m, 'stand', 0.4); if (!B.draw) { this.waits(m, -1); return; } this.beside(m, B.loser === null ? B.fighters[1].man : B.fighters[B.loser].man, B.loser === null ? 5 : 2.8, 12.5); return; }
    if (B.draw) { pose(m, 'stand', 0.4); return this.w.home(m, 1); } const j = m.job, o = j?.man;
    if (j?.stage === 'help' && !B.out[B.loser].walks) { // he comes to his left side, round him and not over him
      j.t += dt; m.friend = o; o.friend = m; pose(m, 'walk', 0.4); const l = o.yaw + Math.PI / 2, a = turn(o, m.x, m.z), d = wrap(l - a), n = Math.abs(d) > 0.5 ? a + Math.sign(d) * 0.55 : l, r = Math.abs(d) > 0.5 ? 1.0 : SIDE2, x = o.x + Math.sin(n) * r, z = o.z + Math.cos(n) * r, q = Math.hypot(x - m.x, z - m.z); if (gap(m, o) > 1.7) { m.walks = true; walk(this.w, m, x, z, 1.7, 0.05); } else { m.walks = false; step(m, x, z, 1.5, 3.2); m.accel = 6; if (r < 0.9 && q < 0.5) { m.wantYaw = o.yaw; if (q < 0.12) this.holds = true; if (!has(m, 'staff/helpUp')) pose(m, 'hold', 0.4); else if (B.out[B.loser].up !== undefined) { pose(m, 'helpUp', 0.3); } else pose(m, 'helpLow', 0.4); } else face(m, o.x, o.z); } return;
    } this.own.carry.call(this.w, dt);
  }
  lifts(o) { this.help = 'help'; this.porter.job = { pair: this.bout.pair, man: o, stage: 'help', t: 0 }; } // from now on he goes to him
  get beside2() { const j = this.porter.job; return j?.stage === 'help' && gap(this.porter, j.man) < 0.75 && (this.holds || !has(this.porter, 'staff/helpUp')); }
  stands(o) { const j = this.porter.job; if (j?.man !== o || j.stage !== 'help' || this.bout.pair.wounded) return; j.stage = 'shield'; j.t = 0; this.porter.friend = o.friend = null; } // he can walk alone
  free() { this.help = 'free'; } // refused: he is needed at the bier
  spared() { if (this.help === 'free') this.help = 'come'; const b = this.bout.bier; if (b.state !== 'wait') { b.state = 'wait'; for (const m of b.men) m.fetch = m.friend = null; } }

  // ---- the bier
  bears(dt) {
    const b = this.bout.bier, D = this.bout.killed, [f, k] = b.men, go = (s) => { b.state = s; this.bt = 0; }; this.bt = (this.bt ?? 0) + dt; const t = this.bt; if (b.state === 'gone') { this.homeward(); return; } if (b.state === 'wait') { if (this.help === 'free' && D && this.bout.t > this.bout.died + QUIET) go('fetch'); else if (this.help === 'free') this.waits(k, -1); return; }
    this.raker.left(0); const [high, low] = has(f, 'staff/lift') ? [BED.high, BED.low] : [HIGH, LOW];
    const hold = () => { act(f, 'bierFront', ['staff/bierFront', 'staff/bierFrontWalk'], 'load', 0.4); act(k, 'bierBack', ['staff/bierBack', 'staff/bierBackWalk'], 'load', 0.4); }, ends = (sf, sk) => [[f, sf], [k, sk]].map(([m, s]) => { const [x, z] = at(b, s); if (Math.hypot(m.x - x, m.z - z) < 0.09) { halt(m); m.walks = false; m.wantYaw = b.yaw; return Math.abs(wrap(m.yaw - b.yaw)) < 0.25; } if (Math.hypot(m.x - x, m.z - z) > 1.4) { m.walks = true; this.walk(m, x, z, 2.1, 0.05); } else { m.walks = false; step(m, x, z, 1, 3); m.wantYaw = b.yaw; } return false; }).every(Boolean);
    if (b.state === 'fetch') { for (const m of b.men) pose(m, 'walk', 0.4); f.empty = Math.hypot(f.x - at(b, 1)[0], f.z - at(b, 1)[1]) < 3; if (!f.empty) pose(f, 'rakewalk', 0.4); const a = ends(1, -1), here = a && [f, k].every((m) => gap(m, b) < POLE + 0.2); if (here && D && this.bout.result) go('raise'); return; }
    if (b.state === 'raise' || b.state === 'lift') { const c = f.M?.clips?.['staff/lift'], t0 = c?.meet ?? 0.45, t1 = c ? c.time - 0.35 : TIME.lift; for (const m of b.men) { halt(m); m.walks = false; m.wantYaw = b.yaw; act(m, 'bierLift', ['staff/lift'], t < 0.55 ? 'stoop' : 'load', 0.35); } b.h = low + (high - low) * ease((t - t0) / (t1 - t0)); if (t > (c?.time ?? TIME.lift)) { if (b.state === 'raise') this.aim(D); go(b.state === 'raise' ? 'bring' : 'carry'); } }
    else if (b.state === 'bring' || b.state === 'carry') {
      hold(); f.walks = k.walks = true; let there; if (b.state === 'bring') { const p = this.path[0], last = this.path.length < 2; if (last) step(f, p[0], p[1], 1.1, 3); /* beside the dead man straight on, over a shield if need be: a way round it would lead over him */ there = last ? Math.hypot(f.x - p[0], f.z - p[1]) < 0.1 : this.walk(f, p[0], p[1], 1.6, this.path.length > 2 ? 0.5 : 0.25); if (there && this.path.length > 1) { this.path.shift(); there = false; } } else { const G = GATES[this.bout.pair.home]; if (!f.through) { if (walk(this.w, f, G.in[0], G.in[1], 1.25, 0.8) || inside(f.x, f.z) < 2) f.through = k.through = true; } else there = walk(this.w, f, G.out[0], G.out[1], 1.25, 0.4); }
      const x = f.x - k.x, z = f.z - k.z, l = Math.hypot(x, z) || 1, u = x / l, v = z / l, on = f.vx * u + f.vz * v + (l - 2 * POLE) * 4; k.accel = 7; k.wantX = u * on; k.wantZ = v * on; k.wantYaw = Math.atan2(u, v); if (there || t > 70) go(b.state === 'bring' ? 'down' : 'gone');
      if (Math.abs(l - 2 * POLE) < 0.9) { b.x = (f.x + k.x) / 2; b.z = (f.z + k.z) / 2; b.yaw = Math.atan2(u, v); }
    } else if (b.state === 'down') { const c = f.M?.clips?.['staff/lower'], t0 = c ? 0.3 : 0, t1 = c?.meet ?? TIME.down; for (const m of b.men) { halt(m); m.walks = false; m.wantYaw = b.yaw; act(m, 'bierLower', ['staff/lower'], 'stoop', 0.35); } b.h = high + (low - high) * ease((t - t0) / (t1 - t0)); if (t > t1 + (c ? 0.35 : 0)) { this.measure(D); go('load'); } }
    else if (b.state === 'load') { // one at his head, one at his feet
      const c = this.from, m0 = 0.7, u = ease((t - m0) / (TIME.load - m0)), x = c.x + (b.x - c.x) * u, z = c.z + (b.z - c.z) * u; [[f, 1], [k, -1]].forEach(([m, s]) => { m.walks = false; step(m, x + Math.sin(b.yaw) * s * POLE * 0.95, z + Math.cos(b.yaw) * s * POLE * 0.95, 1.1, 3); face(m, x, z); pose(m, 'stoop', 0.4); });
      if (t > m0 && !this.raised) { this.raised = true; this.bout.tell('lift', this.bout.loser, null); } b.on = u; this.lay(D, x, z, c.yaw + wrap(c.goal - c.yaw) * u, low * u + 0.24 * Math.sin(Math.PI * u)); if (t > TIME.load) go('back');
    } else if (b.state === 'back') { for (const m of b.men) pose(m, 'stand', 0.4); if (ends(1, -1) || t > 4) go('lift'); }
    if (b.on > 0 && b.state !== 'load' && b.state !== 'gone') this.lay(D, b.x, b.z, b.yaw + this.from.turn, b.h); if (b.state === 'gone') { D.shown = false; D.aloft = 0; D.carried = null; b.on = 0; b.h = LOW; }
  }
  homeward() { const G = GATES[this.bout.pair.home]; for (const m of [this.raker, this.porter]) { m.friend = m.fetch = null; m.walks = true; if (m.through) { pose(m, 'walk', 0.4); if (walk(this.w, m, G.in[0], G.in[1], 1.3, 0.8)) { m.through = false; m.still = 0; } } } if (!this.porter.through) { pose(this.porter, 'stand', 0.4); this.w.home(this.porter, 1); } }
  // where he lies: the middle of his body and the way from hips to head, in the world
  middle(D) { return { x: (D.hipW[0] + D.chest[0]) / 2, z: (D.hipW[2] + D.chest[2]) / 2, a: Math.atan2(D.head[0] - D.hipW[0], D.head[2] - D.hipW[2]) }; }
  aim(D) { // the bier is set down along his side, away from the winner and from what lies there, if it can be with its front to the gate; and the two must not have to step over him on the way
    const c = this.middle(D), G = GATES[this.bout.pair.home], b = this.bout.bier, [f] = b.men, corpse = { p: [c.x, 0, c.z] }, people = [this.bout.fighters[this.bout.winner].man, ...this.bout.refs.map((r) => r.m)]; let best = 1e9;
    for (const s of [1, -1]) for (const q of [1, -1]) {
      const x = Math.sin(c.a) * s, z = Math.cos(c.a) * s, X = c.x + z * q * SIDE, Z = c.z - x * q * SIDE, path = [[X - 3.4 * x + z * q * 0.5, Z - 3.4 * z - x * q * 0.5], [X - 1.2 * x, Z - 1.2 * z], [X + POLE * x, Z + POLE * z]], gate = Math.hypot(G.in[0] - c.x, G.in[1] - c.z) || 1; let n = 1.5 * (1 - (x * (G.in[0] - c.x) + z * (G.in[1] - c.z)) / gate) + 0.2 * Math.hypot(path[0][0] - f.x, path[0][1] - f.z);
      for (let u = 0; u < 1; u += 0.02) { const dx = f.x + (path[0][0] - f.x) * u - c.x, dz = f.z + (path[0][1] - f.z) * u - c.z, l = clamp(dx * x + dz * z, -0.8, 0.8); if (Math.hypot(dx - l * x, dz - l * z) < 0.85) { n += 12; break; } }
      for (const t of D.feet) for (let i = 0, p = [f.x, f.z]; i < 3; p = path[i++]) { const e = path[i], dx = e[0] - p[0], dz = e[1] - p[1], u = clamp(((t.x - p[0]) * dx + (t.z - p[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(p[0] + dx * u - t.x, p[1] + dz * u - t.z); n += 8 * Math.max(0, 0.5 - d); }
      for (const m of people) n += 3 / (0.5 + Math.hypot(m.x - X, m.z - Z)); for (const l of this.w.litter) if (Math.hypot(l[0] - c.x, l[1] - c.z) > 0.05 && l[3] !== this.corpse && l[3] !== D) n += Math.hypot(l[0] - X, l[1] - Z) < 0.7 ? 2.5 : 0; if (n < best) { best = n; this.path = path; }
    } this.corpse = corpse; for (const m of b.men) { m.friend = D; m.fetch = corpse; }
  }
  measure(D) { const c = this.middle(D), b = this.bout.bier, n = Math.cos(D.yaw), s = Math.sin(D.yaw), x = c.x - D.x, z = c.z - D.z, flip = Math.abs(wrap(c.a - b.yaw)) > Math.PI / 2 ? Math.PI : 0; this.from = { x: c.x, z: c.z, yaw: D.yaw, mx: x * n - z * s, mz: x * s + z * n, turn: wrap(D.yaw - c.a + flip), goal: 0 }; this.from.goal = b.yaw + this.from.turn; D.carried = this.raker; }
  // he does not move by himself: the middle of his body is put there, and all that his figure remembers of the world goes along
  lay(D, x, z, yaw, up) { const c = this.from, n = Math.cos(yaw), s = Math.sin(yaw), X = x - (c.mx * n + c.mz * s), Z = z - (-c.mx * s + c.mz * n), r = wrap(yaw - D.yaw), C = Math.cos(r), S = Math.sin(r), move = (v, i, k) => { const p = v[i] - D.x, q = v[k] - D.z; v[i] = X + p * C + q * S; v[k] = Z - p * S + q * C; }; for (const f of D.feet) { move(f, 'x', 'z'); f.yaw += r; } if (D.hw) { move(D.hw, 0, 2); move(D.ht, 0, 2); } D.x = X; D.z = Z; D.yaw = D.wantYaw = yaw; D.vx = D.vz = D.wantX = D.wantZ = 0; D.turnV = 0; D.aloft = up; }
  // nobody walks over him
  circles(D) { if (this.bout.bier.on > 0 || !D.shown) return; const l = this.w.litter, g = this.corpse ?? D; for (const p of [D.head, D.chest, D.hipW]) l.push([p[0], p[2], 0.42, g]); const x = 2 * D.hipW[0] - D.chest[0], z = 2 * D.hipW[2] - D.chest[2]; l.push([x, z, 0.4, g]); }

  end() { const w = this.w; delete w.carry; delete w.crown; delete w.rake; for (const [o, f] of this.taken) { if (o.free[f.which] === f) o.free[f.which] = null; o.carried = null; } this.taken = []; for (const f of this.bout.fighters) { f.man.aloft = 0; f.man.carried = null; f.man.friend = null; } w.staff.forEach((m, i) => { m.job = m.fetch = m.friend = m.look = m.pair = null; m.empty = m.through = false; m.walks = true; m.nod = 0; m.still = 0; if (!i) m.left(2); if (inside(m.x, m.z) < 1.5) m.place(w.spots[i][0], w.spots[i][1], Math.atan2(-w.spots[i][0], -w.spots[i][1])); }); this.bout.bier = undefined; }
}
