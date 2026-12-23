// The valley and its hills: positions, terrain, streets and building plots. No three.js here, so that Node can use it.
// Model axes: x along the long axis (east-south-east), z to its right (south-south-west), y up from the pavement.
import { locate, point, CENTRE } from '../plan.js';
import { SUN } from '../spec.js';

const TAU = Math.PI * 2, R = Math.PI / 180;
// Compass bearing of the long axis, the same as for the sun (R). Used to place everything that is known by map position.
export const AXIS_MAP = SUN.axisBearing;
const AT = (bearing, d) => [d * Math.cos((bearing - AXIS_MAP) * R), d * Math.sin((bearing - AXIS_MAP) * R)]; // true bearing and metres from the centre
const CENTRE_LL = [41.89021, 12.49223]; // R  centre of the amphitheatre
export function fromMap(lat, lon) {
  const e = (lon - CENTRE_LL[1]) * 82900, n = (lat - CENTRE_LL[0]) * 111070, s = Math.sin(AXIS_MAP * R), c = Math.cos(AXIS_MAP * R);
  return [e * s + n * c, e * c - n * s];
}
export const TRUE_NORTH = Math.atan2(...[-Math.sin(AXIS_MAP * R), Math.cos(AXIS_MAP * R)]); // angle of north in the x,z plane
export const sunBearing = SUN;

export const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function random(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- hills. Heights above the pavement (about 22.5 m above the sea).
// [x, z, half length, half width, turn, height, softness]; tops: Palatine 51, Oppian 49, Caelian 48, Velia 30-34 m above the sea (R)
const HILLS = [
  [-362, 338, 170, 150, 0.35, 27, 0.22],     // Palatine
  [-262, 34, 95, 62, 1.35, 7.6, 0.5],        // Velia, crossed by the Sacred Way (plinth of the Arch of Titus 30.41 m, A)
  [-215, -120, 80, 60, 1.1, 13, 0.55],       // Velia, higher north part, cut away in 1932
  [140, -335, 270, 180, -0.45, 26, 0.25],    // Oppian
  [-110, -330, 100, 90, 0.3, 19, 0.6],       // Fagutal
  [420, -620, 360, 260, 0, 30, 0.5],         // Esquiline
  [330, 400, 300, 250, 0.7, 26, 0.45],       // Caelian
  [560, 260, 300, 260, 0, 24, 0.5],
  [560, -60, 260, 200, 0, 9, 0.8],           // ground rising along the valley to the east
  [-890, 95, 120, 90, 0.4, 24, 0.35],        // Capitol
  [-250, -860, 300, 160, 0.6, 29, 0.5],      // Viminal
  [-620, -760, 380, 150, 0.7, 34, 0.5],      // Quirinal
  [-450, 1080, 330, 260, 0, 24, 0.5],        // Aventine
  [-2050, -520, 260, 420, 0.15, 50, 0.8],    // Janiculum, a long uneven ridge
  [-2120, 60, 300, 330, -0.1, 66, 0.7],
  [-2080, 620, 280, 380, 0.2, 58, 0.8],
  [-2230, 330, 200, 900, 0.05, 40, 0.8],
  [-1500, -1750, 520, 380, 0.3, 44, 0.8],    // hills beyond the river to the north-west
  [1500, 900, 600, 420, 0.4, 22, 0.8],
  [-900, 1900, 700, 260, 0.2, 26, 0.8],
];
const LOWS = [[-640, 10, 260, 150, 0, -9.5, 0.6], [-420, 640, 420, 110, 0.55, -4, 0.7], [60, 620, 120, 260, 0.2, -3, 0.9]]; // Forum, Circus valley
const blob = (h, x, z) => { const c = Math.cos(h[4]), s = Math.sin(h[4]), dx = x - h[0], dz = z - h[1], u = (dx * c + dz * s) / h[2], v = (-dx * s + dz * c) / h[3], q = (u ** 4 + v ** 4 + 1.6 * u * u * v * v) ** 0.25; return 1 - smooth(1 - h[6] * 0.6, 1 + h[6], q); };

// ---------------------------------------------------------------- monuments: centre, half sizes, turn, level of the ground pad
const P = (n, x, z, hw, hl, rot, y, blend = 8, wall = false) => ({ n, x, z, hw, hl, rot, y, blend, wall }); // wall: a terrace with walls of its own; the ground stays below it
export const CLAUDIUM = P('claudium', ...AT(162, 305), 90, 100, TRUE_NORTH + Math.PI / 2, 4, 26);  // R  bearing 162, about 305 m, low precision; 180 x 200 m
export const BATHS = P('baths', 22, -208, 66, 62, 0, 18, 5);                                       // R  18 m above the square; S plan
export const STAIR_T = P('stairT', 22, -127, 67, 19, 0, 0, 1);
export const LUDUS = P('ludus', 208, -12, 57, 45, -0.17, 0.4, 14);                                 // S  outline and turn
export const GOLDEN = P('golden', 218, -205, 112, 26, -26 * R, 15, 14, true);                            // R  wing on the Oppian, bearing about 84
export const VESTIBULE = P('vestibule', -211, 3, 60, 46, 0, 9, 10, true);                                // R  site of the later temple of Venus and Roma
export const COLOSSUS = [-214, 3];                                                                 // S  exact spot unknown
export const ARCH_TITUS = P('archTitus', ...fromMap(41.890717, 12.488585), 9, 9, 0.12, 7.9, 10);   // A  position and level
export const VIGNA = P('vigna', -262, 214, 62, 74, TRUE_NORTH + Math.PI / 2 + 0.1, 24, 14, true);         // R  north-east terrace of the Palatine
export const PALACE = P('palace', -398, 356, 98, 92, TRUE_NORTH + Math.PI / 2 - 0.55, 28, 20, true);       // R
export const FORUM = P('forum', -600, 6, 175, 74, 0.1, -9.5, 60);                                   // R  outline only
export const PEACE = P('peace', ...fromMap(41.8923, 12.4869), 62, 52, 0.12, -5, 25);                // R
export const META = [-122, 62];                                                                    // R  within a few metres
export const PADS = [CLAUDIUM, BATHS, STAIR_T, LUDUS, GOLDEN, VESTIBULE, ARCH_TITUS, VIGNA, PALACE, FORUM, PEACE];
// ground kept low in front of the terraces
const LOW = [P('', -134, 0, 20, 52, 0, 0, 14), P('', -205, 178, 70, 26, VIGNA.rot, 5, 40), P('', -152, 215, 34, 60, VIGNA.rot, 2, 40)];
export const inPad = (p, x, z, grow = 0) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = x - p.x, dz = z - p.z; return Math.max(Math.abs(dx * c + dz * s) - p.hw, Math.abs(-dx * s + dz * c) - p.hl) - grow; };

const START = [...point(CENTRE[69], -32)].filter((_, i) => i !== 1); // the first view of the walk stands here
export const outside = (x, z) => -locate(x, z).d;   // metres outside the wall face
export const PAVED = 1.445 + 17.5;                  // edge of the travertine pavement
export function height(x, z) {
  let s = 0; for (const h of HILLS) { const b = blob(h, x, z) * h[5]; if (b > 0) s += b ** 4; }
  let y = s ** 0.25; for (const h of LOWS) y += blob(h, x, z) * h[5];
  const far = Math.hypot(x, z); if (far > 420) y += smooth(420, 1400, far) * (3.2 * Math.sin(x * 0.0121 + 1.3) * Math.cos(z * 0.0093) + 1.9 * Math.sin(x * 0.021 - z * 0.027) + 5 * smooth(1500, 2000, far) * Math.sin(z * 0.0071 + 2) * Math.cos(z * 0.0029)); // S  gentle folds, so that no skyline is a ruler line
  y *= smooth(PAVED + 6, PAVED + 60, outside(x, z));
  for (const p of PADS) { const d = inPad(p, x, z); if (p.wall) { if (d < 2) y = Math.min(y, p.y - 1.2); } else if (d < p.blend) y += (p.y - y) * (1 - smooth(0, p.blend, d)); }
  for (const p of LOW) { const d = inPad(p, x, z); if (d < p.blend) y += (Math.min(y, p.y) - y) * (1 - smooth(0, p.blend, d)); }
  return y - 0.04;
}

// ---------------------------------------------------------------- streets: points, width
export const RING_ROAD = [PAVED, PAVED + 11];       // S  basalt road round the square
export const ROADS = [
  { n: 'Sacra Via', w: 11, p: [[-118, 70], [-160, 66], [-215, 63], [-270, 58], [ARCH_TITUS.x, ARCH_TITUS.z], [-350, 46], [-470, 30], [-640, 10]] },
  { n: 'Via Triumphalis', w: 11, p: [[-112, 78], [-104, 120], [-84, 190], [-45, 300], [5, 430], [50, 600], [80, 900]] },
  { n: 'Via Labicana', w: 8, p: [[112, -58], [150, -78], [230, -112], [330, -150], [430, -190], [620, -260], [900, -330]] },
  { n: 'Via Caelimontana', w: 7, p: [[122, 40], [165, 52], [240, 44], [330, 8], [457, -42], [640, -90], [900, -150]] },
  { n: 'Vicus Capitis Africae', w: 6, p: [[256, 42], [274, 90], [306, 180], [346, 290], [372, 430], [395, 700]] },
  { n: 'Clivus Scauri', w: 5, p: [[-6, 106], [8, 150], [38, 240], [72, 330], [100, 372], [200, 400], [330, 400]] },
  { n: 'Carinae', w: 6, p: [[-84, -84], [-100, -130], [-128, -200], [-170, -290], [-215, -400], [-260, -560], [-300, -800]] },
  { n: 'Clivus Oppius', w: 5, p: [[100, -78], [116, -120], [108, -170], [104, -260], [60, -330], [-60, -400], [-215, -430]] },
  { n: 'Esquiline street', w: 6, p: [[104, -262], [240, -300], [360, -300], [520, -360], [800, -480]] },
  { n: 'Palatine foot', w: 5, p: [[-303, 60], [-318, 110], [-350, 180], [-420, 230]] },
  { n: 'Argiletum', w: 7, p: [[-215, -400], [-330, -330], [-450, -230], [-560, -110], [-640, 0]] },
  { n: 'Subura', w: 6, p: [[-215, -430], [-60, -520], [120, -600], [330, -700]] },
];
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), Math.atan2(dz, dx)]; }
export function road(x, z) { // [distance to the edge of the nearest street (negative on it), its direction]
  let best = [1e9, 0]; for (const r of ROADS) for (let i = 1; i < r.p.length; i++) { const q = segDist(x, z, r.p[i - 1], r.p[i]); if (q[0] - r.w / 2 < best[0]) best = [q[0] - r.w / 2, q[1]]; }
  return best;
}

// ---------------------------------------------------------------- plots. kind: 0 close, 1 middle, 3 plain, 2 far. The front faces local +z.
export const NEAR = 72, STREETS = 250, MID = 560, FAR = 1350;    // metres from the centre of the arena (near: from the wall of the amphitheatre)
// Close house types: front, depth, storeys above the shops, extras. The geometry is made from the same list.
// split: [share of the front, storeys of the second block, how far it stands back]
export const TYPES = [
  { w: 17, d: 14, f: 3, wall: 'plaster', balcony: 1, split: [0.64, 2, 0] }, { w: 22, d: 16, f: 3, wall: 'mixed', balcony: 1 }, { w: 14, d: 13, f: 2, wall: 'plaster', hip: true }, { w: 19, d: 15, f: 4, wall: 'plaster', arch: true, split: [0.7, 3, 0.8] },
  { w: 26, d: 23, f: 3, wall: 'brick', court: true }, { w: 12, d: 12, f: 3, wall: 'plaster', balcony: 2 }, { w: 16, d: 14, f: 2, wall: 'plaster', flat: true }, { w: 24, d: 14, f: 2, wall: 'plaster', arch: true, balcony: 1, split: [0.58, 1, 0] },
  { w: 13, d: 15, f: 4, wall: 'plaster' }, { w: 28, d: 24, f: 2, wall: 'plaster', court: true }, { w: 10, d: 11, f: 1, wall: 'plaster' }, { w: 18, d: 12, f: 3, wall: 'mixed', loggia: true, split: [0.6, 2, 0] },
];
export const houseHeight = (t) => 4.4 + t.f * 3.15;
// Slow (some seconds): the result is stored in plots.js by tools/city_plots.js. Run that after any change in this file.
export function plots() {
  const rnd = random(95), out = [], cell = 40, hash = new Map(), key = (i, j) => i * 4096 + j;
  const corners = (o, g = 0) => { const c = Math.cos(o.rot), s = Math.sin(o.rot), a = o.w / 2 + g, b = o.d / 2 + g; return [[a, b], [-a, b], [-a, -b], [a, -b]].map(([u, v]) => [o.x + u * c - v * s, o.z + u * s + v * c]); };
  const hits = (a, b) => { // separating axes for two turned rectangles
    const dx = b.x - a.x, dz = b.z - a.z, rr = (a.w + a.d + b.w + b.d) / 2; if (dx * dx + dz * dz > rr * rr) return false;
    for (const t of [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2]) { const c = Math.cos(t), s = Math.sin(t), e = (o) => (o.w / 2) * Math.abs(Math.cos(o.rot) * c + Math.sin(o.rot) * s) + (o.d / 2) * Math.abs(-Math.sin(o.rot) * c + Math.cos(o.rot) * s); if (Math.abs(dx * c + dz * s) > e(a) + e(b) - 0.02) return false; }
    return true;
  };
  const free = (o, ringEdge = RING_ROAD[1] + 1.2) => {
    for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const c = Math.cos(o.rot), s = Math.sin(o.rot), x = o.x + (u / 4) * o.w * c - (v / 4) * o.d * s, z = o.z + (u / 4) * o.w * s + (v / 4) * o.d * c; if (outside(x, z) < ringEdge || road(x, z)[0] < 0.9 || Math.hypot(x - META[0], z - META[1]) < 17 || Math.hypot(x - START[0], z - START[1]) < 11) return false; for (const p of PADS) if (inPad(p, x, z) < 3) return false; if ((x > 118 && x < 160 && z > -58 && z < 34) || (x < -112 && x > -160 && z > -58 && z < 60)) return false; if (x < -128 && x > -300 && z > 40 && z < 92 && u * v === 0) { /* keep the view up the Sacred Way open */ if (z < 82) return false; } }
    const i0 = Math.floor(o.x / cell), j0 = Math.floor(o.z / cell); for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) for (const q of hash.get(key(i, j)) ?? []) if (hits(o, q)) return false;
    return true;
  };
  const put = (o) => { const ys = corners(o).map((p) => height(...p)); o.rise = Math.max(...ys) - Math.min(...ys); o.y = height(o.x - Math.sin(o.rot) * o.d / 2, o.z + Math.cos(o.rot) * o.d / 2); if (o.rise > 7) return false; out.push(o); const k = key(Math.floor(o.x / cell), Math.floor(o.z / cell)); hash.has(k) ? hash.get(k).push(o) : hash.set(k, [o]); return true; };
  const kindAt = (x, z) => (outside(x, z) < NEAR ? 0 : Math.hypot(x, z) < STREETS ? 1 : Math.hypot(x, z) < MID ? 3 : 2);
  const tryPlot = (x, z, rot, side = 0) => { // side: x,z is the middle of the front edge
    const kind = kindAt(x, z), order = [...TYPES.keys()].map((t) => [TYPES[t].w * TYPES[t].d * (0.35 + rnd()), t]).sort((a, b) => b[0] - a[0]).map((v) => v[1]);
    for (const t of side ? order.slice(0, 7) : rnd() < 0.55 ? order.slice(0, 6) : order.slice(3)) { const T = TYPES[t], sc = 0.92 + rnd() * 0.18, sy = 0.86 + rnd() * 0.24, w = T.w * sc, d = T.d * sc, o = { kind, t, rot, w, d, h: houseHeight(T) * sy, sx: sc, sy, seed: rnd(), x: x + (side ? (d / 2) * Math.sin(rot) : 0), z: z - (side ? (d / 2) * Math.cos(rot) : 0) }; if (free(o)) return put(o) ? o : null; }
    return null;
  };
  // round the square
  for (let a = 0; a < 720; a++) { const phi = (a / 720) * TAU, q = ringPoint(phi, RING_ROAD[1] + 1.6); tryPlot(q[0], q[1], phi + Math.PI / 2, 1); }
  // along the streets, both sides
  for (const r of ROADS) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let s = 2; s < l; s += 3) for (const q of [-1, 1]) { const x = a[0] + ((b[0] - a[0]) * s) / l - Math.sin(t) * q * (r.w / 2 + 1.3), z = a[1] + ((b[1] - a[1]) * s) / l + Math.cos(t) * q * (r.w / 2 + 1.3); if (Math.hypot(x, z) < MID) tryPlot(x, z, q > 0 ? t + Math.PI : t, 1); } }
  // behind them
  for (let j = -MID; j < MID; j += 9) for (let i = -MID; i < MID; i += 9) { const x = i + rnd() * 6, z = j + rnd() * 6; if (Math.hypot(x, z) > MID || green(x, z) > 0.5) continue; const d = road(x, z); if (d[0] < 6) continue; tryPlot(x, z, d[1] + (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - 0.5) * 0.05); }
  // far quarters, one instance for each block
  for (let j = -FAR; j < FAR; j += 31) for (let i = -FAR; i < FAR; i += 31) { const x = i + rnd() * 14, z = j + rnd() * 14, r = Math.hypot(x, z); if (r < MID - 8 || r > FAR || road(x, z)[0] < 9 || rnd() < 0.08 || Math.hypot(x + 890, z - 95) < 70 || PADS.some((p) => inPad(p, x, z) < 14)) continue; const o = { kind: 2, t: Math.floor(rnd() * 4), rot: Math.round((Math.sin(x * 0.004) + Math.cos(z * 0.005)) * 4) * 0.3 + (rnd() < 0.5 ? 0 : Math.PI / 2), w: 18 + rnd() * 10, d: 14 + rnd() * 9, h: 8 + rnd() * 10, seed: rnd(), x, z }; o.y = height(x, z); o.rise = 2; out.push(o); }
  return out;
}
export function ringPoint(phi, dist) { // point outside the wall, by the direction of its normal
  let lo = 60, hi = 200; const c = Math.cos(phi), s = Math.sin(phi); for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (outside(m * c, m * s) < dist) lo = m; else hi = m; } return [lo * c, lo * s];
}
// Gardens: 1 where there are trees instead of houses
const GARDENS = [P('', CLAUDIUM.x, CLAUDIUM.z, 88, 98, CLAUDIUM.rot, 0), P('', 262, -212, 160, 60, -26 * R, 0), P('', -258, 212, 72, 84, VIGNA.rot, 0), P('', -398, 356, 116, 110, PALACE.rot, 0), P('', -205, -100, 62, 38, 0.2, 0), P('', 22, -235, 80, 105, 0, 0), P('', 430, 470, 90, 70, 0.4, 0), P('', -170, 236, 46, 90, -0.25, 0)];
export function green(x, z) { let g = 0; for (const p of GARDENS) g = Math.max(g, 1 - smooth(-3, 6, inPad(p, x, z))); return g; }
