// The title, the nine places, the pause of the walk with its switches, how sure we are of all this, and the credits. Look: docs/UI.md, CSS block "title". No three.js here.
// api (from main.js): places [names], enter(i or nothing) into the walk, go(i) to a place, resume() the walk, title() back to the title, toggle(id), on(id).
import { $, el, button, open, clear, first, top, scene, shown, sound, prefs, game, keys as legend } from './kit.js';
import { stroke } from './craft.js';
import { PARTS, PART, GRADE_NAME } from '../spec.js';

// What one sees at each place, in the order of PLACES in main.js. Words and doubts: WORDS.md 2, corrected by the historian. Change nothing here without a source.
const SEEN = [
  'Four storeys of pale stone, and on top the masts for the awning.',
  'A vault on the long axis, and the sand at the end of it.',
  'Sand on a timber floor. The crowd looks down from every side.',
  'The nearest view of the sand. Where the emperor sat is disputed.',
  'The first ring behind the arches, open to the street.',
  'Marble and stucco, on the way to the best seats.',
  'Stone rows for citizens, white with togas. Both boxes are in sight.',
  'High above the arena. By an old rule the women sat up here.',
  'The middle corridor under the sand. How it looked in AD\u00a095 is a guess.',
];
const SWITCH = { // name, what it does; the names stand on the keys of the walk too (settings.js)
  evidence: ['Colours of evidence', null], awning: ['Awning', 'The cloth over the seats. How it was hung is not known.'], games: ['Games', 'The men who fight on the sand, and the referees.'],
  crowd: ['Crowd', 'The people in the seats.'], sound: ['Sound', 'Everything you hear.'], fly: ['Fly', 'Through the air and through walls. Space lifts you.'],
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

const TELL = { career: 'From the school to the wooden sword, or the grave.', fight: 'One bout. Your man, his opponent, the crowd.', school: 'Learn the weapons before they count.', enter: 'The whole building, on foot, as it stood.', 'go-place': 'Nine places, from the street to the cells under the sand.', 'go-settings': 'Sight, sound, controls, size of the words.', 'go-know': 'What is certain, what is disputed, what we made up.' };
export function makeTitle(api) {
  const intro = $('intro'), item = (text, run, lookAt, props = {}) => button(text, run, { ...props, data: { look: lookAt } });
  const fight = item('Fight in the arena', null, 'man', { id: 'fight', hidden: true }), enter = item('Walk the building', () => walk(() => api.enter()), 'man', { id: 'enter' }); // play.js shows #fight and listens to it
  const career = item('Career', () => game()?.career?.open?.(), 'man', { id: 'career', hidden: true }), school = item('The school', () => { const s = game()?.school; if (s?.open) s.open(); else s?.start?.(prefs().kind ?? 'murmillo'); }, 'man', { id: 'school', hidden: true }); // there as soon as somebody has put career or school on ctx
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Main menu' }, career, fight, school, enter, item('Go to a place', () => placesScreen(api), 'man', { id: 'go-place' }), item('Settings', settings, 'man', { id: 'go-settings' }), item('How we know', () => knowScreen(api), 'man', { id: 'go-know' }));
  const tell = el('p', { className: 'tell', role: 'status' }), band = el('div', { className: 'mark' }, stroke()); list.prepend(band);
  // the painted name stands in the picture itself (src/ui/late_set.js), behind the man; the word here is for those who do not see it, and for a picture without it
  intro.replaceChildren(el('h1', { className: 'huge', textContent: 'Colosseum' }), el('p', { className: 'line', textContent: 'Rome, about AD\u00a095' }), list, tell); keep(api);
  const under = (b) => { band.style.transform = `translateY(${b.offsetTop + (b.offsetHeight - band.offsetHeight) / 2}px)`; tell.textContent = TELL[b.id] ?? ''; }; list.addEventListener('focusin', (e) => { if (e.target.matches('button')) under(e.target); }); new ResizeObserver(() => { const b = document.activeElement; if (list.contains(b)) under(b); }).observe(list);
  const mark = () => { const c = game(), there = (b, on) => { if (b.hidden === !!on) b.hidden = !on; }; there(career, c?.career?.open); there(school, c?.school?.open ?? c?.school?.start); const best = [career, fight, enter].find((b) => !b.hidden); for (const b of [career, fight, enter]) { b.classList.toggle('main', b === best); if (b === best) b.dataset.first = ''; else delete b.dataset.first; } }; // the first command is the large one
  list.addEventListener('focusin', (e) => { if (top() === intro && e.target.dataset.look) look('title', { look: e.target.dataset.look }); });
  // main.js and play.js show and hide the title and the fight: whenever it appears, the first choice has the mark and the camera comes back.
  let up = false, moved = false; intro.addEventListener('keydown', () => (moved = true)); intro.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) moved = true; });
  const see = () => {
    const now = top() === intro; if (!now) { if (up) still(); up = false; return; }
    if (!up) { up = true; moved = false; mark(); if (!intro.contains(document.activeElement)) first(intro); scene('title', { look: document.activeElement?.dataset?.look ?? 'man' }); }
  };
  new MutationObserver(see).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { mark(); if (up && !moved) first(intro); }).observe(fight, { attributes: true, attributeFilter: ['hidden'] }); mark(); see();
}

// The nine places, from the title and from the pause of the walk. The digits beside them go there at once. on: Start on the gamepad, when one comes from the walk
export function placesScreen(api, on) {
  const line = el('p', { className: 'line', role: 'status' }), to = (i) => { still(); walk(() => api.enter(i)); };
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Places' }, api.places.map((n, i) => { const b = button('', () => to(i), { data: { i } }); b.append(el('span', { className: 'no', textContent: i + 1 }), n); return b; }));
  const node = leaf('places', 'Go to a place', list, line); follow(list, line, (b) => SEEN[+b.dataset.i]); list.addEventListener('focusin', (e) => look('place', { i: +e.target.dataset.i }));
  node.addEventListener('ui-digit', (e) => { if (e.detail >= 1 && e.detail <= api.places.length) { sound('pick'); to(e.detail - 1); } });
  return open(node, { start: on, scene: on ? ['pause', {}] : ['title', { look: 'way' }], keys: [['take', 'Go there'], ['back', 'Back']], closed: still });
}

// The pause of the walk. The picture is what he was looking at, still alive.
export function walkMenu(api) {
  const old = document.querySelector('.screen.walk'); if (old) return old;
  const on = () => walk(api.resume), leave = () => { clear(); api.title(); };
  const list = el('nav', { className: 'menu-list', 'aria-label': 'Paused' }, button('Go on', on, { className: 'main', data: { first: '' } }), button('Go to a place', () => placesScreen(api, on)), button('The building', () => buildingScreen(api, on)), button('Settings', settings), button('Leave to the title', leave));
  const node = el('section', { className: 'leaf walk', 'aria-label': 'Paused' }, el('h2', { className: 'huge', textContent: 'Paused' }), list);
  return open(node, { back: on, start: on, scene: ['pause', {}], keys: [['take', 'Choose'], ['back', 'Go on']] });
}

// What one sees and hears in the building. Every switch acts at once on the picture beside it.
function buildingScreen(api, on) {
  const line = el('p', { className: 'line' }), rows = [], grades = () => ['Paints every part in one of four colours. ', ...Object.keys(GRADE_NAME).flatMap((g, i) => [i ? ', ' : '', el('span', { data: { grade: g }, textContent: i ? GRADE_NAME[g].toLowerCase() : GRADE_NAME[g] })]), '.'];
  const draw = () => { for (const b of rows) { const v = !!api.on(b.dataset.id); b.setAttribute('aria-checked', v); b.lastChild.textContent = v ? 'On' : 'Off'; } }, flip = (id) => { api.toggle(id); draw(); };
  for (const id in SWITCH) { const b = button('', () => flip(id), { role: 'switch', 'aria-label': SWITCH[id][0], data: { id } }); b.append(el('span', { textContent: SWITCH[id][0] }), el('i', { 'aria-hidden': 'true' })); rows.push(b); }
  const list = el('nav', { className: 'menu-list', 'aria-label': 'What you see and hear' }, rows, button('How we know', () => knowScreen(api, on), { className: 'apart' })), node = leaf('building', 'The building', list, line);
  follow(list, line, (b) => (b.dataset.id === 'evidence' ? grades() : b.dataset.id ? SWITCH[b.dataset.id][1] : 'How sure we are of what you see, and what we made up.'));
  node.addEventListener('ui-any', (e) => { const id = document.activeElement?.dataset?.id; if (id && (e.detail === 'left' || e.detail === 'right')) { e.preventDefault(); sound('move'); flip(id); } }); // left and right switch too, as in the settings
  draw(); const eye = new MutationObserver(draw); if ($('toggles')) eye.observe($('toggles'), { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] }); // M switches the sound here too
  return open(node, { start: on, scene: ['pause', {}], keys: [['take', 'Switch'], ['back', 'Back']], closed: () => eye.disconnect() });
}

// ---- how sure we are. The words and every doubt in them: WORDS.md 12, corrected by the historian. Change nothing here without a source.
const MEANS = { // what the grade means, an example from the fights, three parts of the building
  A: ['Somebody of the time wrote it, painted it or built it, and we have the thing itself, a copy or a record of it.', 'The raised finger. The letters V, M and P.', ['numeral', 'bracket', 'senStair']],
  R: ['Worked out from what is left, by people who know the material.', 'The weight of a whole kit. About one bout in five ending in a death.', ['winch', 'woman', 'stucco']],
  D: ['The scholars do not agree. Where we show it, we follow one view and say whose it is.', 'Which way the thumb was turned. We leave it out.', ['arenaWall', 'primum', 'boxN']],
  S: ['Nobody knows, and we had to choose.', 'Every face. How strong a man is, how fast, how long he has breath.', ['lamp', 'court', 'scenery']],
};
const MORE = { // name: [the line in the list, the first words of the page, what follows]
  'What we made up': ['What no source gives us, and the game needs.', 'The referee, the appeal and the mercy are attested. The gear is rebuilt from finds and pictures. These things are ours.', [
    'Your opponent, his face and his skill. His name is borrowed from a wall at Pompeii, from before AD\u00a079.',
    'All numbers of strength, wounds and breath.',
    'What the referee says. That he existed and stopped fights is attested; his words are lost.',
    'That the emperor gives this show and sits in his box. He did not attend every show.',
    'The hand the emperor opens. We chose it because no text we know describes his sign.',
    'That a winner may refuse to strike. No text we know tells of it.',
    'That the men wait below the sand, armed. No text we know puts them there.',
    'The red brush. The letters V, M and P are real, but they stood small in lists on walls.',
    'Rests, warnings, and how soon the referee gives them.',
    'The colours and signs on the shields.',
    'The tunes. The instruments are on mosaics; not one note is known.',
    'That everybody here speaks English.']],
  'What we left out': ['Things you may know from films.', 'Much of what is told about gladiators was made up later, by painters and by films.', [
    'The turned thumb. The texts do not say which way.',
    'The salute of men about to die. We know of no evidence for it before a bout.',
    'Fights in which everybody dies. Most losers walked away.',
    'The morning and the midday: animals and executions. They happened. We do not show them.']],
  'What nobody knows': ['Questions that are still open.', 'We looked for these and found no answer.', [
    'How long a bout lasted.', 'The rules. That there were rules is certain.', 'How the awning was hung.', 'What it looked like below the sand in AD\u00a095.', 'How one man heard what the crowd wanted, and who counted.']],
  Sources: ['Books, walls, tombs, and the building itself.', 'We worked from translations and published summaries. No historian has checked this game. Where you find a mistake, it is ours.', [
    'Martial, Book of Spectacles. Poems on games in this building, usually dated to AD\u00a080. Some scholars say a few years later.',
    'Suetonius, Life of Domitian. Written a generation later.',
    'Painted notices, lists and scratched drawings from Pompeii, before AD\u00a079.',
    'A tomb with fighting scenes, and a painting of a beaten man bleeding, both from Pompeii.',
    'Helmets, greaves and shoulder guards found in the barracks at Pompeii.',
    'The building itself, after the surveys of Trevisan, Beste and Rea, and the plan and section of 1877 and 1888.',
    'Studies by Ville, Carter, Futrell and Junkelmann. Ville and Junkelmann we know only through others.']],
  'Credits and licences': ['Whose work this game stands on, and on what terms.', 'This game stands on work that others have shared.', null],
};
const CREDITS = [['Movement', 'ACCAD at The Ohio State University. Carnegie Mellon University.'], ['Bodies', 'Digital Reality Lab, MakeHuman, Meta.'], ['Stone, sand, sky', 'Poly Haven.'], ['Sound', 'Recordists of Freesound. Versilian Studios.'], ['Letters', 'Ysabeau by Christian Thalmann. Faculty Glyphic by Koto Studio. Sofia Sans by Lettersoup.'], ['Programs', 'three.js. three-mesh-bvh by Garrett Johnson.']];
const TERMS = [['CREDITS.md'], ['vendor/three.LICENSE', 'three.js'], ['vendor/three-mesh-bvh.LICENSE', 'three-mesh-bvh'], ['vendor/Ysabeau-LICENSE.txt', 'Ysabeau'], ['vendor/FacultyGlyphic-LICENSE.txt', 'Faculty Glyphic'], ['vendor/SofiaSans-LICENSE.txt', 'Sofia Sans']]; // tools/pack.js puts them into credits.txt
const facts = (l) => el('dl', {}, l.map(([n, t]) => el('div', {}, el('dt', { textContent: n }), el('dd', { textContent: t }))));
// The full texts, read from the files themselves: a link could not open a new window where the game is shown.
async function terms(into) {
  const tidy = (t) => t.replace(/\s*\n\s*/g, ' ').replace(/`/g, '').trim(); into.textContent = 'One moment.';
  try {
    const { getFile } = await import('../assets.js'), all = await Promise.all(TERMS.map(async ([f]) => (await getFile(f)).text())), out = []; let list = null;
    const put = (bit) => { // one heading, one item or one paragraph
      if (!bit.trim() || /^[-=\s]+$/.test(bit)) return; const item = bit.match(/^\s*- ([\s\S]*)/); if (item) { if (!list) out.push(list = el('ul')); list.append(el('li', { textContent: tidy(item[1]) })); return; }
      list = null; const head = bit.match(/^#+ +(.*)\n?([\s\S]*)/); if (!head) { out.push(el('p', { textContent: tidy(bit) })); return; } if (head[1] !== 'Credits') out.push(el('h4', { textContent: tidy(head[1]) })); put(head[2]);
    };
    all.forEach((text, i) => { list = null; if (i) out.push(el('h4', { textContent: `Licence of ${TERMS[i][1]}` })); for (const part of text.replace(/\r/g, '').split(/\n\s*\n/)) for (const bit of i ? [part] : part.split(/\n(?=\s*- |#)/)) put(bit); });
    into.replaceChildren(...out);
  } catch (e) { console.error('Credits:', e); into.textContent = 'The full texts could not be loaded. They lie beside the game in CREDITS.md and in the folder vendor.'; }
}
function pageScreen(k, on) {
  const grade = MEANS[k], more = MORE[k], name = grade ? GRADE_NAME[k] : k, text = el('article', { tabIndex: 0, 'aria-label': name, data: { scroll: '' } });
  if (grade) { const n = PARTS.filter((p) => p[1] === k).length; text.append(el('p', { className: 'line', textContent: grade[0] }), facts([['In the fights', grade[1]], ...grade[2].map((p) => [PARTS[PART[p]][0], PARTS[PART[p]][2]])]), el('p', { className: 'small', textContent: `${n} of the ${PARTS.length} things you can point at in the walk are marked like this.` })); }
  else { text.append(el('p', { className: 'line', textContent: more[1] })); if (more[2]) text.append(el('ul', {}, more[2].map((t) => el('li', { textContent: t })))); else { const full = el('div', { className: 'terms' }); text.append(facts(CREDITS), el('h3', { textContent: 'The full texts' }), full); terms(full); } }
  const node = leaf('page-of', name, text); if (grade) node.dataset.grade = k; else if (!more[2]) node.classList.add('long');
  const s = shown.scene === 'pause' ? ['pause', {}] : ['title', { look: 'way' }], keys = [['back', 'Back']]; open(node, { start: on, scene: s, keys }); if (text.scrollHeight > text.clientHeight + 4) { keys.unshift(['Up Down', 'Read on']); legend(); } return node;
}
export function knowScreen(api, on) {
  const line = el('p', { className: 'line', role: 'status' }), item = (k, name) => button(name, () => pageScreen(k, on), { data: MEANS[k] ? { k, grade: k } : { k } });
  const list = el('nav', { className: 'menu-list', 'aria-label': 'How we know' }, Object.keys(MEANS).map((g) => item(g, GRADE_NAME[g])), Object.keys(MORE).map((k, i) => { const b = item(k, k); if (!i) b.classList.add('apart'); return b; })), node = leaf('know', 'How we know', list, line);
  follow(list, line, ({ dataset: { k } }) => (MEANS[k] ?? MORE[k])[0]);
  const had = api.on('evidence'); if (!had) api.toggle('evidence'); // the picture answers: while one reads this, the building wears the four colours
  return open(node, { start: on, scene: shown.scene === 'pause' ? ['pause', {}] : ['title', { look: 'way' }], keys: [['take', 'Read'], ['back', 'Back']], closed: () => { if (!had && api.on('evidence')) api.toggle('evidence'); } }); // from the walk the player keeps his view
}
