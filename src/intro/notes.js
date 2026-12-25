// What is known about the thing in view, one short note at a time: at the helmet, at the gate, on the sand. Evidence: docs/INTRO-HISTORY.md.
// Each note says how we know it, and says so when it is our own guess. A later bout shows the next of each list.
const HELMET = [
  ['A helmet from Pompeii in the British Museum weighs 2.8 kg. Others found there are heavier.', 'Measured finds, before AD 79'],
  ['In a parade shown at Pompeii, men carry the helmets and shields on foot. That he puts his on last is our inference.', 'Relief from a tomb, before AD 79'],
  ['“I had already given the last kisses through the helmet.” A Roman speech imagines two friends parting before a fight.', 'Major Declamations 9, fiction, probably 2nd century'],
];
const BARE = [ // the net man goes without
  ['The net man fights without helmet or shield. A metal guard covers his left shoulder, the side he turns to his opponent.', 'Guards of this kind were found at Pompeii, before AD 79'],
];
const GATE = [
  ['No ancient writer describes how a gladiator walked into the Colosseum. This way in is a reconstruction.', 'The gates on the long axis probably served the parade'],
  ['A passage under the street joined the Colosseum to the gladiators’ school beside it. Where it came up is not known.', 'Excavated remains, mostly later than AD 95'],
  ['Men were often matched by experience, but not strictly. One list pairs a man of nine fights with a man of fourteen.', 'Written on a wall at Pompeii, before AD 79'],
];
const SAND = [
  ['Nothing suggests that gladiators said “we who are about to die salute you”. It is recorded once, of condemned men before a staged sea battle.', 'Suetonius, Claudius 21'],
  ['Most men who lost a fight lived. Perhaps one loser in five was killed.', 'Modern estimate for the 1st century'],
  ['The man with the long staff is the referee. When a fighter gives up, he steps in and the giver of the games decides.', 'Reliefs and mosaics, 1st century and later'],
];

const KEEP = 'colosseum notes';
let turn = null;
export function pick(kind) {
  if (turn === null) { try { turn = +localStorage.getItem(KEEP) || 0; } catch { turn = 0; } }
  const n = turn++, of = (l) => l[n % l.length];
  try { localStorage.setItem(KEEP, String(turn)); } catch { /* no memory in this frame */ }
  return { helmet: of(/retiarius/i.test(kind) ? BARE : HELMET), gate: of(GATE), sand: of(SAND) };
}
// S  seconds of a beat in which nobody speaks. The first is gone before the helmet comes over his eyes; the one on the sand waits for the names to go
export const WHEN = { wait: [5.7, 9, 'helmet'], helmet: [0, 2.3, 'helmet'], call: [3.7, 8.7, 'gate'] };
export const AFTER_NAMES = [1.4, 8.5];
