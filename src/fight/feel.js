// What a fight sounds like and how it shakes the man who is in it: one answer for each event of docs/FIGHT.md.
//   const feel = makeFeel(ctx, { fighters: [a, b], player: 0, camera });   player: his number, or null when nobody plays
//   bout.on = (kind, who, data) => feel.on(kind, who, data);   feel.update(dt) once a picture, with the real time that passed, not the slowed one
// For the camera, every picture: feel.kick {x, y, roll} radians (x to his right, y up), feel.slow (multiply the time of the fight by it), feel.dim 0..1 (dark edge, only for loss of blood and breath).
// For the picture as a whole, not the camera: feel.jar {x, y, roll}, the shudder of a contact as shares of the height of the screen and radians (play.js moves the canvas by it).
// feel.from {x, y, k}: where the last blow came from, seen by the player (x -1 his left, 1 his right; y 1 above), k 1 when it lands, gone after half a second. For a small mark on the screen, if one is wanted.
// It listens, with one exception: a man who is hit gives way with the blow, and an arm that struck feels it (giveWay, arm). That is the same for both men and without chance, so a seed still repeats a fight.
// ctx.sound, ctx.crowd, ctx.arena and the pictures of the men may be missing. Chance uses Math.random and only for what is heard.
// All numbers are S (assumed) and set without hearing them.
import { reaction } from './reaction.js';
import { KINDS } from './kinds.js';
import { makeMarks, bloodOf } from './marks.js';

// What a contact does to the time of the fight: seconds [weakest, strongest], how it goes, and how the view of the man who struck answers (along: goes on with the blade, less than 0: thrown back), buzz: radians of the shudder, hz: its pitch.
// drag: the arm slows over the length of the cut and goes on. sink: it runs into something soft and stands. dead: it stands at once. glance: it is only braked.
// knock: a tap on metal, or a blow with nothing behind it: hardly a stop, so that the hand knows that it was worth nothing.
export const CONTACT = {
  cut: { stop: [0.038, 0.068], way: 'drag', along: 0.3, buzz: 0, hz: 0 }, thrust: { stop: [0.045, 0.09], way: 'sink', along: 0.12, buzz: 0, hz: 0 }, graze: { stop: null, way: 'glance', along: 0.12, buzz: 0, hz: 0 }, knock: { stop: [0.03, 0.034], way: 'glance', along: 0.1, buzz: 0.003, hz: 27 },
  board: { stop: [0.064, 0.092], way: 'dead', along: -0.3, buzz: 0.008, hz: 12 }, boardThrust: { stop: [0.055, 0.079], way: 'dead', along: -0.22, buzz: 0.007, hz: 21 }, shaft: { stop: [0.04, 0.055], way: 'dead', along: -0.2, buzz: 0.008, hz: 23 },
  bronze: { stop: [0.031, 0.046], way: 'glance', along: -0.35, buzz: 0.011, hz: 24 }, parry: { stop: [0.05, 0.07], way: 'dead', along: -0.6, buzz: 0.006, hz: 15 }, hook: { stop: [0.03, 0.045], way: 'glance', along: -0.2, buzz: 0.004, hz: 14 }, shove: { stop: [0.04, 0.08], way: 'dead', along: 0, buzz: 0, hz: 0 },
};
const HEFT = { retiarius: 1.08, hoplomachus: 0.95, provocator: 0.95 }, LONGEST = 0.095, PAID = 1.12; // S  how much longer a stop is with the weapon of each man; no stop is longer than this many seconds; how much more there is of a blow that found him open
const LEVEL = { drag: (u) => 0.2 + 0.5 * u * u, sink: (u) => 0.05 + 0.55 * (1 - Math.min(1, u * 1.6)) ** 2, dead: () => 0.05, glance: () => 0.3 }; // speed of time while u goes from 0 to 1
const STOP = { gap: 0.16, flow: 0.8, fade: 0.05, len: 0.3 };           // seconds between two stops at least; share of a stop that is left when one blow flows into the next; seconds in which a shudder dies away; metres of a long cut
const JAR = { buzz: .39, shake: .0027, most: .0065 };                   // S  the shaking picture: share of the screen's height for a radian of the shudder, and for the hardest shake; never more than this
const MOST = 0.043;                                                    // radians: the look is never thrown further (view.js takes 0.6 of it, so 1.5 degrees)
const SWISH = {                                                        // [gain, rate] of the swish of each weapon: long and low for a cut, short and light for a thrust
  murmillo: { cut: [0.85, 0.86], thrust: [0.45, 1.22] }, secutor: { cut: [0.85, 0.88], thrust: [0.45, 1.24] }, provocator: { cut: [0.8, 0.93], thrust: [0.42, 1.28] }, thraex: { cut: [0.9, 0.96], thrust: [0.45, 1.18] }, hoplomachus: { cut: [0.8, 0.8], thrust: [0.5, 1.06] }, retiarius: { cut: [1.05, 0.68], thrust: [0.6, 0.94] },
};
const LINE = { cutD: [1.1, 0.94], cutU: [0.9, 1.05], cutL: [0.95, 1.03], low: [0.9, 0.95], over: [1.05, 1.02], hook: [0.7, 0.9], bash: [0.7, 0.72] }, LOUDEST = 0.13; // on top of it for the line; seconds after its start at which a swish is loudest (measured on the twelve recordings, middle)
const LOUD = 1.8;                                                       // nothing is played louder: a spent man's breath went over it
const LEANS = { hit1: -1, hitArmR: -1, hitLegR: -0.9, hitChest: -0.2, hitHead: 0, hitLegL: 0.3, hitBelly: 0.5, hit2: 1 }; // to which side the recorded reactions carry the head: 1 his left, measured on the clips
const LULL = 11;                                                       // seconds without a blow after which the house grows restless
const HELMET = { rate: 0.84, dull: 1100 };                             // his own breath inside the helmet: lower, and without its top (Hz)
const FAR = 2.6;                                                       // a man's breath is heard from closer than this, or when he is spent
const CROWD_GAP = { habet: 9, big: 4, small: 1.6, fine: 4 };                    // seconds between answers of the house
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), rand = (a, b) => a + Math.random() * (b - a), wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// how fast the time of the fight goes on the average from t to t + dt in a stop of T seconds, whatever the rate of the pictures
const pace = (s, t, dt) => { let v = 0; for (let i = 0; i < 8; i++) { const x = t + (dt * (i + 0.5)) / 8; v += x < s.T ? s.level(x / s.T) : 1; } return v / 8; };

export function makeFeel(ctx, { fighters, player = null, camera = null, marks = true } = {}) {
  const men = fighters.map((f, i) => ({ f, i, m: f.man, K: f.kind ?? KINDS[f.man.kind], voice: [0.97, 0.89, 1.04][i % 3], marks: null, on: [true, true], sigh: 0, last: 0, worked: 0, dirt: [0, 0], hurtT: 9, down: false, blow: null, swish: null, pull: null }));
  const me = player === null || player === undefined ? null : men.find((q) => q.f === player || q.i === player) ?? null;
  if (marks) for (const a of ctx?.arena?.actors ?? []) if (a.wear && !men.some((q) => q.m === a.man)) { a.wear.dispose(); a.wear = null; } // men of earlier bouts: their pictures take 30 MB each, and they must not catch drops any more
  if (marks) for (const q of men) { const hero = ctx?.arena?.actors?.find?.((a) => a.man === q.m && a.hero); if (hero) try { { q.marks = hero.wear ??= makeMarks(hero, { ctx }); q.marks.clear(); } } catch (e) { console.warn('fight: no marks,', e.message); } }
  const kick = { x: 0, y: 0, roll: 0 }, base = { x: 0, y: 0, roll: 0 }, speed = { x: 0, y: 0, roll: 0 }, buzz = { x: 0, y: 0, roll: 0, t: 9, hz: 0 }, from = { x: 0, y: 0, k: 0 }, jar = { x: 0, y: 0, roll: 0 }, feel = { kick, jar, from, shake: 0, slow: 1, dim: 0, excite: 0.3, men, log: null, stops: null }; let hard = 0, now = 0, stop = null, lastStop = -9, lull = 0, said = { habet: -99, big: -99, small: -99, fine: -99 }, pulse = 0, fighting = true, claps = 0;
  const who = (w) => men.find((q) => q.f === w || q.i === w) ?? null, other = (q) => men[1 - q.i] ?? null, big = (q) => clamp((q.K?.shieldWeight ?? 0) / 7);

  // ---- sound. at: [x, y, z]
  const P = [0, 0, 0], at = (x, y, z) => { P[0] = x; P[1] = y; P[2] = z; return P; }, chest = (q) => at(q.m.chest[0], q.m.chest[1], q.m.chest[2]), feet = (q) => at(q.m.x, q.m.y + 0.1, q.m.z);
  const play = (name, p, gain, rate = 1, delay = 0, dull = 0) => { gain = Math.min(gain, LOUD); feel.log?.(name, gain, rate, delay, p); if (ctx?.sound?.event && gain > 0.02) ctx.sound.event(name, [p[0], p[1], p[2]], dull ? { gain, rate, delay, dull } : { gain, rate, delay }); };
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
  const push = (x, y, roll) => { speed.x += x * 1.6; speed.y += y * 1.6; speed.roll += roll * 1.6; }, shake = (v) => { hard = Math.max(hard, clamp(v)); };
  // The stop of a contact, once for each blow. k: force, len: metres of the cut
  const freeze = (sort, k, len = 0, by = null) => {
    const C = CONTACT[sort]; if (!C.stop || now - lastStop < STOP.gap) return; const f = clamp((k - 0.6) / 0.8), u = C.way === 'drag' ? 0.65 * f + 0.35 * clamp(len / STOP.len) : f, T = Math.max(C.stop[0] + (C.stop[1] - C.stop[0]) * u, 0.03) * ((by?.f.flow ?? 0) > 1 ? STOP.flow : 1);
    lastStop = now; stop = { T: clamp(T * (HEFT[by?.m.kind] ?? 1), 0.03, LONGEST), t: 0, level: LEVEL[C.way], way: C.way }; feel.stops?.(sort, stop.T, by);
  };
  const shudder = (sort, r, u, k = 1) => { const C = CONTACT[sort], l = Math.hypot(r, u) || 1; if (!C.buzz) return; const a = C.buzz * clamp(0.5 + 0.5 * k, 0, 1.2); Object.assign(buzz, { x: (r / l) * a, y: (l < 0.05 ? 1 : u / l) * a, roll: (r / l) * a * 0.7, t: 0, hz: C.hz }); };

  // ---- the way of a blow
  const isCut = (d, by) => (d.cut ? d.cut === 'slash' || (d.cut !== 'thrust' && /^cut/.test(by?.f.line ?? d.line ?? '')) : /^cut/.test(by?.f.line ?? d.line ?? ''));
  // in the world, the way the blade goes: from the event, or worked out from the line for events without it
  const WAY = [0, 0, 0], wayOf = (q, by, d) => {
    if (d.dir) { for (let i = 0; i < 3; i++) WAY[i] = d.dir[i]; return WAY; } const a = by?.m, x = a ? q.m.x - a.x : -Math.sin(q.m.yaw), z = a ? q.m.z - a.z : -Math.cos(q.m.yaw), l = Math.hypot(x, z) || 1, X = x / l, Z = z / l, n = by?.f.line, s = n === 'cutL' ? -1 : n === 'cutR' || n === 'cut' ? 1 : 0; // the striker's left is (Z, -X)
    WAY[0] = s ? Z * s * 0.9 + X * 0.43 : X; WAY[1] = n === 'cutD' ? -2 : n === 'cutU' ? 2 : 0; WAY[2] = s ? -X * s * 0.9 + Z * 0.43 : Z; const w = Math.hypot(...WAY); for (let i = 0; i < 3; i++) WAY[i] /= w; return WAY;
  };
  // the same as a man sees it: [to his right, up, away from him]
  const seen = (q, w) => { const c = Math.cos(q.m.yaw), s = Math.sin(q.m.yaw); return [-w[0] * c + w[2] * s, w[1], w[0] * s + w[2] * c]; };
  // One blow, one stop, and each stuff is heard once. First contact of the blow: { first: true }.
  const meet = (by, d, stuff) => { const b = by ? (by.blow ??= { met: false, heard: new Set() }) : { met: false, heard: new Set() }, first = !b.met && !d.same, fresh = !b.heard.has(stuff); b.met = true; b.heard.add(stuff); return { first, fresh, g: first ? 1 : 0.6 }; };
  // Only the first contact drives the body. A sweep can touch multiple parts.
  function recoil(q, by, event, d, way, contact) {
    if (me && by===me && q!==me && contact.first && !d.death && !q.f.gaveUp) {
      q.m.reaction = reaction(q.m,event,d,way);
    }
  }
  // Choose a compatible base clip when the recorded lean opposes the cut.
  const giveWay = (q, way, k, cut, head = false) => {
    const m = q.m, s = -seen(q, way)[0], act = m.act?.name?.replace(/.*\//, ''), lean = LEANS[act]; if (!m.vel) return; // s: to his left
    if (lean !== undefined && Math.abs(s) > 0.35 && lean * s < -0.05) { const n = s < 0 ? 'hit1' : 'hit2'; if (m.kit?.moves[n]) m.play(n, 1.1); } if (Math.abs(s) < 0.1) return;
    const v = s * k * (cut ? 1 : 0.6); m.vel[0] += v * 0.9; m.vel[8] -= v * 75; m.vel[7] += v * 60; if (head) { m.vel[0] += v * 0.8; m.vel[8] -= v * 260; m.vel[11] -= v * 260; } // the head is light and far out
  };
  // the arm that struck: a point that is in stays there for a moment, wood and bronze go through the hand. Only when the blow is over, or it would change what the blade still meets.
  const arm = (by, sort, r, k) => { const v = by?.m.vel; if (!v || !by.f.landed) return; if (sort === 'thrust') v[14] += 2 * k; else if (sort === 'board' || sort === 'shaft') { v[15] += 150 * k * (r < 0 ? 1 : -1); v[16] += 90 * k; } else if (sort === 'bronze') { v[12] += 1.2 * k * (r < 0 ? 1 : -1); v[13] += 0.8 * k; } };
  // What the player sees and feels of it. dir of the blade in w
  const struckView = (sort, q, by, w, k, more = 1) => {
    const C = CONTACT[sort]; if (q === me) { const [r, u, f] = seen(q, w), a = more * k; push(r * 0.8 * a, (u * 0.45 - f * 0.4) * a, r * 0.85 * a); shudder(sort, r, u, k * more); from.x = clamp(-r * 1.3 + side(q, by?.f) * 0.6, -1, 1); from.y = clamp(-u, -1, 1); from.k = 1; }
    else if (by === me) { const [r, u] = seen(by, w), a = C.along * k; push(r * a, u * a * 0.8 + 0.08 * k, r * a); shudder(sort, r, u, k); }
  };
  // a sound on the player's own body comes from the side of the blow
  const onMe = (q, p, w) => { const c = q === me && camera?.position; if (!c) return p; const [r, u] = seen(q, w), x = clamp(-r * 0.4 + 0.25 * side(q, null), -0.4, 0.4), C = Math.cos(q.m.yaw), S = Math.sin(q.m.yaw); return [c.x - C * x + S * 0.12, c.y - 0.15 - 0.15 * u, c.z + S * x + C * 0.12]; };
  // where a blow comes from, seen by him: -1 his left, 1 his right
  const side = (q, by) => { const o = by?.man ?? other(q)?.m; return o ? clamp(-wrap(Math.atan2(o.x - q.m.x, o.z - q.m.z) - q.m.yaw), -1, 1) : 0; };
  const mineIn = (q, by) => (me && (q === me || by === me) ? (q === me ? 1 : -1) : 0); // 1 he takes it, -1 he gives it

  const answer = {
    draw(q) { q.pull = null; q.worked += 0.01; kit(q, 0.28); if (Math.random() < 0.5) voice(q, 'breath', 0.5, 1.2); if (q === me) push(0.12, 0.05, 0.08); },
    // he makes up his mind: a short breath in, sharp and near, that is heard before the arm goes. The grunt comes with the blow
    now(q) { if (q === me) return; const heavy = /^cut[DR]$/.test(q.f.line); voice(q, 'breath', 1.1, heavy ? 1.3 : 1.5); kit(q, 0.4); q.told = true; },
    drive(q, d) {
      const c = d.charge ?? 0.3, bash = d.line === 'bash', dx = Math.sin(q.m.yaw), dz = Math.cos(q.m.yaw); q.worked += 0.03; if (bash || c > 0.35 || q.told || Math.random() < 0.35) voice(q, 'effort', (q.told ? 0.62 : 0.5) + 0.5 * c, bash ? 0.92 : 1.02); kit(q, 0.35 + 0.3 * c, 0.05);
      q.told = false; swish(q, d.line ?? q.f.line, c); q.blow = { met: false, heard: new Set() }; q.pull = null;
      dust(q.m.x - dx * 0.25, q.m.z - dz * 0.25, -dx * 0.8, -dz * 0.8, bash ? 3 : 2, 0.16 + 0.08 * c); const f = q.m.feet?.[1]; if (f) scuff(q, f.x, f.z, f.yaw ?? q.m.yaw, 0.06, 0.15 + 0.08 * c, 0.5 + 0.4 * c); if (q === me && !/^cut/.test(d.line ?? '')) push(-0.1, -0.1 - 0.12 * c, -0.1);
    },
    feint(q) { q.told = false; kit(q, 0.3); if (lull < 3) small('c_ooh', 0.35, q); },
    dash(q) { q.worked += 0.03; const v = Math.hypot(q.m.vx, q.m.vz) || 1, x = q.m.wantX || q.m.vx, z = q.m.wantZ || q.m.vz; kit(q, 0.6); voice(q, 'breath', 0.7, 1.25); play('tread', feet(q), 1, 0.92); dust(q.m.x, q.m.z, (-x / v) * 0.6, (-z / v) * 0.6, 3, 0.24); for (const f of q.m.feet ?? []) scuff(q, f.x, f.z, Math.atan2(x, z), 0.065, 0.2, 0.9); if (q === me) push(0, -0.12, 0.05); },
    miss(q) {
      // Only a free edge has this long, lower tail. Place it where the
      // point finished, across the listener from the start of the cut.
      if (/^cut/.test(q.f.line) && !q.blow?.met) {
        const c = q.f.charge ?? .35;
        play('rush',q.m.tip,.47+.37*c,q.f.line==='cutD' ? .86 : 1.04-.1*c);
        if (c>.52) kit(q,.34,.11);
      }
      const o = other(q), d = o ? Math.hypot(o.m.x - q.m.x, o.m.z - q.m.z) : 9; let r = 2; try { r = q.f.reach?.() ?? 2; } catch { /* no clip */ } if (d > r + 0.35) return; // into the air: nobody cares
      stir(0.08); if (small(Math.random() < 0.6 ? 'c_gasp' : 'c_ooh', 0.75, q)) ctx?.crowd?.react?.('groan', 0.22, [q.m.x, q.m.y, q.m.z]); if (o === me) push(0.15 * side(o, q.f), 0, 0); },
    block(q, d) {
      const k = d.k ?? 1, by = who(d.by), s = big(q), mine = mineIn(q, by), cut = isCut(d, by), shaft = d.what === 'shaft', hook = by?.f.line === 'hook', bronze = q.m.kind === 'hoplomachus', w = wayOf(q, by, d), p = d.at ?? chest(q), M = meet(by, d, shaft ? 'shaft' : 'board'), sort = hook ? 'hook' : shaft ? 'shaft' : cut ? 'board' : 'boardThrust'; contact(); stir((0.02 + 0.04 * k) * M.g); if (!M.fresh) return;
      recoil(q,by,'block',d,w,M);
      const g = (mine ? 1.25 : 1) * M.g; q.worked += 0.015; if (k > 0.95 && Math.random() < 0.5) voice(q, 'effort', 0.4 + 0.2 * k, 0.95);
      if (d.blade) {
        play('steel',p,(.64+.24*k)*M.g,1.04);
        play('clash',p,.54*M.g,1.16);
      } else if (shaft) {
        play('oak',p,(.33+.19*k)*g,1.36);
        play('shield',p,.39*g,1.48);
      }
      else if (hook) { play('scrape', p, 0.7 * g, 0.9); play('clash', p, 0.3 * g, 0.74); play('shield', p, 0.35 * g, 0.9, 0.02); } // the bent blade catches the rim and drags it
      else {
        const rim = d.rim || Math.abs(d.v ?? 0)>.86 || Math.abs(d.u ?? 0)>.86;
        if (bronze) play('bronze',p,(.42+.24*k)*M.g,1.2);
        else {
          play('oak',p,(.46+.33*k)*g,1.14-.29*s-.07*k);
          if (cut) play('hack',p,(.32+.32*k)*g,1.06-.1*s);
          if (mine && M.first) play('body',p,(.21+.16*s)*k,.64,.029);
        }
        play('shield',p,(.31+.25*k)*g,(cut ? 1.16 : 1.32)-.38*s-.08*k,.007);
        if (rim) play('clash',p,(.35+.25*k)*M.g,1.15);
      }
      kit(q,.3+.25*k,.03);
      if (!M.first) return; arm(by, sort, seen(by ?? q, w)[0], k); if (mine) { freeze(sort, k, 0, by); struckView(sort, q, by, w, k, 0.4); if (mine > 0) shake(0.1 * k); } if (k > 1.1) small('c_cheer', 0.5, q); },
    parry(q, d) {
      const by = who(d.by), mine = mineIn(q, by), w = wayOf(q, by, d), p = d.at ?? chest(q), M = meet(by, d, d.blade ? 'metal' : 'board'), shaft = d.what === 'shaft';
      recoil(q,by,'parry',d,w,M);
      contact(); stir(.17); if (!M.fresh) return;
      if (d.blade) {
        play('steel',p,mine ? 1.03 : .8,1.09);
        play('clash',p,.64,1.16);
        play('rasp',p,.54,1.28,.012);
      } else {
        const bronze = q.m.kind==='hoplomachus';
        play(bronze ? 'bronze' : 'oak',p,.72,shaft ? 1.4 : 1.11-.19*big(q));
        play('shield',p,mine ? .68 : .53,shaft ? 1.45 : 1.22-.2*big(q),.008);
        if (d.rim || Math.abs(d.u || 0)>.86) play('clash',p,.57,1.11);
      }
      kit(by ?? q,.4,.04);
      if (mine) freeze('parry', d.k ?? 1, 0, by); if (mine > 0) { const r = seen(q, w)[0]; push(-0.12 * Math.sign(r || 1), 0.1, -0.18 * Math.sign(r || 1)); shudder('parry', r, 0.2, 0.6); } else if (mine < 0) { const r = seen(by, w)[0], s = Math.abs(r) > 0.3 ? -Math.sign(r) : 1; push(0.55 * s, 0.3, 0.6 * s); shudder('parry', r, 0.3, 1); shake(0.12); } small(Math.random() < 0.6 ? 'c_whoop' : 'c_cheer', 0.9, q, 'cheer', 0.35); }, // his arm is thrown back the way it came, a thrust out to his right
    armour(q, d) {
      const k = d.k ?? 1, by = who(d.by), mine = mineIn(q, by), w = wayOf(q, by, d), p = d.at ?? chest(q), cut = isCut(d, by), head = d.what === 'head' || d.what === 'neck', M = meet(by, d, 'bronze'); contact(); stir((d.knock ? 0.02 : 0.1) * M.g); if (!M.fresh) return;
      recoil(q,by,'armour',d,w,M);
      play('bronze',p,(d.knock ? .4 : .56+.24*k)*M.g,d.knock ? 1.22 : head ? .9 : 1.06);
      if (!d.knock && M.first) play('links',p,.42+.23*k,.91,.048);
      if (d.knock) { play('helmet', p, 0.32 * M.g, 1.42); if (cut) play('scrape', p, 0.2 * M.g, 1.3, 0.01); if (!M.first) return; if (mine) { freeze('knock', k, 0, by); struckView('knock', q, by, w, 0.4 * k, 0.4); } return; } // a thin tick on the bronze: he hardly notices
      if (head) { play('helmet', q === me ? onMe(q, p, w) : p, (.64+.34*k)*(q===me ? 1.18 : 1) * M.g, (q === me ? 0.78 : 0.97) * (cut ? 1 : 1.12)); if (q === me) play('breath', mouth(q), 0.5, 1.2, 0.12, 900); if (M.first && Math.random() < 0.7) voice(q, 'effort', 0.5, 0.95, 0.06); small('c_ooh', 0.85, q, 'groan', 0.25); }
      else { play('helmet', p, (0.35 + 0.2 * k) * M.g, cut ? 1.3 : 1.45); play('body', p, 0.35 * k * M.g, 1.05, 0.006); } if (cut) { play('scrape', p, (0.42 + 0.27 * k) * M.g, .94, .031); play('clash', p, (.16+.1*k)*M.g, 1.18, .008); } kit(q, 0.5, 0.03); // a cut slides off along the bronze
      if (!M.first) return; giveWay(q, w, 0.6 * k, cut, head); arm(by, 'bronze', seen(by ?? q, w)[0], k); if (d.crack) { play('shield', p, 0.5, 0.6, 0.004); stir(0.15); small('c_whoop', 0.8, q, 'cheer', 0.3); } if (mine) { freeze('bronze', k + (d.crack ? 0.6 : head ? 0.2 : 0), 0, by); struckView('bronze', q, by, w, k, head ? 1 : 0.5); if (mine > 0) shake(0.25 * k * (head ? 1 : 0.5)); } },
    wound(q, d) {
      const by = who(d.by), w = clamp((d.wound ?? 10) / 32), mine = mineIn(q, by), p = d.at ?? chest(q), bare = d.bare ?? w > 0.22, way = wayOf(q, by, d), cut = isCut(d, by), graze = d.cut === 'graze', k = d.k ?? 1, M = meet(by, d, 'flesh'), sort = graze ? 'graze' : cut ? 'cut' : 'thrust', pad = (q.K?.armour?.[d.what] ?? 0) > 0.3, good = d.knock ? 0.55 : d.pays ? PAID : 1; contact(); q.hurtT = 0;
      recoil(q,by,'wound',d,way,M);
      if (!M.fresh) return; // another part of the same cut: only seen
      // The edge speaks first. A deep blow transfers weight a little
      // later than a graze and the body loses its high frequencies.
      const P = q===me ? onMe(q,p,way) : p, sink = graze ? .07 : clamp(w*.69+.31*k);
      play(cut ? 'slice' : 'stab',P,(.57+.57*w)*M.g*good,1.09-.2*sink);
      play('body',P,(.32+.64*sink)*M.g*good,(cut ? .98 : .9)-.18*sink,
        (cut ? .012 : .006)+.018*sink,4500-2600*sink);
      if (pad) play('armour', p, 0.6, 1.1, 0.01); voice(q, bare ? 'pain' : 'effort', 0.5 + 0.55 * w, 1.03 - 0.08 * w, 0.07); if (w > 0.6) voice(q, 'breath', 1, 1.15, 0.7);
      if (M.first) giveWay(q, way, 0.5 + 0.7 * w, cut, d.what === 'head' || d.what === 'neck'); if (sort === 'thrust' && bare && by) by.pull = { t: 0.13, w, at: [p[0], p[1], p[2]] };
      if (M.first) { arm(by, sort, 0, 0.5 + 0.5 * w); if (mine) { freeze(sort, 0.6 + 0.8 * clamp((d.pays ? 0.2 : 0) + 0.5 * w + 0.5 * clamp((k - 0.6) / 0.8)), d.len ?? 0.2, by); struckView(sort, q, by, way, mine > 0 ? 0.5 + 0.6 * w : k, 1); if (mine > 0) shake(0.12 + 0.2 * w); } }
      if (bare && w > 0.3) { stir(0.45 * M.g); if (!house('habet', CROWD_GAP.habet, 'habet', 0.55 + 0.45 * w, 'stand', 0.5 + 0.45 * w, q, 0.4)) house('big', CROWD_GAP.big, 'gasp', 0.6, 'cheer', 0.5, q); } else { stir(0.15 * M.g); small('c_gasp', 0.9, q, 'groan', 0.3); } },
    hooked(q, d) { answer.block(q, { ...d, what: 'shield' }); small('c_ooh', 0.6, q); }, // the bent blade behind the rim: the board swings open
    change(q,d) {
      if (!d.free) {
        kit(q,.25);
        if ((q.K?.weight ?? 0)>12) play('links',chest(q),.32,1.18);
      }
    },
    // the cut leaves the body: the arm is free again
    through(q, d) { if (stop?.way === 'drag') stop.t = Math.max(stop.t, stop.T * 0.6); const by = who(d.by) ?? (q.f.attacking || q.f.state === 'back' ? q : null); if (by && by === me && d.dir) { const [r, u] = seen(by, d.dir); push(r * 0.12, u * 0.1, r * 0.12); } },
    // the bout has seen something fine: one blow out of another, an answer to a parry, a feint that worked. After the first gasp the house shows that it knows what it saw
    fine(q, d) { stir(0.15); const loud = d.what === 'riposte' ? 1 : 0.85; house('fine', CROWD_GAP.fine, d.what === 'feint' ? 'c_whoop' : 'c_cheer', loud, now - said.habet > 0.5 ? 'cheer' : null, 0.4, q, 0.75); },
    // the one thrust at the end: a dull knock and nothing more. No voice, no answer of the house
    blow(q, d) { const p = d.at ?? chest(q); play('body', p, 0.8, 0.8); },
    shove(q, d) {
      const by = who(d.by), mine = mineIn(q, by), p = d.at ?? chest(q), w = (by?.K?.weight ?? 15) / 17, x = by ? q.m.x - by.m.x : 0, z = by ? q.m.z - by.m.z : 1, l = Math.hypot(x, z) || 1; contact(); stir(0.14); meet(by, d, 'board'); voice(q, 'effort', d.firm ? 0.6 : 0.8, 0.94, 0.03); play('bash', p, (0.6 + 0.4 * w) * (mine ? 1.2 : 1), 1.06 - 0.14 * w); if (d.firm) play('shield', p, 0.6, 0.78, 0.01); kit(q, 0.8, 0.03); if (by) kit(by, 0.5, 0.02);
      dust(q.m.x, q.m.z, (x / l) * 1.1, (z / l) * 1.1, d.firm ? 3 : 5, 0.26); for (const f of q.m.feet ?? []) scuff(q, f.x, f.z, Math.atan2(x, z), 0.07, d.firm ? 0.16 : 0.26, 1);
      if (mine > 0) { push(0, d.firm ? 0.45 : 0.9, 0.3 * (Math.random() < 0.5 ? -1 : 1)); shake(d.firm ? 0.3 : 0.55); freeze('shove', d.firm ? 0.8 : 1.3, 0, by); from.x = side(q, d.by); from.y = 0; from.k = 1; } else if (mine < 0) { push(0, 0.25, 0.1); shake(0.2); freeze('shove', d.firm ? 1 : 0.8, 0, by); } if (!d.firm) small('c_whoop', 0.8, q, 'cheer', 0.3); },
    // the net: a rush of cord, lead weights on helmet and shield, the house wakes up
    cast(q) { q.worked += 0.03; voice(q, 'effort', 0.7, 1); play('whoosh', chest(q), 0.9, 0.72); stir(0.12); if (q === me) push(-0.15, -0.1, -0.1); },
    netted(q, d) { const by = who(d.by), mine = mineIn(q, by); contact(); stir(0.3); play('armour', chest(q), 1.2, 0.8); play('body', chest(q), 0.4, 0.7, 0.03); kit(q, 0.8, 0.05); if (mine > 0) { push(0, -0.6, 0.3); shake(0.35); pulse = Math.max(pulse, 0.3); } small('c_whoop', 1, q, 'cheer', 0.45); },
    tug(q, d) { voice(q, 'effort', 0.45, 1.05); kit(q, 0.4 + 0.4 * (d?.loose ?? 0)); },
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

  // The swish belongs to the moment at which the hand is fastest, a little before it lands. HeroMan would ask for the same one for every blow; here each weapon and line has its own.
  function swish(q, line, c) {
    const m = q.m, clip = m.act?.clip ?? m.act; if (!m.act) return; m.whooshed = true; const [g, r] = (SWISH[q.m.kind] ?? SWISH.murmillo)[/^cut|hook/.test(line) ? 'cut' : 'thrust'], [lg, lr] = LINE[line] ?? [1, 1], rate = r * lr * (1.04 - 0.1 * c), fast = fastest(q.f, clip), left = Math.max(0, (fast - (m.t ?? 0)) / Math.max(0.2, m.speed ?? 1));
    q.swish = { left, lead: LOUDEST / rate, gain: g * lg * (0.75 + 0.45 * c), rate, line, big: c > 0.5 || q.m.kind === 'retiarius', played: false };
  }
  // the second of the clip at which the point is fastest on its way to the mark, looked up once for each blow of each man
  function fastest(f, clip) {
    const mv = f.move, plain = (clip.whoosh ?? (f.man.act.hit ?? 0.4) - 0.1) + 0.03; if (!mv?.hit || !f.way || !(f.top > 0 && f.top < mv.hit)) return plain; const all = (f.quickest ??= {}); if (all[f.clip] !== undefined) return all[f.clip];
    const n = 16, T = f.way(f.clip, f.top, mv.hit, n); let best = 0, at = n - 1; for (let i = 0; i < n; i++) { const v = Math.hypot(T[i + 1][0] - T[i][0], T[i + 1][1] - T[i][1], T[i + 1][2] - T[i][2]); if (v > best) { best = v; at = i; } } return (all[f.clip] = f.top + ((mv.hit - f.top) * (at + 0.5)) / n);
  }
  function swishes(q, dt) { // dt in the time of the fight
    const s = q.swish; if (!s) return; s.left -= dt; if (!s.played && q.f.state !== 'drive' && q.f.state !== 'back') { q.swish = null; return; } // he was stopped before
    if (!s.played && s.left<=s.lead) {
      s.played = true;
      const cut = /^cut|hook/.test(s.line);
      play(cut ? s.big ? 'swing_big' : 'swing' : 'whoosh',q.m.tip,s.gain*(q===me ? .91 : 1),s.rate);
      if (cut && !q.blow?.met) play('draft',q.m.tip,s.gain*.65,s.rate);
    }
    if (s.left <= 0) { q.swish = null; if (q === me && !q.blow?.met) { const [x, y] = { cutR: [-1, 0], cut: [-1, 0], cutL: [1, 0], cutD: [0, -1], cutU: [0, 0.8] }[s.line] ?? [0, 0]; if (x || y) push(x*.31,y*.29,x*.30); } } // the look goes a little with the cut
  }
  // the point comes out again
  function pulls(q, dt) { const u = q.pull; if (!u || (u.t -= dt) > 0) return; q.pull = null; play('pull', u.at, 0.35 + 0.3 * u.w); if (q === me) push(0, 0.12 + 0.08 * u.w, 0.06); if (q.m.vel) q.m.vel[14] -= 1.5; }

  // ---- every picture
  feel.update = (dt) => {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1); now += dt; if (fighting) lull += dt; const went = dt * feel.slow; for (const q of men) { swishes(q, went); pulls(q, went); } if (stop) { feel.slow = pace(stop, stop.t, dt); stop.t += dt; if (stop.t >= stop.T) stop = null; } else feel.slow = 1;
    // springs pull the look back: a little less than critical, about a quarter of a second
    const w = 19, n = Math.ceil(dt / 0.012), h = dt / n; for (let i = 0; i < n; i++) for (const a in base) { speed[a] += (-w * w * base[a] - 1.45 * w * speed[a]) * h; base[a] += speed[a] * h; } buzz.t += dt; const b = Math.exp(-buzz.t / STOP.fade) * Math.cos(buzz.t * buzz.hz * Math.PI * 2); for (const a in kick) kick[a] = clamp(base[a], -MOST, MOST); { const z = hard * JAR.shake, g = buzz.t < 0.3 ? b * JAR.buzz : 0; jar.x = clamp(buzz.x * g + z * Math.sin(now * 71), -JAR.most, JAR.most); jar.y = clamp(buzz.y * g + z * Math.sin(now * 59 + 1), -JAR.most, JAR.most); jar.roll = clamp(buzz.roll * g * 0.4, -JAR.most, JAR.most); } from.k = Math.max(0, from.k - dt * 2); hard *= Math.exp(-dt * 12); if (hard < 0.002) hard = 0;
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
    for (let i=0;i<2;i++) {
      const on=m.feet?.[i]?.on ?? true;
      if (on && !q.on[i]) {
        const k=clamp(v/1.6);
        if (v>.25 && now-q.last>.24) {
          q.last=now;
          kit(q,.16+.34*k,.01);
          // Sand clings more readily to a fighter already sweating.
          // Reserve the heavy coat on arms and knees for a fall.
          if (fighting && !q.down && q.dirt[0]<.39)
            q.dirt[0]=Math.min(.39,q.dirt[0]+(.002+.009*q.worked)*k);
        }
        if (!ctx?.arena) play('tread',feet(q),.6+.5*k);
        if (q===me) push(0,-.018-.037*k,(i ? 1 : -1)*.018*(.5+k));
      }
      q.on[i]=on;
    }
    // sweat comes with work and hardly dries in a fight; sand sticks better to wet skin and wears off slowly
    q.worked = clamp(q.worked + dt * (0.0035 + 0.006 * tired + 0.002 * clamp(v))); if (q.marks) { q.wait = (q.wait ?? 0) - dt; if (q.wait < 0) { q.wait = 0.5; q.marks.sweat(clamp(q.worked*1.14+.15*tired)); q.marks.dust(q.dirt[0], q.dirt[1]); for (const i of [0, 1]) if (!q.down) q.dirt[i] *= 0.997; } q.marks.update(dt * feel.slow); }
  }
  function sigh(q, tired, inwards) {
    if (q.silent) return; // the dead do not breathe: src/ending/voices.js says so
    const mine = q === me, c = camera?.position, d = mine ? 0 : c ? Math.hypot(c.x - q.m.x, c.z - q.m.z) : other(q) ? Math.hypot(q.m.x - other(q).m.x, q.m.z - other(q).m.z) : 9; if (!mine && d > FAR && tired < 0.6) return; const g = (inwards ? 0.55 : 1) * (mine ? 0.55 + 1.7 * tired : 0.15 + 1.25 * tired * tired) * (q.hurtT < 6 ? 1.2 : 1), r = (0.88 + 0.36 * tired) * (inwards ? 1.16 : 1) * q.voice;
    const held = q.f.state==='hold', spent = tired>.62;
    play('breath',mouth(q),g*(held ? .68 : spent ? 1.18 : 1),
      clamp(r*(mine && closed(q) ? HELMET.rate : 1)*(held ? .88 : 1),.6,1.55),0,
      mine && closed(q) ? HELMET.dull : 0);
  }
  feel.clear = () => { for (const q of men) { q.m.reaction = null; q.marks?.clear(); q.worked = 0; q.dirt[0] = q.dirt[1] = 0; q.down = false; q.hurtT = 9; } for (const q of men) q.blow = q.swish = q.pull = null; for (const a in kick) kick[a] = base[a] = speed[a] = 0; buzz.t = 9; from.k = 0; stop = null; lastStop = -9; hard = jar.x = jar.y = jar.roll = feel.dim = pulse = lull = claps = 0; feel.slow = 1; feel.excite = 0.3; fighting = true; for (const k in said) said[k] = -99; };
  feel.dispose = () => { for (const q of men) { q.marks?.dispose(); const hero = ctx?.arena?.actors?.find?.((a) => a.man === q.m); if (hero) hero.wear = null; } };
  return feel;
}
