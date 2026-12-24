// The sun on the other man's blade at the moment he makes up his mind (event `now` of fighter.js): a short flash that runs from the guard to the point. It is the one sign of the blow that is not his body, so it stays small.
//   const glint = makeGlint(ctx);  glint.on(kind, fighter, data);  glint.update(dt);  glint.clear()      Decides nothing. Numbers are S (assumed).
import * as THREE from 'three/webgpu';
import { uniform, uv, vec3, smoothstep } from 'three/tsl';
import { sparks } from './sparks.js';
import { SUNLIGHT } from '../lightgrid.js';

const T = 0.16, SIZE = 0.13, BRIGHT = 2.2, FROM = 0.35; // seconds; metres: half the length of its rays; times a white wall in the sun; share of the blade from the fist at which it begins
export function makeGlint(ctx) {
  if (!ctx?.scene) return { on() {}, update() {}, clear() {} };
  const chips = sparks(ctx.scene);
  const k = uniform(0), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), p = uv().mul(2).sub(1).abs(), full = (SUNLIGHT.power / Math.PI) * BRIGHT; m.name = 'glint';
  const star = p.x.mul(-6).exp().mul(p.y.mul(-26).exp()).add(p.y.mul(-6).exp().mul(p.x.mul(-26).exp()).mul(0.7)).add(p.length().mul(-9).exp()).mul(smoothstep(1, 0.6, p.length())); m.colorNode = vec3(...SUNLIGHT.colour).mul(star).mul(k).mul(full);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.name = 'glint'; mesh.renderOrder = 5; mesh.castShadow = false; mesh.frustumCulled = false; mesh.visible = false; ctx.scene.add(mesh); let f = null, t = 9; const E = new THREE.Vector3();
  return {
    strike: chips.strike,
    on(kind, who) { if (kind === 'now') { f = who; t = 0; } else if (f === who && /^(feint|foiled|stagger|beaten)$/.test(kind)) t = 9; },
    update(dt, eye) { chips.update(dt,eye); t += dt; const u = t / T; mesh.visible = !!f && u < 1; if (!mesh.visible) return; const a = f.man, s = FROM + (0.95 - FROM) * u; k.value = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5; mesh.position.set(...[0, 1, 2].map((i) => a.mid[i] + (a.tip[i] - a.mid[i]) * s)); E.set(eye.x, eye.y, eye.z); const near = E.distanceTo(mesh.position); mesh.position.lerp(E, Math.min(0.04 / near, 0.2)); mesh.lookAt(E); mesh.scale.set(SIZE, SIZE, 1); },
    clear() { chips.clear(); ctx.scene.remove(mesh); mesh.geometry.dispose(); m.dispose(); },
  };
}
