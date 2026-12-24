// Every check that needs no browser, side by side: npm test. One or some of them: node tools/test.mjs bout arm
import { spawn } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { fileURLToPath } from 'node:url';
// longest first, so that they finish together
const ALL = { voice: 'tools/voice/voice_check.mjs 6', footwork: 'tools/hero/footwork_check.mjs', walk: 'tools/hero/walk_check.mjs', exchange: 'tools/fight/exchange_check.mjs', reactions: 'tools/fight/reaction_check.mjs', presence: 'tools/fight/presence_check.mjs', directional: 'tools/fight/hands_check.mjs directional', buttons: 'tools/fight/hands_check.mjs buttons', bout: 'tools/fight/bout_check.mjs 1', net: 'tools/hero/net_check.mjs', knee: 'tools/hero/knee_check.mjs', arm: 'tools/hero/arm_check.mjs 30 2', moves: 'tools/hero/moves_check.mjs 1', head: 'tools/hero/head_check.mjs 40 2',
  duel: 'tools/fight/duel_check.mjs', feel: 'tools/fight/feel_check.mjs', pack: 'tools/pack.js', school: 'tools/school/lesson_check.mjs', ending: 'tools/ending/course_check.mjs', house: 'tools/ending/house_check.mjs', bleed: 'tools/gore/bleed_check.mjs', air: 'tools/gore/air_check.mjs', record: 'tools/ui/record_check.mjs', pace: 'tools/pace_check.mjs', public: 'tools/public_check.mjs',
  lives: 'tools/career/lives.mjs 1000', events: 'tools/career/events_check.mjs 1000',
  strokes: 'tools/fight/strokes_check.mjs', sparks: 'tools/fight/sparks_check.mjs', camera: 'tools/fight/head_check.mjs',
  intercept: 'tools/fight/intercept_check.mjs', referee: 'tools/fight/referee_check.mjs',
  ankles: 'tools/studio/trace.mjs referee attendant', expressions: 'tools/hero/expression_check.mjs', sand: 'tools/hero/sand_step_check.mjs', crowd: 'tools/crowd/motion_check.mjs',
  way: 'tools/intro/check.mjs', gatemen: 'tools/intro/men_check.mjs' };
const want = process.argv.slice(2), unknown = want.filter((n) => !ALL[n]); if (unknown.length) { console.error(`no check called ${unknown.join(', ')}. There are: ${Object.keys(ALL).join(', ')}`); process.exit(2); }
const queue = Object.keys(ALL).filter((n) => !want.length || want.includes(n)), root = fileURLToPath(new URL('..', import.meta.url)), failed = [];
const run = (name) => new Promise((done) => { const t = Date.now(); let out = ''; const p = spawn(process.execPath, ALL[name].split(' '), { cwd: root }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
  p.on('close', (code) => { if (code) failed.push(name); console.log(`${code ? 'FAIL' : 'ok  '} ${name.padEnd(7)} ${Math.round((Date.now() - t) / 1000)} s`); if (code) console.log(out.split('\n').slice(-40).map((l) => `     ${l.slice(0, 300)}`).join('\n')); done(); }); });
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => { while (queue.length) await run(queue.shift()); }));
console.log(failed.length ? `failed: ${failed.join(', ')}. Again: node tools/test.mjs ${failed.join(' ')}` : 'all well'); process.exitCode = failed.length ? 1 : 0;
