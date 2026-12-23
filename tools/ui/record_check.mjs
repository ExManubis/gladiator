// node tools/ui/record_check.mjs : the player's record and his opponents, with a memory that is only pretended.
import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
let n = 0; const fresh = () => import(`../../src/ui/record.js?${n++}`), KEEP = 'colosseum record'; let R = await fresh();
const bout = (me, level, mark, foeMark, foe) => R.add({ me, foe: foe ?? R.FOE[me], level, mark, foeMark, time: 100 });

assert.deepEqual([0, 1, 4, 5, 9, 14, 40, 60].map(R.NUMERAL), ['0', 'I', 'IIII', 'V', 'VIIII', 'XIIII', 'XXXX', 'LX']);
assert.deepEqual(R.of('thraex'), { fights: 0, wins: 0, marks: [], dead: false });

// everybody meets somebody at each level; the name holds still until there was a bout, then it is another, and he is still that one after loading again
for (const me in R.FOE) for (const level of [0, 1, 2]) {
  const o = R.opponent(me, level); assert.equal(o.kind, R.FOE[me]); assert.ok(o.name); assert.deepEqual(R.opponent(me, level), o); assert.equal(o.fights, 0, 'only bouts of this game are counted'); assert.match(o.name, /^[A-Z][a-z]+$/, 'one borrowed name, no family name');
  assert.equal(o.wins, 0); assert.equal(o.met, null); const others = [0, 1, 2].filter((l) => l !== level).map((l) => R.opponent(me, l).name);
  const b = bout(me, level, 'V', 'M'); assert.equal(b.name, o.name, 'the name stands in the bout'); const next = R.opponent(me, level); assert.notEqual(next.name, o.name); assert.deepEqual([0, 1, 2].filter((l) => l !== level).map((l) => R.opponent(me, l).name), others, 'the other levels do not move');
  const again = await fresh(); assert.deepEqual(again.opponent(me, level), next);
}
// a man who was let go comes back, and the bout with him is counted; a man who died does not while another is left
R.forget(); assert.equal(mem.has(KEEP), false); const one = R.opponent('murmillo', 2); bout('murmillo', 2, 'M', 'V'); const two = R.opponent('murmillo', 2); bout('murmillo', 2, 'V', 'P'); const back = R.opponent('murmillo', 2);
assert.equal(back.name, one.name); assert.equal(back.fights, 1); assert.equal(back.wins, 1); assert.equal(back.met.foeMark, 'V'); for (let i = 0; i < 6; i++) { assert.notEqual(R.opponent('murmillo', 2).name, two.name); bout('murmillo', 2, 'V', 'M'); }
for (let i = 0; i < 9; i++) { assert.ok(R.opponent('thraex', 1).name); bout('thraex', 1, 'V', 'P'); } assert.equal(R.opponent('thraex', 1).met, null, 'when all have died another man has the name');
assert.equal(R.opponent('murmillo', 1, 'hoplomachus').kind, 'hoplomachus'); assert.equal(R.opponent('nobody', 9).level, 2);

// his own record: wins, results, and a new man after a death
R.forget(); for (const m of ['V', 'M', 'S', 'V']) bout('secutor', 0, m, 'M'); assert.deepEqual(R.of('secutor'), { fights: 4, wins: 2, marks: ['V', 'M', 'S', 'V'], dead: false });
bout('secutor', 0, 'P', 'V'); assert.equal(R.of('secutor').dead, true); assert.equal(R.of('secutor').fights, 0); bout('secutor', 0, 'V', 'M'); assert.deepEqual(R.of('secutor').marks, ['V']); assert.equal(R.of('retiarius').fights, 0); assert.equal(R.bouts('secutor').length, 6);
// only so many bouts are kept, and the opponent still changes
for (let i = 0; i < 80; i++) { const was = R.opponent('retiarius', 1).name; bout('retiarius', 1, 'V', 'M'); assert.notEqual(R.opponent('retiarius', 1).name, was); } assert.equal(R.bouts().length, 60);
// a record from before there were names, a broken one, and none at all
mem.set(KEEP, JSON.stringify({ v: 1, bouts: [{ me: 'thraex', foe: 'murmillo', level: 1, mark: 'V', foeMark: 'M', time: 9 }] })); R = await fresh(); assert.equal(R.of('thraex').wins, 1); bout('thraex', 1, 'V', 'M'); assert.equal(R.of('thraex').wins, 2);
{ const good = { me: 'thraex', foe: 'murmillo', level: 1, mark: 'V', foeMark: 'M' }; for (const bad of [null, 5, {}, { me: 'murmillo' }, { ...good, foe: 'nobody' }, { ...good, mark: 'X' }, { ...good, foeMark: undefined }, { ...good, me: 'constructor' }]) { mem.set(KEEP, JSON.stringify({ v: 1, bouts: [bad, good], met: { 'thraex 0': 'a', 'thraex 1': -3, 'thraex 2': 1.5, 'murmillo 1': 4 } })); R = await fresh(); assert.equal(R.bouts().length, 1, 'only the whole line is read'); for (const me in R.FOE) for (const l of [0, 1, 2]) assert.ok(R.opponent(me, l).name); } }
for (const met of [null, 7, 'a', []]) { mem.set(KEEP, JSON.stringify({ v: 1, bouts: [], met })); R = await fresh(); assert.ok(R.opponent('murmillo', 0).name); }
mem.set(KEEP, '{oh'); R = await fresh(); assert.equal(R.bouts().length, 0); globalThis.localStorage = undefined; R = await fresh(); bout('thraex', 0, 'V', 'M'); assert.equal(R.of('thraex').wins, 1); R.forget();
console.log('record: all well');
