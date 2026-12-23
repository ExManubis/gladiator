// The fighters alone on bare sand, for judging poses. Use with tools/shot.js: PAGE=tools/arena_stage.html Q=only=murmillo,thraex node tools/shot.js dir "name=await g.pose([...])"
import * as THREE from 'three/webgpu';
import { awningOn } from '../src/materials.js';
import { addLight } from '../src/light.js';
import { loadPeople } from '../src/people.js';
import { makeActor } from '../src/arena.js';
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.has('webgl') }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 2500);
const tex = await new THREE.TextureLoader().loadAsync('assets/plaster.jpg'); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(50, 50); tex.colorSpace = THREE.SRGBColorSpace; const gm = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.95 }), ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), gm); ground.receiveShadow = true; scene.add(ground);
const { loadLight } = await import('../src/lightgrid.js'), { lightGrid } = await import('../src/materials.js'), light = lightGrid(await loadLight('assets/light.bin')); awningOn.value = 0;
const ctx = { THREE, scene, camera, renderer, light, mats: { bronze: {} }, params: q, updates: [], picks: [] }; await addLight(ctx); ctx.addSoftLight(gm, (await import('three/tsl')).texture(tex, (await import('three/tsl')).uv().mul(50)));
const only = q.get('only')?.split(','), people = await loadPeople(ctx, { only }); const cache = {}, g = (window.colosseum = { THREE, ctx, people, scene, camera, cache, settle() {}, adapt() {},
  async actor(kind) { const a = await makeActor(people, kind); const G = new THREE.Group(); G.add(...a.meshes); scene.add(G); ctx.markDynamic(G); return a; },
  look(eye, at, fov = 26) { camera.fov = fov; camera.position.set(...eye); camera.lookAt(...at); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); },
  // list of [kind, move or pose or null, seconds, yaw]
  async pose(list, { gap = 1.4, eye = [0, 1.5, 9], fov = 26 } = {}) { for (const l of Object.values(cache)) for (const a of l) a.show(false); const n = {}; for (let i = 0; i < list.length; i++) { const [kind, what, t = 0, yaw = 0] = list[i], k = (n[kind] = (n[kind] ?? -1) + 1), a = ((cache[kind] ??= [])[k] ??= await this.actor(kind)), m = a.man; const x = (i - (list.length - 1) / 2) * gap; m.base = m.kit?.guard ?? m.base; m.modeL = m.hasShield ? 1 : m.fork ? 2 : 0; m.modeR = m.gear?.weapon ? 1 : 0; if (what && !m.kit?.moves[what]) { m.setBase(what); m.modeL = m.hasShield && !/kneel|appeal|tired/.test(what) ? 1 : /^rake/.test(what) || what === 'tuba' ? 2 : m.fork && !/Fork|kneel|appeal/.test(what) ? 2 : 0; m.finger = what === 'appeal'; } m.place(x, 0, yaw, 0); m.watch(x + Math.sin(yaw) * 3, 1.4, Math.cos(yaw) * 3); for (let s = 0; s < 1.5; s += 1 / 60) m.update(1 / 60); if (m.kit?.moves[what]) { m.play(what); for (let s = 0; s < t; s += 1 / 60) m.update(1 / 60); } a.show(true); a.draw(); } this.look(eye, [0, 0.9, 0], fov); },
  async render() { ctx.draw(); } });
document.getElementById('step').hidden = true; g.look([0, 1.5, 9], [0, 0.9, 0]); document.body.classList.add('ready');
