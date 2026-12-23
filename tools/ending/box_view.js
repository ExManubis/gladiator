// The emperor's box alone: the plain building with its inner finish, the audience and the emperor of src/ending/box.js. Opened by box_shot.mjs. ?bare leaves out the finish.
import '../crowd/view.js';
import { ARENA_Y } from '../../src/spec.js';
const wait = () => new Promise((r) => setTimeout(r, 100)); while (!window.view) await wait(); document.body.classList.remove('ready');
const v = window.view, { ctx } = v, q = new URLSearchParams(location.search); ctx.player ??= { pos: ctx.camera.position };
if (!q.has('bare')) await (await import('../../src/interior-detail.js')).addInterior(ctx);
let box, tries = 0; const E = { bout: null, me: { man: { x: 1, y: -3, z: 3 } }, foe: { man: { x: -1, y: -3, z: 4 } } }; ctx.ending = { E, part: () => box }; let T = 1; const U = ctx.updates, base = U.length;
// reads src/ending/box.js again and puts the new emperor in the place of the old one
async function load() { if (box) { box.rest(); box.group.removeFromParent(); ctx.scene.getObjectByName('people boy1 mid')?.removeFromParent(); U.length = base; } box = v.box = (await import(`../../src/ending/box.js?${tries++}`)).makeBox(ctx); for (const u of U) u(0, T); while (!box.ready) await wait(); }
await load();
// lets time run, then draws
Object.assign(v, { load, E, run(s) { for (let k = 0; k < s - 1e-6; k += 1 / 30) { T += 1 / 30; for (const u of U) u(1 / 30, T); } }, async shot() { await v.draw(T); await new Promise((r) => setTimeout(r, 60)); await v.draw(T); return v.renderer.domElement.toDataURL('image/jpeg', 0.92); },
  // f: metres before him, x: metres to his left, y: above his feet
  near(f, x, y, fov = 30, ty = 1.0) { const h = box.home, c = Math.cos(h.yaw), n = Math.sin(h.yaw); v.look([h.x + n * f + c * x, h.y + y, h.z + c * f - n * x], [h.x, h.y + ty, h.z], fov); }, sand(d = 30, x = 0, fov = 26) { const h = box.home, c = Math.cos(h.yaw), n = Math.sin(h.yaw); v.look([h.x + n * d + c * x, ARENA_Y + 1.6, h.z + c * d - n * x], [h.x, h.y + 0.9, h.z], fov); } });
document.body.classList.add('ready'); document.title = 'ready';
