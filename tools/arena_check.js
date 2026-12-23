// Runs the games without a picture and checks them: feet that slide, distances, the edge of the sand, holes, states that never end.
// node tools/arena_check.js [minutes] [seed]
import { readFileSync } from 'node:fs'; import { inflateSync } from 'node:zlib';
import { Man, setSeed, wrap, BONE } from '../src/arena_man.js';
import { Games, inside } from '../src/arena_fight.js';
import { cast, HOLES, PLACES } from '../src/arena_cast.js';
import { findGear } from '../src/arena_rig.js';

const DIR = new URL('../assets/people/', import.meta.url).pathname, LIST = JSON.parse(readFileSync(`${DIR}people.json`)).outfits;
function unpack(name, lod) { // as unpack in people.js
  const o = LIST.find((x) => x.name === name), { verts: n, tris } = o.lods[lod], z = inflateSync(readFileSync(`${DIR}${name}_${lod}.bin`)), b = z.buffer.slice(z.byteOffset, z.byteOffset + z.length); let q = 0; const read = (T, len) => { const a = new T(b.slice(q, q + len * T.BYTES_PER_ELEMENT)); q += len * T.BYTES_PER_ELEMENT; for (let i = 1; i < len; i++) a[i] += a[i - 1]; return a; }, pos = new Int16Array(n * 8), skin = new Uint8Array(n * 12), put = (d, s, a, r) => { for (let i = 0; i < n; i++) d[i * s + a] = r[i]; };
  for (let c = 0; c < 6; c++) { const r = read(Int16Array, n); if (c < 3) put(pos, 8, c, r); } for (let c = 0; c < 6; c++) read(Int8Array, n); for (let c = 0; c < 2; c++) read(Uint16Array, n); for (let c = 0; c < 10; c++) put(skin, 12, c, read(Uint8Array, n)); return { joints: o.joints, d: { pos, skin, index: read(Uint16Array, tris * 3), verts: n } };
}
const minutes = +(process.argv[2] ?? 10), t0 = performance.now(), gears = {}, man = (kind, o = {}) => { const g = (gears[kind] ??= (() => { const { joints, d } = unpack(kind, 'mid'), { weapon, shield } = findGear(d, joints); return { joints, gear: { weapon, shield } }; })()); return new Man(kind, g.joints, o.gear?.(g.joints) ?? g.gear); };
const problems = new Map(), bad = (what, n = 0) => { const p = problems.get(what) ?? { n: 0, worst: 0, at: 0 }; p.n++; if (Math.abs(n) >= Math.abs(p.worst)) { p.worst = n; p.at = G.now; } problems.set(what, p); };
let G; const totals = { bouts: 0, hits: 0, shield: 0, clash: 0, steps: 0 }, V = new Float64Array(3);
for (const seed of [+(process.argv[3] ?? 7), 11, 23]) {
  setSeed(seed); G = new Games({ ...await cast(man), places: PLACES, holes: HOLES.map((h) => ({ ...h })) }); G.on = (k) => { totals[k] = (totals[k] ?? 0) + 1; }; G.begin(); if (seed !== +(process.argv[3] ?? 7) && minutes >= 10 && performance.now() - t0 > 25000) break;
  const dt = 1 / 60, marks = new Map(), closest = [9, 9], deep = [0]; let slip = 0, tipFar = 0;
  for (let i = 0; i < minutes * 3600; i++) {
    // a visitor who wanders about, stands still or runs through
    const t = i * dt, ex = 14 * Math.sin(t * 0.031), ez = 9 * Math.sin(t * 0.023 + 1), on = Math.sin(t * 0.02) > -0.3; G.update(dt, ex, ez, on);
    for (const m of G.men) { if (!m.shown) { marks.delete(`${G.men.indexOf(m)} 0`); marks.delete(`${G.men.indexOf(m)} 1`); continue; } if (!Number.isFinite(m.x + m.cur[0] + m.body.P[60] + m.body.R[100])) { bad('not a number'); break; } const g = inside(m.x, m.z);
      if (g < 0.9 && !(m.through || (m.pair?.state === 'come' && Math.abs(m.z) < 2))) bad('at the wall ' + m.kind + ' ' + (m.pair?.state ?? 'staff'), g); for (const h of G.holes) { const d = Math.hypot(m.x - h.x, m.z - h.z); if (d < h.r - 0.25) bad('in a hole ' + m.kind, d); }
      m.feet.forEach((f, k) => { const id = `${G.men.indexOf(m)} ${k}`; if (!f.on || f.strike < 0) { marks.delete(id); return; } const b = (k ? BONE.ball_r : BONE.ball_l) * 3; m.toWorld(m.body.P[b], m.body.P[b + 1], m.body.P[b + 2], V); const q = marks.get(id); if (!q) { marks.set(id, [V[0], V[2], V[1]]); totals.steps++; } else { const s = Math.hypot(V[0] - q[0], V[2] - q[1]); slip = Math.max(slip, s); if (s > 0.04) bad(`foot slides ${m.kind} ${m.pair?.state ?? m.job?.stage ?? 'idle'}`, s); } if (V[1] - m.y > 0.075) bad('foot in the air ' + m.kind + ' ' + (m.pair?.state ?? 'staff'), V[1] - m.y); });
    }
    for (const p of G.pairs) { if (!p.men) continue; const [a, b] = p.men; if (p.state === 'spar') { const d = Math.hypot(a.x - b.x, a.z - b.z); closest[p.i] = Math.min(closest[p.i], d); if (d < 0.85) bad('too close', d); if (d > 5) bad('too far apart', d); const f = Math.abs(wrap(Math.atan2(b.x - a.x, b.z - a.z) - a.yaw)); if (f > 0.9) bad('looks away', f); for (const [x, y] of [[a, b], [b, a]]) { const keep = x.fix.slice(), q = x.yield(y); x.fix.set(keep); if (q > 0.05) bad(`weapon through ${y.kind}`, q); } }
      if (on) for (const m of p.men) { const d = Math.hypot(m.x - ex, m.z - ez); if (m.shown && d < 0.45) bad('visitor walks through ' + p.state, d); }
      const limit = { come: 80, ready: 10, spar: 220, down: 45, leave: 160 }[p.state]; if (p.t > limit) bad('stuck in ' + p.state, p.t); if (p.state === 'leave' && !p.counted) { p.counted = 1; totals.bouts++; } if (p.state === 'come') p.counted = 0; }
    for (const m of G.staff) if (m.job && (m.job.t ?? 0) > 120) bad('job never ends ' + m.kind + ' ' + m.job.stage, m.job.t);
  }
  console.log(`seed ${seed}: ${minutes} minutes, largest slide ${(slip * 100).toFixed(1)} cm, closest ${closest.map((d) => d.toFixed(2)).join(' and ')} m`);
}
const s = (performance.now() - t0) / 1000; console.log(totals, `${s.toFixed(1)} s`); if (process.argv[4]) for (const [k, v] of [['murmillo', 'thraex']]) console.log(k, v);
for (const [k, v] of [...problems].sort((a, b) => b[1].n - a[1].n)) console.log('PROBLEM', k, v.n, 'times, worst', v.worst.toFixed(3), 'at', v.at.toFixed(1)); if (!problems.size) console.log('no problems'); process.exit(problems.size ? 1 : 0);
