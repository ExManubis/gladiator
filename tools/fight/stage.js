// The fight with the real figures on an empty floor, without the building: loads in seconds instead of minutes. Same code as the page: src/fight/play.js.
// In a browser: /tools/fight/stage.html?webgl   For pictures: tools/fight/film.mjs   ?also=secutor,retiarius loads the second pair with figures, ?all also brings the pairs that come later (hoplomachus, provocatores), ?plain leaves the finishing steps out, ?school shows the yard of the school   ?staff gives both referees and the three attendants figures   ?tidy empties the arrays that the graphics card has, as the page does
import * as THREE from 'three/webgpu';
import { mx_fractal_noise_float, mx_noise_float, positionWorld, vec3, float, bumpMap } from 'three/tsl';
import { lightGrid } from '../../src/softlight.js';
import { awningOn } from '../../src/materials.js';
import { addLight } from '../../src/light.js';
import { loadLight } from '../../src/lightgrid.js';
import { loadMoves, useMoves, HeroMan } from '../../src/hero_moves.js';
import { makeHero } from '../../src/hero.js';
import { heroLight } from '../../src/hero_body.js';
import { arenaEnv } from '../../src/hero_env.js';
import { sunDirection } from '../../src/sun.js';
import { Games } from '../../src/arena_fight.js';
import { cast, HOLES, PLACES } from '../../src/arena_cast.js';
import { setSeed } from '../../src/arena_man.js';
import { addFight } from '../../src/fight/play.js';

const q = new URLSearchParams(location.search), say = (t) => { document.getElementById('step').textContent = t; }, t0 = performance.now();
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.has('webgl') }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.getElementById('view').append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 2500); camera.rotation.order = 'YXZ'; addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
const ctx = { THREE, scene, camera, renderer, light: lightGrid(await loadLight('assets/light.bin')), mats: {}, params: q, updates: [], picks: [], awningOn, toggles: {}, stage: true };
// Studio's joint camera reads the same actor transforms without baking reflections.
if (q.has('joints')) {
  ctx.markDynamic = () => {};
  ctx.addSoftLight = material => material;
  ctx.draw = () => {};
  renderer.domElement.hidden = true;
} else {
  await addLight(ctx);
  heroLight(ctx.light, arenaEnv(renderer, scene.getObjectByName('sky'), new THREE.Vector3(...sunDirection())));
}
useMoves(await loadMoves());
{ // sand and a wall, only so that there is a floor and a horizon
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1 }), p = positionWorld, n = mx_fractal_noise_float(p.mul(1.3), 3).mul(0.5).add(mx_noise_float(p.mul(60)).mul(0.25)); m.colorNode = vec3(0.56, 0.44, 0.29).mul(n.mul(0.3).add(0.95)); m.normalNode = bumpMap(mx_fractal_noise_float(p.mul(4), 3).mul(0.02).add(mx_noise_float(p.mul(45)).mul(0.003)), float(1)); ctx.addSoftLight(m, m.colorNode); const g = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), m); g.receiveShadow = true; g.name = 'school floor'; scene.add(g);
  const w = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); w.colorNode = mx_noise_float(p.mul(vec3(3, 1.6, 3))).mul(0.5).add(0.5).mul(vec3(0.5, 0.4, 0.3)).mul(positionWorld.y.div(5).floor().mul(0.12).add(0.75)); const pts = []; for (let i = 0; i <= 80; i++) { const a = (i / 80) * Math.PI * 2; pts.push([Math.cos(a) * 42, Math.sin(a) * 25]); } const v = [], idx = []; pts.forEach(([x, z], i) => { v.push(x, 0, z, x * 1.0, 4, z, x * 1.7, 24, z * 1.9); if (i < 80) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); } }); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); b.setIndex(idx); b.computeVertexNormals(); const wall = new THREE.Mesh(b, w); wall.name = 'stage'; scene.add(wall);
}
// ---- the people: figures for the pair of place 0 and its referee, bones only for the rest
const actors = [], bare = {}, count = {}, staff = q.has('staff'), wanted = ['thraex', 'murmillo', 'referee', ...(staff ? ['attendant'] : []), ...(q.get('also')?.split(',') ?? [])]; setSeed(+(q.get('seed') ?? 7));
const make = async (kind, o = {}) => { const n = (count[kind] = (count[kind] ?? 0) + 1) - 1; if (wanted.includes(kind) && (!n || (staff && /referee|attendant/.test(kind)) || (n === 1 && kind === 'murmillo' && wanted.includes('hoplomachus')))) { say(`Dressing the ${kind}`); const a = await makeHero(kind, { n, gear: o.gear, kit: kind }), g = new THREE.Group(); a.root.visible = false; g.add(a.root); scene.add(g); ctx.markDynamic(g); actors.push(a); bare[kind] = a.man; return a.man; }
  const like = bare[kind] ?? bare.murmillo ?? bare.thraex, F = like.body.J, J = Array.from({ length: F.length / 3 }, (_, i) => [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]]); return new HeroMan(kind, J, typeof o.gear === 'function' ? o.gear(J) : like.gear); };
const men = await cast(make, q.has('all') ? 0 : 1), games = new Games({ ...men, places: PLACES, holes: HOLES.map((h) => ({ ...h })) }); games.begin(); games.on = () => {}; for (let i = 0; i < 60; i++) games.update(1 / 60, 0, 0, false);
let clock = 0; const draw = () => { const c = camera.position; for (const a of actors) { const m = a.man, on = m.shown || !!m.carried; if (a.on !== on) { a.on = on; a.show(on); } if (!on) continue; a.level(Math.hypot(m.x - c.x, m.y - c.y, m.z - c.z)); a.draw(clock); } };
const step = (dt) => { if (ctx.fight?.paused) return; dt *= ctx.fight?.slow ?? 1; clock += dt; let n = Math.max(1, Math.ceil(dt / 0.021)); const h = dt / n; for (; n > 0; n--) games.update(h, 0, 0, false); };
ctx.arena = { games, actors, sand: 0, draw, show() {} }; ctx.updates.push((dt) => { if (dt > 0) step(dt); draw(); });
if (q.has('school')) { ctx.school = { place: await (await import('../../src/school/place.js')).makePlace(ctx) }; ctx.school.place.show(true); } // the yard of the school in place of the bare wall
await addFight(ctx); if (q.has('school')) (await import('../../src/school/school.js')).addSchool(ctx); const EXPOSURE = +(q.get('exposure') ?? 0.36);
const walkEye = { pos: [0, 1.7, 8], yaw: 0, pitch: -0.1 };
// side: the camera of an onlooker, beside the pair
let side = null; const stand = () => { if (side) side(); else if (ctx.view) ctx.view(); else { camera.position.set(...walkEye.pos); camera.rotation.set(walkEye.pitch, walkEye.yaw, 0); camera.updateMatrixWorld(); } };
const g = (window.colosseum = { THREE, ctx, scene, camera, renderer, games, actors, fight: ctx.fight, settle() {}, adapt() {}, toggle() {},
  tick(dt) { for (const u of ctx.updates) u(dt, clock); stand(); },
  async render() { stand(); renderer.toneMappingExposure = EXPOSURE; return ctx.draw(); },
  onlooker(on, { turn = 0, near = 3.4, high = 1.35, fov = 46 } = {}) { for (const a of actors) if (a.man.kind === 'referee' || !games.pairs[0].men?.includes(a.man)) a.root.parent.visible = !on; if (!on) { side = null; ctx.fight.outside?.(false); return; } ctx.fight.outside?.(true); side = () => { const [a, b] = games.pairs[0].men, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = Math.atan2(b.x - a.x, b.z - a.z) - (Math.PI / 2) * (games.pairs[0].side ?? 1) + turn; camera.fov = fov; camera.near = 0.08; camera.updateProjectionMatrix(); camera.position.set(x + Math.sin(y) * near, high, z + Math.cos(y) * near); camera.lookAt(x, 0.95, z); camera.updateMatrixWorld(); }; } });
if (q.has('tidy')) { const was = actors.map((a) => a.root.visible); for (const a of actors) { a.level(0); a.root.visible = true; } renderer.render(scene, camera); renderer.render(scene, camera); actors.forEach((a, i) => { a.root.visible = was[i]; }); /* only what was drawn is on the card */ console.log('tidied', Math.round((await import('../../src/tidy.js')).tidy(renderer, scene, actors) / 1e6), 'MB'); }
say(''); document.getElementById('intro').hidden = false; document.body.classList.add('ready'); console.log('stage ready', Math.round(performance.now() - t0));
if (!q.has('still')) { let last = 0; renderer.setAnimationLoop((t) => { const dt = Math.min(0.1, (t - last) / 1000) || 0; last = t; g.tick(dt); g.render(); }); }
