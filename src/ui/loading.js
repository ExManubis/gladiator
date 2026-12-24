// From the first moment to the title: one picture out of the dark, the word, true facts one at a time, and a thin line that fills. Also the short wait before a bout.
// Runs by itself when the page has a #loading, so the page can load this file before the heavy main.js. Building the world blocks the page for seconds at a time:
// everything that moves here is opacity or transform and planned ahead, so that it goes on meanwhile.
import { el, $, calm, applyPrefs, top } from './kit.js';
import { ready } from './fonts.js';

// Number, theme, words. After WORDS.md 12, corrected by the historian: only what is attested or reconstructed, and what is doubted says so. Change nothing here without a source.
const FACTS = [
  [2, 'paint', 'One sign painter at Pompeii signed his work: Aemilius Celer wrote this, alone, by moonlight.'],
  [17, 'emperor', 'A man in the seats said a thraex was a match for a murmillo, but not for the giver of the games. Domitian had him thrown to the dogs.'],
  [12, 'bout', 'Priscus and Verus fought here, probably in AD\u00a080. Neither could beat the other, both gave in, and the emperor made both of them winners.'],
  [10, 'men', 'On a wall in a gladiators\u2019 barracks at Pompeii: the girls sigh for Celadus the thraex.'],
  [14, 'place', 'Writers of the time call this building simply the amphitheatre. The name Colosseum came centuries later.'],
  [5, 'bout', 'Drawings on a tomb at Pompeii show Marcus Attilius winning his first fight. The other man had fourteen.'],
  [24, 'men', 'By one modern count, about one bout in five ended with a death.'],
  [8, 'men', 'A list on a wall at Pompeii gives Publius Ostorius 51\u00a0fights. He lost, and was let go alive.'],
  [6, 'bout', 'In the next drawing Attilius beats Raecius Felix, who had won twelve times. Felix was let go alive.'], // only straight after 5
  [1, 'paint', 'Games were advertised in paint on street walls. The largest line was the name of the man who paid.'],
  [3, 'paint', 'A notice at Pompeii promises twenty pairs of gladiators, a beast hunt, and awnings.'],
  [7, 'paint', 'A notice at Pompeii sends good wishes to the chief referee. His name was Telephus.'],
  [4, 'paint', 'A letter beside the name gave the result. V, he won. M, he was let go alive. P, he died.'],
  [9, 'bout', 'Pugnax and Murranus both had three fights. Pugnax won. Murranus died.'],
  [11, 'crowd', 'The poet Ovid describes a man at the games who studies the programme and bets on the winner.'],
  [13, 'crowd', 'The crowd here shouted for men to be let go. The poet Martial describes it, probably in AD\u00a080.'],
  [18, 'crowd', 'The emperor Augustus had sent the women to the highest seats. The Vestals had a place of their own.'],
  [15, 'place', 'Where the amphitheatre stands, Nero had a private lake.'],
  [16, 'emperor', 'Domitian gave fights at night, by torchlight. Women fought as well as men.'],
  [19, 'emperor', 'In AD\u00a096 Domitian was murdered. The senate ordered his name cut out of inscriptions everywhere.'],
  [20, 'place', 'An underground passage once linked the largest gladiator school to the arena.'],
  [21, 'place', 'The entrances were numbered, so people could find their way. Seventy-six of the eighty had a number.'],
  [22, 'place', 'The numbers over the arches were painted red. Traces were found.'],
  [23, 'men', 'The retiarius fought with a net, a trident and a dagger, and wore no helmet.'],
  [27, 'bout', 'No ancient text we know says how long a bout lasted.'],
  [28, 'bout', 'Romans wrote about the turned thumb, but no text we know says which way it turned.'],
  [29, 'men', 'Some 300 years later an army writer says a thrust is better than a cut, because a cut bares your own right side.'],
];
const FIRST = 8, EACH = 7600, KEEP = 'colosseum facts', text = (n) => FACTS.find((f) => f[0] === n)[2]; // the first eight can open the row
const known = () => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
function told(n) { let l = known().filter((x) => x !== n); l.push(n); if (l.length >= FACTS.length) l = l.slice(-6); try { localStorage.setItem(KEEP, JSON.stringify(l)); } catch { /* no memory in this frame */ } }
// A strong one first, then what this player has not read yet, never two of one theme in a row; the second fight of Attilius only after his first.
function order() {
  const old = known(), left = FACTS.filter((f) => f[0] !== 6).map((f, i) => ({ f, k: old.indexOf(f[0]) * 10 + Math.random() * 9, strong: i < FIRST })).sort((a, b) => a.k - b.k), row = [];
  while (left.length) { const last = row.at(-1), at = left.findIndex((x) => (row.length ? x.f[1] !== last[1] : x.strong)), [x] = left.splice(Math.max(0, at), 1); row.push(x.f); if (x.f[0] === 5) row.push(FACTS.find((f) => f[0] === 6)); }
  return row;
}

const still = () => new URLSearchParams(location.search).has('still') || calm(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let box = null, facts = null, clock = 0, watch = null, wall = null;

export function show() {
  if (box && !box.hidden) return box; applyPrefs('text'); applyPrefs('calm');
  box = $('loading') ?? el('div', { id: 'loading' }); if (!box.isConnected) document.body.append(box);
  const keep = (id, tag) => $(id) ?? el(tag, { id }), step = keep('step', 'span'), size = keep('size', 'small'), bar = keep('bar', 'i'), img = box.querySelector('img') ?? el('img', { alt: '', fetchPriority: 'high', src: 'assets/ui/title.jpg' });
  const shade = el('div', { className: 'shade' }), line = el('div', { className: 'hair', role: 'progressbar', 'aria-labelledby': 'step', 'aria-valuemin': 0, 'aria-valuemax': 100 }, bar); facts = el('div', { className: 'facts' });
  box.className = ''; box.replaceChildren(img, shade, el('h1', { className: 'huge', textContent: 'Gladiatores' }), facts, el('div', { className: 'progress' }, line, step, size)); box.hidden = false;
  const fill = () => { const p = Math.min(1, Math.max(0, parseFloat(bar.style.width) / 100 || 0)); if (fill.at === p) return; fill.at = p; bar.style.transform = `scaleX(${p})`; shade.style.opacity = p < 0.6 ? 0.62 - 0.8 * p : 0.35 * (1 - p); /* the light rises with the progress, and at the end it is that of the title */ line.setAttribute('aria-valuenow', Math.round(p * 100)); };
  watch?.disconnect(); watch = new MutationObserver(fill); watch.observe(bar, { attributes: true, attributeFilter: ['style'] }); fill();
  const mine = box; (img.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => mine.classList.add('lit')); // the light comes when the whole picture is there
  ready.then(() => { if (box !== mine || mine.hidden || mine.matches('.out,.failed')) return; mine.classList.add('set'); tell(calm() ? 400 : 2600); }); // no word before its letters are there
  return box;
}
// The line at the right says so when nothing has come for 12 s. Counted in beats, not in time: while the world is built the page hears nothing. The next piece that comes writes over it (main.js).
let beats = 0, heard = ''; function listen() { const s = $('size'), m = s?.textContent.match(/^(\d+) of (\d+) MB loaded$/); if (!m || +m[1] >= +m[2] || s.textContent !== heard) { heard = s?.textContent ?? ''; beats = 0; return; } if (++beats === 30) s.textContent = navigator.onLine === false ? `${m[1]} of ${m[2]} MB, no connection` : `${m[1]} of ${m[2]} MB, waiting for the connection`; }
function tell(from) { // plans the facts about 25 s ahead, one animation each
  const row = order(), soft = !calm(), end = []; let n = 0, next = performance.now() + from;
  const plan = () => {
    listen(); const now = performance.now(); while (end.length && now > end[0].at + 1500) { told(end[0].n); end.shift(); } for (const p of [...facts.children]) if (now > p.till) p.remove(); if (next < now) next = now;
    while (next < now + 25000) {
      const [id, , words] = row[n++ % row.length], p = el('p', { textContent: words, 'aria-hidden': 'true' }), D = next - now + EACH, at = (ms) => (next - now + ms) / D; facts.append(p); p.from = next; p.till = next + EACH + 200; end.push({ at: next, n: id });
      p.animate(soft ? [{ opacity: 0, offset: 0 }, { opacity: 0, offset: at(0) }, { opacity: 1, offset: at(600) }, { opacity: 1, offset: at(EACH - 600) }, { opacity: 0, offset: 1 }] : [{ opacity: 0, offset: 0 }, { opacity: 0, offset: at(0) }, { opacity: 1, offset: at(0) }, { opacity: 1, offset: 1 }], { duration: D }); next += EACH;
    }
    for (const p of facts.children) if (p.from <= now && now < p.till - 200) p.removeAttribute('aria-hidden'); else p.setAttribute('aria-hidden', 'true'); // only the one that is seen is read
  }; clearInterval(clock); plan(); clock = setInterval(plan, 400);
}
const quiet = () => { clearInterval(clock); watch?.disconnect(); watch = null; };

// The word of the title fades in under ours, and on a slow machine it comes late. Ours stays until that one has been painted, or until the player has gone on.
async function same() { const intro = $('intro'), h = intro?.querySelector('h1'), end = performance.now() + 8000, frame = () => Promise.race([new Promise((r) => requestAnimationFrame(r)), wait(500)]), here = () => h && top() === intro && performance.now() < end; while (here() && +getComputedStyle(h).opacity < 1) await frame(); for (let i = 0; i < 3 && here(); i++) await frame(); }
// The title is under it already: the line and the facts go first, the picture gives way to the live one, the word stays where it is until the end.
export async function done() {
  const a = box && !box.hidden ? box : null, b = wall; wall = null; if (!a && !b) return; if (a) quiet();
  if (!still()) { a?.classList.add('out'); b?.classList.add('out'); const until = performance.now() + (a ? 1150 : 450); if (a) while (performance.now() < until && top() === $('intro')) await wait(50); else await wait(450); if (a) await same(); }
  if (a) { a.hidden = true; facts.replaceChildren(); } b?.remove();
}

export function fail(message = '', net = false) { // net: the files did not come, nothing is wrong with the browser
  show(); quiet(); facts.replaceChildren(); box.className = 'lit set failed'; const step = $('step'), size = $('size'); step.textContent = net ? 'The game could not be loaded.' : 'This browser could not start the 3D view.'; size.textContent = message ? `The browser says: ${message}` : ''; // tools look for "could not start"
  const again = el('button', { type: 'button', className: 'go', textContent: 'Load again', on: { click: () => location.reload() } });
  box.querySelector('.progress').replaceWith(el('div', { className: 'trouble', role: 'alert' }, step, el('p', { textContent: net ? 'A part of it did not arrive. Look at your connection and load the page again.' : 'Close other tabs that use a lot of graphics and load the page again. If that does not help, turn on hardware acceleration in the settings of the browser, or try the newest Chrome, Edge or Safari on a computer.' }), again, size)); again.focus({ preventScroll: true });
}

// The short wait before a bout: his name, and one thing worth knowing. Resolves once it is on screen, so: await during(kind, foe); heavy work; done().
const NAME = { murmillo: 'Murmillo', thraex: 'Thraex', secutor: 'Secutor', retiarius: 'Retiarius' }, SHORT = [4, 24, 12, 13];
export async function during(kind, foe) {
  wall?.remove(); const words = text(foe === 'retiarius' ? 23 : foe === 'thraex' && Math.random() < 0.5 ? 10 : SHORT[Math.floor(Math.random() * SHORT.length)]);
  wall = el('div', { id: 'wait', role: 'status' }, el('h2', { className: 'huge', textContent: NAME[foe] ?? 'The arena' }), NAME[kind] && NAME[foe] ? el('p', { className: 'line', textContent: `You meet him as a ${kind}.` }) : null, el('p', { className: 'fact', textContent: words })); document.body.append(wall);
  await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), wait(200)]); if (!still()) await wait(400);
}

addEventListener('error', (e) => { if (e.target?.tagName === 'SCRIPT' && box && !box.hidden) fail('', true); }, true); // main.js or a file it needs did not come
if ($('loading') && !$('loading').hidden) show();
