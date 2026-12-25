// What is on screen during the bout. Almost nothing: a point to aim by with the sign of the coming blow, voices, now and then a short line, and the edges of the sight: helmet, breath, wounds.
// The panels (menu, pause, end) are screens of src/ui; this file only hands them on. Look and rules: docs/UI.md. No three.js here.
// update() runs in every picture: it writes to the page only when a value has changed, reads no layout and makes no strings before that.
import { el, adopt, clear, calm, game } from '../ui/kit.js';
import '../ui/fonts.js'; // the typeface, also where only this file is loaded (tools/fight/stage.html)
export { SETTINGS } from '../ui/kit.js';
import { CONTROLS } from './controls.js';
import { sign, WAY, CUT, STAB } from './sign.js';
import { sunDirection } from '../sun.js';
export { sign, signPicture } from './sign.js'; // take them from sign.js in src/ui: this file imports those screens
import { pauseScreen, overScreen } from '../ui/verdict.js';
import { MEN, LEVELS, chooseScreen } from '../ui/choose.js';
export { MEN, LEVELS };

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---- small noise for the edges and the metal, 0..1
const GRID = (() => { const g = new Float32Array(4096); let r = 7; for (let i = 0; i < 4096; i++) g[i] = (r = (r * 16807) % 2147483647) / 2147483647; return g; })();
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p, q) => GRID[((q & 63) << 6) | (p & 63)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
const cloud = (x, y) => noise(x, y) * 0.52 + noise(x * 2.1 + 9, y * 2.1 + 4) * 0.27 + noise(x * 4.3 + 21, y * 4.3 + 17) * 0.14 + noise(x * 9.1 + 33, y * 9.1 + 5) * 0.07;
// A picture is a generator that rests after each row, so that it can be painted between two pictures of the game.
function* paint(w, h, f) { const c = el('canvas', { width: w, height: h }), g = c.getContext('2d'), I = g.createImageData(w, h), D = I.data, P = [0, 0, 0, 0]; for (let j = 0, o = 0; j < h; j++) { for (let i = 0; i < w; i++, o += 4) { P[3] = 0; f(((i + 0.5) / w) * 2 - 1, 1 - ((j + 0.5) / h) * 2, P); if (P[3] <= 0) continue; const n = (GRID[(i * 31 + j * 57) & 4095] - 0.5) / 255; D[o] = P[0]; D[o + 1] = P[1]; D[o + 2] = P[2]; D[o + 3] = (P[3] + n) * 255; } yield; } g.putImageData(I, 0, 0); return c; }
const EDGE = {
  veil: () => paint(320, 180, (x, y, P) => { const r = Math.hypot(x * 0.98, y * 1.04) + (cloud(x * 2.2 + 5, y * 1.6 + 5) - 0.5) * 0.3; P[0] = 7; P[1] = 5; P[2] = 4; P[3] = 0.97 * smooth(0.46, 1.14, r); }), // the dark that comes in with want of breath
  wound: () => paint(200, 450, (x, y, P) => { // from his left; mirrored for the right. x: -1 at the edge of the view. The picture is 24 % of the view wide, the blood stays in the outer half of it
    const u = (x + 1) / 2, deep = 0.4 + 0.2 * y * y + (noise(3.3, y * 2.1 + 20) - 0.5) * 0.16 + (noise(x * 1.5 + 9, y * 13 + 3) - 0.5) * 0.045, a = smooth(deep, deep * 0.08, u); P[0] = 76 - 42 * a; P[1] = 8 - 4 * a; P[2] = 6 - 3 * a; P[3] = 0.95 * a ** 1.15; }), // nearly black at the edge; no blots
};

// ---- the edge of the helmet, seen from inside: bronze, out of focus because it is so near. Shapes S, as in src/fight/view.js, worked out from the finds and not measured.
// The sand throws its light up: the metal over his eyes takes it, the cheeks take less. Order from the hole outwards: the worn lip, the thickness of the sheet, the hammered inside that falls off into the dark.
const metal = (kind) => (/murmillo|thraex|provocator|hoplomachus/.test(kind) ? 'grille' : kind === 'secutor' ? 'holes' : null);
function sheet(kind, wide) { // the metal at a place of the view: writes colour and cover into P
  // The HUD is inset by -3% for head sway. Let the brow clear that
  // margin, keeping the binocular field open below it.
  const [height,curve,temple] = ({
    murmillo:[.899,.070,.972], thraex:[.89,.093,.968],
    hoplomachus:[.908,.085,.977], provocator:[.918,.051,.962]
  })[kind] ?? [0,0,0];
  const grille = metal(kind) === 'grille', join = (a, b, k) => { const t = clamp(0.5 + (0.5 * (a - b)) / k); return b + (a - b) * t + k * t * (1 - t); };
  return (X, y, P) => {
    const x = X * wide, ax = Math.abs(x), wave = (noise(x * 1.7 + 11, y * 1.7 + 3) - 0.5) * 0.024 + (noise(x * 5.3 + 2, y * 5.3 + 44) - 0.5) * 0.009; let d, up; // x to the right, y up, half the height is 1. d: how far inside the metal. up: how much it faces the sand
    if (grille) { const brim = height - curve * X * X, cheek = wide * (temple - .032 * smooth(.28,-.85,y)); d = join(y - brim, ax - cheek, 0.2) + wave * 0.6;  up = smooth(-0.12, 0.14, y - brim); }
    else { d = Math.hypot(Math.max(0, ax - Math.max(0.42, wide - 0.79)), y + 0.02) - .959 + wave * 1.6; /* he may turn his eyes behind them: only the corners stay dark */ up = clamp(0.5 + 0.6 * y); } // his two holes: each eye has its own, together they make one lying oval
    const s = grille ? 1 : 1.7, a = smooth(-0.02 * s, 0.014 * s, d), v = grille ? 0.1 * smooth(-0.16, 0, d) : 0.6 * smooth(-0.3, 0.03, d) ** 1.5, all = a + (1 - a) * v; if (all <= 0) return; const k = a / all; // v: the shade beside the edge
    const dent = cloud(x * 5 + 7, y * 5 + 31), worn = smooth(0.36, 0.66, noise(x * 1.25 + 50, y * 1.25 + 12) * 0.65 + noise(x * 5.2 + 8, y * 5.2 + 61) * 0.35), sun = 0.62 + 0.38 * smooth(1.2, -1.2, x + noise(x * 0.9, 7) * 0.8); // worn: the lip takes the light in a few places only; sun: more of it on one side
    const lip = Math.exp(-(((d - 0.008 * s) / ((0.0045 + 0.0055 * worn) * s)) ** 2)) * (0.13 + 0.87 * worn), sheet = Math.exp(-(((d - 0.034 * s) / (0.014 * s)) ** 2)), inside = Math.exp(-Math.max(0, d) / 0.16) * (0.3 + 1.1 * dent) * (0.55 + 0.45 * worn);
    // Diffuse reflections from the pierced brow, not a sharp grid in the eye.
    const facet = grille ? .83 + .17*Math.cos(37*x + wave*32) : 1;
    const bead = Math.exp(-(((d/s-.052)/.012)**2));
    const burnish = (lip*(.29+.69*up) + bead*(.08+.22*worn))*facet;
    const l = (burnish + inside*(.13+.42*up)*(1-.74*sheet))*sun;
    const hot = l*l, oxide = 1-.27*smooth(.28,.65,dent);
    P[0]=(12+178*l*oxide+62*hot)*k;
    P[1]=(9+129*l+64*hot)*k;
    P[2]=(6+74*l+58*hot)*k;
    P[3]=all;
  };
}
const SUN = (() => { const [x, , z] = sunDirection(), l = Math.hypot(x, z); return [x / l, z / l]; })();
const helmet = (kind, w = 960, h = 540) => paint(w, h, sheet(kind, w / h));
// The sun that falls in from before him lies on the inside of the far cheek. Painted for his right; the left is the same picture mirrored. How strong each is follows from the way he looks
const glow = (kind, w = 640, h = 360) => { const f = sheet(kind, w / h), g = metal(kind) === 'grille'; return paint(w, h, (x, y, P) => { const side = smooth(g ? 0.05 : -0.1, 0.95, x + (noise(x * 3 + 70, y * 3 + 8) - 0.5) * 0.3); if (side <= 0) return; f(x, y, P); const l = clamp((P[0] * P[3] - 16) / 120); P[0] = 255; P[1] = 206; P[2] = 138; P[3] = side * Math.min(0.8, l * 1.5) * P[3]; }); };
// Blood on the metal itself: wet along the lip in a few places, with thin runs that end in a small bead. As much out of focus as the metal. Shown with his wounds
function* drops(kind, w = 960, h = 540) {
  const c = el('canvas', { width: w, height: h }), g = c.getContext('2d'), f = sheet(kind, w / h), P = [0, 0, 0, 0], cover = (x, y) => { P[3] = 0; f((x / w) * 2 - 1, 1 - (y / h) * 2, P); return P[3]; }; let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, dab = (x, y, a, b, k) => { g.fillStyle = `rgb(${48 + rnd() * 12 | 0} 6 4/${k})`; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const lip = []; for (let x = 4; x < w - 4; x += 2) { let y = 0; while (y < h / 2 && cover(x, y) > 0.8) y++; lip.push(y > 2 && y < h / 2 ? y : 0); if (!(x % 32)) yield; } const at = (x) => lip[clamp(Math.round((x - 4) / 2), 0, lip.length - 1)];
  for (const [from, to, much] of [[0.03, 0.17, 1], [0.25, 0.33, 0.6], [0.66, 0.72, 0.5], [0.83, 0.98, 0.9]]) { // where it has gathered
    for (let x = from * w; x < to * w; x += 0.7) { const y = at(x), u = (x / w - from) / (to - from), k = much * Math.sin(Math.PI * u) ** 0.5 * smooth(0.25, 0.7, noise(x * 0.06, 3) * 0.6 + noise(x * 0.21, 9) * 0.4); if (y && k > 0.02) dab(x, y - 1 - 3 * k * rnd(), 1.1, 0.8 + 3.2 * k, 0.5 * k); } yield;
    for (let n = Math.round(much * 4); n > 0; n--) { const x = w * (from + (to - from) * (0.1 + 0.8 * rnd())), y = at(x), R = 0.75 + 0.95 * rnd() ** 2, up = Math.min(y, 6 + 22 * rnd()); if (!y) continue; for (let q = 0; q < up; q += 0.6) dab(x + Math.sin(q * 0.2 + n) * 0.5, y - q, 0.55, 0.7, 0.5 * (1 - q / up)); dab(x, y + R * 0.6, R, R * 1.35, 0.95); } yield;
  } return c;
}

// ---- painted before the bout: in the idle moments of the choosing, a few rows at a time. Kept for the whole visit.
const DONE = {}, WAIT = []; let hurry = false, going = false;
const WORK = { veil: EDGE.veil, wound: EDGE.wound }; for (const k of ['murmillo', 'thraex', 'secutor', 'provocator', 'hoplomachus']) { WORK[`rim ${k}`] = () => helmet(k); WORK[`drops ${k}`] = () => drops(k); WORK[`glow ${k}`] = () => glow(k); }
const rest = () => { if (!hurry && window.requestIdleCallback) requestIdleCallback(work, { timeout: 150 }); else setTimeout(work, 0); };
function work(idle) { const end = performance.now() + (hurry ? 5 : clamp(idle?.timeRemaining?.() ?? 4, 3, 8)); while (WAIT.length && performance.now() < end) { const j = WAIT[0], r = (j.run ??= WORK[j.name]()).next(); if (r.done) { WAIT.splice(WAIT.indexOf(j), 1); DONE[j.name] = r.value; j.tell(r.value); } } if (WAIT.length) rest(); else going = hurry = false; }
const need = (name) => { if (DONE[name]) return DONE[name]; let j = WAIT.find((x) => x.name === name); if (!j) { j = { name }; j.ready = new Promise((t) => { j.tell = t; }); WAIT.push(j); } return j.ready; };
// Paints and keeps the pictures of the edges for this man. Costs at most 8 ms at a time; the promise is kept when all are there. The menu calls it for all four; call it again for the man just chosen and he comes first
export function prepare(kind) {
  const l = ['wound', 'veil', ...(metal(kind) ? [`rim ${kind}`, `glow ${kind}`, `drops ${kind}`] : [])], all = Promise.all(l.map(need)); WAIT.sort((a, b) => l.includes(b.name) - l.includes(a.name)); if (WAIT.length && !going) { going = true; rest(); } return all;
}

// ---- the mark at the aim. Drawn for a blow from the right, 100 units are 10rem; the others are the same thing turned.
const STEPS = 12, REST = 4, S = (tag, a = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
const SIGN = Object.fromEntries(['cutR', 'cutL', 'cutD', 'cutU', 'thrust', 'over', 'low'].map((l) => [l, { ...sign(l), blades: Array.from({ length: STEPS + 1 }, (_, i) => sign(l, i / STEPS).blade) }])); SIGN.cut = SIGN.cutR; // made once: no strings in the bout. Every other line (shove, net) has only the point

// The answers to a blow: [what moves, how, milliseconds]. All stand in full in their first picture and only go away from there.
const PLAY = {
  cut: ['cut', [{ opacity: 1, transform: 'scale(1,1.7)' }, { opacity: 1, transform: 'translate(-6px,2px) scale(1.04,1)', offset: 0.4 }, { opacity: 0, transform: 'translate(-22px,7px) scale(.96,.2)' }], 260],
  stab: ['stab', [{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: 0.4 }, { opacity: 0, transform: 'scale(.3)' }], 260],
  met: ['core', [{ opacity: 1, transform: 'scale(1.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.4 }, { opacity: 0, transform: 'scale(.5)' }], 260],
  stop: ['stop', [{ opacity: 1, transform: 'scale(.94)' }, { opacity: 1, transform: 'scale(1.08)', offset: 0.3 }, { opacity: 0, transform: 'scale(1)' }], 260],
  spring: ['thrown', [{ opacity: 1, transform: 'translate(8px,-3px)' }, { opacity: 0.9, transform: 'translate(22px,-8px)', offset: 0.4 }, { opacity: 0, transform: 'translate(28px,-10px)' }], 220],
  back: ['thrown', [{ opacity: 1, transform: 'scale(1.1)' }, { opacity: 0.9, transform: 'scale(1.35)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.45)' }], 220],
  aside: ['thrown', [{ opacity: 1, transform: 'translate(8px,-3px)' }, { opacity: 1, transform: 'translate(16px,-26px) rotate(-38deg)', offset: 0.5 }, { opacity: 0, transform: 'translate(20px,-40px) rotate(-58deg)' }], 280],
  jar: ['guard', [{ transform: 'scale(.78)' }, { transform: 'scale(1)' }], 200], open: ['guard', [{ transform: 'scale(1.55)', strokeWidth: '9' }, { transform: 'scale(1)', strokeWidth: '4.4' }], 300],
};

// ---- teaching. do: the action in controls.js, tell(hud): the words before and after the key. Shown until he has done it twice. now: may push away another prompt
const TAUGHT = 'colosseum taught', ENOUGH = 2, SHOW = 6, AGAIN = 14; // times; seconds a prompt stays; seconds before the same one may come back
const wayOf = (h) => (h.hand === 'touch' ? 'the way you swipe' : h.set.cutBy === 'directional' ? (h.hand === 'pad' ? 'from the side you select with the right stick' : 'from the side you select with the mouse. Tab toggles lock') : h.set.cutBy === 'buttons' ? (h.hand === 'pad' ? 'from the right. LB reverses, B hacks' : 'from the right. Shift reverses, R hacks') : h.hand === 'pad' ? 'the way of the right stick' : h.set.cutBy === 'step' || h.hand === 'keys' ? 'the way you step' : 'the way your mouse goes');
const TEACH = {
  net: { do: () => 'dash', now: true, tell: () => ['Tap', 'repeatedly to escape'] },
  haul: { do: () => 'net', now: true, tell: () => ['Press', 'to retrieve the net'] },
  cover: { do: (h) => (h.net ? 'ward' : 'cover'), now: true, tell: (h) => ['Hold', h.net ? 'to block with the trident' : 'to keep your shield up'] },
  back: { do: () => 'dash', tell: () => ['You are out of breath.', 'to dodge back'] },
  high: { do: () => 'thrust', tell: () => ['', 'to thrust above or below the shield'] },
  gather: { do: () => 'gather', tell: () => ['Hold', 'and release for a heavy attack'] },
  strike: { do: () => 'cut', tell: (h) => (!h.ways ? ['Hold', ', then let go to strike'] : ['', `strikes. ${h.net ? 'The prongs go' : 'The blade goes'} ${wayOf(h)}`]) },
  cast: { do: () => 'net', tell: () => ['Hold', ', then let go to throw the net'] },
  move: { do: () => 'move', tell: (h) => ['', h.net ? 'to move. Keep your distance' : 'to move. Step in to strike'] },
};
const MOUSE = { Left: 'Left button', Right: 'Right button', Middle: 'Wheel button', Side: 'Side button', WheelUp: 'Wheel up', WheelDown: 'Wheel down' }, KEY = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc' };
export function keyName(action, hand) { const c = CONTROLS.find((x) => x.action === action); if (!c) return ''; if (hand === 'touch') return c.touch; if (hand === 'pad') return c.pad[0].toUpperCase() + c.pad.slice(1); if (action === 'move') return 'W A S D'; const k = (hand === 'keys' && c.keys.find((x) => !MOUSE[x])) || c.keys[0] || ''; return MOUSE[k] ?? KEY[k] ?? k.replace(/^Key|^Digit/, ''); }

// ---- the kinds of a line: say(text, { kind, mine }). They are the names of the events of bout.js, so play.js can hand its own `kind` on. mine: it happened to the player himself.
//   voices, large, at the top:  enter word ready begin resume warn stop foul appeal hush clamour box verdict order blow spared end palm; any name not listed here is a voice too
//     of these the referee's own words, marked with his name:  ready begin resume warn stop
//   what a blow did, low, only when he wants a line for every blow:  wound armour block parry shove miss feint hook
//   low, always:  netted astray untangled home (the net), breath (out of breath; only when the edges do not show it), yield (he holds the key to give in)
//   begin also starts the teaching; netted with mine, astray with mine and untangled without mine ask for the prompt that helps
// Without a kind the words themselves are looked at, as before.
const HIS = /^(ready|begin|resume|warn|stop)$/, BLOW = /^(wound|armour|block|parry|shove|miss|feint|hook)$/, LOW = /^(netted|astray|untangled|home|breath|yield)$/, TOLD = /referee|staff|^(He|You|Both|The) /i; // TOLD: about him, not by him
const guess = (t, quiet, small) => (/^Begin/.test(t) ? 'begin' : /^(Go on|Fight on)/.test(t) ? 'resume' : /^Stand\. /.test(t) ? 'ready' : /^Away from the wall/.test(t) ? 'stop' : /^Hold .*to surrender/.test(t) ? 'yield' : /^Out of breath/.test(t) ? 'breath' : /^Trapped!/.test(t) ? 'netted' : /retrieve (it|the net)\.$/.test(t) ? 'astray' : small || /^You (are )?hit\b/.test(t) ? 'wound' : quiet ? 'home' : 'word');
const KEYS_IN_TEXT = /(\.) (Space|F) [^.]*$/;

export class Hud {
  constructor(settings, act) { // act: { begin(kind, level), resume, leave, again, next, change(settings) }
    this.set = settings; this.act = act; const box = (c, ...k) => el('div', { className: c }, ...k);
    this.veil = box('fight-veil'); this.woundL = box('fight-wound'); this.woundR = box('fight-wound right'); this.metal = box('fight-metal'); this.drops = box('fight-drops'); this.glowL = box('fight-glow left'); this.glowR = box('fight-glow'); this.rim = box('fight-rim', this.metal, this.glowL, this.glowR, this.drops);
    this.edge = S('path', { class: 'edge', d: SIGN.cutR.blades[0] }); this.spare = S('path', { class: 'spare', d: SIGN.cutR.blades[STEPS] }); this.way = S('path', { class: 'way', d: WAY }); this.second = S('path', { class: 'second', d: 'M92 -38C74 -57 38 -44 12 -17' }); this.turned = S('g', {}, this.way, this.spare, this.edge, this.second); this.sign = S('g', { class: 'sign' }, this.turned); this.ring = S('circle', { class: 'ring', r: 8.5 }); this.guard = S('path', { class: 'guard', d: 'M-24 -22Q-36 0 -24 22M24 -22Q36 0 24 22' }); this.point = S('circle', { class: 'point', r: 3.4 });
    this.cut = S('path', { class: 'answer', d: CUT }); this.stab = S('path', { class: 'answer', d: STAB }); this.stop = S('circle', { class: 'answer stop', r: 17 }); this.core = S('circle', { class: 'answer', r: 8 }); this.thrown = S('path', { class: 'answer', d: SIGN.cutR.blades[5] }); this.fate = S('g', {}, this.thrown, this.cut); // what became of his blow
    this.sectors = ['cutR','cutU','cutL','cutD'].map((line,i) =>
      S('path', { class:'sector', transform:'rotate('+90*i+')', d:'M39 -10 L52 0 L39 10 L43 0 Z' }));
    this.dial = S('g', {class:'directions', opacity:0}, ...this.sectors);
    this.power = S('circle',{class:'power',r:15,pathLength:100,transform:'rotate(-90)'});
    this.svg = S('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }, this.dial, this.sign, this.fate, this.stab, this.stop, this.core, this.guard, this.power, this.ring, this.point); this.dot = box('fight-dot', this.svg);
    let gone = false; Object.defineProperty(this.dot, 'hidden', { get: () => gone, set: (v) => { if (gone === !!v) return; gone = !!v; this.dot.classList.toggle('gone', gone); } }); // set in every picture: must cost nothing, and must not wake the watcher of `hidden` in kit.js
    const pair = (c, tag) => [0, 1].map(() => el(tag, { className: c })); this.voices = pair('fight-line', 'p'); this.notes = pair('fight-note', 'p'); this.line = this.voices[0]; this.note = this.notes[0]; this.tip = el('p', { className: 'fight-tip', role: 'status', 'aria-atomic': 'true' });
    const meter = (name, label) => {
      const fill = box('fill'), trail = box('trail');
      const row = el('div', {className:name, role:'meter', 'aria-label':label, 'aria-valuemin':0, 'aria-valuemax':100},
        el('span',{},label), box('track',trail,fill));
      return {row, fill, trail};
    };
    this.health = meter('health','Health');
    this.stamina = meter('stamina','Stamina');
    this.injuries = box('injuries');
    this.vitals = box('vitals',this.health.row,this.stamina.row,this.injuries);
    this.vitals.hidden = true;
    this.root = el('div', { id: 'fight-hud', hidden: true }, this.veil, this.woundL, this.woundR, this.rim, this.dot, this.vitals, el('div', { className: 'fight-words', role: 'status' }, ...this.voices, ...this.notes, this.spoken = el('p', { className: 'fight-spoken' })), this.tip); document.body.append(this.root);
    this.left = this.noteLeft = this.helpLeft = 0; this.shown = {}; this.plays = {}; this.flash = [0, 0]; this.share = [0, 0]; this.hand = 'mouse'; this.net = false; this.ways = false; this.reset();
    try { const t = JSON.parse(localStorage.getItem(TAUGHT) ?? '{}'); this.taught = t && typeof t === 'object' ? t : {}; } catch { this.taught = {}; } addEventListener('ui-pref', () => this.apply()); adopt(settings, act.change);
  }
  reset() { this.vitals.hidden = true; this.trail = null; this.hp = this.delay = 0; this.subtitle(null); this.saidKind = null; this.flash[0] = this.flash[1] = this.share[0] = this.share[1] = 0; this.was = 'free'; this.fading = 0; this.time = 0; this.due = null; this.dueLeft = 0; this.prompt = null; this.next = {}; this.held = {}; this.begun = false; this.near = 0; this.full = false; this.quick = this.hides = this.gathered = 0; this.count = this.seen = null; this.since = 0; this.answered = false; this.told = 0; this.unanswer(); }

  // ---- during the bout
  open(kind) { // the pictures of the edges come from prepare(). If somebody opens without it they are painted now, in slices, and appear a moment later: this never blocks
    clearTimeout(this.away); this.done = false; this.root.classList.remove('over', 'dark'); if (this.kind !== kind) { this.kind = kind; for (const e of [this.metal, this.drops, this.glowL, this.glowR]) e.replaceChildren(); } if (!this.dress()) { prepare(kind).then(() => this.dress()); hurry = true; }
    this.root.classList.toggle('holes', kind === 'secutor'); this.root.hidden = false; this.say(''); this.unprompt(); this.netting = null; this.tip.classList.remove('on', 'net'); this.onward = false; this.reset(); this.apply(); this.sign.classList.remove('go', 'full'); this.mark(0, null);
  }
  dress() { // hangs up what is painted; true when nothing is missing
    const k = this.kind, put = (box, c) => { if (c && box.firstChild !== c) box.replaceChildren(c); return !!c; }, W = DONE.wound; if (W && !this.other) { this.other = el('canvas', { width: W.width, height: W.height }); this.other.getContext('2d').drawImage(W, 0, 0); }
    const G = DONE[`glow ${k}`]; if (G && !this.glowL.firstChild) { const c = el('canvas', { width: G.width, height: G.height }); c.getContext('2d').drawImage(G, 0, 0); this.glowL.append(c); }
    const edges = [put(this.veil, DONE.veil), put(this.woundL, W), put(this.woundR, this.other)]; return edges.every(Boolean) && (!metal(k) || [put(this.metal, DONE[`rim ${k}`]), put(this.glowR, G), put(this.drops, DONE[`drops ${k}`])].every(Boolean));
  }
  close() { this.unlisten(); clearTimeout(this.away); this.root.hidden = true; clear(); }
  apply() { const h = this.set.helmet; this.still = calm(); this.root.classList.toggle('still', this.still); this.rim.style.opacity = Math.min(1, h / 0.6); this.rim.style.setProperty('--grow', 1.3 - 0.3 * Math.min(1, h / 0.7)); }
  // One text at a time. A voice pushes everything else away; a prompt waits for it; the line for a blow gives way to both. kind, mine: see the list above. quiet, small: the old way to say it is only about a blow. who: the speaker, when he is not to be guessed
  say(text, { kind = null, mine = false, hold = 1.8, quiet = false, small = false, who = null } = {}) {
    if (!text) { this.hush(); return; } const given = !!kind; kind ??= guess(text, quiet, small); const low = quiet || LOW.test(kind) || BLOW.test(kind);
    if (kind === 'begin') this.begun = true; else if (kind === 'netted') { if ((given ? mine : true) && this.lessons !== false) return; } else if (this.net && (kind === 'astray' ? !given || mine : kind === 'untangled' && given && !mine) && this.ask('haul', 5)) return; // the prompt says it better, and one text at a time
    if (!low && this.speaks?.replaces === kind && this.time - this.spokenAt < 0.5) return; // the same event, already at the foot of the display
    if (low && this.netting) return; // the way out of the net stands there
    if (low) {
      if (BLOW.test(kind) && !this.set.words) return; if (kind === 'breath' && this.set.signs && !this.set.words) return; if (this.noteLeft > 0 && this.note.said === text) { this.noteLeft = hold; return; }
      if (kind !== 'yield' && (this.left > 0 || this.prompt)) return; if (kind === 'yield') { this.hush(); this.unprompt(); } text = text.replace(KEYS_IN_TEXT, '$1').replace(/\.$/, '');
    } else { if (this.left > 0 && this.line.said === text) { this.left = hold; return; } if (this.noteLeft > 0) { this.note.classList.remove('on'); this.noteLeft = 0; } if (this.prompt) { const p = this.prompt; this.unprompt(); this.next[p] = this.time; if (TEACH[p].now) this.ask(p, 3); } if (!who && HIS.test(kind) && !TOLD.test(text)) who = 'Referee'; }
    const now = low ? this.note : this.line, list = low ? this.notes : this.voices, p = list[now === list[0] ? 1 : 0]; now.classList.remove('on'); p.said = text; p.replaceChildren(...(who ? [el('small', { textContent: who }), ' '] : []), text); p.classList.toggle('word', !low && text.length < 9); p.classList.add('on'); if (low) { this.note = p; this.noteLeft = hold; } else { this.line = p; this.left = hold; this.saidKind = kind; }
  }
  // ---- subtitles: what src/voice/voice.js speaks, at the foot. The setting `subtitles`: both, en, off. Only while the bout is on: at other times src/voice/voice.js writes a line of its own
  listen() { const v = game()?.voice; if (!v?.listen || v === this.heard) return; this.heard = v; try { this.leaveVoice = v.listen((l) => this.subtitle(l)); } catch (e) { console.error('Subtitles:', e); } }
  unlisten() { this.subtitle(null); this.heard = null; const f = this.leaveVoice; this.leaveVoice = null; if (typeof f === 'function') f(); }
  subtitle(l) { // { la, en, time, shown, replaces }, null at the end. shown: these words stand on the screen already. replaces: the kind of the event whose text this line stands for
    const how = this.set.subtitles, en = l && String(l.en ?? ''), la = l && how !== 'en' ? String(l.la ?? '') : ''; if (!l || how === 'off' || l.shown || this.done || !(en || la)) l = null; this.speaks = l; this.spoken.classList.toggle('on', !!l); this.root.classList.toggle('subtitled', !!l); if (!l) return;
    this.spokenAt = this.time; this.spokenLeft = (+l.time || 3) + 1; /* should the end never be told */ this.spoken.replaceChildren(...(en ? [en] : []), ...(la ? [' ', el('small', { lang: 'la', textContent: la })] : [])); if (this.left > 0 && l.replaces && l.replaces === this.saidKind) { this.line.classList.remove('on'); this.left = 0; }
  }
  hush() { if (this.left > 0) this.line.classList.remove('on'); if (this.noteLeft > 0) this.note.classList.remove('on'); this.left = this.noteLeft = 0; }
  // play.js: at the start of a bout, and when the browser does or does not hand over the mouse; null: no more teaching in this bout
  help(locked, net = this.net) { this.net = net; if (locked === null) { this.begun = false; this.due = null; this.asking = false; this.unprompt(); return; } const T = this.taught; this.asking = Object.keys(TEACH).some((k) => (net || (k !== 'cast' && k !== 'haul')) && (T[k] ?? 0) < ENOUGH); if (!locked && this.hand === 'mouse' && locked !== undefined) this.unlocked = true; }
  dark(on) { this.root.classList.toggle('dark', on); }
  // side: 'left' 'right' as he sees it, or a number from -1 (left) to 1; 0 from the front; nothing: the side of the limb that was opened
  hit(k, side = null) { side ??= this.sore(); const s = side === 'left' ? -1 : side === 'right' ? 1 : +side || 0; for (let i = 0; i < 2; i++) { const w = clamp(i ? 0.6 + s * 0.6 : 0.6 - s * 0.6, 0.08, 1); this.flash[i] = Math.min(1, this.flash[i] + k * w); this.share[i] += k * w; } if (this.was !== 'cover') this.ask('cover', 3); }

  sore() { const w = game()?.fight?.me?.wounds; let s = 0; if (w) { const was = this.old === w ? this.sores : {}; for (const k in w) if (w[k] > (was[k] ?? 0)) s = k.endsWith('L') ? -1 : k.endsWith('R') ? 1 : 0; this.old = w; this.sores = { ...w }; } return s; } // which limb is worse than before

  // ---- what became of a blow, in the picture in which it happens: solid, it went in; an empty ring, it was stopped
  watch() { // reads the tallies of the two men (fighter.js), so that nobody has to tell it
    const F = game()?.fight, a = F?.me?.stats, b = F?.foe?.stats; if (!a || !b) return; const c = this.count; if (!c || c.a !== a || c.b !== b) { this.count = { a, b, hits: a.hits, blocked: a.blocked, turned: b.parried, held: b.blocked, mine: a.parried, str: F.foe.strength }; return; }
    if (a.hits !== c.hits) { c.hits = a.hits; this.struck(c.str - F.foe.strength > 7 ? 'wound' : 'armour'); } else if (a.blocked !== c.blocked) this.struck(b.parried !== c.turned ? 'parry' : 'block'); c.blocked = a.blocked; c.turned = b.parried; c.str = F.foe.strength; // 7: from there on the skin is open
    if (b.blocked !== c.held) { c.held = b.blocked; const well = a.parried !== c.mine; if (this.was === 'cover') this.play(well ? 'open' : 'jar'); } c.mine = a.parried;
  }
  struck(how) { // wound armour block parry: of a blow of his own
    if (this.answered && this.was === 'drive') return; const s = SIGN[this.last] ?? SIGN.thrust, into = how === 'wound', met = how === 'armour'; this.answered = true; this.solid = into || met; this.told = 0.15; this.unanswer(); this.attr(this.fate, 'fate', 'transform', s.turn); this.attr(this.thrown, 'thrown', 'd', s.blades[5]);
    if (into) this.play(s.cut ? 'cut' : 'stab'); else { this.play('stop'); if (met) this.play('met'); else this.play(!s.cut ? 'back' : how === 'parry' ? 'aside' : 'spring'); }
  }
  play(name) { const [e, frames, ms] = PLAY[name]; if (this.still && e === 'guard') return; const n = this.still ? `${name} still` : name, a = (this.plays[n] ??= this[e].animate(this.still ? [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }] : frames, { duration: this.still ? 280 : ms, easing: 'linear' })); a.currentTime = 0; a.play(); }
  unanswer() { for (const n in this.plays) this.plays[n].cancel(); }

  put(e, k, v) { v = Math.round(v * 100) / 100; if (this.shown[k] === v) return; this.shown[k] = v; e.style.opacity = v; }
  attr(e, k, name, v) { if (this.shown[k] === v) return; this.shown[k] = v; e.setAttribute(name, v); }
  on(e, k, name, v) { if (this.shown[k] === v) return; this.shown[k] = v; e.classList.toggle(name, v); }

  meters(dt, fighting, strength, breath, wounds) {
    const mode = this.set.meters ?? 'full';
    const hidden = !fighting || mode === 'off';
    if (this.vitals.hidden !== hidden) this.vitals.hidden = hidden;
    if (hidden) return;
    this.on(this.vitals,'minimal','minimal',mode==='minimal');
    this.on(this.vitals,'exhausted','exhausted',breath<.14);
    const hp = clamp(strength);
    if (this.trail == null || this.still || hp >= this.trail) this.trail = hp;
    if (hp < this.hp-.005) this.delay = .38;
    this.hp = hp;
    this.delay = Math.max(0,(this.delay ?? 0)-dt);
    if (!this.delay) this.trail = Math.max(hp,this.trail-dt*.42);
    this.health.trail.style.transform = 'scaleX('+this.trail+')';
    for (const [meter,value] of [[this.health,hp],[this.stamina,clamp(breath)]]) {
      const amount = Math.round(value*1000);
      if (meter.value === amount) continue;
      meter.value = amount;
      meter.fill.style.transform = 'scaleX('+amount/1000+')';
      meter.row.setAttribute('aria-valuenow',Math.round(amount/10));
    }
    const label = wounds && mode==='full' ? Object.keys(wounds).filter(k=>wounds[k]>=.25)
      .map(k=>k.replace(/(.+)([LR])$/,(_,part,side)=>(side==='L'?'Left ':'Right ')+part)).join(' · ') : '';
    if (this.injury !== label) { this.injury = label; this.injuries.textContent = label; }
  }
  update(dt, { fighting, wounds, breath, strength, beat, sway, dim = 0, charge = -1, aim = null }) { // breath, strength 0..1; beat: -1..1 with each breath; sway: [x, y] the rim moves a little against the head; dim: 0..1, the dark moment of a blow (feel.js); charge: 0..1 how far a drawn blow is gathered, below 0 when none is; aim: docs of play.js, `hands`
    if (this.done) return; this.listen(); if (this.speaks && (this.spokenLeft -= dt) <= 0) this.subtitle(null); this.time += dt; if (this.left > 0 && (this.left -= dt) <= 0) this.line.classList.remove('on'); if (this.noteLeft > 0 && (this.noteLeft -= dt) <= 0) this.note.classList.remove('on');
    const signs = this.set.signs, still = this.still, off = Math.exp(-dt * 2.6), f = this.flash, q = this.share; f[0] *= off; f[1] *= off;
    const tired = signs ? smooth(0, 1, (0.45 - breath) / 0.45) : 0, wave = still ? 0.5 : 0.5 + 0.5 * beat; this.put(this.veil, 'veil', Math.max(tired * (0.74 + 0.26 * wave), signs ? dim : 0));
    const grow = still ? 1.1 : Math.round((1.42 - tired * (0.33 + 0.09 * wave)) * 400) / 400; if (grow !== this.shown.grow) { this.shown.grow = grow; this.veil.style.scale = grow; } // the dark comes in with each breath; never under 1, or the edge of the picture shows
    const low = signs ? clamp((0.8 - strength) / 0.8) : 0, sum = q[0] + q[1], base = low * 0.85; for (let i = 0; i < 2; i++) this.put(i ? this.woundR : this.woundL, i ? 'wr' : 'wl', signs ? Math.min(1, base * (sum > 0 ? 0.35 + 0.65 * Math.min(1, (q[i] / sum) * 1.6) : 0.7) + f[i] * 0.9) : 0);
    this.put(this.drops, 'drops', signs && this.set.blood !== 'off' ? clamp((0.9 - strength) * 1.7 + (f[0] + f[1]) * 0.5) : 0); const x = still ? 0 : Math.round(sway[0] * 4) / 4, y = still ? 0 : Math.round(sway[1] * 4) / 4; if (x !== this.sx || y !== this.sy) { this.sx = x; this.sy = y; this.rim.style.translate = `${x}px ${y}px`; }
    this.meters(dt,fighting,strength,breath,wounds);
    this.shine(); this.watch(); this.mark(dt, aim, charge);
    // Entrance prompts belong to the ceremony, which handles its own skips.
    const entering = game()?.intro?.on;
    if (!entering && !this.bound()) this.teach(dt, breath, aim, charge);
    const now = game()?.fight?.bout?.beat, on = !entering && (now === 'way' || now === 'lap') && !(this.left > 0); if (on !== this.onward) { this.onward = on; if (on) { this.unprompt(); this.tip.replaceChildren(el('b', { textContent: this.hand === 'pad' ? 'A' : this.hand === 'touch' ? 'Tap' : 'Enter' }), ' ', 'Advance'); this.onwardLeft = 3; } this.tip.classList.toggle('on', on); } if (this.onwardLeft > 0 && (this.onwardLeft -= dt) <= 0) this.tip.classList.remove('on'); // the box has answered: he may walk, or see the end at once (src/fight/bout.js)
  }

  shine() { // the light in his helmet goes round as he turns
    let l = 0.3, r = 0.3; const v = this.still ? null : game()?.fight?.view; if (v) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw), on = -(SUN[0] * s + SUN[1] * c), right = SUN[0] * c - SUN[1] * s; l = clamp(0.12 + 0.55 * on + 0.75 * right); r = clamp(0.12 + 0.55 * on - 0.75 * right); }
    this.put(this.glowL, 'gl', Math.round(l * 25) / 25); this.put(this.glowR, 'gr', Math.round(r * 25) / 25);
  }

  // ---- the mark
  mark(dt, a, charge = -1) {
    const state = a ? a.state : charge >= 0 ? 'hold' : 'free', was = this.was, drawn = state === 'draw' || state === 'hold', c = drawn ? clamp(a ? a.charge : charge) : 0; this.was = state; if ((was === 'draw' || was === 'hold') && (state === 'free' || state === 'cover')) this.fading = 0.22; else if (drawn || state === 'drive') this.fading = 0; if (this.fading > 0) this.fading -= dt; // a feint: the sign of the blow goes out instead of flying off
    if (this.told > 0) this.told -= dt; if (state !== 'drive') this.answered = false; if (drawn && this.told > 0) { this.told = 0; this.unanswer(); } const quiet = this.told > 0 || (this.answered && state === 'drive'); // his blow has its answer: that alone, then the next sign
    const open = !!a && a.window > 0 && a.flow > 0 && !drawn && state !== 'drive', reach = a ? a.reach : true;
    const line = drawn || state === 'drive' || this.fading > 0 ? (a ? (this.fading > 0 && !drawn ? this.last : a.line ?? a.next?.line) : 'thrust') : a?.next?.line ?? null; if (drawn) this.last = line; const sign = SIGN[line] ?? null, step = drawn || state === 'drive' ? Math.round(c * STEPS) : REST, full = drawn && c > 0.985;
    if (sign) { if (state !== 'drive') this.attr(this.edge, 'd', 'd', sign.blades[step]); this.attr(this.spare, 'spare', 'd', sign.blades[STEPS]); this.attr(this.turned, 'turn', 'transform', sign.turn); }
    this.on(this.sign, 'go', 'go', state === 'drive' && !quiet); this.on(this.sign, 'full', 'full', full); this.on(this.sign, 'cuts', 'cuts', !!sign && sign.cut); this.on(this.sign, 'far', 'far', !reach); // far: only the outline, this blow would not reach him
    if (state !== 'free' || open || line !== this.seen) { this.seen = line; this.since = 0; } else this.since += dt; const calmly = 0.88 - 0.44 * smooth(0.7, 1.3, this.since); // at rest the sign stands over his chest or face: once seen it draws back, a new one comes up clear
    const x = a?.offsetX ?? 0, y = a?.offsetY ?? 0;
    if (this.dx !== x || this.dy !== y) {
      this.dx = x; this.dy = y;
      this.dot.style.translate = x+'vh '+y+'vh';
    }
    this.on(this.dot,'precision','precision',!!a?.precision);
    if (a?.precision) this.attr(this.power,'power','stroke-dasharray',Math.round(c*100)+' 100');
    const dial = !a?.precision && a?.directional && a.locked && !quiet && state!=='drive';
    this.put(this.dial,'dial',dial ? 1 : 0);
    if (dial) {
      this.on(this.dial,'answerReady','riposte',a.riposte);
      this.sectors.forEach((path,i) => {
        const key = ['cutR','cutU','cutL','cutD'][i];
        this.on(path,'selected'+i,'selected',key===line);
        this.put(path,'available'+i,a.lines.includes(key) ? 1 : 0);
      });
    }
    this.put(this.sign, 'sign', (dial && sign?.cut && !drawn) || !sign || quiet || state === 'cover' ? 0 : drawn ? 1 : this.fading > 0 ? (this.fading / 0.22) * 0.7 : state === 'drive' ? 0 : open ? 1 : state === 'free' && reach && a ? calmly : 0); this.put(this.spare, 'sp', drawn && !full ? 0.55 : 0);
    const size = drawn || state === 'drive' ? 1 : open ? (this.still ? 1.2 : 1 + Math.round(a.window * 8) / 32) : 0.6; if (size !== this.shown.size) { this.shown.size = size; this.sign.style.scale = size; } // the next blow of a chain comes up large and shrinks while its time runs out
    this.put(this.ring, 'ring', !a || quiet || state === 'cover' ? 0 : reach ? 1 : 0); this.put(this.guard, 'guard', state === 'cover' ? 1 : 0); this.put(this.point, 'point', quiet && this.solid ? 0 : drawn || reach || state === 'cover' ? 1 : 0.82);
  }

  // ---- teaching: one short line at the moment it is needed
  get teaching() { return this.lessons !== false; } set teaching(v) { this.lessons = !!v; if (!v) { this.unprompt(); this.due = null; } } // false: no prompts of ours, somebody else teaches (src/school)
  ask(what, time) { if (this.lessons === false) return false; this.due = what; this.dueLeft = time; return this.asking && (this.taught[what] ?? 0) < ENOUGH && !(this.next[what] > this.time); } // true: it will be shown
  did(what) { const n = this.taught[what] ?? 0; if (this.prompt === what) this.helpLeft = Math.min(this.helpLeft, 0.5); if (this.due === what) this.due = null; if (n >= ENOUGH) return; this.taught[what] = n + 1; try { localStorage.setItem(TAUGHT, JSON.stringify(this.taught)); } catch { /* no memory in this frame */ } }
  rose(k, now) { const e = now && !this.held[k]; this.held[k] = now; return e; }
  unprompt() { this.helpLeft = 0; if (!this.prompt) return; this.prompt = null; this.tip.classList.remove('on'); }
  // Under the net he is stuck until he knows what to press: this stays as long as the net does, in every bout, with a line that fills as it comes loose (caught.loose in nets.js)
  bound() {
    const F = game()?.fight, c = this.lessons === false || this.done ? null : F?.me?.caught;
    if (!c) { if (this.netting) { this.netting = null; this.tip.classList.remove('on', 'net'); } return false; }
    const input = F.input; if (input?.touch) this.hand = 'touch'; else if (input?.keys) for (const k of input.keys) this.hand = k.startsWith('Pad') ? 'pad' : k === 'Left' || k === 'Right' ? 'mouse' : this.hand;
    if (this.netting !== this.hand) {
      this.unprompt(); this.due = null; this.noteLeft = 0; for (const n of this.notes) n.classList.remove('on');
      this.netting = this.hand; this.pull ??= el('i', { 'aria-hidden': 'true' }); this.tip.replaceChildren(`Trapped! ${this.hand === 'touch' ? 'Tap' : 'Press'} `, el('b', { textContent: keyName('dash', this.hand) }), ' repeatedly to break free.', el('span', { className: 'fight-loose' }, this.pull)); this.tip.classList.add('on', 'net');
    }
    const l = Math.round(c.loose * 50) / 50; if (l !== this.loose) { this.loose = l; this.pull.style.scale = `${l} 1`; } return true;
  }
  teach(dt, breath, a, charge) {
    const busy = this.left > 0 || this.noteLeft > 0; if (this.prompt && (this.helpLeft -= dt) <= 0) this.unprompt(); if (this.prompt === 'cast' && game()?.fight?.me?.nets?.ready === false) this.unprompt(); /* it is in the air */ if (this.due && !busy && (this.dueLeft -= dt) <= 0) this.due = null; if (!this.asking || this.lessons === false) return;
    const F = game()?.fight, input = F?.input, K = input?.keys, T = this.taught, legacy = !a?.directional && this.set.cutBy !== 'buttons'; let step = false, dash = false, left = false, cover = a?.state === 'cover';
    if (K) { for (const k of K) { if (k === 'KeyW' || k === 'KeyA' || k === 'KeyS' || k === 'KeyD') step = true; else if (k === 'Space' || (legacy && (k === 'ShiftLeft' || k === 'ShiftRight')) || k === 'PadA') dash = true; else if (k === 'KeyF' || k === 'KeyL' || (legacy && k === 'Middle') || k === 'PadX') left = true; else if (k === 'Right' || k === 'KeyK' || k === 'PadLT') cover = true; if (k.startsWith('Pad')) this.hand = 'pad'; else if (k === 'Left' || k === 'Right') this.hand = 'mouse'; else if (k === 'KeyJ' || k === 'KeyK' || k === 'KeyL') this.hand = 'keys'; } const p = input.pad; if (p && (p.x || p.y || p.rx || p.ry)) { this.hand = 'pad'; if (p.x || p.y) step = true; } }
    if (input?.touch) this.hand = 'touch'; if (this.rose('move', step)) this.did('move'); if (a && (a.state === 'draw' || a.state === 'hold')) this.gathered = a.charge;
    if (this.rose('strike', a ? a.state === 'drive' : charge >= 0)) { const l = this.last; this.did('strike'); if (l === 'over' || l === 'low') this.did('high'); if (a && this.gathered > 0.6) this.did('gather'); else if (a && ++this.quick >= 2 && this.due === null) { this.quick = 0; this.ask('gather', 4); } this.gathered = 0; }
    const e = F?.foe; this.hides = e && e.cover > 0.7 && e.man?.modeL === 1 && a?.reach ? this.hides + dt : 0; if (this.hides > 0.9 && this.due === null && a.lines?.includes('over')) { this.hides = 0; this.ask('high', 4); } // he only hides behind his shield
    if (this.rose('cover', cover)) this.did('cover'); if (this.rose('dash', dash)) { if (this.due === 'net' || this.prompt === 'net') this.did('net'); else if (breath < 0.35 || this.prompt === 'back') this.did('back'); } if (this.rose('left', left) && this.net) this.did(this.due === 'haul' || this.prompt === 'haul' ? 'haul' : 'cast');
    if (a && !this.ways && a.lines?.some((l) => /^cut/.test(l))) this.ways = true; this.near = a?.reach || (!a && this.begun) ? this.near + dt : 0;
    let w = null; const may = (k) => (T[k] ?? 0) < ENOUGH && !(this.next[k] > this.time); if (this.due && may(this.due)) w = this.due; else if (this.begun && breath < 0.22 && may('back')) w = 'back'; else if (this.begun && breath > 0.35 && this.near > 0.5 && may('strike')) w = 'strike'; else if (this.begun && this.net && F?.me?.nets?.ready !== false && (T.strike ?? 0) >= 1 && may('cast')) w = 'cast'; else if (!this.begun && this.time > 1.5 && may('move')) w = 'move';
    if (!w || busy || w === this.prompt || (this.prompt && !(w === this.due && TEACH[w].now))) return; // one at a time; only what happens to him now may push another away
    this.prompt = w; this.helpLeft = SHOW; this.next[w] = this.time + SHOW + AGAIN; const t = TEACH[w], [before, after] = t.tell(this); this.tip.replaceChildren(...(before ? [before, ' '] : []), el('b', { textContent: keyName(t.do(this), this.hand === 'mouse' && this.unlocked && w !== 'move' ? 'keys' : this.hand) }), after[0] === ',' ? '' : ' ', after); this.tip.classList.add('on'); // real spaces: a screen reader reads this as one sentence
  }
  // ---- panels: screens of src/ui
  hide() { clear(); }
  menu(kind, level, off) { prepare(kind); for (const k in MEN) prepare(k); prepare(kind); chooseScreen({ kind, level, off }, this.act); }
  pause() { pauseScreen(this.act); }
  over(o) { this.unlisten(); this.unprompt(); this.netting = null; this.tip.classList.remove('on', 'net'); this.asking = false; this.hush(); this.done = true; this.root.classList.add('over'); clearTimeout(this.away); this.away = setTimeout(() => { this.root.hidden = true; }, 500); overScreen(o, this.act); }
}
