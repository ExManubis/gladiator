// Movement for all figures. Key poses are written once and solved for every body with its own limb lengths,
// so hands meet and feet stay on the ground. Axes: x to the figure's left, y up, z forward. Metres and degrees.
export const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'];
for (const s of 'lr') for (const b of ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball']) BONES.push(`${b}_${s}`);
for (const s of 'lr') for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) BONES.push(`${f}_0${i}_${s}`);
BONES.push('hang_l'); // things that hang straight down from the left hand
const ID = Object.fromEntries(BONES.map((b, i) => [b, i])), N = BONES.length, RAD = Math.PI / 180;
export const PARENT = BONES.map((b) => { const m = b.match(/^(.*?)(?:_0(\d))?(_[lr])?$/), s = m[3] ?? ''; if (b === 'pelvis') return -1; if (b === 'hang_l') return 9; const fixed = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' }; if (fixed[b]) return ID[fixed[b]]; const limb = { clavicle: 'spine_03', upperarm: 'clavicle', lowerarm: 'upperarm', hand: 'lowerarm', thigh: 'pelvis', calf: 'thigh', foot: 'calf', ball: 'foot' }; if (limb[m[1]]) return ID[limb[m[1]] + (m[1] === 'clavicle' || m[1] === 'thigh' ? '' : s)]; return +m[2] === 1 ? ID['hand' + s] : ID[`${m[1]}_0${m[2] - 1}${s}`]; });

// ---- small matrix kit (row major 3x3)
const mul = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r; };
const app = (a, v) => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
const tr = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rot = (k, a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD), t = 1 - c, [x, y, z] = k; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
const euler = ([x, y, z]) => mul(rot([0, 1, 0], y), mul(rot([1, 0, 0], x), rot([0, 0, 1], z))), I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const basis = (d, n) => { const a = norm(d), c = norm(sub(n, a.map((v) => v * dot(n, a)))), b = cross(c, a); return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]; }; // columns: along, across, normal
const align = (d0, n0, d1, n1) => mul(basis(d1, n1), tr(basis(d0, n0)));

export class Rig {
  constructor(joints) {
    joints = [...joints]; joints[52] ??= joints[9]; this.J = joints; const J = (n) => joints[ID[n]]; this.arm = {}; this.leg = {};
    for (const s of ['l', 'r']) {
      const a = J(`upperarm_${s}`), b = J(`lowerarm_${s}`), c = J(`hand_${s}`); this.arm[s] = { a, b, c, u: len(sub(b, a)), l: len(sub(c, b)), n: cross(sub(b, a), sub(c, b)), f: sub(J(`middle_01_${s}`), c), across: sub(J(`pinky_01_${s}`), J(`index_01_${s}`)) };
      this.arm[s].palm = cross(this.arm[s].f, this.arm[s].across).map((v) => v * (s === 'l' ? 1 : -1)); if (dot(this.arm[s].palm, [s === 'l' ? -1 : 1, -1, 0]) < 0) this.arm[s].palm = this.arm[s].palm.map((v) => -v);
      const h = J(`thigh_${s}`), k = J(`calf_${s}`), f = J(`foot_${s}`); this.leg[s] = { a: h, b: k, c: f, u: len(sub(k, h)), l: len(sub(f, k)), n: [1, 0, 0], ball: J(`ball_${s}`) };
    }
    this.reach = this.arm.l.u + this.arm.l.l; this.legs = this.leg.l.u + this.leg.l.l; this.hip = joints[0][1]; this.chest = J('spine_03'); this.ankle = this.leg.l.c[1];
    this.k = this.legs / 0.84; // size against the body the keys were written for
  }
  // p: see BASE below. out: Float32Array, 12 numbers a bone (3 rows of rotation and shift).
  solve(p, out, o = 0) {
    const J = this.J, R = new Array(N), P = new Array(N), set = (i, r) => { const q = PARENT[i]; R[i] = r; P[i] = q < 0 ? p.pos : add(P[q], app(R[q], sub(J[i], J[q]))); }, k = this.k;
    p = { ...p }; p.pos = [p.root[0] * k, p.sit > 0 ? this.hip * (1 + p.root[1]) * (1 - p.sit) + (p.seat + this.seatUp) * p.sit : this.hip * (1 + p.root[1]), p.root[2] * k];
    set(0, euler(p.pelvis)); const sp = euler(p.spine.map((v) => v / 3)); for (const i of [1, 2, 3]) set(i, mul(R[i - 1], sp));
    const nk = p.neck.map((v) => v * 0.4), hd = p.neck.map((v) => v * 0.6); set(4, mul(R[3], euler(nk))); set(5, mul(R[4], euler(hd)));
    for (const s of ['l', 'r']) {
      const m = s === 'l' ? 1 : -1, A = this.arm[s], h = p[`hand_${s}`], i = ID[`clavicle_${s}`], C = R[3], up = Math.max(0, h[1]) * 26 + (p.shrug ?? 0); set(i, mul(R[3], euler([0, -m * Math.max(0, h[2] - 0.35) * 22, m * up]))); const ui = ID[`upperarm_${s}`]; P[ui] = add(P[i], app(R[i], sub(J[ui], J[i])));
      // hand target: from the shoulder, in the frame of the chest, as a share of the arm's length; x is outwards
      const world = p[`world_${s}`], L = this.reach; let t = world ? add([world[0] * m * k, world[1] * k, world[2] * k], p.anchor === 'hip' ? [P[0][0], P[0][1], P[0][2]] : [0, 0, 0]) : add(P[ui], app(C, [h[0] * m * L, h[1] * L, h[2] * L])); const pole = app(C, [p[`elbow_${s}`][0] * m, p[`elbow_${s}`][1], p[`elbow_${s}`][2]]), [e, w, n] = bend(P[ui], t, A.u, A.l, pole, 1);
      const nn = n, Ru = align(sub(A.b, A.a), A.n, sub(e, P[ui]), nn); set(ui, Ru); let Rl = align(sub(A.c, A.b), A.n, sub(w, e), nn);
      const fd = norm(sub(w, e)), pf = p[`fingers_${s}`], pn = app(C, [p[`palm_${s}`][0] * m, p[`palm_${s}`][1], p[`palm_${s}`][2]]), fv = pf ? norm(add(fd, app(C, [pf[0] * m, pf[1], pf[2]]), 3)) : fd, Rh = align(A.f, A.palm, fv, Math.abs(dot(norm(pn), fv)) > 0.97 ? app(Rl, A.palm) : pn);
      // share the turn of the hand with the forearm
      const q = app(Rl, A.palm), z = app(Rh, A.palm), qa = norm(sub(q, fd.map((v) => v * dot(q, fd)))), za = norm(sub(z, fd.map((v) => v * dot(z, fd)))), ang = Math.atan2(dot(cross(qa, za), fd), dot(qa, za)) / RAD; Rl = mul(rot(fd, ang * 0.55), Rl); set(ID[`lowerarm_${s}`], Rl); set(ID[`hand_${s}`], Rh);
      const c = p[`grip_${s}`], ax = norm(A.across).map((v) => v * (s === 'l' ? 1 : -1)), sgn = dot(cross(ax, norm(A.f)), norm(A.palm)) > 0 ? 1 : -1; ['index', 'middle', 'ring', 'pinky'].forEach((f, j) => { for (const b of [1, 2, 3]) { const q = ID[`${f}_0${b}_${s}`]; set(q, mul(b === 1 ? mul(R[PARENT[q]], rot(norm(A.palm), sgn * (j - 1.2) * -7)) : R[PARENT[q]], rot(ax, sgn * (c * [62, 88, 50][b - 1] + 6 + j * 2)))); } });
      const ta = norm(A.f); for (const b of [1, 2, 3]) { const q = ID[`thumb_0${b}_${s}`]; set(q, mul(R[PARENT[q]], mul(rot(ta, sgn * m * -c * [24, 6, 0][b - 1]), rot(ax, sgn * c * [6, 26, 34][b - 1])))); }
      // legs
      const G = this.leg[s], ti = ID[`thigh_${s}`]; P[ti] = add(P[0], app(R[0], sub(J[ti], J[0]))); const f = p[`foot_${s}`], ft = [f[0] * m * k, this.ankle + f[1] * k, f[2] * k]; const yaw = p[`turn_${s}`] * m, pit = p[`tip_${s}`], Rf = mul(rot([0, 1, 0], yaw), rot([1, 0, 0], pit));
      if (pit > 0) { const back = sub(app(Rf, sub(G.ball, G.c)), app(rot([0, 1, 0], yaw), sub(G.ball, G.c))); ft[1] -= back[1]; ft[2] -= back[2]; } // rise on the ball of the foot
      const kp = [Math.sin((yaw + (p[`knee_${s}`] ?? 0) * m) * RAD), 0.15, Math.cos((yaw + (p[`knee_${s}`] ?? 0) * m) * RAD)], [kn, an, kk] = bend(P[ti], ft, G.u, G.l, kp, -1); const kn0 = cross(sub(G.b, G.a), [0, 0, 1]), side = cross(sub(an, P[ti]), kp);
      set(ti, align(sub(G.b, G.a), kn0, sub(kn, P[ti]), side)); set(ID[`calf_${s}`], align(sub(G.c, G.b), kn0, sub(an, kn), side)); set(ID[`foot_${s}`], Rf); set(ID[`ball_${s}`], pit > 0 ? rot([0, 1, 0], yaw) : Rf);
    }
    set(52, rot([0, 1, 0], p.pelvis[1] * 0.5));
    for (let i = 0; i < N; i++) { const r = R[i], j = J[i], t = P[i]; for (let a = 0; a < 3; a++) { out[o++] = r[a * 3]; out[o++] = r[a * 3 + 1]; out[o++] = r[a * 3 + 2]; out[o++] = t[a] - (r[a * 3] * j[0] + r[a * 3 + 1] * j[1] + r[a * 3 + 2] * j[2]); } }
    this.R = R; this.P = P;
  }
}
function bend(a, t, u, l, pole) { // two bones: joint, end, plane normal
  let d = sub(t, a), D = len(d); const max = (u + l) * 0.998, min = Math.abs(u - l) + 0.03; const c = Math.min(max, Math.max(min, D)); d = norm(d); const x = (u * u - l * l + c * c) / (2 * c), h = Math.sqrt(Math.max(1e-6, u * u - x * x)); let q = sub(pole, d.map((v) => v * dot(pole, d))); q = norm(q); const e = add(add(a, d, x), q, h), w = add(a, d, c); return [e, w, cross(sub(e, a), sub(w, e))];
}

// ---- key poses. Every value not named in a key keeps the value of the clip's base.
const BASE = { root: [0, 0, 0], sit: 0, seat: 0.44, pelvis: [0, 0, 0], spine: [2, 0, 0], neck: [0, 0, 0],
  hand_l: [0.14, -0.93, 0.18], hand_r: [0.14, -0.93, 0.18], elbow_l: [0.5, 0, -1], elbow_r: [0.5, 0, -1], palm_l: [-1, 0, 0.1], palm_r: [-1, 0, 0.1], fingers_l: null, fingers_r: null, grip_l: 0.22, grip_r: 0.22,
  foot_l: [0.11, 0, 0], foot_r: [0.11, 0, 0], turn_l: 9, turn_r: 9, tip_l: 0, tip_r: 0, knee_l: 0, knee_r: 0 };
const SIT = { ...BASE, sit: 1, pelvis: [-9, 0, 0], spine: [12, 0, 0], neck: [-2, 0, 0], foot_l: [0.15, 0, 0.42], foot_r: [0.15, 0, 0.42], turn_l: 12, turn_r: 12, hand_l: [0.0, -0.66, 0.57], hand_r: [0.03, -0.66, 0.56], elbow_l: [0.9, -0.2, -0.5], elbow_r: [0.9, -0.2, -0.5], palm_l: [-0.2, -1, 0], palm_r: [-0.2, -1, 0], grip_l: 0.3, grip_r: 0.3 };
const TOGA = { hand_l: [-0.07, -0.56, 0.54], palm_l: [-0.9, -0.3, 0], grip_l: 0.55 }, TOGA_UP = { ...TOGA, hand_l: [0.09, -0.55, 0.52] }; // the left arm carries the folds
const GUARD = { ...BASE, root: [0, -0.10, 0], pelvis: [4, -32, 0], spine: [10, 14, 0], neck: [-6, 18, 0], foot_l: [0.13, 0, 0.30], foot_r: [0.19, 0, -0.28], turn_l: 4, turn_r: 48, tip_r: 12, hand_l: [-0.02, -0.22, 0.66], hand_r: [0.26, -0.50, 0.30], elbow_l: [0.8, -0.6, -0.2], elbow_r: [0.8, -0.2, -0.9], palm_l: [-1, -0.2, 0], palm_r: [-1, 0, 0], grip_l: 1, grip_r: 1, fingers_r: [-0.1, -0.35, 0.9] };
const POLE = { hand_l: [-0.05, -0.30, 0.70], hand_r: [0.10, -0.62, 0.05], palm_l: [-0.3, 1, 0], palm_r: [-0.4, -1, 0], fingers_r: null }; // trident in both hands
const s = Math.sin, c = Math.cos, T2 = Math.PI * 2, bump = (t, a, b) => { const x = (t - a) / (b - a); return x <= 0 || x >= 1 ? 0 : s(x * Math.PI) ** 2; };

// The full step is measured between contacts of the same leg. The
// supported part of the arc is linear, so a scaled body can travel at
// the exact opposite speed. Match the fractional clip to the baked rows.
const WALK = { stance: .61, half: .33, len: 1.125 };
function walk(t, p, L) {
  const w = (t / L) % 1, angle = w * T2, { stance, half } = WALK;
  // Sink as the legs split, then carry the pelvis over the loaded leg.
  // Arms follow the ribs with a lag. The neck steadies the gaze.
  const shift = s(angle - .21), split = c(2 * angle - .51);
  const twist = c(angle - .31), arm = c(angle - .49);
  p.root = [.032 * shift, -.044 - .028 * split, 0];
  p.pelvis = [3 + .8 * split, -7.5 * twist, 2.7 * shift];
  p.spine = [3 - 1.6 * split, 13 * twist, -4.5 * shift];
  p.neck = [-3 + .7 * split, -5 * twist, 1.2 * shift];
  for (const [k, o, sign] of [['l', 0, 1], ['r', .5, -1]]) {
    const q = (w + o) % 1;
    let x = .075, z, y = 0, tip;
    if (q < stance) {
      const u = q / stance;
      z = half - 2 * half * u;
      tip = u < .16 ? -14 * (1 - u / .16) ** 2 : u > .63 ? 37 * ((u - .63) / .37) ** 1.55 : 0;
      // The ankle is higher when the heel reaches the ground.
      y = Math.max(0, -tip * .00085);
    } else {
      const u = (q - stance) / (1 - stance), arc = s(u * Math.PI);
      // The foot trails briefly past toe-off and reaches ahead just
      // before contact, already travelling back as the heel settles.
      z = -half + 2 * half * (u * u * (3 - 2 * u) - (1 - stance) / stance * u * (1 - u) * (1 - 2 * u));
      x += .017 * arc;
      y = .095 * arc ** 1.2 * (1 - .52 * u) + .0119 * u ** 3;
      tip = 37 * (1 - u) ** 2 - 14 * u ** 3;
    }
    p[`foot_${k}`] = [x, y, z];
    p[`tip_${k}`] = tip;
    const reach = -sign * arm;
    p[`hand_${k}`] = [.135 - .025 * reach, -.923 + .106 * reach ** 2 + .03 * reach, .14 + .335 * reach];
    p[`grip_${k}`] = .28 + .07 * reach;
  }
}

// name: { len seconds, loop, keys: [[time, changes]], live: (t, p) => extra movement }
export const CLIPS = {
  sit_idle: { group: 'seat', base: SIT, len: 9, loop: true, keys: [[0, {}], [2.2, { neck: [0, 16, 2], spine: [13, 4, 1] }], [4.0, { neck: [1, 14, 1], spine: [14, 3, 2] }], [5.4, { neck: [-3, -20, -2], spine: [11, -5, -1] }], [7.6, { neck: [2, -4, 0], spine: [15, 0, 0], hand_r: [-0.02, -0.63, 0.59] }]] },
  sit_talk: { group: 'seat', base: { ...SIT, neck: [0, 38, 3], spine: [12, 12, 2] }, len: 7, loop: true, keys: [[0, {}], [0.8, { hand_r: [0.02, -0.30, 0.62], palm_r: [-0.3, 0.8, 0.2], neck: [4, 42, 3] }], [1.5, { hand_r: [0.12, -0.24, 0.66], palm_r: [-0.2, 1, 0.2], neck: [-2, 40, 5], grip_r: 0.1 }], [2.2, { hand_r: [0.0, -0.32, 0.60], palm_r: [-0.4, 0.7, 0.2], neck: [5, 40, 2] }], [3.0, { hand_r: [0.10, -0.22, 0.64], palm_r: [-0.2, 1, 0.3], neck: [0, 34, 0] }], [4.2, { neck: [2, 6, 0], spine: [13, 3, 0] }], [5.8, { neck: [1, 22, 2], spine: [12, 8, 1] }]], live: (t, p) => { p.mouth = t < 3.4 ? 0.55 * Math.abs(s(t * 7.1) * s(t * 4.3 + 0.6)) : 0; } },
  sit_lean: { group: 'seat', base: { ...SIT, pelvis: [6, 0, 0], spine: [34, 0, 0], neck: [-26, 0, 0], hand_l: [-0.05, -0.62, 0.42], hand_r: [-0.05, -0.62, 0.42], elbow_l: [1, 0, -0.2], elbow_r: [1, 0, -0.2] }, len: 6, loop: true, keys: [[0, {}], [1.6, { neck: [-28, 12, 3], spine: [36, 3, 0] }], [3.2, { neck: [-24, 5, 0], spine: [33, 2, -1] }], [4.6, { neck: [-27, -12, -2], spine: [35, -3, 0] }]] },
  sit_clap: { group: 'seat', toga: { base: { hand_r: [-0.44, -0.50, 0.55], palm_r: [-0.9, -0.2, 0], fingers_r: [-0.1, 0.35, 0.9], grip_r: 0.05 }, live: (t, p) => { const o = (0.5 - 0.5 * c(t * T2 * 3)) ** 0.7; p.hand_r[0] += 0.26 * o; p.hand_r[1] += 0.07 * o; } }, base: { ...SIT, spine: [8, 0, 0], hand_l: [-0.31, -0.20, 0.52], hand_r: [-0.31, -0.18, 0.52], palm_l: [-1, 0, 0.1], palm_r: [-1, 0, 0.1], fingers_l: [-0.1, 0.9, 0.5], fingers_r: [-0.1, 0.7, 0.6], grip_l: 0.02, grip_r: 0.04 }, len: 3, loop: true, keys: [[0, {}], [1.5, { neck: [-4, 6, 0], spine: [9, 2, 0] }]], live: (t, p) => { const o = (0.5 - 0.5 * c(t * T2 * 3)) ** 0.7; p.hand_l[0] += 0.20 * o; p.hand_r[0] += 0.24 * o; p.hand_r[1] += 0.05 * o; p.hand_l[1] -= 0.03 * o; } },
  sit_cheer: { group: 'seat', base: { ...SIT, spine: [2, 0, 0], neck: [-10, 0, 0], hand_l: [0.30, 0.62, 0.40], hand_r: [0.28, 0.66, 0.40], elbow_l: [1, -0.4, 0.1], elbow_r: [1, -0.4, 0.1], palm_l: [-0.5, 0, 1], palm_r: [-0.5, 0, 1], grip_l: 0.5, grip_r: 0.7 }, len: 4, loop: true, keys: [[0, {}], [1, { neck: [-14, 8, 0] }], [2, { spine: [5, 4, 2], neck: [-10, 0, 3] }], [3, { neck: [-13, -8, 0], spine: [3, -4, -1] }]], live: (t, p) => { p.mouth = 0.6 + 0.35 * s(t * T2 * 0.75); const o = s(t * T2 * 1.5); p.hand_r[1] += 0.13 * o; p.hand_r[2] += 0.10 * s(t * T2 * 1.5 + 1); p.hand_l[1] += 0.09 * s(t * T2 * 1.5 + 2.2); p.spine[0] += 2 * o; } },
  sit_fist: { group: 'seat', base: { ...SIT, spine: [10, 14, 0], neck: [-6, -10, 0], hand_r: [0.20, 0.42, 0.50], elbow_r: [1, -0.6, 0], palm_r: [-0.6, 0, 1], grip_r: 1 }, len: 2, loop: true, keys: [[0, {}], [1, { spine: [14, 18, 0], neck: [-8, -14, 0] }]], live: (t, p) => { p.mouth = 0.5 + 0.4 * s(t * T2); const o = s(t * T2); p.hand_r[1] += 0.16 * o; p.hand_r[2] += 0.13 * c(t * T2); } },
  sit_wave: { group: 'seat', base: { ...SIT, spine: [6, 6, -3], neck: [-6, -6, 0], hand_r: [0.18, 0.78, 0.30], elbow_r: [1, -0.4, 0], palm_r: [-0.2, 0, 1], grip_r: 0.9 }, len: 3, loop: true, keys: [[0, {}], [1.5, { neck: [-8, 8, 0] }]], live: (t, p) => { p.mouth = 0.25; const o = s(t * T2 * 4 / 3); p.hand_r[0] += 0.24 * o; p.hand_r[1] -= 0.06 * o * o; p.fingers_r = [0.7 * s(t * T2 * 4 / 3 - 0.9), 1, 0.1]; p.spine[2] += 2 * o; } },
  stand_up: { group: 'seat', base: SIT, len: 1.5, loop: false, keys: [[0, {}], [0.45, { spine: [34, 0, 0], pelvis: [14, 0, 0], neck: [-22, 0, 0], foot_l: [0.13, 0, 0.30], foot_r: [0.13, 0, 0.30], hand_l: [0.04, -0.72, 0.5], hand_r: [0.04, -0.72, 0.5] }], [1.05, { sit: 0.12, root: [0, 0, 0.16], spine: [14, 0, 0], pelvis: [6, 0, 0], foot_l: [0.12, 0, 0.26], foot_r: [0.12, 0, 0.26], hand_l: BASE.hand_l, hand_r: BASE.hand_r, palm_l: BASE.palm_l, palm_r: BASE.palm_r }], [1.5, { sit: 0, root: [0, 0, 0.26], spine: BASE.spine, pelvis: BASE.pelvis, neck: BASE.neck, foot_l: [0.11, 0, 0.26], foot_r: [0.11, 0, 0.26], hand_l: BASE.hand_l, hand_r: BASE.hand_r, elbow_l: BASE.elbow_l, elbow_r: BASE.elbow_r, palm_l: BASE.palm_l, palm_r: BASE.palm_r }]] },
  up_cheer: { group: 'seat', base: { ...BASE, root: [0, 0, 0.26], foot_l: [0.14, 0, 0.28], foot_r: [0.14, 0, 0.24], spine: [-2, 0, 0], neck: [-8, 0, 0], hand_l: [0.26, 0.70, 0.32], hand_r: [0.24, 0.74, 0.34], elbow_l: [1, -0.4, 0.1], elbow_r: [1, -0.4, 0.1], palm_l: [-0.4, 0, 1], palm_r: [-0.4, 0, 1], grip_l: 0.4, grip_r: 0.8 }, len: 4, loop: true, keys: [[0, {}], [1.3, { neck: [-10, 10, 0], spine: [1, 6, 2] }], [2.7, { neck: [-9, -10, 0], spine: [-1, -5, -2] }]], live: (t, p) => { p.mouth = 0.65 + 0.35 * s(t * T2 * 0.75 + 1); const o = s(t * T2 * 1.5); p.hand_r[1] += 0.12 * o; p.hand_l[1] += 0.10 * s(t * T2 * 1.5 + 0.8); p.root[1] += 0.008 * s(t * T2 * 1.5 - 0.5) - 0.012; } },
  up_clap: { group: 'seat', toga: { base: { hand_r: [-0.44, -0.50, 0.55], palm_r: [-0.9, -0.2, 0], fingers_r: [-0.1, 0.35, 0.9], grip_r: 0.05 }, live: (t, p) => { const o = (0.5 - 0.5 * c(t * T2 * 3)) ** 0.7; p.hand_r[0] += 0.26 * o; p.hand_r[1] += 0.07 * o; } }, base: { ...BASE, root: [0, 0, 0.26], foot_l: [0.13, 0, 0.28], foot_r: [0.13, 0, 0.24], hand_l: [-0.31, -0.14, 0.52], hand_r: [-0.31, -0.12, 0.52], elbow_l: [0.9, -0.4, -0.4], elbow_r: [0.9, -0.4, -0.4], palm_l: [-1, 0, 0.1], palm_r: [-1, 0, 0.1], fingers_l: [-0.1, 0.9, 0.5], fingers_r: [-0.1, 0.7, 0.6], grip_l: 0.02, grip_r: 0.04 }, len: 3, loop: true, keys: [[0, {}], [1.5, { neck: [-4, 8, 0], spine: [4, 2, 0] }]], live: (t, p) => { const o = (0.5 - 0.5 * c(t * T2 * 3)) ** 0.7; p.hand_l[0] += 0.20 * o; p.hand_r[0] += 0.24 * o; p.hand_r[1] += 0.05 * o; } },
  sit_down: { group: 'seat', reverse: 'stand_up' },
  // Follow a near miss. A sharp intake of breath, hand rises to the
  // breastbone, then sit over the knees to see what the other man does.
  // Non-looping so the first frame coincides with the arriving reaction.
  sit_recoil: { group: 'seat', base: SIT, len: 2.2, loop: false,
    keys: [
      [0, { spine: [18,0,0], neck: [-6,0,0] }],
      [.28, { pelvis: [-12,0,0], spine: [0,-5,2], neck: [16,3,0], hand_r: [.04,-.30,.64], elbow_r:[1,-.2,-.6], grip_r:.08 }],
      [.51, { pelvis: [-13,0,0], spine: [3,-7,3], neck:[14,8,-2], hand_r: [-.14,-.12,.39], palm_r:[-.25,0,-1], fingers_r:[-.4,.86,0], grip_r:.18 }],
      [.78, { spine: [5,-6,2], neck: [12,7,-1], hand_r: [-.12,-.16,.41], palm_r:[-.25,0,-1], fingers_r:[-.4,.86,0] }],
      [1.32, { pelvis: [2,0,0], spine: [23,1,-1], neck: [-16,-3,1], hand_r: [.02,-.48,.61], palm_r:[-.7,-.2,.3] }],
      [1.70, { pelvis: [4,0,0], spine: [31,0,0], neck: [-22,-4,0], hand_r: [-.02,-.59,.48], hand_l: [-.03,-.60,.44] }],
      [2.2, { spine: [22,0,0], neck: [-6,0,0] }],
    ],
    live(t,p) { p.mouth = .84*bump(t,.06,1.15); },
  },
  // waiting, in three more lengths, so that a row never moves in step
  sit_idle2: { group: 'seat', base: { ...SIT, hand_l: [0.0, -0.62, 0.60], hand_r: [0.03, -0.62, 0.59], pelvis: [-9, 0, 2], root: [0.02, 0, 0] }, len: 13, loop: true, keys: [[0, {}], [1.7, { neck: [3, -9, 1], spine: [13, -2, 0] }], [4.4, { neck: [4, -12, 2], spine: [14, -3, 1] }], [5.0, { neck: [-1, 22, 2], spine: [12, 5, 1] }], [7.3, { neck: [-2, 25, 1], spine: [12, 6, 1] }], [8.6, { root: [-0.02, 0.01, 0.01], pelvis: [-6, 0, -3], spine: [17, 0, 2], neck: [-4, 3, 0], foot_r: [0.17, 0, 0.405], hand_r: [0.0, -0.59, 0.60] }], [11.2, { root: [-0.02, 0, 0], pelvis: [-8, 0, -3], spine: [15, -3, 2], neck: [0, -5, -2], foot_r: [0.17, 0, 0.405] }]] },
  sit_idle3: { group: 'seat', base: { ...SIT, spine: [20, 0, 0], neck: [-9, 0, 0], foot_l: [0.17, 0, 0.44], foot_r: [0.14, 0, 0.40], hand_l: [0.02, -0.56, 0.58], hand_r: [0.02, -0.56, 0.58] }, len: 11, loop: true, keys: [[0, {}], [2.4, { neck: [-10, 9, 0], spine: [21, 2, 0] }], [3.1, { neck: [2, 6, 3], spine: [22, 2, 0] }], [4.6, { neck: [3, 4, 2], spine: [21, 1, 0] }], [5.3, { neck: [-11, -16, -1], spine: [18, -5, -1] }], [8.4, { neck: [-9, -11, 0], spine: [17, -4, -2], root: [0.015, 0, 0], pelvis: [-9, 0, 2] }]] },
  sit_look: { group: 'seat', base: { ...SIT, spine: [14, 0, 0], neck: [-3, 0, 0], hand_l: [0.0, -0.62, 0.59], hand_r: [0.03, -0.62, 0.58] }, len: 17, loop: true, keys: [[0, { neck: [-2, -18, 0], spine: [14, -5, 0] }], [3.5, { neck: [-2, -8, 0], spine: [15, -3, 0] }], [6.1, { neck: [-3, 7, 0], spine: [15, 2, 0] }], [6.8, { neck: [-6, 12, 1], spine: [19, 4, 0], hand_r: [0.0, -0.58, 0.60] }], [9.5, { neck: [-5, 19, 1], spine: [18, 5, 1] }], [11.0, { neck: [-1, 34, 4], spine: [12, 10, 2] }], [12.4, { neck: [-1, 32, 3], spine: [12, 10, 2] }], [14.2, { neck: [0, -2, 0], spine: [12, 0, 0] }]] },
  stand_idle: { group: 'both', base: BASE, len: 8, loop: true, keys: [[0, { root: [0.035, -0.006, 0], pelvis: [0, 4, 3], spine: [2, -3, -4], knee_r: 6 }], [2.6, { root: [0.03, -0.006, 0.004], pelvis: [0, 3, 3], spine: [3, 2, -4], neck: [2, 14, 1] }], [4.2, { root: [-0.03, -0.006, 0], pelvis: [0, -4, -3], spine: [2, 3, 4], neck: [0, 5, 0] }], [6.4, { root: [-0.035, -0.006, 0.004], pelvis: [0, -4, -3], spine: [3, 1, 4], neck: [1, -16, -1] }]] },
  stand_idle2: { group: 'both', base: BASE, len: 11, loop: true, keys: [[0, { root: [-0.03, -0.006, 0], pelvis: [0, -5, -3], spine: [3, 4, 4], neck: [0, 8, 0], knee_l: 7 }], [3.1, { root: [-0.034, -0.006, 0.004], pelvis: [0, -5, -3], spine: [2, 6, 4], neck: [1, 20, 2], knee_l: 7 }], [4.0, { root: [-0.03, -0.006, 0], pelvis: [0, -4, -3], spine: [4, 0, 3], neck: [6, -4, 0], knee_l: 5 }], [6.6, { root: [0.03, -0.006, 0.004], pelvis: [1, 5, 3], spine: [2, -4, -4], neck: [-1, -13, -1] }], [9.0, { root: [0.034, -0.006, 0], pelvis: [0, 5, 3], spine: [3, -2, -4], neck: [0, -6, 0] }]] },
  walk: { group: 'both', base: { ...BASE, turn_l: 5, turn_r: 5 }, len: WALK.len, loop: true,
    speed: 2 * WALK.half / (WALK.stance * WALK.len), keys: [[0, {}]], live: walk },
  point: { group: 'both', base: BASE, len: 4, loop: true, keys: [[0, {}], [0.9, { hand_r: [0.12, -0.04, 0.97], palm_r: [-0.6, -0.8, 0], spine: [4, 10, 0], neck: [0, -8, 0], grip_r: 0.5 }], [2.6, { hand_r: [0.16, 0.0, 0.96], palm_r: [-0.6, -0.8, 0], spine: [4, 9, 0], neck: [0, -8, 0], grip_r: 0.5 }]] },
  blow: { group: 'both', base: { ...BASE, spine: [-2, 0, 0], neck: [-6, 0, 0], hand_l: [-0.24, 0.10, 0.62], hand_r: [-0.22, 0.02, 0.40], elbow_l: [1, -0.4, 0], elbow_r: [1, -0.5, 0], palm_l: [-0.8, 0.5, -0.3], palm_r: [-0.8, 0.5, -0.3], grip_l: 0.8, grip_r: 0.8 }, len: 5, loop: true, keys: [[0, {}], [0.8, { spine: [-6, 0, 0] }], [3.6, { spine: [3, 0, 0], neck: [-9, 0, 0] }]] },
  guard: { group: 'fight', base: GUARD, len: 2.4, loop: true, keys: [[0, {}], [0.6, { root: [0.01, -0.12, 0.02], hand_r: [0.25, -0.47, 0.34] }], [1.2, { root: [0.0, -0.10, -0.01], hand_l: [-0.02, -0.19, 0.66] }], [1.8, { root: [-0.01, -0.125, 0.015], hand_r: [0.27, -0.52, 0.31] }]] },
  advance: { group: 'fight', base: GUARD, len: 1.2, loop: true, speed: 0.42, keys: [[0, {}]], live: (t, p, L) => { const w = t / L, S = 0.5, st = (q) => q * q * (3 - 2 * q); const a = Math.min(1, w / 0.42), b = Math.max(0, Math.min(1, (w - 0.5) / 0.42)); p.foot_l = [0.13, 0.06 * s(a * Math.PI), 0.30 + S * st(a) - S * w]; p.foot_r = [0.19, 0.045 * s(b * Math.PI), -0.28 + S * st(b) - S * w]; p.tip_l = -10 * s(a * Math.PI); p.tip_r = 12 + 16 * s(b * Math.PI); p.root[1] -= 0.02 * s(w * T2 * 2); p.root[2] = 0.03 * s(w * T2); } },
  circle: { group: 'fight', base: GUARD, len: 1.2, loop: true, side: 0.4, keys: [[0, {}]], live: (t, p, L) => { const w = t / L, S = 0.48, st = (q) => q * q * (3 - 2 * q), a = Math.min(1, w / 0.42), b = Math.max(0, Math.min(1, (w - 0.5) / 0.42)); p.foot_l = [0.13 + S * st(a) - S * w, 0.05 * s(a * Math.PI), 0.30]; p.foot_r = [0.19 - S * st(b) + S * w, 0.05 * s(b * Math.PI), -0.28]; p.root[0] = 0.03 * s(w * T2); p.root[1] -= 0.015 * s(w * T2 * 2); } },
  strike: { group: 'fight', base: GUARD, len: 1.3, loop: false, next: 'guard', keys: [[0, {}], [0.28, { root: [0, -0.13, -0.05], spine: [8, -14, 0], hand_r: [0.36, -0.30, -0.05], neck: [-6, 34, 0] }], [0.52, { root: [0, -0.17, 0.20], pelvis: [8, -4, 0], spine: [16, 30, 0], neck: [-10, -8, 0], hand_r: [-0.02, -0.12, 0.99], hand_l: [0.10, -0.26, 0.46], foot_l: [0.13, 0, 0.52], fingers_r: [0, -0.5, 1], elbow_r: [0.7, -0.8, 0], tip_r: 28 }], [0.66, { root: [0, -0.17, 0.20], pelvis: [8, -4, 0], spine: [16, 30, 0], neck: [-10, -8, 0], hand_r: [-0.02, -0.14, 0.97], hand_l: [0.10, -0.26, 0.46], foot_l: [0.13, 0, 0.52], fingers_r: [0, -0.5, 1], elbow_r: [0.7, -0.8, 0], tip_r: 28 }], [1.3, {}]] },
  cut: { group: 'fight', base: GUARD, len: 1.4, loop: false, next: 'guard', keys: [[0, {}], [0.34, { spine: [2, -16, -4], hand_r: [0.42, 0.46, 0.02], palm_r: [-0.4, 0, 1], elbow_r: [1, 0, -0.4], fingers_r: [0.2, 1, -0.3] }], [0.60, { root: [0, -0.16, 0.14], spine: [24, 32, 4], neck: [-14, -10, 0], hand_r: [-0.30, -0.34, 0.80], palm_r: [-0.6, -0.8, 0], fingers_r: [-0.6, -0.4, 0.8], foot_l: [0.13, 0, 0.46], tip_r: 26 }], [0.78, { root: [0, -0.16, 0.14], spine: [26, 36, 4], neck: [-14, -10, 0], hand_r: [-0.40, -0.50, 0.62], palm_r: [-0.6, -0.8, 0], fingers_r: [-0.8, -0.6, 0.4], foot_l: [0.13, 0, 0.46], tip_r: 26 }], [1.4, {}]] },
  block: { group: 'fight', base: GUARD, len: 1.1, loop: false, next: 'guard', keys: [[0, {}], [0.20, { root: [0, -0.17, -0.06], spine: [16, 8, 0], neck: [2, 18, 0], hand_l: [-0.08, 0.08, 0.62], hand_r: [0.24, -0.52, 0.10] }], [0.36, { root: [0, -0.19, -0.12], spine: [10, 4, 0], neck: [4, 18, 0], hand_l: [-0.06, 0.05, 0.50], hand_r: [0.24, -0.52, 0.10] }], [1.1, {}]] },
  stagger: { group: 'fight', base: GUARD, len: 1.6, loop: false, next: 'guard', keys: [[0, {}], [0.22, { root: [0.04, -0.10, -0.22], spine: [-14, -14, 6], neck: [-14, 0, 8], hand_l: [0.42, -0.30, 0.30], hand_r: [0.52, -0.30, 0.06], foot_r: [0.22, 0, -0.52], tip_l: -18 }], [0.62, { root: [0.02, -0.20, -0.30], spine: [22, 4, -4], neck: [8, 6, 0], hand_l: [0.24, -0.50, 0.34], hand_r: [0.36, -0.55, 0.16], foot_l: [0.15, 0, 0.02], foot_r: [0.22, 0, -0.56] }], [1.1, { root: [0, -0.14, -0.16], foot_l: [0.13, 0.03, 0.18], foot_r: [0.2, 0, -0.42] }], [1.6, {}]] },
  fall: { group: 'fight', base: GUARD, len: 1.9, loop: false, next: 'appeal', keys: [[0, {}], [0.3, { root: [0, -0.16, -0.16], spine: [-10, -12, 8], neck: [-10, 0, 6], hand_l: [0.36, -0.36, 0.36], hand_r: [0.44, -0.36, 0.1] }], [0.95, { root: [0, -0.48, -0.10], pelvis: [2, -20, 0], spine: [30, 6, -4], neck: [6, 0, 0], foot_l: [0.14, 0, 0.26], foot_r: [0.16, 0.02, -0.40], tip_r: 62, knee_r: -30, hand_l: [0.12, -0.70, 0.45], hand_r: [0.40, -0.75, 0.2] }], [1.9, { root: [0, -0.505, -0.06], pelvis: [0, -14, 0], spine: [22, 4, 0], neck: [4, 0, 0], foot_l: [0.14, 0, 0.30], foot_r: [0.16, 0.02, -0.38], tip_r: 66, knee_r: -30, hand_l: [0.10, -0.72, 0.40], hand_r: [0.30, -0.80, 0.30], grip_r: 0.5 }]] },
  appeal: { group: 'fight', base: { ...GUARD, root: [0, -0.505, -0.06], pelvis: [0, -14, 0], spine: [12, 8, 0], neck: [-16, 6, 0], foot_l: [0.14, 0, 0.30], foot_r: [0.16, 0.02, -0.38], tip_r: 66, knee_r: -30, hand_l: [-0.05, 0.50, 0.70], palm_l: [-0.4, 0, 1], fingers_l: [0, 1, 0.1], elbow_l: [1, -0.6, 0], grip_l: 0.55, finger: 'l', hand_r: [0.22, -0.84, 0.32], grip_r: 0.9 }, len: 4, loop: true, keys: [[0, {}], [1.4, { spine: [15, 6, 0], neck: [-18, 12, 0] }], [2.8, { spine: [13, 9, 0], neck: [-15, -6, 2] }]], live: (t, p) => { p.root[1] += 0.004 * s(t * T2 * 0.75); p.spine[0] += 1.6 * s(t * T2 * 0.75); } },
  victory: { group: 'fight', base: { ...BASE, spine: [-4, 0, 0], neck: [-12, 0, 0], foot_l: [0.16, 0, 0.06], foot_r: [0.17, 0, -0.06], turn_l: 16, turn_r: 20, hand_r: [0.20, 0.88, 0.22], elbow_r: [1, -0.4, 0], palm_r: [-1, 0, 0], fingers_r: [-0.2, 0.7, 0.8], hand_l: [0.24, -0.62, 0.36], palm_l: [-1, 0, 0], grip_l: 1, grip_r: 1 }, len: 4, loop: true, keys: [[0, {}], [1.3, { spine: [-5, 14, 0], neck: [-12, 18, 0], root: [0.02, 0, 0] }], [2.7, { spine: [-3, -14, 0], neck: [-12, -18, 0], root: [-0.02, 0, 0] }]], live: (t, p) => { p.hand_r[1] += 0.05 * s(t * T2 * 0.75); } },
  signal: { group: 'both', base: { ...BASE, foot_l: [0.14, 0, 0.12], foot_r: [0.15, 0, -0.10], hand_r: [0.10, -0.12, 0.92], palm_r: [-1, -0.2, 0], fingers_r: [0, -0.6, 1], grip_r: 1, spine: [8, 8, 0], neck: [-6, -6, 0] }, len: 3.2, loop: true, keys: [[0, {}], [1.6, { spine: [10, 4, 0], hand_r: [0.06, -0.18, 0.90], neck: [-7, 4, 0] }]] },
};
export const FPS = 16, NAMES = Object.keys(CLIPS);

const isV = Array.isArray, lerp = (a, b, k) => (isV(a) && isV(b) ? a.map((v, i) => v + (b[i] - v) * k) : isV(a) || isV(b) ? (k < 0.5 ? a : b) : typeof a === 'number' && typeof b === 'number' ? a + (b - a) * k : a);
function at(clip, t, over) { // pose values at time t
  const { base, keys, len: L, loop, live } = clip, full = { ...base, ...over }, q = (i) => ({ ...full, ...(i < 0 ? {} : keys[i][1]), ...keep }), keep = over ?? {}; let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
  const j = i + 1 < keys.length ? i + 1 : loop ? 0 : i, t0 = keys[i][0], t1 = j === 0 && loop ? L : keys[j][0], x = t1 > t0 ? Math.min(1, (t - t0) / (t1 - t0)) : 0, k = x * x * (3 - 2 * x), a = q(i), b = q(j), p = {}; for (const n in a) p[n] = lerp(a[n] ?? (isV(b[n]) ? [0, 0, 0] : b[n]), b[n] ?? (isV(a[n]) ? [0, 0, 0] : a[n]), k);
  if (live) { live(t, p, L); if (over) for (const n in over) p[n] = isV(over[n]) ? [...over[n]] : over[n]; } const br = s(t / L * T2 * Math.max(1, Math.round(L / 3.6))); p.spine = [p.spine[0] - 0.8 * br, p.spine[1], p.spine[2]]; p.shrug = 0.9 * br; return p;
}
// All clips a body needs, as rows of a picture: 3 texels a bone, and one more with the share of sitting.
export function bakeClips(joints, { groups = ['seat', 'both'], toga = false, cloak = false, shield = false, pole = false, wide = false, seatUp = 0.10, seat = 0.44 } = {}) {
  const rig = new Rig(joints); rig.seatUp = seatUp; const list = NAMES.filter((n) => groups.includes(CLIPS[n].group)), W = N * 3 + 1, info = {}; let rows = 0;
  for (const n of list) { const d = CLIPS[n].reverse ? CLIPS[CLIPS[n].reverse] : CLIPS[n], f = Math.max(2, Math.round(d.len * FPS)); info[n] = { start: rows, frames: d.loop ? f : f + 1, loop: !!d.loop, len: d.len, speed: d.speed ?? 0, side: d.side ?? 0, next: CLIPS[n].next }; rows += (d.loop ? f : f + 1) + 1; }
  if (info.walk) info.walk.speed *= rig.k;
  const data = new Float32Array(W * rows * 4);
  for (const n of list) {
    const rev = CLIPS[n].reverse, d0 = rev ? CLIPS[rev] : CLIPS[n], d = toga && d0.toga ? { ...d0, live: d0.toga.live, base: { ...d0.base, ...d0.toga.base } } : d0, { start, frames } = info[n], over = toga || (cloak && /cheer/.test(n)) || (shield && /^(stand_idle|walk|point)$/.test(n)) ? (/^sit|stand_up/.test(n) ? TOGA : TOGA_UP) : pole && CLIPS[n].group === 'fight' && !/victory|appeal|fall|strike|stagger/.test(n) ? POLE : null;
    for (let i = 0; i <= frames; i++) { const w = d.loop ? i % frames : Math.min(i, frames - 1), t = ((rev ? frames - 1 - w : w) / (d.loop ? frames : frames - 1)) * d.len, p = at(d, t, over); p.seat = seat; if (toga && /^sit_/.test(n) && !d0.toga) p.hand_r = [p.hand_r[0], Math.max(p.hand_r[1], -0.585), p.hand_r[2]]; // on the cloth, not in it
      if (toga && !wide && n === 'walk') p.hand_r = [p.hand_r[0] + 0.13, p.hand_r[1], p.hand_r[2] + 0.05];
      if (wide && !d0.toga) p.hand_r = /^sit_(idle|look|lean)|^sit_talk/.test(n) && p.hand_r[1] < -0.45 ? [p.hand_r[0] + 0.05, Math.max(p.hand_r[1], -0.52), p.hand_r[2] + 0.03] : p.hand_r[1] < -0.75 ? [p.hand_r[0] + 0.12, p.hand_r[1] + 0.03, p.hand_r[2] + 0.04] : p.hand_r; // wide skirts under the arm
      const o = (start + i) * W * 4; rig.solve(p, data, o); if (p.finger) straighten(rig, data, o, p.finger); data[o + N * 12] = p.sit; data[o + N * 12 + 1] = p.mouth ?? 0; }
  }
  return { data, width: W, height: rows, info, rig };
}
function straighten(rig, out, o, side) { // one raised finger: the index follows the hand
  const h = ID[`hand_${side}`], J = rig.J; let P = rig.P[h], R = rig.R[h]; for (const b of [1, 2, 3]) { const i = ID[`index_0${b}_${side}`], j = J[i], q = add(P, app(R, sub(j, J[h]))); let k = o + i * 12; for (let a = 0; a < 3; a++) { out[k++] = R[a * 3]; out[k++] = R[a * 3 + 1]; out[k++] = R[a * 3 + 2]; out[k++] = q[a] - (R[a * 3] * j[0] + R[a * 3 + 1] * j[1] + R[a * 3 + 2] * j[2]); } }
}
