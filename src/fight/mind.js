// The opponent: decides for one man by writing his order, as the player does with his hands. No three.js here.
// He knows only what a man could see, and he knows it late: every look at the other man goes through see(), which answers with a picture that is a tenth to a third of a second old,
// and which line a blow takes is in that picture only once the arm has shown it (SHOWS).
// He thinks in small ideas (IDEAS): one blow makes room for the next. Moods of a few seconds (MOODS) give the fight its rhythm: feel him out, press, bait him, step off.
// Every number is S (assumed) and was tuned with tools/fight/sim.mjs and tools/fight/mind_check.mjs.
import { clamp, wrap, rnd } from '../arena_man.js';
import { BLOWS, PARTS_OF_BODY, AFTER } from './kinds.js';
import { TUNE } from './fighter.js';
import { partAt } from './contact.js';

const LATE = [0.41, 0.29], TIRED_LATE = 0.07;    // seconds: how old his picture is at skill 0, how much better at skill 1, and how much worse without breath
const SHOWS = 0.1;                               // seconds after which an arm that goes back, or turns to another line, shows which line it takes
const LOOK = 1 / 45, KEEP = 32;                  // he takes a picture this often, and remembers so many
// How long his arm is back before every blow, so that a man with a quarter of a second between eye and hand can read it: seconds at skill 0 and 1, and how much longer for each line. NOW: seconds between the moment that says "now" (Fighter.warn) and the mark of the blow; a board stands before the man, and is met 0.05 to 0.1 s sooner
const WIND = [0.42, 0.285], SLOWER = { thrust: 1, low: 1.06, over: 1.16, cutR: 1.12, cutL: 1.06, cutD: 1.3, cutU: 1.18, hook: 1.05 }, NOW = [0.45, 0.36];
const WHIFF = [0.15, 0.55]; // how often he sees that a blow has met nothing and goes in at once: at skill 0, and more at 1
const HAND = 0.02, RAW = 0.1;                   // seconds that a finger or a wrist needs for a tap; a raw man (skill 0) keeps his arm back so much longer before every blow, and it can be read
const INSIDE = 2;                                // how much more often a man with a short blade goes in when the other has a long one: at the other's distance he only loses
const SPREAD = [0.25, 1.25];                     // the lowest level of the game, and how much further than their numbers say the others lie above it
const WALK = 1.7;                                // seconds after which he stops for a moment, however far he still has to go
const GAPE = [0.6, 1.1];                         // seconds after a blow that met nothing, a gathered one or the last of several in which a raw man has not yet got his shield back where it belongs; a good man needs a quarter of it
const OVER = [0.8, 1.05], LONG_OVER = 0.3;       // seconds after a blow that met nothing or was gathered in which any man, however good, is open: a human sees it after 0.25 s and needs 0.45 s to be there; how much longer with a long weapon, whose point he must first pass
const SWUNG = [0.7, 1.05];                       // radians (small shield or none, tall board) to his right that he stands turned until he has himself in hand again: past the edge of his board a thrust or a cut goes in
const WISE = [4.4, 2.2], TELLS = 12;             // equal blows after which he knows the habit: this many, less so many times his skill; seconds without a blow in which he forgets it
const STIR = [1.9, 3.1];                         // seconds of nothing after which he does something that can be seen: a step in, the other way round, an arm that goes back, an open side
const LOAF = [1.1, 1.7];                         // seconds that he stands within reach and does nothing before he does something
const FORGET = [14, 26];                         // seconds in which a habit of the other man fades, and how much longer a good man remembers it
const TURNS = 0.15, AHEAD = 0.09;                // a board raised this long before the contact turns the blade aside; how long before it a good man means to raise it
const COMES = { cut: 0.44, thrust: 0.42, flow: 0.33 }; // seconds from the first movement of the arm to the contact, as a man learns them by heart
const TARGETS = ['neck', 'chest', 'belly', 'armR', 'armL', 'thighL', 'thighR', 'head', 'shinR', 'shinL'], PLACE = Object.fromEntries(PARTS_OF_BODY.map(([n, , , , k]) => [n, k]));
const PART = Object.fromEntries(TARGETS.map((n, i) => [n, i])), HEAD = PART.head, ONBOARD = -1;
// Where a blow comes from: metres to his right, up, forward, and how far beside the board it must pass. The stabs were found by trying 260 single blows for each pair and line.
const CUTS = { cutR: [0.6, 1.35, 0.5, 0.03], cutL: [-0.45, 1.35, 0.55, 0.03], cutD: [0.15, 2, 0.5, 0.05], cutU: [0.4, 0.55, 0.5, 0.04] };
const FROM = {
  straight: { thrust: [0.3, 1.2, 0.1, 0.05], low: [0.3, 0.8, 0.3, 0.05], over: [0.3, 1.7, 0.3, 0.1], ...CUTS },
  bent: { thrust: [0.3, 1.4, 0.1, 0.05], low: [0.3, 1.3, 0.3, 0.05], over: [0.4, 1.6, 0.3, 0.05], ...CUTS, cutR: [0.6, 1.4, 0.75, 0], hook: [0.4, 1.3, 0.6, 0] },
  long: { thrust: [0.1, 0.9, 0.7, 0], low: [0.1, 0.7, 0.7, 0], over: [0.2, 1.8, 0.7, 0.1], cutR: [0.8, 1.2, 1, 0.13], cutL: [-0.7, 1.2, 1, 0.13], cutD: [0.1, 2.1, 1, 0.16] },
};
const HEIGHT = { thrust: [0.75, 9], low: [0, 1.35], over: [0.95, 9], cutR: [0.4, 9], cutL: [0.4, 9], cutD: [0.95, 9], cutU: [0, 1.3], hook: [0.8, 1.4] }; // metres above the ground: where each line can wound
// where the shield belongs against each line: pitch and side of the order. The other's right hand is on his left. ACROSS: a low trident seeks the right thigh, which the board leaves open
const HIGH = { thrust: 0.05, low: -0.25, over: 0.4, cutR: 0.35, cutL: 0.4, cutD: 0.45, cutU: -0.05, hook: 0.1 }, AT = { thrust: 0.1, low: 0, over: 0.1, cutR: 0.5, cutL: -0.7, cutD: 0.1, cutU: 0.1, hook: 0.3 }, SMALL = { cutR: 0, cutL: -0.4 }, ACROSS = -0.9;
const GAPE_AT = { cutL: 2.4, cutD: 1.4 }; // a man whose blow was turned aside has his board out to his left and low: his sword side lies open, and what comes from there goes in (tried with 670 single blows)
const LIKE = { thrust: ['low', 'over', 'cutU'], low: ['thrust', 'cutU'], over: ['cutD', 'thrust'], cutR: ['cutD', 'thrust'], cutL: ['cutR', 'thrust'], cutD: ['over', 'cutR'], cutU: ['low', 'cutR'], hook: ['cutR'] }; // what he takes a line for when he reads it wrongly
const OPENS = { cutR: [0.16, 0], cutL: [-0.16, 0], cutD: [0.03, 0.14], cutU: [0, -0.14], hook: [0.2, -0.08] }, HEAVY = 0.3; // metres to the other's left, and up, where he expects a board after his cut: a quick one is thrown back, too far, and the side it did not come from lies open; a gathered one (seconds held) carries the board along with it

// An idea is a few steps, one after the other. A blow: [lines to choose from, null for all; how]. how: at 'board' or a list of parts; feint: only shown; hold: gathered; turn: the line it changes to while the arm is back;
// see: the arm waits until the other's board has answered, then turns; behind: from behind the raised shield; flow: right out of the blow before. walk: [right, forward, seconds] on the way to the next step. go: [right, forward, seconds]; dash: [right, forward]; shove. from: skill at which a man has such ideas. shut: how much more he thinks of it when the other hides behind his board.
const RISE = ['low', 'cutU'], FALL = ['over', 'cutD'], ACROSS2 = ['cutR', 'cutL'];
const LEGS = [PART.thighL, PART.thighR, PART.belly, PART.shinR, PART.shinL], TOP = [PART.neck, PART.head, PART.chest, PART.armL, PART.armR], LOWER = [PART.belly, PART.thighL, PART.thighR], UPPER = [PART.chest, PART.armL, PART.neck], MIDDLE = [PART.belly, PART.chest, PART.thighL, PART.thighR];
export const IDEAS = {
  single: { from: 0, steps: () => [{ line: null }] },
  heavy: { from: 0, shut: 1.3, steps: (k) => [{ line: null, hold: rnd(0.15, 0.6), lurk: rnd() < k * 1.1 }] },
  rake: { from: 0, steps: (k, m) => { const l = m.pet.side, n = rnd() < 0.45 ? 3 : 2; return Array.from({ length: n }, (_, i) => ({ line: [l], again: i > 0, wide: true })); } }, // the same side again and again
  aside: { from: 0.3, shut: 2, steps: (k) => rnd() < 0.3 * k ? [{ line: ['cutR'], at: 'board', hold: 0.35 }, { line: ['over', 'thrust'], flow: true }] : [{ line: rnd() < 0.7 - 0.2 * k ? ['cutR'] : ['cutL'], at: 'board' }, { line: ['cutL', 'cutR', 'thrust', 'over'], flow: true }] },
  rim: { from: 0.4, shut: 2, steps: () => [{ line: ['cutD'], at: 'board' }, { line: ['cutU', 'low'], at: LEGS, flow: true }] },
  lift: { from: 0.45, shut: 1.7, steps: () => [{ line: ['cutU'], at: 'board' }, { line: ['cutD', 'over'], at: TOP, flow: true }] },
  // What gets past a board that has just moved was found by trying every pair of lines (a man who answers after 0.25 s): over, then the cut from the right at belly and thigh; low, then down from above; from the left, then from the right
  highlow: { from: 0.4, shut: 1.6, steps: (k, m) => rnd() < 0.25 + 0.7 * k ? [{ line: rnd() < 0.75 ? ['over'] : ['cutD'], at: TOP, turn: m.far ? ['low'] : rnd() < 0.85 ? ['cutR'] : RISE, to: LOWER, see: true }] : [{ line: FALL, at: TOP, feint: true }, { line: ['cutR', ...RISE], at: LOWER }] },
  lowhigh: { from: 0.5, shut: 1.5, steps: (k, m) => rnd() < 0.25 + 0.7 * k ? [{ line: RISE, at: LEGS, turn: m.far ? FALL : rnd() < 0.6 ? ['cutD'] : ['cutR'], to: UPPER, see: true }] : [{ line: RISE, at: LEGS, feint: true }, { line: FALL, at: TOP }] },
  sides: { from: 0.45, shut: 1.4, steps: (k, m) => { const turn = m.far ? [m.f.man.fork ? 'cutR' : 'cutD'] : rnd() < 0.85 || m.f.foe.kind.shieldWeight < 5 ? ['cutR'] : ['cutD']; return rnd() < 0.25 + 0.7 * k ? [{ line: ['cutL'], turn, to: MIDDLE, see: true }] : [{ line: ['cutL'], feint: true }, { line: turn, at: MIDDLE }]; } },
  onetwo: { from: 0.3, steps: (k) => [{ line: ['thrust', 'low', 'over'] }, { line: [...ACROSS2, 'cutD'] }, ...(rnd() < 0.5 * k ? [{ line: ['thrust', 'low', 'cutR', 'cutL'], flow: true }] : [])] }, // the stab brings his board to the middle, the cut goes round it
  angle: { from: 0.3, shut: 1.5, steps: () => { const r = rnd() < 0.5 ? 1 : -1; return [{ walk: [r, 0.35, rnd(0.35, 0.55)] }, { line: r > 0 ? ['cutR', 'cutD', 'thrust'] : ['cutL', 'cutD', 'thrust'] }, { line: [...ACROSS2, 'thrust', 'low'], flow: true }]; } }, // round the edge of the board first
  hunt: { from: 0.3, covered: true, shut: 1.6, steps: () => [{ shove: true }, { line: ['thrust', 'over', 'cutD'], quick: true }, { line: ['cutR', 'cutL', 'low'] }] }, // runs him down
  riposte: { from: 0, steps: (k, m) => [{ line: null, quick: true }, ...(rnd() < (m.far && m.f.breath < 45 ? 0.35 : 0.45 + 0.7 * k) && k > 0.35 ? [{ line: ['cutR', 'cutL', 'thrust', 'low'], flow: true }] : [])] }, // the answer to a blow
  change: { from: 0.7, shut: 1.6, steps: (k, m) => { const [a, b] = m.far ? ['cutL', m.f.man.fork ? 'cutR' : 'cutD'] : [['cutU', 'cutD'], ['cutU', 'cutR'], ['cutD', 'cutR'], ['low', 'cutD'], ['low', 'cutR'], ['cutR', 'thrust']][Math.floor(rnd(6))]; return [{ line: [a], turn: [b] }]; } },
  flurry: { from: 0.15, steps: (k) => [{ line: ACROSS2 }, { line: ACROSS2, flow: true }, ...(rnd() < 0.25 + 0.2 * k ? [{ line: ['cutR', 'cutL', 'thrust'], flow: true }] : []), { go: [rnd(-0.6, 0.6), -1, rnd(0.35, 0.6)] }] },
  closing: { from: 0.2, covered: true, steps: (k) => [{ line: ['thrust', 'over', 'low'], behind: true }, ...(rnd() < 0.3 + 0.3 * k ? [{ line: ['cutR', 'cutD', 'thrust'] }] : [])] }, // in behind the shield, and the stab comes out of it
  shove: { from: 0.1, covered: true, shut: 1.6, steps: () => [{ shove: true }, { line: null, quick: true }] },
  hook: { from: 0.3, shut: 2, steps: () => [{ line: ['hook'], at: 'board' }, { line: ['thrust', 'cutR', 'over'], flow: true }] },
  bluff: { from: 0.15, steps: () => [{ line: null, feint: true }, { go: [rnd(-0.5, 0.5), -1, rnd(0.25, 0.5)] }] }, // a man who gets his breath back keeps the other busy
  poke: { from: 0, steps: (k) => [{ line: ['low', 'thrust'], at: [...LEGS, PART.armR, PART.armL] }, ...(k > 0.35 && rnd() < 0.35 + 0.7 * k ? [{ line: ['thrust', 'over', 'low'], at: [...TOP, PART.thighL] }] : []), { go: [rnd(-0.7, 0.7), -1, rnd(0.3, 0.6)] }] },
  beat: { from: 0.35, shut: 2.2, steps: () => [{ line: ['cutD'], at: 'board' }, { line: ['thrust', 'low'], flow: true }] }, // the prongs beat the board down
  sweep: { from: 0.2, steps: () => [{ line: ACROSS2, at: LEGS }, { dash: [rnd(-0.8, 0.8), -1] }] },
  sudden: { from: 0.35, steps: () => [{ dash: [0, 1] }, { line: null, quick: true }] }, // out of a pause
};
// S  skill of the other man for each level of the game; and how much less he has against each kind of player, so that the four are about equally hard to play: a beginner (tools/fight/mind_check.mjs play) wins about 70, 30 and 8 fights in a hundred. How long his arm tells the blow, and how long a late shield turns it aside, goes by the level alone
export const SKILL = [0.25, 0.55, 0.85], EASE = { retiarius: [-0.08, 0.12, 0.18], thraex: [-0.36, -0.4, -0.35], murmillo: [0.03, 0.18, 0.15], secutor: [-0.3, -0.25, -0.15] };
// Moods of a few seconds. t: seconds. fire: how often he strikes. want: metres beyond the other's reach (bare: beyond his own)
const MOODS = {
  feel: { t: [2, 5], fire: 1 }, press: { t: [2.5, 5.5], fire: 1.9 }, bait: { t: [1.2, 2.8], fire: 0.12 }, pause: { t: [1.2, 3.4], fire: 0 },
};
// How each type fights. out: metres he keeps beyond the other man's reach while he waits. fire: attacks a second when he is in the mood. round: how much he circles.
// shy: how readily he springs back from a man who got inside his point. answers to a drawn arm: board, void (back out), slip (aside), hit (strike into it), shove. late: how much he likes to turn a blow aside at the last moment. guard: share of the time near the other man with the shield up.
// moods: shares. rest: breath at which he wants to rest. retire: how often he steps out after an exchange. ideas: how he likes them. like: his lines.
// own: the idea he falls back on when he may choose freely, so that he is known by it
export const STYLES = {
  // "He is a wall: he waits behind the board, and the stab comes when I have made a mistake."
  murmillo: { own: 'closing', talk: { open: 1.6, round: 0.6 }, out: 0.35, fire: 0.42, round: 0.25, board: 0.8, void: 0.08, slip: 0.03, hit: 0.12, shove: 0.12, late: 1.1, guard: 0.65, moods: { feel: 1, press: 0.55, bait: 1.1, pause: 0.7 }, rest: 30, retire: 0.4,
    ideas: { single: 0.7, heavy: 0.5, rake: 0.5, aside: 1.3, rim: 0.8, lift: 0.4, highlow: 0.7, lowhigh: 0.4, sides: 0.3, change: 0.3, flurry: 0.3, onetwo: 0.8, closing: 1.7, shove: 0.9, sudden: 0.3 }, like: { thrust: 1.25, low: 1.05, over: 0.9, cutR: 1, cutL: 0.85, cutD: 0.9, cutU: 0.8 } },
  // "He hunts me: he is always there, shoves, and gives me no time."
  secutor: { own: 'hunt', talk: { threat: 2.5, open: 0.2 }, out: 0.1, fire: 0.85, round: 0.12, board: 0.75, void: 0.02, slip: 0.08, hit: 0.2, shove: 0.3, late: 0.7, guard: 0.6, moods: { feel: 0.6, press: 1.7, bait: 0.25, pause: 0.35 }, rest: 24, retire: 0.12,
    ideas: { single: 0.8, heavy: 0.2, rake: 0.6, aside: 0.5, rim: 0.4, highlow: 0.4, sides: 0.2, change: 0.2, flurry: 1.2, onetwo: 0.7, closing: 1.3, hunt: 2, shove: 0.9, sudden: 0.9 }, like: { thrust: 1.15, low: 1.05, over: 0.95, cutR: 1.1, cutL: 0.95, cutD: 1, cutU: 0.8 } },
  // "He sees through me: he shows one thing, does another, and has an answer to all I do twice."
  provocator: { own: 'highlow', talk: { show: 2.2 }, out: 0.3, fire: 0.5, round: 0.3, board: 0.8, void: 0.14, slip: 0.06, hit: 0.1, shove: 0.06, late: 1, guard: 0.6, moods: { feel: 1.2, press: 0.7, bait: 0.7, pause: 0.7 }, rest: 34, retire: 0.4,
    ideas: { single: 0.8, heavy: 0.4, rake: 0.4, aside: 0.45, rim: 0.3, lift: 0.3, highlow: 1.3, lowhigh: 0.8, sides: 0.4, change: 0.4, flurry: 0.15, onetwo: 0.7, angle: 0.3, closing: 1.2, poke: 1, shove: 0.2, sudden: 0.4 }, like: { thrust: 1.15, low: 1, over: 0.95, cutR: 0.6, cutL: 0.5, cutD: 0.55, cutU: 0.5 } },
  // "He goes round me, hooks my shield away and cuts behind it."
  thraex: { own: 'hook', talk: { round: 2.5 }, out: 0.05, fire: 0.62, round: 0.6, board: 0.68, void: 0.15, slip: 0.2, hit: 0.2, shove: 0.02, late: 1, guard: 0.5, moods: { feel: 0.7, press: 2.3, bait: 0.3, pause: 0.4 }, rest: 28, retire: 0.15,
    ideas: { single: 0.7, heavy: 0.4, rake: 0.6, aside: 0.7, rim: 0.6, lift: 0.7, highlow: 0.7, lowhigh: 0.6, sides: 0.8, change: 0.5, flurry: 1.1, angle: 1.4, shove: 0.1, hook: 2.6, sudden: 0.4 }, like: { cutR: 1.35, cutL: 1.2, cutD: 1.1, cutU: 1.1, over: 1, thrust: 0.75, low: 0.75 } },
  // "I cannot get near him: whenever I step in, the point is already there."
  hoplomachus: { own: 'poke', talk: { threat: 1.4, show: 1.6, open: 0.3 }, legs: 1.8, stop: 0.4, out: 0.6, fire: 0.6, round: 0.35, board: 0.45, void: 0.36, slip: 0.12, hit: 0.9, shove: 0.02, late: 0.7, guard: 0.45, moods: { feel: 1.2, press: 0.6, bait: 0.3, pause: 0.6 }, rest: 30, retire: 0.8,
    ideas: { single: 0.9, poke: 1.7, heavy: 0.2, highlow: 0.9, lowhigh: 0.9, aside: 0.4, beat: 0.6, sweep: 0.12, change: 0.3, onetwo: 0.3 }, like: { over: 1.25, low: 1.2, thrust: 1.2, cutR: 0.3, cutL: 0.26, cutD: 0.32, cutU: 0.3 } },
  // "He is never where I strike, and I must not forget the net."
  retiarius: { own: 'poke', talk: { round: 2, show: 1.5 }, shy: 1.3, legs: 1.8, stop: 0.5, out: 0.8, fire: 0.55, round: 0.5, board: 0.4, void: 0.6, slip: 0.35, hit: 1.6, shove: 0, late: 0.4, guard: 0, moods: { feel: 1.4, press: 0.6, bait: 0, pause: 0.6 }, rest: 32, retire: 0.85,
    ideas: { single: 0.6, poke: 2, heavy: 0.2, highlow: 0.7, lowhigh: 0.6, aside: 0.4, beat: 1.2, sweep: 0.15, change: 0.3 }, like: { low: 1.4, thrust: 1.25, cutR: 0.4, cutL: 0.35, cutD: 0.4 } },
};
// The net (src/fight/nets.js). rate: casts a second when the distance is right. haul: how readily he goes to fetch it. safe: metres beyond the other's reach at which he dares to. bold: how much more a man attacks whose foe has no net in his hand.
const CAST = { rate: 0.3, haul: 1.1, safe: 1.0, bold: 1.5, near: 2.3, far: 3.9, lull: [7, 16] };
const F3 = () => new Float64Array(3);
const shot = () => ({ t: -9, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, state: 'free', line: null, high: 1.2, age: 0, cover: 0, reel: false, whiff: false, tired: 0, limp: 0, board: false, net: '', caught: false, c: F3(), n: F3(), ac: F3(), up: F3(), hw: 0, hh: 0, hurt: new Float32Array(TARGETS.length), parts: TARGETS.map(F3) });
const HELMET = -9, SURE = { neck: 0.45, head: 0.8, armR: 0.6, armL: 0.75 }, BOARD = 0.3; // how often a blow at so small a mark arrives there; worth of a blow that only shakes the shield
const V = F3(), pick = (list) => { let s = 0; for (const [, w] of list) s += Math.max(0, w); let r = rnd(s); for (const [n, w] of list) if (w > 0 && (r -= w) <= 0) return n; return list[0][0]; };
const isCut = (l) => !!l && l.startsWith('cut'), name = (l) => (l === 'cut' ? 'cutR' : l), busy = (st) => st === 'draw' || st === 'hold' || st === 'drive';

export class Mind {
  // tell: 0..1, how little his arm gives away (WIND, NOW), as his skill when nothing is said. style: a name or an object as in STYLES. mood: 0..1, how loud the house wants blood; the bout may write it at any time. place: [x, z, r] where he would like the fight to stay
  constructor(fighter, { skill = 0.5, tell = skill, style = null, mood = 0.5, place = null } = {}) {
    skill = clamp(SPREAD[0] + (skill - SPREAD[0]) * SPREAD[1]); Object.assign(this, { f: fighter, skill, style: typeof style === 'string' ? STYLES[style] : style ?? STYLES[fighter.man.kind] ?? STYLES.murmillo, mood, place });
    fighter.skill = skill; this.tells = fighter.tells = clamp(SPREAD[0] + (tell - SPREAD[0]) * SPREAD[1]); fighter.windup = (l) => this.windup(l); this.wit = 1 - (1 - skill) ** 1.6; // how well he reads the other man: most of it is learned in the first years
    const w = fighter.man.gear.weapon.length; this.from = w > 1 ? FROM.long : fighter.man.kind === 'thraex' ? FROM.bent : FROM.straight; this.reset();
  }
  // seconds from the first movement of that man's arm to the contact: he has learned how long this one takes
  comes(line) { const cut = isCut(line); return COMES[cut ? 'cut' : 'thrust'] + Math.max(0, (this.f.foe.windup?.(line) ?? 0) - (cut ? TUNE.cut.draw : TUNE.draw)); }
  windup(line) { return (WIND[0] + (WIND[1] - WIND[0]) * this.tells) * (SLOWER[line] ?? 1); }
  get far() { return this.from === FROM.long; } // a spear or a trident
  get lines() { const M = this.f.man.kit.moves, L = this.f.lines; if (L) return L.filter((l) => this.from[l]); return Object.keys(this.from).filter((l) => M[l]); }
  reset() {
    this.now = 0; this.pics = Array.from({ length: KEEP }, shot); this.last = 0; this.lookT = 0; this.walked = 0; this.saw = 'free'; this.sawLine = null; this.sawReel = false; this.path = []; this.stand = rnd(0.3, 1); this.mode = 'wait'; this.modeT = 0; this.nextT = 0; this.calm = 0; this.turn = rnd() < 0.5 ? -1 : 1; this.drift = rnd(6); this.shows = { line: null, at: 0, was: null };
    this.idea = null; this.plan = null; this.guard = null; this.temper = 'feel'; this.temperT = rnd(1.5, 3.5); this.gape = 0; this.lost = -9; this.loaf = 0; this.patience = rnd(...LOAF); this.luck = {}; this.lastIdea = ''; this.moved = null; this.offer = 0;
    const L = this.lines, S = this.style; this.pet = { side: L.includes('cutR') ? (rnd() < 0.65 ? 'cutR' : rnd() < 0.5 ? 'cutD' : 'cutL') : S.like.low ? 'low' : L[0], idea: pick(Object.entries(S.ideas).filter(([n]) => IDEAS[n].from <= this.skill && n !== 'single')) }; if (!L.includes(this.pet.side)) this.pet.side = L[0]; // every man has something he does too often
    this.run = { from: null, line: null, n: 0 }; this.still = 0; this.fuse = rnd(...STIR); this.felt = 0; this.due2 = 0; this.fell = 0; this.offerT = 0; this.prior = null; this.habit = { bash: 0.3 }; this.after = {}; this.beats = []; this.beat = null; this.lastSeen = null; this.lastAt = -9;
    this.heart = rnd(0.8, 1.2); this.hurt = 0; this.threat = 0; this.yaw = this.f.man.yaw; this.pitch = 0; this.err = [0, 0]; this.quiet = 0; this.resting = false; this.caught = 0; this.reeled = 0; this.parries = 0; this.tally = [0, 0, 0]; this.known = 100; this.chance = 0; this.wide = 0; this.flees = 0; this.netT = rnd(3, 9); this.net = null; this.sawNet = ''; this.under = false; this.round = 0;
  }
  // the man in front of him: what his weapons can do, everybody knows
  meet() { const e = this.f.foe, his = e.lines, M = e.man.kit.moves; this.prior = { bash: 0.3 }; for (const l of Object.keys(HIGH)) this.prior[l] = (his ? his.includes(l) : M[l]) ? (isCut(l) || l === 'hook' ? 0.3 : 0.5) : 0; this.habit = { ...this.prior }; }
  // ---- eyes: a picture now, to be known later
  look(dt) {
    if ((this.lookT -= dt) > 0) return; this.lookT = LOOK; const e = this.f.foe, o = e.man, p = this.pics[(this.last = (this.last + 1) % KEEP)], h = this.shows, on = e.attacking || e.state === 'back', line = on ? name(e.line) : null;
    if (line !== h.line || (e.state === 'draw' && e.t < h.age)) { h.was = on && h.line && busy(e.state) && line !== h.line && this.now > h.at ? h.line : null; h.line = line; h.at = this.now + (e.state === 'draw' || e.state === 'hold' ? SHOWS : 0); } h.age = e.t; // a new line is nobody's to know before the arm shows it
    p.t = this.now; p.x = o.x; p.z = o.z; p.vx = o.vx; p.vz = o.vz; p.yaw = o.yaw; p.state = e.dashT > 0 ? 'dash' : e.state; p.line = this.now >= h.at ? line : h.was; p.age = e.t; p.cover = e.cover; p.reel = e.reel > 0; p.whiff = e.state === 'back' && !e.landed; p.tired = o.fatigue; p.limp = e.limp; p.board = o.modeL === 1; p.net = e.nets?.state ?? ''; p.caught = !!e.caught;
    if (p.board) { const b = o.body.plate; p.c.set(o.shieldC); o.toDir(b.n, p.n); o.toDir(b.ac, p.ac); o.toDir(b.up, p.up); p.hw = b.hw; p.hh = b.hh; } TARGETS.forEach((n, i) => {
      partAt(o,n,p.parts[i]);
      p.hurt[i] = e.wounds[n] || 0;
    });
  }
  see() { const t = this.now - (LATE[0] - LATE[1] * this.skill + TIRED_LATE * this.f.man.fatigue); let best = this.pics[this.last]; for (let i = 0; i < KEEP; i++) { const p = this.pics[(this.last + KEEP - i) % KEEP]; if (p.t < -1) break; best = p; if (p.t <= t) break; } return best; }

  // ---- each step
  think(dt) {
    const f = this.f, o = f.order; this.now += dt; this.dt = dt; if (!this.prior) this.meet(); this.look(dt); const s = this.see(), m = f.man, lag = this.now - s.t, ex = s.x + s.vx * lag * 0.7, ez = s.z + s.vz * lag * 0.7, d = Math.hypot(ex - m.x, ez - m.z); this.s = s; this.d = d; this.ex = ex; this.ez = ez; this.lag = lag;
    const away = (s.vx * (ex - m.x) + s.vz * (ez - m.z)) / (d || 1); this.flees = clamp(this.flees + (away > 0.45 && d > f.reach() ? dt * 0.4 : -dt * 0.4)); this.quiet += dt; this.nextT -= dt; this.modeT -= dt; this.threat -= dt; this.calm -= dt; o.dash = o.bash = o.yield = o.cover = o.strike = o.net = false; o.side = 0; o.line = null;
    this.feel(dt); this.watch(s, d); this.rhythm(s, d); this.temperament(dt, d); this.strike(dt, o); this.stir(dt, s, d); if (!this.plan) this.carry(dt, o, s, d); if (!this.plan && !this.idea && f.state === 'free' && this.nextT < 0) this.choose(s, d);
    if (this.offer && this.temper !== 'bait' && this.now > this.offerT) this.offer = 0; this.shield(o, d); this.feet(dt, o, d); if (f.nets) this.fisher(dt, o, s, d); if (f.foe.nets) this.prey2(dt, o, s, d); this.gaze(dt, o);
  }
  // ---- the net, for the man who has it
  fisher(dt, o, s, d) {
    const f = this.f, N = f.nets, st = N.state, k = this.wit; this.netT -= dt; if (this.net && f.state !== 'cast') this.net = null;
    if (f.state === 'cast') { const n = this.net; if (n && !N.gone) { n.t += dt; o.net = n.t < n.hold; if (s.state === 'dash' && n.t < n.hold && rnd() < k * 6 * dt) n.hold = Math.min(0.85, n.t + 0.35); } return; } // he waits when the other jumps too soon
    const safe = d > f.foe.reach() + CAST.safe; if (f.state === 'haul') { if (d < f.foe.reach() + 0.45 || (s.state === 'drive' && d < f.foe.reach() + 0.8)) { this.leap = [this.turn * rnd(0.1, 0.8), -1]; o.dash = true; this.set('out', 0.6); this.netT = rnd(0.8, 2); } return; }
    if (s.caught && !this.had) { this.had = true; this.guard = null; this.drop(); this.go('press', 2.5); this.set('in', 1.8); this.chance = this.now + 1.8; this.nextT = 0.05; } else if (!s.caught) this.had = false;
    if (f.state !== 'free' || f.busy > 0 || this.plan || this.idea || this.netT > 0) return;
    if (st === 'held') { if (d < CAST.near || d > CAST.far || f.breath < 25 || s.caught) return; const ripe = s.tired > 0.6 || s.state === 'back' || s.reel ? 2.2 : 1; if (rnd() < CAST.rate * ripe * this.spirit * dt * 2) { this.net = { t: 0, hold: rnd() < 0.35 ? rnd(0.3, 0.75) : 0.03 }; const e = 0.05 + 0.16 * (1 - this.skill); this.aside = rnd(-e, e); o.net = true; this.guard = null; this.netT = rnd(...CAST.lull); } }
    else if (/lies|haul/.test(st) && safe && rnd() < CAST.haul * (s.reel || s.state === 'back' ? 2 : 1) * dt) { o.net = true; this.guard = null; }
  }
  // ---- the net, for the man it is meant for
  prey2(dt, o, s, d) {
    const f = this.f, k = this.wit, c = f.caught, was = this.sawNet; this.sawNet = s.net;
    if (c) { this.drop(); this.leap = null; if (!this.under) { this.under = true; this.calmT = rnd(0.1, 0.5) * (1.4 - k); } o.right = o.forward = 0; o.dash = o.bash = o.strike = false; const danger = /draw|hold|drive/.test(s.state) && d < f.foe.reach() + 0.6; o.cover = !c.tearing; this.pitch = danger && s.line === 'low' ? -0.35 : 0; this.calmT -= dt * (danger ? 0.4 : 1); if (this.calmT < 0 && !c.tearing) { o.dash = true; this.calmT = 0.12; } return; }
    this.under = false; if (this.round > 0) { this.round -= dt; if (!this.plan) { o.right = this.turn; o.forward = 0.2; } }
    if (s.net === 'swing' && was !== 'swing' && rnd() < 0.25 + 0.7 * k && d < 4.6) { this.round = 0.7; if (rnd() < 0.3) this.turn = -this.turn; this.read = true; } // the arm goes back: he moves off the line
    if (s.net === 'fly' && was !== 'fly' && f.state === 'free' && f.busy <= 0 && rnd() < 0.15 + 0.75 * k) { if (rnd() < 0.72) this.leap = [this.turn, rnd(-0.1, 0.5)]; else this.raise('over', 0.6); }
    if (/lies|haul/.test(s.net) && !/lies|haul/.test(was)) { this.go('press', 3); this.chance = this.now + 0.8; this.set('in', 1.4); this.nextT = Math.min(this.nextT, 0.2); } // no net in his hand: now or never
  }
  // what his own body tells him
  feel(dt) {
    const f = this.f, S = this.style; if (f.strength < this.known - 1.5) { this.hurt = 1; this.guard = null; this.drop(); this.set('out', rnd(0.4, 1)); this.go(rnd() < 0.6 ? 'pause' : 'bait'); this.nextT = rnd(0.25, 0.6); } this.known = f.strength; this.hurt = Math.max(0, this.hurt - dt * 0.25);
    const cap = Math.min(100, f.wind + 25), low = Math.min(S.rest - 8 + 20 * this.skill, cap * 0.6); if (!this.resting && f.breath < low) { this.resting = true; this.fresh = rnd(14, 30); this.go('pause', 1); } else if (this.resting && f.breath > Math.min(cap * 0.85, low + this.fresh)) this.resting = false;
    const [hits, blocked, missed] = this.tally, T = f.stats, n = this.said?.idea; // steel in flesh, steel on wood, nothing at all: his hand knows it, and he remembers which idea it was
    if (T.hits > hits && n) this.luck[n] = Math.min(2.2, (this.luck[n] ?? 1) * 1.4); if (T.blocked > blocked) { if (n) this.luck[n] = Math.max(0.35, (this.luck[n] ?? 1) * 0.88); const c = OPENS[this.said?.line], g = this.said?.hold > HEAVY && this.said.line !== 'hook' ? -1 : 1; if (c) this.moved = { until: this.now + 0.55, ac: c[0] * g, up: c[1] * g, line: this.said.line }; } if (T.missed > missed) { this.lost = this.now; if (f.line === 'bash') { this.idea = this.plan = null; this.spent2(); } } /* a shove into the air: he stumbles on */ if (T.missed > missed && n) this.luck[n] = Math.max(0.35, (this.luck[n] ?? 1) * 0.8); this.tally = [T.hits, T.blocked, T.missed];
    for (const q in this.luck) this.luck[q] += (1 - this.luck[q]) * dt * 0.03; const u = 1 - Math.exp(-dt / (FORGET[0] + FORGET[1] * this.wit)); for (const q in this.habit) this.habit[q] += (this.prior[q] - this.habit[q]) * u; for (const a in this.after) for (const b in this.after[a]) this.after[a][b] *= 1 - u;
    if (f.reel > this.reeled + 0.3 && f.strength >= this.known) { this.caught = Math.min(3, this.caught + 1); if (n) this.luck[n] = Math.max(0.3, (this.luck[n] ?? 1) * 0.6); this.drop(); } this.reeled = Math.max(0, f.reel); this.caught = Math.max(0, this.caught - dt / 25); // his quick blows are turned aside: he holds them back or shows them first
    const felt = f.foe.stats.blocked; if (felt > this.felt && T.parried === this.parries && f.state === 'free' && !this.idea?.i) { const w = !!this.wise; if (f.breath > 14 && rnd() < (w ? 0.35 + 0.6 * this.wit : 0.1 + 0.3 * this.wit)) { this.turnedAt = this.now; this.chance = this.now + 0.6; this.nextT = rnd(0.02, 0.12) * (1.3 - this.skill); this.guard = null; this.drop(); } } this.felt = felt; // the blow thuds on his board: now it is his turn
    if (T.parried > this.parries) { if (rnd() < 0.1 + 0.9 * this.wit) { this.turnedAt = this.now; this.wide = this.now + 0.75; this.chance = this.now + 0.7; this.nextT = rnd(0, 0.16) * (1.3 - this.skill); this.guard = null; this.drop(); } } this.parries = T.parried; // he feels it in his arm when the other's blow slides off
    if (f.state === 'drive') { this.quiet = 0; this.loaf = 0; }
  }
  // the other man's shoulders heave and his own do not: now
  get scent() { return clamp((this.s.tired - this.f.man.fatigue - 0.12) * 2.5, 0, 1) * (0.3 + 0.9 * this.wit); }
  get spirit() { // how much he wants to strike: wounds make him careful, the last strength makes some men wild, the house and long waiting push him on
    const f = this.f, w = 1 - f.strength / 100, wild = this.heart > 1.05 && f.strength < 35 ? 0.5 : 0; return clamp((1 - 0.45 * w + wild - 0.4 * this.hurt) * this.heart * (0.75 + 0.5 * this.mood) + clamp((this.quiet - 2) * 0.55, 0, 2.5) + this.scent, 0.15, 3);
  }
  set(mode, t) { this.mode = mode; this.modeT = t; this.path.length = 0; this.stand = Math.min(this.stand, 0.05); }
  drop() { this.idea = null; this.plan = null; }

  // ---- moods: a fight has a rhythm
  go(temper, t = rnd(...MOODS[temper].t)) { this.temper = temper; this.temperT = t; this.offer = 0; if (temper === 'bait' && this.f.man.modeL === 1 && this.skill > 0.35 && rnd() < 0.3 + 0.5 * this.wit) this.offer = rnd() < 0.5 ? 'cutR' : 'cutL'; } // offer: he leaves that side open on purpose
  temperament(dt, d) {
    const f = this.f, S = this.style, was = this.temper; let w0 = 1; this.temperT -= dt; if ((this.prey || this.scent > 0.5) && !this.resting && was === 'pause') this.temperT = Math.min(this.temperT, 0.2); if (this.quiet > 2.6 && f.breath > 45 && !this.resting && (was === 'pause' || was === 'bait')) { this.temperT = Math.min(this.temperT, 0.3); w0 = 0.15; } // nobody takes the bait, nobody comes: then he goes himself
    if (this.temperT < 0 && !this.plan && !this.idea && !this.resting) {
      const M = S.moods, tired = clamp((60 - f.breath) / 40), w = { feel: M.feel, press: M.press * (0.6 + 0.8 * this.mood) * (1 - 0.8 * tired) * (this.prey ? 3 : 1 + 1.5 * this.scent) * (this.hurt > 0.3 ? 0.4 : 1), bait: f.man.modeL === 1 ? M.bait * (0.35 + this.wit) * (this.sureOf().sure > 0.4 ? 1.6 : 1) : 0, pause: M.pause * (1 + 2 * tired) * (this.prey ? 0.1 : 1 - 0.7 * this.scent) }; w[was] *= 0.25; w.bait *= w0; w.pause *= w0;
      this.go(pick(Object.entries(w))); if (was === 'pause' && this.temper !== 'pause' && f.breath > 40 && rnd() < 0.3 + 0.3 * this.mood) { this.go('press'); if (this.knows('sudden') && d < f.reach() + 1.5) this.start('sudden'); }
    }
    // standing about where he can be hit, for no reason: a man does not do that for long
    const near = d < Math.max(f.foe.reach(), f.reach()) + 0.35, idle = near && !this.plan && !this.guard && f.state === 'free' && this.temper !== 'bait' && Math.hypot(f.man.vx, f.man.vz) < 0.3 && !busy(this.s.state); this.loaf = idle ? this.loaf + dt : Math.max(0, this.loaf - dt * 2);
    if (this.loaf > this.patience) { this.loaf = 0; this.patience = rnd(...LOAF); if (this.resting || this.temper === 'pause' || f.breath < 25) this.set('out', rnd(0.6, 1)); else if (!this.idea) this.think2(this.s, d); }
  }

  // Two men who get their breath back still talk with their bodies: now and then something happens that can be seen
  stir(dt, s, d) {
    const f = this.f; if (f.attacking || busy(s.state) || this.plan || this.idea || f.state !== 'free' || f.busy > 0 || f.dashT > 0 || f.caught) { this.still = 0; return; } if ((this.still += dt) < this.fuse || this.guard || this.now < this.gape) return;
    const k = this.skill, r = f.foe.reach(), L = this.style.talk ?? {}, w = [['threat', (L.threat ?? 1) * (d > r - 0.1 ? 1 : 0.2)], ['round', L.round ?? 1], ['show', f.breath > 16 && d < r + 0.9 ? L.show ?? 1 : 0], ['open', f.man.modeL === 1 && k > 0.2 && d < r + 0.8 ? L.open ?? 1 : 0]], n = pick(w); this.still = 0; this.fuse = rnd(...STIR); this.did = n; f.stirs = (f.stirs ?? 0) + 1; f.stir = n;
    if (n === 'threat') { this.set('stir', 0.9); const go = d > r + 0.7 ? 0.5 : 0.3; this.path.push([0, 1, go], [0, 0, 0.1], [this.turn * 0.4, -1, d > r + 0.7 ? 0.25 : 0.35]); this.stand = 0; } else if (n === 'round') { this.turn = -this.turn; this.set('stir', 1.4); this.path.push([this.turn, 0.1, rnd(0.45, 0.7)], [0, 0, 0.12], [this.turn, 0, rnd(0.3, 0.5)]); this.stand = 0; } else if (n === 'show') this.start('bluff', null, 'stir'); else { this.offer = rnd() < 0.5 ? 'cutR' : 'cutL'; this.offerT = this.now + rnd(0.9, 1.4); }
  }

  // ---- what the other man does, as far as he has seen it
  // what comes next from him, by what he has done: how often each line, and what followed the last one
  sureOf() { const h = this.habit, a = this.now - this.lastAt < 3 ? this.after[this.lastSeen] : null; let top = -1, line = 'thrust', sum = 0; for (const l in h) { if (l === 'bash') continue; const v = h[l] + 1.6 * (a?.[l] ?? 0); sum += v; if (v > top) { top = v; line = l; } } return { line, sure: top / (sum || 1) }; }
  note(line) { // a blow he has seen begin
    if (line !== 'bash') { const from = isCut(line) ? BLOWS[line].from : line, q = this.run; if (from === q.from) { q.n = Math.min(5, q.n + 1); q.line = line; } else if (q.n >= 3) q.n -= 2; else this.run = { from, line, n: 1 }; } // the same again?
    const t = this.s.t; for (const n in this.habit) this.habit[n] *= 0.93; this.habit[line] = (this.habit[line] ?? 0) + 1; if (this.lastSeen && t - this.lastAt < 3) { const a = (this.after[this.lastSeen] ??= {}); a[line] = (a[line] ?? 0) + 1; } this.lastSeen = line; this.lastAt = t;
  }
  // He has seen through him: the line he will strike again, or null. Blows from elsewhere, or a while without any, and he is no longer sure: so the player can teach him a habit and break it
  get wise() { const q = this.run, k = this.skill; return this.now - this.lastAt < TELLS && q.n >= Math.round(WISE[0] - WISE[1] * k) + (k < 0.4 ? 2 : 0) ? q.line : null; }
  arm(t) { // an arm goes back: is there a beat in it?
    const B = this.beats; if (B.length && t - B[B.length - 1] > 4) B.length = 0; B.push(t); if (B.length > 4) B.shift(); this.beat = null; if (B.length < 3) return; const g = B.slice(1).map((v, i) => v - B[i]), m = g.reduce((a, b) => a + b, 0) / g.length, off = Math.max(...g.map((v) => Math.abs(v - m))) / m; if (off < 0.16 && m > 0.6 && rnd() < 0.25 + 0.75 * this.wit) this.beat = { at: t + m, gap: m };
  }
  rhythm(s, d) { // the same time between blows: he is ready before the arm moves
    const b = this.beat, f = this.f; if (!b || this.now < b.at - 0.12) return; this.beat = null; if (this.plan || f.state !== 'free' || d > f.foe.reach() + 0.7 || f.breath < 15) return; const { line } = this.sureOf(), r = rnd(); f.told = 'beat';
    if (r < 0.3 && d < f.reach() + 0.2) { const p = this.best(s, d, true); if (p.open > 0.4) { this.drop(); this.start('single', p, 'beat'); return; } } if (r < 0.8 && f.man.modeL === 1) this.late(line, b.at + this.comes(line), 1); else { this.leap = [this.turn * rnd(0.2, 1), -1]; this.set('out', 0.4); this.chance = this.now + 0.9; this.nextT = 0.3; }
  }
  watch(s, d) {
    const f = this.f, S = this.style, e = f.foe, k = this.wit, st = s.state, was = this.saw, line = s.line, range = e.reach(line && line !== 'bash' ? line : undefined) + 0.95, near = d < range; this.saw = st;
    if (st === 'draw' && (was !== 'draw' || s.age < this.sawAge)) { this.arm(s.t); this.due = true; this.unread = true; if (near && f.state === 'free' && !this.plan) this.expect(s); else if (near && this.wise) this.due2 = this.now + 0.3; }
    if (this.due2 && f.state === 'free' && f.busy <= 0 && !this.plan) { if (this.now < this.due2 && busy(st) && this.wise) this.raise(this.wise, 0.4, { fresh: true, wise: true, guess: true }); this.due2 = 0; } // his own arm was away: the board comes as soon as it can this.sawAge = s.age; // the arm goes, nobody can say yet where
    if (line === 'bash' && st === 'drive' && was !== 'drive') { this.note('bash'); this.due = true; this.unread = false; }
    if (line && line !== this.sawLine && busy(st) && this.guard && !this.unread && line !== 'bash' && rnd() < 0.1 + 0.6 * k) this.raise(line, 0.35); // the blow turned in the air, and he saw it
    if (this.unread && line && busy(st)) { this.unread = false; this.note(line); } this.sawLine = line;
    if (this.due && !busy(st)) this.due = false; else if (this.due && near && line && this.now > this.gape) { this.due = false; this.answer(s, d); } // a man who draws far off and then comes in is answered when he is near
    if (st === 'hold' && this.guard) { if (s.age > this.guard.patience) { if (!this.guard.fooled) { this.guard.fooled = true; this.guard.until = this.now + rnd(0, 0.1); } } else this.guard.until = Math.max(this.guard.until, this.now + 0.2); } // an arm that stays back: at some moment he takes the shield away too soon
    if (st === 'drive' && was !== 'drive' && line !== 'bash') { if (this.guard) { const g = this.guard; if (g.wait) { g.wait = false; g.from = this.now; } g.until = this.now + 0.24; } else if (near && f.state === 'free' && !this.plan && rnd() < 0.35 + 0.5 * k) this.raise(line ?? this.sureOf().line, 0.25); }
    if ((was === 'draw' || was === 'hold') && st === 'free' && this.guard) { this.guard.until = Math.min(this.guard.until, this.now + rnd(0.05, 0.35) * (1.4 - k)); this.nextT = Math.min(this.nextT, rnd(0.1, 0.4)); } // it was a feint
    const comes = -((s.vx * (s.x - f.man.x) + s.vz * (s.z - f.man.z)) / (d || 1)); if (S.stop && this.now > this.fell && this.nextT < 0.3 && f.state === 'free' && !this.plan && comes > 0.6 && d < f.reach() + 0.5 && d > f.reach() - 0.5 && this.now > (this.stopT ?? 0)) { // the point meets him on his way in; nearer, the shaft sweeps him off
      this.stopT = this.now + 1.8; const shut = S.shy && rnd() < 0.8 * k && this.best(s, d).open < 0.4; /* against a closed board he gives ground instead */ if (!shut && rnd() < S.stop * 1.55 * k) { this.drop(); return this.start(this.knows('sweep') && d < f.reach() - 0.3 && rnd() < 0.6 ? 'sweep' : S.shy ? 'poke' : k > 0.4 ? 'riposte' : 'single', null, 'stop'); } if (d < e.reach() + 0.35 && rnd() < S.void) { this.leap = [this.turn * rnd(0.2, 1), -1]; this.set('out', 0.5); } }
    if (S.shy && this.now > this.fell && !this.plan && f.state === 'free' && f.dashWait <= 0 && f.breath > 28 && d < e.reach() + 0.2 && st !== 'back' && !s.reel && rnd() < (0.02 + 0.1 * k) * 60 * this.dt * S.shy) { this.drop(); this.leap = [this.turn * rnd(0.1, 0.9), -1]; this.set('out', 0.5); this.chance = this.now + 0.9; this.nextT = 0.25; } // a long weapon is of no use so near
    // he sees an opening: the other's blow is spent, or he reels
    const reel = s.reel && !this.sawReel; this.sawReel = s.reel; if ((reel || (st === 'drive' && was !== 'drive' && this.guard) || (st === 'back' && was !== 'back')) && !this.plan && f.breath > 12 && rnd() < (reel ? 0.1 + 0.9 * k : s.whiff ? WHIFF[0] + WHIFF[1] * k : 0.34 - 0.2 * k + (line === 'bash' ? 0.4 : 0) + (this.temper === 'bait' ? 0.35 * k : 0))) { this.nextT = Math.min(this.nextT, st === 'drive' ? 0.1 : rnd(0, 0.06)); this.chance = this.now + (reel ? 0.7 : 0.45); }
  }
  raise(line, t, o = {}) { if (this.now < this.gape) return; const j = (1 - this.skill) * 0.3, g = this.guard; this.guard = { from: g && !o.fresh ? Math.min(g.from, this.now) : this.now, until: this.now + t, pitch: this.high(line) + rnd(-j, j), side: line === 'low' && this.f.foe.man.fork ? ACROSS : this.at(line) + rnd(-j, j), patience: rnd(0.25, 0.5) + 0.55 * this.wit, line, ...o }; }
  // a small board far to the side leaves its own arm bare
  high(line) { return HIGH[line]; }
  at(line) { const l = this.f.leans ?? 0; return SMALL[line] !== undefined && this.f.kind.shieldWeight < 5 ? clamp(SMALL[line] - l, line === 'cutR' ? -0.2 : -1, line === 'cutL' ? 0.2 : 1) : AT[line]; } // leans: the arm remembers the last blows and stands to that side by itself
  // The board comes at the last moment, on the side where the blade is going to be. at: when he thinks it arrives
  late(line, at, sure) { const e = 0.03 + 0.1 * (1 - this.skill), from = Math.max(this.now, at - AHEAD + rnd(-e, e) * (1.2 - 0.4 * sure)); this.raise(line, 0.5, { fresh: true, from, until: from + 0.35, late: true }); }
  // The arm moves and he does not know yet where to: he goes by what this man usually does
  // Only commit to a sequence after seeing the same transition twice.
  // Existing memory decay lets a feint or a new pattern break the read.
  followUp() {
    if (this.now-this.lastAt>1.45 || this.skill<.35) return null;
    const counts = this.after[this.lastSeen];
    let best = null, total = 0, peak = 0;
    for (const line in counts) {
      total += counts[line];
      if (counts[line]>peak) { best=line; peak=counts[line]; }
    }
    return peak>=1.55 && peak>total*.63 && HIGH[best]!==undefined ? best : null;
  }
  expect(s) { const f = this.f, k = this.wit, sees = this.wise; if (sees && !this.guard?.late) { // the same again: he was waiting for it
      const q = rnd(); if (f.man.modeL !== 1 || (q < 0.12 && this.d < f.reach() + 0.25)) { if (q < 0.4 && this.d < f.reach() + 0.25) { this.drop(); return this.start('riposte', this.best(s, this.d, true), 'wise'); } if (f.dashWait <= 0 && f.breath > 20) { this.leap = [isCut(sees) ? rnd(-0.3, 0.3) : this.turn, -1]; this.set('wait', 0.4); this.chance = this.now + 1; this.nextT = 0.22; } return; }
      this.drop(); if (rnd() < 0.15 + 0.4 * k) this.late(sees, s.t + this.comes(sees) - (f.kind.shieldWeight < 5 ? 0.06 : 0.02), 1.6); else this.raise(sees, 0.5, { fresh: true }); if (this.guard) this.guard.guess = this.guard.wise = true; return; }
    if (f.man.modeL !== 1 || this.guard?.late) return;
    const next = this.followUp();
    if (next && rnd()<.78*k) {
      this.raise(next,.32,{fresh:true});
      return;
    }
    const { line, sure } = this.sureOf(); if (sure > 0.42 && rnd() < k * 0.65) { this.late(line, s.t + this.comes(line), 1); if (this.guard) this.guard.guess = true; return; } if (rnd() < 0.15 + 0.55 * k * clamp((sure - 0.2) * 2.5) + (s.t - this.lastAt < 1 ? 0.25 : 0)) this.raise(sure > 0.3 ? line : 'thrust', 0.35, { guess: true }); }
  // he knows the line: board, ground, or a blow of his own
  answer(s, d) {
    if (this.guard?.wise && this.guard.line === s.line) return;
    const f = this.f, k = this.wit, S = this.style, tired = f.man.fatigue, bash = s.line === 'bash', { line: best, sure } = this.sureOf(), usual = best === s.line && sure > 0.36, offered = this.offer === s.line; if (rnd() > 0.24 + 0.74 * k - 0.2 * clamp(tired - 0.5) + (usual || offered ? 0.15 : 0)) return; // he did not notice
    let line = bash ? 'thrust' : s.line; if (!bash && rnd() > 0.36 + 0.6 * k + (usual || offered ? 0.25 : 0)) line = rnd() < sure ? best : pick(LIKE[s.line].map((l) => [l, 1])); // or saw it wrongly
    if (this.plan) { const own = f.state; if ((own === 'draw' || own === 'hold') && rnd() < 0.15 + 0.7 * k) { this.drop(); this.cut = true; } else return; }
    const far = f.foe.reach(bash ? undefined : s.line) + 0.15 - d, known = usual ? 0.25 * k : 0, wide = isCut(s.line), w = [['board', f.man.modeL > 0 ? S.board : 0.02], ['void', S.void * (f.breath < 45 ? 1 - 0.7 * k : 1) * (wide ? 1.3 : 1) + (far < 0.05 ? 0.3 : 0) + (bash ? 1 : 0)], ['slip', (S.slip + known * 0.5) * (wide ? 0.3 : 1) + (bash ? 0.6 : 0)], ['hit', (S.hit * (this.far ? 0.3 + 0.8 * k : 1.3 - k) * (this.far && wide ? 1.5 : 1) + known * 0.5) * (s.age > 0.3 ? 2 : 1)], ['shove', d < f.least() + 0.45 && f.has('bash') ? S.shove : 0]];
    const n = f.breath < 20 || offered ? 'board' : pick(w); this.threat = 0.5; if (n !== 'board') this.idea = null; // nobody slips out of a wide cut by a step to the side
    if (n === 'board') { this.board(line, s, usual, offered); if (d < f.foe.reach() - 0.1 && rnd() < 0.2) this.set('out', 0.5); } else if (n === 'void') { this.leap = [rnd(-0.4, 0.4), -1]; this.set('out', 0.5); this.raise(line, 0.4); this.chance = this.now + 0.9; this.nextT = 0.25; } else if (n === 'slip') { this.leap = [rnd() < 0.8 ? -1 : 1, rnd(-0.1, 0.35)]; this.raise(line, 0.4); this.chance = this.now + 0.9; this.nextT = 0.2; }
    else if (n === 'hit') this.start('riposte', this.best(s, d, true), 'hit'); else this.start('shove', null, 'close');
  }
  board(line, s, usual, offered) { // up at once, or held back until the blade comes
    if (this.guard?.late && this.guard.line === line) return; const k = this.wit, p = this.style.late * (0.03 + 0.6 * k ** 3 + (usual ? 0.55 * k * k + 0.08 : 0) + (offered ? 0.35 : 0)); if (rnd() > p) return this.raise(line, 0.45); const hold = s.state === 'hold', at = s.t - s.age + (s.t - this.lastAt < 0.05 && this.beats.length > 1 && s.t - this.beats[this.beats.length - 2] < 0.75 ? Math.max(COMES.flow, this.f.foe.windup ? this.comes(line) : 0) : this.comes(line));
    if (hold && this.lag < 0.2) return this.raise(line, 0.9, { fresh: true, wait: true, from: Infinity, late: true }); this.late(line, hold ? this.now : at, usual ? 1 : 0);
  }

  // ---- choice of a blow
  // How far beside the board a blow of this line to this place passes, in metres (below 0: into the board). He counts in where his own last cut has carried it
  gap(s, line, i) {
    const m = this.f.man, c = Math.cos(m.yaw), n = Math.sin(m.yaw), mv = this.moved && this.now < this.moved.until ? this.moved : null, open = this.now < this.wide || s.reel ? 0.2 : s.state === 'back' ? 0.1 : 0, w = open + (mv?.ac ?? 0), h0 = (mv?.up ?? 0) - open * 0.6, q = s.parts[i], h = s.parts[HEAD], a = this.from[line] ?? this.from.thrust, px = m.x - a[0] * c + a[2] * n, py = m.y + a[1], pz = m.z + a[0] * n + a[2] * c;
    if (i !== HEAD && i > 0 && !isCut(line)) { const x = q[0] - px, y = q[1] - py, z = q[2] - pz, t = clamp(((h[0] - px) * x + (h[1] - py) * y + (h[2] - pz) * z) / (x * x + y * y + z * z)); if (Math.hypot(px + x * t - h[0], py + y * t - h[1], pz + z * t - h[2]) < 0.17) return HELMET; } // his head is in the way
    if (!s.board) return 0.2; const d0 = (px - s.c[0]) * s.n[0] + (py - s.c[1]) * s.n[1] + (pz - s.c[2]) * s.n[2], d1 = (q[0] - s.c[0]) * s.n[0] + (q[1] - s.c[1]) * s.n[1] + (q[2] - s.c[2]) * s.n[2]; if (d0 * d1 >= 0) return 0.2; const t = d0 / (d0 - d1), x = px + (q[0] - px) * t - s.c[0], y = py + (q[1] - py) * t - s.c[1], z = pz + (q[2] - pz) * t - s.c[2];
    return Math.max(Math.abs(x * s.ac[0] + y * s.ac[1] + z * s.ac[2] - w) - s.hw, Math.abs(x * s.up[0] + y * s.up[1] + z * s.up[2] - h0) - s.hh) - a[3]; // w: a man who reels is about to lose his shield to the left and down
  }
  // he aims at that half of the mark which is farther from the board
  beside(s, q) { return s.board && (s.reel || this.now < this.wide) && (q[1] - this.f.man.y) < 1.4 ? clamp(((q[0] - s.c[0]) * s.ac[0] + (q[1] - s.c[1]) * s.ac[1] + (q[2] - s.c[2]) * s.ac[2]) * 4, -1, 1) * 0.12 * (0.2 + 0.8 * this.skill) : 0; }
  best(s, d, quick = false, lines = null, parts = null, on = false) {
    const f = this.f, K = f.foe.kind, S = this.style, mine = this.lines; let L = lines ? mine.filter((l) => lines.includes(l)) : mine; if (on && f.flows) L = L.filter((l) => f.flows(l) || !f.window); if (!L.length) L = mine; let best = null, top = -1; const gap = !this.far && (this.now < this.wide || s.reel);
    for (const line of L) { const r = f.reach(line) + 0.35, [lo, hi] = HEIGHT[line], harm = BLOWS[line]?.harm ?? 34; for (let i = 0; i < TARGETS.length; i++) {
      const n = TARGETS[i], high = s.parts[i][1] - f.man.y; if (high < lo || high > hi) continue; const g = this.gap(s, line, i), open = clamp((g + 0.02) / 0.06), fits = !parts || parts === 'board' || parts.includes(i) ? 1 : 0.25;
      const exploit = 1+this.skill*open*((s.hurt?.[i] || 0)*.62 +
        (s.whiff && line==='thrust' ? .48 : 0));
      const v = exploit * fits * ((line === 'over' || isCut(line)) && (s.state === 'back' || s.state === 'drive') ? 1.1 : 1) * (g === HELMET ? 1 - (K.armour.head ?? 0) : 1) * harm * PLACE[n] * (1 - Math.max(K.armour[n] ?? 0, K.galerus && /^(head|neck|armL)$/.test(n) && !/left|down/.test(BLOWS[line]?.from) ? 0.5 : 0)) * (isCut(line) ? 1 : SURE[n] ?? 1) * (BOARD + open) * (S.like[line] ?? 1) * (high < 0.75 ? S.legs ?? 1 : 1) * (d > r ? 0.6 : 1) * (this.said?.line === line && !gap ? 0.75 : 1) * (gap ? 1 + ((GAPE_AT[line] ?? 0.8) - 1) * this.skill : 1) * rnd(0.15 + 0.6 * this.skill, 1); if (v > top) { top = v; best = { line, i, open: g === HELMET ? 0 : open, v, g }; } } }
    best ??= { line: L[0], i: 1, open: 0, v: 0 }; if (quick) best.quick = true; return best;
  }
  mine(d) { const n = this.style.own; return !this.knows(n) || (IDEAS[n].covered && this.f.man.modeL !== 1) || (n === 'hunt' && d > this.f.least() + 1) ? (this.knows('onetwo') ? 'onetwo' : 'poke') : n; }
  knows(n) { return (this.style.ideas[n] ?? 0) > 0 && IDEAS[n].from <= this.skill; }
  think2(s, d, why = 'fire') { // which idea now
    const f = this.f, L = this.lines, b = this.best(s, d), shut = b.open < 0.4, k = this.skill, near = d < f.reach() + 0.3, w = []; for (const n in this.style.ideas) { const I = IDEAS[n]; if (I.from > k || n === 'sudden') continue; if ((n === 'hook' && !L.includes('hook')) || (/shove|hunt/.test(n) && !f.has('bash')) || (/aside|rim|lift|flurry|beat|sweep|sides|change/.test(n) && !L.some(isCut)) || (/aside|flurry|sides|sweep|onetwo|angle/.test(n) && !L.includes('cutL')) || (/rim|beat/.test(n) && !L.includes('cutD')) || (n === 'lift' && !L.includes('cutU'))) continue;
      const raw = n === 'rake' ? clamp(1.3 - 1.7 * k, 0, 1) * 2.4 : n === 'single' ? (k < 0.4 ? 1.1 : 0.4 - 0.25 * k) : n === 'heavy' ? 1.2 - 0.75 * k : 1, tired = clamp((45 - f.breath) / 30), many = /flurry|rake|sudden|shove|hunt/.test(n) ? 1 - 0.8 * tired : 1; w.push([n, this.style.ideas[n] * raw * many * (shut ? I.shut ?? 0.7 : n === 'single' ? 1.8 : 1) * (s.board || !I.shut ? 1 : 0.35) * (n === this.pet.idea ? 1.4 + 1.6 * (1 - k) : 1) * (n === this.lastIdea ? 1 - 0.65 * k : 1) * (this.luck[n] ?? 1) ** (0.4 + k) * (/high|heavy|sides/.test(n) ? (1 + this.caught * 0.3 * k) * (s.board && s.cover > 0.4 ? 1 : 0.8) : 1) * (n === 'shove' ? (d < f.least() + 0.6 ? 1.5 : 0.6) : 1)]); }
    if (!w.length) w.push(['single', 1]); const n = pick(w); if (n === 'single' && shut && near && this.quiet < 5 && rnd() < 0.75 * k) return false; return this.start(n, n === 'single' ? b : null, why); // a good man seldom wastes breath on a closed shield
  }
  start(n, first = null, why = 'fire') { // first: a blow he has already chosen
    this.f.reason = why; this.f.idea = n; this.f.ideas = (this.f.ideas ?? 0) + 1; this.lastIdea = n; const steps = IDEAS[n].steps(this.skill, this); if (first) steps[0].pick = first; this.idea = { n, steps, i: 0, t: 0, by: rnd(1.4, 2.4), why, sharp: why !== 'fire' }; return true;
  }
  // the idea goes on from step to step; between two blows, and on the way in
  carry(dt, o, s, d) {
    const I = this.idea, f = this.f, k = this.skill; if (!I) return; if (this.guard && !I.sharp && !this.guard.guess) { I.t += dt * 0.3; if (I.t > I.by) this.idea = null; return; } I.t += dt; const p = I.steps[I.i]; if (!p) { this.idea = null; return this.spent2(); } if (I.t > I.by + (I.i ? 0.2 : 0)) { this.idea = null; if (I.i) this.spent2(); return; }
    if (p.go) { if (f.state !== 'free') return; this.idea = null; this.set('out', p.go[2]); this.path.push([...p.go]); this.settle(0.6); return; }
    if (p.dash) { if (f.state !== 'free' || f.busy > 0) return; this.leap = p.dash; I.i++; I.t = 0; I.by = 0.8; if (p.dash[1] < 0) { this.idea = null; this.set('out', 0.5); this.settle(0.5); } return; }
    if (p.walk) { if (f.state !== 'free' || f.busy > 0) return; if (!p.going) { p.going = true; this.set('round', p.walk[2] + 0.2); this.path.push([...p.walk]); this.stand = 0; I.by += p.walk[2]; } else if (!this.path.length) { I.i++; I.t = 0.2; I.lead = 0; } return; }
    if (p.shove) { if (d < f.least() + 0.42) { if (f.state !== 'free' || f.busy > 0) return; this.bash = true; this.quiet = 0; I.i++; I.t = 0; I.by = 0.9; this.chance = 0; } else if (this.mode !== 'in') this.set('in', 1.2); return; }
    const line = p.line, r = p.pick ? f.reach(p.pick.line) : Math.max(...(line ?? this.lines).filter((l) => this.lines.includes(l)).concat(f.lines ? [] : this.lines).map((l) => f.reach(l)), f.reach() - 0.1); const hot = this.style.own === 'hunt'; /* only the hunter strikes at a man he may not reach */ if (d > r + (p.wide ? (hot ? 0.4 : 0.26) : p.see ? 0.06 : hot ? 0.26 : 0.15) + (hot ? 0.1 : 0.05) * (1 - k) + clamp(I.t - 0.5, 0, 1.5) * (hot ? 0.16 : 0.08)) { if (this.mode !== 'in') this.set('in', 1.4); if (I.t > 0.7 && !I.leapt && d > r + 0.4 && d < r + 1.2 && f.breath > 45 && f.state === 'free' && f.busy <= 0 && !this.guard) { I.leapt = true; if (rnd() < 0.3 + 0.3 * this.scent + (this.temper === 'press' ? 0.2 : 0) + (this.quiet > 3 ? 0.4 : 0)) this.leap = [0, 1]; } return; } // not there yet; the last piece at one bound
    if (!I.i && !I.sharp && I.t < (I.lead ??= rnd(0, 0.18))) return; const b = p.pick && I.t < 0.3 ? p.pick : this.best(s, d, false, line, p.at);
    // The approach above uses the longest available line. A short cut can
    // need one more step even after the point could reach. Preserve feints,
    // deliberate long attempts and the timing of an immediate counter.
    const reach = f.reach(b.line);
    if (!I.i && !I.sharp && !p.feint && !p.wide && !hot && d > reach + .08) {
      // The approach has a dead band. Put the desired distance inside
      // weapon range so we keep advancing until the stroke can land.
      I.closeTo = reach - .12;
      if (this.mode !== 'in') this.set('in', .8);
      return;
    }
    I.closeTo = null;
    if (!I.sharp && !I.i && !p.feint && p.at !== 'board' && !p.again && b.open < 0.4 && (I.watch = (I.watch ?? rnd(0.2, 0.9) * k) - dt) > 0) return; this.begin(b, p, I); // he waits a little for the gap
  }
  // his exchange is over: often he steps off and looks the other man over before the next one
  settle(k) { if (!this.prey && rnd() < k * (1.15 - 0.3 * this.mood) && this.temper !== 'press') this.go(rnd() < 0.55 ? 'pause' : 'bait'); this.nextT = Math.max(this.gape - this.now, rnd(0.15, 0.5)); }
  spent2() { const f = this.f, over = (this.now - this.lost < 0.5 && f.line !== 'hook') || this.said?.hold > HEAVY || this.said?.far; this.gape = this.now + (over ? Math.max(rnd(...OVER) + (f.reach() > 1.9 ? LONG_OVER : 0), rnd(...GAPE) * (1.45 - this.skill)) : rnd(...GAPE) * (1.25 - this.skill) * 0.35); this.fell = over ? this.gape : 0; if (over) { this.guard = null; this.due2 = 0; this.leap = null; this.settle(0.4); this.path.length = 0; this.stand = this.gape - this.now; this.mode = 'wait'; this.modeT = 1; return; } this.nextT = Math.max(this.nextT, this.gape - this.now); if (rnd() < this.style.retire && !this.prey) this.set('out', rnd(0.45, 0.9)); else this.set('wait', 0.5); this.settle(0.5); if (this.d < f.foe.reach() + 0.4 && rnd() < 0.25 + 0.7 * this.wit) { const { line } = this.sureOf(); this.raise(line, rnd(0.35, 0.8)); } } // a raw man stands and admires his blow
  choose(s, d) {
    const f = this.f, S = this.style, k = this.skill; this.nextT = rnd(0.1, 0.22); this.prey = s.tired > 0.82 || s.limp > 1.2; if (f.busy > 0) return; const open = this.now < this.chance, reach = f.reach() + 0.3;
    if (open) { if (d < reach + 0.15) { const reply = this.now - (this.turnedAt ?? -9) < 0.8, b = this.best(s, d, true); if (b.open < 0.4 && !(this.now < this.wide) && rnd() < 0.25 + 0.6 * k) return; this.chance = 0; if (!reply && !s.reel && !s.caught && rnd() < 0.3 + 0.4 * k) return rnd() < 0.45 ? this.start(this.mine(d), null, 'open') : this.think2(s, d, 'open'); return this.start(k > 0.35 ? 'riposte' : 'single', b, reply ? 'reply' : 'open'); } if (d < reach + 0.7 && this.mode !== 'in') this.set('in', 0.6); return; }
    if (this.guard || (this.wise && this.beat && this.now > this.beat.at - 0.75 && this.now < this.beat.at + 0.3)) return; if (this.quiet > 5.5 && f.breath > 16 && d < reach + 1) return this.start(k > 0.35 ? this.mine(d) : 'single', null, 'rest'); if (this.resting && !(this.prey && f.breath > 22)) { if (this.quiet > 2.8 && f.breath > (this.quiet > 4.5 ? 20 : 28) && rnd() < (this.quiet > 4.5 ? 0.3 : 0.13)) return this.start(k > IDEAS.bluff.from && rnd() < 0.45 ? 'bluff' : k > 0.35 ? this.mine(d) : rnd() < 0.5 && this.knows('poke') ? 'poke' : 'single', null, 'rest'); if (this.mode !== 'rest') this.set('rest', 3); return; } if (this.mode === 'rest') this.set('wait', 1); const M = MOODS[this.temper]; if (!M.fire) return;
    const rate = S.fire * 0.55 * M.fire * (/lies|haul/.test(s.net) ? CAST.bold : 1) * (f.foe.reach() > f.reach() + 0.4 ? INSIDE : 1) * this.spirit * (this.prey ? 2 : 1) * (d < reach ? 1.4 : 1); if (rnd() < rate * 0.16) this.think2(s, d);
  }
  // one blow of an idea begins
  begin(b, p, I) {
    const k = this.skill, f = this.f, e = (0.015 + 0.11 * (1 - k)) * (1 + f.man.fatigue); f.aimed = p.at === 'board' ? 'board' : TARGETS[b.i]; f.beside = b.g; f.reason = I.why; this.said = { line: b.line, idea: I.n, hold: p.hold ?? 0, far: !!(p.wide || p.flow) }; f.artful = p.feint ? ' feint' : p.lurk ? ' lurk' : p.hold ? ' hold' : p.turn ? ' turn' : p.behind ? ' behind' : p.flow ? ' flow' : ' quick';
    this.plan = { line: b.line, line0: b.line, i: p.at === 'board' && this.s.board ? ONBOARD : b.i, hold: p.hold ?? 0, feint: !!p.feint, lurk: !!p.lurk, turn: p.turn?.some((l) => this.lines.includes(l)) ? p.turn : null, to: p.to ?? null, see: !!p.see, turnAt: p.see ? rnd(0.38, 0.46) : rnd(0.1, 0.16), behind: !!p.behind && f.man.modeL === 1, up: 0, flow: !!p.flow, slip: rnd(0, 0.12) * (1 - k), t: 0, stage: 0 }; this.err = [rnd(-e, e), rnd(-e, e)]; this.guard = null; if (this.mode === 'wait') this.modeT = 0.3; I.i++; I.t = 0; I.by = 0.9;
  }
  strike(dt, o) {
    const p = this.plan, f = this.f, k = this.skill; if (this.cut) { this.cut = false; if ((f.state === 'draw' || f.state === 'hold') && !f.warned) o.cover = true; } if (!p) { if ((f.state === 'draw' || f.state === 'hold') && !f.warned) o.cover = true; return; } /* he breaks off: no blow comes that he has not told */ p.t += dt; o.line = p.line; const st = f.state;
    if (p.stage === 0) {
      if (st === 'draw' && p.pressed) { p.stage = 1; p.t = 0; o.strike = true; o.cover = p.behind; return; } if (p.t > 0.9) return this.drop();
      if (p.behind && (p.up += dt) < 0.12) { o.cover = true; return; } o.cover = p.behind; // the shield is up before the arm goes
      const ready = (st === 'free' && f.busy < 0.1) || (st === 'back' && p.flow && (f.window === undefined || f.window > 0)); if (!ready || (p.slip -= dt) > 0) return; p.pressed = p.pressed ? 0 : 1; o.strike = !!p.pressed; return; // pressed, and pressed again if it did not take
    }
    if (st === 'draw' || st === 'hold') {
      o.cover = p.behind; if (p.feint) { o.strike = true; if (p.t > 0.17) { o.cover = true; o.strike = false; this.plan = null; if (this.idea) { this.idea.t = -rnd(0, 0.12) * (1.4 - k); this.idea.lead = 0; this.idea.by = 0.8; } this.guard = null; } return; }
      if (p.turn && p.see && p.t > 0.32 && this.s.cover > 0.5) p.turnAt = Math.min(p.turnAt, p.t); // the board has answered
      if (p.turn && p.t > p.turnAt && f.breath > 8) { const b = this.best(this.s, this.d, false, p.turn, p.to); p.line = o.line = b.line; f.turned = (f.turned ?? 0) + 1; p.i = b.i; f.aimed = TARGETS[b.i]; p.turn = null; this.said.line = p.line; p.t = 0; } if (p.turn && f.breath > 8) { o.strike = true; return; }
      if (p.lurk) { // the arm stays back until he sees the shield sink again, or until he can wait no longer
        if (p.t > 0.3 + this.lag) { const s = this.s, [lo, hi] = HEIGHT[p.line]; let i = -1, top = 0.02; for (const j of [p.i, 1, 2, 0, 3, 4, 5, 6]) { if (j < 0) continue; const h = s.parts[j][1] - f.man.y; if (h < lo || h > hi || (f.foe.kind.armour[TARGETS[j]] ?? 0) > 0.5) continue; const g = this.gap(s, p.line, j); if (g > top) { top = g; i = j; } } if (i >= 0) { p.i = i; p.lurk = false; p.hold = 0; } } if (p.t > 0.95) { p.lurk = false; p.hold = 0; } o.strike = true; return; }
      if (p.due === undefined) { // he makes up his mind a moment before the arm goes, and his body tells it
        const m = f.man, lead = Math.max(0.03, NOW[0] + (NOW[1] - NOW[0]) * this.tells - (BLOWS[p.line]?.cut ? TUNE.cut.drive : TUNE.drive)), left = Math.max(st === 'draw' ? (f.top - m.t) / Math.max(0.2, m.speed) : 0, HAND + RAW * (1 - k) ** 2 * (p.flow ? 0.4 : 1) + (p.hold ? 0.2 + p.hold : 0) - p.t); if (left > lead) { o.strike = true; return; } p.due = p.t + lead; f.warn(lead); }
      o.strike = p.t < p.due; return;
    }
    if (st === 'drive') return; const I = this.idea; if (I && !I.steps[I.i] && !I.more && k > 0.4 && st === 'back' && f.breath > 38 && f.window > 0 && AFTER[f.line] && !(this.said?.hold > HEAVY) && this.now - this.lost > 0.3 && rnd() < 0.35 + 0.4 * k) { I.more = true; I.steps[I.i] = { line: AFTER[f.line], flow: true }; } // the blade lies well for another one
    const next = I?.steps[I.i]; this.plan = null; if (!next) { this.idea = null; if (st === 'back') this.spent2(); return; } // it is over: hit, stopped, or beaten off
    if (st !== 'back' || f.breath < 12 || (this.now - this.lost < 0.3 && f.line !== 'hook') || (next.flow && f.breath < 17 && rnd() < k)) { this.idea = null; return this.spent2(); }
    if (next.flow && (f.window === undefined || f.window > 0)) { I.lead = 0; this.begin(this.best(this.s, this.d, true, next.line, next.at, true), next, I); } // out of the one into the other
  }

  // ---- shield, feet, eyes
  shield(o, d) {
    const f = this.f, g = this.guard, S = this.style; if (this.bash) { this.bash = false; o.bash = true; return; } if (this.leap) { if (f.state === 'free' && f.busy <= 0) { o.dash = true; [o.right, o.forward] = this.leap; this.dashing = 0.3; } this.leap = null; }
    if (g && this.now > g.until) this.guard = null; else if (g) { this.pitch = g.pitch; o.side = clamp(g.side, -1, 1); if (!this.plan && this.now >= g.from) o.cover = true; if (!o.cover && this.offer && !this.plan) o.side = -AT[this.offer] * 0.8; return; }
    if (this.now < this.gape) { const wide = this.now < this.fell; o.side = wide ? 0 : 0.5; this.pitch = wide ? -0.5 : -0.1; return; } /* his board hangs, and he drags his arm back with a turned shoulder (SWUNG) */ if (this.plan || f.man.modeL !== 1 || f.attacking) return; const near = d < f.foe.reach() + 0.45, sees = near && this.wise; if (sees) { o.side = clamp(this.at(sees), -1, 1); this.pitch = this.high(sees); o.cover = f.breath > 40 && this.now % 1.6 < 0.7; return; } /* the board already stands where the blow will come: the player can see it */ if (this.calm < 0) { this.calm = rnd(0.5, 1.4); this.up = rnd() < S.guard * (1.25 - 0.75 * this.skill) * (this.resting ? 0.5 : 1) * (this.mode === 'in' ? 1.4 : 1) + (this.habit.bash > 1.5 ? 0.5 : 0); }
    // Between reads, shelter a wounded side. A low guard leaves the
    // head exposed and a high guard leaves the legs available.
    if (near && !this.offer && f.breath>13 && this.s.state!=='back') {
      const w=f.wounds, low=Math.max(w.thighL||0,w.thighR||0,w.shinL||0,w.shinR||0);
      const high=Math.max(w.head||0,w.neck||0,w.chest||0);
      const hurt=Math.max(low,high,w.belly||0,w.armR||0,w.armL||0);
      if (hurt>.32 && (this.up || this.now%1.35<.42+.32*this.skill)) {
        this.pitch = hurt===low ? -.33 : hurt===high ? .28 : hurt===w.belly ? -.16 : .06;
        o.side = .54*((w.armR||0)+(w.thighR||0)-(w.armL||0)-(w.thighL||0));
        o.side = clamp(o.side,-.7,.7);
        o.cover = true;
        return;
      }
    }
    o.cover = near && this.up; this.pitch = 0.02; if (this.idea && IDEAS[this.idea.n].covered && d < f.foe.reach() + 0.35) o.cover = true; else if (this.temper === 'bait' && near) { o.cover = !this.offer; if (this.offer) o.side = -AT[this.offer]; } else if (this.offer && this.now < this.offerT) { o.cover = false; o.side = -AT[this.offer]; } // one side is open, and he knows which
  }
  feet(dt, o, d) {
    const f = this.f, S = this.style; if ((this.dashing = (this.dashing ?? 0) - dt) > 0) return; o.right = o.forward = 0; if (Math.hypot(f.man.vx, f.man.vz) > 0.25) this.walked += dt; else this.walked = 0; if (this.walked > WALK && this.mode !== 'out' && !f.attacking && this.threat < 0 && !this.idea) { this.walked = 0; this.path.length = 0; this.stand = rnd(0.25, 0.6); }
    if (this.modeT < 0 && this.mode !== 'wait' && this.mode !== 'rest') this.set('wait', 1);
    if (this.plan?.see && f.attacking) { this.path.length = 0; o.forward = clamp((d - f.reach() + 0.12) * 4, 0, 1); return; } // while the arm shows one thing the feet bring him near enough for the other
    // A circling or retreating path can carry the point out of range
    // during the wind-up. Gather toward the chosen line before release.
    if (this.plan && (f.reach() > 1.9 || f.foe.reach() > 1.9) && !this.plan.feint && !this.said?.far && (f.state === 'draw' || f.state === 'hold')) {
      const room = f.line === 'low' ? .32 : .22;
      const gap = d - f.reach(f.line) + room;
      if (gap > -.1) {
        this.path.length = 0;
        o.forward = clamp(gap * 3, 0, .7);
        return;
      }
    }
    if (S.shy && !this.plan && f.state === 'free' && this.now > this.fell && d < f.foe.reach() + 0.35 + 0.3 * this.skill && this.path[0]?.[1] !== -1 && rnd() < (1 + 7 * this.wit) * dt) { this.path.length = 0; this.path.push([this.side(d) * rnd(0.3, 0.9), -1, rnd(0.35, 0.65)]); this.stand = 0; if (this.mode === 'in') this.mode = 'wait'; } // without a board he does not stand where he can be hit: he gives ground in a curve
    const p = this.path[0]; if (p) { if ((p[2] -= dt) < 0) { this.path.shift(); if (!this.path.length) this.stand = this.mode === 'in' ? (this.idea ? 0 : rnd(0, 0.12)) : this.mode === 'out' ? rnd(0.05, 0.25) : rnd(0.12, 0.75) * (this.prey || this.temper === 'press' ? 0.4 : this.temper === 'pause' ? 1.4 : 1); } else { o.right = p[0]; o.forward = p[1]; if (this.mode === 'in' && d < f.reach() + 0.02) o.forward = Math.min(0, p[1]); return; } }
    if (this.now < this.fell) return; // his own weight has carried him on: he stands and gathers himself
    if ((this.stand -= dt) > 0 && !(this.flees > 0.7) && !(this.mode === 'wait' && d < this.want() - (S.out > 0.55 ? 0.22 : 0.45))) return;
    if (this.flees > 0.7 && !this.resting && d > f.reach() + 0.1) { this.path.push([rnd(-0.15, 0.15), 1, rnd(0.45, 0.8)]); this.stand = 0; return; } const want = this.want(), off = d - want, pace = f.kind.pace * 0.85, q = rnd(0.8, 1), side = this.side(d), round = S.round * (this.temper === 'pause' ? 1.6 : this.temper === 'press' ? 1.2 : 1);
    if (off > 0.14) this.path.push([side * rnd(0, 0.35), q, clamp(off / pace, 0.2, 0.55)]); else if (off < -0.14 && (this.mode !== 'wait' || rnd() < 0.8)) this.path.push([side * rnd(0, 0.5), -q, clamp(-off / (pace * 0.74), 0.2, 0.5)]);
    else { const r = rnd(); if (r < round) this.path.push([side * q, rnd(-0.12, 0.2), rnd(0.28, 0.6)]); else if (r < round + 0.16) this.path.push([0, q, rnd(0.18, 0.26)], [0, 0, rnd(0.02, 0.1)], [side * 0.2, -q, rnd(0.2, 0.32)]); else if (r < round + 0.3) this.path.push([side * 0.3, -q, rnd(0.18, 0.3)]); else this.stand = rnd(0.15, 0.6); }
  }
  want() {
    const f = this.f, S = this.style, r = f.foe.reach(), own = f.reach(), sway = 0.12 * Math.sin(this.now * 0.5 + this.drift); if (this.mode === 'in') return this.idea?.closeTo ?? own + 0.12; if (this.mode === 'rest') return r + 0.95; if (this.mode === 'out') return r + S.out + 0.3; if (this.prey) return own + 0.35; if (this.habit.bash > 2) return Math.max(f.least() + 0.9, own + 0.2);
    return this.temper === 'pause' ? r + S.out + 0.4 : this.temper === 'press' ? Math.min(r + S.out, Math.max(own + 0.3, S.out > 0.55 ? r + 0.35 : 0)) + sway : this.temper === 'bait' ? r + 0.12 + sway * 0.5 : r + S.out + sway;
  }
  // which way round: he keeps to one way for a while, turns when it leads away from the place of the fight
  side() { const m = this.f.man, P = (this.place ??= [(m.x + this.ex) / 2, (m.z + this.ez) / 2, 4]), dx = P[0] - m.x, dz = P[1] - m.z, l = Math.hypot(dx, dz); if (l > P[2]) { const r = -dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw); this.turn = r > 0 ? 1 : -1; } else if (rnd() < (this.turn > 0 ? 0.2 : 0.08)) this.turn = -this.turn; // the open side is behind the other's sword
    return this.turn; }
  gaze(dt, o) {
    const f = this.f, m = f.man, p = this.plan, s = this.s; let y, q; if (p || f.state === 'drive') { const i = p?.i ?? 1, a = i < 0 ? s.c : s.parts[i]; const e = i < 0 ? 0 : this.beside(s, a), up = i < 0 && p?.line === 'cutD' ? s.hh * 0.7 : i < 0 && p?.line === 'cutU' ? -s.hh * 0.5 : 0; V[0] = a[0] + e * s.ac[0] + this.ex - s.x + this.err[0]; V[1] = a[1] + up + this.err[1]; V[2] = a[2] + e * s.ac[2] + this.ez - s.z; const dx = V[0] - m.head[0], dz = V[2] - m.head[2]; y = Math.atan2(dx, dz); q = Math.atan2(V[1] - m.head[1], Math.hypot(dx, dz)); } else { y = Math.atan2(this.ex - m.x, this.ez - m.z); q = this.pitch; if (this.net) y += this.aside; if (this.now < this.fell - 0.12) y -= SWUNG[f.kind.shieldWeight > 5 ? 1 : 0]; }
    const w = 1 - Math.exp(-dt * 14), up = 1 - Math.exp(-dt * (10 + 22 * this.skill)); this.yaw += wrap(y - this.yaw) * w; this.look2 = (this.look2 ?? 0) + (q - (this.look2 ?? 0)) * up; o.yaw = this.yaw; o.pitch = this.look2;
  }
}
