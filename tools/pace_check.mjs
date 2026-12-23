// Is the calm rate even? node tools/pace_check.mjs   Screens of several rates, with trembling clocks and missed calls.
import { pacer } from '../src/pace.js'; let bad = 0, r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
for (const [hz, want] of [[60, 60], [75, 75], [120, 60], [144, 48], [165, 55], [240, 60]]) for (const miss of [0, 0.02]) {
  const p = pacer(60), out = []; let k = 0; for (let i = 0; i < hz * 20; i++) { k += rnd() < miss ? 2 : 1; const t = 1000 + (k * 1000) / hz + (rnd() - 0.5) * 0.3; if (p.due(t) && i > hz) out.push(t); }
  const g = out.slice(1).map((t, i) => t - out[i]), rate = (1000 * g.length) / (out.at(-1) - out[0]), odd = g.filter((d) => Math.abs(d - 1000 / want) > 1).length / g.length, ok = Math.abs(rate - want) < (miss ? 3 : 0.2) && odd <= miss * 4; bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} screen ${hz}, ${miss * 100} % missed: ${rate.toFixed(1)} a second, ${(odd * 100).toFixed(1)} % of the gaps uneven, longest ${Math.max(...g).toFixed(1)} ms`);
}
const p = pacer(0); let n = 0; for (let i = 0; i < 1200; i++) n += p.due((i * 1000) / 120); if (n !== 1200) bad++; console.log(`no limit: ${n} of 1200 drawn`); process.exitCode = bad ? 1 : 0;
