// Which way did the hand mean the blade to go? Reads the movement of the mouse round the moment of the press. No three.js, no page: tools/fight/gesture_check.mjs measures it.
// The same mouse aims, so what counts is only the movement that aiming does not explain:
//   1. what follows the other man while he moves across the view is taken away (he went 3 degrees to the right, and so did the mouse),
//   2. what brings the dot to him is taken away (it was 6 degrees beside him and is on him now),
//   3. the rest must be long enough, and quick enough at its quickest: a hand that aims slows down before the press, a hand that strikes does not.
// Everything in degrees of the view and in seconds of the clock: not in points of the mouse, not in events, not in pictures. x to the right, y down.
// Every number is S, chosen with the traces of gesture_check.mjs.
export const GESTURE = {
  before: 0.12, after: 0.12,      // seconds round the press that count
  least: [2.2, 3.4],              // degrees that are left after 1 and 2: to the side, up or down. Up and down needs more, since he also aims at heads and legs
  quick: [48, 60], burst: 0.05,   // degrees a second over the quickest stretch of so many seconds; the same two directions
  fresh: 0.05,                    // seconds before the press: at least a part of the movement must be as young as this, or it was a look and not a blow
  ahead: 0.045, sure: 140,         // a hand that is already quicker than so many degrees a second at the press will go on for at least so many seconds: the arm starts the right way at once
  level: 1.25,                    // a diagonal counts as level until it is this much steeper than it is wide
  stay: 1.35,                     // and a direction once taken is kept until another one is so much clearer
  turn: [6, 7], turnQuick: 75, rest: 0.22,  // while he gathers: degrees and speed that change the line, seconds between two changes
};
export const WAY = { left: 'cutR', right: 'cutL', down: 'cutD', up: 'cutU' }; // the blade goes the way the mouse goes
const KEEP = 0.8, LONGEST = 0.02; // seconds that are remembered; a report of the mouse stands for no more than the time since the last one, and no more than this

export class Gesture {
  constructor(o = GESTURE) { this.o = o; this.moves = []; this.sight = []; this.last = -9; }
  clear() { this.moves.length = this.sight.length = 0; }
  // the mouse has moved so far (degrees), reported at time t
  move(t, x, y) { if (!x && !y) return; const a = Math.max(this.last, t - LONGEST); this.last = t; this.moves.push([a < t ? a : t - 1e-3, t, x, y]); }
  // every picture: how far the other man has travelled across the sky since the beginning, to the right and down (a sum, never wrapped), and where he is seen: x beside the dot, top and foot of him below it. fx, fy: how far the last flick has carried the look away from his mark
  see(t, bx, by, x, top, foot, fx = 0, fy = 0) { this.sight.push([t, bx, by, x, top, foot, fx, fy]); while (this.sight.length && t - this.sight[0][0] > KEEP) this.sight.shift(); while (this.moves.length && t - this.moves[0][1] > KEEP) this.moves.shift(); }
  sum(a, b) { let x = 0, y = 0; for (const [p, q, u, v] of this.moves) { const k = Math.min(b, q) - Math.max(a, p); if (k > 0) { const w = k / (q - p); x += u * w; y += v * w; } } return [x, y]; }
  at(t) { const s = this.sight; let best = s[0]; for (const q of s) { if (q[0] > t + 1e-6) break; best = q; } return best; }
  // what of the movement between a and b aiming does not explain
  rest(a, b, all = false) { // all: what only takes back the last flick is aiming too
    const g = this.sum(a, b), s = this.at(a), e = this.at(b); if (!s) return g; const less = (v, w) => (v * w <= 0 ? v : Math.sign(v) * Math.max(0, Math.abs(v) - Math.abs(w)));
    g[0] = less(less(g[0], e[1] - s[1]), s[3] - (all ? 0 : s[6])); const d = all ? 0 : s[7], off = s[4] - d > 0 ? s[4] - d : s[5] - d < 0 ? s[5] - d : 0; g[1] = less(less(g[1], e[2] - s[2]), off); return g;
  }
  soon(g, press, b) { const o = this.o, t = press + o.ahead - b; if (t <= 0) return g; const [x, y] = this.sum(b - 0.025, b), v = Math.hypot(x, y) / 0.025; if (v > o.sure) { if (x * g[0] >= 0) g[0] += (x / 0.025) * t; if (y * g[1] >= 0) g[1] += (y / 0.025) * t; } return g; }
  // the quickest stretch along the way (ux, uy), degrees a second
  peak(a, b, ux, uy) { const w = this.o.burst; let best = 0; for (let t = a; t < b - w * 0.5; t += w / 4) { const [x, y] = this.sum(t, t + w); best = Math.max(best, (x * ux + y * uy) / w); } return best; }
  // 'left' 'right' 'down' 'up' or null. was: the direction taken so far, which a new one must beat
  way(press, now = press, was = null) {
    const o = this.o, a = press - o.before, b = Math.min(now, press + o.after), [x, y] = this.soon(this.rest(a, b), press, b), side = Math.abs(x) * o.level * (was === 'left' || was === 'right' ? o.stay : was ? 1 / o.stay : 1) >= Math.abs(y), i = side ? 0 : 1, ux = side ? Math.sign(x) : 0, uy = side ? 0 : Math.sign(y), long = side ? Math.abs(x) : Math.abs(y);
    if (long < o.least[i] || this.peak(a, b, ux, uy) < o.quick[i]) return was; const f = this.sum(press - o.fresh, b); if (f[0] * ux + f[1] * uy < 0.12 * long) return was; return side ? (x < 0 ? 'left' : 'right') : y > 0 ? 'down' : 'up';
  }
  // the same while the arm is held back: only a clear new movement counts, and only since the last one
  change(now, since, was) { const o = this.o, a = Math.max(since, now - 0.12), [x, y] = this.rest(a, now, true), side = Math.abs(x) * o.level >= Math.abs(y), i = side ? 0 : 1, ux = side ? Math.sign(x) : 0, uy = side ? 0 : Math.sign(y); if ((side ? Math.abs(x) : Math.abs(y)) < o.turn[i] || this.peak(a, now, ux, uy) < o.turnQuick) return was; return side ? (x < 0 ? 'left' : 'right') : y > 0 ? 'down' : 'up'; }
}
