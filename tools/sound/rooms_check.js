// Measures every place as an acoustician would: one click at several distances through the real mixer, then level of the direct sound
// against everything that comes back, and how fast that dies away. node tools/sound/rooms_check.js [place=distance,distance ...]   (PORT of tools/serve.js)
import { chromium } from 'playwright-core';
const D = { arena: [1.6, 2, 6, 20, 40], seats: [2, 20], outer: [2, 6], senators: [2, 6], gallery: [2], under: [2, 6], outside: [2, 6], gate: [2, 6], box: [2] };
const want = process.argv.slice(2).length ? Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.split('='); return [k, v ? v.split(',').map(Number) : D[k]]; })) : D;
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }), pg = await br.newPage(); pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
await pg.goto(`http://localhost:${process.env.PORT ?? 5173}/tools/sound/test.html`); await pg.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
const db = (v) => (10 * Math.log10(v + 1e-20)), f1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-').padStart(7), SR = 48000;
console.log('place      metres   dir/ref   >80ms  >200ms  >500ms   T20 s   gains   (dB; the last three against the direct sound)');
for (const [place, list] of Object.entries(want)) for (const d of list) {
  const [{ f, info }, dry] = await pg.evaluate(([a, b]) => Promise.all([window.probe(a, b), window.probe(a, b, true)]), [place, d]), en = (g) => g[0].map((v, i) => v * v + g[1][i] ** 2), e = en(f.map((ch, c) => ch.map((v, i) => v - dry.f[c][i]))), q = en(dry.f);   // what comes back is all of it less the direct sound
  const top = q.reduce((a, b) => Math.max(a, b)), first = q.findIndex((v) => v > 1e-2 * top), dir = q.reduce((a, b) => a + b), c = []; let s = 0; for (let i = e.length - 1; i >= 0; i--) c[i] = s += e[i];
  const all = c[0], sum = (a) => c[first + Math.round(a * SR)], t = (x) => { for (let i = 0; i < e.length; i++) if (db(c[i] / all) < x) return i / SR; return NaN; };
  console.log(place.padEnd(10), String(d).padStart(5), '  ', f1(db(dir / all)), f1(db(sum(0.08) / dir)), f1(db(sum(0.2) / dir)), f1(db(sum(0.5) / dir)), f1(3 * (t(-25) - t(-5))), '  ', JSON.stringify(info.wet), `sky ${info.sky} out ${info.out} seats ${info.seats} view ${info.view}`);
}
await br.close();
