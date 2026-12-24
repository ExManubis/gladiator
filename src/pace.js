// A calm rate: at most `most` pictures a second, evenly spaced. The browser calls once for each picture of the screen. On a screen of 120 every second call is drawn, on one of 240 every fourth:
// always the same number of calls apart, because leaving calls out by the clock alone would give 8, 25, 17 ms and look worse than either rate. Screens up to 90 are left alone.
// Whatever moves is told how much time has passed since the last picture drawn, so the game runs at the same speed at any rate.
const LAST = 48; // calls remembered to learn how fast the screen is
export function pacer(most = 60) {
  const gaps = new Float64Array(LAST), sorted = new Float64Array(LAST); let n = 0, before = 0, drawn = -1e9, beat = 0;
  const p = { most, beat: () => beat, // beat: milliseconds between two calls
    due(t) { // true: draw now
      const d = t - before; before = t; if (d > 2 && d < 60) { gaps[n++ % LAST] = d; if (n >= 6 && (n < LAST || n % 12 === 0)) { const k = Math.min(n, LAST); sorted.set(gaps); sorted.subarray(0, k).sort(); beat = sorted[Math.floor(k * 0.4)]; } } // not the average: heavy pictures miss calls
      if (p.most > 0 && beat > 0 && beat < 1000 / 90) { const step = Math.ceil(1000 / p.most / beat - 0.25); if (t - drawn < (step - 0.5) * beat) return false; } drawn = t; return true;
    } }; return p;
}

// Timings from the last 180 presented frames. Draw measures CPU submission,
// not completion on the GPU. Keep this sampler dormant outside the P overlay.
export function timings(limit = 180) {
  let last, next = 0;
  const samples = [];
  return {
    clear() { samples.length = next = 0; last = undefined; },
    add(now, update, draw) {
      const ms = now - last;
      last = now;
      if (!(ms > 0) || ms > 5000) return;
      samples[next] = { ms, update, draw };
      next = (next + 1) % limit;
    },
    report() {
      const n = samples.length;
      if (!n) return null;
      const avg = key => samples.reduce((s, f) => s + f[key], 0) / n;
      const gaps = samples.map(f => f.ms).sort((a, b) => a - b);
      return { n, fps: 1000 / avg('ms'), median: gaps[Math.ceil(n / 2) - 1],
        p95: gaps[Math.ceil(n * .95) - 1], worst: gaps.at(-1), update: avg('update'), draw: avg('draw') };
    }
  };
}
