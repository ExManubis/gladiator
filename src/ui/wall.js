// The painted wall: what stands behind and around the man on the title and where he is chosen. A wall of coloured plaster (tools/ui/paint_wall.py), an earth floor, a gate with the arena far behind it, his shadow, shafts of light and dust.
// While it is seen nothing else of the building is drawn, so it costs less than a view into the building: about ten things to draw, and his outline once more for the shadow.
// src/ui/stage.js calls: on(now, shot) when the picture begins, move(dt, clock) and alone(group, men, dark) in every picture, off() at the end. All light comes from the lamps of the shot, the same that light the man, worked out here for each point of the wall; the first lamp throws his shadow.
// shot.wall: { kind: 'title' | 'choose', at: [right, towards], turn: degrees, gate: from where on the wall is open, or nothing, words: [left, right, foot, top] the piece of the wall that the layer of words covers, in metres from the middle of the wall }
// A lamp of the shot may have a seventh number: how much of it reaches wall and floor.
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, float, hash, instanceIndex, interleavedGradientNoise, luminance, mix, mrt, normalize, positionLocal, positionWorld, screenCoordinate, smoothstep, texture, time, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { loadPicture } from '../assets.js';

const WIDE = 6.4, TALL = 3.2, LAMPS = 5, RAD = Math.PI / 180, MAP = 768;
const EARTH = [0.2, 0.15, 0.105];

export function makeWall(ctx) {
  const { scene, camera, renderer } = ctx, root = new THREE.Group(); root.name = 'painted wall'; root.visible = false; scene.add(root);
  const place = uniformArray(Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 1)), 'vec4'), glow = uniformArray(Array.from({ length: LAMPS }, () => new THREE.Vector4()), 'vec4'); // where, reach; colour times power
  const map = new THREE.RenderTarget(MAP, MAP, { samples: 0, depthBuffer: true, generateMipmaps: false }), eye = new THREE.PerspectiveCamera(40, 1, 0.3, 12), into = uniform(new THREE.Matrix4()), far = uniform(3), spread = uniform(0.06), dim = uniform(1), beat = uniform(0), black = new THREE.MeshBasicNodeMaterial({ color: 0x000000, fog: false, side: THREE.DoubleSide });
  black.toneMapped = false; map.texture.name = 'his shadow';

  // how much of the first lamp gets past him: sharp at his feet, soft on the wall behind him
  const shade = Fn(([p]) => {
    const q = into.mul(vec4(p, 1)).toVar(), at = q.xy.div(q.w).mul(0.5).add(0.5).toVar(), wide = q.w.sub(far).max(0.12).div(q.w).mul(spread).add(0.0012).toVar(), turn = interleavedGradientNoise(screenCoordinate).mul(6.283).toVar(), sum = float(0).toVar();
    for (let i = 0; i < 10; i++) { const r = Math.sqrt((i + 0.5) / 10), a = turn.add(i * 2.39996), s = at.add(vec2(a.cos(), a.sin()).mul(wide.mul(r))); sum.addAssign(texture(map.texture, vec2(s.x, s.y.oneMinus())).level(0).r); }
    const inside = smoothstep(0, 0.02, at.x).mul(smoothstep(1, 0.98, at.x)).mul(smoothstep(0, 0.02, at.y)).mul(smoothstep(1, 0.98, at.y)); return mix(float(1), sum.div(10), inside);
  });
  const lit = (colour, n, { shine = 0, floor = false } = {}) => Fn(() => { // colour as it is under white light, n: which way the surface faces, in the world
    const p = positionWorld.toVar(), N = normalize(n).toVar(), V = cameraPosition.sub(p).normalize().toVar(), all = vec3(0).toVar(), gloss = vec3(0).toVar();
    for (let i = 0; i < LAMPS; i++) {
      const L = place.element(i), c = glow.element(i), to = L.xyz.sub(p).toVar(), d = to.length().max(0.05).toVar(), l = to.div(d).toVar(), fall = d.div(L.w).pow(4).oneMinus().clamp(0, 1).pow(2).div(d.mul(d)); const e = c.rgb.mul(fall).mul(N.dot(l).max(0)).toVar(); if (!i) e.mulAssign(shade(p));
      all.addAssign(e); if (shine) gloss.addAssign(e.mul(N.dot(l.add(V).normalize()).max(0).pow(38)).mul(shine));
    }
    return vec4(colour.mul(all.div(Math.PI).add(floor ? 0.004 : 0.006)).add(gloss).mul(dim), 1);
  })();
  const paint = (colorNode, more = {}) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, ...more }); m.colorNode = colorNode; if (m.transparent) m.mrtNode = mrt({ share: vec4(0) }); return m; };
  const light = (node, more = {}) => paint(node, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...more });
  const sheets = new Map(), sheet = (path, srgb) => { if (sheets.has(path)) return sheets.get(path); const t = loadPicture(path); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; sheets.set(path, t); return t; };
  const ready = Promise.all(['title', 'choose'].flatMap((k) => [sheet(`assets/ui/wall_${k}.jpg`, true).ready, sheet(`assets/ui/wall_${k}_n.jpg`, false).ready]).concat(sheet('assets/ui/far.jpg', true).ready)); // fetched while the page still loads, so that nobody sees a black wall

  // the piece of wall x0..x1, y0..y1 of the painting
  const board = (x0, x1, y0, y1) => { const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 1, 1); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / WIDE + 0.5, p.getY(i) / TALL); return g; };
  const sets = {}; let seen = null, shot = null, a = 0, base = [0, 0, 0], layer = null;
  function build(s) {
    const w = s.wall, set = new THREE.Group(), g = new THREE.Group(), C = sheet(`assets/ui/wall_${w.kind}.jpg`, true), R = sheet(`assets/ui/wall_${w.kind}_n.jpg`, false), t = w.turn * RAD, ax = uniform(new THREE.Vector3(1, 0, 0)), az = uniform(new THREE.Vector3(0, 0, 1)); g.position.set(w.at[0], 0, w.at[1]); g.rotation.y = t; set.add(g);
    const r = texture(R, uv()).xyz.mul(2).sub(1), n = ax.mul(r.x.mul(1.7)).add(vec3(0, 1, 0).mul(r.y.mul(1.7))).add(az.mul(r.z)), wall = paint(lit(texture(C, uv()).rgb, n, { shine: 0.035 }));
    const add = (geo, m, to = g) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; to.add(o); return o; }, end = w.gate ?? WIDE / 2; add(board(-WIDE / 2, end, 0, TALL), wall); if (w.gate !== undefined) add(board(end, WIDE / 2, w.high, TALL), wall);
    const E = sheet('assets/sand_n.jpg', false), en = texture(E, positionWorld.xz.mul(0.9)).xyz.mul(2).sub(1), sand = texture(E, positionWorld.xz.mul(0.23)).x, floor = add(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), paint(lit(vec3(...EARTH).mul(sand.mul(0.9).add(0.55)), vec3(en.x.mul(1.4), en.z, en.y.mul(1.4)), { floor: true }).add(w.gate === undefined ? vec4(0) : vec4(vec3(0.62, 0.46, 0.28).mul(sand.mul(0.5).add(0.6)).mul(smoothstep(w.at[1] - 0.5, w.at[1] - 1.6, positionLocal.z).mul(w.day)).mul(dim), 0))), set); floor.position.y = 0;
    if (w.gate !== undefined) { // the side of the gate, and the arena in the sun far behind it: a picture of our own building
      const T = sheet('assets/travertine.jpg', true), side = add(new THREE.PlaneGeometry(1.1, TALL).rotateY(Math.PI / 2), paint(lit(texture(T, uv().mul(vec2(0.6, 1.6))).rgb.mul(0.8), ax))); side.position.set(end, TALL / 2, -0.55);
      const lid = add(new THREE.PlaneGeometry(WIDE / 2 - end, 1.1).rotateX(Math.PI / 2), paint(vec4(0.004, 0.003, 0.003, 1))); lid.position.set((end + WIDE / 2) / 2, w.high, -0.55);
      const A = sheet('assets/ui/far.jpg', true), q = uv(), sun = texture(A, q).rgb, haze = vec3(1.0, 0.86, 0.66), back = add(new THREE.PlaneGeometry(6.4, 3.6), paint(vec4(mix(sun.mul(vec3(1.25, 1.02, 0.74)).mul(1.3), haze, smoothstep(0.6, 0.0, q.y.sub(0.38).abs()).mul(0.22).add(0.05)).mul(float(w.day ?? 3)).mul(dim), 1)), set); back.position.set(w.at[0] + (end + 0.9) * Math.cos(t) + 2.1, 1.72, w.at[1] - (end + 0.9) * Math.sin(t) - 5.4);
      const wood = paint(lit(vec3(0.09, 0.055, 0.035), az, {})), bars = []; for (let i = 0; i < 6; i++) bars.push([end + 0.15 + i * 0.25, w.high / 2, 0.042, w.high]); for (const y of [0.5, 1.72]) bars.push([(end + WIDE / 2) / 2, y, WIDE / 2 - end, 0.075]); for (const [x, y, a_, b_] of bars) add(new THREE.BoxGeometry(a_, b_, 0.05), wood).position.set(x, y, a_ > 1 ? -0.62 : -0.58); // the gate itself, of timber
    }
    // the glow of the open air that hangs round the gate, and smoke over the floor
    for (const [x, y, z, wide, tall, much, colour, slow] of w.haze ?? []) { const q = uv().sub(0.5).mul(2).toVar(), p = positionWorld, roll = p.x.mul(1.7).add(p.y.mul(2.3)).add(time.mul(0.05 * slow)).sin().add(p.x.mul(-2.9).add(p.y.mul(1.1)).add(p.z.mul(2)).add(time.mul(0.08 * slow)).sin()).mul(0.16).add(0.68), o = add(new THREE.PlaneGeometry(wide, tall), light(vec4(vec3(...colour).mul(much).mul(smoothstep(1, 0, q.length()).pow(1.6)).mul(slow ? roll : 1).mul(dim), 1)), set); o.position.set(x, y, z); o.renderOrder = 4; }
    // shafts of light: a few thin sheets, brighter where the light comes in, broken by slow drifts of dust
    const drift = (p, k) => p.x.mul(2.1).add(p.y.mul(1.3)).add(time.mul(0.10 * k)).sin().mul(p.y.mul(3.7).sub(p.x.mul(1.9)).add(time.mul(0.07 * k)).sin()).mul(0.5).add(0.5);
    for (const [x, y, z, wide, long, lean, much, colour] of w.shafts ?? []) { const q = uv(), m = light(vec4(vec3(...colour).mul(much).mul(smoothstep(0, 0.42, q.x).mul(smoothstep(1, 0.58, q.x))).mul(smoothstep(0, 0.7, q.y)).mul(smoothstep(1, 0.93, q.y)).mul(drift(positionWorld.xy.add(positionWorld.zz), 1).mul(0.55).add(0.45)).mul(dim), 1)), o = add(new THREE.PlaneGeometry(wide, long).translate(0, -long / 2, 0), m, set); o.position.set(x, y, z); o.rotation.z = lean * RAD; o.renderOrder = 5; }
    // dust in the air, brightest where a lamp is near
    if (w.dust) { const [x0, x1, y0, y1, z0, z1, many, size] = w.dust, h = (k) => hash(instanceIndex.add(k * 977)), m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), run = (k, speed) => h(k).add(time.mul(speed).mul(h(k + 7).add(0.3))).fract(); const X = run(1, 0.006), Y = run(2, 0.009), Z = h(3), p = vec3(mix(float(x0), float(x1), X).add(time.mul(0.3).add(h(4).mul(6.28)).sin().mul(0.05)), mix(float(y0), float(y1), Y), mix(float(z0), float(z1), Z));
      const big = h(5).pow(5).mul(1.5).add(0.5).mul(size); m.positionNode = p; m.scaleNode = big; const q = uv().sub(0.5).length(), near = h(6).pow(3).mul(time.mul(h(8).add(0.4)).add(h(9).mul(6.28)).sin().mul(0.3).add(0.7)); m.colorNode = vec4(vec3(...(w.motes ?? [1, 0.8, 0.55])).mul(smoothstep(0.5, 0.1, q)).mul(near).mul(X.mul(Math.PI).sin()).mul(Y.mul(Math.PI).sin()).mul(w.shine ?? 0.6).mul(dim), 1); m.mrtNode = mrt({ share: vec4(0) }); const o = new THREE.Sprite(m); o.count = many; o.frustumCulled = false; o.renderOrder = 6; set.add(o); }
    // something dark and out of focus close to the eye: shafts of spears that lean there
    for (const [x, y, z, wide, long, lean] of w.near ?? []) { const q = uv(), edge = smoothstep(0, 0.45, q.x).mul(smoothstep(1, 0.55, q.x)), m = paint(vec4(mix(vec3(0.004, 0.003, 0.002), vec3(0.09, 0.045, 0.018), smoothstep(0.42, 0.2, q.x)).mul(dim), edge.mul(smoothstep(0, 0.02, q.y))), { transparent: true, depthWrite: false }), o = add(new THREE.PlaneGeometry(wide, long), m, set); o.position.set(x, y, z); o.rotation.z = lean * RAD; o.renderOrder = 7; }
    set.userData = { g, ax, az, t }; return set;
  }
  const v = new THREE.Vector3(), corner = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const S = { sets, root, ready, 
    on(now, s) {
      shot = s; a = now.a; const o = now.to(0, 0); base = [o[0], now.floor, o[1]]; root.position.set(...base); root.rotation.y = a; const k = s.wall.kind; seen = sets[k] ??= build(s); root.clear(); root.add(seen); root.visible = true; const { ax, az, t } = seen.userData; ax.value.set(Math.cos(a + t), 0, -Math.sin(a + t)); az.value.set(Math.sin(a + t), 0, Math.cos(a + t)); root.updateMatrixWorld(true); document.documentElement.classList.add('painted');
      for (let i = 0; i < LAMPS; i++) { const l = s.lamps[i], p = place.array[i]; if (!l) { p.set(0, -99, 0, 1); glow.array[i].set(0, 0, 0, 0); continue; } const q = now.to(l[0], l[2]); p.set(q[0], now.floor + l[1], q[1], l[5]); glow.array[i].set(...l[4].map((c) => c * l[3] * (l[6] ?? 1)), 0); }
      const m = s.men[0], L = place.array[0], q = now.to(m[1], m[2]), high = s.aim ?? 1.1; eye.position.set(L.x, L.y, L.z); eye.lookAt(q[0], now.floor + high, q[1]); far.value = eye.position.distanceTo(v.set(q[0], now.floor + high, q[1])); eye.fov = 2 * Math.atan(1.35 / far.value) / RAD; eye.updateProjectionMatrix(); eye.updateMatrixWorld(); into.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); spread.value = s.wall.soft ?? 0.05;
    },
    off() { root.visible = false; document.documentElement.classList.remove('painted'); if (seen) ctx.redrawShadows?.(); seen = shot = null; },
    move(dt, clock) { beat.value = clock; S.words(); },
    // Only the men and the wall are drawn. Gives back what puts everything else in its place again
    alone(group, men, dark = 0) {
      if (!seen) return null; dim.value = 1 - dark; const gone = []; for (const o of scene.children) if (o !== root && o !== group && !o.isLight && o.visible && !(o.isObject3D && o.children.some((c) => c.isLight))) { o.visible = false; gone.push(o); }
      const bg = scene.background, env = scene.backgroundNode; scene.background = null; scene.backgroundNode = null;
      { const t = renderer.getRenderTarget(), M = renderer.getMRT(), tone = renderer.toneMapping, c = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); eye.layers.mask = camera.layers.mask; root.visible = false; renderer.setMRT(null); renderer.setRenderTarget(map); renderer.setClearColor(0xffffff, 1); renderer.toneMapping = THREE.NoToneMapping; scene.overrideMaterial = black; try { renderer.render(scene, eye); } finally { scene.overrideMaterial = null; root.visible = true; renderer.setRenderTarget(t); renderer.setMRT(M); renderer.setClearColor(c, al); renderer.toneMapping = tone; } }
      return () => { for (const o of gone) o.visible = true; scene.background = bg; scene.backgroundNode = env; };
    },
    // The words are painted on the wall: their layer (192 x 108 units) is laid on the piece shot.wall.words of it, seen as the camera sees it
    words() {
      if (!seen || !shot.wall.words) return; if (!layer?.isConnected || !layer.offsetParent) layer = [...document.querySelectorAll('.onwall')].findLast((o) => o.offsetParent) ?? null; const e = layer; if (!e) return; const [x0, x1, y0, y1] = shot.wall.words, u = Math.min(innerWidth / 1920, innerHeight / 1080), w = 1920 * u, h = 1080 * u, g = seen.userData.g; camera.updateMatrixWorld();
      const P = [[x0, y1], [x1, y1], [x0, y0], [x1, y0]].map(([x, y], i) => { const c = corner[i].set(x, y, 0).applyMatrix4(g.matrixWorld).project(camera); return [(c.x * 0.5 + 0.5) * innerWidth, (0.5 - c.y * 0.5) * innerHeight]; }), [A, B, C, D] = P;
      const dx1 = B[0] - D[0], dx2 = C[0] - D[0], sx = A[0] - B[0] + D[0] - C[0], dy1 = B[1] - D[1], dy2 = C[1] - D[1], sy = A[1] - B[1] + D[1] - C[1], det = dx1 * dy2 - dx2 * dy1, G = (sx * dy2 - dx2 * sy) / det, H = (dx1 * sy - sx * dy1) / det; // from the square to four corners
      const m = [(B[0] - A[0] + G * B[0]) / w, (B[1] - A[1] + G * B[1]) / w, 0, G / w, (C[0] - A[0] + H * C[0]) / h, (C[1] - A[1] + H * C[1]) / h, 0, H / h, 0, 0, 1, 0, A[0], A[1], 0, 1]; e.style.transform = `matrix3d(${m.map((q) => +q.toFixed(7)).join()})`;
    },
    dispose() { root.removeFromParent(); map.dispose(); for (const t of sheets.values()) t.dispose(); } };
  return S;
}
