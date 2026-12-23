// What the house does while a man's life is decided: cloths are waved for him, two parties shout against each other, it falls silent for the box, and follows the winner round.
// A-later  Martial 12.28 (about AD 101): when release was asked for the wounded Myrinus, Hermogenes stole four napkins; so cloths were waved to ask for a release. How many, how long and by whom is S, and so is every number here.
// One draw call: an arm and a strip of cloth for about every third person, at the seats of crowd.js. Who waves is worked out in the shader: each has a threshold, and a few steps
// ("the share is now this much, told outwards from here at that speed") say when it is passed. The processor only adds a step now and then, so nothing runs for each person.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, color, float, max, mix, normalView, positionLocal, positionWorld, screenSize, smoothstep, step, uniform, uniformArray, varying, vec3, vec4 } from 'three/tsl';
import { softLight, evidence, GRADE } from '../materials.js';
import { sunDirection } from '../sun.js';
import { WHO, FLAG } from '../crowd_seats.js';
import { locate, point } from '../plan.js';
import { D } from '../seating.js';
import { BOX } from '../fight/bout.js';

const MOST = 11900, TRIANGLES = 5;       // under 60,000 triangles together
const LONG = 0.52, WIDE = 0.4, ARM = 0.62; // S  m  a napkin, held by one corner, and the arm that holds it
const LEAST = 3.4, GROW = 2.1;           // points: no cloth is drawn narrower than this, but at most so many times its size
const STEPS = 6, WAVE = 85;              // m/s, as the reactions of crowd.js
const SECTORS = 24, BINS = 20, TAU = Math.PI * 2;
const NEVER = new Set(['attendant', 'guard', 'vestal', 'emperor', 'court', 'soldier']); // they are on duty, or it is not theirs to ask
const LINEN = [0xf6f0e2, 0xefe6d2, 0xf8f4ea, 0xe6dabf, 0xddcda8], DYED = [0xb5573f, 0xc79a4a, 0x7d8f86, 0x9a6a58, 0xb98a5c]; // dyed ones only high up, among the poor and the women
const ARENA_SHOUT = 26;                  // m  how far from the winner on his lap people rise and wave
const fr = (v) => v - Math.floor(v), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Thin linen: what the sun does not send back it lets through, so a cloth against the light is bright too.
class Thin extends THREE.PhysicalLightingModel {
  constructor(through) { super(); this.through = through; }
  direct(input, builder) { super.direct(input, builder); input.reflectedLight.directDiffuse.addAssign(input.lightColor.mul(input.lightDirection.dot(normalView).negate().saturate()).mul(this.through).div(Math.PI)); }
}
// Smooth noise round the oval: neighbours are of one mind.
function minds(seed) {
  const R = (a, b) => fr(Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453), s = (t) => t * t * (3 - 2 * t);
  return (u, v, n) => { const x = u * n, i = Math.floor(x), j = Math.floor(v), f = s(x - i), g = s(v - j), at = (a, b) => R(((a % n) + n) % n + n * 13, b); return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
}

function makeCloths(ctx) {
  const { people, rows, poseNode, clock } = ctx.crowd, can = []; people.forEach((p, i) => { if (!NEVER.has(WHO[p.who]) && !(p.flags & FLAG.stand)) can.push(i); });
  const keep = Math.min(1, MOST / can.length / 1.01), who = can.filter((i) => fr(Math.sin(i * 12.9898) * 43758.5453) < keep).slice(0, MOST), N = who.length, W = 24, A = new Float32Array(N * W), c = new THREE.Color();
  who.forEach((i, n) => { const p = people[i], k = n * W, h = (q) => fr(Math.sin(i * q) * 24634.6345), high = /poor|woman/.test(WHO[p.who]), l = high && h(3.11) < 0.2 ? DYED : LINEN, t = c.setHex(l[(h(5.77) * l.length) | 0]).multiplyScalar(0.94 + 0.1 * h(7.3)); A.set(rows.subarray(i * 16, i * 16 + 16), k); A.set([1, h(1.7), h(2.3), h(9.1), t.r, t.g, t.b, h(4.9)], k + 16); });
  const ib = new THREE.InstancedInterleavedBuffer(A, W), J = [0, 1, 2, 3, 4, 5].map((k) => attribute(`h${k}`, 'vec4')), g = new THREE.InstancedBufferGeometry();
  // x: across, -1 to 1. y: along the cloth, 0 in the hand. z: 1 for the arm
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, -1, 1, 0, 1, 1, 0, -1, 0, 1, 1, 0, 1, 0, 1, 1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(27).fill(0.577), 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 6, 7, 8]);
  J.forEach((_, k) => g.setAttribute(`h${k}`, new THREE.InterleavedBufferAttribute(ib, 4, k * 4))); g.instanceCount = N;

  // ---- the steps. a: x, z, start, speed. b: share, scatter in seconds
  const far = () => new THREE.Vector4(0, 0, -1e5, WAVE), sa = Array.from({ length: STEPS }, far), sb = sa.map(() => new THREE.Vector4()), SA = uniformArray(sa, 'vec4'), SB = uniformArray(sb, 'vec4'), hot = uniform(new THREE.Vector4(0, 0, 0, 1)), turn = uniform(0), zest = uniform(1), S = sunDirection();
  const vC = varying(vec4(0), 'mC'), vU = varying(vec4(0), 'mU'), vN = varying(vec3(0, 1, 0), 'mN'), [j0, j1, j2, j3, j4, j5] = J, m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, side: THREE.DoubleSide }); m.name = 'house cloths';
  m.positionNode = Fn(() => {
    const seat = j0.xyz, thr = j4.x, own = j4.y, h = j4.z, h2 = j4.w, up = float(0).toVar(), P = seat.toVar(), nn = vec3(0, 1, 0).toVar(), arm = positionLocal.z.toVar(), col = vec4(0).toVar(), shape = vec4(0).toVar();
    // those who care most begin, the others are carried along by them
    Loop(STEPS, ({ i }) => { const a = SA.element(i), b = SB.element(i), start = a.z.add(seat.xz.sub(a.xy).length().div(a.w)).add(b.y.mul(own.mul(0.55).add(thr.mul(0.45)))), k = smoothstep(0, h2.mul(0.35).add(0.35), clock.sub(start)); up.assign(mix(up, step(thr, b.x), k)); });
    const near = hot.z.mul(smoothstep(hot.w.mul(0.45), hot.w, seat.xz.sub(hot.xy).length()).oneMinus()); up.assign(max(up, smoothstep(own, own.add(0.12), near))); // for the winner all are of one mind
    up.mulAssign(smoothstep(-0.99, -0.8, clock.mul(h.mul(0.5).add(0.6)).add(own.mul(40)).sin()).mul(0.75).add(0.25)); // an arm gets tired and sinks for a moment
    If(up.greaterThan(0.02), () => {
      const to = cameraPosition.sub(seat.add(vec3(0, 1.4, 0))).toVar(), dist = to.length().toVar(), f = to.div(dist).toVar(), size = j1.y, code = poseNode(j0, j1, j2, j3).toVar(), stands = step(4.5, code).mul(step(code, 5.5));
      const px = dist.div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y).mul(0.5)), big = px.mul(LEAST / WIDE).clamp(1, GROW).toVar();
      const F = vec3(j0.w.sin(), 0, j0.w.cos()).toVar(), R = vec3(F.z, 0, F.x.negate()).toVar(), side = step(0.35, h).mul(2).sub(1), w = turn.mul(h2.mul(0.5).add(0.75)).add(own.mul(6.283)).toVar(), swing = zest.mul(h.mul(0.35).add(0.4)).toVar();
      // the arm: from the lap forward and up, then to and fro over the head
      const root = seat.add(vec3(0, mix(0.98, 1.42, stands), 0).mul(size)).add(R.mul(side.mul(0.17))).toVar(), lift = mix(float(-0.9), float(1.5), up).toVar(), lean = w.sin().mul(swing).mul(up).sub(side.mul(0.1)).toVar(), way = F.mul(lift.cos()).add(vec3(0, lift.sin(), 0)).add(R.mul(lean)).normalize().toVar(), hand = root.add(way.mul(size.mul(ARM))).toVar();
      // the cloth trails behind the hand and turns over at each end of the swing
      const s = positionLocal.y, lag = w.sub(s.mul(1.15)), dir = R.mul(lag.cos().negate().mul(swing.mul(0.8).add(0.2))).add(vec3(0, lag.sin().abs().mul(swing).mul(1.1).sub(0.42), 0)).add(F.mul(w.mul(2).sub(s.mul(2.6)).add(h.mul(6)).sin().mul(0.35).add(0.12))).normalize().toVar();
      const across0 = F.cross(dir).toVar(), roll = w.mul(1).sub(s.mul(1.9)).add(h2.mul(6)).sin().mul(0.42), across = across0.normalize().mul(roll.cos()).add(F.mul(roll.sin())).normalize().toVar(), wide = mix(float(0.14), float(1), s.mul(s.oneMinus()).mul(0.9).add(s)).mul(WIDE / 2).mul(big).mul(up.mul(0.6).add(0.4)), cloth = hand.add(dir.mul(s.mul(LONG).mul(big))).add(across.mul(positionLocal.x.mul(wide)));
      const flat = vec3(f.z, 0, f.x.negate()).normalize(), sleeve = mix(root, hand.add(way.mul(0.04)), s).add(flat.mul(positionLocal.x.mul(0.055)));
      P.assign(mix(cloth, sleeve, arm)); nn.assign(mix(dir.cross(across).normalize(), f, arm)); nn.mulAssign(step(0, nn.dot(f)).mul(2).sub(1));
      P.addAssign(f.mul(smoothstep(14, 30, dist).mul(0.45))); // the far figures are pictures that stand a little nearer to the eye
      col.assign(vec4(mix(j5.rgb.mul(roll.mul(0.07).add(0.97)), vec3(0.43, 0.25, 0.155).mul(j3.x), arm), arm)); shape.assign(vec4(positionLocal.x, s, h.mul(6.283).add(w.mul(0.35)), smoothstep(px.mul(4), px.mul(9), float(0.1)).mul(arm.oneMinus())));
    });
    vC.assign(col); vU.assign(shape); vN.assign(nn); return P;
  })();
  // soft folds that fan out of the hand, and a hem that is not straight; both only where they can be seen
  const [ux, us, uq, fine] = [vU.x, vU.y, vU.z, vU.w], fold = ux.mul(6.5).add(ux.mul(ux).mul(2)).add(uq).add(us.mul(1.3)).sin().mul(0.5).add(ux.mul(13).sub(uq.mul(1.7)).sin().mul(0.22)), hem = ux.abs().pow(4).mul(us.mul(0.8).add(0.2)).add(us.pow(5).mul(0.8)).add(ux.mul(4.5).add(uq).sin().mul(us).mul(0.3));
  m.maskNode = hem.mul(fine).lessThan(0.92);
  const n = vN.normalize(), shown = mix(vC.rgb.mul(fold.mul(mix(0.1, 0.36, fine)).mul(vC.w.oneMinus()).add(1)), color(GRADE[3]).mul(0.9), evidence.mul(0.82)); m.normalNode = cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();
  m.colorNode = shown; m.emissiveNode = shown.mul(softLight(ctx.light, 0.3, n).light.div(Math.PI)).mul(vC.w.mul(-0.75).add(1.75)); /* light comes through it from both sides, and nothing stands over it */ m.receivedShadowPositionNode = positionWorld.add(vec3(...S).mul(0.35)); m.setupLightingModel = () => new Thin(shown.mul(vC.w.mul(-0.6).add(0.62)));
  const mesh = new THREE.Mesh(g, m); mesh.name = 'house cloths'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false; ctx.scene.add(mesh);

  // ---- who is of which mind. Ranked, so that the share of cloths in the air is the share that is asked for
  const T = who.map((i) => { const p = people[i]; return { u: p.phi / TAU, v: p.s / 9, i }; }), order = new Uint32Array(N), score = new Float32Array(N), sectors = Array.from({ length: SECTORS }, () => ({ n: 0, x: 0, y: 0, z: 0, bins: new Float32Array(BINS + 1) }));
  for (const p of T) { const q = people[p.i], s = sectors[Math.floor(p.u * SECTORS) % SECTORS]; s.n++; s.x += q.x; s.y += q.y + 1; s.z += q.z; } for (const s of sectors) { s.at = [s.x / s.n, s.y / s.n, s.z / s.n]; }
  function shuffle(seed) { const M = minds(seed); for (let k = 0; k < N; k++) { const p = T[k]; order[k] = k; score[k] = M(p.u, p.v * 0.4, 5) * 0.8 + M(p.u, p.v * 1.2 + 7, 22) * 0.34 + M(p.u, p.v * 4 + 31, 90) * 0.14 + A[k * W + 17] * 0.42; } order.sort((a, b) => score[a] - score[b]); for (const s of sectors) s.bins.fill(0);
    for (let r = 0; r < N; r++) { const k = order[r], t = (r + 0.5) / N, s = sectors[Math.floor(T[k].u * SECTORS) % SECTORS]; A[k * W + 16] = t; for (let b = Math.ceil(t * BINS); b <= BINS; b++) s.bins[b] += 1 / s.n; } ib.needsUpdate = true; }
  const o = { mesh, count: N, sectors, zest, hot, turn, last: -1e5,
    shuffle, clear() { sa.forEach((a, i) => { a.set(0, 0, -1e5, WAVE); sb[i].set(0, 0, 0, 0); }); hot.value.z = 0; mesh.visible = false; o.level = 0; },
    // from now on `level` of them wave; told outwards from `at`; everybody takes up to `scatter` seconds more
    set(level, at = [0, 0, 0], scatter = 1.6, speed = WAVE) { const a = sa.shift(), b = sb.shift(); a.set(at[0], at[2], clock.value + 0.05, speed); b.set(level, scatter, 0, 0); sa.push(a); sb.push(b); o.level = level; o.last = clock.value + scatter + 190 / speed + 1; if (level > 0) mesh.visible = true; },
    rest() { if (mesh.visible && !o.level && hot.value.z < 0.01 && clock.value > o.last) mesh.visible = false; } };
  return o;
}

export function makeHouse(ctx) {
  let cloths = null, asked = false, E0 = null, now = 0, bouts = 0, beat = '', since = 0, told = false, said = -1, turnAt = 0, turnOf = 1, shout = 0, energy = 0.7, lastStep = -9, stir = 0, quiet = 0, own = false; const later = [], parties = [], soon = (t, f) => later.push([now + t, f]);
  // Made once, as soon as the audience is there (it is loaded after the fight), and prepared before anybody sees it.
  const build = () => { if (cloths || asked || !ctx.crowd?.poseNode) return; asked = true; try { cloths = makeCloths(ctx); cloths.shuffle(3); const m = cloths.mesh; if (ctx.warm) { m.visible = true; /* what is hidden is not prepared; nobody waves yet, so nothing is seen */ ctx.warm(m).then(() => { if (!E0) m.visible = false; }); } } catch (e) { console.warn('ending: cloths', e); } };
  ctx.updates?.push(build);
  const react = (kind, k, at, patch) => ctx.crowd?.react?.(kind, clamp(k), at, patch), boutOf = () => E0?.bout, share = () => { const s = boutOf()?.share; return Number.isFinite(s) ? clamp(s) : 0.5; }, box = () => { const a = ctx.ending?.part?.('box')?.at; return a ?? BOX; };
  const set = (l, at, sc, sp) => { cloths?.set(l, at, sc, sp); lastStep = now; }, winner = () => { const b = boutOf(), w = b?.winner; return (typeof w === 'number' ? b.fighters?.[w]?.man : null) ?? E0?.me?.man; }, loser = () => { const b = boutOf(), w = b?.loser; return typeof w === 'number' ? b.fighters?.[w]?.man : null; };
  // the seats next to a man on the sand
  const beside = (m, s = 7) => { const q = locate(m.x, m.z); return point(q.phi, D(s), 3); };

  // ---- the parties: the third of the bowl that wants him to live most, and the one that wants it least
  const wish = (n, s) => { const b = n.bins, x = s * BINS, i = Math.min(BINS - 1, Math.floor(x)); return b[i] + (b[i + 1] - b[i]) * (x - i); }, round = (i) => (i + SECTORS) % SECTORS;
  function count(s) {
    parties.length = 0; if (!cloths) return; const l = cloths.sectors, f = l.map((_, i) => (wish(l[round(i - 1)], s) + 2 * wish(l[i], s) + wish(l[round(i + 1)], s)) / 4);
    const pick = (sign) => { const best = []; for (const i of l.map((_, i) => i).sort((a, b) => sign * (f[b] - f[a]))) { if (best.every((j) => Math.min(round(i - j), round(j - i)) > 4)) best.push(i); if (best.length > 1) break; } return best; };
    for (const i of pick(1)) parties.push({ at: l[i].at, want: 'let go', k: 0, f: f[i] * clamp(s * 1.8) }); for (const i of pick(-1)) parties.push({ at: l[i].at, want: 'against', k: 0, f: (1 - f[i]) * clamp((1 - s) * 1.8) });
  }
  const loud = () => { for (const p of parties) p.k = beat === 'house' ? clamp(p.f * (((p.want === 'let go') === (turnOf > 0)) ? 0.55 + 0.45 * shout : 0.5 - 0.15 * shout)) : 0; };
  const party = (want) => { const l = parties.filter((p) => p.want === want); return l.length > 1 && Math.random() < 0.35 ? l[1] : l[0]; };

  function answer(yes) {
    if (told) return; told = true; const at = box(); quiet = 0; shout = 1;
    if (yes) { energy = 1.25; set(1, at, 0.9); react('cheer', 1, at); soon(0.5, () => react('stand', 0.55, at)); soon(5, () => set(0.35, at, 3.5)); soon(8.5, () => set(0, at, 4)); }
    else { const s = share(); set(0, at, 2.5); energy = 0.4; if (s > 0.5) { react('groan', 0.6 + 0.4 * s, at); soon(1.2, () => react('stand', (s - 0.5) * 0.8, at)); } else { react('cheer', 0.35 + 0.5 * (0.5 - s), at); } if (s > 0.25 && s < 0.75) soon(0.6, () => { const p = party(s > 0.5 ? 'against' : 'let go'); if (p) react(s > 0.5 ? 'cheer' : 'groan', 0.8, p.at, true); }); quiet = now + 3.2; }
  }
  const BEATS = {
    fall() { soon(1.1, () => react('stand', 0.6, at0())); }, // the first roar comes with the fall itself, src/arena.js; this is the second, when they have seen who it is
    appeal() { set(0, [0, 0, 0], 1); const a = locate(loser()?.x ?? 0, loser()?.z ?? 0).phi; for (let i = 0; i < 4; i++) soon(0.1 + i * 0.55, () => react('groan', 0.45, point(a + (i * TAU) / 4 + 0.5, D(14), 6), true)); }, // the murmur goes round
    house() { const s = share(); said = -1; energy = 0.8; count(s); react('stand', 0.3 + 0.8 * Math.abs(s - 0.5), party(s > 0.5 ? 'let go' : 'against')?.at ?? null); turnAt = now + 1.1; turnOf = s > 0.5 ? 1 : -1; shout = 1; },
    box() { const at = box(); react('hush', 1, at); energy = 0.35; set(share() * 0.07, at, 1.7); quiet = now + 3; }, // a few keep theirs up
    answer() { soon(0.9, () => { const b = boutOf(); if (b && b.released !== undefined && b.released !== null && /answer|mercy|refus/.test(beat)) answer(!!b.released); }); },
    mercy() { answer(true); }, refusal() { answer(false); }, offer() { still(); }, order() { still(); },
    doubt() { still(); react('groan', 0.4, at0()); ctx.ending?.part?.('box')?.act?.('look'); }, // a breath goes round, then nothing: he does not strike
    blow() { quiet = 0; set(0, [0, 0, 0], 0.5); react('groan', 0.6, at0()); soon(0.35, () => react('stand', 0.3, at0())); soon(1.6, still); },
    dead() { quiet = 0; soon(3.2, () => { for (let i = 0; i < 2; i++) react('groan', 0.3, point(Math.random() * TAU, D(16), 8), true); }); }, // the hush runs out: those who stood sit down, low talk begins
    palm() { quiet = 0; const at = at0(true); react('clap', 0.85, at); soon(1.4, () => react('cheer', 0.5, at)); }, lap() { quiet = 0; stir = 0; energy = 1.05; }, way() { stir = now + 2; }, gate() {},
  };
  const at0 = (win) => { const m = win ? winner() : loser() ?? winner(); return m ? [m.x, 0, m.z] : null; }, still = () => { react('hush', 1, box()); set(0, [0, 0, 0], 0.8); quiet = now + 3; };
  function enter(name) { if (name === beat) return; beat = name; since = now; try { BEATS[name]?.(); } catch (e) { console.warn('ending: house', name, e); } }
  // as long as the course tells no beats of its own, the older events stand for them
  const OLD = { appeal: 'fall', hush: 'appeal', clamour: 'house', box: 'box', order: 'order', blow: 'blow', fall: 'dead', palm: 'palm', gone: 'gate' };

  // ---- each moment
  function shouting() { // the house: cloths rise with its share; where it is divided the two sides answer each other
    const s = share(); if (Math.abs(s - said) > 0.025 && now - lastStep > 0.95) { const from = party('let go')?.at; count(s); set(s, from ?? [0, 0, 0], said < 0 ? 1.9 : 1.4, 75); said = s; }
    if (now < turnAt) return; const split = s > 0.27 && s < 0.73, both = split || Math.random() < 0.25; if (both) turnOf = -turnOf; else turnOf = s > 0.5 ? 1 : -1; shout = 1; turnAt = now + (split ? 1.5 : 1.9) + Math.random() * 0.5;
    if (turnOf > 0) { const p = party('let go'); energy = 1.3; if (p) react('cheer', 0.9, p.at, true); } else { const p = party('against'); energy = 0.75; if (p) react(Math.random() < 0.6 ? 'stand' : 'groan', 0.95, p.at, true); }
  }
  const was = { x: 0, z: 0, n: 0 };
  function lap(dt) { // where he comes they rise; "ran about with the palm as winners do" (Suetonius, Caligula 32)
    const m = winner(), b = boutOf(); if (!m) return; const on = m.shown !== false && beat !== 'gate', edge = clamp(Math.hypot(m.x / 40, m.z / 23)), H = cloths?.hot.value, at = beside(m); // near the middle everybody is equally far
    if (H && b?.result && on) { cloths.mesh.visible = true; const k = 1 - Math.exp(-dt * 1.4); if (H.z < 0.02) { H.x = at[0]; H.y = at[2]; } H.x += (at[0] - H.x) * k; H.y += (at[2] - H.y) * k; H.w = ARENA_SHOUT; H.z += ((beat === 'lap' ? 0.1 * edge : 0) - H.z) * k; } /* cloths ask for a man's life; for the winner only a few */ else if (H) H.z *= Math.exp(-dt * 1.2);
    if (!on || now < stir) return; const moved = Math.hypot(m.x - was.x, m.z - was.z); const vx = (m.vx ?? 0) * 3.5, vz = (m.vz ?? 0) * 3.5, to = beside({ x: m.x + vx, z: m.z + vz }, was.n % 3 === 1 ? 2 : 6); void moved; was.x = m.x; was.z = m.z; was.n++; stir = now + 4.4; if (beat !== 'lap') { react('clap', 0.35, to, true); return; } // every 4 to 5 seconds one thing, in the stand to which he is coming, with its own sound: they rise, those in front lean over, they clap
    react(['stand', 'groan', 'clap'][(was.n - 1) % 3], [0.95, 1, 0.9][(was.n - 1) % 3], to, true); if (was.n % 3 === 2) soon(1.1, () => react('cheer', 0.5, to, true));
    const l = loser(); if (was.n % 4 === 1 && l?.shown && b?.released) soon(0.9, () => react('clap', 0.28, beside(l), true)); // S  some clap for the beaten man, most do not look
  }
  return {
    parties, get leads() { return !!E0 && E0.t >= 0; }, // then src/arena.js leaves the reactions to this file
    get cloths() { return cloths; }, enter,
    start(E) { build(); E0 = E; now = 0; later.length = 0; parties.length = 0; beat = ''; own = told = false; said = -1; quiet = shout = 0; was.n = 0; stir = 0; if (cloths) { cloths.clear(); if (bouts++) cloths.shuffle(3 + bouts); } },
    on(kind, who, d, E) {
      E0 = E; if (E.t < 0 && kind !== 'beat') return; if (kind === 'beat') { own = true; enter(d?.name); return; }
      if (kind === 'verdict' && !own && d?.released !== null) { beat = 'answer'; soon(0.5, () => answer(!!d?.released)); return; } if (kind === 'spared') { quiet = 0; ctx.ending?.part?.('box')?.act?.('wait'); react('clap', 0.6, at0()); soon(1, () => react('stand', 0.4, at0())); return; }
      if (kind === 'verdict' && own && d?.released !== undefined && d.released !== null) return void soon(0.9, () => answer(!!d.released)); if (!own && OLD[kind]) enter(OLD[kind]);
    },
    update(dt, E) {
      E0 = E; now += dt; for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= now) later.splice(i, 1)[0][1](); if (E.t < 0) return;
      if (beat === 'house') shouting(); if (!own && beat === 'palm' && now - since > 2.5) enter('lap'); if (beat === 'lap' || beat === 'way' || beat === 'gate') lap(dt);
      if (quiet && now > quiet && /box|offer|order|blow|answer|refusal/.test(beat) && !(beat === 'answer' && told && boutOf()?.released)) { quiet = now + 3.4; react('hush', 1, box()); } // the silence is held, or a corner of the house would begin to talk
      shout *= Math.exp(-dt / 1.1); loud(); energy += (0.8 - energy) * dt * 0.25; if (cloths) { cloths.zest.value += (energy - cloths.zest.value) * Math.min(1, dt * 3); cloths.turn.value += dt * (4.6 + 3.6 * cloths.zest.value); cloths.rest(); }
    },
    stop() { later.length = parties.length = 0; beat = ''; E0 = null; cloths?.clear(); },
  };
}
