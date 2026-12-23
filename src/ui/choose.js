// Your man, his opponent, and the short passage before the bout that teaches him: how he wins and his most important controls. Rules of the look: docs/UI.md.
import { el, open, close, clear, scene, button, setPref, prefs, sound, keys, game } from './kit.js';
import { bouts, of, opponent, FOE } from './record.js';
import { letter } from './letters.js';
import { signPicture } from '../fight/sign.js';

export const MEN = { // [name, what he carries and how he fights, whom he meets]
  murmillo: ['Murmillo', 'Tall shield, short straight sword. He waits, then strikes.', 'against a thraex'],
  thraex: ['Thraex', 'Small shield, curved sword. He walks forward and cuts round a shield.', 'against a murmillo'],
  secutor: ['Secutor', 'Tall shield, closed helmet. He gets past the trident and stays close.', 'against a retiarius'],
  retiarius: ['Retiarius', 'Net and trident, no shield, no helmet. He keeps his distance.', 'against a secutor'],
};
Object.defineProperty(MEN, 'hoplomachus', { value: ['Hoplomachus', 'Small round shield, long spear. He strikes from far off.', 'against a murmillo'] }); // only ever an opponent, so he is not counted when somebody goes through the list
export const LEVELS = [['Tiro', 'his first fight'], ['Veteran', 'has fought before'], ['First rank', 'the best of his school']]; // tiro: written beside names before AD 79. veteranus and primus palus are on later inscriptions, so they are in English. What a rank means for skill is a guess
// S  how the four compare, 1 to 5. Our estimates, after the weight and size of the kit; no source gives such numbers
const RATE = { murmillo: [2, 5, 5, 2], thraex: [2, 3, 4, 3], secutor: [2, 5, 5, 1], retiarius: [5, 1, 1, 5] }, RATED = ['Reach', 'Cover', 'Weight', 'Breath'], OUT = ['', 'very little', 'little', 'middling', 'much', 'very much'];
const KIT = { murmillo: [['weapon', 'Short sword'], ['shield', 'Tall shield'], ['helmet', 'Crested helmet']], thraex: [['weapon', 'Curved sword'], ['shield', 'Small shield'], ['helmet', 'Griffin helmet']], secutor: [['weapon', 'Short sword'], ['shield', 'Tall shield'], ['helmet', 'Closed helmet']], retiarius: [['weapon', 'Trident'], ['net', 'Net'], ['galerus', 'Shoulder guard']] };
const small = (name, alt = '') => el('img', { src: `assets/ui/pic_${name}.webp`, alt, draggable: false }); // small paintings of our own men and their gear: tools/ui/paint_wall.py
const WINS = { // how this man wins, in two lines
  murmillo: ['Wait behind your shield until his blow has missed.', 'Then strike, before he is covered again.'],
  thraex: ['Your shield is small. Do not stand still, keep him busy.', 'Bring the curved blade round the side of his shield.'],
  secutor: ['Turn the trident aside, then step in fast and stay close.', 'Your helmet is hard to breathe in. Do not take long.'],
  retiarius: ['Nothing covers you. Keep him at the length of your trident.', 'Throw the net when he comes on, and strike while he is caught.'],
};
const TEACH = { murmillo: ['cover', 'cut', 'gather', 'thrust', 'shove'], thraex: ['cover', 'cut', 'gather', 'thrust', 'hook'], secutor: ['cover', 'cut', 'gather', 'thrust', 'dash'], retiarius: ['net', 'thrust', 'cut', 'gather', 'ward'] }; // actions of src/fight/controls.js, the most needed first: with large words there is only room for four
const NUMBER = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'], number = (n) => NUMBER[n] ?? String(n);
const LATER = 'His kit is not loaded yet. One moment.';

// ---- the names of keys, mouse and gamepad in words
const KEY = { Left: 'Left button', Right: 'Right button', Middle: 'Wheel button', Side: 'Side button', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift', 'Right+Left': 'Right button, then left' }, MOUSE = /^(Left|Right|Middle|Side|Wheel)/;
const PAD = { RT: 'RT', LT: 'LT', RB: 'RB', LB: 'LB', 'LT+RT': 'LT + RT', back: 'Back', start: 'Start', 'left stick': 'Left stick', 'right stick': 'Right stick' };
const keyName = (k) => KEY[k] ?? k.replace(/^(Key|Digit|Arrow)/, ''), any = (l) => [...new Set(l.map(keyName))].join(' or ');
const padText = (t) => t.replace(/\byour mouse\b/g, 'the stick').replace(/\bmouse\b/g, 'right stick');
const held = (name) => `Hold ${/ /.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`; // Hold right button, Hold F
// All that a man can do: [{ action, title, text, padText, hold, mouse, keyboard, main, pad }], the last four in words, '' where there is nothing; main: the one key or button to name when there is room for one. kind null: everything there is. An empty list when the file is not there.
export async function controlsFor(kind = null) {
  let list = []; try { list = (await import('../fight/controls.js')).CONTROLS ?? []; } catch { /* the bout can be fought without this list */ }
  return list.filter((c) => !kind || !c.men || c.men.includes(kind)).map((c) => { const k = c.keys ?? [], m = k.filter((x) => MOUSE.test(x)), b = k.filter((x) => !MOUSE.test(x)), steps = c.action === 'move';
    return { action: c.action, title: c.title, text: c.text ?? '', padText: padText(c.text ?? ''), hold: !!c.hold, mouse: any(m) || (c.mouse && !k.length ? 'Mouse' : ''), keyboard: steps ? b.map(keyName).join(' ') : any(b), main: steps ? b.map(keyName).join(' ') : k.length ? keyName(k[0]) : 'Mouse', pad: PAD[c.pad] ?? c.pad ?? '' }; });
}

// ---- the signs of the blows, the same drawing as at the aim in the bout. A cut goes through the dot: the broad blade is where it starts, the arrow where it goes
const signs = (...l) => l.map(([line, words, box]) => { const s = signPicture(line, box ? 0.3 : 0.7); if (box) s.setAttribute('viewBox', box); return el('span', {}, s, ' ', words); }), CUTS = () => signs(['cutR', 'left'], ['cutL', 'right'], ['cutD', 'down'], ['cutU', 'up']), THRUSTS = () => signs(['over', 'look high', '-60 -58 120 74'], ['low', 'look low', '-60 -16 120 74']); // box: a thrust fills less of its picture

// ---- words about the other man
const a = (kind) => `${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}`;
function past(o) { // what you know of him: the bouts in this game
  if (!o.met) return 'You have not fought him before.'; const won = o.met.foeMark === 'V' ? 'he won' : o.met.mark === 'V' ? 'you won' : 'neither was beaten';
  return o.fights === 1 ? `You have fought him once, and ${won}.` : `You have fought him ${o.fights === 2 ? 'twice' : `${number(o.fights).toLowerCase()} times`}. The last time ${won}.`;
}

// ---- your man's record: the letters beside his name, as the ancients set them, and the count in words. Each letter is explained while it is still new to the player.
export const MEANS = { V: 'he won', M: 'he lost and was let go alive', P: 'he died', S: 'both let go standing, neither beaten' }; const SHOW = { S: 'ST' }; // stans, stantes missi; the brush writes ST for it by itself
const letters = (kind) => { const m = of(kind).marks.slice(-6); return m.length ? el('span', { className: 'marks', role: 'img', 'aria-label': `Results, the last one at the end: ${m.map((x) => MEANS[x]).join(', ')}` }, m.map((x) => letter(x, 44))) : ''; };
function count(kind) {
  const r = of(kind), all = bouts(); if (!r.fights) return r.dead ? 'Your last one died here. Another man takes his place.' : 'He has not fought yet.';
  const n = r.fights, w = r.wins, fresh = [...new Set(r.marks.slice(-6))].filter((m) => all.filter((b) => b.mark === m).length <= 3).slice(prefs().text > 1.2 ? -1 : -2);
  return [`${number(n)} fight${n > 1 ? 's' : ''}, ${w === 0 ? 'none won' : w === n ? (n === 1 ? 'and he won' : 'all won') : `${number(w).toLowerCase()} won`}.`, ...fresh.map((m) => `${SHOW[m] ?? m}: ${MEANS[m]}.`)].join('  ');
}

const ready = new Map(); // the inside of a helmet takes a moment to paint: done while the player reads, not when the bout starts
const prepare = (kind) => { if (ready.has(kind)) return; ready.set(kind, true); import('../fight/hud.js').then((m) => m.prepare?.(kind)).catch(() => { /* then it is painted at the start */ }); };

// kind, level: the last choice. off: { kind: reason } for a man who is not ready, or a function (kind) => reason; it is read again whenever he is chosen and once a second while he is waited for.
// act.begin(kind, level) starts the bout; when it gives back false the screen stays and says so.
export function chooseScreen({ kind = 'murmillo', level = 0, off = {} }, act) {
  if (!Object.keys(MEN).includes(kind)) kind = 'murmillo'; level = Math.min(2, Math.max(0, +level || 0)); let late = 0; const why = () => (typeof off === 'function' ? off(kind) : off?.[kind]) || (performance.now() < late ? LATER : ''), now = { man: kind, foe: FOE[kind] };
  const name = el('h1', { className: 'brushname' }), kit = el('ul', { className: 'kit', 'aria-label': 'What he carries' }), rate = el('dl', { className: 'rate' }), face = el('div', { className: 'face' }), marks = el('div', { className: 'beside' }), like = el('p', { className: 'line like' }), mine = el('p', { className: 'small mine' }), foe = el('p', { className: 'line foe' }), wait = el('p', { className: 'small wait', role: 'status' });
  const enter = () => { if (why()) { check(); return; } briefing(kind, level, () => { const r = act.begin(kind, level); if (r === false) { late = performance.now() + 4000; check(); } return r; }); }, into = button('Into the arena', enter, { className: 'go brushed' });
  // Enter or A on a chosen word never chooses: it goes on to the next line. The kit makes a click of it that is not trusted, and that one is stopped here
  const list = (group, label, all, value, set, on) => el('div', { className: `words ${group}`, role: 'radiogroup', 'aria-label': label }, all.map(([v, title, note]) => { const i = el('input', { type: 'radio', name: `choose-${group}`, value: String(v), checked: v === value }); i.addEventListener('change', () => set(v)); i.addEventListener('click', (e) => { if (!e.isTrusted) { e.preventDefault(); on(); } }); return el('label', {}, i, group === 'men' ? el('i', { className: 'pic', data: { kind: v } }, small(`${v}_bust`)) : null, el('span', { textContent: title }), note ? [' ', el('small', { textContent: note })] : null); }));
  const learn = button('Learn his weapons', () => { clear(); game()?.school?.start?.(kind); }, { className: 'learn', hidden: true }); // src/school, when it is there
  const levels = list('levels', 'His experience', LEVELS.map(([t, n], i) => [i, t, n]), level, (l) => { level = l; setPref('level', l); him(); }, () => into.focus({ preventScroll: true }));
  const men = list('men', 'Your man', Object.keys(MEN).map((k) => [k, MEN[k][0]]), kind, (k) => { kind = k; setPref('kind', k); draw(); }, () => levels.querySelector('input:checked').focus({ preventScroll: true }));
  const back = button('Back', () => { sound('back'); leave(); }, { className: 'back brushed', tabIndex: -1 }), leave = () => { close(node); act.leave(); }, tag = (t) => el('p', { className: 'tag', textContent: t });
  const node = el('section', { className: 'choose pick', role: 'dialog', 'aria-label': 'Choose your man' }, el('div', { className: 'onwall' }, el('div', { className: 'mine-side' }, tag('Your man'), name, like, kit, rate, el('p', { className: 'note', textContent: 'Our estimates, one man against the others.' }), el('div', { className: 'past' }, marks, mine)), el('div', { className: 'his-side' }, tag('You meet'), el('div', { className: 'him' }, face, foe), tag('How good he is'), levels, el('div', { className: 'begin' }, into, learn, wait))), men, back);
  function check() { const r = why(); into.classList.toggle('not', !!r); if (r) into.setAttribute('aria-disabled', 'true'); else into.removeAttribute('aria-disabled'); if (wait.textContent !== r) wait.textContent = r; }
  function him() { const o = opponent(kind, level); foe.replaceChildren(el('b', { textContent: o.name }), ' ', el('span', { className: 'what', textContent: a(o.kind) }), ' ', el('span', { className: 'small', textContent: past(o) })); if (face.dataset.kind !== o.kind) { face.dataset.kind = o.kind; face.replaceChildren(small(`${o.kind}_bust`)); } }
  function draw() {
    name.textContent = MEN[kind][0]; name.dataset.kind = kind; kit.replaceChildren(...KIT[kind].map(([k, t]) => el('li', {}, el('i', { className: 'pic' }, small(`${kind}_${k}`)), el('span', { textContent: t })))); rate.replaceChildren(...RATED.map((t, i) => el('div', {}, el('dt', { textContent: t }), el('dd', { className: 'tally', role: 'img', 'aria-label': OUT[RATE[kind][i]], data: { n: RATE[kind][i] } })))); marks.replaceChildren(letters(kind)); like.textContent = MEN[kind][1]; mine.textContent = count(kind); him(); late = 0; check(); { const S = game()?.school; learn.hidden = !S?.start; learn.classList.toggle('done', (S?.done?.[kind] ?? 0) >= 1); } now.man = kind; now.foe = FOE[kind];
    for (const i of men.querySelectorAll('input')) if (i.checked) i.dataset.first = ''; else delete i.dataset.first; // where the focus falls back to: always the chosen man
    if (node.isConnected) { scene('choose', now); for (const e of [name, marks, like, mine, foe, kit, rate, face]) { e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); } }
  }
  const step = (n) => { const l = [...men.querySelectorAll('input')], i = l[l.findIndex((e) => e.checked) + n]; if (i) pick(i); }, pick = (i) => { if (!i.checked) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); sound('move'); } i.focus({ preventScroll: true }); };
  node.addEventListener('ui-page', (e) => { e.preventDefault(); step(e.detail); }); node.addEventListener('ui-digit', (e) => { const i = men.querySelectorAll('input')[e.detail - 1]; if (i) pick(i); });
  const legend = [['take', 'Go on'], ['back', 'Back']]; node.addEventListener('focusin', (e) => { legend[0][1] = e.target === into ? 'Into the arena' : 'Go on'; keys(); });
  draw(); const timer = setInterval(() => { if (wait.textContent) check(); }, 1000);
  open(node, { scene: ['choose', now], keys: legend, back: leave, closed: () => clearInterval(timer) }); return node;
}

// Between "Into the arena" and the bout. After three bouts with this man the player knows him: straight on. begin() may give back false: then nothing is closed.
export function briefing(kind, level, begin) {
  let gone = false; const wait = el('p', { className: 'small wait', role: 'status' }), go = () => { if (gone) return; gone = true; if (begin() === false) { gone = false; wait.textContent = LATER; } else clear(); }; if (bouts(kind).length >= 3) return go();
  const large = prefs().text > 1, o = opponent(kind, level), pad = document.documentElement.dataset.hand === 'pad', list = el('dl', { className: 'teach' }), from = performance.now(), into = button('Into the arena', () => { if (performance.now() - from > 350) go(); }, { className: 'go' }); // not with the second half of a double press
  const node = el('section', { className: `choose brief${large ? ' large' : ''}`, role: 'dialog', 'aria-label': 'Before the bout' }, el('div', { className: 'column' }, el('header', {}, el('div', { className: 'title' }, el('h1', { className: 'head', textContent: MEN[kind][0] }), ' ', el('p', { className: 'against', textContent: `against ${o.name}, ${a(o.kind)}` })), el('p', { className: 'line how' }, WINS[kind][0], ' ', el('br'), WINS[kind][1])), list, el('div', { className: 'begin' }, into, wait)));
  const timer = setTimeout(() => prepare(kind), 950); /* when the words have come */ open(node, { scene: ['choose', { man: kind, foe: o.kind, brief: true }], keys: [['take', 'Into the arena'], ['back', 'Back']], closed: () => clearTimeout(timer) });
  const bare = o.kind === 'retiarius', words = (c) => { // all of it when it is short, or the sentence that says most; the rest is in Settings, Controls. The retiarius has no shield to go over
    if (c.action === 'cut' && !pad && prefs().cutBy === 'step') return 'Step as you press: the blade goes the way you step.'; const l = (pad ? c.padText : c.text).split(/(?<=\.) /), fit = l.filter((x) => !bare || !/his shield/.test(x)); const all = fit.length ? fit : l, t = all.join(' '); return t.length < 60 ? t : all.reduce((x, y) => (y.length > x.length ? y : x)); };
  controlsFor(kind).then((l) => list.append(...TEACH[kind].slice(0, large ? 4 : 5).map((t) => l.find((x) => x.action === t)).filter(Boolean).flatMap((c) => { const key = pad ? c.pad : c.main, drawn = c.action === 'cut' ? CUTS() : c.action === 'thrust' && !bare ? THRUSTS() : null; return [el('div', {}, el('dt', {}, el('b', { textContent: c.hold ? held(key) : key }), ' ', c.title), ' ', el('dd', { textContent: words(c) }), drawn ? [' ', el('dd', { className: 'signs' }, drawn.flatMap((e) => [e, ' ']))] : null), ' ']; })));
  return node;
}
