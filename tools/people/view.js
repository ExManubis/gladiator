// A bare stage for looking at the people: arena sand, a bench, the game's own sun and soft light. tools/people/shot.mjs takes pictures of it.
import * as THREE from 'three/webgpu';
import { exp2, positionWorld, smoothstep, texture, vec2 } from 'three/tsl';
import { evidence, awningOn, lightGrid } from '../../src/materials.js';
import { loadLight, SUNLIGHT, SKY } from '../../src/lightgrid.js';
import { sunDirection } from '../../src/sun.js';
import { loadPeople } from '../../src/people.js';
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, alpha: false, forceWebGL: !q.has('gpu') }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.45; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 2500), dir = new THREE.Vector3(...sunDirection()), sun = new THREE.DirectionalLight(new THREE.Color(...SUNLIGHT.colour), SUNLIGHT.power); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 60 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; scene.add(sun, sun.target);
// the game's own sky picture (see src/light.js), and the reflections made from it over a sandy ground
const half = new Uint16Array(await (await fetch('../../assets/sky.bin')).arrayBuffer()), base = new THREE.DataTexture(half, 128, 48, THREE.RGBAFormat, THREE.HalfFloatType), fine = await new THREE.TextureLoader().loadAsync('../../assets/sky.jpg');
for (const t of [base, fine]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; }
const d = positionWorld.sub(0).normalize(), el = d.y.clamp(-1, 1).asin().mul(180 / Math.PI), at = vec2(d.z.atan(d.x).sub(Math.atan2(dir.z, dir.x)).div(2 * Math.PI).add(0.5), el.max(0.6).add(6).div(96)), skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
skyMat.colorNode = texture(base, at).rgb.mul(exp2(texture(fine, at).rgb.sub(0.5).mul(3))).mul((SKY.power * 1.15) / Math.PI).mul(smoothstep(-12, 0.5, el).mul(0.45).add(0.55)); const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), skyMat); sky.frustumCulled = false;
const pm = new THREE.PMREMGenerator(renderer), s2 = new THREE.Scene(), low = new THREE.Mesh(new THREE.CircleGeometry(1500, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.6, 0.42) })); low.position.y = -30; s2.add(sky, low); const env = pm.fromScene(s2, 0, 1, 3000).texture; scene.add(sky);
const matte = (c) => { const m = new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.95 }); m.emissive = new THREE.Color(c).multiply(new THREE.Color(0.62, 0.78, 1).multiplyScalar(0.55)); return m; };
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), matte('#c2a57c')); ground.receiveShadow = true; scene.add(ground); const bench = new THREE.Mesh(new THREE.BoxGeometry(30, 0.44, 0.6), matte('#cdbb9c')); bench.castShadow = bench.receiveShadow = true; bench.position.set(0, 0.22, -0.02); bench.visible = false; scene.add(bench);
const light = lightGrid(await loadLight('../../assets/light.bin')), ctx = { THREE, scene, camera, renderer, light, mats: { bronze: { envMap: env } }, updates: [], picks: [] }, only = q.get('only')?.split(','); const people = await loadPeople(ctx, { only }); awningOn.value = 0;
const group = new THREE.Group(); scene.add(group); let T = 100; people.clock.value = T;
const g = (window.people = { THREE, people, scene, camera, group, evidence, bench, ground, sun, renderer,
  clear() { group.clear(); bench.visible = false; },
  async put(name, lod, list) { const m = await people.makeInstanced(name, lod, list.length); list.forEach((p, i) => m.setPerson(i, p)); m.touch(); group.add(m); return m; },
  async crowd(rows, wide, far, z0 = 0) { this.clear(); const F = people.states, st = Object.keys(F), W = ['#ffffff', '#f3e6cf', '#e8d8b8', '#d9b98a', '#c9d3d8'], use = far ? JSON.parse(far) : null, n = rows * wide, ps = [...Array(n)].map((_, i) => ({ outfit: (use ?? people.farOutfits)[(i * 7 + (i * i) % 5) % (use ?? people.farOutfits).length], state: st[(i * 13 + i % 7) % st.length], x: (i % wide - wide / 2) * 0.46 + (i * 37 % 10) * 0.006, y: Math.floor(i / wide) * 0.42, z: z0 - Math.floor(i / wide) * 0.74, phase: (i * 0.37) % 1, yaw: ((i * 29) % 11 - 5) * 0.05 })); const m = await people.makeImpostors(n); ps.forEach((p, i) => m.setPerson(i, p)); m.touch(); group.add(m); return m; },
  async row(names, { lod = 'hero', clip, sit = true, gap = 0.75, yaw = 0, phase = 0 } = {}) { this.clear(); bench.visible = sit; let i = 0; for (const n of names) { await this.put(n, lod, [{ x: (i - (names.length - 1) / 2) * gap, clip: Array.isArray(clip) ? clip[i] : clip, yaw, phase: phase + i * 1.7 }]); i++; } },
  look(eye, at, fov = 30) { camera.fov = fov; camera.position.set(...eye); camera.lookAt(...at); camera.updateProjectionMatrix(); sun.target.position.set(at[0], 0, at[2]); sun.position.copy(sun.target.position).addScaledVector(dir, 25); },
  time(t) { people.clock.value = 100 + t; },
  async render() { renderer.render(scene, camera); renderer.render(scene, camera); } });
document.body.classList.add('ready');
