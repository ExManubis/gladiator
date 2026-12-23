// The valley around the building. surroundings() adds what you can walk on and bump into to the static mesh;
// addCity() builds what you see: hills, streets, houses, monuments, trees, water and smoke, all drawn with few calls.
import { FACADE as F, PART } from './spec.js';
import { point, arc } from './plan.js';
import { TAU, start } from './common.js';
import { Builder } from './geom.js';
import { geometry, pieces, clusters } from './mesh.js';
import { height, META, ROADS, PADS, inPad, road, outside, RING_ROAD, ringPoint, random, TYPES } from './city/plan.js';
import { HOUSES } from './city/plots.js';
import { CASTERS } from './city/sunmap.js';
import { monuments, streetThings, BLOCKS, RAMPS } from './city/monuments.js';

const WALK = 252, CELL = 6;                 // half size of the ground you can walk on, metres; size of its squares
const PIT = 12;                             // the ground stops this far inside the edge of the paving
const slope = (x, z) => { const e = 1.5, a = height(x - e, z) - height(x + e, z), b = height(x, z - e) - height(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, (2 * e) / l, b / l]; };
// Things standing about on the far side of the road and in front of the shops: [kind, x, z, turn]. All S.
export const PLACES = (() => { const r = random(3), o = [], at = (deg, d) => ringPoint((deg * Math.PI) / 180, d);
  for (const [a, k] of [[62, 'stall'], [66, 'stall'], [70, 'jars'], [74, 'stall'], [84, 'cart'], [97, 'stall'], [101, 'boxes'], [104, 'stall'], [118, 'cart'], [-38, 'stall'], [-34, 'stall'], [-31, 'jars'], [-46, 'cart'], [-62, 'stall'], [-66, 'stall'], [-70, 'boxes'], [-112, 'stall'], [-116, 'stall'], [-120, 'jars'], [-134, 'cart'], [-138, 'stall'], [12, 'stall'], [-14, 'stall'], [-18, 'boxes'], [28, 'cart'], [172, 'bench'], [186, 'bench'], [-80, 'bench'], [-100, 'bench'], [52, 'jars'], [109, 'jars']]) { const p = at(a, RING_ROAD[1] - (k === 'cart' ? 3.2 : 1.1) - r() * 0.8); o.push([k, p[0], p[1], (a * Math.PI) / 180 + Math.PI / 2 + (r() - 0.5) * (k === 'cart' ? 0.7 : 0.16)]); } return o; })();

// Boundary posts. Height and distance after the five that stand; section, taper, worn edges and the two sockets are S.
const POST = { h: 1.75, gap: 3.4, foot: [0.25, 0.18], head: [0.215, 0.15], edge: 0.03, sockets: [0.62, 1.3], socket: 0.055, chip: 0.05 };
export const POSTS = []; // where they stand
function post(b, phi, d) {
  const o = point(phi, d), i = point(phi, d + 1), q = [i[0] - o[0], 0, i[2] - o[2]], u = [-q[2], 0, q[0]], [a, c] = POST.foot, [e, f] = POST.head, m = 'cippus', P = (x, y, z) => [o[0] + u[0] * x + q[0] * z, y, o[2] + u[2] * x + q[2] * z], D = (x, y, z) => [u[0] * x + q[0] * z, y, u[2] * x + q[2] * z], t = PART.cippus, k = POST.edge, H = POST.h, top = H - k, h = POST.socket;
  const r = random(Math.round(phi * 1000) + 7), ys = [...new Set([-0.1, 0.25, 0.45, ...POST.sockets.flatMap((v) => [v - h, v + h]), 0.85, 1.05, 1.5, top])].sort((x, y) => x - y), w = (y, r0, r1) => r0 + ((r1 - r0) * y) / top;
  // worn corners: a few have lost a chip, most of all near the top and where carts pass
  const cut = [0, 1, 2, 3].map(() => ys.map((y) => k * (0.55 + r() * 0.7) + (r() > 0.8 ? POST.chip * r() * (y > 1.2 ? 1.2 : 0.7) : 0))), K = (sx, sz, j) => cut[(sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)][j], X = (y) => w(y, a, e), Z = (y) => w(y, c, f), off = r() * 3;
  for (let j = 0; j + 1 < ys.length; j++) { const y0 = ys[j], y1 = ys[j + 1], hole = POST.sockets.some((v) => Math.abs((y0 + y1) / 2 - v) < 0.01);
    for (const s of [-1, 1]) { // broad faces: s 1 looks at the building and has the sockets for a barrier
      const L = (g, l, y) => g * (X(y) - K(g, s, l)), z = (y) => s * Z(y), F = (l, r_) => b.quad(m, t, P(l[0], y0, z(y0)), P(r_[0], y0, z(y0)), P(r_[1], y1, z(y1)), P(l[1], y1, z(y1)), D(0, 0, s), [[l[0] + off, y0], [r_[0] + off, y0], [r_[1] + off, y1], [l[1] + off, y1]]), A = [L(-1, j, y0), L(-1, j + 1, y1)], B = [L(1, j, y0), L(1, j + 1, y1)];
      if (s > 0 && hole) { F(A, [-h, -h]); F([h, h], B); const z0 = Z(y0), z1 = z0 - 0.09, S = [1, 0.3, 0.3, 1], small = [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]; b.quad(m, t, P(-h, y0, z1), P(h, y0, z1), P(h, y1, z1), P(-h, y1, z1), D(0, 0, 1), small, [], [0.2, 0.2, 0.2, 0.2]); for (const g of [-h, h]) b.quad(m, t, P(g, y0, z0), P(g, y0, z1), P(g, y1, z1), P(g, y1, z0), D(-g, 0, 0), small, [], S); b.quad(m, t, P(-h, y0, z0), P(-h, y0, z1), P(h, y0, z1), P(h, y0, z0), D(0, 1, 0), small, [], S); b.quad(m, t, P(-h, y1, z0), P(-h, y1, z1), P(h, y1, z1), P(h, y1, z0), D(0, -1, 0), small, [], S); } else F(A, B);
      const M = (g, l, y) => g * (Z(y) - K(s, g, l)), V = [[M(-1, j, y0), y0], [M(1, j, y0), y0], [M(1, j + 1, y1), y1], [M(-1, j + 1, y1), y1]]; b.quad(m, t, ...V.map(([v, y]) => P(s * X(y), y, v)), D(s, 0, 0), V.map(([v, y]) => [v + off + 1, y])); // narrow side
      for (const g of [-1, 1]) { const E = (l, y) => [P(s * X(y), y, g * (Z(y) - K(s, g, l))), P(s * (X(y) - K(s, g, l)), y, g * Z(y))], [p0, p1] = E(j, y0), [p3, p2] = E(j + 1, y1); b.quad(m, t, p0, p1, p2, p3, D(s, 0, g), [[off, y0], [off + 0.05, y0], [off + 0.05, y1], [off, y1]]); }
    } }
  const n = ys.length - 1, I = (sx, sz) => [[sx * e, sz * (f - K(sx, sz, n))], [sx * (e - K(sx, sz, n)), sz * f]], lid = [...I(-1, -1), ...I(1, -1).reverse(), ...I(1, 1), ...I(-1, 1).reverse()], G = lid.map(([x, z]) => [x * (1 - (k * 1.6) / e), z * (1 - (k * 1.4) / f)]), U = ([x, z]) => [x + off, z];
  for (let v = 0; v < 8; v++) { const p = lid[v], g = lid[(v + 1) % 8], p2 = G[v], g2 = G[(v + 1) % 8], mid = [(p[0] + g[0]) / 2, (p[1] + g[1]) / 2]; b.quad(m, t, P(p[0], top, p[1]), P(g[0], top, g[1]), P(g2[0], H, g2[1]), P(p2[0], H, p2[1]), D(mid[0] * 3, 1, mid[1] * 3), [U(p), U(g), U(g2), U(p2)]); }
  for (const [v0, v1, v2, v3] of [[0, 1, 2, 3], [0, 3, 4, 7], [7, 4, 5, 6]]) b.quad(m, t, ...[v0, v1, v2, v3].map((v) => P(G[v][0], H, G[v][1])), [0, 1, 0], [v0, v1, v2, v3].map((v) => U(G[v])));
}

export function surroundings(b) {
  const edge = -(F.baseSteps[0][1] + F.baseSteps[1][1]), out = edge - 17.5, part = PART.street;
  b.sweep('square', PART.paving, [[out, 0], [edge, 0]], start, start + TAU, 240);
  b.sweep('travertine', PART.paving, [[out - 0.02, -0.12], [out - 0.02, 0.004]], start, start + TAU, 240, 1);
  const d = out + 0.4, len = arc(start + TAU, d) - arc(start, d), n = Math.round(len / POST.gap);
  let p = start; for (let i = 0; i < n; i++) { const target = arc(start, d) + (len * i) / n; while (arc(p, d) < target) p += 0.0008; post(b, p, d); const w = point(p, d); POSTS.push([w[0], w[2]]); }
  // raised footway in front of the houses, left open at the streets and monuments
  const k0 = -RING_ROAD[1] - 1.7, k1 = -RING_ROAD[1]; for (let i = 0; i < 360; i++) { const a = (i / 360) * TAU, e = ((i + 1) / 360) * TAU, free = [a, e].every((q) => { const w = point(q, k0); return road(w[0], w[2])[0] > 0.8 && PADS.every((o) => inPad(o, w[0], w[2]) > 5) && !(w[0] < -112 && Math.abs(w[2]) < 72) && !(w[0] > 112 && w[2] < 34 && w[2] > -58) && HOUSES.some((h) => h.kind === 0 && Math.abs(h.x - w[0]) < 17 && Math.abs(h.z - w[2]) < 17 && inPad({ x: h.x, z: h.z, rot: h.rot, hw: h.w / 2, hl: h.d / 2 }, w[0], w[2]) < 1.6); }); if (free) b.sweep('cityGround', part, [[k0, 0.13], [k1 - 0.1, 0.14], [k1, 0.11], [k1, -0.1]], a, e, 1, 1); }
  // ground: a grid with a hole under the building
  const N = Math.round((2 * WALK) / CELL), P = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = i * CELL - WALK, z = j * CELL - WALK; P.push([[x, height(x, z), z], outside(x, z), slope(x, z)]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = [j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i].map((v) => P[v]); if (q.every((v) => v[1] < PAVE_IN)) continue; b.quad('cityGround', part, ...q.map((v) => v[0]), [0, 1, 0], q.map((v) => [v[0][0], v[0][2]]), q.map((v) => v[2])); }
  // hidden boxes to bump into, just inside the walls you see
  const box = (t, x, z, hw, hl, rot, y0, y1) => { const c = Math.cos(rot), s = Math.sin(rot); b.box('cityBlock', t, [x, (y0 + y1) / 2, z], [hw * c, 0, hw * s], [0, (y1 - y0) / 2, 0], [-hl * s, 0, hl * c]); };
  monuments(); for (const q of BLOCKS) if (q.solid && Math.hypot(q.x, q.z) - Math.hypot(q.hw, q.hl) < WALK) box(q.part, q.x, q.z, q.hw, q.hl, q.rot, q.y0, q.y1 - 0.02);
  for (const [t, ...q] of RAMPS) b.quad('cityBlock', t, ...q, [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (const h of HOUSES) if (h.kind < 2 && Math.hypot(h.x, h.z) < WALK + 8) box(PART.house, h.x, h.z, h.w / 2 - 0.12, h.d / 2 - 0.12, h.rot, h.y - 5, h.y + h.h);
  for (const [k, x, z, rot] of PLACES) { const s = { stall: [1.35, 0.6, 0.9], cart: [1.05, 1.4, 1.2], jars: [0.75, 0.4, 0.9], boxes: [0.7, 0.5, 0.9], bench: [0.9, 0.22, 0.5] }[k]; box(part, x, z, s[0], s[1], rot, height(x, z) - 0.2, height(x, z) + s[2]); }
}
const PAVE_IN = RING_ROAD[0] - PIT;

export async function addCity(ctx) {
  const [THREE, { loadLayers, siteMaps, looks }, { closeHouse, middleHouse, plainHouse, farHouse }, { SPECIES, tree, groves }] = await Promise.all([import('three/webgpu'), import('./city/look.js'), import('./city/houses.js'), import('./city/trees.js')]);
  const { scene, mats, picks } = ctx, trees = groves(HOUSES), mon = monuments(), tex = await loadLayers(ctx.params?.has('low') ? 512 : 1024); tex.road = mats.picture('road.jpg'); tex.grain = mats.picture('grain.jpg'); tex.road.anisotropy = 16;
  const maps = siteMaps([...HOUSES.filter((h) => h.kind !== 2).map((h) => [h.x, h.z, h.w / 2 + 0.4, h.d / 2 + 0.4, h.rot, h.y + h.h, TYPES[h.t].flat || TYPES[h.t].court ? 0 : Math.min(h.w, h.d) * 0.2]), ...BLOCKS.filter((q) => q.shade).map((q) => [q.x, q.z, q.hw, q.hl, q.rot, q.y1, 0]), ...PLACES.filter((q) => q[0] === 'stall').map((q) => [q[1], q[2], 1.4, 1, q[3], 2.2, 0])], trees.filter((t) => t[0] !== 3).map((t) => [t[1], t[3], [4.4, 0.9, 2.9][t[0]] * t[5], t[2] + [14, 12, 7.5][t[0]] * t[5]]));
  const look = looks(tex, maps, mats.water.envMap ?? mats.bronze.envMap), group = new THREE.Group(); group.name = 'city'; scene.add(group);
  // cast: 0 no shadow, 1 only in the still map of the city, 2 also in the sharp map round the visitor
  const flatMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), copy = (m, own) => { const c = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, own ?? flatMat, m.count) : new THREE.Mesh(m.geometry, own ?? flatMat); if (m.isInstancedMesh) { c.instanceMatrix = m.instanceMatrix; c.computeBoundingSphere(); } c.castShadow = true; c.layers.set(CASTERS); c.matrixAutoUpdate = false; c.matrix.copy(m.matrix); c.name = 'city shadow'; group.add(c); };
  const add = (m, cast = 0, own) => { m.receiveShadow = true; m.castShadow = cast > 1; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); if (cast) copy(m, own); return m; };
  // the static mesh carries the near ground and the hidden boxes
  for (const m of [...scene.children]) if (m.name === 'cityBlock') scene.remove(m); else if (m.name === 'cityGround') { m.material = look.ground(); m.castShadow = false; }
  const mesh = (g, m, cast) => { for (const q of pieces(g, { city: true })) add(Object.assign(new THREE.Mesh(q, m), { name: `city ${m.name}` }), cast); }, stone = look.built({ name: 'monuments', env: true, water: true }); mesh(mon.geometry(), stone, 2);
  mesh(streetThings(PLACES).geometry(), stone, 2);
  { const s = new Builder(); s.sweep('x', 0, [[0, -1], [0, 48.5], [3, 48.5], [3, -1]], start, start + TAU, 160, -1); add(new THREE.Mesh(geometry(s.groups.x), flatMat), 1).visible = false; } // the amphitheatre as a plain ring, for its shadow on the square
  { // far ground, coarser with distance
    const line = []; for (let v = -WALK; v <= WALK; v += CELL * 2) line.push(v); for (let v = WALK, s = 16; v < 2300; s *= 1.09) { v += s; line.push(v); line.unshift(-v); } const n = line.length, pos = [], nor = [], uv = [], idx = []; for (const z of line) for (const x of line) { pos.push(x, height(x, z) - (Math.max(Math.abs(x), Math.abs(z)) <= WALK - 1 ? 0.5 : 0.02), z); nor.push(...slope(x, z)); uv.push(x, z); }
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) if (Math.max(Math.abs(line[i] + line[i + 1]), Math.abs(line[j] + line[j + 1])) / 2 > WALK) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); mesh(g, scene.getObjectByName('cityGround')?.material ?? look.ground());
  }
  const O = new THREE.Object3D(), many = (geo, m, list, set, tone, cast, own) => { if (!list.length) return; const all = list, n = geo.index.count / 3; for (const part of clusters(all.map((h) => { set(h); return O.position.toArray(); }), n, { reach: 90 })) { list = part.map((q) => all[q]); const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); const i = new THREE.InstancedMesh(g, m, list.length), t = new Uint8Array(list.length * 4); list.forEach((h, j) => { set(h); O.updateMatrix(); i.setMatrixAt(j, O.matrix); tone(h).forEach((v, q) => (t[j * 4 + q] = Math.round(Math.min(1, v) * 255))); }); g.setAttribute('tone', new THREE.InstancedBufferAttribute(t, 4, true)); i.name = `city ${m.name || 'many'} ${all.length}`; i.computeBoundingSphere(); add(i, cast, own); } };
  // wall colours: limewash and cream most of all, ochre, pale and strong red-brown, grey render. As linear light.
  const WALLS = [[0.76, 0.71, 0.60], [0.72, 0.65, 0.52], [0.78, 0.74, 0.65], [0.66, 0.50, 0.28], [0.70, 0.58, 0.39], [0.56, 0.33, 0.22], [0.71, 0.64, 0.51], [0.62, 0.56, 0.47], [0.44, 0.19, 0.12], [0.75, 0.69, 0.57], [0.66, 0.50, 0.37]], tone = (h) => { const c = WALLS[Math.floor(((h.seed * 53.7) % 1) * 10.99)], v = 0.9 + ((h.seed * 37) % 1) * 0.18; return [...c.map((q) => q * v), (h.seed * 91) % 1]; };
  const inst = look.built({ name: 'houses', instanced: true }), plain = look.built({ name: 'plainHouses', instanced: true, plain: true }), far = look.built({ name: 'farHouses', instanced: true, far: true });
  TYPES.forEach((T, t) => { const set = (h) => { O.position.set(h.x, h.y, h.z); O.rotation.set(0, -h.rot, 0); O.scale.set(h.w / T.w, h.h / (4.4 + T.f * 3.15), h.d / T.d); }; for (const [k, make, m, cast] of [[0, closeHouse, inst, 2], [1, middleHouse, inst, 1], [3, plainHouse, plain, 0]]) { const l = HOUSES.filter((h) => h.kind === k && h.t === t); if (l.length) many(make(t).geometry(), m, l, set, tone, cast); } });
  for (let t = 0; t < 4; t++) many(farHouse(t).geometry(), far, HOUSES.filter((h) => h.kind === 2 && h.t === t), (h) => { O.position.set(h.x, h.y, h.z); O.rotation.set(0, -h.rot, 0); O.scale.set(h.w, h.h, h.d); }, tone);
  const leaves = look.leaves(), leafShadow = look.leafShadow(), GREEN = [[0.40, 0.50, 0.36], [0.62, 0.66, 0.52], [0.62, 0.62, 0.56], [0.75, 0.72, 0.68]];
  SPECIES.forEach((s, i) => { const set = (t) => { O.position.set(t[1], t[2], t[3]); O.rotation.set(0, t[4], 0); O.scale.set(t[5], t[5], t[5]); }, near = (t) => Math.hypot(t[1], t[3]) < 230; for (const low of [false, true]) { const { wood, leaf } = tree(s, low), l = trees.filter((t) => t[0] === i && near(t) !== low), g = leaf.geometry(); if (!low || i !== 3) many(wood.geometry(), inst, low ? l : i === 3 ? trees.filter((t) => t[0] === 3) : l, set, () => [1, 1, 1, 0.5], low ? 1 : 2); many(g, leaves, l, set, (t) => GREEN[i].map((v) => v * (0.72 + t[6] * 0.28)).concat(1), low ? 1 : 2, leafShadow); } });
  { const w = new THREE.CircleGeometry(7.43, 48); w.rotateX(-Math.PI / 2); const m = new THREE.Mesh(w, look.water()); m.position.set(META[0], 1.12, META[1]); m.updateMatrix(); add(m); }
  { // smoke from kitchens, bakeries and the furnaces of the baths
    const r = random(8), src = HOUSES.filter((h) => h.kind === 1).filter((_, i) => i % 45 === 5).map((h) => [h.x, h.y + h.h + 2, h.z, 1.3, 22]); src.push([-10, 36, -262, 3.4, 48], [56, 36, -262, 3.0, 44], [-398, 50, 330, 2, 34]); const N = 26, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('normal', q.attributes.normal); const a = [], s = []; for (const p of src) { const o = r(); for (let i = 0; i < N; i++) { a.push(p[0] + r() - 0.5, p[1], p[2] + r() - 0.5, o + i / N); s.push(p[3], p[4]); } } g.setAttribute('puff', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('puffSize', new THREE.InstancedBufferAttribute(new Float32Array(s), 2)); g.instanceCount = a.length / 4; const m = new THREE.Mesh(g, look.smoke()); m.frustumCulled = false; m.renderOrder = 5; group.add(m); }
  // label under the crosshair beyond the reach of the static mesh
  const boxes = [...BLOCKS, ...HOUSES.filter((h) => h.kind !== 2 && Math.hypot(h.x, h.z) > 150).map((h) => ({ part: PART.house, x: h.x, z: h.z, hw: h.w / 2, hl: h.d / 2, rot: h.rot, y0: h.y - 2, y1: h.y + h.h + 2 }))].map((q) => ({ ...q, c: Math.cos(q.rot), s: Math.sin(q.rot) }));
  picks.push((ray, far0) => { const reach = far0 >= 160 ? 950 : far0, o = ray.origin, v = ray.direction; let best = reach, part = -1; for (const q of boxes) { const dx = o.x - q.x, dz = o.z - q.z, p = [dx * q.c + dz * q.s, o.y, -dx * q.s + dz * q.c], w = [v.x * q.c + v.z * q.s, v.y, -v.x * q.s + v.z * q.c]; let t0 = 0, t1 = best; for (let i = 0; i < 3 && t0 <= t1; i++) { const lo = i === 1 ? q.y0 : i ? -q.hl : -q.hw, hi = i === 1 ? q.y1 : i ? q.hl : q.hw; if (Math.abs(w[i]) < 1e-9) { if (p[i] < lo || p[i] > hi) t0 = 1e9; continue; } const a = (lo - p[i]) / w[i], b = (hi - p[i]) / w[i]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > 0.05 && t0 <= t1 && t0 < best) { best = t0; part = q.part; } } return part < 0 ? null : { distance: best, part }; });
  const passers = await (await import('./city/passers.js')).addPassers(ctx, look, PLACES, POSTS);
  ctx.city = { group, look, trees: trees.length, passers };
}
