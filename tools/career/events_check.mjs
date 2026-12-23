// Every event in thousands of random lives, both answers: node tools/career/events_check.mjs [lives] [old]. `old` leaves the choice to happens() in life.js as it is; else again and weight are used.
import * as L from '../../src/career/life.js';
const N = +(process.argv[2] ?? 3000), old = process.argv[3] === 'old', E = L.EVENTS, keys = Object.keys(E), bad = new Map(), n = {}, yes = {}, lives = {}, early = {}, ofDead = new Set(['things', 'spelled', 'sister', 'bowl']), fail = (k, t) => bad.set(`${k}: ${t}`, (bad.get(`${k}: ${t}`) ?? 0) + 1), longest = {}; let gaps = 0, none = 0;
let s = 11; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const banned = /undefined|null|NaN|\[object|[—–]|\breleased\b|the house\b|primus palus/i;
for (const k of keys) for (const [w, l] of [['a', E[k].a], ['b', E[k].b]]) { if (l[0].length >= 34) fail(k, `button ${w} has ${l[0].length}`); if (l[1].length >= 110) fail(k, `line ${w} has ${l[1].length}`); if (banned.test(l[0] + l[1])) fail(k, `word in ${w}`); }
function choose(S) { const l = keys.filter((k) => (E[k].again || !S.seen.includes(k)) && S.seen.at(-1) !== k && E[k].test(S)); let r = rnd() * l.reduce((t, k) => t + (E[k].weight ?? 1), 0); S.event = l.find((k) => (r -= E[k].weight ?? 1) <= 0) ?? 'none'; }
function sound(S, k) { // is the life still whole after an answer
  if (!(S.money >= 0)) fail(k, `money ${S.money}`); if (!(S.fame >= 0 && S.fame <= 100)) fail(k, `fame ${S.fame}`); if (!(S.trained >= 0.4 && S.trained <= 0.95)) fail(k, `trained ${S.trained}`); if (!(S.comrades >= 0)) fail(k, `comrades ${S.comrades}`);
  const m = L.man(S); if (!m?.alive || !L.KINDS[S.kind].includes(m.kind)) fail(k, 'no such man to fight'); if (S.wounds.some((w) => !(w.left > 0 && w.weeks > 0 && w.left <= w.weeks + 1e-9 && w.value > 0))) fail(k, 'wound'); if (new Set(S.wounds.map((w) => w.part)).size < S.wounds.length) fail(k, 'one part twice'); if (!Object.values(L.bout(S)).every((v) => v !== undefined)) fail(k, 'bout'); JSON.parse(JSON.stringify(S));
}
for (let i = 0; i < N; i++) {
  const o = Object.keys(L.ORIGINS)[i % 3]; let S = L.born({ origin: o, kind: Object.keys(L.KINDS)[(i >> 2) % 4], name: L.NAMES[i % L.NAMES.length], seed: i * 6007 + 3 }), guard = 0; const had = new Set(), lucky = i % 5 === 0;
  while (!S.end && guard++ < 60) {
    if (L.murdered(S)) { L.afterMurder(S)[rnd() < 0.5 ? 'a' : 'b'][2](S); L.mourn(S); continue; }
    while (S.third < 3) {
      if (S.third === 1 && !S.event) { if (!old) choose(S); const k = L.happens(S); gaps++; if (k === 'none') none++; else {
        const before = JSON.stringify(S), t = E[k].text(S); n[k] = (n[k] ?? 0) + 1; had.add(k); if (S.next < 3) early[k] = (early[k] ?? 0) + 1; if (t.length >= 320) fail(k, `text has ${t.length}`); longest[k] = Math.max(longest[k] ?? 0, t.length); if (banned.test(t)) fail(k, `word: ${t}`);
        const live = new Set(S.men.filter((m) => m.alive).map((m) => m.name)); live.add(S.name); if (!ofDead.has(k)) for (const m of S.men) if (!live.has(m.name) && new RegExp(`\\b${m.name}\\b`).test(t)) fail(k, `the dead ${m.name} is in it`);
        const y = rnd() < 0.5; { const T = JSON.parse(before); const l = L.answer(T, !y); if (!l) fail(k, 'no line'); sound(T, k); if (JSON.stringify({ ...T, seen: 0, event: 0 }) === JSON.stringify({ ...JSON.parse(before), seen: 0, event: 0 })) (yes[k] ??= new Set()).add(!y ? 'a' : 'b'); }
        L.answer(S, y); sound(S, k); } }
      L.spend(S, L.canHeal(S) && rnd() < 0.6 ? 'heal' : L.canWatch(S) && rnd() < 0.4 ? 'watch' : 'train');
    }
    if (L.mayStay(S) && rnd() < 0.4) { L.stay(S); continue; } S = JSON.parse(JSON.stringify(S));
    const b = L.bout(S), x = rnd(), win = lucky ? 0.8 : 0.85 - 0.6 * b.skill, winner = x < win ? 'me' : x < win + 0.05 ? null : 'foe', dies = winner && rnd() < (winner === 'me' ? 0.2 : lucky ? 0 : 0.18), w = {}; if (rnd() < 0.7) w[['armR', 'thighL', 'chest', 'armL', 'shinR'][Math.floor(rnd() * 5)]] = rnd() * 0.7;
    L.fought(S, { winner, killed: dies ? (winner === 'me' ? 'foe' : 'me') : null, favour: 35 + rnd() * 55, wounds: w, time: 170, spared: false }); if (S.end === 'sword' && L.mayRefuse(S) && rnd() < 0.4) L.refuse(S);
  }
  for (const k of had) lives[k] = (lives[k] ?? 0) + 1;
}
for (const k of keys) if (!n[k]) fail(k, 'never came'); const total = gaps - none; for (const k in n) if (n[k] / total > 0.12) fail(k, `comes too often, ${((100 * n[k]) / total).toFixed(0)}%`);
console.log(`${N} lives, ${gaps} gaps, ${none} without an event. ${keys.length} events. Share of all / of the first three gaps / lives that had it, in %`);
const e3 = Object.values(early).reduce((a, b) => a + b, 0); console.log(keys.sort((a, b) => (n[b] ?? 0) - (n[a] ?? 0)).map((k) => `${k} ${((100 * (n[k] ?? 0)) / total).toFixed(1)}/${((100 * (early[k] ?? 0)) / e3).toFixed(1)}/${((100 * (lives[k] ?? 0)) / N).toFixed(1)}`).join('  '));
console.log('longest texts', Object.entries(longest).sort((a, b) => b[1] - a[1]).slice(0, 5).join('  ')); console.log('answers that at times change nothing:', Object.entries(yes).map(([k, v]) => `${k} ${[...v].join('')}`).join('  ') || 'none');
console.log(bad.size ? `FAILED:\n${[...bad].slice(0, 30).map(([k, c]) => `${k} (${c})`).join('\n')}` : 'ok'); process.exit(bad.size ? 1 : 0);
