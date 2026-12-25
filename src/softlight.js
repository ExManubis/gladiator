// Reads the baked soft light (see lightgrid.js) in a material. Three small 3D textures, all with the light of one
// state of the awning; drawing or taking away the awning puts the other bytes into the same textures.
import * as THREE from 'three/webgpu';
import { Loop, cameraPosition, float, faceDirection, int, min, mix, normalWorld, normalWorldGeometry, positionWorld, smoothstep, texture3D, uniform, uniformArray, varying, vec2, vec3 } from 'three/tsl';
import { GRID, SKY, SUNLIGHT, RANGE, LAMP_COLOUR } from './lightgrid.js';
import { ARENA_Y, RING } from './spec.js';
import { ringAt } from './oval.js';
import { gateLight } from './intro/set.js';

export const lampPower = uniform(3.2);
// The baked grid predates the portable lamps. Approximate the first diffuse
// reflection from the stone behind each bracket for moving figures, and
// model faces by the side that is turned to a flame.
export const passageLamps = [0,1,2,3].map(() => uniform(new THREE.Vector4()));
const OIL = { key: 3.3, fill: .3 }; // S  light on the side turned to a lamp, and what the vault throws back all round
function reflectedOil(n) {
  let total = float(0);
  for (const lamp of passageLamps) {
    const delta = lamp.xyz.sub(positionWorld).toVar();
    const r2 = delta.dot(delta).toVar();
    // The wrap stands for the size of the lit wall round the flame.
    const face = delta.dot(n).div(r2.sqrt()).mul(.8).add(.2).max(0).pow(1.35).mul(OIL.key).add(OIL.fill);
    total = total.add(lamp.w.mul(face).div(r2.mul(.3).add(1)));
  }
  const across = smoothstep(2.6,1.8,positionWorld.z.abs());
  return vec3(1,.65,.38).mul(total).mul(across);
}
const V = (c, k = 1) => vec3(c[0] * k, c[1] * k, c[2] * k);

export function lightGrid(states) {
  const [x, y, z] = GRID.size, make = (data) => { const t = new THREE.Data3DTexture(data, x, y, z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  const g = { states, on: 0, sky: make(states[0].sky), bounce: make(states[0].bounce), dir: make(states[0].dir) };
  g.slim = (load) => { states[1] = null; states[0].dir = null; g.dir.source.data = { ...g.dir.image, data: null }; g.load = load; }; // on phones: only what at() reads stays in ordinary memory, load() reads the file again
  g.show = (awning, got = null) => { const s = awning ? 0 : 1; g.wish = s; if (s === g.on) return; if (g.load && !got) { g.load().then((two) => { if (g.wish === s) g.show(awning, two); }).catch((e) => console.warn('light:', e.message)); return; } if (got) { states[1 - s] = null; states[s] = got[s]; } g.on = s; for (const k of ['sky', 'bounce', 'dir']) { g[k].image.data = states[s][k]; g[k].needsUpdate = true; } };
  // Light at a point, for code that is not a shader: { sky, bounce, lamp } as brightness averaged over all directions.
  g.at = (p) => { const c = [p.x, p.y, p.z].map((v, i) => Math.max(0, Math.min(GRID.size[i] - 1, Math.round((v - GRID.min[i]) / GRID.cell)))), o = (c[0] + x * (c[1] + y * c[2])) * 4, s = states[g.on], q = (v) => (v / 255) ** 3; return { sky: q(s.sky[o + 3]) * RANGE.sky, bounce: (q(s.bounce[o]) * 0.21 + q(s.bounce[o + 1]) * 0.72 + q(s.bounce[o + 2]) * 0.07) * RANGE.bounce, lamp: q(s.bounce[o + 3]) * RANGE.lamp }; };
  return g;
}

// How much light from a soft field reaches a surface with normal n (1 = the average over all directions).
// dir is the main direction, its length says how one-sided the light is. After Geomerics' non-linear reading of first-order light.
function towards(dir, n) {
  const s = dir.length().clamp(0.001, 0.97).toVar(), q = dir.dot(n).div(dir.length().max(0.001)).mul(0.5).add(0.5).clamp(0.001, 1), a = s.oneMinus().div(s.add(1));
  return a.add(a.oneMinus().mul(s.mul(2).add(2)).mul(q.pow(s.mul(2).add(1))));
}

// The open arena. The grid holds one tone of light for each metre, mostly light that came back from warm stone, and hardly a direction, so shade there
// was one flat brown. In truth it comes from two sides. What looks up sees the open sky and is cool. The other side is sunlit sand: beside it the
// light comes from below, warm and strongest near the ground; far from it, in the shade of the building, it comes level across the arena, so that
// what is turned to the sunny half is warm and bright and what is turned away falls dark.
// day: the light without lamps, n: the normal. The amount in the middle is that of the grid. Used for sand, arena wall, gates, men and dust (a grid with yard: true).
const COOL = [0.9, 0.985, 1.24], WARM = [1.15, 0.972, 0.77], SUNNY = [-10, 0], RISE = 1.4; // S  colours of about equal brightness; x, z  middle of the sand that lies in the sun; m  height at which the light from the sand beside a thing has fallen to a third
export function yardShade(day, n, height = positionWorld.y.sub(ARENA_Y)) {
  const l = day.dot(vec3(0.21, 0.72, 0.07)).toVar(), way = vec2(...SUNNY).sub(positionWorld.xz), across = n.xz.dot(way.div(way.length().add(3))).toVar(), up = n.y.mul(0.5).add(0.5).toVar(), beside = smoothstep(0.7, 2, l).toVar(); // beside: 1 with sunlit sand at one's feet, 0 deep in the shade
  const warm = mix(across.mul(0.5).add(0.5).pow(1.6).mul(up.mul(-0.35).add(1.3)), up.oneMinus().mul(1.15).mul(height.max(0).div(-RISE).exp().mul(0.75).add(0.25)), beside).toVar(), cool = up.mul(up).mul(mix(float(0.66), float(1.2), beside));
  return V(WARM).mul(warm).add(V(COOL).mul(cool)).add(day.div(l.max(1e-3)).mul(0.18)).mul(l);
}

// Men on the sand. Sunlit sand sends back a third of the sun, and it lies all round a man, so that what looks down on him (jaw, chest, belly, the inside of an arm) gets
// more light than what looks up: warm from below, cool from the sky above, and level from the stands that lie in the sun, which are those across from it. The old
// rule let the light from below die within a man's height, as if only the sand between his feet were lit; belly and chest fell dark. The sand reaches to the wall, so it
// hardly weakens; only right at the ground does the man's own shade take part of it. sunny: how much of the sand near him lies in the sun, as the grid knows it. In the shade the rule of the yard stays.
const LOW = [1.27, 0.965, 0.55], STANDS = [1.07, 0.985, 0.88], OUT = [-0.995, -0.105], MEN = { low: 2.5, stands: 1.1, sky: 1.65, own: 0.7, tall: 0.55, shade: 0.4 }; // S  colours of about equal brightness; OUT: x, z  level, away from the sun; shares by eye: more than the sun would give by the numbers, because the film curve presses the dark half together
const HIGH = [0.89, 0.995, 1.21]; // S  the open sky over the arena, a little bluer than the mean; as blue as it is, tanned skin went mauve
export function manShade(day, n) {
  const l = day.dot(vec3(0.21, 0.72, 0.07)).toVar(), sunny = smoothstep(0.8, 1.7, l).toVar(), up = n.y.mul(0.5).add(0.5).toVar(), h = positionWorld.y.sub(ARENA_Y).max(0), level = n.xz.dot(vec2(...OUT)).mul(0.5).add(0.5);
  // Each of the three falls off quickly from its own side, or belly, chest and shoulder come out alike and the body is flat. On the side away from the sun a man's own shadow lies on the sand before him: there the light from below is weak at the shins and the foot of the shield, and grows with the height.
  const lit = V(LOW, MEN.low).mul(up.oneMinus().pow(1.6)).mul(h.div(-MEN.tall).exp().mul(level).mul(-MEN.own).add(1)).add(V(STANDS, MEN.stands).mul(level.pow(3))).add(V(HIGH, MEN.sky).mul(up.pow(1.6))).toVar();
  // In the shade the open sky is the strongest light a man has: it falls on what looks up and out, and leaves the hollows to the sand.
  return mix(yardShade(day, n, h).add(V(HIGH, MEN.shade).mul(up.pow(1.6)).mul(l)), lit.mul(l), sunny);
}

// Skin, hair, cloth and metal send much more of the sun on when it comes from behind and only grazes them: down, sweat and dust light up along the edge. The sun of three.js knows
// this for smooth things only. This is what the sun is multiplied by on men (material.sunRimNode, read in src/shadows.js), so it is there only where the sun really falls.
const RIM = 8.9; // S  how many times brighter the very edge gets with the sun before the eye
export function sunRim(sun) { const see = positionWorld.sub(cameraPosition).normalize().toVar(); return normalWorld.dot(see).abs().oneMinus().pow(1.8).mul(smoothstep(-.26,.78,see.dot(vec3(...sun)))).mul(RIM).add(1); }

// off: how far in front of the surface to read. n: the normal, bumps included.
// Returns light: everything together, as light falling on the surface. { sky, sun } hold the same light in the
// units that materials.js used before, so that skyLight*sky + sunBounce*sun gives it too.
// away: read this much further off, for reflections.
export function softLight(grid, off = GRID.off, n = normalWorld, away = null, vertexGrid = false) {
  if (grid.men) away ??= vec3(0, positionWorld.y.negate().add(ARENA_Y + 1.35).clamp(0, 1.35), 0); // the lowest cell lies half in the ground and holds half the light: legs were twice as dark as chests. Men read above it
  const front = vertexGrid ? normalWorldGeometry : normalWorldGeometry.mul(faceDirection), at = (away ? positionWorld.add(away) : positionWorld).add(front.mul(Math.min(off, GRID.off))).sub(vec3(...GRID.min)).div(GRID.cell).add(0.5).div(vec3(...GRID.size)).toVar();
  // Skin plus wound, reflection and shadow maps can exceed 16 fragment
  // samplers. Interpolate the metre-scale grid across the dense skin mesh.
  // Its outward normal is available before rasterization, unlike faceDirection.
  // Keep directional lighting per pixel so pores and cuts still catch the light.
  const read = map => vertexGrid ? varying(texture3D(map, at).level(0)) : texture3D(map, at);
  const a = read(grid.sky), b = read(grid.bounce), c = read(grid.dir), open = (v) => v.sub(128 / 255).mul(255 / 120);
  const shut = gateLight().toVar(), sky = a.a.mul(a.a).mul(a.a).mul(RANGE.sky * Math.PI).mul(shut).mul(towards(open(a.rgb), n)), bounce = b.rgb.mul(b.rgb).mul(b.rgb).mul(RANGE.bounce * Math.PI).mul(shut).mul(towards(open(c.rgb), n)), lamp = b.a.mul(b.a).mul(b.a).mul(RANGE.lamp).mul(lampPower);
  let day = V(SKY.colour).mul(sky).add(bounce); if (grid.men) day = manShade(day, n).add(reflectedOil(n)); else if (grid.yard) day = yardShade(day, n); const inside = day.add(V(LAMP_COLOUR).mul(lamp));
  // beyond the grid: open sky above, sunlit ground below
  const up = n.y.mul(0.5).add(0.5), outside = V(SKY.colour, SKY.power).mul(up).add(V([0.44, 0.38, 0.3], SUNLIGHT.power * 0.42).mul(up.oneMinus()).mul(0.8));
  const edge = (v) => smoothstep(0, 0.02, v).mul(smoothstep(0, 0.02, v.oneMinus())), light = mix(outside, inside, edge(at.x).mul(edge(at.z)).mul(edge(at.y.max(0.5)))).toVar();
  return { light, day, lamp, at, sky: float(0), sun: light.div(vec3(4.2, 3.906, 3.36)) };
}
// The light of the lamps is baked without a direction, so everything it falls on looks flat. This compares the lamp light a step off
// along the normal with the light here: faces turned to a lamp gain, faces turned away lose. Returns what to add to light.
export function lampSide(grid, soft, n = normalWorld, reach = 1.5) {
  const v = texture3D(grid.bounce, soft.at.add(n.mul(vec3(...GRID.size.map((s) => reach / (s * GRID.cell)))))).a, there = v.mul(v).mul(v).mul(RANGE.lamp).mul(lampPower), k = there.add(0.012).div(soft.lamp.add(0.012)).pow(0.85).clamp(0.3, 2.1);
  return V(LAMP_COLOUR).mul(soft.lamp).mul(k.sub(1));
}
// The same for the senators' corridor, where the lamps hang in a row and their places are known: each gives a pool of light under it that falls off with the
// square of the distance, and dark between two of them. spots is filled by interior-rooms.js; what is not used lies far away. Costs no reading of a texture.
export const POOLS = 20, spots = uniformArray(Array.from({ length: POOLS }, () => new THREE.Vector3(0, -900, 0)), 'vec3');
export function lampPools() {
  const E = vec3(0).toVar(), F = float(0).toVar(), near = float(900).toVar();
  Loop({ start: int(0), end: int(POOLS), type: 'int', condition: '<' }, ({ i }) => { const d = spots.element(i).sub(positionWorld).toVar(), q = d.dot(d).toVar(), k = float(1).div(q.add(0.7)).toVar(); E.addAssign(d.mul(k).mul(q.add(0.01).inverseSqrt())); F.addAssign(k); near.assign(min(near, d.xz.dot(d.xz))); });
  const R = ringAt(), at = R.outer.sub(R.r), here = smoothstep(RING.IV[0] - 0.5, RING.IV[0] - 0.2, at).mul(smoothstep(RING.IV[1] + 0.5, RING.IV[1] + 0.2, at)); // the same slabs line the gate passages, which have lamps of their own
  return { near, light: (n, lamp) => V(LAMP_COLOUR).mul(lamp).mul(here).mul(E.dot(n).max(0).mul(0.86).add(F.mul(0.14)).mul(13).pow(0.45).mul(1.25).clamp(0.62, 1.9).sub(1)) };
}
