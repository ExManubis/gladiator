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
import { openWound, meanRate, lost, bleedAt, DRAIN, DROP_ML, HEART } from '../gore.js';
import { makeSkinBlood } from '../gore_skin.js';
import { makeKitBlood } from '../gore_kit.js';
import { airBlood } from '../gore_air.js';
import { sandBlood } from '../gore_sand.js';
import { spatter, brow, wipeBrow } from '../gore_view.js';
import { BONE } from '../arena_man.js';
import { PARTS_OF_BODY } from './kinds.js';

const SWEAT = 0.75, DUST = 0.3, SAND = [0.56, 0.44, 0.3];   // added to the sweat (0.32) and dust (0.25) every man has from hero_body.js; sand on skin
const DRAWN = 0.16;                                         // s after a stab at which the blade comes out and brings drops with it
const THROWN = { graze: 1.2, thrust: 4.5, fork: 3, slash: [4, 7, 11], deep: [0.008, 0.02], death: 9 }; // ml that fly at the blow; depths of a slash between the three
const BEATS = { death: [12, 4, 1], limb: [12, 2.6, 0.8], deep: [4, 1.6, 0.6], from: 0.03 }; // an opened artery: beats that spurt, ml of the first one, its strength. deep: a stab deeper than `from` metres pumps a few times too
const CAST = { speed: 6.5, wet: 0.12, ml: 0.7, most: 4 };  // m/s of the point at which a wet blade sheds drops, how wet, how much, swings until it no longer does
const SEEP = 1.2, INTO = 0.55;                              // s between two sips of the cloth over a wound, share of the blood it takes
const NEAR_GROUND = 0.12;                                   // a wound so low lies on the sand: it feeds a pool
const SHOWN = [24, 0.45], LOSS = 20;                          // what a player shall see of a wound: ml in the first LOSS seconds = SHOWN[0] * (ml by the numbers of gore.js) ** SHOWN[1]. The order stays true, a scratch bleeds least and an artery most, but an ordinary cut of 1 ml gives 24 and can be seen from the other side of a fight, while the worst hardly grow. Whole bouts give about four wounds a man-pair, most of them small: tools/gore/hits.mjs
const LOOK = { slash: [1.6, 0.09], graze: [1.6, 0.07], thrust: [1.25, 0.045], fork: [1, 0], gape: 1.7, most: 0.16 }; // a wound is drawn that much longer than it is, and no shorter than this, m, but nothing over `most` is made longer; and that much wider open
const SCRAPE = [3, 0.0026];                                 // a blow that padding held cuts the skin all the same if it did more harm than this: so deep, m
const CLEAR = 0.025;                                        // m off the skin at which drops are born
const LEAP = [1.5, 5, 6];                                   // ml that leap up at the blow, over the rims of the shields: a graze; a wound, and what its harm adds
const BURST = [4, 0.5, 0.75];                                // ml that spread over himself round the wound at the blow, skin, cloth, helmet and shield; how far in front of the wound they start, m; how wide
const SPENT = { ml: 2.5, every: 0.25, out: [0.07, 0.24], full: [12, 130], share: [[1, 0, 0], [0.25, 0.75, 0], [0.12, 0.5, 0.38]] }; // a killed man on the sand: more than a living man loses, for nothing closes; s between two pourings; m past his edge (body or shield) at which it comes out and gathers; ml after which it has reached the first and the second of these places; share that goes to the wound and to each of them
const LIES = { low: 0.3, moved: 0.1, settle: 2.5, far: 0.9, dirs: 24, step: 0.02, toward: 0.09 }; // m over the sand under which a wound lies, when nobody told of a fall; m he may roll and s in which he does before the way out is looked for again; how far and in how many directions; m that the way towards the man who stands before him may be longer
const PULL = { clear: 0.1, least: 0.3, most: 1.2 };        // without the event `through`: m between the wound and the weapon at which it is out, s after the blow at least and at most
const REST = { slow: 0.25, after: 1, through: 0.6, low: 0.75, wide: 0.022 }; // m/s and s after which a man counts as kneeling still: then this share of what his padding takes comes through and falls under him, off anything lower than this; how far apart the drops fall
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
  let clock = 0, died = Infinity, stuck = null, held = 0, rest = 0, owed = 0; const lies = { on: false, t: 0, wait: 0, ml: 0, at: [[0, 0], [0, 0], [0, 0]] }; // died: moment of the death blow; stuck: what happens when the blade comes out; lies: where his blood goes on the sand
  const ebbing = (w) => (w.death || clock < died ? 1 : Math.exp((died - clock) / DRAIN)); // no wound outlives his heart
  const sand = scene ? sandBlood(ctx) : null, blood = skin && !light && ctx?.renderer ? makeSkinBlood(hero, { ctx, bleed: (w, age, o) => bleedAt(w, age, o) * much * (w.rich ?? 1) * ebbing(w) }) : null;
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
  const later = []; let heard = 0; const soon = (t, f) => later.push({ t: clock + t, f });
  const bones = b?.skeleton?.bones, inverse = b?.skeleton?.boneInverses, posed = (v, out) => { const a = skin.geometry.attributes, e = out.elements; e.fill(0); for (let k = 0; k < 4; k++) { const w = a.skinWeight.array[v * 4 + k]; if (!w) continue; const j = a.skinIndex.array[v * 4 + k]; M2.multiplyMatrices(bones[j].matrixWorld, inverse[j]); const f = M2.elements; for (let i = 0; i < 16; i++) e[i] += f[i] * w; } return out; };
  // where a wound is now, and which way it faces
  const whereIs = (w, at, out) => { const a = skin.geometry.attributes; posed(w.v, M); V.fromBufferAttribute(a.rest, w.v).applyMatrix4(M); Nn.fromBufferAttribute(a.normal, w.v).transformDirection(M); at[0] = V.x; at[1] = V.y; at[2] = V.z; out[0] = Nn.x; out[1] = Nn.y; out[2] = Nn.z; };
  const tip = [0, 0, 0], was = [0, 0, 0], swing = { v: 0, on: false, shed: 0 };

  const m = { state: T, hero, killed: null, gone: false, get lies() { return lies; }, get much() { return much; }, sand, kit, blood, air, body: man ? capsules(man) : [], skin: skin?.material ?? null,
    // strength 0..1 is for calls without hit: what the fight reports (docs/GORE.md)
    wound(part, at, strength = 0.5, from = null, hit = null) {
      if (!skin || !at || !much) return null; strength = clamp(strength, 0.05, 1); const h = { wound: strength * 45, ...hit, what: part, at }, w = openWound(h), L = LOOK[w.kind], big = { ...w, len: Math.max(w.len, Math.min(w.len * L[0], LOOK.most), L[1]), gape: w.gape * LOOK.gape }, cut = blood?.wound(w, { ...h, cut: w.kind, look: big, depth: w.depth, from, k: strength }); if (!cut) return null;
      const ml = lost(w, LOSS); w.rich = ml > 0 ? Math.max(1, (SHOWN[0] * ml ** SHOWN[1]) / ml) : 1;
      const r = { w, v: cut.v, age: 0, cloth: false, seep: 0, beats: 0, next: 0 }, all = h.death ? BEATS.death : BEATS.limb; r.all = w.artery > 0 || h.death ? all : BEATS.deep; if (much === 1 && (w.artery > 0 || (w.kind !== 'graze' && w.kind !== 'slash' && w.depth > BEATS.from))) r.beats = r.all[0]; if (h.death) { died = clock; w.drawn = Infinity; r.beats = 0; } T.list.push(r); if (T.list.length > 24) T.list.shift(); brow(ctx, m, r);
      soon(0, () => { r.cloth = !!kit?.soak(at, (w.kind === 'graze' ? 1 : 3 + 6 * strength) * much); });
      if (from && air && much === 1) { for (const q of byMan.values()) if (q.air === air) place(q.body); const l = Math.hypot(from[0] - at[0], from[2] - at[2]) || 1; whereIs(r, AT, OUT); for (let k = 0; k < 3; k++) AT[k] += OUT[k] * CLEAR; air.burst(AT, [(from[0] - at[0]) / l + OUT[0], 0, (from[2] - at[2]) / l + OUT[2]], w.kind === 'graze' ? LEAP[0] : LEAP[1] + LEAP[2] * strength); }
      if (from) soon(0.03, () => { whereIs(r, AT, OUT); const p = [AT[0] + OUT[0] * BURST[1], AT[1] + 0.05, AT[2] + OUT[2] * BURST[1]], d = [-OUT[0], -0.25, -OUT[2]], q = BURST[0] * (w.kind === 'graze' ? 0.4 : 1) * much; blood?.splash(p, d, q, BURST[2]); kit?.splash(p, d, q, BURST[2]); }); return r;
    },
    // drops that fly at the blow. dir: way of the edge, axis: of the blade
    fling(w, h, r = null, now = false) {
      if (!air || much < 1) return; const k = w.kind, s = THROWN.slash, ml = k === 'slash' ? s[w.depth < THROWN.deep[0] ? 0 : w.depth < THROWN.deep[1] ? 1 : 2] : (h.death ? THROWN.death : THROWN[k] ?? 0.1), dir = h.dir ?? [0, 0, 1], more = { cut: k, axis: h.axis, len: w.len, path: h.path };
      const go = () => { let at = h.at; if (r) { whereIs(r, AT, OUT); for (let k = 0; k < 3; k++) AT[k] += OUT[k] * CLEAR; at = AT; more.path = undefined; } /* what the fight reports may lie under the skin: drops born there would stay hidden in him */ for (const q of byMan.values()) if (q.air === air) place(q.body); air.fling(at, dir, clamp(h.speed ?? 8, 4, 10), ml, k === 'slash' ? 0.35 : 0.4, more); }; if (!now && (k === 'thrust' || k === 'fork')) soon(DRAWN, go); else go();
    },
    // The blade of a death blow fills the wound until it is drawn: then it gushes. by: marks of the striker, whose point tells when, if no event does
    stick(r, h, by) { held = 0; stuck = { by: by?.hero?.man ?? null, go() { r.w.drawn = r.age; if (r.w.artery > 0 && much === 1 && !lies.on) r.beats = r.all[0]; m.fling(r.w, h, r, true); } }; },
    pull() { if (!stuck) return false; const q = stuck; stuck = null; q.go(); return true; },
    // a killed man meets the sand, and is carried off it: what lies there stays, he himself drips no more
    fall() { if (!m.killed || m.gone || lies.on) return; m.pull(); lies.on = true; lies.t = clock; lies.wait = lies.ml = owed = 0; for (const r of T.list) r.beats = 0; },
    lift() { if (!m.killed) return; m.pull(); m.gone = true; lies.on = false; T.list.length = 0; if (blood) { blood.wounds.length = 0; for (const r of blood.runs) r.V = 0; } },
    sweat(v) { T.sweat = clamp(v); sweat.value = base.sweat + SWEAT * T.sweat; worn.value = T.sweat; },
    dust(v, back = 0) { T.dust = clamp(v); T.back = clamp(back); fell.value.set(T.dust, T.back); dust.value = base.dust + DUST * Math.max(T.dust, T.back); },
    blade(v) { if (!much) return; kit?.blade(v); T.blade = typeof v === 'number' ? clamp(v) : kit?.state.steel?.amount ?? 0.5; swing.shed = 0; }, // 0..1, or a blow
    // the foot or the body has pushed sand aside
    scuff(x, z, yaw, wide = 0.07, long = 0.2, k = 1) { sand?.scuff(x, z, yaw, wide, long, k); },
    soon,
    update(dt) {
      if (!(dt > 0)) return; clock += dt; const now = amount(); if (now !== much) { much = now; if (!much) { wipeBrow(); blood?.clear(); kit?.clear(); sand?.clear(); air?.clear(); T.list.length = later.length = 0; stuck = null; T.blade = 0; } }
      for (let i = 0; i < later.length; i++) if (later[i].t <= clock) { const [q] = later.splice(i, 1); q.f(); break; }
      air?.tick(dt); sand?.tick(dt); blood?.step(dt); kit?.step(dt); if (!much) return; const y = ground(); place(m.body); rest = Math.hypot(man.vx ?? 0, man.vz ?? 0) < REST.slow ? rest + dt : 0; const still = rest > REST.after && !lies.on;
      if (m.killed && !m.gone) dead(dt, y); if (m.gone) return;
      if (blood) { for (const d of blood.drips) shed(d, y); for (const d of blood.soaks) { const k = still && d.y - y < REST.low ? REST.through : 0; if (k) under(d.x, d.y, d.z, d.ml * k, y); if (!kit?.soak([d.x, d.y, d.z], d.ml * (1 - k))) shed(d, y); } } if (kit) for (const d of kit.drips) shed(d, y);
      for (const r of T.list) { r.age += dt;
        if (r.cloth && (r.seep -= dt) < 0) { r.seep = SEEP; const q = meanRate(r.w, r.age, man.fatigue ?? 0) * SEEP * INTO * much * r.w.rich * ebbing(r.w); if (q > 0.002) { whereIs(r, AT, OUT); kit.soak(AT, q); if (still && AT[1] - y < REST.low) under(AT[0], AT[1], AT[2], q * REST.through, y); } }
        if (r.beats > 0 && much === 1 && (r.next -= dt) < 0) { r.next = 1 / HEART; const u = r.beats-- / r.all[0]; whereIs(r, AT, OUT); for (let k = 0; k < 3; k++) AT[k] += OUT[k] * CLEAR; OUT[1] += 0.35; air?.spurt(AT, OUT, r.all[1] * u * u, r.all[2] * (0.25 + 0.75 * u)); } }
      if (T.blade > CAST.wet && much === 1 && air && man.tip) { for (let k = 0; k < 3; k++) { tip[k] = man.tip[k] - was[k]; was[k] = man.tip[k]; } const v = Math.hypot(...tip) / dt; if (v < 40 && v > CAST.speed && v < swing.v && !swing.on && swing.shed < CAST.most) { swing.on = true; air.cast([...was], tip.map((x) => x / (v * dt)), v, CAST.ml * 0.5 ** swing.shed++); } if (v < CAST.speed * 0.5) swing.on = false; swing.v = v; }
    },
    clear() { wipeBrow(); m.killed = stuck = null; m.gone = lies.on = false; died = Infinity; rest = owed = 0; T.list.length = later.length = 0; T.blade = 0; swing.shed = 0; blood?.clear(); kit?.clear(); air?.clear(); m.sweat(0); m.dust(0); sand?.clear(); },
    dispose() { m.clear(); byMan.delete(man); setBodies(air); blood?.dispose(); for (const [mesh, old] of changed) { if (mesh.material !== old) mesh.material.dispose(); mesh.material = old; } changed.length = 0; kit?.dispose(); if (b) b.set = wasSet; air?.release(); sand?.release(); } };
  const AT = [0, 0, 0], OUT = [0, 0, 0];
  // ---- a killed man. His blood is poured where it would come to light: he lies on the wound, and often on his own shield
  const board = hero?.hold?.shield, corners = new Float64Array(8), local = new THREE.Matrix4(); let shielded = false;
  const shieldAt = (y) => { shielded = false; if (!board?.o?.visible || !board.box || !board.local) return; M2.multiplyMatrices(board.o.matrixWorld, local.copy(board.local).invert()); const { min, max } = board.box; let low = 9; for (let k = 0; k < 4; k++) { V.set(k === 1 || k === 2 ? max.x : min.x, k > 1 ? max.y : min.y, (min.z + max.z) / 2).applyMatrix4(M2); corners[k * 2] = V.x; corners[k * 2 + 1] = V.z; low = Math.min(low, V.y - y); } shielded = low < 0.35; };
  const covered = (x, z, y) => {
    for (const c of m.body) { if (Math.min(c.a[1], c.b[1]) - y > 0.6) continue; const ux = c.b[0] - c.a[0], uz = c.b[2] - c.a[2], t = clamp(((x - c.a[0]) * ux + (z - c.a[2]) * uz) / (ux * ux + uz * uz || 1e-9)); if (Math.hypot(x - c.a[0] - ux * t, z - c.a[2] - uz * t) < c.r + 0.02) return true; }
    if (!shielded) return false; let s = 0; for (let k = 0; k < 4; k++) { const n = ((k + 1) % 4) * 2, q = (corners[n] - corners[k * 2]) * (z - corners[k * 2 + 1]) - (corners[n + 1] - corners[k * 2 + 1]) * (x - corners[k * 2]); s += Math.sign(q); } return Math.abs(s) === 4;
  };
  // the shortest way out from under him and his shield, rather towards the man who stands before him
  function wayOut(x, z, y) {
    shieldAt(y); const by = m.killed?.man, bx = by ? by.x - x : 0, bz = by ? by.z - z : 0, l = Math.hypot(bx, bz) || 1; let best = 9, ex = 0, ez = 0, far = 0;
    for (let k = 0; k < LIES.dirs; k++) { const a = (k / LIES.dirs) * 6.2832, dx = Math.sin(a), dz = Math.cos(a); let d = 0, last = 0; for (; d < LIES.far; d += LIES.step) if (covered(x + dx * d, z + dz * d, y)) last = d; const cost = last - LIES.toward * ((dx * bx + dz * bz) / l); if (cost < best) { best = cost; ex = dx; ez = dz; far = last; } }
    const P = lies.at; P[0][0] = x; P[0][1] = z; for (let k = 1; k < 3; k++) { const d = far + SPENT.out[k - 1], off = (k - 1) * 0.05; P[k][0] = x + ex * d + ez * off; P[k][1] = z + ez * d - ex * off; }
  }
  const HAND = [0, 0, 0]; function besideBlade(by, p) { by.world(BONE.hand_r, null, HAND); let l = 0, on = 0; for (let k = 0; k < 3; k++) { HAND[k] -= p[k]; l += HAND[k] ** 2; on += HAND[k] * (AT[k] - p[k]); } on = clamp(on / (l || 1)); return Math.hypot(p[0] + HAND[0] * on - AT[0], p[1] + HAND[1] * on - AT[1], p[2] + HAND[2] * on - AT[2]); } // m between the wound and the weapon, wherever along it
  function dead(dt, y) {
    if (man.shown === false && !man.carried) return m.lift(); let r = null; for (const q of T.list) if (q.w.death) r = q; if (!r) return;
    if (stuck) { held += dt; whereIs(r, AT, OUT); const p = stuck.by?.tip; if (held > PULL.most || (held > PULL.least && p && besideBlade(stuck.by, p) > PULL.clear)) m.pull(); }
    if (!lies.on) { whereIs(r, AT, OUT); if (AT[1] - y < LIES.low) m.fall(); return; }
    owed += meanRate(r.w, r.age) * dt * much * r.w.rich * SPENT.ml; if ((lies.wait -= dt) > 0) return; lies.wait = SPENT.every; if (!sand || owed < 0.01) return;
    if (!lies.ml || clock - lies.t < LIES.settle) { whereIs(r, AT, OUT); if (!lies.ml || Math.hypot(AT[0] - lies.at[0][0], AT[2] - lies.at[0][1]) > LIES.moved) wayOut(AT[0], AT[2], y); }
    const s = SPENT.share[lies.ml < SPENT.full[0] * much ? 0 : lies.ml < SPENT.full[1] * much ? 1 : 2]; for (let k = 0; k < 3; k++) if (s[k]) sand.pour(lies.at[k][0], lies.at[k][1], owed * s[k]); lies.ml += owed; owed = 0;
  }
  // what comes through the padding of a man who kneels still, in whole drops
  let through = 0; function under(x, h, z, ml, y) { through += ml; for (let n = 0; through > DROP_ML && n < 6; n++) { const q = DROP_ML * (0.7 + 0.8 * Math.random()), a = Math.random() * 6.283, e = REST.wide * Math.sqrt(Math.random()); through -= q; sand?.drop(x + Math.sin(a) * e, z + Math.cos(a) * e, q, 0, 0, Math.max(0.02, h - y)); } }
  // what leaves the body: it falls, or feeds a pool where he lies
  function shed(d, y) { if (!sand) return; if (d.y - y < NEAR_GROUND) { if (!lies.on) sand.pour(d.x, d.z, d.ml); /* else dead() has poured it already */ } else air.fall(d.x, d.y, d.z, d.vx ?? man.vx ?? 0, d.vy ?? 0, d.vz ?? man.vz ?? 0, d.ml); if (clock > heard) { heard = clock + HEARD; ctx.sound?.event?.('drops', [d.x, y, d.z], { gain: 0.5 }); } }
  if (man) byMan.set(man, m); setBodies(air); return m;
}

// Every event of the fight that leaves blood or a scratch. hurt: marks of the man it happened to, by: marks of the striker
export function bloodOf(kind, hurt, by, d = {}) {
  if (kind === 'fall') { hurt?.fall(); return; } if (kind === 'lift') { hurt?.lift(); return; }
  if (kind === 'through') { for (const q of byMan.values()) if (q.pull()) return; /* the blade of a death blow comes out, whoever is named */ const m = by ?? hurt; if (m?.air && m.much === 1 && m.state.blade > CAST.wet && d.at && d.dir) m.air.cast(d.at, d.dir, clamp(d.speed ?? 8, 5, 11), 0.15); return; }
  if (kind === 'block' || kind === 'parry' || kind === 'armour') { if (d.at) hurt?.soon(0, () => hurt.kit?.scratch(d)); return; }
  if (kind !== 'wound' && kind !== 'blow') return; if (!hurt || !d.at) return; const death = kind === 'blow' || !!d.death; if (death && hurt.killed && hurt.state.list.some((r) => r.w.death)) return; // one death is told by two events
  const strength = death ? 1 : clamp(0.15 + ((d.wound ?? 10) / 32) * 0.85), man = by?.hero?.man, a = man?.axisNow ? man.toDir(man.axisNow(AX), AX) : null, h = { ...d, death }; if (death) { hurt.killed = d.by ?? true; h.cut ??= 'thrust'; h.depth ??= 0.09; }
  h.axis ??= a ? [a[0], a[1], a[2]] : undefined; if (!h.cut && d.by?.line && BLOWS_CUT.test(d.by.line)) h.cut = 'slash'; if (d.bare === false && !death) { h.cut = d.wound > SCRAPE[0] ? 'slash' : 'graze'; h.depth = SCRAPE[1]; } // held by padding: the skin is only scraped, or cut a little
  const r = hurt.wound(d.what, d.at, strength, man ? [man.x, man.chest?.[1] ?? 1.3, man.z] : null, h); if (!r) return; h.dir ??= h.axis; if (death) hurt.stick(r, h, by); else hurt.fling(r.w, h, r); spatter(by, hurt, h, r.w);
  by?.soon(0, () => by.blade({ ...h, cut: r.w.kind, depth: r.w.depth, len: r.w.len }));
}
const AX = new Float64Array(3), BLOWS_CUT = /^cut/;
