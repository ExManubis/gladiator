// The way in without a picture: src/intro/intro.js with the real men and the real Bout. node tools/intro/check.mjs [a case]   SAY=1 prints the beats
import { fights, castOf, man, arena } from '../fight/setup.mjs';
const { Fighter } = await import('../../src/fight/fighter.js'), { Mind } = await import('../../src/fight/mind.js'), { Bout } = await import('../../src/fight/bout.js'), { addIntro, BEATS, WAY } = await import('../../src/intro/intro.js'), { Games } = fights, { cast, PLACES, HOLES } = castOf, DT = 1 / 60, ONLY = process.argv[2];
arena.setSeed(7); const G = new Games({ ...await cast(man), places: PLACES, holes: HOLES.map((h) => ({ ...h })) }); G.on = () => {}; G.begin();
const calls = {}, spy = async (n) => ({ [`make${n}`]: () => { const o = { begin() { calls[n] = [1, 0]; }, beat() {}, update() {}, end() { calls[n][1]++; } }; if (n === 'Set') o.gate = (v) => { gate = v; }; return o; } }); let gate = 1, bad = 0;
const none = async () => { throw new Error('left out'); }, PART = { set: 'Set', props: 'Props', men: 'Men', helm: 'Helm', threshold: 'Threshold', words: 'Words' };
async function run(name, kind, way, act = {}) {
  if (ONLY && !name.includes(ONLY)) return; const row = G.rosters.flat().find((r) => r.some((m) => m.kind === kind)), i = row[0].kind === kind ? 0 : 1, fs = row.map((m) => new Fighter(m, { skill: 0.5 })), me = fs[i], foe = fs[1 - i], ctx = { updates: [], arena: { sand: 0 }, fight: { settings: {} }, player: { pos: { x: 1, y: 2, z: 3, set(x, y, z) { Object.assign(this, { x, y, z }); } } }, introParts: Object.fromEntries(Object.entries(PART).map(([k, n]) => [k, act.bare ? none : () => spy(n)])) }, intro = await addIntro(ctx);
  const input = { keys: new Set(act.held ? ['Enter'] : []), idle: 9 }, view = { yaw: 0, pitch: 0, eye: { x: 0, y: 0, z: 0 } }, fail = [], path = [], said = []; let done = 0, t = 0, close = 9, w = 0, inLeaves = 0, back = 0, stop = 0;
  const bout = new Bout({ pair: G.pairs[0], fighters: fs, minds: [0, 1].map((k) => (k === i ? null : new Mind(fs[k], { skill: 0.5 }))), player: i, quick: false, at: PLACES_AT, on: (k, who, d) => { if (d?.say) said.push(`${t.toFixed(1)} ${k}: ${d.say}`); } });
  // Check that every gate cue fits even if the attendant gets the longest take.
  const gateLines = [];
  let speakingUntil = 0;
  ctx.voice = {
    say(cue, { max }) {
      if (!cue.startsWith('gate.')) return true;
      if (t < speakingUntil) return null;
      gateLines.push(cue.slice(5));
      speakingUntil = t + (max ?? 1.55) + 0.1;
      return true;
    },
    stop() { speakingUntil = 0; },
  };
  intro.begin({ way, bout, view, input, player: i, me, foe, opts: {}, done: () => done++ }); const pos = row.map((m) => [m.x, m.z]);
  for (; t < 160 && bout.state === 'enter'; t += DT) {
    const S = intro.S, m = me.man, o = me.order; if (path.at(-1)?.[0] !== S.beat) path.push([S.beat, +t.toFixed(1)]); if (act.leave === S.beat && S.t > 0.5) { stop = 1; break; }
    if (act.keys) act.keys(input.keys, S, t); if (act.held && t > 2) input.keys.clear(); o.forward = o.right = 0; if (!act.stands && /walk|sand/.test(S.beat)) { const mark = bout.mark[i], to = m.x > 39 ? [38, m.z] : m.x > 7 ? [6, -3.6] : mark; view.yaw = Math.atan2(m.x - to[0], m.z - to[1]); if (act.wild) view.yaw += 1.2 * Math.sin(t * 0.7); o.forward = Math.hypot(m.x - mark[0], m.z - mark[1]) > 0.6 ? 1 : 0; if (act.wild) o.right = Math.sin(t * 0.37); if (act.backwards && t % 6 < 2) o.forward = -1; } input.idle = act.stands ? 9 : 0;
    const was = row.map((q) => q.x); G.update(DT, 0, 0, false); view.eye.x = m.x; view.eye.y = 1.6; view.eye.z = m.z; for (const u of ctx.updates) u(DT); if (bout.state !== 'enter') break;
    row.forEach((q, k) => { if (![q.x, q.z, q.yaw].every(Number.isFinite)) fail.push('NaN'); if (q.x > 41.3) w = Math.max(w, Math.abs(q.z)); if ((gate < 0.8 && !act.bare) && was[k] > WAY.leaves && q.x < WAY.shut - 0.35) inLeaves++; back = Math.max(back, q.x); }); close = Math.min(close, Math.hypot(row[0].x - row[1].x, row[0].z - row[1].z)); for (const q of row) for (const h of G.holes) if (Math.hypot(q.x - h.x, q.z - h.z) < h.r) fail.push('in the hole');
  }
  if (name === kind + ' ' + way) {
    const expected = way === 'short' ? 'go' : kind === 'retiarius' ? 'name wait luck go' : 'name wait helmet luck go';
    if (gateLines.join(' ') !== expected) fail.push('gate lines ' + gateLines.join(' '));
  }
  if (stop) { bout.end(); intro.end(); intro.end(); } else { if (bout.state !== 'ready') fail.push(`never ready: ${row.map((m) => `${m.kind} ${m.x.toFixed(1)} ${m.z.toFixed(1)}`)}`); if (done !== 1) fail.push(`done ${done}`); row.forEach((m, k) => { const d = Math.hypot(m.x - bout.mark[k][0], m.z - bout.mark[k][1]); if (d > 1.9) fail.push(`${m.kind} ${d.toFixed(1)} m from his mark`); }); let q = 0; for (; q < 20 && bout.state !== 'fight'; q += DT) G.update(DT, 0, 0, false); if (bout.state !== 'fight') fail.push('no fight after it'); bout.end(); }
  if (w > 1.6) fail.push(`${w.toFixed(2)} m from the axis in the passage`); if (inLeaves) fail.push('through the leaves'); if (back > 55.2) fail.push('back into the house'); if (close < 0.75) fail.push(`men ${close.toFixed(2)} m apart`); if (gate !== 1) fail.push('leaves not open afterwards'); if (!act.bare) for (const n of Object.values(PART)) if (calls[n][1] !== 1) fail.push(`${n} ended ${calls[n][1]} times`); if (ctx.player.pos.x !== 1) fail.push('visitor not back'); if (intro.on) fail.push('still on'); if (Object.hasOwn(bout, 'enter')) fail.push('enter not given back');
  const f = [...new Set(fail)]; bad += f.length ? 1 : 0; console.log(`${f.length ? 'FAILED' : 'ok    '} ${name.padEnd(26)} ${t.toFixed(1).padStart(5)} s  nearest ${close.toFixed(2)} m, off the axis ${w.toFixed(2)} m  ${f.join('; ')}`); if (process.env.SAY) console.log('      ', path.map((p) => p.join(' ')).join(', '), '|', said.join(' | ')); G.pairs[0].again = Infinity;
}
const PLACES_AT = [-7, -1.5], tap = (at) => (k, S, t) => { const on = t % at < 0.1; if (on) k.add('Space'); else k.delete('Space'); }, hold = (b) => (k, S) => { if (S.beat === b) k.add('Enter'); else k.delete('Enter'); };
for (const kind of ['murmillo', 'thraex', 'secutor', 'retiarius']) for (const way of ['full', 'short']) await run(`${kind} ${way}`, kind, way);
await run('jogs', 'murmillo', 'full', { keys: (k) => k.add('ShiftLeft') }); await run('stands', 'thraex', 'full', { stands: true }); await run('stands short', 'murmillo', 'short', { stands: true }); await run('wild', 'murmillo', 'full', { wild: true }); await run('backwards', 'secutor', 'full', { backwards: true }); await run('no parts', 'murmillo', 'full', { bare: true }); await run('key still down', 'murmillo', 'full', { held: true });
await run('taps', 'murmillo', 'full', { keys: tap(1.2) }); await run('taps quickly', 'retiarius', 'short', { keys: tap(0.3) }); for (const b of BEATS) await run(`holds in ${b}`, 'murmillo', 'full', { keys: hold(b) }); for (const b of BEATS) await run(`leaves in ${b}`, 'thraex', 'full', { leave: b });
console.log(bad ? `${bad} failed` : 'all good'); process.exitCode = bad ? 1 : 0;
