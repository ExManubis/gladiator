// How the city is shaded. One material for everything built, one for the ground, one for leaves.
// Two maps of the valley from above stand in for a sun shadow map, which only reaches the amphitheatre:
// 'sunTop' holds, for every spot, the height below which the sun is hidden; 'site' holds roof height nearby, streets, gardens.
import * as THREE from 'three/webgpu';
import { mx_noise_float, attribute, color, float, Fn, int, mix, normalMap, normalWorld, positionWorld, positionLocal, smoothstep, step, texture, time, uv, varying, vec2, vec3, vec4, uniform, max, fract, clamp, cameraPosition, pmremTexture } from 'three/tsl';
import * as Shared from '../materials.js';
import { SKY, SUNLIGHT } from '../lightgrid.js';
import { LAYERS, TILE } from './kit.js';
import { height, green, ROADS, outside, RING_ROAD } from './plan.js';
import { sunDirection } from '../sun.js';
import { getFile } from '../assets.js';
import { ringAt } from '../oval.js';
import { citySun, lit as litBy } from './sunmap.js';

export const HALF = 512, SUNSIZE = 2048, SITESIZE = 1024, AO_DEPTH = 0.034;
const [BRICK, BASALT, EARTH, GRASS, WORN, TUFF] = ['brick', 'basalt', 'earth', 'grass', 'worn', 'tuff'].map((n) => LAYERS.indexOf(n)), GRADE = ['#4fa36c', '#4a86c8', '#e0a52e', '#c8503c'];
const WHEEL = { gauge: 1.45, lanes: [3.4, 7.9], wide: 0.16 };           // S  metres: width between the wheels of a cart, middle of each lane from the inner edge of the road, width of a track
const { evidence } = Shared, SKYLIGHT = SKY.colour.map((c) => c * SKY.power), GROUNDLIGHT = [0.46, 0.39, 0.29].map((c) => c * SUNLIGHT.power * 0.62); // light from above and, off sunlit ground, from below

async function pixels(url, S, out, off) { const b = await createImageBitmap(await (await getFile(url)).blob(), { imageOrientation: 'flipY' }); const c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, S, S); out.set(g.getImageData(0, 0, S, S).data, off); b.close(); }
export async function loadLayers(S = 1024) {
  const n = LAYERS.length, a = new Uint8Array(S * S * 4 * n), b = new Uint8Array(S * S * 4 * n), leaf = new Uint8Array(S * S * 4), la = new Uint8Array(S * S * 4);
  await Promise.all([...LAYERS.flatMap((l, i) => [pixels(`assets/city/${l}.jpg`, S, a, i * S * S * 4), pixels(`assets/city/${l}_n.jpg`, S, b, i * S * S * 4)]), pixels('assets/city/leaves.jpg', S, leaf, 0), pixels('assets/city/leaves_a.jpg', S, la, 0)]);
  for (let i = 0; i < leaf.length; i += 4) leaf[i + 3] = la[i];
  const array = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.still = true; t.needsUpdate = true; return t; };
  const lt = new THREE.DataTexture(leaf, S, S); lt.colorSpace = THREE.SRGBColorSpace; lt.minFilter = THREE.LinearMipmapLinearFilter; lt.magFilter = THREE.LinearFilter; lt.generateMipmaps = true; lt.anisotropy = 4; lt.still = true; lt.needsUpdate = true;
  return { colour: array(a, true), normal: array(b, false), leaves: lt };
}

// boxes: [x, z, half width, half depth, turn, top, pitch rise towards the middle]; discs: [x, z, radius, top]
export function siteMaps(boxes, discs) {
  const S = SUNSIZE, px = (2 * HALF) / S, top = new Float32Array(S * S).fill(-60);
  const fill = (x, z, hw, hl, rot, y, rise = 0) => { const c = Math.cos(rot), s = Math.sin(rot), ex = Math.abs(hw * c) + Math.abs(hl * s), ez = Math.abs(hw * s) + Math.abs(hl * c), i0 = Math.max(0, Math.floor((x - ex + HALF) / px)), i1 = Math.min(S - 1, Math.ceil((x + ex + HALF) / px)), j0 = Math.max(0, Math.floor((z - ez + HALF) / px)), j1 = Math.min(S - 1, Math.ceil((z + ez + HALF) / px)), nar = Math.min(hw, hl);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + 0.5) * px - HALF - x, dz = (j + 0.5) * px - HALF - z, u = Math.abs(dx * c + dz * s), v = Math.abs(-dx * s + dz * c); if (u > hw || v > hl) continue; const h = y + (rise ? rise * (1 - (hw > hl ? v : u) / nar) : 0), o = j * S + i; if (h > top[o]) top[o] = h; } };
  for (const b of boxes) fill(...b); for (const [x, z, r, y] of discs) { const i0 = Math.floor((x - r + HALF) / px), n = Math.ceil((2 * r) / px), j0 = Math.floor((z - r + HALF) / px); for (let j = Math.max(0, j0); j < Math.min(S, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(S, i0 + n); i++) { const dx = (i + 0.5) * px - HALF - x, dz = (j + 0.5) * px - HALF - z; if (dx * dx + dz * dz < r * r && y > top[j * S + i]) top[j * S + i] = y; } }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + 0.5) * px - HALF, z = (j + 0.5) * px - HALF; if (Math.abs(x) < 95 && Math.abs(z) < 79 && outside(x, z) < 0 && outside(x, z) > -40) top[j * S + i] = 48; }
  // carry the roof heights away from the sun, sinking with its slope
  const [sx, sy, sz] = sunDirection(), l = Math.hypot(sx, sz), major = Math.abs(sx) > Math.abs(sz), stepX = major ? Math.sign(sx) : sx / Math.abs(sz), stepZ = major ? sz / Math.abs(sx) : Math.sign(sz), drop = (Math.hypot(stepX, stepZ) * px * sy) / l, shade = new Float32Array(S * S).fill(-60);
  const line = (n) => { for (let q = 0; q < S; q++) { const i = major ? n : q, j = major ? q : n, fi = i + stepX, fj = j + stepZ; let v = -60; if (fi >= 0 && fj >= 0 && fi <= S - 1 && fj <= S - 1) { const a = Math.floor(fi), b = Math.floor(fj), u = fi - a, w = fj - b, o = b * S + a, o2 = major ? Math.min(S * S - 1, o + S) : Math.min(S * S - 1, o + 1), t = major ? w : u; v = Math.max((1 - t) * shade[o] + t * shade[o2], (1 - t) * top[o] + t * top[o2]) - drop; } shade[j * S + i] = v; } };
  if ((major ? sx : sz) > 0) for (let n = S - 1; n >= 0; n--) line(n); else for (let n = 0; n < S; n++) line(n);
  const half = new Uint16Array(S * S); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(shade[i]);
  const sunTop = new THREE.DataTexture(half, S, S, THREE.RedFormat, THREE.HalfFloatType); sunTop.minFilter = sunTop.magFilter = THREE.LinearFilter; sunTop.needsUpdate = true; sunTop.once = true;
  // the low map: 1 m
  const N = SITESIZE, m = (2 * HALF) / N, C = 129, g = new Float32Array(C * C), gr = new Float32Array(C * C); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i * 8 - HALF, z = j * 8 - HALF; g[j * C + i] = height(x, z); gr[j * C + i] = green(x, z); }
  const bil = (f, i, j) => { const a = Math.min(C - 2, (i * m) / 8 | 0), b = Math.min(C - 2, (j * m) / 8 | 0), u = (i * m) / 8 - a, v = (j * m) / 8 - b, o = b * C + a; return (f[o] * (1 - u) + f[o + 1] * u) * (1 - v) + (f[o + C] * (1 - u) + f[o + C + 1] * u) * v; };
  let h = new Float32Array(N * N), t = new Float32Array(N * N); const q = S / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = Math.max(top[j * q * S + i * q], bil(g, i, j));
  const R = 7; for (let pass = 0; pass < 2; pass++) for (const [da, db] of [[1, N], [N, 1]]) { for (let b = 0; b < N; b++) { let sum = 0; for (let a = -R; a <= R; a++) sum += h[b * db + Math.min(N - 1, Math.max(0, a)) * da]; for (let a = 0; a < N; a++) { t[b * db + a * da] = sum / (2 * R + 1); sum += h[b * db + Math.min(N - 1, a + R + 1) * da] - h[b * db + Math.max(0, a - R) * da]; } } [h, t] = [t, h]; }
  const rd = new Float32Array(N * N).fill(8), lane = (a, b, w) => { const e = w / 2 + 11, i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - e + HALF) / m)), i1 = Math.min(N - 1, Math.ceil((Math.max(a[0], b[0]) + e + HALF) / m)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - e + HALF) / m)), j1 = Math.min(N - 1, Math.ceil((Math.max(a[1], b[1]) + e + HALF) / m)), dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * m - HALF - a[0], z = (j + 0.5) * m - HALF - a[1], k = Math.max(0, Math.min(1, (x * dx + z * dz) / L)), d = Math.hypot(x - dx * k, z - dz * k) - w / 2 - 3, o = j * N + i; if (d < rd[o]) rd[o] = d; } };
  for (const r of ROADS) for (let i = 1; i < r.p.length; i++) lane(r.p[i - 1], r.p[i], r.w + (r.n === 'Sacra Via' ? 16 : 0)); lane([-137, -52], [-137, 60], 44); lane([138, -52], [142, 34], 34); for (let j = N / 2 - 175; j < N / 2 + 175; j++) for (let i = N / 2 - 190; i < N / 2 + 190; i++) { const d = outside((i + 0.5) * m - HALF, (j + 0.5) * m - HALF) - RING_ROAD[1] - 24, o = j * N + i; if (d < rd[o]) rd[o] = Math.max(-8, d); }
  const site = new Uint8Array(N * N * 4), B = (v) => Math.max(0, Math.min(255, Math.round(v * 255))); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i; site[o * 4] = B((h[o] + 12) / 72); site[o * 4 + 1] = B((rd[o] + 8) / 16); site[o * 4 + 2] = B(bil(gr, i, j)); site[o * 4 + 3] = 255; }
  const st = new THREE.DataTexture(site, N, N); st.minFilter = st.magFilter = THREE.LinearFilter; st.once = true; st.needsUpdate = true; return { sunTop, site: st };
}

export function looks(tex, maps, env, size = 4096) {
  const map = citySun(new THREE.Vector3(...sunDirection()), size), sunOr = (other) => litBy(map, other), received = (m, other) => { const k = sunOr(other).toVar(); m.receivedShadowNode = (x) => x.mul(k); return m; };
  const inside = (p) => step(p.x.abs(), HALF - 3).mul(step(p.z.abs(), HALF - 3)), flat = (p) => vec2(p.x, p.z).div(2 * HALF).add(0.5);
  // 1 in the sun, 0 where a roof or tower hides it
  const sunlit = (off, soft = 0.7) => { const p = positionWorld.add(normalWorld.mul(off)), h = texture(maps.sunTop, flat(p)).r; return mix(float(1), smoothstep(-soft, soft, p.y.sub(h)), inside(p)); };
  const open = (s) => { const near = s.r.mul(72).sub(12).sub(positionWorld.y); return mix(float(0.9), max(near, 0).mul(-AO_DEPTH * 1.3).exp().mul(0.6).add(0.4), inside(positionWorld)); };
  const gradeColour = (g) => mix(mix(mix(color(GRADE[0]), color(GRADE[1]), step(0.5, g)), color(GRADE[2]), step(1.5, g)), color(GRADE[3]), step(2.5, g));
  const lightUp = (m, c, g, sky, shade) => { // same soft light as the stone of the amphitheatre
    m.colorNode = mix(c, gradeColour(g).mul(c.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82));
    const up = normalWorld.y.mul(0.5).add(0.5), soft = vec3(...SKYLIGHT).mul(up).add(vec3(...GROUNDLIGHT).mul(up.oneMinus().mul(0.8).add(0.2))).mul(sky).div(Math.PI / 1.25).mul(shade); m.emissiveNode = m.colorNode.mul(soft); return m;
  };
  const NOISE = (p, layer = 0) => texture(tex.colour, p).depth(int(layer)).r;
  const built = (o = {}) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); m.name = o.name ?? 'city';
    const a = attribute('cmat', 'vec4'), vc = attribute('ccol', 'vec4'), own = o.instanced ? varying(attribute('tone', 'vec4')) : vec4(1, 1, 1, 0.5), id = a.x.mul(255), layer = id.add(0.5).toInt(), w = positionWorld;
    const is = (n) => step(n - 0.5, id).mul(step(id, n + 0.5)), isRoof = is(2), isPlaster = is(0), isBrick = is(1), gloss = a.w, upright = step(normalWorld.y.abs(), 0.3), wall = isPlaster.mul(step(0.9, vc.a)).mul(upright);
    // every house gets its own piece of the plaster
    const q = uv().add(o.instanced ? vec2(fract(own.w.mul(17.31)), fract(own.w.mul(7.77)).mul(0)).mul(isPlaster) : vec2(0)), flatUv = uv().mul(TILE[0]), y = flatUv.y, t = texture(tex.colour, q).depth(layer).rgb, base = vc.rgb.mul(vc.rgb).mul(vc.rgb.mul(0.2).add(0.8)); // near enough to sRGB
    const paint = mix(vec3(1), own.rgb, step(0.9, vc.a)); const rough = float(0.92); let n = texture(tex.normal, q).depth(layer).rgb;
    const across = w.x.sub(w.z), big = NOISE(vec2(w.x.add(w.z).mul(0.029), w.y.mul(0.023).add(w.x.mul(0.011)))), runs = NOISE(vec2(w.y.mul(0.016).add(0.31), across.mul(0.19))), blot = NOISE(vec2(across.mul(0.071).add(own.w.mul(9)), w.y.mul(0.093).add(own.w.mul(5))), EARTH), age = fract(own.w.mul(23.7));
    if (o.instanced) n = mix(n, texture(tex.normal, uv().mul(TILE[0] / TILE[WORN]).add(vec2(own.w.mul(3.7), own.w.mul(1.9)))).depth(int(WORN)).rgb, wall.mul(smoothstep(0.3, 0.95, age)).mul(0.55));
    const colour = Fn(() => { const c = t.mul(base).mul(0.8).toVar(); // in steps, or the shader builder runs out of stack
    if (o.instanced) {
      // old limewash: worn patches, runs of rain below the eaves and sills, splashes and hands near the ground, a painted foot
      const worn = texture(tex.colour, uv().mul(TILE[0] / TILE[WORN]).add(vec2(own.w.mul(3.7), own.w.mul(1.9)))).depth(int(WORN)).rgb, tint = paint.mul(mix(vec3(1), vec3(0.93, 0.9, 0.84), blot.mul(1.5).clamp(0, 1)));
      const foot = step(0.52, fract(own.w.mul(11.3))).mul(step(y, 1.32)).mul(step(-0.2, y)), footPaint = mix(vec3(0.30, 0.075, 0.045), vec3(0.42, 0.24, 0.09), step(0.8, fract(own.w.mul(11.3)))), line = smoothstep(0.025, 0.012, y.sub(1.33).abs()).mul(step(0.52, fract(own.w.mul(11.3))));
      const p = t.mul(mix(tint, footPaint, foot.mul(0.88))).mul(mix(vec3(1), vec3(0.55, 0.45, 0.36), line)).toVar(); p.assign(mix(p, worn.mul(tint.mul(0.55).add(tint.dot(vec3(0.33)).mul(0.5))).mul(1.6), smoothstep(0.3, 0.95, age).mul(0.62).mul(foot.oneMinus().mul(0.5).add(0.5))));
      const shed = blot.add(t.r.mul(0.05)).add(smoothstep(0, 2.4, y).mul(0.035)), gone = step(0.66, age), off = smoothstep(0.318, 0.306, shed).mul(gone), rim = smoothstep(0.336, 0.318, shed).mul(gone);
      const under = texture(tex.colour, uv().mul(TILE[0] / TILE[BRICK])).depth(int(BRICK)).rgb.mul(vec3(0.74, 0.62, 0.5)); p.assign(mix(p.mul(rim.mul(0.28).oneMinus()), under, off));
      p.assign(p.mul(mix(float(1), runs.mul(1.35).add(0.05), age.mul(0.4).add(0.35))).mul(mix(vec3(1), vec3(0.62, 0.53, 0.44), smoothstep(1.3, 0, y.add(blot.sub(0.4).mul(2.2))).mul(step(-0.5, y)).mul(0.75))));
      c.assign(mix(c, p.mul(0.86), wall));
      c.assign(mix(c, c.mul(mix(float(1), runs.mul(1.2).add(0.12), 0.6)).mul(smoothstep(1.2, 0, uv().y.mul(TILE[BRICK])).mul(0.3).oneMinus()), isBrick));
      // openings painted on for houses further away: [house] walls in metres, far blocks in their own units
      const wins = (cell, size, on) => { const g = fract(cell), i = cell.floor(), r = fract(i.x.mul(12.9898).add(i.y.mul(78.233)).add(own.w.mul(37.7)).sin().mul(43758.5)), h = smoothstep(size.x.add(0.03), size.x.sub(0.03), g.x.sub(0.5).add(r.sub(0.5).mul(0.16)).abs()).mul(smoothstep(size.y.add(0.03), size.y.sub(0.03), g.y.sub(0.5).abs())), some = step(0.3, r), shut = step(0.72, r), wood = vec3(0.10, 0.062, 0.04); return [h.mul(some).mul(on), mix(vec3(0.018, 0.015, 0.013).add(smoothstep(0.1, -0.2, g.y.sub(0.5)).mul(0.03)), wood.mul(own.w.mul(0.8).add(0.7)), shut)]; };
      const painted = o.far ? isPlaster.mul(upright).mul(step(0, uv().y)) : step(0.93, vc.a).mul(step(vc.a, 0.98)).add(step(0.015, vc.a).mul(step(vc.a, 0.03))).mul(upright).mul(step(0, y)), hb = mix(TILE[0], TILE[BRICK], isBrick), xy = uv().mul(hb);
      if (o.far) { const [h, k] = wins(vec2(uv().x.mul(TILE[0] * 6), uv().y.mul(TILE[0] * 4)), vec2(0.15, 0.2), painted); c.assign(mix(c, k, h)); }
      else if (o.plain) { const upper = xy.y.sub(4.4), [h, k] = wins(vec2(xy.x.div(3.3), upper.div(3.15)), vec2(0.15, 0.22), painted.mul(step(0, upper))), [d, e] = wins(vec2(xy.x.div(3.5), xy.y.div(3.0)), vec2(0.32, 0.43), painted.mul(step(xy.y, 2.9))); c.assign(mix(mix(c, k, h), e, d)); }
    } else {
      const wet = step(0.95, gloss); c.assign(c.mul(mix(float(1), big.mul(0.9).add(0.36), 0.75)).mul(mix(float(1), runs.mul(1.1).add(0.22), max(isPlaster.mul(0.55).add(isBrick.mul(0.35)), wet).mul(gloss.mul(0.4).oneMinus()))));
    }
    { const metal = step(0.5, gloss).mul(step(gloss, 0.76)); c.assign(mix(c, mix(c, vec3(0.055, 0.07, 0.045), smoothstep(0.75, 0.3, runs.mul(0.6).add(blot.mul(0.6))).mul(0.75)), metal)); } // rain and time on bronze
    // roofs: each its own mixture of pale and burnt tiles, dark where moss and dust sit
    c.assign(mix(c, c.mul(mix(mix(vec3(0.66, 0.66, 0.66), vec3(1.0, 0.9, 0.8), smoothstep(0, 0.5, own.w)), vec3(1.12, 1.2, 1.16), smoothstep(0.5, 1, own.w))).mul(big.mul(0.8).add(0.42)).mul(mix(vec3(1), vec3(0.62, 0.62, 0.5), smoothstep(0.42, 0.3, blot).mul(0.7))), isRoof)); return c; })();
    const s = texture(maps.site, flat(w)), shade = a.y; lightUp(m, colour, a.z.mul(255), open(s), shade);
    m.emissiveNode = m.emissiveNode.add(m.colorNode.mul(vec3(...SUNLIGHT.colour)).mul(SUNLIGHT.power * 0.045).mul(step(0.02, gloss)).mul(step(gloss, 0.06))); // sunlight that comes through cloth
    const wet = step(0.95, gloss), metal = step(0.5, gloss).mul(step(gloss, 0.8)); if (o.water) n = mix(n, texture(tex.normal, vec2(uv().x.mul(2.2), uv().y.mul(1.3).add(time.mul(0.32)))).depth(int(BASALT)).rgb, wet.mul(0.3));
    m.normalNode = normalMap(n, vec2(o.bump ?? 1)); m.roughnessNode = mix(rough, float(0.3), gloss); m.metalnessNode = metal.mul(0.85); if (env && o.env) m.envNode = pmremTexture(env).mul(metal.mul(0.5).add(wet.mul(0.14))); // the sky mirrored in bronze and wet stone only
    return received(m, sunlit(o.off ?? 0.75).mul(smoothstep(0.58, 0.7, shade)));
  };
  const ground = () => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92 }); m.name = 'cityGround'; const p = positionWorld, s = texture(maps.site, flat(p)), i = inside(p), xz = mix(vec2(p.x.add(p.z), p.y), vec2(p.x, p.z), step(0.5, normalWorld.y.abs())), L = (n, k, a = tex.colour) => texture(a, xz.div(TILE[n] * k)).depth(int(n)).rgb;
    const w = texture(tex.colour, xz.div(19)).depth(int(EARTH)).r.sub(0.45), top = step(0.5, normalWorld.y.abs()), road = mix(float(0), smoothstep(0.35, -0.35, s.g.mul(16).sub(8).add(w.mul(1.2))), i).mul(smoothstep(0.93, 0.965, normalWorld.y)), g = mix(float(0.6), s.b, i).add(w.mul(1.2)).clamp(0, 1), macro = texture(tex.colour, xz.div(37)).depth(int(0)).r.mul(0.7).add(0.42);
    // the street: basalt blocks worn round, dirt between them, dust, and the lines that wheels have polished
    const block = texture(tex.road, xz.div(8.2)).bias(0.35).toVar(), grit = texture(tex.grain, xz.div(1.25)).bias(0.5).toVar(), gap = smoothstep(0.29, 0.2, block.b).toVar(), ring = ringAt(), out = ring.r.sub(ring.outer).sub(RING_ROAD[0]).add(w.mul(0.9)).toVar(), wheel = (at) => out.sub(at).div(WHEEL.wide).pow(2).negate().exp();
    const rut = WHEEL.lanes.flatMap((l) => [wheel(l - WHEEL.gauge / 2), wheel(l + WHEEL.gauge / 2)]).reduce((q, v) => q.add(v)).toVar(), dusty = clamp(smoothstep(0, 0.6, mx_noise_float(vec3(xz.mul(0.31), 5))).mul(0.45).add(smoothstep(1.6, 0, out).mul(0.45)).mul(grit.b.mul(1.2).add(0.4)).mul(rut.mul(0.8).oneMinus()), 0, 0.8).toVar(), slopeOf = (t) => t.xy.mul(2).sub(1).mul(1.15);
    const bump = slopeOf(block).add(slopeOf(grit).mul(gap.mul(0.5).add(0.1))), stones = mix(mix(vec3(1.05, 1, 0.93).mul(block.b.mul(block.b).mul(0.4)).mul(grit.b.mul(0.5).add(0.75)).mul(rut.mul(0.4).oneMinus()), vec3(0.075, 0.06, 0.044).mul(grit.b.mul(1.7).add(0.15)), gap), vec3(0.33, 0.28, 0.21).mul(grit.b.mul(1.6).add(0.2)), dusty);
    const track = texture(tex.colour, xz.div(9.7)).depth(int(EARTH)).r, away = smoothstep(380, 620, p.xz.length()), colour = Fn(() => {
      const c = mix(mix(L(EARTH, 1), L(EARTH, 0.31), 0.4), mix(L(GRASS, 1), L(GRASS, 0.27), 0.4).mul(vec3(0.86, 0.84, 0.86)), smoothstep(0.35, 0.65, g)).toVar();
      // beyond the houses: vineyards, fields, orchards and garden walls in uneven strips along the slopes
      const e = vec2(p.x.mul(0.86).add(p.z.mul(0.5)).add(p.z.mul(0.013).sin().mul(14)), p.z.mul(0.86).sub(p.x.mul(0.5)).add(p.x.mul(0.017).sin().mul(11))).div(vec2(78, 46)), id = e.floor(), f = fract(e), rnd = fract(id.x.mul(12.9898).add(id.y.mul(78.233)).sin().mul(43758.5)), r2 = fract(rnd.mul(91.7)), hedge = smoothstep(0.035, 0.012, f.x.min(f.y.mul(0.6)).min(f.x.oneMinus()));
      const field = mix(mix(vec3(0.24, 0.20, 0.10), vec3(0.10, 0.125, 0.045), step(0.35, rnd)), mix(vec3(0.33, 0.26, 0.15), vec3(0.065, 0.09, 0.035), step(0.5, r2)), step(0.68, rnd)).mul(track.mul(1.2).add(0.45)), rows = fract(e.y.mul(mix(9, 14, r2))).sub(0.5).abs().mul(2);
      c.assign(mix(c, mix(field.mul(mix(float(1), rows.mul(0.7).add(0.55), step(0.35, rnd))), vec3(0.05, 0.065, 0.028), hedge.mul(0.8)), away));
      c.assign(mix(mix(c, c.mul(vec3(0.86, 0.8, 0.72)), away.oneMinus()), stones, road).mul(mix(macro, float(1), road))); c.assign(mix(L(TUFF, 1).mul(macro).mul(0.9), c, top)); return c; })();
    lightUp(m, colour, float(3), open(s), float(1));
    // polished tops mirror the sky, most at a flat angle
    const see = p.sub(cameraPosition).normalize(), k = road.mul(gap.oneMinus()).mul(dusty.oneMinus()).toVar(); m.emissiveNode = m.emissiveNode.add(vec3(0.95, 1, 1.08).mul(see.dot(normalWorld).abs().oneMinus().pow(5).mul(0.55).add(0.03)).mul(open(s)).mul(k).mul(0.4));
    m.normalNode = normalMap(mix(L(EARTH, 1, tex.normal), vec3(bump, 1).normalize().mul(0.5).add(0.5), road), vec2(1)); m.roughnessNode = mix(float(0.95), mix(float(0.56), float(0.95), max(gap, dusty)).sub(rut.mul(0.1)), road); return received(m, sunlit(0.25, 0.4));
  };
  const leaves = () => { // normals point away from the middle of the crown, so that it is lit as one soft body
    const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }); m.name = 'cityLeaves'; const t = texture(tex.leaves, uv()), a = attribute('cmat', 'vec4'), own = varying(attribute('tone', 'vec4')), n = normalWorld; m.opacityNode = t.a; m.alphaTest = 0.42;
    const c = t.rgb.mul(own.rgb).mul(1.45), s = texture(maps.site, flat(positionWorld)); lightUp(m, c, float(3), open(s).mul(0.95), a.y.mul(a.y)); const back = max(n.dot(vec3(...sunDirection()).negate()), 0).mul(0.8); m.emissiveNode = m.emissiveNode.add(m.colorNode.mul(vec3(1.3, 1.45, 0.6)).mul(back).mul(0.55).mul(a.y));
    const k = a.y.mul(0.75).add(0.25), soft = sunlit(2.5, 2); m.receivedShadowNode = Fn(([x]) => max(x, 0.35).mul(soft).mul(k)); return m;
  };
  const leafShadow = () => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.opacityNode = texture(tex.leaves, uv()).a; m.alphaTest = 0.42; return m; };
  const water = () => { const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, transparent: true, opacity: 0.8 }); const p = positionWorld, r = vec2(p.x, p.z), n1 = texture(tex.normal, r.div(3.1).add(vec2(time.mul(0.021), time.mul(0.013)))).depth(int(BASALT)).rgb, n2 = texture(tex.normal, r.div(1.7).sub(vec2(time.mul(0.017), time.mul(0.029)))).depth(int(BASALT)).rgb; m.colorNode = mix(color('#35504a'), gradeColour(float(1)).mul(0.5), evidence.mul(0.8)); m.normalNode = normalMap(mix(n1, n2, 0.5), vec2(0.55)); if (env) { m.envMap = env; m.envMapIntensity = 0.7; } return received(m, sunlit(0.3)); };
  const smoke = () => { // soft puffs that rise, spread and fade
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }); const at = attribute('puff', 'vec4'), size = attribute('puffSize', 'vec2'), life = fract(time.mul(0.028).add(at.w)), up = life.mul(size.y), drift = life.mul(life), c = vec3(at.x, at.y, at.z).add(vec3(drift.mul(size.y).mul(-0.38), up, drift.mul(size.y).mul(0.22))), wide = size.x.mul(life.mul(5.2).add(0.7)), to = cameraPosition.sub(c).normalize(), right = vec3(to.z, 0, to.x.negate()).normalize(); m.positionNode = c.add(right.mul(positionLocal.x.mul(wide))).add(vec3(0, 1, 0).mul(positionLocal.y.mul(wide)));
    const turn = at.w.mul(6.283).add(time.mul(0.03)), e = uv().sub(0.5), k = vec2(e.x.mul(turn.cos()).sub(e.y.mul(turn.sin())), e.x.mul(turn.sin()).add(e.y.mul(turn.cos()))), n = texture(tex.colour, k.mul(0.22).add(vec2(at.w.mul(7.3), at.w.mul(3.1)))).depth(int(EARTH)).r, r = e.length().mul(2); m.colorNode = mix(vec3(0.72, 0.72, 0.74), vec3(0.85, 0.92, 1.02), life).mul(1.55); m.opacityNode = smoothstep(1, 0, r).pow(1.4).mul(smoothstep(0, 0.1, life)).mul(float(1).sub(life).pow(1.6)).mul(n.mul(1.6).sub(0.25).clamp(0.1, 1)).mul(0.3); return m;
  };
  return { built, ground, leaves, leafShadow, water, smoke, map, sunOr, sun: sunDirection() };
}
