import { LIFT, REST } from '../../src/intro/beam.js';
// The men of the way in with their real figures, in a plain passage: loads in seconds. Pictures: tools/intro/men_film.mjs.  ?me=murmillo&foe=thraex&from=dark
// props.js and helm.js are used when they are there.
import * as THREE from 'three/webgpu';
import { mx_noise_float, positionWorld, vec3 } from 'three/tsl';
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
import { cast, PLACES } from '../../src/arena_cast.js';
import { setSeed } from '../../src/arena_man.js';
import { loadPicture } from '../../src/assets.js';
import { makeMen } from '../../src/intro/men.js';
import { run, floor } from './men_run.js';

const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: true }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.getElementById('view').append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 2500); camera.rotation.order = 'YXZ';
const ctx = { THREE, scene, camera, renderer, light: lightGrid(await loadLight('assets/light.bin')), mats: {}, params: q, load(n, srgb) { const t = loadPicture(`assets/${n}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, updates: [], picks: [], awningOn, toggles: {}, stage: true };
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
const leaves = []; { // passage, ramp, vault and leaves, only to stand in and to measure by
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, side: THREE.DoubleSide }), p = positionWorld; m.colorNode = vec3(0.42, 0.35, 0.27).mul(mx_noise_float(p.mul(3)).mul(0.25).add(mx_noise_float(p.mul(25)).mul(0.12)).add(0.9)); ctx.addSoftLight(m, m.colorNode); const wood = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide }); wood.colorNode = vec3(0.16, 0.1, 0.06).mul(mx_noise_float(p.mul(vec3(9, 1, 9))).mul(0.4).add(1)); ctx.addSoftLight(wood, wood.colorNode);
  const box = (w, h, d, x, y, z, a = m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), a); o.position.set(x, y, z); o.receiveShadow = true; scene.add(o); return o; }; for (let x = 38; x < 61; x += 0.5) box(0.505, 0.2, 5, x, floor(x) - 0.1, 0); for (const s of [-1, 1]) { box(10, 3, 0.2, 55.5, 1.7, s * 2.05); box(3.1, 3, 0.2, 45.4, 1.2, s * 2.12); } box(10, 0.2, 4.2, 55.5, 2.95, 0); box(0.2, 3, 4.2, 60.5, 1.7, 0);
  for (const s of [-1, 1]) { const g = new THREE.Group(), o = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3, 1.96), wood); o.position.set(0, 1.2, -0.98 * s); g.add(o); g.position.set(44.37, 0, 1.98 * s); scene.add(g); leaves.push([g, s]); }
}
const actors = [], bare = {}, count = {}, me = q.get('me') ?? 'murmillo', foe = q.get('foe') ?? 'thraex', want = { [me]: 1, [foe]: me === foe ? 2 : 1, referee: 2, attendant: 3 }; setSeed(7);
const make = async (kind, o = {}) => { const n = (count[kind] = (count[kind] ?? 0) + 1) - 1; if (n < (want[kind] ?? 0) && !(kind === 'referee' && n === 0)) { const a = await makeHero(kind, { n, gear: o.gear, kit: kind }), g = new THREE.Group(); a.root.visible = false; g.add(a.root); scene.add(g); ctx.markDynamic(g); actors.push(a); bare[kind] = a.man; return a.man; }
  const like = bare[kind] ?? bare.attendant ?? Object.values(bare)[0]; if (!like) { const a = await makeHero(kind, { n, kit: kind }); bare[kind] = a.man; return a.man; } const F = like.body.J, J = Array.from({ length: F.length / 3 }, (_, i) => [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]]); return new HeroMan(kind, J, typeof o.gear === 'function' ? o.gear(J) : like.gear); };
const people = await cast(make, 0), games = new Games({ ...people, places: PLACES, holes: [] }); games.begin(); games.on = () => {}; const of = (k, n = 0) => actors.filter((a) => a.man.kind === k)[n]; const A = of(me), B = of(foe, me === foe ? 1 : 0);
ctx.arena = { games, actors, sand: 0 }; const part = async (file, name) => { try { return await (await import(file))[name](ctx); } catch (e) { console.info('without', file, e.message); return null; } }; ctx.intro = { parts: { men: makeMen(ctx), props: await part('../../src/intro/props.js', 'makeProps'), helm: q.has('nohelm') ? null : await part('../../src/intro/helm.js', 'makeHelm') } }; await ctx.intro.parts.props?.ready;
const others = [ctx.intro.parts.props, ctx.intro.parts.helm].filter(Boolean), men = ctx.intro.parts.men, both = { begin(S) { S.hero = A; S.foeHero = B; for (const p of others) p.begin(S); ctx.intro.parts.props?.bar?.(S.short ? 1 : 0); men.begin(S); }, beat(n, S) { men.beat(n, S); for (const p of others) p.beat(n, S); }, update(dt, S) { if (S.beat === 'call' && !S.short) ctx.intro.parts.props?.bar?.(Math.min(1,Math.max(0,(S.t-LIFT)/(REST-LIFT))));
    men.update(dt, S); for (const p of others) p.update(dt, S); } };
let r = null, S = null, clock = 0, cam = null; const pov = () => { const m = A.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw); camera.position.set(m.head[0] + s * 0.09, m.head[1] + 0.08, m.head[2] + c * 0.09); camera.rotation.set(cam?.pitch ?? -0.08, m.yaw + Math.PI + (cam?.yaw ?? 0), 0); camera.fov = 72; };
const place = () => { if (!cam || cam.pov) pov(); else { camera.fov = cam.fov ?? 45; camera.position.set(...cam.at); camera.lookAt(...cam.to); } camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
window.stage = { ctx, actors, men, games, leaves, get S() { return S; }, begin(from) { S = {}; clock = 0; men.end(); for (const p of others) p.end(); r = run({ games, me: A.man, foe: B.man, men: both, S, from }); },
  go(dt) { clock += dt; r.step(dt); }, look(c) { cam = c; }, tell: () => `${S.beat} ${S.t.toFixed(2)}`,
  async draw(exposure = 1.6) { place(); const c = camera.position; for (const [g, s] of leaves) g.rotation.y = -s * (S.gate ?? 0) * Math.PI / 2; for (const a of actors) { const on = a.man.shown || !!a.man.carried; if (a.on !== on) { a.on = on; a.show(on); } if (!on) continue; a.level(Math.hypot(a.man.x - c.x, a.man.y - c.y, a.man.z - c.z)); a.draw(clock); } men.update(0, S); /* as in the page: after the figures are laid out */ A.root.parent.visible = !!cam && !cam.pov; place(); renderer.toneMappingExposure = exposure; for (const u of ctx.updates) u(0.0001, clock); place(); return ctx.draw ? ctx.draw() : renderer.renderAsync(scene, camera); } };
document.getElementById('step').textContent = ''; document.body.classList.add('ready');
