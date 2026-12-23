// Turns the collected triangles into geometries, cuts big ones into pieces for culling, and makes one collision mesh.
import { BufferGeometry, BufferAttribute, Vector3, Sphere, Box3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { PARTS } from './spec.js';

const GRADES = 'ARDS';
export function geometry(g) { // the two triangles of a quad follow each other and share two corners: those are stored once
  const n = g.pos.length / 3, look = PARTS.map((p) => GRADES.indexOf(p[1])), keep = new Uint32Array(n), index = new Uint32Array(n); let m = 0;
  const { pos, nor, uv, ao } = g, same = (i, j) => pos[i * 3] === pos[j * 3] && pos[i * 3 + 1] === pos[j * 3 + 1] && pos[i * 3 + 2] === pos[j * 3 + 2] && nor[i * 3] === nor[j * 3] && nor[i * 3 + 1] === nor[j * 3 + 1] && nor[i * 3 + 2] === nor[j * 3 + 2] && uv[i * 2] === uv[j * 2] && uv[i * 2 + 1] === uv[j * 2 + 1] && ao[i] === ao[j] && g.part[i] === g.part[j];
  for (let i = 0; i < n; i++) { let at = -1; if (i > 2) for (let j = i - (i % 3) - 3, e = j + 3; j < e; j++) if (same(i, j)) { at = index[j]; break; } if (at < 0) { at = m; keep[m++] = i; } index[i] = at; }
  const P = new Float32Array(m * 3), N = new Float32Array(m * 3), U = new Float32Array(m * 2), G = new Float32Array(m), S = new Float32Array(m);
  for (let k = 0; k < m; k++) { const i = keep[k]; for (let c = 0; c < 3; c++) { P[k * 3 + c] = pos[i * 3 + c]; N[k * 3 + c] = nor[i * 3 + c]; } U[k * 2] = uv[i * 2]; U[k * 2 + 1] = uv[i * 2 + 1]; G[k] = look[g.part[i]]; S[k] = ao[i]; }
  const o = new BufferGeometry(); o.setAttribute('position', new BufferAttribute(P, 3)); o.setAttribute('normal', new BufferAttribute(N, 3)); o.setAttribute('uv', new BufferAttribute(U, 2)); o.setAttribute('grade', new BufferAttribute(G, 1)); o.setAttribute('shade', new BufferAttribute(S, 1));
  o.setIndex(new BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1)); return o;
}

// Cuts a geometry into pieces that lie together, so that the ones out of sight are not drawn. The pieces share the corners;
// each has its own stretch of one sorted index. The oval is cut into slices and storeys, everything beyond it into squares.
const FLOORS = [-0.4, 12, 24, 37], PIECE = 9000, MOST = 24; // m: borders between the levels; triangles that are worth a draw call; most slices round the oval
export function pieces(geo, { least = PIECE, city = false } = {}) {
  const ix = geo.index, n = ix ? ix.count / 3 : geo.attributes.position.count / 3; if (n < least * 1.5) return [geo];
  const p = geo.attributes.position.array, stride = geo.attributes.position.itemSize, at = (i) => (ix ? ix.array[i] : i) * stride, slices = city ? 0 : Math.max(4, Math.min(MOST, Math.round(n / least / 2) & ~1)), key = new Uint16Array(n), sizes = new Map();
  const range = city ? Math.max(1, Math.ceil(Math.sqrt(n / least))) : 0, box = city ? new Box3().setFromBufferAttribute(geo.attributes.position) : null, w = city ? [(box.max.x - box.min.x) / range + 1e-3, (box.max.z - box.min.z) / range + 1e-3] : null;
  for (let t = 0; t < n; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), x = (p[a] + p[b] + p[c]) / 3, y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3; let k;
    if (city) k = Math.floor((x - box.min.x) / w[0]) * range + Math.floor((z - box.min.z) / w[1]);
    else { const e = (x / 94) ** 2 + (z / 78) ** 2; let f = 0; while (f < FLOORS.length && y > FLOORS[f]) f++; k = f * 64 + (e > 1.3 ? 32 : 0) + (Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * slices) % slices); }
    key[t] = k; sizes.set(k, (sizes.get(k) ?? 0) + 1);
  }
  // small neighbours are joined: first with the storey above or below, in the order of the keys
  const keys = [...sizes.keys()].sort((a, b) => (city ? a - b : (a & 63) - (b & 63) || a - b)), group = new Map(), runs = []; let run = null;
  for (const k of keys) { const s = sizes.get(k), slice = city ? Math.floor(k / range) : k & 63; if (!run || run.slice !== slice || (run.n >= least * 0.4 && s >= least * 0.4) || run.n + s > least * 2) { run = { slice, n: 0, from: 0, fill: 0 }; runs.push(run); } run.n += s; group.set(k, run); }
  let o = 0; for (const r of runs) { r.from = o; o += r.n; } const V = geo.attributes.position.count, sorted = V < 65536 ? new Uint16Array(n * 3) : new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) { const r = group.get(key[t]), q = (r.from + r.fill++) * 3; for (let c = 0; c < 3; c++) sorted[q + c] = ix ? ix.array[t * 3 + c] : t * 3 + c; }
  const index = new BufferAttribute(sorted, 1), v = new Vector3(), lo = new Vector3(), hi = new Vector3();
  return runs.map((r) => {
    const g = new BufferGeometry(); for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a); g.setIndex(index); g.setDrawRange(r.from * 3, r.n * 3);
    const b = (g.boundingBox = new Box3()); for (let i = r.from * 3, e = i + r.n * 3; i < e; i++) { const k = sorted[i] * stride; v.set(p[k], p[k + 1], p[k + 2]); b.expandByPoint(v); }
    b.getCenter(lo); let d = 0; for (let i = r.from * 3, e = i + r.n * 3; i < e; i++) { const k = sorted[i] * stride; d = Math.max(d, lo.distanceToSquared(hi.set(p[k], p[k + 1], p[k + 2]))); } g.boundingSphere = new Sphere(lo.clone(), Math.sqrt(d)); return g;
  });
}
// The same for repeated objects: places that lie together become one InstancedMesh each. Returns lists of indices into the places.
export function clusters(places, tris, { least = PIECE, reach = 60 } = {}) { // places: [x, y, z]; reach: m, never cut finer than this
  const most = Math.max(1, Math.floor((places.length * tris) / least)); if (most < 2) return [places.map((_, i) => i)];
  const cut = (list, left) => { if (left < 2 || list.length < 2) return [list]; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of list) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], places[i][c]); hi[c] = Math.max(hi[c], places[i][c]); } const d = [0, 1, 2].map((c) => hi[c] - lo[c]), a = d.indexOf(Math.max(...d)); if (d[a] < reach / 2) return [list]; const s = list.slice().sort((i, j) => places[i][a] - places[j][a]), h = s.length >> 1; return [...cut(s.slice(0, h), left / 2), ...cut(s.slice(h), left / 2)]; };
  return cut(places.map((_, i) => i), Math.min(most, 32));
}
export function collision(builder, skip = ['numeral', 'water'], strategy = 0) {
  const gs = Object.entries(builder.groups).filter(([k]) => !skip.includes(k)); let n = 0; for (const [, g] of gs) n += g.pos.length;
  const pos = new Float32Array(n), part = new Uint8Array(n / 9), mat = new Uint8Array(n / 9), names = gs.map(([k]) => k.replace('solid:', '')); let o = 0;
  gs.forEach(([, g], m) => { pos.set(g.pos, o); for (let i = 0; i < g.part.length; i += 3) { part[o / 9 + i / 3] = g.part[i]; mat[o / 9 + i / 3] = m; } o += g.pos.length; });
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(pos, 3));
  const bvh = new MeshBVH(geo, { indirect: true, strategy });
  return { bvh, part, mat, names };
}
