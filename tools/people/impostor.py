"""Packs the pictures made by impostor.mjs into far_c.webp (colour + cut-out) and far_n.webp (direction + which tint). usage: impostor.py raw-dir
Small pictures lose what makes a seated body readable: the crease under the lap, the gap between the knees, the ridges of the folds. So the relief is
measured in the large picture and drawn into the colour, and the directions are tilted further, before everything is made small.
far_n blue: 0 leather and stripes, .25 hair (stored as light and dark only, mean HAIR), .5 skin, 1 cloth."""
import numpy as np, json, sys, os; from PIL import Image; from scipy import ndimage as nd
AZ, EL, POSES, COLS = 8, [-18, 18], 8, 72; CW, CH, S = 56, 70, 4; RW, RH, PX = 192, 288, 128  # cell in pixels; picture of impostor.mjs in pixels, and its pixels per metre
SIZE = [1.36, 1.70]; ZOOM = [1, 1, 1, 1, 1, 1.14, 1.14, 1.35]; PAD, BASE, HAIR = .02, -.2, .22  # a cell shows this many metres, times ZOOM for arms in the air and for standing
FOLD, CREASE, LAP, TILT = .9, 1.5, .16, 1.55  # strength of small folds, of deep creases, of light on what faces up, and of the directions
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import body as B; OUT = B.ASSETS; d = sys.argv[1]
names = [o['name'] for o in json.load(open(f'{OUT}/people.json'))['outfits'] if o['seated'] and os.path.exists(f"{d}/{o['name']}_normal_1.raw")]
n = len(names) * POSES * AZ * 2; rows = -(-n // COLS); col = np.zeros((rows * CH, COLS * CW, 4), np.float32); nor = np.zeros((rows * CH, COLS * CW, 3), np.float32); nor[:] = .5
G = lambda x, s: nd.gaussian_filter(x, s if np.isscalar(s) or x.ndim == 2 else s)
def relief(q, m):
    """Curvature of the surface at two widths: above 0 on ridges, below 0 in creases."""
    o = []; nx, ny = (q[..., 0] * 2 - 1) * m, (q[..., 1] * 2 - 1) * m
    for s in (1.6, 5.):
        w = G(m, s) + .02; a, b = G(nx, s) / w, G(ny, s) / w; o.append((np.gradient(a, axis=1) - np.gradient(b, axis=0)) * m * s)
    return o
def small(a, z):
    """Cuts the figure out, feet at the lower edge, and averages it down to one cell."""
    w, h = SIZE[0] * z * PX, SIZE[1] * z * PX; x0 = RW / 2 - w / 2; k = 48; p = np.pad(a, ((k + 60, 0), (k, k), (0, 0)))
    box = (x0 + k, RH + 60 + k - h, x0 + k + w, RH + 60 + k); return np.dstack([np.asarray(Image.fromarray(p[..., c]).resize((CW, CH), Image.BOX, box)) for c in range(a.shape[2])])
for o, name in enumerate(names):
    R = [{h: np.fromfile(f'{d}/{name}_{h}_{e}.raw', np.uint8).reshape(POSES * RH, AZ * RW, 4)[::-1].astype(np.float32) / 255 for h in ('colour', 'normal')} for e in range(2)]; cells = []
    for e in range(2):
        for p in range(POSES):
            for v in range(AZ):
                y, x = p * RH, v * RW; c, q = R[e]['colour'][y:y + RH, x:x + RW].copy(), R[e]['normal'][y:y + RH, x:x + RW]
                if p < 7: c[:14] = 0  # nothing but the hems of the row above gets this high
                a = (c[..., 3] > .5).astype(np.float32); lin = c[..., :3] ** 2.2; tag = q[..., 2].copy(); up = np.arange(RH)[:, None] < RH - (1.45 if p == 7 else 1.05) * PX * (.78 if name.startswith('boy') else 1); other = (tag < .25) & (a > 0) & up; ys = np.where(other.sum(1) > 3)[0]
                hair = np.zeros_like(other)
                if len(ys): hair[ys[0]:ys[0] + int(.25 * PX)] = other[ys[0]:ys[0] + int(.25 * PX)]
                cells.append((e, p, v, a, lin, q, tag, hair))
    L = np.array([.3, .6, .1], np.float32); hs = [t[4][t[7]] @ L for t in cells]; hm = max(.004, np.concatenate(hs).mean()) if sum(map(len, hs)) else .02
    for e, p, v, a, lin, q, tag, hair in cells:
        fold, deep = relief(q, a); ny = q[..., 1] * 2 - 1; cloth = np.clip((tag - .7) / .2, 0, 1); body = np.where(hair, .5, .35 + .65 * cloth)
        k = 1 + body * (FOLD * np.clip(fold, -.45, .25) + CREASE * np.clip(deep, -.4, .12)) + LAP * cloth * (ny - .15); lin = lin * np.clip(k, .28, 1.35)[..., None]
        if hair.any(): g = np.clip(lin @ L / hm, .02, 4) ** .55; g = np.clip(g * HAIR, 0, .8); lin = np.where(hair[..., None], g[..., None], lin); tag = np.where(hair, .25, tag)
        t = np.stack([(q[..., 0] * 2 - 1) * TILT, (q[..., 1] * 2 - 1) * TILT], -1); l = np.linalg.norm(t, axis=-1, keepdims=True); t = t / np.maximum(1, l / .97) * .5 + .5
        s = small(np.dstack([a, lin * a[..., None], t * a[..., None], tag * a]), ZOOM[p]); w = s[..., :1]; r = s[..., 1:] / np.maximum(w, 1e-4); near = nd.distance_transform_edt(w[..., 0] < .02, return_distances=False, return_indices=True); r = r[near[0], near[1]]  # colour runs on under the cut-out, so small copies stay clean
        z = r[..., :3]; lu = z @ L; ww = np.ones_like(lu); z = z * np.clip(1 + .55 * (lu / np.maximum(1e-4, G(lu, 1.1)) - 1), .6, 1.4)[..., None]  # a little sharper, as every small photograph is
        i = o * POSES * AZ * 2 + p * AZ * 2 + e * AZ + v; Y, X = i // COLS * CH, i % COLS * CW; col[Y:Y + CH, X:X + CW] = np.dstack([np.clip(z, 0, 1) ** (1 / 2.2), w]); nor[Y:Y + CH, X:X + CW] = r[..., 3:]
Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/far_c.webp', quality=84, method=6, alpha_quality=80); Image.fromarray((np.clip(nor, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/far_n.webp', quality=76, method=6)
json.dump(dict(outfits=names, az=AZ, el=EL, poses=POSES, cols=COLS, rows=rows, size=SIZE, zoom=ZOOM, pad=PAD, base=BASE, hair=HAIR, states=dict(idle=[0, 0], talk=[1, 0], lean=[2, 0], clap=[3, 2.2], cheer=[5, .8], stand=[7, 0])), open(f'{B.WORK}/out/_far.json', 'w')); print(len(names), 'outfits', col.shape, os.path.getsize(f'{OUT}/far_c.webp'), os.path.getsize(f'{OUT}/far_n.webp'))
