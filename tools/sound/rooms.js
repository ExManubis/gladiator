// Follows sound rays through the real model to find how each space answers. Writes echoes.json (decay per band) and
// echoes.bin: every single arrival of a ray at the ear, as 8 floats: seconds after the direct sound, left (-1) to right (1) of an ear
// that faces the source, and energy in six octave bands against the direct sound at 1 m. rooms.py places each arrival at its own moment.
import { writeFileSync } from 'node:fs';
import { Vector3, Ray, DoubleSide } from 'three';
import { SAH } from 'three-mesh-bvh';
import { build } from '../../src/building.js';
import { collision } from '../../src/mesh.js';
import { point, CENTRE } from '../../src/plan.js';
import { L1, HYPO, PART } from '../../src/spec.js';
import { D, LEVEL } from '../../src/seating.js';

const STEP = 0.01, BINS = 220, C = 344;
// rays, share of the sound that a surface scatters (S; steps and rows of people scatter most of it) and size of the ear, for each space
const HOW = { bowl: [24000, 0.75, 4], seats: [16000, 0.75, 4], arcade: [2500, 0.4, 1.6], under: [2500, 0.4, 1.6] };
// absorbed share at 125, 250, 500, 1k, 2k, 4k Hz: textbook values for the nearest modern material (S)
const ALPHA = { stone: [.02, .02, .03, .04, .05, .05], plaster: [.03, .03, .04, .05, .06, .07], timber: [.15, .12, .1, .08, .08, .08], sand: [.15, .3, .4, .5, .55, .6], brick: [.03, .03, .03, .04, .05, .07], tuff: [.05, .06, .09, .12, .15, .18], people: [.4, .6, .75, .85, .9, .88], soft: [.1, .3, .5, .6, .6, .55] };
const KIND = { plaster: 'plaster', red: 'plaster', timber: 'timber', sand: 'sand', earth: 'sand', brick: 'brick', brick2: 'brick', tuff: 'tuff', purple: 'soft', red2: 'soft', cloth: 'soft' }, SEATED = new Set([PART.podium, PART.primum, PART.imum, PART.summum, PART.wood, PART.boxN, PART.boxS]);
const SMOOTH = 0.2, AIR = [.0001, .0003, .0006, .0011, .0026, .0085]; // share lost per metre
const { main } = build(), M = collision(main, undefined, SAH); let seed = 95; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const P = (k, d, y) => new Vector3(...point(CENTRE[k], d, y)), V = (...a) => new Vector3(...a), ray = new Ray(), n = V(), q = V();
const ball = (v) => { const y = 2 * rnd() - 1, a = rnd() * 6.28318, r = Math.sqrt(1 - y * y); return v.set(r * Math.cos(a), y, r * Math.sin(a)); };

function trace(src, ear, share, log, [RAYS, SCATTER, R]) {
  const direct = src.distanceTo(ear) / C, right = V(-(src.z - ear.z), 0, src.x - ear.x).normalize();
  const out = ALPHA.stone.map(() => new Float64Array(BINS)), vol = (4 / 3) * Math.PI * R ** 3, to = V(), look = new Ray(); let sky = 0;
  const arrive = (len, dir, w, e) => { const T = Math.floor(len / C / STEP); if (T >= BINS) return; log.push(len / C - direct, -dir.dot(right)); for (let f = 0; f < 6; f++) { const v = 4 * Math.PI * w * e[f] * Math.exp(-AIR[f] * len); out[f][T] += v; log.push(v * share); } };
  for (let i = 0; i < RAYS; i++) {
    const e = [1, 1, 1, 1, 1, 1].map((x) => x / RAYS); ray.origin.copy(src); ball(ray.direction); let len = 0, mirror = false;
    for (let b = 0; b < 60 && len < BINS * STEP * C; b++) {
      const h = M.bvh.raycastFirst(ray, DoubleSide, 0.001, 400), far = h ? h.distance : 400;
      if (mirror) { q.subVectors(ear, ray.origin); const t = q.dot(ray.direction), m2 = q.lengthSq() - t * t; if (m2 < R * R && t > 0 && t < far) arrive(len + t, ray.direction, (2 * Math.sqrt(R * R - m2)) / vol, e); }   // mirrored sound that passes the ear
      if (!h) { sky++; break; } len += h.distance; const rough = M.part[h.faceIndex] === PART.arenaWall ? SMOOTH : SCATTER, a = ALPHA[SEATED.has(M.part[h.faceIndex]) ? 'people' : KIND[M.names[M.mat[h.faceIndex]]] ?? 'stone']; for (let f = 0; f < 6; f++) e[f] *= 1 - a[f]; if (e[0] + e[2] < 1e-7 / RAYS) break;
      n.copy(h.face.normal); if (n.dot(ray.direction) > 0) n.negate(); ray.origin.copy(h.point).addScaledVector(n, 0.004);
      to.subVectors(ear, ray.origin); const r = Math.max(1, to.length()), c = to.dot(n) / r; to.divideScalar(r);      // scattered sound that goes from this spot straight to the ear
      if (c > 0) { look.origin.copy(ray.origin); look.direction.copy(to); if (!M.bvh.raycastFirst(look, DoubleSide, 0.001, r - 0.05)) arrive(len + r, to, (rough * c) / (Math.PI * r * r), e); }
      mirror = rnd() >= rough; if (mirror) ray.direction.addScaledVector(n, -2 * ray.direction.dot(n)); else { do ball(ray.direction).add(n); while (ray.direction.lengthSq() < 1e-4); ray.direction.normalize(); }
    }
  }
  return { out, sky: sky / RAYS };
}
// source and ear of each space. A corridor and the underground answer very differently from two spots, so two pairs are averaged there.
const rooms = {
  bowl: [[V(-4, 1.4, 3), V(12, 1.6, -4)], [V(8, 1.4, -6), V(-14, 1.6, 8)]],                                              // in the arena
  seats: [[V(6, 1.4, 3), P(9, D(12), LEVEL.primum.y + 4)], [V(-6, 1.4, -4), P(27, D(26), LEVEL.primum.y + 10)]],        // from the arena to the seats
  arcade: [[P(9, 5.6, L1 + 1.5), P(6, 5.6, L1 + 1.6)], [P(5, 13, L1 + 1.5), P(7, 13, L1 + 1.6)]],                       // vaulted corridors
  under: [[V(6, HYPO.floor + 1.5, 0.3), V(-4, HYPO.floor + 1.6, -0.3)], [V(12, HYPO.floor + 1.5, 7), V(5, HYPO.floor + 1.6, 6)]],
}, json = {}, parts = [], file = process.argv[2] ?? '/tmp/sound/wav/echoes.json'; let at = 0;
for (const [k, pairs] of Object.entries(rooms)) {
  let sum = null, sky = 0; const log = []; for (const [s, e] of pairs) { const r = trace(s, e, 1 / pairs.length, log, HOW[k]); sky += r.sky / pairs.length; sum = r.out.map((a, f) => a.map((v, t) => v / pairs.length + (sum?.[f][t] ?? 0))); }
  const rt = [0, 1, 2, 3, 4, 5].map((f) => { const c = []; let s = 0; for (let t = BINS - 1; t >= 0; t--) c[t] = s += sum[f][t]; const d = c.map((v) => 10 * Math.log10(v / c[0] + 1e-12)), a = d.findIndex((v) => v < -5), b = d.findIndex((v) => v < -25); return b > 0 ? 3 * (b - a) * STEP : null; });
  console.log(k, log.length / 8, 'arrivals, echo time RT60 s at 125..4k:', rt.map((v) => v?.toFixed(2)).join(' '), ' rays lost to the sky', (100 * sky).toFixed(0) + '%', ' level at 1k re direct sound at 1 m:', (10 * Math.log10([...sum[3]].reduce((a, b) => a + b))).toFixed(1), 'dB');
  const f = Float32Array.from(log); parts.push(Buffer.from(f.buffer)); json[k] = { rt, at, n: log.length / 8 }; at += log.length / 8;
}
writeFileSync(file, JSON.stringify(json)); writeFileSync(file.replace('.json', '.bin'), Buffer.concat(parts));
