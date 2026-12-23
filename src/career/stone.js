// The gravestone of a dead gladiator, cut stroke by stroke and lit. slab(e, { width }) gives a canvas at once; it is drawn when the picture of the stone is there (canvas.ready), without it on a plain stone.
//
// What stands on it and why. A: seen on stones of the time, R: seen on later stones or argued, S: our guess.
//   DIS MANIBVS   usual in Rome under the Flavians, more often written out than later, when D M took over. R
//   the name      in the dative, "for Hilarus": from the Flavians on the rule in Rome and Italy, the nominative is the rule in Spain. Arms and origin follow the name. A
//   NATIONE SYRO  origin with natione and an adjective (Flamma: nat Syrus). A Roman has a home, not a nation: DOMO ROMA. R
//   PVGNAVIT, VICIT, STANS, MISSVS   fought, won, a draw, let go: the words of Flamma's stone, CIL X 7297, the only stone with missus in full use. R
//   VIXIT ANNIS   the form of Rome and Italy. The count is rounded on many stones; here it is his age. A
//   CONIVNX       (also written coniux), not contubernalis: a slave had no lawful marriage, yet on the stones of gladiators coniunx stands 21 to 24 times and contubernalis twice (Orpheus, Pompeius Martialis, both Nimes). A
//   FAMILIA, AMATORES HVIVS   the troop, and the men who loved his fights (Glauco, Verona, CIL V 3466; Urbicus, CIL V 5933). R
//   BENE MERENTI FECIT   the commonest end. A       Numbers: IIII, VIIII, XXXX, never IV, IX, XL. A
//   The palm      prizes stand on many stones in Italy; cut only for a man who won. That this man had one is S. No portrait, no curse, no word of a child whose name we do not know.
// Sources: A. Ceballos Hornero, Epitafios latinos de gladiadores en el Occidente romano, Veleia 20, 2003, ojs.ehu.eus/index.php/Veleia/article/view/5401 · A. Cidoncha Redondo on the partners of gladiators, 2017, ucm.es (106-2017-05-02-11) · Flamma: en.wikipedia.org/wiki/Flamma · career-1-record.md, 7.
import { loadPicture } from '../assets.js';

// ---- the words
const OWN = { Princeps: 'Principi', Nobilior: 'Nobiliori', Crescens: 'Crescenti', Advolans: 'Advolanti', Atlans: 'Atlanti', Anteros: 'Anteroti', Eleuther: 'Eleuthero', Phaeder: 'Phaedro', Mycter: 'Mycteri', Amon: 'Amoni', Viriotas: 'Viriotae' };
export const dative = (n) => OWN[n] ?? (/us$/.test(n) ? n.replace(/us$/, 'o') : /a$/.test(n) ? `${n}e` : /ax$/.test(n) ? n.replace(/x$/, 'ci') : /o$/.test(n) ? `${n}ni` : n);
const ARMS = { murmillo: 'MVRMILLONI', thraex: 'THRAECI', secutor: 'SECVTORI', retiarius: 'RETIARIO', hoplomachus: 'HOPLOMACHO' };
const HOME = { Sarmatian: 'NATIONE SARMATAE', Suebian: 'NATIONE SVEBO', Italian: 'NATIONE ITALO', Greek: 'NATIONE GRAECO', Syrian: 'NATIONE SYRO', Campanian: 'NATIONE CAMPANO', Spaniard: 'NATIONE HISPANO', Roman: 'DOMO ROMA' };
export const numeral = (n) => [[100, 'C'], [50, 'L'], [10, 'X'], [5, 'V'], [1, 'I']].reduce((s, [v, c]) => { while (n >= v) { s += c; n -= v; } return s; }, '');
const cut = (t) => t.normalize('NFD').toUpperCase().replace(/U/g, 'V').replace(/J/g, 'I').replace(/[^A-Z ]/g, '');
export function words(e) { // [text, height of the letters against the common line]
  const l = [['DIS MANIBVS', 0.86], [cut(dative(e.name)), 1.62], [ARMS[e.kind] ?? cut(e.kind), 1.04]], n = (w, x) => (x ? [`${w} ${numeral(x)}`] : []);
  if (HOME[e.from]) l.push([HOME[e.from], 0.92]);
  const deeds = [...n('PVGNAVIT', e.fights), ...n('VICIT', e.wins), ...n('STANS', e.drawn), ...n('MISSVS', e.released)]; for (let i = 0; i < deeds.length; i += 2) l.push([deeds.slice(i, i + 2).join(' '), 0.92]);
  l.push([`VIXIT ANNIS ${numeral(e.years)}`, 0.92]);
  const by = { partner: `${cut(e.partner ?? '')} CONIVNX`.trim(), comrades: 'FAMILIA', admirers: 'AMATORES HVIVS' }[e.by]; if (by) l.push([by, 0.96], [`BENE MERENTI ${e.by === 'admirers' ? 'FECERVNT' : 'FECIT'}`, 0.8]);
  return l;
}

// ---- the letters, height 1, foot at 0. Each stroke is a valley: x, y, half width at both ends. T thick, H hair
const T = 0.07, H = 0.042, F = 0.075, line = (x, y, u, v, a = T, b = a) => [x, y, u, v, a, b];
const foot = (x, y, up, w = T, s = F) => { const k = up ? 1 : -1, e = w + s; return [line(x - e, y + k * 0.008, x, y + k * 0.03, 0.01, 0.034), line(x, y + k * 0.03, x + e, y + k * 0.008, 0.034, 0.01), line(x - w * 0.2, y + k * 0.13, x - e * 0.72, y + k * 0.012, w * 0.75, 0.012), line(x + w * 0.2, y + k * 0.13, x + e * 0.72, y + k * 0.012, w * 0.75, 0.012)]; }; // a foot widens to both sides and ends flat on the line
const stem = (x, w = T, a = 0, b = 1) => [line(x, a, x, b, w), ...foot(x, a, true, w), ...foot(x, b, false, w)];
const arm = (x, y, u, d, w = H, s = 0.075) => [line(x, y, u - 0.02, y, w, w), line(u - 0.035, y, u + 0.012, y + d * s, w, 0.007)]; // an arm with its beak
const round = (cx, cy, rx, ry, from, to, thick = T * 1.08, thin = H * 0.9, tilt = 0.22) => { const n = Math.max(6, Math.ceil(Math.abs(to - from) / 0.2)), p = (i) => { const t = from + (to - from) * i / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t), thin + (thick - thin) * Math.abs(Math.cos(t + tilt)) ** 1.5]; }, l = []; for (let i = 0; i < n; i++) { const [a, b, c] = p(i), [d, e, f] = p(i + 1); l.push([a, b, d, e, c, f]); } return l; };
const snake = (p) => { const l = [], g = (i, t, k) => { const [a, b, c, d] = [-1, 0, 1, 2].map((o) => p[Math.min(p.length - 1, Math.max(0, i + o))][k]); return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); }; for (let i = 0; i < p.length - 1; i++) for (let q = 0; q < 3; q++) { const [a, b] = [q / 3, (q + 1) / 3].map((t) => [0, 1, 2].map((k) => g(i, t, k))); l.push([a[0], a[1], b[0], b[1], a[2], b[2]]); } return l; }; // a curve through points: x, y, half width
const P = Math.PI, bowl = (x, y, rx, ry) => [line(x, y + ry, x + rx * 0.3, y + ry, H), line(x, y - ry, x + rx * 0.3, y - ry, H), ...round(x + rx * 0.3, y, rx * 0.7, ry, -P / 2, P / 2, T * 1.1, H, 0)];
export const LETTERS = { // width, strokes
  A: [0.86, [line(0.1, 0.05, 0.42, 0.97, H * 1.1, H), line(0.4, 0.99, 0.75, 0.07, T * 0.8, T * 1.05), line(0.2, 0.34, 0.63, 0.34, H * 0.85), ...foot(0.09, 0, true, H), ...foot(0.77, 0, true, T, 0.075)]],
  B: [0.6, [...stem(0.12), ...bowl(0.12, 0.745, 0.36, 0.215), ...bowl(0.12, 0.285, 0.42, 0.245)]],
  C: [0.76, [...round(0.46, 0.5, 0.39, 0.475, 0.85, P * 2 - 0.8), line(0.7, 0.86, 0.735, 0.74, H, 0.006), line(0.7, 0.87, 0.725, 0.95, H * 0.8, 0.006)]],
  D: [0.82, [...stem(0.12), ...bowl(0.12, 0.5, 0.62, 0.462)]],
  E: [0.55, [...stem(0.12), ...arm(0.12, 0.962, 0.48, -1), ...arm(0.12, 0.52, 0.42, -0.7), ...arm(0.12, 0.038, 0.5, 1)]],
  F: [0.52, [...stem(0.12), ...arm(0.12, 0.962, 0.48, -1), ...arm(0.12, 0.5, 0.41, -0.7)]],
  G: [0.8, [...round(0.46, 0.5, 0.39, 0.475, 0.85, P * 2 - 0.75), line(0.7, 0.86, 0.735, 0.74, H, 0.006), line(0.71, 0.1, 0.71, 0.4, T * 0.9), ...foot(0.71, 0.47, false, T * 0.9, 0.07)]],
  H: [0.84, [...stem(0.12), ...stem(0.72), line(0.12, 0.51, 0.72, 0.51, H)]], I: [0.24, stem(0.12)],
  K: [0.7, [...stem(0.12), line(0.15, 0.46, 0.55, 0.95, H, H), line(0.27, 0.58, 0.61, 0.06, T * 0.8, T), ...foot(0.57, 1, false, H, 0.07), ...foot(0.63, 0, true, T, 0.07)]],
  L: [0.53, [...stem(0.12), ...arm(0.12, 0.038, 0.49, 1, H, 0.1)]],
  M: [0.98, [line(0.12, 0.05, 0.22, 0.95, H), line(0.22, 0.97, 0.49, 0.05, T), line(0.49, 0.04, 0.76, 0.96, H), line(0.76, 0.97, 0.87, 0.07, T), ...foot(0.11, 0, true, H), ...foot(0.88, 0, true, T, 0.07), line(0.23, 0.94, 0.13, 0.988, T * 0.7, 0.007), line(0.76, 0.94, 0.86, 0.988, T * 0.7, 0.007)]],
  N: [0.86, [line(0.13, 0.05, 0.13, 0.95, H), line(0.13, 0.96, 0.73, 0.05, T), line(0.73, 0.04, 0.73, 0.95, H), ...foot(0.13, 0, true, H), ...foot(0.73, 1, false, H), line(0.14, 0.94, 0.03, 0.988, T * 0.6, 0.007)]],
  O: [0.9, round(0.45, 0.5, 0.39, 0.475, 0, P * 2)], Q: [0.9, [...round(0.45, 0.5, 0.39, 0.475, 0, P * 2), line(0.5, 0.05, 0.98, -0.17, T * 0.9, 0.008)]],
  P: [0.57, [...stem(0.12), ...bowl(0.12, 0.72, 0.4, 0.242)]],
  R: [0.7, [...stem(0.12), ...bowl(0.12, 0.735, 0.39, 0.227), line(0.31, 0.5, 0.6, 0.07, T * 0.8, T), line(0.59, 0.075, 0.71, 0.012, T * 0.85, 0.007)]],
  S: [0.54, [...snake([[0.45, 0.83, H], [0.37, 0.945, H], [0.25, 0.968, H], [0.13, 0.89, 0.05], [0.105, 0.75, 0.062], [0.2, 0.6, T], [0.35, 0.46, T], [0.445, 0.31, 0.066], [0.42, 0.13, 0.052], [0.27, 0.033, H], [0.14, 0.06, H], [0.07, 0.16, H]]), line(0.44, 0.85, 0.47, 0.76, H, 0.007), line(0.08, 0.14, 0.05, 0.25, H, 0.007)]],
  T: [0.72, [line(0.36, T, 0.36, 0.95, T * 1.04), ...foot(0.36, 0, true), line(0.08, 0.962, 0.64, 0.962, H), line(0.08, 0.96, 0.035, 0.87, H, 0.007), line(0.64, 0.96, 0.69, 0.89, H, 0.007), line(0.64, 0.965, 0.7, 1.01, H * 0.8, 0.007)]],
  V: [0.84, [line(0.1, 0.95, 0.43, 0.04, T, T * 0.8), line(0.43, 0.03, 0.74, 0.95, H), ...foot(0.09, 1, false, T, 0.07), ...foot(0.75, 1, false, H)]],
  X: [0.76, [line(0.12, 0.93, 0.62, 0.07, T), line(0.1, 0.05, 0.62, 0.95, H), ...foot(0.11, 1, false, T, 0.06), ...foot(0.64, 0, true, T, 0.06), ...foot(0.1, 0, true, H, 0.07), ...foot(0.63, 1, false, H, 0.07)]],
  Y: [0.74, [line(0.1, 0.94, 0.37, 0.48, T), line(0.37, 0.48, 0.63, 0.95, H), line(0.37, T, 0.37, 0.5, T), ...foot(0.37, 0, true), ...foot(0.1, 1, false, T, 0.06), ...foot(0.64, 1, false, H, 0.07)]],
  Z: [0.66, [line(0.1, 0.962, 0.57, 0.962, H), line(0.56, 0.95, 0.1, 0.05, T), line(0.1, 0.038, 0.57, 0.038, H), line(0.1, 0.96, 0.07, 0.87, H, 0.007), line(0.56, 0.04, 0.61, 0.14, H, 0.007)]],
  ' ': [0.34, [line(0.13, 0.55, 0.22, 0.56, 0.06, 0.012), line(0.13, 0.55, 0.1, 0.63, 0.06, 0.012), line(0.13, 0.55, 0.12, 0.44, 0.06, 0.01)]], // the point between words, a small wedge at half height
};

// ---- chance and roughness, the same for the same man
const chance = (s) => () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const N = 256; let rough = null; // a field of 0..1 that repeats, five octaves
function field() {
  if (rough) return rough; const r = chance(95), f = new Float32Array(N * N); let sum = 0;
  for (let c = 8, a = 1; c <= 128; c *= 2, a *= 0.56) { const g = Float32Array.from({ length: c * c }, r), s = N / c; sum += a; for (let y = 0; y < N; y++) { const v = y / s, j = v | 0, q = v - j, w = q * q * (3 - 2 * q), J = j * c, K = ((j + 1) % c) * c; for (let x = 0; x < N; x++) { const u = x / s, i = u | 0, p = u - i, k = p * p * (3 - 2 * p), n = (i + 1) % c, m = g[J + i] + (g[J + n] - g[J + i]) * k, o = g[K + i] + (g[K + n] - g[K + i]) * k; f[y * N + x] += a * (m + (o - m) * w); } } }
  for (let i = 0; i < f.length; i++) f[i] = Math.min(1, Math.max(0, (f[i] / sum - 0.5) * 1.7 + 0.5)); return (rough = f);
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let skins = null; // grain: the worked face under the same light; dirt: stains
function skin() {
  if (skins) return skins; const f = field(), make = (fn) => { const c = canvas(N, N), x = c.getContext('2d'), d = x.createImageData(N, N); for (let i = 0; i < N * N; i++) fn(d.data, i * 4, i); x.putImageData(d, 0, 0); return c; }, at = (x, y) => f[((y & 255) << 8) | (x & 255)];
  const grain = make((d, o, i) => { const x = i & 255, y = i >> 8, s = (at(x + 1, y + 1) - at(x - 1, y - 1)) * 5; d[o] = s > 0 ? 255 : 38; d[o + 1] = s > 0 ? 250 : 28; d[o + 2] = s > 0 ? 236 : 18; d[o + 3] = Math.min(110, Math.abs(s) * 95); });
  const dirt = make((d, o, i) => { d[o] = 74; d[o + 1] = 58; d[o + 2] = 38; d[o + 3] = Math.max(0, f[i] - 0.46) * 300; }); return (skins = { grain, dirt });
}

// ---- the carving: strokes go into one field of depths, then the light goes over it
const LIGHT = [-0.56, -0.62, 0.55]; // comes from the upper left, y down
function valley(d, W, h, x0, y0, x1, y1, a, b, hi = -1e9, lo = 1e9) { // hi, lo: the lines a letter ends on, cut slanting like the walls
  const m = Math.max(a, b) + 1, l = Math.max(0, Math.floor(Math.min(x0, x1) - m)), r = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + m)), t = Math.max(0, Math.floor(Math.max(hi, Math.min(y0, y1) - m))), u = Math.min(h - 1, Math.ceil(Math.min(lo, Math.max(y0, y1) + m))), dx = x1 - x0, dy = y1 - y0, n = 1 / (dx * dx + dy * dy || 1), k = Math.sqrt(n), slant = Math.abs(dx) > 2 && Math.abs(dy) > 2;
  for (let y = t; y <= u; y++) {
    const cap = Math.min(y - hi, lo - y); let p = l, q = r; if (slant) { const c = x0 + dx * (y - y0) / dy, w = m / (Math.abs(dy) * k); p = Math.max(l, Math.floor(c - w)); q = Math.min(r, Math.ceil(c + w)); }
    for (let x = p, o = y * W + p; x <= q; x++, o++) { let s = ((x - x0) * dx + (y - y0) * dy) * n; s = s < 0 ? 0 : s > 1 ? 1 : s; const ex = x - x0 - s * dx, ey = y - y0 - s * dy, z = Math.min(cap, a + (b - a) * s - Math.sqrt(ex * ex + ey * ey)); if (z > d[o]) d[o] = z; }
  }
}
function letters(d, W, h, text, cx, base, size, room, r, last) { // one line, set by eye: no two gaps the same
  const list = [...text], gap = 0.1, plain = list.reduce((s, c) => s + LETTERS[c][0] + gap, -gap) * size, squeeze = Math.min(1, room / plain); let x = cx - plain * squeeze / 2 + (r() - 0.5) * size * 0.25; const lean = (r() - 0.5) * 0.012, from = x;
  list.forEach((c, i) => {
    const [w, strokes] = LETTERS[c], late = last ? 1.28 - 0.6 * i / (list.length - 1) : 1, sx = size * squeeze * late, sy = size * (1 + (r() - 0.5) * 0.045), tilt = (r() - 0.5) * 0.03, y = base + (x - from) * lean + (r() - 0.5) * size * 0.03, fat = size * (0.95 + r() * 0.12) * (0.55 + 0.45 * squeeze);
    for (const [a, b, u, v, p, q] of strokes) valley(d, W, h, x + a * sx + b * sy * tilt, y - b * sy, x + u * sx + v * sy * tilt, y - v * sy, p * fat, q * fat, y - sy * 1.012, c === 'Q' ? 1e9 : y + sy * 0.012);
    x += (w + gap * (0.7 + r() * 0.6)) * sx;
  });
}
function palm(d, W, h, cx, cy, len, r) { // a branch lying down, the stalk to the left
  const at = (t) => [cx - len / 2 + t * len, cy + Math.sin(t * 2.6) * -len * 0.045 + len * 0.02], n = 13, k = len * 0.009;
  for (let i = 0; i < 12; i++) valley(d, W, h, ...at(i / 12), ...at((i + 1) / 12), k * (1.15 - i * 0.05), k * (1.1 - i * 0.05));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const t = 0.2 + 0.76 * i / n + (s > 0 ? 0.02 : 0), [x, y] = at(t), l = len * (0.17 - 0.09 * (i / n) ** 1.5) * (0.9 + r() * 0.2), q = 0.62 + r() * 0.08, mx = x + l * 0.55 * Math.cos(q), my = y + s * l * 0.55 * Math.sin(q); valley(d, W, h, x, y, mx, my, k * 0.45, k * 1.05); valley(d, W, h, mx, my, x + l * Math.cos(q * 0.72), y + s * l * Math.sin(q * 0.8), k * 1.05, k * 0.15); }
}
function light(d, W, h, img, scale, seed) { // walls, floor, red that stayed in the depth, dirt
  const p = img.data, f = field(), [lx, ly, lz] = LIGHT, S = 1.25, step = 1.1 / scale;
  for (let y = 1; y < h - 1; y++) for (let x = 1, o = y * W + 1; x < W - 1; x++, o++) {
    const c = d[o]; if (c < -0.6) continue; const l = d[o - 1], r = d[o + 1], t = d[o - W], b = d[o + W];
    const u = (x * step + seed) | 0, v = (y * step) | 0, n1 = f[((v & 255) << 8) | (u & 255)], n2 = f[(((v * 3) & 255) << 8) | ((u * 3 + 90) & 255)], z = Math.max(0, c), gx = (Math.max(0, r) - Math.max(0, l)) * 0.5 * S + (n2 - 0.5) * 0.25, gy = (Math.max(0, b) - Math.max(0, t)) * 0.5 * S + (n1 - 0.5) * 0.2;
    const q = 1 / Math.sqrt(gx * gx + gy * gy + 1), lit = Math.max(0, (gx * lx + gy * ly + lz) * q) / lz, deep = Math.min(1, z / (5 * scale)), s = (0.36 + 0.64 * Math.min(1.28, lit)) * (1.04 - 0.36 * deep), red = Math.min(0.62, Math.max(0, deep * 0.95 + (n1 - 0.6) * 1.5 + (n2 - 0.5) * 0.9)) * Math.min(1, z), i = o * 4;
    p[i] = (204 + (140 - 204) * red) * s; p[i + 1] = (189 + (43 - 189) * red) * s; p[i + 2] = (162 + (28 - 162) * red) * s; p[i + 3] = Math.max(0, Math.min(1, (c + 0.5) * 0.7)) * 255;
  }
}

function draw(c, e, picture) {
  const W = c.width, h = c.height, x = c.getContext('2d'), seed = [...`${e.name}${e.kind}${e.fights}${e.years}`].reduce((s, a) => Math.imul(s, 31) + a.charCodeAt(0) | 0, 7), r = chance(seed), { grain, dirt } = skin(), u = W / 900; // u: a hundredth part of nine
  const m = 22 * u, outer = [m, m * 0.7, W - m, h - m * 1.6], edge = new Path2D(), pts = [], side = (ax, ay, bx, by) => { const n = 170; let chip = 0, span = 1, deep = 0; for (let i = 0; i < n; i++) { const t = i / n; if (chip <= 0 && r() < 0.009) { chip = span = 3 + r() * 9; deep = 2 + r() * 6; } const o = ((chip-- > 0 ? deep * (Math.sin(P * Math.max(0, chip) / span) ** 0.6 + r() * 0.25) : 0) + r() * 0.5) * u; pts.push([ax + (bx - ax) * t + (ax === bx ? (ax < W / 2 ? o : -o) : 0), ay + (by - ay) * t + (ay === by ? (ay < h / 2 ? o : -o) : 0)]); } };
  const [L, U, R, D] = outer; side(L, U, R, U); side(R, U, R, D); side(R, D, L, D); side(L, D, L, U); const bite = 26 * u * (0.8 + r() * 0.6); pts.forEach((q, i) => { const a = Math.hypot(q[0] - R, q[1] - U), b = Math.hypot(q[0] - L, q[1] - D); if (a < bite * 1.5) { const s = (bite * 1.5 - a) * (0.42 + r() * 0.14); q[0] -= s; q[1] += s * 0.8; } if (b < bite) { const s = (bite - b) * 0.5; q[0] += s; q[1] -= s; } }); pts.forEach((q, i) => (i ? edge.lineTo(...q) : edge.moveTo(...q))); edge.closePath();
  const whole = new Path2D(); whole.moveTo(L, U); whole.lineTo(R - bite * 0.6, U); whole.lineTo(R, U + bite * 0.75); whole.lineTo(R, D); whole.lineTo(L + bite * 0.3, D); whole.lineTo(L, D - bite * 0.4); whole.closePath();
  x.clearRect(0, 0, W, h); x.save(); x.shadowColor = 'rgba(8,5,2,.6)'; x.shadowBlur = 20 * u; x.shadowOffsetX = 5 * u; x.shadowOffsetY = 9 * u; x.fillStyle = '#6f6049'; x.fill(whole); x.restore(); // under the chips the broken inside
  x.save(); x.clip(whole); x.translate(-L * 0.4, -U * 0.4); x.fillStyle = x.createPattern(grain, 'repeat'); x.fillRect(0, 0, W * 1.1, h * 1.1); x.restore();
  x.strokeStyle = 'rgba(40,26,12,.5)'; x.lineWidth = 3 * u; x.stroke(edge); x.fillStyle = '#d3c6ab'; x.fill(edge);
  x.save(); x.clip(edge); x.imageSmoothingQuality = 'high';
  if (picture) { const s = picture.width * 0.62; x.globalAlpha = 0.95; x.drawImage(picture, r() * (picture.width - s), r() * (picture.height - s * 1.25), s, s * 1.25, 0, 0, W, h); x.globalAlpha = 1; }
  const over = (img, size, a, ox = 0) => { const q = x.createPattern(img, 'repeat'); q.setTransform(new DOMMatrix([size, 0, 0, size, ox, ox * 0.7])); x.globalAlpha = a; x.fillStyle = q; x.fillRect(0, 0, W, h); x.globalAlpha = 1; };
  x.fillStyle = 'rgba(112,88,56,.2)'; x.fillRect(0, 0, W, h); over(dirt, 6.5 * u, 0.3, r() * 900); // a tone under white, so that the lit edges can stand out
  // the frame: a flat band, a hollow moulding down to the field
  const a = 58 * u, b = 92 * u, box = [L + a - m + 12 * u, U + a - m + 12 * u, R - a + m - 12 * u, D - a + m - 12 * u], w = b - a, [l, t, q, v] = box;
  const run = (pts, x0, y0, x1, y1, sh) => { const g = x.createLinearGradient(x0, y0, x1, y1); for (const [p, s] of [[0, 0], [0.05, sh], [0.12, sh * 0.9], [0.2, -sh * 0.25], [0.3, sh * 0.3], [0.55, sh], [0.78, sh * 0.5], [0.86, -sh * 0.45], [0.92, sh * 0.9], [1, 0]]) g.addColorStop(p, s > 0 ? `rgba(34,22,10,${s})` : `rgba(255,247,226,${-s})`); x.fillStyle = g; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.fill(); };
  run([[l, t], [q, t], [q - w, t + w], [l + w, t + w]], 0, t, 0, t + w, 0.56); run([[l, t], [l + w, t + w], [l + w, v - w], [l, v]], l, 0, l + w, 0, 0.48); run([[q, t], [q, v], [q - w, v - w], [q - w, t + w]], q, 0, q - w, 0, -0.62); run([[l, v], [l + w, v - w], [q - w, v - w], [q, v]], 0, v, 0, v - w, -0.7);
  for (const [x0, y0, x1, y1, W1, H1] of [[0, t + w, 0, t + w + 16 * u, q - l - 2 * w, 16 * u], [l + w, 0, l + w + 13 * u, 0, 13 * u, v - t - 2 * w]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(34,22,10,.34)'); g.addColorStop(1, 'rgba(34,22,10,0)'); x.fillStyle = g; x.fillRect(l + w, t + w, W1, H1); }
  over(grain, 0.42 * u, 0.42); over(grain, 1.7 * u, 0.1);
  // the carving
  const X = Math.round(l + w), Y = Math.round(t + w), FW = Math.round(q - w) - X, FH = Math.round(v - w) - Y, d = new Float32Array(FW * FH).fill(-9), said = words(e), won = e.wins > 0, top = won ? 118 * u : 34 * u, foot_ = 26 * u;
  if (won) palm(d, FW, FH, FW * (0.5 + (r() - 0.5) * 0.02), 70 * u, FW * 0.42, r);
  const lead = 0.46, all = said.reduce((s, [, z]) => s + z + lead, -lead), size = Math.min(84 * u, (FH - top - foot_) / all), slack = Math.max(0, FH - top - foot_ - all * size); let y = top + slack * 0.35;
  said.forEach(([s, z], i) => { const last = i === said.length - 1; y += z * size; letters(d, FW, FH, s, FW / 2, y, z * size, FW - (last ? 40 : 84) * u, r, last); y += lead * size + (slack * 0.35) / said.length; });
  const free = (a, b, c, e) => { for (let y = Math.max(0, b | 0); y < Math.min(FH, e); y += 2) for (let x = Math.max(0, a | 0); x < Math.min(FW, c); x += 2) if (d[y * FW + x] > -9) return false; return true; };
  const sheet = canvas(FW, FH), sx = sheet.getContext('2d'), img = sx.createImageData(FW, FH); light(d, FW, FH, img, u, seed & 255); sx.putImageData(img, 0, 0); x.drawImage(sheet, X, Y);
  for (let i = 0; i < 90; i++) { const a = r(), px = L + r() * (R - L), py = U + r() * (D - U), n = (2 + r() * r() * 13) * u, z = (0.8 + r() * r() * 2.6) * u, g = 14 * u; if (!free(px - X - n - g, py - Y - g, px - X + n + g, py - Y + g)) continue; for (const [o, f] of [[1.1 * u, 'rgba(255,246,224,.5)'], [0, 'rgba(48,33,18,.82)']]) { x.fillStyle = f; x.beginPath(); for (let q = 0; q < 9; q++) { const t = q / 9 * P * 2, w = 0.72 + 0.4 * Math.abs(Math.sin(q * 2.3 + a * 9)); x.lineTo(px + o + Math.cos(t) * n * w, py + o + Math.sin(t) * z * w); } x.fill(); } } // the holes of travertine, none where it could be read as a point
  const wash = x.createLinearGradient(0, 0, W * 0.8, h); wash.addColorStop(0, 'rgba(255,244,220,.16)'); wash.addColorStop(0.5, 'rgba(90,70,45,.06)'); wash.addColorStop(1, 'rgba(50,36,20,.34)'); x.fillStyle = wash; x.fillRect(0, 0, W, h);
  const damp = x.createLinearGradient(0, h * 0.8, 0, D); damp.addColorStop(0, 'rgba(70,56,34,0)'); damp.addColorStop(1, 'rgba(62,48,28,.5)'); x.fillStyle = damp; x.fillRect(0, h * 0.8, W, h * 0.2); // earth has climbed into the foot
  for (const [w, a] of [[7, 0.12], [3.5, 0.2], [1.4, 0.45]]) { const g = x.createLinearGradient(L, U, R, D); g.addColorStop(0, `rgba(255,248,228,${a})`); g.addColorStop(0.42, `rgba(255,248,228,${a * 0.7})`); g.addColorStop(0.58, `rgba(30,20,10,${a * 0.8})`); g.addColorStop(1, `rgba(30,20,10,${a * 1.3})`); x.strokeStyle = g; x.lineWidth = w * 2 * u; x.stroke(edge); }
  over(dirt, 3.1 * u, 0.2, r() * 700); x.restore();
}

const travertine = () => new Promise((ok) => { let late = false; setTimeout(skin); setTimeout(() => { late = true; ok(null); }, 1500); loadPicture('assets/travertine.jpg', (t) => (late ? t.image.close() : ok(t.image)), () => ok(null)); }); // not kept: 16 MB, and the browser has the file
const LET = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
export function slab(e, { width = 600 } = {}) {
  const k = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)), c = canvas(Math.round(width * k), Math.round(width * k * 4 / 3)); c.className = 'stone'; c.style.width = `${width}px`; c.style.height = 'auto'; c.setAttribute('role', 'img');
  const by = { partner: `${e.partner}, his wife, made this for a man who deserved it.`, comrades: 'The men of his school made this for a man who deserved it.', admirers: 'Those who loved his fights made this for a man who deserved it.' }[e.by] ?? '';
  c.setAttribute('aria-label', `Gravestone. To the spirits of the dead. For ${e.name}, ${e.kind}, ${e.from}. He fought ${LET(e.fights)}${e.wins ? `, won ${LET(e.wins)}` : ''}${e.drawn ? `, stood to a draw ${LET(e.drawn)}` : ''}${e.released ? `, was let go ${LET(e.released)}` : ''}. He lived ${e.years} years. ${by}`.trim());
  c.ready = travertine().then((p) => { const t = performance.now(); draw(c, e, p); p?.close(); c.dataset.ms = (performance.now() - t).toFixed(1); return c; }); return c;
}
