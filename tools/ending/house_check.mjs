// What the house does in the ending, without a picture: node tools/ending/house_check.mjs
// Tells src/ending/house.js the beats of three endings and prints when it reacts, how many cloths are up and who is loud. Fails when a beat throws or a cloth is left in the air.
import * as THREE from 'three/webgpu';
import { float } from 'three/tsl';
import { build } from '../../src/building.js';
import { layOut } from '../../src/crowd_seats.js';
import { makeHouse } from '../../src/ending/house.js';
import { addEnding } from '../../src/ending/index.js';
import { clamp } from '../../src/arena_man.js';

build(); const { people } = layOut({}), rows = new Float32Array(people.length * 16), clock = { value: 0 }, light = Object.fromEntries(['sky', 'bounce', 'dir'].map((k) => [k, new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1)])); people.forEach((p, i) => rows.set([p.x, p.y, p.z, p.yaw], i * 16));
let log = [], t = 0; const warn = console.warn; let bad = 0; console.warn = (...a) => { if (a[1] === 'things') return; bad++; warn(...a); }; // the things need pictures, which are missing here
const ctx = { scene: new THREE.Scene(), camera: null, light, updates: [], crowd: { people, rows, clock, poseNode: () => float(0), react: (k, s, p, own) => { const v = p && [p[0], p[2]].map(Math.round); if (!(s >= 0) || (p && !p.every(Number.isFinite))) { bad++; } log.push(`${t.toFixed(1)} ${k} ${s.toFixed(2)}${v ? ` at ${v}` : ''}${own ? ' patch' : ''}`); } } };
const F = addEnding(ctx); for (const u of ctx.updates) u(0, 0); let H = F.part('house'); if (!H) H = makeHouse(ctx); console.log(`${people.length} people, ${H.cloths?.count} cloths, ${(H.cloths?.count ?? 0) * 5} triangles`); if (!H.cloths) bad++;
const C = { saved: { rel: true, share: (s) => clamp(0.2 + s * 0.09, 0, 0.72), beats: { fall: 0, appeal: 1.3, house: 5, box: 11, answer: 14.5, mercy: 16, palm: 21, lap: 24, way: 40, gate: 44 } }, refused: { rel: false, share: () => 0.62, beats: { fall: 0, appeal: 1.3, house: 5, box: 9.5, answer: 13, refusal: 14.5, offer: 16, order: 18, blow: 21, dead: 22.5, palm: 34, lap: 37, way: 43, gate: 46 } }, hated: { rel: false, share: () => 0.12, beats: { fall: 0, appeal: 1.3, house: 5, box: 9.5, answer: 13, refusal: 14.5, offer: 16, blow: 19, dead: 20.5, lap: 30, gate: 40 } } };
for (const [name, c] of Object.entries(C)) {
  log = []; const men = [0, 1].map((i) => ({ man: { x: -7 + 2 * i, z: -1.5, shown: true } })), bout = { fighters: men, winner: 0, loser: 1, released: null }, todo = Object.entries(c.beats), end = todo.at(-1)[1] + 6; F.start({ bout, me: men[0], foe: men[1], player: 0 }); let level = -1, n = 0;
  for (t = 0; t < end; t += 1 / 30) { clock.value += 1 / 30; bout.share = t < 5 ? undefined : c.share(t - 5); if (t > c.beats.answer + 0.3) bout.released = c.rel; if (t > (c.beats.palm ?? c.beats.lap)) bout.result = {}; if (t > c.beats.lap) { const a = (t - c.beats.lap) * 0.16; men[0].man.x = 34 * Math.sin(a - 0.3); men[0].man.z = -18 * Math.cos(a); }
    if (t < 1 / 60) F.hear('appeal', men[1], {}); while (todo[0]?.[1] <= t) { const b = todo.shift()[0]; log.push(`${t.toFixed(1)} == ${b}`); F.hear('beat', null, { name: b }); } F.update(1 / 30);
    if (H.cloths.level !== level) { level = H.cloths.level; log.push(`${t.toFixed(1)} cloths ${level.toFixed(2)}`); } if (++n % 30 === 0 && H.parties.some((p) => p.k > 0.02)) log.push(`${t.toFixed(1)} loud: ${H.parties.map((p) => `${p.want} ${p.k.toFixed(2)}`).join(', ')}`); }
  if (level > 0.001 || H.cloths.hot.value.z > 0.05) { bad++; log.push(`cloths still up: ${level} ${H.cloths.hot.value.z}`); } console.log(`--- ${name}\n${log.join('\n')}`); F.stop(); if (H.cloths.mesh.visible) bad++;
}
console.log(bad ? `${bad} problems` : 'all good'); process.exit(bad ? 1 : 0);
