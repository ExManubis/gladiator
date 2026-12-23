// The player's eyes: a camera in the body of his own figure, and what he sees of his helmet.
// The look comes straight from the hand on the mouse. Of the movement of his head only a filtered share reaches the camera, and none of its turning.
import * as THREE from 'three/webgpu';
import { CLOSE, MOVING } from '../shadows.js';
import { clamp, BONE } from '../arena_man.js';

const SHADOW_ONLY = 5;                      // layer that only the camera of the moving shadows sees: his own head and helmet
const EYE = [0, 0.08, 0.075];                // S  from the joint of the head to between the eyes, metres (measured on the bodies; m.head is 0.09 above the joint)
const SHARE = { flat: 0.92, up: 0.5, slow: 0.45, soft: 0.026 }; // S  share of quick movements of the head that is kept, the seconds over which slow ones follow, the last smoothing in seconds (a spring in the world, so that the speed of the eye never jumps, not even when a blow stops the man)
const SPRING = 190, DAMP = 21, SPREAD = 0.03; // of the short kicks; seconds over which a kick arrives: a blow at once would be a jerk of one picture
const NEAR = 0.045;
export const PITCH = [-1.05, 0.9];          // how far down and up he can look, radians
const CLEAR = [0.09, 0.08];                 // S  metres by which his head goes to the left and up while his arm goes forward, so that he sees past his own sleeve
const PAST = [0.02, 0.015], NONE = [0, 0];    // S  metres by which the net man holds his face forward and to the right, past the guard on his left shoulder
const NECK = 0.12;                          // S  metres by which the eyes come forward when he looks down

// Skin without head and neck for the picture, head and neck only for the shadow: two lists of triangles over the same points.
function split(hero) {
  const { b } = hero; if (b.apart) return b.apart; const { H, body } = b, bone = H.get('bone'), share = H.get('share'), idx = H.get('index'), top = new Set(H.bones.map((n, i) => (/^(neck|head|jaw|eye)/.test(n) ? i : -1)).filter((i) => i >= 0)), n = share.length / 4, high = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) if (top.has(bone[i * 4 + k])) s += share[i * 4 + k]; high[i] = s > 110 ? 1 : 0; }
  const lists = [[], []]; for (let f = 0; f < idx.length; f += 3) lists[high[idx[f]] && high[idx[f + 1]] && high[idx[f + 2]] ? 1 : 0].push(idx[f], idx[f + 1], idx[f + 2]);
  const parts = lists.map((l) => { const g = new THREE.BufferGeometry(); for (const k in body.geometry.attributes) g.setAttribute(k, body.geometry.attributes[k]); g.morphAttributes = body.geometry.morphAttributes; g.morphTargetsRelative = true; g.setIndex(new THREE.BufferAttribute(new idx.constructor(l), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); return g; });
  const head = new THREE.SkinnedMesh(parts[1], body.material); head.bind(b.skeleton, new THREE.Matrix4()); head.name = 'own head, shadow only'; head.frustumCulled = false; head.castShadow = true; head.layers.set(SHADOW_ONLY); head.visible = false; b.root.add(head); head.updateMorphTargets(); return (b.apart = { whole: body.geometry, trunk: parts[0], head });
}

export class View {
  constructor(ctx, hero) {
    Object.assign(this, { ctx, hero, man: hero.man, camera: ctx.camera, yaw: 0, pitch: 0, fov: 86, eye: new THREE.Vector3(), slow: null, at: [0, 0, 0], goal: [0, 0, 0], set: false, push3: [0, 0, 0], pushV: [0, 0, 0], kickP: new Float64Array(6), kickV: new Float64Array(6), kickA: new Float64Array(6), rate: [0, 0, 0], roll: 0, zoom: 0, blow: 0, blowV: 0, phase: 0, on: false }); this.was = { near: this.camera.near, fov: this.camera.fov };
  }
  // how far his head has leaned past his arm, 0..1: starts and ends softly, q is how quickly
  lean(to, q, dt) { for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { this.blowV += (q * q * (to - this.blow) - 2 * q * this.blowV) * h; this.blow += this.blowV * h; } }
  // hides his own head in the picture and leaves it in his shadow
  inside(on) {
    if (on === this.on) return; this.on = on; const { hero, ctx } = this, { b, nodes } = hero, p = split(hero); hero.inside(on); b.body.geometry = on ? p.trunk : p.whole; p.head.visible = on;
    const shade = ctx.sun?.shadow?.shadowNode?.nodes?.[2]?.shadow; if (on) shade?.camera.layers.enable(SHADOW_ONLY);
    const set = (m, layer) => { m.layers.set(layer); if (b.body.layers.isEnabled(CLOSE)) m.layers.enable(CLOSE); }; set(p.head, SHADOW_ONLY); // the sharp shadows before him have a layer of their own: without it the helmet lost the half of its shadow that fell there
    for (const k of ['helmet', 'crest']) if (nodes[k]) { nodes[k].visible = on ? !!shade : true; nodes[k].traverse((m) => set(m, on ? SHADOW_ONLY : MOVING)); }
    if (on) { this.slow = null; this.set = false; this.camera.near = NEAR; } else { this.camera.near = this.was.near; this.camera.fov = this.fov - 6; /* as setFov in main.js */ this.camera.updateProjectionMatrix(); }
  }
  // a short push of the head. right, up, forward in metres a second in his own frame; k: strength, 1 is a strong blow
  kick(right, up, forward, k = 1) { const v = this.kickA; v[0] += right * 0.8 * k; v[1] += up * 0.6 * k; v[2] += forward * 1.1 * k; v[3] += (-forward * 0.55 + up * 0.35) * k; v[4] += -right * 0.45 * k; v[5] += -right * 0.7 * k; }
  // the same, from a direction in the world
  push(x, y, z, k = 1) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.kick(x * c - z * s, y, -x * s - z * c, k); }
  update(dt, feel = null) { // feel: { kick, shake } of feel.js, what a blow does to his look
    const m = this.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw), dx = m.head[0] - m.x, dz = m.head[2] - m.z, L = [dx * c - dz * s, m.head[1] - 0.09 - m.y, dx * s + dz * c], cam = this.camera; // his head in his own frame, x to his left
    if (!this.slow) { this.slow = [...L]; } const a = 1 - Math.exp(-dt / SHARE.slow), low = 1 - Math.exp(-dt / 0.16); for (let i = 0; i < 3; i++) this.slow[i] += (L[i] - this.slow[i]) * (i === 1 && Math.abs(L[1] - this.slow[1]) > 0.18 ? low : a);
    const p = this.at, w = this.goal, V = this.rate; for (let i = 0; i < 3; i++) w[i] = this.slow[i] + (L[i] - this.slow[i]) * (i === 1 ? SHARE.up : SHARE.flat);
    { const x = w[0] * c + w[2] * s, z = w[2] * c - w[0] * s; w[0] = m.x + x; w[1] += m.y; w[2] = m.z + z; } if (!this.set || Math.hypot(w[0] - p[0], w[2] - p[2]) > 0.6) { this.set = true; for (let i = 0; i < 3; i++) { p[i] = w[i]; V[i] = 0; } }
    for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { { const q = 1 / SHARE.soft; for (let i = 0; i < 3; i++) V[i] += (q * q * (w[i] - p[i]) - 2 * q * V[i]) * h; for (let i = 0; i < 3; i++) p[i] += V[i] * h; } for (let i = 0; i < 6; i++) { const come = this.kickA[i] * (1 - Math.exp(-h / SPREAD)); this.kickA[i] -= come; this.kickV[i] += come + (-SPRING * this.kickP[i] - DAMP * this.kickV[i]) * h; this.kickP[i] = clamp(this.kickP[i] + this.kickV[i] * h, -0.14, 0.14); } }
    const k = this.kickP, f = m.fatigue, br = Math.sin(m.breath), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), side = m.vx * cy - m.vz * sy, dive = Math.max(0, -this.pitch) / 1.05; this.roll += (clamp(-side * 0.013, -0.022, 0.022) - this.roll) * (1 - Math.exp(-dt * 7)); // leans a little into a sideways step
    const past = m.mine ? PAST : NONE, ahead = EYE[2] + NECK * dive + k[2] + past[0], right = k[0] - CLEAR[0] * this.blow + past[1]; // ahead: along the look, on the level
    cam.position.set(p[0] - sy * ahead + cy * right, p[1] + EYE[1] - 0.045 * dive + k[1] + CLEAR[1] * this.blow + br * (0.0012 + 0.005 * f), p[2] - cy * ahead - sy * right); this.clearOfArm(cam.position, dt); this.eye.copy(cam.position);
    this.phase += dt; const q = feel?.kick, z = (feel?.shake ?? 0) * 0.007, T = this.phase; cam.rotation.set(this.pitch + k[3] + br * (0.0006 + 0.005 * f) + (q?.y ?? 0) * 0.6 + z * Math.sin(T * 71), this.yaw + k[4] - (q?.x ?? 0) * 0.6 + z * Math.sin(T * 59 + 1), this.roll + k[5] - (q?.roll ?? 0) * 0.6); const fov = this.fov * (1 - 0.05 * this.zoom); if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== NEAR) { cam.fov = fov; cam.near = NEAR; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  // The eye keeps clear of his own right arm, which passes close to the face in some blows, and when he looks down of the shoulder that a man without a shield before him turns forward: it filled a third of the picture.
  clearOfArm(e, dt) { const m = this.man, q = this.push3, x0 = e.x, y0 = e.y, z0 = e.z, dive = m.kind === 'retiarius' ? clamp(-this.pitch / 0.9) : 0; for (let i = m.modeR ? 0 : 2; i < (dive ? 3 : 2); i++) { const [a, b, r0] = ARM[i], r = i === 2 ? r0 * dive : r0; m.world(BONE[a], null, A); m.world(BONE[b], null, B); const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], t = clamp(((e.x - A[0]) * x + (e.y - A[1]) * y + (e.z - A[2]) * z) / (x * x + y * y + z * z)), dx = e.x - A[0] - x * t, dy = e.y - A[1] - y * t, dz = e.z - A[2] - z * t, d = Math.hypot(dx, dy, dz) || 1; if (d < r) { const k = (r - d) / d; e.x += dx * k; e.y += Math.max(0, dy * k) + (r - d) * 0.3; e.z += dz * k; } }
    const plate = this.plate ??= rim(this.hero); if (plate.length) { const M = this.hero.nodes.galerus.matrixWorld; for (let n = 0; n < 2; n++) { let d = PLATE; for (const p of plate) { Z.copy(p).applyMatrix4(M); const l = Z.distanceTo(e); if (l < d) { d = l; N.copy(e).sub(Z); } } if (d < PLATE) e.addScaledVector(N, (PLATE - d) / (d || 1)); } }
    const g = [e.x - x0, e.y - y0, e.z - z0], w = 1 / 0.032, v = this.pushV; for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) for (let i = 0; i < 3; i++) { v[i] += (w * w * (g[i] - q[i]) - 2 * w * v[i]) * h; q[i] += v[i] * h; } e.set(x0 + q[0], y0 + q[1], z0 + q[2]); }
  // How he carries his weapon while nothing happens: a hand higher and further forward than in the recordings, so that he has the point in his eye. ready: 0..1
  carry(ready, pitch, low = 0) { // low: the shield sinks and goes a little to his left while he strikes over it, or he would see nothing but its boards
    const L = this.man.lean, q = CARRY[this.man.kind]; if (!q) return; const up = clamp(pitch, -0.6, 0.4); L[12] = q[0] * ready; L[13] = (q[1] + up * 0.18) * ready; L[14] = q[2] * ready; L[15] = q[3] * ready; L[16] = (q[4] + up * 34) * ready; L[17] = 0; if (this.man.modeL === 1 && low > 0.01) { const under = pitch < -0.2 ? 1.6 : 1; L[21] += q[5] * under * low; L[22] -= q[5] * under * low; }
  }
}
// The shoulder guard of the net man stands up beside his face: points spread over it, which the eye keeps PLATE metres away from. Nearer, the picture would be cut out of the bronze.
const PLATE = 0.135, Z = new THREE.Vector3(), N = new THREE.Vector3(), rim = ({ nodes }) => { const o = nodes.galerus, all = [], out = []; if (!o) return out; o.updateWorldMatrix(true, true); const back = o.matrixWorld.clone().invert(); o.traverse((m) => { if (m.isMesh) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) all.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).applyMatrix4(back)); } });
  let far = all[0]; const free = all.map(() => 1e9); while (out.length < 40 && far) { out.push(far); let best = 0, next = null; all.forEach((p, i) => { free[i] = Math.min(free[i], p.distanceToSquared(far)); if (free[i] > best) { best = free[i]; next = p; } }); far = next; } return out; };
const A = new Float64Array(3), B = new Float64Array(3), ARM = [['upperarm_r', 'lowerarm_r', 0.2], ['lowerarm_r', 'hand_r', 0.17], ['spine_03', 'upperarm_l', 0.36]]; // metres from the bone to the eye at least
// S  shift of the right hand from the recorded guard: [outwards, up, forward] in arm lengths, then turn of the weapon to his left and up in degrees, then how far the shield sinks when he strikes, metres
export const CARRY = { murmillo: [-0.3, 0.9, 1.2, 14, 38, 0.13], secutor: [-0.3, 0.9, 1.2, 14, 38, 0.13], provocator: [-0.28, 0.85, 1.15, 12, 32, 0.12], thraex: [-0.22, 0.3, 0.58, 14, -4, 0.08], hoplomachus: [-0.04, 0.22, 0.2, 2, -5, 0.06], retiarius: [0, 0, 0, 0, 0, 0] };

// ---- the edge of the helmet as he sees it from inside: bronze, a little out of focus because it is so near, its lip lit by the sand below. Drawn once and let grow: nothing to pay in each picture.
// S  all shapes: worked out from the finds (broad brim and framed eye openings of the Pompeii helmets; two round holes of about 3 cm in the secutor's), not measured. The grille itself is too near to the eye to be seen: it only takes some light.
const RIM = { soft: 0.022, lip: 0.012, glow: 0.2 }; // shares of half the height of the view: softness of the edge, width of its bright lip, how far the light creeps up the metal
export function helmetPicture(kind, w = 1120, h = 630) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h), D = img.data, wide = w / h, grille = /murmillo|thraex|provocator|hoplomachus/.test(kind), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, join = (a, b, k) => { const t = clamp(0.5 + (0.5 * (a - b)) / k); return b + (a - b) * t + k * t * (1 - t); }; // join: the larger of two, with a round corner
  if (grille || kind === 'secutor') for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (((i + 0.5) / w) * 2 - 1) * wide, y = 1 - ((j + 0.5) / h) * 2, ax = Math.abs(x); let d, up; // x to the right, y up, half the height is 1. d: how far inside the metal. up: how much it faces the sand
    if (grille) { const brim = 0.88 - 0.075 * (x / wide) ** 2 - (kind === 'thraex' ? 0.02 : 0), cheek = wide * (0.965 - 0.05 * smooth(0.1, -1, y)); d = join(y - brim, ax - cheek, 0.22); up = smooth(-0.1, 0.12, y - brim); }
    else { d = Math.hypot(Math.max(0, ax - 0.42), y + 0.03) - 0.93; up = clamp(0.5 + 0.6 * y); } // his two holes: each eye has its own, together they make one lying oval
    const a = smooth(-RIM.soft * (grille ? 1 : 2), RIM.soft, d), s = grille ? 1 : 2.4, v = grille ? 0.05 * smooth(-0.35, 0, d) + 0.05 * Math.exp(-((x / 0.05) ** 2)) : 0.55 * smooth(-0.3, 0.03, d) ** 1.5, all = a + (1 - a) * v, k = all > 0 ? a / all : 0; if (a <= 0) { D[(j * w + i) * 4 + 3] = v * 255; continue; } // the bar between the eyes, seen by neither, and the shade beside the edge
    const beat = 0.5 + 0.25 * Math.sin(x * 23 + 3 * Math.sin(y * 17)) + 0.25 * Math.sin(y * 31 + 2 * Math.sin(x * 13)), lip = Math.exp(-(((d - 0.02 * s) / (RIM.lip * s)) ** 2)), groove = grille ? Math.exp(-(((d - 0.075) / 0.008) ** 2)) : 0, light = (0.25 + 0.75 * up) * Math.exp(-Math.max(0, d) / RIM.glow) * (0.8 + 0.3 * beat) * (1 - 0.45 * groove) * (grille ? 0.4 : 0.2) + lip * (grille ? 0.2 + 0.36 * up : 0.1 + 0.16 * (1 - up)), o = (j * w + i) * 4;
    D[o] = (13 + 160 * light) * k; D[o + 1] = (9 + 122 * light) * k; D[o + 2] = (6 + 74 * light) * k; D[o + 3] = all * 255;
  }
  g.putImageData(img, 0, 0); c.className = 'fight-helmet'; return c;
}
