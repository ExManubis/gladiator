// The gladiator school: the list of lessons, one lesson from its first word to its last, and what is remembered. ctx.school is all that others need.
//   open(kind)     the overview    start(kind)   the next lesson he has not had
//   enter({ kind, name, lesson, done(report) })   one lesson for the career; report { lesson, passed, score 0..1 }, the best of his tries, or null when he left before the end of the first. Gives a promise: false when it could not begin, and then done is not called
//   lessons        [{ id, title(kind), line(kind), men }]    done[kind]   0..1, how much of it he has had
// What is taught: lessons.js. How a lesson runs: drill.js. The yard: place.js, built when it is first needed. Words, order and numbers are S; evidence in docs/SCHOOL.md.
import { el, open, close, clear, keys, first, button, scene, hush, prefs, setPref } from '../ui/kit.js';
import { keyName } from '../fight/hud.js';
import { CONTROLS } from '../fight/controls.js';
import { LESSONS, LINES, MEN, lessonOf } from './lessons.js';
import { Lesson } from './drill.js';
import { arms } from './arms.js';

const KEEP = 'colosseum school', NAME = { murmillo: 'Murmillo', thraex: 'Thraex', secutor: 'Secutor', retiarius: 'Retiarius' }, MID = [-9, 0], REST = 2.2; // S  middle of the yard; seconds between the last word and the screen
const STYLE = `
#lesson{position:fixed;left:5.6rem;bottom:6.4rem;max-width:62rem;z-index:3;color:var(--white);pointer-events:none;opacity:0;transition:opacity .4s;text-shadow:0 0 .3rem rgb(10 6 3/.95),0 .1rem .8rem rgb(10 6 3/.85),0 0 2.6rem rgb(10 6 3/.7)}
#lesson.on{opacity:1}#lesson::before{content:"";position:absolute;z-index:-1;inset:-9rem -20rem -12rem -14rem;background:radial-gradient(closest-side,rgb(10 6 3/.7),rgb(10 6 3/.6) 35%,rgb(10 6 3/.28) 65%,transparent)}
#lesson h2{margin:0;font-size:3.8rem;line-height:1.15;font-weight:var(--big)}#lesson p{margin:.9rem 0 0;font-size:2.6rem;line-height:1.35;font-weight:430;text-wrap:pretty}#lesson b{font-weight:700}
#lesson ol{display:flex;gap:1rem;margin:1.6rem 0 0;padding:0;list-style:none}#lesson li{width:3.2rem;height:.5rem;background:rgb(243 236 223/.28);transition:background .2s}#lesson li.had{background:var(--white)}#lesson li.now{background:var(--white);transform:scaleY(2.2)}
#lesson .on-key{pointer-events:auto;color:var(--rest);font-size:2.2rem}.menu #lesson{opacity:0}
.leaf.school .men{position:absolute;left:var(--col);top:calc(35*var(--u));display:flex;gap:3.2rem}.leaf.school .men button{font-size:2.8rem;color:var(--rest);padding-bottom:.4rem;border-bottom:2px solid transparent;outline:0}.leaf.school .men button[aria-pressed=true]{color:var(--white);border-color:var(--white)}.leaf.school .men button:focus{color:var(--white);border-color:var(--red)}
.leaf.school>nav.list{top:calc(44*var(--u))}.leaf.school nav small{color:var(--rest);font-size:2.2rem;margin-left:1.6rem}`;

export function addSchool(ctx) {
  let had = {}; try { had = JSON.parse(localStorage.getItem(KEEP) ?? '{}') ?? {}; } catch { /* no memory in this frame */ }
  const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(had)); } catch { /* as above */ } }, share = (k) => LESSONS.filter((l) => had[k]?.[l.id]).length / LESSONS.length;
  const S = { open: overview, start, enter, get done() { return Object.fromEntries(MEN.map((k) => [k, share(k)])); }, lessons: LESSONS.map(({ id, title, line, men }) => ({ id, men, title: (k) => (typeof title === 'function' ? title(k) : title), line: (k) => (typeof line === 'function' ? line(k) : line) })), get now() { return now; }, place: ctx.school?.place ?? null }; ctx.school = S;
  let now = null, box = null, coming = null, saidAt = {}, t = 0;

  // ---- what stands on the screen in a lesson
  const make = () => { if (box) return; document.head.append(el('style', { textContent: STYLE })); box = { title: el('h2'), tell: el('p'), pips: el('ol', { 'aria-hidden': 'true' }), more: el('p', { className: 'on-key', hidden: true }) }; box.more.addEventListener('pointerdown', () => { if (now?.lesson?.open) now.lesson.skip(); }); box.root = el('section', { id: 'lesson', role: 'status', 'aria-label': 'Lesson' }, box.title, box.tell, box.pips, box.more); document.body.append(box.root); };
  const hand = () => { const F = ctx.fight, h = F.hud, d = document.documentElement.dataset.hand; return d === 'touch' ? 'touch' : h.hand === 'pad' ? 'pad' : h.unlocked || h.hand === 'keys' ? 'keys' : 'mouse'; };
  function write(s) { const L = now.lesson, own = s.key?.(hand(), L), tell = typeof s.tell === 'function' ? s.tell(L) : s.tell, h = hand(), what = s.do === 'thrust' && !L.can('cutR') ? 'cut' : s.do /* before the thrust had a key of its own */, c = CONTROLS.find((x) => x.action === what), key = own && h !== 'touch' ? own : !c ? '' : h === 'touch' ? c.touch ?? c.title : s.do === 'look' ? (h === 'pad' ? 'Right stick' : h === 'keys' ? 'Arrow keys' : 'Mouse') : keyName(what, h); box.hand = h; box.title.textContent = s.title; box.tell.replaceChildren(...(key ? [el('b', { textContent: key }), /^[,.]/.test(tell) ? '' : ' '] : []), tell); box.pips.replaceChildren(...(s.n > 1 ? Array.from({ length: s.n }, () => el('li')) : [])); box.pips.hidden = s.n < 2; box.more.hidden = true; box.root.classList.add('on'); pips(0); }
  const pips = (n) => [...box.pips.children].forEach((e, i) => { e.className = i < n ? (i === n - 1 ? 'now' : 'had') : ''; });
  const shout = (text, cue, hold = 2.6, who = 'Trainer') => { ctx.fight.hud.say(text, { kind: 'word', who, hold }); const r = now?.lesson?.refs?.[0]?.m; ctx.voice?.say?.(cue, { at: r ? [r.head[0], r.head[1], r.head[2]] : null, text }); };
  const word = (cue, gap = 3) => { if (t - (saidAt[cue] ?? -99) < gap) return; const l = LINES.find((x) => x.cue === cue); if (!l) return; saidAt[cue] = t; const list = l.say.filter((x) => x !== l.was); shout((l.was = (list.length ? list : l.say)[Math.floor(Math.random() * (list.length || l.say.length))]), cue, 1.3); };

  // ---- what the lesson tells
  function hear(kind, d) {
    if (!now) return; if (!now.lesson) { now.early.push([kind, d]); return; }
    if (kind === 'step') { write(d.step); const say = typeof d.step.say === 'function' ? d.step.say(now.lesson) : d.step.say; shout(say, d.step.cue, Math.max(2.8, say.length * 0.065)); } else if (kind === 'good') { pips(d.count); ctx.sound?.event?.('ui_mark'); if (d.count >= d.step.n) word('train.good', 1); else if (d.step.foe === 'spar') word('train.hit', 0.5); else if (Math.random() < 0.35) word('train.good', 5); }
    else if (kind === 'fault') { if (d.step.foe === 'spar') word('train.washit', 0.5); else if (d.fails % 3 !== 1) word('train.wrong', 5); } else if (kind === 'remark') { if (t - (saidAt.remark ?? -9) > 2) { saidAt.remark = t; shout(d.text, `${d.step.cue}.remark`, 2.2); } } else if (kind === 'hint') shout(d.step.hint, `${d.step.cue}.hint`, Math.max(3.2, d.step.hint.length * 0.065));
    else if (kind === 'open') { box.more.replaceChildren(el('b', { textContent: { pad: 'Back', touch: 'Tap here' }[hand()] ?? 'Enter' }), ' to leave this for later'); box.more.hidden = false; } else if (kind === 'go' && now.lesson.step?.foe === 'spar') word('train.begin', 1);
    else if (kind === 'done') { now.report = d; now.left = REST; const b = now.more.best; if (!b || d.passed > b.passed || (d.passed === b.passed && d.score > b.score)) now.more.best = d; /* once more cannot take away what he has done */ box.root.classList.remove('on'); if (d.lesson === 'spar') word(d.passed ? 'train.won' : 'train.lost', 0); else word('train.done', 0); if (d.passed) { (had[now.kind] ??= {})[d.lesson] = Math.max(had[now.kind][d.lesson] ?? 0, d.score); keep(); } }
  }
  // wood on flesh and wood on wood: no blood, a dull knock
  function felt(event, me, foe) { return (k, who, d) => { if (k === 'post') { ctx.sound?.event?.('shield', d.at, { gain: 0.55 + 0.3 * d.charge, rate: 1.02 - 0.12 * d.charge }); ctx.fight.view?.kick(0, 0.02, -0.3, 0.55); return; } if (k === 'touch') { event('block', who, { ...d, u: 0, v: 0, say: null }); ctx.sound?.event?.('body', d.at, { gain: 0.6, rate: 1.05 }); return; } event(k, who, d); }; }

  // ---- into the yard and out of it
  const quiet = (on) => { const s = prefs(); ctx.sound?.setVolumes?.({ crowd: on ? 0 : s.crowd }); }; addEventListener('ui-pref', () => { if (now) quiet(true); });
  async function yard() { if (S.place) return S.place; coming ??= import('./place.js').then((m) => m.makePlace(ctx)); try { return (S.place = await coming); } finally { coming = null; } }
  async function run(kind, id, more = {}) {
    if (!ctx.fight || S.busy || !MEN.includes(kind) || !LESSONS.some((l) => l.id === id)) return false; make(); S.busy = true; const wait = el('section', { className: 'leaf', 'aria-label': 'One moment' }, el('h2', { className: 'head', textContent: 'The school' }), el('p', { className: 'line', role: 'status', textContent: 'One moment. They open the gate of the yard.' })); if (!S.place) open(wait, { back: () => {}, keys: [] });
    let P; try { P = await yard(); } catch (e) { console.error('school:', e); S.busy = false; return failed(); } S.busy = false; clear();
    const F = ctx.fight, post = P.posts[0], early = [], was = now; was?.arms?.(); if (was?.more.done && was.more.done !== more.done) was.more.done(was.more.best ?? null); now = { kind, id, more, early, lesson: null, report: null, left: 0 }; P.show(true); quiet(true); F.hud.teaching = false;
    let ok = false; try { ok = F.start(kind, 0, { place: MID, look: Math.atan2(post.x - MID[0], post.z - MID[1]) + 0.35, pause, left, again: () => run(kind, id, more),
      course(a) { const L = new Lesson({ ...a, on: felt(a.on, a.fighters[a.player], a.fighters[1 - a.player]) }, { lesson: lessonOf(id, kind), place: P, post: [post.x, post.z], wait: [-3, 7.5], tell: hear }); now.lesson = L; return L; } }); } catch (e) { console.error('school:', e); }
    if (!ok) { out(); return failed(); } now.arms = arms(ctx, [now.lesson.me, now.lesson.foe], now.lesson.refs[0].m); for (const e of early) hear(...e); early.length = 0; return true;
  }
  // back to where there is a screen, with a word why
  function failed() { if (ctx.fight.mode !== 'off') ctx.fight.leave(); clear(); const node = el('section', { className: 'leaf', 'aria-label': 'The school' }, el('h2', { className: 'head', textContent: 'The school' }), el('p', { className: 'line', textContent: 'He is still being armed. Try again in a moment.' }), el('nav', { className: 'menu-list' }, button('Back', () => close(node), { 'data-first': '' }))); open(node); return false; }
  function out() { now?.arms?.(); now = null; box?.root.classList.remove('on'); S.place?.show(false); quiet(false); if (ctx.fight?.hud) ctx.fight.hud.teaching = true; }
  function left() { const m = now?.more; out(); m?.done?.(m.best ?? null); } // the fight has let go of the men
  function start(kind = prefs().kind) { const l = LESSONS.find((x) => !had[kind]?.[x.id]) ?? LESSONS[0]; return run(kind, l.id); }
  function enter({ kind, name = null, lesson = 'first', done = null }) { return run(kind, lesson, { name, done }); }

  // ---- screens
  function pause() {
    const F = ctx.fight, node = el('section', { id: 'halt', 'aria-label': 'Paused' }), go = (f) => () => { close(node); f(); }, n = now;
    node.append(el('div', { className: 'col' }, el('h1', { className: 'huge', textContent: 'Paused' }), el('nav', { className: 'menu-list', 'aria-label': 'Paused' }, button('Go on', go(F.resume), { className: 'main', 'data-first': '' }), button('Controls', () => import('../ui/settings.js').then((m) => m.settingsScreen('controls'))), button('Settings', () => import('../ui/settings.js').then((m) => m.settingsScreen())), button('Begin this lesson again', go(() => run(n.kind, n.id, n.more))), button('Leave the yard', go(() => { F.leave(); if (!n.more.done) { hush(400); overview(n.kind); } })))));
    open(node, { scene: ['pause', {}], back: go(F.resume), start: go(F.resume), keys: [['take', 'Choose'], ['back', 'Go on']] });
  }
  function after() { // the lesson is over
    const n = now, r = n.report, F = ctx.fight, l = lessonOf(n.id, n.kind), next = LESSONS[LESSONS.findIndex((x) => x.id === n.id) + 1], node = el('section', { id: 'halt', className: 'taught', 'aria-label': l.title }), go = (f) => () => { close(node); f(); }, away = go(() => { F.leave(); if (!n.more.done) { hush(400); overview(n.kind); } });
    const text = n.id === 'spar' ? (r.passed ? 'You touched him three times, before he did it to you.' : 'He was faster today. That is what the wood is for.') : r.score > 0.9 ? 'The trainer nods. You will not hear more than that.' : r.score > 0.6 ? 'It will do. Do it again until you need not think.' : 'You have seen it once. Come back to it.', again = button('Once more', go(() => run(n.kind, n.id, n.more)));
    const list = n.more.done ? [button('Go on', away, { className: 'main', 'data-first': '' }), again] : [r.passed && next ? button(`Next: ${lessonOf(next.id, n.kind).title}`, go(() => run(n.kind, next.id)), { className: 'main', 'data-first': '' }) : null, again, button('Back to the lessons', away), n.id === 'spar' || !next ? button('Into the arena', go(() => { F.leave(); document.getElementById('fight')?.click(); })) : null];
    node.append(el('div', { className: 'col' }, el('h1', { className: 'huge', textContent: r.passed ? 'Enough' : 'Again' }), el('p', { className: 'line', textContent: text }), el('nav', { className: 'menu-list', 'aria-label': 'What next' }, list))); hush(600); open(node, { scene: ['pause', {}], back: away, keys: [['take', 'Choose'], ['back', n.more.done ? 'Go on' : 'The lessons']] });
  }
  function overview(kind = prefs().kind) {
    make(); if (!MEN.includes(kind)) kind = MEN[0]; const line = el('p', { className: 'line', role: 'status' }), men = el('div', { className: 'men', role: 'group', 'aria-label': 'Your man' }), list = el('nav', { className: 'menu-list list', 'aria-label': 'Lessons' }), node = el('section', { className: 'leaf school', 'aria-label': 'The school' }, el('h2', { className: 'head', textContent: 'The school' }), men, list, line);
    const draw = (focus) => { men.replaceChildren(...MEN.map((k) => button(NAME[k], () => pick(k), { 'aria-pressed': String(k === kind) }))); const next = LESSONS.find((l) => !had[kind]?.[l.id]) ?? LESSONS[0]; list.replaceChildren(...LESSONS.map((l) => { const x = lessonOf(l.id, kind), b = button(x.title, () => run(kind, l.id), { data: { line: x.line } }); if (had[kind]?.[l.id]) b.append(el('small', { textContent: 'done' })); if (l === next) b.dataset.first = ''; return b; })); if (focus === 'men') men.children[MEN.indexOf(kind)].focus(); else first(node); };
    const pick = (k, focus = 'men') => { kind = k; setPref('kind', k); draw(focus); scene('choose', { kind: k }); }; node.addEventListener('focusin', (e) => { line.textContent = e.target.dataset.line ?? 'The post and the wooden weapons are attested. The lessons and the words of the trainer are ours.'; }); node.addEventListener('ui-page', (e) => { e.preventDefault(); pick(MEN[(MEN.indexOf(kind) + e.detail + MEN.length) % MEN.length], 'list'); });
    open(node, { scene: ['title', { look: 'man' }], keys: [['take', 'Choose'], ['page', 'Another man'], ['back', 'Back']] }); draw();
  }

  // before the fight reads its keys
  ctx.updates.unshift((dt) => { if (!now?.lesson || !ctx.fight?.on || ctx.fight.paused) return; t += dt; const L = now.lesson, K = ctx.fight.input; if (L.step?.foe !== 'spar') for (const k of ['KeyY', 'PadBack']) if (K.has(k)) { if (k === 'PadBack' && L.open && !now.report) L.skip(); K.keys.delete(k); K.tapped.delete(k); } /* nobody gives in to a post */ if (L.open && !now.report && K.has('Enter', 'NumpadEnter')) L.skip(); if (!now.report && L.step && box.hand !== hand()) { const c = L.count; write(L.step); pips(c); if (L.open) hear('open', { step: L.step }); } if (now.report && (now.left -= dt) < 0) { now.left = 1e9; ctx.fight.pause(after); } });
  return S;
}
