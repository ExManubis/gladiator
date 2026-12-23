// Surfaces of the title and the choice, drawn once on canvases at the size they have on screen: painted wood, cast bronze with a running wave and beads, rivets, a stroke of red paint. No picture files, no DOM beyond the canvas.
// Of that world: bronze fittings on wooden doors and chests, the running wave and bead rows known from mosaics and bronzes. How they are put together here is ours (S).
import { el } from './kit.js';
import { brushStroke } from './letters.js';

const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const BRONZE = [[0, '#2a1b0d'], [0.1, '#e2b774'], [0.22, '#8f6430'], [0.55, '#54371a'], [0.86, '#2b1a0c'], [0.94, '#7d5628'], [1, '#120a05']];
function speck(g, x, y, w, h, n, R, dark = '0 0 0', light = '255 214 150') { for (let i = 0; i < n; i++) { const r = R() ** 3 * 2.4 + 0.4; g.fillStyle = `rgb(${R() > 0.6 ? light : dark}/${0.04 + R() * 0.16})`; g.fillRect(x + R() * w, y + R() * h, r * (1 + R() * 3), r); } }
// planks: long grain, joints, paint worn thin
export function wood(g, x, y, w, h, { seed = 1, plank = 96, base = ['#24100b', '#1a0c08'] } = {}) {
  const R = dice(seed), G = g.createLinearGradient(0, y, 0, y + h); G.addColorStop(0, base[0]); G.addColorStop(1, base[1]); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = G; g.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 420; i++) { const l = 60 + R() * 420, X = x + R() * (w + 200) - 200, Y = y + R() * h; g.strokeStyle = R() > 0.52 ? `rgb(170 92 56/${0.02 + R() * 0.07})` : `rgb(0 0 0/${0.06 + R() * 0.2})`; g.lineWidth = 0.5 + R() * 1.4; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + l / 2, Y + (R() - 0.5) * 5, X + l, Y + (R() - 0.5) * 3); g.stroke(); }
  for (let Y = y + plank; Y < y + h - 8; Y += plank) { g.fillStyle = 'rgb(0 0 0/.75)'; g.fillRect(x, Y, w, 2.5); g.fillStyle = 'rgb(214 140 92/.13)'; g.fillRect(x, Y + 2.5, w, 1.2); for (let i = 0; i < w / 60; i++) { g.fillStyle = `rgb(150 104 70/${0.05 + R() * 0.14})`; g.fillRect(x + R() * w, Y + (R() > 0.5 ? 3 : -3), 8 + R() * 40, 1 + R() * 2); } }
  g.restore();
}
export function cast(g, x, y, w, h, seed = 2, along = true) { // a bar of bronze, lit along its upper or left edge
  const G = along ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0); for (const s of BRONZE) G.addColorStop(...s); g.fillStyle = G; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const R = dice(seed); speck(g, x, y, w, h, (w * h) / 26, R); for (let i = 0; i < (w + h) / 90; i++) { const a = x + R() * w, b = y + R() * h, r = 10 + R() * 40, p = g.createRadialGradient(a, b, 0, a, b, r); p.addColorStop(0, `rgb(${R() > 0.6 ? '58 92 78' : '20 8 2'}/${0.1 + R() * 0.2})`); p.addColorStop(1, 'rgb(0 0 0/0)'); g.fillStyle = p; g.fillRect(a - r, b - r, 2 * r, 2 * r); } g.restore();
}
export function rivet(g, x, y, r) { g.fillStyle = 'rgb(0 0 0/.6)'; g.beginPath(); g.arc(x + r * 0.2, y + r * 0.35, r * 1.18, 0, 7); g.fill(); const G = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.05, x, y, r); G.addColorStop(0, '#ffe3ae'); G.addColorStop(0.3, '#b98444'); G.addColorStop(0.75, '#5c3c1b'); G.addColorStop(1, '#22140a'); g.fillStyle = G; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
export function beads(g, x, y, w, r) { const n = Math.round(w / (r * 2.25)), s = w / n; for (let i = 0; i < n; i++) rivet(g, x + s * (i + 0.5), y, r * 0.92); }
export function wave(g, x, y, w, h) { // the running wave, raised
  const n = Math.round(w / (h * 1.5)), s = w / n, one = (o) => { g.beginPath(); for (let i = 0; i < n; i++) { const X = x + i * s + o, Y = y + o; g.moveTo(X, Y + h * 0.86); g.bezierCurveTo(X + s * 0.3, Y + h * 0.84, X + s * 0.32, Y + h * 0.12, X + s * 0.66, Y + h * 0.1); g.bezierCurveTo(X + s * 0.98, Y + h * 0.1, X + s * 0.98, Y + h * 0.62, X + s * 0.7, Y + h * 0.6); g.bezierCurveTo(X + s * 0.54, Y + h * 0.58, X + s * 0.58, Y + h * 0.36, X + s * 0.7, Y + h * 0.4); g.moveTo(X + s * 0.48, Y + h * 0.62); g.quadraticCurveTo(X + s * 0.6, Y + h * 0.9, X + s, Y + h * 0.86); } g.stroke(); }; g.lineCap = 'round'; g.lineWidth = h * 0.15; g.strokeStyle = 'rgb(10 5 2/.85)'; one(h * 0.07); g.strokeStyle = '#a87a42'; one(0); g.lineWidth = h * 0.05; g.strokeStyle = 'rgb(255 222 164/.75)'; one(-h * 0.035);
}
// A canvas that fills its parent and is drawn again when the size changes. draw(g, w, h, u): css pixels, u: one hundredth of the height of a full screen of 1080, in pixels
export function surface(className, draw) {
  const c = el('canvas', { className, 'aria-hidden': 'true' }); let was = '';
  const paint = () => { const w = c.clientWidth, h = c.clientHeight, k = Math.min(2, Math.max(1, devicePixelRatio || 1)), key = `${w} ${h} ${k}`; if (!w || !h || key === was) return; was = key; c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); draw(g, w, h, Math.min(innerWidth / 192, innerHeight / 108)); };
  new ResizeObserver(paint).observe(c); return c;
}
// The broad board under the two men: a wave and beads on bronze above, planks below, two upright straps
export const board = () => surface('board', (g, w, h, u) => {
  const top = 3.1 * u; wood(g, 0, top, w, h - top, { seed: 4, plank: 9.4 * u }); const V = g.createLinearGradient(0, 0, w, 0); V.addColorStop(0, 'rgb(0 0 0/.66)'); V.addColorStop(0.32, 'rgb(0 0 0/.12)'); V.addColorStop(0.5, 'rgb(120 40 16/.12)'); V.addColorStop(0.68, 'rgb(0 0 0/.12)'); V.addColorStop(1, 'rgb(0 0 0/.66)'); g.fillStyle = V; g.fillRect(0, top, w, h);
  const S = g.createLinearGradient(0, top, 0, top + 5 * u); S.addColorStop(0, 'rgb(0 0 0/.75)'); S.addColorStop(1, 'rgb(0 0 0/0)'); g.fillStyle = S; g.fillRect(0, top, w, 5 * u);
  cast(g, 0, 0, w, top, 8); g.fillStyle = 'rgb(14 7 3/.6)'; g.fillRect(0, 0.62 * u, w, 1.5 * u); wave(g, 0, 0.56 * u, w, 1.56 * u); beads(g, 0, 2.62 * u, w, 0.27 * u);
  const G = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, w * 0.42); G.addColorStop(0, 'rgb(255 176 84/.5)'); G.addColorStop(1, 'rgb(0 0 0/0)'); g.globalCompositeOperation = 'overlay'; g.fillStyle = G; g.fillRect(0, 0, w, top); g.globalCompositeOperation = 'multiply'; const D = g.createLinearGradient(0, 0, w, 0); D.addColorStop(0, '#4a4038'); D.addColorStop(0.35, '#fff'); D.addColorStop(0.65, '#fff'); D.addColorStop(1, '#4a4038'); g.fillStyle = D; g.fillRect(0, 0, w, top); g.globalCompositeOperation = 'source-over';
  for (const x of [w / 2 - 36.5 * u, w / 2 + 35.3 * u]) { g.fillStyle = 'rgb(0 0 0/.5)'; g.fillRect(x + 0.3 * u, top, 1.3 * u, h); cast(g, x, top, 1.2 * u, h - top, 5, false); for (let y = top + 2 * u; y < h; y += 5.6 * u) rivet(g, x + 0.6 * u, y, 0.36 * u); }
});
// A plate of bronze round a command
export const plate = (cls = 'plate') => surface(cls, (g, w, h, u) => { const b = 0.7 * u; cast(g, 0, 0, w, h, 12); const G = g.createLinearGradient(0, b, 0, h - b); G.addColorStop(0, '#3a0f08'); G.addColorStop(0.5, '#7a1f11'); G.addColorStop(1, '#4b130a'); g.fillStyle = G; g.fillRect(b, b, w - 2 * b, h - 2 * b); speck(g, b, b, w - 2 * b, h - 2 * b, (w * h) / 60, dice(3)); g.strokeStyle = 'rgb(0 0 0/.7)'; g.lineWidth = 2; g.strokeRect(b + 1, b + 1, w - 2 * b - 2, h - 2 * b - 2); g.strokeStyle = 'rgb(232 178 104/.4)'; g.lineWidth = 1; g.strokeRect(b + 5, b + 5, w - 2 * b - 10, h - 2 * b - 10); for (const x of [2.1 * u, w - 2.1 * u]) rivet(g, x, h / 2, 0.42 * u); });
// The stroke of red paint under what is chosen
export const stroke = () => surface('stroke', (g, w, h) => g.drawImage(brushStroke(w * 1.5, h * 1.5), 0, 0, w, h));
