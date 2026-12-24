// The pause of a bout and the end of a bout. The painted letters are in letters.js: V vicit, M missus, P periit, results beside names in graffiti at Pompeii (CIL IV 2508 and others). A draw has no letter there; "stantes missi" is later.
import { $, el, open, close, keys, first, sound, calm, button, prefs, hush, top, game } from './kit.js';
import * as record from './record.js';
import { letter, writeLetter, plaster } from './letters.js';
export { letter, writeLetter };

// ---- pause of a bout. act: { resume, again, leave }
export function pauseScreen(act) {
  const node = el('section', { id: 'halt', 'aria-label': 'Paused' }), go = (name) => { close(node); act[name](); }, legend = [['take', 'Choose'], ['back', 'Resume']]; let asking = '', coming = false;
  const page = async (tab) => { if (coming) return; coming = true; try { const m = await import('./settings.js'); if (top() === node) m.settingsScreen(tab); } catch (e) { console.error('Settings:', e); } coming = false; }; // the file may come late: by then the bout may be running again
  const show = (title, line, list) => node.replaceChildren(el('div', { className: 'col' }, el('h1', { className: 'huge', textContent: title }), line ? el('p', { className: 'line', textContent: line }) : null, el('nav', { className: 'menu-list', 'aria-label': title }, list)));
  const list = () => { asking = ''; legend[1][1] = 'Resume'; show('Paused', null, [button('Resume', () => go('resume'), { className: 'main', 'data-first': '' }), button('Controls', () => page('controls')), button('Settings', () => page()), game()?.fight?.opts?.done ? null : button('Restart bout', () => ask('again'), { 'data-ask': 'again' }), button('Leave bout', () => ask('leave'), { 'data-ask': 'leave' })]); };
  function ask(what) { asking = what; legend[1][1] = 'Cancel'; show(what === 'leave' ? 'Leave bout?' : 'Restart bout?', what === 'leave' && game()?.fight?.opts?.done && game()?.fight?.me?.gaveUp ? 'You’ve surrendered. Leaving now records a loss and may end your career.' : 'This bout won’t count towards your record.', [button('Cancel', stay, { className: 'main', 'data-first': '' }), button(what === 'leave' ? 'Leave bout' : 'Restart bout', () => go(what))]); keys(); first(node); }
  function stay() { const from = asking; list(); keys(); node.querySelector(`[data-ask=${from}]`).focus({ preventScroll: true }); }
  list(); import('./settings.js').catch(() => { /* asked for again when it is needed */ }); sound('open'); return open(node, { scene: ['pause', {}], back: () => (asking ? stay() : go('resume')), start: () => go('resume'), keys: legend });
}

// ---- what happened. play.js may pass a whole story, half of one or none: what is missing is read from the bout itself, then from its words. Death weighs most: whatever says that he died is believed.
const PLAIN = [[/\breleased alive\b/g, 'let go alive'], [/\breleased\b/g, 'let go'], [/\bThe house\b/g, 'The crowd'], [/\bthe house\b/g, 'the crowd']], plain = (t) => PLAIN.reduce((s, [a, b]) => s.replace(a, b), t ?? '');
export function gather(o) { // { me, foe, level, time, blows, winner: 'me' 'foe' null, or undefined when nobody knows, how, released, share, dead, key }
  const F = game()?.fight, live = F?.bout && F.mode === 'over' ? F.bout : null, r = live?.result ?? null, s = o.story ?? {}, words = `${o.title ?? ''} ${o.text ?? ''}`, n = live?.player, any = (...l) => l.find((v) => v !== undefined && v !== null);
  const side = (w) => (w === null || w === undefined ? w : w === 'me' || w === 'foe' ? w : typeof w === 'number' ? (n === undefined ? undefined : w === n ? 'me' : 'foe') : w === F?.me ? 'me' : w === F?.foe ? 'foe' : undefined), told = /\b(won)\b/i.test(o.title) ? 'me' : /\b(lost|died)\b/i.test(o.title) ? 'foe' : /\b(both|draw)\b/i.test(o.title) ? null : undefined;
  let winner = [side(s.winner), r ? side(r.winner) : undefined, told].find((v) => v !== undefined); const hows = [s.how, r?.how].filter(Boolean); if (winner === undefined && (r?.draw || hows.some((h) => /^(draw|house|time|together)$/.test(h)))) winner = null;
  const kill = side(any(s.killed, r?.killed)); if (kill === 'me' || (!kill && /\byou died\b/i.test(words))) winner = 'foe'; else if (kill === 'foe') winner = 'me';
  const spared = !kill && (s.spared === true || r?.spared === true || hows.includes('spared') || /did not strike|led away alive/i.test(words)), refused = s.released === false || r?.released === false || /\b(refused|did not let|not released|not let go)\b/i.test(words), dead = winner !== null && winner !== undefined && !spared && (!!kill || hows.includes('killed') || refused || /\byou died\b/i.test(words));
  const named = words.match(/\b(murmillo|thraex|secutor|retiarius|hoplomachus)\b/i)?.[1].toLowerCase(), foe = any(s.foe, live && F.foe?.man?.kind, named), kind = any(s.me, live && F.me?.man?.kind, prefs().kind, foe && (record.FOE[foe] ?? 'murmillo')) ?? null, how = dead ? 'killed' : spared ? 'spared' : [live?.how, ...hows].find((h) => h && h !== 'draw') ?? null;
  return { me: kind, foe: any(foe, record.FOE[kind]) ?? null, level: any(s.level, prefs().level, 0), time: any(s.time, r?.fought, null), blows: Array.isArray(s.blows) ? s.blows : [], counted: Array.isArray(s.blows), winner, how, reason: [s.reason, r?.reason, live?.how, ...hows].find((h) => h && !/^(draw|killed|spared|beaten)$/.test(h)) ?? null, share: any(s.share, r?.share, null), dead, key: live ?? o.story ?? o };
}
export function marks(s) { return s.winner === 'me' ? ['V', s.dead ? 'P' : 'M'] : s.winner === 'foe' ? [s.dead ? 'P' : 'M', 'V'] : ['S', 'S']; } // [yours, his]; S is a value in the code only

// Report a recorded wound without claiming it decided the bout.
const part = (what, kind) => { const net = kind === 'retiarius'; return { head: 'head', neck: 'neck', chest: 'chest', belly: 'belly', armR: net ? 'right arm' : 'sword arm', handR: 'right forearm', armL: net ? 'left arm' : 'shield arm', handL: 'left forearm', thighL: 'left thigh', thighR: 'right thigh', shinL: 'left shin', shinR: 'right shin' }[what] ?? null; }; // null: nobody knows where
export function tell(o, s = gather(o), opponent = 'Your opponent') {
  if (s.winner === undefined) return plain(o.text);
  const target = opponent === 'Your opponent' ? 'your opponent' : opponent;
  if (s.winner === null) return `You and ${target} both survived.`;
  const won = s.winner === 'me', loser = won ? opponent : 'You', winner = won ? 'You' : opponent, victim = won ? target : 'you';
  const order = won ? `The emperor ordered you to kill ${target}.` : 'The emperor ordered your execution.';
  if (s.how === 'spared') return `${order} ${winner} refused to strike.`;
  const fate = s.dead ? order : `The emperor spared ${victim}.`;
  if (s.reason === 'would not fight') return `${loser} refused to fight. ${fate}`;
  if (s.reason === 'gave in') return `${loser} surrendered. ${fate}`;
  const wound = s.blows.filter(b => b && b.who === s.winner && b.wound > 7 && b.line !== 'bash' && !b.death && !(s.dead && b.what === 'neck' && b.wound > 60))
    .reduce((best, b) => b.wound > (best?.wound ?? 0) ? b : best, null);
  const where = wound && part(wound.what, won ? s.foe : s.me);
  if (!where) return fate;
  const blow = /^cut/.test(wound.line) ? 'slashed' : /^(over|low|thrust)$/.test(wound.line) ? 'stabbed' : 'struck';
  const prep = blow === 'slashed' ? 'across' : 'in';
  const ruling = won && !s.dead ? 'The emperor spared your opponent.' : fate;
  return `${winner} ${blow} ${victim} ${prep} the ${where}. ${ruling}`;
}
const MEANS = { V: 'won', M: 'lost, spared', P: 'died', S: 'draw, both spared' };
const written = new WeakMap(); // each bout goes into the record once, whatever is shown twice
function enter(s, mark, foeMark, name) { const known = s.me && s.foe && s.winner !== undefined; if (!known) return null; if (written.has(s.key)) return written.get(s.key); const was = record.of(s.me), R = { name, fights: was.fights + 1, wins: was.wins + (mark === 'V'), marks: [...was.marks, mark] }; written.set(s.key, R); record.add({ me: s.me, foe: s.foe, level: s.level, mark, foeMark, name, time: Math.round(s.time ?? 0) }); return R; }

// o: { title, text, why, next, story }. act: { next, again, choose, leave }. story: { me, foe, level, time, blows: [{ t, who, line, what, wound }], how, winner: 'me' | 'foe' | null, released, share }, all of it may be missing
// o.camera false: the camera stays where it is. o.career { go(), label, lines, foe }: one way on instead of a new bout, two short lines instead of the tally, and nothing is written into the record of single bouts.
// First the letter, alone. Then the names, one short text, and last what can be done; that takes no press until it has been seen.
export function overScreen(o, act) {
  const s = gather(o), [mark, foeMark] = marks(s), draw = mark === 'S', dead = mark === 'P'; let foe = null; try { if (s.me && s.foe) foe = record.opponent(s.me, s.level, s.foe); } catch { /* he stays without a name */ }
  const C = o.career ?? null, R = C ? null : enter(s, mark, foeMark, foe?.name) /* the career keeps its own record */, name = C?.foe ?? R?.name ?? foe?.name ?? null, title = s.winner === undefined ? 'Bout over' : draw ? 'Draw' : mark === 'V' ? 'You won' : dead ? 'You died' : 'You lost', text = tell(o, s, name ?? 'Your opponent');
  const him = s.winner === undefined ? '' : [name ?? 'Your opponent', s.foe].filter(Boolean).join(' · '), L = el('canvas', { className: 'letter' }), ground = plaster(el('canvas'), mark.charCodeAt(0)); ground.className = 'ground';
  const go = (what) => () => { close(node); if (what === 'choose' && !act.choose) { act.leave(); $('fight')?.click(); } else act[what](); }, put = (words, what, props) => button(words, go(what), { disabled: true, ...props });
  const acts = C ? [button(C.label ?? 'Continue', () => { close(node); C.go(); }, { disabled: true, className: (C.label ?? '').length > 14 ? 'main long' : 'main' }), put('Main menu', 'leave')] : [o.next && act.next ? put(o.next, 'next', { className: 'main' }) : null, put('Fight again', 'again', { className: o.next && act.next ? '' : 'main' }), put('Change gladiator', 'choose'), put('Main menu', 'leave')].filter(Boolean);
  const count = R && `${R.fights} ${R.fights === 1 ? 'bout' : 'bouts'} · ${R.wins} ${R.wins === 1 ? 'win' : 'wins'}`;
  const tally = C?.lines?.length ? el('div', { className: 'tally' }, C.lines.slice(0, 2).map((t) => el('span', { textContent: t }))) : R && el('div', { className: 'tally' }, el('span', { textContent: count }), el('span', { className: 'marks', role: 'img', 'aria-label': `Results: ${R.marks.slice(-12).map((m) => MEANS[m]).join('; ')}` }, R.marks.slice(-12).map((m) => letter(m, 30)))), news = el('p', { className: 'told', role: 'status' });
  const node = el('section', { id: 'verdict', className: mark, 'aria-label': 'The end of the bout' }, el('div', { className: 'dusk' }), el('div', { className: 'col' },
    el('div', { className: 'wall' }, ground, s.winner === undefined ? null : L, el('div', { className: 'names part' }, el('h1', { className: 'head', textContent: title }), him ? el('p', { className: 'him' }, draw ? null : letter(foeMark, 40), el('span', { textContent: him })) : null)),
    el('div', { className: 'part' }, el('p', { className: 'line', textContent: text }), tally), el('nav', { className: 'menu-list part', 'aria-label': 'What next' }, acts[0], el('div', {}, acts.slice(1)))), news);
  const legend = [], parts = [...node.querySelectorAll('.part')], born = performance.now(); const gone = new AbortController(); let quick = calm(), timer = 0, end = null, writing = null, ready = false;
  const wait = (ms) => new Promise((r) => { end = r; timer = setTimeout(r, quick ? 0 : ms); }), skip = () => { if (quick || performance.now() - born < 1200) return; quick = true; node.classList.add('now'); clearTimeout(timer); end?.(); writing?.finish(); };
  open(node, { scene: o.camera === false ? ['walk', {}] /* the camera stays with whoever has it */ : ['end', { mark }], keys: legend, back: () => (ready ? go('leave')() : skip()), start: skip, closed: () => gone.abort() }); hush(1200); // who is still striking when the bout ends skips nothing
  node.addEventListener('ui-any', (e) => { if (ready) return; e.preventDefault(); skip(); }); node.addEventListener('pointerdown', () => ready || skip());
  (async () => {
    if (quick) node.classList.add('now'); await wait({ V: 600, M: 800, P: 1500, S: 700 }[mark]); /* a win is written at once, a death waits */
    if (s.winner !== undefined) { writing = writeLetter(L, mark, { ms: quick ? 0 : { V: 1100, M: 1700, P: 2400, S: 3600 }[mark], stroke: (i) => (!draw || i % 4 === 0) && !quick && sound('mark') }); await writing; writing = null; await wait({ V: 900, M: 1000, P: 1700, S: 900 }[mark]); }
    if (!node.isConnected) return; news.textContent = [`${title}.`, him && `${him}.`, text, count].filter(Boolean).join(' '); parts[0].classList.add('on'); await wait(dead ? 1100 : 650); parts[1].classList.add('on');
    const mine = R && tally.querySelector('.marks canvas:last-child'); if (mine) { await wait(dead ? 1000 : 750); if (!node.isConnected) return; mine.classList.add('set'); if (!quick) sound('mark'); } await wait(dead ? 700 : mine ? 500 : 900); /* last of all his own row gets its new letter */ if (!node.isConnected) return;
    ready = true; const seen = performance.now(); let still = seen + (quick ? 850 : 1000); hush(still - seen);
    for (const e of ['keyup', 'pointerup', 'ui-up']) document.addEventListener(e, () => { const now = performance.now(); if (now < still && now < seen + 4000 && node.isConnected) { still = now + 700; hush(700); } }, { signal: gone.signal }); /* somebody still hammering a key has not read it yet: wait until the hand rests */ parts[2].classList.add('on'); for (const b of acts) b.disabled = false; legend.push(['take', 'Choose'], ['back', 'Main menu']); keys(); if (top() === node) first(node);
  })(); return node;
}
