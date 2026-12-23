// Is the picture calm when you move? Draws each view twice, the second time from 1 cm further to the right, and compares the fine detail.
// PORT=5173 node tools/steady.js [view ...]   Prints for each view the mean change of fine detail and the share of pixels that visibly flicker.
import { chromium } from 'playwright-core';
import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs';
const MOVE = 0.01, SEEN = 14;               // metres; change of brightness out of 255 that the eye notices as a flicker
const LIMIT = { seats: 3, ropes: 3, masts: 3, joints: 3, sand: 3, road: 3 }; // percent of pixels
const fov = (f) => `g.camera.fov=${f};g.camera.updateProjectionMatrix();`, VIEWS = {
  seats: `${fov(40)}g.go(6);g.ctx.crowd?.show(false)`, ropes: `${fov(30)}g.go(2);g.look(0.4,0.75)`, masts: `${fov(24)}g.go(0);g.look(Math.atan2(g.p.pos.x-30,g.p.pos.z-40),0.75)`,
  joints: `${fov(40)}g.go(0);g.look(Math.atan2(g.p.pos.x-12,g.p.pos.z-14),0.25)`, sand: `${fov(72)}g.place([-6,0.05,5],12,-20,-0.12)`, road: `${fov(72)}g.place([112,0.1,46],80,40,-0.2)`,
};
let slot; const sleep = (t) => new Promise((r) => setTimeout(r, t)); while (!slot) { for (const n of [1, 2]) { const p = `/tmp/shot-slot-${n}`; try { mkdirSync(p); slot = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 60000) rmdirSync(p); } catch { /* just freed */ } } } if (!slot) await sleep(500); }
const beat = setInterval(() => utimesSync(slot, new Date(), new Date()), 5000); process.on('exit', () => { try { rmdirSync(slot); } catch { /* gone */ } }); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(1));
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: 1100, height: 620 } });
await pg.goto(`http://localhost:${process.env.PORT ?? 5173}/?webgl&still&low`); await pg.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 280000 }); await pg.addStyleTag({ content: 'body > *:not(#view) { visibility: hidden !important }' });
let bad = 0;
for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(VIEWS)) {
  await pg.evaluate(async (s) => { const g = window.colosseum; await new Function('g', s)(g); g.settle(); await g.render(0); g.adapt(9); g.adapt(9); await g.render(0); }, VIEWS[name]); await pg.waitForTimeout(200);
  const two = []; for (const d of [0, MOVE]) { await pg.evaluate(async (m) => { const g = window.colosseum, a = g.camera.rotation.y; g.p.pos.x += m * Math.cos(a); g.p.pos.z -= m * Math.sin(a); await g.render(0); await g.render(0); }, d); two.push((await pg.screenshot({ timeout: 120000 })).toString('base64')); }
  const [mean, share] = await pg.evaluate(async ([list, seen]) => {
    const fine = []; for (const b of list) { const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), w = im.width, h = im.height, c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(im, 0, 0); const d = c.getImageData(0, 0, w, h).data, l = new Float32Array(w * h), f = new Float32Array(w * h); for (let i = 0; i < l.length; i++) l[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; let s = 0; for (const e of [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1]) s += l[o + e]; f[o] = l[o] - s / 9; } fine.push(f); }
    let s = 0, n = 0; for (let i = 0; i < fine[0].length; i++) { const e = Math.abs(fine[0][i] - fine[1][i]); s += e; if (e > seen) n++; } return [s / fine[0].length, (100 * n) / fine[0].length];
  }, [two, SEEN]);
  const ok = share <= (LIMIT[name] ?? 3); if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${name.padEnd(7)} mean ${mean.toFixed(2)}  flicker ${share.toFixed(2)} %`); if (process.env.OUT) (await import('node:fs')).writeFileSync(`${process.env.OUT}/${name}.png`, Buffer.from(two[0], 'base64')), (await import('node:fs')).writeFileSync(`${process.env.OUT}/${name}2.png`, Buffer.from(two[1], 'base64'));
}
await br.close(); clearInterval(beat); process.exit(bad ? 1 : 0);
