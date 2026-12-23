// Makes assets/school_view.jpg: the amphitheatre and the city as seen from the west end of the gladiator school, drawn once from the game's own model.
// node tools/school/view.mjs out.jpg     server: PORT=5250 node tools/serve.js     Takes minutes: the whole model is loaded.
// Upper two thirds: light, stored as the square root of (light / FULL). Lower third: what is stone (white) and what is sky (black), at half height.
// The numbers here are read again in src/school/place.js (VIEW): change both together.
import { chromium } from 'playwright-core'; import { writeFileSync, rmSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const out = process.argv[2] ?? 'assets/school_view.jpg', EYE = [172, 1.9, -6], WIDE = 1.12, LOW = 0.04, HIGH = 0.86, FULL = 4, W = 2560, H = Math.round((W * (LOW + HIGH)) / (2 * WIDE) / 8) * 8, TILE = 4, SS = 2; // metres; tangents of the angles to the side, down and up; brightest light kept; size; tiles in a row; samples along an edge
const br = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await br.newPage({ viewport: { width: 640, height: 360 } }), t0 = Date.now(); pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
await pg.goto(`http://localhost:${process.env.PORT ?? 5250}/?webgl&still&nogames&nowarm&without=addCrowd,addSound,addInterior`); await pg.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 1500000 }); console.log('ready', Date.now() - t0);
await pg.evaluate(async ([E, WIDE, LOW, HIGH]) => { const g = window.colosseum, c = g.camera, T = g.ctx.THREE; g.ctx.view = () => { c.position.set(...E); c.rotation.set(0, Math.PI / 2, 0); c.updateMatrixWorld(); }; for (let i = 0; i < 3; i++) await g.render(0); // the far and near forms of columns settle for this eye
  c.near = 40; c.far = 3000; g.scene.getObjectByName('sky').visible = false; g.scene.background = null; g.set = (x0, x1, y0, y1) => { c.projectionMatrix.makePerspective(x0 * c.near, x1 * c.near, y1 * c.near, y0 * c.near, c.near, c.far, c.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }; void T; void WIDE; void LOW; void HIGH; }, [EYE, WIDE, LOW, HIGH]);
const w = (W * SS) / TILE, h = (H * SS) / 2, raw = [];
for (let j = 0; j < 2; j++) for (let i = 0; i < TILE; i++) { const b = await pg.evaluate(async ([w, h, x0, x1, y0, y1, FULL]) => {
  const g = window.colosseum, R = g.renderer, T = g.ctx.THREE; g.set(x0, x1, y0, y1); const rt = new T.RenderTarget(w, h, { type: T.HalfFloatType, samples: 1 }), tm = R.toneMapping, a = R.getClearAlpha(); R.toneMapping = T.NoToneMapping; R.setClearColor(0, 0); R.setRenderTarget(rt); R.clear(); await R.renderAsync?.(g.scene, g.camera) ?? R.render(g.scene, g.camera); const d = await R.readRenderTargetPixelsAsync(rt, 0, 0, w, h); R.setRenderTarget(null); R.toneMapping = tm; R.setClearAlpha(a); rt.dispose();
  const from = T.DataUtils.fromHalfFloat, o = new Uint8Array(w * h * 4), row = d.length / h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { const v = from(d[y * row + x * 4 + k]); o[(y * w + x) * 4 + k] = k === 3 ? Math.min(1, v) * 255 : Math.sqrt(Math.min(1, Math.max(0, v) / FULL)) * 255; } let s = ''; for (let q = 0; q < o.length; q += 32768) s += String.fromCharCode(...o.subarray(q, q + 32768)); return btoa(s); }, [w, h, -WIDE + (2 * WIDE * i) / TILE, -WIDE + (2 * WIDE * (i + 1)) / TILE, -LOW + ((LOW + HIGH) * j) / 2, -LOW + ((LOW + HIGH) * (j + 1)) / 2, FULL]); const f = `/tmp/school-view-${j}${i}.raw`; writeFileSync(f, Buffer.from(b, 'base64')); raw.push(f); console.log('tile', j, i, Date.now() - t0); }
await br.close();
execFileSync('python3', ['-I', '-c', `
import sys,numpy as np
from PIL import Image
W,H,T,S,out=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),sys.argv[5];w,h=W*S//T,H*S//2
big=np.zeros((H*S,W*S,4),np.uint8)
for j in range(2):
  for i in range(T):
    big[j*h:(j+1)*h,i*w:(i+1)*w]=np.fromfile('/tmp/school-view-%d%d.raw'%(j,i),np.uint8).reshape(h,w,4)
# rows come from below in WebGL
im=Image.fromarray(big[::-1].copy())
a=im.getchannel('A').resize((W,H),Image.BOX);rgb=im.convert('RGB').resize((W,H),Image.BOX)
A=np.asarray(a).astype(float)/255;C=np.asarray(rgb).astype(float)
# stone keeps its own colour at the edge of the sky
k=np.maximum(A,.02)[...,None];C=np.where(A[...,None]>.02,np.minimum(255,C/k),0)
# spread colour into the sky so that small copies of the picture do not darken the edge
from PIL import ImageFilter
m=A>.02;src=Image.fromarray((C*m[...,None]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6));mm=np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(float)/255
fill=np.asarray(src).astype(float)/np.maximum(mm,.01)[...,None];mean=C[m].mean(0);C=np.where(m[...,None],C,np.where(mm[...,None]>.02,np.minimum(255,fill),mean))
o=Image.new('RGB',(W,H+H//2));o.paste(Image.fromarray(C.astype(np.uint8)),(0,0));o.paste(a.resize((W,H//2),Image.BOX).convert('RGB'),(0,H))
for q in range(90,50,-3):
  o.save(out,quality=q,subsampling=0)
  import os
  if os.path.getsize(out)<1000000: break
print(o.size,q,os.path.getsize(out))`, W, H, TILE, SS, out].map(String), { stdio: 'inherit' }); for (const f of raw) rmSync(f); process.exit(0);
