// The net as an order: cast, caught, torn off, drawn home by its cord. How it looks and flies is src/net.js. No three.js here.
// Evidence (7-combat.md): a weighted net about 3 m across, drawn back by a cord after a miss R. How far, how long and how surely: S, tuned in simulated fights.
import { clamp, wrap } from '../arena_man.js';

export const NET = {
  range: [1.7, 4.1], least: 1.5,         // metres at which it opens and falls; nearer than this it never opens
  flight: 0.46, catch: 0.5,             // seconds in the air (src/net.js); metres from the middle of the net within which a man is under it
  hold: 0.9, wind: 1.3, cost: 10,        // longest time the arm stays back, seconds; speed of the clip before and while it is thrown; breath
  haul: 1.15, haulCost: 3,               // speed of the clip; breath a second
  board: 0.3, stuck: 1.0, slow: 0.3, bound: 0.35, drag: [0.09, -0.2, 9],   // seconds before he can begin to throw it off: caught on a raised shield, and over his head; share of his pace under it; how far his shield still obeys him, and how the net draws it aside, down and over: metres, degrees
  tear: 1.15, tearCost: 8, self: 9,      // speed of the clip; breath; seconds after which it slides off by itself
};
const PULL = [0.16, 0.1]; // S  seconds that each press under the net is worth, whichever key it is, and the least time between two that count
const PRESS = 0.4; // S  seconds for which a press to get free is remembered

// The man who throws. Sits on a Fighter whose figure has a net (man.thrown).
export class Netting {
  constructor(f) { this.f = f; this.n = f.man.thrown; this.reset(); }
  reset() { this.f.man.net = null; this.n.take(); this.prey = null; this.was = false; this.air = this.gone = false; this.lost = 0; }
  get state() { return this.n.state; }
  get ready() { return this.n.state === 'held'; }
  get out() { return /fly|lies|haul|on/.test(this.n.state); }
  // back into his hand without a jump
  keep() { const n = this.n; if (n.state === 'swing') { n.from = n.P.slice(); n.go('gather'); } }
  // where it would come down: the distance is judged for him, the side is his own
  mark() {
    const f = this.f, m = f.man, e = f.foe.man, yaw = f.order.yaw, dx = e.x - m.x, dz = e.z - m.z, d = Math.hypot(dx, dz) || 1, off = Math.abs(wrap(yaw - Math.atan2(dx, dz))), left = NET.flight + (m.act ? Math.max(0, m.act.hit - m.t) / NET.wind : 0), away = (e.vx * dx + e.vz * dz) / d, far = clamp(off < 0.6 ? d + away * left * 0.7 : 3.2, ...NET.range); return [m.x + Math.sin(yaw) * far, m.z + Math.cos(yaw) * far];
  }
  // each step, before he acts. True while the net takes both his mind and his right hand
  act(dt, o) {
    const f = this.f, m = f.man, n = this.n, tap = o.net && !this.was; this.was = o.net; this.fly(); if (f.state !== 'cast') this.keep();
    if (f.state === 'cast') {
      const mv = m.kit.moves.netCast; if (m.act !== mv) { this.keep(); f.end(0.1); return true; }
      if (n.state === 'swing') { if (o.cover && m.t < mv.hit - 0.12) { this.keep(); m.cancel(0.16); f.work(2); f.end(0.15); f.tell('feint', { line: 'net' }); return true; } const [x, z] = this.mark(), e = f.foe.man; n.target = e; n.off = [x - e.x, z - e.z]; if (m.t >= mv.ready && o.net && f.t < NET.hold) m.speed = 0; else m.speed = NET.wind; }
      else { if (!this.gone) { this.gone = this.air = true; n.follow = null; n.on3 = true; n.to3[1] = m.y + 1.72; f.work(NET.cost); f.sinceBlow = 0; f.tell('cast'); } m.speed = 1.1; if (m.t >= mv.free) { m.cancel(0.15); f.end(0.05); } } return true;
    }
    if (f.state === 'haul') { f.work(NET.haulCost * dt); if (/held|gather/.test(n.state)) { m.cancel(0.15); f.end(0.05); f.tell('home'); return true; } if (tap || o.strike || o.cover || o.dash || n.state === 'on') { m.cancel(0.12); f.end(0.08); return true; } if (!m.act) m.play('netHaul', NET.haul); return true; }
    if (!tap || f.state !== 'free' || f.busy > 0 || !f.has('netCast')) return false;
    if (n.state === 'held') { if (f.breath < 8 || f.far() < NET.least) return false; f.state = 'cast'; f.t = 0; f.queued = 0; this.gone = false; m.play('netCast', NET.wind); n.cast(m, f.foe.man); f.tell('swing'); return true; }
    if (n.state === 'lies' || n.state === 'haul') { f.state = 'haul'; f.t = 0; if (n.state === 'lies') n.haul(); m.play('netHaul', NET.haul); f.tell('haul'); return true; }
    return false;
  }
  // in the air, on the other man, on the sand
  fly() {
    const n = this.n, e = this.f.foe, m = e.man; if (!this.air) return;
    if (n.state === 'fly') { const left = Math.max(0, NET.flight - n.air), x = m.head[0] + m.vx * left, z = m.head[2] + m.vz * left; if (left < 0.17) { n.on3 = !e.gaveUp && Math.hypot(x - n.to3[0], z - n.to3[2]) < NET.catch; n.to3[1] += ((n.on3 ? m.y + 1.72 : this.f.man.y + 0.25) - n.to3[1]) * 0.35; if (n.on3) { n.off = [0, 0]; n.follow = m; } } return; }
    this.air = false; if (n.state === 'on') { this.prey = e; e.entangle(this); } else this.f.tell('astray');
  }
  // it leaves the man it held: thrown off by him, or slid off
  off(dx, dz) { this.prey = null; if (this.n.state === 'on') this.n.tear(dx, dz); }
  // the fight is over: it falls off the beaten man, and the other lets go of the cord
  end(dt) { if (this.air) { this.n.on3 = false; this.n.follow = null; if (this.n.state !== 'fly') this.air = false; } this.keep(); this.lost += dt; if (this.lost > 0.6 && this.prey) { const f = this.prey; if (f.caught && !f.gaveUp) f.man.setBase(f.man.kit.guard, 0.3); f.caught = null; this.off(f.man.x - this.f.man.x + 0.3, f.man.z - this.f.man.z); } if (this.lost > 2 && this.n.state !== 'held' && !this.f.man.net) this.f.man.net = 1; }
}

// A man under the net: he can hold his shield and shuffle, no more, until he has thrown it off. One pull is enough, but while he pulls his shield is away.
export function entangle(f, net) {
  const m = f.man, high = f.cover > 0.5 && f.order.pitch > 0.08 && m.modeL === 1; if (f.move || m.act) m.cancel(0.15); f.end(0.15); f.aside = null; f.queued = 0; f.dashT = 0; f.caught = { net, t: 0, need: high ? NET.board : NET.stuck, press: 0, down: true, ward: true, pulled: 0, loose: 0, tearing: false }; if (m.names?.caught) m.setBase('caught', 0.25); f.tell('netted', { by: net.f, high });
}
export function struggle(f, dt, o) {
  const c = f.caught, m = f.man, mv = m.kit.moves.tearFree, down = o.dash || o.bash || o.strike, pull = (down && !c.down) || (o.cover && !c.ward); c.t += dt; c.pulled += dt; if (down && !c.down) c.press = PRESS; else c.press -= dt; c.down = down; c.ward = o.cover;
  if (pull && !c.tearing && c.pulled > PULL[1]) { c.pulled = 0; if (c.t < c.need) c.t += PULL[0]; c.loose = Math.min(1, c.t / c.need); f.tell('tug', { loose: c.loose }); } c.loose = c.tearing ? 1 : Math.min(1, c.t / c.need); // loose: 0..1, for the prompt on the screen. At 1 the next press throws it off
  if (c.tearing) { if (mv && m.act !== mv) { c.tearing = false; c.t = Math.min(c.t, NET.stuck * 0.6); } else if (!mv || m.t >= mv.hit) return free(f, mv ? (mv.free - mv.hit) / NET.tear : 0.2); return; }
  if (c.t > NET.self) return free(f, 0.1); if (f.busy > 0 || c.t < c.need || c.press <= 0) return; c.press = 0; c.tearing = true; f.work(NET.tearCost); if (mv) m.play('tearFree', NET.tear * (f.spent ? 0.8 : 1)); f.tell('tear');
}
function free(f, busy) { const m = f.man, a = f.caught.net, dx = m.x - a.f.man.x, dz = m.z - a.f.man.z; f.caught = null; m.setBase(m.kit.guard, 0.35); f.end(busy); a.off(dx * 0.5 + dz * 0.85, dz * 0.5 - dx * 0.85); f.tell('untangled', { by: a.f }); }
