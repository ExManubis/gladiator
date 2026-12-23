# Echo recordings from the traced arrivals of rooms.js. Every arrival becomes a short burst at its own moment and side, so the
# pattern is as irregular as the building; nothing repeats evenly. rooms.bin holds 16-bit stereo at 22.05 kHz.
import json
from lib import *
# In the open. The recordings hold their own bounce off the ground, so what comes back within the first moments is left out (seconds). The traced decay is that of a ring
# with bare edges and no awning, 2.3 to 2.9 s; figures for rings and theatres with an audience are 1.2 to 2.0 s (docs/SOUND.md), so it is led down to DECAY (S).
START, DECAY = dict(bowl=.03, seats=.012), dict(bowl=(1.8, 1.7, 1.5, 1.4, 1.25, 1.1), seats=(1.8, 1.7, 1.5, 1.4, 1.25, 1.1))
# The trace has no awning, no bodies on the sand and bare stairs; the level is set to the dry half of the range measured in such places (S).
TRIM = dict(bowl=-3.5)
E = json.load(open(f'{OUT}/echoes.json')); ALL = np.fromfile(f'{OUT}/echoes.bin', np.float32).reshape(-1, 8); FS = 22050; rng = np.random.default_rng(3); head, blob, at = {}, b'', 0
for k, r in E.items():
    A = ALL[r['at']:r['at'] + r['n']]; A = A[A[:, 0] >= START.get(k, 0)].copy(); o = np.argsort(A[:, 0]); A = A[o]; 
    if k in DECAY:
        for f in range(6): A[:, 2 + f] *= 10 ** (-6 * A[:, 0] * max(0, 1 / DECAY[k][f] - 1 / (r['rt'][f] or DECAY[k][f])))
    A[:, 2:] *= db(TRIM.get(k, 0)) ** 2; tot = A[:, 2:].sum(1); left = np.cumsum(tot[::-1])[::-1]; end = A[np.flatnonzero(left > tot.sum() * 10 ** -4.6)[-1], 0]; n = int((end + 0.05) * FS); x = np.zeros((2, n + 400))
    t, side = A[:, 0], np.clip(A[:, 1], -1, 1); SPLIT = 5; g = {0: np.sqrt(0.5 - 0.42 * side), 1: np.sqrt(0.5 + 0.42 * side)}; late = {0: np.maximum(0, side) * 5.5e-4, 1: np.maximum(0, -side) * 5.5e-4}   # the far ear hears later and weaker
    sign = rng.choice([-1, 1], (len(t), SPLIT)); blur = rng.exponential(1, (len(t), SPLIT)) * (0.0008 + 0.012 * np.minimum(1, t))[:, None]; blur[:, 0] = 0                                     # a rough wall answers with a small spray, not one click
    w = rng.dirichlet(np.ones(SPLIT), len(t)) ** 0.5
    for f in range(6):
        lo, hi = (60 if f == 0 else 125 * 2 ** (f - .5)), min(125 * 2 ** (f + .5), 9500); b = butter(2, [lo / (FS / 2), hi / (FS / 2)], 'bandpass', output='sos')
        for c in range(2):
            p = np.zeros(n + 400); i = ((t + late[c])[:, None] + blur) * FS; j = i.astype(int); ok = j < n; v = np.sqrt(A[:, 2 + f])[:, None] * g[c][:, None] * sign * w; np.add.at(p, j[ok], v[ok]); x[c] += sosfilt(b, p) * 1.0
    x = x[:, :n]; m = int(.05 * FS); x[:, -m:] *= np.linspace(1, 0, m); e = (x ** 2).sum(0); want = tot.sum() / 6; x *= np.sqrt(want / (e.sum() / 2)); e = (x ** 2).sum(0); C80 = 10 * np.log10(e[:int(.08 * FS)].sum() / e[int(.08 * FS):].sum())
    # regular echoes would show as peaks in the autocorrelation of the loudness curve
    q = np.sqrt(np.convolve(e, np.hanning(88), 'same'))[::22]; q = q / (np.convolve(q, np.ones(60) / 60, 'same') + 1e-9); q -= q.mean(); ac = np.correlate(q, q, 'full')[len(q) - 1:]; ac /= ac[0]; pk = np.abs(x).max(); s = np.round(x / pk * 32767).astype('<i2').T.tobytes(); head[k] = dict(at=at, n=n, peak=round(float(pk), 6)); blob += s; at += len(s)
    late_e = np.array([10 * np.log10(e[int(a * FS):int(b * FS)].sum() / e.sum() + 1e-9) for a, b in ((0, .05), (.05, .15), (.15, .3), (.3, .6), (.6, 1.2), (1.2, 3))]); print(f'{k:7s} {n / FS:.2f} s  energy {10 * np.log10(want):.1f} dB  early to late {C80:.1f} dB  share by time 0 .05 .15 .3 .6 1.2:', ' '.join(f'{v:.0f}' for v in late_e), f' strongest regular echo {ac[8:400].max():.2f}')
open(f'{OUT}/rooms.bin', 'wb').write(blob); json.dump(head, open(f'{OUT}/rooms.json', 'w'))
