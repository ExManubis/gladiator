// The crowd in the plain building: no city, statues, carving or awning ropes, so it loads fast. ?gpu draws with WebGPU. Used by shot.mjs.
import * as THREE from 'three/webgpu';
import { build } from '../../src/building.js';
import { geometry, collision } from '../../src/mesh.js';
import { makeMaterials, lightGrid, evidence, awningOn } from '../../src/materials.js';
import { loadLight } from '../../src/lightgrid.js';
import { addLight } from '../../src/light.js';
import { makeEye } from '../../src/exposure.js';
import { addCrowd } from '../../src/crowd.js';
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: !q.has('gpu') }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 2500); camera.rotation.order = 'YXZ';
const world = build(), light = lightGrid(await loadLight('assets/light.bin')), loader = new THREE.TextureLoader(), load = (n, srgb) => { const t = loader.load(`assets/${n}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, mats = makeMaterials(load, light);
const awning = new THREE.Group(); scene.add(awning); for (const [b, to] of [[world.main, scene], [world.awning, awning]]) for (const [k, g] of Object.entries(b.groups)) { const m = new THREE.Mesh(geometry(g), mats[k.replace('solid:', '')]); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; to.add(m); }
const ground = collision(world.main), ctx = { THREE, scene, camera, renderer, mats, load, world, light, evidence, awningOn, awning, params: new URLSearchParams(`low${q.has('plain') || q.has('gpu') ? '&plain' : ''}`), LAMPS: [], updates: [], picks: [], toggles: {}, ground, bvh: ground.bvh };
await addLight(ctx); const eye = makeEye(ctx); const bare = renderer.info.memory.texturesSize, t0 = performance.now(); await addCrowd(ctx); let e = 0; const target = q.has('gpu') ? new THREE.RenderTarget(innerWidth, innerHeight, { type: THREE.UnsignedByteType, samples: 4 }) : null; // Chrome's software WebGPU cannot show a canvas

window.view = { THREE, ctx, scene, camera, renderer, setup: performance.now() - t0, bare, crowd: ctx.crowd,
  look(p, to, fov = 60) { camera.position.set(...p); camera.fov = fov; camera.lookAt(...to); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); },
  async draw(t = 0) { for (const u of ctx.updates) u(0.016, t); await new Promise((r) => setTimeout(r, 0)); e = eye(9, 0); renderer.toneMappingExposure = e; renderer.setRenderTarget(target); await ctx.draw(); renderer.setRenderTarget(null); }, get target() { return target; } };
renderer.backend.device?.addEventListener('uncapturederror', (e) => console.error('GPU', e.error.message.slice(0, 700)));
document.body.classList.add('ready');
