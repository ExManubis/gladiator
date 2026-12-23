// What a fight leaves on the man who strikes, and what a wound in the head puts before his own eyes. No shader and no mesh: it uses the painters of gore_skin.js and gore_kit.js and the drops of gore_air.js. docs/gore-r2-own.md
//   spatter(by, hurt, h, w)   by, hurt: marks of the striker and of the other man, h: the blow, w: from openWound(). A cut from close by throws fine drops back on hand, forearm, chest and the inside of the shield
//   brow(ctx, m, r)           m: marks of the man, r: what m.wound() returns. Only for the player seen from his own eyes: a few drops fall past his sight, and blood gathers at the lip of his helmet
//   wipeBrow()                takes the blood off the lip again
// Everything waits in m.soon(), one piece for each picture, so clear() of the marks ends it. All numbers are S (assumed), judged by eye. Metres, seconds, millilitres.

const BACK = { slash: 3, thrust: 2.6, fork: 0.8 }, RICH = [0.004, 0.03, 0.5]; // ml that fly back at the striker; depth at which nothing does and at which all of it does; ml/s of an opened vessel that doubles it
const CLOSE = [0.9, 1.7];                       // from the wound to his hand: all of it arrives, none does. The hand on a trident is always too far away
const BOW = [0.16, 0.24];                        // the last stretch of that way as a straight line: how far before the forearm and above it
const SKIN = 2.5;                                 // its painter makes finer drops than that of the kit, and half of them end under the sleeve
const HAND = 0.45, TRUNK = [0.45, 0.55];           // spread there; share that flies on to chest and shield, and its spread
const DROPS = [3, 9, 6], GAP = [0.5, 0.3, 1.22]; // drops past the eye: least, most, more for each ml/s; seconds until the first, to the second, each gap longer than the one before
const BRIM = { ahead: 0.25, up: 0.2, go: 0 }, BARE = { ahead: 0.12, up: 0.03, go: 1.1 }; // where a drop lets go, seen from the eye, and how fast it leaves the face: off the lip of the helmet, off a bare brow
const ML = [0.02, 0.045], SIDE = [0.03, 0.08];   // of one drop; how far beside the middle of the sight, so that it never runs down before the other man
const LIP = { runs: 3, every: 1.1, steps: 7, wide: 0.0085, bead: 0.02 }; // runs on the helmet, seconds between them, steps of one; half widths as shares of half the height of the view
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), rand = (a, b) => a + Math.random() * (b - a), up = (a, b, v) => clamp((v - a) / (b - a));

const placeOf = (m, name, out) => { const o = m.hero?.b?.B?.[name]; if (!o) return null; const e = o.matrixWorld.elements; out[0] = e[12]; out[1] = e[13]; out[2] = e[14]; return out; };
const FOREARM = ['hand_r', 'lowerarm_r'], P = [0, 0, 0], Q = [0, 0, 0];

// Does the board stand between the wound and his chest? Then nothing reaches his skin there. The kit knows by itself what hides what.
function covered(m, at, to) {
  const q = m.hero?.hold?.shield; if (!q?.o) return false; const { min, max } = q.box, back = q.local.clone().invert(), M = q.o.matrixWorld, c = min.clone().add(max).multiplyScalar(0.5).applyMatrix4(back).applyMatrix4(M).toArray(), n = min.clone().set(0, 0, 1).transformDirection(back).transformDirection(M).toArray(), f = (p) => (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2], a = f(at), b = f(to); if (a * b >= 0) return false;
  const t = a / (a - b), r = Math.hypot(at[0] + (to[0] - at[0]) * t - c[0], at[1] + (to[1] - at[1]) * t - c[1], at[2] + (to[2] - at[2]) * t - c[2]); return r < 0.5 * Math.max(max.x - min.x, max.y - min.y);
}

export function spatter(by, hurt, h, w) {
  const most = BACK[w?.kind]; if (!by || by === hurt || !most || !h?.at || !by.much) return 0; const a = placeOf(by, FOREARM[0], P), b = placeOf(by, FOREARM[1], Q); if (!a || !b) return 0;
  const at = [h.at[0], h.at[1], h.at[2]], far = Math.hypot(a[0] - at[0], a[1] - at[1], a[2] - at[2]), near = 1 - up(CLOSE[0], CLOSE[1], far);
  const ml = most * near * (0.4 + 0.6 * up(RICH[0], RICH[1], w.depth)) * (1 + clamp((w.vein + w.artery) / RICH[2])) * (h.death ? 1.5 : 1) * by.much; if (ml < 0.008) return 0;
  // they fly in a bow and come down on the back of the hand and the top of the forearm, the side he sees himself
  // where the arm is when its turn comes: it is drawn back quickly
  const down = (what, much) => by.soon(0, () => { const p = placeOf(by, FOREARM[0], P), q = placeOf(by, FOREARM[1], Q), x = p[0] * 0.7 + q[0] * 0.3, y = p[1] * 0.7 + q[1] * 0.3, z = p[2] * 0.7 + q[2] * 0.3, l = Math.hypot(at[0] - x, at[2] - z) || 1, ux = (at[0] - x) / l * BOW[0], uz = (at[2] - z) / l * BOW[0]; by[what]?.splash([x + ux, y + BOW[1], z + uz], [-ux, -BOW[1], -uz], much, HAND); });
  down('kit', ml); down('blood', ml * SKIN);
  const trunk = (what) => by.soon(0, () => { const c = placeOf(by, 'spine_03', P); if (c && (what === 'kit' || !covered(by, at, c))) by[what]?.splash(at, [c[0] - at[0], c[1] - at[1], c[2] - at[2]], ml * TRUNK[0], TRUNK[1]); }); trunk('kit'); trunk('blood'); return ml;
}

export function brow(ctx, m, r) {
  const F = ctx?.fight, cam = ctx?.camera, man = m?.hero?.man; if (!r || r.w.part !== 'head' || !m.much || !m.air || !cam || !man || F?.me?.man !== man) return 0; const inside = () => F.view?.on && F.me?.man === man;
  if (!inside()) return 0; const helmet = !!m.hero.nodes?.helmet, from = helmet ? BRIM : BARE, flow = r.w.skin + r.w.flesh + r.w.vein + r.w.artery, n = Math.max(1, Math.round(clamp(DROPS[0] + DROPS[2] * flow, DROPS[0], DROPS[1]) * m.much));
  const side = (r.side ??= Math.random() < 0.5 ? -1 : 1); let t = GAP[0], gap = GAP[1];
  for (let i = 0; i < n; i++) { m.soon(t, () => { if (!inside()) return; const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l, s = side * rand(SIDE[0], SIDE[1]), p = cam.position; m.air.fall(p.x + fx * from.ahead - fz * s, p.y + from.up, p.z + fz * from.ahead + fx * s, (man.vx ?? 0) + fx * from.go, 0, (man.vz ?? 0) + fz * from.go, rand(ML[0], ML[1])); }); t += gap * rand(0.7, 1.3); gap *= GAP[2]; }
  if (helmet) lip(m, m.hero.kind, side, clamp(Math.round(LIP.runs * n / 6), 1, LIP.runs), inside); return n;
}

// ---- the lip of the helmet. A picture of its own over the one of view.js (helmetPicture), in the same frame of the page, so it moves, grows and fades with it. As soft as that one, for it is as near to the eye.
let layer = null; const W = 560, H = 315, WIDE = W / H;
export function wipeBrow() { layer?.remove(); layer = null; }
const lipAt = (kind, x) => (kind === 'secutor' ? Math.sqrt(Math.max(0, 0.93 ** 2 - Math.max(0, Math.abs(x) - 0.42) ** 2)) - 0.03 : 0.88 - 0.075 * (x / WIDE) ** 2 - (kind === 'thraex' ? 0.02 : 0)); // the same edge as in helmetPicture
function lip(m, kind, side, runs, inside) {
  const frame = globalThis.document?.querySelector('.fight-rim'); if (!frame) return; if (!layer || layer.parentNode !== frame) { layer = document.createElement('canvas'); layer.width = W; layer.height = H; layer.className = 'fight-helmet-blood'; frame.append(layer); }
  const own = layer, g = own.getContext('2d'), spot = (x, y, r, tall, rgb, a) => { g.save(); g.translate((x / WIDE * 0.5 + 0.5) * W, (0.5 - y * 0.5) * H); g.scale(1, tall); const q = r * H * 0.5, f = g.createRadialGradient(0, 0, 0, 0, 0, q); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.45, `rgba(${rgb},${a * 0.8})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(-q, -q, q * 2, q * 2); g.restore(); };
  for (let i = 0; i < runs; i++) { const x0 = side * (0.3 + 0.34 * i + rand(-0.07, 0.07)), w = LIP.wide * rand(0.8, 1.3), edge = lipAt(kind, x0), top = 1.02, bend = rand(0, 6), t = GAP[0] + i * LIP.every;
    for (let k = 0; k < LIP.steps; k++) m.soon(t + k * 0.12, () => { if (!inside() || layer !== own) return; for (let j = 0; j < 6; j++) { const u = (k + j / 6) / LIP.steps, y = top + (edge - top) * u; spot(x0 + 0.006 * Math.sin(u * 5 + bend), y, w * 2, 1.2, '44,4,3', 0.3); } if (k === LIP.steps - 1) { spot(x0 + 0.006 * Math.sin(5 + bend), edge + 0.004, LIP.bead * 1.5, 0.85, '36,3,3', 0.75); spot(x0 + 0.006 * Math.sin(5 + bend), edge - 0.007, LIP.bead * 0.8, 0.6, '120,12,7', 0.35); } }); } // the sun on the sand shines through the lower edge of the bead
}
