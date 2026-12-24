// The recordings of the voices: which lines there are, and the sound of those that are needed now.
// voice.json (tools/voice/pack_voice.py): { files, lines: { id: { cue, who, la, en, grade, takes: [[file, at, dur, voice]] } } } and, where the script has them, the fields named in voice.js.
// A minute of speech takes about 8 MB once it is unpacked. So the files are read group by group, when somebody wants them, and let go again a while after nobody does.
import { getFile } from '../assets.js';

const DIR = 'assets/voice/', RATE = 32000, CLICK = 0.1; // Hz of the sound in memory, enough for speech and a third less of it; seconds: a click there in every file shows how much the decoder has put before it, as in sound.js
export const HOLD = 25;                                 // S  seconds a group stays after it was last wanted
export const groupOf = (cue) => (/^train\./.test(cue) ? 'school' : /^career\./.test(cue) ? 'career' : /^(herald|gate)\./.test(cue) ? 'herald' : 'fight');
const WHO = { ref: 'referee', herald: 'herald', crowd: 'crowd', foe: 'gladiator', me: 'me', editor: 'editor', train: 'trainer', gate: 'attendant' }, CAREER = { doctor: 'doctor', died: 'comrade', sword: 'herald', eve: 'guest', oath: 'me' };
const whoOf = (cue) => { const [a, b] = cue.split('.'); return a === 'career' ? CAREER[b] ?? 'trainer' : WHO[a]; };

export function makeStore() {
  let index = null, opening, busy = false; const cues = new Map(), buffers = [], groups = [], until = {}, loading = new Map(), needed = []; // buffers: { b, shift }, b null when it cannot be read; groups: of each file
  const wanted = (f, now) => needed[f] > now || [...groups[f]].some((g) => until[g] > now);
  async function open() {
    let got; try { got = await (await getFile(`${DIR}voice.json`)).json(); } catch { return; } // no voices here
    got.files.forEach((_, f) => { groups[f] = new Set(); });
    for (const [id, l] of Object.entries(got.lines ?? {})) { if (!l.takes?.length) continue; l.id = id; l.who ??= whoOf(l.cue); if (!cues.has(l.cue)) cues.set(l.cue, []); cues.get(l.cue).push(l); for (const t of l.takes) groups[t[0]]?.add(groupOf(l.cue)); }
    return (index = got);
  }
  async function load(ac, f) {
    try {
      const small = typeof OfflineAudioContext === 'function' ? new OfflineAudioContext(1, 1, RATE) : ac, b = await small.decodeAudioData(await (await getFile(DIR + index.files[f])).arrayBuffer()), x = b.getChannelData(0), n = Math.min(x.length, (2 * CLICK * b.sampleRate) | 0);
      let k = 0; for (let i = 1; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[k])) k = i; buffers[f] = { b, shift: k / b.sampleRate - CLICK };
    } catch (e) { buffers[f] = { b: null }; console.info('Voice left out:', index.files[f], e?.message); }
  }
  function read(ac, f) {
    if (!loading.has(f)) loading.set(f, load(ac, f).finally(() => loading.delete(f)));
    return loading.get(f);
  }
  return {
    get index() { return index; }, get asked() { return !!opening; }, open: () => (opening ??= open()),
    // The line on the current screen takes priority over background decoding.
    // Never hold it up for another actor whose file belongs to the same group.
    pending(ac, now, names) {
      if (!index) return true;
      const files = new Set();
      for (const name of names) for (const line of cues.get(name) ?? []) for (const take of line.takes) files.add(take[0]);
      let pending = false;
      for (const f of files) {
        needed[f] = now + HOLD;
        if (!buffers[f]) { pending = true; read(ac, f); }
      }
      return pending;
    },
    // A single speaker in Settings should not load an entire school or arena.
    async sample(ac, f) {
      needed[f] = Math.max(needed[f] ?? 0, ac.currentTime + 5);
      if (!buffers[f]) await read(ac, f);
      return buffers[f]?.b ? buffers[f] : null;
    },
    lines: (cue) => cues.get(cue) ?? [], has: (cue) => cues.has(cue), sound: (f) => (buffers[f]?.b ? buffers[f] : null), ready: (l) => l.takes.some((t) => buffers[t[0]]?.b),
    want(group, now, hold = HOLD) { until[group] = Math.max(until[group] ?? 0, now + hold); },
    waits: (now, group) => !index || groups.some((g, f) => !buffers[f] && (group ? g.has(group) : wanted(f, now))),
    get kept() { return buffers.filter((q) => q?.b).length; },
    // every picture: lets go of what nobody wants and reads the next file that somebody does. What is being spoken holds its own sound
    tick(ac, now) {
      if (!index) return; for (let f = 0; f < groups.length; f++) { const on = wanted(f, now); if (!on && buffers[f]?.b) buffers[f] = null; else if (on && !buffers[f] && !busy) { busy = true; read(ac, f).finally(() => { busy = false; }); } }
    },
  };
}
