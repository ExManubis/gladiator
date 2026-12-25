// Eye adaptation. Looks along a few rays each frame, estimates how bright the things in view are, and opens or
// closes the eye like a person's: quickly towards bright places, slowly into the dark, and never all the way.
// Sunlit stone is kept below pure white. In lamplight the eye also gets used to the colour of the flames, but only partly.
import { Ray, Vector3 } from 'three';
import { GRID, SKY, SUNLIGHT, ALBEDO, LAMP_COLOUR } from './lightgrid.js';
import { sunDirection } from './sun.js';
import { locate, ARENA } from './plan.js';
import { ROOF, ropeY } from './roof.js';

const N = 32, KEY = 0.6, STRENGTH = 0.84, MIN = 0.1, MAX = 6.5, LAMP = 3.2; // S  tuned by eye
const WHITE = [0.47, 0.42];      // S  brightest eighth of the view times exposure: sunlit pale stone comes out at about 70 percent of white; the second for an eye on the sand, which must not be a pale sheet behind the men
const GLARE = 1.15;      // S  the same for the very brightest spots, so that a sunlit patch seen from the shade keeps its drawing
const PEAK = 1.25;         // S  the same for the one brightest spot; src/post.js draws in what is above 1
const SHADE = [0.85, 0.5];    // S  on the sand in the open the eye opens more slowly beyond this exposure, so that a wall in the shade stays a wall in the shade
const USED_TO = 0.42;    // S  share of the colour of the lamps that the eye takes away when there is no other light
const lum = (c) => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07, REFLECT = Object.fromEntries(Object.entries(ALBEDO).map(([k, c]) => [k, lum(c)]));
export function makeEye({ camera, bvh, light, awningOn, ground, balance }) {
  const ray = new Ray(), sray = new Ray(), p = new Vector3(), n = new Vector3(), sun = new Vector3(...sunDirection()), seen = new Float32Array(N).fill(Math.log(0.4)), lamps = new Float32Array(N), sorted = new Float32Array(N); let i = 0, lamp = 0;
  // spots over the picture, closer together in the middle
  const spots = [...Array(N).keys()].map((k) => { const r = Math.sqrt((k + 0.5) / N) * 0.95, a = k * 2.39996; return [r * Math.cos(a), r * Math.sin(a) * 0.85]; });
  // whether the cloth stands between a point and the sun, or above the visitor
  const shaded = (q, d) => { if (!awningOn.value) return false; let y = ROOF.ringY, at; for (let k = 0; k < 2; k++) { const t = (y - q.y) / d.y; if (t < 1) return false; at = locate(q.x + d.x * t, q.z + d.z * t).d; y = ropeY(Math.max(0, Math.min(ROOF.to, at))); } return at > ROOF.from && at < ROOF.to; }, UP = new Vector3(0, 1, 0);
  function look([x, y], k) {
    lamps[k] = 0; ray.origin.copy(camera.position); ray.direction.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize(); const leaf = light.gate?.(ray); if (leaf != null) return leaf; /* a shut gate, src/intro/set.js */ const h = bvh.raycastFirst(ray, 2, 0, 300);
    if (!h) return ray.direction.y > 0.05 && shaded(camera.position, ray.direction.y > 0.4 ? ray.direction : UP) ? 0.7 : 0.45 + 1.3 * Math.max(0, ray.direction.dot(sun)) ** 3; // the sky is brighter towards the sun
    n.copy(h.face.normal); if (n.dot(ray.direction) > 0) n.negate(); p.copy(h.point).addScaledVector(n, GRID.off); const inside = Math.abs(p.x) < 102 && Math.abs(p.z) < 86, l = inside ? light.at(p) : { sky: SKY.power / 6, bounce: 0.35, lamp: 0 };
    const day = (l.sky + l.bounce) * Math.PI, fire = l.lamp * LAMP; let e = day + fire; const d = n.dot(sun);
    if (d > 0) { sray.origin.copy(h.point).addScaledVector(n, 0.03); sray.direction.copy(sun); if (!shaded(h.point, sun) && !bvh.raycastFirst(sray, 2, 0, 200)) e += d * SUNLIGHT.power; }
    lamps[k] = fire / Math.max(1e-4, e); return (e * (REFLECT[ground?.names[ground.mat[h.faceIndex]]] ?? 0.42)) / Math.PI;
  }
  return (dt, now) => {
    camera.updateMatrixWorld(); const all = !now || dt > 1; for (let k = 0; k < (all ? N : 2); k++) { seen[i] = Math.log(Math.max(0.0005, look(spots[i], i))); i = (i + 1) % N; }
    let s = 0, f = 0; for (let k = 0; k < N; k++) { s += seen[k]; f += lamps[k]; } sorted.set(seen); sorted.sort(); const bright = Math.exp(sorted[Math.floor(N * 0.875)]);
    let want = Math.min(MAX, Math.max(MIN, Math.min(KEY * (0.5 / Math.exp(s / N)) ** STRENGTH, WHITE[+(camera.position.y < 3)] / bright, GLARE / Math.exp(sorted[N - 2]), PEAK / Math.exp(sorted[N - 1]))));
    const held = light.eye;
    if (held) {
      // Release the passage limits across the last two metres rather
      // than in one frame at the threshold. Keep the sky within range.
      const f = Math.max(0, Math.min(1, (camera.position.x - held[2] + 1) / 2));
      want += (Math.min(held[1], Math.max(held[0], want)) - want) * f*f*(3-2*f);
    } // in the passage of the way in, src/intro/set.js
    if (want > SHADE[0] && camera.position.y < 3) { const open = Math.max(0, Math.min(1, (locate(camera.position.x, camera.position.z).d - ARENA + 1) / 3)) * Math.max(0, 1 - (f / N) * 4); want *= (want / SHADE[0]) ** (-SHADE[1] * open); }
    lamp = all ? f / N : lamp + (f / N - lamp) * (1 - Math.exp(-dt * (.8 + 1.25*(held?.[4] ?? 0))));
    if (balance) { const g = LAMP_COLOUR.map((c) => (c / lum(LAMP_COLOUR)) ** (-USED_TO * lamp)), t = lum(LAMP_COLOUR.map((c, q) => c * g[q])) / lum(LAMP_COLOUR); balance.value.set(g[0] / t, g[1] / t, g[2] / t); }
    // A sliver of daylight briefly outruns the pupil. The raised
    // target then decays before the player reaches the arch.
    const glare = held?.[3] ?? 0;
    if (glare) {
      const room = Math.max(0, PEAK * 1.16 / Math.exp(sorted[N - 1]) - want);
      want = Math.min(MAX, want + Math.min(room, want * .24 * glare));
    }
    if (held?.[5]) want *= 1 - .18 * held[5];
    if (held?.[6]) want *= 1 + held[6]; // out of the dark onto the sand, src/intro/set.js
    const rate = want < now ? 2.6 - 1.3 * glare : 1.1 + .8 * glare;
    return now && !all ? now * Math.exp(Math.log(want / now) * (1 - Math.exp(-dt * rate))) : want;
  };
}
