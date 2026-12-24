// Spoken Latin: picks a wording, lets it come from a man's head, keeps speakers from talking over each other and tells the subtitles.
//   ctx.voice.say(cue, { at, as, text, delay, force, fill, to, when, needs, n })   one line; returns { id, la, en, time, stop() } or null
//     at: [x, y, z], or a function that gives it, so that the voice follows a man who walks; missing or null: the usual place of the speaker, or the listener's own head
//     text: the English line that already stands on the screen. The Latin of exactly that line is said (its field `text` in the script), or nothing
//     A field `kinds` of a line: only for a man of these types; opts.kind says which man, otherwise it is the player's (scutum or parma)
//     to: who is spoken to, where it matters (winner, loser, other, a kind of gladiator). when: what is special (draw, yielded, run, win, 'grave wound', 'retiarius runs', 'last pair of the day'). needs: what he has (shield, net). n: a number
//     max: seconds it may last at most; only versions that fit are taken, or nothing. For the crowd that is until the last stand is silent. words: how many words at most
//     near: for the crowd, a list of [x, y, z]; the stands closest to them say it. crowd.count without n: counts from one for as long as max allows
//     fill, for herald.pair, .won, .draw, .mercy, .sword, career.record and career.died: { names, kinds, cards }, each { me, foe } or [first, second], a card [fights, wins] before today; or { name, kind, card } for one man. For career.died the last fight is counted too
//   ctx.voice.time(cue, { text, fill })   the longest version in seconds, before it is said
//   ctx.voice.prepare(group)   reads the lines of 'fight', 'herald', 'school' or 'career' into memory a little before they are needed; the first word of a group asked for without that may come late or not at all
//   ctx.voice.listen(f)        f({ id, cue, who, name, la, en, time, near, shown, replaces }) when a line starts, f(null) when nobody speaks any more; returns a function that ends it. near: within NEARBY metres
//     shown: this very line stands on the screen already. replaces: kind of the bout event (warn, stop, begin ...) whose text on the screen this line stands for, or null
//   ctx.voice.on(kind, who, data, bout)   what happens in a bout, told by play.js; course.js decides what is said
//   ctx.voice.subtitles        'both', 'en' or 'off'; the setting `subtitles` of ctx.fight.settings goes first
// The recordings: store.js. A line has: cue, who, la, en, grade, takes: [[file, at, dur, voice]], the last only where several men have recorded the line; and if the script has them:
//   voice (to choose by opts.as), text, to, when, needs, kinds, joins, not (names it never follows), solo (one man in the house), and name, kind or n for the pieces of the herald, all as in tools/voice/script.json
// Without recordings, or before the first click, everything here does nothing. All numbers are S (assumed).
import { makeStore, groupOf } from './store.js';
import { makeCourse, most } from './course.js';
import { makeSamples } from './samples.js';

const GAIN = { speak: 1.25, shout: 2.25, crowd: 1.65 }, REF = { speak: 6, shout: 12, crowd: 26 }, ORDER = 1.58; // the clips have -20 dBFS; metres of full strength; an order of the referee is 4 dB louder
const DULL = { secutor: 3200, murmillo: 5200, provocator: 5200, thraex: 5600, hoplomachus: 5600, retiarius: 18000 }; // S  Hz above which his helmet keeps the voice in: small round holes, a grille, no helmet
const CROWD = { wait: [0.2, 0.5], stands: [2, 3], rate: 0.04, spread: [9, 8], over: 0.8, count: 0.15, together: 0.35 }; // seconds after the roar of the house, from so many stands, how much their speed differs, metres round the middle of a stand; over: how much longer than its recording a call of theirs may sound, all that together; count: between two numbers; together: when they count they keep time, and wait only so much of this
const HERALD = [0, 1.72, -20.5], BOX = [0, 9.6, -29]; // S  he stands below the emperor's box, at the north side of the sand; the mouth of the emperor or his man
const JOIN = { piece: 0.12, man: 0.5, result: 0.05, most: 4.5 }; // seconds between the pieces of what the herald calls out, before the second man, and between a name and what became of him; the longest he may speak about one man
const NEARBY = 12, CUT = 0.09, SOUND = 343, LATE = 2; // metres; seconds in which a voice that is cut off fades; metres a second; seconds a line on the screen waits for its recording
const RANK = { referee: 5, herald: 4, editor: 4, trainer: 3, doctor: 3, attendant: 3, comrade: 3, guest: 3, crowd: 2, me: 1, gladiator: 1 }, OVER = new Set(['referee', 'herald', 'editor']); // who may cut off whom; nobody else speaks while one of OVER does
const STAYS = /^(ref|herald|editor|train|gate)\./; // these too keep one voice for a whole bout
const ORDERS = /^ref\.(begin|stop|apart|run|attack|foul|hold|resume|free|draw)$/;
// The first roar after the decision is the loudest. Only the crowd bed eases back.
const underSpeech = (cue) => {
  if (/^crowd\.(count|praise)$/.test(cue)) return 0.23;
  if (/^herald\./.test(cue)) return 0.32;
  if (/^ref\.(free|draw)$|^crowd\.(iugula|missum)$/.test(cue)) return 0.4;
  if (/^ref\./.test(cue)) return 0.55;
  if (/^(crowd|foe)\./.test(cue)) return 0.7;
  return 1;
};
const TITLE = { referee: 'Referee', herald: 'Herald', trainer: 'Trainer', doctor: 'Doctor', gladiator: 'Gladiator', editor: 'Imperial official', crowd: 'Crowd', attendant: 'Attendant', comrade: 'Comrade', guest: 'Guest', me: 'You' };

const rand = (a, b) => a + Math.random() * (b - a), any = (l) => l[(Math.random() * l.length) | 0], shuffle = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
export const plain = (la) => la.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/j/g, 'i').replace(/J/g, 'I'); // on the screen without the signs for long vowels
const keyOf = (v) => plain(String(v ?? '')).toLowerCase().trim(), bare = (s) => s.trim().replace(/[\s.,;:!?]+$/, ''), small = (t) => t[0].toLowerCase() + t.slice(1), big = (t) => t[0].toUpperCase() + t.slice(1);
const longest = (l) => l.takes.reduce((n, t) => Math.max(n, t[2]), 0), says = (l, { text, lineId }) => lineId ? l.id === lineId : (Array.isArray(l.text) ? l.text.includes(text) : l.text === text);
const whenOf = (l) => l.when ?? (l.cue === 'foe.taunt' && /\bfugis\b/i.test(plain(l.la)) ? 'run' : undefined); // "why do you run from me" is only for a man who runs, whatever the script says

export function makeVoice(ctx) {
  const store = makeStore(), { lines, ready } = store; let clock = 0, lastEnd = -99, shown = null, box = null, soon = null, taught = false; const bags = {}, wasLine = {}, wasTake = {}, live = new Set(), plans = [], ears = new Set(), cast = {}, spoken = []; // soon: a line on the screen whose recording is still being read; spoken: when the last lines began
  const mixer = () => { const m = ctx.sound?.mixer; return m && m.ac.state === 'running' ? m : null; }, now = () => mixer()?.ac.currentTime ?? 0;
  const opponent = () => ctx.fight?.bout?.names?.foe ?? ctx.fight?.opts?.names?.foe;
  const lesson = () => !!ctx.school?.now || !!ctx.fight?.bout?.lesson; // the yard of the school has no audience

  // ---- which wording: a bag that is emptied before it is filled again, and never the same words twice in a row
  function draw(cue, fits, bag = cue) {
    const list = lines(cue).filter((l) => ready(l) && fits(l)); if (!list.length) return null; const was = wasLine[cue], ok = (l) => fits(l) && ready(l) && (l.la !== was || list.every((q) => q.la === was));
    let b = (bags[bag] ??= []), i = b.findIndex(ok); if (i < 0) { b = bags[bag] = shuffle(list.slice()); i = b.findIndex(ok); } const l = b.splice(i, 1)[0]; wasLine[cue] = l.la; return l;
  }
  const room = (cue, o) => (o.max ?? Infinity) - (cue === 'crowd.count' || (cue === 'crowd.praise' && o.together) ? CROWD.over * 0.6 : cue.startsWith('crowd.') ? CROWD.over : 0); // for the recording itself
  const spokenBy = (l) => l.takes.map((t) => t[3] ?? l.voice), by = (l, v, max) => spokenBy(l).some((q, i) => (!v || !q || q === v) && l.takes[i][2] <= max && store.sound(l.takes[i][0]));
  const take = (l, not = [], v = null, most = Infinity) => { const list = l.takes.filter((t) => store.sound(t[0]) && t[2] <= most && !not.includes(t) && (!v || !t[3] || t[3] === v)); if (!list.length) return null; const fresh = list.filter((t) => t !== wasTake[l.id]), t = any(fresh.length ? fresh : list); wasTake[l.id] = t; return t; };
  // What the script says a line is for. A line that needs something special is only taken when that is so; for a draw, and for a man who runs, only those made for it, if there are any.
  function suitsMoment(cue, o) {
    const when = [o.when ?? []].flat(), only = when.find((w) => (w === 'draw' || (w === 'run' && cue === 'foe.taunt')) && lines(cue).some((l) => whenOf(l) === w && ready(l))), kind = ctx.fight?.me?.man.kind, most = room(cue, o);
    return (l) => { const w = whenOf(l); if (!l.takes.some((t) => t[2] <= most) || (o.words && l.la.trim().split(/\s+/).length > o.words)) return false; return (only ? w === only : !w || when.includes(w)) && (!l.needs || l.needs === o.needs) && fitsKind(l, o) && (!l.to || (o.to ? l.to === o.to : l.to === 'winner' || l.to === kind)) && (o.n === undefined || l.n === undefined || l.n === o.n); };
  }
  const fitsKind = (l, o) => { const k = o.kind ?? ctx.fight?.me?.man.kind; return !l.kinds || !k || l.kinds.includes(k); };
  // A man keeps his voice for a whole bout, and the other man, whose name is known, whenever he comes again. as: foe, me, a kind of gladiator, or the voice itself
  // Gives the voice, null if it does not matter, or 'none': a man does not go on in the voice of another.
  function voiceOf(cue, as) {
    if (!as) return null; const names = [...new Set(lines(cue).flatMap(spokenBy).filter(Boolean))].sort(), kind = as === 'me' ? ctx.fight?.me?.man.kind : as === 'foe' ? ctx.fight?.foe?.man.kind : as, own = names.find((n) => n === as) ?? names.find((n) => n === kind || n.split(/[^a-z]+/).includes(kind)); if (own) return own;
    if (as === 'me' && names.length) return 'none';
    if (as !== 'foe' && names.length < 2) return null;
    if (as === 'foe' && !names.some((n) => n !== 'me')) return 'none';
    if (cast[as]) return names.includes(cast[as]) ? cast[as] : 'none'; const other = cast[as === 'me' ? 'foe' : 'me'], free = names.filter((n) => n !== 'me' && n !== other), called = as === 'foe' ? opponent() : null;
    return (cast[as] = called && free.length ? free[[...called].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % free.length] : any(free) ?? names[0]);
  }

  // ---- where he is
  const three = (p) => (Array.isArray(p) ? p : p.x !== undefined ? [p.x, p.y, p.z] : [p[0], p[1], p[2]]), ear = () => { const h = mixer().head; return [h.x, h.y - 0.1, h.z]; };
  const place = (who, at, cue) => { const f = typeof at === 'function' ? at : at ? () => at : groupOf(cue) === 'career' ? ear : who === 'herald' ? () => HERALD : who === 'editor' ? () => BOX : ear; return () => three(f() ?? ear()); };
  const helmet = (who, as) => { const F = ctx.fight, k = as === 'me' || who === 'me' ? F?.me?.man.kind : as === 'foe' ? F?.foe?.man.kind : as ?? (who === 'gladiator' ? F?.foe?.man.kind : null); return who === 'gladiator' || who === 'me' ? DULL[k] ?? 18000 : 18000; };
  const mine = () => { const m = ctx.fight?.me?.man, h = mixer().head; return m ? [h.x + Math.sin(m.yaw) * 0.15, h.y - 0.1, h.z + Math.cos(m.yaw) * 0.15] : [h.x, h.y - 0.1, h.z]; }; // just before his own face

  // ---- to say it. o may also hold: say (words for the subtitle), replaces, polite (does not cut off the referee, the herald or the emperor)
  const clash = (a, b) => a.speaker === b.speaker || OVER.has(a.who) || OVER.has(b.who) || (a.who === 'crowd') === (b.who === 'crowd'); // the house may shout while a gladiator says something
  function start(cue, l, parts, o) { // parts: [[line, seconds of silence before it]]
    const m = mixer(), who = o.as === 'me' && l.who === 'gladiator' ? 'me' : l.who, crowd = who === 'crowd', me = { cue, who, speaker: crowd ? 'crowd' : who === 'gladiator' ? `gladiator ${o.as ?? 'foe'}` : who, rank: RANK[who] ?? 1, handles: [], line: null }, force = o.force ?? !!o.text; // the words on the screen have changed, so the old ones end
    for (const q of live) if (clash(me, q) && !(force && q.speaker === me.speaker) && (me.rank <= q.rank || (o.polite && OVER.has(q.who)))) return null;
    const list = []; let t = Math.max(0, o.delay ?? 0); for (const [q, gap] of parts) { const k = take(q, [], o.voice, room(cue, o)); if (!k) continue; t += list.length ? gap : 0; list.push([k, t, q]); t += k[2]; } if (!list.length) return null;
    for (const q of [...live]) if (clash(me, q)) end(q, q.who === 'crowd' ? 0.4 : CUT);
    const at0 = m.ac.currentTime, far = (p) => Math.hypot(p[0] - m.head.x, p[1] - m.head.y, p[2] - m.head.z), fire = ([f, at, dur], pos, gain, rate, delay, ref, dull) => { const s = store.sound(f); return m.fire(s.b, pos, gain, rate, delay, Math.max(0, at + s.shift), dur, ref, dull, 'voice'); }; let lag;
    if (crowd) lag = choir(m, list, fire, me, far, o); else {
      const at = (me.at = place(who, o.at, cue)), p = at(), loud = who === 'herald' && groupOf(cue) !== 'career' ? 'shout' : 'speak'; lag = far(p) / SOUND;
      for (const [k, d] of list) me.handles.push(fire(k, p, GAIN[loud] * (ORDERS.test(cue) ? ORDER : 1), 1, d, REF[loud], helmet(who, o.as)));
    }
    me.from = at0 + (o.delay ?? 0) + lag; me.until = at0 + (me.last ?? t + lag); const F = ctx.fight, p = me.at?.(), kind = o.as === 'foe' || !o.as ? F?.foe?.man.kind : o.as, fill = o.fill ?? {}, name = who === 'gladiator' ? fill.name ?? opponent() ?? (kind ? big(kind) : TITLE.gladiator) : TITLE[who] ?? '';
    me.line = { id: l.id, cue, who, name, la: plain(o.say?.la ?? l.la), en: o.say?.en ?? (o.lineId ? l.en : o.text ?? l.en), time: t - (o.delay ?? 0), near: !!p && far(p) < NEARBY, shown: !!o.text, replaces: o.replaces ?? null };
    const second = cue === 'herald.pair' && list.find(([, , q]) => q.id === 'herald.side.second');
    live.add(me); balance(); spoken.push(clock); return { secondAt: second ? second[1] + lag : undefined, id: l.id, la: me.line.la, en: me.line.en, time: me.until - at0, stop: () => end(me) };
  }
  // The same words from two or three stands, each another recording of them, a little apart in time. list: one line, or several in a row (counting)
  function seat(m, i) {
    const c = m.stands[i].at, [dx, dy] = CROWD.spread;
    const p = [c.x + rand(-1, 1) * dx, c.y + rand(-0.4, 1) * dy, c.z + rand(-1, 1) * dx];
    // A wide spread can put the mouth under the stone steps. Use a visible row of the same stand.
    const stand = m.place.stands[i];
    if (stand.to && m.place.blocked(m.head, m.o.set(...p), 1.5)) {
      const clear = stand.to.find((q) => !m.place.blocked(m.head, q, 1.5));
      if (clear) return three(clear);
    }
    return p;
  }
  function choir(m, list, fire, me, far, o) {
    const off = (i) => Math.min(...o.near.map((p) => Math.hypot(p[0] - m.stands[i].at.x, p[2] - m.stands[i].at.z))), most = room(me.cue, o);
    const used = list.map(([k]) => k), stands = shuffle(m.place.stands.map((s, i) => i)).sort((a, b) => (m.place.stands[b].open > 0) - (m.place.stands[a].open > 0) || (o.near ? off(a) - off(b) : 0)), n = list[0][2].solo ? 1 : CROWD.stands[0] + ((Math.random() * (CROWD.stands[1] - CROWD.stands[0] + 1)) | 0); let first = 9, last = 0;
    for (let i = 0; i < n; i++) {
      const p = seat(m, stands[i]), wait = (rand(...CROWD.wait) + 0.12 * i) * (list.length > 1 || o.together ? CROWD.together : 1), lag = far(p) / SOUND, gain = GAIN.crowd / Math.sqrt(n) * rand(0.85, 1.1), rate = 1 + rand(-1, 1) * CROWD.rate;
      for (const [k, t, l] of list) { const q = i ? take(l, used, null, most) : k; if (!q) continue; used.push(q); first = Math.min(first, wait + lag); last = Math.max(last, t + wait + q[2] / rate + lag); me.handles.push(fire(q, p, gain, rate, t + wait, REF.crowd, 18000)); }
    }
    me.last = last; return first;
  }
  function balance() {
    let keep = 1;
    for (const q of live) keep = Math.min(keep, underSpeech(q.cue));
    ctx.sound?.mixer?.speech?.(keep);
  }
  function end(q, fade = CUT) { if (!live.delete(q)) return; for (const h of q.handles) h.stop(fade); done(q); }
  function done(q) { balance(); if (q.told) { lastEnd = clock; if (shown === q) { shown = null; tell(null); } } }

  const assembled = (cue) => /^herald\.(pair|won|draw)$/.test(cue) && (store.has('herald.name') || store.has('herald.kind'));
  // The herald's full retirement announcement also fits the award on the sand.
  // In the school yard the trainer can give the same order as in a lesson.
  const source = (cue) => {
    if (store.has(cue)) return cue;
    if (cue === 'herald.sword') return 'career.sword';
    if (cue === 'career.trainer') return 'train.ready';
    if (cue === 'career.order') return 'editor.refuse';
    if (cue === 'career.record') return store.has('herald.name') ? 'herald.name' : 'herald.kind';
    return cue;
  };
  function pending(cue, m) {
    const names = cue === 'career.record' ? ['herald.name', 'herald.kind', 'herald.fights', 'herald.wins']
      : cue === 'career.died' ? [cue, ...['before', 'name', 'fights', 'after'].map(k => cue + '.' + k)]
      : [source(cue)];
    return store.pending(m.ac, m.ac.currentTime, names);
  }
  function say(cue, o = {}) {
    try {
      const m = mixer(), career = groupOf(cue) === 'career', wait = o.text || career;
      if (wait) soon = null;
      if (career) silence((q) => groupOf(q.cue) === 'career');
      if ((cue.startsWith('crowd.') && lesson()) || (o.as === 'me' && /^foe\.(?!yield$)/.test(cue))) return null; // his own man says nothing for him, but that he gives in
      if (!store.asked && wait) store.open();
      if (store.index && !store.has(source(cue)) && !(o.fill && assembled(cue))) return null;
      // The first click also creates the audio context. A newer screen cancels this request.
      if (wait && (!m || pending(cue, m))) {
        soon = { cue, o, left: career ? 6 : LATE }; return null;
      }
      if (!m) return null;
      // Decode the attendant before the larger herald banks. The entrance
      // retries on each step, so never queue a line past a skip.
      if (cue.startsWith('gate.') && store.index && pending(cue, m)) return null;
      if (!wait) store.want(groupOf(source(cue)), now());
      return store.index ? speak(cue, o) : null;
    } catch (e) { console.warn('voice:', cue, e); return null; }
  }
  function speak(cue, o) {
    const recorded = source(cue);
    if (cue === 'crowd.count' && o.n === undefined) return count(cue, o);
    if (cue === 'career.record') return record(cue, o);
    if (o.fill && cue === 'career.died') return died(cue, o); if (recorded === cue && o.fill && cue.startsWith('herald.')) return announce(cue, o);
    const voice = o.text ? null : voiceOf(recorded, o.as ?? (STAYS.test(cue) ? cue.split('.')[0] : null));
    const fit = o.text ? (l) => says(l, o) && fitsKind(l, o) : suitsMoment(cue, o);
    const was = wasLine[recorded], l = draw(recorded, (q) => by(q, voice, room(cue, o)) && fit(q) && (!o.lineId || q.id === o.lineId));
    const h = l && start(cue, l, [[l, 0]], { ...o, voice });
    if (l && !h) { wasLine[recorded] = was; bags[recorded].push(l); } return h; // somebody else is speaking: it was not said
  }

  // "Unus! Duo! Tres!"
  function count(cue, o) {
    const all = [], most = room(cue, o); for (let n = 1, t = 0; ; n++) { const l = lines(cue).find((q) => q.n === n && ready(q)); if (!l || (t += longest(l) + (n > 1 ? CROWD.count : 0)) > most) break; all.push([l, n > 1 ? CROWD.count : 0]); }
    return all.length ? start(cue, all[0][0], all, { ...o, say: { la: all.map(([l]) => l.la).join(' '), en: all.map(([l]) => l.en).join(' ') } }) : null;
  }

  // ---- what is put together from pieces, each a line of its own
  const pieces = (cue, v) => { if (v === undefined || v === null || v === '') return []; const k = keyOf(v); return lines(cue).filter((q) => keyOf(q.name ?? q.kind ?? q.n ?? q.id.split('.').pop()) === k); }, piece = (cue, v) => { const l = pieces(cue, v).filter(ready); return l.length ? any(l) : null; };
  const men = (f) => { const two = (v, a, b) => (Array.isArray(v) ? v : v ? [v.me, v.foe] : [a, b]), names = two(f.names, f.name, f.foe), kinds = two(f.kinds, f.kind, f.foeKind), cards = two(f.cards, f.card); return [0, 1].map((i) => ({ name: names[i], kind: kinds[i], card: cards[i] ?? [] })); };
  // "Murranus, murmillo, pugnarum trium, victoriarum duarum". If that takes too long, the wins stay out, then the fights
  const parts = ({ name, kind, card }, get = piece) => [get('herald.name', name), get('herald.kind', kind), get('herald.fights', card[0]), +card[0] === 0 ? null : get('herald.wins', card[1])];
  // There is time for the full announcement when he opens his record.
  function record(cue, o) {
    if (!o.fill) return null;
    const [name, kind, fights, wins] = parts(men(o.fill)[0]);
    if (!name && !kind) return null;
    const items = [name, kind, fights, wins].filter(Boolean);
    const words = (key) => big(items.map((l) => bare(l[key])).join(', ')) + '.';
    return start(cue, { ...items[0], id: cue }, items.map((l) => [l, JOIN.piece]), { ...o, say: { la: words('la'), en: words('en') } });
  }
  function about(him, before = null) {
    const l = [before, ...parts(him)], sum = () => l.reduce((n, q) => n + (q ? longest(q) + JOIN.piece : 0), -JOIN.piece);
    for (const i of [4, 3, 2]) if (sum() > JOIN.most) l[i] = null; return l.slice(1).filter(Boolean);
  }
  function announce(cue, o) {
    const [a, b] = men(o.fill), fit = suitsMoment(cue, o), l = draw(cue, (q) => fit(q) && !q.not?.includes(a.name)); // no "Amicus vicit": a friend has won
    if (cue === 'herald.pair') { // "Par gladiatorum! Hinc Murranus, murmillo, pugnarum trium, victoriarum duarum. Illinc ..."
      const all = l ? [[l, 0]] : [], la = l ? [l.la] : [], en = l ? [l.en] : []; let n = 0;
      for (const [q, k] of [[a, 'first'], [b, 'second']]) { const side = piece('herald.side', k), him = about(q, side); if (!him.length) continue; n++; [side, ...him].filter(Boolean).forEach((x, i) => all.push([x, i ? JOIN.piece : JOIN.man])); for (const [out, w] of [[la, 'la'], [en, 'en']]) out.push(`${side ? `${bare(side[w])} ` : ''}${him.map((x) => bare(x[w])).join(', ')}.`); }
      if (n) return start(cue, l ?? { ...all[0][0], id: cue }, all, { ...o, say: { la: la.join(' '), en: en.join(' ') } });
    }
    // At the palm the name alone is enough. In a draw call both men, or neither.
    // Only subtitle the words actually spoken, even in a partial pack.
    if (!l && (cue === 'herald.won' || cue === 'herald.draw')) {
      const men = cue === 'herald.draw' ? [a, b] : [a];
      const called = men.map(({ name, kind }) => piece('herald.name', name) ?? piece('herald.kind', kind));
      if (called.some((q) => !q) || called.reduce((n, q) => n + longest(q) + JOIN.piece, -JOIN.piece) > room(cue, o)) return null;
      const words = (key) => called.map((q) => big(bare(q[key])) + '!').join(' ');
      return start(cue, { ...called[0], id: cue }, called.map((q) => [q, JOIN.piece]), { ...o, say: { la: words('la'), en: words('en') } });
    }
    if (!l) return null; const who = l.joins === 'name' ? piece('herald.name', a.name) ?? piece('herald.kind', a.kind) : null; if (!who || longest(who) + JOIN.result + longest(l) > room(cue, o)) return start(cue, l, [[l, 0]], o);
    return start(cue, l, [[who, 0], [l, JOIN.result]], { ...o, say: { la: `${big(bare(who.la))} ${small(l.la)}`, en: who.cue === 'herald.name' ? `${who.en}: ${small(l.en)}` : `The ${bare(who.en)}: ${small(l.en)}` } });
  }
  // At the grave a comrade says: "Hic situs est Pugnax, pugnarum trium. Sit tibi terra levis." A name nobody has recorded is not left out in silence: then he says a line that needs none.
  const grave = ({ name, card }, get = piece) => ['before', 'name', 'fights', 'after'].map((k) => get(`career.died.${k}`, { before: 'before', name, fights: card[0], after: 'after' }[k]));
  function died(cue, o) {
    const [a] = men(o.fill), [before, him, fights, after] = grave(a), fit = suitsMoment(cue, o); if (!before || !him || !after) { const l = draw(cue, fit); return l ? start(cue, l, [[l, 0]], o) : null; }
    const text = (w) => `${bare(before[w])} ${[him, fights].filter(Boolean).map((q) => bare(q[w])).join(', ')}. ${after[w]}`; return start(cue, before, [[before, 0], [him, JOIN.result], ...(fights ? [[fights, JOIN.piece]] : []), [after, JOIN.man]], { ...o, say: { la: text('la'), en: text('en') } });
  }
  function time(cue, o = {}) {
    if (cue === 'career.record') {
      const lengths = parts(men(o.fill ?? {})[0], pieces).map((ls) => Math.max(0, ...ls.map(longest))).filter(Boolean);
      return lengths.length ? lengths.reduce((n, d) => n + d + JOIN.piece, -JOIN.piece) : 0;
    }
    if (source(cue) !== cue) return time(source(cue), o);
    const all = lines(cue).filter((l) => !o.text || says(l, o)), top = all.reduce((n, l) => Math.max(n, longest(l)), 0); if (cue === 'herald.pair' && assembled(cue)) return top + 2 * (JOIN.man + JOIN.most); if (cue === 'career.died' && o.fill) return Math.max(top, grave(men(o.fill)[0], pieces).reduce((n, l) => n + Math.max(0, ...l.map(longest)), JOIN.result + JOIN.piece + JOIN.man));
    if (!top && !o.text && assembled(cue)) { const name = Math.max(0, ...[...lines('herald.name'), ...lines('herald.kind')].map(longest)); return cue === 'herald.draw' ? name * 2 + JOIN.piece : name; }
    return top && all.some((l) => l.joins === 'name') && cue.startsWith('herald.') ? top + JOIN.result + Math.max(0, ...[...lines('herald.name'), ...lines('herald.kind')].map(longest)) : top;
  }

  // ---- subtitles. Whoever listens draws them; if nobody does, a plain line at the bottom. What stands on the screen already, or has its own text at the top (src/fight/hud.js), is not written twice
  const mode = () => ctx.fight?.settings?.subtitles ?? api.subtitles;
  function tell(line) {
    if (ears.size) { box?.remove(); box = null; for (const f of ears) try { f(line); } catch (e) { console.warn('voice: subtitles', e); } return; } if (typeof document === 'undefined') return; if (!line || line.shown || line.replaces || mode() === 'off') { if (box) box.hidden = true; return; }
    if (!box) { box = document.createElement('p'); box.id = 'voice-line'; box.setAttribute('role', 'status'); document.body.append(box); }
    box.replaceChildren(line.en ?? ''); if (mode() === 'both') { const i = document.createElement('i'); i.lang = 'la'; i.textContent = line.la; box.append(i); } box.hidden = false;
  }

  // ---- the course of a bout: lines that wait for their moment
  const plan = (cue, o = {}, wait = 0, life = 0.6, tag = 'talk') => plans.push({ cue, o, due: clock + wait, until: clock + wait + life, tag }), drop = (tag) => { for (let i = plans.length - 1; i >= 0; i--) if (!tag || plans[i].tag === tag) plans.splice(i, 1); };
  const silence = (f = () => true) => { for (const q of [...live]) if (f(q)) end(q, 0.15); };
  const lately = () => { while (spoken.length && spoken[0] <= clock - 60) spoken.shift(); return spoken.length; };
  const course = makeCourse(ctx, { plan, drop, silence, mine, clock: () => clock, planned: () => plans.length, idle: () => (live.size ? 0 : clock - lastEnd) });
  function on(kind, who, d, B) { if (!store.index) return; try { const was = course.bout; if (!course.hear(kind, who, d, B)) return; if (was !== course.bout) { for (const k in cast) delete cast[k]; spoken.length = 0; } go(); } catch (e) { console.warn('voice:', kind, e); } }
  function go() { for (let i = 0; i < plans.length; ) { const p = plans[i]; if (p.due > clock) { i++; continue; } if (!store.has(p.cue) || clock > p.until || lately() >= most(p.cue) || say(p.cue, p.o)) { plans.splice(i, 1); continue; } i++; } }

  // ---- every picture
  function wants(t) { // which recordings are kept in memory
    const F = ctx.fight, mode = F?.mode ?? 'off'; if (ctx.school?.now) return void store.want('school', t); if (mode === 'off') return; store.want('fight', t);
    if (F.bout?.opts?.day?.sword && /^(appeal|verdict|end)$/.test(F.bout.state)) store.want('career', t);
    if (mode === 'menu' || !/^(fight|pause)$/.test(F.bout?.state ?? '')) store.want('herald', t); // the herald is silent while they fight
  }
  function update(dt) {
    if (soon && (soon.left -= dt) < 0) soon = null;
    const m = mixer(); if (!m) return; const t = m.ac.currentTime; if (!store.asked && (m.buf.fx || t > 10)) store.open(); /* the sounds of the fight come first */ if (!store.index) return; wants(t); store.tick(m.ac, t);
    const F = ctx.fight; if (course.bout && F && F.mode !== undefined && (F.bout !== course.bout || (!F.on && !F.paused))) { course.leave(); drop(); silence((q) => /^(fight|herald)$/.test(groupOf(q.cue))); }
    const yard = !!ctx.school?.now; if (yard !== taught) { taught = yard; if (!yard) { if (soon && groupOf(soon.cue) === 'school') soon = null; silence((q) => groupOf(q.cue) === 'school'); } }
    if (soon && !pending(soon.cue, m)) say(soon.cue, soon.o);
    if (!F?.paused) { clock += dt; go(); }
    for (const q of live) { if (!q.told && t >= q.from) { q.told = true; shown = q; tell(q.line); } if (t >= q.until) { live.delete(q); done(q); continue; } if (q.at) { const p = q.at(); for (const h of q.handles) h.move(p); } }
  }
  const api = {
    samples: makeSamples(store, mixer),
    say, time, on, update, subtitles: 'both', prepare: (group) => { store.open(); store.want(group, now()); },
    has: (cue, o = {}) => o.text ? lines(source(cue)).some((l) => says(l, o) && fitsKind(l, o)) : store.has(source(cue)) || assembled(cue),
    stop(group) {
      if (!group || (soon && groupOf(soon.cue) === group)) soon = null;
      if (!group) drop();
      silence((q) => !group || groupOf(q.cue) === group);
    },
    listen(f) { ears.add(f); if (box) { box.remove(); box = null; } if (shown) f(shown.line); return () => ears.delete(f); },
    get speaking() { return [...live].map((q) => q.line); }, get loaded() { return !store.waits(now()); }, get kept() { return store.kept; },
  };
  return api;
}

export async function addVoice(ctx) { ctx.voice = makeVoice(ctx); let bad = 0; ctx.updates.push((dt) => { if (bad < 5) try { ctx.voice.update(dt); } catch (e) { bad++; console.warn('voice', e); } }); }
