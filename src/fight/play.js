// The player's fight: from the menu into a bout on the sand and back to the walk. Takes over the pair of place 0 (docs/COMBAT.md),
// turns keys, mouse and gamepad into the orders of a Fighter (src/fight/fighter.js), and looks through his eyes (view.js).
// Nothing here decides who wins: that is fighter.js, mind.js and bout.js.
import { clamp, wrap } from '../arena_man.js';
import { sunDirection } from '../sun.js';
import { Fighter } from './fighter.js';
import { Mind, STYLES, SKILL, EASE } from './mind.js';
import { Bout } from './bout.js';
import { View, PITCH } from './view.js';
import { OpponentPose } from './display.js';
import { makeFeel } from './feel.js';
import { makeGlint } from './glint.js';
import { Hud, SETTINGS, MEN, keyName } from './hud.js';
import { opponent as opponentRecord, of } from '../ui/record.js';
import { calm } from '../ui/kit.js';
import { Input, Hands } from './hands.js';
import { addEnding } from '../ending/index.js';
import { addIntro } from '../intro/intro.js';

const PLACE = [-7, -1.5], APART = 4.6;    // S  where the bout is held: open sand, clear of the stair and of the trapdoors; metres between the two at the start
const MORE = 0.1; // S  skill that the next man has more
const FOES = { murmillo: ['thraex', 'hoplomachus'], thraex: ['murmillo'], secutor: ['retiarius'], retiarius: ['secutor'] }; // usual pairs, see arena_cast.js
const TURN = 0.0021, KEY_TURN = 1.7, EDGE = 0.07, STICK = 2.9; // radians for each point of the mouse; radians a second with the arrow keys and at the edge of the window; with the stick
const HELP = { still: 0.12, near: 5, cone: 0.75, slack: 0.12, pull: 1.6, top: 0.9 }; // the help: seconds without the mouse before it acts, metres, radians: how far off he may be, how far off is left alone; pull back into that
const KEEP = 'colosseum fight', YIELD = 0.9, HELD = 1500; // HELD: milliseconds after Escape in which a browser does not give the mouse back
const NAME = { head: 'head', neck: 'neck', chest: 'chest', belly: 'belly', armR: 'sword arm', handR: 'hand', armL: 'shield arm', handL: 'shield hand', thighL: 'left thigh', thighR: 'right thigh', shinL: 'left leg', shinR: 'right leg' };

// How the view goes along with a blow of his own: [right, up, forward] and strength for View.kick, the moment his arm goes out. A cut takes the look with it, a thrust pushes it on.
// S  heavy: how much more a gathered one has. ebb: seconds after which the same push comes back, and what share of it, so that the view is still again when the arm is back (tools/fight/hands_check.mjs kick prints the turns)
export const KICK = { cutR: [-0.34, -0.05, 0.05, 1.9], cutL: [0.34, -0.03, 0.05, 1.9], cutD: [-0.04, -0.42, 0.12, 2.6], cutU: [-0.1, 0.4, 0, 2.6], hook: [0.25, -0.05, -0.2, 1.4], thrust: [-0.05, 0, 0.3, 1.2], low: [-0.05, -0.15, 0.25, 1.2], over: [-0.05, 0.05, 0.3, 1.2], heavy: 0.4, ebb: [0.09, 0.45] };
export function along(view, line, charge = 0, share = 1) { const q = KICK[line]; if (q) view.kick(q[0], q[1], q[2], q[3] * (1 + KICK.heavy * charge) * share); }

export async function addFight(ctx) {
  const { arena, camera, renderer } = ctx, button = document.getElementById('fight'); if (!arena) { if (button) button.hidden = true; return; }
  const { games } = arena, canvas = renderer.domElement, input = new Input(), settings = { cutBy: 'buttons', invert: false, ...SETTINGS, kind: 'murmillo', level: 0 }; try { const s = JSON.parse(localStorage.getItem(KEEP) ?? '{}'); if (!(s.look >= 2)) delete s.fov; /* kept from before the view was made wider */ for (const k in settings) if (typeof s[k] === typeof settings[k]) settings[k] = s[k]; } catch { /* no memory in this frame */ }
  ctx.setFov?.(settings.fov);
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify({ ...settings, look: 2 })); } catch { /* as above */ } };
  let me = null, foe = null, pair = null, after = 0, mine = 0, bout = null, view = null, mode = 'off', level = 0, more = 0, off = 0, still = 0, asked = 0, played = 'murmillo', refused = 0, locked = false, told = null, hurtBy = null, story = [], begun = 0, bearing = null, over = 0, side = 0, breathless = false, dark = false, sure = false, feel = null, glint = null, hands = null, wheel = 0, wheelT = -9, freed = -1e9, hint = 0, ebb = null, jarred = false, opts = {}, told_ = false; // opts: of the last start. mode: off menu bout over
  const F = { get on() { return mode === 'bout' || mode === 'over'; }, get paused() { return mode === 'pause'; }, input, settings, get view() { return view; }, get me() { return me; }, get foe() { return foe; }, get bout() { return bout; }, get mode() { return mode; }, get slow() { return mode === 'bout' && feel ? Math.min(feel.slow, ending.slow) : 1; }, get feel() { return feel; }, get given() { return given; }, get hands() { return hands?.view ?? null; }, get led() { return hands?.led ?? null; }, get opts() { return opts; }, start, leave, menu, pause, resume, again, next, look: (y, p) => { view.yaw = y; view.pitch = p; }, outside(on) { view?.inside(!on); } }; ctx.fight = F;
  const way = await addIntro(ctx).catch((e) => { console.warn('fight: no way in,', e); return null; }); // how he comes in: src/intro/intro.js
  const ending = addEnding(ctx); // from the fall of a man to the last picture: src/ending
  const hud = new Hud(settings, { begin(kind, l) { settings.kind = kind; settings.level = l; keep(); more = 0; return start(kind, l); }, resume, leave, again, next, choose() { leave(); menu(); }, change() { ctx.setFov?.(settings.fov); if (view) view.fov = settings.fov; keep(); } }); F.hud = hud; hud.keys = true;

  function again() { if (opts.done) return leave(); if (opts.again) return opts.again(); if (F.on || mode === 'pause') start(played, level, { ...opts, intro: 'off' }); } function next() { more++; if (F.on || mode === 'pause') start(played, level, { ...opts, intro: undefined }); }

  // ---- into the arena
  const heroOf = (m) => arena.actors.find((a) => a.man === m), pairs = () => games.rosters.flat(), find = (kind, other = null) => { const list = pairs().filter(([a, b]) => (a.kind === kind && (other ? b.kind === other : FOES[kind].includes(b.kind))) || (b.kind === kind && (other ? a.kind === other : FOES[kind].includes(a.kind)))); if (other) return list[0] ?? null; if (!list.length) return null; const order = FOES[kind].map((k) => list.find(([a, b]) => a.kind === k || b.kind === k)).filter(Boolean); return order[more % order.length]; };
  function clear() { // everybody who fights leaves the sand, whatever he was doing
    games.jobs.length = 0; for (const s of games.staff) { s.job = null; s.friend = null; s.holds = null; } for (const p of games.pairs) { p.held = null; if (p.men) for (const m of p.men) { m.pair = null; m.through = false; } Object.assign(p, { men: null, home: null, beaten: null, winner: null, beats: null, state: 'empty', again: Infinity }); }
    for (const m of pairs().flat()) { m.shown = false; m.carried = null; m.friend = null; m.pair = null; m.palm = false; m.finger = false; m.nod = 0; m.walks = false; m.free[0] = m.free[1] = null; m.lean?.fill(0); }
  }
  let opponent = null;
  function stop() { if (!bout) return;
    ctx.voice?.stop?.();
    if (opponent) opponent.boutPose = null;
    opponent = null;
    follow.x = follow.y = follow.roll = 0;
    way?.end(); ending.stop(); view.inside(false); if (bout.held) pair.held = bout.held; /* end() looks for its own */ try { bout.end?.(); } catch (e) { console.warn('fight:', e); } for (const f of [me, foe]) f.free(); me.man.lean.fill(0); feel?.clear(); jolted(null); feel = null; glint?.clear(); glint = null; given[0] = given[1] = 0; ctx.sound?.excitement?.(0.2); bout = null; hands = null; me = foe = null; view = null; ctx.view = null; }
  // o: { intro: 'full' 'short' 'off', else by itself; place: [x, z] of the middle, look: which way he looks, course(args of a Bout): another course of things in place of a Bout (src/school), pause(): another screen for the pause, again(), left(): called once when he leaves,
  // foe: kind of the other man, skill: his, 0..1, in place of the level, trained, style, strength and wounds that the player brings with him, yielded(): he has given in, promise, names, cards, day, done(report): called once when the bout is over (src/career) }
  function start(kind = settings.kind, l = settings.level, o = {}) {
    if (o.course) more = 0; const two = find(kind, o.foe); /* the career names its man: nobody else comes in his place */ if (!two) return false; played = kind; const come = o.course || o.place ? null : way?.plan(kind, o) ?? null; if (document.getElementById('games')?.getAttribute('aria-pressed') === 'false') document.getElementById('games').click(); stop(); clear(); level = l; opts = o; told_ = false; let cards = o.cards, names = o.names; const AT = o.place ?? PLACE, p = games.pairs[0], a = two[0].kind === kind ? 0 : 1; mine = a;
    // Read the same card the player saw. Keep these records out of the career-only favour calculation.
    if (!o.course && !o.names) {
      const other = opponentRecord(kind, l, two[1 - a].kind), player = of(kind);
      names = { foe: other.name };
      cards ??= { me: [player.fights, player.wins], foe: [other.fights, other.wins] };
    }
    const sun = sunDirection(), away = Math.atan2(-sun[0], -sun[2]), look = o.look ?? away + 0.75; // he looks with the sun behind his shoulder: the other man is lit and his own shadow falls into the view
    if (p.x00 === undefined) { p.x00 = p.x0; p.z00 = p.z0; p.a00 = p.angle0; } p.x0 = p.x = AT[0]; p.z0 = p.z = AT[1]; p.angle0 = p.angle = a ? look + Math.PI : look; p.again = undefined; p.start(two[0], two[1], true); two.forEach((m, i) => { const s = i === a ? -1 : 1; m.place(AT[0] + (Math.sin(look) * s * APART) / 2, AT[1] + (Math.cos(look) * s * APART) / 2, i === a ? look : look + Math.PI); m.fatigue = 0.05; });
    const r = p.ref, c = Math.cos(p.angle), n = -Math.sin(p.angle); r.shown = true; r.place(p.x + c * 2.9 * p.side, p.z + n * 2.9 * p.side, Math.atan2(-c * p.side, -n * p.side)); if (games.pairs[1]) games.pairs[1].ref.shown = false; games.eye.on = false;
    const men = two.map((m, i) => new Fighter(m, i === a && o.trained !== undefined ? { skill: o.trained } : {})); me = men[a]; foe = men[1 - a]; const skill = clamp((o.skill ?? SKILL[l] + more * MORE) - (EASE[kind]?.[l] ?? 0), 0, 1), minds = men.map((f, i) => (i === a ? null : new Mind(f, { skill, tell: clamp(o.skill ?? SKILL[l] + more * MORE), style: o.style ? { ...STYLES[f.man.kind], ...o.style } : null }))); told = null; hurtBy = {}; story = []; begun = 0; pair = p; { const args = { pair: p, fighters: men, minds, player: a, on: event, at: AT, quick: !come }; bout = o.course ? o.course(args) : new Bout(args); } bout.opts = o; bout.names = names; if (o.strength) me.strength = clamp(o.strength, 20, 100); if (o.wounds) Object.assign(me.wounds, o.wounds); me.foe ??= foe; foe.foe ??= me; hands = new Hands(me, input, settings); hands.onLost = lost; feel = makeFeel(ctx, { fighters: men, player: a, camera }); glint = makeGlint(ctx); const run = p.held; if (run) p.held = (dt, q) => { const r = run(dt, q); if (view) pose(dt); return r; }; // after the orders of this step, before the figures move
    opponent = heroOf(foe.man);
    if (opponent) opponent.boutPose = new OpponentPose(foe,bout);
    const hero = heroOf(me.man); view = new View(ctx, hero); view.fov = settings.fov; view.yaw = me.man.yaw + Math.PI; view.pitch = -0.2; /* at the breast, not at the helmet, where a blow does little. the Bout may have set them on its own marks */ view.inside(true); ctx.view = () => { view.update(step.dt, eyes()); ending.eyes(step.dt); step.dt = 0; };
    view.opponent=opponent;
    if (!o.course) ending.start({ bout, view, me, foe, player: a, input });
    view.update(0); input.clear(); bearing = null; after = 0; off = still = asked = over = side = 0; breathless = dark = false; ebb = null; hud.dark(false); mode = 'bout'; const intro = document.getElementById('intro'); if (intro) intro.hidden = true; document.body.classList.remove('fight-over'); hud.hide(); hud.open(kind); const help = () => hud.help(!refused, !!me.nets); if (come) { hud.help(null); way.begin({ way: come, bout, view, input, player: a, me, foe, hero, foeHero: heroOf(foe.man), opts: { ...o, names, cards }, done: help }); } else help(); document.body.classList.add('fighting'); lock(); return true;
  }
  function leave() { // back to the walk: the two places are filled again as at the start
    const was = mode, gone = opts.left, done = told_ || was === 'off' || was === 'menu' ? null : opts.done; mode = 'off'; opts = {}; if (was !== 'menu') { stop(); clear(); games.pairs.forEach((p, i) => { if (p.x00 !== undefined) { p.x0 = p.x = p.x00; p.z0 = p.z = p.z00; p.angle0 = p.angle = p.a00; } p.again = undefined; const two = games.rosters[i]?.[0]; games.next[i] = 1; if (two) p.start(two[0], two[1], true); p.ref.shown = true; }); }
    hud.close(); input.clear(); document.body.classList.remove('fighting', 'free', 'fight-over'); if (document.pointerLockElement) document.exitPointerLock(); const intro = document.getElementById('intro'); if (intro) intro.hidden = false; gone?.(); done?.({ left: true });
  }
  function menu() { if (mode !== 'off') return; mode = 'menu'; const o = {}; for (const k in MEN) if (!find(k)) o[k] = 'Equipment still loading. Try again shortly.'; document.getElementById('intro').hidden = true; if (o[settings.kind]) settings.kind = 'murmillo'; hud.menu(settings.kind, settings.level, o); }
  function pause(show = opts.pause ?? (() => hud.pause())) { if (mode !== 'bout') return; mode = 'pause'; input.clear(); document.body.classList.remove('free'); if (document.pointerLockElement) document.exitPointerLock(); show(); }
  function resume() { if (mode !== 'pause') return; mode = 'bout'; hud.hide(); input.clear(); lock(); }

  // ---- keys and mouse
  const free = () => document.body.classList.toggle('free', F.on && !locked), no = (e) => { const wait = HELD - (performance.now() - freed); if (wait > 0) { free(); setTimeout(() => { if (mode === 'bout') lock(); }, wait); return; } /* no refusal for good: the browser keeps the mouse free for a second after Escape */ if (e?.name === 'SecurityError' || e?.name === 'NotSupportedError' || ++refused > 2) refused = 9; if (mode === 'bout') hud.help(false); free(); };
  function lock() { free(); if (locked || refused > 2 || ctx.stage || input.touch) return; try { canvas.requestPointerLock()?.catch?.(no); } catch (e) { no(e); } }
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (locked) refused = 0; else if (was) freed = performance.now(); free(); if (was && !locked && mode === 'bout' && !input.touch) pause(); });
  const BUTTON = ['Left', 'Middle', 'Right', 'Side', 'Side'];
  addEventListener('mousedown', (e) => { if (mode !== 'bout' || e.target !== canvas || input.touch) return; e.preventDefault(); if (!locked && !refused && !ctx.stage) return lock(); if (BUTTON[e.button]) input.down(BUTTON[e.button], input.when(e)); }, true);
  addEventListener('wheel', (e) => { // one turn of the wheel is one press, however many reports it sends; a finger on a trackpad must rest before the next one
    if (!F.on || e.target !== canvas) return; e.preventDefault(); const t = input.when(e); if (t - wheelT > 0.12) wheel = 0; wheelT = t; if (mode !== 'bout' || !e.deltaY || wheel) return; wheel = 1; input.tap(e.deltaY < 0 ? 'WheelUp' : 'WheelDown', t);
  }, { capture: true, passive: false });
  addEventListener('mouseup', (e) => { if (BUTTON[e.button]) input.up(BUTTON[e.button]); }, true);
  addEventListener('mousemove', (e) => { if (mode !== 'bout' || input.touch) return; const k = TURN * settings.mouse; input.turn(e.movementX * k, e.movementY * k * (settings.invert ? -1 : 1), input.when(e)); const x = e.clientX / innerWidth, y = e.clientY / innerHeight; input.edge[0] = locked ? 0 : x < EDGE ? -1 : x > 1 - EDGE ? 1 : 0; input.edge[1] = locked ? 0 : y < EDGE ? -1 : y > 1 - EDGE ? 1 : 0; }); // without pointer lock the view goes on turning while the pointer rests at the edge of the window
  document.addEventListener('mouseleave', () => { input.edge[0] = input.edge[1] = 0; }); addEventListener('contextmenu', (e) => { if (F.on) e.preventDefault(); }); addEventListener('blur', () => { input.clear(); pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('keydown', (e) => { // before the keys of the walk, which must not hear them now
    if (mode === 'off' || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code; if (k === 'KeyM' || k === 'KeyP') return; e.stopImmediatePropagation(); if (k === 'Escape' && (mode === 'bout' || hud.keys !== true)) { if (mode === 'bout') pause(); else if (mode === 'pause') { if (performance.now() - freed > 300) resume(); /* or the key that has just let the mouse go would take the pause back */ } else leave(); return; } /* hud.keys === true: the screens answer to the keys themselves */ if (mode !== 'bout') return; if (/^(Arrow|Space|Tab)/.test(k)) e.preventDefault(); if (!e.repeat) input.down(k, input.when(e));
  }, true);
  addEventListener('keyup', (e) => { input.up(e.code); if (/^Meta/.test(e.code)) for (const k of [...input.keys]) if (!BUTTON.includes(k)) input.up(k); }, true); /* a Mac tells nothing of keys that are let go while Command is down */ button?.addEventListener('click', menu); if (button) button.hidden = false;

  // ---- every picture, before the men move
  const P = { x: 0, y: 0, z: 0 }, DEG = 180 / Math.PI, turned = [0, 0]; let sky = 0; // degrees: how the view has turned in this picture; how far the other man has gone round, to the right
  function step(dt) {
    step.dt = dt; if (!F.on || !view) return; if (ebb && (ebb.t -= dt) <= 0) { along(view, ebb.line, ebb.charge, -KICK.ebb[1]); ebb = null; } input.tick(dt); input.gamepad(); way?.taps(new Set(input.fresh.map((f) => f.k))); if (input.has('Padstart')) { input.clear(); return pause(); } const pad = input.pad, o = me.order, m = me.man, e = (me.foe ?? foe).man /* the man, or the post, before him */, stick = hands.stick;
    const tracking = hands.steer(mode === 'bout' && !me.gaveUp && !ending.E.leads && !bout.sure && /^(ready|fight)$/.test(bout.state), dt, view.camera);
    const kx = input.has('ArrowRight') - input.has('ArrowLeft') + input.edge[0], ky = input.has('ArrowDown') - input.has('ArrowUp') + input.edge[1]; if (!tracking && (kx || ky)) input.turn(kx * KEY_TURN * dt, ky * KEY_TURN * 0.6 * dt, input.now, false); if (!tracking && pad && (pad.rx || pad.ry)) input.turn(pad.rx * Math.abs(pad.rx) * STICK * stick * dt * settings.mouse, pad.ry * Math.abs(pad.ry) * (settings.invert ? -1 : 1) * STICK * 0.6 * stick * dt * settings.mouse, input.now, false);
    const pitch0 = view.pitch; view.yaw = wrap(view.yaw - input.turnX); view.pitch = clamp(view.pitch - input.turnY, ...PITCH); turned[0] = input.turnX * DEG; turned[1] = (pitch0 - view.pitch) * DEG; input.turnX = input.turnY = 0;
    if (!ending.E.leads && (bout.steers === false || bout.out?.[mine]?.auto)) { const a = wrap(m.yaw + Math.PI - view.yaw), k = Math.abs(a) > 0.9 ? a - Math.sign(a) * 0.9 : 0; view.yaw += k * (1 - Math.exp(-dt * 6)) + a * (1 - Math.exp(-dt * 0.8)); } // on his knee, or walking out: the body leads, the eyes may look about
    if (bout.sure && !sure) hud.say(''); if (bout.sure && !ending.E.leads) { const q = Math.hypot(e.head[0] - view.eye.x, e.head[2] - view.eye.z); view.pitch += (clamp(Math.atan2(e.head[1] - 0.1 - view.eye.y, q), -0.95, 0) - view.pitch) * (1 - Math.exp(-dt * 3)); } sure = !!bout.sure; // the last blow: he looks at the man he strikes
    // the help: he keeps his place in the view while he circles, and comes slowly back to the middle when the mouse rests
    const dx = e.x - view.eye.x, dz = e.z - view.eye.z, d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz), gap = wrap(to - view.yaw), round = bearing === null ? 0 : wrap(to - bearing); if (tracking) {
      const height = e.head?.[1] > e.y+.5 ? e.head[1]-.30 : e.y+1.32;
      hands.direction.look(dt, view, gap, Math.atan2(height-view.eye.y, Math.max(.45,d)), input.has('ArrowDown')-input.has('ArrowUp'));
      view.yaw = wrap(view.yaw);
      view.pitch = clamp(view.pitch,...PITCH);
    } else if (settings.assist && !hands.directional && !ending.E.leads && mode === 'bout' && !me.gaveUp && !/appeal|end|enter/.test(bout.state) && d < HELP.near && d > 0.3 && Math.abs(gap) < HELP.cone) { const w = clamp((input.idle - HELP.still) / 0.3); view.yaw += round * 0.85 * (0.35 + 0.65 * w); if (w > 0) { const pull = clamp((Math.abs(gap) > HELP.slack ? gap - Math.sign(gap) * HELP.slack : 0) * HELP.pull, -HELP.top, HELP.top) * w * dt; view.yaw += pull; turned[0] -= pull * DEG; } } bearing = to; sky -= round * DEG;
    ending.steer(dt); if (bout.go_on && input.has('Enter', 'NumpadEnter', 'PadA')) bout.go_on();
    // orders
    const alive = !me.gaveUp && mode === 'bout'; o.right = alive ? clamp(input.has('KeyD') - input.has('KeyA') + (pad?.x ?? 0), -1, 1) : 0; o.forward = alive ? clamp(input.has('KeyW') - input.has('KeyS') + (pad?.y ?? 0), -1, 1) : 0; const up = (y) => Math.atan2(y - view.eye.y, d) * DEG, p = view.pitch * DEG, sight = [sky, -up(e.y + 1.1), -wrap(to - view.yaw) * DEG, p - up(e.head[1] + 0.1), p - up(e.y)], yields = input.has(...hands.keys.yield), look = { alive, pitch: o.pitch, foe: d > 0.4 ? sight : null, far: d, turned };
    hands.direction.project(view.pitch,o);
    aim(o, m, e, view.yaw + o.aimYaw - hands.led[0] / DEG, clamp(view.pitch + o.aimPitch - hands.led[1] / DEG, ...PITCH)); look.pitch = o.pitch; hands.update(dt, o, look); hands.show(look);
    off = wrap(o.yaw - Math.atan2(e.x - m.x, e.z - m.z)); side += (clamp(off / 0.35, -1, 1) - side) * (1 - Math.exp(-dt * 12)); o.side = side; // the shield goes where he looks
    still = alive && yields ? still + dt : 0; if (still > YIELD && !asked && bout.yield(mine)) asked = 1; /* not before the word, and not when it is over: then it counts for nothing */ if (still > 0 && !asked && /ready|fight|pause/.test(bout.state) && (hint -= dt) < 0) { hint = 0.2; hud.say(`Hold ${keyName('yield', hud.hand)} to surrender`, { kind: 'yield', hold: 0.3 }); }
  }
  function lost(action, why) { if (mode === 'bout' && bout?.state === 'fight') hud.say(why === 'breath' ? 'Out of breath' : why === 'shield' ? 'Feint' : 'Too early', { hold: 0.6, quiet: true, small: true }); } // a press that came to nothing
  // Where the middle of the view passes the other man, as the Fighter reckons it: from the middle of his feet and the height of his head. Close to him the eye is not there.
  function aim(o, m, e, lookYaw, lookPitch) {
    const yaw = lookYaw + Math.PI, dx = e.x - m.x, dz = e.z - m.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, c = Math.cos(lookPitch), vx = -Math.sin(lookYaw) * c, vy = Math.sin(lookPitch), vz = -Math.cos(lookYaw) * c, on = vx * ux + vz * uz; o.yaw = wrap(yaw); o.pitch = lookPitch; const near = clamp((5.5 - d) / 2); if (on < 0.5 || d < 0.5 || !near) return;
    const t = (d - 0.06 - ((view.eye.x - m.x) * ux + (view.eye.z - m.z) * uz)) / on; if (t < 0.15) return; P.x = view.eye.x + vx * t; P.y = view.eye.y + vy * t; P.z = view.eye.z + vz * t; const flat = Math.max(0.4, d - 0.15), k = clamp((P.y - e.y - 0.9) / 0.7), s = (P.x - e.x - (e.head[0] - e.x) * k) * uz - (P.z - e.z - (e.head[2] - e.z) * k) * ux, y = Math.atan2(dx, dz) + Math.atan(s / flat); if (Math.abs(s) > 0.8) return;
    o.yaw = wrap(yaw + wrap(y - yaw) * near); o.pitch = lookPitch + (Math.atan((P.y - m.head[1]) / flat) - lookPitch) * near;
  }
  // Two boards, or a board and the man behind it, do not pass through each other: the arm that holds the board gives way. Looks at where things stood a step ago.
  // S  share of the depth of both boards that is kept between them; metres from the face of a board to the middle of a breast; the furthest an arm gives way; metres a second in which it comes back; degrees for each metre by which the upper edge comes back too
  const BOARD = { gap: 0.8, body: 0.17, most: 0.5, rest: 2.2, tip: 45 }, given = [0, 0], UP = [0, 0, 0], ahead = (m, ux, uz, y = null) => { let k = 0; if (y !== null) { const p = m.body.plate; m.toDir(p.up, UP); k = clamp((y - m.shieldC[1]) / Math.max(0.3, UP[1]), -p.hh, p.hh); } return (m.shieldC[0] + UP[0] * k - m.x) * ux + (m.shieldC[2] + UP[2] * k - m.z) * uz; }; // y: at this height, because a board leans
  function apart(dt) {
    const a = me.man, b = foe.man, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, A = a.modeL === 1, B = b.modeL === 1, near = d < 2.2, fa = A ? ahead(a, ux, uz) : 0, fb = B ? ahead(b, -ux, -uz) : 0, breast = (m, sx, sz) => (m.chest[0] - m.x) * sx + (m.chest[2] - m.z) * sz, want = [0, 0]; // fa, fb: how far each board stands before its man
    if (near && A && B) { const over = fa + fb + ((a.body.plate.front + (a.body.plate.boss ?? 0)) + (b.body.plate.front + (b.body.plate.boss ?? 0))) * BOARD.gap - d; if (over > -0.2) { const s = me.line === 'bash' && me.state !== 'free' ? 0.35 : foe.line === 'bash' && foe.state !== 'free' ? 0.65 : 0.5; want[0] = over * s; want[1] = over * (1 - s); } } // who shoves gives way less
    if (near && A) want[0] = Math.max(want[0], ahead(a, ux, uz, b.chest[1]) + (a.body.plate.front + (a.body.plate.boss ?? 0)) + BOARD.body - (d - breast(b, -ux, -uz))); if (near && B) want[1] = Math.max(want[1], ahead(b, -ux, -uz, a.chest[1]) + (b.body.plate.front + (b.body.plate.boss ?? 0)) + BOARD.body - (d - breast(a, ux, uz)));
    [a, b].forEach((m, i) => { if (m.modeL !== 1) { given[i] = 0; return; } const was = given[i], g = clamp(want[i] > 0 ? was + want[i] : Math.max(was + want[i], was - BOARD.rest * dt), 0, BOARD.most); given[i] = g; m.cur[23] -= g - was; m.lean[23] -= g; m.cur[24] -= (g - was) * BOARD.tip; m.lean[24] -= g * BOARD.tip; });
  }
  let ready = 1, low = 0; function pose(dt) { apart(dt); const s = me.state, want = me.gaveUp || (s === 'free' && /appeal|verdict|end|enter/.test(bout.state) && bout.stage !== 'order') ? 0 : s === 'drive' ? 0 : s === 'back' ? 0.9 : s === 'free' ? 1 : 0.7; ready += (want - ready) * (1 - Math.exp(-dt * (s === 'drive' ? 24 : 8))); low += ((me.line === 'bash' ? 0 : me.attacking ? 1 : s === 'back' ? 1.25 : way?.low ?? 0) - low) * (1 - Math.exp(-dt * 14)); /* the board stays down until his arm is back, or it would jump before his eyes */ view.carry(ready, view.pitch, low); me.body?.hand(me.man.lean); view.lean(me.line === 'bash' || !me.man.hasShield ? 0 : s === 'drive' ? 1 : s === 'back' ? 0.8 : s === 'free' ? 0 : 0.5, s === 'drive' ? 24 : 13, dt); view.zoom += ((s === 'hold' ? me.charge : 0) - view.zoom) * (1 - Math.exp(-dt * 8)); ending.part('eyes')?.pose?.(dt); }

  // The head turns only a little with the shoulders. Ease out of a
  // committed swing but let a directional impact through immediately.
  const EYES = { kick:{x:0,y:0,roll:0}, quiet:false };
  const follow = {x:0,y:0,roll:0};
  function eyes() {
    const quiet = EYES.quiet = calm();
    const contact = feel?.kick, torso = me?.body?.look;
    const gain = 1-Math.exp(-step.dt*19);
    for (const key of ['x','y','roll']) {
      const wanted = quiet ? 0 : (torso?.[key] ?? 0)*(key==='roll' ? 1.06 : .86);
      follow[key] += (wanted-follow[key])*gain;
      EYES.kick[key] = (contact?.[key] ?? 0)+follow[key]/.6;
    }
    return EYES;
  }
  // ---- what happened
  let tugs = 1; // to which side he pulls at the net next
  function event(kind, who, d = {}) {
    opponent?.boutPose?.hear(kind,who,d);
    if (d.by && who && d.at && !calm()) glint?.strike?.(kind,who,d);
    ctx.voice?.on?.(kind, who, d, bout); feel?.on(kind, who, d); ending.hear(kind, who, d); if (who === foe) glint?.on(kind, who); if (who === me) { hands?.heard(kind, d); if (kind === 'drive' && view && !calm()) { along(view, d.line, d.charge); ebb = { t: KICK.ebb[0], line: d.line, charge: d.charge }; } } if (kind === 'begin') hud.helpLeft = Math.min(hud.helpLeft, 1.5); if (kind === 'appeal') hud.help(null); if (mode !== 'bout') d = { ...d, say: null };
    const mixer = ctx.sound?.mixer;
    const silentCrowd = !settings.volume || !settings.crowd || mixer?.ac?.state !== 'running' || mixer.muted;
    if (d.say && kind !== 'wound' && (kind !== 'clamour' || silentCrowd || settings.subtitles !== 'off')) { hud.say(d.say, { kind, hold: kind === 'begin' ? 1.1 : 2.4 }); if (/appeal|verdict/.test(kind)) hud.left = 3.5; if (kind === 'order' && who === me) hud.left = 9; } if (!view) return; const by = d.by?.man, m = who?.man, x = by ? m.x - by.x : 0, z = by ? m.z - by.z : 0, l = Math.hypot(x, z) || 1, k = d.k ?? 1;
    if (who === me) { if (kind === 'block') view.push(x / l, -0.1, z / l, 0.5 * k); if (kind === 'parry') view.push(x / l, 0, z / l, 0.22 * k); if (kind === 'armour') view.push(x / l, d.what === 'head' ? 0.7 : 0, z / l, 0.75 * k); if (kind === 'wound') { view.push(x / l, -0.3, z / l, 1.05 * k); hud.hit(0.35 + (d.wound ?? 10) / 40); hurt(me, d); } if (kind === 'shove') view.push(x / l, 0.2, z / l, d.firm ? 0.7 : 1.35); if (kind === 'foiled') view.kick(0.5, 0.2, -0.3, 0.6); if (kind === 'dash') view.kick(-me.dashR * 0.35, -0.15, -me.dashF * 0.3, 0.5); if (kind === 'netted') view.push(x / l, -0.5, z / l, 0.7); if (kind === 'untangled') view.kick(0.3, 0.3, 0, 0.5); if (kind === 'tug') { tugs = -tugs; view.kick(0.5 * tugs, 0.25, 0.2, 0.45); } if (kind === 'beaten') told ??= 'beaten'; }
    // One impulse per swing, even when the edge crosses several body parts.
    if (who === me && (kind === 'draw' || kind === 'drive')) me.impact = null;
    if (who === me && kind === 'miss') me.impact = { material:'air', force:1 };
    if (who === foe && d.by === me && !d.same && /^(block|parry|armour|wound)$/.test(kind)) {
      const material = kind === 'wound' ? 'flesh' : kind === 'armour' ? 'metal'
        : d.blade || d.what === 'shaft' ? 'shaft' : 'board';
      const force = clamp((d.k ?? 1)*(d.cut === 'graze' ? .35 : d.knock ? .72 : 1),.25,1.35);
      me.impact = {material,force,at:d.at?.slice(),blade:!!d.blade};
      if (!calm()) {
        const lateral = me.line === 'cutL' ? 1 : me.line === 'cutR' ? -1 : 0;
        if (material === 'board') view.kick(-.15*lateral,.09,-.54,force);
        else if (material === 'metal') view.kick(.18*lateral,.16,-.16,force);
        else if (material === 'shaft') view.kick(-.27*lateral,.12,-.23,force);
        else view.kick(.11*lateral,-.09,.08,force);
      }
    }
    if (who === foe && d.by === me && kind === 'shove') view.kick(0,0,-.3,.9);
    if (who === foe && kind === 'wound') hurt(foe, d);
    if (kind === 'wound' && by && !d.death) { const s = { t: Math.round(begun * 10) / 10, who: who === me ? 'foe' : 'me', line: d.line ?? null, what: d.what, wound: d.wound ?? 0 }; story.push(s); }
    if (mode !== 'bout') return; const word = { me: { parry: 'Parried', shove: d.firm ? '' : 'You are thrown back', wound: `Wounded — ${NAME[d.what] ?? 'body'}`, foiled: '', armour: 'Armour protected you', astray: `Net missed. Press ${keyName('net', hud.hand)} to retrieve it.`, netted: 'Trapped! Dodge repeatedly to escape.', untangled: 'You are free', home: 'The net is back in your hand' }, foe: { parry: 'Opponent parried', shove: d.firm ? 'Opponent resisted your shove' : 'Opponent pushed back', wound: `Hit — ${NAME[d.what] ?? 'body'}`, armour: 'Blocked by armour', astray: 'Opponent’s net missed', netted: 'Opponent trapped', untangled: `Opponent escaped. Press ${keyName('net', hud.hand)} to retrieve the net.`, home: 'Opponent retrieved the net' } }[who === me ? 'me' : 'foe'][kind], why = vain(kind, who, d); if (why) hud.say(why, { hold: 0.6, quiet: true, small: true }); else if (word) hud.say(word, { kind, mine: who === me, hold: /netted|astray|untangled/.test(kind) ? 1.8 : 1.1, quiet: true, small: !/netted|astray|untangled|wound/.test(kind) });
  }
  const hurt = (f, d) => { const h = (hurtBy[f === me ? 'me' : 'foe'] ??= {}); h[d.what] = (h[d.what] ?? 0) + (d.wound ?? 0); };
  // ---- the end: when the bout says so, or a while after one is beaten
  const HOLD = { killed: 1, spared: 4 }, PALM = [22, 4]; let held0 = 0; // S  seconds in which he still stands on the sand before the panel comes; the longest wait for the palm, and how long he has it before the panel. A blow into the air ends the wait
  function ended(dt) { if (bout.curtain !== undefined) return bout.curtain; const R = bout.result; if (bout.state !== 'end' && !(R && bout.state === 'over')) { held0 = 0; return false; } after += dt; if (after < (HOLD[R?.how] ?? 4.5)) return false; if (R?.how === 'killed' || !R?.palm?.includes(mine) || after > PALM[0] || me.order.strike) return true; return me.man.palm && (held0 += dt) > PALM[1]; }
  // the shudder of a contact moves the whole picture by a few points, never the eye: the aim stays where it is. A little larger while it lasts, so that no edge shows
  function jolted(j) { const c = ctx.renderer?.domElement; if (!c?.style) return; const on = !!j && Math.abs(j.x) + Math.abs(j.y) + Math.abs(j.roll) > 2e-4; if (!on) { if (jarred) { c.style.transform = ''; jarred = false; } return; } jarred = true; const h = c.clientHeight || 1, m = Math.max(Math.abs(j.x), Math.abs(j.y)) + Math.abs(j.roll); c.style.transform = `translate(${(j.x * h).toFixed(1)}px, ${(-j.y * h).toFixed(1)}px) rotate(${j.roll.toFixed(4)}rad) scale(${(1 + 2.4 * m).toFixed(4)})`; }
  // why a blow of his came to nothing
  const WHY = { far: 'Out of reach', aside: 'Missed', breath: 'Out of stamina', gone: 'Opponent dodged' };
  function vain(kind, who, d) { if (who === me && kind === 'miss') return WHY[d.why]; if (who === foe && d.by === me && !d.same) { if (kind === 'block') return d.what === 'shaft' ? 'Blocked by trident' : d.rim ? 'Blocked by shield rim' : 'Blocked by shield'; if (kind === 'armour' && d.knock) return 'Armour deflected the blow'; } return null; }
  function reason(lost, won) { const h = Object.entries(hurtBy[lost === me ? 'me' : 'foe'] ?? {}).sort((a, b) => b[1] - a[1]), his = lost === me ? 'your' : 'his'; const how = bout.how /* result.how may be killed or spared */, l = lost === me ? 'You' : 'He'; if (how === 'would not fight') return `${l} would not fight. The referee ended it.`; if ((asked && lost === me) || how === 'gave in') return `${l} gave in${h.length && h[0][1] > 12 ? `, with a wound in ${his} ${NAME[h[0][0]]}` : ''}.`; if (h.length && h[0][1] > 12) return `${h.length > 2 ? 'Many wounds, the worst in' : 'The wound in'} ${his} ${NAME[h[0][0]]}.`; return lost.breath < 25 ? `${lost === me ? 'You had' : 'He had'} no breath left to hold the shield up.` : won.stats.hits ? `${won.stats.hits} blows that got past the shield, against ${lost.stats.hits}.` : `${lost === me ? 'You' : 'He'} would not go on.`; }
  function finish() {
    mode = 'over'; document.body.classList.add('fight-over'); if (document.pointerLockElement) document.exitPointerLock(); document.body.classList.remove('free'); const r = bout.result ?? {}, w = r.draw ? null : r.winner === undefined || r.winner === null ? (me.gaveUp ? 1 - mine : foe.gaveUp ? mine : null) : typeof r.winner === 'number' ? r.winner : r.winner === me ? mine : 1 - mine, won = w === mine, lost = won ? foe : me, name = MEN[foe.man.kind]?.[0].toLowerCase() ?? foe.man.kind;
    const title = w === null ? 'Draw' : won ? 'You have won' : r.how === 'killed' ? 'You died' : 'You have lost', text = r.say ?? (w === null ? 'Both fighters were spared.' : r.how === 'spared' ? (won ? 'Release was refused, and you did not strike. He was led away alive.' : 'Release was refused, and he did not strike. You were led away alive.') : r.how === 'killed' ? (won ? `The ${name} asked for release. It was refused.` : 'You asked for release. It was refused.') : won ? `The ${name} raised a finger and is ${r.released === false ? 'not released' : 'released alive'}.` : `You raised a finger. ${r.released === false ? 'The emperor refused.' : 'You are released, and will fight again.'}`), next = won ? 'Next opponent' : null;
    told_ = true; const side = (i) => (i === null || i === undefined ? null : i === mine ? 'me' : 'foe'), dead = r.killed ?? (r.how === 'killed' && w !== null ? 1 - w : null), career = opts.done?.({ winner: side(w), how: r.how ?? null, released: r.released ?? null, killed: side(dead), spared: r.spared ?? r.how === 'spared', favour: bout.favour?.[mine] ?? 50, share: r.share ?? null, time: bout.fought ?? Math.round(begun), blows: story, wounds: { ...me.wounds }, strength: me.strength, warnings: bout.log?.[mine]?.warned ?? 0, gaveIn: !!asked, palm: !!r.palm?.includes?.(mine), gifts: r.gifts ?? null, sword: r.sword, foeKind: foe.man.kind });
    hud.over({ career, title, text, favour: bout.favour?.[mine] ?? 50, why: w === null ? { time: 'The referee called a draw when time ran out.', house: 'The crowd called for both fighters to be spared.', together: 'You and your opponent surrendered at the same time.' }[r.how] ?? 'Neither gave in.' : reason(lost, won ? me : foe), next, story: { me: me.man.kind, foe: foe.man.kind, level, time: Math.round(begun), blows: story, how: r.how ?? null, winner: w === null ? null : won ? 'me' : 'foe', released: r.released ?? null } });
    // The other man speaks only after the arena has fallen away and he has survived.
    if (won && r.released && dead == null && !opts.course) ctx.voice?.say?.('foe.thanks', { as: 'foe', words: 2 });
  }
  ctx.updates.unshift((dt) => { if (F.paused) return; step(dt); });
  ctx.updates.push((dt) => { if (!F.on || !bout || !dt) return; feel?.update(dt); ending.update(dt * F.slow); if (view) glint?.update(dt, view.eye); jolted(calm() ? null : feel?.jar); if (bout.state === 'fight') begun += dt; const w = me.breath / 100, k = view.kickP; hud.update(dt, { wounds: me.wounds, fighting: mode === 'bout' && !me.gaveUp && /^(ready|fight)$/.test(bout.state), breath: w, strength: me.strength / 100, beat: Math.sin(me.man.breath), dim: Math.max(feel?.dim ?? 0, ending.part('eyes')?.dim ?? 0), aim: hands.view, charge: me.state === 'hold' ? me.charge : me.state === 'draw' ? 0 : -1, sway: [k[4] * 420 + k[0] * 160, k[3] * 420 + k[1] * 160 + Math.sin(me.man.breath) * me.man.fatigue * 2] }); if (w < 0.14 !== breathless) { breathless = w < 0.14; if (breathless) hud.say('Out of breath', { hold: 1.2, quiet: true }); } if (mode === 'bout') { hud.dot.hidden = me.gaveUp || /appeal|end|enter/.test(bout.state) || (bout.state === 'verdict' && bout.stage !== 'order'); if (me.gaveUp && opts.yielded) { opts.yielded(); opts.yielded = null; } if (bout.dark && !dark && (ending.part('eyes')?.night ?? true)) { dark = true; hud.dark(true); } if (ended(dt)) finish(); else if ((me.gaveUp || foe.gaveUp) && bout.state === 'over' && (over += dt) > 3.5) finish(); } });
  return F;
}
