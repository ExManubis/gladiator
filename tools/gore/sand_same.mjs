// Does the picture of the blood after normal play, painted piece by piece, look like the one draw() paints at once? If a pool or a part of the ground starves in the queue it does not.
// PORT=5253 node tools/gore/sand_same.mjs     exit 1 when they differ. Needs tools/serve.js; takes a browser place as tools/shot.js does
import { chromium } from 'playwright-core'; import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs';
let slot; for (;;) { for (const n of [1, 2]) { const p = `/tmp/shot-slot-${n}`; try { mkdirSync(p); slot = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 60000) rmdirSync(p); } catch { /* just freed */ } } } if (slot) break; await new Promise((r) => setTimeout(r, 500)); }
setInterval(() => { try { utimesSync(slot, new Date(), new Date()); } catch { /* gone */ } }, 5000).unref(); process.on('exit', () => { try { rmdirSync(slot); } catch { /* gone */ } }); for (const q of ['SIGTERM', 'SIGINT']) process.on(q, () => process.exit(1));
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: 320, height: 200 } }); let bad = 0; pg.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.message); });
await pg.goto(`http://localhost:${process.env.PORT ?? 5173}/tools/gore/sand.html?webgl`); await pg.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 90000 });
// each case: seconds of play with a picture every 1/10 s, how many pools run, metres between them, marks that lie there before, and whether the wounds have closed for the last seconds
const CASES = { 'two men, few pools': [15, 6, 0.5, 200, 0], 'fifty pools at once': [20, 50, 0.45, 1500, 0], 'all dry again': [45, 30, 0.45, 300, 32], 'two men 6 m apart': [12, 2, 6, 100, 0] };
for (const [name, c] of Object.entries(CASES)) {
  const q = await pg.evaluate(async ([time, many, apart, before, quiet]) => {
    const g = window.colosseum, b = g.blood, R = g.renderer, N = 2048, rand = (a, z) => a + (z - a) * Math.random(), side = Math.ceil(Math.sqrt(many)), at = Array.from({ length: many }, (_, i) => [-5 + ((i % side) - (side - 1) / 2) * apart, -4 + (Math.floor(i / side) - (side - 1) / 2) * apart]);
    b.clear(); g.look(0, 0); for (let i = 0; i < before; i++) b.drop(-5 + rand(-4, 4), -4 + rand(-4, 4), 0.01 + 0.08 * Math.random() ** 2, 0, 0.6, 1); g.run(60); g.look(0, 0);
    const n = b.drawn; for (let k = 0; k < time * 20; k++) { if (k * 0.05 < time - quiet) { for (const p of at) { b.pour(p[0], p[1], 0.05 * 0.8); if (Math.random() < 0.03) b.drop(p[0] + rand(-0.4, 0.4), p[1] + rand(-0.4, 0.4), rand(0.01, 0.09), 0, 0, 1); } if (k % 12 === 0) { const p = at[Math.floor(Math.random() * many)]; g.step(p[0] + 5 + rand(-0.1, 0.1), p[1] + 4 + rand(-0.1, 0.1), rand(0, 6), k % 24 ? 1 : -1); } } b.tick(0.05); }
    const paints = b.drawn - n, read = () => R.readRenderTargetPixelsAsync(b.target, 0, 0, N, N), was = await read(); b.draw(); const is = await read(), w = is.length / (N * N); let blood = 0, off = 0, state = 0, sum = 0;
    for (let i = 0; i < N * N * w; i += w) { if (is[i] < 40 && was[i] < 40) continue; blood++; const d = Math.abs(is[i] - was[i]), e = Math.abs(is[i + 1] / Math.max(is[i], 1) - was[i + 1] / Math.max(was[i], 1)) * 255; sum += d; if (d > 40) off++; else if (e > 40) state++; }
    return { marks: b.count, pools: b.pools.filter((p) => p.i > 0).length, paints, blood, mean: sum / blood, off: (off / blood) * 100, state: (state / blood) * 100 };
  }, c);
  const ok = q.blood > 500 && q.off < 3 && q.state < 6; if (!ok) bad++; // S: what grew or dried since a place was last drawn
  console.log(`${ok ? 'ok ' : 'BAD'} ${name}: ${q.marks} marks, ${q.pools} pools, ${q.paints} paintings, ${q.blood} points of blood, ${q.mean.toFixed(1)} of 255 off on average, ${q.off.toFixed(1)} % wrong in amount, ${q.state.toFixed(1)} % wrong in wetness`);
}
await br.close(); process.exit(bad ? 1 : 0);
