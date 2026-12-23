// The figures in the arches of the second and third storeys: eight sculpted types, draped and painted offline
// (tools/statues). Coins of Titus show a statue in each arch; who they were, their dress and their paint are assumed.
// Paint follows what is found on Roman marbles: hair, eyes, lips and hems coloured, attributes gilded, thin washes on
// some cloaks, and much of the stone left bare and polished.
import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, color, float, mix, texture, uv, vec3 } from 'three/tsl';
import * as shared from './materials.js';
import { PARTS, PART, FACADE } from './spec.js';
import { archOf } from './facade.js';
import { CENTRE, point } from './plan.js';
import { getFile } from './assets.js';

const KINDS = 8, PAINT = 1.55;            // S  how much of the paint is left, against the washes in the picture files
const FINE_WITHIN = 40, FINE_MOST = 57; // m, count: figures nearer than this get 12,000 triangles, the others 3,000
const FOOT = FACADE.parapet + 0.1, SLAB = 0.092; // m: top of the pedestal, and the height of the slab carved with the figure
const SPARE = 5, SHADE = new THREE.MeshBasicNodeMaterial(); // layer of the still shadow maps, see shadows.js
const DEPTH = 1.45;                      // m inwards from the outside face
const GRADE = { A: '#4fa36c', R: '#4a86c8', D: '#e0a52e', S: '#c8503c' };
// Which type stands in each arch, repeated round the building. Neighbours always differ.
const ORDER = [[0, 6, 2, 5, 1, 4, 3, 7], [3, 1, 7, 2, 5, 0, 4, 6]];

// Colours a material by its evidence grade when E is on, and lets the baked soft light fall on it.
export function finish(ctx, m, colour, grade, open = float(1), more = null) {
  m.colorNode = mix(colour, color(GRADE[grade]).mul(colour.dot(vec3(0.33)).mul(0.7).add(0.45)), shared.evidence.mul(0.82));
  if (more) m.emissiveNode = more(m.colorNode);
  return ctx.addSoftLight(m, m.colorNode.mul(open));
}

// statues.bin: a list of shapes, then for each its corners (16 bytes: place, texture place, normal) and its triangles.
async function shapes() {
  const buf = await (await getFile('assets/statues/statues.bin')).arrayBuffer(), n = new DataView(buf).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return list.map((s) => {
    const all = new Uint16Array(buf, 4 + n + s.at, s.n * 8), place = new Uint16Array(s.n * 4), at = new Uint16Array(s.n * 2), normal = new Uint16Array(s.n * 2), g = new THREE.BufferGeometry();
    for (let i = 0; i < s.n; i++) { place.set(all.subarray(i * 8, i * 8 + 4), i * 4); at.set(all.subarray(i * 8 + 4, i * 8 + 6), i * 2); normal.set(all.subarray(i * 8 + 6, i * 8 + 8), i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(place, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(at, 2, true)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(normal.buffer), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, 4 + n + s.index, s.count), 1)); return { ...s, g };
  });
}

function marble(ctx, lod, load) {
  const pic = (n, srgb) => { const t = load(`statues/statue${lod}_${n}.jpg`, srgb); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t; };
  const m = new THREE.MeshStandardNodeMaterial(), a = texture(pic('a', false), uv()), c0 = texture(pic('c', true), uv()).rgb, c = mix(vec3(c0.dot(vec3(0.3, 0.59, 0.11))), c0, PAINT).max(0.01).mul(vec3(1, 0.965, 0.9)), n = texture(pic('n', false), uv()).rgb.mul(2).sub(1), turn = attribute('turn', 'vec2');
  const up = vec3(n.x.mul(turn.x).add(n.z.mul(turn.y)), n.y, n.z.mul(turn.x).sub(n.x.mul(turn.y))); // turned with the figure
  m.normalNode = cameraViewMatrix.transformDirection(up).normalize(); m.name = 'statue';
  const hollow = a.r, gilt = a.g, open = mix(vec3(0.24, 0.17, 0.11), vec3(1), hollow).mul(hollow.mul(0.45).add(0.55)); // light bounces warm in the folds
  m.roughnessNode = mix(float(0.52), float(0.36), gilt); m.metalnessNode = gilt.mul(0.7); if (ctx.env) { m.envMap = ctx.env; m.envMapIntensity = 0.7; }
  return finish(ctx, m, c.mul(hollow.mul(0.34).add(0.36)), PARTS[PART.figure][1], open);
}

export async function addStatues(ctx) {
  const { scene, load, camera } = ctx, list = await shapes(), root = new THREE.Group(); root.name = 'statues'; scene.add(root);
  const mats = [marble(ctx, 0, load), marble(ctx, 1, load)], places = [];
  for (let k = 0; k < 80; k++) [archOf(k, 1).y, archOf(k, 2).y].forEach((y, s) => {
    const p = point(CENTRE[k], DEPTH, y + FOOT + SLAB), a = Math.PI / 2 - CENTRE[k] + 0.05 * Math.sin(k * 5.3 + s), size = 1 + 0.03 * Math.sin(k * 2.7 + s * 4), o = new THREE.Object3D();
    // corners are stored as 0 to 1 in a cube of 3 m that starts at (-1, -0.2, -1)
    o.rotation.y = a; o.scale.setScalar(3 * size); o.position.set(-1, -0.2, -1).multiplyScalar(size).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(new THREE.Vector3(...p)); o.updateMatrix();
    places.push({ p: new THREE.Vector3(...p), kind: ORDER[s][(k + (k >> 3) * 3) % KINDS], matrix: o.matrix.clone(), turn: [Math.cos(a), Math.sin(a)] });
  });
  const of = places.map((q) => q.kind), sets = list.map((s) => {
    const n = of.filter((k) => k === list.findIndex((t) => t.name === s.name)).length, m = new THREE.InstancedMesh(s.g, mats[s.lod], n), turn = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    s.g.setAttribute('turn', turn); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.name = `${s.name} ${s.lod}`; root.add(m); return { m, turn, n: 0 };
  });
  // Shadows: every figure in the simple form, in four quarters of the ring, seen by the still shadow maps only (see shadows.js).
  for (let k = 0; k < KINDS; k++) for (let q = 0; q < 4; q++) { const mine = places.filter((p) => p.kind === k && (p.p.x > 0 ? 1 : 0) + (p.p.z > 0 ? 2 : 0) === q); if (!mine.length) continue; const g = new THREE.BufferGeometry(), from = list[KINDS + k].g; g.setAttribute('position', from.attributes.position); g.setAttribute('normal', from.attributes.normal); g.setIndex(from.index); const m = new THREE.InstancedMesh(g, SHADE, mine.length); mine.forEach((p, i) => m.setMatrixAt(i, p.matrix)); m.computeBoundingSphere(); m.castShadow = true; m.matrixAutoUpdate = false; m.layers.set(SPARE); m.name = 'statue shadow'; root.add(m); }
  const seen = { p: new THREE.Vector3(1e6, 0, 0), q: new THREE.Quaternion() }, sorted = places.slice(), view = new THREE.Frustum(), M = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.6), near = (a, b) => a.d - b.d; let aspect = 0;
  const sort = () => {
    const moved = seen.p.distanceToSquared(camera.position) >= 0.25; if (!moved && Math.abs(seen.q.dot(camera.quaternion)) > 0.99999 && aspect === camera.aspect) return; seen.q.copy(camera.quaternion); aspect = camera.aspect;
    if (moved) { seen.p.copy(camera.position); for (const q of places) q.d = q.p.distanceToSquared(seen.p); sorted.sort(near); } for (const s of sets) s.n = 0;
    view.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    for (let i = 0; i < sorted.length; i++) { const q = sorted[i]; ball.center.set(q.p.x, q.p.y + 1, q.p.z); ball.radius = 1.6 + Math.sqrt(q.d) * 0.06; if (!view.intersectsSphere(ball)) continue; const s = sets[q.kind + (i < FINE_MOST && q.d < FINE_WITHIN * FINE_WITHIN ? 0 : KINDS)]; s.m.setMatrixAt(s.n, q.matrix); s.turn.setXY(s.n, q.turn[0], q.turn[1]); s.n++; } // with some room: the camera is one picture ahead
    for (const s of sets) { s.m.count = s.n; s.m.visible = s.n > 0; if (s.n) s.m.instanceMatrix.needsUpdate = s.turn.needsUpdate = true; }
  };
  sort(); ctx.updates.push(sort);
  // the label under the crosshair: an upright cylinder round each figure
  ctx.picks.push((ray, far) => {
    let best = null; const o = ray.origin, d = ray.direction, a = d.x * d.x + d.z * d.z; if (a < 1e-6) return null;
    for (const { p } of places) {
      const x = o.x - p.x, z = o.z - p.z, b = x * d.x + z * d.z, q = b * b - a * (x * x + z * z - 0.16); if (q < 0) continue;
      const t = (-b - Math.sqrt(q)) / a, y = o.y + d.y * t - p.y; if (t > 0 && t < far && y > -0.1 && y < 2.35) best = { distance: (far = t), part: PART.figure };
    }
    return best;
  });
}
