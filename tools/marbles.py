"""Paints the coloured marbles of the inside. No scans: everything is calculated.

  python3 tools/marbles.py [name ...]

Needs numpy, scipy and Pillow. Writes assets/<name>.jpg, colour only: these stones are polished, so src/materials.js keeps them smooth.
All textures repeat. The number behind each name is the size in metres that it covers (SETS in src/materials.js).
"""
import os, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); S = 1024; rng = None

def noise(beta=1.0, sx=1.0, sy=1.0, lo=0, hi=1e9):
    f = np.fft.rfft2(rng.standard_normal((S, S))); y, x = np.meshgrid(np.fft.fftfreq(S) * S * sy, np.fft.rfftfreq(S) * S * sx, indexing='ij')
    r = np.hypot(x, y); r[0, 0] = 1; a = r ** -beta; a[(r < lo) | (r > hi)] = 0; a[0, 0] = 0
    n = np.fft.irfft2(f * a, s=(S, S)); return (n - n.mean()) / n.std()
def blur(a, px):
    y, x = np.meshgrid(np.fft.fftfreq(S), np.fft.rfftfreq(S), indexing='ij'); return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * px) ** 2 * (x * x + y * y)), s=(S, S))
def ramp(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def warp(a, dx, dy):
    y, x = np.mgrid[0:S, 0:S]; x = x + dx; y = y + dy; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x - x0; fy = y - y0
    if a.ndim == 3: fx = fx[..., None]; fy = fy[..., None]
    g = lambda j, i: a[(y0 + j) % S, (x0 + i) % S]
    return (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy
lin = lambda *c: np.asarray(c, np.float32) / 255
def blend(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def save(name, c, q=90):
    Image.fromarray(np.uint8(np.clip(c, 0, 1) * 255 + .5)).save(f'{OUT}/{name}.jpg', quality=q, optimize=True)
    print(name, f"{os.path.getsize(f'{OUT}/{name}.jpg') / 1e6:.2f} MB", 'mean', np.round(np.clip(c, 0, 1).mean((0, 1)) * 255).astype(int))
def shards(n, stretch=1.0, wob=0.0, power=0.35):
    """Broken pieces of very different sizes: number of the piece, and distance to its edge in pixels."""
    p = rng.random((n, 2)) * S; w = (rng.random(n) ** (1 / power)) * (S / np.sqrt(n)) ** 2 * 1.6
    tile = np.array([[i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]) * S; q = (p[None] + tile[:, None]).reshape(-1, 2); ids = np.tile(np.arange(n), 9)
    lift = np.sqrt(w.max() - w)[ids]; t = cKDTree(np.c_[q[:, 0] * stretch, q[:, 1], lift])
    y, x = np.mgrid[0:S, 0:S].astype(float); dx, dy = (noise(1.7, 1, 1, 2, 300) * wob for _ in 'ab')
    d, i = t.query(np.c_[((x + dx) * stretch).ravel(), (y + dy).ravel(), np.zeros(S * S)], k=2); a, b = q[i[:, 0]], q[i[:, 1]]
    gap = np.hypot((a[:, 0] - b[:, 0]) * stretch, a[:, 1] - b[:, 1]) + 1e-6
    return ids[i[:, 0]].reshape(S, S), ((d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * gap)).reshape(S, S)

def verde():
    """1.15 m. Thessalian green: a breccia. Pieces of dark serpentine with worn edges, some of them black, and a few of white marble, set close in a pale green paste,
    with fine white veins that run through pieces and paste alike."""
    big, eb = shards(420, 1.25, 7.0, .45); mid, em = shards(1700, 1.2, 5.0, .5); small, es = shards(8000, 1.1, 3.0, .6); r = rng.random((8000, 5)); cloud = noise(1.8); fine = noise(.9, 1, 1, 20)
    paste = blend(lin(112, 134, 112), lin(146, 160, 136), ramp(-1.2, 1.6, cloud + .5 * fine)); paste = blend(paste, lin(82, 108, 90), ramp(.3, 1.6, noise(1.4, 1, 1, 6)) * .5)
    def piece(i, e, keep, gap, few, black, col):                                               # each piece has one colour, a straight grain of its own and a crisp edge
        q = r[i]; on = (q[..., 0] < keep) * ramp(gap, gap + 4, e + .6 * fine); y, x = np.mgrid[0:S, 0:S]; w = q[..., 4] * np.pi; line = np.sin((x * np.cos(w) + y * np.sin(w)) * .55 + 3 * cloud) * .05
        dark = blend(lin(38, 62, 50), lin(74, 102, 80), q[..., 1]); dark = blend(dark, lin(20, 30, 27), (q[..., 2] < black) * .85); dark = blend(dark, lin(100, 126, 98), (q[..., 2] > .88) * .7); white = q[..., 3] < few
        c = np.where(white[..., None], lin(172, 184, 164) * (1 + .05 * cloud + .05 * fine)[..., None], dark * (1 + line + .1 * fine + .07 * noise(1.4, 1, 1, 6))[..., None]); c = blend(c * 1.12, c, ramp(gap, gap + 7, e)); return blend(col, c, on)
    c = piece(small, es, .72, .5, .07, .2, paste); c = piece(mid, em, .5, 1.6, .06, .22, c); c = piece(big, eb, .42, 2.6, .035, .3, c)
    crack = np.exp(-np.abs(warp(noise(2.7, 1, 1, 3), noise(2) * 9, noise(2) * 9)) * 90) * ramp(.2, 1.3, noise(1.9)); c = blend(c, lin(190, 202, 184), crack * .6); save('verde', c * (1 + .02 * noise(.5, 1, 1, 60))[..., None])
def giallo():
    """1.6 m. Numidian yellow: pale straw to cream clouds, a few fine brown and violet veins."""
    w, w2 = (noise(2.3) * 34 + noise(1.7, 1, 1, 6) * 4 for _ in 'ab'); W = lambda a: warp(a, w, w2); a, b = noise(1.9), noise(1.6, 1, 1, 3); vein = lambda lo, k: np.exp(-np.abs(W(noise(2.7, 1, 1.5, lo))) * k)
    c = blend(lin(222, 200, 154), lin(236, 224, 194), ramp(-1.2, 1.4, a + .35 * b)); c = blend(c, lin(212, 182, 128), ramp(.7, 2.4, b) * .45); gate = ramp(-.1, 1.3, noise(1.9))
    c = blend(c, lin(196, 156, 112), vein(3, 7) * gate * .4); c = blend(c, lin(126, 76, 62), vein(3, 60) * gate * .75); c = blend(c, lin(150, 104, 84), vein(8, 70) * ramp(0, 1.4, noise(1.8)) * .5); c = blend(c, lin(246, 239, 220), vein(6, 45) * .35)
    save('giallo', c * (1 + .012 * noise(.6, 1, 1, 40))[..., None])
def numidian():
    """1.6 m. Giallo antico of the columns: warm yellow, broken long ago into pieces of slightly different yellow, healed with soft ochre and rust between them. The seams are as wide as a finger and fade into the stone; no drawn lines."""
    i, e = shards(170, .8, 26, .55); j, g = shards(1500, .9, 12, .5); q = rng.random((170, 3))[i]; t = rng.random((1500, 2))[j]; cloud = noise(2.0); few = ramp(-.5, 1.1, noise(1.9, 1, 1, 1, 9)); soft = blur(np.exp(-np.maximum(e, 0) / 7.), 2.2); small = blur(np.exp(-np.maximum(g, 0) / 3.5), 1.6)
    c = blend(lin(222, 184, 116), lin(233, 206, 150), ramp(-1.4, 1.5, cloud + 1.6 * (blur(q[..., 0], 3) - .5))); c = blend(c, lin(204, 158, 88), blur(q[..., 1] > .72, 4) * .5); c = blend(c, lin(238, 218, 174), blur(t[..., 0] > .82, 2.5) * (1 - few) * .5)
    c = blend(c, lin(184, 134, 76), blur(soft, 4) * few * .8); c = blend(c, lin(176, 124, 74), blur(small, 2.5) * ramp(.4, 1.0, few) * .3); c = blend(c, lin(156, 100, 62), blur(np.exp(-np.maximum(e, 0) / 3.), 2.6) * ramp(.6, 1, few) * ramp(-.2, 1, noise(1.7)) * .5)
    save('numidian', c * (1 + .014 * noise(.6, 1, 1, 40) + .012 * noise(1.2, 1, 1, 12))[..., None])
def cipollino():
    """1.6 m. Euboean stone: white with long, folded bands of grey-green mica. The bands run up (v)."""
    X, Y = np.meshgrid(np.arange(S) / S, np.arange(S) / S); fold = noise(2.6, 1, 1.0, 1, 6) * 40 + noise(1.9, 1, .4, 4, 40) * 5; lay = lambda beta, lo, sy: warp(noise(beta, 1, sy, lo), fold, 0)
    band = lay(1.2, 2, 14); thin = lay(.7, 14, 22); c = blend(lin(214, 215, 203), lin(150, 162, 147), ramp(-.5, 1.7, band + .3 * thin)); c = blend(c, lin(98, 116, 104), ramp(1.0, 2.6, band + .45 * thin) * .75); c = blend(c, lin(228, 228, 218), ramp(.5, 2.2, -band - .25 * thin) * .6)
    save('cipollino', c * (1 + .02 * noise(.8, 1, 1, 30) + .018 * thin)[..., None])
def porphyry():
    """0.5 m. Egyptian porphyry: purple-red ground with pale feldspar grains of 1 to 6 mm."""
    i, e = shards(15000, 1.0, 3, .5); q = rng.random((15000, 3))[i]; ground = blend(lin(80, 42, 46), lin(98, 56, 58), ramp(-1.5, 1.5, noise(1.2))) * (1 + .1 * noise(.4, 1, 1, 60))[..., None]
    grain = (q[..., 0] < .3) * ramp(.6, 2.4, e + noise(.8, 1, 1, 60) * .5) * (.45 + .55 * q[..., 1]); save('porphyry', blend(ground, blend(lin(206, 178, 168), lin(164, 124, 118), q[..., 2]), grain * .7))
def island():
    """2.4 m. Marble of Marmara (Proconnesus): greyish white with straight-running blue-grey bands."""
    w = noise(2.4, 1, 1, 1, 8) * 34 + noise(1.8, 1, .5, 5, 60) * 5; X, Y = np.meshgrid(np.arange(S) / S, np.arange(S) / S); lay = lambda beta, lo, sx: np.roll(warp(noise(beta, sx, 1, lo), 0, w - X * S), 0, 0)
    band = lay(1.15, 3, 16); thin = lay(.6, 16, 26); g = ramp(-.6, 1.2, noise(2, 1, 1, 1, 5)); v = .55 * ramp(.7, 2.3, band) * (.35 + .65 * g) + .16 * ramp(.6, 2.4, thin) + .1 * ramp(-1, 2, noise(1.7)); v += .3 * ramp(1.5, 2.6, band + .4 * thin) * g
    c = blend(lin(236, 234, 227), lin(142, 149, 156), np.clip(v, 0, 1) * .9); c = blend(c, c * lin(252, 243, 226), ramp(-.4, 1.8, noise(1.8)) * .7); save('island', c * (1 + .014 * noise(.4, 1, 1, 80))[..., None])

def podium():
    """7 m. Veins of the white slabs of the arena wall, as three separate values: smoky bands, the thin veins in them, crystal and polish.
    The veins run on for metres, a little slanting to u. One picture for all slabs: each reads it at a place of its own."""
    wx = noise(2.5, 1, 1, 1, 9) * 70 + noise(1.9, 1, 1, 9, 80) * 6; wy = noise(2.5, 1, 1, 1, 9) * 88 + noise(1.9, 1, .6, 8, 90) * 9
    drawn = lambda beta, sx, sy, lo, hi=1e9: warp(noise(beta, sx, sy, lo, hi), wx, wy)
    haze = drawn(1.9, 1, .28, 1.2); mid = drawn(1.5, 1, .2, 4); gate = ramp(-.5, 1.3, noise(2.1, 1, 1, 1, 6)); gate2 = ramp(-.2, 1.2, noise(2, 1, 1, 2, 9))
    ridge = lambda f, k: np.exp(-np.abs(f) * k)                                              # a line wherever a slow field passes zero: it never ends in the open
    wide = .55 + .45 * noise(1.7, 1, 1, 3, 40).clip(-1, 1)
    a = drawn(3.0, 1, .3, 1.6); b = drawn(2.8, 1.1, .34, 3.2); c = drawn(2.6, 1.4, .8, 6)
    band = .62 * ramp(-.1, 2.3, haze + .3 * mid) + .5 * ridge(a, 5.5) * gate * (.6 + .4 * ramp(-1, 1, mid)) + .22 * ridge(b, 6) * gate2
    vein = .95 * ridge(a + .05 * mid, 46) * wide * ramp(.1, .7, gate) + .7 * ridge(b + .04 * mid, 60) * wide * gate2 + .42 * ridge(c, 58) * ramp(.2, 1.5, noise(1.9, 1, 1, 2))
    grain = .5 + .11 * noise(.5, 1, 1, 90) + .13 * noise(1.6, 1, 1, 6)
    Image.fromarray(np.uint8(np.clip(np.stack([blur(band, 1.2), blur(vein, .7), grain], -1), 0, 1) * 255 + .5)).save(f'{OUT}/podium.jpg', quality=88, subsampling=0, optimize=True); print('podium', f"{os.path.getsize(f'{OUT}/podium.jpg') / 1e6:.2f} MB")

SETS = dict(verde=(verde, 1024), giallo=(giallo, 1024), cipollino=(cipollino, 1024), porphyry=(porphyry, 512), island=(island, 2048), podium=(podium, 2048), numidian=(numidian, 1024))
for i, (name, (fn, px)) in enumerate(SETS.items()):
    if sys.argv[1:] and name not in sys.argv[1:]: continue
    S = px; rng = np.random.default_rng(7100 + i); fn()
