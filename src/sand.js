// What the men do to the sand. Feet, scuffs, rake teeth and falling bodies are pressed into one picture of the ground round the visitor, which
// the sand in materials.js reads once: red and green the slope, blue how light the ground is, alpha how much of the old surface is left.
// Then dust and thrown grains, motes in the air, and the shade that a man keeps from the sky. Marks fade and give way to new ones.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cameraViewMatrix, color, cos, exp, float, instanceIndex, max, mix, mrt, mx_noise_float, normalLocal, positionGeometry, positionWorld, sin, smoothstep, step, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { softLight } from './softlight.js';
import { sunDirection } from './sun.js';

const SPAN = 18, TEXELS = 1904, STEEP = 1.3, BEND = 1.6; // metres and texels of the picture; the greatest slope it can hold; how much closer the texels lie at the visitor's feet: 3.5 mm there, 6 mm at 2 m, 20 mm at the rim
const COUNT = 1600, LAST = 300, REACH = 1.5, ASIDE = 1.6; // marks kept; seconds until one is blown over; how much larger than the thing itself its patch is drawn; and that of a foot sideways, which may have turned
const MEN = 10;                                   // men whose shade against the sky is worked out
export const MARK = { foot: 0, rake: 1, drag: 2, body: 3 };

// ---- read by materials.js
const target = new THREE.RenderTarget(TEXELS, TEXELS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); target.texture.colorSpace = THREE.NoColorSpace; target.texture.anisotropy = 8; target.texture.name = 'tracks';
const middle = uniform(new THREE.Vector2()), on = uniform(0), men = uniformArray(Array.from({ length: MEN }, () => new THREE.Vector4(0, 0, 1, 0)), 'vec4');
// From -1 to 1 over the picture: a place on the ground to a place in the picture, and back.
const bent = (r) => r.mul(1 + BEND).div(r.abs().mul(BEND).add(1)), straight = (v) => v.div(float(1 + BEND).sub(v.abs().mul(BEND)));
// slope: how the ground leans, light: 1 for untouched ground, gone: 0 to 1. shift: metres to read aside; the grains move the edge of a print by some millimetres, so it crumbles finer than the texels
export function tracks(shift = vec2(0)) {
  const r = positionWorld.xz.add(shift).sub(middle).div(SPAN / 2), t = texture(target.texture, bent(r).mul(0.5).add(0.5)).toVar(), k = smoothstep(1, 0.84, max(r.x.abs(), r.y.abs())).mul(on).toVar();
  return { slope: t.xy.sub(0.5).mul(2 * STEEP).mul(k), light: mix(float(1), t.z.mul(1.25), k), gone: t.w.oneMinus().mul(k) };
}
// Share of the light of the sky that the men leave to the ground beside them: a pillar of 0.3 m takes away what it hides.
export const underMen = Fn(() => { const p = positionWorld.xz; let a = float(1); for (let i = 0; i < MEN; i++) { const m = men.element(i), d = p.sub(m.xy).length().div(m.z); a = a.mul(d.mul(d).mul(-1.6).exp().mul(0.3).add(d.mul(-1.4).exp().mul(0.2)).mul(m.w).oneMinus()); } return a; });

// ---- the ground
export function makeTracks(ctx) {
  const a = new Float32Array(COUNT * 8), ib = new THREE.InstancedInterleavedBuffer(a, 8), g = new THREE.InstancedBufferGeometry(), now = uniform(0), head = uniform(0), fresh = uniform(COUNT), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); ib.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('m0', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('m1', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = COUNT;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide }), m0 = attribute('m0', 'vec4'), m1 = attribute('m1', 'vec4'), vP = varying(vec4(0), 'trP'), vS = varying(vec4(0), 'trS'), vD = varying(vec2(0), 'trD'), vA = varying(float(0), 'trA'), vO = varying(float(0), 'trO'); m.name = 'tracks'; m.toneMapped = false; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  m.vertexNode = Fn(() => {
    const p = positionGeometry.xz.mul(m1.xy).mul(vec2(step(m1.z, 0.5).mul(ASIDE - 1).add(1), 1)).mul(REACH), c = cos(m0.z), s = sin(m0.z), w = m0.xy.add(vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s)))), u = bent(w.sub(middle).div(SPAN / 2)), back = head.sub(float(instanceIndex)).add(COUNT).mod(COUNT), rank = back.div(COUNT), age = now.sub(m0.w);
    vP.assign(vec4(u, m0.xy)); vS.assign(vec4(m1.x, m1.y, m1.z, m1.w)); vD.assign(vec2(c, s)); vA.assign(smoothstep(1, 0.75, rank).mul(smoothstep(LAST, LAST * 0.2, age)).mul(step(age, LAST))); vO.assign(smoothstep(10, LAST * 0.8, age)); return vec4(u.x, u.y.negate(), 0.5, 1).add(vec4(9, 0, 0, 0).mul(max(step(fresh, back.add(0.5)), step(LAST, age), step(m1.x, 0.0001))));
  })();
  // height of the pressed ground in metres at p, right and forwards from the middle of the thing
  const W = vS.x, L = vS.y, kind = vS.z, seed = vS.w, bowl = (d, deep, rim) => smoothstep(1.12, 0.45, d).mul(-deep).add(exp(d.sub(1.28).div(0.2).pow2().negate()).mul(rim));
  const height = (p) => {
    const q = p.div(vec2(W, L)).toVar(), wob = mx_noise_float(vec3(q.mul(2.3), seed.mul(17))).toVar(), way = step(0.5, seed).mul(2).sub(1), x = q.x.mul(way); // the sign says left or right foot; x grows towards its outer edge
    // A bare sole: heel, ball and the outer edge between them, each a bowl of its own. The edge breaks into crumbs, the rim stands up only here and there, no two are as deep;
    // two in five turned on the ball and pushed sand aside. With time the walls slump and the hollow half fills.
    const crumb = mx_noise_float(vec3(p.mul(62), seed.mul(9))).toVar(), old = vO, g = (c, w) => q.y.sub(c).div(w).pow2().negate().exp(), part = (cx, cy, w, l) => vec2(x.sub(cx).div(w), q.y.sub(cy).div(l)).length(), join = (a, b) => { const h = b.sub(a).div(0.3).mul(0.5).add(0.5).clamp(0, 1); return mix(b, a, h).sub(h.mul(h.oneMinus()).mul(0.3)); };
    const d = join(join(part(0.0, -0.6, 0.72, 0.4), part(-0.04, 0.42, 1.0, 0.46)), part(0.3, -0.08, 0.5, 0.62)).add(wob.mul(0.09)).add(crumb.mul(mix(float(0.1), float(0.05), old))).toVar(), deep = mix(float(0.55), float(1.25), seed.mul(13.7).fract()).toVar(), press = g(-0.62, 0.3).mul(0.5).add(g(0.44, 0.3).mul(0.4)).add(0.5);
    const rim = exp(d.sub(1.2).div(0.17).pow2().negate()).mul(crumb.mul(1.3).add(wob.mul(1.2)).add(0.55).max(0)).mul(mix(float(0.009), float(0.0055), old)), turned = step(0.6, seed.mul(7.31).fract()).mul(old.mul(-0.6).add(1)), sideways = x.sub(0.4).div(1.2).clamp(0, 1).toVar(), swept = vec2(x.sub(sideways.mul(1.2).add(0.4)).div(0.5), q.y.sub(0.42).add(sideways.mul(0.3)).div(0.3)).length();
    const foot = smoothstep(1.1, mix(float(0.5), float(0.05), old), d).mul(press).mul(deep).mul(mix(float(-0.024), float(-0.012), old)).add(rim.mul(deep)).add(g(0.76, 0.05).mul(smoothstep(1.0, 0.7, d)).mul(old.oneMinus()).mul(0.005)).add(smoothstep(1.1, 0.4, swept).mul(sideways.mul(-0.6).add(1)).mul(-0.009).add(vec2(x.sub(1.95).div(0.3), q.y.sub(0.1).div(0.34)).length().pow2().negate().exp().mul(crumb.mul(0.8).add(1)).mul(0.011)).mul(turned));
    const teeth = q.x.mul(28.3).add(wob.mul(0.8)).cos().mul(0.0065).mul(smoothstep(1, 0.7, q.y.abs())).mul(smoothstep(1.06, 0.98, q.x.abs()));
    const drag = bowl(vec2(q.x, q.y.abs().sub(0.72).max(0).mul(3.4)).length().add(wob.mul(0.25)), 0.012, 0.009).add(vec2(q.x.div(1.1), q.y.sub(1.08).mul(4)).length().pow2().negate().exp().mul(0.016));
    const body = bowl(q.length().add(wob.mul(0.5)), 0.026, 0.012).add(mx_noise_float(vec3(p.mul(9), seed)).mul(0.012).mul(smoothstep(1.3, 0.8, q.length())));
    return mix(mix(foot, teeth, step(0.5, kind)), mix(drag, body, step(2.5, kind)), step(1.5, kind)).add(crumb.mul(0.0011));
  };
  m.fragmentNode = Fn(() => {
    const g = straight(vP.xy).mul(SPAN / 2).add(middle).sub(vP.zw).toVar(), p = vec2(g.x.mul(vD.x).sub(g.y.mul(vD.y)), g.x.mul(vD.y).add(g.y.mul(vD.x))).toVar(), e = 0.004, h = height(p).toVar(), dx = height(p.add(vec2(e, 0))).sub(h).div(-e), dz = height(p.add(vec2(0, e))).sub(h).div(-e), c = vD.x, s = vD.y, w = vec2(dx.mul(c).add(dz.mul(s)), dz.mul(c).sub(dx.mul(s))).mul(0.85).clamp(-STEEP, STEEP).toVar();
    const d = p.div(vec2(W.mul(step(kind, 0.5).mul(ASIDE - 1).add(1)), L)), edge = mix(smoothstep(1.42, 1.1, max(d.x.abs(), d.y.abs())), smoothstep(1.06, 0.86, max(d.x.abs(), d.y.abs())), step(0.5, kind).mul(step(kind, 1.5))), whole = edge.mul(vA).mul(mix(float(0.92), float(0.6), step(0.5, kind).mul(step(kind, 1.5))));
    const light = h.mul(mix(float(7.5), float(4), vO)).add(1).clamp(0.8, 1.06); // a hollow sees less of the sky, and the sand turned up in a fresh one is not yet bleached: that is what is left of a print with the sun behind the eye
    return vec4(w.div(2 * STEEP).add(0.5), light.div(1.25), whole);
  })();
  const mesh = new THREE.Mesh(g, m), clear = new THREE.Color(0.5, 0.5, 0.8), was = new THREE.Color(); mesh.frustumCulled = false; scene.add(mesh); let i = 0, added = 0, wait = 0, rest = 0;
  return {
    info: { draws: 1, triangles: COUNT * 2 },
    add(kind, x, z, yaw, w, l, seed = Math.random(), t = now.value) { const o = i * 8; a[o] = x; a[o + 1] = z; a[o + 2] = yaw; a[o + 3] = t; a[o + 4] = w; a[o + 5] = l; a[o + 6] = kind; a[o + 7] = seed; head.value = i; i = (i + 1) % COUNT; ib.needsUpdate = true; added++; if (t > now.value - 30) ctx.sandBlood?.mark(kind, x, z, yaw, w, l, seed); },
    // New marks are laid over the picture, at most ten times a second. All are drawn again only when the visitor has gone some way, and now and then to let the old ones fade.
    update(dt, t = now.value) {
      now.value = t; wait -= dt; rest -= dt; const r = ctx.renderer, c = ctx.camera.position, all = rest < 0 || Math.max(Math.abs(c.x - middle.value.x), Math.abs(c.z - middle.value.y)) > 2; if (wait > 0 || !(added || all)) return; wait = 0.1;
      if (all) { const q = (SPAN / TEXELS) * 16; middle.value.set(Math.round(c.x / q) * q, Math.round(c.z / q) * q); rest = 12; } fresh.value = all ? COUNT : added; added = 0; // whole texels, so that nothing swims
      const back = r.getRenderTarget(), m = r.getMRT(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(was); r.setMRT(null); r.setRenderTarget(target); r.setClearColor(clear, 1); r.autoClear = all; r.render(scene, eye); r.setRenderTarget(back); r.setMRT(m); r.setClearColor(was, alpha); r.autoClear = auto; on.value = 1;
    },
    shade(list, y) { const v = men.array, c = ctx.camera.position, l = list.filter((m) => m.shown).sort((p, q) => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 - (q.x - c.x) ** 2 - (q.z - c.z) ** 2); for (let k = 0; k < MEN; k++) { const m = l[k]; if (m) v[k].set(m.x, m.z, 0.62, 1 - Math.min(1, Math.abs(m.y - y) / 0.5)); else v[k].w = 0; } },
  };
}

// ---- where a foot stands: the sand is pressed down under it and pushed up round it. One patch under each foot near the visitor
// multiplies the light of the ground: dark where sole and sand meet, fading over a hand's breadth. The edge itself is real: a low bank of the same sand round
// the sole, so that a foot sinks in and does not stand on top of a picture.
// Share of the light that a foot leaves to the sand d metres from its edge: tight and dark where they meet, a trace over a hand's breadth. The ground and the bank use the same, so that no line shows where one ends.
const contact = (d) => d.max(0).div(-0.006).exp().mul(0.5).oneMinus().mul(d.max(0).div(-0.022).exp().mul(0.2).oneMinus());
// What the pushed up edge does to the light of the sky, which has no direction and so shows no slope: its top stands free and is lighter, the ground at its outer foot sees less. This is what draws the edge in the shade of the man. v: metres from the sole
const crest = (v) => v.sub(0.017).div(0.011).pow2().negate().exp().mul(0.12).sub(v.sub(0.046).div(0.013).pow2().negate().exp().mul(0.06)).add(1);
const SOLES = 24, CLOSE = 0.24, HEAP = [0.014, 0.022, 0.0125], TURN = 22, ROWS = [-0.038, -0.006, 0.006, 0.017, 0.032, 0.052, 0.085]; // S  m  how far the patch reaches; the pushed up edge: where its top lies beside the sole, how wide it runs out, how high it is; pieces round the foot, rows across the edge
export function makeSoles(y, mats) {
  const a = new Float32Array(SOLES * 8), ib = new THREE.InstancedInterleavedBuffer(a, 8), g = new THREE.InstancedBufferGeometry(), s0 = attribute('s0', 'vec4'), s1 = attribute('s1', 'vec4'), vP = varying(vec2(0), 'soP'), vK = varying(vec3(0), 'soK'), vW = varying(float(0), 'soW'); ib.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('s0', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('s1', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = 0;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), sun = sunDirection(); m.name = 'soles'; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.mrtNode = mrt({ share: vec4(1) });
  // s0: heel x, z, ball x, z; s1: height of the heel and of the ball over the sand, half width
  m.positionNode = Fn(() => { const d = s0.zw.sub(s0.xy), l = d.length().max(0.01).toVar(), f = d.div(l).toVar(), p = positionGeometry.xz.mul(vec2(s1.z.add(CLOSE), l.mul(0.5).add(s1.z).add(CLOSE))).toVar(), c = s0.xy.add(s0.zw).mul(0.5); vP.assign(p); vW.assign(s1.z); vK.assign(vec3(s1.x, s1.y, l.mul(0.5))); const w = c.add(f.mul(p.y)).add(vec2(f.y, f.x.negate()).mul(p.x)); return vec3(w.x, y + 0.004, w.y); })();
  m.colorNode = Fn(() => {
    const along = vP.y.clamp(vK.z.negate(), vK.z), e = vec2(vP.x, vP.y.sub(along)).toVar(), r = e.length().max(1e-4).toVar(), rough = mx_noise_float(vec3(positionWorld.xz.mul(38), 2)).toVar(), piled = smoothstep(-0.45, 0.4, mx_noise_float(vec3(positionWorld.xz.mul(13), 7))).toVar(), ball = along.div(vK.z.max(0.01)).mul(0.5).add(0.5).toVar(), d = r.sub(vW).add(ball.mul(-0.008)).add(rough.mul(0.011)).toVar(); // a foot is wider at the ball
    const high = mix(vK.x, vK.y, ball).max(0), down = high.sub(0.03).max(0).div(-0.045).exp().toVar(), end = smoothstep(CLOSE, CLOSE * 0.45, d), dark = contact(d);
    return vec3(mix(vec3(1), vec3(dark).pow(vec3(1, 1.03, 1.08)), down.mul(end)).mul(piled.mul(0.06).add(0.97)).clamp(0.05, 1));
  })();
  const mesh = new THREE.Mesh(g, m); mesh.name = 'soles'; mesh.frustumCulled = false; mesh.renderOrder = 1; let n = 0;
  // The bank: rings of corners round heel and ball. u: way round the sole (its straight sides are the two gaps between the half circles), v: metres from the sole.
  let bank = null; if (mats) {
    const h = new THREE.InstancedBufferGeometry(), P = [], I = [], R = ROWS.length; for (let i = 0; i <= TURN; i++) { const half = TURN / 2, e = i < half ? 1 : -1, t = i === TURN ? 0 : (i % half) / (half - 1) * Math.PI + (e < 0 ? Math.PI : 0), w = i === TURN ? 1 : e; for (const v of ROWS) P.push(Math.cos(t), v, Math.sin(t) || 0, w); if (i) for (let j = 0; j + 1 < R; j++) { const a = (i - 1) * R + j, b = i * R + j; I.push(a, b + 1, a + 1, a, b, b + 1); } }
    h.setAttribute('ring', new THREE.BufferAttribute(new Float32Array(P), 4)); h.setAttribute('position', new THREE.BufferAttribute(new Float32Array((P.length / 4) * 3), 3)); h.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((P.length / 4) * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); h.setIndex(I); h.setAttribute('s0', g.getAttribute('s0')); h.setAttribute('s1', g.getAttribute('s1')); h.instanceCount = 0;
    const q = attribute('ring', 'vec4'), vS = varying(vec2(0), 'baS'), vV = varying(vec2(0), 'baV'), k = mats.make('sandBank', { tex: 'sand', second: true, rough: 0.96, vary: 0, bump: 1, off: 1.5, sand: true, arena: true, mound: { slope: vS, light: mix(float(1), contact(vV.x.sub(0.002)).mul(crest(vV.x)), vV.y) } }); k.side = THREE.FrontSide; k.polygonOffset = false;
    k.positionNode = Fn(() => {
      const d = s0.zw.sub(s0.xy), l = d.length().max(0.01).toVar(), f = d.div(l).toVar(), at = q.w.mul(l).mul(0.5), out = f.mul(q.z).add(vec2(f.y, f.x.negate()).mul(q.x)).toVar(), ball = q.w.mul(0.5).add(0.5), v = q.y, r = s1.z.add(ball.mul(0.007)).add(v), w = s0.xy.add(s0.zw).mul(0.5).add(f.mul(at)).add(out.mul(r)).toVar();
      const high = mix(s1.x, s1.y, ball).max(0), down = high.sub(0.045).max(0).div(-0.02).exp(), heap = mx_noise_float(vec3(w.mul(11), 7)).mul(1.1).add(0.85).add(q.z.mul(q.w).max(0).mul(0.3)).mul(down).toVar(), side = v.sub(HEAP[0]), wide = mix(float(HEAP[1]), float(0.058), step(v, HEAP[0])), t = side.div(wide), h = t.mul(t).negate().exp().mul(heap).mul(HEAP[2]).toVar(); // more is pushed up behind the heel and before the toes than at the sides
      vS.assign(out.mul(t.mul(2).div(wide).mul(h)).mul(smoothstep(0.085, 0.05, v)).clamp(-0.8, 0.8)); vV.assign(vec2(v, down)); return vec3(w.x, h.add(y - 0.0035), w.y);
    })();
    bank = new THREE.Mesh(h, k); bank.name = 'sand round the soles'; bank.frustumCulled = false; bank.receiveShadow = true; bank.castShadow = false;
  }
  return { mesh, bank, clear() { n = 0; }, add(h, b, wide) { if (n >= SOLES) return; const o = n++ * 8; a[o] = h.x; a[o + 1] = h.z; a[o + 2] = b.x; a[o + 3] = b.z; a[o + 4] = h.y - y; a[o + 5] = b.y - y; a[o + 6] = wide; }, done() { g.instanceCount = n; mesh.visible = n > 0; if (bank) { bank.geometry.instanceCount = n; bank.visible = n > 0; } ib.needsUpdate = true; } };
}

// ---- dust, thrown sand and motes
const quad = (g) => { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const facing = (c, size, q) => { const to = cameraPosition.sub(c).normalize(), r = vec3(to.z, 0, to.x.negate()).normalize(), up = to.cross(r); return c.add(r.mul(q.x.mul(size))).add(up.mul(q.y.mul(size))); };
export function makeDust(ctx, { count = 110, grains = 260, motes = 260, y = 0 } = {}) {
  const now = uniform(0), sun = uniform(ctx.sun ? new THREE.Vector3().copy(ctx.sun.position).normalize() : new THREE.Vector3(0, 1, 0)), group = new THREE.Group(); group.name = 'arena dust';
  const pool = (n) => { const a = new Float32Array(n * 8).fill(-1e3), ib = new THREE.InstancedInterleavedBuffer(a, 8), g = quad(new THREE.InstancedBufferGeometry()); ib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('d0', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('d1', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = n; let i = 0; return { g, put(...v) { a.set(v, i * 8); i = (i + 1) % n; ib.needsUpdate = true; } }; };
  // lit by the sun where the shadows leave it, and by the soft light of the place. Dust sends light on, most of it forwards: it glows against the sun.
  const lit = (m, tone, off) => { m.colorNode = color(tone); m.normalNode = cameraViewMatrix.mul(vec4(sun, 0)).xyz.normalize(); m.emissiveNode = m.colorNode.mul(softLight(ctx.light, off, vec3(0, 1, 0)).light).div(Math.PI); return m; };
  const add = (g, m, name, order) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; o.renderOrder = order; group.add(o); return o; };
  const d0 = attribute('d0', 'vec4'), d1 = attribute('d1', 'vec4');
  { // puffs. d0: place and time of birth; d1: speed x, z, size, rise
    const P = pool(count), m = lit(new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 }), '#d9bf94', 0.5), vA = varying(float(0), 'duA'), vC = varying(vec2(0), 'duC'), vS = varying(float(0), 'duS'), LIFE = 2.3; m.name = 'arena dust';
    m.positionNode = Fn(() => { const t = now.sub(d0.w), life = d1.z.mul(2.5).add(LIFE - 0.6), u = t.div(life), live = step(0, u).mul(step(u, 1)), slow = float(1).sub(t.mul(-3.4).exp()).div(3.4), c = d0.xyz.add(vec3(d1.x.mul(slow).add(t.mul(0.07)), slow.mul(d1.w).add(t.mul(0.03)), d1.y.mul(slow).add(t.mul(0.03)))).toVar(), size = d1.z.mul(slow.mul(3).add(0.35)).mul(live).toVar(); vA.assign(u.oneMinus().max(0).pow(2.2).mul(smoothstep(0, 0.05, u)).mul(live)); vC.assign(positionGeometry.xy); vS.assign(d0.x.mul(7.3).add(d0.z.mul(3.1)).add(d0.w)); normalLocal.assign(vec3(0, 1, 0)); return facing(c.add(vec3(0, size.mul(0.42), 0)), size, positionGeometry.xy.mul(vec2(1.15, 0.7))); })();
    const drift = vS.add(now.mul(0.25)), cloud = mx_noise_float(vec3(vC.mul(1.5), drift)).mul(0.9).add(mx_noise_float(vec3(vC.mul(3.9), drift.add(9))).mul(0.5)).add(0.5).clamp(0, 1), ball = smoothstep(1, 0, vC.length()), low = smoothstep(0, 0.1, positionWorld.y.sub(y)); m.opacityNode = ball.mul(ball).mul(cloud).mul(vA).mul(low).mul(0.8); add(P.g, m, 'arena dust', 6);
    group.puff = (t, x, y, z, vx, vz, size, up) => P.put(x, y, z, t, vx, vz, size, up);
  }
  { // grains: thrown, falling, gone when they land. d1: speed and size
    const P = pool(grains), m = lit(new THREE.MeshStandardNodeMaterial({ roughness: 1 }), '#a08660', 0.5); m.name = 'thrown sand';
    m.positionNode = Fn(() => { const t = now.sub(d0.w), c = d0.xyz.add(d1.xyz.mul(t)).sub(vec3(0, t.mul(t).mul(4.9), 0)), live = step(0, t).mul(step(d0.y.sub(0.03), c.y)).mul(step(t, 1.2)); normalLocal.assign(vec3(0, 1, 0)); return facing(c, d1.w.mul(live), positionGeometry.xy.add(positionGeometry.yx.mul(vec2(0.4, -0.3)))); })(); add(P.g, m, 'thrown sand', 0);
    group.throw = (t, x, y, z, vx, vy, vz, size) => P.put(x, y, z, t, vx, vy, vz, size);
  }
  if (motes) { // specks that hang in the air round the visitor, seen where the sun reaches them
    const g = quad(new THREE.InstancedBufferGeometry()), n = float(instanceIndex), h = (k) => n.mul(k).add(k * 7).sin().mul(4357.31).fract(), BOX = vec3(9, 3.4, 9), m = lit(new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 }), '#fff0d0', 0.9), vC = varying(vec2(0), 'moC'), vA = varying(float(0), 'moA'); g.instanceCount = motes; m.name = 'motes'; m.emissiveNode = vec3(0);
    m.positionNode = Fn(() => { const home = vec3(h(12.9898), h(78.233), h(37.719)).mul(BOX), go = vec3(now.mul(0.09), n.add(now.mul(0.21)).sin().mul(0.22), now.mul(0.05).add(n.mul(1.7).add(now.mul(0.17)).sin().mul(0.25))), r = home.add(go).sub(cameraPosition).mod(BOX).sub(BOX.mul(0.5)).toVar(), d = r.length(), c = r.add(cameraPosition); vC.assign(positionGeometry.xy); vA.assign(smoothstep(0.7, 1.6, d).mul(smoothstep(4.4, 2.6, d))); normalLocal.assign(vec3(0, 1, 0)); return facing(c, max(d.mul(0.0011), h(3.1).mul(0.0016).add(0.0014)), positionGeometry.xy); })();
    const see = positionWorld.sub(cameraPosition).normalize().dot(sun).mul(0.5).add(0.5); m.opacityNode = smoothstep(1, 0.2, vC.length()).mul(vA).mul(see.pow(3).mul(0.55).add(0.1)); add(g, m, 'motes', 7); group.motes = group.children.at(-1);
  }
  return { mesh: group, now, puff: group.puff, throw: group.throw, motes: group.motes };
}
