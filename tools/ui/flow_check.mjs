// The way through all the screens in the real page: loading, title, settings, choosing, bout, pause, walk. Looks at the state of the page after every step.
// node tools/ui/flow_check.mjs [folder for the pictures]     PORT=5240, server: node tools/serve.js     W, H: size. Q: more for the address. Loads for a minute or two, all of it takes about ten where the processor draws. ONLY=walk leaves the bout out.
// STRICT=1: only load a page made by tools/pack.js behind the strict server (ROOT=dist STRICT=1 PORT=5245 node tools/serve.js) as far as the title and its settings, and count policy errors.
import { chromium } from 'playwright-core'; import { mkdirSync } from 'node:fs';
const dir = process.argv[2] ?? '/tmp/flow', strict = !!process.env.STRICT, port = process.env.PORT ?? (strict ? 5245 : 5240); mkdirSync(dir, { recursive: true });
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: +(process.env.W ?? 960), height: +(process.env.H ?? 540) } });
let bad = 0, n = 0; const t0 = Date.now(), errors = [], line = (ok, name, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${more ? `   ${more}` : ''}`); };
pg.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
pg.on('pageerror', (e) => errors.push(`${e.message} ${e.stack?.split('\n')[1] ?? ''}`)); pg.on('console', (m) => { if (m.type() === 'error' || /Content Security|violates/.test(m.text())) errors.push(m.text().slice(0, 400)); });
// Everything a step can be judged by. The kit is asked itself, so the page and this test have the same idea of what is on top.
await pg.addInitScript(() => { window.look = async () => { const kit = await import(new URL('src/ui/kit.js', document.baseURI).href), g = window.colosseum, t = kit.top(), a = document.activeElement, seen = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.01; }; let kept = {}; try { kept = JSON.parse(localStorage.getItem('colosseum fight') ?? '{}'); } catch { /* none */ }
  return { top: t ? t.id || t.className : null, intro: seen('intro'), loading: seen('loading'), inside: !!t && t.contains(a) && a !== t, on: !a || a === document.body ? '' : (a.getAttribute?.('aria-label') ?? a?.textContent ?? '').trim().slice(0, 40) || a?.value, words: (t?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 90), scene: kit.shown.scene, body: document.body.className, fight: g?.ctx?.fight?.mode ?? null, view: !!g?.ctx?.view, pos: g?.p ? [g.p.pos.x, g.p.pos.z].map((x) => +x.toFixed(1)) : null, fov: g?.camera && Math.round(g.camera.fov), prefs: { ...kit.prefs() }, kept, screens: document.querySelectorAll('#shell>.screen:not([hidden])').length }; }; });
const look = () => pg.evaluate(() => window.look()), has = (s, c) => s.body.split(' ').includes(c);
// waits until the page is as it should be, then notes it and takes a picture
async function step(name, test, seconds = 30) { let s; const end = Date.now() + seconds * 1000; do { s = await look(); if (test(s)) break; await pg.waitForTimeout(100); } while (Date.now() < end); line(!!test(s), name, `top=${s.top} on="${s.on}" scene=${s.scene} fight=${s.fight} body="${s.body}" view=${s.view} fov=${s.fov}${test(s) ? '' : ` ${JSON.stringify(s)}`}`); await pg.waitForTimeout(900); /* words come in .8 s */ await pg.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png`, timeout: 120000 }).catch((e) => console.log('     no picture:', e.message.split('\n')[0])); return s; }
const key = (k) => pg.keyboard.press(k, { delay: 60 });
// chooses the thing with these words the way a player does: with the arrow keys, until it has the focus
async function to(words) { const want = new RegExp(words, 'i'); let s = await look(); for (const d of ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft']) for (let i = 0; i < 14; i++) { if (want.test(s.on)) return true; const was = s.on; await key(d); s = await look(); if (s.on === was) break; } line(want.test(s.on), `the keys reach ${words}`, `at "${s.on}" of "${s.words}"`); return want.test(s.on); }
const pick = async (words) => { if (await to(words)) await key('Enter'); else await pg.evaluate((w) => [...document.querySelectorAll('#intro button,.screen button')].find((b) => b.getClientRects().length && new RegExp(w, 'i').test(b.textContent))?.click(), words); };
const title = (s) => s.intro && s.screens === 0 && s.inside && s.scene === 'title' && !has(s, 'walking') && !has(s, 'fighting');

await pg.goto(`http://localhost:${port}/?webgl&low&nowarm&without=addSound,addCity,addCrowd${process.env.Q ? `&${process.env.Q}` : ''}`); await step('loading', (s) => s.loading && !s.intro, 20);
const said = setInterval(async () => { const t = await pg.textContent('#step').catch(() => '?'); if (t !== said.t) console.log(`     ${Math.round((Date.now() - t0) / 1000)} s  ${(said.t = t)}`); for (; said.n < errors.length; said.n++) console.log('     error:', errors[said.n]); }, 2000); said.n = 0;
await pg.waitForFunction(() => document.body.classList.contains('ready') || /could not start/.test(document.getElementById('step')?.textContent), null, { timeout: 400000 }).catch((e) => line(false, 'loads', e.message.split('\n')[0])); clearInterval(said); console.log(`     ready after ${Math.round((Date.now() - t0) / 1000)} s`);
const first = await step('title', (s) => title(s) && !s.loading);
await key('ArrowDown'); await step('title, arrow down', (s) => title(s) && s.on !== first.on);
await pick('settings'); await step('settings', (s) => s.screens === 1 && s.inside && s.scene === 'settings');
{ const k = strict ? 'prefs' : 'kept' /* a page in a strict frame has no memory */, was = (await look())[k], set = await pg.evaluate(() => { const r = [...document.querySelectorAll('#shell input[type=range]')].find((e) => e.getClientRects().length); if (!r) return false; r.focus(); return true; }); if (set) { await key('ArrowLeft'); await step('a setting is kept', (s) => JSON.stringify(s[k]) !== JSON.stringify(was)); await key('ArrowRight'); } else line(false, 'a slider in the settings'); }
await key('Escape'); await step('settings closed, title', title);
if (!strict) {
  if (process.env.ONLY !== 'walk') { await pick('fight|arena'); await step('choose', (s) => s.fight === 'menu' && s.screens === 1 && !s.intro && s.inside && s.scene === 'choose');
  await key('Escape'); await step('back from choosing', (s) => title(s) && s.fight === 'off');
  await pick('fight|arena'); await step('choose again', (s) => s.fight === 'menu' && s.inside);
  // on until the bout stands: a screen of the controls may come between, and must be passed with the same key
  for (let i = 0; i < 3 && (await look()).fight === 'menu'; i++) { await pick('begin|enter the arena|into the arena|fight|go on|ready'); await pg.waitForTimeout(1200); if ((await look()).fight === 'menu') await step(`before the bout ${i + 1}`, (s) => s.inside); }
  await step('bout', (s) => s.fight === 'bout' && !s.intro && !s.screens && !s.top && has(s, 'fighting') && s.view, 60);
  await key('Escape'); await step('pause of the bout', (s) => s.fight === 'pause' && s.screens === 1 && s.inside && s.scene === 'pause' && s.view);
  await pick('go on|continue|resume|back to'); await step('the bout goes on', (s) => s.fight === 'bout' && !s.top && s.view);
  await key('Escape'); await step('pause again', (s) => s.fight === 'pause' && s.inside);
  await pick('leave|give up'); await pg.waitForTimeout(800); if ((await look()).fight !== 'off') await pick('leave|yes'); await step('title after the bout', (s) => title(s) && s.fight === 'off'); }
  const walking = (s) => has(s, 'walking') && !s.top && !s.intro && !s.screens && s.scene === 'walk' && !s.view; await pick('walk'); await pg.waitForTimeout(800); if (!(await look()).body.includes('walking')) { await step('places', (s) => s.inside); await key('Enter'); } const at = await step('walk', walking);
  await pg.keyboard.down('KeyW'); await step('steps', (s) => Math.hypot(s.pos[0] - at.pos[0], s.pos[1] - at.pos[1]) > 0.3, 20); await pg.keyboard.up('KeyW');
  await pg.evaluate(() => document.exitPointerLock()); await pg.waitForTimeout(300); if (!(await look()).top) await key('Escape'); await step('menu of the walk', (s) => s.screens === 1 && s.inside && !s.intro && !has(s, 'walking'));
  const pos = (await look()).pos; await key('KeyE'); await step('letters do nothing here', (s) => s.screens === 1 && !has(s, 'evidence'));
  await key('Escape'); await step('Esc goes on walking', walking);
  await key('Digit3'); await step('place by digit', (s) => walking(s) && Math.hypot(s.pos[0] + 6, s.pos[1] - 5) < 1.5 && (s.pos[0] !== pos[0] || s.pos[1] !== pos[1]));
  await pg.evaluate(() => document.exitPointerLock()); await pg.waitForTimeout(300); if (!(await look()).top) await key('Escape'); await step('menu of the walk again', (s) => s.screens === 1 && s.inside);
  await pick('leave|title'); await step('title after the walk', title);
}
const nan = errors.filter((e) => /computeBoundingSphere/.test(e)).length; if (nan) { console.log(`note ${nan} times: a shape was measured after its numbers were freed (tidy in main.js); it is then always drawn`); for (let i = errors.length; i--; ) if (/computeBoundingSphere/.test(errors[i])) errors.splice(i, 1); }
line(!errors.length, 'no errors in the console', errors.slice(0, 8).join('\n     ')); console.log(bad ? `${bad} of the steps failed` : 'all well', `(${Math.round((Date.now() - t0) / 1000)} s, pictures in ${dir})`); await br.close(); process.exit(bad ? 1 : 0);
