// One man in a fight: turns orders (from the player or from src/fight/mind.js) into moves of a HeroMan, and keeps his breath and his wounds.
// Player and opponent obey the same rules: an order is the only thing that either of them may give. No three.js here, tools/fight/sim.mjs runs it.
// Every number is S (assumed) and was tuned in simulated fights.
import { clamp, wrap, rnd } from '../arena_man.js';
import { KINDS, BLOWS, CLIPS, LIES, AFTER, PARTS_OF_BODY } from './kinds.js';
import { Blade, lookedAt, onShield } from './contact.js';
import { Weight } from './body.js';
import { Netting, NET, entangle, struggle } from './nets.js';

const BRAKE = 34; // S  metres a second squared with which two men who run at each other stop themselves
const LOW = 0.26; // S  the same while he does not cover himself
const SEE = 0.06, WATCH = [0.27, 0.13], UP = [0, 0, 0]; // S  metres from his eyes down to the rim of his shield at least, so that he sees the other man; the same while the other's arm is back, with a big and a small board: then he must see breast and sword hand
export const order = () => ({ right: 0, forward: 0, yaw: 0, pitch: 0, cover: false, strike: false, line: null, bash: false, dash: false, net: false, yield: false, side: 0 });
// right, forward: -1..1 in his own frame. yaw, pitch: where he looks, radians (yaw as HeroMan, pitch up). cover: shield up. strike: held while the arm is drawn, let go to
// drive it home. net: the arm goes back with the net, let go to throw; again to draw it home by its cord. A man under a net throws it off with strike, dash or bash. line: 'thrust' 'low' 'over' 'cutR' 'cutL' 'cutD' 'cutU' 'hook' ('cut' is cutR), or null: a stab, chosen from the pitch.
// Another line while the arm is back changes the blow; cover pressed while it is back makes it a feint; cover held already when strike is pressed: a thrust from behind the shield. side: -1..1, the shield to his right or left.

export const TUNE = {
  draw: 0.1, drive: 0.165, recover: 0.36, hold: 1.2, calm: 0.13, heavy: 0.45,  // seconds: arm back, arm forward, open after it, longest time held, held before it begins to count, and from then on for a full blow
  quick: { off: 1.4, skip: 0.1, half: 0.055 },           // S  the arm goes back quickly at first and settles at the end: that many times its middle speed; share of the wind-up that is passed over, because nothing moves in it; seconds in which half of the old pose is gone
  quit: { drive: 0.34, back: 0.34, next: 0.7, cost: 3 },          // S  up to this share of the way forward, and from this share of the recovery on, shield and step break off a blow; share of the recovery after which another blow may begin; breath for taking back one on its way
  parry: [0.245, 0.145],                                         // S  a shield raised at most this long before the blow turns it aside: against the blow of a raw man (skill 0), whose arm tells all, and of a master (1)
  harm: 0.74,                                                   // S  how much every blow counts: sets how many wounds decide a fight
  deep: 58,                                                      // S  no blow takes more than this of a man's strength: nobody goes down at the first exchange
  bleed: { cut: 0.0095, limb: 0.022, stab: 0.006, most: 0.9, clot: 0.006 }, tire: [0.08, 0.22], limb: 1.05, open: [6, 3], // S  strength a second that each hundredth of a wound costs from then on: a cut in the trunk, a cut in a limb, a stab; the most; share of it that dries up in a second; lasting breath for each hundredth, in the trunk and in a limb; share of a cut that counts at once in a limb; hundredths from which a stab and a cut open the flesh
  dregs: 0.3, drop: 40,                                          // breath a second by which a man on his last strength becomes easier to finish; seconds of it after which he drops by himself
  trained: 0.75, raw: 0.5, // a man of skill 0.75 pays the plain price for an effort; a raw one tenses and pays more, a master less
  breath: 15, coverCost: 3.5, dashCost: 11, blockCost: 6.5, spent: 14, // of 100
  wind: 0.05, windLeast: 10, collapse: 50, sink: 0.28,                      // share of every effort that does not come back in this fight; least that is left; below this a man without breath goes down; and sooner by this share of what is missing
  easy: 0.6, run: 3, runBack: 12,                                 // metres a second that cost nothing; breath for each metre beyond, forward or round, and backwards
  lunge: 0.62, dash: [2.5, 0.25, 0.7], buffer: 0.3,
  near: 0.62, board: 0.26,                                       // metres between two men breast to breast, and more for each shield between them
  braced: 1.6,                                                   // seconds after a shove in which another one finds him braced
  cut: { draw: 0.135, drive: 0.19, on: 0.15 },                      // S  seconds: a cut has the longer way back, and goes on this long after the mark
  flow: { most: 3, draw: 0.55, stab: 0.72, cost: [1, 1.5, 2.1], window: 0.4, from: 0.45 }, // S  blows in a row; share of the time to draw the next, and a stab out of a cut; what each costs; seconds in which the next one flows; share of the wind-up it skips when the clip does not say
  sweep: { from: 0.3, full: 6, slow: 0.35, best: 0.66, fist: 0.45, most: 3, least: 0.2, limb: 0.6, left: { chest: 0.42, belly: 0.5, neck: 0.4, head: 0.4 } }, // S  share of the drive after which the edge cuts; metres a second for a full wound, least share for a slow one; the forward third cuts best, near the fist this share; parts it can go through, and what is left of it behind each
  // S  a cut on the board. out: seconds it is carried along by a quick cut, and by a gathered one; back: seconds in which he throws it back against the side the blow came from, and how much too far; metres and degrees for a big and a small one; metres more upwards for a board that hangs low, whose arm is at its end; share when he covers himself; how suddenly
  carry: { out: [0.08, 0.46], back: 0.26, over: 0.55, across: [0.46, 0.38], turn: [24, 26], down: [0.42, 0.34], up: [0.36, 0.28], hangs: 0.12, tip: 10, braced: 0.8, kick: 9, set: 0.42, firm: 0.4, shut: 0.45, again: 0.6 }, // set: a shield raised at most so many seconds before the cut, on its side, is held by a man who has set himself for it: only the share firm of the way; shut: how far he must bring the board over to close the gap again; again: share of the way when the last blow came from the same side
  same: { time: 6, late: 0.4, most: 2, side: 0.5, over: 0.14, cost: 0.75, ride: 0.18 }, // S  blows from one side: seconds for which the arm remembers the last one; how much more time a late shield has for each before it, and how many count; how far the board already stands to that side for each, as a share of his full way, and metres more with the arm alone, covered or not; share of the breath it takes to stop it; share of a wound that he takes away for each before it, because he sees it come and goes with the blow
  change: { time: 0.12, cost: 4, most: 2, free: 0.13 },                      // S  another line while the arm is back: seconds, breath, how often in one blow
  behind: { out: 0.1, harm: 0.85 },                              // S  a thrust from behind the raised shield: seconds before the hit at which the board gives way; how much of a blow it is
  riposte: { time: 0.85, draw: 0.6},                // S  after a blow turned aside: seconds in which his own comes sooner, in what share of the time
  late: 0.07,                                                    // seconds before contact in which nothing stops a blow any more
};
// Where a shield is while its man is busy with something else: metres to his left, metres up, degrees turned to the left
const ASIDE = { windL: [0.34, -0.1, 34], cutL: [0.34, -0.1, 34], drive: [0.05, -0.02, 6], back: [0.09, -0.05, 10], missed: [0.4, -0.24, 38], cut: [0.2, -0.05, 22], cutBack: [0.2, -0.07, 22], foiled: [0.48, -0.26, 46], stagger: [0.27, -0.2, 30] };
const TURN = { free: 5, draw: 4.5, hold: 4.5, drive: 2.4, back: 1.9, reel: 1.5, cast: 3, haul: 2.6 }; // radians a second
const HURT = { head: 'hitHead', neck: 'hitHead', chest: 'hitChest', belly: 'hitBelly', armR: 'hitArmR', handR: 'hitArmR', armL: 'hit2', handL: 'hit2', thighL: 'hitLegL', shinL: 'hitLegL', thighR: 'hitLegR', shinR: 'hitLegR' };
const FITS = 2.2; // S  how much further the shaft goes to meet a blow when he wards himself on the side it comes from
const GALERUS = { armour: 0.7, parts: /^(head|neck|armL|handL|chest)$/, chest: 0.3, turn: 0.35 }; // S  the bronze guard on the left shoulder of the retiarius (docs/KIT.md): what it keeps out of a blow that comes from his left or from above at head, neck and arm, and of one at the breast; radians that he may be turned away to his left for it to stand in the way
const STALL = 0.42; // S  seconds: how much longer a raw man (skill 0) needs to get his arm back when his blow ended on a raised shield
const TWIST = [0.55, 0.4, 3.2]; // S  radians to his left that a man is turned whose blow was turned aside, or met nothing; radians a second
const FLUNG = 11; // S  a second: how suddenly the board of a man whose blow was turned aside flies open
const PLACE = {}; for (const [n, , , , k] of PARTS_OF_BODY) PLACE[n] = k;
const MIDDLE = 0.75; // S  a blow is turned aside only when it is caught well inside the board
const T_MISS = 0.22, T_FOILED = 0.95; // S  seconds: how much longer a man is open whose blow met nothing; how long one whose blow was turned aside
const push = (k) => k.weight + 2 * k.shieldWeight; // what stands behind a shove
const AIM = new Float64Array(3), AID = 0.13; // S  a look that passes a part of the body at this many metres still finds it

// S  what a weapon does that met something. hold: seconds it stands; back: half-life of the way back to his guard; kick: metres a second with which the hand is thrown back; keep: seconds in which the blade is kept out of the board; arm: metres that the hand can give way at most; step: metres a second at which it is led out; haul: metres by which a sword and a long shaft are drawn back towards him, before they swing over to his guard; away: a cut springs back along its own way at this share of the speed of the clip, for so many seconds; slow: share of its speed inside flesh, and after it; stab: seconds a point stays in
const HALT = { board: { hold: 0.06, back: 0.2, kick: 3 }, shaft: { hold: 0.05, back: 0.2, kick: 2.5 }, metal: { hold: 0.03, back: 0.16, kick: 4.5 }, stab: { hold: 0.07 }, keep: 0.4, arm: 0.65, step: 7, haul: [0.24, 0.6], away: [0.8, 0.12], slow: [0.45, 0.8] };
// S  what a blow does to the man it hits, by its might (force of the line, gathering, what is left of the edge). light: below this wound he flinches and goes on with what he does; step: from this wound on he is driven a step back; metal: might under which a blow on metal is only a knock; crack: might with which a cut from above on the helmet makes him reel; reel: seconds
const GIVE = { head: 330, twist: 190, bend: 90, bow: 130, buckle: 1.1 }; // S  degrees a second for the head, the turn of the trunk, its bend to the side and forward; metres a second his hips drop when a leg gives
const REACT = { light: 6, step: 24, stun: [0.26, 0.5], metal: 0.95, crack: 1.3, reel: 0.6, pays: 1.6 };

const RIM = 0.86; // S  share of a board's half width and height beyond which a blow has struck its rim
const LATE = 0.05, MOST = 0.5, ARM = 7, SET = 0.6; // S  share of the drive after which a cut has its place;  seconds before the contact from which he corrects by eye; metres the hand may leave the recorded way; metres a second

const PASS = { gap: 0.2, far: 0.8, slow: 1.45, breath: 25, step: 0.8 }; // S  a thrust with a step of the right foot: metres beyond his reach from which he takes it, up to this far; how much slower; breath he needs; metres it carries him
const SET_OFF = 0.7; // S  share of his acceleration that a step has from its first moment
const DASH_AT = 0.05; // S  second of the clip of a step aside at which it begins: before it he only bends his knees
const HOLD = { speed: [0.9, 1.7], time: [0.2, 0.26] }; // S  metres a second and seconds for which a long point on the board sets a man back: one hand behind it, two
const EDGE = 0.06, HOMEWARD = { from: 0.13, wait: 0.12, soft: 0.17 }; // S  metres inside his reach to which he comes for a cut: nearer, the fist is at the mark and not the blade; seconds after the mark at which a cut that nothing follows is over and his arm goes home; and after the blow is spent, so that a next one can still flow; how softly
const STEP = [14, 10]; // S  metres a second squared with which he sets off, and with which he comes to a stand
const GATHER = [150, 0.5]; // S  what the spring of the trunk (degrees a second forward) and of the hips (metres a second down) get at that moment
const READY = 0.45, TWO = 0.6; // S  how far a man with both hands on a shaft wards himself with it while he does nothing else, of what he does when he covers himself; share of the time he is open when his point was turned aside: the other stands far off, and two hands bring it back
const TIRED = 45;                                           // S  breath below which his shield begins to sink
const OTHER = 0.35;                                         // S  how often a blow is given in its second form
const GRAZE = 5, WRONG = 0.25, HOOK = 0.2, BONES = Object.fromEntries(PARTS_OF_BODY.map((q) => [q[0], q[1]])); // S  a wound below this is a graze; how far to the wrong side a shield may be held and still turn a cut aside; metres from the rim within which the hook catches
const LOWER = { from: 0.12, full: 0.75, most: 1.35, dip: 0.16, bend: 29, board: 0.2, near: 0.16 }; // S  a blow at a leg: metres that the mark may lie under the way of the clip before he bends for it, and at which he bends fully; how much further he can when the clip runs higher still; metres his hips go down, degrees his trunk comes forward; metres he steps nearer, because an arm that reaches down reaches less far
const SINK = [14, 26], LAME = [0.9, 0.7];                   // S  breath, and wounds of the legs, at which his stance changes, and at which it is the old one again

const NAMES = { cut: 'cutR' }, HAND = 0.8, LONG = 0.92; // old names; share of a blade, from the fist, that a cut brings to the mark, and of a long weapon

export class Fighter {
  constructor(man, { skill = TUNE.trained } = {}) { // skill: 0..1, how well trained his body is; it only sets what an effort costs him
    Object.assign(this, { man, kind: KINDS[man.kind], skill, order: order(), foe: null, on: null }); this.blade = new Blade(man); this.nets = man.thrown ? new Netting(this) : null; this.body = new Weight(this); this.reset();
    this.hook = (m, dt) => { if (dt > 0) this.after(dt); }; man.hooks.push(this.hook);
    // while a point is on its way it is not pushed off the body it is about to enter, or at many pictures a second it would never arrive
    const apart = Object.getPrototypeOf(man).yield; if (apart) man.yield = (o) => (this.halt || (this.state === 'drive' && !this.landed && !this.sweep && this.line !== 'bash' && this.line !== 'hook') ? 0 : apart.call(man, o));
  }
  reset() {
    this.man.weaponContact = null;
    this.man.spearDraw = 0;
    this.guardHit = this.deflected = this.lastHit = null;
    this.man.bladeWard = false;
    this.extension = 0;
    Object.assign(this, { strength: 100, breath: 100, wind: 100, dregs: 0, state: 'free', t: 0, busy: 0, reel: 0, sore: 0, coverT: 99, cover: 0, duck: 0.2, sink: 0, rim: 0, dashT: 0, dashWait: 0, ran: 0, pushT: 0, held: false, wasBash: false, wasDash: false, wasCover: false, queued: 0, charge: 0, landed: false, move: null, line: null, clip: null, passing: false, bad: '', aside: null, toward: 9,
      wounds: {}, bleeding: 0, gaveUp: false, why: null, stats: { thrown: 0, hits: 0, blocked: 0, parried: 0, taken: 0, missed: 0 }, sinceBlow: 9, sinceShove: 9, sag: 0, caught: null, flow: 0, windowT: 0, asked: null, changed: 0, behind: false, riposteT: 0, twist: 0, watchT: 0, warned: false, dip: 0, bent: 0, sweep: null, knock: null, met: null, halt: null, drag: 0, pays: 1 }); this.man.lean.fill(0); this.body?.reset(); this.nets?.reset();
  }
  free() { this.man.spearDraw = 0; this.man.weaponContact = null; this.man.bladeWard = false; delete this.man.yield; const i = this.man.hooks.indexOf(this.hook); if (i >= 0) this.man.hooks.splice(i, 1); this.man.lean.fill(0); this.caught = null; this.nets?.reset(); }
  tell(kind, data = {}) { this.on?.(kind, this, data); }
  get spent() { return this.breath < TUNE.spent; }
  get limp() { const w = this.wounds; return (w.thighL ?? 0) + (w.thighR ?? 0) + (w.shinL ?? 0) + (w.shinR ?? 0); }
  get attacking() { return this.state === 'draw' || this.state === 'hold' || this.state === 'drive'; }
  // The moment before the arm goes: breath drawn in, the body gathers itself and comes forward. Whoever sees it knows that the blow is coming now. left: seconds until the drive. A blow that is only shown never has it
  warn(left) { if (this.warned || !(this.state === 'draw' || this.state === 'hold')) return; this.warned = true; const m = this.man; m.vel[6] += GATHER[0]; m.vel[1] -= GATHER[1]; this.tell('now', { line: this.line, left }); }
  has(name) { return !!this.man.kit.moves[name] || !!this.kind.cuts?.includes(NAMES[name] ?? name); }
  // ---- what others may read: lines (all he can order), flow 0..3, window 0..1, from, lies, riposte (seconds left), behind, charge
  get lines() { return (this.known ??= [...this.kind.line, ...this.kind.cuts].filter((l) => this.clipFor(l))); }
  get returnQueued() { return this.queued > 0 && this.flow < TUNE.flow.most && !this.spent; }
  get window() { return this.state === 'back' && this.flow > 0 && this.flow < TUNE.flow.most ? clamp(this.windowT / TUNE.flow.window) : 0; }
  get from() { return this.line ? BLOWS[this.line].from : null; }
  get lies() { return this.state === 'back' ? LIES[this.line] ?? 'front' : 'right'; } // where his blade is: a next blow from there flows
  get riposte() { return Math.max(0, this.riposteT); }
  get cutting() { return !!this.move && !!BLOWS[this.line]?.cut; }
  // would this line flow out of the blow that has just been given?
  flows(line) { return this.window > 0 && !this.spent && !!AFTER[this.line]?.includes(NAMES[line] ?? line); }
  // the name by which the rules know an ordered line, or null when he does not have it
  named(line) { line = NAMES[line] ?? line; if (!line || line === 'bash') return null; if (line === 'cutU' && !this.kind.cuts.includes(line)) line = 'low'; return BLOWS[line] && (BLOWS[line].cut || line === 'hook' ? this.kind.cuts.includes(line) : true) && this.clipFor(line) ? line : null; }
  clipFor(line) { const list = this.man.kit.moves; return (CLIPS[line] ?? [line]).find((n) => list[n]) ?? null; }
  far() { return this.foe ? Math.hypot(this.foe.man.x - this.man.x, this.foe.man.z - this.man.z) : 9; }
  // the distance between the two at which his blow arrives
  reach(move) { const r = this.kind.reach; move = NAMES[move] ?? move; if (r[move]) return r[move]; if (BLOWS[move]?.cut && this.named(move)) return (this.far2 ??= {})[move] ??= this.ends(this.clipFor(move), 0.95)[2] + 0.04; return r[this.kind.line[0]]; }
  // metres by which this line shall reach further than its recording: arms and trunk stretch after it
  over(line) { const own = this.kind.reach[line]; return own && BLOWS[line]?.cut ? clamp(own - this.ends(this.clipFor(line), 0.95)[2] - 0.04, 0, 0.3) : 0; }
  // the distance at which the two, or their boards, touch
  least() { const b = (m) => (m.modeL === 1 ? TUNE.board : 0); return TUNE.near + b(this.man) + (this.foe ? b(this.foe.man) : 0); }
  // breath that goes into work: some of it does not come back
  work(n) { n *= 1 + TUNE.raw * (TUNE.trained - this.skill); this.breath = Math.max(0, this.breath - n); this.wind = Math.max(TUNE.windLeast, this.wind - n * TUNE.wind); }

  // ---- before the figures move
  before(dt) {
    const contact = this.man.weaponContact;
    // Choke up on the spear while loading a close cut. A shield can
    // catch the wooden shaft well before the head reaches its mark.
    if (this.man.kind === 'hoplomachus') {
      const m = this.man;
      const loading = this.cutting && ['draw','hold','drive'].includes(this.state);
      const short = loading ? clamp(2.36 - this.far(), 0, .56) : 0;
      const held = contact?.shield && contact.age < contact.hold;
      if (!held) m.spearDraw += (short - m.spearDraw) * (1 - Math.exp(-dt * (loading ? 18 : 10)));
    }
    if (contact && (contact.age += dt) >= contact.hold + .09) this.man.weaponContact = null;
    for (const key of ['guardHit','deflected','lastHit']) {
      const hit = this[key];
      if (hit && (hit.age += dt) > .9) this[key] = null;
    }
    const m = this.man, o = this.order; this.t += dt; this.t0 = (this.t0 ?? 0) + dt; this.sinceBlow += dt; this.sinceShove += dt; this.dashWait -= dt; this.reel -= dt; this.riposteT -= dt; if (!(Math.abs(o.pitch) < 9)) o.pitch = 0; o.side ||= 0; const was = this.busy; this.busy = Math.max(0, this.busy - dt); m.fatigue = clamp(1.05 - this.breath / 100);
    m.wantYaw = o.yaw - (this.attacking && this.line !== 'bash' ? clamp((0.7 * this.mark()[0]) / this.mark()[2], -0.25, 0.25) : 0); m.turnRate = this.busy > 0 && this.reel > 0 ? TURN.reel : TURN[this.state]; if (this.aside && this.twist) { m.wantYaw += this.twist; m.turnRate = TWIST[2]; } /* the arm that went astray takes his breast along, and his board swings off with it */ const foe = this.foe?.man; if (foe) m.watch(foe.head[0], foe.head[1] - 0.12, foe.head[2]);
    // a blow that by nature ends beside the middle is given from a body turned a little the other way
    if (this.gaveUp) { m.bladeWard = false; m.wantX = m.wantZ = 0; m.lean.fill(0); return; }
    if (was > 0 && !this.busy) { if (this.state === 'free') { this.aside = null; if (m.act && !this.move) m.cancel(0.14); } } // he has himself in hand again
    if (this.behind && (!o.cover || !(this.state === 'draw' || this.state === 'hold' || (this.state === 'drive' && this.toward > TUNE.behind.out)))) { this.behind = false; if (this.state === 'drive') this.aside = ASIDE.drive; }
    const cover = o.cover && this.busy < 0.05 && (this.state === 'free' || this.behind) && !this.caught?.tearing && m.modeL > 0; if (cover) this.coverT = this.coverT > 90 ? 0 : this.coverT + dt; else this.coverT = 99; if (this.caught) this.coverT = 99; this.cover += ((cover ? (this.caught ? NET.bound : 1) : 0) - this.cover) * (1 - Math.exp(-dt * (this.kind.shieldWeight > 5 ? 26 : 34)));
    // A brief active guard. Only the exposed blade can intercept a cut
    // that passes the board. A sustained guard still relies on the shield.
    m.bladeWard = !!(cover && this.state==='free' && !o.strike && !o.bash && !o.dash && m.modeL===1 && m.modeR && !this.spent && !this.caught &&
      this.foe?.cutting && this.faces(this.foe.from) && this.coverT < this.parryWindow(this.foe));
    m.wards = m.modeL === 2 && this.state === 'free' && this.reel <= 0 ? Math.max(READY, this.cover * (this.foe?.attacking && this.faces(this.foe.from) ? FITS : 1)) : this.reel > 0 ? -1 : 0; /* a man who reels bars nothing with his shaft */ this.act(dt, o); this.stance(cover); this.shield(o, dt, cover); this.carry(dt); this.walk(o, dt); this.air(dt, cover); this.crouch(dt); this.body?.step(dt); this.wasCover = o.cover;
  }
  // a man without breath, or lame, stands and steps like one, until he covers himself or strikes
  stance(cover) {
    const m = this.man, g = m.kit.guard; if (!m.names || (m.base !== g && m.base.name !== this.bad)) return; const lame = this.limp > LAME[this.bad === 'limp' ? 1 : 0], out = this.breath < SINK[this.bad === 'spent' ? 1 : 0], n = this.move || cover ? '' : lame && m.names.limp ? 'limp' : out && m.names.spent ? 'spent' : ''; if (n === this.bad) return;
    if (n && (this.busy > 0 || m.act)) return; this.bad = n; m.setBase(n || g, n ? 0.6 : 0.3);
  }
  act(dt, o) {
    const m = this.man, T = TUNE, pressed = o.strike && !this.held; this.held = o.strike; if (pressed) this.queued = T.buffer; else this.queued -= dt;
    if (this.caught) { this.wasBash = o.bash; this.wasDash = o.dash; return struggle(this, dt, o); } if (this.nets?.act(dt, o)) { this.wasBash = o.bash; this.wasDash = o.dash; return; }
    const steps = o.dash && !this.wasDash && this.dashWait <= 0; if (this.move && (steps || o.cover) && this.loose && (steps || !this.wasCover || this.state === 'back')) this.quit(steps);
    if (this.state === 'free' && this.busy <= 0) {
      if (o.bash && !this.wasBash && this.has('bash')) this.shove(); else if (steps) this.leap(o); else if (this.queued > 0) this.draw(o);
    }
    this.wasBash = o.bash; this.wasDash = o.dash; const mv = this.move; if (!mv || this.halted(dt)) return;
    if (this.state === 'draw' || this.state === 'hold') {
      if (o.strike) this.change(o);
      this.point(dt); if (this.state === 'draw') this.wind9(dt); if (this.state === 'draw' && m.t >= this.top) { this.state = 'hold'; this.t = 0; m.speed = 0; } if (this.state === 'hold') { this.charge = clamp((this.t - T.calm) / T.heavy); if (!o.strike || this.t > T.hold) this.drive(); }
    } else if (this.state === 'drive') this.home(dt, mv); else if (this.state === 'back' && ((this.windowT -= dt), this.queued > 0) && this.flows(this.wish(o))) this.draw(o, true); else if (this.state === 'back' && this.t > this.open * (this.queued > 0 && !this.sore ? T.quit.next : 1)) { if (m.act === mv) m.cancel(0.13); this.end(this.sore); this.sore = 0; this.aside = null; } else if (this.state === 'back' && !this.halt && m.act === mv && this.cutting && this.queued <= 0 && !this.sweep?.on && this.t > HOMEWARD.wait && m.t > mv.hit + HOMEWARD.from) { if (this.sweep) this.sweep.over = true; m.cancel(HOMEWARD.soft); this.aside = null; } // the clip would carry the blade on to where the next cut begins: without a next one that looked like a second blow
  }
  // may he still break it off for his shield or a step? While the arm goes back always, then only early on its way, and again when he has begun to gather himself
  get loose() { const Q = TUNE.quit, s = this.state, mv = this.move; return s === 'draw' || s === 'hold' || (s === 'drive' && this.line !== 'bash' && !this.landed && this.man.t - this.top < (mv.hit - this.top) * Q.drive) || (s === 'back' && !this.sore && this.t > this.open * Q.back); }
  quit(steps) {
    const m = this.man, s = this.state, line = this.line; if (s === 'back') { if (m.act === this.move) m.cancel(0.09); this.end(0); this.aside = null; return; }
    this.work(TUNE.quit.cost); if (steps || s === 'drive') { m.cancel(0.08); this.end(0); } else this.show(); this.aside = null; this.tell('feint', { line });
  }
  // a blow that is only shown: the arm starts and comes back
  show() { const m = this.man, f = m.kit.moves.feint; if (!f || this.line === 'low' || m.t < this.top * 0.6) { m.cancel(0.09); return this.end(0.03); } m.play('feint', 1.5); m.t = f.ready; m.half = 0.06; this.end(0.05); }
  end(busy) { this.state = 'free'; this.move = null; this.flow = 0; this.behind = false; this.sweep = null; this.busy = Math.max(this.busy, busy); this.t = 0; }
  // the line this order asks for, or the stab that fits his look
  wish(o) { const list = this.man.kit.moves, L = this.kind.line; let line = this.named(o.line); if (!line) { line = o.pitch < -0.2 ? 'low' : o.pitch > 0.1 ? 'over' : L[0]; if (!list[line]) line = L.find((n) => list[n]); } return line; }
  // on: it flows out of the blow before
  draw(o, on = false) {
    this.man.weaponContact = null;
    const line = this.wish(o), list = this.man.kit.moves, T = TUNE, cut = BLOWS[line].cut, d = this.far(), long = this.reach(line); this.passing = !on && (line === 'thrust' ? !!list.thrust2 : line === 'cutR' && !!list.cutR2?.clip.lead) && !this.man.fork && o.forward > 0.3 && this.breath > PASS.breath && d > long + PASS.gap && d < long + PASS.far;
    const first = this.clipFor(line); this.clip = line === 'hook' && list.hook2 ? 'hook2' : this.passing ? `${line}2` : !on && list[`${first}2`] && !(cut && list[`${first}2`].clip.lead) && (first !== 'thrust' || this.man.fork) && (first !== 'cut' || o.pitch < -0.15) && rnd() < OTHER ? `${first}2` : first; const mv = list[this.clip];
    const slow = 1 + 0.35 * clamp((T.spent * 2 - this.breath) / (T.spent * 2)) + 0.25 * (this.wounds.armR ?? 0) + (this.passing ? 0.2 : 0), quick = (on ? (cut ? T.flow.draw : T.flow.stab) : 1) * (this.riposteT > 0 ? T.riposte.draw : 1);
    this.extension = clamp((this.far()-long+.22)/.65);
    this.line = line; this.asked = this.named(o.line); this.changed = 0; this.move = mv; this.top = this.back(mv, cut); this.state = 'draw'; this.t = 0; this.charge = 0; this.landed = false; this.queued = 0; this.slow = slow; this.aside = line === 'cutL' ? ASIDE.windL : null; this.chained = on; this.sweep = null; this.halt = null; this.drag = 0; this.paid = this.riposteT > 0; this.warned = false; this.twist = 0; this.riposteT = 0; this.behind0 = this.behind = !on && !cut && line !== 'hook' && o.cover && this.man.modeL === 1; if (!on) this.flow = 0;
    this.start(mv, Math.max((cut ? T.cut.draw : T.draw) * slow * quick * BLOWS[line].draw, this.windup?.(line) ?? 0), on ? mv.clip.flow ?? this.top * T.flow.from : 0); this.tell('draw', { line, flow: on ? this.flow + 1 : 1, behind: this.behind, answers: this.paid });
  }
  // the moment of the clip at which the arm is back. HeroMan.beat() runs ahead of the clock in clips that do not name it
  back(mv, cut) { const ready = mv.ready ?? mv.hit - mv.by; if (cut && mv.clip.ready !== undefined) return ready; const r = ready / mv.hit; return (mv.hit * (1.45 - Math.sqrt(1.45 * 1.45 - 1.8 * r))) / 0.9; }
  // the clip from second t on, so that the arm is back in so many seconds
  start(mv, seconds, t = 0) { const m = this.man; t = Math.min(Math.max(t, this.top * TUNE.quick.skip), this.top - 0.02); m.play(mv.name, 1); m.t = m.ct = t; m.half = TUNE.quick.half; this.pullT = 0; this.pullD = Math.max(0.05, seconds); this.pull = this.passed(t); this.wind9(1 / 60); this.pullT = 0; }
  // The arm goes back by the way of its weapon, not by the seconds of the clip: some clips throw it back within three pictures and then wait. Quick off the mark, a small settle at the end
  wind9(dt) {
    const m = this.man, Q = TUNE.quick; this.pullT += dt; const u = clamp(this.pullT / this.pullD), w = this.pull + (1 - this.pull) * u * (Q.off + (1 - Q.off) * u), W = this.runs(), n = W.length - 1; let i = 1; while (i < n && W[i] < w) i++; const t = (this.top * (i - 1 + clamp((w - W[i - 1]) / (W[i] - W[i - 1])))) / n; m.speed = clamp((t - m.t) / Math.max(1e-3, dt), 0.2, 9);
  }
  // share of the way back that the weapon has behind it at second t of the clip; and that share at even steps of the wind-up
  passed(t) { const W = this.runs(), n = W.length - 1, x = clamp(t / this.top) * n, i = Math.min(n - 1, Math.floor(x)); return W[i] + (W[i + 1] - W[i]) * (x - i); }
  runs() { return (this.backs9 ??= {})[this.clip] ??= (() => { const P = this.way(this.clip, 0, this.top, 16), W = [0]; for (let i = 1; i < P.length; i++) W.push(W[i - 1] + 0.01 + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); return W.map((v) => v / W[W.length - 1]); })(); }
  // another line while the arm is back: the blow turns into it
  change(o) {
    const C = TUNE.change, line = this.named(o.line), m = this.man; if (!line || line === this.asked) return; if (line === this.line) { this.asked = line; return; } const free = this.state === 'draw' && this.t < C.free; /* the flick of the hand is often clear only just after the press */ if (!free && (this.changed >= C.most || this.breath < C.cost)) return; const was = this.line, cut = BLOWS[line].cut, left = this.state === 'draw' ? Math.max(0, this.pullD - this.pullT) : 0;
    const since = this.t; if (!free) this.changed++; this.asked = this.line = line; this.clip = this.clipFor(line); this.move = m.kit.moves[this.clip]; this.top = this.back(this.move, cut); this.passing = false; if (cut) this.behind = false; this.state = 'draw'; this.t = 0; this.charge = 0; if (free) { this.start(this.move, left + 0.03, this.top * 0.3); this.t = since; } else { this.start(this.move, left + C.time, this.top * 0.5); this.work(C.cost); } this.tell('change', { line, was, free });
  }
  drive() {
    const mv = this.move, b = BLOWS[this.line], e = this.foe; this.pays = this.paid || (this.chained && e && (e.knock || e.reel > 0)) ? REACT.pays : 1; /* an answer to a parry, or a second blow while his board is still carried off or he reels: it finds him open */ this.state = 'drive'; this.t = 0; this.twist = 0; this.toward = (b.cut ? TUNE.cut.drive : TUNE.drive) * this.slow * (this.passing ? PASS.slow / 1.2 : 1); this.man.speed = (mv.hit - this.top) / this.toward; this.flow = this.chained ? this.flow + 1 : 1; this.windowT = TUNE.flow.window; this.sweep = b.cut ? { hits: 0, done: [], power: 1, on: false, over: false } : null; this.work(b.cost * TUNE.flow.cost[this.flow - 1] * (0.8 + 0.5 * this.charge) * (0.6 + this.kind.weight / 42)); this.stats.thrown++; this.sinceBlow = 0; this.aside = this.behind ? null : b.cut ? (this.line === 'cutL' ? ASIDE.cutL : ASIDE.cut) : ASIDE.drive; this.tell('drive', { line: this.line, charge: this.charge, flow: this.flow, behind: this.behind });
  }
  shove() { const mv = this.man.kit.moves.bash; this.line = this.clip = 'bash'; this.passing = this.behind = false; this.flow = 0; this.sweep = null; this.halt = null; this.drag = 0; this.pays = 1; this.move = mv; this.state = 'drive'; this.t = 0; this.landed = false; this.charge = 0.5; this.slow = this.spent ? 1.3 : 1; this.top = 0; this.toward = (mv.hit * this.slow) / 1.25; this.aside = null; this.queued = 0; this.work(BLOWS.bash.cost); this.man.play('bash', 1.25 / this.slow); this.tell('drive', { line: 'bash', charge: 0.5 }); }
  leap(o) {
    const T = TUNE, l = Math.hypot(o.right, o.forward); this.dashR = l > 0.2 ? o.right / l : 0; this.dashF = l > 0.2 ? o.forward / l : -1; this.dashT = T.dash[1] * (1 - 0.3 * clamp(this.limp)); this.dashWait = T.dash[2]; const weak = this.breath < T.dashCost * 0.7 ? 0.6 : 1; this.dashV = T.dash[0] * weak; /* without breath it is a stumble of a step */ this.work(T.dashCost * weak * (0.7 + this.kind.weight / 50));
    const n = this.dashF < -0.5 ? 'voidBack' : this.dashR < -0.5 ? 'slipLeft' : this.dashR > 0.5 ? 'slipRight' : null; if (n && this.has(n)) { this.man.play(n, weak); this.man.t = this.man.ct = DASH_AT; } this.busy = 0.2; this.tell('dash');
    const m = this.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw), x = -this.dashR * c + this.dashF * s, z = this.dashR * s + this.dashF * c, back = (q) => (q.x - m.x) * x + (q.z - m.z) * z, i = back(m.feet[0]) < back(m.feet[1]) ? 0 : 1; // the foot that would hold him back goes first
    if (!m.act && m.feet[0].on && m.feet[1].on) { m.begin(m.feet[i], i, T.dash[1] * 0.75, 0.1); m.feet[i].clip = null; }
  }
  // the blow is on its way: the point is led to the place he looked at
  home(dt, mv) {
    const m = this.man, left = (mv.hit - m.t) / Math.max(0.2, m.speed), foe = this.foe?.man; if (!foe) return; this.toward = left;
    const cut = this.cutting, on = cut ? TUNE.cut.on : 0.09; if ((!this.landed || cut) && mv.aim !== 'push' && left > (cut ? -on : -0.05)) { const a = this.line === 'hook' ? this.rimOf(AIM) : this.aim(AIM); if (a) this.lead(a, left, dt, foe); }
    if (this.line === 'hook' && !this.landed && left < 0.03 && left > -0.06) this.catch();
    if (mv.aim === 'push' && !this.landed && left < 0.06 && left > -0.12) { const gap = Math.abs(wrap(Math.atan2(foe.x - m.x, foe.z - m.z) - m.yaw)); if (this.far() < this.least() + 0.26 && gap < 0.6) { this.landed = true; m.struck = true; this.foe.shoved(this); } }
    if (this.state === 'drive' && (left < -on || (this.landed && left < 0))) this.home2();
  }
  // the blow is spent: he is open until he has his arm back. dead: it was stopped before its time
  home2(dead = false) {
    { const m = this.man, mv = this.move, cut = this.cutting;
      const stalled = this.stalled && this.landed; this.stalled = false; this.state = 'back'; this.t = 0; m.speed = (dead ? 0.75 : 1.15) / this.slow; this.open = (mv.free !== undefined ? (mv.free - m.t) / m.speed  : TUNE.recover) * this.slow * (BLOWS[this.line].risk ?? 1) + (this.landed ? (stalled ? STALL * (1 - clamp(this.skill)) : 0) : T_MISS); this.windowT = TUNE.flow.window; this.aside = mv.aim === 'push' ? null : this.landed ? (cut ? ASIDE.cutBack : ASIDE.back) : ASIDE.missed; this.twist = this.landed || mv.aim === 'push' ? 0 : TWIST[1]; if (stalled) { const k = 1 - 0.8 * clamp(this.skill), A = ASIDE.back, B = ASIDE.missed; this.aside = A.map((v, i) => v + (B[i] - v) * k); this.twist = TWIST[1] * k; } /* a raw man has thrown all of himself into it, and his board hangs behind */ if (!this.landed) { if (this.sweep) this.sweep.over = true; /* what is told as a miss hits nothing any more */ this.stats.missed++; this.tell('miss', { line: this.line, why: this.missed() }); }
    }
  }
  // why a blow met nothing: 'far' (he stood too far off), 'aside' (he looked past him), 'breath' (spent, the arm came late), or 'gone' (the other was no longer there)
  missed() { const f = this.foe?.man, m = this.man; if (!f) return 'far'; if (Math.abs(wrap(this.order.yaw - Math.atan2(f.x - m.x, f.z - m.z))) > 0.3) return 'aside'; if (this.far() > this.reach(this.line) + 0.08) return this.spent ? 'breath' : 'far'; return this.spent ? 'breath' : 'gone'; }
  // The recorded blow ends somewhere; he aims somewhere else. From the first moment of the drive the arm goes over to the difference, so that the point arrives where he looked and not beside it.
  lead(a, left, dt, foe) {
    const m = this.man, F = m.fix, c = Math.cos(m.yaw), s = Math.sin(m.yaw), t = Math.max(0, left); const dx = a[0] + foe.vx * t - m.x - m.vx * t, dy = a[1] - m.y, dz = a[2] + foe.vz * t - m.z - m.vz * t, x = dx * c - dz * s, z = dx * s + dz * c, e = this.mark(), sweeps = this.cutting; // his own frame: x to his left
    if (sweeps) { // a cut: the whole arc is carried over so that its middle goes through the mark. It is in place before the blade is fast, and then stays: the sweep keeps its shape
      const u = clamp((this.t + dt) / Math.max(0.05, (this.t + left) * SET)), k = Math.max(this.set ?? 0, u * u * (3 - 2 * u)), b = this.stray(left, c, s, dt), w = [x - e[0] - b[0], dy - e[1] - b[1], clamp(z - e[2], -0.12, 0.12 + this.over(this.line))], l = Math.hypot(...w), n = k * Math.min(1, MOST / (l || 1)) * Math.exp(13 * dt), top = left > 0 ? ARM : ARM * 0.2; for (let i = 0; i < 3; i++) F[i] = F[i] * Math.exp(13 * dt) + clamp(w[i] * n - F[i] * Math.exp(13 * dt), -top * dt, top * dt); return; }
    if (left > LATE) { const u = clamp((this.t + dt) / Math.max(0.05, this.t + left - LATE * 0.5)), k = u * u * (3 - 2 * u), w = [x - e[0], dy - e[1], clamp(z - e[2], -0.12, 0.12)], l = Math.hypot(...w), n = k * Math.min(1, MOST / (l || 1)) * Math.exp(13 * dt); for (let i = 0; i < 3; i++) { const g = w[i] * n - F[i]; F[i] += clamp(g, -ARM * dt, ARM * dt); } }
    else { const k = clamp(dt / Math.max(dt, t + 0.02)), y = [(a[0] - m.tip[0]) * c - (a[2] - m.tip[2]) * s, a[1] - m.tip[1]]; for (let i = 0; i < 2; i++) F[i] = clamp(F[i] + clamp(y[i] * k, -ARM * dt, ARM * dt), -MOST, MOST) * Math.exp(13 * dt); }
  }
  // The place on his weapon that belongs on the mark, at the end of a recorded blow, in his own frame: the point of a stab, the forward part of the edge of a cut
  mark() { return this.ends(this.clip, BLOWS[this.line].cut ? (this.man.gear.weapon.length > 1 ? LONG : HAND) : 1); }
  ends(clip, share = 1) {
    return (this.tips ??= {})[clip + share] ??= this.place(this.man.kit.moves[clip].keys[1][1], share);
  }
  // the same in any recorded pose; asks the figure and puts it back
  place(key, share) {
    const m = this.man, q = m.cur.slice(), c = Math.cos(m.yaw), s = Math.sin(m.yaw); m.cur.set(key); const hooks = m.hooks; m.hooks = []; m.solve(0); const x = m.mid[0] + (m.tip[0] - m.mid[0]) * share - m.x, y = m.mid[1] + (m.tip[1] - m.mid[1]) * share - m.y, z = m.mid[2] + (m.tip[2] - m.mid[2]) * share - m.z; m.cur.set(q); m.solve(0); m.hooks = hooks; return [x * c - z * s, y, x * s + z * c];
  }
  // How far his blade is from where the clip has it at this moment, without the steering: knees, breath and wounds take the arm along. In his own frame, across and up; it is looked at until the mark, and then stays
  stray(left, c, s, dt) {
    const B = (this.off ??= [0, 0]), m = this.man, id = this.clip, T = ((this.ways ??= {})[id] ??= this.way(id, this.top, this.move.hit)); if (left < 0.02) return B; const f = clamp((m.t - this.top) / (this.move.hit - this.top)) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(f)), u = f - i, k = m.gear.weapon.length > 1 ? LONG : HAND, q = [0, 1, 2].map((j) => m.mid[j] + (m.tip[j] - m.mid[j]) * k), X = q[0] - m.x, Z = q[2] - m.z, w = m.fixWas ?? m.fix;
    const x = X * c - Z * s - w[0] - (T[i][0] + (T[i + 1][0] - T[i][0]) * u), y = q[1] - m.y - w[1] - (T[i][1] + (T[i + 1][1] - T[i][1]) * u); B[0] += (clamp(x, -0.2, 0.2) - B[0]) * (1 - Math.exp(-21.4 * dt)); B[1] += (clamp(y, -0.6, 0.35) - B[1]) * (1 - Math.exp(-21.4 * dt)); return B;
  }
  // the way of that place on the blade in the clip, from the arm back to the mark
  way(clip, from, to, n = 12) { const key = this.man.kit.moves[clip].keys[1][1], out = []; for (let i = 0; i <= n; i++) { const k = key.slice(); k[k.length - 1] = from + ((to - from) * i) / n; out.push(this.place(k, this.man.gear.weapon.length > 1 ? LONG : HAND)); } return out; }
  // a blow at a leg is given from bent knees and a bent back: the arm alone does not reach so low. How far, he reads from the way of the clip. It begins with the arm, so it can be seen
  crouch(dt) {
    const m = this.man, L = LOWER, a = this.move && this.state !== 'back' && this.line !== 'bash' && this.line !== 'hook' && this.foe && this.aim(AIM), n = a ? clamp((this.mark()[1] - (a[1] - m.y) - L.from) / (L.full - L.from), 0, m.gear.weapon.length > 1 ? 1 : m.modeL === 1 ? L.board : L.most) : 0; this.low = n; // a long shaft comes down far with little
    this.dip += clamp(-L.dip * n - this.dip, -0.9 * dt, 1.4 * dt); this.bent += clamp(L.bend * n - this.bent, -160 * dt, 120 * dt); m.lean[1] += this.dip; m.lean[6] += this.bent; if (m.modeL === 1) { m.lean[22] -= this.dip * 1.2; m.lean[23] -= this.dip * 2; } /* the board stays up and goes ahead of the front knee */
  }
  // while the arm is back the weapon already points at the mark: low for a low blow, high for a high one
  point(dt) { const m = this.man; if (this.cutting || this.line === 'hook') return; const a = this.foe && this.aim(AIM); if (!a || this.t + (this.state === 'hold' ? 1 : 0) < 0.06) return; const w = m.gear.weapon.length, x = a[0] - m.mid[0], y = a[1] - m.mid[1], z = a[2] - m.mid[2], l = Math.hypot(x, y, z) || 1, low = this.line === 'low' ? clamp((1.1 - a[1] + m.y) * 0.5, 0, 0.35) : 0, k = Math.min(0.5, dt * 14); m.steer(m.tip[0], m.mid[1] + (y / l) * w - low, m.tip[2], k); }
  // The place in the world he strikes at: the part of the other man that his look passes, drawn a little to its middle. Past him when he looks past him; null when he looks away.
  aim(out) {
    const m = this.man, f = this.foe.man, o = this.order, dx = f.x - m.x, dz = f.z - m.z, off = wrap(o.yaw - Math.atan2(dx, dz)); if (Math.abs(off) > 0.5) return null;
    const cp = Math.cos(o.pitch), lx = Math.sin(o.yaw) * cp, ly = Math.sin(o.pitch), lz = Math.cos(o.yaw) * cp, d = lookedAt(f, m.head, lx, ly, lz, out); if (d < AID) return out;
    const far = Math.hypot(dx, dz) / cp; out[0] = m.head[0] + lx * far; out[1] = clamp(m.head[1] + ly * far, f.y + 0.1, f.head[1] + 0.2); out[2] = m.head[2] + lz * far; return out;
  }
  // ---- where a blow has carried the board: along with the blade at once; then he throws it back against that side, and a little too far, which opens the other one
  carry(dt) { const q = this.knock; if (!q) return; q.t += dt; if (q.t < q.out && !q.shut && this.closes(q)) { q.shut = true; q.out = q.t; q.over *= 0.3; } if (q.t > q.out + q.back || this.man.modeL !== 1) { this.knock = null; return; } const u = (q.t - q.out) / q.back, w = u < 0 ? 1 : -q.over * clamp(4 * u) * clamp(3 * (1 - u)), L = this.man.lean; L[21] += q.x * w; L[22] += q.y * w; L[25] += q.turn * w; L[24] += q.tip * w; if (q.pull) L[23] += q.pull * w; }
  // he sets himself against a board that is being carried off: covers himself anew, or brings it over to the side that lies open
  closes(q) { const o = this.order; return (this.cover > 0.2 && this.coverT > 0 && this.coverT < q.t - 0.01) || (q.x !== 0 && (o.side - q.side) * -Math.sign(q.x) > TUNE.carry.shut); }
  // from which side the last blows came: the board already stands there
  get leans() { const q = this.met, S = TUNE.same; return q && q.n > 1 && this.t0 - q.t < S.time * 0.7 ? (q.key === 'right' ? 1 : q.key === 'left' ? -1 : 0) * Math.min(S.most, q.n - 1) * S.side : 0; }
  // how many blows from this side, or on this line, came one after the other before this one
  again(key) { const S = TUNE.same, q = this.met, n = q && q.key === key && this.t0 - q.t < S.time ? Math.min(S.most, q.n) : 0; this.met = { key, n: n + 1, t: this.t0 }; return n; }
  // ---- shield: follows the look, higher and firmer when he covers himself; swings aside with his own blows; sinks when he has no breath
  shield(o, dt, cover) {
    const L = this.man.lean, m = this.man; if (m.modeL === 2) this.shaft(cover); if (m.modeL !== 1) { L[1] = L[6] = 0; L.fill(0, 21, 27); return; }
    const c = this.cover, big = this.kind.shieldWeight > 5, tired = clamp((TIRED - this.breath) / TIRED) + 0.4 * (this.wounds.armL ?? 0); this.sag += (tired - this.sag) * Math.min(1, dt * 2); const a = this.aside; if (a) { const s = this.move ? (big ? 0.6 : 0.85) : 1; /* in his own blow a heavy board is not thrown as far as a light one */ L[21] = a[0] * s; L[22] = a[1] * s - 0.06 * this.sag; L[23] = 0; L[24] = 0; L[25] = a[2]; L[1] = 0; L[6] = 5 * this.sag; this.rimLow(dt, 0); return; }
    const up = clamp(o.pitch * 2.4 + (big ? 0 : 0.1), -1, 1), k = (0.35 + 0.65 * c) * (this.caught ? NET.bound : 1), held = this.knock && this.knock.x && this.knock.t < this.knock.out ? 0 : 1, side = clamp(o.side + this.leans, -1, 1) * held, rest = 1 - c; // held: the other's blade has the board now. A man who does not cover himself lets the heavy board rest lower and to his left
    L[21] = side * (big ? 0.14 : 0.24) * k + (big ? 0.18 : 0.17) * rest; L[22] = up * (up > 0 ? (big ? 0.2 : 0.27) : big ? 0.16 : 0.42) * k + 0.05 * c - (big ? 0.2 : 0.15) * rest - 0.13 * this.sag; L[21] += this.leans * held * TUNE.same.over * (1 - Math.abs(clamp(o.side, -1, 1))); L[23] = 0.07 * c - 0.05 * rest; L[24] = -up * 9 * k + 5 * this.sag; L[25] = side * 16 * k; L[26] = 0; if (this.caught) { const [x, y, a] = NET.drag; L[21] += x; L[22] += y; L[24] += a; } L[1] = -0.035 * c; L[6] = 4 * c + 5 * this.sag;
    // Damped twist around the hand, driven by contact height and offset.
    // The full-size scutum recoils more slowly than a light bronze shield.
    const impact = this.guardHit;
    if (impact?.board && impact.age < .35) {
      const t = impact.age, mass = this.kind.shieldWeight;
      const ring = Math.sin(t*(66-4*mass))*Math.exp(-t*11)*impact.force*(impact.turned?.6:1);
      L[25] += impact.offset * ring * (10-.75*mass);
      L[24] -= impact.high * ring * (9-.65*mass);
      L[23] -= .024*impact.force*Math.sin(Math.PI*clamp(t/.16))*Math.min(1,4/mass);
    }
    this.rimLow(dt, c);
  }
  // he looks over the rim, and his helmet guards what is above it. While he covers himself the rim stays just under his eyes (duck); at all other times, in his own blows too, further down (sink), or the board would jump up before him and drop again
  rimLow(dt, c) {
    const m = this.man, L = m.lean, p = m.body.plate; m.toDir(p.up, UP); const rim = m.shieldC[1] + Math.abs(UP[1]) * p.hh - m.head[1], rise = 0.08 * clamp((rim - this.rim) / dt, 0, 4), watch = c > 0.3 && this.foe?.attacking && this.foe.line !== 'bash', go = (was, over) => clamp(was + over * Math.min(1, dt * (over > 0 ? 16 : 5)), 0, 0.45); this.rim = rim; this.watchT += ((watch ? 1 : 0) - this.watchT) * Math.min(1, dt * 12);
    if (this.knock) { /* it is not his own doing */ } else if (c > 0.3) this.duck = go(this.duck, rim + SEE + (WATCH[this.kind.shieldWeight > 5 ? 0 : 1] - SEE) * this.watchT + rise); else this.sink = go(this.sink, rim + LOW + rise); L[22] -= this.duck * c + this.sink * (1 - c);
  }
  // a man with a trident wards off with the shaft
  shaft(cover) { const m = this.man, p = m.kit.moves.parry; if (!p) return; if (cover) { if (m.act !== p && !this.move) m.play('parry', 1.5); else if (m.act === p && m.t >= p.meet) m.speed = 0; } else if (m.act === p && m.speed === 0) m.cancel(0.12); }
  walk(o, dt) {
    const m = this.man, K = this.kind, T = TUNE, c = Math.cos(m.yaw), s = Math.sin(m.yaw), foe = this.foe?.man; let r = clamp(o.right, -1, 1), f = clamp(o.forward, -1, 1); const l = Math.hypot(r, f); if (l > 1) { r /= l; f /= l; }
    let top = K.pace * (1 - 0.32 * this.cover) * (1 - 0.45 * clamp(this.limp)) * (this.spent ? 0.75 : 1); if (o.sprint && f>0 && this.state==='free' && !this.busy && !this.caught && !this.spent && this.cover<.1) top *= 1.32;
    if (this.attacking) top *= this.state === 'drive' ? 0.6 : 0.75; if (this.busy > 0 || this.state === 'back') top *= 0.55; if (this.caught) top *= NET.slow; else if (this.state === 'cast') top *= 0.4; else if (this.state === 'haul') top *= 0.55; f *= f > 0 ? 1 : 0.74 + 0.02 * Math.max(0, 15 - K.weight); /* a man without armour gives ground nearly as fast as he takes it */ r *= 0.85; m.accel = this.dashWait > T.dash[2] - T.dash[1] - 0.2 ? 22 : l > 0.14 ? STEP[0] : STEP[1]; // he stops himself after a dash
   
    let vf = f * top, vr = r * top; if (this.dashT > 0) { this.dashT -= dt; vf = this.dashF * this.dashV; vr = this.dashR * this.dashV; m.accel = 32; }
    if (this.state === 'drive' && foe && !this.landed && this.toward > 0.015) { // he steps into his blow, as far as one step goes
      const d = this.far(), goal = this.line === 'bash' ? this.least() : this.reach(this.line) - (this.cutting ? EDGE : 0.12) - LOWER.near * (this.low ?? 0) + (this.passing ? clamp(this.ends(this.clip)[2] - this.ends(this.clipFor(this.line))[2], -0.1, 0.3) : 0), gap = d - goal, off = Math.abs(wrap(o.yaw - Math.atan2(foe.x - m.x, foe.z - m.z))); if (off < 0.5 && f > -0.3) { const point = !this.cutting && this.line!=='bash' && this.line!=='hook';
        const legs = (1-.32*clamp(this.limp))*(this.spent ? .72 : 1);
        const step = (this.passing ? PASS.step : T.lunge*(point ? 1.12 : .94))*legs;
        vf = clamp(clamp(gap,-.3,step)/(this.toward+.03),-1.2,(point ? 3.85 : 3.2)*legs);
        m.accel = (point ? 29 : 23)*legs; }
    }
    // Catch a long miss with the front foot. A movement order takes priority.
    if (this.state==='back' && !this.landed && !this.halt && l<.12 && this.dashT<=0 &&
        this.line!=='bash' && this.line!=='hook' && this.t<.24 && this.far()>this.least()) {
      vf = -.68*this.extension*Math.sin(Math.PI*this.t/.24);
    }
    m.wantX = -vr * c + vf * s; m.wantZ = vr * s + vf * c; this.pace = this.dashT > 0 ? 0 : Math.hypot(vf, vr); this.backs = vf < -0.3; // his left is +x: right is minus
    if (m.acc && !(this.pushT > 0) && this.state !== 'drive') { const go = this.dashT > 0 ? 2 : l > 0.2 ? 1 : 0; if (go > (this.goes ?? 0)) { const w = Math.hypot(m.wantX, m.wantZ) || 1, a = m.accel * SET_OFF; if (Math.hypot(m.vx, m.vz) < 0.5 || go > 1) { m.acc[0] = (m.wantX / w) * a; m.acc[1] = (m.wantZ / w) * a; } } this.goes = go; } // he pushes off with the leg he stands on: the first picture already has some of it
    if (this.pushT > 0) { this.pushT -= dt; m.wantX = this.pushX; m.wantZ = this.pushZ; m.accel = 16; }
    // Leave room to plant the lead foot before either weapon reaches.
    // A held attack can be aimed or cancelled. Commit the step on release.
    m.preparing = this.state === 'draw' || this.state === 'hold';
    m.strideRoom = 0;
    if (foe) { // nobody walks through the other man
      const dx = foe.x - m.x, dz = foe.z - m.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d, room = d - this.least(), v = m.wantX * ux + m.wantZ * uz, his = -(foe.vx * ux + foe.vz * uz), both = Math.max(0, m.vx * ux + m.vz * uz) + his, soon = his > 0.4 && room < (both * both) / (4 * BRAKE), most = Math.max(-1.2, room * (soon ? 3.5 : 7)); /* soon: both come, and only braking hard keeps them apart */ if (soon) m.accel = BRAKE; if (v > most) { m.wantX += ux * (most - v); m.wantZ += uz * (most - v); if (room < 0.05) m.accel = Math.max(26, m.accel); }
      if (this.state === 'free' && !this.caught && this.dashT <= 0 && !(this.pushT > 0) && this.cover < .35) {
        const reach = Math.max(this.reach(), this.foe.reach?.() ?? 1.5);
        m.strideRoom = clamp((d - reach - .62 - .18 * both) / .70);
      }
    }
  }
  air(dt, cover) {
    const T = TUNE, moving = clamp((this.pace ?? 0) / 1.5), rest = T.breath * this.kind.air * (1 - 0.45 * moving) * (this.sinceBlow < 0.8 ? 0.35 : 1) * (0.55 + 0.45 * (this.strength / 100)) * (0.5 + this.wind / 200); this.breath = clamp(this.breath + (cover ? rest * 0.32 : this.attacking ? (this.state === 'hold' ? -9 : 0) : rest) * dt, 0, Math.min(100, this.wind + 25));
    if (this.breath < 3 || this.wind < T.windLeast + 0.5) this.dregs += dt; if (this.dregs > T.drop && this.breath < 1) return this.beaten('breath'); // nobody goes on for ever on nothing
    const run = (this.pace ?? 0) - T.easy; this.ran = clamp(this.ran + (run > 0 ? dt : -2 * dt), 0, 3); if (run > 0) this.work(run * (0.3 + this.kind.weight / 24) * (this.backs ? T.runBack : T.run) * clamp(this.ran - 0.8) * dt); // a few steps cost nothing, running does
    if (cover) this.work(T.coverCost * (0.2 + this.kind.shieldWeight / 12) * dt); if (this.bleeding > 0) { this.strength -= this.bleeding * dt; this.bleeding *= 1 - TUNE.bleed.clot * dt; if (this.strength <= 0) this.beaten('wounds'); }
  }
  pushed(x, z, v, t) { this.pushX = x * v; this.pushZ = z * v; this.pushT = t; }
  // No breath left to stand up against this blow. True when that ends his fight: the more he has spent for good, the sooner.
  empty() { if (this.wind > TUNE.collapse || this.breath > 0.5 + (TUNE.collapse - this.wind) * TUNE.sink + Math.max(0, this.dregs - 10) * TUNE.dregs) return false; this.beaten('breath'); return true; }

  // ---- after his figure has moved: what did the blade meet?
  after(dt) {
    if (this.halt && this.halt.what === 'board') this.keepOut(); this.blade.follow(dt); const mv = this.move, m = this.man; if (!mv || !this.foe || this.foe.gaveUp || this.line === 'bash' || this.line === 'hook' || (this.state !== 'drive' && this.state !== 'back')) return; if (this.sweep) return this.cutThrough(mv); if (this.state !== 'drive' || this.landed || m.t < this.top + (mv.hit - this.top) * 0.35) return;
    const h = this.blade.meets(this.foe.man); if (!h) return; this.landed = true; m.struck = true; const f = this.blade.touch(this.foe.man, Object.assign(h, { s: 1, len: 0, part: PARTS_OF_BODY.findIndex((q) => q[0] === h.what) })); this.foe.struck(this, f); this.rests(f);
  }
  // The edge goes through what it meets, one part after the other, each time weaker, until something stops it
  cutThrough(mv) {
    const m = this.man, w = this.sweep, foe = this.foe, C = TUNE.sweep; if (w.over || m.t < this.top + (mv.hit - this.top) * C.from) return; if (m.t > mv.hit + TUNE.cut.on * 1.3 && !w.on) { w.over = true; return; }
    for (const h of this.blade.sweeps(foe.man, w, !!this.kind.bent)) {
      const board = h.what === 'shield' || h.what === 'shaft'; if (board && w.hits) { w.over = true; this.stopped(h.what === 'shaft' ? 'shaft' : 'board', h); break; } // the rest of a blow that has done its work
      h.power = w.power * (board ? 1 : clamp(h.speed / C.full, C.slow, 1) * (h.s > C.best ? 1 : C.fist + ((1 - C.fist) * (h.s - 0.4)) / (C.best - 0.4))); this.landed = true; m.struck = true; m.checkBlade = !!board; if (!board) w.done.push(h.part); if (w.hits++) h.same = true; w.last = h; w.on = !board; foe.struck(this, h);
      if (this.sweep !== w || foe.gaveUp) { if (board) this.keepOut(); return; } const hard = foe.kind.armour[h.what] ?? 0; w.power *= hard > 0.6 ? 0 : C.left[h.what] ?? C.limb; if (board || w.hits >= C.most || w.power < C.least) { w.over = true; if (board || hard > 0.6) this.stopped(h.what === 'shaft' ? 'shaft' : board ? 'board' : 'metal', h); break; }
    }
    if (w.on && !this.drag && this.state === 'drive' && (foe.kind.armour[w.last.what] ?? 0) <= 0.6) { this.drag = m.speed; m.speed *= HALT.slow[0]; } // the edge drags through flesh, and comes out slower than it went in
    if (!w.on || w.over || !w.touching) this.frees();
    if (w.on && (w.over || !w.touching)) { w.on = false; const h = w.last, k = foe.kind.armour[h.what] ?? 0; if (k <= 0.6) foe.tell?.('through', { by: this, line: this.line, what: h.what, at: h.path ? h.path[h.path.length - 1].slice() : h.at, dir: h.dir, speed: h.speed * 0.8 }); w.on = false; }
  }
  frees() { if (this.drag && this.state === 'drive') this.man.speed = this.drag * HALT.slow[1]; this.drag = 0; }
  // A board, a shaft or metal stops the weapon: it stands there a moment, and is then thrown back into his guard. It never goes on along the recorded way, which would lead it through the board
  stopped(what = 'board', h = null) { if (this.state !== 'drive') return; const m = this.man, H = HALT[what]; this.drag = 0; m.t = Math.max(m.t, 0); this.home2(this.cutting || what === 'metal'); m.speed = 0; this.halt = { t: 0, what, hold: H.hold, dir: h?.dir ?? null, edge: h ? [h.u, h.v] : null }; if (what === 'board') this.keepOut(); }
  // the same for a point: a board stops it, metal turns it off, flesh holds it for a moment before the arm draws it out
  rests(h) {
    if (h.what === 'shield' || h.what === 'shaft') { if (this.state === 'drive') this.stopped(h.what === 'shaft' ? 'shaft' : 'board', h); else { this.halt = { t: HALT.board.hold, what: 'board', hold: 0, done: true, edge: [h.u, h.v] }; this.keepOut(); } return; }
    if (this.state !== 'drive') return; if ((this.foe.kind.armour[h.what] ?? 0) > 0.8) return this.stopped('metal', h); this.halt = { t: 0, what: 'stab', hold: HALT.stab.hold, speed: this.man.speed }; this.man.speed = 0.12 * this.man.speed;
  }
  // true while the weapon stands where it was stopped
  halted(dt) {
    const q = this.halt, m = this.man; if (!q) return false; q.t += dt; const F = m.fix; if (q.t < q.hold) { const g = Math.exp(13 * dt); for (let i = 0; i < 3; i++) F[i] *= g; return true; }
    if (!q.done) { q.done = true; if (q.what === 'stab') { m.speed = q.speed; this.halt = null; return false; } const H = HALT[q.what], c = Math.cos(m.yaw), s = Math.sin(m.yaw), d = q.dir ?? [s, 0, c], x = d[0] * c - d[2] * s; if (m.act === this.move) { if (q.what === 'board' && this.cutting) m.speed = -HALT.away[0]; else m.cancel(H.back); } m.vel[12] -= x * H.kick; m.vel[13] += (q.what === 'metal' ? 0.5 : 0.15) * H.kick - d[1] * 0.5 * H.kick; m.vel[14] -= 0.7 * H.kick; }
    if (m.speed < 0 && m.act === this.move && q.t > q.hold + HALT.away[1]) m.cancel(HALT[q.what].back);
    const long = m.gear.weapon.length > 1; if (q.what === 'board' && q.t < q.hold + HALT.keep * 0.6) { const u = clamp((q.t - q.hold) / 0.07), k = HALT.haul[long ? 1 : 0] * Math.exp(13 * dt), a = long ? m.toDir(m.axisNow(UP), UP) : [Math.sin(m.yaw), 0, Math.cos(m.yaw)], c = Math.cos(m.yaw), s = Math.sin(m.yaw), x = -a[0] * k * u, y = -a[1] * k * u, z = -a[2] * k * u, g = 1 - Math.exp(-dt * 30); F[0] += (x * c - z * s - F[0]) * g; F[1] += (y - F[1]) * g; F[2] += (x * s + z * c - F[2]) * g; }
    if (q.t > q.hold + HALT.keep) this.halt = null; return false;
  }
  // The blade that the board has caught stays before it: what of it stands behind is drawn out along the way the board faces, at once, so that no picture shows it inside
  keepOut() {
    const m = this.man, f = this.foe?.man, F = m.fix; if (!m.gear?.weapon || !m.modeR || !f || f.modeL !== 1 || !f.body.plate) return; const c = Math.cos(m.yaw), s = Math.sin(m.yaw); const at = this.halt?.edge ?? null, first = !this.halt || this.halt.t === 0; let d = this.blade.depth(f, UP, at), left = first ? 9 : HALT.step * this.blade.dt; // at the moment of the stop it is before the board at once; later no picture may show a jump
    for (let n = 0; n < 4 && d > 0.004 && left > 0; n++) { const g = Math.min(d, left), was = [F[0], F[1], F[2]], x = UP[0] * g, y = UP[1] * g, z = UP[2] * g; left -= g; F[0] += x * c - z * s; F[1] += y; F[2] += x * s + z * c; const l = Math.hypot(F[0], F[1], F[2]); if (l > HALT.arm) for (let i = 0; i < 3; i++) F[i] *= HALT.arm / l; const hooks = m.hooks; m.hooks = []; m.solve(0); const e = this.blade.depth(f, UP, at); if (e > d - g * 0.1) { F.set(was); m.solve(0); m.hooks = hooks; return; } /* the arm can give no more */ m.hooks = hooks; d = e; }
  }
  // A blade arrives at this man. h: what the blade met, see Blade; power: what is left of a cut; same: another part of the same blow
  parryWindow(by) {
    const [slow, fast] = TUNE.parry;
    return (slow + (fast-slow)*clamp(by.tells ?? by.skill)) * (this.kind.shieldWeight>5 ? 1 : 1.3);
  }
  struck(by, h) {
    const m = this.man, a = by.man, b = BLOWS[by.line] ?? BLOWS.thrust, cut = !!b.cut, again = h.same ? 0 : this.again(cut ? b.from : by.line), dx = m.x - a.x, dz = m.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, k = b.force * (0.7 + 0.6 * by.charge) * (by.spent ? 0.7 : 1), way = { cut: a.fork ? 'fork' : cut ? 'slash' : 'thrust', dir: h.dir ?? [ux, 0, uz], axis: h.axis ?? [ux, 0, uz], len: h.len ?? 0, speed: h.speed ?? 0, line: by.line };
    const late0 = this.coverT < this.parryWindow(by) * (1 + TUNE.same.late * again); if (cut && late0 && !h.same && m.modeL === 1 && /^(arm|hand)L$/.test(h.what) && this.faces(b.from)) h = { ...h, what: 'shield', part: -1, u: b.from === 'right' ? 1 : -1, v: 0 }; // the arm goes out behind its board towards the cut: what would touch it is caught by the rim
    // Keep the first swept contact for the visible arm. Subsequent samples
    // of a cut through flesh must not drag the sword from limb to limb.
    const board = h.what === 'shield', shaft = h.what === 'shaft';
    const armour = board || shaft ? 0 : Math.max(this.kind.armour[h.what] ?? 0, this.shoulder(h,b,by));
    const metalHit = armour > .8;
    if (h.at && (!h.same || board || shaft || metalHit)) {
      const hold = board ? HALT.board.hold : shaft ? HALT.shaft.hold : metalHit ? HALT.metal.hold : cut ? .012 : HALT.stab.hold;
      a.weaponContact = { age:0, hold, at:h.at.slice(), s:h.s ?? 1,
        shield:board ? m : null, u:h.u, v:h.v };
    }
    if (h.what === 'shield' || h.what === 'shaft') {
      const turned = late0 && (cut ? this.faces(b.from) : Math.max(Math.abs(h.u), Math.abs(h.v)) < MIDDLE); // a light shield is quicker
      if (cut) { const p = 0.25 * Math.min(1, k), e = [0, 1, 2].map((i) => h.at[i] + way.dir[i] * p); way.len = p; way.path = [h.at, e]; }
      by.stats.blocked++; m.jolt(ux * k * (turned ? 0.35 : cut ? 0.5 : 0.8), cut ? 0 : h.v > 0.3 ? -0.3 : 0.2, uz * k * (turned ? 0.35 : cut ? 0.5 : 0.8), 1); if (!cut) m.vel[25] += h.u * 90 * k; a.jolt(-ux * 0.45, 0.1, -uz * 0.45, 1);
      const side = b.from==='left' ? 1 : b.from==='right' ? -1 : Math.sign(h.u || 1);
      this.guardHit = {age:0, board, offset:clamp(h.u || 0,-1,1), at:h.at?.slice(), side, high:clamp(h.v || 0,-1,1), force:k, turned, blade:!!h.blade};
      if (turned) {
        by.deflected = {age:0, side:-side, force:k};
        a.vel[12] += side * 2.4 * k;
        a.vel[15] += side * 155 * k;
        this.stats.parried++; this.riposteT = TUNE.riposte.time; by.foiled(ux, uz); this.breath = Math.min(100, this.breath + 6); this.tell('parry', { ...h, ...way, by, k }); return; }
      by.stalled = this.cover > 0.5; if (cut && m.modeL === 1) this.carried(by, b.from, k, again);
      this.work(TUNE.blockCost * (b.guard ?? 1) * (again ? TUNE.same.cost : 1) * k * (this.cover > 0.5 ? 1 : 1.35) * (this.kind.shieldWeight > 5 ? 0.9 : 0.95)); this.tell('block', { ...h, ...way, by, k, rim: h.what === 'shield' && Math.max(Math.abs(h.u), Math.abs(h.v)) > RIM }); if (a.gear.weapon.length > 1 && !cut) { const two = a.fork ? 1 : 0, w = HOLD.speed[two] * Math.min(1.25, k); this.pushed(ux, uz, w, HOLD.time[two]); if (two && this.state === 'draw') { m.cancel(0.1); this.end(0.12); } } // a long point against the board holds a man off; with two hands behind it he does not get his arm back under it either
      if (!this.empty() && this.breath <= 0) this.stagger(ux, uz, 0.7); return;
    }
    const power = (h.power ?? 1) * (by.behind0 ? TUNE.behind.harm : 1), limb = /arm|hand|thigh|shin/.test(h.what), raw = (1 - TUNE.same.ride * (h.same ? this.rode ?? 0 : (this.rode = again))) * TUNE.harm * b.harm * power * (cut && limb ? TUNE.limb : 1) * ((cut ? by.kind.edge : by.kind.point) ?? 1) * (0.65 + 0.7 * by.charge) * PLACE[h.what] * (b.prey?.[h.what] ?? 1) * (1 - armour) * (by.spent ? (cut ? 0.5 : 0.75) : 1) * rnd(0.9, 1.1), wound = Math.min(TUNE.deep, by.pays * TUNE.deep * (1 - Math.exp(-raw / TUNE.deep))), bare = wound > TUNE.open[cut ? 1 : 0]; if (!h.same) { by.stats.hits++; this.stats.taken++; } this.strength -= wound; this.wounds[h.what] = clamp((this.wounds[h.what] ?? 0) + wound / 40); if (bare) this.bleeding = Math.min(TUNE.bleed.most, this.bleeding + wound * TUNE.bleed[cut ? (limb ? 'limb' : 'cut') : 'stab']); this.wind = Math.max(TUNE.windLeast, this.wind - wound * TUNE.tire[limb ? 1 : 0]);
    Object.assign(way, { depth: armour > 0.8 ? 0 : (cut ? 0.004 : 0.012) + (wound / TUNE.deep) * (cut ? 0.035 : 0.13), bone: BONES[h.what] }); if (!a.fork && wound < GRAZE && armour <= 0.8) way.cut = 'graze';
    const late = this.state === 'drive' && !this.landed && this.toward < TUNE.late, metal = armour > 0.8, might = k * (h.power ?? 1), crack = metal && b.from === 'up' && h.what === 'head' && might > REACT.crack, knock = metal ? !crack && might < REACT.metal : wound < REACT.light, leg = /thigh|shin/.test(h.what), n = HURT[h.what];
    const stun = metal ? 0.22 : (REACT.stun[0] + (REACT.stun[1] - REACT.stun[0]) * clamp(wound / 30)) * (b.stun ?? 1); // his own blow is as good as there: both are hit
    if (!h.same) {
      const side = way.dir[0]*Math.cos(m.yaw)-way.dir[2]*Math.sin(m.yaw);
      this.lastHit = {age:0, side:clamp(side,-1,1), part:h.what, force:clamp(might,.3,1.6)};
    }
    if (!h.same) this.gives(h.what, way.dir, metal ? 0.5 * might : clamp(0.35 + wound / 32, 0, 1.3), by);
    if (knock || (h.same && this.reel > 0)) { /* he is already reeling from the first part of it; or it was only a knock, and he goes on with what he does */ } else if (late) this.sore = stun; else if (crack && !this.empty()) this.stagger(ux, uz, REACT.reel); else {
      if (this.attacking) m.cancel(0.08); this.end(stun); this.aside = metal ? null : ASIDE.back; this.twist = 0; this.reel = stun; if (this.has(n)) m.play(n, 1); else if (!leg || bare) m.play(rnd() < 0.5 && this.has('hit1') ? 'hit1' : 'hit2', 1.1); const step = wound > REACT.step; this.pushed(ux, uz, (step ? 1.5 : 0.8) * Math.min(1.2, k), step ? 0.26 : 0.14);
    }
    const j = h.same ? 0.35 : knock ? 0.5 : 1; this.work((metal ? 3.5 : 8) * k * j); m.jolt(ux * k * j, leg ? -0.4 * j : 0.2 * j, uz * k * j, metal ? 0.55 : 0.9); if (!h.same) a.jolt(-ux * 0.25, 0, -uz * 0.25, 1); this.tell(metal ? 'armour' : 'wound', { ...h, ...way, by, k, wound, bare, knock, crack, might, pays: by.pays > 1 }); if (this.strength <= 0) this.beaten('wounds'); else this.empty();
  }
  // How a body answers, beside the clip: by the place, the way of the blade and how hard. The head snaps the way of the blow, the trunk turns with it, a leg gives under him, an arm is driven off. In his own frame, as speeds for the springs of HeroMan
  gives(what, dir, f, by) {
    const m = this.man, v = m.vel, c = Math.cos(m.yaw), s = Math.sin(m.yaw), x = dir[0] * c - dir[2] * s, y = dir[1], z = dir[0] * s + dir[2] * c, G = GIVE; if (!(f > 0)) return; void by; // x: to his left, z: the way he faces
    if (what === 'head' || what === 'neck') { v[11] -= x * G.head * f; v[9] += (-z * 0.7 - y * 0.8) * G.head * f; v[10] += x * G.head * 0.5 * f; v[8] -= x * G.bend * 0.5 * f; }
    else if (what === 'chest' || what === 'belly') { v[7] += x * G.twist * f; v[8] -= x * G.bend * f; v[6] += (what === 'belly' ? 1 : -0.6) * G.bow * f; v[1] -= (what === 'belly' ? 0.35 : 0.1) * f; }
    else if (/thigh|shin/.test(what)) { const q = /L$/.test(what) ? 1 : -1; v[1] -= G.buckle * f; v[0] += q * 0.5 * f; v[8] -= q * G.bend * 0.8 * f; v[6] += G.bow * 0.6 * f; }
    else if (/L$/.test(what)) { v[21] += x * 1.6 * f; v[22] += y * 1.2 * f; v[23] += Math.min(0, z) * 2 * f; v[7] += (x * 0.5 + 0.5) * G.twist * f; }
    else { v[12] += x * 3 * f; v[13] += y * 2.5 * f; v[14] += Math.min(0, z) * 2.5 * f; v[7] -= 0.5 * G.twist * f; }
  }
  // the shoulder guard: he stands with the left shoulder ahead, and what comes from there or from above must pass it
  shoulder(h, b, by) { const G = GALERUS; if (!this.kind.galerus || this.state === 'drive' || this.reel > 0 || !G.parts.test(h.what) || !/right|up|front/.test(b.from)) return 0; const m = this.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw), x = (h.at[0] - m.x) * c - (h.at[2] - m.z) * s, off = wrap(m.yaw - Math.atan2(by.man.x - m.x, by.man.z - m.z)); if (off > G.turn || (b.from === 'front' && x < 0.08)) return 0; return h.what === 'chest' ? G.chest : G.armour; }
  // does he hold his shield to the side from which this blow comes? In the middle is good enough, the wrong side is not
  faces(from) { const o = this.order; return from === 'right' ? o.side > -WRONG : from === 'left' ? o.side < WRONG : from === 'up' ? o.pitch > -WRONG : o.pitch < WRONG; }
  // A cut on the board takes it along: across, down or up, with a turn. The harder and the lighter the board the further; a man who covers himself holds it better.
  carried(by, from, k, again = 0) {
    const C = TUNE.carry, big = this.kind.shieldWeight > 5 ? 0 : 1, set = this.cover > 0.5 && this.coverT < C.set && this.faces(from), firm = (BLOWS[by.line].lift ?? 1) * (set ? C.firm : this.cover > 0.5 ? C.braced : 1) * (again ? C.again : 1), much = clamp(k * 1.2, 0.5, 1.6) * firm, m = this.man, yaw = by.man.yaw, side = from === 'right' ? 1 : from === 'left' ? -1 : 0, x = side * Math.cos(yaw) * Math.cos(m.yaw) + side * Math.sin(yaw) * Math.sin(m.yaw) > 0 ? 1 : -1, across = side ? x * C.across[big] * much : 0; // his own left is +
    this.knock = { t: 0, out: C.out[0] + (C.out[1] - C.out[0]) * clamp(by.charge * 1.4) * (big ? 1 : 0.9) * (set ? C.firm : 1), side: this.order.side, back: C.back, over: C.over, x: across, y: from === 'up' ? -C.down[big] * much : from === 'down' ? C.up[big] * much + C.hangs * (1 - this.cover) : 0, turn: side ? x * C.turn[big] * much : 0, tip: from === 'up' ? C.tip * much : from === 'down' ? -C.tip * much : 0 }; const q = this.knock; m.vel[21] += q.x * C.kick; m.vel[22] += q.y * C.kick; m.vel[25] += q.turn * C.kick;
  }
  // the hook: the bent blade behind the rim on his left side pulls the board open
  rimOf(out) { const f = this.foe.man, p = f.body.plate; if (f.modeL !== 1 || !p) return this.aim(out); f.toDir(p.ac, UP); const m = this.man, c = Math.cos(m.yaw), s = Math.sin(m.yaw), side = UP[0] * c - UP[2] * s < 0 ? 1 : -1; for (let i = 0; i < 3; i++) out[i] = f.shieldC[i] + UP[i] * side * p.hw * 0.95; f.toDir(p.up, UP); for (let i = 0; i < 3; i++) out[i] += UP[i] * p.hh * 0.45; return out; } // the edge on the right hand of the man who hooks
  catch() {
    const f = this.foe, m = this.man; if (f.man.modeL !== 1 || f.gaveUp) return; const a = this.rimOf(AIM), n = m.tip, x = m.mid[0] - n[0], y = m.mid[1] - n[1], z = m.mid[2] - n[2], u = clamp(((a[0] - n[0]) * x + (a[1] - n[1]) * y + (a[2] - n[2]) * z) / (x * x + y * y + z * z || 1), 0, 0.6), d = Math.hypot(a[0] - n[0] - x * u, a[1] - n[1] - y * u, a[2] - n[2] - z * u); /* the point goes past the rim: any place on the forward part of the blade may catch it */ if (d > HOOK) return; this.landed = true; m.struck = true; const dx = m.x - f.man.x, dz = m.z - f.man.z, l = Math.hypot(dx, dz) || 1, hold = f.cover > 0.5 ? TUNE.carry.braced : 1, big = f.kind.shieldWeight > 5 ? 0 : 1, at = [a[0], a[1], a[2]], q = [0, 0, 0]; onShield(f.man, a[0], a[1], a[2], q);
    f.man.pry?.(dx / l, dz / l, at); f.knock = { t: 0, out: 0.4 * hold, back: 0.15, over: 0, x: 0, y: -TUNE.carry.down[big] * 0.6 * hold, turn: 0, tip: 0, pull: 0.1 * hold }; f.work(5); this.work(2); f.tell('hooked', { by: this, at, u: q[1], v: q[2], dir: [dx / l, 0, dz / l], line: 'hook', k: hold });
  }
  entangle(net) { entangle(this, net); }
  foiled(ux, uz) { const m = this.man, open = T_FOILED * (m.modeL === 2 ? TWO : 1), A = ASIDE.foiled; if (m.modeL === 1) { m.vel[21] += A[0] * FLUNG; m.vel[22] += A[1] * FLUNG; m.vel[25] += A[2] * FLUNG; } /* his board flies open at once: that is the moment to strike */ if (this.has('foiled')) m.play('foiled', T_FOILED / open); else { m.vel[13] += 1.6; m.vel[12] += 2.4; m.vel[14] -= 3; m.vel[15] -= 200; } this.end(open); this.reel = open; this.aside = ASIDE.foiled; this.twist = TWIST[0]; this.work(8);
    // Deflect a long point past the defender. The committed step
    // carries the attacker forward, leaving room for a short reply.
    if (this.reach() > 1.9) this.pushed(ux, uz, 1.25, .22);
    else this.pushed(-ux, -uz, .7, .14);
    this.tell('foiled'); }
  stagger(ux, uz, t) { const m = this.man; m.cancel(0.08); if (this.has('stagger')) m.play('stagger', 1.2); this.end(t); this.reel = t; this.twist = 0; this.aside = ASIDE.stagger; this.pushed(ux, uz, 1.5, 0.28); this.tell('stagger'); }
  // thrown back: he stumbles away from the shove, if that is behind him
  thrown(ux, uz, t) { const m = this.man; if (!this.has('pushed') || ux * Math.sin(m.yaw) + uz * Math.cos(m.yaw) > -0.7) return this.stagger(ux, uz, t); this.end(t * 1.25); this.reel = t * 1.25; this.twist = 0; this.aside = ASIDE.stagger; m.play('pushed', 1.15); this.tell('stagger', { thrown: true }); }
  shoved(by) {
    const m = this.man, a = by.man, dx = m.x - a.x, dz = m.z - a.z, l = Math.hypot(dx, dz) || 1, heavy = clamp(push(by.kind) / push(this.kind), 0.7, 1.4), firm = (this.cover > 0.5 && this.breath > 25) || this.sinceShove < TUNE.braced || by.spent; this.sinceShove = 0; this.work((firm ? 8 : 13) * heavy); m.jolt((dx / l) * 1.3, 0.1, (dz / l) * 1.3, firm ? 0.7 : 1.1); this.tell('shove', { by, firm, at: [(m.x + a.x) / 2, m.y + 1.1, (m.z + a.z) / 2] });
    if (firm) { this.pushed(dx / l, dz / l, 0.9, 0.2); by.busy = Math.max(by.busy, 0.45); return; } if (this.empty()) return; this.thrown(dx / l, dz / l, 0.55 * heavy);
  }
  beaten(why = 'wounds') { if (this.gaveUp) return; this.strength = Math.max(0, this.strength); this.gaveUp = true; this.man.bladeWard = false; this.why = why; this.man.cancel?.(); this.end(9); this.aside = null; this.tell('beaten', { why }); }
}
