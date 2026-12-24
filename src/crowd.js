// The audience: about 35,000 to 44,000 people, as many as the seats hold. Places come from crowd_seats.js, bodies from people.js.
//   nearest NEAR m    full figures, one draw call for each dress in use
//   up to FAR m       light figures, the same
//   beyond            one flat picture each, all in one draw call, with their own light, tints and darkness between bodies
// Close by, the levels pass into each other by a short dissolve; far off, one person at a time. What somebody does is a pure function of the person,
// the clock and the last four reactions; the shader and pose() below work it out in the same way, so nobody changes
// pose at a border, nothing runs for each of the thousands far away, and a wave through the crowd costs nothing.
// ctx.crowd.react(kind, strength 0..1, [x, y, z] or null)   kinds: cheer groan clap stand hush
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, attribute, bool, cameraPosition, cameraViewMatrix, color, float, floor, fract, int, interleavedGradientNoise, max, mix, normalLocal, positionLocal, positionWorld, screenCoordinate, smoothstep, step, texture, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { softLight, evidence, GRADE } from './materials.js';
import { sunDirection } from './sun.js';
import { loadPeople, packHair } from './people.js';
import { locate, ARENA } from './plan.js';
import { layOut, OUTFITS, WHO, FLAG, SEAT, randomiser } from './crowd_seats.js';
import { PART } from './spec.js';
import { getFile, freeLater } from './assets.js';
import { lean } from './lean.js';

export const NEAR = 6.5, FAR = 24, FADE_FAR = 1.2; // metres
const HOLD = 0.45, SWAP = 0.35;                   // m of play before somebody changes level near by, and seconds that the change takes
const TOUCH = 0.85, SHADOW = 13, STANDING = 75;   // melt away when the visitor is this close; people who cast shadows; walkers and guards are drawn this far
const KEEP = 20;                                  // seconds
const ROOM = { mid: 170, far: 620, cast: 260 };   // most people of one dress at each level
const WAVE = 85, SHIFT = [0.18, 0.42];            // S a reaction runs through the crowd at this speed, m/s; pictures stand this far in front of the hips, seen from behind and from the front
const LAYER = 5;                                  // seen by the still shadow maps only, see shadows.js
const CODE = { idle: 0, talk: 1, lean: 2, clap: 3, cheer: 4, stand: 5, wait: 6, recoil: 7 }, KIND = { cheer: 1, groan: 2, clap: 3, stand: 4, hush: 5 };
const MOODS = [0, 0, 2, 0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 0, 1, 0, /* talkers */ 1, 1, 0, 1, 1, 2, 1, 1, 1, 0, 1, 1, 1, 1, 2, 1, /* leaning */ 2, 2, 0, 2, 2, 1, 2, 2, 0, 2, 2, 2, 1, 2, 2, 0, /* on their feet */ 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6];
const LINE = { senator: 'senator', knight: 'knight', citizen: 'citizen', boy: 'boy', tutor: 'tutor', soldier: 'soldier', poor: 'poor', woman: 'woman', attendant: 'attendant', guard: 'guard', vestal: 'vestal', emperor: 'emperor', court: 'court', visitor: 'visitor' };
const PIVOT = 0.925;                                // m, the height the far pictures are taken at and turn about
const ARENA_REACH = 6, FRONT_FALL = [3, 7];       // the first two rows are full figures up to FAR and this much more for a visitor on the sand; the gain goes as he climbs between these heights
const SKIN = [0.43, 0.25, 0.155];
const BIT = 1 / 1024, fr = (v) => v - Math.floor(v), clamp1 = (v) => Math.max(0, Math.min(1, v)), smooth = (a, b, v) => { const x = clamp1((v - a) / (b - a)); return x * x * (3 - 2 * x); };
// The four low bits are the seat flags. The rest store a common reaction
// seed for a few neighbours, not a row. Exact in a float, also used by the
// cloth shader during the verdict. One seed per person, computed only once.
const partyOf = (p) => {
  const x = Math.floor((p.x + .26 * p.z) / 3.25);
  const z = Math.floor((p.z - .26 * p.x) / 3.25);
  return ((x * 727 + z * 439 + Math.floor(p.y / 1.7) * 317) & 1023);
};
const packTint = (r, g, b) => Math.round(clamp1(r / 2) * 255) * 65536 + Math.round(clamp1(g / 2) * 255) * 256 + Math.round(clamp1(b / 2) * 255), NOTINT = packTint(1, 1, 1);
const unpackTint = (f) => vec3(floor(f.div(65536)), floor(f.div(256)).mod(256), f.mod(256)).div(255).mul(2);
// Darkness between the bodies: h is the height above the feet. cover: how much stands before and beside somebody, 0 to 1. line: up to here
// the neighbours keep the sun away. Both are worked out once for each person, see shades(). The first rows have nobody before them.
const deepSoft = (h, cover) => mix(mix(0.84, 0.44, cover), 1, smoothstep(0, mix(0.45, 1.0, cover), h)), deepSun = (h, line) => mix(0.07, 1, smoothstep(line.sub(0.13), line.add(0.09), h));
// Beyond FAR each person changes from body to picture as a whole, at a distance of his own: no row stands in a pattern of dots.
const swapAtFar = (p) => fract(p.x.mul(7.13).add(p.z.mul(3.71))).sub(0.5).mul(FADE_FAR).add(FAR);
const LINES = 24, COVERS = 15; // steps of the two numbers: LINES to a metre
function shades(people) {
  const S = sunDirection(), flat = Math.hypot(S[0], S[2]), ux = S[0] / flat, uz = S[2] / flat, tan = S[1] / flat, grid = new Map(), key = (x, z) => (Math.floor(x) + 500) * 1000 + Math.floor(z) + 500, top = (p) => p.y + (p.flags & FLAG.stand ? 1.7 : 1.27) * p.scale, out = new Uint16Array(people.length);
  people.forEach((p, i) => { const k = key(p.x, p.z), l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); });
  people.forEach((p, i) => { let line = 0, cover = 0; const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const j of grid.get(key(p.x + a, p.z + b)) ?? []) { if (j === i) continue; const q = people[j], dx = q.x - p.x, dz = q.z - p.z, ahead = dx * s + dz * c, side = Math.abs(dx * c - dz * s), t = dx * ux + dz * uz, off = Math.abs(dx * uz - dz * ux);
      if (ahead > 0.25 && ahead < 1.3 && side < 0.75) cover += 0.62 * (1 - side) * clamp1((top(q) - p.y) / 0.8); else if (Math.abs(ahead) <= 0.25 && side < 0.75) cover += 0.16;
      if (t > 0.15 && off < 0.4) line = Math.max(line, top(q) - (off > 0.12 ? 0.22 + (off - 0.12) * 0.6 : 0) * q.scale - t * tan - p.y); }
    out[i] = Math.min(31, Math.round(clamp1(line / p.scale / 1.29) * 1.29 * LINES)) * 16 + Math.round(clamp1(cover) * COVERS); }); return out;
}

export async function addCrowd(ctx) {
  const t0 = performance.now(), lib = await (ctx.people ??= loadPeople(ctx)), clock = lib.clock, list = await (await getFile('assets/people/people.json')).json(), IMP = list.impostors;
  const { people, cells } = layOut({ ground: ctx.ground }), N = people.length, group = new THREE.Group(), R = randomiser(7); group.name = 'crowd'; ctx.scene.add(group);

  // ---- pictures for the far crowd: the colour sheet, and the direction sheet at half size to save memory
  const sheet = async (name, half) => { const b = await (await getFile(`assets/people/${name}`)).blob(); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(half ? { resizeWidth: half[0], resizeHeight: half[1], resizeQuality: 'medium' } : {}) }); };
  const pc = await sheet('far_c.webp'), pn = await sheet('far_n.webp', [pc.width >> 1, pc.height >> 1]), asTexture = async (b, srgb) => { if (lean.on && (b.width % 4 || b.height % 4)) { const whole = b; b = await createImageBitmap(whole, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: Math.ceil(b.width / 4) * 4, resizeHeight: Math.ceil(b.height / 4) * 4, resizeQuality: 'high' }); whole.close(); } /* packed in blocks of 4 */ const t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return freeLater(t); };
  const base = measure(pc, pn, IMP), tc = await asTexture(pc, true), tn = await asTexture(pn, false);

  // ---- one record of 16 numbers a person, read by the far pictures and the contact shade, and by near() below
  const A = new Float32Array(N * 16), H1 = new Uint16Array(N), H2 = new Uint16Array(N), who = new Uint8Array(N), out = new Uint8Array(N), dye = new Float32Array(N), shade = shades(people), c = new THREE.Color(), own = OUTFITS.map((n) => new THREE.Color(lib.outfits[n].hair));
  const far = OUTFITS.map((n) => IMP.outfits.indexOf(n)), tintTo = (hex, b, most = 2, light = 1) => { if (!hex || !b) return NOTINT; c.setHex(hex).multiplyScalar(light); return packTint(Math.min(most, c.r / b[0]), Math.min(most, c.g / b[1]), Math.min(most, c.b / b[2])); };
  people.forEach((p, i) => { const n = OUTFITS[p.outfit], b = base[n]; H1[i] = p.h1; H2[i] = p.h2; who[i] = p.who; out[i] = p.outfit; const w = c.setHex(p.hair || own[p.outfit].getHex()), o = own[p.outfit], hair = packTint(w.r / IMP.hair, w.g / IMP.hair, w.b / IMP.hair); dye[i] = packHair([w.r / o.r, w.g / o.g, w.b / o.b]); A.set([p.x, p.y, p.z, p.yaw, far[p.outfit], p.scale, p.mood * 16 + p.beat + p.step * 64, p.period, p.phase, p.h1 * 1024 + p.h2, tintTo(p.c1, b.cloth, 2, (WHO[p.who] === 'poor' ? 0.95 : 0.68) + 0.4 * p.like), tintTo(p.c2, b.other, 1.35), p.skin, p.flags + 16 * partyOf(p), hair, shade[i] + p.cut * 1024], i * 16); });
  const ib = new THREE.InstancedInterleavedBuffer(A, 16), J = [0, 1, 2, 3].map((k) => attribute(`j${k}`, 'vec4')), instanced = (g) => { for (let k = 0; k < 4; k++) g.setAttribute(`j${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); g.instanceCount = N; return g; };

  // ---- reactions: four at a time, the newest last. a: x, z, start, speed. b: kind, strength, radius, length. s: three random numbers
  const V4 = () => new THREE.Vector4(0, 0, -1e5, 1), wa = [V4(), V4(), V4(), V4()], wb = wa.map(() => new THREE.Vector4(0, 0, 1, 1)), ws = wa.map(() => new THREE.Vector4()), WA = uniformArray(wa, 'vec4'), WB = uniformArray(wb, 'vec4'), WS = uniformArray(ws, 'vec4'), MOOD = uniformArray(MOODS, 'float');
  const readPose = Fn(([j0, j1, j2, j3]) => {
    const age = float(9).toVar();
    const step1 = floor(j1.z.div(64)), row = j1.z.mod(64), mood = floor(row.div(16)), beat = row.mod(16), h1 = floor(j2.y.div(1024)).mul(BIT), h2 = j2.y.mod(1024).mul(BIT), flags = j3.y;
    // Some follow their neighbours, others start the noise. Keep a faster
    // individual response inside each small wave so the rows don't salute.
    const party = floor(flags.div(16)).mul(BIT).toVar();
    const threshold = h2.lessThan(.52).select(party, h1).toVar();
    const slot = floor(clock.add(j2.x).div(j1.w)), code = MOOD.element(int(mood.mul(16).add(slot.mul(step1).add(beat).mod(16)).add(0.5))).toVar();
    If(mood.lessThan(2.5), () => { Loop(4, ({ i }) => {
      const a = WA.element(i), b = WB.element(i), s = WS.element(i), d = j0.xz.sub(a.xy).length(), r1 = fract(threshold.add(s.x)), r2 = fract(h2.add(s.y)), r3 = fract(h1.mul(7).add(h2.mul(3)).add(s.z)), from = a.z.add(d.div(a.w)).add(fract(party.add(s.z)).mul(.72)).add(r3.mul(.42)), on = r1.lessThan(b.y.mul(smoothstep(0.5, 1, d.div(b.z)).oneMinus())).and(clock.greaterThanEqual(from)).and(clock.lessThan(from.add(b.w.mul(r2.mul(0.9).add(0.55))))), r4 = fract(h2.mul(5).add(s.x));
      If(on, () => {
        const before = float(0).toVar(); before.assign(code);
        If(b.x.lessThan(1.5), () => { code.assign(r4.lessThan(0.38).select(5, r4.lessThan(0.8).select(4, 3))); }).ElseIf(b.x.lessThan(2.5), () => { code.assign(r4.lessThan(.53).select(7, r4.lessThan(.82).select(2, 0))); }).ElseIf(b.x.lessThan(3.5), () => { code.assign(3); }).ElseIf(b.x.lessThan(4.5), () => { code.assign(r4.lessThan(0.85).select(5, 4)); }).Else(() => { code.assign(r4.lessThan(0.3).select(2, 0)); });
        If(before.notEqual(code), () => { age.assign(clock.sub(from)); });
      });
    }); });
    If(code.sub(5).abs().lessThan(0.5).and(floor(flags.div(2)).mod(2).greaterThan(0.5)), () => { code.assign(4); }); return vec2(code, age);
  });
  const poseNode = Fn(([a, b, c, d]) => readPose(a, b, c, d).x);
  // The same on the processor, for the few people who stand near. Leaves the time the pose began in `since`.
  const further = uniform(0); // metres that the first rows stay bodies beyond FAR
  let since = 0; const o4 = (i) => i * 16;
  function pose(i, t) {
    const k = o4(i), z = A[k + 6], row = z % 64, mood = Math.floor(row / 16), beat = row % 16, period = A[k + 7], phase = A[k + 8], slot = Math.floor((t + phase) / period), flags = A[k + 13]; let code = MOODS[mood * 16 + ((slot * Math.floor(z / 64) + beat) % 16)]; since = slot * period - phase; if (mood > 2.5) return code;
    const h1 = H1[i] * BIT, h2 = H2[i] * BIT, party = (flags >> 4) * BIT;
    for (let w = 0; w < 4; w++) { const a = wa[w], b = wb[w]; if (t > a.z + 60 || t < a.z) continue; const s = ws[w], d = Math.hypot(A[k] - a.x, A[k + 2] - a.y), r1 = fr((h2 < .52 ? party : h1) + s.x), r2 = fr(h2 + s.y), from = a.z + d / a.w + fr(party + s.z) * .72 + fr(h1 * 7 + h2 * 3 + s.z) * .42, end = from + b.w * (r2 * 0.9 + 0.55), r4 = fr(h2 * 5 + s.x);
      if (r1 >= b.y * (1 - smooth(0.5, 1, d / b.z)) || t < from) continue; if (t >= end) { since = Math.max(since, end); continue; } const before = code;
      code = b.x < 1.5 ? (r4 < 0.38 ? 5 : r4 < 0.8 ? 4 : 3) : b.x < 2.5 ? (r4 < .53 ? 7 : r4 < .82 ? 2 : 0) : b.x < 3.5 ? 3 : b.x < 4.5 ? (r4 < 0.85 ? 5 : 4) : r4 < 0.3 ? 2 : 0;
      if (before !== code) since = from;
    }
    return code === 5 && flags & FLAG.noRise ? 4 : code;
  }

  // ---- the far crowd
  const noise = () => interleavedGradientNoise(screenCoordinate.xy).sub(0.5), isFlag = (f, bit) => floor(f.div(bit)).mod(2), headOf = (p) => p.add(vec3(0, 0.8, 0));
  const farMesh = (() => {
    const g = instanced(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, side: THREE.DoubleSide }), [j0, j1, j2, j3] = J, [w, h] = IMP.size, pad = IMP.pad; m.name = 'crowd far';
    const states = uniformArray(Object.keys(CODE).map((n) => { const s = n === 'recoil' ? IMP.states.lean : IMP.states[n] ?? IMP.states.idle; return new THREE.Vector4(s[0], s[1], n === 'stand' ? 0.04 : n === 'cheer' ? 0.03 : 0, IMP.zoom[s[0]]); }), 'vec4');
    const vR = varying(vec3(0), 'cR'), vU = varying(vec3(0), 'cU'), vF = varying(vec3(0), 'cF'), vC = varying(vec2(0), 'cC'), vT = varying(vec3(1), 'cT'), vO = varying(vec3(1), 'cO'), vD = varying(vec4(0), 'cD'), vL = varying(vec4(0), 'cL'), vH = varying(vec4(0), 'cH'), S = sunDirection();
    m.positionNode = Fn(() => {
      const mid = headOf(j0.xyz), to = cameraPosition.sub(mid).toVar(), dist = to.length().toVar(), f = to.div(dist).toVar(), r = vec3(f.z, 0, f.x.negate()).normalize().toVar(), u = f.cross(r).toVar(), k = j1.y;
      const az = f.x.atan(f.z).sub(j0.w).div(Math.PI * 2).mul(IMP.az), view = az.add(IMP.az * 4 + 0.5).floor().mod(IMP.az), row = step((IMP.el[0] + IMP.el[1]) / 2, f.y.asin());
      // A distant figure folds over his knees, then straightens. Use
      // only the existing pictures, with the same timing as the near mesh.
      const reaction = readPose(j0, j1, j2, j3).toVar();
      const elapsed = reaction.y.mul(floor(j2.y.div(1024)).mod(32).mul(.009).add(.86)).toVar();
      const rising = reaction.x.equal(5), flinch = reaction.x.equal(7);
      const code = rising.and(elapsed.lessThan(.72)).select(2, flinch.and(elapsed.lessThan(.94)).select(0, reaction.x)).toVar();
      const st = states.element(int(code.add(0.5))), h1 = floor(j2.y.div(1024)).mul(BIT), h2 = j2.y.mod(1024).mul(BIT), beat = clock.mul(st.y).mul(h1.mul(0.2).add(0.9)).add(h2), picture = st.x.add(step(0.5, fract(beat)).mul(step(0.01, st.y)));
      const cell = j1.x.mul(IMP.poses).add(picture).mul(IMP.az * 2).add(row.mul(IMP.az)).add(view).toVar(), cx = cell.mod(IMP.cols), cy = floor(cell.div(IMP.cols)), p = positionLocal.xy.toVar();
      vC.assign(vec2(cx.add(p.x.add(0.5).mul(1 - 2 * pad)).add(pad).div(IMP.cols), cy.add(1).sub(p.y.mul(1 - 2 * pad).add(pad)).div(IMP.rows))); vR.assign(r); vU.assign(u); vF.assign(f); vT.assign(unpackTint(j2.z)); vO.assign(unpackTint(j2.w));
      const live = clock.mul(h2.mul(.7).add(.6)).add(h1.mul(6.28)).sin();
      // Separate a quick upper-body answer from the slower rocking
      // already in the picture. The lower edge remains planted.
      const crest = smoothstep(.08, .42, elapsed).mul(smoothstep(1.6, .48, elapsed));
      const sway = live.mul(st.z.add(.023)).add(crest.mul(st.z).mul(h2.sub(.5)).mul(2.4));
      const bob = clock.mul(h1.mul(1.5).add(5)).add(h2.mul(6.28)).sin().mul(st.z).add(live.mul(.012));
      const fold = smoothstep(.36, .72, elapsed).mul(.16).sub(step(.72, elapsed).mul(smoothstep(.72, 1.15, elapsed).oneMinus().mul(.29).add(.16)));
      const startle = smoothstep(.03, .38, elapsed).mul(smoothstep(.46, 1.2, elapsed).oneMinus()).mul(.065);
      const chest = bob.add(rising.select(fold, flinch.select(startle, crest.mul(st.z).mul(1.4))));
      const height = p.y.mul(h * (1 - 2 * pad)).add(h * pad).mul(st.w).add(IMP.base);
      const up = height.add(height.mul(.64).mul(chest));
      const cut = floor(j3.w.div(1024)), packed = j3.w.mod(1024), front = isFlag(j3.y, FLAG.front);
      vH.assign(vec4(unpackTint(j3.z), cut.lessThan(1.5).select(9, cut.greaterThan(2.5).select(-9, code.sub(5).abs().lessThan(.5).select(1.6, 1.19))))); vL.assign(vec4(floor(packed.div(16)).div(LINES), r.x.mul(S[0]).add(r.z.mul(S[2])).mul(-0.7), packed.mod(16).div(COVERS), 0)); const seen = dist.sub(front.mul(further)); vD.assign(vec4(seen, up, p.x.mul(w).mul(st.w), j3.x));
      const gone = step(seen, swapAtFar(j0)).add(isFlag(j3.y, 1)).min(1).oneMinus(), size = k.mul(gone), facing = f.x.mul(j0.w.sin()).add(f.z.mul(j0.w.cos())); normalLocal.assign(f);
      // Tilted towards the eye and moved a little nearer, along the line of sight, so that knees and feet come before the seat's edge.
      return j0.xyz.add(vec3(0, PIVOT, 0).mul(size)).add(r.mul(p.x.mul(w * (1 - 2 * pad)).mul(st.w).add(sway.mul(height.mul(.64)))).mul(size)).add(u.mul(up.sub(PIVOT)).mul(size)).add(f.mul(mix(SHIFT[0], SHIFT[1], smoothstep(-0.2, 0.5, facing))));
    })();
    const q = texture(tc, vC), d = texture(tn, vC), nx = d.r.mul(2).sub(1), ny = d.g.mul(2).sub(1), nz = float(1).sub(nx.mul(nx)).sub(ny.mul(ny)).max(0.02).sqrt(), n = vR.mul(nx).add(vU.mul(ny)).add(vF.mul(nz)).normalize(), skin = smoothstep(0.25, 0.5, d.b).mul(smoothstep(1, 0.75, d.b)), cloth = smoothstep(0.7, 0.95, d.b), hair = smoothstep(0.1, 0.2, d.b).mul(smoothstep(0.42, 0.32, d.b)), other = smoothstep(0.2, 0.1, d.b);
    m.opacityNode = q.a; m.alphaTest = 0.42; m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();
    const mane = mix(vH.rgb, vec3(...SKIN).mul(vD.w).div(IMP.hair), smoothstep(vH.w.sub(0.03), vH.w.add(0.03), vD.y)), albedo = q.rgb.mul(mix(vec3(1), vT, cloth)).mul(mix(vec3(1), vO, other)).mul(mix(vec3(1), mane, hair)).mul(mix(float(1), vD.w, skin)), side = smoothstep(0.12, 0.36, vD.z.abs()).mul(smoothstep(1.2, 0.8, vD.y)).mul(vL.z).mul(0.35).oneMinus(), shown = mix(albedo, color(GRADE[1]).mul(albedo.dot(vec3(0.33)).mul(0.7).add(0.45)), evidence.mul(0.82));
    m.colorNode = shown.mul(deepSun(vD.y, vL.x.add(vL.y.mul(vD.z).mul(step(0.01, vL.x))))).mul(side); m.emissiveNode = shown.mul(softLight(ctx.light, 0.3, n).light.div(Math.PI)).mul(deepSoft(vD.y, vL.z)).mul(side).mul(0.9);
    m.receivedShadowPositionNode = positionWorld.add(vec3(...sunDirection()).mul(0.3));
    const o = new THREE.Mesh(g, m); o.name = 'crowd far'; o.receiveShadow = true; o.castShadow = false; o.frustumCulled = false; o.matrixAutoUpdate = false; group.add(o); return o;
  })();

  // ---- contact shade: a soft dark patch on the seat under everybody and on the step behind the back
  {
    const g = instanced(new THREE.InstancedBufferGeometry()), y = SEAT + 0.012, P = [[-0.44, y, 0.3], [0.44, y, 0.3], [0.44, y, -0.42], [-0.44, y, -0.42], [-0.44, y + 0.42, -0.42], [0.44, y + 0.42, -0.42]];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flat()), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 5, 3, 5, 4]); const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }); m.name = 'crowd contact'; const [j0, j1, , j3] = J, at = varying(vec3(0), 'kP');
    m.positionNode = Fn(() => { const p = positionLocal.toVar(), s = j0.w.sin(), k = j0.w.cos(), stands = isFlag(j3.y, 1), chair = isFlag(j3.y, 4); at.assign(p); p.y.assign(p.y.sub(SEAT * 1).mul(mix(1, 0, chair)).add(mix(j1.y.mul(SEAT), 0.012, max(chair, stands)))); p.mulAssign(vec3(1, 1, 1).mul(step(stands, 0.5))); const q = j0.xyz.add(vec3(p.x.mul(k).add(p.z.mul(s)), p.y, p.z.mul(k).sub(p.x.mul(s)))), to = cameraPosition.sub(q); return q.add(to.mul(0.0016)); })();
    const e = smoothstep(0.44, 0.1, at.x.abs()), front = smoothstep(0.3, 0.16, at.z), up = smoothstep(SEAT + 0.42, SEAT, at.y); m.colorNode = color(0x000000); m.opacityNode = e.mul(front).mul(up).mul(0.72);
    const o = new THREE.Mesh(g, m); o.name = 'crowd contact'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 2; group.add(o);
  }
  chairs(ctx, group, people);

  // ---- near figures. The library's materials get a dithered border and the same darkness; people of other parts (mode 0) stay as they are.
  const EDGE = new Set(), sunTo = vec3(...sunDirection());
  const prepare = (m, lod) => {
    // One extra value from vertex to fragment, no more: WebGPU allows 16 and the figures use most of them.
    if (EDGE.has(m)) return; EDGE.add(m); const i4 = attribute('i4', 'vec4'), i0 = attribute('i0', 'vec4'), i2 = attribute('i2', 'vec4'), i1 = i4.x.abs().mod(8), away = cameraPosition.sub(headOf(i0.xyz)).length(), p = clock.sub(i4.y).div(SWAP).clamp(0, 1);
    // x: distance, or less for those who stay solid at any distance. y: 2 whole, 0 to 1 share that has come, 0 to -1 share that has gone, 9 not ours. z: height of the feet. w: size, and the two numbers of shades() in the steps above 4 (negative: no darkness)
    const lies = swapAtFar(i0), near = varying(vec4(i1.sub(2).abs().lessThan(0.5).select(away.min(FAR / 2), step(7.5, i4.x.abs()).greaterThan(0.5).select(max(away.sub(further), away.min(FAR / 2)), away).add(float(FAR).sub(lies).mul(step(FAR / 2, away)))), i1.lessThan(0.5).select(9, i1.sub(3).abs().lessThan(0.5).select(p, i1.sub(4).abs().lessThan(0.5).select(p.negate().sub(0.001), 2))), i0.y, i4.z.mul(4).add(i2.y).mul(step(0, i4.x).mul(2).sub(1))), `crowd${lod}`), packed = near.w.abs(), cover = floor(packed.div(4)).mod(16).div(COVERS), line = floor(packed.div(64)).div(LINES), h = positionWorld.y.sub(near.z).div(packed.mod(4)), n = noise(), n1 = n.add(0.5), ours = step(near.y, 8), deep = step(0, near.w).mul(ours);
    m.maskNode = near.y.greaterThan(8).or(near.x.greaterThan(n.mul(0.16).add(TOUCH)).and(near.x.lessThanEqual(FAR)).and(near.y.greaterThanEqual(0).select(n1.lessThan(near.y), n1.greaterThanEqual(near.y.negate())))); m.maskShadowNode = bool(true); m.colorNode = m.colorNode.mul(mix(1, deepSun(h, line), deep)); m.emissiveNode = m.emissiveNode.mul(mix(1, deepSoft(h, cover), deep)); m.receivedShadowPositionNode = positionWorld.add(sunTo.mul(ours.mul(0.22))); m.needsUpdate = true;
  };
  const sets = { mid: [], far: [], cast: [] }, CLIPS = OUTFITS.map((n) => { const o = lib.outfits[n], id = (...l) => { for (const c of l) { const i = o.clipNames.indexOf(c); if (i >= 0) return i; } return 0; }, wrapped = o.toga || o.cloak; return { idle: ['sit_idle', 'sit_look', 'sit_idle2', 'sit_idle3'].map(n => id(n,'sit_idle')), recoil: id('sit_recoil', 'sit_lean'), talk: id('sit_talk'), lean: id('sit_lean'), clap: id(wrapped ? 'sit_fist' : 'sit_clap', 'sit_clap'), cheer: [id('sit_cheer'), id('sit_wave'), id('sit_fist')], up: [id('up_cheer'), id(wrapped ? 'up_cheer' : 'up_clap')], rise: id('stand_up'), sit: id('sit_down'), wait: [id('stand_idle'),id('stand_idle2','stand_idle')] }; });
  const make = async (o, kind) => { sets[kind][o] = null; const lod = kind === 'mid' ? 'mid' : 'far', r = await lib.get(OUTFITS[o], lod); prepare(r.mat, lod); const m = await lib.makeInstanced(OUTFITS[o], lod, ROOM[kind]); m.castShadow = kind === 'cast'; if (kind === 'cast') m.layers.set(LAYER); m.visible = false; m.count = 0; m.touch(0, 1); if (kind !== 'cast') await ctx.warm?.(m); group.add(m); sets[kind][o] = m; m.pictures = r.tex; };
  const used = [...new Set(out)]; await Promise.all(used.map((o) => make(o, 'far')));

  let snap = false, ahead = Promise.resolve(); for (const o of used) ahead = ahead.then(() => (sets.mid[o] === undefined ? make(o, 'mid').then(() => { was.t = -9; snap = true; }) : 0)); ahead.then(() => { was.t = -9; snap = true; }); // the rest arrives while the visitor reads the first page

  const clipOf = (o, code, i) => { const c = CLIPS[o]; return code === 0 ? c.idle[H2[i] % 4] : code === 7 ? c.recoil : code === 1 ? c.talk : code === 2 ? c.lean : code === 3 ? c.clap : code === 4 ? c.cheer[H2[i] % 3] : code === 5 ? c.up[H1[i] % 4 === 0 ? 1 : 0] : c.wait[H1[i] % 2]; };
  const AHEAD = 0.2; // seconds: near people are looked at a few times a second, a change is written down before it is due
  // mode: 0 only a shadow, 1 plain, 2 solid at any distance, 3 arriving, 4 leaving
  function put(m, i, t, mode, swap = 0) {
    const n = m.count; if (n >= m.data.length / 16) return; m.count = n + 1; let q = n * 16; const k = o4(i), a = m.data, o = out[i], now = pose(i, t + AHEAD), at = since, was = pose(i, at - 0.02), s = t + AHEAD - at; let from = clipOf(o, was, i), to = clipOf(o, now, i), start = at;
    const rate = .86 + (H1[i] % 32) * .009;
    if ((now === 5) !== (was === 5)) {
      // Finish the actual 1.5 s rise (or its reverse) at this person's
      // playback rate. Switching early snaps a slower actor to the last row.
      const duration = 1.5 / rate, bridge = now === 5 ? CLIPS[o].rise : CLIPS[o].sit;
      if (s < duration + AHEAD) to = bridge;
      else { from = bridge; start = at + duration; }
    }
    a[q] = A[k]; a[q + 1] = A[k + 1]; a[q + 2] = A[k + 2]; a[q + 3] = A[k + 3]; a[q + 4] = from; a[q + 5] = to; a[q + 6] = start; a[q + 7] = A[k + 8]; a[q + 8] = rate; a[q + 9] = A[k + 5]; a[q + 10] = A[k + 12]; a[q + 11] = dye[i]; a[q + 12] = A[k + 10]; a[q + 13] = A[k + 11]; a[q + 14] = people[i].like; a[q + 15] = people[i].grime; const m2 = mode && A[k + 13] & FLAG.front ? mode + 8 : mode; q = n * 4; const x = m.more; x[q] = A[k + 13] & FLAG.stand ? -m2 : m2; x[q + 1] = swap; x[q + 2] = shade[i]; x[q + 3] = people[i].cut;
  }
  const begin = (l) => { for (let o = 0; o < OUTFITS.length; o++) if (l[o]) l[o].count = 0; }, end = (l) => { let n = 0; for (let o = 0; o < OUTFITS.length; o++) { const m = l[o]; if (!m) continue; if (m.count && l !== sets.cast) count.draws++; m.visible = m.count > 0; m.geometry.instanceCount = Math.max(1, m.count); if (m.count) { m.touch(0, m.count); n += m.count; } } return n; };

  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), eye = new THREE.Vector3(), was = { p: new THREE.Vector3(1e4, 0, 0), q: new THREE.Quaternion(), t: -9, cast: new THREE.Vector3(1e4, 0, 0) }, count = { draws: 0, triangles: 0, mid: 0, far: 0, cast: 0, ms: 0 };
  // Pictures of dress that nobody near has worn for a while leave the graphics memory; they return by themselves when drawn again.
  const seenAt = OUTFITS.map(() => 0), pictures = OUTFITS.map(() => null), SHARED = OUTFITS.indexOf('attendant');
  function forget(t) { for (let o = 0; o < OUTFITS.length; o++) { const m = sets.mid[o]; if (!m || o === SHARED) continue; if (m.count) { seenAt[o] = t; pictures[o] = true; } else if (pictures[o] && (t - seenAt[o] > KEEP || t < seenAt[o])) { pictures[o] = false; for (const p of m.pictures) p.dispose(); } } }
  const level1 = new Uint8Array(N), lastPass = new Uint32Array(N), swapAt = new Float32Array(N).fill(-99); let pass = 1;
  function near(t) {
    pass += snap ? 2 : 1; snap = false;
    const cam = ctx.camera; eye.setFromMatrixPosition(cam.matrixWorld); frustum.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem);
    const cast = eye.distanceToSquared(was.cast) > 1.5, reach = FAR + FADE_FAR / 2, more = locate(eye.x, eye.z).d > ARENA - 1 ? ARENA_REACH * (1 - smooth(FRONT_FALL[0], FRONT_FALL[1], eye.y)) : 0; further.value = more; begin(sets.mid); begin(sets.far); if (cast) { was.cast.copy(eye); begin(sets.cast); }
    for (let n = 0; n < cells.length; n++) {
      const c = cells[n], d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z), close = d - c.r; if (close > reach + (c.front ? more : 0) && !(c.stands && close < STANDING)) continue; ball.center.set(c.x, c.y, c.z); ball.radius = c.r + 0.6 + Math.min(d, 30) * 0.05; // the camera is one frame ahead of this
       const seen = frustum.intersectsSphere(ball), shades = cast && close < SHADOW; if (!seen && !shades) continue;
      for (let i = c.from; i < c.to; i++) {
        const k = o4(i); if (!A[k + 5]) continue; const e = Math.hypot(A[k] - eye.x, A[k + 1] + 0.8 - eye.y, A[k + 2] - eye.z), o = out[i], stand = A[k + 13] & FLAG.stand; if (e > reach + (A[k + 13] & FLAG.front ? more : 0) && !(stand && e < STANDING)) continue;
        if (shades && e < SHADOW && e > TOUCH) { if (sets.cast[o]) put(sets.cast[o], i, t, 0); else if (sets.cast[o] === undefined) make(o, 'cast').then(() => was.cast.set(1e4, 0, 0)); } if (!seen) continue;
        // which level: with some play at the border, and a short dissolve when it changes before the visitor's eyes
        const edge = A[k + 13] & FLAG.front && more > 0 ? NEAR + (reach + more - NEAR) * (more / ARENA_REACH) : NEAR; let m = null; if (e < edge + HOLD) { m = sets.mid[o]; if (m === undefined) make(o, 'mid').then(() => { was.t = -9; snap = true; }); }
        const full = m && (e < edge - HOLD || (e < edge + HOLD && level1[i] === 1 && lastPass[i] === pass - 1)) ? 1 : 0; if (level1[i] !== full) { level1[i] = full; swapAt[i] = lastPass[i] === pass - 1 ? t : -99; } lastPass[i] = pass;
        const changing = t - swapAt[i] < SWAP && t >= swapAt[i], rest = stand ? 2 : 1, mid = sets.mid[o]; if (full || (changing && mid)) put(mid, i, t, changing ? (full ? 3 : 4) : 1, swapAt[i]); if (!full || changing) put(sets.far[o], i, t, changing ? (full ? 4 : 3) : rest, swapAt[i]);
      }
    }
    count.draws = 3; count.mid = end(sets.mid); count.far = end(sets.far); count.triangles = N * 6 + count.mid * 3300 + count.far * 800; if (cast) { count.cast = end(sets.cast); ctx.redrawNear?.(); }
  }

  // ---- a life of its own, and the sound
  let level = 0, applause = 0, said = 0, nextOwn = 6 + R() * 8, lastWord = -99, nextTalk = 0;
  function react(kind, strength = 1, point = null, own = false, entrance = false) {
    // At the first sight of the pair only the benches round the gate
    // applaud. Carry the subsequent response from there to the far end.
    const opening = entrance && kind === 'clap';
    // Bring a cluster at one shoulder of the arch to its feet before
    // the opposite side answers. The visible wave travels around the
    // seating, distinct from the calls from centre sand later on.
    const arrival = entrance && kind === 'stand';
    const offset = entrance ? (opening ? -12 : arrival ? -7 : 12) : 0;
    const id = KIND[kind]; if (!id) return; const t = clock.value, radius = opening ? 53 : own ? 12 + R() * 22 : 1e4, x = point ? point.x ?? point[0] : 0, z = point ? point.z ?? point[2] : 0; for (const l of [wa, wb, ws]) { const first = l.shift(); l.push(first); }
    strength = clamp1(strength); wa[3].set(x, z + offset, t + (own ? 0 : entrance ? .08 : .25),
      opening ? 32 : arrival ? 42 : entrance ? 53 : own ? 9 : point ? WAVE : 400); wb[3].set(id, id === KIND.hush ? 1 : strength, radius, { cheer: 5 + 5 * strength, groan: 3.5, clap: 5 + 6 * strength, stand: arrival ? 4.2 + 3.6 * strength : 7 + 6 * strength, hush: 7 }[kind]); ws[3].set(((R() * 1024) | 0) * BIT, ((R() * 1024) | 0) * BIT, ((R() * 1024) | 0) * BIT, 0); was.t = -9;
    if (!own) lastWord = t; const s = own ? strength * 0.25 : strength; if (id === KIND.hush) level *= 0.2; else level = Math.max(level, s * { cheer: 1, groan: 0.6, clap: 0.5, stand: 0.95 }[kind]); if (id === KIND.clap) applause = Math.max(applause, s);
  }
  ctx.updates.push((dt, t) => {
    if (!group.visible) return; const start = performance.now(), cam = ctx.camera;
    if (was.p.distanceToSquared(cam.position) > 0.0016 || Math.abs(was.q.dot(cam.quaternion)) < 0.999995 || t - was.t > 0.12 || t < was.t) { was.p.copy(cam.position); was.q.copy(cam.quaternion); was.t = t; near(t); }
    level *= Math.exp(-dt / 5); applause *= Math.exp(-dt / 4); if (t > nextTalk) { nextTalk = t + 0.5; forget(t); if (Math.abs(level - said) > 0.02) { said = level; ctx.sound?.excitement(level); ctx.sound?.clapping(applause); } }
    if (t > nextOwn && !ctx.intro?.on) { nextOwn = t + (t - lastWord > 30 ? 5 : 12) + R() * 9; const p = people[(R() * N) | 0]; react(R() < 0.45 ? 'clap' : R() < 0.7 ? 'cheer' : 'groan', 0.3 + R() * 0.45, p, true); } // a corner of the house stirs
    count.ms = performance.now() - start;
  });

  // ---- labels: the cells along the ray, then the people in them
  const part = WHO.map((w) => PART[LINE[w]] ?? PART.citizen), o = new THREE.Vector3();
  ctx.picks.push((ray, farthest) => {
    if (!group.visible) return null; let best = farthest, hit = -1; const d = ray.direction;
    for (const c of cells) { o.set(c.x - ray.origin.x, c.y - ray.origin.y, c.z - ray.origin.z); const l = o.dot(d); if (l < -c.r || l - c.r > best || o.lengthSq() - l * l > c.r * c.r) continue;
      for (let i = c.from; i < c.to; i++) { const k = o4(i), tall = A[k + 13] & FLAG.stand ? 1.5 : 1.12, wx = A[k] - ray.origin.x, wz = A[k + 2] - ray.origin.z, flat = d.x * d.x + d.z * d.z, s = flat > 1e-4 ? (wx * d.x + wz * d.z) / flat : 0; if (s < 0.4 || s > best) continue; const y = ray.origin.y + d.y * s - A[k + 1]; if (y < 0.15 || y > tall * A[k + 5] + 0.1) continue; if ((wx - d.x * s) ** 2 + (wz - d.z * s) ** 2 < 0.27 * 0.27) { best = s; hit = i; } } }
    return hit < 0 ? null : { distance: best, part: part[who[hit]] };
  });

  // somebody else stands in for person i (src/ending/box.js): he is neither drawn nor shaded until he comes back
  const hidden = new Map(), hide = (i, on) => { const k = o4(i); if (on === hidden.has(i)) return; if (on) { hidden.set(i, [A[k + 5], A[k + 13]]); A[k + 5] = 0; A[k + 13] |= FLAG.stand; } else { [A[k + 5], A[k + 13]] = hidden.get(i); hidden.delete(i); } ib.addUpdateRange(k, 16); ib.needsUpdate = true; was.t = -9; }, looks = (i) => [A[o4(i) + 12], dye[i], A[o4(i) + 10], A[o4(i) + 11], people[i].like, people[i].grime, people[i].cut]; // looks: as put() writes them
  ctx.crowd = { react, hide, looks, count: N, people, cells, counts: count, pose, rows: A, poseNode, clock /* for src/ending/house.js */, get level() { return level; }, get visible() { return group.visible; }, show(on) { group.visible = on; was.t = -9; was.cast.set(1e4, 0, 0); if (!on) { for (const m of sets.cast) if (m) m.visible = false; ctx.redrawNear?.(); ctx.sound?.excitement(0); } }, setup: performance.now() - t0 };
  void farMesh; void said;
}

// Mean colour of the cloth and of the under-dress in each outfit's front picture, so that a wanted colour can be reached by a tint.
function measure(pc, pn, IMP) {
  const cw = pc.width / IMP.cols, ch = pc.height / IMP.rows, n = IMP.outfits.length, can = (b, k) => { const c = new OffscreenCanvas(cw * n, ch), x = c.getContext('2d', { willReadFrequently: true }); IMP.outfits.forEach((_, o) => { const cell = o * IMP.poses * IMP.az * 2 + IMP.az; x.drawImage(b, (cell % IMP.cols) * cw * k, Math.floor(cell / IMP.cols) * ch * k, cw * k, ch * k, o * cw, 0, cw, ch); }); return x.getImageData(0, 0, cw * n, ch).data; };
  const a = can(pc, 1), b = can(pn, pn.width / pc.width), res = {}, lin = (v) => (v / 255) ** 2.2, FOLD = 1.22; // FOLD: the pictures hold the shade of the folds, the cloth itself is lighter
  IMP.outfits.forEach((name, o) => { const s = { cloth: [0, 0, 0, 0, 0], other: [0, 0, 0, 0, 0] }; for (let y = Math.round(ch * 0.4); y < ch; y++) for (let x = o * cw; x < (o + 1) * cw; x++) { const i = (y * cw * n + x) * 4; if (a[i + 3] < 200) continue; const t = b[i + 2] > 215 ? s.cloth : b[i + 2] < 40 ? s.other : null; if (!t) continue; for (let c = 0; c < 3; c++) t[c] += lin(a[i + c]); t[3]++; }
    const mean = (t) => (t[3] < 40 ? null : [t[0], t[1], t[2]].map((v) => Math.max(0.01, (v / t[3]) * FOLD))); res[name] = { cloth: mean(s.cloth), other: mean(s.other) }; });
  for (const nme of OUTFITS) res[nme] ??= { cloth: null, other: null }; return res;
}

// Movable chairs for the senators: a folding stool. Attested for magistrates; that all senators had this kind is a guess.
function chairs(ctx, group, people) {
  const sit = people.filter((p) => p.flags & FLAG.chair), boxes = [], add = (x, y, z, w, h, d, tilt) => { const g = new THREE.BoxGeometry(w, h, d); if (tilt) g.rotateZ(tilt); g.translate(x, y, z); boxes.push(g); };
  for (const z of [-0.19, 0.19]) for (const s of [-1, 1]) add(0, 0.2, z + s * 0.012, 0.6, 0.035, 0.022, s * 0.68); add(0, 0.415, 0, 0.5, 0.045, 0.42); for (const s of [-1, 1]) add(s * 0.235, 0.02, 0, 0.03, 0.03, 0.42);
  const pos = [], nor = []; for (const g of boxes) { const q = g.toNonIndexed(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.75 }); m.colorNode = mix(color('#553c29'), color(GRADE[3]).mul(0.8), evidence.mul(0.82)); ctx.addSoftLight?.(m, m.colorNode); const o = new THREE.InstancedMesh(g, m, sit.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  sit.forEach((p, i) => o.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y - SEAT * (1 - p.scale), p.z), Q.setFromAxisAngle(Y, p.yaw), new THREE.Vector3(1, 1, 1)))); o.name = 'crowd chairs'; o.receiveShadow = true; o.castShadow = false; o.frustumCulled = false; group.add(o);
}
