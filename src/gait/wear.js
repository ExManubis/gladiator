// What a man carries and how he holds himself, laid over recorded legs. The clip that runs (staff at rest, palm, tray, shield and sword …) gives his arms and, while he
// stands, his back; the walk gives the rest: his breast sways with his steps, free arms swing, loaded arms give a little.
import { F, exp, qmul, qexp, qdiff, qmix } from './turns.js';
const PLAIN = /^people\/(stand|stand2|walk|walk2|back)$/, FREE_LEFT = /^(referee\/walk|referee\/back|staff\/palmwalk|\w+\/palmWalk)$/, UPRIGHT = /^referee\/|\/carry$|\/palm/;
const A = F(4), B = F(4), V = F(3);
// the middle of a clip that goes round: how he carries the thing, without the steps of that clip
export function middle(M, c, frame) {
  if (c.mean) return c.mean; const o = frame(), t = frame(), n = 16; M.sample(c, 0, o); for (let i = 1; i < n; i++) { M.sample(c, (i / n) * c.time, t); for (let p = 0; p < o.q.length; p += 4) { const d = o.q[p] * t.q[p] + o.q[p + 1] * t.q[p + 1] + o.q[p + 2] * t.q[p + 2] + o.q[p + 3] * t.q[p + 3] < 0 ? -1 : 1; for (let k = 0; k < 4; k++) o.q[p + k] += d * t.q[p + k]; } o.hip.forEach((v, k) => { o.hip[k] = v + t.hip[k]; }); }
  for (let p = 0; p < o.q.length; p += 4) { const l = 1 / Math.hypot(o.q[p], o.q[p + 1], o.q[p + 2], o.q[p + 3]); for (let k = 0; k < 4; k++) o.q[p + k] *= l; } for (let k = 0; k < 3; k++) o.hip[k] /= n; return (c.mean = o);
}
export const goes = (c) => c.loop && !!c.speed;
// shares of the clip in back, left arm, right arm
function shares(c, out) { const w = goes(c); if (PLAIN.test(c.name)) { out[0] = out[1] = out[2] = 0; return; } out[0] = w ? (UPRIGHT.test(c.name) ? 0 : .4) : 1; out[1] = w && FREE_LEFT.test(c.name) ? 0 : 1; out[2] = 1; }
export class Wear {
  constructor() { this.k = F(3); this.to = F(3); this.first = true; }
  // q: the clip's turns, changed in place into what is shown; g: the turns of the walk; mean: the walk's middle
  put(clip, q, g, mean, dt, guard, v = 0, shield = false) { // shield: it hangs on his left arm, whatever clip runs, so that arm is loaded
    const { k, to } = this; shares(clip, to); if (shield) to[1] = 1; const e = this.first ? 1 : 1 - exp(-dt * 9); this.first = false; for (let i = 0; i < 3; i++) k[i] += (to[i] - k[i]) * e;
    // the breast looks where the clip has it, however his hips stand over his feet now
    A[0] = -g[0]; A[1] = -g[1]; A[2] = -g[2]; A[3] = g[3]; // and follows a part of the turn and lean that the steps give it
    breast(G1, g); breast(G2, mean); qdiff(V, 0, G1, 0, G2, 0); const give = (guard ? .22 : .45) * k[0]; qexp(A2, 0, V[0] * give, V[1] * give, V[2] * give); qmul(B, 0, A, 0, A2, 0); qmul(A, 0, B, 0, q, 0); qmul(B, 0, A, 0, q, 4); A.set(B); qmix(q, 4, g, 4, A, 0, k[0]);
    for (let b = 2; b < 6; b++) { qmix(q, b * 4, g, b * 4, q, b * 4, k[0]); }
    for (let b = 6; b < 14; b++) { const s = b < 10 ? k[1] : k[2]; this.sway(q, b * 4, g, mean, b, (guard ? .12 : b === 7 || b === 11 ? .42 : .2) * s); qmix(q, b * 4, g, b * 4, q, b * 4, s); if (!guard && (b === 7 || b === 11 || b === 8 || b === 12)) this.sway(q, b * 4, g, mean, b, 1.05 * Math.min(1, v) * (1 - s)); } // free arms swing more: the man who was recorded held his nearly still
    for (let p = 0; p < 4; p++) q[p] = g[p]; for (let p = 56; p < 80; p++) q[p] = g[p];
  }
  sway(q, p, g, mean, b, k) { if (k < .001) return; qdiff(V, 0, g, b * 4, mean, b * 4); qexp(A2, 0, V[0] * k, V[1] * k, V[2] * k); qmul(B, 0, A2, 0, q, p); for (let i = 0; i < 4; i++) q[p + i] = B[i]; }
}
const A2 = F(4), G1 = F(4), G2 = F(4), G3 = F(4), breast = (o, q) => { qmul(o, 0, q, 0, q, 4); qmul(G3, 0, o, 0, q, 8); qmul(o, 0, G3, 0, q, 12); };
