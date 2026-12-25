// What a man with a shield sees of it past his own helmet: for his eye only. The fight holds the board so close to his breast that its rim passes beside his cheek, half behind the edge of the picture.
// Here, after the figure has been posed and before the picture is taken, board, fist and arm are brought to a place where he sees them well. Hit tests, balance and the other man know nothing of it (docs/HERO.md).
// The place is given in the frame of his eye: x to his left, y up, z along his look on the level. Of the true movement of the board a share is kept, so that a blow against it is felt.
import * as THREE from 'three/webgpu';
import { clamp, wrap } from '../arena_man.js';

const { max, min, sin, cos, tan, PI } = Math, D = PI / 180;
// S  middle of the upper rim in metres, then turned to his left, head of the board leant forward, left side raised, degrees. rest: in guard. cover: while he covers himself. side: how far the board goes to where he looks, metres
const HOLD = {
  big: { rest: [0.37, 0, 0.44, 10, 7, -2], cover: [0.17, -0.14, 0.44, 0, 5, 0], side: 0.1 },
  small: { rest: [0.34, 0, 0.45, 12, 9, -3], cover: [0.16, -0.125, 0.45, 2, 5, 0], side: 0.16 },
};
const RIM = [0.11, 0.56];                 // S  tangent of the angle below his look at which the rim stands in guard: a fixed part and a share of half the view. So it is a like piece of the picture at every width of view
// Counterbalance with the other arm. The scutum rises into a cover
// briefly, then settles low enough to see the opponent over the rim.
const ease = t => (t = clamp(t), t*t*(3-2*t));
function brace(g, me, half) {
  const { man:m, move, line, cover, knock } = me;
  const blocking = cover * (1-ease((me.coverT-.075)/.16));
  // Lead with the high corner, push the boss out, then look back
  // over the rim. Keep a standing cover below the player's focus.
  g[0] -= .045*blocking;
  g[1] += half*(.07*cover + .26*blocking);
  g[5] -= 6*cover + 16*blocking;
  g[4] += 9*blocking;
  g[2] += .04*cover - .085*blocking;
  const hit = me.guardHit;
  // In a late guard the sword comes across the face. Lead with the
  // other corner of the board and leave a channel for the right fist.
  const cross = m.bladeWard ? cover : hit?.blade ? 1-ease(hit.age/.19) : 0;
  g[0] += .092*cross;
  g[1] -= .13*half*cross;
  g[2] += .077*cross;
  g[4] -= 6*cross;
  g[5] += 14*cross;
  if (hit && !hit.blade && hit.age<.32) {
    // Roll the rim away on a parry. Under a settled block the rim
    // buckles at the point of contact and springs back against the grip.
    const t = hit.age/(hit.turned ? .23 : .32);
    const pulse = Math.sin(Math.PI*clamp(t))*(1-.5*t)*hit.force;
    g[2] += (hit.turned ? .063 : -.071)*pulse;
    g[3] += hit.side*(hit.turned ? 22 : -8)*pulse;
    g[4] -= hit.high*12*pulse;
    g[5] += hit.side*(hit.turned ? 10 : -5)*pulse;
  }
  if (knock) {
    // The impact has a side and a height. Absorb it against the body,
    // tip the rim and let the existing board spring take up the return.
    const give = 1-ease(knock.t/Math.max(.09,knock.out));
    g[0] += clamp(knock.x,-.14,.14)*give;
    g[1] += half*(.065 + clamp(knock.y,-.11,.11))*give;
    g[2] -= .09*give;
    g[5] += clamp(knock.x*95,-15,15)*give;
    g[4] += clamp(knock.tip*18,-9,9)*give;
  }
  if (!move && me.order.guardLine==='cutL') {
    g[0] += .11*(1-cover);
    g[1] -= .055*half*(1-cover);
  }
  if (!move?.hit || me.behind || m.act!==move) return;
  if (line==='bash') {
    // Gather in, drive the boss through, turn the rim as it recoils.
    const p = m.t/move.hit;
    const gather = ease(p/.35)*(1-ease((p-.35)/.42));
    const punch = ease((p-.29)/.53)*(1-ease((p-.91)/.39));
    g[0] -= .10*gather+.25*punch;
    g[1] += half*(.13*gather+.35*punch);
    g[2] += -.095*gather+.215*punch;
    g[3] += 12*gather-19*punch;
    g[4] += -10*gather+12*punch;
    g[5] -= 17*gather+13*punch;
    return;
  }
  const draw = ease(m.t/me.top);
  const drive = ease((m.t-me.top)/(move.hit-me.top));
  const away = 1-ease((m.t-move.hit-.045)/.17);
  const backhand = line==='cutL', across = line==='cutR' || line==='cutD';
  const wind = draw*(1-drive)*(backhand ? 0 : 1);
  const clear = backhand ? draw*away : drive*away;
  // Open the left shoulder a little ahead of the cut. In a thrust
  // keep the rim high until the elbow starts to come home.
  const open = Math.sin(PI*drive)*away;
  g[0] += -.04*wind + (across || backhand ? .21 : .12)*clear;
  g[1] += half*((line==='cutU' ? .10 : .065)*wind - (across || backhand ? .14 : .075)*clear);
  g[1] += half*(line==='thrust' ? .052 : -.036)*open;
  g[2] += .06*wind - .075*clear - .035*open;
  g[3] += (across || backhand ? 24 : 11)*clear;
  g[5] += -9*wind+13*clear+(backhand ? -6 : 8)*open;
}
const LOOK = { down: [0.1, 0.11], up: [0.8, 0.85] }; // S  for each radian that he looks down: metres to his left and down, so that he sees what he strikes at; up: share by which the board follows a look upwards, in guard and while he covers himself
const ASIDE = { big: [0.8, -0.36, 0.02, 74, 4, -18], small: [0.74, -0.38, 0.08, 68, 4, -16] }; // S  where the board goes when he bends his head to look at himself: aside to his left, or it hides his legs. Not while he covers himself or strikes
const QUICK = { up: 26, down: 17, on: 7 }; // S  how quickly the board comes and goes, and how quickly this whole correction does when the fight begins or ends
const LIVE = { share: 0.35, most: 0.045, turn: 0.4, tip: 0.1, slow: 0.14 }; // S  share of the true movement that is kept, metres at most; of the turning, radians at most; seconds after which a change is no movement any more
const CARRIED = [0.6, 0.72];                // S  seconds over which the height of the carried board is averaged, share of its bobbing that the arm takes up
const TIGHT = [0.85, 0.34];               // S  breast to breast: share of what the arm gives way in the fight, metres before the eye at least
const YIELD = [0.12, 30, 9];                // S  metres by which the board goes back before the other man's point, which in the fight meets it nearer to his breast; how quickly it goes and comes again
const SHOULDER = 0.24;                     // S  metres by which the shoulder, which he does not see, may follow an arm that is too short: in a thrust his left shoulder goes far back
const FREE = [0.36, 0.28];                   // S  metres that the axis of his left upper arm keeps from his eye, and how far the shoulder gives way at most: in a blow it comes up beside his chin
const LEGS = [['thigh', 0.6, 0.095], ['thigh', 1, 0.095], ['calf', 0.35, 0.09], ['calf', 0.75, 0.08]], SOFT = 0.03; // S  places on both legs, share of the bone and half thickness with greave, metres. Where one would stand in the board, its foot swings out about the rim, which stays where he sees it
const N = 6, V = Array.from({ length: 9 }, () => new THREE.Vector3()), Q = Array.from({ length: 7 }, () => new THREE.Quaternion()), M = Array.from({ length: 5 }, () => new THREE.Matrix4()), E = new THREE.Euler(0, 0, 0, 'YXZ'), BOSS = 0.055, ONE = new THREE.Vector3(1, 1, 1), HELD = { l: true, r: true };

export class OwnShield {
  constructor(hero) {
    const h = hero.hold.shield, b = hero.b.B; Object.assign(this, { hero, piece: h.o, local: h.local, back: h.local.clone().invert(), top: h.box.max.y, front: h.box.max.z, how: h.box.max.y > 0.4 ? HOLD.big : HOLD.small, aside: h.box.max.y > 0.4 ? ASIDE.big : ASIDE.small, on: 0, onV: 0, ready: false, at: new Float64Array(N), v: new Float64Array(N), goal: new Float64Array(N), slow: new Float64Array(5), live: new Float64Array(5), gone: 0, goneV: 0 }); this.tip = [0, 0, 0];
    this.legs = ['l', 'r'].flatMap((q) => LEGS.map(([n, k, r]) => ({ a: b[`${n}_${q}`], b: b[n === 'thigh' ? `calf_${q}` : `foot_${q}`], k, r }))); this.plate = hero.man.body.plate; this.arm = [b.upperarm_l, b.lowerarm_l, b.hand_l]; this.kept = { m: new THREE.Matrix4(), put: new THREE.Matrix4(), q: this.arm.map(() => new THREE.Quaternion()), p: new THREE.Vector3(), set: false };
  }
  // where he would like to see it now
  want(view, me) {
    const g = this.goal, net = me.caught ? 1 : 0, { rest, cover, side } = this.how, c = me.cover, half = tan(clamp(view.fov, 50, 110) * D * 0.5), pitch = view.pitch, dip = clamp(-pitch, 0, 0.9), bash = me.line === 'bash' && me.state === 'drive', blow = me.line !== 'bash' && me.attacking ? 1 : me.state === 'back' ? 0.8 : 0;
    for (let i = 0; i < N; i++) g[i] = rest[i]; g[1] = -g[2] * (RIM[0] + RIM[1] * half); g[1] -= LOOK.down[1] * dip; g[0] += LOOK.down[0] * dip; g[1] -= 0.04 * me.sag + 0.05 * net; g[0] += 0.04 * net;
    { const k = view.look.dive * (1 - blow) * (bash ? 0 : 1); for (let i = 0; i < N; i++) g[i] += (this.aside[i] - g[i]) * k; }
    for (let i = 0; i < N; i++) g[i] += (cover[i] - g[i]) * c; const s = clamp(me.order.side, -1, 1); g[0] += s * side * (0.3 + 0.7 * c); g[3] += s * 9 * c; if (pitch < 0) g[1] -= 0.3 * min(-pitch, 0.5) * c; // a low cover for a low look
    brace(g, me, half);
    const weight = view.weight;
    if (weight) {
      const loose = (1-c)*(1-(this.hero.man.cross ?? 0));
      g[0] -= .031*weight.side*loose;
      g[1] += half*loose*(.023*weight.lift - .046*weight.tired +
        .009*weight.heave + .024*weight.tension);
      g[3] -= 4*weight.side*loose;
      g[5] += loose*(5*weight.tired - 4*weight.tension);
    }
    const give = view.ctx.fight?.given?.[0] ?? 0; if (give > 0) g[2] = max(min(g[2], TIGHT[1]), g[2] - TIGHT[0] * give); return g;
  }
  // when the correction holds: from the moment he takes his guard until the bout is over for him
  holds(me, bout) { const m = me.man; return !me.gaveUp && m.modeL === 1 && (m.base === m.kit.guard || !!me.caught || !!me.bad || !!me.move) && !(/appeal|verdict|end|over/.test(bout?.state ?? '') && bout.stage !== 'order'); }
  undo() { const k = this.kept; if (!k.set) return; k.set = false; if (!this.piece.matrix.equals(k.put)) return; /* he has been posed anew since */ this.piece.matrix.copy(k.m); this.arm.forEach((b, i) => b.quaternion.copy(k.q[i])); this.arm[0].position.copy(k.p); }
  update(view, dt) {
    this.undo(); const { hero, piece } = this, me = view.ctx.fight?.me; if (!view.on || !me || me.man !== hero.man || hero.man.modeL !== 1) { this.on = this.onV = 0; this.ready = false; return; }
    const root = hero.root, cam = view.camera.position, R = M[0]; root.updateWorldMatrix(true, true);
    // the board as the fight has it, in the frame of his eye
    const eye = M[1].makeRotationY(view.yaw + PI).setPosition(cam), inv = M[2].copy(eye).invert(); R.multiplyMatrices(root.matrixWorld, piece.matrix).multiply(this.back); const was = V[0], wasQ = Q[0]; R.premultiply(inv).decompose(was, wasQ, V[1]);
    const n = V[1].set(0, 0, 1).applyQuaternion(wasQ), L = this.live, S = this.slow, now = [was.x, was.y, was.z, n.x, n.y]; for (let i = 0; i < 5; i++) { if (!this.ready) S[i] = now[i]; else S[i] += (now[i] - S[i]) * (1 - Math.exp(-dt / LIVE.slow)); L[i] = now[i] - S[i]; }
    // On the way in he carries it on a loose arm, which takes up most of what the hips do; without this the rim leaps with every step.
    { const { on: way, beat } = view.ctx.intro ?? {}, walks = way && (beat === 'walk' || beat === 'sand'); if (!this.ready) this.mean = was.y;
      this.loose = (this.loose ?? 0) + ((walks ? 1 : 0) - (this.loose ?? 0)) * (1 - Math.exp(-dt * 5)); this.mean += (was.y - this.mean) * (1 - Math.exp(-dt / CARRIED[0])); was.y -= CARRIED[1] * this.loose * (was.y - this.mean); }
    const g = this.want(view, me), { at, v } = this; if (!this.ready) { this.ready = true; at.set(g); v.fill(0); this.on = this.holds(me, view.ctx.fight.bout) ? 1 : 0; this.onV = 0; }
    const to = this.holds(me, view.ctx.fight.bout) ? 1 : 0, w = me.knock || me.coverT < .14 || me.attacking ? 33 : g[1] > at[1] + 0.01 ? QUICK.up : QUICK.down; for (let k = max(1, Math.ceil(dt / 0.01)), h = dt / k; k > 0; k--) { for (let i = 0; i < N; i++) { v[i] += (w * w * (g[i] - at[i]) - 2 * w * v[i]) * h; at[i] += v[i] * h; } const q = QUICK.on; this.onV += (q * q * (to - this.on) - 2 * q * this.onV) * h; this.on += this.onV * h; }
    const on = clamp(this.on); if (on < 1e-3) { if (this.loose > 1e-3) this.put(M[3].compose(was, wasQ, ONE).premultiply(eye), R.premultiply(eye), cam); return; }
    const soft = (x, share, most) => most * Math.tanh((x * share) / most), lag = clamp(wrap(hero.man.yaw - view.yaw - PI) * 0.25, -0.1, 0.1); // the body comes after the look by a little
    // Keep the high-frequency edge vibration out of the slower carry spring.
    const hit=me.guardHit, mass=me.kind.shieldWeight;
    const ring=hit?.board && hit.age<.33 ? sin(hit.age*(64-4*mass))*Math.exp(-12*hit.age)*hit.force*D*(hit.turned?1.6:3) : 0;
    E.set(at[4]*D-soft(L[4], LIVE.turn, LIVE.tip)-(hit?.high||0)*ring,
      at[3]*D+soft(L[3], LIVE.turn, LIVE.tip)+(hit?.offset||0)*ring, at[5]*D); const q = Q[1].setFromEuler(E), p = V[2].set(0, -this.top, -this.front).applyQuaternion(q); p.x += at[0] + soft(L[0], LIVE.share, LIVE.most); p.y += at[1] + clamp(view.pitch, 0, 0.6) * at[2] * (LOOK.up[0] + (LOOK.up[1] - LOOK.up[0]) * me.cover) + soft(L[1], LIVE.share, LIVE.most); p.z += at[2] + soft(L[2], LIVE.share, LIVE.most);
    { const c = cos(lag), s = sin(lag), x = p.x * c + p.z * s; p.z = p.z * c - p.x * s; p.x = x; q.premultiply(Q[2].setFromAxisAngle(V[3].set(0, 1, 0), lag)); }
    { const w = this.point(me.foe?.man, p, q, inv) * (1 - 0.65 * me.cover), k = w > this.gone ? YIELD[1] : YIELD[2]; for (let n = max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { this.goneV += (k * k * (w - this.gone) - 2 * k * this.goneV) * h; this.gone += this.goneV * h; } const z = at[2], gone = min(this.gone, max(0, z - TIGHT[1])), y = V[4].set(0, this.top, this.front).applyQuaternion(q).y + p.y; p.z -= gone; p.y -= y * (gone / z); } // nearer, but its rim stays where he sees it
    this.clear(p, q, inv); p.lerp(was, 1 - on); q.slerp(wasQ, 1 - on); this.put(M[3].compose(p, q, ONE).premultiply(eye), R.premultiply(eye), cam);
  }
  // how far the weapon of the other man stands behind the face of the board
  point(foe, p, q, inv) {
    if (!foe?.modeR || !foe.gear?.weapon) return 0; const { front, sag, hw, hh } = this.plate, iq = Q[3].copy(q).invert(), d = foe.toDir(foe.axisNow(this.tip), this.tip); let deep = 0;
    for (let i = 0; i < 6; i++) { const x = V[4].set(foe.tip[0] - d[0] * i * 0.08, foe.tip[1] - d[1] * i * 0.08, foe.tip[2] - d[2] * i * 0.08).applyMatrix4(inv).sub(p).applyQuaternion(iq), u = x.x / hw, w = clamp((1.05 - Math.abs(u)) / 0.15) * clamp((hh + 0.02 - Math.abs(x.y - (this.top - hh))) / 0.06), e = front + BOSS - sag * u * u - x.z; deep = max(deep, w * clamp(e + 0.02, 0, YIELD[0]) * clamp((0.45 - e) / 0.1)); } return deep;
  }
  // the foot of the board swings out before his knees. All of it is a smooth function of the pose, so nothing jumps
  clear(p, q, inv) {
    const { front, back, sag, hw } = this.plate, iq = Q[3].copy(q).invert(); let turn = 0; for (const { a, b, k, r } of this.legs) {
      const x = V[4].setFromMatrixPosition(a.matrixWorld).lerp(V[5].setFromMatrixPosition(b.matrixWorld), k).applyMatrix4(inv).sub(p).applyQuaternion(iq), u = x.x / hw, side = clamp((1.15 - Math.abs(u)) / 0.15) * clamp((x.y + this.top + 0.08) / 0.06), e = x.z - BOSS - front + back + sag * min(1, u * u) + r; if (side > 0 && e > -SOFT) turn = max(turn, (side * (e < SOFT ? (e + SOFT) ** 2 / (4 * SOFT) : e)) / max(0.3, this.top - x.y)); }
    if (turn < 1e-4) return; turn = 0.45 * Math.tanh(turn / 0.45); const rim = V[4].set(0, this.top, this.front).applyQuaternion(q).add(p); q.multiply(Q[3].setFromAxisAngle(V[5].set(1, 0, 0), -turn)); p.set(0, -this.top, -this.front).applyQuaternion(q).add(rim);
  }
  // board to its new place in the world, the hand with it, and the arm after the hand
  put(to, from, eye) {
    const { piece, arm, kept, hero } = this, [up, low, hand] = arm; kept.m.copy(piece.matrix); arm.forEach((b, i) => kept.q[i].copy(b.quaternion)); kept.p.copy(up.position);
    const go = M[4].copy(from).invert().premultiply(to), root = hero.root, S = V[3].setFromMatrixPosition(up.matrixWorld), J = V[4].setFromMatrixPosition(low.matrixWorld), W = V[5].setFromMatrixPosition(hand.matrixWorld), G = V[6].copy(W).applyMatrix4(go), a = S.distanceTo(J), b = J.distanceTo(W), hq = hand.getWorldQuaternion(Q[2]).premultiply(Q[3].setFromRotationMatrix(go)), uq = up.getWorldQuaternion(Q[4]), lq = low.getWorldQuaternion(Q[5]), pq = up.parent.getWorldQuaternion(Q[6]);
    { const x = V[7].copy(S).lerp(G, 0.5).addScaledVector(V[0].set(0, -1, 0), 0.1), t = V[1].subVectors(x, S), k = clamp(V[2].subVectors(eye, S).dot(t) / t.lengthSq()), n = V[2].copy(S).addScaledVector(t, k).sub(eye), m = n.length(), e = clamp((FREE[0] - m) / FREE[0]); // smooth: nothing at the edge, more the nearer
      if (e > 0) { n.y -= 0.12; n.normalize().multiplyScalar(min(FREE[1], (FREE[0] - m) * (1 + 0.6 * e))); S.add(n); J.add(n); up.position.add(n.applyQuaternion(Q[3].copy(pq).invert())); up.updateWorldMatrix(false, true); } }
    const d = V[7].subVectors(G, S), l = d.length(), far = l - 0.985 * (a + b); if (far > 0) { const k = min(far, SHOULDER) / l; V[8].copy(d).multiplyScalar(k); S.add(V[8]); up.position.add(V[8].applyQuaternion(Q[3].copy(pq).invert())); d.subVectors(G, S); }
    { const gone = d.length() - 0.998 * (a + b); if (gone > 0) { V[8].copy(d).setLength(gone); G.sub(V[8]); d.sub(V[8]); to.elements[12] -= V[8].x; to.elements[13] -= V[8].y; to.elements[14] -= V[8].z; } } // and what is still missing the board comes nearer: it never leaves his fist
    piece.matrix.copy(M[2].copy(root.matrixWorld).invert()).multiply(to).multiply(this.local); piece.matrixWorldNeedsUpdate = true;
    // the elbow stays on the side where it was
    const r = min(d.length(), 0.998 * (a + b)); d.normalize(); const x = (a * a - b * b + r * r) / (2 * r), h = Math.sqrt(max(0, a * a - x * x)), pole = V[8].subVectors(J, V[0].setFromMatrixPosition(up.matrixWorld)).add(V[0].set(0, -0.12, 0)); pole.addScaledVector(d, -pole.dot(d)).normalize(); const K = V[0].copy(S).addScaledVector(d, x).addScaledVector(pole, h);
    const ua = V[1].setFromMatrixPosition(up.matrixWorld).sub(J).negate().normalize(), la = V[2].subVectors(W, J).normalize(); uq.premultiply(Q[3].setFromUnitVectors(ua, V[7].subVectors(K, S).normalize())); lq.premultiply(Q[3].setFromUnitVectors(la, V[7].subVectors(G, K).normalize()));
    up.quaternion.copy(pq.invert()).multiply(uq); low.quaternion.copy(uq.invert()).multiply(lq); hand.quaternion.copy(lq.invert()).multiply(hq); hero.b.twist(HELD); kept.put.copy(piece.matrix); kept.set = true;
  }
}
export const ownShield = (hero) => (hero.hold.shield && /murmillo|thraex|secutor/.test(hero.kind) ? new OwnShield(hero) : null);
