// The signs of the blows, the one drawing of them for the bout, the briefing and the page of the controls. No imports, so that every screen may take it.
// A cut: a broad blade where it starts, then its way on through the middle to an arrow on the far side. cutR starts at his right and goes left, as the hand does.
// A thrust: two points that close in on the middle, level for the body, from above for over the rim, from below for under the shield.
// 200 units wide, the middle is 0 0. Fill it bone white with a dark edge (paint-order stroke): it must stand on sand, red and black.
const F = (n) => n.toFixed(1), TURN = { cutR: '', cutL: 'scale(-1 1)', cutD: 'rotate(-90)', cutU: 'rotate(90)' }, TILT = { thrust: 0, over: -47, low: 47 };
export const WAY = 'M-13 1.4C-33 9.6 -50 11.6 -65.5 10.2Q-65 6 -67.5 1.2Q-78 4.6 -90 5.4Q-79 11.6 -70.6 19.6Q-67 16 -65.8 13.4C-50 15 -33 13.2 -14.3 5.4Z'; // from the middle on to the arrow
const blade = (c) => { const w = 1 + c * 17; return `M86 -27C72 ${F(-31 - w)} 42 ${F(-22 - w * 0.8)} 13 -3C38 ${F(-14 + w * 0.12)} 64 ${F(-21 + w * 0.12)} 86 -27Z`; };
const points = (c, tilt) => { const w = 4 + c * 7, a = (tilt * Math.PI) / 180, x = Math.cos(a), y = Math.sin(a), at = (m, p, q) => `${F(m * (p * x - q * y))} ${F(p * y + q * x)}`; return [1, -1].map((m) => `M${at(m, 14, 0)}L${at(m, 63, -w)}L${at(m, 56, 0)}L${at(m, 63, w)}Z`).join(''); };
// line: a name of BLOWS in kinds.js; charge 0..1. { blade: path, way: path or '', turn: for transform, cut }; null for a blow without a sign (shove, net)
export function sign(line, charge = 0.35) { if (line === 'cut') line = 'cutR'; if (line in TURN) return { blade: blade(charge), way: WAY, turn: TURN[line], cut: true }; if (line in TILT) return { blade: points(charge, TILT[line]), way: '', turn: '', cut: false }; return null; }
// What became of it. Solid: it went in. A thick empty ring: it was stopped, and the blade springs back. Both: it met the man, and his metal held.
export const CUT = 'M84 -25C56 -25 28 -13 0 -4.5C-30 4 -62 9 -92 6C-62 16 -28 14.5 2 6C30 -2 60 -14 84 -25Z', STAB = 'M0 -21L6.5 -6.5L21 0L6.5 6.5L0 21L-6.5 6.5L-21 0L-6.5 -6.5Z'; // through the middle and out on the far side; into the middle
// The same as a finished picture for a page: <svg class="sign-art">. Its size comes from the style sheet; the attributes only set what the sheet leaves open.
export function signPicture(line, charge = 0.35) {
  const S = (tag, a, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; }, s = sign(line, charge); if (!s) return null;
  return S('svg', { class: 'sign-art', viewBox: '-100 -100 200 200', 'aria-hidden': 'true', fill: '#f3ecdf' }, S('g', { transform: s.turn }, ...(s.way ? [S('path', { class: 'way', d: s.way })] : []), S('path', { class: 'blade', d: s.blade })), S('circle', { class: 'point', r: 4 }));
}
