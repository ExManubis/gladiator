// The seating bowl. Around the oval it is a list of strips (plain seats, stairs, openings, boxes);
// each strip has a stepped profile, and neighbouring strips are joined by upright faces.
import { CAVEA as C, RING, FLOOR, L1, LAYOUT, STAIR, PART, ARENA_Y } from './spec.js';
import { point, radius, CENTRE, fromShort, ARENA } from './plan.js';
import { along } from './geom.js';
import { eOf, has } from './common.js';

export const D = (s) => ARENA - s; // s is the distance outwards from the arena edge

// ---- levels, all derived from spec.js. s: inner edge, y: first tread, rows: number of rows
export const LEVEL = (() => {
  const z = {}; let s = 0, y = C.arenaWall; const put = (name, depth, at, rows) => { z[name] = rows ? { s, y: at, rows } : { s, y: at }; s += depth; };
  put('podium', C.podium.rows * C.podium.tread, y, C.podium.rows); y += C.podium.rows * C.podium.rise;
  put('walk1', C.walk1, y); y += C.divider; put('primum', C.primum * C.row, y, C.primum); y += C.primum * C.rise;
  put('walk2', C.walk2, y); y += C.divider; put('imum', C.imum * C.row, y, C.imum); y += C.imum * C.rise;
  put('walkIn', C.walkIn, y); y += C.rise; put('imum2', C.imum2 * C.row, y, C.imum2); y += (C.imum2 - 1) * C.rise;
  put('walk3', C.walk3, y); y += C.divider; put('summum', C.summum * C.row, y, C.summum); y += C.summum * C.rise;
  z.high = { s, y }; y += C.highWall;                                     // face and foot of the high wall
  put('walk4', C.walk4, y); y += C.rise; put('wood', C.wood * C.row, y, C.wood); y += (C.wood - 1) * C.rise;
  z.attic = { s, y }; z.gallery = { s, y: FLOOR.colonnade };              // passage behind the top row, and the colonnade over it
  return z;
})();
const Z = LEVEL;
// Every zone with rows of seats, from the arena upwards. part: number in PARTS. For anything that needs places on the rows.
export const ZONES = ['primum', 'imum', 'imum2', 'summum', 'wood'].map((name) => ({ name, ...Z[name], part: { primum: PART.primum, imum: PART.imum, imum2: PART.imum, summum: PART.summum, wood: PART.wood }[name] }));

const ks = CENTRE.map((_, k) => k), pickBays = (list) => ks.filter((k) => has(list, k));
export const SENATOR_BAYS = pickBays('senators'), BOX_STAIR_BAYS = ks.filter((k) => eOf(k) === LAYOUT.box);
export const EXIT_LOW = pickBays('exitLow'), EXIT_HIGH = pickBays('exitHigh'), THROUGH_LOW = pickBays('throughLow'), THROUGH_HIGH = pickBays('throughHigh'), WOOD_EXITS = pickBays('toWood');
export const AISLES = ks.filter((k) => [EXIT_LOW, EXIT_HIGH, THROUGH_LOW, THROUGH_HIGH].some((l) => l.includes(k))); // bays with a stair in at least one stone zone
const EXIT_ROW = 5, COVER_ROW = 7; // S  an exit takes the rows between these two
// Rows of a zone that a stair cuts in bay k: up to this row, 0 for none.
const stairRows = (k, zone) => {
  const all = Z[zone].rows, low = zone === 'primum' || zone === 'imum';
  if ((low ? THROUGH_LOW : THROUGH_HIGH).includes(k)) return all;
  return (zone === 'primum' && EXIT_LOW.includes(k)) || (zone === 'imum2' && EXIT_HIGH.includes(k)) ? EXIT_ROW : 0;
};

// ---- profiles: lists of treads { s0, s1, y, part, mat }
const tread = (s0, s1, y, part, mat) => ({ s0, s1, y, part, mat });
function seatRows(z, part, mat, aisle) { // aisle: number of rows with half steps
  const out = [];
  for (let r = 0; r < z.rows; r++) {
    const s = z.s + r * C.row, y = z.y + r * C.rise;
    if (r < aisle) out.push(tread(s, s + C.row / 2, y - C.rise / 2, PART.aisle, mat), tread(s + C.row / 2, s + C.row, y, PART.aisle, mat));
    else out.push(tread(s, s + C.sit, y, part, mat), tread(s + C.sit, s + C.row, y - 0.05, part, mat));
  }
  return out;
}
function walkway(z, next, mat, aisle) {
  const end = next.s, up = next.y - C.rise / 2 - z.y, n = aisle ? Math.max(0, Math.ceil(up / 0.25) - 1) : 0, t = 0.3, a = end - n * t; // small steps up to the next zone
  return [tread(z.s, a, z.y, PART.walk, mat), ...Array.from({ length: n }, (_, i) => tread(a + i * t, a + (i + 1) * t, z.y + (up * (i + 1)) / (n + 1), PART.aisle, mat))];
}
export function lowerProfile(rows = {}) { // rows: how many rows of each zone have a stair
  const p = [], T = 'travertine', M = 'marble', n = (q) => rows[q] ?? 0;
  for (let r = 0; r < C.podium.rows; r++) p.push(tread(r * C.podium.tread, (r + 1) * C.podium.tread, C.arenaWall + r * C.podium.rise, r ? PART.podium : PART.arenaWall, M));
  return [...p,
    ...walkway(Z.walk1, Z.primum, M, n('primum')), ...seatRows(Z.primum, PART.primum, M, n('primum')),
    ...walkway(Z.walk2, Z.imum, T, n('imum')), ...seatRows(Z.imum, PART.imum, T, n('imum')),
    ...walkway(Z.walkIn, Z.imum2, T, n('imum2')), ...seatRows(Z.imum2, PART.imum, T, n('imum2')),
    ...walkway(Z.walk3, Z.summum, T, n('summum')), ...seatRows(Z.summum, PART.summum, T, n('summum'))];
}
const woodProfile = (aisle) => [...walkway(Z.walk4, Z.wood, 'travertine', 0), ...seatRows(Z.wood, PART.wood, 'timber', aisle ? C.wood : 0)];
export const heightAt = (prof, s) => prof.find((t) => s >= t.s0 - 1e-6 && s < t.s1 - 1e-6)?.y ?? prof.at(-1).y;

// Replace the part of a profile between sa and sb. mode: { cut: bottom, head } for an opening, { y } for a flat piece, { lift } for a rim.
function patch(prof, sa, sb, mode) {
  const out = [];
  for (const t of prof) {
    if (t.s1 <= sa + 1e-6 || t.s0 >= sb - 1e-6) { out.push(t); continue; }
    if (t.s0 < sa - 1e-6) out.push({ ...t, s1: sa });
    if (mode.lift) out.push({ ...t, s0: Math.max(t.s0, sa), s1: Math.min(t.s1, sb), y: t.y + mode.lift, part: mode.part ?? t.part });
    if (t.s1 > sb + 1e-6) out.push({ ...t, s0: sb });
  }
  if (!mode.lift) out.push({ s0: sa, s1: sb, y: mode.cut ?? mode.y, part: mode.part, mat: mode.mat ?? 'marble', skip: mode.cut !== undefined, head: mode.head, under: mode.under });
  return out.sort((a, b) => a.s0 - b.s0);
}

// ---- openings where stairs come up into the seats
function mouth(sBase, yBase, sTop, yTop, cover, clear, steps = Math.round((yTop - yBase) / STAIR.steepRise)) { // cover: where the seats close over the stair again
  const y = (s) => yTop - ((yTop - yBase) * (s - sTop)) / (sBase - sTop);
  return { sBase, yBase, sTop, yTop, cover, clear, cut: y(cover), steps, at: y };
}
const run = (y0, y1) => Math.round((y1 - y0) / STAIR.steepRise) * 0.31, exitY = (z) => z.y + (EXIT_ROW - 1) * C.rise, senS = ARENA - RING.IV[1];
export const MOUTH = {
  primum: mouth(ARENA - RING.III[1], L1, Z.primum.s + EXIT_ROW * C.row, exitY(Z.primum), Z.primum.s + COVER_ROW * C.row, 2.2),
  imum: mouth(Z.imum2.s + EXIT_ROW * C.row + run(FLOOR.two, exitY(Z.imum2)), FLOOR.two, Z.imum2.s + EXIT_ROW * C.row, exitY(Z.imum2), Z.imum2.s + COVER_ROW * C.row, 2.2), // the exits of the middle zone, in its second part
  senator: mouth(senS, L1, senS - 11 * STAIR.senator[0], C.arenaWall, 4 * C.podium.tread, 2.15, 11),
  wood: mouth(ARENA - 12.0, FLOOR.three + 2.55, Z.wood.s, Z.walk4.y, Z.wood.s + 3 * C.row, 2.3, 8), // last flight of the double stairs behind the high wall
};
export const BOX_Y = C.arenaWall + 3 * 0.21;                         // S  three steps above the top of the arena wall
export const BOX = { hw: 5.25, depth: C.podium.rows * C.podium.tread }; // S
export const GATE = { hw: 2.1, tunnel: 1.95, end: 4.95 };             // S  end: where the open part of the gate passage starts
export const gateFloor = (d) => L1 + ((ARENA_Y - L1) * Math.max(0, d - RING.IV[1])) / (ARENA - RING.IV[1]); // ramp from corridor IV to the sand

const LAND = { y: C.arenaWall, part: PART.podium };                  // flat landing at the head of the senators' stairs
const wallOver = (p, m, up) => patch(p, m.cover, m.cover + 0.25, { lift: up, part: PART.parapet }); // the parapet over the opening
const cutOut = (p, m, part) => patch(p, m.sTop, m.cover, { cut: m.cut, head: m.cut + m.clear, part, under: m.at }), rim = (p, m, up) => patch(p, m.sTop, m.cover, { lift: up, part: PART.parapet });
const land = (p) => patch(p, C.podium.tread, MOUTH.senator.sTop, LAND);

// ---- drawing
// bounds: [{ phi(d), profile after this bound }]
function drawStrips(b, bounds, base, seg) {
  const n = bounds.length;
  for (let i = 0; i < n; i++) {
    const A = bounds[i], B = bounds[(i + 1) % n], turn = i + 1 === n ? Math.PI * 2 : 0;
    const prof = A.prof, L = (d) => A.phi(d), R = (d) => B.phi(d) + turn, m = Math.max(1, Math.ceil((R(D(0)) - L(D(0))) / seg));
    const f = (d, t) => L(d) + (R(d) - L(d)) * t;
    for (let j = 0; j < m; j++) {
      const t0 = j / m, t1 = (j + 1) / m;
      const P = (s, y, t) => point(f(D(s), t), D(s), y), U = (s, t) => f(D(s), t) * radius(f(D(s), 0.5), D(s));
      const riser = (s, y0, y1, part, mat) => {
        if (Math.abs(y1 - y0) < 1e-4) return;
        const dir = y1 > y0 ? -1 : 1, mid = f(D(s), (t0 + t1) / 2), h = [Math.cos(mid) * dir, 0, Math.sin(mid) * dir];
        b.quad(`solid:${mat}`, part, P(s, y0, t0), P(s, y0, t1), P(s, y1, t1), P(s, y1, t0), h, [[U(s, t0), y0], [U(s, t1), y0], [U(s, t1), y1], [U(s, t0), y1]], [], y1 > y0 ? [0.5, 0.5, 1, 1] : [0.8, 0.8, 0.6, 0.6]);
      };
      if (base !== null && prof[0].y > base + 0.1) riser(prof[0].s0, base, prof[0].y, prof[0].part, prof[0].mat);
      prof.forEach((t, q) => {
        if (!t.skip) b.quad(`solid:${t.mat}`, t.part, P(t.s0, t.y, t0), P(t.s0, t.y, t1), P(t.s1, t.y, t1), P(t.s1, t.y, t0), [0, 1, 0], [[U(t.s0, t0), t.s0], [U(t.s0, t1), t.s0], [U(t.s1, t1), t.s1], [U(t.s1, t0), t.s1]], [], (prof[q + 1]?.y ?? 0) > t.y + 0.1 ? [1, 1, 0.55, 0.55] : [1, 1, 1, 1]);
        const nx = prof[q + 1]; if (!nx || t.head === Infinity) return;
        const up = nx.y > t.y ? nx : t;
        riser(t.s1, t.head ?? t.y, nx.y, up.part, up.mat);
      });
    }
    // upright faces between this strip and the next one
    const Q = B.prof, cuts = [...new Set([...prof, ...Q].flatMap((t) => [t.s0, t.s1]).map((v) => +v.toFixed(5)))].sort((a, c) => a - c);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const s0 = cuts[c], s1 = cuts[c + 1], mid = (s0 + s1) / 2, tp = prof.find((t) => mid > t.s0 && mid < t.s1), tq = Q.find((t) => mid > t.s0 && mid < t.s1);
      if (!tp || !tq || Math.abs(tp.y - tq.y) < 1e-4) continue;
      const hi = tp.y > tq.y ? tp : tq; let lo = Math.min(tp.y, tq.y);
      const step = (tp.y > tq.y ? tq : tp).under, low = (s) => (step ? Math.max(lo, step(s) - 0.1) : lo); // the sides of an opening follow the stair down
      const door = A.door ?? B.door; if (door && mid > door.s0 && mid < door.s1 && lo === ARENA_Y) lo = door.y;
      const E = (s, y) => point(R(D(s)), D(s), y), h = along(R(D(mid))).map((v) => v * (tp.y > tq.y ? 1 : -1));
      b.quad(`solid:${hi.mat}`, hi.part, E(s0, low(s0)), E(s1, low(s1)), E(s1, hi.y), E(s0, hi.y), h, [[s0, lo], [s1, lo], [s1, hi.y], [s0, hi.y]]);
    }
  }
}
export const offsetBy = (k, x, dMax = Infinity) => (d) => CENTRE[k] + x / radius(CENTRE[k], Math.min(d, dMax));

export const STRIPS = {}; // filled by buildSeating, read by interior-seats.js
export function buildSeating(b) {
  const bounds = [], lim = D(6.6), seg = Math.PI / 90;
  const strip = (k, xs, make, dMax = lim, extra = () => ({})) => xs.forEach((x, i) => { const p = make(i); bounds.push({ phi: offsetBy(k, x, dMax), prof: p.solid ?? p, drawn: p.drawn ?? p.solid ?? p, order: CENTRE[k] + x / 1000, ...extra(i) }); });
  for (let k = 0; k < 80; k++) {
    const j = fromShort(k), rows = Object.fromEntries(['primum', 'imum', 'imum2', 'summum'].map((z) => [z, stairRows(k, z)])), aisle = Object.values(rows).some(Boolean), half = C.aisleWidth / 2;
    const seat = lowerProfile(), stair = lowerProfile(rows), sen = SENATOR_BAYS.includes(k) || BOX_STAIR_BAYS.includes(k);
    const exits = [EXIT_LOW.includes(k) && MOUTH.primum, EXIT_HIGH.includes(k) && MOUTH.imum].filter(Boolean);
    if (j === 0) { // a box
      const part = k === 40 ? PART.boxN : PART.boxS, box = (p) => patch(p, 0, BOX.depth, { y: BOX_Y, part, mat: 'marbleColour' });
      strip(k, [-BOX.hw, -half, half, BOX.hw], (i) => [box(seat), box(stair), box(seat), land(seat)][i], Infinity);
    } else if (j === 20) { // a gate; what is above its arch is drawn by building.js
      const gate = (p) => { const q = patch(p, 0, GATE.end, { y: ARENA_Y, part: PART.passage, mat: 'paving' }); q[0].head = Infinity; q[0].skip = true; return q; }, door = { s0: ARENA - RING.V[1], s1: ARENA - RING.V[0], y: ARENA_Y + 2.52 };
      strip(k, [-GATE.hw, -half, half, GATE.hw], (i) => [gate(seat), gate(stair), gate(seat), seat][i], Infinity, (i) => (i % 2 ? {} : { door }));
    } else if (sen || exits.length) {
      const open = (p) => { let q = exits.reduce((r, m) => cutOut(r, m, PART.stair), p); if (sen) q = land(cutOut(q, MOUTH.senator, SENATOR_BAYS.includes(k) ? PART.senStair : PART.boxStair)); return q; };
      const over = (p) => (sen ? [...exits, MOUTH.senator] : exits).reduce((r, m) => wallOver(r, m, 0.75), open(p)), side = (p, court) => (sen && court ? land(p) : p), rims = (p, court) => { let q = exits.reduce((r, m) => rim(r, m, 0.7), p); if (sen) q = court ? land(rim(q, MOUTH.senator, 0.6)) : rim(q, MOUTH.senator, 0.6); return q; };
      // beside a box the landing runs on to the steps of the box
      const court = (dir) => BOX_STAIR_BAYS.includes(k) && Math.sign(Math.sin(CENTRE[Math.round(k / 40) * 40 % 80] - CENTRE[k])) === dir, R = (dir) => ({ solid: rims(seat, court(dir)), drawn: side(seat, court(dir)) }), S = { solid: over(seat), drawn: open(seat) }, A = { solid: over(stair), drawn: open(stair) };
      if (aisle) strip(k, [-1.25, -1, -half, half, 1, 1.25], (i) => [R(-1), S, A, S, R(1), side(seat, court(1))][i]); else strip(k, [-1.25, -1, 1, 1.25], (i) => [R(-1), S, R(1), side(seat, court(1))][i]);
    } else if (aisle) strip(k, [-half, half], (i) => [stair, seat][i]);
  }
  bounds.sort((p, q) => p.order - q.order);
  drawStrips(b, bounds, ARENA_Y - 0.4, seg);

  // timber seats at the top: a stair in every bay makes the 80 sections, and some have a door below
  const w = [], q = C.woodAisle / 2, M = MOUTH.wood;
  for (let k = 0; k < 80; k++) {
    const cut = (p) => cutOut(p, M, PART.stair), xs = WOOD_EXITS.includes(k) ? [[-1, cut(woodProfile(false))], [-q, cut(woodProfile(true))], [q, cut(woodProfile(false))], [1, woodProfile(false)]] : [[-q, woodProfile(true)], [q, woodProfile(false)]];
    for (const [x, prof] of xs) w.push({ phi: offsetBy(k, x), prof, drawn: prof });
  }
  drawStrips(b, w, null, seg);
  STRIPS.stone = bounds; STRIPS.wood = w;
  return bounds;
}

// For anything that is put on the seats: is the place (bay k, x metres from its middle, s outwards from the arena) free of
// stairs, openings and parapets? room: metres to keep clear on both sides.
export function seatFree(k, x, s, room = 0.25) {
  const r = radius(CENTRE[((k % 80) + 80) % 80], D(s)); // the bays are narrow near the ends, so a stair of the next bay can reach in
  return [-1, 0, 1].every((i) => { const a = ((k % 80) + 80) % 80, c = (a + i + 80) % 80, t = CENTRE[a] - CENTRE[c]; return freeOf(c, x + Math.atan2(Math.sin(t), Math.cos(t)) * r, s, room); });
}
function freeOf(k, x, s, room) {
  const near = (w) => Math.abs(x) < w + room, m = (q) => s > q.sTop - 0.4 && s < q.cover + 0.3;
  if (s >= Z.wood.s) return !(near(C.woodAisle / 2) || (WOOD_EXITS.includes(k) && m(MOUTH.wood) && near(1.1)));
  if ((EXIT_LOW.includes(k) && m(MOUTH.primum) && near(1.25)) || (EXIT_HIGH.includes(k) && m(MOUTH.imum) && near(1.25))) return false;
  const z = ['primum', 'imum', 'imum2', 'summum'].find((n) => s >= Z[n].s && s < Z[n].s + Z[n].rows * C.row);
  if (z) { const r = Math.floor((s - Z[z].s) / C.row); return !(r < stairRows(k, z) && near(C.aisleWidth / 2)); }
  if (s < Z.podium.rows * C.podium.tread) { const j = fromShort(k), r = radius(CENTRE[k], Math.min(D(s), D(6.6))); if ([...SENATOR_BAYS, ...BOX_STAIR_BAYS].includes(k) && near(1.25) && s < MOUTH.senator.cover + 0.3) return false;
    const off = (a) => { let t = CENTRE[k] + x / r - CENTRE[a]; t = Math.atan2(Math.sin(t), Math.cos(t)); return Math.abs(t) * r; }; return j < 5 ? Math.min(off(0), off(40)) > BOX.hw + 3.6 : j > 15 ? Math.min(off(20), off(60)) > GATE.hw + 0.3 + room : true; }
  return true;
}
