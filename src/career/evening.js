// Things that are asked once, outside the weeks: the evening before the games, the murder, and what the last man left behind. Shown by screens.js, handed on by life.js.
// The public dinner on the evening before is later evidence (Tertullian, Apol. 42), R for these years. What a man did after it, and every effect here, is S.
import { man, HABITS, COUNT } from './life.js';

// ---- the evening before. Each way gives a little for tomorrow and takes a little. S.tonight is added to the bout in life.js: breath (trained), strength, his skill
const cap = (v) => Math.min(100, Math.max(0, v)), beside = (S) => { const f = S.flags ?? {}; return [S.rival, f.kin].filter((id) => id !== undefined && (id !== S.rival || f.friend === id)).map((id) => man(S, id)).concat(S.men.find((m) => m.pupil)).find((m) => m?.alive && m.id !== S.foe && !m.cold) ?? null; }; // who would sit up with him
const WAYS = {
  foe: { test: () => true, words: (S) => (man(S).ours && !man(S).cold ? `Sit with ${man(S).name}` : `Go over to ${man(S).name}`), about: (S) => (man(S).known ? 'You know how he fights. Tonight he may tell you the rest, and he will learn as much about you.' : 'You may see how he fights. He will learn something about you too.'),
    run(S) { const m = man(S), knew = m.known; m.known = true; S.tonight = { skill: 0.03, trained: knew ? 0.03 : 0 }; return knew ? `${m.name} talks about a dog he had as a boy. It is easier to breathe after that.` : `${m.name} shows with a piece of bread how he stands. ${HABITS[m.habit].tell}`; } },
  friend: { test: (S) => !!beside(S), words: (S) => `Sit up with ${beside(S).name}`, about: () => 'The others see that you are one of them. You sleep less.', run(S) { const m = beside(S); S.comrades++; S.tonight = { trained: -0.03 }; return `${m.name} tells the same story as always. The lamp is out before he gets to the end.`; } },
  partner: { test: (S) => !!S.partner && S.money >= 20, words: (S) => `See ${S.partner}`, about: () => 'You breathe easier tomorrow. The guard wants twenty sesterces, and the night is short.', run(S) { S.money -= 20; S.tonight = { trained: 0.06, strength: -3 }; return S.child ? `${S.partner} has left the child with the baker’s wife. She sews up a strap that was not torn.` : `${S.partner} sews up a strap that was not torn. Then she sews the other one.`; } },
  sleep: { test: () => true, words: () => 'Lie down early', about: (S) => `You go in rested${S.wounds.length ? ', and the wounds pull less' : ''}. The people at the dinner look for you, and talk about somebody else.`, run(S) { S.fame = cap(S.fame - 3); S.tonight = { strength: 5, trained: 0.03 }; return 'You hear them through the wall for a while: the plates, a flute, somebody who laughs too long.'; } },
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
  text: 'Men with a ladder have come for his portrait over the gate of the school. They look round for somebody to hold it.',
  a: ['Hold the ladder', 'The portrait comes down in two pieces. The whole street has seen your face, and so has the soldier at the gate.', (S) => { mark(S, 'ladder'); S.fame = cap(S.fame + 10); S.comrades += 2; }],
  b: ['Stay in your cell', 'You hear the portrait come down. The soldier at the gate has wet eyes, and he has seen that you stayed inside.', (S) => { mark(S, 'stayed'); S.fame = cap(S.fame - 6); }],
});

// ---- the man before him. S. A fallen man leaves a name on the wall, one with the wooden sword teaches the new man, and that helps a little (`teaches`)
export const teaches = (last) => last?.end === 'sword';
export function before(all) {
  const e = all?.past?.at(-1); if (!e) return ''; const n = e.fights ?? 0;
  if (teaches(e)) return `The man who shows you the post is called ${e.name}. He had your cell before you. He has a sword of wood as well, but nobody hits him with it.`;
  return n < 2 ? `Somebody has scratched ${e.name} into the wall above your bed, and one stroke under it. There was room for more.` : e.by === 'partner' && e.partner ? `Somebody has scratched ${e.name} into the wall above your bed, and ${e.partner} in smaller letters beside it. You leave it there.` : `Somebody has scratched ${e.name} into the wall above your bed, and ${n > 12 ? 'more strokes than you care to count' : `${COUNT[n]} strokes`} under it. The last one is not in the same hand.`;
}
