// The recorded walking (assets/hero/gait.bin, made by tools/gait/build.py): one long table of pictures, and the search for the picture from
// which a man can best go on, given how his feet stand and swing now and where he is about to go. No three.js in here: node runs it too.
import { F, abs, cos, sin, wrap, min, max, hypot } from './turns.js';

export const BONES = 20, HIP = 80, FEET = 83, GO = 93, AT = 96, ON = 99, AHEAD = [6, 12, 21]; // places in a row; pictures ahead at which the way is compared
// what is compared: feet (x, z of both), their speed, his own speed and turn, the way ahead (x, z, facing at three moments). One part of each counts as much as so many metres, metres a second or radians
export const FEATURES = 20, SCALE = [.12, .12, .12, .12, .9, .9, .9, .9, .32, .32, 1.6, .09, .09, .3, .15, .15, .4, .24, .24, .5];
const EDGE = 24; // no jump to so near the end of a recording

export class GaitData {
  constructor(head, buffer) {
    Object.assign(this, head); const D = (this.data = new Int16Array(buffer)), n = (this.n = D.length / this.row); this.x = new Float32Array(n * FEATURES); this.part = {}; this.take = new Uint8Array(n); this.runs = new Uint8Array(n); this.swing = [new Uint8Array(n), new Uint8Array(n)];
    this.takes.forEach((t, i) => { t.id = i; this.take.fill(i, t.at, t.at + t.n); const p = (this.part[t.set] ??= { from: t.at, to: 0 }); p.to = t.at + t.n; this.learn(t); });
  }
  num(i, j) { return this.data[i * this.row + j]; }
  learn(t) {
    const { fps, x } = this, end = t.at + t.n - 1;
    for (let i = t.at; i <= end; i++) {
      const o = i * FEATURES, b = min(i + 1, end), a = max(i - 1, t.at), h = fps / (b - a), X = this.num(i, AT) / 1000, Z = this.num(i, AT + 1) / 1000, yaw = this.num(i, AT + 2) / 9000, c = cos(yaw), s = sin(yaw);
      for (let k = 0; k < 2; k++) for (let e = 0; e < 2; e++) { const j = FEET + k * 5 + e; x[o + k * 2 + e] = this.num(i, j) / 1e4; x[o + 4 + k * 2 + e] = ((this.num(b, j) - this.num(a, j)) / 1e4) * h; }
      for (let e = 0; e < 3; e++) x[o + 8 + e] = this.num(i, GO + e) / 5000;
      AHEAD.forEach((d, e) => { const j = min(i + d, end), u = this.num(j, AT) / 1000 - X, v = this.num(j, AT + 1) / 1000 - Z, p = o + 11 + e * 3; x[p] = u * c - v * s; x[p + 1] = u * s + v * c; x[p + 2] = wrap(this.num(j, AT + 2) / 9000 - yaw); });
      for (let k = 0; k < FEATURES; k++) x[o + k] /= SCALE[k]; this.runs[i] = (this.num(i, ON) >> 2) & 1;
    }
    // pictures until this foot stands again, or until it lifts
    for (let k = 0; k < 2; k++) { let left = 60, was = -1; for (let i = end; i >= t.at; i--) { const on = (this.num(i, ON) >> k) & 1; if (on !== was) { left = was < 0 ? 60 : 1; was = on; } else left = min(250, left + 1); this.swing[k][i] = left; } }
  }
  // the picture that fits best. want: FEATURES numbers, already divided by SCALE; at: where he is now, that place gets the benefit of the doubt
  find(set, want, at = -1, stay = 1) {
    const { x, take } = this, { from, to } = this.part[set]; let best = at, least = Infinity;
    if (at >= 0 && at < this.n - 1) { least = this.cost(at, want) * stay; }
    for (const t of this.takes) { if (t.set !== set || t.name.endsWith('_ID')) continue; const end = t.at + t.n - EDGE, like = t.even ? .6 : 1; /* walking straight on he takes the even walk */ let most = least / like; for (let i = t.at; i < end; i += 1) { if ((this.runs[i] && set !== 'guard') || (at >= 0 && abs(i - at) < 6)) continue; const o = i * FEATURES; let c = 0, k = FEATURES - 1; for (; k >= 0; k--) { const d = x[o + k] - want[k]; c += d * d; if (c >= most) break; } if (k < 0) { least = c * like; most = c; best = i; } } } void take; void from; void to;
    this.least = least; return best;
  }
  take_(set, end) { return this.takes.find((t) => t.set === set && t.name.endsWith(end)); }
  // the middle of all turns while he goes ahead
  mean(set) { return (this.means ??= {})[set] ??= (() => { const t = this.take_(set, '_FW'), o = F(HIP); for (let i = t.at; i < t.at + t.n; i += 5) for (let p = 0; p < HIP; p++) o[p] += this.num(i, p); for (let p = 0; p < HIP; p += 4) { const l = 1 / hypot(o[p], o[p + 1], o[p + 2], o[p + 3]); for (let k = 0; k < 4; k++) o[p + k] *= l; } return o; })(); }
  // feet of a man who stands at ease, for one who is set down somewhere. f: a frame of hero_moves.js
  standing(f, set = 'walk') { const t = this.take_(set, '_ID'), a = this.sample(t.at + 30, picture()).foot; f.foot.set(a); }
  // speed of a foot against him, to his left and ahead
  footSpeed(i, f, e) { const k = 4 + f * 2 + e; return this.x[i * FEATURES + k] * SCALE[k]; }
  cost(i, want) { let c = 0; const o = i * FEATURES; for (let k = 0; k < FEATURES; k++) { const d = this.x[o + k] - want[k]; c += d * d; } return c; }
  // picture t (may lie between two): turns q, hip, feet [x, z, y, heading, pitch] twice, go: speed to the left, ahead, turn
  sample(t, out) {
    const i = min(Math.floor(t), this.n - 2), k = t - i, D = this.data, a = i * this.row, b = this.take[i] === this.take[i + 1] ? a + this.row : a, q = out.q;
    for (let p = 0; p < HIP; p += 4) { const d = D[a + p] * D[b + p] + D[a + p + 1] * D[b + p + 1] + D[a + p + 2] * D[b + p + 2] + D[a + p + 3] * D[b + p + 3], s = d < 0 ? -k : k; let l = 0; for (let e = 0; e < 4; e++) { const v = D[a + p + e] * (1 - k) + D[b + p + e] * s; q[p + e] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let e = 0; e < 4; e++) q[p + e] *= l; }
    const mix = (j) => D[a + j] + (D[b + j] - D[a + j]) * k; for (let e = 0; e < 3; e++) { out.hip[e] = mix(HIP + e) / 1e4; out.go[e] = mix(GO + e) / 5000; }
    for (let f = 0; f < 2; f++) { const j = FEET + f * 5, o = f * 5; for (let e = 0; e < 3; e++) out.foot[o + e] = mix(j + e) / 1e4; out.foot[o + 3] = D[a + j + 3] / 9000 + wrap((D[b + j + 3] - D[a + j + 3]) / 9000) * k; out.foot[o + 4] = mix(j + 4) / 9000; }
    out.on = D[a + ON] & 3; return out;
  }
}
export const picture = () => ({ q: F(HIP), hip: F(3), foot: F(10), go: F(3), on: 3 });
