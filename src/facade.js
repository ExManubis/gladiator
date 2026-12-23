// The outside wall: arcades, orders, cornices, top storey, entrance numbers and the north porch.
// Plain walls and long mouldings are built here. Repeated carved pieces (columns, capitals, arch rings,
// brackets, shields) are instances made in facadedetail.js; here they only have simple cores to bump into.
//
// Evidence used, beyond docs/reference.md:
//   Platner and Ashby 1929: entablatures 2.35 m (ground) and 2.10 m (second storey); the plain courses with the
//   pedestals above them 2.35, 1.95 and 2.10 m; small windows in the top course; numbers just below the architrave.
//   Colagrossi 1913: no triglyphs; a cyma in place of the three rings of the Doric capital; Attic bases on the
//   second storey and the top, Tuscan on the third; columns stand out 2/3 of their diameter on the two lower storeys
//   and 1/2 on the third, all of one diameter, the top pilasters equally wide; third cornice with brackets straight
//   under the top moulding and no drip course; top frieze with strong brackets, top cornice stepped like an
//   architrave in three bands; statues on pedestals in front of the parapets; no carved ornament anywhere.
import { FACADE as F, RING, BASE, L1, L2, L3, L4, TOP, PART } from './spec.js';
import { point, radius, arc, EDGE, CENTRE, isAxis, entranceNumber, roman } from './plan.js';
import { outward, along } from './geom.js';
import { TAU, bays, start } from './common.js';
import { onWall, onArc, block, profile, run, turn, ovolo, cavetto, cyma, reversa, torus } from './moulding.js';

// ---- shape of the orders
export const ORDER = {
  entablature: [2.35, 2.10, 2.10, 2.05],  // A, A, S, S
  pedestal: [0, 2.35, 1.95, 2.10],        // A
  stand: [2 / 3, 2 / 3, 1 / 2],           // A  how far the half-columns stand out, in diameters
  taper: 0.86,                            // S  width of the column at the top
  pilaster: 0.20,                         // S  how far the flat pilasters stand out
  ring: 0.5, voussoirs: 15,               // S  width of the arch moulding, number of wedge blocks
  mastHole: [0.50, 0.42], mastD: -0.62,   // A  largest size measured; S  place
  numberHeight: 0.34,                     // A
};
// The arches of the upper storeys stand on the pedestal course, 2.35 and 1.95 m above the storey line (R: the section of
// 1888 has the floors inside at that level). The floor of the corridor lies one step lower, see FLOOR in spec.js.
export const ARCH_LIFT = [0, ORDER.pedestal[1], ORDER.pedestal[2]];
const R = F.columnDiameter / 2, FLOOR = [L1, L2, L3, L4, TOP];
export const COLUMN = [0, 1, 2].map((s) => ({ y: FLOOR[s] + ORDER.pedestal[s], h: FLOOR[s + 1] - FLOOR[s] - ORDER.pedestal[s] - ORDER.entablature[s], d: R - ORDER.stand[s] * 2 * R, r: R }));
export const PILASTER = { y: L4 + ORDER.pedestal[3], h: TOP - L4 - ORDER.pedestal[3] - ORDER.entablature[3], w: F.columnDiameter };
export const archOf = (k, s) => { const [w, h] = F.arch[s], axis = isAxis(k) && s === 0; return { x: 0, w: axis ? F.axialArch : w, y: FLOOR[s] + ARCH_LIFT[s], h: axis ? h + 0.35 : h }; };
export const mastPhis = (k) => [-1, 0, 1].map((t) => CENTRE[k] + (t * (EDGE[k + 1] - EDGE[k])) / 3);

// ---- profiles, [out, up]
const FACE = [0.5, 0.5, 0.38];                                     // front of the architraves, above the column shafts
function entablature(s) {
  const f = FACE[s];
  if (s === 0) { // two plain bands, a flat list, plain frieze, simple cornice
    const a = [[-0.02, 0], [f, 0], [f, 0.27], [f + 0.035, 0.27], [f + 0.035, 0.58], [f + 0.1, 0.6], [f + 0.1, 0.7]], z = [[f - 0.01, 0.7], [f - 0.01, 1.42]];
    return [a, z, [[f - 0.01, 1.42], [f + 0.05, 1.42], [f + 0.05, 1.49], ...ovolo(f + 0.06, 1.5, f + 0.2, 1.68), [f + 0.22, 1.68], [f + 0.22, 1.73], [0.86, 1.75], [0.86, 2.0], [0.89, 2.0], [0.89, 2.05], ...cyma(0.9, 2.05, 1.04, 2.27), [1.05, 2.27], [1.05, 2.35], [-0.05, 2.35]]];
  }
  if (s === 1) { // three bands, plain frieze, uncut dentil course
    const a = [[-0.02, 0], [f, 0], [f, 0.17], [f + 0.025, 0.17], [f + 0.025, 0.37], [f + 0.05, 0.37], [f + 0.05, 0.58], ...reversa(f + 0.055, 0.58, f + 0.12, 0.67), [f + 0.13, 0.67], [f + 0.13, 0.72]], z = [[f, 0.72], [f, 1.24]];
    return [a, z, [[f, 1.24], ...reversa(f + 0.02, 1.25, f + 0.09, 1.34), [f + 0.17, 1.34], [f + 0.17, 1.52], ...ovolo(f + 0.18, 1.53, f + 0.26, 1.62, 3), [0.88, 1.63], [0.88, 1.81], ...reversa(0.885, 1.81, 0.93, 1.86, 2), ...cyma(0.94, 1.86, 1.06, 2.03), [1.07, 2.03], [1.07, 2.10], [-0.05, 2.10]]];
  }
  const a = [[-0.02, 0], [f, 0], [f, 0.18], [f + 0.025, 0.18], [f + 0.025, 0.39], [f + 0.05, 0.39], [f + 0.05, 0.6], ...reversa(f + 0.055, 0.6, f + 0.13, 0.7), [f + 0.14, 0.7], [f + 0.14, 0.75]], z = [[f, 0.75], [f, 1.29]];
  // the brackets (instances) fill the space between 1.46 and 1.74 and carry the top moulding directly
  return [a, z, [[f, 1.29], ...reversa(f + 0.02, 1.3, f + 0.1, 1.4), [f + 0.12, 1.4], [f + 0.12, 1.46], [f + 0.1, 1.46], [f + 0.1, 1.74], [0.94, 1.76], [0.94, 1.83], ...cyma(0.95, 1.83, 1.08, 2.02), [1.09, 2.02], [1.09, 2.10], [-0.05, 2.10]]];
}
export const MODILLION = { y: L3 + F.storeys[2] - 2.10 + 1.46, h: 0.29, d0: -0.46, d1: -0.9, w: 0.26, perBay: 8 };   // S
const TOPF = 0.26;                                                 // front of the top architrave
export const FRIEZE_BRACKET = { y: TOP - 2.05 + 0.6, h: 0.62, d0: -TOPF, d1: -0.52, w: 0.24, perBay: 9 };           // S
const topArchitrave = [[-0.02, 0], [TOPF, 0], [TOPF, 0.23], [TOPF + 0.025, 0.23], [TOPF + 0.025, 0.47], ...reversa(TOPF + 0.03, 0.47, TOPF + 0.09, 0.55), [TOPF + 0.1, 0.55], [TOPF + 0.1, 0.6]];
const topFrieze = [[TOPF, 0.6], [TOPF, 1.22]];
const topCornice = [[TOPF, 1.22], [0.62, 1.22], [0.62, 1.38], [0.72, 1.39], [0.72, 1.55], [0.82, 1.56], [0.82, 1.73], ...cyma(0.83, 1.73, 0.99, 1.95), [1.0, 1.95], [1.0, 2.05], [-0.05, 2.05]];

const IMPOST = [[-0.02, 0], [0.03, 0], [0.03, 0.05], ...reversa(0.035, 0.06, 0.09, 0.17), [0.1, 0.17], [0.1, 0.3], ...cavetto(0.105, 0.3, 0.13, 0.34, 2), [0.135, 0.34], [0.135, 0.4], [-0.02, 0.4]];
const FOOT = (h) => [[0.1, 0], [0.1, h * 0.62], ...reversa(0.095, h * 0.64, 0.02, h * 0.94).map(([o, y]) => [o, y]), [0.01, h * 0.96], [0, h]];
const HEAD = (h) => [[0, 0], [0.025, 0], [0.025, h * 0.14], ...reversa(0.03, h * 0.16, 0.1, h * 0.5), [0.13, h * 0.52], [0.13, h * 0.84], [0.115, h], [-0.1, h]];

export function facade(b) {
  const T = 'travertine';
  // two base steps, 0.20 and 0.18 m high
  const [h1, h2] = F.baseSteps, e = h1[1] + h2[1], step = profile([[e, 0], [e, h1[0]], [h2[1], h1[0]], [h2[1], BASE + 0.004], [-0.02, BASE + 0.004]], { floor: 0.55 });
  const P = {
    ent: [0, 1, 2].map((s) => { const all = entablature(s), occ = all.flat(); return all.map((p) => profile(p, { occ, ease: 0.014 })); }),
    top: [topArchitrave, topFrieze, topCornice].map((p, i, l) => profile(p, { occ: l.flat(), ease: 0.014 })),
    impost: profile(IMPOST), foot: profile(FOOT(0.34)), head: profile(HEAD(0.3)), topFoot: profile(FOOT(0.36)), topHead: profile(HEAD(0.26)),
    coping: profile([[-0.02, 0], [0.02, 0.0], [0.055, 0.03], [0.055, 0.15], [-0.2, 0.17]]), string: profile([[-0.01, 0], ...reversa(0.01, 0, 0.11, 0.13), [0.14, 0.13], [0.14, 0.22], [-0.02, 0.26]]),
    statueFoot: profile([[0.07, 0], [0.07, 0.12], ...reversa(0.065, 0.13, 0, 0.2, 2)]), statueHead: profile([[0, 0], ...reversa(0.01, 0, 0.06, 0.08, 2), [0.075, 0.08], [0.075, 0.17], [-0.2, 0.18]]),
  };
  const last = [], runs = (k, part, y, profs, d = 0) => { // a moulding straight across one bay, one painted course for each block
    const c = CENTRE[k], sp = onArc(c), x0 = (EDGE[k] - c) * radius(c, 0), x1 = (EDGE[k + 1] - c) * radius(c, 0), u0 = arc(EDGE[k], 0) * 0.6;
    profs.forEach((p, i) => run(b, T, part, sp, [[x0, d], [x1, d]], p, { y, seg: 2.4, u0, us: 0.6, v0: ((i * 3 + part * 2) % 8) * 0.6 + 0.04, v1: ((i * 3 + part * 2) % 8) * 0.6 + 0.56 }));
  };
  for (const k of bays) {
    const c = CENTRE[k], sp = onWall(c), r0 = radius(c, 0), x0 = (EDGE[k] - c) * r0, x1 = (EDGE[k + 1] - c) * r0;
    run(b, T, PART.facade, onArc(c), [[x0, 0], [x1, 0]], step, { seg: 2.4, u0: arc(EDGE[k]) * 0.6, us: 0.6, v0: 0.04, v1: 0.56 });
    for (let s = 0; s < 3; s++) {
      const o = archOf(k, s), y0 = FLOOR[s], y1 = FLOOR[s + 1], yA = y1 - ORDER.entablature[s], w = o.w / 2, spring = o.y + o.h - w, ped = ORDER.pedestal[s], lift = ARCH_LIFT[s];
      const n = Math.round((yA - y0) / 0.6), vs = (n * 0.6) / (yA - y0), uv = (u, y) => [u, (y - y0) * vs + s * 1.2], ez = 0.014;
      // wall, inside face, and the inside of the arch; the opening's edge is slightly rounded
      const open = lift > 0 ? { ...o, w: o.w + 2 * ez, h: o.h + ez, sill: true } : { ...o, w: o.w + 2 * ez, h: o.h + ez };
      b.face(T, PART.facade, k, 0, y0, y1, [open], 1, undefined, uv);
      b.face(T, PART.facade, k, F.pierDepth, y0, y1, [lift > 0 ? { ...o, sill: true } : o], -1);
      b.reveal(T, PART.facade, k, o, ez, F.pierDepth, false, vs);
      for (const q of [-1, 1]) run(b, T, PART.facade, sp, q < 0 ? [[-w - 0.3, 0.001], [-w, 0.001], [-w, 0.3]] : [[w, 0.3], [w, 0.001], [w + 0.3, 0.001]], profile([[0.0005, 0], [0.0005, spring - o.y]], { ease: 0 }), { y: o.y, ease: ez, u0: arc(c) + q * w - (q < 0 ? 0.3 : 0.3), v0: (o.y - y0) * vs + s * 1.2, v1: (spring - y0) * vs + s * 1.2 });
      // imposts, from the column round into the arch
      const col = COLUMN[s], clear = R * 0.96, u0 = arc(c) * 0.7;
      for (const q of [-1, 1]) run(b, T, PART.facade, sp, q < 0 ? [[x0 + clear, 0], [-w, 0], [-w, F.pierDepth - 0.01]] : [[w, F.pierDepth - 0.01], [w, 0], [x1 - clear, 0]], P.impost, { y: spring - 0.4, u0, us: 0.7, v0: 1.84, v1: 2.36, caps: q < 0 ? [0, 1] : [1, 0] });
      runs(k, PART.cornice, yA, P.ent[s]);
      if (s) {
        // pedestal course: mouldings at the foot and head of the wall between the pedestals and the arch
        const pw = R * 1.36 + 0.03, spans = lift >= ped - 0.01 ? [[x0 + pw, x1 - pw]] : [[x0 + pw, -w - 0.02], [w + 0.02, x1 - pw]];
        for (const [i, [a, e2]] of spans.entries()) for (const [p, y, v] of [[P.foot, y0, 2.44], [P.head, y0 + ped - 0.3, 3.04]]) run(b, T, PART.pedestal, sp, [[a, 0], [e2, 0]], p, { y, seg: 2.4, u0: arc(c) * 0.8 + a, us: 0.8, v0: v, v1: v + 0.5, caps: spans.length > 1 ? [i === 1, i === 0] : [] });
        // sill, parapet, and the statue's pedestal in front of it
        const yf = o.y; b.sweep(T, PART.facade, [[0, yf + 0.004], [F.pierDepth, yf + 0.004]], c - (w + 0.02) / r0, c + (w + 0.02) / r0, 3, 1);
        const d0 = 2.08, d1 = 2.36, pr = profile([[0, 0], [0, F.parapet - 0.17]]);
        run(b, T, PART.facade, sp, [[-w, d0], [w, d0]], pr, { y: yf, seg: 2.2, u0: k * 1.3, us: 0.6, v0: 0.04, v1: 0.56 }); run(b, T, PART.facade, sp, [[w, d1], [-w, d1]], pr, { y: yf, seg: 2.2, u0: k * 1.3, us: 0.6, v0: 0.64, v1: 1.16 });
        for (const pth of [[[-w, d0], [w, d0]], [[w, d1], [-w, d1]]]) run(b, T, PART.facade, sp, pth, P.coping, { y: yf + F.parapet - 0.17, seg: 2.2, u0: k * 1.7, us: 0.6, v0: 1.24, v1: 1.5 });
        const h = F.parapet + 0.1, box = [[-0.45, 1.45], [-0.45, 1.0], [0.45, 1.0], [0.45, 1.9], [-0.45, 1.9], [-0.45, 1.45]], bw = { u0: 0, us: 0.3 };
        run(b, T, PART.statue, sp, box, P.statueFoot, { ...bw, y: yf, v0: 2.44, v1: 2.6 }); run(b, T, PART.statue, sp, box, profile([[0, 0.2], [0, h - 0.18]]), { ...bw, y: yf, v0: 3.04, v1: 3.54 }); run(b, T, PART.statue, sp, box, P.statueHead, { ...bw, y: yf + h - 0.18, v0: 3.64, v1: 3.9 });
        b.quad(T, PART.statue, sp.p(-0.46, 0.99, yf + h), sp.p(0.46, 0.99, yf + h), sp.p(0.46, 1.91, yf + h), sp.p(-0.46, 1.91, yf + h), [0, 1, 0], [[0.7, 0.1], [1.6, 0.1], [1.6, 0.5], [0.7, 0.5]]);
      }
    }
    topStorey(b, k, P, runs);
  }
  // cores of the half-columns and their pedestals, on the bay edges
  for (let k = 0; k < 80; k++) {
    const phi = EDGE[k], sp = onWall(phi);
    COLUMN.forEach(({ y, h, d }, s) => {
      const core = profile([[R * 1.0, 0], [R * 1.0, 0.42], [R * 0.8, 0.5], [R * 0.8, h]], { ease: 0 });
      turn(b, T, PART.column, sp, [0, d], core, { y, from: -1.75, to: 1.75, seg: 6, shade: () => 0.4, v0: 0.04 });
      const ped = ORDER.pedestal[s]; if (!ped) return;
      const pw = R * 1.36 + 0.02, out = d - pw, path = [[-pw, 0], [-pw, out], [pw, out], [pw, 0]], y0 = FLOOR[s], u = k * 1.37;
      run(b, T, PART.pedestal, sp, path, P.foot, { y: y0, u0: u, us: 0.45, v0: 2.44, v1: 2.94 });
      const hh = (ped - 0.64) / 2, slab = profile([[-0.004, 0], [0, 0.006], [0, hh - 0.006], [-0.004, hh]], { ease: 0 });
      for (const i of [0, 1]) run(b, T, PART.pedestal, sp, path, slab, { y: y0 + 0.34 + i * hh, win: block(k * 3 + s * 7 + i * 11) });
      run(b, T, PART.pedestal, sp, path, P.head, { y: y0 + ped - 0.3, u0: u, us: 0.45, v0: 3.04, v1: 3.54 });
      const yt = y0 + ped - 0.001; b.quad(T, PART.pedestal, sp.p(-pw, 0, yt), sp.p(pw, 0, yt), sp.p(pw, out, yt), sp.p(-pw, out, yt), [0, 1, 0], [[0.7, 0.1], [1.8, 0.1], [1.8, 0.5], [0.7, 0.5]]);
    });
  }
  b.sweep('roof', PART.attic, [[0, TOP - 0.001], [2.0, TOP - 0.001]], start, start + TAU, 320, 1);
  for (const k of bays) if (entranceNumber(k)) number(b, k);
  porch(b, P);
}

function topStorey(b, k, P, runs) {
  const T = 'travertine', c = CENTRE[k], sp = onWall(c), r0 = radius(c, 0), x0 = (EDGE[k] - c) * r0, x1 = (EDGE[k + 1] - c) * r0, ped = ORDER.pedestal[3], yA = TOP - ORDER.entablature[3];
  // large windows in every second bay; in the others a small one, low in the pedestal course
  const big = k % 2 === 1, win = big ? { x: 0, w: F.windowBig[0], y: L4 + 5.4, h: F.windowBig[1], rect: true, sill: true } : { x: 0, w: F.windowSmall[0], y: L4 + 0.62, h: F.windowSmall[1], rect: true, sill: true };
  const n = Math.round((yA - L4) / 0.6), vs = (n * 0.6) / (yA - L4), ez = 0.014, hole = { ...win, w: win.w + 2 * ez, y: win.y - ez, h: win.h + 2 * ez };
  const rm = Math.min(win.w / 2 + 0.4, x1 - 0.2) / r0, wuv = (u, y) => [u, (y - L4) * vs + 3.6]; // three strips, so that the wall follows the curve
  for (const [i, g] of [[EDGE[k], c - rm], [c - rm, c + rm], [c + rm, EDGE[k + 1]]].entries()) b.face(T, PART.attic, k, 0, L4, TOP, i === 1 ? [hole] : [], 1, g, wuv);
  b.face('plaster', PART.attic, k, 2.0, L4, TOP, [win], -1); b.reveal(T, PART.attic, k, win, ez, 2.0);
  { // rounded edge of the window
    const w = win.w / 2, y0 = win.y, y1 = win.y + win.h, q = [[-w, y0], [w, y0], [w, y1], [-w, y1]], m = [0, (y0 + y1) / 2], o = sp.n(0, -1, 0, 0);
    for (let i = 0; i < 4; i++) { const a = q[i], e = q[(i + 1) % 4], g = (p) => [p[0] + Math.sign(p[0]) * ez, p[1] + Math.sign(p[1] - m[1]) * ez], A = g(a), E = g(e), s = i % 2, inn = sp.n(s ? -Math.sign(a[0]) : 0, 0, s ? 0 : -Math.sign(a[1] - m[1]), 0); b.quad(T, PART.attic, sp.p(A[0], 0, A[1]), sp.p(E[0], 0, E[1]), sp.p(e[0], ez, e[1]), sp.p(a[0], ez, a[1]), o, [[0.7, 0.1], [1.7, 0.1], [1.7, 0.12], [0.7, 0.12]], [o, o, inn, inn]); }
  }
  // pedestal course between the pilasters
  const arcs = onArc(c), pl = PILASTER.w / 2, pw = pl + 0.13, u0 = arc(EDGE[k]) * 0.6, span = [[x0 + pw - 0.01, 0], [x1 - pw + 0.01, 0]];
  run(b, T, PART.pedestal, sp, span, P.topFoot, { y: L4, seg: 2.4, u0, us: 0.6, v0: 2.44, v1: 2.94 }); run(b, T, PART.pedestal, sp, span, P.topHead, { y: L4 + ped - 0.26, seg: 2.4, u0, us: 0.6, v0: 3.04, v1: 3.5 });
  pilaster(b, k, P, pl, pw);
  // moulding under the mast brackets, between the pilasters
  run(b, T, PART.cornice, sp, [[x0 + pl, 0], [x1 - pl, 0]], P.string, { y: L4 + 8.5, seg: 2.4, u0, us: 0.6, v0: 1.24, v1: 1.5 });
  // entablature; the cornice is cut for the masts
  runs(k, PART.cornice, yA, P.top.slice(0, 2));
  const [hw, hd] = ORDER.mastHole, dm = ORDER.mastD, a = [x0]; for (const p of mastPhis(k)) { const x = (p - c) * r0; a.push(x - hw / 2, x + hw / 2); } a.push(x1);
  const v = { y: yA, seg: 2.4, us: 0.6, v0: 4.24, v1: 4.76 }; for (let i = 0; i < a.length; i += 2) run(b, T, PART.cornice, arcs, [[a[i], 0], [a[i + 1], 0]], P.top[2], { ...v, u0: u0 + (a[i] - x0) * 0.6, caps: [0, 0] });
  const front = -(dm - hd / 2), back = -(dm + hd / 2), full = P.top[2].pts;
  const slice = (o0, o1) => { // the part of the cornice profile between two projections, closed at the back by flat faces
    const keep = []; for (let i = 0; i + 1 < full.length; i++) { const [p, q] = [full[i], full[i + 1]], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]); if (hi < o0 || lo > o1) continue; const cut = (t) => { const f = (t - p[0]) / (q[0] - p[0] || 1); return [t, p[1] + (q[1] - p[1]) * f]; }; keep.push(p[0] < o0 ? cut(o0) : p[0] > o1 ? cut(o1) : p, q[0] < o0 ? cut(o0) : q[0] > o1 ? cut(o1) : q); } return keep;
  };
  for (let i = 1; i < a.length - 1; i += 2) {
    const s = [[a[i], 0], [a[i + 1], 0]];
    const f = slice(front, 9), g = slice(-0.05, back); f.push([front, f[0][1]]);
    const w = P.front ??= profile(f, { ease: 0.012, floor: 0.5 }), z = P.back ??= [profile(g.filter((q) => q[1] < 1.6), { ease: 0 }), profile([[back, 1.22], [back, 2.05]], { ease: 0 }), profile([[back, 2.05], [-0.05, 2.05]], { ease: 0, floor: 1 })];
    run(b, T, PART.cornice, arcs, s, w, { ...v, u0: u0 + a[i] * 0.6 }); for (const q of z) run(b, T, PART.cornice, arcs, s, q, { ...v, u0: u0 + a[i] * 0.6, shade: 0.8 });
    for (const [x, sd] of [[a[i], 1], [a[i + 1], -1]]) b.quad(T, PART.cornice, arcs.p(x, -back, yA + 1.22), arcs.p(x, -front, yA + 1.38), arcs.p(x, -front, TOP), arcs.p(x, -back, TOP), along(c).map((t) => t * sd), [[0.7, 0.05], [1.1, 0.05], [1.1, 0.5], [0.7, 0.5]], [], [0.4, 0.4, 0.9, 0.9]);
  }
  // corbels that carry the masts, each with a shallow socket in its top
  for (const phi of mastPhis(k)) corbel(b, phi);
}
// A flat pilaster on its pedestal, at the edge of bay k. The capital is an instance; here is only its core.
function pilaster(b, k, P, pl, pw) {
  const T = 'travertine', sp = onWall(EDGE[k]), ped = ORDER.pedestal[3], cap = 1.0, sh = PILASTER.h - 0.42 - cap, out = -(ORDER.pilaster + 0.13);
  const foot = [[-pw, 0], [-pw, out], [pw, out], [pw, 0]], path = [[-pl, 0], [-pl, -ORDER.pilaster], [pl, -ORDER.pilaster], [pl, 0]], n = 9, st = (i) => block(k * 5 + i * 7);
  run(b, T, PART.pedestal, sp, foot, P.topFoot, { y: L4, win: st(1) }); run(b, T, PART.pedestal, sp, foot, P.topHead, { y: L4 + ped - 0.26, win: st(2) });
  for (const i of [0, 1]) { const h = (ped - 0.62) / 2; run(b, T, PART.pedestal, sp, foot, profile([[-0.004, 0.36 + i * h], [0, 0.366 + i * h], [0, 0.354 + (i + 1) * h], [-0.004, 0.36 + (i + 1) * h]], { ease: 0 }), { y: L4, win: st(3 + i) }); }
  run(b, T, PART.attic, sp, path, P.atticBase ??= profile([[0.11, 0], [0.11, 0.13], ...torus(0.07, 0.13, 0.24, 5), [0.055, 0.25], [0.043, 0.265], [0.037, 0.285], [0.037, 0.305], [0.045, 0.32], ...torus(0.03, 0.32, 0.39, 4), [0.015, 0.4], [0, 0.42]]), { y: PILASTER.y, win: st(5), ease: 0.008 });
  const drum = (P.drum ??= profile([[-0.004, 0], [0, 0.006], [0, sh / n - 0.006], [-0.004, sh / n]], { ease: 0, floor: 0.4 }));
  for (let i = 0; i < n; i++) run(b, T, PART.attic, sp, path, drum, { y: PILASTER.y + 0.42 + (i * sh) / n, win: st(6 + i) });
  run(b, T, PART.attic, sp, path, profile([[-0.03, 0], [-0.03, cap]], { ease: 0 }), { y: PILASTER.y + 0.42 + sh, win: st(0), shade: 0.4 });
}
const CORBEL = [[0, 8.76], [0.08, 8.76], ...cyma(0.09, 8.77, 0.5, 9.12, 4), [0.54, 9.12], ...ovolo(0.55, 9.14, 0.9, 9.4, 4), [0.92, 9.41], [0.92, 9.7]];
let corbelProfile;
function corbel(b, phi) {
  const T = 'travertine', sp = onWall(phi), w = 0.33, y = L4, N = (nx, nd, ny) => sp.n(nx, nd, ny, 0), pr = (corbelProfile ??= profile(CORBEL)), pts = pr.pts, i0 = Math.floor(phi * 40);
  run(b, T, PART.bracket, sp, [[-w, 0], [w, 0]], pr, { y, u0: i0 * 0.37, us: 0.5, v0: 2.44, v1: 2.94 });
  for (const s of [-1, 1]) for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]], uv = ([o, h]) => [0.7 + o * 0.6, 0.06 + (h - 8.76) * 0.5]; b.quad(T, PART.bracket, sp.p(s * w, 0, y + p[1]), sp.p(s * w, -p[0], y + p[1]), sp.p(s * w, -q[0], y + q[1]), sp.p(s * w, 0, y + q[1]), N(s, 0, 0), [uv([0, p[1]]), uv(p), uv(q), uv([0, q[1]])]); }
  const [hw, hd] = ORDER.mastHole.map((v) => v / 2), D = ORDER.mastD, top = y + 9.7, dip = 0.05, X = [-w, -hw, hw, w], Z = [0, D + hd, D - hd, -0.92];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const m = i === 1 && j === 1, h = m ? top - dip : top; b.quad(T, PART.bracket, sp.p(X[i], Z[j], h), sp.p(X[i + 1], Z[j], h), sp.p(X[i + 1], Z[j + 1], h), sp.p(X[i], Z[j + 1], h), [0, 1, 0], [[0.7, 0.1], [0.9, 0.1], [0.9, 0.3], [0.7, 0.3]], [], Array(4).fill(m ? 0.5 : 1)); }
  for (const [p, q, n] of [[[-hw, D - hd], [hw, D - hd], [0, 1]], [[-hw, D + hd], [hw, D + hd], [0, -1]], [[-hw, D - hd], [-hw, D + hd], [1, 0]], [[hw, D - hd], [hw, D + hd], [-1, 0]]]) b.quad(T, PART.bracket, sp.p(...p, top - dip), sp.p(...q, top - dip), sp.p(...q, top), sp.p(...p, top), N(...n, 0), [[0.7, 0.1], [0.9, 0.1], [0.9, 0.14], [0.7, 0.14]], [], [0.4, 0.4, 0.8, 0.8]);
}

// ---- entrance numbers: each stroke is a cut with a V-shaped floor, drawn just in front of the stone.
// The two sides of the cut are lit as if they sloped inwards, so sunlight picks them out like real carving.
// The strokes of a Roman number of height H: [x0, y0, x1, y1, thickness, flared ends]. Also used for the painted numbers inside.
export function numberStrokes(value, H, t = 0.17 * H, gap = 0.29 * H) {
  const strokes = [], W = { I: 0, V: 0.62, X: 0.6, L: 0.46 }; let x = 0;
  for (const ch of roman(value)) {
    const w = W[ch] * H, S = (x0, h0, x1, h1, a = t, z = [1, 1]) => strokes.push([x + x0, h0 * H, x + x1, h1 * H, a, z]);
    if (ch === 'I') S(0, 0, 0, 1); if (ch === 'V') { S(0, 1, w / 2, 0, t, [1, 0]); S(w, 1, w / 2, 0, t * 0.7, [1, 0]); } if (ch === 'X') { S(0, 1, w, 0); S(w, 1, 0, 0, t * 0.7); } if (ch === 'L') { S(0, 1, 0, 0); S(0, 0.055, w, 0.055, t * 0.75, [0, 1]); }
    x += w + t + gap;
  }
  return { strokes, width: x - t - gap };
}
function number(b, k) {
  const H = ORDER.numberHeight, c = CENTRE[k], sp = onWall(c), d = -0.003, { strokes, width } = numberStrokes(entranceNumber(k), H);
  const o = archOf(k, 0), y0 = (o.y + o.h + ORDER.ring + L1 + F.storeys[0] - ORDER.entablature[0]) / 2 - H / 2 + 0.01;
  const mid = width / 2, P = (px, py) => sp.p(-(px - mid), d, y0 + py), uv = [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]; // seen from outside, right is towards smaller phi
  for (const [ax, ay, bx, by, w, serif] of strokes) {
    const l = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / l, ty = (by - ay) / l, nx = -ty, ny = tx, h = w / 2, tilt = 0.72, c1 = Math.sqrt(1 - tilt * tilt);
    // outline from end to end: the ends flare a little into serifs
    const st = [[0, serif[0] ? h * 1.75 : h], [0.045, h * 1.04], [l / 2, h * 0.94], [l - 0.045, h * 1.04], [l, serif[1] ? h * 1.75 : h]];
    for (const sd of [-1, 1]) { const N = sp.n(sd * nx * tilt, -c1, -sd * ny * tilt, 0); for (let i = 0; i + 1 < st.length; i++) { const Q = (q, e) => P(ax + tx * q[0] + sd * nx * q[1] * e, ay + ty * q[0] + sd * ny * q[1] * e); b.quad('numeral', PART.numeral, Q(st[i], 0), Q(st[i + 1], 0), Q(st[i + 1], 1), Q(st[i], 1), outward(c), uv, [N, N, N, N], [0.45, 0.45, 0.95, 0.95]); } }
  }
}

// ---- north entrance: a porch of paired columns that carries the main entablature forward, with a base above it
export const PORCH = { k: 40, d: -3.4, x: [3.0, 4.5], r: 0.4, ped: 0.95 };                      // S
function porch(b, P) {
  const { k, d, x: xs, r, ped } = PORCH, c = CENTRE[k], sp = onWall(c), M = 'marble', part = PART.porch, yA = L2 - ORDER.entablature[0], hw = xs[1] + 0.42, f = 0.36;
  const box = (x0, x1, d0, d1) => [[x0, d1], [x0, d0], [x1, d0], [x1, d1]];
  // one long pedestal for each pair of columns
  for (const s of [-1, 1]) {
    const a = Math.min(s * (xs[0] - 0.62), s * (xs[1] + 0.62)), e = Math.max(s * (xs[0] - 0.62), s * (xs[1] + 0.62)), path = [[(a + e) / 2, d + 0.6], [a, d + 0.6], [a, d - 0.6], [e, d - 0.6], [e, d + 0.6], [(a + e) / 2, d + 0.6]];
    run(b, M, part, sp, path, profile([[0.09, 0], [0.09, 0.14], ...reversa(0.085, 0.15, 0, 0.26), [0, ped - 0.2], ...reversa(0.01, ped - 0.2, 0.07, ped - 0.1), [0.09, ped - 0.1], [0.09, ped], [-0.3, ped]]), { y: BASE, seg: 1.4 });
    b.quad(M, part, sp.p(a, d - 0.6, BASE + ped), sp.p(e, d - 0.6, BASE + ped), sp.p(e, d + 0.6, BASE + ped), sp.p(a, d + 0.6, BASE + ped), [0, 1, 0], [[0.1, 0.1], [2.3, 0.1], [2.3, 1.1], [0.1, 1.1]]);
    for (const x of xs) turn(b, 'marbleColour', part, sp, [s * x, d], profile([[r, 0.4], [r * 0.97, 2.6], [r * 0.93, 4.6], [r * 0.86, yA - BASE - ped - 0.96]]), { y: BASE + ped, seg: 28, v0: 0, v1: 6.2, u0: s * x });
  }
  // the entablature runs out from the wall, across the front and back
  const path = [[-hw + f, -0.4], [-hw + f, d + 0.36 - 2 * f + 0.02], [hw - f, d + 0.36 - 2 * f + 0.02], [hw - f, -0.4]], shift = (l) => l.map(([o, y]) => [Math.max(-0.3, o - FACE[0] + f), y]);
  const parts = entablature(0).map(shift), occ = parts.flat(); for (const [i, p] of parts.entries()) run(b, M, part, sp, path, profile(p, { occ, ease: 0.012 }), { y: yA, seg: 2.2, u0: i * 1.1, v0: i * 1.2 + 0.03, v1: i * 1.2 + 1.16 });
  // its back beam and flat ceiling
  const db = d + 0.36; run(b, M, part, sp, [[hw - 2 * f, -0.5], [hw - 2 * f, db], [-hw + 2 * f, db], [-hw + 2 * f, -0.5]], profile([[0, 0], [0, 0.3], [0.03, 0.3], [0.03, 0.62], [0.09, 0.64], [0.09, 0.7]]), { y: yA, seg: 2.2 });
  b.ringBox(M, part, c, d + 0.3, -0.45, yA + 0.7, yA + 0.8, hw - 2 * f + 0.05);
  b.sweep(M, part, [[d - 0.5, L2 - 0.002], [-0.9, L2 - 0.002]], c - (hw + 0.4) / radius(c, d), c + (hw + 0.4) / radius(c, d), 6, 1);
  // base for the chariot
  const q = 2.5, bp = [[-q, -1.25], [-q, d + 0.1], [q, d + 0.1], [q, -1.25], [-q, -1.25]];
  run(b, M, part, sp, bp, profile([[0.12, 0], [0.12, 0.16], ...reversa(0.115, 0.17, 0, 0.32), [0, 0.98], ...reversa(0.01, 0.98, 0.1, 1.1), [0.14, 1.1], [0.14, 1.22], [-0.3, 1.24]]), { y: L2, seg: 2.2 });
  b.quad(M, part, sp.p(-q, d + 0.1, L2 + 1.239), sp.p(q, d + 0.1, L2 + 1.239), sp.p(q, -1.25, L2 + 1.239), sp.p(-q, -1.25, L2 + 1.239), [0, 1, 0], [[0, 0], [5, 0], [5, 2], [0, 2]]);
  b.ringBox('paving', part, c, d - 1.4, -1.0, 0, BASE, 5.8); b.ringBox('paving', part, c, d - 1.8, -1.0, 0, BASE / 2, 6.2);
}
