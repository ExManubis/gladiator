// Checks the crowd against the finished building: everybody has a seat or a floor under them, feet are near the floor, and nobody
// is on a stair for walking, in an exit, on a walkway (except attendants and guards) or in a wall. Run: node tools/crowd_check.js
import { Vector3, Ray } from 'three';
import { build } from '../src/building.js';
import { collision } from '../src/mesh.js';
import { layOut, FLAG, SEAT, WHO } from '../src/crowd_seats.js';
import { PART, PARTS } from '../src/spec.js';
import { locate } from '../src/plan.js';

const t0 = Date.now(), { main } = build(), ground = collision(main), { bvh, part } = ground, t1 = Date.now(), { people, cells } = layOut({ ground }), t2 = Date.now(), ray = new Ray(), bad = {}, first = {}, by = {};
const cast = (x, y, z, dx, dy, dz, far) => { ray.origin.set(x, y, z); ray.direction.set(dx, dy, dz); return bvh.raycastFirst(ray, 2, 0, far); };
const fail = (why, p, more = '') => { bad[why] = (bad[why] ?? 0) + 1; (first[why] ??= []).length < 4 && first[why].push(`${WHO[p.who]} at x ${p.x.toFixed(2)} y ${p.y.toFixed(2)} z ${p.z.toFixed(2)} d ${locate(p.x, p.z).d.toFixed(2)} ${more}`); };
const benches = [PART.primum, PART.imum, PART.summum, PART.wood], boxes = [PART.boxN, PART.boxS], name = (h) => (h ? PARTS[part[h.faceIndex]][0] : 'nothing');
for (const p of people) {
  const w = WHO[p.who], c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = p.scale, stand = p.flags & FLAG.stand, seated = !stand, at = (x, z) => [p.x + x * c + z * s, p.z + z * c - x * s]; by[w] = (by[w] ?? 0) + 1;
  const top = stand ? p.y : p.y + SEAT * k, box = p.y > 0 && ['emperor', 'court', 'vestal'].includes(w), chair = p.flags & FLAG.chair || box;
  const h = cast(p.x, top + 0.7, p.z, 0, -1, 0, 3); if (!h) { fail('nothing below', p); continue; } const throne = w === 'emperor' || (box && !(p.flags & FLAG.chair)), gap = (chair && !throne ? top - SEAT : top) - h.point.y - (throne && top - h.point.y > 0.3 ? SEAT : 0), on = part[h.faceIndex];
  if (w !== 'emperor' /* his chair is a plain block in the walking mesh */ && Math.abs(gap) > (gap > 0 ? 0.056 + 0.035 /* the foot channel behind a seat, and a cushion */ : 0.056)) fail(gap > 0 ? 'floats' : 'sinks', p, `${gap.toFixed(3)} over ${name(h)}`);
  if (seated && !(chair ? [PART.podium, PART.arenaWall /* its top is the first row of the senators */, ...boxes] : benches).includes(on)) fail('not on a seat', p, `on ${name(h)}`);
  if (stand && ![PART.aisle, PART.walk, ...boxes].includes(on)) fail('stands in the wrong place', p, `on ${name(h)}`);
  if (seated && !(p.flags & FLAG.noRise)) { const [x, z] = at(0, 0.44 * k + 0.06 /* the walking mesh cuts corners by up to this much */), f = cast(x, p.y + 0.52 * k, z, 0, -1, 0, 3), g = f ? p.y - f.point.y : 9; if (g > (f && part[f.faceIndex] === PART.stair ? 1 : 0.26) || g < -0.12) /* the first timber row looks down on the heads of some stairs */ fail('feet far from the floor', p, `${g.toFixed(2)} over ${name(f)}`); }
  for (const [x, z, y, far] of [[1, 0, 0.62, 0.24], [-1, 0, 0.62, 0.24], [0, -1, 0.95, 0.16], [0, 1, 0.75, 0.2]]) { const q = cast(p.x, (seated ? p.y : p.y + 0.4) + y * k, p.z, x * c + z * s, 0, z * c - x * s, far); if (q) { fail('in a wall', p, `${q.distance.toFixed(2)} from ${name(q)}`); break; } }
  const roof = cast(p.x, top + 0.2, p.z, 0, 1, 0, seated ? 0.85 : 1.6); if (roof) fail('head in stone', p, name(roof));
}
const n = Object.values(bad).reduce((a, b) => a + b, 0);
console.log(`${people.length} people in ${cells.length} cells. Building ${t1 - t0} ms, places ${t2 - t1} ms, rays ${Date.now() - t2} ms`); console.log(by);
for (const k in bad) console.log(`FAIL ${k}: ${bad[k]}\n     ${first[k].join('\n     ')}`);
console.log(n ? `${n} problems` : 'all good'); process.exit(n ? 1 : 0);
