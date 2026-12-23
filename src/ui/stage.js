// The live camera behind the screens. Every screen names a scene (kit.js, scene()); this file puts men, lamps and camera in place for it and gives everything back afterwards.
// The men are those of the games. They are borrowed only inside update(): before it and after it every number in them is as the games, the bout and play.js left it. So nobody has to be asked, and a bout can begin at any moment.
// The set is the west end of the passages under the arena, before the brick wall round them: from down there the games stand still by themselves (away() in arena.js).
// FOR SETTINGS: scene('settings', { row }) whenever another row takes the focus. row: the key of SETTINGS in kit.js, or null. As soon as row is 'fov', 'helmet', 'blood' or 'signs' the picture is the arena through the player's own eyes, with an opponent on guard before him, and it stays so until the settings are closed, or the picture would go dark at every second step. Before that it is the secutor under the arena. Nothing else is needed: the values are read from prefs() in every picture. Over a paused bout the picture stays that of the bout. The left half has to be free of shade for it.
// Other scenes: title { look: 'man' | 'eyes' | 'way' }, choose { man, foe }, place { i }, pause {} (over a bout the view turns until the other man stands at 30 % of the width), end { mark }, walk {}, career { look: 'eve' | 'won' | 'lost' | 'free', man, foe } (src/career/shots.js).
import { shown, calm, top, prefs } from './kit.js';
import { HYPO } from '../spec.js';
import { LAMP_COLOUR } from '../lightgrid.js';
import { sunDirection } from '../sun.js';
import { View } from '../fight/view.js';
import { makeMarks } from '../fight/marks.js';
import { makeAir } from './air.js';
import { CAREER, inCareer, laySword, bareHead } from '../career/shots.js';

const LATE = 'hoplomachus'; // he is loaded later than the others
const DOWN = 0.3, UP = 0.5, TURN = 0.45, BACK = 0.22; // TURN, BACK: the same for the view of a paused bout
const OWN = new Set(['fov', 'helmet', 'blood', 'signs']);                // seconds into the dark and out of it, when the picture changes
const WIDE = 16 / 9;                        // a narrower window keeps the width of the picture, a wider one its height
const KINDS = ['murmillo', 'thraex', 'secutor', 'retiarius'], FOE = { murmillo: 'thraex', thraex: 'murmillo', secutor: 'retiarius', retiarius: 'secutor' };
const CALM = 0.7, ZERO = [0, 0, 0], RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }; // CALM: how fast a waiting man moves, against the recording

// ---- the pictures. S  all of it is made by eye.
// at: middle of the set, x and z; dir: degrees, where the camera stands as seen from there (0 south, 90 east).
// Everything else is measured from the set as the camera sees it: right, up from the floor, towards the camera, in metres.
// men: [who, right, towards, degrees turned to the right of the camera, how he stands, where he looks: right, up, towards]
// cam: [right, up, away, degrees up, height of the picture in degrees], cx: where the middle of the set stands in the picture, share of the width; face: cam is measured from his head, which the camera follows slowly, because a man who stands shifts his weight; push: share of the way that the camera comes nearer
// lamps: [right, up, towards, power, colour, how far it reaches], light: how far the eye is open
// eye: instead of a set, a place in the building: x, y, z of the eye; dir: where it looks (90 west, 270 east); on: metres it goes forward
// foot: he comes from so many metres behind his place when the picture begins
const EMBER = [1, 0.52, 0.22], DAY = [0.74, 0.85, 1], HAZE = [0.7, 0.8, 0.92], FIRE = LAMP_COLOUR, COOL = [0.7, 0.8, 1], SET = [-35.2, 1], WALL = [2.3, 3.5, -2.3, 5, FIRE, 7], HEAD = [[-0.8, 2.1, 0.55, 7, FIRE, 2.4], [0.5, 2.2, -0.7, 0.9, COOL, 1.8], WALL];
export const SHOTS = {
  // the middle passage under the arena, before the bout: he kneels behind his shield, daylight stands in the dust behind him, a fire burns somewhere in front of him
  man: { at: [4, 0], dir: 90, men: [['murmillo', 0, 0, 8, 'breathe', [-1.6, 0.5, 2]]], cam: [0.02, 0.95, 1.9, 0, 34], cx: 0.665, push: 0.05, light: 1,
    air: { haze: [[-1, 1.9, -7, 3, 2.8, HAZE, 0.13], [-0.6, 2, -14, 2.6, 3.2, HAZE, 0.32], [0, 2, -26, 2.6, 3.6, HAZE, 0.55], [-0.6, 0.5, -3, 3, 1, HAZE, 0.05]], shafts: [[-0.4, 6.3, -4.6, -1.5, 0.45, 0.95, DAY, 0.34], [0.5, 6.3, -10, -0.4, 0.5, 0.9, DAY, 0.28]], motes: [[190, [-0.3, 1.4, -1.2], [2.2, 1.5, 1.8], [0.8, 0.9, 1], 0.9, 0.02, 0.003], [46, [-0.5, 0.9, -0.3], [1.7, 1.1, 0.5], EMBER, 3.4, 0.35, 0.0026]] },
    lamps: [[-1.25, 0.6, 0.75, 4.4, EMBER, 3], [1.2, 0.7, 1, 1.1, EMBER, 2.4], [-1, 1.9, -0.75, 20, DAY, 2], [0.95, 2, -0.9, 20, DAY, 2], [-0.6, 1, -5.4, 6, DAY, 3], [-0.3, 2, -10, 40, DAY, 5]] },
  eyes: { at: SET, dir: 90, men: [['secutor', 0, 0, 14, 'listen', [0.5, 1.6, 3]]], cam: [0, 0.02, 0.9, 0, 28], face: true, cx: 0.29, push: 0.07, light: 0.8, lamps: HEAD },
  // all four stand there; the chosen one has come forward to the fire, the others are dark before the day behind them
  choose: { at: [3.9, 0] /* a cross beam at 8.8 must stay behind the camera */, dir: 90, foot: 0.45, men: [['man', 0.02, 0.2, 22, 'show', [0.4, 1.6, 4]], ['foe', 1.06, -1.75, -16, 'show', [-1, 1.6, 4]], ['other', -1.4, -1.45, 26, 'show', [0.6, 1.6, 4]], ['last', -0.74, -3, 10, 'show', [0.3, 1.6, 4]]], cam: [0, 0.94, 4.25, 0, 32.5], cx: 0.285, push: 0.03, light: 1.1,
    air: { haze: [[-0.4, 1.8, -5, 2.4, 2.4, HAZE, 0.09], [-0.3, 1.9, -9, 2.2, 2.8, HAZE, 0.2], [0, 2, -20, 2.4, 3.4, HAZE, 0.42], [0, 0.6, -2.4, 3, 1.1, HAZE, 0.04]], shafts: [[0.3, 6.3, -3.9, -0.7, 0.4, 0.95, DAY, 0.34], [0.4, 6.3, -9, -0.2, 0.5, 0.9, DAY, 0.2]], motes: [[150, [0, 1.4, -1.2], [2.6, 1.5, 2.2], [0.8, 0.9, 1], 0.9, 0.02, 0.0036], [70, [-0.86, 1.5, 1], [0.3, 1, 0.3], EMBER, 7, 0.45, 0.003]], fire: [-0.88, 1, 0.8] },
    lamps: [[-1, 0.9, 1.05, 5.6, EMBER, 2.5], [0.9, 2.1, 1.5, 1.5, [1, 0.8, 0.6], 2.3], [0.78, 2.15, -0.5, 13, DAY, 1.45], [-0.62, 2.15, -0.5, 12, DAY, 1.4], [1.15, 2.35, -2.6, 15, DAY, 1.5], [-1.3, 2.35, -2.35, 15, DAY, 1.5], [-0.6, 2.4, -4.1, 11, DAY, 1.8], [0, 1.6, -9, 16, DAY, 4]] },
  own: { sand: true, at: [-7, -1.5], men: [['own', 0, 0.85, 180, 'guard', [0, 1.6, -0.85]], ['foe', 0, -0.95, 30, 'show', [0, 1.6, 0.85]]], dim: 0.8, cx: 0.32 },   // through his own eyes: view.js moves the camera
  way: { eye: [-57.5, 1.75, 0], dir: 270, up: 1, fov: 34, cx: 0.29, on: 1.6, light: 0.5 },   // through the dark west gate onto the sand
  // beside the two on the sand; light: the eye is nearly shut, so that sand and seats go dark behind the words, and one light keeps to the player's man
  end: { away: 3.9, high: 1.75, fov: 36, cx: 0.3, push: 0.06, light: 0.045, lamps: [[-1.5, 2.3, 1.7, 360, [1, 0.8, 0.58], 4]] },
  both: { away: 3.9, high: 1.75, fov: 36, cx: 0.2, push: 0.06, light: 0.075, lamps: [[-1.5, 2.3, 1.7, 360, [1, 0.8, 0.58], 4]] },   // both let go: further left, so that the other man stands clear of the words
  gone: { away: 4.4, high: 1.6, fov: 36, cx: 0.3, push: 0.04, light: 0.04, lamps: [[-1.2, 2.5, 1.2, 300, [1, 0.8, 0.58], 4]] },    // let go: he walks away from us, to the gate
  dead: { away: 2.7, high: 1.15, fov: 34, cx: 0.3, push: 0.06, light: 0.045, lamps: [[-1, 1.6, -0.9, 210, [1, 0.8, 0.58], 3.4]] }, // his shield on the sand, and nobody
};
Object.assign(SHOTS, CAREER);
// How each man shows his arms while he waits: what is added to the recording, as in carry() of src/fight/view.js. 12 the hand: outwards, up, forward in arm lengths; 15 the weapon: degrees to his left and up; 21 the shield: outwards, up, forward in metres; 24 how it leans and turns
const ARMS = { murmillo: { 12: [0.3, 0.2, 0.1], 15: [-80, 50] }, secutor: { 12: [0.3, 0.2, 0.1], 15: [-80, 50] }, thraex: { 12: [0.35, 0.35, 0.1], 15: [-90, 90] }, retiarius: { 15: [-70, -28, 90] } };
const arms = (man) => { for (const [i, l] of Object.entries(ARMS[man.kind] ?? {})) l.forEach((v, k) => (man.lean[+i + k] = v)); };

// ---- everything a man is made of, kept and put back. Only numbers and lists; what belongs to others (clips, kit, the pair) stays a reference
const LEAVE = new Set(['M', 'kit', 'gear', 'names', 'now', 'act', 'base', 'was', 'was2', 'pair', 'foe', 'friend', 'holds', 'intro', 'moving', 'stepClip', 'caps', 'odd', 'target']);
function keep(root, old) { // old: the store of the last time, so that nothing new is made in each picture
  const store = old ?? new Map(), seen = new Set(), go = (o) => { if (seen.has(o)) return; seen.add(o); let s = store.get(o); if (ArrayBuffer.isView(o)) { if (s) s.set(o); else store.set(o, o.slice()); return; } if (!s) store.set(o, (s = {})); else for (const k in s) if (!(k in o)) delete s[k]; for (const k of Object.keys(o)) { const v = o[k]; s[k] = v; if (v && typeof v === 'object' && !LEAVE.has(k) && !v.isObject3D && (v === root || !(v instanceof root.constructor))) go(v); } if (Array.isArray(o)) s.length = o.length; };
  go(root); for (const o of store.keys()) if (!seen.has(o)) store.delete(o); return store;
}
function give(store) { for (const [o, s] of store) { if (ArrayBuffer.isView(o)) { o.set(s); continue; } for (const k of Object.keys(o)) if (!(k in s)) delete o[k]; for (const k in s) if (k !== 'length' && o[k] !== s[k]) o[k] = s[k]; if (Array.isArray(o)) o.length = s.length; } }

export function addStage(ctx) {
  const { THREE, camera, renderer, scene, arena, params } = ctx, still = params?.has('still'), page = () => window.colosseum, view_ = document.getElementById('view'), veil = document.createElement('div'); Object.assign(veil.style, { position: 'fixed', inset: '0', background: '#080706', opacity: '0', pointerEvents: 'none' }); veil.id = 'dip'; view_.append(veil);
  const turned = { s: 0, from: null, mine: null }, lights = scene.children.filter((l) => l.isPointLight), actors = () => arena?.actors ?? [], group = arena && scene.getObjectByName('arena games'), sky = scene.getObjectByName('sky'), home = { near: camera.near, fov: camera.fov }, V = new THREE.Vector3();
  const S = { shots: SHOTS, arms: ARMS, cut: false, get now() { return now; }, get men() { return men; }, stop }; ctx.stageScenes = S;
  let rim = null, hidden = [], games = false, now = null, going = '', dark = 0, phase = 'up', t = 0, clock = 0, mine = null, before = null, men = [], lamps = null, lit = null, airs = new Map(), size = '', seen = null, spots = [], swap = false, begun = false;

  const has = (kind) => actors().some((q) => q.hero && q.kind === kind), below = (w) => w && (w.name === 'choose' || (inCareer(w.name) && !SHOTS[w.name].sand)); // below: pictures under the arena, where the lamps can go down and up by themselves
  // ---- which picture is wanted
  function wanted() {
    const n = shown.scene, d = shown.detail ?? {}, F = ctx.fight, m = F?.mode, late = d.foe === LATE && has(LATE) ? { late: true } : null; /* the picture is made anew when he has come */ if (m === 'bout' || m === 'pause') return null; // the player's own eyes; the settings over a paused bout as well
    if (!S.hold && (!top() || n === 'walk' || n === 'pause')) return null; if (n === 'end') return m === 'over' ? { name: 'end', ...d } : null; if (n === 'settings') return !arena ? { name: 'way' } : OWN.has(d.row) || now?.name === 'own' ? { name: 'own' } : { name: 'eyes' }; if (n === 'choose') return arena ? { name: 'choose', ...d, ...late } : { name: 'place', i: 8 };
    if (n === 'career' && arena && inCareer(d.look)) return { ...d, name: d.look, ...late };
    if (n === 'place') return { name: 'place', i: d.i ?? 0 }; if (d.look === 'way' || !arena) return { name: 'way' }; return { name: d.look === 'eyes' ? 'eyes' : 'man' };
  }

  // ---- in and out
  function enter(w) {
    before = ctx.view ?? null; ctx.fight?.on && ctx.fight.outside?.(true); mine = () => look(); now = w; t = 0; size = '';
    const s = SHOTS[w.name]; if (w.name === 'own') ownEyes(s); else if (s?.at) set(s, w); else if (s?.eye) now.eye = s; else if (w.name === 'place') now.from = spot(w.i); else if (w.name === 'end') beside(w.mark); ctx.view = mine;
  }
  function out(taken = false) { // taken: somebody else has the camera already
    if (now?.rest) arena.show(games); now?.sword?.removeFromParent(); if (now?.shot?.open) for (const p of men) bareHead(p.hero, false);
    if (!now) return; now.air?.removeFromParent(); const F = ctx.fight; if (now.own) { now.own.view.inside(false); now.own.foe.wear?.clear(); arena.show(games); rim.root.hidden = true; } for (const m of hidden) m.visible = true; hidden = []; for (const p of men) if (p.shade) p.shade.visible = false; men = []; if (lit) { lights.forEach((l, i) => { const q = lit[i]; l.position.copy(q.p); l.color.copy(q.c); l.distance = q.d; }); lit = null; } lamps = null; now = null; seen = null;
    camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.near = home.near; camera.fov = ctx.fov ?? home.fov; camera.updateProjectionMatrix(); if (taken) { if (F?.view?.was) Object.assign(F.view.was, { near: camera.near, fov: camera.fov }); } else { ctx.view = before; if (F?.on && before) F.outside?.(false); } mine = before = null;
    if (!still) page()?.adapt?.(9); // the eye does not come out of the dark: it is there at once
  }
  const spot = (i) => (spots[i] ??= (() => { const g = page(), p = ctx.player; if (!g || !p) return null; const was = ctx.view, at = p.pos.clone(), v = p.vel.clone(), { eye, fly, grounded } = p; ctx.view = null; g.adapt(0); const r = camera.rotation, yaw = r.y, pitch = r.x; g.go(i); g.settle?.(); g.adapt(0); const s = { p: camera.position.clone(), yaw: camera.rotation.y, pitch: camera.rotation.x }; p.pos.copy(at); p.vel.copy(v); Object.assign(p, { eye, fly, grounded }); document.getElementById('fly')?.setAttribute('aria-pressed', String(!!fly)); g.look(yaw, pitch); ctx.view = was; return s; })());

  // ---- a set with men and lamps
  function set(s, w) {
    const sun = s.toSun === undefined ? null : sunDirection(), a = sun ? Math.atan2(sun[0], sun[2]) + s.toSun * RAD : s.dir * RAD, f = [Math.sin(a), Math.cos(a)], r = [Math.cos(a), -Math.sin(a)]; now.shot = s; now.to = (x, z) => [s.at[0] + r[0] * x + f[0] * z, s.at[1] + r[1] * x + f[1] * z]; now.a = a;
    const who = { man: KINDS.includes(w.man) ? w.man : 'murmillo' }; who.foe = KINDS.includes(w.foe) || (w.foe === LATE && (has(LATE) || inCareer(w.name))) /* alone he is waited for, nobody stands in for him */ ? w.foe : FOE[who.man]; const rest = KINDS.filter((k) => k !== who.man && k !== who.foe); who.other = rest[0]; who.last = rest[1];
    if (s.sand && !s.cam) { who.own = 'thraex'; who.foe = 'murmillo'; } now.floor = s.sand ? arena.sand : HYPO.floor;
    men = []; for (const m of s.men) { const kind = who[m[0]] ?? m[0], hero = actors().find((q) => q.hero && q.kind === kind && !men.some((x) => x.hero === q)); if (hero) men.push({ hero, man: hero.man, m, own: null, real: null, shade: kind === 'secutor' && !s.sand && !s.open ? shadeOf(hero) : null }); }
    if (s.sand && s.cam) { games = document.getElementById('games')?.getAttribute('aria-pressed') !== 'false'; arena.show(false); now.rest = true; }
    if (s.open) for (const p of men) bareHead(p.hero, true);
    if (s.sword) now.sword = laySword(ctx, now, s.sword);
    if (s.air) { const g = (now.air = airs.get(s) ?? makeAir(s.air)), p = now.to(0, 0); airs.set(s, g); g.position.set(p[0], now.floor, p[1]); g.rotation.y = a; g.visible = true; scene.add(g); }
    if (s.lamps) lamps = s.lamps.map(([x, y, z, power, colour, reach]) => { const p = now.to(x, z); return { p: [p[0], now.floor + y, p[1]], power, colour, reach }; });
  }
  // The end of a bout. Won, or both let go: he stands there, the sun from the side, the other man behind him or beside him on the left, nobody in the way. Let go: he walks away from us. Dead: only his shield lies there
  function beside(mark) {
    const F = ctx.fight, a = F.me.man, b = F.foe.man, name = mark === 'M' ? 'gone' : mark === 'P' ? 'dead' : mark === 'S' ? 'both' : 'end', sun = sunDirection(), sl = Math.hypot(sun[0], sun[2]), e = SHOTS[name], near = Math.hypot(b.x - a.x, b.z - a.z) < 7 && b.shown, others = arena.games.men.filter((m) => m.shown && m !== a), left = [a, b].flatMap((m) => m.free.filter((f) => f?.p).map((f) => f.p)); let best = -1e9, dir = 0;
    const lies = name === 'dead' ? a.free[1]?.p ?? a.free[0]?.p ?? a.hipW : null, X = lies ? lies[0] : a.x, Z = lies ? lies[2] : a.z, back = Math.hypot(a.vx, a.vz) > 0.2 ? Math.atan2(-a.vx, -a.vz) : a.yaw + Math.PI;
    for (let i = 0; i < 48; i++) { const y = (i / 48) * 2 * Math.PI, fx = Math.sin(y), fz = Math.cos(y), rx = fz, rz = -fx, lit = (fx * sun[0] + fz * sun[2]) / sl, x = X + fx * e.away, z = Z + fz * e.away; let q = name === 'gone' ? -6 * (1 - Math.cos(y - back)) : name === 'dead' ? -0.9 * Math.abs(lit + 0.35) : -0.9 * Math.abs(lit - 0.1) - 1.2 * (1 - Math.cos(a.yaw - 0.6 - y)); // a little of the sun from before him, and rather his front than his back, from the side without the shield
      for (const p of left) { const dx = p[0] - X, dz = p[2] - Z, side = dx * rx + dz * rz, to = dx * fx + dz * fz; if (to > 0.9 && to < e.away + 0.5 && Math.abs(side) < 2.2) q -= 1.4; } // nothing that lies there may be cut by the lower edge
      for (const m of others) { const dx = m.x - X, dz = m.z - Z, side = dx * rx + dz * rz, to = dx * fx + dz * fz, k = e.away / Math.max(0.4, e.away - to), at = side * k; if (to < e.away && to > 0.2 && Math.abs(at) < 2.6) q -= 3; else if (to <= 0.2 && Math.abs(at) < 0.4) q -= m === b ? 1.2 : 0.8; else if (m === b && near && at > -1.1 && at < 0.95) q += 1.6; else if (to < e.away && at > 1.1 && at < 5) q -= m === b && near ? 1.5 : 0.7; }
      V.set(x, a.y + e.high, z); if (ctx.bvh) { const g = new THREE.Ray(V.clone(), new THREE.Vector3(-fx, 0, -fz)), h = ctx.bvh.raycastFirst(g, THREE.DoubleSide, 0, e.away); if (h) q -= 9; } if (arena.games.holes.some((h) => Math.hypot(h.x - x, h.z - z) < h.r)) q -= 2; if (q > best) { best = q; dir = y; } }
    now.end = e; now.kind = name; now.a = dir; now.man = a; now.at = lies ? [lies[0], (arena.sand ?? 0) + 0.16, lies[2]] : [a.x, a.hipW[1], a.z]; lamps = e.lamps.map(([, , , power, colour, reach]) => ({ p: [0, 0, 0], power, colour, reach }));
  }
  function bury() { // of a dead man the picture shows only what he held
    const hero = actors().find((q) => q.man === now.man); if (!hero?.root) return; const keepIt = new Set(); for (const h of Object.values(hero.hold ?? {})) h.o.traverse((m) => keepIt.add(m)); hero.root.traverse((m) => { if (m.isMesh && !keepIt.has(m) && m.visible) { m.visible = false; hidden.push(m); } });
  }
  // Behind the two holes of the secutor's helmet the light of the lamps falls on his skin as if the metal were not there. A dark film before each eye does what the helmet would do
  const shadeOf = (hero) => (hero.eyeShade ??= (() => { const { H, B } = hero.b, h = H.joint[H.bones.indexOf('head')], g = new THREE.Group(), mat = new THREE.MeshBasicNodeMaterial({ color: 0x030202, transparent: true, opacity: 0.86, depthWrite: false, fog: false }), c = new THREE.CircleGeometry(0.03, 20); for (const q of ['l', 'r']) { const e = H.eye[q], m = new THREE.Mesh(c, mat); m.position.set(e[0] - h[0], e[1] - h[1], e[2] - h[2] + 0.03); m.renderOrder = 3; g.add(m); } g.visible = false; B.head.add(g); return g; })());

  // ---- the arena through his own eyes, for the settings
  function ownEyes(s) {
    const sun = sunDirection(); s.dir = (Math.atan2(sun[0], sun[2]) + 0.75) / RAD; set(s, {}); const [me, foe] = men; games = document.getElementById('games')?.getAttribute('aria-pressed') !== 'false'; arena.show(false); /* the pairs of the walk rest meanwhile */ if (!me || !foe) return;
    const view = new View(ctx, me.hero); view.yaw = now.a; view.pitch = -0.08; view.inside(true); now.own = { view, hero: me.hero, foe: foe.hero, wounds: '' };
    if (!rim) { const box = (c, ...k) => { const e = document.createElement('div'); e.className = c; e.append(...k); return e; }, r = (rim = { root: box('stage-edge') }); r.veil = box('fight-veil'); r.metal = box('fight-rim'); r.left = box('fight-wound'); r.right = box('fight-wound right'); r.root.append(r.veil, r.left, r.right, r.metal); Object.assign(r.root.style, { position: 'fixed', inset: '0', overflow: 'hidden', pointerEvents: 'none' }); view_.insertBefore(r.root, veil); import('../fight/hud.js').then((m) => m.prepare('thraex')).then(([w, v, m]) => { const copy = (c) => { const e = document.createElement('canvas'); e.width = c.width; e.height = c.height; e.getContext('2d').drawImage(c, 0, 0); return e; }; r.left.append(copy(w)); r.right.append(copy(w)); r.veil.append(copy(v)); r.metal.append(copy(m)); }).catch(() => {}); } rim.root.hidden = false; edges();
  }
  function edges() { const p = prefs(), k = `${p.helmet} ${p.signs} ${shown.detail?.row}`; if (rim.at === k) return; rim.at = k; const on = p.signs && shown.detail?.row === 'signs' ? 1 : 0; rim.metal.style.opacity = Math.min(1, p.helmet / 0.6); rim.metal.style.setProperty('--grow', 1.3 - 0.3 * Math.min(1, p.helmet / 0.7)); /* as in src/fight/hud.js */ rim.veil.style.opacity = 0.7 * on; rim.left.style.opacity = rim.right.style.opacity = 0.75 * on; }
  function bleed(hero, man) { // the cuts of a bout that is half over, as many as the setting allows
    const want = prefs().blood; if (now.own.wounds === want) return; now.own.wounds = want; try { const M = (hero.wear ??= makeMarks(hero, { ctx })), eye = camera.position; M.clear(); if (want === 'off') return; hero.root.updateMatrixWorld(true); const from = [eye.x, eye.y, eye.z], c = Math.cos(man.yaw), n = Math.sin(man.yaw), cut = (part, o, side, up, front, k) => M.wound(part, [o[0] + side * c + front * n, o[1] + up, o[2] - side * n + front * c], k, from), less = want === 'less'; /* side: to his left */ cut('chest', man.chest, -0.07, 0.03, 0.15, less ? 0.2 : 0.95); if (!less) { cut('belly', man.hipW, -0.05, 0.2, 0.16, 0.8); cut('thighR', man.hipW, -0.12, -0.3, 0.12, 0.85); } for (let i = 0; i < 20; i++) M.update(1); } catch (e) { console.warn('stage: no wounds,', e.message); } }
  function live(p, dt) { // one borrowed man for one picture. Whatever happens, he is given back as he was
    const { man, hero, m } = p, [, x, z, turn, base, eyes] = m, q = now.to(x, z), Y = now.floor; p.real = keep(man, p.real);
    try {
      if (p.own) give(p.own); else {
        man.emit = null; man.free[0] = man.free[1] = null; const bare = base === 'listen' || !!now.shot.bare; man.modeR = !bare && man.gear?.weapon ? 1 : 0; man.modeL = bare || now.shot.noShield ? 0 : man.hasShield ? 1 : man.fork ? 2 : 0; /* a man who only stands there has laid his arms down */
        Object.assign(man, { fatigue: 0.12, wary: 0, sway2r: null, palm: false, finger: false, nod: 0, net: 0, walks: false }); man.lean?.fill(0); if (base === 'show') arms(man); man.setBase(base === 'show' ? 'lower' : base === 'guard' ? man.kit.guard : base); man.y = Y; man.thrown?.take?.();
        const from = m[0] === 'man' && !calm() ? now.to(x, z - (now.shot.foot ?? 0)) : q; man.place(from[0], from[1], now.a + turn * RAD, Y); if (now.shot.face) { Object.assign(man, { ct: 0.5, ph: 0, breath: 0, fidgetT: 8, idleN: 0 }); man.eyes?.fill(0); man.saccade?.fill(0); } /* always the same first moment: assets/ui/title.jpg shows it while the page loads */ dt = 0; for (let i = 0; i < 45; i++) { eyesTo(man, eyes); man.update(1 / 30); }
      }
      { const dx = q[0] - man.x, dz = q[1] - man.z, d = Math.hypot(dx, dz), v = d > 0.03 ? Math.min(0.95, 0.25 + d * 2.2) / d : 0; man.wantX = dx * v; man.wantZ = dz * v; } // the step into the light
      const mine = now.own?.hero === hero; if (mine) now.own.view.carry(1, -0.08, 0.8); eyesTo(man, eyes); for (let n = Math.ceil(dt / 0.021), h = (dt * (now.shot.sand || man.wantX || man.wantZ ? 1 : CALM)) / n; n > 0; n--) man.update(h);
      if (mine) { now.own.view.fov = prefs().fov; now.own.view.update(dt); lens(0, now.shot.cx); } if (p.shade) p.shade.visible = true;
      hero.show(true); hero.level(mine ? 0.5 : Math.hypot(man.x - camera.position.x, man.z - camera.position.z) * Math.tan((camera.fov / 2) * RAD) / 0.7); hero.draw(clock); if (now.shot.bare && hero.apart) hero.apart.visible = false; if (now.own?.foe === hero) bleed(hero, man);
      if (now.shot.face) { const h = man.head, X = h[0] - now.shot.at[0], Z = h[2] - now.shot.at[1], c = Math.cos(now.a), n = Math.sin(now.a), at = [X * c - Z * n, h[1] - Y, X * n + Z * c]; if (!now.face) { now.face = at; look(); } else { const k = 1 - Math.exp(-dt * 1.2); for (let i = 0; i < 3; i++) now.face[i] += (at[i] - now.face[i]) * k; } }
      p.own = keep(man, p.own);
    } finally { give(p.real); }
  }
  const eyesTo = (man, [x, y, z]) => { const e = now.to(x, z); man.watch(e[0], now.floor + y, e[1]); };

  // ---- the camera, in every picture
  function lens(fov, cx) { // cx: the middle of the picture goes there. The horizon and all upright lines stay straight
    const w = innerWidth, h = innerHeight, k = `${w} ${h} ${fov || camera.fov} ${cx}`; if (k === size) return; size = k; const aspect = w / h; if (!fov) { camera.setViewOffset(w, h, (0.5 - cx) * w, 0, w, h); return; } camera.near = 0.05; camera.fov = aspect < WIDE ? 2 * Math.atan((Math.tan((fov / 2) * RAD) * WIDE) / aspect) / RAD : fov; camera.setViewOffset(w, h, (0.5 - cx) * w, 0, w, h);
  }
  function look() {
    if (!now || now.own || (now.shot?.sand && !now.shot.cam)) return; const quiet = calm(), s = now.shot, k = quiet ? 1 : ease(0.35 + t / 40) , sway = quiet ? 0 : 1, a = Math.sin(t * 0.21) * sway, b = Math.sin(t * 0.29 + 1) * sway;
    if (s) { const [x, y, z, up, fov] = (men[0]?.man.fork && s.tall) || s.cam, f = now.face ?? ZERO, d = z * (1 + s.push * (1 - k) * 2), p = now.to(f[0] + x + 0.012 * d * a, f[2] + d); camera.position.set(p[0], (now.floor ?? HYPO.floor) + f[1] + y + 0.005 * d * b, p[1]); camera.rotation.set(up * RAD, now.a + 0.006 * a, 0); lens(fov, s.cx); }
    else if (now.eye) { const e = now.eye, r = e.dir * RAD, d = e.on * k; camera.position.set(e.eye[0] - Math.sin(r) * d + 0.02 * a * Math.cos(r), e.eye[1] + 0.008 * b, e.eye[2] - Math.cos(r) * d - 0.02 * a * Math.sin(r)); camera.rotation.set(e.up * RAD, r + 0.004 * a, 0); lens(e.fov, e.cx); }
    else if (now.end) { const e = now.end, m = now.man, q = now.at, d = e.away * (1 + e.push * (1 - k) * 2), still_ = now.kind === 'dead', g = still_ ? 0 : 1 - Math.exp(-(now.dt ?? 0) * (now.kind === 'gone' ? 0.35 : 4)) /* who walks away gets ahead of the eye */; now.dt = 0; q[0] += (m.x - q[0]) * g; q[1] += (m.hipW[1] - q[1]) * g; q[2] += (m.z - q[2]) * g; const fx = Math.sin(now.a), fz = Math.cos(now.a), up = still_ ? q[1] : Math.max(q[1] + 0.12, (arena.sand ?? 0) + 0.7) /* a man who lies there is not the middle: the other one stands behind him, whole */, h = (arena.sand ?? 0) + e.high + 0.01 * b; camera.position.set(q[0] + fx * d + 0.02 * a * fz, h, q[2] + fz * d - 0.02 * a * fx); camera.rotation.set(Math.atan2(up - h, d), now.a, 0); lens(e.fov, e.cx); e.lamps.forEach(([x, y, z], i) => { const p = lamps[i].p; p[0] = q[0] + fz * x + fx * z; p[1] = (arena.sand ?? 0) + y; p[2] = q[2] - fx * x + fz * z; }); }
    if (now.from) { const q = now.from; camera.position.copy(q.p); camera.position.y += 0.006 * b; camera.rotation.set(q.pitch, q.yaw + (quiet ? 0 : 0.16 * Math.sin(t * 0.045)), 0); lens(60, 0.5); }
    camera.updateMatrixWorld();
  }
  // ---- the pause of a bout: the view turns until the other man stands left of the words, and goes back exactly. The view of play.js runs on inside it
  function aside(dt) {
    const F = ctx.fight, T = turned, on = F?.mode === 'pause' && !!F.foe; if (T.mine && ctx.view !== T.mine) { T.s = 0; T.mine = null; camera.clearViewOffset(); } if (!on && !T.mine) return;
    if (!T.mine) { T.from = ctx.view; if (!T.from) return; T.mine = () => { T.from(); if (T.s <= 0) return; const k = ease(T.s), m = F.foe?.man, w = innerWidth, h = innerHeight; if (!m) return; const p = camera.position, dx = m.chest[0] - p.x, dz = m.chest[2] - p.z, R = camera.rotation; let d = Math.atan2(-dx, -dz) - R.y; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); R.y += d * k; R.z *= 1 - k; camera.setViewOffset(w, h, 0.2 * k * w, 0, w, h); camera.updateMatrixWorld(); }; ctx.view = T.mine; }
    T.s = calm() ? +on : clamp(T.s + (on ? dt / TURN : -dt / BACK)); if (!on && T.s <= 0) { ctx.view = T.from; T.from = T.mine = null; camera.clearViewOffset(); }
  }
  const draw = ctx.draw; ctx.draw = () => { // after the main loop has moved its eight lamps to the nearest flames
    if (now?.shot?.dim) renderer.toneMappingExposure *= now.shot.dim; if (turned.s > 0) renderer.toneMappingExposure *= 1 - 0.45 * ease(turned.s); if (now?.end) renderer.toneMappingExposure = now.end.light; if (now?.eye?.light) renderer.toneMappingExposure = now.eye.light; if (lamps) { lit ??= lights.map((l) => ({ p: l.position.clone(), c: l.color.clone(), d: l.distance })); lights.forEach((l, i) => { const q = lamps[i]; if (!q) { l.intensity = 0; return; } l.position.set(...q.p); l.color.setRGB(...q.colour); l.distance = q.reach; l.intensity = q.power * (now.soft ? 1 - ease(dark) : 1) * (1 + (q.colour === FIRE || q.colour === EMBER ? 0.035 * Math.sin(clock * 11 + i * 2) + 0.025 * Math.sin(clock * 27 + i) : 0)); }); if (now?.shot?.light) renderer.toneMappingExposure = now.shot.light; } if (!men.length) return draw(); const was = group.visible; group.visible = true; if (sky && !now.shot?.sand) sky.visible = false; /* it shone as white specks through hairline cracks of the dark vaults */ try { return draw(); } finally { group.visible = was; if (sky) sky.visible = true; } // arena.js hides its people when the eye is below, and must go on believing so
  };

  // ---- every picture, after everybody else has moved
  function update(dt) {
    clock += dt; if (now && ctx.view !== mine) { out(true); going = ''; dark = 1; phase = 'up'; } // a bout has begun, or was left
    aside(dt); const w = wanted(), key = w ? JSON.stringify(w) : '';
    if (key !== going) { going = key; phase = 'down'; swap = below(w) && below(now) && !calm(); if (now) now.soft = swap; if (still || S.cut || (!now && !seen)) dark = 1; }
    if (phase === 'down') { dark = Math.min(1, dark + dt / (swap ? DOWN * 0.6 : DOWN)); if (dark >= 1) { const at = t, first = !begun; phase = 'up'; out(); if (w) enter(w); if (swap && now) { if (now.name === 'choose') t = at; now.soft = true; } if (S.cut || still || first) dark = 0; /* first: the picture of the loading lies over it still and is the same */ S.cut = swap = false; begun = true; } } else if (dark > 0) dark = Math.max(0, dark - dt / UP);
    seen = true; const black = swap || now?.soft ? 0 : dark, o = String(black ? ease(black) : 0); if (veil.style.opacity !== o) veil.style.opacity = o; if (veil.hidden !== !black) veil.hidden = !black; /* setting it again wakes the watchers of kit.js */ if (now?.soft && !dark) now.soft = false; if (!now) return; t += dt; now.dt = dt; if (now.air) now.air.userData.dim.value = now.soft ? 1 - 0.85 * ease(dark) : 1; look(); if (now.own) edges();
    if (now.end) for (const a of actors()) { const m = a.man, to = (m.x - now.at[0]) * Math.sin(now.a) + (m.z - now.at[2]) * Math.cos(now.a); if (m !== now.man && a.root && to > (m === ctx.fight?.foe?.man ? 1 : 0.25) && to < 6) a.show(false); } // nobody walks between him and the eye; arena.js shows them again in every picture
    if (now.kind === 'dead') { for (const a of actors()) if (a.root && a.man !== now.man && Math.hypot(a.man.x - now.at[0], a.man.z - now.at[2]) < 9) a.show(false); for (const m of hidden) m.visible = true; hidden = []; bury(); }
    if (men.length) { for (const a of actors()) { const on = men.some((p) => p.hero === a); if (!on && a.root) { a.show(false); } } for (const p of men) live(p, dt); }
  }
  const safe = (dt) => { try { update(dt); } catch (e) { console.error('The camera behind the screens has stopped:', e); try { out(); } catch { /* as it is */ } dark = 0; stop(); } }; ctx.updates.push(safe);
  function stop() { const i = ctx.updates.indexOf(safe); if (i >= 0) ctx.updates.splice(i, 1); out(ctx.view !== mine); if (turned.mine && ctx.view === turned.mine) { ctx.view = turned.from; camera.clearViewOffset(); } if (ctx.draw !== draw) ctx.draw = draw; veil.remove(); rim?.root.remove(); }
  return S;
}
