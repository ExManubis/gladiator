// The people library: bodies, dress, levels of detail and movement for huge crowds. How to use it: docs/PEOPLE.md
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraViewMatrix, color, faceDirection, float, floor, fract, int, ivec2, max, min, mix, normalLocal, normalView, positionLocal, positionWorld, diffuseColor, reflectVector, smoothstep, step, texture, textureLoad, uniform, uniformArray, uv, varying, vec2, vec3, vec4, cameraPosition, pmremTexture } from 'three/tsl';
import { softLight, evidence, GRADE } from './materials.js';
import { getFile, PictureLoader } from './assets.js';
import { bakeClips, CLIPS, FPS, BONES } from './people_clips.js';

const DIR = 'assets/people/', SCALE = 2.6, MORPH = 0.25, BLEND = 0.35, RISE = 0.035; // BLEND: seconds to pass from one clip to the next
export const LODS = ['hero', 'mid', 'far'];

async function unpack(url, { verts: n, tris }, coloured) { // see pack_lod in tools/people/figure.py
  const res = await getFile(url); if (!res.ok) throw new Error(`people: ${url} ${res.status}`);
  const b = await new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(); let o = 0;
  const read = (T, len, plain) => { const a = new T(b.slice(o, o + len * T.BYTES_PER_ELEMENT)); o += len * T.BYTES_PER_ELEMENT; if (!plain) for (let i = 1; i < len; i++) a[i] += a[i - 1]; return a; };
  const pos = new Int16Array(n * 8), nor = new Int8Array(n * 8), tex = new Uint16Array(n * 2), skin = new Uint8Array(n * 12), put = (dst, stride, at, src) => { for (let i = 0; i < n; i++) dst[i * stride + at] = src[i]; };
  for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) put(pos, 8, k * 4 + c, read(Int16Array, n)); for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) put(nor, 8, k * 4 + c, read(Int8Array, n));
  for (let c = 0; c < 2; c++) put(tex, 2, c, read(Uint16Array, n, coloured)); for (let c = 0; c < 10; c++) put(skin, 12, c, read(Uint8Array, n)); for (let k = 0; k < 2; k++) { const a = read(Uint8Array, n); for (let i = 0; i < n; i++) pos[i * 8 + k * 4 + 3] = a[i] * 128; } // open sky over each point, standing and seated
  let morph = null; if (!coloured) { morph = new Int16Array(n * 8); for (let c = 0; c < 8; c++) put(morph, 8, c, read(Int16Array, n)); } const index = read(Uint16Array, tris * 3);
  return { pos, nor, tex, skin, morph, index, verts: n, tris };
}
// Two more numbers for the head, in the spare bytes of `skin`: how much scalp lies here, and how high on the head a hair is (0 nape, 1 crown).
// With them one figure can wear its hair short, thin or not at all, and in any colour. h: the head joint. y: heights above it, in metres.
const CROWN = 0.2, NAPE = 0.04;
function markHead(d, h) {
  const n = d.verts, k = SCALE / 32767, cards = [], P = new Float32Array(n * 3), near = new Uint8Array(n), tone = d.morph ? null : new Uint8Array(d.tex.buffer), light = [], lum = (i) => tone[i * 4] ** 2.2 + 2 * tone[i * 4 + 1] ** 2.2;
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) P[i * 3 + c] = d.pos[i * 8 + c] * k - h[c]; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y < -0.12 || y > 0.24 || Math.abs(x) > 0.14 || Math.abs(z) > 0.2) continue; near[i] = 1; if (tone && d.skin[i * 12 + 8] === 0) light.push(lum(i)); d.skin[i * 12 + 11] = Math.max(0, Math.min(1, Math.max((y + NAPE) / CROWN, z > 0.05 && y > 0.04 ? 0.85 : 0))) * 255; if (d.skin[i * 12 + 8] === 1 && d.skin[i * 12 + 9] > 127 && y > -0.05) cards.push(i); }
  const face = light.sort((a, b) => a - b)[(light.length * 0.8) | 0] ?? 1;
  for (let i = 0; i < n; i++) { if (!near[i] || d.skin[i * 12 + 8] !== 0) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let w = 0;
    if (cards.length > 60) { let m = 1; for (const j of cards) { const e = (P[j * 3] - x) ** 2 + (P[j * 3 + 1] - y) ** 2 + (P[j * 3 + 2] - z) ** 2; if (e < m) m = e; } w = (0.021 - Math.sqrt(m)) / 0.008; if (z > 0.05 && y < 0.07) w = 0; } // no hair on the face
    { const a = Math.abs(Math.atan2(x, z - 0.005)) * 57.3, line = a < 40 ? 0.1 : a < 66 ? 0.1 - (a - 40) * 0.0025 : a < 78 ? 0.035 - (a - 66) * 0.0015 : a < 128 ? 0.017 - (a - 78) * 0.0002 : 0.007 - (a - 128) * 0.0007; if (!(Math.abs(x) > 0.078 && y < 0.05)) w = Math.max(w, (y - line) / 0.012 + 0.5); if (tone && lum(i) < face * 0.3 && y > -0.05 && !(z > 0.06 && y > 0.01 && y < 0.09)) w = 1; if (w > 0.5 && tone) for (const c of [3, 7]) d.pos[i * 8 + c] = Math.max(d.pos[i * 8 + c], 24000); }
    d.skin[i * 12 + 10] = Math.max(0, Math.min(1, w)) * 255; }
}
function baseGeometry(d, coloured, share) {
  const g = share ?? {}; g.pos ??= new THREE.InterleavedBuffer(d.pos, 8); g.nor ??= new THREE.InterleavedBuffer(d.nor, 8); g.skin ??= new THREE.InterleavedBuffer(d.skin, 12); g.tex ??= coloured ? new THREE.BufferAttribute(new Uint8Array(d.tex.buffer), 4, true) : new THREE.BufferAttribute(d.tex, 2, true); g.index ??= new THREE.BufferAttribute(d.index, 1); if (d.morph) g.morph ??= new THREE.InterleavedBuffer(d.morph, 8);
  const o = new THREE.InstancedBufferGeometry(), I = (b, s, at) => new THREE.InterleavedBufferAttribute(b, s, at, true);
  o.setAttribute('position', I(g.pos, 4, 0)); o.setAttribute('posSit', I(g.pos, 4, 4)); o.setAttribute('normal', I(g.nor, 4, 0)); o.setAttribute('norSit', I(g.nor, 4, 4)); o.setAttribute(coloured ? 'tone' : 'uv', g.tex); o.setAttribute('bones', I(g.skin, 4, 0)); o.setAttribute('share', I(g.skin, 4, 4)); o.setAttribute('kind', I(g.skin, 4, 8)); if (g.morph) { o.setAttribute('morphA', I(g.morph, 4, 0)); o.setAttribute('morphB', I(g.morph, 4, 4)); } o.setIndex(g.index);
  return [o, g];
}
// Hair: colour as a tint of the outfit's own hair, up to 64 times as light (stored as a root), so that the same head can be black, fair or white.
export const packHair = (c) => { const a = Array.isArray(c) ? c : [c, c, c]; return pack(a.map((v) => Math.min(1, Math.sqrt(Math.max(0, v) / 64)))); }, CUT = { full: 0, short: 1, thin: 2, bald: 3 };
const pack = (c) => (Math.round(c[0] * 255) * 65536 + Math.round(c[1] * 255) * 256 + Math.round(c[2] * 255)), toRGB = (c) => (Array.isArray(c) ? c : (() => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; })());
const SKIN = [0.43, 0.25, 0.155]; // bare scalp
const unpackRGB = (f) => vec3(floor(f.div(65536)), floor(f.div(256)).mod(256), f.mod(256)).div(255).mul(2); // tints run from 0 to 2, 1 leaves the cloth as it is

// Sunlight on skin and cloth. Skin: the edge of the light turns red, because light travels sideways in it. Folds and creases
// that see little sky also see little sun; the shadow map is too coarse for them.
class PeopleLight extends THREE.PhysicalLightingModel {
  constructor(o) { super(); this.o = o; }
  direct(d, builder) {
    const { skin, cloth, open } = this.o, light = d.lightColor.mul(smoothstep(0.02, 0.5, open).mul(0.85).add(0.15)).toVar(), nl = normalView.dot(d.lightDirection).clamp().toVar();
    super.direct({ ...d, lightColor: light }, builder); const soft = vec3(nl.pow(0.72), nl.pow(0.98), nl.pow(1.1)).sub(nl).mul(skin), rough = nl.sqrt().mul(0.9).sub(nl).mul(cloth).mul(0.35);
    d.reflectedLight.directDiffuse.addAssign(light.mul(diffuseColor.rgb).div(Math.PI).mul(soft.add(rough)));
  }
}
// A small piece of woven wool, 4 cm wide: slope across, slope along, brightness. The threads are uneven, as spun by hand.
function weave(S = 256, N = 48) {
  const h = new Float32Array(S * S), a = new Uint8Array(S * S * 4), rnd = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }, T = Math.PI * 2 / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * N, v = y / S * N, i = Math.floor(u), j = Math.floor(v), over = (i + j) % 2, across = Math.sin((u - i) * Math.PI), along = Math.sin((v - j) * Math.PI), wa = 0.7 + 0.6 * rnd(i) + 0.3 * Math.sin(y * T * (1 + i % 3) + i), wb = 0.7 + 0.6 * rnd(j + 99) + 0.3 * Math.sin(x * T * (1 + j % 3) + j); h[y * S + x] = over ? across * (0.5 + 0.5 * along) * wa : along * (0.5 + 0.5 * across) * wb; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const at = (p, q) => h[((q + S) % S) * S + (p + S) % S], k = (y * S + x) * 4; a[k] = 128 - Math.max(-1, Math.min(1, (at(x + 1, y) - at(x - 1, y)) * 0.55)) * 110; a[k + 1] = 128 - Math.max(-1, Math.min(1, (at(x, y + 1) - at(x, y - 1)) * 0.55)) * 110; a[k + 2] = 70 + Math.min(1, h[y * S + x]) * 110; a[k + 3] = 255; }
  const soft = (cells, seed) => { const g = (i, j) => rnd(((i + cells) % cells) * 31.7 + ((j + cells) % cells) * 17.3 + seed), o = new Float32Array(S * S), e = (t) => t * t * (3 - 2 * t); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * cells, v = y / S * cells, i = Math.floor(u), j = Math.floor(v), p = e(u - i), q = e(v - j); o[y * S + x] = (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q; } return o; }, n1 = soft(8, 1), n2 = soft(21, 5), n3 = soft(64, 9);
  for (let i = 0; i < S * S; i++) a[i * 4 + 3] = Math.max(0, Math.min(255, (n1[i] * 0.4 + n2[i] * 0.32 + n3[i] * 0.28) * 255));
  const t = new THREE.DataTexture(a, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export async function loadPeople(ctx, { only } = {}) {
  const list = await (await getFile(`${DIR}people.json`)).json(), grid = ctx.light, loader = new PictureLoader(), env = ctx.mats?.bronze?.envMap ?? null, clock = uniform(0), outfits = {};
  ctx.updates?.push((dt, t) => { clock.value = t ?? clock.value + dt; });
  const tex = (n, srgb) => new Promise((ok, no) => loader.load(DIR + n, (t) => { t.anisotropy = 4; t.keep = /_mid_/.test(n) /* crowd.js takes these off the graphics card and back */; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, no));
  const hairs = {}, strands = (n) => (hairs[n] ??= tex(`hair_${n}.webp`, false)), cloth = weave();
  for (const m of list.outfits) {
    if (only && !only.includes(m.name)) continue; const o = (outfits[m.name] = { ...m, cache: {}, mats: {} });
    const c = bakeClips(m.joints, { groups: m.seated ? ['seat', 'both'] : ['both', 'fight'], toga: m.toga, cloak: m.cloak, shield: m.shield, pole: m.pole, wide: m.wide, seatUp: m.seatUp }), half = new Uint16Array(c.data.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(c.data[i]);
    const t = new THREE.DataTexture(half, c.width, c.height, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.once = true; t.needsUpdate = true; o.anim = t; o.clips = c.info; o.clipNames = Object.keys(c.info); o.table = uniformArray(o.clipNames.map((n) => new THREE.Vector4(c.info[n].start, c.info[n].frames, FPS, c.info[n].loop ? 1 : 0)), 'vec4'); o.bones = c.width; await new Promise((r) => setTimeout(r));
  }
  // Loads what one outfit needs at one level; asking twice costs nothing.
  const get = (name, lod) => { const o = outfits[name]; if (!o) throw new Error(`people: no outfit ${name}`); return (o.cache[lod] ??= (async () => { const far = lod === 'far', q = far ? [] : ['c', 'n', 'm'].map((k) => tex(`${name}_${lod}_${k}.webp`, k === 'c')); const [d, ...t] = await Promise.all([unpack(`${DIR}${name}_${lod}.bin`, o.lods[lod], far), ...q]); markHead(d, o.joints[5]); const [, share] = baseGeometry(d, far); return { d, share, tex: t, mat: material(o, lod, t, await (far ? null : strands(o.hairSheet))) }; })()); };

  function material(o, lod, [tc, tn, tm], hairTex, bake) {
    const far = lod === 'far', m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); m.name = `people ${o.name} ${lod}`;
    const i0 = attribute('i0', 'vec4'), i1 = attribute('i1', 'vec4'), i2 = attribute('i2', 'vec4'), i3 = attribute('i3', 'vec4'), i4 = attribute('i4', 'vec4'), kind = attribute('kind', 'vec4'), W = o.bones, hip = o.joints[0][1];
    const vN = varying(vec3(0), 'pN'), r0 = varying(vec3(0), 'pR0'), r1 = varying(vec3(0), 'pR1'), r2 = varying(vec3(0), 'pR2'), vS = varying(vec2(0), 'pS'), vK = varying(vec3(0), 'pK'), vT = varying(vec4(0), 'pT'), vU = varying(vec3(1), 'pU');
    m.positionNode = Fn(() => {
      const bones = attribute('bones', 'vec4').mul(255).add(0.5), share = attribute('share', 'vec4'), R0 = vec4(0).toVar(), R1 = vec4(0).toVar(), R2 = vec4(0).toVar(), S = vec2(0).toVar();
      const load = (x, y) => textureLoad(o.anim, ivec2(int(x), int(y)));
      const addClip = (clip, t, w) => { const c = o.table.element(int(clip.add(0.5))), f = t.mul(c.z), n = c.y, loop = f.sub(n.mul(floor(f.div(n)))), g = mix(min(max(f, 0), n.sub(1.001)), loop, c.w).toVar(), row = floor(g).add(c.x).add(0.5).toVar(), k = far ? float(0) : fract(g).toVar();
        for (let j = 0; j < (far ? 2 : 4); j++) { const b = floor(bones[['x', 'y', 'z', 'w'][j]]).mul(3).add(0.5).toVar(), s = (far ? share[['x', 'y'][j]].div(share.x.add(share.y)) : share[['x', 'y', 'z', 'w'][j]]).mul(w).toVar(); const one = (R, d) => R.addAssign(far ? load(b.add(d), row).mul(s) : mix(load(b.add(d), row), load(b.add(d), row.add(1)), k).mul(s)); one(R0, 0); one(R1, 1); one(R2, 2); }
        S.addAssign(load(float(W - 0.5), row).xy.mul(w)); };
      const speed = i2.x, T = clock.mul(speed).add(i1.w), since = clock.sub(i1.z), k = smoothstep(0, BLEND, since).toVar();
      addClip(i1.y, mix(since.mul(speed), T, o.table.element(int(i1.y.add(0.5))).w), k); If(k.lessThan(0.999), () => { addClip(i1.x, mix(float(99), T, o.table.element(int(i1.x.add(0.5))).w), k.oneMinus()); });
      const a = attribute('position', 'vec4'), b = attribute('posSit', 'vec4'), rest = mix(a.xyz, b.xyz, S.x).mul(SCALE).toVar();
      if (!far) { const A = attribute('morphA', 'vec4'), B = attribute('morphB', 'vec4'), q = fract(clock.mul(0.23).add(i1.w.mul(0.618)).add(i0.x.mul(3.7))), blink = float(1.5).sub(q.sub(0.5).abs().div(0.013)).clamp(0, 1); rest.addAssign(A.xyz.mul(i3.z).add(B.xyz.mul(S.y)).add(vec3(0, A.w, B.w).mul(blink)).mul(MORPH)); } // another face, an open mouth, a blink
      const n = mix(attribute('normal', 'vec4').xyz, attribute('norSit', 'vec4').xyz, S.x).toVar(); if (!far) rest.addAssign(n.mul(kind.z.mul(step(kind.x, 0.001)).mul(step(i4.w, 1.5)).mul(lod === 'mid' ? 0.006 : 0.003))); // the scalp comes up under the hair, or bright ground glitters through the gaps between the strands
      if (o.seated) rest.subAssign(n.mul(S.x.mul(S.x.oneMinus()).mul(4 * RISE)).mul(step(kind.x, 0.001)).mul(smoothstep(0.12, 0.2, rest.y)).mul(smoothstep(hip * 1.02, hip * 0.9, rest.y))); // legs draw in while rising, or knees and shins would come through the cloth
      const p = vec4(rest, 1).toVar(), q = vec3(R0.dot(p), R1.dot(p), R2.dot(p)).mul(i2.y).toVar(), cy = i0.w.cos(), sy = i0.w.sin();
      r0.assign(R0.xyz.mul(cy).add(R2.xyz.mul(sy))); r1.assign(R1.xyz); r2.assign(R2.xyz.mul(cy).sub(R0.xyz.mul(sy))); vN.assign(n); vS.assign(vec2(o.seated ? S.x : 1, mix(a.w, b.w, o.seated ? S.x : 1))); normalLocal.assign(vec3(r0.dot(n), r1.dot(n), r2.dot(n)).normalize());
      const reg = floor(kind.x.mul(255).add(0.5)).toVar(); const root = unpackRGB(i2.w).div(2), dye = root.mul(root).mul(64).toVar(), cut = i4.w, own = new THREE.Color(o.hair), keep = smoothstep(0.1, 0.2, kind.w).max(step(0.5, cut).oneMinus()).mul(smoothstep(far ? 0.76 : 0.6, far ? 0.92 : 0.74, kind.w).mul(step(1.5, cut)).oneMinus()).mul(step(cut, 2.5)).toVar(), scalp = kind.z.mul(step(reg, 0.5)).toVar(), H = vec3(own.r, own.g, own.b);
      const bare = vec3(...SKIN).mul(i2.z), coat = mix(bare, far ? H.mul(dye).mul(1.15).add(0.012) : H.mul(dye).mul(0.8).add(0.006), keep); // the scalp: skin, or covered with short hair
      vK.assign(vec3(kind.y.mul(keep.mul(0.5).add(0.5)), reg, i3.w)); vU.assign(vec3(1)); vT.assign(far ? attribute('tone', 'vec4') : vec4(coat.mul(scalp), scalp)); If(reg.lessThan(0.5), () => { vU.assign(vec3(i2.z)); if (far) { vU.assign(mix(vec3(i2.z), vec3(1), scalp)); vT.assign(mix(vT, vec4(coat.max(0).pow(1 / 2.2), 1), scalp)); }
      }).ElseIf(reg.lessThan(1.5), () => { vU.assign(dye); }).ElseIf(reg.lessThan(2.5), () => { vU.assign(unpackRGB(i3.x)); }).ElseIf(reg.lessThan(3.5), () => { vU.assign(unpackRGB(i3.y)); });
      return vec3(q.x.mul(cy).add(q.z.mul(sy)), q.y, q.z.mul(cy).sub(q.x.mul(sy))).add(i0.xyz);
    })();
    const reg = vK.y, is = (k) => step(k - 0.5, reg).mul(step(reg, k + 0.5)); let base, ao, rough, metal = float(0), n = vN; const card = step(0.3, vK.x), isSkin = is(0).mul(card.oneMinus()).toVar(), isEye = is(5).toVar(), isCloth = is(2).add(is(3)).mul(card.oneMinus()).toVar();
    if (far) { base = vT.rgb.pow(2.2); ao = mix(vS.y, float(0.85), card); rough = float(0.88); } else {
      const kept = vK.x.sub(0.5).mul(2), c = texture(tc), q = texture(tm), h = texture(hairTex, uv()); base = c.rgb; ao = mix(mix(vS.y, q.r, vS.x), 0.85, vT.w); rough = q.g; metal = q.b.mul(card.oneMinus()); n = mix(vN.normalize(), texture(tn).rgb.mul(2).sub(1).normalize(), vS.x.mul(card.oneMinus()).mul(0.85).add(card.oneMinus().mul(0.15)));
      if (!bake) { const w = texture(cloth, uv().div(o.texel * 0.62 * 0.04)), T = n.cross(vec3(0.3, 0.2, 0.9)).normalize(), d = w.xy.sub(128 / 255).mul(1.5).mul(isCloth); n = n.add(T.mul(d.x)).add(n.cross(T).mul(d.y)).normalize(); base = base.mul(mix(1, w.z.mul(0.5).add(0.75), isCloth));
        // Skin: blotches of blood and tan as wide as a hand, pores, and a shine that breaks up. Only some places are wet.
        const metre = uv().div(o.texel * 0.62), broad = texture(cloth, metre.div(0.31)).a.sub(0.5), fine = texture(cloth, metre.div(0.045).add(0.37)).a.sub(0.5), wet = smoothstep(0.06, 0.2, broad.add(fine.mul(0.35)));
        base = base.mul(mix(vec3(1), vec3(1.0, 0.86, 0.8).pow(broad.mul(3.2)).mul(fine.mul(0.22).add(broad.mul(0.3)).add(1)), isSkin)); rough = mix(rough, rough.mul(0.45).add(0.4).sub(wet.mul(o.seated ? 0.03 : 0.13)).add(fine.mul(0.35)).clamp(0.36, 0.95), isSkin); rough = mix(rough, rough.max(0.9), isCloth);
      } // threads, seen from about a metre
      base = mix(base, color(o.hair).mul(h.r.mul(h.r).mul(2.6).add(h.r.mul(0.55)).add(0.03)), card); ao = mix(ao, float(0.8), card); rough = mix(rough, h.r.mul(-0.35).add(0.86), card); n = n.add(n.cross(vec3(0.2, 1, 0.1)).mul(h.r.sub(0.45)).mul(card).mul(0.9)).normalize(); // strands catch the light one by one
     
      const cover = h.a.mul(smoothstep(0.15, 0.75, kept)); m.opacityNode = mix(float(1), cover.mul(1.15).clamp(0, 1), card); m.alphaToCoverage = true; m.maskShadowNode = card.lessThan(0.5).or(cover.greaterThan(0.5)); // hair ends in fine points. No alphaTest: three would turn the soft edge into a hard one
    }
    const world = vec3(r0.dot(n), r1.dot(n), r2.dot(n)).normalize().mul(card.greaterThan(0.5).select(float(1), faceDirection)), view = cameraPosition.sub(positionWorld).normalize(); m.normalNode = cameraViewMatrix.mul(vec4(world, 0)).xyz.normalize();
    if (bake) { // flat pictures for tools/people/impostor.js: colour, or the direction in the picture plus which tint applies
      const b = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); b.positionNode = m.positionNode; b.opacityNode = m.opacityNode; b.alphaTest = 0.5; b.toneMapped = false; const v = cameraViewMatrix.mul(vec4(world, 0)).xyz.normalize();
      b.outputNode = bake === 'colour' ? vec4(base.mul(ao.mul(0.7).add(0.3)).pow(1 / 2.2), 1) : vec4(v.x.mul(0.5).add(0.5), v.y.mul(0.5).add(0.5), is(2).add(isSkin.mul(0.5)), 1); return b;
    }
    base = base.mul(vU); if (!far) base = base.mul(vT.w.oneMinus()).add(vT.rgb); const dirt = vK.z.mul(isSkin.mul(0.6).add(isCloth)).mul(ao.mul(-0.5).add(0.9)); base = base.mul(mix(vec3(1), vec3(0.62, 0.52, 0.4), dirt.clamp(0, 1)));
    const g = color(GRADE['ARDS'.indexOf(o.grade)]); m.colorNode = mix(base, g.mul(base.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82)); m.roughnessNode = rough; m.metalnessNode = metal;
    m.setupLightingModel = () => new PeopleLight({ skin: isSkin, cloth: isCloth, open: ao });
    // The same baked soft light as the building. Light that has bounced inside a fold takes on the colour of the cloth.
    const L = softLight(grid, 0.3, world).light, open = ao.mul(faceDirection.lessThan(0).select(float(0.6), float(1))).clamp(0.06, 1), c = m.colorNode, bounce = open.div(c.mul(open.oneMinus()).oneMinus()), nv = world.dot(view).clamp(0, 1).toVar();
    let glow = c.mul(L.div(Math.PI)).mul(bounce).mul(metal.oneMinus()); glow = glow.mul(mix(vec3(1), vec3(1.10, 0.98, 0.94), isSkin)); // skin lets a little red through
    glow = glow.add(L.div(Math.PI).mul(vec3(0.052, 0.047, 0.042)).mul(world.y.mul(0.5).add(0.5).pow(2)).mul(is(1)).mul(evidence.oneMinus())); // hair shines a little even in the shade
    glow = glow.add(c.mul(L.div(Math.PI)).mul(nv.oneMinus().pow(3)).mul(isCloth).mul(open).mul(0.35)); // the fuzz of wool
    if (env && !far) { const F = c.mul(metal).add(metal.oneMinus().mul(nv.oneMinus().pow(5).mul(rough.oneMinus()).mul(0.6).add(0.035))); glow = glow.add(pmremTexture(env, reflectVector, rough).rgb.mul(F).mul(isCloth.oneMinus()).mul(card.mul(0.8).oneMinus()).mul(open).mul(L.g.mul(0.8).clamp(0, 1))); }
    m.emissiveNode = glow; m.aoNode = null; o.mats[lod] = m; return m;
  }

  // One draw call for many people in the same outfit. Returns a mesh; set people with .setPerson(i, {...}) or write the arrays and call .touch().
  async function makeInstanced(name, lod, count) {
    const r = await get(name, lod), o = outfits[name], far = lod === 'far', [g] = baseGeometry(r.d, far, r.share), a = new Float32Array(count * 16), ib = new THREE.InstancedInterleavedBuffer(a, 16); for (let k = 0; k < 4; k++) g.setAttribute(`i${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); const more = new Float32Array(count * 4), xb = new THREE.InstancedBufferAttribute(more, 4); g.setAttribute('i4', xb); g.instanceCount = count;
    const m = new THREE.Mesh(g, r.mat); m.more = more; m.name = `people ${name} ${lod}`; m.castShadow = lod !== 'far'; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.data = a;
    m.setPerson = (i, p) => { const k = i * 16, id = (c) => { const n = o.clipNames.indexOf(c); if (n < 0) throw new Error(`people: ${name} has no clip ${c}`); return n; }; const c = id(p.clip ?? (o.seated ? 'sit_idle' : 'stand_idle')); a.set([p.x ?? 0, p.y ?? 0, p.z ?? 0, p.yaw ?? 0, c, c, -1e3, p.phase ?? 0, p.speed ?? 1, p.scale ?? 1, p.skin ?? 1, packHair(p.hair ?? 1), pack((p.cloth ? toRGB(p.cloth) : [1, 1, 1]).map((v) => Math.min(1, v / 2))), pack((p.cloth2 ? toRGB(p.cloth2) : [1, 1, 1]).map((v) => Math.min(1, v / 2))), p.face ?? 0, p.grime ?? 0], k); more[i * 4 + 3] = CUT[p.cut] ?? 0; };
    m.play = (i, clip, t = clock.value) => { const k = i * 16; a[k + 4] = a[k + 5]; a[k + 5] = o.clipNames.indexOf(clip); a[k + 6] = t; }; // cross-fades from the present clip
    m.touch = (from = 0, n = count) => { ib.clearUpdateRanges(); ib.addUpdateRange(from * 16, n * 16); ib.needsUpdate = true; xb.clearUpdateRanges(); xb.addUpdateRange(from * 4, n * 4); xb.needsUpdate = true; };
    m.bounds = (pad = 1.5) => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < g.instanceCount; i++) b.expandByPoint(v.set(a[i * 16], a[i * 16 + 1] + 0.8, a[i * 16 + 2])); g.boundingBox = b.expandByScalar(pad); g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); m.frustumCulled = true; };
    for (let i = 0; i < count; i++) m.setPerson(i, {}); ib.needsUpdate = true; return m;
  }
  // People further than about 45 m: one flat picture each, one draw call for all outfits together.
  let sheet; const IMP = list.impostors;
  async function makeImpostors(count) {
    if (!IMP) throw new Error('people: no impostor sheet'); sheet ??= Promise.all([tex('far_c.webp', true), tex('far_n.webp', false)]); const [tc, tn] = await sheet, g = new THREE.InstancedBufferGeometry(), a = new Float32Array(count * 12), ib = new THREE.InstancedInterleavedBuffer(a, 12);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let k = 0; k < 3; k++) g.setAttribute(`j${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); g.instanceCount = count;
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, side: THREE.DoubleSide }), j0 = attribute('j0', 'vec4'), j1 = attribute('j1', 'vec4'), j2 = attribute('j2', 'vec4'), [w, h] = IMP.size, ZOOM = uniformArray(IMP.zoom, 'float'), PIVOT = 0.925 /* m: the middle of the pictures impostor.mjs takes */, vR = varying(vec3(0), 'iR'), vU_ = varying(vec3(0), 'iU'), vF = varying(vec3(0), 'iF'), vC = varying(vec2(0), 'iC'), vT = varying(vec3(1), 'iT'), vQ = varying(float(1), 'iQ'), vB = varying(vec3(0), 'iB');
    m.positionNode = Fn(() => {
      const to = cameraPosition.sub(j0.xyz.add(vec3(0, 0.8, 0))).toVar(), f = to.normalize().toVar(), r = vec3(f.z, 0, f.x.negate()).normalize().toVar(), u = f.cross(r).toVar(), flat = f.xz.length();
      const az = f.x.atan(f.z).sub(j0.w).div(Math.PI * 2).mul(IMP.az), view = az.add(IMP.az * 4 + 0.5).floor().mod(IMP.az), el = f.y.div(flat).atan(), row = step((IMP.el[0] + IMP.el[1]) / 2, el); // which picture faces the camera
      const beat = clock.mul(j1.z).add(j1.w), pose = j1.y.lessThan(100).select(j1.y.add(step(0.5, fract(beat))), j1.y.sub(100)).toVar(), zoom = ZOOM.element(int(pose.add(0.5))), cell = j1.x.mul(IMP.poses).add(pose).mul(IMP.az * 2).add(row.mul(IMP.az)).add(view).toVar(), cx = cell.mod(IMP.cols), cy = floor(cell.div(IMP.cols)), p = positionLocal.xy.toVar();
      vC.assign(vec2(cx.add(p.x.add(0.5).mul(1 - 2 * IMP.pad)).add(IMP.pad).div(IMP.cols), cy.add(1).sub(p.y.mul(1 - 2 * IMP.pad).add(IMP.pad)).div(IMP.rows).oneMinus())); vR.assign(r); vU_.assign(u); vF.assign(f); vT.assign(unpackRGB(j2.x)); vQ.assign(j2.y); vB.assign(j0.xyz.add(vec3(0, 0.7, 0)));
      const sway = clock.mul(0.9).add(j1.w.mul(6.28)).sin().mul(0.012), k = j2.z; normalLocal.assign(f);
      return j0.xyz.add(r.mul(p.x.mul(w * (1 - 2 * IMP.pad)).mul(zoom).add(sway.mul(p.y)).mul(k))).add(u.mul(p.y.mul(h * (1 - 2 * IMP.pad)).add(h * IMP.pad).mul(zoom).add(IMP.base - PIVOT).mul(k))).add(vec3(0, PIVOT, 0).mul(k));
    })();
    const c = texture(tc, vC), q = texture(tn, vC), nx = q.r.mul(2).sub(1), ny = q.g.mul(2).sub(1), nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0.02).sqrt(), n = vR.mul(nx).add(vU_.mul(ny)).add(vF.mul(nz)).normalize(), skinW = smoothstep(0.25, 0.5, q.b).mul(smoothstep(1, 0.75, q.b)), clothW = smoothstep(0.7, 0.95, q.b), hairW = smoothstep(0.1, 0.2, q.b).mul(smoothstep(0.42, 0.32, q.b));
    m.opacityNode = c.a; m.alphaTest = 0.4; m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize(); const base = c.rgb.mul(mix(vec3(1), vT, clothW)).mul(mix(vec3(1), vec3(0.042, 0.027, 0.018).div(IMP.hair), hairW)).mul(mix(float(1), vQ, skinW)); m.colorNode = mix(base, color(GRADE[1]).mul(base.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82));
    const soft = softLight(grid, 0.3, n).light.div(Math.PI).mul(0.85); m.emissiveNode = m.colorNode.mul(soft);
    const o = new THREE.Mesh(g, m); o.name = 'people far'; o.receiveShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.data = a; const ST = IMP.states;
    o.setPerson = (i, p) => { const s = ST[p.state ?? 'idle'], n = IMP.outfits.indexOf(p.outfit); if (n < 0 || !s) throw new Error(`people: no far picture of ${p.outfit} ${p.state}`); a.set([p.x ?? 0, p.y ?? 0, p.z ?? 0, p.yaw ?? 0, n, s[1] ? s[0] : s[0] + 100, s[1] * (p.speed ?? 1), p.phase ?? 0, pack((p.cloth ? toRGB(p.cloth) : [1, 1, 1]).map((v) => Math.min(1, v / 2))), p.skin ?? 1, p.scale ?? 1, 0], i * 12); };
    o.play = (i, state) => { const s = ST[state], k = i * 12; a[k + 5] = s[1] ? s[0] : s[0] + 100; a[k + 6] = s[1]; }; o.touch = (from = 0, n = count) => { ib.clearUpdateRanges(); ib.addUpdateRange(from * 12, n * 12); ib.needsUpdate = true; };
    o.bounds = (pad = 1.5) => { const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < g.instanceCount; i++) b.expandByPoint(v.set(a[i * 12], a[i * 12 + 1] + 0.8, a[i * 12 + 2])); g.boundingBox = b.expandByScalar(pad); g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); o.frustumCulled = true; }; return o;
  }
  // One person, for the arena and for close views. Same parts as above, with a simple player.
  async function makeFigure(name, lod = 'hero') {
    const m = await makeInstanced(name, lod, 1), o = outfits[name], st = { x: 0, y: 0, z: 0, yaw: 0, clip: null, until: Infinity };
    return { mesh: m, outfit: o, place(x, y, z, yaw = st.yaw) { Object.assign(st, { x, y, z, yaw }); m.data[0] = x; m.data[1] = y; m.data[2] = z; m.data[3] = yaw; m.touch(); }, set(p) { m.setPerson(0, { ...st, ...p, clip: p.clip ?? st.clip ?? undefined }); Object.assign(st, p); m.touch(); },
      play(clip, t = clock.value) { m.play(0, clip, t); m.touch(); st.clip = clip; const c = o.clips[clip]; st.until = c.loop ? Infinity : t + c.len; }, get clip() { return st.clip; }, get done() { return clock.value >= st.until; }, get position() { return st; },
      // moves along with walking clips; call once a frame if the figure should travel
      travel(dt) { const c = o.clips[st.clip]; if (!c) return; const f = c.speed * dt, s = c.side * dt; if (f || s) this.place(st.x + Math.sin(st.yaw) * f + Math.cos(st.yaw) * s, st.y, st.z + Math.cos(st.yaw) * f - Math.sin(st.yaw) * s); if (clock.value >= st.until && c.next) this.play(c.next); } };
  }
  // One person whose bones are written from outside each frame (src/arena.js): .rows holds 3 texels a bone, .post() sends them. All levels share one place and one pose.
  async function makeLive(name, lods, { bones = BONES.length, skinOf } = {}) {
    const o = outfits[name], W = bones * 3 + 1, rows = new Uint16Array(W * 8), t = new THREE.DataTexture(rows, W, 2, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    const live = { ...o, anim: t, bones: W, mats: {}, table: uniformArray([new THREE.Vector4(0, 1, 0, 1)], 'vec4') }, a = new Float32Array(16), ib = new THREE.InstancedInterleavedBuffer(a, 16), one = pack([0.5, 0.5, 0.5]); a.set([0, 0, 0, 0, 0, 0, -1e3, 0, 1, 1, 1, packHair(1), one, one, 0, 0]); ib.setUsage(THREE.DynamicDrawUsage);
    const meshes = await Promise.all(lods.map(async (lod) => { const r = await get(name, lod), far = lod === 'far', [g] = baseGeometry(r.d, far, skinOf ? { ...r.share, skin: new THREE.InterleavedBuffer(skinOf(r.d, o), 12) } : r.share); for (let k = 0; k < 4; k++) g.setAttribute(`i${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); g.setAttribute('i4', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.instanceCount = 1; const m = new THREE.Mesh(g, material(live, lod, r.tex, far ? null : await strands(o.hairSheet))); m.name = `people ${name} live ${lod}`; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; return m; }));
    return { outfit: o, meshes, rows, data: a, post() { t.needsUpdate = true; ib.needsUpdate = true; }, tint(p) { if (p.skin) a[10] = p.skin; if (p.hair) a[11] = packHair(p.hair); if (p.cloth) a[12] = pack(toRGB(p.cloth).map((v) => Math.min(1, v / 2))); if (p.scale) a[9] = p.scale; } };
  }
  return { outfits, lods: LODS, clips: CLIPS, blend: BLEND, states: IMP?.states, farOutfits: IMP?.outfits ?? [], clock, get, makeInstanced, makeLive, makeImpostors, makeFigure, grid, bakeMaterial: async (n, how) => { const r = await get(n, 'mid'); return material(outfits[n], 'mid', r.tex, await strands(outfits[n].hairSheet), how); } };
}
