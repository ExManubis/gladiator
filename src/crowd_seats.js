// Who sits where. Reads every place from the finished seating strips (seating.js), so it follows any change of rows,
// walkways, stairs and exits. tools/crowd_check.js runs the same code. Used by crowd.js.
// Attested: rank by height, white dress low and dark dress high, women at the top, soldiers and boys apart (Suetonius,
// Augustus 44; Martial 4.2). Assumed: every share, colour and density below, and which block is which.
import { Ray } from 'three';
import { CAVEA, PART } from './spec.js';
import { point, radius, locate, CENTRE } from './plan.js';
import { STRIPS, D, BOX_Y, SENATOR_BAYS } from './seating.js';

const TAU = Math.PI * 2;
export const SEAT = 0.44, FRONT = 0.28;          // the figures sit this high, with the seat's edge this far in front of the hips
export const PITCH = 0.49, CROWDED = 0.45, SENATOR_PITCH = 0.74; // m for each person. R 0.50 (Beste and Rea). S people at the top press closer; S senators' chairs
export const FILL = { podium: 0.93, primum: 0.97, imum: 0.985, summum: 1, wood: 1, kerb: 0.93 }; // S
export const CLEAR = 0.32;                       // free space beside stairs, walls and drops
const CUSHION = 0.035;                           // S  some sit on a folded cloak or a cushion
const TWIST = 0.5;                               // nobody turns further than this, or the legs would go through the stone
const GATE_CLEAR = 1.3;                          // beside the barriers over the two gates
export const BLOCKS = { boys: 0.79, soldiers: 0.34 }; // S  where round the oval these blocks sit, as a share of the circle
const SECTORS = 72, BAND = 2.4;                  // a cell of people: a slice of the circle, this many metres deep

export const OUTFITS = ['senator1', 'senator2', 'knight1', 'citizen1', 'citizen2', 'citizen3', 'citizen4', 'citizen5', 'poor1', 'poor2', 'poor3', 'poor4', 'attendant', 'woman1', 'woman2', 'woman3', 'lady1', 'lady2', 'emperor', 'vestal', 'praetorian', 'boy1', 'boy2'];
const O = Object.fromEntries(OUTFITS.map((n, i) => [n, i]));
export const WHO = ['senator', 'knight', 'citizen', 'boy', 'tutor', 'soldier', 'poor', 'woman', 'attendant', 'guard', 'vestal', 'emperor', 'court', 'visitor']; // names in PARTS
const W = Object.fromEntries(WHO.map((n, i) => [n, i]));
export const FLAG = { stand: 1, noRise: 2, chair: 4, front: 8 }; // stands all the time; must stay seated; sits on a movable chair; close above the arena, so drawn as a body for those who stand down there
// Cloth, as it looks in daylight. 0 leaves the painted cloth alone.
const WHITE = [0xd6ccb6, 0xdcd3c0, 0xd1c6ae, 0xe1d9c8, 0xcfc5b2], TOGA = [0xc9bda3, 0xd0c5ad, 0xbfb296, 0xc8bba4, 0xd4c9b2, 0xb9aa8b], CREAM = [0xb7a681, 0xab976f, 0xbfae8c, 0xa59475];
const BRIGHT = [0x9a4238, 0x8f4a3a, 0x86443a, 0x74784a, 0x6f4454], DARK = [0x4b3d32, 0x66543f, 0x5a4a3c, 0x443b34, 0x6b6259, 0x77634b, 0x59524b, 0x7a6e60], WOOL = [0x8a7659, 0x77706a, 0x9a8767, 0x6d5c48, 0xa8977a, 0x857a6c, 0xb5a585, 0x7b6550, 0x94764f];
// Hair. A guess at Rome's mixture: mostly brown to black, some fair and red, grey with age. Third number: how many of a hundred have it.
const HAIR = [[0x3a2c23, 26], [0x48362a, 25], [0x5a412e, 17], [0x6b4c33, 7], [0x94754c, 3], [0x6d3c23, 2], [0x5f5850, 8], [0x8b857d, 7], [0xb9b4ac, 5]], HAIR_DARK = [[0x2c221c, 60], [0x3a2c23, 26], [0x565049, 9], [0x8b857d, 5]], HAIR_YOUNG = [[0x33261d, 30], [0x4c3626, 34], [0x6b4c33, 22], [0x94754c, 10], [0x6d3c23, 4]], CUTS = [[0, 36], [1, 50], [2, 10], [3, 4]]; // CUTS: full, short, thin, bald, see people.js
const DARK_MEN = ['citizen4', 'poor3'], BEARDS = ['citizen5', 'poor2', 'poor4'];
const GOWN = [0xb9a988, 0xa8977a, 0x93826a, 0xc6b899, 0x85786a, 0x9c5f4a, 0xa9774a, 0x868a74, 0x7b8488, 0x9a7a68, 0xb08d57, 0x7a5a58], WRAP = [0xcabd9f, 0xb09f80, 0x8d7d68, 0x6b5c4e, 0xd6cab0, 0x74625a, 0x8a5a4c, 0x737a7a, 0x9b8a5e];

export function randomiser(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.in = (a0, b) => a0 + (b - a0) * f(); f.of = (l) => l[(f() * l.length) | 0]; return f; }

// Stretches of seat without a break: { part, s0, s1, y, front (level in front of the seat), from(d), to(d) }
export function seatRuns() {
  const out = [];
  for (const S of [STRIPS.stone, STRIPS.wood]) {
    const n = S.length, kinds = new Map(), of = S.map((strip) => {
      const p = strip.prof, l = new Set();
      for (let i = 0; i < p.length; i++) {
        const t = p[i], w = t.s1 - t.s0, back = p[i + 1], bench = [PART.primum, PART.imum, PART.summum, PART.wood].includes(t.part), chairs = t.part === PART.podium || (t.part === PART.arenaWall && t.s0 < 0.01); if (t.skip || !(bench || chairs)) continue;
        if (bench && !(back?.part === t.part && back.y < t.y - 0.01 && back.y > t.y - 0.12 && w > 0.3)) continue; // the seat, not the foot channel behind it
        if (chairs && w < 0.85) continue;
        const before = p[i - 1]; if (i && (before.skip || before.part === PART.parapet || before.part === PART.stair || before.part === PART.senStair || t.y - before.y > 1.05)) continue; // an exit opens right in front
        const key = `${t.part} ${t.s0.toFixed(3)} ${t.y.toFixed(3)}`; l.add(key); if (!kinds.has(key)) kinds.set(key, { part: t.part, s0: t.s0, s1: t.s1, y: t.y, front: p[i - 1] && !p[i - 1].skip ? p[i - 1].y : t.y - CAVEA.rise });
      } return l;
    });
    for (const [key, k] of kinds) {
      const has = of.map((l) => l.has(key)), gate = (i) => S[(i + n) % n].prof.some((t) => t.part === PART.passage); let first = has.indexOf(false); const whole = first < 0; if (whole) first = 0;
      for (let q = 0; q < n; q++) { const i = (first + q) % n; if (!has[i]) continue; let e = q; while (e + 1 < n && has[(first + e + 1) % n]) e++; const a = first + q, b = first + e + 1; out.push({ ...k, padFrom: gate(a - 1) ? GATE_CLEAR : CLEAR, padTo: gate(b) ? GATE_CLEAR : CLEAR, from: (d) => S[a % n].phi(d) + TAU * Math.floor(a / n), to: (d) => S[b % n].phi(d) + TAU * Math.floor(b / n) }); q = e; }
    }
  }
  return out.sort((p, q) => p.y - q.y);
}
const NAME = { [PART.podium]: 'podium', [PART.arenaWall]: 'podium', [PART.primum]: 'primum', [PART.imum]: 'imum', [PART.summum]: 'summum', [PART.wood]: 'wood' };

// A last look at the finished stone: false for a place where the building stands in the way. ground is what mesh.js collision() gives.
function fits(ground, p) {
  const { bvh, part } = ground, k = p.scale, stand = p.flags & FLAG.stand, c = Math.cos(p.yaw), s = Math.sin(p.yaw), cast = (x, y, z, dx, dy, dz, far) => { ray.origin.set(x, y, z); ray.direction.set(dx, dy, dz); return bvh.raycastFirst(ray, 2, 0, far); };
  const top = stand ? p.y : p.y + SEAT * k, on = cast(p.x, top + 0.7, p.z, 0, -1, 0, 1.4); if (!on || Math.abs(top - (p.flags & FLAG.chair ? SEAT : 0) - on.point.y) > 0.1) return false;
  if (!stand && !(p.flags & FLAG.noRise)) { const r = 0.44 * k + 0.06, f = cast(p.x + s * r, p.y + 0.52 * k, p.z + c * r, 0, -1, 0, 1); if (!f || p.y - f.point.y > 0.26 || part[f.faceIndex] === PART.stair) return false; }
  if (!p.edge) return true; // walls stand only where a row ends
  const y = p.y + (stand ? 1 : 0.62) * k; return !cast(p.x, y, p.z, c, 0, -s, 0.25) && !cast(p.x, y, p.z, -c, 0, s, 0.25) && !cast(p.x, y + 0.2, p.z, s, 0, c, 0.21) && !cast(p.x, y + 0.2, p.z, 0, 1, 0, stand ? 1 : 0.9);
}
const ray = new Ray();

export function layOut({ seed = 95, ground = null } = {}) {
  const R = randomiser(seed), people = [], turn = (phi) => ((phi % TAU) + TAU) % TAU, pick = (l) => l[(R() * l.length) | 0];
  const share = (l) => { let q = R() * l.reduce((n, v) => n + v[1], 0); for (const v of l) if ((q -= v[1]) < 0) return v[0]; return l[0][0]; };
  const groom = (p) => { const o = p.outfit, man = !/^(woman|lady|vestal|boy)/.test(o), c = share(o.startsWith('boy') ? HAIR_YOUNG : DARK_MEN.includes(o) || BEARDS.includes(o) ? HAIR_DARK : HAIR), old = c > 0x5f0000 && (c & 255) > 0x4f && ((c >> 16) - (c & 255)) < 16; return { hair: o === 'emperor' ? 0 : c, cut: !man || o === 'emperor' || DARK_MEN.includes(o) ? 0 : old && R() < 0.25 ? 2 + (R() < 0.35) : share(CUTS) }; };
  const inward = (phi) => Math.atan2(-Math.cos(phi), -Math.sin(phi)); // yaw of someone who faces the arena
  const add = (phi, s, y, p) => {
    const q = point(phi, D(s), y), yaw = inward(phi); let to = Math.atan2(-q[0] * 0.8, -q[2] * 0.8) - yaw; to = Math.atan2(Math.sin(to), Math.cos(to)); // most watch the middle of the arena, not the wall opposite
    const scale = p.scale ?? 1, i = people.push({ x: q[0], y: p.flags & FLAG.stand ? y : y - SEAT * scale + R() * R() * CUSHION, z: q[2], yaw: yaw + (p.face ?? Math.max(-TWIST, Math.min(TWIST, Math.max(-0.38, Math.min(0.38, to * 0.5)) * (p.turn ? 0.3 : 1) + (R() + R() - 1) * 0.3 + (p.turn ?? 0)))) + (p.face !== undefined ? p.turn ?? 0 : 0), scale, outfit: O[p.outfit], who: W[p.who], flags: p.flags ?? 0, edge: p.edge ?? true, c1: p.c1 ?? 0, c2: p.c2 ?? 0, mood: p.mood ?? 0, beat: p.beat ?? (R() * 16) | 0, step: p.step ?? pick([3, 5, 7, 9, 11]), period: p.period ?? R.in(7, 24), phase: p.phase ?? R() * 100, skin: p.skin ?? R.in(0.72, 1.12), ...groom(p), like: p.outfit === 'emperor' ? 0 : R(), grime: p.who === 'poor' ? R.in(0.2, 0.65) : p.who === 'citizen' || p.who === 'soldier' ? R() * 0.25 : R() * 0.08, h1: (R() * 1024) | 0, h2: (R() * 1024) | 0, phi: turn(phi), s }); return i;
  };
  const wedges = [...Array(40).keys()].map((i) => (i + 0.5) / 40), wedge = (phi) => Math.floor((turn(phi) / TAU) * 40); // only for the choice of blocks, no position depends on it
  void wedges; const womenIn = [...Array(40).keys()].map((i) => (i % 2 ? R() < 0.42 : R() < 0.66)); for (let i = 1; i < 40; i++) if (R() < 0.45) womenIn[i] = womenIn[i - 1]; // blocks of women and blocks of poor men, about half each
  const near = (phi, at, half) => { const a = turn(phi) / TAU - at; return Math.abs(a - Math.round(a)) < half; };

  const dress = (zone, phi, y, rank) => { // rank: 0 at the bottom of the zone, 1 at its top
    const men = () => 0.93 + 0.07 * (R() + R());
    if (zone === 'podium') { const q = R(); return { outfit: q < 0.36 ? 'senator1' : q < 0.6 ? 'senator2' : 'knight1', who: 'senator', c1: pick(WHITE), scale: men() }; } // three figures only, so the stripes of some are the narrow ones
    if (zone === 'primum') { const q = R(); if (q < 0.055) return { outfit: 'citizen5', who: 'knight', c1: pick(BRIGHT), c2: 0, scale: men() }; return { outfit: q < 0.55 ? 'knight1' : pick(['citizen1', 'citizen2', 'citizen3', 'citizen4']), who: 'knight', c1: R() < 0.12 ? pick(CREAM) : pick([...WHITE, ...TOGA.slice(0, 2)]), scale: men() }; }
    if (zone === 'imum') {
      if (near(phi, BLOCKS.boys, 0.0125) && rank < 0.62) return R() < 0.8 ? { outfit: pick(['boy1', 'boy2']), who: 'boy', c1: pick(WHITE), scale: R.in(0.9, 1.1) } : { outfit: 'citizen5', who: 'tutor', c1: pick(CREAM), scale: men() };
      if (near(phi, BLOCKS.soldiers, 0.0125)) return R() < 0.4 ? { outfit: 'praetorian', who: 'soldier', c1: pick([0x7a5238, 0x80583c, 0x6d4c38, 0x5c4636]), c2: 0xcdbd9d, scale: R.in(1, 1.07) } : { outfit: 'attendant', who: 'soldier', c1: pick([0xcfc3a8, 0xc3b594, 0xb59d78, 0xa67f5e]), scale: R.in(1, 1.07) };
      const q = R(); if (q < 0.03) return { outfit: 'citizen5', who: 'visitor', c1: pick(CREAM), scale: men() }; if (q < 0.17 + rank * 0.1) return { outfit: pick(['attendant', 'poor3', 'citizen5']), who: 'citizen', c1: pick(CREAM), scale: men() };
      return { outfit: pick(['citizen1', 'citizen2', 'citizen3', 'citizen4', 'citizen1', 'citizen2']), who: 'citizen', c1: pick(TOGA), scale: men() };
    }
    if (zone === 'wood' && womenIn[wedge(phi)]) { const q = R(); return { outfit: q < 0.36 ? 'woman1' : q < 0.66 ? 'woman2' : q < 0.88 ? 'woman3' : 'lady2', who: 'woman', c1: R() < 0.5 ? pick(WRAP) : pick(GOWN), c2: pick(GOWN), scale: R() < 0.05 ? R.in(0.66, 0.84) : R.in(0.95, 1.05) }; }
    const q = R(); if (q < 0.38) return { outfit: pick(['poor1', 'poor2']), who: 'poor', c1: pick(DARK), c2: pick(WOOL), scale: men() };
    if (q < 0.52) return { outfit: pick(['citizen1', 'citizen5']), who: 'poor', c1: pick(CREAM), scale: men() }; return { outfit: pick(['poor3', 'poor4', 'attendant', 'poor3']), who: 'poor', c1: pick(q < 0.78 ? WOOL : q < 0.85 ? DARK : CREAM), scale: men() };
  };

  const runs = seatRuns(), span = {}; for (const r of runs) { const z = NAME[r.part]; (span[z] ??= [r.y, r.y]); span[z][1] = Math.max(span[z][1], r.y); }
  for (const r of runs) {
    const zone = NAME[r.part], chairs = zone === 'podium', kerb = !chairs && r.y - r.front > 0.7, s = chairs ? r.s0 + Math.min(0.68, (r.s1 - r.s0) * 0.65) : r.s0 + FRONT, d = D(s), y = chairs ? r.y + SEAT : r.y, rank = (r.y - span[zone][0]) / Math.max(0.1, span[zone][1] - span[zone][0]);
    const a = r.from(d), b = r.to(d); let phi = a; const go = (m) => (phi += m / radius(phi, d)), left = () => (b - phi) * radius(phi, d); if (left() < r.padFrom + r.padTo) continue; go(r.padFrom);
    const fill = kerb ? FILL.kerb : FILL[zone], pitch = chairs ? SENATOR_PITCH : zone === 'wood' || zone === 'summum' ? CROWDED : PITCH; let inGroup = 0, waiting = null, first = true;
    while (left() > r.padTo) {
      if (!first && inGroup-- <= 0) { // a new party: some leave a gap, a few are absent
        inGroup = 1 + ((R() * R() * 7) | 0); if (R() > fill) go(pitch * (chairs || kerb ? 1 + R() * 2.2 : 0.7 + R() * 1.5)); else if (R() < 0.2) go(R() * 0.12); if (left() < r.padTo) break; waiting = null;
      }
      const p = dress(zone, phi, r.y, rank); p.edge = first || left() < r.padTo + 1.2 || (phi - a) * radius(phi, d) < r.padFrom + 0.8; p.flags = (kerb ? FLAG.noRise : 0) | (chairs ? FLAG.chair : 0) | (chairs && r.s0 < 2 ? FLAG.front : 0); first = false; const m = R(); p.mood = m < 0.62 ? 0 : m < 0.8 ? 2 : 0;
      // two who talk: the first turns to the left, where the second sits and turns back to him
      if (waiting) { Object.assign(p, waiting, { turn: -R.in(0.35, 0.6), mood: 0 }); waiting = null; } else if (inGroup > 0 && R() < 0.34) { const t = { period: R.in(9, 26), phase: R() * 100, step: 5, beat: (R() * 16) | 0 }; Object.assign(p, t, { mood: 1, turn: R.in(0, 0.25) }); waiting = t; }
      const i = add(phi + ((R() - 0.5) * 0.06) / radius(phi, d), s + (chairs ? (R() - 0.5) * 0.1 : (p.scale - 1) * FRONT + R() * 0.03 - 0.02), y, p); void i;
      go(pitch * (chairs ? R.in(0.86, 1.2) : R.in(0.9, 1.1)));
    }
  }

  // People on their feet: late-comers on the stairs, attendants and guards by the walkways. They use few outfits, see crowd.js.
  const S = STRIPS.stone, stands = { flags: FLAG.stand, mood: 3 };
  for (const [strips, wood] of [[S, false], [STRIPS.wood, true]]) strips.forEach((st, i) => {
    const next = strips[(i + 1) % strips.length], lap = i + 1 === strips.length ? TAU : 0, at = (s, q) => { const d = D(s), a = st.phi(d), b = next.phi(d) + lap; return a + (b - a) * q; }, steps = st.prof.filter((t) => t.part === PART.aisle && !t.skip && t.s1 - t.s0 > 0.34); if (!steps.length) return;
    for (let q = 6; q < steps.length - 3; q += 1) { const t = steps[q]; if (R() > (wood ? 0.035 : 0.022)) continue; // about two on each long stair
      const high = wood || t.y > (span.summum?.[0] ?? 1e9) - 1, up = R() < 0.7, o = wood && womenIn[wedge(at(t.s0, 0.5))] ? { outfit: 'woman2', who: 'woman', c1: pick(GOWN) } : high ? { outfit: 'poor3', who: 'poor', c1: pick(WOOL) } : { outfit: 'citizen1', who: 'citizen', c1: pick(TOGA) };
      add(at(t.s0 + 0.18, R.in(0.36, 0.64)), t.s0 + 0.17, t.y, { ...stands, ...o, face: up ? Math.PI + R.in(-0.4, 0.4) : R.in(-0.6, 0.6), scale: R.in(0.95, 1.04) }); q += 5; }
  });
  { // walkways: beside the stairs, near the back wall, so that the way stays free
    S.forEach((st, i) => {
      if (st.prof.some((t) => t.part === PART.aisle) || !S[(i + 1) % S.length].prof.some((t) => t.part === PART.aisle)) return; const k = i; // the strip just before a stair
      const walks = st.prof.filter((t) => t.part === PART.walk && t.s1 - t.s0 > 0.9); walks.forEach((t, level) => {
        if (R() > 0.42) return; const s = t.s1 - 0.36, d = D(s), side = R() < 0.5 ? -1 : 1, phi = S[(k + 1) % S.length].phi(d) + (side < 0 ? -1 : 1) * R.in(side < 0 ? 0.6 : 1.9, side < 0 ? 1.4 : 2.7) / radius(st.phi(d), d), guard = level === 0 ? R() < 0.6 : R() < 0.25;
        add(phi, s, t.y, { ...stands, outfit: guard ? 'praetorian' : 'attendant', who: guard ? 'guard' : 'attendant', c1: guard ? 0x5a3a2a : 0, scale: guard ? 1.05 : 1, face: R.in(-0.5, 0.5) });
      });
    });
  }
  void SENATOR_BAYS;

  // The two boxes. Attested: the emperor watched from a box, the Vestals sat apart. Assumed: this one, these guests, these places.
  const inBox = (k, x, s, p, up = 0) => { const c = CENTRE[k], stand = p.flags & FLAG.stand; add(c + x / radius(c, D(s)), s, BOX_Y + up + (stand ? 0 : SEAT), { face: 0, turn: R.in(-0.12, 0.12), ...p }); }, chair = FLAG.chair;
  inBox(40, 2.6, 2.56, { outfit: 'emperor', who: 'emperor', scale: 1.03, mood: 0 }, 0.215);       // on the raised chair that is there already
  inBox(40, 3.95, 2.5, { outfit: 'lady1', who: 'court', c1: 0xb08d57, c2: 0x7c3f5a, flags: chair, mood: 1 }); inBox(40, 1.35, 1.75, { outfit: 'senator1', who: 'court', flags: chair }); inBox(40, -1.35, 1.8, { outfit: 'senator2', who: 'court', flags: chair }); inBox(40, -2.4, 1.7, { outfit: 'senator1', who: 'court', flags: chair, mood: 1 }); inBox(40, -3.5, 1.9, { outfit: 'citizen3', who: 'court', flags: chair });
  inBox(40, 3.6, 3.75, { outfit: 'attendant', who: 'attendant', ...stands }); inBox(40, 1.65, 3.7, { outfit: 'attendant', who: 'attendant', ...stands }); for (const x of [-4.15, 4.2]) inBox(40, x, x < 0 ? 3.7 : 1.25, { outfit: 'praetorian', who: 'guard', c1: 0x5a3a2a, scale: 1.06, ...stands }); inBox(40, -1.6, 3.9, { outfit: 'praetorian', who: 'guard', c1: 0x5a3a2a, scale: 1.05, ...stands });
  for (const x of [-3.2, -2.2, 2.2, 3.2]) inBox(0, x, 2.38, { outfit: 'vestal', who: 'vestal', scale: R.in(0.95, 1), mood: x < 0 ? 1 : 0 }, 0.02); // chairs that are there already
  for (const x of [-1.2, 1.25]) inBox(0, x, 1.75, { outfit: 'vestal', who: 'vestal', scale: 0.96, flags: chair }); inBox(0, 4.1, 3.6, { outfit: 'attendant', who: 'attendant', ...stands });

  if (ground) for (let i = people.length - 1; i >= 0; i--) { const p = people[i]; if (!['emperor', 'court', 'vestal'].includes(WHO[p.who]) && !fits(ground, p)) { people[i] = people.at(-1); people.pop(); } }

  // Cells: neighbours lie next to each other in the arrays.
  const key = (p) => Math.floor(p.s / BAND) * SECTORS + Math.floor((p.phi / TAU) * SECTORS); for (const p of people) p.cell = key(p); people.sort((a, b) => a.cell - b.cell);
  const cells = []; people.forEach((p, i) => { let c = cells.at(-1); if (!c || c.key !== p.cell) cells.push((c = { key: p.cell, from: i, to: i, stands: 0 })); c.to = i + 1; if (p.flags & FLAG.stand) c.stands++; if (p.flags & FLAG.front) c.front = true; });
  for (const c of cells) { const l = people.slice(c.from, c.to), m = ['x', 'y', 'z'].map((k) => (Math.min(...l.map((p) => p[k])) + Math.max(...l.map((p) => p[k]))) / 2); m[1] += 0.9; c.x = m[0]; c.y = m[1]; c.z = m[2]; c.r = Math.max(...l.map((p) => Math.hypot(p.x - m[0], p.y + 0.9 - m[1], p.z - m[2]))) + 1.1; }
  return { people, cells };
}
void locate;
