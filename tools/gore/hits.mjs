// Which wounds a normal bout gives, and how much they bleed: whole bouts without a picture, both men led by src/fight/mind.js.
// node tools/gore/hits.mjs [bouts]
import { arena, fights, castOf, man } from '../fight/setup.mjs';
import { openWound, meanRate } from '../../src/gore.js';
const { Fighter } = await import('../../src/fight/fighter.js'), { Bout } = await import('../../src/fight/bout.js'), { Mind } = await import('../../src/fight/mind.js'), { setSeed, rnd } = arena, { Games } = fights, { cast, PLACES, HOLES, ROSTER } = castOf;
const N = +(process.argv[2] ?? 12), DT = 1 / 48, all = [], bouts = []; setSeed(7);
const G = new Games({ ...await cast(man), places: PLACES, holes: HOLES.map((h) => ({ ...h })) }); G.on = () => {}; G.begin(); const pairs = [...ROSTER.flat().keys()].map((k) => G.rosters[k >> 1][k % 2]);
for (let n = 0; n < N; n++) {
  setSeed(4000 + n * 31); const [a, b] = pairs[n % pairs.length], fs = [a, b].map((m) => new Fighter(m, { skill: rnd(0.4, 0.8) })), minds = fs.map((f) => new Mind(f, { skill: f.skill ?? 0.6 })), got = { wounds: 0, armour: 0, block: 0, parry: 0, t: 0, kinds: `${a.kind} ${b.kind}` }; let B = null;
  B = new Bout({ pair: G.pairs[0], fighters: fs, minds, player: null, quick: true, on: (k, who, d) => { if (k in got) got[k]++; if (k !== 'wound' && k !== 'blow') return; got.wounds++; const h = { ...d, death: k === 'blow' || d.death }; if (!h.death && d.bare === false) h.cut = 'graze'; const w = openWound(h); let ml = 0; for (let t = 0; t < 20; t += 0.25) ml += meanRate(w, t, 0.5) * 0.25; all.push({ part: w.part, kind: w.kind, bare: d.bare, wound: d.wound, given: d.depth, depth: w.depth * 1000, len: w.len * 1000, ml20: ml, vessel: w.vein + w.artery > 0, death: w.death }); } });
  for (let t = 0; t < 400 && !B.gone && B.state !== 'end'; t += DT) { G.update(DT, 0, 0, false); got.t = B.fought; } B.end(); bouts.push(got); G.pairs[0].again = Infinity;
}
for (const b of bouts) console.log(`${b.kinds.padEnd(22)} ${b.t.toFixed(0)} s, wounds ${b.wounds}, armour ${b.armour}, block ${b.block}, parry ${b.parry}`);
const mid = (l) => { l = l.filter(Number.isFinite).sort((x, y) => x - y); return l.length ? [0.1, 0.5, 0.9].map((q) => l[Math.floor(q * (l.length - 1))].toFixed(1)).join(' / ') : '-'; };
for (const kind of ['graze', 'slash', 'thrust', 'fork']) { const l = all.filter((w) => w.kind === kind && !w.death); console.log(`${kind.padEnd(7)} ${String(l.length).padStart(4)}  harm ${mid(l.map((w) => w.wound))}  depth mm ${mid(l.map((w) => w.depth))}  length mm ${mid(l.map((w) => w.len))}  ml in 20 s ${mid(l.map((w) => w.ml20))}  vessel ${l.filter((w) => w.vessel).length}`); }
const at = {}; for (const w of all) at[w.part] = (at[w.part] ?? 0) + 1; console.log(at, 'held by padding:', all.filter((w) => w.bare === false).length, 'of', all.length, 'depth told by the fight:', all.filter((w) => w.given > 0).length);
