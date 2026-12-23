// Measures the career with real fights: a scripted player (human of tools/fight/players.mjs) in src/fight/bout.js against the Mind, with what src/career/life.js hands over. No picture.
// node tools/career/balance.mjs mix <fights> <seed> <file>   fights with everything drawn at random, one line of JSON each, added to <file>
// node tools/career/balance.mjs read <file> ...              what those fights say: is each habit true, what does each thing carried in count for
// node tools/career/balance.mjs tells <fights> <seed>        what it is worth to know a habit
// node tools/career/balance.mjs lives <lives> <seed> [plan]  whole lives, every bout fought. plan: how the weeks are spent, see PLANS
// node tools/career/balance.mjs odds <lives> <file> ...      thousands of lives, the bouts drawn by what the fights in the files say
// HABIT=rush,shove only these in mix; LEVEL=0..2 the level of play.js (it only sets EASE there), KIND=murmillo one type only
import { readFileSync, appendFileSync } from 'node:fs';
process.argv.splice(2, 0, 'none'); // so that nothing below reads our words as its own
const { arena, fights, castOf, man } = await import('../fight/setup.mjs'), { PLAYERS } = await import('../fight/players.mjs'), L = await import('../../src/career/life.js');
const { Fighter } = await import('../../src/fight/fighter.js'), { Mind, STYLES } = await import('../../src/fight/mind.js'), { Bout } = await import('../../src/fight/bout.js');
const [what = '', ...args] = process.argv.slice(3), { setSeed, clamp } = arena, DT = 1 / 48, LEVEL = +(process.env.LEVEL ?? 0), KINDS = process.env.KIND ? [process.env.KIND] : Object.keys(L.KINDS);
const EASE = Function(`return ${readFileSync(new URL('../../src/fight/play.js', import.meta.url), 'utf8').match(/const EASE = (\{.*?\});/)[1]}`)(); // the table of play.js itself
let s = 1; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, any = (l) => l[Math.floor(rnd() * l.length)];

// ---- one bout, as start() of play.js sets it up
let G = null;
async function sand() { setSeed(7); G = new fights.Games({ ...await castOf.cast(man), places: castOf.PLACES, holes: castOf.HOLES.map((h) => ({ ...h })) }); G.on = () => {}; G.begin(); const two = new Set(G.rosters.flat(2)); for (const m of G.men) if (!two.has(m)) m.update = function (dt) { this.vx = this.wantX ?? 0; this.vz = this.wantZ ?? 0; this.x += this.vx * dt; this.z += this.vz * dt; if (this.wantYaw !== undefined) this.yaw = this.wantYaw; }; } // the staff only slides about: that saves half the work
export function fight(kind, o, seed) {
  setSeed(seed); for (let i = 0; i < 9; i++) arena.rnd(); const all = G.rosters.flat(), two = all.find((p) => p.some((m) => m.kind === kind) && p.some((m) => m.kind === o.foe && m.kind !== kind)), a = two[0].kind === kind ? 0 : 1;
  const men = two.map((m, i) => new Fighter(m, i === a ? { skill: o.trained } : {})), me = men[a], foe = men[1 - a], minds = men.map((f, i) => (i === a ? null : new Mind(f, { skill: clamp(o.skill - (EASE[kind]?.[LEVEL] ?? 0)), style: o.style ? { ...STYLES[f.man.kind], ...o.style } : null })));
  const n = { over: 0, low: 0, thrust: 0, cut: 0, bash: 0, feint: 0, into: 0, wait: [], tired: 0, near: 0, fight: 0, held: 0 }; let drawn = 0, B = null, mine = -9;
  B = new Bout({ pair: G.pairs[0], fighters: men, minds, player: a, on: (k, who, d) => { if (B?.state !== 'fight') return; if (who === me && k === 'draw') mine = B.t; if (who !== foe) return; if (k === 'draw') drawn = B.t; else if (k === 'feint') n.feint++; else if (k === 'drive') { n[d.line]++; if (d.line !== 'bash') { n.wait.push(B.t - drawn); if (B.t - drawn > 0.5) n.held++; if (B.t - mine < 1.1) n.into++; } } } });
  if (o.strength) me.strength = o.strength; Object.assign(me.wounds, o.wounds ?? {}); me.foe ??= foe; foe.foe ??= me; me.order.cover = false; const P = (o.player ?? PLAYERS.human)(me); let t = 0;
  for (; t < 700 && B.state !== 'verdict' && B.state !== 'end'; t += DT) { if (B.state === 'fight') { P.think(DT); n.fight += DT; if (foe.breath < 30) n.tired += DT; if (foe.far() < 1.6) n.near += DT; } else { const q = me.order; q.strike = q.bash = q.dash = q.cover = false; q.forward = q.right = 0; if (q.net) q.net = false; } G.update(DT, 0, 0, false); }
  const w = B.draw ? null : B.winner === a ? 'me' : 'foe', released = !!B.released, r = { winner: w, how: B.how, released, killed: w && !released ? (w === 'me' ? 'foe' : 'me') : null, spared: false, favour: B.favour[a], time: B.fought, wounds: { ...me.wounds }, strength: me.strength, n }; n.wait = n.wait.reduce((x, y) => x + y, 0) / (n.wait.length || 1); B.end(); G.pairs[0].again = Infinity; return r;
}
if (what === 'mix') {
  s = +args[1] * 7919; await sand(); const T = performance.now();
  for (let i = 0; i < +args[0]; i++) {
    const kind = KINDS[i % KINDS.length], foe = any(L.KINDS[kind]), hs = Object.keys(L.HABITS).filter((h) => !L.HABITS[h].not?.includes(foe)), hs2 = process.env.HABIT ? hs.filter((h) => process.env.HABIT.includes(h)) : hs, habit = !hs2.length || rnd() < (process.env.HABIT ? 0.35 : 0.2) ? null : any(hs2), trained = any([0.5, 0.9]), hurt = rnd() < 0.4, part = any(['thighL', 'armR', 'chest', 'armL']), skill = 0.1 + rnd() * 0.85;
    const r = fight(kind, { foe, skill, trained, style: habit && L.HABITS[habit].set, strength: hurt ? 70 : 100, wounds: hurt ? { [part]: 0.26 } : {} }, 1 + Math.floor(rnd() * 2e9)); appendFileSync(args[2], `${JSON.stringify({ kind, foe, habit, trained, hurt: +hurt, part: hurt ? part : null, skill, r })}\n`);
  }
  console.log(`${args[0]} fights, ${((performance.now() - T) / 1000).toFixed(0)} s`);
}

// ---- a player who knows what the other man likes: he holds his shield there whenever he covers himself, and one who only covers himself and never begins
const knows = (at) => (f) => { const p = PLAYERS.human(f); return { think(dt) { p.think(dt); if (f.order.cover) f.order.pitch = at; } }; };
if (what === 'tells') { // what is it worth to have watched him; and who begins when the player does not
  s = +args[1] * 7919; await sand(); const sum = {}, put = (k, v) => { const e = (sum[k] ??= [0, 0]); e[0] += v; e[1]++; };
  for (let i = 0; i < +args[0]; i++) for (const habit of ['high', 'low']) for (const k of [0, 1]) { const kind = any(KINDS.filter((x) => L.KINDS[x].some((q) => !L.HABITS[habit].not?.includes(q)))), foe = any(L.KINDS[kind].filter((q) => !L.HABITS[habit].not?.includes(q))), r = fight(kind, { foe, skill: 0.5, trained: 0.75, style: L.HABITS[habit].set, player: k ? knows(habit === 'high' ? 0.4 : -0.4) : null }, 1 + Math.floor(rnd() * 2e9)); put(`${habit} ${k ? 'known' : 'not known'}`, r.winner === 'me' ? 1 : 0); }
  for (let i = 0; i < +args[0] / 3; i++) for (const habit of [null, 'wait', 'rush']) { const kind = KINDS[i % KINDS.length], foe = L.KINDS[kind][0], r = fight(kind, { foe, skill: 0.5, trained: 0.75, style: habit && L.HABITS[habit].set, player: PLAYERS.turtle }, 5000 + i); put(`blows a minute at a man who never begins: ${habit ?? 'no habit'}`, (60 * (r.n.over + r.n.low + r.n.thrust + r.n.cut)) / r.n.fight); }
  for (const k in sum) console.log(k, (sum[k][0] / sum[k][1]).toFixed(2), 'of', sum[k][1]);
}

// ---- what the fights say. A curve through all of them at once (logistic), so that every fight tells of every thing
const read = (files) => files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x))), ease = (x) => EASE[x.kind]?.[x.level ?? LEVEL] ?? 0, HAB = Object.keys(L.HABITS), KS = Object.keys(L.KINDS);
const row = (x) => [...KS.map((k) => +(k === x.kind)), x.skill - ease(x) - 0.5, x.trained - 0.7, (x.strength - 100) / 30, ...HAB.map((h) => +(h === x.habit))], won = (x) => (x.r.winner === 'me' ? 1 : x.r.winner ? 0 : 0.5), odd = (z) => 1 / (1 + Math.exp(-z));
function curve(list) {
  const X = list.map(row), y = list.map(won), k = X[0].length, soft = X[0].map((_, i) => (i < 7 ? 0.05 : 2)); let b = new Array(k).fill(0), I; // soft: habits are drawn a little towards nothing, few fights each
  for (let q = 0; q < 12; q++) {
    const H = X[0].map((_, i) => X[0].map((_, j) => (i === j ? soft[i] : 0))), g = b.map((v, i) => -soft[i] * v); X.forEach((r, n) => { const p = odd(r.reduce((a, v, i) => a + v * b[i], 0)), w = p * (1 - p); for (let i = 0; i < k; i++) if (r[i]) { g[i] += r[i] * (y[n] - p); for (let j = 0; j < k; j++) H[i][j] += r[i] * r[j] * w; } });
    const M = H.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]); for (let i = 0; i < k; i++) { const d = M[i][i]; for (let j = 0; j < 2 * k; j++) M[i][j] /= d; for (let l = 0; l < k; l++) if (l !== i) { const f = M[l][i]; if (f) for (let j = 0; j < 2 * k; j++) M[l][j] -= f * M[i][j]; } } I = M.map((r) => r.slice(k)); b = b.map((v, i) => v + I[i].reduce((a, h, j) => a + h * g[j], 0));
  }
  return { b, off: I.map((r, i) => Math.sqrt(r[i])), at: (x) => odd(row(x).reduce((a, v, i) => a + v * b[i], 0)) };
}
const mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1), pc = (v) => `${(100 * v).toFixed(0)}`, SHOW = { // what is counted of the other man, a share or a number a minute
  blows: (n) => (60 * (n.over + n.low + n.thrust + n.cut)) / n.fight, 'feint %': (n) => (100 * n.feint) / (n.feint + n.over + n.low + n.thrust + n.cut || 1), 'over %': (n) => (100 * n.over) / (n.over + n.low + n.thrust + n.cut || 1), 'low %': (n) => (100 * n.low) / (n.over + n.low + n.thrust + n.cut || 1), 'shoves': (n) => (60 * n.bash) / n.fight, 'arm back s': (n) => n.wait, 'held %': (n) => (100 * (n.held ?? 0)) / (n.over + n.low + n.thrust + n.cut || 1), 'into %': (n) => (100 * n.into) / (n.over + n.low + n.thrust + n.cut || 1), 'tired %': (n) => (100 * n.tired) / n.fight };
if (what === 'read') {
  const l = read(args).map((x) => ({ ...x, strength: x.strength ?? (x.hurt ? 70 : 100) })), c = curve(l), names = [...KS, 'skill +1', 'trained +1', 'strength +30', ...HAB]; console.log(`${l.length} fights, won ${pc(mean(l.map(won)))} %, middle length ${l.map((x) => x.r.time).sort((a, b) => a - b)[l.length >> 1].toFixed(0)} s`);
  console.log(names.map((n, i) => `${n} ${c.b[i].toFixed(2)} (+-${c.off[i].toFixed(2)})`).join('  ')); console.log(`near even: trained 0.9 for 0.5 is ${pc(c.b[5] * 0.4 * 0.25)} points, strength 100 for 70 ${pc(c.b[6] * 0.25)}, skill 0.1 less ${pc(-c.b[4] * 0.1 * 0.25)}`);
  for (const [n, f] of [['trained 0.5', (x) => x.trained < 0.6], ['trained 0.9', (x) => x.trained > 0.8], ['hurt', (x) => x.strength < 100], ['whole', (x) => x.strength === 100], ...['thighL', 'armR', 'chest', 'armL'].map((p) => [p, (x) => x.part === p])]) { const q = l.filter(f); console.log(`  ${n}: ${pc(mean(q.map(won)))} % of ${q.length}`); }
  for (const foe of [...new Set(l.map((x) => x.foe))]) { console.log(`\n${foe.padEnd(14)}fights ${Object.keys(SHOW).map((k) => k.padStart(10)).join(' ')}   beats the player, points more than without a habit`); for (const h of [null, ...HAB]) { const q = l.filter((x) => x.foe === foe && (x.habit ?? null) === h); if (q.length) console.log(`  ${(h ?? 'no habit').padEnd(12)}${String(q.length).padStart(5)}  ${Object.values(SHOW).map((f) => mean(q.map((x) => f(x.r.n))).toFixed(1).padStart(10)).join(' ')}   ${h ? pc(mean(q.map((x) => 1 - won(x) - (1 - c.at({ ...x, habit: null }))))) : ''}`); } }
  console.log('\nall together, points stronger than without a habit:', HAB.map((h, i) => `${h} ${pc(-c.b[7 + i] * 0.25)} (+-${pc(c.off[7 + i] * 0.25)})`).join('  '));
  for (const [n, f] of [['who won', (x) => x.r.winner === 'me'], ['who lost', (x) => x.r.winner === 'foe']]) { const q = l.filter((x) => f(x) && x.strength === 100), v = q.map((x) => Object.values(x.r.wounds).filter((w) => w >= 0.12)); console.log(`wounds of the player ${n}: ${mean(v.map((w) => w.length)).toFixed(1)} that count, of ${mean(v.flat()).toFixed(2)}; favour ${mean(q.map((x) => x.r.favour)).toFixed(0)}; the loser dies in ${pc(mean(q.map((x) => +!!x.r.killed)))} %`); }
}

// ---- lives. How the weeks are spent
const PLANS = {
  sense: (S) => (L.strength(S) < 88 ? 'heal' : L.canWatch(S) && S.third === 2 && S.trained > 0.75 ? 'watch' : 'train'), train: () => 'train', heal: (S) => (L.canHeal(S) ? 'heal' : 'train'), watch: (S) => (L.canWatch(S) ? 'watch' : L.strength(S) < 88 ? 'heal' : 'train'), idle: () => 'watch', half: (S) => (S.third === 1 ? 'train' : L.canHeal(S) ? 'heal' : L.canWatch(S) ? 'watch' : 'train') };
function weeks(S, plan) { while (S.third < 3) { const e = L.happens(S); if (e && e !== 'none') L.answer(S, rnd() < 0.6); let a = plan(S); L.spend(S, a, 0.7); } }
function life(i, plan, one, tell) {
  let S = L.born({ origin: Object.keys(L.ORIGINS)[i % 3], kind: KINDS[i % KINDS.length], name: 'Nemo', seed: i * 7919 + 13 }), guard = 0;
  while (!S.end && guard++ < 40) { if (L.murdered(S)) { L.mourn(S); continue; } weeks(S, plan); if (L.mayStay(S) && L.strength(S) < 72) { L.stay(S); tell?.stays?.(S); continue; } const b = L.bout(S), m = L.man(S), n = S.fights.length, r = one(S, b, m); tell?.bout?.(S, b, m, r, n); L.fought(S, r); } return S;
}
const NET = { sword: 0, dead: 0 };
if (what === 'lives') {
  s = +args[1] * 104729; await sand(); const plan = PLANS[args[2] ?? 'sense'], by = {}, end = { ...NET }, sums = [];
  for (let i = 0; i < +args[0]; i++) { const S = life(i + 1000 * +args[1], plan, (S, b, m) => { const r = fight(S.kind, b, 1 + Math.floor(rnd() * 2e9)); r.sword = b.day.sword && r.winner === 'me'; (by[S.kind] ??= []).push([S.fights.length, r.winner, b.skill, b.trained, b.strength]); if (args[3]) appendFileSync(args[3], `${JSON.stringify({ kind: S.kind, foe: b.foe, habit: m.habit, trained: b.trained, strength: b.strength, skill: b.skill, n: S.fights.length, r })}\n`); return r; }, { bout: (S, b, m, r) => sums.push([S.fights.length, ...S.wounds.map((w) => w.weeks)]) }); end[S.end]++; }
  for (const k in by) { console.log(k, [[0, 0], [1, 2], [3, 5], [6, 99]].map(([a, z]) => { const q = by[k].filter((x) => x[0] >= a && x[0] <= z); return `bout ${a + 1}${z > a ? `-${z > 20 ? 'on' : z + 1}` : ''}: ${pc(mean(q.map((x) => (x[1] === 'me' ? 1 : x[1] ? 0 : 0.5))))} % of ${q.length} (skill ${mean(q.map((x) => x[2])).toFixed(2)} trained ${mean(q.map((x) => x[3])).toFixed(2)} strength ${mean(q.map((x) => x[4])).toFixed(0)})`; }).join('; ')); } console.log(end);
}
if (what === 'odds') {
  const l = read(args.slice(1)).map((x) => ({ ...x, strength: x.strength ?? (x.hurt ? 70 : 100) })), c = curve(l), whole = l.filter((x) => x.strength === 100), bag = {}; for (const x of whole) (bag[`${x.kind} ${x.r.winner}`] ??= []).push(x.r); s = 99;
  const run = (name, plan, good = 0) => { const end = { ...NET }, road = {}, at = [], early = [], wks = [], str = [], tr = []; let stays = 0;
    for (let i = 0; i < +args[0]; i++) { const S = life(i, plan, (S, b, m) => { const x = { kind: S.kind, skill: b.skill, trained: b.trained, strength: b.strength, habit: m.habit }, z = odd(Math.log(c.at(x) / (1 - c.at(x))) + good), u = rnd(), w = u < z ? 'me' : 'foe', q = any(bag[`${S.kind} ${w}`]), wounds = { ...b.wounds }; for (const p in q.wounds) wounds[p] = Math.min(1, (wounds[p] ?? 0) + q.wounds[p]); (road[S.kind] ??= []).push([S.fights.length, z]); str.push(b.strength); tr.push([S.fights.length, b.trained]); return { ...q, wounds, sword: b.day.sword && w === 'me' }; }, { stays: () => stays++, bout: (S, b, m, r) => {} }); end[S.end]++; at.push(S.fights.length); if (S.end === 'sword' && !L.games(S).last) early.push(S.fights.length); }
    const T = Object.values(road).flat(), show = (R) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => pc(mean(R.filter((x) => x[0] === n).map((x) => x[1])))).join(' '); console.log(`${name.padEnd(16)} sword ${pc(end.sword / +args[0])} %, fights ${mean(at).toFixed(1)}, sword before the last games ${pc(early.length / +args[0])} % (least ${early.length ? Math.min(...early) : '-'}), held back ${(stays / +args[0]).toFixed(2)}, strength under 95 in ${pc(mean(str.map((v) => +(v < 95))))} %, under 80 ${pc(mean(str.map((v) => +(v < 80))))} %, trained ${[0, 3, 7].map((n) => mean(tr.filter((x) => x[0] === n).map((x) => x[1])).toFixed(2)).join(' ')}; wins by bout ${show(T)}`); if (name === 'sense') for (const k in road) console.log(`   ${k.padEnd(12)} ${show(road[k])}`); };
  for (const p in PLANS) run(p, PLANS[p]); run('sense, good', PLANS.sense, 0.6); run('sense, poor', PLANS.sense, -0.6);
}
