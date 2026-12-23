// What the ending of a bout sounds like. Silence does most of the work: noise, hush for the box, the answer, and then either the release of it or hardly anything.
// Only this file moves the audience while it runs (scene `hold`, src/sound.js); blows, steps, dropped gear and breath of the men still come from src/arena.js and src/fight/feel.js.
// The house calls "mitte" (let him go; Martial, Spectacles 29, has the crowd ask for missio) and "iugula" (cut his throat; Seneca, Letters 7.5, has "occide", kill). R that it did, S which words and how it sounded.
// The recordings hold no words, only voices with two beats and with three (tools/sound/end.py). No music. When, how loud and where: all S, checked by tools/ending/sound_check.mjs and by nobody's ear.
import { point, CENTRE } from '../plan.js';
import { D, LEVEL } from '../seating.js';

const FROM_BOX = [3, 4, 2, 5, 1, 6, 0, 7];               // the eight stands of src/sound.js in the order in which a hush reaches them that starts under the emperor's box
const AT = [...Array(8).keys()].map((i) => point(CENTRE[5 + i * 10], D(20), LEVEL.primum.y + 5));
const MUTED = 0.8, DEAD = 1.5, AFTER = 4;                // S  seconds: the world is far away after the last blow; hearing goes; nobody speaks after the thrust
const GRANT = 0.5;                                       // share of the house above which most want him to live
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), rand = (a, b) => a + Math.random() * (b - a), pick = (l) => l[(Math.random() * l.length) | 0], all = (v) => Array(8).fill(v);

export function makeVoices(ctx) {
  let E = null, now = 0, beat = '', since = 0, told = false, over = null, bed = all(1), turn = 0, next = 0, last = null, nearest = -1, swell = -9, idle = 0, board = false, foot = true, dead = false, granted = null; const later = [];
  const S = () => ctx.sound, scene = (o, tau) => S()?.scene?.(o, tau), soon = (t, f) => later.push([now + t, f]);
  const still = (tau, wait) => S()?.still?.(tau, wait), say = (name, at, o = {}) => S()?.event?.(name, at, { ...o, own: true });
  const chest = (m) => [m.x, (m.y ?? 0) + 1.1, m.z], feet = (m) => [m.x, (m.y ?? 0) + 0.08, m.z], mouth = (m) => [...(m.head ?? [m.x, 1.5, m.z])];
  const mine = (m) => !!m && E?.me?.man === m, share = () => clamp(Number.isFinite(E?.bout?.share) ? E.bout.share : 0.5);
  const man = (i) => E?.bout?.fighters?.[i]?.man ?? null, loser = () => man(E?.bout?.loser), winner = () => man(E?.bout?.winner), lost = () => mine(loser()), won = () => !lost();
  const body = (name, o) => say(name, null, { ...o, inner: true });     // his own, heard from within
  const voice = (m, name, o = {}) => (mine(m) ? body(name, { ...o, dull: E.me?.kind?.armour?.head > 0.5 ? 2200 : 9000 }) : say(name, mouth(m), o));
  const stand = (p) => { let k = 0, b = 1e9; for (let i = 0; i < 8; i++) { const d = Math.hypot(p[0] - AT[i][0], p[2] - AT[i][2]); if (d < b) { b = d; k = i; } } return k; };
  const ground = (v, tau = 0.4) => { bed = Array.isArray(v) ? v : all(v); scene({ bed: bed.slice() }, tau); };
  const round = (v, time, tau = 0.35) => FROM_BOX.forEach((k, i) => soon((i >> 1) * (time / 4), () => { bed[k] = v; scene({ bed: bed.slice() }, tau); }));   // it runs round the bowl on both sides
  const far = () => pick([0, 1, 5, 6, 7]);

  // ---- two parties. The part that draws the cloths knows where they sit and which of them shouts now; without it they sit here and there by the share
  let seats = null; const sides = () => {
    const l = ctx.ending?.part?.('house')?.parties, yes = [], no = []; if (l?.length) { for (const p of l) if (p?.at) (p.want === 'let go' ? yes : no).push([stand(p.at), p.k ?? 0.5]); if (yes.length || no.length) return { yes, no }; }
    if (!seats) { const n = Math.round(clamp(share() * 1.15 - 0.075) * 8), order = [...FROM_BOX].sort(() => Math.random() - 0.5); seats = { yes: order.slice(0, n).map((k) => [k, 0.6]), no: order.slice(n).map((k) => [k, 0.6]) }; } return seats; };
  function call(side, k) { // k: how loud, 0..1
    const s = sides(), l = side > 0 ? s.yes : s.no, w = side > 0 ? share() : 1 - share(); if (w < 0.04) return; const n = 1 + Math.round(3.4 * w * k), from = l.length ? l : [[far(), 0.5]];
    for (let i = 0; i < n; i++) { const [at] = pick(from); say(w < 0.12 ? 'c_lone' : side > 0 ? 'c_yes' : 'c_no', AT[at], { stand: at, gain: (0.4 + 1.7 * k) * Math.sqrt(w + 0.1), delay: i * rand(0.05, 0.22), rate: rand(0.97, 1.03) }); }
  }
  function shout() { // they answer each other, faster and louder; the greater side answers for longer
    const t = now - since, k = clamp(t / 3.6), s = share(); if (now < next) return; const side = turn; turn = -turn; call(side, 0.1 + 0.9 * k);
    const w = side > 0 ? s : 1 - s; next = now + (w < 0.12 ? 0.25 : 0.55 + 0.45 * w - 0.2 * k); if (t < 5) scene({ excite: 0.15 + 0.67 * k, bed: 0.6 + 0.4 * k }, 0.4);
    if (k > 0.45 && now - swell > 4.5) { swell = now; const yes = s > GRANT, whole = (y, g) => { const from = all(0.15); for (const [i] of sides()[y ? 'yes' : 'no']) from[i] = 1; say(y ? 'mitte' : 'iugula', null, { gain: g, stands: from }); }; whole(yes, 0.75 + 0.7 * Math.abs(s - 0.5)); if (Math.abs(s - 0.5) < 0.22) soon(1.1, () => { if (beat === 'house') whole(!yes, 0.75); }); }
  }

  // ---- hardly anything: his breath, the awning, one man who coughs
  const cloth = (g = 1) => { const a = rand(0, 6.283); say(pick(['flap', 'flap', 'rope', 'creak']), [24 * Math.cos(a), 34, 20 * Math.sin(a)], { gain: 1.5 * g, rate: rand(0.75, 0.95) }); };   // the edge of the awning hangs over the seats, about 34 m above the sand
  const cough = (g = 1) => say('c_cough', null, { stand: far(), gain: 0.5 * g });
  function quiet() { if (now < next) return; const was = idle; do idle = (Math.random() * 3) | 0; while (idle === was); next = now + rand(1.9, 4.2); if (idle === 0) cough(rand(0.6, 1)); else cloth(rand(0.6, 1)); }

  // ---- the beats
  const on = {
    fall() { // the last blow: the world goes dull, only his own body is left; then the roar breaks in
      if (E.bout?.draw) { scene({ hold: true, excite: 0.75, clap: 0, talk: 1 }, 0.3); return; }   // nobody was struck
      scene({ hold: true, excite: 0.95, clap: 0, talk: 0, crowd: 0.8, ear: 330, level: 0.32 }, 0.03); ground(0.8, 0.2); body('breath', { gain: 3.2, rate: 0.82, dull: 1900 }); body('heart', { gain: 1 }); body('heart', { gain: 0.8, delay: 0.72 });
      soon(MUTED, () => { scene({ ear: 20000, level: 1, crowd: 1, talk: 1 }, 0.09); ground(1.1, 0.15); say('cheer', null, { gain: 0.75 }); }); soon(1.05, () => say('habet', null, { gain: 0.45 }));
    },
    appeal() { scene({ excite: 0.3, talk: 0.4, breath: 1.3 }, 0.5); ground(0.95, 0.7); const l = loser(), w = winner(); if (w) say('armour', chest(w), { gain: 1.1, delay: 0.5 }); if (l) { say('armour', chest(l), { gain: 1.3, delay: 0.9 }); say('armour', chest(l), { gain: 0.8, delay: 2.3 }); } soon(0.5, () => still(1.1)); },
    house() { seats = null; turn = share() > GRANT ? 1 : -1; next = now; swell = now - 2.4; scene({ talk: 0, breath: 1 }, 0.9); ground(0.6, 0.6); },
    box() { scene({ excite: 0.05, talk: 0, clap: 0, breath: 0.9 }, 0.5); round(0.07, 1.7); still(0.25, FROM_BOX.map((_, i) => (FROM_BOX.indexOf(i) >> 1) * 0.42)); const yes = share() > GRANT;
      soon(2.15, () => cloth()); if (share() > 0.12 && share() < 0.95) soon(2.7, () => lone(yes ? 1 : -1)); soon(3.5, () => cloth(0.8)); next = now + 4.6; },
    answer() { later.length = 0; if (granted !== null) react(); },
    mercy() { const l = loser(); scene({ excite: 0.6, talk: 1, breath: 1.4 }, 0.8); if (E.bout?.draw) scene({ clap: 0.75 }, 0.5); else if (l) voice(l, 'exhale', { gain: mine(l) ? 1.5 : 1.3, delay: 0.35 }); },
    refusal() { hush(0.6); }, offer() { hush(0.4); }, order() { hush(0.4); },
    dead() { if (!mine(loser())) { scene({ talk: 0 }, 0.3); next = 1e9; } },
    palm() { if (lost()) { scene({ crowd: 0.6, clap: 0.16, excite: 0.22, talk: 0.4 }, 1); ground(0.5, 1); } else { scene({ crowd: 1, clap: killed() ? 0.4 : 0.7, excite: killed() ? 0.4 : 0.65, talk: 1, breath: 1 }, killed() ? 1.4 : 0.6); ground(1, killed() ? 1.6 : 0.6); } },
    lap() { on.palm(); nearest = -1; next = now + 0.6; swell = now - 3; },
    way() { if (won()) { scene({ clap: 0.4, excite: 0.45, talk: 0.7 }, 1.2); ground(0.8, 1.2); } else on.palm(); },
    gate() { scene({ clap: 0.12, excite: 0.25, talk: 0.25, breath: 1.3 }, 1.5); ground(0.4, 2); },
  };
  const killed = () => E?.bout?.result?.how === 'killed' || dead;
  function lone(side) { say('c_lone', null, { stand: far(), gain: 0.35, rate: side > 0 ? 1.03 : 0.9 }); }
  function hush(tau) { if (beat !== 'dead' && !dead) { scene({ excite: 0.05, clap: 0, talk: 0, breath: 1.2 }, tau); ground(0.045, tau); next = Math.max(next, now + 0.8); } }
  const react = () => { const g = granted; soon(0.45, () => answered(g)); };   // they have to see his hand first
  function answered(free) {
    if (over !== null) return; over = free; const s = share(); scene({ crowd: 1, talk: 1 }, 0.1);
    if (free) { // the bowl breaks open
      scene({ excite: 0.95, clap: 0.35, breath: 1 }, 0.25); ground(1.15, 0.2); say('cheer', null, { gain: 1.2 }); say('cheer', null, { gain: 0.75 + 0.4 * s, delay: 0.7 }); soon(1.6, () => { scene({ clap: lost() ? 0.4 : 0.65 }, 0.8); say('applause', null, { gain: 0.6 }); });
    } else { // one low sound of the whole house, for or against, that is over almost as soon as it came
      scene({ excite: 0.4, clap: 0, talk: 0 }, 0.2); ground(0.5, 0.25); if (s > GRANT) { say('groan', null, { gain: 0.5 + 0.45 * s }); for (let i = 0; i < 3; i++) say('c_boo', null, { stand: far(), gain: 0.6 * s, delay: rand(0.3, 0.9) }); } else { say('iugula', null, { gain: 0.6 }); say('cheer', null, { gain: 0.6 - 0.5 * s }); }
      soon(1.35, () => { still(0.35); scene({ excite: 0.05, breath: 1.2 }, 0.32); ground(0.045, 0.3); }); next = now + 3.4;
    }
  }
  function thrust(d) {
    const l = loser(), w = winner(), at = Array.isArray(d?.at) ? [...d.at] : l ? mouth(l) : null; if (dead) return; dead = true; later.length = 0; if (at) { say('stab', at, { gain: 1.05 }); say('body', at, { gain: 0.45, rate: 0.85, delay: 0.004 }); say('pull', at, { gain: 1, delay: 0.42 }); } if (w && !mine(w)) say('breath', mouth(w), { gain: 1.2, rate: 1.1, delay: 0.1 });
    for (const q of ctx.fight?.feel?.men ?? []) if (q.m === l) q.silent = true;
    if (mine(l)) { // his hearing goes before the light does
      body('body', { gain: 0.8, rate: 0.6, dull: 700 }); scene({ ear: 170, level: 0.5, excite: 0.3, talk: 0, breath: 0 }, 0.42); ground(0.5, 0.4); say('gasp', null, { gain: 0.5, delay: 0.15 }); body('heart', { gain: 0.9, delay: 0.35 }); body('heart', { gain: 0.55, rate: 0.9, delay: 1.45 });
      body('exhale', { gain: 1.5, rate: 0.86, delay: 0.85, dull: 3000 }); soon(DEAD - 0.35, () => scene({ level: 0 }, 0.16)); soon(DEAD, () => scene({ level: 0 }, 0.05)); return; }
    scene({ crowd: 1, excite: 0.02, talk: 0, clap: 0, breath: 1.1 }, 0.05); ground(0.03, 0.1); say('gasp', null, { gain: 0.34, delay: 0.16 }); soon(1.5, () => still(0.4)); soon(AFTER, () => { scene({ excite: 0.14 }, 0.8); ground(0.5, 1.5); }); soon(AFTER + 1.2, () => { if (beat === 'dead' || beat === 'blow') say('c_ooh', null, { stand: far(), gain: 0.35, rate: 0.85 }); });
  }

  // the older names of the bout, for as long as it does not tell the beats itself
  const OLD = { appeal: 'fall', clamour: 'house', box: 'box', order: 'order', palm: 'lap' };
  function enter(name) { if (!on[name] && name !== 'blow') return; if (beat === name) return; beat = name; since = now; on[name]?.(); }
  const hear = {
    beaten() { if (!beat) enter('fall'); }, appeal() { if (!beat) enter('fall'); if (!told) soon(1.3, () => { if (beat === 'fall') enter('appeal'); }); },
    verdict(d) { if (d.released === null || d.released === undefined) { scene(null, 0.8); beat = ''; return; } granted = !!d.released; if (!told) enter('answer'); else if (/answer|mercy|refusal/.test(beat)) react(); if (!told) soon(1.5, () => enter(d.released ? 'mercy' : 'refusal')); },
    blow(d) { if (d.death === false) return; thrust(d); }, fall() { const l = loser(); if (l && dead) say('collapse_gear', feet(l), { gain: 0.45, delay: 0.62 }); },
    spared() { later.length = 0; over = true; beat = 'spared'; scene({ crowd: 1, excite: 0.55, talk: 1, breath: 1.2 }, 0.3); ground(0.8, 0.6); say('gasp', null, { gain: 0.6 }); say('mitte', null, { gain: 0.6, delay: 0.7 }); const l = loser(); if (l) voice(l, 'exhale', { gain: 1.3, delay: 0.8 }); if (share() < 0.4) for (let i = 0; i < 3; i++) say('c_boo', null, { stand: far(), gain: 0.5, delay: 1 + i * 0.5 }); },
    palm() { if (lost()) say('cheer', null, { gain: 0.28 }); else { say('cheer', null, { gain: killed() ? 0.5 : 0.8 }); say('applause', null, { gain: 0.55, delay: 0.5 }); } },
    gift(d) { const m = d.who ?? winner() ?? E?.me?.man; if (d.what === 'money' && m) { const p = Array.isArray(d.at) ? d.at : [m.x + 0.35 * Math.sin(m.yaw ?? 0), 1.05, m.z + 0.35 * Math.cos(m.yaw ?? 0)]; say('coins', p, { gain: 1 }); say('coins', p, { gain: 0.55, delay: 0.85, rate: 1.06 }); } },
    lift() { const l = loser(); if (l) { say('creak', feet(l), { gain: 0.8, rate: 1.15 }); say('effort', [l.x + 0.8, 1.2, l.z], { gain: 0.5, rate: 0.9, delay: 0.1 }); say('armour', chest(l), { gain: 0.8, delay: 0.3 }); } },
  };

  // ---- the lap: the part of the seating he comes to is the loudest, and cries out when he gets there
  function follow() {
    const w = winner() ?? E.me?.man; if (!w) return; if (now < next) return; next = now + 0.45; const p = [w.x, 0, w.z], v = Math.hypot(w.vx ?? 0, w.vz ?? 0), k = stand(p), hot = AT.map((a) => { const d = Math.hypot(a[0] - w.x, a[2] - w.z); return 0.55 + 1.5 * clamp(1.35 - d / 48); });
    ground(hot, 0.6); scene({ excite: won() ? 0.8 : 0.3 }, 0.6); if (Math.random() < 0.55) say(pick(['c_cheer', 'c_clap', 'c_whoop', 'c_cheer']), null, { stand: k, gain: (won() ? 1.2 : 0.35) * (v > 0.4 ? 1 : 0.7) });
    if (k !== nearest && now - swell > 4) { if (nearest >= 0) { swell = now; const s = all(0); s[k] = 1; s[(k + 1) & 7] = s[(k + 7) & 7] = 0.35; say('cheer', null, { gain: won() ? 1.2 : 0.35, stands: s }); } nearest = k; }
  }
  function steps() { // his own feet: a lame one drags; under the arch there is stone below the sand
    const m = E.me?.man, f = m?.feet?.[0]; if (!f) return; const hit = f.on && !foot; foot = f.on; if (!hit) return; const v = Math.hypot(m.vx ?? 0, m.vz ?? 0); if (v < 0.2) return;
    if (lost() && over) say('drag', [f.x ?? m.x, 0.05, f.z ?? m.z], { gain: (E.me.strength ?? 60) < 60 ? 1 : 0.55 }); if (beat === 'gate') say('stone', feet(m), { gain: 0.5, rate: 0.95 });
  }

  return {
    start(e) { E = e; now = 0; later.length = 0; beat = ''; told = dead = false; over = granted = null; bed = all(1); seats = null; next = 0; nearest = -1; swell = -9; board = false; foot = true; scene(null, 0.2); },
    on(kind, who, d) { if (kind === 'beat') { told = true; if (d?.name === 'answer' && granted === null && typeof E.bout?.released === 'boolean') granted = E.bout.released; enter(d?.name); return; } hear[kind]?.({ who: who?.man, ...d }); if (!told && OLD[kind]) { if (kind === 'palm') soon(4, () => enter('lap')); else enter(OLD[kind]); } },
    update(dt) {
      if (!E || !beat) return; now += dt / clamp(ctx.fight?.slow || 1, 0.05, 1); // his ears do not slow down with the picture
      for (let i = 0; i < later.length; i++) if (later[i][0] <= now) { const [[, f]] = later.splice(i--, 1); f(); }
      const l = loser(), held = l?.modeL === 1; if (l && board && !held && !dead) say('collapse_gear', feet(l), { gain: 0.55, delay: 0.38 }); board = held;   // the shield goes down in the sand
      if (beat === 'house') shout(); else if (dead ? false : /^(box|refusal|offer|order)$/.test(beat)) quiet(); else if (beat === 'lap') follow(); steps();
    },
    stop() { later.length = 0; beat = ''; E = null; scene(null, 0.5); },
  };
}
