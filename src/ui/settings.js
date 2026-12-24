// Settings and controls: the head, one row of pages, the rows, one line of help. All of them keep their place on every page; the picture at the left answers to the row in hand (src/ui/stage.js).
// Every change is at work at once (setPref). Only one thing carries the mark: a stroke before the row in hand, or one under the open page while the hand is on the pages.
import { SETTINGS, el, open, close, prefs, setPref, slider, choice, button, sound, shown, scene, first, game } from './kit.js';
import { signPicture, WAY } from '../fight/sign.js';

export const lesson = { list: null }; // CONTROLS of src/fight/controls.js, the only list of what the hands do in a bout. The bench puts its copy here
const learn = async () => { try { lesson.list ??= (await import('../fight/controls.js')).CONTROLS; } catch { lesson.list ??= []; } return lesson.list; };

// ---- the pages. A row: key of SETTINGS, name, line that explains it, and how it is set
const wide = (v) => Math.round((Math.atan(Math.tan((v * Math.PI) / 360) * (innerWidth / innerHeight)) * 360) / Math.PI); // the vertical angle as the horizontal one of this window
const part = (v) => (v ? String(Math.round(v * 100)) : 'Off'), level = { min: 0, max: 1, step: 0.05, show: part }, ON = [[false, 'Off'], [true, 'On']];
const PAGES = {
  sight: ['Sight', [
    ['fov', 'Field of view', 'In degrees, from the left edge to the right. Wider shows more of the sand, narrower brings him closer.', { min: 65, max: 100, show: (v) => `${wide(v)}°` }],
    ['mouse', 'Mouse speed', 'Higher turns your head further for the same movement. It counts for the right stick too.', { min: 0.25, max: 2.5, step: 0.05, show: (v) => v.toFixed(2) }],
    ['invert', 'Look up and down', { false: 'Push the mouse away to look up.', true: 'Push the mouse away to look down.' }, [[false, 'Normal'], [true, 'Reversed']]],
    ['assist', 'Keep your opponent in view', 'Your head follows him a little when he steps round you.', ON],
    ['helmet', 'Helmet rim', 'How much of your helmet you see. A real one may have shown you less. The retiarius wears none.', level],
  ]],
  bout: ['Bout', [
    ['blood', 'Blood', { full: 'On the men, the weapons and the sand.', less: 'Keeps the wounds small.', off: 'Shows none.' }, [['full', 'Full'], ['less', 'Less'], ['off', 'Off']]],
    ['meters', 'Player bars', 'Your health and stamina. Full also shows significant wounds.', [['full','Full'],['minimal','Minimal'],['off','Off']]],
    ['signs', 'Breath and wounds', 'The edge of the view darkens when you are out of breath and reddens with wounds.', ON],
    ['words', 'Words for every blow', 'A short line for what each blow did.', ON],
    ['cutBy', 'Combat controls', { directional: 'Choose a guard. Hold left until the gold sight appears, aim and release. Tab toggles target lock.', buttons: 'Left button to slash, R to hack. Shift reverses either. Aim freely.', mouse: 'The blade goes the way your mouse goes as you press.', step: 'The blade goes the way you step as you press.' }, [['directional', 'Directional'], ['buttons', 'Buttons'], ['mouse', 'Mouse'], ['step', 'Steps']]],
  ]],
  sound: ['Sound', [
    ['volume', 'Everything', 'All sound together, the menus too.', level], ['crowd', 'The crowd', 'The people in the seats.', level], ['fight', 'The fight', 'Iron, wood, feet and breath.', level],
    ['music', 'Music', 'Trumpet, horn and organ. Mosaics show them beside the fights. The tunes are ours.', level], ['ambience', 'The building', 'Wind, ropes, birds and distant voices.', level],
    ['voice', 'Voices', 'What the men say aloud, where a line is spoken.', level],
    ['subtitles', 'Subtitles', { both: 'Spoken words in English, the Latin small below.', en: 'Spoken words in English only.', off: 'Spoken words are not written out.' }, [['both', 'Both'], ['en', 'English'], ['off', 'Off']]],
  ]],
  picture: ['Picture', [
    ['quality', 'Quality', { auto: 'Looks for a steady picture on this machine.', high: 'Everything, whatever it costs. For a strong machine.', medium: 'Fewer pixels and softer shadows.', low: 'Half the pixels. For a machine that struggles.' }, [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]],
    ['cap', 'Limit to 60 pictures a second', { true: 'Calm and even. The machine stays cooler and quieter.', false: 'As many as the screen can show. The machine works harder.' }, ON],
    ['text', 'Size of words', 'Every word on the screen, also in the bout.', [[1, 'Normal'], [1.15, 'Larger'], [1.3, 'Largest']]],
    ['calm', 'Less movement', 'Steadies the camera in combat, removes sparks and keeps the menus still.', ON],
  ]],
  controls: ['Controls', null],
};
const ORDER = Object.keys(PAGES);

// ---- controls. One blow at a time, large; below it all of them as words. With the hand on the men the five that win a bout stand together.
// Keys and sentences come from CONTROLS alone; an action that is not in GROUPS stands under Move
const MEN = [['murmillo', 'Murmillo'], ['thraex', 'Thraex'], ['secutor', 'Secutor'], ['retiarius', 'Retiarius'], ['walk', 'The walk']];
const GROUPS = [['Strike', ['cut', 'gather', 'thrust', 'behind', 'feint', 'hook', 'net']], ['Guard', ['cover', 'ward', 'shove']], ['Move', null]]; // null: everything else
const SHORT = { gather: 'Heavy blow', behind: 'From cover', net: 'Net', hook: 'Hook', look: 'Aim', ward: 'Ward off' }, FIRST = ['cut', 'gather', 'thrust', 'cover', 'ward', 'shove', 'net'], WALKS = ['Walk', 'Look', 'Run', 'The nine places'];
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
const says = (c, pad, man) => prefs().cutBy==='directional' && c.action==='cut' ? (pad ? 'Tilt to select a guard. Hold RT, centre the stick, then aim and release.' : 'Move toward your starting side. Hold left until the gold sight appears, aim with the mouse, then release.') : prefs().cutBy==='directional' && c.action==='look' ? (pad ? 'Click the right stick to toggle target lock.' : 'Tab toggles target lock. Up and down arrows adjust aim height while locked.') : c.action === 'thrust' && man === 'retiarius' ? 'Straight to the place you look at. Look low to go under his shield.' : c.action === 'thrust' && man === 'secutor' ? 'Straight to the place you look at. High for his head, low for his legs.' : c.action === 'feint' && man === 'retiarius' ? 'Ward off while your arm is back. He guards against a blow that never comes.' : c.action === 'cut' && prefs().cutBy === 'buttons' && man === 'retiarius' ? (pad ? 'RT slashes, LB + RT reverses. B hacks down with the shaft.' : 'Left button or J slashes. Shift reverses the slash. R or middle hacks down with the shaft.') : c.action === 'cut' && prefs().cutBy === 'buttons' ? (pad ? 'RT slashes, B hacks. Hold LB to reverse either.' : 'Left button or J slashes, R or middle hacks. Hold Shift to reverse either. H cuts from the left, T rises with a sword.') : c.action === 'cut' && prefs().cutBy === 'step' ? 'Step as you press: the blade goes the way you step.' : pad ? c.text.replace(/\b(the|your) mouse\b/gi, 'the right stick') : c.text;
const also = (l) => (l.length ? `Also ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]}.` : '');

const NS = 'http://www.w3.org/2000/svg', art = (...kids) => { const s = document.createElementNS(NS, 'svg'); for (const [k, v] of [['class', 'sign-art'], ['viewBox', '-100 -100 200 200'], ['aria-hidden', 'true'], ['fill', '#f3ecdf']]) s.setAttribute(k, v); for (const [d, turn, line] of [...kids, ['M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0']]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (turn) p.setAttribute('transform', turn); if (line) for (const [k, v] of [['fill', 'none'], ['stroke', '#f3ecdf'], ['stroke-width', line], ['stroke-linecap', 'round']]) p.setAttribute(k, v); s.append(p); } return s; };
const ARCS = 'M-48 -44Q-72 0 -48 44M48 -44Q72 0 48 44', path = (l, c) => signPicture(l, c).querySelector('.blade').getAttribute('d'), WEIGHTS = Array.from({ length: 12 }, (_, i) => `M${(62 * Math.cos((i * Math.PI) / 6) - 5).toFixed(1)} ${(62 * Math.sin((i * Math.PI) / 6)).toFixed(1)}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`).join(''); // the two arcs stand at the aim when he is covered
const ALONE = { cover: () => art([ARCS, '', 7]), ward: () => art(['M-62 36L62 -36', '', 7]), shove: () => art(['M-66 44Q0 -8 66 44', '', 7], [WAY, 'rotate(90)']), net: () => art([WEIGHTS]), behind: () => art([ARCS, '', 7], [path('thrust', 0.3), 'scale(.62)']), feint: () => art([path('cutR', 0.6)]) };
const FAMILY = { ...ALONE, cut: () => art([WAY], [WAY, 'scale(-1 1)'], [WAY, 'rotate(-90)'], [WAY, 'rotate(90)']), gather: () => signPicture('cutR', 1), thrust: (man) => (man === 'retiarius' ? signPicture('low', 0.5) : art([path('over', 0.5)], [path('low', 0.5)])) }; // one drawing each, for the five together
function marks(action, pad, man) { // the signs that stand at the aim in the bout
  if (ALONE[action]) return [ALONE[action]()];
  const by = prefs().cutBy;
  const labels = by === 'directional' ? ['Right','Left','Up','Down'] : by === 'buttons' ? (pad ? ['RT', 'LB + RT', 'B', 'LB + B'] : ['J', 'H', 'R', 'T'])
    : by === 'step' ? (pad ? ['Left', 'Right', 'Forward', 'Back'] : ['A', 'D', 'W', 'S'])
    : ['Left', 'Right', 'Down', 'Up'];
  const l = action === 'cut' ? ['cutR', 'cutL', 'cutD', 'cutU'].slice(0, man === 'retiarius' ? 3 : 4).map((k, i) => [k, labels[i], 0.5]) : action === 'gather' ? [['cutR', 'Quick', 0], ['cutR', 'Held', 0.5], ['cutR', 'Full', 1]] : action === 'thrust' ? [['over', 'Look high'], ['thrust', 'Middle'], ['low', 'Look low']].slice(man === 'retiarius' ? 1 : 0) : [];
  return l.map(([k, t, c]) => el('span', {}, signPicture(k, c), t));
}

// ---- sound: a short piece of what the slider moves, at its new level, as loud as it comes in the bout. It goes past places and echoes like the sounds of the menus (mixer.plain, docs/SOUND.md), because the ear is under the arena here
const TASTE = { volume: ['fx', 'shield', 1.2], fight: ['fx', 'shield', 1.2], crowd: ['cheer1', 0.5, 0.6, 2.2], music: ['tuba1', 0, 1, 2.6], ambience: ['wind', 4, 0.6, 2.2] }; let playing = null, soon = 0; // file, name in the index or second where it starts, strength, seconds
const stopTaste = () => { clearTimeout(soon); playing?.(); playing = null; };
function taste(key) {
  stopTaste(); soon = setTimeout(() => { try {
    if (key === 'voice') { if (prefs().voice) playing = game()?.voice?.samples?.play('referee'); return; }
    const m = game()?.sound?.mixer, [file, from, loud, long] = TASTE[key], b = m?.buf?.[file], ac = m?.ac; if (!b || ac.state !== 'running') return; const [at, dur] = file === 'fx' ? m.index.fx[from][0] : [from, long], t = ac.currentTime + (key === 'volume' ? 0.15 : 0) /* the mixer glides to a new whole level */, off = m.shift[file] ?? 0;
    playing?.(); const s = ac.createBufferSource(), v = ac.createGain(), full = loud * (key === 'volume' ? 1 : prefs()[key]); s.buffer = b; s.connect(v); v.connect(m.plain); v.gain.setValueAtTime(file === 'fx' ? full : 0, t); if (file !== 'fx') { v.gain.linearRampToValueAtTime(full, t + 0.12); v.gain.setValueAtTime(full, t + dur - 0.7); v.gain.linearRampToValueAtTime(0, t + dur); } s.start(t, at + off, dur + 0.02); s.onended = () => v.disconnect();
    playing = () => { playing = null; const n = ac.currentTime; v.gain.cancelScheduledValues(n); v.gain.setTargetAtTime(0, n, 0.03); try { s.stop(n + 0.15); } catch { /* it has ended */ } };
  } catch { /* silence is no fault */ } }, 90);
}
function voices() {
  stopTaste();
  const samples = game()?.voice?.samples, list = el('nav', { className: 'menu-list', 'aria-label': 'Speakers' });
  const latin = el('p', { lang: 'la' }), meaning = el('p', { className: 'small' });
  const status = el('div', { className: 'reading', role: 'status', 'aria-atomic': 'true' }, latin, meaning);
  const range = el('small', { 'aria-hidden': 'true' });
  const node = el('section', { className: 'settings cast', 'aria-label': 'Voices' },
    el('h1', { className: 'head', textContent: 'Voices' }, range), list, status);
  // On a phone the scrollbar vanishes. Keep the rest of the cast discoverable.
  function visible() {
    const row = list.firstElementChild?.offsetHeight;
    if (!row || list.scrollHeight <= list.clientHeight + 1) { range.textContent = ''; return; }
    const start = Math.round(list.scrollTop / row) * 2;
    const total = list.childElementCount, end = Math.min(total, start + Math.round(list.clientHeight / row) * 2);
    range.textContent = `${start + 1}–${end} of ${total}`;
  }
  const resize = new ResizeObserver(visible);
  resize.observe(list);
  list.addEventListener('scroll', visible);
  function play(id, e) {
    stopTaste();
    for (const b of list.children) b.removeAttribute('aria-current');
    e.currentTarget.setAttribute('aria-current', 'true');
    latin.textContent = '';
    if (!prefs().voice || !prefs().volume || game()?.sound?.mixer?.muted) {
      meaning.textContent = 'Sound is off. Check the volume and the Voices setting.'; return;
    }
    meaning.textContent = 'Loading…';
    playing = samples.play(id, (line) => {
      latin.textContent = line?.la ?? '';
      meaning.textContent = line?.en ?? 'This voice is unavailable.';
    });
  }
  meaning.textContent = 'Loading…';
  open(node, { keys: [['take', 'Listen'], ['back', 'Back']], closed: () => { resize.disconnect(); stopTaste(); } });
  samples.cast().then((actors) => {
    if (!node.isConnected) return;
    meaning.textContent = actors.length ? 'Choose a speaker. Choose again to hear another take where available.' : 'No recordings are available.';
    list.replaceChildren(...actors.map(({ id, name }) => button(name, (e) => play(id, e), { data: { actor: id } })));
    first(list);
    visible();
  });
}
// What "Automatic" holds at this moment: the step of src/quality.js
const chose = () => { const l = game()?.quality?.level; return prefs().quality === 'auto' && l >= 0 ? ` Now: ${['high', 'a little below high', 'medium', 'a little above low', 'low'][l]}.` : ''; };

export function settingsScreen(tab = 'sight') {
  const there = document.querySelector('#shell .settings'); if (there) return there; // two quick presses open it once
  let now = PAGES[tab] ? tab : 'sight', man = MEN.some(([k]) => k === prefs().kind) ? prefs().kind : 'murmillo', gone = false, looks = ''; if (shown.scene === 'walk') man = 'walk';
  const root = document.documentElement, over = shown.scene, held = () => root.dataset.hand === 'pad'; let pad = held();
  const tabs = el('nav', { className: 'tabs' }), page = el('div', { className: 'page' }), foot = el('div', { className: 'reset' }), drawn = el('div', { className: 'marks' }), named = el('b', { className: 'key' }), text = el('p', { role: 'status' }), about = el('div', { className: 'about' }, drawn, named, text);
  const node = el('section', { className: `settings${prefs().text > 1.2 ? ' large' : ''}`, 'aria-label': 'Settings' }, el('h1', { className: 'head', textContent: 'Settings' }), tabs, page, about, foot);

  const tell = (t) => { if (text.textContent !== t) text.textContent = t; };
  let card = '', all = new Map(); // all: what can be done, by its name in CONTROLS
  function teach(id = null) { // one blow, or the five
    const c = all.get(id), k = [id, man, pad, prefs().cutBy, all.size].join(' '); if (k === card) return; card = k; about.classList.toggle('five', !c); named.hidden = !c; if (c) { const l = marks(id, pad, man); drawn.replaceChildren(...l); about.classList.toggle('bare', !l.length); named.textContent = c.key; text.replaceChildren(c.about, ...(c.also ? [' ', el('span', { textContent: c.also })] : [])); return; }
    about.classList.remove('bare'); drawn.replaceChildren(...(man === 'walk' ? WALKS : FIRST).filter((n) => all.has(n)).map((n) => { const q = all.get(n); return el('span', { on: { click: () => pick(n) } }, man === 'walk' ? el('strong', { textContent: q.key }) : FAMILY[n](man), el('em', { textContent: q.title }), man === 'walk' ? null : el('small', { textContent: q.key })); }));
    tell(man === 'walk' ? 'The walk through the building needs keys, and a mouse to look.' : prefs().cutBy==='directional' ? (pad ? 'Right stick guard · RT cut · RB thrust · LT block · RS lock' : 'Mouse guard · Left cut · Middle thrust · Right block · Tab lock · Shift sprint') : prefs().cutBy === 'buttons' ? (pad ? 'RT slash · B hack · LB reverse · RB thrust' : 'Left slash · R hack · Shift reverse · E thrust · Space step · F shove or net') : `A cut goes the way ${prefs().cutBy === 'step' ? 'you step' : pad ? 'the right stick goes' : 'your mouse goes'}. ${{ retiarius: 'Look low to thrust under his shield.', secutor: 'Look high to thrust at his head, low at his legs.' }[man] ?? 'Look high to thrust over his shield, low to thrust under it.'}`);
  }
  function look(row = null) { // the picture: the men on the page of the controls, else what the row in hand changes
    const s = now === 'controls' && man !== 'walk' ? ['choose', { man }] : ['settings', { row, over }], k = JSON.stringify(s); if (k !== looks) { looks = k; scene(...s); }
  }
  function hear(e = document.activeElement) {
    const r = e?.closest?.('[data-about]'), own = r && node.contains(r); look((page.contains(r) && r?.dataset.key) || null); if (now === 'controls') return teach(list.contains(e) ? list.querySelector('.row:focus-within input:checked')?.value : null);
    if (own) tell(r.dataset.about + (r.dataset.key === 'quality' ? chose() : '')); else if (tabs.contains(e)) tell('');
  }
  function line([k, name, words, how]) {
    const say = () => (typeof words === 'string' ? words : words[prefs()[k]]), on = (v) => { setPref(k, v); r.dataset.about = say(); hear(); if (TASTE[k] || k === 'voice') taste(k); if (k === 'text') node.classList.toggle('large', v > 1.2); }, value = prefs()[k], r = Array.isArray(how) ? choice(name, how, value, { about: say(), on }) : slider(name, { ...how, value, about: say(), on });
    r.dataset.key = k; return r;
  }

  // everything on this page as it was when the game was new; asked first, at the same place
  let asking = false;
  function reset(ask = false, focus = true) {
    asking = ask; const rows = PAGES[now][1]; foot.hidden = !rows; if (!rows) return; foot.dataset.about = ask ? `Set everything under ${PAGES[now][0]} back to how it was when the game was new?` : 'Everything on this page as it was when the game was new.';
    const hearVoices = now === 'sound' && game()?.voice?.samples;
    foot.replaceChildren(...(ask ? [button('Keep it', () => reset()), button('Reset', () => { stopTaste(); for (const [k] of rows) setPref(k, SETTINGS[k]); page.replaceChildren(...rows.map(line)); reset(); })] : [button('Reset this page', () => reset(true))]));
    if (hearVoices && !ask) foot.prepend(button('Hear the voices', voices, { data: { about: 'Listen to each speaker in Latin, with an English translation.' } }));
    foot.classList.toggle('words', ask || !!hearVoices); if (focus) { foot.firstChild.focus({ preventScroll: true }); hear(); }
  }
  foot.addEventListener('focusout', (e) => { if (asking && e.relatedTarget && !foot.contains(e.relatedTarget)) reset(false, false); });

  const list = el('div', { className: 'hands' }), last = {}; // last: the word in hand of every line
  const pick = (id) => { const i = [...list.querySelectorAll('input')].find((e) => e.value === id); if (!i) return; if (!i.checked) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); } i.focus({ preventScroll: true }); hear(); };
  function lines() { // the words for one man, or for the walk
    const was = list.contains(document.activeElement) ? document.activeElement.value : null, P = pad && man !== 'walk'; let L;
    if (man === 'walk') L = WALK.map(([g, l]) => [g, l.map(([key, title, about]) => ({ id: title, title, key, about }))]);
    else { const mine = (lesson.list ?? []).map(c => {
      if (prefs().cutBy==='directional' && c.action==='thrust') return {...c,keys:['Middle',...c.keys]};
      if (!['buttons','directional'].includes(prefs().cutBy)) return c;
      return {...c, keys: c.keys.filter(k => !['Middle','ShiftLeft','ShiftRight'].includes(k))};
    }).filter((c) => !c.men || c.men.includes(man)), named = GROUPS.flatMap((g) => g[1] ?? []); L = GROUPS.map(([g, a]) => [g, (a ? a.map((n) => mine.find((c) => c.action === n)).filter(Boolean) : mine.filter((c) => !named.includes(c.action))).map((c) => { const [one, rest] = hands(c, P); return { id: c.action, title: SHORT[c.action] ?? c.title, key: one, about: says(c, P, man) || 'Stops the bout. Settings and controls are there too.', also: also(rest) }; })]).filter(([, l]) => l.length); }
    all = new Map(L.flatMap(([, l]) => l).map((c) => [c.id, c])); card = '';
    list.replaceChildren(...L.map(([g, l]) => { const r = choice(g, l.map((c) => [c.id, c.title]), l.some((c) => c.id === last[g]) ? last[g] : l[0].id, { on: (v) => { last[g] = v; hear(); } }); r.dataset.group = g; return r; }));
    if (!L.length) list.replaceChildren(el('p', { className: 'small', textContent: lesson.list ? 'The list of the controls could not be read.' : '' }));
    if (was) { if (all.has(was)) pick(was); else page.querySelector('.who input:checked')?.focus({ preventScroll: true }); } if (now === 'controls') hear();
  }
  function draw() {
    stopTaste();
    node.dataset.tab = now; const rows = PAGES[now][1]; reset(false, false); if (rows) { page.replaceChildren(...rows.map(line)); page.scrollTop = 0; return; }
    card = ''; const who = choice('Man', MEN, man, { on: (v) => { man = v; for (const g in last) delete last[g]; lines(); } }); who.classList.add('who'); page.replaceChildren(who, list); lines();
    if (!lesson.list) learn().then(() => { if (!gone && now === 'controls') lines(); });
  }
  // The pages are one choice: up from the first row leads to the open one, left and right turn the page, and nothing there moves
  const pages = choice('Pages', ORDER.map((k) => [k, PAGES[k][0]]), now, { on: (k) => turn(k) }).querySelector('.words'); pages.removeAttribute('aria-labelledby'); pages.setAttribute('aria-label', 'Pages'); tabs.append(pages);
  function turn(k) { if (k === now) return; now = k; named.hidden = true; drawn.replaceChildren(); about.classList.remove('five', 'bare'); pages.querySelector(`[value=${k}]`).checked = true; tell(''); draw(); page.classList.remove('new'); void page.offsetWidth; page.classList.add('new'); hear(); }

  node.addEventListener('ui-page', (e) => { e.preventDefault(); const k = ORDER[ORDER.indexOf(now) + e.detail], on = tabs.contains(document.activeElement); if (!k) return; turn(k); sound('move'); if (on) first(tabs); else first(page); });
  node.addEventListener('focusin', (e) => hear(e.target));
  list.addEventListener('pointermove', (e) => { const i = Math.abs(e.movementX) + Math.abs(e.movementY) > 1 && e.target.closest('label')?.querySelector('input'); if (i && (!i.checked || i !== document.activeElement)) pick(i.value); }, { passive: true }); // the pointer needs no click to read
  const size = () => page.querySelector('[data-key=fov] input')?.dispatchEvent(new Event('input')); addEventListener('resize', size); // the angle from left to right depends on the window
  const eye = new MutationObserver(() => { if (!root.dataset.hand || held() === pad) return; pad = held(); if (now === 'controls') lines(); }); eye.observe(root, { attributes: true, attributeFilter: ['data-hand'] }); // the list follows what was touched last
  const clock = setInterval(() => { if (now === 'picture') hear(); }, 1000); // what Automatic holds may change
  draw(); learn();
  open(node, { keys: [['page', 'Page'], ['change', 'Change'], ['back', 'Back']], back: () => (asking ? reset() : close(node)), closed: () => { gone = true; eye.disconnect(); clearInterval(clock); stopTaste(); removeEventListener('resize', size); } });
  first(page); hear(); return node;
}
