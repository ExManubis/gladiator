// Page for tools/intro/words_shot.mjs: the words of src/intro/words.js over a still picture.
import { makeWords } from '../../src/intro/words.js';
const back = document.getElementById('back'); Object.assign(back.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', objectFit: 'cover' });
const W = makeWords({}), S = { beat: 'dark', t: 0, short: false, at: 0, eye: { x: 53, y: 2, z: 0 }, me: { man: { kind: 'murmillo' } }, foe: { man: { kind: 'thraex' } }, opts: {} };
window.words = W; window.S = S;
window.play = (beats, dt = 0.05) => { W.begin(S); for (const [b, to, f] of beats) { S.beat = b; S.t = 0; W.beat(b, S); while (S.t < to) { S.t += dt; f?.(S); W.update(dt, S); } } };
window.picture = (src, dim = 1) => { back.src = src; back.style.filter = `brightness(${dim})`; return back.decode(); };
window.ok = true;
