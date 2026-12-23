// The same game in less memory, for phones: their system ends a page that takes too much. Nothing is left out and nothing gets smaller in size.
//   - pictures and the materials of the city are packed on the graphics card, see astc.js
//   - shapes of faces and muscles are kept in 16 bits a number instead of 32
//   - shadow maps have no colour, which nobody reads, and 16 bits of depth over a shorter way, see shadows.js
//   - directions of stone surfaces are kept in 8 bits a number, lists of corners in 16 where that is enough
//   - gear and statues that nobody has seen for a while rest as small pictures, and come back when they are drawn again
//   - copies in ordinary memory go once the graphics card has the thing itself
//   - sounds are unpacked at 32000 numbers a second, those of the streets and the cellar when one walks there, see sound.js
// All but the last only with WebGPU. A computer does none of this.
import { BufferAttribute, DataUtils, FloatType, HalfFloatType } from 'three/webgpu';
import { again, keepSmall, rest } from './assets.js';
import { canPack, pack } from './astc.js';

export const lean = { phone: false, on: false, pictures: 0, saved: 0, dropped: 0, resting: 0 };
const forget = (t) => { const { width, height, depth, data } = t.image; lean.dropped += data?.byteLength ?? 0; t.source.data = { width, height, depth, data: null }; };
const isShape = (t) => t.isDataArrayTexture && t.type === FloatType && t.image.width === 4096 && !t.name; // as three.js makes them for morph targets
const half = (a) => { const o = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) if (a[i] !== 0) o[i] = DataUtils.toHalfFloat(a[i]); return o; };

// Once the renderer is there. texture.still: made of numbers and never changed, may be packed too. texture.once: never changed, but its numbers must stay as they are.
export function beLean(renderer, phone) {
  const { backend, info } = renderer; lean.phone = phone; if (!phone || !backend.isWebGPUBackend) return; lean.on = true; keepSmall((t) => RESTS.test(t.path ?? ''));
  const create = backend.createTexture.bind(backend), update = backend.updateTexture.bind(backend), mips = backend.generateMipmaps.bind(backend), count = info.createTexture.bind(info), packs = canPack(backend.device);
  backend.createTexture = (t, options) => { if (!t.isRenderTargetTexture && t.image?.data && isShape(t)) { t.image.data = half(t.image.data); t.type = HalfFloatType; t.shape = true; } create(t, options); };
  backend.updateTexture = (t, options) => { update(t, options); if (t.shape || t.once) forget(t); };
  // Packed as soon as all levels are there, before anything is drawn with it.
  backend.generateMipmaps = (t, ...more) => {
    mips(t, ...more); if (!packs || t.isRenderTargetTexture || !(t.still || t.image instanceof ImageBitmap)) return; const data = backend.get(t), old = data.texture, made = old && pack(backend.device, old); if (!made) return;
    data.texture = made; data.format = data.textureDescriptorGPU.format = made.format; data.packed = true; old.destroy(); if (t.still) forget(t);
  };
  info.createTexture = (t) => { count(t); if (!backend.get(t).packed) return; const size = info.memoryMap.get(t), saved = size * 0.75; info.memoryMap.set(t, size - saved); info.memory.total -= saved; info.memory.texturesSize -= saved; lean.pictures++; lean.saved += saved; };
}
// For sendWith in assets.js. The promise is done when the graphics card is, so that no more than two unpacked pictures wait in its memory.
export const sender = (renderer) => (t) => { renderer.initTexture(t); return lean.on ? renderer.backend.device.queue.onSubmittedWorkDone() : undefined; };

// The shapes of the building: once drawn, only the graphics card needs them. Where one can walk is kept elsewhere.
export function dropShapes(renderer, meshes) {
  if (!lean.on) return; for (const m of meshes) { m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
    for (const a of [...Object.values(m.geometry.attributes), m.geometry.index]) if (a?.array?.length && !a.isInterleavedBufferAttribute && renderer.backend.get(a).buffer) { lean.dropped += a.array.byteLength; a.array = new a.array.constructor(0); } }
}

// Before the first picture: the same shapes with smaller numbers. Men are left alone, their skins are read and cut elsewhere.
export function smallShapes(scene) {
  if (!lean.on) return; const seen = new Map(), swap = (a, make) => { if (!seen.has(a)) seen.set(a, make(a)); return seen.get(a); };
  scene.traverse((o) => {
    const g = o.geometry; if (!o.isMesh || o.isSkinnedMesh || !g || Object.keys(g.morphAttributes).length) return; const n = g.attributes.normal, i = g.index;
    if (n?.isBufferAttribute && !n.isInstancedBufferAttribute && n.array.constructor === Float32Array && n.itemSize === 3 && n.array.byteLength > 2e5) g.setAttribute('normal', swap(n, () => { const s = n.array, a = new Int8Array(n.count * 4); for (let k = 0; k < n.count; k++) for (let c = 0; c < 3; c++) a[k * 4 + c] = Math.round(Math.max(-1, Math.min(1, s[k * 3 + c])) * 127); return new BufferAttribute(a, 4, true); }));
    if (i?.array.constructor === Uint32Array && i.array.byteLength > 2e5 && g.attributes.position.count < 65535) g.setIndex(swap(i, () => new BufferAttribute(new Uint16Array(i.array), 1)));
  });
}

// What nobody has seen for REST seconds rests as a small picture. It is noticed when it is drawn again and comes back within a moment.
const REST = 10, RESTS = /^assets\/(hero\/(?!skin_)|statues\/)/;
export function letRest(renderer) {
  if (!lean.on) return; const known = renderer._textures, get = known.get.bind(known), all = new Set(); let now = performance.now(), drawn = now;
  known.get = (t) => { if (t.path !== undefined && t.sent) { t.seen = drawn = now; if (t.rests && !t.wakes) { t.wakes = true; lean.resting--; again(t).finally(() => { t.wakes = false; }); } else if (!t.rests && RESTS.test(t.path)) all.add(t); } return get(t); };
  setInterval(() => { now = performance.now(); for (const t of all) if (!t.wakes && !t.hold && drawn - t.seen > REST * 1000) { all.delete(t); if (rest(t)) lean.resting++; return; } }, 250);
}
