// Things that are asked once, outside the weeks: the evening before the games, the murder, and what the last man left behind. Shown by screens.js, handed on by life.js.
// The public dinner on the evening before is later evidence (Tertullian, Apol. 42), R for these years. What a man did after it, and every effect here, is S.
import { man, HABITS, COUNT } from './life.js';
import { said } from './words.js';

// ---- the evening before. Each way gives a little for tomorrow and takes a little. S.tonight is added to the bout in life.js: breath (trained), strength, his skill
const cap = (v) => Math.min(100, Math.max(0, v)), beside = (S) => { const f = S.flags ?? {}; return [S.rival, f.kin].filter((id) => id !== undefined && (id !== S.rival || f.friend === id)).map((id) => man(S, id)).concat(S.men.find((m) => m.pupil)).find((m) => m?.alive && m.id !== S.foe && !m.cold) ?? null; }; // who would sit up with him
const WAYS = {
  foe: { test: () => true, words: (S) => (man(S).ours && !man(S).cold ? `Sit with ${man(S).name}` : `Talk to ${man(S).name}`), about: (S) => (man(S).known ? 'Gain stamina for tomorrow’s bout. Your opponent will be better prepared too.' : 'You can study each other’s fighting style.'),
    run(S) { const m = man(S), knew = m.known; m.known = true; S.tonight = { skill: 0.03, trained: knew ? 0.03 : 0 }; return knew ? said(S, 'talks', m.name) : `${said(S, 'shows', m.name)} ${HABITS[m.habit].tell}`; } },
  friend: { test: (S) => !!beside(S), words: (S) => `Stay up with ${beside(S).name}`, about: () => 'Grow closer to your fellow gladiators, but start the bout with less stamina.', run(S) { const m = beside(S); S.comrades++; S.tonight = { trained: -0.03 }; return said(S, 'sits', m.name); } },
  partner: { test: (S) => !!S.partner && S.money >= 20, words: (S) => `See ${S.partner}`, about: () => 'Pay the guard 20 sesterces. You’ll have more stamina but less strength tomorrow.', run(S) { S.money -= 20; S.tonight = { trained: 0.06, strength: -3 }; return said(S, 'sews', S.partner); } },
  sleep: { test: () => true, words: () => 'Sleep early', about: () => 'Gain strength and stamina for tomorrow’s bout. Missing dinner costs you some fame.', run(S) { S.fame = cap(S.fame - 3); S.tonight = { strength: 5, trained: 0.03 }; return said(S, 'sleeps'); } },
};
export function nights(S) { // two or three ways; when both the friend and the woman are there, they take turns
  if (S.night || S.third < 3 || S.end) return []; const two = WAYS.friend.test(S) && WAYS.partner.test(S), l = ['foe', two ? (S.next % 2 ? 'partner' : 'friend') : WAYS.partner.test(S) ? 'partner' : 'friend', 'sleep'];
  return l.filter((id) => WAYS[id].test(S)).map((id) => ({ id, words: WAYS[id].words(S), about: WAYS[id].about(S) }));
}
export function night(S, id) { if (!nights(S).some((x) => x.id === id)) return ''; const line = WAYS[id].run(S); S.night = id; return line; }

// ---- when the emperor is dead. The senate had ladders brought and his shields and portraits torn down; the people did not care much, and the soldiers took it very hard: Suetonius, Dom. 23.1. A. That there was a portrait in the school is S
// What it does at the last games is in life.js: who held the ladder gets a harder man, who stayed inside hears how the other one fights. The soldier of the gate comes back in more.js
const mark = (S, k) => { (S.flags ??= {})[k] = true; };
export const afterMurder = () => ({
  text: 'Workers need someone to steady the ladder while they remove Domitian’s portrait from the school gate.',
  a: ['Hold the ladder', 'The portrait breaks in two. The guard and everyone in the street see you helping.', (S) => { mark(S, 'ladder'); S.fame = cap(S.fame + 10); S.comrades += 2; }],
  b: ['Stay in your cell', 'You hear the portrait fall. The guard at the gate notices you stayed inside.', (S) => { mark(S, 'stayed'); S.fame = cap(S.fame - 6); }],
});

// ---- the man before him. S. A fallen man leaves a name on the wall, one with the wooden sword teaches the new man, and that helps a little (`teaches`)
export const teaches = (last) => last?.end === 'sword';
export function before(all) {
  const e = all?.past?.at(-1); if (!e) return ''; const n = e.fights ?? 0;
  if (teaches(e)) return `Your trainer, ${e.name}, once slept in your cell. Now retired, your trainer shows you how to strike the post.`;
  return n < 2 ? `Somebody has scratched ${e.name} into the wall above your bed, with a single tally mark underneath.` : e.by === 'partner' && e.partner ? `Somebody has scratched ${e.name} into the wall above your bed, and ${e.partner} in smaller letters beside it. You leave it there.` : `Somebody has scratched ${e.name} into the wall above your bed, and ${n > 12 ? 'more strokes than you care to count' : `${COUNT[n]} strokes`} under it. The last one is not in the same hand.`;
}
