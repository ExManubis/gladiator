// Two names on the steward's tablet: against whom he will stand at the next games. The man of his own day (rival) is written without asking.
// That the pairs were made with an eye on how many fights each man had is A (the lists of Pompeii set beginners against men of many fights too); that a gladiator was asked is S.
import { man, chance, COUNT, KINDS } from './life.js';

const times = (n) => ['', 'once', 'twice'][n] ?? `${COUNT[n] ?? n} times`;
// The other name: somebody who means something to him, or a much harder man
export function offer(S, roll) {
  S.offer = S.hard = null; const first = man(S); if (!S.fights.length || S.foe === S.rival || S.refused) return; const last = S.fights.at(-1).foe;
  const l = S.men.filter((m) => m.alive && m.id !== S.foe && m.id !== last && !m.rival && !m.pupil && m.id !== S.flags?.kin && KINDS[S.kind].includes(m.kind) && chance(m) > chance(first) + 0.05); if (!l.length) return;
  const weight = (m) => (m.slew !== undefined ? 5 : 0) + (m.met.some((x) => x.mark === 'M') ? 4 : 0) + 3 / (1 + Math.abs(m.fights - S.fights.length - 4)), top = l.sort((a, b) => weight(b) - weight(a)).slice(0, 2); S.offer = [S.foe, top[Math.floor(roll * top.length)].id];
}
export function take(S, id) { if (!S.offer?.includes(id)) return; if (id !== S.offer[0]) S.hard = id; S.foe = id; S.offer = null; }
export const hard = (S) => S.hard !== null && S.hard !== undefined && S.hard === S.foe; // an event may still have put another man in his place
// What there is to win and to lose with him, in one or two short lines
export function stake(S, id) {
  const m = man(S, id), up = id === S.offer?.[1], lost = m.met.filter((x) => x.mark === 'M').length, won = m.met.filter((x) => x.mark === 'V').length, dead = m.slew === undefined ? null : man(S, m.slew);
  const who = dead ? `He killed ${dead.name}, who ate at your table.` : lost ? `He has beaten you ${times(lost)}. The crowd remembers it.` : won ? `You have beaten him ${times(won)}, and he has asked for you.` : up ? (m.fights > S.fights.length + 3 ? 'Nobody in the rows would put money on you.' : 'The rows know him, and he is the better man, they say.') : m.fights < S.fights.length ? 'He has fought less often than you. Everybody expects you to win.' : 'He has fought about as often as you.';
  return `${who} ${up ? 'It pays double, and if you win they will know your name.' : 'The usual share.'}`;
}
