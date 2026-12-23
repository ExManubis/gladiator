// For the checks in node: men with the bodies and the gear of the real characters (real_gear.json), or of the people of the library (GEAR=people), and how deep a man's own leg is in his own board.
import { readFileSync } from 'node:fs'; import { man as plain, arena, fights, castOf, moves } from '../fight/setup.mjs'; const { Net } = await import('../../src/net.js');
export { arena, fights, castOf, moves }; const REAL = JSON.parse(readFileSync(new URL('real_gear.json', import.meta.url)));
export const man = (kind, o = {}) => {
  const d = REAL[kind]; if (process.env.GEAR === 'people' || !d) return plain(kind, o); const J = d.J ??= Array.from({ length: d.joints.length / 3 }, (_, i) => d.joints.slice(i * 3, i * 3 + 3)), m = new moves.HeroMan(kind, J, typeof o.gear === 'function' ? o.gear(J) : o.gear ?? { weapon: d.weapon, shield: d.shield });
  if (kind === 'retiarius') { m.thrown = new Net(m); m.hooks.push((x, dt) => m.thrown.update(dt)); } return m;
};
const LEG = [['thigh_', 'calf_', 0.35, 1, 0.082, 0.06], ['calf_', 'foot_', 0, 0.85, 0.06, 0.045]], { max, min, abs } = Math; // from, to, share of the bone that is looked at, half thickness at both ends of it; a greave adds 12 mm
const leant = (p) => { const c = Math.cos(0.384), s = Math.sin(0.384); return { ...p, n: [0, 1, 2].map((i) => p.n[i] * c - p.up[i] * s), up: [0, 1, 2].map((i) => p.up[i] * c + p.n[i] * s) }; }; // LEANT=1: the board as it was drawn until 23 December, its head 22 degrees forward
// metres that thigh, knee or shin stand out behind the inner side of the board, or less where the rim is nearer; and which: [depth, name, across, up]
export function legInBoard(m) {
  let worst = [0, '', 0, 0]; if (m.modeL !== 1 || !m.body.plate) return worst; const p = process.env.LEANT ? leant(m.body.plate) : m.body.plate, X = m.body.X, C = m.CORE, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const s of ['l', 'r']) for (const [a, b, k0, k1, r0, r1] of LEG) for (let i = 0; i <= 12; i++) {
    const k = k0 + ((k1 - k0) * i) / 12, A = C[a + s] * 3, B = C[b + s] * 3, q = [0, 1, 2].map((j) => X[A + j] + (X[B + j] - X[A + j]) * k - p.c[j]), r = r0 + (r1 - r0) * k + (s === 'l' || /thraex|hoplo/.test(m.kind) ? (a === 'calf_' ? 0.012 : 0) : 0), u = dot(q, p.ac) / p.hw, v = dot(q, p.up) / p.hh; if (abs(u) > 1 || abs(v) > 1) continue;
    const slope = Math.sqrt(1 + ((2 * p.sag * u) / p.hw) ** 2), d = min((dot(q, p.n) - (p.front - p.back - p.sag * u * u)) / slope + r, (1 - abs(u)) * p.hw + r * 0.3, (1 - abs(v)) * p.hh + r * 0.3); if (d > worst[0]) worst = [d, a + s, u, v];
  } return worst;
}
