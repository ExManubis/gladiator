import { wind } from './wind.js';
// The player's own right arm and weapon, moved for his eye alone. In the fight his fist hangs beside his hip or his ear, where a wide view shows nothing but a blade that begins at the edge of the picture,
// and in some blows the forearm passes a hand's breadth before the eye. Here fist and weapon are moved after the figure stands and the eye has its place: at rest the fist is held at the lower right, and in a blow
// the point goes over to where the fight has it, so it is seen to land where it lands. Shoulder and elbow follow, so the shadow on the sand holds the weapon as he sees it. The man of the fight (HeroMan) is only read.
// Horizontal sword cuts use an arm-led sweep. Other hits use the general point solver.
import * as THREE from 'three/webgpu';
import { clamp } from '../arena_man.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), smooth = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
// S  all numbers: chosen by eye on the pictures. Lengths in metres; x to his right, y up, z backwards, as the camera has them
const REST = { x: 0.52, y: -0.64, side: [0.17, 0.33], down: [0.17, 0.33], deep: 0.47 };   // where the fist is held: shares of half the picture, the least and most this may be in metres, how far before the eye
const BLADE = { murmillo: [-0.06, 0.72, -0.69], secutor: [-0.06, 0.72, -0.69], thraex: [-0.1, 0.68, -0.73] }; // how the blade points
const LIVE = { share: 0.4, rest: 0.035, act: 0.17, pull: 0.75, turn: 0.35, most: 0.16, slow: 1.1, quick: [17, 30] }; /* pull: the share while he does something; quick: how fast the eye is given it, at rest and then: a press has to be seen at once */  // how much of the true movement of hand and blade is left: share, most at rest and while he does something, the same for the way the blade points; seconds in which the resting place of the clip is learnt
const BLOW = { there: 0.78, stay: 0.1, home: 11, line: 0.65, tip: 0.77, from: [0.2, -0.3, -0.4] }; // share of the way to the hit at which the point is where the fight has it, seconds it stays after the hit, quickness of the way home; how far the blade is laid into the line of the arm (it runs through `from`, in the frame of the picture), least depth of the point
const BOX = { deep: 0.35, low: 0.8, right: 0.72, left: 0.12, high: -0.1 };       // where the fist may be: least depth, shares of half the picture down and to the right, slopes to the left and up
const ARM = { shoulder: [0.25, -0.33, 0.13], most: 0.12, pole: [0.7, -0.7, 0.1], straight: 0.97 }; // where the shoulder belongs, how far it is moved at most, to which side the elbow goes, how far the arm is stretched before the shoulder follows
const LOOK = [0.8, 0.15];                    // the fist goes with the look: less when he looks down, or it would lie on what he looks at, nearly all of it when he looks up

const turnX = (v, a) => { const c = Math.cos(a), s = Math.sin(a), y = v.y, z = v.z; v.y = y * c - z * s; v.z = y * s + z * c; return v; }, top = (a, b, r) => (a + b + Math.sqrt((a - b) * (a - b) + r * r)) / 2; // top: the larger of two, with a round corner

// Return cut. The arm folds across the chest, rises close to the eye,
// then opens out. The grip leads the edge until the arm clears the target.
// Samples every 50 ms from ready to follow-through. Contact is sample 4.
const track = (...points) => new THREE.CatmullRomCurve3(points.map(p => V().fromArray(p)), false, 'catmullrom');
const grip = track(
  [-.212, -.21, -.224], [-.207, -.063, -.20], [-.113, .09, -.243],
  [.045, -.08, -.405], [.22, -.30, -.56], [.394, -.405, -.53],
  [.51, -.395, -.406], [.55, -.415, -.35]
);
const edge = track(
  [-.75, .12, -.46], [-.74, .36, -.42], [-.65, .61, -.37],
  [-.62, .46, -.51], [-.46, -.14, -.78], [.22, -.18, -.9],
  [.67, -.04, -.76], [.79, .10, -.69]
);
function returnCut(m, rise, length, on, age) {
  const { ready, hit } = m.act;
  const t = m.t - hit;
  const phase = t < 0 ? 4 * clamp((m.t - ready) / (hit - ready)) : 4 + 3 * clamp(t / .15);
  const load = smooth(Math.min(m.t / ready, age / .16));
  const weight = on * load * (1 - smooth((t - .105) / .205));
  const hilt = turnX(grip.getPoint(phase / 7, A), rise);
  const path = turnX(edge.getPoint(phase / 7, N), rise).normalize();
  const alignment = smooth((t + .10) / .10) * (1 - smooth(t / .105));
  aim(hilt, path, length, alignment, weight);
  return weight * (2 * smooth((phase + .3) / 5.7) - 1);
}

// First-person sword strokes. Move the hilt around the shoulder rather than
// pivoting the sword around a fixed point at the lower right of the screen.
// In the contact window, intersect the blade-length sphere around the fist
// with the simulated tip's sight line. Never move the collision weapon.
function sweep(m, rise, wide, length, on, age) {
  const a = m.act;

  if (a.name === 'cutL') return returnCut(m, rise, length, on, age);
  const t = m.t - a.hit, windup = a.hit - a.ready;
  const load = smooth(Math.min(m.t / a.ready, age / .16));
  const weight = on * load * (1 - smooth((t - .12) / .19));
  const swing = smooth((t + windup) / (windup + .16));
  const lead = smooth((t + windup + .055) / (windup + .15));
  const across = 1 - 2 * swing;
  const extension = 4 * swing * (1 - swing);
  const width = Math.min(1, wide / 1.05);
  // A bent elbow on the draw, an extended arm at contact, then fold back.
  const hilt = turnX(A.set((.155 + .265 * across) * width,
    -.105 - .145 * swing, -.43 - .18 * extension), rise);
  const alignment = smooth((t + .085) / .07) * (1 - smooth((t - .018) / .09));
  const path = turnX(N.set(.58 * across, .46 - .68 * swing, -.82), rise).normalize();
  aim(hilt, path, length, alignment, weight);
  return weight * (1 - 2 * lead);
}

function aim(hilt, path, length, alignment, weight) {
  const ray = B1.copy(TIP).normalize(), along = ray.dot(hilt);
  const depth = along + Math.sqrt(Math.max(0, length * length - hilt.lengthSq() + along * along));
  ray.multiplyScalar(depth).sub(hilt).normalize();
  path.lerp(ray, alignment).normalize();
  FIST.lerp(hilt, weight);
  DIR.lerp(path, weight).normalize();
}

export class OwnArm {
  constructor(hero) {
    const B = hero.b.B; Object.assign(this, { hero, man: hero.man, up: B.upperarm_r, low: B.lowerarm_r, hand: B.hand_r, turn: hero.b.arms[1], hold: hero.hold.weapon, on: 0, onV: 0, w: 0, wV: 0, from: 0, act: null, slow: null, slowB: V(), live: V(), liveV: V(), liveB: V(), liveBV: V(), end: V(), endB: V() });
    this.back = this.hold.local.clone().invert(); this.long = this.hold.box.max.z; this.upAt = this.up.position.clone(); this.lowAt = this.low.position.clone(); this.raw = { up: Q(), low: Q(), hand: Q(), gun: new THREE.Matrix4() }; this.put = Q().set(9, 9, 9, 9); this.along = B.middle_01_r.position.clone().normalize();
    this.lastHand = Q(); this.returning = false;
    this.prevDir = V(); this.prevRoll = V(); this.prevGrip = V();
    this.hook = () => { this.up.position.copy(this.upAt); this.low.position.copy(this.lowAt); }; // before the figure is drawn anew: the hand is led to the hilt from where the shoulder really is
  }
  // the bones as the figure was drawn. Called again without a new drawing, it takes back what it did
  restore() {
    const { up, low, hand, hold, raw } = this; if (up.quaternion.equals(this.put)) { up.quaternion.copy(raw.up); low.quaternion.copy(raw.low); hand.quaternion.copy(raw.hand); hold.o.matrix.copy(raw.gun); } else { raw.up.copy(up.quaternion); raw.low.copy(low.quaternion); raw.hand.copy(hand.quaternion); raw.gun.copy(hold.o.matrix); }
    up.position.copy(this.upAt); if (this.hero.b.slip) up.position.add(this.hero.b.slip.r); low.position.copy(this.lowAt); // slip: look.js has moved his trunk and this shoulder a little
  }
  off() { const i = this.man.hooks.indexOf(this.hook); if (i >= 0) this.man.hooks.splice(i, 1); this.restore(); this.put.set(9, 9, 9, 9); this.turn.turn(); this.hold.o.matrixWorldNeedsUpdate = true; this.on = this.onV = this.w = this.wV = 0; this.slow = this.stroke = null; this.prevDir.setScalar(0); this.returning = false; this.settling = false; }
  // does he fight now, with the weapon in his hand? Falling, kneeling and giving in are seen as they are
  fights() { const m = this.man, b = m.base; return !!m.modeR && !m.now?.raw && !m.act?.clip?.raw && (b === m.kit.guard || b?.name === 'limp' || b?.name === 'spent' || !!m.act?.hit); }
  // how far the blow has come: 0 before it starts, 1 when the point has to be true
  blow() {
    const m = this.man, a = m.act; if (!a?.hit || a.aim === 'push' || a.aim === 'net') return -1; if (a !== this.act || m.t < this.t) { this.act = a; const r = clamp((a.ready ?? a.hit * 0.4) / a.hit, 0, 0.95); this.most = a.name === 'feint' ? 0.45 : 1; this.top = a.clip?.ready !== undefined && /^cut/.test(a.name) ? a.ready : Math.min(a.hit * 0.9, Math.max(m.t, (a.hit * (1.45 - Math.sqrt(1.45 * 1.45 - 1.8 * r))) / 0.9)); } this.t = m.t; // top: as Fighter.draw reckons when the arm is back. most: a feint hits nobody, so only its beginning is shown
    if (m.t > a.hit + BLOW.stay) return -1; const p = (m.t - this.top) / ((a.hit - this.top) * BLOW.there); if (p <= 0) { this.from = this.w; return -1; } return smooth(p);
  }
  update(cam, dt) {
    const { up, low, hand, hold, raw } = this, m = this.man, root = this.hero.root; if (!m.hooks.includes(this.hook)) m.hooks.push(this.hook); this.restore(); const go = this.fights() ? 1 : 0;
    const step = (x, v, to, w) => { for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { v += (w * w * (to - x) - 2 * w * v) * h; x += v * h; } return [x, v]; }; if (!this.slow) this.on = go; [this.on, this.onV] = step(this.on, this.onV, go, 9); const on = clamp(this.on); if (on < 0.002) { this.put.set(9, 9, 9, 9); if (this.moved) this.turn.turn(); this.moved = false; return; } this.moved = true;
    const b = this.blow(); if (b >= 0) { const w = this.from + (Math.max(this.from, this.most) - this.from) * b; if (dt > 0) this.wV = (w - this.w) / dt; this.w = w; } else { if (this.wV > 0) this.wV *= Math.exp(-dt * 40); [this.w, this.wV] = step(this.w, this.wV, 0, BLOW.home); } const w = clamp(this.w);
    // everything in the frame of his look, without its rise: x right, y up, z back
    root.updateWorldMatrix(true, false); up.parent.updateWorldMatrix(true, false); up.updateWorldMatrix(false, true); FR.setFromAxisAngle(UP, cam.rotation.y); FI.copy(FR).invert(); const eye = cam.position, into = (v) => v.sub(eye).applyQuaternion(FI); GUN.multiplyMatrices(root.matrixWorld, raw.gun).multiply(this.back); const fist0 = into(F0.setFromMatrixPosition(GUN)), dir0 = D0.setFromMatrixColumn(GUN, 2).applyQuaternion(FI).normalize(), tip0 = T0.copy(fist0).addScaledVector(dir0, this.long);
    // ---- where he holds it
    if (!this.slow) { this.slow = fist0.clone(); this.slowB.copy(dir0); } const calm = m.act ? 0 : 1 - Math.exp(-dt / LIVE.slow); this.slow.lerp(fist0, calm); this.slowB.lerp(dir0, calm); const most = m.act ? LIVE.act : LIVE.rest;
    A.subVectors(fist0, this.slow).multiplyScalar(m.act ? LIVE.pull : LIVE.share); let l = A.length(); if (l > 1e-6) A.multiplyScalar((most * Math.tanh(l / most)) / l); N.subVectors(dir0, this.slowB).multiplyScalar(LIVE.turn); l = N.length(); if (l > 1e-6) N.multiplyScalar((LIVE.most * Math.tanh(l / LIVE.most)) / l);
    const quick = LIVE.quick[m.act ? 1 : 0]; for (const k of ['x', 'y', 'z']) { [this.live[k], this.liveV[k]] = step(this.live[k], this.liveV[k], A[k], quick); [this.liveB[k], this.liveBV[k]] = step(this.liveB[k], this.liveBV[k], N[k], quick); }
    const tall = Math.tan((cam.fov * Math.PI) / 360), pitch = cam.rotation.x, wide = tall * cam.aspect, rise = LOOK[0] * pitch + LOOK[1] * Math.sqrt(pitch * pitch + 0.0016);
    turnX(FIST.set(clamp(REST.x * wide * REST.deep, ...REST.side), -clamp(-REST.y * tall * REST.deep, ...REST.down), -REST.deep), rise).add(this.live); turnX(DIR.fromArray(BLADE[m.kind] ?? BLADE.murmillo), rise).add(this.liveB).normalize();
    const stroke = m.act;
    const slash = stroke?.ready && stroke.hit && !m.fork &&
      (stroke.name === 'cutR' || stroke.name === 'cutR2' || stroke.name === 'cutL');
    if (!slash) wind(m, FIST, DIR, rise, on);
    if (!slash || this.stroke !== stroke || (m.t < this.strokeTime && m.speed > 0)) this.age = 0;
    this.stroke = stroke;
    this.strokeTime = m.t;
    this.age += dt;
    TIP.copy(FIST).addScaledVector(DIR, this.long);
    // ---- how it lands: the point stands where the fight has it, on the very same line of sight, but never nearer than `tip`. The blade lies more in the line of the arm
    T1.copy(tip0); turnX(T1, -pitch); { const deep = -T1.z, k = top(deep, BLOW.tip, 0.04) / Math.max(0.05, deep), low = 1 - smooth((Math.abs(T1.y) / Math.max(0.05, deep) / tall - 1) / 0.5); T1.z = -Math.max(0.05, deep) * k; const q = 1 + (Math.min(k, 1.3) - 1) * low; T1.x *= q; T1.y *= q; } turnX(T1, pitch); // what the point does before and after the blow does not count: the weapon goes home on a straight way, whatever stops him
    if (b >= 0) { this.end.copy(T1); this.endB.copy(dir0); D1.copy(dir0); } else { T1.copy(this.end); D1.copy(this.endB); } T1.lerp(tip0, 1 - on); D1.lerp(dir0, 1 - on);
    if (on < 1) DIR.lerp(dir0, 1 - on); TIP.lerp(T1, 1 - on + on * w); N.fromArray(BLOW.from); turnX(N, pitch); DB.subVectors(TIP, N).normalize().lerp(D1, 1 - BLOW.line * on).normalize(); DIR.lerp(DB, w).normalize(); FIST.copy(TIP).addScaledVector(DIR, -this.long);
    // the fist stays in the picture and off the eye, wherever the blade is long enough for that: into the box, back to the length of the blade, and again
    turnX(FIST, -pitch); turnX(TIP, -pitch); for (let n = 0; n < 6; n++) { N.copy(FIST); N.z = -top(-N.z, BOX.deep, 0.03); const d = -N.z; N.y = -top(-N.y, BOX.high * d, 0.03); N.y = top(N.y, -BOX.low * tall * d, 0.03); N.x = top(N.x, BOX.left * d, 0.03); N.x = -top(-N.x, -BOX.right * wide * d, 0.03); FIST.lerp(N, on); DIR.subVectors(TIP, FIST).normalize(); FIST.copy(TIP).addScaledVector(DIR, -this.long); } turnX(FIST, pitch); turnX(TIP, pitch); DIR.subVectors(TIP, FIST).normalize();
    const shoulder = slash ? sweep(m, rise, wide, this.long, on, this.age) : 0;
    // A hit can interrupt the sweep and send the clip straight back to guard.
    const blend = (slash || (!stroke && this.settling)) && this.prevDir.lengthSq() > .5;
    this.settling = !!slash;
    if (blend && FIST.distanceTo(this.prevGrip) > 5 * dt) {
      FIST.sub(this.prevGrip).setLength(5 * dt).add(this.prevGrip);
      this.settling = true;
    }
    this.prevGrip.copy(FIST);
    // ---- the arm to it. The hand keeps its hold: hand and weapon are moved as one piece
    const S = into(P0.setFromMatrixPosition(up.matrixWorld)), E = into(P1.setFromMatrixPosition(low.matrixWorld)), W = into(P2.setFromMatrixPosition(hand.matrixWorld)), u = E.distanceTo(S), f = W.distanceTo(E); hand.getWorldQuaternion(H0).premultiply(FI); low.getWorldQuaternion(L0).premultiply(FI); up.getWorldQuaternion(U0).premultiply(FI); up.parent.getWorldQuaternion(PQ).premultiply(FI);
    const fold = slash && stroke.name === 'cutL' ? Math.max(0, -shoulder) : 0;
    A.fromArray(ARM.shoulder);
    A.y += .09 * fold;
    A.x += shoulder * .075;
    A.z += shoulder * .08;
    A.sub(S).clampLength(0, ARM.most).multiplyScalar(on); const S1 = P3.copy(S).add(A); TURN.setFromUnitVectors(dir0, DIR); const elbow = (n) => { // n: the elbow for this turn of the hand; then the hand rolls about the blade until it lies in the line of the forearm
      const wrist = W1.subVectors(W, fist0).applyQuaternion(TURN).add(FIST); A.subVectors(wrist, S1); let d = A.length(), long = u; const reach = (u + f) * ARM.straight; if (d > reach) { const more = d - reach; S1.addScaledVector(A, Math.min(0.06, more) / d); A.subVectors(wrist, S1); d = A.length(); if (d > reach) long = u + d - reach; } A.divideScalar(d); const x = clamp((long * long - f * f + d * d) / (2 * d), -long, long), h = Math.sqrt(Math.max(0, long * long - x * x));
      N.crossVectors(B1.subVectors(E, S), B2.subVectors(W, E)); B2.crossVectors(N, B1.subVectors(W, S)).negate().normalize(); /* where the clip has his elbow */ N.set(ARM.pole[0] + .40 * shoulder, ARM.pole[1] + .26 * shoulder + .62 * fold, ARM.pole[2] - .88 * fold).normalize().multiplyScalar(on).addScaledVector(B2, 1 - on); N.addScaledVector(A, -N.dot(A)).normalize(); E1.copy(S1).addScaledVector(A, x).addScaledVector(N, h); this.stretch = long / u; void n; return wrist; };
    let wrist = elbow(0); for (let n = 0; n < 2; n++) { B1.subVectors(wrist, E1).normalize(); B1.addScaledVector(DIR, -B1.dot(DIR)); B2.copy(this.along).applyQuaternion(H0).applyQuaternion(TURN); B2.addScaledVector(DIR, -B2.dot(DIR)); const x = B1.length() * B2.length(); if (x > 1e-4) { const a = Math.atan2(N.crossVectors(B2, B1).dot(DIR), B1.dot(B2)) * on * (1 - 0.3 * w) * clamp(x / 0.2); TURN.premultiply(Q1.setFromAxisAngle(DIR, clamp(a, -1.6, 1.6))); } wrist = elbow(n + 1); }
    // Carry the previous wrist around with the blade. Near a straight arm
    // the forearm projection can reverse, asking for half a turn in one frame.
    if (blend) {
      B1.copy(this.prevRoll).applyQuaternion(Q1.setFromUnitVectors(this.prevDir, DIR));
      B2.subVectors(wrist, FIST);
      B2.addScaledVector(DIR, -B2.dot(DIR)).normalize();
      const roll = Math.atan2(N.crossVectors(B2, B1).dot(DIR), B2.dot(B1));
      const limit = 9 * dt;
      if (Math.abs(roll) > limit) {
        TURN.premultiply(Q1.setFromAxisAngle(DIR, roll - Math.sign(roll) * limit));
        wrist = elbow(3);
        this.settling = true;
      }
    }
    this.prevDir.copy(DIR);
    this.prevRoll.subVectors(wrist, FIST);
    this.prevRoll.addScaledVector(DIR, -this.prevRoll.dot(DIR)).normalize();
    // Keep the grip rigid. Swing the knuckles into line with the forearm,
    // then pronate the whole grip about that line as the elbow opens.
    if (slash && stroke.name === 'cutL') {
      const t = m.t - stroke.hit;
      const weight = on * smooth(Math.min(m.t / stroke.ready, this.age / .12)) * (1 - smooth((t - .12) / .18));
      const fore = B1.subVectors(wrist, E1).normalize();
      const palm = B2.copy(this.along).applyQuaternion(H0).applyQuaternion(TURN);
      Q1.setFromUnitVectors(palm, fore);
      const blade = A.copy(DIR).applyQuaternion(Q1);
      blade.addScaledVector(fore, -blade.dot(fore)).normalize();
      const axis = N.crossVectors(fore, UP).normalize();
      const roll = .62 - 2.14 * smooth((t + .155) / .17) + 2.04 * smooth(t / .215);
      const out = B2.crossVectors(axis, fore).applyAxisAngle(fore, roll);
      const spin = Math.atan2(axis.crossVectors(blade, out).dot(fore), blade.dot(out));
      Q1.premultiply(Q2.setFromAxisAngle(fore, spin));
      const flex = .18 - .14 * smooth((t + .2) / .075) + .55 * smooth((t + .125) / .125) - .36 * smooth(t / .16);
      Q1.premultiply(Q2.setFromAxisAngle(axis.crossVectors(out, fore).normalize(), flex));
      Q2.identity().slerp(Q1, weight);
      // Steer toward the simulated tip near contact, rotating about
      // the wrist so the hand and weapon remain a rigid grip.
      const contact = weight * (1 - smooth(Math.abs(t) / .078));
      if (contact > 0) {
        const toPoint = A.subVectors(FIST, wrist).addScaledVector(DIR, this.long).normalize();
        Q1.setFromUnitVectors(N.copy(toPoint).applyQuaternion(Q2), toPoint);
        Q2.premultiply(CONTACT.identity().rotateTowards(Q1, .235).slerp(IDENTITY, 1 - contact));
      }
      TURN.premultiply(Q2);
      FIST.sub(wrist).applyQuaternion(Q2).add(wrist);
    }
    U0.premultiply(Q1.setFromUnitVectors(B1.subVectors(E, S).normalize(), B2.subVectors(E1, S1).normalize())); Q2.copy(L0); L0.premultiply(Q1); B1.subVectors(W, E).normalize().applyQuaternion(Q1); L0.premultiply(Q1.setFromUnitVectors(B1, B2.subVectors(wrist, E1).normalize())); H0.premultiply(TURN);
    // Bound the change relative to the moving forearm. Keep the last grip
    // through early recoil so cancelling a clip cannot snap back to guard.
    const returning = slash && stroke.name === 'cutL';
    if (this.returning && (returning || !stroke)) {
      const local = Q1.copy(L0).invert().multiply(H0);
      const step = (returning ? 20 : 11) * dt;
      this.returning = local.angleTo(this.lastHand) > step;
      if (this.returning) {
        const limited = Q2.copy(L0).multiply(this.lastHand.rotateTowards(local, step));
        const delta = Q1.copy(H0).invert().premultiply(limited);
        TURN.premultiply(delta);
        H0.copy(limited);
        FIST.sub(wrist).applyQuaternion(delta).add(wrist);
      }
    } else this.returning = false;
    this.returning ||= returning;
    PQ.invert(); up.quaternion.copy(PQ).multiply(U0); low.quaternion.copy(Q1.copy(U0).invert()).multiply(L0); hand.quaternion.copy(Q1.copy(L0).invert()).multiply(H0); A.subVectors(S1, S).applyQuaternion(PQ); up.position.add(A); low.position.multiplyScalar(this.stretch); this.put.copy(up.quaternion);
    if (this.returning) this.lastHand.copy(hand.quaternion);
    this.turn.turn(); up.updateMatrix(); up.updateWorldMatrix(false, true);
    // the weapon: by the same turn about the fist
    A.copy(fist0).applyQuaternion(FR).add(eye); B1.copy(FIST).applyQuaternion(FR).add(eye); Q1.copy(FR).multiply(TURN).multiply(FI); M1.makeRotationFromQuaternion(Q1).setPosition(B1).multiply(M2.makeTranslation(-A.x, -A.y, -A.z)); M2.copy(root.matrixWorld).invert(); hold.o.matrix.multiplyMatrices(M2, M1).multiply(root.matrixWorld).multiply(raw.gun); hold.o.matrixWorldNeedsUpdate = true;
  }
}
const IDENTITY = Q(), CONTACT = Q(), UP = new THREE.Vector3(0, 1, 0), [F0, D0, T0, A, N, FIST, DIR, TIP, DB, T1, D1, P0, P1, P2, P3, W1, E1, B1, B2] = Array.from({ length: 19 }, V), [FR, FI, H0, L0, U0, PQ, TURN, Q1, Q2] = Array.from({ length: 9 }, Q), [GUN, M1, M2] = Array.from({ length: 3 }, () => new THREE.Matrix4());
