// The small pictures of the choice (assets/ui/face-*.jpg and the weapons), taken in the game itself: our men, our kit, our late light. Give this file to stage_shot.mjs:
//   PORT=... UI=1 W=1280 H=720 WATCH=dir node tools/ui/stage_shot.mjs out none, then copy it into dir; afterwards tools/ui/tiles.py out cuts the tiles.
const S = g.ctx.stageScenes.shots, T = g.ctx.THREE, was = S.choose, done = [], sheet = document.createElement('style'); sheet.textContent = 'body>*:not(#view){display:none!important}'; document.head.append(sheet);
const COLD = [0.55, 0.72, 1], GOLD = [1, 0.66, 0.34], FOE = { murmillo: 'thraex', thraex: 'murmillo', secutor: 'retiarius', retiarius: 'secutor' }, held = {};
for (const kind of W.noFaces ? [] : Object.keys(FOE)) {
  S.choose = { sand: true, at: [-14, 0], toSun: 180, face: true, men: [['man', 0, 0, 38, 'listen', [1.2, 1.6, 2]]], cam: [0, 0.03, 0.92, 0, 30], cx: 0.5, push: 0, light: 0.24, late: { up: 14, side: 14, thick: 0.03, grain: 0 }, dust: 0, lamps: [[-0.8, 2.2, 1.3, 12, [1, 0.86, 0.7], 4], [0.9, 2.1, -0.6, 34, GOLD, 3], [-0.9, 2, -0.6, 26, COLD, 3]] };
  W.scene('title', { look: 'man' }, 0.1); W.scene('choose', { man: kind, foe: FOE[kind] }, 1.5); await W.shot(`face-${kind}`); done.push(kind);
}
S.choose = was; for (const a of g.ctx.arena.actors) if (a.hero) for (const n of ['shield', 'sword', 'trident', 'dagger', 'spear', 'net']) if (a.nodes[n]) held[`${a.kind}-${n}`] ??= a.nodes[n];
const box = new T.Box3(), v = new T.Vector3(), c = new T.Vector3(), out = document.querySelector('canvas');
for (const [name, o] of Object.entries(held)) {
  if (/net|(secutor|retiarius)-sword/.test(name)) continue; const s = new T.Scene(), k = o.clone(true), hold = new T.Group(); s.background = new T.Color(0x0b0604); k.matrixAutoUpdate = false; k.matrix.identity(); /* the man writes this matrix himself */ k.traverse((m) => { m.visible = true; m.layers.enableAll(); m.frustumCulled = false; }); hold.add(k); s.add(hold);
  hold.updateMatrixWorld(true); box.setFromObject(hold); box.getSize(v); const ax = [v.x, v.y, v.z], long = ax.indexOf(Math.max(...ax)), flat = ax.indexOf(Math.min(...ax)), shield = /shield/.test(name), L = ax[long]; box.getCenter(c); hold.position.sub(c); hold.updateMatrixWorld(true);
  const dir = new T.Vector3().setComponent(flat, 1), up = new T.Vector3().setComponent(long, 1);
  for (const side of shield ? [1, -1] : [1]) { const cam = new T.PerspectiveCamera(24, 16 / 9, 0.05, 50), far = shield ? L * 2.7 : L * (/trident|spear/.test(name) ? 0.95 : 1.75), d = dir.clone().multiplyScalar(side), r = up.clone().cross(d); cam.up.copy(up).applyAxisAngle(d, shield ? 0.22 * side : 1.15); cam.position.copy(d).multiplyScalar(far).addScaledVector(r, far * 0.25); const at = /trident|spear/.test(name) ? up.clone().multiplyScalar(L * 0.4) : new T.Vector3(); cam.position.add(at); cam.lookAt(at); cam.layers.enableAll();
    s.children.filter((x) => x.isLight).forEach((x) => s.remove(x)); const key = new T.DirectionalLight(0xffe2b8, 3.2), rim = new T.DirectionalLight(0xff9a48, 9); key.position.copy(cam.position).addScaledVector(cam.up, far * 0.9).addScaledVector(r, -far * 0.6); rim.position.copy(cam.position).multiplyScalar(-0.5).addScaledVector(r, far).addScaledVector(cam.up, far); key.layers.enableAll(); rim.layers.enableAll(); s.add(key, rim, key.target, rim.target);
    g.renderer.setMRT(null); g.renderer.toneMappingExposure = 0.55; const id = `arm-${name}${side < 0 ? '-b' : ''}`; try { await g.renderer.compileAsync(s, cam); g.renderer.render(s, cam); (W.pics ??= {})[id] = out.toDataURL('image/jpeg', 0.95); done.push(`${id} ${ax.map((x) => x.toFixed(2))}`); } catch (e) { done.push(`${id} ${e.message}`); } }
}
sheet.remove(); return { done, pics: W.pics };
