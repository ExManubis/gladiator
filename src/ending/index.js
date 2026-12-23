// The ending as the player sees and hears it. src/fight/ending.js decides what happens on the sand; the parts here only listen, look and draw. docs/ENDING.md
// Each part: make(ctx) gives { start(E), on(kind, who, d), steer(dt, E), update(dt, E), eyes(dt, E), stop(), slow }, all optional. A part that fails is left out, and the bout goes on.
//   steer: before the men move, when the look is decided (E.view.yaw, pitch). update: after they have moved. eyes: last, the camera stands where view.js has put it and may be changed
//   E: { bout, view, me, foe, player (0, 1), input, camera, t (seconds since the end began, or -1), beat }
import { makeEyes } from './eyes.js';
import { makeBox } from './box.js';
import { makeHouse } from './house.js';
import { makeThings } from './things.js';
import { makeVoices } from './voices.js';
import { makeWords } from './words.js';

export function addEnding(ctx) {
  const parts = [], E = { bout: null, view: null, me: null, foe: null, player: 0, input: null, camera: ctx.camera, t: -1, beat: '' };
  for (const [name, make] of Object.entries({ eyes: makeEyes, box: makeBox, house: makeHouse, things: makeThings, voices: makeVoices, words: makeWords })) try { const p = make(ctx); if (p) parts.push(Object.assign(p, { name })); } catch (e) { console.warn('ending:', name, e); }
  const all = (what, ...a) => { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; if (!p[what]) continue; try { p[what](...a); } catch (e) { console.warn('ending:', p.name, what, e); try { p.stop?.(); } catch { /* it is gone */ } parts.splice(i, 1); } } };
  const F = { E, get on() { return !!E.bout; }, get slow() { let s = 1; for (const p of parts) s = Math.min(s, p.slow ?? 1); return s; }, part: (n) => parts.find((p) => p.name === n),
    start(o) { F.stop(); Object.assign(E, o, { t: -1, beat: '' }); all('start', E); },
    hear(kind, who, d) { if (!E.bout) return; if (E.t < 0 && kind === 'appeal') E.t = 0; if (kind === 'beat') E.beat = d.name; all('on', kind, who, d, E); },
    steer(dt) { if (E.bout) all('steer', dt, E); }, update(dt) { if (!E.bout) return; if (E.t >= 0) E.t += dt; all('update', dt, E); }, eyes(dt) { if (E.bout) all('eyes', dt, E); },
    stop() { if (!E.bout) return; all('stop'); Object.assign(E, { bout: null, view: null, me: null, foe: null, input: null, t: -1, beat: '' }); } };
  return (ctx.ending = F);
}
