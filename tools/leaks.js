// Looks for places where you see behind the stone: from many standing points, rays that first meet the back of a
// drawn face, or that fall out of the building below ground or from a closed room. Run: node tools/leaks.js [part of name]
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { build } from '../src/building.js';
import { addInterior } from '../src/interior-detail.js';
import { point, CENTRE, EDGE, radius, ARENA, fromShort } from '../src/plan.js';
import { D, LEVEL, MOUTH, EXIT_LOW, EXIT_HIGH, SENATOR_BAYS, BOX_STAIR_BAYS, WOOD_EXITS, BOX_Y, gateFloor } from '../src/seating.js';
import { FLOOR, HYPO, L1, V_FLOOR, ARENA_Y } from '../src/spec.js';
import { has, isUp, isBack, HY } from '../src/common.js';
import { UNDER } from '../src/building.js';

const { main, awning } = build(), pos = [], tag = [], names = [];
const put = (name, a) => { names.push(name); for (let i = 0; i < a.length; i++) pos.push(a[i]); for (let i = 0; i < a.length / 9; i++) tag.push(names.length - 1); };
for (const b of [main, awning]) for (const [k, g] of Object.entries(b.groups)) if (!k.startsWith('solid:')) put(k, g.pos);
const thin = /cloth|purple|red2|net|straw|flame|numeral|water|earth/;
addInterior({ THREE, picks: [], mats: new Proxy({}, { get: (o, k) => (o[k] ??= Object.assign(new THREE.MeshBasicMaterial(), { name: k })) }), scene: { add(o) { const g = o.geometry.toNonIndexed().attributes.position.array, n = o.count ?? 1, m = new THREE.Matrix4(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { const out = new Float32Array(g.length); if (o.isInstancedMesh) o.getMatrixAt(i, m); for (let q = 0; q < g.length; q += 3) { v.set(g[q], g[q + 1], g[q + 2]).applyMatrix4(m); out[q] = v.x; out[q + 1] = v.y; out[q + 2] = v.z; } put(`${o.name} [${o.material.name}]`, out); } } } });
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); const bvh = new MeshBVH(geo, { indirect: true });
const spots = [], at = (n, k, x, d, y, closed) => { const c = CENTRE[((k % 80) + 80) % 80]; spots.push([n, k, point(c + x / radius(c, d), d, y + 1.62), closed]); };
for (let k = 0; k < 80; k += 1) {
  const j = fromShort(k); for (const x of [0, 1.6]) {
    at('corridor I', k, x, 5.2, L1); at('corridor II', k, x, 12.1, L1); at('corridor III', k, x, 32.3, L1, true); at('second I', k, x, 5.2, FLOOR.two); at('second II', k, x, 12.1, FLOOR.two); at('upper level', k, x, 13.2, FLOOR.twoUpper); at('third I', k, x, 5.2, FLOOR.three); at('third II', k, x, 13.2, FLOOR.three); at('attic passage', k, x, 4.7, LEVEL.attic.y);
    if (j < 19) { at('corridor IV', k, x, 45.8, L1, true); at('corridor V', k, x / 2, 51.4, V_FLOOR, true); } for (const w of ['walk1', 'walk2', 'walkIn', 'walk3', 'walk4']) at(w, k, x, D(LEVEL[w].s + 0.5), LEVEL[w].y); at('gallery', k, x, 4, FLOOR.colonnade); at('arena edge', k, x, ARENA + 2, ARENA_Y); }
  const stair = (n, q) => { for (const t of [0.1, 0.4, 0.7, 0.95]) at(n, k, 0, D(q.sBase + (q.sTop - q.sBase) * t), q.yBase + (q.yTop - q.yBase) * t); };
  if (EXIT_LOW.includes(k)) stair('stair to seats', MOUTH.primum); if (EXIT_HIGH.includes(k)) { stair('stair to seats', MOUTH.imum); at('stair to seats', k, 0, 18, FLOOR.two); } if ([...SENATOR_BAYS, ...BOX_STAIR_BAYS].includes(k)) stair('senators stair', MOUTH.senator);
  if (WOOD_EXITS.includes(k)) { stair('stair to wood', MOUTH.wood); at('stair to wood', k, 0, 11.1, MOUTH.wood.yBase); at('door in high wall', k, 0, 12, FLOOR.three); for (const s of [-1, 1]) at('stair to wood', k, s * 2.8, 11.1, FLOOR.three + 1.3); }
  if (isUp(k) || isBack(k)) { at('mezzanine', k, 0, 27.3, FLOOR.mezzanine); for (const t of [0.2, 0.5, 0.8]) at('ground stair', k, 0, 14.9 + 10.9 * t, isUp(k) ? L1 + 6.7 * t : FLOOR.two - 5.92 * t); }
  if (has('straight', k)) for (const t of [0.1, 0.4, 0.7, 0.95]) at('long stair', k, 0, 14.9 + 15.4 * t, FLOOR.two - 12.62 * t);
  if (has('turning', k)) { at('turning stair', k, 0, 19.3, FLOOR.two + 3.1); at('turning stair', k, -1, 16.5, FLOOR.two + 1.4); at('turning stair', k, 1, 16.5, FLOOR.two + 4.8); }
}
for (const k of [0, 40]) for (const x of [-3, 0, 3]) for (const s of [1.5, 3.5]) at('box', k, x, D(s), BOX_Y); for (const k of [20, 60, 0, 40]) for (const d of [20, 26, 39]) at('axis entrance', k, 0, d, L1); for (const k of [20, 60]) for (const s of [2, 5.3]) at('gate passage', k, 0, D(s), gateFloor(D(s)));
for (let x = -30; x <= 30; x += 3) for (const z of [0, 4, -4, 7, -7, 10, -10, 13, -13]) if (Math.abs(x) + Math.abs(z) < 32) spots.push(['underground', x, [x + 0.4, HYPO.floor + 1.62, z], true]);
for (let k = 0; k < 80; k += 2) if (fromShort(k) < 17) at('underground', k, 0, HY + 2.6, HYPO.floor, true);
const ray = new THREE.Ray(), found = new Map(), only = process.argv[2]; let shots = 0, stone = 0;
for (const [name, k, p, closed] of spots) { if (only && !name.includes(only)) continue; const mine = []; for (let i = 0; i < 400; i++) {
  const y = 1 - (2 * (i + 0.5)) / 400, r = Math.sqrt(1 - y * y), a = i * 2.399963 + k; ray.origin.set(...p); ray.direction.set(r * Math.cos(a), y, r * Math.sin(a)); shots++; const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0.02, 400);
  let what = null; if (!h) { if (y < -0.02 || closed) what = 'nothing'; } else { const n = names[tag[h.faceIndex]]; if (h.face.normal.dot(ray.direction) > 0.02 && !thin.test(n)) what = `back of ${n}`; }
  if (what) mine.push([what, h]); }
  if (mine.length > 220) { stone++; continue; } // this point is inside a wall
  for (const [what, h] of mine) { const key = `${name}: ${what}`, f = found.get(key) ?? { n: 0, eg: [] }; f.n++; if (f.eg.length < 3) f.eg.push(`from ${k} [${p.map((v) => v.toFixed(1))}] to ${h ? h.point.toArray().map((v) => v.toFixed(2)) : 'the open'}`); found.set(key, f); } }
console.log(`${spots.length} standing points, ${shots} rays, ${stone} points inside stone`); for (const [k, f] of [...found].sort((a, b) => b[1].n - a[1].n).slice(0, 45)) console.log(f.n, k, '\n     ', f.eg.join('\n      '));
