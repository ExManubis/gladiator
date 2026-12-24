// Games in the arena: pairs of gladiators with a referee, attendants, musicians, dust, and scenery that rises through a trapdoor.
// Who does what is in arena_fight.js, how a man moves in arena_man.js and arena_rig.js, the props in arena_props.js.
import * as THREE from 'three/webgpu';
import { loadPeople } from './people.js';
import { Man, POSES, BONE, clamp, ease } from './arena_man.js';
import { findGear, COUNT } from './arena_rig.js';
import { Games, inside } from './arena_fight.js';
import { cast, PLACES, HOLES, staffGear } from './arena_cast.js';
import { makeProps, makeShaft, THING } from './arena_props.js';
import { soleOffset, stepContact } from './sand_step.js';
import { makeDust, makeSoles, makeTracks, MARK } from './sand.js';
import { point, locate, CENTRE, ARENA, radius } from './plan.js';
import { LIFT_BAYS, LIFT_D } from './common.js';
import { outward, along } from './geom.js';
import { HYPO, PART } from './spec.js';
import { fights } from './post.js';
import { makeHero } from './hero.js';
import { heroLight } from './hero_body.js';
import { arenaEnv } from './hero_env.js';
import { loadMoves, useMoves } from './hero_moves.js';
import { sunDirection } from './sun.js';
import { sunRim } from './softlight.js';
import { makePalms } from './ending/things.js';

const HERO = 20;                          // metres within which the fine figure is drawn
const BAND_BAY = 40, BAND_D = 1.75;       // S  the musicians stand at the foot of the wall under the emperor's box, on the side away from the sun
const TRAPS = [46, 32, 54, 26];           // S  lift bays where scenery comes up, one after the other
const SCENE = { first: 25, open: 2.2, rise: 10, stay: 100, sink: 9, rest: 60 }; // S  seconds
const CLOUDY = 0.35;                      // S  m  height of the middle of the dust of a fight over the sand
const LOOKS = [{}, { skin: 0.86, hair: 0.7 }, { skin: 1.1, hair: 1.5 }];

// A figure of the people library whose bones follow a Man.
export async function makeActor(people, kind, { lods = ['hero', 'mid'], gear, tint, calm } = {}) {
  const joints = people.outfits[kind].joints, found = {}, live = await people.makeLive(kind, lods, { bones: COUNT, skinOf: (d) => { const g = findGear(d, joints); if (!found.n || d.verts > found.n) Object.assign(found, g, { n: d.verts }); return g.skin; } });
  const man = new Man(kind, joints, typeof gear === 'function' ? gear(joints) : gear ?? found, { calm }), half = THREE.DataUtils.toHalfFloat, meshes = live.meshes; if (tint) live.tint(tint); for (const m of meshes) m.visible = false;
  return { man, meshes, live, kind, near: true, on: false,
    show(on) { this.on = on; for (let i = 0; i < meshes.length; i++) meshes[i].visible = on && (meshes.length === 1 || (i === 0) === this.near); },
    level(d) { const n = this.near ? d < HERO + 1.5 : d < HERO; if (n !== this.near) { this.near = n; this.show(this.on); } },
    draw() { const a = live.data; a[0] = man.x; a[1] = man.y; a[2] = man.z; a[3] = man.yaw; man.body.write(live.rows, half); if (!man.shown) live.rows.fill(0, 0, (COUNT - 2) * 12); if (man.net) flatNet(man, live.rows, half); live.post(); } };
}
// The same for people who are seen from close by: src/hero.js. Far away they wear the light version of their kit.
async function heroActor(kind, n, gear, extra) {
  const near = await makeHero(kind, { n, gear, kit: kind, extra }); near.root.visible = false; return near;
}
function flatNet(m, rows, half) { // a net that was let go lies in a heap beside the man
  const f = (m.netAt ??= [0, 0, 0]); if (m.net === 1) { m.net = 2; m.toWorld(0.42, 0, 0.35, m.world3 ??= new Float64Array(3)); f[0] = m.world3[0]; f[1] = m.y; f[2] = m.world3[2]; } m.toBody(f[0], f[1], f[2], m.world3); const J = m.body.J, o = 52 * 12, x = J[156], y = J[157], z = J[158], s = 2.1, h = 0.11; rows.fill(0, o, o + 12); rows[o] = rows[o + 10] = half(s); rows[o + 5] = half(h); rows[o + 3] = half(m.world3[0] - x * s); rows[o + 7] = half(0.075 - (y - 0.0) * h + 0.0); rows[o + 11] = half(m.world3[2] - z * s);
}

export async function addArena(ctx) {
  const { scene, camera, player, params, bvh } = ctx, still = params?.has('still'); if (params?.has('nogames')) return;
  const people = await (ctx.people ??= loadPeople(ctx)), ray = new THREE.Ray(), down = new THREE.Vector3(0, -1, 0);
  const floor = (x, z, from, far) => { if (!bvh) return 0; ray.origin.set(x, from, z); ray.direction.copy(down); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); return h ? h.point.y : null; }, SAND = floor(-15, 8, 3, 8) ?? 0;
  const ground = (x, z, y) => (inside(x, z) > 0.1 ? SAND : floor(x, z, (y || SAND) + 0.7, 2.5) ?? y); // in the gates the floor may slope
  const all = new THREE.Group(), actors = [], byMan = new Map(); all.name = 'arena games'; scene.add(all); let shown = true, shift = 0;
  const heroes = !params?.has('oldpeople'); if (heroes) { useMoves(await loadMoves()); heroLight(Object.assign(Object.create(ctx.light), { yard: true, men: true }), arenaEnv(ctx.renderer, scene.getObjectByName('sky'), new THREE.Vector3(...sunDirection()))); }
  const rim = heroes ? sunRim(sunDirection()) : null, make = async (kind, o = {}) => { const n = actors.filter((a) => a.kind === kind).length, a = heroes ? await heroActor(kind, n, o.gear, o.extra) : await makeActor(people, kind, { gear: o.gear, tint: LOOKS[n % 3], lods: o.lods }), g = new THREE.Group(); if (a.hero) { g.add(a.root); if (a.apart) g.add(a.apart); g.traverse((m) => { if (m.isMesh) m.material.sunRimNode ??= rim; }); } else g.add(...a.meshes); await ctx.warm?.(g); all.add(g); ctx.markDynamic?.(g); a.man.y = SAND; actors.push(a); byMan.set(a.man, a); return a.man; };
  const { rosters, refs, staff } = await cast(make, 1), games = new Games({ rosters, refs, staff, places: PLACES, holes: HOLES.map((h) => ({ ...h })), ground });

  // ---- things
  const half = HYPO.liftSize / 2, props = makeProps(ctx, half), shaft = makeShaft(ctx, half), dust = makeDust(ctx, { y: SAND }), marks = makeTracks(ctx); ctx.motes = dust.motes; all.add(props.mesh); ctx.markDynamic?.(props.mesh); all.add(shaft.mesh, dust.mesh); const soles = makeSoles(SAND, ctx.mats), H1 = new THREE.Vector3(), H2 = new THREE.Vector3(); all.add(soles.mesh); ctx.markDynamic?.(soles.mesh); if (soles.bank) all.add(soles.bank);
  // where heel and ball are: the ankle stands 7 cm over the sole and 4 cm before the end of the heel, the ball bone 2 cm over it
  const stand = (a) => { const B = a.b.B; for (const q of ['l', 'r']) { H1.setFromMatrixPosition(B[`foot_${q}`].matrixWorld); H2.setFromMatrixPosition(B[`ball_${q}`].matrixWorld); const dx = H2.x - H1.x, dz = H2.z - H1.z, l = Math.hypot(dx, dz) || 1; H1.y -= 0.075; H2.y -= 0.02; H1.x -= (dx / l) * 0.012; H1.z -= (dz / l) * 0.012; H2.x += (dx / l) * 0.018; H2.z += (dz / l) * 0.018; if (Math.min(H1.y, H2.y) < SAND + 0.2) soles.add(H1, H2, 0.043); }
    lie(B); };
  // Whoever lies or kneels presses the sand with more than his feet: each limb that touches it gets the same shade and bank. Two bones, the half width of the flesh there, how far it reaches past the second
  const LIMBS = ['l', 'r'].flatMap((q) => [[`thigh_${q}`, `calf_${q}`, 0.07, 0.02], [`calf_${q}`, `foot_${q}`, 0.045, 0], [`upperarm_${q}`, `lowerarm_${q}`, 0.045, 0], [`lowerarm_${q}`, `hand_${q}`, 0.035, 0.08]]).concat([['pelvis', 'spine_03', 0.13, 0.1], ['head', 'head', 0.09, 0]]);
  const lie = (B) => { for (const [p, q, r, on] of LIMBS) { if (!B[p] || !B[q]) continue; H1.setFromMatrixPosition(B[p].matrixWorld); H2.setFromMatrixPosition(B[q].matrixWorld); H1.y -= r; H2.y -= r; if (Math.min(H1.y, H2.y) > SAND + 0.09) continue; const l = Math.hypot(H2.x - H1.x, H2.z - H1.z); if (l > 0.02) { H2.x += ((H2.x - H1.x) / l) * on; H2.z += ((H2.z - H1.z) / l) * on; } soles.add(H1, H2, r * 0.85); } };
  const band = await musicians(ctx, people, make, props, SAND, all, heroes), scenery = lift(ctx, props, shaft, games, SAND, half), T = new Float64Array(3), Z = [0, 0, 0], X = [0, 0, 0], Y = [0, 0, 0], O = [0, 0, 0];
  // puts a thing along the grip of a hand; lateral is the man's left
  function inHand(m, slot, back = 0) { m.axisNow(T); m.toDir(T, T); for (let i = 0; i < 3; i++) Z[i] = T[i]; basis(m); props.set(slot, X, Y, Z, m.mid[0] - Z[0] * back, m.mid[1] - Z[1] * back, m.mid[2] - Z[2] * back); }
  function basis(m) { const lx = Math.cos(m.yaw), lz = -Math.sin(m.yaw), k = lx * Z[0] + lz * Z[2]; X[0] = lx - Z[0] * k; X[1] = -Z[1] * k; X[2] = lz - Z[2] * k; const l = Math.hypot(X[0], X[1], X[2]) || 1; X[0] /= l; X[1] /= l; X[2] /= l; Y[0] = Z[1] * X[2] - Z[2] * X[1]; Y[1] = Z[2] * X[0] - Z[0] * X[2]; Y[2] = Z[0] * X[1] - Z[1] * X[0]; }

  // ---- what is heard, and what the feet do to the sand
  let excite = 0.2, clock = 0, tell = 0; const sound = (n, x, y, z, o) => ctx.sound?.event(n, [x, y, z], o), crowd = (k, s, x, z) => ctx.ending?.part('house')?.leads || ctx.crowd?.react?.(k, s, [x, SAND, z]) /* in the ending src/ending/house.js leads the audience */, rand = (a, b) => a + Math.random() * (b - a);
  // What every step throws up: a few low crumbs at the edge of the sole, away from it. Its own row of chances, so that the fights stay the same
  let luck = 7; const chance = (a, b) => a + ((luck = (luck * 16807) % 2147483647) / 2147483647) * (b - a);
  const crumbs = (x, z, vx, vz, n) => { for (let i = 0; i < n; i++) { const a = chance(0, 6.283), s = Math.sin(a), c = Math.cos(a), v = chance(0.15, 0.5); dust.throw(clock, x + s * 0.07, SAND + 0.012, z + c * 0.07, vx * chance(0.2, 0.7) + s * v, chance(0.35, 1.05), vz * chance(0.2, 0.7) + c * v, chance(0.0018, 0.0046)); } };
  const kick = (x, z, vx, vz, n, size) => { for (let i = 0; i < n; i++) dust.puff(clock, x + chance(-0.08, 0.08), SAND + 0.03, z + chance(-0.08, 0.08), vx * chance(0.4, 1) + chance(-0.25, 0.25), vz * chance(0.4, 1) + chance(-0.25, 0.25), size * chance(0.7, 1.25), chance(0.12, 0.4)); };
  const spray = (x, z, vx, vz, n) => { for (let i = 0; i < n; i++) dust.throw(clock, x + chance(-0.07, 0.07), SAND + 0.02, z + chance(-0.07, 0.07), vx * chance(0.3, 1.1) + chance(-0.35, 0.35), chance(0.5, 1.7), vz * chance(0.3, 1.1) + chance(-0.35, 0.35), chance(0.0016, 0.0042)); }, later = [], soon = (t, f) => later.push([clock + t, f]);
  // side: 1 the left foot, -1 the right one. Where the pairs fight the ground is loose and a print loses its edge at once, so there it is laid as if it were a little old already.
  const near = (x, z) => Math.min(...PLACES.map((p) => Math.hypot(x - p[0], z - p[1]))), foot = (x, z, e, k, t, side) => {
    // The fractional part of seed * 13.7 sets the depth in sand.js.
    // Vary the grain pattern separately from the weight of the print.
    const seed = (Math.floor(chance(0, 5)) + (side > 0 ? 8 : 1) + k * .76 + chance(.02, .22)) / 13.7;
    marks.add(MARK.foot, x, z, e, .046 * chance(.94, 1.06), .126 * chance(.97, 1.03), seed, near(x, z) < 3.4 ? t - 20 : t);
  };
  const trail = (x, z, e, n, step, bend, t) => { for (let q = 0; q < n; q++) { const s = q & 1 ? 1 : -1, w = 0.085 * rand(0.7, 1.3); if (inside(x, z) > 0.3) foot(x + Math.cos(e) * s * w + Math.sin(e) * .07, z - Math.sin(e) * s * w + Math.cos(e) * .07, e + s * 0.12 + rand(-0.07, 0.07), 0.2, t, s); const l = step * rand(0.9, 1.1); x += Math.sin(e) * l; z += Math.cos(e) * l; e += bend + rand(-0.03, 0.03); } };
  // S  what is left of the morning: men came in through both gates side by side, walked round the places of the fights, and there stepped to and fro along the line between the two
  PLACES.forEach((p, i) => {
    for (const g of [-1, 1]) for (const s of [-0.55, 0.5]) { const x = g * 38, z = s + g * 0.3, dx = p[0] - x, dz = p[1] + s * 2 - z; trail(x, z, Math.atan2(dx, dz), Math.round((Math.hypot(dx, dz) - 3.5) / 0.7), 0.7, 0, -rand(60, 190)); }
    for (let q = 0; q < 5; q++) { const a = rand(0, 6.283), r = rand(3.6, 6.4), w = q & 1 ? 1 : -1, step = rand(0.56, 0.7); trail(p[0] + Math.sin(a) * r, p[1] + Math.cos(a) * r, a + w * 1.57, 7 + Math.floor(Math.random() * 7), step, (w * step) / r * rand(0.6, 1.1), -rand(10, 170)); }
    for (let q = 0; q < 11; q++) { const l = rand(-2.9, 2.9), c = rand(-1.7, 1.7), e = p[2] + (q & 1 ? Math.PI : 0) + rand(-0.35, 0.35), x = p[0] + Math.sin(p[2]) * l + Math.cos(p[2]) * c, z = p[1] + Math.cos(p[2]) * l - Math.sin(p[2]) * c; trail(x, z, e, 2 + (q % 3), 0.5, 0, q % 3 ? -rand(80, 220) : -rand(5, 40)); if (q % 3 === 0) marks.add(MARK.drag, x, z, e + rand(-0.4, 0.4), 0.06, rand(0.14, 0.26), Math.random(), -rand(5, 120)); }
  });
  // Track the planted point independently of the heel. Turning about
  // the ball sweeps only the heel, sliding drags the whole foot.
  const planted = new Map(), drag = (x0, z0, x1, z1, w, end = .07) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    marks.add(MARK.drag, (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), w, l / 2 + end, chance(0, 1));
  };
  const slides = () => {
    for (const m of games.men) {
      if (!m.shown || !m.feet || m.aloft > .04) { planted.delete(m); continue; }
      let P = planted.get(m);
      if (!P) planted.set(m, (P = m.feet.map(() => ({ on: false }))));
      for (let i = 0; i < m.feet.length; i++) {
        const f = m.feet[i], q = P[i], d = q.on ? Math.hypot(f.x - q.x, f.z - q.z) : 0;
        if (q.on && (!f.on || d > .35)) {
          if (d > .05 && d < .8 && inside(f.x, f.z) > .2) {
            const a = soleOffset(m, i);
            drag(q.x + Math.sin(q.yaw) * a, q.z + Math.cos(q.yaw) * a, f.x + Math.sin(f.yaw) * a, f.z + Math.cos(f.yaw) * a, .055);
            kick(f.x, f.z, (f.x - q.x) * 2, (f.z - q.z) * 2, 2, .13);
            spray(f.x, f.z, (f.x - q.x) * 4, (f.z - q.z) * 4, 5);
          }
          q.on = false;
        }
        if (!f.on) continue;
        if (!q.on) { q.on = true; q.x = f.x; q.z = f.z; q.yaw = f.yaw; }
        else if (Math.abs(Math.sin((f.yaw - q.yaw) / 2)) > .17) {
          if (inside(f.x, f.z) > .2) {
            const a = soleOffset(m, i), heel = a - .075;
            const x = f.x + Math.sin(f.yaw) * heel, z = f.z + Math.cos(f.yaw) * heel;
            const oldX = f.x + Math.sin(q.yaw) * heel, oldZ = f.z + Math.cos(q.yaw) * heel;
            if (Math.abs(heel) > .05) drag(oldX, oldZ, x, z, .038, .025);
            crumbs(x, z, (x - oldX) * 7, (z - oldZ) * 7, 7);
            foot(f.x + Math.sin(f.yaw) * a, f.z + Math.cos(f.yaw) * a, f.yaw, .43, clock, i ? -1 : 1);
          }
          q.yaw = f.yaw;
        }
      }
    }
  };
  const shake = (x, z, k) => { for (const m of games.men) if (m.shown && Math.hypot(m.x - x, m.z - z) < 1.3) for (const f of m.feet ?? []) if (f.on && Math.random() < 0.3 + 0.5 * k) kick(f.x, f.z, 0, 0, 1, 0.07 + 0.06 * k); }; // a blow on the shield is felt in the feet
  // A circling fighter can plant almost sideways. Keep the print
  // under the sole and throw the sand along his travel, not his gaze.
  games.on = (kind, x, y, z, k, e, man) => {
    switch (kind) {
      case 'step': {
        const p = stepContact(man, x, z, e, k);
        sound('tread', p.x, man?.y ?? y, p.z, { gain: p.gain, rate: p.rate });
        if (inside(p.x, p.z) < .2) return;
        foot(p.x, p.z, e, p.load, clock, p.side || 1);
        const speed = p.load + .55 * p.brake, vx = p.dx * speed, vz = p.dz * speed;
        const u = p.x + p.dx * .055, w = p.z + p.dz * .055;
        if (p.brake > .35) drag(p.x, p.z, u + p.dx * .07 * p.brake, w + p.dz * .07 * p.brake, .043, .035);
        if (p.load > .55 || chance(0, 1) < p.load)
          kick(u, w, vx * .5, vz * .5, p.load > .85 ? 3 : p.load > .6 ? 2 : 1, .055 + .15 * p.load);
        if (p.load > .6) spray(u, w, vx, vz, p.load > .8 ? 6 : 3);
        crumbs(p.x, p.z, vx, vz, 3 + Math.round(p.load * 7));
        break;
      }
      case 'push':
        if (inside(x, z) < .2) return;
        kick(x, z, -k * .7, -e * .7, 3, .15); spray(x, z, -k * 1.5, -e * 1.5, 9); crumbs(x, z, -k, -e, 9);
        drag(x + k * .03, z + e * .03, x - k * .13, z - e * .13, .06);
        break;
      case 'rake': marks.add(MARK.rake, x - Math.sin(e) * 0.35, z - Math.cos(e) * 0.35, e, 0.31, 0.42, Math.random()); if (Math.random() < 0.6) kick(x, z, -Math.sin(e) * 0.4, -Math.cos(e) * 0.4, 1, 0.16); break;
      case 'shield': sound('shield', x, y, z, { gain: 0.55 + 0.4 * k }); excite = Math.min(1, excite + 0.09); shake(x, z, k); break;
      case 'clash': sound('clash', x, y, z, { gain: 0.5 + 0.35 * k }); excite = Math.min(1, excite + 0.07); break;
      case 'bash': sound('bash', x, y, z); shake(x, z, 1); excite = Math.min(1, excite + 0.14); break;
      case 'grind': sound('shield', x, y, z, { gain: 0.35, rate: 0.7 }); break;
      case 'whoosh': sound('whoosh', x, y || SAND + 1.2, z, { gain: 0.5, rate: 0.95 }); break;
      case 'miss': if (!heroes) sound('whoosh', x, y, z); crowd('groan', 0.25, x, z); break;
      case 'hurt': if (!heroes) sound('whoosh', x, y, z); sound('body', x, y, z, { delay: 0.08 }); sound('pain', x, y, z, { delay: 0.12 }); sound('habet', x, y, z, { delay: 0.5 }); crowd('stand', 0.8, x, z); excite = 0.95; break;
      case 'down': sound('fall', x, y, z, { delay: 0.55 }); crowd('cheer', 0.9, x, z); soon(0.55, () => { const m = games.men.reduce((a, b) => ((b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a)); kick(x, z, 0, 0, 9, 0.26); spray(x, z, 0, 0, 26); marks.add(MARK.body, x, z, m.yaw, 0.3, 0.55); }); break;
      case 'drop': sound(e ? 'shield' : 'clash', x, SAND, z, { gain: 0.35, rate: 0.85 }); kick(x, z, 0, 0, 4, 0.2); spray(x, z, 0, 0, 10); marks.add(MARK.body, x, z, rand(0, 6), e ? 0.26 : 0.05, e ? 0.36 : 0.3); break;
      case 'appeal': crowd('hush', 0.6, x, z); excite = 0.5; break;
      case 'mitte': sound('mitte', x, y, z); crowd('stand', 0.7, x, z); excite = 0.7; break;
      case 'release': sound('cheer', x, y, z, { gain: 0.8 }); crowd('clap', 0.8, x, z); excite = 0.75; break;
      case 'palm': sound('cheer', x, y, z, { gain: 0.9 }); crowd('cheer', 0.8, x, z); applause = 9; break;
      case 'enter': band.call(); break;
      case 'ready': sound('cornua', ...band.at); break;
      // of a bout with a player: the house on its own, k is how strongly
      case 'hush': crowd('hush', 0.7 * k, x, z); excite = 0.35; break;
      case 'clamour': crowd('stand', 0.75 * k, x, z); sound('cheer', x, y, z, { gain: 0.8 * k }); excite = 0.9; break;
      case 'groan': case 'against': crowd('groan', 0.7 * k, x, z); sound('groan', x, y, z, { gain: 0.7 * k }); break;
      case 'clap': crowd('clap', 0.7 * k, x, z); applause = 5 * k; break;
    }
  };
  games.pushed = null; let applause = 0;
  // Each foot pushes off with a direction, so the message carries it in other places than the usual ones.
  for (const m of games.men) wire(m);
  function wire(m) {
    m.emit = (k, x, z, a, b) => {
      if ((k === 'push' || k === 'step') && (!m.shown || m.aloft > .04)) return;
      if (k === 'push') games.on('push', x, 0, z, a, b);
      else games.on(k, x, 0, z, b, a, m);
    };
  }

  games.begin(); band.begin(); for (let i = 0; i < 60; i++) games.update(1 / 60, 0, 0, false);
  function step(dt) {
    clock += dt; dust.now.value = clock; const p = player?.pos, on = !!p && !ctx.fight?.on && p.y < SAND + 2.4 && p.y > SAND - 1 && inside(p.x, p.z) > -1; let n = Math.max(1, Math.ceil(dt / 0.021)); const h = dt / n; for (; n > 0; n--) { games.update(h, p?.x ?? 0, p?.z ?? 0, on); band.update(h); } scenery.update(dt, clock); slides(); for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= clock) later.splice(i, 1)[0][1](); marks.update(dt, clock); marks.shade(games.men, SAND); haze(dt);
    if (on && !player.fly) { for (const m of games.men) if (m.shown) { clear(p, m.x, m.z, 0.5); if (m.modeL === 1 && m.shieldC) before(p, m, 0.42, dt); } for (const q of band.body) clear(p, ...q); } if (on && scenery.up > 0.3) clear(p, scenery.x, scenery.z, 0.75);
    excite += (0.16 - excite) * dt * 0.12; applause = Math.max(0, applause - dt); if ((tell -= dt) < 0) { tell = 0.4; if (!ctx.fight?.on) ctx.sound?.excitement(excite); ctx.sound?.clapping(applause > 0 ? Math.min(0.8, applause * 0.25) : 0); }
  }
  // The dust that two men stir up hangs where they are and settles in half a minute when they have gone.
  function haze(dt) {
    PLACES.forEach((p, i) => { const f = fights.array[i]; let x = 0, z = 0, n = 0; for (const m of games.men) if (m.shown && m.fighter && Math.hypot(m.x - p[0], m.z - p[1]) < 6) { x += m.x; z += m.z; n++; } const k = 1 - Math.exp(-dt * 0.7), new_ = f.w < 0.01; f.y = SAND + CLOUDY; if (n) { f.x = new_ ? x / n : f.x + (x / n - f.x) * k; f.z = new_ ? z / n : f.z + (z / n - f.z) * k; } f.w += ((n > 1 ? 1 : 0) - f.w) * (1 - Math.exp(-dt / (n > 1 ? 4 : 12))); });
  }
  const clear = (p, x, z, r) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 0.01; if (d < r) { p.x = x + (dx / d) * r; p.z = z + (dz / d) * r; } };
  // out of a board the visitor goes the way it faces, not towards the man behind it
  const before = (p, m, r, dt) => { const c = m.shieldC, ex = p.x - c[0], ez = p.z - c[2], k = ex * ex + ez * ez - r * r; if (k >= 0) return; const ux = c[0] - m.x, uz = c[2] - m.z, l = Math.hypot(ux, uz) || 1, b = (ex * ux + ez * uz) / l, t = Math.min(5 * dt, Math.sqrt(b * b - k) - b); p.x += (ux / l) * t; p.z += (uz / l) * t; };
  const things = makePalms(ctx); things.arena = true; all.add(things.root); let drawn = 0; function draw() {
    const c = camera.position; soles.clear(); for (let i = 0; i < actors.length; i++) { const a = actors[i], m = a.man, on = m.shown || !!m.carried; if (a.on !== on) a.show(on); if (!on) continue; a.level?.(Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z)); a.draw(clock); if (a.hero && m.shown && Math.hypot(m.x - c.x, m.z - c.z) < 22) { a.root.updateMatrixWorld(true); stand(a); } }
    things.draw(actors, Math.min(0.1, clock - drawn), ctx.fight?.bout); drawn = clock; soles.done(); if (games.raker.shown && !games.raker.empty) inHand(games.raker, THING.rake); else props.hide(THING.rake); band.draw(basis, X, Y, Z);
  }
  // Nothing to see from outside or below: everything rests.
  const away = () => { const c = camera.position, d = locate(c.x, c.z).d; return d < 6 || (c.y < SAND - 1.2 && d > ARENA - 1); };
  let wasOn = true; const visible = () => { const on = shown && !away(); if (on !== wasOn) { wasOn = on; all.visible = on; if (!on) { ctx.sound?.clapping(0); } } return on; };
  let first = true; ctx.updates.push((dt) => { if (!visible()) return; if (ctx.fight?.paused) dt = 0; else dt *= ctx.fight?.slow ?? 1; if (dt > 0) step(dt); if (dt > 0 || first) { draw(); if (first) marks.update(9, clock); first = false; } });

  // ---- labels
  const LABEL = { referee: PART.referee, attendant: PART.attendant, musician: PART.musician }, V = new THREE.Vector3(); for (const k of ['murmillo', 'thraex', 'retiarius', 'secutor', 'hoplomachus', 'provocator']) LABEL[k] = PART[k] ?? PART.gladiator;
  const post = (r, x, y, z, wide, tall, far) => { const o = r.origin, d = r.direction, ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z; if (a < 1e-6) return -1; const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - wide * wide, q = b * b - a * c; if (q < 0) return -1; const t = (-b - Math.sqrt(q)) / a, h = o.y + d.y * t; return t > 0 && t < far && h > y && h < y + tall ? t : -1; }; void V;
  ctx.picks.push((r, far) => { if (!wasOn) return null; let best = null, d = far; const test = (x, y, z, w, h, part) => { const t = post(r, x, y, z, w, h, d); if (t > 0) { d = t; best = { distance: t, part }; } }; for (const a of actors) if (a.man.shown) test(a.man.x, a.man.y, a.man.z, 0.36, a.man.head[1] - a.man.y + 0.25, LABEL[a.kind]); band.pick(test); if (scenery.up > 0) test(scenery.x, SAND, scenery.z, 0.5, 2.1 * scenery.up, PART.scenery); return best; });

  // the other pairs load while the first ones fight
  if (!still) setTimeout(async () => { try { const more = await cast(make, 2, () => new Promise((r) => setTimeout(r, 300))); more.rosters.forEach((r, i) => { games.rosters[i].push(...r); for (const m of r.flat()) { games.men.push(m); wire(m); m.y = SAND; } }); } catch (e) { console.warn('arena: the second pairs stay away,', e.message); } }, 6000);
  ctx.arena = { kick, games, actors, marks, dust, band, scenery, props, sand: SAND, show(on) { shown = on; first = true; visible(); }, advance(s, h = 1 / 60) { for (let t = 0; t < s; t += h) step(h); draw(); }, draw, info() { let tris = props.triangles, draws = 1; for (const a of actors) for (const m of a.meshes) if (m.visible) { draws++; tris += m.geometry.index.count / 3; } return { triangles: tris, draws }; } };
}

// ---- cornu players, a trumpeter and the water organ with its player
async function musicians(ctx, people, make, props, SAND, all, heroes) {
  const c = CENTRE[BAND_BAY], at = (x, d = BAND_D) => point(c + x / radius(c, ARENA + d), ARENA + d, SAND), yaw = Math.atan2(-Math.cos(c), -Math.sin(c)), spots = [at(-2.7), at(-3.75, BAND_D + 0.25)], horns = []; if (heroes) for (let i = 0; i < 2; i++) horns.push(await make('attendant', { gear: { weapon: null, shield: null }, extra: ['musician', 'cornu'] }));
  const pair = heroes ? null : await people.makeInstanced('musician', 'mid', 2); if (pair) { pair.castShadow = true; all.add(pair); ctx.markDynamic?.(pair); } if (pair) spots.forEach((p, i) => pair.setPerson(i, { x: p[0], y: p[1], z: p[2], yaw: yaw + (i ? -0.35 : -0.2), clip: 'blow', phase: i * 1.9, skin: i ? 1.25 : 1, hair: i ? 1.6 : 1, scale: i ? 0.98 : 1.01 })); pair?.touch(); pair?.bounds();
  const tuba = await make('attendant', { gear: staffGear(0.9, 0.4), lods: ['mid'] }), player = await make('attendant', { gear: { weapon: null, shield: null }, lods: ['mid'] }), T = at(2.5), G = at(0), P = at(0.18, BAND_D - 0.86), s = Math.sin(yaw), k = Math.cos(yaw); props.set(THING.organ, [k, 0, -s], [0, 1, 0], [s, 0, k], G[0], G[1], G[2]); let blow = 0, until = 0, t = 0, play = 0; const M = [0, 0, 0.0], A = new Float64Array(3), head = BONE.head, E = new Float64Array(3); void E;
  const stand = [[...G, 0.85], [...P, 0.5], [...T, 0.5], ...spots.map((q) => [...q, 0.55])].map(([x, , z, r]) => [x, z, r]); // the visitor walks round them
  return { at: at(0, BAND_D), body: stand, call() { until = t + 9; ctx.sound?.event('signal', [T[0], SAND + 1.6, T[2]]); }, begin() { tuba.modeL = 0; tuba.base = POSES.tubaRest; tuba.place(T[0], T[2], yaw + 0.25, SAND); player.base = POSES.play; player.place(P[0], P[2], yaw, SAND); player.fidget2 = 0; horns.forEach((m, i) => { m.setBase('cornu'); m.place(spots[i][0], spots[i][2], yaw + (i ? -0.35 : -0.2), SAND); }); },
    update(h) { t += h; for (const m of horns) m.update(h); const on = t < until || (t % 47) > 38; if (on !== (tuba.base === POSES.tuba)) { tuba.setBase(on ? 'tuba' : 'tubaRest', 0.5); tuba.left(on ? 2 : 0); } blow += ((on ? 1 : 0) - blow) * Math.min(1, h * 5); tuba.update(h); play += h; player.goal && (player.watch(G[0] + Math.sin(play * 0.3) * 0.4, SAND + 0.9, G[2]), player.update(h)); player.cur[12] = -0.06 + 0.22 * Math.sin(play * 1.3) * Math.sin(play * 0.37); player.cur[21] = -0.06 + 0.22 * Math.sin(play * 1.1 + 2) * Math.sin(play * 0.41); player.cur[13] += 0.012 * Math.sin(play * 9); player.cur[22] += 0.012 * Math.sin(play * 8 + 1); },
    draw(basis, X, Y, Z) { // the mouthpiece goes to the lips, the hand holds the pipe
      const B = tuba.body, J = B.J; M[0] = 0; M[1] = 0.022; M[2] = J[head * 3 + 2] * -0 + 0.125; tuba.worldOf(head, M, A); tuba.axisNow(Z3); tuba.toDir(Z3, Z3); const ax = tuba.mid[0] - A[0], ay = tuba.mid[1] - A[1], az = tuba.mid[2] - A[2], l = Math.hypot(ax, ay, az) || 1, b = ease(clamp(blow * 1.3 - 0.15)); Z[0] = Z3[0] + (ax / l - Z3[0]) * b; Z[1] = Z3[1] + (ay / l - Z3[1]) * b; Z[2] = Z3[2] + (az / l - Z3[2]) * b; const q = Math.hypot(Z[0], Z[1], Z[2]) || 1; Z[0] /= q; Z[1] /= q; Z[2] /= q; basis(tuba); props.set(THING.tuba, X, Y, Z, (tuba.mid[0] - Z[0] * 0.4) * (1 - b) + A[0] * b, (tuba.mid[1] - Z[1] * 0.4) * (1 - b) + A[1] * b, (tuba.mid[2] - Z[2] * 0.4) * (1 - b) + A[2] * b); },
    pick(test) { for (const p of spots) test(p[0], SAND, p[2], 0.4, 2, PART.musician); test(G[0], SAND, G[2], 0.7, 1.7, PART.organ); } };
}
const Z3 = new Float64Array(3);

// ---- scenery that comes up on a lift
function lift(ctx, props, shaft, games, SAND, half) {
  const bays = TRAPS.filter((k) => LIFT_BAYS.includes(k)), list = bays.length ? bays : LIFT_BAYS, up = [0, 1, 0], Xa = [0, 0, 0], Ya = [0, 0, 0], me = { up: 0, x: 0, z: 0, state: 'rest', t: 0, n: 0 }; let next = SCENE.first, hole = null, tx, tz, ox, oz, noise = 0; const Y = SAND + 0.05;
  const hide = () => { for (const s of [THING.scene, THING.tree, THING.leafA, THING.leafB]) props.hide(s); shaft.mesh.visible = false; }; hide();
  const leaves = (o) => { const a = o * Math.PI * 0.965, c = Math.cos(a), s = Math.sin(a); for (const q of [1, -1]) { Xa[0] = c * tx; Xa[1] = q * s; Xa[2] = c * tz; Ya[0] = -q * s * tx; Ya[1] = c; Ya[2] = -q * s * tz; props.set(q > 0 ? THING.leafA : THING.leafB, Xa, Ya, [ox, 0, oz], me.x - q * tx * half, Y + 0.012, me.z - q * tz * half); } }, stage = (h) => { for (const s of [THING.scene, THING.tree]) props.set(s, [tx, 0, tz], up, [ox, 0, oz], me.x, Y + 0.012 + h, me.z); me.up = clamp(1 + h / 2.2); };
  const say = (n, g = 0.7) => ctx.sound?.event(n, [me.x, SAND - 1, me.z], { gain: g }), go = (s) => { me.state = s; me.t = 0; }, DEEP = -2.7;
  me.start = (k) => { const c = CENTRE[k], p = point(c, LIFT_D, 0), t = along(c), o = outward(c); me.x = p[0]; me.z = p[2]; tx = t[0]; tz = t[2]; ox = o[0]; oz = o[2]; shaft.place(me.x, Y - 0.006, me.z, tx, tz); shaft.mesh.visible = true; hole = { x: me.x, z: me.z, r: 1.1 }; games.holes.push(hole); say('gate', 0.4); go('open'); };
  me.update = (dt, now) => {
    me.t += dt; const t = me.t; if ((noise -= dt) < 0 && (me.state === 'rise' || me.state === 'sink')) { noise = 1.6; say(Math.random() < 0.5 ? 'chain' : 'creak', 0.6); }
    if (me.state === 'rest') { if (now > next) { const free = (k) => { const p = point(CENTRE[k], LIFT_D, 0), e = games.eye; return Math.hypot(p[0] - e.x, p[2] - e.z) > 3 && games.men.every((m) => !m.shown || Math.hypot(m.x - p[0], m.z - p[2]) > 1.6); }; const k = list[me.n % list.length]; if (free(k)) { me.n++; me.start(k); } else next = now + 3; } }
    else if (me.state === 'open') { const o = ease(t / SCENE.open); shaft.open.value = o; leaves(o); if (t > SCENE.open) { go('rise'); say('lift', 1); } }
    else if (me.state === 'rise') { const u = clamp(t / SCENE.rise), j = 0.012 * Math.sin(t * 9) * Math.sin(Math.PI * u); stage(DEEP * (1 - (u * 0.8 + 0.2 * ease(u))) + j); leaves(1); if (u >= 1) { go('stay'); stage(0); ctx.crowd?.react?.('clap', 0.4, [me.x, SAND, me.z]); } }
    else if (me.state === 'stay') { if (t > SCENE.stay) { go('sink'); say('lift', 1); } }
    else if (me.state === 'sink') { const u = clamp(t / SCENE.sink); stage(DEEP * ease(u)); if (u >= 1) { props.hide(THING.scene); props.hide(THING.tree); me.up = 0; go('close'); } }
    else if (me.state === 'close') { const o = 1 - ease(t / SCENE.open); leaves(o); shaft.open.value = o; if (t > SCENE.open) { hide(); games.holes.splice(games.holes.indexOf(hole), 1); say('gate', 0.4); go('rest'); next = now + SCENE.rest; } }
  };
  return me;
}
