// Runs many whole bouts without a picture through the real Games and src/fight/bout.js, and measures them.
// node tools/fight/bout_check.mjs [bouts for each case] [a case, or all]    MIND=stub uses src/fight/mind.js on both sides in place of the plain minds below; MIND=path another file; SKILL=0.6 the same skill for both
import { arena, fights, castOf, man } from './setup.mjs';
import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { Fighter } = await import('../../src/fight/fighter.js'), { Bout, RULES } = await import('../../src/fight/bout.js'), { setSeed, rnd, clamp } = arena, { Games, inside } = fights, { cast, PLACES, HOLES, ROSTER } = castOf;
const N = +(process.argv[2] ?? 3), ONLY = process.argv[3] ?? 'all', DT = 1 / 48, LIMIT = 700, use = process.env.MIND, Other = use ? (await import(use === 'stub' ? '../../src/fight/mind.js' : pathToFileURL(resolve(use)).href)).Mind : null;

// A plain fighter for the test: comes to his distance, strikes now and then where the shield is not, covers himself often, breathes when he must.
class Plain {
  constructor(f, skill) { Object.assign(this, { f, skill, wait: rnd(0.5, 2), hold: 0, side: 0, breathe: 0 }); }
  think(dt) {
    const f = this.f, m = f.man, e = f.foe.man, o = f.order, d = f.far(), far = f.reach(); this.wait -= dt; this.hold -= dt; o.yaw = Math.atan2(e.x - m.x, e.z - m.z) + (this.off ?? 0); if (f.breath < 30) this.breathe = 1; else if (f.breath > Math.min(65, f.wind * 0.85)) this.breathe = 0;
    const want = this.breathe ? far + 0.9 : far + 0.25; o.forward = clamp((d - want) * 2, -1, 1); this.side += rnd(-1, 1) * dt * 2; this.side *= 1 - dt * 0.3; o.right = clamp(this.side, -0.5, 0.5); o.dash = o.bash = false; o.pitch = this.up ?? -0.1;
    if (f.foe.attacking && this.sees !== f.foe.move) { this.sees = f.foe.move; this.covers = rnd() < 0.55 + 0.4 * this.skill; } o.cover = f.foe.attacking && !!this.covers && d < 2.6;
    if (this.wait < 0 && !this.breathe && d < far + 0.45 && !o.cover) { this.wait = rnd(1, 3.4) / (0.6 + this.skill); this.hold = rnd(0.05, 0.5); this.up = [-0.12, 0.05, -0.45][Math.floor(rnd(3))]; this.off = rnd(-0.14, 0.14); o.line = null; if (rnd() < 0.12) o.bash = true; } o.strike = this.hold > 0 && !o.bash;
  }
}
// ---- players who follow a script. Each writes the order of his man and nothing else
const towards = (f, o, want) => { const m = f.man, e = f.foe.man; o.yaw = Math.atan2(e.x - m.x, e.z - m.z); o.forward = clamp((f.far() - want) * 2, -1, 1); o.pitch = -0.15; };
const PLAYERS = {
  minds: null,
  yields: (f, o, b) => { towards(f, o, 2.2); o.yield = b.state === 'fight' && b.s > 1; },
  runs: (f, o, b) => { const m = f.man, e = f.foe.man; o.yaw = Math.atan2(m.x - e.x, m.z - e.z) + 0.5 * Math.sin(b.t * 0.3); o.forward = b.state === 'fight' ? 1 : 0; },
  nothing: () => {},
  strikes: (f, o, b, me, plain) => { if (b.state === 'fight') { plain.think(DT); return; } towards(f, o, 1.4); o.strike = b.t % 1 < 0.3; o.cover = false; }, // strikes at whatever stands or kneels before him, at any time
  spares: (f, o, b, me, plain) => { o.strike = false; if (b.state === 'fight') plain.think(DT); else { o.forward = o.right = 0; } if (b.state === 'appeal' && !b.draw) b.share = 0.01; }, // wins, release is made unlikely, and he stands still
  obeys: (f, o, b, me, plain) => { if (b.state === 'fight') return plain.think(DT); towards(f, o, f.reach('low')); o.strike = b.stage === 'order' && b.t % 1.5 < 0.5; o.pitch = -0.35; o.line = 'low'; if (b.state === 'appeal' && !b.draw) b.share = 0.01; }, // the same, and he strikes when he is told to
  enters: (f, o, b, me, plain) => { if (b.state === 'fight') return plain.think(DT); o.strike = false; o.forward = o.right = 0; if (b.state === 'enter') { const m = f.man, [x, z] = b.mark[me]; o.yaw = Math.atan2(x - m.x, z - m.z); o.forward = Math.hypot(x - m.x, z - m.z) > 0.5 ? 1 : 0; } }, // walks in from the gate by himself
};
const cases = Object.keys(PLAYERS).filter((c) => ONLY === 'all' || c === ONLY), all = [], T0 = performance.now(); let steps = 0;
setSeed(7); const G = new Games({ ...await cast(man), places: PLACES, holes: HOLES.map((h) => ({ ...h })) }), heard = {}; G.on = (k) => { heard[k] = (heard[k] ?? 0) + 1; }; G.begin();
const pairs = [...ROSTER.flat().keys()].map((k) => G.rosters[k >> 1][k % 2]), SAY = process.env.SAY;
for (const c of cases) for (let n = 0; n < (c === 'minds' ? N * 3 : N); n++) {
  setSeed(1000 + n * 77 + cases.indexOf(c)); const kinds = pairs[n % pairs.length], [a, b] = n % 3 === 2 ? [kinds[1], kinds[0]] : kinds, skill = process.env.SKILL ? [+process.env.SKILL, +process.env.SKILL] : [rnd(0.3, 0.8), rnd(0.3, 0.8)], fs = [new Fighter(a, { skill: skill[0] }), new Fighter(b, { skill: skill[1] })], mk = (i) => (Other ? new Other(fs[i], { skill: skill[i] }) : new Plain(fs[i], skill[i]));
  const me = c === 'minds' ? null : n % 2, minds = [0, 1].map((i) => (i === me ? null : mk(i))), plain = me === null ? null : new Plain(fs[me], 0.9), script = PLAYERS[c], soft = /strikes|spares|obeys/.test(c), quick = c === 'minds' ? n % 4 !== 0 : c !== 'enters', count = {}, seen = [], path = [];
  let B = null; B = new Bout({ pair: G.pairs[0], fighters: fs, minds, player: me, quick, on: (k, who, d) => { count[k] = (count[k] ?? 0) + 1; if (d?.say) seen.push(`${B?.t.toFixed(1) ?? 0} ${B?.state ?? ''} ${k}: ${d.say}`); } });
  if (soft) fs[1 - me].strength = 25; // so that the player wins
  const r = { c, n, kinds: `${a.kind} ${b.kind}`, min: 9, line: 0, wall: 99, hole: 99, nan: 0, close: 0, fightSteps: 0, stuck: 0, long: {}, fall: '' }, pos = [a, b].map((m) => [m.x, m.z, 0]); let state = '', t = 0;
  const whole = n < (c === 'minds' ? 3 : 1); for (; t < LIMIT && !B.gone && (whole || B.state !== 'end'); t += DT) { // the way out is watched only in the first bouts of each case
    if (script) script(fs[me], fs[me].order, B, me, plain); G.update(DT, 0, 0, false); steps++; if (state !== B.state) { state = B.state; path.push(state); } r.long[state] = (r.long[state] ?? 0) + DT;
    for (const m of [a, b, ...B.refs.map((q) => q.m)]) for (const v of [m.x, m.z, m.yaw, m.head[1]]) if (!Number.isFinite(v)) r.nan++; if (r.nan) break;
    if (state === 'fight') { r.fightSteps++; for (const q of B.refs) { const m = q.m, d = Math.min(Math.hypot(m.x - a.x, m.z - a.z), Math.hypot(m.x - b.x, m.z - b.z)); r.min = Math.min(r.min, d); if (d < 1.2) r.close++; const ux = b.x - a.x, uz = b.z - a.z, l = Math.hypot(ux, uz) || 1, on = ((m.x - a.x) * ux + (m.z - a.z) * uz) / l, off = Math.abs((m.x - a.x) * uz - (m.z - a.z) * ux) / l; if (on > 0 && on < l && off < 1) r.line++; } }
    if (state !== 'enter' && state !== 'end') for (const m of [a, b]) { r.wall = Math.min(r.wall, inside(m.x, m.z)); for (const h of G.holes) r.hole = Math.min(r.hole, Math.hypot(m.x - h.x, m.z - h.z) - h.r); }
    if (state === 'end' || state === 'enter') [a, b].forEach((m, i) => { const p = pos[i]; if (Math.hypot(m.x - p[0], m.z - p[1]) > 0.3) { p[0] = m.x; p[1] = m.z; p[2] = 0; } else if (m.shown && m.walks && !(i === me && !B.out?.[i].auto) && !(i === B.loser && !B.result?.released)) { p[2] += DT; r.stuck = Math.max(r.stuck, p[2]); } });
  }
  if (B.result && !B.draw && !/spares|obeys/.test(c)) { const keep = [B.share, B.released, B.with]; let k = 0; for (let i = 0; i < 400; i++) { B.share = B.judge(B.loser); B.decide(B.loser); k += B.released ? 1 : 0; } r.odds = k / 400; [B.share, B.released, B.with] = keep; } // the same fight judged 400 times
  Object.assign(r, { gone: B.gone || (!whole && !!B.result), path: path.join(' '), t, fought: B.fought, result: B.result, count, seen, me, rests: B.rests, off: B.off, slow: B.fell && B.result?.how === 'killed' ? B.fell - B.since : undefined, fav: B.favour.map((v) => Math.round(v)) }); B.end(); if (G.pairs[0].held || [a, b].some((m) => m.hooks.length > (m.thrown ? 1 : 0) || (m.thrown && m.thrown.state !== 'held')) || fs[0].hasOwnProperty('struck')) r.fall += 'not given back '; if (a.pair || b.pair) r.fall += 'still in the pair '; all.push(r); if (SAY && n === +SAY) console.log(`--- ${c} ${n} ${r.kinds}\n${seen.join('\n')}`);
  G.pairs[0].again = Infinity; for (let i = 0; i < 1200 && whole && !(G.bearer.palm && !G.porter.job); i++) G.update(DT, 0, 0, false);
}
// ---- what came out
const mid = (l) => { l = [...l].sort((x, y) => x - y); return l.length ? `${l[0].toFixed(0)}/${l[l.length >> 1].toFixed(0)}/${l[l.length - 1].toFixed(0)}` : '-'; }, r2 = (l) => (l.length ? `${((100 * sum(l)) / l.length).toFixed(0)}%` : '-'), sum = (l) => l.reduce((x, y) => x + y, 0);
for (const c of cases) {
  const l = all.filter((r) => r.c === c), done = l.filter((r) => r.result), lost = done.filter((r) => !r.result.draw), how = {}; for (const r of done) how[r.result.how] = (how[r.result.how] ?? 0) + 1;
  console.log(`\n${c}: ${l.length} bouts, ${l.filter((r) => r.gone).length} ran to the end. Seconds (least/middle/most): fight ${mid(l.map((r) => r.fought))}, all ${mid(l.map((r) => r.t))}. Losers let go ${lost.filter((r) => r.result.released).length} of ${lost.length}, chance of it ${r2(l.filter((r) => r.odds !== undefined).map((r) => r.odds))}, draws ${done.length - lost.length}. How: ${JSON.stringify(how)}`);
  console.log(`  rests ${sum(l.map((r) => r.rests))}, warnings ${sum(l.map((r) => r.count.warn ?? 0))}, fouls ${sum(l.map((r) => r.count.foul ?? 0))}, player won ${done.filter((r) => r.me !== null && r.result.winner === r.me).length}, in ${l.filter((r) => r.rests).length} bouts, blows of death ${done.filter((r) => r.result.how === 'killed').length} (point beside the neck at most ${(100 * Math.max(0, ...l.map((r) => r.off ?? 0))).toFixed(0)} cm, after at most ${Math.max(0, ...l.map((r) => r.slow ?? 0)).toFixed(1)} s), no palm ${done.filter((r) => !r.result.palm.length).length}; favour ${l.slice(0, 8).map((r) => r.fav.join(':')).join(' ')}`);
  console.log(`  referee nearest ${Math.min(...l.map((r) => r.min)).toFixed(2)} m, under 1.2 m ${((100 * sum(l.map((r) => r.close))) / (sum(l.map((r) => r.fightSteps)) || 1)).toFixed(2)}% of the fight, between them ${((100 * sum(l.map((r) => r.line))) / (sum(l.map((r) => r.fightSteps)) || 1)).toFixed(2)}%; wall ${Math.min(...l.map((r) => r.wall)).toFixed(1)} m, hole ${Math.min(...l.map((r) => r.hole)).toFixed(1)} m, stood still on the way ${Math.max(...l.map((r) => r.stuck)).toFixed(0)} s`);
}
for (const k of new Set(all.filter((r) => r.c === 'minds').map((r) => r.kinds.split(' ').sort().join(' ')))) console.log(`  ${k}: fight ${mid(all.filter((r) => r.c === 'minds' && r.kinds.split(' ').sort().join(' ') === k).map((r) => r.fought))} s`);
const fails = all.filter((r) => !r.gone || r.nan || r.fall || r.stuck > 45); console.log(`\npaths:`, Object.entries(all.reduce((o, r) => { const k = r.path.replace(/( fight pause)+/g, ' (fight pause)*'); o[k] = (o[k] ?? 0) + 1; return o; }, {})).map(([k, v]) => `${v} x ${k}`).join('\n  ')); console.log('heard', heard);
for (const r of fails) console.log(`FAILED ${r.c} ${r.n} ${r.kinds}: ${r.gone ? '' : 'never ended'} ${r.nan ? 'NaN' : ''} ${r.fall} stood ${r.stuck.toFixed(0)} s; ${r.path}; ${r.seen.slice(-3).join(' | ')}`);
console.log(`${all.length} bouts, ${fails.length} failed, ${((performance.now() - T0) / 1000).toFixed(0)} s of work, ${((performance.now() - T0) / steps).toFixed(2)} ms a step for everybody on the sand. Longest rule: ${RULES.over} s`); process.exitCode = fails.length ? 1 : 0;
