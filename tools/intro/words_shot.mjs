// Pictures and checks of src/intro/words.js. PORT=5256 STRICT=1 node tools/serve.js & then: PORT=5256 PICTURES=dir FONT=file.woff2 node tools/intro/words_shot.mjs out-dir
import { chromium } from 'playwright-core'; import { mkdirSync, rmdirSync, statSync, utimesSync, readFileSync } from 'node:fs';
let slot; const sleep = (t) => new Promise((r) => setTimeout(r, t)); // two browsers at a time, as in tools/shot.js
for (;;) { for (const n of [1, 2]) { const p = `/tmp/shot-slot-${n}`; try { mkdirSync(p); slot = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 60000) rmdirSync(p); } catch { /* just freed */ } } } if (slot) break; await sleep(500); }
const beat = setInterval(() => utimesSync(slot, new Date(), new Date()), 5000); process.on('exit', () => { try { rmdirSync(slot); } catch { /* gone */ } }); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(1));
const out = process.argv[2] ?? '/tmp/words', dir = process.env.PICTURES ?? '/tmp/pictures', base = `http://localhost:${process.env.PORT ?? 5256}`; mkdirSync(out, { recursive: true });
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let bad = 0; const check = (name, good) => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', name); };
const FULL = { names: { me: 'Hilarus', foe: 'Creunus' }, cards: { me: [14, 12], foe: [7, 5] }, day: { title: 'Third day of the games', last: true } };
const SHOTS = [ // name, picture, brightness, opts, script
  ['dark', 'round9/gate.jpg', 0.07, {}, "play([['dark',3]])"],
  ['hint', 'round9/gate.jpg', 0.16, {}, "play([['dark',3],['wait',6]])"],
  ['hold', 'round9/gate.jpg', 0.16, {}, "play([['dark',3],['wait',2]]);S.t=4;words.hold(.6);words.update(.05,S)"],
  ['walk', 'round9/gate.jpg', 1, {}, "play([['walk',3]])"],
  ['names', 'round13/fight.jpg', 1, FULL, "play([['dark',3],['sand',5]])"],
  ['names_m', 'round13/m.jpg', 1, FULL, "S.short=true;play([['sand',5]])"],
  ['types', 'round13/r.jpg', 1, {}, "play([['sand',5]])"],
  ['walk_bright', 'round9/gate.jpg', 1.5, {}, "play([['walk',3]])"],
  ['long', 'round13/fight.jpg', 1, { names: { me: 'Marcus Attilius', foe: 'Lucius Raecius Felix' }, cards: { me: [0, 0], foe: [27, 23] } }, "play([['sand',5]])"],
  ['bright', 'round9/gate.jpg', 1.5, FULL, "play([['dark',3],['sand',5]])"],
];
for (const [w, h] of [[1600, 900], [900, 600], [420, 760]]) {
  const pg = await br.newPage({ viewport: { width: w, height: h } }); const said = []; pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) said.push(m.text()); }); pg.on('pageerror', (e) => said.push(e.message));
  await pg.route('**/pic/**', (r) => r.fulfill({ contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(dir + new URL(r.request().url()).pathname.slice(4)) }));
  if (process.env.FONT) await pg.route('**/testfont', (r) => r.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(process.env.FONT) }));
  for (const [name, pic, dim, opts, js] of SHOTS) {
    await pg.goto(`${base}/tools/intro/words_view.html`); await pg.waitForFunction(() => window.ok);
    if (process.env.FONT) await pg.evaluate(async (b) => { const f = new FontFace('Optima', Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); await f.load(); document.fonts.add(f); }, readFileSync(process.env.FONT).toString('base64'));
    await pg.evaluate(async ([pic, dim, opts]) => { await picture('/pic/' + pic, dim); S.opts = opts; }, [pic, dim, opts]); await pg.evaluate(js + ';0'); await pg.waitForTimeout(1300);
    const wide = await pg.evaluate(() => [...document.querySelectorAll('.way p')].some((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight; })); if (wide) check(`${name} ${w} stays in the window`, false);
    await pg.screenshot({ path: `${out}/${name}_${w}.png` });
    // how well each line reads: its colour against the lightest twentieth of what lies behind it, shadow and shade included
    const boxes = await pg.evaluate(() => { document.querySelector('.way').style.color = 'transparent'; return [...document.querySelectorAll('.way-on p')].filter((e) => e.textContent).map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, e.textContent]; }); });
    const shot = (await pg.screenshot()).toString('base64'); const low = await pg.evaluate(async ([b, boxes]) => { const m = await createImageBitmap(new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(m.width, m.height).getContext('2d', { willReadFrequently: true }); c.drawImage(m, 0, 0); const f = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return boxes.map(([x, y, w, h, s]) => { const d = c.getImageData(x, y, w, h).data, L = []; for (let i = 0; i < d.length; i += 4) L.push(0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2])); L.sort((a, b) => a - b); return [s, +(0.975 / (L[Math.floor(L.length * 0.95)] + 0.05)).toFixed(1)]; }); }, [shot, boxes]);
    for (const [s, k] of low) check(`${name} ${w}: contrast ${k}, ${s}`, k >= 3);
  }
  check(`${w}x${h} no messages under the strict policy ${said.join(' | ').slice(0, 300)}`, !said.length); await pg.close();
}
const pg = await br.newPage(); await pg.goto(`${base}/tools/intro/words_view.html`); await pg.waitForFunction(() => window.ok);
const r = await pg.evaluate(async () => {
  const { inWords, recordInWords, makeWords } = await import('/src/intro/words.js'), on = (c) => !!document.querySelector(`${c}.way-on`), q = {};
  q.numbers = [0, 1, 14, 20, 51, 100].map(inWords).join() === 'no,one,fourteen,twenty,fifty-one,100';
  q.records = [[[0, 0], 'first fight'], [[1, 1], 'one fight, one win'], [[14, 12], 'fourteen fights, twelve wins'], [[3, 9], 'three fights'], [null, ''], [['x', 1], '']].every(([c, s]) => recordInWords(c) === s);
  play([['dark', 3], ['wait', 1]]); q.place = on('.way-place'); play([['dark', 3], ['wait', 4]]); q.placeGone = !on('.way-place');
  play([['walk', 5, (s) => { s.eye.x -= 0.07; }]]); q.noHintWhileWalking = !on('.way-hint'); play([['walk', 3]]); q.hintWhenStill = on('.way-hint'); S.eye.x -= 1; words.update(0.05, S); q.hintGoes = !on('.way-hint');
  play([['call', 3]]); q.quiet = !on('.way-hint'); words.need(); words.update(0.05, S); q.need = on('.way-hint');
  play([['call', 1]]); words.hold(0.05); words.update(0.05, S); q.tapIsNoHold = !on('.way-hint'); words.hold(0.5); words.update(0.05, S); q.hold = on('.way-hint'); words.hold(0); words.update(0.05, S); q.holdGoes = !on('.way-hint');
  words.line('sand'); words.update(0.05, S); q.line = on('.way-pair'); S.opts = { names: { me: '<b>x</b>', foe: 7 } }; play([['sand', 5]]); q.onlyText = !document.querySelector('.way b');
  words.end(); words.end(); await new Promise((r) => setTimeout(r, 500)); q.clean = !document.querySelector('.way') && !document.adoptedStyleSheets.length; words.update(0.1, S); words.hold(1); words.line('dark'); words.beat('sand', S);
  const e = makeWords(); e.begin(); e.beat('sand'); e.update(0.1, { beat: 'sand', t: 3 }); e.end(true); e.end(); q.withNothing = !document.querySelector('.way'); return q;
}); for (const k in r) check(k, r[k]);
await br.close(); clearInterval(beat); process.exit(bad ? 1 : 0);
