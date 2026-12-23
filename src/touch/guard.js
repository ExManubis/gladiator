// Phones end a page that needs too much memory, without a word, and load it again: over and over. Here the page writes down how far it has come.
// If the last visit ended in the middle, it does not start by itself again: it says where it stopped, and waits for a tap.
// No three.js here, and nothing that may fail: storage can be closed to a page in a frame.
const KEEP = 'colosseum last start', FRESH = 15 * 60e3;
let now = null, facts = () => '';
const write = () => { try { if (now) localStorage.setItem(KEEP, JSON.stringify(now)); else localStorage.removeItem(KEEP); } catch { /* no memory in this frame */ } };
const read = () => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? 'null'); return l && Date.now() - l.t < FRESH ? l : null; } catch { return null; } };

export const about = (fn) => { facts = fn; }; // fn(): a few words on memory and the graphics card, written down with every step
export function at(step) { let more = ''; try { more = facts(); } catch { /* not yet */ } now = { step, more, t: Date.now() }; write(); }
// Whoever leaves in the ordinary way is no failure; the system may also end a page that nobody looks at.
let left = null; addEventListener('pagehide', () => { now = null; write(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { left = now; now = null; write(); } else if (left) { now = { ...left, t: Date.now() }; left = null; write(); } });

// Resolves at once after an ordinary visit, else when the player taps.
export function check() {
  const old = read(); if (!old) return Promise.resolve(); now = null; write();
  return new Promise((go) => {
    const box = document.createElement('div'), put = (tag, text, name) => { const e = document.createElement(tag); e.textContent = text; if (name) e.className = name; box.append(e); return e; }; box.id = 'stopped'; box.setAttribute('role', 'alertdialog');
    put('h2', 'The game was stopped'); put('p', 'The browser closed it, most likely because this device ran out of memory. Closing other tabs and apps may help.');
    put('p', `It got as far as: ${old.step}.${old.more ? ` ${old.more}` : ''}`, 'small'); put('button', 'Try again').addEventListener('click', () => { box.remove(); go(); }); document.body.append(box);
  });
}
