// The loincloth as cloth. A net of COLS x ROWS points hangs from the lower edge of the belt; it falls, is held by its threads, and lies on thighs, hips and sand. The fine mesh of the kit (tools/hero/kit_body.py)
// hangs in this net: each point of the net is one more bone of its skeleton, so folds and hem keep their shape, and the graphics card has nothing more to do than for any other bone.
import * as THREE from 'three/webgpu';
const COLS = 32, ROWS = 6, N = COLS * ROWS, OPEN = 1.3, SLIP = 0.017, STEP = 1 / 110, DRAG = 7, RUB = 0.16, AIR = 0.0065; // S  points round the hips and down; how far the folds open when it is pulled wide; metres the cloth can slip up under the belt; seconds; loss of speed per second; share of the way of the flesh that the cloth on it goes along; metres between linen and skin
const TH = 24, TS = 14, at = (c, r) => ((c + COLS) % COLS) * ROWS + r, sm = THREE.MathUtils.smoothstep;
const V = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4(), M2 = new THREE.Matrix4();

// Once for each kit: the net in the rest pose, and the mesh tied to it. o: the soft mesh with its attribute sway (above 0: hangs free), names: its bones. from: the net of the near mesh, for the coarse one
export function netOf(o, names, from = null) {
  const g = o.geometry, indices = g.attributes.skinIndex;
  // The packed kit uses byte indices for 94 body bones. Adding 192 cloth
  // bones can wrap the hem back onto the arms, especially in the distant mesh.
  if (indices.array instanceof Uint8Array && names.length + N > 256) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices.array, indices.itemSize));
  }
  const P = g.attributes.position, s = g.attributes.sway, J = g.attributes.skinIndex, S = g.attributes.skinWeight, n = P.count, hip = names.indexOf('pelvis'), joint = (b) => new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(b)].clone().invert()), X = new Float32Array(n * 3), own = [];
  for (let i = 0; i < n; i++) { o.applyBoneTransform(i, V.fromBufferAttribute(P, i)).toArray(X, i * 3); if (s.getX(i) > 0) own.push(i); }
  let net = from; if (!net) {
    let belt = 9; for (let i = 0; i < n; i++) if (s.getX(i) <= 0 && Math.abs(X[i * 3]) < 0.26 && S.getComponent(i, 0) > 0 && X[i * 3 + 1] > joint('pelvis').y - 0.14 && Math.hypot(X[i * 3], X[i * 3 + 2]) > 0.13) { let w = 0; for (let k = 0; k < 4; k++) if (!/thigh|calf/.test(names[J.getComponent(i, k)])) w += S.getComponent(i, k); if (w > 0.97) belt = Math.min(belt, X[i * 3 + 1]); }
    net = { top: belt + 0.004, cz: 0, rest: new Float32Array(N * 3), long: new Float32Array(COLS), pad: new Float32Array(N), at: joint('pelvis') }; { let a = 9, b = -9; for (const i of own) if (Math.abs(X[i * 3 + 1] - net.top) < 0.02) { a = Math.min(a, X[i * 3 + 2]); b = Math.max(b, X[i * 3 + 2]); } net.cz = (a + b) / 2; }
    const col = (i) => { const a = (Math.atan2(X[i * 3], X[i * 3 + 2] - net.cz) / (2 * Math.PI)) * COLS; return a < 0 ? a + COLS : a; }, low = new Float32Array(COLS).fill(0.1); for (const i of own) { const c = Math.floor(col(i)), y = net.top - X[i * 3 + 1]; for (const k of [c, (c + 1) % COLS]) low[k] = Math.max(low[k], y); }
    for (let c = 0; c < COLS; c++) { const a = low[(c + COLS - 1) % COLS], b = low[(c + 1) % COLS]; net.long[c] = Math.max(low[c], a * 0.72 + low[c] * 0.28, b * 0.72 + low[c] * 0.28) * 1.01; }
    const sum = new Float32Array(N), num = new Float32Array(N), least = new Float32Array(N).fill(9); for (const i of own) { const a = col(i), c = Math.round(a) % COLS, r = Math.round(((net.top - X[i * 3 + 1]) / net.long[c]) * (ROWS - 1)); if (r < 0 || r >= ROWS) continue; const q = at(c, r), d = Math.hypot(X[i * 3], X[i * 3 + 2] - net.cz); sum[q] += d; num[q]++; least[q] = Math.min(least[q], d); }
    const R = new Float32Array(N); for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const q = at(c, r); if (num[q]) R[q] = sum[q] / num[q]; else { let a = 0, b = 0; for (let k = 1; k < 5; k++) for (const e of [at(c - k, r), at(c + k, r)]) if (num[e] && b < 2) { a += sum[e] / num[e]; b++; } R[q] = r ? Math.max(b ? a / b : 0, R[at(c, r - 1)]) : a / Math.max(1, b); } }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const q = at(c, r), d = R[q] * 0.5 + (R[at(c - 1, r)] + R[at(c + 1, r)]) * 0.25, a = (c / COLS) * 2 * Math.PI; net.pad[q] = AIR + Math.min(0.011, Math.max(0, d - least[q])) * (least[q] < 9 ? 1 : 0); V.set(Math.sin(a) * d, net.top - (r / (ROWS - 1)) * net.long[c], net.cz + Math.cos(a) * d).toArray(net.rest, q * 3); }
    // the threads: [a, b, least, most]. Between neighbours, crosswise, and to the next but one, which keeps it from crumpling
    const T = [], tie = (a, b, lo, hi) => { const d = Math.hypot(...[0, 1, 2].map((k) => net.rest[a * 3 + k] - net.rest[b * 3 + k])); T.push(a, b, d * lo, d * hi); }; for (let c = 0; c < COLS; c++) for (let r = 1; r < ROWS; r++) { tie(at(c, r), at(c, r - 1), 0.75, r > 1 ? 1.005 : 1.3); tie(at(c, r), at(c + 1, r), 0.7, OPEN); tie(at(c, r), at(c + 1, r - 1), 0.6, 1.22); tie(at(c + 1, r), at(c, r - 1), 0.6, 1.22); if (r > 1) tie(at(c, r), at(c, r - 2), 0.8, r > 2 ? 1.01 : 1.2); if (r > 2) tie(at(c, r), at(c + 2, r), 0.78, OPEN); } const n4 = T.length / 4; net.who = new Int32Array(n4 * 2); net.span = new Float64Array(n4 * 2); for (let i = 0; i < n4; i++) { net.who[i * 2] = T[i * 4] * 3; net.who[i * 2 + 1] = T[i * 4 + 1] * 3; net.span[i * 2] = T[i * 4 + 2] ** 2; net.span[i * 2 + 1] = T[i * 4 + 3] ** 2; } net.free = Float64Array.from({ length: N * 3 }, (_, i) => (Math.floor(i / 3) % ROWS ? 1 : 0));
  }
  const first = names.length, C = own.length; void C; for (const i of own) { const y = net.top - X[i * 3 + 1]; if (y <= 0) { J.setXYZW(i, hip, 0, 0, 0); S.setXYZW(i, 1, 0, 0, 0); continue; } let a = (Math.atan2(X[i * 3], X[i * 3 + 2] - net.cz) / (2 * Math.PI)) * COLS; if (a < 0) a += COLS; const c = Math.floor(a) % COLS, u = a - Math.floor(a), l = net.long[c] * (1 - u) + net.long[(c + 1) % COLS] * u, v = Math.min(ROWS - 1.0001, (y / l) * (ROWS - 1)), r = Math.floor(v), f = v - r; J.setXYZW(i, first + at(c, r), first + at(c + 1, r), first + at(c, r + 1), first + at(c + 1, r + 1)); S.setXYZW(i, (1 - u) * (1 - f), u * (1 - f), (1 - u) * f, u * f); }
  const flat = new THREE.Matrix4().makeTranslation(net.at.x, net.at.y, net.at.z).multiply(o.skeleton.boneInverses[hip]); g.deleteAttribute('sway'); o.userData.net = net; o.userData.hang = Array.from({ length: N }, (_, q) => new THREE.Matrix4().makeTranslation(-net.rest[q * 3], -net.rest[q * 3 + 1], -net.rest[q * 3 + 2]).multiply(flat)); return net;
}

// What the cloth lies on, measured on his skin and on the padding of his legs in the rest pose: how far it reaches from the bone, for steps along the thigh and round it, and the same for the hips
function reachOf(points, zero, axis, long, back) { // zero, axis: the line; long: its length; back: how far before zero the table begins
  const T = new Float32Array(TH * TS), x = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize(), z = x.clone().cross(axis).normalize(); for (const p of points) { V.copy(p).sub(zero); const s = V.dot(axis), a = V.dot(x), b = V.dot(z), k = Math.round(((s + back) / (long + back)) * (TS - 1)); if (k < 0 || k >= TS) continue; const r = Math.hypot(a, b), h = Math.round((Math.atan2(a, b) / (2 * Math.PI) + 1) * TH) % TH; T[k * TH + h] = Math.max(T[k * TH + h], r); }
  for (let turn = 0; turn < 8; turn++) { const old = T.slice(); for (let k = 0; k < TS; k++) for (let h = 0; h < TH; h++) if (!old[k * TH + h]) { let a = 0, n = 0; for (const e of [k * TH + ((h + 1) % TH), k * TH + ((h + TH - 1) % TH), k ? (k - 1) * TH + h : -1, k < TS - 1 ? (k + 1) * TH + h : -1]) if (e >= 0 && old[e]) { a += old[e]; n++; } if (n) T[k * TH + h] = a / n; } }
  // Average over the width of a cloth cell. A single high point on a
  // leather strap must not catch the hem like a hook as the knee bends.
  const raw = T.slice();
  for (let k=0; k<TS; k++) for (let j=0; j<TH; j++) {
    const i=k*TH+j;
    const around=raw[k*TH+(j+1)%TH]+raw[k*TH+(j+TH-1)%TH];
    const along=raw[Math.max(0,k-1)*TH+j]+raw[Math.min(TS-1,k+1)*TH+j];
    T[i]=Math.max(raw[i]-.006, .46*raw[i]+.16*around+.11*along);
  }
  return { T, most: (Math.max(...T) + 0.024) ** 2, zero, axis, x, z, long, back, now: new THREE.Matrix4(), was: new THREE.Matrix4(), E: new Float64Array(12), I: new Float64Array(12) };
}
export class Loincloth {
  // B: his bones, J: their places at rest, skin: his whole skin, soft: the mesh with the net
  constructor(net, root, B, J, bones, skin, soft) {
    Object.assign(this, { net, root, B }); this.p = new Float64Array(N * 3); this.q = new Float64Array(N * 3); this.on = false; this.still = Array.from({ length: N }, () => new THREE.Matrix4()); this.up = new Float64Array(COLS); this.high = new Float64Array(COLS); this.guide = new Float64Array(COLS*3); this.bones = Array.from({ length: N }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); const names = bones.map((b) => b.name), joint = (n) => J[names.indexOf(n)];
    const lot = { l: [], r: [], hip: [] }, take = (g, list, pos) => { const I = g.attributes.skinIndex, S = g.attributes.skinWeight; for (let i = 0; i < I.count; i++) { let l = 0, r = 0, h = 0; for (let k = 0; k < 4; k++) { const b = list[I.getComponent(i, k)] ?? '', w = S.getComponent(i, k); if (/^thigh.*_l$/.test(b)) l += w; else if (/^thigh.*_r$/.test(b)) r += w; else if (/^(pelvis|spine_01)$/.test(b)) h += w; } if (Math.max(l, r, h) < 0.45) continue; lot[l >= r && l >= h ? 'l' : r >= h ? 'r' : 'hip'].push(pos(i).clone()); } };
    const R = skin.attributes.rest; take(skin, names, (i) => W.fromBufferAttribute(R, i)); { const n = soft.o.skeleton.bones.map((b) => b.name), P = soft.o.geometry.attributes.position, was = lot.hip; lot.hip = []; take(soft.o.geometry, n, (i) => soft.o.applyBoneTransform(i, W.fromBufferAttribute(P, i))); lot.hip = was; } // of the kit only what is on the thighs
    this.limbs = ['l', 'r'].map((s) => { const a = joint(`thigh_${s}`).clone(), u = joint(`calf_${s}`).clone().sub(a), long = u.length(); u.divideScalar(long); return Object.assign(reachOf(lot[s], a, u, long * 0.95, 0.03), { b: B[`thigh_${s}`], home: a, leg: 1 }); }); { const y = Math.min(joint('thigh_l').y, net.top); this.limbs.push(Object.assign(reachOf(lot.hip, new THREE.Vector3(0, net.top, net.cz), new THREE.Vector3(0, -1, 0), 0.16, 0.005), { b: B.pelvis, home: joint('pelvis').clone(), leg: 0, y })); }
  }
  follow() { for (const l of this.limbs) { l.was.copy(l.now); l.b.updateWorldMatrix(true, false); l.now.copy(l.b.matrixWorld).multiply(M.makeTranslation(-l.home.x, -l.home.y, -l.home.z)); } }
  start() { // where it hangs when nothing is known of the moment before: turned with hips and thighs, then left to fall
    const { net, p, q, limbs: [l, r, h] } = this; this.on = false; this.rise(); for (const x of this.limbs) x.was.copy(x.now); for (let i = 0; i < N; i++) { V.fromArray(net.rest, i * 3); const y = net.top - V.y, front = sm(V.z, -0.07, 0.05), d = i % ROWS ? sm(y, -0.02, 0.06) * front + 0.6 * sm(y, 0.02, 0.15) * (1 - front) : 0, s = sm(V.x, -0.05, 0.05); W.copy(V).applyMatrix4(h.now).multiplyScalar(1 - d); W.addScaledVector(M1.copy(V).applyMatrix4(l.now), d * s).addScaledVector(M1.copy(V).applyMatrix4(r.now), d * (1 - s)); W.toArray(p, i * 3); W.toArray(q, i * 3); }
    this.on = true; for (let k = 0; k < 70; k++) this.fall(STEP, 1, 22);
  }
  // A thigh that is raised stands before the lower edge of the belt. The cloth goes up with it behind the bronze, and comes out where the thigh does: so far has each column to rise
  rise() {
    const { limbs, net, up, high } = this, H = limbs[2].now.elements; let far = SLIP; for (let k = 0; k < 2; k++) { V.copy(limbs[k].axis).transformDirection(limbs[k].now); far = Math.max(far, SLIP + 0.021 * sm(V.x * H[4] + V.y * H[5] + V.z * H[6], -0.4, 0.05)); } /* a thigh drawn up to the belly: further */ for (let c = 0; c < COLS; c++) { const i = c * ROWS * 3; let y = net.rest[i + 1], h = 0; for (; h < far; h += 0.01, y += 0.01) { let free = true; for (let e = 0; e < 3; e++) V.setComponent(e, H[e] * net.rest[i] + H[4 + e] * y + H[8 + e] * net.rest[i + 2] + H[12 + e]); for (let k = 0; k < 2 && free; k++) { const l = limbs[k], E = l.now.elements, X = V.x - E[12], Y = V.y - E[13], Z = V.z - E[14], a = E[0] * X + E[1] * Y + E[2] * Z - l.zero.x, b = E[4] * X + E[5] * Y + E[6] * Z - l.zero.y, d = E[8] * X + E[9] * Y + E[10] * Z - l.zero.z, s = a * l.axis.x + b * l.axis.y + d * l.axis.z, q = Math.sqrt(Math.max(0, a * a + b * b + d * d - s * s)); if (s > -0.02 && q < 0.13 * (0.7 + 0.3 * sm(s, 0, 0.085))) free = false; } if (free) break; } high[c] = h; }
    for (let c = 0; c < COLS; c++) { const a = high[(c + COLS - 1) % COLS], b = high[(c + 1) % COLS], to = (a + 2*high[c] + b)*.25; up[c] += (to - up[c]) * (this.on ? 0.3 : 1); }
  }
  // A soft bending constraint. In front the fabric runs towards the knee
  // supporting it. Across the groin it spans both thighs. On the back it
  // hangs freely. Follow the axis only, so thigh twist cannot wind it up.
  drape(h) {
    const {p,net,limbs,guide}=this, H=limbs[2].E;
    const spring=1-Math.exp(-615*h*h);
    for(let c=0;c<COLS;c++){
      const i=c*ROWS*3, x=net.rest[i], z=net.rest[i+2]-net.cz;
      const front=sm(z,-.04,.105), side=sm(x,-.074,.074);
      let dx=-H[3],dy=-H[4],dz=-H[5];
      for(let k=0;k<2;k++){
        const {axis,E}=limbs[k];
        const a=E[0]*axis.x+E[3]*axis.y+E[6]*axis.z;
        const b=E[1]*axis.x+E[4]*axis.y+E[7]*axis.z;
        const d=E[2]*axis.x+E[5]*axis.y+E[8]*axis.z;
        const lift=sm(a*H[3]+b*H[4]+d*H[5],-.99,-.12);
        const share=front*(k?1-side:side)*(.33+.52*lift);
        dx+=share*(a+H[3]);dy+=share*(b+H[4]);dz+=share*(d+H[5]);
      }
      const inv=1/Math.max(.5,Math.hypot(dx,dy,dz));
      guide[c*3]=dx*inv;guide[c*3+1]=dy*inv;guide[c*3+2]=dz*inv;
    }
    for(let c=0;c<COLS;c++){
      const i=c*ROWS*3, left=(c+COLS-1)%COLS, right=(c+1)%COLS;
      for(let r=1;r<ROWS;r++){
        const j=i+r*3, t=r/(ROWS-1), len=net.long[c]*t;
        const stiffness=spring*(1.15-.59*t);
        for(let e=0;e<3;e++){
          const dir=.6*guide[c*3+e]+.2*(guide[left*3+e]+guide[right*3+e]);
          const radial=(net.rest[j]-net.rest[i])*H[e]+(net.rest[j+2]-net.rest[i+2])*H[6+e];
          const target=p[i+e]+dir*len+radial;
          p[j+e]+=(target-p[j+e])*stiffness;
        }
      }
    }
  }
  // one short step. t: how far from the last place of the limbs to the new one
  fall(h, t, drag) {
    const { p, q, net, limbs } = this, k = Math.exp(-drag * h), g = 9.81 * h * h, T = net.who, span = net.span, free = net.free; for (const l of limbs) { const a = l.was.elements, b = l.now.elements; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) l.E[c * 3 + r] = a[c * 4 + r] + (b[c * 4 + r] - a[c * 4 + r]) * t; }
    const H = limbs[2].E; for (let c = 0, i = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++, i += 3) { if (!r) { const x = net.rest[i], y = net.rest[i + 1] + this.up[c], z = net.rest[i + 2]; for (let e = 0; e < 3; e++) q[i + e] = p[i + e] = H[e] * x + H[3 + e] * y + H[6 + e] * z + H[9 + e]; continue; } for (let e = 0; e < 3; e++) { const v = (p[i + e] - q[i + e]) * k; q[i + e] = p[i + e]; p[i + e] += v - (e === 1 ? g : 0); }
      // Air pressure on the free hem, before cloth and thigh constraints.
      if (this.wind) p[i] += this.wind * 1.45 * h*h * r/(ROWS-1);
    }
    this.drape(h);
    for (let turn = 0; turn < 3; turn++) { for (let i = 0; i < T.length; i += 2) { const a = T[i], b = T[i + 1], x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d2 = x * x + y * y + z * z, to = d2 > span[i + 1] ? span[i + 1] : d2 < span[i] ? span[i] : 0; if (to === 0) continue; const wa = free[a], wb = free[b], f = (1 - Math.sqrt(to / (d2 + 1e-12))) / (wa + wb || 1), u = f * wa, v = f * wb; p[a] += x * u; p[a + 1] += y * u; p[a + 2] += z * u; p[b] -= x * v; p[b + 1] -= y * v; p[b + 2] -= z * v; } if (turn !== 1) this.lie(turn === 2); }
  }
  lie(rub) { // out of thighs and hips, and off the sand
    const { p, q, net, limbs } = this, floor = this.root.position.y + 0.018; for (let i = 0; i < N * 3; i += 3) { const r = (i / 3) % ROWS; if (!r) continue; const pad = net.pad[i / 3];
      for (const l of limbs) { const E = l.E, X = p[i] - E[9], Y = p[i + 1] - E[10], Z = p[i + 2] - E[11], x = E[0] * X + E[1] * Y + E[2] * Z - l.zero.x, y = E[3] * X + E[4] * Y + E[5] * Z - l.zero.y, z = E[6] * X + E[7] * Y + E[8] * Z - l.zero.z, s = x * l.axis.x + y * l.axis.y + z * l.axis.z; if (s < -l.back || s > l.long) continue; const a = x * l.x.x + y * l.x.y + z * l.x.z, b = x * l.z.x + y * l.z.y + z * l.z.z, d2 = a * a + b * b; if (d2 > l.most) continue;
        const d = Math.sqrt(d2) || 1e-5, h = (Math.atan2(a, b) / (2 * Math.PI) + 1) * TH, v = ((s + l.back) / (l.long + l.back)) * (TS - 1), h0 = Math.floor(h), v0 = Math.min(TS - 2, Math.floor(v)), fh = h - h0, fv = v - v0, A = l.T, i0 = h0 % TH, i1 = (h0 + 1) % TH, R = (A[v0 * TH + i0] * (1 - fh) + A[v0 * TH + i1] * fh) * (1 - fv) + (A[(v0 + 1) * TH + i0] * (1 - fh) + A[(v0 + 1) * TH + i1] * fh) * fv;
        // the flesh just below the belt gives way and is not drawn (hips in the cover list): there the cloth sinks into it, and comes out from under the belt instead of climbing over it
        const need = l.leg ? R * (0.52 + 0.48 * sm(s, 0, 0.105)) + pad + .003 : R + pad; if (d >= need) continue; const f = (need - d) / d, ax = a * f, bx = b * f, dx = l.x.x * ax + l.z.x * bx, dy = l.x.y * ax + l.z.y * bx, dz = l.x.z * ax + l.z.z * bx; p[i] += E[0] * dx + E[3] * dy + E[6] * dz; p[i + 1] += E[1] * dx + E[4] * dy + E[7] * dz; p[i + 2] += E[2] * dx + E[5] * dy + E[8] * dz;
        // A collision displaces both Verlet samples. Cancel the inward
        // normal velocity relative to the moving leg, retaining sliding.
        const nx=(E[0]*dx+E[3]*dy+E[6]*dz)/(need-d);
        const ny=(E[1]*dx+E[4]*dy+E[7]*dz)/(need-d);
        const nz=(E[2]*dx+E[5]*dy+E[8]*dz)/(need-d);
        q[i]+=nx*(need-d); q[i+1]+=ny*(need-d); q[i+2]+=nz*(need-d);
        if (rub) {
          const X=x+l.zero.x,Y=y+l.zero.y,Z=z+l.zero.z,G=l.go;
          const vx=p[i]-q[i]-G[0]-G[3]*X-G[6]*Y-G[9]*Z;
          const vy=p[i+1]-q[i+1]-G[1]-G[4]*X-G[7]*Y-G[10]*Z;
          const vz=p[i+2]-q[i+2]-G[2]-G[5]*X-G[8]*Y-G[11]*Z;
          const vn=Math.min(0,nx*vx+ny*vy+nz*vz)*(1-RUB);
          q[i]+=vx*RUB+nx*vn; q[i+1]+=vy*RUB+ny*vn; q[i+2]+=vz*RUB+nz*vn;
        }
      }
      if (p[i + 1] < floor) { p[i + 1] = floor; if (rub) { q[i] += (p[i] - q[i]) * 0.6; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.6; } } }
  }
  over() { // it lies upside down over the belt though he has no thigh raised: it would never come down by itself
    const { p, net, limbs } = this, H = limbs[2].now.elements; for (let k = 0; k < 2; k++) { V.copy(limbs[k].axis).transformDirection(limbs[k].now); if (V.x * H[4] + V.y * H[5] + V.z * H[6] > -0.6) return false; }
    let n = 0; for (let i = 3; i < N; i += ROWS) { const x = p[i * 3] - H[12], y = p[i * 3 + 1] - H[13], z = p[i * 3 + 2] - H[14]; if (H[4] * x + H[5] * y + H[6] * z > net.top + 0.015) n++; } return n > 1;
  }
  step(dt) {
    this.follow(); let jump = 0; for (const l of this.limbs) { V.copy(l.zero).addScaledVector(l.axis, l.long); W.copy(V).applyMatrix4(l.was); jump = Math.max(jump, W.distanceToSquared(V.applyMatrix4(l.now))); } if (!this.on || jump > (dt > 0 ? Math.max(0.0064, 144 * dt * dt) : 1e-6)) { /* put somewhere else, or a new pose */ for (const l of this.limbs) l.go = new Float64Array(12); this.start(); this.pose(); return; } if (!(dt > 0)) dt = 1e-3; const n = Math.min(8, Math.max(1, Math.round(dt / STEP))), s = Math.min(dt, 0.1) / n;
    for (const l of this.limbs) { const a = l.was.elements, b = l.now.elements; for (let e = 0; e < 3; e++) { l.go[e] = (b[12 + e] - a[12 + e]) / n; for (let c = 0; c < 3; c++) l.go[3 + c * 3 + e] = (b[c * 4 + e] - a[c * 4 + e]) / n; } } if (this.last && this.last !== s) { const k = Math.min(1.5, s / this.last), { p, q } = this; /* after a picture without time the step grows twelvefold, and its trembling with it: that threw the cloth over the belt */ for (let i = 0; i < p.length; i++) q[i] = p[i] - (p[i] - q[i]) * k; } this.last = s; this.rise(); for (let k = 1; k <= n; k++) this.fall(s, k / n, DRAG); if (this.over()) this.start(); this.pose();
  }
  carry() { // seen from far away it is worked out anew only now and then; between, it goes along with the hips
    const h = this.limbs[2]; h.b.updateWorldMatrix(true, false); M.copy(h.b.matrixWorld).multiply(M2.makeTranslation(-h.home.x, -h.home.y, -h.home.z)).multiply(M2.copy(h.now).invert()); this.bones.forEach((b, i) => { b.matrixWorld.multiplyMatrices(M, this.still[i]); });
  }
  pose() { // place and turn of each bone of the net
    const { p, net: { rest } } = this, h = this.limbs[2].now.elements, F = (X, c, r, o) => { const a = at(c - 1, r) * 3, b = at(c + 1, r) * 3, u = at(c, Math.max(0, r - 1)) * 3, v = at(c, Math.min(ROWS - 1, r + 1)) * 3; let dx = X[v] - X[u], dy = X[v + 1] - X[u + 1], dz = X[v + 2] - X[u + 2], l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let tx = X[b] - X[a], ty = X[b + 1] - X[a + 1], tz = X[b + 2] - X[a + 2]; const k = tx * dx + ty * dy + tz * dz; tx -= k * dx; ty -= k * dy; tz -= k * dz; l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; o[0] = tx; o[1] = ty; o[2] = tz; o[3] = dx; o[4] = dy; o[5] = dz; o[6] = ty * dz - tz * dy; o[7] = tz * dx - tx * dz; o[8] = tx * dy - ty * dx; return o; };
    this.F0 ??= Array.from({ length: N }, (_, i) => F(rest, Math.floor(i / ROWS), i % ROWS, new Float64Array(9))); const f = (this.f ??= new Float64Array(9)); for (let i = 0; i < N; i++) { const e = this.bones[i].matrixWorld.elements, r = i % ROWS; if (!r) for (let k = 0; k < 12; k++) e[k] = h[k]; else { const g = this.F0[i]; F(p, Math.floor(i / ROWS), r, f); for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) e[c * 4 + k] = f[k] * g[c] + f[3 + k] * g[3 + c] + f[6 + k] * g[6 + c]; } e[12] = p[i * 3]; e[13] = p[i * 3 + 1]; e[14] = p[i * 3 + 2]; this.still[i].copy(this.bones[i].matrixWorld); }
  }
}
const M1 = new THREE.Vector3();
