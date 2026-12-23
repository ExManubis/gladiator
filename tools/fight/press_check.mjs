// From the press to the picture: how long does it take until the player SEES that his man obeys? Every action, in his own view, at 60 pictures a second, without a browser.
// delay_check.mjs measures the man of the fight. This one measures what stands on the screen: the arm, the blade and the board that src/own places for his eye, and the way his eye goes.
// node tools/fight/press_check.mjs [men, or all] [actions, or all]      ROOT: another copy of the project, to compare. CURVE=1: the way of each, picture by picture. CHECK=1: fails when a target is missed
// Each action is played twice from the same start, with the press and without it. What differs is the answer. In points of a screen 1080 high:
//   first: milliseconds to a picture that differs by 6 points; clear: by 40; half, most: until half and nine tenths of the furthest way that the answer goes in the first 0.6 s
// The picture in which the press is read counts as 17: it is shown one picture later.
import { ROOT, stage, THREE } from './own_stage.mjs';
const E = process.env, { setSeed } = await import(new URL('src/arena_man.js', ROOT)), [who = 'all', acts = 'all'] = process.argv.slice(2), MEN = who === 'all' ? ['murmillo', 'thraex', 'secutor', 'retiarius'] : who.split(','), DT = 1 / 60, SPAN = 36, H = 1080, FIRST = 6, CLEAR = 40;
// what the hands do: frame 0 is the press. was: what they did before it
const tap = (k, n = 4) => (i, t) => { if (t === 0) i.down(k); if (t === n) i.up(k); }, hold = (k) => (i, t) => { if (t === 0) i.down(k); }, flick = (x, y) => (i, t) => { if (t >= -3 && t < 1) i.turn(x, y); if (t === 0) i.down('Left'); if (t === 4) i.up('Left'); };
const ACTS = {
  'cut, no flick': { do: tap('Left') }, 'cut to the left': { do: flick(-0.02, 0), idle: flick0(-0.02, 0) }, 'cut to the right': { do: flick(0.02, 0), idle: flick0(0.02, 0) }, 'cut down': { do: flick(0, 0.024), idle: flick0(0, 0.024) }, 'cut up': { do: flick(0, -0.024), idle: flick0(0, -0.024) },
  thrust: { do: tap('KeyE') }, 'held cut': { do: hold('Left') }, 'let go': { was: hold('Left'), do: (i, t) => { if (t === 0) i.up('Left'); }, before: 40 },
  'shield up': { do: hold('Right') }, 'shield down': { was: hold('Right'), before: 45, do: (i, t) => { if (t === 0) i.up('Right'); } },
  'cut out of the shield': { was: hold('Right'), before: 45, do: (i, t) => { if (t === 0) { i.up('Right'); i.down('Left'); } if (t === 4) i.up('Left'); } }, 'shield after a cut': { was: tap('Left'), before: 32, do: hold('Right') }, 'second cut': { was: tap('Left'), before: 26, do: tap('Left') },
  forward: { do: hold('KeyW'), eye: 1 }, back: { do: hold('KeyS'), eye: 1 }, right: { do: hold('KeyD'), eye: 1 }, 'stop walking': { was: hold('KeyW'), before: 50, do: (i, t) => { if (t === 0) i.up('KeyW'); }, eye: 1 }, 'turn about': { was: hold('KeyD'), before: 45, do: (i, t) => { if (t === 0) { i.up('KeyD'); i.down('KeyA'); } }, eye: 1 },
  'quick step': { do: (i, t) => { if (t === 0) i.down('Space'); if (t === 4) i.up('Space'); }, eye: 1 }, shove: { do: tap('KeyF'), not: ['retiarius'] }, net: { do: hold('KeyF'), only: ['retiarius'] }, look: { do: (i, t) => { if (t >= 0) i.turn(0.02, 0); }, eye: 1 },
};
function flick0(x, y) { return (i, t) => { if (t >= -3 && t < 1) i.turn(x, y); }; }
const V = new THREE.Vector3(), M = new THREE.Matrix4();
// where it all stands on the screen. Things beside the picture count as at its edge, or a hand that nobody sees would count as an answer
function marks(S) {
  const { camera: c, hero: h, f } = S; c.fov = f.view.fov; c.aspect = 16 / 9; c.updateProjectionMatrix(); c.updateMatrixWorld(true); h.root.updateMatrixWorld(true); const out = {}, put = (n) => { V.applyMatrix4(c.matrixWorldInverse); if (V.z > -0.05) V.z = -0.05; V.applyMatrix4(c.projectionMatrix); const x = Math.max(-1.1, Math.min(1.1, V.x)), y = Math.max(-1.1, Math.min(1.1, V.y)); out[n] = [(x * H * 16) / 18, (y * H) / 2]; };
  const w = h.hold.weapon; if (w) { M.copy(w.o.matrixWorld); const b = w.box; for (const [n, k] of [['point', b.max.z], ['blade', b.max.z * 0.5]]) { V.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, k).applyMatrix4(M); put(n); } } V.setFromMatrixPosition(h.b.B.hand_r.matrixWorld); put('fist');
  const s = h.hold.shield; if (s && h.man.modeL === 1) { const b = s.box; for (const [n, x, y] of [['rim', 0, 1], ['right edge', 1, 0.6], ['left edge', -1, 0.6]]) { V.set(x < 0 ? b.min.x : x > 0 ? b.max.x : (b.min.x + b.max.x) / 2, b.max.y * y, x ? b.min.z : b.max.z).applyMatrix4(s.o.matrixWorld); put(n); } }
  const m = f.foe.man; V.set(S.spot[0], S.spot[1], S.spot[2]); put('world'); void m; return out;
}
const KEYS = ['point', 'blade', 'fist', 'rim', 'right edge', 'left edge', 'world'];
function run(S, kind, act, press) {
  const { f } = S; if (f.mode !== 'off') f.leave(); S.again(); setSeed(11); f.start(kind, 1); f.settings.assist = false; f.bout.minds[f.bout.minds.findIndex(Boolean)] = { think() { const e = f.foe, m = e.man, q = f.me.man; Object.assign(e.order, { yaw: Math.atan2(q.x - m.x, q.z - m.z), pitch: -0.1, right: 0, forward: 0, cover: false, strike: false, line: null, net: false, bash: false, dash: false }); } };
  for (let i = 0; i < 900 && f.bout.state !== 'fight'; i++) S.go(DT); const face = () => { const e = f.foe.man, v = f.view, d = Math.atan2(-(e.x - v.eye.x), -(e.z - v.eye.z)) - v.yaw; f.input.turn(-(d - Math.PI * 2 * Math.round(d / Math.PI / 2)), v.pitch + 0.1); }; for (let i = 0; i < 50; i++) { face(); S.go(DT); } const n = act.before ?? 6, e = f.foe.man; S.spot = [e.x, e.y + 1.4, e.z]; const L = [];
  for (let t = -n; t < SPAN; t++) { act.was?.(f.input, t + n); if (press) act.do(f.input, t); else act.idle?.(f.input, t); S.go(DT); if (t >= -1) L.push(marks(S)); } f.input.clear(); return L;
}
let bad = 0; const T0 = performance.now(), WANT = { first: 34, clear: 100 }, SLOW = { net: 1, 'held cut': 1 };
for (const kind of MEN) {
  const S = await stage(kind); console.log(`${kind.padEnd(24)} first  clear   half   most   how far   what moves first`);
  for (const [name, act] of Object.entries(ACTS)) {
    if ((acts !== 'all' && !acts.split(',').includes(name)) || act.not?.includes(kind) || (act.only && !act.only.includes(kind)) || (/shield/.test(name) && kind === 'retiarius')) continue; const A = run(S, kind, act, false), B = run(S, kind, act, true), way = A.slice(1).map((a, i) => { let most = 0, what = ''; for (const k of KEYS) if (a[k] && B[i + 1][k]) { const d = Math.hypot(...[0, 1].map((c) => a[k][c] - A[0][k][c] - B[i + 1][k][c] + B[0][k][c])); /* since the picture before the press: he does not stand to a hair as he did the last time */ if (d > most) { most = d; what = k; } } return [most, what]; });
    const top = Math.max(...way.map((w) => w[0])), at = (v) => { const i = way.findIndex((w) => w[0] >= v); return i < 0 ? null : (i + 1) * 1000 * DT; }, ms = (v) => (v === null ? '-' : v.toFixed(0)).padStart(6), first = at(FIRST), clear = at(CLEAR), i = way.findIndex((w) => w[0] >= FIRST);
    const miss = first === null || first > WANT.first || (!SLOW[name] && (clear === null || clear > WANT.clear)); if (miss) bad++; console.log(`  ${name.padEnd(22)}${ms(first)} ${ms(clear)} ${ms(at(top * 0.5))} ${ms(at(top * 0.9))}   ${top.toFixed(0).padStart(5)}     ${i < 0 ? '' : way[i][1]}${miss ? '   SLOW' : ''}`); if (E.CURVE) console.log(`      ${way.slice(0, 30).map((w) => w[0].toFixed(0)).join(' ')}`);
  }
}
console.log(`${((performance.now() - T0) / 1000).toFixed(0)} s`); if (bad) console.log(`${bad} too slow: first ${WANT.first} ms, clear ${WANT.clear} ms`); else console.log('ok press'); process.exit(E.CHECK && bad ? 1 : 0);
