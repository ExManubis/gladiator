// Everything inside that is drawn but not walked on: fine stonework, timber, fittings and repeated objects.
// seats, rooms and under make one mesh for each material; repeated objects become instanced meshes.
import { Mason, V3, rand } from './mason.js';
import { FINISH as N, PART, HYPO, ARENA_Y, VAULT } from './spec.js';
import { seatDetail } from './interior-seats.js';
import { rooms } from './interior-rooms.js';
import { under, UNDER_ITEMS } from './interior-under.js';
import { pieces, clusters } from './mesh.js';
import { LAMP_SPOTS } from './building.js';
import { finish } from './interior-fine.js';

const { mul, add } = V3, B = (m, mat, part, x, y, z, a, b, c, r = 0.008) => m.bevelBox(mat, part, [x, y, z], [a, 0, 0], [0, b, 0], [0, 0, c], r, { seed: x * 7 + y * 3 + z });
const INSTEAD = { gateStone: 'marble', hemp: 'rope', marblePodium: 'marble', marbleBlock: 'marble', travertineBlock: 'travertine', travertineUnder: 'travertine', marbleWall: 'marble', stuccoWhite: 'plaster', clay: 'brick2', leather: 'red2', bronzeIn: 'bronze', iron: 'bronze', lead: 'marbleGrey', ivory: 'marblePlain', porphyry: 'purple', marbleGreen: 'marbleGrey', straw: 'rope' }; // if materials.js lacks a name

// Leaf of a door: boards behind a frame, bronze straps and studs. Centred on x, standing on y = 0, face towards +z.
function leaf(m, w, h, thick, metal, studs) {
  const P = PART.door, n = Math.max(3, Math.round(w / 0.24)), a = w / 2; for (let i = 0; i < n; i++) B(m, 'timber', P, -a + (w * (i + 0.5)) / n, h / 2, 0, w / n / 2 - 0.003, h / 2, thick * 0.32, 0.006);
  for (const s of [-1, 1]) { for (const x of [-1, 1]) B(m, 'timber', P, x * (a - 0.075), h / 2, s * thick * 0.42, 0.075, h / 2, thick * 0.2, 0.01); for (const y of [0.09, h * 0.42, h * 0.72, h - 0.09]) B(m, 'timber', P, 0, y, s * thick * 0.42, a - 0.15, 0.085, thick * 0.19, 0.01);
    for (const y of [h * 0.42, h * 0.72]) B(m, metal, P, 0, y, s * thick * 0.64, a - 0.01, 0.03, 0.004, 0.002); for (const y of studs) for (let i = 0; i <= n; i++) stud(m, metal, P, [-a + 0.075 + ((w - 0.15) * i) / n, y, s * thick * 0.62], s, 0.018); }
  m.tube(metal, P, [...Array(13).keys()].map((i) => { const q = (i / 12) * Math.PI * 2; return [a * 0.6 + 0.055 * Math.cos(q), h * 0.42 + 0.02 - 0.055 + 0.055 * Math.sin(q), thick * 0.72]; }), 0.009, 6);
}
function stud(m, mat, part, p, s, r) { const n = 6, V = (a) => [p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2] + s * r * 0.07], top = [p[0], p[1], p[2] + s * r * 0.7], nn = (w) => V3.unit([Math.cos(w), Math.sin(w), s * 0.05]); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; m.tri(mat, part, top, V(a), V(b), [Math.cos((a + b) / 2) * 0.5, Math.sin((a + b) / 2) * 0.5, s], [0, 0], [0.01, 0], [0.01, 0.01], [0, 0, s], nn(a), nn(b)); } }
// Stucco flower: six open leaves, six smaller ones between them and a bud, worked as one surface
const flower = (mat) => (m) => {
  const R = 0.165, T = 24, rows = [0, 0.17, 0.21, 0.47, 0.54, 0.82, 1], lobe = (a) => Math.abs(Math.cos(3 * a)) ** 0.7;
  const H = (u, a) => { const o = lobe(a), i = lobe(a + Math.PI / 6), big = 0.034 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.86) ** 1.3) * (0.42 + 0.58 * o), small = u < 0.5 ? 0.016 * Math.sin(Math.PI * Math.min(1, 0.3 + u * 1.4)) * (0.35 + 0.65 * i) + 0.006 : 0, bud = u < 0.19 ? 0.02 * Math.sqrt(1 - (u / 0.19) ** 2) : 0; return big + small + bud; };
  const W = (u, a) => R * u * (u > 0.5 ? 1 - 0.26 * (1 - lobe(a)) * ((u - 0.5) / 0.5) : u > 0.25 ? 1 - 0.12 * (1 - lobe(a + Math.PI / 6)) : 1), P = (u, a) => [W(u, a) * Math.cos(a), W(u, a) * Math.sin(a), u >= 1 ? 0.0 : H(u, a)];
  const N = (u, a) => { const e = 0.03, x = V3.sub(P(Math.min(0.999, u + e), a), P(Math.max(0.01, u - e), a)), y = V3.sub(P(Math.max(u, 0.02), a + 0.05), P(Math.max(u, 0.02), a - 0.05)), n = V3.unit(V3.cross(x, y)); return n[2] < 0 ? mul(n, -1) : n; }, shade = [1, 0.8, 0.6, 0.9, 0.6, 1, 0.55];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < T; j++) { const a = (j / T) * Math.PI * 2, b = ((j + 1) / T) * Math.PI * 2, l = [[rows[i], a], [rows[i], b], [rows[i + 1], b], [rows[i + 1], a]], s = l.map(([, w], q) => shade[i + (q > 1)] * (0.72 + 0.28 * lobe(w))), p = l.map((q) => P(...q)), n = l.map((q) => N(...q)), uv = p.map((q) => [q[0], q[1]]); if (i) m.quad(mat, PART.stucco, ...p, [0, 0, 1], uv, n, s); else m.tri(mat, PART.stucco, p[0], p[2], p[3], [0, 0, 1], uv[0], uv[2], uv[3], n[0], n[2], n[3], [1, s[2], s[3]]); }
};

const ITEMS = {
  ...UNDER_ITEMS,
  door: (m) => leaf(m, 1.4, 2.75, 0.07, 'iron', [0.09, 2.66]),
  postic: (m) => leaf(m, 0.55, 1.95, 0.06, 'bronzeIn', [0.09, 0.82, 1.4, 1.86]),
  gate: (m) => leaf(m, 1.9, 3.0, 0.11, 'bronze', [0.09, 1.26, 2.16, 2.91]),
  rosette: flower('stuccoWhite'), rosetteGold: flower('gold'),
  scroll: (m) => m.scrolls('marbleBlock', PART.parapet, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1.76, 0.46, 4),
  columnA: (m) => m.shaft('granite', 'marbleBlock', PART.colonnade, [0, 0, 0], N.columnRadius, N.columnHeight - N.columnRadius * 2.3, 12),
  columnB: (m) => m.shaft('marbleGrey', 'marbleBlock', PART.colonnade, [0, 0, 0], N.columnRadius, N.columnHeight - N.columnRadius * 2.3, 12),
  capital: (m) => m.corinthian('marbleBlock', PART.colonnade, [0, 0, 0], N.columnRadius * 0.86, N.columnRadius * 2.3, false),
  boxColumn: (m) => m.shaft('marbleYellow', 'marbleBlock', PART.boxN, [0, 0, 0], N.boxColumn[0], N.boxColumn[1] - N.boxColumn[0] * 2.45, 24),
  boxCapital: (m) => m.corinthian('marbleBlock', PART.boxS, [0, 0, 0], N.boxColumn[0] * 0.86, N.boxColumn[0] * 2.45),
  boxCapitalGold: (m) => m.corinthian('gold', PART.boxN, [0, 0, 0], N.boxColumn[0] * 0.86, N.boxColumn[0] * 2.45),
  chair(m) { // folding ivory chair with a cushion
    const P = PART.chair, w = 0.3, h = 0.44; for (const z of [-0.2, 0.2]) for (const s of [-1, 1]) m.tube('ivory', P, [[s * w, 0.02, z], [s * w * 0.8, 0.1, z], [s * w * 0.25, 0.19, z], [-s * w * 0.35, 0.28, z], [-s * w * 0.85, 0.37, z], [-s * w, h, z]].map(([x, y, q]) => [x, y, q + s * 0.018]), [0.03, 0.022, 0.026, 0.026, 0.022, 0.028], 9);
    for (const s of [-1, 1]) { m.tube('ivory', P, [[s * w, 0.025, -0.24], [s * w, 0.025, 0.24]], 0.022, 8); m.tube('gold', P, [[s * w, h, -0.25], [s * w, h, 0.25]], 0.024, 8); } m.tube('gold', P, [[0, 0.235, -0.24], [0, 0.235, 0.24]], 0.014, 8); m.bevelBox('purple', P, [0, h + 0.045, 0], [w + 0.03, 0, 0], [0, 0.05, 0], [0, 0, 0.25], 0.04); for (const x of [-w, w]) for (const z of [-0.25, 0.25]) m.tube('gold', P, [[x, h + 0.03, z], [x * 1.05, h - 0.06, z]], [0.016, 0.005], 6); },
  drain(m) { const P = PART.drain; B(m, 'travertineBlock', P, 0, 0.002, 0, 0.3, 0.008, 0.3, 0.006); const V = (x, z) => [x, 0.0108, z]; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = 8, l = [...Array(n).keys()].map((q) => { const t = (q / n) * Math.PI * 2, x = 0.12 + 0.065 * Math.cos(t), z = 0.028 * Math.sin(t); return V(x * c - z * s, x * s + z * c); }); for (let q = 1; q + 1 < n; q++) m.tri('iron', P, l[0], l[q], l[q + 1], [0, 1, 0], [0, 0], [0, 0], [0, 0], undefined, undefined, undefined, [0.02, 0.02, 0.02]); } },
  hanging(m) { // a shallow bronze bowl with four wicks on three chains; the vault is about 1.6 m above it
    const P = PART.lamp, up = VAULT.IV[0] + VAULT.IV[1] - 2.75; m.turned('bronzeIn', P, [0, -0.09, 0], [[0, -0.03], [0.018, -0.024], [0.02, -0.008], [0.06, 0], [0.12, 0.03], [0.15, 0.07], [0.158, 0.085], [0.148, 0.088], [0.13, 0.06], [0, 0.03]], 16);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.2832; m.tube('iron', P, [[0.15 * Math.cos(a), 0, 0.15 * Math.sin(a)], [0, 0.42, 0]], 0.005, 4); } m.tube('iron', P, [[0, 0.41, 0], [0, up, 0]], 0.007, 4);
    for (let i = 0; i < 4; i++) { const a = 0.6 + (i / 4) * 6.2832; m.tube('bronzeIn', P, [[0.13 * Math.cos(a), -0.015, 0.13 * Math.sin(a)], [0.2 * Math.cos(a), 0.002, 0.2 * Math.sin(a)]], [0.024, 0.013], 6); m.turned('flame', P, [0.2 * Math.cos(a), 0.006, 0.2 * Math.sin(a)], [[0, 0], [0.01, 0.01], [0.012, 0.024], [0.006, 0.05], [0, 0.074]], 6); }
  },
  lamp(m) { // bronze lamp with one nozzle on a wall bracket; the wall is at z = 0, the room towards +z
    const P = PART.lamp, z = 0.22, y = 0; B(m, 'iron', P, 0, -0.12, 0.008, 0.035, 0.1, 0.01, 0.006); m.tube('iron', P, [[0, -0.19, 0.01], [0, -0.16, 0.1], [0, -0.07, 0.19], [0, -0.045, z]], 0.011, 4); m.tube('iron', P, [[0, -0.06, 0.01], [0, -0.075, 0.1], [0, -0.07, 0.17]], 0.008, 3); m.turned('iron', P, [0, -0.05, z], [[0, 0], [0.06, 0.008], [0, 0.014]], 6);
    m.turned('bronzeIn', P, [0, -0.036, z], [[0.03, 0], [0.032, 0.008], [0.05, 0.022], [0.056, 0.036], [0.05, 0.05], [0.034, 0.056], [0, 0.05]], 8); m.tube('bronzeIn', P, [[0, -0.012, z + 0.035], [0, -0.008, z + 0.08], [0, 0.008, z + 0.115]], [0.024, 0.017, 0.014], 6); m.tube('bronzeIn', P, [...Array(6).keys()].map((i) => { const a = -0.6 + (i / 5) * 4.4; return [0, 0.026 * Math.sin(a), z - 0.066 - 0.026 * Math.cos(a) ]; }), 0.006, 3);
    m.turned('flame', P, [0, 0.012, z + 0.118], [[0, 0], [0.009, 0.008], [0.011, 0.02], [0.006, 0.042], [0, 0.062]], 5); },
};

export function addInterior(ctx) {
  const { THREE, scene, mats } = ctx, t0 = performance.now(), m = new Mason(), spots = { scroll: [] }, where = {}, O = new THREE.Object3D(), M = new THREE.Matrix4(), V = (p) => new THREE.Vector3(...p); O.rotation.order = 'YXZ';
  const put = (name, p, turn = 0, s = [1, 1, 1], pitch = 0) => { O.position.set(...p); O.rotation.set(-pitch, turn, 0); O.scale.set(...s); O.updateMatrix(); (where[name] ??= []).push(O.matrix.clone()); };
  put.at = (name, p, u, n) => { const v = V3.cross(n, u); (where[name] ??= []).push(new THREE.Matrix4().makeBasis(V(u), V(v), V(n)).setPosition(...p)); };
  put.lamps = () => { for (const [x, y, z, nx, nz] of LAMP_SPOTS) put('lamp', [x, y, z], Math.atan2(nx, nz)); };
  const mat = (n) => mats[n] ?? mats[INSTEAD[n]] ?? mats.marble, quiet = ['flame', 'numeral'];
  const show = (o, name, n) => { o.name = `interior ${name}`; o.castShadow = !quiet.includes(n); o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); return o; };
  seatDetail(m, spots); rooms(m, put); under(m, put); for (const { p, u, n } of spots.scroll) put.at('scroll', p, u, n);
  // Only the front of these is drawn. At the outline of a block its hidden back could win, and showed as a bright line.
  for (const n of ['marblePodium', 'gateStone', 'marbleBlock', 'travertineBlock', 'travertineUnder', 'marbleGreen', 'porphyry', 'stuccoWhite']) if (mats[n]) { mats[n].side = THREE.FrontSide; mats[n].shadowSide = THREE.DoubleSide; }
  // Thin edges seen exactly from the side get a wrong depth and shone through walls and vaults as white dots. The slope factor pushes them back.
  for (const q of Object.values(mats)) if (!q.polygonOffset && !quiet.includes(q.name)) { q.polygonOffset = true; q.polygonOffsetFactor = 2; q.polygonOffsetUnits = 0; }
  // few or small objects join the one mesh of their material, the rest is drawn as instances
  const many = [];
  for (const [name, list] of Object.entries(where)) { const b = new Mason(); if (!ITEMS[name]) throw new Error(`no interior item ${name}`); ITEMS[name](b); if (name !== 'gate' /* its leaves move: src/intro/set.js */ && b.triangles() * list.length < 26000) for (const q of list) m.append(b, q.elements); else many.push([name, list, b]); }
  let draws = 0, tris = m.triangles();
  for (const [k, g] of Object.entries(m.groups)) { const n = k.split('#')[0]; for (const q of pieces(g.geometry())) { show(new THREE.Mesh(q, mat(n)), k, n); draws++; } }
  for (const [name, list, b] of many) { const near = clusters(list.map((q) => q.elements.slice(12, 15)), b.triangles()); for (const [n, g] of Object.entries(b.groups)) { const geo = g.geometry(); tris += (g.ni / 3) * list.length; for (const part of near) { const o = new THREE.InstancedMesh(geo, mat(n), part.length); part.forEach((q, i) => o.setMatrixAt(i, list[q])); o.computeBoundingSphere(); show(o, name, n); draws++; } } }
  if (ctx.world) finish(ctx, m, show); // painted numbers, soot and thin beams of daylight
  picks(ctx, where);
  ctx.interior = { ms: Math.round(performance.now() - t0), triangles: tris, draws, items: Object.fromEntries(Object.entries(where).map(([k, l]) => [k, l.length])) }; console.log('interior', JSON.stringify(ctx.interior));
}

// Labels under the crosshair for things that are not in the walking mesh: a box round each.
const BOXES = { door: [PART.door, [-0.7, 0, -0.08], [0.7, 2.75, 0.08]], postic: [PART.door, [-0.28, 0, -0.06], [0.28, 1.95, 0.06]], gate: [PART.door, [-0.95, 0, -0.1], [0.95, 3, 0.1]], lamp: [PART.lamp, [-0.07, -0.22, 0], [0.07, 0.08, 0.36]], drain: [PART.drain, [-0.3, -0.02, -0.3], [0.3, 0.015, 0.3]], chair: [PART.chair, [-0.34, 0, -0.27], [0.34, 0.55, 0.27]], bars: [PART.cage, [-0.8, 0, -0.06], [0.8, 2.6, 0.06]], cage: [PART.lift, [-0.4, 0, -0.4], [0.4, 1.2, 0.4]], platform: [PART.platform, [-1.25, -1.05 + ARENA_Y, -1.9], [1.25, -0.72 + ARENA_Y, 1.9]], ramp: [PART.ramp, [-1, -2.3 + ARENA_Y, -0.45], [1.7, -0.4 + ARENA_Y, 0.45]], weight: [PART.weight, [-0.17, -0.55, -0.1], [0.17, 0.1, 0.1]],
  ...Object.fromEntries(['rack', 'buckets', 'sheaves', 'jars', 'coil', 'crate'].map((n) => [n, [PART.stores, [-0.75, 0, 0], [0.75, 1, 0.6]]])), scroll: [PART.parapet, [-0.9, -0.3, -0.05], [0.9, 0.3, 0.05]] };
function picks(ctx, where) {
  const { THREE } = ctx, list = [], r = new THREE.Ray(), p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const [n, [part, lo, hi]] of Object.entries(BOXES)) for (const m of where[n] ?? []) list.push({ part, box: new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)), back: m.clone().invert(), m, at: new THREE.Vector3().setFromMatrixPosition(m) });
  ctx.picks.push((ray, far) => { let best = null, d = far; for (const o of list) { if (o.at.distanceToSquared(ray.origin) > 900) continue; r.copy(ray).applyMatrix4(o.back); if (!r.intersectBox(o.box, p)) continue; const l = q.copy(p).applyMatrix4(o.m).distanceTo(ray.origin); if (l < d + 0.03) { d = l; best = { distance: l, part: o.part }; } } return best; });
}

export { ITEMS };
