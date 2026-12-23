# The way in: horns on the sand, whetstone, the bar and leaves of the gate, breath in a helmet, the house overhead. One file, intro.wav, with a
# tick at 0.1 s as in fx.wav, and intro.json beside this script: name -> [[start, seconds], ...]. Numbers are Freesound ids. Run: make.sh intro
from lib import *
from music import pitch
from scipy.ndimage import map_coordinates
rng = np.random.default_rng(9581); R = lambda a, b: rng.uniform(a, b); P = lambda L: L[rng.integers(len(L))]
B = f'{VSCO}/Brass'; HERE = os.path.dirname(os.path.abspath(__file__))
def rms(x): return np.sqrt((x.astype(np.float64) ** 2).mean()) + 1e-9
def damp(x, s, hold=.02): t = np.arange(len(x)) / SR; return x * np.exp(-np.maximum(0, t - hold) / s).astype(np.float32)
def near(x, s=.05, hold=.03, loud=.32):                 # as in fx.py: dies away once its last loud moment is over
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); k = np.flatnonzero(e > loud * e.max())[-1] / SR + hold; return x * np.exp(-np.maximum(0, np.arange(len(x)) / SR - k) / s).astype(np.float32)
def cut(i, a, b, why, i_=.004, o=.03, hp=60): return fade(filt(clip(i, a, b, why), 'highpass', hp), i_, o)
def lay(dur, *parts):                                   # (sound, level, start), levels measured on the loudest 60 ms
    y = np.zeros(int(dur * SR), np.float32)
    for x, g, t in parts: add(y, x / loudest(x, .06) * g, t * SR)
    return y
def curve(pts, n):                                      # straight lines between (seconds, value)
    t, v = zip(*pts); return np.interp(np.arange(n) / SR, t, v).astype(np.float32)
def drift(n, hz, size):                                 # slow wander, as of a living hand or lip
    k = max(4, int(n / SR * hz) + 4); return np.interp(np.arange(n), np.linspace(0, n, k), rng.normal(0, size, k)).astype(np.float32)
def warp(x, rate): p = np.cumsum(rate) - rate[0]; return map_coordinates(x, [p[p < len(x) - 1]], order=3, mode='nearest').astype(np.float32)

# ---- three players. Every note is one recorded note with its own attack and its own end; only the middle is shortened.
G = 49.0                                                # cornu of 3.3 m, in G (docs/INTRO-HISTORY.md, 5)
STRETCH = {2: -6, 3: 2, 4: 0, 5: -5, 6: 5, 7: -9, 8: 8} # S: cents by which a hand-made tube misses its pure partials
def shorten(x, d, f):
    """The first and last part of a recorded note, joined where the waves fit, d seconds long."""
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); on = np.flatnonzero(e > .06 * e.max()); a = max(0, on[0] - int(.012 * SR)); z = min(len(x), on[-1] + int(.03 * SR)); x = x[a:z]; n = int(d * SR)
    if len(x) <= n: return x.copy()
    per = SR / f; w = int(max(.02 * SR, 3 * per)); rel = min(int(.26 * SR), n // 2); i = n - rel; j = len(x) - rel; ref = x[i:i + w]
    k = max(range(-int(per * 1.2), int(per * 1.2) + 1), key=lambda q: float(ref @ x[j + q:j + q + w]) / rms(x[j + q:j + q + w]) if j + q + w <= len(x) else -1e9); j += k
    g = np.clip(rms(ref) / rms(x[j:j + w]), .6, 1.7); end = x[j:] * g; q = np.linspace(0, 1, w); y = x[:i + w].copy(); y[i:] = y[i:] * (1 - q) + end[:w] * q; return np.r_[y, end[w:]].astype(np.float32)
class Man:
    def __init__(s, pool, tube, cents, bright, breath, far=0):
        s.tube, s.cents, s.bright, s.breath, s.far, s.last = tube, cents, bright, breath, far, {}
        s.pool, s.tongue = [], []
        for f, hard in pool:
            x = load(f); i = np.argmax(np.abs(x) > .05 * np.abs(x).max()); y = x[i + int(.06 * SR):i + int(.9 * SR)]; f0, _ = pitch(y[:int(.7 * SR)]); s.pool.append([f0, x / loudest(x, .3), len(tail(x[i:], .1)) / SR, hard, os.path.basename(f)])
    def pick(s, f, d, hard):
        best = min(abs(np.log2(p[0] / f)) for p in s.pool if p[3] == hard); L = [p for p in s.pool if p[3] == hard and abs(np.log2(p[0] / f)) < best + .006]; L = [p for p in L if p[2] > d + .1] or [max(L, key=lambda p: p[2])]
        L.sort(key=lambda p: s.last.get(p[4], -1)); s.last[L[0][4]] = max(s.last.values(), default=0) + 1; return L[0]      # never the same recording twice running, where there are two
    def note(s, h, d, a, z, slur, hard=True):
        """Partial h for d seconds, loudness from a to z; slur: comes over from the note before without the tongue."""
        f = s.tube * h * 2 ** ((s.cents + STRETCH.get(h, 0) + rng.normal(0, 4)) / 1200); f0, x, L, _, nm = s.pick(f, d, hard); r = f / f0; s.moved = max(getattr(s, 'moved', 0), abs(12 * np.log2(r)))
        if s.tongue and hard and not slur:              # a hard start from a short note laid on a long one, joined where the waves fit
            q = P(s.tongue); q = speed(q, f0 / pitch(q[int(.03 * SR):int(.2 * SR)])[0]); i = np.argmax(np.abs(x) > .05 * np.abs(x).max()) + int(.12 * SR); a0, w = int(.1 * SR), int(.05 * SR); ref = q[a0:a0 + w]; k = max(range(int(1.2 * SR / f0)), key=lambda k: float(ref @ x[i + k:i + k + w])); body = x[i + k:]; g = rms(body[:w]); m = np.linspace(0, 1, w); q = q * g / rms(ref); x = np.r_[q[:a0], q[a0:a0 + w] * (1 - m) + body[:w] * m, body[w:]].astype(np.float32)
        x = shorten(x, (d + (.13 if slur else 0)) * r, f0); x = x / loudest(x, .08) if d < .5 and not slur else x; m = int(len(x) / r) + 99; t = np.arange(m) / SR
        c = drift(m, 2.5, 8) - R(20, 45) * np.exp(-t / .028) * (0 if slur else 1) - 55 * np.exp(-t / .02) * (1 if slur else 0) - 16 * np.clip((t - d + .22) / .2, 0, 1)     # lips find the note from below, and let it sink at the end
        y = warp(x, r * 2 ** (c / 1200))
        if slur: k = int(.13 * SR); y = y[k:]; w = int(.035 * SR); y[:w] *= np.sin(np.linspace(0, np.pi / 2, w))
        n = len(y); g = np.clip(np.interp(np.arange(n) / SR, [0, .75 * d, d], [a, z, z * .93]) + drift(n, 5, .035), .05, 1.2); lo = shelf(y, 900, -13); y = lo + (y - lo) * np.clip(g, 0, 1) ** 1.3; return shelf(y, 1500, s.bright) * g      # softer is also duller, within the note too
    def play(s, notes, total):
        """notes: (start, partial, seconds, loudness, loudness at its end, slurred). A breath goes before every note that follows a rest."""
        out = np.zeros(int(total * SR), np.float32); end = -9
        for i, q in enumerate(notes):
            t, h, d, a, z, slur = q[:6]; on = i + 1 < len(notes) and notes[i + 1][5]; y = s.note(h, d + .3 * on, a, z, slur, *(q[6:])); t += 0 if slur else rng.normal(0, .008)
            if on: k = int((notes[i + 1][0] - t + .012) * SR); w = int(.03 * SR); y = y[:k]; y[-w:] *= np.cos(np.linspace(0, np.pi / 2, w))       # breath goes on, only the lips change
            if t - end > .5: b = P(s.breath); b = speed(b, R(.92, 1.08)); add(out, b * .05 / loudest(b, .1), (t - len(b) / SR - .05) * SR)       # S: a man's breath is about 26 dB under his horn close by
            add(out, y, t * SR); end = t + d
        return shelf(out, 2500, s.far)
OLD = lambda n, v: [(f, h) for f, h in ((f'{B}/OldTrombone/Sustain/Trombone_Sustain_{n}_{v}.wav', v[1] == '5'),) if os.path.exists(f)]
# Horns: an old trombone, blown hard (docs: a trombone is a tube of the same length as the cornu, played with the bell free). Two men: other recordings, other tune, other tone.
inhale = lambda i, a, b: fade(filt(clip(i, a, b, 'breath of the horn players'), 'highpass', 250), .08, .06)
air = [inhale(65621, .1, .85), inhale(361869, 2.7, 3.55), inhale(361869, 5.35, 6.2), inhale(345459, 2.2, 2.75), inhale(345459, 4.85, 5.4), inhale(345459, 7.35, 7.8)]
def horn(k): return [p for n in ('G1', 'D2', 'G2', 'A#2', 'C3', 'D3', 'F3', 'G3') for v in ('v5_1', 'v5_2', 'v4_1', 'v4_2') if (v[-1] == str(k)) or n == 'G3' for p in OLD(n, v)]
def trio():
    one = Man(horn(1), G, 0, 1.5, air[:3]); two = Man(horn(2), G, -11, -1.5, air[3:], -2)
    T = f'{B}/Trumpet'; tub = Man([(f'{T}/sus/Sum_SHTrumpet_sus_G3_v3_rr1.wav', True), (f'{T}/stac/Sum_SHTrumpet_stac_G3_v3_rr1.wav', False), (f'{T}/stac/Sum_SHTrumpet_stac_G3_v3_rr2.wav', False), (f'{T}/sus/Sum_SHTrumpet_sus_D4_v3_rr1.wav', True)], G * 8 / 3, 13, 0, air[1:5], -1);
    tub.tongue = [p[1][max(0, np.argmax(np.abs(p[1]) > .05 * np.abs(p[1]).max()) - 200):] for p in tub.pool if not p[3]]; return one, two, tub


# ---- loops, and what is laid in them
def ring_of(x, n, f=.5):                                # a loop of n samples out of a longer recording: its end fades over into its beginning
    w = int(f * SR); assert len(x) >= n + w; y = x[:n].copy(); q = np.linspace(0, np.pi / 2, w); y[:w] = y[:w] * np.sin(q) + x[n:n + w] * np.cos(q); return y
def wrapped(fn, x): n = len(x); return fn(np.r_[x, x, x])[n:2 * n]                                       # filters a loop so that it stays one
def many(x, n, k, hz=(.7, 1)):                          # k passes of one recording at other speeds and places, all round the loop
    y = np.zeros(n, np.float32)
    for _ in range(k):
        q = speed(x, R(*hz)); q = np.roll(q, rng.integers(len(q))) if len(q) < n else q; w = min(int(.6 * SR), len(q) // 3)
        if len(q) > n: a = rng.integers(len(q) - n); q = q[a:a + n]
        add_wrap(y, fade(q.copy(), w / SR, w / SR), rng.integers(n))
    return y

def hit(x, v=.22): i = int(np.argmax(np.abs(x) > v * np.abs(x).max())); return fade(x[max(0, i - 90):].copy(), .0015, .03)      # begins with its blow
def grips():                                            # single things of wood and earth
    thud = [near(hit(cut(i, a, b, 'bar, boom')), .06) for i, a, b in ((164582, .19, .6), (13871, 0, .5), (13888, 0, .5), (203086, 0, .4))]; board = [near(hit(cut(i, a, b, 'bar, boom')), .06) for i, a, b in ((349266, .37, .8), (349263, .5, .9), (349268, .3, .55), (349268, .56, .9), (349267, .5, .8), (349273, .44, .64))]
    return thud, board
def whets():
    """A long blade drawn over a stone: the blade from slow strokes of a knife, the grain from a steel disc on concrete."""
    knife = [(336589, .1, 1.33), (336588, .08, 1.56), (336587, .12, 1.68), (426317, .5, 1.0)]; disc = [filt(clip(i, .02, b, 'whet'), 'highpass', 300) for i, b in ((340510, .95), (340512, .82))]
    def stroke(k, d, back=False):
        i, a, b = knife[k % 4]; x = quiet(np.r_[clip(i, a, b, 'whet')], 0, .06, depth=.05); x = filt(x, 'highpass', 500); x = speed(x, len(x) / SR / d if k % 4 != 3 else .7); g = speed(disc[k % 2], len(disc[k % 2]) / SR / (d * 1.08)); g = g[::-1].copy() if back else g
        return fade(shelf(lay(d * 1.12, (x, .5, 0), (g, .62, R(0, .02))), 5000, -9 if d > .8 else -14), .05, .1)
    single = [stroke(k, d) for k, d in ((0, 1.05), (1, 1.2), (2, 1.3), (0, .9), (1, .98))]
    def run(n, step):
        parts, t = [], 0
        for k in range(n): d = R(.62, .74) if k % 2 == 0 else R(.5, .6); parts.append((stroke(k, d, k % 2), R(.8, 1) if k % 2 == 0 else R(.5, .65), t)); t += step * (1.08 if k % 2 == 0 else .92) + rng.normal(0, .03)
        return lay(t + .35, *parts)
    return single, [run(6, .98), run(8, .84)]
def bars():
    """A timber bar is lifted out of its hooks and put down on the stone, one end first."""
    thud, board = grips(); drag = cut(188204, 4, 9, 'bar, leaf', .1, .1); plank = cut(104008, .05, .7, 'bar', .04, .1); r = []
    for k in range(2):
        t = (1.62, 1.86)[k]; r.append(lay(t + 1.0, (fade(speed(drag[k * SR:int((k + 1.1) * SR)].copy(), .62)[:int(.75 * SR)], .12, .3), .28, .02), (speed(plank, .7), .3, .1), (speed(board[k], .62), .42, .52), (speed(thud[k], .8), .3, .53), (speed(board[2 + k], .72), .26, .67 + .05 * k),
            (speed(board[1 - k], .55), .9, t), (speed(thud[k], .62), 1, t), (speed(board[4 + k], .58), .62, t + .17 + .05 * k), (speed(thud[2 + k], .7), .55, t + .175 + .05 * k), (near(speed(board[4], .75), .03), .1, t + .36)))
    return r
def leaves():
    """Heavy leaves turn on bronze pins in stone sockets: a slowed chair and door on a floor for the weight, a slow groan of the wood, a little cry of metal."""
    floor = cut(188204, .5, 13.2, 'bar, leaf', .2, .3); door = cut(213392, .2, 1.05, 'leaf', .1, .2); groan = cut(273466, 1.25, 4.05, 'leaf', .1, .3); old = cut(376477, 1.5, 6.0, 'leaf', .2, .5); rub = quiet(clip(390858, 0, 1.75, 'leaf'), 0, .22)[int(.22 * SR):]; r = []
    for k, d in enumerate((4.3, 3.6)):
        n = int(d * SR); push = curve([(0, 0), (.18, .9), (.5, .55), (d * .35, .8), (d * .6, 1), (d * .85, .7), (d, 0)], n) * np.clip(1 + drift(n, 4, .22), .4, 1.6)
        def bed(x, rate, g): a = rng.integers(max(1, int(len(x) - 1.1 * n * rate))); y = warp(x[a:], rate * (.55 + .6 * push))[:n]; z = np.zeros(n, np.float32); z[:len(y)] = fade(y.copy(), .15, .2); return z / rms(z[:len(y)]) * g
        y = bed(floor, .42 + .05 * k, .8); y += bed(np.concatenate([fade(speed(door[::s].copy(), R(.4, .5)), .3, .3) for s in (1, -1, 1)]), 1, .55); y += bed(shelf(np.r_[groan, groan[::-1]], 1200, -12), .62 + .07 * k, .3); y += bed(np.tile(rub, 3), .8, .16); y *= push
        cry = speed(filt(old, 'highpass', 250), .62 + .06 * k)[:int(1.9 * SR)]; add(y, fade(cry.copy(), .4, .7) / loudest(cry, .3) * .6, (d * .4 if k == 0 else .7) * SR); r.append(fade(filt(y, 'highpass', 38), .02, .25))
    return r
def booms():
    """The leaves meet the walls of the passage, one a little after the other."""
    thud, board = grips(); slam = [near(hit(cut(402465, 3.02, 3.5, 'boom'), .6), .08), near(hit(cut(213392, 1.1, 1.6, 'boom'), .6), .1), near(hit(cut(402464, 6.24, 6.6, 'boom'), .6), .08)]; gate = [hit(cut(401041, a, b, 'boom', hp=40), .6) for a, b in ((.15, .95), (3.45, 4.3))]
    return [lay(1.7, *[q for j, t in enumerate((0, gap)) for q in ((speed(slam[(k + j) % 3], .58), .75 - .15 * j, t), (speed(gate[(j + k) % 2], .85), 1 - .25 * j, t), (speed(board[(k + 2 * j) % 6], .5), .5, t + .004), (speed(board[(k + j + 3) % 6], .66), .13, t + .14 + .06 * j))]) for k, gap in ((0, .31), (1, .21))]
def buckles():
    """Helmet set down on wood; its two cheek pieces close; it is tied and patted."""
    lid = [cut(33925, 0, 1.0, 'buckle'), cut(33933, 0, .45, 'buckle'), cut(33932, 0, .5, 'buckle')]; wood = near(cut(349266, .37, .7, 'buckle'), .04); spoon = [cut(331965, a, b, 'buckle', .001, .03, 300) for a, b in ((2.63, 2.78), (3.36, 3.5), (4.16, 4.3), (5.64, 5.8))]
    hide = [cut(127555, a, b, 'buckle', .02, .04, 120) for a, b in ((1.32, 1.46), (3.85, 4.06), (4.56, 4.70), (4.80, 4.96), (5.36, 5.49))]; coat = cut(97167, 3.6, 4.8, 'buckle', .1, .2, 120); cloth = cut(396429, .75, 1.25, 'buckle', .08, .1, 120)
    down = lay(1.3, (shelf(damp(speed(lid[0], .92), .24, .01), 2500, -6), 1, .1), (speed(wood, .8), .6, .1), (damp(speed(lid[1], .8), .05), .32, .235), (speed(wood, 1), .18, .24), (cloth, .16, 0), (speed(hide[1], .8), .2, .45), (P(spoon), .07, .3))
    shut = lay(1.35, (coat, .3, 0), (damp(speed(lid[2], 1.05), .035), .7, .3), (speed(spoon[0], .6), .28, .303), (damp(speed(lid[2], .97), .04), .85, .72), (speed(spoon[1], .55), .3, .722), (speed(hide[0], .85), .4, .88))
    tie = lay(2.0, (speed(hide[1], .75), .75, .03), (coat[::-1].copy(), .3, .15), (speed(hide[2], .8), .6, .42), (speed(hide[3], .7), .9, .78), (speed(spoon[2], .5), .16, .83), (speed(hide[4], .75), .65, 1.12), (damp(speed(lid[1], .75), .05), .5, 1.5), (near(speed(hide[2], .6), .03), .5, 1.5)); return [down, shut, tie]
def still(x, bad, w=.02):                               # small clicks of a recorder: the breath of a moment before is laid over them
    x = x.copy(); k = int(w * SR); last = -9e9
    for i in np.flatnonzero(bad):
        if i - last < k: continue
        a = max(3 * k, i - k); m = np.hanning(3 * k); x[a:a + 3 * k] = x[a:a + 3 * k] * (1 - np.minimum(1, 2.2 * m)) + x[a - 3 * k:a] * np.minimum(1, 2.2 * m); last = a + 2 * k
    return x
def inside():
    """Calm breath through the nose in a mask, and a little of the ring of a metal shell, taken from a struck lid."""
    x = clip(325888, 0, 11.72, 'inhelm').copy(); hf = filt(x, 'highpass', 7000, 4); e = np.sqrt(np.convolve(hf ** 2, np.ones(132) / 132, 'same')); base = np.array([np.median(e[max(0, k - 6000):k + 6000:50]) for k in range(0, len(e), 100)]).repeat(100)[:len(e)]
    x = still(x, e > 2.5 * base); x = quiet(x, 2.75, 2.88, depth=.1); y = fade(np.r_[x[int(.2 * SR):], np.zeros(int(.5 * SR), np.float32)], .1, 1.0); hull = damp(cut(33925, .004, .3, 'inhelm'), .03, 0); hull = hull / np.sqrt((hull ** 2).sum())
    r = wrapped(lambda q: fftconvolve(q, hull)[:len(q)].astype(np.float32), y); e = wrapped(lambda q: np.sqrt(np.convolve(q ** 2, np.ones(8820) / 8820, 'same')), y); g = (e.max() / np.maximum(e, .02 * e.max())) ** .5      # breathing out is lifted a little towards breathing in
    y = wrapped(lambda q: shelf(filt(q, 'highpass', 110), 3000, -5), (y / rms(y) + .45 * r / rms(r)) * g.astype(np.float32)); return y
def above(n=int(16 * SR)):
    """Thousands of feet and voices on the seats, heard through a vault: many ragged steps, and the crowd with everything above a few hundred Hz taken away."""
    steps = [near(cut(i, t, t + .3, 'stamp', .002, .08, 40), .06) for i in (392483, 273398, 273112, 265754) for t in onsets(clip(i, 0, 14, 'stamp'), .18, .25)[:14]]; steps = [q / loudest(q, .05) for q in steps]; y = np.zeros(n, np.float32); t = 0
    while t < 16:                                       # nobody beats time: the feet of one moment lie up to a quarter of a second apart, and the groups come and go
        size = 7 + int(22 * (.5 + .5 * np.sin(2 * np.pi * (t / 16 * 2 + .1))) * R(.5, 1)); c = R(.5, 1)
        for _ in range(size): add_wrap(y, speed(P(steps), R(.42, .7)) * R(.25, 1) * c, int((t + rng.normal(0, .085)) * SR) % n)
        t += R(.42, .74)
    for _ in range(260): add_wrap(y, speed(P(steps), R(.4, .7)) * R(.1, .4), rng.integers(n))
    y /= rms(y); crowd = sum(many(clip(i, a, b, 'stamp'), n, 3, (.72, .95)) / k for i, a, b, k in ((354058, .6, 10.4, .11), (354057, .6, 10.4, .1), (340928, 0, None, .04))); crowd /= rms(crowd)
    return wrapped(lambda q: filt(filt(q, 'lowpass', 210, 1), 'lowpass', 420, 2), wrapped(lambda q: filt(q, 'highpass', 38), y) + .5 * crowd)
def coals():
    a = clip(418274, .2, 17.5, 'coal'); b = clip(164471, 0, 17.3, 'coal'); n = int(12 * SR); y = wrapped(lambda q: filt(q, 'highpass', 160), ring_of(a, n, 1) / rms(a) * .5 + ring_of(b / rms(b), n, .4) * .8); return softclip(y / (16 * rms(y)), .4)     # the sharpest pops are rounded
def life():
    cough = [near(cut(98676, .58, 1.75, 'cough', .01, .2, 100), .15, .1, .1), near(cut(155905, .6, 1.75, 'cough', .01, .2, 100), .15, .1, .1), near(cut(51136, 2.5, 3.35, 'cough', .01, .15, 100), .1, .05, .1), near(cut(399618, .8, 1.75, 'cough', .01, .2, 100), .1, .05, .1)]
    n = int(9 * SR); m = ring_of(clip(260121, 0, 10, 'murmur'), n, .8); m = m / rms(m) + .7 * (lambda q: q / rms(q))(ring_of(speed(clip(260124, 0, 9.4, 'murmur'), .93), n, .8)); return cough, wrapped(lambda q: filt(filt(q, 'lowpass', 750, 3), 'highpass', 110), m)      # so dull that no word is left

# ---- the file
idx, out, pos, CEIL = {}, [], .25, .85   # CEIL: room for what the mp3 adds to the peaks
def put(name, xs, level, win=.5, loop=False, top=.65, i=.004, o=.05):
    """level: loudest `win` seconds in dB. A loop is written with a quarter of a second of itself round both ends; [start, seconds] is exactly one turn."""
    global pos
    for x in xs:
        x = np.asarray(x, np.float32); x = x if loop else fade(tail(x, .004), i, o); g = db(level) / loudest(x, win)
        for _ in range(6): y = CEIL * softclip(x * g / CEIL, top); g *= db(level) / loudest(y, win)
        y = CEIL * softclip(x * g / CEIL, top); pad = SR // 4 if loop else 0; idx.setdefault(name, []).append([round(pos + pad / SR, 4), round(len(y) / SR, 4)])
        z = np.r_[y[-pad:], y, y[:pad]] if loop else y; out.append(z); out.append(np.zeros(int(.12 * SR), np.float32)); pos += len(z) / SR + int(.12 * SR) / SR
        print(f'{name:9s} {len(y) / SR:6.2f} s  peak {np.abs(y).max():.2f}  rms {20 * np.log10(rms(y)):.1f} dB', flush=True)

if __name__ == '__main__':
    one, two, tub = trio(); N = 19.2
    # The first horn calls; the second takes it up lower; the tuba beats a rhythm on one pitch; then all three, each in his own time.
    a = one.play([(.75, 4, .30, .5, .54, 0), (1.10, 4, .24, .52, .56, 0), (1.39, 6, 1.55, .56, .72, 0), (2.94, 4, .85, .62, .5, 1),
                  (6.55, 4, .30, .74, .78, 0), (6.90, 6, .95, .80, .88, 0), (7.85, 7, .28, .86, .86, 1), (8.13, 6, 1.35, .86, .74, 1),
                  (10.55, 6, .34, .86, .88, 0), (10.95, 6, .24, .86, .88, 0), (11.24, 8, 1.30, .92, .96, 0), (12.54, 6, 1.00, .92, .82, 1),
                  (14.20, 4, .30, .92, .94, 0), (14.55, 4, .24, .92, .94, 0), (14.84, 6, .55, .96, 1.0, 0), (15.39, 7, .07, .95, .95, 1), (15.46, 8, 2.75, 1.0, 1.06, 1)], N)
    b = two.play([(4.05, 3, .33, .56, .6, 0), (4.43, 3, .26, .56, .6, 0), (4.74, 4, 1.10, .62, .74, 0), (5.84, 3, .80, .66, .54, 1),
                  (8.75, 3, .32, .78, .8, 0), (9.12, 4, 1.05, .84, .9, 0), (10.17, 3, .75, .8, .66, 1),
                  (11.72, 4, .30, .88, .9, 0), (12.08, 4, .85, .9, .94, 0), (12.93, 3, .95, .86, .78, 1),
                  (14.62, 3, .32, .92, .94, 0), (15.00, 3, .24, .92, .94, 0), (15.31, 4, 3.05, .98, 1.04, 0)], N)
    r, t = [], 0
    def beat(at, pat, lo, hi):
        t = at
        for k, d in enumerate(pat): g = lo + (hi - lo) * k / len(pat); long = d > .4; r.append((t, 3, d - (.05 if d < .3 else .07), g, g + (.06 if long else 0), 0, long)); t += d
    beat(6.05, (.21, .21, .23, .62), .55, .62); beat(9.75, (.42, .21, .20, .43, .20, .21, .85), .62, .74); beat(12.75, (.41, .20, .20, .42, .20, .20, .75), .74, .84); beat(15.55, (.40, .20, .20, .39, .20, .19, 1.35), .84, 1)
    c = tub.play(r, N); os.makedirs(OUT, exist_ok=True)
    for n, x in (('t_one', a), ('t_two', b), ('t_tuba', c)): save(n, x * .3)      # only for looking at
    put('pompa', [a + .78 * b + .62 * c], -12, o=.15)
    put('call', [one.play([(.65, 3, .34, .8, .84, 0), (1.04, 4, .26, .82, .86, 0), (1.36, 6, 1.75, .9, 1.02, 0), (3.11, 4, 1.35, .92, .74, 1)], 5)], -13, o=.15)
    put('end_call', [shelf(two.play([(.05, 6, .42, .8, .8, 0), (.52, 6, .3, .8, .8, 0), (.86, 4, 1.7, .85, .6, 0)], 3), 1300, -11)], -20, o=.2)     # far off, behind the gate
    w, runs = whets(); put('whet', w, -21, .2); put('whet_run', runs, -21, .2); put('bar', bars(), -14, .1); put('leaf', leaves(), -16); put('boom', booms(), -11, .1, o=.2); put('buckle', buckles(), -20, .1)
    put('inhelm', [inside()], -23, loop=True); put('stamp', [above()], -17, loop=True); put('coal', [coals()], -26, loop=True); cough, murmur = life(); put('cough', cough, -22, .1); put('murmur', [murmur], -26, loop=True)
    print('brass moved by at most', round(max(m.moved for m in (one, two, tub)), 2), 'semitones; whole file', round(pos, 1), 's')
    tick = np.zeros(int(.25 * SR), np.float32); tick[int(.1 * SR)] = .9; save('intro', np.concatenate([tick] + out)); json.dump(idx, open(f'{HERE}/intro.json', 'w'), separators=(',', ':')); used('intro')
