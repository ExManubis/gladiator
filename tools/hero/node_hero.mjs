// The heroes of the page in node, without pictures: src/hero.js itself, with bodies, kits and clips read as files. Used by grip_check.mjs. ROOT: another copy of the project, to compare.
import { registerHooks } from 'node:module'; import { readFile } from 'node:fs/promises';
export const ROOT = process.env.ROOT ? new URL(`file://${process.env.ROOT.replace(/\/?$/, '/')}`) : new URL('../../', import.meta.url);
const at = { three: 'three.core.js', 'three/webgpu': 'three.webgpu.js', 'three/tsl': 'three.tsl.js' };
registerHooks({ resolve: (n, from, next) => at[n] ? { url: new URL(`vendor/${at[n]}`, ROOT).href, format: 'module', shortCircuit: true } : next(n, from) });
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 4, height: 4, close() {} });
const net = globalThis.fetch; globalThis.fetch = async (u) => (String(u).startsWith('file:') ? new Response(await readFile(new URL(u))) : net(u));
export const THREE = await import(new URL('vendor/three.webgpu.js', ROOT)), { makeHero } = await import(new URL('src/hero.js', ROOT)), { Moves, HeroMan, useMoves, loadMoves } = await import(new URL('src/hero_moves.js', ROOT)), moves = await loadMoves(); useMoves(moves); void Moves; void HeroMan;
// puts him into a moment of a clip, as kit_view.js does
export const pose = (h, name, t = 0) => { const c = moves.get(name), m = h.man; Object.assign(m, { shown: true, x: 0, y: 0, z: 0, yaw: 0, look: null, now: c, ct: t }); if (m.hasShield) m.modeL = c.shield ? 1 : 0; if (m.gear?.weapon) m.modeR = c.weapon ? 1 : 0; m.cur.fill(0); m.cur[43] = c.id + 1; m.cur[44] = t; m.feet.forEach((f) => { f.on = true; f.y = 0; }); m.solve(0); h.draw(); h.root.updateMatrixWorld(true); return c; };
// all points of a mesh in the world, moved by its bones
export const points = (m, use = null) => { const P = m.geometry.attributes.position, o = new Float64Array(P.count * 3), v = new THREE.Vector3(); if (m.isSkinnedMesh) m.skeleton.update(); for (let i = 0; i < P.count; i++) { if (use && !use[i]) continue; v.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld).toArray(o, i * 3); } return o; };
