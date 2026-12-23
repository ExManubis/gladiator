// Does the man's own board go through his helmet? node tools/hero/head_check.mjs [seconds for each seed] [seeds]
// The fights of src/arena_fight.js for every type. The brim is taken as a ring round the head, the visor as an arc under it. Counted: pictures with more than 2 cm.
import { man, arena, fights, castOf } from './men.mjs';
const SEC = +(process.argv[2] ?? 40), SEEDS = +(process.argv[3] ?? 2), { sin, cos, abs, min, sqrt } = Math, HEAD = 5, book = {}, rows = {}, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ring = (w, d, y, w2, d2) => { const l = []; for (let i = -6; i <= 6; i++) { const a = i * 0.26; l.push([sin(a) * w, y, cos(a) * d], [sin(a) * w2, 0.03, cos(a) * d2]); } return l; }, BRIM = ring(0.17, 0.21, 0.125, 0.1, 0.15), ROUND = ring(0.125, 0.15, 0.1, 0.09, 0.14); // from the joint of the head: to his left, up, forward
export function headInBoard(m) {
  const { P, R, plate: p } = m.body; if (m.modeL !== 1 || !p) return 0; let worst = 0; const o = HEAD * 9;
  for (const v of /secutor|provocator/.test(m.kind) ? ROUND : BRIM) {
    const q = [0, 1, 2].map((i) => P[HEAD * 3 + i] + R[o + i * 3] * v[0] + R[o + i * 3 + 1] * v[1] + R[o + i * 3 + 2] * v[2] - p.c[i]), a = dot(q, p.ac) / p.hw, b = dot(q, p.up) / p.hh; if (abs(a) > 1 || abs(b) > 1) continue;
    worst = Math.max(worst, min((dot(q, p.n) - (p.front - p.back - p.sag * a * a)) / sqrt(1 + ((2 * p.sag * a) / p.hw) ** 2), (1 - abs(a)) * p.hw, (1 - abs(b)) * p.hh));
  } return worst;
}
for (let s = 0; s < SEEDS; s++) for (const L of [[['thraex', 'murmillo'], ['retiarius', 'secutor']], [['hoplomachus', 'murmillo'], ['provocator', 'provocator']]]) {
  arena.setSeed(7 + s * 4); const G = new fights.Games({ ...await castOf.cast(man, 1), rosters: L.map((r) => [[man(r[0]), man(r[1])]]), places: castOf.PLACES, holes: castOf.HOLES.map((h) => ({ ...h })) }); G.begin();
  for (let i = 0; i < SEC * 60; i++) { G.update(1 / 60, 0, 0, false); for (const p of G.pairs) for (const m of p.men ?? []) if (/spar|ready/.test(p.state) && m.shown && m.modeL === 1 && !m.now.raw) {
    const d = headInBoard(m), b = (book[m.kind] ??= { n: 0, over: 0, worst: 0, at: '' }), c = `${m.kind} ${m.act?.name ?? m.now.name.split('/')[1]}`, r = (rows[c] ??= [0, 0, 0]); b.n++; r[1]++; r[2] = Math.max(r[2], d); if (d > 0.02) { b.over++; r[0]++; } if (d > b.worst) { b.worst = d; b.at = `seed ${7 + s * 4} ${G.now.toFixed(2)} ${c}`; }
  } }
}
let bad = 0; for (const [k, b] of Object.entries(book)) { bad = Math.max(bad, b.over / b.n); console.log(`${k.padEnd(12)} ${((100 * b.over) / b.n).toFixed(2).padStart(6)} % over 2 cm, most ${(b.worst * 100).toFixed(1)} cm (${b.at})`); }
console.log(Object.entries(rows).filter((r) => r[1][0]).sort((x, y) => y[1][0] - x[1][0]).slice(0, 16).map(([k, [a, n, w]]) => `${k} ${a} of ${n}, most ${(w * 100).toFixed(0)} cm`).join('\n')); process.exitCode = bad > 0.01 ? 1 : 0;
