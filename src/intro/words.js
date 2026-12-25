// The few words of the way in: where he stands, who the two men are, how to go on. Plan: docs/INTRO.md.
// Order of a record: name, fights, wins, as in the lists scratched on a tomb at Pompeii (CIL IV 10236 to 10238: Hilarus of Nero's school, 14 fights, 12 wins). The English and the layout are ours.
// CORE calls hold(0..1) while the skip key is down, and need() when a key is pressed that does nothing.

import { touch } from '../touch/index.js';
import { prefs } from '../ui/kit.js';
import { pick, WHEN, AFTER_NAMES } from './notes.js';

const WAY_CSS = `
.way{position:fixed;inset:0;z-index:2;overflow:hidden;pointer-events:none;user-select:none;color:#fff6e2;font:400 16px/1.35 Ysabeau,Optima,Candara,"Gill Sans",sans-serif;text-shadow:0 0 2px rgba(24,13,6,.85),0 1px 5px rgba(24,13,6,.8),0 0 14px rgba(24,13,6,.6),0 0 30px rgba(24,13,6,.5);transition:opacity .35s}
.way.way-gone{opacity:0}
.way p{margin:0;text-wrap:balance;overflow-wrap:anywhere}
.way p:empty{display:none}
.way-place,.way-pair,.way-hint{position:absolute;left:0;right:0;padding:0 24px;text-align:center;opacity:0;transition:opacity .7s ease-in}
.way-on{opacity:1!important;transition:opacity 1.1s ease-out}
.way-place{bottom:21%}
.way-big{font-size:clamp(23px,2.35vw,38px);line-height:1.2;letter-spacing:.012em}
.way-small{font-size:clamp(16px,1.3vw,22px);letter-spacing:.012em;margin-top:.5em!important}
.way-pair{bottom:15%;display:grid;grid-template-columns:1fr 1fr;column-gap:clamp(56px,7vw,120px)}
.way-pair::before{content:"";position:absolute;z-index:-1;left:50%;top:50%;width:min(1560px,130%);height:270%;transform:translate(-50%,-50%);background:radial-gradient(closest-side,rgba(30,17,8,.72),rgba(30,17,8,.6) 42%,rgba(30,17,8,.2) 74%,transparent)}
.way-day{grid-column:1/-1;margin:0 0 1.1em!important}
.way-man{opacity:0;transition:opacity 1.1s ease-out}
.way-man:nth-of-type(1){text-align:right}.way-man:nth-of-type(2){text-align:left}
.way-name{font-size:clamp(30px,3.7vw,62px);line-height:1.05;letter-spacing:.005em}
.way-note{position:absolute;left:max(5.5%,env(safe-area-inset-left));top:13%;width:min(21em,44%);font-size:clamp(16px,1.32vw,23px);line-height:1.34;opacity:0;transition:opacity .6s ease-in}
.way-note::before{content:"";position:absolute;z-index:-1;left:-34%;right:-26%;top:-60%;bottom:-60%;background:radial-gradient(closest-side,rgba(30,17,8,.66),rgba(30,17,8,.5) 50%,rgba(30,17,8,.16) 78%,transparent)}
.way-note p{text-wrap:pretty}
.way-from{font-size:.8em;font-style:italic;color:#e2d5bb;margin-top:.45em!important}
.way-hint{bottom:5.5%;font-size:clamp(15px,1.12vw,19px);letter-spacing:.015em}
.way-hint::before{content:"";position:absolute;z-index:-1;left:50%;top:50%;width:460px;height:150px;transform:translate(-50%,-50%);background:radial-gradient(closest-side,rgba(30,17,8,.5),rgba(30,17,8,.24) 55%,transparent)}
.way-hint.way-on{opacity:.92!important;transition-duration:.5s}
.way-bar{width:132px;height:2px;margin:9px auto 0;background:rgba(255,246,226,.3);box-shadow:0 0 5px rgba(24,13,6,.7);opacity:0}
.way-bar i{display:block;height:100%;background:#fff6e2;transform:scaleX(0);transform-origin:0 50%}
.way-held .way-bar{opacity:1}
@media(max-width:620px),(max-aspect-ratio:1/1){.way-pair{grid-template-columns:1fr;row-gap:20px;bottom:16%}.way-man:nth-of-type(n){text-align:center}}
@media(max-height:520px){.way-pair{bottom:18%}.way-place{bottom:22%}.way-note{top:9%;font-size:15px}}
@media(prefers-reduced-motion:reduce){.way,.way *{transition-duration:.01s!important}}
@media(prefers-contrast:more){.way-hint.way-on{opacity:1!important}.way{text-shadow:0 0 3px #140a04,0 0 6px #140a04,0 0 14px #140a04}}
`;

// seconds: S, set by reading the words aloud twice
const PLACE_IN = 0.7, PLACE_OUT = 3.2; // from 0.7 s into `dark` to 3.2 s into `wait`
const PAIR_IN = 4, SECOND_MAN = 4.5, PAIR_OUT = 14; // first the house, then the names
const SKIP_IN = 4.6, SKIP_FOR = 5, IDLE_WALK = 2.2, IDLE_SAND = 11, MOVED = 0.35, NEED_FOR = 3.5, TAP = 0.12;

const WAY_ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], WAY_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const inWords = (n) => n < 20 ? WAY_ONES[n] : n < 100 ? WAY_TENS[Math.floor(n / 10)] + (n % 10 ? '-' + WAY_ONES[n % 10] : '') : String(n);
export function recordInWords(card) {
  const [f, w] = Array.isArray(card) ? card : []; if (!Number.isInteger(f) || f < 0) return ''; if (f === 0) return 'first fight';
  const fights = inWords(f) + (f === 1 ? ' fight' : ' fights'); return Number.isInteger(w) && w >= 0 && w <= f ? `${fights}, ${inWords(w)}${w === 1 ? ' win' : ' wins'}` : fights;
}
const wayUpper = (s) => s ? s[0].toUpperCase() + s.slice(1) : '', wayText = (s) => typeof s === 'string' ? s.trim() : '';
const wayKind = (f) => wayUpper(wayText(f?.man?.kind ?? f?.kind));

export function makeWords() {
  let root = null, sheet = null, note, notes = null, place, pair, hint, tell, bar, day, men, shown = {}, beatName = '', placed = false, taught = false, pad = false, look = 0, needed = 0, held = 0, still = 0, x0 = 0, z0 = 0, forced = '', forcedFor = 0, walkKey = 'W';
  const el = (cls, tag = 'p') => { const e = document.createElement(tag); e.className = cls; return e; };
  const show = (k, e, on) => { if (shown[k] === on) return; shown[k] = on; e.classList.toggle('way-on', on); };
  const write = (k, e, s) => { if (shown[k] !== s) { shown[k] = s; e.textContent = s; } };
  // on another keyboard the key in the place of W has another letter
  try { navigator.keyboard?.getLayoutMap?.().then((m) => { walkKey = (m.get('KeyW') || 'w').toUpperCase(); }).catch(() => {}); } catch { /* not allowed in this frame */ }

  function build() {
    try { sheet ??= new CSSStyleSheet(); sheet.replaceSync(WAY_CSS); if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } catch { return; } // no type, no words
    root = el('way', 'div'); root.lang = 'en'; shown = {};
    place = el('way-place', 'div'); place.append(el('way-big'), el('way-small'));
    pair = el('way-pair', 'div'); day = el('way-small way-day'); men = [0, 1].map(() => { const m = el('way-man', 'section'); m.append(el('way-name'), el('way-small')); return m; }); pair.append(day, ...men);
    hint = el('way-hint', 'div'); hint.setAttribute('role', 'status'); tell = el('way-tell'); bar = el('', 'i'); const line = el('way-bar', 'div'); line.append(bar); hint.append(tell, line);
    note = el('way-note', 'div'); note.append(el('way-fact'), el('way-from'));
    root.append(place, pair, note, hint); document.body.append(root);
  }
  const today = (S) => { const d = S?.opts?.day, t = wayText(d?.title); return d?.last ? (t ? `${t}. The last pair of the day` : 'The last pair of the day') : t; };
  function fill(S) {
    const o = S?.opts ?? {}; place.children[0].textContent = 'East Gate'; place.children[1].textContent = today(S) || 'Rome, about AD 95';
    ['me', 'foe'].forEach((who, i) => {
      const kind = wayKind(S?.[who]), name = wayText(o.names?.[who]), rec = recordInWords(o.cards?.[who]);
      men[i].children[0].textContent = name || kind; men[i].children[1].textContent = name && kind ? (rec ? `${kind}, ${rec}` : kind) : wayUpper(rec);
    });
  }
  const mark = (S) => { still = 0; if (S?.eye) { x0 = S.eye.x; z0 = S.eye.z; } };

  const words = {
    begin(S) { words.end(true); build(); beatName = ''; placed = false; look = needed = held = forcedFor = 0; forced = ''; notes = pick(wayKind(S?.me)); if (root) fill(S); mark(S); },
    beat(name, S) { beatName = name; mark(S); if (root && name === 'sand') { fill(S); day.textContent = placed ? '' : today(S); } }, // who has read the day in the dark does not read it again
    update(dt, S) {
      if (!root || !S) return; const b = S.beat ?? beatName, t = S.t ?? 0;
      if (S.eye && Math.hypot(S.eye.x - x0, S.eye.z - z0) > MOVED) mark(S); else still += dt;
      if ((look -= dt) < 0) { look = 0.5; try { pad = false; for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && g.mapping === 'standard') pad = true; } catch { /* not allowed in this frame */ } }
      if (forcedFor > 0) forcedFor -= dt; if (needed > 0) needed -= dt; const now = forcedFor > 0 ? forced : '';
      const where = (b === 'dark' && t > PLACE_IN && !S.short) || (b === 'wait' && placed && t < PLACE_OUT) || now === 'dark'; if (where) placed = true; show('place', place, where);
      const names = (b === 'sand' && t > PAIR_IN && t < (S.pairEnd ? S.pairEnd + 1 : PAIR_OUT)) || now === 'sand'; show('pair', pair, names); show('me', men[0], names); show('foe', men[1], names && (now === 'sand' || t > (S.secondAt ?? PAIR_IN + SECOND_MAN)));
      // one thing that is known, while nobody speaks
      const [from, to, which] = WHEN[b] ?? [], end = b === 'sand' ? (S.pairEnd ?? PAIR_OUT) + AFTER_NAMES[0] : Infinity;
      const fact = held > TAP || S.short || prefs().history === false ? null : t > from && t < to ? notes?.[which] : t > end && t < end + AFTER_NAMES[1] ? notes?.sand : null;
      if (fact) { write('fact', note.children[0], fact[0]); write('from', note.children[1], fact[1]); } show('note', note, !!fact);
      // the hint: the first time by itself, later only when he stands still or presses a key that does nothing
      const free = b === 'walk' || b === 'sand', idle = free && still > (b === 'walk' ? IDLE_WALK : IDLE_SAND), first = !taught && b === 'wait' && t > SKIP_IN || (S.short && b === 'call' && t > 1); if ((first && t > SKIP_IN + SKIP_FOR) || (free && placed)) taught = true;
      const walk = now === 'walk' || idle || (free && needed > 0), skip = now === 'skip' || first || (!free && needed > 0), hold = held > TAP;
      if (hold) write('tell', tell, 'Keep holding to skip'); else if (walk) write('tell', tell, touch.on ? 'Left thumb to walk' : pad ? 'Left stick to walk' : `Press ${walkKey} to walk`); else if (skip) write('tell', tell, touch.on ? 'Tap Step to advance. Hold to skip to the arena.' : pad ? 'Tap A to advance. Hold to skip to the arena.' : 'Tap Space to advance. Hold to skip to the arena.');
      show('hint', hint, hold || walk || skip); if (shown.held !== hold) { shown.held = hold; hint.classList.toggle('way-held', hold); }
      if (hold && shown.bar !== held) { shown.bar = held; bar.style.transform = `scaleX(${held})`; }
    },
    hold(k) { held = Math.min(1, Math.max(0, +k || 0)); },
    need() { needed = NEED_FOR; },
    line(name, seconds = 4) { forced = name; forcedFor = name ? seconds : 0; }, // 'dark', 'sand', 'walk' or 'skip'; nothing takes it away
    end(now = false) { // the words fade while the bout is already on, then nothing is left
      const r = root; root = null; if (!r) return; const off = () => { r.remove(); if (!root && sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); };
      if (now === true) return off(); r.classList.add('way-gone'); setTimeout(off, 400);
    },
  };
  return words;
}
