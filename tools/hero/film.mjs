// A fight as a strip of small pictures, to judge movement. node tools/hero/film.mjs out.jpg [place 0|1] [start s] [pictures] [seconds between] [seed] [near m]   Then the clip each man plays is listed below.
// BEATS='hook high, thrust high' (or 'thrust null|hitArmR'): nothing but these phrases at that place. WHEN="P.cast?.s === 'caught'": from the moment this holds.
// HIT=1 starts at the next blow, HIT=hurt (miss, bash, grind ...) at the next of that kind, PRE=0.4 so many seconds before it.
import { chromium } from 'playwright-core'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, place = 0, start = 30, n = 40, dt = 0.1, seed = 7, near = 3.4] = process.argv.slice(2), W = +(process.env.W ?? 320), H = +(process.env.H ?? 260), br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: W, height: H } });
pg.on('pageerror', (e) => { console.log('PAGEERROR', e.message); process.exit(1); }); await pg.goto(`http://localhost:${process.env.PORT ?? 5240}/tools/hero/moves_view.html?webgl${process.env.Q ?? ''}`); await pg.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 60000 });
await pg.evaluate(async ([p, s, seed, near, hit, pre, beats, when]) => { const g = window.colosseum; await g.fight(p, s, { seed, near }); if (beats) g.only(...beats.split('|')); if (when) g.when(when); else if (hit) { const t = g.hit(...(hit === '1' ? [] : [hit])); if (pre) await g.fight(p, t - pre, { seed, near }); } }, [+place, +start, +seed, +near, process.env.HIT, +(process.env.PRE ?? 0), process.env.BEATS, process.env.WHEN]); const dir = mkdtempSync('/tmp/film-'), log = [];
for (let i = 0; i < +n; i++) { const r = await pg.evaluate(async (dt) => { const g = window.colosseum; await g.render(); const c = document.querySelector('canvas'), url = c.toDataURL('image/jpeg', 0.85), t = g.tell(); g.step(dt); return [url, t]; }, +dt); writeFileSync(`${dir}/${String(i).padStart(3, '0')}.jpg`, Buffer.from(r[0].split(',')[1], 'base64')); log.push(r[1]); }
await br.close(); execFileSync('python3', ['-c', `
import sys,glob
from PIL import Image,ImageDraw
f=sorted(glob.glob(sys.argv[1]+'/*.jpg'));c=int(sys.argv[3]);a=[Image.open(x) for x in f];w,h=a[0].size;o=Image.new('RGB',(w*c,h*((len(a)+c-1)//c)))
for i,x in enumerate(a): ImageDraw.Draw(x).text((4,2),str(i),fill=(0,0,0)); o.paste(x,(i%c*w,i//c*h))
o.save(sys.argv[2],quality=88)`, dir, out, process.env.COLS ?? '6']); console.log(log.map((l, i) => `${i} ${l}`).join('\n')); process.exit(0);
