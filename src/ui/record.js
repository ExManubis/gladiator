// The player's record, kept as the ancients kept it: fights, wins, and V, M or P after each bout. No DOM here.
const KEEP = 'colosseum record', MOST = 60;
export const NUMERAL = (n) => { let s = ''; for (const [v, t] of [[100, 'C'], [50, 'L'], [10, 'X'], [5, 'V'], [1, 'I']]) while (n >= v) { s += t; n -= v; } return s || '0'; }; // IIII, VIIII: both ways are attested, this one is the house style
const empty = () => ({ v: 1, bouts: [], met: {} }); let R = empty(); try { const r = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); if (r?.v === 1 && Array.isArray(r.bouts)) { const mark = /^[VMPS]$/, kind = /^(murmillo|thraex|secutor|retiarius|hoplomachus)$/; R.bouts = r.bouts.filter((b) => b && kind.test(b.me) && kind.test(b.foe) && mark.test(b.mark) && mark.test(b.foeMark)); for (const k in r.met) if (Number.isInteger(r.met[k]) && r.met[k] >= 0) R.met[k] = r.met[k]; } } /* broken lines are left out: they would freeze the choice of the next man */ catch { /* no memory in this frame */ } // met: how many bouts there were against each kind and level, so that the next man comes on even when old bouts are dropped
// b: { me, foe, level, mark: 'V' won | 'M' lost and let go | 'P' died | 'S' both let go standing (a value for the code; the screen shows ST), foeMark, time }. The name of the other man is written in here: read opponent() before, or b.name after.
export function add(b) { const o = opponent(b.me, b.level, b.foe), k = key(o.kind, o.level); b.name ??= o.name; R.met[k] = (R.met[k] ?? 0) + 1; R.bouts.push(b); if (R.bouts.length > MOST) R.bouts.splice(0, R.bouts.length - MOST); try { localStorage.setItem(KEEP, JSON.stringify(R)); } catch { /* as above */ } return b; }
export const bouts = (kind = null) => R.bouts.filter((b) => !kind || b.me === kind);
export function of(kind) { let l = bouts(kind); const died = l.map((b) => b.mark).lastIndexOf('P'); l = l.slice(died + 1); return { fights: l.length, wins: l.filter((b) => b.mark === 'V').length, marks: l.map((b) => b.mark), dead: died >= 0 && !l.length }; } // after a death another man takes the kit: his record begins anew
export function forget() { R = empty(); try { localStorage.removeItem(KEEP); } catch { /* as above */ } }

// ---- the man you meet. The names are borrowed from walls and tombs at Pompeii, from before AD 79, and lent to other men in AD 95. Single names only, and never the numbers that stand beside them there: those belong to real men, some of whom died in the same list. What is counted here are bouts in this game and nothing else.
// S  who gets which name. That Diadumenus and Pyladio were gladiators is only fairly sure. No name of a secutor is known from that century.
export const FOE = { murmillo: 'thraex', thraex: 'murmillo', secutor: 'retiarius', retiarius: 'secutor' }; // whom he meets first; the murmillo may also meet a hoplomachus
const NAMES = { // tiro, veteran, first rank
  thraex: [['Diadumenus', 'Pyladio'], ['Pugnax', 'Celadus'], ['Atticus', 'Herma']],
  murmillo: [['Samus', 'Princeps'], ['Murranus', 'Creunus'], ['Astus', 'Hilarus']],
  hoplomachus: [['Pyladio', 'Diadumenus'], ['Creunus', 'Princeps'], ['Cycnus', 'Hilarus']],
  secutor: [['Diadumenus', 'Samus'], ['Creunus', 'Princeps'], ['Hilarus', 'Astus']],
  retiarius: [['Pyladio', 'Diadumenus'], ['Crescens', 'Samus'], ['Scylax', 'Hilarus']],
};
const key = (kind, level) => `${kind} ${level}`;
// The present opponent: the same until a bout with him is over, then the next. { name, kind, level, fights, wins, met }: fights: how often you have fought him in this game, wins: how many of those he won, met: the last of them, or null. Who died here does not come back while another is left.
export function opponent(me, level = 0, foe = FOE[me] ?? 'murmillo') {
  const kind = NAMES[foe] ? foe : 'murmillo', l = Math.min(2, Math.max(0, Math.round(+level || 0))), all = NAMES[kind][l], past = (n) => R.bouts.filter((b) => b.foe === kind && b.level === l && b.name === n), alive = all.filter((n) => !past(n).some((b) => b.foeMark === 'P')), last = R.bouts.findLast((b) => b.foe === kind && b.level === l)?.name;
  const from = alive.length ? alive : all, at = (R.met[key(kind, l)] ?? 0) % all.length; let i = at; while (!from.includes(all[i]) || (from.length > 1 && all[i] === last)) i = (i + 1) % all.length;
  const was = alive.length ? past(all[i]) : []; return { name: all[i], kind, level: l, fights: was.length, wins: was.filter((b) => b.foeMark === 'V').length, met: was.at(-1) ?? null };
}
