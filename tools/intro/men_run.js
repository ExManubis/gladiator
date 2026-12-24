// The way in without its other parts: beats, the gate and the two bodies, only so that src/intro/men.js can be run and looked at. Used by men_stage.js.
export const LONG = { dark: 3, wait: 8, helmet: 6, call: 12.15, walk: 12, sand: 6 }, NAMES = Object.keys(LONG);
import { CRACK, OPENED } from "../../src/intro/beam.js";
export const OPEN = [CRACK, OPENED]; // s, as in intro.js
const cl = (x) => Math.min(1, Math.max(0, x)), swing = (u) => { const v = cl((u - 0.17) / 0.77), w = v + 0.02 * Math.sin(v * Math.PI * 5) * (1 - v), e = cl(u / 0.06); return u >= 1 ? 1 : 0.075 * e * e * (3 - 2 * e) + 0.925 * (0.7 * w * w * (3 - 2 * w) + 0.3 * w); }; // the way of the leaves in set.js
export const PLACE = { me: [53.2, -0.75], foe: [53.2, 0.75] };
export const floor = (x, z, y = 0) => (x > 60 || x < -60 ? y : x >= 47 ? 0.38 : x > 41.3 ? 0.38 - (1.05 * (47 - x)) / 5.7 : x < -41.3 ? y : -0.67);
export function clearSand(games) { games.jobs.length = 0; for (const p of games.pairs) { for (const m of p.men ?? []) { m.pair = null; m.shown = false; m.through = false; } Object.assign(p, { men: null, home: null, beaten: null, winner: null, beats: null, state: 'empty', again: Infinity }); } }
export function run({ games, me, foe, men, S, from = 'dark' }) {
  games.ground = floor; const p = games.pairs[0]; clearSand(games); p.start(me, foe, true); p.held = () => { for (const m of [me, foe]) { m.through = true; m.turnRate = 3; if (S.beat === 'walk' || S.beat === 'sand') { const z = m === me ? -0.75 : 0.75, k = m.x > 30 ? 1.25 : 0; m.walks = true; m.accel = 2.5; m.wantYaw = Math.atan2(-2, z - m.z); m.wantX = -k; m.wantZ = (z - m.z) * 0.8; } else { m.walks = false; m.wantX = m.wantZ = 0; m.wantYaw = -Math.PI / 2; } } return false; };
  const short = from === 'call', open = short ? [0.5, 3.2] : OPEN; for (const [m, q] of [[me, PLACE.me], [foe, PLACE.foe]]) { m.base = null; m.setBase(m.fork ? 'lowerFork' : 'lower'); m.place(short ? 48.4 : q[0], q[1], -Math.PI / 2, 0.38); }
  Object.assign(S, { beat: '', t: 0, short, gate: 0, at: 0, me: { man: me, kind: me.kind }, foe: { man: foe, kind: foe.kind }, bare: me.kind === 'retiarius', helmet: 0, opts: {}, eye: { x: 53.1, y: 1.98, z: -0.75 } }); men.begin(S); S.beat = from; men.beat(from, S); let over = false;
  const go = (name) => { S.beat = name; S.t = 0; men.beat(name, S); };
  return { go, get over() { return over; }, step(dt) {
    if (over) return; S.t += dt; if (S.t >= LONG[S.beat]) { const n = NAMES[NAMES.indexOf(S.beat) + 1]; if (!n) { over = true; return; } go(n); }
    if (S.beat === 'call') { S.gate = swing(Math.min(1, Math.max(0, (S.t - open[0]) / (open[1] - open[0])))); } else if (S.beat === 'walk' || S.beat === 'sand') S.gate = 1; S.eye.x = me.head[0]; S.eye.y = me.head[1]; S.eye.z = me.head[2]; games.update(dt, 0, 0, false); men.update(dt, S); } };
}
