// The life of one gladiator in the emperor's school beside the amphitheatre, from the first months to the wooden sword or his grave: rules, calendar, the other men, record, store.
// No DOM and no three.js here: tools/career/lives.mjs runs thousands of lives. What is shown is in screens.js.
// Evidence, and what is a guess: docs/CAREER.md. Grades: A attested by about AD 95, R reconstructed, S assumed.
//   A  the quaestors' games of December, which Domitian brought back and always attended (Suetonius, Dom. 4.1); his birthday, 24 October (Dom. 1), but games for it are S; his murder, 18 September 96
//   A  a beginner is a tiro; men of one school were matched against each other, and killed each other; beginners met men of many fights (Pompeii); records of fights and wins; v, m, p
//   A  the wooden sword is given by the emperor on the sand (Martial, Spect. 31). Later law: after three years for condemned men, used here for all (S). It does not make a slave free
//   A  the share he keeps, a quarter for a free man, a fifth for a slave: from a decree of AD 177, so later
//   S  every number of weeks, every price, every chance, all events. No dated gladiator show in this building is known for AD 94 to 96: the days of these games are invented

import { EVENTS } from './events.js';
import { offer, take, hard, stake } from './pairs.js';
export { take, stake };
import { said } from './words.js';
export { EVENTS };
import { teaches } from './evening.js';
export { nights, night, afterMurder, before } from './evening.js';

const KEEP = 'colosseum career', clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const DAY = 864e5, date = (d) => Date.UTC(...((y, m, t) => [y + 2000, m - 1, t])(...d)); // two thousand years on, because Date reads 95 as 1995
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const when = (t) => MONTHS[new Date(t).getUTCMonth()];
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth'];
// Nobody in Rome counted from the birth of Christ. The years there were named by the consuls; we count those of the emperor, because the player can follow them: Domitian from 14 September 81, Nerva from 18 September 96
export function reign(t) { const nerva = t >= date([96, 9, 18]), d = new Date(t), y = d.getUTCFullYear() - 2000, late = d.getUTCMonth() > 8 || (d.getUTCMonth() === 8 && d.getUTCDate() >= 14); return [nerva ? y - 95 : y - 81 + (late ? 1 : 0), nerva ? 'Nerva' : 'Domitian']; }
export const yearOf = (t) => { const [n, who] = reign(t); return `the ${NTH[n]} year of ${who}`; };

export const GAMES = [ // [year, month, day], name, what is known. murder: no games, the emperor is dead
  { at: [93, 12, 4], name: 'the December games' }, { at: [94, 4, 21], name: 'the spring games' }, { at: [94, 10, 24], name: 'the games for the emperor’s birthday' }, { at: [94, 12, 20], name: 'the December games' },
  { at: [95, 5, 12], name: 'the May games' }, { at: [95, 10, 24], name: 'the games for the emperor’s birthday' }, { at: [95, 12, 6], name: 'the December games' }, { at: [96, 4, 21], name: 'the spring games' }, { at: [96, 7, 14], name: 'the July games' },
  { at: [96, 10, 24], name: 'the games for the emperor’s birthday', murder: [96, 9, 18] }, { at: [96, 12, 8], name: 'the December games', last: true },
];
const BEGIN = date([93, 8, 20]);

export const ORIGINS = {
  captive: { title: 'Prisoner of war', text: 'Taken on the Danube last year, and sold south with the others. You belong to the emperor.', share: 0.2, money: 0, from: ['Sarmatian', 'Suebian'], free: false }, // the wars of 89 and 92 are A, that their prisoners came to this school is S
  condemned: { title: 'Condemned', text: 'A judge sent you to the school instead of the beasts. Three years on the sand, if you last.', share: 0.2, money: 0, from: ['Italian', 'Greek', 'Syrian'], free: false },
  volunteer: { title: 'Volunteer', text: 'You sold yourself to pay your debts, and swore to be burned, bound, beaten and killed by iron. You are free, and despised for it.', share: 0.25, money: 400, from: ['Roman', 'Campanian', 'Spaniard'], free: true }, // the oath: Petronius 117; shorter in Seneca, Letter 37. A
};
export const KINDS = { murmillo: ['thraex', 'hoplomachus'], thraex: ['murmillo'], secutor: ['retiarius'], retiarius: ['secutor'] };
// Stage names borrowed from walls, lists and Martial, all from before AD 95. Lent to other men: never the numbers that stand beside them there.
export const NAMES = ['Pugnax', 'Celadus', 'Hilarus', 'Pardus', 'Cycnus', 'Auctus', 'Nobilior', 'Astus', 'Columbus', 'Murranus', 'Atticus', 'Herma', 'Creunus', 'Scylax', 'Crescens', 'Pinna', 'Severus', 'Albanus', 'Viriotas', 'Amon', 'Sequanus', 'Sedulatus', 'Helius', 'Advolans', 'Donatus', 'Hilario', 'Aquila', 'Quartio', 'Amicus', 'Eleuther', 'Anteros', 'Atlans', 'Phaeder', 'Inclutus', 'Dorus', 'Mycter', 'Strabo', 'Oceanus', 'Diadumenus', 'Pyladio', 'Samus', 'Valerius', 'Sextius', 'Servilius']; // not Princeps, though men bore it: "Princeps vicit", shouted before the emperor, says that he has won
const CITIZEN = ['Valerius', 'Sextius', 'Servilius']; // family names: only a free man brings one
export const mayBear = (origin) => NAMES.filter((n) => n !== 'Sequanus' /* a man from the Seine */ && (origin === 'volunteer' || !CITIZEN.includes(n)));

// Names often borne by slaves and freed women in the inscriptions of Rome from the first century (CIL VI; H. Solin, Die stadtrömischen Sklavennamen). The names are A, that one of them mends tunics here is S
const WOMEN = ['Iucunda', 'Hilara', 'Prima', 'Felicula', 'Chreste', 'Fausta', 'Restituta'];

// How a man fights beyond his type. set: what it changes in STYLES of src/fight/mind.js, so that what you learn about him is true.
export const HABITS = {
  rush: { set: { fire: 2, combo: 0.9, calm: [0.1, 0.3, 0.8], rest: 0 }, tell: 'He gives himself no rest, and he is soon out of breath. Outlast him.' },
  wait: { set: { fire: 0.06, combo: 0.1, guard: 0.8, hit: 0.5, calm: [1.2, 3, 7] }, tell: 'He lets the other man strike first, and strikes into the blow. Do not hurry.' },
  feint: { set: { feint: 1.6 }, tell: 'Many of his blows are not meant. Do not raise your guard at the first movement.' },
  high: { set: { like: { over: 1.9, thrust: 0.8, low: 0.5 } }, not: ['retiarius'], tell: 'He likes to come down from above. Look at his right shoulder.' },
  low: { set: { like: { low: 1.5, thrust: 0.9, over: 0.7 } }, not: ['thraex'], tell: 'He goes for the legs. Keep your guard low.' },
  shove: { set: { bash: 1.6, shove: 0.7 }, not: ['thraex', 'hoplomachus', 'retiarius', 'secutor'], tell: 'When you stand close he puts his whole weight behind the shield. Do not stand still before him.' },
  slow: { set: { hold: 4, feint: 0.02, combo: 0.1 }, tell: 'He holds his arm back a long time before he strikes. That is when he is open.' },
};

const PARTS = { head: ['head', 5, 1], neck: ['neck', 7, 1], chest: ['chest', 9, 1.3], belly: ['belly', 10, 1.4], armR: ['right arm', 7, 1], handR: ['right hand', 8, 0.8], armL: ['left arm', 7, 1], handL: ['left hand', 6, 0.7], thighL: ['left thigh', 9, 1.1], thighR: ['right thigh', 9, 1.1], shinL: ['left leg', 6, 0.8], shinR: ['right leg', 6, 0.8] }; // S  words, weeks for a wound of 0.4, weight for his strength
export const partName = (p) => PARTS[p]?.[0] ?? 'body';

// ---- chance that repeats: it is kept with the life, so that going back does not change what comes
const roll = (S) => { S.seed = (S.seed + 0x6d2b79f5) >>> 0; let t = S.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (S, l) => l[Math.floor(roll(S) * l.length)], weighed = (S, l) => { let r = roll(S) * l.reduce((s, [, w]) => s + w, 0); for (const [v, w] of l) if ((r -= w) <= 0) return v; return l[0][0]; };

// ---- the store. A death stays: the men before him are kept as `past`.
const empty = () => ({ v: 1, man: null, past: [] });
export function load() { try { const s = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); if (s?.v === 1 && Array.isArray(s.past)) { s.past = s.past.filter((e) => e?.name && Array.isArray(e.marks)); if (!sound(s.man)) s.man = null; return s; } } catch { /* no memory in this frame */ } return empty(); }
const sound = (S) => !!S && ['fights', 'wounds', 'scars', 'men', 'seen'].every((k) => Array.isArray(S[k])) && !!ORIGINS[S.origin] && !!KINDS[S.kind] && Number.isFinite(S.t) && !!GAMES[S.next] && !!man(S) && (!S.end || !!S.epitaph); // a damaged life must not lock the door for the next one
export function save(all) { try { localStorage.setItem(KEEP, JSON.stringify(all)); return true; } catch { return false; } }

// ---- a new life
export function other(S, kind, fights) {
  const used = new Set([S.name, S.before, ...S.men.filter((m) => m.alive || m.met.length).map((m) => m.name)]), dead = new Set(S.men.map((m) => m.name)), free = NAMES.filter((n) => !used.has(n)), fresh = free.filter((n) => !dead.has(n)), wins = Math.min(fights, Math.round(fights * (0.45 + roll(S) * 0.4)));
  const m = { id: S.men.length, name: pick(S, fresh.length ? fresh : free), kind, fights, wins, ours: roll(S) < 0.45, habit: pick(S, Object.keys(HABITS).filter((h) => !HABITS[h].not?.includes(kind))), gift: roll(S) * 0.16 - 0.08, alive: true, met: [], known: false }; S.men.push(m); return m;
}
export function born({ origin, kind, name, seed = Math.floor(Math.random() * 4e9), last = load().past.at(-1) }) { // last: the man before him
  const S = { seed: seed >>> 0, origin, kind, name, from: '', age: 0, t: BEGIN, next: 0, third: 0, trained: 0.5, money: ORIGINS[origin].money, fame: 8, comrades: 1, partner: null, club: false, fights: [], wounds: [], scars: [], men: [], foe: null, promise: false, stake: 0, event: null, seen: [], sword: 0, last: false, end: null, news: [], before: last?.name ?? null, teacher: null };
  S.woman = pick(S, WOMEN); if (teaches(last)) { S.teacher = last.name; S.trained += last.kind === kind ? 0.05 : 0.03; }
  S.from = pick(S, ORIGINS[origin].from); S.age = 19 + Math.floor(roll(S) * 5); for (const k of ['murmillo', 'thraex', 'hoplomachus', 'secutor', 'retiarius']) for (const n of KINDS[kind].includes(k) ? [0, 0, 1, 3, 6, 9, 14] : [1, 6]) other(S, k, n); /* few of the kinds he never meets, or the names run out and the dead come back */ 
  const r = other(S, KINDS[kind][0], 0); Object.assign(r, { ours: true, rival: true, gift: 0.05 + roll(S) * 0.06 }); S.rival = r.id;
  draw(S); return S;
}

// ---- what can be read from him
export const marks = (S) => S.fights.map((f) => f.mark); // V won, M lost and let go, P died, S both let go
export const wins = (S) => S.fights.filter((f) => f.mark === 'V').length;
export const games = (S) => GAMES[S.next] ?? null;
export const weeks = (S) => Math.max(1, Math.round((date(games(S).at) - S.t) / DAY / 7));
export const man = (S, id = S.foe) => S.men.find((m) => m.id === id) ?? null;
// The one man he meets again: a beginner of the same school who came on the same day. S, but men of one school were matched (Pompeii, A). null in lives kept before there was one
export const rival = (S) => (S.rival === undefined ? null : man(S, S.rival));
export const strength = (S) => Math.round(clamp(100 - S.wounds.reduce((s, w) => s + 80 * w.value * (w.left / w.weeks) * (PARTS[w.part]?.[2] ?? 1), 0), 55, 100));
export const chance = (m) => clamp(0.18 + 0.72 * (1 - Math.exp(-m.fights / 9)) + m.gift, 0.12, 0.92); // S  how good he is, as `skill` of the fight
export const price = (S) => (S.fights.length < 1 ? 1000 : S.fights.length < 4 ? 2000 : S.fights.length < 8 ? 3000 : 5000) * (S.refused ? 2 : 1); // S  after the price classes of AD 177; a man who came back was paid more (Suetonius, Tib. 7)
export const fame = (S) => (S.fame < 15 ? 0 : S.fame < 35 ? 1 : S.fame < 60 ? 2 : S.fame < 82 ? 3 : 4);

function meets(S) { const r = rival(S), at = DUE[r?.met.length]; return !!r?.alive && at !== undefined && S.fights.length >= at && S.fights.at(-1)?.foe !== r.id; }
// ---- who stands against him at the next games: a man of about as many fights, at times one of many more; a man he has met comes back
const DUE = [0, 3, 7]; // S  after so many fights he is written against him for the first, the second and the third time
function draw(S) {
  S.night = S.tonight = S.offer = S.hard = null;
  if (meets(S)) { S.foe = S.rival; S.promise = S.last = S.sword = false; return; }
  const mine = S.fights.length, kinds = KINDS[S.kind], up = S.refused || roll(S) < 1 / 6 ? 7 : S.flags?.ladder ? 4 : 0 /* who fights on for pay gets the best; the ladder: evening.js */, last = S.fights.at(-1)?.foe, kind = kinds.length > 1 && roll(S) < 0.35 ? kinds[1] : kinds[0];
  let l = S.men.filter((m) => m.alive && m.kind === kind && m.id !== last && !m.rival); if (!l.length) l = [other(S, kind, mine)];
  S.foe = weighed(S, l.map((m) => [m.id, Math.exp(-(((m.fights - mine - up) / 2.6) ** 2)) + 0.004 + (m.met.length || m.pupil ? 0.8 : 0)])); S.promise = false; S.last = false; /* the last pair is offered: events.js */ S.sword = false; offer(S, roll(S));
}
// The other pairs of the same games. S  about one loser in five dies (Ville's estimate for this century, R)
function others(S) { const l = S.men.filter((m) => m.alive && m.id !== S.foe && roll(S) < (m.rival ? 0.85 : 0.62)), dead = []; for (const m of l) { m.fights++; if (roll(S) < 0.42 + 0.2 * chance(m)) m.wins++; else if (roll(S) < (m.rival ? 0.12 : 0.2)) { m.alive = false; dead.push(m); } }
  for (const m of dead) if (m.ours || m.pupil) { const by = l.filter((x) => x.alive && !x.rival && !x.pupil && KINDS[m.kind]?.includes(x.kind)); if (by.length) pick(S, by).slew = m.id; } // somebody killed him, and he may be written against you
  for (const m of dead) other(S, m.kind, 0); return dead; } // the rival fights as often as you do, and is a little harder to kill, or he would seldom live to the third time
const tell = (S, dead) => { S.news = dead.filter((x) => x.ours || x.met.length || x.pupil).map((x) => x.id); };

// S  what the weeks do: rate, how fast wounds close beside healing time; gain, his breath, less for a man who is hurt; tears, how much an open wound loses again at hard work
const WORK = { heal: { rate: 1.1, gain: () => -0.08 }, watch: { rate: 0.6, gain: () => 0.01 }, train: { rate: 0, gain: () => 0.16, tears: 0.25 }, lesson: { rate: 0, gain: (score) => 0.1 + 0.08 * score, tears: 0.25 } }, OPEN = 2; // OPEN: a wound with no more weeks than this does not tear, it only waits
const FADE = 0.13, SLOW = 2.6; // S  what he loses of his training in each part of the weeks unless he works; weeks for a wound of 1, in weeks of PARTS
function mend(S, n) { for (const w of S.wounds) w.left -= n; const well = S.wounds.filter((w) => w.left <= 0); S.wounds = S.wounds.filter((w) => w.left > 0); for (const w of well) if (w.value > 0.4 && !S.scars.includes(w.part)) S.scars.push(w.part); return well; }
function unbet(S) { S.money += S.stake; S.stake = 0; } // no bout, no bet
// ---- the weeks between two games, in three parts. Each is spent on one thing: 'train' 'heal' 'watch' 'lesson'. Gives back a line for the screen
export function spend(S, what, score = 1) {
  const n = weeks(S) / (3 - S.third), { rate, gain, tears } = WORK[what], had = S.wounds.length, body = strength(S) / 100, raw = tears ? S.wounds.filter((w) => w.left > OPEN) : [];
  S.trained = clamp(S.trained + gain(score) * (tears ? body * body : 1) * (1.4 - S.trained) - FADE * (S.trained - 0.5), 0.4, 0.95); const well = mend(S, n * rate); for (const w of raw) w.left = Math.min(w.weeks, w.left + n * tears);
  S.after = ''; S.t += n * 7 * DAY; S.third++; const m = man(S); if (what === 'watch') m.known = true;
  const cured = well.length ? (well.length === had ? 'Your wounds have closed.' : `The ${partName(well[0].part)} has healed.`) : '';
  const line = what === 'watch' ? HABITS[m.habit].tell : what === 'heal' && !had ? 'You rest. There was nothing to heal.' : said(S, what, S.teacher ?? 'The trainer'), torn = raw.length ? `The ${partName(raw[0].part)} has opened again.` : '';
  return [line, torn || cured].filter(Boolean).join(' ');
}
// He has given in and then the bout was left, or the page closed: the crowd decides without him. S.down is set while he kneels
export function settle(S) { if (!S.down) return null; S.down = false; const r = roll(S), dead = !S.promise && r < 0.25; return fought(S, { winner: 'foe', how: 'left', killed: dead ? 'me' : null, favour: 45, time: 0, wounds: {} }); } // S  one loser in four, as in the bout
export const canHeal = (S) => S.wounds.length > 0;
export const canWatch = (S) => S.third > 0 && !man(S).known;

// ---- what happens in the house between two games: events.js
export function happens(S) { // after the first part of the weeks: at most one thing, or null
  if (S.third !== 1 || S.event) return S.event; const l = Object.keys(EVENTS).filter((k) => (EVENTS[k].again || !S.seen.includes(k)) && S.seen.at(-1) !== k && EVENTS[k].test(S)); S.event = l.length ? weighed(S, l.map((k) => [k, EVENTS[k].weight ?? 1])) : 'none'; return S.event;
}
export function answer(S, yes) { const e = EVENTS[S.event]; if (!e) return ''; const [, line, run] = yes ? e.a : e.b; run(S); S.seen.push(S.event); S.event = 'none'; return line; }

// ---- the murder: the games fall away
export function murdered(S) { const g = games(S); return !!g?.murder && S.t < date(g.at); }
export function mourn(S) { S.after = ''; const g = games(S), t = date(g.murder) + 5 * 7 * DAY; mend(S, (t - S.t) / DAY / 7); unbet(S); S.t = t; S.next++; S.third = 0; S.event = null; draw(S); if (S.flags?.stayed) man(S).known = true; }

// ---- held back by the doctor, only for a man who is badly hurt. The games go by without him
const BEDS = 1; // S  so often in a life the school feeds a man who does not fight. With two the best life was to train hurt and never go in
export const mayStay = (S) => strength(S) < 82 && !games(S).last && (S.missed ?? 0) < BEDS;
export function stay(S) { const g = games(S); if (!mayStay(S)) return; tell(S, others(S)); S.after = ''; unbet(S); mend(S, 1.6); S.trained = clamp(S.trained - 0.08, 0.4, 0.95); /* S  in bed */ S.fame = Math.max(0, S.fame - 5); S.t = date(g.at) + 7 * DAY; S.missed = (S.missed ?? 0) + 1; S.next++; S.third = 0; S.event = null; draw(S); }

// ---- into the bout: what src/fight/play.js gets (docs/CAREER.md)
export const worthy = (S) => (S.fights.length >= 6 && S.fame >= 78 && !(S.next < S.refused)) || !!games(S).last; // S  the emperor thinks of the wooden sword only then
export function bout(S) {
  const m = man(S), g = games(S), w = {}, tonight = S.tonight ?? {} /* evening.js */; for (const x of S.wounds) w[x.part] = Math.round(100 * x.value * 0.6 * (x.left / x.weeks)) / 100;
  return { foe: m.kind, skill: clamp(chance(m) + (S.last ? 0.04 : 0) - (S.promise ? 0.03 : 0) - (m.owes ? 0.03 : 0) + (tonight.skill ?? 0)), trained: clamp(S.trained + (tonight.trained ?? 0), 0.4, 0.95), style: HABITS[m.habit].set, names: { me: S.name, foe: m.name }, cards: { me: [S.fights.length, wins(S)], foe: [m.fights, m.wins] }, day: { title: g.name, last: S.last || !!g.last, sword: worthy(S) }, promise: S.promise, wounds: w, strength: clamp(strength(S) + (tonight.strength ?? 0), 55, 100) };
}

// ---- out of the bout. Gives back what the end screen says, two short lines at most
export function fought(S, r) {
  const m = man(S), g = games(S); S.down = false; const mark = r.winner === 'me' ? 'V' : r.winner === null ? 'S' : r.killed === 'me' ? 'P' : 'M', his = r.winner === 'me' ? (r.killed === 'foe' ? 'P' : 'M') : r.winner === null ? 'S' : 'V', old = bout(S).wounds, due = worthy(S), lines = []; S.t = date(g.at);
  const met = { at: S.t, foe: m.id, name: m.name, kind: m.kind, mark, his, games: g.name, time: Math.round(r.time ?? 0) }; S.fights.push(met); m.met.push({ mark, his }); m.fights++; if (his === 'V') m.wins++; if (his === 'P') m.alive = false;
  for (const p in r.wounds ?? {}) { const v = clamp((r.wounds[p] ?? 0) - (old[p] ?? 0)); if (v < 0.12 || !PARTS[p]) continue; const n = Math.max(2, Math.round(PARTS[p][1] * v * SLOW)), was = S.wounds.find((w) => w.part === p); if (was) { was.value = clamp(was.value + v); was.left = was.weeks = was.left + n; } else S.wounds.push({ part: p, value: v, weeks: n, left: n }); }
  const liked = (r.favour ?? 50) - 50, up = m.fights - 1 > S.fights.length + 3; S.fame = clamp(S.fame + liked * 0.2 + { V: 6, S: 5, M: -3, P: 0 }[mark] + (mark !== 'V' ? 0 : hard(S) ? 18 : up ? 8 : 0) /* the harder name is the shorter way to the wooden sword */, 0, 100); S.trained = clamp(S.trained + 0.02, 0.4, 0.95);
  const pay = Math.round(((hard(S) ? 2 : 1) * price({ ...S, fights: S.fights.slice(0, -1) }) * ORIGINS[S.origin].share) / 10) * 10, gold = mark === 'V' ? Math.max(1, Math.round((r.favour ?? 50) / 25)) * (S.last ? 2 : 1) : 0; met.pay = pay; met.gold = gold;
  if (mark !== 'P') { S.money += pay + gold * 100; lines.push(gold ? `Your share is ${pay} sesterces, and ${gold === 1 ? 'one gold piece' : `${COUNT[gold] ?? gold} gold pieces`} for the win.` : `Your share is ${pay} sesterces.`); if (S.stake && mark === 'V') { S.money += S.stake * 2; lines.push('The guard pays your bet.'); } }
  if (S.promise && r.winner === 'me') { met.promise = his !== 'P'; S.comrades = Math.max(0, S.comrades + (his === 'P' ? -3 : r.spared ? 2 : 0)); if (his === 'P') lines[1] = `You had given ${m.name} your hand.`; else if (r.spared) lines[1] = 'You kept your word. The whole school knows it.'; } S.stake = 0;
  if (S.promise && m.rival) { if (his === 'P') { S.comrades = 0; (S.flags ??= {}).broke = true; } else if (mark === 'V') m.owes = true; } // S  what is between these two counts for more: he holds back a little the next time, or nobody in the school sits with you
  tell(S, others(S)); S.after = afterwards(S, m, mark, his); S.wasLast = S.last; const sword = !!r.sword || (mark === 'V' && due && r.sword === undefined);
  if (mark === 'P') S.end = 'dead'; else if (sword || g.last) S.end = 'sword'; if (S.end) { S.given = sword; S.epitaph = stone(S); return { mark, lines: lines.slice(0, 2) }; }
  S.next++; S.third = 0; S.event = null; S.t += 7 * DAY; draw(S); return { mark, lines: lines.slice(0, 2) };
}
// One thing the school lets him feel when he comes back, shown once
function afterwards(S, m, mark, his) {
  const n = S.fights.length, lost = m.met.filter((x) => x.mark === 'M').length, won = m.met.filter((x) => x.mark === 'V').length;
  if (m.rival && his === 'P') return S.promise ? `You had given ${m.name} your hand. At supper there is room on both sides of you.` : `You came on the same day, ${m.name} and you. The clerk draws a line through one of the two names.`;
  if (his === 'P' && m.pupil) return `You taught ${m.name} to stand. Nobody here says it aloud.`;
  if (his === 'P' && m.ours) return `The place of ${m.name} at the table stays empty. Nobody looks at you.`;
  if (his === 'P' && S.fights.filter((f) => f.his === 'P').length === 1) return 'You wash for a long time. The water has been clear for a while.';
  if (S.fights.at(-1).promise) return `${m.name} sits down beside you as if nothing had been. His hand shakes a little.`;
  if (S.news.includes(S.rival)) return `${rival(S).name} went out through the gate before you, and joked about the rain. You keep his bowl until somebody takes it.`;
  if (m.rival && m.met.length > 2) return `Three times you have stood against ${m.name}. The steward says he will not write that pair again.`;
  if (m.rival && n === 1) return { V: `At supper ${m.name} asks you for the salt. It is the first word he has said to you since.`, M: `${m.name} has kept a bowl for you. He does not look at the bandage.`, S: 'You both walked out. Nobody here has a word for it.' }[mark];
  if (n === 1) return { V: 'The others make room for you at the table.', M: 'Nobody speaks to you until you have eaten. Then the oldest says: you came back.', S: 'You both walked out. Nobody here has a word for it.' }[mark];
  if (mark === 'M' && lost > 1) return `${big(COUNT[lost])} times now ${m.name} has beaten you. You know how he breathes.`;
  if (mark === 'V' && won === 1 && lost) return `You have beaten the man who beat you. It is quieter than you had thought.`;
  if (mark === 'M') return [`${m.name} stood over you and looked up at the rows. You remember his feet.`, 'They let you go. On the way in somebody pats you on the shoulder, and does not say what for.', 'The doctor asks where it hurts. You point at the wrong arm first.', `They let you go. All evening you go through the one step that ${m.name} saw before you did.`][n % 4];
  if (mark === 'S') return 'You are both alive, and nobody won. The trainer looks at you a little longer than usual.';
  return '';
}
const big = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

// He may go on after the sword, for pay: Tiberius brought such men back for a hundred thousand each (Suetonius, Tib. 7). A. It is not offered again for the next two games (S)
export const mayRefuse = (S) => S.end === 'sword' && !games(S).last;
export function refuse(S) { if (!mayRefuse(S)) return; S.end = null; S.given = false; S.epitaph = null; S.fame = Math.min(100, S.fame + 10); S.next++; S.refused = S.next + 2; /* the games from which it may come again */ S.third = 0; S.event = null; S.t += 7 * DAY; draw(S); }

// ---- his stone, in the form of those that survive (they are later, so R). Without money or friends there is none
export const payer = (S) => (S.partner ? 'partner' : S.club || S.comrades >= 3 || (S.flags?.friend !== undefined && rival(S)?.alive && !rival(S).cold) ? 'comrades' : fame(S) >= 3 ? 'admirers' : null);
export function stone(S) {
  const years = S.age + Math.floor((S.t - BEGIN) / DAY / 365.25), by = payer(S), n = S.fights.length, w = wins(S), let_ = marks(S).filter((x) => x === 'M').length, both = marks(S).filter((x) => x === 'S').length;
  return { name: S.name, kind: S.kind, from: S.from, fights: n, wins: w, released: let_, drawn: both, years, by, partner: S.partner, child: !!S.child };
}
export function bury(all) { const S = all.man; if (!S?.end) return; all.past.push({ ...(S.epitaph ?? stone(S)), end: S.end, at: S.t, marks: marks(S) }); if (all.past.length > 40) all.past.shift(); all.man = null; save(all); }
