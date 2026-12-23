// What a fight sounds like and how it shakes the man who is in it: one answer for each event of docs/FIGHT.md.
//   const feel = makeFeel(ctx, { fighters: [a, b], player: 0, camera });   player: his number, or null when nobody plays
//   bout.on = (kind, who, data) => feel.on(kind, who, data);   feel.update(dt) once a picture, with the real time that passed, not the slowed one
// For the camera, every picture: feel.kick {x, y, roll} radians (x to his right, y up), feel.shake 0..1, feel.slow (multiply the time of the fight by it), feel.dim 0..1 (dark edge).
// Everything here only listens. ctx.sound, ctx.crowd, ctx.arena and the pictures of the men may be missing. Chance uses Math.random, never the seed of the fight.
// All numbers are S (assumed) and set without hearing them.
import { KINDS } from './kinds.js';
import { makeMarks, bloodOf } from './marks.js';

const STOP = { least: 0.03, most: 0.06, gap: 0.45, rate: 0.06 };       // a heavy contact holds the picture for 30 to 60 ms, no more often than this
const LULL = 11;                                                       // seconds without a blow after which the house grows restless
const HELMET = { rate: 0.84, dull: 1100 };                             // his own breath inside the helmet: lower, and without its top (Hz)
const FAR = 2.6;                                                       // a man's breath is heard from closer than this, or when he is spent
const CROWD_GAP = { habet: 9, big: 4, small: 1.6 };                    // seconds between answers of the house
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), rand = (a, b) => a + Math.random() * (b - a), wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function makeFeel(ctx, { fighters, player = null, camera = null, marks = true } = {}) {
  const men = fighters.map((f, i) => ({ f, i, m: f.man, K: f.kind ?? KINDS[f.man.kind], voice: [0.97, 0.89, 1.04][i % 3], marks: null, on: [true, true], sigh: 0, last: 0, worked: 0, dirt: [0, 0], hurtT: 9, down: false }));
  const me = player === null || player === undefined ? null : men.find((q) => q.f === player || q.i === player) ?? null;
  if (marks) for (const a of ctx?.arena?.actors ?? []) if (a.wear && !men.some((q) => q.m === a.man)) { a.wear.dispose(); a.wear = null; } // men of earlier bouts: their pictures take 30 MB each, and they must not catch drops any more
  if (marks) for (const q of men) { const hero = ctx?.arena?.actors?.find?.((a) => a.man === q.m && a.hero); if (hero) try { { q.marks = hero.wear ??= makeMarks(hero, { ctx }); q.marks.clear(); } } catch (e) { console.warn('fight: no marks,', e.message); } }
  const kick = { x: 0, y: 0, roll: 0 }, speed = { x: 0, y: 0, roll: 0 }, feel = { kick, shake: 0, slow: 1, dim: 0, excite: 0.3, men, log: null }; let now = 0, stop = 0, lastStop = -9, lull = 0, said = { habet: -99, big: -99, small: -99 }, pulse = 0, fighting = true, claps = 0;
  const who = (w) => men.find((q) => q.f === w || q.i === w) ?? null, other = (q) => men[1 - q.i] ?? null, big = (q) => clamp((q.K?.shieldWeight ?? 0) / 7);

  // ---- sound. at: [x, y, z]
  const P = [0, 0, 0], at = (x, y, z) => { P[0] = x; P[1] = y; P[2] = z; return P; }, chest = (q) => at(q.m.chest[0], q.m.chest[1], q.m.chest[2]), feet = (q) => at(q.m.x, q.m.y + 0.1, q.m.z);
  const play = (name, p, gain, rate = 1, delay = 0, dull = 0) => { feel.log?.(name, gain, rate, delay, p); if (ctx?.sound?.event && gain > 0.02) ctx.sound.event(name, [p[0], p[1], p[2]], dull ? { gain, rate, delay, dull } : { gain, rate, delay }); };
  // near his own mouth and under his own helmet; the sound comes from just in front of the ears
  const mouth = (q) => { const c = q === me && camera?.position; return c ? at(c.x + Math.sin(q.m.yaw) * 0.15, c.y - 0.1, c.z + Math.cos(q.m.yaw) * 0.15) : at(q.m.head[0], q.m.head[1], q.m.head[2]); };
  const voice = (q, name, gain, rate = 1, delay = 0) => (q === me ? play(name, mouth(q), gain * 1.15, q.voice * rate * (closed(q) ? HELMET.rate + 0.06 : 1), delay, closed(q) ? HELMET.dull * 1.8 : 0) : play(name, mouth(q), gain, q.voice * rate, delay)), closed = (q) => (q.K?.armour?.head ?? 0) > 0.5;
  // loose metal and leather: heavier men rattle lower and louder
  const kit = (q, gain, delay = 0) => { const w = (q.K?.weight ?? 12) / 17; play('armour', chest(q), gain * (0.45 + 0.55 * w) * (q === me ? 1.25 : 1), 1.16 - 0.24 * w, delay); };

  // ---- the house
  const house = (size, gap, sound, gain, react, k, q, delay = 0.25) => { if (now - said[size] < gap) return false; said[size] = now; if (size !== 'small') said.small = now; if (sound) play(sound, chest(q), gain, 1, delay); if (react) ctx?.crowd?.react?.(react, k, [q.m.x, q.m.y, q.m.z]); return true; };
  const small = (name, gain, q, react = null, k = 0) => house('small', CROWD_GAP.small, name, gain, react, k, q, rand(0.15, 0.4)), stir = (v) => { feel.excite = clamp(feel.excite + v); }, contact = () => { lull = 0; };

  // ---- sand
  const dust = (x, z, vx, vz, n, size) => { feel.log?.('dust', n, size, 0, [x, 0, z]); ctx?.arena?.kick?.(x, z, vx, vz, n, size); };
  const scuff = (q, x, z, yaw, w, l, k) => { q.marks?.scuff(x, z, yaw, w, l, k); };

  // ---- the player's own body
  const push = (x, y, roll) => { speed.x += x * 1.6; speed.y += y * 1.6; speed.roll += roll * 1.6; }, shake = (v) => { feel.shake = Math.max(feel.shake, clamp(v)); };
  const freeze = (k) => { if (now - lastStop < STOP.gap) return; lastStop = now; stop = STOP.least + (STOP.most - STOP.least) * clamp(k); };
  // where a blow comes from, seen by him: -1 his left, 1 his right
  const side = (q, by) => { const o = by?.man ?? other(q)?.m; return o ? clamp(-wrap(Math.atan2(o.x - q.m.x, o.z - q.m.z) - q.m.yaw), -1, 1) : 0; };
  const mineIn = (q, by) => (me && (q === me || by === me) ? (q === me ? 1 : -1) : 0); // 1 he takes it, -1 he gives it

  const answer = {
    draw(q) { q.worked += 0.01; kit(q, 0.28); if (Math.random() < 0.5) voice(q, 'breath', 0.5, 1.2); if (q === me) push(0.12, 0.05, 0.08); },
    drive(q, d) {
      const c = d.charge ?? 0.3, bash = d.line === 'bash', dx = Math.sin(q.m.yaw), dz = Math.cos(q.m.yaw); q.worked += 0.03; if (bash || c > 0.35 || Math.random() < 0.35) voice(q, 'effort', 0.5 + 0.5 * c, bash ? 0.92 : 1.02); kit(q, 0.35 + 0.3 * c, 0.05);
      if (!ctx?.arena) play('whoosh', at(q.m.tip[0], q.m.tip[1], q.m.tip[2]), 0.5 + 0.35 * c, 1.12 - 0.2 * c, 0.06); // in the arena the clip itself asks for it
      dust(q.m.x - dx * 0.25, q.m.z - dz * 0.25, -dx * 0.8, -dz * 0.8, bash ? 3 : 2, 0.16 + 0.08 * c); const f = q.m.feet?.[1]; if (f) scuff(q, f.x, f.z, f.yaw ?? q.m.yaw, 0.06, 0.15 + 0.08 * c, 0.5 + 0.4 * c); if (q === me) push(-0.1, -0.1 - 0.12 * c, -0.1);
    },
    feint(q) { kit(q, 0.3); if (lull < 3) small('c_ooh', 0.35, q); },
    dash(q) { q.worked += 0.03; const v = Math.hypot(q.m.vx, q.m.vz) || 1, x = q.m.wantX || q.m.vx, z = q.m.wantZ || q.m.vz; kit(q, 0.6); voice(q, 'breath', 0.7, 1.25); play('tread', feet(q), 1, 0.92); dust(q.m.x, q.m.z, (-x / v) * 0.6, (-z / v) * 0.6, 3, 0.24); for (const f of q.m.feet ?? []) scuff(q, f.x, f.z, Math.atan2(x, z), 0.065, 0.2, 0.9); if (q === me) push(0, -0.12, 0.05); },
    miss(q) {
      const o = other(q), d = o ? Math.hypot(o.m.x - q.m.x, o.m.z - q.m.z) : 9; let r = 2; try { r = q.f.reach?.() ?? 2; } catch { /* no clip */ } if (d > r + 0.35) return; // into the air: nobody cares
      stir(0.08); if (small(Math.random() < 0.6 ? 'c_gasp' : 'c_ooh', 0.75, q)) ctx?.crowd?.react?.('groan', 0.22, [q.m.x, q.m.y, q.m.z]); if (o === me) push(0.15 * side(o, q.f), 0, 0); },
    block(q, d) {
      const k = d.k ?? 1, by = who(d.by), s = big(q), mine = mineIn(q, by); contact(); stir(0.02 + 0.04 * k); q.worked += 0.015;
      if (k > 0.95 && Math.random() < 0.5) voice(q, 'effort', 0.4 + 0.2 * k, 0.95); play('shield', d.at ?? chest(q), (0.5 + 0.42 * k) * (mine ? 1.25 : 1), 1.24 - 0.38 * s - 0.08 * k); if (q === me && s > 0.5) play('body', chest(q), 0.3 * k, 0.62, 0.012); // the board against his own shoulder
      if (s < 0.35 && s > 0) play('helmet', d.at ?? chest(q), 0.3 + 0.2 * k, 1.35); if (Math.abs(d.v ?? 0) > 0.86 || Math.abs(d.u ?? 0) > 0.86) play('clash', d.at ?? chest(q), 0.35 + 0.25 * k, 1.15); kit(q, 0.3 + 0.25 * k, 0.03); // the rim is metal
      if (mine > 0) { push((d.u ?? 0) * 0.25 * k, 0.32 * k, -(d.u ?? 0) * 0.35 * k); shake(0.22 * k); if (k > 1.05) freeze((k - 1.05) * 2); } else if (mine < 0) { push(0, 0.14 * k, 0.12 * k); shake(0.1 * k); if (k > 1.15) freeze(0); }
      if (k > 1.1) small('c_cheer', 0.5, q); },
    parry(q, d) {
      const by = who(d.by), mine = mineIn(q, by); contact(); stir(0.17); play('clash', d.at ?? chest(q), mine ? 1.05 : 0.85, 1.1); play('shield', d.at ?? chest(q), mine ? 0.85 : 0.65, 1.22 - 0.2 * big(q), 0.008); kit(by ?? q, 0.4, 0.04);
      if (mine > 0) { push(-0.12, 0.1, 0.18); shake(0.12); } else if (mine < 0) { push(0.55 * (Math.random() < 0.5 ? -1 : 1), 0.3, 0.6); shake(0.25); } small(Math.random() < 0.6 ? 'c_whoop' : 'c_cheer', 0.9, q, 'cheer', 0.35); },
    armour(q, d) {
      const k = d.k ?? 1, by = who(d.by), mine = mineIn(q, by), p = d.at ?? chest(q); contact(); stir(0.1);
      if (d.what === 'head') { play('helmet', q === me ? mouth(q) : p, (0.75 + 0.45 * k) * (q === me ? 1.35 : 1), q === me ? 0.78 : 0.97); if (q === me) play('helmet', mouth(q), 0.35, 0.5, 0.015, 900); if (Math.random() < 0.7) voice(q, 'effort', 0.5, 0.95, 0.06); small('c_ooh', 0.85, q, 'groan', 0.25); }
      else { play('clash', p, 0.6 + 0.25 * k, 0.94); play('body', p, 0.35 * k, 1.05, 0.006); } kit(q, 0.5, 0.03);
      if (mine > 0) { const s = side(q, d.by), h = d.what === 'head' ? 1 : 0.45; push(-s * 0.9 * k * h, 0.65 * k * h, s * 0.9 * k * h); shake(0.6 * k * h); freeze(0.3 * k + h * 0.5); if (h === 1) pulse = Math.max(pulse, 0.35); } else if (mine < 0) { push(0, 0.16, 0.14); shake(0.12); freeze(0.1); } },
    wound(q, d) {
      const by = who(d.by), w = clamp((d.wound ?? 10) / 32), mine = mineIn(q, by), p = d.at ?? chest(q), bare = d.bare ?? w > 0.22; contact(); q.hurtT = 0;
      play('body', p, 0.55 + 0.55 * w, 1.08 - 0.16 * w); if ((q.K?.armour?.[d.what] ?? 0) > 0.3) play('armour', p, 0.6, 1.1, 0.01); voice(q, bare ? 'pain' : 'effort', 0.5 + 0.55 * w, 1.03 - 0.08 * w, 0.07); if (w > 0.6) voice(q, 'breath', 1, 1.15, 0.7);
      if (mine > 0) { const s = side(q, d.by); push(-s * (0.4 + 0.7 * w), 0.3 + 0.35 * w, s * (0.5 + 0.8 * w)); shake(0.35 + 0.5 * w); freeze(0.4 + w); pulse = Math.max(pulse, 0.35 + 0.5 * w); } else if (mine < 0) { push(0, 0.08, 0.1); shake(0.12); freeze(0.3 * w); }
      if (bare && w > 0.3) { stir(0.45); if (!house('habet', CROWD_GAP.habet, 'habet', 0.55 + 0.45 * w, 'stand', 0.5 + 0.45 * w, q, 0.4)) house('big', CROWD_GAP.big, 'gasp', 0.6, 'cheer', 0.5, q); } else { stir(0.15); small('c_gasp', 0.9, q, 'groan', 0.3); } },
    shove(q, d) {
      const by = who(d.by), mine = mineIn(q, by), p = d.at ?? chest(q), w = (by?.K?.weight ?? 15) / 17, x = by ? q.m.x - by.m.x : 0, z = by ? q.m.z - by.m.z : 1, l = Math.hypot(x, z) || 1; contact(); stir(0.14); voice(q, 'effort', d.firm ? 0.6 : 0.8, 0.94, 0.03); play('bash', p, (0.6 + 0.4 * w) * (mine ? 1.2 : 1), 1.06 - 0.14 * w); if (d.firm) play('shield', p, 0.6, 0.78, 0.01); kit(q, 0.8, 0.03); if (by) kit(by, 0.5, 0.02);
      dust(q.m.x, q.m.z, (x / l) * 1.1, (z / l) * 1.1, d.firm ? 3 : 5, 0.26); for (const f of q.m.feet ?? []) scuff(q, f.x, f.z, Math.atan2(x, z), 0.07, d.firm ? 0.16 : 0.26, 1);
      if (mine > 0) { push(0, d.firm ? 0.45 : 0.9, 0.3 * (Math.random() < 0.5 ? -1 : 1)); shake(d.firm ? 0.4 : 0.75); freeze(d.firm ? 0.3 : 0.8); } else if (mine < 0) { push(0, 0.25, 0.1); shake(0.25); freeze(0.3); } if (!d.firm) small('c_whoop', 0.8, q, 'cheer', 0.3); },
    // the net: a rush of cord, lead weights on helmet and shield, the house wakes up
    cast(q) { q.worked += 0.03; voice(q, 'effort', 0.7, 1); play('whoosh', chest(q), 0.9, 0.72); stir(0.12); if (q === me) push(-0.15, -0.1, -0.1); },
    netted(q, d) { const by = who(d.by), mine = mineIn(q, by); contact(); stir(0.3); play('armour', chest(q), 1.2, 0.8); play('body', chest(q), 0.4, 0.7, 0.03); kit(q, 0.8, 0.05); if (mine > 0) { push(0, -0.6, 0.3); shake(0.35); pulse = Math.max(pulse, 0.3); } small('c_whoop', 1, q, 'cheer', 0.45); },
    tear(q) { voice(q, 'effort', 0.8, 0.92); kit(q, 0.8); },
    untangled(q) { play('whoosh', chest(q), 0.7, 0.8); play('armour', feet(q), 0.8, 0.75, 0.25); dust(q.m.x, q.m.z, 0, 0, 3, 0.2); stir(0.1); small('c_cheer', 0.8, q); },
    astray(q) { const n = q.f.nets?.n; if (n) { play('armour', at(n.P[0], n.P[1], n.P[2]), 0.9, 0.75); dust(n.P[0], n.P[2], 0, 0, 3, 0.25); } stir(0.1); small(Math.random() < 0.5 ? 'c_ooh' : 'c_laugh', 0.8, q, 'groan', 0.25); },
    haul(q) { kit(q, 0.4); if (lull < 3) voice(q, 'breath', 0.7, 1.1); },
    foiled(q) { kit(q, 0.6, 0.02); voice(q, 'effort', 0.45, 1.08, 0.05); },
    stagger(q, d = {}) { if (d.thrown) { stir(0.1); small('c_ooh', 0.7, q); } kit(q, 0.85); voice(q, 'effort', 0.6, 0.9, 0.05); if (!ctx?.arena) for (const t of [0.08, 0.3]) play('tread', feet(q), 1, 0.85, t); dust(q.m.x, q.m.z, 0, 0, 4, 0.24); stir(0.08); if (q === me) { push(0, -0.5, 0.5 * (Math.random() < 0.5 ? -1 : 1)); shake(0.5); } },
    beaten(q) { contact(); feel.excite = 1; voice(q, 'pain', 0.95, 0.9, 0.05); kit(q, 0.9, 0.3); if (q === me) { push(0, -0.7, 0.5); shake(0.5); pulse = 0.8; } house('big', 0, 'cheer', 0.9, 'stand', 0.95, q, 0.5); },
    // he goes down: on his knees or his back. The bout or the clip says so; back 0..1
    fall(q, d = {}) { const b = d.back ?? 1; q.down = true; if (!ctx?.arena) play('fall', feet(q), 0.6 + 0.5 * b, 1.08 - 0.12 * b, d.delay ?? 0); kit(q, 1, (d.delay ?? 0) + 0.05); dust(q.m.x, q.m.z, 0, 0, 5, 0.32); q.dirt[0] = Math.max(q.dirt[0], 0.85); q.dirt[1] = Math.max(q.dirt[1], b); if (q === me) { push(0, -0.8, 0.4); shake(0.7 * b + 0.2); } },
    // ---- the course of the bout
    // what is heard and what the house does comes from the bout itself through games.on (src/arena.js); here only his skin and the mood
    ready() { fighting = false; feel.excite = 0.45; }, begin() { fighting = true; lull = 0; feel.excite = 0.55; },
    stop() { fighting = false; }, resume() { fighting = true; lull = 0; stir(0.1); }, clamour() { stir(0.25); }, hush() { feel.excite = Math.min(feel.excite, 0.35); },
    appeal(q) { fighting = false; const l = q ?? men.find((x) => x.f.gaveUp); if (l) { l.down = true; l.dirt[0] = Math.max(l.dirt[0], 0.85); if (l === me) { push(0, -0.8, 0.4); shake(0.2); } } feel.excite = 0.5; },
    verdict(q, d = {}) { feel.excite = d.released ?? true ? 0.75 : 0.8; }, end() { fighting = false; claps = 8; feel.excite = 0.7; },
  };

  feel.on = (kind, w, data) => { const f = answer[kind], d = data ?? {}, q = who(w); if (marks) try { bloodOf(kind, q?.marks, who(d.by)?.marks, d); } catch (e) { console.warn('fight blood', kind, e); } if (!f) return; if (!q && !/^(ready|begin|stop|resume|clamour|hush|appeal|verdict|end)$/.test(kind)) return; try { f(q, d); } catch (e) { console.warn('fight feel', kind, e); } };

  // ---- every picture
  feel.update = (dt) => {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1); now += dt; if (fighting) lull += dt; stop -= dt; feel.slow = stop > 0 ? STOP.rate : 1;
    // springs pull the look back: a little less than critical, about a quarter of a second
    const w = 19, n = Math.ceil(dt / 0.012), h = dt / n; for (let i = 0; i < n; i++) for (const a in kick) { speed[a] += (-w * w * kick[a] - 1.45 * w * speed[a]) * h; kick[a] += speed[a] * h; } feel.shake *= Math.exp(-dt * 5.5); if (feel.shake < 0.002) feel.shake = 0;
    for (const q of men) body(q, dt);
    // the house: excitement dies away; a long lull makes it murmur, whistle and clap
    const rest = fighting ? 0.3 : 0.2; feel.excite += (rest - feel.excite) * (1 - Math.exp(-dt / 8)); if (fighting && lull > LULL) { feel.excite += (0.12 - feel.excite) * (1 - Math.exp(-dt / 5)); if (now - said.small > 5.5) { said.small = now + rand(0, 3); const q = men[0]; play(['c_boo', 'c_rhythm', 'c_boo', 'c_laugh'][(Math.random() * 4) | 0], chest(q), 0.45 + 0.3 * clamp((lull - LULL) / 15)); if (lull > LULL * 2) ctx?.crowd?.react?.('groan', 0.3, null); } }
    claps = Math.max(0, claps - dt); ctx?.sound?.excitement?.(feel.excite); if (claps > 0) ctx?.sound?.clapping?.(Math.min(0.8, claps * 0.25));
    // the edge of his sight: loss of blood, no breath, the moment of a blow
    pulse = Math.max(0, pulse - dt * 1.3); let want = 0; if (me) { const s = me.f.strength ?? 100, b = me.f.breath ?? 100; want = clamp((45 - s) / 45) * 0.55 + clamp((22 - b) / 22) * (0.34 + 0.08 * Math.sin(me.m.breath ?? 0)); } feel.dim += (clamp(want + pulse * 0.6) - feel.dim) * (1 - Math.exp(-dt * (pulse > 0.1 ? 14 : 3)));
  };
  function body(q, dt) {
    const m = q.m, f = q.f, air = clamp((f.breath ?? 100) / 100), tired = clamp(1 - air), v = Math.hypot(m.vx ?? 0, m.vz ?? 0); q.hurtT += dt;
    // breath follows the same clock that lifts his shoulders (HeroMan.breath), out at the turn
    const T = Math.PI * 2, ph = (m.breath ?? now * 2) / T; if (Math.floor(ph - 0.25) !== Math.floor(q.sigh - 0.25)) sigh(q, tired, false); else if (tired > 0.55 && Math.floor(ph - 0.72) !== Math.floor(q.sigh - 0.72)) sigh(q, tired, true); q.sigh = ph;
    // kit with every step; the tread itself comes from the arena
    for (let i = 0; i < 2; i++) { const on = m.feet?.[i]?.on ?? true; if (on && !q.on[i]) { const k = clamp(v / 1.6); if (v > 0.25 && now - q.last > 0.24) { q.last = now; kit(q, 0.16 + 0.34 * k, 0.01); } if (!ctx?.arena) play('tread', feet(q), 0.6 + 0.5 * k); if (q === me) push(0, -0.03 - 0.05 * k, (i ? 1 : -1) * 0.025 * (0.5 + k)); } q.on[i] = on; }
    // sweat comes with work and hardly dries in a fight; sand sticks better to wet skin and wears off slowly
    q.worked = clamp(q.worked + dt * (0.0035 + 0.006 * tired + 0.002 * clamp(v))); if (q.marks) { q.wait = (q.wait ?? 0) - dt; if (q.wait < 0) { q.wait = 0.5; q.marks.sweat(clamp(q.worked * 1.15)); q.marks.dust(q.dirt[0], q.dirt[1]); for (const i of [0, 1]) if (!q.down) q.dirt[i] *= 0.997; } q.marks.update(dt * feel.slow); }
  }
  function sigh(q, tired, inwards) {
    if (q.silent) return; // the dead do not breathe: src/ending/voices.js says so
    const mine = q === me, c = camera?.position, d = mine ? 0 : c ? Math.hypot(c.x - q.m.x, c.z - q.m.z) : other(q) ? Math.hypot(q.m.x - other(q).m.x, q.m.z - other(q).m.z) : 9; if (!mine && d > FAR && tired < 0.6) return; const g = (inwards ? 0.55 : 1) * (mine ? 0.55 + 1.7 * tired : 0.15 + 1.25 * tired * tired) * (q.hurtT < 6 ? 1.2 : 1), r = (0.88 + 0.36 * tired) * (inwards ? 1.16 : 1) * q.voice;
    play('breath', mouth(q), g, mine && closed(q) ? r * HELMET.rate : r, 0, mine && closed(q) ? HELMET.dull : 0); }
  feel.clear = () => { for (const q of men) { q.marks?.clear(); q.worked = 0; q.dirt[0] = q.dirt[1] = 0; q.down = false; q.hurtT = 9; } for (const a in kick) kick[a] = speed[a] = 0; feel.shake = feel.dim = pulse = stop = lull = claps = 0; feel.slow = 1; feel.excite = 0.3; fighting = true; for (const k in said) said[k] = -99; };
  feel.dispose = () => { for (const q of men) { q.marks?.dispose(); const hero = ctx?.arena?.actors?.find?.((a) => a.man === q.m); if (hero) hero.wear = null; } };
  return feel;
}
