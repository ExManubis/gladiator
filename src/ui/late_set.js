// What stands and flies in the late light behind the title and the choice: the painted name in the air over the sand, dust that the wind drives over the ground, and glints in the sun.
// The two pictures themselves are here too. What each number means stands in stage.js; what `late` may hold, in src/late.js (up: height of the sun in degrees, side: degrees to the left of the middle of the picture).
import { mix, mrt, texture, uniform, vec3, vec4, uv, attribute, smoothstep } from 'three/tsl';
import { paintWord } from './letters.js';

const COLD = [0.55, 0.72, 1], GOLD = [1, 0.66, 0.34];
export const LATE_SHOTS = {
  man: { sand: true, at: [-14, 0], toSun: 180, men: [['murmillo', 0, 0, 205, 'guard', [-0.8, 1.5, -8]], ['thraex', -4.1, -11, 20, 'guard', [0, 1.6, 4]]], cam: [0, 0.8, 2.15, 7, 42], cx: 0.78, push: 0.06, light: 0.22,
    late: { up: 11, side: 10, thick: 0.019, dusk: [0.16, 0.15, 0.16] }, name: { at: [-2.75, 3.35, -5], tall: 2.15 }, dust: 1, lamps: [[-1.6, 2.2, 1.6, 8, COLD, 5], [1.0, 2.1, -0.9, 80, GOLD, 4], [-0.9, 2.3, -0.8, 60, GOLD, 4]] },
  choose: { sand: true, at: [-14, 0], toSun: 180, foot: 0.3, men: [['man', -1.04, 0, 98, 'guard', [1.6, 1.6, 0.3]], ['foe', 1.04, 0, -60, 'guard', [-1.6, 1.6, 0.5]]],
    as: { man: { thraex: ['guard', 90], secutor: ['guard', 104], retiarius: ['guard', 66] }, foe: { murmillo: ['show', -44, -0.4], secutor: ['show', -44, -0.4], retiarius: ['guard', -48] } }, // each kind so that his face, his chest and his weapon are seen past the shield
    cam: [0, 1.03, 2.32, -6, 42], cx: 0.5, push: 0.04, light: 0.22,
    late: { up: 7.5, side: 0 }, dust: 0.8, lamps: [[-0.5, 2, 1.8, 11, COLD, 4], [0.5, 2, 1.8, 11, COLD, 4], [-1.9, 2, -0.7, 80, GOLD, 4], [1.9, 2, -0.7, 80, GOLD, 4]] },
};

const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function puff() { // a soft ragged cloud, white with its own transparency
  const n = 256, c = document.createElement('canvas'), R = dice(5); c.width = c.height = n; const g = c.getContext('2d');
  for (let i = 0; i < 90; i++) { const a = R() * 6.3, d = R() ** 0.7 * 78, r = 14 + R() * 42, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.8, G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, `rgb(255 255 255/${0.05 + R() * 0.1})`); G.addColorStop(1, 'rgb(255 255 255/0)'); g.fillStyle = G; g.fillRect(0, 0, n, n); }
  g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(128, 128, 30, 128, 128, 126); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgb(0 0 0/0)'); g.fillStyle = m; g.fillRect(0, 0, n, n); return c;
}
export function lateSet(ctx) {
  const { THREE, scene, camera } = ctx, root = new THREE.Group(), tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, clear = mrt({ share: vec4(0) }); root.name = 'late light'; root.visible = false; scene.add(root);
  const make = (o) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...o }); m.mrtNode = clear; return m; };
  // the name
  const halo = (c) => { const o = document.createElement('canvas'), k = 40; o.width = c.width + 2 * k; o.height = c.height + 2 * k; const g = o.getContext('2d'); g.shadowColor = 'rgb(20 9 3/.8)'; g.shadowBlur = 34; g.drawImage(c, k, k); g.shadowBlur = 6; g.shadowOffsetX = -5; g.shadowOffsetY = 7; g.shadowColor = 'rgb(44 14 5/.95)'; g.drawImage(c, k, k); return o; }; // a soft dark edge, so that the letters hold before bright air
  const word = tex(halo(paintWord('COLOSSEUM', 640, { fat: 1.5, wear: 0.55, gap: 40, ink: ['#f7ecd6', '#fff6e4', '#efdcbb', '#cfae7f', 'rgb(255 255 255)', 'rgb(120 74 34)', 'rgb(110 64 26)'] }))), glow = uniform(3.2), name = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), make({ depthWrite: true, alphaTest: 0.4 })); name.material.mrtNode = mrt({ share: vec4(0, 0.5, 0.5, 1) }); // it lies before the seats: their share of soft light must not show through
  { const c = texture(word, uv()); name.material.colorNode = c.rgb.mul(mix(vec3(0.92, 0.66, 0.44), vec3(1, 0.95, 0.86), smoothstep(0.08, 0.75, uv().y))).mul(glow); name.material.opacityNode = c.a; } name.renderOrder = 4; root.add(name);
  // dust: broad low veils and small glints
  const R = dice(9), VEILS = 34, SPECKS = 150, cloud = tex(puff()), quad = new THREE.PlaneGeometry(1, 1), light = uniform(1.5), dust = new THREE.InstancedMesh(quad, make({}), VEILS), specks = new THREE.InstancedMesh(quad.clone(), make({ blending: THREE.AdditiveBlending }), SPECKS);
  dust.material.colorNode = vec3(1.25, 0.8, 0.44).mul(light); const fade = new THREE.InstancedBufferAttribute(new Float32Array(VEILS), 1); dust.geometry.setAttribute('fade', fade); dust.material.opacityNode = texture(cloud, uv()).a.mul(attribute('fade', 'float')); 
  specks.material.colorNode = vec3(9, 5.2, 2.2); specks.material.opacityNode = smoothstep(0.5, 0.05, uv().sub(0.5).length()).mul(0.8);
  for (const m of [dust, specks]) { m.frustumCulled = false; m.renderOrder = 5; root.add(m); }
  const V = Array.from({ length: VEILS }, () => [R(), R(), R(), R(), R()]), S = Array.from({ length: SPECKS }, () => [R(), R(), R(), R(), R()]), M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1); let shot = null, set = null;
  return { root, name, glow, light, specks, dust,
    show(now, o) { shot = o; set = now; root.visible = true; name.visible = !!o.name; document.body.classList.toggle('named', !!o.name); if (o.name) { const [x, y, z] = o.name.at, at = now.to(x, z), k = word.image.width / word.image.height; name.position.set(at[0], now.floor + y, at[1]); name.scale.set(o.name.tall * k, o.name.tall, 1); name.rotation.set(0, now.a, 0); } },
    hide() { root.visible = false; },
    move(t, quiet) { // the wind blows to the right
      if (!shot) return; const T = quiet ? 3 : t + 3, much = shot.dust ?? 1;
      V.forEach(([a, b, c, d, e], i) => { const deep = -9 + 10.6 * b, wide = 9 - deep * 1.1, u = (a + T * (0.012 + 0.02 * c)) % 1, x = (u * 2 - 1) * wide, w = 2.2 + 3.4 * d - deep * 0.18, at = set.to(x, deep); p.set(at[0], set.floor + 0.1 + (0.16 + 0.35 * e) * w * 0.32, at[1]); s.set(w * (1.3 + c), w * (0.3 + 0.25 * e), 1); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), set.a); q.multiply(roll.setFromAxisAngle(Z, 0.12 * Math.sin(T * 0.2 + i))); dust.setMatrixAt(i, M.compose(p, q, s)); fade.array[i] = much * Math.sin(Math.PI * u) ** 0.6 * (deep > 0.4 ? 0.3 : 0.62); });
      S.forEach(([a, b, c, d, e], i) => { const deep = 1.6 - 6 * b, u = (a + T * (0.02 + 0.05 * c)) % 1, x = (u * 2 - 1) * (4 - deep), h = 0.05 + 2.8 * d * d + 0.12 * Math.sin(T * (0.6 + e) + i), at = set.to(x, deep), z = (0.004 + 0.011 * e * e) * (0.4 + 0.6 * Math.abs(Math.sin(T * (1 + c * 2) + i * 2))); p.set(at[0], set.floor + h, at[1]); s.setScalar(z); specks.setMatrixAt(i, M.compose(p, camera.quaternion, s)); });
      dust.instanceMatrix.needsUpdate = specks.instanceMatrix.needsUpdate = fade.needsUpdate = true;
    } };
}
