// Stone, plaster, sand and so on, with the baked soft light and the evidence colours.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, screenCoordinate, interleavedGradientNoise, cameraViewMatrix, clamp, color, faceDirection, float, floor, fract, max, min, mix, mx_noise_float, mx_noise_vec3, normalMap, normalWorld, normalWorldGeometry, positionWorld, smoothstep, step, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { softLight, lampSide, lampPools, yardShade } from './softlight.js';
import { LOOK, lower } from './interior-look.js';
export { softLight, lightGrid } from './softlight.js';
import { L1, L2, L3, L4, TOP, FLOOR, ARENA_Y, SHEET } from './spec.js';
import { ringAt } from './oval.js';
import { tracks, underMen } from './sand.js';
import { spilled } from './gore_sand.js';
import { sunDirection } from './sun.js';

export const evidence = uniform(0), awningOn = uniform(1);
export const GRADE = ['#4fa36c', '#4a86c8', '#e0a52e', '#c8503c']; // attested, reconstructed, disputed, guess
const TAU = Math.PI * 2;
const BAND = { at: 1.5, wide: 0.14, paint: [0.42, 0.105, 0.06] };   // S  the plain red band on the corridor walls: height of its middle, width in m, linear colour
const UNDER = [L2 - 0.61, L3 - 0.47, L4 - 0.36, TOP - 0.66];         // undersides of the top mouldings of the four cornices outside
const PLACES = [[-6, -3, 8.5], [4.4, -7.6, 7]];                          // S  x, z, how far: where the pairs fight, as in arena_cast.js and src/fight/play.js: loosened ground, not raked
const SAND = [0.418, 0.309, 0.169];                                       // S  fine yellowish sand (harena), linear
const OUTSIDE = [0.447, 0.354, 0.238];                                   // S  sand and earth outside the building, linear: finished, so apart from the arena
const RAKE = 0.62, STROKE = 2.9;                                         // S  m  width of a rake, and how far a man draws it before he lifts it
const STAINS = [[-7.6, -2.1, 0.55], [-3.1, -6.9, 0.8], [6.2, -9.4, 0.6], [2.3, -5.2, 0.42], [11.5, 6.3, 0.9], [-16.5, 3.8, 0.7]]; // S  x, z, size: blood of the morning, raked over once
const VEINS = 7, ROOT = [1.35, 0.5];                                     // m covered by podium.jpg; S  soft light of the open arena on the ground, and how much deeper shade looks than it was baked
const DUST = [0.36, 0.31, 0.24];                                     // S  street and arena dust, linear

// ---- helpers
// Choose without a branch. WebGPU allows no derivatives or texture reads inside a branch, and select() can make one.
const pick = (yes, a, b) => mix(float(b), float(a), float(yes)), pick2 = (yes, a, b) => mix(b, a, float(yes));
// A vertex attribute that may be missing, for example on meshes that other parts load or instance.
const vertex = (name, other) => Fn((b) => (b.geometry?.hasAttribute(name) ? attribute(name, 'float') : float(other)))();
const metres = Fn((b) => (b.geometry?.hasAttribute('uv') ? uv() : positionWorld.xz.add(positionWorld.y)))();
const hash = Fn(([p]) => { const q = fract(p.xyx.mul(0.1031)).toVar(); q.addAssign(q.dot(q.yzx.add(33.33))); return fract(q.x.add(q.y).mul(q.z)); }).setLayout({ name: 'hash21', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] }); // with a layout it is one function in the shader, not a copy at each place
// Trails: lanes side by side along dir, WIDTH apart, and in each lane pieces of PIECE metres, some of them walked. A trail has a sense, a depth of its own, and a left and a right foot in turn, one PACE
// after the other, toes forwards and a little out. Each print is a sole with a waist, a steep wall and a low rim. Gives the slope, how deep the ground is trodden, and in w how much the lane is worn as
// a whole: that is what is left of a trail where the single print is smaller than a pixel. p is bent by the caller, so that no trail runs straight.
const WIDTH = 0.74, PACE = 0.66, PIECE = 9;                              // S  m
const trails = Fn(([p, off, dir, many, seed]) => {
  const a = vec2(p.x.mul(dir.y).sub(p.y.mul(dir.x)), p.dot(dir)).toVar(), lane = floor(a.x.div(WIDTH).add(seed)).toVar(), h = hash(vec2(lane, seed)).toVar(), sense = step(0.5, h.mul(31).fract()).mul(2).sub(1).toVar(), which = hash(vec2(lane.add(seed), floor(a.y.div(PIECE).add(h.mul(7))))).toVar(), there = step(which, many).mul(which.mul(77).fract().mul(0.7).add(0.35)).toVar();
  const s = a.y.div(PACE).add(h.mul(13)).toVar(), k = floor(s).toVar(), i = hash(vec2(k.add(9.1), lane.mul(1.7).add(seed))).toVar(), side = k.mod(2).mul(2).sub(1).toVar(), x0 = a.x.sub(lane.sub(seed).add(0.5).add(h.mul(7).fract().sub(0.5).mul(0.42)).mul(WIDTH)).toVar();
  const o = vec2(x0.sub(side.mul(0.085)).sub(i.sub(0.5).mul(0.05)), s.sub(k).sub(0.5).add(i.mul(17).fract().sub(0.5).mul(0.2)).mul(PACE)).mul(sense).add(off).toVar(), turn = side.mul(sense).mul(0.13).add(i.mul(41).fract().sub(0.5).mul(0.24)).negate().toVar(), q = o.add(vec2(o.y.negate(), o.x).mul(turn)).toVar();
  const w = smoothstep(-0.03, 0.07, q.y).mul(0.013).add(0.036).sub(q.y.add(0.025).div(0.035).pow2().negate().exp().mul(0.009)), v = q.div(vec2(w, 0.128)).toVar(), l = v.length().max(0.05).toVar(), wall = l.sub(0.93).div(0.24).pow2().negate().exp().sub(l.sub(1.42).div(0.26).pow2().negate().exp().mul(0.6)), much = there.mul(i.mul(91).fract().mul(0.45).add(0.55)).toVar(), n = v.div(l).mul(wall.mul(much)).mul(sense).toVar();
  return vec4(n.x.mul(dir.y).add(n.y.mul(dir.x)), n.y.mul(dir.y).sub(n.x.mul(dir.x)), smoothstep(1.15, 0.6, l).mul(much), x0.div(0.24).pow2().negate().exp().mul(there));
}).setLayout({ name: 'trails', type: 'vec4', inputs: [{ name: 'p', type: 'vec2' }, { name: 'off', type: 'vec2' }, { name: 'dir', type: 'vec2' }, { name: 'many', type: 'float' }, { name: 'seed', type: 'float' }] });
// Scuffs and turned soles where men fight, in no order: a grid of cells, each with at most one. off: what the grains move the edges by, many: the share of the cells that holds a mark.
const oldMarks = Fn(([p, off, cell, many, seed]) => {
  const g = p.div(cell).add(seed).toVar(), id = floor(g).toVar(), h = hash(id).toVar(), i = hash(id.add(31.7)).toVar(), e = vec2(h.mul(57).fract(), i.mul(57).fract()).sub(0.5), d = e.div(e.length().max(0.02)).toVar(), o = g.sub(id).sub(0.5).sub(vec2(i, h.mul(23).fract()).sub(0.5).mul(0.45)).mul(cell).add(off).toVar(), q = vec2(o.x.mul(d.y).sub(o.y.mul(d.x)), o.dot(d)).toVar();
  const v = q.div(mix(vec2(0.045, 0.1), vec2(0.085, 0.21), vec2(h.mul(13).fract(), i.mul(29).fract()))).toVar(), l = v.length().max(0.05).toVar(); // every one a drag or a turn of the foot, longer or shorter: single soles belong to the trails
  const wall = l.sub(0.85).div(0.42).pow2().negate().exp().sub(l.sub(1.5).div(0.3).pow2().negate().exp().mul(0.4)), much = step(h, many).mul(h.mul(91).fract().mul(0.55).add(0.2)).toVar(), n = v.div(l).mul(wall.mul(much)).toVar();
  return vec3(n.x.mul(d.y).add(n.y.mul(d.x)), n.y.mul(d.y).sub(n.x.mul(d.x)), smoothstep(1.2, 0.3, l).mul(much));
}).setLayout({ name: 'oldMarks', type: 'vec3', inputs: [{ name: 'p', type: 'vec2' }, { name: 'off', type: 'vec2' }, { name: 'cell', type: 'float' }, { name: 'many', type: 'float' }, { name: 'seed', type: 'float' }] });
const slopes = (t) => { const xy = t.xy.mul(2).sub(1); return xy.div(xy.dot(xy).oneMinus().max(0.08).sqrt()); };
// On a floor around the oval, u grows with the radius, which slants the pattern. This is that slant: change of u for one metre of v straight across.
const slant = (q) => { const p = positionWorld, a = p.dFdx(), b = p.dFdy(), E = a.dot(a), F = a.dot(b), G = b.dot(b), ux = q.x.dFdx(), uy = q.x.dFdy(), vx = q.y.dFdx(), vy = q.y.dFdy(); const g = (ix, iy, jx, jy) => ix.mul(jx).mul(G).sub(ix.mul(jy).add(iy.mul(jx)).mul(F)).add(iy.mul(jy).mul(E)); return g(ux, uy, vx, vy).div(g(vx, vy, vx, vy).max(1e-20)); };
// The stucco of the four passages on the axes. Far away its mouldings are thinner than a pixel and broke into bright dots: there they become the smooth vault behind them. n: the way that vault faces, far: 0 to 1.
const passage = () => { const p = positionWorld, size = p.dFdx().length().max(p.dFdy().length()), long = step(p.z.abs(), p.x.abs()), x = mix(p.x, p.z, long).div(-2.2).clamp(-0.8, 0.8); return { far: smoothstep(0.012, 0.045, size).mul(smoothstep(3.4, 2.8, p.x.abs().min(p.z.abs()))).toVar(), n: vec3(x.mul(long.oneMinus()), -0.8, x.mul(long)).normalize() }; };
// Change of a value per metre of v. The value must be linear over each triangle.
const perV = (value, q) => { const gx = q.y.dFdx(), gy = q.y.dFdy(); return value.dFdx().mul(gx).add(value.dFdy().mul(gy)).div(gx.mul(gx).add(gy.mul(gy)).max(1e-12)); };

// How each texture was made (tools/textures.py): metres it covers and its mean roughness.
const SETS = { travertine: [2.4, 0.71], marble: [2.4, 0.36], pavement: [2.4, 0.63], sand: [5, 0.93], plaster: [3, 0.8], tuff: [1.5, 0.9], herringbone: [1.1, 0.86], brickwork: [1.2, 0.9], roof: [1.8, 0.86], timber: [1.92, 0.78], linen: [0.6, 0.92], giallo: [1.6], numidian: [1.6], pavonazzetto: [1.5], cipollino: [1.6], granite: [1.2], verde: [1.15], porphyry: [0.5], island: [2.4] };
// Blocks laid by the shader. h: course height, w: usual length, vary: how uneven the lengths are, joint: width, bevel: worn edge.
const LAY = {
  ashlar: { h: 0.6, w: 1.45, vary: 0.5, joint: 0.006, bevel: 0.016, tone: 0.32, warm: 0.17, tilt: 0.018, steps: true }, // S: 2 Roman feet high
  slab: { h: 0.9, w: 1.7, vary: 0.35, joint: 0.002, bevel: 0.005, tone: 0.07, warm: 0.03, tilt: 0.006, steps: true },
  floor: { h: 0.75, w: 1.15, vary: 0.45, joint: 0.008, bevel: 0.016, tone: 0.2, warm: 0.1, tilt: 0.012 },
  marbleFloor: { h: 0.6, w: 0.9, vary: 0, joint: 0.004, bevel: 0.006, tone: 0.22, warm: 0.08, tilt: 0.005 },
  square: { h: 0.88, w: 1.35, vary: 0.6, joint: 0.012, bevel: 0.024, tone: 0.3, warm: 0.14, tilt: 0.014 }, // S
  sheet: { h: 0.86, w: 1.25, vary: 0, joint: 0.004, bevel: 0.009, tone: 0.12, warm: 0.05, tilt: 0.005, match: true }, // thin wall slabs, sawn from one block and opened like a book
  tuff: { h: 0.59, w: 1.2, vary: 0.4, joint: 0.009, bevel: 0.02, tone: 0.15, warm: 0.05, tilt: 0.022 },
  panel: { h: 0.9, w: 0.9, vary: 0, joint: 0.002, bevel: 0.003, tone: 0.06, tilt: 0.003, level: true }, // joints on floors only: columns and wall panels are one piece
  boards: { h: 0.24, w: 3.6, vary: 0.5, joint: 0.004, bevel: 0.006, tone: 0.13, tilt: 0.02, rows: 8 },
};

export function makeMaterials(load, grid) {
  const files = {}, get = (n) => (files[n] ??= load(n, !/_n|sand|grain|grit|road|podium/.test(n))), all = {};
  // Options: tex, size (metres, or the default of the set), lay (a name or an object like those in LAY), turn (radians), second (hide the
  // repeat with a turned copy), detail (finer copy of the relief close up), tint, rough, metal, bump, vary (large soft patches), off,
  // seam (dirt along the joints), blown (sand carried by the wind), foot (stains above the arena floor),
  // fade (less colour), weather, band, dust (on floors), piece (tone from stone to stone where the joints are modelled), grime (dirt where shade is low), hammer, gloss, folds, twist, ripples, through, glow, power, flat (colour only).
  const make = (name, o = {}) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0 }); m.name = name;
    const curve = normalWorldGeometry.dFdx().length().add(normalWorldGeometry.dFdy().length()).div(metres.dFdx().length().add(metres.dFdy().length()).max(1e-6));
    const round = o.tex === 'timber' ? float(curve.greaterThan(0.8).and(curve.lessThan(80))).toVar() : null; // poles: one piece, with the grain along them. A bend of a centimetre is the worn edge of a beam
    const q0 = round ? mix(metres, metres.yx, round).toVar() : metres, shade_ = vertex('shade', 1).clamp(0, 1.2), away = o.passage ? passage() : null, shade = away ? mix(shade_, float(0.8), away.far).toVar() : shade_, up0 = normalWorldGeometry.y.mul(faceDirection);
    const lay = typeof o.lay === 'string' ? { ...LAY[o.lay] } : o.lay, sl = lay ? slant(q0).toVar() : 0, dx = lay ? vec2(q0.x.dFdx().sub(sl.mul(q0.y.dFdx())), q0.y.dFdx()).toVar() : q0.dFdx(), dy = lay ? vec2(q0.x.dFdy().sub(sl.mul(q0.y.dFdy())), q0.y.dFdy()).toVar() : q0.dFdy(), px = dx.dot(dx).max(dy.dot(dy)).sqrt().max(1e-5).toVar(); // metres of surface under one pixel; pu, pv: along u and v alone
    const pu = vec2(dx.x, dy.x).length().max(1e-5).toVar(), pv = vec2(dx.y, dy.y).length().max(1e-5).toVar();
    let c = vec3(1), slope = vec2(0), rough = float(o.rough ?? 0.85);
    let q = q0, gx = dx, gy = dy, flip = float(1), joint = null, tone = null, seam = null;
    if (lay) {
      // Steps and seats shade from 1 at the front edge to dark at the back. From that the shader finds the edge, wears it and lays whole stones.
      let step_ = float(0), row = floor(q0.y.div(lay.h)), dv = fract(q0.y.div(lay.h)).mul(lay.h), wide = float(0);
      const ring = lay.steps ? ringAt() : null, bowl = ring ? ring.r.lessThan(ring.outer.sub(2.6)) : null, level = lay.steps ? up0.greaterThan(0.7) : up0.abs().greaterThan(0.7); // the stepped stones are all inside the outer wall
      if (round) { row = mix(row, float(3), round); dv = mix(dv, abs(fract(q0.y.div(lay.h * 1.96)).mul(2).sub(1)).mul(lay.h * 0.98), round); }
      if (lay.level) { row = pick(level, row, 0); dv = pick(level, dv, lay.h / 2); }
      if (lay.steps) {
        const k = perV(shade, q0).toVar(), edge = shade.oneMinus().div(k.abs().max(0.05)); step_ = pick(k.abs().greaterThan(0.2).and(bowl), 1, 0).toVar();
        const top = pick(level, positionWorld.y, positionWorld.y.add(edge.mul(step_))); row = pick(level.or(step_.greaterThan(0.5)), floor(top.mul(5.1).add(0.37)).add(500), row);
        dv = pick(level.or(step_.greaterThan(0.5)), float(1), dv); // no joints along a step
        const nose = pick(k.greaterThan(0.2), 1, pick(k.lessThan(-0.2).and(k.greaterThan(-1.36)), -1, 0)); // risers wear at the top, treads at the front
        wide = smoothstep(0.03, 0.0, edge.add(pv.mul(0.3))).mul(nose).mul(float(bowl)).mul(clamp(float(0.03).div(pv), 0, 1)).toVar();
      }
      row = row.toVar(); dv = dv.toVar();
      let U = q0.x.sub(sl.mul(dv.sub(lay.h / 2)));
      if (lay.steps) { // whole seats: the same joints on the front and the top of a stone
        const on = level.or(step_.greaterThan(0.5)).and(bowl), high = row.sub(500).div(5.1);
        U = pick(on, ring.phi.mul(ring.arena.add(high.sub(3.2).mul(1.6).clamp(0, 42))), q0.x);
      }
      U = U.toVar();
      const x = U.div(lay.w).add(hash(vec2(row, 7.7)).mul(13)).toVar(), near = floor(x.add(0.5)).toVar(), at = near.add(hash(vec2(near, row.add(3.3))).sub(0.5).mul(lay.vary)), du = x.sub(at).mul(lay.w).toVar();
      const col = pick(du.lessThan(0), near.sub(1), near).mul(lay.level ? float(level) : round ? round.oneMinus() : 1).toVar(), id = vec2(col, row), a = hash(id.add(11.1)).toVar(), b = hash(id.add(27.7)).toVar(), e = hash(id.add(51.3)).toVar();
      // round things (columns, balls) get no upright joints
      const bend = normalWorldGeometry.dFdx().length().add(normalWorldGeometry.dFdy().length()).div(px), upright = pick(bend.greaterThan(0.8), 0, 1).mul(lay.level ? float(level) : 1);
      const dh = min(dv, float(lay.h).sub(dv)).add(round ?? 0), cover = (d, p1) => { const p = p1.mul(1.6); return clamp(float(lay.joint / 2).add(p.mul(0.5)).sub(d).div(p), 0, 1).mul(clamp(float(lay.joint).div(p), 0, 1)); }, near_ = (d, p) => smoothstep(p.mul(1.6).max(lay.bevel), 0, d).mul(clamp(float(lay.bevel).div(p), 0, 1).pow(1.6)).mul(clamp(d.div(p.mul(0.8)), 0, 1));
      joint = max(cover(dh, pv), cover(du.abs(), pu).mul(upright)).toVar();
      if (o.seam) { const w = o.seamWide ?? 0.035, at = (d, p) => { const r = p.mul(1.2).max(w); return d.max(0).div(r).negate().exp().mul(step(d, lay.h * 0.51)).mul(float(w).div(r)); }; seam = max(at(dh, pv), at(du.abs(), pu).mul(upright)).toVar(); } // rain and feet leave dirt beside a joint, which carries the pattern further than the joint itself
      slope = vec2(near_(du.abs(), pu).mul(pick(du.lessThan(0), 1, -1)).mul(upright), near_(dh, pv).mul(pick(dv.greaterThan(lay.h / 2), 1, -1))).mul(o.edge ?? 0.45).add(vec2(a, b).sub(0.5).mul(2 * lay.tilt)).add(vec2(0, wide.mul(0.75)));
      tone = vec3(a.sub(0.5)).add(vec3(0.16, 0, -0.3).mul(b.sub(0.5))).mul(lay.tone).add(1).add(wide.abs().mul(0.09)).sub(vec3(0.1, 0.45, 1).mul(b.mul(b).mul(e).mul(lay.warm ?? 0))); // some stones are honey coloured
      rough = rough.sub(wide.abs().mul(0.18)).add(e.sub(0.5).mul(0.08));
      flip = o.veins ? float(1) : pick(e.greaterThan(0.5), 1, -1).toVar(); // slabs sawn from one bed: the veins of all of them run the same way
      if (lay.rows) q = vec2(U.mul(flip).add(a.mul(9)), dv.mul(0.96).add(0.005).add(floor(b.mul(lay.rows)).mul(lay.h)));
      else q = vec2(U.mul(flip), q0.y).add(vec2(a, b).mul(7.3));
      if (lay.match) { const pair = floor(col.div(2)), t = vec2(hash(vec2(pair, row.add(5.5))), hash(vec2(pair, row.add(9.1)))).mul(7.3); flip = pick(fract(col.div(2)).greaterThan(0.25), -1, 1).toVar(); q = vec2(x.sub(pair.mul(2).add(1)).mul(lay.w).abs().negate(), q0.y).add(t); }
      gx = vec2(dx.x.mul(flip), dx.y); gy = vec2(dy.x.mul(flip), dy.y);
    }
    let bare = null, trod = null, spilt = null;
    if (o.veins) { // polished white slabs with long veins. Each slab reads the picture at a place of its own; sheets of metres that come without joints carry the number of the slab in u, see SHEET
      let p = q, a = tone ? tone.x.mul(3.7).fract() : null, b = null;
      if (!lay) { const n = floor(q0.x.div(SHEET)).toVar(), h = (k) => hash(vec2(n, k)); a = h(3.1).toVar(); b = h(8.7).toVar(); const w = b.mul(0.3).add(0.3).toVar(), l = vec2(q0.x.sub(n.mul(SHEET)), q0.y), C = w.cos(), S = w.sin(); p = vec2(l.x.mul(C).add(l.y.mul(S)), l.y.mul(C).sub(l.x.mul(S))).add(vec2(h(1.3), h(5.9)).mul(VEINS)).toVar(); }
      const A = get('podium.jpg'); A.anisotropy = 8; const pa = lay ? gx : p.dFdx().toVar(), pb = lay ? gy : p.dFdy().toVar(), read = (k, at = p) => texture(A, at.mul(k / VEINS)).grad(pa.mul(k / VEINS), pb.mul(k / VEINS)).toVar();
      // The picture has 3 mm to a pixel. A broad band in it only says where the stone is veined: what is drawn there are streaks a few centimetres and a few millimetres wide, taken out of the finer copies, and long lines that follow the band like the heights on a map, so that no smooth cloud is left. Thin dark veins cross them.
      const close = smoothstep(0.0045, 0.0009, px).toVar(), n = read(17.3), f = read(4.7), v = read(1, p.add(f.rb.sub(0.5).add(n.rb.sub(0.5).mul(0.4)).mul(0.03))), much = (b ?? a).mul(b ?? a).mul(1.15).add(0.2), where = smoothstep(0.12, 0.6, v.r).toVar(), torn = f.b.sub(0.5).mul(0.6).add(n.b.sub(0.5).mul(close)).toVar();
      const lines = v.r.mul(5.5).add(f.b.mul(1.1)).add(torn.mul(0.35)).fract().sub(0.5).abs(), streak = smoothstep(0.16, 0.62, f.r.add(torn.mul(0.25)).add(v.r.mul(0.12))), hair = smoothstep(0.24, 0.5, n.r.add(f.r.mul(0.3))).mul(close), band = where.mul(streak.mul(0.42).add(smoothstep(0.17, 0.02, lines).mul(0.4)).add(hair.mul(0.18)).add(0.13)).add(streak.mul(0.12)).mul(much).toVar();
      const vein = smoothstep(0.24, mix(float(0.52), float(0.4), close), v.g.add(torn.mul(0.22))).max(smoothstep(0.2, 0.46, f.g).mul(where.mul(0.5).add(0.22))).max(smoothstep(0.22, 0.5, n.g).mul(close).mul(where.mul(0.35).add(0.12))).mul(much).clamp(0, 1).toVar();
      const block = hash(vec2(a.mul(91), 4.4)).toVar(); // how light the block was that the slab was sawn from
      c = mix(mix(mix(vec3(0.835, 0.79, 0.715), vec3(0.79, 0.775, 0.735), a), vec3(0.45, 0.448, 0.435), band.clamp(0, 0.86)), vec3(0.36, 0.36, 0.35), vein.mul(0.62)).mul(v.b.add(f.b).sub(1).mul(0.13).add(n.b.sub(0.5).mul(close).mul(0.22)).add(1)).mul(lay ? 1 : mix(vec3(0.82, 0.815, 0.8), vec3(1.04, 1.03, 1), smoothstep(-0.1, 0.8, block))); rough = rough.add(f.b.sub(0.5).mul(0.34)).add(n.b.sub(0.5).mul(close).mul(0.28)).add(band.mul(0.2)).sub(vein.mul(0.1)).add(lay ? 0 : hash(vec2(a.mul(57), 8.2)).sub(0.4).mul(0.34));
    } else
    if (o.world) { // plaster: no joints and no direction, so it is laid by position and runs unbroken over walls and vaults
      // One direction for each pixel: where a vault turns from wall to ceiling the choice is scattered, which hides the change. Three reads instead of nine.
      const [span, mean] = SETS[o.tex], k = 1 / (o.size ?? span), A = get(`${o.tex}.jpg`), N = get(`${o.tex}_n.jpg`), p = positionWorld, Ng = normalWorldGeometry.mul(faceDirection); let w = Ng.abs().pow(14); w = w.div(w.x.add(w.y).add(w.z)).toVar();
      const dice = interleavedGradientNoise(screenCoordinate), X = float(dice.lessThan(w.x)).toVar(), Z = float(dice.greaterThanEqual(w.x.add(w.y))).toVar(), Y = X.add(Z).oneMinus().toVar(), on = (v) => v.zy.mul(X).add(v.xz.mul(Y)).add(v.xy.mul(Z)), P = on(p).add(vec2(1.3, 0.7).mul(Y)).toVar(), ga = on(p.dFdx()).toVar(), gb = on(p.dFdy()).toVar();
      const read = (t, f) => texture(t, P.mul(k * f)).grad(ga.mul(k * f), gb.mul(k * f)), n = read(N, 1); c = read(A, 1).rgb;
      let s = slopes(n); if (o.detail) s = s.add(slopes(read(N, 4.7)).mul(o.detail).mul(smoothstep(0.004, 0.0008, min(pu, pv)))); s = s.mul(o.bump ?? 1);
      bare = cameraViewMatrix.transformDirection(Ng.add(vec3(0, s.y, s.x).mul(X)).add(vec3(s.x, 0, s.y).mul(Y)).add(vec3(s.x, s.y, 0).mul(Z)).normalize()); rough = rough.add(n.b.sub(mean));
    } else if (o.sand) { // laid by position. Its shape is in the slopes only, and the sun makes the shadows; the colour of the ground is almost even. Reads: two of the relief, three of the grains (1, 3 and 9 mm), one of the prints
      const p = positionWorld.xz, N = get('sand_n.jpg'), G = get('grit.jpg'), k = 1 / SETS.sand[0], w = 1.93, C = Math.cos(w), S = Math.sin(w), p2 = vec2(p.x.mul(C).sub(p.y.mul(S)), p.x.mul(S).add(p.y.mul(C))).add(vec2(1.7, 0.6)).toVar(), back = (v) => vec2(v.x.mul(C).add(v.y.mul(S)), v.y.mul(C).sub(v.x.mul(S))); for (const t of [N, G]) t.anisotropy = 16;
      // The ground is seen at a flat angle: a pixel is many times longer than it is wide. The grains fade by what a pixel covers on average; by its length alone they were gone two steps from the eye, and only soft blotches were left.
      const ring = ringAt(), dp = p.dFdx().toVar(), dq = p.dFdy().toVar(), pm = dp.x.mul(dq.y).sub(dp.y.mul(dq.x)).abs().sqrt().max(1e-5).toVar(), near = smoothstep(0.006, 0.0012, pm).toVar(), mid = smoothstep(0.022, 0.005, pm).toVar(), wander = mx_noise_float(vec3(p.mul(0.45), 3.3)).toVar(), slow = mx_noise_float(vec3(p.mul(0.11), 5)).toVar(), t = smoothstep(-0.12, 0.12, wander).toVar();
      const a = mix(texture(N, p.mul(k)), texture(N, p2.mul(k * 0.93)), t).toVar(), sa = slopes(a), fine = texture(G, p.div(0.3)).toVar(), clump = texture(G, p2.div(0.97)).toVar(), crumb = texture(G, vec2(p.x.mul(0.31).add(p.y.mul(0.13)), p.y.mul(0.31).sub(p.x.mul(0.13))).add(wander.mul(0.012))).toVar(), sc = back(slopes(clump)).toVar(), sk = slopes(crumb).toVar(); trod = tracks(sc.mul(0.007));
      // busy: 1 where the pairs fight, walked: also inside the gates and, thinner, on the way from there
      let busy = float(0); for (const [x, z, r] of PLACES) busy = max(busy, smoothstep(r, r * 0.45, p.sub(vec2(x, z)).length().add(wander.mul(1.6)))); busy = busy.toVar(); const lane = smoothstep(5, 1.6, p.y.abs().add(wander)).mul(smoothstep(17, 30, p.x.abs())).toVar(), beside = ring.arena.sub(ring.r).toVar(), walked = max(max(busy, lane.mul(0.85)), smoothstep(3.6, 1.4, beside.add(wander)).mul(0.6)).toVar(); // the men who serve go round along the wall
      // Where the pairs fight the ground is loose and full of prints. Elsewhere the rakes have gone round the oval in short strokes as wide as the tool, bent, of uneven depth and with gaps between them, and what the feet left before is only faintly there.
      const raked = smoothstep(-0.2, 0.3, wander.add(slow.mul(1.2)).add(clump.b.sub(0.5).mul(0.5))).mul(walked.oneMinus()).mul(trod.gone.oneMinus()).toVar(), along = vec2(ring.phi.cos(), ring.phi.sin()), bent = ring.r.add(wander.mul(0.34)).add(slow.mul(0.8)).toVar(), row_ = floor(bent.div(RAKE)).toVar(), pull = ring.phi.mul(ring.arena).div(STROKE).add(hash(vec2(row_, 3.7)).mul(9)).toVar(), which = hash(vec2(row_, floor(pull))).toVar(), run = fract(pull).toVar(), stroke_ = smoothstep(0, 0.16, run).mul(smoothstep(1, 0.72, run)).mul(smoothstep(-0.1, 0.35, which)).toVar(), way = bent.add(run.sub(0.5).mul(which.sub(0.62)).mul(0.9)).toVar(), teeth = way.mul(TAU / 0.066).add(which.mul(40)).add(wander.mul(5)).add(sa.x.mul(2.2)).toVar(), comb = way.dFdx().abs().add(way.dFdy().abs()), seen = smoothstep(0.04, 0.014, comb).mul(raked).mul(stroke_).mul(smoothstep(0.3, 0.75, crumb.b.mul(0.5).add(a.b.mul(0.5)))).toVar();
      // Old prints and scuffs for the whole arena, worked out: a grid with at most one mark in each cell. Two hollows, heel and ball, or one long one where a foot was dragged; a steep wall, a low rim outside it, edges broken by the grains.
      // The picture of the prints (tracks) reaches nine metres and holds what the men do now; these are what they did before.
      // Trails of single men run through the gates along the arena and across it, more of them where many have walked; between them the sand is clean. Where the pairs fight scuffs lie over the trails and over each other.
      const pw = o.mound ? null : p.add(vec2(slow.mul(1.7), slow.mul(2.6).add(wander.mul(0.25)))).toVar(), rub = sc.mul(0.02).toVar(), many = o.mound ? null : trails(pw, rub, vec2(0.993, 0.122), walked.mul(0.3).add(0.2), 0.3).add(trails(pw, rub, vec2(-0.42, 0.9075), busy.mul(0.3).add(0.17), 5.6)).add(vec4(oldMarks(p, rub, 0.47, busy.mul(0.95).add(walked.sub(busy).max(0).mul(0.24)), 7.7), 0)).toVar(), left = trod.gone.oneMinus().mul(smoothstep(0.085, 0.022, pm)).toVar(), hollow = many ? many.z.min(1).mul(left).toVar() : float(0);
      // Small stones, worked out: a grid with at most one in each cell, each with its own place, size and tone, and a rim of shadow where it lies in the sand. No picture could hold them this sharp.
      const g = p2.div(0.047).add(wander.mul(0.6)).toVar(), id = floor(g).toVar(), h = hash(id.add(57.3)).toVar(), i = hash(id.add(89)).toVar(), size = mix(float(0.0014), float(0.0062), i.mul(i).mul(i)).toVar(), sd = g.sub(id).sub(0.5).sub(vec2(i.sub(0.5), h.mul(37).fract().sub(0.5)).mul(0.6)).mul(0.047).div(size).mul(vec2(1, h.mul(91).fract().mul(0.5).add(0.9))).toVar(), sl_ = sd.length().toVar(), soft = pm.div(size).max(0.12), there = step(0.72, h).mul(clamp(size.mul(1.6).div(pm), 0, 1)).toVar(), stone = smoothstep(soft.add(1), 0.9, sl_).mul(there).toVar(), rim = smoothstep(1.9, 0.9, sl_).mul(there), old_ = i.mul(53).fract();
      // Ten steps off the relief of a hand's breadth is smaller than a pixel. What is seen there are the low swells of raked and trodden ground, half a metre to three metres long: the same picture, read much larger. Seen from the seats they would look like dunes, so there they are weak.
      const eye_ = cameraPosition.sub(positionWorld).normalize().toVar(), wide_ = o.mound ? null : texture(N, vec2(p.y, p.x.negate()).mul(k * 0.23).add(wander.mul(0.03))).toVar(), off_ = o.mound ? null : smoothstep(0.007, 0.03, pm).mul(smoothstep(0.1, 0.32, eye_.y).mul(-0.72).add(1)).toVar(), swell = o.mound ? vec2(0) : slopes(wide_).mul(off_).toVar();
      const dry = vec2(swell.y.negate(), swell.x).mul(2.5).add(sa.mul(mix(float(0.75), float(1.15), walked)).mul(trod.gone.mul(0.7).oneMinus()).mul(o.bump ?? 1)).add(slopes(fine).mul(near.mul(0.62))).add(sc.mul(mid.mul(near.mul(-0.12).add(0.32)).add(0.08))).add(sk.mul(walked.mul(0.2).add(0.3))).add(many ? many.xy.mul(left).mul(1.05) : vec2(0)).add(along.mul(teeth.sin()).mul(seen).mul(0.27)).mul(stone.oneMinus()).add(back(sd).mul(0.75).mul(stone)).add(trod.slope).add(o.mound?.slope ?? vec2(0)).toVar();
      spilt = spilled({ p, sc, grains: fine.b, clump: clump.b, crumb: crumb.b, hills: a.b, pm, near, light: trod.light }); const s = spilt.slope(dry).toVar(); // blood
      const glint = smoothstep(0.93, 0.98, fine.b).mul(near).toVar(); // a face of quartz now and then
      bare = cameraViewMatrix.transformDirection(vec3(s.x, 1, s.y).normalize()); rough = spilt.rough(mix(rough, float(0.3), glint));
      let blood = float(0); for (const [x, z, r] of STAINS) blood = max(blood, smoothstep(1.15, 0.1, p.sub(vec2(x, z)).mul(vec2(1, 1.5)).length().div(r).add(wander.mul(1.1))));
      // tone: the grains carry it, not large patches. Turned up sand is a little darker than what the sun has bleached; from dry to a trace of damp over many metres
      c = vec3(...SAND).mul(0.95).mul(a.b.mul(2).pow(1.25)).mul(mix(float(1), fine.b.mul(2), near.mul(0.8))).mul(clump.b.mul(0.75).add(0.625)).mul(crumb.b.mul(0.5).add(0.75)).mul(teeth.cos().mul(seen).mul(0.05).add(which.sub(0.5).mul(stroke_).mul(raked).mul(0.17)).add(1)).mul(o.mound ? 1 : wide_.b.mul(1.9).sub(1.05).add(wander.add(slow.mul(1.3)).mul(0.22)).mul(off_).add(1)).mul(hollow.mul(-0.27).add(1)).mul(many ? many.w.min(1.4).mul(off_.mul(0.13).add(0.03)).mul(trod.gone.oneMinus()).oneMinus() : 1).mul(trod.light).mul(o.mound?.light ?? 1)
        .mul(beside.max(0).div(-0.16).exp().mul(-0.3).mul(smoothstep(1.7, 2.2, p.y.abs()).max(step(p.x.abs(), 30))).add(1)).mul(mix(vec3(1), vec3(0.62, 0.4, 0.32), blood.mul(0.55))).mul(mix(vec3(1.02, 1.015, 1), vec3(0.93, 0.915, 0.89), smoothstep(-0.35, 0.5, slow.add(walked.mul(0.35)))));
      // Against the sun one looks at the shaded side of every grain, with the sun behind the eye at the lit side: loose ground is then a good deal darker and warmer.
      c = c.mul(vec3(-0.34, -0.38, -0.5).mul(eye_.dot(vec3(...sunDirection())).negate().max(0)).add(1));
      c = mix(c.mul(rim.mul(-0.22).add(1)), vec3(0.42, 0.34, 0.235).mul(old_.mul(old_).mul(0.95).add(0.5)), stone); c = spilt.tint(c);
    } else if (o.tex) {
      const [span, mean] = SETS[o.tex], size = o.size ?? span, A = get(o.tex === 'sand' ? 'sand_n.jpg' : `${o.tex}.jpg`), N = o.flat || !mean ? null : get(`${o.tex}_n.jpg`), bump = o.bump ?? 1;
      const turned = (p, w, k) => vec2(p.x.mul(Math.cos(w)).sub(p.y.mul(Math.sin(w))), p.x.mul(Math.sin(w)).add(p.y.mul(Math.cos(w)))).mul(k), back = (g, w) => vec2(g.x.mul(Math.cos(w)).add(g.y.mul(Math.sin(w))), g.y.mul(Math.cos(w)).sub(g.x.mul(Math.sin(w))));
      const w = o.turn ?? 0, read = (t, w, k) => (lay ? texture(t, q.mul(k / size)).grad(gx.mul(k / size), gy.mul(k / size)) : texture(t, w ? turned(q, w, k / size) : q.mul(k / size)));
      c = read(A, w, 1).rgb; let n = null, s = null;
      if (N) { n = read(N, w, 1); s = slopes(n); if (w) s = back(s, w); n = n.b; }
      if (o.second) { // a turned copy, mixed in patches, so that the eye finds no repeat
        const t = smoothstep(-0.12, 0.12, mx_noise_float(vec3(q0.mul(0.31), 4.2))).toVar(), w2 = w + 1.93; c = mix(c, read(A, w2, 0.87).rgb, t);
        if (N) { const n2 = read(N, w2, 0.87); s = mix(s, back(slopes(n2), w2), t); n = mix(n, n2.b, t); }
      }
      if (o.tex === 'sand') { c = vec3(...OUTSIDE).mul(c.b.sub(0.5).mul(0.3).add(0.5)).mul(3.6); n = float(mean); } // tone only, see tools/textures.py
      if (N) {
        if (o.detail) { const f = 4.7, fine_ = slopes(lay ? texture(N, q.mul(f / size)).grad(gx.mul(f / size), gy.mul(f / size)) : texture(N, q.mul(f / size))); s = s.add(fine_.mul(o.detail).mul(smoothstep(0.004, 0.0008, min(pu, pv)))); }
        s = vec2(s.x.mul(flip), s.y).mul(bump); slope = slope.add(s); rough = rough.add(n.sub(mean));
      }
    }
    if (o.fade) c = mix(c, c.dot(vec3(0.3, 0.59, 0.11)).mul(vec3(1.12, 1, 0.86)), o.fade); // less colour
    if (o.tint) c = c.mul(color(o.tint));
    if (tone) c = c.mul(tone);
    const patch = o.vary === 0 ? float(0) : mx_noise_float(positionWorld.mul(0.21)).toVar(); c = c.mul(patch.mul(o.vary ?? 0.09).add(1)); // slow, large variation
    if (o.piece) { const t = mx_noise_float(vec3(q0.mul(0.55), 3.1)); c = c.mul(vec3(1, 0.985, 0.95).mul(t).mul(o.piece).add(1)); }
    if (o.weather) { // fifteen years of rain and dust: washed pale where rain runs, grey streaks below the cornices, dust where it stays dry
      const y = positionWorld.y, wall = smoothstep(0.5, 0.2, up0.abs()).toVar(), ring = ringAt(), outside = smoothstep(-1.2, -0.5, ring.r.sub(ring.outer)).toVar();
      const big = mx_noise_float(positionWorld.mul(vec3(0.055, 0.09, 0.055))).toVar(), run = mx_noise_float(vec3(q0.x.mul(2.1), y.mul(0.1), 1.7)).toVar(), thin = mx_noise_float(vec3(q0.x.mul(7.5), y.mul(0.22), 5.2)).toVar();
      let drop = float(40); for (const u of UNDER) drop = mix(drop, min(drop, float(u).sub(y)), step(y, u)); drop = drop.toVar(); // metres below the nearest cornice above
      const dry = smoothstep(run.mul(0.9).add(1.5), 0, drop), streak = smoothstep(0.02, 0.6, run.add(thin.mul(0.6)).add(patch.mul(0.35))).mul(drop.mul(-0.2).exp().mul(0.75).add(0.3)), foot = smoothstep(L1 + 1.1, L1, y).mul(smoothstep(-0.5, 0, y)).mul(run.mul(0.5).add(0.6));
      const dark = clamp(dry.mul(0.55).add(streak.mul(0.62)).mul(outside).add(streak.mul(0.18).mul(outside.oneMinus())).add(foot.mul(0.55)).mul(wall), 0, 1), ledge = smoothstep(0.6, 0.9, up0).mul(outside);
      c = c.mul(mix(vec3(1), vec3(0.54, 0.505, 0.45), dark.mul(o.weather))).mul(big.mul(0.26).add(1)).mul(mix(vec3(1), vec3(1, 0.975, 0.92), smoothstep(-0.1, 0.5, big.add(patch.mul(0.5))))).mul(mix(vec3(1), vec3(0.7, 0.68, 0.64), ledge.mul(run.mul(0.4).add(0.6)))); rough = rough.add(dark.mul(0.1));
    }
    if (o.grime) c = c.mul(mix(vec3(0.7, 0.655, 0.58), vec3(1), smoothstep(0.35, 0.95, shade.add(patch.mul(0.15))).mul(o.grime).add(1 - o.grime)));
    if (o.foot) { // splashed with sand to the knee, single drops higher; a thin line of sand lies in the corner
      const h = positionWorld.y.sub(ARENA_Y).toVar(), ring = ringAt(), a = ring.phi.mul(ring.arena), n = mx_noise_float(vec3(a.mul(1.3), h.mul(0.8), 6)).toVar(), spot = o.veins ? mx_noise_float(vec3(a.mul(61), h.mul(53), 3)).mul(1.05).toVar() : float(0), run = mx_noise_float(vec3(a.mul(9), h.mul(0.9), 1)).toVar(), here = step(-0.1, h).mul(smoothstep(1.6, 1, ring.r.sub(ring.arena))).mul(smoothstep(0.9, 0.5, up0)).toVar();
      const tall = n.mul(0.75).add(run.mul(0.4)).add(0.56).clamp(0.05, 1.25).toVar(), low = smoothstep(tall.mul(0.62).add(0.05), 0.0, h.sub(n.mul(0.05))).mul(tall.mul(0.75).add(0.25)).toVar(), rub = o.veins ? smoothstep(0.3, 0.75, mx_noise_float(vec3(a.mul(0.55), h.mul(3.4), 11)).add(run.mul(0.35))).mul(smoothstep(0.35, 0.75, h)).mul(smoothstep(1.75, 1.2, h)).mul(here).toVar() : float(0), drops = !o.veins ? float(0) : smoothstep(-0.05, 0.85, spot.add(low.mul(0.6)).sub(smoothstep(0.15, 0.7, h).mul(0.55))).mul(smoothstep(tall.mul(1.1).add(0.2), 0.15, h)), t = low.mul(low).mul(0.68).add(drops.mul(0.44)).add(smoothstep(0.06, 0.012, h.sub(n.mul(0.035))).mul(0.5)).clamp(0, 0.92).mul(here).toVar(); c = mix(c, vec3(...SAND).mul(0.92), t.mul(o.foot)); rough = mix(rough.add(run.add(n).mul(0.12)).add(patch.mul(0.1)).max(0.26), 0.92, t.mul(1.3).min(1));
      // Edges struck by shields, wheels and rakes: small chips along the moulding of the foot and along the level joint, where the broken stone is lighter and rough.
      if (o.veins) { const edge_ = h.sub(0.385).div(0.03).pow2().negate().exp().add(h.sub(1.92).div(0.022).pow2().negate().exp().mul(0.7)), chip = smoothstep(0.34, 0.5, mx_noise_float(vec3(a.mul(9), h.mul(21), 4)).add(spot.mul(0.18)).add(n.mul(0.2))).mul(edge_).mul(here).mul(smoothstep(0.012, 0.004, px)).toVar(); c = mix(c, vec3(0.6, 0.55, 0.47), chip.mul(0.75)); rough = mix(rough, 0.9, chip); slope = slope.add(vec2(spot, n).mul(chip).mul(0.5)); }
      c = c.mul(mix(vec3(1), vec3(0.6, 0.57, 0.52), h.max(0).div(-0.11).exp().mul(0.75).add(h.max(0).div(-0.5).exp().mul(0.25)).mul(here).mul(o.foot))); // dirt that no one wipes away lies at the foot, also where the sun shines
      const graze = !o.veins ? float(0) : smoothstep(0.42, 0.7, mx_noise_float(vec3(a.mul(3.1).add(h), h.mul(27).sub(a.mul(7)), 8)).add(n.mul(0.5))).mul(smoothstep(0.5, 0.8, h)).mul(smoothstep(1.6, 1.1, h)).mul(smoothstep(0.3, 0.1, ring.r.sub(ring.arena).abs())); // rims of shields and the shafts of rakes left slanting strokes
      if (o.veins) c = c.mul(mix(vec3(1), vec3(0.78, 0.71, 0.6), rub.add(graze.mul(0.8)).add(smoothstep(0.05, 0.5, run.add(n.mul(0.4))).mul(smoothstep(1.9, 0.5, h)).mul(here).mul(0.32)).min(1).mul(0.6 * o.foot))); if (o.veins) rough = rough.sub(rub.mul(0.06)).add(graze.mul(0.2)); // shoulders, hands and shields have rubbed along it, and rain has run down it
    }
    if (o.dust) { const t = smoothstep(-0.6, 0.5, mx_noise_float(positionWorld.mul(0.7)).add(patch.mul(0.6)).add(mx_noise_float(positionWorld.mul(6)).mul(0.35))).mul(smoothstep(0.7, 0.95, up0)).mul(o.dust); c = mix(c, vec3(...DUST), t); rough = mix(rough, 0.95, t); }
    if (o.drift) { // sand carried by feet and wheels over the sill of the arena gates, thick at the edge and against the sides, thin further in
      // On the first steps it is the same trodden ground as outside, so that no line shows where the paving begins.
      const p = positionWorld.xz, ring = ringAt(), n = mx_noise_float(vec3(p.mul(0.9), 3)).add(mx_noise_float(vec3(p.mul(4.3), 8)).mul(0.5)).toVar(), g = texture(get('grit.jpg'), p.div(0.97)).toVar(), sn = texture(get('sand_n.jpg'), p.div(SETS.sand[0])).toVar(), way = ring.r.sub(ring.arena).toVar(), side = p.y.abs().sub(1.1).max(0);
      const t = smoothstep(0.2, 0.62, smoothstep(4.6, 0.9, way.add(n.mul(1.7)).sub(side.mul(1.6))).add(n.mul(0.22)).add(g.b.sub(0.5).mul(0.35))).mul(smoothstep(-0.6, -0.1, way)).mul(smoothstep(0.7, 0.9, up0)).clamp(0, 1).toVar(); c = mix(c, vec3(...SAND).mul(sn.b.mul(1.56)).mul(g.b.add(0.5)), t); rough = mix(rough, 0.96, t); slope = mix(slope, slopes(g).mul(0.24).add(slopes(sn).mul(0.8)), t); joint = joint?.mul(t.oneMinus());
    }
    if (seam) c = c.mul(mix(vec3(1), vec3(0.6, 0.545, 0.46), seam.mul(o.seam).mul(patch.mul(0.9).add(1))));
    if (o.blown) { // sand from the arena carts and the wind: thin veils, thicker in the joints and against the steps
      const p = positionWorld.xz, ring = ringAt(), n = mx_noise_float(vec3(p.mul(0.33), 3)).add(mx_noise_float(vec3(p.mul(1.9), 8)).mul(0.45)).toVar(), out = ring.r.sub(ring.outer), g = texture(get('grain.jpg'), p.div(1.25));
      const t = clamp(smoothstep(-0.1, 0.8, n).mul(0.5).add(seam.mul(0.35)).add(smoothstep(2.2, 0.4, out.sub(n.mul(0.6))).mul(0.45)).mul(g.b.mul(1.6).add(0.2)), 0, 0.92).mul(o.blown).mul(up0).toVar(); c = mix(c, vec3(...OUTSIDE).mul(g.b.mul(1.8)), t); rough = mix(rough, 0.96, t); slope = slope.add(slopes(g).mul(t).mul(0.5));
    }
    if (joint) c = o.mortar ? mix(c, vec3(...o.mortar), joint.mul(0.8)) : c.mul(mix(vec3(1), vec3(0.34, 0.29, 0.23), joint.mul(0.85)));
    if (o.band) { // pale plaster with one plain red band
      const y = positionWorld.y, h = [FLOOR.two, FLOOR.twoUpper, FLOOR.three, FLOOR.colonnade].reduce((a, f) => pick(y.greaterThan(f - 0.01), y.sub(f), a), y.sub(L1)).add(mx_noise_float(vec3(q0.mul(1.7), 9)).mul(0.005)).toVar(), e = pv.mul(0.6).add(0.002), t = smoothstep(e.negate(), e, float(BAND.wide / 2).sub(h.sub(BAND.at).abs()));
      const brush = mx_noise_float(vec3(q0.x.mul(5), y.mul(9), 2)).mul(0.16).add(patch.mul(0.12)).add(1); c = mix(c, c.mul(vec3(...BAND.paint)).mul(brush), t.mul(0.93)); // the pigment lies a little uneven
    }
    if (round) slope = mix(slope, slope.yx, round);
    if (o.hammer) { const f = positionWorld.mul(o.hammer), a = mx_noise_vec3(f).toVar(), dull = smoothstep(-0.5, 0.9, mx_noise_float(positionWorld.mul(3.1)).mul(0.5).add(mx_noise_float(positionWorld.mul(11)).mul(0.35)).add(shade.oneMinus().mul(1.1))); slope = slope.add(a.xy.mul(0.16).mul(clamp(float(0.12 / o.hammer).div(px), 0, 1))); rough = rough.add(a.z.mul(0.1)).add(dull.mul(0.2)); c = c.mul(mix(vec3(1), vec3(0.6, 0.55, 0.45), dull)); } // beaten metal, dull in the hollows
    if (o.tooled) { // strokes of a point chisel, slanting, in bands that change direction; chips along them
      const v = q0.y.add(mx_noise_float(vec3(q0.mul(3), 1)).mul(0.03)), band = floor(v.mul(2.3).add(mx_noise_float(vec3(q0.mul(1.7), 4)).mul(0.6))), lean = band.mod(2).mul(2).sub(1), a = q0.x.add(v.mul(lean).mul(0.7)).mul(150).add(mx_noise_float(vec3(q0.mul(9), 2)).mul(4.5)).toVar(), near = clamp(float(0.016).div(px), 0, 1), bite = mx_noise_float(vec3(q0.mul(vec2(26, 19)), 5)).toVar();
      slope = slope.add(vec2(a.cos(), a.cos().mul(lean).mul(0.7)).mul(o.tooled).mul(near).mul(smoothstep(-0.5, 0.2, bite))); c = c.mul(a.sin().mul(0.05).mul(near).add(bite.mul(0.09)).add(0.98));
    }
    if (o.base) { const y = positionWorld.y, n = mx_noise_float(vec3(q0.x.mul(6), y.mul(5), positionWorld.x)).toVar(); c = c.mul(mix(vec3(1), vec3(0.5, 0.44, 0.35), smoothstep(0.5, 0, y.sub(n.mul(0.28))).mul(o.base))).mul(mix(vec3(1), vec3(0.72, 0.7, 0.66), smoothstep(0.1, 0.6, n.add(patch.mul(0.6))).mul(0.5))); } // splashed foot, uneven weathering
    if (o.aged) { // bronze that has stood outside for fifteen years: brown skin, green in the hollows, gilding left on what stands out
      const n = mx_noise_float(positionWorld.mul(5)).toVar(), run = mx_noise_float(positionWorld.mul(vec3(14, 1.6, 14))).toVar(), high = smoothstep(0.84, 0.97, shade.add(n.mul(0.05))).toVar(), gilt = high.mul(smoothstep(-0.9, 0.7, n.add(run.mul(0.5)))).toVar(), green = smoothstep(0.1, 0.8, run.mul(0.7).add(n.mul(0.2)).add(high.oneMinus().mul(0.45))).mul(gilt.oneMinus()).toVar();
      c = mix(mix(vec3(0.3, 0.185, 0.095), vec3(0.2, 0.27, 0.2), green.mul(0.75)), vec3(0.72, 0.44, 0.16), gilt.mul(0.55)).mul(n.mul(0.12).add(1)); rough = mix(mix(float(0.5), float(0.85), green), float(0.34), gilt).add(run.mul(0.08)); m.metalnessNode = mix(mix(float(0.85), float(0.15), green), float(1), gilt);
    }
    if (o.folds) slope = slope.add(mx_noise_vec3(vec3(q0.mul(1.6), 0.5)).xy.mul(o.folds));
    if (o.twist) { const p = q0.y.div(o.twist).add(q0.x.mul(0.8)).mul(TAU), seen = clamp(float(o.twist * 0.3).div(px), 0, 1); slope = slope.add(vec2(p.cos().mul(0.4), p.cos().mul(0.9)).mul(seen)); c = c.mul(p.sin().mul(0.22).mul(seen).add(0.9)); }
    if (o.ripples) slope = slope.add(mx_noise_vec3(vec3(q0.mul(2.3), time.mul(0.35))).xy.mul(o.ripples));
    let glow = null; if (o.look) { const l = LOOK[o.look]({ c, rough, slope, q, px, shade, patch, grid }); c = l.c ?? c; rough = l.rough ?? rough; slope = l.slope ?? slope; glow = l.glow; if (l.tilt && bare) bare = bare.add(cameraViewMatrix.mul(vec4(l.tilt, 0)).xyz).normalize(); } // see interior-look.js
    if (away) bare = mix(bare, cameraViewMatrix.mul(vec4(away.n, 0)).xyz, away.far).normalize();
    if (bare) m.normalNode = bare; else if (o.tex || lay || o.folds || o.hammer || o.twist || o.ripples) m.normalNode = normalMap(vec3(slope, 1).normalize().mul(0.5).add(0.5));
    const pools = o.hall ? lampPools() : null; if (o.look === 'coffer') c = c.mul(mix(vec3(1), vec3(0.3, 0.27, 0.24), pools.near.mul(-2.6).exp().mul(0.75).add(pools.near.mul(-0.55).exp().mul(0.25)).mul(patch.mul(1.2).add(1)).clamp(0, 1))); // the vault over each lamp is black with smoke
    c = c.clamp(0, 1); m.roughnessNode = clamp(rough, 0.05, 1); // at the edge of a sliver the values of a triangle can run far beyond its corners: single glaring pixels
    const ev = gradeColor().mul(c.dot(vec3(0.33)).mul(0.7).add(0.45)); m.colorNode = mix(c, ev, evidence.mul(0.82));

    const field = softLight(grid, o.off ?? 0.85, normalWorld, o.low ? lower() : null); let fall = field.light;
    if (o.lamps) { // rooms with lamps: which side a face turns to the nearest lamp, and deeper dark between two lamps, as the eye sees it
      fall = fall.add(pools ? pools.light(normalWorld, field.lamp) : lampSide(grid, field)).max(0).toVar(); const l = fall.dot(vec3(0.21, 0.72, 0.07)); fall = fall.mul(mix(float(1), l.div(0.17).max(0.02).pow(0.62).clamp(o.least ?? 0.22, o.peak ?? 1.7), smoothstep(0.03, 0.0, field.light.b.sub(field.light.r.mul(0.62)).max(0)).mul(o.lamps)));
    }
    if (o.arena) { // open to the sky: shade is deeper and cooler than the coarse grid knows, most of all at the foot of the wall and in the gates
      const ring = ringAt(), w = ring.arena.sub(ring.r).toVar(), h = positionWorld.y.sub(ARENA_Y).max(0), low = smoothstep(6, 3.2, h).mul(o.drift ? step(positionWorld.z.abs(), 2.4).mul(step(30, positionWorld.x.abs())) : 1).mul(smoothstep(12, 6, w.negate())).toVar(), l = fall.dot(vec3(0.21, 0.72, 0.07)).div(ROOT[0]).clamp(0.02, 1).toVar(), deep = l.pow(ROOT[1]);
      const out = w.max(0), foot = o.sand ? out.div(-0.14).exp().mul(0.5).add(out.div(-0.8).exp().mul(0.4)).add(out.div(-4).exp().mul(0.32)).mul(smoothstep(2.7, 1.4, positionWorld.z.abs()).mul(step(30, positionWorld.x.abs())).oneMinus()) : h.div(-0.07).exp().mul(0.42).add(h.div(-0.42).exp().mul(0.3)).add(h.div(-1.6).exp().mul(0.12)).add(smoothstep(2.4, 3.1, h).mul(smoothstep(-0.4, 0, w)).mul(0.14)).mul(smoothstep(0.9, 0.5, up0)), side = float(2.1).sub(positionWorld.z.abs()).max(0), gate = smoothstep(-0.4, 6, w.negate()).mul(o.sand || o.drift ? 0.62 : 0.46).add(side.div(-0.16).exp().mul(o.sand || o.drift ? 0.34 : 0.1).add(side.div(-0.7).exp().mul(o.sand || o.drift ? 0.26 : 0.08)).mul(smoothstep(-0.2, 0.5, w.negate()))).mul(smoothstep(4, 2, positionWorld.z.abs())).mul(smoothstep(30, 34, positionWorld.x.abs()));
      // In the shade what looks up is lit by the blue of the sky alone; the foot of a wall gets its light from the sand before it, once more warm, and the top less and less of that.
      const dim = smoothstep(1.6, 0.5, l).toVar(), near_ = h.div(-0.95).exp().toVar(), tone_ = o.sand || o.drift ? mix(vec3(1), vec3(0.79, 0.81, 0.87), dim) : mix(vec3(1), mix(vec3(1, 0.99, 0.985), vec3(1.14, 0.985, 0.8), near_), dim.mul(0.4).add(0.6)).mul(near_.mul(mix(float(0.24), float(0.03), dim)).add(h.div(-9)).add(1));
      fall = mix(fall, yardShade(field.day, o.sand ? normalWorld.mul(vec3(1.8, 1, 1.8)) : normalWorld, h).add(fall.sub(field.day).max(0)).mul(deep).mul(tone_).mul(foot.clamp(0, 0.94).oneMinus()).mul(gate.clamp(0, 0.9).oneMinus()), low);
    }
    const soft = fall.add(vec3(0.004, 0.0035, 0.003)).div(Math.PI).mul(o.sand ? shade.mul(underMen()) : shade);
    m.emissiveNode = o.glow ? color(o.glow).mul(o.power) : m.colorNode.mul(soft).mul(o.metal ? 0.55 : 1).add(o.through ? m.colorNode.mul(vec3(1.5, 1.13, 0.68)).mul(o.through).mul(step(normalWorld.y, 0)) : 0);
    if (spilt) m.emissiveNode = m.emissiveNode.add(spilt.gleam(soft));
    if (o.gloss) { // polished stone shows the light of the room beyond, strongest at a flat angle
      const see = positionWorld.sub(cameraPosition).normalize(), nw = normalWorld, back = see.reflect(nw).toVar(), f = see.dot(nw).abs().oneMinus().pow(5).mul(0.6).add(0.04).mul(o.arena ? smoothstep(0.75, 0.25, m.roughnessNode) : smoothstep(0.6, 0.15, m.roughnessNode));
      let seen = null; if (o.arena) { // in the open: worked out, not read. Below, the sand, bright where the sun lies on it; level, the far seats; above, awning and sky. All soft, as in stone that is polished but not a mirror
        const R_ = ringAt(), w_ = R_.arena.sub(R_.r), p = positionWorld, down = back.y.negate().max(0.02), far = p.y.sub(ARENA_Y).max(0).div(down).min(60), x = p.x.add(back.x.mul(far)), sun = smoothstep(27, 9, x).mul(smoothstep(0.5, 4, far).mul(0.8).add(0.2)), sand = vec3(...SAND).mul(sun.mul(1.7).add(0.22));
        seen = mix(sand, mix(vec3(0.42, 0.37, 0.3), vec3(0.5, 0.6, 0.78), smoothstep(0.25, 0.9, back.y)), smoothstep(-0.3, 0.34, back.y)).mul(smoothstep(-6, 1, w_));
      } else seen = softLight(grid, 0.9, back, back.mul(2.5)).light.div(Math.PI);
      m.emissiveNode = m.emissiveNode.add(seen.mul(f).mul(shade).mul(o.gloss));
    }
    if (glow) m.emissiveNode = m.emissiveNode.add(glow); if (!o.glow) m.emissiveNode = m.emissiveNode.clamp(0, 2.5);
    all[name] = m; return m;
  };
  const gradeColor = () => { const g = vertex('grade', 3); return mix(mix(mix(color(GRADE[0]), color(GRADE[1]), step(0.5, g)), color(GRADE[2]), step(1.5, g)), color(GRADE[3]), step(2.5, g)); };
  // stone
  make('travertine', { tex: 'travertine', lay: 'ashlar', tint: '#e6e0d5', detail: 0.5, fade: 0.25, rough: 0.74, off: 1.75, weather: 1, grime: 0.85, seam: 0.3, seamWide: 0.022, edge: 0.62 });
  make('travertinePlain', { tex: 'travertine', tint: '#e6e0d5', detail: 0.5, rough: 0.74, off: 1.75, weather: 0.7, grime: 0.8, piece: 0.1 }); // one stone, for carved work
  make('paving', { tex: 'pavement', lay: 'floor', tint: '#eee6da', detail: 0.4, rough: 0.62, vary: 0.2, dust: 0.45, grime: 0.7, drift: true, arena: true });
  make('square', { tex: 'pavement', lay: 'square', tint: '#c9bfae', detail: 0.4, rough: 0.6, vary: 0.24, fade: 0.35, dust: 0.3, grime: 0.7, seam: 0.65, seamWide: 0.05, edge: 0.6, blown: 0.85 }); // the pavement round the building
  make('marble', { veins: true, lay: 'slab', rough: 0.36, off: 1.3, grime: 0.6, gloss: 0.8, arena: true });
  make('marblePodium', { veins: true, rough: 0.33, off: 1.3, vary: 0.04, grime: 0.6, foot: 1, gloss: 1.8, arena: true }); // slabs of the arena wall. White marble with grey veins is S
  make('marblePlain', { tex: 'marble', detail: 0.2, bump: 0.45, rough: 0.42, off: 1.3, tint: '#f1ece3', grime: 0.6 });
  make('statue', { tex: 'marble', size: 1.7, detail: 0.4, rough: 0.44, vary: 0.05 });
  make('marbleFloor', { tex: 'island', lay: 'marbleFloor', rough: 0.2, tint: '#e2dccf', vary: 0.03, gloss: 3, lamps: 1, look: 'worn', peak: 1.35, hall: true });
  make('marbleGrey', { tex: 'cipollino', lay: 'panel', rough: 0.28, tint: '#d6d8d0', vary: 0.06, gloss: 0.8, lamps: 1, peak: 1.15 });
  make('marbleYellow', { tex: 'numidian', lay: 'panel', rough: 0.24, vary: 0.04, gloss: 1, lamps: 0.7 }); // giallo antico of the box columns and the panels inside
  make('marbleColour', { tex: 'giallo', lay: 'panel', rough: 0.25, tint: '#f6efe2', vary: 0.05, gloss: 0.8, lamps: 0.7 });
  make('giallo', { tex: 'giallo', rough: 0.25, tint: '#f6efe2', vary: 0.05 }); make('pavonazzetto', { tex: 'pavonazzetto', rough: 0.26 }); make('cipollino', { tex: 'cipollino', rough: 0.28 }); make('granite', { tex: 'granite', rough: 0.36, gloss: 0.6 });
  make('tuff', { tex: 'tuff', lay: 'tuff', detail: 0.6, rough: 0.94, tint: '#efe6da', fade: 0.45, grime: 0.7, look: 'tuff', seam: 0.5, seamWide: 0.02, low: true, lamps: 1, least: 0.5 });
  make('tuffBlock', { tex: 'tuff', detail: 0.6, rough: 0.94, tint: '#f3e6d4', fade: 0.4, grime: 0.9, piece: 0.25, vary: 0.2, look: 'under', low: true, lamps: 1, least: 0.5 }); // stones of the arches, whose joints are modelled
  // carved blocks, whose joints are modelled
  make('marbleBlock', { tex: 'marble', detail: 0.2, bump: 0.45, rough: 0.46, off: 1.3, tint: '#eeece8', grime: 0.9, piece: 0.22, vary: 0.12, foot: 1, gloss: 0.4 });
  make('marbleWall', { tex: 'island', lay: 'sheet', rough: 0.26, off: 1.3, tint: '#efeae0', vary: 0.05, gloss: 0.9, grime: 0.5, look: 'slabs', lamps: 1, peak: 1.3, hall: true }); // S  white slabs with grey bands: marble of Marmara is known here from two blocks
  make('travertineUnder', { tex: 'travertine', detail: 0.7, rough: 0.86, tint: '#a8967c', fade: 0.1, grime: 0.9, piece: 0.25, vary: 0.2, look: 'under', low: true, lamps: 1 }); // hard stone in the tuff, dusty and sooted
  make('gateStone', { tex: 'marble', detail: 0.3, bump: 0.6, rough: 0.5, off: 1.3, tint: '#e2dccf', grime: 0.9, piece: 0.2, vary: 0.14, foot: 1, gloss: 0.3, arena: true }); // frames and thresholds in the open gate passages, in the same shade as the arena wall
  make('travertineBlock', { tex: 'travertine', tint: '#e6e0d5', detail: 0.5, rough: 0.74, fade: 0.25, off: 1.3, weather: 0.7, grime: 0.8, piece: 0.2 });
  make('porphyry', { tex: 'porphyry', rough: 0.2, vary: 0.1, gloss: 0.8 });
  make('marbleGreen', { tex: 'verde', rough: 0.2, vary: 0.06, gloss: 1, look: 'calm', lamps: 1, peak: 1.3, hall: true });
  make('cippus', { tex: 'travertine', tint: '#cfc5b2', detail: 0.6, rough: 0.82, off: 1.3, weather: 0.4, vary: 0.2, tooled: 0.13, base: 1 }); // the posts round the pavement
  make('iron', { tex: 'plaster', flat: true, tint: '#4a4540', rough: 0.55, metal: 0.7, vary: 0.3, size: 0.8 });
  make('lead', { tint: '#7d8288', rough: 0.6, metal: 0.4, vary: 0.2 });
  make('ivory', { tint: '#efe3c6', rough: 0.4, vary: 0.05 });
  make('straw', { tint: '#c9a860', rough: 1, vary: 0.4 });
  // brick, clay, plaster
  make('brick', { tex: 'herringbone', size: 1.3, rough: 0.86, turn: Math.PI / 4, tint: '#fff2d6', vary: 0.16, fade: 0.78, look: 'brick', lamps: 1, least: 0.5 });
  make('leather', { tex: 'plaster', size: 0.4, tint: '#6e2a1c', rough: 0.72, vary: 0.25 });
  make('clay', { tex: 'plaster', flat: true, size: 0.7, tint: '#b48e70', rough: 0.88, vary: 0.25 });
  make('brick2', { tex: 'brickwork', rough: 0.9, vary: 0.15, fade: 0.2, look: 'under', low: true, lamps: 1 });
  make('roof', { tex: 'roof', rough: 0.86, vary: 0.2 });
  make('plaster', { tex: 'plaster', world: true, detail: 0.5, rough: 0.82 });
  make('stuccoWhite', { tex: 'plaster', world: true, passage: true, rough: 0.78, bump: 0.6, vary: 0.05, tint: '#f6f1e6', grime: 0.7, lamps: 0.7 });
  make('coffer', { tex: 'plaster', world: true, rough: 0.8, bump: 0.5, vary: 0.05, tint: '#f6f1e6', look: 'coffer', lamps: 0.7, peak: 1.05, hall: true });
  make('red', { tex: 'plaster', world: true, detail: 0.5, rough: 0.8, band: true });
  make('stucco', { tex: 'plaster', world: true, rough: 0.9, tint: '#efd9b4', vary: 0.22, weather: 1.3 });
  make('stucco2', { tex: 'plaster', world: true, rough: 0.9, tint: '#cf9871', vary: 0.22, weather: 1.3 });
  // ground, wood
  make('sand', { tex: 'sand', second: true, rough: 0.96, vary: 0, bump: 1, off: 1.5, sand: true, arena: true });
  make('earth', { tex: 'sand', second: true, rough: 1, size: 5, tint: '#b09c84', vary: 0.3 });
  make('timber', { tex: 'timber', lay: 'boards', fade: 0.4, tint: '#e9e6e2', rough: 0.76, detail: 0.4, vary: 0.12, look: 'beam', low: true, lamps: 1 });
  // metal, cloth, the rest
  make('shield', { rough: 0.5, metal: 0.9, vary: 0.1, aged: true, hammer: 9 });
  make('bronze', { tex: 'plaster', flat: true, tint: '#a8875a', rough: 0.3, metal: 0.92, vary: 0.08, size: 0.8, look: 'bronze' });
  make('bronzeIn', { tex: 'plaster', flat: true, tint: '#a8875a', rough: 0.34, metal: 0.8, vary: 0.08, size: 0.8, look: 'bronze' }); // indoors, without the picture of the sky
  make('gold', { tex: 'plaster', flat: true, tint: '#f0c060', rough: 0.27, metal: 1, vary: 0.12, size: 0.8, hammer: 14, look: 'gold' });
  make('purple', { tex: 'linen', tint: '#5e1a3e', rough: 0.92, folds: 0.2 });
  make('red2', { tex: 'linen', tint: '#992a1e', rough: 0.92, folds: 0.2 });
  make('cloth', { tex: 'linen', rough: 1, vary: 0.08, folds: 0.16, bump: 0.7, through: 0.75 });
  make('rope', { tint: '#a98f63', rough: 0.95, twist: 0.16 });
  make('hemp', { tint: '#87704e', rough: 1, twist: 0.05, vary: 0.3, look: 'under', low: true, lamps: 1 }); // ropes below ground, dark from hands and soot
  make('water', { tint: '#2f5a5c', rough: 0.06, ripples: 0.12 });
  make('flame', { glow: '#ffb14a', power: 9 });
  make('numeral', { rough: 0.9, tint: '#8e2a1c', vary: 0, off: 1.75, look: 'paint' });
  all.numeral.side = THREE.FrontSide; // the carved strokes are real shapes, see number() in facade.js
  // Closed stonework shows its front only. Both sides still throw shadows. Cloth, leaves of doors and thin metal keep two sides.
  for (const n of ['gateStone', 'travertine', 'travertinePlain', 'travertineBlock', 'paving', 'square', 'cippus', 'marbleWall', 'travertineUnder', 'marblePodium', 'marble', 'marblePlain', 'marbleBlock', 'marbleFloor', 'marbleGrey', 'marbleColour', 'marbleYellow', 'giallo', 'pavonazzetto', 'cipollino', 'granite', 'porphyry', 'marbleGreen', 'tuff', 'tuffBlock', 'coffer', 'brick', 'brick2', 'roof', 'plaster', 'red', 'stucco', 'stucco2', 'sand', 'timber']) { all[n].side = THREE.FrontSide; all[n].shadowSide = THREE.DoubleSide; }
  Object.assign(all.paving, { polygonOffset: true, polygonOffsetFactor: 3.5, polygonOffsetUnits: 2 }); // the marble of the corridor runs a hand's breadth into the passages, on top of their paving
  Object.defineProperty(all, 'picture', { value: get }); // a texture by file name, shared
  Object.defineProperty(all, 'make', { value: make }); // for other parts: mats.make('name', { tex: 'marble', ... })
  return all;
}
