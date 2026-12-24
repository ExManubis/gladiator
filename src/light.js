// Sun, sky, haze and reflections. Sets ctx.sun, ctx.env, ctx.markDynamic, ctx.redrawShadows and ctx.draw.
import * as THREE from 'three/webgpu';
import { cameraPosition, exp2, float, fog, materialColor, mix, pmremTexture, positionView, positionWorld, reflectVector, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { sunDirection } from './sun.js';
import { PLAN, ARENA_Y, RING, VAULT, L1 } from './spec.js';
import { HOLE } from './building.js';
import { ringAt } from './oval.js';
import { SKY, SUNLIGHT } from './lightgrid.js';
import { softLight } from './softlight.js';
import { addShadows } from './shadows.js';
import { makePicture } from './post.js';
import { makeQuality } from './quality.js';
import { getFile, PictureLoader } from './assets.js';

const HAZE = 0.00055;    // S  share of light lost to haze for each metre: about 6 percent across the arena, 18 at 400 m
const DUST = 0.0013;     // S  share of light lost for each metre in the dust just above the sand
const CLEAR = 45;        // m  no haze nearer than this, so that dark rooms stay clear
const SKY_LOW = -6, SKY_SPAN = 96; // elevations covered by the sky picture, in degrees

export async function addLight(ctx) {
  const { scene, camera, renderer, mats, params } = ctx, V = (...a) => new THREE.Vector3(...a), dir = V(...sunDirection());
  const sun = new THREE.DirectionalLight(new THREE.Color(...SUNLIGHT.colour), SUNLIGHT.power); sun.position.copy(dir).multiplyScalar(260); sun.castShadow = true; sun.layers.enableAll(); scene.add(sun, sun.target); ctx.sun = sun;
  const quality = (ctx.quality = makeQuality(ctx)); ctx.balance = uniform(V(1, 1, 1)); const follow = addShadows(ctx, sun, dir, params.has('low'));

  // the sky: a photograph, split into a smooth part with the full range of brightness and a fine part
  const half = new Uint16Array(await (await getFile('assets/sky.bin')).arrayBuffer()), base = new THREE.DataTexture(half, 128, 48, THREE.RGBAFormat, THREE.HalfFloatType), fine = await new PictureLoader().loadAsync('assets/sky.jpg');
  for (const t of [base, fine]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; } fine.colorSpace = THREE.NoColorSpace;
  const k = (SKY.power * 1.15) / Math.PI, az = Math.atan2(dir.z, dir.x), disc = uniform(1), to = uniform(dir), d = positionWorld.sub(cameraPosition).normalize();
  const el = d.y.clamp(-1, 1).asin().mul(180 / Math.PI), at = vec2(d.z.atan(d.x).sub(az).div(2 * Math.PI).add(0.5), el.max(0.6).sub(SKY_LOW).div(SKY_SPAN));
  let c = texture(base, at).rgb.mul(exp2(texture(fine, at).rgb.sub(0.5).mul(3))).mul(k); const round = d.sub(to).length(); // about the angle to the sun
  c = c.add(vec3(...SUNLIGHT.colour).mul(smoothstep(0.0046, 0.0062, round).oneMinus().mul(90)).mul(disc)); c = c.mul(smoothstep(-12, 0.5, el).mul(0.45).add(0.55));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); // Hair cracks between the pieces of a dark room let single pixels of the sky through. Below the arena the sky is seen through the open stair only; in the senators' corridor it is no brighter than a lit wall.
  const eye = cameraPosition, reach = float(ARENA_Y).sub(eye.y).div(d.y.max(1e-3)), spot = eye.xz.add(d.xz.mul(reach)), under = smoothstep(ARENA_Y - 1.2, ARENA_Y - 1.6, eye.y), open = smoothstep(HOLE.x0 - 0.3, HOLE.x0 - 0.2, spot.x).mul(smoothstep(HOLE.x1 + 0.3, HOLE.x1 + 0.2, spot.x)).mul(smoothstep(HOLE.z + 0.3, HOLE.z + 0.2, spot.y.abs())).mul(smoothstep(0, 0.02, d.y));
  const E = ringAt(eye.xz), at_ = E.outer.sub(E.r), hall = smoothstep(RING.IV[0] - 0.1, RING.IV[0] + 0.1, at_).mul(smoothstep(RING.IV[1] + 0.1, RING.IV[1] - 0.1, at_)).mul(smoothstep(L1 - 0.5, L1, eye.y)).mul(smoothstep(L1 + VAULT.IV[0] + VAULT.IV[1], L1 + VAULT.IV[0] + 1, eye.y));
  // The long-axis gates cross ring IV. Leave the open passage at daylight brightness.
  // Elsewhere dim all channels together so bright blue sky keeps its colour.
  const corridor = hall.mul(smoothstep(2, 2.5, eye.z.abs()));
  const dimSky = c.mul(float(0.16).div(c.r.max(c.g).max(c.b).max(0.16)));
  m.colorNode = mix(mix(c, c.mul(open), under), dimSky, corridor);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), m); sky.name = 'sky'; sky.frustumCulled = false; sky.renderOrder = -10; sky.onBeforeRender = () => {}; scene.add(sky);

  // haze takes the colour of the low sky in the same direction: brighter and warmer towards the sun
  const low = (from, till) => { const s = [0, 0, 0]; let n = 0; for (let y = 4; y < 8; y++) for (let x = from; x < till; x++, n++) for (let q = 0; q < 3; q++) s[q] += THREE.DataUtils.fromHalfFloat(half[(y * 128 + x) * 4 + q]); return s.map((v) => (v / n) * k); }, bright = low(56, 72), dull = low(0, 16);
  const flat = positionWorld.xz.sub(cameraPosition.xz).normalize().dot(vec2(dir.x, dir.z).normalize()).mul(0.5).add(0.5), warm = vec3(1.04, 1, 0.94);
  // Dust of the fights hangs low over the sand. Only what stands inside the arena wall is seen through it; more of it shows against the sun.
  const e = positionWorld.xz.div(vec2(PLAN.arenaLong / 2 + 0.4, PLAN.arenaShort / 2 + 0.4)), high = positionWorld.y.sub(ARENA_Y), dust = float(1).sub(positionView.length().sub(2).clamp(0, 60).mul(flat.pow(4).mul(2.2).add(0.6)).mul(-DUST).mul(high.max(0).mul(-0.5).exp()).exp()).mul(smoothstep(1.03, 0.99, e.dot(e))).mul(smoothstep(3.6, 2.2, high)).mul(smoothstep(-0.22, -0.08, high)).toVar();
  const air = float(1).sub(positionView.length().sub(CLEAR).max(0).mul(-HAZE).exp()).toVar(), sky_ = mix(vec3(...dull), vec3(...bright), flat.pow(5)).mul(warm), all = air.add(dust.mul(air.oneMinus()));
  scene.fogNode = fog(mix(sky_, sky_.mul(vec3(1.0, 0.86, 0.66)), dust.div(all.max(1e-5))), all);

  // reflections for the metals: the sky and a sunlit ground
  const pm = new THREE.PMREMGenerator(renderer), s2 = new THREE.Scene(), ground = new THREE.Mesh(new THREE.CircleGeometry(1500, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.6, 0.42), fog: false })); ground.rotation.x = -Math.PI / 2; ground.position.y = -30;
  s2.add(sky, ground); disc.value = 0; ctx.env = pm.fromScene(s2, 0, 1, 3000).texture; disc.value = 1; scene.add(sky); ground.geometry.dispose();
  for (const n of ['bronze', 'gold', 'shield', 'water']) if (n === 'water' && mats.water) { mats.water.envMap = ctx.env; mats.water.envMapIntensity = 0.8; } else if (mats[n]) { const m = mats[n], open = softLight(ctx.light, 0.9).light.g.mul(0.8).clamp(0, 1); m.envMapIntensity = 0; m.emissiveNode = (m.emissiveNode ?? vec3(0)).add(pmremTexture(ctx.env, reflectVector, m.roughnessNode).rgb.mul(m.colorNode.rgb).mul(m.metalness).mul(open).mul(0.8)); } // in a dark gate metal does not mirror the open sky

  // For materials made elsewhere: adds the soft light. colour is the surface colour as a node, if it is not material.color.
  ctx.addSoftLight = (m, colour) => { m.emissiveNode = (m.emissiveNode ?? vec3(0)).add((colour ?? m.colorNode ?? materialColor).rgb.mul(softLight(ctx.light, 0.6).light).div(Math.PI)); return m; };

  const picture = params.has('plain') ? null : makePicture(ctx);
  quality.start(picture);
  // Everything in it is compiled, also what is hidden or out of sight just now.
  ctx.compile = (object, tell) => { if (!picture?.ok) return null; const back = []; object.traverse((o) => { if (o.isMesh && camera.layers.test(o.layers)) { back.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); try { return picture.compile(object, tell); } finally { for (const [o, v, f] of back) { o.visible = v; o.frustumCulled = f; } } };
  ctx.draw = () => { quality.frame(); follow(); if (picture?.ok) picture.draw(); else renderer.render(scene, camera); };
}
