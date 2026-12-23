// The painted letters: one flat brush, one red, on a patch of old plaster. V vicit, M missus, P periit stand beside names in lists on the walls of Pompeii (CIL IV 2508 and others). A draw has no letter there; the words "stantes missi" are from later inscriptions.
// Shapes after rustic capitals: narrow, thin uprights, heavy slanting strokes, flat feet. The big red letter itself is our design.
import { calm } from './kit.js';

// ---- the shapes. 720 = height of a letter, y up from the line. A stroke: [points, dry]; a point: x, y, width across the stroke, skew of the edge in degrees (only felt at the ends). dry: how much of the paint is gone at the end of the stroke.
const TALL = 720, B = 92, T = 37; // heavy and thin: about 2.5 to 1
const heavy = (a, b, c, d, bow = 7, w = B) => { const f = (t, k) => [a + (c - a) * t - bow * k, b + (d - b) * t - bow * k * 0.3]; return [[...f(0, 0), w * 0.9, 14], [...f(0.12, 0.4), w], [...f(0.5, 1), w * 1.03], [...f(0.88, 0.5), w * 0.98], [c, d, w * 0.86, 16]]; };
const thin = (a, b, c, d, w = T, bow = 3) => [[a, b, w * 1.12], [a + (c - a) * 0.3 + bow, b + (d - b) * 0.3, w * 0.94], [a + (c - a) * 0.7 + bow, b + (d - b) * 0.7, w * 0.97], [c, d, w * 1.1]];
const stem = (x, top = 704, w = T) => [[x + 2, top, w * 1.16, -14], [x, top - 60, w], [x - 1, 330, w * 0.95], [x, 120, w * 1.02], [x, 62, w * 1.3], [x, 34, w * 2.1], [x, 20, w * 3]]; // it opens into its foot
const bar = (a, b, y, h = 36, rise = 7) => [[a, y - rise, h * 0.7, -24], [a + (b - a) * 0.3, y + rise * 0.5, h], [a + (b - a) * 0.7, y - rise * 0.4, h], [b, y + rise, h * 0.62, -30]], foot = (x, l = 62, r = 70, h = 30) => bar(x - l, x + r, 15, h, 5);
const SHAPE = { // [advance, strokes in the order of writing]
  V: [396, [[heavy(48, 706, 188, 20), 0.5], [thin(196, 34, 338, 690), 0.55], [bar(276, 398, 702, 32), 0.25]]],
  M: [560, [[[[134, 668, T * 0.95], [112, 480, T], [84, 230, T * 0.98], [66, 74, T * 1.25], [62, 38, T * 2], [58, 20, T * 2.8]], 0.12], [foot(58, 62, 66), 0.25], [heavy(126, 706, 256, 78), 0.35], [thin(262, 92, 366, 668), 0.5], [heavy(360, 706, 498, 20), 0.6]]],
  P: [326, [[stem(84), 0.12], [foot(84, 74, 84, 36), 0.25], [[[10, 668, 34, -18], [70, 692, 44], [160, 698, 66], [246, 634, 92], [262, 530, 94], [216, 414, 72], [146, 356, 44], [92, 342, 26, 20]], 0.6]]],
  S: [308, [[[[222, 640, 38, 16], [172, 690, 50], [98, 676, 62], [54, 590, 78], [82, 484, 92], [168, 372, 98], [236, 244, 92], [232, 110, 72], [160, 30, 54], [80, 22, 46], [22, 70, 32, 16]], 0.4]]],
  T: [318, [[bar(8, 302, 690, 56, 10), 0.35], [stem(152, 690), 0.15], [foot(152, 60, 68), 0.2]]],
  A: [402, [[[...thin(190, 660, 66, 76, T, 0), [62, 40, T * 1.9], [58, 20, T * 2.8]], 0.12], [foot(58, 54, 60), 0.2], [heavy(168, 708, 338, 20), 0.45]]],
  N: [430, [[stem(66, 676), 0.12], [foot(66, 54, 58), 0.2], [heavy(62, 706, 330, 30, 4), 0.35], [[[340, 26, T], [342, 300, T * 0.95], [342, 560, T], [344, 704, T * 1.3, -14]], 0.45]]],
  E: [286, [[stem(70, 690), 0.12], [bar(42, 236, 692, 46), 0.35], [bar(76, 212, 372, 42), 0.35], [bar(28, 256, 22, 48), 0.3]]],
  I: [176, [[stem(80), 0.12], [bar(22, 146, 702, 32), 0.25], [foot(80, 60, 66), 0.2]]],
};
Object.assign(SHAPE, { // for the name of the game
  C: [318, [[[[262, 612, 40, 20], [232, 676, 50], [166, 692, 66], [84, 610, 92], [44, 380, 104], [78, 130, 96], [158, 26, 68], [236, 34, 48], [284, 96, 30, 20]], 0.3]]],
  O: [372, [[[[196, 694, 44], [116, 650, 78], [56, 500, 102], [46, 330, 108], [78, 140, 94], [150, 28, 62], [186, 16, 44]], 0.2], [[[164, 690, 46], [236, 664, 74], [302, 520, 102], [316, 350, 108], [284, 160, 94], [214, 36, 62], [160, 18, 40]], 0.4]]],
  L: [276, [[stem(74, 700, T * 1.25), 0.12], [bar(26, 252, 24, 58, 8), 0.45]]],
  U: [392, [[[[20, 690, 40, -14], [62, 684, 66], [76, 560, 92], [78, 300, 98], [104, 110, 88], [176, 26, 60], [246, 48, 44], [300, 130, 34]], 0.25], [[[306, 704, T * 1.5, -14], [304, 420, T * 1.25], [304, 120, T * 1.3], [312, 40, T * 2], [330, 18, T * 2.8]], 0.4]]],
});
const WORDS = { S: ['STANTES', 'MISSI'] }, SHORT = { S: 'ST' }, LINE = 890; // a draw: in full when it is written large, ST in a row of results

const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const noise = (R) => { const a = Array.from({ length: 256 }, R); return (x) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return a[i & 255] * (1 - k) + a[(i + 1) & 255] * k; }; };
function curve(P, gap = 9) { // Catmull-Rom, then points at even steps: { x, y, w, nx, ny } with the direction across the stroke, skewed
  const mix = (i, k, u) => { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]].map((p) => p[k] ?? 0); return k > 1 ? b + (c - b) * u * u * (3 - 2 * u) : b + u * ((c - a) / 2 + u * (a - 2.5 * b + 2 * c - d / 2 + u * (1.5 * (b - c) + (d - a) / 2))); }, C = [];
  for (let i = 0; i < P.length - 1; i++) { const n = Math.max(2, Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / gap)); for (let j = i ? 1 : 0; j <= n; j++) C.push([0, 1, 2, 3].map((k) => mix(i, k, j / n))); }
  return C.map(([x, y, w, s], i) => { const a = C[Math.max(0, i - 1)], b = C[Math.min(C.length - 1, i + 1)], t = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 + (s * Math.PI) / 180, k = 1 / Math.cos((s * Math.PI) / 180); return { x, y, w: w * k, nx: Math.cos(t), ny: Math.sin(t) }; });
}
function plan(mark, small) { // all strokes of a letter or of the words, with their place
  const lines = small ? [SHORT[mark] ?? mark] : WORDS[mark] ?? [mark], list = []; let wide = 0;
  lines.forEach((word, row) => { let x = 0; for (const c of word) { const [step, strokes] = SHAPE[c] ?? SHAPE.V; for (const [P, dry] of strokes) list.push({ dry, C: curve(P.map(([a, b, w, s]) => [a + x, b + (lines.length - 1 - row) * LINE, small ? w * 0.62 + 50 : w, s])) }); x += step + (small ? 26 : 0); } wide = Math.max(wide, x); });
  const pad = 26; return { list, left: -pad - 14, right: wide + pad * 0.4, top: TALL + (lines.length - 1) * LINE + pad, bottom: -pad };
}
const outline = (g, S, L, a = 0, b = S.C.length - 1, more = 0) => { const p = (c, s) => g.lineTo((c.x + c.nx * (c.w / 2 + more + (S.rough?.[s > 0 ? 0 : 1][c.i] ?? 0)) * s - L.left) * L.k, (L.top - c.y - c.ny * (c.w / 2 + more + (S.rough?.[s > 0 ? 0 : 1][c.i] ?? 0)) * s) * L.k); g.beginPath(); for (let i = a; i <= b; i++) p(S.C[i], 1); for (let i = b; i >= a; i--) p(S.C[i], -1); g.closePath(); };

// ---- the paint of one stroke, on a sheet of its own
let tooth = null; /* two sizes of pits, thick here and rare there */ const toothed = () => { if (tooth) return tooth; const n = 256, c = (tooth = document.createElement('canvas')); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n), R = dice(11), a = Array.from({ length: n * n }, R), at = (x, y) => a[((y + n) % n) * n + ((x + n) % n)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = (at(x, y) * 2 + at(x + 1, y) + at(x, y + 1) + at(x - 1, y) + at(x, y - 1)) / 6, q = (Math.sin(x / 40.74 + 1.3 * Math.sin(y / 40.74)) + Math.sin((y - x) / 40.74 + 2)) / 4, w = 0.7 - q * 0.12; d.data[(y * n + x) * 4 + 3] = v > w ? Math.min(255, (v - w) * 1500) : a[y * n + x] * 46; } g.putImageData(d, 0, 0); return c; };
const RED = ['#c23a24', '#cf4329', '#c43c25', '#9e2b1a', 'rgb(255 150 112)', 'rgb(96 14 4)', 'rgb(112 20 10)'];
function paint(S, L, W, H, R, ink = RED) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), k = L.k, C = S.C, n = C.length - 1, e1 = noise(R), e2 = noise(R), at = (p, v) => [(p.x + p.nx * p.w * 0.5 * v - L.left) * k, (L.top - p.y - p.ny * p.w * 0.5 * v) * k];
  C.forEach((p, i) => (p.i = i)); S.rough = [e1, e2].map((e) => C.map((p, i) => (e(i / 2.2) - 0.5) * 1.7 + (e(90 + i / 13) - 0.5) * 6)); // the edge of a brush on a rough wall
  const [x0, y0] = at(C[0], 0), [x1, y1] = at(C[n], 0), G = g.createLinearGradient(x0, y0, x1, y1); [0, 0.25, 0.75, 1].forEach((o, i) => G.addColorStop(o, ink[i])); g.fillStyle = g.strokeStyle = G; g.lineJoin = 'round'; outline(g, S, L); g.fill(); g.lineWidth = 5 * k; g.stroke(); // stroke: the corners of a wet brush are never sharp
  g.globalCompositeOperation = 'source-atop'; const wide = Math.max(...C.map((p) => p.w)), hairs = Math.round(Math.max(7, wide / 4.5)); g.lineCap = 'round';
  for (let h = 0; h < hairs; h++) { const v = ((h + R()) / hairs) * 2 - 1, light = R() > 0.5; g.strokeStyle = light ? ink[4] : ink[5]; g.globalAlpha = 0.05 + R() * 0.09; g.lineWidth = (2 + R() * 6) * k; g.beginPath(); for (let i = 0; i <= n; i += 1) g.lineTo(...at(C[i], v + (e1(i / 40 + h) - 0.5) * 0.05)); g.stroke(); }
  g.strokeStyle = ink[6]; for (const [w, a] of [[18, 0.07], [9, 0.08], [4, 0.1]]) { g.globalAlpha = a; g.lineWidth = w * k; outline(g, S, L); g.stroke(); } g.globalAlpha = 1; // where it dries thicker
  g.globalCompositeOperation = 'destination-out'; const dry0 = 0.72 - S.dry * 0.12, many = Math.round(wide / 2.6); // the brush runs dry: single hairs let go, the more the nearer the end
  if (S.dry > 0.15) for (let h = 0; h < many; h++) { const v = (((h + R()) / many) * 2 - 1) * 1.1, own = noise(R), hold = R() * 0.9 + (1 - Math.abs(v)) * 0.25; let on = false; g.lineWidth = (1.3 + R() * 2.6) * k; g.globalAlpha = 0.55 + R() * 0.45; g.beginPath(); for (let i = Math.floor(n * dry0); i <= n; i++) { const u = (i / n - dry0) / (1 - dry0), gone = u * S.dry * 1.75 + (own(i / 5) - 0.5) * 0.5 > hold; if (gone) { const p = at(C[i], v); if (on) g.lineTo(...p); else g.moveTo(...p); } on = gone; } if (on) { const a = at(C[n], v), b = at(C[n - 1], v), q = (9 * k) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1); g.lineTo(a[0] + (a[0] - b[0]) * q, a[1] + (a[1] - b[1]) * q); } g.stroke(); }
  g.globalAlpha = 0.6; const size = Math.max(0.8, k * 1.15), pat = g.createPattern(toothed(), 'repeat'); pat.setTransform(new DOMMatrix().scale(size)); g.fillStyle = pat; g.fillRect(0, 0, W, H); return c; // the pits of the plaster stay bare
}
const sharp = () => Math.min(2, Math.max(1, devicePixelRatio || 1)), SAY = { S: 'STANTES MISSI' };
function sheet(canvas, mark, height, small = false) { const L = plan(mark, small); L.k = height / (L.top - L.bottom); canvas.width = Math.ceil((L.right - L.left) * L.k); canvas.height = Math.ceil(height); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', small ? SHORT[mark] ?? mark : SAY[mark] ?? mark); canvas.classList.add('letter'); return [canvas.getContext('2d'), L]; }

// The small letter of a list, size: height in css pixels. A drawing of its own: plain, even, stouter in the thin strokes. A style sheet may set another height, the width follows.
export function letter(mark, size = 32) { const c = document.createElement('canvas'), [g, L] = sheet(c, mark, size * Math.max(2, sharp()), true); g.fillStyle = g.strokeStyle = '#ea5f42'; g.lineJoin = 'round'; g.lineWidth = 5 * L.k; for (const S of L.list) { outline(g, S, L); g.fill(); g.stroke(); } c.style.height = `${size}px`; return c; }

// The letter written before your eyes. Resolves when the brush is lifted; .finish() writes the rest at once; stroke(i) is told of each stroke as it begins. The height comes from the style sheet.
export function writeLetter(canvas, mark, { ms = 1400, stroke = null } = {}) {
  const [g, L] = sheet(canvas, mark, Math.max(24, (canvas.clientHeight || canvas.height) * sharp())), W = canvas.width, H = canvas.height, R = dice(mark.charCodeAt(0) * 77 + 5), N = L.list.length, cost = L.list.map((S) => S.C.length + 10), lift = N > 8 ? 5 : 16, all = cost.reduce((a, b) => a + b + lift, -lift), jag = noise(R);
  const dry = document.createElement('canvas'); dry.width = W; dry.height = H; const d = dry.getContext('2d'); let end, stop = false, t0 = 0, at = -1, inks = null; const ink = (i) => (inks?.[i] ?? paint(L.list[i], L, W, H, R));
  const part = (i, u) => { const S = L.list[i], n = S.C.length - 1, f = u * n, m = Math.floor(f), C = S.C, p = C[Math.min(n, m)], q = C[Math.min(n, m + 1)], x = p.x + (q.x - p.x) * (f - m), y = p.y + (q.y - p.y) * (f - m), X = (v) => (v - L.left) * L.k, Y = (v) => (L.top - v) * L.k, wide = p.w / 2 + 16; g.save(); g.beginPath(); for (let j = 0; j <= m; j++) g.lineTo(X(C[j].x + C[j].nx * (C[j].w / 2 + 16)), Y(C[j].y + C[j].ny * (C[j].w / 2 + 16)));
    for (let j = 0; j <= 16; j++) { const v = 1 - j / 8, b = (jag(j * 1.7 + i * 9) - 0.6) * 26; g.lineTo(X(x + p.nx * wide * v + p.ny * b), Y(y + p.ny * wide * v - p.nx * b)); } for (let j = m; j >= 0; j--) g.lineTo(X(C[j].x - C[j].nx * (C[j].w / 2 + 16)), Y(C[j].y - C[j].ny * (C[j].w / 2 + 16))); g.closePath(); g.clip(); g.drawImage(now, 0, 0); g.restore(); }; let now = null; // the front of the brush is not a straight cut
  const to = (t) => { let left = t * all; for (let i = 0; i < N; i++) { if (left < cost[i] && t < 1) { const u = Math.max(0, left / cost[i]); if (left > 0 && at !== i) { at = i; now = ink(i); stroke?.(i, N); } g.clearRect(0, 0, W, H); g.drawImage(dry, 0, 0); if (left > 0) part(i, u * u * (3 - 2 * u) * 0.75 + u * 0.25); return; } if (!L.list[i].done) { L.list[i].done = true; if (at === i) d.drawImage(now, 0, 0); else d.drawImage(ink(i), 0, 0); } left -= cost[i] + lift; if (left <= 0 && t < 1) break; } g.clearRect(0, 0, W, H); g.drawImage(dry, 0, 0); };
  const done = new Promise((r) => (end = r)); done.finish = () => { if (stop) return; stop = true; try { to(1); } finally { end(); } }; // whatever goes wrong with the drawing, the screen goes on
  const tick = (time) => { if (stop) return; t0 ||= time; const t = (time - t0) / ms; if (t >= 1 || !canvas.isConnected) return done.finish(); try { to(t); } catch (e) { stop = true; console.error('The letter:', e); end(); return; } requestAnimationFrame(tick); }; if (ms <= 0 || calm()) done.finish(); else requestAnimationFrame(tick); return done;
}

// The name of the game as one painted line, broad and worn. fat: how much heavier than the letters of the results
export function paintWord(word, height, { ink = RED, fat = 1.3, gap = 18, seed = 21, wear = 0 } = {}) {
  const list = []; let x = 0; for (const c of word) { const [step, strokes] = SHAPE[c]; for (const [P, dry] of strokes) list.push({ dry, C: curve(P.map(([a, b, w, s]) => [a + x, b, w * fat, s])) }); x += step + gap; }
  const L = { list, left: -50, right: x + 30, top: TALL + 40, bottom: -40 }, c = document.createElement('canvas'); L.k = height / (L.top - L.bottom); c.width = Math.ceil((L.right - L.left) * L.k); c.height = Math.ceil(height); const g = c.getContext('2d'), R = dice(seed);
  for (const S of list) { const xs = S.C.map((p) => p.x), l = Math.min(...xs) - 90, own = { ...L, left: l }, W = Math.ceil((Math.max(...xs) + 90 - l) * L.k); g.drawImage(paint(S, own, W, c.height, R, ink), (l - L.left) * L.k, 0); }
  if (wear) { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1900; i++) { const X = R() * c.width, Y = c.height * (1 - R() ** 1.4), r = 0.8 + R() ** 9 * 17; g.globalAlpha = wear * (0.4 + R() * 0.6); g.beginPath(); for (let a = 0; a < 6.28; a += 0.45) g.lineTo(X + Math.cos(a) * r * (0.5 + R()) * 1.7, Y + Math.sin(a) * r * (0.4 + R() * 0.8)); g.closePath(); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } // flaked off, the more the lower
  return c; // each stroke on a small sheet: nine letters on the whole one took a second
}

// One broad stroke, left to right, that runs dry: the ground under a chosen command
export function brushStroke(w, h) { const S = { dry: 0.95, C: curve([[h * 0.3, h * 0.52, h * 0.74, 12], [w * 0.3, h * 0.55, h * 0.8], [w * 0.7, h * 0.5, h * 0.78], [w - h * 0.35, h * 0.54, h * 0.7, -16]], 6) }; return paint(S, { left: 0, top: h, k: 1 }, Math.ceil(w), Math.ceil(h), dice(8), ['#8c2514', '#8a2414', '#7a1e10', '#5e160b', 'rgb(214 92 60)', 'rgb(46 6 2)', 'rgb(60 10 4)']); }

// ---- the plaster under it: a dim patch of old wall that is lost in the dark on all sides
export function plaster(canvas, seed = 3) {
  const W = (canvas.width = 900), H = (canvas.height = 760), g = canvas.getContext('2d'), R = dice(seed); g.fillStyle = 'rgb(54 46 38)'; g.fillRect(0, 0, W, H);
  const cloud = (n, a, blend) => { const c = document.createElement('canvas'); c.width = n; c.height = Math.ceil((n * H) / W); const x = c.getContext('2d'), d = x.createImageData(c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const v = R(); d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0.5 ? 255 : 0; d.data[i + 3] = Math.abs(v - 0.5) * 2 * 255 * a; } x.putImageData(d, 0, 0); g.globalCompositeOperation = blend; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); };
  cloud(5, 0.3, 'soft-light'); cloud(17, 0.16, 'soft-light'); cloud(60, 0.1, 'soft-light'); cloud(300, 0.14, 'soft-light'); cloud(900, 0.16, 'soft-light'); g.globalCompositeOperation = 'source-over';
  for (let n = 0; n < 34; n++) { const x = R() * W, y = R() * H, r = 1.5 + R() ** 5 * 22, P = Array.from({ length: 17 }, (_, i) => [x + Math.cos(i * 0.37) * r * (0.6 + R() * 0.7) * 1.5, y + Math.sin(i * 0.37) * r * (0.6 + R() * 0.7)]), form = (o) => { g.beginPath(); for (const [a, b] of P) g.lineTo(a + o, b + o); g.closePath(); }; g.fillStyle = 'rgb(150 130 106/.3)'; form(1.6); g.fill(); g.fillStyle = 'rgb(38 31 25/.75)'; form(0); g.fill(); } // where the coat has come off
  for (let n = 0; n < 7; n++) { let x = R() * W, y = R() * H, a = R() * 6.3; for (let i = 0; i < 46; i++) { const u = x + Math.cos(a) * 7, v = y + Math.sin(a) * 7; g.strokeStyle = `rgb(18 14 11/${0.8 * (1 - i / 46)})`; g.lineWidth = 2 * (1 - i / 60); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); g.strokeStyle = `rgb(150 130 108/${0.12 * (1 - i / 46)})`; g.beginPath(); g.moveTo(x + 1.4, y + 1.4); g.lineTo(u + 1.4, v + 1.4); g.stroke(); x = u; y = v; a += (R() - 0.5) * 1.1; } } // cracks, with a lit lower lip
  g.globalCompositeOperation = 'destination-in'; g.save(); g.translate(W * 0.5, H * 0.5); g.scale(W * 0.5, H * 0.5); const m = g.createRadialGradient(-0.1, -0.12, 0.05, 0, 0, 1); for (const [s, a] of [[0, 1], [0.3, 0.9], [0.5, 0.62], [0.68, 0.3], [0.9, 0], [1, 0]]) m.addColorStop(s, `rgb(0 0 0/${a})`); g.fillStyle = m; g.fillRect(-2, -2, 4, 4); g.restore(); g.globalCompositeOperation = 'source-over'; canvas.setAttribute('aria-hidden', 'true'); return canvas;
}
