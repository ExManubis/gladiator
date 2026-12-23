// What is said in the course of a bout: every event of src/fight/bout.js may bring a line, and mostly brings none. voice.js picks the words and plays them.
// All numbers are S (assumed).
// How rarely: [chance, seconds before the same again]. Orders of the referee are not in here, they are always given.
const RARE = { habet: [0.7, 16], hurt: [0.25, 25], taunt: [0.16, 40], flees: [0.6, 40], jeer: [0.5, 28], refuse: [0.5, 0], thanks: [0.7, 0], wait: [0.5, 20], emperor: [0.6, 20], praise: [0.9, 20], fine: [0.6, 30], warn: [1, 9] };
const HEAVY = 18, GRAVE = 32, SPLIT = 0.14, ANSWER = 2.2; // a wound (of 100) for which the house shouts habet, and one that looks like the end; how near to half the house is when both sides are heard; seconds between turning a blow aside and the answer that is a fine one
const QUIET = 3.5;                                        // seconds without speech before anybody says what he need not
// So many lines may have been spoken in the last minute for one more of this kind. What starts, stops and ends a fight is always said.
const MOST = [[/^ref\.(begin|stop|apart|resume|hold|draw|strike)$/, 99], [/^(herald|editor)\./, 8], [/^ref\./, 6], [/^crowd\.(missum|iugula)$/, 7], [/./, 4]];
export const most = (cue) => MOST.find(([r]) => r.test(cue))[1];

// v: { clock(), idle() seconds without speech or 0, plan(cue, opts, wait, life, tag), planned(), drop(tag), silence(which), mine() where the player's voice comes from }
//   life: how long a line may wait for others to finish; tag: what kind of moment it belongs to
export function makeCourse(ctx, v) {
  let bout = null, wasAt = {}, turned = null, sword = false;
  const { plan, drop } = v, rarely = (name) => { const [p, gap] = RARE[name], t = v.clock(); if (t - (wasAt[name] ?? -999) < gap || Math.random() > p) return false; wasAt[name] = t; return true; }, calm = () => !v.planned() && v.idle() > QUIET;
  const called = (B, f) => { const N = B.opts?.names ?? ctx.fight?.opts?.names; return { name: N && (f === B.fighters[B.player] ? N.me : N.foe), kind: f?.man.kind }; }, fingerUp = (B) => B.fighters[B.loser]?.man.finger || B.state === 'verdict'; // what the herald calls a man; has the finger been raised?
  // R: a line of the referee. S: the same, when it stands for the text of this event on the screen. foe: a line of the other man; the player's own man says nothing the player has not said himself, but that he gives in
  const EVENT = {
    ready(q, d, { S }) { S('ref.ready', {}, 0.1); },
    begin(q, d, { S }) { drop(); S('ref.begin', { force: true }); },
    warn(q, d, { S, foe, B }) {
      drop('talk'); if (rarely('warn')) S(d.why === 'run' ? 'ref.run' : 'ref.attack', {}, 0, 1);
      if (d.why === 'run' && q === B.fighters[B.player] && rarely('flees')) foe(B.fighters[1 - B.player], 'foe.taunt', { when: 'run' }, 2.2, 1.6); else if (rarely('jeer')) plan(d.why === 'run' || Math.random() < 0.5 ? 'crowd.jeer' : 'crowd.strike', { when: [d.why, d.why === 'run' && q?.man.kind === 'retiarius' ? 'retiarius runs' : null] }, 2.2, 1.2);
    },
    stop(q, d, { R, S }) { drop(); const W = d.why, m = q?.man; S(W === 'clinch' ? 'ref.apart' : 'ref.stop', { force: true }); if (W === 'rest') R('ref.rest', {}, 1.6, 2); if (W === 'gear') R('ref.gear', { kind: m?.kind, needs: m?.hasShield && m.modeL !== 1 ? 'shield' : null }, 1.3, 1.6); },
    resume(q, d, { S }) { drop(); S('ref.resume', { force: true }); },
    foul(q, d, { S, B }) { drop('talk'); S('ref.foul', { when: d.yielded && fingerUp(B) ? 'yielded' : null }, 0, 0.8); },
    appeal(q, d, { R }) { drop(); v.silence((l) => l.who !== 'referee'); if (d.draw) R('ref.stop', { force: true }); else if (d.how !== 'would not fight') R('ref.hold', { force: true }, 0.3); },
    hush(q, d, { foe }) { foe(q, 'foe.yield', {}, 0.35, 1); },
    clamour(q, d) { const when = d.draw ? 'draw' : null; plan(d.release ? 'crowd.missum' : 'crowd.iugula', { when }, 0, 1, 'house'); if (!d.draw && Math.abs((d.share ?? 1) - 0.5) < SPLIT) plan(d.release ? 'crowd.iugula' : 'crowd.missum', {}, 1, 1.8, 'house'); }, // a divided house: the others are heard too
    box(q, d, { R }) { if (rarely('emperor')) plan('crowd.emperor', {}, 0.3, 1.4, 'house'); else if (rarely('wait')) R('ref.wait', {}, 0.4, 1.2); },
    verdict(q, d, { R, foe, B }) {
      drop('house'); if (d.released === null) return; if (d.draw) return void R('ref.draw', {}, 0.8, 2); if (!d.released) { if (rarely('refuse')) plan('editor.refuse', {}, 0.7, 1, 'herald'); return; }
      plan('herald.mercy', { fill: called(B, q) }, 0.9, 1.5, 'herald'); if (rarely('thanks')) foe(q, 'foe.thanks', {}, 2.2, 3);
    },
    order(q, d, { R, B }) { drop(); R('ref.strike', { to: B.loser === B.player ? 'loser' : 'winner', polite: true }, 0.2, 2); }, // the text on the screen tells the player what he can do: it stays
    spared(q, d, { foe, B }) { drop(); plan('crowd.praise', {}, 0.2, 1, 'house'); if (rarely('thanks')) foe(B.fighters[B.loser], 'foe.thanks', {}, 1.8, 2.5); },
    blow() { drop(); v.silence((l) => l.who === 'gladiator' || l.who === 'me'); },
    parry(q) { turned = { q, t: v.clock() }; },
    wound(q, d, { foe, B }) {
      if (B.state !== 'fight' || !calm()) return; const w = d.wound ?? 0, open = d.bare ?? w > 7, me = B.fighters[B.player];
      if (open && turned && turned.q === d.by && v.clock() - turned.t < ANSWER && w >= HEAVY * 0.5 && rarely('fine')) return void plan('crowd.praise', {}, 0.5, 0.8, 'house');
      if (open && w >= HEAVY && rarely('habet')) return void plan('crowd.habet', { when: w >= GRAVE ? 'grave wound' : null }, 0.4, 0.5, 'house'); // with the roar that feel.js asks for
      if (open && w >= HEAVY * 0.6 && q !== me && rarely('hurt')) foe(q, 'foe.hurt', {}, 0.45, 0.4); else if (q === me && rarely('taunt')) foe(B.fighters[1 - B.player], 'foe.taunt', {}, 0.9, 0.6);
    },
    shove(q, d, { foe, B }) { if (B.state === 'fight' && !d.firm && q === B.fighters[B.player] && calm() && rarely('taunt')) foe(B.fighters[1 - B.player], 'foe.taunt', {}, 0.8, 0.6); },
    end(q, d, { B }) {
      drop('talk'); const r = d.result ?? {}; if (r.draw) return void plan('herald.draw', {}, 1.2, 4, 'herald'); const w = B.fighters[r.winner ?? 0];
      plan('herald.won', { fill: called(B, w) }, 1.2, 4, 'herald'); if (r.sword && !sword) { sword = true; plan('herald.sword', { fill: called(B, w) }, 5, 5, 'herald'); }
    },
    gift(q, d, { B }) { if (d.what === 'sword' && !sword) { sword = true; plan('herald.sword', { fill: called(B, q) }, 0.6, 5, 'herald'); } },
    palm() { if (rarely('praise')) plan('crowd.praise', { when: 'win' }, 0.4, 7, 'house'); },
  };
  EVENT.netted = EVENT.shove;
  return {
    get bout() { return bout; }, leave() { bout = null; },
    // kind, who, d: as the bout tells them. Gives back whether there was anything to think about
    hear(kind, who, d, B) {
      const f = EVENT[kind]; if (!f || !B || B.lesson) return false; if (B !== bout) { bout = B; wasAt = {}; turned = null; sword = false; drop(); }
      const ref = B.refs?.[0]?.m, T = d?.say ? { replaces: kind } : {}, R = (cue, o, wait = 0, life = 0.6) => plan(cue, { at: () => ref?.head, ...o }, wait, life, 'order'), S = (cue, o, ...more) => R(cue, { ...o, ...T }, ...more);
      const foe = (q, cue, o, ...more) => { const me = !!q && q === B.fighters[B.player]; if (q && (!me || cue === 'foe.yield')) plan(cue, { ...o, as: me ? 'me' : 'foe', at: me ? v.mine : () => q.man.head }, ...more); };
      f(who, d ?? {}, { R, S, foe, B }); return true;
    },
  };
}
