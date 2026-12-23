// Every file of the page is read through here. Unpacked (npm start) each file is fetched by itself. In dist, made by
// tools/pack.js, the data files lie in a few archives and pictures and sounds by themselves: assets/index.json says where
// each one is, and every archive or file is fetched once.
//   getFile('assets/sky.bin')          a Response, as from fetch: .arrayBuffer() .json() .blob() .body
//   loadPicture('assets/tuff.jpg')     a texture that fills itself; set flipY, wrapS and so on directly after the call
//   new PictureLoader()                the same with .load and .loadAsync, in place of THREE.TextureLoader
// Pictures are decoded with createImageBitmap, never through an object URL, so that a strict content policy allows it.
import { Texture } from 'three';

const PACKED = typeof document !== 'undefined' && document.documentElement.dataset.packed !== undefined;
const ROOT = new URL('../', import.meta.url).href, TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json', mp3: 'audio/mpeg' };
const archives = new Map(), used = new Set(); let index = null;
export const progress = { bytes: 0, files: 0, waiting: 0, failed: [], change: null }, filesUsed = used;

export const nameOf = (path) => { const s = String(path).split(/[?#]/)[0], i = s.lastIndexOf('assets/'); return i < 0 ? s : s.slice(i); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function download(path) { // three tries, then the caller hears of it
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(ROOT + path); if (!r.ok) throw new Error(`${path}: ${r.status}`); if (!r.body?.getReader) { const b = await r.blob(); progress.bytes += b.size; return b; }
      const reader = r.body.getReader(), parts = []; let got = 0; try { for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; progress.bytes += value.length; progress.change?.(); } } catch (e) { progress.bytes -= got; throw e; } return new Blob(parts);
    } catch (e) { if (n > 1) throw e; await wait(400 * (n + 1)); }
  }
}
const archive = (name) => { if (!archives.has(name)) archives.set(name, download(name).catch((e) => { archives.delete(name); throw e; })); return archives.get(name); };

export const letArchivesGo = () => archives.clear(); // a file that is wanted later brings its archive once more, from the browser's store
export async function getFile(path) {
  const name = nameOf(path), type = TYPES[name.split('.').pop()] ?? 'application/octet-stream'; used.add(name); progress.waiting++;
  try {
    let blob; if (PACKED) { const at = (index ??= await (index_ ??= download('assets/index.json').then((b) => b.text()).then(JSON.parse)))[name]; if (!at) throw new Error(`${name}: not in the archives`); blob = (await archive(at[0])).slice(at[1], at[1] + at[2]); } else blob = await download(name);
    progress.files++; return new Response(new Blob([blob], { type }), { headers: { 'content-type': type } });
  } catch (e) { progress.failed.push(name); throw e; } finally { progress.waiting--; progress.change?.(); }
}
let index_ = null;

export async function getBitmap(path, options = {}) { return createImageBitmap(await (await getFile(path)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...options }); }

// Starts all downloads at once, the ones that are needed first at the front of the line.
export async function prefetch() { if (!PACKED) return; try { index ??= await (index_ ??= download('assets/index.json').then((b) => b.text()).then(JSON.parse)); progress.total = index['']?.total ?? 0; for (const a of index['']?.first ?? []) archive(a).catch(() => {}); } catch { /* the first file that is asked for tells what is wrong */ } }

const free = []; // pictures whose copy in ordinary memory can go once the graphics card has them
// Unpacked pictures are large: 90 MB for one of 4096 x 4096. So only a few are unpacked at a time, and each goes to the graphics card at once and is closed.
// All of them together took 1.4 GB while the page loaded, and phones end a page for that.
//   sendWith(fn)   main.js, once the renderer is there: fn(texture) sends it to the graphics card, and may return a promise: the next picture waits for it
//   texture.hold   somebody still reads the picture: it is sent, and closed when letGo(texture) is called
let send = null; const ATONCE = 2, queue = []; let busy = 0; export const sent = { bytes: 0, pictures: 0 };
export const sendWith = (fn) => { send = fn; };
const turn = () => { while (busy < ATONCE && queue.length) { busy++; queue.shift()(); } }, myTurn = () => new Promise((r) => { queue.push(r); turn(); }), next = () => { busy--; turn(); };
function closeUp(t) { const b = t.image; if (!b?.close || t.keep || t.hold) return; const size = { width: b.width, height: b.height }; b.close(); t.source.data = size; const i = free.indexOf(t); if (i >= 0) free.splice(i, 1); }
async function hand(t) { if (!send || t.keep || !t.image) return; if (small?.(t)) t.small = await createImageBitmap(t.image, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: 128, resizeHeight: 128 }).catch(() => null); let done; try { done = send(t); sent.pictures++; sent.bytes += t.image.width * t.image.height * 16 / 3; } catch (e) { console.warn('Not sent early:', t.name, e?.message); return; } t.sent = true; closeUp(t); await done; }
// For lean.js: a picture that rests is a small one, again() brings the whole one back from its file.
let small = null; export const keepSmall = (which) => { small = which; };
export function rest(t) { if (!t.small || !t.sent) return false; t.dispose(); t.source.data = t.small; t.needsUpdate = true; t.rests = true; return true; }
export async function again(t) {
  const blob = await (await getFile(t.path)).blob(); await myTurn();
  try { const b = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: t.turned ? 'flipY' : 'from-image' }); t.dispose(); t.source.data = b; t.needsUpdate = true; t.rests = false; const done = send(t); closeUp(t); await done; } finally { next(); }
}
export const letGo = (t) => { t.hold = false; if (t.sent) closeUp(t); };
export function loadPicture(path, done, failed) {
  const t = new Texture(); t.name = nameOf(path).split('/').pop();
  t.path = nameOf(path); t.ready = getFile(path).then((r) => r.blob()).then(async (blob) => {
    await myTurn(); let waits = true; try {
    // Bitmaps cannot be turned while they are sent to the graphics card in every browser, so they are turned here.
    const flip = t.flipY; t.turned = flip; t.image = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'from-image' }); t.flipY = false; t.needsUpdate = true; t.generateMipmaps ??= true;
    free.push(t); done?.(t); waits = false; setTimeout(() => hand(t).finally(next)); return t; // a moment later: who waited for it may still set its colours
    } finally { if (waits) next(); }
  }).catch((e) => { console.error('Picture left out:', e?.message ?? e); failed?.(e); return t; });
  return t;
}
export const freeLater = (t) => { free.push(t); setTimeout(() => hand(t)); return t; };
export class PictureLoader {
  load(path, done, _, failed) { return loadPicture(path, done, failed); }
  loadAsync(path) { return new Promise((ok, no) => loadPicture(path, ok, no)); }
}
// Closes the bitmaps that `isUploaded` says are on the graphics card. A picture that is disposed of and drawn again needs its bitmap: set texture.keep.
export function freePictures(isUploaded) {
  let n = 0; for (let i = free.length - 1; i >= 0; i--) { const t = free[i], b = t.image; if (t.keep) { free.splice(i, 1); continue; } if (!b || t.hold || !isUploaded(t)) continue; n += b.width * b.height * 4; const size = { width: b.width, height: b.height }; b.close?.(); t.source.data = size; free.splice(i, 1); } return n;
}
