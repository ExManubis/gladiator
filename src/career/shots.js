// The pictures of the career behind its screens. src/ui/stage.js builds them, what each number means stands there. S  all of it is made by eye.
// eve: the other man alone on the evening before, half in the light of a lamp, as far away as three tables. won, lost: he himself, back below the sand. free: the wooden sword at his feet, on the sand by day.
// Men stand left of the words, which begin at 54.5 % of the width.
const FIRE = [1, 0.62, 0.3], COOL = [0.7, 0.8, 1];
export const CAREER = { // bare: without arms; open: without his helmet; toSun: degrees between the sun and the place of the camera
  eve: { at: [-35.6, 0.5], dir: 90, bare: true, open: true, men: [['foe', 0, 0, 30, 'stand', [1.8, 1.2, 2.2]]], cam: [0, 1.12, 4.7, 0, 28], cx: 0.3, push: 0.05, light: 1.1, lamps: [[-1.0, 1.95, 0.75, 9, FIRE, 3.2], [2.6, 3.4, -1.9, 2.4, FIRE, 6]] },
  won: { at: [-35.4, 1.2], dir: 90, open: true, men: [['man', 0, 0, 26, 'lower', [0.3, 1.6, 4]]], cam: [0, 1.33, 2.5, 0, 32], cx: 0.3, push: 0.06, light: 1.1, lamps: [[-0.7, 2.3, 1.3, 12, FIRE, 3.2], [0.8, 2.2, -0.9, 3, FIRE, 1.9], [2.6, 3.8, -2, 6, FIRE, 8]] },
  lost: { at: [-35.4, 1.2], dir: 90, bare: true, open: true, men: [['man', 0, 0, 58, 'tired', [1.4, 0.3, 1.2]]], cam: [0, 1.12, 3.3, 0, 32], cx: 0.3, push: 0.04, light: 0.95, lamps: [[1.1, 1.8, 0.5, 6, FIRE, 2.8], [-1.2, 2.4, -0.6, 1.6, COOL, 3], [2.6, 3.4, -2, 2, FIRE, 6]] },
  free: { sand: true, bare: true, open: true, at: [-7, -1.5], toSun: 62, men: [['man', 0.1, -1.1, 6, 'stand', [-0.1, 0.1, 0.7]]], sword: [-0.2, 0.4, 66], cam: [0, 0.8, 3, 0, 38], cx: 0.3, push: 0.05, light: 0.14, lamps: [] },
};
export const inCareer = (look) => Object.hasOwn(CAREER, look);

// The wooden sword that is sent down to him. Its form is not known: a staff or a sword of wood; here a plain sword (S)
let sword = null;
export function woodenSword(THREE) {
  if (sword) return sword; const m = new THREE.MeshStandardNodeMaterial({ color: 0x9a7248, roughness: 0.82, metalness: 0 }), g = (sword = new THREE.Group());
  const s = new THREE.Shape([[-0.026, 0], [0.026, 0], [0.024, 0.2], [0.027, 0.38], [0, 0.5], [-0.027, 0.38], [-0.024, 0.2]].map(([x, y]) => new THREE.Vector2(x, y))), part = (geo, y, turn = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.rotation.z = turn; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  part(new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 }), 0).position.z = -0.003; part(new THREE.CapsuleGeometry(0.017, 0.05, 6, 12), -0.012, Math.PI / 2); part(new THREE.CylinderGeometry(0.0135, 0.0155, 0.1, 14), -0.07); part(new THREE.SphereGeometry(0.026, 16, 12), -0.138); g.name = 'wooden sword'; return g;
}
export function laySword(ctx, now, [right, towards, turn]) { const g = woodenSword(ctx.THREE), [x, z] = now.to(right, towards); g.position.set(x, now.floor + 0.012, z); g.rotation.set(-Math.PI / 2 + 0.02, 0, now.a + (turn * Math.PI) / 180, 'YXZ'); ctx.scene.add(g); return g; }
// His helmet is off, and his hair is seen. Made small, because its visibility belongs to hero.js
export function bareHead(hero, on) { const { nodes, b } = hero; if (!nodes?.helmet || !b?.hair) return; for (const k of ['helmet', 'crest', 'helmet_q', 'crest_q']) nodes[k]?.traverse((o) => { o.userData.whole ??= o.scale.clone(); o.scale.copy(o.userData.whole).multiplyScalar(on ? 1e-4 : 1); o.updateMatrix(); }); b.hair.visible = on; }
