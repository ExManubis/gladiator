// What you hear. Nothing plays before the first click or key, because browsers refuse it. Every sound is a recording (docs/SOUND.md).
// Other features use ctx.sound:
//   event(name, [x, y, z], { gain, rate, delay, dull, stand, stands, inner, own })
//     stand: 0..7, which part of the seating a small group sits in; stands: eight gains for the whole audience; inner: in his own head, no place, no echo, not muffled; own: heard although `hold` is on
//     the fight      clash shield helmet bash body fall whoosh effort pain breath armour tread (a fighter's foot on the sand)
//     blade, wound   swing swing_big (a cut through the air) slice (an edge opens skin) stab pull hack (an edge bites into a shield) scrape drops spurt collapse_gear
//     menus          ui_move ui_pick (also ui_take) ui_back ui_open ui_mark: no place, no echo. Also ui('move')
//     beasts, works  roar neigh snort hoof gate lift chain creak flap rope drip call
//     the ending     coins exhale heart drag (a lame foot through the sand)
//     the audience   cheer groan gasp applause habet mitte iugula; from one spot of the seating: c_cheer c_whoop c_ooh c_gasp c_boo c_clap c_rhythm c_laugh c_yes (let him go) c_no (against him) c_lone c_cough
//     the musicians  signal cornua band organ
//   setVolumes({ master, crowd, fight, music, ambience, voice })  each 0..1, 1 is the mix as intended; name only those that change. fight: every single sound that is not music or audience
//   mixer  the running Mixer or null: mixer.fire(...) plays a recording at a place and returns a handle (voice.js)
//   still(seconds, [eight delays])  whoever is shouting now falls silent, one part of the seating after the other; later calls are heard as usual
//   excitement(0..1)  how stirred the audience is;  clapping(0..1)  applause;  setMuted(true or false)
//   scene({ ... }, seconds)  how the ending is heard, on top of the volumes the player has set; scene(null) takes it back. See MOOD
// tools/sound/make.sh builds the main bank. The separate combat recordings are indexed in contact_sounds.js.
import { Vector3, Ray, DoubleSide } from 'three';
import { point, locate, CENTRE, ARENA } from './plan.js';
import { D, LEVEL } from './seating.js';
import { HYPO } from './spec.js';
import { GRID, SKY } from './lightgrid.js';
import { getFile } from './assets.js';
import { CONTACT_SOUNDS } from './contact_sounds.js';
import { lean } from './lean.js';

const DIR = 'assets/sound/', C = 343, NEAR = 6;            // events have full strength within NEAR metres
const LOUD = { murmur: 0.3, excited: 0.62, clap: 0.6, near: 0.42, burst: 1, local: 0.95, step: 0.75, street: 0.42, fountain: 1.1, wind: 0.6, capstan: 0.17, music: 1.5, menu: 0.35 };
const LEAK = { inside: 0.22, under: 0.09, outside: 0.42 }; // S: share of the crowd that comes round corners, down shafts and over the top
const BAND = point(CENTRE[36], ARENA + 2.5, 1.3);           // S: where the musicians stand if nobody says otherwise
// The alternate leather thumps have strong 160–300 Hz fundamentals.
// Keep the dry taps. Opening a page gets a slightly lower register.
const UI_TAPS = {
  ui_move: ['ui_move', 1, 2, 1.16, .64],
  ui_pick: ['ui_pick', 0, 1, 1.09, .88],
  ui_back: ['ui_move', 1, 2, .92, .82],
  ui_open: ['ui_pick', 0, 1, .95, .9],
};
const SAME = { ui_take: 'ui_pick' };
const EAR = 1.6;                                            // metres from the ear to one's own feet
const PATROL = 20;                                          // seconds without a word from the arena before the audience lives its own life
const BURSTS = { cheer: ['cheer1', 'cheer2', 'cheer3', 'cheer4', 'cheer5', 'cheer6'], groan: ['groan1', 'groan2', 'groan3'], gasp: ['gasp1', 'gasp2'], applause: ['applause1', 'applause2'], habet: ['habet1', 'habet2'], mitte: ['mitte'], iugula: ['iugula'] };
const MUSIC = { signal: ['tuba1', 'tuba2', 'tuba3'], cornua: ['cornua'], band: ['band'], organ: ['organ1', 'organ2'] };
// crowd: single answers of the audience; bed: the ground of it, one number or eight; excite, clap: in place of what others ask for; talk: how often small groups call; breath: of the men
// ear: nothing above this many Hz; level: everything but his own body; hold: only events marked `own` may move the audience
const MOOD = { crowd: 1, bed: 1, excite: null, clap: null, talk: 1, breath: 1, ear: 20000, level: 1, hold: false };
const STONE = /marble/i, GAIN = { oak: 1.08, bronze: .98, steel: 1.12, links: .31, rasp: .35, draft: .38, rush: .78,
  clash: 1.25, helmet: 1.35, shield: 1.8, bash: 2.2, body: 1.55, fall: 1.4, whoosh: 0.4, effort: 0.42, pain: 0.7, breath: 0.16, armour: 0.22, tread: 0.42, roar: 1.6, neigh: 0.9, snort: 0.4, hoof: 0.5, gate: 1.1, lift: 0.8, chain: 0.4, creak: 0.35, flap: 0.4, rope: 0.22, call: 0.5, sparrow: 0.16, swift: 0.14, wings: 0.3, drip: 0.14,
  swing: 0.5, swing_big: 0.6, slice: 0.75, stab: 0.95, pull: 0.4, hack: 1.7, scrape: 0.55, drops: 0.18, spurt: 0.3, collapse_gear: 1.1, coins: 0.5, exhale: 0.3, heart: 0.5, drag: 0.4, ui_move: 0.35, ui_pick: 0.5, ui_back: 0.45, ui_open: 0.5, ui_mark: 0.5 };
const LOW = { breath: 9, armour: 14, tread: 26, whoosh: 30, swing: 30, swing_big: 35, slice: 20, stab: 20, pull: 10, scrape: 35, drops: 7, spurt: 12, exhale: 9, drag: 14 };   // too soft to be heard further away than this many metres
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, pick = (a) => a[(Math.random() * a.length) | 0], rand = (a, b) => a + Math.random() * (b - a);

// ---- where the listener is, worked out from the baked light and from rays to the seats
class Place {
  constructor(ctx) {
    this.ctx = ctx; this.pos = new Vector3(1e6, 0, 0); this.ray = new Ray(); this.v = new Vector3(); this.n = 0;
    this.sky = 1; this.roof = 0; this.under = 0;
    this.up = [...Array(16).keys()].map((i) => { const y = 0.5 + 0.5 * ((i + 0.5) / 16), a = i * 2.39996, r = Math.sqrt(1 - y * y); return { dir: new Vector3(r * Math.cos(a), y, r * Math.sin(a)), hit: 0 }; }); this.depth = -30; this.out = 1; this.seats = 0;
    this.stands = [...Array(8).keys()].map((i) => { const k = 5 + i * 10, mk = (s, y) => new Vector3(...point(CENTRE[k % 80], D(s), y)); return { at: mk(20, LEVEL.primum.y + 5), to: [mk(6, LEVEL.podium.y + 2.4), mk(19, LEVEL.primum.y + 7.2), mk(34, LEVEL.imum.y + 4.5)], seen: [0, 0, 0], open: 0 }; });
  }
  // shut: set by src/intro/threshold.js while the leaves of the gate are not wide open; the model only knows them open
  blocked(from, to, slack = 1.2) { if (this.shut?.(from, to)) return true; const v = this.v.subVectors(to, from), d = v.length(); this.ray.origin.copy(from); this.ray.direction.copy(v).divideScalar(d); return d > slack && !!this.ctx.bvh.raycastFirst(this.ray, DoubleSide, 0.05, d - slack); }
  light(p) { return ['x', 'y', 'z'].some((a, i) => p[a] < GRID.min[i] || p[a] > GRID.min[i] + GRID.size[i] * GRID.cell) ? 1 : Math.min(1, (this.ctx.light.at(p).sky * 6) / SKY.power); } // 1 under the open sky
  probe(i) { const s = this.stands[(i / 3) | 0], j = i % 3; s.seen[j] = this.blocked(this.pos, s.to[j]) ? 0 : 1; s.open = (s.seen[0] + s.seen[1] + s.seen[2]) / 3; }
  // Is there a roof? Rays into the upper part of the sky, from 30 degrees up. How bright it is says nothing about that: on the sand the light is a third of full daylight, and the sand is still in the open.
  above(i) { const r = this.up[i]; this.ray.origin.copy(this.pos); this.ray.direction.copy(r.dir); r.hit = this.ctx.bvh.raycastFirst(this.ray, DoubleSide, 0.05, 30) ? 1 : 0; }
  update(p) {
    const jump = p.distanceToSquared(this.pos) > 9; this.pos.copy(p);
    if (jump) for (let i = 0; i < 24; i++) this.probe(i); else if (++this.n % 3 === 0) this.probe((this.n / 3) % 24);   // about 20 rays a second
    if (jump) for (let i = 0; i < 16; i++) this.above(i); else if (this.n % 2 === 0) this.above((this.n / 2) % 16); let cover = 0; for (const r of this.up) cover += r.hit / 16; this.roof = jump ? cover : this.roof + (cover - this.roof) * 0.1;
    const { d } = locate(p.x, p.z); this.depth = d; const sky = this.light(p); this.sky = jump ? sky : this.sky + (sky - this.sky) * 0.1;
    this.under = ease(-0.6, -2.6, p.y) * (d > 30 ? 1 : 0); this.out = p.y > 47 ? 1 : ease(1.5, -3, d);
    let s = 0; for (const q of this.stands) s += q.open; this.view = s / 8; const r = ARENA - d; this.seats = r > 0 && d > 0 && p.y > 3.6 ? ease(0.05, 0.25, Math.max(this.sky, this.view)) : 0;
  }
}

// ---- the mixer. It works in a live AudioContext and, for tests, in an OfflineAudioContext.
export class Mixer {
  constructor(ac, ctx, index) {
    this.ac = ac; this.ctx = ctx; this.index = index; this.buf = {}; this.shift = { fx: 0, local: 0, contact: 0 }; this.was = {}; this.said = {}; this.place = new Place(ctx); this.live = 0; this.level = 0.15; this.goal = 0.15; this.clapGoal = 0; this.lastWord = -1e9; this.lastMusic = 0; this.next = { swell: 6, band: 25, near: 3, group: 5 }; this.walk = 0; this.last = new Vector3(1e6, 0, 0); this.air = 0; this.muted = false; this.menu = 1; this.vol = { master: 1, crowd: 1, fight: 1, music: 1, ambience: 1, voice: 1 }; this.grouped = new Set(); this.head = new Vector3(); this.f = new Vector3(); this.u = new Vector3(); this.o = new Vector3();
    const g = (v = 1, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }; this.g = g;
    // A gentle compressor, then a soft ceiling that only the loudest peaks reach. The curve covers -2 to 2, hence half the level in `trim`, which also takes back the lift that browsers add.
    this.limit = ac.createDynamicsCompressor(); for (const [k, v] of Object.entries({ threshold: -14, knee: 14, ratio: 4, attack: 0.006, release: 0.28 })) this.limit[k].value = v;
    const top = ac.createWaveShaper(), curve = new Float32Array(4097), trim = g(0.36, top); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } top.curve = curve; this.limit.connect(trim); top.connect(ac.destination);
    this.calls = new Set(); this.mood = { ...MOOD }; this.slowly = 0.12; this.ear = ac.createBiquadFilter(); this.ear.type = 'lowpass'; this.ear.Q.value = 0.5; this.ear.frequency.value = 20000; this.ear.connect(this.limit); this.inner = g(1, this.limit); this.master = g(1, this.ear); this.wet = {}; this.ways = {}; const late = ac.createDelay(0.05); late.delayTime.value = 0.004; this.wetIn = g(1, late); this.wetOut = late; this.plain = g(1, this.limit);   // late: the filters for the direction of the direct sound take as long; plain: menus, past places and echoes
   
    this.crowdLp = ac.createBiquadFilter(); this.crowdLp.type = 'lowpass'; this.crowdLp.Q.value = 0.4; this.crowdLp.frequency.value = 16000;
    // The gate inserts its own filter between crowd and crowdLp. Lower the dry and wet paths together after it.
    this.crowd = g(1, this.crowdLp); this.speechGain = g(1, this.master); this.crowdLp.connect(this.speechGain);
    this.crowdSend = g(0, this.wetIn); this.speechGain.connect(this.crowdSend);
    this.stands = this.place.stands.map((s, i) => { const p = this.panner(s.at, 32), air = ac.createBiquadFilter(), v = g(0, air), own = g(1, v); air.type = 'lowpass'; air.Q.value = 0.3; air.connect(p); p.connect(this.crowd); return { v, own, i, air, at: s.at }; });   // the far side of the bowl sounds duller
    this.near = g(0, this.master); ctx.camera.getWorldPosition(this.head); this.place.update(this.head); this.steps = g(LOUD.step, this.master); this.steps.connect(g(EAR / NEAR, this.wetIn)); this.bed = { street: g(0, this.master), wind: g(0, this.master) };
  }
  set(param, v, tau = 0.12) { param.setTargetAtTime(v, this.ac.currentTime, tau); }
  panner(p, ref = NEAR) { const n = this.ac.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.maxDistance = 4000; n.rolloffFactor = 1; n.positionX.value = p.x ?? p[0]; n.positionY.value = p.y ?? p[1]; n.positionZ.value = p.z ?? p[2]; return n; }
  add(name, buffer) {
    this.buf[name] = buffer;
    if (Object.hasOwn(this.shift,name)) { const x = buffer.getChannelData(0), n = (0.2 * buffer.sampleRate) | 0; let k = 0; for (let i = 1; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[k])) k = i; this.shift[name] = k / buffer.sampleRate - 0.1; }   // the click at 0.1 s gives the decoder's delay
    const P = this.index.loops[name]; if (!P) return;
    const loop = (to, offset, rate = 1) => { const s = this.ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + P; s.playbackRate.value = rate; s.connect(to); s.start(this.ac.currentTime + 0.02, 0.3 + (offset % P)); return s; };
    // left and right of a crowd file share nothing, so each loop feeds two stands with different voices
    // each of them runs at its own speed, so that the whole never comes round again
    const from = Math.random() * P, fourfold = (layer) => { for (let i = 0; i < 4; i++) { const s = this.ac.createChannelSplitter(2), a = this.stands[i], b = this.stands[i + 4], e = this.g(0), h = this.g(0); loop(s, from + (i * P) / 4, [0.965, 1.022, 0.988, 1.043][i]); s.connect(e, 0); s.connect(h, 1); (this.ways[layer] ??= []).push([e, h]); e.connect(a.own); h.connect(b.own); } };
    // the loudness of each layer is set on eight small gains, one for each stand
    if (name === 'crowd_murmur') fourfold('murmur'); if (name === 'crowd_excited') fourfold('excited'); if (name === 'crowd_clap') fourfold('clap');
    if (name === 'crowd_near') { const s = this.ac.createChannelSplitter(2); this.chat = [0, 1].map((c) => { const p = this.panner([0, 0, 0], 2.5); s.connect(p, c); p.connect(this.near); return p; }); loop(s, from); }
    if (name === 'street') loop(this.bed.street, from); if (name === 'wind') loop(this.bed.wind, from);
    if (name === 'fountain') { const p = this.panner([-122, 2.5, 62], 9); this.jet = this.g(0, p); p.connect(this.master); loop(this.jet, 0); }
    if (name === 'capstan') this.wheels = [[-17, HYPO.floor + 1.2, 8, 1], [16, HYPO.floor + 1.2, -9, 0.94]].map(([x, y, z, r], i) => { const p = this.panner([x, y, z], 3.5), v = this.g(0, p); p.connect(this.master); v.connect(this.g(3.5 / NEAR, this.wetIn)); loop(v, i * 6.1, r); return { v, x, y, z, on: 0, until: 0 }; });
  }
  addRooms(bytes) { // echoes traced through the model, see tools/sound/rooms.js
    const sr = this.ac.sampleRate, q = 22050 / sr, all = new Int16Array(bytes);
    for (const [k, { at, n, peak }] of Object.entries(this.index.rooms)) {
      const m = Math.floor((n - 1) / q), b = this.ac.createBuffer(2, m, sr), o = at / 2, s = (peak / 32768) * q * NEAR;
      for (let c = 0; c < 2; c++) { const y = b.getChannelData(c); for (let i = 0; i < m; i++) { const t = i * q, j = t | 0, f = t - j; y[i] = s * ((1 - f) * all[o + j * 2 + c] + f * all[o + j * 2 + 2 + c]); } }
      const v = this.ac.createConvolver(); v.normalize = false; v.buffer = b; const i = this.g(0, v); this.wetOut.connect(i); v.connect(this.master); this.wet[k] = i;
    }
  }
  // ---- single sounds
  fresh(name, list) { const now = this.ac.currentTime, t = (this.heard ??= {})[name] ??= list.map(() => -99), old = [...t.keys()].filter((i) => now - t[i] > 7), i = old.length ? pick(old) : t.indexOf(Math.min(...t)); if (now - t[i] < 5) return null; t[i] = now; return list[i]; }   // for calls that come thick: nobody hears the same one again soon, rather nothing
  choose(name, list) { let i; do i = (Math.random() * list.length) | 0; while (i === this.was[name] && list.length > 1); this.was[name] = i; return list[i]; }   // never the same one twice in a row
  shot(name, pos, { gain = 1, rate = 1, delay = 0, dull = 18000, inner = false } = {}) {
    // Keep the actual footplant, including weight, side and timing.
    // Inside the entrance the floor rings through the existing room
    // response. On the sand the sole immediately goes soft again.
    if (name==='tread' && this.place.shut) {
      const along=Math.abs(pos[0]), passage=along>41.3 && Math.abs(pos[2])<3.2;
      if (passage && this.o.set(...pos).distanceTo(this.head)>12) return;
      if (this.live<34 && this.vol.fight>0 && this.buf.fx) this.entryStep?.(pos,gain,rate);
      if (passage && this.index.fx.stone?.length) {
        // At the mouth there is loose sand over stone. Crossfade the
        // short heel strike into the existing soft sole without a second
        // contact event or a randomly timed walking loop.
        const hard=ease(41.3,42.2,along);
        if (hard>.06 && hard<.94 && this.buf.fx && this.live<36) {
          const [at,dur]=this.choose('stone',this.index.fx.stone);
          this.fire(this.buf.fx,pos,.48*this.vol.fight*gain*hard,rate*.92,
            delay,at+this.shift.fx,dur,NEAR,6900);
          gain*=1-hard;
        } else if (hard>=.94) {
          name='stone';
          gain*=.84;
          rate*=.92;
          dull=Math.min(dull,7300);
        }
      }
    }
    const bank = Object.hasOwn(CONTACT_SOUNDS,name) ? 'contact' : 'fx';
    const list = bank==='contact' ? CONTACT_SOUNDS[name] : this.index.fx[name], b = this.buf[bank];
    if (!list || !b || this.live>44) return;
    if (name==='breath' && !inner) gain *= this.mood.breath;
    if (gain<.01) return;
    if (inner) return this.inside(name,list,gain,rate,delay,dull,bank);
    if (LOW[name] && this.o.set(...pos).distanceTo(this.head)>LOW[name]) return;
    const [at,dur] = this.choose(name,list);
    this.fire(b,pos,(GAIN[name] ?? .6)*this.vol.fight*gain*rand(.8,1.12),rate*rand(.93,1.07),
      delay,at+this.shift[bank],dur,NEAR,dull);
  }
  // His own body: what the bones of the head bring to the ear
  inside(name, list, gain, rate, delay, dull, bank = 'fx') { const ac = this.ac, [at, dur] = this.choose(name, list), s = ac.createBufferSource(), v = this.g((GAIN[name] ?? 0.6) * this.vol.fight * gain * rand(0.9, 1.08), this.inner), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = dull; s.buffer = this.buf[bank]; s.playbackRate.value = rate * rand(0.97, 1.03); s.connect(lp); lp.connect(v); this.live++; s.onended = () => { this.live--; v.disconnect(); }; s.start(ac.currentTime + Math.max(0, delay), at + this.shift[bank], dur); }
  // What goes with a blow: breath, voice and gear of the men who fight. Left out if the arena has just asked for the same itself.
  man(name, pos, delay) {
    const now = this.ac.currentTime, soon = (k, gap, chance, o) => { if (Math.random() < chance && now - (this.said[k] ?? -9) > gap) { this.said[k] = now; this.shot(k, pos, o); } };
    if (name === 'clash' || name === 'shield' || name === 'helmet' || name === 'hack') { soon('effort', 1.1, 0.4, { delay: delay + rand(0, 0.08) }); soon('armour', 0.5, 0.6, { delay: delay + rand(0.05, 0.2) }); soon('breath', 2.6, 0.5, { delay: delay + rand(0.35, 0.8) }); }
    if (name === 'bash') soon('effort', 0.6, 0.8, { delay }); if (name === 'fall') soon('pain', 2, 0.35, { delay: delay + 0.1, gain: 0.6 });
  }
  group(name, gain = 1, delay = 0, o = {}) { // a few people in one part of the seating
    const list = this.index.local?.[name], b = this.buf.local; if (!list || !b || this.live > 40) return; const one = this.fresh(name, list); if (!one) return; const n = o.stand >= 0 ? o.stand & 7 : (Math.random() * 8) | 0, [at, dur] = one, ac = this.ac, c = this.stands[n].at, s = ac.createBufferSource(), pos = this.o.set(c.x + rand(-9, 9), c.y + rand(-4, 11), c.z + rand(-9, 9)), d = pos.distanceTo(this.head), open = this.place.stands[n].open;
    const v = this.g(LOUD.local * this.vol.crowd * gain * rand(0.6, 1) * (open ? 1 : 0.2)), p = this.panner(pos, 26), lp = ac.createBiquadFilter(), w = this.g(0.15, this.wetIn); lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = open ? Math.min(14000, 70000 / Math.sqrt(d + 6)) : 900; s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * rand(0.9, 1.08); s.connect(v); v.connect(lp); lp.connect(p); lp.connect(w); p.connect(this.crowd);
    const mine = [v, n]; this.calls.add(mine); this.live++; s.onended = () => { this.calls.delete(mine); this.live--; p.disconnect(); w.disconnect(); }; s.start(ac.currentTime + delay + d / C, at + this.shift.local, dur);
  }
  // The echo of a place is as loud wherever you stand in it; only the direct sound changes with the distance. Within NEAR metres the direct sound is held at one level
  // (a blow at arm's length would drown everything), so there the echo has to go down instead. Without that a blow before your eyes rings like one six metres off.
  // group: which volume it follows while it plays (voice.js: 'voice'); without it the caller has reckoned the volume into gain. dur is in seconds of the recording.
  // Returns { stop(fade = 0.05), move([x, y, z]), playing }. move may be called every picture: it also brings walls, dullness and echo up to date.
  fire(b, pos, gain, rate, delay, at = 0, dur = b.duration, ref = NEAR, dull = 18000, group = null) { // dull: nothing above this many Hz, as inside a helmet
    const ac = this.ac, s = ac.createBufferSource(), v = this.g(0), lp = ac.createBiquadFilter(), pan = this.panner(pos, ref), send = this.g(0, this.wetIn), p = new Vector3(...pos); let hid = false, floor = false, looked = ac.currentTime;
    const look = () => { hid = this.place.blocked(this.head, p, 1.5); floor = (p.y < -0.6) !== (this.head.y < -0.6); }, now = () => { const d = p.distanceTo(this.head); return [gain * (hid ? (floor ? 0.12 : 0.35) : 1) * (group ? this.vol[group] ?? 1 : 1), Math.min(dull, hid ? (floor ? 420 : 1100) : 60000 / Math.sqrt(d + 4)), clamp(d, 0.5, NEAR) / NEAR]; };
    look(); const [level, top, echo] = now(), d = p.distanceTo(this.head); v.gain.value = level; lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = top; send.gain.value = echo;
    s.buffer = b; s.playbackRate.value = rate; s.connect(v); v.connect(lp); lp.connect(pan); pan.connect(this.master); lp.connect(send); const start = ac.currentTime + Math.max(0, delay) + d / C;
    const follow = () => { if (!h.playing) return; const [l, t, e] = now(); this.set(v.gain, l, 0.06); this.set(lp.frequency, t, 0.06); this.set(send.gain, e, 0.06); };
    const h = { playing: true, follow, move: (q) => { if (!h.playing) return; p.set(q[0], q[1], q[2]); this.set(pan.positionX, p.x, 0.03); this.set(pan.positionY, p.y, 0.03); this.set(pan.positionZ, p.z, 0.03); if (ac.currentTime - looked > 0.2) { looked = ac.currentTime; look(); } follow(); },
      stop: (fade = 0.05) => { if (!h.playing) return; h.playing = false; this.grouped.delete(h); if (ac.currentTime < start) { s.stop(); return; } this.set(v.gain, 0, fade / 4); s.stop(ac.currentTime + fade); } };
    if (group) this.grouped.add(h); this.live++; s.onended = () => { this.live--; h.playing = false; this.grouped.delete(h); pan.disconnect(); lp.disconnect(); send.disconnect(); }; s.start(start, at, dur); return h;
  }
  // The whole audience. Each stand answers with a voice of its own: another recording, the other side of it, or at the least another speed. One recording from all
  // eight, each a little later, is what a hall full of echoes sounds like.
  burst(name, gain = 1, delay = 0, each = null) {
    const ready = BURSTS[name].filter((n) => this.buf[n]); if (!ready.length) return; const ac = this.ac, n = ready.length, first = (Math.random() * n) | 0, turn = (Math.random() * 8) | 0;
    this.stands.forEach((t, i) => {
      if (each && !(each[i] > 0.02)) return; const s = ac.createBufferSource(), sp = ac.createChannelSplitter(2), v = this.g(gain * (each?.[i] ?? 1) * LOUD.burst * rand(0.65, 1.1)); s.buffer = this.buf[ready[(first + i) % n]]; s.playbackRate.value = (0.94 + 0.0165 * ((i * 3 + turn) % 8)) * rand(0.995, 1.005);
      s.connect(sp); sp.connect(v, (i + ((i / n) | 0)) % 2); v.connect(t.own); const mine = [v, i]; this.calls.add(mine); s.onended = () => { this.calls.delete(mine); sp.disconnect(); v.disconnect(); }; s.start(ac.currentTime + delay + this.head.distanceTo(t.at) / C + rand(0, 0.3));
    });
  }
  still(tau = 0.4, wait = null) { const now = this.ac.currentTime; for (const [v, i] of this.calls) { const t = now + (wait?.[i] ?? 0); v.gain.cancelScheduledValues(t); v.gain.setTargetAtTime(0, t, tau); } }
  ui(name, gain = 1) {
    name = SAME[name] ?? name;
    const tap = UI_TAPS[name], bank = tap?.[0] ?? name;
    const list = this.index.fx[bank], b = this.buf.fx;
    if (!list || !b) return;
    const [at, dur] = this.choose(bank, tap ? [list[tap[1]], list[tap[2]]] : list);
    const s = this.ac.createBufferSource(), v = this.g(GAIN[name] * gain * (tap?.[4] ?? 1), this.plain);
    s.buffer = b;
    s.playbackRate.value = (tap?.[3] ?? 1) * rand(.985, 1.015);
    if (tap) {
      const cut = this.ac.createBiquadFilter();
      cut.type = 'highpass'; cut.frequency.value = 620; cut.Q.value = .65;
      s.connect(cut); cut.connect(v);
    } else s.connect(v);
    s.onended = () => v.disconnect();
    s.start(this.ac.currentTime, at + this.shift.fx, dur);
  }
  // Briefly make room for a voice in the stands. Keep the scene and both user volumes independent.
  speech(keep = 1) {
    this.underSpeech = keep;
    this.set(this.speechGain.gain, 1 - (1 - keep) * this.vol.voice, keep < 1 ? 0.045 : 0.32);
  }
  volumes(o) { for (const k in this.vol) if (Number.isFinite(o?.[k])) this.vol[k] = clamp(o[k]); this.set(this.crowd.gain, this.vol.crowd * this.mood.crowd); for (const h of this.grouped) h.follow(); this.speech(this.underSpeech); this.fade(); }
  scene(o, tau = 0.3) { if (o) Object.assign(this.mood, o); else this.mood = { ...MOOD }; const M = this.mood; this.slowly = tau; this.set(this.crowd.gain, this.vol.crowd * M.crowd, tau); this.set(this.ear.frequency, M.ear, tau); this.fade(tau); }
  event(name, pos, o = {}) {
    if (name.startsWith('ui_')) return this.ui(name, o.gain); const ofHouse = BURSTS[name] || name.startsWith('c_'); if (ofHouse && this.mood.hold && !o.own) return; if (BURSTS[name]) return this.burst(name, o.gain ?? 1, o.delay ?? 0, o.stands); if (ofHouse) return this.group(name, o.gain, o.delay, o);
    if (MUSIC[name]) { const ready = MUSIC[name].filter((n) => this.buf[n]), b = ready.length && this.buf[this.choose(name, ready)]; this.lastMusic = this.ac.currentTime; if (b) this.fire(b, pos ?? BAND, LOUD.music * this.vol.music * (name === 'organ' ? 0.9 : 1) * (o.gain ?? 1), o.rate ?? 1, o.delay ?? 0); return; }
    this.said[name] = this.ac.currentTime; this.shot(name, pos ?? BAND, o); if (!o.own) this.man(name, pos ?? BAND, o.delay ?? 0);
  }
  // ---- feet
  floor(p) {
    const r = this.place.ray; r.origin.set(p.x, p.y + 0.5, p.z); r.direction.set(0, -1, 0); const h = this.ctx.bvh.raycastFirst(r, DoubleSide, 0, 1.2), s = this.ctx.ground, m = h && s ? s.names[s.mat[h.faceIndex]] : null;
    if (m) return m === 'sand' || m === 'earth' ? 'sand' : m === 'timber' ? 'wood' : STONE.test(m) ? 'marble' : 'stone'; return locate(p.x, p.z).d > ARENA + 0.4 && p.y > -1 ? 'sand' : 'stone';
  }
  step(p, hard) {
    const b = this.buf.fx; if (!b) return; const k = this.floor(p), [at, dur] = this.choose(k, this.index.fx[k]), s = this.ac.createBufferSource(), v = this.g(hard * this.vol.fight * rand(0.75, 1) * (k === 'sand' ? 0.8 : 1)), pan = this.ac.createStereoPanner(); this.side = -(this.side ?? 1);
    pan.pan.value = 0.14 * this.side; s.buffer = b; s.playbackRate.value = rand(0.93, 1.05); s.connect(v); v.connect(pan); pan.connect(this.steps); s.start(this.ac.currentTime, at + this.shift.fx, dur);
  }
  // ---- every frame
  update(dt) {
    const { player, camera, awningOn } = this.ctx, ac = this.ac, now = ac.currentTime, pl = this.place, L = ac.listener, h = camera.getWorldPosition(this.head), set = (a, v) => this.set(a, v), e = camera.matrixWorld.elements, f = this.f.set(-e[8], -e[9], -e[10]), u = this.u.set(e[4], e[5], e[6]);
    if (L.positionX) { const q = [L.positionX, h.x, L.positionY, h.y, L.positionZ, h.z, L.forwardX, f.x, L.forwardY, f.y, L.forwardZ, f.z, L.upX, u.x, L.upY, u.y, L.upZ, u.z]; for (let i = 0; i < 18; i += 2) q[i].setTargetAtTime(q[i + 1], now, 0.02); } else { L.setPosition(h.x, h.y, h.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
    pl.update(h);
    // feet: one step for each stride covered on the ground
    const p = player.pos, dx = p.x - this.last.x, dz = p.z - this.last.z, d = Math.hypot(dx, dz); this.last.copy(p);
    if (!player.fly && d < 2) { if (player.grounded) { if (this.air > 0.25) { this.step(p, 1); this.walk = 0; } this.air = 0; const v = d / Math.max(dt, 1e-3); this.walk = v > 0.3 ? this.walk + d : 0.45; if (this.walk > (v > 3.5 ? 1.25 : 0.74)) { this.walk = 0; this.step(p, v > 3.5 ? 1 : 0.7); } } else this.air += dt; }
    if ((this.tick = (this.tick ?? 0) + dt) < 0.08) return; const gap = this.tick; this.tick = 0;
    // the audience
    const M = this.mood, alone = M.excite === null && !M.hold && now - this.lastWord > PATROL, goal = M.excite ?? this.goal; if (alone && now > this.next.swell) { this.goal = Math.random() < 0.3 ? rand(0.35, 0.6) : rand(0.06, 0.22); this.next.swell = now + (this.goal > 0.3 ? rand(4, 8) : rand(9, 22)); if (this.goal > 0.45 && this.buf.cheer1) this.burst(pick(['cheer', 'cheer', 'cheer', 'groan', 'gasp']), 0.5); }
    this.level += (goal - this.level) * (1 - Math.exp(-gap / (goal > this.level ? 0.5 : M.excite === null ? 3.5 : 1.2))); const x = this.level, want = { murmur: LOUD.murmur * (1 - 0.45 * x), excited: LOUD.excited * x ** 1.4, clap: LOUD.clap * (M.clap ?? this.clapGoal) };
    if (now > this.next.group && M.talk > 0 && this.buf.local) { // here and there somebody shouts, laughs or claps
      this.next.group = now + rand(0.5, 1.6) * (4.5 - 3.9 * Math.min(1, x * 1.15)) / M.talk; const calm = ['c_laugh', 'c_clap', 'c_whoop', 'c_ooh'], stirred = ['c_cheer', 'c_cheer', 'c_cheer', 'c_whoop', 'c_whoop', 'c_boo', 'c_ooh', 'c_clap'];
      this.group(pick((M.clap ?? this.clapGoal) > 0.3 ? ['c_clap', 'c_clap', 'c_cheer', 'c_rhythm'] : Math.random() < x * 1.6 ? stirred : calm), 0.35 + 0.65 * x);
    }
    for (const k in this.ways) this.ways[k].forEach((pair, i) => pair.forEach((w, j) => { const n = i + j * 4, wave = 1 + (k === 'clap' ? 0.1 : 0.3) * Math.sin(now * (0.11 + n * 0.017) + n * 2.4); set(w.gain, want[k] * wave * (M.bed[n] ?? M.bed), this.slowly); }));
    const leak = LEAK.inside + (LEAK.under - LEAK.inside) * pl.under + (LEAK.outside - LEAK.inside) * pl.out * (1 - pl.under), up = pl.view, spill = Math.sqrt(up) * 0.35;
    for (const s of this.stands) { set(s.air.frequency, Math.min(16000, 90000 / Math.sqrt(s.at.distanceTo(h) + 8))); set(s.v.gain, Math.max(leak * (0.7 + 0.6 * pl.sky), spill, Math.sqrt(pl.stands[s.i].open))); }
    const open = clamp(up * 1.6 + pl.seats * 0.25); set(this.crowdLp.frequency, (pl.under > 0.5 ? 330 : pl.out > 0.5 ? 1000 : 700) * (15000 / 700) ** Math.sqrt(open)); set(this.crowdSend.gain, (1 - open) * 0.35 * (1 - 0.5 * pl.out));
    if (this.chat) { set(this.near.gain, this.vol.crowd * M.crowd * LOUD.near * pl.seats * (0.75 + 0.5 * x)); this.chat.forEach((c, i) => { const s = i ? 1 : -1; set(c.positionX, h.x + s * e[0] * 2.4 - f.x * 1.2); set(c.positionY, h.y - 0.5); set(c.positionZ, h.z + s * e[2] * 2.4 - f.z * 1.2); }); }
    // places
    // a roof with one side open to the arena (the box, the gallery) answers far less than a corridor
    const inBowl = (1 - ease(0.25, 0.85, pl.roof)) * (1 - pl.out) * (1 - pl.under), hall = (1 - inBowl) * (1 - pl.out) * (1 - pl.under) * (1 - 0.8 * ease(0.03, 0.35, pl.view)), arch = pl.depth > 0 ? Math.exp(-pl.depth / 5) : 1, high = ease(14, 44, h.y); if (this.wet.bowl) { const seat = ease(3, 8, h.y); set(this.wet.bowl.gain, (inBowl + 0.25 * pl.out) * (1 - seat)); set(this.wet.seats.gain, inBowl * seat); set(this.wet.arcade.gain, hall); set(this.wet.under.gain, pl.under); }
    const amb = this.vol.ambience; set(this.bed.street.gain, amb * LOUD.street * (1 - pl.under) * (pl.out > 0.5 ? 1 - 0.8 * ease(4, 40, h.y) : 0.5 * arch)); if (this.jet) set(this.jet.gain, amb * LOUD.fountain * (pl.out > 0.5 ? 1 : 0.4 * arch) * (1 - pl.under)); set(this.bed.wind.gain, amb * LOUD.wind * (1 - pl.under) * Math.max(pl.sky, pl.out * 0.3) * (0.06 + 0.94 * high) * (awningOn?.value === 0 ? 0.45 : 1));
    if (this.wheels) for (const w of this.wheels) { if (now > w.until) { w.on = w.on ? 0 : 1; w.until = now + (w.on ? rand(12, 26) : rand(8, 25)); } set(w.v.gain, amb * LOUD.capstan * w.on * (0.02 + 0.98 * pl.under)); }
    // now and then
    if (now > this.next.near) {
      this.next.near = now + rand(1.2, 4.5); const a = rand(0, 6.283), r = (n, m, y) => { const q = rand(n, m); return [h.x + q * Math.cos(a), y, h.z + q * Math.sin(a)]; };
      if (pl.under > 0.5) { const n = pick(['drip', 'drip', 'chain', 'creak', 'creak', 'roar', 'snort', 'call']), o = r(6, 24, HYPO.floor + 1); this.shot(n, o, { gain: n === 'roar' ? 0.35 : 0.8 }); }
      else if (pl.out > 0.5) { if (Math.random() < 0.6) this.shot(pick(['sparrow', 'sparrow', 'sparrow', 'swift', 'wings']), r(12, 45, h.y + rand(5, 18))); }
      else if (h.y > 28 && pl.sky > 0.1) this.shot(pick(['creak', 'flap', 'flap', 'rope', 'rope', 'swift', 'wings']), r(6, 22, h.y + rand(4, 12)), { gain: 0.8 });
      else if (pl.sky > 0.3 && Math.random() < 0.3) this.shot('swift', r(20, 50, 45));
    }
    if (alone && now > this.next.band) { this.next.band = now + rand(80, 150); if (now - this.lastMusic > 60) this.event(pick(['signal', 'cornua', 'band', 'organ', 'organ'])); }
    // On the sand and in a lesson the game takes over the camera without entering the walk.
    const menu = this.ctx.fight?.on || document.body.classList.contains('walking') || this.offline ? 1 : LOUD.menu;
    if (menu !== this.menu) { this.menu = menu; this.fade(); }
  }
  fade(tau = 0.15) { this.set(this.master.gain, this.muted ? 0 : this.menu * this.vol.master * this.mood.level, tau); this.set(this.inner.gain, this.muted ? 0 : this.menu * this.vol.master, 0.05); this.set(this.plain.gain, this.muted ? 0 : this.vol.master, 0.05); }
}

// in the order in which they are needed
export const FILES = [...new Set(['crowd_murmur', 'fx', 'contact', 'crowd_excited', 'local', 'crowd_near', 'cheer1', 'groan1', 'street', 'crowd_clap', 'habet1', 'gasp1', 'tuba1', 'mitte', 'cheer2', 'fountain', 'wind', 'capstan', ...Object.values(BURSTS).flat(), ...Object.values(MUSIC).flat()])];

const ELSEWHERE = ['street', 'fountain', 'wind', 'capstan'];

export async function addSound(ctx) {
  let ac = null, mix = null, muted = false, level = null, claps = 0; const vols = {}; const get = async (n) => { const r = await getFile(DIR + n); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; }, got = {};
  const fetchAll = () => { for (const n of FILES) if (!lean.phone || !ELSEWHERE.includes(n)) got[n] ??= get(`${n}.mp3`).then((r) => r.arrayBuffer()); got.index ??= get('index.json').then((r) => r.json()); got.rooms ??= get('rooms.bin').then((r) => r.arrayBuffer()); for (const k in got) got[k].catch(() => {}); };
  let mood = null; const words = { scene: (o, tau) => { mood = o ? { ...mood, ...o } : null; mix?.scene(o, tau); }, still: (...a) => mix?.still(...a), ui: (n) => words.event(`ui_${n}`), setVolumes: (o) => { Object.assign(vols, o); mix?.volumes(vols); }, event: (...a) => mix && ac.state === 'running' && !muted && mix.event(...a), excitement: (v) => { level = clamp(v); if (mix) { mix.goal = level; mix.lastWord = ac.currentTime; } }, clapping: (v) => { claps = clamp(v); if (mix) mix.clapGoal = claps; }, setMuted: (m) => { muted = !!m; if (mix) { mix.muted = muted; mix.fade(); } } }; ctx.sound = words; Object.defineProperty(words, 'mixer', { get: () => mix });   // for tests
  // Unpacked sound is large: 4 bytes for each of 48000 numbers a second and side, 270 MB for all. On a phone 32000 numbers have to do (up to 16000 Hz), and what is heard only outside and below comes when one walks.
  const unpack = async (b) => { if (lean.phone && typeof OfflineAudioContext === 'function') try { return await new OfflineAudioContext(1, 1, 32000).decodeAudioData(b.slice(0)); } catch { /* not at this rate */ } return ac.decodeAudioData(b); };
  words.bytes = () => Object.values(mix?.buf ?? {}).reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0); words.unpack = unpack;
  async function later() { for (const n of ELSEWHERE) { try { mix.add(n, await unpack(await (await get(`${n}.mp3`)).arrayBuffer())); } catch (e) { console.info('Sound left out:', n, e?.message); } } }
  let went = false;
  async function open() { // runs inside the click, so that the browser allows it
    if (ac) { if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); return; }
    try { ac = new (window.AudioContext ?? window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch (e) { console.info('No sound here:', e.message); return off(); }
    ac.resume().catch(() => {}); ac.onstatechange = () => { if (ac.state === 'running') off(); };
    try {
      fetchAll(); const m = new Mixer(ac, ctx, await got.index); m.muted = muted; m.master.gain.value = 0; m.menu = -1; if (level !== null) { m.goal = level; m.lastWord = ac.currentTime; } m.clapGoal = claps; m.volumes(vols); if (mood) m.scene(mood); m.next.band += ac.currentTime; mix = m; m.fade(); got.rooms.then((b) => m.addRooms(b)).catch(() => {});
      for (const n of FILES) { if (!got[n]) continue; try { m.add(n, await unpack(await got[n])); } catch (e) { console.info('Sound left out:', n, e?.message); } delete got[n]; }
    } catch (e) { console.info('No sound here:', e.message); }
  }
  const kinds = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend'], off = () => kinds.forEach((k) => removeEventListener(k, open, true)); kinds.forEach((k) => addEventListener(k, open, true));
  document.addEventListener('visibilitychange', () => { if (!ac) return; (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
  if (!ctx.params?.has('still')) setTimeout(fetchAll, 2500);    // after the building is on screen
  let bad = 0; ctx.updates.push((dt) => { if (mix && ac.state === 'running' && dt > 0 && bad < 5) try { mix.update(dt); if (lean.phone && !went && document.body.classList.contains('walking')) { went = true; later(); } } catch (e) { bad++; console.warn('sound', e); } });
}
