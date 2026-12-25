import { cinch } from './hero_waist.js';
import { layOnArm } from './hero_sleeve.js';
import { fitHelmet, bronzeFinish } from './hero_helmet.js';
import { hasArmour, finishArmour, armourSurface } from './hero_armour.js';
import { dressShield, shieldFinish } from './hero_shield.js';
import {fingerWeights} from './hero_arm_relief.js';
import { collar } from './hero_collar.js';
import { muscles, driveMuscles } from './hero_muscle.js';
import { portraitSkin, hairline } from './hero_portrait.js';
import { callShape, makeMouth } from './hero_mouth.js';
import { setLids, holdLid, lashes } from './hero_eyelids.js';
import { finishKit } from './hero_forge.js';
import { sculpt, complexion, inhaleShape, setMouth } from './hero_anatomy.js';
// The people seen from close by: a scanned body (tools/hero/body/body.py) with skin, eyes, lashes and expressions, and the kit it wears.
// The bones carry the names of docs/HERO.md, so HeroSkin of hero_moves.js moves them. Twist bones, eyes, jaw and face are driven here.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, clamp, color, faceDirection, float, mix, modelWorldMatrixInverse, mx_fractal_noise_float, mx_noise_float, normalLocal, normalMap, normalView, normalViewGeometry, normalWorld, pmremTexture, positionGeometry, positionLocal, positionView, positionViewDirection, positionWorld, reflectVector, smoothstep, step, texture, uniform, userData, uv, vec2, vec3, vec4 } from 'three/tsl';
import { loadGlb } from './hero_glb.js';
import { getFile, loadPicture, letGo } from './assets.js';
import { hasLocks, locks, lockMaterial } from './hero_hair.js';
import { SUNLIGHT } from './lightgrid.js';
import { netOf, Loincloth } from './hero_cloth.js';
import { Arms } from './hero_arms.js';
import { softLight, evidence, GRADE } from './materials.js';

const T = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array };
async function unpack(url) {
  const r = await getFile(url), b = await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  H.get = (k, scale = 0) => { const a = H.arrays[k], A = T[a.t], s = new A(b.slice(4 + n + a.at, 4 + n + a.at + a.n * a.c * A.BYTES_PER_ELEMENT)), o = scale ? new Float32Array(a.n * a.c) : new A(a.n * a.c), one = new A(1); for (let c = 0; c < a.c; c++) { one[0] = 0; for (let i = 0; i < a.n; i++) { one[0] = a.d ? one[0] + s[c * a.n + i] : s[c * a.n + i]; o[i * a.c + c] = scale ? (one[0] * scale) / 32767 : one[0]; } } return o; };
  return H;
}

// Light goes into skin and comes out beside the place where it fell: red furthest, so the edge of a shadow is warm and small bumps are softer in red than in blue.
class SkinLight extends THREE.PhysicalLightingModel {
  constructor(thin) { super(true); this.thin = thin; }
  direct(input, builder) {
    const { lightDirection: L, lightColor, reflectedLight } = input, before = reflectedLight.directDiffuse.toVar();
    super.direct(input, builder); // the shine of skin and of sweat
    const smooth = normalViewGeometry, near = vec3(0.36, 0.17, 0.09), N = (k) => mix(normalView, smooth, k).normalize().dot(L), d = vec3(N(near.x), N(near.y), N(near.z)), w = vec3(0.15, 0.07, 0.045), wrap = d.add(w).div(w.add(1)).clamp(), soft = wrap.mul(wrap).mul(w.mul(1.6)).add(wrap.mul(w.mul(1.6).oneMinus()));
    const full = SUNLIGHT.power * SUNLIGHT.colour[1], s = lightColor.g.div(full).clamp(), lit = lightColor.mul(vec3(s.max(1e-4).pow(-0.2), s.max(1e-4).pow(-0.05), 1));
    const through = L.negate().add(normalView.mul(0.35)).normalize().dot(positionViewDirection).clamp().pow(3).mul(this.thin).mul(0.55); // ears and nostrils against the sun
    reflectedLight.directDiffuse.assign(before.add(lit.mul(soft).add(lightColor.mul(vec3(1, 0.22, 0.08)).mul(through)).mul(builder.context.skinColour).mul(0.96 / Math.PI)));
  }
}
class SkinMaterial extends THREE.MeshPhysicalNodeMaterial {
  static get type() { return 'HeroSkinMaterial'; }
  setupLightingModel(builder) { builder.context.skinColour = this.colorNode.rgb; return new SkinLight(this.thinNode); }
}

// In the arena these surfaces take the baked soft light of the building and mirror the ring of the seats. Without heroLight() they use the light of the scene (tools/hero/kit_view.js).
let place = null; export const heroLight = (grid, env) => { place = { grid, env }; };
// Down, sweat and dust stand out from skin and cloth, so along the outline one looks through a thin layer that catches the open sky. A mirror at that angle shows only what lies behind the man, brown on brown.
// metal: what a grazing look adds, up to a full mirror; so the rim of a helmet is drawn by sky and stands, not by its own colour.
const OUTLINE = { sky: [0.98, 1, 1.05], skin: 0.3, cloth: 0.2, metal: 0.8 }; // S  colour of the open sky seen through down and dust, which are straw coloured, and how much of the light around a man his outline sends on
export function inPlace(m, base, { rough = float(0.6), metal = float(0), open = float(1), skin = 0, shine = 1, glint = null } = {}) {
  if (!place) { if (glint) m.emissiveNode = glint; return m; }
  const c = mix(base, color(GRADE[1]).mul(base.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82)), L = softLight(place.grid, 0.3, normalWorld, null, !!skin).light.div(Math.PI).toVar(), nv = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).clamp(0, 1).toVar(), graze = nv.oneMinus().pow(5).toVar(), o = open.clamp(0.05, 1), bounce = o.div(c.mul(o.oneMinus()).oneMinus());
  const F = c.add(c.oneMinus().mul(graze).mul(rough.oneMinus()).mul(OUTLINE.metal)).mul(metal).add(metal.oneMinus().mul(graze.mul(rough.oneMinus()).mul(0.6).add(0.03)).mul(shine)); m.colorNode = c; m.aoNode = null; m.envMapIntensity = 0;
  m.emissiveNode = c.mul(L).mul(bounce).mul(metal.oneMinus()).mul(skin ? vec3(1.1, 0.98, 0.94) : vec3(1)).add(pmremTexture(place.env, reflectVector, rough).rgb.mul(F).mul(o).mul(L.g.mul(2.5).clamp(0, 1)))
    .add(vec3(...OUTLINE.sky).mul(L.g).mul(nv.oneMinus().pow(3)).mul(normalWorld.y.mul(0.5).add(0.5)).mul(o).mul(metal.oneMinus()).mul(shine).mul(skin ? OUTLINE.skin : OUTLINE.cloth));
  if (glint) m.emissiveNode = m.emissiveNode.add(glint.mul(L.g.mul(1.7).clamp()));
  return m;
}

// Two small tiles for what the big maps are too coarse to hold: scratches and finger marks on metal, pores and fine creases on skin. rg: slope, b: roughness, a: height.
const tiles = {}; function tile(kind) {
  if (tiles[kind]) return tiles[kind]; const N = 512, h = new Float32Array(N * N), r = new Float32Array(N * N), w = (i) => ((i % N) + N) % N; let s = kind === 'metal' ? 7 : 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, grid = (k) => { const g = new Float32Array(k * k).map(() => rnd() * 2 - 1); return (x, y) => { const X = (x / N) * k, Y = (y / N) * k, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), q = (i, j) => g[((b + j) % k) * k + ((a + i) % k)]; return (q(0, 0) * (1 - U) + q(1, 0) * U) * (1 - V) + (q(0, 1) * (1 - U) + q(1, 1) * U) * V; }; };
  if (kind === 'metal') { for (let i = 0; i < 520; i++) { let x = rnd() * N, y = rnd() * N, a = rnd() * 6.283; const len = 12 + 190 * rnd() ** 3, deep = 0.12 + 0.88 * rnd() ** 4, bend = (rnd() - 0.5) * 0.012, wide = deep > 0.6 ? 2 : 1; for (let t = 0; t < len; t++) { const f = deep * Math.min(1, t / 6, (len - t) / 10); for (let k = 0; k < wide; k++) { const q = w(Math.round(y) + k) * N + w(Math.round(x)); h[q] = Math.min(h[q], -f); r[q] = Math.max(r[q], f * 0.8); } x += Math.cos(a); y += Math.sin(a); a += bend; } }
    for (let i = 0; i < 7; i++) { const x = rnd() * N, y = rnd() * N, a = rnd() * 3.14, c = Math.cos(a), d = Math.sin(a), k = 0.35 + 0.4 * rnd(); for (let v = -44; v < 44; v++) for (let u = -44; u < 44; u++) { const X = (u * c + v * d) / 29, Y = (-u * d + v * c) / 40, e = X * X + Y * Y; if (e < 1) { const q = w(Math.round(y) + v) * N + w(Math.round(x) + u), z = Math.hypot(X * 29, Y * 26 + 8); r[q] = Math.max(r[q], k * (1 - e) ** 0.4 * (0.6 + 0.4 * Math.sin(z * 1.35))); } } } const n = grid(9), m = grid(40); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) r[y * N + x] += 0.16 * n(x, y) + 0.1 * m(x, y); }
  else if (kind === 'linen') {
    // Mipmapped over-under threads. Uneven slubs in the fibres show in
    // grazing light close up and fade away at a few paces.
    const warp = grid(64), slub = grid(16), w = Math.PI/4;
    for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
      const i=y*N+x, u=w*x+warp(y,x)*.3, v=w*y+warp(x,y)*.3;
      const over=Math.cos(u)*Math.cos(v);
      h[i]=.18*(Math.cos(2*u)+Math.cos(2*v))+.16*over+.12*slub(x,y);
      r[i]=.35*(rnd()-.5)+.22*over;
    }
  }
  else if (kind === 'wood') { // fibres of split wood along x, and the short dark mouths of its vessels
    const lay = (kx, ky) => { const g = new Float32Array(kx * ky).map(() => rnd() * 2 - 1); return (x, y) => { const X = (x / N) * kx, Y = (y / N) * ky, a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, U = u * u * (3 - 2 * u), q = (i, j) => g[((b + j) % ky) * kx + ((a + i) % kx)]; return (q(0, 0) * (1 - U) + q(1, 0) * U) * (1 - v) + (q(0, 1) * (1 - U) + q(1, 1) * U) * v; }; }, a = lay(12, 230), b = lay(26, 110), c = lay(7, 40); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { h[y * N + x] = 0.34 * a(x, y) + 0.26 * b(x, y) + 0.2 * c(x, y); r[y * N + x] = 0.3 * b(x, y); }
    for (let i = 0; i < 2300; i++) { const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N), l = 5 + 26 * rnd() ** 2, k = 0.25 + 0.6 * rnd(); for (let t = 0; t < l; t++) { const q = w(y) * N + w(x + t); h[q] -= k * Math.min(1, t / 3, (l - t) / 3); r[q] += 0.4 * k; } } }
  else { const K = 46, px = new Float32Array(K * K * 2).map(() => rnd()), m = grid(24), f = grid(128); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = ((x + m(x, y) * 7) / N) * K, Y = ((y + m(y, x) * 7) / N) * K, a = Math.floor(X), b = Math.floor(Y); let d1 = 9, d2 = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = ((((b + j) % K) + K) % K) * K + ((((a + i) % K) + K) % K), D = Math.hypot(a + i + px[q * 2] - X, b + j + px[q * 2 + 1] - Y); if (D < d1) { d2 = d1; d1 = D; } else if (D < d2) d2 = D; } const line = Math.max(0, 1 - (d2 - d1) / 0.16), pore = Math.max(0, 1 - d1 / 0.17); h[y * N + x] = -0.55 * line * (0.6 + 0.6 * m(x, y)) - 0.7 * pore + 0.12 * f(x, y); r[y * N + x] = 0.35 * line + 0.4 * pore + 0.25 * f(x, y); } }
  const o = new Uint8Array(N * N * 4), B = (v) => Math.max(0, Math.min(255, Math.round(v * 255))); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x, gx = (h[y * N + w(x + 1)] - h[y * N + w(x - 1)]) / 2, gy = (h[w(y + 1) * N + x] - h[w(y - 1) * N + x]) / 2; o[q * 4] = B(0.5 - gx * 0.5); o[q * 4 + 1] = B(0.5 + gy * 0.5); o[q * 4 + 2] = B(0.5 + r[q] * 0.5); o[q * 4 + 3] = B(0.5 + h[q] * 0.5); }
  const t = new THREE.DataTexture(o, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (tiles[kind] = t);
}
const rough3 = (map, d, k) => normalMap(vec3(map.xy.add(d.xy.sub(0.5).mul(k)), map.z), vec2(1, -1)); // a normal map with the slopes of a tile added

const files = new Map();
export const picture = (url, colour = false, repeat = false, hold = false) => { if (!files.has(url)) { const t = loadPicture(url); t.flipY = false; t.hold = hold; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; /* now: it goes to the graphics card as soon as it is there */ t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; files.set(url, t.ready); }; return files.get(url); };

// fine: the pores between the texels of the scan. sweat, dust: 0 to 1.
const skins = new Map(), eyesOf = new Map(), one = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
// Perturb the view-space normal by the height gradient on the triangle.
// This keeps glints aligned when the skin turns or changes UV direction.
function surfaceRelief(normal, height) {
  const x = positionView.dFdx(), y = positionView.dFdy();
  const a = y.cross(normal), b = normal.cross(x), det = x.dot(a);
  const grad = a.mul(height.dFdx()).add(b.mul(height.dFdy()));
  return normal.mul(det.abs().max(1e-10)).sub(grad.mul(det.sign())).normalize();
}

async function skinMaterial(base, name, tone, calm, body) { // calm: a man who does not fight. He hardly sweats, and his neck does not shine
  const bareHead = hasLocks(body);
  const [c, n, m, paint, whiskers, torsoMap, dermis] = await Promise.all([picture(`${base}skin_${name}_c.webp`, true), picture(`${base}skin_${name}_n.webp`), picture(`${base}skin_${name}_m.webp`), picture(`${base}portrait.webp`), (body==='sec' || body==='pro2') ? picture(`${base}whiskers.webp`) : null, calm ? null : picture(`${base}torso.webp`), calm ? null : picture(`${base}dermis.webp`,false,true)]), k = new SkinMaterial(), U = { sweat: uniform(calm ? 0.12 : 0.42), calm: uniform(calm ? 1 : 0), dust: uniform(0.3), tone: uniform(new THREE.Color(...(tone ?? [1, 1, 1]))), pores: uniform(1) };
  const at = uv(), q = texture(m, at), rest = attribute('rest', 'vec3'), patch = mx_fractal_noise_float(rest.mul(9), 3).mul(0.5).add(0.5), close = smoothstep(2.6, 0.9, positionView.z.negate()), fine = mx_noise_float(rest.mul(1500)).mul(close), drop = smoothstep(0.42, 0.7, mx_noise_float(rest.mul(330))).mul(close), pore = texture(tile('skin'), at.mul(17));
  // sweat stands on brow, breast, shoulders and down the back, and runs downwards; between the runs the skin is dull
  const runs = smoothstep(-0.05, 0.45, mx_noise_float(rest.mul(vec3(75, 8, 75)))), seat = smoothstep(0.75, 1.35, rest.y).mul(0.75).add(0.25).mul(smoothstep(0.62, 0.3, rest.x.abs()).mul(0.5).add(0.5)).add(smoothstep(1.52, 1.6, rest.y).mul(smoothstep(0.04, 0.09, rest.z)).mul(0.6));
  const lost=hairline(body,at,fine);
  const scalp=smoothstep(.77,.84,q.b);
  const hair=lost ? scalp.mul(lost.oneMinus()) : scalp;
  const wet = hair.oneMinus().mul(U.sweat).mul(smoothstep(0.3, 0.7, patch).mul(0.7).add(runs.mul(0.55))).mul(seat).mul(smoothstep(1.42, 1.5, rest.y).mul(-0.5).add(1)).clamp(0, 1), low = smoothstep(0.60, 0.03, rest.y), sole = smoothstep(0.05, 0.008, rest.y), knee = smoothstep(0.11, 0.03, rest.y.sub(0.5).abs()).mul(smoothstep(-0.01, 0.05, rest.z)), arm = smoothstep(0.42, 0.62, rest.x.abs()).mul(0.3);
  // dust: a soft coat, thickest on the feet and gone above the knee. It lies in the creases, is rubbed off on what stands out, and shows no single grains
  const lay = low.mul(low).mul(1.5).add(low.mul(0.35)).add(knee.mul(0.55)).add(arm).add(smoothstep(0.56, 0.36, patch).mul(smoothstep(0.7, 1, rest.y)).mul(smoothstep(1.52, 1.44, rest.y)).mul(calm ? .62 : .19)).add(0.05), dirt = clamp(lay.mul(U.dust.mul(1.25)).mul(patch.mul(1.3).add(0.3)).mul(pore.a.sub(0.5).mul(-0.5).add(1)).mul(q.r.oneMinus().mul(0.7).add(0.85)).add(sole.mul(0.3)), 0, 0.68).mul(hair.oneMinus().mul(0.8).add(0.2));
  // bare feet that have walked in sand all day: a thick pale coat to the ankle, broken by sweat, and loose grains on what looks up: instep and toes
  const ankle = smoothstep(0.19, 0.045, rest.y.add(patch.sub(0.5).mul(0.09))), up = smoothstep(0.15, 0.8, normalLocal.y), foot = ankle.mul(patch.mul(0.45).add(0.5)).mul(pore.a.sub(0.5).mul(-0.9).add(1)), heap = smoothstep(0.075, 0.03, rest.y.add(patch.sub(0.5).mul(0.05))).mul(up), sandy = clamp(foot.mul(0.5).add(heap.mul(0.3)).mul(smoothstep(0.3, 0.72, patch.add(pore.a.sub(0.5).mul(0.5))).mul(0.6).add(0.4)).add(smoothstep(0.04, 0.012, rest.y).mul(0.4)), 0, 0.72), crumbs = mx_noise_float(rest.mul(900)).mul(close).mul(sandy);
  const {skin, face, mask, lip, brow, relief, openness, finish, shine} =
    portraitSkin(body,name,bareHead,{c,n,paint,whiskers,at,q,rest,patch,hair,lost,fine,pore,wet,tone:U.tone});
  const touch = smoothstep(-.004,.028,rest.y).mul(.4).add(.6); // where the foot meets the sand it is dark
  // Medium-scale skin variation, anchored to the rest mesh between
  // the scan colour and fine pore detail. Keep the portrait untouched.
  const exposed = calm ? float(0) : smoothstep(1.51,1.39,rest.y).mul(smoothstep(.15,.43,rest.y));
  let skinAO = openness, surface = skin, dryness = float(0), beads = float(0);
  let baseNormal = relief, filmNormal = relief, ridge = float(0), sweat = wet, oil = float(0);
  if (torsoMap) {
    const [height, channel, density] = ({
      mur:[1.128,'r',.72], mur2:[1.128,'b',.85], sec:[1.147,'g',1],
      thr:[1.093,'b',1.22], hop:[1.093,'g',.6], ret:[1.161,'r',.95],
      pro:[1.147,'r',.63], pro2:[1.147,'b',.96]
    })[body] ?? [1.128,'r',.6];
    const coord = vec2(rest.x.add(.2),float(height+.28).sub(rest.y)).div(.4);
    const strands = texture(torsoMap,coord)[channel].mul(density)
      .mul(smoothstep(.058,.132,rest.z)).mul(smoothstep(.18,.128,rest.x.abs())).clamp();
    const flush = mx_noise_float(rest.mul(39)).mul(.65).add(patch.sub(.5));
    const grain = mx_noise_float(rest.mul(168));
    // One UV unit covers about 2.5 m on the trunk and .69 m on the head.
    // Sample both frequencies across the jaw without warping the pattern.
    const [tan, sun, age, seed] = ({
      mur:[[.59,.63,.69],.54,.72,.13], mur2:[[.80,.84,.87],.78,.86,.27],
      sec:[[.91,.965,1.04],1.28,1.18,.41], thr:[[1.02,1.04,1.04],1.13,.94,.62],
      ret:[[.91,.97,.99],.85,.78,.85]
    })[body] ?? [[1,1,1],.86,.85,.31];
    const head = smoothstep(height+.255,height+.385,rest.y);
    const tissue = hair.oneMinus().mul(smoothstep(.04,.31,rest.y)).mul(brow.mul(-.91).add(1))
      .mul(lip.mul(-.87).add(1)).clamp();
    const sheet = mix(texture(dermis,at.mul(15.2).add(seed)),texture(dermis,at.mul(4.18).add(seed)),head);
    const flecks = sheet.b.mul(sun).mul(tissue).mul(1.06).add(grain.mul(.038));
    const slopes = sheet.xy.sub(128/255).mul(tissue).mul(U.pores);
    const collar = smoothstep(height+.30,height+.42,rest.y).oneMinus();
    const bronze = mix(vec3(1),vec3(...tan),collar);
    const warmth = flush.mul(.6).add(grain.mul(.21)).add(patch.sub(.5).mul(.31));
    const pigment = vec3(.092,-.088,-.109).mul(warmth)
      .sub(vec3(.48,.63,.70).mul(flecks))
      .sub(vec3(.55,.63,.68).mul(strands));
    const follicle = strands.mul(.84).clamp();
    surface = skin.mul(bronze).mul(pigment.mul(tissue).add(1).max(.28))
      .mul(follicle.oneMinus());
    // Separate the broad, dry reflection from the sparse liquid film.
    // The central forehead and nose retain oil even before exertion.
    const nose = smoothstep(.074,.022,rest.x.abs()).mul(face);
    oil = nose.mul(.42).add(smoothstep(.32,.68,patch).mul(.31)).mul(tissue);
    const pooling = runs.mul(.47).add(patch.mul(.72)).add(.16);
    beads = smoothstep(.12,.79,sheet.a).mul(tissue).mul(pooling)
      .mul(U.sweat.mul(2.4).clamp()).mul(close).clamp();
    sweat = wet.mul(.71).add(beads.mul(.26)).clamp();
    dryness = tissue.mul(grain.mul(.079).add(follicle.mul(.18)).add(flecks.mul(.095))
      .sub(oil.mul(.075)).add(.028));
    // The scan's old deltoid groove crosses the revised muscle belly.
    // Fade that relief, keeping pores and the live sweat layer intact.
    const cap = smoothstep(.115,.19,rest.x.abs()).mul(smoothstep(.372,.273,rest.x.abs()))
      .mul(smoothstep(.09,.016,rest.y.sub(height+.219).abs())).mul(smoothstep(-.05,.026,rest.z));
    // The scan carries the resting blade in both its cavity map and
    // normal map. Leave the changing contour to the skinned mesh.
    const back = smoothstep(-.047,-.103,rest.z).mul(smoothstep(.220,.145,rest.x.abs()))
      .mul(smoothstep(.195,.090,rest.y.sub(height+.125).abs()));
    const blade = back.mul(smoothstep(.006,.036,rest.x.abs()));
    skinAO = mix(openness,openness.max(.965),blade.mul(.94));
    dryness = dryness.add(float(.67).sub(finish).mul(blade).mul(.78));
    const broad = mix(relief,vec3(.5,.5,1),cap.mul(.72).add(back.mul(.80)).add(blade.mul(.20)).clamp());
    dryness = dryness.add(cap.mul(.078));
    baseNormal = vec3(broad.xy.add(slopes.mul(.87*age)),broad.z);
    filmNormal = vec3(broad.xy.add(slopes.mul(.32)),broad.z);

    // Faded cuts have a pale centre and shallow, irregular margins.
    // Position them in metres on the chest so they stretch with the rig.
    const mark = ({
      mur:[.127,.18,-.43,.052,.0016], sec:[.078,.044,.52,.064,.0012],
      thr:[-.084,.154,.82,.039,.0018], ret:[-.118,.196,-.55,.055,.0011]
    })[body];
    if (mark) {
      const [x,y,angle,length,width] = mark;
      const dx=rest.x.sub(x), dy=rest.y.sub(height+y);
      const along=dx.mul(Math.cos(angle)).add(dy.mul(Math.sin(angle)));
      const across=dy.mul(Math.cos(angle)).sub(dx.mul(Math.sin(angle)))
        .add(along.mul(65).sin().mul(.00125)).add(grain.mul(.00085));
      const taper=smoothstep(length,length*.48,along.abs()).mul(smoothstep(.058,.123,rest.z));
      const gap=across.abs().div(width);
      const line=smoothstep(1.46,.06,gap).mul(taper);
      const rim=smoothstep(3.9,.51,gap).mul(taper).sub(line);
      const pale=line.mul(grain.mul(.26).add(.64));
      surface = surface.mul(vec3(.03,.13,.14).mul(rim).oneMinus())
        .add(vec3(.106,.078,.062).mul(pale));
      ridge = line.mul(.00039).sub(rim.mul(.00018));
      dryness = dryness.sub(line.mul(.073));
    }
  }
  k.colorNode = mix(mix(surface, vec3(0.40, 0.285, 0.165).mul(patch.mul(0.35).add(0.8)), dirt),
    vec3(0.355, 0.262, 0.165).mul(patch.mul(0.3).add(0.82)).mul(crumbs.mul(0.55).add(1)), sandy).mul(touch);
  k.normalNode = rough3(baseNormal, pore, hair.oneMinus().mul(face.mul(.26).add(.55).add(exposed.mul(.24))).mul(U.pores));
  if (torsoMap) k.normalNode = surfaceRelief(k.normalNode, ridge);
  k.aoNode = skinAO;
  // Keep the sweat highlights broken up across bare muscle.
  const torso = calm ? float(0) : smoothstep(1.50, 1.38, rest.y);
  k.roughnessNode = clamp(finish.add(dryness).add(torso.mul(.083)).add(mask.g.mul(.046)).sub(lip.mul(.089)).add(brow.mul(.12))
    .add(fine.mul(0.06)).add(pore.b.sub(0.5).mul(0.35)).add(dirt.mul(0.4)).add(sandy.mul(0.45))
    .sub(sweat.mul(0.46)).add(seat.clamp(0, 1).oneMinus().mul(0.09)).add(patch.sub(0.5).mul(-0.22))
    .add(U.calm.mul(smoothstep(1.3, 1.4, rest.y)).mul(smoothstep(1.62, 1.54, rest.y)).mul(0.16)).add(0.06), 0.24, 0.95);
  k.ior = 1.42;
  k.metalness = 0;
  k.clearcoatNode = sweat.mul(torso.mul(-.24).add(.44)).add(drop.mul(sweat).mul(.42)).add(beads.mul(.48)).add(oil.mul(.11)).clamp().mul(shine).mul(dirt.oneMinus()).mul(sandy.oneMinus());
  k.clearcoatRoughnessNode = mix(float(.31),float(calm ? .2 : .26),drop.max(beads));
  k.clearcoatNormalNode = normalMap(filmNormal, vec2(1, -1));
  if (torsoMap) k.clearcoatNormalNode = surfaceRelief(k.clearcoatNormalNode, beads.mul(.00024).add(ridge));
  k.thinNode = (lost ? mix(q.b,float(.16),lost) : q.b).mul(hair.oneMinus());
  k.specularIntensityNode = mix(float(1), float(0.45), hair);
  k.userData.set = U;
  k.userData.hair = bareHead ? lockMaterial(name, U.tone, inPlace, body)
    : hairMaterial(c, m, U.tone, name === 'm1' ? 0.0045 : 0.009);
  return inPlace(k, k.colorNode, { rough: k.roughnessNode, open: openness, skin: 1, shine: hair.oneMinus().mul(0.8).add(0.2) });
}

// Short hair as eight thin shells over the scalp, each with fewer strands than the one below. It breaks the smooth outline of the head. The hair is combed forwards from the crown and lies in locks about 2 cm wide, as on
// portraits of the time; evenly long hair looked like a cap of felt. Where it begins it is thin and short (blue of the picture _m, .86 at the line to 1 at 13 mm behind it), so the line is not cut with a knife.
function hairMaterial(c, m, tone, long) {
  const k = new THREE.MeshPhysicalNodeMaterial({ specularIntensity: 0.3, side: THREE.DoubleSide, alphaTest: 0.12, alphaToCoverage: true }), t = attribute('shell', 'float'), p = attribute('rest', 'vec3'), warp = mx_noise_float(p.mul(38)).mul(0.012), lock = mx_noise_float(p.add(warp).mul(vec3(88, 46, 52))).mul(1.5).add(0.5).clamp(0, 1), bend = mx_noise_float(p.mul(170)).mul(0.4), rim = texture(m, uv()).level(1).b, in0 = smoothstep(0.86, 0.99, rim);
  const comb = vec3(mx_noise_float(p.mul(48).add(9)).mul(0.7), normalLocal.y.mul(0.35).sub(0.75), normalLocal.y.max(0).mul(0.6).add(0.3)); // forwards on the crown, down at the sides
  k.positionNode = positionLocal.add(normalLocal.mul(t).add(comb.mul(t.mul(t)).mul(0.85)).mul(long).mul(bend.add(1)).mul(lock.mul(0.85).add(0.45)).mul(in0.mul(0.75).add(0.25)));
  const strand = mx_noise_float(p.mul(vec3(620, 380, 620)).add(bend.mul(6))).mul(0.5).add(mx_noise_float(p.mul(1300)).mul(0.28)).add(0.5), mask = smoothstep(0.78, 0.84, rim); k.opacityNode = strand.sub(t.mul(0.5).add(0.1)).sub(in0.oneMinus().mul(t.mul(0.3).add(0.14))).sub(lock.oneMinus().mul(t).mul(0.22)).mul(9).add(0.5).clamp(0, 1).mul(mask);
  const base = texture(c, uv()).rgb.mul(tone).mul(t.mul(0.8).add(0.45)).mul(strand.mul(0.7).add(0.65)).mul(lock.mul(0.75).add(0.6)); k.colorNode = base; k.roughness = 0.8; k.metalness = 0; return inPlace(k, base, { rough: float(0.6), open: t.mul(0.6).add(lock.mul(0.3)).add(0.15), shine: 0.35 });
}
function scalp(H, pos, nor, t, idx) { // the faces of the skull above the brow and behind the ears, eight times
  const N = 8, hd = H.bones.indexOf('head'), J = H.joint[hd], eye = H.eye.l, b = H.get('bone'), w = H.get('share'), n = pos.length / 3, use = new Int32Array(n).fill(-1), ok = (i) => { let a = 0; for (let k = 0; k < 4; k++) if (b[i * 4 + k] === hd) a += w[i * 4 + k]; const y = (pos[i * 3 + 1] - eye[1]) / (H.eyeScale ?? 1), z = (pos[i * 3 + 2] - eye[2]) / (H.eyeScale ?? 1); return a > 140 && (y > 0.03 || (z < -0.055 && y > -0.105)); }, list = [], F = [];
  for (let f = 0; f < idx.length; f += 3) { if (![0, 1, 2].every((k) => ok(idx[f + k]))) continue; for (let k = 0; k < 3; k++) { const i = idx[f + k]; if (use[i] < 0) { use[i] = list.length; list.push(i); } F.push(use[i]); } }
  const q = list.length, P = new Float32Array(q * N * 3), R = new Float32Array(q * N * 3), M = new Float32Array(q * N * 3), T = new Float32Array(q * N * 2), S = new Float32Array(q * N), I = new Uint32Array(F.length * N); for (let s = 0; s < N; s++) { list.forEach((i, j) => { const o = s * q + j; for (let k = 0; k < 3; k++) { P[o * 3 + k] = pos[i * 3 + k] - J[k]; R[o * 3 + k] = pos[i * 3 + k]; M[o * 3 + k] = nor[i * 3 + k]; } T[o * 2] = t[i * 2] / 65535; T[o * 2 + 1] = t[i * 2 + 1] / 65535; S[o] = (s + 1) / N; }); F.forEach((j, e) => { I[s * F.length + e] = s * q + j; }); }
  const g = new THREE.BufferGeometry(); for (const [k, a, c] of [['position', P, 3], ['rest', R, 3], ['normal', M, 3], ['uv', T, 2], ['shell', S, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, c)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
// Centimetres in eye space. The cornea is part of the rotating eye mesh.
// Trace a short refracted ray to the iris plane, keeping the white on the
// outer surface. The lid shadow belongs to the socket, not to the pupil.
function eyeMaterial(colour = [.067, .031, .012]) {
  const k = new THREE.MeshPhysicalNodeMaterial();
  const p = positionLocal.mul(100), n = p.normalize();
  const v = modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.mul(100).sub(p).normalize();
  const ray = v.negate().refract(n, 1/1.336);
  const lens = smoothstep(.64,.74,p.xy.length()).oneMinus().mul(smoothstep(0,.35,p.z));
  const inside = p.add(ray.mul(p.z.sub(.985).max(0).div(ray.z.negate().max(.27))));
  const at = mix(p.xy,inside.xy,lens), r = at.length();
  const axis = at.div(r.max(.0001));
  const dark = place ? smoothstep(.015,.42,softLight(place.grid,.3,vec3(0,1,0)).light.g).oneMinus() : float(0);
  const pupil = dark.mul(.10).add(.222);
  const rays = mx_noise_float(vec3(axis.mul(14),r.mul(5)));
  const fibre = mx_noise_float(vec3(axis.mul(38),r.mul(9)));
  const ridge = r.add(rays.mul(.053)).sub(pupil);
  const amber = smoothstep(.018,.16,ridge.abs()).oneMinus();
  const pigment = vec3(...colour).mul(.72).mul(mix(vec3(1),vec3(1.43,1.32,1.22),amber))
    .mul(rays.mul(.52).add(fibre.mul(.46)).add(1.16))
    .mul(smoothstep(.505,.627,r).oneMinus().mul(.78).add(.22));
  const iris = mix(vec3(.0016,.001,.0009),pigment,smoothstep(-.012,.013,r.sub(pupil)));
  const vein = smoothstep(.90,.99,mx_noise_float(p.mul(vec3(3,10,3)).add(mx_noise_float(p.mul(7)).mul(.72))).abs().oneMinus());
  const pink = smoothstep(.58,1.16,r).mul(vein.mul(.31).add(.67));
  const white = mix(vec3(.345,.296,.26),vec3(.252,.135,.11),pink);
  const turn = userData('socket','vec3');
  const y = p.y.mul(turn.x.cos()).sub(p.z.mul(turn.x.sin()));
  const z = p.y.mul(turn.x.sin()).add(p.z.mul(turn.x.cos()));
  const x = p.x.mul(turn.y.cos()).add(z.mul(turn.y.sin())).abs();
  const upper = y.add(turn.z.mul(.69)).add(x.mul(x).mul(.24));
  const shade = smoothstep(-.19,.43,upper).oneMinus().mul(.64).add(.36)
    .mul(smoothstep(-.59,-.19,y).mul(.34).add(.66))
    .mul(smoothstep(.49,1.14,x).oneMinus().mul(.77).add(.23));
  const albedo = mix(white,iris,smoothstep(.589,.631,r).oneMinus()).mul(shade);
  k.colorNode = albedo;
  k.aoNode = shade;
  k.roughness = .155;
  k.ior = 1.376;
  k.specularIntensity = .35;
  // A soft patch of sky and two smaller lamps, reflected in the tear film.
  const gleam = (x,y,z,power) => reflectVector.dot(vec3(x,y,z).normalize()).clamp().pow(power);
  const sky = vec3(.84,.94,1).mul(gleam(.34,.48,-.82,91).add(gleam(-.45,.42,.79,110))).mul(2.4);
  const lamp = vec3(1,.66,.36).mul(gleam(.42,.36,-.79,135).add(gleam(-.63,.32,.71,135))).mul(4.5);
  const shine = normalView.dot(vec3(-.145,.017,1).normalize()).clamp();
  const spark = mix(vec3(.86,.95,1),vec3(1,.70,.41),dark).mul(
    shine.pow(66).mul(.115).add(shine.pow(1100).mul(2.18)));
  const glint = mix(sky,lamp,dark).mul(.44).add(spark).mul(shade).mul(lens);
  return inPlace(k,albedo,{rough:float(.155),open:shade.mul(.56).add(.44),shine:.64,glint});
}

// The same body for a man far away: the points in each cell of 3 cm become one, on the head and the hands of 2 cm. Only the list of triangles is
// new. Where the layout of the picture has a seam, a point on the seam is kept, so that both sides still meet.
function coarse(g, nor) {
  const P = g.attributes.position.array, T = g.attributes.uv.array, idx = g.index.array, n = P.length / 3, spots = new Map(), at = new Int32Array(n), lists = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; let q = spots.get(k); if (q === undefined) { q = lists.length; spots.set(k, q); lists.push([]); } lists[q].push(i); at[i] = q; }
  let top = 0; for (let i = 1; i < P.length; i += 3) top = Math.max(top, P[i]); const cells = new Map(), cell = lists.map((l) => { const i = l[0] * 3, x = P[i], y = P[i + 1], z = P[i + 2], c = y > top - 0.27 || Math.abs(x) > 0.6 || y < 0.07 ? 0.017 : 0.028, N = nor, o = (N[i] > 0.4 ? 1 : N[i] < -0.4 ? 2 : 0) + (N[i + 2] > 0 ? 3 : 0); const k = `${Math.floor(x / c)},${Math.floor(y / c)},${Math.floor(z / c)},${o}`; return k; });
  cell.forEach((k, q) => { const b = cells.get(k); if (b === undefined || lists[q].length > lists[b].length) cells.set(k, q); }); const to = new Int32Array(n); for (let i = 0; i < n; i++) { const l = lists[cells.get(cell[at[i]])]; let best = l[0], d = 1e9; for (const j of l) { const e = Math.hypot(T[j * 2] - T[i * 2], T[j * 2 + 1] - T[i * 2 + 1]); if (e < d) { d = e; best = j; } } to[i] = best; }
  const I = []; for (let f = 0; f < idx.length; f += 3) { const a = to[idx[f]], b = to[idx[f + 1]], c = to[idx[f + 2]]; if (at[a] !== at[b] && at[b] !== at[c] && at[a] !== at[c]) I.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = true; o.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); return o;
}
// How far the lids are shut when a man looks calmly ahead. The shape at rest in body_*.bin.z has them there already (tools/hero/body/lids.py, the same number)
export const LID = 0.5; // S

function mouthMaterial() {
  const k = new THREE.MeshPhysicalNodeMaterial({roughness:.72,side:THREE.DoubleSide});
  const opening = userData('opening','float');
  const fill = smoothstep(.031,.82,opening).mul(.89).add(.071);
  // The fourth channel marks external hair. It gets full light
  // even when the mouth is shut, in the same skinned draw.
  const inside=attribute('inside','vec4'), c=inside.rgb;
  const enamel = smoothstep(.019,.065,c.g);
  const whisker=inside.w;
  const base = mix(c.mul(fill).mul(enamel.mul(.16).add(.86)),c,whisker);
  k.colorNode = base;
  k.specularIntensityNode = mix(enamel.mul(.055).add(.013).mul(fill),float(.086),whisker);
  return inPlace(k,base,{rough:float(.72),open:float(.83),shine:fill.mul(.018)});
}

// The musician and the grey-templed attendant share a body. The same
// is true of some fighters. Cache geometry by portrait, with one copy
// of their shared file and a separate set of eye pivots per sculpt.
const bodies = new Map(), portraits = new Map(), sources = new Map();
const faceOf = (name,skin) => name==='att' && skin!=='r1' ? 'att0' : name;
// The Blender files edit only a few thousand vertices of the shared
// bodies. Apply their offsets before fitting the lids and mouth seam,
// and let the expression normals be built on the sculpted head.
async function portrait(url,H,name,pos,like,lining) {
  if (name==='att0' || name==='att3') return;
  const path = url.slice(0,url.lastIndexOf('/')+1)+'portraits.bin.z';
  const file = await one(portraits,path,()=>unpack(path));
  if (!file.arrays[name+'_id']) return;
  const ids = file.get(name+'_id'), xyz = file.get(name+'_xyz',H.scale);
  if (file.arrays[name+'_socket']) {
    const shift = file.get(name+'_socket',H.scale)[0];
    for (const side of ['l','r']) {
      const centre = H.eye[side];
      centre[0] += side==='l' ? shift : -shift;
      H.joint[H.bones.indexOf('eye_'+side)][0] = centre[0];
    }
  }
  const moved = new Int32Array(pos.length/3).fill(-1);
  for (let i=0; i<ids.length; i++) {
    const j = ids[i]*3;
    pos[j]+=xyz[i*3];
    pos[j+1]+=xyz[i*3+1];
    pos[j+2]+=xyz[i*3+2];
    moved[ids[i]] = i*3;
  }
  for (let i=0; i<like.length; i++) {
    const k=moved[like[i]];
    if (k>=0) for (let a=0; a<3; a++) lining[i*3+a]+=xyz[k+a];
  }
  if (file.arrays[name+'_hair']) return file.get(name+'_hair');
}
export function loadShape(url, face) {
  const name = face ?? /body_([^/]+)\.bin\.z$/.exec(url)?.[1];
  return one(bodies,url+'#'+name,async () => {
    const source=await one(sources,url,()=>unpack(url));
    const {l,r}=source.eye;
    const H={...source,eye:{l:l.slice(),r:r.slice()},joint:source.joint.map(v=>v.slice())};
    return shape(url,H,name);
  });
}
async function physique(url,H,body,pos,bones,shares) {
  const build = /body_(mur|thr|ret|sec|ref2?|att[23]?)\.bin/.exec(url)?.[1];
  if (build) {
    const path = url.slice(0,url.lastIndexOf('/')+1)+'builds.bin.z';
    const file = await one(sources,path,()=>unpack(path));
    const ids = file.get(build+'_id'), xyz = file.get(build+'_xyz', H.scale);
    // Keep clearance under the provocator's fitted breastplate.
    for (let i=0; i<ids.length; i++) {
      const j = ids[i]*3;
      const weight = body.startsWith('pro') && pos[j+2]>0
        ? 1-THREE.MathUtils.smoothstep(pos[j+1],1.13,1.22) : 1;
      for (let c=0; c<3; c++) pos[j+c] += weight*xyz[i*3+c];
    }
    // The flesh at the rim of the belt moves with the belt.
    if (!file.arrays[build+'_wid']) return; // the staff wear a tunic
    const rim = file.get(build+'_wid'), bone = file.get(build+'_wbone'), share = file.get(build+'_wshare');
    for (let i=0; i<rim.length; i++) for (let c=0; c<4; c++) {
      bones[rim[i]*4+c] = bone[i*4+c];
      shares[rim[i]*4+c] = share[i*4+c]/255;
    }
  }
}
async function shape(url,H,body) {
  const g = new THREE.BufferGeometry(), pos = H.get('pos', H.scale), n = pos.length / 3, share = H.get('share'), idx = H.get('index'); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rest', new THREE.BufferAttribute(pos, 3)); const n8 = H.get('nor'), nor = new Float32Array(n * 3).map((_, i) => n8[i] / 127); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); const t = H.get('uv'); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => t[i] / 65535), 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(H.get('bone')), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(share.length).map((_, i) => share[i] / 255), 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const like = H.get('mouth_like'), lining = H.get('mouth_pos', H.scale);
  await physique(url,H,body,pos,g.attributes.skinIndex.array,g.attributes.skinWeight.array);
  const roots = await portrait(url,H,body,pos,like,lining);
  const {blink,arc} = setLids(H, body, pos);
  const sculpted = sculpt(H, pos, url);
  if (sculpted) fingerWeights(H,pos,g.attributes.skinIndex.array,g.attributes.skinWeight.array);
  const flex = sculpted ? muscles(H,pos,url,body) : [];
  collar(H,pos,url,g.attributes.skinIndex,g.attributes.skinWeight,flex,idx);
  setMouth(H, pos, body, like, lining);
  g.setAttribute('complexion', new THREE.BufferAttribute(complexion(H,pos,url,like),4,true));
  evenForearm(H.bones, (i) => new THREE.Vector3(...H.joint[i]), n, (p, i) => p.fromArray(pos, i * 3), g.attributes.skinIndex, g.attributes.skinWeight);
  // points that lie together at a seam of the layout share one normal
  const key = new Map(), one = new Int32Array(n); for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`; if (!key.has(k)) key.set(k, i); one[i] = key.get(k); }
  const normals = (p) => { const s = new Float32Array(n * 3); for (let f = 0; f < idx.length; f += 3) { const [a, b, c] = [idx[f] * 3, idx[f + 1] * 3, idx[f + 2] * 3], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2], X = y * w - z * v, Y = z * u - x * w, Z = x * v - y * u; for (const i of [idx[f], idx[f + 1], idx[f + 2]]) { const o = one[i] * 3; s[o] += X; s[o + 1] += Y; s[o + 2] += Z; } } const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = one[i] * 3, l = Math.hypot(s[q], s[q + 1], s[q + 2]) || 1; for (let k = 0; k < 3; k++) o[i * 3 + k] = s[q + k] / l; } return o; };
  const n0 = normals(pos), mp = [], mn = [];
  if (sculpted || /body_(ref|att)/.test(url)) nor.set(n0);
  for (const m of H.morphs) {
    const i = H.get('mi_' + m), d = m === 'blink' ? blink : H.get('md_' + m, H.morphScale), a = new Float32Array(n * 3), p = pos.slice();
    if (m==='brow') holdLid(H,pos,i,d);
    for (let j=0; j<i.length; j++) for (let k=0; k<3; k++) a[i[j]*3+k]=d[j*3+k];
    if (m==='shout') callShape(H,pos,like,a);
    for (let j=0; j<a.length; j++) p[j]+=a[j];
    const q = normals(p);
    for (let j=0; j<q.length; j++) q[j]-=n0[j];
    mp.push(new THREE.BufferAttribute(a,3));
    mn.push(new THREE.BufferAttribute(q,3));
  }
  g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); // he is never left out by it, only sorted
  const mo = makeMouth(H,g,one,like,lining,body);
  // The chest shape is only for fighters. Keep its slot immediately
  // after the face so that inhale() can drive it independently.
  if (sculpted) {
    const d = inhaleShape(H,pos), raised = pos.map((v,i) => v+d[i]), normal = normals(raised);
    for (let i=0;i<normal.length;i++) normal[i]-=n0[i];
    mp.push(new THREE.BufferAttribute(d,3));
    mn.push(new THREE.BufferAttribute(normal,3));
  }
  const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(H.get('eye_pos', 0.02), 3)); e.setIndex(new THREE.BufferAttribute(H.get('eye_index'), 1)); e.computeVertexNormals();
  const lift = normals(pos.map((v,i)=>v+arc[i]));
  for (let i=0; i<lift.length; i++) lift[i]-=n0[i];
  const arcIndex = mp.length;
  mp.push(new THREE.BufferAttribute(arc,3));
  mn.push(new THREE.BufferAttribute(lift,3));
  const muscleIndex = mp.length;
  for (const delta of flex) {
    const normal = normals(pos.map((v,i)=>v+delta[i]));
    for (let i=0;i<normal.length;i++) normal[i]-=n0[i];
    mp.push(new THREE.BufferAttribute(delta,3));
    mn.push(new THREE.BufferAttribute(normal,3));
  }
  const byName = name => mp[H.morphs.indexOf(name)].array;
  const l = lashes(H,pos,byName('blink'),arc,byName('squint'));
  const hair = hasLocks(body) ? locks(pos,nor,idx,roots ?? H.get('hair'),H.joint[H.bones.indexOf('head')],
    H.eye.l,body,g.attributes.complexion.array) : {near:scalp(H,pos,nor,t,idx)};
  return { H, arcIndex, muscleIndex: flex.length ? muscleIndex : null, skin: g, far: coarse(g, n0), mouth: mo, eye: e, lash: l, hair };
}

// A weight on a spring that follows a point: off is how far it is behind.
const clamp1 = (x, m) => Math.max(-m, Math.min(m, x));
class Lag { constructor(w, z, far) { Object.assign(this, { w, z, far, p: new THREE.Vector3(), v: new THREE.Vector3(), last: new THREE.Vector3(), off: new THREE.Vector3(), on: false }); }
  step(to, dt) { if (!this.on || this.last.distanceToSquared(to) > 0.36) { this.p.copy(to); this.v.set(0, 0, 0); this.last.copy(to); this.off.set(0, 0, 0); this.on = true; return; } const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n, { w, z, p, v, last } = this; for (let i = 1; i <= n && h > 0; i++) for (const a of ['x', 'y', 'z']) { const q = last[a] + ((to[a] - last[a]) * i) / n, u = (to[a] - last[a]) / dt; v[a] += (w * w * (q - p[a]) - 2 * z * w * (v[a] - u) - (v[a]) * 1.2) * h; p[a] += v[a] * h; } last.copy(to); this.off.copy(p).sub(to); this.off.y *= 0.35; const l = this.off.length(); if (l > 1e-6) this.off.multiplyScalar((this.far * Math.tanh(l / this.far)) / l); } }
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), EL = new THREE.Vector3(), twistOf = (q, ax, o) => { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; o.set(ax.x * d, ax.y * d, ax.z * d, q.w); if (o.w < 0) o.set(-o.x, -o.y, -o.z, -o.w); return o.lengthSq() < 1e-9 ? o.identity() : o.normalize(); }, NONE = new THREE.Quaternion();
// The roll of an arm. An elbow is a hinge: it bends to the side of its crook and does not roll. The clips know nothing of that; they turned the forearm by up to 50 degrees right at the elbow and the
// hand by 80 more at the wrist, and linen and flesh were wrung there. Here the lower end of the upper arm first rolls until its crook faces the way the arm bends (phi), and all that is left (rho, and
// the roll of the hand) is spread evenly from elbow to wrist, as the two bones of a forearm turn about each other. ALONG: where on the forearm each twist bone stands, and the share of the roll it takes.
const ALONG = [0.07, 0.36, 0.65, 0.94], Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), rollOf = (q, ax) => { const a = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w); return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
class ArmTwist {
  constructor(B, q) { Object.assign(this, { up: B[`upperarm_${q}`], low: B[`lowerarm_${q}`], hand: B[`hand_${q}`], T: [0, 1, 2, 3, 4].map((k) => B[`upperarm_twist_${k}_${q}`]), F: [1, 2, 3, 4].map((k) => B[`lowerarm_twist_${k}_${q}`]) }); this.u = this.low.position.clone().normalize(); this.f = this.hand.position.clone().normalize(); this.h = this.u.clone().cross(this.f).normalize(); this.phi = this.rho = 0; }
  turn(previous) {
    const { u, f, h } = this, L = this.low.quaternion, v = V1.copy(f).applyQuaternion(L), n = V2.copy(u).cross(v), s = n.length(), bend = Math.atan2(s, u.dot(v)); let phi = 0; if (s > 1e-4) { n.divideScalar(s); const c = n.dot(h), d = n.cross(h).dot(u) * -1; phi = Math.atan2(d, c) * THREE.MathUtils.smoothstep(bend, 0.2, 0.7); phi = CROOK * Math.tanh(phi / CROOK); } // nearly straight, the arm has no crook to speak of
    Q1.setFromAxisAngle(u, phi); n.copy(f).applyQuaternion(Q1); Q2.setFromUnitVectors(n, v).multiply(Q1).conjugate().multiply(L); const rho = rollOf(Q2, f);
    let roll = rollOf(this.up.quaternion, u), all = rho + rollOf(this.hand.quaternion, f);
    // Screen-space arm poses can roll through ±pi. Equivalent end
    // rotations differ by a full turn at the intermediate skin bones.
    if (previous) {
      const tau = 2*Math.PI;
      roll += tau*Math.round(((previous.roll ?? 0)-roll)/tau);
      all += tau*Math.round(((previous.all ?? 0)-all)/tau);
      previous.roll = roll;
      previous.all = all;
    }
    this.phi = phi; this.rho = rho; this.all = all;
    this.T.forEach((b, k) => b.quaternion.setFromAxisAngle(u, (phi * k) / 4 - roll * (1 - k / 4))); this.F.forEach((b, k) => b.quaternion.setFromAxisAngle(f, all * ALONG[k] - rho));
  }
}
const CROOK = 0.9; // S  the crook turns by so much at most, radians
// The scan's weights held the skin near the wrist by the plain bone of the forearm, which does not roll: the roll went back to nothing there and then jumped to the whole of it in the hand, and the wrist
// was wrung thin. What belongs to the forearm is shared out anew between its twist bones by the place along it. For skin and linen alike. at: the joints in the frame of the points
function evenForearm(names, at, n, point, J, W) {
  for (const q of ['l', 'r']) { const [e, h, ...T] = ['lowerarm', 'hand', ...[1, 2, 3, 4].map((k) => `lowerarm_twist_${k}`)].map((b) => names.indexOf(`${b}_${q}`)); if (e < 0 || h < 0 || T.some((i) => i < 0)) continue; const E = at(e), w = at(h).clone().sub(E), l = w.lengthSq(), own = new Set([e, ...T]), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) { let sum = 0; const rest = []; for (let k = 0; k < 4; k++) { const j = J.getComponent(i, k), x = W.getComponent(i, k); if (own.has(j)) sum += x; else if (x > 0) rest.push([j, x]); } if (sum <= 0) continue;
      const t = point(p, i).sub(E).dot(w) / l; let k = 0; while (k < 2 && t > ALONG[k + 1]) k++; const f = Math.max(0, Math.min(1, (t - ALONG[k]) / (ALONG[k + 1] - ALONG[k]))); for (const [j, x] of [[T[k], sum * (1 - f)], [T[k + 1], sum * f]]) if (x > 0.002) rest.push([j, x]); rest.sort((a, b) => b[1] - a[1]); rest.length = Math.min(4, rest.length); const all = rest.reduce((a, b) => a + b[1], 0); for (let c = 0; c < 4; c++) { J.setComponent(i, c, rest[c]?.[0] ?? 0); W.setComponent(i, c, rest[c] ? rest[c][1] / all : 0); } } }
}
// Shins that come nearer than two padded legs are thick (in a dash, or when a tired man drags his feet) ran through each other, bronze through bronze. Each knee turns outwards about the line from hip to
// ankle, 20 degrees at most: hips and feet stay where they are, and the foot keeps its heading. Only the picture knows of it.
class Shins {
  constructor(B) { this.legs = ['l', 'r'].map((q) => ({ t: B[`thigh_${q}`], c: B[`calf_${q}`], f: B[`foot_${q}`], K: new THREE.Vector3(), A: new THREE.Vector3(), ax: new THREE.Vector3(), q: new THREE.Quaternion() })); this.v = Array.from({ length: 5 }, () => new THREE.Vector3()); this.q = new THREE.Quaternion(); this.turned = 0; }
  gap() { // the way from the right shin to the left one where they are nearest; s, t: how far down each. The ankles are thin and may pass
    const [a, b] = this.legs, [d1, d2, r, w] = this.v; d1.subVectors(a.A, a.K).multiplyScalar(0.75); d2.subVectors(b.A, b.K).multiplyScalar(0.75); r.subVectors(a.K, b.K); const A = d1.lengthSq(), E = d2.lengthSq(), F = d2.dot(r), C = d1.dot(r), D = d1.dot(d2), n = A * E - D * D, c = (x) => Math.max(0, Math.min(1, x)); let s = n > 1e-9 ? c((D * F - C * E) / n) : 0, t = (D * s + F) / E; if (t < 0) { t = 0; s = c(-C / A); } else if (t > 1) { t = 1; s = c((D - C) / A); } this.s = s; this.t = t; return w.copy(r).addScaledVector(d1, s).addScaledVector(d2, -t); }
  part(need) {
    for (const l of this.legs) { l.K.copy(l.c.position).applyQuaternion(l.t.quaternion).add(l.t.position); this.q.copy(l.t.quaternion).multiply(l.c.quaternion); l.A.copy(l.f.position).applyQuaternion(this.q).add(l.K); } let w = this.gap(), d = w.length(); this.turned = 0; if (d >= need) return;
    for (const l of this.legs) { this.q.copy(l.t.quaternion).multiply(l.c.quaternion).multiply(l.f.quaternion); l.q.copy(this.q); l.ax.subVectors(l.A, l.t.position).normalize(); l.sum = 0; }
    for (let i = 0; i < 4 && d < need; i++) { this.legs.forEach((l, n) => { const r = this.v[4].subVectors(l.K, l.t.position), k = 1 - 0.75 * (n ? this.t : this.s); r.addScaledVector(l.ax, -r.dot(l.ax)); const side = this.v[3].x > 0 || Math.abs(this.v[3].x) < 0.02 ? 1 : -1, go = this.v[0].crossVectors(l.ax, r).x * (n ? -side : side), arm = r.length() * k; if (arm < 0.02) return; let a = Math.min(0.2, (need - d) / 2 / arm) * Math.sign(go || 1); a = Math.max(-0.35, Math.min(0.35, l.sum + a)) - l.sum; l.sum += a; this.q.setFromAxisAngle(l.ax, a); l.t.quaternion.premultiply(this.q); l.K.sub(l.t.position).applyQuaternion(this.q).add(l.t.position); }); w = this.gap(); d = w.length(); }
    for (const l of this.legs) { this.turned = Math.max(this.turned, Math.abs(l.sum)); this.q.copy(l.t.quaternion).multiply(l.c.quaternion).invert(); l.f.quaternion.copy(this.q.multiply(l.q)); }
  }
}
// The galerus is tied round the upper arm, and rolls with the flesh there, half way between shoulder and elbow bone, not with the bone. The muscle of the shoulder swells and the edge of the arm guard
// moves as the arm turns: some points of skin and linen beneath the bronze are followed here, and it is lifted off them, by its strap and then by a tilt of its top. S: the shape in kit_body.py galerus
class Galerus {
  constructor(node, B, J, soft, skin) {
    const N = (n) => J[Object.keys(B).indexOf(n)]; this.node = node; this.up = B.upperarm_l; this.on = B.upperarm_twist_1_l; this.on.add(node); const a = N('upperarm_l'), t = (this.t = a.clone().sub(N('lowerarm_l')).normalize()), o = (this.o = new THREE.Vector3(1, 0.25, 0.1)); o.addScaledVector(t, -o.dot(t)).normalize(); this.w = t.clone().cross(o); this.a = a; this.at = N('upperarm_twist_1_l');
    this.chain = ['upperarm_l', 'clavicle_l', 'spine_04', 'spine_03']; const all = [...this.chain, ...[0, 1, 2, 3, 4].map((k) => `upperarm_twist_${k}_l`)]; this.use = all.map((n) => ({ b: B[n], J: N(n), m: new THREE.Matrix4() })); this.pts = []; this.M = new THREE.Matrix4(); this.I = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.a0 = this.a1 = 0;
    const lot = new Map(), p = this.p; for (const { g, names } of [skin, ...soft]) { const P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, map = names.map((n) => all.indexOf(n)); for (const i of new Set(g.index.array)) { p.fromBufferAttribute(P, i).sub(a); if (p.lengthSq() > 0.05) continue; const v = p.dot(t), x = p.dot(o), y = p.dot(this.w); if (x < -0.01 || v < -0.19 || v > 0.17) continue;
      const w = []; let sum = 0; for (let k = 0; k < 4; k++) { const j = map[S.getComponent(i, k)], q = W.getComponent(i, k); if (j >= 0 && q > 0.004) { w.push([j, q]); sum += q; } } if (sum < 0.7) continue; const key = `${Math.round(Math.atan2(y, x + 0.018) * 5)} ${Math.round(v * 40)}`, r = Math.hypot(x + 0.018, y), q = lot.get(key); if (!q || r > q.r) lot.set(key, { r, x: p.clone().add(a), w: w.map(([j, c]) => [j, c / sum]) }); } } this.pts = [...lot.values()];
  }
  need(p) { // how far the bronze has to go outwards to clear this point. p: from the shoulder joint
    const up = THREE.MathUtils.smoothstep, v = p.dot(this.t) - 0.01, y = p.dot(this.w), f = up(v, -0.02, 0.175), r = 0.078 + 0.046 * f ** 1.6 + 0.012 * up(v, -0.1, 0.03) * 0.8 - 0.003, s = Math.abs(y) / r; if (s > 0.94 || v < -0.17 || v > 0.15) return 0; const d = p.dot(this.o) + 0.018 - 0.02 * f * f - r * Math.sqrt(1 - s * s) + 0.004; return d <= 0 ? 0 : d * (1 - up(s, 0.75, 0.94)) * up(v, -0.17, -0.155) * (1 - up(v, 0.125, 0.15)) * (1 - up(d, 0.045, 0.07));
  }
  sit() {
    const { use, M, I, p, v, on } = this; I.identity(); for (let k = 1; k < 4; k++) { const b = use[k - 1].b; b.updateMatrix(); I.premultiply(M.copy(b.matrix)); use[k].m.copy(I).invert(); } use[0].m.identity(); for (let k = 4; k < use.length; k++) { use[k].b.updateMatrix(); use[k].m.copy(use[k].b.matrix); } I.copy(on.matrix).invert(); for (const u of use) u.m.premultiply(I);
    let low = 0, tilt = 0; const N = (this.N ??= new Float32Array(this.pts.length * 2)); this.pts.forEach((q, i) => { p.set(0, 0, 0); for (const [j, c] of q.w) p.addScaledVector(v.copy(q.x).sub(use[j].J).applyMatrix4(use[j].m), c); p.add(this.at).sub(this.a); const d = this.need(p), h = p.dot(this.t); N[i * 2] = d; N[i * 2 + 1] = h; if (h < -0.05 && d > low) low = d; }); low = Math.min(low, LIFT);
    for (let i = 0; i < N.length; i += 2) if (N[i] > low && N[i + 1] > -0.09) tilt = Math.max(tilt, (N[i] - low) / (N[i + 1] + 0.13)); tilt = Math.max(Math.min(tilt, 0.35), THREE.MathUtils.smoothstep(-v.copy(this.t).applyQuaternion(this.up.quaternion).applyQuaternion(use[1].b.quaternion).y, 0.2, 0.9)); /* an arm held high: the top would run into his back, and swings out */ this.low = low; this.tilt = tilt; const n = this.node; n.quaternion.setFromAxisAngle(this.w, Math.atan(tilt)); p.copy(this.a).addScaledVector(this.t, -0.13); n.position.copy(this.a).sub(p).applyQuaternion(n.quaternion).add(p).sub(this.at).addScaledVector(this.o, low);
  }
}
const NOTHING = { l: false, r: false };
const LIFT = 0.03; // S  metres the strap gives
export async function makeBody(name, { base = 'assets/hero/', skin = name, eyes, tone, portrait: head = faceOf(name,skin) } = {}) {
  const S = await loadShape(`${base}body_${name}.bin.z`, head), { H } = S, root = new THREE.Group(), calm = /^(ref|att)/.test(name), bones = H.bones.map((n) => Object.assign(new THREE.Bone(), { name: n })), B = Object.fromEntries(bones.map((b) => [b.name, b])), J = H.joint.map((p) => new THREE.Vector3(...p));
  bones.forEach((b, i) => { const p = H.parent[i]; if (p < 0) root.add(b); else { bones[p].add(b); b.position.copy(J[i]).sub(J[p]); } }); root.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(bones), mat = await one(skins, `${skin} ${tone} ${calm} ${head}`, () => skinMaterial(base, skin, tone, calm, head)), body = new THREE.SkinnedMesh(S.skin, mat), mouth = new THREE.SkinnedMesh(S.mouth.near, eyesOf.mouth ??= mouthMaterial()), eyeM = one(eyesOf, `${eyes}`, () => eyeMaterial(eyes)), lash = new THREE.Mesh(S.lash, eyesOf.lash ??= inPlace(new THREE.MeshStandardNodeMaterial({ roughness: .88, side: THREE.DoubleSide, colorNode: attribute('tarsus','vec3') }), attribute('tarsus','vec3'), { rough: float(.83), shine:.04 }));
  for (const m of [body, mouth]) { root.add(m); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.updateMorphTargets(); } body.castShadow = true; body.name = 'skin'; lash.updateMorphTargets(); B.head.add(lash); lash.receiveShadow = true;
  const hair = new THREE.Mesh(S.hair.near,mat.userData.hair);
  const curl = S.hair.far && new Lag(41,.55,.009);
  if (curl) hair.userData.sway = new THREE.Vector3();
  let close=true;
  const mouthDetail=()=>{ mouth.geometry=close && hair.visible ? S.mouth.near : S.mouth.far; };
  const headDetail = d => {
    close=d<(close ? 5.2 : 4.65);
    mouthDetail();
    if (!S.hair.far) return;
    if (d>3.32) hair.geometry=S.hair.far;
    else if (d<2.82) hair.geometry=S.hair.near;
  };
  hair.receiveShadow = true;
  hair.name = 'hair';
  B.head.add(hair);
  mouth.userData.opening = 0;
  const eye = ['l', 'r'].map((q) => { const m = new THREE.Mesh(S.eye, eyeM); m.userData.socket = new THREE.Vector3(); m.scale.setScalar(H.eyeScale ?? 1); m.receiveShadow = true; B[`eye_${q}`].add(m); return m; });
  // twist bones: near the hip they take the roll of the limb away, along the shin they share the roll of the foot. The arms: ArmTwist
  const shins = new Shins(B), arms = ['l', 'r'].map((q) => new ArmTwist(B, q)), tw = []; for (const q of ['l', 'r']) for (const [seg, end, n] of [['thigh', 'calf', 5], ['calf', 'foot', 4]]) { const ax = B[`${end}_${q}`].position.clone().normalize(), away = n === 5; for (let k = away ? 0 : 1; k <= 4; k++) tw.push({ b: B[`${seg}_twist_${k}_${q}`], from: B[`${away ? seg : end}_${q}`], ax, f: away ? 1 - k / 4 : k / 5, away }); }
  // where hips and thighs are, for the skirt of a tunic
  const joint = (n) => J[bones.indexOf(B[n])], LEGS = [['skirtHipL', 'thigh_l'], ['skirtKneeL', 'calf_l'], ['skirtHipR', 'thigh_r'], ['skirtKneeR', 'calf_r']], SM = new THREE.Matrix4(), SI = new THREE.Matrix4(), dress = (u, [top, low]) => { u.skirtTop = new THREE.Vector3(top, low, 0); u.hemMotion = new THREE.Vector3(); u.hemVelocity = new THREE.Vector3(); for (const n of ['skirtUp', 'skirtX', 'skirtMid', ...LEGS.map((l) => l[0])]) u[n] = new THREE.Vector3(); for (const [n, b] of LEGS) u[`${n}0`] = joint(b).clone(); u.skirtMid0 = joint('thigh_l').clone().add(joint('thigh_r')).multiplyScalar(0.5).setY(top); for (const q of ['l', 'r']) { for (const n of ['X', 'Y', 'Z', 'O', 'Elbow', 'Hand']) u[`sleeve${n}${q}`] = new THREE.Vector3(); u[`sleeveFrom${q}`] = joint(`upperarm_${q}`).clone(); u[`sleeveTo${q}`] = joint(`lowerarm_${q}`).clone(); } };
  // The portion lifted by each knee settles after the leg has passed.
  // Keep the delayed displacement separate from live collision geometry.
  const trailHem = (u, dt, pace, cut) => {
    const hem = u.hemMotion, speed = u.hemVelocity;
    if (cut) { hem.set(0,0,0); speed.set(0,0,0); return; }
    const travel = THREE.MathUtils.smoothstep(pace, .12, 1.45);
    const left = u.skirtKneeL.z-u.skirtHipL.z;
    const right = u.skirtKneeR.z-u.skirtHipR.z;
    // Critically damped response in metres, independent of render rate.
    const follow = (key,target,w) => {
      const offset = hem[key]-target, impulse = speed[key]+w*offset;
      const loss = Math.exp(-w*dt);
      hem[key] = target + (offset+impulse*dt)*loss;
      speed[key] = (speed[key]-w*impulse*dt)*loss;
    };
    follow('x', clamp1(left,.28)*travel, 19);
    follow('y', clamp1(right,.28)*travel, 19);
    follow('z', travel, 12);
  };
  const skirt = (u) => { SI.copy(root.matrixWorld).invert(); for (const [n, b] of LEGS) { B[b].updateWorldMatrix(true, false); u[n].setFromMatrixPosition(B[b].matrixWorld).applyMatrix4(SI); } const i = bones.indexOf(B.pelvis); SM.multiplyMatrices(B.pelvis.matrixWorld, sk.boneInverses[i]).premultiply(SI); u.skirtX.setFromMatrixColumn(SM, 0); u.skirtUp.setFromMatrixColumn(SM, 1); u.skirtMid.copy(u.skirtMid0).applyMatrix4(SM);
    for (const q of ['l', 'r']) { const b = B[`upperarm_${q}`]; b.updateWorldMatrix(true, false); SM.multiplyMatrices(b.matrixWorld, sk.boneInverses[bones.indexOf(b)]).premultiply(SI); ['X', 'Y', 'Z', 'O'].forEach((n, c) => u[`sleeve${n}${q}`].setFromMatrixColumn(SM, c)); if (u.sleeveElbowl) { const f = B[`lowerarm_${q}`], h = B[`hand_${q}`]; h.updateWorldMatrix(true, false); const E = u[`sleeveElbow${q}`].setFromMatrixPosition(f.matrixWorld).applyMatrix4(SI), T = u[`sleeveHand${q}`].setFromMatrixPosition(h.matrixWorld).applyMatrix4(SI); T.addScaledVector(V1.subVectors(T, E), 0.45); } } };
  const flex = S.muscleIndex == null ? null : driveMuscles(B,body.morphTargetInfluences,S.muscleIndex,name==='ret');
  const face = {}, hang = [], lags = { cloth: new Lag(8.5, 0.22, 0.085), hair: new Lag(15, 0.115, 0.031), net: new Lag(5.5, 0.16, 0.3) }; let wait = 0, yawLag = 0, yawV = 0, yaw0 = null, clock = 0; const g = { root, whole: S.skin,
    sway(dt, held, wind = 0, pace = 0) { // after the bones are placed. held: the thing the net hangs from
      if (flex && root.visible && !g.isFar) flex(dt);
      if (g.loin) { g.loin.wind = wind; if (!root.visible) g.loin.on = false; else if (!g.isFar) { g.loin.step(dt + wait); wait = 0; } else if ((wait += dt) > 0.03) { g.loin.step(wait); wait = 0; } else g.loin.carry(); }
      mouthDetail();
      if (curl) {
        if (!root.visible || !hair.visible || !dt) {
          curl.on = false;
          hair.userData.sway.setScalar(0);
        } else {
          B.head.updateWorldMatrix(true,false);
          curl.step(V.set(0,.162,.094).applyMatrix4(B.head.matrixWorld),dt);
          const motion = hair.userData.sway.copy(curl.off);
          motion.x += clamp1(wind*.003,.003);
          motion.applyQuaternion(B.head.getWorldQuaternion(Q).invert());
        }
      }
      if (!hang.length || !root.visible) { yaw0 = null; return; }
      clock += dt * 9;
      root.updateWorldMatrix(true, false);
      const yaw = Math.atan2(root.matrixWorld.elements[8], root.matrixWorld.elements[0]);
      const change = yaw - (yaw0 ?? yaw), start = yaw0 === null;
      yaw0 = yaw;
      const turn = change - Math.round(change / (2 * Math.PI)) * 2 * Math.PI;
      // Reset on a pose cut. A turn in place carries the folds even
      // when the pelvis itself has travelled very little.
      const cut = start || !dt || Math.abs(turn)>.8;
      if (cut) yawLag = yawV = 0;
      else {
        yawLag -= turn;
        yawV += (-60 * yawLag - 7 * yawV) * dt;
        yawLag = clamp1(yawLag + yawV * dt, .5);
      }
      for (const k in lags) { if (!hang.some((h) => h.kind === k)) continue; const b = k === 'cloth' ? B.pelvis : k === 'hair' ? B.head : held; if (!b) continue; b.updateWorldMatrix(true, false);
        // Follow the mount at the crown rather than the neck joint. A nod
        // or a turn alone should carry the crest even with both feet planted.
        if (k === 'hair') V.set(0,.235,-.045).applyMatrix4(b.matrixWorld);
        else V.setFromMatrixPosition(b.matrixWorld);
        lags[k].step(V, dt); if (k === 'cloth') g.hip = root.worldToLocal(V.clone()); }
      for (const h of hang) { const u = h.m.userData, o = u.sway.copy(lags[h.kind].off);
        if (wind) o.x += wind * (h.kind === 'hair' ? .027 : .016);
        if (h.kind === 'cloth') { o.applyQuaternion(root.getWorldQuaternion(Q).invert()); u.swayAt.set(g.hip.x, g.hip.z); u.swayTurn = yawLag * .24; u.inhale = g.air ?? 0; if (u.skirtTop) {
          skirt(u);
          trailHem(u,dt,pace,cut);
        } } else { const p = h.m.parent; p.updateWorldMatrix(true, false); o.applyQuaternion(p.getWorldQuaternion(Q).invert()).divide(p.scale); } u.swayClock = clock; } }, bones, B, body, eye, lash, mouth, hair, joints: J, H, skeleton: sk, kit: null, set: mat.userData.set, rest: J.map((p) => ({ p: p.toArray(), q: [0, 0, 0, 1] })),
    face(q) {
      // The entrance can lift the helmet between changes of detail.
      mouthDetail();
      for (const k in q) {
        const amount = k === 'blink' ? (q.blink-LID)/(1-LID) : q[k];
        face[k] = amount;
        const i = H.morphs.indexOf(k);
        if (i>=0) body.morphTargetInfluences[i] = mouth.morphTargetInfluences[i] = amount;
        if (k === 'squint') lash.morphTargetInfluences[2] = amount;
        if (k === 'blink') {
          lash.morphTargetInfluences[0] = amount;
          body.morphTargetInfluences[S.arcIndex] = lash.morphTargetInfluences[1] = 4*amount*(1-amount);
          // As he closes his eyes, take the crown of the cornea under
          // the upper lid. The iris is already covered at full closure.
          for (const m of eye) {
            m.userData.socket.z = amount;
            m.scale.setScalar((H.eyeScale ?? 1)*(1-.046*amount*amount));
          }
        }
      }
      mouth.userData.opening = (face.shout ?? 0)+.83*(face.snarl ?? 0);
    },
    look(yaw, pitch, convergence = .014) {
      // Centre the visual axis just above the physical axis of the globe.
      pitch -= .041;
      for (const m of eye) {
        const a = yaw + (m === eye[0] ? -convergence : convergence);
        m.parent.rotation.set(pitch,a,0,'YXZ');
        m.userData.socket.set(pitch,a,face.blink ?? 0);
      }
    },
    twist(held = NOTHING) { if (g.legs) shins.part(g.legs); if (!g.isFar) g.clear?.part(held); for (const t of tw) { twistOf(t.from.quaternion, t.ax, Q); if (t.away) Q.conjugate(); t.b.quaternion.copy(NONE).slerp(Q, t.f); } for (const a of arms) a.turn(); g.galerus?.sit(); }, arms, shins, legs: 0, // legs: how near the middles of his shins may come, metres
    show(v) { for (const m of [body, mouth, lash, hair, ...eye]) m.visible = v; },
    async wear(kind, only) { const [K, far] = await Promise.all([loadKit(kind, base, '', S), loadKit(kind, base, '_lod', S)]), pairs = (g.pairs ??= []), lot = {}; far.root.traverse((m) => { if (m.isMesh) lot[`${m.parent.name} ${m.name}`] = m; }); for (const m of far.soft) lot[`${m.parent.name} ${m.name}`] = m; /* A piece that hangs straight on its bone has no place of its own. The coarse helmet kept the place it has in the file and stood 1.6 m over the head from 9 m on. */ const pair = (m, key) => { const f = lot[key]; if (f) pairs.push({ m, near: { g: m.geometry, p: m.parent.position.clone(), s: m.parent.scale.clone() }, far: { g: f.geometry, p: f.parent.parent === far.root ? m.parent.position.clone() : f.parent.position, s: f.parent.scale }, soft: m.isSkinnedMesh }); }; for (const o of K.soft) { const m = new THREE.SkinnedMesh(o.geometry, o.material), s = new THREE.Skeleton(o.skeleton.bones.map((b) => { if (!B[b.name]) throw new Error(`${kind}: no bone ${b.name}`); return B[b.name]; }), o.skeleton.boneInverses); if (o.userData.net) { const c = (g.loin = new Loincloth(o.userData.net, root, B, J, bones, S.skin, { o })); s.bones.push(...c.bones); s.boneInverses = [...s.boneInverses, ...o.userData.hang]; s.init(); } m.name = 'kit soft'; root.add(m); m.bind(s, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; pair(m, `${o.parent.name} ${o.name}`); } const nodes = {}; for (const o of root.children) if (o.name === 'kit soft' && o.material === K.materials.cloth) hang.push({ m: o, kind: 'cloth', dress: K.soft.find((q) => q.geometry === o.geometry)?.userData.skirt }); for (const r of K.rigid) { if (only && r.name !== only) continue; const c = r.clone(); c.position.set(0, 0, 0); (B[c.userData.bone] ?? root).add(c); nodes[c.name] = c; c.traverse((x) => { if (x !== c && x.name) nodes[x.name] ??= x; if (x.isMesh) { pair(x, `${x.parent.name} ${x.name}`); if (x.material === K.materials.hair || x.material === K.materials.net) hang.push({ m: x, kind: x.material === K.materials.net ? 'net' : 'hair' }); } }); } for (const h of hang) Object.assign(h.m.userData, { sway: new THREE.Vector3(), swayAt: new THREE.Vector2(...(h.m.userData.net ?? [0, 0])), swayTurn: 0, inhale: 0, swayClock: Math.random() * 6 }); for (const h of hang) if (h.dress && !h.m.userData.skirtTop) { dress(h.m.userData, h.dress); skirt(h.m.userData); } const [near1, far1] = [[S.skin, ''], [S.far, ' far']].map(([q, f]) => { const id = `${head} ${kind}${f}`, g = uncovered(q, H, K.cover, id); if (!nodes.breast) return g; if (!behindOf.has(id)) behindOf.set(id, behind(g, bones.indexOf(B.spine_03), plateOf(K, J[bones.indexOf(B.spine_03)]), H.bones)); return behindOf.get(id); }); if (!only) { innerFold(root,sk,S.skin,H,K.cover,kind); body.geometry = near1; const get = (k) => (k === 'index' ? near1.index.array : H.get(k)); g.H = Object.assign(Object.create(H), { get }); /* the view from inside his head cuts the skin anew: it must leave out the same parts, or the arm shows through its guard */ } let isFar = false, small = false; g.detail = (d) => { headDetail(d); const c = small ? d > 11.5 : d > 13; if (c !== small) { small = c; body.geometry = c ? far1 : near1; } const f = isFar ? d > 7.5 : d > 9; if (f === isFar) return; isFar = g.isFar = f; hair.visible = !f && !g.kit?.helmet; for (const q of pairs) { const t = f ? q.far : q.near; q.m.geometry = t.g; if (!q.soft) { q.m.parent.position.copy(t.p); q.m.parent.scale.copy(t.s); } } }; g.kit = Object.assign(nodes, { ...g.kit, ...nodes }); if (nodes.galerus) g.galerus = new Galerus(nodes.galerus, B, J, K.soft.map((o) => ({ g: o.geometry, names: o.skeleton.bones.map((b) => b.name) })), { g: near1, names: bones.map((b) => b.name) }); if (nodes.helmet) { hair.visible = false; mouthDetail(); } const guards = K.soft.filter((o) => /^greave_/.test(o.parent.name)).length; if (!only) { const on = (l, q) => K.cover?.some((c) => c[0] === l && c[1] === q), pad = (q) => (K.soft.some((o) => o.parent.name === `greave_${q}`) ? 0.024 : on('leg', q) && K.cover.find((c) => c[0] === 'leg' && c[1] === q)[2] < 0.3 ? 0.01 : 0); g.clear = new Arms(B, J, H.bones, S.skin, { l: on('arm', 'l') ? 0.006 : 0, r: on('arm', 'r') ? 0.006 : 0 }, { l: pad('l'), r: pad('r') }); } if (!only && !TUNIC.has(kind)) g.legs = guards > 1 ? 0.165 : guards ? 0.155 : 0.14; return nodes; } };
  if (calm) g.inhale = amount => { g.air = amount; };
  else if (body.morphTargetInfluences.length>H.morphs.length) {
    g.inhale = amount => { body.morphTargetInfluences[H.morphs.length] = g.kit?.breast ? 0 : amount; };
  }
  g.face({ blink: LID }); return g;
}
// Cloth, horsehair and net lag behind the man: each mesh carries its own lag (userData.sway, metres at the free end), worked out in g.sway(dt) of makeBody.
const lag = () => userData('sway', 'vec3');
const SWAY = {
  // The skirt of a tunic. Turned with the thighs, its folds bent sideways and it blew up like a balloon. Here it hangs plumb from the girdle, whatever the hips do, and only where a thigh
  // stands further out than in the pose it was draped in is it pushed out by so much; where the thigh has gone, it falls in a little. q: a point as it was draped, p: the same point turned with the hips.
  skirt: () => Fn(() => {
    const s = attribute('sway', 'float'), U = (n) => userData(n, 'vec3'), up = U('skirtUp'), X = U('skirtX'), Z = X.cross(up), top = U('skirtTop'), mid = U('skirtMid'), mid0 = U('skirtMid0'), v = lag();
    const reach = (o, y, d, H, K) => { const w = K.sub(H), t = H.y.sub(y).div(w.y.negate().max(0.06)).clamp(0, 1.08), c = H.add(w.mul(t)).xz.sub(o), R = mix(float(0.125), float(0.062), t), a = w.xz.div(w.y.negate().max(w.length().mul(0.42))); return c.dot(d).add(R.mul(a.dot(d).pow(2).add(1).sqrt())); };
    const hull = (o, y, d, n) => { const far = (e) => reach(o, y, e, U(`skirtHipL${n}`), U(`skirtKneeL${n}`)).max(reach(o, y, e, U(`skirtHipR${n}`), U(`skirtKneeR${n}`))), c = 0.82, z = 0.572; return far(d).min(far(vec2(d.x.mul(c).sub(d.y.mul(z)), d.x.mul(z).add(d.y.mul(c)))).div(c)).min(far(vec2(d.x.mul(c).add(d.y.mul(z)), d.y.mul(c).sub(d.x.mul(z)))).div(c)); };
    const turn = userData('swayTurn','float'), hem = U('hemMotion');
    const hang = (q, p) => {
      const arm = p.sub(mid);
      const drag = vec3(arm.z,0,arm.x.negate()).mul(turn);
      const deep = top.x.sub(q.y).max(0), on = smoothstep(0, 0.07, deep), w = deep.div(top.y);
      // A knee tugs its own side of the cloth. Fabric pulled forward
      // loses some vertical reach, while the seam at the belt stays put.
      const side = smoothstep(-.105,.105,q.x.sub(mid0.x));
      const pull = mix(hem.y,hem.x,side);
      const front = smoothstep(-.085,.085,q.z.sub(mid0.z));
      const lift = pull.mul(front.mul(2).sub(1)).max(0);
      const fold = vec3(hem.x.sub(hem.y).mul(.042),
        lift.mul(.19),pull.mul(.29).sub(hem.z.mul(.012)));
      const h = p.add(up.sub(vec3(0, 1, 0)).mul(deep)).add(vec3(v.x, v.y.mul(0.5), v.z).add(drag).add(fold.mul(w)).mul(w.mul(w.mul(0.6).add(0.4)))).toVar(), r0 = q.xz.sub(mid0.xz), d0 = r0.div(r0.length().max(0.02)), r = h.xz.sub(mid.xz).toVar(), l = r.length().max(0.02).toVar(), d = r.div(l).toVar();
      const slack = r0.length().sub(hull(mid0.xz, q.y, d0, 0)), now = hull(mid.xz, h.y, d, '').toVar(), free = l.sub(l.sub(now).sub(0.035).max(0).mul(0.33)), near = now.add(slack.mul(0.6).clamp(0.004, 0.04)), e = free.sub(near), l2 = near.add(e.add(e.mul(e).add(0.0002).sqrt()).mul(0.5)), k = mix(l, l2, on); return vec3(mid.x.add(d.x.mul(k)), h.y, mid.z.add(d.y.mul(k))); };
    // The sleeve is half the chest's and half the arm's, so a raised arm came through it. What would lie inside the upper arm is put on it, on the side of the arm where it was draped. Only cloth that hung near the arm: the elbow at his waist pushed the pouch in under the belt.
    const p = positionLocal.toVar(), q = positionGeometry, n = normalLocal.normalize().toVar(), arm = (e) => { const V3 = (k) => U(`sleeve${k}${e}`), F = V3('From'), w = V3('To').sub(F), ww = w.dot(w), turn = (d) => V3('X').mul(d.x).add(V3('Y').mul(d.y)).add(V3('Z').mul(d.z)), t0 = q.sub(F).dot(w).div(ww).clamp(0, 1.2), r0 = q.sub(F.add(w.mul(t0))), H = turn(F).add(V3('O')), W = turn(w), side = turn(r0.div(r0.length().max(0.01))).toVar(), near = () => { const t = p.sub(H).dot(W).div(ww).clamp(0, 1.2).toVar(), c = H.add(W.mul(t)).toVar(); return [c, p.sub(c).toVar(), mix(float(0.035), float(0.071), smoothstep(0, 0.3, t)).min(r0.length().add(0.002)).toVar()]; };
      { const [c, r, need] = near(), l = r.length().toVar(), deep = need.sub(l).max(0).mul(smoothstep(0.22, 0.15, r0.length())).toVar(), d = r.add(side.mul(deep.mul(3))).normalize().toVar(); p.assign(mix(p, c.add(d.mul(l.add(deep))), step(0.0001, deep))); n.assign(mix(n, d, smoothstep(0, 0.03, deep).mul(0.8)).normalize());
        // As the elbow rises the sleeve is pulled taut around the upper
        // arm. Blend out the hanging folds only along that part of the tube.
        const raised = smoothstep(-.35,.3,W.y.div(ww.sqrt().max(.01)));
        const sleeve = smoothstep(.08,.38,t0).mul(smoothstep(.165,.095,r0.length()));
        const taut = raised.mul(sleeve).mul(smoothstep(.15,.65,n.dot(d))).mul(.68);
        n.assign(mix(n,d,taut).normalize());
      }
    };
    // The tunic rises with the ribs. Stop at the collar and side seams.
    const rib = smoothstep(.08,.22,q.y.sub(top.x)).mul(smoothstep(.42,.28,q.y.sub(top.x)))
      .mul(smoothstep(.19,.095,q.x.abs())).mul(smoothstep(.025,.12,q.z));
    p.addAssign(n.mul(rib.mul(userData('inhale','float')).mul(.008)));
    If(s.lessThan(0.0001), () => { arm('l'); arm('r'); });
    // The pouch over the girdle is wide, and a forearm that hangs at his side or lies before his belly sank into it. Where the forearm is, the cloth lies between it and the body. From the elbow to the finger tips.
    const give = (o, e) => { const E = U(`sleeveElbow${e}`), w = U(`sleeveHand${e}`).sub(E), F = U(`sleeveFrom${e}`), W = U(`sleeveTo${e}`).sub(F), far = q.sub(F.add(W.mul(q.sub(F).dot(W).div(W.dot(W)).clamp(0, 1)))).length(), t = o.sub(E).dot(w).div(w.dot(w)).clamp(0, 1), c = E.add(w.mul(t)).toVar(), A = mid.add(up.mul(o.sub(mid).dot(up))), out = c.sub(A).toVar(); out.subAssign(up.mul(out.dot(up))); const l = out.length().max(0.02).toVar(), d = out.div(l).toVar(), a = o.sub(A).dot(d).toVar(), side = o.sub(c).sub(d.mul(o.sub(c).dot(d))).length(), body = d.dot(X).abs().mul(0.035).add(0.165);
      const to = l.sub(mix(float(0.052), float(0.03), t)).max(body), k = smoothstep(0.12, 0.055, side).mul(smoothstep(0.1, 0.16, far)); return o.sub(d.mul(a.sub(to).max(0).mul(k))); };
    const a = n.cross(vec3(0, 1, 0.001)).normalize().mul(0.006).toVar(), b = n.cross(a).toVar(), rest = (e) => vec3(e.dot(X), e.dot(up), e.dot(Z)), o = hang(q, p).toVar(), n2 = hang(q.add(rest(a)), p.add(a)).sub(o).cross(hang(q.add(rest(b)), p.add(b)).sub(o)).normalize(), on = step(0.0001, s);
    normalLocal.assign(mix(n, n2, on)); const z = mix(p, o, on).toVar(); z.assign(give(z, 'l')); return give(z, 'r');
  })(),
  hair: () => { const t = uv().y.oneMinus(); return positionLocal.add(lag().mul(t.mul(t.mul(0.7).add(0.3)))); },
  net: () => { const t = positionLocal.y.mul(userData('swayAt', 'vec2').y).add(userData('swayAt', 'vec2').x).clamp(0, 1); return positionLocal.add(lag().mul(t.mul(t))).add(vec3(lag().length().mul(0.12).mul(t).mul(positionLocal.y.mul(userData('swayAt', 'vec2').y).mul(9).add(userData('swayClock', 'float')).sin()), 0, 0)); },
};
// The thrown net (net.js): the same knotted cord, uv in metres, 4 meshes to a picture.
export async function netMaterials(base = 'assets/hero/', mesh = 0.07) { // mesh: S  side of one mesh of the net, metres
  const [c, n] = await Promise.all([picture(`${base}kit_net_c.webp`, true, true), picture(`${base}kit_net_n.webp`, false, true)]); for (const t of [c, n]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const cord = new THREE.MeshStandardNodeMaterial(), col = attribute('color', 'vec3'); cord.colorNode = col; cord.roughness = 0.75; const net = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), at = uv().mul(0.25 / mesh), t = texture(c, at), worn = mix(color(0x9c8258), t.rgb, smoothstep(0.6, 0.95, t.a)).mul(vec3(0.42, 0.38, 0.34)); // between the cords the picture is black. Tanned dark, so that it shows on the sand: S
  net.normalNode = normalMap(texture(n, at), vec2(1, -1)); net.opacityNode = t.a.mul(mix(1.3, 2.6, smoothstep(3, 14, positionView.z.negate()))).clamp(0, 1); net.alphaTest = .38; net.alphaToCoverage = true; net.maskShadowNode = texture(c, at).level(0).a.greaterThan(0.5); // far away it is a haze, not a cloth
  return { net: inPlace(net, worn, { rough: float(0.75), shine: 0.4 }), cord: inPlace(cord, col, { rough: float(0.7), shine: 0.4 }) };
}
const WORN = { from: 16, to: 88, spread: 1.31, smooth: .055, patch: .24 }; // S  1/m  bend at which metal begins to be rubbed bright, and where it is bare; how much wider than in the pictures the roughness spreads, how much smoother all of it is, and what the patches add
const IRON = [5.58, .63];                   // S  polished iron against its picture: so much lighter, so much smoother
function kitMaterial(c, n, m, repeat, sway, sheer, board, shieldKind, armourKind, helmetKind) { // board: the wooden back of a shield. sheer: thin linen, through which light comes where one looks along it
  const at = repeat ? uv().mul(vec2(...repeat)) : uv(), k = m ? new THREE.MeshStandardNodeMaterial() : new THREE.MeshPhysicalNodeMaterial({ alphaTest: 0.12, alphaToCoverage: true, side: THREE.DoubleSide }), t = texture(c, at); if (sway) k.positionNode = SWAY[sway](); k.colorNode = t.rgb; k.normalNode = normalMap(texture(n, at), vec2(1, -1)); if (!m) { { const a = sway === 'net' ? texture(c, at).bias(-1).a.mul(1.3) : t.a, w = a.fwidth().max(0.12); k.opacityNode = a.sub(0.35).div(w).add(0.5).clamp(0, 1); } // the edge is one pixel wide and shared out over its samples; // far away the cords would thin out to nothing
     k.roughness = 0.5; k.specularIntensity = 0.25; return inPlace(k, t.rgb, { rough: float(0.5), shine: 0.3 }); }
  const q = texture(m, at);
  let ro = q.g, col = t.rgb, iron = float(0);
  if (sheer) {
    const weave = texture(tile('linen'), at.mul(23));
    k.normalNode = rough3(texture(n,at).rgb, weave, float(.48));
    const thread = weave.a.sub(.5).mul(.52).add(1);
    // The atlas bakes in the folds of a hanging sleeve. Keep the
    // weave, but let the moving surface supply most of the deep shade.
    const crease = q.r.oneMinus().mul(.13);
    col = col.mul(thread).mul(vec3(1,.95,.89)).mul(vec3(.68,.87,1).mul(crease).oneMinus());
  } else {
    const d = board ? texture(tile('wood'), at.mul(vec2(5, 12))) : texture(tile('metal'), at.mul(9));
    const warm = t.r.sub(t.b).div(t.r.max(.02)), metal = smoothstep(.5,.9,q.b);
    const g = board ? smoothstep(.5,.2,q.b).mul(.75) : metal.mul(smoothstep(.2,.45,warm));
    ro = clamp(q.g.add(d.b.sub(.5).mul(g).mul(.5)),.08,1);
    col = col.mul(d.a.sub(.5).mul(-.9).mul(g).add(1));
    k.normalNode = rough3(texture(n,at).rgb,d,g.mul(.9));
    if (!board) {
      // Iron stays clear of scratches. In bronze recesses old oxide is
      // rough and brown, cooler where it collects under ornament.
      iron = metal.mul(smoothstep(.32,.14,warm));
      const patch = mx_noise_float(vec3(at.mul(39),.72));
      const oxide = smoothstep(.02,.72,q.r.oneMinus().add(patch.mul(.31)).add(q.g.mul(.32))).mul(g);
      const old = mix(vec3(.73,.58,.47),vec3(.21,.35,.47),oxide);
      col = col.mul(mix(vec3(1),old,oxide)).mul(mix(vec3(1),vec3(1,.88,.79),g));
      col = mix(col,t.rgb.mul(IRON[0]).min(.64).mul(vec3(.97,1,1.04)),iron);
      ro = ro.mul(iron.mul(IRON[1]-1).add(1)).add(oxide.mul(.16)).clamp(.08,1);
    }
  }
  if (helmetKind) {
    const cloth=texture(tile('linen'),at.mul(48));
    const pad=attribute('chasing','vec3').x;
    k.normalNode=mix(k.normalNode,rough3(texture(n,at).rgb,cloth,float(.8)),pad).normalize();
    [col,ro]=bronzeFinish(helmetKind,col,ro,q,cloth);
  }
  if (armourKind) {
    const cloth=texture(tile('linen'),at.mul(18));
    [col,ro]=armourSurface(armourKind,col,ro,k,{a:cloth.a,normal:rough3(texture(n,at).rgb,cloth,float(.68))},q.b);
  }
  if (shieldKind) [col,ro] = shieldFinish(shieldKind,board,k,col,ro,q.b);
  k.colorNode = col;
  // dust of the arena on shoes, wraps and the foot of a greave, by the height of each point when he stands
  if (place) { const low = attribute('high', 'float'), n = mx_noise_float(vec3(at.mul(70), 0.5)).mul(0.5).add(0.5),
    // metal is rubbed bright where it stands out and keeps its brown skin in the hollows; how much it bends over a metre comes from the pixels beside. Hands and cloth polish it in patches, so a mirror lies beside a dull place.
    px = positionWorld.dFdx(), py = positionWorld.dFdy(), bend = normalWorld.dFdx().dot(px).add(normalWorld.dFdy().dot(py)).div(px.dot(px).add(py.dot(py)).max(1e-8)).mul(faceDirection), worn = smoothstep(WORN.from, WORN.to, bend).mul(q.b).toVar(), dull = smoothstep(-WORN.from, -WORN.to, bend).mul(q.b).toVar(), patch = smoothstep(0.25, 0.75, n).sub(0.5).mul(q.b).mul(iron.oneMinus()).toVar() /* not on iron: a blade looked like frost */,
    polish = clamp(ro.sub(0.4).mul(q.b.mul(WORN.spread - 1).add(1)).add(0.4).sub(q.b.mul(iron.oneMinus()).mul(WORN.smooth)).add(patch.mul(WORN.patch)).sub(worn.mul(.225)).add(dull.mul(.24)), .135, 1), tone = worn.mul(.55).sub(dull.mul(.49)).add(1), dusty = smoothstep(0.3, 0.0, low.add(n.mul(0.08))).mul(n.mul(0.8).add(0.3)).add(smoothstep(0.05, 0.012, low).mul(0.6)).mul(q.b.mul(-0.45).add(1)).clamp(0, 0.9), c2 = mix(col.mul(tone).min(0.95), vec3(0.355, 0.262, 0.165), dusty), r2 = mix(polish, float(0.95), dusty), b2 = q.b.mul(dusty.oneMinus()), open = sheer ? q.r.mul(.56).add(.44) : q.r; k.aoNode = open; k.roughnessNode = r2; k.metalnessNode = b2; inPlace(k, c2, { rough: r2, metal: b2, open }); if (sheer) k.emissiveNode = k.emissiveNode.mul(normalView.z.abs().oneMinus().pow(2).mul(0.7).add(1)); return k; }
  k.aoNode = q.r; k.roughnessNode = ro; k.metalnessNode = q.b; return inPlace(k, col, { rough: ro, metal: q.b, open: q.r });
}
// A greave that covers the knee is held by the shin. Its upper part leans with the thigh for the most part, as on padding and a strap, so that it
// does not stand off a bent knee like a scoop; it ends a hand below the middle of the thigh and hugs it.
function hinge(node, skeleton) {
  const q = node.name.slice(-2), names = skeleton.bones.map((b) => b.name), at = (n) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[names.indexOf(n)].clone().invert()), knee = at(`calf${q}`), hip = at(`thigh${q}`), up = THREE.MathUtils.smoothstep, v = new THREE.Vector3(), out = [];
  node.updateMatrix(); const list = []; node.traverse((m) => { if (m.isMesh) list.push(m); }); for (const m of list) { const M = new THREE.Matrix4(); for (let p = m; p; p = p === node ? null : p.parent) { p.updateMatrix(); M.premultiply(p.matrix); }
    const g = m.geometry.clone(), P = g.attributes.position, n = P.count, A = new Float32Array(n * 3), J = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).sub(knee); const y = v.y; if (y > 0) { v.y = y - 0.38 * y * up(y, 0, 0.12); v.z -= 0.02 * up(y, 0.03, 0.17) * up(v.z, 0, 0.06); } const w = 0.8 * up(v.y, -0.045, 0.085); v.add(knee).toArray(A, i * 3); J[i * 4 + 1] = 1; W[i * 4] = 1 - w; W[i * 4 + 1] = w; }
    g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); const s = new THREE.SkinnedMesh(g, m.material); s.name = m.name; s.parent = node; s.skeleton = new THREE.Skeleton([`calf${q}`, `thigh${q}`].map((x) => Object.assign(new THREE.Bone(), { name: x })), [knee, hip].map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))); out.push(s); }
  return out;
}
// Skin that lies under padding, bandages and arm guard is not drawn: it could only show through. cover: [arm, leg or sleeve (of a tunic, which is wide: the armpit goes too), side, from, to, slant, direction], metres along the limb from its first joint; slant: so much later the cover begins on the side of the armpit.
const TUNIC = new Set(['referee', 'attendant']), LIMB = { leg: ['thigh', 'calf', 'foot', 'ball'], arm: ['upperarm', 'lowerarm', 'hand'] }, bare = new Map(), EDGE = 0.014;
// The breastplate is stiff and sits on the ribs; the muscle beneath it goes with the arm and came through the bronze. Behind the plate, skin and straps now go with the ribs as the plate does, less and
// less up to 5 cm beyond its rim. g: skin or straps, on: number of the plate's bone there, plate: its points in the frame of g
const behindOf = new Map(), plateOf = (K, at) => { const out = []; K.rigid.find((r) => r.name === 'breast').traverse((m) => { if (!m.isMesh) return; m.updateWorldMatrix(true, false); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) out.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.parent.matrix).add(at)); }); return out; };
function behind(g, on, plate, names) {
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = g.morphTargetsRelative; o.setIndex(g.index); o.userData = g.userData; const P = g.attributes.rest ?? g.attributes.position, n = P.count, J = new Uint16Array(n * 4), W = new Float32Array(n * 4), arm = names.map((b) => /arm|hand/.test(b)), cell = new Map(), key = (x, y) => Math.floor(x / 0.05) * 1000 + Math.floor(y / 0.05), up = THREE.MathUtils.smoothstep; for (const p of plate) { const k = key(p.x, p.y); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); }
  for (let i = 0; i < n; i++) { const w = [0, 1, 2, 3].map((k) => [g.attributes.skinIndex.getComponent(i, k), g.attributes.skinWeight.getComponent(i, k)]), x = P.getX(i), y = P.getY(i), z = P.getZ(i); let d = 1; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const p of cell.get(key(x + a * 0.05, y + b * 0.05)) ?? []) if (Math.abs(p.z - z) < 0.07) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
    if (d < 0.055) { const t = 1 - up(d, 0.012, 0.055); let mine = 0; for (const c of w) if (arm[c[0]]) mine += c[1]; const s = t * (1 - up(mine, 0.3, 0.8)); if (s > 0) { for (const c of w) c[1] *= 1 - s; const at = w.find((c) => c[0] === on) ?? w.reduce((a, c) => (c[1] < a[1] ? c : a)); if (at[0] !== on) { at[0] = on; at[1] = 0; } at[1] += s; const all = w.reduce((a, c) => a + c[1], 0); for (const c of w) c[1] /= all; } } w.forEach((c, k) => { J[i * 4 + k] = c[0]; W[i * 4 + k] = c[1]; }); }
  o.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return o;
}
// The loose outer wrap can lift clear of the upper thigh. Use the same
// skin weights as the covered hip for the close-fitting inner fold so it
// stays between the legs even when the outer hem swings forward.
function innerFold(root, sk, skin, H, cover, kind) {
  const hips=cover?.find(c=>c[0]==='hips');
  if(!hips || !hasArmour(kind))return;
  const [, ,bottom,top]=hips;
  const {rest,normal,skinIndex,skinWeight}=skin.attributes;
  const body=H.bones.map(b=>/^(pelvis|spine|thigh)/.test(b));
  const map=new Int32Array(rest.count).fill(-1), indices=[],pos=[],normals=[],joints=[],weights=[];
  for(let i=0;i<rest.count;i++){
    const x=rest.getX(i), y=rest.getY(i), z=rest.getZ(i);
    if(y<bottom-.048 || y>top+.023 || Math.abs(x)>.245)continue;
    let share=0;
    for(let k=0;k<4;k++)if(body[skinIndex.getComponent(i,k)])share+=skinWeight.getComponent(i,k);
    if(share<.7)continue;
    const inset=.003+.005*THREE.MathUtils.smoothstep(y,top-.058,top);
    map[i]=pos.length/3;
    for(let k=0;k<3;k++){
      const n=normal.getComponent(i,k);
      pos.push(rest.getComponent(i,k)-inset*n);
      normals.push(n);
    }
    for(let k=0;k<4;k++){
      joints.push(skinIndex.getComponent(i,k));weights.push(skinWeight.getComponent(i,k));
    }
  }
  const I=skin.index.array;
  for(let i=0;i<I.length;i+=3){
    const a=map[I[i]],b=map[I[i+1]],c=map[I[i+2]];
    if(Math.min(a,b,c)>=0)indices.push(a,b,c);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
  geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  geo.setIndex(indices);
  const m=new THREE.MeshStandardNodeMaterial({roughness:.96,side:THREE.DoubleSide});
  const p=attribute('position','vec3');
  const weave=texture(tile('linen'),p.xy.mul(15));
  const shadow=mx_noise_float(p.mul(vec3(50,14,30))).mul(.24).add(.78);
  const tint=kind==='thraex'?0x865131:kind==='secutor'?0x907451:0xaf956d;
  m.colorNode=color(tint).mul(shadow).mul(weave.a.sub(.5).add(1));
  const layer=new THREE.SkinnedMesh(geo,inPlace(m,m.colorNode,{rough:float(.96)}));
  layer.name='inner linen';layer.frustumCulled=false;layer.receiveShadow=true;
  root.add(layer);layer.bind(sk,new THREE.Matrix4());
}

function uncovered(g, H, cover, id) {
  if (!cover?.length) return g; if (bare.has(id)) return bare.get(id); const P = g.attributes.rest.array, B = g.attributes.skinIndex, W = g.attributes.skinWeight, n = P.length / 3, hid = new Uint8Array(n), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [limb, q, from, to, ...more] of cover) { if (limb === 'hips') { const own = new Set(H.bones.map((b, i) => (/^(pelvis|spine|thigh)/.test(b) ? i : -1))); for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y < from || y > to) continue; let s = 0; for (let k = 0; k < 4; k++) if (own.has(B.getComponent(i, k))) s += W.getComponent(i, k); if (s > 0.9) hid[i] = 1; } continue; } const flap = limb === 'flap', sleeve = limb === 'sleeve', [slant, ...pit] = flap ? [0, ...more] : more, L = LIMB[flap || sleeve ? 'arm' : limb], own = new Set(H.bones.map((b, i) => (b.endsWith(`_${q}`) && L.some((l) => b.startsWith(l)) ? i : -1))), [a, b, c] = L.map((l) => H.joint[H.bones.indexOf(`${l}_${q}`)]), u = sub(b, a), w = sub(c, b), lu = Math.hypot(...u), lw = Math.hypot(...w);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) if (own.has(B.getComponent(i, k))) s += W.getComponent(i, k); if (s < (slant ? 0.8 : sleeve ? 0.3 : 0.6)) continue; /* what goes with the chest stays: it closes the armpit when he lifts the arm */ const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], t = dot(sub(p, b), w) / lw, at = t > 0 ? lu + t : dot(sub(p, a), u) / lu; if (sleeve && at > .03) { const o = p.map((x, j) => x - (t > 0 ? b[j] + (w[j] / lw) * t : a[j] + (u[j] / lu) * at)), l = Math.hypot(...o) || 1; if (at > .09 && (-o[1] * .6 + o[0] * (q === 'l' ? -.45 : .45) + o[2] * .65) / l > .45) continue; } /* the inner side stays: one looks up the wide sleeve when he lifts his arm */ let low = 0; if (slant && t <= 0) { const o = p.map((x, j) => x - a[j] - (u[j] / lu) * at), c = dot(o, pit) / (Math.hypot(...o) || 1); low = slant * Math.max(0, c) ** 1.5; } if (flap) { const o = p.map((x, j) => x - b[j] - (w[j] / lw) * t); if (at > from - 0.02 && at < to - 0.012 && dot(o, pit) > 0.68 * Math.hypot(...o)) hid[i] = 1; continue; } /* the flap of the arm guard on the back of the hand: when the wrist bent, the skin came through it */ if (at > from + low + (slant ? 1.8 : sleeve ? 0 : 1) * EDGE + 0.35 * low && at < to - (limb === 'arm' ? 0.007 : EDGE)) hid[i] = 1; } }
  const I = g.index.array, O = []; for (let f = 0; f < I.length; f += 3) if (!(hid[I[f]] && hid[I[f + 1]] && hid[I[f + 2]])) O.push(I[f], I[f + 1], I[f + 2]); const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.morphAttributes = g.morphAttributes; o.morphTargetsRelative = true; o.setIndex(new THREE.BufferAttribute(new Uint32Array(O), 1)); o.boundingSphere = g.boundingSphere; bare.set(id, o); return o;
}
// Where the kit is linen, which drinks blood, and not leather or bronze: 128 x 128, 0 to 255. Read while the picture is still in memory. The same rule is in the shader of gore_kit.js
export const LINEN = { light: [0.1, 0.26], metal: [0.25, 0.02], size: 128 };
const linens = new Map(), linen = (key, c, m) => { if (!linens.has(key)) { linens.set(key, linenOf(c, m)); letGo(c); letGo(m); } return linens.get(key); }; // once for each picture: afterwards it is closed
function linenOf(c, m) { try { const N = LINEN.size, read = (t) => { const k = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true }); k.drawImage(t.image, 0, 0, N, N); return k.getImageData(0, 0, N, N).data; }, a = read(c), b = read(m), o = new Uint8Array(N * N), S = THREE.MathUtils.smoothstep, lin = (v) => (v / 255) ** 2.2; for (let i = 0; i < o.length; i++) { const l = (lin(a[i * 4]) + lin(a[i * 4 + 1]) + lin(a[i * 4 + 2])) * 0.33; o[i] = 255 * S(l, ...LINEN.light) * (1 - S(b[i * 4 + 2] / 255, LINEN.metal[1], LINEN.metal[0])); } return o; } catch { return null; } }
// The pieces of a loincloth are found by their place: between belt and thigh, across the middle. They hang in the net of hero_cloth.js
function wrapHips(o, names) {
  const g = o.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index.array, n = P.count, up = new Int32Array(n).map((_, i) => i), f = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, hip = names.indexOf('pelvis'), tl = names.indexOf('thigh_l'), h = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[tl].clone().invert()).y, e = new THREE.Vector3(), box = new Map(), wrap = new Uint8Array(n);
  for (let t = 0; t < I.length; t += 3) { const r = f(I[t]); up[f(I[t + 1])] = r; up[f(I[t + 2])] = r; } for (let i = 0; i < n; i++) { o.applyBoneTransform(i, e.fromBufferAttribute(P, i)); const r = f(i), b = box.get(r) ?? box.set(r, new THREE.Box3()).get(r); b.expandByPoint(e); }
  for (let i = 0; i < n; i++) { const b = box.get(f(i)); if (b.max.y > h + 0.16 || b.min.y > h - 0.05 || b.min.y < h - 0.32 || b.max.y - b.min.y < 0.16 || Math.abs(b.min.x + b.max.x) > 0.09) continue; wrap[i] = 1; J.setXYZW(i, hip, 0, 0, 0); W.setXYZW(i, 1, 0, 0, 0); } o.userData.wrap = wrap;
}
// Front and back of a tunic are two cloths, sewn on shoulder and side. Their edges lay up to 2 mm apart and a dark broken line ran along the shoulder: skin and shade in the gap.
// Points of two edges that face each other become one, in place and hold.
function sew(g) {
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index.array, n = P.count, spot = new Map(), of = new Int32Array(n), all = []; for (let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 2e4)},${Math.round(P.getY(i) * 2e4)},${Math.round(P.getZ(i) * 2e4)}`; if (!spot.has(k)) { spot.set(k, all.length); all.push([]); } of[i] = spot.get(k); all[of[i]].push(i); }
  const m = all.length, edge = new Map(), next = new Map(), key = (a, b) => (a < b ? a * m + b : b * m + a); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(of[I[t + e]], of[I[t + ((e + 1) % 3)]]); edge.set(k, (edge.get(k) ?? 0) + 1); } for (const [k, c] of edge) if (c === 1) for (const [a, b] of [[Math.floor(k / m), k % m], [k % m, Math.floor(k / m)]]) (next.get(a) ?? next.set(a, new Set()).get(a)).add(b);
  const rim = [...next.keys()], at = (q, v) => v.fromBufferAttribute(P, all[q][0]), a = new THREE.Vector3(), b = new THREE.Vector3(), cell = new Map(), C = (v) => [v.x, v.y, v.z].map((x) => Math.floor(x / OPEN)), cloth = new Int32Array(m).map((_, i) => i), part = (i) => { while (cloth[i] !== i) i = cloth[i] = cloth[cloth[i]]; return i; }, up = new Int32Array(m).map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let t = 0; t < I.length; t += 3) { const r = part(of[I[t]]); cloth[part(of[I[t + 1]])] = r; cloth[part(of[I[t + 2]])] = r; } for (const q of rim) { const k = C(at(q, a)).join(); (cell.get(k) ?? cell.set(k, []).get(k)).push(q); }
  for (const q of rim) { const c = C(at(q, a)); let d = OPEN, o = -1; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const e of cell.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) { if (e === q || next.get(q).has(e)) continue; const l = a.distanceTo(at(e, b)); if (l > SEAM && part(e) === part(q)) continue; /* only the other cloth may be farther off, at the corner of the neck */ if (l < d) { d = l; o = e; } } if (o >= 0) up[top(o)] = top(q); }
  const lots = new Map(); for (const q of rim) { const k = top(q); (lots.get(k) ?? lots.set(k, []).get(k)).push(q); } for (const l of lots.values()) { if (l.length < 2) continue; const pts = l.flatMap((q) => all[q]), hold = new Map(); a.set(0, 0, 0); const v = new THREE.Vector3(); for (const q of l) a.add(at(q, v)); a.divideScalar(l.length); for (const i of pts) { for (let k = 0; k < 4; k++) hold.set(J.getComponent(i, k), (hold.get(J.getComponent(i, k)) ?? 0) + W.getComponent(i, k)); }
    const w = [...hold].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = w.reduce((s, x) => s + x[1], 0); while (w.length < 4) w.push([0, 0]); const N = g.attributes.normal, u = new THREE.Vector3(); for (const i of pts) u.add(v.fromBufferAttribute(N, i)); if (u.length() > 0.3 * pts.length) { u.normalize(); for (const i of pts) N.setXYZ(i, u.x, u.y, u.z); } /* else a fold */ for (const i of pts) { P.setXYZ(i, a.x, a.y, a.z); w.forEach(([j, x], k) => { J.setComponent(i, k, j); W.setComponent(i, k, x / sum); }); } }
}
// The underarm folds share the sleeve's weights. When he lifts something
// overhead these folds should unfold from the ribs, not follow the elbow.
// Keep the cuff and shoulder free and fade the side seam into the ribcage.
function underarm(o) {
  const { position:P, skinIndex:J, skinWeight:W } = o.geometry.attributes;
  const names = o.skeleton.bones.map(b => b.name);
  const ribs = names.indexOf('spine_03'), shoulder = names.indexOf('upperarm_l');
  if (ribs < 0 || shoulder < 0) return;
  const pivot = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[shoulder].clone().invert());
  const arm = names.map(name => /^(upperarm|lowerarm|clavicle)/.test(name));
  const point = new THREE.Vector3(), fade = THREE.MathUtils.smoothstep;
  const folds = new Float32Array(P.count);
  for (let i=0; i<P.count; i++) {
    o.applyBoneTransform(i, point.fromBufferAttribute(P,i));
    const across = Math.abs(point.x)-Math.abs(pivot.x);
    const depth = pivot.y-point.y;
    folds[i] = fade(depth,.035,.13)*(1-fade(depth,.31,.43))
      *fade(across,-.12,-.025)*(1-fade(across,.082,.155));
    const hold = .82*fade(depth,.054,.21)*(1-fade(across,-.018,.117));
    if (!hold) continue;
    let transfer=0, anchor=-1, least=0;
    for (let k=0; k<4; k++) {
      const j=J.getComponent(i,k), w=W.getComponent(i,k);
      if (j===ribs) anchor=k;
      if (arm[j]) {
        W.setComponent(i,k,w*(1-hold));
        transfer+=w*hold;
      }
      if (W.getComponent(i,k)<W.getComponent(i,least)) least=k;
    }
    if (!transfer) continue;
    if (anchor<0) {
      // If all four slots are in use, return a small transfer to the
      // dominant torso bone instead of changing the fourth influence.
      for (let k=0; k<4; k++) {
        const j=J.getComponent(i,k);
        if (names[j]?.startsWith('spine') && (anchor<0 || W.getComponent(i,k)>W.getComponent(i,anchor))) anchor=k;
      }
      if (anchor<0) {
        // With four arm weights split the smallest share gradually.
        const old=W.getComponent(i,least);
        if (old>transfer) {
          W.setComponent(i,least,old+transfer);
          continue;
        }
        anchor=least;
        J.setComponent(i,anchor,ribs);
      }
    }
    W.setComponent(i,anchor,W.getComponent(i,anchor)+transfer);
  }
  relaxFolds(o.geometry,folds);
}

// The old drape has deep, narrow pleats exaggerated for the distant
// stands. As they open out below the arm, smooth the shading across the
// cloth by a couple of thread rows. Keep rolled hems and seams separate.
function relaxFolds(g, folds) {
  const N=g.attributes.normal, I=g.index.array;
  const original=new Float32Array(N.count*3);
  const a=new THREE.Vector3(), b=new THREE.Vector3();
  for (let i=0;i<N.count;i++) a.fromBufferAttribute(N,i).toArray(original,3*i);
  let src=original.slice(), dst=new Float32Array(src.length);
  for (let pass=0;pass<4;pass++) {
    dst.fill(0);
    for (let f=0;f<I.length;f+=3) {
      const x=I[f], y=I[f+1], z=I[f+2];
      if (!(folds[x] || folds[y] || folds[z])) continue;
      for (let k=0;k<3;k++) {
        const v=src[3*x+k]+src[3*y+k]+src[3*z+k];
        dst[3*x+k]+=v;
        dst[3*y+k]+=v;
        dst[3*z+k]+=v;
      }
    }
    for (let i=0;i<N.count;i++) {
      if (folds[i]) a.fromArray(dst,3*i).normalize().toArray(dst,3*i);
      else a.fromArray(original,3*i).toArray(dst,3*i);
    }
    const last=src; src=dst; dst=last;
  }
  for (let i=0;i<N.count;i++) if (folds[i]) {
    a.fromArray(original,3*i).lerp(b.fromArray(src,3*i),.76*folds[i]).normalize().toArray(original,3*i);
  }
  g.setAttribute('normal',new THREE.BufferAttribute(original,3));
}
const SEAM = 0.0026, OPEN = 0.013; // S  metres between two edges that are sewn together
// The upper edge of the arm guard was held by arm and breast point by point, each as the skin beneath it: a raised arm crumpled it in the armpit and tore holes. What the arm does not hold there goes with
// the collar bone, as much all the way round, less and less down the arm: the edge stays a ring.
function ringArm(o, names, [, q]) {
  const g = o.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, at = (b) => new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(b)].clone().invert()), a = at(`upperarm_${q}`), u = at(`lowerarm_${q}`).sub(a), len = u.length(), col = names.indexOf(`clavicle_${q}`), arm = new Set(names.map((b, i) => (b.endsWith(`_${q}`) && /^(upperarm|lowerarm|hand)/.test(b) ? i : -1))), e = new THREE.Vector3(); u.divideScalar(len);
  for (let i = 0; i < P.count; i++) { let s = 0; const own = []; for (let k = 0; k < 4; k++) { const j = J.getComponent(i, k), w = W.getComponent(i, k); if (w > 0 && arm.has(j)) { s += w; own.push([j, w]); } } if (s < 0.3) continue; o.applyBoneTransform(i, e.fromBufferAttribute(P, i)).sub(a); const t = e.dot(u); if (t > len * 0.9 || e.addScaledVector(u, -t).length() > 0.12) continue; const c = RING * (1 - THREE.MathUtils.smoothstep(t, 0.04, 0.17)); own.sort((x, y) => y[1] - x[1]); own.length = Math.min(3, own.length); const all = own.reduce((x, y) => x + y[1], 0); own.push([col, c]); for (let k = 0; k < 4; k++) { J.setComponent(i, k, own[k]?.[0] ?? 0); W.setComponent(i, k, own[k] ? (own[k][0] === col ? c : (own[k][1] / all) * (1 - c)) : 0); } }
}
// Arm guard and padding are one layer of cloth with nothing in it, not even skin. Where the skin draws back at a rim one looked through them at the sand: here the cloth near each rim gets an inner side.
const RIM = 0.055; // S  how far in, metres
function lining(o, names, cover) {
  const g = o.geometry, P = g.attributes.position, n = P.count, I = g.index.array, deep = new Uint8Array(n), e = new THREE.Vector3(), at = (b) => new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(b)].clone().invert());
  for (const [limb, q, from, to, slant = 0] of cover) { if (!LIMB[limb]) continue; const [a, b, c] = LIMB[limb].map((l) => at(`${l}_${q}`)), u = b.clone().sub(a), w = c.clone().sub(b), lu = u.length(), lw = w.length(); u.divideScalar(lu); w.divideScalar(lw); for (let i = 0; i < n; i++) { o.applyBoneTransform(i, e.fromBufferAttribute(P, i)); const t = e.clone().sub(b).dot(w), low = t > 0; let s = t; if (low) e.sub(b).addScaledVector(w, -t); else { s = e.sub(a).dot(u) - lu; e.addScaledVector(u, -s - lu); } s += lu; if (e.length() < 0.125 && ((s > from - 0.02 && s < from + slant + RIM) || (limb === 'leg' && s > to - RIM && s < to + 0.02))) deep[i] = 1; } }
  const to = new Int32Array(n).fill(-1), list = [], F = []; for (let f = 0; f < I.length; f += 3) { if (!(deep[I[f]] && deep[I[f + 1]] && deep[I[f + 2]])) continue; for (const k of [0, 2, 1]) { const i = I[f + k]; if (to[i] < 0) { to[i] = n + list.length; list.push(i); } F.push(to[i]); } } if (!F.length) return;
  const h = new THREE.BufferGeometry(); for (const [name, A] of Object.entries(g.attributes)) { const k = A.itemSize, B = new (name === 'skinIndex' ? Uint16Array : Float32Array)((n + list.length) * k); for (let i = 0; i < n + list.length; i++) for (let c = 0; c < k; c++) B[i * k + c] = A.getComponent(i < n ? i : list[i - n], c) * (i >= n && name === 'normal' ? -1 : 1); h.setAttribute(name, new THREE.BufferAttribute(B, k)); } const all = new Uint32Array(I.length + F.length); all.set(I); all.set(F, I.length); h.setIndex(new THREE.BufferAttribute(all, 1)); o.geometry = h;
}
const RING = 0.2; // S  what the collar bone holds of that edge
const kits = new Map();
// worn: the body it is laid on. The first one of a kind counts, they all have the same.
export function loadKit(kind, base = 'assets/hero/', lod = '', worn = null) { const id = kind + lod; if (!kits.has(id)) kits.set(id, (async () => {
  const f = `kit_${kind}${lod}`, j = (await (kits.json ??= getFile(`${base}kit.json`).then((r) => r.json()))).files[f], M = {}; for (const [k, s] of Object.entries(j.materials)) { const [c, n, m] = await Promise.all([picture(`${base}${s.map}_c.webp`, true, !!s.repeat, k === 'worn' && !s.alpha), picture(`${base}${s.map}_n.webp`, false, !!s.repeat), s.alpha ? null : picture(`${base}${s.map}_m.webp`, false, false, k === 'worn')]); if (s.repeat) for (const t of [c, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...s.repeat); } M[k] = kitMaterial(c, n, m, s.repeat, s.alpha ? (k === 'net' ? 'net' : 'hair') : '', false, k === 'board', (k === 'board' || k === 'arms') && ['murmillo','secutor','provocator','hoplomachus','thraex'].includes(kind) ? kind : null, k==='worn' && hasArmour(kind) ? kind : null, k==='helmet' && hasArmour(kind) ? kind : null); if (m) Object.assign(M[k].userData, { kit: k, map: c, pack: m, drinks: k === 'worn' ? linen(s.map, c, m) : null }); /* for the blood on it: src/gore_kit.js */ if (kind === 'musician') M[k].side = THREE.DoubleSide; if (k === 'worn') { if (TUNIC.has(kind)) { M.cloth = kitMaterial(c, n, m, s.repeat, 'skirt', true); Object.assign(M.cloth.userData, M[k].userData); M.cloth.side = THREE.DoubleSide; } } }
  const root = await loadGlb(THREE, `${base}${f}.glb.z`, (n) => M[n]), soft = [], rigid = []; root.traverse((o) => { if (o.isSkinnedMesh) soft.push(o); if (o.isMesh && !o.isSkinnedMesh && o.material === M.net) { const b = o.geometry.boundingBox ?? (o.geometry.computeBoundingBox(), o.geometry.boundingBox), h = b.max.y - b.min.y; o.userData.net = [b.max.y / h, -1 / h]; } });
  cinch(root,kind);
  finishKit(THREE, root, kind, kitMaterial, !!lod);
  fitHelmet(root,kind,!!lod,inPlace);
  dressShield(root,kind,!!lod,inPlace);
  root.updateMatrixWorld(true); { const e = new THREE.Vector3(); root.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, h = new Float32Array(P.count); for (let i = 0; i < h.length; i++) { e.fromBufferAttribute(P, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, e); else e.applyMatrix4(o.matrixWorld); h[i] = e.y; } o.geometry.setAttribute('high', new THREE.BufferAttribute(h, 1)); }); }
  for (const o of soft) { const I = o.skeleton.boneInverses, g = o.geometry, w8 = g.attributes.skinWeight; g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(w8.count * 4).map((_, i) => w8.getComponent(i >> 2, i & 3)), 4)); /* in steps of 1/255 the shares would no longer add up to one */ evenForearm(o.skeleton.bones.map((b) => b.name), (i) => new THREE.Vector3().setFromMatrixPosition(I[i].clone().invert()), g.attributes.position.count, (p, i) => o.applyBoneTransform(i, p.fromBufferAttribute(g.attributes.position, i)), g.attributes.skinIndex, g.attributes.skinWeight); }
  if (TUNIC.has(kind)) for (const o of soft) if (o.name === 'worn') { sew(o.geometry); underarm(o); }
  for (const o of soft) if (o.name === 'worn') { // what hangs free: held by the hips and the thighs alone, more the lower it hangs
    const g = o.geometry, names = o.skeleton.bones.map((b) => b.name), hip = names.indexOf('pelvis'), ok = new Set(['pelvis', 'thigh_l', 'thigh_r'].map((x) => names.indexOf(x))), J = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, n = P.count, s = new Float32Array(n), e = new THREE.Vector3(), at = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[hip].clone().invert()).y, y = new Float32Array(n); let low = 0, any = false; if (!TUNIC.has(kind)) wrapHips(o, names);
    for (let i = 0; i < n; i++) { let hold = 0, all = 0; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k), j = J.getComponent(i, k); if (ok.has(j)) all += w; if (j === hip) hold += w; } if (all < 0.98 || (o.userData.wrap ? !o.userData.wrap[i] : hold < 0.97)) continue; e.fromBufferAttribute(P, i); o.applyBoneTransform(i, e); y[i] = at + 0.05 - e.y; if (y[i] > 0) { s[i] = 1; low = Math.max(low, y[i]); any = true; } }
    if (any) { for (let i = 0; i < n; i++) s[i] = s[i] ? Math.max(0.001, Math.min(1, y[i] / Math.max(low, 0.2))) : 0; g.setAttribute('sway', new THREE.BufferAttribute(s, 1)); if (M.cloth) { o.userData.skirt = [at + 0.05, low]; o.material = M.cloth; } } }
 const cover = (await kits.json).types[kind]?.cover;
 const arm = cover?.find(c => c[0] === 'arm');
 if (arm) {
   const sleeves = soft.filter(o => o.name === 'worn');
   for (const o of sleeves) ringArm(o, o.skeleton.bones.map(b => b.name), arm);
   if (worn && hasArmour(kind)) layOnArm(sleeves, worn.skin, worn.H.bones, worn.H.joint, arm[1]);
   // Fit the straps to the final weights before adding reversed lining faces.
   if (hasArmour(kind)) finishArmour(root, kind, !!lod, soft, inPlace);
   if (!lod) for (const o of sleeves) lining(o, o.skeleton.bones.map(b => b.name), cover);
 }
 for (const o of root.children) if (o.userData.bone !== undefined && !o.userData.soft) { if (/^greave_/.test(o.name) && soft.length) soft.push(...hinge(o, soft[0].skeleton)); else rigid.push(o); } if (rigid.some((r) => r.name === 'breast')) for (const o of soft) if (o.name === 'worn' && o.parent.name === 'soft') { const names = o.skeleton.bones.map((b) => b.name), k = names.indexOf('spine_03'); o.geometry = behind(o.geometry, k, plateOf({ rigid }, new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[k].clone().invert())), names); }
 if (!TUNIC.has(kind)) { const near = lod ? (await loadKit(kind, base, '', worn)).soft.map((o) => o.userData.net).find(Boolean) : null; for (const o of soft) if (o.geometry.attributes.sway) netOf(o, o.skeleton.bones.map((b) => b.name), near); }
 return { soft, rigid, root, materials: M, cover }; })()); return kits.get(id); }
