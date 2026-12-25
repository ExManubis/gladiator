// What every screen is made of: elements, the pile of open screens, moving about with keys, mouse and gamepad, the rows of the settings, and the player's settings themselves.
// The rules of the look are in docs/UI.md. No three.js here. Must be loaded before src/fight/play.js, because its key listener has to be the first.
// Everything a player can set, with its default. play.js keeps it (localStorage, 'colosseum fight') and fills it from there.
export const SETTINGS = {
  mouse: 1, invert: false, cutBy: 'directional',            // cutBy 'directional', 'buttons', 'mouse' or 'step'; hand: speed of the mouse 0.25..2.5; look up and down reversed; direction of a cut from the mouse or from the step keys
  fov: 86, helmet: 0.7, assist: true,                 // sight: vertical degrees 65..100; rim of the helmet 0..1; help to keep him in view
  meters: 'full', signs: true, words: false, history: true, blood: 'full',           // bout: breath and wounds at the edge of the view; a line for what every blow did; notes on what is known, on the way in; blood full, less, off
  volume: 1, crowd: 1, fight: 1, music: 1, ambience: 1, voice: 1, subtitles: 'both',            // sound: 0..1, 1 is the mix as it is meant
  cap: true,                                          // at most 60 pictures a second (src/pace.js)
  quality: 'auto', text: 1, calm: false,              // picture: auto high medium low; size of all words 1, 1.15, 1.3; no slow camera and no movement of the screens
};

export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const k in props) { const v = props[k]; if (v === undefined || v === null) continue; if (k === 'on') for (const n in v) e.addEventListener(n, v[n]); else if (k === 'data') Object.assign(e.dataset, v); else if (k in e && k !== 'role' && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; }
export const game = () => window.colosseum?.ctx ?? null;                    // the ctx of the 3D world, or null while it loads
// The sounds of the screens: move pick back open mark. What comes from one press sounds once, the weightiest of them; steps in quick succession are thinned out and quieter; a press on something that cannot be taken is silent.
const WEIGHT = ['move', 'pick', 'back', 'open', 'mark']; let due = null, step = -1e9;
export function sound(name) {
  if (document.hidden) return; try { game()?.sound?.wake?.(); } catch { /* silence is no fault */ } const a = document.activeElement; if (name === 'pick' && a && a !== document.body) { if (!a.matches('button,a,summary,input:not([type=range])')) return; if (a.getAttribute('aria-disabled') === 'true') name = 'back'; }
  if (due) { if (WEIGHT.indexOf(name) > WEIGHT.indexOf(due)) due = name; return; } due = name;
  setTimeout(() => { const n = due, t = performance.now(), gap = t - step; due = null; if (n === 'move') { if (gap < 115) return; step = t; } try { game()?.sound?.event?.(`ui_${n}`, null, { gain: n === 'move' && gap < 200 ? 0.6 : 1 }); } catch { /* as above */ } });
}
// The mouse: a click takes, a slider that is dragged and a word that is chosen step.
addEventListener('click', (e) => { if (e.isTrusted && top() && performance.now() >= deaf && e.target.closest?.('button,a[href],summary')) sound('pick'); }, true);
for (const n of ['input', 'change']) addEventListener(n, (e) => { if (e.isTrusted && top() && e.target.type === (n === 'input' ? 'range' : 'radio')) sound('move'); }, true);
// While a pause is open, whatever lies over it, the world is far off and dull; at the end of a bout it steps back, so that the brush is heard. This hears of every screen by the event and by the class of the page.
let far = null; const distance = () => { const p = pile.some((q) => q.o.scene?.[0] === 'pause') ? 'pause' : pile.some((q) => q.node.id === 'verdict') ? 'end' : null; if (p === far) return; far = p; try { game()?.sound?.duck?.(...({ pause: [0.15, 0.3, 900], end: [0.35, 1, 3500] }[p] ?? [])); } catch { /* as above */ } };
if (typeof MutationObserver !== 'undefined') { addEventListener('ui-scene', distance); new MutationObserver(distance).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }

// ---- the player's settings. One object: that of play.js once the fight exists, before that our own.
const KEEP = 'colosseum fight'; let store = { ...SETTINGS }, keeper = null;
try { const s = JSON.parse(localStorage.getItem(KEEP) ?? '{}'); if (!(s.look >= 2)) delete s.fov; /* kept from before the view was made wider, as in play.js */ for (const k in store) if (typeof s[k] === typeof store[k]) store[k] = s[k]; } catch { /* no memory in this frame */ }
const LIMIT = { text: [1, 1.3], fov: [65, 100], mouse: [0.25, 2.5], helmet: [0, 1], volume: [0, 1], crowd: [0, 1], fight: [0, 1], music: [0, 1], ambience: [0, 1], voice: [0, 1] }, sane = (s) => { for (const k in LIMIT) s[k] = Math.min(LIMIT[k][1], Math.max(LIMIT[k][0], s[k])); return s; }; sane(store); // numbers outside their range make the page unusable
export const prefs = () => store;
export function adopt(settings, change) { store = sane(settings); keeper = change; applyPrefs(); } // called by the Hud
export function setPref(k, v) { if (store[k] === v) return; store[k] = v; if (keeper) keeper(store); else try { localStorage.setItem(KEEP, JSON.stringify({ ...store, look: 2 })); } catch { /* as above */ } applyPrefs(k); }
const VOLUMES = ['volume', 'crowd', 'fight', 'music', 'ambience', 'voice'];
export function applyPrefs(k = null) { // null: all of them
  const c = game(), s = store, is = (...l) => !k || l.includes(k), root = document.documentElement;
  if (is('text')) root.style.setProperty('--text', s.text); if (is('calm')) root.classList.toggle('calm', !!s.calm);
  if (is('fov')) c?.setFov?.(s.fov); if (is(...VOLUMES)) c?.sound?.setVolumes?.({ master: s.volume, crowd: s.crowd, fight: s.fight, music: s.music, ambience: s.ambience, voice: s.voice }); if (VOLUMES.includes(k) && document.activeElement?.type === 'range') c?.sound?.trial?.(k); // hear what is being set
  if (is('cap')) c?.setCap?.(s.cap ? 60 : 0);
  if (is('quality') && c?.quality) { if (c.quality.fix) c.quality.fix(s.quality === 'auto' ? null : { high: 0, medium: 2, low: 4 }[s.quality]); }
  dispatchEvent(new CustomEvent('ui-pref', { detail: { key: k } }));
}
export const calm = () => !!store.calm || matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---- the live picture behind a screen. src/ui/stage.js listens and moves the camera.
export const shown = { scene: null, detail: null };
export function scene(name, detail = {}) { shown.scene = name; shown.detail = detail; dispatchEvent(new CustomEvent('ui-scene', { detail: { name, ...detail } })); }

// ---- screens: a pile in #shell. The title (#intro) lies under all of them and is shown or hidden by main.js and play.js.
const pile = []; let shell = null, foot = null, hand = 'keys'; // hand: 'keys' 'mouse' 'pad', what the player used last
const frame = () => { if (shell) return shell; shell = $('shell') ?? el('div', { id: 'shell' }); foot = el('footer', { id: 'keys', 'aria-hidden': 'true' }); if (!shell.isConnected) document.body.append(shell); document.body.append(foot); shell.hidden = true; return shell; };
export const top = () => pile.at(-1)?.node ?? ($('intro') && !$('intro').hidden ? $('intro') : null);
// o: { back: what Esc does (default: close this screen), start: what Start on the gamepad does (default nothing), scene: [name, detail], keys: [[action, words]], closed: called when it goes }
export function open(node, o = {}) { frame(); turn(); const under = pile.at(-1); if (under) { under.was = document.activeElement; under.node.hidden = true; } else pile.under = document.activeElement; pile.push({ node, o }); node.classList.add('screen'); node.setAttribute('aria-modal', 'true'); if (!node.hasAttribute('role')) node.setAttribute('role', 'dialog'); node.hidden = false; if (node.parentNode !== shell) shell.append(node); shell.hidden = false; document.body.classList.add('menu'); if (o.scene) scene(...o.scene); first(node); keys(); return node; }
export function close(node = pile.at(-1)?.node) { const i = pile.findIndex((p) => p.node === node); if (i < 0) return; turn(); const [p] = pile.splice(i, 1); if (p.o.keep) p.node.hidden = true; else p.node.remove(); p.o.closed?.(); const u = pile.at(-1); if (u) { u.node.hidden = false; if (u.o.scene) scene(...u.o.scene); u.was?.isConnected ? u.was.focus({ preventScroll: true }) : first(u.node); } else { shell.hidden = true; const t = top(); if (t) pile.under?.isConnected && t.contains(pile.under) ? pile.under.focus({ preventScroll: true }) : first(t); } document.body.classList.toggle('menu', !!top()); keys(); }
export function clear() { turn(); while (pile.length) { const p = pile.pop(); if (p.o.keep) p.node.hidden = true; else p.node.remove(); p.o.closed?.(); } if (shell) shell.hidden = true; document.body.classList.toggle('menu', !!top()); keys(); }
export function back() { const p = pile.at(-1); if (!p) return false; sound('back'); if (p.o.back) p.o.back(); else close(p.node); return true; }
export function first(node) { const l = stops(node); (node.querySelector('[data-first]') ?? l[0])?.focus({ preventScroll: true }); }
export function keys() { if (!foot) frame(); const p = pile.at(-1), t = top(), pad = hand === 'pad', l = !t ? [] : (p ? p.o.keys : null) ?? [['take', 'Choose'], ...(p ? [['back', 'Back']] : [])], N = { take: pad ? 'A' : 'Enter', back: pad ? 'B' : 'Esc', page: pad ? 'LB RB' : 'Q E', change: pad ? 'Left Right' : 'Left Right' }; const now = l.map(([k, w]) => `${N[k] ?? k}|${w}`).join('~'); if (now !== foot.now) { foot.now = now; foot.replaceChildren(...l.map(([k, w]) => el('span', {}, el('b', { textContent: N[k] ?? k }), w))); if (!calm()) foot.animate([{ opacity: 0, offset: 0 }], 200); } const no = !t || !l.length; if (foot.hidden !== no) foot.hidden = no; /* setting it again would wake the watcher below for ever */ }
new MutationObserver(() => { document.body.classList.toggle('menu', !!top()); keys(); settle(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

// ---- motion: light comes and goes, nothing slides in, and nobody waits for it. docs/UI.md, "Motion"
// A screen that comes: the shade and the big word at once, then the rows from top to bottom. One that goes is a dead copy of itself in #gone, that no key, pointer or script finds: the new screen has the hand from the first moment, and the word that was taken goes last.
const T = { word: 360, row: 260, after: 70, wait: 60, step: 26, all: 240, shade: 200, gone: 100, hold: 70, go: 130, flare: 340 }; // ms. after: words begin when those of the last screen are nearly gone, two big words never stand in each other; all: the last row begins no later than this after the first
const PARTS = '.huge,.head,.line,.small,.menu-list>*,.row,.words,.go,.teach>*,.tabs,.about,.reset,article'; // what comes as one piece; so does everything that holds none of these
const parts = (node) => [...node.children].flatMap((e) => (e.hidden || getComputedStyle(e).animationName !== 'none' ? [] : e.matches(PARTS) || !e.querySelector(PARTS) ? [e] : parts(e)));
const coming = new Map(), met = new WeakSet(); let showing = null, before = null, took = null, struck = -1e9, gone = null;
const from0 = [{ opacity: 0, offset: 0 }], to0 = [{ opacity: 0, offset: 1 }], over = (a, run) => a.finished.then(run, run);
function come(l, k = 1, late = 0) { // k: how long, 1 the first time, less when he comes back
  const n = l.filter((e) => !e.matches('.huge,.head')).length, step = Math.min(T.step, T.all / n); let i = 0;
  for (const e of l) { const big = e.matches('.huge,.head'), a = e.animate(from0, { duration: k * (big ? T.word : T.row), delay: late + (big ? 0 : k * (T.wait + step * i++)), easing: 'ease-out', fill: 'backwards' }); coming.get(e)?.cancel(); coming.set(e, a); over(a, () => coming.get(e) === a && coming.delete(e)); }
}
const hurry = () => { for (const a of coming.values()) a.updatePlaybackRate(4); }; // he knows where he is going
const news = new MutationObserver((l) => { // rows that come later, a new page, a question in the same place
  if (calm() || !showing) return; if (l.some((r) => r.target === showing && r.addedNodes.length)) return come(parts(showing), 0.6, -T.wait * 0.6);
  const now = l.flatMap((r) => [...r.addedNodes]).filter((e) => e.nodeType === 1 && e.isConnected && showing.contains(e) && !e.parentElement.closest(PARTS)).flatMap((e) => (e.matches(PARTS) ? [e] : e.querySelector(PARTS) ? parts(e) : [])); if (now.length) come(now, 0.6, -T.wait * 0.6); // at once: the place was empty already
});
function copy(node) { // how it looks at this moment
  const twin = node.cloneNode(true), A = [node, ...node.querySelectorAll('*')], B = [twin, ...twin.querySelectorAll('*')], at = [], hot = node.contains(document.activeElement) && document.activeElement, mark = hot && (hot.closest('.row') ?? hot); let last = null; twin.hidden = false; twin.classList.remove('screen');
  A.forEach((a, i) => { const b = B[i]; if (i) b.removeAttribute('id'); b.removeAttribute('name') /* a second set of radio buttons would take the choice from the first */; if (a.scrollTop) at.push([b, a.scrollTop]); if (a.tagName === 'CANVAS' && a.width) b.getContext('2d')?.drawImage(a, 0, 0); if (coming.has(a)) b.style.opacity = getComputedStyle(a).opacity; if (a === mark) b.classList.add('held'); if (a === took && performance.now() - struck < 400) last = b; });
  return { twin, at, last };
}
function leave({ twin, at, last }, next) {
  gone ??= el('div', { id: 'gone', 'aria-hidden': 'true', inert: true }); if (!gone.isConnected) document.body.append(gone); gone.replaceChildren(twin); for (const [e, y] of at) e.scrollTop = y;
  for (const e of parts(twin)) e.animate(to0, { duration: T.gone, delay: last && e.contains(last) ? T.hold : 0, easing: 'ease-out', fill: 'forwards' }); if (last) flare(last);
  twin.animate(to0, { pseudoElement: '::before', duration: T.shade, delay: next ? T.shade : 0, fill: 'forwards' }); over(twin.animate([{ outlineOffset: 0 }, { outlineOffset: 0 }], T.shade * (next ? 2 : 1)), () => twin.remove()); // the old shade stays until the new one stands, so that the picture does not flash between them
}
function turn() { if (showing && !before && !calm()) before = copy(showing); queueMicrotask(settle); } // before anything changes. What is on top when the code that changes it is through, that counts
function settle() {
  const t = top(), old = showing; let b = before; before = null; if (t === old) return; showing = t; news.disconnect(); if (t) news.observe(t, { childList: true, subtree: true }); if (calm()) { gone?.replaceChildren(); return; }
  if (old && !b && performance.now() - struck < 400) b = copy(old); if (b) leave(b, !!t && t.id !== 'intro' /* it lies under the one that goes */); // hidden from outside without a press (tools): gone at once
  if (t) { t.animate(from0, { pseudoElement: '::before', duration: T.shade, easing: 'ease-out' }); come(parts(t), met.has(t) ? 0.6 : 1, b ? T.after : 0); met.add(t); }
}
// The mark goes from row to row, the line under a word from word to word. It is the mark of the new one that starts where the old one was, so nothing has to follow the layout.
let way = null; const spot = (e) => { const r = e.closest('.row'), w = !r && e.closest('.words'), host = r ?? (w && e.matches('input') ? e.nextElementSibling : e), pseudo = w ? '::after' : '::before', c = getComputedStyle(host, pseudo); if (c.content === 'none' || c.display === 'none') return null; const b = host.getBoundingClientRect(); return { host, pseudo, x: b.left + parseFloat(c.left), y: b.top + parseFloat(c.top), w: parseFloat(c.width) }; };
function travel(a, b) {
  const t = top(); if (calm() || !t || t !== showing || !t.contains(b) || a === b) return; const B = spot(b), A = a?.isConnected && t.contains(a) ? spot(a) : null; if (!B || A?.host === B.host) return;
  if (A && way?.host === A.host) { const p = way.run.effect.getComputedTiming().progress; if (p !== null) { A.x += way.x * (1 - p); A.y += way.y * (1 - p); } } // still under way: on from where it is
  if (!A || A.pseudo !== B.pseudo || !A.w || !B.w || Math.abs(B.pseudo === '::after' ? A.y - B.y : A.x - B.x) > 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize)) { way = null; B.host.animate(from0, { pseudoElement: B.pseudo, duration: T.go }); return; }
  const x = A.x - B.x, y = A.y - B.y; way = { host: B.host, x, y, run: B.host.animate([{ transform: `translate(${x}px,${y}px) scaleX(${A.w / B.w})` }, { transform: 'none' }], { pseudoElement: B.pseudo, duration: T.go, easing: 'cubic-bezier(.2,.7,.2,1)' }) };
}
// What was taken or changed lights up in the same picture and cools down.
const hot = new WeakMap(); function flare(e) { if (calm() || !e) return; hot.get(e)?.cancel(); hot.set(e, e.animate([{ textShadow: '0 0 .05em rgb(255 248 232/.9),0 0 .5em rgb(255 236 200/.75)', '--lit': 1 }, { textShadow: '0 0 .05em rgb(255 248 232/0),0 0 .5em rgb(255 236 200/0)', '--lit': 0 }], { duration: T.flare, easing: 'ease-out' })); }
for (const n of ['input', 'change']) addEventListener(n, (e) => { const i = e.target; if (!e.bubbles || !top()?.contains(i)) return; if (n === 'input' && i.type === 'range') { flare(i); flare(i.parentElement.querySelector('output')); } if (n === 'change' && i.type === 'radio') flare(i.nextElementSibling); }, true);

// ---- moving about
let last = null; addEventListener('focusin', (e) => { const from = last; last = e.target; travel(from, last); }); const refocus = (t) => (last?.isConnected && t.contains(last) && !last.disabled ? last.focus({ preventScroll: true }) : first(t)); // a click beside everything drops the focus: go on where it was
let deaf = 0; export const hush = (ms) => { deaf = performance.now() + ms; }; // for so long no key, button or click is taken: somebody still striking when the bout ends must not choose something
addEventListener('click', (e) => { if (e.isTrusted && top() && performance.now() < deaf) { e.preventDefault(); e.stopImmediatePropagation(); return; } took = top()?.contains(e.target) ? e.target.closest('button:not([aria-disabled=true]),a[href]') : null; struck = performance.now(); if (took) flare(took); hurry(); }, true);
const seen = (e) => e.offsetParent !== null || e.getClientRects().length > 0;
export const stops = (node) => [...node.querySelectorAll('button,a[href],input,summary,[tabindex="0"]')].filter((e) => !e.disabled && e.tabIndex >= 0 && seen(e) && !(e.type === 'radio' && !e.checked && node.querySelector(`input[name="${e.name}"]:checked:not(:disabled)`)));
function go(dir) { // to the nearest thing that way; at the end of a list it stays
  const t = top(), a = document.activeElement, l = t ? stops(t) : []; if (!l.length) return false; if (!t.contains(a)) { refocus(t); return true; }
  if ((dir === 'up' || dir === 'down') && a.dataset.scroll !== undefined && (dir === 'up' ? a.scrollTop > 2 : a.scrollTop + a.clientHeight < a.scrollHeight - 2)) { const t = performance.now(); if (t - (a.moved ?? 0) < 150) return true; a.moved = t; /* a held key must not race */ a.scrollBy({ top: (dir === 'up' ? -1 : 1) * a.clientHeight * 0.35, behavior: calm() ? 'auto' : 'smooth' }); return true; } // a long text that has the focus is read to its end before the focus leaves it
  const box = (e) => (e.closest('.row') ?? (e.type === 'radio' ? e.closest('.words') : null) ?? e).getBoundingClientRect(), A = box(a), h = dir === 'left' || dir === 'right', s = dir === 'up' || dir === 'left' ? -1 : 1; let best = null, far = 1e9;
  for (const e of l) { if (e === a) continue; const B = box(e), d = h ? (s > 0 ? B.left - A.right : A.left - B.right) : s > 0 ? B.top - A.bottom : A.top - B.bottom, side = h ? Math.max(0, B.top - A.bottom, A.top - B.bottom) : Math.max(0, B.left - A.right, A.left - B.right), off = h ? Math.abs(B.top + B.height / 2 - A.top - A.height / 2) : Math.abs(B.left - A.left); if (d < -4) continue; const k = d + side * 3 + off * 0.2; if (k < far) { far = k; best = e; } }
  if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); sound('move'); } return !!best;
}
function change(e, d) { // left and right on a slider or a choice
  if (e.type === 'range') { const n = Math.min(+e.max, Math.max(+e.min, +e.value + d * Math.max(+e.step || 1, (e.max - e.min) / 20))); if (n !== +e.value) { e.value = n; e.dispatchEvent(new Event('input', { bubbles: true })); sound('move'); } return true; }
  if (e.type === 'radio') { const l = [...top().querySelectorAll(`input[name="${e.name}"]:not(:disabled)`)], n = l[l.indexOf(e) + d]; if (n) { n.focus(); n.checked = true; n.dispatchEvent(new Event('change', { bubbles: true })); sound('move'); } return true; }
  return false;
}
export function press(k) { // up down left right take back prev next; true when it was used
  hurry(); const t = top(), a = document.activeElement; if (!t) return false; if (k === 'back') return back(); if (k === 'take') { if (!t.contains(a)) { refocus(t); return true; } sound('pick'); a.click(); return true; }
  if (k === 'prev' || k === 'next') { const e = new CustomEvent('ui-page', { detail: k === 'next' ? 1 : -1, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; } if ((k === 'left' || k === 'right') && t.contains(a) && change(a, k === 'left' ? -1 : 1)) return true; return go(k);
}
const MAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Escape: 'back', KeyQ: 'prev', KeyE: 'next', Enter: 'take', NumpadEnter: 'take', Space: 'take' };
const any = (k = null) => !!top() && !top().dispatchEvent(new CustomEvent('ui-any', { cancelable: true, detail: k })); // a screen that wants to hear of every key first (the end of a bout, the words before it) stops this event; detail: what the key would do, 'back' for example
const by = (h) => { if (hand === h) return; hand = h; document.documentElement.dataset.hand = h; keys(); };
addEventListener('keydown', (e) => { // in the menus the keys of the walk and of the fight hear nothing
  if (!top() || e.metaKey || e.ctrlKey || e.altKey) return; by('keys'); const k = MAP[e.code]; if (e.code === 'Tab' || e.code === 'KeyM' || e.code === 'KeyP') return; e.stopImmediatePropagation(); if (performance.now() < deaf) { e.preventDefault(); return; } if (!e.repeat && any(k)) { e.preventDefault(); return; } if (!k) { if (/^Digit/.test(e.code)) top().dispatchEvent(new CustomEvent('ui-digit', { detail: +e.code[5] })); return; } e.preventDefault(); if (e.repeat && (k === 'take' || k === 'back')) return; press(k);
}, true);
addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 2 || !top()) return; by('mouse'); const b = e.target.closest?.('button,.row,label'); if (!b || !top().contains(b) || b.disabled) return; const f = b.matches('.row') ? b.querySelector('input:checked,input[type=range],button') : b.matches('label') ? b.closest('.row')?.querySelector('input:checked,input[type=range]') : b; if (f && f !== document.activeElement) { f.focus({ preventScroll: true }); sound('move'); } }, { passive: true }); // the pointer moves the focus, so that there is only ever one mark
// The gamepad, only while a menu is open: play.js reads it during the bout.
let was = [], again = 0, begun = null; function poll() {
  requestAnimationFrame(poll); let g = null; try { g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected); } catch { return; } if (!g) return; const now = g.buttons.map((b) => b.pressed), x = g.axes[0] ?? 0, y = g.axes[1] ?? 0; now[12] ||= y < -0.6; now[13] ||= y > 0.6; now[14] ||= x < -0.6; now[15] ||= x > 0.6;
  if (top() && performance.now() > deaf) { const t = performance.now(), names = { 0: 'take', 1: 'back', 4: 'prev', 5: 'next', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }; for (const i in names) if (now[i] && (!was[i] || (+i > 11 && t > again))) { again = t + (was[i] ? 110 : 420); by('pad'); if (was[i] || !any(names[i])) press(names[i]); } for (const i of [2, 3, 6, 7, 9]) if (now[i] && !was[i] && top()) any(); if (!now[9] && was[9]) { const s = pile.at(-1)?.o.start; if (s && begun === pile.at(-1).node) s(); } /* on the way up: play.js would take a button still held as a new press */ if (now[9] && !was[9]) begun = top(); } else if (now[9] && !was[9]) dispatchEvent(new CustomEvent('ui-start')); /* the walk opens its menu; in the bout play.js reads the button itself */ if (was.some((b, i) => b && !now[i])) document.dispatchEvent(new CustomEvent('ui-up')); was = now;
} if (typeof requestAnimationFrame !== 'undefined') poll();

// ---- rows of settings
let count = 0; export const row = (name, set, about) => el('div', { className: 'row', data: { about: about ?? '' } }, typeof name === 'string' ? el('span', { textContent: name }) : name, el('div', { className: 'set' }, set));
export function slider(name, { min, max, step = 1, value, show = (v) => String(v), about, on }) { const id = `set-${++count}`, i = el('input', { type: 'range', id, min, max, step }), out = el('output', { htmlFor: id, 'aria-hidden': 'true' }), draw = () => { i.style.setProperty('--v', `${((i.value - min) / (max - min)) * 100}%`); out.textContent = show(+i.value); i.setAttribute('aria-valuetext', out.textContent); }; i.value = value; i.addEventListener('input', () => { draw(); on?.(+i.value); }); draw(); return row(el('label', { htmlFor: id, textContent: name }), [i, out], about); }
export function choice(name, list, value, { about, on, off = {} } = {}) { const g = `set-${++count}`; return row(el('span', { id: `${g}-n`, textContent: name }), el('div', { className: 'words', role: 'radiogroup', 'aria-labelledby': `${g}-n` }, list.map(([v, text]) => el('label', {}, el('input', { type: 'radio', name: g, value: String(v), checked: v === value, disabled: !!off[v], on: { change: () => on?.(v) } }), el('span', { textContent: text })))), about); }
export const button = (text, run, props = {}) => el('button', { type: 'button', textContent: text, ...props, on: { click: run } });
