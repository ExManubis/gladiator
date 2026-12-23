// Late light for the pictures behind the title and the choice (src/ui/stage.js): warm lit air in depth, a low sun, its rays between masts and awning, and a deeper grading.
// Nothing is baked anew. All of it is one more step in src/post.js, behind a uniform: while `on` is 0 it costs nothing but the question.
// S  all numbers by eye.
import * as THREE from 'three/webgpu';
import { If, Loop, dot, float, int, luminance, mix, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3 } from 'three/tsl';

const v3 = (a) => uniform(new THREE.Vector3(...a)), RAYS = 16, hash = (p, k) => p.add(k).dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract(); // even noise: the ordered one showed as a weave
export const LATE = { // what a shot may set, and its usual value
  thick: 0.026, from: 3, low: 0.55,                       // share of light lost for each metre of air, clear up to, how much of it at 20 m height
  dusk: [0.1, 0.105, 0.13], gold: [1.7, 0.8, 0.29], core: [9, 5.6, 2.6], // colour of the air away from the sun, towards it, and right round it; soft: what is left of the baked daylight, so that shade is deep and the sun draws the edges
  soft: 0.6, ray: 2.6, bloom: 0.09, cool: [0.86, 0.97, 1.14], warm: [1.08, 1, 0.86], deep: 0.34, lens: 0.6, grain: 0.016, colour: 1,
};
export const late = { on: uniform(0), sun: v3([1, 0.3, 0]), at: uniform(new THREE.Vector2(0.5, 0.7)), wide: uniform(16 / 9), tick: uniform(0), ...Object.fromEntries(Object.entries(LATE).map(([k, v]) => [k, Array.isArray(v) ? v3(v) : uniform(v)])) };
export function setLate(o) { // o: numbers of LATE, or null: off
  late.on.value = o ? 1 : 0; if (!o) return; for (const k in LATE) { const v = o[k] ?? LATE[k]; if (Array.isArray(v)) late[k].value.set(...v); else late[k].value = v; }
}
// Where the sun stands in the picture; every frame, after the camera has moved.
const P = new THREE.Vector3(); export function aimLate(camera, dir, time) { late.sun.value.set(...dir).normalize(); P.copy(late.sun.value).multiplyScalar(500).add(camera.position).project(camera); late.at.value.set(P.x * 0.5 + 0.5, 0.5 - P.y * 0.5); late.wide.value = camera.aspect; late.tick.value = time % 64; }

// lit: the light of the picture, changed in place. go: direction of the look, long: metres to the thing seen, at: its place, sky: 1 where there is only sky
export function lateAir(lit, { go, long, at, depth, glare, share }) {
  If(late.on.greaterThan(0.5), () => {
    lit.mulAssign(mix(1, late.soft, share));
    const open = smoothstep(500, 900, long).toVar(), to = dot(go, late.sun).max(0).toVar(), wide = to.pow(5), near = to.pow(26), core = to.pow(420);
    const air = mix(late.dusk, late.gold, wide.mul(0.75).add(near.mul(0.45)).clamp(0, 1.2)).add(late.core.mul(near.mul(0.16).add(core))).toVar();
    const thin = smoothstep(2, 30, at.y).mul(late.low).oneMinus(), lost = long.sub(late.from).max(0).mul(late.thick).mul(thin).negate().exp().oneMinus().toVar();
    const cloud = luminance(lit).div(late.soft).mul(0.5).clamp(0.35, 1.5); // of the noon sky only the drawing of its clouds stays
    lit.assign(mix(mix(lit, air, lost), air.mul(cloud.mul(0.75).add(0.5)).add(late.core.mul(core.mul(1.5))), open));
    // rays: how much sky lies between here and the sun
    const step_ = late.at.sub(screenUV).toVar(), n = hash(screenCoordinate, 0).toVar(), sum = float(0).toVar();
    Loop({ start: int(0), end: int(RAYS), type: 'int', condition: '<' }, ({ i }) => { const t = float(i).add(n.mul(0.6)).div(RAYS).mul(0.92), uv = screenUV.add(step_.mul(t)); sum.addAssign(smoothstep(0.99985, 0.99999, depth.sample(uv.clamp(0.001, 0.999)).r).mul(t.mul(-1.1).exp())); });
    const off = step_.mul(vec2(late.wide, 1)).length(); lit.addAssign(late.gold.mul(sum.div(RAYS)).mul(late.ray).mul(off.mul(-1.5).exp()).mul(smoothstep(0, 30, long).mul(0.72).add(0.28)));
    lit.addAssign(glare.rgb.mul(late.bloom));
  });
}
// g: the finished picture, 0 to 1. Cool shade, warm light, deep blacks, dark corners, grain that moves.
export function lateGrade(g) {
  If(late.on.greaterThan(0.5), () => {
    const l = luminance(g).toVar(), q = screenUV.sub(0.5).mul(vec2(1.05, 1.15)).length().toVar(); g.assign(mix(vec3(l), g, late.colour)); g.mulAssign(mix(late.cool, late.warm, smoothstep(0.08, 0.6, l)));
    g.assign(mix(g, g.mul(g).mul(g.mul(-2).add(3)), late.deep)); g.mulAssign(smoothstep(0.3, 0.95, q).mul(late.lens).oneMinus());
    g.addAssign(hash(screenCoordinate, late.tick.mul(24).floor().mul(3.7)).sub(0.5).mul(late.grain).mul(l.oneMinus().mul(0.7).add(0.3))); g.assign(g.clamp(0, 1));
  });
}
