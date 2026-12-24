import * as kit from './ui/kit.js'; // first: its keys must be heard before those of the walk and of the fight
import './ui/fonts.js';
import * as loading from './ui/loading.js';
import { makeTitle, walkMenu, walkHint } from './ui/title.js';
import * as THREE from 'three/webgpu';
import { build, LAMPS } from './building.js';
import { geometry, pieces, collision } from './mesh.js';
import { makeMaterials, lightGrid, evidence, awningOn } from './materials.js';
import { Player, EYE } from './player.js';
import { addLight } from './light.js';
import { FEATURES } from './features.js';
import { loadLight } from './lightgrid.js';
import { makeEye } from './exposure.js';
import { CENTRE, point, locate, radius, ARENA } from './plan.js';
import { D, BOX_Y, LEVEL } from './seating.js';
import { PARTS, PART, GRADE_NAME, L1, FACADE, HYPO, ARENA_Y } from './spec.js';
import { tidy } from './tidy.js';
import { loadPicture, letArchivesGo, prefetch, progress, sendWith, sent } from './assets.js';
import { beLean, dropShapes, lean, letRest, sender, smallShapes } from './lean.js';
import * as guard from './touch/guard.js';
import { addTouch, fingers, touch } from './touch/index.js';
import { pacer, timings } from './pace.js';
import { params, state, tell, limits, watch, done, visible, fallBack } from './safety.js';

const $ = (id) => document.getElementById(id), V = (...a) => new THREE.Vector3(...a), rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));
loading.show();
const say = (t, f) => { $('step').textContent = t; $('bar').style.width = `${f * 100}%`; say.at = f; guard.at(t); return rest(30); };
let shownAt = 0; progress.change = () => { const now = performance.now(); if (now - shownAt < 150) return; shownAt = now; $('size').textContent = `${Math.round(progress.bytes / 1e6)}${progress.total ? ` of ${Math.round(progress.total / 1e6)}` : ''} MB loaded`; };
const still = params.has('still');

// ---- renderer
await guard.check(); // did the system end the last visit? Then nothing starts before a tap
prefetch(); // the files come in while the building is worked out
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl'), powerPreference: 'high-performance', requiredLimits: await limits() });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.45; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
$('view').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.08, 2500); camera.rotation.order = 'YXZ';
addEventListener('resize', () => { if (!innerWidth || !innerHeight) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

let light, eye, player, bvhPart, bvh, awning, lights = [], mode = 'menu', yaw = 0, pitch = 0, inspect = 0;
const keys = new Set(), missing = [], offscreen = params.has('rt') ? new THREE.RenderTarget(innerWidth, innerHeight) : null; // ?rt draws into a texture, for tests on machines that cannot show WebGPU

let target = offscreen;
const NAMES = { addFacadeDetail: 'the carved capitals', addStatues: 'the statues', addAwning: 'the awning', addInterior: 'the inner finish', addCity: 'the city', addArena: 'the games', addSound: 'the sound', addCrowd: 'the audience' };
async function start() {
  await say('Loading Rome…', 0.05);
  const world = build();
  await say('Loading Rome…', 0.2);
  const pictures = {}, load = (n, srgb) => (pictures[n + !!srgb] ??= (() => { const t = loadPicture(`assets/${n}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; })());
  const [bytes] = await Promise.all([loadLight('assets/light.bin'), renderer.init()]); watch(renderer); beLean(renderer, fingers); sendWith(sender(renderer));
  guard.about(() => `${Math.round(progress.bytes / 1e6)} MB loaded, ${sent.pictures} pictures sent, ${(renderer.info.memory.total / 1e9).toFixed(1)} GB on the graphics card, ${Math.round((start.ctx?.sound?.bytes?.() ?? 0) / 1e6)} MB of sound, ${lean.resting} pictures at rest, ${state.webgpu ? 'WebGPU' : 'WebGL 2'}, ${innerWidth} x ${innerHeight}.`);
  light = lightGrid(bytes); const mats = makeMaterials(load, light);
  const stone = [], add = async (b, parent) => { for (const [k, g] of Object.entries(b.groups)) { if (k.startsWith('solid:')) continue; for (const q of pieces(geometry(g))) { const m = new THREE.Mesh(q, mats[k]); m.name = k; m.castShadow = !['numeral', 'water', 'earth', 'flame'].includes(k); m.receiveShadow = true; m.matrixAutoUpdate = false; parent.add(m); stone.push(m); } await rest(); } };
  await add(world.main, scene); awning = new THREE.Group(); await add(world.awning, awning); scene.add(awning);
  const ctx = { THREE, scene, camera, renderer, mats, load, world, bytes, light, evidence, awningOn, awning, params, LAMPS, updates: [], picks: [], toggles: {} }; start.ctx = ctx;
  ctx.setCap = (v) => { if (!params.has('fps')) pace.most = v; }; // most pictures a second, 0 for no limit; the address (?fps=) goes before the settings
  ctx.setFov = (v) => { const w = v - 6; ctx.fov = w; if (ctx.view) return; /* in a fight view.js sets it */ camera.fov = w; camera.updateProjectionMatrix(); }; // the one setting for both, degrees from top to bottom; buildings bend at the edges sooner than men do, so the walk is a little narrower
  await say('Loading Rome…', 0.27);
  const c = collision(world.main); bvh = c.bvh; bvhPart = c.part; player = new Player(bvh); world.main = null; // the plain lists are large and no longer needed

  await say('Loading Rome…', 0.32);
  ctx.bvh = bvh; ctx.ground = c; ctx.player = player; await addLight(ctx); start.sun = ctx.sun; eye = makeEye(ctx);
  // Direct wick light is warmer than the diffuse bounce from stone.
  for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(new THREE.Color(1,.49,.205), 0, 5, 2); scene.add(l); lights.push(l); }
  makeTitle(api); // unseen until the end; before the fight, which looks for its button
  let n = 0; for (const [label, path, fn] of FEATURES) { // a part that fails is left out, the rest still opens
    await say(label, 0.36 + 0.3 * (n++ / FEATURES.length)); if (params.get('without')?.split(',').includes(fn)) continue;
    try { if (params.get('break') === fn) throw new Error('left out for a test'); await (await import(path))[fn](ctx); } catch (e) { console.error(`${label}:`, e); missing.push(NAMES[fn] ?? label.toLowerCase()); }
  }
  await say('Preparing the scene…', 0.68); await Promise.race([Promise.all(Object.values(pictures).map((t) => t.ready)), rest(60000)]);
  smallShapes(scene); go(0); await warm(ctx); start.freed = tidy(renderer, scene, ctx.arena?.actors); if (state.failed && state.webgpu && !params.has('stay')) return; // the page is loading again
  dropShapes(renderer, stone); if (lean.on) { light.slim(() => loadLight('assets/light.bin')); letRest(renderer); } if (lean.phone) letArchivesGo(); await say('Ready', 1); await menus(ctx); state.ready = true; document.body.classList.add('ready');
  if (missing.length) tell(`Couldn’t load the following items — ${missing.join(', ')}.`, 12);
  addTouch(ctx, { keys, on: () => mode === 'walk', turn: (x, y) => { yaw -= x; pitch = Math.max(-1.5, Math.min(1.5, pitch - y)); } });
  // For the text after a sudden end: the part of the game and how long it has lasted
  let part = '', since = 0; const where = () => { const f = ctx.fight; return f?.mode && f.mode !== 'off' && f.mode !== 'menu' ? (ctx.intro?.on ? `the entrance (${ctx.intro.beat})` : f.mode === 'bout' ? 'the fight' : `the fight (${f.mode})`) : mode === 'walk' ? 'the walk' : 'the menus'; };
  const note = () => { if (document.hidden) return; const p = where(); if (p !== part) { part = p; since = performance.now(); } guard.at(`${p}, ${Math.round((performance.now() - since) / 1000)} s`); }; note(); setInterval(note, 1000);
  if (!still) renderer.setAnimationLoop(frame);
}

// The screens, when everything stands. Without the slow camera behind them they still work.
async function menus(ctx) {
  if (!still) kit.applyPrefs(); // tools compare pictures at the old angle of 72 degrees
  try { if (!still) await (await import('./ui/stage.js')).addStage(ctx); } catch (e) { console.error('The camera behind the screens:', e); }
  title(); loading.done(); if (still) $('loading').hidden = true;
}
// Everything is compiled and sent to the graphics card once before the visitor sees it, so that nothing stops the walk later.
async function warm(ctx) {
  // One after the other, because two at once would mix up their settings. For what arrives later: await ctx.warm?.(mesh) before it is shown.
  let line = Promise.resolve(); if (ctx.compile && !params.has('nowarm')) ctx.warm = (o, tell) => (line = line.then(() => ctx.compile(o, tell)).catch((e) => console.warn('Not prepared:', e.message)));
  await ctx.warm?.(scene, (e) => { $('step').textContent = `Preparing the surfaces, ${e.loaded} of ${e.total}`; $('bar').style.width = `${70 + 20 * (e.loaded / Math.max(1, e.total))}%`; });
  await say('Preparing the scene…', 0.92); const culled = []; if (!still) scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
  adapt(9); await render(0); for (const o of culled) o.frustumCulled = true;
  if (!still || params.has('tour')) { for (const [i, p] of [6, 7, 3, 2].entries()) { await say('Preparing the scene…', 0.93 + i * 0.015); go(p); for (let n = 0; n < 2; n++) { render(0); await rest(120); } } go(0); } // people of every dress throw a shadow once
  const answered = await done(renderer, params.has('least') ? 900 : 90); if (!answered) fallBack('no answer from the graphics card');
  if (offscreen) return; for (let i = 0; i < 2 && !state.failed; i++) { await new Promise((r) => requestAnimationFrame(r)); adapt(9); if (await visible(renderer, (to) => { target = to; try { render(0); } finally { target = offscreen; } })) return; await done(renderer, 20); } if (state.webgpu) fallBack('the first pictures are black');
}

// ---- places
const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
const spot = (k, d, y, look = 'in', x = 0, tilt = 0) => { const p = point(CENTRE[k] + x / radius(CENTRE[k], d), d, y), q = look === 'in' ? point(CENTRE[k], d + 5) : look === 'out' ? point(CENTRE[k], d - 5) : point(CENTRE[(k + look + 80) % 80], d); return { p, yaw: face(p[0], p[2], q[0], q[2]), pitch: tilt }; };
const PLACES = [
  ['Outside, south-east', () => { const p = point(CENTRE[69], -32, 0.1); return { p, yaw: face(p[0], p[2], 12, 14), pitch: 0.3 }; }],
  ['West gate', () => spot(20, 40, 0.5)],
  ['Middle of the arena', () => ({ p: [-6, ARENA_Y + 0.1, 5], yaw: face(-6, 5, 10, -40), pitch: 0.16 })],
  ['Emperor\u2019s box', () => spot(40, D(2.2), BOX_Y + 0.1, 'in', 0, -0.05)],
  ['Outer corridor', () => spot(6, 5.2, L1 + 0.1, 3)],
  ['Senators\u2019 corridor', () => spot(5, 45.8, L1 + 0.1, 2)],
  ['Middle seats', () => spot(6, D(LEVEL.walk2.s + 0.6), LEVEL.walk2.y + 0.1, 'in', 0, -0.12)],
  ['Top gallery', () => spot(47, D(LEVEL.gallery.s + 0.65), LEVEL.gallery.y + 0.1, 'in', 1.5, -0.32)],
  ['Underground', () => ({ p: [6, HYPO.floor + 0.1, 0], yaw: face(6, 0, -20, 0.3), pitch: 0.02 })],
];
function go(i) { const s = PLACES[i][1](); player.place(...s.p); player.fly = false; $('fly').setAttribute('aria-pressed', false); yaw = s.yaw; pitch = s.pitch; lampTimer = 0; exposure = 0; }

// ---- input
const canvas = renderer.domElement; let drag = false;
const enter = () => { mode = 'walk'; kit.clear(); $('intro').hidden = true; kit.scene('walk'); if (!still) start.ctx.setFov(kit.prefs().fov); document.body.classList.add('walking'); stir(); hint(); if (!touch.on) try { const p = canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* dragging still turns the view */ } };
const pause = () => { mode = 'menu'; document.body.classList.remove('walking', 'quiet'); $('hint').classList.add('gone'); keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); walkMenu(api); };
const title = () => { mode = 'menu'; document.body.classList.remove('walking', 'quiet'); kit.clear(); $('intro').hidden = false; };
const api = { places: PLACES.map(([n]) => n), enter: (i) => { if (i !== undefined) go(i); enter(); }, resume: () => enter(), go, title, toggle: (id) => toggle(id), on: (id) => $(id).getAttribute('aria-pressed') === 'true' }; // for src/ui/title.js
// The buttons fade while you walk and come back when the free pointer moves or a key switches something.
let quiet = 0; const stir = () => { document.body.classList.remove('quiet'); clearTimeout(quiet); quiet = setTimeout(() => mode === 'walk' && document.body.classList.add('quiet'), 2500); };
let hinted = false; const hint = () => { if (hinted) return; hinted = true; const h = $('hint'); h.hidden = false; setTimeout(() => { if (mode === 'walk' && !document.pointerLockElement) h.replaceChildren(...walkHint(false)); }, 700); h.replaceChildren(...walkHint(true)); setTimeout(() => h.classList.add('gone'), 9000); };
addEventListener('ui-start', () => { if (mode === 'walk') pause(); }); // Start on the gamepad, from kit.js
document.addEventListener('visibilitychange', () => { keys.clear(); if (document.hidden && mode === 'walk') pause(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'walk') pause(); });
canvas.addEventListener('pointerdown', () => { if (mode === 'walk' && !document.pointerLockElement) { drag = true; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* as above */ } } });
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => (drag = false));
addEventListener('pointermove', (e) => { if (mode === 'walk' && !document.pointerLockElement && !drag) stir(); if (mode !== 'walk' || !(document.pointerLockElement || drag)) return; yaw -= e.movementX * 0.0021; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.0021)); });
const toggles = { evidence: (on) => { evidence.value = on ? 1 : 0; document.body.classList.toggle('evidence', on); }, awning: (on) => { awning.visible = on; awningOn.value = on ? 1 : 0; light.show(on); start.ctx.redrawShadows(); }, fly: (on) => { player.fly = on; player.grounded = false; }, sound: (on) => start.ctx.sound?.setMuted(!on), games: (on) => start.ctx.arena?.show(on), crowd: (on) => start.ctx.crowd?.show(on) };
const toggle = (id) => { const b = $(id), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (mode === 'walk') stir(); toggles[id](on); };
for (const id in toggles) $(id).addEventListener('click', () => toggle(id));
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || !state.ready) return; const k = e.code;
  if (/^(Arrow|Space)/.test(k) && mode === 'walk') e.preventDefault(); keys.add(k); if (e.repeat) return;
  if (k === 'KeyE') toggle('evidence'); if (k === 'KeyV') toggle('awning'); if (k === 'KeyF') toggle('fly'); if (k === 'KeyM') toggle('sound'); if (k === 'KeyG') toggle('games'); if (k === 'KeyC') toggle('crowd'); if (k === 'KeyP') rate.show();
  if (k === 'Escape' && mode === 'walk' && !document.pointerLockElement) pause();
  if (/^Digit[1-9]$/.test(k)) { go(+k[5] - 1); if (mode === 'menu') enter(); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

// ---- each frame
const wish = V(), ray = new THREE.Ray(), turn = new THREE.Euler(0, 0, 0, 'YXZ'), UP = V(0, 1, 0); let bob = 0, lampTimer = 0;
function move(dt) {
  const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')), s = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft')), run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  wish.set(s, 0, -f); if (wish.lengthSq()) wish.normalize();
  if (player.fly) { wish.applyEuler(turn.set(pitch, yaw, 0)); player.pos.addScaledVector(wish, dt * (run ? 32 : 11)); if (keys.has('Space')) player.pos.y += dt * 8; player.eye = player.pos.y; return; }
  wish.applyAxisAngle(UP, yaw).multiplyScalar(run ? 5.2 : 2.3); player.update(dt, wish, keys.has('Space'));
  if (player.grounded) bob += wish.length() * dt; if (player.pos.y < -30) go(2);
}
function aim() {
  ray.origin.copy(camera.position); camera.getWorldDirection(ray.direction); const w = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 160), box = $('info'); let h = w && { distance: w.distance, part: bvhPart[w.faceIndex] };
  for (const p of start.ctx.picks) h = p(ray, h ? h.distance : 160) ?? h;
  const part = h?.part ?? -1; if (part !== aim.next) { aim.next = part; aim.seen = 0; } if (part === aim.on || ++aim.seen < 2) return; aim.on = part; // looked at twice in a row, so that the words do not flicker while the head turns
  if (part < 0) { box.hidden = true; return; } const [name, g, note] = PARTS[part]; if (box.hidden) box.hidden = false; else if (!kit.calm()) for (const e of box.children) e.animate([{ opacity: 0.15 }, { opacity: 1 }], 260); box.dataset.grade = g; $('name').textContent = name; $('grade').textContent = GRADE_NAME[g]; $('note').textContent = note;
}
const LAMP = 0.8; // brightness of the real lights at the nearest flames; the rest of the lamplight is in the baked grid
const nearest = Array.from({ length: 8 }, () => ({ d: Infinity, p: null }));
function lampsNear() {
  for (const n of nearest) n.d = Infinity; const c = camera.position;
  for (const p of LAMPS) { const d = (p[0] - c.x) ** 2 + (p[2] - c.z) ** 2 + 4 * (p[1] - c.y) ** 2; if (d >= nearest[7].d) continue; let i = 7; const last = nearest[7]; while (i > 0 && nearest[i - 1].d > d) { nearest[i] = nearest[i - 1]; i--; } nearest[i] = last; last.d = d; last.p = p; }
  lights.forEach((l, i) => {
    const { p, d } = nearest[i];
    if (p) l.position.set(p[0],p[1],p[2]);
    l.distance = p?.wick != null ? 4.2 : 5;
    l.userData.source = p;
    l.userData.base = d < 2500 ? LAMP * (p?.intensity ?? 1) : 0;
  });
}
// Moving things (crowd, fighters, sound) register ctx.updates.push((dt, t) => ...) and, for the label under
// the crosshair, ctx.picks.push((ray, far) => null or { distance, part }).
function stand() { if (start.ctx.view) return start.ctx.view(); /* a fight: src/fight/view.js */ camera.position.set(player.pos.x, player.eye + EYE + Math.sin(bob * 4.2) * 0.018, player.pos.z); camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld(); } // the camera, where the visitor is
function render(t, dt = 0) {
  const U = start.ctx.updates; for (let i = 0; i < U.length; i++) try { U[i](dt, t / 1000); } catch (e) { console.error('A moving part has stopped:', e); U.splice(i--, 1); }
  stand();
  // The gate crew brings its own lights into range on the very first
  // frame. Follow the moving flames and release them at the cut.
  if (start.ctx.intro?.on || --lampTimer < 0) { lampsNear(); lampTimer = start.ctx.intro?.on ? 0 : 20; }
  for (const l of lights) {
    // The flicker belongs to the wick even when the nearest-light order changes.
    const { source, base } = l.userData;
    const phase = source ? source[0]*2.7 + source[2]*1.3 : 0;
    l.intensity = base * (source?.wick ?? (1 + .034*Math.sin(t*.007+phase)
      + .016*Math.sin(t*.018+phase*2)));
  }
  if (rate.on) rate.submitting = performance.now();
  renderer.setRenderTarget(target); const r = start.ctx.draw ? start.ctx.draw() : renderer.render(scene, camera); renderer.setRenderTarget(null); return r;
}
// The eye adapts to what it looks at, see exposure.js.
let exposure = 0;
function adapt(dt) { stand(); exposure = eye(dt > 1 ? dt : dt * (start.ctx.ending?.part('eyes')?.adapt ?? 1), exposure); renderer.toneMappingExposure = exposure; }
let last = 0, clock = 0, wrong = 0; // the clock stands still while the page is hidden
const pace = pacer(params.has('fps') ? +params.get('fps') || 0 : 60); // ?fps=0: no limit
function frame(t) {
  if (!pace.due(t)) return;
  const dt = Math.min(0.1, Math.max(0, (t - last) / 1000) || 0); last = t; clock += dt * 1000;
  if (rate.on) rate.started = rate.submitting = performance.now();
  try { if (mode === 'walk') { move(dt); if (++inspect % 6 === 0) aim(); } adapt(dt); render(clock, dt); wrong = 0; } catch (e) { console.error(e); if (++wrong > 10) { renderer.setAnimationLoop(null); fallBack(e.message); } }
  rate.count(t); if (!memory.asked && t > 10000) { memory.asked = true; memory(); }
}
// Frame rate, for reports. Key P.
const memory = () => { const m = renderer.info.memory.total; if (m > 2.5e9 && !memory.told) { memory.told = true; console.warn(`The pictures and shapes take ${(m / 1e9).toFixed(1)} GB on the graphics card, more than the 2.5 GB planned.`); } return m; };
const rate = {
  on: false, frames: timings(), from: 0,
  show() {
    this.on = !this.on;
    $('rate').hidden = !this.on;
    $('rate').textContent = 'measuring';
    this.frames.clear();
    this.from = performance.now();
  },
  count(t) {
    if (!this.on) return;
    this.frames.add(t, this.submitting - this.started, performance.now() - this.submitting);
    if (t - this.from < 1000) return;
    const r = this.frames.report();
    if (!r) return;
    this.from = t;
    const q = renderer.info.render, c = renderer.domElement;
    $('rate').textContent = [
      `${r.fps.toFixed(0)} fps · ${r.n} frames`,
      `Median ${r.median.toFixed(1)} · p95 ${r.p95.toFixed(1)} · max ${r.worst.toFixed(1)} ms`,
      `CPU · update ${r.update.toFixed(1)} · draw ${r.draw.toFixed(1)} ms`,
      `${c.width} × ${c.height} · ${state.webgpu ? 'WebGPU' : 'WebGL 2'} · quality ${5 - (start.ctx.quality?.level ?? 0)} of 5`,
      `${q.drawCalls} draws · ${(q.triangles / 1e6).toFixed(1)} M triangles`,
      `${(memory() / 1e9).toFixed(1)} GB on the graphics card`
    ].join('\n');
  }
};
document.addEventListener('visibilitychange', () => rate.frames.clear());

window.colosseum = { timings: () => rate.frames.report(), adapt, offscreen, state, progress, start, missing, get ctx() { return start.ctx; }, go, player, render, toggle, aim, move, keys, look: (y, p) => { yaw = y; pitch = p; }, place: (p, tx, tz, q = 0) => { player.place(...p); yaw = face(p[0], p[2], tx, tz); pitch = q; lampTimer = 0; }, renderer, scene, camera, get p() { return player; }, settle: () => { for (let i = 0; i < 40; i++) player.update(1 / 60, V()); } };
start().catch((e) => { console.error(e); if (state.webgpu && !params.has('stay')) { fallBack(e.message); return; } loading.fail(e.message); });
