// What the player sees with his own eyes in the ending. Nothing here leaves his head: the look is drawn, the view narrows, he breathes, trembles, falls.
// Beats come from bout.beat; while the course has none they are read from state, stage and seconds. All numbers S (set on film, tools/fight/film.mjs), graded by nobody who played it.
// Hooks: steer (before the men move) turns the look, pose (after the orders) moves his arms out of his sight, eyes (last) changes the camera that view.js has set.
//   To read from outside: slow 0..1 (speed of the world), dim 0..1 (dark edge, for hud.update), night (true when the last dark may come), adapt 0..1 (how quickly the eye gets used to the dark, main.js)
import { clamp, wrap, BONE } from '../arena_man.js';
import { BOX } from '../fight/bout.js';
import { GATES } from '../arena_fight.js';

const REST = [0.6, 3], EASE = 0.9;              // seconds that the mouse has rested before the look is drawn; the same once he has turned away from this very thing; seconds in which the pull arrives
const PULL = { q: 2.1, top: 1.15, calm: 0.5 };  // spring 1/s, critically damped; radians a second at most (66 degrees); the same when he wants it calm
const BACK = 0.8, MIDDLE = 0.62;                // seconds of rest after which the look goes back to the emperor when he has turned away: this must be seen; m  from his head down to the middle of his body
const TURN = 0.7, ASIDE = 0.55;                 // on his knee towards the box: radians a second, and how far off he stays
const NECK = [1.25, 1.1];                       // radians that the look may stand away from his breast while he does not move himself; how quickly his body takes it along
const SLOW = { to: 0.35, down: 0.09, hold: 0.7, up: 0.45 }; // the moment of the decision, real seconds
const NARROW = { tall: 0.24, least: 13, most: 26, calm: 36, cone: 0.3, out: 0.4, q: 2.1 }; // the view when he looks at the box: so narrow that the emperor stands this share of the picture high, between these degrees; the same when he wants it calm; within how many radians it closes, and opens again; how quickly, 1/s
const LOW = 0.12, TILT = 1.05, SIDE = [0.5, 1.5], BOARD = 0.14, LEG = 0.27; // m  the eye over the sand when he lies; radians by which it is tipped, and by which it looks past his crown, towards the feet of the winner if it can; m  higher when he falls on his own board; m  that it keeps from the legs of the winner
const LEGS = [['pelvis', 'calf_l'], ['pelvis', 'calf_r'], ['calf_l', 'foot_l'], ['calf_r', 'foot_r']]
const NIGHT = [3.6, 1.6];                       // seconds from the blow until the light begins to go, and that it takes: before that he sees sand and feet
const DOWN = -0.34;                            // radians by which he looks down when he lies: sand and feet, not the sky
const PAST = [0.13, 0.05];                      // m  by which his head goes to the left and up in the last blow
const CHIN = [0.09, 0.07];                      // m  by which the eyes of the man who offers his throat go up and back
const SINK = [0.3, 0.95];                       // seconds after the blow in which the jolt may be quick; radians a second (54 degrees) with which his head sinks after that
const soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, wave = (t, a, b, c) => Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.7) * 0.3 + Math.sin(t * c + 4.1) * 0.2;
// one critically damped step of a value that is [now, speed]
const spring = (s, to, q, dt) => { for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { s[1] += (q * q * (to - s[0]) - 2 * q * s[1]) * h; s[0] += s[1] * h; } return s[0]; };
const calmed = () => { try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true; for (const k of ['colosseum fight', 'colosseum settings', 'colosseum']) { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); if (v?.calm === true || v?.motion === 'calm') return true; } } catch { /* no memory in this frame */ } return false; }; // the switch of the menu will be calm() of ../ui/kit.js

export function makeEyes(ctx) {
  let past = [0, 0], chin = [0, 0], calm = false, T = 0, beat = '', since = 0, name = '', left = false, w = 0, vel = [0, 0], last = null, open = [1, 0], lit = [0, 0], sunk = [0, 0], wide = [0, 0], tip = null, fell = -1, heart = 0, pulse = 0, high = null, held = null, rise = 0, step = 0, handAt = 0;
  const A = [0, 0, 0], P = [0, 0, 0], Q = [0, 0, 0], goal = { at: A, name: '', k: 1, rest: REST[0], back: REST[1] }, F = { slow: 1, dim: 0, night: false, adapt: 1 };
  const reset = () => { past = [0, 0]; chin = [0, 0]; T = since = w = handAt = pulse = heart = rise = step = 0; beat = name = ''; left = false; last = tip = high = held = null; fell = -1; vel = [0, 0]; open = [1, 0]; lit = [0, 0]; sunk = [0, 0]; wide = [0, 0]; Object.assign(F, { slow: 1, dim: 0, night: false, adapt: 1 }); };
  const lost = (E) => E.bout.loser === E.player && !E.bout.draw, won = (E) => !E.bout.draw && E.bout.winner === E.player;
  const now = (E) => {
    const b = E.bout, s = b.s ?? 0, m = E.me.man; if (b.beat || E.beat) return b.beat || E.beat;
    if (b.state === 'appeal') return s < 1.3 ? 'fall' : s < 4.4 ? 'appeal' : s < 6.6 ? 'house' : 'box';
    if (b.state === 'verdict') return b.stage === 'dead' ? 'dead' : b.stage === 'spared' ? 'mercy' : b.stage === 'order' ? (E.fighters?.[b.winner]?.man ?? (won(E) ? m : E.foe.man)).act?.hit ? 'blow' : 'order' : s < 1.6 ? 'answer' : b.released ? 'mercy' : s < 2.2 ? 'refusal' : 'offer';
    if (b.state === 'end') { if (b.result?.killed === E.player || (lost(E) && b.result?.how === 'killed')) return 'dead'; if (b.out?.[E.player]?.auto) return near(m) < 9 ? 'gate' : 'way'; return lost(E) ? 'way' : m.palm ? 'lap' : 'palm'; } return '';
  };
  const near = (m) => Math.min(...GATES.map((g) => Math.hypot(m.x - g.door[0], m.z - g.door[1])));
  const set = (n, x, y, z, k = 1, rest = REST[0]) => { A[0] = x; A[1] = y; A[2] = z; goal.name = n; goal.k = k; goal.rest = rest; goal.back = REST[1]; return goal; };
  const head = (n, m, down = 0, k = 1, rest) => set(n, m.head[0], m.head[1] - down, m.head[2], k, rest);
  const sand = (n, m, far, high = 0, k = 1, rest) => { const o = E0.foe.man, d = Math.hypot(o.x - m.x, o.z - m.z) || 1, u = Math.min(far, d); return set(n, m.x + ((o.x - m.x) / d) * u, m.y + high, m.z + ((o.z - m.z) / d) * u, k, rest); };
  // his eyelids: one dark sheet over the picture, under the words
  let lid = null, shown = 0; const shut = (v) => { v = Math.round(v * 100) / 100; if (v === shown) return; const on = ctx.fight?.hud?.root; if (!lid && on) { lid = document.createElement('div'); lid.style.cssText = 'position:absolute;inset:0;background:#070504'; on.append(lid); } if (lid) lid.style.opacity = shown = v; };
  // the long way over the sand is left out behind his closed eyes (bout.blink, src/fight/ending.js)
  let wink = null, winked = 0, stirs = false; const blinks = (v) => { v = Math.round((v || 0) * 50) / 50; if (v === winked) return; const on = ctx.fight?.hud?.root; if (!wink && on) { wink = document.createElement('div'); wink.style.cssText = 'position:absolute;inset:0;background:#070504'; on.append(wink); } if (wink) wink.style.opacity = winked = v; };
  let E0 = null; const seat = () => ctx.ending?.part?.('box')?.at ?? BOX;
  // what draws his eye now, or nothing: the rest of the time the look is his alone
  function target(E) {
    const b = E.bout, m = E.me.man, o = E.foe.man, r = b.refs?.[0]?.m, L = lost(E), W = won(E), t = T - since, box = seat(); E0 = E;
    switch (beat) {
      case 'fall': return L ? sand('sand', m, 1.15, 0, 1.2, 0.12) : W ? head('him', o, 0.25, 1, 0.3) : null;
      case 'appeal': if (L) return t < 1 ? sand('sand', m, 1.15, 0, 0.8) : head('winner', o, 0.3); return W && r && t < 1.6 && Math.hypot(r.x - m.x, r.z - m.z) < 3 ? set('staff', (r.tip?.[0] ?? r.x) * 0.5 + r.x * 0.5, m.y + 1.2, (r.tip?.[2] ?? r.z) * 0.5 + r.z * 0.5) : W ? head('him', o, 0.15) : null;
      case 'house': return set('house', box[0] + (L ? -9 : 9), box[1] + 5, box[2], 0.7);
      case 'box': case 'answer': { const g = set('box', box[0], box[1] - MIDDLE, box[2], 1.35, 0.3); g.back = BACK; return g; }
      case 'doubt': { if (W && t < 0.6) return null; const g = set('box', box[0], box[1] - MIDDLE, box[2], 1.35, 0.3); g.back = BACK; return g; }
      case 'mercy': { if (!L) return W ? head('him', o, 0.1, 0.9) : null; const h = b.world?.porter, up = b.out?.[E.player]?.up; if (up !== undefined) return head('winner', o, 0.05, 0.8); return h?.shown && t > 0.8 && Math.hypot(h.x - m.x, h.z - m.z) < 1.7 ? head('help', h, 0.3, 0.7) : r && t < 2.5 ? head('referee', r, 0.25, 0.8) : head('winner', o, 0.05, 0.7); }
      case 'refusal': case 'offer': case 'order': if (L && beat === 'order' && o.act?.hit && b.arm) return set('blade', o.chest[0] * 0.55 + o.mid[0] * 0.45, o.chest[1] * 0.55 + o.mid[1] * 0.45, o.chest[2] * 0.55 + o.mid[2] * 0.45, 1.5, 0.1); /* he sees it come */ if (L) return sand('feet', m, beat === 'refusal' ? 1.7 : 1.25, 0.05, 0.75, 0.3); return W ? head('neck', o, 0.12, 0.9, b.sure ? 0.2 : REST[0]) : null;
      case 'blow': if (L) return sand('feet', m, 1.1, 0, 0.7, 0.3); return W ? head('neck', o, 0.12, 1, 0.2) : null;
      case 'dead': return W && t < 4.2 ? set('body', (o.head[0] + o.hipW[0] * 2) / 3, m.y + 0.2, (o.head[2] + o.hipW[2] * 2) / 3, 0.8, 0.4) : null; // the whole man, and nothing else for a while
      case 'palm': { const k = b.world?.bearer, c = L ? null : k; if (T - handAt < 1.5 && m.palm && c) return set('palm', m.mid[0], m.mid[1], m.mid[2], 0.9, 0.3); if (!c?.shown || (c.job && c.job.man && c.job.man !== m)) return null; const d = Math.hypot(c.x - m.x, c.z - m.z); return m.palm || d > 11 ? null : d < 1.7 ? set('gift', c.chest[0] * 0.75 + m.x * 0.25, c.chest[1] - 0.12, c.chest[2] * 0.75 + m.z * 0.25, 0.9) : head('bearer', c, 0.2, 0.7); }
      case 'lap': return T - handAt < 1.5 && handAt ? set('palm', m.mid[0], m.mid[1], m.mid[2], 0.9, 0.3) : null;
      case 'way': case 'gate': { const out = b.out?.[E.player]?.auto || beat === 'gate', home = b.pair?.home; if (!out) return L && GATES[home] ? set('home', GATES[home].door[0], m.y + 1.6, GATES[home].door[1], 0.7) : null; const g = GATES[Math.hypot(m.x - GATES[0].door[0], m.z - GATES[0].door[1]) < Math.hypot(m.x - GATES[1].door[0], m.z - GATES[1].door[1]) ? 0 : 1]; return Math.hypot(m.x - g.out[0], m.z - g.out[1]) < 2 ? null : set('gate', g.out[0], m.y + 1.6, g.out[1], 0.8); }
    }
    return null;
  }

  Object.defineProperty(F, 'beat', { get: () => beat });
  Object.assign(F, {
    start(E) { reset(); calm = calmed(); E.leads = false; },
    stop() { reset(); winked = 0; wink?.remove(); wink = null; shown = 0; lid?.remove(); lid = null; },
    on(kind, who, d, E) { if (kind === 'blow' && lost(E)) { fell = T; const v = E.view, k = calm ? 0.35 : 1; v.kick(0.25, -0.75, -0.55, 0.85 * k); } if (kind === 'palm' && who === E.me) handAt = T; if (kind === 'verdict' && lost(E)) pulse = Math.max(pulse, 0.3); },
    // his board hangs in front of his face when he drops: it goes down and aside, out of his sight
    pose(dt, E = E0) {
      if (E?.bout && E.t >= 0 && won(E) && /order|blow|dead/.test(beat)) { const m = E.me.man; E.bout.aside?.(m, beat === 'order' ? soft((T - since) / 0.7) : 1); if (E.bout.sure && m.act?.hit) E.bout.point?.(m); else if (E.bout.sure) for (let i = 12; i < 18; i++) m.lean[i] = 0; } // his board hangs low at his side, and the hand goes where the last blow wants it
      if (!E?.bout || E.t < 0 || !lost(E)) return; const m = E.me.man, b = E.bout; if (m.modeL === 1 && fell < 0) { const k = soft(E.t / 0.25); m.lean[21] += 0.3 * k; m.lean[22] -= 0.42 * k; m.lean[23] -= 0.05 * k; }
      if (/house|box|answer|doubt/.test(beat)) { const e = seat(), to = Math.atan2(e[0] - m.x, e[2] - m.z), d = wrap(to - m.yaw); m.turnRate = TURN; m.wantYaw = m.yaw + (Math.abs(d) > ASIDE ? d - Math.sign(d) * ASIDE : 0); } else if (beat !== 'fall') { m.turnRate = 1.1; if (beat === 'mercy' && b.steers === false) m.wantYaw = Math.atan2(E.foe.man.x - m.x, E.foe.man.z - m.z); } // on his knee he turns towards the box, or he could not look at it
    },
    steer(dt, E) {
      if (!(dt > 0)) return; E.leads = E.t >= 0; if (!E.leads) return; T += dt; const v = E.view, b = E.bout, m = E.me.man, n = now(E); if (n !== beat) { if (n === 'lap' && !handAt) handAt = T; beat = n; since = T; }
      F.slow = T > SLOW.down + SLOW.hold + SLOW.up || b.draw ? 1 : 1 - (1 - SLOW.to) * soft(T / SLOW.down) * (1 - soft((T - SLOW.down - SLOW.hold) / SLOW.up));
      if (b.blink === 1) stirs = true; else if (stirs) { stirs = false; v.inside?.(false); v.inside?.(true); } // from far off his body was given its other mesh, with a face; now the one without
      if (b.blink === 1) { v.yaw = wrap(m.yaw + Math.PI); v.pitch = -0.06; v.slow = null; last = null; high = null; vel[0] = vel[1] = 0; } // his eyes were shut: he looks where he goes
      if (last) { const z = Math.min(1, Math.tan((E.camera.fov * Math.PI) / 360) / Math.tan((v.fov * Math.PI) / 360)), y = wrap(v.yaw - last[0]), p = v.pitch - last[1]; if (z < 0.97) { v.yaw = wrap(last[0] + y * z); v.pitch = last[1] + p * z; } } // narrow view: the same hand moves the picture as far as before
      if (fell >= 0) { last = [v.yaw, v.pitch]; vel[0] = vel[1] = 0; return; } // he falls: his body leads, see eyes()
      const g = target(E), idle = E.input?.idle ?? 9, walks = b.steers !== false && Math.hypot(E.me.order?.forward ?? 0, E.me.order?.right ?? 0) > 0.1, top = calm ? PULL.calm : PULL.top, led = b.steers === false || !!b.out?.[E.player]?.auto; // led: his body does not follow his look, so the look never goes round over his back
      if ((g?.name ?? '') !== name) { name = g?.name ?? ''; left = false; w = Math.min(w, 0.25); } else if (g && idle < 0.05 && w > 0.5) left = true;
      const pull = g && !walks && idle > (left ? Math.max(g.back, g.rest) : g.rest); w = pull ? Math.min(1, w + dt / EASE) : Math.max(0, w - dt / 0.12);
      if (pull) { const e = v.eye, x = A[0] - e.x, y = A[1] - e.y, z = A[2] - e.z, q = PULL.q * g.k, k = soft(w), own = m.yaw + Math.PI, to = Math.atan2(-x, -z), dy = led ? wrap(own - v.yaw) + clamp(wrap(to - own), 0.08 - NECK[0], NECK[0] - 0.08) : wrap(to - v.yaw), dp = clamp(Math.atan2(y, Math.hypot(x, z)), -0.98, 0.8) - v.pitch; for (let n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n; n > 0; n--) { vel[0] += (q * q * dy * k - 2 * q * vel[0]) * h; vel[1] += (q * q * dp * k - 2 * q * vel[1]) * h; } const s = Math.hypot(vel[0], vel[1]); if (s > top) { vel[0] *= top / s; vel[1] *= top / s; } }
      else { const f = Math.exp(-dt * (idle < 0.1 ? 22 : 6)); vel[0] *= f; vel[1] *= f; }
      v.yaw = wrap(v.yaw + vel[0] * dt); v.pitch = clamp(v.pitch + vel[1] * dt, -1.05, 0.9);
      if (led) { const a = wrap(m.yaw + Math.PI - v.yaw), over = Math.abs(a) - NECK[0]; if (over > 0) v.yaw = wrap(v.yaw + Math.sign(a) * Math.min(over * 4, NECK[1]) * dt); } // no man looks over his own back
      last = [v.yaw, v.pitch];
    },
    eyes(dt, E) {
      blinks(E.t < 0 ? 0 : E.bout?.blink);
      const c = E.camera, v = E.view, m = E.me.man; if (E.t < 0 || !beat) return; const L = lost(E), k = calm ? 0.35 : 1, p = c.position, r = c.rotation, base = v.fov, knee = L && /fall|appeal|house|box|answer|refusal|offer|order|blow/.test(beat), f = clamp(0.35 + (m.fatigue ?? 0) + (100 - (E.me.strength ?? 100)) / 150);
      if (L && fell < 0) { const q = held ??= [[p.x, 0], [p.y, 0], [p.z, 0]]; if (Math.hypot(q[0][0] - p.x, q[2][0] - p.z) > 0.5) held = null; else { p.set(spring(q[0], p.x, 15, dt), spring(q[1], p.y, 15, dt), spring(q[2], p.z, 15, dt)); } } // on his knee his own arm and shoulder guard push the eye about: the net man's by jerks
      spring(past, won(E) && E.bout.sure && m.act?.hit ? 1 : 0, 4, dt); if (past[0] > 0.002) { const s = past[0]; p.x -= Math.cos(v.yaw) * PAST[0] * s; p.z += Math.sin(v.yaw) * PAST[0] * s; p.y += PAST[1] * s; } // he puts his head to the left, or his own arm would cover what it does
      spring(chin, L && E.foe.man.act?.hit && (fell < 0 ? beat === 'order' && E.bout.arm : T - fell < 1.1) ? 1 : 0, fell < 0 ? 4 : 2.5, dt); if (chin[0] > 0.002) { const o = E.foe.man, x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z) || 1, s = chin[0]; p.x += (x / l) * CHIN[1] * s; p.z += (z / l) * CHIN[1] * s; p.y += CHIN[0] * s; } // and he who offers his throat lifts his chin: the blade passes below his eyes
      // the view: narrow for the box, a little for the moment of the decision, wide when he runs with the palm
      const box = seat(), off = Math.hypot(wrap(Math.atan2(-(box[0] - p.x), -(box[2] - p.z)) - v.yaw), Math.atan2(box[1] - p.y, Math.hypot(box[0] - p.x, box[2] - p.z)) - v.pitch), at = /box|answer|doubt/.test(beat) && off < (open[2] ? NARROW.out : NARROW.cone); open[2] = at;
      const fast = Math.hypot(m.vx, m.vz), run = beat === 'lap' ? soft((fast - 1) / 2) : 0, close = clamp((Math.atan(0.93 / (NARROW.tall * Math.hypot(box[0] - p.x, box[2] - p.z))) * 360) / Math.PI, NARROW.least, NARROW.most), want = at ? (calm ? NARROW.calm : close) : base * (F.slow < 0.9 ? 1 - 0.09 * k : L && /offer|order|blow/.test(beat) ? 0.94 : beat === 'lap' ? 1.03 + 0.03 * run * k : 1);
      spring(open, want / base, F.slow < 0.9 ? 6 : at ? NARROW.q : 2.6, dt); const z = clamp(open[0], 0.15, 1.15), small = Math.min(1, z * 1.1);
      // a man who is spent: slow heavy breath, trembling, the heart in the edge of his sight
      spring(sunk, knee ? 1 : L && beat === 'mercy' ? 0.55 : 0, 2.2, dt); const q = sunk[0] * k, breath = Math.sin(T * 2.3) + 0.3 * Math.sin(T * 4.6 + 0.6); p.y += 0.011 * q * f * breath; r.x += (0.0075 * q * f * breath + 0.0016 * q * f * wave(T, 49, 63, 37)) * small; r.y += 0.0014 * q * f * wave(T + 9, 53, 41, 67) * small; r.z += 0.004 * q * f * Math.sin(T * 1.15) * small;
      heart += dt * (1.45 + 0.5 * f); const h = heart % 1, thump = Math.exp(-(((h - 0.12) / 0.07) ** 2)) + 0.6 * Math.exp(-(((h - 0.36) / 0.08) ** 2)); pulse = Math.max(0, pulse - dt * 0.4); const hurt = clamp((75 - (E.me.strength ?? 100)) / 60); spring(lit, L && fell >= 0 ? 0.4 * Math.exp(-(T - fell) * 1.6) + 0.35 * soft((T - fell) / 2.5) : L && knee ? 0.16 + 0.24 * hurt + pulse : F.slow < 0.9 ? 0.22 : 0, 4, dt); F.dim = clamp(lit[0] * (1 + 0.55 * thump * (0.4 + hurt)));
      // helped up: not in one go. The head swings over the foot that takes the weight
      if (high === null) high = p.y; const up = dt > 0 ? (p.y - high) / dt : 0; high = p.y; rise += ((L && /mercy|way/.test(beat) && up > 0.12 ? 1 : 0) - rise) * (1 - Math.exp(-dt * (up > 0.12 ? 5 : 1.6))); if (rise > 0.01) { const s = 0.022 * rise * k * Math.sin(T * 3.7); p.x += Math.cos(v.yaw) * s; p.z -= Math.sin(v.yaw) * s; p.y += 0.016 * rise * k * Math.sin(T * 5.3 + 1); r.z += 0.02 * rise * k * Math.sin(T * 3.7 + 0.5); r.x -= 0.014 * rise * k * Math.sin(T * 5.3); }
      if (run > 0) { step += dt * fast * 2.25; p.y += 0.018 * run * k * Math.sin(step * 2); r.z += 0.006 * run * k * Math.sin(step); r.x += 0.004 * run * k * Math.sin(step * 2 + 1); }
      F.adapt = /way|gate/.test(beat) && near(m) < 9 ? 0.3 : 1; { const t = T - fell, l = fell < 0 ? 0 : soft((t - NIGHT[0]) / NIGHT[1]); shut(l); F.night = l === 1; } // it goes dark once, slowly
      if (fell >= 0) down(dt, E, c, m); const fov = base * z; if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    },
  });
  // He is struck. The look follows his real body to the ground, smoothed, and comes to rest over the sand, tipped as a head lies: its crown away from the breast, the face to the side on which it was looking.
  function down(dt, E, c, m) {
    const p = c.position, r = c.rotation, t = T - fell, board = m.free?.[1]?.p, h = m.head, hip = m.hipW; tip ??= { p: [[p.x, 0], [p.y, 0], [p.z, 0]], a: [[r.x, 0], [r.y, 0], [r.z, 0]], side: 0, dir: null };
    const floor = m.y + LOW + (board ? BOARD * soft((0.95 - Math.hypot(board[0] - p.x, board[2] - p.z)) / 0.3) : 0), low = clamp(1 - (h[1] - m.y - 0.25) / 0.6), g = soft((t - 0.15) / 0.9), cx = h[0] - hip[0], cz = h[2] - hip[2], l = Math.hypot(cx, cz); if (!tip.side && l > 0.25 && low > 0.15) { const a = Math.atan2(-cx, -cz), d = wrap(a - r.y); tip.side = d > 0 ? -1 : 1; } // the crown lies to his left when the body falls to the left
    const lie = tip.side && l > 0.2 ? soft(low) : 0; let yaw = tip.a[1][0], x = p.x, y = p.y, z = p.z; if (lie) { const crown = Math.atan2(-cx, -cz); const o = E.foe.man, to = clamp(wrap(Math.atan2(-(o.x - h[0]), -(o.z - h[2])) - crown) * tip.side, SIDE[0], SIDE[1]); yaw += wrap(crown + tip.side * to - yaw) * lie; const ux = cx / l, uz = cz / l, fx = -Math.sin(tip.a[1][0]), fz = -Math.cos(tip.a[1][0]); x += (h[0] + ux * 0.13 + fx * 0.12 - x) * lie; z += (h[2] + uz * 0.13 + fz * 0.12 - z) * lie; y += (floor - y) * lie; }
    for (const [a, b] of LEGS) if (BONE[a] !== undefined && BONE[b] !== undefined) { const o = E.foe.man; o.world(BONE[a], null, P); o.world(BONE[b], null, Q); const ex = Q[0] - P[0], ey = Q[1] - P[1], ez = Q[2] - P[2], u = clamp(((x - P[0]) * ex + (y - P[1]) * ey + (z - P[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1)), dx = x - P[0] - ex * u, dy = y - P[1] - ey * u, dz = z - P[2] - ez * u, d = Math.hypot(dx, dy, dz), f = Math.hypot(dx, dz) || 1; if (d < LEG) { x += (dx / f) * (LEG - d); z += (dz / f) * (LEG - d); } } // not through the man who stands over him
    const q = 5 + 4 * g; spring(tip.p[0], x, q + 2, dt); spring(tip.p[2], z, q + 2, dt); spring(tip.p[1], Math.max(floor, y), q + 3, dt); if (tip.p[1][0] < floor) { tip.p[1][0] = floor; tip.p[1][1] = Math.max(0, tip.p[1][1]); }
    spring(tip.a[1], yaw, 2.6, dt); spring(tip.a[0], r.x + (DOWN - r.x) * lie, 4, dt); spring(tip.a[2], r.z - tip.side * (calm ? 0.5 : TILT) * lie, 4.2, dt); p.set(tip.p[0][0], tip.p[1][0], tip.p[2][0]); r.set(tip.a[0][0], tip.a[1][0], tip.a[2][0]);
    const to = c.quaternion; if (tip.q && dt > 0 && t > SINK[0]) { const a = 2 * Math.acos(Math.min(1, Math.abs(tip.q.dot(to)))), most = SINK[1] * dt; if (a > most) to.copy(tip.q.slerp(to.clone(), most / a)); } if (dt > 0) (tip.q ??= to.clone()).copy(to); // a head has weight, but nobody swings it
  }
  return F;
}
