// Blood on what a man wears and carries: weapon, cloth and padding, metal, shield. See docs/GORE.md, "Kit".
//   const k = makeKitBlood(hero, { ctx });   hero: from src/hero.js. ctx.renderer draws the pictures; without it only the weapon is marked
//   k.soak([x, y, z], ml)   k.splash([x, y, z], dir, ml, spread)   k.blade(hit) or k.blade(0..1)   k.scratch(hit)
//   k.step(dt)   k.drips: [{ x, y, z, vx, vy, vz, ml }], what fell off in this step   k.clear()   k.dispose()
// The weapon has a small picture of its own, laid along the blade, one half for each side. It is worked out here: a film that stays where it was
// left, and drops that creep to the lowest point, gather at the edge and fall. Everything else is painted by the graphics card into pictures that
// use the layout (uv) of the kit's own pictures: in it every place of the kit occurs once. Red: how thick, green: when it became wet, so nothing
// has to be drawn while blood dries. Cuts and scratches are a short list of lines, sharp at every distance.
// All numbers are S (assumed), judged by eye. Lengths in metres, times in seconds, blood in millilitres.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, attribute, exp, float, fwidth, int, mix, mx_noise_float, normalGeometry, positionGeometry, positionView, smoothstep, step, texture, transformNormalToView, uniform, uniformArray, userData, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { LINEN } from './hero_body.js';
import { own } from './fight/marks.js';
import { paintInto } from './gore.js';

const SIZE = { worn: 896, arms: 1024, board: 896, helmet: 640 };         // side of each picture. Two bytes a point: 8.2 MB with their smaller forms
const UNIT = 2.5, SPAN = UNIT * 255;                                     // the clock in the pictures: one step, and all it can hold
const RATE = 12, BLADE_RATE = 15;                                        // how often pictures and blade are worked out, a second, and only while something moves
const DRY = { film: [14, 95], cloth: [70, 260] };                        // begins to dry and is dry: thin film on metal, cloth
const DEEP = [0.17, 0.0072, 0.0044], DRIED = [0.08, 0.0225, 0.01], FILM = [0.85, 4.6, 4.8]; // colours: thick, dry, what a thin film swallows
const CLOTH = { wet: [0.128, 0.0072, 0.0038], dry: [0.105, 0.028, 0.014], pale: [0.88, 0.4, 0.32], brown: [0.68, 0.4, 0.25], area: 0.0018, grow: 0.28, near: 0.075, most: 0.17, hold: 26 }; // area: square metres that one ml wets in folded linen. hold: a patch with more ml than this drips
const LINES = 12, ROWS = 2, BRUSH = 12;                                  // scratches of one picture at most, their rows, brushes in one go
const COLUMNS = 48;                                                      // of the picture of the weapon, worked out in one picture
const MANY = 12;                                                         // splashes worked out in one picture
const PATCHES = 14, RUNS = 30, REACH = 1.3;                              // most patches and runs at one time; how far drops fly to kit, metres
const SPREAD = 1500;                                                     // places a square metre where a flying drop can land
const CELL = 0.0008, DROPS = 44, PIN = 0.008, FULL = 0.034;             // blade: side of a cell, most drops, ml that stay where they are, ml that fall
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), v3 = (c) => vec3(c[0], c[1], c[2]), rnd = (a, b) => a + (b - a) * Math.random();
const V = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3(), G = new THREE.Vector3(), N1 = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), B1 = new THREE.Matrix4();
// smooth noise for the processor, -1..1
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const noise = (x, y, s) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, U = u * u * (3 - 2 * u), W = v * v * (3 - 2 * v); return (hash(a, b, s) * (1 - U) + hash(a + 1, b, s) * U) * (1 - W) + (hash(a, b + 1, s) * (1 - U) + hash(a + 1, b + 1, s) * U) * W; };
const up = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const raised = (n, height) => { const dx = positionView.dFdx(), dy = positionView.dFdy(), r1 = dy.cross(n), r2 = n.cross(dx), det = dx.dot(r1), g = det.sign().mul(height.dFdx().mul(r1).add(height.dFdy().mul(r2))); return det.abs().max(1e-9).mul(n).sub(g).normalize(); };
const layer = (base, t, dry) => mix(base.mul(exp(v3(FILM).mul(t).negate())), mix(v3(DEEP), v3(DRIED), dry), t.mul(-1.5).exp().oneMinus().mul(0.92)); // light goes through a thin film and comes back amber red

// ---- the kit of one kind as the painter sees it: all pieces of one picture in one shape, in metres of each piece. Shared by all men of that kind
const shapes = new Map();
function shapeOf(id, meshes, size) {
  const had = shapes.get(id); if (had) { had.users++; return had; }
  let nv = 0, nt = 0; for (const q of meshes) { nv += q.near.attributes.position.count; nt += q.near.index.count / 3; }
  const pos = [], tag = [], at = [], lin = [], tris = [], span = []; const E = new THREE.Vector3();
  for (const q of meshes) { const g = q.near, a = g.attributes, first = pos.length / 3, start = tris.length / 3; for (let i = 0; i < a.position.count; i++) { E.fromBufferAttribute(a.position, i).multiplyScalar(q.s0).add(q.t0); pos.push(E.x, E.y, E.z); E.fromBufferAttribute(a.normal, i).normalize(); tag.push(Math.round(E.x * 127), Math.round(E.y * 127), Math.round(E.z * 127), q.id); at.push(a.uv.getX(i), a.uv.getY(i)); lin.push(q.drinks ? q.drinks[Math.min(LINEN.size - 1, Math.floor(a.uv.getY(i) * LINEN.size)) * LINEN.size + Math.min(LINEN.size - 1, Math.floor(a.uv.getX(i) * LINEN.size))] / 255 : 0); }
    const X = g.index, count = new Map(), key = (i, j) => (i < j ? i * 131072 + j : j * 131072 + i); for (let f = 0; f < X.count; f += 3) { const t = [X.getX(f), X.getX(f + 1), X.getX(f + 2)]; tris.push(first + t[0], first + t[1], first + t[2]); for (let k = 0; k < 3; k++) { const e = key(t[k], t[(k + 1) % 3]); count.set(e, count.has(e) ? null : [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]); } }
    // a hem of two points of the picture round every island, or a thin clean line shows at each seam
    const w = 2 / size; for (const e of count.values()) { if (!e) continue; const [i, j, k] = e.map((x) => first + x), ux = at[j * 2] - at[i * 2], uy = at[j * 2 + 1] - at[i * 2 + 1], l = Math.hypot(ux, uy); if (l < 1e-6 || l > 0.2) continue; let nx = -uy / l, ny = ux / l; if (nx * (at[k * 2] - at[i * 2]) + ny * (at[k * 2 + 1] - at[i * 2 + 1]) > 0) { nx = -nx; ny = -ny; } const o = pos.length / 3; for (const p of [i, j]) { pos.push(pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2]); tag.push(tag[p * 4], tag[p * 4 + 1], tag[p * 4 + 2], q.id); at.push(at[p * 2] + nx * w, at[p * 2 + 1] + ny * w); lin.push(lin[p]); } tris.push(i, j, o, j, o + 1, o); }
    span[q.id] = { first, count: a.position.count, start, end: tris.length / 3 }; }
  // the part of the picture that this kit uses at all, u v and width height: only that is kept
  const win = [1, 1, 0, 0]; for (let i = 0; i < at.length; i += 2) for (let k = 0; k < 2; k++) { win[k] = Math.min(win[k], at[i + k]); win[k + 2] = Math.max(win[k + 2], at[i + k]); } for (let k = 0; k < 2; k++) { const a = Math.max(0, Math.floor(win[k] * size) - 4), e = Math.min(size, Math.ceil(win[k + 2] * size) + 4), n = Math.min(size, Math.ceil((e - a) / 4) * 4), o = Math.min(a, size - n); win[k] = o / size; win[k + 2] = n / size; }
  const Pn = new Float32Array(pos), Tn = new Int8Array(tag), An = new Float32Array(at), Ln = new Float32Array(lin), nT = tris.length / 3, index = new Uint32Array(tris.length); let mean = [];
  // neighbours together, in bundles of 48 triangles with a ball round each: a brush looks at the balls only
  for (const s of span) { if (!s) continue; const list = []; for (let t = s.start; t < s.end; t++) { let k = 0; for (let c = 0; c < 3; c++) { const v = Math.floor(((Pn[tris[t * 3] * 3 + c] + Pn[tris[t * 3 + 1] * 3 + c] + Pn[tris[t * 3 + 2] * 3 + c]) / 3 + 2) * 160) & 1023; for (let b = 0; b < 10; b++) k += ((v >> b) & 1) * 2 ** (b * 3 + c); } list.push([k, t]); } list.sort((x, y) => x[0] - y[0]); mean = mean.concat(list.map((x) => x[1])); }
  mean.forEach((t, i) => { for (let c = 0; c < 3; c++) index[i * 3 + c] = tris[t * 3 + c]; }); const balls = []; for (const s of span) if (s) for (let t = s.start; t < s.end; t += 48) { const e = Math.min(s.end, t + 48), c = [0, 0, 0], n = (e - t) * 3; for (let i = t * 3; i < e * 3; i++) for (let k = 0; k < 3; k++) c[k] += Pn[index[i] * 3 + k] / n; let r = 0; for (let i = t * 3; i < e * 3; i++) r = Math.max(r, Math.hypot(Pn[index[i] * 3] - c[0], Pn[index[i] * 3 + 1] - c[1], Pn[index[i] * 3 + 2] - c[2])); balls.push(...c, r, Tn[index[t * 3] * 4 + 3], t, e); }
  // places spread evenly over every piece, for drops that fly against it: x y z, normal, a point of the shape close by
  const spots = []; for (const q of meshes) { const s = span[q.id], a = q.near.index.count / 3, sum = new Float32Array(a + 1), T = (t, k) => tris[(s.start + t) * 3 + k] * 3; for (let t = 0; t < a; t++) { const i = T(t, 0), j = T(t, 1), k = T(t, 2), ux = Pn[j] - Pn[i], uy = Pn[j + 1] - Pn[i + 1], uz = Pn[j + 2] - Pn[i + 2], wx = Pn[k] - Pn[i], wy = Pn[k + 1] - Pn[i + 1], wz = Pn[k + 2] - Pn[i + 2]; sum[t + 1] = sum[t] + Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; }
    const n = Math.round(clamp(sum[a] * SPREAD, 80, 2200)), o = new Float32Array(n * 7); let t = 0; for (let e = 0; e < n; e++) { const at = ((e + Math.random()) / n) * sum[a]; while (t < a - 1 && sum[t + 1] < at) t++; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const i = T(t, 0), j = T(t, 1), k = T(t, 2); for (let c = 0; c < 3; c++) o[e * 7 + c] = Pn[i + c] * (1 - u - v) + Pn[j + c] * u + Pn[k + c] * v; const z = i / 3 * 4, l = Math.hypot(Tn[z], Tn[z + 1], Tn[z + 2]) || 1; for (let c = 0; c < 3; c++) o[e * 7 + 3 + c] = Tn[z + c] / l; o[e * 7 + 6] = i / 3 - s.first; } spots[q.id] = o; }
  const g = new THREE.BufferGeometry(), use = new Uint32Array(index.length); g.setAttribute('position', new THREE.BufferAttribute(Pn, 3)); g.setAttribute('tag', new THREE.BufferAttribute(Tn, 4)); g.setAttribute('uv', new THREE.BufferAttribute(An, 2)); g.setAttribute('linen', new THREE.BufferAttribute(Ln, 1)); g.setIndex(new THREE.BufferAttribute(use, 1)); g.index.setUsage(THREE.DynamicDrawUsage); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const o = { id, users: 1, win, g, pos: Pn, tag: Tn, linen: Ln, index, use, spots, balls: new Float32Array(balls), span, near: [] }; shapes.set(id, o); return o;
}
const letGo = (s) => { if (--s.users > 0) return; shapes.delete(s.id); s.g.dispose(); };

// ---- the brushes. a, b: a stroke; r: half its width; kind 0 a run, 1 a spot with a tail, 2 a patch in cloth, 3 a spray of fine drops, all of it one brush
// one drop in some of the cells of a grid through space: [how thick it is here, how close to the middle of a spray its cell must lie to hold one]
const drops = (p, side, seed) => { const q = p.div(side), c = q.floor(), h = c.dot(vec3(127.1, 311.7, 74.7)).add(seed).sin().mul(4375.85), u = vec3(h.fract(), h.mul(7.13).fract(), h.mul(13.7).fract()), size = u.x.mul(u.y).mul(0.24).add(0.09); return vec2(q.sub(c).sub(u.mul(0.4).add(0.3)).length().div(size).oneMinus().clamp(0, 1).mul(1.7).min(1), h.mul(29.3).fract()); };
let brush = null; function painter() {
  if (brush) return brush; const rows = Array.from({ length: BRUSH * 3 }, () => new THREE.Vector4()), W = uniformArray(rows, 'vec4'), count = uniform(0, 'int'), now = uniform(0), hem = uniform(0.003), win = uniform(new THREE.Vector4(0, 0, 1, 1));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, forceSinglePass: true, fog: false }); Object.assign(m, { name: 'kit blood brush', toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  const at = attribute('uv', 'vec2'), tag = attribute('tag', 'vec4'), p = varying(positionGeometry, 'kbP'), n0 = varying(tag.xyz, 'kbN'), id = varying(tag.w, 'kbI'), linen = varying(attribute('linen', 'float'), 'kbL'); const w = at.sub(win.xy).div(win.zw); m.vertexNode = vec4(w.x.mul(2).sub(1), w.y.mul(-2).add(1), 0, 1);
  m.fragmentNode = Fn(() => {
    const n = n0.normalize().toVar(), thick = float(0).toVar(), wet = float(0).toVar(), broad = mx_noise_float(p.mul(190)).toVar(), lobe = mx_noise_float(p.mul(38)).mul(0.62).add(mx_noise_float(p.mul(95)).mul(0.38)).toVar(), thread = mx_noise_float(p.mul(430)).toVar(), a = drops(p, 0.0105, 0), b = drops(p, 0.0058, 5), mist = vec4(a.x, a.y, b.x, b.y).toVar();
    Loop({ start: int(0), end: count, type: 'int', condition: '<' }, ({ i }) => {
      const o = i.mul(3), A = W.element(o).toVar(), B = W.element(o.add(1)).toVar(), C = W.element(o.add(2)).toVar(), kind = B.w.div(2).floor(), much = B.w.sub(kind.mul(2)), q = p.sub(A.xyz), ab = B.xyz.sub(A.xyz), t = q.dot(ab).div(ab.dot(ab).max(1e-9)).clamp(0, 1), v = q.sub(ab.mul(t)).toVar(), off = v.dot(n), spray = step(2.5, kind), soak = step(1.5, kind).sub(spray), spot = step(0.5, kind).sub(soak).sub(spray);
      const d = v.sub(n.mul(off.mul(mix(float(0.85), float(0.4), soak)))).length(), same = step(id.sub(C.w).abs(), 0.5).mul(mix(smoothstep(0, 0.3, n.dot(C.xyz)), float(1), soak));
      const r = A.w.mul(mix(float(1), t.mul(-0.6).add(1), spot)), x = d.div(r).add(broad.mul(0.2)), dome = x.mul(0.86).pow(2).oneMinus().max(0).pow(0.8), rag = d.add(lobe.mul(r.mul(0.5).min(0.026))).add(thread.mul(0.0022)), patch = smoothstep(r, r.sub(r.mul(0.9).clamp(0.003, 0.05)), rag).mul(lobe.mul(0.1).add(0.92));
      const full = float(0).toVar(), touched = float(0).toVar(); If(spray.greaterThan(0.5), () => { const f = d.div(r).oneMinus(); full.assign(mist.x.mul(step(mist.y, f)).max(mist.z.mul(step(mist.w, f)))); touched.assign(step(0.02, full)); }).Else(() => { full.assign(mix(dome, patch.mul(smoothstep(0.25, 0.7, linen)), soak)); touched.assign(step(mix(d, rag, soak), r.add(hem))); });
      thick.assign(thick.max(full.mul(much).mul(same))); wet.assign(wet.max(touched.mul(same)));
    }); return vec4(thick, wet.mul(now), 0, 1);
  })();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // time runs back: takes a share off the green of a whole picture
  const back = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, forceSinglePass: true, fog: false }), less = uniform(0.5); Object.assign(back, { name: 'kit blood clock', toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); back.vertexNode = vec4(positionGeometry.xy, 0, 1); back.fragmentNode = vec4(0, less, 0, 0); const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), back); sheet.frustumCulled = false; const scene2 = new THREE.Scene(); scene2.add(sheet);
  return (brush = { rows, count, now, hem, win, mesh, scene, scene2, less, cam });
}
const was = { target: null, mrt: null, auto: true, colour: new THREE.Color(), alpha: 1 };
function into(r, rt, work) { was.target = r.getRenderTarget(); was.mrt = r.getMRT?.() ?? null; was.auto = r.autoClear; r.setMRT?.(null); r.setRenderTarget(rt); r.autoClear = false; try { work(); } finally { r.autoClear = was.auto; r.setRenderTarget(was.target); r.setMRT?.(was.mrt); } }

const nets = new Set(); // every net that can take blood
export function makeKitBlood(hero, { ctx = null } = {}) {
  const b = hero?.b, renderer = ctx?.renderer ?? null, hold = hero?.hold ?? {}, put = [], sets = {}, pieces = [], drips = [], now = uniform(0), dripPool = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ml: 0 })); let clock = 0, owed = 0, busy = 0;
  const drip = (p, ml, vx = 0, vy = 0, vz = 0) => { if (drips.length >= dripPool.length) return; const d = dripPool[drips.length]; d.x = p.x; d.y = p.y; d.z = p.z; d.vx = vx; d.vy = vy; d.vz = vz; d.ml = ml; drips.push(d); };
  const exchange = (m, k) => { put.push([m, m.material]); m.material = k; };

  // ---- which pieces there are
  const weapon = [], inHand = hold.weapon?.o, inNet = hero?.nodes?.net; inHand?.traverse((m) => { if (m.isMesh && m.material.userData.map) weapon.push(m); });
  b?.root?.traverse((m) => { const k = m.isMesh && m.material.userData; if (!k?.kit || !SIZE[k.kit] || weapon.includes(m)) return; for (let o = m; o; o = o.parent) if (o === inNet) return; (sets[k.kit] ??= { key: k.kit, meshes: [], first: m.material }).meshes.push(m); });
  if (sets.arms?.meshes.every((m) => m.parent?.parent?.name === 'dagger')) delete sets.arms;
  for (const k in sets) { const S = sets[k]; /* near: the coarse form (_lod) of the piece, a quarter of the triangles in the same layout; brushes and searches need no more */ S.list = S.meshes.map((mesh, id) => { const soft = !!mesh.isSkinnedMesh, near = b.pairs?.find((x) => x.m === mesh)?.far, q = { set: S, mesh, id, drinks: mesh.material.userData.drinks, soft, near: near?.g ?? mesh.geometry, hold: soft ? null : mesh.parent, frame: soft ? null : mesh.parent.parent, t0: soft ? new THREE.Vector3() : (near?.p ?? mesh.parent.position).clone(), s0: soft ? 1 : (near?.s ?? mesh.parent.scale).x, at: new THREE.Vector4(0, 0, 0, 1) }; q.name = soft ? 'soft' : q.frame.name; mesh.userData.kitAt = q.at; mesh.userData.kitId = id; pieces.push(q); return q; }); }

  // ---- the pictures and the materials that show them
  if (renderer) for (const k in sets) {
    const S = sets[k], size = SIZE[k]; S.shape = shapeOf(`${hero.kind} ${k}`, S.list, size); for (const q of S.list) q.span = S.shape.span[q.id];
    S.rt = new THREE.RenderTarget(Math.round(size * S.shape.win[2]), Math.round(size * S.shape.win[3]), { format: THREE.RGFormat, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); S.rt.texture.anisotropy = 4; S.rt.texture.name = `blood ${k}`;
    S.lines = Array.from({ length: LINES * ROWS }, () => new THREE.Vector4()); S.count = uniform(0, 'int'); S.cuts = []; S.queue = []; const L = uniformArray(S.lines, 'vec4'), made = new Map();
    for (const q of S.list) { const src = q.mesh.material; if (!made.has(src)) made.set(src, marked(src, S, L)); exchange(q.mesh, made.get(src)); }
    wipe(S);
  }
  function wipe(S) { into(renderer, S.rt, () => { renderer.getClearColor(was.colour); was.alpha = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); renderer.setClearColor(was.colour, was.alpha); }); S.any = false; }

  function marked(k, S, L) {
    const [u0, v0, u1, v1] = S.shape.win, T = texture(S.rt.texture, uv().sub(vec2(u0, v0)).div(vec2(u1, v1))), here = userData('kitAt', 'vec4'), id = userData('kitId', 'float'), p = positionGeometry.mul(here.w).add(here.xyz), hard = S.key !== 'worn', wood = S.key === 'board', q = hard ? null : texture(k.userData.map, uv()).rgb, metal0 = texture(k.userData.pack, uv()).b;
    const linen = hard ? float(0) : smoothstep(...LINEN.light, q.dot(vec3(0.33))).mul(smoothstep(...LINEN.metal, metal0)).toVar();
    // [thickness as it looks, how dry, height, damp rim]
    const blood = Fn(() => {
      const raw = T.toVar(), px = fwidth(p).length().toVar(), out = vec4(0).toVar(); If(raw.x.greaterThan(0.004), () => {
        const age = now.sub(raw.y).max(0).mul(SPAN), fine = mx_noise_float(p.mul(1100)).mul(smoothstep(0.0012, 0.0004, px)), mid = mx_noise_float(p.mul(420)).mul(smoothstep(0.003, 0.001, px)), grain = wood ? mx_noise_float(vec3(uv().x.mul(60), uv().y.mul(1500), 3)).mul(0.1) : float(0);
        const e = raw.x.add(mid.mul(0.07)).add(fine.mul(0.04)).add(grain), soft = smoothstep(0.0008, 0.006, px).mul(0.16).add(0.07), cover = smoothstep(float(0.2).sub(soft), float(0.2).add(soft), e), t1 = cover.mul(raw.x.mul(raw.x).mul(1.75).add(0.36)), dry1 = smoothstep(DRY.film[0], DRY.film[1], age.mul(raw.x.mul(-0.55).add(1.15)));
        const near = smoothstep(0.0016, 0.0006, px), warp = mx_noise_float(vec3(uv().x.mul(230), uv().y.mul(1300), 1)).add(mx_noise_float(vec3(uv().x.mul(1300), uv().y.mul(230), 7))).mul(near), e2 = raw.x.add(mid.mul(0.1)).add(warp.mul(0.13).mul(smoothstep(1, 0.4, raw.x))), t2 = smoothstep(0.03, 1, e2).mul(mx_noise_float(p.mul(70)).mul(0.28).add(0.94)).clamp(0, 1), rim = smoothstep(0.2, 0.42, e2).mul(smoothstep(0.78, 0.5, e2)), dry2 = smoothstep(DRY.cloth[0], DRY.cloth[1], age.mul(rim.mul(0.5).add(1)));
        out.assign(vec4(mix(t1, t2, linen), mix(dry1, dry2, linen), raw.x.mul(cover).mul(linen.oneMinus()), rim.mul(linen)));
      }); return out;
    })().toVar();
    // a cut or a scratch: [the open line, its lips, fibres and flakes beside it, how fresh the metal is]
    const line = Fn(() => {
      const out = vec4(0).toVar(), px = fwidth(p).length().mul(0.6).toVar(), wob = mx_noise_float(p.mul(120)).toVar(), chip = mx_noise_float(p.mul(170)).mul(0.7).add(mx_noise_float(p.mul(430)).mul(0.3)).toVar();
      Loop({ start: int(0), end: S.count, type: 'int', condition: '<' }, ({ i }) => {
        const A = L.element(i.mul(ROWS)).toVar(), B = L.element(i.mul(ROWS).add(1)).toVar(), ab = B.xyz.sub(A.xyz).toVar(), q = p.sub(A.xyz).toVar(), u = q.dot(ab).div(ab.dot(ab).max(1e-9)).toVar(), who = B.w.floor(), deep = B.w.sub(who).mul(1.02);
        If(who.sub(id).abs().lessThan(0.5).and(u.greaterThan(-0.02)).and(u.lessThan(1.02)), () => {
          const v = q.sub(ab.mul(u)).toVar(), n = normalGeometry, off = v.dot(n), s = v.sub(n.mul(off)).toVar(), d = s.length().add(wob.mul(0.0007)).abs(), free = A.w.floor(), ends = u.sub(0.5).abs().mul(2).add(chip.mul(0.06)).max(0).mul(mix(step(1.5, free), step(0.5, free.mod(2)), step(0.5, u))), taper = ends.pow(3).oneMinus().max(0), near = smoothstep(0.03, 0.022, off.abs());
          const half = A.w.fract().mul(taper).mul(chip.mul(0.35).add(1)), w = half.max(px), open = smoothstep(w, w.mul(0.45), d).mul(half.div(w)).mul(near), side = s.dot(ab.cross(n)).sign().mul(0.35).add(1), wide = half.mul(side.mul(2.1)).add(chip.mul(0.0018)).add(0.0005), lip = smoothstep(wide.max(px), wide.mul(0.5), d).mul(near).mul(step(0.02, taper));
          out.assign(vec4(out.x.max(open), out.y.max(lip.mul(deep)), out.z.max(smoothstep(half.mul(5).add(0.002), half, d).mul(near).mul(taper).mul(deep)), out.w.max(deep.mul(open))));
        });
      }); return out;
    })().toVar();
    const bronze = metal0, along = mx_noise_float(p.mul(vec3(900, 60, 900))), pale = mix(vec3(0.5, 0.345, 0.19), vec3(0.62, 0.46, 0.28), along.mul(0.5).add(0.5)), bare = smoothstep(0.35, 0.75, line.y), gash = smoothstep(0.35, 0.8, line.x);
    const cut = (c) => { const burr = line.y.mul(line.x.oneMinus()), onMetal = mix(mix(c, vec3(0.98, 0.77, 0.47), burr.mul(0.7)), c.mul(0.2), line.x.mul(0.9)), onPaint = mix(mix(c.mul(line.z.mul(-0.18).add(1)), pale, bare.mul(0.92)), vec3(0.052, 0.028, 0.015), gash.mul(0.92)); return mix(onPaint, onMetal, bronze); };
    // linen: at the front the threads are only tinted, behind it they are full and dark; the weave still shows
    const cloth = (c) => { const weave = c.dot(vec3(0.33)).div(0.3).clamp(0.45, 1.3), tint = c.mul(mix(v3(CLOTH.pale), v3(CLOTH.brown), blood.y)), full = mix(v3(CLOTH.wet), v3(CLOTH.dry), blood.y).mul(weave).mul(blood.w.mul(mix(float(-0.3), float(-0.35), blood.y)).add(1)); return mix(c, mix(tint, full, smoothstep(0.2, 0.92, blood.x)), smoothstep(0, 0.42, blood.x)); };
    const film = blood.x.mul(-3.2).exp().oneMinus().toVar();
    return own(k, [
      [k.colorNode, (c) => { const d = cut(c.rgb), f = layer(d, blood.x, blood.y); return hard ? f : mix(f, cloth(d), linen); }],
      [k.normalNode, (n) => raised(n, blood.z.mul(0.0011))],
      [k.roughnessNode, (r) => { const s = mix(r, mix(float(0.9), float(0.3), bronze), line.x.max(bare.mul(bronze.oneMinus()))), f = mix(s, mix(float(0.16), float(0.8), blood.y), film); return hard ? f : mix(f, mix(s, mix(float(0.7), float(0.92), blood.y), blood.x), linen); }],
      [k.metalnessNode, (r) => r.mul(film.mul(linen.oneMinus()).mul(0.96).oneMinus())]]);
  }

  // ---- from the world to a piece and back
  // The bones of a skinned piece are worked out once for every call from outside (turn), then only mixed for each point. The numbers of the points are those of q.near, whatever form is drawn
  let turn = 0, stale = true; const ready = (q) => { const s = q.mesh.skeleton, n = s.bones.length; q.mats ??= new Float32Array(n * 16); q.turn = turn; for (let j = 0; j < n; j++) B1.multiplyMatrices(s.bones[j].matrixWorld, s.boneInverses[j]).toArray(q.mats, j * 16); };
  const placeOf = (q, v, out) => { if (!q.soft) return out.copy(q.frame.matrixWorld); if (q.turn !== turn) ready(q); const J = q.near.attributes.skinIndex, W = q.near.attributes.skinWeight, e = out.elements, f = q.mats; e.fill(0); for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (!w) continue; const o = J.getComponent(v, k) * 16; for (let i = 0; i < 16; i++) e[i] += f[o + i] * w; } return out; };
  const nearest = (q, x, y, z, stride = 1) => { const X = q.set.shape.pos, s = q.span; let least = 1e9, best = -1; for (let i = s.first, e = s.first + s.count; i < e; i += stride) { const a = X[i * 3] - x, c = X[i * 3 + 1] - y, d = X[i * 3 + 2] - z, l = a * a + c * c + d * d; if (l < least) { least = l; best = i; } } nearest.d = Math.sqrt(least); return best - s.first; };
  // the point of the shape next to p in the piece, looked for only in the bundles close by
  const beside = (q, p, far) => { const { balls, index, pos } = q.set.shape; let least = far * far, best = -1; for (let i = 0; i < balls.length; i += 7) { if (balls[i + 4] !== q.id) continue; const a = balls[i] - p.x, c = balls[i + 1] - p.y, d = balls[i + 2] - p.z, r = balls[i + 3] + far; if (a * a + c * c + d * d > r * r) continue; for (let t = balls[i + 5] * 3; t < balls[i + 6] * 3; t++) { const v = index[t], x = pos[v * 3] - p.x, y = pos[v * 3 + 1] - p.y, z = pos[v * 3 + 2] - p.z, l = x * x + y * y + z * z; if (l < least && (!beside.n || beside.n.x * q.set.shape.tag[v * 4] + beside.n.y * q.set.shape.tag[v * 4 + 1] + beside.n.z * q.set.shape.tag[v * 4 + 2] > 20)) { least = l; best = v; } } } return best; };
  beside.n = null;
  const normalAt = (q, v, out) => { const t = q.set.shape.tag, o = (q.span.first + v) * 4; return out.set(t[o], t[o + 1], t[o + 2]).normalize(); }, pointAt = (q, v, out) => out.fromArray(q.set.shape.pos, (q.span.first + v) * 3);
  const SEEN = [0, 0]; // a piece and its point nearest to a place in the world
  function find(at, ok, far, shared = false) { // shared: the pose worked out since the last step will do
    let best = null, least = far; if (!shared || stale) { hero.root.updateWorldMatrix(true, true); turn++; stale = false; } for (const q of pieces) { if (!q.span || !ok(q) || !(q.soft || q.frame.visible)) continue; let v; if (q.soft) { // first a few points as they stand now, then all of them as the limb there is turned
        const n = q.span.count; let d0 = 1e9, j = 0; if (q.seen !== turn) { q.seen = turn; q.few ??= new Float32Array(Math.ceil(n / 9) * 3); for (let i = 0; i < n; i += 9) { placeOf(q, i, M); pointAt(q, i, P).applyMatrix4(M).toArray(q.few, i / 3); } } for (let i = 0; i < n; i += 9) { const o = i / 3, d = (q.few[o] - at[0]) ** 2 + (q.few[o + 1] - at[1]) ** 2 + (q.few[o + 2] - at[2]) ** 2; if (d < d0) { d0 = d; j = i; } } if (Math.sqrt(d0) > far + 0.08) continue; for (let k = 0; k < 2; k++) { I.copy(placeOf(q, j, M)).invert(); P.set(at[0], at[1], at[2]).applyMatrix4(I); j = nearest(q, P.x, P.y, P.z); } v = j; placeOf(q, v, M); }
      else { I.copy(q.frame.matrixWorld).invert(); P.set(at[0], at[1], at[2]).applyMatrix4(I); v = nearest(q, P.x, P.y, P.z); M.copy(q.frame.matrixWorld); }
      const d = pointAt(q, v, V).applyMatrix4(M).distanceTo(P.set(at[0], at[1], at[2])); if (d < least) { least = d; best = q; SEEN[1] = v; } } SEEN[0] = best; return best;
  }

  // ---- brushes wait in the queue of their picture. [ax ay az r, bx by bz kind+amount, nx ny nz id]
  const stroke = (q, a, c, r, kind, much, n) => { const Q = q.set.queue; if (Q.length > 400) return; Q.push([a.x, a.y, a.z, r, c.x, c.y, c.z, kind * 2 + clamp(much, 0, 0.99) * 1.9, n?.x ?? 0, n?.y ?? 0, n?.z ?? 1, q.id]); busy = 1; };
  function paint(S) {
    const K = painter(), Q = S.queue, { shape } = S, n = Math.min(BRUSH, Q.length), { balls, index, use } = shape; let at = 0; const some = Q.splice(0, n);
    for (let i = 0; i < balls.length; i += 7) { for (const s of some) { if (s[11] !== balls[i + 4]) continue; const dx = s[4] - s[0], dy = s[5] - s[1], dz = s[6] - s[2], x = balls[i] - s[0], y = balls[i + 1] - s[1], z = balls[i + 2] - s[2], t = clamp((x * dx + y * dy + z * dz) / Math.max(1e-9, dx * dx + dy * dy + dz * dz)), r = balls[i + 3] + s[3] * 1.5 + 0.012; if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 > r * r) continue; for (let e = balls[i + 5] * 3; e < balls[i + 6] * 3; e++) use[at++] = index[e]; break; } }
    if (!at) return; some.forEach((s, i) => { K.rows[i * 3].fromArray(s, 0); K.rows[i * 3 + 1].fromArray(s, 4); K.rows[i * 3 + 2].fromArray(s, 8); }); K.count.value = n; K.now.value = now.value; K.hem.value = 3.2 / SIZE[S.key]; K.win.value.fromArray(shape.win);
    K.mesh.geometry = shape.g; shape.g.setDrawRange(0, at); const a = shape.g.index; a.clearUpdateRanges(); a.addUpdateRange(0, at); a.needsUpdate = true; into(renderer, S.rt, () => paintInto(renderer, K.scene, K.cam)); S.any = true;
  }

  // ---- cloth
  const patches = [], runs = [], linenAt = (q, v) => q.set.shape.linen[q.span.first + v] > 0.4;
  const downIn = (q, v, out) => { I.copy(placeOf(q, v, M)).invert(); return out.set(0, -1, 0).transformDirection(I); };
  function soak(at, ml, far = CLOTH.near) {
    if (!(ml > 0) || !renderer) return false; for (const o of nets) if (o.group.visible && o.net.on(hero.man)) o.stain(at[0], at[1], at[2], Math.min(0.3, ml)); const q = find(at, (x) => x.set.key === 'worn', far, true); if (!q) return false; let v = SEEN[1];
    if (!linenAt(q, v)) { pointAt(q, v, P); let best = -1, least = 0.05 ** 2; const s = q.span; for (let i = 0; i < s.count; i += 2) { const d = pointAt(q, i, V).distanceToSquared(P); if (d < least && linenAt(q, i)) { least = d; best = i; } } if (best < 0) { run(q, v, ml); return true; } v = best; } // bronze and leather: it runs on
    pointAt(q, v, P); let w = null; for (const o of patches) if (o.q === q && o.at.distanceTo(P) < Math.max(0.02, o.r * 0.8)) { w = o; break; }
    if (!w) { if (patches.length >= PATCHES) patches.splice(patches.reduce((a, o, i) => (o.ml < patches[a].ml ? i : a), 0), 1); w = { q, v, at: P.clone(), low: P.clone(), down: new THREE.Vector3(), n: new THREE.Vector3(), ml: 0, r: 0.0015, drawn: 0, wait: 0 }; normalAt(q, v, w.n); patches.push(w); }
    w.ml += ml; w.quiet = 0; busy = 1; return true;
  }
  function wick(dt) {
    for (const w of patches) {
      const goal = Math.min(CLOTH.most, Math.sqrt((Math.min(w.ml, CLOTH.hold) * CLOTH.area) / 2.4)), gap = goal - w.r; if (gap < 0.0004) { w.quiet += dt; } else { w.r += gap * (1 - Math.exp(-dt * CLOTH.grow)); busy = 1; }
      if (w.r - w.drawn > 0.0009 || (gap > 0 && gap < 0.0004 && w.r > w.drawn)) { downIn(w.q, w.v, w.down); w.down.addScaledVector(w.n, -w.down.dot(w.n)); w.low.copy(w.at).addScaledVector(w.down, w.r * 0.95); beside.n = null; const v = beside(w.q, w.low, 0.03); if (v >= 0) w.low.fromArray(w.q.set.shape.pos, v * 3); stroke(w.q, w.at, w.low, w.r, 2, 0.6 + 0.38 * up(0.003, 0.02, w.r), w.n); w.drawn = w.r; }
      if (w.ml > CLOTH.hold && (w.wait -= dt) < 0) { w.wait = rnd(0.5, 1.6); w.ml -= 0.05; placeOf(w.q, w.v, M); drip(V.copy(w.low).addScaledVector(w.n, 0.004).applyMatrix4(M), 0.05); }
    }
  }
  // ---- drops that run down bronze, leather and wood
  function run(q, v, ml, from = null) { if (runs.length >= RUNS) runs.shift(); const p = new THREE.Vector3(), n = new THREE.Vector3(); if (from) p.copy(from); else pointAt(q, v, p); normalAt(q, v, n); runs.push({ q, v, p, n, ml, turn: rnd(0, 9), last: p.clone(), rest: 0 }); busy = 1; }
  function flow(dt) {
    for (let i = runs.length - 1; i >= 0; i--) {
      const w = runs[i], r = 0.0014 + 0.0013 * Math.cbrt(w.ml / 0.03), linen = linenAt(w.q, w.v); downIn(w.q, w.v, D); const steep = Math.sqrt(Math.max(0, 1 - D.dot(w.n) ** 2)), speed = 1.7 * Math.max(0, w.ml - 0.006) * steep; let end = speed < 0.0012 || linen; w.rest = end ? w.rest + dt : 0;
      if (!end) { D.addScaledVector(w.n, -D.dot(w.n)).normalize(); N1.crossVectors(w.n, D); let go = Math.min(0.03, Math.min(speed, 0.16) * dt); w.turn += go * 46; D.addScaledVector(N1, 0.13 * Math.sin(w.turn) + 0.1 * Math.sin(w.turn * 2.7)).normalize(); w.last.copy(w.p); w.p.addScaledVector(D, go); beside.n = w.n; const v = beside(w.q, w.p, 0.022); beside.n = null;
        if (v < 0) { placeOf(w.q, w.v, M); if (w.ml > 0.012) drip(V.copy(w.last).applyMatrix4(M), w.ml); stroke(w.q, w.last, w.last, r * 1.25, 0, 0.95, w.n); runs.splice(i, 1); continue; }
        w.v = v - w.q.span.first; normalAt(w.q, w.v, w.n); pointAt(w.q, w.v, V); w.p.addScaledVector(w.n, clamp(-V.sub(w.p).negate().dot(w.n), -0.003, 0.003)); { const e = Math.sin(w.turn * 1.9) * 0.6 + Math.sin(w.turn * 4.3 + 1) * 0.4; stroke(w.q, w.last, w.p, r * (0.8 + 0.2 * e), 0, 0.44 + 0.08 * e, w.n); } w.ml -= go * 0.13; }
      if (w.rest > 0.4) { stroke(w.q, w.p, w.p, r * 1.55, linen ? 2 : 0, 0.92, w.n); runs.splice(i, 1); }
    }
  }
  // ---- drops that fly against the kit. Only what is turned to them and not behind another piece
  // They wait in a line, MANY are done in a picture, and all of them see the pieces as they stand in that picture
  const deepest = new Float32Array(256), cand = new Float32Array(4000 * 3), waits = []; let spotsNow = new Float32Array(0), spotOf = new Int32Array(0), spotCount = 0;
  function splash(at, dir, ml, spread = 0.5) { if (renderer && ml > 0 && waits.length < 240) waits.push({ at: [at[0], at[1], at[2]], dir: [dir[0], dir[1], dir[2]], ml, spread, x: hero.man?.x ?? 0, z: hero.man?.z ?? 0 }); }
  function spatter() {
    hero.root.updateWorldMatrix(true, true); turn++; stale = false; let most = 0; for (const q of pieces) if (q.span) most += q.set.shape.spots[q.id].length / 7; if (spotOf.length < most * 2) { spotsNow = new Float32Array(most * 6); spotOf = new Int32Array(most * 2); } spotCount = 0;
    pieces.forEach((q, i) => { if (!q.span || !(q.soft || q.frame.visible)) return; const o = q.set.shape.spots[q.id], N = o.length / 7, stride = q.soft ? 2 : 1; if (!q.soft) M.copy(q.frame.matrixWorld); for (let j = stride > 1 && Math.random() < 0.5 ? 1 : 0; j < N; j += stride) { if (q.soft) placeOf(q, o[j * 7 + 6], M); V.fromArray(o, j * 7).applyMatrix4(M); N1.fromArray(o, j * 7 + 3).transformDirection(M); const e = spotCount * 6; spotsNow[e] = V.x; spotsNow[e + 1] = V.y; spotsNow[e + 2] = V.z; spotsNow[e + 3] = N1.x; spotsNow[e + 4] = N1.y; spotsNow[e + 5] = N1.z; spotOf[spotCount * 2] = i; spotOf[spotCount++ * 2 + 1] = j; } });
    const mx = hero.man?.x ?? 0, mz = hero.man?.z ?? 0; for (const w of waits.splice(0, MANY)) { w.at[0] += mx - w.x; w.at[2] += mz - w.z; strike(w.at, w.dir, w.ml, w.spread); }
  }
  function strike(at, dir, ml, spread) {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1, W = [dir[0] / l, dir[1] / l, dir[2] / l], cone = Math.cos(clamp(spread, 0.05, 1.5)); let n = 0; deepest.fill(9); const side = Math.abs(W[1]) < 0.9 ? [W[2], 0, -W[0]] : [1, 0, 0], sl = Math.hypot(...side), S1 = side.map((x) => x / sl), S2 = [W[1] * S1[2] - W[2] * S1[1], W[2] * S1[0] - W[0] * S1[2], W[0] * S1[1] - W[1] * S1[0]];
    for (let s = 0; s < spotCount; s++) { const e = s * 6, x = spotsNow[e] - at[0], y = spotsNow[e + 1] - at[1], z = spotsNow[e + 2] - at[2], c = x * W[0] + y * W[1] + z * W[2], dd = x * x + y * y + z * z; if (c <= 0 || dd > REACH * REACH || dd < 0.0004 || c * c < cone * cone * dd) continue; const d = Math.sqrt(dd); if (spotsNow[e + 3] * x + spotsNow[e + 4] * y + spotsNow[e + 5] * z > -0.08 * d) continue;
      const u = Math.floor(((x * S1[0] + y * S1[1] + z * S1[2]) / d + 1) * 7.99), w = Math.floor(((x * S2[0] + y * S2[1] + z * S2[2]) / d + 1) * 7.99), k = w * 16 + u; if (d < deepest[k]) deepest[k] = d; if (n < 4000) { cand[n * 3] = spotOf[s * 2]; cand[n * 3 + 1] = spotOf[s * 2 + 1]; cand[n * 3 + 2] = k + d / 10; n++; } }
    let left = ml, hits = 0, mists = 0; const fat = clamp(Math.cbrt(ml / 0.35), 1, 2.4), f3 = fat ** 3; for (const o of nets) if (o.group.visible) for (let i = ml < 0.1 ? 2 : 0; i < 3; i++) o.stain(at[0], at[1], at[2], Math.min(0.5, ml / 3), W, cone);
    const fine = ml < 0.1 ? 0 : Math.min(14, 1 + ml * 4); // the fine drops round a hit are one brush, so more is seen with fewer brushes
    const most = Math.min(48, 6 + ml * 34); for (let tries = 0; n && tries < 240 && hits < most && left > 0; tries++) { const c = Math.floor(Math.random() * n) * 3, k = Math.floor(cand[c + 2]), d = (cand[c + 2] - k) * 10; if (d > deepest[k] + 0.05 || Math.random() > (0.35 / Math.max(0.3, d)) ** 1.3) continue;
      const q = pieces[cand[c]], o = q.set.shape.spots[q.id], e = cand[c + 1] * 7, v = o[e + 6], drop = Math.min(left, (0.0008 + 0.03 * Math.random() ** 4.5 + (hits < 2 ? 0.012 : 0)) * f3); left -= drop; placeOf(q, v, M); P.fromArray(o, e); N1.fromArray(o, e + 3); D.copy(P).applyMatrix4(M).sub(V.fromArray(at)).normalize(); I.copy(M).invert(); D.transformDirection(I); const flat = Math.abs(D.dot(N1)); D.addScaledVector(N1, -D.dot(N1)); G.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); G.addScaledVector(N1, -G.dot(N1)).multiplyScalar(0.012); P.add(G);
      const r = Math.max(0.0011, 0.0047 * Math.cbrt(drop / 0.03)), long = r * clamp(1 / Math.max(0.2, flat) - 1, 0, 3) * 2.2; V.copy(P); if (D.lengthSq() > 1e-6) V.addScaledVector(D.normalize(), long); const low = G.set(0, -1, 0).transformDirection(I).dot(D) > 0 ? V : P; /* it runs on where it hangs lowest */ stroke(q, P, V, r, 1, 0.55 + 0.4 * Math.random(), N1); hits++; if (mists < fine && Math.random() < 0.5) { mists++; V.addScaledVector(D, 0.02); stroke(q, P, V, rnd(0.02, 0.055) * (0.6 + d), 3, 0.6, N1); } if (drop > 0.0085 && !linenAt(q, v)) run(q, v, drop, low); }
    return hits;
  }
  // ---- cuts and scratches
  const RUB = { shield: [0.0011, 0.0019], metal: [0.0007, 0.0016] };
  function scratch(hit) {
    const mid = hit?.at ?? hit?.path?.[Math.floor((hit?.path?.length ?? 0) / 2)]; if (!renderer || !mid) return null; const q = find(mid, (x) => x.set.key !== 'board', 0.16); if (!q) return null; const v = SEEN[1], S = q.set, k = clamp(hit.k ?? (hit.wound ? hit.wound / 58 : 0.5), 0.15, 1), w = q.name === 'shield' ? RUB.shield : RUB.metal, half = w[0] + (w[1] - w[0]) * k; placeOf(q, v, M); I.copy(M).invert(); normalAt(q, v, N1);
    let line = []; const inside = (p) => onIt(V.set(p[0], p[1], p[2]).applyMatrix4(I)), onIt = (V) => { beside.n = N1; const j = beside(q, V, 0.05); beside.n = null; if (j < 0) return null; const t = S.shape.tag, o = j * 4, pp = S.shape.pos; P.fromArray(pp, j * 3).sub(V); G.set(t[o], t[o + 1], t[o + 2]).normalize(); return V.clone().addScaledVector(G, P.dot(G)); };
    if (hit.path?.length > 1) line = hit.path.map(inside).filter(Boolean); if (line.length < 2) { pointAt(q, v, P); const dir = hit.dir ?? [0, -1, 0]; D.set(dir[0], dir[1], dir[2]).transformDirection(I); D.addScaledVector(N1, -D.dot(N1)); if (D.lengthSq() < 0.05) D.set(0.3, -1, 0.1).addScaledVector(N1, -(0.3 * N1.x - N1.y + 0.1 * N1.z)); D.normalize(); const len = clamp(hit.cut === 'thrust' || hit.cut === 'fork' ? 0.018 + 0.02 * k : hit.len ?? 0.09, 0.012, 0.4); const c = P.clone(), e = [-0.5, 0.5].map((t) => c.clone().addScaledVector(D, len * t)); line = [onIt(e[0]) ?? e[0], c, onIt(e[1]) ?? e[1]]; /* both ends lie on the round of the metal, or half of the line would hang in the air */ }
    let a = line[0], total = 0; const keep = [a]; for (let i = 1; i < line.length; i++) { const c = line[i]; if (i < line.length - 1 && c.distanceTo(a) < 0.07) continue; if (c.distanceTo(a) < 0.004) continue; keep.push(c); total += c.distanceTo(a); a = c; }
    for (let i = 1; i < keep.length; i++) { const e = { a: keep[i - 1], b: keep[i], half, deep: 0.35 + 0.6 * k, id: q.id }; let j = S.cuts.length; if (j >= LINES) { j = 0; for (let z = 1; z < LINES; z++) if (S.cuts[z].half * S.cuts[z].a.distanceTo(S.cuts[z].b) < S.cuts[j].half * S.cuts[j].a.distanceTo(S.cuts[j].b)) j = z; } S.cuts[j] = e; S.lines[j * 2].set(e.a.x, e.a.y, e.a.z, e.half + (i === 1 ? 2 : 0) + (i === keep.length - 1 ? 1 : 0)) /* where the line ends it thins out: 2 at a, 1 at b */; S.lines[j * 2 + 1].set(e.b.x, e.b.y, e.b.z, e.id + e.deep * 0.98); } S.count.value = S.cuts.length;
    return { piece: q.name, len: total };
  }

  // ---- the net that is thrown: its cords repeat in the picture, so blood is kept at its knots, red how thick, green when. It lies over other men too: every kit looks at all nets
  const web = hero?.apart && hero.meshes?.find((m) => m.name === 'net' && m.parent === hero.apart), net = web && hero.man.thrown; let caught = null; if (net) {
    const n = web.geometry.attributes.position.count, data = new Uint8Array(n * 4), at = new THREE.BufferAttribute(data, 4, true), Z = web.geometry.attributes.uv; web.geometry.setAttribute('blood', at); const src = web.material, s = varying(attribute('blood', 'vec4'), 'kbNet'), e = s.x.add(mx_noise_float(vec3(uv().mul(26), 2)).mul(0.6).mul(smoothstep(0, 0.12, s.x))), t = smoothstep(0.16, 0.42, e), dry = smoothstep(...DRY.cloth, now.sub(s.y.div(s.x.max(0.004).min(1)).min(1)).max(0).mul(SPAN));
    exchange(web, own(src, [[src.colorNode, (c) => mix(c, mix(vec3(0.135, 0.008, 0.005), vec3(0.08, 0.026, 0.014), dry), t.mul(0.88))]]));
    caught = { net, group: hero.apart, any: false, stain(x, y, z, ml, dir, cone) { const P0 = net.P; let least = 1e9, best = -1; for (let i = 0; i < n; i++) { const a = P0[i * 3] - x, b = P0[i * 3 + 1] - y, c = P0[i * 3 + 2] - z, d = Math.hypot(a, b, c); if (dir ? d > REACH || a * dir[0] + b * dir[1] + c * dir[2] < d * cone : d > 0.16) continue; const l = d * rnd(0.6, 1.4); if (l < least) { least = l; best = i; } } if (best < 0) return;
      const much = Math.sqrt(ml) * 150, u = Z.getX(best), v = Z.getY(best); for (let i = 0; i < n; i++) { const d = Math.hypot(Z.getX(i) - u, Z.getY(i) - v), k = 1 - d / 0.2; if (k <= 0) continue; const w = Math.min(230, data[i * 4] + much * k * k); data[i * 4] = w; data[i * 4 + 1] = Math.round((w * clock) / SPAN); } at.needsUpdate = true; caught.any = true; },
      back(s) { if (!caught.any) return; for (let i = 0; i < n; i++) data[i * 4 + 1] = Math.max(0, data[i * 4 + 1] - (data[i * 4] * s) / SPAN); at.needsUpdate = true; }, clear() { if (caught.any) { data.fill(0); at.needsUpdate = true; caught.any = false; } } }; nets.add(caught); }
  const steel = makeSteel(hero, weapon, exchange, now, () => clock, drip);
  const k = { drips, soak, splash, scratch, state: { patches, runs, sets, steel }, bytes: (renderer ? Object.values(sets).reduce((n, s) => n + s.rt.width * s.rt.height * 2 * 1.333, 0) : 0) + (steel?.bytes ?? 0),
    blade(hit) { steel?.blow(hit); },
    step(dt) {
      drips.length = 0; if (!(dt > 0)) return; clock += dt; if (clock > SPAN * 0.97) back(SPAN * 0.45); now.value = clock / SPAN; for (const q of pieces) if (q.hold) { const p = q.hold.position; q.at.set(p.x, p.y, p.z, q.hold.scale.x); } steel?.step(dt); stale = true; if (waits.length) spatter();
      if (!busy || !renderer) return; owed += dt; if (owed < 1 / RATE) return; const t = Math.min(owed, 0.25); owed = 0; busy = 0; turn++; wick(t); flow(t); if (runs.length) busy = 1; let done = 0; for (const s in sets) if (sets[s].queue.length) { if (done++ < 2) paint(sets[s]); if (sets[s].queue.length) busy = 1; }
    },
    clear() { waits.length = 0; patches.length = runs.length = drips.length = 0; busy = 0; for (const s in sets) { const S = sets[s]; if (!S.rt) continue; S.queue.length = S.cuts.length = 0; S.count.value = 0; if (S.any) wipe(S); } steel?.clear(); caught?.clear(); clock = 0; now.value = 0; },
    dispose() { for (const [m, old] of put) { if (m.material !== old) m.material.dispose(); m.material = old; delete m.userData.kitAt; delete m.userData.kitId; } put.length = 0; for (const s in sets) { sets[s].rt?.dispose(); if (sets[s].shape) letGo(sets[s].shape); sets[s].rt = sets[s].shape = null; } for (const q of pieces) q.span = null; pieces.length = 0; steel?.dispose(); if (caught) { nets.delete(caught); web.geometry.deleteAttribute('blood'); } } };
  function back(s) { clock -= s; steel?.back(s); caught?.back(s); if (!renderer) return; const K = painter(); K.less.value = s / SPAN; for (const n in sets) if (sets[n].any) into(renderer, sets[n].rt, () => renderer.render(K.scene2, K.cam)); }
  return k;
}

// ---- the weapon
// The frame of the hand: z along the haft to the point. A flat picture of the part that cuts, seen from both sides.
const KEEP = { sword: 0.4, trident: 0.3, spear: 0.34, default: 0.3 }; // so much of its length from the point is in the picture, metres; the hilt is not
function makeSteel(hero, meshes, exchange, now, clock, drip) {
  const hold = hero?.hold?.weapon; if (!hold || !meshes.length) return null; const S = { drops: [], amount: 0 }, tip = hold.box.max.z, o = hold.o, toHold = new THREE.Matrix4(), Q = new THREE.Vector3();
  const lay = (m, out) => { out.identity(); for (let x = m; x && x !== o; x = x.parent) { x.updateMatrix(); out.premultiply(x.matrix); } return out.premultiply(hold.local); };
  const len = Math.min(KEEP[o.name] ?? KEEP.default, tip), mesh = meshes[0], g0 = mesh.geometry, A = g0.attributes.position, pts = []; lay(mesh, toHold); for (let i = 0; i < A.count; i++) { Q.fromBufferAttribute(A, i).applyMatrix4(toHold); pts.push(Q.x, Q.y, Q.z); }
  // the wide way across: where the points near the edge lie furthest from the middle
  let sx = 0, sy = 0, n = 0, xx = 0, yy = 0, xy = 0; for (let i = 0; i < pts.length; i += 3) if (pts[i + 2] > tip - len * 0.8) { sx += pts[i]; sy += pts[i + 1]; n++; } sx /= n; sy /= n; for (let i = 0; i < pts.length; i += 3) if (pts[i + 2] > tip - len * 0.8) { const x = pts[i] - sx, y = pts[i + 1] - sy; xx += x * x; yy += y * y; xy += x * y; } const ang = 0.5 * Math.atan2(2 * xy, xx - yy), wx = Math.cos(ang), wy = Math.sin(ang); // across; the face looks along (-wy, wx)
  let lo = 9, hi = -9, f0 = 0; for (let i = 0; i < pts.length; i += 3) if (pts[i + 2] > tip - len) { const w = pts[i] * wx + pts[i + 1] * wy; lo = Math.min(lo, w); hi = Math.max(hi, w); } f0 = -sx * wy + sy * wx; lo -= CELL * 3; hi += CELL * 3;
  const L = Math.ceil((len + CELL * 3) / CELL / 4) * 4, H = Math.ceil((hi - lo) / CELL), rows = H * 2, top = tip + CELL * 2, film = new Float32Array(L * rows), born = new Float32Array(L * rows), mask = new Uint8Array(L * H), data = new Uint8Array(L * rows * 2);
  { const T = g0.index, c = (i) => [(top - pts[i * 3 + 2]) / CELL, (pts[i * 3] * wx + pts[i * 3 + 1] * wy - lo) / CELL]; for (let f = 0; f < T.count; f += 3) { const a = c(T.getX(f)), b = c(T.getX(f + 1)), d = c(T.getX(f + 2)), x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))), x1 = Math.min(L - 1, Math.ceil(Math.max(a[0], b[0], d[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], d[1]))), s = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]); if (!s) continue; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / s, v = ((d[0] - b[0]) * (py - b[1]) - (px - b[0]) * (d[1] - b[1])) / s, w = ((a[0] - d[0]) * (py - d[1]) - (px - d[0]) * (a[1] - d[1])) / s; if (u >= -1e-3 && v >= -1e-3 && w >= -1e-3) mask[y * L + x] = 1; } } }
  const tex = new THREE.DataTexture(data, L, rows, THREE.RGFormat, THREE.UnsignedByteType); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.name = 'blood weapon'; tex.needsUpdate = true;

  // a curved blade is drawn out along its curve: the middle of it in every column
  const bow = new Float32Array(L); { const o2 = o.name !== 'trident', first = new Float32Array(L); for (let x = 0; x < L; x++) { let a = 0, c = 0; for (let y = 0; y < H; y++) if (mask[y * L + x]) { a += y; c++; } first[x] = c && o2 ? a / c : x ? first[x - 1] : H / 2; } for (let x = 0; x < L; x++) { let a = 0, c = 0; for (let i = Math.max(12, x - 24); i <= Math.min(L - 1, x + 24); i++) { a += first[i]; c++; } bow[x] = c ? a / c : first[x]; } }

  // ---- how it looks
  const rowZ = uniform(new THREE.Vector4()), rowW = uniform(new THREE.Vector4()), rowF = uniform(new THREE.Vector4()), face = uniform(f0); let shape = null;
  const lie = () => { if (mesh.geometry === shape) return; shape = mesh.geometry; const e = lay(mesh, toHold).elements; rowZ.value.set(e[2], e[6], e[10], e[14]); rowW.value.set(e[0] * wx + e[1] * wy, e[4] * wx + e[5] * wy, e[8] * wx + e[9] * wy, e[12] * wx + e[13] * wy); rowF.value.set(-e[0] * wy + e[1] * wx, -e[4] * wy + e[5] * wx, -e[8] * wy + e[9] * wx, -e[12] * wy + e[13] * wx); }; lie();
  const any = uniform(0), made = new Map(); for (const m of meshes) { const k = m.material; if (!made.has(k)) {
    const p = vec4(positionGeometry, 1), x = float(top).sub(rowZ.dot(p)).div(CELL * L), y = rowW.dot(p).sub(lo).div(CELL * H), side = step(rowF.dot(p), face), W = vec2(x.mul(L * CELL), y.mul(H * CELL)), px = fwidth(W).length(), lod = px.div(CELL).max(1).log2(), y2 = y.clamp(0.7 / H, 1 - 0.7 / H).add(side).mul(0.5), at = vec2(x.clamp(0, 1), y2), level = lod.min(4).toVar(), T = texture(tex, at).level(level), on = step(-0.001, x).mul(step(x, 1)).mul(any);
    const blood = Fn(() => { const raw = T.mul(vec4(on, 1, 1, 1)).toVar(), out = vec4(0).toVar(); If(raw.x.greaterThan(0.006), () => {
      const q = vec3(W.x.mul(380), W.y.mul(1500), side.mul(9)), sharp = smoothstep(0.0016, 0.0005, px), streak = mx_noise_float(q).mul(0.65).add(mx_noise_float(q.mul(vec3(2.6, 2.2, 1))).mul(0.35)).mul(sharp), age = now.sub(raw.y).max(0).mul(SPAN);
      const e = raw.x.mul(smoothstep(0.0008, 0.005, px).mul(0.6).add(1)).add(streak.mul(0.085).mul(smoothstep(0.75, 0.3, raw.x))), cover = smoothstep(0.03, 0.13, e), t = cover.mul(e.max(0).mul(e.max(0)).mul(3.1).add(e.max(0).mul(0.75)).add(0.05)), dry = smoothstep(DRY.film[0], DRY.film[1], age.mul(raw.x.mul(-0.75).add(1.25))); out.assign(vec4(t, dry, raw.x.mul(cover), cover)); }); return out; })().toVar();
    // beads and thick threads are round: the slope comes out of the picture itself, a cell to each side, so that they stay smooth from close by
    const slope = (nn) => { const e = lod.exp2().mul(0.8), h = (i, j) => { const v = texture(tex, at.add(vec2(e.mul(i / L), e.mul(j / (H * 2))))).level(level).x; return v.mul(v); }, tall = float(0.0013).div(e.mul(CELL * 2)).mul(on), gx = h(1, 0).sub(h(-1, 0)).mul(tall).clamp(-1.6, 1.6), gy = h(0, 1).sub(h(0, -1)).mul(tall).clamp(-1.6, 1.6); return nn.sub(transformNormalToView(rowW.xyz.normalize()).mul(gy)).add(transformNormalToView(rowZ.xyz.normalize()).mul(gx)).normalize(); };
    const body = blood.x.mul(-2.4).exp().oneMinus().toVar(), glow = vec3(0.4, 0.034, 0.012); // steel throws light back through the film: thin blood on iron is amber red though the iron is dark
    made.set(k, own(k, [[k.colorNode, (c) => { const thin = c.rgb.mul(exp(v3(FILM).mul(blood.x).negate())).add(glow.mul(blood.x.mul(blood.x.mul(-2.1).exp())).mul(mix(float(0.62), float(0.2), blood.y))); return mix(thin, mix(v3(DEEP), v3(DRIED), blood.y), blood.x.mul(-1.5).exp().oneMinus().mul(0.94)); }],
      [k.normalNode, slope],
      [k.roughnessNode, (r) => mix(r, mix(mix(float(0.3), float(0.1), body), float(0.68), blood.y), blood.w.mul(0.92))],
      [k.metalnessNode, (r) => r.mul(blood.x.mul(-7).exp())] /* no longer steel but a coat over it, or it stays black in the shade */])); } exchange(m, made.get(k)); }

  // ---- what lies on it
  const cell = (x, y, s) => (y + s * H) * L + x, inside = (x, y) => x >= 0 && y >= 0 && x < L && y < H && mask[y * L + x] === 1; let dirty = false, owed = 0, moving = 0, wantClear = false;
  const add = (x, y, s, v) => { const i = cell(x, y, s); if (v > 0.03) { film[i] = 1 - (1 - film[i]) * (1 - v); born[i] = clock(); } }, most = (x, y, s, v) => { const i = cell(x, y, s); if (v > film[i]) film[i] = v; born[i] = clock(); };
  const dab = (x, y, s, r, v, write) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { if (!inside(i, j)) continue; const d = ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2) / (r * r); if (d < 1) write(i, j, s, v * Math.sqrt(1 - d)); } };
  const drop = (x, y, s, ml) => { if (S.drops.length >= DROPS) { let j = 0; S.drops.forEach((d, i) => { if (d.ml < S.drops[j].ml) j = i; }); const d = S.drops[j]; dab(d.x, d.y, d.s, size(d.ml), 0.7, most); S.drops.splice(j, 1); } S.drops.push({ x, y, s, ml, age: 0, still: 0, w: Math.random() * 9 }); moving = 1; }, size = (ml) => (0.0021 * Math.cbrt(ml / 0.012)) / CELL;
  const spot = (x0, x1, from = 0, to = H) => { for (let t = 0; t < 30; t++) { const x = Math.floor(rnd(x0, x1)), y = Math.floor(rnd(from, to)); if (inside(x, y)) return [x, y]; } return null; };
  // A blow is worked out column by column, COLUMNS of them in a picture: all at once took 5 to 16 ms. It shows when the last one is done, a tenth of a second later
  const jobs = [], work = () => { const j = jobs[0]; for (const e = Math.min(j.to, j.x + COLUMNS); j.x < e; j.x++) j.column(j.x); if (j.x >= j.to) { jobs.shift(); j.done(); dirty = all = true; moving = 1; } };
  // it went in: a thin film, wiped into streaks as it came out, a ragged line where it stopped, more at the point
  function stab(depth, k) {
    const seed = Math.floor(Math.random() * 1e4), deep = clamp(depth * 1.5 + 0.09, 0.02, len - 0.01) / CELL; jobs.push({ x: 0, to: Math.min(L, Math.ceil(deep + 20)), column(x) { for (let s = 0; s < 2; s++) for (let y = 0; y < H; y++) {
      if (!mask[y * L + x]) continue; const w = y - bow[x], lane = noise(w * 0.42, 0, seed + s), wide = noise(w * 0.11, 3, seed + s), end = deep + noise(w * 0.16, 7, seed + s) * 13 + noise(w * 0.7, 9, seed + s) * 5; if (x > end + 8) continue; const f = x / deep, edge = !inside(x, y - 2) || !inside(x, y + 2) ? 0.1 : 0;
      const st = noise(x * 0.018, w * 0.45, seed + 11 + s) * 0.55 + noise(x * 0.045, w * 0.8, seed + 23 + s) * 0.35 + lane * 0.3 + wide * 0.35, pool = up(-0.15, 0.75, st), gone = up(-0.42, -0.05, st), front = up(end + 3, end - 5, x); let v = (0.1 + 0.4 * pool * pool + edge) * (0.45 + 0.55 * gone) * (0.72 + 0.5 * k) * front * (1.12 - 0.35 * f); v += 0.26 * up(5, 0, Math.abs(x - end + 5)) * up(-0.35, 0.4, wide + lane) * (0.5 + 0.5 * k); v += 0.3 * up(30, 0, x) * up(-0.4, 0.5, st); add(x, y, s, v); } }, done() {
    for (let i = 0; i < 16 + 26 * k; i++) { const p = spot(0, deep * 1.02); if (p) dab(p[0], p[1], i & 1, 0.7 + 1.7 * Math.random() ** 2, rnd(0.4, 0.85), most); } // small beads that stay
    for (let i = 0; i < 3 + 7 * k; i++) { const p = spot(0, deep * Math.sqrt(Math.random())); if (p) drop(p[0], p[1], i & 1, rnd(0.004, 0.012 + 0.02 * k)); } } });
  }
  // it was drawn across: an uneven smear along the edge that cut, dragged back from it, most in the forward third
  function slash(side, k, length) {
    const seed = Math.floor(Math.random() * 1e4), mid = L * rnd(0.2, 0.3), half = clamp((length ?? 0.12) * 1.5, 0.12, 0.26) / CELL; jobs.push({ x: 0, to: L, column(x) { const e = up(half * 1.25, half * 0.25, Math.abs(x - mid)); if (e <= 0) return; const wide = 1.7 * (5 + 15 * (noise(x * 0.055, 0, seed) * 0.5 + 0.5) + 4 * noise(x * 0.21, 1, seed)) * (0.45 + 0.65 * k) * (0.4 + 0.6 * e); let y0 = -1; for (let i = 0; i < H; i++) { const y = side > 0 ? H - 1 - i : i; if (mask[y * L + x]) { y0 = y; break; } } if (y0 < 0) return;
      for (let s = 0; s < 2; s++) { const w = wide * (s ? 0.7 : 1); for (let i = 0; i < w * 1.6; i++) { const y = side > 0 ? y0 - i : y0 + i; if (y < 0 || y >= H || !mask[y * L + x]) break; const st = noise(x * 0.5 + i * 0.12, i * 0.06, seed + 5 + s) * 0.6 + noise(x * 1.2, i * 0.13, seed + 8 + s) * 0.35, v = (0.3 * up(w * 1.5, w * 0.1, i) + 0.4 * up(3.5, 0, i)) * (0.55 + 0.65 * up(-0.5, 0.5, st)) * (0.6 + 0.6 * k) * e; add(x, y, s, v); } } }, done() {
    for (let i = 0; i < 3 + 7 * k; i++) { const x = Math.floor(clamp(mid + rnd(-0.8, 0.8) * half, 2, L - 2)); for (let j = 0; j < H; j++) { const y = side > 0 ? H - 1 - j : j; if (mask[y * L + x]) { const q = side > 0 ? y - 2 : y + 2; if (inside(x, q)) drop(x, q, i & 1, rnd(0.004, 0.009 + 0.014 * k)); break; } } }
    for (let i = 0; i < 14 + 22 * k; i++) { const p = spot(mid - half, mid + half); if (p) dab(p[0], p[1], i & 1, rnd(0.6, 1.6), rnd(0.3, 0.75), most); } } });
  }
  const D3 = new THREE.Vector3(), O = new THREE.Matrix4(), tipNow = new THREE.Vector3(), tipWas = new THREE.Vector3(), fast = new THREE.Vector3(); let seen = false;
  S.blow = (hit) => {
    let k, cut = 'thrust', depth, side = 1, length; if (typeof hit === 'number') { if (!(hit > 0)) { S.clear(); return; } k = clamp(hit); depth = 0.04 + 0.17 * k; S.amount = Math.max(S.amount, k); } else { if (!hit) return; k = clamp(hit.k ?? (hit.wound ? hit.wound / 58 : 0.5), 0.1, 1); cut = hit.cut ?? 'thrust'; depth = hit.depth ?? 0.03 + 0.12 * k; length = hit.len; S.amount = Math.min(1, S.amount * 0.6 + 0.2 + 0.5 * k); }
    o.updateWorldMatrix(true, false); if (hit.dir) { O.copy(hold.local).invert(); O.premultiply(o.matrixWorld).invert(); D3.set(hit.dir[0], hit.dir[1], hit.dir[2]).transformDirection(O); side = D3.x * wx + D3.y * wy >= 0 ? 1 : -1; }
    if (cut === 'slash' || cut === 'graze') slash(side, cut === 'graze' ? k * 0.45 : k, length); else stab(depth, k); any.value = 1;
  };
  function creep(dt) { // drops go down along the blade as it is held now, or out to the point when it is swung hard
    O.copy(hold.local).invert(); O.premultiply(o.matrixWorld); tipNow.set((lo + hi) / 2 * wx, (lo + hi) / 2 * wy, tip).applyMatrix4(O); if (seen) fast.copy(tipNow).sub(tipWas).divideScalar(dt).clampLength(0, 12); else fast.set(0, 0, 0); tipWas.copy(tipNow); seen = true; const v2 = Math.min(400, fast.lengthSq()); I.copy(O).invert(); D3.set(0, -9.81, 0).transformDirection(I); const throwOut = v2 > 9 ? v2 / 0.9 : 0, gx = -(D3.z * 9.81 + throwOut), gy = (D3.x * wx + D3.y * wy) * 9.81; // in cells: x counts from the point back
    const g = Math.hypot(gx, gy), ux = gx / (g || 1), uy = gy / (g || 1); let alive = false;
    for (let i = S.drops.length - 1; i >= 0; i--) { const d = S.drops[i], x0 = d.x, y0 = d.y; d.age += dt; const stiff = up(75, 25, d.age), pull = (g / 9.81) * stiff * (d.ml - PIN * (1 + 0.5 * Math.sin(d.w))); const way0 = clamp((pull * 3.6 * dt) / CELL, 0, 26); let way = way0, blocked = false; if (way > 0.02) { alive = true; spoil(d); if (d.edge) { d.s = 1 - d.s; spoil(d); d.s = 1 - d.s; } }
      for (; way > 0; way -= 0.8) { const q = Math.min(0.8, way); d.w += q * 0.05; let go = false; for (const a of [0, 0.5, -0.5, 1, -1, 1.4, -1.4]) { const b = a + 0.25 * Math.sin(d.w * 3), c = Math.cos(b), n2 = Math.sin(b), x = d.x + (ux * c - uy * n2) * q, y = d.y + (ux * n2 + uy * c) * q; if (inside(Math.floor(x), Math.floor(y))) { d.x = x; d.y = y; go = true; break; } } if (!go) { blocked = true; break; } const r = Math.max(0.9, size(d.ml) * 0.55), x = Math.floor(d.x), y = Math.floor(d.y); dab(d.x, d.y, d.s, r, 0.27, most); const f = film[cell(x, y, d.s)]; d.ml += f > 0.45 ? 0.00001 : -0.000022; if (d.ml < 0.0015) break; }
      if (way0 > 0.02) { d.x = (d.x + x0) / 2; d.y = (d.y + y0) / 2; spoilt.push(d.x, d.y, d.s, Math.hypot(d.x - x0, d.y - y0) + size(d.ml) + 4); d.x = d.x * 2 - x0; d.y = d.y * 2 - y0; } if (d.ml < 0.0015) { S.drops.splice(i, 1); continue; }
      let gone = false; for (let j = 0; j < i; j++) { const e = S.drops[j]; if ((e.s === d.s || blocked) && (e.x - d.x) ** 2 + (e.y - d.y) ** 2 < (size(d.ml) + size(e.ml)) ** 2 * 0.3) { both(d, x0, y0); both(d); both(e); if (d.ml > e.ml && !blocked) { e.x = d.x; e.y = d.y; e.s = d.s; } e.ml += d.ml; e.age = Math.min(e.age, d.age); both(e); S.drops.splice(i, 1); gone = alive = true; break; } } if (gone) continue;
      if (blocked) { d.edge = true; if (d.ml * Math.max(1, g / 9.81) > FULL) { Q.set(0, 0, top - d.x * CELL); const w = lo + d.y * CELL; Q.x = w * wx - f0 * wy; Q.y = w * wy + f0 * wx; Q.applyMatrix4(O); const fling = throwOut > 40 ? 0.8 : 0; drip(Q, d.ml * 0.72, fast.x * fling, fast.y * fling, fast.z * fling); both(d, x0, y0); both(d); d.ml *= 0.28; alive = true; } } else d.edge = false;
      if (d.age > 80 && way <= 0) { both(d); dab(d.x, d.y, d.s, size(d.ml), 0.95, most); if (d.edge) dab(d.x, d.y, 1 - d.s, size(d.ml), 0.95, most); S.drops.splice(i, 1); alive = true; }
    } moving = S.drops.length ? 1 : 0; if (!moving) seen = false; return alive;
  }
  // The picture: the film, a hem round the blade so that nothing pale shows at its edge, the drops on top. Only squares in which something changed are worked out again: x y half side
  const spoilt = []; let all = true; const spoil = (d) => spoilt.push(d.x, d.y, d.s, size(d.ml) * 1.2 + 5), both = (d, x = d.x, y = d.y) => { const r = size(d.ml) * 1.2 + 5; spoilt.push(x, y, 0, r, x, y, 1, r); };
  const base = (x0, x1, y0, y1, s) => { x0 = Math.max(0, x0); x1 = Math.min(L - 1, x1); y0 = Math.max(0, y0); y1 = Math.min(H - 1, y1); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = cell(x, y, s); if (!mask[y * L + x]) continue; data[i * 2] = film[i] * 255; const t = born[i]; data[i * 2 + 1] = t ? Math.max(1, Math.min(255, t / UNIT)) : 0; }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (hem[y * L + x]) { let b = 0, a = 0, c = 0; for (let e = 0; e < AROUND.length; e += 2) { const X = x + AROUND[e], Y = y + AROUND[e + 1]; if (inside(X, Y)) { const q = cell(X, Y, s) * 2; b += data[q]; c++; if (data[q + 1] > a) a = data[q + 1]; } } const q = cell(x, y, s) * 2; data[q] = c ? b / c : 0; data[q + 1] = a; } };
  let stampNow = 1; const over = (x, y, s, v) => { const q = cell(x, y, s) * 2; if (v * 255 > data[q]) data[q] = v * 255; data[q + 1] = stampNow; };
  function show() {
    if (all) for (let s = 0; s < 2; s++) base(0, L - 1, 0, H - 1, s); else for (let i = 0; i < spoilt.length; i += 4) { const [x, y, s, r] = [spoilt[i], spoilt[i + 1], spoilt[i + 2], spoilt[i + 3]]; base(Math.floor(x - r), Math.ceil(x + r), Math.floor(y - r), Math.ceil(y + r), s); } spoilt.length = 0; all = false;
    stampNow = Math.max(1, Math.min(255, clock() / UNIT)); for (const d of S.drops) { const r = size(d.ml) * (d.edge ? 1.15 : 1); dab(d.x, d.y, d.s, r, 1, over); if (d.edge) dab(d.x, d.y, 1 - d.s, r, 1, over); } tex.needsUpdate = true;
  }
  const AROUND = [1, 0, -1, 0, 0, 1, 0, -1, 2, 0, -2, 0, 0, 2, 0, -2, 1, 1, -1, 1, 1, -1, -1, -1, 0, 3, 0, -3, 3, 0], hem = new Uint8Array(L * H); for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) if (!mask[y * L + x]) for (let e = 0; e < AROUND.length; e += 2) if (inside(x + AROUND[e], y + AROUND[e + 1])) { hem[y * L + x] = 1; break; }
  S.step = (dt) => { lie(); if (jobs.length) work(); if (!moving && !dirty) return; owed += dt; if (owed < 1 / BLADE_RATE) return; const t = Math.min(owed, 0.2); owed = 0; o.updateWorldMatrix(true, false); if (S.drops.length && creep(t)) dirty = true; if (dirty) { show(); dirty = false; } };
  S.back = (s) => { for (let i = 0; i < born.length; i++) if (born[i]) born[i] = Math.max(0.01, born[i] - s); dirty = all = true; };
  S.clear = () => { jobs.length = 0; if (!any.value) return; film.fill(0); born.fill(0); data.fill(0); S.drops.length = 0; S.amount = 0; any.value = 0; moving = 0; dirty = false; all = true; spoilt.length = 0; seen = false; tex.needsUpdate = true; };
  S.dispose = () => { tex.dispose(); }; S.bytes = L * rows * 2 * 1.333; S.size = [L, rows]; S.turn = ang; return S;
}
