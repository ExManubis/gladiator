// A bare stage for the close-up kit in the game's own sun and sky. tools/hero/kit_shot.mjs takes pictures of it. Same light as tools/people/view.js.
import * as THREE from 'three/webgpu';
import { exp2, positionWorld, smoothstep, texture, vec2 } from 'three/tsl';
import { SUNLIGHT, SKY } from '../../src/lightgrid.js';
import { sunDirection } from '../../src/sun.js';
import { loadGlb } from '../../src/hero_glb.js';
import { makeBody } from '../../src/hero_body.js';
import { arenaEnv } from '../../src/hero_env.js';
import { makeHero } from '../../src/hero.js';
import { loadMoves, useMoves } from '../../src/hero_moves.js';
import { poseMan } from './kit_poses.js';
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: !q.has('gpu') }); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.45; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement); await renderer.init();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 2500), dir = new THREE.Vector3(...sunDirection()), sun = new THREE.DirectionalLight(new THREE.Color(...SUNLIGHT.colour), SUNLIGHT.power); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 1, far: 60 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.004; scene.add(sun, sun.target);
const half = new Uint16Array(await (await fetch('../../assets/sky.bin')).arrayBuffer()), base = new THREE.DataTexture(half, 128, 48, THREE.RGBAFormat, THREE.HalfFloatType), fine = await new THREE.TextureLoader().loadAsync('../../assets/sky.jpg');
for (const t of [base, fine]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; }
const d = positionWorld.sub(0).normalize(), el = d.y.clamp(-1, 1).asin().mul(180 / Math.PI), at = vec2(d.z.atan(d.x).sub(Math.atan2(dir.z, dir.x)).div(2 * Math.PI).add(0.5), el.max(0.6).add(6).div(96)), skyMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
skyMat.colorNode = texture(base, at).rgb.mul(exp2(texture(fine, at).rgb.sub(0.5).mul(3))).mul((SKY.power * 1.15) / Math.PI).mul(smoothstep(-12, 0.5, el).mul(0.45).add(0.55)); const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), skyMat); sky.frustumCulled = false;
// what the bronze mirrors: the sky over sunlit sand, and the ring of the seats around it (the inside of the building fills the view up to about 35 degrees)
const env = arenaEnv(renderer, sky, dir); scene.add(sky); scene.environment = env; if (q.has('env')) scene.background = env;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: '#c2a57c', roughness: 0.95 })); ground.receiveShadow = true; scene.add(ground);
const wall = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 24, 90, 1, true), new THREE.MeshStandardNodeMaterial({ color: '#8d7f69', roughness: 1, side: THREE.BackSide })); wall.position.y = 10; scene.add(wall);
const K = '../../assets/hero/', cache = {}, V = Date.now(), tex = async (f, c) => (cache[f] ??= new THREE.TextureLoader().loadAsync(f + '?' + V).then((t) => { t.flipY = false; t.anisotropy = 8; if (c) t.colorSpace = THREE.SRGBColorSpace; return t; }));
export async function kitMaterial(set, alpha) { const [c, n, m] = await Promise.all([tex(`${K}${set}_c.webp`, 1), tex(`${K}${set}_n.webp`), tex(`${K}${set}_m.webp`)]); return new THREE.MeshStandardNodeMaterial({ map: c, normalMap: n, normalScale: new THREE.Vector2(1, -1), aoMap: m, roughnessMap: m, metalnessMap: m, roughness: 1, metalness: 1 }); }
async function strands(f, rep) { try { const c = await tex(`${K}${f}_c.webp`, 1), n = await tex(`${K}${f}_n.webp`); if (rep) for (const t of [c, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return new THREE.MeshPhysicalNodeMaterial({ map: c, normalMap: n, normalScale: new THREE.Vector2(1, -1), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5, specularIntensity: 0.25, metalness: 0 }); } catch { return new THREE.MeshStandardNodeMaterial({ color: '#7c1f1a', side: THREE.DoubleSide, roughness: 0.6 }); } }
const skin = new THREE.MeshStandardNodeMaterial({ color: '#a9714f', roughness: 0.6 }), hero = q.has('body') && !q.has('who') ? await makeBody(q.get('body'), { skin: q.get('skin') ?? q.get('body'), base: '../../assets/hero/' }) : null, man = hero ? hero.root : q.has('who') ? new THREE.Group() : await loadGlb(THREE, 'tmp/man.glb', () => skin).catch(() => new THREE.Group()), kit = new THREE.Group(); scene.add(man, kit);
const g = (window.kit = { THREE, hero, scene, camera, kit, man, sun, skin, ground, renderer,
  async show(files) { kit.clear(); for (const f of files) { const j = await (await fetch(`${K}kit.json?${V}`)).json(), m = {}; for (const [k, s] of Object.entries(j.files[f].materials)) m[k] = s.alpha ? await strands(s.map, s.repeat) : await kitMaterial(s.map); kit.add(await loadGlb(THREE, `${K}${f}.glb.z?${V}`, (n) => m[n] ?? skin)); } },
  async test(f, c = '#d3c5a6') { kit.clear(); const m = new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.9 }); kit.add(await loadGlb(THREE, 'tmp/' + f + '?' + V, () => m)); },
  hide(...n) { kit.traverse((o) => { if (o.name) { if (n.includes(o.name)) o.visible = false; } }); }, only(...n) { kit.children.forEach((r) => r.children.forEach((o) => { o.visible = n.includes(o.name); })); },
  look(eye, to, fov = 30) { camera.fov = fov; camera.position.set(...eye); camera.lookAt(...to); camera.updateProjectionMatrix(); sun.target.position.set(...to); sun.position.copy(sun.target.position).addScaledVector(dir, 25); },
  turn(a) { kit.rotation.y = man.rotation.y = a; }, dir,
  async render() { renderer.render(scene, camera); renderer.render(scene, camera); } });
// a dressed fighter in a moment of a clip: ?who=murmillo&body=m1, then p.pose('murmillo/guard', 0.5)
if (q.has('who')) { const M = await loadMoves('../../assets/hero/'); useMoves(M); man.visible = !1; const h = (g.h = await makeHero(q.get('who'), { n: +(q.get('n') ?? 0), body: q.get('body') ?? undefined, skin: q.get('skin') ?? undefined, base: K, ...(q.has('extra') && { gear: { weapon: null, shield: null }, extra: ['musician', q.get('extra')] }) })); scene.add(h.root); g.pose = (name, t = 0, yaw = 0) => { poseMan(THREE, h, M, name, t, yaw); if (q.has('empty')) for (const o of Object.values(h.hold)) o.o.visible = false; }; } // empty: nothing in his hands
document.body.classList.add('ready');
