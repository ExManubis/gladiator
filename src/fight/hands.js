// What the player's hands do, and what that means as an order to his Fighter. The keys, the mouse, the gamepad and the test players of tools/fight all write into Input;
// Hands reads it once a picture and writes order.strike, line, cover, bash, net, dash. No three.js and no page: tools/fight/hands_check.mjs runs it with real fighters.
// Which key does what stands in controls.js and nowhere else. Every number is S.
import { clamp } from '../arena_man.js';
import { Direction } from './direction.js';
import { CONTROLS } from './controls.js';
import { Gesture, WAY } from './gesture.js';

export const BUFFER = 0.3;        // seconds that a tap waits for its turn; the time in which his body cannot answer yet (a blow on its way or spent, a wound, a dash) does not count. A key that is held waits as long as it is held
const LONGEST = 0.9, TOGETHER = 0.06, STALE = 0.08; // the longest that a tap waits in all; shield and strike pressed within this time are one thing; a tap older than this gives way to the shield
const REST = 1.1;                 // seconds after a blow for which the blade still lies where it ended
const LOW = -0.2, HIGH = 0.1;     // radians: a thrust below goes under the shield, above it over the rim
const STICK = { on: 0.5, off: 0.3, fresh: 0.35, turn: 0.15 }; // the right stick pushed this far, at most so long before the press, chooses the way of the blade; share of its turning that is left meanwhile
const TAIL = 0.28, STILL = 20, BACK = 7, WIDTH = 0.24; // seconds after the press in which the end of the flick still belongs to it; degrees a second below which it is over; how fast the aim goes back to the look after the blow, 1/s; metres: half a man
const DEG = 180 / Math.PI, FROM = { cutR: 'right', cutL: 'left', cutD: 'up', cutU: 'down' }, NEXT = { cutR: 'cutL', cutL: 'cutR', cutD: 'cutU', cutU: 'cutD' }, LINES = ['cutR', 'cutL', 'cutD', 'cutU', 'thrust', 'low', 'over', 'hook', 'bash'];
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'back', 'start', 'LS', 'RS'].map((k) => `Pad${k}`);

// ---- what is pressed and how the mouse moves
export class Input {
  constructor() { this.keys = new Set(); this.fresh = []; this.count = {}; this.turnX = this.turnY = 0; this.edge = [0, 0]; this.idle = 9; this.now = 0; this.pad = this.pads = null; this.tilt = -9; this.gesture = new Gesture(); this.clock = null; }
  // t: when it happened on the clock of this.now; left out it is now
  down(k, t = this.now) { if (this.keys.has(k)) return; this.keys.add(k); this.count[k] = (this.count[k] ?? 0) + 1; const reverse = k.startsWith('Pad') ? this.keys.has('PadLB') : this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const swipe = k === 'Left' && this.swiped && Math.abs(t - this.swiped.t) < .1 ? this.swiped.way : null;
    this.fresh.push({ k, t, reverse, swipe, n: this.count[k] }); } // a tap shorter than one picture still counts
  up(k) { this.keys.delete(k); }
  tap(k, t) { this.keys.delete(k); this.down(k, t); this.up(k); }
  has(...l) { return l.some((k) => this.keys.has(k) || this.fresh.some((f) => f.k === k)); }
  holds(p) { return this.keys.has(p.k) && this.count[p.k] === p.n; } // is this very press still down?
  turn(x, y, t = this.now, hand = true) { this.turnX += x; this.turnY += y; if (!x && !y) return; this.idle = 0; if (hand) this.gesture.move(t, x * DEG, y * DEG); } // radians, right and down. hand: by the mouse
  // the time of an event of the page on the clock of the pictures
  when(e) { return this.clock === null || !(e?.timeStamp > 0) ? this.now : this.now + clamp((e.timeStamp - this.clock) / 1000, -0.1, 0.1); }
  // a finger on the glass: the way of a cut (radians, right and down) without turning the head; called just before down('Left')
  swipe(x, y) { this.swiped = { t: this.now, way: wayOf(x, y, 0.001) }; }
  tick(dt) { this.now += dt; this.idle += dt; this.clock = globalThis.performance?.now() ?? null; }
  clear() { this.swiped = null; this.keys.clear(); this.fresh.length = 0; this.turnX = this.turnY = 0; this.edge[0] = this.edge[1] = 0; this.gesture.clear(); }
  gamepad(pads = this.pads) { // pads: made-up ones, for tests
    let g = null; try { g = [...(pads ?? navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard'); } catch { /* not allowed in this frame */ } const was = this.pad; if (!g) { this.pad = null; if (was) for (const k of PAD) this.up(k); return; }
    const dead = (v) => (Math.abs(v) < 0.14 ? 0 : ((Math.abs(v) - 0.14) / 0.86) * Math.sign(v)), b = (i) => (g.buttons[i]?.value ?? 0) > 0.35, a = (this.pad = { x: dead(g.axes[0] ?? 0), y: -dead(g.axes[1] ?? 0), rx: dead(g.axes[2] ?? 0), ry: dead(g.axes[3] ?? 0) });
    if (Math.hypot(a.rx, a.ry) > STICK.on) { if (!was || Math.hypot(was.rx, was.ry) <= STICK.on) this.tilt = this.now; } if (b(4)) this.down('PadLB'); else this.up('PadLB'); PAD.forEach((k, i) => { if (b(i)) this.down(k); else if (this.keys.has(k)) this.up(k); });
  }
}
// the direction of a stick or of the step keys: x right, y down
const wayOf = (x, y, least = 0.3) => (Math.hypot(x, y) < least ? null : Math.abs(x) * 1.25 >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : y > 0 ? 'down' : 'up');

// Capture direction at press time so the next camera sample cannot change a queued cut.
export function directCut(key, reverse, swipe) {
  if (key === 'Left' && swipe) return swipe;
  if (key === 'Left' || key === 'KeyJ' || key === 'PadRT') return reverse ? 'right' : 'left';
  if (key === 'KeyR' || key === 'Middle' || key === 'PadB') return reverse ? 'up' : 'down';
  if (key === 'KeyT') return 'up';
  if (key === 'KeyH') return 'right';
  return null;
}

// ---- what it means
export class Hands {
  constructor(fighter, input, settings = {}) {
    const kind = fighter.man.kind, keys = (this.keys = {}); for (const c of CONTROLS) if (!c.men || c.men.includes(kind)) keys[c.action] = [...c.keys, ...(c.pad ? [`Pad${c.pad}`] : [])].filter((k) => !k.includes('+') && !k.includes(' ')); keys.cover ??= keys.ward ?? [];
    Object.assign(this, { f: fighter, input, settings, wait: null, blow: null, other: {}, last: null, lastT: -9, covered: false, coverT: -9, sent: false, led: [0, 0], trace: [0, 0], leads: null, turned: -9, drawn: false, thrown: false, feinted: false, pantT: -9, onLost: null });
    this.view = { state: 'free', line: null, from: null, charge: 0, next: { line: null, from: 'front' }, flow: 0, window: 0, reach: false, lines: this.lines(), lost: null }; // ctx.fight.hands, docs/BLOWS-INTERFACE.md. lost: the last press that came to nothing: { n, action, why: 'late' (its turn did not come in time) | 'breath' (it goes, slow and weak) | 'shield' (he raised it instead) | 'newer' (another press took its place) }. A press keeps its fate: thrown, feint, changed, struck, net, over or one of these
    this.direction = new Direction();
    this.available = line => !!line && this.can(line);
    if (!this.can('cutR')) this.direction.line = this.view.lines.find(l => FROM[l]) ?? null;
    this.usual = /retiarius|hoplomachus/.test(kind) ? 'thrust' : 'cut';
  }
  get directional() { return this.settings.cutBy === 'directional' && !this.input.touch && !!this.direction.line; }
  // Consume the mouse before the camera. Arrow keys remain available
  // for fine height adjustment while tracking the opponent.
  steer(active, dt = 1/60, camera = {}) {
    const i = this.input, d = this.direction;
    if (!this.directional || !active) { d.resetAim(); d.clear(); return false; }
    if (i.fresh.some(p => p.k === 'Tab' || p.k === 'PadRS')) {
      d.locked = !d.locked;
      d.height = 0;
      d.clear();
    }
    if (!d.locked) { d.resetAim(); return false; }
    const half = Math.tan((camera.fov ?? 86)*Math.PI/360);
    this.half = half;
    const drawing = this.f.state === 'hold' || this.f.state === 'draw';
    const press = this.blow ?? (this.drawn ? this.wait : null);
    // Allow an early correction of the guard, then steer the point of
    // impact. Retain the final offset until the stroke has gone through.
    if (drawing && press && press.a !== 'hook' && (d.aiming || (!press.up && i.now-press.t >= .16))) {
      const {rx=0, ry=0} = i.pad ?? {};
      if (!d.aiming) { this.padReady = false; d.clear(); }
      if (Math.hypot(rx,ry)<STICK.off) this.padReady = true;
      const speed = this.padReady ? dt*1.35 : 0;
      if (!press.up) d.adjust(i.turnX+rx*speed,i.turnY+ry*speed,half,camera.aspect ?? 1);
      i.turnX = i.turnY = 0;
      return true;
    }
    if (this.f.state !== 'drive') d.resetAim();
    d.move(i.turnX, i.turnY*(this.settings.invert ? -1 : 1), i.now, this.available);
    // Crossing to another sector without centering is also a new input.
    // Holding still lets the blade finish on its natural return side.
    const {rx=0, ry=0} = i.pad ?? {};
    const radius = Math.hypot(rx,ry);
    if (radius < STICK.off) this.stickSide = null;
    if (radius > STICK.on) {
      const side = Math.abs(rx) > Math.abs(ry)*1.18 ? Math.sign(rx)
        : Math.abs(ry) > Math.abs(rx)*1.18 ? 2*Math.sign(ry) : this.stickSide;
      if (side && side !== this.stickSide) d.move(rx,ry,i.now,this.available);
      this.stickSide = side;
    }
    i.turnX = i.turnY = 0;
    return true;
  }
  can(line) { return this.f.named(line) === line || (line === 'bash' && this.f.has(line)); }
  lines() { return LINES.filter((l) => this.can(l)); }
  is(action) { return this.input.has(...(this.keys[action] ?? [])); }
  // ---- which line
  thrust(pitch) { const l = pitch < LOW ? 'low' : pitch > HIGH ? 'over' : 'thrust'; return this.can(l) ? l : ['thrust', 'over', 'low'].find((x) => this.can(x)) ?? null; }
  // the mouse says nothing: the main blow of this man, or the cut that comes out of where his blade lies
  main(pitch) { if (this.usual === 'thrust') return this.thrust(pitch); const n = this.f.cutting && this.f.attacking ? NEXT[this.f.line] : this.input.now - this.lastT < REST ? NEXT[this.last] : null; return n && this.can(n) ? n : this.can('cutR') ? 'cutR' : this.thrust(pitch); }
  cut(way, pitch) { const l = WAY[way]; return !way ? this.main(pitch) : this.can(l) ? l : this.thrust(pitch); }
  way(p, now) { // round the moment of the press
    const i = this.input, pad = i.pad, by = this.settings.cutBy ?? 'mouse', was = p.way;
    if (by === 'buttons') return directCut(p.k, i.keys.has('ShiftLeft') || i.keys.has('ShiftRight') || i.keys.has('PadLB'));
    if (p.swiped === undefined) { const w = i.swiped; p.swiped = w && Math.abs(p.t - w.t) < 0.1 ? w.way : null; i.swiped = null; } if (p.swiped) return p.swiped; if (now - p.t > 0.12 + 0.04) return was;
    if (p.k.startsWith('Pad') && by !== 'step') { if (Math.hypot(pad?.rx ?? 0, pad?.ry ?? 0) < STICK.on || p.t - i.tilt > STICK.fresh) return was; this.turned = now; return wayOf(pad.rx, pad.ry) ?? was; }
    if (by === 'step') return wayOf(clamp(i.has('KeyD') - i.has('KeyA') + (pad?.x ?? 0), -1, 1), clamp(i.has('KeyS') - i.has('KeyW') - (pad?.y ?? 0), -1, 1)) ?? was;
    return i.gesture.way(p.t, now, was);
  }
  // ---- every picture. o: the order to write, s: { alive, pitch, foe: [bearing x, y of the other man as sums in degrees, degrees beside the dot, top, foot], far, turned: [right, down] degrees that the view has turned since the last picture, without what only follows the other man }
  update(dt, o, s) {
    const i = this.input, f = this.f, now = i.now, g = i.gesture, cover = s.alive && this.is('cover'), edge = cover && !this.covered; if (s.foe) g.see(now, ...s.foe, ...this.trace); if (edge) this.coverT = i.fresh.find((p) => this.keys.cover.includes(p.k))?.t ?? now;
    o.guardLine = this.directional && s.alive ? this.direction.line : null;
    o.sprint = this.directional && s.alive && i.has('ShiftLeft','ShiftRight');
    if (this.drawn) { this.drawn = false; if (this.wait) { this.blow = this.wait; this.wait = null; this.blow.fixed = true; this.blow.line = f.asked ?? f.line; } } // what the fighter has done with the last order
    if (this.blow && (this.thrown || !f.attacking)) { const b = this.blow; this.blow = null; b.fate = this.thrown ? 'thrown' : this.feinted ? 'feint' : 'struck'; if (!this.thrown && i.holds(b) && s.alive) { if (!this.feinted) this.wait = Object.assign(b, { seen: 0, all: 0, told: false }); else if (Math.abs(this.coverT - b.t) <= TOGETHER) this.wait = Object.assign(b, { seen: 0, all: 0, behind: true, fixed: false }); if (this.wait === b) b.fate = null; } } // struck while his arm was back: a finger that still holds begins again. Both buttons at once, the left a little sooner: meant as one
    this.thrown = this.feinted = false;
    for (const p of i.fresh) {
      if (this.directional && p.k === 'Middle') {
        this.press({ ...p, a:'thrust', seen:0, all:0 });
        continue;
      }
      if (this.directional && this.keys.cut.includes(p.k)) {
        this.press({ ...p, a:'cut', selected:true, behind:cover, seen:0, all:0 });
        continue;
      }
      if (this.settings.cutBy === 'buttons' || this.directional) {
        const way = directCut(p.k, !this.directional && p.reverse, p.swipe);
        if (way) {
          if (p.k === 'Left') i.swiped = null;
          if (cover || this.can(WAY[way])) this.press({ ...p, a: 'cut', way, direct: true, behind: cover, seen: 0, all: 0, up: false, fate: null });
          continue;
        }
      }
      for (const a of ['cut', 'thrust', 'hook']) if (this.keys[a]?.includes(p.k)) this.press({ ...p, a, way: null, behind: a === 'cut' && cover, seen: 0, all: 0, up: false, fate: null });
    }
    if (!s.alive) { for (const p of [this.wait, this.blow]) if (p) p.fate = 'over'; this.wait = this.blow = null; }
    const w = this.wait, b = this.blow; for (const p of [w, b]) if (p) { p.up ||= !i.holds(p); this.choose(p, now, s, p === b); } o.cover = cover;
    if (edge && w && !w.up) w.behind = w.a === 'cut'; else if (edge && w && now - w.t > STALE) this.lose(w, 'shield'); else if (edge && w && w.a === 'cut') w.behind = true;
    if (b) { if (!w) f.queued = 0; /* or the end of this very press would ask for a second blow */ o.strike = !b.up; o.line = b.line; this.sent = o.strike; }
    else if (this.wait) { // a fighter sees a press only when it begins, so it is given again until he takes it
      const mine = f.attacking && f.line !== 'bash' ? 0 : 1; w.seen += dt * mine * (this.bound ? 0 : 1); w.all += dt; if (w.up && w.told && (w.seen > BUFFER || w.all > LONGEST)) this.lose(w, 'late');
      o.strike = !!this.wait && !this.sent && !edge; if (o.strike) w.told = true; this.sent = o.strike; o.line = w.line; if (f.caught && o.strike && w.up) { w.fate = 'net'; this.wait = null; }
    } else { o.strike = this.sent = false; if (!f.attacking) o.line = null; }
    this.tap('dash', 'dash', o, s, dt); if (f.nets) this.tap('net', 'net', o, s, dt); else this.tap('shove', 'bash', o, s, dt); this.covered = cover; this.anchor(dt, now, s); i.fresh.length = 0;
  }
  press(p) {
    const b = this.blow; if (b && !b.up && this.input.holds(b) && b.k !== p.k) { if (p.a !== b.a || (p.direct && p.way !== b.way)) { b.a = p.a; b.selected = p.selected; b.direct = p.direct; b.way = p.way; b.fixed = false; b.t = p.t; b.since = p.t; if (p.a !== 'cut') b.behind = false; } p.fate = 'changed'; return; } // while one finger holds the arm back another one changes the blow
    if (this.wait) { const l = this.view.lost; this.wait.fate = 'newer'; this.view.lost = { n: (l?.n ?? 0) + 1, action: this.wait.a, why: 'newer' }; } this.wait = p; // the last press counts: he changed his mind before the first one had its turn
  }
  choose(p, now, s, drawn) {
    if (p.a === 'hook') { p.line = this.can('hook') ? 'hook' : this.main(s.pitch); return; } if (p.a === 'thrust' || p.behind) { if (!p.fixed) p.line = this.thrust(s.pitch); if (drawn) p.fixed = true; return; }
    if (p.selected) {
      if (!p.line || (!p.up && !this.bound)) p.line = this.direction.line;
      return;
    }
    if (p.direct) { p.line = WAY[p.way]; return; }
    const was = p.way; p.way = this.way(p, now); if (p.way === was && !p.up && now - p.t > 0.16 && (this.settings.cutBy ?? 'mouse') === 'mouse') { p.since ??= p.t + 0.12; const k = this.input.pad && p.k.startsWith('Pad') ? this.restick(p, now) : this.input.gesture.change(now, p.since, p.way); if (k && k !== p.way && now - p.since > 0.22) { p.way = k; p.since = p.changedT = now; } }
    if (!p.fixed || p.way !== was) { const l = this.cut(p.way, s.pitch); if (l) p.line = l; } if (drawn) p.fixed = true;
  }
  restick(p, now) { const { pad, tilt } = this.input; return tilt > p.since && Math.hypot(pad.rx, pad.ry) > STICK.on ? ((this.turned = now), wayOf(pad.rx, pad.ry)) : p.way; }
  lose(p, why) { p.fate = why; if (this.wait === p) this.wait = null; this.f.queued = 0; this.view.lost = { n: (this.view.lost?.n ?? 0) + 1, action: p.a, why }; this.onLost?.(p.a, why); }
  get bound() { const f = this.f; return f.state === 'drive' || f.state === 'back' || f.busy > 0; } // his body has something else to do
  // dash, shove and net begin with a press too, and wait their turn in the same way
  tap(action, key, o, s, dt) {
    const Q = (this.other[key] ??= { p: null, on: false, taken: false }), i = this.input, keys = this.keys[action] ?? []; if (!s.alive) { Q.p = null; o[key] = Q.on = false; return; } for (const p of i.fresh) if (keys.includes(p.k) && !((this.settings.cutBy === 'buttons' || this.directional) && /^(ShiftLeft|ShiftRight|Middle)$/.test(p.k))) { Q.p = { ...p, a: action, seen: 0, all: 0 }; Q.taken = false; Q.on = false; }
    const p = Q.p; if (!p) { o[key] = Q.on = false; return; } const down = i.holds(p); if (Q.taken) { o[key] = down; if (!down) { Q.p = null; Q.taken = false; Q.on = false; } return; }
    p.seen += dt * (this.bound || (key === 'dash' && this.f.dashWait > 0) ? 0 : 1); p.all += dt; if (p.told && (p.seen > BUFFER || p.all > LONGEST)) { const b = this.f.breath; Q.p = null; o[key] = Q.on = false; this.view.lost = { n: (this.view.lost?.n ?? 0) + 1, action, why: b < 10 ? 'breath' : 'late' }; this.onLost?.(action, this.view.lost.why); return; }
    Q.on = !Q.on; if (Q.on) p.told = true; o[key] = Q.on;
  }
  // every event of his own fighter
  heard(kind, d = {}) {
    const take = (k) => { const q = this.other[k]; if (q?.p) q.taken = true; }; if (kind === 'draw') { this.drawn = true; if (this.f.spent && this.input.now - this.pantT > 2) { this.pantT = this.input.now; this.view.lost = { n: (this.view.lost?.n ?? 0) + 1, action: this.wait?.a ?? 'cut', why: 'breath' }; this.onLost?.(this.view.lost.action, 'breath'); } } // the blow goes, but slow and weak, and he is told why
    else if (kind === 'feint') this.feinted = true; else if (kind === 'dash') take('dash'); else if (/swing|haul|home/.test(kind)) take('net'); else if (kind === 'tear') for (const k of ['dash', 'bash', 'net']) take(k);
    else if (kind === 'drive') {
      if (d.line === 'bash') return take('bash');
      if (this.directional && NEXT[d.line]) {
        this.direction.follow(d.line, this.available);
        // A second tap can arrive during the draw, before follow changes
        // sides. Carry that tap with the blade unless another line was chosen.
        const w = this.wait;
        if (w?.selected && !w.behind && w.line === d.line) w.line = this.direction.line;
      }
      this.thrown = true; this.last = d.line; this.lastT = this.input.now;
    }
  }
  // The flick that chooses the way of the blade also turns the view. The blow still goes to the place he looked at before it: led is how far the aim stays behind the look, degrees to the right and down.
  anchor(dt, now, s) {
    const p = this.blow ?? this.wait, g = this.input.gesture, L = this.led, flick = p && p.a === 'cut' && p.way && !p.k.startsWith('Pad') && !p.swiped && (this.settings.cutBy ?? 'mouse') === 'mouse' && s.foe, from = flick ? (p.changedT ?? p.t) : 0;
    if (flick && (this.leads !== p || this.leadT !== from)) { this.leads = p; this.leadT = from; const a = g.at(from - 0.12); this.was = a ? (p.changedT ? [a[3], a[4], a[5]] : [a[3] - a[6], a[4] - a[7], a[5] - a[7]]) : null; this.leading = !!a; }
    if (flick && this.leading) {
      const [, , x, top, foot] = s.foe, w = Math.atan(WIDTH / Math.max(0.5, s.far)) * DEG, a = this.was[0], beside = Math.abs(a) < w ? a : a * x < 0 ? 0 : Math.abs(a) < Math.abs(x) ? a : x; // how far the man stood beside the dot. A flick that starts on him leaves the aim where it was; one that starts beside him takes it as near to him as it came
      const size = foot - top, h0 = -this.was[1] / (this.was[2] - this.was[1]), h1 = -top / size, on = (h) => h > 0 && h < 1, h = on(h0) ? h0 : on(h1) ? h1 : h0 < 0 && h1 > 1 ? 0.3 : h0 > 1 && h1 < 0 ? 0.6 : h1; // how far down his body the dot was, 0 the crown, 1 the feet
      L[0] = x - beside; L[1] = top + h * size; const v = g.sum(now - 0.05, now); if (now - from > TAIL || (now - from > 0.12 && Math.hypot(v[0], v[1]) / 0.05 < STILL)) this.leading = false; this.trace[0] = L[0]; this.trace[1] = L[1]; return;
    }
    for (let i = 0, k = Math.exp(-dt); i < 2; i++) { const M = this.trace; M[i] *= k; if (s.turned[i] * M[i] > 0) M[i] = Math.sign(M[i]) * Math.max(0, Math.abs(M[i]) - Math.abs(s.turned[i])); } // what is left of the last flick is remembered longer: the stroke back out of it is a blow too, and not a correction of the aim
    for (let i = 0; i < 2; i++) if (s.turned[i] * L[i] > 0) L[i] = Math.sign(L[i]) * Math.max(0, Math.abs(L[i]) - Math.abs(s.turned[i])); // a look that comes back to that place takes it up again, and the aim stands still meanwhile
    if (p && this.leads === p) return; if (this.f.state === 'drive') return; this.leads = null; const k = Math.exp(-dt * BACK); L[0] *= k; L[1] *= k;
  }
  // how much of the turning of the right stick is left: while it chooses the way of the blade it does not swing the view about
  get stick() { return this.input.now - this.turned < 0.3 && Math.hypot(this.input.pad?.rx ?? 0, this.input.pad?.ry ?? 0) > STICK.off ? ((this.turned = Math.max(this.turned, this.input.now - 0.1)), STICK.turn) : 1; }
  // ---- for the screen
  show(s) {
    const f = this.f, V = this.view, a = f.attacking, st = f.state; V.state = a ? st : f.cover > 0.5 && st === 'free' ? 'cover' : st === 'cast' ? 'drive' : st === 'haul' || st === 'back' ? 'back' : 'free'; V.line = a || st === 'back' ? f.line : null; V.from = V.line ? FROM[V.line] ?? 'front' : null; V.charge = st === 'hold' || st === 'drive' ? f.charge : 0; V.flow = f.flow ?? 0; V.window = f.window ?? 0;
    const p = this.wait ?? { t: this.input.now, k: this.input.pad ? 'PadRT' : 'Left', way: null }, behind = this.covered, l = p.line ?? (behind ? this.thrust(s.pitch) : this.directional ? this.direction.line : this.cut((this.guess = this.wait || this.way({ ...p, way: null }, this.input.now)), s.pitch)); V.directional = this.directional;
    V.locked = V.directional && this.direction.locked;
    V.precision = V.locked && this.direction.aiming;
    V.offsetX = V.precision ? 50*this.direction.u/this.half : 0;
    V.offsetY = V.precision ? -50*this.direction.v/this.half : 0;
    V.riposte = f.riposte > 0;
    V.next.line = l;
    V.next.from = FROM[V.next.line] ?? 'front'; V.reach = s.far < f.reach(V.next.line ?? undefined) + 0.12; return V;
  }
}
