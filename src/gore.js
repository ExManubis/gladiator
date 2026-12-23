// How a wound bleeds: plain numbers, no three.js, runs in node. Sources and grades: docs/GORE.md, "Evidence and numbers".
//   const w = openWound(hit)              hit as in docs/GORE.md, every field may be missing
//   bleedAt(w, age, { strain: 0..1 })     ml/s that leave the body, with the beat of the heart in it; meanRate() is the same without the beat
// Lengths in metres, volumes in ml, times in seconds. S = assumed, R = worked out of a source, A = read in a source.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ramp = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const num = (v, or) => (typeof v === 'number' && Number.isFinite(v) ? v : or), three = (p) => Array.isArray(p) && p.length > 2 && p.every(Number.isFinite);

// ---- numbers for the other parts ----
export const DROP_ML = 0.05;                  // A  a drop that falls by its own weight (MacDonell 1971: 0.0495 to 0.0516)
export const DROP_RANGE = [0.037, 0.12];      // R  sharp point to broad edge (drops of 4.15 to 6.15 mm fall off weapons)
export const STREAM = 1;                      // S  ml/s above which drops join into a broken thread
export const HEART = 2.9;                     // R  beats a second: boxers spar at about 178 a minute
export const BLADE_ML = 0.5;                  // S  what clings to a blade at most
export const TERMINAL = 7.65;                 // A  metres a second, a drop of 0.05 ml in air (25.1 feet)
export const GEL = 240;                       // R  blood outside the body thickens after several minutes: runs stop creeping
// Seconds after which a thin layer begins to dry at its edge, and is dry; 25 to 30 C, sun, light wind. S: only drops and pools indoors are measured (a drop: about half an hour).
export const DRYING = { skin: [90, 480], sand: [60, 600], cloth: [600, 2400], metal: [45, 300], bead: [360, 1800], pool: [1800, 14400] };
// Linear reflectance of a thick layer. S, set by eye: the sources give only the order (red, darker as it gels, brown to black).
export const COLOUR = { fresh: [0.14, 0.0065, 0.0055], clotted: [0.06, 0.0045, 0.004], dried: [0.035, 0.0115, 0.0065], sandWet: [0.17, 0.045, 0.026], sandDry: [0.17, 0.082, 0.046] };

const wide0 = (ml) => Math.cbrt((6 * Math.max(0, ml) * 1e-6) / Math.PI);                                       // a ball of so many ml
const fastest = (ml) => TERMINAL * clamp(Math.pow(Math.max(ml, 1e-5) / DROP_ML, 0.22), 0.1, 1.05);              // R  MacDonell's four sizes: within 2 % for 1 microlitre and more, 27 % too fast for the smallest
export const fallSpeed = (ml, height) => { const v = fastest(ml); return v * Math.sqrt(1 - Math.exp((-19.62 * Math.max(0, height)) / (v * v))); };
const SPREAD = { sand: [0.38, 1.6, 2.6], smooth: [0.49, 1.9, 0] };                                               // R  smooth: 19 mm at full speed; the quarter power of the Weber number is measured on sand. Sand drinks before the drop has spread: S
const VOIDS = 0.32;                                                                                            // S  ml of blood in a ml of soaked sand
// Width of the patch that sand soaks up when blood is poured on it slowly: a flat bowl, 0.3 as deep as wide
export const soakWidth = (ml) => 2 * Math.cbrt((Math.max(0, ml) * 1e-6) / VOIDS / (0.4 * Math.PI));
export function stainWidth(ml, height = 1, on = 'sand') {
  if (!(ml > 0)) return 0; const d = wide0(ml), v = fallSpeed(ml, num(height, 1)), [c, least] = SPREAD[on] ?? SPREAD.sand, s = d * Math.max(least, c * Math.pow((1060 * v * v * d) / 0.056, 0.25)); return on === 'smooth' ? s : Math.max(s, soakWidth(ml));
}
// Blood that runs down skin as a thread so wide: thickness and speed of the middle of the run. The front creeps at about a third of that and halts at hair, folds and sweat (S).
export const runThick = (rate, width = 0.004) => Math.cbrt((3 * 0.004 * Math.max(0, rate) * 1e-6) / width / (1060 * 9.81));
export const runSpeed = (rate, width = 0.004) => { const t = runThick(rate, width); return (1060 * 9.81 * t * t) / (3 * 0.004); };
// One drop thrown off the point of a moving blade, along the path of the point and not outwards: the faster, the smaller
export const castOff = (speed) => { const d = clamp(0.016 / Math.max(num(speed, 8), 0.1), 0.0006, 0.004); return (Math.PI / 6) * d * d * d * 1e6; };

// ---- the body ----
// skin: how richly it bleeds. flesh: the same for what lies under it. wall: how thick the flesh is before a hollow or bone. out: share of the blood of a stab that finds its way out.
// vein, artery: [ml/s when opened, depth at which it lies, chance that a wound so deep meets it]. slash, stab: deepest wound; long: longest cut. lines: which way the skin is stretched, 1 along the body, 0 around it, null not known in the world (arms move). All S.
const LIMB = { armL: 'arm', armR: 'arm', handL: 'fore', handR: 'fore', thighL: 'thigh', thighR: 'thigh', shinL: 'shin', shinR: 'shin' };
export const PLACES = {
  head: { skin: 5, flesh: 0.3, wall: 0.008, out: 0.8, vein: null, artery: [0.5, 0.004, 0.35], slash: 0.008, stab: 0.07, long: 0.1, lines: 0 },
  neck: { skin: 1.6, flesh: 0.9, wall: 0.05, out: 0.75, vein: [3, 0.012, 0.75], artery: [8, 0.024, 0.65], slash: 0.045, stab: 0.11, long: 0.1, lines: 0 },
  chest: { skin: 1, flesh: 0.8, wall: 0.025, out: 0.35, vein: null, artery: [0.5, 0.028, 0.3], slash: 0.025, stab: 0.17, long: 0.28, lines: 0 },
  belly: { skin: 1, flesh: 0.7, wall: 0.03, out: 0.12, vein: null, artery: null, slash: 0.035, stab: 0.18, long: 0.26, lines: 0 },
  arm: { skin: 1, flesh: 1, wall: 0.06, out: 0.6, vein: [0.8, 0.008, 0.45], artery: [3, 0.022, 0.35], slash: 0.035, stab: 0.08, long: 0.14, lines: null },
  fore: { skin: 1.1, flesh: 0.9, wall: 0.045, out: 0.6, vein: [0.6, 0.005, 0.45], artery: [1.2, 0.014, 0.3], slash: 0.025, stab: 0.06, long: 0.14, lines: null },
  thigh: { skin: 1, flesh: 1, wall: 0.1, out: 0.55, vein: [1.5, 0.018, 0.35], artery: [6, 0.04, 0.3], slash: 0.055, stab: 0.14, long: 0.22, lines: 1 },
  shin: { skin: 0.9, flesh: 0.7, wall: 0.045, out: 0.55, vein: [0.5, 0.006, 0.4], artery: [0.8, 0.026, 0.25], slash: 0.025, stab: 0.07, long: 0.16, lines: 1 },
};
const WIDTH = { murmillo: 0.045, secutor: 0.045, provocator: 0.045, thraex: 0.038, hoplomachus: 0.035, retiarius: 0.009 }; // R  short sword 4 to 5 cm; the sica, the spear and a prong of the trident S
export const FORK = { points: 3, apart: 0.05, hole: 0.009 };  // A  points 5 cm apart (Ephesus); width of a hole S
const SKIN = 0.004, SKIN_FULL = [0.0002, 0.0025], FAT = 0.004; // S  ml/s for each cm of cut skin on a hot, working man; depth at which skin begins to bleed and is cut through; where flesh begins
const FLESH = 0.016;                                          // R  ml/s for each square cm of cut muscle: 1 cm of working muscle behind it at 98 ml a minute for each 100 ml
const GRAZE = 0.0006;                                         // S  ml/s for each cm: beads, no drops
const DEATH = 1.5;                                            // S  ml/s added by a death blow into the trunk
export const DRAIN = 25;                                      // S  seconds in which the flow ebbs once the heart fails
const GUSH = [1.4, 1.1], PLUG = 0.12;                         // S  a death blow: how much more comes when the blade is drawn, and for how long; what finds its way past the blade before that
const CLOSE = { graze: 90, skin: [180, 480], flesh: [300, 1800], vessel: 2400 }; // S, near R for skin: a cut 1 mm deep and 10 mm long stops in 5 to 8 minutes at rest
const FIRST = { flesh: [0.35, 90], vein: [0.45, 150], artery: [0.35, 60] };     // S  what is left of the first flow, and how fast it sinks to that: vessels draw back and narrow, pressure falls
const QUICK = 0.8, KEEP = 0.6, TORN = [0.5, 0.3], TORN_FOR = 1800;             // S  movement: quickens, keeps open longer, tears a clot above this strain and gives back up to this share, for so long
const GAPE = [0.09, 0.32], GAPE_MOST = 0.03;                  // S  width for each length, along and across the lines of the skin; a published stab was 39 mm long and 15 mm wide
const luckOf = (p, n) => { const s = Math.sin(p[0] * 127.1 + p[1] * 311.7 + p[2] * 74.7 + n * 53.3) * 43758.5453; return s - Math.floor(s); };

function kindOf(h) {
  if (h.cut === 'thrust' || h.cut === 'slash' || h.cut === 'fork' || h.cut === 'graze') return h.cut; if (h.by?.kind?.name === 'retiarius') return 'fork'; return h.by?.line === 'cut' || h.path?.length > 1 ? 'slash' : 'thrust';
}
// 0 when the cut runs with the lines of the skin, 1 across them, 0.5 when nobody knows. The body is taken as upright; hit.across overrules.
function across(h, P, kind) {
  if (h.across !== undefined) return clamp(num(h.across, 0.5)); if (kind !== 'slash' || P.lines === null) return 0.5; const a = h.path?.[0], b = h.path?.[h.path.length - 1]; let d = three(a) && three(b) ? [b[0] - a[0], b[1] - a[1], b[2] - a[2]] : three(h.dir) ? h.dir : null;
  const l = d ? Math.hypot(...d) : 0; if (l < 1e-4) return 0.5; const up = Math.abs(d[1]) / l; return P.lines ? 1 - up : up;
}

export function openWound(hit) {
  const h = hit ?? {}, part = h.what ?? 'chest', P = PLACES[LIMB[part] ?? part], none = !P && h.what !== undefined, Q = P ?? PLACES.chest; let kind = kindOf(h); // a shield does not bleed
  const k = clamp(num(h.k, 1), 0, 2.5), harm = clamp(num(h.wound, 18 * k), 0, 58), u = harm / 58, kept = h.bare === false || (h.bare === undefined && Number.isFinite(h.wound) && h.wound <= 7);
  const most = kind === 'slash' ? Q.slash : Q.stab, given = num(h.depth, 0) > 0; let depth = given ? h.depth : kind === 'slash' ? 0.002 + 0.045 * Math.pow(u, 1.3) : kind === 'fork' ? 0.006 + 0.12 * u : 0.008 + 0.16 * u;
  if (!given && kept) depth = Math.min(depth, 0.0025); if (h.bone && part === 'head' && !h.death) depth = Math.min(depth, 0.008); depth = kind === 'graze' ? clamp(depth, 0.0002, 0.001) : clamp(depth, 0.0003, most); if (none) depth = 0;
  // A stab is as long as the blade is wide at that depth, less what the skin draws back (up to 2 mm); a curved or turned blade cuts a longer one
  const blade = WIDTH[h.by?.kind?.name] ?? 0.045, slit = kind === 'fork' ? Math.min(FORK.hole, 0.002 + depth * 0.5) : Math.max(0.003, Math.min(blade, 0.004 + depth * 0.75) - 0.0015); let len = num(h.len, 0) > 0 ? h.len : 0;
  len = kind === 'fork' ? slit : kind === 'thrust' ? (len ? clamp(len, slit * 0.7, slit * 1.6) : slit) : clamp(len || 0.03 + 0.14 * u, 0.004, Q.long); const holes = kind === 'fork' ? FORK.points : 1;
  const w = { part, kind, depth, len, gape: 0, points: holes, pulse: 0, spray: 0, clots: 0, death: !!h.death, drawn: 0, skin: 0, flesh: 0, vein: 0, artery: 0, skinClots: 0, fleshClots: 0, rate: null }; w.rate = (age) => bleedAt(w, age); if (none) return w;
  const cm = len * 100 * holes, through = ramp(...SKIN_FULL, depth), out = kind === 'slash' || kind === 'graze' ? 1 : Q.out * (kind === 'fork' ? 0.8 : 1); // a slash lies open, a stab closes behind the blade
  w.gape = kind === 'graze' ? 0.0004 : Math.min(GAPE_MOST, len * (GAPE[0] + (GAPE[1] - GAPE[0]) * across(h, Q, kind)) * ramp(0.0005, 0.006, depth) * (kind === 'fork' ? 1.6 : 1) * (part === 'head' ? 0.7 : 1));
  w.skin = kind === 'graze' ? GRAZE * cm * Math.min(Q.skin, 2) : SKIN * cm * Q.skin * through;
  if (kind !== 'graze') {
    const in_ = Math.max(0, Math.min(depth, Q.wall) - FAT) * 100, at = three(h.at) ? h.at : null, open = (V, n, soon) => (V && (h.death || (at ? luckOf(at, n) : 0.5) < V[2]) ? V[0] * ramp(V[1], V[1] * soon, depth) : 0);
    w.flesh = FLESH * 0.7 * cm * in_ * Q.flesh * out; w.vein = open(Q.vein, 1, 1.6) * out; w.artery = open(Q.artery, 2, 1.5) * out; if (h.death && (part === 'chest' || part === 'belly')) w.vein += DEATH * ramp(0.03, 0.09, depth);
  }
  w.skinClots = kind === 'graze' ? CLOSE.graze : (CLOSE.skin[0] + (CLOSE.skin[1] - CLOSE.skin[0]) * through) * (part === 'head' ? 1.7 : 1); w.fleshClots = CLOSE.flesh[0] + (CLOSE.flesh[1] - CLOSE.flesh[0]) * ramp(FAT, 0.03, depth);
  w.clots = w.vein + w.artery > 0 ? CLOSE.vessel : w.flesh > 0 ? Math.max(w.skinClots, w.fleshClots) : w.skinClots; const all = w.skin + w.flesh + w.vein + w.artery; w.pulse = all > 0 ? (0.45 * w.artery) / all : 0; // S  weak: most of the beat is lost on the way through the flesh
  w.spray = kind === 'graze' ? 0 : Math.min(0.8, (kind === 'slash' ? 0.05 + 0.03 * cm * through : 0.04 + 0.12 * through) * (0.5 + clamp(num(h.speed, 6), 0, 16) / 12) * (0.4 + 0.6 * ramp(0.002, 0.03, depth))); // S  a few drops
  return w;
}

const ebb = (q, F, age, clots) => q * (F[0] + (1 - F[0]) * Math.exp(-age / F[1])) * clamp(1 - age / clots);
export function meanRate(w, age, strain = 0) {
  const t = num(age, 0), s = clamp(num(strain, 0)); if (!w || t < 0) return 0; const keep = 1 + KEEP * s, left = clamp(1 - t / (w.skinClots * keep || 1)); let q = w.skin * left * Math.sqrt(left);
  if (w.flesh) q += ebb(w.flesh, FIRST.flesh, t, w.fleshClots * keep); if (w.vein) q += ebb(w.vein, FIRST.vein, t, CLOSE.vessel * keep); if (w.artery) q += ebb(w.artery, FIRST.artery, t, CLOSE.vessel * keep);
  if (s > TORN[0] && t < TORN_FOR) q = Math.max(q, (w.skin + w.flesh) * TORN[1] * ((s - TORN[0]) / (1 - TORN[0])) * (1 - t / TORN_FOR)); // a clot tears
  q *= (1 + QUICK * s) * (1 - Math.exp(-t / (w.kind === 'graze' ? 4 : w.artery || w.vein ? 0.25 : 0.8))); if (!w.death) return q; const out = t - w.drawn; return out < 0 ? q * PLUG : q * (1 + GUSH[0] * Math.exp(-out / GUSH[1])) * Math.exp(-out / DRAIN); // the lips of a cut stay pale for a moment before they fill
}
export const lost = (w, age) => { let ml = 0; for (let t = 0.25; t < age; t += 0.5) ml += meanRate(w, t) * 0.5; return ml; }; // ml that a wound gives up to that age, in a man at rest
export function bleedAt(w, age, o) {
  const q = meanRate(w, age, o?.strain); if (!q || !w.pulse) return q; const a = 2 * Math.PI * HEART * age; return q * (1 + w.pulse * (w.death ? Math.exp(-age / 8) : 1) * (Math.sin(a) + 0.35 * Math.sin(2 * a + 0.6)));
}

// ---- painting into a picture between two pictures of the game
// three.js sends a changed buffer once for each call of render() and knows the calls by info.render.calls. That number only ever grows (Info.reset() leaves it alone, r187, both backends), so a painting needs no number of its own.
export function paintInto(renderer, scene, camera) { renderer.render(scene, camera); }
