import { LIFT } from './beam.js';
// The east gate before a bout: its two leaves stand shut and are drawn open, light comes in between them, and dust hangs in it. See docs/INTRO.md.
// makeSet(ctx) gives { begin, beat, update, end, gate(u), open, leaves }. gate(u): u runs evenly from 0 to 1 in the time the men need (3.5 to 4.5 s looks right); the weight, the
// sticking and the lag of one leaf are made here. It gives back how far the leaves really are, 0 to 1, as open does.
// Leaves drawn inwards, a gap below them over the falling ramp and how they stick are guesses (S).
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, cameraPosition, float, max, mix, mrt, mx_noise_float, positionLocal, positionView, positionWorld, smoothstep, step, uniform, uv, varying, vec3, vec4 } from 'three/tsl';

const HALF = 2, FULL = Math.PI / 2, MEET = 0.003;  // m  half the width between the posts; how far each leaf stops short of the middle
const AIM = 0.42;             // S  how far to the side the bright sand and stands reach, as a slope, seen from the gate
const LEFT = [0.145, 0.29, 1.7], SLIP = 0.54, ALONG = 0.27;  // S  light that stays with the gate shut: deep inside, what the strip of open sky before the leaves adds, over how many metres it dies; what comes in under the leaves; what the walls pass on once it stands open
const GAIN = [1.5, 3];        // S  how much more than its share a gap lets in, because the brightest sand and stands lie straight ahead; and that much more again while it is narrow
const EYE = [0.75, 2.4, 45.5]; // S  the eye opens no less and no further than this while he is inside, x beyond the last: the light grows with the gate, not with what a few rays happen to meet
const HOLD = 2.45;             // S  he has been out in the day: with the gate shut the eye stays narrower by this than the lamps would have it, so the dark stays dark
const DAZZLE = [0.95, 0.68]; // S  how much further the eye stands open than the bright stands ask for: as he passes the arch, and on the way to the marks
const OUTER = [-0.55, -1.2, -2, -3]; // m  the same before the posts, on the ramp, once the leaves stand open
const HANG = [0.8, 12], BANK = { most: 1.5, stays: 6.5, high: 0.42, runs: 6.2, pace: 1.25 }; // S  the dust that still hangs in the light when the leaves have stopped, seconds until a third of it is left; the bank that the leaves sweep up from the sill: brightness, seconds, metres high, how far in it rolls, metres a second
const SLICES = [0.12, 0.4, 0.8, 1.35, 2.1, 3.1, 4.4, 6], MOTES = 340, AIR = 0.145, MOTE = 3.2; // m  where the lit air is cut, from the opening inwards; S  brightness

// What the soft light needs to know (src/softlight.js). on: 0 in the whole game but the way in, so it costs one comparison. gap: x of the opening between the tips of the leaves, half its width, share shut, x of the posts.
const gapCentre = uniform(0);
export const gateOn = uniform(0), gateGap = uniform(new THREE.Vector4(46.3, HALF, 0, 44.37)), gateFoot = uniform(-0.1);
const lean = (t) => t.div(t.mul(t).div(AIM * AIM).add(1).sqrt()), through = (z, d, s) => lean(s.sub(z).div(d)).add(lean(s.add(z).div(d)));
// Share of the daylight in the baked grid that still arrives in the passage. 1 everywhere else.
export const gateLight = Fn(() => {
  const k = float(1).toVar();
  If(gateOn.greaterThan(0.5), () => {
    const p = positionWorld, z = p.z, g = gateGap, d = p.x.sub(g.x).max(0.3).toVar(), all = through(z, d, float(HALF)).toVar(), s = g.y.div(HALF), in_ = p.x.sub(g.w).toVar();
    const part = through(z.sub(gapCentre), d, g.y).mul(g.z.mul(GAIN[1]).add(GAIN[0])).add(s.mul(0.08)).div(all.add(0.08)).min(1), under = p.y.sub(gateFoot).max(0).div(-0.4).exp().mul(in_.max(0).div(-1.5).exp()).mul(SLIP);
    const rest = in_.max(0).div(-LEFT[2]).exp().mul(LEFT[1]).add(LEFT[0]).add(under).add(s.mul(ALONG)).min(1), here = smoothstep(-0.04, 0.03, in_).mul(smoothstep(3.75, 2.9, p.y)).mul(smoothstep(62, 58, p.x)).mul(smoothstep(8, 2.4, z.abs()));
    k.assign(mix(float(1), mix(max(part, rest), float(1), g.z.oneMinus().pow(6)), here));
  });
  return k;
});
const leanN = (t) => t / Math.sqrt(1 + (t * t) / (AIM * AIM)), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
function shareAt(p) { // the same in numbers, for the eye
  const g = gateGap.value, d = Math.max(0.3, p.x - g.x), t = (s, z = p.z) => leanN((s - z) / d) + leanN((s + z) / d), s = g.y / HALF, in_ = p.x - g.w, i = Math.max(0, in_), part = Math.min(1, (t(g.y, p.z - gapCentre.value) * (GAIN[0] + GAIN[1] * g.z) + s * 0.08) / (t(HALF) + 0.08));
  const rest = Math.min(1, LEFT[0] + LEFT[1] * Math.exp(-i / LEFT[2]) + SLIP * Math.exp(-Math.max(0, p.y - gateFoot.value) / 0.4 - i / 1.5) + s * ALONG), here = ease(-0.04, 0.03, in_) * (1 - ease(2.9, 3.75, p.y)) * (1 - ease(58, 62, p.x)) * (1 - ease(2.4, 8, Math.abs(p.z))), k = Math.max(part, rest);
  return 1 + here * (k + (1 - k) * (1 - g.z) ** 6 - 1);
}

// How a heavy leaf goes: it breaks loose with a jerk, hangs, comes unevenly, and knocks once against the wall.
const LOOSE = 0.092;
function swing(u, late) {
  if (u <= 0) return 0; if (u >= 1) return 1;
  const v = clamp((u - 0.17 - late) / (0.77 - late * 0.4)), w = v + 0.02 * Math.sin(v * Math.PI * 5) * (1 - v), k = clamp((u - 0.95) / 0.05);
  return LOOSE * ease(0, 0.06, u - late * 0.5) + (1 - LOOSE) * (0.7 * w * w * (3 - 2 * w) + 0.3 * w) - 0.013 * Math.sin(k * Math.PI) * (v >= 1 ? 1 : 0);
}

export function makeSet(ctx) {
  const { scene } = ctx, leaves = [], meshes = [], M = new THREE.Matrix4(), P = new THREE.Matrix4(), R = new THREE.Matrix4(); let on = false, now = 1, redrawn = 1, air = null, ready = true, clean = null;
  // The leaves are instances of 'interior gate', one mesh for each material, shared with the west gate. Only those on the east side are taken.
  const find = () => {
    leaves.length = meshes.length = 0;
    scene.traverse((o) => { if (!o.isInstancedMesh || o.name !== 'interior gate') return; let mine = false;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); const e = M.elements; if (e[12] < 43 || e[12] > 48 || Math.abs(e[14]) > 3) continue; mine = true;
        const wide = 1.9 * Math.hypot(e[0], e[2]), half = wide / 2 + 0.03, x = e[12] - half; leaves.push({ o, i, was: M.clone(), x, z: e[14], y: e[13], high: 3 * e[5], wide: half * 2 - 0.03, side: Math.sign(e[14]), stretch: (Math.abs(e[14]) - MEET - 0.03) / wide }); }
      if (mine) meshes.push({ o, ball: o.boundingSphere?.clone() ?? null }); });
    return leaves.length > 0;
  };
  const turn = (l, f) => { // f: 0 shut, 1 open. A shut leaf is 7 cm in the metre wider, so that the two meet; it loses that on the way, when nobody can measure it
    const a = (1 - f) * FULL * l.side, k = 1 + (l.stretch - 1) * (1 - ease(0.35, 1, f)); P.makeTranslation(-l.x, 0, -l.z); M.multiplyMatrices(P, l.was); // the leaf runs along x from the post
    const e = M.elements; e[0] *= k; e[4] *= k; e[8] *= k; e[12] = 0.03 + (e[12] - 0.03) * k; R.makeRotationY(a); M.premultiply(R); P.makeTranslation(l.x, 0, l.z); M.premultiply(P); return M;
  };
  const place = (u) => {
    let same = 0, n = 0, gap = 0, tip = 0, mid = 0; for (const l of leaves) { const f = swing(u, l.side > 0 ? 0 : 0.063), k = 1 + (l.stretch - 1) * (1 - ease(0.35, 1, f)), a = (1 - f) * FULL, long = 0.03 + (l.wide - 0.03) * k; l.f = f; l.tx = l.x + long * Math.sin(FULL - a); l.tz = l.z - l.side * long * Math.sin(a); l.o.setMatrixAt(l.i, f >= 1 ? l.was : turn(l, f)); same += f; n++; gap += l.side * l.tz; tip += l.tx; mid += l.tz; }
    // The oak stop overlaps the joint. Only the clear aperture admits light.
    for (const { o } of meshes) o.instanceMatrix.needsUpdate = true; if (!n) return 1; now = same / n; gapCentre.value = mid / n; const f = leaves[0]; gateGap.value.set(tip / n, now >= 1 ? HALF : Math.max(0, gap / n - MEET - 0.034 * (1 - now)), 1 - now, f.x); gateFoot.value = f.y - 0.36; return now;
  };
  // Under the awning the sun never reaches the gate, and the whole building is dear to draw: the still maps are drawn anew only without it, when the leaves start, half way and at the end.
  const shadows = (force) => { if (ctx.awningOn?.value) return; const s = now >= 1 ? 1 : now > 0.5 ? 0.5 : 0; if (s !== redrawn || force) { redrawn = s; ctx.redrawShadows?.(); } };

  // the eye: a shut gate hides the bright sand behind it, and what lies in the passage is darker than the grid says
  const block = (ray) => { const o = ray.origin, d = ray.direction; for (const l of leaves) { const ex = l.tx - l.x, ez = l.tz - l.z, det = d.x * ez - d.z * ex; if (Math.abs(det) < 1e-6) continue; const ax = l.x - o.x, az = l.z - o.z, t = (ax * ez - az * ex) / det, s = (ax * d.z - az * d.x) / det, y = o.y + d.y * t; if (t > 0 && s > 0 && s < 1 && y > l.y && y < l.y + l.high) return o.x > l.x ? 0.012 : 0.08; } return null; };
  const watch = () => { const g = ctx.light; if (!g?.at || clean) return; const at = g.at, own = Object.hasOwn(g, 'at'); g.at = (p) => { const v = at(p), k = shareAt(p); v.sky *= k; v.bounce *= k; if (p.x > gateGap.value.w && p.x < 62 && Math.abs(p.z) < 9 && p.y < 3.8) v.bounce += (HOLD - 1) * (1 - now ** 3) * (v.sky + v.bounce + v.lamp); /* lamp counts about as much, see exposure.js */ return v; }; g.gate = block; g.eye = [...EYE, 0, 0, 0, 0]; clean = () => { if (own) g.at = at; else delete g.at; delete g.gate; delete g.eye; clean = null; }; };

  try { air = makeAir(); scene.add(air.mesh); if (ctx.warm) { ready = false; Promise.resolve(ctx.warm(air.mesh)).finally(() => { ready = true; }); } } catch (e) { console.warn('No dust in the gate:', e.message); }
  // The door has a first catch, a long sweep and two separate stops.
  // Emit from the free edges, once per leaf (each has several materials).
  let previous = 0, lastCloud = 0, stop = 0, stage = 0;
  function reveal(dt, S) {
    const out = S?.at ?? 0;
    if (S?.beat === 'call' && !S.short && S.t >= LIFT+.36 && !(stop & 4)) {
      stop |= 4;
      const dust = ctx.arena?.dust;
      if (dust?.puff && dust.now) for (const z of [-1.28,-.42,.42,1.28]) {
        dust.puff(dust.now.value,44.61,1.18,z,.09,z*.04,.075,.14);
      }
    }
    const gap = gateGap.value.y;
    const slit = ease(.02, .16, gap) * (1 - ease(.22, 1.16, gap));
    if (clean && ctx.light.eye) {
      // Only a player looking into the opening should see the glare.
      const forward = ctx.camera?.matrixWorld?.elements?.[8] ?? 1;
      const facing = ease(.25, .92, forward);
      const arch = ease(.34, .54, out) * (1 - ease(.57, .81, out));
      // Once both leaves clear, meter the stands before reaching the arch.
      // Release the bias on the sand or when looking back at the crew.
      const x = ctx.camera?.position?.x ?? 53;
      ctx.light.eye[5] = facing * ease(.46,.96,now) * ease(40,46,x);
      // On the sand the near half lies in the shade of the house. The eye that
      // has just come out of the dark sees into it, and lets the far stands glow.
      const outside = 1 - ease(42.5,46,x), used = ease(31,41,x);
      ctx.light.eye[6] = now * outside * (DAZZLE[1] + (DAZZLE[0] - DAZZLE[1]) * used) * ease(4,14,x);
      ctx.light.eye[3] = (slit * (1 - ease(.35, .63, out)) + .44 * arch * now) * facing;
      ctx.light.eye[4] = now * ease(.05, .72, out);
    }
    if (S?.beat === 'call' && now > previous && now - previous < .35) {
      const loose = previous < .035 && now >= .035, sweep = now - lastCloud >= .14;
      let seen = 0;
      for (const leaf of leaves) {
        const bit = leaf.side > 0 ? 1 : 2;
        if (seen & bit) continue;
        seen |= bit;
        const hit = leaf.f > .982 && !(stop & bit);
        if (hit) stop |= bit;
        if (loose || sweep || hit) {
          // The gate stands on the ramp, well above the arena dust's
          // normal birth height. Draw from its existing particle pool.
          const dust = ctx.arena?.dust, y = -.67 + 1.05 * clamp((leaf.tx - 41.3) / 5.7);
          const count = hit ? 3 : loose ? 2 : 1;
          if (dust?.now) for (let j = 0; j < count; j++) {
            dust.puff(dust.now.value, leaf.tx - .085 * j, y + .045, leaf.tz - leaf.side * .05 * j,
              hit ? -.34 : .46, leaf.side * (hit ? -.56 : .35), (hit ? .19 : loose ? .13 : .09) + j * .018, .22 + .13 * j);
          }
        }
      }
      if (sweep) lastCloud = now;
    }
    previous = now;
    // The animation must also play with audio disabled. Use physical
    // milestones so waiting in the arch never repeats a call.
    const next = out >= .85 ? 3 : out >= .42 && now > .8 ? 2 : now >= .26 ? 1 : 0;
    if (next > stage) {
      stage = next;
      // A regular pair draws more people to their feet than two
      // newcomers. Leave room for the herald to elicit the larger cheer.
      const p = S?.profile;
      const known = clamp(Math.max(p?.fame ?? 0, p?.rivalFame ?? 0) + (p?.meetings ? .1 : 0));
      const strength = stage === 1 ? .2 + .24*known : stage === 2 ? .4 + .31*known : .44 + .36*known;
      ctx.crowd?.react?.(stage === 1 ? 'clap' : stage === 2 ? 'cheer' : 'stand',
        strength, [44.37, 1.5, 0], false, true);
    }
    if (air) {
      // Cull all translucent slices as soon as the pair clears the arch.
      air.mesh.visible = ready && out < .99 && gap > 0;
      if (air.mesh.visible) air.move(dt, now, out, slit);
    }
  }
  const set = {
    get open() { return now; }, get aperture() { return gateGap.value.y; }, leaves, // while it runs, each leaf: x, z of its post, tx, tz of its free edge, side -1 or 1; for the men who draw it
    begin() { if (on) return; if (!find()) return; on = true; previous = lastCloud = stop = stage = 0; air?.reset(); for (const { o, ball } of meshes) if (ball) o.boundingSphere.radius += 2.5; watch(); gateOn.value = 1; redrawn = 1; place(0); shadows(); },
    beat() {},
    gate(u) { if (!on) return 1; place(clamp(+u || 0)); shadows(); return now; },
    update(dt, S) { if (on && dt > 0) reveal(dt, S); },
    end() { if (!on) return; on = false; clean?.(); gateOn.value = gapCentre.value = 0; for (const l of leaves) l.o.setMatrixAt(l.i, l.was); for (const { o, ball } of meshes) { o.instanceMatrix.needsUpdate = true; if (ball) o.boundingSphere.copy(ball); } now = 1; gateGap.value.z = 0; gateGap.value.y = HALF; shadows(); if (air) air.mesh.visible = false; },
  };
  return set;
}

// Lit air: a few upright slices behind the opening, each showing the light that spreads from it, and motes that light up when they drift into it. One mesh, one draw.
function makeAir() {
  const pos = [], at = [], kind = [], index = [], quad = (p, k) => { const i = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(...p); at.push(a, b); kind.push(...k); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  SLICES.forEach((d, i) => quad([d, 1.5, 0], [0, ((SLICES[i + 1] ?? 8) - (SLICES[i - 1] ?? 0)) / 2, i])); OUTER.forEach((d, i) => quad([d, 1.2, 0], [0, 0.8, i + 9])); for (let i = 0; i < MOTES; i++) quad([r() ** 1.4 * 8, r() * 2.6, (r() - 0.5) * 3.8], [1, 0.0012 + 0.0022 * r() ** 3, r() * 100]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 3)); g.setIndex(index);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), k = attribute('kind', 'vec3'), clock = uniform(0), drift = uniform(0), power = uniform(0), hang = uniform(0), bank = uniform(0), front = uniform(0), base = positionLocal, u = uv(), mote = k.x;
  const gust = uniform(0);
  const s = k.z, wave = (a, b) => clock.mul(a).add(s.mul(b)).sin(), p = vec3(base.x.add(drift).add(wave(0.23, 1.7).mul(0.12)).mod(8), base.y.add(wave(0.31, 2.3).mul(0.1).add(gust.mul(wave(2.1, 4.7).mul(.08).add(.11)))).add(clock.mul(-0.012)).mod(2.6).add(0.15), base.z.add(wave(0.19, 3.1).mul(0.16).add(wave(1.7, 2.08).mul(gust).mul(.14)))), spot = vec3(p.x.add(gateGap.x), p.y, p.z);
  const to = cameraPosition.sub(spot).toVar(), far = to.length().max(0.05), n = to.div(far), side = vec3(n.z, 0, n.x.negate()).normalize(), size = k.y.max(far.mul(0.0009)), card = spot.add(side.mul(u.x).add(n.cross(side).mul(u.y)).mul(size));
  m.positionNode = mix(vec3(base.x.add(gateGap.x), base.y.add(u.y.mul(1.7)), u.x.mul(3.4)), card, mote);
  const faint = varying(mix(float(1), k.y.div(size).pow(2).mul(wave(0.9, 5.3).mul(0.35).add(0.65)), mote)), w = positionWorld, d = w.x.sub(gateGap.x).max(0.05).toVar(), lit = through(w.z.sub(gapCentre), d, gateGap.y).mul(d.mul(-0.22).exp()).toVar();
  const way = w.z.sub(gapCentre).div(d.add(0.25)), up = w.y.sub(1.3).div(d.add(0.7)), rays = mx_noise_float(vec3(way.mul(mix(9, 1.6, gateGap.y.div(HALF).mul(2.2).min(1))), up.mul(2.2), clock.mul(0.07))).mul(0.9).add(mx_noise_float(vec3(w.xy.mul(1.1), w.z.mul(1.6).add(clock.mul(0.06)))).mul(0.35)).add(0.75).max(0.1);
  // Break the shaft into a bright centre and a feathered halo. The
  // width follows the physical gap, including the late second leaf.
  const penumbra = d.mul(.32).add(.095);
  const beam = smoothstep(penumbra, 0, w.z.sub(gapCentre).abs().sub(gateGap.y));
  const slice = lit.mul(beam.mul(.63).add(.54)).mul(k.y).mul(rays).mul(AIR).mul(smoothstep(2.85, 2.1, w.y)).mul(smoothstep(1.95, 1.2, w.z.abs())).mul(max(smoothstep(0.35, 0.9, w.y), smoothstep(2.6, 1.2, d))), grain = lit.mul(faint).mul(MOTE).mul(smoothstep(1, 0.2, u.length()));
  // What hangs there afterwards has no rays: wide, slow swathes, thicker towards the floor.
  const swathe = mx_noise_float(vec3(w.x.mul(0.4).add(clock.mul(0.05)), w.y.mul(0.75).sub(clock.mul(0.035)), w.z.mul(0.55).add(k.z.mul(0.21)))).mul(0.55).add(0.62).max(0.1);
  const mist = lit.mul(swathe).mul(k.y.min(1.1)).mul(AIR).mul(smoothstep(3.1, 1.2, w.y)).mul(smoothstep(1.95, 0.9, w.z.abs())).mul(smoothstep(-3.6, -1.4, base.x)).mul(smoothstep(0.1, 0.9, w.y.sub(w.x.sub(41.3).div(5.7).clamp(0, 1).mul(1.05).sub(0.67))));
  // What the leaves sweep up rolls in low over the floor, lit from behind, and thins out where its front has not come yet.
  const high = w.y.sub(w.x.sub(41.3).div(5.7).clamp(0, 1).mul(1.05).sub(0.67)), roll = mx_noise_float(vec3(w.x.mul(0.8).sub(front.mul(0.8)), high.mul(1.7).sub(clock.mul(0.22)), w.z.mul(1.15).add(k.z.mul(0.37)))).mul(0.85).add(0.5).max(0);
  const low = lit.mul(roll).mul(high.max(0).div(-BANK.high).exp()).mul(smoothstep(0.02, 0.3, high)).mul(smoothstep(front, front.sub(2.2), w.x.sub(44.37))).mul(smoothstep(1.95, 1.3, w.z.abs())).mul(AIR).mul(k.y.min(1.1));
  m.colorNode = vec3(0); m.emissiveNode = mix(vec3(.98,.92,.84), vec3(1,.79,.53), mote).mul(mix(slice.mul(power).mul(step(0, base.x)), grain.mul(power.max(hang)), step(0.5, mote)).add(vec3(1, .9, .74).mul(mist.mul(hang).add(low.mul(bank))).mul(mote.oneMinus()))).mul(mix(1, gateGap.y.div(HALF).pow(3), step(base.x, 0))).mul(smoothstep(0.35, 1.6, positionView.length())); m.mrtNode = mrt({ share: vec4(0) }); // the second picture stays as it is, see NOTES.md
  const mesh = new THREE.Mesh(g, m); mesh.name = 'light in the gate'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 4; mesh.castShadow = mesh.receiveShadow = false;
  let was = 0, draught = 0.05, still = 0; return { mesh,
    reset() { was = clock.value = drift.value = gust.value = power.value = hang.value = bank.value = front.value = still = 0; draught = .05; },
    move(dt, open, out, slit) { clock.value += dt; const fast = dt > 0 ? Math.min(1, Math.abs(open - was) / dt) : 0; was = open; draught += (0.05 + fast * 1.65 + slit * .25 - draught) * Math.min(1, dt * 1.5); gust.value = Math.min(1, draught); drift.value = (drift.value + draught * dt) % 8; power.value = ease(0, .065, gateGap.value.y) * (1 + .19 * slit) * Math.min(3, 0.95 / (gateGap.value.y + 0.15)) * (1 - 0.3 * ease(0.5, 1, open));
      if (open > .97) still += dt; const gone = 1 - ease(0.62, 0.98, out);
      power.value *= Math.exp(-still / 1.6) * gone; hang.value = ease(.3, .97, open) * HANG[0] * Math.exp(-still / HANG[1]) * gone;
      if (open > .03) front.value += (BANK.runs - front.value) * Math.min(1, dt * BANK.pace / BANK.runs * 2);
      bank.value += ((fast > .02 ? BANK.most * Math.min(1, fast * 4) : 0) - bank.value) * Math.min(1, dt / (fast > .02 ? .5 : BANK.stays)); if (gone < 1) bank.value *= Math.max(0, 1 - (1 - gone) * dt * 3); } };
}
