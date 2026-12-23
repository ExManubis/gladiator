// Every ending of a bout as sheets of pictures and as numbers: what the player sees and, on the light stage, what an onlooker sees below it.
// node tools/ending/film.mjs out-dir [job ...]      server first: PORT=5258 node tools/serve.js
// A job is ending:kind, with words after it: "win-mercy:murmillo every=2 most=120". `all` for either side stands for each of them; no job at all: every ending with the murmillo.
//   endings: win-mercy win-refused-strike win-refused-spare lose-mercy lose-killed draw win-sword    kinds: murmillo thraex secutor retiarius
//   every=2.5 seconds between pictures (besides one at each new beat and great event), most=110 seconds, seed=5, lap=24 seconds he runs with the palm, share=0.55 of the house for him, quick (presses Enter after the answer), wounded, only=box,answer,31.5 (pictures at these beats or seconds alone), name=file
// NUMBERS=1: no pictures. FULL=1: the real page, loaded once for all jobs, his eyes alone, with crowd, light and box. HIGH=1: the real page at its best quality, slow: use only=. PORT, CHROME, W, H, COLS (pictures in a row), PAGE_Q as in tools/fight/film.mjs.
// Writes out-dir/name.jpg (sheet), out-dir/name/ (single pictures) and out-dir/name.txt (numbers, errors).
import { chromium } from 'playwright-core'; import { mkdirSync, readFileSync, rmSync, rmdirSync, statSync, utimesSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const E = process.env, high = !!E.HIGH, full = !!E.FULL || high, W = +(E.W ?? (full ? 960 : 480)), H = +(E.H ?? (full ? 540 : 270)), ENDS = ['win-mercy', 'win-refused-strike', 'win-refused-spare', 'lose-mercy', 'lose-killed', 'draw', 'win-sword'], KINDS = ['murmillo', 'thraex', 'secutor', 'retiarius'];
const [out, ...args] = process.argv.slice(2); if (!out) { console.log('node tools/ending/film.mjs out-dir [ending:kind ...]'); process.exit(1); } mkdirSync(out, { recursive: true });
const jobs = (args.length ? args : ['all:murmillo']).flatMap((s) => { const [what, ...words] = s.trim().split(/\s+/), [end, kind = 'murmillo'] = what.split(':'), o = {}; for (const w of words) { const [k, v] = w.split('='); o[k] = v === undefined ? true : k === 'only' ? v.split(',').map((x) => (isNaN(x) ? x : +x)) : isNaN(v) ? v : +v; } return (end === 'all' ? ENDS : [end]).flatMap((e) => (kind === 'all' ? KINDS : [kind]).map((k) => { if (!ENDS.includes(e) || !KINDS.includes(k)) throw new Error(`unknown: ${e}:${k}`); return { every: full ? 4 : 2.5, most: 110, ...o, end: e, kind: k }; })); });
const sleep = (t) => new Promise((r) => setTimeout(r, t));
// the real page needs about 4 GB: with too little free the kernel ends some browser, perhaps that of another worker. MEM=0 does not wait
const room = () => +readFileSync('/proc/meminfo', 'utf8').match(/MemAvailable:\s+(\d+)/)[1] / 1048576; if (full) for (let n = 0, calm = 0; calm < 2; n++) { calm = room() > +(E.MEM ?? 5.5) ? calm + 1 : 0; if (calm < 2) { if (n % 12 === 0) console.log(`waiting for memory: ${room().toFixed(1)} GB free`); await sleep(5000); } }
let slot; // the two places of tools/shot.js
for (;;) { for (const n of [1, 2]) { const p = `/tmp/shot-slot-${n}`; try { mkdirSync(p); slot = p; break; } catch { try { if (Date.now() - statSync(p).mtimeMs > 60000) rmdirSync(p); } catch { /* just freed */ } } } if (slot) break; await sleep(500); }
const beat = setInterval(() => utimesSync(slot, new Date(), new Date()), 5000); process.on('exit', () => { try { rmdirSync(slot); } catch { /* gone */ } }); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(1));
const br = await chromium.launch({ executablePath: E.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: W, height: H } }), t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(0); pg.setDefaultTimeout(300000);
let faults = []; const fault = (s) => { faults.push(s); console.log('  ', s); }; pg.on('pageerror', (e) => fault(`PAGEERROR ${e.message} ${e.stack?.slice(0, 300)}`)); pg.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) fault(`${m.type()} ${m.text().slice(0, 300)}`); });
await pg.goto(`http://localhost:${E.PORT ?? 5258}/${full ? '' : 'tools/fight/stage.html'}?webgl&still${high ? '' : '&low'}${full ? '' : '&staff&also=secutor,retiarius'}${E.PAGE_Q ?? ''}`); await pg.waitForFunction(() => document.body.classList.contains('ready') || /could not start/.test(document.getElementById('step')?.textContent ?? ''), null, { timeout: full ? 1500000 : 280000 }); console.log(`ready ${secs()} s`);
await pg.evaluate(async () => { const { makeFilm } = await import('/tools/ending/page.js'); makeFilm(window.colosseum); });
const shoot = async (file, outside) => { // the words, the rim of the helmet and the dark are not in the canvas, so the page is photographed
  await pg.evaluate(async ([outside, full]) => { const g = window.colosseum, S = g.ending; document.getElementById('fight-hud').style.visibility = outside ? 'hidden' : ''; { const p = document.getElementById('fight-panel'); if (p) p.style.visibility = outside ? 'hidden' : ''; } if (full) { g.adapt(9); g.adapt(9); await g.render(0); g.adapt(9); } if (outside) { const v = g.ctx.view; g.ctx.view = () => S.outside(true); try { await g.render(0); } finally { g.ctx.view = v; } } else await g.render(0); }, [outside, full]);
  await pg.screenshot({ path: file, type: 'jpeg', quality: 88, animations: 'disabled' }); if (outside) await pg.evaluate(() => { const g = window.colosseum; g.ending.outside(false); document.getElementById('fight-hud').style.visibility = ''; const p = document.getElementById('fight-panel'); if (p) p.style.visibility = ''; g.ctx.view?.(); }); };
for (const o of jobs) { const name = o.name ?? `${o.end}-${o.kind}`, dir = `${out}/${name}`, t1 = Date.now(), cells = []; faults = []; rmSync(dir, { recursive: true, force: true });
  try { await pg.evaluate((o) => { const S = window.colosseum.ending; S.begin(o); S.first(); S.lost(); }, o);
    if (E.NUMBERS) await pg.evaluate((o) => { const S = window.colosseum.ending; while (S.t < o.most && S.step()); }, o);
    else { mkdirSync(dir, { recursive: true }); let only = o.only ?? null; for (let k = 0; k < 200; k++) { const c = await pg.evaluate(([e, m, l]) => { const c = window.colosseum.ending.on(e, m, l); return { ...c, left: l }; }, [o.every, o.most, only]); only = c.left; if (c.t === undefined) break; const n = `${dir}/${String(k).padStart(3, '0')}`; c.files = [`${n}-eyes.jpg`]; await shoot(c.files[0], false); if (!full) { c.files.push(`${n}-side.jpg`); await shoot(c.files[1], true); } cells.push(c); if (c.done) break; } }
    const text = `${name}\n${await pg.evaluate(() => window.colosseum.ending.numbers())}\n${faults.length ? faults.join('\n') : 'no errors'}`; writeFileSync(`${out}/${name}.txt`, text + '\n'); console.log(`--- ${text}\n(${((Date.now() - t1) / 1000).toFixed(0)} s, ${cells.length} pictures)`);
  } catch (e) { console.log(`--- ${name} FAILED ${e.message.slice(0, 600)}`); writeFileSync(`${out}/${name}.txt`, `${name} FAILED ${e.message}\n${faults.join('\n')}\n`); }
  if (cells.length) execFileSync('python3', ['-I', '-c', `
import sys,json
from PIL import Image,ImageDraw,ImageFont
cells,out,c=json.loads(sys.argv[1]),sys.argv[2],int(sys.argv[3])
w,h=Image.open(cells[0]['files'][0]).size;R=len(cells[0]['files']);T=30;n=len(cells);c=min(c,n);L=(n+c-1)//c;o=Image.new('RGB',(w*c,(h*R+T)*L),(18,18,18));d=ImageDraw.Draw(o)
try: F=ImageFont.load_default(13)
except TypeError: F=ImageFont.load_default()
for i,q in enumerate(cells):
  x,y=i%c*w,i//c*(h*R+T)
  d.text((x+4,y+1),'%.1f s  %s  %s%s'%(q['t'],q['beat'],q['why'],'  DARK' if q['dark'] else ''),fill=(255,225,150),font=F);d.text((x+4,y+15),(q['state']+'  '+q['clips'])[:w//7],fill=(150,150,150),font=F)
  for r,f in enumerate(q['files']): o.paste(Image.open(f).convert('RGB'),(x,y+T+r*h))
o.save(out,quality=86)`, JSON.stringify(cells), `${out}/${name}.jpg`, E.COLS ?? (full ? '3' : '4')]); }
console.log(`all done ${secs()} s`); await br.close(); clearInterval(beat); process.exit(0);
