// Sun shadows from four maps: the whole building (drawn once), a sharp one around the visitor (redrawn when the visitor has
// moved a few steps), one for things that move, and a very sharp one for those of them that are a few steps away (both drawn
// each frame, and only when there are any).
import * as THREE from 'three/webgpu';
import { lean } from './lean.js';
import { ringAt } from './oval.js';
import { ROOF, ropeY } from './roof.js';
import { Fn, float, interleavedGradientNoise, max, min, mix, normalWorldGeometry, positionWorld, screenCoordinate, shadow, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';

export const MOVING = 1, CLOSE = 2; // layers of the things that move, and of those that are close just now
const NEAR = 20.48, STEP = 4, SPARE = 5;
const HAND = 7, AHEAD = 4.2, TALL = 2.6; // m  half the width of the very sharp map, how far in front of the visitor its middle lies, and room for the length of a man with his weapon

// Nine readings with weights 1 2 1, each already smoothed by the sampler: even, without noise.
const soft = (spread, taps = 1) => ({ depthTexture, shadowCoord, shadow: s }) => {
  const texel = s.texel.mul(spread), at = (x, y) => texture(depthTexture, shadowCoord.xy.add(vec2(texel.mul(x), texel.mul(y)))).compare(shadowCoord.z); if (!taps) return at(-0.5, -0.5).add(at(0.5, -0.5), at(-0.5, 0.5), at(0.5, 0.5)).mul(0.25);
  return at(0, 0).mul(4).add(at(-1, 0).add(at(1, 0), at(0, -1), at(0, 1)).mul(2)).add(at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)).div(16);
};

// A shadow is sharp where it touches the thing that throws it and gets softer with the distance, because the sun is a disc: its edge
// grows by about 1 cm for each metre. How far that thing is, is asked by lifting the point towards the sun: what still shades it from so many
// metres higher up is further away than that. lifts: four such heights, half: half the width of the map in metres, least and most: the sharpest and the widest blur in texels.
// The readings are turned by another angle at each pixel, or the few of them would show as steps.
const WIDE = 0.0093 * 0.62;   // S  half of the edge for each metre: the width of the sun and a quarter more
const touching = (range, lifts, half, least, most) => ({ depthTexture, shadowCoord, shadow: s }) => {
  const turn = interleavedGradientNoise(screenCoordinate).mul(Math.PI / 2).toVar(), C = turn.cos().mul(s.texel).toVar(), S = turn.sin().mul(s.texel).toVar(), at = (x, y, up = 0) => texture(depthTexture, shadowCoord.xy.add(vec2(C.mul(x).sub(S.mul(y)), S.mul(x).add(C.mul(y))))).compare(shadowCoord.z.sub(up / range)), a = 1.6, [i, j, k, l] = lifts, step = [i * 1.5, (k - i) / 2, (l - j) / 2, (l - k) * 1.2];
  const far = at(a, a, i).oneMinus().mul(step[0]).add(at(-a, -a, j).oneMinus().mul(step[1]), at(a, -a, k).oneMinus().mul(step[2]), at(-a, a, l).oneMinus().mul(step[3])), w = far.mul(WIDE / (2 * half)).div(s.texel).add(least).min(most).toVar(), p = (x, y) => at(w.mul(x), w.mul(y));
  return p(0, 0).mul(2).add(p(0.95, 0.3), p(-0.95, -0.3), p(-0.3, 0.95), p(0.3, -0.95), p(0.42, 0.42), p(-0.42, 0.42), p(0.42, -0.42), p(-0.42, -0.42)).div(10);
};

class Part extends THREE.Object3D { // stands in for a light: a place, a target and a shadow camera
  constructor(size, half, far, bias, normalBias, filter) {
    super(); this.isLight = false; this.castShadow = true; this.target = new THREE.Object3D(); const s = (this.shadow = new THREE.DirectionalLight().shadow); s.mapSize.set(size, size); Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far }); s.bias = bias; s.normalBias = normalBias; s.filterNode = filter; texelOf(s); s.autoUpdate = false; s.needsUpdate = true;
  }
  aim(c, dir) { this.target.position.copy(c); this.position.copy(c).addScaledVector(dir, 200); this.target.updateMatrixWorld(); this.updateMatrixWorld(); }
}

// The awning is not in the maps. 30 m above the seats a slit or a rope is far too thin for a sharp shadow: the sun is
// a disc of half a degree, so every edge up there is about 30 cm soft down here. This works it out directly.
const SUN_WIDE = 0.0055, SLIT = 0.03;  // half the width of the sun's disc in radians, and a little more; S  share of the sun that comes through the slits between the strips
const underRoof = (dir, on) => () => {
  const p = positionWorld, D = vec3(dir.x, dir.y, dir.z), far = float(ROOF.ringY).sub(p.y).div(dir.y).toVar(); let ring;
  for (let i = 0; i < 2; i++) { ring = ringAt(p.add(D.mul(far)).xz); far.assign(ropeY(ring.outer.sub(ring.r).clamp(0, ROOF.to)).sub(ROOF.hang).sub(p.y).div(dir.y)); }
  ring = ringAt(p.add(D.mul(far)).xz); const d = ring.outer.sub(ring.r).toVar(), w = far.max(0).mul(SUN_WIDE).add(0.03), cloth = smoothstep(w.negate(), w, d.sub(ROOF.from)).mul(smoothstep(w.negate(), w, float(ROOF.to).sub(d))).mul(smoothstep(0.8, 1.6, far));
  const across = ring.phi.mul(ring.r).div(ROOF.strip).fract().sub(0.5).abs().mul(ROOF.strip), slit = smoothstep(w.mul(1.4), 0, across).mul(SLIT);
  return cloth.mul(slit.oneMinus()).mul(on).oneMinus();
};

// Only the depth of a shadow map is read. Its colour is kept in one byte a pixel, not four: 270 MB less.
// flat: 16 bits of depth instead of 32, for the map that is 8192 wide: steps of 6 mm, far below its bias, and 134 MB less.
export const slim = (node, flat = lean.on) => { const make = node.setupRenderTarget; node.setupRenderTarget = function (...a) { const r = make.apply(this, a); r.shadowMap.texture.format = THREE.RedFormat; if (flat) r.depthTexture.type = THREE.UnsignedShortType;
  if (lean.on) { const { width, height } = r.shadowMap; r.shadowMap.depthTexture = null; r.shadowMap = new THREE.RenderTarget(width, height, { count: 0 }); r.shadowMap.depthTexture = r.depthTexture; } // no colour at all
  return r; }; return node; };
class SunShadow extends THREE.ShadowBaseNode {
  static get type() { return 'SunShadow'; }
  updateBefore() { /* each part draws itself */ }
  constructor(light, near, moving, close, nearAt, closeAt, X, Y, roof) { super(light); Object.assign(this, { roof, nodes: [slim(shadow(light, light.shadow), true), slim(shadow(near, near.shadow)), slim(shadow(moving, moving.shadow)), slim(shadow(close, close.shadow))], nearAt, closeAt, X, Y }); }
  setup(builder) {
    return Fn(() => {
      this.setupShadowPosition(builder); const [a, b, c, d] = this.nodes, p = positionWorld.sub(this.nearAt), edge = max(p.dot(this.X).abs(), p.dot(this.Y).abs()), whole = float(a).toVar(), close = float(b).toVar(), moving = float(c).toVar(), hand = float(d).toVar(), q = positionWorld.sub(this.closeAt), rim = max(q.dot(this.X).abs(), q.dot(this.Y).abs());
      const lit = min(mix(close, whole, smoothstep(NEAR - 4, NEAR - 1, edge)), mix(hand, moving, smoothstep(HAND - 1.2, HAND - 0.1, rim))).mul(this.roof()), more = builder.material.sunRimNode; return more ? lit.mul(more) : lit; // see sunRim in softlight.js
    })();
  }
}

// Surfaces that the sun only grazes need more distance to their own shadow: it grows with the slope, for `reach` metres of blur.
const slope = (dir, base, texels, shadow, range) => { const c = normalWorldGeometry.dot(vec3(dir.x, dir.y, dir.z)).abs().clamp(0.1, 1), q = shadow.camera; return c.mul(c).oneMinus().sqrt().div(c).mul(shadow.texel.mul((q.right - q.left) * texels)).add(base).div(-range); };
const reach = (dir, half, tall) => Math.min(199, (tall + half * Math.hypot(dir.x, dir.z)) / dir.y); // m along the way to the sun, for things so high in a map so wide
const texelOf = (s) => (s.texel = uniform(1 / s.mapSize.width));

export function addShadows(ctx, sun, dir, low) {
  const s = sun.shadow, size = low ? 4096 : 8192, still = new THREE.Layers(); still.enable(SPARE); // the spare layer stops three from copying the view's layers
  Object.assign(s.camera, { left: -118, right: 118, top: 98, bottom: -98, near: 60, far: 460 }); s.mapSize.set(size, size); s.bias = -0.00012; s.normalBias = 0.07; s.autoUpdate = false; s.needsUpdate = true; texelOf(s); s.filterNode = soft(1.5, 0); s.camera.layers.mask = still.mask; s.biasNode = slope(dir, 0.04, 1.1, s, 400);
  const span = (half, tall, full) => (lean.on ? 2 * reach(dir, half, tall) : full), near = new Part(low ? 2048 : 4096, NEAR, 400, -0.00006, 0.022, touching(span(NEAR, 60, 399), [1, 3, 8, 18], NEAR, 0.9, 5)), moving = new Part(low ? 1024 : 2048, 45, 400, -0.0001, 0.05, soft(1, 0)), close = new Part(low ? 1024 : 2048, HAND, 400, -0.00001, 0.006, touching(span(HAND + TALL, 6, 399), [0.3, 0.8, 1.5, 2.6], HAND, 0.6, 4)); near.shadow.camera.layers.mask = still.mask; near.shadow.biasNode = slope(dir, 0.012, 1.4, near.shadow, span(NEAR, 60, 400)); moving.shadow.camera.layers.set(MOVING); close.shadow.camera.layers.set(CLOSE); close.shadow.biasNode = slope(dir, 0.004, 1.3, close.shadow, 399);
  // On a phone the depths have 16 bits. 400 m would make steps of 6 mm, so each map covers only the part of the way to the sun in which something can stand: 60 m of building and the width of the map.
  if (lean.on) for (const [q, half] of [[near, NEAR], [moving, 45], [close, HAND + TALL]]) { const c = q.shadow.camera, r = reach(dir, half, q === close ? 6 : 60), k = 400 / (2 * r); c.near = 200 - r; c.far = 200 + r; q.shadow.bias *= k; }
  // axes of the shadow maps in the world, as Object3D.lookAt makes them
  const M = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); M.extractBasis(X, Y, Z);
  const nearAt = uniform(new THREE.Vector3(1e4, 0, 0)), closeAt = uniform(new THREE.Vector3(1e4, 0, 0)), front = new THREE.Vector3(), things = [], c = new THREE.Vector3(); let last = '', half = 45;
  s.shadowNode = new SunShadow(sun, near, moving, close, nearAt, closeAt, uniform(X), uniform(Y), underRoof(dir, ctx.awningOn)); near.aim(c, dir); moving.aim(c, dir); close.aim(c, dir);
  ctx.camera.layers.enable(MOVING);
  const size_ = (q, n) => { if (q.mapSize.width === n) return; q.mapSize.set(n, n); q.texel.value = 1 / n; q.needsUpdate = true; }; ctx.nearShadowSize = (n, m = n / 2) => { size_(near.shadow, n); size_(close.shadow, m); }; // three resizes the map when it draws it
  ctx.redrawShadows = () => { s.needsUpdate = near.shadow.needsUpdate = true; };
  ctx.redrawNear = () => { near.shadow.needsUpdate = true; }; // the sharp map around the visitor only
  // Call for a mesh or group whose shadow moves. It leaves the still maps.
  ctx.markDynamic = (o) => { o.traverse((m) => { m.layers.set(MOVING); if (m.isMesh) m.castShadow = true; }); things.push(o); ctx.redrawShadows(); };
  return () => {
    const p = ctx.camera.position, u = Math.round(p.dot(X) / STEP), v = Math.round(p.dot(Y) / STEP), w = Math.round(p.dot(Z) / STEP), key = `${u} ${v} ${w}`;
    if (key !== last) { last = key; c.set(0, 0, 0).addScaledVector(X, u * STEP).addScaledVector(Y, v * STEP).addScaledVector(Z, w * STEP); nearAt.value.copy(c); near.aim(c, dir); near.shadow.needsUpdate = true; }
    if (!things.length) return; const out = (p.x / 94) ** 2 + (p.z / 78) ** 2 > 1, h = out ? 24 : 45, k = moving.shadow; if (h !== half) { half = h; Object.assign(k.camera, { left: -h, right: h, top: h, bottom: -h }); k.camera.updateProjectionMatrix(); }
    if (out) c.set(p.x, 0, p.z); else c.set(0, 0, 0); const t = (2 * h) / k.mapSize.width; // whole texels, so that edges do not crawl
    const a = Math.round(c.dot(X) / t) * t, b = Math.round(c.dot(Y) / t) * t, d = c.dot(Z); c.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Z, d); moving.aim(c, dir); k.needsUpdate = true;
    // the very sharp one lies in front of the visitor and holds only who can throw a shadow into it
    ctx.camera.getWorldDirection(front); front.y = 0; if (front.lengthSq() > 1e-6) front.normalize(); c.set(p.x, p.y - 0.7, p.z).addScaledVector(front, AHEAD); const f = (2 * HAND) / close.shadow.mapSize.width, x = Math.round(c.dot(X) / f) * f, y = Math.round(c.dot(Y) / f) * f, z = c.dot(Z);
    c.set(0, 0, 0).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z); closeAt.value.copy(c); close.aim(c, dir); close.shadow.needsUpdate = true;
    for (const o of things) { const q = o.children[0]?.position, on = o.children.length ? Math.abs(q.dot(X) - x) < HAND + TALL && Math.abs(q.dot(Y) - y) < HAND + TALL : !out; if (o.userData.close !== on) { o.userData.close = on; o.traverse((m) => { if (on) m.layers.enable(CLOSE); else m.layers.disable(CLOSE); }); } }
  };
}
