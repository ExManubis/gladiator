// Men who hold the things of the ending, on empty sand in the light of the arena. Pictures: tools/ending/things.mjs
import * as THREE from 'three/webgpu';
import { mx_fractal_noise_float, mx_noise_float, positionWorld, vec3, float, bumpMap } from 'three/tsl';
import { lightGrid } from '../../src/softlight.js';
import { awningOn } from '../../src/materials.js';
import { addLight } from '../../src/light.js';
import { loadLight } from '../../src/lightgrid.js';
import { loadMoves, useMoves } from '../../src/hero_moves.js';
import { makeHero } from '../../src/hero.js';
import { heroLight } from '../../src/hero_body.js';
import { arenaEnv } from '../../src/hero_env.js';
import { sunDirection } from '../../src/sun.js';
import { staffGear } from '../../src/arena_cast.js';
import { makePalms } from '../../src/ending/things.js';

const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: !q.has('webgpu') }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.045, 2500), ctx = { THREE, scene, camera, renderer, light: lightGrid(await loadLight('assets/light.bin')), mats: {}, params: q, updates: [], picks: [], awningOn, toggles: {}, stage: true }; await addLight(ctx); useMoves(await loadMoves()); heroLight(Object.assign(Object.create(ctx.light), { yard: true, men: true }), arenaEnv(renderer, scene.getObjectByName('sky'), new THREE.Vector3(...sunDirection())));
{ const m = new THREE.MeshStandardNodeMaterial({ roughness: 1 }), p = positionWorld, n = mx_fractal_noise_float(p.mul(1.3), 3).mul(0.5).add(mx_noise_float(p.mul(60)).mul(0.25)); m.colorNode = vec3(0.56, 0.44, 0.29).mul(n.mul(0.3).add(0.95)); m.normalNode = bumpMap(mx_fractal_noise_float(p.mul(4), 3).mul(0.02).add(mx_noise_float(p.mul(45)).mul(0.003)), float(1)); ctx.addSoftLight(m, m.colorNode); const g = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), m); g.receiveShadow = true; scene.add(g); }
const views = { of: [],
  // from: metres, degrees round him from his front to his left, height; to: height, and sideways (his left)
  look(i, [far, deg, high, to, side = 0], fov = 46) { const m = views.of[i].man, a = m.yaw + deg * Math.PI / 180, x = m.x + Math.cos(m.yaw) * side, z = m.z - Math.sin(m.yaw) * side; camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x + Math.sin(a) * far, high, z + Math.cos(a) * far); camera.lookAt(x, to, z); camera.updateMatrixWorld(); },
  // the hand that holds it, from so many metres
  hand(i, [s, far, deg, up = 0.1, lift = 0], fov = 46) { const a = views.of[i], m = a.man, y = m.yaw + deg * Math.PI / 180, h = a.fists[s].hand.localToWorld(a.fists[s].palm.clone()); camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(h.x + Math.sin(y) * far, h.y + up, h.z + Math.cos(y) * far); camera.lookAt(h.x, h.y + lift, h.z); camera.updateMatrixWorld(); } };
if (q.has('arena')) { // the real games of src/arena.js on this sand, to see that they carry the same things
  const { addArena } = await import('../../src/arena.js'); ctx.mats = null; await addArena(ctx); let t = 0; const A = ctx.arena, g = (window.things = { THREE, ctx, scene, camera, renderer, actors: A.actors, T: ctx.things, go(s) { for (let n = Math.round(s * 30); n > 0; n--) { t += 1 / 30; for (const u of ctx.updates) u(1 / 30, t); } }, look: (...a) => views.look(...a), hand: (...a) => views.hand(...a), async shot(e = 0.36) { renderer.toneMappingExposure = e; await ctx.draw(); return renderer.domElement.toDataURL('image/jpeg', 0.92); } }); views.of = A.actors; g.go(1); document.body.classList.add('ready'); await new Promise(() => {}); }
const actors = [], X0 = -14, add = async (kind, i, o = {}) => { const a = await makeHero(kind, { n: o.n ?? 0, kit: kind, gear: o.gear }), g = new THREE.Group(); g.add(a.root); scene.add(g); ctx.markDynamic(g); const m = a.man; m.x = X0; m.z = -8 + i * 2; m.y = 0; m.yaw = m.wantYaw = o.yaw ?? -Math.PI / 2; m.shown = true; m.modeR = o.r ?? 1; m.modeL = o.l ?? 1; m.setBase(o.base ?? 'lower', 0); actors.push(a); return a; };
const who = (q.get('who') ?? 'murmillo,retiarius,attendant').split(','), start = { murmillo: { l: 0 }, thraex: { l: 1 }, retiarius: { l: 0 }, attendant: { gear: staffGear(0.6, 0.3), base: 'palm', l: 0 } }; for (let i = 0; i < who.length; i++) await add(who[i], i, start[who[i]]);
views.of = actors; const T = makePalms(ctx), bout = { fighters: actors.slice(0, 2).map((a) => ({ man: a.man })), hands: null, bier: null, loser: 1 }; let clock = 0;
const g = (window.things = { THREE, ctx, scene, camera, renderer, actors, bout, T, error: null,
  go(s) { for (let n = Math.round(s * 60); n > 0; n--) { clock += 1 / 60; for (const a of actors) if (!a.fixed) a.man.update(1 / 60); for (const a of actors) { a.level(1); a.draw(clock); } T.draw(actors, 1 / 60, bout); } },
  look: (...x) => views.look(...x), hand: (...x) => views.hand(...x),
  eye(i, down = -0.12, side = 0) { const m = actors[i].man, h = m.head, y = m.yaw; actors[i].inside(true); actors[i].b.hair.visible = false; actors[i].b.B.head.scale.setScalar(0.01); camera.fov = 78; camera.updateProjectionMatrix(); camera.position.set(h[0] + Math.sin(y) * 0.1, h[1] - 0.01, h[2] + Math.cos(y) * 0.1); camera.rotation.order = 'YXZ'; camera.rotation.set(down, y + Math.PI + side, 0); camera.updateMatrixWorld(); },
  async shot(e = 0.36) { renderer.toneMappingExposure = e; await ctx.draw(); return renderer.domElement.toDataURL('image/jpeg', 0.92); } }); g.go(0.5); if (q.has('webgpu')) for (const l of Object.values(T.pool)) l[0].visible = true; /* for tools/wgsl.js */ await g.shot(); document.body.classList.add('ready');
