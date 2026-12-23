// Roman town houses (insulae): shops with lofts at street level, flats above. After the brick streets of Ostia, which are a
// generation later, and Pompeii and Herculaneum, a little earlier. Every single house is a guess; the kinds of parts are not:
// limewashed or painted plaster over brick and rubble, brick arches over the openings, balconies on beams, shutters, awnings.
import { Kit, M } from './kit.js';
import { TYPES, random } from './plan.js';

export const GROUND = 4.4, FLOOR = 3.15; // S
const lerp = (a, b, t) => a + (b - a) * t;
const SHUT = [M.shutter, M.shutter2, M.shutter3];

// Sides of a box: origin, along, outwards, length. Order: front, right, back, left.
const sides = (x0, x1, z0, z1) => [
  [[x0, 0, z1], [1, 0, 0], [0, 0, 1], x1 - x0], [[x1, 0, z1], [0, 0, -1], [1, 0, 0], z1 - z0],
  [[x1, 0, z0], [-1, 0, 0], [0, 0, -1], x1 - x0], [[x0, 0, z0], [0, 0, 1], [-1, 0, 0], z1 - z0]];

// Ring of bricks set on edge round an arch
function voussoirs(k, P, n, cx, cy, r, thick, a0, a1, seg, m = M.brickArch) {
  for (let i = 0; i < seg; i++) { const a = lerp(a0, a1, i / seg), b = lerp(a0, a1, (i + 1) / seg), V = (w, q) => P(cx + q * Math.cos(w), cy + q * Math.sin(w), 0.018); k.quad(m, V(a, r), V(b, r), V(b, r + thick), V(a, r + thick), n, [[0, a * r], [0, b * r], [thick, b * r], [thick, a * r]]); }
}

// One block of a house. b: { x0, x1, z0, z1, f, blind: height below which each side touches a neighbour, balcony, loggia, arch, front }
function volume(k, T, b, rnd, near, t) {
  if (near === null) { // plain walls for houses beyond the first streets; the shader paints the openings
    const H = GROUND + b.f * FLOOR; sides(b.x0, b.x1, b.z0, b.z1).forEach(([o, u, n, L], side) => { if ((b.blind?.[side] ?? -9) > H - 0.5) return; k.wall(T.wall === 'plaster' ? M.painted : M.paintedBrick, o, u, n, L, -6, GROUND, []); k.wall(T.wall === 'brick' ? M.paintedBrick : M.painted, o, u, n, L, GROUND, H, []); }); if (b.balcony) { const y = GROUND + (b.balcony - 1) * FLOOR; k.box(M.wood, b.x0 + 0.3, b.x1 - 0.3, y, y + 0.95, b.z1, b.z1 + 1.1, 'z', 0.75); } return roofing(k, T, b, H, false, rnd);
  }
  const H = GROUND + b.f * FLOOR, mixed = T.wall === 'mixed', UP = T.wall === 'brick' ? M.brick : M.wall, DOWN = T.wall === 'plaster' ? M.wall : M.brick, W = (y) => (y < GROUND - 0.01 ? DOWN : UP), shut = SHUT[(t + (b.x0 > 0 ? 1 : 0)) % 3], eave = T.flat ? 0 : 0.5;
  sides(b.x0, b.x1, b.z0, b.z1).forEach(([o, u, n, L], side) => {
    const at = (x, y, q) => [o[0] + u[0] * x + n[0] * q, y, o[2] + u[2] * x + n[2] * q], holes = [], blind = b.blind?.[side] ?? -9, front = side === 0, bays = Math.max(1, Math.round(L / (front ? 3.5 : 3.3))), step = L / bays;
    if (blind > H - 0.5) return;
    const bar = (m, x0, x1, y0, y1, q0, q1, s = 1, skip = '') => { const a = at(x0, 0, q0), c = at(x1, 0, q1); k.box(m, Math.min(a[0], c[0]), Math.max(a[0], c[0]), y0, y1, Math.min(a[2], c[2]), Math.max(a[2], c[2]), skip, s); };
    const flat = (m, x0, y0, x1, y1, q, s = 1) => k.quad(m, at(x0, y0, q), at(x1, y0, q), at(x1, y1, q), at(x0, y1, q), n, m === M.wood || SHUT.includes(m) ? [[y0, x0], [y0, x1], [y1, x1], [y1, x0]] : undefined, [s, s, s, s]);
    const open = (h, depth, back, floor = true) => { holes.push(h); k.hole(W(h[1]), o, u, n, h, depth, back, floor); };
    // a window: opening, sill, wooden lintel, shutters in some state of use
    const window = (x, y, ww, hh, kind) => {
      const h = [x - ww / 2, y, x + ww / 2, y + hh], mid = x; open(h, 0.32, M.dark, near);
      if (!near) { if (kind === 1) { flat(shut, h[0] - ww * 0.48, y, h[0] - 0.02, h[3], 0.05); flat(shut, h[2] + 0.02, y, h[2] + ww * 0.48, h[3], 0.05); } else if (kind > 1) flat(shut, h[0], y, kind === 2 ? mid : h[2], h[3], -0.16, 0.8); flat(M.sill, h[0] - 0.1, y - 0.13, h[2] + 0.1, y, 0.03); return; }
      bar(M.sill, h[0] - 0.12, h[2] + 0.12, y - 0.11, y, -0.02, 0.09, 1, side % 2 ? (side === 1 ? 'x' : 'X') : side ? 'Z' : 'z'); if (UP !== M.brick || kind !== 1) bar(M.wood, h[0] - 0.14, h[2] + 0.14, h[3], h[3] + 0.13, -0.02, 0.02, 0.85);
      const e = 0.06; flat(M.wood, h[0], y, h[0] + e, h[3], -0.14, 0.7); flat(M.wood, h[2] - e, y, h[2], h[3], -0.14, 0.7);
      if (kind === 0) { if (rnd() < 0.55) for (let j = 1; j < 4; j++) flat(M.wood, h[0] + (ww * j) / 4 - 0.02, y, h[0] + (ww * j) / 4 + 0.02, h[3], -0.15, 0.8); return; }
      const leaf = (hinge, angle) => { // a shutter turned open round its hinge, two faces with a dark edge
        const l = ww / 2 - 0.01, p = hinge < 0 ? h[0] : h[2], e2 = hinge < 0 ? p + Math.cos(angle) * l : p - Math.cos(angle) * l, q = Math.sin(angle) * l, A = at(p, 0, 0.03), B = at(e2, 0, 0.03 + q), nn = [B[2] - A[2], 0, A[0] - B[0]];
        for (const s of [-1, 1]) k.quad(shut, [A[0], y + 0.02, A[2]], [B[0], y + 0.02, B[2]], [B[0], h[3] - 0.02, B[2]], [A[0], h[3] - 0.02, A[2]], nn.map((v) => v * s), [[y, 0], [y, l], [h[3], l], [h[3], 0]]);
        for (const f of [0.2, 0.78]) { const yy = lerp(y, h[3], f), w = s2(0.012); for (const s of [1]) k.quad(shut, off(A, w, s, yy - 0.05), off(B, w, s, yy - 0.05), off(B, w, s, yy + 0.05), off(A, w, s, yy + 0.05), nn.map((v) => v * s), [[0, 0], [l, 0], [l, 0.1], [0, 0.1]], [0.8, 0.8, 0.9, 0.9]); }
        function s2(v) { return v / Math.hypot(nn[0], nn[2]); } function off(v, w, s, yy) { return [v[0] + nn[0] * w * s, yy, v[2] + nn[2] * w * s]; }
      };
      const wide = () => 2.15 + rnd() * 0.85;
      if (kind === 1) { leaf(-1, wide()); leaf(1, wide()); } else if (kind === 2) { flat(shut, h[0] + e, y + 0.02, mid, h[3] - 0.02, -0.12, 0.9); leaf(1, wide()); } else flat(shut, h[0] + e, y + 0.02, h[2] - e, h[3] - 0.02, -0.12, 0.9);
      if (rnd() < 0.16) pots(k, at, x, y, 0.02, rnd, 2);
    };
    const kind = () => { const r = rnd(); return r < 0.4 ? 1 : r < 0.6 ? 2 : r < 0.78 ? 3 : 0; };

    if (front && !b.noShops) for (let i = 0; i < bays; i++) shop(i);
    else if (blind < 1) for (let i = 0; i < bays; i++) if (near && !(side === 1 && i === 0) && !(side === 3 && i === bays - 1) && rnd() < 0.62) shop(i); else if (rnd() < 0.5) window((i + 0.5) * step + (rnd() - 0.5) * 0.5, 2.3 + rnd() * 0.5, 0.55, 0.6, 0);
    function shop(i) {
      const c = (i + 0.5) * step + (rnd() - 0.5) * 0.2, door = front ? i === t % bays : rnd() < 0.3, arch = b.arch && !door, ww = door ? 1.25 : Math.min(2.75, step - 0.7) * (0.86 + rnd() * 0.14), hh = door ? 2.45 : arch ? 3.6 : 2.65 + rnd() * 0.25, h = [c - ww / 2, 0.02, c + ww / 2, hh];
      open(h, door ? 0.4 : near ? (front ? 2.8 : 1.6) : 0.9, door ? M.shutter2 : near ? M.dim : M.dark, true); const P = (x, y, q) => at(x, y, q);
      if (arch) { k.archHead(W(1), o, u, n, h[0], h[2], h[3], near ? 0.5 : 0.3, near ? 9 : 5); voussoirs(k, P, n, c, hh - ww / 2, ww / 2, 0.44, 0, Math.PI, near ? 9 : 5); }
      else { bar(M.wood, h[0] - 0.25, h[2] + 0.25, hh, hh + 0.2, -0.3, 0.03, 0.85); if (DOWN === M.brick || rnd() < 0.3) { const r = ww * 0.95, y = hh + 0.2 - Math.sqrt(r * r - (ww * 0.56) ** 2) + 0.05, a = Math.acos((ww * 0.56) / r); voussoirs(k, P, n, c, y, r, 0.42, a, Math.PI - a, near ? 6 : 3); } }
      if (!near) { if (!door && !arch) { flat(M.dark, c - 0.42, 3.4, c + 0.42, 3.95, 0.01); if (rnd() < 0.4) flat([M.cloth, M.clothRed, M.cloth2][i % 3], h[0], hh - 0.5, h[2], hh, 0.4, 0.8); } return; }
      if (door) { bar(M.sill, h[0] - 0.2, h[2] + 0.2, 0.02, 0.18, -0.2, 0.3); for (const s of [0.25, 0.75]) for (const y of [0.35, 1.35]) bar(M.shutter2, h[0] + ww * s - 0.2, h[0] + ww * s + 0.2, y, y + 0.8, -0.4, -0.36, 0.75); return; }
      bar(M.sill, h[0], h[2], 0.02, 0.14, -0.4, 0.05); const r = rnd();
      if (r < 0.4) { // masonry counter with a slab, jars let into it, and food on it
        bar(M.counter, h[0], h[2] - 0.95, 0.02, 0.96, -0.75, -0.18, 0.85); bar(M.marble, h[0], h[2] - 0.92, 0.96, 1.03, -0.8, -0.14); for (let j = 0; j < 4; j++) { const p = at(h[0] + 0.22 + j * 0.36, 0, -0.3 - (j % 2) * 0.22), jar = j % 2; k.lathe(jar ? M.clay : [M.ochre, M.green, M.clothRed, M.cloth][Math.floor(rnd() * 4)], p[0], 1.03, p[2], jar ? [[0.07, 0], [0.13, 0.12], [0.12, 0.24], [0.06, 0.3], [0.08, 0.34]] : [[0.16, 0], [0.15, 0.05], [0.08, 0.12], [0, 0.14]], 7); }
        for (let j = 0; j < 5; j++) { const p = at(h[0] + 0.3 + j * 0.42, 0, -0.25); k.lathe([M.clothRed, M.wood, M.green][j % 3], p[0], hh - 0.62 - (j % 2) * 0.1, p[2], [[0.01, 0], [0.07, 0.08], [0.06, 0.25], [0.01, 0.4], [0.01, 0.62]], 5, 0.8); } // hung from the lintel
      } else if (r < 0.62) for (let j = 0; j < 8; j++) { const x = h[0] + (j * ww * 0.7) / 8; bar(shut, x, x + (ww * 0.7) / 8 - 0.012, 0.13, hh, -0.34 + (j % 2) * 0.012, -0.3, 0.88 + (j % 3) * 0.05); } // boards of a half closed shop
      if (r > 0.34) goods(k, at, h[0] - 0.05 + rnd() * 0.4, 0.42, rnd);
      if (rnd() < 0.42 && !arch) awning(k, at, h[0] - 0.12, h[2] + 0.12, hh + 0.12, 1.25 + rnd() * 0.35, [M.cloth, M.clothRed, M.cloth2, M.clothBlue][Math.floor(rnd() * 4)], n, rnd);
      if (!arch && !(front && b.balcony === 1)) window(c + (rnd() - 0.5) * 0.3, 3.32, 0.8, 0.5, 0);
    }
    for (let f = 0; f < b.f; f++) {
      const y0 = GROUND + f * FLOOR; if (y0 + 0.6 < blind) continue; const y = y0 + 0.92 + (rnd() - 0.5) * 0.14;
      if (front && b.loggia && f === b.f - 1) { const m = bays * 2; for (let i = 0; i < m; i++) { const c = ((i + 0.5) * L) / m, ww = L / m - 0.4, h = [c - ww / 2, y0 + 0.9, c + ww / 2, y0 + 2.65]; open(h, near ? 1.6 : 0.8, M.dim); k.archHead(W(9), o, u, n, h[0], h[2], h[3], 0.4, near ? 7 : 4); if (near) voussoirs(k, at, n, c, h[3] - ww / 2, ww / 2, 0.24, 0, Math.PI, 7); } continue; }
      for (let i = 0; i < bays; i++) {
        if (rnd() < [0.08, 0.2, 0.36, 0.2][side]) continue; const onBalcony = front && b.balcony === f + 1 && i % 2 === 0, small = !onBalcony && rnd() < (front ? 0.16 : 0.38), ww = onBalcony ? 0.95 : small ? 0.55 + rnd() * 0.15 : 0.84 + rnd() * 0.2, hh = onBalcony ? 2.15 : small ? 0.7 : 1.25 + rnd() * 0.2, x = (i + 0.5) * step + (rnd() - 0.5) * (front ? 0.3 : 0.9);
        if (x - ww < 0.25 || x + ww > L - 0.25) continue; window(x, onBalcony ? y0 + 0.1 : small ? y + 0.35 : y, ww, hh, small ? (rnd() < 0.45 ? 3 : 0) : onBalcony && near ? [2, 0, 1][Math.floor(rnd() * 3)] : kind());
        if (near && !onBalcony && UP === M.brick) voussoirs(k, at, n, x, (small ? y + 0.35 : y) + hh - ww * 0.55, ww * 0.78, 0.3, 0.9, Math.PI - 0.9, 4);
      }
    }
    // the wall itself, darker under the eaves and under a balcony, damp at the foot
    const by = front && b.balcony ? GROUND + (b.balcony - 1) * FLOOR : -9, top = H + (T.flat ? 0 : 0.02), shade = (v) => (v < 0.02 ? 0.72 : v < 0.5 ? 0.86 : v > H - eave - 0.02 && !T.flat ? 0.6 : v > by - 1 && v < by + 0.05 ? 0.66 : 1), cuts = [0, 0.7, H - eave - 0.03, H - 1.4, by - 1.4, by - 0.9, by + 0.04, by + 0.07], from = -7;
    if (from < GROUND) k.wall(DOWN, o, u, n, L, from, GROUND, holes, shade, cuts); k.wall(UP, o, u, n, L, Math.max(GROUND, from), top, holes, shade, cuts);
    if ((front || mixed) && blind < GROUND) { if (UP === M.brick) { bar(M.brick, 0, L, GROUND - 0.05, GROUND + 0.02, 0, 0.05, 1); bar(M.brick, 0, L, GROUND + 0.02, GROUND + 0.09, 0, 0.09, 1); } else bar(M.sill, 0, L, GROUND - 0.1, GROUND + 0.05, 0, 0.06, 0.95); }
    if (front && b.balcony) balcony(k, at, n, L, GROUND + (b.balcony - 1) * FLOOR + 0.02, b.balcony <= b.f && t % 2 === 1, rnd, near);
  });
  if (near) { const e = 0.36, f = b.loggia ? 1.7 : e, m = M.dark; if (b.x1 - b.x0 > 2 && !T.court) { k.box(m, b.x0 + e, b.x1 - e, GROUND - 0.1, H - (T.flat ? 1 : 0.1), b.z0 + e, b.z1 - f, 'y'); k.box(m, b.x0 + 1.75, b.x1 - 1.75, -1, GROUND - 0.1, b.z0 + 1.75, b.z1 - 2.95, 'y'); } } // dark inside, so that no light shows through the seams
  roofing(k, T, b, H, near, rnd);
}

function balcony(k, at, n, L, y, roofed, rnd, near) {
  const q = 1.12, m = M.wood, a0 = 0.35, a1 = L - 0.35, bar = (x0, x1, y0, y1, q0, q1, s = 1, skip = '') => { const a = at(x0, 0, q0), c = at(x1, 0, q1); k.box(m, Math.min(a[0], c[0]), Math.max(a[0], c[0]), y0, y1, Math.min(a[2], c[2]), Math.max(a[2], c[2]), skip, s); };
  bar(a0, a1, y, y + 0.08, 0, q, 0.95); if (!near) { bar(a0, a1, y + 0.9, y + 1, q - 0.08, q); for (let x = a0; x < a1; x += 0.9) bar(x, x + 0.06, y, y + 0.95, q - 0.07, q - 0.01, 0.9, 'yYz'); return; }
  const N = Math.round((a1 - a0) / 1.45); for (let i = 0; i <= N; i++) { const x = lerp(a0 + 0.08, a1 - 0.08, i / N); bar(x - 0.07, x + 0.07, y - 0.17, y, -0.05, q - 0.05, 0.75); bar(x - 0.04, x + 0.04, y + 0.08, y + 1, q - 0.1, q - 0.02); }
  bar(a0, a1, y + 0.95, y + 1.02, q - 0.11, q + 0.01); bar(a0, a1, y + 0.22, y + 0.27, q - 0.09, q - 0.03); const lattice = rnd() < 0.5; // crossed laths or upright bars
  if (lattice) for (let x = a0 + 0.05; x < a1 - 0.7; x += 0.36) for (const s of [0, 1]) { const A = at(x + (s ? 0.68 : 0), y + 0.27, q - 0.055), B = at(x + (s ? 0 : 0.68), y + 0.95, q - 0.055), d = 0.028; k.quad(m, [A[0], A[1] - d, A[2]], [B[0], B[1] - d, B[2]], [B[0], B[1] + d, B[2]], [A[0], A[1] + d, A[2]], n, [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], [0.9, 0.9, 0.9, 0.9]); }
  else for (let x = a0; x < a1; x += 0.19) bar(x, x + 0.034, y + 0.08, y + 0.95, q - 0.075, q - 0.045, 1, 'yYz');
  if (roofed) { const y2 = y + 2.7, r = q + 0.28, len = Math.hypot(r, 0.42), A = at(0.15, y2, r), B = at(L - 0.15, y2, r), C = at(L - 0.15, y2 + 0.42, 0.02), D = at(0.15, y2 + 0.42, 0.02); k.slope(M.roof, A, B, [(-n[0] * r) / len, 0.42 / len, (-n[2] * r) / len], len, 0, 0, 1); k.quad(m, ...[A, B, C, D].map((p) => [p[0], p[1] - 0.05, p[2]]), [0, -1, 0], undefined, [0.55, 0.55, 0.4, 0.4]); for (let i = 0; i <= N; i += 2) { const x = lerp(a0 + 0.08, a1 - 0.08, i / N); bar(x - 0.05, x + 0.05, y + 1, y2 + 0.06, q - 0.1, q); } bar(a0, a1, y2 - 0.03, y2 + 0.08, q - 0.11, q + 0.01, 0.8); }
  const w = rnd(); if (w < 0.55) { // washing over the rail, or on a line
    let x = a0 + 0.5 + rnd() * 2; for (let j = 0; j < 3 && x < a1 - 1.3; j++) { const l = 0.6 + rnd() * 0.7, h = 0.55 + rnd() * 0.35; cloth(k, at, x, x + l, y + 1.04, h, q + 0.03, [M.linen, M.cloth, M.clothRed, M.linen, M.clothBlue][Math.floor(rnd() * 5)], n, rnd); x += l + 0.25 + rnd() * 1.4; } }
  for (let j = 0; j < 2; j++) pots(k, at, lerp(a0 + 0.6, a1 - 0.6, rnd()), y + 0.08, q - 0.3, rnd, 2);
}
function cloth(k, at, x0, x1, y, h, q, m, n, rnd) { // hanging, with a few folds
  const N = 7, f = rnd() * 6; for (let i = 0; i < N; i++) { const a = lerp(x0, x1, i / N), b = lerp(x0, x1, (i + 1) / N), w = (v, l) => 0.035 * Math.sin(v * 11 + f) * l, s0 = 0.86 + 0.14 * Math.cos(a * 11 + f), s1 = 0.86 + 0.14 * Math.cos(b * 11 + f), low = y - h - 0.03 * Math.sin(i * 1.3 + f); for (const s of [1, -1]) k.quad(m, at(a, low, q + w(a, 1)), at(b, low, q + w(b, 1)), at(b, y, q + w(b, 0.2)), at(a, y, q + w(a, 0.2)), n.map((v) => v * s), undefined, [s0, s1, s1, s0]); }
}
function awning(k, at, x0, x1, y, out, m, n, rnd) {
  const N = 6, R = 3, dip = 0.06 + rnd() * 0.07, P = (i, j) => { const a = i / N, b = j / R; return at(lerp(x0, x1, a), y - 0.6 * b - dip * Math.sin(b * Math.PI) - dip * 0.8 * Math.sin(a * Math.PI) * b, 0.03 + out * b); };
  for (let i = 0; i < N; i++) { for (let j = 0; j < R; j++) for (const s of [1, -1]) k.quad(m, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), [0, s, 0], undefined, s > 0 ? [1, 1, 1, 1] : [0.7, 0.7, 0.85, 0.85]); const a = P(i, R), b = P(i + 1, R), d = 0.16 + 0.03 * Math.sin(i * 2.3); for (const s of [1, -1]) k.quad(m, [a[0], a[1] - d, a[2]], [b[0], b[1] - d, b[2]], b, a, n.map((v) => v * s), undefined, [0.9, 0.9, 1, 1]); }
  for (const x of [x0 + 0.04, x1 - 0.04]) { const p = at(x, 0, out - 0.02); k.box(M.wood, p[0] - 0.03, p[0] + 0.03, 0, y - 0.62, p[2] - 0.03, p[2] + 0.03, 'yY'); }
}
function pots(k, at, x, y, q, rnd, n) { for (let i = 0; i < n; i++) { const p = at(x + i * 0.3, y, q), h = 0.18 + rnd() * 0.12; k.lathe(M.clay, p[0], p[1], p[2], [[0.07, 0], [0.12, h * 0.8], [0.13, h], [0.09, h]], 7); for (let j = 0; j < 3; j++) { const a = rnd() * 3.14, c = Math.cos(a) * 0.17, s = Math.sin(a) * 0.17, t = h + 0.22 + rnd() * 0.14; for (const e of [1, -1]) k.quad(M.plant, [p[0] - c, p[1] + h - 0.02, p[2] - s], [p[0] + c, p[1] + h - 0.02, p[2] + s], [p[0] + c * 0.6, p[1] + t, p[2] + s * 0.6], [p[0] - c * 0.7, p[1] + t - 0.05, p[2] - s * 0.7], [s * e, 0.3, -c * e], undefined, [0.7, 0.8, 1, 1]); } } }
// Fruit, bread or beans in a basket: a low mound with separate pieces on top
export function heap(k, x, y, z, r, rnd) { const m = [M.fruit, M.fig, M.leaf, M.grain, M.clay][Math.floor(rnd() * 5)], big = 0.034 + rnd() * 0.022; k.lathe(m, x, y, z, [[r, 0], [r * 0.6, 0.05], [0, 0.07]], 7, 0.6); for (let i = 0; i < 11; i++) { const a = i * 2.4, q = r * 0.86 * Math.sqrt((i + 0.4) / 11), h = y + 0.075 * (1 - (q / r) ** 2) + 0.012, s = big * (0.8 + rnd() * 0.4); k.lathe(m, x + Math.cos(a) * q, h - s * 0.5, z + Math.sin(a) * q, [[0, -s * 0.2], [s, s * 0.5], [s * 0.7, s * 1.25], [0, s * 1.5]], 5, 0.8 + rnd() * 0.2); } }
export function goods(k, at, x, q, rnd) { // jars, baskets, sacks and a stool before a shop
  const r = rnd(); if (r < 0.35) for (let j = 0; j < 4; j++) { const p = at(x + (j % 3) * 0.36, 0, q + Math.floor(j / 3) * 0.3 + rnd() * 0.05); k.lathe(M.clay, p[0], 0, p[2], [[0.03, 0], [0.09, 0.18], [0.15, 0.42], [0.16, 0.6], [0.07, 0.76], [0.055, 0.92], [0.08, 0.96], [0.05, 0.96]], 8, 0.92); }
  else if (r < 0.7) for (let j = 0; j < 3; j++) { const p = at(x + j * 0.48, 0, q), h = 0.24 + rnd() * 0.18; k.lathe(M.basket, p[0], 0, p[2], [[0.16, 0], [0.21, h], [0.19, h]], 9); heap(k, p[0], h - 0.04, p[2], 0.17, rnd); }
  else { for (let j = 0; j < 3; j++) { const p = at(x + j * 0.42, 0, q + (j % 2) * 0.12), h = 0.5 + rnd() * 0.15; k.lathe(M.cloth, p[0], 0, p[2], [[0.18, 0], [0.22, 0.14], [0.19, h * 0.8], [0.07, h], [0.1, h + 0.08]], 8, 0.95); } }
}

function roofing(k, T, b, H, near, rnd) {
  if (T.court) return;
  const x = (b.x0 + b.x1) / 2, w = b.x1 - b.x0, d = b.z1 - b.z0, W = T.wall === 'brick' ? M.brick : M.wall;
  if (T.flat) { // terrace with a parapet, a small room for the stair, a trellis
    const p = 0.28, X = w / 2, z = d / 2; k.quad(M.terrace, [-X, H - 0.9, -z], [X, H - 0.9, -z], [X, H - 0.9, z], [-X, H - 0.9, z], [0, 1, 0]); k.box(W, -X, X, H - 0.92, H + 0.02, z - p, z, 'yZ'); k.box(W, -X, X, H - 0.92, H + 0.02, -z, -z + p, 'yz'); k.box(W, -X, -X + p, H - 0.92, H + 0.02, -z, z, 'yx'); k.box(W, X - p, X, H - 0.92, H + 0.02, -z, z, 'yX');
    k.box(M.wall, -X + p, -X + 5, H - 0.9, H + 1.9, -z + p, -z + 4.6, 'yY'); k.roof(M.roof, -X + p, -X + 5, -z + p, -z + 4.6, H + 1.9, { relief: near ? 1 : 0, edge: true, gable: M.wall, over: 0.3 }); k.quad(M.dark, [-X + 5.01, H - 0.9, -1.4], [-X + 5.01, H - 0.9, -2.3], [-X + 5.01, H + 1, -2.3], [-X + 5.01, H + 1, -1.4], [1, 0, 0]);
    if (near) { for (const q of [[2, 2], [5.6, 2], [2, 5.4], [5.6, 5.4]]) k.box(M.wood, q[0] - 0.05, q[0] + 0.05, H - 0.9, H + 1.5, q[1] - 3.05, q[1] - 2.95, 'yY'); for (let i = 0; i < 9; i++) k.box(M.wood, 1.7, 5.9, H + 1.5, H + 1.57, -1.05 + i * 0.44, -0.98 + i * 0.44); const at = (a, y, q) => [a, y, q]; for (let i = 0; i < 6; i++) pots(k, at, -2 + i * 1.3, H - 0.9, z - 0.7, rnd, 2); cloth(k, at, -1.5, 0.1, H + 0.75, 0.9, 1.2, M.linen, [0, 0, 1], rnd); cloth(k, at, 0.3, 1.5, H + 0.75, 0.7, 1.2, M.clothRed, [0, 0, 1], rnd); k.box(M.wood, -1.8, 2, H + 0.75, H + 0.765, 1.193, 1.207); for (const q of [-1.8, 2]) k.box(M.wood, q - 0.03, q + 0.03, H - 0.9, H + 0.8, 1.17, 1.23, 'y'); }
    return;
  }
  k.t[2] = x; k.t[4] = (b.z0 + b.z1) / 2; // the kit is not turned while a house is made
  k.sag = near || (near === false && w > 14) ? (p) => -(0.05 + 0.007 * w) * Math.max(0, Math.cos((p[0] / (w + 2)) * Math.PI)) * Math.max(0, Math.cos((p[2] / (d + 2)) * Math.PI)) + 0.028 * Math.sin(p[0] * 0.83 + b.f) * Math.cos(p[2] * 0.71 + w) : null;
  k.roof(M.roof, -w / 2, w / 2, -d / 2, d / 2, H, { relief: near ? 1 : 0, rafters: near, edge: true, gable: W, hip: !!b.hip, pitch: b.pitch ?? 0.36, axis: b.axis }); k.sag = null; k.t[2] = k.t[4] = 0;
}

function court(k, T, near, rnd) {
  const plain = near === null; // four wings round a light well
  const { w, d } = T, W = T.wall === 'brick' ? M.brick : M.wall, H = GROUND + T.f * FLOOR, g = Math.min(w, d) * 0.31, x = w / 2, z = d / 2, a = x - g, b = z - g, over = 0.45, pitch = 0.38, c = Math.cos(Math.atan(pitch)), s = Math.sin(Math.atan(pitch)), len = (g / 2 + over) / c, i = g / 2 + over, y = H - over * pitch + 0.12, L = (p, q, u, j) => k.slope(M.roof, p, q, u, len, j, j, near);
  k.sag = (p) => 0.05 * Math.sin(p[0] * 0.5) * Math.cos(p[2] * 0.6);
  L([-x - over, y, z + over], [x + over, y, z + over], [0, s, -c], i); L([x + over, y, -z - over], [-x - over, y, -z - over], [0, s, c], i); L([x + over, y, z + over], [x + over, y, -z - over], [-c, s, 0], i); L([-x - over, y, -z - over], [-x - over, y, z + over], [c, s, 0], i);
  const e = over, A = a - e, B = b - e; L([A, y, B], [-A, y, B], [0, s, c], -i); L([-A, y, -B], [A, y, -B], [0, s, -c], -i); L([A, y, -B], [A, y, B], [c, s, 0], -i); L([-A, y, B], [-A, y, -B], [-c, s, 0], -i); k.sag = null;
  for (const [p, u, n, l] of [[[-a, 0, b], [1, 0, 0], [0, 0, -1], 2 * a], [[-a, 0, -b], [1, 0, 0], [0, 0, 1], 2 * a], [[a, 0, -b], [0, 0, 1], [-1, 0, 0], 2 * b], [[-a, 0, -b], [0, 0, 1], [1, 0, 0], 2 * b]]) { const hs = []; for (let f = 0; f < (plain ? 0 : T.f); f++) for (let j = 0; j < Math.round(l / 2.6); j++) { const q = ((j + 0.5) * l) / Math.round(l / 2.6), h = [q - 0.5, 5.4 + f * 3.15, q + 0.5, 6.8 + f * 3.15]; hs.push(h); k.hole(W, p, u, n, h, 0.2, M.dark, false); } k.wall(W, p, u, n, l, 0, H, hs, (v) => 0.5 + (0.5 * v) / H); }
  k.quad(M.earth, [-a, 0.1, -b], [a, 0.1, -b], [a, 0.1, b], [-a, 0.1, b], [0, 1, 0], undefined, [0.4, 0.4, 0.4, 0.4]);
  for (const [p, q] of [[[-x + g / 2, z - g / 2], [x - g / 2, z - g / 2]], [[-x + g / 2, -z + g / 2], [x - g / 2, -z + g / 2]], [[x - g / 2, -z + g / 2], [x - g / 2, z - g / 2]], [[-x + g / 2, -z + g / 2], [-x + g / 2, z - g / 2]]]) k.ridge(M.roof, [p[0], y + i * pitch, p[1]], [q[0], y + i * pitch, q[1]]);
  const f = 0.13; for (const [p, q, n] of [[[-x - over, z + over], [x + over, z + over], [0, 0, 1]], [[x + over, -z - over], [-x - over, -z - over], [0, 0, -1]], [[x + over, z + over], [x + over, -z - over], [1, 0, 0]], [[-x - over, -z - over], [-x - over, z + over], [-1, 0, 0]]]) { const I = (r) => [r[0] - Math.sign(r[0]) * over, r[1] - Math.sign(r[1]) * over]; k.quad(M.roof, [p[0], y - f, p[1]], [q[0], y - f, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], n, undefined, [0.6, 0.6, 0.85, 0.85]); k.quad(M.wood, [p[0], y - f, p[1]], [q[0], y - f, q[1]], [I(q)[0], H, I(q)[1]], [I(p)[0], H, I(p)[1]], [0, -1, 0], undefined, [0.6, 0.6, 0.3, 0.3]); }
}

function house(t, near) {
  const T = TYPES[t], k = new Kit(), rnd = random(t * 31 + 7), X = T.w / 2, Z = T.d / 2, main = { x0: -X, x1: X, z0: -Z, z1: Z, f: T.f, balcony: T.balcony, loggia: T.loggia, arch: T.arch, hip: T.hip };
  if (T.court) { volume(k, T, main, rnd, near, t); court(k, T, near, rnd); return k; }
  if (!T.split) { volume(k, T, main, rnd, near, t); return k; }
  // two blocks of different height, the second a little further back
  const [at, f2, back] = T.split, c = -X + T.w * at, high = GROUND + Math.min(T.f, f2) * FLOOR, a = { ...main, x1: c, blind: [-9, f2 >= T.f ? 99 : high, -9, -9] }, b = { ...main, x0: c, z1: Z - back, f: f2, blind: [-9, -9, -9, 99], balcony: T.balcony && f2 >= T.balcony && T.balcony > 1 ? T.balcony : 0, loggia: false, hip: false, axis: 0, pitch: 0.3 };
  volume(k, T, a, rnd, near, t); volume(k, T, b, rnd, near, t + 1); return k;
}
export const closeHouse = (t) => house(t, true);
// The same houses for the middle distance: shallow openings, plain roofs.
export const middleHouse = (t) => house(t, false);
export const plainHouse = (t) => house(t, null);
// Blocks for the far quarters, one metre in each direction, scaled by the instance. The shader paints the windows.
export function farHouse(t) {
  const k = new Kit(), add = (x0, x1, z0, z1, h, o) => { sides(x0, x1, z0, z1).forEach(([o2, u, n, L]) => k.wall(M.wall, o2, u, n, L, -0.6, h)); k.t[2] = (x0 + x1) / 2; k.t[4] = (z0 + z1) / 2; k.roof(M.roof, -(x1 - x0) / 2, (x1 - x0) / 2, -(z1 - z0) / 2, (z1 - z0) / 2, h, { over: 0.03, pitch: 0.32, edge: false, gable: M.wall, ...o }); k.t[2] = k.t[4] = 0; };
  if (t === 0) { add(-0.5, 0.12, -0.5, 0.5, 1, { axis: 1 }); add(0.12, 0.5, -0.5, 0.3, 0.68, { axis: 0 }); } else if (t === 1) { add(-0.5, 0.5, -0.5, 0.0, 0.86, { axis: 0 }); add(-0.5, -0.05, 0, 0.5, 1, { axis: 1 }); } else if (t === 2) add(-0.5, 0.5, -0.5, 0.5, 1, { axis: 0 }); else { add(-0.5, 0.5, -0.3, 0.5, 0.8, { hip: true, axis: 0 }); add(-0.1, 0.25, -0.5, -0.1, 1, { axis: 1 }); }
  return k;
}
