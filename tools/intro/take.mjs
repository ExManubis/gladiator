// One continuous take of the way in, in the real page, hands off the controls: every picture of it, in order, from black to the first guard.
// PORT=5240 node tools/serve.js &   then   node tools/intro/take.mjs out-dir [kind]
// FPS pictures a second (15), FROM and TO "beat seconds" to film a part, W, H size, KEYS="walk 1:KeyW" holds a key from there on, LOOK="walk 2:0.4 -0.1" turns the view, HIGH=1 best quality,
// Pictures are numbered by the time of the take, so several parts filmed side by side into one folder join up.
// SKIP="wait 2,call 1" taps space there, HOLD="wait 2" holds it, ALL=1 loads every part (with the audience), EVAL code for the page first
import { chromium } from 'playwright-core'; import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
const E = process.env, [out = '/tmp/take', kind = 'murmillo'] = process.argv.slice(2), fps = +(E.FPS ?? 15), BEATS = ['dark', 'wait', 'helmet', 'call', 'walk', 'sand', 'ready', 'fight'];
mkdirSync(out, { recursive: true });
const cue = (s) => (s ?? '').split(',').filter(Boolean).map((l) => { const [at, v = ''] = l.split(':'), [b, t] = at.trim().split(' '); return { b: BEATS.indexOf(b), t: +t, v: v.trim() }; });
const br = await chromium.launch({ executablePath: E.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: +(E.W ?? 640), height: +(E.H ?? 360) } }), t0 = Date.now();
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message, e.stack?.slice(0, 500))); pg.on('console', (m) => { if ((['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) || /intro/.test(m.text())) console.log(m.type(), m.text().slice(0, 600)); });
if (!E.ALL) await pg.route('**/src/features.js', async (r) => { const only = (E.ONLY ?? 'interior,awning,statue,arena,fight/play,crowd').split(','), b = await (await r.fetch()).text(); r.fulfill({ contentType: 'text/javascript', body: b.split('\n').filter((q) => !/^  \[/.test(q) || only.some((n) => q.includes(n))).join('\n') }); });
await pg.goto(`http://localhost:${E.PORT ?? 5240}/?webgl&still&${E.HIGH ? 'high' : 'low'}`); await pg.waitForFunction(() => document.body.classList.contains('ready') || /could not start/.test(document.getElementById('step')?.textContent ?? ''), null, { timeout: 1500000 }); console.log('ready', Date.now() - t0);
if (E.EVAL) console.log(await pg.evaluate(E.EVAL));
await pg.evaluate(([kind, cues]) => {
  const g = window.colosseum, c = g.ctx, f = c.fight; c.setFov?.(window.takeFov ?? 80); if (f.mode !== 'off') f.leave(); if (!f.start(kind, 0, { intro: 'full' })) throw new Error(`no ${kind}`);
  const F = (window.film = { t: 0, b: '', s: 0, left: 0 }), LIST = ['dark', 'wait', 'helmet', 'call', 'walk', 'sand', 'ready', 'fight'];
  F.now = () => (c.intro.on ? c.intro.S.beat : f.bout?.state); F.at = () => LIST.indexOf(F.b);
  const due = (l) => { const q = l[0]; if (!q || F.at() < q.b || (F.at() === q.b && F.s < q.t)) return null; l.shift(); return q; };
  F.step = (d) => {
    if (f.paused) f.hud.act.resume(); if (F.up && F.t >= F.up) { f.input.up('Space'); F.up = 0; }
    if (due(cues.skip)) { f.input.down('Space'); F.up = F.t + 0.2; } if (due(cues.hold)) { f.input.down('Space'); F.up = F.t + 0.9; }
    const k = due(cues.keys); if (k) { if (F.key) f.input.up(F.key); F.key = k.v; if (k.v) f.input.down(k.v); }
    const l = due(cues.look); if (l) { const [y, p = 0] = l.v.split(' ').map(Number); F.turn = [y, p, 0.6]; }
    if (F.turn) { const q = Math.min(d, F.turn[2]) / 0.6; f.view.yaw += F.turn[0] * q; f.view.pitch += F.turn[1] * q; f.input.idle = 0; if ((F.turn[2] -= d) <= 0) F.turn = null; }
    g.adapt(d); F.t += d; const n = F.now(); if (n !== F.b) { F.b = n; F.s = 0; } else F.s += d;
  };
}, [kind, { skip: cue(E.SKIP), hold: cue(E.HOLD), keys: cue(E.KEYS), look: cue(E.LOOK) }]);
const [from] = cue(E.FROM ?? 'dark 0'), [to] = cue(E.TO ?? 'fight 1');
for (let n = 0; ; ) {
  const r = await pg.evaluate(async ([fps, from, to]) => { // the clock runs at 60 steps a second, whatever is drawn
    const g = window.colosseum, c = g.ctx, F = window.film, h = 1 / 60, past = (q) => F.at() > q.b || (F.at() === q.b && F.s >= q.t); let left = 1 / fps;
    do { while (left > 1e-6) { F.step(h); left -= h; if (left > 1e-6) for (const u of c.updates) u(h, F.t); } left = 1 / fps; if (past(from) || F.t >= 200) break; for (const u of c.updates) u(h, F.t); } while (true);
    await g.render(F.t * 1000, h); const p = c.camera.position, v = document.getElementById('intro-veil'), w = c.intro.S;
    return { over: past(to) || F.t > 200, dark: v && !v.hidden ? +v.style.opacity : 0, line: `${F.b} ${F.s.toFixed(2)} t ${F.t.toFixed(2)} eye ${p.x.toFixed(2)} ${p.y.toFixed(3)} ${p.z.toFixed(2)} yaw ${c.fight.view.yaw.toFixed(3)} pitch ${c.fight.view.pitch.toFixed(3)} exp ${g.renderer.toneMappingExposure.toFixed(3)} gate ${(w?.gate ?? 1).toFixed(2)}` }; }, [fps, from, to]);
  const name = String(Math.round(+r.line.match(/ t ([\d.]+)/)[1] * fps)).padStart(5, '0'); writeFileSync(`${out}/${name}.jpg`, await pg.screenshot({ type: 'jpeg', quality: 88, timeout: 300000 })); appendFileSync(`${out}/log.txt`, `${name} ${r.line}\n`); if (n++ % 30 === 0) console.log(name, r.line, Date.now() - t0); if (r.over) break;
}
await br.close(); process.exit(0);
