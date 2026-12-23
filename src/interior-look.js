// Finer looks for the materials of the inside, called from make() in materials.js with the option look: name.
// Each gets { c, rough, slope, q, px, shade, patch, grid } and gives back what it changes. glow: light to add at the end.
import { cameraPosition, clamp, faceDirection, float, mix, mx_noise_float, mx_noise_vec3, normalWorld, normalWorldGeometry, positionWorld, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { softLight } from './softlight.js';
import { ringAt } from './oval.js';
import { RING, VAULT, L1 } from './spec.js';

const [IV0, IV1] = RING.IV, SPRING = L1 + VAULT.IV[0], RISE = VAULT.IV[1];
const TAU = Math.PI * 2, at = positionWorld, n = (k, o = 0) => mx_noise_float(at.mul(k).add(o));
const FLOOR = -7.3, CEILING = -1.6; // the underground, as HYPO in spec.js
// Light mirrored in metal, taken from the soft light of the room. The picture of the sky is wrong indoors.
const mirror = (grid, c, rough, much) => { const back = at.sub(cameraPosition).normalize().reflect(normalWorld).toVar(); return softLight(grid, 0.9, back, back.mul(1.6)).light.div(Math.PI).mul(c).mul(much).mul(rough.oneMinus()); };

export const LOOK = {
  // cast and filed bronze: an even brown skin, darker in the hollows; bright and smooth where hands lie, on top and along the edges, with fine scratches
  bronze: ({ c, rough, px, shade, grid }) => {
    const bend = normalWorldGeometry.fwidth().length().div(px), touch = smoothstep(0.35, 0.95, normalWorldGeometry.y.mul(faceDirection)).mul(0.75), edge = smoothstep(18, 70, bend).mul(clamp(float(0.006).div(px), 0, 1)).mul(0.5), seen = clamp(float(0.004).div(px), 0, 1), scratch = n(vec3(90, 210, 90)).mul(seen).toVar(), slow = n(3.1).toVar();
    const worn = touch.add(edge).add(slow.mul(0.16)).add(scratch.mul(0.14)).add(shade.sub(0.8).mul(0.7)).add(0.22).clamp(0, 1).toVar(), film = vec3(0.1, 0.075, 0.046).mul(slow.mul(0.14).add(1)), k = mix(film, c.mul(vec3(1.12, 1, 0.8)), worn), r = mix(float(0.52), rough.sub(0.06), worn).add(scratch.abs().mul(0.22)); return { c: k, rough: r, glow: mirror(grid, k, r, shade.mul(0.9)) };
  },
  gold: ({ c, rough, shade, grid }) => { const worn = smoothstep(0.1, 0.8, n(6).mul(0.6).add(n(23).mul(0.45)).add(shade.oneMinus().mul(0.9))), k = mix(c, vec3(0.32, 0.15, 0.05), worn.mul(0.6)), r = mix(rough, float(0.55), worn); return { c: k, rough: r, glow: mirror(grid, k, r, shade) }; },
  // tuff dressed with a pick: slanting strokes, another way on each block, and soot and damp below ground
  tuff: ({ c, slope, q, px, patch }) => {
    const wave = q.x.mul(0.8).add(q.y).add(mx_noise_float(vec3(q.mul(2.2), 1.3)).mul(0.05)), s = wave.div(0.042).mul(TAU).sin(), seen = clamp(float(0.014).div(px), 0, 1), hit = smoothstep(-0.35, 0.45, mx_noise_float(vec3(q.mul(vec2(5, 5)), 4.4))).mul(seen).toVar();
    return { c: c.mul(mix(vec3(0.86, 0.9, 0.95), vec3(1.08, 1.02, 0.94), smoothstep(-0.4, 0.4, patch))).mul(s.mul(hit).mul(0.035).add(1)).mul(underTone(patch)), slope: slope.add(vec2(0.8, 1).mul(s.mul(hit).mul(0.12))) };
  },
  // posts and planks: no two from the same tree or as old. Some are grey, some brown, some still yellow; told apart by where they stand
  beam: ({ c, patch }) => { const a = n(vec3(1.9, 0.12, 1.9), 3).toVar(), grey = c.dot(vec3(0.3, 0.59, 0.11)); return { c: mix(c, vec3(grey).mul(vec3(1.02, 1, 0.95)), smoothstep(-0.2, 0.5, a).mul(0.7)).mul(a.mul(0.5).add(0.95)).mul(underTone(patch)) }; },
  // stones of the arches. Far away the worn edges of the wedges are thinner than a pixel and caught the lamps as bright lines: there they turn into the dark of the joint
  under: ({ c, patch, px }) => { const bend = normalWorldGeometry.fwidth().length().div(px); return { c: c.mul(underTone(patch)).mul(smoothstep(4, 22, bend).mul(smoothstep(0.007, 0.018, px)).mul(-0.4).add(1)) }; },
  // stucco vault of the senators' corridor: five fields across, sunk in two steps of 5 and 12 cm between broad ribs, thin painted lines, a flower in every second field. S
  // The hollows are not modelled: for each pixel the line of sight is followed into the box behind the surface until it meets a step, a side or the ground of the field, so they shift and hide their far sides like real ones.
  // The rosettes had soft shadings in place of edges and looked out of focus: now each leaf has an outline one pixel sharp, a groove between it and the next, a button in the middle and a narrow shade round the whole.
  coffer: ({ c, rough, px }) => {
    const ring = ringAt(), half = (IV1 - IV0) / 2, x = ring.outer.sub(ring.r).sub((IV0 + IV1) / 2).div(half).clamp(-1, 1), w = at.y.sub(SPRING).max(0).div(RISE).atan(x.negate()).div(Math.PI).mul(5).toVar(), wide = 0.98, long = 1.16, RIB = 0.07, IN = 0.15, FIRST = 0.05, DEEP = 0.12; // w: 0 to 5 over the vault
    const s = ring.phi.mul(ring.outer.sub((IV0 + IV1) / 2)).div(long).toVar(), p0 = vec2(s.fract().sub(0.5).mul(long), w.fract().sub(0.5).mul(wide)).toVar(), odd = s.floor().add(w.floor()).mod(2).abs(), edge = (p) => { const q = vec2(long / 2, wide / 2).sub(p.abs()); return q.x.min(q.y); }; // edge: metres to the middle of the nearest rib
    const front = normalWorldGeometry.mul(faceDirection).toVar(), along = vec3(ring.phi.sin().negate(), 0, ring.phi.cos()).toVar(), out = vec3(ring.phi.cos(), 0, ring.phi.sin()), across = out.sub(front.mul(out.dot(front))).normalize().toVar(), see = at.sub(cameraPosition).normalize().toVar(), k_ = vec2(see.dot(along), see.dot(across).negate()).div(see.dot(front).negate().max(0.1)).toVar();
    const hole = step(RIB, edge(p0)).toVar(), p1 = p0.add(k_.mul(FIRST)), p2 = p0.add(k_.mul(DEEP)), e1 = edge(p1).toVar(), e2 = edge(p2).toVar(), past = step(IN, e1).mul(hole).toVar(), side1 = step(e1, RIB).mul(hole), side2 = step(e2, IN).mul(past), wall = side1.max(side2).toVar();
    const P = mix(p0, mix(p1, p2, past), hole).toVar(), e = edge(P).toVar(), d = P.length().toVar(), a = P.y.atan(P.x).toVar(), seen = clamp(float(0.03).div(px), 0, 1).toVar(), leaf = a.mul(4).cos().abs().toVar(), sharp = px.mul(0.8).max(0.0015).toVar(), tip = leaf.mul(0.045).add(0.125).toVar(), ground = past.mul(side2.oneMinus()).toVar(), inside = smoothstep(sharp, sharp.negate(), d.sub(tip)).mul(odd).mul(ground).toVar(), vein = smoothstep(sharp.add(0.004), 0.0015, a.mul(4).cos().abs().mul(d).mul(0.25)).mul(step(0.03, d)).mul(inside).toVar(), line = smoothstep(px.mul(1.2).add(0.006), 0.006, e.sub(0.2).abs()).mul(ground);
    // less light reaches the corners: along the foot of each side, and on the sides themselves
    const dark = ground.mul(smoothstep(IN + 0.14, IN, e).mul(0.42).add(0.1)).add(hole.mul(past.oneMinus()).mul(side1.oneMinus()).mul(smoothstep(RIB + 0.05, RIB, e).mul(0.26).add(0.05))).add(wall.mul(0.3)).add(smoothstep(0.022, 0, d.sub(tip)).mul(inside.oneMinus()).mul(odd).mul(ground).mul(0.36)).add(vein.mul(0.27)).add(smoothstep(0.008, 0.002, d.sub(0.031).abs()).mul(inside).mul(0.24)).add(smoothstep(0.075, 0.034, d).mul(inside).mul(0.16)), fade = n(3.1).mul(0.25).add(0.75);
    let k = mix(c, c.mul(mix(vec3(0.62, 0.74, 0.86), vec3(0.93, 0.76, 0.6), odd)), ground.mul(inside.oneMinus()).mul(fade).mul(0.42)); k = mix(k, c.mul(vec3(0.55, 0.16, 0.1)), line.mul(fade).mul(clamp(float(0.012).div(px), 0.3, 1)).mul(0.45)).mul(mix(float(0.84), dark.oneMinus(), seen)); const rim = smoothstep(0, px.mul(1.6), edge(p0).sub(RIB)).toVar(); k = mix(c, k, rim); // the edge of a rib is smoothed here, because no polygon ends there
    const q = vec2(long / 2, wide / 2).sub(P.abs()), turn = mix(across.mul(P.y.sign()), along.mul(P.x.sign().negate()), step(q.x, q.y)), petal = inside.mul(a.mul(8).sin().mul(smoothstep(0.028, 0.034, d)).mul(1.5)), round = along.mul(a.sin().negate()).sub(across.mul(a.cos())); // sides look to the middle of their field
    return { c: k.mul(smoothstep(-0.2, 0.7, n(0.9)).mul(0.1).add(0.93)), rough, tilt: turn.mul(wall.mul(2.4)).add(round.mul(petal)).mul(seen).mul(rim) };
  },
  // green breccia: the picture of the stone is too loud for a wall, so its tones are drawn together and darkened
  // Every panel is of another block: lighter or darker, more yellow or more blue, with many pale pieces or few.
  calm: ({ c }) => { const ring = ringAt(), id = ring.phi.mul(80 / TAU).floor().add(step(ring.r, ring.outer.sub((IV0 + IV1) / 2)).mul(210)).toVar(), h = (k) => id.mul(k).sin().mul(437.58).fract(), a = h(12.99).toVar(), b = h(78.23).toVar(), l = c.dot(vec3(0.3, 0.59, 0.11)).toVar(), k = mix(vec3(0.07, 0.125, 0.092).mul(l.mul(1.5).add(0.75)), c.mul(0.8), a.mul(0.5).add(0.4)); return { c: k.mul(mix(vec3(1.3, 1.04, 0.7), vec3(0.7, 0.97, 1.32), b)).mul(mix(float(0.62), float(1.55), h(39.35))).mul(l.sub(0.12).mul(a.mul(3)).add(1).clamp(0.6, 1.7)) }; },
  // floor of the senators: feet have dulled a path along the middle, and turned grey the joints beside it
  worn: ({ c, rough }) => { const ring = ringAt(), x = ring.outer.sub(ring.r).sub((IV0 + IV1) / 2).abs(), way = smoothstep(1.25, 0.45, x.add(n(0.8).mul(0.45))).toVar(), edge = smoothstep(1.35, 1.72, x.add(n(1.7).mul(0.12))), scuff = smoothstep(-0.5, 0.7, n(1.1, 4)); return { c: c.mul(mix(vec3(1), vec3(0.83, 0.8, 0.75), way.mul(0.35))).mul(mix(vec3(1), vec3(0.84, 0.82, 0.78), edge)), rough: rough.add(way.mul(scuff.mul(0.1).add(0.05))).add(edge.mul(0.3)) }; },
  // brick floor walked on for years: joints full of earth, dull paths, no even film of dust
  // The picture covers 1.3 m and its few light and dark bricks came back in rows: they are drawn together, and tones of a hand's breadth that never repeat are laid over them.
  brick: ({ c, rough, slope, patch, px }) => {
    c = c.mul(float(0.26).div(c.g.max(0.04)).pow(0.3)).mul(n(vec3(9, 1, 9), 2).mul(0.24).add(n(vec3(2.3, 1, 2.3), 7).mul(0.26)).add(1.3)).toVar();
    const big = n(0.42, 5).toVar(), mid = n(1.3).toVar(), fine = n(31).mul(clamp(float(0.02).div(px), 0, 1)), dust = n(110).mul(clamp(float(0.006).div(px), 0, 1)), far = smoothstep(0.009, 0.034, px).toVar(); // far: bricks as small as a pixel or two become an even tone instead of glittering
    const grit = smoothstep(0.02, 0.75, big.mul(0.65).add(mid.mul(0.45)).add(n(7).mul(0.35)).add(fine.mul(0.4)).add(dust.mul(0.35))).toVar(), trodden = smoothstep(0.1, -0.35, big.add(mid.mul(0.4))).toVar(), spill = smoothstep(0.32, 0.5, n(0.9, 21).add(mid.mul(0.25))); // earth lies thick in some places; elsewhere feet have worn the bricks round and darker
    const worn = mix(c, c.dot(vec3(0.3, 0.59, 0.11)).mul(vec3(1.08, 1, 0.9)).mul(0.86), trodden.mul(0.6)), k = mix(worn, vec3(0.235, 0.18, 0.125), far.mul(0.6)).mul(patch.mul(0.3).add(big.mul(0.22)).add(1)).mul(spill.mul(-0.32).add(1));
    return { c: mix(k, vec3(0.255, 0.2, 0.138), grit.mul(0.7)), rough: mix(rough, float(0.97), grit).sub(trodden.mul(0.16)).sub(spill.mul(0.2)), slope: slope.mul(grit.mul(-0.75).add(1)).mul(trodden.mul(-0.35).add(1)).mul(far.oneMinus()) };
  },
  // white slabs: rubbed with sand, never quite flat. The darkest bands are held back, or they read as cracks beside the pilasters
  slabs: ({ c, slope }) => ({ c: c.mul(float(0.6).div(c.g.max(0.05)).pow(0.8).max(1)), slope: slope.add(mx_noise_vec3(at.mul(1.9)).xy.mul(0.006)) }),
  // red paint in cut letters, thin in places
  paint: ({ c }) => { const bare = smoothstep(0.12, 0.5, n(16).mul(0.6).add(n(60).mul(0.5))); return { c: mix(c.mul(n(8, 5).mul(0.3).add(1)), vec3(0.5, 0.38, 0.27), bare.mul(0.42)) }; },
};
// Soot under the ceiling and damp at the foot of the walls below ground; nothing changes above.
function underTone(patch) {
  const y = at.y, below = smoothstep(-1.0, -1.4, y), soot = smoothstep(CEILING - 2.2, CEILING, y.add(patch.mul(0.9))), damp = smoothstep(FLOOR + 0.9, FLOOR + 0.05, y.add(patch.mul(0.5)));
  return mix(vec3(1), mix(vec3(1), vec3(0.66, 0.62, 0.58), soot).mul(mix(vec3(1), vec3(0.78, 0.75, 0.7), damp)).mul(1.22), below);
}
// Just below the timber floor of the arena the cells of the light grid reach into the sun: read further down there.
export const lower = () => vec3(0, smoothstep(-3.2, -1.7, at.y).mul(smoothstep(-0.9, -1.0, at.y)).mul(-1.1), 0);
