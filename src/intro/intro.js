import { LIFT, REST, CRACK, OPENED, timber } from './beam.js';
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
const PACE = { walk: 1.8, sand: 2.25, later: 2.4, jog: 2.9, side: 0.9, foe: 2.7 };                          // S  metres a second: the first time in the passage and on the sand, in later bouts, with Shift, sideways and backwards, the other man at most
const LEAD = [1.6, 5], FACE = { gap: 0.45, wait: 2, turn: 2.2 };                                                                          // S  how far the other man is ahead, in the passage and on the sand: enough to be in view. FACE: at the marks his look goes to him, radians, seconds at most, radians a second
const BLINK = 33;                                                                               // S  m  in later bouts his eyes close here for a moment, and the long way over the sand is behind him
const STUCK = { wave: 9, go: 2.4, alone: 6 };                                                    // S  seconds without a step: he is waved on; his body goes by itself; the other man stops waiting
const LOOK = { rest: 1.4, pull: 0.7, top: 0.38 }, NECK = 0.95;                                  // S  seconds the mouse must rest before the look is drawn, 1/s, radians a second; how far he looks round before his body turns
const HOLD = 0.7, FADE = 2.2, CUT = 0.55;                             // S  seconds of holding that lead to the sand; from black, first and after a jump
const SKIP = ['Space', 'Enter', 'NumpadEnter', 'PadA'], RUN = ['ShiftLeft', 'ShiftRight', 'PadB'];
const SAY = [ // S  beat, second, cue, position, only on the long walk, maximum seconds
  ['wait', 0.65, 'gate.name', 'near', true, 2.95],
  ['wait', 4, 'gate.wait', 'near', true, 3.6],
  ['helmet', 4.3, 'gate.helmet', 'near', true, 2.1],
  ['call', 1.3, 'gate.luck', 'near', true, 2.3],
  ['call', CRACK + .24, 'gate.go', 'gate'],
  ['sand', 0.15, 'crowd.emperor', '', true, 3.5],
  ['sand', 4, 'herald.pair'],
];
const HIS = [[28, 1.4], [19, 3.4], [5, 3.4], [-6.8, 2.6], [-9.6, 0.4]], MINE = [[20, -4], [5, -3.6]], AFTER = [8.5, -3.6]; // S  the ways over the sand, round the stair at x 13 and round the referee; where a man stands who jumped onto the sand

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
    bout.refs.forEach((r, n) => { r.m.place(-7 + n * 0.8, n ? -4.7 : -0.3, Math.PI / 2, ctx.arena?.sand ?? r.m.y); }); view.yaw = Math.PI / 2; view.pitch = -0.02; view.set = false; view.slow = null;
    const p = ctx.player?.pos; I = { ...o, S, short, a, b, i, idle: 0, said: 0, still: 0, foeStill: 0, held: 0, armed: false, auto: false, waved: false, leg: 0, myLeg: 0, black: 1, fade: FADE, far: x, look: [0, 0, 0], from: p ? [p.x, p.y, p.z] : null };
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
    bout.body(I.i, dt); bout.body(1 - I.i, dt); a.accel = b.accel = 7; const free = /walk|sand/.test(S.beat);
    if (free) { mine(dt); his(dt); } else for (const [m, z] of [[a, -WAY.lane], [b, WAY.lane]]) { halt(m); m.wantYaw = m === a ? round(-Math.PI / 2) : -Math.PI / 2; const x = I.short ? WAY.short : WAY.long; m.wantX = clamp((x - m.x) * 2, -0.5, 0.5); m.wantZ = clamp((z - m.z) * 2, -0.5, 0.5); }
    rail(a); rail(b); if (free && a.x < WAY.out - 3) bout.fence(a, true); if (free && b.x < WAY.out - 3) bout.fence(b, true); draw(dt);
    if (S.beat === 'walk' && a.x < WAY.out) go('sand'); if (I.short && S.beat === 'sand' && a.x < BLINK && !I.jumped) { cut(); spot(AFTER[0], AFTER[1], HIS.length - 2, 0.6); } const [mx, mz] = bout.mark[I.i], at = (bout.mark[0][0] + bout.mark[1][0]) / 2, u = { x: at, z: mz }; bout.refs[0].go(at, mz + 1.2, a.x < 14 ? { x: a.x, z: a.z } : u, 'watch', 1.3); bout.refs[1]?.go(at + 0.8, mz - 3.2, { x: b.x, z: b.z }, 'watch', 1.3);
    if (S.beat === 'sand' && Math.hypot(a.x - mx, a.z - mz) < 1.5 && I.there) { const g = wrap(Math.atan2(a.x - b.x, a.z - b.z) - I.view.yaw); I.facing = (I.facing ?? 0) + dt; if (Math.abs(g) < FACE.gap || I.facing > FACE.wait) finish(); else I.view.yaw = wrap(I.view.yaw + clamp(g * 4, -FACE.turn, FACE.turn) * dt); }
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
    const { a, S, input, view } = I, o = I.me.order, run = RUN.some((k) => input.keys.has(k)), f = o.forward, r = o.right; if (f || r) { I.still = 0; I.auto = false; } else I.still += dt;
    if (!I.auto && I.still > STUCK.wave && !I.waved) { I.waved = true; I.bout.tell('word', I.i, S.beat === 'walk' ? 'Walk through the gate.' : 'The referee waves you on.'); if (parts.words?.line) parts.words.line('walk'); } if (I.still > STUCK.go) I.auto = true; if (I.still === 0) I.waved = false;
    const top = run ? PACE.jog : pace(); let yaw = view.yaw + Math.PI, k = 0, s = 0;
    if (I.auto) { while (I.myLeg < MINE.length && a.x < MINE[I.myLeg][0] + 0.5) I.myLeg++; const m = a.x > WAY.out ? [WAY.out - 1, -WAY.lane] : MINE[I.myLeg] ?? I.bout.mark[I.i], d = Math.hypot(m[0] - a.x, m[1] - a.z); yaw = Math.atan2(m[0] - a.x, m[1] - a.z); k = Math.min(top, d * 1.5); } else { const l = Math.hypot(f, r) || 1; k = (f / l) * (f > 0 ? (r ? Math.min(top, 1.6) : top) : PACE.side) * Math.min(1, l); s = (r / l) * PACE.side * Math.min(1, l); }
    a.walks = k > 0.3 && Math.abs(s) < k; a.wantYaw = k || s ? yaw : round(a.yaw); const sn = Math.sin(yaw), cs = Math.cos(yaw); a.wantX = sn * k - cs * s; a.wantZ = cs * k + sn * s; I.far = Math.min(I.far, a.x);
  }
  // The other man walks beside him, a little ahead, further on the sand, and waits for him only a while.
  function his(dt) {
    const { a, b } = I, mark = I.bout.mark[1 - I.i]; I.foeStill = I.still > STUCK.alone ? I.foeStill + dt : 0; while (I.leg < HIS.length && b.x < HIS[I.leg][0] + 0.6) I.leg++;
    const inn = b.x > WAY.out, to = inn ? [WAY.out - 1.5, WAY.lane] : HIS[I.leg] ?? mark, last = !inn && I.leg >= HIS.length, dx = to[0] - b.x, dz = to[1] - b.z, d = Math.hypot(dx, dz), lead = a.x - b.x, want = inn || b.x > 34 ? LEAD[0] : LEAD[1];
    if (last && (d < 0.3 || I.there)) { I.there = d < 0.6; b.walks = false; b.wantX = clamp(dx * 2, -0.4, 0.4); b.wantZ = clamp(dz * 2, -0.4, 0.4); b.wantYaw = Math.atan2(a.x - b.x, a.z - b.z); b.watch(a.head[0], a.head[1], a.head[2]); return; }
    const base = pace(), v = last ? Math.min(base, 0.35 + d * 1.2) : I.foeStill ? base : clamp(base + (want - lead) * 0.9, 0, PACE.foe), yaw = Math.atan2(dx, dz), turn = clamp(1.2 - Math.abs(wrap(yaw - b.yaw)) * 0.8); b.walks = v > 0.5; b.turnRate = 3.4;
    if (v > 0.25) { b.wantYaw = yaw; b.wantX = Math.sin(yaw) * v * turn; b.wantZ = Math.cos(yaw) * v * turn; } else halt(b);
  }
  // Standing, his body follows only when he looks far round.
  function round(rest) { const a = I.a, g = wrap(I.view.yaw + Math.PI - rest); return rest + Math.sign(g) * Math.max(0, Math.abs(g) - NECK); }
  // The passage: not into its walls, not through the shut leaves, not back into the house.
  function rail(m) {
    const inn = m.x > WAY.mouth - 1.5, G = 5, lim = (gap) => gap * G; if (inn) { m.wantZ = Math.min(m.wantZ, lim(WAY.side - m.z)); m.wantZ = Math.max(m.wantZ, -lim(WAY.side + m.z)); }
    m.wantX = Math.min(m.wantX, lim((I.S.beat === 'sand' && m.x < WAY.out + 1 ? WAY.out : WAY.back) - m.x)); if (I.S.gate < CLEAR) m.wantX = Math.max(m.wantX, -lim(m.x - WAY.shut));
  }
  // What draws the eye while the mouse rests: the gate, the man with the helmet, the house, the referee.
  function draw(dt) {
    const { a, b, S, view, input } = I; if (I.black > 0) { I.black = Math.max(0, I.black - dt / I.fade); } const h = S.beat === 'helmet' ? parts.helm?.gaze ?? 0 : 0; if (input.idle < (h ? 0.5 : LOOK.rest)) return; const e = S.eye, L = I.look, put = (x, y, z) => { L[0] = x; L[1] = y; L[2] = z; }, q = I.bout.refs[0].m;
    if (h > 0.05 && parts.helm.at) put(...(Array.isArray(parts.helm.at) ? parts.helm.at : [parts.helm.at.x, parts.helm.at.y, parts.helm.at.z])); else if (S.beat === 'call' && !S.short && S.t < REST + .55) {
      const beam = timber(S.t);
      put(beam.x, beam.y + .28, beam.z * .72);
    } else if (S.beat === 'wait' && S.t > 3 && S.t < 6.5) put(b.head[0] - 0.5, b.head[1] - 0.15, b.head[2]); else if (S.beat === 'sand' && a.x > 30) put(-16, 16, a.z * 0.5); else if (S.beat === 'sand' && a.x > 6) put(...(MINE[I.myLeg] ? [MINE[Math.min(1, a.x < 20 ? 1 : 0)][0] - 4, 1.5, -4] : [q.x, 1.4, q.z])); else if (S.beat === 'sand') put(I.there ? b.head[0] : q.x, 1.3, I.there ? b.head[2] : q.z); else put(WAY.leaves - 4, 1.2, 0);
    const dx = L[0] - e.x, dz = L[2] - e.z, d = Math.hypot(dx, dz); if (d < (h ? 0.1 : 0.6)) return; const w = h || clamp((input.idle - LOOK.rest) / 1.2), k = I.auto ? Math.max(w, 0.5) : w, m = LOOK.top * (h ? 2.2 : 1) * dt * k, g = wrap(Math.atan2(-dx, -dz) - view.yaw), p = clamp(Math.atan2(L[1] - e.y, d), -0.4, 0.3) - view.pitch; view.yaw = wrap(view.yaw + clamp(g * LOOK.pull * (h ? 3 : 1) * dt * k, -m, m)); view.pitch += clamp(p * LOOK.pull * (h ? 3 : 1) * dt * k, -m, m);
  }
  function finish() { const { bout, done, a, b } = I; for (const m of [a, b]) { m.walks = m.through = false; } end(); ctx.crowd?.react?.('hush', 1); bout.go('ready'); done?.(); }
  // Everything back as it was. Safe at any time.
  function end() { if (!I) return; const { bout, from } = I, p = ctx.player?.pos; if (bout.enter === tick) delete bout.enter; I = null; call('end'); parts.set?.gate?.(1); if (veil && !veil.hidden) { veil.shown = null; veil.style.transition = `opacity ${CUT}s`; veil.style.opacity = 0; } if (p && from && from[1] > -5) p.set(...from); }
  // Once for every picture, after the men have moved.
  function frame(dt) { if (I && ctx.fight?.paused) { I.held = 0; I.armed = false; return; } if (!I || !dt) return; black(ease(I.black)); call('update', dt * (ctx.fight?.slow ?? 1), I.S); }
  // What was pressed in this picture, before play.js forgets it: a tap shorter than a picture counts too, and a key that does nothing brings the hint.
  function taps(set) { if (!I) return; for (const k of set) if (SKIP.includes(k)) { if (!I.input.keys.has(k)) I.tap = true; } else if (!(/walk|sand/.test(I.S.beat) && /^(Key[WASD]|Arrow|Shift|Pad)/.test(k))) parts.words?.need?.(); }
  ctx.updates?.push(frame);
  return (ctx.intro = { plan, begin, end, skip, taps, frame, parts, get on() { return !!I; }, get beat() { return I?.S.beat ?? ''; }, get low() { return !I ? 0 : /walk|sand/.test(I.S.beat) ? 0.5 : 1.6; } /* how far his board sinks: see carry() in view.js */, get S() { return I?.S ?? null; }, get state() { return I; } });
}
