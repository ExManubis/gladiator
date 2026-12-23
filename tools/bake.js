// Bakes soft light into a 3D grid: sky light, bounced sunlight in colour and lamp light, each with its main direction.
// Run after changing geometry, the sun or the numbers in src/lightgrid.js: npm run bake
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build, LAMPS } from '../src/building.js';
import { tracer } from './trace.js';
import { sunDirection } from '../src/sun.js';
import { GRID, ALBEDO, SUNLIGHT, SKY, CLOTH, RANGE, CHANNELS, CELLS, pack, squeeze } from '../src/lightgrid.js';

const RAYS = +(process.env.RAYS ?? 48), BOUNCES = 7, CPUS = 4, F = 9, C = GRID.cell, [NX, NY, NZ] = GRID.size, lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const names = Object.keys(ALBEDO), albedo = [...Object.values(ALBEDO), [0.4, 0.36, 0.3]], shared = (T, n) => new T(new SharedArrayBuffer(n * T.BYTES_PER_ELEMENT));
// Eight sets of ray directions, used in turn by neighbouring cells; the smoothing at the end averages them.
const DIRS = [...Array(8).keys()].map((s) => [...Array(RAYS).keys()].map((i) => { const y = 1 - (2 * (i + ((s * 0.618 + 0.31) % 1))) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963 + s * 0.785; return [r * Math.cos(a), y, r * Math.sin(a)]; }));
const STEPS = [[1, 1, 0, 0, 1, (x) => x < NX - 1], [2, 0, 1, 0, NX, (x, y) => y < NY - 1], [4, 0, 0, 1, NX * NY, (x, y, z) => z < NZ - 1]];
const setOf = (c) => (c % NX & 1) | ((Math.floor(c / NX) % NY & 1) << 1) | ((Math.floor(c / NX / NY) & 1) << 2);

if (isMainThread) {
  console.time('bake'); const slot = shared(Int32Array, CELLS).fill(-1), list = active(slot), n = list.length; console.log('cells', n, 'of', CELLS);
  // first: light that arrives in one step, per state and cell: sky, sky x y z, red, green, blue, bounce x y z, lamp
  const d = { slot, list, first: shared(Float32Array, n * 2 * 11), hit: [shared(Int32Array, n * RAYS), shared(Int32Array, n * RAYS)], nrm: [shared(Uint8Array, n * RAYS), shared(Uint8Array, n * RAYS)], alb: [shared(Uint8Array, n * RAYS), shared(Uint8Array, n * RAYS)], solid: shared(Uint8Array, n), link: shared(Uint8Array, n), next: shared(Int32Array, 4) };
  const run = (job) => { d.next.fill(0); return Promise.all([...Array(CPUS).keys()].map(() => new Promise((res, rej) => { const w = new Worker(new URL(import.meta.url), { workerData: { d, job } }); w.on('error', rej); w.on('exit', res); }))); };
  await run({ kind: 'trace' }); console.timeLog('bake', 'rays done');
  let now = shared(Float32Array, n * 2 * 11); now.set(d.first); fill(d, now);
  for (let b = 0; b < BOUNCES; b++) { const next = shared(Float32Array, n * 2 * 11); await run({ kind: 'gather', now, next }); fill(d, next); let s = 0; for (let i = 4; i < next.length; i += 11) s += next[i]; console.timeLog('bake', 'bounce', b + 1, (s / n / 2).toFixed(4)); now = next; }
  smooth(d, now); fill(d, now);
  const out = [0, 1].map((s) => encode(d, now, s)), file = gzipSync(squeeze(...out), { level: 9 });
  writeFileSync(new URL('../assets/light.bin', import.meta.url), file); console.timeEnd('bake'); console.log('light.bin', (file.length / 1e6).toFixed(2), 'MB');
} else (workerData.job.kind === 'trace' ? trace : gather)(workerData.d, workerData.job);

// Cells that something will read: those around every surface, a little in front of it, and at head height above floors. Plus every fourth cell.
function active(slot) {
  const { main, awning } = build(), [mx, my, mz] = GRID.min, on = new Uint8Array(CELLS);
  const mark = (x, y, z) => { const a = Math.floor((x - mx) / C), b = Math.floor((y - my) / C), c = Math.floor((z - mz) / C); for (let i = 0; i < 8; i++) { const X = a + (i & 1), Y = b + ((i >> 1) & 1), Z = c + (i >> 2); if (X >= 0 && Y >= 0 && Z >= 0 && X < NX && Y < NY && Z < NZ) on[X + NX * (Y + NY * Z)] = 1; } };
  for (const B of [main, awning]) for (const [k, g] of Object.entries(B.groups)) {
    if (['rope', 'flame', 'numeral'].includes(k)) continue; const p = g.pos, both = k === 'cloth' || k === 'timber' ? [-1, 1] : [1];
    for (let i = 0; i < p.length; i += 9) {
      const e = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], f = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n); if (l < 1e-9) continue; n = n.map((v) => v / l);
      const m = [g.nor[i], g.nor[i + 1], g.nor[i + 2]]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) n = n.map((v) => -v);
      const s = Math.max(1, Math.min(1200, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(e[0] - f[0], e[1] - f[1], e[2] - f[2])) / 0.6)));
      if (Math.abs(p[i]) > 130 && Math.abs(p[i + 3]) > 130 && Math.abs(p[i + 6]) > 130 && s < 200) continue;
      for (let a = 0; a <= s; a++) for (let b = 0; b <= s - a; b++) {
        const x = p[i] + (e[0] * a + f[0] * b) / s, y = p[i + 1] + (e[1] * a + f[1] * b) / s, z = p[i + 2] + (e[2] * a + f[2] * b) / s; if (Math.abs(x) > 104 || Math.abs(z) > 88) continue;
        for (const q of both) mark(x + n[0] * GRID.off * q, y + n[1] * GRID.off * q, z + n[2] * GRID.off * q); if (n[1] > 0.8 && y < 45) mark(x, y + 1.9, z);
      }
    }
  }
  const list = []; for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const i = x + NX * (y + NY * z); if (on[i] || !((x | y | z) & 3)) { slot[i] = list.length; list.push(i); } }
  return shared(Int32Array, list.length).fill(0).map((_, i) => list[i]);
}

function trace({ slot, list, first, hit, nrm, alb, solid, link, next }) {
  const { main, awning } = build(), M = tracer(main), A = tracer(awning), H = M.hit, K = A.hit, [sx, sy, sz] = sunDirection();
  const id = M.names.map((n) => (names.indexOf(n) + 1 || names.length + 1) - 1), sl = SUNLIGHT.colour.map((c) => c * SUNLIGHT.power / Math.PI), sky = skyTable(), wall = names.indexOf('cloth');
  const cellAt = (px, py, pz, nx, ny, nz) => { const x = Math.round((px + nx * GRID.off - GRID.min[0]) / C), y = Math.round((py + ny * GRID.off - GRID.min[1]) / C), z = Math.round((pz + nz * GRID.off - GRID.min[2]) / C); if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) return -2; return slot[x + NX * (y + NY * z)]; };
  const byte = (nx, ny, nz) => { const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz); let u = nx / s, v = nz / s; if (ny < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; return Math.round((u + 1) * 7.5) * 16 + Math.round((v + 1) * 7.5); };
  const put = (o, r, g, b, d) => { const l = (r * 0.2126 + g * 0.7152 + b * 0.0722) / RAYS; first[o + 4] += r / RAYS; first[o + 5] += g / RAYS; first[o + 6] += b / RAYS; first[o + 7] += l * d[0]; first[o + 8] += l * d[1]; first[o + 9] += l * d[2]; };
  for (;;) {
    const from = Atomics.add(next, 0, 256); if (from >= list.length) break;
    for (let s = from; s < Math.min(list.length, from + 256); s++) {
      const c = list[s], x = c % NX, y = Math.floor(c / NX) % NY, z = Math.floor(c / NX / NY), X = GRID.min[0] + x * C, Y = GRID.min[1] + y * C, Z = GRID.min[2] + z * C, o = s * 22, dirs = DIRS[setOf(c)]; let back = 0;
      for (let j = 0; j < RAYS; j++) {
        const d = dirs[j], h = M.cast(X, Y, Z, d[0], d[1], d[2], 260), a = (Y > 20 || d[1] > 0.1) && A.cast(X, Y, Z, d[0], d[1], d[2], h ? H.t : 260), r = s * RAYS + j; hit[0][r] = hit[1][r] = -1;
        if (!h) { if (d[1] > 0) { const L = sky(d) / RAYS; for (let q = a ? 11 : 0; q < 22; q += 11) { first[o + q] += L; for (let k = 0; k < 3; k++) first[o + q + 1 + k] += L * d[k]; } } }
        else {
          const b = H.nx * d[0] + H.ny * d[1] + H.nz * d[2] > 0, side = b ? -1 : 1; if (b) { back++; if (H.t < 3) continue; }
          const nx = H.nx * side, ny = H.ny * side, nz = H.nz * side, al = id[H.mat], ndl = nx * sx + ny * sy + nz * sz, px = X + d[0] * H.t, py = Y + d[1] * H.t, pz = Z + d[2] * H.t, st = cellAt(px, py, pz, nx, ny, nz), by = byte(nx, ny, nz);
          for (let q = a ? 1 : 0; q < 2; q++) { hit[q][r] = st; nrm[q][r] = by; alb[q][r] = al; }
          if (ndl > 0 && !M.cast(px + nx * 0.02, py + ny * 0.02, pz + nz * 0.02, sx, sy, sz, 200, true)) { const k = albedo[al], R = k[0] * sl[0] * ndl, G = k[1] * sl[1] * ndl, B = k[2] * sl[2] * ndl; put(o + 11, R, G, B, d); if (!a && !A.cast(px, py, pz, sx, sy, sz, 200, true)) put(o, R, G, B, d); }
        }
        if (a) { // the cloth: glows with the light that falls on its other side, and sends back light from this side
          const up = K.ny > 0 ? 1 : -1, nx = K.nx * up, ny = K.ny * up, nz = K.nz * up, below = d[1] > 0, px = X + d[0] * K.t, py = Y + d[1] * K.t, pz = Z + d[2] * K.t, e = Math.max(0, nx * sx + ny * sy + nz * sz), m = below ? -1 : 1;
          const lit = M.cast(px + nx * 0.03, py + ny * 0.03, pz + nz * 0.03, sx, sy, sz, 200, true) ? 0 : 1, k = below ? CLOTH.through : CLOTH.back, w = (q) => k[q] * (sl[q] * e * lit + (below ? (SKY.power * 0.9 * SKY.colour[q]) / Math.PI : 0));
          put(o, w(0), w(1), w(2), d); hit[0][r] = cellAt(px, py, pz, nx * m, ny * m, nz * m); nrm[0][r] = byte(nx * m, ny * m, nz * m); alb[0][r] = wall;
        }
      }
      if (back > RAYS * 0.3) solid[s] = 1;
      for (const p of LAMPS) { const a = p[0] - X, b = p[1] - Y, e = p[2] - Z, q = a * a + b * b + e * e; if (q > 196) continue; const l = Math.sqrt(q); if (l > 0.4 && M.cast(X, Y, Z, a / l, b / l, e / l, l - 0.3, true)) continue; first[o + 10] += 0.25 / Math.max(0.5, q); first[o + 21] += 0.25 / Math.max(0.5, q); }
      let k = 0; for (const [bit, dx, dy, dz, step, ok] of STEPS) { if (!ok(x, y, z) || slot[c + step] < 0) continue; if (!M.cast(X, Y, Z, dx, dy, dz, C, true) && !A.cast(X, Y, Z, dx, dy, dz, C, true)) k |= bit; } link[s] = k;
    }
  }
  parentPort.close();
}
function skyTable() { // brightness of the sky picture, scaled so that open ground gets SKY.power
  const b = readFileSync(new URL('../assets/sky.bin', import.meta.url)), f = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), half = (h) => { const e = (h >> 10) & 31, m = h & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : (m / 1024) * 2 ** -14; }, s = sunDirection(), az = Math.atan2(s[2], s[0]);
  const at = (d) => { const u = ((((Math.atan2(d[2], d[0]) - az) / (2 * Math.PI) + 0.5) % 1) + 1) % 1, el = (Math.asin(d[1]) * 180) / Math.PI, i = (Math.min(47, Math.floor(((el + 6) / 96) * 48)) * 128 + Math.min(127, Math.floor(u * 128))) * 4; return lum([half(f[i]), half(f[i + 1]), half(f[i + 2])]); };
  let e = 0; for (const D of DIRS) for (const d of D) if (d[1] > 0) e += at(d) * d[1]; e *= (4 * Math.PI) / (8 * RAYS); return (d) => (at(d) * SKY.power) / e;
}

function gather({ list, first, hit, nrm, alb, next }, { now, next: out }) {
  const N = new Float32Array(768), skyL = SKY.colour, sl = lum(skyL), open = [0.55, 0.6, 0.66]; // light on ground beyond the grid
  for (let i = 0; i < 256; i++) { let u = (i >> 4) / 7.5 - 1, v = (i & 15) / 7.5 - 1, y = 1 - Math.abs(u) - Math.abs(v); if (y < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; const l = Math.hypot(u, y, v); N.set([u / l, y / l, v / l], i * 3); }
  for (;;) {
    const from = Atomics.add(next, 0, 1024); if (from >= list.length) break;
    for (let s = from; s < Math.min(list.length, from + 1024); s++) { const dirs = DIRS[setOf(list[s])];
      for (let q = 0; q < 2; q++) { const o = s * 22 + q * 11, H = hit[q], A = nrm[q], B = alb[q]; let r = 0, g = 0, b = 0, x = 0, y = 0, z = 0, lamp = 0;
        for (let j = 0; j < RAYS; j++) { const i = s * RAYS + j, h = H[i]; if (h === -1) continue; const al = albedo[B[i]]; let R, G, T;
          if (h === -2) { R = al[0] * open[0]; G = al[1] * open[1]; T = al[2] * open[2]; }
          else { const k = h * 22 + q * 11, n = A[i] * 3, a = N[n], c = N[n + 1], e = N[n + 2], S = Math.max(0, now[k] + 2 * (now[k + 1] * a + now[k + 2] * c + now[k + 3] * e)) / sl, l = now[k + 4] * 0.2126 + now[k + 5] * 0.7152 + now[k + 6] * 0.0722, w = l > 1e-9 ? Math.max(0, 1 + (2 * (now[k + 7] * a + now[k + 8] * c + now[k + 9] * e)) / l) : 0;
            R = al[0] * (S * skyL[0] + now[k + 4] * w); G = al[1] * (S * skyL[1] + now[k + 5] * w); T = al[2] * (S * skyL[2] + now[k + 6] * w); lamp += now[k + 10] * al[0]; }
          r += R; g += G; b += T; const l = R * 0.2126 + G * 0.7152 + T * 0.0722, d = dirs[j]; x += l * d[0]; y += l * d[1]; z += l * d[2]; }
        for (let k = 0; k < 11; k++) out[o + k] = first[o + k]; out[o + 4] += r / RAYS; out[o + 5] += g / RAYS; out[o + 6] += b / RAYS; out[o + 7] += x / RAYS; out[o + 8] += y / RAYS; out[o + 9] += z / RAYS; out[o + 10] += lamp / RAYS; } }
  }
  parentPort.close();
}

// Averages neighbours that see each other, with weights 1 2 1 along each axis.
function smooth({ list, slot, link, solid }, v) {
  for (const [bit, step] of [[1, 1], [2, NX], [4, NX * NY]]) { const src = v.slice(); for (let s = 0; s < list.length; s++) { if (solid[s]) continue; const c = list[s], a = link[s] & bit ? slot[c + step] : -1, p = slot[c - step] ?? -1, b = p >= 0 && link[p] & bit ? p : -1, A = a >= 0 && !solid[a] ? a : s, B = b >= 0 && !solid[b] ? b : s; for (let q = 0; q < 22; q++) v[s * 22 + q] = src[s * 22 + q] * 0.5 + (src[A * 22 + q] + src[B * 22 + q]) * 0.25; } }
}
// Cells inside solid stone take the light of the open cells around them.
function fill({ list, slot, solid }, v) {
  let todo = []; for (let s = 0; s < list.length; s++) if (solid[s]) todo.push(s); const done = Uint8Array.from(solid, (x) => 1 - x);
  for (let k = 0; k < 4 && todo.length; k++) { const later = [], ready = []; for (const s of todo) { const c = list[s], sum = new Float32Array(22); let n = 0; for (let dz = -1; dz < 2; dz++) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const t = slot[c + dx + NX * (dy + NY * dz)] ?? -1; if (t < 0 || !done[t]) continue; const w = 1 / (dx * dx + dy * dy + dz * dz); n += w; for (let q = 0; q < 22; q++) sum[q] += v[t * 22 + q] * w; } if (n) { for (let q = 0; q < 22; q++) v[s * 22 + q] = sum[q] / n; ready.push(s); } else { later.push(s); v.fill(0, s * 22, s * 22 + 22); } } for (const s of ready) done[s] = 1; todo = later; }
}
function encode({ slot, solid }, v, state) {
  const out = new Uint8Array(CELLS * CHANNELS), t = new Float64Array(11), dir = (x) => Math.round((Math.max(-1, Math.min(1, x)) * 0.5 + 0.5) * 60) * 4 + 8;
  for (let z = 0; z < NZ; z++) for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const c = x + NX * (y + NY * z), s = slot[c]; t.fill(0);
    if (s >= 0) for (let q = 0; q < 11; q++) t[q] = v[s * 22 + state * 11 + q];
    else { let W = 0; for (let i = 0; i < 8; i++) { const X = (x & ~3) + (i & 1) * 4, Y = (y & ~3) + ((i >> 1) & 1) * 4, Z = (z & ~3) + (i >> 2) * 4; if (X >= NX || Y >= NY || Z >= NZ) continue; const k = slot[X + NX * (Y + NY * Z)]; if (solid[k]) continue; const w = (1.01 - Math.abs(x - X) / 4) * (1.01 - Math.abs(y - Y) / 4) * (1.01 - Math.abs(z - Z) / 4); W += w; for (let q = 0; q < 11; q++) t[q] += v[k * 22 + state * 11 + q] * w; } if (W) for (let q = 0; q < 11; q++) t[q] /= W; }
    const o = c * CHANNELS, l = lum([t[4], t[5], t[6]]); for (let q = 0; q < 3; q++) { out[o + q] = dir(t[0] > 1e-5 ? t[1 + q] / t[0] : 0); out[o + 4 + q] = pack(t[4 + q], RANGE.bounce); out[o + 8 + q] = dir(l > 1e-5 ? t[7 + q] / l : 0); } out[o + 3] = pack(t[0], RANGE.sky); out[o + 7] = pack(t[10], RANGE.lamp); }
  return out;
}
