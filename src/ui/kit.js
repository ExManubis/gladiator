// What every screen is made of: elements, the pile of open screens, moving about with keys, mouse and gamepad, the rows of the settings, and the player's settings themselves.
// The rules of the look are in docs/UI.md. No three.js here. Must be loaded before src/fight/play.js, because its key listener has to be the first.
// Everything a player can set, with its default. play.js keeps it (localStorage, 'colosseum fight') and fills it from there.
export const SETTINGS = {
  mouse: 1, invert: false, cutBy: 'mouse',            // cutBy 'mouse' or 'step'; hand: speed of the mouse 0.25..2.5; look up and down reversed; direction of a cut from the mouse or from the step keys
  fov: 86, helmet: 0.7, assist: true,                 // sight: vertical degrees 65..100; rim of the helmet 0..1; help to keep him in view
  signs: true, words: false, blood: 'full',           // bout: breath and wounds at the edge of the view; a line for what every blow did; blood full, less, off
  volume: 1, crowd: 1, fight: 1, music: 1, ambience: 1,            // sound: 0..1, 1 is the mix as it is meant
  quality: 'auto', text: 1, calm: false,              // picture: auto high medium low; size of all words 1, 1.15, 1.3; no slow camera and no movement of the screens
};

export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const k in props) { const v = props[k]; if (v === undefined || v === null) continue; if (k === 'on') for (const n in v) e.addEventListener(n, v[n]); else if (k === 'data') Object.assign(e.dataset, v); else if (k in e && k !== 'role' && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e; }
export const game = () => window.colosseum?.ctx ?? null;                    // the ctx of the 3D world, or null while it loads
export const sound = (name) => { try { game()?.sound?.event?.(`ui_${{ pick: 'take' }[name] ?? name}`); } catch { /* silence is no fault */ } }; // move pick back open mark

// ---- the player's settings. One object: that of play.js once the fight exists, before that our own.
const KEEP = 'colosseum fight'; let store = { ...SETTINGS }, keeper = null;
try { const s = JSON.parse(localStorage.getItem(KEEP) ?? '{}'); if (!(s.look >= 2)) delete s.fov; /* kept from before the view was made wider, as in play.js */ for (const k in store) if (typeof s[k] === typeof store[k]) store[k] = s[k]; } catch { /* no memory in this frame */ }
export const prefs = () => store;
export function adopt(settings, change) { store = settings; keeper = change; applyPrefs(); } // called by the Hud
export function setPref(k, v) { if (store[k] === v) return; store[k] = v; if (keeper) keeper(store); else try { localStorage.setItem(KEEP, JSON.stringify({ ...store, look: 2 })); } catch { /* as above */ } applyPrefs(k); }
export function applyPrefs(k = null) { // null: all of them
  const c = game(), s = store, is = (...l) => !k || l.includes(k), root = document.documentElement;
  if (is('text')) root.style.setProperty('--text', s.text); if (is('calm')) root.classList.toggle('calm', !!s.calm);
  if (is('fov')) c?.setFov?.(s.fov); if (is('volume', 'crowd', 'fight', 'music', 'ambience')) c?.sound?.setVolumes?.({ master: s.volume, crowd: s.crowd, fight: s.fight, music: s.music, ambience: s.ambience });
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
export function open(node, o = {}) { frame(); const under = pile.at(-1); if (under) { under.was = document.activeElement; under.node.hidden = true; } else pile.under = document.activeElement; pile.push({ node, o }); node.classList.add('screen'); node.setAttribute('aria-modal', 'true'); if (!node.hasAttribute('role')) node.setAttribute('role', 'dialog'); node.hidden = false; if (node.parentNode !== shell) shell.append(node); shell.hidden = false; document.body.classList.add('menu'); if (o.scene) scene(...o.scene); first(node); keys(); return node; }
export function close(node = pile.at(-1)?.node) { const i = pile.findIndex((p) => p.node === node); if (i < 0) return; const [p] = pile.splice(i, 1); if (p.o.keep) p.node.hidden = true; else p.node.remove(); p.o.closed?.(); const u = pile.at(-1); if (u) { u.node.hidden = false; if (u.o.scene) scene(...u.o.scene); u.was?.isConnected ? u.was.focus({ preventScroll: true }) : first(u.node); } else { shell.hidden = true; const t = top(); if (t) pile.under?.isConnected && t.contains(pile.under) ? pile.under.focus({ preventScroll: true }) : first(t); } document.body.classList.toggle('menu', !!top()); keys(); }
export function clear() { while (pile.length) { const p = pile.pop(); if (p.o.keep) p.node.hidden = true; else p.node.remove(); p.o.closed?.(); } if (shell) shell.hidden = true; document.body.classList.toggle('menu', !!top()); keys(); }
export function back() { const p = pile.at(-1); if (!p) return false; sound('back'); if (p.o.back) p.o.back(); else close(p.node); return true; }
export function first(node) { const l = stops(node); (node.querySelector('[data-first]') ?? l[0])?.focus({ preventScroll: true }); }
export function keys() { if (!foot) frame(); const p = pile.at(-1), t = top(), pad = hand === 'pad', l = !t ? [] : (p ? p.o.keys : null) ?? [['take', 'Choose'], ...(p ? [['back', 'Back']] : [])], N = { take: pad ? 'A' : 'Enter', back: pad ? 'B' : 'Esc', page: pad ? 'LB RB' : 'Q E', change: pad ? 'Left Right' : 'Left Right' }; const now = l.map(([k, w]) => `${N[k] ?? k}|${w}`).join('~'); if (now !== foot.now) { foot.now = now; foot.replaceChildren(...l.map(([k, w]) => el('span', {}, el('b', { textContent: N[k] ?? k }), w))); } const no = !t || !l.length; if (foot.hidden !== no) foot.hidden = no; /* setting it again would wake the watcher below for ever */ }
new MutationObserver(() => { document.body.classList.toggle('menu', !!top()); keys(); }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

// ---- moving about
let last = null; addEventListener('focusin', (e) => { last = e.target; }); const refocus = (t) => (last?.isConnected && t.contains(last) && !last.disabled ? last.focus({ preventScroll: true }) : first(t)); // a click beside everything drops the focus: go on where it was
let deaf = 0; export const hush = (ms) => { deaf = performance.now() + ms; }; // for so long no key, button or click is taken: somebody still striking when the bout ends must not choose something
addEventListener('click', (e) => { if (e.isTrusted && top() && performance.now() < deaf) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
const seen = (e) => e.offsetParent !== null || e.getClientRects().length > 0;
export const stops = (node) => [...node.querySelectorAll('button,a[href],input,summary,[tabindex="0"]')].filter((e) => !e.disabled && e.tabIndex >= 0 && seen(e) && !(e.type === 'radio' && !e.checked && node.querySelector(`input[name="${e.name}"]:checked:not(:disabled)`)));
function go(dir) { // to the nearest thing that way; at the end of a list it stays
  const t = top(), a = document.activeElement, l = t ? stops(t) : []; if (!l.length) return false; if (!t.contains(a)) { refocus(t); return true; }
  if ((dir === 'up' || dir === 'down') && a.dataset.scroll !== undefined && (dir === 'up' ? a.scrollTop > 2 : a.scrollTop + a.clientHeight < a.scrollHeight - 2)) { a.scrollBy({ top: (dir === 'up' ? -1 : 1) * a.clientHeight * 0.35, behavior: calm() ? 'auto' : 'smooth' }); return true; } // a long text that has the focus is read to its end before the focus leaves it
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
  const t = top(), a = document.activeElement; if (!t) return false; if (k === 'back') return back(); if (k === 'take') { if (!t.contains(a)) { refocus(t); return true; } sound('pick'); a.click(); return true; }
  if (k === 'prev' || k === 'next') { const e = new CustomEvent('ui-page', { detail: k === 'next' ? 1 : -1, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; } if ((k === 'left' || k === 'right') && t.contains(a) && change(a, k === 'left' ? -1 : 1)) return true; return go(k);
}
const MAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Escape: 'back', KeyQ: 'prev', KeyE: 'next', Enter: 'take', NumpadEnter: 'take', Space: 'take' };
const any = (k = null) => !!top() && !top().dispatchEvent(new CustomEvent('ui-any', { cancelable: true, detail: k })); // a screen that wants to hear of every key first (the end of a bout, the words before it) stops this event; detail: what the key would do, 'back' for example
const by = (h) => { if (hand === h) return; hand = h; document.documentElement.dataset.hand = h; keys(); };
addEventListener('keydown', (e) => { // in the menus the keys of the walk and of the fight hear nothing
  if (!top() || e.metaKey || e.ctrlKey || e.altKey) return; by('keys'); const k = MAP[e.code]; if (e.code === 'Tab' || e.code === 'KeyM' || e.code === 'KeyP') return; e.stopImmediatePropagation(); if (performance.now() < deaf) { e.preventDefault(); return; } if (!e.repeat && any(k)) { e.preventDefault(); return; } if (!k) { if (/^Digit/.test(e.code)) top().dispatchEvent(new CustomEvent('ui-digit', { detail: +e.code[5] })); return; } e.preventDefault(); if (e.repeat && (k === 'take' || k === 'back')) return; press(k);
}, true);
addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) < 2 || !top()) return; by('mouse'); const b = e.target.closest?.('button,.row,label'); if (!b || !top().contains(b) || b.disabled) return; const f = b.matches('.row') ? b.querySelector('input:checked,input[type=range],button') : b.matches('label') ? b.closest('.row')?.querySelector('input:checked,input[type=range]') : b; if (f && f !== document.activeElement) f.focus({ preventScroll: true }); }, { passive: true }); // the pointer moves the focus, so that there is only ever one mark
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
