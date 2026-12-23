// Settings and controls: the head, one row of pages, the rows, one line of help. All of them keep their place on every page; the picture at the left answers to the row in hand (src/ui/stage.js).
// Every change is at work at once (setPref). Only one thing carries the mark: a stroke before the row in hand, or one under the open page while the hand is on the pages.
import { SETTINGS, el, open, close, prefs, setPref, slider, choice, button, sound, shown, scene, first } from './kit.js';
import { signPicture } from '../fight/sign.js';

export const lesson = { list: null }; // CONTROLS of src/fight/controls.js, the only list of what the hands do in a bout. The bench puts its copy here
const learn = async () => { try { lesson.list ??= (await import('../fight/controls.js')).CONTROLS; } catch { lesson.list ??= []; } return lesson.list; };

// ---- the pages. A row: key of SETTINGS, name, line that explains it, and how it is set
const wide = (v) => Math.round((Math.atan(Math.tan((v * Math.PI) / 360) * (innerWidth / innerHeight)) * 360) / Math.PI); // the vertical angle as the horizontal one of this window
const part = (v) => (v ? String(Math.round(v * 100)) : 'Off'), level = { min: 0, max: 1, step: 0.05, show: part }, ON = [[false, 'Off'], [true, 'On']];
const PAGES = {
  sight: ['Sight', [
    ['fov', 'Field of view', 'Wider shows more of the sand. Narrower brings him closer.', { min: 65, max: 100, show: (v) => `${wide(v)}°` }],
    ['mouse', 'Mouse speed', 'How far your head turns with the hand. The right stick follows it too.', { min: 0.25, max: 2.5, step: 0.05, show: (v) => v.toFixed(2) }],
    ['invert', 'Look up and down', { false: 'Push the mouse away to look up.', true: 'Push the mouse away to look down.' }, [[false, 'Normal'], [true, 'Reversed']]],
    ['assist', 'Keep your opponent in view', 'Your head follows him a little when he steps round you.', ON],
    ['helmet', 'Helmet rim', 'How much of your helmet you see. A real one may have shown you less. The retiarius wears none.', level],
  ]],
  bout: ['Bout', [
    ['blood', 'Blood', { full: 'On the men, the weapons and the sand.', less: 'Keeps the wounds small.', off: 'Shows none.' }, [['full', 'Full'], ['less', 'Less'], ['off', 'Off']]],
    ['signs', 'Breath and wounds', 'The edge of the view darkens when you are out of breath and reddens with wounds.', ON],
    ['words', 'Words for every blow', 'A short line for what each blow did.', ON],
    ['cutBy', 'Direction of a cut', { mouse: 'The blade goes the way your mouse goes as you press.', step: 'The blade goes the way you step as you press.' }, [['mouse', 'Mouse'], ['step', 'Steps']]],
  ]],
  sound: ['Sound', [
    ['volume', 'Everything', 'All sound together.', level], ['crowd', 'The crowd', 'The people in the seats.', level], ['fight', 'The fight', 'Iron, wood, feet and breath.', level],
    ['music', 'Music', 'Trumpet, horn and organ. Mosaics show them beside the fights. The tunes are ours.', level], ['ambience', 'The building', 'Wind, ropes, birds and distant voices.', level],
  ]],
  picture: ['Picture', [
    ['quality', 'Quality', { auto: 'Looks for a steady picture on this machine.', high: 'Everything, whatever it costs. For a strong machine.', medium: 'Fewer pixels and softer shadows.', low: 'Half the pixels. For a machine that struggles.' }, [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]],
    ['text', 'Size of words', 'Every word on the screen, also in the bout.', [[1, 'Normal'], [1.15, 'Larger'], [1.3, 'Largest']]],
    ['calm', 'Less movement', 'The camera behind the menus stands still, and words do not fade.', ON],
  ]],
  controls: ['Controls', null],
};
const ORDER = Object.keys(PAGES);

// ---- controls. Names, words and keys come from the fields of CONTROLS alone; an action that is not in GROUPS stands under Move
const MEN = [['murmillo', 'Murmillo'], ['thraex', 'Thraex'], ['secutor', 'Secutor'], ['retiarius', 'Retiarius'], ['walk', 'The walk']];
const GROUPS = [['Strike', ['cut', 'gather', 'thrust', 'behind', 'feint', 'hook', 'net']], ['Guard', ['cover', 'ward', 'shove']], ['Move', null]]; // null: everything else
const WALK = [
  ['Move', [['W A S D', 'Walk', 'The arrow keys do the same.'], ['Mouse', 'Look', 'If the pointer stays free, hold the button and drag.'], ['Shift', 'Run', 'Hold it while you walk.'], ['Space', 'Jump', 'While you fly it lifts you.'], ['F', 'Fly', 'Through the air and through walls. Press again to come down.']]],
  ['Go to', [['1 to 9', 'The nine places', 'From the street outside to the rooms under the arena.']]],
  ['Show', [['E', 'Colours of evidence', 'What is attested, reconstructed, disputed or a guess.'], ['V', 'Awning', 'Draws the awning over the seats, or takes it away.'], ['G', 'Games', 'The men in the arena, there or not.'], ['C', 'Crowd', 'The people in the seats, there or not.']]],
  ['Other', [['M', 'Sound', 'On or off.'], ['P', 'Frame rate', 'How many pictures a second this machine makes.'], ['Esc', 'Pause', 'Stops the walk and brings back the pointer.']]],
];
const NAME = { Left: 'Left button', Right: 'Right button', Middle: 'Wheel button', Side: 'Side button', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift', 'Right+Left': 'Right + left button' }, PAD = { back: 'Back', start: 'Start', 'left stick': 'Left stick', 'right stick': 'Right stick' };
const key = (k) => NAME[k] ?? k.replace(/^(Key|Digit|Arrow)/, ''), small = (k) => (k.length > 1 && !/^(Shift|Space|Esc)$/.test(k) ? k[0].toLowerCase() + k.slice(1) : k);
function hands(c, pad) { // [the one that is shown, all others]
  const l = pad ? [PAD[c.pad] ?? c.pad.replace('+', ' + ')] : !c.keys.length ? ['Mouse'] : c.action === 'move' ? [c.keys.map(key).join(' ')] : [...new Set(c.keys.map(key))]; return [c.hold ? `Hold ${pad ? l[0] : small(l[0])}` : l[0], l.slice(1).map(small)];
}
const says = (c, pad) => c.action === 'cut' && prefs().cutBy === 'step' ? 'Step as you press: the blade goes the way you step.' : pad ? c.text.replace(/\b(the|your) mouse\b/gi, 'the right stick') : c.text;
const also = (l) => (l.length ? ` Also ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]}.` : '');

function marks(action, pad) { // the signs that stand at the aim in the bout
  const l = action === 'cut' ? ['cutR', 'cutL', 'cutD', 'cutU'].map((k, i) => [k, (prefs().cutBy !== 'step' ? ['Left', 'Right', 'Down', 'Up'] : pad ? ['Left', 'Right', 'Forward', 'Back'] : ['A', 'D', 'W', 'S'])[i], 0.5]) : action === 'gather' ? [['cutR', 'Quick', 0], ['cutR', 'Held', 0.5], ['cutR', 'Full', 1]] : [['over', 'High'], ['thrust', 'Middle'], ['low', 'Low']];
  return l.map(([k, t, c]) => el('span', {}, signPicture(k, c), t));
}

export function settingsScreen(tab = 'sight') {
  const there = document.querySelector('#shell .settings'); if (there) return there; // two quick presses open it once
  let now = PAGES[tab] ? tab : 'sight', man = MEN.some(([k]) => k === prefs().kind) ? prefs().kind : 'murmillo', gone = false, looks = ''; if (shown.scene === 'walk') man = 'walk';
  const root = document.documentElement, over = shown.scene, held = () => root.dataset.hand === 'pad'; let pad = held();
  const tabs = el('nav', { className: 'tabs' }), page = el('div', { className: 'page' }), foot = el('div', { className: 'reset' }), text = el('p', { role: 'status' }), drawn = el('div', { className: 'marks' }), about = el('div', { className: 'about' }, text, drawn);
  const node = el('section', { className: 'settings', 'aria-label': 'Settings' }, el('h1', { className: 'head', textContent: 'Settings' }), tabs, page, about, foot);

  const tell = (t, action) => { if (text.textContent !== t) text.textContent = t; const id = action ? `${action} ${pad} ${prefs().cutBy}` : ''; if (drawn.dataset.id !== id) { drawn.dataset.id = id; drawn.replaceChildren(...(action ? marks(action, pad) : [])); } };
  function look(row = null) { // the picture: the men on the page of the controls, else what the row in hand changes
    const s = now === 'controls' && man !== 'walk' ? ['choose', { man }] : ['settings', { row, over }], k = JSON.stringify(s); if (k !== looks) { looks = k; scene(...s); }
  }
  function hear(e = document.activeElement) { const r = e?.closest?.('[data-about]'); if (r && node.contains(r)) tell(r.dataset.about, r.dataset.action); else if (tabs.contains(e)) tell(''); look((page.contains(r) && r?.dataset.key) || null); }
  function line([k, name, words, how]) {
    const say = () => (typeof words === 'string' ? words : words[prefs()[k]]), on = (v) => { setPref(k, v); r.dataset.about = say(); hear(); }, value = prefs()[k], r = Array.isArray(how) ? choice(name, how, value, { about: say(), on }) : slider(name, { ...how, value, about: say(), on });
    r.dataset.key = k; return r;
  }

  // everything on this page as it was when the game was new; asked first, at the same place
  let asking = false;
  function reset(ask = false, focus = true) {
    asking = ask; const rows = PAGES[now][1]; foot.hidden = !rows; if (!rows) return; foot.dataset.about = ask ? `Set everything under ${PAGES[now][0]} back to how it was when the game was new?` : 'Everything on this page as it was when the game was new.';
    foot.replaceChildren(...(ask ? [button('Keep it', () => reset()), button('Reset', () => { for (const [k] of rows) setPref(k, SETTINGS[k]); page.replaceChildren(...rows.map(line)); reset(); })] : [button('Reset this page', () => reset(true))])); foot.classList.toggle('words', ask); if (focus) { foot.firstChild.focus({ preventScroll: true }); hear(); }
  }
  foot.addEventListener('focusout', (e) => { if (asking && e.relatedTarget && !foot.contains(e.relatedTarget)) reset(false, false); });

  const list = el('div', { className: 'hands' }), rail = el('i', { className: 'rail', 'aria-hidden': 'true' }), box = el('div', { className: 'box' }, list, rail); // the rail shows that there is more, and where; the browser's own bar is hidden on many machines
  const more = () => { const { scrollTop: t, clientHeight: h, scrollHeight: all } = list; list.classList.toggle('up', t > 2); list.classList.toggle('down', t + h < all - 2); rail.classList.toggle('on', all > h + 2); rail.style.setProperty('--size', h / all); rail.style.setProperty('--at', t / all); };
  function lines() { // the list for one man, or for the walk
    const was = list.contains(document.activeElement) ? document.activeElement.dataset.id : null, P = pad && man !== 'walk'; let L;
    if (man === 'walk') L = WALK.map(([g, l]) => [g, l.map(([k, t, a]) => ({ id: t, title: t, key: k, about: a }))]);
    else { const mine = (lesson.list ?? []).filter((c) => !c.men || c.men.includes(man)), named = GROUPS.flatMap((g) => g[1] ?? []); L = GROUPS.map(([g, a]) => [g, mine.filter((c) => (a ? a.includes(c.action) : !named.includes(c.action))).map((c) => { const [one, rest] = hands(c, P); return { id: c.action, title: c.title, key: one, about: (says(c, P) || 'Stops the bout. Settings and controls are there too.') + also(rest), action: /^(cut|gather|thrust)$/.test(c.action) ? c.action : null }; })]).filter(([, l]) => l.length); }
    const at = list.scrollTop; list.replaceChildren(...L.map(([g, l]) => el('div', { className: 'group', role: 'group', 'aria-label': g }, el('h2', { textContent: g }), el('div', { role: 'list' }, l.map((c) => el('div', { className: 'row', role: 'listitem', tabIndex: 0, data: { about: c.about, id: c.id, ...(c.action ? { action: c.action } : {}) } }, el('span', { textContent: c.title }), ' ', el('b', { textContent: c.key })))))));
    if (!L.length) list.replaceChildren(el('p', { className: 'small', textContent: lesson.list ? 'The list of the controls could not be read.' : '' }));
    list.scrollTop = at; if (was) (list.querySelector(`[data-id="${was}"]`) ?? page.querySelector('.who input:checked'))?.focus({ preventScroll: true }); more();
  }
  function draw() {
    node.dataset.tab = now; const rows = PAGES[now][1]; reset(false, false); if (rows) { page.replaceChildren(...rows.map(line)); page.scrollTop = 0; return; }
    const men = () => (man === 'walk' ? 'The free walk through the building. It needs keys, and a mouse to look.' : 'Each man has his own weapons and his own blows.'), who = choice('Man', MEN, man, { about: men(), on: (v) => { man = v; who.dataset.about = men(); list.scrollTop = 0; lines(); hear(); } }); who.classList.add('who'); page.replaceChildren(who, box); list.scrollTop = 0; lines();
    if (!lesson.list) learn().then(() => { if (!gone && now === 'controls') lines(); });
  }
  // The pages are one choice: up from the first row leads to the open one, left and right turn the page, and nothing there moves
  const pages = choice('Pages', ORDER.map((k) => [k, PAGES[k][0]]), now, { on: (k) => turn(k) }).querySelector('.words'); pages.removeAttribute('aria-labelledby'); pages.setAttribute('aria-label', 'Pages'); tabs.append(pages);
  function turn(k) { if (k === now) return; now = k; pages.querySelector(`[value=${k}]`).checked = true; tell(''); draw(); page.classList.remove('new'); void page.offsetWidth; page.classList.add('new'); hear(); }

  node.addEventListener('ui-page', (e) => { e.preventDefault(); const k = ORDER[ORDER.indexOf(now) + e.detail], on = tabs.contains(document.activeElement); if (!k) return; turn(k); sound('move'); if (on) first(tabs); else first(page); });
  node.addEventListener('focusin', (e) => hear(e.target)); list.addEventListener('scroll', more, { passive: true });
  page.addEventListener('pointermove', (e) => { const r = Math.abs(e.movementX) + Math.abs(e.movementY) > 1 && e.target.closest('.hands .row'); if (r && r !== document.activeElement) r.focus({ preventScroll: true }); }, { passive: true });
  const size = () => page.querySelector('[data-key=fov] input')?.dispatchEvent(new Event('input')); addEventListener('resize', size); const fits = new ResizeObserver(more); fits.observe(list); // the angle from left to right depends on the window
  const eye = new MutationObserver(() => { if (!root.dataset.hand || held() === pad) return; pad = held(); if (now === 'controls') { lines(); hear(); } }); eye.observe(root, { attributes: true, attributeFilter: ['data-hand'] }); // the list follows what was touched last
  draw(); learn();
  open(node, { keys: [['page', 'Page'], ['change', 'Change'], ['back', 'Back']], back: () => (asking ? reset() : close(node)), closed: () => { gone = true; eye.disconnect(); fits.disconnect(); removeEventListener('resize', size); } });
  first(page); hear(); return node;
}
