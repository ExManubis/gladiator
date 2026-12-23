// Blood in the air, played and stopped. PAGE=tools/gore/air.html PORT=5253 W=1440 H=720 node tools/shot.js out "slash=g.film('slash', 'eye')"
// A strip of pictures 1/60 s apart, each a piece of a picture 1080 lines high, so a pixel here is a pixel on a screen of that height. ?rt: WebGPU in software. ?post: with the finishing steps of the game.
import * as THREE from 'three/webgpu';
import { exp2, positionWorld, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { SUNLIGHT, SKY, loadLight } from '../../src/lightgrid.js';
import { sunDirection } from '../../src/sun.js';
import { lightGrid, softLight, awningOn } from '../../src/materials.js';
import { getFile } from '../../src/assets.js';
import { arenaEnv } from '../../src/hero_env.js';
import { heroLight } from '../../src/hero_body.js';
import { makeHero } from '../../src/hero.js';
import { loadMoves, useMoves } from '../../src/hero_moves.js';
import { airBlood } from '../../src/gore_air.js';
import { makePicture } from '../../src/post.js';
const q = new URLSearchParams(location.search), r = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.has('webgl') }); r.setSize(innerWidth, innerHeight); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.36; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; document.body.append(r.domElement); await r.init();
const errors = []; r.backend.device?.addEventListener('uncapturederror', (e) => { errors.push(e.error.message); console.error('GPU', e.error.message.slice(0, 600)); });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.05, 2500), dir = new THREE.Vector3(...sunDirection()), sun = new THREE.DirectionalLight(new THREE.Color(...SUNLIGHT.colour), SUNLIGHT.power); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 60 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.006; scene.add(sun, sun.target); sun.position.copy(dir).multiplyScalar(25).add(sun.target.position.set(0, 0.9, 0)); awningOn.value = 0;
const half = new Uint16Array(await (await getFile('assets/sky.bin')).arrayBuffer()), base = new THREE.DataTexture(half, 128, 48, THREE.RGBAFormat, THREE.HalfFloatType), fine = await new THREE.TextureLoader().loadAsync('assets/sky.jpg'), sandy = await new THREE.TextureLoader().loadAsync('assets/grit.jpg'); for (const t of [base, fine]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; } sandy.wrapS = sandy.wrapT = THREE.RepeatWrapping; sandy.anisotropy = 8;
const d = positionWorld.normalize(), el = d.y.clamp(-1, 1).asin().mul(180 / Math.PI), at = vec2(d.z.atan(d.x).sub(Math.atan2(dir.z, dir.x)).div(2 * Math.PI).add(0.5), el.max(0.6).add(6).div(96)), skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false }); skyMat.colorNode = texture(base, at).rgb.mul(exp2(texture(fine, at).rgb.sub(0.5).mul(3))).mul((SKY.power * 1.15) / Math.PI).mul(smoothstep(-12, 0.5, el).mul(0.45).add(0.55)); const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), skyMat); sky.name = 'sky'; sky.frustumCulled = false;
const light = lightGrid(await loadLight('assets/light.bin')); heroLight(light, arenaEnv(r, sky, dir)); scene.add(sky);
const gm = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 }), gc = vec3(0.43, 0.352, 0.25).mul(texture(sandy, uv().mul(32)).r.mul(3.17)); gm.colorNode = gc; gm.emissiveNode = gc.mul(softLight(light, 0.3).light).div(Math.PI); const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), gm); ground.receiveShadow = true; scene.add(ground);
useMoves(await loadMoves()); const h = await makeHero(q.get('who') ?? 'retiarius', { n: 0 }), params = new URLSearchParams(q.has('post') ? '' : 'plain'), ctx = { THREE, scene, camera, renderer: r, light, sun, params }; scene.add(h.root); h.man.place(0, 0, Math.atan2(dir.x, dir.z) - 0.45, 0);
const F = h.man.yaw ?? Math.atan2(dir.x, dir.z) - 0.45, dark = q.has('against') ? Math.PI : 0; h.man.watch(Math.sin(F) * 4, 1.4, Math.cos(F) * 4); h.man.update(1 / 60); h.draw(0); scene.updateMatrixWorld(true);
const landed = [], air = airBlood(ctx, { land: (...v) => landed.push(v), hit: (...v) => landed.push(['hit', ...v]) });
// a place on him: right (his left is +), up from the ground, forward, metres in his own frame
const place = (x, y, z) => [Math.cos(F) * x + Math.sin(F) * z, y, -Math.sin(F) * x + Math.cos(F) * z];
const picture = q.has('post') ? makePicture({ scene, camera, renderer: r, params, balance: vec3(1), light }) : null, rt = q.has('rt') ? new THREE.RenderTarget(innerWidth, innerHeight, { type: THREE.UnsignedByteType }) : null;
const sheet = document.createElement('canvas'); sheet.style.cssText = 'position:fixed;left:0;top:0'; const pen = sheet.getContext('2d');
// ---- the cases. Each is seen by the striker who stands before him. first: seconds that pass before the first picture
const CASES = {
  slash: { look: [-0.15, 1.15, 0.25], first: 0.004, go() { air.fling(place(-0.04, 1.16, 0.2), place(-0.93, 0.2, 0.1), 9, 0.9, 0.35, { cut: 'slash', axis: place(0.1, -0.1, -1), len: 0.2 }); } },
  deep: { look: [-0.15, 1.15, 0.25], first: 0.02, go() { air.fling(place(-0.04, 1.16, 0.2), place(-0.93, 0.2, 0.1), 10, 1.8, 0.35, { cut: 'slash', axis: place(0.1, -0.1, -1), len: 0.24 }); } },
  graze: { look: [0, 1.15, 0.2], first: 0.004, go() { air.fling(place(0.02, 1.2, 0.2), place(-0.9, 0.3, 0.1), 7, 0.12, 0.35, { cut: 'slash', axis: place(0.1, -0.1, -1), len: 0.1 }); } },
  thrust: { look: [0, 1.05, 0.25], first: 0.03, go() { air.fling(place(0.05, 1.1, 0.17), place(0, 0, -1), 5, 0.14, 0.35, { cut: 'thrust', axis: place(0.1, -0.1, -1) }); } },
  cast: { look: [0.25, 1.35, 0.75], first: 0.02, go() { air.cast(place(-0.1, 1.45, 0.75), place(1, 0.1, 0), 9, 0.2, place(0, 0, -1)); } },
  artery: { look: [0.15, 0.55, 0.4], first: 0.05, step: 1 / 30, go() { air.spurt(place(0.13, 0.68, 0.27), place(0.45, 0.5, 0.8), 1.4, 0.7); } },
  fall: { look: [0.2, 0.7, 0.3], first: 0.02, step: 1 / 30, go() { for (let i = 0; i < 6; i++) air.fall(...place(0.1 + i * 0.05, 1.1 - i * 0.03, 0.3), 0, 0, 0, 0.03 + 0.008 * i); } },
};
const VIEWS = { eye: [0.1, 1.62, 1.6, 74], near: [0.1, 1.62, 1.35, 84], eye2: [-0.1, 1.6, 1.4, 84], side: [-1.4, 1.3, 0.6, 60], close: [-0.2, 1.3, 1.2, 30], macro: [-0.35, 1.3, 1.0, 16], back: [-0.5, 1.5, -1.6, 74] };
const draw = async () => { if (picture) { await new Promise(requestAnimationFrame); return picture.draw(); } // the first pass is drawn only once in each picture of the browser
  r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(null); };
const shoot = async (v, look, w, hh, lines) => { const e = VIEWS[v]; camera.fov = e[3]; camera.aspect = 16 / 9; camera.position.set(...place(e[0], e[1], e[2])); camera.lookAt(...place(...look)); const W = (lines * 16) / 9; camera.setViewOffset(W, lines, (W - w) / 2, (lines - hh) / 2, w, hh); camera.updateMatrixWorld(); await draw(); };
const g = (window.colosseum = { THREE, r, renderer: r, scene, camera, h, air, light, errors, place, landed, CASES, VIEWS, shoot, settle() {}, adapt() {}, async render() {},
  // milliseconds of a software picture with and without the drops of one deep slash, taken in turn, the middle of n; and the draws of each
  async cost(n = 9) { const gl = r.backend.gl, c = CASES.deep, T = [[], []], D = []; air.clear(); await shoot('eye2', c.look, innerWidth, innerHeight, 1080); c.go(); air.tick(0.05); r.info.autoReset = false; for (let i = 0; i < n * 2; i++) { air.mesh.visible = !(i & 1); r.info.reset(); const s = performance.now(); await draw(); gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); T[i & 1].push(performance.now() - s); D[i & 1] = r.info.render.drawCalls; } r.info.autoReset = true; air.mesh.visible = true; const mid = (v) => v.sort((p, q) => p - q)[n >> 1].toFixed(1); console.warn(`software picture ${mid(T[0])} ms with ${air.alive} drops, ${mid(T[1])} without, draws ${D[0]} and ${D[1]}`); },
  async film(name, view = 'eye', cols = 4, rows = 2, o = {}) {
    const c = { ...CASES[name], ...o }, w = Math.floor(innerWidth / cols), hh = Math.floor(innerHeight / rows), lines = o.lines ?? 1080; sheet.width = innerWidth; sheet.height = innerHeight; document.body.append(sheet); r.setSize(w, hh); air.clear(); await shoot(view, c.look, w, hh, lines); c.go(); const step = c.step ?? 1 / 60; let t = 0;
    for (let i = 0; i < cols * rows; i++) { const dt = i ? step : c.first; air.tick(dt); t += dt; await shoot(view, c.look, w, hh, lines); pen.drawImage(r.domElement, (i % cols) * w, Math.floor(i / cols) * hh); pen.fillStyle = '#fff'; pen.font = '12px sans-serif'; pen.fillText(`${(t * 1000).toFixed(0)} ms  ${air.alive}`, (i % cols) * w + 6, Math.floor(i / cols) * hh + 14); }
  } });
document.body.classList.add('ready');
