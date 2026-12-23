// In the page, for tools/ending/film.mjs: forces an ending, plays a person at the mouse through it, and measures every step. Works on the light stage and in the real page.
import { setSeed, BONE, clamp, wrap } from '/src/arena_man.js';
import { GATES, inside } from '/src/arena_fight.js';

export const ENDINGS = { 'win-mercy': { won: true, released: true }, 'win-refused-strike': { won: true, released: false, strike: true }, 'win-refused-spare': { won: true, released: false }, 'lose-mercy': { won: false, released: true }, 'lose-killed': { won: false, released: false }, draw: { draw: true }, 'win-sword': { won: true, released: true, sword: true } };
const STEP = 1 / 60, DEG = 180 / Math.PI, V = () => new Float64Array(3), A = V(), FEW = [0, 3, 5, BONE.hand_l, BONE.hand_r, BONE.calf_l, BONE.calf_r, BONE.foot_l, BONE.foot_r, BONE.ball_l, BONE.ball_r].filter((b) => b !== undefined), NAME = Object.fromEntries(Object.entries(BONE).map(([k, v]) => [v, k]));
// metres from the joint to the skin or sole under it, S: a joint lower than this has its flesh in the sand. A standing man has the ball of his foot at 0.06
const ROOM = (n) => (/^foot/.test(n) ? 0.055 : /^ball/.test(n) ? 0.045 : /^calf/.test(n) ? 0.05 : /^hand/.test(n) ? 0.025 : /^head/.test(n) ? 0.06 : 0.08), DEEP = 0.015;

export function makeFilm(g) {
  const S = { t: 0 }, ctx = g.ctx, { games } = ctx.arena, F = ctx.fight; let o, r, last, rows, events, todo, q0 = new ctx.THREE.Quaternion(), was = null;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, ground = () => ctx.arena.sand ?? 0;
  const who = (m) => (m === F.me?.man ? 'me' : m === F.foe?.man ? 'foe' : games.refs.includes(m) ? `ref${games.refs.indexOf(m)}` : games.staff.includes(m) ? ['raker', 'porter', 'bearer'][games.staff.indexOf(m)] : m.kind);
  // the name of the present moment: the new course has one, the old one only states
  S.beat = () => { const b = F.bout; if (!b) return F.mode; if (b.beat) return b.beat; return b.state === 'end' ? (F.me.man.palm ? 'end+palm' : 'end') : b.stage ? `${b.state}/${b.stage}` : b.state; };
  S.begin = (job) => {
    o = { ...ENDINGS[job.end], ...job }; setSeed(o.seed ?? 5); r = (o.seed ?? 5) * 7919 + 1; if (F.mode !== 'off') F.leave(); if (F.start(o.kind, 1, { intro: 'off' }) === false) throw new Error(`no ${o.kind}`);
    document.getElementById('intro').hidden = true; Object.assign(S, { t: 0, over: false, rest: 1.5, glance: null, way: null, told: 0, dizzy: 0 }); rows = []; events = []; last = null; was = null; const b = F.bout; b.opts = { ...(b.opts ?? {}), ...(o.sword ? { day: { ...(b.opts?.day ?? {}), sword: true } } : {}) };
    const share = o.share ?? (o.released ? 0.84 : 0.16); b.judge = () => share; b.decide = function () { this.released = !!o.released; this.with = this.share > 0.5 === this.released; };
    const hear = b.on; b.on = (k, w, d) => { if (S.live) events.push([+S.t.toFixed(2), k, w === F.me ? 'me' : w === F.foe ? 'foe' : '', d?.name ?? d?.what ?? '', d?.say ?? '']); return hear?.(k, w, d); };
    S.live = false; for (let i = 0; i < 600 && b.state !== 'fight'; i++) move(1 / 30); if (b.state !== 'fight') throw new Error(`no fight: ${b.state}`);
    const a = F.me.man, e = F.foe.man, x = e.x - a.x, z = e.z - a.z, l = Math.hypot(x, z) || 1; e.place(a.x + (x / l) * 1.75, a.z + (z / l) * 1.75, e.yaw); b.minds.fill(null); b.fought = 70; for (let i = 0; i < 12; i++) move(STEP); // as near as after a blow, and after a fight that was one
    for (const f of [F.me, F.foe]) { f.strength = Math.min(f.strength, 55); f.breath = 30; } S.live = true; S.t = 0;
    if (o.draw) b.both('time'); else { const f = o.won ? F.foe : F.me; f.strength = o.wounded ? 15 : 30; f.beaten('wounds'); }
  };
  // ---- a person: rests the mouse, looks about a little, does what he is told, takes the palm, runs a lap, goes to the gate
  function turn(yaw, pitch, top) { const v = F.view, k = Math.min(1, top); F.input.turn(clamp(wrap(v.yaw - yaw) * 0.12, -k * STEP, k * STEP), pitch === null ? 0 : clamp((v.pitch - pitch) * 0.12, -k * STEP * 0.6, k * STEP * 0.6)); }
  const toward = (x, z) => { const m = F.me.man; return Math.atan2(-(x - m.x), -(z - m.z)); };
  function person(dt) {
    const b = F.bout, i = F.input, me = F.me, m = me.man, e = F.foe.man, beat = S.beat(), key = (k, on) => (on ? i.keys.has(k) || i.down(k) : i.keys.has(k) && i.up(k)); if (F.mode !== 'bout') return; const mine = b.player, tell = (b.stage === 'order' || beat === 'order') && !b.sure;
    let go = null; if (o.quick && /answer|mercy|refusal|verdict|palm|end/.test(beat) && S.t > (S.hurry ??= S.t + 1.5)) key('Enter', Math.floor(S.t * 4) % 2 === 0);
    if (tell) { S.told += dt; const want = toward(e.x, e.z), off = Math.abs(wrap(want - F.view.yaw)); if (o.strike) { if (S.told > 1 && off > 0.4) turn(want, -0.35, 1.8); else { const on = S.told > 1.6 && S.told % 1.2 > 0.9; if (on && !S.pressed) { S.pressed = true; events.push([+S.t.toFixed(2), 'PRESS', 'me', '', '']); } key('Left', on); } } }
    else key('Left', false);
    const holds = m.palm || (b.result && !b.result.palm.includes(mine)), out = b.steers !== false && (/lap|way|gate/.test(beat) || (b.state === 'end' && (o.won || o.draw ? holds || (b.palms && !b.palms.includes(mine)) : true))) && !b.out?.[mine]?.auto;
    if (out) { S.walk = (S.walk ?? 0) + dt; const G = GATES[b.gate ?? b.out?.[mine]?.gate ?? (o.draw ? mine : o.won ? 1 - (b.pair.home ?? 0) : b.pair.home ?? 0)];
      if ((o.won || o.draw) && !/way|gate/.test(beat) && S.walk < (o.lap ?? 24) + 1.5) { if (S.walk > 1.5) { const a = Math.atan2(m.z / 17, m.x / 30) + 0.35 * (S.round ??= rnd() < 0.5 ? -1 : 1); go = [Math.cos(a) * 30, Math.sin(a) * 17]; } } else go = Math.hypot(m.x - G.in[0], m.z - G.in[1]) > 2 && !S.inGate ? G.in : ((S.inGate = true), G.out); // along the wall, then out
    } key('KeyW', !!go && (!S.halt || S.t > S.halt)); if (go) { S.glance = null; return turn(toward(...go), -0.03, 1.5); }
    const k = games.bearer; if (/palm|end/.test(beat) && k.job?.man === m && Math.hypot(k.x - m.x, k.z - m.z) < 5) { const a = toward(k.x, k.z); if (Math.abs(wrap(a - F.view.yaw)) > 0.5) turn(a, -0.08, 1.4); return; } // somebody comes to him: he looks round
    if ((S.rest -= dt) > 0) return; if (!S.glance) { const s = rnd() < 0.5 ? -1 : 1; S.glance = { t: 0.45 + rnd() * 0.4, x: s * (0.35 + rnd() * 0.7), y: (rnd() - 0.6) * 0.3 }; } i.turn(S.glance.x * dt * -1, S.glance.y * dt * -1); if ((S.glance.t -= dt) < 0) { S.glance = null; S.rest = 3 + rnd() * 4.5; }
  }
  function move(dt) { if (F.paused) F.hud.act.resume(); if (g.tick) g.tick(dt); else { for (const u of ctx.updates) u(dt, (S.clock = (S.clock ?? 0) + dt)); ctx.view?.(); } }
  // ---- one step, measured
  S.step = () => {
    if (S.over) return false; person(STEP); move(STEP); S.t += STEP; const b = F.bout, c = g.camera; if (!b || F.mode !== 'bout') { S.over = true; if (!b) return false; }
    const name = S.beat(), me = F.me.man, foe = F.foe.man, y0 = ground(); if (last?.name !== name) rows.push((last = { name, from: S.t, to: S.t, look: 0, drawn: 0, jump: 0, high: [9, -9], ref: [99, 0], foe: [99, 0], touch: {}, sunk: {}, near: {}, low: {} })); const L = last; L.to = S.t;
    if (S.blind > 0) S.blind--; else if (was) { const w = Math.min(1, Math.abs(q0.dot(c.quaternion))), a = (2 * Math.acos(w) * DEG) / STEP, d = Math.hypot(c.position.x - was[0], c.position.y - was[1], c.position.z - was[2]) / STEP; if (a > L.look) { L.look = a; L.at = S.t; } if (F.input.idle > 0.15) L.drawn = Math.max(L.drawn, a); L.jump = Math.max(L.jump, d); } q0.copy(c.quaternion); was = [c.position.x, c.position.y, c.position.z];
    const lim = (l, v) => { l[0] = Math.min(l[0], v); l[1] = Math.max(l[1], v); }, far = (p, q) => Math.hypot(p.x - q.x, p.z - q.z); lim(L.high, c.position.y - y0); lim(L.ref, far(me, games.refs[0])); lim(L.foe, far(me, foe));
    const add = (l, k, v) => { const e = (l[k] ??= { n: 0, worst: v, at: S.t }); e.n += STEP; if (v < e.worst) { e.worst = v; e.at = S.t; } }; if (++S.dizzy % 4) return true; const men = games.men.filter((m) => m.shown);
    men.forEach((m, i) => { for (let j = i + 1; j < men.length; j++) { const d = far(m, men[j]); if (d < 0.45 && !m.carried && !men[j].carried) add(L.touch, `${who(m)}-${who(men[j])}`, d); }
      if (Math.hypot(m.x - me.x, m.z - me.z) > 25 || inside(m.x, m.z) < 0.5) return; let low = 9; for (const k of FEW) { m.world(k, null, A); const h = A[1] - y0, n = NAME[k] ?? `bone${k}`; low = Math.min(low, h); if (m === me || m === foe) { const w = m === me ? 'me' : 'foe', e = (L.low[w] ??= [9, '']); if (h < e[0]) { e[0] = h; e[1] = n; } } if (h < ROOM(n) - DEEP) add(L.sunk, `${who(m)} ${n}`, h - ROOM(n)); if (m !== me) { const d = Math.hypot(A[0] - c.position.x, A[1] - c.position.y, A[2] - c.position.z); if (d < 0.33) add(L.near, `${who(m)} ${n}`, d); } } if (low > 0.17) add(L.sunk, `${who(m)} hovers`, -low); }); return true;
  };
  // steps on until the next picture is due: at `every` seconds, or a moment after a new beat or a great event. Returns what the label needs
  const BIG = /^(blow|fall|palm|gift|lift|verdict|spared|curtain)$/; let next = 0, seen = 0, beat = '', soon = [];
  S.first = () => { next = 0; seen = 0; beat = ''; soon = []; S.halt = S.hurry = S.pressed = S.walk = S.inGate = S.round = undefined; };
  S.on = (every, most, only) => {
    for (;;) {
      const b = S.beat(); if (b !== beat) { beat = b; soon.push([S.t + 0.35, `> ${b}`]); } for (; seen < events.length; seen++) if (BIG.test(events[seen][1])) { soon.push([S.t + 0.1, events[seen][1]]); if (events[seen][1] === 'blow') soon.push([S.t + 0.5, 'blow +0.5']); }
      soon.sort((p, q) => p[0] - q[0]); let why = null; if (soon.length && S.t >= soon[0][0]) { why = soon[0][1]; while (soon.length && soon[0][0] < S.t + 0.12) soon.shift(); } else if (S.t >= next) why = ''; if (S.over) why = 'the panel';
      if (only) { if (why?.startsWith('> ') && only.includes(why.slice(2))) { /* wanted */ } else { const i = only.findIndex((x) => typeof x === 'number' && S.t >= x); if (i >= 0) { only.splice(i, 1); why = ''; } else if (!S.over && S.t < most) { why = null; next = S.t + every; } else return { done: true }; } }
      if (why !== null) { next = S.t + every; return { t: S.t, beat: S.beat(), why, state: `${F.bout?.state ?? F.mode}${F.bout?.stage ? '/' + F.bout.stage : ''}`, dark: !!F.bout?.dark, say: events.findLast((e) => e[4] && S.t - e[0] < 4)?.[4] ?? '', clips: [F.me?.man, F.foe?.man, games.refs[0]].filter(Boolean).map((m) => m.now?.name ?? '').join(' '), done: S.over || S.t >= most }; }
      if (S.t >= most || !S.step()) S.over = true;
    }
  };
  S.numbers = () => { const f = (n, d = 2) => n.toFixed(d), list = (l) => Object.entries(l).filter(([, e]) => e.n > 0.03).map(([k, e]) => `${k} ${f(Math.abs(e.worst))} (${f(e.n * 4, 1)} s, worst at ${f(e.at, 1)})`).join('; '); const T = events.map((e) => e[0]), gaps = T.map((t, i) => [(T[i + 1] ?? S.t) - t, t]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    return ['beat | from | length | look max deg/s (at) | drawn | eye m/s | eye height | referee | other man', ...rows.map((L) => `${L.name} | ${f(L.from, 1)} | ${f(L.to - L.from, 1)} | ${f(L.look, 0)} (${f(L.at ?? 0, 1)}) | ${f(L.drawn, 0)} | ${f(L.jump, 1)} | ${f(L.high[0])}-${f(L.high[1])} | ${f(L.ref[0])}-${f(L.ref[1])} | ${f(L.foe[0])}-${f(L.foe[1])}`), ...rows.flatMap((L) => [['stands inside another', L.touch], ['in the ground', L.sunk], ['nearer than 0.33 m to his eyes', L.near]].filter(([, l]) => list(l)).map(([n, l]) => `! ${L.name}: ${n}: ${list(l)}`)), `lowest joint over the sand: ${rows.map((L) => `${L.name} ${Object.entries(L.low).map(([k, e]) => `${k} ${e[1]} ${f(e[0])}`).join(' ')}`).join(', ')}`, `events: ${events.filter((e) => !/^(beat|breath|step)$/.test(e[1])).map((e) => `${f(e[0], 1)} ${e[1]}${e[2] ? ' ' + e[2] : ''}${e[3] ? ' ' + e[3] : ''}`).join(', ')}`, `nothing told for: ${gaps.map(([d, t]) => `${f(d, 1)} s from ${f(t, 1)}`).join(', ')}`, `words: ${events.filter((e) => e[4]).map((e) => `${f(e[0], 1)} "${e[4]}"`).join(' ')}`, ...(F.bout?.off === undefined ? [] : [`the point was ${f(F.bout.off)} m from the neck at the blow`]), `end ${f(S.t, 1)} ${S.over && F.mode === 'over' ? 'panel' : 'cut off, no panel'}`].join('\n'); };
  // ---- the onlooker: stands where both men and the referees are in the picture and nobody covers another
  let spot = null; S.lost = () => { spot = null; };
  S.outside = (on) => { F.outside?.(!!on); if (!on) { was = null; S.blind = 12; return; } const c = g.camera, [a, b] = [F.me.man, F.foe.man], y0 = ground(), k = games.bearer, near = (m) => Math.hypot(m.x - a.x, m.z - a.z), men = [a, b, ...games.refs, ...games.staff].filter((m) => m.shown && near(m) < (m === b ? 9 : 4.6)); void k;
    let x = 0, z = 0; for (const m of men) { const w = m === a || m === b ? 2 : 0.7; x += m.x * w; z += m.z * w; } const W = men.reduce((s, m) => s + (m === a || m === b ? 2 : 0.7), 0); x /= W; z /= W; const wide = Math.max(1.2, ...men.map((m) => Math.hypot(m.x - x, m.z - z))), d = 1.3 + wide * 1.4, base = Math.atan2(b.x - a.x, b.z - a.z); let best = 1e9, turn = 0;
    for (let i = 0; i < 24; i++) { const y = (i / 24) * 2 * Math.PI, px = x + Math.sin(y) * d, pz = z + Math.cos(y) * d; let s = inside(px, pz) < 0.6 ? 50 : 0; s += 1.2 * Math.abs(Math.cos(y - base)); if (spot !== null) s += 1.4 * Math.abs(wrap(y - spot)); for (const m of games.men) if (m.shown && !men.includes(m) && Math.hypot(m.x - px, m.z - pz) < 2.2) s += 6; const dir = men.map((m) => [Math.atan2(m.x - px, m.z - pz), Math.hypot(m.x - px, m.z - pz), m]); for (const p of dir) for (const q of dir) if (p[1] < q[1] && Math.abs(wrap(p[0] - q[0])) * p[1] < 0.55) s += q[2] === a || q[2] === b ? 5 : 1; if (s < best) { best = s; turn = y; } }
    spot = turn; c.fov = 40; c.near = 0.08; c.updateProjectionMatrix(); c.position.set(x + Math.sin(turn) * d, y0 + 1.9, z + Math.cos(turn) * d); c.lookAt(x, y0 + 0.85, z); c.updateMatrixWorld(); };
  return (g.ending = S);
}
