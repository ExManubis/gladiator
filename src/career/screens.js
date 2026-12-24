// The career on the screen: a new man, the weeks in the school, the evening before, the record, the sword, the stone. Rules in life.js, look in docs/UI.md, wiring to the fight at the end.
import { el, open, close, clear, button, first, game, scene, shown, sound, hush, calm, prefs } from '../ui/kit.js';
import { letter } from '../ui/letters.js';
import { NUMERAL } from '../ui/record.js';
import { MEN } from '../ui/choose.js';
import { slab } from './stone.js';
import * as L from './life.js';

const big = (s) => s.charAt(0).toUpperCase() + s.slice(1), a = (w) => `${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w}`, num = (n) => L.COUNT[n] ?? String(n), many = (n, one, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`, title = (kind) => MEN[kind]?.[0] ?? big(kind), and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
const tally = (n, w) => (n ? `${many(n, 'fight')}, ${w === 0 ? 'none won' : w === n ? (n === 1 ? 'won' : 'all won') : `${num(w)} won`}` : 'no fight yet'), MEANS = { V: 'won', M: 'lost, let go alive', P: 'died', S: 'both let go standing' };
const row = (marks, size = 44) => (marks.length ? el('span', { className: 'marks', role: 'img', 'aria-label': `Results, the last one at the end: ${marks.map((m) => MEANS[m]).join('; ')}` }, marks.slice(-10).map((m) => letter(m, size))) : null);
const line = (t, c = 'line', less = 0) => (t ? el('p', { className: c, textContent: t, data: less ? { less } : {} }) : null); // less: goes when there is no room, the highest number first
let all = L.load(), told = '', here = null, played = ''; const S = () => all.man, keep = () => L.save(all);

// One screen: a large word, some lines, things to do, and under them what the one that has the focus will do. The one before it goes, so that the pile never grows.
// acts: [words, run, props, about]. side: the first few stand side by side, as many as side says. over: small words above the head. even: no answer looks better than the other
// slow: seconds between one line and the next; a key or a click brings them all. silent: seconds without the sounds of the house, Infinity: as long as the screen stands
function screen(name, { marks = null, beside = null, parts = [], ask = '', acts, side = 0, scene: view, back = null, label = name, className = '', left = null, over: above = '', even = false, slow = 0, silent = 0 }) {
  acts = acts.filter(Boolean); const about = el('p', { className: 'line about', id: 'career-about' }), abouts = acts.map(([, , , t]) => t ?? ''), buttons = acts.map(([text, run, props], i) => button(text, run, { className: i || side || even || props?.className ? '' : 'main', ...(i || acts.some((x) => x[2] && 'data-first' in x[2]) ? {} : { 'data-first': '' }), ...(abouts[i] ? { 'aria-describedby': 'career-about' } : {}), ...props }));
  const told = abouts.some(Boolean) ? about : null, list = side ? [el('div', { className: 'words' }, buttons.slice(0, side)), told, buttons.length > side ? el('div', { className: 'menu-list' }, buttons.slice(side)) : null] : [el('div', { className: 'menu-list' }, buttons), told], h = el('h1', { className: 'head', textContent: name });
  const column = el('div', { className: 'column' }, el('header', {}, el('div', { className: 'title' }, line(above, 'small over'), h, beside && el('p', { className: 'beside', textContent: beside }), marks?.length ? row(marks) : null)), el('div', { className: 'told' }, parts.flat().filter(Boolean)), el('nav', { 'aria-label': label }, line(ask, 'small ask'), list)), node = el('section', { className: `choose career ${className}${even ? ' even' : ''}${slow ? ' slow' : ''}${here?.isConnected ? ' next' : ''}`, 'aria-label': label }, left, column);
  const say = (b) => { const t = abouts[buttons.indexOf(b)]; if (t !== undefined && about.textContent !== t) { about.textContent = t; about.classList.remove('fresh'); void about.offsetWidth; about.classList.add('fresh'); } }; node.addEventListener('focusin', (e) => say(e.target));
  function fit() { // nothing jumps when the focus moves, and nothing runs out of the picture: the gaps go first, then what matters least
    if (!node.isConnected || node.hidden) return; const was = about.textContent; about.style.minHeight = ''; let tall = 0; for (const t of new Set(abouts)) { about.textContent = t; tall = Math.max(tall, Math.ceil(about.getBoundingClientRect().height)); } about.textContent = was; about.style.minHeight = `${tall}px`;
    const spare = [...node.querySelectorAll('[data-less]')].sort((x, y) => x.dataset.less - y.dataset.less), over = () => column.lastElementChild.getBoundingClientRect().bottom > column.getBoundingClientRect().bottom + 1; column.classList.remove('tight'); for (const e of spare) e.hidden = false; if (over()) column.classList.add('tight'); while (spare.length && over()) spare.pop().hidden = true; for (const l of node.querySelectorAll('.list')) l.classList.toggle('more', l.scrollHeight > l.clientHeight + l.scrollTop + 4);
  }
  const pref = () => fit(); addEventListener('resize', pref); addEventListener('ui-pref', pref); const was = here; here = node;
  open(node, { scene: view ?? ['title', { look: 'eyes' }], keys: [['take', 'Choose'], ['back', back ? 'Back' : 'To the title']], back: back ?? (() => { here = null; close(node); }), closed: () => { if (!here || here === node) game()?.voice?.stop?.('career'); removeEventListener('resize', pref); removeEventListener('ui-pref', pref); } }); if (was?.isConnected) close(was); say(buttons[0]); fit();
  const long = node.querySelector('.list'); if (long && long.scrollHeight > long.clientHeight + 4) { for (const b of buttons) delete b.dataset.first; long.dataset.first = ''; } // a list that goes on below is read first
  if (silent) silence(node, silent); if (slow) unfold(node, slow); first(node); Object.assign(node, { head: h, buttons, fit }); return node;
}
// The lines come one after another, then what can be done. With no movement wanted all of it is there at once
function unfold(node, pace) {
  const all_ = [node.querySelector('.plot'), node.querySelector('header'), ...node.querySelectorAll('.told>:not([hidden])'), node.querySelector('nav')].filter(Boolean), end = (all_.length - 1) * pace; all_.forEach((e, i) => e.style.setProperty('--at', `${(i * pace).toFixed(2)}s`));
  const on = () => { clearTimeout(timer); node.classList.add('now'); }, timer = setTimeout(on, end * 1000 + 300); if (calm()) return on(); hush(350); // not with the second half of a double press
  const rush = () => { if (node.classList.contains('now')) return false; for (const a of node.getAnimations({ subtree: true })) { const t = a.effect?.getComputedTiming(); if (t && Number.isFinite(t.endTime)) a.currentTime = Math.max(a.currentTime ?? 0, t.endTime - 350); } on(); return true; };
  node.addEventListener('ui-any', (e) => { if (e.detail !== 'back' && rush()) e.preventDefault(); }); node.addEventListener('pointerdown', rush);
}
// The house falls silent: crowd, music and what is heard through the walls. The player's own numbers are not touched
function silence(node, seconds) {
  const set = (k) => { const p = prefs(); try { game()?.sound?.setVolumes?.({ crowd: p.crowd * k, music: p.music * k, ambience: p.ambience * k }); } catch { /* silence is no fault */ } }, back = () => { clearTimeout(timer); clearInterval(watch); set(1); };
  const timer = Number.isFinite(seconds) ? setTimeout(back, seconds * 1000) : 0, watch = setInterval(() => { if (!node.isConnected) back(); }, 200); set(0.04);
}
const cue = (k, more) => { if (k) try { game()?.voice?.say?.(`career.${k}`, more); } catch { /* a voice that is missing is no fault */ } }; // spoken Latin, when it is there
const both = () => ['choose', { man: S().kind, foe: L.man(S()).kind }], alone = (kind) => ['choose', { man: kind, foe: L.KINDS[kind][0] }], career = (look) => ['career', { look, man: S().kind, foe: L.man(S())?.kind }], same = () => [shown.scene, shown.detail]; // career: src/career/shots.js; same: the picture stays
const home = (s) => { const f = s.fights.at(-1); return s.third === 0 && f && s.t - f.at < 8 * L.DAY ? career(f.mark === 'M' ? 'lost' : 'won') : both(); }; // just back from the sand, or not

// ---- a new man: how he came here, his arms, his name
function begin() {
  const past = all.past.at(-1), k = Object.keys(L.ORIGINS); screen('A new man', { parts: [line(past ? `${past.end === 'sword' ? `${past.name} sleeps with the trainers now` : `${past.name} is gone`}. His cell is empty for a day.` : 'Rome, late summer, in the twelfth year of Domitian. The school lies beside the amphitheatre, and a passage under the street joins the two.')], ask: 'How did you come here?', acts: [...k.map((o) => [L.ORIGINS[o].title, () => arms(o), {}, `${L.ORIGINS[o].text} Of what a fight brings, ${L.ORIGINS[o].free ? 'a quarter' : 'a fifth'} is yours.`]), all.past.length ? ['The men before you', () => graves(begin), { className: 'apart' }, `${big(many(all.past.length, 'man', 'men'))} lived here before you.`] : null] });
}
function arms(o, kind = 'murmillo') {
  const kinds = Object.keys(L.KINDS), node = screen('Your arms', { parts: [line('The trainers look at your shoulders, your legs and your patience. They have four men to make out of you.')], acts: kinds.map((k) => [title(k), () => call(o, k), k === kind ? { 'data-first': '' } : {}, `${MEN[k][1]} He fights ${MEN[k][2]}.`]), scene: alone(kind), back: begin });
  node.addEventListener('focusin', (e) => { const k = kinds[node.buttons.indexOf(e.target)]; if (k && k !== kind) { kind = k; scene(...alone(k)); } });
}
function call(o, kind) { // the name that has the focus stands there large, as the crowd will shout it
  const N = L.mayBear(o), many = 8; let from = Math.floor(Math.random() * N.length); const take = (e) => { all.man = L.born({ origin: o, kind, name: e.currentTarget.textContent }); keep(); if (o === 'volunteer') cue('oath'); else if (o === 'condemned') cue('order'); told = kind === 'retiarius' ? 'They take your measure for the shoulder guard. Then they give you a net, and laugh at your first throw.' : 'They take your measure for the helmet. Then they show you the post, and give you a sword of wood that is heavier than the real one.'; school(); };
  const node = screen(N[from], { label: 'Your name', className: 'names', side: many, parts: [line('Nobody here asks what your mother called you. The crowd needs a name it can shout.')], acts: [...Array.from({ length: many }, (_, i) => [N[(from + i) % N.length], take]), ['Other names', () => { from += many; node.buttons.slice(0, many).forEach((b, i) => { b.textContent = N[(from + i) % N.length]; }); node.fit(); node.buttons[0].focus({ preventScroll: true }); }]], scene: alone(kind), back: () => arms(o, kind) });
  const show = (b) => { const i = node.buttons.indexOf(b); if (i < 0 || i >= many || node.head.textContent === b.textContent) return; node.head.textContent = b.textContent; node.head.classList.remove('fresh'); void node.head.offsetWidth; node.head.classList.add('fresh'); }; node.addEventListener('focusin', (e) => show(e.target)); show(node.buttons[0]);
}

// ---- what he knows about himself, about the time and about the other man
const FAME = ['Nobody in the rows knows your name.', 'A few in the rows know your name.', 'They know you now. Some call your name when you come in.', 'Your name is on the walls. When you come in, they stand up.', 'There is no gladiator in Rome whose name is shouted louder.'];
const later = (s, ...what) => { const c = JSON.parse(JSON.stringify(s)); for (const w of what) if (c.third < 3) L.spend(c, w); return c; }; // the rules themselves say what will come: a copy of the life goes through them
const parts = (w) => and([...w].sort((x, y) => y.left - x.left).map((x) => L.partName(x.part)).slice(0, 2)), rest = (s, w) => { const c = JSON.parse(JSON.stringify(s)); c.wounds = [{ ...w, weeks: 999, left: 999 }]; const d = later(c, 'heal'), rate = (999 - (d.wounds[0]?.left ?? 0)) / ((d.t - s.t) / L.DAY / 7); return Math.max(1, Math.ceil(w.left / rate - 0.05)); };
function body(s) { if (!s.wounds.length) return s.scars.length === 1 && s.third === 0 ? `You are whole. The scar on your ${L.partName(s.scars[0])} pulls a little in the morning.` : 'You are whole.'; const n = s.third < 3 && Math.max(...s.wounds.map((w) => rest(s, w))); return `Your ${parts(s.wounds)} ${s.wounds.length > 1 ? 'have' : 'has'} not healed${n ? `: ${many(n, 'week')}, if you rest` : ''}.`; }
const wind = (s) => (s.trained < 0.6 ? 'You are soon out of breath.' : s.trained < 0.75 ? 'Your breath lasts longer than it did.' : s.trained < 0.88 ? 'Your breath lasts.' : 'You have breath for two.');
export function foresee(s, what) { // what the next weeks will do, in words, for one way to spend them
  const c = later(s, what), d = c.trained - s.trained, m = L.man(s), out = []; if (what === 'watch') out.push(`You learn how ${m.name} fights.`); if (what === 'lesson') out.push('You take the practice weapons against the trainer.');
  if (s.wounds.length) {
    if (/train|lesson/.test(what) && s.wounds.some((w) => c.wounds.some((x) => x.part === w.part && x.left > w.left))) out.push('The wound will open again.'); const more = c.wounds.length > 1, it = `your ${parts(c.wounds)}`, best = later(c, 'heal', 'heal', 'heal'), well = s.wounds.filter((w) => !c.wounds.some((x) => x.part === w.part)); if (well.length) out.push(`Your ${parts(well)} ${well.length > 1 ? 'heal' : 'heals'}${c.wounds.length ? '.' : ' in time.'}`);
    if (c.wounds.length) out.push(c.third < 3 && !best.wounds.length ? `${big(it)} can ${what === 'heal' ? '' : 'still '}heal in time, if you ${what === 'heal' ? 'go on resting' : 'rest after this'}.` : what === 'heal' ? `${big(it)} ${more ? 'get' : 'gets'} better, but will not be whole at the games.` : `${big(it)} will not be whole at the games.`);
  }
  out.push(d > 0.045 ? 'Your breath gets much better.' : d > 0.02 ? 'Your breath gets better.' : d > 0.004 ? 'Your breath gets a little better.' : d < -0.02 ? 'You lose some of your breath.' : s.trained >= 0.945 && what !== 'heal' ? 'Your breath is as good as it can be.' : 'Your breath stays as it is.'); return out.join(' ');
}
function between(s) { // what has been between the two
  const m = L.man(s), l = s.fights.filter((f) => f.foe === m.id), f = l.at(-1), n = l.length, year = (t) => new Date(t).getUTCFullYear(), at = f && `at ${f.games}${['', ' last year', ' two years ago', ' three years ago'][year(s.t) - year(f.at)] ?? ''}`, he = l.filter((x) => x.his === 'V').length, you = l.filter((x) => x.mark === 'V').length;
  const last = f && { V: 'you won', M: 'he won', S: 'neither was beaten' }[f.mark], past = !n ? '' : n === 1 ? { V: `You beat him ${at}, and he was let go.`, M: `He beat you ${at}.`, S: `You met ${at}, and neither was beaten.` }[f.mark] : `${he && you ? `You have met ${times(n)}. You won ${times(you)}, he won ${times(he)}` : he ? `He has beaten you ${times(he)}, and you have never won` : you ? `You have beaten him ${times(you)}, and he has never won` : `You have met ${times(n)}, and neither was ever beaten`}.`, ending = n > 1 ? ` The last was ${at}${he && you ? `, and ${last}` : ''}.` : '';
  return [past, ending, m.pupil ? 'You taught him how to stand.' : m.ours ? (n || s.third ? 'He is of your own school.' : 'He is of your own school. You know how he laughs, not how he fights.') : ''];
}
const record1 = (m) => (m.fights ? tally(m.fights, m.wins) : 'his first fight'), again = (s) => s.fights.some((f) => f.foe === L.man(s).id);
const left = (s) => { const n = L.weeks(s); return n > 9 ? `${big(num(Math.round(n / 4.35)))} months` : big(many(n, 'week')); };
function months(s) { // the three parts of the time, by the months they begin in; he stands in one of them
  const n = (L.weeks(s) / (3 - s.third)) * 7 * L.DAY, at = [0, 1, 2].map((i) => new Date(s.t + (i - s.third) * n)), M = at.map((d) => L.when(+d).split(' ')[0]), twice = new Set(M).size < 3, words = M.map((m, i) => (twice ? `${['Early', 'Mid', 'Late'][Math.min(2, Math.floor((at[i].getUTCDate() - 1) / 10))]} ${m}` : m));
  return el('p', { className: 'months', data: { less: 3 }, role: 'img', 'aria-label': `${words[s.third]}, the ${['first', 'second', 'last'][s.third]} of three parts` }, [...words, 'The games'].map((t, i) => el('span', { className: i < s.third ? 'gone' : i === s.third ? 'now' : '', textContent: t })));
}
function stands(s) { const f = s.fights.at(-1); return `${s.name}, ${s.kind}. ${L.when(s.t)}, in ${L.yearOf(s.t)}: ${tally(s.fights.length, L.wins(s))}.${f ? ` The last was against ${f.name}, and ${{ V: 'you won', M: 'he won', S: 'neither was beaten' }[f.mark] ?? 'it was your last'}.` : ''}`; } // for a player who comes back

// ---- the weeks in the school
const history = (s, before = '') => { const [past, ending, own] = between(s), p = line(`${before} ${past}`.trim()); if (ending) p.append(el('span', { textContent: ending, data: { less: 3 } })); return [p, line(own, 'line', past ? 2 : 0)]; }, foeLines = (s, m) => [el('p', { className: 'foe' }, el('b', { textContent: m.name }), ` ${again(s) ? 'again, ' : ''}${a(m.kind)}, ${record1(m)}`), ...history(s)];
function school() {
  const s = S(); if (!s) return begin(); if (s.end) return s.end === 'dead' ? grave() : sword(); if (L.murdered(s)) return murder(); if (s.offer && s.third === 0) return tablet(); const e = L.happens(s); if (e && e !== 'none') return event(e); if (s.third >= 3) return eve();
  if (!told && s.third === 0 && s.after) told = s.after; const lesson = game()?.school?.enter, spend = (what, score) => () => { cue({ train: 'trainer', heal: 'doctor' }[what] ?? ''); s.news = []; told = L.spend(s, what, score); keep(); school(); }, hurt = L.canHeal(s), m = L.man(s), g = L.games(s), way = (words, what, run = spend(what)) => [words, run, {}, foresee(s, what)];
  const acts = [way('Train', 'train'), hurt ? way('Rest', 'heal') : null, L.canWatch(s) ? way('Watch him', 'watch') : null, lesson ? way('A lesson', 'lesson', () => teach(s)) : null].filter(Boolean); if (hurt && L.strength(s) < 85) acts.sort((x, y) => (y[0] === 'Rest') - (x[0] === 'Rest'));
  const tell = L.HABITS[m.habit].tell; if (told.includes(tell)) told = told.replace(tell, '').trim(); /* it stands beside his name */ const dead = s.third === 0 ? fallen(s) : '', before = !s.fights.length && !s.next && !s.third ? L.before?.(all) : '', span = Math.max(1, Math.round(L.weeks(s) / (3 - s.third)));
  screen(left(s), { label: 'The school', className: 'school', beside: `to ${g.name}`, scene: home(s), side: acts.length, ask: `The next ${span === 1 ? 'week' : many(span, 'week')}`, parts: [months(s), line(told, s.after && told === s.after ? 'line' : 'small', 4), line(dead, 'line', 1), line(before, 'line', 1), el('div', { className: 'pair' }, foeLines(s, m), m.known ? line(L.HABITS[m.habit].tell, 'line knows') : null), line(`${body(s)} ${wind(s)}`)], acts: [...acts, ['Your record', () => record(school)]] });
  told = '';
}
function tablet() { // two names, and he may say which
  const s = S(), pick = (id) => () => { L.take(s, id); s.after = ''; s.news = []; keep(); school(); }, l = s.offer.map((id) => L.man(s, id));
  screen('Two names', { label: 'Against whom', even: true, scene: home(s), parts: [line(told || s.after, 'line', 1), line(fallen(s), 'line', 2), line(`For ${L.games(s).name} the steward has two names on his tablet. He turns it round, so that you can read it.`)], ask: 'Whom do you want?', acts: l.map((m) => [m.name, pick(m.id), {}, `${big(a(m.kind))}, ${record1(m)}. ${L.stake(s, m.id)}`]) }); told = '';
}
function fallen(s) { // who died at the last games of those he knew: the one who was most to him first, then the others of the school
  const l = (s.news ?? []).map((id) => L.man(s, id)).filter(Boolean), near = (m) => (m.id === s.flags?.friend ? 4 : m.pupil ? 3 : m.met.length ? 2 : 0), top = [...l].sort((x, y) => near(y) - near(x))[0]; if (!top) return '';
  const rest = l.filter((m) => m !== top && m.ours).map((m) => m.name), f = top.met.at(-1), one = near(top) === 4 ? `${top.name}, who shared his figs with you, did not come back` : near(top) === 3 ? `${top.name}, whom you taught to stand, did not come back` : near(top) === 2 ? `${top.name}, ${f.mark === 'V' ? 'whom you beat' : f.mark === 'M' ? 'who beat you' : 'who walked out with you'}, died at the last games` : '';
  return one ? `${one}.${rest.length ? ` ${and(rest)} of your school ${rest.length > 1 ? 'are' : 'is'} dead too.` : ''}` : rest.length || top.ours ? `${and([top.name, ...rest])} of your school died at the last games.` : '';
}
function teach(s) { // a real lesson in the school, when that part of the game is there
  const c = game(); here = null; clear(); const l = c.school.lessons?.map((x) => x.id) ?? [], lesson = l[Math.min(s.lessons ?? 0, l.length - 1)] ?? null, done = (r) => { if (r) { s.news = []; s.lessons = (s.lessons ?? 0) + (r.passed ? 1 : 0); told = L.spend(s, 'lesson', r.score ?? (r.passed ? 1 : 0.4)); keep(); } /* left early: the time is not spent */ show(); }; Promise.resolve(c.school.enter({ kind: s.kind, name: s.name, lesson, done })).then((ok) => { if (ok === false) { told = 'The trainer has no time today.'; show(); } });
}
function event(k) { const s = S(), e = L.EVENTS[k], go = (yes) => () => { told = L.answer(s, yes); keep(); school(); }; screen(big(L.when(s.t)), { label: 'In the school', even: true, scene: both(), parts: [line(told, 'small', 2), line(e.text(s))], acts: [[e.a[0], go(true)], [e.b[0], go(false)]] }); }
function murder() { const s = S(), dead = fallen(s), c = L.afterMurder?.(s), on = (x) => () => { s.news = []; x?.[2]?.(s); L.mourn(s); told = x?.[1] ?? ''; keep(); school(); }; told = '';
  screen('The emperor is dead', { even: !!c, parts: [line(dead, 'small', 1), line('18 September, in the sixteenth year of his rule. They killed Domitian in his bedroom. The senators cheer and have his portraits torn down. The soldiers are angry. The games are called off.'), line('In December a new emperor sits in the box: Nerva, who is old and in poor health. The school waits to hear what becomes of it.')], acts: c ? [[c.a[0], on(c.a)], [c.b[0], on(c.b)]] : [['Go on', on()]] });
}

// ---- the evening before, and into the bout
function seat(s, m) { // where he sits, by what has been between the two
  const f = s.fights.filter((x) => x.foe === m.id), l = f.at(-1)?.mark, n = s.next % 3;
  if (m.cold) return 'has taken his plate to another table';
  if (f.length > 1) return 'passes you the salt, and does not let go of it at once';
  if (l === 'V') return 'eats with his left hand, and looks at you all the time';
  if (l === 'M') return 'lifts his cup to you, and everybody sees it';
  return m.ours ? ['sits at your own table and eats nothing', 'sits beside you, as on every evening, and has nothing to say', 'eats for two at your own table'][n] : ['sits three tables away and does not look up', 'lets a boy feel his arm', 'laughs too loudly at the far table'][n];
}
function eve() {
  for (const g of ['fight', 'herald']) game()?.voice?.prepare?.(g); // the voices of tomorrow are read tonight
  const s = S(), m = L.man(s), g = L.games(s), str = L.strength(s), b = L.bout(s), stay = L.mayStay(s), go = str < 80 ? 'You go in with much less than your full strength.' : str < 97 ? 'You go in with not quite your full strength.' : 'You go in with your full strength.';
  const nights = (!s.night && L.nights?.(s)) || [], asks = nights.length > 0, key = `${s.name} ${s.next}`, slow = played === key ? 0 : 1.3; if (slow) cue('eve'); played = key; // the lines come slowly once, not again after the record
  const table = line(`${s.fights.length ? 'Tonight they dine in public again.' : 'Tonight the school dines in public, and people walk between the tables to look at you.'} ${m.name} ${seat(s, m)}.`, 'line', 1), hand = s.promise ? line('You have given him your hand: whoever wins holds back.') : null, rows = line(b.day.sword ? 'They say the emperor has had a wooden sword brought.' : s.last ? 'The crowd has asked for you. You fight last.' : FAME[L.fame(s)], 'small', b.day.sword || s.last ? 0 : 3);
  const tonight = nights.map((n) => [n.words, () => { told = L.night(s, n.id) ?? ''; s.night ??= n.id; keep(); eve(); }, {}, n.about ?? '']);
  const ways = [['Into the arena', fight, {}, `${s.wounds.length ? `${body(s)} ` : ''}${go} ${wind(s)}`], stay ? ['Show the doctor how bad it is', () => { const n = g.name; s.news = []; L.stay(s); keep(); told = `He keeps you in bed. You hear ${n} through the wall.`; school(); }, {}, `You miss ${g.name}, and some in the rows forget you.`] : null, ['Your record', () => record(eve), { className: 'quiet' }, `${big(tally(s.fights.length, L.wins(s)))}.`]];
  screen(m.name, { label: 'The evening before the games', over: `The evening before ${g.name}`, className: 'eve', beside: `${a(m.kind)}, ${record1(m)}`, scene: career('eve'), slow, silent: slow ? 4 : 0, even: asks, ask: asks ? 'What do you do tonight?' : '', acts: asks ? tonight : ways,
    parts: [line(told, s.night ? 'line' : 'small', s.night ? 0 : 4), el('div', {}, history(s, `Tomorrow you meet him${again(s) ? ' again' : ''}.`)), m.known && !told.includes(L.HABITS[m.habit].tell) ? line(L.HABITS[m.habit].tell, 'line knows') : null, s.night ? null : table, hand, rows] }); told = '';
}
function settled() { const s = S(), was = L.man(s).name; if (!s?.down) return; L.settle(s); keep(); if (!s.end) told = `You gave in, and remember little of the rest. ${was} won, and they let you go.`; } // he left while he knelt, or the page was closed
function fight() {
  const s = S(), F = game()?.fight, b = L.bout(s); if (!F) return; let out = null; const o = { ...b, yielded() { s.down = true; keep(); }, done(r) { // called by play.js when the bout is over; what it gives back goes to the end screen
    if (r.left) { if (s.down) { settled(); show(); } return null; } out ??= L.fought(s, r); keep(); return { go() { F.leave(); show(); }, label: s.end === 'dead' ? (s.epitaph.by ? 'His stone' : 'What was left of him') : 'Go on', lines: out.lines, foe: b.names.foe }; } };
  if (F.start(s.kind, 0, o) /* always the level it was measured with: how hard it gets is the career's own matter */ === false) { told = 'His kit is not ready yet. One moment.'; eve(); return; } here = null; clear();
}

// ---- the end of a career
function sword() {
  const s = S(), g = L.games(s), free = L.ORIGINS[s.origin].free, may = L.mayRefuse(s), slow = played === 'sword' ? 0 : 2.2; if (slow) cue('sword'); played = 'sword';
  screen('The wooden sword', { className: 'gift', even: may, slow, silent: Infinity, scene: career('free'), parts: [line(s.given ? 'The emperor sent it down to you before the whole amphitheatre. It weighs almost nothing. You never have to fight again.' : `Three years. At the end of ${g.name} a wooden sword is sent down to you on the sand. You never have to fight again.`), line(free ? 'You are free. You may go where you like, or stay.' : s.origin === 'condemned' ? 'It ends the fighting, not the sentence. The cap of a free man may come two years later.' : 'It ends the fighting. It does not make you free: you still belong to the emperor.', 'small'), may ? line('Some men have come back, for money.', 'small') : null], acts: [['Keep the wooden sword', after, {}, 'You live, and you teach the new ones.'], may ? ['Fight on, for pay', () => { s.news = []; L.refuse(s); keep(); told = 'The trainer says nothing. He hands you your old weapons.'; school(); }, {}, 'You get twice the money, and the best men they have. The sword will not come again soon.'] : null] });
}
function after() {
  const s = S(), t = `${title(s.kind).toLowerCase()}`, who = s.partner ? (s.child ? `${s.partner} and the child live above the baker. You learn to sleep through his noise.` : `${s.partner} still mends tunics. Yours has no holes any more.`) : 'In the evenings you sit on the wall of the practice ground and watch.';
  screen(s.name, { marks: L.marks(s), scene: alone(s.kind), parts: [line(`${big(tally(s.fights.length, L.wins(s)))}. You stay in the school and teach the new ones how ${a(t)} stands, and when to breathe.`), line(who), line(s.money >= 100 ? `You have ${s.money.toLocaleString('en')} sesterces. Nobody has told you what a man does with a morning.` : 'You have hardly a coin. You eat with the others.', 'small')], acts: [['A new man comes', bury], ['His record', () => record(after), { className: 'quiet' }]] });
}
const times = (n) => (n === 0 ? 'never' : n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`), reads = (e) => `${big(a(e.kind))}, ${e.from}. He fought ${and([times(e.fights), e.wins ? `won ${times(e.wins)}` : 'never won', e.released && `was let go ${times(e.released)}`, e.drawn && `${times(e.drawn)} walked out unbeaten`].filter(Boolean))}. He lived ${e.years} years.`;
function grave() { // the stone stands in the left half, the words beside it
  const s = S(), e = s.epitaph, f = s.fights.at(-1), by = { partner: `${e.partner} paid for the stone${e.child ? ', and brings the child' : ''}.`, comrades: 'The men of the school paid for the stone.', admirers: 'People who never spoke to him paid for the stone.' }[e.by] ?? 'Nobody paid for a stone. By the next games another man has his cell.', slow = played === 'stone' ? 0 : 2.2; if (slow) cue('died', { fill: { name: s.name, kind: s.kind, card: [e.fights, e.wins] } }); played = 'stone';
  screen(e.name, { label: 'His stone', marks: L.marks(s), className: `grave${e.by ? '' : ' bare'}`, slow, silent: Infinity, scene: ['title', { look: 'way' }], left: e.by ? el('div', { className: 'plot' }, slab(e, { width: 900 })) : null, parts: [line(reads(e)), f ? line(`He fell against ${f.name}, ${a(f.kind)}, at ${f.games}.`) : null, line(by)], acts: [['A new man comes', bury], ['His record', () => record(grave), { className: 'quiet' }]] });
}
function bury() { played = ''; L.bury(all); begin(); }
const list = (l, c = '') => el('ul', { className: `list ${c}`, tabindex: '0', data: { scroll: '' }, on: { scroll: (e) => e.target.classList.toggle('more', e.target.scrollHeight > e.target.clientHeight + e.target.scrollTop + 4) } }, l); // more: it goes on below
function graves(back) { screen('Before you', { label: 'The men before you', parts: [list([...all.past].reverse().map((e) => el('li', {}, el('b', { textContent: e.name }), el('span', { textContent: `${e.kind}, ${tally(e.fights, e.wins)}` }), el('span', { className: 'end', textContent: e.end === 'dead' ? `died at ${e.years}` : 'the wooden sword' }), row(e.marks, 30))), 'men')], scene: same(), acts: [['Back', back, { className: 'quiet' }]], back }); }

// ---- the record, as the lists at Pompeii have it: name, type, and a letter beside each man
function record(back) {
  const s = S(), l = s.fights.map((f, i) => [f, i + 1]).reverse(), seen = [...new Set(l.flatMap(([f]) => [f.mark, f.his]))], WORD = { V: 'V won', M: 'M lost and let go alive', P: 'P died', S: 'ST both let go standing' };
  const leave = (then) => () => { game()?.voice?.stop?.('career'); then(); };
  cue('record', { fill: { name: s.name, kind: s.kind, card: [s.fights.length, L.wins(s)] } });
  screen(s.name, { label: `The record of ${s.name}`, beside: `${s.kind}, ${s.from}`, scene: same(), parts: [line(`${big(tally(s.fights.length, L.wins(s)))}. ${s.money.toLocaleString('en')} sesterces. ${FAME[L.fame(s)]}`), l.length ? list(l.map(([f, n]) => el('li', { 'aria-label': `Fight ${n}: ${f.name}, ${f.kind}. You ${MEANS[f.mark]}, he ${MEANS[f.his]}. ${L.when(f.at)}, in ${L.yearOf(f.at)}` }, el('small', { textContent: NUMERAL(n) }), letter(f.mark, 30), letter(f.his, 30), el('b', { textContent: f.name }), el('span', { textContent: f.kind }), el('small', { textContent: `${L.when(f.at)}, ${NUMERAL(L.reign(f.at)[0])}` }))), 'fights') : null, l.length ? line(`The first letter is yours, the second his. ${['V', 'M', 'P', 'S'].filter((x) => seen.includes(x)).map((x) => WORD[x]).join(', ')}. The years are the emperor’s.`, 'small', 1) : null], acts: [['What is known, and what is not', leave(() => known(() => record(back))), { className: 'plain' }], ['Back', leave(back), { className: 'quiet' }]], back: leave(back) });
}
function known(back) { screen('What is known', { parts: [list([
  'Known: Domitian brought back the December games of the quaestors and always came. He was murdered on 18 September 96.', 'Known: fights and wins were counted and written on walls, with V, M or P. Men of the same school were matched, and some killed each other.', 'Known: most who lost were let go. About one fight in five ended in a death, by a modern estimate.', 'Known: beginners were sent against men of many fights, and sometimes won.',
  'Known: some who had the wooden sword came back for money.', 'From later: the share a fighter kept, the public dinner on the evening before, three years before the wooden sword and the cap two years after it. Those rules were for condemned men. We use the first for all.', 'Guessed: every day of the games. For December we follow a calendar of AD 354, and no gladiators are recorded for the emperor’s birthday.', 'Guessed: every sum of money, how long a wound takes, that the school was finished by then, a promise between two men, the palm on the stone, and what happens in the school.', 'The names come from walls and poems of the first century, and from one list without a date. Their stories here are not those of the men who bore them.'].map((t) => el('li', { textContent: t })), 'facts')], scene: same(), acts: [['Back', back, { className: 'quiet' }]], back }); }

// ---- the door for the title and the fight
function show() { document.getElementById('intro').hidden = false; school(); }
export async function addCareer(ctx) { ctx.career = { open: () => { ctx.voice?.prepare?.('career'); all = L.load(); here = null; told = all.man && !all.man.end ? stands(all.man) : ''; if (all.man?.down) settled(); sound('open'); school(); }, get man() { return all.man; } }; }
