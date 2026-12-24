// People in the square and the streets: walkers on closed paths, sellers behind the stalls, buyers, small groups that talk.
// Dress after docs/PEOPLE.md (R); who stands where is a guess (S). Mostly tunics and dark cloaks: the toga was for formal days.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, positionLocal, positionWorld, smoothstep, uv, vec3 } from 'three/tsl';
import { PART } from '../spec.js';
import { loadPeople } from '../people.js';
import { height, random, outside, PAVED, ROADS, META, ringPoint, inPad } from './plan.js';
import { HOUSES } from './plots.js';
import { BLOCKS } from './monuments.js';

const MOST = 150, NEAR = 17, SHADE_FROM = 19, SHADE_TO = 170;   // S  people; metres: finer figures, painted shadows
const OUTFITS = ['poor3', 'poor4', 'poor1', 'woman2', 'citizen1'], LABEL = ['poor', 'poor', 'poor', 'woman', 'citizen'];
const CLOTH = [['#d8c7a4', '#b98d5c', '#9b5a42', '#cfc4ae', '#7f8a86', '#a98f6a', '#8a5a3a'], ['#c9b48c', '#a5765a', '#ddd2bd', '#8f8b6a', '#b7683f', '#7a6a5a'], ['#c2ac8c', '#8c7a68', '#a08468', '#d0c0a4'], ['#d9b98a', '#b4604a', '#8aa09a', '#e2d6bf', '#c79a4e', '#9a7c94'], ['#ffffff', '#f6efe2']];

export async function addPassers(ctx, look, places, posts) {
  const lib = await (ctx.people ??= loadPeople(ctx)), rnd = random(77), folk = [];
  const solid = [...BLOCKS.filter((q) => q.solid && Math.hypot(q.x, q.z) < 420).map((q) => ({ x: q.x, z: q.z, hw: q.hw, hl: q.hl, rot: q.rot })), ...HOUSES.filter((h) => h.kind < 2).map((h) => ({ x: h.x, z: h.z, hw: h.w / 2, hl: h.d / 2, rot: h.rot })), ...places.map(([k, x, z, rot]) => ({ x, z, rot, hw: k === 'bench' ? 0.9 : k === 'stall' ? 1.35 : 1.1, hl: k === 'cart' ? 2.4 : 0.7 }))];
  const near = new Map(), key = (x, z) => Math.floor(x / 30) * 1000 + Math.floor(z / 30); for (const q of solid) { const r = Math.hypot(q.hw, q.hl); for (let i = Math.floor((q.x - r - 1) / 30); i <= Math.floor((q.x + r + 1) / 30); i++) for (let j = Math.floor((q.z - r - 1) / 30); j <= Math.floor((q.z + r + 1) / 30); j++) { const k = i * 1000 + j; near.has(k) ? near.get(k).push(q) : near.set(k, [q]); } }
  const clear = (x, z, gap = 0.45) => { for (const q of near.get(key(x, z)) ?? []) if (inPad(q, x, z) < gap) return false; for (const p of posts) if (Math.abs(p[0] - x) < 0.8 && Math.abs(p[1] - z) < 0.8 && Math.hypot(p[0] - x, p[1] - z) < gap + 0.25) return false; return outside(x, z) > 2.2; };
  const ground = (x, z) => (outside(x, z) < PAVED ? 0 : height(x, z)), dress = (o) => { const c = CLOTH[o]; return { outfit: o, cloth: c[Math.floor(rnd() * c.length)], skin: (o === 0 ? 1.45 : 1.05) + rnd() * 0.45, hair: 0.6 + rnd() * 0.7, scale: 0.94 + rnd() * 0.1, phase: rnd() * 40 }; }, someone = () => { const r = rnd(); return dress(r < 0.34 ? 0 : r < 0.58 ? 1 : r < 0.74 ? 2 : r < 0.95 ? 3 : 4); };
  const stand = (x, z, yaw, clip = 'stand_idle', o = someone(), y = ground(x, z)) => { if (folk.length < MOST) folk.push({ ...o, x, y, z, yaw, clip, still: true, speed: 0.85 + rnd() * 0.3 }); };
  const facing = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

  // sellers and buyers at the stalls, people on the benches
  for (const [kind, x, z, rot] of places) { const c = Math.cos(rot), s = Math.sin(rot), at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
    if (kind === 'stall') { const p = at((rnd() - 0.5) * 1.2, -0.66); stand(...p, -rot, rnd() < 0.3 ? 'point' : 'stand_idle', dress(rnd() < 0.4 ? 3 : rnd() < 0.5 ? 0 : 1)); for (let i = rnd() < 0.4 ? 2 : rnd() < 0.7 ? 1 : 0; i > 0; i--) { const q = at((i - 1.4) * 1.1 + rnd() * 0.3, 1.45 + rnd() * 0.35); if (clear(...q, 0.3)) stand(...q, facing(...q, ...p) + (rnd() - 0.5) * 0.4, rnd() < 0.2 ? 'point' : 'stand_idle'); } }
    if (kind === 'bench') { for (const u of rnd() < 0.5 ? [-0.42, 0.4] : [0.1]) { const p = at(u, -0.14), o = someone(); stand(...p, -rot + (rnd() - 0.5) * 0.2, 'sit_talk', o, ground(...p) + 0.06); } }
    if (kind === 'cart') { const p = at(1.75, 0.4 + rnd()); if (clear(...p, 0.2)) stand(...p, facing(...p, x, z) + 0.6, 'stand_idle', dress(0)); } }
  // groups that stand and talk: on the pavement, on the road, by the fountain
  const group = (x, z, n) => { const a0 = rnd() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.28 + (rnd() - 0.5) * 0.5, r = 0.55 + rnd() * 0.18, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (clear(X, Z, 0.3)) stand(X, Z, facing(X, Z, x, z) + (rnd() - 0.5) * 0.35, i === 0 && rnd() < 0.35 ? 'point' : 'stand_idle'); } };
  for (const [deg, d, n] of [[-168, 9, 3], [-150, 14, 2], [-118, 11, 3], [-86, 15, 2], [-52, 8, 2], [-28, 13, 3], [16, 12, 2], [48, 15, 3], [80, 9, 2], [112, 13, 3], [140, 8, 2], [165, 14, 2], [58, PAVED + 5, 2], [-66, PAVED + 4.5, 3], [100, PAVED + 5, 2]]) group(...ringPoint((deg * Math.PI) / 180, d), n);
  for (const a of [0.3, 0.75, 1.9, 2.5, 4.4, 5.3]) { const x = META[0] + 9.3 * Math.cos(a), z = META[1] + 9.3 * Math.sin(a); if (clear(x, z, 0.2)) stand(x, z, facing(x, z, META[0], META[1]) + (rnd() - 0.5) * 0.9, 'stand_idle', dress(rnd() < 0.6 ? 3 : 0)); }

  // closed paths, rounded and cut into half metres
  const paths = [], make = (pts) => { const P = [], n = pts.length; for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]), L = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5)); for (let j = 0; j < L; j++) { const t = j / L, f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t), x = f(0), z = f(1); if (!clear(x, z)) return null; P.push([x, ground(x, z), z]); } } const at = [0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; at.push(at[i] + Math.hypot(b[0] - a[0], b[2] - a[2])); } const p = { P, at, length: at[P.length] }; paths.push(p); return p; };
  const gaps = posts.map((p, i) => { const q = posts[(i + 1) % posts.length]; return Math.atan2(p[1] + q[1], p[0] + q[0]); }), gap = (phi) => gaps.reduce((b, g) => (Math.abs(Math.sin((g - phi) / 2)) < Math.abs(Math.sin((b - phi) / 2)) ? g : b)), R = Math.PI / 180;
  // from the road through the posts, along the wall and out again further on
  const visit = (a, b, inner, lane) => { const g = gap(a * R), h = gap(b * R), pts = []; for (const d of [3.4, 1.4, -0.6, -2.6]) pts.push(ringPoint(g, PAVED + d)); const N = Math.max(2, Math.round(Math.abs(b - a) / 6)); for (let i = 1; i < N; i++) pts.push(ringPoint(g + ((h - g) * i) / N, inner + 1.5 * Math.sin(i * 1.7))); for (const d of [-2.6, -0.6, 1.4, 3.4]) pts.push(ringPoint(h, PAVED + d)); for (let i = 1; i < N; i++) pts.push(ringPoint(h + ((g - h) * i) / N, PAVED + lane)); return make(pts); };
  const lanes = []; for (const [a, b, i, l] of [[-170, -120, 9, 4.6], [-128, -88, 12, 5], [-80, -36, 7, 4.2], [-44, -4, 12, 5.2], [6, 50, 9, 4.4], [44, 92, 13, 5], [96, 140, 7, 4.6], [128, 172, 11, 4.2], [-104, -60, 5.5, 3.8], [60, 118, 10, 3.9]]) { const p = visit(a, b, i, l); if (p) lanes.push(p); }
  // up a street and back on the other side
  for (const [n, far] of [['Sacra Via', 210], ['Via Triumphalis', 200], ['Via Labicana', 170], ['Via Caelimontana', 170], ['Clivus Scauri', 130], ['Carinae', 130], ['Clivus Oppius', 90]]) { const r = ROADS.find((q) => q.n === n), side = (e) => { const o = []; let left = far; for (let i = 0; i + 1 < r.p.length && left > 0; i++) { const [a, b] = [r.p[i], r.p[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), l = Math.min(L, left), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = Math.min(r.w / 2 - 1, 2.6) * e; for (let s = i ? 7 : 1; s < l - 6; s += 13) o.push([a[0] + u[0] * s - u[1] * w * (0.7 + 0.3 * Math.sin(s)), a[1] + u[1] * s + u[0] * w * (0.7 + 0.3 * Math.sin(s))]); left -= L; } return o; }; const p = make([...side(1), ...side(-1).reverse()]); if (p) lanes.push(p, p); }
  while (folk.length < MOST && lanes.length) { const p = lanes[Math.floor(rnd() * lanes.length)], n = rnd() < 0.3 ? 2 : 1, s = rnd() * p.length, pace = 0.86 + rnd() * 0.26; for (let i = 0; i < n; i++) folk.push({ ...someone(), path: p, s: (s + i * 0.25) % p.length, aside: n > 1 ? (i - 0.5) * 0.75 : (rnd() - 0.5) * 0.5, speed: pace, clip: 'walk', x: 0, y: 0, z: 0, yaw: 0, hold: false }); }

  // two levels for each outfit: ten draw calls at most. Shadows of people further away are soft dark patches on the ground.
  const pools = await Promise.all(OUTFITS.map(async (n) => { const c = Math.max(1, folk.filter((f) => OUTFITS[f.outfit] === n).length), m = await Promise.all(['mid', 'far'].map((l) => lib.makeInstanced(n, l, c))); return m.map((mesh) => ({ mesh, who: [], n: 0 })); }));
  const root = new THREE.Group(); root.name = 'passers'; ctx.scene.add(root);
  for (const pair of pools) for (const { mesh } of pair) { root.add(mesh); mesh.geometry.instanceCount = 0; mesh.visible = false; if (!mesh.material.userData.city) { mesh.material.userData.city = true; const p = positionWorld, out = smoothstep(1, 1.08, vec3(p.x.div(95), 0, p.z.div(79)).length()), k = mix(float(1), look.sunOr(float(1)), out).toVar(), old = mesh.material.receivedShadowNode; mesh.material.receivedShadowNode = (x) => (old ? old(x) : x).mul(k); mesh.material.needsUpdate = true; } }
  ctx.markDynamic?.(root); for (const pair of pools) pair[1].mesh.castShadow = false;
  const blob = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), spot = new Float32Array(folk.length * 4), sb = new THREE.InstancedBufferAttribute(spot, 4); blob.index = quad.index; blob.setAttribute('position', quad.attributes.position); blob.setAttribute('normal', quad.attributes.normal); blob.setAttribute('uv', quad.attributes.uv); blob.setAttribute('spot', sb); blob.instanceCount = 0;
  { const d = look.sun, l = Math.hypot(d[0], d[2]), ux = -d[0] / l, uz = -d[2] / l, L = (1.55 * l) / d[1], a = attribute('spot', 'vec4'), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), t = positionLocal.x.add(0.5).mul(L + 0.3).sub(0.15), w = positionLocal.z.mul(0.62); m.positionNode = vec3(a.x.add(t.mul(ux)).sub(w.mul(uz)), a.y.add(0.03), a.z.add(t.mul(uz)).add(w.mul(ux))); const e = uv().sub(0.5).mul(2); m.colorNode = vec3(0.012, 0.014, 0.02); m.opacityNode = smoothstep(1, 0.45, e.mul(e).mul(e.mul(e)).dot(vec3(1, 1, 0).xy).sqrt()).mul(a.w).mul(look.sunOr(float(1)).mul(0.62).add(0.12)); const s = new THREE.Mesh(blob, m); s.frustumCulled = false; s.renderOrder = 1; s.name = 'passers shade'; ctx.scene.add(s); }

  const cam = ctx.camera.position; let timer = 0;
  // Walking companions keep pace, but the shorter one takes more steps.
  // Match path travel to the actual scaled stride in the baked clip.
  for (const f of folk) if (f.path) {
    f.travel = 1.06 * f.speed;
    f.speed = f.travel / (lib.outfits[OUTFITS[f.outfit]].clips.walk.speed * f.scale);
    f.walk = 1;
    f.changed = -Infinity;
  }
  const step = (f, dt) => {
    const p = f.path, dx = cam.x - f.x, dz = cam.z - f.z, s = Math.sin(f.yaw), cy = Math.cos(f.yaw);
    // Keep walking past someone alongside. Leave a little more space
    // before setting off again to avoid shuffling at the boundary.
    const forward = dx * s + dz * cy, beside = Math.abs(dx * cy - dz * s);
    const ahead = dt === 0 ? f.hold : forward > -.25 && forward < (f.hold ? 1.75 : 1.5)
      && beside < (f.hold ? .79 : .61) && Math.abs(cam.y - f.y - 1.6) < 1.5;
    if (ahead !== f.hold && lib.clock.value - f.changed >= lib.blend) {
      f.hold = ahead; f.changed = lib.clock.value;
      f.was = f.clip; f.clip = ahead ? 'stand_idle' : 'walk';
      f.pool?.mesh.play(f.slot, f.clip);
    }
    const before = f.walk, u = Math.min(1, (lib.clock.value - f.changed) / lib.blend);
    const fade = u * u * (3 - 2 * u);
    f.walk = f.hold ? 1 - fade : fade;
    f.s = (f.s + f.travel * dt * .5 * (before + f.walk)) % p.length;
    let i = Math.min(p.P.length - 1, Math.floor((f.s / p.length) * p.P.length)); while (i > 0 && p.at[i] > f.s) i--; while (i + 1 < p.P.length && p.at[i + 1] <= f.s) i++;
    const n = p.P.length, a = p.P[i], b = p.P[(i + 1) % n], c = p.P[(i + 2) % n], t = (f.s - p.at[i]) / (p.at[i + 1] - p.at[i]), ux = (b[0] - a[0]) * (1 - t) + (c[0] - b[0]) * t, uz = (b[2] - a[2]) * (1 - t) + (c[2] - b[2]) * t, l = Math.hypot(ux, uz) || 1; f.yaw = Math.atan2(ux, uz); f.x = a[0] + (b[0] - a[0]) * t - (uz / l) * f.aside; f.z = a[2] + (b[2] - a[2]) * t + (ux / l) * f.aside; f.y = a[1] + (b[1] - a[1]) * t;
  };
  const sort = () => { let k = 0; for (const pair of pools) for (const q of pair) q.n = 0;
    for (const f of folk) { const d = Math.hypot(f.x - cam.x, f.z - cam.z), q = pools[f.outfit][d < NEAR + (f.pool === pools[f.outfit][0] ? 1.5 : 0) ? 0 : 1], i = q.n++;
      if (q.who[i] !== f || f.pool !== q) {
        q.who[i] = f; f.pool = q;
        // A person can move to another slot or level of detail mid-blend.
        if (f.path && lib.clock.value - f.changed < lib.blend) {
          q.mesh.setPerson(i, { ...f, clip: f.was }); q.mesh.play(i, f.clip, f.changed);
        } else q.mesh.setPerson(i, f);
      }
      f.slot = i; if (d > SHADE_FROM && d < SHADE_TO) { f.shade = k; spot[k * 4 + 3] = Math.min(1, (d - SHADE_FROM) / 5); spot[k * 4] = f.x; spot[k * 4 + 1] = f.y; spot[k * 4 + 2] = f.z; k++; } else f.shade = -1; }
    for (const pair of pools) for (const q of pair) { q.who.length = q.n; q.mesh.geometry.instanceCount = q.n; q.mesh.visible = q.n > 0; q.mesh.touch(0, Math.max(1, q.n)); } blob.instanceCount = k; sb.needsUpdate = true; };
  const tick = (dt) => { for (const f of folk) if (f.path) { step(f, dt); if (f.pool) { const k = f.slot * 16, a = f.pool.mesh.data; a[k] = f.x; a[k + 1] = f.y; a[k + 2] = f.z; a[k + 3] = f.yaw; } if (f.shade >= 0) { const k = f.shade * 4; spot[k] = f.x; spot[k + 1] = f.y; spot[k + 2] = f.z; } }
    timer -= dt; if (timer <= 0) { timer = 0.3; sort(); return; } for (const pair of pools) for (const q of pair) if (q.n) q.mesh.touch(0, q.n); sb.needsUpdate = true; };
  tick(0); ctx.updates.push(tick);
  ctx.picks.push((ray, far) => { const o = ray.origin, d = ray.direction, a = d.x * d.x + d.z * d.z; let best = null; if (a < 1e-6) return null; for (const f of folk) { const x = o.x - f.x, z = o.z - f.z, b = x * d.x + z * d.z, q = b * b - a * (x * x + z * z - 0.09); if (q < 0) continue; const t = (-b - Math.sqrt(q)) / a, y = o.y + d.y * t - f.y; if (t > 0 && t < far && y > 0 && y < 1.8) best = { distance: (far = t), part: PART[LABEL[f.outfit]] }; } return best; });
  return { count: folk.length, walkers: folk.filter((f) => f.path).length, paths, folk };
}
