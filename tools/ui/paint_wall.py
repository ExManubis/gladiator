# Paints what the title and the choice stand before: two walls of coloured plaster (colour and relief), the names of the men, the brush fields and small frames.
# python3 tools/ui/paint_wall.py [title|choose|marks ...]   writes assets/ui/wall_*.jpg and assets/ui/marks.webp
# The scheme follows walls of the first century: a dark foot, large fields of red and black with fine pale lines, slender painted stems between them, a narrow frieze. The lettering follows the painted notices: a flat brush, narrow, thin uprights and heavy slants. All of it is our own drawing.
import sys, os, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); OUT = os.path.join(ROOT, 'assets', 'ui'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(95)
IVORY, OCHRE, RED, DEEP, BLACK, UNDER, GREEN = [np.array(c, np.float32) / 255 for c in [(232, 218, 188), (201, 143, 58), (140, 30, 20), (80, 16, 13), (27, 23, 21), (176, 158, 130), (74, 92, 70)]]

def noise(h, w, cell, seed, oct=5, fall=0.5):  # smooth noise, 0 to 1, about even spread
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); a = 1.0
    for _ in range(oct):
        gh, gw = max(2, int(h / cell) + 3), max(2, int(w / cell) + 3); g = r.random((gh, gw)).astype(np.float32); y = np.linspace(0, h / cell, h, dtype=np.float32); x = np.linspace(0, w / cell, w, dtype=np.float32)
        out += a * nd.map_coordinates(g, np.meshgrid(np.minimum(y, gh - 1.01), np.minimum(x, gw - 1.01), indexing='ij'), order=3 if cell > 24 else 1, mode='nearest', output=np.float32); a *= fall; cell = cell / 2
        if cell < 1.5: break
    out -= out.mean(); return np.clip(0.5 + out / (5.0 * out.std()), 0, 1)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---- the letters: strokes of a flat brush. Units: 720 to a letter's height, y up. The same shapes as src/ui/letters.js, and more of them
B, T = 100, 40
def heavy(a, b, c, d, bow=7, w=B): f = lambda t, k: (a + (c - a) * t - bow * k, b + (d - b) * t - bow * k * .3); return [(*f(0, 0), w * .9, 14), (*f(.12, .4), w, 0), (*f(.5, 1), w * 1.03, 0), (*f(.88, .5), w * .98, 0), (c, d, w * .86, 16)]
def thin(a, b, c, d, w=T, bow=3): return [(a, b, w * 1.12, 0), (a + (c - a) * .3 + bow, b + (d - b) * .3, w * .94, 0), (a + (c - a) * .7 + bow, b + (d - b) * .7, w * .97, 0), (c, d, w * 1.1, 0)]
def stem(x, top=704, w=T * 1.12): return [(x + 2, top, w * 1.16, -14), (x, top - 60, w, 0), (x - 1, 330, w * .95, 0), (x, 120, w * 1.02, 0), (x, 62, w * 1.3, 0), (x, 34, w * 2.0, 0), (x, 20, w * 2.7, 0)]
def bar(a, b, y, h=38, rise=7): return [(a, y - rise, h * .7, -24), (a + (b - a) * .3, y + rise * .5, h, 0), (a + (b - a) * .7, y - rise * .4, h, 0), (b, y + rise, h * .62, -30)]
def foot(x, l=62, r=70, h=32): return bar(x - l, x + r, 15, h, 5)
left = [(236, 676, 40, 0), (150, 694, 62, 0), (66, 560, 92, 0), (34, 360, 100, 0), (62, 150, 94, 0), (142, 26, 66, 0)]
SHAPE = {
 'C': (316, [(left + [(214, 24, 50, 0), (290, 84, 30, 0)], .35), ([(206, 690, 44, 0), (262, 676, 56, 0), (300, 622, 40, 0)], .3)]),
 'O': (404, [(left + [(196, 14, 50, 0)], .25), ([(196, 700, 44, 0), (276, 664, 66, 0), (342, 540, 92, 0), (366, 350, 98, 0), (334, 150, 86, 0), (258, 34, 62, 0), (184, 14, 44, 0)], .5)]),
 'L': (290, [(stem(84), .12), ([(40, 22, 40, -20), (120, 14, 48, 0), (210, 20, 50, 0), (276, 66, 34, 0)], .4), (bar(26, 140, 700, 30), .25)]),
 'U': (408, [([(70, 700, 46, -14), (66, 520, 42, 0), (62, 260, 44, 0), (84, 104, 58, 0), (150, 24, 66, 0), (236, 28, 56, 0), (314, 120, 40, 0)], .3), ([(330, 704, 48, -14), (328, 500, 44, 0), (328, 240, 44, 0), (332, 90, 50, 0), (364, 18, 56, 10)], .3), (bar(18, 128, 700, 30), .25), (bar(278, 386, 702, 30), .25)]),
 'R': (384, [(stem(84), .12), (foot(84, 66, 70), .25), ([(10, 668, 34, -18), (70, 692, 44, 0), (160, 698, 66, 0), (240, 634, 92, 0), (252, 536, 92, 0), (206, 430, 70, 0), (128, 376, 40, 0)], .4), (heavy(156, 392, 344, 22, 6, 92), .5)]),
 'H': (430, [(stem(72), .12), (foot(72, 58, 62), .2), (stem(340), .12), (foot(340, 56, 66), .2), (bar(76, 344, 366, 42), .35)]),
 'X': (410, [(heavy(56, 706, 342, 20), .4), (thin(336, 692, 56, 36), .5), (bar(280, 396, 702, 32), .25), (bar(8, 120, 16, 32), .25)]),
 'M': (560, [([(134, 668, T * .95, 0), (112, 480, T, 0), (84, 230, T, 0), (66, 74, T * 1.25, 0), (62, 38, T * 2, 0), (58, 20, T * 2.8, 0)], .12), (foot(58, 62, 66), .25), (heavy(126, 706, 256, 78), .35), (thin(262, 92, 366, 668), .5), (heavy(360, 706, 498, 20), .5)]),
 'V': (396, [(heavy(48, 706, 188, 20), .4), (thin(196, 34, 338, 690), .5), (bar(276, 398, 702, 32), .25)]),
 'S': (308, [([(250, 612, 34, 10), (222, 664, 42, 0), (166, 694, 52, 0), (96, 676, 64, 0), (54, 590, 80, 0), (82, 484, 94, 0), (168, 372, 102, 0), (236, 244, 94, 0), (232, 110, 74, 0), (160, 28, 56, 0), (80, 24, 46, 0), (22, 84, 32, 16)], .35)]),
 'T': (330, [(bar(8, 316, 690, 58, 10), .35), (stem(160, 690), .15), (foot(160, 60, 68), .2)]),
 'A': (402, [([(190, 660, T, 0), (150, 480, T, 0), (100, 250, T, 0), (66, 76, T * 1.2, 0), (62, 40, T * 1.9, 0), (58, 20, T * 2.8, 0)], .12), (foot(58, 54, 60), .2), (heavy(168, 708, 338, 20), .4)]),
 'N': (430, [(stem(66, 676), .12), (foot(66, 54, 58), .2), (heavy(62, 706, 330, 30, 4), .35), ([(340, 26, T, 0), (342, 300, T, 0), (342, 560, T, 0), (344, 704, T * 1.3, -14)], .35)]),
 'E': (286, [(stem(70, 690), .12), (bar(42, 244, 692, 48), .35), (bar(76, 212, 372, 42), .35), (bar(28, 264, 22, 50), .3)]),
 'I': (176, [(stem(80), .12), (bar(22, 146, 702, 32), .25), (foot(80, 60, 66), .2)]),
 ' ': (190, []), '.': (150, [([(40, 350, 70, 20), (90, 350, 60, 20)], .2)]),
}
def curve(P, gap=7):
    P = np.array(P, float); out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]; n = max(2, int(np.hypot(*(c - b)[:2]) / gap) + 1)
        for j in range(1 if i else 0, n + 1): u = j / n; q = b + u * ((c - a) / 2 + u * (a - 2.5 * b + 2 * c - d / 2 + u * (1.5 * (b - c) + (d - a) / 2))); s = u * u * (3 - 2 * u); q[2:] = b[2:] + (c - b)[2:] * s; out.append(q)
    C = np.array(out); g = np.gradient(C[:, :2], axis=0); t = np.arctan2(g[:, 1], g[:, 0]) + np.pi / 2 + np.radians(C[:, 3]); return C[:, :2], C[:, 2] / np.cos(np.radians(C[:, 3])), np.stack([np.cos(t), np.sin(t)], 1)
def word(text, size, seed=1, gap=14, dryness=1.0):  # the paint of a word: how much of it lies there (0 to 1) and how thick; size: height of a letter in pixels
    r = np.random.default_rng(seed); k = size / 720; ss = 2; pad = int(size * .12); wide = int(sum(SHAPE[c][0] + gap for c in text) * k) + 2 * pad; tall = int(size + 2 * pad); D = np.zeros((tall, wide), np.float32); H = np.zeros_like(D); x = 0
    for c in text:
        adv, strokes = SHAPE[c]; lift = r.normal(0, 4)
        for P, dry in strokes:
            q, w, n = curve(P); m = len(q); at = lambda v, a=0, b=None: [(((p[0] + x + d[0] * ww * .5 * v[i] if hasattr(v, '__len__') else p[0] + x + d[0] * ww * .5 * v) * k + pad) * ss, ((720 - (p[1] + lift + d[1] * ww * .5 * (v[i] if hasattr(v, '__len__') else v))) * k + pad) * ss) for i, (p, d, ww) in enumerate(zip(q, n, w))][a:b]
            rough = lambda: 1 + nd.gaussian_filter1d(r.normal(0, .035, m), 1.2) + nd.gaussian_filter1d(r.normal(0, .16, m), 14)
            im = Image.new('L', (wide * ss, tall * ss)); g = ImageDraw.Draw(im); g.polygon(at(rough()) + at(-rough())[::-1], fill=255); body = np.asarray(im.resize((wide, tall), Image.LANCZOS), np.float32) / 255
            im = Image.new('L', (wide * ss, tall * ss), 128); g = ImageDraw.Draw(im); hairs = int(max(10, w.max() / 3.2))
            for h in range(hairs): v = (h + r.random()) / hairs * 2 - 1; g.line(at(v * 1.02), fill=int(np.clip(128 + r.normal(0, 46), 0, 255)), width=max(1, int(w.max() / hairs * k * ss * r.uniform(.6, 1.6))))
            hair = np.asarray(im.filter(ImageFilter.GaussianBlur(.8 * ss * max(.6, k))).resize((wide, tall), Image.LANCZOS), np.float32) / 255
            im = Image.new('L', (wide * ss, tall * ss)); g = ImageDraw.Draw(im)  # where the brush runs dry
            for h in range(int(w.max() / 2.4)):
                v = r.uniform(-1.05, 1.05); a = int(m * np.clip(1 - dry * dryness * r.random() ** 1.4 * 1.15, .05, .995)); pts = at(v, a)
                if len(pts) > 1: g.line(pts, fill=int(r.uniform(90, 255)), width=max(1, int(r.uniform(1, 3.6) * k * ss)))
            gone = np.asarray(im.resize((wide, tall), Image.LANCZOS), np.float32) / 255; edge = body - nd.gaussian_filter(body, max(1, 7 * k)); lay = body * (1 - .85 * gone) * (.80 + .42 * (hair - .5) + .25 * np.clip(edge, 0, 1)); D = np.maximum(D, np.clip(lay * 1.12, 0, 1)); H = np.maximum(H, body * (.5 + hair * .6) * (1 - gone * .8))
        x += adv + gap
    return np.clip(D, 0, 1), H

# ---- a wall
class Wall:
    def __init__(s, wide, tall, ppm, seed): s.ppm = ppm; s.W, s.H = int(wide * ppm), int(tall * ppm); s.wide, s.tall, s.seed = wide, tall, seed; s.C = (np.zeros((s.H, s.W, 3), np.float32) + UNDER).astype(np.float32); s.Z = np.zeros((s.H, s.W), np.float32); s.Y, s.X = np.mgrid[0:s.H, 0:s.W].astype(np.float32); s.x = s.X / ppm - wide / 2; s.y = tall - s.Y / ppm
    n = lambda s, cell, k, oct=5, fall=.5: noise(s.H, s.W, cell * s.ppm, s.seed * 100 + k, oct, fall)
    def lay(s, m, colour, thick=.12): s.C += (np.asarray(colour) - s.C) * m[..., None]; s.Z += m * thick
    def field(s, x0, x1, y0, y1, colour, dark=None, k=0): # brushed in, with a wavering edge
        q = .004; e = (s.n(.25, 60 + k, 5) - .5) * .012; m = step(x0 - q, x0 + q, s.x + e) * step(x1 + q, x1 - q, s.x + e) * step(y0 - q, y0 + q, s.y + e) * step(y1 + q, y1 - q, s.y + e)
        c = np.asarray(colour)[None, None] * (.80 + .40 * s.n(.7, 61 + k, 6, .62))[..., None]; g = .5 * s.streak(k) + .5 * s.n(.08, 62 + k, 5); c = c * (.86 + .28 * g)[..., None]
        if dark is not None: d = step(.5, .95, s.n(.9, 63 + k, 6, .6)) * .75; c = c + (np.asarray(dark) - c) * d[..., None]
        s.C += (c - s.C) * m[..., None]; s.Z += m * .1 * (g - .3); return m
    def streak(s, k): r = np.random.default_rng(s.seed * 7 + k); a = nd.gaussian_filter(r.random((s.H // 2 + 1, s.W // 2 + 1), np.float32), (0.7, 22)); a = (a - a.mean()) / a.std() / 5 + .5; b = nd.gaussian_filter(r.random((s.H // 2 + 1, s.W // 2 + 1), np.float32), (22, .7)); b = (b - b.mean()) / b.std() / 5 + .5; q = s.n(.3, 64 + k, 3)[::2, ::2][:s.H // 2 + 1, :s.W // 2 + 1]; q = nd.zoom(q, ((s.H // 2 + 1) / q.shape[0], (s.W // 2 + 1) / q.shape[1]), order=1); m = step(.4, .6, q); return np.clip(nd.zoom(a * m + b * (1 - m), 2, order=1)[:s.H, :s.W], 0, 1)
    def line(s, pts, w, colour, a=.92, k=0, blob=None): # a ruled line by hand: w in metres
        ss = 2; im = Image.new('L', (s.W * ss, s.H * ss)); g = ImageDraw.Draw(im); P = [((x + s.wide / 2) * s.ppm * ss, (s.tall - y) * s.ppm * ss) for x, y in pts]; g.line(P, fill=255, width=max(1, round(w * s.ppm * ss)), joint='curve'); m = np.asarray(im.resize((s.W, s.H), Image.LANCZOS), np.float32) / 255; s.ink(m, colour, a, k)
    def ink(s, m, colour, a=.92, k=0): m = m * (a * (.55 + .6 * s.n(.05, 80 + k % 5, 4))).clip(0, 1); s.lay(m, colour, .1)
    def box(s, x0, x1, y0, y1, w, colour, a=.9, k=0): s.line([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0 - w / 2)], w, colour, a, k)
    def write(s, text, x, y, size, colour, seed=1, a=.96, dryness=1.0, gap=14): # x, y: left end of the foot line
        D, H = word(text, size * s.ppm, seed, gap, dryness); h, w = D.shape; pad = int(size * s.ppm * .12); X = int((x + s.wide / 2) * s.ppm) - pad; Y = int((s.tall - y) * s.ppm) + pad - h; m = np.zeros((s.H, s.W)); z = np.zeros((s.H, s.W)); a0, a1 = max(0, X), min(s.W, X + w); m[Y:Y + h, a0:a1] = D[:, a0 - X:a1 - X]; z[Y:Y + h, a0:a1] = H[:, a0 - X:a1 - X]
        c = np.asarray(colour) * (.84 + .3 * z)[..., None]; s.C += (c - s.C) * (m * a)[..., None]; s.Z += z * .30; return w / s.ppm - 2 * size * .12
    def stemwork(s, x, y0, y1, colour=OCHRE, k=0): # a slender painted stem with leaves, drops and small cups
        s.line([(x, y0), (x, y1)], .006, colour, .95, k); g = Image.new('L', (s.W * 2, s.H * 2)); d = ImageDraw.Draw(g); q = lambda a, b: ((a + s.wide / 2) * s.ppm * 2, (s.tall - b) * s.ppm * 2); y = y0 + .06; i = 0
        while y < y1 - .05:
            i += 1; big = .034 if i % 4 else .05
            for m in (-1, 1):
                P = [(x, y)] + [(x + m * big * np.sin(t * np.pi) * (1.0 + .4 * t), y + big * 1.35 * t + .01) for t in np.linspace(.12, 1, 8)]; d.line([q(*p) for p in P], fill=235, width=5, joint='curve'); e = P[-1]; d.ellipse([*q(e[0] - .006, e[1] + .006), *q(e[0] + .006, e[1] - .006)], fill=255)
                L = [(x + m * .004, y - .02), (x + m * big * .55, y - .004), (x + m * big * .75, y + .016), (x + m * big * .3, y + .008)]; d.polygon([q(*p) for p in L], fill=230)
            if i % 4 == 0: d.polygon([q(x - .028, y + .055), q(x + .028, y + .055), q(x + .010, y + .02), q(x - .010, y + .02)], fill=255); d.line([q(x - .034, y + .058), q(x + .034, y + .058)], fill=255, width=6)
            else: d.ellipse([*q(x - .008, y + .05), *q(x + .008, y + .034)], fill=255)
            y += .098
        s.ink(np.asarray(g.resize((s.W, s.H), Image.LANCZOS), np.float32) / 255, colour, .95, k + 1)
    def frieze(s, y, h, colour, x0=None, x1=None, kind='wave', k=0):
        x0 = -s.wide / 2 if x0 is None else x0; x1 = s.wide / 2 if x1 is None else x1; g = Image.new('L', (s.W * 2, s.H * 2)); d = ImageDraw.Draw(g); q = lambda a, b: ((a + s.wide / 2) * s.ppm * 2, (s.tall - b) * s.ppm * 2); n = max(1, round((x1 - x0) / (h * 1.5))); w = (x1 - x0) / n
        for i in range(n):
            x = x0 + i * w
            if kind == 'wave': P = [(x + w * (.05 + .95 * t), y + h * .5 * (1 - np.cos(t * np.pi))) for t in np.linspace(0, 1, 9)] + [(x + w * .98 - h * .5 * np.sin(a) * (1 - a / 7), y + h * .62 + h * .38 * np.cos(a) * (1 - a / 7)) for a in np.linspace(0, 4.6, 14)]; d.line([q(*p) for p in P], fill=255, width=max(2, int(h * .13 * s.ppm * 2)), joint='curve')
            else: d.arc([*q(x + w * .12, y + h), *q(x + w * .88, y - h * .4)], 180, 360, fill=255, width=max(2, int(h * .1 * s.ppm * 2))); d.ellipse([*q(x + w * .4, y + h * .62), *q(x + w * .6, y + h * .2)], fill=255); d.line([q(x, y), q(x, y + h)], fill=255, width=max(2, int(h * .08 * s.ppm * 2)))
        s.ink(np.asarray(g.resize((s.W, s.H), Image.LANCZOS), np.float32) / 255, colour, .9, k)
    def age(s, much=1.0, spare=None): # wear, cracks, lost pieces, soot and damp. spare: where little may be lost
        keep = np.zeros((s.H, s.W)) if spare is None else spare; H, W, p = s.H, s.W, s.ppm; r = np.random.default_rng(s.seed + 9)
        rub = step(.60, .82, s.n(.35, 1, 7, .68)) * step(.45, .7, s.n(.02, 2, 4)) * (1 - .75 * keep); s.C += (UNDER * .92 - s.C) * (rub * .42 * much)[..., None]
        fine = step(.80, .88, s.n(.014, 3, 4, .75)) * step(.5, .75, s.n(.5, 20, 4)) * (1 - .5 * keep); s.C += (UNDER - s.C) * (fine * .34 * much)[..., None]; s.Z -= fine * .10
        # cracks: the borders between irregular cells, only here and there
        pts = r.random((46, 2)) * [H, W]; wx = (s.n(.35, 4, 6, .6) - .5) * p * .5; wy = (s.n(.35, 5, 6, .6) - .5) * p * .5; from scipy.spatial import cKDTree
        tree = cKDTree(pts); gap = np.concatenate([(lambda d: d[:, 1] - d[:, 0])(tree.query(np.stack([(s.Y + wy)[i], (s.X + wx)[i]], 1), k=2)[0]).astype(np.float32)[None] for i in range(H)]); where = step(.5, .64, s.n(1.1, 6, 3)); width = (1.0 + 2.4 * s.n(.3, 7, 3)); crack = step(width, 0, gap) * where; lip = step(width * 4, 0, gap) * where; s.C *= (1 - .88 * crack)[..., None]; s.C += (UNDER - s.C) * ((lip - crack).clip(0, 1) * .28 * step(.4, .7, s.n(.05, 8, 3)))[..., None]; s.Z -= crack * 1.6
        # lost pieces of the coat, more along the cracks, the foot and the edges
        f = s.n(.42, 10, 8, .66) + .10 * step(p * .16, 0, gap) * where - .30 * keep + .10 * step(.5, 0, s.y); cut = np.quantile(f, 1 - .035 * much); lost = step(cut, cut + .0022, f); rim = np.clip(nd.gaussian_filter(lost, 1.6) * 2, 0, 1) * (1 - lost) * step(.35, .65, s.n(.06, 21, 4)); base = UNDER * .80 * (.62 + .6 * s.n(.03, 11, 5, .7))[..., None]; deep = step(cut + .055, cut + .062, f); base = base * (1 - .42 * deep)[..., None] + np.array([.40, .23, .15]) * (.22 * deep)[..., None]
        s.C += (base - s.C) * lost[..., None]; s.C += (IVORY * .8 - s.C) * (rim * .5)[..., None]; s.Z = s.Z * (1 - lost) - lost * (2.6 + 1.2 * s.n(.03, 12, 5, .7)) - deep * 2.6
        s.Z += (s.n(.55, 13, 4) - .5) * 9 + (s.n(.12, 14, 4) - .5) * 1.5 + (s.n(.018, 15, 4, .7) - .5) * .5 + (s.streak(33) - .5) * .5
        run = nd.gaussian_filter(np.random.default_rng(3).random((1, W)), (0, 5)); run = step(.3, 1, (run - run.min()) / np.ptp(run)); damp = run * step(.55, .8, s.n(.8, 16, 3)); s.C *= (1 - .28 * damp)[..., None]
        s.C *= (1 - .35 * step(.55, 0, s.y) * s.n(.3, 17, 5))[..., None]; s.C *= (.88 + .24 * s.n(1.6, 18, 4))[..., None]; bare = step(.62, .74, s.n(.07, 22, 5, .7)) * step(.42, .62, s.n(.5, 23, 4)) * .55; s.C += (s.C * .35 + DEEP * .5 - s.C) * (bare * step(.45, .7, s.C.mean(2)))[..., None]; s.Z -= bare * .2  # pale paint rubs off first
        s.C += (np.array([.52, .42, .31]) - s.C) * (.07 * s.n(.2, 19, 6))[..., None]
        for _ in range(int(46 * much)): x, y, a, l = r.uniform(0, W), r.uniform(0, H), r.normal(.3, .5), r.exponential(p * .09); n = int(l); xx = (x + np.arange(n) * np.cos(a)).astype(int); yy = (y + np.arange(n) * np.sin(a) + 2 * np.sin(np.arange(n) / 17)).astype(int); ok = (xx >= 0) & (xx < W) & (yy >= 0) & (yy < H); s.C[yy[ok], xx[ok]] += (UNDER - s.C[yy[ok], xx[ok]]) * .4; s.Z[yy[ok], xx[ok]] -= .5
    def save(s, name, q=84):
        im = Image.fromarray((np.clip(s.C, 0, 1) * 255 + rng.random(s.C.shape) * .99).astype(np.uint8)); im.save(f'{OUT}/{name}.jpg', quality=q, optimize=True, progressive=True); z = nd.gaussian_filter(s.Z, .8) / 1000 * s.ppm * 1.0; gy, gx = np.gradient(z); n = np.stack([-gx, gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); n = Image.fromarray(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8)).resize((s.W * 3 // 4, s.H * 3 // 4), Image.LANCZOS); n.save(f'{OUT}/{name}_n.jpg', quality=q - 2, optimize=True, subsampling=0); print(name, im.size, os.path.getsize(f'{OUT}/{name}.jpg') // 1024, os.path.getsize(f'{OUT}/{name}_n.jpg') // 1024, 'KB')

def scheme(w, fields, top=2.52, foot=.62):
    w.field(-9, 9, -1, 9, BLACK, None, 1); w.field(-9, 9, -1, foot - .09, BLACK * 1.0, DEEP * .5, 2); w.field(-9, 9, foot - .075, foot - .03, DEEP, None, 3); w.line([(-9, foot - .02), (9, foot - .02)], .007, IVORY, .85, 1); w.line([(-9, foot - .088), (9, foot - .088)], .004, OCHRE, .8, 2)
    w.field(-9, 9, top + .04, top + .30, BLACK, None, 4); w.frieze(top + .075, .075, IVORY * .92, kind='wave', k=1); w.line([(-9, top + .045), (9, top + .045)], .007, IVORY, .9, 3); w.line([(-9, top + .185), (9, top + .185)], .012, OCHRE, .9, 4); w.field(-9, 9, top + .21, 9, RED * .8, DEEP, 5); w.frieze(top + .23, .09, IVORY * .85, kind='egg', k=2)
    for i, (x0, x1, c) in enumerate(fields):
        w.field(x0, x1, foot, top, RED if c == 'r' else BLACK, DEEP if c == 'r' else None, 10 + i); e = .045; w.box(x0 + e, x1 - e, foot + e, top - e, .0055, IVORY if c == 'r' else OCHRE, .85, i); w.box(x0 + e + .016, x1 - e - .016, foot + e + .016, top - e - .016, .0028, OCHRE if c == 'r' else IVORY, .7, i)
        for X, Y, a, b in [(x0, foot, 1, 1), (x1, foot, -1, 1), (x0, top, 1, -1), (x1, top, -1, -1)]: w.line([(X + a * (e + .016), Y + b * (e + .06)), (X + a * (e + .045), Y + b * (e + .045)), (X + a * (e + .06), Y + b * (e + .016))], .004, OCHRE, .9, i)

def title():
    w = Wall(6.4, 3.2, 500, 3); scheme(w, [(-3.4, -2.02, 'b'), (-1.86, 1.62, 'r'), (1.78, 3.4, 'b')], 2.46, .62)
    for x in (-1.94, 1.70): w.stemwork(x, .66, 2.42, OCHRE)
    size = .53; D, _ = word('COLOSSEUM', 100); wide = (D.shape[1] - 24) / 100 * size; print('name wide', wide); x = -1.60; spare = step(x - .1, x, w.x) * step(x + wide + .1, x + wide, w.x) * step(1.46, 1.56, w.y) * step(2.42, 2.34, w.y)
    w.write('COLOSSEUM', x, 1.78, size, IVORY * 1.02, 4, .97, .9); w.write('VENATIO ET VELA ERUNT', x + .01, 1.565, .10, OCHRE * 1.05, 6, .9, .5, 26); w.age(1.0, spare * .8); w.save('wall_title')

def choose():
    w = Wall(6.4, 3.2, 500, 5); scheme(w, [(-2.72, -.86, 'b'), (-.70, .72, 'r'), (.88, 2.72, 'b')], 2.46, .5)
    for x in (-2.80, -.78, .80, 2.80): w.stemwork(x, .54, 2.42, OCHRE)
    w.age(.8, step(.1, .3, np.abs(w.x) - .75) * .8); w.save('wall_choose')

# ---- single things for the page, white on nothing: the style sheet gives them their colour
def alpha(a, name, q=80): h, w = a.shape; im = Image.fromarray(np.dstack([np.full((h, w, 3), 255, np.uint8), (np.clip(a, 0, 1) * 255).astype(np.uint8)])); im.save(f'{OUT}/{name}.webp', quality=q, alpha_quality=88, method=6); print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def field(w, h, seed, wet=.62, passes=3): # a broad brush drawn from left to right, a few strokes one under the other
    r = np.random.default_rng(seed); D = np.zeros((h, w), np.float32); X = np.arange(w) / w
    for i in range(passes):
        t = h * (.62 if passes > 1 else .86); c = h * .5 if passes == 1 else h * (.33 + .34 * i / (passes - 1)); n = int(t); hair = nd.gaussian_filter1d(r.normal(0, 1, n), .8); hair /= hair.std(); load = nd.gaussian_filter1d(r.normal(0, 1, n), 5); load /= load.std() + 1e-6; end = 1 - .02 * r.random() - .05 * i % .09; dip = nd.gaussian_filter1d(r.normal(0, 1, w), 90); dip = dip / dip.std() * h * .018
        for j in range(n):
            y = c - t / 2 + j; e = min(1, min(j, n - 1 - j) / (h * .03) + .25 * r.random()); a = .004 + .010 * abs(r.normal()) + .012 * (1 - e); b = end - .012 * abs(r.normal()) - .05 * max(0, -load[j] - .2) - .05 * (1 - e); body = step(a, a + .004, X) * step(b, b - .006, X); dry = step(wet, 1.0, X + .10 * hair[j] + .07 * load[j] - .1) ; grain = nd.gaussian_filter1d(r.random(w).astype(np.float32), 9); grain = (grain - .5) / grain.std() / 5 + .5; v = body * e * np.clip(.93 + .05 * hair[j] - dry * (.35 + 1.0 * grain), 0, 1); ys = y + dip; y0 = np.floor(ys).astype(int); f = ys - y0; xs = np.arange(w)
            for yy, k in ((y0, 1 - f), (y0 + 1, f)): ok = (yy >= 0) & (yy < h); D[yy[ok], xs[ok]] = np.maximum(D[yy[ok], xs[ok]], (v * np.minimum(1, k * 2))[ok])
    return np.clip(D * (.92 + .16 * noise(h, w, 60, seed)), 0, 1)
def marks():
    alpha(field(1500, 190, 2), 'brush')
    a = np.zeros((150, 5 * 60), np.float32)
    for i in range(5): f = np.rot90(field(280, 110, 40 + i, .72, 2), -1); a[5:145, i * 60 + 14:i * 60 + 46] = np.asarray(Image.fromarray(f).resize((32, 140), Image.LANCZOS))
    alpha(a, 'tally')
    for n in () if 'quick' in sys.argv else ('MURMILLO', 'THRAEX', 'SECUTOR', 'RETIARIUS'): alpha(word(n, 250, 11, 26, .8)[0], f'name_{n.lower()}')

# ---- small paintings of our own men and their gear: their pictures (tools/ui/small_shots.js) in four tones with a dark contour, on a ground of one colour
def small(folder):
    GROUND = dict(murmillo=np.array([.16, .25, .24]), thraex=np.array([.11, .09, .085]), secutor=RED * .82, retiarius=np.array([.60, .39, .13]))
    BOX = dict(bust=(.13, .0, .89, .68), helmet=(.03, .03, .97, .97), shield=(.03, .03, .97, .97), galerus=(.03, .03, .97, .97), weapon=(.03, .03, .97, .97), trident=(.34, .12, .56, .34), net=(.65, .68, .95, .98))
    for kind in GROUND:
        for what in ('bust', 'weapon', 'shield', 'helmet', 'galerus', 'net'):
            src = f'{folder}/{kind}_{"weapon" if what == "net" else what}.png'
            if not os.path.exists(src) or (what == 'net' and kind != 'retiarius'): continue
            im = Image.open(src).convert('RGBA'); W, H = (384, 448) if what == 'bust' else (320, 320); b = BOX['trident' if kind == 'retiarius' and what == 'weapon' else what]; w, h = im.size
            if what in ('bust',): box = [b[0] * w, b[1] * h, b[2] * w, b[3] * h]
            elif kind == 'retiarius' and what in ('weapon', 'net'): box = [b[0] * w, b[1] * h, b[2] * w, b[3] * h]
            else: q = im.getchannel('A').getbbox(); m = max(q[2] - q[0], q[3] - q[1]) * .60; cx, cy = (q[0] + q[2]) / 2, (q[1] + q[3]) / 2; box = [cx - m, cy - m, cx + m, cy + m]
            a = W / H; bw, bh = box[2] - box[0], box[3] - box[1]
            if bw / bh > a: d = (bw - bh * a) / 2; box[0] += d; box[2] -= d
            else: d = bh - bw / a; box[3] -= d
            im = im.transform((W * 2, H * 2), Image.EXTENT, box, Image.BICUBIC); A = np.asarray(im.getchannel('A'), np.float32) / 255; C = np.asarray(im.convert('RGB'), np.float32) / 255; H2, W2 = A.shape; seed = sum(map(ord, kind + what))
            C = np.stack([nd.median_filter(C[..., i], 9) for i in range(3)], 2); L = C @ np.array([.3, .59, .11], np.float32); L = nd.gaussian_filter(L * A, 3) / np.maximum(nd.gaussian_filter(A, 3), .05); L = L + (noise(H2, W2, 40, seed, 3) - .5) * .07; hair = nd.gaussian_filter(np.random.default_rng(seed).random((H2, W2)).astype(np.float32), (1.2, 9)); hair = (hair - hair.mean()) / hair.std(); L += hair * .018
            T = np.full_like(L, .30); 
            for t, v in ((.24, .52), (.44, .78), (.66, 1.02), (.85, 1.25)): T += (v - T) * step(t - .015, t + .015, L)
            hue = C / np.maximum(C @ np.array([.3, .59, .11], np.float32), .08)[..., None]; hue = np.clip(hue, 0, 2.6); hue = nd.gaussian_filter(hue, (3, 3, 0)); warm = np.array([1.12, .99, .70]); P = (.16 * warm + .84 * np.clip(hue, 0, 9) ** 1.35 * np.array([1.06, .97, .86], np.float32)) * T[..., None] * .56 * (1 + .05 * hair[..., None])
            g = np.hypot(*np.gradient(nd.gaussian_filter(C @ np.array([.3, .59, .11], np.float32), 1.6))); ink = step(.035, .075, g) * (noise(H2, W2, 14, seed + 1, 3) * .7 + .45); out = np.clip(nd.gaussian_filter(nd.maximum_filter(A, 7), 1.4) - A * .0, 0, 1); rim = np.clip(out - nd.minimum_filter(A, 5), 0, 1); P += (np.array([.10, .055, .04]) - P) * np.clip(ink * .75 + rim * .85, 0, 1)[..., None]
            base = GROUND[kind] if what == 'bust' else np.array([.105, .088, .082]); G = base * (.78 + .5 * noise(H2, W2, 160, seed + 2, 6, .6) + .035 * hair)[..., None]; Z = G + (P - G) * out[..., None]
            rub = step(.66, .86, noise(H2, W2, 90, seed + 3, 7, .7)) * .22 + step(.90, .95, noise(H2, W2, 10, seed + 4, 3)) * .2; Z += (UNDER * .8 - Z) * rub[..., None]; Z *= (.94 + .12 * noise(H2, W2, 5, seed + 5, 2))[..., None]
            Image.fromarray((np.clip(Z, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS).save(f'{OUT}/pic_{kind}_{what}.webp', quality=82, method=6)
    print('small paintings', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if f.startswith('pic_')) // 1024, 'KB')

if __name__ == '__main__':
    if sys.argv[1:2] == ['small']: small(sys.argv[2])
    else:
        for n in [a for a in sys.argv[1:] if a != 'quick'] or ['title', 'choose', 'marks']: globals()[n]()
