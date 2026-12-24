// What a fight leaves on two men and on the sand. Joins the parts of the gore: wounds and runs on skin (gore_skin.js), blood on cloth, metal and blades
// (gore_kit.js), drops in the air (gore_air.js) and on the ground (gore_sand.js), and how a wound bleeds (gore.js). Sweat and dust are here. docs/GORE.md
//   const m = makeMarks(hero, { ctx });   hero: from src/hero.js. Call it before the fight, it prepares new shaders.
//   bloodOf(kind, marks of the man it happened to, marks of the striker, data)   every event of a Fighter or a Bout, see feel.js
//   m.wound(part, [x, y, z], 0..1, [x, y, z] of the attacker, hit)   m.sweat(0..1)   m.dust(limbs 0..1, back 0..1)   m.blade(0..1 or hit)   m.scuff(...)   m.update(dt)   m.clear()   m.dispose()
// The materials of hero_body.js are shared by several men. Here a man gets materials of his own that are built from the same nodes; only
// a few nodes are exchanged (material.contextNode), so whatever hero_body.js changes about skin arrives here by itself.
// ctx.fight.settings.blood: 'full', 'less' or 'off', read while the fight runs. All numbers are S (assumed), judged by eye. Metres, seconds, millilitres.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, float, fwidth, mix, mx_fractal_noise_float, mx_noise_float, normalGeometry, overrideNodes, positionView, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import { openWound, meanRate, bleedAt, HEART } from '../gore.js';
import { makeSkinBlood } from '../gore_skin.js';
import { makeKitBlood } from '../gore_kit.js';
import { airBlood } from '../gore_air.js';
import { sandBlood } from '../gore_sand.js';
import { BONE } from '../arena_man.js';
import { PARTS_OF_BODY } from './kinds.js';

const SWEAT = 0.75, DUST = 0.3, SAND = [0.56, 0.44, 0.3];   // added to the sweat (0.32) and dust (0.25) every man has from hero_body.js; sand on skin
const DRAWN = 0.16;                                         // s after a stab at which the blade comes out and brings drops with it
const THROWN = { graze: 0.05, thrust: 0.18, fork: 0.08, slash: [0.3, 0.8, 1.7], deep: [0.008, 0.02], death: 0.4 }; // ml that fly at the blow; depths of a slash between the three
const BEATS = { death: [9, 2, 0.9], limb: [11, 1.3, 0.65] }; // an opened artery: beats that spurt, ml of the first one, its strength
const CAST = { speed: 6.5, wet: 0.12, ml: 0.18, most: 3 };  // m/s of the point at which a wet blade sheds drops, how wet, how much, swings until it no longer does
const SEEP = 1.2, INTO = 0.55;                              // s between two sips of the cloth over a wound, share of the blood it takes
const NEAR_GROUND = 0.12;                                   // a wound so low lies on the sand: it feeds a pool
const RICH = 2.4, SPRAY = 4;                                 // men who fight in the sun bleed faster than the resting patients the numbers of gore.js come from: how much more, for the flow and for what flies at the blow
const SPENT = { way: [[0.22, 0.25], [0.46, 0.45], [0.7, 0.3]], ml: 4 }; // the blood of a killed man runs out from under him: m from the wound and share of it that stays there; more than a living man loses, for nothing closes
const LESS = 0.35;                                          // share of the blood with the setting 'less'
const HEARD = 0.5;                                          // s between two sounds of drops
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), v3 = (c) => vec3(c[0], c[1], c[2]);
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), V = new THREE.Vector3(), Nn = new THREE.Vector3();

// A material like src, made of the same nodes, in which some nodes are exchanged: [[node, (old) => new], ...]
export function own(src, changes) {
  const k = new src.constructor(), data = src.userData; src.userData = {}; try { k.copy(src); } finally { src.userData = data; } // uniforms in userData cannot be copied
  for (const n of Object.keys(src)) if (/Node$/.test(n) && src[n]?.isNode && !k[n]) k[n] = src[n]; k.userData = { ...data };
  const list = new Map(); for (const [node, make] of changes) if (node?.isNode) { const was = list.get(node), next = was ? () => make(was()) : () => make(node); list.set(node, next); }
  k.contextNode = overrideNodes([...list].map(([n, f]) => { let made = null; return [n, () => (made ??= f())]; })); k.name = `${src.name || 'hero'} marked`; return k;
}

// The layer stands up from the skin by a fraction of a millimetre: enough for the sun to glint along its edges.
const raised = (n, height) => { const dx = positionView.dFdx(), dy = positionView.dFdy(), r1 = dy.cross(n), r2 = n.cross(dx), det = dx.dot(r1), g = det.sign().mul(height.dFdx().mul(r1).add(height.dFdy().mul(r2))); return det.abs().max(1e-9).mul(n).sub(g).normalize(); };

// ---- the bodies that catch drops: the parts of the men who fight, as capsules in the world
const byMan = new Map(), catchers = [];
function capsules(man) { return PARTS_OF_BODY.map(([, a, b, r]) => ({ man, r, from: a, to: b, a: new Float64Array(3), b: new Float64Array(3) })); }
function place(list) { for (const c of list) { const { man } = c; man.world(BONE[c.from], null, c.a); if (c.to === 'crown') { c.b[0] = c.a[0]; c.b[1] = c.a[1] + 0.17; c.b[2] = c.a[2]; } else man.world(BONE[c.to], null, c.b); } }
const setBodies = (air) => { catchers.length = 0; for (const m of byMan.values()) if (m.air === air) catchers.push(...m.body); air?.against(catchers); };

export function makeMarks(hero, { ctx = null, light = false } = {}) {
  const b = hero?.b, man = hero?.man, skin = b?.body?.geometry?.attributes?.rest ? b.body : null, T = { list: [], sweat: 0, dust: 0, back: 0, blade: 0 }, scene = !!ctx?.scene;
  const sweat = uniform(0.32), dust = uniform(0.25), fell = uniform(new THREE.Vector2()), worn = uniform(0), changed = [], base = { sweat: 0.32, dust: 0.25 }, wasSet = b?.set, put = (mesh, m) => { changed.push([mesh, mesh.material]); mesh.material = m; };
  const amount = () => { const s = ctx?.fight?.settings?.blood; return s === 'off' ? 0 : s === 'less' ? LESS : 1; }, ground = () => ctx?.arena?.sand ?? man?.y ?? 0; let much = amount();
  const sand = scene ? sandBlood(ctx) : null, blood = skin && !light && ctx?.renderer ? makeSkinBlood(hero, { ctx, bleed: (w, age, o) => bleedAt(w, age, o) * much * RICH }) : null;
  const air = scene ? airBlood(ctx, { land(x, z, ml, vx, vz, height) { sand.drop(x, z, ml, vx, vz, height, 0); }, hit(who, at, dir, ml) { const m = byMan.get(who); if (!m) return; m.blood?.splash(at, dir, ml, 0.25); m.kit?.splash(at, dir, ml, 0.25); } }) : null;

  // ---- his own materials
  if (skin && !light) {
    const s = skin.material, U = s.userData.set, at = attribute('rest', 'vec3'); if (U) { base.sweat = sweat.value = U.sweat.value; base.dust = dust.value = U.dust.value; }
    const gore = blood?.nodes({ worn }), J = (n) => b.joints[b.H.bones.indexOf(n)], knee = J('calf_l'), hand = J('hand_l'), elbow = J('lowerarm_l'), chest = J('spine_03');
    // sand that sticks to what touched the ground. Left and right are alike, so |x| serves both.
    const grit = Fn(() => { const g = float(0).toVar(); If(fell.x.add(fell.y).greaterThan(0.001), () => {
      const q = vec3(at.x.abs(), at.yz), ball = (c, x, y, z, r) => smoothstep(r, r * 0.45, q.sub(vec3(Math.abs(c.x) + x, c.y + y, c.z + z)).length()), limbs = ball(knee, 0, -0.01, 0.05, 0.14).max(ball(hand, 0.07, -0.06, 0.03, 0.19).mul(0.75)).max(ball(elbow, 0, 0, -0.04, 0.09).mul(0.7)), back = smoothstep(0.15, -0.55, normalGeometry.z).mul(smoothstep(chest.y - 0.32, chest.y - 0.18, at.y)).mul(smoothstep(chest.y + 0.26, chest.y + 0.02, at.y)).mul(smoothstep(0.3, 0.2, q.x));
      const patch = mx_fractal_noise_float(at.mul(24), 3).mul(0.75).add(mx_noise_float(at.mul(150)).mul(0.3)).add(0.6), grain = mx_noise_float(at.mul(700)).mul(0.7).add(0.5).clamp(0, 1); g.assign(smoothstep(0, 0.75, limbs.mul(fell.x).max(back.mul(fell.y)).mul(1.35).sub(patch)).mul(grain.mul(0.6).add(0.4))); }); return g.clamp(0, 0.8); })();
    // sweat beyond what hero_body.js draws: a sheen over whole muscles, and beads on it when he is worn out
    const film = smoothstep(0.15, 0.6, mx_fractal_noise_float(at.mul(vec3(13, 8, 13)), 2).mul(0.5).add(0.55)).mul(0.5).add(0.5).mul(worn).mul(s.specularIntensityNode ? s.specularIntensityNode.sub(0.45).div(0.55).clamp(0, 1) : 1).toVar() /* hair stays dull */, beads = smoothstep(0.34, 0.6, mx_noise_float(at.mul(290))).mul(smoothstep(0.35, 0.9, worn)).mul(film).mul(smoothstep(0.0012, 0.0005, fwidth(at).length())).toVar();
    const red = gore?.colour ?? ((c) => c), dull = grit.mul((gore?.wet ?? float(0)).mul(0.85).oneMinus()), via = (f, x) => (f ? f(x) : x); // sand does not lie on wet blood for long: it drinks it
    put(skin, own(s, [[U?.sweat, () => sweat], [U?.dust, () => dust], [s.colorNode, (c) => mix(red(c.rgb.mul(film.mul(-0.13).add(1))), v3(SAND), dull)], [s.normalNode, (n) => raised(via(gore?.normal, n), beads.mul(0.00035))], [s.clearcoatNormalNode, (n) => via(gore?.coatNormal, n)], [s.roughnessNode, (r) => mix(via(gore?.rough, mix(r, float(0.31), film.mul(0.75))), float(0.95), dull)], [s.clearcoatNode, (c) => via(gore?.coat, c.max(film.mul(0.75)).max(beads).clamp(0, 1)).mul(dull.oneMinus())], [s.clearcoatRoughnessNode, (r) => via(gore?.coatRough, mix(r, mix(float(0.27), float(0.13), beads), worn))]]));
    b.set = { ...wasSet, sweat, dust };
  }
  // cloth, metal, shield and weapon
  const kit = light ? null : makeKitBlood(hero, { ctx });
  if (changed.length) ctx?.warm?.(hero.root);

  // ---- what happens a little later, one thing for each picture: a blow would otherwise cost all of it at once
  const later = []; let clock = 0, heard = 0; const soon = (t, f) => later.push({ t: clock + t, f });
  const bones = b?.skeleton?.bones, inverse = b?.skeleton?.boneInverses, posed = (v, out) => { const a = skin.geometry.attributes, e = out.elements; e.fill(0); for (let k = 0; k < 4; k++) { const w = a.skinWeight.array[v * 4 + k]; if (!w) continue; const j = a.skinIndex.array[v * 4 + k]; M2.multiplyMatrices(bones[j].matrixWorld, inverse[j]); const f = M2.elements; for (let i = 0; i < 16; i++) e[i] += f[i] * w; } return out; };
  // where a wound is now, and which way it faces
  const whereIs = (w, at, out) => { const a = skin.geometry.attributes; posed(w.v, M); V.fromBufferAttribute(a.rest, w.v).applyMatrix4(M); Nn.fromBufferAttribute(a.normal, w.v).transformDirection(M); at[0] = V.x; at[1] = V.y; at[2] = V.z; out[0] = Nn.x; out[1] = Nn.y; out[2] = Nn.z; };
  const tip = [0, 0, 0], was = [0, 0, 0], swing = { v: 0, on: false, shed: 0 };

  const m = { state: T, hero, get much() { return much; }, sand, kit, blood, air, body: man ? capsules(man) : [], skin: skin?.material ?? null,
    // strength 0..1 is for calls without hit: what the fight reports (docs/GORE.md)
    wound(part, at, strength = 0.5, from = null, hit = null) {
      if (!skin || !at || !much) return null; strength = clamp(strength, 0.05, 1); const h = { wound: strength * 45, ...hit, what: part, at }, w = openWound(h), cut = blood?.wound(w, { ...h, cut: w.kind, len: w.len, depth: w.depth, from, k: strength }); if (!cut) return null;
      const r = { w, v: cut.v, age: 0, cloth: false, seep: 0, beats: 0, next: 0 }, all = h.death ? BEATS.death : BEATS.limb; if (w.artery > 0 && much === 1) r.beats = all[0]; r.all = all; T.list.push(r); if (T.list.length > 24) T.list.shift();
      soon(0, () => { r.cloth = !!kit?.soak(at, (w.kind === 'graze' ? 0.05 : 0.3 + 1.5 * strength) * much); }); return r;
    },
    // drops that fly at the blow. dir: way of the edge, axis: of the blade
    fling(w, h, r = null) {
      if (!air || much < 1) return; const k = w.kind, s = THROWN.slash, ml = k === 'slash' ? s[w.depth < THROWN.deep[0] ? 0 : w.depth < THROWN.deep[1] ? 1 : 2] : (h.death ? THROWN.death : THROWN[k] ?? 0.1), dir = h.dir ?? [0, 0, 1], more = { cut: k, axis: h.axis, len: w.len, path: h.path };
      const go = () => { let at = h.at; if (r?.age > 0) { whereIs(r, AT, OUT); at = AT; } for (const q of byMan.values()) if (q.air === air) place(q.body); air.fling(at, dir, clamp(h.speed ?? 8, 4, 10), ml * SPRAY, k === 'slash' ? 0.35 : 0.4, more); }; if (k === 'thrust' || k === 'fork') soon(DRAWN, go); else go();
    },
    sweat(v) { T.sweat = clamp(v); sweat.value = base.sweat + SWEAT * T.sweat; worn.value = T.sweat; },
    dust(v, back = 0) { T.dust = clamp(v); T.back = clamp(back); fell.value.set(T.dust, T.back); dust.value = base.dust + DUST * Math.max(T.dust, T.back); },
    blade(v) { if (!much) return; kit?.blade(v); T.blade = typeof v === 'number' ? clamp(v) : kit?.state.steel?.amount ?? 0.5; swing.shed = 0; }, // 0..1, or a blow
    // the foot or the body has pushed sand aside
    scuff(x, z, yaw, wide = 0.07, long = 0.2, k = 1) { sand?.scuff(x, z, yaw, wide, long, k); },
    soon,
    update(dt) {
      if (!(dt > 0)) return; clock += dt; const now = amount(); if (now !== much) { much = now; if (!much) { blood?.clear(); kit?.clear(); sand?.clear(); air?.clear(); T.list.length = later.length = 0; T.blade = 0; } }
      for (let i = 0; i < later.length; i++) if (later[i].t <= clock) { const [q] = later.splice(i, 1); q.f(); break; }
      air?.tick(dt); sand?.tick(dt); blood?.step(dt); kit?.step(dt); if (!much) return; const y = ground(); place(m.body);
      if (blood) { for (const d of blood.drips) shed(d, y); for (const d of blood.soaks) if (!kit?.soak([d.x, d.y, d.z], d.ml)) shed(d, y); } if (kit) for (const d of kit.drips) shed(d, y);
      for (const r of T.list) { r.age += dt;
        if (r.cloth && (r.seep -= dt) < 0) { r.seep = SEEP; const q = meanRate(r.w, r.age, man.fatigue ?? 0) * SEEP * INTO * much * RICH; if (q > 0.002) { whereIs(r, AT, OUT); kit.soak(AT, q); } }
        if (r.beats > 0 && much === 1 && (r.next -= dt) < 0) { r.next = 1 / HEART; const u = r.beats-- / r.all[0]; whereIs(r, AT, OUT); OUT[1] += 0.15; air?.spurt(AT, OUT, r.all[1] * u * u, r.all[2] * (0.25 + 0.75 * u)); } }
      if (T.blade > CAST.wet && much === 1 && air && man.tip) { for (let k = 0; k < 3; k++) { tip[k] = man.tip[k] - was[k]; was[k] = man.tip[k]; } const v = Math.hypot(...tip) / dt; if (v < 40 && v > CAST.speed && v < swing.v && !swing.on && swing.shed < CAST.most) { swing.on = true; air.cast([...was], tip.map((x) => x / (v * dt)), v, CAST.ml * 0.5 ** swing.shed++); } if (v < CAST.speed * 0.5) swing.on = false; swing.v = v; }
    },
    clear() { m.killed = null; T.list.length = later.length = 0; T.blade = 0; swing.shed = 0; blood?.clear(); kit?.clear(); air?.clear(); m.sweat(0); m.dust(0); sand?.clear(); },
    dispose() { m.clear(); byMan.delete(man); setBodies(air); blood?.dispose(); for (const [mesh, old] of changed) { if (mesh.material !== old) mesh.material.dispose(); mesh.material = old; } changed.length = 0; kit?.dispose(); if (b) b.set = wasSet; air?.release(); sand?.release(); } };
  const AT = [0, 0, 0], OUT = [0, 0, 0];
  // A man who has been killed lies on his own shield: the blood runs off the board and comes out on the side of his sword arm
  const OFF = [0, 0], arms = ['upperarm_l', 'upperarm_r'].map((n) => bones?.find((q) => q.name === n)), aside = (o) => { o[0] = o[1] = 0; if (!arms[0] || !arms[1]) return; const p = arms[0].matrixWorld.elements, q = arms[1].matrixWorld.elements, x = q[12] - p[12], z = q[14] - p[14], l = Math.hypot(x, z); if (l < 0.1) return; o[0] = x / l; o[1] = z / l; };
  // what leaves the body: it falls, or feeds a pool where he lies
  function shed(d, y) { if (!sand) return; if (d.y - y < NEAR_GROUND) { if (m.killed) { aside(OFF); for (const [far, share] of SPENT.way) sand.pour(d.x + OFF[0] * far, d.z + OFF[1] * far, d.ml * SPENT.ml * share); } else sand.pour(d.x, d.z, d.ml); } else air.fall(d.x, d.y, d.z, d.vx ?? man.vx ?? 0, d.vy ?? 0, d.vz ?? man.vz ?? 0, d.ml); if (clock > heard) { heard = clock + HEARD; ctx.sound?.event?.('drops', [d.x, y, d.z], { gain: 0.5 }); } }
  if (man) byMan.set(man, m); setBodies(air); return m;
}

// Every event of the fight that leaves blood or a scratch. hurt: marks of the man it happened to, by: marks of the striker
export function bloodOf(kind, hurt, by, d = {}) {
  if (kind === 'through') { const m = by ?? hurt; if (m?.air && m.much === 1 && m.state.blade > CAST.wet && d.at && d.dir) m.air.cast(d.at, d.dir, clamp(d.speed ?? 8, 5, 11), 0.15); return; }
  if (kind === 'block' || kind === 'parry' || kind === 'armour') { if (d.at && !d.blade) hurt?.soon(0, () => hurt.kit?.scratch(d)); return; }
  if (kind !== 'wound' && kind !== 'blow') return; if (!hurt || !d.at) return; const death = kind === 'blow' || !!d.death; if (death && hurt.killed === d.by && hurt.state.list.some((r) => r.w.death)) return; // one death is told by two events
  const strength = death ? 1 : clamp(0.15 + ((d.wound ?? 10) / 32) * 0.85), man = by?.hero?.man, a = man?.axisNow ? man.toDir(man.axisNow(AX), AX) : null, h = { ...d, death }; if (death) { hurt.killed = d.by; h.cut ??= 'thrust'; h.depth ??= 0.09; }
  h.axis ??= a ? [a[0], a[1], a[2]] : undefined; if (!h.cut && d.by?.line && BLOWS_CUT.test(d.by.line)) h.cut = 'slash'; if (d.bare === false && !death) h.cut = 'graze'; // held by padding: the skin is only scraped
  const r = hurt.wound(d.what, d.at, strength, man ? [man.x, man.chest?.[1] ?? 1.3, man.z] : null, h); if (!r) return; h.dir ??= h.axis; hurt.fling(r.w, h, r);
  by?.soon(0, () => by.blade({ ...h, cut: r.w.kind, depth: r.w.depth, len: r.w.len }));
}
const AX = new Float64Array(3), BLOWS_CUT = /^cut/;
