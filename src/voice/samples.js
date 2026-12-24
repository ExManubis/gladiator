// One actor at a time in Settings, without changing the order of lines in a bout.
const ACTORS = [
  ['referee', 'Referee', 'ref.begin'], ['herald', 'Herald', 'career.sword'],
  ['me', 'You', 'foe.yield'], ['trainer', 'Trainer', 'train.look'],
  ['gladiator', 'Opponent I', 'foe.taunt'], ['attendant', 'Gate attendant', 'gate.go'],
  ['gladiator2', 'Opponent II', 'foe.hurt'], ['medicus', 'Doctor', 'career.doctor'],
  ['gladiator3', 'Opponent III', 'foe.thanks'], ['comrade', 'Comrade', 'career.died'],
  ['editor', 'Imperial official', 'editor.refuse'], ['guest', 'Dinner guest', 'career.eve'],
  ...Array.from({ length: 8 }, (_, i) => [`crowd${i + 1}`, `Spectator ${i + 1}`, ['praise', 'count', 'missum', 'emperor', 'strike', 'praise', 'habet', 'missum'][i]]),
];

export function makeSamples(store, mixer) {
  const actors = new Map();
  async function cast() {
    const index = await store.open();
    if (!index) return [];
    if (!actors.size) {
      for (const [id, name, first] of ACTORS) {
        const rows = [];
        for (const l of Object.values(index.lines)) {
          if (/^career\.died\.|^herald\.(side|name|kind|fights|wins)$/.test(l.cue)) continue;
          for (const take of l.takes) if ((take[3] ?? l.voice) === id) rows.push({ l, take });
        }
        if (!rows.length) continue;
        const cue = id.startsWith('crowd') ? 'crowd.' + first : first;
        rows.sort((a, b) => (b.l.cue === cue) - (a.l.cue === cue));
        actors.set(id, { id, name, rows, next: 0 });
      }
    }
    return [...actors.values()].map(({ id, name }) => ({ id, name }));
  }
  function play(id, tell = () => {}) {
    let stopped = false, source, volume;
    async function start() {
      await cast();
      if (stopped) return;
      const m = mixer(), actor = actors.get(id);
      if (!actor || !m) return tell(null);
      const { l, take: [f, at, dur] } = actor.rows[actor.next];
      const { ac } = m, sound = await store.sample(ac, f);
      if (stopped) return;
      if (!sound || m !== mixer()) return tell(null);
      source = ac.createBufferSource(); volume = ac.createGain(); source.buffer = sound.b;
      source.connect(volume); volume.connect(m.plain); volume.gain.value = m.vol.voice;
      source.onended = () => { volume.disconnect(); source = null; };
      source.start(0, Math.max(0, at + sound.shift), dur);
      actor.next = (actor.next + 1) % actor.rows.length;
      tell({ id: l.id, la: l.la, en: l.en });
    }
    start().catch(() => { if (!stopped) tell(null); });
    return () => {
      if (stopped) return;
      stopped = true;
      if (!source) return;
      const t = source.context.currentTime;
      volume.gain.setTargetAtTime(0, t, 0.01); source.stop(t + 0.05);
    };
  }
  return { cast, play };
}
