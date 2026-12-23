// Blood on the sand. Drops, pools, bloody soles and what rubs them out are kept in one store for the whole bout and drawn into one picture of the ground round the fight.
// The sand of materials.js reads that picture (spilled): its own grains break the edges, its own relief, prints, sun and shadow lie over the stain. No extra draw in the scene.
//   const s = sandBlood(ctx);   drop(x, z, ml, vx, vz, height, wait)   pour(x, z, ml)   foot(x, z, yaw, side, man)   scuff(x, z, yaw, wide, long, k)   tick(dt)   clear()   release()
// mark(kind, ...) is called by makeTracks of sand.js for every mark it presses, so that a print and what it does to a stain lie in the same place.
// The picture: red how much blood, green the same times its state: 1 a wet skin, FRESH just soaked in, 0 old and brown. All numbers are S (assumed), judged by eye.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, attribute, cameraPosition, cos, exp, float, instanceIndex, max, mix, mx_noise_float, normalWorld, outputStruct, positionGeometry, positionWorld, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { MARK } from './sand.js';
import { paintInto } from './gore.js';

const SPAN = 26, TEXELS = 2048, BEND = 5;         // m, texels of the picture, two bytes each (11 MB with its smaller copies); how much closer they lie in the middle: 2 mm there, 6 mm at 2 m, 16 mm at 5 m
const AHEAD = 1.2, MOVED = 1.3, FAR = 5;          // m  the middle lies so far before the visitor; how far he goes before it follows; from farther off it lies where the last blood fell
const MOST = 6144, FLOATS = 12, KIND = { drop: 0, pool: 1, rub: 2, tread: 3, print: 4, specks: 5 };
const FRESH = 0.72, DULL = [6, 0.5], BROWN = [25, 280], SHINE = 0.7; // state when just soaked in; s and state after which it is dull; s until it begins to turn brown and is brown; s that a drop still shines
const FLAT = [7, 1.6], LONGEST = 4.5, SIZES = [0.62, 1.25, 2.2], RIM = [1.15, 1.8, 7]; // how much wider than the drop its mark is, and how much more when it falls fast; longest mark of a flat throw; drops of one size leave marks of unlike sizes: least, how much more, power; the damp sand round a mark: reach at first and in the end, s
const SPLIT = { ml: 0.022, height: 0.4, most: 3 };  // a drop of that much that falls so far throws up to so many specks
const POOL = 0.45, WIDE = [0.021, 0.47], SOAK = 5, SKIN = 0.03, DRINK = 0.0035, FULL = 0.35, POOLS = 64; // ml from which a stain is a pool; radius (m) of 1 ml and its power; s of spreading; cm of blood on top that shine; ml a cm2 of dry sand drinks a second; ml per cm2 that halve this
const SOLE = [0.046, 0.126], TAKES = 0.6, KEEPS = 0.62, LEAST = 0.14, THIN = 0.2; // half width and length as in arena.js; share of wet blood a sole takes along, what is left of it after each print, the least that still marks; a drop spread so wide in the sand wets a sole less than its size says
const TICK = 0.1, TILES = 8, EVERY = { pool: 0.5, fresh: 0.8, old: 8 }, SETTLES = 9, FOURTH = 4, SPOT = 1.6, STRAY = 3; // s between two drawings; the whole picture is only drawn when its middle moves: else what is new goes on top, and one place is drawn afresh: a pool that changed or one of 8 x 8 parts. EVERY: after so many s each wants its turn, whoever has waited the most of its own time gets it; SETTLES: s for which a part with new drops counts as fresh; every fourth turn goes to the part that waited longest, so none can starve; SPOT: m, pools so close together are drawn in one go; STRAY: m that blood far from the visitor may lie off the middle
const PLAIN = [0.42, 0.055, 0.036], DARK = [0.31, 0.06, 0.04], OLD = [0.225, 0.13, 0.1], DAMP = [0.76, 0.6, 0.51], WET = [0.03, 0.0024, 0.0016], GLEAM = [0.62, 0.5, 0.4]; // what is left of the light of the sand: fresh, dull, brown; and the colour of blood that stands on it
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// ---- read by materials.js
const target = new THREE.RenderTarget(TEXELS, TEXELS, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); target.texture.colorSpace = THREE.NoColorSpace; target.texture.anisotropy = 8; target.texture.name = 'blood on sand';
const middle = uniform(new THREE.Vector2()), on = uniform(0);
const bent = (r) => r.mul(1 + BEND).div(r.abs().mul(BEND).add(1)), straight = (v) => v.div(float(1 + BEND).sub(v.abs().mul(BEND)));
// p: place, sc: slope of the clumps, grains, clump, crumb, hills: how light the four pictures of the sand are there (0.5 on average), pm: metres under a pixel, near: 1 where single grains are seen, hollow: light of the prints
export function spilled({ p, sc, grains, clump, crumb, hills, pm, near, light }) {
  const at = (v) => bent(v.sub(middle).div(SPAN / 2)).mul(0.5).add(0.5), q = p.add(sc.mul(0.0035)).toVar(), e = 0.004, t = texture(target.texture, at(q)).toVar(), tx = texture(target.texture, at(q.add(vec2(e, 0)))).r, tz = texture(target.texture, at(q.add(vec2(0, e)))).r, r = q.sub(middle).div(SPAN / 2), k = smoothstep(1, 0.86, max(r.x.abs(), r.y.abs())).mul(on).toVar();
  // Each grain takes blood or stays clean: that breaks the edge. It gathers in the low places, so the edge of a pool follows the ripples and prints.
  const low = light.oneMinus().mul(0.8).sub(hills.sub(0.5).mul(0.9)), rough = clump.sub(0.5).mul(0.9).add(crumb.sub(0.5).mul(0.8)).add(grains.sub(0.5).mul(near).mul(0.7)).toVar(), dense = max(r.x.abs(), r.y.abs()).mul(BEND).add(1), sharp = smoothstep(0.012, 0.003, pm).mul(smoothstep(0.016, 0.005, dense.mul(dense).mul(SPAN / TEXELS / (1 + BEND)))).toVar(), much = t.r.mul(k).toVar(), some = smoothstep(0.02, 0.12, much).toVar();
  // where a pixel or a texel is larger than the grains the average is right, not the grain
  const cover = mix(much.mul(rough.mul(0.8).add(1)).clamp(0, 1), smoothstep(0.24, 0.7, much.add(rough.mul(0.62).add(low.mul(0.5)).mul(some))), sharp).toVar(), state = t.g.div(t.r.max(0.012)).clamp(0, 1).toVar(), film = smoothstep(0.8, 0.96, state.add(rough.mul(0.24)).add(low.mul(0.16))).mul(smoothstep(0.55, 0.85, much)).toVar(), dull = smoothstep(FRESH, DULL[1], state), brown = smoothstep(DULL[1], 0.03, state).toVar();
  const stain = mix(mix(vec3(...PLAIN), vec3(...DARK), dull), vec3(...OLD), brown).mul(mix(float(1.35), float(0.85), much)).mul(smoothstep(0.3, 0.5, much).mul(smoothstep(0.98, 0.7, much)).mul(brown).mul(-0.38).add(1)).mul(rough.mul(0.9).add(1)), lean = vec2(tx.sub(t.r), tz.sub(t.r)).div(e).mul(k).mul(0.0022).clamp(-0.5, 0.5);
  return {
    tint: (c) => mix(mix(c.mul(mix(vec3(1), vec3(...DAMP), smoothstep(0.03, 0.3, much).mul(sharp).mul(brown.mul(-0.5).add(1)))), c.mul(stain), cover), vec3(...WET), film.mul(0.94)),
    slope: (s) => mix(s.mul(cover.mul(0.25).add(1)).add(lean.mul(near.mul(0.5).add(0.5))), s.mul(0.045), film), // wet grains cling together in a shallow dent; what stands on them is level
    rough: (v) => mix(mix(v, float(0.72), cover.mul(smoothstep(0.45, FRESH, state))), float(0.1), film.mul(film)),
    gleam: (soft) => soft.dot(vec3(0.3, 0.5, 0.2)).mul(film).mul(positionWorld.sub(cameraPosition).normalize().dot(normalWorld).abs().oneMinus().pow(5).mul(0.96).add(0.03)).mul(vec3(...GLEAM)), // what it mirrors: low over the ground that is the sunlit stands and the awning, not blue sky, which on red would look violet
  };
}

// ---- the store and the picture
const all = new WeakMap();
export function sandBlood(ctx) {
  const had = all.get(ctx); if (had) { had.users++; return had; }
  const a = new Float32Array(MOST * FLOATS), ib = new THREE.InstancedInterleavedBuffer(a, FLOATS), g = new THREE.InstancedBufferGeometry(), now = uniform(0), first = uniform(1), part_ = uniform(new THREE.Vector4()), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); // not DynamicDrawUsage: three then sends all 295 kB with every painting
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); for (let k = 0; k < 3; k++) g.setAttribute(`b${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); g.instanceCount = 0;
  // b0: x, z, turn, moment; b1: half width, half length, kind, number; b2: how much, wet skin, tail, ml
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true }), b0 = attribute('b0', 'vec4'), b1 = attribute('b1', 'vec4'), b2 = attribute('b2', 'vec4'), vP = varying(vec4(0), 'gsP'), vS = varying(vec4(0), 'gsS'), vK = varying(vec4(0), 'gsK'), vD = varying(vec3(0), 'gsD');
  Object.assign(m, { name: 'blood on sand', toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  // first: marks before it are left out; part_: only this part of the ground is drawn, x, z from and to. Mark 0 is a sponge that wipes the part.
  m.vertexNode = Fn(() => {
    const far = b0.xy.sub(middle).abs().div(SPAN / 2), r = max(far.x, far.y).min(1), dense = r.mul(BEND).add(1), texel = dense.mul(dense).mul(SPAN / TEXELS / (1 + BEND)).toVar(); // a mark smaller than a texel is drawn as large as one, and paler
    const size = max(b1.xy, vec2(texel.mul(1.1))).toVar(), pale = b1.x.mul(b1.y).div(size.x.mul(size.y)), c = cos(b0.z), s = sin(b0.z), p = positionGeometry.xz.mul(size.mul(1.95).add(texel)), w = b0.xy.add(vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s)))), i = float(instanceIndex), sponge = step(i, 0.5), reach = size.length().mul(1.95).add(texel.mul(1.5)), out = max(max(part_.x.sub(b0.x), b0.x.sub(part_.z)), max(part_.y.sub(b0.y), b0.y.sub(part_.w))).sub(reach), u = bent(mix(w, mix(part_.xy, part_.zw, positionGeometry.xz.mul(0.5).add(0.5)), sponge).sub(middle).div(SPAN / 2)).toVar();
    vP.assign(vec4(u, b0.xy)); vS.assign(vec4(size, mix(b1.z, float(9), sponge), b1.w)); vK.assign(vec4(b2.x.mul(pale), b2.y, b2.z, now.sub(b0.w))); vD.assign(vec3(c, s, texel)); return vec4(u.x, u.y.negate(), 0.5, 1).add(vec4(9, 0, 0, 0).mul(max(step(i, first.sub(0.5)), sponge.oneMinus().mul(max(max(step(now, b0.w.sub(1e-4)), step(0, out)), step(1, max(far.x, far.y).sub(0.05)))))));
  })();
  m.fragmentNode = outputStruct(Fn(() => { // as a struct: three gives a picture of two channels only two values, and the blending needs the fourth
    const w = straight(vP.xy).mul(SPAN / 2).add(middle).toVar(); Discard(w.x.lessThan(part_.x).or(w.y.lessThan(part_.y)).or(w.x.greaterThan(part_.z)).or(w.y.greaterThan(part_.w)));
    const d = w.sub(vP.zw).toVar(), p = vec2(d.x.mul(vD.x).sub(d.y.mul(vD.y)), d.x.mul(vD.y).add(d.y.mul(vD.x))).toVar(), q = p.div(vS.xy).toVar(), kind = vS.z, seed = vS.w, age = vK.w, ragged = mx_noise_float(vec3(w.mul(55), seed.mul(7))).toVar();
    const much = float(0).toVar(), gone = float(0).toVar(), film = float(0).toVar(), aged = age.toVar();
    If(kind.lessThan(0.5), () => { // a drop: round, or drawn out to a tail along its flight
      const y = q.y.div(vK.z.mul(0.35).add(1)), thin = smoothstep(-0.2, 1, y).mul(vK.z).mul(0.75).oneMinus(), lumps = mx_noise_float(vec3(q.mul(1.5), seed.mul(91))).mul(0.5).toVar(), l = vec2(q.x.div(thin.max(0.12)), y).length().add(ragged.mul(0.24)).add(lumps).toVar(), rim = mix(float(RIM[0]), float(RIM[1]), exp(age.div(-RIM[2])).oneMinus());
      much.assign(smoothstep(1.2, 0.3, l).mul(vK.x).max(smoothstep(rim, 0.6, l).mul(vK.x).mul(0.46))); gone.assign(much); film.assign(exp(age.div(-SHINE))); // wet grains cling in lumps, and damp creeps out round them
    }).ElseIf(kind.lessThan(1.5), () => { // a pool: large and small bays that stay where they are while it grows; the skin lies in the middle
      const l = p.length().toVar(), way = p.div(l.max(1e-4)), turned = vec2(w.x.mul(0.8).sub(w.y.mul(0.6)), w.x.mul(0.6).add(w.y.mul(0.8))), out = mx_noise_float(vec3(way.mul(1.3).add(seed.mul(17)), seed.mul(31))).mul(0.42).add(mx_noise_float(vec3(turned.mul(9), 3)).mul(float(0.022).div(vS.x.max(0.06)))).add(mx_noise_float(vec3(turned.mul(34), 8)).mul(float(0.009).div(vS.x.max(0.06)))).toVar(), edge = vS.x.mul(out.add(1)).add(ragged.mul(0.004)).sub(l).toVar(), inner = edge.div(vS.x).toVar();
      much.assign(smoothstep(-0.003, vS.x.mul(0.16).add(0.008), edge).mul(mx_noise_float(vec3(w.mul(27), 5)).mul(0.22).add(0.72)).add(smoothstep(vS.x.mul(-0.12).sub(0.012), 0.004, edge).mul(0.22)).mul(vK.x)); gone.assign(much); film.assign(smoothstep(0.1, 0.3, inner.sub(vK.y.sqrt().oneMinus().mul(1.1))).mul(step(0.02, vK.y))); aged.addAssign(smoothstep(0.22, 0.02, inner).mul(age.min(60)).mul(1.5));
    }).ElseIf(kind.lessThan(2.5), () => { // sand pushed over it
      const l = vec2(q.x, q.y.abs().sub(0.5).max(0).mul(2)).length().add(ragged.mul(0.2)).add(mx_noise_float(vec3(w.mul(17), seed.mul(5))).mul(0.4)), k = smoothstep(1.1, 0.75, l).mul(vK.x).mul(smoothstep(-0.75, 0.1, mx_noise_float(vec3(w.mul(38), seed.mul(4)))).mul(0.6).add(0.4)).toVar(); gone.assign(k); much.assign(k.mul(vK.y).mul(mx_noise_float(vec3(q.x.mul(7), q.y.mul(1.2), seed.mul(9))).mul(0.5).add(0.5)));
    }).ElseIf(kind.lessThan(4.5), () => { // a sole, the shape of the prints in sand.js
      const way = step(0.5, seed).mul(2).sub(1), x = q.x.mul(way), part = (cx, cy, a, b) => vec2(x.sub(cx).div(a), q.y.sub(cy).div(b)).length(), l = part(0, -0.6, 0.72, 0.4).min(part(-0.04, 0.42, 1, 0.46)).min(part(0.3, -0.08, 0.5, 0.62)).add(ragged.mul(0.13)).toVar(), sole = smoothstep(1.08, 0.8, l), patch = mx_noise_float(vec3(w.mul(42), seed.mul(3))).toVar();
      If(kind.lessThan(3.5), () => { gone.assign(smoothstep(0.85, 1.05, l).mul(smoothstep(1.5, 1.15, l)).mul(smoothstep(-0.35, 0.25, patch)).mul(0.85).max(sole.mul(smoothstep(-0.25, 0.3, patch).mul(0.35).add(0.55))).mul(vK.x)); much.assign(sole.mul(gone).mul(vK.y)); }) // it presses the blood in and lifts some of it; the edge caves in, clean
        .Else(() => { much.assign(sole.mul(smoothstep(-0.25, 0.25, patch.add(vK.x.sub(0.45).mul(0.7)))).mul(vK.x.mul(0.45).add(0.5))); gone.assign(much); });
    }).ElseIf(kind.greaterThan(8), () => { gone.assign(1); }).Else(() => { const l = q.length(); much.assign(smoothstep(1.05, 0.8, l).mul(smoothstep(vK.x.oneMinus().sub(0.22), vK.x.oneMinus().add(0.12), mx_noise_float(vec3(w.mul(75), seed.mul(3))).mul(0.62).add(0.5)))); gone.assign(much); }); // many drops of long ago in one mark
    const soaked = mix(float(DULL[1]), float(FRESH), exp(aged.div(-DULL[0]))).mul(smoothstep(BROWN[0], BROWN[1], aged).oneMinus()), state = mix(soaked, float(1), film);
    return vec4(much, much.mul(state), 0, gone);
  })());
  const mesh = new THREE.Mesh(g, m); mesh.name = 'blood on sand'; mesh.frustumCulled = false; scene.add(mesh);

  let n = 1, shown = 1, lo = 0, hi = 0, clock = 0, wait = 0, turns = 0, all_ = true; const last = new THREE.Vector2(NaN, 0), want = new THREE.Vector2(), V = new THREE.Vector3(), was = new THREE.Color(), zero = new THREE.Color(0, 0, 0);
  const pools = Array.from({ length: POOLS }, () => ({ i: -1, ml: 0, top: 0, fed: -99, dirty: false, drawn: -99, r: 0, film: 0 })), soles = new WeakMap(), nobody = {}, falls = Array.from({ length: 64 }, () => ({ t: -1, x: 0, z: 0, ml: 0, vx: 0, vz: 0, h: 0 })), parts = Array.from({ length: TILES * TILES }, () => ({ drawn: -99, fresh: -99 })), cells = new Int32Array(4096), stays = new Uint8Array(MOST), moves = new Int32Array(MOST);
  const touch = (i) => { if (i < lo) lo = i; if (i > hi) hi = i; };
  // the parts that x, z, r touches hold something new
  const part = (v, c) => { const d = clamp((v - c) / (SPAN / 2), -1, 1); return clamp(Math.floor((((d * (1 + BEND)) / (1 + Math.abs(d) * BEND)) * 0.5 + 0.5) * TILES), 0, TILES - 1); };
  const fresh = (x, z, r, t = clock) => { const c = middle.value, x1 = part(x + r, c.x), z1 = part(z + r, c.y); for (let v = part(z - r, c.y); v <= z1; v++) for (let u = part(x - r, c.x); u <= x1; u++) { const p = parts[v * TILES + u]; if (t > p.fresh) p.fresh = t; } };
  const put = (kind, x, z, yaw, w, l, much, film = 0, tail = 0, ml = 0, t = clock, seed = Math.random()) => {
    if (n >= MOST) join(); const i = n++, o = i * FLOATS; a[o] = x; a[o + 1] = z; a[o + 2] = yaw; a[o + 3] = t; a[o + 4] = w; a[o + 5] = l; a[o + 6] = kind; a[o + 7] = seed; a[o + 8] = much; a[o + 9] = film; a[o + 10] = tail; a[o + 11] = ml; g.instanceCount = n; touch(i); if (kind < 1.5) fresh(x, z, Math.hypot(w, l) * 1.95 + 0.01); return i;
  };
  // The store is full: old drops that lie in one hand's breadth become one mark of many specks with the same area, first those away from the eye, small steps first. Rubbed places keep their order, so nothing comes back.
  function join() {
    let free = 0; for (let step = 0; step < 6 && free < MOST / 6; step++) { const size = 0.05 * 1.6 ** step, off = [4, 2.5, 1.5, 0, 0, 0][step], old = [30, 20, 15, 10, 5, 0][step]; cells.fill(-1); if (!step) stays.fill(1);
      for (let i = 1; i < n; i++) { const o = i * FLOATS, k = a[o + 6]; if (!stays[i] || (k !== KIND.drop && k !== KIND.specks) || clock - a[o + 3] < old || Math.hypot(a[o] - middle.value.x, a[o + 1] - middle.value.y) < off) continue;
        const cx = Math.floor(a[o] / size), cz = Math.floor(a[o + 1] / size), h = ((cx * 73856093) ^ (cz * 19349663)) & 4095, j = cells[h], q = j * FLOATS; if (j < 0 || Math.floor(a[q] / size) !== cx || Math.floor(a[q + 1] / size) !== cz) { cells[h] = i; continue; }
        const area = (e) => a[e + 4] * a[e + 5] * a[e + 8], A = area(q), B = area(o), f = B / (A + B || 1), dx = a[o] - a[q], dz = a[o + 1] - a[q + 1], d = Math.hypot(dx, dz), R = Math.max(a[q + 5] + d * f, a[o + 5] + d * (1 - f)); a[q] += dx * f; a[q + 1] += dz * f; a[q + 3] += (a[o + 3] - a[q + 3]) * f; a[q + 4] = a[q + 5] = R; a[q + 6] = KIND.specks; a[q + 8] = clamp((A + B) / (R * R), 0.02, 1); a[q + 11] += a[o + 11]; stays[i] = 0; free++; } }
    if (!free) stays[1] = 0; let to = 1; for (let i = 1; i < n; i++) { moves[i] = stays[i] ? to : -1; if (!stays[i]) continue; if (to !== i) a.copyWithin(to * FLOATS, i * FLOATS, (i + 1) * FLOATS); to++; } for (const p of pools) if (p.i >= 0) p.i = moves[p.i]; n = to; lo = 0; hi = n - 1; all_ = true; s.joined++;
  }
  const poolOf = (i) => { let best = pools[0]; for (const p of pools) { if (p.i === i) return p; if (p.i < 0 ? best.i >= 0 : best.i >= 0 && p.fed < best.fed) best = p; } if (best.i > 0) { a[best.i * FLOATS + 9] = 0; touch(best.i); fresh(a[best.i * FLOATS], a[best.i * FLOATS + 1], a[best.i * FLOATS + 4] * 2); } best.i = i; best.dirty = true; best.r = best.film = 0; best.drawn = -99; best.ml = a[i * FLOATS + 11]; best.top = 0; best.fed = clock; return best; };
  const feed = (i, ml) => { const p = poolOf(i), o = i * FLOATS; p.ml += ml; p.top += ml; p.fed = clock; a[o + 3] = Math.max(a[o + 3] + (clock - a[o + 3]) * Math.min(1, (ml / p.ml) * 3), clock - 15); a[o + 11] = p.ml; };
  // the pool or drop that x, z falls into, last first; one that a foot or falling sand has broken takes no more
  const under = (x, z, more) => { for (let i = n - 1; i > 0; i--) { const o = i * FLOATS, k = a[o + 6]; if (k > 1.5 && k < 3.5) { if (Math.hypot(a[o] - x, a[o + 1] - z) < a[o + 5]) return -1; continue; } if (k > 1.5 || clock - a[o + 3] > (k ? 60 : 30)) continue; if (Math.hypot(a[o] - x, a[o + 1] - z) < a[o + 4] * (k ? 0.95 : 0.8) + more) return i; } return -1; };
  const toPool = (i) => { const o = i * FLOATS; a[o + 6] = KIND.pool; a[o + 5] = a[o + 4] = Math.sqrt(a[o + 4] * a[o + 5]); a[o + 8] = 1; a[o + 9] = 0; a[o + 10] = 0; };
  const land = (x, z, ml, vx, vz, height) => {
    const down = Math.sqrt(19.62 * Math.max(0.02, height)), flat = Math.hypot(vx, vz), size = 0.00621 * Math.cbrt(ml) * (SIZES[0] + SIZES[1] * Math.random() ** SIZES[2]) * (FLAT[0] + FLAT[1] * Math.min(1, Math.hypot(down, flat) / 5)), long = Math.min(LONGEST, Math.hypot(down, flat) / down); // half width: half the drop, spread
    return put(KIND.drop, x, z, flat > 0.05 ? Math.atan2(vx, vz) : Math.random() * 6.28, size * long ** -0.25, size * long ** 0.85, 1, 0, clamp((long - 1.15) / 1.6), ml);
  };

  const s = { mesh: null, users: 1, joined: 0, target, get count() { return n - 1; }, get pools() { return pools; }, now: () => clock, about: () => ({ middle: middle.value.toArray(), on: on.value }),
    // A drop lands: ml, its speed along the ground and the height it fell. wait: seconds until it is there.
    drop(x, z, ml, vx = 0, vz = 0, height = 1, wait = 0) {
      if (!(ml > 0) || !Number.isFinite(x + z)) return; if (wait > 0) for (const f of falls) if (f.t < 0) { f.t = clock + wait; f.x = x; f.z = z; f.ml = ml; f.vx = vx; f.vz = vz; f.h = height; return; }
      last.set(x, z); const i = under(x, z, 0); if (i >= 0) { const o = i * FLOATS; if (a[o + 6] > 0.5) { feed(i, ml); return; } if (a[o + 11] + ml > POOL) { a[o + 11] += ml; toPool(i); poolOf(i).top = ml; touch(i); return; } }
      land(x, z, ml, vx, vz, height); if (ml > SPLIT.ml && height > SPLIT.height) for (let k = Math.floor(Math.random() * (SPLIT.most + 0.6) + Math.min(2, ml * 6)); k > 0; k--) { const e = Math.random() * 6.28, r = 0.012 + 0.03 * Math.random(); land(x + Math.sin(e) * r + vx * 0.012, z + Math.cos(e) * r + vz * 0.012, 0.001 + 0.011 * Math.random() ** 3, Math.sin(e) + vx * 0.4, Math.cos(e) + vz * 0.4, 0.05); } // a few specks leap out of a heavy one
    },
    // Blood that runs onto one place. Call it as often as you like with what came since.
    pour(x, z, ml) { if (!(ml > 0) || !Number.isFinite(x + z)) return; last.set(x, z); let i = under(x, z, 0.012); if (i >= 0 && a[i * FLOATS + 6] < 0.5) { const had = a[i * FLOATS + 11]; toPool(i); a[i * FLOATS + 11] = had; } if (i < 0) { const r = WIDE[0] * Math.max(ml, 0.05) ** WIDE[1]; i = put(KIND.pool, x, z, 0, r * 0.7, r * 0.7, 1, 0, 0, 0); } feed(i, ml); },
    foot(x, z, yaw, side = 1, man = null) { s.tread(x + Math.sin(yaw) * 0.07, z + Math.cos(yaw) * 0.07, yaw, SOLE[0], SOLE[1], side > 0 ? 0.51 + 0.48 * Math.random() : 0.01 + 0.48 * Math.random(), man); },
    // x, z: the middle of the print; seed over a half: a left foot
    tread(x, z, yaw, w, l, seed, man = null) {
      if (n < 2) return; if (!man) { let near = 1.2; for (const q of ctx.arena?.games?.men ?? []) { const d = Math.hypot(q.x - x, q.z - z); if (q.shown !== false && d < near) { near = d; man = q; } } man ??= nobody; }
      let load = soles.get(man); if (!load) soles.set(man, (load = [0, 0])); const f = seed > 0.5 ? 0 : 1, c = Math.cos(yaw), e = Math.sin(yaw); let any = 0, wet = 0, when = 0; const thin = (k) => (k === KIND.drop || k === KIND.specks ? THIN : 1);
      for (let i = 1; i < n; i++) { const o = i * FLOATS, k = a[o + 6], dx = a[o] - x, dz = a[o + 1] - z, r = a[o + 5]; if (k > 1.5 && k < 3.5) continue; const u = Math.abs(dx * c - dz * e), v = Math.abs(dx * e + dz * c); if (u > w + r || v > l + r) continue; const share = Math.min(1, (a[o + 4] * a[o + 5] * a[o + 8] * 1.2 * thin(k)) / (w * l)), age = clock - a[o + 3]; if (age < 0) continue; any += share; when += share * a[o + 3]; wet += share * (k === KIND.pool ? Math.max(a[o + 9], 1 - age / 90) : k === KIND.drop ? 1 - age / 25 : 0) * (age < 90 && (k === KIND.pool || age < 25) ? 1 : 0); }
      if (load[f] > LEAST) put(KIND.print, x, z, yaw, w, l, load[f], 0, 0, 0, clock, seed); if (any > 0.03) put(KIND.tread, x, z, yaw, w, l, 1, clamp(any * 1.3 - 0.5, 0, 0.85), 0, 0, when / any, seed); // as old as the blood it presses: with the time of the step every old stain turned red again
      load[f] = Math.min(0.95, load[f] * KEEPS + (wet > 0.04 ? Math.min(1, wet) * TAKES : 0));
    },
    // sand pushed aside: over a stain it covers it and mixes some in
    rub(x, z, yaw, w, l, k) { if (n < 2) return; const c = Math.cos(yaw), e = Math.sin(yaw); let some = 0, new_ = 0, when = 0; for (let i = 1; i < n; i++) { const o = i * FLOATS, t = a[o + 6]; if (t > 1.5 && t < 3.5) continue; const dx = a[o] - x, dz = a[o + 1] - z, r = a[o + 5]; if (Math.abs(dx * c - dz * e) > w + r || Math.abs(dx * e + dz * c) > l + r) continue; const q = Math.min(1, (a[o + 4] * a[o + 5] * a[o + 8]) / (w * l)); some += q; when += q * a[o + 3]; new_ += q * clamp(1 - (clock - a[o + 3]) / 60); } if (some > 0.004) put(KIND.rub, x, z, yaw, w, l, clamp(k), Math.min(0.3, some * 0.15 + new_ * 0.2), 0, 0, when / some); },
    mark(kind, x, z, yaw, w, l, seed, man = null) { if (n < 2) return; if (kind === MARK.foot) s.tread(x, z, yaw, w, l, seed, man); else s.rub(x, z, yaw, w * 1.15, l * 1.05, kind === MARK.body ? 0.68 : kind === MARK.rake ? 0.7 : 0.86); },
    // a foot that slides: the furrow is pressed by sand.js, which calls mark() in turn
    scuff(x, z, yaw, wide = 0.07, long = 0.2, k = 1) { const t = ctx.arena?.marks; if (t?.add) { t.add(MARK.drag, x, z, yaw, wide * (0.6 + 0.4 * clamp(k)), long); if (ctx.sandBlood !== s) s.mark(MARK.drag, x, z, yaw, wide, long); } else s.mark(MARK.drag, x, z, yaw, wide, long); },
    tick(dt) {
      clock += dt / s.users; now.value = clock; const h = dt / s.users;
      for (const f of falls) if (f.t >= 0 && f.t <= clock) { f.t = -1; s.drop(f.x, f.z, f.ml, f.vx, f.vz, f.h); }
      for (const p of pools) { if (p.i < 0) continue; const o = p.i * FLOATS, r = a[o + 4], to = WIDE[0] * p.ml ** WIDE[1], cm2 = Math.PI * r * r * 1e4; if (clock - p.fed > SOAK * 5 && p.top < 0.01) { if (a[o + 9]) { a[o + 9] = 0; p.dirty = true; touch(p.i); } if (!p.dirty) p.i = -1; continue; } a[o + 4] = a[o + 5] = r + Math.max(0, to - r) * (1 - Math.exp(-h / SOAK)); p.top = Math.max(0, p.top - (DRINK * cm2 * h) / (1 + p.ml / cm2 / FULL)); a[o + 9] += (clamp(p.top / (cm2 * SKIN)) - a[o + 9]) * Math.min(1, h * 3); p.dirty ||= Math.abs(a[o + 4] - p.r) > 0.0015 || Math.abs(a[o + 9] - p.film) > 0.03; }
      wait -= h; const c = ctx.camera?.position; if (!c || !ctx.renderer || wait > 0) return; if (n < 2) { if (all_) draw(); return; }
      ctx.camera.getWorldDirection(V); const e = Math.hypot(V.x, V.z) || 1; const off = last.x === last.x && Math.hypot(last.x - c.x, last.y - c.z) > FAR; if (off) want.copy(last); else want.set(c.x + (V.x / e) * AHEAD, c.z + (V.z / e) * AHEAD);
      if (all_ || Math.max(Math.abs(want.x - middle.value.x), Math.abs(want.y - middle.value.y)) > (off ? STRAY : MOVED)) { const q = (SPAN / TEXELS) * 16; middle.value.set(Math.round(want.x / q) * q, Math.round(want.y / q) * q); draw(); return; }
      if (shown < n) { const from = shown; shown = n; paint(from, false); }
      // One place in a turn: whoever has waited the most of its own time. In a fixed order the first few would take every turn and the rest would never be seen
      let most = 1, pool = null, tile = -1; if (++turns % FOURTH) { for (const p of pools) if (p.dirty && p.i > 0) { const w = (clock - p.drawn) / EVERY.pool; if (w > most) { most = w; pool = p; } } }
      for (let i = 0; i < parts.length; i++) { const p = parts[i], w = (clock - p.drawn) / (p.drawn - p.fresh < SETTLES && turns % FOURTH ? EVERY.fresh : EVERY.old); if (w > most) { most = w; tile = i; } }
      if (tile >= 0) { const x = tile % TILES, z = Math.floor(tile / TILES), c = middle.value; parts[tile].drawn = clock; place(c.x + edge(x), c.y + edge(z), c.x + edge(x + 1), c.y + edge(z + 1)); } else if (pool) { let x0 = 1e4, z0 = 1e4, x1 = -1e4, z1 = -1e4; for (let k = -1; k < pools.length; k++) { const p = k < 0 ? pool : pools[k]; if (p.i < 1 || !p.dirty) continue; const o = p.i * FLOATS, r = a[o + 4] * 1.95 + 0.03, a0 = Math.min(x0, a[o] - r), b0 = Math.min(z0, a[o + 1] - r), a1 = Math.max(x1, a[o] + r), b1 = Math.max(z1, a[o + 1] + r); if (k >= 0 && Math.max(a1 - a0, b1 - b0) > SPOT) continue; x0 = a0; z0 = b0; x1 = a1; z1 = b1; } place(x0, z0, x1, z1); }
    },
    draw, join, place,
    clear() { n = shown = 1; g.instanceCount = 1; all_ = true; lo = MOST; hi = -1; for (const f of falls) f.t = -1; for (const p of parts) p.drawn = p.fresh = -99; for (const p of pools) { p.i = -1; p.fed = p.drawn = -99; p.dirty = false; } clock = now.value = wait = 0; last.set(NaN, 0); on.value = 0; for (const q of ctx.arena?.games?.men ?? []) soles.delete(q); soles.delete(nobody); },
    release() { if (--s.users > 0) return; s.clear(); all.delete(ctx); if (ctx.sandBlood === s) ctx.sandBlood = null; g.dispose(); m.dispose(); },
  };
  const edge = (k) => { const v = (k / TILES) * 2 - 1; return ((v / (1 + BEND - Math.abs(v) * BEND)) * SPAN) / 2; };
  // pools that lie wholly in what was just drawn have had their turn
  const seen = (x0, z0, x1, z1) => { for (const p of pools) if (p.i > 0) { const o = p.i * FLOATS, q = a[o + 4] * 1.95; if (a[o] - q > x0 && a[o] + q < x1 && a[o + 1] - q > z0 && a[o + 1] + q < z1) { p.dirty = false; p.drawn = clock; p.r = a[o + 4]; p.film = a[o + 9]; } } };
  function draw() { all_ = false; shown = n; for (const p of parts) { p.drawn = clock; p.fresh = -99; } for (let i = 1; i < n; i++) { const o = i * FLOATS; if (clock - a[o + 3] < SETTLES && a[o + 6] < 1.5) fresh(a[o], a[o + 1], Math.hypot(a[o + 4], a[o + 5]) * 1.95, a[o + 3]); } part_.value.set(-1e4, -1e4, 1e4, 1e4); paint(1, true); seen(-1e4, -1e4, 1e4, 1e4); }
  function place(x0, z0, x1, z1) { part_.value.set(x0, z0, x1, z1); paint(0, false); part_.value.set(-1e4, -1e4, 1e4, 1e4); seen(x0, z0, x1, z1); }
  function paint(from, wipe) {
    ib.clearUpdateRanges(); if (hi >= 0) ib.addUpdateRange(lo * FLOATS, (hi - lo + 1) * FLOATS); for (const p of pools) if (p.i > 0 && (p.i < lo || p.i > hi)) ib.addUpdateRange(p.i * FLOATS, FLOATS); if (ib.updateRanges.length) ib.needsUpdate = true; lo = MOST; hi = -1; // pools lie far apart in the store: each is sent alone, not all that lies between them
    wait = TICK; first.value = from; g.instanceCount = n; const r = ctx.renderer, back = r.getRenderTarget(), t = r.getMRT(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(was); r.setMRT(null); r.setRenderTarget(target); r.setClearColor(zero, 0); r.autoClear = wipe; paintInto(r, scene, eye); r.setRenderTarget(back); r.setMRT(t); r.setClearColor(was, alpha); r.autoClear = auto; on.value = n > 1 ? 1 : 0; s.drawn = (s.drawn ?? 0) + 1;
  }
  all.set(ctx, s); ctx.sandBlood = s; if (ctx.renderer) draw(); return s; // the first picture, still empty, prepares the shader
}
