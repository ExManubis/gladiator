// Blood in the air: drops off a cut, off a swinging blade, from an artery, and single drops that fall from elbow and point.
//   const air = airBlood(ctx, { land(x, z, ml, vx, vz, height), hit(man, at, dir, ml) });   one for each ctx; whoever asks again gets the same, and the land and hit of the first hold
//   air.fling(at, dir, speed, ml, spread, { cut, axis, len, path })   air.cast(tip, dir, speed, ml, axis)   air.spurt(at, dir, ml, strength)   air.fall(x, y, z, vx, vy, vz, ml)
//   air.against([{ a: [x, y, z], b: [x, y, z], r, man }])   bodies and shields that catch drops, read when a drop is born   air.tick(dt)   air.clear()   air.release()
// The way of a drop is known when it is born: place and speed at birth, slowed by the air in proportion to its speed. The same three lines work it out here and in the
// vertex shader, so where it is drawn and where it lands agree, and nothing is sent to the graphics card while it flies.
// All numbers are S (assumed) unless a source is named. Lengths in metres, times in seconds, blood in millilitres.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, float, max, min, mix, mrt, normalLocal, positionGeometry, screenSize, smoothstep, step, uniform, varying, vec3, vec4 } from 'three/tsl';
import { softLight } from './softlight.js';

export const STORE = 1600, FALL = 9.81;
const ROW = 16;                                            // numbers for each drop: place, birth | speed, end | radius, thread | drag, chance, how long the thread lasts, how it bends
const DRAG = { at: 0.0005, k: 1.8, grow: 1.3, least: 0.3, most: 8 };   // 1 mm drops fall at 4 m/s in the end, 2 mm at 6.5, 4 mm at 8.8 (rain); made linear at 3 m/s
const SHUTTER = { share: 0.5, most: 1 / 140, gain: 0.4 }; // the picture is open for half its time, but no longer than this: the drops stay dark and do not smear to nothing. gain: below 1 the smear keeps more of its darkness than a camera would give it, as the eye does
const SIZE = { mid: 0.0034, wide: 0.75, least: 0.001, most: 0.0075 }, SEEN = { size: 1.6, least: 1.6, thread: 0.28 }; // diameters of thrown drops: middle, spread (natural logarithm), limits. thread: see thin below. SEEN: a drop is drawn that much wider than it is, for it wobbles, and with a radius of so many pixels at least, paler for it: one of its true size is a pixel wide at two metres and lost in the finishing steps
const SLASH = { most: 200, rows: 3, torn: 5, share: [0.14, 0.42], top: 4.6, out: [0.25, 1.1], up: 0.35, thread: [0.012, 0.045], lasts: 0.09 }; // torn: a group is one drop and at most four more; share of the speed of the edge that the blood takes on; top: m/s, no drop is faster along the cut
const STAB = { most: 80, speed: [0.5, 2.8], late: 0.12 };  // drops that come back along the blade
const CAST = { most: 26, arm: 0.95, time: 0.05, keep: [0.5, 0.72] };   // arm: shoulder to point; time in which a swing sheds its row; share of the speed of the point the drops keep
const BURST = { most: 320, up: [0.9, 4.4], out: [0.2, 1.9], side: 1.9, late: 0.07, mid: 0.0036, thread: [0.01, 0.045], lasts: 0.16 }; // what bursts out of a wound at the blow: it rises, so it is seen over the rim of a shield; m/s
const SPURT = { most: 60, time: 0.18, speed: [0.8, 1.9], reach: 0.9 };   // one beat of a small artery; reach: no beat lands further off than this
const BLOOD = [0.2, 0.008, 0.006], SWALLOW = [1100, 14000, 16000], SHEEN = 0.012, THROUGH = 0.1, GLOW = 0.45; // colour in a thick layer (lighter than a pool, for it is seen against the sun); what a metre of it takes from the light; mirror share; how much sunlight comes out on the far side; how much of the soft light and the bright sand behind shows through a thin drop, which keeps it red and not grey
const STEPS = 18, SKIN = 0.004;                            // most steps to find a body in the way; closer than this is a touch

// ---- how a drop flies. Everything that needs it reads it here
export const radius = (ml) => Math.cbrt((ml * 1e-6 * 3) / (4 * Math.PI)), volume = (d) => ((4 / 3) * Math.PI * (d / 2) ** 3) * 1e6;
export const drag = (r) => Math.min(DRAG.most, Math.max(DRAG.least, DRAG.k * (DRAG.at / r) ** DRAG.grow));
const gone = (k, t) => (1 - Math.exp(-k * t)) / k;         // metres for each m/s at birth
const height = (y, vy, k, t) => y + (vy + FALL / k) * gone(k, t) - (FALL / k) * t;
export function fallTime(h, vy, k) {                       // from h over the ground to the ground
  if (h <= 0) return 0; let t = (vy + Math.sqrt(vy * vy + 2 * FALL * h)) / FALL;
  for (let i = 0; i < 12; i++) { const f = height(h, vy, k, t), s = vy * Math.exp(-k * t) - (FALL / k) * (1 - Math.exp(-k * t)); if (Math.abs(f) < 1e-7) return t; const n = t - f / Math.min(s, -1e-3); if (!(n > 0)) break; t = n; }
  let a = 0, b = 0.1; while (height(h, vy, k, b) > 0) b *= 2; for (let i = 0; i < 44; i++) { const c = (a + b) / 2; if (height(h, vy, k, c) > 0) a = c; else b = c; } return b;
}

const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5 * 1.7;
const NONE = {}, shared = new WeakMap();

export function airBlood(ctx, { land = null, hit = null, ground = ctx.arena?.sand ?? 0 } = {}) {
  const had = shared.get(ctx); if (had) { had.users++; return had; }
  const a = new Float32Array(STORE * ROW), ib = new THREE.InstancedInterleavedBuffer(a, ROW), g = new THREE.InstancedBufferGeometry(), now = uniform(0), open = uniform(SHUTTER.most); // not DynamicDrawUsage: three then sends the whole store again with every picture, changed or not
  const end = new Float64Array(STORE), blood = new Float64Array(STORE), kind = new Int32Array(STORE).fill(-1);   // kind: -1 free, 0 lands on the sand, 1 and more: meets body number kind - 1
  let clock = 0, next = 0, alive = 0, top = 0, soon = Infinity, bodies = null;
  const mesh = new THREE.Mesh(g, look(ctx, now, open)); mesh.name = 'blood in the air'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.renderOrder = 5; // before the dust, which hangs in front of it. Always visible, or its shader would not be prepared; with no drops alive nothing is drawn
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < 4; i++) g.setAttribute(`b${i}`, new THREE.InterleavedBufferAttribute(ib, 4, i * 4)); g.instanceCount = 0;

  // ---- the end of a drop, once for each
  const P = [0, 0, 0], D = [0, 0, 0];
  function finish(i) {
    const o = i * ROW, what = kind[i], k = a[o + 12], t = Math.max(0, end[i] - a[o + 3]), e = Math.exp(-k * t), far = gone(k, t), vx = a[o + 4], vy = a[o + 5], vz = a[o + 6]; kind[i] = -1; alive--;
    P[0] = a[o] + vx * far; P[2] = a[o + 2] + vz * far; if (what === 0) { const up = Math.max(0, vy), rise = up > 0 ? height(0, vy, k, Math.log(1 + (vy * k) / FALL) / k) : 0; land?.(P[0], P[2], blood[i], vx * e, vz * e, Math.max(0, a[o + 1] + rise - ground)); return; }
    P[1] = height(a[o + 1], vy, k, t); D[0] = vx * e; D[1] = vy * e - (FALL / k) * (1 - e); D[2] = vz * e; hit?.(bodies?.[what - 1]?.man, P, D, blood[i]);
  }
  // ---- does it meet a body? Steps as long as the nearest body is far, so three to six do as a rule. What it starts inside of does not count: that is the wound it comes from.
  const away = (b, x, y, z) => { const p = b.a, q = b.b, ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], l = ux * ux + uy * uy + uz * uz, s = l > 0 ? clamp(((x - p[0]) * ux + (y - p[1]) * uy + (z - p[2]) * uz) / l, 0, 1) : 0; return Math.hypot(x - p[0] - ux * s, y - p[1] - uy * s, z - p[2] - uz * s) - b.r; };
  let met = -1; function meet(x, y, z, vx, vy, vz, k, T) {
    met = -1; if (!bodies) return T; let when = T; const fast = Math.max(0.5, Math.hypot(vx, vy, vz) + FALL * 0.25);
    for (let j = 0; j < bodies.length; j++) { const b = bodies[j]; let d = away(b, x, y, z), t = 0; if (d < SKIN) continue; for (let i = 0; i < STEPS && t < when; i++) { t += Math.max(d, SKIN) / fast; if (t >= when) break; const f = gone(k, t); d = away(b, x + vx * f, height(y, vy, k, t), z + vz * f); if (d < SKIN) { when = t; met = j; break; } } } return when;
  }
  // ---- a drop is born, now or a little later. ax, ay, az: the thread it is still drawn out into, lasts: how soon that has pulled itself together, bend: seconds of its own way that the thread is long, so it turns down with it
  function put(x, y, z, vx, vy, vz, ml, late = 0, ax = 0, ay = 0, az = 0, lasts = 0.02, bend = 0) {
    if (!(ml > 0) || !Number.isFinite(x + y + z + vx + vy + vz)) return; if (!alive) { clock = 0; now.value = 0; next = top = 0; soon = Infinity; } // the clock starts again whenever the air is empty, so it stays exact
    const i = next, o = i * ROW, r = radius(ml), k = drag(r); if (kind[i] >= 0) finish(i); next = (next + 1) % STORE; if (top < i + 1) top = i + 1; alive++; // the store is full: the oldest lands at once
    const T = fallTime(y - ground, vy, k), t = meet(x, y, z, vx, vy, vz, k, T);
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = clock + late; a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 8] = r; a[o + 9] = ax; a[o + 10] = ay; a[o + 11] = az; a[o + 12] = k; a[o + 13] = Math.random(); a[o + 14] = lasts; a[o + 15] = bend;
    end[i] = a[o + 3] + t; a[o + 7] = end[i]; blood[i] = ml; kind[i] = met + 1; if (end[i] < soon) soon = end[i]; ib.needsUpdate = true; const R = ib.updateRanges, end_ = R[R.length - 1]; if (end_ && end_.start + end_.count === o) end_.count += ROW; else { if (R.length > 40) { R.length = 0; ib.addUpdateRange(0, STORE * ROW); } ib.addUpdateRange(o, ROW); } // only the new drops are sent
    g.instanceCount = top;
  }
  // ---- sizes: most between 1 and 4 mm, together exactly ml
  const some = new Float64Array(Math.max(SLASH.most, BURST.most)); let many = 0;
  function sizes(ml, most, mid = SIZE.mid) { let sum = 0; many = 0; while (many < most && (sum < ml || !many)) { const d = clamp(mid * Math.exp(bell() * SIZE.wide), SIZE.least, SIZE.most); sum += some[many++] = volume(d); } const f = ml / sum; for (let i = 0; i < many; i++) some[i] *= f; }
  const X = [0, 0, 0], O = [0, 0, 0], S = [0, 0, 0], set = (v, q, k = 1) => { v[0] = q[0] * k; v[1] = q[1] * k; v[2] = q[2] * k; return v; }, unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const across = (v, n) => { const d = dot(v, n); v[0] -= n[0] * d; v[1] -= n[1] * d; v[2] -= n[2] * d; return v; }, side = () => { S[0] = X[1] * O[2] - X[2] * O[1]; S[1] = X[2] * O[0] - X[0] * O[2]; S[2] = X[0] * O[1] - X[1] * O[0]; };

  // A cut. The edge draws a thin sheet out of the wound; before the eye can follow, it has torn into threads and the threads into rows of drops, which keep the way of the blade.
  function slash(at, speed, ml, spread, m) {
    if (m.axis) across(set(O, m.axis, -1), X); else { O[0] = -X[2]; O[1] = 0.2; O[2] = X[0]; across(O, X); } if (dot(O, O) < 0.01) { O[0] = 0; O[1] = 1; O[2] = 0; across(O, X); } unit(O); side();
    const len = clamp(m.len ?? 0.12, 0.03, 0.4), edge = Math.max(2, speed), way = m.path?.length > 1 ? m.path : null, turn = Math.random() * 6.28; sizes(ml, SLASH.most); let own = 0, up = 0, low = 0, u0 = 0, left = 0, group = -1;
    for (let i = 0; i < many; i++) { // a drop and the small ones torn off with it stay together
      const torn = left-- > 0, near = torn ? rand(0.1, 0.4) : 1; if (!torn) { left = (Math.random() * SLASH.torn) | 0; group++; } own = (torn ? own : 0) + bell() * spread * near; up = (torn ? up : 0) + bell() * spread * near; low = (torn ? low : 0) + bell() * spread * near; u0 = torn ? u0 + Math.random() * 0.012 : (i + Math.random() * 2) / many;
      const row = group % SLASH.rows, s = clamp(u0, 0, 1) ** 0.62, wave = Math.sin(s * 5 + turn + row * 2.4), big = Math.cbrt(some[i] / volume(SIZE.mid));
      const f = Math.min(SLASH.top, edge * (SLASH.share[0] + (SLASH.share[1] - SLASH.share[0]) * (0.75 * s + 0.12 * row + 0.1 * wave))) * (1 + own * 0.22), o = (SLASH.out[0] + (SLASH.out[1] - SLASH.out[0]) * (row / SLASH.rows + 0.2 * wave + 0.15)) * (1 + up * 0.6), q = 0.16 * wave + low * 0.5 + (row - 1) * 0.12;
      let x, y, z; if (way) { const u = s * (way.length - 1), j = Math.min(way.length - 2, u | 0), v = u - j, p = way[j], w = way[j + 1]; x = p[0] + (w[0] - p[0]) * v; y = p[1] + (w[1] - p[1]) * v; z = p[2] + (w[2] - p[2]) * v; } else { const c = (s - 0.5) * len; x = at[0] + X[0] * c; y = at[1] + X[1] * c; z = at[2] + X[2] * c; }
      const l = rand(SLASH.thread[0], SLASH.thread[1]) / Math.max(0.6, big), tilt = 0.25 * wave + bell() * 0.2, e = 0.003 + 0.003 * row;
      put(x + O[0] * e, y + O[1] * e, z + O[2] * e, X[0] * f + O[0] * o + S[0] * q, X[1] * f + O[1] * o + S[1] * q + SLASH.up * (0.5 + 0.5 * low), X[2] * f + O[2] * o + S[2] * q, some[i], (s * len) / edge, (X[0] + S[0] * tilt) * l, (X[1] + S[1] * tilt) * l, (X[2] + S[2] * tilt) * l, SLASH.lasts * rand(0.6, 1.5));
    }
  }
  // A thrust. The blade fills its own wound; when it is drawn a few drops follow it out.
  function stab(at, ml, spread, m) {
    set(O, m.axis ?? X, -1); unit(O); set(X, O); if (Math.abs(O[1]) < 0.9) { S[0] = O[2]; S[1] = 0; S[2] = -O[0]; } else { S[0] = 1; S[1] = S[2] = 0; } unit(S); const ux = O[1] * S[2] - O[2] * S[1], uy = O[2] * S[0] - O[0] * S[2], uz = O[0] * S[1] - O[1] * S[0]; sizes(ml, STAB.most, SIZE.mid * 1.15);
    for (let i = 0; i < many; i++) { const f = rand(STAB.speed[0], STAB.speed[1]) * (1 - 0.35 * i / many), p = bell() * spread * 0.6, q = bell() * spread * 0.6, l = rand(0.003, 0.009); put(at[0] + O[0] * 0.006, at[1] + O[1] * 0.006, at[2] + O[2] * 0.006, O[0] * f + S[0] * p + ux * q, O[1] * f + S[1] * p + uy * q, O[2] * f + S[2] * p + uz * q, some[i], Math.random() * STAB.late, O[0] * l, O[1] * l, O[2] * l, 0.03); }
  }
  const air = { mesh, users: 1,
    fling(at, dir, speed, ml, spread = 0.35, more = NONE) { if (!at || !dir || !(ml > 0)) return; unit(set(X, dir)); const cut = more.cut ?? 'slash'; if (cut === 'thrust' || cut === 'fork') stab(at, ml, spread, more); else slash(at, speed, ml, spread, more); },
    // Off a bloody blade that swings: the drops leave the point one after the other, each along the way the point takes at that moment, and so fly in a row.
    cast(tip, dir, speed, ml, axis = null) {
      if (!tip || !dir || !(ml > 0)) return; unit(set(X, dir)); if (axis) across(set(O, axis), X); else { O[0] = -X[2]; O[1] = 0; O[2] = X[0]; } unit(O); side(); sizes(ml, CAST.most, SIZE.mid * 0.95); const R = CAST.arm, turn = speed / R, keep = rand(CAST.keep[0], CAST.keep[1]);
      for (let i = 0; i < many; i++) { const t = ((i + Math.random() * 0.5) / many) * CAST.time, c = Math.cos(turn * t), s = Math.sin(turn * t), f = Math.min(7, speed) * keep * (1 + bell() * 0.05), n = bell() * 0.12, l = rand(0.003, 0.01);
        const x = X[0] * c - O[0] * s, y = X[1] * c - O[1] * s, z = X[2] * c - O[2] * s; put(tip[0] + (O[0] * (c - 1) + X[0] * s) * R, tip[1] + (O[1] * (c - 1) + X[1] * s) * R, tip[2] + (O[2] * (c - 1) + X[2] * s) * R, x * f + S[0] * n, y * f + S[1] * n, z * f + S[2] * n, some[i], t, x * l, y * l, z * l, 0.02); }
    },
    // out: the way the wound faces. A fan that rises before him and to both sides, the fastest drops first
    burst(at, out, ml) {
      if (!at || !out || !(ml > 0)) return; unit(set(X, [out[0], 0, out[2]])); sizes(ml, BURST.most, BURST.mid); const lean = bell() * 0.5;
      for (let i = 0; i < many; i++) { const u = i / many, f = 1 - 0.6 * u, w = bell(), h = rand(BURST.up[0], BURST.up[1]) * f * (1 - 0.3 * Math.min(1, Math.abs(w))), o = rand(BURST.out[0], BURST.out[1]) * f, q = (w + lean) * BURST.side * f, x = X[0] * o - X[2] * q, z = X[2] * o + X[0] * q, v = Math.hypot(x, h, z) || 1, l = rand(BURST.thread[0], BURST.thread[1]) / v;
        put(at[0] + X[0] * 0.02 + rand(-0.02, 0.02), at[1] + rand(-0.02, 0.02), at[2] + X[2] * 0.02 + rand(-0.02, 0.02), x, h, z, some[i], u * BURST.late, x * l, h * l, z * l, BURST.lasts * rand(0.5, 1.4), l); }
    },
    // One beat of an artery: a short thin jet that swells and dies within the beat. Call it once for each pulse. strength 0 to 1 falls as he loses blood.
    spurt(at, dir, ml, strength = 0.6) {
      if (!at || !dir || !(ml > 0)) return; unit(set(X, dir)); const s = clamp(strength, 0, 1); sizes(ml, SPURT.most, SIZE.mid * 1.05); let v = SPURT.speed[0] + (SPURT.speed[1] - SPURT.speed[0]) * s; const flat = Math.hypot(X[0], X[2]), T = fallTime(at[1] - ground, X[1] * v, 0.5); if (flat * v * T > SPURT.reach) v = SPURT.reach / (flat * T);
const p = Math.random() * 6.28; // it wanders as a whole, so it stays a thread until it breaks
      for (let i = 0; i < many; i++) { const u = (i + 0.5) / many, f = v * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.08))) * (1 + bell() * 0.025), w = 0.05 * Math.sin(u * 7 + p), n = 0.014, l = ((f * SPURT.time) / many) * rand(1.6, 3.4); put(at[0], at[1], at[2], X[0] * f - X[2] * w + bell() * n, X[1] * f + bell() * n + w * 0.4, X[2] * f + X[0] * w + bell() * n, some[i], (u + bell() * 0.4 / many + 0.02) * SPURT.time, X[0] * l, X[1] * l, X[2] * l, rand(0.05, 0.11), l / f); }
    },
    fall(x, y, z, vx = 0, vy = 0, vz = 0, ml = 0.05) { put(x, y, z, vx, vy, vz, ml, 0, 0, 0.007, 0, 0.03); }, // a short tail where it let go
    against(list) { bodies = list?.length ? list : null; },
    // Everybody who uses it calls this once a picture
    tick(dt) {
      if (!(dt > 0)) return; open.value = Math.min(SHUTTER.most, dt * SHUTTER.share); if (!alive) { g.instanceCount = 0; return; } clock += dt / air.users; now.value = clock; if (clock < soon) return;
      soon = Infinity; for (let i = 0; i < top; i++) { if (kind[i] < 0) continue; if (end[i] <= clock) finish(i); else if (end[i] < soon) soon = end[i]; }
    },
    get alive() { return alive; }, get clock() { return clock; },
    clear() { kind.fill(-1); alive = top = next = 0; soon = Infinity; g.instanceCount = 0; },
    release() { if (--air.users > 0) return; shared.delete(ctx); mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); },
  };
  shared.set(ctx, air); ctx.scene?.add(mesh); ctx.warm?.(mesh); return air;
}

// ---- what it looks like: a small dark mirror. The sun gives a glint on its side, a thin edge lets a little red through, the rest swallows light.
// The body of a smeared drop is lit like a rod. Its glint is not: that is one spot on a ball, drawn out to a line by the way it flies, and thinner in light the longer the way.
class DropLight extends THREE.LightingModel {
  constructor(o) { super(); Object.assign(this, o); }
  direct({ lightDirection, lightColor, reflectedLight }) {
    const { n, u, s, see, round, yy, x, wide, half, long, rough, through } = this, L = lightDirection, H = L.add(see).normalize().toVar(), nl = n.dot(L).clamp(0, 1), along = H.dot(u).clamp(round.negate(), round).toVar(), N = u.mul(along).add(s.mul(yy)).add(see.mul(round.mul(round).sub(along.mul(along)).max(0).sqrt())), nh = N.dot(H).clamp(0, 1), vh = see.dot(H).clamp(0, 1), a2 = rough.pow(4), d = nh.mul(nh).mul(a2.sub(1)).add(1);
    const spot = smoothstep(wide.mul(0.45), 0, x.sub(along.mul(wide)).abs().sub(half.add(long.mul(0.5)))), dwell = mix(float(1), rough.mul(1.3), long.div(long.add(wide.mul(2)))), mirror = a2.div(d.mul(d).mul(Math.PI)).mul(vh.oneMinus().pow(5).mul(1 - SHEEN).add(SHEEN)).mul(0.25).mul(N.dot(L).clamp(0, 1).sqrt()).mul(spot).mul(dwell);
    reflectedLight.directDiffuse.addAssign(lightColor.mul(vec3(...BLOOD).mul(nl).div(Math.PI))); reflectedLight.directSpecular.addAssign(lightColor.mul(mirror));
    reflectedLight.directDiffuse.addAssign(lightColor.mul(through.mul(see.dot(L).negate().mul(0.5).add(0.5).pow(3).mul(THROUGH)))); // light from behind
  }
}
function look(ctx, now, open) {
  const m = new THREE.NodeMaterial(), b0 = attribute('b0', 'vec4'), b1 = attribute('b1', 'vec4'), b2 = attribute('b2', 'vec4'), b3 = attribute('b3', 'vec4'); Object.assign(m, { name: 'blood in the air', lights: true, transparent: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
  const vQ = varying(vec4(0), 'baQ'), vL = varying(vec4(0), 'baL'), vU = varying(vec3(0), 'baU'), vS = varying(vec3(0), 'baS'), vW = varying(vec3(0), 'baW');
  m.positionNode = Fn(() => {
    const k = b3.x, T = b1.w.sub(b0.w), t = now.sub(b0.w).toVar(), t1 = t.clamp(0, T).toVar(), t0 = t.sub(open).clamp(0, T).toVar(), live = step(1e-6, t).mul(step(t.sub(open), T)); // it is drawn from where it was when the shutter opened to where it is now
    const place = (s) => b0.xyz.add(b1.xyz.add(vec3(0, float(FALL).div(k), 0)).mul(k.mul(s).negate().exp().oneMinus().div(k))).sub(vec3(0, float(FALL).div(k).mul(s), 0));
    const p1 = place(t1).toVar(), p0 = place(t0).toVar(), pull = t.div(b3.z).pow(2).negate().exp(), thread = b2.yzw.sub(vec3(0, t.mul(b3.w).mul(FALL), 0)).mul(pull).toVar(), c = p1.add(p0).mul(0.5).toVar(), to = cameraPosition.sub(c).toVar(), far = to.length().toVar(), w = to.div(far).toVar();
    const flat = (v) => v.sub(w.mul(v.dot(w))), go = flat(p1.sub(p0)).toVar(), th = flat(thread).toVar(), e = go.add(th.mul(step(0, go.dot(th)).mul(2).sub(1))).add(flat(vec3(0, 1e-6, 1e-7))).toVar(), u = e.normalize().toVar(), s = u.cross(w);
    const r = b2.x.mul(SEEN.size), l = thread.length(), thin = r.mul(r.mul(4 / 3).div(l.add(r.mul(4 / 3))).pow(SEEN.thread)).toVar(), px = far.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)).toVar(), wide = max(thin, px.mul(SEEN.least).min(thin.mul(2.2)).max(px.mul(1.05))).toVar(), L = go.length().max(px.mul(0.3)), half = th.length().mul(0.5).toVar(), hx = L.mul(0.5).add(half).add(wide).add(px), hy = wide.add(px.mul(0.5)); // thin: the same blood drawn out to a thread. By volume the power would be a half, but such a thread is thinner than a pixel at two metres
    const q = positionGeometry.xy; vQ.assign(vec4(q.x.mul(hx), q.y.mul(hy), L, half)); vL.assign(vec4(thin, wide, px, smoothstep(0.1, 0.3, far))); vU.assign(u); vS.assign(s); vW.assign(w); normalLocal.assign(vec3(0, 1, 0));
    return c.add(u.mul(q.x.mul(hx))).add(s.mul(q.y.mul(hy))).mul(live).add(vec3(0, -900, 0).mul(live.oneMinus()));
  })();
  const x = vQ.x, y = vQ.y, L = vQ.z, half = vQ.w, thin = vL.x, wide = vL.y, px = vL.z, yy = y.div(wide).clamp(-1, 1), round = yy.mul(yy).oneMinus().max(0).sqrt(), chord = round.mul(wide), reach = half.add(chord);
  // share of the open time in which the drop covers this spot
  const cover = min(x.add(reach), L.mul(0.5)).sub(max(x.sub(reach), L.mul(-0.5))).max(0).div(L).clamp(0, 1), rim = smoothstep(wide.add(px.mul(0.5)), wide.sub(px.mul(0.5)), y.abs()), deep = round.mul(thin).mul(2);
  const body = deep.mul(-3000).exp().oneMinus(); m.colorNode = vec3(0); m.opacityNode = cover.mul(thin.div(wide)).pow(SHUTTER.gain).mul(rim).mul(body.mul(0.85).add(0.15)).mul(vL.w);
  const ex = x.sub(x.clamp(half.add(L.mul(0.5)).negate(), half.add(L.mul(0.5)))).div(wide).clamp(-1, 1), nW = vU.mul(ex).add(vS.mul(yy)).add(vW.mul(ex.mul(ex).add(yy.mul(yy)).oneMinus().max(0.01).sqrt())).normalize(), turned = (v) => cameraViewMatrix.mul(vec4(v, 0)).xyz.normalize();
  const swallow = vec3(...SWALLOW).mul(deep).negate().exp(), small = px.div(thin.mul(2)).clamp(0, 1), rough = mix(float(0.2), float(0.5), small); // a drop smaller than a pixel shows its glint spread over the whole of it
  m.setupLightingModel = () => new DropLight({ n: turned(nW), u: turned(vU), s: turned(vS), see: turned(vW), round, yy, x, wide, half, long: L, rough, through: swallow });
  const back = nW.mul(nW.dot(vW).mul(2)).sub(vW), edge = nW.dot(vW).clamp(0, 1).oneMinus().pow(5).mul(1 - SHEEN).add(SHEEN); if (ctx.light) m.emissiveNode = softLight(ctx.light, 0.3, nW).light.mul(vec3(...BLOOD).add(swallow.mul(GLOW))).add(softLight(ctx.light, 0.3, back).light.mul(edge.min(0.035))).div(Math.PI);
  if (!ctx.params?.has?.('plain')) m.mrtNode = mrt({ share: vec4(0) }); // see leave() in post.js
  return m;
}
