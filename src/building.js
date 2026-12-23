// Inside the building: corridors, stairs, boxes, arena, underground and lamps. The outside is in facade.js,
// the awning in awning.js and the surroundings in city.js.
import { FACADE as F, RING, VAULT, FLOOR, LAYOUT, CAVEA, STAIR, HYPO, FINISH, L1, L4, V_FLOOR, ARENA_Y, PART } from './spec.js';
import { point, radius, arc, locate, EDGE, CENTRE, fromShort, isAxis, ARENA } from './plan.js';
import { Builder, outward, along } from './geom.js';
import { buildSeating, LEVEL, MOUTH, GATE, gateFloor, BOX, SENATOR_BAYS, BOX_STAIR_BAYS, EXIT_LOW, EXIT_HIGH, WOOD_EXITS, BOX_Y, D } from './seating.js';

import { TAU, bays, start, toLong, bayAt, eOf, has, isUp, isBack, partner, fullColumn, half, clipVault, flatPoly, oval, HY, LIFT_BAYS, LIFT_D } from './common.js';
import { facade } from './facade.js';
import { velarium } from './awning.js';
import { surroundings } from './city.js';

// Shapes that are walked against but not drawn. Their finished form is in the interior-*.js files.
const hidden = (b) => Object.assign(Object.create(b), { group: (m) => b.group(`solid:${m}`) });

export function build() {
  const b = new Builder();
  facade(b); corridors(b); radials(b); serviceCorridor(b);
  buildSeating(b); highWall(b); upper(b); boxes(hidden(b)); arena(b); underground(b); surroundings(b); lamps();
  const awning = new Builder(); velarium(awning, b);
  return { main: b, awning };
}

// ------------------------------------------------------------------ openings, also read by interior-rooms.js for the frames
const J = 0.02;
export const GATEWAY = { spring: 1.9, rise: 0.55 }; // low, because corridor IV lies under the first rows
export const HOLES = {
  // second wall, between corridors I and II
  pier: (k, storey) => (storey === 0 ? [{ x: 0, w: isAxis(k) ? 4.4 : 3.7, y: L1, h: 6.4 }]
    : storey === 1 ? [{ x: 0, w: 3.5, y: FLOOR.two, h: 4.8 }, { x: 0, w: 1.3, y: FLOOR.twoUpper + 0.45, h: 0.85, rect: true, sill: true }]
      : [has('threeDoors', k) ? { x: 0, w: 1.7, y: FLOOR.three, h: 2.5, rect: true } : { x: 0, w: 1.4, y: FLOOR.three + 0.95, h: 1.5, rect: true, sill: true }]),
  // third wall, on the ground: open, or shut with a door because a stair fills the bay
  third: (k) => (isAxis(k) ? { x: 0, w: GATE.tunnel * 2, y: L1, h: 4, spring: 2.5, rise: 1.05 } : isUp(k) ? { x: 0, w: 3, y: L1, h: 2.9, rect: true } : has('open', k) ? { x: 0, w: 3, y: L1, spring: 2.6, rise: 0.95, h: 4 } : null),
  // third wall, second storey; the last one is on the upper level
  thirdUp: (k) => [isBack(k) && { x: 0, w: 3, y: FLOOR.two, h: 2.9, rect: true }, has('straight', k) && { x: 0, w: 2.8, y: FLOOR.two, h: 2.6, rect: true }, EXIT_HIGH.includes(k) && { x: 0, w: 2, y: FLOOR.two, h: 2.2, rect: true },
    has('turning', k) && { x: -1, w: 1.6, y: FLOOR.two, h: 2.5, rect: true }, has('turning', k) && { x: 1, w: 1.6, y: FLOOR.twoUpper, h: 2.5, rect: true }].filter(Boolean),
  threeOut: (k) => (isAxis(k) ? [HOLES.third(k)] : has('open', k) ? [HOLES.third(k)] : has('straight', k) ? [{ x: 0, w: 2.8, y: L1, h: 2.6, rect: true }] : isUp(k) || isBack(k) ? [{ x: 0, w: 1.4, y: FLOOR.mezzanine + 0.95, h: 1.5, rect: true, sill: true }] : []),
  threeIn: (k) => (isAxis(k) ? [{ x: 0, w: GATE.tunnel * 2, y: L1, ...GATEWAY, h: 2.45 }] : EXIT_LOW.includes(k) ? [{ x: 0, w: 2, y: L1, h: 2.2, rect: true }] : has('toIV', k) ? [{ x: 0, w: 2.1, y: L1, ...GATEWAY, h: 2.45 }] : []),
  fourOut: (k) => (isAxis(k) ? [{ x: 0, w: GATE.tunnel * 2, y: L1, ...GATEWAY, h: 2.45 }] : has('toIV', k) ? [{ x: 0, w: 2.1, y: L1, ...GATEWAY, h: 2.45 }] : []),
  fourIn: (k) => (fromShort(k) === 20 ? [{ x: 0, w: GATE.tunnel * 2, y: L1, ...GATEWAY, h: 2.45 }] : SENATOR_BAYS.includes(k) || BOX_STAIR_BAYS.includes(k) ? [{ x: 0, w: 2, y: L1, h: 2.15, rect: true }] : eOf(k) === LAYOUT.toV ? [{ x: 0, w: 2, y: L1, h: 2.2, rect: true }] : []),
  high: (k) => (WOOD_EXITS.includes(k) ? { x: 0, w: 1.5, y: LEVEL.high.y, h: 2.75, rect: true } : { x: 0, w: 1.15, y: FLOOR.three + 0.95, h: 1.75, rect: true, sill: true }),
  attic: (k) => (k % 2 ? { x: 0, w: 1.1, y: LEVEL.attic.y, h: 2.1, rect: true } : null),
};

// ------------------------------------------------------------------ ring corridors
export const RING_STAIRS = []; // the stairs that run along a corridor. phi0 is the foot
export const ATTIC = [2.0, D(LEVEL.attic.s) - 0.8]; // passage behind the timber seats, between the outside wall and the wall of the colonnade
for (let q = 0; q < 4; q++) {
  const mk = (e, d0, d1, y0, y1, holeFrom, kind) => {
    const jf = 20 - e, at = (j) => { const lo = Math.floor(j), a = CENTRE[bayAt(q, lo)]; let c = CENTRE[bayAt(q, lo + 1)]; if (c - a > 3) c -= TAU; if (a - c > 3) c += TAU; return a + (c - a) * (j - lo); };
    const steps = Math.round((y1 - y0) / STAIR.steepRise), phi0 = at(jf), dir = Math.sign(at(jf - 1) - phi0), m = (d0 + d1) / 2;
    const target = arc(phi0, m) + dir * steps * STAIR.tread; let phi1 = phi0; while (dir * (target - arc(phi1, m)) > 0) phi1 += dir * 0.0005;
    const t = (holeFrom - y0) / (y1 - y0), h = phi0 + (phi1 - phi0) * t;
    RING_STAIRS.push({ kind, phi0, phi1, dir, d0, d1, y0, y1, steps, hole: [Math.min(h, phi1), Math.max(h, phi1)] });
  };
  for (const e of LAYOUT.ringUp) mk(e, RING.II[0] + 0.08, RING.II[0] + 1.75, FLOOR.twoUpper, FLOOR.three, FLOOR.twoUpper + 0.5, 'A');
  for (const e of LAYOUT.toColonnade) mk(e, ATTIC[0] + 0.72, ATTIC[0] + 2.0, LEVEL.attic.y, FLOOR.colonnade, LEVEL.attic.y + 0.5, 'C');
}
// Split the full circle at the holes of one kind of stair and call fn(phi0, phi1, stairOrNull).
function around(kind, fn) {
  const hs = RING_STAIRS.filter((s) => s.kind === kind).map((s) => { let [a, c] = s.hole; while (a < start) { a += TAU; c += TAU; } while (a > start + TAU) { a -= TAU; c -= TAU; } return { a, c, s }; }).sort((p, q) => p.a - q.a);
  let at = start; for (const { a, c, s } of hs) { fn(at, a, null); fn(a, c, s); at = c; } fn(at, start + TAU, null);
}
const segs = (a, c) => Math.max(1, Math.round((c - a) / (TAU / 240)));
const arch = ([d0, d1], y, [spring, rise], n) => half(rise, y + spring, d0, d1, n);
// Floor and vault round a stair that comes up beside the outer wall of a corridor.
function stairWell(b, kind, [d0, d1], y0, vault, yTop, floor, floorTo) {
  around(kind, (p, q, s) => {
    const n = segs(p, q), v = arch([d0, d1], y0, vault, 24);
    if (!s) { b.sweep(floor, PART.ringA, [[d0 - 0.2, yTop], [floorTo, yTop]], p, q, n); b.sweep('plaster', PART.ringA, v.filter((_, i) => i % 2 === 0), p, q, n, -1, true); return; }
    b.sweep(floor, PART.ringA, [[d0 - 0.2, yTop], [s.d0, yTop]], p, q, n); b.sweep(floor, PART.ringA, [[s.d1, yTop], [floorTo, yTop]], p, q, n);
    const c = clipVault(v, s.d1 + 1e-6), y = v.reduce((l, t) => (t[0] < s.d1 ? t : l)), f = (s.d1 - y[0]) / (c[0][0] - y[0]), cut = [s.d1, y[1] + (c[0][1] - y[1]) * f];
    b.sweep('plaster', PART.ringA, [cut, ...c], p, q, n, -1, true); b.sweep('plaster', PART.ringA, [cut, [s.d1, yTop]], p, q, n, 1);
    b.sweep('plaster', PART.ringA, [[d0 + 0.002, y0 + vault[0] - 0.02], [d0 + 0.002, yTop - 0.002], [s.d0, yTop - 0.002]], p, q, n, -1);
    if (s.d0 - d0 > 0.3) b.sweep('plaster', PART.ringA, [[s.d0, y0 + vault[0]], [s.d0, yTop]], p, q, n, -1);
    endWall(b, [...v.filter((t) => t[0] < s.d1), cut], yTop, p, q); railing(b, s, yTop);
  });
}
// Closes both ends of a stair well between the curve of the vault and the floor above it.
function endWall(b, curve, y, p, q) {
  for (const e of [p, q]) for (let i = 0; i + 1 < curve.length; i++) { const [a, g] = [curve[i], curve[i + 1]]; b.quad('plaster', PART.stair, point(e, a[0], a[1]), point(e, g[0], g[1]), point(e, g[0], y), point(e, a[0], y), along(e).map((t) => t * (e === p ? 1 : -1)), [[a[0], a[1]], [g[0], g[1]], [g[0], y], [a[0], y]]); }
}
function railing(b, s, y) {
  const n = 14, [a, c] = s.hole, bar = (d0, d1) => { for (let i = 0; i < n; i++) b.ringBox('travertine', PART.stair, a + ((c - a) * (i + 0.5)) / n, d0, d1, y, y + 0.9, ((c - a) / n / 2) * radius(a, d1)); };
  bar(s.d1, s.d1 + 0.18); if (s.kind !== 'A') bar(s.d0 - 0.18, s.d0);
  const foot = s.dir > 0 ? a : c; b.ringBox('travertine', PART.stair, foot, s.d0, s.d1, y, y + 0.9, 0.09); // closed end above the foot
}

function corridors(b) {
  const { I, II, III, IV, wall3: w3, thin } = RING, full = [start, start + TAU, 240], T = 'travertine', A = PART.ringA, { two, twoUpper, three } = FLOOR;
  const floor = (mat, part, d0, d1, y) => b.sweep(mat, part, [[d0, y], [d1, y]], ...full);
  floor('paving', A, -F.baseSteps[1][1], w3 + 0.06, L1); floor('paving', A, I[0] - 0.05, w3 + 0.06, two); floor('paving', A, I[1] + 0.02, w3 + 0.06, twoUpper);
  const vault = (r, y, v) => b.sweep('plaster', A, arch(r, y, v), ...full, -1, true);
  vault(I, L1, VAULT.I); vault(II, L1, VAULT.II); vault(I, two, VAULT.twoI);
  // corridor II of the second storey in two levels, with the stairs to the third
  const cross = (r, y, [spring, rise]) => { for (const k of bays) b.crossVault('plaster', PART.cross, k, r[0], r[1], y + spring, rise, Math.min(...[r[0], r[1]].map((d) => ((EDGE[k + 1] - EDGE[k]) * radius(CENTRE[k], d)) / 2)) - 0.42); };
  cross(II, two, VAULT.twoII); cross(I, three, VAULT.threeI);
  floor('paving', A, I[0] - 0.05, II[0] - 0.19, three); stairWell(b, 'A', II, twoUpper, VAULT.twoUpper, three, 'paving', D(LEVEL.high.s) - CAVEA.highWallThick + 0.02);
  // corridor II of the third storey, open where a flight goes up to the wooden seats
  { const out = D(LEVEL.high.s) - CAVEA.highWallThick, v = arch([thin, out], three, VAULT.threeII, 24), e1 = WOOD_STAIR.d[1], i = v.findIndex((p) => p[0] > e1), f = (e1 - v[i - 1][0]) / (v[i][0] - v[i - 1][0]), short = [...v.slice(0, i), [e1, v[i - 1][1] + (v[i][1] - v[i - 1][1]) * f]];
    const cuts = WOOD_EXITS.map((k) => { const w = 1.12 / radius(CENTRE[k], 11.7); let c = CENTRE[k]; while (c < start) c += TAU; while (c > start + TAU) c -= TAU; return [c - w, c + w]; }).sort((p, q) => p[0] - q[0]);
    cuts.forEach(([p, q], n) => { const next = n + 1 < cuts.length ? cuts[n + 1][0] : cuts[0][0] + TAU; b.sweep('plaster', A, short, p, q, 2, -1, true); b.sweep('plaster', A, v, q, next, segs(q, next), -1, true); }); }
  // small ledges behind the springing of each vault close the seam with the wall
  const ledge = (r, y, part = A) => { b.sweep('plaster', part, [[r[0] - 0.15, y], [r[0] + 0.004, y]], ...full, -1); b.sweep('plaster', part, [[r[1] - 0.004, y], [r[1] + 0.15, y]], ...full, -1); };
  ledge(I, L1 + VAULT.I[0]); ledge(II, L1 + VAULT.II[0]); ledge(I, two + VAULT.twoI[0]); ledge(III, L1 + VAULT.III[0], PART.ringS); ledge(IV, L1 + VAULT.IV[0], PART.ringS);
  for (const s of RING_STAIRS) b.ringFlight({ ...s, part: PART.link });

  for (const k of bays) {
    // second wall: travertine piers below, a thinner plastered wall on the third storey
    b.wallBay(T, A, k, I[1], II[0], L1, two, HOLES.pier(k, 0)); b.wallBay(T, A, k, I[1], II[0], two, three, HOLES.pier(k, 1));
    b.wallBay('red', A, k, I[1], thin, three, three + VAULT.threeI[0] + VAULT.threeI[1] + 0.05, HOLES.pier(k, 2));
    const h = HOLES.third(k); b.wallBay('red', A, k, II[1], w3, L1, two, h ? [h] : [], 'plaster'); b.wallBay('red', A, k, II[1], w3, two, three, HOLES.thirdUp(k), 'plaster');
  }
  // corridors III and IV
  floor('paving', PART.ringS, III[0] - 0.2, III[1] + 0.2, L1); b.sweep('plaster', PART.ringS, arch(III, L1, VAULT.III), ...full, -1, true);
  floor('marbleFloor', PART.ringS, IV[0] - 0.2, IV[1] + 0.2, L1); b.sweep('coffer', PART.ringS, arch(IV, L1, VAULT.IV), ...full, -1, true);
  for (const k of bays) {
    b.face('red', PART.ringS, k, III[0], L1, L1 + VAULT.III[0], HOLES.threeOut(k), -1); b.face('red', PART.ringS, k, III[1], L1, L1 + VAULT.III[0], HOLES.threeIn(k), 1);
    const iv = fromShort(k) < 19 ? hidden(b) : b; // interior-rooms.js draws these walls
    iv.face('marbleWall', PART.ringS, k, IV[0], L1, L1 + VAULT.IV[0], HOLES.fourOut(k), -1, gateRange(k, IV[0])); iv.face('marbleWall', PART.ringS, k, IV[1], L1, L1 + VAULT.IV[0], HOLES.fourIn(k), 1, gateRange(k, IV[1]));
  }
}
// Close to the arena the long-axis bay is narrower than the gate passage, so its neighbours give way.
function gateRange(k, d) {
  const j = fromShort(k), w = 2.3; if (j < 19) return undefined;
  const g = j === 20 ? k : k + toLong(k), r = radius(CENTRE[g], d); if (j === 20) return [CENTRE[k] - w / r, CENTRE[k] + w / r];
  return toLong(k) > 0 ? [EDGE[k], CENTRE[g] - w / r] : [CENTRE[g] + w / r, EDGE[k + 1]];
}

// ------------------------------------------------------------------ radial passages and stairs
export const FLIGHTS = []; // every straight flight inside, for the worn edges of the steps
// A passage or stair along a line of [d, y] points: level pieces and flights, with a ceiling h above them.
function climb(b, { k, x = 0, hw, line, h, part = PART.stair, wall = 'plaster', floor = 'paving', noWalls = false }) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [[d0, y0], [d1, y1]] = [line[i], line[i + 1]], steps = Math.round(Math.abs(y1 - y0) / STAIR.steepRise), o = { k, x, hw, d0, d1, y0, y1, steps, part, floor };
    if (noWalls) b.flight(o); else b.tunnel({ ...o, spring: h, rise: 0, wall, vault: wall }); if (steps) FLIGHTS.push({ ...o, mat: floor === 'marble' ? 'marbleBlock' : 'travertineBlock' });
  }
}
// A level room at the turn of a stair. doors: [x0, x1] openings in the side at d0.
function turnRoom(b, k, d0, d1, x0, x1, y, h, doors, S) {
  const c = CENTRE[k], P = (x, d, q) => point(c + x / radius(c, d), d, y + q), o = outward(c), t = along(c), M = 'plaster';
  b.flat('paving', S, P(x0, d0, 0), P(x1, d0, 0), P(x1, d1, 0), P(x0, d1, 0), [0, 1, 0]); b.flat(M, S, P(x0, d0, h), P(x1, d0, h), P(x1, d1, h), P(x0, d1, h), [0, -1, 0]); b.flat(M, S, P(x0, d1, 0), P(x1, d1, 0), P(x1, d1, h), P(x0, d1, h), o);
  for (const [x, s] of [[x0, 1], [x1, -1]]) b.flat(M, S, P(x, d0, 0), P(x, d1, 0), P(x, d1, h), P(x, d0, h), t.map((v) => v * s));
  const e = [x0, ...doors.flat(), x1]; for (let i = 0; i < e.length; i += 2) if (e[i + 1] - e[i] > 0.01) b.flat(M, S, P(e[i], d0, 0), P(e[i + 1], d0, 0), P(e[i + 1], d0, h), P(e[i], d0, h), o.map((v) => -v));
}
function radials(b) {
  const { wall3: w3, III, IV, V, mezzanine: Z } = RING, { two, twoUpper, mezzanine } = FLOOR; FLIGHTS.length = 0;
  for (const k of bays) {
    if (WOOD_EXITS.includes(k)) toWood(b, k);
    if (isAxis(k)) {
      const o = { k, y0: L1, hw: GATE.tunnel, part: PART.passage, wall: 'marbleWall' };
      b.tunnel({ ...o, d0: w3, d1: III[0], spring: 2.5, rise: 1.05 }); b.tunnel({ ...o, d0: III[1], d1: IV[0], ...GATEWAY });
      if (fromShort(k) === 20) {
        const end = D(GATE.end), P = (x, d) => point(CENTRE[k] + x / radius(CENTRE[k], d), d, gateFloor(d)); b.tunnel({ ...o, d0: IV[1], d1: end, y1: gateFloor(end), ...GATEWAY });
        const r = radius(CENTRE[k], end), a = CENTRE[k] - GATE.hw / r, c = CENTRE[k] + GATE.hw / r, y = gateFloor(end);
        b.face('marble', PART.passage, k, end, y, C5, [{ x: 0, w: GATE.tunnel * 2, y, ...GATEWAY, h: 2.45 }], -1, [a, c]);
        { const Q = (x, d) => { const p = P(x, d); p[1] -= 0.012; return p; }, w = GATE.hw + 0.02; b.flat('paving', PART.passage, Q(-w, end - 0.2), Q(w, end - 0.2), Q(w, end + 0.2), Q(-w, end + 0.2), [0, 1, 0]); } // under the joint with the tunnel, so that no daylight shows through it
        for (let i = 0; i < 6; i++) { const e0 = end + ((ARENA + 0.02 - end) * i) / 6, e1 = end + ((ARENA + 0.02 - end) * (i + 1)) / 6, w = GATE.hw + 0.02; b.flat('paving', PART.passage, P(-w, e0), P(w, e0), P(w, e1), P(-w, e1), [0, 1, 0]); }
      }
      continue;
    }
    if (has('open', k)) b.tunnel({ k, d0: w3, d1: III[0], y0: L1, hw: 1.5, spring: 2.6, rise: 0.95, part: PART.passage });
    if (has('toIV', k)) b.tunnel({ k, d0: III[1], d1: IV[0], y0: L1, hw: 1.05, ...GATEWAY, part: PART.crossway });
    if (EXIT_LOW.includes(k)) stairMouth(b, k, MOUTH.primum, PART.stair);
    if (EXIT_HIGH.includes(k)) { b.tunnel({ k, d0: w3, d1: D(MOUTH.imum.sBase), y0: two, hw: 1, spring: MOUTH.imum.clear, rise: 0, part: PART.passage }); stairMouth(b, k, MOUTH.imum, PART.stair); }
    if (SENATOR_BAYS.includes(k) || BOX_STAIR_BAYS.includes(k)) stairMouth(b, k, MOUTH.senator, SENATOR_BAYS.includes(k) ? PART.senStair : PART.boxStair, 'marble');
    if (eOf(k) === LAYOUT.toV) { const a = CENTRE[k], w = 1 / radius(a, V[0]); climb(b, { k, hw: 1, line: [[IV[1], L1], [IV[1] + 0.2, L1], [V[0] - 0.3, V_FLOOR], [V[0], V_FLOOR]], h: 2.2, part: PART.passage }); b.face('plaster', PART.passage, k, V[0] - 0.002, V_FLOOR + 2, V_FLOOR + 2.2, [], 1, [a - w, a + w]); }
    // the long stair from the second storey down to corridor III
    if (has('straight', k)) climb(b, { k, hw: 1.4, line: [[w3, two], [III[0], L1]], h: 2.6 });
    // a pair: up from the ground to a room on the mezzanine, and from there back and up to the second storey
    if (isUp(k)) {
      const kb = partner(k), ym = L1 + 15 * (6.7 / 28), yn = mezzanine + 12 * (5.92 / 25);
      climb(b, { k, hw: 1.5, line: [[w3, L1], [20, ym], [21.7, ym], [Z[0], mezzanine]], h: 2.9 }); climb(b, { k: kb, hw: 1.5, line: [[w3, two], [20.3, yn], [22, yn], [Z[0], mezzanine]], h: 2.9 });
      mezzanineRoom(b, k, kb);
    }
    if (has('turning', k)) { const y = two + 13 * (6.2 / 26); climb(b, { k, x: -1, hw: 0.8, line: [[w3, two], [18.5, y]], h: 2.5, part: PART.link }); turnRoom(b, k, 18.5, 20.1, -1.8, 1.8, y, 2.5, [[-1.8, -0.2], [0.2, 1.8]], PART.link); climb(b, { k, x: 1, hw: 0.8, line: [[18.5, y], [w3, twoUpper]], h: 2.5, part: PART.link }); }
  }
}
const C5 = CAVEA.arenaWall + 4 * CAVEA.podium.rise; // level of the last of the senators' steps, over the arch of the gate
function mezzanineRoom(b, ka, kb) {
  const [d0, d1] = RING.mezzanine, y = FLOOR.mezzanine, [spring, rise] = VAULT.mezzanine, S = PART.mezzanine, near = (p, q) => q - TAU * Math.round((q - p) / TAU);
  const lo = CENTRE[ka] < near(CENTRE[ka], CENTRE[kb]) ? ka : kb, hi = lo === ka ? kb : ka, a = CENTRE[lo] - 1.62 / radius(CENTRE[lo], d0), e = near(a, CENTRE[hi]) + 1.62 / radius(CENTRE[hi], d0), v = half(rise, y + spring, d0, d1);
  b.sweep('paving', S, [[d0 - 0.02, y], [d1 + 0.02, y]], a, e, 8); b.sweep('plaster', S, v, a, e, 8, -1, true);
  for (const [k, p, q] of [[lo, a, EDGE[lo + 1]], [hi, near(a, EDGE[hi]), e]]) {
    const sh = Math.round((p - CENTRE[k]) / TAU) * TAU, r = [p - sh, q - sh], w = HOLES.threeOut(k)[0];
    b.face('plaster', S, k, d0, y, y + spring, [{ x: 0, w: 3, y, h: 2.9, rect: true }], -1, r); b.face('plaster', S, k, d1, y, y + spring, [w], 1, r); b.reveal('plaster', S, k, w, d1, RING.III[0]);
  }
  for (const [p, s] of [[a, 1], [e, -1]]) { const n = along(p).map((t) => t * s), P = ([d, q]) => point(p, d, q); b.flat('plaster', S, P([d0, y]), P([d1, y]), P([d1, y + spring]), P([d0, y + spring]), n); for (let i = 0; i + 1 < v.length; i++) b.quad('plaster', S, P([v[i][0], y + spring]), P([v[i + 1][0], y + spring]), P(v[i + 1]), P(v[i]), n, [[v[i][0], 3], [v[i + 1][0], 3], [v[i + 1][0], v[i + 1][1] - y], [v[i][0], v[i][1] - y]]); }
}
function stairMouth(b, k, m, part, wall = 'plaster') {
  // Covered part: walls and ceiling only; then all the steps in one run.
  b.tunnel({ k, hw: 1, part, wall, vault: wall, rise: 0, d0: D(m.sBase), d1: D(m.cover), y0: m.yBase, y1: m.cut, spring: m.clear, noFloor: true });
  climb(b, { k, hw: 1, line: [[D(m.sBase), m.yBase], [D(m.sTop), m.yTop]], part, floor: wall === 'marble' ? 'marble' : 'travertine', noWalls: true });
}
// Third storey: a passage through to the door in the high wall, two flights that meet above it, and one flight on to the timber seats.
export const WOOD_STAIR = { d: [10.2, 12.0], from: 1.25, steps: 11, tread: 0.3 };   // R  after the plan of 1877; the exact form is S
function toWood(b, k) {
  const c = CENTRE[k], y = FLOOR.three, { d: [e0, e1], from: X, steps, tread } = WOOD_STAIR, m = MOUTH.wood, thin = RING.thin, out = D(LEVEL.high.s) - CAVEA.highWallThick, v = arch([thin, out], y, VAULT.threeII, 24), P = (x, d, q) => point(c + x / radius(c, d), d, q), M = 'plaster', S = PART.stair, t = along(c), o = outward(c), low = 2.5;
  const top = (d) => { for (let i = 0; i + 1 < v.length; i++) if (d <= v[i + 1][0] + 1e-9) return v[i][1] + ((v[i + 1][1] - v[i][1]) * (d - v[i][0])) / (v[i + 1][0] - v[i][0]); return v.at(-1)[1]; };
  b.tunnel({ k, hw: 1, d0: thin, d1: out, y0: y, spring: low, rise: 0, part: PART.passage });
  for (const s of [-1, 1]) {
    b.ringFlight({ phi0: c + (s * (X + steps * tread)) / radius(c, 11.1), phi1: c + (s * X) / radius(c, 11.1), d0: e0, d1: e1, y0: y, y1: m.yBase, steps, part: S });
    // sides of the block, up to the vault; the flights lean on the middle
    for (const [a, g, base] of [[thin, e0, y], [e1, out, y]]) { const n = 6; for (let i = 0; i < n; i++) { const d0 = a + ((g - a) * i) / n, d1 = a + ((g - a) * (i + 1)) / n; b.quad(M, S, P(s * X, d0, base), P(s * X, d1, base), P(s * X, d1, top(d1) + 0.03), P(s * X, d0, top(d0) + 0.03), t.map((q) => q * s), [[d0, base], [d1, base], [d1, top(d1)], [d0, top(d0)]]); } }
    b.flat(M, S, P(s, e1, m.yBase), P(s * X, e1, m.yBase), P(s * X, e1, top(e1) + 0.1), P(s, e1, top(e1) + 0.1), o); // beside the last flight
    b.flat(M, S, P(s, e1, m.yBase), P(s, e1 + 0.15, m.yBase), P(s, e1 + 0.15, 29.75), P(s, e1, 29.75), t.map((q) => -q * s));
  }
  b.flat('paving', S, P(-X, e0, m.yBase), P(X, e0, m.yBase), P(X, e1, m.yBase), P(-X, e1, m.yBase), [0, 1, 0]); b.flat(M, S, P(-X, e0, m.yBase), P(X, e0, m.yBase), P(X, e0, top(e0) + 0.03), P(-X, e0, top(e0) + 0.03), o.map((q) => -q));
  { const h = m.cut + m.clear + 0.01, y1 = top(e1) - 0.02; b.flat(M, S, P(-1, e1, y1), P(1, e1, y1), P(1, e1, h), P(-1, e1, h), o.map((q) => -q)); b.flat(M, S, P(-1, e1, h), P(1, e1, h), P(1, D(m.cover) + 0.05, h), P(-1, D(m.cover) + 0.05, h), [0, -1, 0]); }
  climb(b, { k, hw: 1, line: [[D(m.sBase), m.yBase], [D(m.sTop), m.yTop]], part: S, noWalls: true });
  // three steps down through the high wall
  climb(b, { k, hw: 0.75, line: [[out, y], [D(LEVEL.high.s), LEVEL.high.y]], part: S, noWalls: true });
}

// ------------------------------------------------------------------ service corridor behind the arena wall
function serviceCorridor(b) {
  const [v0, v1] = RING.V, y = V_FLOOR, [H, RISE] = VAULT.V;
  for (const [ka, kc] of [[20, 60], [60, 100]]) {
    const c = (k) => CENTRE[k % 80] + (k >= 80 ? TAU : 0), p0 = c(ka) + GATE.hw / radius(c(ka), v1), p1 = c(kc) - GATE.hw / radius(c(kc), v1), seg = 100;
    b.sweep('paving', PART.ringV, [[v0 - 0.15, y], [v1 + 0.15, y]], p0, p1, seg);
    b.sweep('plaster', PART.ringV, half(RISE, y + H, v0, v1, 8), p0, p1, seg, -1, true);
    b.sweep('tuff', PART.ringV, [[v1, y], [v1, y + H]], p0, p1, seg, 1);
    b.sweep('plaster', PART.ringV, [[v0 - 0.15, y + H], [v0 + 0.004, y + H]], p0, p1, seg, -1); b.sweep('plaster', PART.ringV, [[v1 - 0.004, y + H], [v1 + 0.1, y + H]], p0, p1, seg, -1);
    for (let k = ka; k <= kc; k++) {
      const q = k % 80, sh = k >= 80 ? TAU : 0, a = Math.max(EDGE[q], p0 - sh), e = Math.min(EDGE[q + 1], p1 - sh); if (e - a < 1e-4) continue;
      const o = has('niches', q) ? { x: 0, w: 2.06, y, h: 1.8, rect: true } : eOf(q) === LAYOUT.toV ? { x: 0, w: 2, y, h: 2.0, rect: true, door: true } : null;
      b.face('tuff', PART.ringV, q, v0, y, y + H, o ? [o] : [], -1, [a, e]);
      if (o && !o.door) { b.reveal('tuff', PART.niche, q, o, v0 - 1.05, v0, true); const r = radius(CENTRE[q], v0 - 1.05); b.face('tuff', PART.niche, q, v0 - 1.05, y, y + 1.8, [], -1, [CENTRE[q] - 1.03 / r, CENTRE[q] + 1.03 / r]); }
    }
    // the passage wall runs straight and the corridor ends on a radius, so a thin wedge closes the gap
    for (const [k, p, t] of [[ka, p0, 1], [kc, p1, -1]]) { const gy = gateFloor((v0 + v1) / 2), loop = [[v1, gy], [v1, y + H], ...half(RISE, y + H, v0, v1, 8).reverse(), [v0, y + H], [v0, gy], [v1, gy]], mats = ['tuff', ...Array(10).fill('plaster'), 'tuff', 'paving'], E = ([d, h]) => point(c(k) + (t * GATE.hw) / radius(c(k), d), d, h), F = ([d, h]) => point(p, d, h), m = point(p, (v0 + v1) / 2, y + 1.3);
      for (let i = 0; i + 1 < loop.length; i++) { const [a, e] = [loop[i], loop[i + 1]], q = F(a), r = F(e); b.quad(mats[i], PART.ringV, q, r, E(e), E(a), m.map((v, n) => v - (q[n] + r[n]) / 2), [[0, a[1]], [0, e[1]], [0.2, e[1]], [0.2, a[1]]]); } }
    // The floor of the wedge is level and the ramp beside it slopes: upright pieces close the slits between them.
    for (const [k, t] of [[ka, 1], [kc, -1]]) { const mid = (v0 + v1) / 2, gy = gateFloor(mid), E = (d, h) => point(c(k) + (t * GATE.hw) / radius(c(k), d), d, h), n = along(c(k)); for (const [d, s] of [[v0, 1], [v1, -1]]) b.quad('paving', PART.ringV, E(mid, gy - 0.02), E(d, Math.min(gy, gateFloor(d)) - 0.02), E(d, Math.max(gy, gateFloor(d))), E(mid, gy), n.map((v) => v * t * s), [[mid, 0], [d, 0], [d, 0.2], [mid, 0.02]]); }
    // two steps up to the ramp of the gate at each end
    for (const [p, s] of [[p0, 1], [p1, -1]]) { const w = (0.6 * s) / radius(p, (v0 + v1) / 2); b.ringFlight({ phi0: p + w, phi1: p, d0: v0, d1: v1, y0: y, y1: gateFloor((v0 + v1) / 2), steps: 2, part: PART.ringV }); }
  }
}

// ------------------------------------------------------------------ high wall, gallery and boxes
function highWall(b) {
  const dIn = D(LEVEL.high.s), dOut = dIn - CAVEA.highWallThick, y0 = LEVEL.high.y - 0.5, top = LEVEL.walk4.y;
  for (const k of bays) {
    const o = HOLES.high(k); b.face('plaster', PART.highWall, k, dIn, y0, top + 0.02, [o], -1); b.face('red', PART.highWall, k, dOut, y0, top, [o], 1); b.reveal('marble', PART.highWall, k, o, dOut, dIn);
  }
  hidden(b).sweep('marble', PART.highWall, [[dIn, top - 0.1], [dIn, top + RAIL.h], [dIn - RAIL.t, top + RAIL.h], [dIn - RAIL.t, top]], start, start + TAU, 240, 1); // low parapet in front of the timber seats
}
export const RAIL = { h: 0.55, t: 0.18 }; // S
function upper(all) { // passage behind the wooden seats, and the colonnade over it
  const b = hidden(all), g = D(LEVEL.gallery.s), [a0, a1] = ATTIC, h = FINISH.columnHeight, full = [start, start + TAU, 240], y0 = FLOOR.colonnade, y = y0 + h, low = LEVEL.attic.y, C = PART.colonnade;
  all.sweep('paving', PART.atticPassage, [[a0, low], [g + 0.02, low]], ...full);
  all.sweep('plaster', PART.atticPassage, [[a0 + 0.7, low], [a0 + 0.7, L4 + 0.002], [a0, L4 + 0.002]], ...full, -1); // a ledge, where the wall of the top storey is thinner
  for (const k of bays) { const o = HOLES.attic(k); all.face('plaster', C, k, g, low - 0.4, y0, o ? [o] : [], -1); all.face('red', PART.atticPassage, k, a1, low, y0, o ? [o] : [], 1); if (o) all.reveal('marble', C, k, o, a1, g); }
  stairWell(all, 'C', ATTIC, low, VAULT.attic, y0, 'paving', g);
  b.sweep('marble', C, [[g, y0 - 0.6], [g, y0]], ...full, 1);
  for (const k of bays) fullColumn(b, k % 2 ? 'granite' : 'marbleGrey', C, point(EDGE[k], g - 0.55, y0), h, FINISH.columnRadius, 8);
  b.sweep('marble', C, [[g - 0.1, y0], [g - 0.1, y0 + 0.85], [g - 0.28, y0 + 0.85], [g - 0.28, y0]], ...full, 1); // parapet between the columns
  b.sweep('marble', C, [[g - 0.95, y], [g - 0.12, y], [g - 0.12, y + 0.4], [g - 0.06, y + 0.4], [g - 0.06, y + 0.85], [g + 0.2, y + 1.0], [g + 0.2, y + 1.2], [g - 0.95, y + 1.2]], ...full, 1);
  b.sweep('marble', C, [[g - 0.95, y], [g - 0.95, y + 1.2]], ...full, -1);
  b.sweep('timber', C, [[2.0, y + 0.95], [g - 0.95, y + 0.9]], ...full, -1); // ceiling
  b.sweep('paving', C, [[1.9, y + 1.42], [g + 0.2, y + 1.27]], ...full, 1);  // flat roof, a terrace for the men who work the awning
}
function boxes(b) {
  for (const k of [0, 40]) {
    const part = k === 40 ? PART.boxN : PART.boxS, c = CENTRE[k], r = (d) => radius(c, d), cloth = k === 40 ? 'purple' : 'red2';
    const y = BOX_Y, h = FINISH.boxColumn[1];
    for (const x of [-4.7, -1.75, 1.75, 4.7]) for (const s of [0.55, 4.7]) { const d = D(s), at = point(c + x / r(d), d, y); fullColumn(b, 'marbleColour', part, at, h, 0.24, 12, s < 1 && k === 40 ? 'gold' : 'marble'); }
    b.ringBox('marble', part, c, D(5.0), D(0.2), y + h, y + h + 0.45, 5.1); b.ringBox('gold', part, c, D(5.05), D(0.15), y + h + 0.45, y + h + 0.6, 5.2);
    const roof = [[D(5.1), y + h + 0.6], [D(2.6), y + h + 1.7], [D(0.1), y + h + 0.6]], w = 5.2 / r(D(2));
    b.sweep(cloth, part, roof, c - w, c + w, 8);
    for (const s of [-1, 1]) b.tri(cloth, part, ...roof.map(([d, q]) => point(c + s * w, d, q)), along(c).map((v) => v * s), [0, 0], [2.5, 1], [5, 0]);
    for (let i = 0; i < 24; i++) { const x = -5 + (i + 0.5) * (10 / 24); b.ringBox('bronze', part, c + x / r(D(0.12)), D(0.16), D(0.1), y, y + 0.85, 0.03); }
    b.ringBox('bronze', part, c, D(0.18), D(0.06), y + 0.85, y + 0.93, 5.1);
    for (const s of [-1, 1]) for (const i of [0, 1]) { const st = BOX_STEP; b.ringBox('marble', part, c + (s * (BOX.hw + st.run * (i + 0.5))) / r(D(1.25)), D(st.s1), D(st.s0), CAVEA.arenaWall, BOX_Y - 0.21 * (i + 1), st.run / 2); } // steps from the landing beside the box
    if (k === 40) { // the emperor's seat
      b.ringBox('marble', part, c + 2.6 / r(D(2.6)), D(3.2), D(1.8), y, y + 0.18, 1.0);
      b.ringBox('gold', part, c + 2.6 / r(D(2.6)), D(2.95), D(2.2), y + 0.18, y + 0.65, 0.42);
      b.ringBox('purple', part, c + 2.6 / r(D(2.6)), D(2.95), D(2.2), y + 0.65, y + 0.75, 0.42);
      b.ringBox('gold', part, c + 2.6 / r(D(2.9)), D(3.0), D(2.88), y + 0.65, y + 1.5, 0.42);
    }
  }
}
export const BOX_STEP = { run: 0.34, s0: 0.82, s1: 1.7 }; // S

// ------------------------------------------------------------------ arena
export const UNDER = { straight: [], curved: [], beams: [] }; // walls and beams, for interior-under.js
export const HOLE = { x0: 10.8, x1: 15.2, z: 0.95 };
function arena(b) {
  const h = [[HOLE.x0, -HOLE.z], [HOLE.x1, -HOLE.z], [HOLE.x1, HOLE.z], [HOLE.x0, HOLE.z]];
  // rings of sand, so that the ground can be shaded finely, then the middle
  flatPoly(b, 'sand', PART.sand, oval(ARENA - 0.02, 160), [h], ARENA_Y, 1);
  flatPoly(b, 'timber', PART.sand, oval(ARENA, 160), [h], ARENA_Y - 0.34, -1);
  for (let i = 0; i < 4; i++) { const p = h[i], q = h[(i + 1) % 4], m = [(HOLE.x0 + HOLE.x1) / 2, 0]; b.flat('timber', PART.sand, [p[0], ARENA_Y - 0.34, p[1]], [q[0], ARENA_Y - 0.34, q[1]], [q[0], ARENA_Y, q[1]], [p[0], ARENA_Y, p[1]], [m[0] - (p[0] + q[0]) / 2, 0, -(p[1] + q[1]) / 2]); }
  for (const k of LIFT_BAYS) { const p = CENTRE[k], c = point(p, LIFT_D, ARENA_Y + 0.012), t = along(p), o = outward(p), s = HYPO.liftSize / 2; hidden(b).box('timber', PART.trap, c, t.map((v) => v * s), [0, 0.012, 0], o.map((v) => v * s)); }
  // rail round the open trapdoor
  const rail = (x0, z0, x1, z1) => { for (const y of [0.5, 1.0]) b.tube('timber', PART.service, [[x0, ARENA_Y + y, z0], [x1, ARENA_Y + y, z1]], 0.045, 6); for (const t of [0, 0.5, 1]) b.tube('timber', PART.service, [[x0 + (x1 - x0) * t, ARENA_Y, z0 + (z1 - z0) * t], [x0 + (x1 - x0) * t, ARENA_Y + 1.05, z0 + (z1 - z0) * t]], 0.05, 6); };
  const e = 0.12; rail(HOLE.x0 - e, -HOLE.z - e, HOLE.x1, -HOLE.z - e); rail(HOLE.x0 - e, HOLE.z + e, HOLE.x1, HOLE.z + e); rail(HOLE.x0 - e, -HOLE.z - e, HOLE.x0 - e, HOLE.z + e);
  // service stair, going down to the west
  const n = 27, run = 0.28, deep = HYPO.floor - ARENA_Y;
  for (let i = 0; i < n; i++) { const y = ARENA_Y + (deep * (i + 1)) / n, x = HOLE.x1 - i * run; b.box('timber', PART.service, [x - run / 2, y - 0.04, 0], [run / 2, 0, 0], [0, 0.04, 0], [0, 0, 0.85]); b.box('timber', PART.service, [x - 0.02, y + 0.1, 0], [0.02, 0, 0], [0, 0.12, 0], [0, 0, 0.85]); }
  for (const z of [-0.9, 0.9]) b.tube('timber', PART.service, [[HOLE.x1, ARENA_Y - 0.2, z], [HOLE.x1 - n * run, HYPO.floor, z]], 0.1, 4);
}

// ------------------------------------------------------------------ underground
function underground(b) {
  const y0 = HYPO.floor, y1 = ARENA_Y - 0.62, T = HYPO.wall, part = PART.hypoWall, W = PART.enclosure; UNDER.straight.length = UNDER.curved.length = UNDER.beams.length = 0;
  flatPoly(b, 'brick', PART.hypoFloor, oval(HY - 1.1, 160), [], y0, 1);
  // brick wall round the whole, with 32 niches and a square shaft in the back of each
  for (const k of bays) {
    const j = fromShort(k), c = CENTRE[k], w = nicheWidth(k), N = HYPO.nicheHeight, deep = 1.6, sh = Math.min(HYPO.shaft, w) / 2, back = HY - deep, front = back + HYPO.shaft, P = (x, d, y) => point(c + x / radius(c, d), d, y), o = outward(c), t = along(c), M = 'brick2';
    const niche = j % 2 === 1 && j < 16; b.face(M, W, k, HY, y0, ARENA_Y - 0.3, niche ? [{ x: 0, w, y: y0, h: N, rect: true }] : [], -1); if (!niche) continue;
    const h = y0 + N, up = ARENA_Y - 0.5, inn = o.map((v) => -v), side = (x, d0, d1, a, e, n) => b.flat(M, W, P(x, d0, a), P(x, d1, a), P(x, d1, e), P(x, d0, e), n);
    b.flat(M, W, P(-w / 2, back, y0), P(w / 2, back, y0), P(w / 2, back, h), P(-w / 2, back, h), inn); b.flat(M, W, P(-w / 2, front, h), P(w / 2, front, h), P(w / 2, HY, h), P(-w / 2, HY, h), [0, -1, 0]);
    for (const s of [-1, 1]) { side((s * w) / 2, back, HY, y0, h, t.map((v) => -v * s)); side(s * sh, back, front, h, up, t.map((v) => -v * s)); if (w / 2 - sh > 0.01) b.flat(M, W, P(s * sh, back, h), P((s * w) / 2, back, h), P((s * w) / 2, front, h), P(s * sh, front, h), [0, -1, 0]); }
    b.flat(M, W, P(-sh, back, h), P(sh, back, h), P(sh, back, up), P(-sh, back, up), inn); b.flat(M, W, P(-sh, front, h), P(sh, front, h), P(sh, front, up), P(-sh, front, up), o); b.flat(M, W, P(-sh, back, up), P(sh, back, up), P(sh, front, up), P(-sh, front, up), [0, -1, 0]);
  }
  // three curved walls on each side, between corridors A, B, C and D
  let d = HY; const curvedAt = []; for (let i = 0; i < HYPO.curvedWalls; i++) { d += i ? HYPO.others : HYPO.A; curvedAt.push(d); d += T; }
  const inner = d;
  for (const c of curvedAt) for (const k of bays) {
    if (fromShort(k) >= 18) continue;
    const w = (EDGE[k + 1] - EDGE[k]) * radius(CENTRE[k], c + T);
    if (w > 1.5) UNDER.curved.push({ k, d0: c, d1: c + T, w: w * 0.68, h: 4.2 });
    b.wallBay('tuff', part, k, c, c + T, y0, y1, w > 1.5 ? [{ x: 0, w: w * 0.68, y: y0, h: 4.2, n: 24 }] : []);
    if (fromShort(k) === 17) { const p = toLong(k) > 0 ? EDGE[k + 1] : EDGE[k]; b.flat('tuff', part, point(p, c, y0), point(p, c + T, y0), point(p, c + T, y1), point(p, c, y1), along(p).map((v) => v * toLong(k))); }
  }
  // four straight walls on each side, between corridors D, E, F, G and H
  const zs = [...Array(HYPO.straightWalls).keys()].map((i) => HYPO.central / 2 + i * (T + HYPO.others));
  const reach = (z) => { let x = 0; while (locate(x, z).d > inner + 1.3) x += 0.1; return x; };
  for (const z of zs) for (const s of [-1, 1]) {
    const X = Math.min(reach(z + T), 33), n = Math.max(2, Math.floor((2 * X) / 5.2)), holes = [...Array(n).keys()].map((i) => ({ x: -X + ((i + 0.5) * 2 * X) / n, w: 3.4, y: y0, h: 4.4, n: 24 }));
    UNDER.straight.push({ X, z0: s > 0 ? z : -z - T, z1: s > 0 ? z + T : -z, side: s, holes });
    b.straightWall('tuff', part, -X, X, s > 0 ? z : -z - T, s > 0 ? z + T : -z, y0, y1, holes);
  }
  // floor beams across the walls
  const g = hidden(b), yb = ARENA_Y - 0.47; for (let x = -37.5; x <= 37.5; x += 2.5) {
    let z = 0; while (locate(x, z + 0.1).d > HY) z += 0.1; if (z < 1) continue; UNDER.beams.push([x, z]);
    if (x > HOLE.x0 - 0.3 && x < HOLE.x1 + 0.3) { for (const s of [-1, 1]) g.box('timber', PART.sand, [x, yb, (s * (z + 1.1)) / 2], [0.14, 0, 0], [0, 0.13, 0], [0, 0, (z - 1.1) / 2]); } else g.box('timber', PART.sand, [x, yb, 0], [0.14, 0, 0], [0, 0.13, 0], [0, 0, z]);
  }
  for (const k of LIFT_BAYS) lift(hidden(b), liftAt(k), -toLong(k));
  UNDER.platforms = platforms(); for (const x of UNDER.platforms) { const [w, l] = HYPO.platformSize; for (const a of [-1, 1]) for (const e of [-1, 1]) g.box('timber', PART.platform, [x + a * (w / 2 - 0.08), (y0 + ARENA_Y - 0.7) / 2, e * (HYPO.central / 2 - 0.09)], [0.08, 0, 0], [0, (ARENA_Y - 0.7 - y0) / 2, 0], [0, 0, 0.08]); g.box('timber', PART.platform, [x, ARENA_Y - 0.78, 0], [w / 2, 0, 0], [0, 0.05, 0], [0, 0, l / 2]); }
  // closed tunnel to the gladiator school, east
  const e = CENTRE[60], P = (x, y) => point(e + x / radius(e, HY), HY + 0.05, y);
  b.flat('timber', PART.closed, P(-1, y0), P(1, y0), P(1, y0 + 2.8), P(-1, y0 + 2.8), outward(e).map((v) => -v));
  for (const x of [-1.1, 1.1]) b.ringBox('travertine', PART.closed, e + x / radius(e, HY), HY - 0.1, HY + 0.2, y0, y0 + 3.1, 0.15);
  b.ringBox('travertine', PART.closed, e, HY - 0.1, HY + 0.2, y0 + 2.8, y0 + 3.1, 1.25);
}
// The cage of a lift comes up beside its trapdoor and stops below the floor. off: metres between the two along the corridor.
export const LIFT = { off: 2.6, stop: ARENA_Y - 2.25 }; // S
export const liftAt = (k) => CENTRE[k] - (toLong(k) * LIFT.off) / radius(CENTRE[k], LIFT_D);
export const nicheWidth = (k) => Math.min(1.6, (EDGE[k + 1] - EDGE[k]) * radius(CENTRE[k], HY) * 0.62);
// Middles of the scenery platforms along corridor H, ten on each side of the modern stair and the middle.
const platforms = () => { const l = []; for (let x = -29.4; l.length < HYPO.platforms && x < 31; x += 2.72) if (x + 1.3 < HOLE.x1 - 27 * 0.28 - 0.1 || x - 1.3 > HOLE.x1 + 0.05) l.push(+x.toFixed(2)); return l; };
function lift(b, phi, way) { // way: the winch stands on this side, along the corridor
  const t = along(phi).map((v) => v * way), o = outward(phi), s = HYPO.liftSize / 2, y0 = HYPO.floor, c = point(phi, LIFT_D, 0), at = (x, y, z) => c.map((v, i) => v + t[i] * x + o[i] * z + (i === 1 ? y : 0));
  for (const x of [-s, s]) for (const z of [-s, s]) b.box('timber', PART.lift, at(x, (y0 + ARENA_Y - 0.4) / 2, z), t.map((v) => v * 0.07), [0, (ARENA_Y - 0.4 - y0) / 2, 0], o.map((v) => v * 0.07));
  for (const y of [y0 + 0.5, y0 + 2.4, y0 + 4.2]) for (const z of [-s, s]) b.box('timber', PART.lift, at(0, y, z), t.map((v) => v * s), [0, 0.06, 0], o.map((v) => v * 0.05));
  const w = N => at(N, 0, 0), q = w(FINISH.winchOffset); b.lathe('timber', PART.winch, [q[0], y0, q[2]], [[0.2, 0], [0.2, 5]], 8); b.box('timber', PART.winch, [q[0], y0 + FINISH.winchDeck, q[2]], t.map((v) => v * 0.98), [0, 0.04, 0], o.map((v) => v * 0.98));
  // cage, a third of the way up
  const cy = y0 + 2.6; b.box('timber', PART.lift, at(0, cy, 0), t.map((v) => v * (s - 0.1)), [0, 0.04, 0], o.map((v) => v * (s - 0.1)));
  for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { const u = -s + 0.12 + (i * (2 * s - 0.24)) / 4; b.box('timber', PART.lift, at(u, cy + 0.6, q * (s - 0.12)), t.map((v) => v * 0.02), [0, 0.6, 0], o.map((v) => v * 0.02)); b.box('timber', PART.lift, at(q * (s - 0.12), cy + 0.6, u), t.map((v) => v * 0.02), [0, 0.6, 0], o.map((v) => v * 0.02)); }
  for (const x of [-0.3, 0.3]) b.tube('rope', PART.lift, [at(x, cy + 1.2, 0), at(x, ARENA_Y - 0.7, 0)], 0.018, 5);
}

// ------------------------------------------------------------------ lamps
export const LAMPS = [], LAMP_SPOTS = []; // spots: where a bracket meets the wall, and which way it points
function lamps() {
  LAMPS.length = LAMP_SPOTS.length = 0;
  const lamp = (x, y, z, nx, nz) => { // on a wall; n points into the room
    const c = [x + nx * 0.22, y, z + nz * 0.22]; LAMPS.push([c[0] + nx * 0.1, y + 0.25, c[2] + nz * 0.1]);
LAMP_SPOTS.push([x, y, z, nx, nz]);
  };
  const ring = (d, y, phi, dir) => { const p = point(phi, d, y), o = outward(phi); lamp(p[0], p[1], p[2], -o[0] * dir, -o[2] * dir); };
  const U = HYPO.floor;
  for (const k of bays) {
    const j = fromShort(k), e = EDGE[k];
    if (k % 2 === 0) ring(RING.III[0], L1 + 2.3, e, 1);
    if (k % 4 === 3) ring(RING.IV[0], L1 + 2.0, e, 1);
    if (j < 18 && k % 3 === 0) ring(RING.V[0], V_FLOOR + 1.8, e, 1);
    if (isUp(k) || isBack(k)) ring(RING.mezzanine[1], FLOOR.mezzanine + 1.9, CENTRE[k] + 1.15 / radius(CENTRE[k], RING.mezzanine[1]), -1);
    if (has('turning', k)) ring(20.1, FLOOR.two + 13 * (6.2 / 26) + 1.8, CENTRE[k], -1);
    if (k % 2 === 0) ring(RING.II[1], FLOOR.twoUpper + 1.9, e, -1);
    if (k % 4 === 2 && j < 15) ring(HY, U + 2.9, e, 1);
    if (k % 4 === 0 && j < 17) ring(HY + HYPO.A + HYPO.others + 2 * HYPO.wall, U + 2.3, e, 1);
  }
  const zs = [0, 1, 2].map((i) => 2 + HYPO.wall + i * (HYPO.wall + HYPO.others)); zs.forEach((z, i) => { for (const s of [-1, 1]) for (const x of [-22, -11, 0, 11, 22]) lamp(x + (i === 1 ? 5.3 : 0), U + 4.75, s * z, 0, s); });
  for (const x of [-27, -16.4, -5.5, 5.4, 22, 27.5]) for (const s of [-1, 1]) lamp(x, U + 4.75, s * 2.0, 0, -s);
}
