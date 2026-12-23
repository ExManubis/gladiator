// The same game in less memory, for phones: their system ends a page that takes too much. Nothing is left out and nothing gets smaller in size.
//   - pictures and the materials of the city are packed on the graphics card, see astc.js
//   - shapes of faces and muscles are kept in 16 bits a number instead of 32
//   - shadow maps have no colour, which nobody reads, see slim() in shadows.js
//   - copies in ordinary memory go once the graphics card has the thing itself
// Only with WebGPU. A computer does none of this.
import { DataUtils, FloatType, HalfFloatType } from 'three/webgpu';
import { canPack, pack } from './astc.js';

export const lean = { on: false, pictures: 0, saved: 0, dropped: 0 };
const forget = (t) => { const { width, height, depth, data } = t.image; lean.dropped += data?.byteLength ?? 0; t.source.data = { width, height, depth, data: null }; };
const isShape = (t) => t.isDataArrayTexture && t.type === FloatType && t.image.width === 4096 && !t.name; // as three.js makes them for morph targets
const half = (a) => { const o = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) if (a[i] !== 0) o[i] = DataUtils.toHalfFloat(a[i]); return o; };

// Once the renderer is there. texture.still: made of numbers and never changed, may be packed too.
export function beLean(renderer, phone) {
  const { backend, info } = renderer; if (!phone || !backend.isWebGPUBackend) return; lean.on = true;
  const create = backend.createTexture.bind(backend), update = backend.updateTexture.bind(backend), mips = backend.generateMipmaps.bind(backend), count = info.createTexture.bind(info), packs = canPack(backend.device);
  backend.createTexture = (t, options) => { if (!t.isRenderTargetTexture && t.image?.data && isShape(t)) { t.image.data = half(t.image.data); t.type = HalfFloatType; t.shape = true; } create(t, options); };
  backend.updateTexture = (t, options) => { update(t, options); if (t.shape) forget(t); };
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
