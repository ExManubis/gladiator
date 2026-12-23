// A still sun shadow map for the square, the first streets and the monuments round it. The maps in shadows.js cover the
// amphitheatre and the visitor's surroundings only. Drawn once from copies of the city meshes that no other view sees.
import * as THREE from 'three/webgpu';
import { slim } from '../shadows.js';
import { Fn, float, max, mix, normalWorldGeometry, positionWorld, shadow, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';

export const CASTERS = 6, HALF = 172, CENTRE = [-4, 6, 6]; // layer of the copies; half size of the map and its middle, metres
const soft = ({ depthTexture, shadowCoord, shadow: s }) => { const t = 1 / s.mapSize.width, at = (x, y) => texture(depthTexture, shadowCoord.xy.add(vec2(x * t, y * t))).compare(shadowCoord.z); return at(0, 0).mul(4).add(at(-1, 0).add(at(1, 0), at(0, -1), at(0, 1)).mul(2)).add(at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)).div(16); };

class Once extends THREE.ShadowBaseNode {
  static get type() { return 'CityShadow'; }
  constructor(light, node) { super(light); this.node = node; }
  updateBefore() { /* the node inside draws itself */ }
  setup(builder) { return Fn(() => { this.setupShadowPosition(builder); return float(this.node); })(); }
}

// Returns { sun, inside }: 1 in the sun, 0 in shade; and how far the map can be trusted at this spot.
export function citySun(dir, size) {
  const o = new THREE.Object3D(); o.isLight = false; o.castShadow = true; o.target = new THREE.Object3D(); const s = (o.shadow = new THREE.DirectionalLight().shadow); s.mapSize.set(size, size); Object.assign(s.camera, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 10, far: 700 });
  s.bias = -0.00008; s.normalBias = 0.09; s.filterNode = soft; s.autoUpdate = false; s.needsUpdate = true; s.camera.layers.set(CASTERS);
  const slope = normalWorldGeometry.dot(vec3(dir.x, dir.y, dir.z)).abs().clamp(0.12, 1); s.biasNode = slope.mul(slope).oneMinus().sqrt().div(slope).mul(((2 * HALF) / size) * 1.1).add(0.05).div(-690);
  const c = new THREE.Vector3(...CENTRE); o.target.position.copy(c); o.position.copy(c).addScaledVector(dir, 350); o.target.updateMatrixWorld(); o.updateMatrixWorld();
  const M = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); M.extractBasis(X, Y, Z);
  const p = positionWorld.sub(uniform(c)), edge = max(p.dot(uniform(X)).abs(), p.dot(uniform(Y)).abs());
  const inner = slim(shadow(o, s), false); // its own setup would ask the material for receivedShadowNode again, and so on without end
  inner.setup = (builder) => Fn(() => { inner.setupShadowPosition(builder); return (inner._node ??= inner.setupShadow(builder)); })();
  const node = new Once(o, inner); return { node: () => node, inside: smoothstep(HALF - 2, HALF - 14, edge), redraw: () => { s.needsUpdate = true; } };
}
export const lit = (map, elsewhere) => mix(elsewhere, float(map.node()), map.inside);
