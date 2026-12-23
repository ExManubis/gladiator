// Checks the model against the reference and walks the main routes. Run: npm run check
import { Vector3, Ray } from 'three';
import { build, RING_STAIRS, UNDER } from '../src/building.js';
import { collision } from '../src/mesh.js';
import { Player } from '../src/player.js';
import { point, radius, CENTRE, EDGE, locate, entranceNumber, STANDARD_BAY, ARENA } from '../src/plan.js';
import { LEVEL, D, MOUTH, BOX_Y, EXIT_LOW, EXIT_HIGH, THROUGH_LOW, THROUGH_HIGH, SENATOR_BAYS, seatFree, ZONES } from '../src/seating.js';
import { ARCH_LIFT } from '../src/facade.js';
import { FACADE, CAVEA, FLOOR, RING, L1, L2, L3, L4, PART, V_FLOOR, ARENA_Y, HYPO } from '../src/spec.js';
import { LIFT_BAYS, HY, has, isUp, isBack } from '../src/common.js';

const { main } = build(); const { bvh, part, names } = collision(main);
let bad = 0; const ok = (name, got, want, tol) => { const pass = Math.abs(got - want) <= tol; if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}: ${got.toFixed(2)} (want ${want} +-${tol})`); };

// measured on the finished triangles, not on the inputs
const range = (parts, axis) => { let lo = 1e9, hi = -1e9; for (const g of Object.values(main.groups)) for (let i = 0; i < g.part.length; i++) if (parts.includes(g.part[i])) { const v = g.pos[i * 3 + axis]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
const ray = (o, d, far = 400) => bvh.raycastFirst(new Ray(new Vector3(...o), new Vector3(...d)), 2, 0, far);
{ // outer wall: shoot at the plain wall of the top storey, clear of cornices
  const y = L4 + 4.7; const a = ray([-150, y, 0.0], [1, 0, 0]), b = ray([150, y, 0], [-1, 0, 0]), c = ray([0, y, -150], [0, 0, 1]), d = ray([0, y, 150], [0, 0, -1]);
  ok('outer long axis', b.point.x - a.point.x, 189.1, 0.05); ok('outer short axis', d.point.z - c.point.z, 156.4, 0.05);
}
{ const a = ray([0, 1.2, 0], [0, 0, 1]); ok('arena half short axis, floor to box', Math.abs(a.point.z), 24.95, 0.1);
  const s = range([PART.sand], 0); ok('arena long axis', s[1] - s[0], 82.6, 0.1); }
ok('outer wall height', range([PART.attic, PART.cornice], 1)[1], 48.2, 0.1);
ok('standard bay', STANDARD_BAY, 6.8, 0.1);
ok('ground arch height', ray([...point(CENTRE[5], 1.3, 1)], [0, 1, 0]).point.y - L1, 7.05, 0.02);
{ const p = point(CENTRE[5], 1.3, 2), t = [-Math.sin(CENTRE[5]), 0, Math.cos(CENTRE[5])]; ok('ground arch width', ray(p, t).distance + ray(p, t.map((v) => -v)).distance, 4.2, 0.03); }
// Sources: C1, C2, C3 are the correction lists of December 2026 (project files, colosseum-research).
const across = (k, d, y) => { const p = EDGE[k], q = point(p, d, y), o = [Math.cos(p), 0, Math.sin(p)]; return ray(q, o).distance + ray(q, o.map((v) => -v)).distance; }, over = (phi, d, y) => ray(point(phi, d, y), [0, 1, 0]).point.y, under = (phi, d, y) => ray(point(phi, d, y), [0, -1, 0]).point.y;
ok('corridor I width', across(5, 5, 3), 4.96, 0.03);                                       // C2 section 2
ok('corridor II width', across(7, 12, 3), 3.82, 0.03);                                     // C2 section 2
ok('corridor III width', across(5, 32, 3), 3.85, 0.03);                                    // C2 section 2
ok('corridor IV width', across(6, 45.8, 2), 3.53, 0.03);                                   // C2 section 2
ok('corridor V width', across(8, 51.4, 0.6), 1.65, 0.03);                                  // Platner and Ashby
ok('corridor I crown above the pavement', over(CENTRE[6], 5.18, 3) - L1, 11.6, 0.4);       // C2 section 3
ok('corridor II crown', over(CENTRE[6], 12.11, 3) - L1, 11.2, 0.4);                        // C2 section 3
ok('corridor III crown', over(CENTRE[6], 32.27, 3) - L1, 12.2, 0.4);                       // C2 section 3
ok('room on the stairs, floor', under(EDGE[6], 27.4, 8) - L1, 6.7, 0.05);                  // C2 section 3
ok('room on the stairs, crown', over(EDGE[6] + 0.02, 27.35, 8) - L1, 11.3, 0.4);           // C2 section 3
ok('corridor IV crown, below the seats', over(CENTRE[6], 45.8, 2), 4.5, 0.39);             // C3 section 1: under 4.9
ok('second storey floor', under(EDGE[6], 5, 15), 12.98, 0.15);                             // C3 section 3
ok('second storey, corridor I crown', over(CENTRE[6], 5.18, 15), 23.4, 0.7);               // C2 section 3
ok('third storey floor', under(EDGE[6], 5, 26), 24.4, 0.21);                               // C2, C3
ok('third storey, corridor I crown', over(CENTRE[6], 5.18, 26), 31.4, 0.7);                // C2 section 3
ok('upper passage crown', over(CENTRE[6], 3.8, 35), 37.4, 0.7);                            // C2 section 3
ok('colonnade floor', under(EDGE[6], 3.2, 40), 37.9, 0.1);                                 // C2 section 3
ok('arches of the second storey stand on the pedestals', under(CENTRE[6], 0.5, 15) - L2, 2.35, 0.02); // Platner and Ashby
ok('arches of the third storey stand on the pedestals', under(CENTRE[6], 0.5, 26) - L3, 1.95, 0.02);
ok('sand', ray([20, 3, 5], [0, -1, 0]).point.y, -0.67, 0.02);                              // C1
ok('arena wall top above corridor IV', under(CENTRE[10], ARENA - 0.6, 6) - L1, 2.20, 0.02);// Beste and Rea
ok('arena wall top above the sand', CAVEA.arenaWall - ARENA_Y, 3.25, 0.05);
ok('underground floor', ray([5, -3, 1.2], [0, -1, 0]).point.y, -7.3, 0.02);                // C3 section 4
{ const x = ray([-25, HYPO.floor + 5.6, 0], [-1, 0, 0]).point.x; ok('underground long axis', -2 * x, 76, 0.5); let z = ray([1.2, HYPO.floor + 6.1, HY * 0 + 21], [0, 0, 1]).point.z; ok('underground short axis', 2 * z, 44, 0.5); } // eFB 2019
// the seating section, C3 section 1: [name, d, y]
for (const [n, d, y] of [['walk1', 48.10, 4.28], ['primum', 46.90, 5.23], ['walk2', 38.14, 10.51], ['imum', 36.84, 11.46], ['walkIn', 29.54, 15.86], ['walk3', 21.87, 19.82], ['summum', 20.51, 20.77], ['high', 15.40, 23.85], ['walk4', 15.40, 28.85]]) { ok(`${n} d`, D(LEVEL[n].s), d, 0.01); ok(`${n} y`, LEVEL[n].y, y, 0.01); }
for (const [n, d] of [['walk1', 47.5], ['walk2', 37.6], ['walkIn', 29.0], ['walk3', 21.2]]) ok(`${n} on the finished stone`, under(CENTRE[8], d, LEVEL[n].y + 1.5), LEVEL[n].y, 0.02);
const count = (n, v, w) => ok(n, v, w, 0);
count('rows: lower, middle, upper, wood', ZONES.reduce((a, z) => a * 100 + z.rows, 0), 1210090711); // Bomgardner; Arval record
count('wedges, lower zone', THROUGH_LOW.length, 16); count('wedges, upper zones', THROUGH_HIGH.length, 16); count('wedges on the podium', SENATOR_BAYS.length + 2, 14); // Bomgardner
count('exits, lower zone', EXIT_LOW.length, 16); count('exits, middle zone', EXIT_HIGH.length, 16); count('lifts', LIFT_BAYS.length, 28); count('scenery platforms', UNDER.platforms.length, 20);
count('numbers beside the east entrance', entranceNumber(61) * 100 + entranceNumber(59), 1920); count('numbers beside the south one', entranceNumber(79) * 100 + entranceNumber(1), 176); // Beste and Rea p. 349
count('numbers beside the west one', entranceNumber(21) * 100 + entranceNumber(19), 5758); count('numbers beside the north one', entranceNumber(41) * 100 + entranceNumber(39), 3839);
{ let free = 0, bad2 = 0; for (const z of ZONES) for (let k = 0; k < 80; k++) for (let r = 0; r < z.rows; r++) for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) { const s = z.s + r * CAVEA.row + 0.2; if (!seatFree(k, x, s)) continue; free++; if (Math.abs(under(CENTRE[k] + x / radius(CENTRE[k], D(s)), D(s), z.y + r * CAVEA.rise + 1.2) - z.y - r * CAVEA.rise) > 0.06) { bad2++; if (process.argv[2] === 'seats') console.log(z.name, k, r, x); } } ok(`seatFree: ${free} places looked at, on something else than a seat`, bad2, 0, 0); }

// ---- walking
const only = process.argv[2];
const P = new Player(bvh), go = (route, name, wantY, tol = 0.2) => {
  if (only && !name.includes(only)) return;
  P.place(...route[0]); P.grounded = false; for (let i = 0; i < 40; i++) P.update(1 / 60, new Vector3());
  let stuck = null;
  for (let i = 1; i < route.length && !stuck; i++) {
    const [x, , z] = route[i]; let best = 1e9, wait = 0;
    for (let t = 0; t < 6000; t++) {
      const dx = x - P.pos.x, dz = z - P.pos.z, l = Math.hypot(dx, dz); if (l < 0.25) break;
      if (l < best - 0.02) { best = l; wait = 0; } else if (++wait > 150) { stuck = `leg ${i}, ${l.toFixed(2)} m short, y ${P.pos.y.toFixed(2)}, at ${P.pos.x.toFixed(2)} ${P.pos.z.toFixed(2)}, d ${locate(P.pos.x, P.pos.z).d.toFixed(2)}`; break; }
      P.update(1 / 60, new Vector3((dx / l) * 3, 0, (dz / l) * 3));
    }
  }
  const good = !stuck && Math.abs(P.pos.y - wantY) < tol; if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} walk ${name}: ended at y ${P.pos.y.toFixed(2)} (want ${wantY.toFixed(2)})${stuck ? ' STUCK ' + stuck : ''}`);
};
const at = (k, d, y = 0, x = 0) => point(CENTRE[k] + x / radius(CENTRE[k], d), d, y);
const ring = (k0, k1, d, y) => { const o = [], n = Math.max(1, Math.abs(k1 - k0) * 2); for (let i = 0; i <= n; i++) { const k = k0 + ((k1 - k0) * i) / n, a = Math.floor(k), f = k - a; o.push(point(CENTRE[a] + (CENTRE[Math.min(a + 1, 79)] - CENTRE[a]) * f, d, y)); } return o; };
const A = RING_STAIRS.find((s) => s.kind === 'A' && s.phi0 > CENTRE[0] && s.phi0 < CENTRE[19]), C = RING_STAIRS.find((s) => s.kind === 'C' && s.phi0 > CENTRE[0] && s.phi0 < CENTRE[19]);
const climb = (s) => [...Array(14).keys()].map((i) => point(s.phi0 + ((s.phi1 - s.phi0) * (i * 1.1 - 0.9)) / 12, (s.d0 + s.d1) / 2)), bayOf = (phi) => { let k = 0; for (let i = 0; i < 80; i++) if (EDGE[i] <= phi) k = i; return k + (phi - EDGE[k]) / (EDGE[k + 1] - EDGE[k]) - 0.5; };
// Bays used here lie between the south entrance (0) and the west one (20): evidence bay e is bay 20 - e.
go([at(20, -8, 0.3), at(20, 60)], 'west gate to the arena', ARENA_Y);
go([at(60, -8, 0.3), at(60, 60)], 'east gate to the arena', ARENA_Y);
for (const k of [0, 40]) go([at(k, -10, 0.3), at(k, 45.8), ...ring(k, k + 2, 45.8), at(k + 2, D(1.3)), at(k, D(1.25), 0, k ? 3 : 3), at(k, D(2.8))], k ? 'north entrance to the emperor\u2019s box' : 'south entrance to the south box', BOX_Y);
const toIII = [at(7, -8, 0.3), at(7, 32.3)], toIV = [...toIII, ...ring(7, 8, 32.3), at(8, 45.8)];
go([...toIV, ...ring(8, 9, 45.8), at(9, D(1.35))], 'arch to the senators\u2019 steps', CAVEA.arenaWall);
go([...toIV, ...ring(8, 7, 45.8), at(7, 51.4)], 'corridor IV down to corridor V', V_FLOOR);
go([...toIII, at(7, D(MOUTH.primum.sTop - 0.5)), at(7, D(LEVEL.walk1.s + 0.6)), ...ring(7, 9, D(LEVEL.walk1.s + 0.6)), at(9, D(LEVEL.walk2.s + 0.6))], 'arch to the lower seats and up through all rows', LEVEL.walk2.y);
const toTwo = [at(5, -8, 0.3), at(5, 27.3), at(6, 27.3), at(6, 12)];
go(toTwo, 'ground to second storey', FLOOR.two);
go([...toTwo, ...ring(6, 8, 12), at(8, 32.3), ...ring(8, 7, 32.3), at(7, 5)], 'second storey down the long stair and out', L1);
go([...toTwo, ...ring(6, 7, 12), at(7, D(MOUTH.imum.sTop - 0.5)), at(7, D(LEVEL.walkIn.s + 0.5)), ...ring(7, 9, D(LEVEL.walkIn.s + 0.5)), at(9, D(LEVEL.walk2.s + 0.2))], 'second storey to the middle seats', LEVEL.walk2.y);
const toUpper = [...toTwo, at(6, 12.4), at(5, 12.4, 0, -1), at(5, 19.3, 0, -1), at(5, 19.3, 0, 1), at(5, 13, 0, 1)];
go(toUpper, 'second storey to its upper level', FLOOR.twoUpper);
const a0 = bayOf(A.phi0), a1 = bayOf(A.phi1), toThree = [...toUpper, ...ring(5, Math.floor(a0 - A.dir * 0) - A.dir * 0.6 + A.dir * 0, 13), ...climb(A)];
go(toThree, 'upper level to the third storey', FLOOR.three);
const three = [...toThree, at(Math.round(a1 + A.dir * 0.3), 13.2), at(Math.round(a1 + A.dir * 0.3), 5)];
const door = [at(5, 5, FLOOR.three + 0.2), at(5, D(LEVEL.high.s + 0.3))];
go([...door, at(5, D(LEVEL.high.s - 0.4)), at(5, D(LEVEL.walk3.s + 0.35))], 'third storey to the upper seats', LEVEL.walk3.y);
for (const [s, a] of [[-1, 4], [1, 8]]) go([at(a, 5, FLOOR.three + 0.2), at(a, 13), ...ring(a, 5 + 0.9 * s, 13), at(5, 11.1, 0, s * 4.9), at(5, 11.1), at(5, D(LEVEL.walk4.s + 0.6))], `third storey to the wooden seats, ${s < 0 ? 'left' : 'right'}`, LEVEL.walk4.y);
const w4 = D(LEVEL.walk4.s + 0.6);
go([at(5, w4, LEVEL.walk4.y + 0.1), ...ring(5, 7, w4), at(7, D(LEVEL.attic.s + 0.4)), at(7, 4.6)], 'wooden seats to the upper passage', LEVEL.attic.y);
{ const c0 = bayOf(C.phi0), k0 = Math.round(c0 - C.dir * 0.8); go([at(7, 4.7, LEVEL.attic.y + 0.1), ...ring(7, c0 - C.dir * 0.4, 4.7), ...climb(C), point(C.phi1 + C.dir * 0.02, 4.8)], 'upper passage to the colonnade', FLOOR.colonnade); void k0; }
go([[20, ARENA_Y + 0.2, 0], [15.4, 0, 0], [7.4, 0, 0], [0, 0, 0]], 'arena to the underground', HYPO.floor);
go([at(20, 60, 0.2), at(20, 51.4), ...ring(19, 1, 51.4)], 'gate into the service corridor', V_FLOOR);
{ // underground, from the middle through the straight walls and two curved ones to a lift
  const f = HYPO.floor, r = [[6, f, 0]]; let x = 6; for (const w of UNDER.straight.filter((q) => q.side > 0)) { x = w.holes.reduce((a, h) => (Math.abs(h.x - 2) < Math.abs(a - 2) ? h.x : a), 99); r.push([x, f, w.z0 - 0.8], [x, f, w.z1 + 0.8]); }
  for (const c of UNDER.curved.filter((q) => q.k === 1).sort((p, q) => q.d0 - p.d0).slice(0, 2)) r.push(at(1, c.d1 + 0.7, f), at(1, c.d0 - 0.7, f)); go(r, 'underground to the lifts', f); }
go([at(6, D(LEVEL.primum.s + 7.8 * 0.73), LEVEL.primum.y + 7 * 0.44 + 0.1), at(8, D(LEVEL.primum.s + 7.8 * 0.73))], 'along a row above an opening', LEVEL.primum.y + 7 * 0.44, 0.5);
go([at(8, D(3), 4), at(6, D(3)), at(6, D(1.6))], 'along the senators\u2019 steps', CAVEA.arenaWall + 0.34, 0.4);
// The start places of src/main.js: you must stand where the list says, with room to walk on.
for (const [n, p, y] of [['outside', point(CENTRE[69], -32, 0.1), 0], ['west gate', at(20, 40, 0.5), L1], ['middle of the arena', [-6, 0.1, 5], ARENA_Y], ['emperor\u2019s box', at(40, D(2.2), BOX_Y + 0.1), BOX_Y], ['outer corridor', at(6, 5.2, L1 + 0.1), L1], ['senators\u2019 corridor', at(5, 45.8, L1 + 0.1), L1], ['middle seats', at(6, D(LEVEL.walk2.s + 0.6), LEVEL.walk2.y + 0.1), LEVEL.walk2.y], ['top gallery', at(47, D(LEVEL.gallery.s + 0.65), LEVEL.gallery.y + 0.1, 1.5), LEVEL.gallery.y], ['underground', [6, HYPO.floor + 0.1, 0], HYPO.floor]]) go([p, p], `start: ${n}`, y, 0.05);
console.log(bad ? `${bad} problems` : 'all good'); process.exit(bad ? 1 : 0);
