// The weight of the whole man, laid over the recorded blows: in the draw hips and breast turn away from the blow, in the drive the hips go first, the breast after them, then the arm; they run on a little past
// the mark and settle. The weight waits over the rear foot until the front one is down, then drops onto it. When he turns, steps or stops, board and weapon come after him, a heavy board later than a light one.
// Written into HeroMan.lean by Fighter.before(), the same for both men, without chance. No three.js here. Every number is S (assumed). Measured with tools/fight/body_check.mjs.
import { clamp } from '../arena_man.js';

const RAD = Math.PI / 180;
// For each line: turn of the hips and of the breast against the hips, degrees to his left; bend of the back forward; lean to his left. [arm back, through]
const WAY = {
  cutR: { hips: [-8, 7], chest: [-11, 10], bend: [-3, 5], roll: [-3, 3] }, cutL: { hips: [6, -7], chest: [8, -9], bend: [2, 3], roll: [3, -3] },
  cutD: { hips: [-7, 6], chest: [-10, 8], bend: [-8, 10], roll: [-3, 1] }, cutU: { hips: [-8, 7], chest: [-11, 9], bend: [6, -5], roll: [-4, 2] },
  thrust: { hips: [-8, 4], chest: [-8, 5], bend: [-2, 3], roll: [-1, 0] }, low: { hips: [-8, 4], chest: [-8, 5], bend: [1, 3], roll: [-1, 0] }, over: { hips: [-8, 5], chest: [-9, 6], bend: [-4, 5], roll: [-2, 1] },
  hook: { hips: [-4, -5], chest: [-6, -7], bend: [0, -3], roll: [0, 0] }, bash: { hips: [5, -6], chest: [6, -8], bend: [-2, 5], roll: [0, 0] },
};
// How much of it for each kind: his own clips turn some men far already, others hardly at all. stab: all stabs are recorded with a great turn
const STAB = 0.4, SHARE = { murmillo: 1, secutor: 0.9, provocator: 0.9, thraex: 0.5, hoplomachus: 0.55, retiarius: 0.55 }, MORE = { 'secutor/thrust': 0.8, 'secutor/low': 0.7, 'hoplomachus/cutL': 1.1, 'retiarius/cutL': 0.95, 'thraex/cutL': 0.75 };
const LAG = { chest: 0.045, bend: 0.03, rest: 0.09 };        // seconds: the breast starts after the hips, the back bends after them; the turn goes on this long after the mark
const SPRING = { hips: [17, 0.72], chest: [21, 0.6], bend: [17, 0.68], roll: [14, 0.6], x: [11, 0.8], y: [15, 0.55], z: [13, 0.75] }, HOME = 0.55; // how quick, how firm (below 1 it swings past); share of that speed on the way back to the guard
const BACK = 0.035, OVER = 0.04, SINK = 0.02, SIDE = 0.018;  // metres: hips over the rear foot while the arm goes back; onto the front foot once it is down; lower in the draw; to the side of the blow
const LAND = { blow: [-0.62, 26], step: [-0.16, 5] };        // metres a second downwards and degrees a second of bend when a foot takes his weight: in a blow, in a step
const GAIT = { turn: 3.2, roll: 1.7 };                       // degrees: shoulders against hips, lean over the standing foot, at a full step
const HANDS = { // what he holds comes after him. turn: degrees and metres for each radian a second he turns; pull: metres for each metre a second squared he gathers speed; [how quick, how firm]
  weapon: { turn: [3.4, 0.03], pull: 0.0032, spring: [13, 0.42], most: [9, 0.09] }, light: { turn: [2.6, 0.014], pull: 0.002, spring: [15, 0.55], most: [8, 0.05] }, heavy: { turn: [5.2, 0.03], pull: 0.0036, spring: [8.5, 0.45], most: [13, 0.08] },
};
const BREATH = { point: 1.1, fist: 0.01, board: 0.007, tired: 2.2 }; // degrees, arm lengths, metres; how much more without breath
const KEEP = { back: 1, through: 0.6, hand: [-0.3, 0.3] }; // share of the added turn that hand and blade do not go along with, on the way back and through; where the fist is, metres to his left and before the middle of his breast
const OWN = [0.3, 0.4]; // share of the added turn, on the way back and through, for the man whose eyes the player has: he sees none of his own shoulders, and with more of it the blade leaves his picture (tools/hero/eye_check.mjs)
const LOOK = { turn: 0.052, tilt: 0.05, roll: 0.05, most: [0.012, 0.011, 0.011] }; // share of his turn, bend and lean that the view of the player goes along with; radians at most, so that with the kicks it stays under 2 degrees
const FOLLOW = { hips: 11, trunk: 20, arm: 16, board: 15 }; // QUICK of hero_moves.js: how fast the springs of the figure follow. Their lag is taken out here, or the order of the parts would be lost

class Spring {
  constructor() { this.s = this.v = this.a = 0; }
  step(goal, w, firm, dt) { this.a = w * w * (goal - this.s) - 2 * firm * w * this.v; this.v += this.a * dt; this.s += this.v * dt; return this.s; }
  // the target with which a spring of speed q (damped as in HeroMan.update) is at s now
  for(q) { return this.s + (1.1 * this.v) / q + this.a / (q * q); }
}
const NAMES = ['hips', 'chest', 'bend', 'roll', 'x', 'y', 'z', 'wt', 'wx', 'wy', 'bt', 'bx', 'by', 'bz'];

export class Weight {
  constructor(fighter) { this.f = fighter; for (const n of NAMES) this[n] = new Spring(); this.arm = new Float64Array(5); this.look = { x: 0, y: 0, roll: 0 }; this.reset(); }
  reset() { for (const n of NAMES) { const q = this[n]; q.s = q.v = q.a = 0; } this.on = [true, true]; this.since = 9; this.down = false; this.arm.fill(0); this.look.x = this.look.y = this.look.roll = 0; }
  // the order of a blow: what hips and breast want at this moment
  step(dt) {
    const f = this.f, m = f.man, L = m.lean, st = f.state, way = (f.move && WAY[f.line]) || null, own = way && (st === 'draw' || st === 'hold' || st === 'drive' || st === 'back'), quick = own && st !== 'back';
    const k = own ? (MORE[`${m.kind}/${f.line}`] ?? (/^cut|bash|hook/.test(f.line) ? SHARE[m.kind] : STAB) ?? 1) * (f.spent ? 0.8 : 1) : 0, wind = 1 + 0.35 * f.charge, inner = this.eyes ? OWN[0] : 1, sent = 1 + 0.25 * f.charge, left = f.toward ?? 9;
    const at = (q, late) => (!own ? 0 : st === 'draw' || st === 'hold' ? way[q][0] * k * wind * inner : st === 'drive' ? (f.t < late ? way[q][0] * wind * inner : way[q][1] * sent * (this.eyes ? OWN[1] : 1)) * k : f.t < LAG.rest + late ? way[q][1] * k * sent * (this.eyes ? OWN[1] : 1) : 0); // the breast is still wound up while the hips are on their way
    const run = (n, goal, soft = 1) => { const [w, firm] = SPRING[n]; this[n].step(goal, w * (quick ? 1 : HOME) * soft, firm - 0.12 * m.fatigue, dt); };
    // feet: when one comes down it takes his weight
    const F = m.feet, blow = quick || st === 'back'; this.since += dt; if (st === 'draw') this.down = false; for (let i = 0; i < 2; i++) { const on = F[i].on; if (on && !this.on[i]) { const [dy, db] = LAND[blow && !m.act?.path ? 'blow' : 'step'], w = blow ? 1 : clamp((f.pace ?? 0) / 1.2, 0.3, 1); this.y.v += dy * w; this.bend.v += db * w; this.by.v -= 0.12 * w; this.wy.v -= 0.25 * w; if (st === 'drive') this.down = true; } this.on[i] = on; }
    const fall = st === 'drive' && !this.down && left > 0.03, own1 = own && f.line !== 'bash' ? 1 : 0, side = own ? Math.sign(way.chest[1]) : 0, pace = clamp(Math.hypot(m.vx, m.vz) / 1.2), over = (m.load[0] - 0.5) * 2 * (own || m.gait ? 0 : 1) * pace; // over: 1 on his right foot
    // The lead knee takes the weight on a long thrust, then catches
    // the body on a miss. Let the springs release into the next draw.
    const reach = own1 && !f.halt ? (f.extension || 0) : 0;
    const load = reach*(f.cutting ? .55 : 1)*(st==='drive' ? clamp(f.t/.14) :
      st==='back' && !f.landed ? 1-clamp(f.t/.24) : 0);
    run('hips', at('hips', 0) - GAIT.turn * 0.5 * over); run('chest', at('chest', LAG.chest) + GAIT.turn * over); run('bend', at('bend', LAG.bend)+8*load); run('roll', at('roll', LAG.bend) - GAIT.roll * over);
    run('x', own1 * SIDE * side * (st === 'draw' || st === 'hold' ? -1 : 1)); run('y', st === 'draw' || st === 'hold' ? -SINK * wind : -.038*load); run('z', !own1 ? 0 : st === 'draw' || st === 'hold' || fall ? -BACK * wind : st === 'drive' || f.t < LAG.rest ? OVER+.045*load : 0);
    // what he holds
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw), ax = clamp(m.acc[0] * c - m.acc[1] * s, -12, 12), az = clamp(m.acc[0] * s + m.acc[1] * c, -12, 12), turn = clamp(m.turnV, -4, 4), W = HANDS.weapon, B = f.kind.shieldWeight > 5 ? HANDS.heavy : HANDS.light, loose = own ? 0.25 : 1, held = loose * (1 - 0.45 * f.cover), long = m.gear?.weapon?.length > 1 ? 0.45 : 1; // a board that he holds before him on purpose lags less
    this.wt.step(clamp(-turn * W.turn[0], -W.most[0], W.most[0]) * loose * long, ...W.spring, dt); this.wx.step(clamp(turn * W.turn[1] + ax * W.pull, -W.most[1], W.most[1]) * loose * long, ...W.spring, dt); const br = Math.sin(m.breath - 0.6) * (1 + BREATH.tired * m.fatigue) * loose; this.wy.step(BREATH.fist * br, ...W.spring, dt);
    if (m.modeL === 1) { this.bt.step(clamp(-turn * B.turn[0], -B.most[0], B.most[0]) * held, ...B.spring, dt); this.bx.step(clamp(-turn * B.turn[1] - ax * B.pull, -B.most[1], B.most[1]) * held, ...B.spring, dt); this.bz.step(clamp(-az * B.pull, -0.04, 0.03) * held, ...B.spring, dt); this.by.step(BREATH.board * Math.sin(m.breath - 0.3) * (1 + BREATH.tired * m.fatigue) * loose, ...B.spring, dt); }
    this.write(L, m, br, long, c);
  }
  write(L, m, br, long) {
    const { hips, chest, bend, roll } = this, H = FOLLOW.hips, T = FOLLOW.trunk, A = FOLLOW.arm, B = FOLLOW.board; L[0] = this.x.for(H); L[1] += this.y.for(H); L[2] = this.z.for(H); L[4] = hips.for(10); L[6] += bend.for(T); L[7] = chest.for(T); L[8] = -roll.for(T);
    const a = this.arm; a[0] = this.wx.for(A); a[1] = this.wy.for(A); a[2] = 0; a[3] = this.wt.for(A); a[4] = BREATH.point * br * long;
    { const n = hips.for(A) + chest.for(A), side = WAY[this.f.line]?.chest[1] ?? 1, g = clamp(n * (n * side < 0 ? KEEP.back : KEEP.through), -32, 32) * (m.modeL === 2 ? 0.4 : 1), c = Math.cos(g * RAD), z = Math.sin(g * RAD), [x0, z0] = KEEP.hand, k = m.body.arms ?? 0.55; a[0] -= (x0 * c - z0 * z - x0) / k; a[2] += (x0 * z + z0 * c - z0) / k; a[3] -= g; } // hand and blade hang on the breast: they stay where the clip has them while it turns, or the player would lose them out of his picture
    for (let i = 0; i < 5; i++) L[12 + i] = a[i];
    if (m.modeL === 1) { const t = Math.min(0, hips.s + chest.s), big = this.f.kind.shieldWeight > 5; L[21] += this.bx.for(B) - (big ? 0.55 : 0.35) * Math.sin(t * RAD); L[22] += this.by.for(B); L[23] += this.bz.for(B); L[25] += this.bt.for(B) - (big ? 0.8 : 0.6) * t; } // the board stays before him while his breast turns away behind it; the other way it goes along, or his own arm would run into it
    if (m.bladeWard) {
      L[12] -= .15*this.f.cover;
      L[13] += .2*this.f.cover;
      L[15] += 28*this.f.cover;
      L[16] += 23*this.f.cover;
    }
    const e = this.look, q = LOOK.most, lim = (v, n) => n * Math.tanh(v / n); e.x = lim(-(hips.s + chest.s) * RAD * LOOK.turn * 1.6, q[0]); e.y = lim(-bend.s * RAD * LOOK.tilt * 1.6, q[1]); e.roll = lim(-(roll.s * 2 + chest.s * 0.6) * RAD * LOOK.roll * 1.6, q[2]);
  }
  // the player's own hand is set by view.js every picture: the sway comes on top of that
  hand(L) { this.eyes = true; for (let i = 0; i < 5; i++) L[12 + i] += this.arm[i]; }
}
