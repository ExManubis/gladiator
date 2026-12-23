// Corridors, high wall, gallery, boxes and arena edge as they are drawn. Places come from spec.js and building.js.
import { RING, VAULT, FLOOR, CAVEA, FINISH as N, LAYOUT, ARENA_Y, L1, PART } from './spec.js';
import { point, radius, arc, locate, CENTRE, EDGE, fromShort, isAxis, entranceNumber, ARENA } from './plan.js';
import { outward, along } from './geom.js';
import { bays, start, TAU, eOf, isUp, isBack } from './common.js';
import { LEVEL, D, BOX_Y, BOX, GATE, gateFloor } from './seating.js';
import { V3, PROFILE, rand } from './mason.js';
import { HOLES, GATEWAY, RAIL, BOX_STEP, ATTIC } from './building.js';
import { numberStrokes } from './facade.js';
import { spots } from './softlight.js';
import { cavetto, cyma, reversa } from './moulding.js';

const { add, mul, unit, sub } = V3, UP = [0, 1, 0], full = [start, start + TAU];
const yaw = (phi) => Math.PI / 2 - phi; // turns local +z to face outwards, +x along
// Mouldings: [out, y]
const crown = (y, h, out) => [[0, y], [out * 0.18, y + h * 0.06], [out * 0.2, y + h * 0.2], [out * 0.42, y + h * 0.42], [out * 0.62, y + h * 0.52], [out * 0.66, y + h * 0.58], [out * 0.92, y + h * 0.62], [out * 0.92, y + h * 0.86], [out, y + h * 0.92], [out, y + h], [0, y + h]];
const foot = (y, h, out) => [[out, y], [out, y + h * 0.68], [out * 0.85, y + h * 0.76], [out * 0.5, y + h * 0.82], [out * 0.35, y + h * 0.95], [0, y + h]];

// The same for places seen from close by: fillet, hollow, drip and wave above; block, wave and fillet below
const fineCrown = (y, h, out) => [[0, y], [out * 0.12, y], [out * 0.12, y + h * 0.1], ...cavetto(out * 0.16, y + h * 0.12, out * 0.42, y + h * 0.36, 3), [out * 0.48, y + h * 0.37], [out * 0.48, y + h * 0.43], [out * 0.78, y + h * 0.44], [out * 0.78, y + h * 0.63], [out * 0.82, y + h * 0.65], ...cyma(out * 0.82, y + h * 0.65, out, y + h * 0.9, 2), [out, y + h], [0, y + h]];
const fineFoot = (y, h, out) => [[out, y], [out, y + h * 0.58], [out * 0.86, y + h * 0.6], ...reversa(out * 0.86, y + h * 0.62, out * 0.36, y + h * 0.86, 3), [out * 0.36, y + h * 0.9], [out * 0.2, y + h * 0.92], [out * 0.2, y + h * 0.98], [0, y + h]];

export function rooms(m, put) { corridors(m, put); senators(m, put); axes(m, put); high(m); gallery(m, put); box(m, put, 40); box(m, put, 0); edge(m, put); lamps(m, put); }

// ---------------------------------------------------------------- public corridors
const FOOT = [0.19, 0.026]; // S  m  height of the green skirting and how far it stands out
const scaled = (f, h = 1) => PROFILE.architrave.map(([a, b]) => [a * f, b * h]);
function corridors(m, put) {
  const [i0, i1] = RING.I, [j0, j1] = RING.II, [t0, t1] = RING.III, T = 'travertineBlock', A = PART.ringA, S = PART.ringS;
  const at = (k, x, d) => { const p = point(CENTRE[k] + x / radius(CENTRE[k], d), d); return [p[0], p[2]]; };
  const frame = (part, k, d, dir, list, f = 1, mat = T) => { for (const o of list) if (o) m.frame(mat, part, k, d, dir, o, scaled(f), !!o.sill); };
  for (const k of bays) {
    const n = (k + 1) % 80;
    for (const i of [0, 1]) { // travertine piers of the second wall
      const o = HOLES.pier(k, i)[0], q = HOLES.pier(n, i)[0], c = [at(k, o.w / 2, i1), at(n, -q.w / 2, i1), at(n, -q.w / 2, j0), at(k, o.w / 2, j0)], y = o.y, spring = y + o.h - Math.max(o.w, q.w) / 2;
      m.band(T, A, c, crown(spring - 0.34, 0.34, 0.09)); m.band(T, A, c, foot(y, 0.34, 0.035), { shade: [0.6, 0.9, 0.9, 0.9, 0.95, 1] });
    }
    const up = HOLES.pier(k, 1)[1]; frame(A, k, i1, 1, [up], 0.7); frame(A, k, j0, -1, [up], 0.7);
    frame(A, k, i1, 1, HOLES.pier(k, 2), 0.8); frame(A, k, RING.thin, -1, HOLES.pier(k, 2), 0.8);
    // doors in the third wall
    frame(A, k, j1, 1, [HOLES.third(k)], 1, isAxis(k) ? 'marbleBlock' : T); frame(A, k, j1, 1, HOLES.thirdUp(k), 0.8);
    if (isUp(k)) for (const s of [-1, 1]) put('door', point(CENTRE[k] + (s * 2.52) / radius(CENTRE[k], j1), j1 - 0.09, L1), yaw(CENTRE[k]) + (s < 0 ? 0.03 : -0.03), [1.42 / 1.4, 2.8 / 2.75, 1]);
    if (isBack(k)) { for (const s of [-1, 1]) put('door', point(CENTRE[k] + (s * 0.752) / radius(CENTRE[k], j1), j1 - 0.012, L1), yaw(CENTRE[k]), [1.5 / 1.4, 2.9 / 2.75, 1]); frame(A, k, j1, 1, [{ x: 0, w: 3, y: L1, h: 2.9, rect: true }]); }
    if (k % 4 === 2) for (const d of [(i0 + i1) / 2, (j0 + j1) / 2]) put('drain', point(EDGE[k], d, L1), yaw(EDGE[k]));
    number(m, k, i1);
    // corridor III
    if (isAxis(k)) continue;
    frame(S, k, t0, -1, HOLES.threeOut(k), 0.7); frame(S, k, t1, 1, HOLES.threeIn(k), 0.7, HOLES.threeIn(k)[0]?.rect ? T : 'marbleBlock');
  }
  const line = (d, dir, y, part = A) => m.ring('plaster', part, crown(y - 0.22, 0.22, 0.12), d, dir, ...full, 240);
  for (const [r, y] of [[RING.I, L1 + VAULT.I[0]], [RING.II, L1 + VAULT.II[0]], [RING.I, FLOOR.two + VAULT.twoI[0]]]) { line(r[0], -1, y); line(r[1], 1, y); }
  line(j1, 1, FLOOR.twoUpper + VAULT.twoUpper[0]); line(t0, -1, L1 + VAULT.III[0], S); line(t1, 1, L1 + VAULT.III[0], S);
}
// Red painted number beside the arch, on the wall you face when you come in.
function number(m, k, d) {
  const v = entranceNumber(k); if (!v) return; const c = CENTRE[k], H = N.numberHeight, { strokes, width } = numberStrokes(v, H), x = 2.3, y = L1 + 2.2, o = outward(c), r = radius(c, d);
  const P = (a, q) => point(c + (x + width / 2 - a) / r, d - 0.004, y + q);
  for (const [ax, ay, bx, by, w] of strokes) (m.painted ??= []).push({ P, o, a: [ax, ay], b: [bx, by], w }); // interior-fine.js paints them
}

// ---------------------------------------------------------------- senators' corridor
// Turns the normals of everything that draw() adds halfway into the corridor. The soft light is read a little way along
// the normal, and at the edges of thin mouldings that place would be behind the wall, in the sun: bright lines.
function facing(m, dir, draw) {
  const was = Object.fromEntries(Object.entries(m.groups).map(([k, g]) => [k, g.nv])); draw();
  for (const [k, g] of Object.entries(m.groups)) for (let i = was[k] ?? 0; i < g.nv; i++) { const v = g.v, q = i * 9, o = outward(locate(v[q], v[q + 2]).phi), n = unit([v[q + 3] + o[0] * dir * 1.3, v[q + 4], v[q + 5] + o[2] * dir * 1.3]); v[q + 3] = n[0]; v[q + 4] = n[1]; v[q + 5] = n[2]; }
}
function senators(m, put) {
  const [f0, f1] = RING.IV, y = L1, top = L1 + VAULT.IV[0], under = 0.02; // under: the slabs run on behind foot and crown, so that no light shows at the joints
  for (const [d, dir, at] of [[f0, -1, HOLES.fourOut], [f1, 1, HOLES.fourIn]]) {
    const wide = (k) => (EDGE[k + 1] - EDGE[k]) * radius(CENTRE[k], d), tight = (k) => at((k + 80) % 80).length > 0 && wide((k + 80) % 80) < 3;
    facing(m, dir, () => {
    m.ring('marbleBlock', PART.ringS, fineCrown(top - 0.28, 0.28, 0.15), d, dir, ...full, 240);
    for (const k of bays) {
      const r = radius(CENTRE[k], d), o = at(k)[0], w = o ? o.w / 2 : 0, a = EDGE[k], e = EDGE[k + 1], side = Math.min(0.2, wide(k) / 2 - w), slim = side < 0.19; if (fromShort(k) >= 19) continue;
      const parts = w ? (slim ? [] : [[a, CENTRE[k] - (w + side) / r], [CENTRE[k] + (w + side) / r, e]]) : [[a, e]];
      for (const [p, q] of parts) if ((q - p) * r > 0.01) m.ring('marbleWall', PART.ringS, [[0, y - under], [0, top + under]], d, dir, p, q, Math.max(1, Math.round((q - p) * r / 0.6)), { uv0: arc(p, d) });
      if (w) m.face('marbleWall', PART.ringS, k, d, y, top + under, [o], dir, slim ? [a, e] : [CENTRE[k] - (w + side) / r, CENTRE[k] + (w + side) / r]);
      for (const [p, q] of parts) if ((q - p) * r > 0.1) m.ring('marbleGrey', PART.ringS, fineFoot(y, FOOT[0], FOOT[1]), d, dir, p, q, 3);
      if (w) m.frame('marbleBlock', PART.ringS, k, d, dir, o, scaled(slim ? Math.max(0.2, side / 0.27) : 0.75));
      // flat pilaster on each bay line, and a framed slab of coloured marble between
      if (!tight(k) && !tight(k - 1)) { m.block('marbleBlock', PART.ringS, a, 0, d + (dir < 0 ? -0.02 : 0), d + (dir < 0 ? 0 : 0.02) - dir * 0.04, y + 0.2, top - 0.24, 0.2, 0.008); m.block('marbleBlock', PART.ringS, a, 0, d - 0.075, d + 0.075, top - 0.44, top - 0.25, 0.25, 0.02); m.block('marbleGrey', PART.ringS, a, 0, d - 0.08, d + 0.08, y, y + 0.2, 0.25, 0.012); m.block('marbleBlock', PART.ringS, a, 0, d - 0.075, d + 0.075, y + 0.2, y + 0.245, 0.24, 0.02); m.block('marbleBlock', PART.ringS, a, 0, d - 0.062, d + 0.062, y + 0.245, y + 0.27, 0.215, 0.01); m.block('marbleBlock', PART.ringS, a, 0, d - 0.058, d + 0.058, top - 0.5, top - 0.475, 0.215, 0.011); }
      for (const [p, q] of parts) { const x0 = p + 0.42 / r, x1 = q - 0.42 / r; if ((x1 - x0) * r < 0.5) continue; const dd = d - dir * 0.006, mid = (x0 + x1) / 2, pts = [[x0, y + 0.55], [x1, y + 0.55], [x1, top - 0.6], [x0, top - 0.6]].map(([g, h]) => point(g, dd, h)), nn = mul(outward(mid), dir);
        bookmatch(m, k % 2 ? 'marbleYellow' : 'marbleGreen', k % 2 ? 'marbleGreen' : 'marbleYellow', PART.panel, (x, h) => point(mid + x / r, dd, h), ((x1 - x0) * r) / 2 - 0.09, y + 0.64, top - 0.69, nn, k * 3.17 + d * 7.3);
        for (const h of [0, 1]) m.ring('marbleBlock', PART.ringS, PROFILE.panel.map(([u, v]) => [v + 0.004, h ? top - 0.6 - u : y + 0.55 + u]), d, dir, x0, x1, 4, { side: h ? -1 : 1 }); for (const [g, s] of [[x0, 1], [x1, -1]]) { const t = mul(along(g), s); m.straight('marbleBlock', PART.ringS, PROFILE.panel.map(([u, v]) => [u, v + 0.004]), { p: point(g, d, y + 0.55), u: t, v: nn }, { p: point(g, d, top - 0.6), u: t, v: nn }, t, nn, { side: -1 }); } }
    }
    });
  }
  for (const k of bays) if (k % 5 === 2) put('drain', point(EDGE[k], (f0 + f1) / 2, L1), yaw(EDGE[k]));
}

// A panel of coloured stone: two slabs in a narrow strip of another stone. Yellow marble is sawn from one block and opened like a book; breccia has no
// veins to match, so each of its slabs comes from a place of its own.
// P(x, y) gives the place, x from -w to w.
function bookmatch(m, mat, edge, part, P, w, y0, y1, n, seed) {
  const s = 0.055, a = w - s, b0 = y0 + s, b1 = y1 - s, uo = rand(seed) * 7, vo = rand(seed + 3) * 7, xs = [0.0006, 0.0035, a * 0.5, a]; const Q = (l) => l.map(([x, y]) => P(x, y));
  for (const g of [-1, 1]) for (let i = 0; i < 3; i++) { const p = [[g * xs[i], b0], [g * xs[i + 1], b0], [g * xs[i + 1], b1], [g * xs[i], b1]]; m.quad(mat, part, ...Q(p), n, p.map(([x, y]) => (mat === 'marbleGreen' ? [uo + g * 2.37 + x, vo + g * 1.71 + g * y] : [uo + Math.abs(x), vo + y])), [], i ? undefined : [0.45, 1, 1, 0.45]); }
  m.quad(edge, part, ...Q([[-0.001, b0], [0.001, b0], [0.001, b1], [-0.001, b1]]).map((p) => p.map((v, i) => v - n[i] * 0.003)), n, [[0, 0], [0.01, 0], [0.01, 1], [0, 1]], [], [0.1, 0.1, 0.1, 0.1]);
  for (const g of [-1, 1]) { for (const [p, q] of [[-w, 0], [0, w]]) { const h = g < 0 ? [y0, b0] : [b1, y1], l = [[p, h[0]], [q, h[0]], [q, h[1]], [p, h[1]]]; m.quad(edge, part, ...Q(l), n, l.map(([x, y]) => [uo + x, y])); } const l = [[g * a, b0], [g * w, b0], [g * w, b1], [g * a, b1]]; m.quad(edge, part, ...Q(l), n, l.map(([x, y]) => [uo + y, x])); }
}

// Sand that feet and carts have carried up the ramp of a gate: a low tongue over the line where the paving meets the arena, piled against the sides, with a ragged end. It is the same ground as the
// arena, so prints and shadows run on over it. S: it comes from use, no source describes it.
const SPILL = { from: 0.4, reach: 2.1, ragged: 1.1, high: 0.045, across: 28, along: 18 }; // m  how far it begins inside the arena and how far it goes up the ramp, on average; how uneven the end is; height at the line
function spill(m, k) {
  const c = CENTRE[k], w = GATE.hw + 0.01, wave = (x) => Math.sin(x * 2.1 + k) * 0.5 + Math.sin(x * 4.7 + k * 2) * 0.32 + Math.sin(x * 11.3 + 1) * 0.18, P = [];
  for (let i = 0; i <= SPILL.across; i++) { const x = -w + (2 * w * i) / SPILL.across, side = Math.abs(x / w) ** 5, end = SPILL.reach + wave(x) * SPILL.ragged * 0.5 + side * 0.9; P.push([...Array(SPILL.along + 1).keys()].map((j) => { const q = -SPILL.from + ((end + SPILL.from) * j) / SPILL.along, d = ARENA - q, u = j / SPILL.along, h = Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14)) ** 1.2 * SPILL.high * (1 + side * 0.7 + 0.35 * wave(x * 1.7 + q * 2)) - 0.006; return point(c + x / radius(c, d), d, (q > 0 ? gateFloor(d) : ARENA_Y) + (j === 0 ? -0.008 : q < 0.12 ? h * (1 - Math.abs(x / w) ** 4 * Math.min(1, (0.12 - q) / 0.12)) - 0.004 * Math.abs(x / w) ** 4 : h)); })); }
  for (let i = 0; i < SPILL.across; i++) for (let j = 0; j < SPILL.along; j++) { const F = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]]; m.quad('sand', PART.sand, ...F, [0, 1, 0], F.map((p) => [p[0], p[2]])); }
}
// ---------------------------------------------------------------- entrances on the axes
function axes(m, put) {
  const { spring: gs, rise: gr } = GATEWAY, end = D(GATE.end), low = gateFloor(end);
  for (const k of [0, 20, 40, 60]) for (const [d0, d1, spring, rise, y1] of [[RING.wall3, RING.III[0], 2.5, 1.05, L1], [RING.III[1], RING.IV[0], gs, gr, L1], ...(k % 40 === 20 ? [[RING.IV[1], end, gs, gr, low]] : [])]) stuccoVault(m, put, k, d0, d1, L1, y1, spring, rise);
  for (const k of [0, 20, 40, 60]) { m.frame('marbleBlock', PART.passage, k, RING.III[0], -1, HOLES.threeOut(k)[0], scaled(0.7)); m.frame('marbleBlock', PART.passage, k, RING.III[1], 1, HOLES.threeIn(k)[0], scaled(0.7)); }
  for (const k of [20, 60]) { // moulded face of the tunnel towards the arena
    m.frame('marbleBlock', PART.passage, k, end, -1, { x: 0, w: GATE.tunnel * 2, y: low, ...GATEWAY, h: gs + gr }, scaled(0.55));
    // Leaves of the arena gate, just behind the doors of corridor V, standing open against the sides of the passage. Roman doors had no hinges: the leaf is
    // fixed to a round post that turns on two pins in bronze shoes, one in a stone below and one in a stone above. That is known from many thresholds elsewhere; here it is S.
    const c = CENTRE[k], o = outward(c), t = along(c), at = (a, s, y) => add(point(c, D(s), y), mul(t, a)), v0 = ARENA - RING.V[1], v1 = ARENA - RING.V[0], hinge = v1 + 0.37, low_ = gateFloor(D(GATE.end)), sill = low_ + 0.02, h = N.gateHeight, wide = GATE.end - 0.05 - hinge - 0.03, B = (mat, part, a, s, y, x, h2, d, r = 0.012, opt) => m.bevelBox(mat, part, at(a, s, y), mul(t, x), [0, h2, 0], mul(o, d), r, opt), T = 'gateStone';
    for (const s of [-1, 1]) m.turned('marblePodium', PART.arenaWall, add(point(c, ARENA + 0.022, ARENA_Y - 0.02), mul(t, s * (GATE.hw + 0.022))), [[0.036, 0], [0.036, CAVEA.arenaWall - ARENA_Y - 0.26], [0, CAVEA.arenaWall - ARENA_Y - 0.24]], 14); // the corners of the wall are rounded off
    for (const s of [-1, 1]) for (let r = 0; r < CAVEA.podium.rows; r++) { const a = r ? r * CAVEA.podium.tread - 0.03 : 0.14, e = Math.min((r + 1) * CAVEA.podium.tread - 0.035, GATE.end - 0.02); if (e - a < 0.1) continue; const y = CAVEA.arenaWall + r * CAVEA.podium.rise;
      B('marbleBlock', PART.passage, s * (GATE.hw + 0.1), (a + e) / 2 - 0.02, y + 0.022, 0.165, 0.045, (e - a) / 2 + 0.02, 0.014); B('marbleBlock', PART.passage, s * (GATE.hw + 0.1), (a + e) / 2, y - 0.042, 0.128, 0.022, (e - a) / 2, 0.008, { low: 0.7 }); // the side walls end in steps with the seats: a coping stone lies on each, which stands out 6 cm like the crown of the wall, over a fillet
      if (r) B('marbleBlock', PART.passage, s * (GATE.hw + 0.1), a + 0.055, y - CAVEA.podium.rise / 2 - 0.03, 0.122, CAVEA.podium.rise / 2 - 0.035, 0.05, 0.012, { low: 0.65 }); } // and an upright stone closes the end of the next step
    spill(m, k);
    for (const s of [-1, 1]) {
      const x = s * (GATE.hw - 0.1), y0 = gateFloor(D(hinge)), top = sill + h, J = GATE.hw - 0.07; // the post stands where the leaf begins
      put('gate', at(x, hinge + 0.03 + wide / 2, sill), yaw(c) + (s > 0 ? Math.PI / 2 : -Math.PI / 2), [wide / 1.9, h / 3, 1]);
      B('gateStone', PART.door, s * J, hinge - 0.22, y0 + 1.65, 0.09, 1.75, 0.135, 0.014, { low: 0.5 }); // door post of one stone, 18 cm by 27 cm
      const kerb = [[hinge - 0.09, y0 - 0.12], [GATE.end - 0.02, low_ - 0.1], [GATE.end - 0.02, sill - 0.012], [hinge - 0.09, sill - 0.012]].map(([q, y]) => at(s * (GATE.hw - 0.275), q, y)); m.slab(T, PART.door, kerb, mul(t, s * 0.3), 0.016, { u: k, v: s, shade: 1.25 }); // level threshold stone under the open leaf, a hand wider than the leaf, so that one sees it stand on it; the ramp falls away beside it
      m.turned('timber', PART.door, at(x, hinge, sill + 0.02), [[0.06, 0], [0.066, 0.03], [0.066, h - 0.03], [0.06, h]], 12); for (const [y, q] of [[sill - 0.014, 1], [top + 0.03, -1]]) m.turned('bronze', PART.door, at(x, hinge, y), q > 0 ? [[0.115, 0], [0.115, 0.03], [0.082, 0.045], [0.08, 0.22], [0.068, 0.235]] : [[0.068, -0.18], [0.076, -0.17], [0.076, -0.035], [0.09, -0.025], [0.09, 0]], 14);
      for (const q of [0.42, 0.72]) m.turned('bronze', PART.door, at(x, hinge, sill + h * q - 0.035), [[0.066, 0], [0.074, 0.004], [0.074, 0.066], [0.066, 0.07]], 12); // the straps of the leaf go round the post
      B('gateStone', PART.door, s * (GATE.hw - 0.09), hinge - 0.02, top + 0.15, 0.13, 0.12, 0.17, 0.016); // upper stone with the socket
      // Doorway of corridor V: posts, lintel and threshold of whole stones, which also close the edges of its vault.
      const P = (a, q, y) => point(c + (s * a) / radius(c, D(q)), D(q), y), box = (a0, a1, q0, q1, y0_, y1_, mat = 'gateStone', r = 0.012) => m.bevelBox(mat, PART.passage, mul(add(P(a0, (q0 + q1) / 2, y0_), P(a1, (q0 + q1) / 2, y1_)), 0.5), mul(t, (a1 - a0) / 2), [0, (y1_ - y0_) / 2, 0], mul(o, (q1 - q0) / 2), r, { low: 0.6 }), H = ARENA_Y + 2.2;
      box(GATE.hw - 0.035, GATE.hw + 0.24, v0 - 0.03, v0 + 0.15, ARENA_Y - 0.1, H + 0.01); box(GATE.hw - 0.035, GATE.hw + 0.24, v1 - 0.15, v1 + 0.03, ARENA_Y - 0.1, H + 0.01); box(GATE.hw - 0.045, GATE.hw + 0.26, v0 - 0.12, v1 + 0.05, H, ARENA_Y + 2.62, 'gateStone', 0.016); box(GATE.hw - 0.09, GATE.hw + 0.26, v0 - 0.16, v1 + 0.09, ARENA_Y + 2.625, ARENA_Y + 2.7, 'marbleBlock', 0.018);
      for (const [q0, q1] of [[v0 + 0.13, v0 + 0.21], [v1 - 0.21, v1 - 0.13]]) box(GATE.hw + 0.09, GATE.hw + 0.24, q0, q1, ARENA_Y - 0.1, H - 0.03); box(GATE.hw + 0.09, GATE.hw + 0.24, v0 + 0.13, v1 - 0.13, H - 0.07, H + 0.02); // the rebate a door shuts against: it gives the jamb its depth
      m.slab(T, PART.passage, [[v0 - 0.02, ARENA_Y - 0.12], [v1 + 0.02, ARENA_Y - 0.12], [v1 + 0.02, gateFloor(D((v0 + v1) / 2)) + 0.03], [v0 - 0.02, gateFloor(D((v0 + v1) / 2)) + 0.03]].map(([q, y]) => P(GATE.hw - 0.06, q, y)), mul(t, s * 0.36), 0.014, { u: k + 3, v: s }); box(GATE.hw + 0.25, GATE.hw + 0.63, v0 - 0.01, v1 + 0.01, ARENA_Y - 0.1, (ARENA_Y + gateFloor(D((v0 + v1) / 2))) / 2 + 0.012); // and the step below it
    }
  }
}
// Stucco on a flat-arched vault: fields between moulded ribs, all bent to the curve. Places on it are given by l, the way
// along the curve from the left springing in metres, d, the depth, and q, how far it stands out from the plaster.
function stuccoVault(m, put, k, d0, d1, y0, y1, spring, rise) {
  const c = CENTRE[k], hw = GATE.tunnel, part = PART.stucco, t0 = along(c), y = (d) => y0 + ((y1 - y0) * (d - d0)) / (d1 - d0), SKIN = 0.022; // SKIN hides the straight chords of the vault behind
  const N0 = 200, len = [0]; for (let i = 0; i < N0; i++) { const w = (i + 0.5) * Math.PI / N0; len.push(len[i] + Math.hypot(hw * Math.sin(w), rise * Math.cos(w)) * Math.PI / N0); } const L = len[N0];
  const ang = (l) => { if (l <= 0) return (l / rise); if (l >= L) return Math.PI + (l - L) / rise; let a = 0, b = N0; while (b - a > 1) { const g = (a + b) >> 1; if (len[g] <= l) a = g; else b = g; } return ((a + (l - len[a]) / (len[b] - len[a])) * Math.PI) / N0; };
  const seen = new Map(), nrm = (l) => { let n = seen.get(l); if (!n) seen.set(l, (n = normal(l))); return n; }, normal = (l) => { const w = ang(l), a = -Math.cos(w) / hw, b = -Math.sin(w) / rise, g = Math.hypot(a, b); return [(t0[0] * a) / g, b / g, (t0[2] * a) / g]; };
  const P = (l, d, q) => { const w = ang(l), n = nrm(l), p = point(c + (hw * Math.cos(w)) / radius(c, d), d, y(d) + spring + rise * Math.sin(w)), e = q + SKIN; return [p[0] + n[0] * e, p[1] + n[1] * e, p[2] + n[2] * e]; };
  const fields = 5, cells = Math.max(1, Math.round(Math.abs(d1 - d0) / 1.15)), dl = L / fields, sd = Math.sign(d1 - d0), dc = (d1 - d0) / cells, o = outward(c), R = 0.07; // R: half a rib
  // from the rib down into the field: [inwards, out of the plaster, shade, slope of the face as part of the normal]
  const step = [[0, 0.05, 1], [0.012, 0.047, 0.95], [0.016, 0.036, 0.72], [0.034, 0.024, 0.8], [0.05, 0.012, 0.72], [0.056, 0.0, 0.5], [0.13, 0.0, 0.94]], inner = [[0.13, 0.0, 0.6], [0.136, 0.014, 0.95], [0.15, 0.018, 1], [0.164, 0.014, 0.95], [0.17, 0.0, 0.58], [0.23, 0.0, 1]], prof = [...step, ...inner.slice(1)];
  const slopeN = prof.slice(1).map((p, i) => { const a = p[0] - prof[i][0], b = p[1] - prof[i][1], g = Math.hypot(a, b); return [-b / g, a / g]; }); // [inwards, out]
  const Q = (i, u) => i && i < prof.length - 1 && slopeN[i - 1][0] * slopeN[i][0] + slopeN[i - 1][1] * slopeN[i][1] > 0.8 ? unit([slopeN[i - 1][0] + slopeN[i][0], slopeN[i - 1][1] + slopeN[i][1], 0]) : slopeN[u];
  const bend = (l0, l1) => Math.max(2, Math.round(Math.abs(l1 - l0) / 0.23)), ld = (l) => { const n = nrm(l); return unit(V3.cross(o, n)); }; const s0 = V3.cross(o, nrm(L / 2)), way = Math.sign(sub(P(L / 2 + 0.01, d0, 0), P(L / 2 - 0.01, d0, 0)).reduce((s, v, i) => s + v * s0[i], 0));
  const G = (l, d, q, sh, n) => ({ p: P(l, d, q), n, s: sh }), quad = (a, b, e, f, h) => m.quad('stuccoWhite', part, a.p, b.p, e.p, f.p, h, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [a.n, b.n, e.n, f.n], [a.s, b.s, e.s, f.s]);
  const mixN = (l, a, dirL, dirD) => { const n = nrm(l), t = mul(ld(l), way * dirL), e = mul(o, -dirD); return unit([0, 1, 2].map((i) => n[i] * a[1] + (dirL ? t[i] : e[i]) * a[0])); };
  for (let i = 0; i < cells; i++) for (let f = 0; f < fields; f++) {
    const a = f * dl + R * (f ? 1 : 1.3), b = (f + 1) * dl - R * (f < fields - 1 ? 1 : 1.3), e = d0 + dc * i + sd * R, g = d0 + dc * (i + 1) - sd * R, n = bend(a, b);
    for (let j = 0; j + 1 < prof.length; j++) { const [p0, q0, h0] = prof[j], [p1, q1, h1] = prof[j + 1], na = Q(j, j), nb = Q(j + 1, j);
      for (const [dd, s] of [[e, sd], [g, -sd]]) for (let v = 0; v < n; v++) { const l = (p, u) => a + p + ((b - a - 2 * p) * u) / n; quad(G(l(p0, v), dd + s * p0, q0, h0, mixN(l(p0, v), na, 0, s)), G(l(p0, v + 1), dd + s * p0, q0, h0, mixN(l(p0, v + 1), na, 0, s)), G(l(p1, v + 1), dd + s * p1, q1, h1, mixN(l(p1, v + 1), nb, 0, s)), G(l(p1, v), dd + s * p1, q1, h1, mixN(l(p1, v), nb, 0, s)), mixN(l(p0, v), slopeN[j], 0, s)); }
      for (const [ll, s] of [[a, 1], [b, -1]]) { const z = (p, u) => (u ? g - sd * p : e + sd * p), l0 = ll + s * p0, l1 = ll + s * p1; quad(G(l0, z(p0, 0), q0, h0, mixN(l0, na, s, 0)), G(l0, z(p0, 1), q0, h0, mixN(l0, na, s, 0)), G(l1, z(p1, 1), q1, h1, mixN(l1, nb, s, 0)), G(l1, z(p1, 0), q1, h1, mixN(l1, nb, s, 0)), mixN(l0, slopeN[j], s, 0)); } }
    const p = prof.at(-1)[0]; for (let v = 0; v < n; v++) { const l = (u) => a + p + ((b - a - 2 * p) * u) / n; quad(G(l(v), e + sd * p, 0, 1, nrm(l(v))), G(l(v + 1), e + sd * p, 0, 1, nrm(l(v + 1))), G(l(v + 1), g - sd * p, 0, 1, nrm(l(v + 1))), G(l(v), g - sd * p, 0, 1, nrm(l(v))), nrm(l(v))); }
    if ((i + f) % 2 === 0) { const l = (a + b) / 2, v = nrm(l); put.at('rosette', P(l, (e + g) / 2, 0.001), mul(ld(l), way), v); }
  }
  // tops of the ribs
  const top = prof[0][1], strip = (l0, l1, e, g) => { const n = bend(l0, l1); for (let v = 0; v < n; v++) { const a = l0 + ((l1 - l0) * v) / n, b = l0 + ((l1 - l0) * (v + 1)) / n; quad(G(a, e, top, 1, nrm(a)), G(b, e, top, 1, nrm(b)), G(b, g, top, 1, nrm(b)), G(a, g, top, 1, nrm(a)), nrm(a)); } };
  for (let i = 0; i <= cells; i++) { const d = d0 + dc * i; strip(0, L, i ? d - sd * R : d, i < cells ? d + sd * R : d); }
  for (let f = 0; f <= fields; f++) { const l0 = f ? f * dl - R * (f < fields ? 1 : 1.3) : 0, l1 = f < fields ? f * dl + R * (f ? 1 : 1.3) : L; for (let i = 0; i < cells; i++) { const e = d0 + dc * i + sd * R, g = d0 + dc * (i + 1) - sd * R; quad(G(l0, e, top, 1, nrm(l0)), G(l1, e, top, 1, nrm(l1)), G(l1, g, top, 1, nrm(l1)), G(l0, g, top, 1, nrm(l0)), nrm((l0 + l1) / 2)); } }
  // end faces, capping of the wall and its foot
  for (const s of [-1, 1]) { const t = mul(t0, -s), F = (d, h) => ({ p: point(c + (s * hw) / radius(c, d), d, y(d) + h), u: t, v: UP }); m.straight('marbleBlock', part, fineCrown(spring - 0.2, 0.25, 0.11), F(d0, 0), F(d1, 0), t, UP); m.straight('marbleGrey', part, fineFoot(-0.01, FOOT[0], FOOT[1]), F(d0, 0), F(d1, 0), t, UP); }
}

// ---------------------------------------------------------------- high wall and gallery
function high(m) {
  const dIn = D(LEVEL.high.s), dOut = dIn - CAVEA.highWallThick, prof = scaled(0.62, 0.9), M = 'marbleBlock', W = PART.highWall;
  for (const k of bays) { const o = HOLES.high(k); m.frame(M, W, k, dIn, -1, o, prof); m.frame(M, W, k, dOut, 1, o.sill ? o : { ...o, y: FLOOR.three, h: o.y + o.h - FLOOR.three }, prof); if (o.sill) for (const [d, dir] of [[dIn, 1], [dOut, -1]]) m.block(M, W, CENTRE[k], 0, d + dir * 0.09, d - dir * 0.02, o.y - 0.1, o.y, o.w / 2 + 0.2, 0.014); }
  const y = LEVEL.walk4.y, h = RAIL.h, t = RAIL.t; m.ring(M, W, foot(LEVEL.summum.y + (LEVEL.summum.rows - 1) * CAVEA.rise - 0.06, 0.4, 0.05), dIn, -1, ...full, 240, { shade: [0.5, 0.9, 0.9, 0.9, 1, 1] });
  m.ring(M, W, crown(y - 0.55, 0.42, 0.2), dIn, -1, ...full, 240);
  m.ring(M, W, [[0, y - 0.14], [0, y + h - 0.1], [0.03, y + h - 0.08], [0.03, y + h - 0.012], [0.018, y + h], [-t - 0.02, y + h], [-t - 0.03, y + h - 0.012], [-t - 0.03, y + h - 0.08], [-t, y + h - 0.1], [-t, y - 0.01]], dIn, -1, ...full, 240); // low parapet in front of the timber seats
  for (const k of bays) { const o = HOLES.attic(k); if (o) { m.frame(M, PART.colonnade, k, D(LEVEL.gallery.s), -1, o, prof); m.frame('travertineBlock', PART.atticPassage, k, ATTIC[1], 1, o, prof); } }
}
function gallery(m, put) {
  const g = D(LEVEL.gallery.s), h = N.columnHeight, F = FLOOR.colonnade, y = F + h, r = N.columnRadius, C = g - 0.55, part = PART.colonnade, seg = 240;
  for (const k of bays) { const p = point(EDGE[k], C, F); put(k % 2 ? 'columnA' : 'columnB', p, yaw(EDGE[k]) + Math.PI / 4 * 0); put('capital', [p[0], y - r * 2.3, p[2]], yaw(EDGE[k])); }
  // beam in three steps, plain frieze, cornice
  const w = 0.36, front = [[w, y], [w, y + 0.13], [w + 0.02, y + 0.135], [w + 0.02, y + 0.29], [w + 0.04, y + 0.295], [w + 0.04, y + 0.44], [w + 0.075, y + 0.47], [w + 0.09, y + 0.51], [w + 0.01, y + 0.515], [w + 0.01, y + 0.83], [w + 0.05, y + 0.85], [w + 0.09, y + 0.9], [w + 0.1, y + 0.92], [w + 0.13, y + 0.925], [w + 0.13, y + 1.02], [w + 0.32, y + 1.03], [w + 0.32, y + 1.13], [w + 0.35, y + 1.15], [w + 0.4, y + 1.21], [w + 0.4, y + 1.24], [0, y + 1.26]];
  m.ring('marbleBlock', part, front, C, -1, ...full, seg); m.ring('marbleBlock', part, front.slice(0, 9).concat([[w, y + 0.52], [w, y + 0.95]]), C, 1, ...full, seg); m.ring('marbleBlock', part, [[-w, y], [w, y]], C, -1, ...full, seg, { side: -1 * -1 });
  // coffered timber ceiling
  const a = 2.0, b = C - w, cy = y + 0.92, rows = Math.max(2, Math.round((b - a) / 1.15)); m.ring('timber', part, [[-(b - a) / 2, 0], [(b - a) / 2, 0]].map(([q]) => [q, cy]), (a + b) / 2, -1, ...full, seg, { side: 1 });
  for (let i = 0; i <= rows; i++) m.ring('timber', part, [[-0.08, cy], [-0.08, cy - 0.2], [-0.05, cy - 0.23], [0.05, cy - 0.23], [0.08, cy - 0.2], [0.08, cy]], a + ((b - a) * i) / rows, -1, ...full, seg);
  for (const k of bays) for (let i = 0; i < 6; i++) { const p = EDGE[k] + ((EDGE[k + 1] - EDGE[k]) * i) / 6; m.beam('timber', part, point(p, a, cy - (i ? 0.1 : 0.14)), point(p, b, cy - (i ? 0.1 : 0.14)), i ? 0.12 : 0.24, i ? 0.19 : 0.3, 0.015); }
  // flat roof, a terrace for the men who work the awning, and the edge of the floor below
  m.ring('paving', part, [[1.9, y + 1.42], [C + w + 0.38, y + 1.265]], 0, -1, ...full, seg, { side: 1 });
  m.ring('marbleBlock', part, [[0, F - 0.36], [0.03, F - 0.34], [0.04, F - 0.2], [0.09, F - 0.17], [0.1, F - 0.03], [0.09, F - 0.004], [-0.02, F + 0.002]], g, -1, ...full, seg, { shade: [0.6, 0.8, 0.8, 0.9, 1, 1, 1] });
  // marble slabs between the columns, with a coping
  for (const k of bays) { const q = 0.2 / radius(EDGE[k], g), a0 = EDGE[k] + q, a1 = EDGE[k + 1] - q; m.ring('marbleBlock', part, [[-0.1, F], [-0.1, F + 0.74], [-0.07, F + 0.76], [-0.07, F + 0.838], [-0.08, F + 0.85], [-0.3, F + 0.85], [-0.31, F + 0.838], [-0.31, F + 0.76], [-0.28, F + 0.74], [-0.28, F]], g, -1, a0, a1, 6); }
}

// ---------------------------------------------------------------- the two boxes
function box(m, put, k) {
  const north = k === 40, part = north ? PART.boxN : PART.boxS, c = CENTRE[k], y = BOX_Y, [cr, ch] = N.boxColumn, P = (x, s, h) => point(c + x / radius(c, D(s)), D(s), h), t = along(c), o = outward(c), inn = mul(o, -1), W = 5.12, A0 = ARENA_Y, phi = (x, s) => c + x / radius(c, D(s));
  const cap = cr * 2.45, cols = [-4.7, -1.75, 1.75, 4.7];
  for (const x of cols) for (const s of [0.55, 4.7]) { put('boxColumn', P(x, s, y), yaw(c)); const q = P(x, s, y + ch - cap); put(north ? 'boxCapitalGold' : 'boxCapital', q, yaw(c)); }
  // face towards the arena: marble slabs in four colours between flat pilasters
  const face = (prof, mat, x0 = -5.25, x1 = 5.25) => m.ring(mat, part, prof, ARENA, -1, phi(x0, 0), phi(x1, 0), 16); face([[0.1, -0.02], [0.1, 0.4], [0.08, 0.44], [0.05, 0.46], [0.03, 0.5], [0, 0.52]].map(([a, b]) => [a, b + A0]), 'marbleGrey'); face(crown(y - 0.36, 0.36, 0.17).slice(0, -1).concat([[-0.6, y]]), 'marbleBlock'); face([[0, A0 + 0.5], [0, y - 0.34]], 'marbleBlock');
  const pil = [-5.0, -1.75, 1.75, 5.0]; for (const x of pil) { m.block('marbleBlock', part, phi(x, 0), 0, ARENA - 0.02, ARENA + 0.06, A0 + 0.5, y - 0.34, 0.2, 0.01); m.block('marbleBlock', part, phi(x, 0), 0, ARENA - 0.02, ARENA + 0.095, y - 0.55, y - 0.35, 0.24, 0.02); m.block('marbleGrey', part, phi(x, 0), 0, ARENA - 0.02, ARENA + 0.14, A0, A0 + 0.53, 0.25, 0.014); }
  for (let i = 0; i < 3; i++) { const a = pil[i] + 0.3, b = pil[i + 1] - 0.3, y0 = A0 + 0.72, y1 = y - 0.7, n = 5; const inset = 0.17;
    for (let j = 0; j < n; j++) { const p = (q) => a + inset + ((b - a - 2 * inset) * q) / n; m.quad(i === 1 ? 'porphyry' : 'marbleGreen', part, ...[[p(j), y0 + inset], [p(j + 1), y0 + inset], [p(j + 1), y1 - inset], [p(j), y1 - inset]].map(([x, h]) => point(phi(x, 0), ARENA + 0.008, h)), inn, [[p(j), 0], [p(j + 1), 0], [p(j + 1), 2], [p(j), 2]]); }
    for (const [g, mt] of [[0, 'marbleColour'], [0.12, 'marbleBlock']]) for (let j = 0; j < 1; j++) { const Q = (x, h) => point(phi(x, 0), ARENA, h), nn = inn, e = [[a + g, y0 + g], [b - g, y0 + g], [b - g, y1 - g], [a + g, y1 - g]]; const pr = g ? [[0, 0], [0.004, 0.03], [0.02, 0.036], [0.034, 0.03], [0.05, 0.012]] : [[0, 0], [0, 0.014], [0.12, 0.014]];
      m.ring(mt, part, pr.map(([u, v]) => [v, e[0][1] + u]), ARENA, -1, phi(e[0][0], 0), phi(e[1][0], 0), 8, { side: 1 }); m.ring(mt, part, pr.map(([u, v]) => [v, e[2][1] - u]), ARENA, -1, phi(e[0][0], 0), phi(e[1][0], 0), 8, { side: -1 }); for (const [x, s] of [[e[0][0], 1], [e[1][0], -1]]) m.straight(mt, part, pr, { p: Q(x, e[0][1]), u: mul(t, s), v: nn }, { p: Q(x, e[2][1]), u: mul(t, s), v: nn }, mul(t, s), nn, { side: -1 }); }
    if (i === 1) { const q = point(phi(0, 0), ARENA + 0.01, (y0 + y1) / 2); m.scrolls('marbleBlock', part, q, t, UP, inn, 2.2, 0.62, 3); }
  }
  // floor of cut marble: squares with a disc or a turned square
  const cell = 0.86, nx = 12, nz = 6, sx = (2 * W) / nx, sz = 5.1 / nz; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -W + sx * (i + 0.5), s = 0.03 + sz * (j + 0.5), Q = (a, b, h) => P(x + a, s + b, y + h), g = 0.055, col = (i + j) % 2, uv = (a, b) => [x + a, s + b]; const flat = (mat, l, h) => { for (let q = 1; q + 1 < l.length; q++) m.tri(mat, part, Q(...l[0], h), Q(...l[q], h), Q(...l[q + 1], h), UP, uv(...l[0]), uv(...l[q]), uv(...l[q + 1])); };
    const hx = sx / 2, hz = sz / 2; flat('marbleBlock', [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]], 0.002); flat(col ? 'marbleColour' : 'marbleGrey', [[-hx + g, -hz + g], [hx - g, -hz + g], [hx - g, hz - g], [-hx + g, hz - g]], 0.004); const R = Math.min(hx, hz) - g - 0.05; flat(col ? 'porphyry' : 'marbleBlock', [...Array(col ? 24 : 4).keys()].map((q) => { const a = (q / (col ? 24 : 4)) * TAU; return [R * Math.cos(a), R * Math.sin(a)]; }), 0.006); if (!col) flat('marbleGreen', [...Array(4).keys()].map((q) => { const a = (q / 4) * TAU + Math.PI / 4; return [R * 0.55 * Math.cos(a), R * 0.55 * Math.sin(a)]; }), 0.008); }
  // bronze lattice between marble posts at the front
  for (const x of [-5.0, -1.75, 1.75, 5.0]) { const p = P(x, 0.13, y + 0.46); m.bevelBox('marbleBlock', part, p, mul(t, 0.12), [0, 0.46, 0], mul(o, 0.1), 0.012); m.bevelBox('marbleBlock', part, add(p, [0, 0.48, 0]), mul(t, 0.15), [0, 0.03, 0], mul(o, 0.13), 0.012); }
  for (let i = 0; i < 3; i++) { const a = pil[i] + 0.12, b = pil[i + 1] - 0.12, n = Math.round((b - a) / 0.52), A = (j, h) => P(a + ((b - a) * j) / n, 0.13, y + h), F = [...Array(n + 1).keys()].map((j) => ({ p: A(j, 0), u: inn, v: UP })), rail = (l) => m.loft('bronze', part, [...l, l[0]], F, { sharp: 0.6 });
    rail([[-0.02, 0.83], [0.02, 0.83], [0.024, 0.845], [0.034, 0.853], [0.04, 0.868], [0.034, 0.884], [0.018, 0.894], [-0.018, 0.894], [-0.034, 0.884], [-0.04, 0.868], [-0.034, 0.853], [-0.024, 0.845]]); rail([[-0.02, 0.06], [0.02, 0.06], [0.022, 0.075], [0.014, 0.09], [-0.014, 0.09], [-0.022, 0.075]]);
    const post = [[0.03, 0.09], [0.03, 0.105], [0.018, 0.12], [0.014, 0.2], [0.02, 0.42], [0.027, 0.445], [0.027, 0.475], [0.02, 0.5], [0.016, 0.7], [0.012, 0.77], [0.024, 0.785], [0.024, 0.8], [0.03, 0.83]];
    for (let j = 0; j <= n; j++) { if (j && j < n) m.turned('bronze', part, A(j, 0), post, 8); if (j === n) continue; m.beam('bronze', part, A(j, 0.09), A(j + 1, 0.83), 0.014, 0.024, 0.004); m.beam('bronze', part, A(j + 1, 0.09), A(j, 0.83), 0.014, 0.024, 0.004);
      const q = A(j + 0.5, 0.46), disc = [[0, 0.026], [0.012, 0.024], [0.02, 0.014], [0.026, 0.013], [0.044, 0.018], [0.05, 0.016], [0.055, 0.006], [0.052, 0]]; for (const g of [1, -1]) m.loft('bronze', part, disc.map(([r, z]) => [r, z]), [...Array(15).keys()].map((e) => { const w = (e / 14) * TAU; return { p: q, u: add(mul(t, Math.cos(w)), [0, Math.sin(w), 0]), v: mul(inn, g) }; }), { side: -1, sharp: 0.7 }); } } // lattice with a small disc on each crossing, after bronze railings of the first century
  // beam, frieze and cornice round all four sides, with corner blocks where the lengths meet
  const Y = y + ch, wB = 0.24, ent = [[wB, Y], [wB, Y + 0.12], [wB + 0.018, Y + 0.125], [wB + 0.018, Y + 0.25], [wB + 0.05, Y + 0.28], [wB + 0.055, Y + 0.31], [wB, Y + 0.315], [wB, Y + 0.6], [wB + 0.035, Y + 0.62], [wB + 0.06, Y + 0.66], [wB + 0.09, Y + 0.67], [wB + 0.09, Y + 0.74], [wB + 0.24, Y + 0.75], [wB + 0.24, Y + 0.83], [wB + 0.27, Y + 0.86], [wB + 0.29, Y + 0.9], [0, Y + 0.93]], x0 = 4.7, s0 = 0.55, s1 = 4.7, sd = (i, a, b, inward) => { const f = (x, s) => P(x, s, 0); const u0 = i === 0 ? inn : i === 1 ? o : i === 2 ? mul(t, -1) : t; return [f, u0]; };
  const lengths = [[[-x0, s0], [x0, s0], inn, [-1, 1]], [[-x0, s1], [x0, s1], o, [-1, 1]], [[-x0, s0], [-x0, s1], mul(t, -1)], [[x0, s0], [x0, s1], t]];
  for (const [A, B, u] of lengths) { const radial = A[0] === B[0], n = radial ? 1 : 12, F = (i) => { const q = i / n, x = A[0] + (B[0] - A[0]) * q, s = A[1] + (B[1] - A[1]) * q, end = i === 0 ? -1 : i === n ? 1 : 0, extra = end ? mul(radial ? mul(o, end) : mul(t, end), 1) : [0, 0, 0]; return { p: P(x, s, 0), u: add(u, extra), v: UP }; }; for (let i = 0; i < n; i++) { const f = F(i), g = F(i + 1); m.straight('marbleBlock', part, ent, f, g, u, UP); m.straight('marbleBlock', part, [[wB, Y], [wB, Y + 0.6]], { ...f, u: mul(u, -1) }, { ...g, u: mul(u, -1) }, mul(u, -1), UP); m.straight('marbleBlock', part, [[-wB, Y], [wB, Y]], { p: f.p, u, v: UP }, { p: g.p, u, v: UP }, u, UP); if (north) m.straight('gold', part, [[wB + 0.002, Y + 0.33], [wB + 0.02, Y + 0.345], [wB + 0.02, Y + 0.36], [wB + 0.002, Y + 0.375]], f, g, u, UP); } }
  if (north) for (const i of [-1, 0, 1]) m.scrolls('gold', part, P(i * 3.1, s0 - wB - 0.002, Y + 0.46), t, UP, inn, 2.7, 0.2, 9);
  // ceiling with framed fields, and a low metal or tiled roof
  const cx = 6, cs = 3, cy = Y + 0.6; for (let i = 0; i < cx; i++) for (let j = 0; j < cs; j++) { const a = -x0 + wB + ((2 * x0 - 2 * wB) * i) / cx, b = a + (2 * x0 - 2 * wB) / cx, p = s0 + wB + ((s1 - s0 - 2 * wB) * j) / cs, q = p + (s1 - s0 - 2 * wB) / cs, l = [P(a, p, cy), P(b, p, cy), P(b, q, cy), P(a, q, cy)]; m.quad('plaster', part, ...l, [0, -1, 0], [[a, p], [b, p], [b, q], [a, q]]); m.panelFrame('marbleBlock', part, l, [0, -1, 0], 0, [[0, 0], [0, 0.12], [0.07, 0.12], [0.08, 0.08], [0.12, 0.05], [0.13, 0]]); m.panelFrame(north ? 'gold' : 'marbleBlock', part, l, [0, -1, 0], 0.2, PROFILE.panel); put.at(north ? 'rosetteGold' : 'rosette', mul(add(add(l[0], l[1]), add(l[2], l[3])), 0.25), t, [0, -1, 0]); }
  const e = 0.3, rf = [[s0 - wB - e, Y + 0.92], [(s0 + s1) / 2, Y + 1.55], [s1 + wB + e, Y + 0.92]], RX = x0 + wB + e, rm = north ? 'bronze' : 'roof'; for (let i = 0; i < 2; i++) { const A = rf[i], B = rf[i + 1], R = i ? [(s0 + s1) / 2, 0] : null; const n = 26; for (let j = 0; j < n; j++) { const x = (q) => -RX + (2 * RX * q) / n; m.quad(rm, part, P(x(j), A[0], A[1]), P(x(j + 1), A[0], A[1]), P(x(j + 1), B[0], B[1]), P(x(j), B[0], B[1]), UP, [[x(j), 0], [x(j + 1), 0], [x(j + 1), 2.5], [x(j), 2.5]]); m.tube(rm, part, [P(x(j + 0.5), A[0], A[1] + 0.01), P(x(j + 0.5), B[0], B[1] + 0.01)], 0.035, 6); } }
  m.tube(rm, part, [P(-RX, rf[1][0], rf[1][1] + 0.03), P(0, rf[1][0], rf[1][1] + 0.03), P(RX, rf[1][0], rf[1][1] + 0.03)], 0.08, 8); for (const s of [-1, 1]) { m.tri('marbleBlock', part, P(s * (RX - 0.25), rf[0][0], rf[0][1]), P(s * (RX - 0.25), rf[1][0], rf[1][1]), P(s * (RX - 0.25), rf[2][0], rf[2][1]), mul(t, s), [0, 0], [2, 0.6], [4, 0]); const A = [P(s * RX, rf[0][0], rf[0][1]), P(s * RX, rf[1][0], rf[1][1]), P(s * RX, rf[2][0], rf[2][1])]; for (let i = 0; i < 2; i++) m.beam('marbleBlock', part, A[i], A[i + 1], 0.24, 0.09, 0.015); }
  for (const e of [-1, 1]) for (const i of [0, 1]) m.block('marbleBlock', part, c, e * (BOX.hw + BOX_STEP.run * (i + 0.5)), D(BOX_STEP.s1), D(BOX_STEP.s0), CAVEA.arenaWall - 0.02, y - 0.21 * (i + 1), BOX_STEP.run / 2, 0.012); // way in from the stair at the side
  // curtains, drawn back and tied. The side stays open where you come in
  const cloth = north ? 'purple' : 'red2', rodY = Y - 0.12, hang = (xa, sa, xb, sb, dir, way) => { const cols2 = 64, rowsN = 18, H = rodY - y - 0.02, len = Math.hypot(xb - xa, sb - sa), axis = xa === xb ? o : t, sgn = Math.sign(xa === xb ? sb - sa : xb - xa), pleats = Math.round(len * 5.5), sd = xa * 3.7 + sa;
    // heavy wool: narrow pleats at the rod grow into deep, uneven folds, run together at the tie and fall open below it
    const wave = (q, v) => { const f = q * pleats + 0.35 * Math.sin(q * 9 + sd) + 0.12 * Math.sin(v * 5 + q * 21 + sd), a = f * TAU; return Math.sin(a) + 0.28 * Math.sin(2 * a + 0.6); };
    const Q = (i, j) => { const q = i / cols2, v = j / rowsN, tie = Math.exp(-(((v - 0.62) / (v < 0.62 ? 0.34 : 0.2)) ** 2)), w = Math.max(0.2, 1 - 0.8 * tie - (v > 0.62 ? 0.42 * Math.min(1, (v - 0.62) * 6) : 0)), deep = (0.03 + 0.05 * Math.min(1, v * 2.2)) * (1 - 0.45 * tie) * (0.72 + 0.28 * Math.sin(q * 17 + sd)), sag = 0.16 * Math.sin(Math.PI * q) * v * (1 - v) + 0.16 * q * tie; return add(add(P(xa, sa, rodY - v * H + (v < 0.62 ? sag * 0.8 : 0)), mul(axis, sgn * q * len * w)), mul(dir, deep * wave(q, v) + 0.03 * tie)); };
    const nn = (i, j) => { const a = Q(Math.max(0, i - 0.4), j), b = Q(Math.min(cols2, i + 0.4), j), d = Q(i, Math.max(0, j - 0.5)), g = Q(i, Math.min(rowsN, j + 0.5)), q = unit(V3.cross(sub(b, a), sub(g, d))); return q[0] * dir[0] + q[2] * dir[2] < 0 ? mul(q, -1) : q; }, sh = (i, j) => Math.min(1, 0.86 + 0.2 * wave(i / cols2, j / rowsN));
    const pt = [], nt = [], st = []; for (let j = 0; j <= rowsN; j++) for (let i = 0; i <= cols2; i++) { pt.push(Q(i, j)); nt.push(nn(i, j)); st.push(sh(i, j)); } const at = (i, j) => j * (cols2 + 1) + i;
    for (let i = 0; i < cols2; i++) for (let j = 0; j < rowsN; j++) { const l = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; m.quad(cloth, PART.curtain, ...l.map((e) => pt[e]), dir, [[(i / cols2) * 2, (j / rowsN) * 4], [((i + 1) / cols2) * 2, (j / rowsN) * 4], [((i + 1) / cols2) * 2, ((j + 1) / rowsN) * 4], [(i / cols2) * 2, ((j + 1) / rowsN) * 4]], l.map((e) => nt[e]), l.map((e) => st[e])); }
    const k0 = Q(0, 11), tp = [...Array(13).keys()].map((i) => { const a = (i / 12) * TAU; return add(add(k0, mul(axis, sgn * len * 0.11 + 0.17 * len * 0.62 * Math.cos(a))), add(mul(dir, 0.075 * Math.sin(a)), [0, 0.02 * Math.cos(a), 0])); }); m.tube('gold', PART.curtain, tp, 0.018, 6); };
  for (const s of [-1, 1]) { hang(s * 4.7, 4.4, s * 4.7, 2.65, mul(t, s), 0); hang(s * 4.4, 4.7, s * 3.25, 4.7, o, 0); hang(s * 2.05, 4.7, s * 3.2, 4.7, o, 0); m.tube('bronze', PART.curtain, [P(s * 4.7, 0.6, rodY), P(s * 4.7, 4.65, rodY)], 0.018, 6); m.tube('bronze', PART.curtain, [P(s * 4.65, 4.7, rodY), P(s * 1.8, 4.7, rodY)], 0.018, 6); }
  if (north) { const b = P(2.6, 2.5, y); m.bevelBox('porphyry', part, add(b, [0, 0.09, 0]), mul(t, 1.0), [0, 0.09, 0], mul(o, 0.7), 0.02); m.bevelBox('marbleBlock', part, add(b, [0, 0.03, 0]), mul(t, 1.06), [0, 0.035, 0], mul(o, 0.76), 0.012); put('chair', add(P(2.6, 2.58, y), [0, 0.18, 0]), yaw(c), [1.15, 1.02, 1.1]); const f = P(2.6, 2.05, y + 0.18); m.bevelBox('ivory', PART.chair, add(f, [0, 0.07, 0]), mul(t, 0.28), [0, 0.07, 0], mul(o, 0.16), 0.02); }
  else for (const x of [-3.2, -2.2, 2.2, 3.2]) put('chair', P(x, 2.4, y), yaw(c));
}

// ---------------------------------------------------------------- arena edge
function edge(m, put) {
  // four doors from the service corridor
  for (const k of bays) if (eOf(k) === LAYOUT.toV) { const w = N.posticWidth, h = N.posticHeight, y = ARENA_Y, o = { x: 0, w, y, h, rect: true }, c = CENTRE[k]; m.frame('marbleBlock', PART.door, k, ARENA, -1, o, PROFILE.architrave.map(([a, b]) => [a * 0.8, b + 0.17]));
    for (const s of [-1, 1]) put('postic', point(c + (s * w) / 4 / radius(c, ARENA), ARENA + 0.165, y + 0.01), yaw(c) + Math.PI, [w / 2 / 0.55, h / 1.95, 1]); m.block('marbleBlock', PART.door, c, 0, ARENA - 0.02, ARENA + 0.29, y + h + 0.2, y + h + 0.32, w / 2 + 0.34, 0.02); }
}
function lamps(m, put) {
  put.lamps(); HANGING.length = 0; // S  a hanging lamp in the middle of the senators' corridor beside each lamp on its wall, so that the light on floor and vault has a source that is seen from far off
  for (const k of bays) if (k % 4 === 3 && fromShort(k) < 18) { const p = point(EDGE[k], (RING.IV[0] + RING.IV[1]) / 2, L1 + 2.75); put('hanging', p, yaw(EDGE[k]), [1, 1, 1]); HANGING.push(p); }
  spots.array.forEach((v, i) => v.set(...(HANGING[i] ?? [0, -900, 0])));
}
export const HANGING = [];
export { yaw };
