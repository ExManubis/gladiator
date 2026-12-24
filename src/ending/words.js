// The spoken words of the ending, and the only place that asks for them: who may speak at which beat, and for how long. The wordings and voices: src/voice/voice.js; the wordless shouts below them: voices.js.
// S, all of it: that a referee, a crier and the house speak at these moments, and the seconds. The emperor says nothing, he decides by hand.
//   fall      nobody            appeal   the referee holds the winner back, a man who gave in may speak      house    the house, for or against, by bout.share
//   box       the crier asks for silence at once, then nobody                   answer   a second of nothing
//   mercy     the referee lets the beaten man go                                order    the referee, one word; then nothing at all until the man is dead, and a while after
//   palm, lap the crier names the winner; the house praises him, counts the gold, or hears that he is free
const MOST = { hold: 1.5, stop: 1.5, quiet: 1.5, free: 1, draw: 2.1, strike: 1, won: 3, praise: 1.5, count: 4, sword: 5 }; // seconds a line may last
const HOUSE = { first: 0.4, pause: [0.15, 0.45], most: 2.1, least: 1.5, spare: 0.15, long: 4.5, draw: 3.2 }; // seconds before the first wave and between two; the longest wave; no wave begins with less time left; silence kept before the box; how long the beat lasts
const ALONE = 0.1, SPLIT = 0.23, STILL = 1.05;           // a side smaller than this share is not heard; so near to half and the two sides answer each other in turn; seconds after his answer in which nobody speaks
const rand = (a, b) => a + Math.random() * (b - a);

export function makeWords(ctx) {
  let E = null, now = 0, beat = '', ends = 0, side = 0, answered = -9, won = false, counted = false, praised = false; const todo = [];
  const bout = () => E?.bout, man = (i) => bout()?.fighters?.[i] ?? null, gone = () => !!bout()?.dark; // the player is dead: he hears no more words
  // f gives back what was said, or nothing; then it is tried again until `life` seconds are over (somebody else speaks, or the recording is still being read)
  const plan = (wait, life, f) => todo.push({ at: now + wait, end: now + wait + life, f }), say = (cue, o) => ctx.voice?.say?.(cue, o), hush = () => { todo.length = 0; ctx.voice?.stop?.(); };
  const referee = (cue, max, o = {}) => say(cue, { at: () => bout()?.refs?.[0]?.m?.head, max, ...o });
  const called = (f) => { const N = bout()?.names ?? bout()?.opts?.names ?? ctx.fight?.opts?.names; return { name: N && (f === E.me ? N.me : N.foe), kind: f?.man?.kind }; };
  const share = () => { const s = bout()?.share; return Number.isFinite(s) ? s : 0.5; };

  // One side after the other where the house is divided, the greater one first and more often; the words come out of the stands where that side sits
  function wave() {
    const left = ends - now - HOUSE.spare; if (beat !== 'house' || left < HOUSE.least) return true; const s = share(), draw = !!bout().draw;
    const want = draw || s > 1 - ALONE ? 1 : s < ALONE ? -1 : !side ? (s > 0.5 ? 1 : -1) : Math.abs(s - 0.5) < SPLIT ? -side : Math.random() < s ? 1 : -1;
    const near = ctx.ending?.part?.('house')?.parties?.filter((p) => p.at && (p.want === 'let go') === (want > 0)).map((p) => p.at);
    // In a split house reserve half the beat for the other side. The gap starts at the last stand.
    const divided = !draw && Math.abs(s - 0.5) < SPLIT, answer = divided && !side;
    const h = say(want > 0 ? 'crowd.missum' : 'crowd.iugula', { max: Math.min(left, answer ? 1.95 : HOUSE.most), together: divided, when: draw ? 'draw' : null, near: near?.length ? near : null }); if (!h) return false;
    side = want; plan(h.time + (answer ? HOUSE.pause[0] : rand(...HOUSE.pause)), 9, wave); return true;
  }
  const winner = (life, wait = 0) => { if (won) return; won = true; const f = man(bout().winner); if (f) plan(wait, life, () => say('herald.won', { max: MOST.won, fill: called(f) })); };
  const BEAT = {
    appeal() {
      if (bout().opts?.day?.sword) ctx.voice?.prepare?.('career');
      if (bout().draw) referee('ref.stop', MOST.stop, { force: true });
      else if (bout().how === 'would not fight') plan(0.25, 1.25, () => referee('ref.wait', 2.4));
      else plan(0.25, 1.5, () => referee('ref.hold', MOST.hold));
      if (!bout().draw && bout().how === 'gave in') {
        const f = man(bout().loser);
        if (f) plan(2, 0.35, () => beat !== 'appeal' || say('foe.yield', { as: f === E.me ? 'me' : 'foe', at: f === E.me ? undefined : () => f.man.head, max: 1.6 }));
      }
    },
    house() { ends = now + (bout().draw ? HOUSE.draw : HOUSE.long); side = 0; plan(HOUSE.first, 9, wave); },
    box() { hush(); plan(0, 0.5, () => say('herald.quiet', { max: MOST.quiet })); },
    answer() { hush(); answered = now; if (bout().draw && bout().released) plan(STILL, 0.6, () => referee('ref.draw', MOST.draw)); },
    mercy() { hush(); plan(Math.max(0.1, answered + STILL - now), 0.6, () => referee('ref.free', MOST.free)); },
    refusal: hush, offer: hush, order() { hush(); plan(0, 0.4, () => referee('ref.strike', MOST.strike, { to: 'winner', words: 1 })); }, blow: hush,
    palm() { if (bout().killed) winner(1.5, 0.1); },
  };
  const HEAR = {
    blow(who, d) { if (d?.death !== false) hush(); },
    end(who, d) {
      if (!d?.result || bout().killed) return;
      if (d.result.draw) {
        const a = called(E.me), b = called(E.foe);
        plan(1.6, 2, () => say('herald.draw', { max: MOST.won, fill: { names: [a.name, b.name], kinds: [a.kind, b.kind] } }));
      } else winner(2, 1.8);
    },
    palm() {
      // Both men may receive a palm. Acclaim the pair once, without naming a winner.
      if (gone() || praised) return;
      praised = true;
      const draw = !!bout().draw;
      plan(0.3, 1.2, () => say('crowd.praise', { when: draw ? 'draw' : 'win', together: draw, max: MOST.praise }));
    },
    gift(who, d) {
      if (gone()) return; if (d?.what === 'money' && !counted) { counted = true; plan(0.1, 2.5, () => say('crowd.count', { max: MOST.count })); } // A  the pieces were counted aloud with the crowd (Suetonius, Claudius 21)
      if (d?.what === 'sword') plan(0.4, 3, () => say('herald.sword', { max: MOST.sword, fill: called(who) }));
    },
  };
  const clear = () => { todo.length = 0; now = 0; beat = ''; side = 0; answered = -9; won = counted = praised = false; };
  return {
    start(e) { E = e; clear(); for (const g of ['fight', 'herald']) ctx.voice?.prepare?.(g); },
    on(kind, who, d) { if (kind !== 'beat') return void HEAR[kind]?.(who, d); if (!d?.name) return clear(); /* the emperor lets them fight on */ beat = d.name; BEAT[beat]?.(); },
    update(dt) {
      if (!E) return; now += dt / Math.min(1, Math.max(0.05, ctx.fight?.slow || 1)); // speech does not slow down with the picture
      for (let i = 0; i < todo.length; i++) { const q = todo[i]; if (q.at > now) continue; todo.splice(i--, 1); if (!q.f() && now < q.end) todo.push({ ...q, at: now + 0.05 }); }
    },
    stop() { clear(); E = null; },
  };
}
