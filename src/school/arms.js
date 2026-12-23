// What the men carry and wear in the yard of the school: weapons of wood in place of iron, and a trainer who does not look like the referee of the games.
//   const restore = arms(ctx, fighters, trainer)   fighters: Fighters or their men; trainer: his man, or null. restore() gives everything back, also when it is called twice
// The weapon of a hero is a piece of its own (hold.weapon of src/hero.js). It is hidden, and a thicker copy of wood hangs in the same place, so it moves with his fist, and the iron with its marks stays as it was.
// Evidence: wooden swords for practice R (Vegetius 1.11, Suetonius, Caligula 32: rudes); points with a button on them R (Livy 26.51: praepilata, for thrown weapons); a wooden trident, shapes, colours and the trainer's brown tunic S.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, mx_noise_float, smoothstep, vec3 } from 'three/tsl';
import { own } from '../fight/marks.js';

const FAT = { sword: 0.0042, trident: 0.0035, spear: 0.003 }, HAND = 0.07, TIP = 0.013; // S  metres: how much is added on each side of the blade; where it begins, from the middle of the fist; radius of the leather button on a prong
let stock = null; function materials(ctx) {
  if (stock) return stock; const made = (rough, colour) => { const m = new THREE.MeshStandardNodeMaterial({ roughness: rough }); m.colorNode = colour; ctx.addSoftLight(m, colour); return m; };
  const p = attribute('grain', 'vec3'), fibre = mx_noise_float(p.mul(vec3(210, 210, 7))).mul(0.5).add(mx_noise_float(p.mul(vec3(520, 520, 16))).mul(0.3)), ring = mx_noise_float(p.mul(vec3(60, 60, 2.2))).mul(0.4), dent = smoothstep(0.34, 0.55, mx_noise_float(p.mul(vec3(70, 70, 34)).add(5))).mul(smoothstep(0.12, 0.3, p.z)); // z runs along the weapon. dent: fresh wood where it has struck the post
  const grip = smoothstep(0.075, 0.05, p.z.abs()), wood = mix(vec3(0.31, 0.205, 0.115), vec3(0.42, 0.3, 0.18), dent.mul(0.8)).mul(fibre.add(ring).mul(0.42).add(1)).mul(mix(float(1), float(0.55), grip)); // dark where hands have held it
  return (stock = { wood: made(0.72, wood), leather: made(0.8, vec3(0.085, 0.045, 0.024)) });
}
// the same piece, thicker beyond the hand, with the place of each point in the frame of the hand
function thicker(mesh, M, fat) {
  const g = new THREE.BufferGeometry(), S = mesh.geometry, P = S.attributes.position, N = S.attributes.normal, n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), grain = new Float32Array(n * 3), v = new THREE.Vector3(), sum = new Map(), key = new Array(n);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); const k = (key[i] = `${Math.round(v.x * 1e4)} ${Math.round(v.y * 1e4)} ${Math.round(v.z * 1e4)}`), s = sum.get(k) ?? sum.set(k, new THREE.Vector3()).get(k); v.fromBufferAttribute(N, i); s.add(v); } for (const s of sum.values()) s.normalize(); // one direction for all points in one place, or the edges would burst
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); v.toArray(grain, i * 3); const w = fat * THREE.MathUtils.smoothstep(v.z, HAND, HAND + 0.04), s = sum.get(key[i]); pos[i * 3] = P.getX(i) + s.x * w; pos[i * 3 + 1] = P.getY(i) + s.y * w; pos[i * 3 + 2] = P.getZ(i) + s.z * w; nor[i * 3] = N.getX(i); nor[i * 3 + 1] = N.getY(i); nor[i * 3 + 2] = N.getZ(i); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('grain', new THREE.BufferAttribute(grain, 3)); g.setIndex(S.index); return g;
}
const kept = new WeakMap(); // hero -> { iron: the hidden pieces, wood: [[parent, mesh]] }, made once
function wooden(ctx, hero) {
  if (kept.has(hero)) return kept.get(hero); const h = hero.hold?.weapon; if (!h) return null; const mats = materials(ctx), iron = [], wood = [], name = h.o.name.replace(/_q$/, ''), ends = [], v = new THREE.Vector3(); h.o.traverse((m) => { if (m.isMesh) iron.push(m); });
  for (const m of iron) { const up = new THREE.Matrix4(); for (let p = m; p && p !== h.o; p = p.parent) { p.updateMatrix(); up.premultiply(p.matrix); } const near = hero.b?.pairs?.find((x) => x.m === m)?.near.g ?? m.geometry, M = h.local.clone().multiply(up), g = thicker({ geometry: near }, M, FAT[name] ?? 0.003), w = new THREE.Mesh(g, mats.wood); w.name = 'wooden weapon'; w.position.copy(m.position); w.quaternion.copy(m.quaternion); w.scale.copy(m.scale); w.castShadow = m.castShadow; w.receiveShadow = m.receiveShadow; w.layers.mask = m.layers.mask; w.frustumCulled = false; wood.push([m.parent, w]); if (name === 'trident') { const G = g.attributes.grain; for (let i = 0; i < G.count; i++) ends.push([G.getX(i), G.getY(i), G.getZ(i)]); } }
  if (ends.length) { const most = ends.reduce((a, e) => Math.max(a, e[2]), 0), tips = []; for (const e of ends.filter((q) => q[2] > most - 0.03).sort((a, b) => b[2] - a[2])) if (!tips.some((t) => Math.hypot(t[0] - e[0], t[1] - e[1]) < 0.03)) tips.push(e); // one button on each prong
    const back = h.local.clone().invert(); for (const t of tips) { const b = new THREE.Mesh(new THREE.SphereGeometry(TIP, 14, 10), mats.leather); b.name = 'button'; b.position.copy(v.set(t[0], t[1], t[2] - 0.004).applyMatrix4(back)); b.castShadow = true; b.frustumCulled = false; wood.push([h.o, b]); } }
  const r = { iron, wood }; kept.set(hero, r); return r;
}
// his tunic: brown undyed wool without the stripes. The stripes are where red is far above green
const DYE = vec3(0.2, 0.125, 0.07), brown = (was) => { const g = was.g, stripe = smoothstep(1.5, 2.2, was.r.div(g.max(0.01))); return DYE.mul(mix(g.div(0.6).clamp(0.35, 1.25), float(0.95), stripe)); }, dyed = new Map();

export function arms(ctx, fighters, trainer = null) {
  const undo = [], heroOf = (x) => ctx.arena?.actors?.find((a) => a.hero !== false && a.man === (x?.man ?? x));
  for (const f of fighters) { const hero = heroOf(f), K = hero?.hold && wooden(ctx, hero); if (!K) continue; for (const m of K.iron) m.visible = false; for (const [p, w] of K.wood) p.add(w); undo.push(() => { for (const m of K.iron) m.visible = true; for (const [p, w] of K.wood) p.remove(w); }); }
  const T = trainer && heroOf(trainer); T?.b?.root.traverse((m) => { const src = m.material; if (!m.isMesh || src?.userData?.kit !== 'worn') return; let k = dyed.get(src); if (!k) { k = own(src, [[src.colorNode, brown]]); k.name = 'trainer tunic'; dyed.set(src, k); } m.material = k; undo.push(() => { if (m.material === k) m.material = src; }); });
  ctx.redrawShadows?.(); return () => { while (undo.length) undo.pop()(); };
}
