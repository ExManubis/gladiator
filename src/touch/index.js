// The gamepad on the glass: a stick under the left thumb, buttons under the right one, and the rest of the picture turns the head.
// It presses the same keys as a keyboard (src/fight/play.js, src/main.js), so no rule of the game is here. Shown only when somebody uses fingers.
// Pointers: each finger belongs to what it touched first, until it is lifted or taken away by the system.
import { el, back, prefs, setPref, top } from '../ui/kit.js';
import { tell } from '../safety.js';

const TURN = 0.0052, RIM = 56, DEAD = 0.22, RUN = 0.95; // radians for each point the finger moves; how far the stick goes, points; shares of that: no step before, and running from here on
const SWIPE = 14, WAIT = 110;                          // points that make a swipe of a cut; milliseconds in which a finger may begin one
const ICON = { hack: 'M50 12V73M25 51L50 76 75 51 M24 12H76', cut: 'M22 78 74 26l6-8-2 10-50 56z M20 68l14 14 M14 86l10-10', thrust: 'M50 90V34 M42 40l8-26 8 26z M38 72h24', cover: 'M28 18h44v44c0 14-12 22-22 26-10-4-22-12-22-26z M50 40a8 8 0 1 0 .1 0', bash: 'M24 22h22v56H24z M56 50h26 M72 38l12 12-12 12', net: 'M20 24l60 52 M20 50l32 28 M48 22l32 28 M80 24 20 76 M52 22 20 50 M80 50 48 78', hook: 'M34 88V52c0-22 14-34 34-34-10 8-14 16-14 30v40', dash: 'M20 30l20 20-20 20 M48 30l20 20-20 20', run: 'M20 30l20 20-20 20 M48 30l20 20-20 20', jump: 'M50 82V24 M28 46l22-22 22 22', pause: 'M36 26v48 M64 26v48', full: 'M20 40V20h20 M60 20h20v20 M80 60v20H60 M40 80H20V60', yield: 'M50 86V30 M50 30a8 8 0 1 1 .1 0 M34 86h32' };
const NAME = { hack: 'Hack', cut: 'Cut', thrust: 'Thrust', cover: 'Shield', ward: 'Ward', bash: 'Shove', net: 'Net', hook: 'Hook', dash: 'Step', jump: 'Jump', pause: 'Pause', full: 'Full screen', yield: 'Give in' };
const picture = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICON[k]); s.append(p); return s; };

export const fingers = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches; // nothing but fingers
export const touch = { on: false };

// walk: { keys (a Set), turn(x, y) in radians, on() }: the free walk of main.js
export function addTouch(ctx, walk) {
  const F = () => ctx.fight, bout = () => F()?.mode === 'bout', root = el('div', { id: 'touch' }), stick = el('div', { className: 'stick', 'aria-hidden': 'true' }, el('i')), knob = stick.firstChild, held = new Map(); // held: finger, what it does
  const down = (k) => { if (bout()) F().input.down(k); else if (walk.on()) walk.keys.add(k); }, up = (k) => { F()?.input.up(k); walk.keys.delete(k); };
  const turn = (x, y) => { const s = TURN * (prefs().mouse ?? 1), v = prefs().invert && !bout() ? -1 : 1; if (bout()) F().input.turn(x * s, y * s); else if (walk.on()) walk.turn(x * s, y * s * v); };

  // ---- the stick: it stands where the thumb comes down
  const WAYS = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft'], steps = (x, y) => { const l = Math.hypot(x, y), on = l > DEAD, now = [on && y < -0.38 * l, on && y > 0.38 * l, on && x < -0.38 * l, on && x > 0.38 * l, on && l >= RUN && !bout()]; WAYS.forEach((k, i) => (now[i] ? down(k) : up(k))); };
  const lean = { start(e) { this.x = e.clientX; this.y = e.clientY; stick.style.left = `${this.x}px`; stick.style.top = `${this.y}px`; stick.classList.add('on'); }, move(e) { let x = (e.clientX - this.x) / RIM, y = (e.clientY - this.y) / RIM; const l = Math.hypot(x, y); if (l > 1) { this.x += (x - x / l) * RIM; this.y += (y - y / l) * RIM; x /= l; y /= l; } knob.style.translate = `${x * RIM}px ${y * RIM}px`; steps(x, y); }, end() { knob.style.translate = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on'); steps(0, 0); } };
  const look = () => ({ way: 0, start(e) { this.x = e.clientX; this.y = e.clientY; this.t = performance.now(); }, move(e) { const x = e.clientX - this.x, y = e.clientY - this.y; this.way += Math.hypot(x, y); turn(x, y); this.x = e.clientX; this.y = e.clientY; }, end(lost) { if (!lost && this.way < 12 && performance.now() - this.t < 350 && bout() && /^(way|lap)$/.test(F().bout?.beat ?? '')) { down('Enter'); up('Enter'); } } }); // a tap after the verdict: go on
  // a button that is a key; a finger that moves on it turns the head, so that shield and point can be aimed
  const hold = (key, aim = true) => () => { const l = look(); return { start(e) { l.start(e); down(key()); }, move(e) { if (aim) l.move(e); }, end() { up(key()); } }; };
  // The cut: the way of the finger is the way of the blade, and the head stays still. Without a swipe it is the cut that comes next. Kept down it gathers.
  const swipes = () => typeof F()?.input.swipe === 'function', CUT = () => (swipes() ? 'Left' : 'KeyE'), THRUST = () => (swipes() ? 'KeyE' : 'Left'); // before play.js knew swipes, its left button was the thrust and E the cut
  const cut = () => ({ start(e) { this.x = e.clientX; this.y = e.clientY; this.wait = setTimeout(() => this.go(0, 0), WAIT); }, go(x, y) { clearTimeout(this.wait); if (this.key) return; this.key = CUT(); if (swipes()) { const l = Math.hypot(x, y); if (l) F().input.swipe((x / l) * 0.3, (y / l) * 0.3); } down(this.key); }, move(e) { const x = e.clientX - this.x, y = e.clientY - this.y; if (Math.hypot(x, y) > SWIPE) this.go(x, y); }, end(lost) { clearTimeout(this.wait); if (!this.key && !lost) this.go(0, 0); if (this.key) up(this.key); } });

  // ---- the buttons
  const pause = () => { if (bout()) { const f = F(); if (f.pause) f.pause(); else dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); } else if (walk.on()) dispatchEvent(new CustomEvent('ui-start')); };
  const make = (k, does, tap) => { const b = el('button', { type: 'button', className: `key ${k}`, tabIndex: -1, 'aria-label': NAME[k] }, picture(k), el('span', { textContent: NAME[k] })); b.does = does; b.tap = tap; return b; };
  const net = () => !!F()?.me?.nets, cover = make('cover', hold(() => 'Right')), left = make('bash', hold(() => 'KeyF')), hook = make('hook', hold(() => 'KeyQ'));
  const hack = make('hack', hold(() => 'KeyR'));
  const buttons = [make('cut', cut), hack, make('thrust', hold(THRUST)), cover, left, hook, make('dash', hold(() => 'Space', false)), make('jump', hold(() => 'Space', false)), make('yield', hold(() => 'KeyY', false)), make('pause', null, pause)]; root.append(stick, ...buttons);
  function dress() { // what this man can do
    hack.hidden = F()?.settings?.cutBy !== 'buttons';
    const n = net(), k = n ? 'net' : 'bash'; if (left.kind !== k) { left.kind = k; left.replaceChildren(picture(k), el('span', { textContent: NAME[k] })); left.setAttribute('aria-label', NAME[k]); cover.lastChild.textContent = NAME[n ? 'ward' : 'cover']; } hook.hidden = !(F()?.me?.man?.kind === 'thraex' && F()?.hands);
  }

  // ---- fingers
  const drop = (id, lost) => { const h = held.get(id); if (!h) return; held.delete(id); h.key?.classList.remove('on'); h.end(lost); };
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const b = e.target.closest?.('.key'); if (b?.tap) { b.classList.add('on'); held.set(e.pointerId, { key: b, move() {}, end(lost) { if (!lost) b.tap(); } }); return; }
    const leans = [...held.values()].includes(lean), h = b ? b.does() : e.clientX < innerWidth * 0.42 && !leans ? lean : look(); if (b) { b.classList.add('on'); } held.set(e.pointerId, h); h.start(e); const end = h.end; if (b) held.set(e.pointerId, { key: b, move: (q) => h.move(q), end: (lost) => end.call(h, lost) }); try { root.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  });
  root.addEventListener('pointermove', (e) => { e.preventDefault(); held.get(e.pointerId)?.move(e); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(k, (e) => drop(e.pointerId, k !== 'pointerup'));
  for (const k of ['touchstart', 'touchmove', 'touchend']) root.addEventListener(k, (e) => e.preventDefault(), { passive: false }); // no scrolling, no zoom, and no mouse made up from a finger
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  const letAllGo = () => { for (const id of [...held.keys()]) drop(id, true); }; addEventListener('blur', letAllGo); addEventListener('resize', letAllGo); // turned, folded or unfolded: the fingers lie elsewhere now

  // ---- the whole screen
  const doc = document, box = doc.documentElement, isFull = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement), ask = box.requestFullscreen ?? box.webkitRequestFullscreen, sorry = () => tell('This browser does not let a page fill the screen. Held sideways, the game gets all the room there is.', 7);
  const full = async () => { try { if (isFull()) { await (doc.exitFullscreen ?? doc.webkitExitFullscreen).call(doc); return; } if (!ask || !(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled)) return sorry(); await ask.call(box, { navigationUI: 'hide' }); screen.orientation?.lock?.('landscape').catch(() => {}); } catch { sorry(); } };
  const wide = el('button', { type: 'button', id: 'fullscreen', 'aria-label': 'Full screen', on: { click: full } }, picture('full')), home = el('button', { type: 'button', id: 'go-back', textContent: 'Back', hidden: true, on: { click: () => back() } });
  const sideways = el('div', { id: 'sideways' }, el('p', { textContent: 'Turn the phone sideways' }));
  document.body.append(root, wide, home, sideways);

  // ---- on as soon as a finger is used, off again with a mouse
  function set(on) { if (touch.on === on) return; touch.on = on; box.classList.toggle('touch', on); if (F()?.input) F().input.touch = on; if (on) { box.dataset.hand = 'touch'; if (innerHeight < 700 && prefs().text === 1) box.style.setProperty('--text', 1.3); if (document.pointerLockElement) document.exitPointerLock(); } else { letAllGo(); delete box.dataset.hand; box.style.setProperty('--text', prefs().text); } }
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') set(true); else if (e.pointerType === 'mouse' && e.isTrusted) set(false); }, true); if (fingers) set(true);
  let was = ''; setInterval(() => { if (!touch.on) return; if (box.dataset.hand !== 'touch') box.dataset.hand = 'touch'; const f = F(); if (f?.input) f.input.touch = true; const mode = bout() ? 'bout' : walk.on() ? 'walk' : 'none'; if (mode !== was) { was = mode; letAllGo(); root.dataset.mode = mode; } if (mode === 'bout') dress(); const t = top(), away = !t || t.id === 'intro' || t.id === 'verdict'; if (home.hidden !== away) home.hidden = away; }, 120);
}
