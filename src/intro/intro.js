import { acting, direct, OPENING } from './direction.js';
import { LIFT, REST, CRACK, OPENED } from './beam.js';
// The way in: the player waits in the dark passage of the east gate beside the man he will fight, gets his helmet, the gate opens, and he walks out himself.
// Beats, parts and what they rest on: docs/INTRO.md, docs/INTRO-HISTORY.md. This file holds the beats, where the bodies go, the look and the skipping; the other files of this folder make the
// place, the people, the sounds and the words. Each of them may be missing. No three.js here: tools/intro/check.mjs runs it without a picture.
// Grades: A-later  the pair is led out together (Pseudo-Quintilian 9). R  the helmet comes last. S  the east gate, every second and metre below, who opens the gate, that they wait just here.
import { clamp, wrap } from '../arena_man.js';

const PARTS = { set: ['makeSet', () => import('./set.js')], props: ['makeProps', () => import('./props.js')], men: ['makeMen', () => import('./men.js')], helm: ['makeHelm', () => import('./helm.js')], threshold: ['makeThreshold', () => import('./threshold.js')], words: ['makeWords', () => import('./words.js')] };
export const BEATS = ['dark', 'wait', 'helmet', 'call', 'walk', 'sand'];
const LONG = { dark: 3, wait: 8, helmet: 6, call: 12.15 }, SHORT = { call: 4 };                  // S  seconds
export const WAY = { floor: 0.38, long: 53.2, short: 48.4, lane: 0.75, side: 1.4, back: 54.6, shut: 46.8, leaves: 44.37, mouth: 41.3, out: 39.5 }; // S  metres, x along the axis, east is +: floor, where they wait, their places left and right of the axis, how far from it a man may go, how far back, how near to the shut gate; the leaves and the edge of the sand (docs/INTRO.md)
const OPEN = [CRACK, OPENED], OPEN_SHORT = [0.3, 3.7], BAR = [LIFT, REST], CLEAR = 0.8;                                  // S  seconds of `call` between which the leaves move; how far open they must be to pass; BAR: the bar is lifted out and laid down
const STEP = { from: [2.55, 2.8], to: [49.75, 50.1], on: [7.35, 7.75], near: [47.95, 49.1], pace: 1.12, soft: 0.9 };                          // S  in the long `call` the pair is led up to the corridor while the bar is carried off, then nearer to the gate: when the other man and he set out, how far, when and how far again, so that the other man stands against the light; metres a second, metres in which they slow down
const PACE = { walk: 1.8, sand: 2.25, later: 2.4, jog: 2.9, side: 0.9, foe: 2.7 };                          // S  metres a second: the first time in the passage and on the sand, in later bouts, with Shift, sideways and backwards, the other man at most
const LEAD = [2.12, 3.7], FACE = { gap: 0.45, wait: 2, turn: 2.2 };                                                                          // S  how far the other man is ahead, in the passage and on the sand: enough to be in view. FACE: at the marks his look goes to him, radians, seconds at most, radians a second
const LED = { from: 11, over: 7, pace: 1.6 };                                                    // S  metres before his mark where he begins to be led to it, over how many, metres a second sideways
const BLINK = 33;                                                                               // S  m  in later bouts his eyes close here for a moment, and the long way over the sand is behind him
const STUCK = { go: 1.15, resume: 3.5 };                                                    // S  seconds without a step: he is waved on; his body goes by itself; the other man stops waiting
const NECK = 0.95;                                  // S  seconds the mouse must rest before the look is drawn, 1/s, radians a second; how far he looks round before his body turns
const HOLD = 0.7, FADE = 2.2, CUT = 0.55;                             // S  seconds of holding that lead to the sand; from black, first and after a jump
const SKIP = ['Space', 'Enter', 'NumpadEnter', 'PadA'], RUN = ['ShiftLeft', 'ShiftRight', 'PadB'];
const SAY = [ // S  beat, second, cue, position, only on the long walk, maximum seconds
  ['wait', 0.65, 'gate.name', 'near', true, 2.95],
  ['wait', 4, 'gate.wait', 'near', true, 3.6],
  ['helmet', 4.3, 'gate.helmet', 'near', true, 2.1],
  ['call', 1.3, 'gate.luck', 'near', true, 2.3],
  ['call', OPENED - .95, 'gate.go', 'gate'], // the leaves speak first: he is sent out when the way is clear
  ['sand', 0.15, 'crowd.emperor', '', true, 3.5],
  ['sand', 4, 'herald.pair'],
];
const HIS = [[28, -0.9], [19, -3.9], [5.5, -3.9], [-6.2, 1.5], [-9.6, 0.4]], MINE = [[28, -2.7], [19.5, -5.5], [5, -4.9]], AFTER = [8.5, -3.6]; // S  the ways over the sand, both on the same side of the stair at x 13 so that they stay near each other, and round the referee; where a man stands who jumped onto the sand

const ease = (k) => k * k * (3 - 2 * k), halt = (m) => { m.wantX = m.wantZ = 0; };

function entranceProfile(opts) {
  const { fame = 0, friend = false, meetings = 0, habit } = opts.entrance ?? {};
  const [fights = 0] = opts.cards?.me ?? [], [, wins = 0] = opts.cards?.foe ?? [];
  const injured = Object.values(opts.wounds ?? {}).some(v => v > 0);
  const danger = opts.skill >= 0.72 || wins >= fights + 4;
  const aggressive = !friend && (habit ? ['rush', 'shove'].includes(habit) : danger);
  const nerves = clamp(0.8 - Math.min(0.65, 0.13 * fights) + 0.2 * injured + 0.15 * danger - 0.1 * friend);
  return { fame, friend, meetings, aggressive, danger, injured, nerves, veteran: fights >= 3, debut: !fights, rivalFame: clamp(wins / 9) };
}

// Choose among recorded takes. Leave routine exchanges free to vary.
function dialogue(cue, p) {
  if (cue === 'gate.name') return p.debut ? 'gate.name.1' : 'gate.name.2';
  if (cue === 'gate.helmet' && p.injured) return 'gate.helmet.2';
  if (cue === 'gate.luck') {
    if (p.friend || p.injured) return 'gate.luck.3';
    if (p.debut || p.danger) return 'gate.luck.1';
    if (p.veteran) return 'gate.luck.2';
  }
  if (cue === 'foe.taunt') return p.meetings ? 'foe.taunt.5' : p.nerves > 0.6 ? 'foe.taunt.2' : 'foe.taunt.1';
}

export async function addIntro(ctx) {
  const parts = {}, all = []; let I = null, veil = null;
  for (const [name, [make, load]] of Object.entries(PARTS)) { // a part that is missing or broken is left out
    try { parts[name] = (await (ctx.introParts?.[name] ?? load)())[make](ctx); if (parts[name]?.then) parts[name] = await parts[name]; all.push(parts[name]); } catch (e) { delete parts[name]; console.info('intro without', name, '-', e.message); }
  }
  const call = (what, ...a) => { for (let i = 0; i < all.length; i++) try { all[i][what]?.(...a); } catch (e) { console.warn('intro:', what, e); all.splice(i--, 1).forEach((p) => { for (const k in parts) if (parts[k] === p) delete parts[k]; // what stands in for it may work
      try { p.end?.(); } catch { /* it is gone */ } }); } };
  const black = (k) => { if (typeof document === 'undefined') return; if (!veil) { if (k <= 0) return; veil = document.createElement('div'); veil.id = 'intro-veil'; veil.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:3'; document.body.append(veil); } if (veil.shown === k) return; veil.shown = k; veil.style.transition = 'none'; veil.style.opacity = k; veil.hidden = k <= 0; };

  // Start every bout with the full ceremony. The player can advance or skip it.
  function plan() { return 'full'; }

  // o: { way, bout, view, input, player, me, foe, hero, foeHero, opts, done }
  function begin(o) {
    end(); const { bout, view, me, foe, player: i } = o, short = o.way === 'short', x = short ? WAY.short : WAY.long, a = me.man, b = foe.man;
    const S = { beat: '', t: 0, short, gate: 0, at: 0, eye: view.eye, me, foe, hero: o.hero, foeHero: o.foeHero, bare: a.kind === 'retiarius', helmet: short ? 1 : 0, opts: o.opts ?? {} };
    S.profile = bout.entrance = entranceProfile(S.opts);
    if (i === 0) bout.mark.reverse(); // his own mark is the nearer one: the other man goes on and turns round to him
    for (const [m, z] of [[a, -WAY.lane], [b, WAY.lane]]) { m.place(x, z, -Math.PI / 2, WAY.floor); m.walks = false; m.setBase(m.fork ? 'lowerFork' : 'lower', 0.01); }
    bout.refs.forEach((r, n) => { r.m.place(-7 + n * 0.8, n ? -4.7 : -0.3, Math.PI / 2, ctx.arena?.sand ?? r.m.y); }); view.yaw = Math.PI / 2 + (short ? 0 : OPENING[0]); view.pitch = short ? -0.02 : OPENING[1]; view.set = false; view.slow = null;
    const p = ctx.player?.pos; I = { ...o, S, short, a, b, i, idle: 0, said: 0, still: 0, manual: false, held: 0, armed: false, auto: false, leg: 0, myLeg: 0, black: 1, fade: FADE, far: x, pan: 0, tilt: 0, from: p ? [p.x, p.y, p.z] : null };
    if (p) p.set(x, WAY.floor, -WAY.lane); // the walk's own body waits here meanwhile: below ground it would hide the house
    ctx.voice?.prepare?.('herald');
    bout.enter = tick; parts.set?.gate?.(0); parts.props?.bar?.(short ? 1 : 0); black(1); call('begin', S); go(short ? 'call' : 'dark'); return S;
  }
  function go(name) { const S = I.S; if (S.beat === name) return; S.beat = name; S.t = 0; if (/walk|sand/.test(name)) { S.gate = 1; parts.set?.gate?.(1); parts.props?.bar?.(1); S.helmet = 1; } if (name === 'call') { S.helmet = 1; if (!parts.threshold) I.bout.world.say('enter', 0, 0, 0); }
    for (const m of [I.a, I.b]) if (name === 'walk' || (name === 'sand' && !m.walks)) { m.walks = true; m.setBase(m.fork ? 'carryFork' : 'carry', 0.4); } call('beat', name, S); if (name === 'walk') I.bout.tell('way', I.i, null); }
  // The next beat, or with `sand` a jump to the marks. A jump is a blink in the dark, never a view from outside.
  function skip(sand = false) {
    if (!I) return;
    const b = I.S.beat, n = BEATS.indexOf(b);
    ctx.voice?.stop?.();
    if (sand && b !== 'sand') { go('walk'); go('sand'); }
    if (!sand && b === 'walk') { cut(); go('sand'); spot(36, -1.2, 0, 0.9); } else if (sand || b === 'sand') { cut(); const [m, f] = [I.i, 1 - I.i].map((k) => I.bout.mark[k]); I.a.place(m[0], m[1], -Math.PI / 2, ctx.arena?.sand ?? 0); I.b.place(f[0], f[1], Math.PI / 2, ctx.arena?.sand ?? 0); seat(-Math.PI / 2); finish(); } else go(BEATS[n + 1]);
  }
  const cut = () => { I.black = 1; I.fade = CUT; I.jumped = true; black(1); }, seat = (yaw) => { const v = I.view; v.yaw = yaw + Math.PI; v.pitch = -0.04; v.set = false; v.slow = null; };
  function spot(x, z, leg, wide) { const y = ctx.arena?.sand ?? 0, { a, b } = I; I.leg = leg; const h = leg ? HIS[leg - 1] : [x - LEAD[1] * 0.5, wide]; a.place(x, z, -Math.PI / 2, y); b.place(h[0], h[1], -Math.PI / 2, y); for (const m of [a, b]) { m.walks = true; m.setBase(m.fork ? 'carryFork' : 'carry', 0.01); } I.far = x; seat(-Math.PI / 2); I.myLeg = x < 6 ? 2 : 0; }

  // ---- every step, in place of Bout.enter
  function tick(dt) {
    if (!I) return; const { S, a, b, bout, input } = I; S.t += dt; I.idle += dt;
    // the key that leads on: a tap when it is let go, a hold as soon as it has been held long enough. What was down when he pressed `begin` does not count
    const down = SKIP.some((k) => input.keys.has(k)); if (!I.armed) I.armed = !down; else if (down) { const was = I.held; I.held += dt; if (was < HOLD && I.held >= HOLD) skip(true); } else { const h = I.held; I.held = 0; if (h > 0 && h < HOLD) { I.tap = false; skip(); } } if (I?.tap) { I.tap = false; if (I.armed && !down) skip(); } if (!I || bout.state !== 'enter') return;
    const T = I.short ? SHORT : LONG; if (S.beat === 'call') { const [q, r] = I.short ? OPEN_SHORT : OPEN; const u = clamp((S.t - q) / (r - q)); parts.set?.gate?.(u); S.gate = parts.set?.open ?? ease(u); if (!I.short) parts.props?.bar?.(clamp((S.t - BAR[0]) / (BAR[1] - BAR[0]))); } if (T[S.beat] && S.t >= T[S.beat]) go(BEATS[BEATS.indexOf(S.beat) + 1]); speak(S);
    parts.words?.hold?.(I.held / HOLD);
    S.at = parts.threshold?.at?.(S.eye) ?? clamp((WAY.short - S.eye.x) / (WAY.short - WAY.out + 2));
    bout.body(I.i, dt); bout.body(1 - I.i, dt); a.accel = b.accel = S.beat === 'call' && !I.short ? 3.2 : 7; const free = /walk|sand/.test(S.beat);
    if (free) { mine(dt); his(dt); } else for (const [m, z] of [[a, -WAY.lane], [b, WAY.lane]]) stand(m, z);
    rail(a); rail(b); if (free && a.x < WAY.out - 3) bout.fence(a, true); if (free && b.x < WAY.out - 3) bout.fence(b, true); draw(dt);
    if (S.beat === 'walk' && a.x < WAY.out) go('sand'); if (I.short && S.beat === 'sand' && a.x < BLINK && !I.jumped) { cut(); spot(AFTER[0], AFTER[1], HIS.length - 2, 0.6); } const [mx, mz] = bout.mark[I.i], at = (bout.mark[0][0] + bout.mark[1][0]) / 2, u = { x: at, z: mz }; bout.refs[0].go(at, mz + 1.2, a.x < 14 ? { x: a.x, z: a.z } : u, 'watch', 1.3); bout.refs[1]?.go(at + 0.8, mz - 3.2, { x: b.x, z: b.z }, 'watch', 1.3);
    if (S.beat === 'sand' && Math.hypot(a.x - mx, a.z - mz) < 1.5 && I.there) { const g = wrap(Math.atan2(a.x - b.x, a.z - b.z) - I.view.yaw); I.facing = (I.facing ?? 0) + dt; if (Math.abs(g) < FACE.gap || I.facing > FACE.wait) finish(); else if (input.idle > .55) I.view.yaw = wrap(I.view.yaw + clamp(g * 4, -FACE.turn, FACE.turn) * dt); }
  }
  // He stands in his place. Once the crew has the bar off its hooks, the two are led up to the corridor, so that the gate opens before them and not far away.
  function stand(m, z) {
    const { S, a } = I, mine_ = m === a, up = !I.short && S.beat === 'call' && S.t > STEP.from[+mine_], x = I.short ? WAY.short : up ? (S.t > STEP.on[+mine_] ? STEP.near : STEP.to)[+mine_] : WAY.long, d = m.x - x;
    halt(m); m.wantZ = clamp((z - m.z) * 2, -0.5, 0.5);
    if (up && d > 0.12) { m.walks = true; m.wantX = -Math.min(STEP.pace, 0.22 + d / STEP.soft); m.wantYaw = -Math.PI / 2; return; }
    m.walks = false; m.wantX = clamp(-d * 2, -0.5, 0.5); m.wantYaw = mine_ ? round(-Math.PI / 2) : -Math.PI / 2;
  }
  const pace = () => (I.short ? PACE.later : I.S.beat === 'sand' ? PACE.sand : PACE.walk);
  function speak(S) {
    for (let k = 0; k < SAY.length; k++) {
      const [b, t, original, who, long, max] = SAY[k];
      const taunt = original === 'gate.wait' && S.profile.aggressive && S.t < t + 0.6;
      const cue = taunt ? 'foe.taunt' : original;
      const start = I.short && cue === 'gate.go' ? 3.4 : t;
      // If the previous line is still playing, use the rest of the beat.
      // Drop the request when the scene advances or the player skips.
      const end = cue === 'gate.wait' || cue === 'gate.go' ? Infinity : cue === 'gate.luck' ? 3.8 : start + 1;
      if (S.beat !== b || S.t < start || S.t > end || I.said & (1 << k) || (long && I.short)) continue;
      if (cue === 'gate.helmet' && S.bare) continue;
      if (cue === 'crowd.emperor' && S.opts.day?.last) continue;
      const { names, cards } = S.opts, me = I.a, foe = I.b;
      const at = taunt ? [foe.head[0], foe.head[1], foe.head[2]] : who === 'near' ? [me.head[0] + 0.5, me.head[1], me.head[2] - 0.5] : who === 'gate' ? [WAY.leaves + 0.5, 1.7, 0.6] : undefined;
      const fill = cue === 'herald.pair' ? { names, kinds: { me: me.kind, foe: foe.kind }, cards } : undefined;
      const lineId = dialogue(cue, S.profile);
      const played = ctx.voice?.say?.(cue, { at, fill, max, lineId, as: taunt ? 'foe' : undefined });
      if (played) I.said |= 1 << k;
      if (fill && (played || S.t >= start + 0.9)) {
        I.said |= 1 << k;
        const duration = played?.time ?? 9;
        S.secondAt = S.t + (played?.secondAt ?? duration * 0.5);
        S.pairEnd = S.t + duration;
        I.responses = [[S.secondAt, me, S.profile.fame], [S.pairEnd, foe, S.profile.rivalFame]];
      }
    }
    if (S.beat === 'sand' && I.responses?.length && S.t >= I.responses[0][0]) {
      const [, man, fame] = I.responses.shift(), strength = 0.32 + 0.62 * fame;
      ctx.crowd?.react?.(fame >= 0.75 ? 'stand' : fame > 0.2 ? 'cheer' : 'clap', strength, [man.x, 1, man.z]);
      ctx.sound?.event?.(fame > 0.2 ? 'cheer' : 'applause', undefined, { gain: strength * 0.55 });
    }
  }
  // His own steps. He goes where he looks; along the passage the walls lead him.
  function mine(dt) {
    const { a, S, input, view } = I, o = I.me.order, run = RUN.some((k) => input.keys.has(k)), f = o.forward, r = o.right; if (f || r) { I.still = 0; I.auto = false; I.manual = true; } else I.still += dt;
    if (I.still > (I.manual ? STUCK.resume : STUCK.go)) I.auto = true;
    const top = run ? PACE.jog : pace(); let yaw = view.yaw + Math.PI, k = 0, s = 0;
    if (I.auto) { while (I.myLeg < MINE.length && a.x < MINE[I.myLeg][0] + 0.5) I.myLeg++; const m = a.x > WAY.out ? [WAY.out - 1, -WAY.lane] : MINE[I.myLeg] ?? I.bout.mark[I.i], d = Math.hypot(m[0] - a.x, m[1] - a.z); yaw = Math.atan2(m[0] - a.x, m[1] - a.z); k = Math.min(top, d * 1.5); } else { const l = Math.hypot(f, r) || 1; k = (f / l) * (f > 0 ? (r ? Math.min(top, 1.6) : top) : PACE.side) * Math.min(1, l); s = (r / l) * PACE.side * Math.min(1, l); }
    if (I.auto && I.myLeg === MINE.length && k < .45) { k = 0; yaw = -Math.PI/2; }
    a.walks = k > 0.3 && Math.abs(s) < k; a.wantYaw = k || s ? yaw : round(a.yaw); const sn = Math.sin(yaw), cs = Math.cos(yaw); a.wantX = sn * k - cs * s; a.wantZ = cs * k + sn * s; I.far = Math.min(I.far, a.x);
    // Nobody walks past the referee. Whoever comes near is led to his mark, also when he aimed a few metres beside it.
    if (S.beat === 'sand' && !I.auto && a.wantX < -0.3) { const [mx, mz] = I.bout.mark[I.i], near = ease(clamp((mx + LED.from - a.x) / LED.over)); a.wantZ += (clamp((mz - a.z) * 1.2, -LED.pace, LED.pace) - a.wantZ) * near; a.wantX = Math.max(a.wantX, Math.min(0, (mx - a.x) * 1.5)); }
  }
  // The other man walks beside him, a little ahead, further on the sand, and waits for him only a while.
  function his(dt) {
    const { a, b } = I, mark = I.bout.mark[1 - I.i]; while (I.leg < HIS.length && b.x < HIS[I.leg][0] + 0.6) I.leg++;
    const inn = b.x > WAY.out, to = inn ? [WAY.out - 1.5, WAY.lane] : HIS[I.leg] ?? mark, last = !inn && I.leg >= HIS.length, dx = to[0] - b.x, dz = to[1] - b.z, d = Math.hypot(dx, dz), lead = a.x - b.x, want = LEAD[0] + (LEAD[1]-LEAD[0])*ease(clamp((43-b.x)/14));
    if (last && (d < 0.3 || I.there)) { I.there = d < 0.6; b.walks = false; b.wantX = clamp(dx * 2, -0.4, 0.4); b.wantZ = clamp(dz * 2, -0.4, 0.4); b.wantYaw = Math.atan2(a.x - b.x, a.z - b.z); b.watch(a.head[0], a.head[1], a.head[2]); return; }
    // Let him gather his weight before the first step. Avoid a sprint
    // followed by a stop while the player is still waiting for the cue.
    const leaving = I.S.beat === 'walk';
    const start = leaving ? ease(clamp((I.S.t-.1)/.65)) : 1;
    const base = pace(), limit = leaving ? 2.08 : PACE.foe;
    const v = last ? Math.min(base, 0.35 + d * 1.2) : b.x < 3 ? base : start * clamp(Math.max(0,-a.wantX) + (want - lead) * 1.12, 0, limit), yaw = Math.atan2(dx, dz), turn = clamp(1.2 - Math.abs(wrap(yaw - b.yaw)) * 0.8); b.walks = v > 0.5; b.turnRate = 3.4;
    if (v > 0.25) { b.accel = 3.65; b.wantYaw = yaw; b.wantX = Math.sin(yaw) * v * turn; b.wantZ = Math.cos(yaw) * v * turn; } else halt(b);
  }
  // Standing, his body follows only when he looks far round.
  function round(rest) { const a = I.a, g = wrap(I.view.yaw + Math.PI - rest); return rest + Math.sign(g) * Math.max(0, Math.abs(g) - NECK); }
  // The passage: not into its walls, not through the shut leaves, not back into the house.
  function rail(m) {
    const inn = m.x > WAY.mouth - 1.5, G = 5, lim = (gap) => gap * G; if (inn) { m.wantZ = Math.min(m.wantZ, lim(WAY.side - m.z)); m.wantZ = Math.max(m.wantZ, -lim(WAY.side + m.z)); }
    m.wantX = Math.min(m.wantX, lim((I.S.beat === 'sand' && m.x < WAY.out + 1 ? WAY.out : WAY.back) - m.x)); if (I.S.gate < CLEAR) m.wantX = Math.max(m.wantX, -lim(m.x - WAY.shut));
  }
  function draw(dt) {
    if (I.black > 0) I.black = Math.max(0, I.black - dt / I.fade);
    direct(I, parts, dt);
  }
  function finish() { const { bout, done, a, b } = I; for (const m of [a, b]) { m.walks = m.through = false; } end(); ctx.crowd?.react?.('hush', 1); bout.go('ready'); done?.(); }
  // Everything back as it was. Safe at any time.
  function end() { if (!I) return; const { bout, from } = I, p = ctx.player?.pos; if (bout.enter === tick) delete bout.enter; I.view.entranceFocus = 0; delete I.a.ceremony; delete I.b.ceremony; for (const h of parts.men?.men ?? []) delete h.m.ceremony; I = null; call('end'); parts.set?.gate?.(1); if (veil && !veil.hidden) { veil.shown = null; veil.style.transition = `opacity ${CUT}s`; veil.style.opacity = 0; } if (p && from && from[1] > -5) p.set(...from); }
  // Once for every picture, after the men have moved.
  // Follow the planted foot. The sword arm swings with the opposite leg,
  // while the shield takes longer to reverse and settles after the last step.
  function carryStride(m, dt) {
    const pose = m.entrancePose;
    if (!pose) return;
    const [left,right] = m.feet;
    const span = (left.x-right.x)*Math.sin(m.yaw)+(left.z-right.z)*Math.cos(m.yaw);
    const stride = clamp(span*1.52,-1,1)*clamp(m.speedNow/1.35);
    const lag = pose.load = (pose.load ?? 0)+(stride-(pose.load ?? 0))*(1-Math.exp(-dt*8));
    const heavy = m.fork || m.kind === 'hoplomachus';
    pose[14] += (heavy ? .018 : .05)*stride;
    pose[13] += .013*Math.abs(stride);
    if (m.modeL === 1) {
      pose[23] -= .046*lag;
      pose[24] += 2.3*lag;
      pose[25] -= 3.2*lag;
      pose[22] -= .012*Math.abs(stride-lag);
    }
  }
  function frame(dt) { if (I && ctx.fight?.paused) { I.held = 0; I.armed = false; return; } if (!I || !dt) return; black(ease(I.black)); acting(I.S, parts);
    const step = dt * (ctx.fight?.slow ?? 1);
    call('update', step, I.S);
    if (I.S.beat === 'walk' || I.S.beat === 'sand') {
      carryStride(I.a,step);
      carryStride(I.b,step);
    }
  }
  // What was pressed in this picture, before play.js forgets it: a tap shorter than a picture counts too, and a key that does nothing brings the hint.
  function taps(set) { if (!I) return; for (const k of set) if (SKIP.includes(k)) { if (!I.input.keys.has(k)) I.tap = true; } else if (!(/walk|sand/.test(I.S.beat) && /^(Key[WASD]|Arrow|Shift|Pad)/.test(k))) parts.words?.need?.(); }
  ctx.updates?.push(frame);
  return (ctx.intro = { plan, begin, end, skip, taps, frame, parts, get on() { return !!I; }, get beat() { return I?.S.beat ?? ''; }, get low() { if (!I) return 0;
      const { beat, t } = I.S;
      if (beat === 'walk') return 1.6 - .42*ease(clamp(t/1.1));
      if (beat === 'sand') return 1.18 - .68*ease(clamp(t/2.4));
      if (beat === 'helmet') return 1.6 + .34*ease(clamp(t/.9))*(1-ease(clamp((t-4.5)/1.4)));
      return 1.6; } /* how far his board sinks: see carry() in view.js */, get S() { return I?.S ?? null; }, get state() { return I; } });
}
