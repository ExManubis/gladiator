// Keeps the picture smooth on weaker machines. ?high and ?low fix the quality; without them the page measures how
// long pictures take and steps down (fix(level) holds one level, fix(null) measures again), first the number of pixels, then the size of the contact shading and the shadows near the visitor, then no contact shading.
const STEPS = [
  { pixels: 1, near: 4096, hand: 2048, contact: true, fine: 0.5 },
  { pixels: 0.85, near: 4096, hand: 2048, contact: true, fine: 0.4 },
  { pixels: 0.75, near: 2048, hand: 1024, contact: true, fine: 0.4 },
  { pixels: 0.65, near: 2048, hand: 1024, contact: false },
  { pixels: 0.5, near: 2048, hand: 1024, contact: false },
];
const SLOW = 1 / 48, FAST = 1 / 57, COUNT = 80, REST = 1500, CALM = 25; // seconds a picture; pictures per check; ms to wait after a change; good seconds before stepping up

export function makeQuality(ctx) {
  const { renderer, params } = ctx, fixed = params.has('high') ? 0 : params.has('low') ? 2 : null, full = renderer.getPixelRatio(), times = new Float32Array(COUNT), sorted = new Float32Array(COUNT), failed = new Uint8Array(STEPS.length);
  let picture = null, level = fixed ?? 0, n = 0, last = 0, ready = 0, good = 0, before = 0, tried = 0, stop = fixed !== null || params.has('still');
  const q = { get level() { return level; }, frameTime: 0, set };
  function set(l) {
    level = Math.max(0, Math.min(STEPS.length - 1, l)); const s = STEPS[level], ratio = Math.max(full * s.pixels, fixed !== null ? Math.min(1, full) : 0.5);
    if (Math.abs(renderer.getPixelRatio() - ratio) > 0.01) renderer.setPixelRatio(ratio);
    ctx.nearShadowSize?.(params.has('still') && level ? 2048 : s.near, s.hand); if (ctx.motes) ctx.motes.visible = level < 2; if (picture && s.fine) picture.fine?.(s.fine); if (picture) picture.contact = (s.contact || params.has('still')) && !params.has('noao'); n = 0; ready = performance.now() + REST;
  }
  q.fix = (l) => { if (fixed !== null) return; stop = l !== null || params.has('still'); n = good = before = tried = 0; failed.fill(0); if (l !== null || !stop) set(l ?? 0); }; // the player's choice; ?high and ?low win over it
  q.start = (p) => { picture = p; set(level); };
  q.frame = () => {
    if (stop) return; const now = performance.now(), dt = (now - last) / 1000; last = now; if (now < ready || dt > 0.4 || dt <= 0) return; // a hidden page or a pause says nothing
    times[n++] = dt; if (n < COUNT) return; n = 0; sorted.set(times); sorted.sort(); const t = (q.frameTime = sorted[COUNT >> 1]);
    // If fewer pixels do not help, the limit is elsewhere (a slow processor, or a screen that shows 30 pictures a second): take the quality back.
    if (tried && t > SLOW && t > before * 0.93) { if (++tried > 2) { stop = true; set(0); return; } } else if (tried) tried = 0;
    if (t > SLOW && level < STEPS.length - 1) { if (!tried) { before = t; tried = 1; } failed[level]++; good = 0; set(level + 1); } else if (t < FAST) { good += t * COUNT; if (good > CALM && level && failed[level - 1] < 2) { good = 0; set(level - 1); } } else good = 0;
  };
  return q;
}
