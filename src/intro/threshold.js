import { LIFT, LAND, REST, RACK, timber } from './beam.js';
// How the way in sounds. In the dark the house is a low rumble through stone, with feet overhead. When the leaves part, single voices come
// first, then groups, and at the arch the whole bowl: the ear is out before the eye. A helmet makes the world a little duller and his own
// breath closer. Everything comes from a place: the musicians play where they stand on the sand.
//   where(eye)               0 deep in a passage of the long axis, 1 out on the sand; from the place only, so the way back can use it too
//   makeThreshold(ctx)       { begin(S), beat(name, S), update(dt, S), end(), at: where, ready }   (docs/INTRO.md)
// It rides on the mixer of src/sound.js without changing its values: between `crowd` and `crowdLp` it puts a filter and a gain, between
// `master` and `limit` a gentle shelf. After end() these go back to nothing in MIX_FADE seconds and are taken out.
import { point, CENTRE, ARENA } from '../plan.js';
import { getFile } from '../assets.js';
import { lean } from '../lean.js';

const DEEP_X = 53, SAND_X = 37, ARCH_X = 44.37;           // metres from the middle along the long axis; the leaves hang at ARCH_X
const HALF_WAY = 2.1, MIX_LEAF_W = 1.83, LEAF_TOP = 2.9;       // the leaves: half the gap between the posts, width of one, height of the top over y 0
const MIX_FADE = 1, MIX_TICK = 0.04;                               // seconds
const STONE_HZ = 165, STONE_GAIN = 0.59;                   // S  what the shut leaves and the vault leave of the crowd
const SLIT_OPEN = 0.54;                                          // S  how much of the way to full brightness the open leaves alone give, deep in the passage
const ROAR_LIFT = 3;                                          // S  the roar as he comes out stands this much over the usual mix, and sinks back on the sand
const DOOR_LIFT = 1.1;                                          // S  the open door pours the house into the passage, before he has taken a step
const LEAF_HZ = 420, LEAF_GAIN = 0.4;                      // S  the horn and single voices behind shut leaves
const HELM_DB = -5, HELM_HZ = 2200;                        // S  a closed helmet at its strongest
const MIX_HELM = { secutor: 1, provocator: 0.8, murmillo: 0.65, thraex: 0.6, hoplomachus: 0.6, retiarius: 0 };   // S  two small eye holes; then grilles, more or less open; the net man has none
const OWN_NEAR = 6, AIR_C = 343, MIX_MOUTH = 1.6;

// The recordings of assets/sound/intro.mp3: name -> [[start, seconds], ...], copied from tools/sound/intro.json. inhelm, stamp, coal and murmur are loops. Empty: the file is not asked for.
export const INTRO = { pompa: [[0.25, 18.4227]], call: [[18.7927, 4.484]], end_call: [[23.3967, 2.5909]], whet: [[26.1076, 1.144], [27.3716, 1.3253], [28.8169, 1.425], [30.3619, 0.9762], [31.4581, 1.0812]], whet_run: [[32.6593, 5.5458], [38.3251, 6.4739]], bar: [[44.919, 2.1673], [47.2062, 2.3977]], leaf: [[49.7239, 4.2202], [54.0642, 3.5336]], boom: [[57.7178, 1.0194], [58.8572, 1.0087]], buckle: [[59.9859, 0.73], [60.836, 1.181], [62.1369, 1.739]], inhelm: [[64.2459, 12.02]], stamp: [[76.8859, 16.0]], coal: [[93.5059, 12.0]], cough: [[105.8759, 1.0637], [107.0596, 1.0532], [108.2328, 0.7829], [109.1357, 0.8235]], murmur: [[110.3292, 9.0]] };
const PART_OF = { set_down: ['buckle', 0], cheeks: ['buckle', 1], tie: ['buckle', 2] };   // buckle holds three different things
// Until then, or when the file fails: what is in the other files. [name, gain against the new recording, speed, nothing above this many Hz]
// Separate short sounds from the longer takes. The same rope is dry
// under the chin, muffled under the shoulder guard and loose on the net.
const MIX_INSTEAD = {
  leather: ['rope',1,.84,5200], draw: ['rope',1,1.14,7200],
  net: ['flap',1,.77,4400], settle: ['wood',1,.8,2600],
  strap: ['creak',1,1.36,3600], weight: ['armour',1,.88,4700],
  clasp: ['helmet',1,.78,4100], grit: ['sand',1,.92,5700],
  brace: ['breath',1,.91,1900], release: ['exhale',1,.98,3300],
   call: ['cornua', 1], end_call: ['tuba1', 0.5, 1, 500], pompa: ['band', 1], whet: ['scrape', 0.8, 0.9], bar: ['gate', 0.8], leaf: ['creak', 1.6, 0.75], boom: ['gate', 0.8, 0.8], cheeks: ['armour', 1], tie: ['armour', 0.8, 0.9], inhelm: ['breath', 0.8, 0.95, 1500] };
// S  how loud, and whose volume it obeys: near and amb in the passage, own inside the head, over through the vault, the others outside. `house` in the score is the whole audience
const MIX_LEVEL = {
  leather: [.09,'near'], draw: [.095,'near'], net: [.092,'near'],
  settle: [.105,'near'], strap: [.06,'near'], weight: [.069,'near'],
  clasp: [.052,'near'], grit: [.065,'near'], brace: [.063,'own'],
  release: [.047,'own'],
   call: [1.4, 'music'], end_call: [0.13, 'dulled'], pompa: [1, 'music'], whet: [0.055, 'near'], whet_run: [0.055, 'near'], bar: [.17, 'near'], leaf: [.105, 'near'], boom: [.21, 'near'], chain: [.075, 'near'], creak: [.065, 'near'], set_down: [0.15, 'near'], cheeks: [0.25, 'near'], tie: [0.22, 'near'], armour: [0.12, 'near'], cough: [0.09, 'near'], inhelm: [0.3, 'own'], breath: [0.06, 'own'], clash: [1.6, 'far'], shield: [1.8, 'far'], c_whoop: [0.42, 'voices'], c_cheer: [0.9, 'voices'], c_clap: [0.8, 'voices'] };
const MIX_LOOP = { stamp: [0.075, 'over', 'above'], murmur: [0.08, 'near', 'men'], inhelm: [0.14, 'own', null] };   // S  how loud at the most; ride() leads them
const MIX_OBEYS = { near: 'fight', own: 'fight', amb: 'ambience', over: 'crowd', far: 'fight', music: 'music', dulled: 'music', voices: 'crowd' }, OUTSIDE = { far: true, music: true, voices: true }, MIX_REACH = { music: 20, dulled: 40, voices: 30 };   // MIX_REACH: metres of full strength
// dulled: a recording that already sounds as if behind the gate

// The score: second of the beat, sound, place, gain. Places are those of docs/INTRO.md; `me` and `foe` are the men, `band` the musicians, `sand` where the bout before ends.
const MIX_SCORE = {
  dark: [[0.35, 'whet', 'whet', 1.5], [0.9, 'breath', 'me', 1.2], [1.75, 'whet', 'whet', 1.7]],
  wait: [[0.4, 'whet_run', 'whet', 1], [0.9, 'clash', 'sand', 0.8], [2.2, 'shield', 'sand', 1], [3.1, 'clash', 'sand', 1], [3.5, 'breath', 'me', 1], [4.2, 'mitte', 'house', 0.6], [4.6, 'end_call', 'band', 1], [5.4, 'applause', 'house', 0.5], [6.6, 'cough', 'men', 1]],
  helmet: [
    [.50,'armour','carried',.85,'helmet'], [.50,'net','carried',.74,'bare'],
    [1.32,'leather','carried',.82], [2,'breath','me',1],
    [2.28,'weight','carried',.82,'helmet'], [2.55,'net','netHand',.92,'bare'],
    [2.72,'draw','netHand',.6,'bare'], [3.22,'leather','earL',.72,'helmet'],
    [3.4,'armour','shoulder',.74,'bare'], [3.75,'leather','shoulder',.88,'bare'],
    [3.9,'cheeks','earR',.83,'helmet'], [4.12,'clasp','earL',.92,'helmet'],
    [4.2,'draw','shoulder',.92,'bare'], [4.3,'tie','chin',.78,'helmet'],
    [4.52,'draw','earR',.62,'helmet'], [4.65,'leather','shoulder',.72,'bare'],
    [5,'tie','foe',.67], [5.26,'release','me',.76,'helmet']
  ],
  call: [[0.2, 'call', 'band', 1], [LIFT-.15,'effort','northLift',.52,'long'],
    [LIFT,'bar','latch',1.2,'long'], [LIFT+.22,'effort','southLift',.39,'long'],
    [LIFT+.58,'chain','barEnd',.78,'long'],
    [2.74,'strap','barEnd',.92,'long'], [4.43,'creak','barTip',.63,'long'], [LAND-.32,'effort','nearRack',.32,'long'],
    [LAND,'boom','farRack',.84,'long'], [REST,'set_down','nearRack',.96,'long'],
    [REST+.13,'settle','nearRack',.79,'long'], [7.62,'brace','me',1,'long']],
  walk: [[.23,'release','me',.76]],
  sand: [[2.5, 'pompa', 'band', 1]],
};
// Heard when the leaves have come this far: hinge and voices through the slit, one man, then a few, then many.
const SLITS = [[0.01, 'leaf', 'latch', 1], [0.02, 'c_whoop', 'far0', 0.7], [.075, 'creak', 'leftPost', .85], [0.12, 'c_whoop', 'far1', 0.8], [0.3, 'c_whoop', 'far2', 0.9], [0.45, 'c_cheer', 'far1', 0.6], [0.65, 'c_cheer', 'far0', 0.8], [0.85, 'c_clap', 'far2', 0.8], [.962, 'boom', 'side', 1], [.995, 'boom', 'leftPost', .63]];
const ROAR = [[0.42, 1], [0.85, 0.7]];                    // S  where() at which the house answers him, and how loudly: the first under the open slot before the arch, so that it breaks as he passes
const MIX_SPOT = {
  northLift:[44.9,1.44,-.84], southLift:[44.9,1.44,.84],
  nearRack:[RACK[0]+1.26,RACK[1],RACK[2]], farRack:[RACK[0]-1.26,RACK[1],RACK[2]],
  whet: [52, 1, 1.55], brazier: [54.6, 0.9, -1.5], helm: [51.6, 1.4, -1.6], latch: [44.7, 1.2, 0], side: [45, 1.2, 1.9], leftPost: [45, 1.2, -1.9], men: [55.5, 1.6, 0.9], above: [51.5, 6, -2.5], sand: [14, 1.2, 4], far0: [-52, 16, 6], far1: [-48, 11, -14], far2: [-30, 14, -28], me: [53.2, 1.7, -0.75], foe: [53.2, 1.7, 0.75] };

const mixLim = (v) => Math.min(1, Math.max(0, v)), mixSoft = (a, b, v) => { const t = mixLim((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const mixKind = (f) => { const k = f?.man?.kind ?? f?.kind; return typeof k === 'string' ? k : k?.name; }, MIX_ORDER = ['dark', 'wait', 'helmet', 'call', 'walk', 'sand'];

export function where(eye) {
  const x = Math.abs(eye.x), way = mixSoft(DEEP_X, SAND_X, x); if (x > ARCH_X + 1) return way;
  return way + (1 - way) * mixSoft(3, 6, Math.abs(eye.z));    // beside the gate one stands on the sand
}

export function makeThreshold(ctx) {
  let m = null, g = null, fading = null, S = null, on = false, name = '', next = 0, slit = 0, roar = 0, side = 1, wait = 0, breathAt = 0, stir = 0, gate = 1, file = null, asked = false;
  const live = [], was = {}, V = [0, 0, 0], BANDS = point(CENTRE[40], ARENA + 1.75, 1.2);

  // ---- the recordings
  function load() { if (asked || !INTRO.call) return; asked = true; part.ready = getFile('assets/sound/intro.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { file = b; return decode(); }).catch((e) => console.info('Intro sounds left out:', e?.message)); }
  let buffer = null, late = 0; async function decode() { // the click at 0.1 s gives the decoder's delay, as in sound.js
    const ac = ctx.sound?.mixer?.ac; if (!ac || !file) return; const b = file; file = null; const got = await (ctx.sound.unpack ?? ((q) => ac.decodeAudioData(q)))(b), x = got.getChannelData(0), n = (0.2 * got.sampleRate) | 0; let k = 0; for (let i = 1; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[k])) k = i; late = k / got.sampleRate - 0.1; buffer = got;
  }
  const choose = (n, list) => { let i = (Math.random() * list.length) | 0; if (i === was[n] && list.length > 1) i = (i + 1) % list.length; was[n] = i; return list[i]; };
  const found = { b: null, at: 0, dur: 0, gain: 1, rate: 1, hz: 18000 };
  function find(n) {
    const f = found; f.gain = f.rate = 1; f.hz = 18000; f.at = 0; const q = PART_OF[n], l0 = INTRO[q?.[0] ?? n]; if (buffer && l0?.length) { const c = q ? l0[q[1]] : choose(n, l0); f.b = buffer; f.at = c[0] + late; f.dur = c[1]; return f; }
    const o = MIX_INSTEAD[n], k = o?.[0] ?? n; if (o) { f.gain = o[1]; f.rate = o[2] ?? 1; f.hz = o[3] ?? 18000; }
    for (const s of ['fx', 'local']) { const l = m.index[s]?.[k]; if (l && m.buf[s]) { const c = choose(n, l); f.b = m.buf[s]; f.at = c[0] + m.shift[s]; f.dur = c[1]; return f; } }
    if (!m.buf[k]) return null; f.b = m.buf[k]; f.dur = f.b.duration; return f;
  }

  // ---- places
  // Follow the same points as the camera and the hands, even if the
  // player turns to look away. Coordinates here are in arena space.
  const tracking = new Set(['carried','shoulder','chin','earL','earR','netHand','barEnd','barTip','foe']);
  function place(k) {
    if (Array.isArray(k)) return k;
    if (k==='barEnd' || k==='barTip') {
      const p=timber(Math.min(REST,S?.t ?? 0)).point(k==='barEnd' ? -.84 : .84);
      p[0]*=side;
      return p;
    }
    if (k==='carried') {
      const p=ctx.intro?.parts?.helm?.at;
      if (p && Math.hypot(p.x-m.head.x,p.y-m.head.y,p.z-m.head.z)<3) return [p.x,p.y,p.z];
      k='me';
    }
    if (k==='chin'||k==='earL'||k==='earR'||k==='shoulder'||k==='netHand') {
      const man=S?.me?.man, yaw=man?.yaw ?? 0;
      const left = k==='chin' ? .025 : k==='earL' ? .16 : k==='earR' ? -.16 : .27;
      const up = k==='netHand' ? -.54 : k==='shoulder' ? -.21 : k==='chin' ? -.13 : .005;
      const forward = k==='netHand' ? .34 : k==='chin' ? .12 : .035;
      return [m.head.x+Math.cos(yaw)*left+Math.sin(yaw)*forward,m.head.y+up,
        m.head.z-Math.sin(yaw)*left+Math.cos(yaw)*forward];
    }
    const man = k === 'me' ? S?.me?.man : k === 'foe' ? S?.foe?.man : null; if (man && Number.isFinite(man.x)) { V[0] = man.x; V[1] = (man.y ?? 0) + MIX_MOUTH; V[2] = man.z; return V; }
    if (k === 'band') { const b = ctx.arena?.band?.at ?? BANDS; V[0] = b[0]; V[1] = b[1] + 1.4; V[2] = b[2]; return V; }
    const p = MIX_SPOT[k]; V[0] = p[0] * side; V[1] = p[1]; V[2] = p[2]; return V;
  }

  // ---- one sound
  function play(n, spot, gain = 1, rate = 1) {
    const f = find(n), l = MIX_LEVEL[n]; if (!f || !l) return 0;
    f.rate*=rate;
     const ac = m.ac, bus = l[1], p = place(spot), h = m.head, dx = p[0] - h.x, dy = p[1] - h.y, dz = p[2] - h.z, d = Math.hypot(dx, dy, dz) || 1, t = ac.currentTime + (MIX_REACH[bus] || OUTSIDE[bus] ? d / AIR_C : Array.isArray(spot) ? .045 : 0), secs = f.dur / f.rate; if (part.log?.(n, t, [...p]) === false) return secs; const src = ac.createBufferSource(), v = m.g(0), one = { src, v, bus, over: false };
    if ((OUTSIDE[bus] || bus === 'dulled') && where(h) < 0.45) { const ex = ARCH_X * side - h.x, ey = 2 - h.y, ez = -h.z, e = Math.hypot(ex, ey, ez) || 1; p[0] = h.x + (ex / e) * d; p[1] = h.y + (ey / e) * d; p[2] = h.z + (ez / e) * d; }   // from inside, all that is outside comes in by the door
    const top = l[0] * f.gain * gain; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(top, t + 0.006); v.gain.setValueAtTime(top, t + Math.max(0.01, secs - 0.03)); v.gain.linearRampToValueAtTime(0, t + secs);
    src.buffer = f.b; src.playbackRate.value = f.rate; src.connect(v); let last = v; if (f.hz < 18000) { last = ac.createBiquadFilter(); last.type = 'lowpass'; last.Q.value = 0.4; last.frequency.value = f.hz; v.connect(last); }
    let send = null, pan = null; if (bus === 'own') last.connect(g[bus]); else { pan = m.panner(p, MIX_REACH[bus] ?? OWN_NEAR); last.connect(pan); pan.connect(g[bus]);
      if (tracking.has(spot)) Object.assign(one,{spot,pan,beat:name});
      if (g[bus + 'Wet']) { send = m.g(Math.min(1, Math.max(0.1, d / OWN_NEAR)), g[bus + 'Wet']); last.connect(send); } }
    src.onended = () => { v.disconnect(); last.disconnect(); pan?.disconnect(); send?.disconnect(); const i = live.indexOf(one); if (i >= 0) live.splice(i, 1); }; src.start(t, f.at, f.dur); live.push(one); return secs;
  }
  function track(t) {
    for (const o of live) {
      if (!o.pan || o.over || o.beat!==name) continue;
      const p=place(o.spot);
      o.pan.positionX.setTargetAtTime(p[0],t,.03);
      o.pan.positionY.setTargetAtTime(p[1],t,.03);
      o.pan.positionZ.setTargetAtTime(p[2],t,.03);
    }
  }

  // Read actual sole contacts from the arena. Only the two nearby
  // fighters carry kit. The men opening the gate keep their stone steps.
  const stepTime=[-10,-10], stepNumber=[0,0];
  function foot(pos,load,rate) {
    if (!g || !on || (name!=='walk' && name!=='sand') || load<.6 || live.length>17) return;
    const a=S?.me?.man,b=S?.foe?.man;
    const distance = man => man ? Math.hypot(pos[0]-man.x,pos[2]-man.z) : Infinity;
    const da=distance(a), db=distance(b), i=da<=db ? 0 : 1, man=i ? b : a;
    if (!man || Math.min(da,db)>.8 || Math.hypot(pos[0]-m.head.x,pos[2]-m.head.z)>6) return;
    const t=m.ac.currentTime;
    if (t-stepTime[i]<.24) return;
    stepTime[i]=t;
    const step=++stepNumber[i], weight=mixLim(load-.2)*(i ? .68 : 1);
    // Cloth, plate and cord stop a fraction after the sole.
    const net=man.kind==='retiarius';
    if (step%3===1 || load>1.12) {
      play(net ? 'net' : 'weight',[man.x,man.y+1.1,man.z],weight*.85,rate);
    } else if (step%3===2 && load>.8) {
      play('leather',[man.x,man.y+.87,man.z],weight*.61,rate);
    }
    if (Math.abs(pos[0])<41.3 && load>.98 && step%2) play('grit',pos,weight*.76,rate);
  }

  const loops = {}; let looping = false;
  function startLoops() {
    looping = true; const ac = m.ac; for (const n in MIX_LOOP) { const l = MIX_LOOP[n], c = INTRO[n]?.[0]; if (!c) continue; const src = ac.createBufferSource(), v = m.g(0); src.buffer = buffer; src.loop = true; src.loopStart = c[0] + late; src.loopEnd = src.loopStart + c[1]; src.connect(v); let pan = null, send = null;
      if (l[2]) { const p = place(l[2]); pan = m.panner(p, OWN_NEAR); v.connect(pan); pan.connect(g[l[1]]); send = m.g(0.6, g[l[1] + 'Wet']); v.connect(send); } else v.connect(g[l[1]]);
      const one = loops[n] = { src, v, bus: l[1], over: false, loop: true }; src.onended = () => { v.disconnect(); pan?.disconnect(); send?.disconnect(); const i = live.indexOf(one); if (i >= 0) live.splice(i, 1); }; src.start(ac.currentTime, src.loopStart + Math.random() * c[1] * 0.9); live.push(one); }
  }
  const lead = (n, k, tau) => { const o = loops[n]; if (o && !o.over) o.v.gain.setTargetAtTime(MIX_LOOP[n][0] * k, m.ac.currentTime, tau); };
  function hush(one, secs) { if (one.over) return; one.over = true; const p = one.v.gain, t = m.ac.currentTime, x = p.value; p.cancelScheduledValues(0); p.setValueAtTime(x, t); p.linearRampToValueAtTime(0, t + secs); try { one.src.stop(t + secs + 0.02); } catch { /* it is over */ } }

  // ---- what is laid over the mixer
  function attach() {
    const now = ctx.sound?.mixer; if (!now || m === now && g) return; m = now; const ac = m.ac, top = ac.sampleRate / 2, lp = () => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0; f.frequency.value = top; return f; };
    g = { lp: lp(), gain: m.g(1), shelf: ac.createBiquadFilter(), door: lp(), doorGain: m.g(1), doorSend: m.g(0, m.wetIn) }; g.shelf.type = 'highshelf'; g.shelf.frequency.value = HELM_HZ; g.shelf.gain.value = 0;
    g.lp.connect(g.gain); g.gain.connect(m.crowdLp); m.crowd.connect(g.lp); m.crowd.disconnect(m.crowdLp); g.shelf.connect(m.limit); m.ear.connect(g.shelf); m.ear.disconnect(m.limit);
    g.door.connect(g.doorGain); g.doorGain.connect(m.master); g.doorGain.connect(g.doorSend); for (const k in MIX_OBEYS) g[k] = m.g(m.vol[MIX_OBEYS[k]], k === 'own' ? m.plain : OUTSIDE[k] ? g.door : m.master); for (const k of ['near', 'amb', 'over', 'dulled']) g[k + 'Wet'] = m.g(m.vol[MIX_OBEYS[k]], m.wetIn);
    // Short, unequal stone returns on each wall. Dry and room paths
    // are still controlled by the original master, category and mute.
    const bounce = (key,delay,pan) => {
      const echo=g[key+'Delay']=ac.createDelay(.05);
      echo.delayTime.value=delay;
      const filter=g[key+'Stone']=lp();
      filter.frequency.value=3100;
      const sidePan=g[key+'Pan']=ac.createStereoPanner();
      sidePan.pan.value=pan;
      g.near.connect(echo); echo.connect(filter); filter.connect(sidePan);
      sidePan.connect(g[key]=m.g(0,m.master));
    };
    bounce('leftWall',.0105,-.74);
    bounce('rightWall',.016,.71);
    m.place.shut = shut; m.entryStep=foot; if (file) decode().catch(() => {}); ride(0);
  }
  function detach() { if (!g) return; m.crowd.connect(m.crowdLp); m.crowd.disconnect(g.lp); m.ear.connect(m.limit); m.ear.disconnect(g.shelf); for (const k in g) g[k].disconnect(); g = null; }
  // The leaves turn on their posts; what is left between them lets a ray through.
  function shut(a, b) {
    if (gate > 0.995) return false; const x = ARCH_X * side, k = (x - a.x) / (b.x - a.x); if (!(k > 0 && k < 1)) return false; if (a.y + (b.y - a.y) * k > LEAF_TOP) return false;
    const z = Math.abs(a.z + (b.z - a.z) * k); return z < HALF_WAY && z > HALF_WAY - 0.1 - MIX_LEAF_W * Math.cos((gate * Math.PI) / 2);
  }
  function ride(tau = 0.09) {
    const at = where(m.head), t = m.ac.currentTime, top = m.ac.sampleRate / 2, to = (p, v) => (tau ? p.setTargetAtTime(v, t, tau) : p.setValueAtTime(v, t)), free = mixSoft(0.5, 0.7, at);
    // First a few voices through the slit, then the whole bowl as
    // the listener crosses the arch. Hang back in the tunnel and
    // the swell stays ahead of you instead of playing on a timer.
    track(t);
    const speech = ctx.voice?.speaking?.length ? (m.vol.voice ?? 1) : 0;
    const wall = 1-mixSoft(.22,.85,at);
    const across=mixLim(.5+m.head.z/4.2);
    to(g.leftWall.gain,wall*(.065+.095*across));
    to(g.rightWall.gain,wall*(.16-.095*across));
    const door = Math.max(Math.sqrt(gate), free);
    const heard = door * (SLIT_OPEN + (1 - SLIT_OPEN) * mixSoft(.08, .73, at));
    const drawBreath = name === 'call' ? 1 - .34 * (1 - mixSoft(.02, .26, gate)) : 1;
    const late = name === 'sand' ? mixSoft(12, 4, S?.t ?? 0) : 1, lift = 1 + ((ROAR_LIFT - 1) * mixSoft(.1, .69, at) + DOOR_LIFT * gate * (1 - mixSoft(.1, .6, at))) * door * late;   // the root: sound leads light
    to(g.lp.frequency, STONE_HZ * (top / STONE_HZ) ** heard); to(g.gain.gain, (STONE_GAIN + (1 - STONE_GAIN) * mixSoft(0, 0.8, heard)) * lift * drawBreath * (1-.18*speech)); to(g.door.frequency, LEAF_HZ * (top / LEAF_HZ) ** door); to(g.doorGain.gain, LEAF_GAIN + (1 - LEAF_GAIN) * door); to(g.doorSend.gain, 0.3 * (1 - mixSoft(0.3, 0.6, at)));
    const helm = S?.bare ? 0 : mixLim(S?.helmet ?? 0) * (MIX_HELM[mixKind(S?.me)] ?? 0.65);
    const fit = name==='helmet' ? mixSoft(3.71,4.14,S.t)*(1-mixSoft(4.29,5.47,S.t)) : 0;
    to(g.shelf.gain, (HELM_DB-2.2*fit)*helm);
    // The helmet closes on the ears, then the outside gradually returns.
    // Leave words on their original path and clear space around them.
    const room = 1-speech*.31;
    for (const k in MIX_OBEYS) {
      const amount=k==='own' ? m.menu*(1-.45*speech) : k==='music' ? 1-.41*speech : room;
      to(g[k].gain,m.vol[MIX_OBEYS[k]]*amount);
    }
    to(g.nearWet.gain,m.vol.fight*room*(.62+.38*wall)); to(g.ambWet.gain, m.vol.ambience); to(g.overWet.gain, m.vol.crowd); to(g.dulledWet.gain, m.vol.music);
    if (buffer && !looping && tau) startLoops(); if (looping) { const quiet = name === 'call' && gate < 0.2 ? 0.3 : 1; lead('stamp', (0.45 + 0.8 * stir) * quiet * (1 - mixSoft(0.1, 0.5, at)), 0.4); lead('murmur', name === 'wait' ? 1 : name === 'dark' || name === 'helmet' ? 0.6 : 0, 0.8); lead('inhelm', Math.sqrt(helm) * (1+.23*fit+.09*Math.sin(S?.me?.man?.breath ?? 0)) * (name === 'sand' ? 1 - 0.6 * mixSoft(5, 13, S?.t ?? 0) : 1), 0.5); }
    return helm;
  }
  // How stirred the house is. The arena says the same a few times a second; the level itself is led here, so that it does not matter who speaks last.
  function mood(dt, at) {
    const t = S?.t ?? 0; let v = 0.3; if (name === 'wait') v = t < 4.4 ? 0.4 : 0.75 - 0.45 * mixSoft(5.5, 9, t); if (name === 'call') v = t < 0.6 ? 0.3 : 0.06 + 0.62 * gate; if (name === 'walk') v = .72 + .28 * mixSoft(.1, .6, at); if (name === 'sand') v = 1 - .53 * mixSoft(2, 12, t);
    stir += (v - stir) * (1 - Math.exp(-dt / 0.7)); ctx.sound.excitement?.(stir); m.level += (stir - m.level) * (1 - Math.exp(-dt / 0.3));
  }

  let lifted = false;
  const part = {
    at: where, ready: Promise.resolve(), log: null,
    begin(s) { S = s ?? null; on = true; name = ''; stepTime.fill(-10); stepNumber.fill(0); next = slit = roar = 0; wait = breathAt = 0; stir = 0.3; gate = mixLim(S?.gate ?? 1); side = S?.eye?.x < 0 ? -1 : 1; load(); if (fading) { fading.onended = null; fading.disconnect(); fading = null; if (g) { m.place.shut = shut; m.entryStep=foot; } } try { attach(); } catch (e) { console.warn('intro sound:', e); } },
    beat(n, s) { S = s ?? S; if (!on) return; const far = MIX_ORDER.indexOf(n) - MIX_ORDER.indexOf(name) > 1 && name; // Leave missed hinge and voice cues behind after a skip.
      if (n === 'walk' && gate < .8) slit = SLITS.length;
      if (n === 'sand' && roar === 0) roar = 1;
      name = n; next = 0; lifted = false; if (g) for (const o of live) if (!o.loop && (far ? o.bus !== 'own' : (o.bus === 'music' || o.bus === 'dulled') && n === 'call')) hush(o, 0.5); },   // after a jump nothing of the beats before goes on
    update(dt, s) {
      S = s ?? S; if (!on || !(dt > 0)) return; if (!g || ctx.sound?.mixer !== m) attach(); if (!g) return; gate = mixLim(S?.gate ?? 1); if (Math.abs(m.head.x) > 20) side = Math.sign(m.head.x);
      const t = S?.t ?? 0, now = m.ac.currentTime, at = where(m.head), list = MIX_SCORE[name]; mood(dt, at);
      // The porter has left the whetstone. Sound the peg releasing
      // when his hands actually take the weight, even after a slow turn.
      if (name === 'wait' && !lifted && ctx.intro?.parts?.men?.holding) {
        lifted = true;
        play(S.bare ? 'net' : 'armour', 'helm', .62, .92);
      }
      if (list) for (; next < list.length && list[next][0] <= t; next++) { const c = list[next]; if (t - c[0] > 0.7 || (c[4] === 'long' ? S?.short : c[4] && (c[4] === 'bare') !== !!S?.bare) || (c[2] === 'foe' && mixKind(S?.foe) === 'retiarius')) continue; if (c[1] === 'effort') ctx.sound.event?.('effort', [...place(c[2])], {gain:c[3],rate:.91}); else if (c[2] === 'house') ctx.sound.event?.(c[1], undefined, { gain: c[3] }); else play(c[1], c[2], c[3]); }
      if (name === 'call' || name === 'walk') {
        // At low frame rates prefer the first cue and never stack two
        // gate impacts on the same audio frame.
        let first = true, struck = false;
        while (slit < SLITS.length && gate >= SLITS[slit][0]) {
          const c = SLITS[slit++], impact = c[1] === 'boom';
          if (first || (impact && !struck)) play(c[1], c[2], c[3]);
          if (impact) struck = true;
          first = false;
        }
      }
      if (name === 'walk' || name === 'sand') {
        // The near bank rises under the arch, the opposite tiers answer
        // once he is in the open. Never stack both waves after a jump.
        let wave=-1;
        while (roar<ROAR.length && at>=ROAR[roar][0]) wave=roar++;
        if (wave>=0) {
          const stands=m.stands?.map(s=>{
            const near=mixSoft(-32,32,side*s.at.x);
            return .34+.94*(wave===0 ? near : 1-near);
          });
          ctx.sound.event?.('cheer',undefined,{gain:ROAR[wave][1],stands});
        }
      }
      if ((wait -= dt) > 0) return; wait = MIX_TICK; const helm = ride();
      if (!looping && helm > 0.3 && now > breathAt) breathAt = now + Math.max(2.2, play('inhelm', 'me', 0.5 + 0.7 * helm) + 0.1) + Math.random() * 0.8;
    },
    end() {
      if (!on) return; on = false; S = null; name = ''; if (!g) return; m.place.shut = null; if (m.entryStep===foot) m.entryStep=null; const ac = m.ac, t = ac.currentTime, back = (p, v) => { const x = p.value; p.cancelScheduledValues(0); p.setValueAtTime(x, t); p.linearRampToValueAtTime(v, t + MIX_FADE); }, top = ac.sampleRate / 2;
      for (const o of live) hush(o, MIX_FADE); looping = false; back(g.lp.frequency, top); back(g.gain.gain, 1); back(g.shelf.gain, 0); back(g.door.frequency, top);
      fading = ac.createConstantSource(); fading.offset.value = 0; fading.connect(m.limit); fading.onended = () => { fading.disconnect(); fading = null; detach(); if (lean.phone) { buffer = null; asked = false; } /* 15 MB, read again before the next time */ }; fading.start(t); fading.stop(t + MIX_FADE + 0.05);   // its end is the clock: it stands still when the page sleeps
    },
  };
  for (const k in MIX_SCORE) MIX_SCORE[k].sort((a, b) => a[0] - b[0]); setTimeout(load, 3000); return part;
}
