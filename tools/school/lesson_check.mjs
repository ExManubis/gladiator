// Plays every lesson through without a picture, with a pupil who does what he is told: node tools/school/lesson_check.mjs [type or all] [lesson or all] [log]
// PUPIL=idle: one who does nothing (nothing may be passed but nothing may break); PUPIL=wild: one who presses everything.
import { arena, fights, castOf, man } from '../fight/setup.mjs';
const { Fighter } = await import('../../src/fight/fighter.js'), { Lesson } = await import('../../src/school/drill.js'), { lessonOf, LESSONS, MEN } = await import('../../src/school/lessons.js'), { setSeed, rnd, clamp, wrap } = arena, { Games } = fights, { cast, PLACES, HOLES } = castOf;
const [KIND = 'all', ONE = 'all', LOG] = process.argv.slice(2), DT = 1 / 48, LIMIT = 240, HOW = process.env.PUPIL ?? 'good', FOE = { murmillo: 'thraex', thraex: 'murmillo', secutor: 'retiarius', retiarius: 'secutor' }, POSTS = [[-15, -6], [-15, 6]];
setSeed(7); const G = new Games({ ...await cast(man), places: PLACES, holes: HOLES.map((h) => ({ ...h })) }); G.begin(); const pairs = G.rosters.flat();

// a pupil with a quarter of a second between eye and hand
class Pupil {
  constructor(L) { this.L = L; this.t = 0; this.old = []; this.press = 0; this.n = 0; }
  face(p, o) { const m = this.L.me.man; o.yaw = Math.atan2(p.x - m.x, p.z - m.z); return Math.hypot(p.x - m.x, p.z - m.z); }
  goto(d, want, o) { o.forward = Math.abs(d - want) < 0.1 ? 0 : clamp((d - want) * 2, -1, 1); }
  think(dt) {
    const L = this.L, f = L.me, o = f.order, s = L.step, e = L.foe; this.t += dt; Object.assign(o, { right: 0, forward: 0, cover: false, strike: false, bash: false, dash: false, net: false, line: null, pitch: -0.1 }); if (!s) return;
    this.old.push([this.t, e.state, e.nets?.state, e.line]); while (this.old.length > 1 && this.old[1][0] <= this.t - 0.22) this.old.shift(); const [, seen, net, line] = this.old[0]; if (HOW === 'idle') return;
    if (HOW === 'wild') { if ((this.w = (this.w ?? 0) - dt) < 0) { this.w = 0.3; this.k = [rnd(), rnd(), rnd(), rnd(), rnd(), rnd(-1, 1), rnd(-1, 1), rnd(-0.6, 0.3)]; } const k = this.k; Object.assign(o, { strike: k[0] > 0.5, cover: k[1] > 0.6, bash: k[2] > 0.8, dash: k[3] > 0.8, net: k[4] > 0.6 && !!f.nets, right: k[5], forward: k[6] + 0.3, pitch: k[7] }); this.face(L.target.man, o); return; }
    const T = L.target.man, d = this.face(T, o), id = s.id, far = f.reach(), cyc = (this.press += dt), tap = (every, hold = 0.1) => cyc % every < hold, new_ = seen === 'draw' || seen === 'hold' || seen === 'drive';
    const strike = (pitch, hold = 0.12, every = 1.6, want = far - 0.05) => { this.goto(d, want, o); o.pitch = pitch; o.strike = d < far + 0.25 && tap(every, hold); };
    if (f.caught) { o.dash = tap(0.5); return; }
    switch (id) {
      case 'look': return; case 'walk': return this.goto(d, far - 0.05, o); case 'strike': return strike(-0.15); case 'high': return strike(-0.02 + 0.12); case 'low': return strike(-0.45); case 'heavy': return strike(-0.15, 0.95, 2.2); case 'away': { const c = cyc % 3; this.goto(d, far - 0.05, o); o.strike = c < 0.12; if (c > 0.9 && c < 1.1) { o.forward = -1; o.dash = true; } return; }
      case 'cover': case 'follow': this.goto(d, 2, o); o.cover = true; o.pitch = line === 'low' ? -0.35 : line === 'over' ? 0.1 : -0.1; return;
      case 'parry': this.goto(d, 2, o); if (seen === 'drive' && this.was !== 'drive') this.up = 0.5; this.was = seen; o.cover = (this.up = (this.up ?? 0) - dt) > 0; return; /* a plain human reaction */
      case 'ward': this.goto(d, 1.9, o); o.cover = new_; return; case 'void': this.goto(d, 1.7, o); if (new_ && f.dashWait <= 0) { o.dash = true; o.forward = -1; } return;
      case 'answer': if (!f.man.hasShield) { if (new_ && f.dashWait <= 0 && !(this.go > 0)) { o.dash = true; o.forward = -1; this.go = 1.6; return; } this.go = (this.go ?? 0) - dt; this.goto(d, this.go > 0 && this.go < 1.1 ? far - 0.05 : 2.1, o); o.pitch = -0.5; o.strike = this.go > 0.7 && this.go < 0.9; return; } this.goto(d, far, o); if (seen === 'back' && this.was !== 'back') this.go = 0.12; this.was = seen; this.go = (this.go ?? 0) - dt; o.strike = this.go > 0; o.cover = new_ && this.go < 0; return;
      case 'breath': return this.goto(d, 3.4, o); case 'behind': strike(-0.1); o.cover = true; return; case 'vertical': {
        const line = L.count && L.can('cutU') ? 'cutU' : 'cutD';
        strike(-0.15, 0.1, 1.6, f.reach(line) - 0.05); o.line = line; return;
      }
      case 'cuts': strike(-0.12, 0.1, 1.6, f.reach('cutR') - 0.05); o.line = L.count % 2 ? 'cutL' : 'cutR'; return; case 'hook': strike(-0.1, 0.12, 2, f.reach('hook') - 0.05); o.line = 'hook'; return; case 'shove': this.goto(d, 0.95, o); o.bash = d < 1.5 && tap(1.6); return;
      case 'open': case 'round': { const n = Math.floor(cyc / 1.8) % 3; strike(id === 'open' ? 0.12 : -0.1, 0.12, 1.8); if (id === 'round') { o.line = ['cutL', 'cutR', 'cutU'][n]; o.pitch = [-0.02, 0.05, -0.5][n]; o.yaw += [-0.12, 0.12, 0][n]; } return; }
      case 'feint': this.goto(d, far, o); { const c = cyc % 2; o.strike = c < 0.5; o.cover = c > 0.32 && c < 0.6; } return; case 'press': case 'stay': return strike([-0.15, -0.45, 0.05][Math.floor(cyc / 1.6) % 3], 0.12, 1.6);
      case 'inside': o.cover = true; o.forward = 1; return; case 'aside': if (net === 'swing' || net === 'fly') { o.right = 1; o.dash = f.dashWait <= 0 && this.old.at(-1)[2] === 'fly'; } else this.goto(d, 3, o); return; case 'tear': this.goto(d, 2.8, o); return;
      case 'far': return strike(-0.15, 0.12, 1.1, far); case 'net': case 'caught': { const N = f.nets.state; if (id === 'caught' && e.caught) return strike(-0.15, 0.12, 0.8); if (N === 'held') { this.goto(d, 2.6, o); o.net = f.state === 'cast' ? f.t < 0.3 : d > 1.9 && d < 3.4 && tap(1.2); } else if (N === 'lies') o.net = tap(0.6); return; }
      case 'haul': { const N = f.nets.state; o.net = f.state === 'cast' ? f.t < 0.2 : /held|lies/.test(N) && tap(0.8); return; }
      case 'spar': { if (f.nets) { const N = f.nets.state; if (e.caught) return strike(-0.05, 0.1, 0.7); if (new_ && d < 2 && f.dashWait <= 0) { o.dash = true; o.forward = -1; return; } if (N === 'held' || f.state === 'cast') { this.goto(d, 2.7, o); o.net = f.state === 'cast' ? f.t < 0.25 : d > 1.9 && d < 3.3 && tap(1); return; } if (N === 'lies' && d > 2.2) { o.net = tap(0.6); o.forward = -0.6; return; } this.goto(d, 2.4, o); o.pitch = -0.45; o.strike = d < far + 0.2 && tap(1.5); return; } o.cover = new_ && f.state === 'free'; if (!o.cover) strike([-0.15, -0.45, 0.05][Math.floor(cyc / 1.3) % 3], 0.12, 1.3); return; }
    }
  }
}
let bad = 0; const rows = [];
for (const kind of MEN) for (const { id } of LESSONS) {
  if ((KIND !== 'all' && KIND !== kind) || (ONE !== 'all' && ONE !== id)) continue; setSeed(100 + rows.length + 37 * +(process.env.SEED ?? 0)); if (process.env.SKILL) globalThis.SPAR_SKILL = +process.env.SKILL; const two = pairs.find((p) => p.some((m) => m.kind === kind) && p.some((m) => m.kind === FOE[kind])), a = two[0].kind === kind ? 0 : 1, fs = two.map((m) => new Fighter(m)), log = [], per = [], faults = {}; let L, at = 0, T = 0, end = null;
  L = new Lesson({ pair: G.pairs[0], fighters: fs, minds: [null, null], player: a, on: (k, w, d) => { if (LOG) console.log(`   ${T.toFixed(1)} ${w === L?.me ? 'he' : w === L?.foe ? 'partner' : ''} ${k} ${d.what ?? ''} ${d.line ?? ''} ${d.y?.toFixed(2) ?? ''}`); }, at: [-9, 0] },
    { lesson: lessonOf(id, kind), post: POSTS[0], tell: (k, d) => { if (LOG) console.log(`${T.toFixed(1)} == ${k} ${d.step?.id ?? ''} ${d.count ?? ''}`); if (k === 'step') { if (per.length) per.at(-1)[1] = T - at; per.push([d.step.id, 0]); at = T; } if (k === 'fault') faults[d.step.id] = (faults[d.step.id] ?? 0) + 1; if (k === 'done') { per.at(-1)[1] = T - at; end = d; } } });
  const P = new Pupil(L); let nan = 0, close = 9; for (; T < LIMIT && !end; T += DT) { P.think(DT); G.update(DT, 0, 0, false); if (L.open && HOW !== 'good') L.skip(); for (const m of [...two, L.refs[0].m]) if (!Number.isFinite(m.x + m.z + m.head[1])) nan++; if (nan) break; close = Math.min(close, Math.hypot(L.refs[0].m.x - L.me.man.x, L.refs[0].m.z - L.me.man.z)); }
  const ok = end && !nan; if (!ok) bad++; const stuck = L.step?.id; L.end(); if (fs.some((f) => f.gaveUp)) bad++; rows.push(1); console.log(`${ok ? 'ok    ' : 'FAILED'} ${kind} ${id}: ${T.toFixed(0)} s${end ? `, passed ${end.passed}, score ${end.score.toFixed(2)}` : `, stuck at ${stuck}`}${nan ? ', NaN' : ''}, trainer nearest ${close.toFixed(1)} m; ${per.map(([n, t]) => `${n} ${t.toFixed(0)}${faults[n] ? `(${faults[n]} faults)` : ''}`).join(', ')}`);
}
process.exitCode = bad ? 1 : 0;
