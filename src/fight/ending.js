// The ending of a bout, from the moment it is decided until the last picture: the appeal, the house, the box, the answer, mercy or the blow, the palm, the way out.
// These are methods of Bout (bout.js), kept here because another hand looks after them. No three.js: tools/fight/bout_check.mjs and tools/ending/course_check.mjs run them without a picture.
// Grades and evidence: the head of bout.js, docs/ENDING.md and colosseum-research/8-ending.md. The attendants, the palm and the bier: attend.js.
// To read: beat, curtain (undefined before, false, true), share, bier, hands, out[i].auto (his body finds the way), result. go_on(): after the answer the last picture comes at once.
import { clamp, wrap, rnd, ease } from '../arena_man.js';
import { GATES, inside, walk } from '../arena_fight.js';
import { partAt } from './contact.js';
import { RULES, BOX, BLOW, LAND, turn, gap, halt, face, step, pose } from './bout.js';
import { Attendants, act, has, clearOf, place, round } from './attend.js';

// S  seconds from the blow: the referee is there, the house shouts, all look to the box, the answer. draw: the same when nobody is beaten
const T = { appeal: 1.3, house: 5, box: 9.5, answer: 13 }, DRAW = { house: 2.6, box: 5.8, answer: 9 };
const AFTER = { turn: 1.3, offer: 2.1, order: 4.4 };        // S  seconds after the answer: it is carried out, he offers his neck, the winner is told
const DEAD = { done: 2.2, dark: 4.7, palm: 2.6 };             // S  seconds after the last blow: the result stands, the last picture of the man who died, the palm sets out
const FREE = { lap: 14, stand: 60, still: 6, walk: 14, gate: 1.4, press: 0.4, most: 85 }; // S  seconds: the lap; how long after the palm he may stand, and stand still, before it ends; the way of the man let go; in the passage; after "go on"; the longest wait of all
const PALM = { free: 2.4, dead: 3.7, off: 2.4 };             // S  seconds after the answer is carried out, and after the last blow, at which the palm sets out; metres that he goes back from a dead man before it is given to him
const DOUBT = 5;                                            // S  seconds that nobody moves when he does not strike, until the emperor lets it pass
const NEAR = { house: [1.65, 1.85], mercy: 2.2 };           // S  metres between the two while the house shouts and at the order; when he is helped up
const CUT = { after: [2.2, 1.2], shut: 0.4, dark: 0.5, open: 0.7, walk: 5.2, far: 9 }; // S  the long way over the sand is not shown: seconds of it before his eyes close (beaten, winner), to close, closed, to open; the seconds that are left to the gate; metres from the gate under which nothing is left out
const SLOW = { hurt: 0.55, spent: 0.8, lap: 1.35 };         // S  share of his pace: a wounded man, a beaten one, a winner with his palm
const CARDS = { first: -4, win: 0.4, most: 6 };             // S  points with the house for a man in his first fight; for each fight won; the most of it
const CROWN = 88;                                           // S  favour from which a wreath comes with the palm: rare
const FALLS = ['takeblow', 'collapse', 'collapse2', 'collapse3'];

class Ending {
  // ---- what the others may ask
  open() { this.curtain = false; this.begun = this.t; this.out = [0, 1].map(() => ({ t: 0, still: 0 })); this.staff = new Attendants(this); this.star = this.player ?? this.winner ?? 0; this.blows ??= []; } // star: whose ending is told in beats
  to(name) { if (this.beat === name) return; this.beat = name; this.tell('beat', this.star ?? null, null, { name }); }
  // "go on" was pressed. Nothing before the answer, and nothing that would take the decision from the winner. A key that was down already does not count
  go_on() {
    const held = this.t - (this.lastGo ?? -9) < 0.12; this.lastGo = this.t; if (!/verdict|end/.test(this.state) || this.curtain !== false) return false; if (held && !this.hurry) return false;
    if (this.state === 'verdict') { if (this.draw) this.finish('draw'); else if (this.stage === 'dead') this.finish('killed'); else if (this.stage === 'spared') this.finish('spared'); else if (this.released) this.finish(this.how); else return false; } this.hurry ??= this.t + FREE.press; return true;
  }
  last() { if (this.curtain || !this.result) return; this.curtain = true; this.tell('curtain', this.star ?? null, null, { result: this.result }); }
  note(kind, i, by, d) { if (kind === 'wound' && !d.death) (this.blows ??= []).push({ t: this.fought, who: by, line: d.line ?? this.fighters[by]?.line ?? null, what: d.what, wound: d.wound ?? 0 }); } // for the story at the end
  who(i) { return i === null || i === undefined ? null : i === (this.player ?? 0) ? 'me' : 'foe'; }

  // Both stop, standing. The house has asked for it, or they gave in at the same moment, or it has lasted too long.
  both(why) { this.go('appeal'); this.draw = true; this.how = why; this.loser = this.winner = null; const p = this.pair; p.did = 0; p.home = null; p.wounded = false; p.winner = this.fighters[0].man; p.beaten = this.fighters[1].man; for (const k of [0, 1]) this.drop(k); this.share = 0.5; this.goal = 1; this.tell('appeal', null, why === 'together' ? 'Both men raise a finger at the same moment.' : why === 'time' ? 'The referee stops the fight. Neither has won.' : 'The crowd shouts for both men. The referee stops the fight.', { how: why, draw: true }); this.sound('clamour', null, 1); }
  // how much of the house wants him to live: 0 to 1
  // A long fight and wounds move the house; a man who gives in before he has fought has only the usual mercy to hope for.
  judge(i) { const f = this.fighters[i], long = Math.min(1, this.fought / 100) * 7, hurt = f.strength < 50 ? RULES.pity : 0, early = this.how === 'gave in' && this.fought < RULES.early[0] ? RULES.early[1] : 0; return 1 / (1 + Math.exp(-(this.favour[i] + long + hurt + early + this.known(i) + rnd(-24, 24) - RULES.liked) / 8)); }
  // S  a man whom the house has seen win often is worth a little more to it (gravestones and walls give the fights and wins of a man: A), one whom nobody knows a little less
  known(i) { const c = this.opts?.cards?.[this.who(i)]; return Array.isArray(c) ? (c[0] > 0 ? Math.min(CARDS.most, (c[1] ?? 0) * CARDS.win) : CARDS.first) : 0; }
  // The house makes up its mind before our eyes: from an even start to what it will be, with a swing to this side and to that. Whoever writes `share` from outside (a test, a film) changes its mind
  mind(s, from, to) { if (this.goal === undefined) return; if (this.shown !== undefined && this.share !== this.shown) this.goal = this.share; const u = clamp((s - from) / (to - from)), q = this.swing ??= rnd(6.28); this.share = this.shown = clamp(0.5 + (this.goal - 0.5) * ease(u) + (u < 1 ? 0.09 * Math.sin(Math.PI * u) * Math.sin(2.6 * s + q) + 0.012 * (1 - u) * Math.sin(5 * s) : 0)); }

  appeal(dt) {
    if (this.curtain === undefined) this.open(); if (this.draw) return this.standing(dt); const i = this.loser, B = this.kneel(dt), s = this.s; this.to(s < T.appeal ? 'fall' : s < T.house ? 'appeal' : s < T.box ? 'house' : 'box'); this.waits(dt); if (s > T.appeal || !this.refs[1]) this.officials(s); else { this.officials(s); this.refs[1].go(...this.flank(B, this.fighters[1 - i].man, 1.7, this.by), B, 'watch', 1.8); }
    if (this.cue('down', this.sunk ? 1 : 0.3)) { if (this.sunk) this.settle(B, 'kneel'); else pose(B, 'kneel', 0.55); B.nod = 12; } if (this.cue('shield', 1.5)) { if (B.hasShield && B.modeL === 1) B.release(1); else if (B.fork) { B.net = 1; B.left(0); } pose(B, B.names?.kneelBare ? 'kneelBare' : 'kneel', 0.3); act(B, 'breathe', ['all/breathe'], null, 0.4, true); }
    if (this.cue('finger', 2.5)) { if (!act(B, 'pleaHigh', ['all/pleaHigh'], null, 0.4, true)) pose(B, 'appeal'); B.finger = true; B.nod = 0; this.share = this.shown = 0.5; this.goal = this.judge(i); this.sound('appeal', B); this.sound('hush', B, 0.8); this.tell('hush', i, this.text(i, 'You raise a finger. It is not yours to decide now.', '# raises a finger. He asks to be let go.')); } if (this.cue('arm', 3.4) && B.modeR && (B.fork || rnd() < 0.5)) B.release(0); // A  images show both: the sword laid down, or still in his lowered hand
    if (s > 2.5) this.mind(s, T.house - 0.4, T.box); if (this.cue('men', 0.2)) this.sets();
    if (this.cue('shout', T.house)) { const yes = this.goal > 0.5; this.sound(yes ? 'mitte' : 'against', B, 0.5 + Math.abs(this.goal - 0.5)); this.tell('clamour', i, this.shout(i), { share: this.goal, release: yes }); }
    if (this.cue('other', T.house + 1.9) && Math.abs(this.goal - 0.5) < 0.42) this.sound(this.goal > 0.5 ? 'against' : 'mitte', B, 0.55 - Math.abs(this.goal - 0.5)); // the smaller party shouts against the greater
    if (this.cue('box', T.box)) { this.tell('box', i, 'All look to the emperor.'); this.sound('hush', B, 0.8); } if (s > T.answer) { this.share = this.shown = this.goal; this.decide(i); if (!this.released) this.staff.free(); this.go('verdict'); this.to('answer'); this.announce(); }
  }
  // the men with the palm and the money set out while the house still shouts, and one who will help the beaten man up
  sets() { const day = this.opts?.day, sword = !!day?.sword && !this.draw && (this.player === null || this.winner === this.player); this.wood = sword; this.due = (this.draw ? [this.star, 1 - this.star] : [this.winner]).map((i) => [i, ['palm', sword ? 'sword' : 'money', ...(this.favour[i] > CROWN ? ['crown'] : [])]]); this.staff.plan(this.due); this.staff.out = true; }
  // what they shout, and why
  shout(i) {
    const him = this.loser === this.player ? 'you' : 'him', n = this.goal ?? this.share, w = this.how === 'would not fight' ? 'would not fight' : this.fought < RULES.early[0] ? 'early' : ''; if (n > 0.85) return 'The whole crowd shouts: let him go.'; if (n > 0.5) return 'Most of the crowd shouts: let him go.';
    if (w) return w === 'early' ? `The crowd has seen no fight. It shouts against ${him}.` : `The crowd shouts against ${him}.`; return n < 0.2 ? `The crowd shouts against ${him}.` : `The crowd is divided. More shout against ${him}.`;
  }
  decide(i) { const yes = this.share > 0.5, follows = rnd() < RULES.house + 0.1 * Math.abs(this.share - 0.5), own = RULES.mercy - (this.fighters[i].man.kind === 'thraex' ? 0.12 : 0); this.released = follows ? yes : rnd() < own; this.with = this.released === yes; } // Domitian cared little for a thraex (Suetonius, Domitian 10): S as a number
  announce() {
    const i = this.loser, r = this.released; if (r) { this.sound('release', this.fighters[i].man); this.tell('verdict', i, this.with ? this.text(i, 'The emperor lets you go.', 'The emperor lets @ go.') : this.text(i, 'The emperor lets you go, against the crowd.', 'The emperor lets @ go, against the crowd.'), { released: true }); }
    else { this.sound('hush', this.fighters[i].man, 1); this.tell('verdict', i, this.with ? 'The emperor refuses.' : 'The emperor refuses, against the crowd.', { released: false }); }
  }
  // from the knee he is on into another pose of a kneeling man, without getting up in between
  settle(m, name) { pose(m, name); if (!m.meaning) return; m.was = m.base; m.was2 = m.meaning(); m.intro = null; m.idle(0.3); }
  // the beaten man on his knee, the winner a few steps off
  kneel(dt) { const i = this.loser, B = this.body(i, dt), A = this.fighters[1 - i].man; B.accel = 4; halt(B); if (this.s < 3 && this.state === 'appeal') { face(B, A.x, A.z); B.watch(A.head[0], A.head[1], A.head[2]); } else { if (this.state === 'appeal' && this.s > T.box) { const u = turn(B, A.x, A.z); B.wantYaw = u + clamp(wrap(turn(B, BOX[0], BOX[2]) - u), -0.6, 0.6); } /* on his knee he turns a little way to the box, the rest is neck and eyes */ B.watch(...BOX); } return B; }
  waits(dt, far = 2.7) {
    const j = this.winner, f = this.fighters[j], A = f.man, B = this.fighters[1 - j].man, s = this.state === 'appeal' ? this.s : 99; if (this.you(j)) { this.steer(dt, j, []); this.leads(A, B, f.order); halt(B); return A; }
    far = this.state === 'verdict' && this.released ? NEAR.mercy : s > T.appeal + 0.5 ? (NEAR.house[0] + NEAR.house[1]) / 2 : Math.min(far, 2.3); this.body(j, dt); if (this.state === 'appeal') { if (this.cue('threat', 0.4)) pose(A, 'threat'); if (this.cue('lower', 3)) pose(A, 'lower', 0.3); } face(A, B.x, B.z); const d = gap(A, B), v = clamp((d - far) * 1.6, -1, 0.7); A.wantX = Math.abs(v) > 0.1 ? ((B.x - A.x) / d) * v : 0; A.wantZ = Math.abs(v) > 0.1 ? ((B.z - A.z) / d) * v : 0;
    if (s > T.house && s < T.box) { const u = A.wantYaw + 0.75 * Math.sin((s - T.house) * 1.1); A.wantYaw = u; A.watch(A.x + Math.sin(u) * 30, 8, A.z + Math.cos(u) * 30); } else if (s < 5) A.watch(B.head[0], B.head[1], B.head[2]); else A.watch(...BOX); return A; // he looks round the house while it shouts
  }
  // The referee brings the winner to his place before the beaten man by the arm: neither too near nor so far that he sees nothing. Only as long as he does not walk himself
  leads(A, B, o) { this.part(NEAR.house[0], 1); const d = gap(A, B); if (this.s < T.appeal && this.state === 'appeal' || Math.hypot(o.forward, o.right) > 0.1 || d < NEAR.house[1] - 0.05) return; const v = Math.min(0.55, (d - NEAR.house[0] - 0.1) * 1.5); A.wantX = ((B.x - A.x) / d) * v; A.wantZ = ((B.z - A.z) / d) * v; }
  // From shortly before the hush until the blow the two referees stand on opposite sides of the two men, an arm and a staff away from both, and out of the way of what the player looks at
  guards(look = 'watch') {
    const A = this.fighters[this.winner].man, B = this.fighters[this.loser].man, [r, q] = this.refs, side = (x, z) => (x - B.x) * (A.z - B.z) - (z - B.z) * (A.x - B.x), l = gap(A, B) || 1, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2; if (this.sideR === undefined) { const a = side(r.m.x, r.m.z), b = q ? side(q.m.x, q.m.z) : -a; this.sideR = a * b < 0 || Math.abs(a) > Math.abs(b) ? (a < 0 ? -1 : 1) : (b < 0 ? 1 : -1); }
    this.refs.forEach((e, n) => { const s = n ? -this.sideR : this.sideR; const [x, z] = place(this, e.m, [1.6, 1.9, 2.3, 2.8, 3.4], (x, z) => 1.1 * Math.abs(Math.hypot(x - mx, z - mz) - 1.8) + 9 * Math.max(0, 1.55 - Math.hypot(x - A.x, z - A.z)) + 9 * Math.max(0, 1.55 - Math.hypot(x - B.x, z - B.z)) + 4 * Math.max(0, 0.9 - (s * side(x, z)) / l)); const to = round(this, e.m, x, z, this.s > T.box || this.state !== 'appeal') ?? [e.m.x, e.m.z]; e.go(...to, B, n ? 'watch' : look, 1.7); if (this.beat === 'box' || this.beat === 'answer' || this.stage === 'spared') e.m.watch(...BOX); });
    if (q) { const l = gap(q.m, r.m) || 1; if (l < 1.6) { q.m.wantX += ((q.m.x - r.m.x) / l) * (1.6 - l) * 3; q.m.wantZ += ((q.m.z - r.m.z) / l) * (1.6 - l) * 3; } } // the first one has the right of way
  }
  guardLoser(share) { const s = this.s; this.between(this.winner, this.loser, s < 1.3 && this.state === 'appeal' ? 'stepIn' : this.state === 'appeal' ? 'holdBack' : 'bar', s < 1.4 ? 0.8 : 0.5, share); }
  // a place beside m, seen from the other man: 1 on that man's right, -1 on his left
  flank(m, o, d, s) { const u = turn(m, o.x, o.z); return [m.x + Math.cos(u) * d * s, m.z - Math.sin(u) * d * s]; }
  // The first referee runs between them and takes the arm with the sword; the second stands by the beaten man
  get by() { if (this.side2) return this.side2; const A = this.fighters[this.winner].man, B = this.fighters[this.loser].man, R = this.refs[0].m, u = turn(B, A.x, A.z); return (this.side2 = has(R, 'referee/holdArm') || (R.x - B.x) * Math.cos(u) - (R.z - B.z) * Math.sin(u) > 0 ? -1 : 1); } // on the other side than the first
  officials(s) {
    if (s > T.box - 3.4) return this.guards(); // he lets go of the arm before all look to the box
    const [r, q] = this.refs, A = this.fighters[this.winner].man, B = this.fighters[this.loser].man, R = r.m; if (s > T.appeal && has(R, 'referee/holdArm')) { R.names.holdArm ??= ['referee/holdArm', 'referee/part']; const c = Math.cos(A.yaw), n = Math.sin(A.yaw); const [x, z] = this.around(R, A, -c * 0.84 + n * 0.1, n * 0.84 + c * 0.1); r.go(x, z, A, 'holdArm', 2.2); if (s > T.box) R.watch(...BOX); } else this.guardLoser(0.62);
    if (q && s > T.appeal) { let [x, z] = clearOf(this, ...this.flank(B, A, 1.6, this.by)); const l = gap(q.m, R); if (l < 1.05) { x = q.m.x + ((q.m.x - R.x) / l) * 0.8; z = q.m.z + ((q.m.z - R.z) / l) * 0.8; } /* the first one has the right of way */ q.go(x, z, B, 'watch', 1.5); if (s > T.box) q.m.watch(...BOX); }
  }
  // the way of R to a place close to A (x, z from him): round him at arm's length, never through him
  around(R, A, x, z) {
    const u = Math.atan2(R.x - A.x, R.z - A.z), d = wrap(Math.atan2(x, z) - u), l = Math.hypot(R.x - A.x, R.z - A.z); if (Math.abs(d) < 0.7 || l > 4) return [A.x + x, A.z + z];
    const a = u + Math.sign(d) * 0.7, r = clamp(l, 1.05, 1.6); return [A.x + Math.sin(a) * r, A.z + Math.cos(a) * r];
  }
  beside(m, d, r) { const A = this.fighters[this.winner].man, u = turn(m, A.x, A.z), s = (r.m.x - m.x) * Math.cos(u) - (r.m.z - m.z) * Math.sin(u) > 0 ? 1 : -1; return [m.x + Math.cos(u) * d * s, m.z - Math.sin(u) * d * s]; }

  // ---- a draw: both stand, weapons down
  standing(dt) {
    const s = this.s; this.to(s < DRAW.house ? 'appeal' : s < DRAW.box ? 'house' : 'box'); if (this.cue('men', 1)) this.sets(); this.mind(s, 1.2, DRAW.box);
    this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i, []); else { const m = this.body(i, dt), o = this.fighters[1 - i].man, d = gap(m, o); halt(m); if (d < 2.7) { m.wantX = ((m.x - o.x) / d) * 0.6; m.wantZ = ((m.z - o.z) / d) * 0.6; } if (s < 2.5) { face(m, o.x, o.z); m.watch(o.head[0], o.head[1], o.head[2]); } else { m.wantYaw = Math.PI + (i ? 0.35 : -0.35) + 0.2 * Math.sin(s * 0.8 + i); m.watch(...BOX); } } f.gaveUp = false; }); this.part(RULES.near, 1); const men = this.fighters.map((f) => f.man);
    if (this.cue('low', 0.8)) men.forEach((m, i) => { if (!this.you(i)) pose(m, 'lower', 0.35); }); if (this.cue('call', DRAW.house)) { this.sound('mitte'); this.tell('clamour', null, 'The crowd shouts: let both go.', { share: 1, release: true, draw: true }); } if (this.cue('box', DRAW.box)) { this.tell('box', null, 'All look to the emperor.'); this.sound('hush', null, 0.7); } this.between(0, 1, s < 5 ? 'bar' : 'watch', s < 5 ? 0.4 : 1.6); if (s < DRAW.answer) return;
    if (this.how === 'house' && !this.asked && rnd() < 0.4) { this.asked = this.fought + rnd(25, 45); this.draw = false; this.shut(); this.go('pause'); this.why = 'refused'; this.long = 3.2; for (const m of men) m.guard(0.6); return this.tell('verdict', null, 'The emperor holds to the rule: until one raises a finger. Fight on.', { released: null, draw: true }); }
    this.released = true; this.share = this.shown = this.goal; this.go('verdict'); this.to('answer'); this.sound('release'); this.tell('verdict', null, 'The emperor lets both go.', { released: true, draw: true });
  }
  shut() { this.staff?.end(); this.staff = undefined; this.hands = undefined; this.goal = this.shown = undefined; this.curtain = undefined; this.world.rake = () => { const k = this.world.raker; k.left(2); k.setBase('rakewalk', 0.4); this.world.home(k, 0); }; this.to(''); } // the fight goes on: as if nothing had begun

  // ---- the answer, and what follows from it
  verdict(dt) {
    if (this.draw) { this.fighters.forEach((f, i) => { if (this.you(i)) this.steer(dt, i); else { const m = this.body(i, dt); halt(m); m.watch(...BOX); if (this.cue(`raise${i}`, 0.6 + 0.4 * i)) pose(m, 'raise', 0.35); } }); this.between(0, 1, 'show', 1.7); if (this.s > 1.8) this.finish('draw'); return; }
    if (!this.released || this.stage) { this.refused(dt); if (this.state === 'verdict') { if (this.stage !== 'dead') this.guards(this.stage === 'spared' && this.s < this.fell + 2 ? 'point' : 'watch'); if (this.stage === '' && this.beat === 'offer' && this.cue('neck', AFTER.offer + 0.2)) this.tell('word', this.loser, this.text(this.loser, 'You offer your neck.', 'He offers his neck.')); } return; }
    this.kneel(dt); this.waits(dt, 3); this.officials(99); if (this.s > AFTER.turn) this.finish(this.how);
  }
  // Release is refused. Short and without show: he kneels, offers his neck, one thrust. The winner may stand still instead.
  refused(dt) {
    const i = this.loser, j = this.winner, f = this.fighters[j], A = f.man, s = this.s, mine = this.you(j); if (s < AFTER.turn && !this.stage) { this.kneel(dt); this.waits(dt, 2.4); this.officials(99); return; }
    const B = this.body(i, dt); halt(B); if (this.stage !== 'dead') { face(B, A.x, A.z); B.watch(A.x, 0.4, A.z); } this.refs.forEach((r) => r.go(...clearOf(this, ...this.beside(B, r.n ? 2.6 : 2.1, r)), B, 'watch', 1.6)); if (this.cue('still', AFTER.turn)) { this.to('refusal'); if (B.modeR) B.release(0); B.finger = false; B.nod = 14; this.settle(B, B.names?.kneelBare ? 'kneelBare' : 'kneel'); }
    if (!this.stage && this.cue('offer', AFTER.offer)) { this.to('offer'); B.nod = act(B, 'offer', ['all/offer'], null, 0.4, true) ? 0 : 26; } if (!this.stage && B.names?.offer && s > AFTER.offer + (B.M.clips['all/offer']?.time ?? 1) && this.cue('hold', AFTER.offer)) act(B, 'offerHold', ['all/offerHold'], null, 0.4, true);
    if (this.stage === '') { this.waits(dt, 1.9); if (s < AFTER.order) return; this.stage = 'order'; this.since = this.s; this.pressed = true; /* a button that is still down from before is no order */ this.fighters[i].gaveUp = false; /* or no blade would meet him */ if (!mine) A.guard(0.5); this.to('order'); return this.tell('order', j, this.you(j) ? 'Strike, or stand still.' : null); }
    let t = this.s - this.since; if (this.stage === 'order') {
      if (mine && !this.sure) { const d = gap(A, B), u = Math.abs(wrap(turn(A, B.x, B.z) - A.yaw)); if (f.order.strike && !this.pressed && d < BLOW.sure && u < 1) { this.sure = true; this.since = this.s; t = 0; } this.pressed = f.order.strike; if (!this.sure) { this.steer(dt, j, ['strike', 'bash']); this.part(1.2, 0.8); halt(B); if (t > RULES.wait) this.spare(); return; } }
      return this.strikes(dt, j, A, B, mine ? t : t - 1.4);
    }
    if (this.stage === 'spared') { if (mine) this.steer(dt, j); else { this.body(j, dt); halt(A); } if (this.s > this.fell + DOUBT) this.passes(); return; }
    this.lies(); this.stood(dt); if (this.t > this.died + DEAD.done) this.finish('killed');
  }
  // the winner after his blow: he draws the blade out, goes a step back and lowers it
  stood(dt) { const j = this.winner, A = this.fighters[j].man, B = this.fighters[this.loser].man, t = this.t - this.died; if (this.you(j) && t > 1.6) { this.sure = false; this.steer(dt, j); return; } this.body(j, dt); halt(A); const d = gap(A, B) || 1; if (t > 0.45 && d < 1.9) { A.wantX = ((A.x - B.x) / d) * 0.7; A.wantZ = ((A.z - B.z) / d) * 0.7; } if (!A.act) face(A, B.x, B.z); }
  // The dead man falls, in one of a few ways, and lies as he fell
  lies() {
    const i = this.loser, B = this.fighters[i].man, t = this.t - this.died, one = (n, when) => { this.once2 ??= new Set(); if (t < when || this.once2.has(n)) return false; this.once2.add(n); return true; }; halt(B); B.look = null; B.wantYaw = B.yaw; this.staff.circles(B); if (t > 1 && this.beat === 'blow') this.to('dead');
    if (one('take', 0)) {
      const K = B.kit?.moves ?? {}, L = B.M?.clips ?? {}; for (const n of FALLS) if (!K[n] && K.takeblow && L[`all/${n}`]) K[n] = { ...K.takeblow, name: n, clip: L[`all/${n}`], free: L[`all/${n}`].time }; const l = FALLS.filter((n) => K[n]), n = (this.way = l[Math.floor(rnd(l.length))]); B.nod = 0; if (B.modeL) { if (B.modeL === 1) B.release(1); else B.left(0); }
      if (n) { B.play(n, 1); const c = K[n].clip; if (n === 'takeblow') pose(B, 'dead'); else if (c.to && B.names?.[c.to]) pose(B, c.to); else { const p = new Float64Array(45); p[43] = c.id + 1; p[44] = c.time; B.setBase(p); } /* and he stays as the last picture of it leaves him */ this.lands = c.land?.[0] ?? LAND; } else { pose(B, 'fall', 0.5); this.lands = 0.35; }
    } if (one('fall', this.lands)) { this.tell('fall', i, null, { back: this.way ? 0 : 1, way: this.way ?? 'fall' }); this.sound('down', B, 0.4); } if (one('sword', 1.9) && !this.you(this.winner)) pose(this.fighters[this.winner].man, 'lower', 0.3);
  }
  // One blow that does not miss: he takes his place before the kneeling man, sets the point and drives it down. For the player too, once he has given the order: nobody should have to aim at a man who offers his neck.
  strikes(dt, j, A, B, t) {
    this.form ??= A.kit.moves.deathblow2 && rnd() < 0.5 ? 'deathblow2' : 'deathblow'; const D = A.kit.moves[this.form], N = this.neck ??= [0, 0, 0]; partAt(B, 'neck', N); this.body(j, dt); if (A.modeL === 1) { A.lean[21] = 0.34; A.lean[22] = -0.3; } /* no need of the shield now, and he has to see */ if (t < 0) { halt(A); face(A, N[0], N[2]); return; } const m = A.act;
    if (!D) { halt(A); if (t > 1) this.blow({ what: 'neck', at: [...N], u: 0, v: 0 }); return; }
    if (m !== D) { const dx = A.x - N[0], dz = A.z - N[2], l = Math.hypot(dx, dz) || 1, [mx, , mz] = this.fighters[j].ends(this.form), ux = dx / l, uz = dz / l, x = N[0] + ux * (mz - BLOW.reach) + uz * mx, z = N[2] + uz * (mz - BLOW.reach) - ux * mx, off = Math.hypot(x - A.x, z - A.z); this.fighters[j].end(0); face(A, N[0], N[2]); if (A.wantYaw !== undefined) A.watch(...N); step(A, x, z, BLOW.press, 3); this.set2 = (this.set2 ?? 0) + (off < 0.16 ? dt : off < 0.3 && A.gear.weapon.length < 1 ? dt * 0.4 : 0); /* the shield in the sand often lies where his foot should go: he makes do with a place a little off, the arm reaches the rest */ if (((off < BLOW.near || this.set2 > 0.5) && Math.abs(wrap(A.wantYaw - A.yaw)) < 0.08) || t > BLOW.most) { A.stop = null; A.guard(0.3); A.play(this.form, 1); } return; }
    halt(A); A.wantYaw = A.yaw; A.watch(...N); if (A.t > D.hit - 0.14) A.steer(N[0], N[1], N[2], Math.min(1, dt * 25)); if (A.t >= D.hit) { A.struck = true; this.off = Math.hypot(A.tip[0] - N[0], A.tip[1] - N[1], A.tip[2] - N[2]); this.blow({ what: 'neck', at: [...N], u: 0, v: 0 }); }
  }
  blow(h) {
    const j = this.winner, i = this.loser, A = this.fighters[j].man, axis = [0, -1, 0]; if (this.stage === 'dead') return; try { A.toDir(A.axisNow(new Float64Array(3)), axis); } catch { /* a plain figure */ } this.fighters[i].gaveUp = true; this.stage = 'dead'; this.fell = this.s; this.died = this.t; this.killed = this.fighters[i].man; this.dark = this.you(i); this.released = false; this.sound('hush', this.fighters[i].man, 1); this.to('blow');
    this.tell('blow', i, null, { ...h, by: this.fighters[j], dark: this.dark, death: true, cut: 'thrust', dir: axis.slice(), axis, depth: 0.13, len: 0, speed: 4, k: 1, wound: 58, bare: true, bone: 'neck_01', line: 'over' }); this.lies();
  }
  spare() { const i = this.loser; this.fighters[i].gaveUp = true; const B = this.fighters[i].man; this.stage = 'spared'; this.fell = this.s; void B; this.sound('hush', B, 1); this.to('doubt'); this.tell('doubt', this.winner, 'You do not strike. No one moves. All look to the emperor.'); } // S  no text tells of this
  // The referee has pointed to the man again and got nothing for it. The emperor lets it pass (S); there is no palm for a winner who did not do as he was told
  passes() { const B = this.fighters[this.loser].man; this.released = true; B.nod = 0; this.staff.spared(); this.sound('mitte', B, 0.7); this.to('mercy'); this.tell('spared', this.winner, 'The emperor lets it pass. He may live.'); this.finish('spared'); }

  // The result stands from here on; what is left is the palm and the way out
  finish(how) {
    if (this.result) return; if (how === 'spared') { this.released = true; this.due = []; } const p = this.pair, i = this.loser, j = this.winner, killed = how === 'killed'; if (!this.due) this.sets(); this.due = this.due.map(([k, l]) => [k, l.filter((w) => w === 'sword' || this.log[k].foul < 2)]).filter(([, l]) => l.length); this.staff.plan(this.due); const palm = this.due.filter(([, l]) => l.includes('palm')).map(([k]) => k), got = this.due.find(([k]) => k === (this.draw ? this.star : j))?.[1] ?? [], b = i === null ? null : this.fighters[i];
    const reason = this.draw ? this.how : this.how !== 'beaten' ? this.how : b.why ?? (b.strength < 5 ? 'wounds' : b.breath < 15 ? 'breath' : 'wounds'), r = (this.result = { winner: this.draw ? null : j, loser: this.draw ? null : i, how, released: this.released, draw: !!this.draw, palm, fought: this.fought, favour: this.favour.slice(), share: this.share, killed: killed ? i : null, spared: how === 'spared', gifts: got.filter((w) => w !== 'sword'), sword: got.includes('sword'), reason });
    const kind = (k) => this.fighters[k].man.kind, me = this.player ?? 0; r.story = { me: kind(me), foe: kind(1 - me), level: this.opts?.level ?? null, time: this.fought, blows: (this.blows ?? []).map((q) => ({ ...q, who: this.who(q.who) })), how, winner: this.draw ? null : this.who(j), released: this.released, share: this.share };
    this.go('end'); this.endAt = this.t; p.set('leave'); p.home = this.draw ? 1 : killed ? 1 - i : i; p.winner = this.fighters[j ?? 0].man; p.beaten = this.fighters[i ?? 1].man; if (killed || this.draw) p.wounded = false; // the living go out by the gate they came in by, a dead man by the other one, and the winner by the one that is left (S)
    if (this.released && !this.draw) { this.to('mercy'); this.staff.lifts(p.beaten); } if (!killed && !this.draw) this.sound('clap', p.beaten, 0.7); if (this.draw || !this.due.length) this.staff.mode = 'go';
    this.tell('end', j ?? null, this.draw ? 'A draw. Both walk out.' : killed ? null : how === 'spared' ? null : !palm.length ? this.text(j, 'You have won, but there is no palm for you.', '# has won, but gets no palm.') : this.you(j) ? 'You have won.' : this.you(i) ? 'You have lost, and you live.' : `${this.name(j)} has won.`, { result: r });
  }

  // ---- the way out
  after(dt) {
    const men = this.fighters.map((f) => f.man), i = this.loser, killed = !!this.killed; if (killed) { this.lies(); if (this.t > this.died + PALM.dead && this.staff.mode === 'come') this.staff.mode = 'go'; if (this.t > this.died + 4 && this.cue('won', 0) && this.you(this.winner)) this.tell('word', this.winner, 'You have won.'); }
    if (!killed && !this.draw && this.s > PALM.free && this.staff.mode === 'come') this.staff.mode = 'go';
    men.forEach((m, k) => { if (!m.shown) return; if (k === i && !this.draw) { if (killed) this.body(k, dt), halt(m); else this.goes(dt, m, k); } else this.wins(dt, m, k); }); this.lead(dt, men); this.ends();
    if (!this.gone && (men.every((m, k) => !m.shown || (k === i && killed)) && (!killed || this.bier?.state === 'gone') || this.s > 170)) { this.gone = true; this.last(); this.tell('gone', null, null, { result: this.result }); }
  }
  // is it time for the last picture?
  ends() {
    if (this.curtain) { if (this.player !== null) this.out[this.player].auto = true; return; } const k = this.star, o = this.out[k], t = this.t - this.endAt; if (this.hurry !== undefined && this.t >= this.hurry) return this.last();
    if (this.killed && k === this.loser) { if (this.t > this.died + DEAD.dark) this.last(); return; } if (o.gate !== undefined ? this.t > o.gate + FREE.gate : t > FREE.most) return this.last(); if (this.player === null) return;
    if (k === this.loser) { if (o.walks && this.t > o.walks + FREE.walk) this.last(); } else if (o.done && this.t > o.has + FREE.stand && o.still > FREE.still) this.last();
  }
  // the beaten man who may live: he breathes out, is helped up, and goes
  goes(dt, m, i) {
    const o = this.out[i], s = this.s; if (o.walks) return this.leave(dt, m, i, this.pair.home); this.body(i, dt); halt(m); if (this.cue('relief', 0.15)) { m.finger = false; if (!act(m, 'relief', ['all/relief'], null, 0.4, true)) this.settle(m, m.names?.kneelBare ? 'kneelBare' : 'kneel'); m.nod = 10; if (m.modeR) m.release(0); m.look = null; }
    if (o.up === undefined && s > 1.7 && (this.staff.beside2 || s > 3.6)) { o.up = this.t; m.nod = 0; const c = act(m, 'helped', ['all/helped', this.pair.wounded ? 'people/hurtwalk' : 'people/walk'], this.pair.wounded ? 'hurt' : 'tired', 0.3, true); o.rise = c ? m.M.clips['all/helped'].time : 1.9; }
    if (o.up !== undefined && this.t > o.up + o.rise) { o.walks = this.t; pose(m, this.pair.wounded ? 'hurt' : 'tired', 0.35); this.staff.stands(m); if (this.star === i) this.to('way'); }
  }
  leave(dt, m, i, g) {
    const o = this.out[i], p = this.pair, lost = i === this.loser && !this.draw; o.t += dt; const mine = this.you(i) && !o.auto, near = GATES.findIndex((G) => Math.hypot(m.x - G.in[0], m.z - G.in[1]) < 5.5); if (inside(m.x, m.z) < 0.4 && o.gate === undefined) { o.gate = this.t; if (this.star === i) this.to('gate'); }
    if (this.you(i)) this.skips(m, i, o, o.g ?? g, lost ? (p.wounded ? 0.62 : 1.1) : 1.25);
    if (mine) { this.steer(dt, i, ['strike', 'bash', 'dash']); m.walks = true; const k = lost ? (p.wounded ? SLOW.hurt : SLOW.spent) : 1; m.wantX *= k; m.wantZ *= k; if (near >= 0 || o.t > RULES.stroll) { o.auto = true; if (near >= 0) o.g = near; pose(m, m.palm ? 'palm' : lost && p.wounded ? 'hurt' : 'tired'); if (!lost) this.palmed(m); } return; }
    this.body(i, dt); m.walks = true; m.look = null; p.away(m, o.g ?? g, lost ? (p.wounded ? 0.62 : 1.1) : 1.25);
  }
  // The long way over the empty sand is left out: his eyes close, he is spent, and when they open he is a few steps before the gate. blink: 0 open, 1 shut (eyes.js draws it)
  skips(m, i, o, g, speed) {
    const G = GATES[g], lost = i === this.loser && !this.draw, far = Math.hypot(m.x - G.in[0], m.z - G.in[1]); if (this.curtain) { this.blink = 0; return; } if (o.cut === undefined) { if (o.gate !== undefined || o.t < CUT.after[lost ? 0 : 1] || far < CUT.far) return; o.cut = this.t; o.auto = true; }
    const t = this.t - o.cut; if (t > CUT.shut + CUT.dark + CUT.open) { this.blink = 0; return; } this.blink = t < CUT.shut ? ease(t / CUT.shut) : 1 - ease((t - CUT.shut - CUT.dark) / CUT.open); if (t < CUT.shut || o.moved) return;
    const ux = G.in[0] - G.out[0], uz = G.in[1] - G.out[1], l = Math.hypot(ux, uz), d = Math.max(0.2, speed * CUT.walk - 4.4), x = G.in[0] + (ux / l) * d, z = G.in[1] + (uz / l) * d, yaw = Math.atan2(-ux, -uz), h = this.staff.porter, with2 = h.job?.man === m && h.job.stage === 'help'; if (this.world.men.some((q) => q !== m && q !== h && q.shown && Math.hypot(q.x - x, q.z - z) < 1.3) && this.t < (o.wait ??= this.t + 2)) { o.cut = this.t - CUT.shut; return; } // somebody stands there: a moment longer
    const put = (q, x, z) => { const free = q.free.slice(), palm = q.palm; q.place(x, z, yaw); q.free[0] = free[0]; q.free[1] = free[1]; q.palm = palm; q.walks = true; }; put(m, x, z); if (with2) put(h, x + Math.cos(yaw) * 0.6, z - Math.sin(yaw) * 0.6); o.g = g; o.moved = true;
  }
  palmed(m, still = false) { if (!m.palm) return pose(m, m.names ? 'lower' : 'carry', 0.4); const v = Math.hypot(m.vx, m.vz), N = m.names ?? {}, go = N.palmWalk?.[1] ?? 'staff/palmwalk', fast = N.palmRun?.[1], run = fast && v > (N.palmHigh?.[1] === fast ? 2 : 2.4); if (act(m, 'palmHigh', ['all/palmHigh', 'all/palmWalk'], still ? 'raise' : 'palm', 0.4)) N.palmHigh[1] = run ? fast : go; }
  // The winner: waits for the palm, takes it, goes where he likes with it, and out
  takes(i) { const o = this.out[i], m = this.fighters[i].man; o.takes = true; if (!has(m, 'all/takePalm')) pose(m, 'lower', 0.4); if (this.star === i) this.to('palm'); }
  given(i, what) { const o = this.out[i], m = this.fighters[i].man; if (what === 'palm') { this.sound('palm', m); this.tell('palm', i, this.you(1 - i) && !this.draw ? null : this.text(i, 'The palm is yours. The crowd shouts your name.', '# has the palm.')); } o.has ??= this.t; o.last = this.t; this.tell('gift', i, what === 'sword' ? this.text(i, 'A wooden sword. You need not fight again.', '# is given the wooden sword. He need not fight again.') : null, { what }); }
  wins(dt, m, i) {
    const o = this.out[i], w = this.world, k = this.staff.bearer, mine = this.you(i) && !o.auto, waiting = this.staff.list.some(([q]) => q === i), g = this.draw ? i : 1 - this.pair.home; if (o.leaves) return this.leave(dt, m, i, o.g ?? g); const L = this.loser === null ? null : this.fighters[this.loser], none = !this.due?.some(([q]) => q === i);
    if (this.killed && this.t < this.died + DEAD.done + 0.4) return this.stood(dt); const v = Math.hypot(m.vx, m.vz); o.still = v < 0.35 ? o.still + dt : v > 0.6 ? 0 : o.still;
    if (mine) { this.steer(dt, i, ['strike', 'bash', 'dash']); m.walks = true; const k = o.done ? SLOW.lap : this.staff.slows(i); m.wantX *= k; m.wantZ *= k; } else { this.body(i, dt); halt(m); }
    if (!o.done) {
      if (this.killed && this.t < this.died + 12) this.backs(m, L.man, mine ? this.fighters[i].order : null);
      if (none) { if (this.s < 4.5) { if (!mine) this.regards(m, L.man); return; } o.done = this.t; o.has ??= this.t; o.leaves = true; if (this.star === i) this.to('way'); return; }
      if (!waiting && (o.last === undefined ? this.s > 1.2 : this.t > o.last + 1)) { o.done = this.t; o.has ??= this.t; o.still = 0; if (this.star === i) this.to('lap'); this.sound('clap', m, 0.8); } if (mine) return; if (L && !this.killed && !o.near && this.s < 7) { this.regards(m, L.man); return; }
      if (waiting && this.staff.mode === 'go' && gap(k, m) < 4) { face(m, k.x, k.z); m.watch(k.head[0], k.head[1], k.head[2]); if (!o.near) { o.near = true; pose(m, 'lower', 0.35); m.nod = 0; } } else { m.wantYaw = turn(m, BOX[0], BOX[2]) + 0.8 * Math.sin(this.s * 0.6); m.watch(...BOX); if (this.cue(`cheer${i}`, 1.2) && !this.killed) pose(m, 'raise', 0.35); } return;
    }
    const t = this.t - o.done; if (mine) { this.palmed(m, true); if (t > FREE.lap || (o.still > FREE.still && t > FREE.still) || GATES.some((G) => Math.hypot(m.x - G.in[0], m.z - G.in[1]) < 5.5)) { o.leaves = true; o.auto = true; const q = GATES.findIndex((G) => Math.hypot(m.x - G.in[0], m.z - G.in[1]) < 5.5); if (q >= 0) o.g = q; if (this.star === i) this.to('way'); } return; }
    this.palmed(m, t < 4); if (t < 4 && !o.auto) { m.wantYaw = turn(m, BOX[0], BOX[2]) + 0.8 * Math.sin(t * 0.9); m.watch(...BOX); return; } m.look = null; m.walks = true; // along the seats on one side of the sand, then out
    const G = GATES[g], side = i && this.draw ? 1 : -1, l = (o.path ??= o.auto ? [] : [[clamp(m.x, -22, 22) * 0.8, side * 13], [Math.sign(G.in[0]) * 20, side * 11]]); if (!l.length || t > FREE.lap) { o.leaves = true; if (this.star === i) this.to('way'); return; } if (walk(w, m, l[0][0], l[0][1], 1.7, 1.2)) l.shift();
  }
  // the winner looks at the man who may live, and nods to him when he stands. S
  regards(m, B) { face(m, B.x, B.z); m.watch(B.head[0], B.head[1], B.head[2]); if (this.cue('lowered', 0.4)) pose(m, 'lower', 0.4); const up = this.out[this.loser].up; m.nod = up !== undefined && this.t > up + 1.2 && this.t < up + 2 ? 16 : 0; }
  // he goes a few steps back from the dead man, his eyes on him; the palm is given to him there, not over the body
  backs(m, D, o) { if (o && Math.hypot(o.forward, o.right) > 0.1) return; const x = m.x - (D.hipW[0] + D.chest[0]) / 2, z = m.z - (D.hipW[2] + D.chest[2]) / 2, d = Math.hypot(x, z) || 1; if (d > PALM.off) return; const v = Math.min(0.75, (PALM.off + 0.1 - d) * 2); m.wantX += (x / d) * v; m.wantZ += (z / d) * v; }
  // The referees: a staff goes up for the man who may live; then to their old places, clear of everybody
  lead(dt, men) {
    const B = men[this.loser ?? 1]; if (this.released && !this.draw && this.s < 3.4) { const [r, q] = this.refs, A = men[this.winner]; if (this.result?.spared) pose(r.m, 'watch', 0.4); /* he does not approve of it */ else act(r.m, 'grant', ['referee/grant'], 'signal', 0.4); r.m.walks = false; halt(r.m); face(r.m, B.x, B.z); r.m.watch(B.head[0], B.head[1], B.head[2]); if (q) { halt(q.m); q.m.walks = false; face(q.m, B.x, B.z); pose(q.m, 'watch', 0.4); } void A; return; }
    this.cross ??= !!this.refs[1] && this.refs[1].m.z > this.refs[0].m.z; // each to the side on which he is already, or they walk into one another
    this.refs.forEach((r) => { const x = this.mark[0][0] + RULES.marks / 2, z = this.mark[0][1] + ((r.n ? 1 : 0) === (this.cross ? 0 : 1) ? -3.4 : 3.2), at = men.find((m) => m.shown) ?? { x, z }; const near = [...men, ...this.world.staff].some((m) => m.shown && Math.hypot(m.x - x, m.z - z) < 1.7); if (this.s < (this.killed ? 4 : 1.5) || near) { halt(r.m); r.m.walks = false; pose(r.m, 'watch'); face(r.m, at.x, at.z); } else r.go(x, z, at, 'watch', 1.1); });
  }
}
export function hang(Bout) { for (const n of Object.getOwnPropertyNames(Ending.prototype)) if (n !== 'constructor') Object.defineProperty(Bout.prototype, n, Object.getOwnPropertyDescriptor(Ending.prototype, n)); }
