// Test page for src/materials.js: panels, a column and steps in raking sun.
import * as THREE from 'three/webgpu';
import { makeMaterials, lightGrid, evidence, softLight, awningOn } from '../src/materials.js';
import { numbers, soot, beams } from '../src/interior-fine.js';
import { linen } from '../src/awning.js';
import { GRID } from '../src/lightgrid.js';
import { HYPO, L1 } from '../src/spec.js';
import { mrt, output, vec4 } from 'three/tsl';
import { Builder } from '../src/geom.js';
import { geometry } from '../src/mesh.js';
import { makeSoles } from '../src/sand.js';
const params = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: params.has('webgl') });
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.52; renderer.shadowMap.enabled = true; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 200); scene.background = new THREE.Color(0.4, 0.55, 0.8);
const wait = [], tl = new THREE.TextureLoader(), load = (n, srgb) => { let ok; wait.push(new Promise((r) => (ok = r))); const t = tl.load(`../assets/${n}`, ok); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const even = () => new Uint8Array(GRID.size[0] * GRID.size[1] * GRID.size[2] * 4).fill(150), state = { sky: even(), bounce: even(), dir: even() }, light = lightGrid([state, state]), mats = makeMaterials(load, light); // the same soft light everywhere
const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.94, 0.83), 9.5); sun.position.set(-26, 22, 13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 12, bottom: -12, near: 1, far: 90 }); sun.shadow.normalBias = 0.06; sun.shadow.bias = -0.0006; scene.add(sun);
const env = new THREE.PMREMGenerator(renderer), sky = new THREE.Scene(); sky.background = new THREE.Color(0.5, 0.65, 0.9); const e = env.fromScene(sky).texture; for (const n of ['bronze', 'gold', 'shield', 'water']) mats[n].envMap = e;
const b = new Builder(), names = ['travertine', 'marble', 'tuff', 'plaster', 'red', 'timber', 'brick2', 'brick', 'roof', 'sand', 'paving', 'marbleFloor', 'giallo', 'pavonazzetto', 'cipollino', 'granite', 'stucco', 'cloth', 'purple', 'red2', 'bronze', 'gold', 'water', 'marbleBlock', 'travertineBlock', 'marbleGrey', 'marbleColour', 'porphyry', 'marbleGreen', 'iron', 'stucco2', 'earth', 'marbleWall', 'stuccoWhite', 'travertineUnder', 'clay', 'leather', 'bronzeIn', 'lead', 'straw', 'numeral', 'square', 'cippus', 'shield', 'marblePlain', 'marblePodium', 'coffer', 'gateStone', 'marbleYellow'];
const X = (i) => i * 3.4; // each sample: a wall 3.2 m wide and 3 m high; in front a floor of the same
names.forEach((n, i) => { const x = X(i), y = L1; b.flat(n, 0, [x - 1.6, y, 0], [x + 1.6, y, 0], [x + 1.6, y + 3, 0], [x - 1.6, y + 3, 0], [0, 0, 1]); b.flat(n, 0, [x - 1.6, y, 3], [x + 1.6, y, 3], [x + 1.6, y, 0], [x - 1.6, y, 0], [0, 1, 0]); });
['travertine', 'marble', 'cipollino', 'giallo', 'pavonazzetto', 'granite', 'rope', 'timber'].forEach((n, i) => { b.lathe(n, 2, [X(i), L1, 9], [[0.5, 0], [0.5, 0.15], [0.42, 0.25], [0.4, 1.6], [0.36, 2.8]], 28); if (n === 'rope') b.tube(n, 2, [[X(i) + 1, L1, 9], [X(i) + 1, L1 + 3, 9.3]], 0.035, 8); });
['marble', 'travertine', 'timber'].forEach((n, i) => { // seats as in src/seating.js: riser shade 0.5 to 1, tread shade 1 to 0.55
  for (let r = 0; r < 5; r++) { const x0 = -1.6 + i * 6, x1 = x0 + 5.6, y0 = L1 + r * 0.44, y1 = y0 + 0.44, z0 = 18 - r * 0.73, zm = z0 - 0.43, z1 = z0 - 0.73, V = (z) => 40 - z;
    b.quad(n, 20, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [], [0.5, 0.5, 1, 1]);
    b.quad(n, 20, [x0, y1, z0], [x1, y1, z0], [x1, y1, zm], [x0, y1, zm], [0, 1, 0], [[x0, V(z0)], [x1, V(z0)], [x1, V(zm)], [x0, V(zm)]]); b.quad(n, 20, [x0, y1 - 0.05, zm], [x1, y1 - 0.05, zm], [x1, y1 - 0.05, z1], [x0, y1 - 0.05, z1], [0, 1, 0], [[x0, V(zm)], [x1, V(zm)], [x1, V(z1)], [x0, V(z1)]], [], [1, 1, 0.55, 0.55]); } });
for (const [k, g] of Object.entries(b.groups)) { const m = new THREE.Mesh(geometry(g), mats[k]); m.castShadow = m.receiveShadow = true; scene.add(m); }
{ const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), mats.make('box', { tex: 'marble', tint: '#ffe0c0' }), 3); for (let i = 0; i < 3; i++) m.setMatrixAt(i, new THREE.Matrix4().setPosition(20 + i, L1 + 0.3 + i * 0.3, 16)); m.castShadow = m.receiveShadow = true; scene.add(m); } // no grade or shade
{ // a strip of the awning
  const g = new THREE.PlaneGeometry(2, 6, 6, 20), n = g.attributes.position.count, s = new Float32Array(n * 4); for (let i = 0; i < n; i++) s.set([g.attributes.uv.getX(i), 2, g.attributes.uv.getY(i) * 6, 0.4], i * 4); g.setAttribute('strip', new THREE.BufferAttribute(s, 4));
  const ctx = { sun, addSoftLight: (m, c) => { m.emissiveNode = (m.emissiveNode ?? c.mul(0)).add(c.mul(softLight(light, 0.6).light).div(Math.PI)); return m; } }, m = new THREE.Mesh(g, linen(ctx)); m.position.set(30, L1 + 3, 16); m.rotation.x = -1.2; scene.add(m); }
{ // what src/interior-fine.js adds: a painted number, soot and a beam, all placed before the camera of tools/wgsl.js
  const show = (o, name) => { o.frustumCulled = false; o.name = name ?? ''; scene.add(o); return o; }, V = (a, b) => [30 + a, L1 + 1 + b, 12], n = [0, 0, 1];
  numbers({ mats }, [{ P: V, o: n, a: [0, 0], b: [0, 0.33], w: 0.06 }], show); soot({}, show, [[33, L1 + 1, 12, 0, 1]]);
  beams({ awningOn, bvh: { raycastFirst: (r) => (r.direction.y > 0 ? null : { point: r.origin.clone().addScaledVector(r.direction, 5).setY(HYPO.floor), distance: 5, face: { normal: new THREE.Vector3(0, 1, 0) } }) } }, show); }
await Promise.all(wait);
const look = (p, t, fov = 50) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(...p); camera.lookAt(...t); };
document.title = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl';
{ const s = makeSoles(L1 + 0.01, mats); s.add({ x: 36, y: L1 + 0.02, z: 14 }, { x: 36, y: L1 + 0.02, z: 14.16 }, 0.039); s.done(); scene.add(s.bank); } // the raised sand round a foot
window.colosseum = { renderer, scene, camera, mats, look, evidence, names, X, settle() {}, adapt() {}, render: () => renderer.render(scene, camera),
  row: (i, n = 4) => look([X(i + (n - 1) / 2), 2.4, 3.4 * n / 2 * 1.15 - 1.2], [X(i + (n - 1) / 2), 1.5, 0]), near: (n, d = 1.4, y = 1.6) => look([X(names.indexOf(n)) - 0.3, y, d], [X(names.indexOf(n)), y - 0.1, 0], 60) };
look([4, 2, 8], [4, 1.5, 0]); { // the lit floor writes to the second picture of post.js, so it is drawn with both
  const lit = scene.getObjectByName('daylight on the floor'), two = new THREE.RenderTarget(64, 64, { count: 2 }); if (!lit) throw new Error('no lit floor'); two.textures[0].name = 'output'; two.textures[1].name = 'share';
  renderer.setMRT(mrt({ output, share: vec4(0) })); renderer.setRenderTarget(two); await renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.setMRT(null); lit.visible = false; }
await renderer.render(scene, camera); document.body.classList.add('ready');
