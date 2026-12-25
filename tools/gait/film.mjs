// Films one man of the game on the test stage, in full kit and at normal speed, along a fixed route. Two servers (this source and an older one) give the same route twice, side by side.
//   PORT=5240 node tools/serve.js        and, for an older version, the same in a worktree of it with another port
//   node tools/gait/film.mjs out.mp4 [attendant|referee|murmillo|...] [route] [view,view]
// Routes: see routes.js. Views: side (the camera goes along), player (stands where the player would, at eye height), front, back, close (legs).
// BASE=load (hold, rakewalk, palm, tired, hurt ...) films him in that pose. SAY=1 says whether the recorded legs are on.
// PORTS=5241,5240 films both and labels them BEFORE and NOW. FPS=30 W=480 H=540 FROM=0 TO=6  SHEET=6 also writes a contact sheet with that many pictures a second.
import { chromium } from 'playwright-core'; import { mkdtempSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, kind = 'attendant', route = 'gate', views = 'side'] = process.argv.slice(2), env = process.env, W = +(env.W ?? 480), H = +(env.H ?? 540), FPS = +(env.FPS ?? 30), FROM = +(env.FROM ?? 0), ports = (env.PORTS ?? env.PORT ?? '5240').split(','), names = (env.NAMES ?? (ports.length > 1 ? 'BEFORE,NOW' : '')).split(',');
const shots = views.split(','), dir = mkdtempSync('/tmp/gait-'), also = /attendant|referee/.test(kind) ? '&staff' : /thraex|murmillo/.test(kind) ? '' : `&also=${kind}`;
await Promise.all(ports.map(async (port, n) => {
  const br = await chromium.launch({ executablePath: env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: W, height: H } }), t0 = Date.now();
  pg.on('pageerror', (e) => console.log(port, 'PAGEERROR', e.message, e.stack?.slice(0, 300)));
  await pg.goto(`http://localhost:${port}/tools/fight/stage.html?webgl&still&low&plain${/^NOW|^NEW/.test(names[n] ?? "") || env.NEW ? "&newwalk" : ""}${also}${env.PAGE_Q ?? ''}`); await pg.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 280000 }); console.log(port, 'ready', Date.now() - t0);
  await pg.addStyleTag({ content: 'body>*:not(#view){display:none!important}' });
  const src = (await import('node:fs')).readFileSync(new URL('routes.js', import.meta.url), 'utf8').replace(/^export /gm, '');
  const T = await pg.evaluate(([src, kind, route, base]) => {
    const g = window.colosseum, { ROUTES } = new Function(`${src}; return { ROUTES };`)(), a = g.actors.find((x) => x.man.kind === kind), m = a.man, R = ROUTES[route]; for (const x of g.actors) { x.show(false); x.root.parent.visible = x === a; } a.show(true); a.root.parent.visible = true;
    Object.assign(m, { hooks: m.hooks, busy: false, pair: null, friend: null, nod: 0, wary: 0, look: null, act: null, y: 0 }); m.emit = null; const S = { t: 0, m, clock: 100 }; R.begin(m, S); if (base) m.setBase(base, 0.1); S.pace = 0; let seed = 77; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.gait = { go(dt) { S.t += dt; S.clock += dt; R.go(m, S, dt); m.update(dt); S.on = (S.on ?? 0) + (m.paceOn ? 1 : 0); S.n = (S.n ?? 0) + 1; S.clip = m.now?.name; }, said: () => `${S.clip} recorded legs ${S.on} of ${S.n}`, async shot(view) { const c = g.camera, x = m.x, z = m.z; const P = { side: [[x + 4.3, 1.15, z], [x, .93, z], 32], back: [[x + 1.2, 1.5, z - 4], [x, .93, z], 32], front: [[x + 1.0, 1.4, z + 4.2], [x, .93, z], 32], close: [[x + 2.4, .55, z], [x, .5, z], 34], player: [R.eye ?? [1.6, 1.66, 5.2], [x, 1.02, z], 50], still: [[R.eye?.[0] ?? 5, 1.3, R.mid ?? 2.4], [0, .8, R.mid ?? 2.4], 60] }[view]; c.fov = P[2]; c.near = .08; c.position.set(...P[0]); c.lookAt(...P[1]); c.updateProjectionMatrix(); c.updateMatrixWorld(); a.level(3); a.draw(S.clock); g.renderer.toneMappingExposure = .36; g.renderer.render(g.scene, c); return document.querySelector('canvas').toDataURL('image/jpeg', .9); } };
    return R.time;
  }, [src, kind, route, env.BASE]);
  const to = Math.min(T, +(env.TO ?? 99)); let k = 0; for (let t = 0; t < FROM - 1e-6; t += 1 / 60) await pg.evaluate(() => window.colosseum.gait.go(1 / 60));
  for (let i = 0; i < Math.round((to - FROM) * FPS); i++, k++) { const l = await pg.evaluate(async ([v, n]) => { const G = window.colosseum.gait; for (let i = 0; i < n; i++) G.go(1 / 60); const o = []; for (const x of v) o.push(await G.shot(x)); return o; }, [shots, 60 / FPS]); l.forEach((u, j) => writeFileSync(`${dir}/${n}-${j}-${String(k).padStart(4, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); }
  console.log(port, 'filmed', k, Date.now() - t0, env.SAY ? await pg.evaluate(() => window.colosseum.gait.said()) : ''); await br.close();
}));
const cells = shots.flatMap((s, j) => ports.map((p, n) => [n, j])), args = cells.flatMap(([n, j]) => ['-framerate', String(FPS), '-i', `${dir}/${n}-${j}-%04d.jpg`]);
const label = cells.map(([n], i) => `[${i}:v]${names[n] ? `drawtext=text='${names[n]}':x=12:y=10:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.45:boxborderw=6` : 'null'}[v${i}]`).join(';'), lay = cells.length > 1 ? `;${cells.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${cells.length}:layout=${cells.map(([n, j]) => `${n * W}_${j * H}`).join('|')}[o]` : '';
const f = label + lay, last = lay ? '[o]' : '[v0]'; execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, '-filter_complex', f, '-map', last, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', out]);
if (env.SHEET) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-vf', `fps=${env.SHEET},scale=iw*${env.SCALE ?? 0.5}:-1,tile=${env.COLS ?? 6}x${env.ROWS ?? 8}`, '-frames:v', '1', '-q:v', '3', out.replace(/mp4$/, 'jpg')]);
process.exit(0);
