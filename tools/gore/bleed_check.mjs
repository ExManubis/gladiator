// Prints how typical wounds bleed and checks that the numbers stay sane: node tools/gore/bleed_check.mjs
import assert from 'node:assert/strict';
import * as G from '../../src/gore.js';
import { PARTS_OF_BODY, KINDS } from '../../src/fight/kinds.js';

const { openWound, bleedAt, meanRate } = G, PARTS = PARTS_OF_BODY.map((p) => p[0]), CUTS = ['graze', 'slash', 'thrust', 'fork'], DEPTHS = { graze: [0.0003, 0.0006, 0.001], slash: [0.002, 0.012, 0.03], thrust: [0.012, 0.05, 0.11], fork: [0.012, 0.04, 0.08] };
const total = (w, to, strain = 0, from = 0) => { let v = 0; for (let t = from + 0.25; t < to; t += 0.5) v += meanRate(w, t, strain) * 0.5; return v; }, f = (v, n, d) => v.toFixed(d).padStart(n);
const fine = (w, why) => { for (const [k, v] of Object.entries(w)) if (typeof v === 'number') assert(Number.isFinite(v) && v >= 0, `${why}: ${k} is ${v}`); for (const t of [0, 0.1, 1, 10, 100, 1000, 5000]) for (const s of [0, 0.5, 1]) { const q = bleedAt(w, t, { strain: s }); assert(Number.isFinite(q) && q >= 0 && q < 30, `${why}: ${q} ml/s at ${t} s`); } };
// a place on the skin where the luck meets both vessels, and one where it meets none, for the part
const spot = (what, cut, want) => { let best = null, q = want ? -1 : 1e9; for (let i = 0; i < 60; i++) { const at = [i * 0.37, 1.1, i * 0.11], w = openWound({ what, cut, at, depth: 0.2 }), v = w.vein + w.artery; if (want ? v > q : v < q) { q = v; best = at; } } return best; };

console.log('part   kind    depth  len gape mm | ml/s at 2 s, 60 s, 300 s | ml in 5 min, moving | drops/s  pulse  stops s | ml in 5 min with a vessel met');
for (const what of PARTS) for (const cut of CUTS) {
  const at = spot(what, cut, false), met = spot(what, cut, true); let last = -1, lastMet = -1;
  for (const depth of DEPTHS[cut]) {
    const h = { what, cut, depth, at, wound: 20, len: cut === 'slash' ? 0.08 : undefined }, w = openWound(h), m = openWound({ ...h, at: met }), why = `${what} ${cut} ${depth}`; fine(w, why); fine(m, why);
    const v = total(w, 300), vm = total(m, 300), busy = total(w, 300, 0.6); assert(v >= last - 1e-9 && vm >= lastMet - 1e-9, `${why}: deeper bleeds less`); assert(busy > v, `${why}: movement does not quicken`); last = v; lastMet = vm;
    assert(w.gape <= 0.03 && w.gape < w.len, `${why}: gape`); assert(vm < 1500, `${why}: ${vm} ml in five minutes`); assert(total(m, 3000) < 5000, `${why}: more than a man holds`); assert.equal(meanRate(m, m.clots + 1), 0, `${why}: does not stop`); if (cut === 'graze') assert(v < 1 && w.spray === 0, `${why}: a graze runs`);
    if (!/R$/.test(what)) console.log(`${what.padEnd(6)} ${cut.padEnd(6)} ${f(w.depth * 1000, 5, 1)} ${f(w.len * 1000, 4, 0)} ${f(w.gape * 1000, 5, 1)}   | ${f(meanRate(w, 2), 6, 3)} ${f(meanRate(w, 60), 6, 3)} ${f(meanRate(w, 300), 6, 3)} | ${f(v, 6, 1)} ${f(busy, 6, 1)} | ${f(meanRate(w, 2) / G.DROP_ML, 5, 1)}  ${f(m.pulse, 4, 2)} ${f(w.clots, 6, 0)} | ${f(vm, 6, 1)}`);
  }
}

// shallow cuts stop by themselves and only strain opens them again
const s = openWound({ what: 'armL', cut: 'slash', depth: 0.002, len: 0.06 }); assert(s.clots <= 480 && meanRate(s, s.clots) === 0 && meanRate(s, 600, 1) > 0 && meanRate(s, 600, 0.4) === 0); assert(total(s, 600) < 15);
// a stab in the belly bleeds little outside, less than the same stab in the thigh; the scalp more than the arm
const q = (what, cut, depth) => total(openWound({ what, cut, depth, len: cut === 'slash' ? 0.05 : undefined, at: spot(what, cut, false) }), 300); assert(q('belly', 'thrust', 0.12) < 25 && q('belly', 'thrust', 0.12) < 0.5 * q('thighL', 'thrust', 0.12)); assert(q('head', 'slash', 0.004) > 2 * q('armL', 'slash', 0.004));
// more harm without a depth is a deeper wound, for every type of fighter
for (const kind of [undefined, ...Object.values(KINDS)]) for (const what of PARTS) for (const cut of CUTS) { let d = 0; for (let wound = 8; wound <= 58; wound += 5) { const w = openWound({ what, cut, wound, bare: true, by: kind && { kind } }); assert(w.depth >= d); d = w.depth; fine(w, `${what} ${cut} ${wound}`); } }
// every field may be missing or broken
for (const bad of [undefined, null, {}, { what: 'chest' }, { what: 'shield' }, { what: 'nose', wound: 9 }, { wound: NaN, k: NaN, depth: NaN, len: NaN, speed: NaN, at: [NaN, 0, 0], dir: [0, 0, 0], path: [] }, { cut: 'bite', path: [[0, 1, 0], [0, 1, 0]] }, { depth: -1, len: -1, wound: -5 }, { depth: Infinity, len: Infinity, wound: 1e9, k: 1e9, speed: 1e9 }, { depth: null, len: null, at: null, dir: null, path: null, by: null }]) fine(openWound(bad), JSON.stringify(bad) ?? 'nothing');
assert.equal(bleedAt(openWound({ what: 'shield', wound: 30 }), 5), 0); assert.equal(bleedAt(null, 5), 0); assert.equal(meanRate(s, NaN), 0);
// along and across the lines of the skin; a death blow ebbs; the beat is there and stays weak
const belly = (path) => openWound({ what: 'belly', cut: 'slash', depth: 0.01, len: 0.1, path }).gape; assert(belly([[0, 1, 0], [0, 1.1, 0]]) > 2 * belly([[0, 1, 0], [0.1, 1, 0]]));
const end = openWound({ what: 'neck', cut: 'thrust', depth: 0.09, death: true }); assert(end.artery > 0 && end.pulse <= 0.45 && meanRate(end, 120) < 0.1 && total(end, 300) < 400);
// drops and stains
let was = 0; for (const h of [0, 0.1, 0.5, 1, 2, 6]) { const d = G.stainWidth(G.DROP_ML, h); assert(d >= was && d > 0.005 && d < 0.02); was = d; } assert(Math.abs(G.stainWidth(0.05, 6, 'smooth') - 0.0185) < 0.0015); assert.equal(G.stainWidth(0, 1), 0); for (const [ml, v] of [[0.000613, 2.29], [0.001195, 3.32], [0.00502, 4.69], [0.0506, 7.65]]) assert(Math.abs(G.fallSpeed(ml, 50) / v - 1) < 0.28, `${ml} ml falls at ${G.fallSpeed(ml, 50)}`);
assert(G.castOff(14) < G.castOff(5) && G.castOff(5) < G.DROP_ML); for (const c of Object.values(G.COLOUR)) assert(c.every((v) => v > 0 && v < 1)); for (const [a, b] of Object.values(G.DRYING)) assert(a > 0 && a < b);
console.log(`\none drop on sand: ${[0.3, 1, 1.5].map((h) => `${(G.stainWidth(0.05, h) * 1000).toFixed(1)} mm from ${h} m`).join(', ')}; poured on sand: ${[1, 10, 100].map((m) => `${m} ml ${(G.soakWidth(m) * 100).toFixed(1)} cm`).join(', ')}`);
console.log(`thrown off a blade: ${[5, 9, 14].map((v) => `${(G.castOff(v) * 1000).toFixed(1)} microlitres at ${v} m/s`).join(', ')}; a run of 0.02 ml/s is ${(G.runThick(0.02) * 1000).toFixed(2)} mm thick and flows ${(G.runSpeed(0.02) * 100).toFixed(1)} cm/s\nsane`);
