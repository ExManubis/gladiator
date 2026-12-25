// The ways a man is sent for a film or a measurement. Each asks as the game asks: wantX, wantZ, wantYaw. No imports: film.mjs sends this text to a page.
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// the same rule as walk() in src/arena_fight.js: on towards a place, slower when it is near and while he still turns
function toward(m, x, z, top) { const dx = x - m.x, dz = z - m.z, far = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), v = Math.min(top, 0.25 + far * 1.3) * Math.min(1, Math.max(0, 1.15 - Math.abs(wrapA(yaw - m.yaw)) * 0.75)); if (far < 0.12) { m.wantX = m.wantZ = 0; return true; } m.wantYaw = far > 0.35 || m.gait ? yaw : m.wantYaw; m.wantX = Math.sin(m.yaw) * v; m.wantZ = Math.cos(m.yaw) * v; return false; }
const idle = (m) => (m.kind === 'referee' ? 'watch' : m.kind === 'attendant' ? 'stand' : null), stroll = (m) => (m.kind === 'referee' ? 'staffwalk' : m.kind === 'attendant' ? 'walk' : 'carry');
const pose = (m, p) => { if (p) m.setBase(p, 0.4); else m.guard?.(0.4); };
const start = (m, S, x, z, yaw) => { m.walks = true; m.accel = 4; m.turnRate = 3.2; pose(m, stroll(m)); m.place(x, z, yaw, 0); S.k = 0; S.at = 0; };
const ways = (list, time, more = {}) => ({ time, ...more, begin(m, S) { start(m, S, 0, more.from ?? -2.5, 0); m.accel = more.accel ?? 4; }, go(m, S) { const w = list[S.k]; if (!w) { m.wantX = m.wantZ = 0; return; } if (w.wait !== undefined) { m.wantX = m.wantZ = 0; if (w.yaw !== undefined) m.wantYaw = w.yaw; if (S.t - S.at > w.wait) { S.k++; S.at = S.t; } return; } if (toward(m, w[0], w[1], w[2] ?? 1.35)) { S.k++; S.at = S.t; } } });
export const ROUTES = {
  // comes up to the gate, slows, stops, turns to the side, goes on and stops again
  gate: ways([[0, 2.6], { wait: 1.3 }, { wait: 1.6, yaw: 1.57 }, [2.6, 2.6], { wait: 1.2 }], 11.5, { eye: [2.2, 1.66, 6.2], mid: 1 }),
  straight: ways([[0, 12]], 5, { mid: 2.5 }), slow: ways([[0, 12, 0.8]], 6), brisk: ways([[0, 14, 1.8]], 5),
  corner: ways([[0, 2], [3, 3.5], [3, 7]], 8), back: ways([[0, 1.5], { wait: 1, yaw: 3.14 }, [0, -3]], 8),
  // in guard: forward, stop, back, stop, left, stop, right, stop; always facing the same way
  guard: { time: 10, eye: [1.2, 1.66, 5], begin(m, S) { m.walks = false; m.accel = 9; m.turnRate = 6; pose(m, idle(m)); m.place(0, 0, 0, 0); }, go(m, S) { const L = [[0.4, 0, 0], [1.6, 0, 1.5], [2.2, 0, 0], [3.4, 0, -1.2], [4, 0, 0], [5.2, 1.2, 0], [5.8, 0, 0], [7, -1.2, 0], [7.6, 0, 0], [8.8, .8, .9], [99, 0, 0]], q = L.find((l) => S.t < l[0]); m.wantX = q[1]; m.wantZ = q[2]; m.wantYaw = 0; } },
};
