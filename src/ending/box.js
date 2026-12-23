// The emperor Domitian in his box, who decides over a man's life. Seen from the sand, 28 to 40 m away, and from a few steps.
// ctx.ending.part('box') = { act(name, { at }), rest(), at, hand, state, ready }. at: his head, hand: his right hand, [x, y, z] in the world.
//   acts: wait look lean stand grant refuse sit. Each starts from the pose he is in; grant and refuse rise first when he still sits. grant and refuse end in the chair by themselves.
//   { at: [x, y, z] }: what he looks at; without it the two men of the bout, or the middle of the sand.
// While nobody asks, his place is held by the emperor of the crowd (src/crowd.js) and nothing here runs. rest() gives the place back; without a bout that happens by itself.
// Evidence. The giver of the games decides: Martial, Spect. 29. A small boy in scarlet stood at Domitian's feet at every show of gladiators, and he talked with him: Suetonius, Dom. 4.2.
// S  the gestures, that he comes forward, the boarded step he stands on and the dark cloth behind him: no text describes them. The step makes him taller than the rail, the cloth lifts him off the crowd, so that a man on the sand can read his body.
// A crier beside the box calls for silence: Suetonius, Dom. 13.1 has Domitian bid a crier do so, at another contest; that he does it here is R, his place and his raised hand S. The raised open right hand is the one of his own statue on horseback ("the right hand forbids fighting", Statius, Silv. 1.1.37). The boy's age, his place and his dress apart from the colour are guesses.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { Rig, CLIPS, BONES } from '../people_clips.js';
import { loadPeople } from '../people.js';
import { CENTRE, point, radius } from '../plan.js';
import { ARENA_Y } from '../spec.js';
import { OUTFITS } from '../crowd_seats.js';
import { D, BOX_Y } from '../seating.js';
import { Mason, V3 } from '../mason.js';
import { PART } from '../spec.js';
import { CRIER } from '../fight/bout.js';

const BAY = 40, CHAIR = [2.6, 2.56, BOX_Y + 0.215], SCALE = 1.03;  // as in crowd_seats.js
const STOOL = 0.105, STEP = 0.47;      // m  his feet rest on the footstool, and on it he stands, this far before the hips of the man who sits
const RAIL = [0.65, 0.23, 1.34];        // m  left, up and forward: the way from the footstool to his place on the boarded step, in the level of the front columns: there none of them covers him, wherever on the sand one stands
const STAGE = { x: 3.1, hw: 0.72, s: [0.27, 1.15, 1.8], h: [0.54, 0.43] }; // m  the step: its middle left of the middle of the box, half its width, its edges counted from the front, its two heights over the floor. The rail reaches to his shins
const LIFT = 3;                      // S  how much more of the soft light under the canopy he gets than the wall behind him
const NEAR = 9, REST = 25;             // m within which the fine figure is drawn; s after which he gives his place back when there is no bout
const SCARLET = [0.62, 0.055, 0.035], RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

// ---- poses, in the words of src/people_clips.js, and one more: gaze, degrees down, left and tilt from the way the chair faces; the neck does what back and hips leave over
const FIELDS = { root: 3, sit: 1, pelvis: 3, spine: 3, hand_l: 3, hand_r: 3, elbow_l: 3, elbow_r: 3, palm_l: 3, palm_r: 3, fingers_l: 3, fingers_r: 3, grip_l: 1, grip_r: 1, foot_l: 3, foot_r: 3, turn_l: 1, turn_r: 1, tip_l: 1, tip_r: 1, knee_l: 1, knee_r: 1, gaze: 3, mouth: 1, go: 1, turn: 1 }; // go: share of the way to the rail. turn: degrees left of the way the chair faces
const AT = {}; let SIZE = 0; for (const k in FIELDS) { AT[k] = SIZE; SIZE += FIELDS[k]; }
const flat = (...l) => { const o = Object.assign({}, ...l), a = new Float64Array(SIZE); for (const k in FIELDS) if (o[k] != null) a.set([].concat(o[k]), AT[k]); return a; };
const RISEN = STOOL / 0.934, FEET = { foot_l: [0.13, STOOL, STEP], foot_r: [0.13, STOOL, STEP - 0.03], turn_l: 11, turn_r: 13 }, FOLD = { palm_l: [-0.9, -0.3, 0], grip_l: 0.55 };
const SIT = { ...CLIPS.sit_idle.base, ...FEET, ...FOLD, pelvis: [-8, 0, 0], spine: [9, 0, 0], hand_l: [-0.07, -0.56, 0.54], hand_r: [0.04, -0.57, 0.56] };
const UP = { ...CLIPS.stand_idle.base, ...FEET, ...FOLD, root: [0, RISEN, STEP - 0.02], spine: [1, 0, 0], hand_l: [0.09, -0.55, 0.52], hand_r: [0.17, -0.9, 0.14], grip_r: 0.3 };
const LEAN = { pelvis: [5, 0, 0], spine: [25, 0, 0], hand_l: [-0.04, -0.6, 0.45], hand_r: [0.0, -0.585, 0.46], elbow_r: [1, 0, -0.3] };
const OPEN = { hand_r: [0.86, 0.36, 0.34], elbow_r: [0.3, -1, -0.2], palm_r: [0, 0.15, 1], fingers_r: [0.9, 0.45, 0.2], grip_r: 0, spine: [1, 3, 0], root: [-0.02, RISEN, STEP] };
const BACK = { turn: -150, hand_r: [-0.16, -0.5, 0.42], palm_r: [-1, -0.1, 0], elbow_r: [1, -0.3, -0.5], grip_r: 0.55 }; // his back to the sand, the hand in the folds
const s = (...l) => flat(SIT, ...l), u = (...l) => flat(UP, ...l), f = (...l) => flat(UP, { go: 1 }, ...l), MAN = 'man', BOY = 'boy';
// an act: [seconds, pose, what he looks at]; after the last one it goes on at `again`, or with the act `then`
const ACTS = {
  wait: { keys: [[1.4, s(), MAN], [5, s({ spine: [11, 3, 1] }), MAN], [7, s({ spine: [10, -3, 0] }), [9, -22, 0]], [10, s({ spine: [9, -4, 0] }), [8, -26, 0]], [12, s(), MAN], [16, s({ spine: [13, 0, 0] }), MAN], [17.5, s({ spine: [15, 6, 0], hand_r: [0.0, -0.55, 0.58] }), BOY], [20.5, s({ spine: [16, 7, 0], mouth: 0.4 }), BOY], [22.5, s(), MAN]], again: 1.4 },
  look: { keys: [[0.9, s({ spine: [7, -9, 0] }), [-2, -48, 0]], [2.0, s({ spine: [7, -10, 0] }), [-4, -56, 2]], [3.3, s({ spine: [7, 9, 0] }), [-3, 46, 0]], [4.4, s({ spine: [7, 10, 0] }), [-5, 56, -2]], [5.6, s({ spine: [10, 2, 0] }), MAN], [7.6, s({ spine: [11, 0, 0] }), MAN], [9, s({ spine: [7, -9, 0] }), [-2, -48, 0]]], again: 0.9 },
  lean: { keys: [[1.3, s(LEAN), MAN], [4, s(LEAN, { spine: [27, 2, 1] }), MAN], [7, s(LEAN, { spine: [24, -2, 0] }), MAN], [9, s(LEAN), MAN]], again: 1.3 },
  // rises and comes forward on the step: there after 3 s
  stand: { keys: [[0.45, s(LEAN, { pelvis: [13, 0, 0], spine: [27, 0, 0], hand_r: [0.06, -0.66, 0.46] }), MAN], [1.05, u({ sit: 0.3, root: [0, RISEN, STEP - 0.12], pelvis: [9, 0, 0], spine: [17, 0, 0] }), MAN], [1.45, u({ go: 0.1, spine: [4, 0, 0] }), MAN], [2.85, f(), MAN], [6.8, f({ root: [0.02, RISEN, STEP - 0.02], pelvis: [0, 1, 1] }), MAN], [10, f({ root: [-0.02, RISEN, STEP - 0.02], pelvis: [0, -1, -1] }), MAN], [13, f(), MAN]], again: 2.85 },
  // the arm goes out to his right, straight, the open hand to the sand; it stays, with a small nod, then sinks
  grant: { needs: 1, keys: [[0.3, f({ hand_r: [0.4, -0.62, 0.4], palm_r: [-0.4, -0.4, 0.8], elbow_r: [0.8, -0.6, -0.3], grip_r: 0.15, spine: [1, 0, 0] }), MAN], [0.95, f(OPEN), MAN], [1.5, f(OPEN), MAN], [2.0, f(OPEN, { spine: [6, 3, 0], gaze: [14, 0, 0] }), MAN], [2.6, f(OPEN), MAN], [3.6, f(OPEN), MAN], [4.8, f({ hand_r: [0.2, -0.86, 0.24] }), MAN], [6.2, f(), MAN]], then: 'back' },
  // the hand goes to the folds of the toga, the face turns away, and the whole man after it: his back to the sand
  refuse: { needs: 1, keys: [[0.35, f(BACK, { turn: 0, spine: [3, -8, 0] }), [6, -50, 0]], [1.35, f(BACK), [6, -165, 0]], [1.6, f(BACK), [8, -165, 0]]], then: 'back' },
  // to the chair again
  back: { keys: [[0.1, f(BACK), [6, -165, 0]], [1.7, u(BACK), [8, -150, 0]], [2.6, u(), [8, 0, 0]], [3.0, u({ root: [0, RISEN, STEP - 0.1], pelvis: [9, 0, 0], spine: [15, 0, 0] }), [10, 0, 0]], [3.8, s({ pelvis: [6, 0, 0], spine: [20, 0, 0], hand_r: [0.07, -0.66, 0.46] }), [8, 0, 0]], [4.8, s(), MAN]], then: 'wait' },
};
const W = new Float64Array(SIZE).fill(9); for (const [k, w] of [['gaze', 4.2], ['spine', 6], ['pelvis', 6], ['mouth', 12]]) W.fill(w, AT[k], AT[k] + FIELDS[k]); // how fast each part follows, 1/s: the head turns slowly

// ---- the crier: stands beside the box, raises his open right hand and calls, the mouth moves while he does
const calm = (...l) => flat(CLIPS.stand_idle.base, FOLD, { hand_l: [0.09, -0.55, 0.52], hand_r: [0.17, -0.9, 0.14] }, ...l), CALL = { hand_r: [0.3, 0.72, 0.42], elbow_r: [1, -0.4, 0], palm_r: [-0.1, 0, 1], fingers_r: [0.1, 1, 0.1], grip_r: 0.02, spine: [-3, 0, 0] };
const CRY = [[0.35, calm(CALL)], [2.3, calm(CALL, { mouth: 1 })], [3.4, calm(CALL)], [4.4, calm()]];

// ---- the step and the dark cloth: one mesh for each material, always there
function furnish(ctx) {
  const m = new Mason(), c = CENTRE[BAY], P = (x, s, h) => point(c + x / radius(c, D(s)), D(s), BOX_Y + h), t = V3.unit(V3.sub(P(0.1, 1, 0), P(-0.1, 1, 0))), o = V3.unit(V3.sub(P(0, 2, 0), P(0, 1, 0))), { mul } = V3, { x, hw, s, h } = STAGE;
  for (let i = 0; i < 2; i++) { const d = (s[i + 1] - s[i]) / 2, at = (y) => P(x, s[i] + d, y); m.bevelBox('porphyry', PART.boxN, at(h[i] / 2 - 0.02), mul(t, hw - 0.03), [0, h[i] / 2 - 0.02, 0], mul(o, d - 0.001), 0.01); m.bevelBox('marbleBlock', PART.boxN, at(h[i] - 0.02), mul(t, hw), [0, 0.02, 0], mul(o, d), 0.01); }
  // plain hangings before the back columns and the hinder half of the open sides, from the beam to the floor, in even deep folds
  const top = 4.42, hang = (a, b, dir) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L * 26), rows = 5, wave = (i, v) => { const q = (i / n) * L; return Math.sin(q * 19 + 0.9 * Math.sin(q * 3.1) + 0.2 * Math.sin(v * 4 + q)); };
    const Q = (i, j) => { const k = i / n, v = j / rows; return V3.add(P(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, top - v * (top - 0.03)), mul(dir, (0.03 + 0.035 * v) * wave(i, v))); }, N = (i, j) => { const q = V3.unit(V3.cross(V3.sub(Q(i + 0.4, j), Q(i - 0.4, j)), V3.sub(Q(i, j - 0.5), Q(i, j + 0.5)))); return q[0] * dir[0] + q[2] * dir[2] < 0 ? mul(q, -1) : q; }, sh = (i, j) => Math.min(1, 0.36 + 0.16 * wave(i, j / rows));
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const l = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; m.quad('purple', PART.curtain, ...l.map((e) => Q(...e)), dir, l.map(([e, g]) => [(e / n) * L, (g / rows) * 3]), l.map((e) => N(...e)), l.map((e) => sh(...e))); } };
  hang([-4.58, 4.36], [4.58, 4.36], mul(o, -1)); hang([4.5, 2.3], [4.5, 4.4], mul(t, -1)); hang([-4.5, 2.3], [-4.5, 4.4], t); const all = new THREE.Group(); all.name = 'step and cloth of the emperor';
  for (const [k, g] of Object.entries(m.groups)) { const q = new THREE.Mesh(g.geometry(), ctx.mats[k] ?? ctx.mats.marble); q.castShadow = q.receiveShadow = true; q.matrixAutoUpdate = false; all.add(q); } ctx.scene.add(all); return all;
}

// ---- a figure whose bones are written here
class Figure {
  constructor(people, kind, home, lift) { Object.assign(this, { people, kind, home, place: { ...home }, lift, levels: {} }); const o = people.outfits[kind]; this.rig = new Rig(o.joints); this.rig.seatUp = o.seatUp ?? 0.1; this.out = new Float32Array(BONES.length * 12); this.cur = s(); this.vel = new Float64Array(SIZE); this.goal = new Float64Array(SIZE); this.head = new Float64Array(3); this.hand = new Float64Array(3); this.p = { seat: 0.44, neck: [0, 0, 0] }; this.t = 0; this.blink = 0; }
  async level(lod, ctx, group) {
    if (this.levels[lod] !== undefined) return; this.levels[lod] = null; const l = await this.people.makeLive(this.kind, [lod]), [m] = l.meshes, a = l.data, q = this.place; m.castShadow = false; m.visible = false; if (this.lift) m.material.emissiveNode = m.material.emissiveNode.mul(this.lift);
    a[0] = q.x; a[1] = q.y; a[2] = q.z; a[3] = q.yaw; l.tint({ scale: q.scale }); this.write(l); if (q.looks) { a.set(q.looks.slice(0, 6), 10); m.geometry.attributes.i4.setW(0, q.looks[6]); } await ctx.warm?.(m); group.add(m); this.levels[lod] = l;
  }
  // towards the goal, a little breath on top
  step(dt) {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.03)), h = dt / n, c = this.cur, v = this.vel, g = this.goal; for (let k = 0; k < n; k++) for (let i = 0; i < SIZE; i++) { const w = W[i]; v[i] += (w * w * (g[i] - c[i]) - 2 * w * v[i]) * h; c[i] += v[i] * h; }
    const p = this.p, br = Math.sin(this.t * 1.45); for (const k in FIELDS) p[k] = FIELDS[k] > 1 ? Array.from(c.subarray(AT[k], AT[k] + FIELDS[k])) : c[AT[k]];
    p.sit = clamp(p.sit); p.spine[0] -= 0.8 * br; p.shrug = 0.9 * br; p.mouth = clamp(p.mouth) * Math.abs(Math.sin(this.t * 7.1) * Math.sin(this.t * 4.3)); p.neck[0] = clamp(p.gaze[0] - (p.pelvis[0] + p.spine[0]) * 0.92, -42, 38); this.walk(p); p.neck[1] = clamp(p.gaze[1] - p.turn - p.pelvis[1] - p.spine[1], -66, 66); p.neck[2] = p.gaze[2]; this.solve();
  }
  // the way to the rail: the body goes evenly, the feet stand until it is their turn. Everything turns about the place of the feet
  walk(p) {
    const g = clamp(p.go), q = this.place, h = this.home, e = p.turn * RAD, c = Math.cos(e), n = Math.sin(e), way = (g, i) => RAIL[i] * (i === 1 ? ease((g - 0.1) / 0.6) : g), left = way(g, 0) - n * STEP, on = way(g, 2) + STEP - c * STEP, a = Math.cos(h.yaw), b = Math.sin(h.yaw);
    q.x = h.x + left * a + on * b; q.z = h.z + on * a - left * b; q.y = h.y + way(g, 1); q.yaw = h.yaw + e; if (g < 0.001 || g > 0.999) return;
    for (const [foot, m, l] of [['foot_r', -1, [[0, 0.4, 0, 0.62], [0.72, 1, 0.62, 1]]], ['foot_l', 1, [[0.34, 0.8, 0, 1]]]]) { let s0 = 0, up = 0; for (const [u, v, from, to] of l) if (g > u) { const k = clamp((g - u) / (v - u)); s0 = from + (to - from) * ease(k); up = 0.12 * Math.sin(Math.PI * k); } const x = way(s0, 0) - way(g, 0), z = way(s0, 2) - way(g, 2); p[foot][0] += m * (x * c - z * n); p[foot][1] += way(s0, 1) - way(g, 1) + up; p[foot][2] += x * n + z * c; }
  }
  solve() { const rig = this.rig; rig.solve(this.p, this.out); this.world(rig.P[5], this.head, 0.09); this.world(rig.P[HAND], this.hand, 0); }
  world(P, o, up) { const { x, y, z, yaw, scale } = this.place, c = Math.cos(yaw), n = Math.sin(yaw); o[0] = x + (P[0] * c + P[2] * n) * scale; o[1] = y + (P[1] + up) * scale; o[2] = z + (P[2] * c - P[0] * n) * scale; }
  write(l) { const r = l.rows, a = this.out, half = THREE.DataUtils.toHalfFloat, n = a.length; for (let i = 0; i < n; i++) r[i] = half(a[i]); r[n] = half(this.p.sit ?? 1); r[n + 1] = half(this.p.mouth ?? 0); r.copyWithin(n + 4, 0, n + 4); l.post(); }
  draw(near) { const l = (near && this.levels.hero) || this.levels.mid, q = this.place; for (const k in this.levels) { const q = this.levels[k]; if (q) q.meshes[0].visible = q === l; } if (l) { const a = l.data; a[0] = q.x; a[1] = q.y; a[2] = q.z; a[3] = q.yaw; this.write(l); } }
  // somebody of the court: sits and looks at a point
  sits(q, toga, turns) {
    const o = flat(CLIPS.sit_idle.base, toga ? { ...FOLD, hand_l: [-0.07, -0.56, 0.54], hand_r: [0.03, -0.58, 0.56] } : {}), y = Math.atan2(q[0] - this.home.x, q[2] - this.home.z) - this.home.yaw, a = clamp(wrap(y) / RAD, -95, 95), g = AT.gaze; o[AT.spine + 1] = clamp(a * 0.3, -24, 24) + 1.5 * Math.sin(this.t * 0.4); o[g] = turns ? -6 : 8; o[g + 1] = clamp(a, -85, 85) + 5 * Math.sin(this.t * 0.31); this.goal.set(o);
  }
  hide() { for (const k in this.levels) if (this.levels[k]) this.levels[k].meshes[0].visible = false; }
}
// Two of the court beside him, only during a bout: they turn their heads to him while he decides. One sits before him to the right, one to the left
const COURT = [[-1.1, 'senator1'], [1.4, 'lady1']];
const HAND = BONES.indexOf('middle_01_r');

export function makeBox(ctx) {
  const c = CENTRE[BAY], spot = (x, d, y) => point(c + x / radius(c, D(d)), D(d), y), P = spot(...CHAIR), home = { x: P[0], y: P[1], z: P[2], yaw: Math.atan2(-Math.cos(c), -Math.sin(c)), scale: SCALE }, group = new THREE.Group(), lift = uniform(LIFT); group.name = 'emperor'; group.visible = false; ctx.scene.add(group);
  let man = null, boy = null, crier = null, cry = -1, own = -1, act = null, name = 'wait', t = 0, queue = [], from = null, gazeFrom = MAN, look = MAN, want = null, idle = 0, on = false, loading = null, answer = null; const guests = [], boyAt = [0, 0, 0]; try { if (ctx.mats) furnish(ctx); } catch (e) { console.warn('ending: no step before the chair,', e.message); }
  const box = { at: [P[0], P[1] + 1.36, P[2]], hand: [P[0], P[1] + 0.8, P[2]], get state() { return name === 'back' ? 'sit' : name; }, get ready() { return !!man; }, lift, group, home };

  async function load() {
    const people = await (ctx.people ??= loadPeople(ctx)), all = ctx.crowd?.people ?? []; own = all.findIndex((p) => OUTFITS[p.outfit] === 'emperor'); const q = all[own]; if (q) Object.assign(home, { x: q.x, y: q.y, z: q.z, yaw: q.yaw, scale: q.scale, looks: ctx.crowd.looks?.(own) });
    const f = new Figure(people, 'emperor', home, lift); f.goal.set(f.cur); f.step(0); await f.level('mid', ctx, group); man = f; box.at = f.head; box.hand = f.hand;
    // the boy stands at his feet, on the step beside the footstool, and is always there
    const e = home.yaw, k = Math.cos(e), n = Math.sin(e), b = await people.makeInstanced('boy1', 'mid', 1), bx = home.x + k * 0.76 + n * 0.42, bz = home.z - n * 0.76 + k * 0.42, y = BOX_Y + 0.18; b.castShadow = false; b.setPerson(0, { x: bx, y, z: bz, yaw: e + 0.1, clip: 'stand_idle', phase: 2, scale: 0.76, cloth: SCARLET, cloth2: SCARLET }); b.touch(); b.bounds(1); boyAt[0] = bx; boyAt[1] = y + 0.95; boyAt[2] = bz; await ctx.warm?.(b); ctx.scene.add(b); boy = b; if (ctx.crowd && !ctx.crowd.visible) b.visible = false;
    { const w = new Figure(people, 'senator2', { x: CRIER[0], y: CRIER[1] - 1.6, z: CRIER[2], yaw: home.yaw - 0.25, scale: 1 }, uniform(2.2)); w.cur.set(calm()); w.goal.set(w.cur); w.step(0); await w.level('mid', ctx, group); w.draw(false); crier = w; }
    if (on) show();
    for (const [left, kind] of COURT) { // whoever sits there in the crowd steps aside for his double
      let i = -1, best = 1.2; all.forEach((g, n2) => { if (OUTFITS[g.outfit] !== kind || Math.abs(g.y - home.y) > 0.5) return; const d = Math.hypot(g.x - home.x - left * k, g.z - home.z + left * n); if (d < best) { best = d; i = n2; } }); if (i < 0) continue; const g = all[i];
      const w = new Figure(people, kind, { x: g.x, y: g.y, z: g.z, yaw: g.yaw, scale: g.scale, looks: ctx.crowd.looks?.(i) }); w.i = i; w.toga = people.outfits[kind].toga; w.t = 3 * guests.length; w.sits([0, 0, 0], w.toga, false); w.cur.set(w.goal); w.step(0); await w.level('mid', ctx, group); guests.push(w); if (group.visible) { w.draw(false); ctx.crowd.hide?.(i, true); }
    }
  }
  const show = () => { if (!man || group.visible) return; group.visible = true; man.draw(false); for (const w of guests) w.draw(false); if (own >= 0) ctx.crowd.hide?.(own, true); for (const w of guests) ctx.crowd.hide?.(w.i, true); }, start = () => { if (on) return; on = true; idle = 0; show(); };
  box.rest = () => { on = false; group.visible = false; man?.hide(); if (own >= 0) ctx.crowd?.hide?.(own, false); for (const w of guests) { w.hide(); ctx.crowd?.hide?.(w.i, false); } name = 'wait'; act = null; queue = []; if (man) { man.cur.set(s()); man.vel.fill(0); } };
  function go(n) { const a = ACTS[n]; if (!a) return; name = n; act = a; t = 0; if (man) from = Float64Array.from(man.cur); gazeFrom = look; look = MAN; }
  // queue: acts that follow, [seconds from now, name]
  box.act = (n, o = {}) => {
    const a = ACTS[n === 'sit' ? 'back' : n]; if (!a) return false; if (o.at) want = o.at; start(); idle = 0; queue = []; const high = !!man && man.cur[AT.sit] < 0.35;
    if (a.needs && !high) { const k = name === 'stand' ? Math.max(0.05, 3.1 - t) : 3.1; if (name !== 'stand') go('stand'); queue.push([k, n]); } else go(n === 'sit' ? (high ? 'back' : 'wait') : n); return true;
  };

  // the court: heads to him from the moment he leans until he sits again; a little later one than the other
  const GAZE = [0, 0, 0]; let turned = 0;
  function court(E, dt) { turned = /lean|stand|grant|refuse|back/.test(name) ? turned + dt : 0; guests.forEach((w, i) => { const to = turned > 0.4 + 0.7 * i; w.sits(to ? man.head : aim(MAN, E, GAZE) && (want ?? sand), w.toga, to); w.step(Math.min(dt, 0.2)); w.draw(false); }); }

  // where a look goes: degrees down and left of the way the chair faces
  const towards = (q, o) => { const h = man.head, dx = q[0] - h[0], dy = q[1] - h[1], dz = q[2] - h[2]; o[0] = Math.atan2(-dy, Math.hypot(dx, dz)) / RAD; o[1] = clamp(wrap(Math.atan2(dx, dz) - home.yaw) / RAD, -75, 75); o[2] = 0; return o; }, sand = [0, ARENA_Y + 1, 0], G = [0, 0, 0], H = [0, 0, 0];
  const aim = (l, E, o) => { if (Array.isArray(l)) { o[0] = l[0]; o[1] = l[1]; o[2] = l[2]; return o; } if (l === BOY) return towards(boyAt, o); const a = E?.me?.man, b = E?.foe?.man; if (want) return towards(want, o); if (a && b) { sand[0] = (a.x + b.x) / 2; sand[1] = a.y + 0.9; sand[2] = (a.z + b.z) / 2; } return towards(sand, o); };
  function pose(E) {
    from ??= Float64Array.from(man.cur); const K = act.keys; if (act.again !== undefined && t > K[K.length - 1][0]) t = act.again + (t - K[K.length - 1][0]); let i = 0; while (i < K.length - 1 && K[i][0] <= t) i++;
    const b = K[i], a = i ? K[i - 1] : [0, from, gazeFrom], q = ease((t - a[0]) / (b[0] - a[0])), g = man.goal; for (let j = 0; j < SIZE; j++) g[j] = a[1][j] + (b[1][j] - a[1][j]) * q;
    const nod = a[1] === from ? b[1][AT.gaze] * q : a[1][AT.gaze] + (b[1][AT.gaze] - a[1][AT.gaze]) * q, la = a[2] ?? look, lb = b[2] ?? look; aim(la, E, G); aim(lb, E, H); if (q > 0.5) look = lb; for (let j = 0; j < 3; j++) g[AT.gaze + j] = G[j] + (H[j] - G[j]) * q; g[AT.gaze] += nod;
  }
  ctx.updates.push((dt) => {
    if (!loading && ctx.crowd) loading = load().catch((e) => console.warn('ending: the emperor stays in the crowd,', e.message)); if (boy && ctx.crowd.visible !== boy.visible) boy.visible = ctx.crowd.visible; if (!on || !man) return;
    const F = ctx.fight, E = ctx.ending?.E; if (F?.paused) dt = 0; else dt *= F?.slow ?? 1; if (!group.visible) show(); if (!act || !from) go(act ? name : 'wait'); /* told before he was loaded */
    if (dt > 0) { t += dt; for (const q of queue) q[0] -= dt; if (queue[0]?.[0] <= 0) go(queue.shift()[1]); if (act.then && t > act.keys[act.keys.length - 1][0]) go(act.then); pose(E); man.step(Math.min(dt, 0.2)); court(E, dt); }
    const p = ctx.camera.position, d = Math.hypot(p.x - home.x, p.y - home.y - 1, p.z - home.z); if (crier) { if (cry >= 0) { cry += dt; let i = 0; while (i < CRY.length && CRY[i][0] < cry) i++; crier.goal.set(CRY[Math.min(i, CRY.length - 1)][1]); if (i >= CRY.length) cry = -1; } if (dt > 0) crier.step(Math.min(dt, 0.2)); crier.draw(false); }
    if (d < 2 * NEAR && man.levels.hero === undefined) man.level('hero', ctx, group).catch((e) => console.warn('ending:', e.message)); man.draw(d < NEAR);
    if (!E?.bout && (idle += dt) > REST && name === 'wait') box.rest();
  });

  return Object.assign(box, {
    start() { want = null; answer = null; start(); go('wait'); }, stop() { box.rest(); },
    on(kind, who, d) {
      if (kind === 'verdict') { answer = d?.released ?? 'none'; if (d && d.released === null) box.act('sit'); else if (name !== 'grant' && name !== 'refuse') box.act(d?.released ? 'grant' : 'refuse'); return; }
      if (kind === 'crier') { cry = 0; return; }
      if (kind !== 'beat') return; const n = d?.name;
      if (n === 'house') { box.act('look'); queue = [[3.4, 'lean']]; } else if (n === 'box') { const seen = name === 'look' || name === 'lean'; box.act(seen ? 'lean' : 'look'); queue = seen ? [[0.2, 'stand']] : [[0.3, 'stand']]; } else if (n === 'answer' && answer === null && d.released !== undefined) box.act(d.released ? 'grant' : 'refuse');
    } });
}
