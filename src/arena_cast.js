// The people of the games and their places. Shared by the picture (arena.js) and the test (tools/arena_check.js).
import { BONE } from './arena_rig.js';

// S  where the two pairs fight: [x, z, direction from the first man to the second]. Seen from g.go(2) at (-6, 5), looking a little east of north.
export const PLACES = [[-5.2, -4.4, 1.25], [4.4, -7.6, 2.1]];
// Round no-go areas: the service stair (HOLE in building.js) with its rail.
export const HOLES = [{ x: 13, z: 0, r: 2.7 }];
// Pairs that are attested or usual: CORRECTIONS-3 section 6. Each place has two pairs that take turns.
export const ROSTER = [[['thraex', 'murmillo'], ['hoplomachus', 'murmillo']], [['retiarius', 'secutor'], ['provocator', 'provocator']]];
// A tool in the right hand of a man who has none in his figure: grip and direction as for a staff.
export const staffGear = (length, back) => (joints) => { const h = joints[BONE.hand_r], g = [h[0] - 0.045, h[1] - 0.046, h[2] + 0.078], a = [0.05, 0.02, 0.9985]; return { weapon: { grip: g, axis: a, tip: g.map((v, i) => v + a[i] * length), length, back }, shield: null }; };
// part 1: the first pair of each place, referees and attendants. part 2: the pairs that come later. No part: everybody.
export async function cast(make, part = 0, rest = () => {}) {
  const rosters = []; for (const l of ROSTER) { const r = []; for (const p of part === 1 ? l.slice(0, 1) : part === 2 ? l.slice(1) : l) { const q = []; for (const k of p) { q.push(await make(k)); await rest(); } r.push(q); } rosters.push(r); } if (part === 2) return { rosters };
  const refs = [await make('referee'), await make('referee')], staff = [await make('attendant', { gear: staffGear(1.15, 0.6) }), await make('attendant', { gear: staffGear(0.6, 0.3) }), await make('attendant', { gear: staffGear(0.9, 0.2) })]; return { rosters, refs, staff };
}
