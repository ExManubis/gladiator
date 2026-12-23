// Places the houses round the building and stores them. Run after changing src/city/plan.js: node tools/city_plots.js
import { writeFileSync } from 'node:fs';
import { plots } from '../src/city/plan.js';
const q = plots(), r = (v, n) => Math.round(v * n);
writeFileSync(new URL('../src/city/plots.js', import.meta.url), `// Made by tools/city_plots.js. Per house: kind, type, x, z, y, turn, front, depth, height, rise of the ground, seed.
const D = [${q.map((o) => [o.kind, o.t, r(o.x, 10), r(o.z, 10), r(o.y, 10), r(o.rot, 200), r(o.w, 10), r(o.d, 10), r(o.h, 10), r(o.rise, 10), r(o.seed, 999)].join()).join(',')}];
export const HOUSES = []; for (let i = 0; i < D.length; i += 11) HOUSES.push({ kind: D[i], t: D[i + 1], x: D[i + 2] / 10, z: D[i + 3] / 10, y: D[i + 4] / 10, rot: D[i + 5] / 200, w: D[i + 6] / 10, d: D[i + 7] / 10, h: D[i + 8] / 10, rise: D[i + 9] / 10, seed: D[i + 10] / 999 });
`);
console.log(q.length, 'houses', [0, 1, 2].map((k) => q.filter((o) => o.kind === k).length));
