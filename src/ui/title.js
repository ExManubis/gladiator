import './voices.js';
// The title, the nine places, the pause of the walk with its switches, how sure we are of all this, and the credits. Look: docs/UI.md, CSS block "title". No three.js here.
// api (from main.js): places [names], enter(i or nothing) into the walk, go(i) to a place, resume() the walk, title() back to the title, toggle(id), on(id).
import { $, el, button, open, clear, first, top, scene, shown, sound, prefs, game, calm, keys as legend } from './kit.js';
import { paintTitle } from './fresco.js';
import { PARTS, PART, GRADE_NAME } from '../spec.js';

// What one sees at each place, in the order of PLACES in main.js. Words and doubts: WORDS.md 2, corrected by the historian. Change nothing here without a source.
const SEEN = [
  'Masts above the four stone storeys supported the awning.',
  'A vaulted passage leads straight to the arena.',
  'Sand covers the wooden arena floor. Spectators surround you on all sides.',
  'The emperor’s exact seat is disputed.',
  'The outer corridor connects the street entrances.',
  'Marble and stucco line the route to the best seats.',
  'Citizens sat on stone benches with a view of both boxes.',
  'Roman seating rules assigned women to the upper rows.',
  'The middle corridor under the sand. How it looked in AD\u00a095 is a guess.',
];
const SWITCH = { // name, what it does; the names stand on the keys of the walk too (settings.js)
  evidence: ['Evidence overlay', null], awning: ['Awning', 'Show the fabric canopy that shaded spectators. Its rigging remains uncertain.'], games: ['Arena activity', 'Show gladiators and referees in the arena.'],
  crowd: ['Crowd', 'Show spectators in the stands.'], sound: ['Sound', 'Mute or unmute the game.'], fly: ['Fly', 'Fly through walls. Hold Space to rise.'],
}, ON = ['awning', 'sound', 'games', 'crowd'];
let busy = false; const settings = async () => { const from = top(); if (busy) return; busy = true; try { const m = await import('./settings.js'); if (top() === from) m.settingsScreen(); } catch (e) { console.error('Settings:', e); } finally { busy = false; } }; // not over something that came up meanwhile
const walk = (run) => { clear(); scene('walk'); run(); };
let wait = 0; const look = (...s) => { clearTimeout(wait); wait = setTimeout(() => scene(...s), 280); }; // the picture follows the choice, but not every step of a fast hand
const still = () => clearTimeout(wait);
// A screen of ours: the head at its fixed height, a list under it, and one line at the foot about the thing in hand.
const leaf = (kind, name, ...kids) => el('section', { className: `leaf ${kind}`, 'aria-label': name }, el('h2', { className: 'head', textContent: name }), kids);
const follow = (list, line, words) => list.addEventListener('focusin', (e) => { const w = words(e.target); line.replaceChildren(...(Array.isArray(w) ? w : [w ?? ''])); });

// main.js and the tools read and click these six at any time, so they are always in the page, unseen. The same for the list of places.
function keep(api) {
  let box = $('toggles'); if (!box) document.body.append(box = el('div', { id: 'toggles' })); box.hidden = true;
  for (const id in SWITCH) if (!$(id)) box.append(el('button', { id, type: 'button', textContent: SWITCH[id][0], 'aria-pressed': String(ON.includes(id)) }));
  $('places')?.remove(); box.append(el('div', { id: 'places' }, api.places.map((n, i) => button(n, () => walk(() => api.enter(i)), { data: { i } }))));
}

export function makeTitle(api) {
  const intro = $('intro'), item = (text, run, lookAt, props = {}) => button(text, run, { ...props, data: { look: lookAt } });
  const fight = item('Arena Fight', null, 'man', { id: 'fight', hidden: true }), enter = item('Explore the Colosseum', () => (goTo.hidden ? placesScreen(api, null, 'Explore the Colosseum') : walk(() => api.enter())), 'way', { id: 'enter' }), goTo = item('Choose a location', () => placesScreen(api), 'way'); // play.js shows #fight and listens to it. With a career or a school in the list the places move behind 'Explore the Colosseum', so that never more than six lines stand here
  const career = item('Career', () => game()?.career?.open?.(), 'man', { id: 'career', hidden: true }), school = item('Training', () => { const s = game()?.school; if (s?.open) s.open(); else s?.start?.(prefs().kind ?? 'murmillo'); }, 'eyes', { id: 'school', hidden: true }); // there as soon as somebody has put career or school on ctx
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Main menu' }, career, fight, school, enter, goTo, item('Settings', settings, 'eyes'), item('History & Sources', () => knowScreen(api), 'way'));
  intro.replaceChildren(el('h1', { className: 'huge', textContent: 'Gladiatores' }), el('p', { className: 'line', textContent: 'Rome, about AD 95' }), list); keep(api);
  paintTitle(intro, list);
  const mark = () => { const c = game(), there = (b, on) => { if (b.hidden === !!on) b.hidden = !on; }; there(career, c?.career?.open); there(school, c?.school?.open ?? c?.school?.start); const many = !career.hidden || !school.hidden; there(goTo, !many); list.classList.toggle('many', many); const best = [career, fight, enter].find((b) => !b.hidden); for (const b of [career, fight, enter]) { b.classList.toggle('main', b === best); if (b === best) b.dataset.first = ''; else delete b.dataset.first; } }; // the first command is the large one
  list.addEventListener('focusin', (e) => { if (top() === intro && e.target.dataset.look) look('title', { look: e.target.dataset.look }); });
  // main.js and play.js show and hide the title and the fight: whenever it appears, the first choice has the mark and the camera comes back.
  let up = false, moved = false; intro.addEventListener('keydown', () => (moved = true)); intro.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) moved = true; });
  const see = () => {
    const now = top() === intro; if (!now) { if (up) still(); up = false; return; }
    if (!up) { up = true; moved = false; mark(); if (!intro.contains(document.activeElement)) first(intro); scene('title', { look: document.activeElement?.dataset?.look ?? 'man' }); }
  };
  new MutationObserver(see).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { mark(); if (up && !moved) first(intro); }).observe(fight, { attributes: true, attributeFilter: ['hidden'] }); mark(); see(); setTimeout(() => import('./settings.js').catch(() => {}), 3000); // fetched ahead, so that the first press opens it at once
}

// The nine places, from the title and from the pause of the walk. The digits beside them go there at once. on: Start on the gamepad, when one comes from the walk
export function placesScreen(api, on, name = 'Choose a location') {
  const line = el('p', { className: 'line', role: 'status' }), to = (i) => { still(); walk(() => api.enter(i)); };
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Places' }, api.places.map((n, i) => { const b = button('', () => to(i), { data: { i } }); b.append(el('span', { className: 'no', textContent: i + 1 }), n); return b; }));
  const node = leaf('places', name, list, line); follow(list, line, (b) => SEEN[+b.dataset.i]); list.addEventListener('focusin', (e) => look('place', { i: +e.target.dataset.i }));
  node.addEventListener('ui-digit', (e) => { if (e.detail >= 1 && e.detail <= api.places.length) { sound('pick'); to(e.detail - 1); } });
  return open(node, { start: on, scene: on ? ['pause', {}] : ['title', { look: 'way' }], keys: [['take', 'Explore'], ['back', 'Back']], closed: still });
}

// The words at the start of the walk, for main.js. held: the pointer is caught, so the mouse alone turns the head.
export const walkHint = (held) => [['W A S D', 'Walk'], [held ? 'Mouse' : 'Hold and drag', 'Look'], ['Shift', 'Run'], ['E', 'Evidence overlay'], ['Esc', 'Menu']].map(([k, w]) => el('span', {}, el('b', { textContent: k }), ` ${w}`));

// The pause of the walk. The picture is what he was looking at, still alive.
export function walkMenu(api) {
  const old = document.querySelector('.screen.walk'); if (old) return old;
  const on = () => walk(api.resume), leave = () => { clear(); api.title(); };
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Paused' }, button('Resume', on, { className: 'main', data: { first: '' } }), button('Choose a location', () => placesScreen(api, on)), button('The building', () => buildingScreen(api, on)), button('Settings', settings), button('Main menu', leave));
  const node = el('section', { className: 'leaf walk', 'aria-label': 'Paused' }, el('h2', { className: 'huge', textContent: 'Paused' }), list);
  sound('open'); return open(node, { back: on, start: on, scene: ['pause', {}], keys: [['take', 'Choose'], ['back', 'Resume']] });
}

// What one sees and hears in the building. Every switch acts at once on the picture beside it.
function buildingScreen(api, on) {
  const line = el('p', { className: 'line' }), rows = [], grades = () => ['Colours show how much evidence supports each detail. ', ...Object.keys(GRADE_NAME).flatMap((g, i) => [i ? ', ' : '', el('span', { data: { grade: g }, textContent: i ? GRADE_NAME[g].toLowerCase() : GRADE_NAME[g] })]), '.'];
  const draw = () => { for (const b of rows) { const v = !!api.on(b.dataset.id); b.setAttribute('aria-checked', v); b.lastChild.textContent = v ? 'On' : 'Off'; } }, flip = (id) => { api.toggle(id); draw(); };
  for (const id in SWITCH) { const b = button('', () => flip(id), { role: 'switch', 'aria-label': SWITCH[id][0], data: { id } }); b.append(el('span', { textContent: SWITCH[id][0] }), el('i', { 'aria-hidden': 'true' })); rows.push(b); }
  const list = el('nav', { className: 'menu-list', 'aria-label': 'What you see and hear' }, rows, button('History & Sources', () => knowScreen(api, on), { className: 'apart' })), node = leaf('building', 'The building', list, line);
  follow(list, line, (b) => (b.dataset.id === 'evidence' ? grades() : b.dataset.id ? SWITCH[b.dataset.id][1] : 'How we used historical evidence to build the game.'));
  node.addEventListener('ui-any', (e) => { const id = document.activeElement?.dataset?.id; if (id && (e.detail === 'left' || e.detail === 'right')) { e.preventDefault(); sound('move'); flip(id); } }); // left and right switch too, as in the settings
  draw(); const eye = new MutationObserver(draw); if ($('toggles')) eye.observe($('toggles'), { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] }); // M switches the sound here too
  return open(node, { start: on, scene: ['pause', {}], keys: [['take', 'Switch'], ['back', 'Back']], closed: () => eye.disconnect() });
}

// ---- how sure we are. The words and every doubt in them: WORDS.md 12, corrected by the historian. Change nothing here without a source.
const MEANS = { // what the grade means, an example from the fights, three parts of the building
  A: ['Ancient evidence survives in an object, image or text.', 'Gladiators raised a finger to surrender. The letters V, M and P recorded bout results.', ['numeral', 'bracket', 'senStair']],
  R: ['Inferred from surviving evidence.', 'Estimates include the weight of a gladiator’s equipment and a death rate of roughly one in five bouts.', ['winch', 'woman', 'stucco']],
  D: ['Scholars disagree. We identify the interpretation used in the game.', 'The direction of the thumb gesture is disputed, so the game omits it.', ['arenaWall', 'primum', 'boxN']],
  S: ['We created these details for the game.', 'We designed the fighters’ faces and set their strength, speed and stamina.', ['lamp', 'court', 'scenery']],
};
const MORE = { // name: [the line in the list, the first words of the page, what follows]
  'Game assumptions': ['Details we invented for gameplay.', 'Ancient sources describe referees, appeals and mercy. Surviving equipment and images guided our designs. We made the following choices for the game.', [
    'We invented each opponent’s appearance and skill. The names come from Pompeii before AD\u00a079.',
    'We set the values for strength, injuries and stamina.',
    'Referees could stop fights. We wrote their dialogue.',
    'The emperor hosts and attends each event in the game. Historically, emperors missed some events.',
    'We chose an open hand to signal mercy. The emperor’s exact gesture is unknown.',
    'The game lets the winner refuse an execution. We found no ancient account of this choice.',
    'We show armed gladiators waiting below the arena. Their actual waiting area is unknown.',
    'We enlarged the small result letters V, M and P found on Roman walls and painted them red.',
    'We chose when referees issue warnings and allow rest breaks.',
    'We designed the shield colours and emblems.',
    'The characters speak Latin. We wrote the dialogue and use reconstructed pronunciation.',
    'Roman gladiators trained with posts and wooden weapons. We invented the lessons and the trainer’s words.',
    'Mosaics show trumpets, horns and organs at the games. We composed the music.']],
  'Omissions': ['Familiar scenes we left out.', 'Paintings and films have shaped many popular ideas about gladiators.', [
    'Ancient accounts leave the direction of the thumb gesture unclear.',
    'We found no evidence that gladiators gave the famous salute before a bout.',
    'Most defeated gladiators survived.',
    'The game omits morning animal shows and midday executions.']],
  'Open questions': ['Gaps in the historical record.', 'We found no clear answers to these questions.', [
    'How long did a bout last?', 'What were the exact rules of a bout?', 'How did workers rig the awning?', 'What lay beneath the arena in AD\u00a095.', 'How did officials judge the crowd’s wishes?']],
  Sources: ['Books, walls, tombs, and the building itself.', 'We used translations and published summaries. No historian has reviewed the game.', [
    'Martial, Book of Spectacles. Poems on games in this building, usually dated to AD\u00a080. Some scholars say a few years later.',
    'Suetonius, Life of Domitian. Written a generation later.',
    'Painted notices, lists and scratched drawings from Pompeii, before AD\u00a079.',
    'A tomb with fighting scenes, and a painting of a beaten man bleeding, both from Pompeii.',
    'Helmets, greaves and shoulder guards found in the barracks at Pompeii.',
    'The building itself, after the surveys of Trevisan, Beste and Rea, and the plan and section of 1877 and 1888.',
    'We used studies by Ville, Carter, Futrell and Junkelmann. We read about Ville and Junkelmann through other authors.']],
  Credits: ['Credits and licences', 'These contributors provided tools and assets used in the game.', null],
};
const CREDITS = [['Movement', '100STYLE by Mason, Starke and Komura. ACCAD at The Ohio State University. Carnegie Mellon University.'], ['Bodies', 'Digital Reality Lab, MakeHuman, Meta.'], ['Stone, sand, sky', 'Poly Haven.'], ['Sound', 'Recordists of Freesound. Versilian Studios.'], ['Letters', 'Ysabeau by Christian Thalmann.'], ['Programs', 'three.js. three-mesh-bvh by Garrett Johnson.']];
const TERMS = [['CREDITS.md'], ['vendor/three.LICENSE', 'three.js'], ['vendor/three-mesh-bvh.LICENSE', 'three-mesh-bvh'], ['vendor/Ysabeau-LICENSE.txt', 'Ysabeau'], ['vendor/Cinzel-LICENSE.txt', 'Cinzel'], ['vendor/Marcellus-LICENSE.txt', 'Marcellus'], ['vendor/Forum-LICENSE.txt', 'Forum'], ['vendor/Barlow-LICENSE.txt', 'Barlow Condensed']]; // tools/pack.js puts them into credits.txt
const COUNT = Object.fromEntries(Object.keys(MEANS).map((g) => [g, PARTS.filter((p) => p[1] === g).length]));
// One line as long as all the parts of the building together, in the four colours: how much of it is known, and how well. lit(g): only this one shines.
function share() { const l = Object.keys(MEANS).map((g) => { const i = el('i', { data: { grade: g } }); i.style.flexGrow = COUNT[g]; return i; }), e = el('div', { className: 'share', 'aria-hidden': 'true' }, l); e.lit = (g) => { for (const i of l) i.classList.toggle('dim', !!g && i.dataset.grade !== g); }; return e; }
const lead = (t) => { const [, a, b] = t.match(/^(.+?\.) (.+)$/s) ?? [0, t, '']; return el('li', {}, el('b', { textContent: a }), b); }; // the first sentence is the thing, the rest is about it
const facts = (l) => el('dl', {}, l.map(([n, t]) => el('div', {}, el('dt', { textContent: n }), el('dd', { textContent: t }))));
// The full texts, read from the files themselves: a link could not open a new window where the game is shown.
async function terms(into) {
  const tidy = (t) => t.replace(/\s*\n\s*/g, ' ').replace(/`/g, '').trim(); into.textContent = 'Loading licences…';
  try {
    const { getFile } = await import('../assets.js'), all = await Promise.all(TERMS.map(async ([f]) => (await getFile(f)).text())), out = []; let list = null;
    const put = (bit) => { // one heading, one item or one paragraph
      if (!bit.trim() || /^[-=\s]+$/.test(bit)) return; const item = bit.match(/^\s*- ([\s\S]*)/); if (item) { if (!list) out.push(list = el('ul')); list.append(el('li', { textContent: tidy(item[1]) })); return; }
      list = null; const head = bit.match(/^#+ +(.*)\n?([\s\S]*)/); if (!head) { out.push(el('p', { textContent: tidy(bit) })); return; } if (head[1] !== 'Credits') out.push(el('h4', { textContent: tidy(head[1]) })); put(head[2]);
    };
    all.forEach((text, i) => { list = null; if (i) out.push(el('h4', { textContent: `Licence of ${TERMS[i][1]}` })); for (const part of text.replace(/\r/g, '').split(/\n\s*\n/)) for (const bit of i ? [part] : part.split(/\n(?=\s*- |#)/)) put(bit); });
    into.replaceChildren(...out);
  } catch (e) { console.error('Credits:', e); into.textContent = 'Couldn’t load the licences. Try again.'; }
}
function pageScreen(k, on) {
  const grade = MEANS[k], more = MORE[k], name = grade ? GRADE_NAME[k] : k, text = el('article', { tabIndex: 0, 'aria-label': name, data: { scroll: '' } });
  if (grade) { text.append(el('p', { className: 'line', textContent: grade[0] }), facts([['Combat', grade[1]], ...grade[2].map((p) => [PARTS[PART[p]][0], PARTS[PART[p]][2]])]), el('p', { className: 'small', textContent: `${COUNT[k]} of the ${PARTS.length} locations and objects in exploration mode have this rating.` })); }
  else { text.append(el('p', { className: 'line', textContent: more[1] })); if (more[2]) text.append(el('ul', {}, more[2].map(lead))); else { const full = el('div', { className: 'terms' }); text.append(facts(CREDITS), el('h3', { textContent: 'Full licence texts' }), full); terms(full); } }
  const band = grade ? share() : null, bar = el('div', { className: 'reach', 'aria-hidden': 'true' }), node = leaf('page-of', name, band, text, bar); if (grade) { node.dataset.grade = k; band.lit(k); }
  // Up and Down go through the kit, Page up, Page down, Home and End through the browser; Enter, Space and A turn a page, the right stick and the wheel move it freely, wherever the pointer is.
  const turn = (y, soft = true) => text.scrollBy({ top: y, behavior: soft && !calm() ? 'smooth' : 'auto' }), where = () => { const all = text.scrollHeight, h = text.clientHeight, on = all > h + 4; bar.classList.toggle('on', on); if (on) { bar.style.setProperty('--size', h / all); bar.style.setProperty('--at', text.scrollTop / all); } text.classList.toggle('more', text.scrollTop + h < all - 4); };
  text.addEventListener('scroll', where, { passive: true }); node.addEventListener('ui-any', (e) => { if (e.detail === 'take') { e.preventDefault(); turn(text.clientHeight * 0.85); } });
  node.addEventListener('wheel', (e) => { if (!text.contains(e.target)) turn(e.deltaY * (e.deltaMode ? 34 : 1), false); }, { passive: true }); node.addEventListener('click', () => text.focus({ preventScroll: true })); // a click beside the text keeps the keys on it
  let then = 0; const stick = (t) => { if (!node.isConnected) return; requestAnimationFrame(stick); const dt = Math.min(0.05, (t - then) / 1000); then = t; let y = 0; try { y = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected)?.axes[3] ?? 0; } catch { /* not allowed in this frame */ } if (Math.abs(y) > 0.15) turn(y * text.clientHeight * 1.6 * dt, false); };
  const s = shown.scene === 'pause' ? ['pause', {}] : ['title', { look: 'way' }], keys = [['back', 'Back']]; open(node, { start: on, scene: s, keys, closed: () => size.disconnect() }); requestAnimationFrame(stick); const size = new ResizeObserver(where); size.observe(text); for (const c of text.children) size.observe(c); if (text.scrollHeight > text.clientHeight + 4) { keys.unshift(['Up Down', 'Scroll']); legend(); } return node;
}
export function knowScreen(api, on) {
  const line = el('p', { className: 'line', role: 'status' }), band = share(), item = (k, name) => { const b = button(name, () => pageScreen(k, on), { data: MEANS[k] ? { k, grade: k } : { k } }); if (MEANS[k]) b.append(el('span', { className: 'count', textContent: COUNT[k], 'aria-label': `, ${COUNT[k]} parts` })); return b; };
  const list = el('nav', { className: 'menu-list', 'aria-label': 'History & Sources' }, Object.keys(MEANS).map((g) => item(g, GRADE_NAME[g])), Object.keys(MORE).map((k, i) => { const b = item(k, k); if (!i) b.classList.add('apart'); return b; })), node = leaf('know', 'History & Sources', band, list, line);
  follow(list, line, ({ dataset: { k } }) => { band.lit(MEANS[k] && k); return (MEANS[k] ?? MORE[k])[0]; });
  const had = api.on('evidence'); if (!had) api.toggle('evidence'); // the picture answers: while one reads this, the building wears the four colours
  return open(node, { start: on, scene: shown.scene === 'pause' ? ['pause', {}] : ['title', { look: 'way' }], keys: [['take', 'Read'], ['back', 'Back']], closed: () => { if (!had && api.on('evidence')) api.toggle('evidence'); } }); // from the walk the player keeps his view
}
