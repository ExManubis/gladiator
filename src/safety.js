// Keeps the page from ending black. WebGPU is young: if it fails (device lost, a pipeline that will not compile, an error
// while drawing, a black picture), the page loads once more with #webgl, which uses WebGL 2, and says so in one sentence.
// There is no loop: with #webgl set there is nothing left to fall back to, and the visitor gets a sentence instead.
import * as THREE from 'three/webgpu';

const $ = (id) => document.getElementById(id), MARK = 'colosseum-webgl'; // kept in window.name, because storage may be closed to a page in a frame
export const params = new URLSearchParams(location.search); for (const f of location.hash.slice(1).split(',')) if (f && !params.has(f)) params.set(f, '');
let came = false; try { came = window.name === MARK; window.name = ''; } catch { /* not allowed here */ } if (came) params.set('webgl', '');
const lasts = (ms) => new Promise((r) => setTimeout(r, ms));

export const state = { failed: null, errors: 0, ready: false, webgpu: false };
export function tell(text, seconds = 0) { const n = $('notice'); if (!n) return; n.textContent = text; n.hidden = !text; clearTimeout(tell.timer); if (seconds) tell.timer = setTimeout(() => { n.hidden = true; }, seconds * 1000); }
if (came) tell('Your browser could not draw this with WebGPU, so it now uses WebGL 2.', 12);

export function fallBack(why, { small = false } = {}) {
  if (state.failed) return; state.failed = String(why).slice(0, 400); console.warn('Changing to WebGL 2:', state.failed);
  if (params.has('stay')) return; // for tests
  if (!state.webgpu || came) { tell('The picture has stopped. Please load the page again.'); return; }
  try { window.name = MARK; } catch { /* the address says it too */ } try { location.hash = small ? 'webgl,low' : 'webgl'; location.reload(); } catch { tell('The picture has stopped. Please load the page again.'); }
}

// Ask for all the room this graphics card has, not only for the smallest that WebGPU promises.
const WANT = ['maxTextureDimension2D', 'maxTextureArrayLayers', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxUniformBuffersPerShaderStage', 'maxUniformBufferBindingSize', 'maxVertexBuffers', 'maxVertexAttributes', 'maxVertexBufferArrayStride', 'maxInterStageShaderVariables', 'maxColorAttachmentBytesPerSample', 'maxBufferSize', 'maxBindingsPerBindGroup'];
export async function limits() {
  if (params.has('webgl') || params.has('least') || !navigator.gpu) return {}; // ?least: only what every WebGPU device has, to test against
  try { const a = await Promise.race([navigator.gpu.requestAdapter({ powerPreference: 'high-performance', featureLevel: 'compatibility' }), lasts(8000)]), l = {}; if (a) for (const k of WANT) if (typeof a.limits[k] === 'number') l[k] = a.limits[k]; return l; } catch { return {}; }
}

export function watch(renderer) {
  state.webgpu = renderer.backend.isWebGPUBackend === true;
  // three.js reports a pipeline that will not compile only through its own console
  THREE.setConsoleFunction((type, message, ...more) => { console[type](message, ...more); if (type === 'error' && state.webgpu && /pipeline creation failed/i.test(message)) fallBack(message); });
  const lost = renderer.onDeviceLost.bind(renderer), wrong = renderer.onError.bind(renderer);
  renderer.onDeviceLost = (i) => { lost(i); if (state.webgpu) fallBack(`device lost: ${i.message}`, { small: true }); else tell('The picture has stopped. Please load the page again.'); };
  renderer.onError = (i) => { wrong(i); state.errors++; if (!state.webgpu) return; const memory = /OutOfMemory/.test(i.type); if (memory || !state.ready || state.errors > 2) fallBack(`${i.type}: ${i.message}`, { small: memory }); }; // before the first picture one error is enough, later three
}
// Waits until the graphics card has done everything it was given. False if it did not answer.
export async function done(renderer, seconds = 60) { const q = renderer.backend.device?.queue; if (!q) return true; return Promise.race([q.onSubmittedWorkDone().then(() => true, () => false), lasts(seconds * 1000).then(() => false)]); }

// Is anything to be seen? Must be called in the same turn as the drawing.
function lit(canvas) { const c = document.createElement('canvas'); c.width = 48; c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(canvas, 0, 0, 48, 32); const d = x.getImageData(0, 0, 48, 32).data; let most = 0; for (let i = 0; i < d.length; i += 4) most = Math.max(most, d[i], d[i + 1], d[i + 2]); return most > 8; }
// Not every browser lets a page read a WebGPU canvas. A small white one shows whether this one does.
function readable(device) { try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('webgpu'); x.configure({ device, format: navigator.gpu.getPreferredCanvasFormat(), alphaMode: 'opaque' }); const e = device.createCommandEncoder(); e.beginRenderPass({ colorAttachments: [{ view: x.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [1, 1, 1, 1] }] }).end(); device.queue.submit([e.finish()]); const ok = lit(c); x.unconfigure(); return ok; } catch { return false; } }
// Draws and looks at the result. draw(target) draws into the canvas, or into a target. True if something is there, or if it cannot be found out.
export async function visible(renderer, draw) {
  try {
    const device = renderer.backend.device, target = device && !readable(device) ? new THREE.RenderTarget(48, 32) : null; if (!target) { draw(null); return lit(renderer.domElement); }
    draw(target); const px = await renderer.readRenderTargetPixelsAsync(target, 0, 0, 48, 32); target.dispose(); let most = 0; for (let i = 0; i < px.length; i++) if (i % 4 < 3) most = Math.max(most, px[i]); return most > 8;
  } catch (e) { console.warn('The first picture could not be looked at:', e.message); return true; }
}
