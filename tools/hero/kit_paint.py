"""Relief and surface of the kit: motifs as height in metres, metal, linen, leather, wood, wool. Painters return colour (linear), roughness, metal, height."""
import numpy as np, os, sys
from kit_lib import *
WORK = os.environ.get('KIT_WORK', '/tmp/kit/work')

# ---- borders: s along, d across (metres)
def bead(s, d, p, r): x = (s / p % 1 - .5) * p; return np.sqrt(np.clip(r * r - x * x - d * d, 0, None))
def cord(d, r): return np.sqrt(np.clip(r * r - d * d, 0, None))
def rope(s, d, p, r): return cord(d, r) * (.45 + .55 * np.abs(np.sin(np.pi * (s / p + d / r * .32))) ** .6)
def groove(d, w): return -np.clip(1 - np.abs(d) / w, 0, 1)
def egg(s, d, p, w): # egg and dart
    x = (s / p % 1 - .5) * p; e = np.sqrt(np.clip(1 - (x / (p * .30)) ** 2 - (d / (w * .5)) ** 2, 0, 1)); f = np.clip(1 - np.abs(np.hypot(x / (p * .40), d / (w * .62)) - 1) / .13, 0, 1) * .6; q = np.abs(np.abs(x) - p / 2); return np.maximum(np.maximum(e, f), np.clip(1 - q / (p * .05 * (1 + d / w)), 0, 1) * .5 * (np.abs(d) < w / 2))
def leafshape(x, y): # x along 0..1, y across; height 0..1
    w = .30 * np.sin(np.pi * np.clip(x, 0, 1) ** .8) ** .9 + 1e-6; q = np.abs(y) / w; b = np.where((x > 0) & (x < 1) & (q < 1), (1 - q ** 2.2) ** .5, 0); return b * (.72 + .28 * np.clip(q * 3, 0, 1)) * (1 - .10 * np.abs(np.sin((x * 9 + q * 1.4) * np.pi)) * (q > .12))
def laurel(s, d, p, w, berries=True): # garland along s
    H = np.maximum(cord(d, w * .045) / (w * .045) * .45, 0)
    for sg in (1, -1):
        for o in (0., .5):
            for sh in (-1, 0, 1):
                x0 = (np.floor(s / p) + o * .5 + sh + (.25 if sg < 0 else 0)) * p; dx = s - x0; dy = d * sg; a = .50 if o == 0 else .95; L = w * (.60 if o == 0 else .46); cx, sx = np.cos(a), np.sin(a); H = np.maximum(H, leafshape((dx * cx + dy * sx) / L, (-dx * sx + dy * cx) / L) * (1 if o == 0 else .85) * (dy > -w * .04))
    if berries: x = (s / p % 1 - .5) * p; H = np.maximum(H, np.sqrt(np.clip(1 - ((x - p * .12) ** 2 + (np.abs(d) - w * .40) ** 2) / (w * .055) ** 2, 0, 1)) * .8)
    return H
def along(x, poly, closed=True, h=.0008): # distance along and across a line
    p = dense(poly, h, closed); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d, i = cKDTree(p).query(x.q.reshape(-1, 2), distance_upper_bound=.05); i = i.clip(0, len(p) - 1); tn = np.gradient(p, axis=0); tn /= np.linalg.norm(tn, axis=1, keepdims=True) + 1e-12; r = x.q.reshape(-1, 2) - p[i]; sd = r[:, 0] * tn[i, 1] - r[:, 1] * tn[i, 0]; al = (r * tn[i]).sum(1); s = t[i] + np.clip(al, -h, h)
    return s.reshape(x.shape), np.where(np.isfinite(d), np.copysign(np.minimum(d, .05), sd), .05).reshape(x.shape), t[-1]
def fit(L, p): return L / max(1, round(L / p))
def stamp(x, H, img, c, size, ang=0., height=.002, add=False, alpha=None):
    """Lays a picture of heights (rows go down, 0..1) on the plate: size (w,h) in metres, turned by ang."""
    c = np.asarray(c, float); r = np.hypot(*size) / 2; sl = np.s_[max(0, int((c[0] - r - x.q[0, 0, 0]) / x.m)):max(0, int((c[0] + r - x.q[0, 0, 0]) / x.m)) + 1, max(0, int((c[1] - r - x.q[0, 0, 1]) / x.m)):max(0, int((c[1] + r - x.q[0, 0, 1]) / x.m)) + 1]; q = x.q[sl] - c
    if q.size == 0: return H
    ca, sa = np.cos(ang), np.sin(ang); a = q[..., 0] * ca + q[..., 1] * sa; b = -q[..., 0] * sa + q[..., 1] * ca; h, w = img.shape; sm = gaussian_filter(img, max(0, .45 * x.m * h / size[1])) if x.m * h / size[1] > 1 else img
    v = map_coordinates(sm, [(.5 - b / size[1]) * (h - 1), (a / size[0] + .5) * (w - 1)], order=1, cval=0) * height; H[sl] = H[sl] + v if add else np.maximum(H[sl], v); return H
def line(x, H, poly, r, height=None, taper=None):
    """A raised line along a curve; r may change along it."""
    p = dense(poly, .0006, False); lo, hi = p.min(0) - np.max(r) * 1.2, p.max(0) + np.max(r) * 1.2; i0 = np.clip(((lo - x.q[0, 0]) / x.m).astype(int), 0, None); i1 = np.clip(((hi - x.q[0, 0]) / x.m).astype(int) + 2, 0, None); sl = np.s_[i0[0]:i1[0], i0[1]:i1[1]]; q = x.q[sl]
    if q.size == 0: return H
    d, i = cKDTree(p).query(q.reshape(-1, 2), distance_upper_bound=np.max(r) * 1.2); rr = np.interp(np.arange(len(p)) / (len(p) - 1), np.linspace(0, 1, np.size(r)), np.atleast_1d(r)) if np.size(r) > 1 else np.full(len(p), float(r)); R = rr[i.clip(0, len(p) - 1)]; v = np.where(d < R, np.sqrt(np.clip(1 - (d / R) ** 2, 0, 1)) * (R if height is None else height * R / np.max(r)), 0).reshape(q.shape[:2]); H[sl] = np.maximum(H[sl], v); return H
def spiral(c, r0, r1, turns, a0, n=90): t = np.linspace(0, 1, n); r = r0 + (r1 - r0) * t ** .8; a = a0 + turns * 2 * np.pi * t; return np.stack([c[0] + np.cos(a) * r, c[1] + np.sin(a) * r], 1)

# ---- pictures of relief, made once
_im = {}
def picture(name):
    if name not in _im:
        f = f'{WORK}/relief_{name.replace(":", "_")}.npy'
        if not os.path.exists(f): import kit_relief; kit_relief.make(name, f)
        _im[name] = np.load(f)
    return _im[name]

# ---- metal
def planish(x, R=.35, cell=.007, seed=0, amount=1.):
    """Marks of the planishing hammer: overlapping, nearly flat facets."""
    st = max(1, int(.0012 / x.m)); q = x.P[::st, ::st].reshape(-1, 3); lo = q.min(0) - cell; n = np.maximum(1, ((q.max(0) + cell - lo) / cell).astype(int)); g = np.unique(((q - lo) / cell).astype(int), axis=0); r = Rand(seed); c = lo + (g + .5 + r.uniform(-.55, .55, g.shape)) * cell; d, _ = cKDTree(c).query(q, k=2); h = np.minimum(d[:, 0] ** 2, d[:, 0] ** 2 * .5 + d[:, 1] ** 2 * .5) / (2 * R); h = h.reshape(x.P[::st, ::st].shape[:2])
    h = gaussian_filter(h, 1.0); return amount * map_coordinates(h, np.meshgrid(np.linspace(0, h.shape[0] - 1, x.shape[0]), np.linspace(0, h.shape[1] - 1, x.shape[1]), indexing='ij'), order=1)
def scratches(x, n, L=(.01, .05), seed=0, ang=None, spread=.35, curve=.15):
    """Fine lines, 0..1. n for each square decimetre. ang: main direction in the map, or none."""
    im = Image.new('L', (x.shape[1] * 2, x.shape[0] * 2)); d = ImageDraw.Draw(im); r = Rand(seed); W, H = np.array(x.shape) * x.m; N = int(n * W * H * 100)
    for _ in range(N):
        a = r.uniform(0, np.pi) if ang is None else ang + r.normal() * spread; l = np.exp(r.uniform(np.log(L[0]), np.log(L[1]))); p = np.array([r.uniform(0, W), r.uniform(0, H)]); k = r.normal() * curve; q = []
        for t in np.linspace(0, 1, 5): q.append(p); p = p + np.array([np.cos(a), np.sin(a)]) * l / 4; a += k / 4
        d.line([(b[1] / x.m * 2, b[0] / x.m * 2) for b in q], fill=int(60 + 195 * r.rand() ** 2.2), width=1)
    return np.asarray(im.resize((x.shape[1], x.shape[0]), Image.BOX), float) / 255
BRONZE = dict(bright=np.array([.87, .605, .285]), mid=np.array([.68, .430, .180]), brown=np.array([.23, .125, .055]), dark=np.array([.055, .032, .018]))
SILVER = dict(bright=np.array([.90, .885, .85]), mid=np.array([.70, .67, .62]), brown=np.array([.20, .17, .14]), dark=np.array([.045, .04, .035]))
IRON = dict(bright=np.array([.62, .57, .50]), mid=np.array([.46, .42, .37]), brown=np.array([.14, .095, .065]), dark=np.array([.05, .04, .035]))
DUST = srgb('#b79a72')
def metal(x, h, tone=BRONZE, seed=0, hammer=1., rough=.20, dents=6, scratch=60, tarnish=.35, dust=.25, ang=None, silver=None, inner=False, even=0.):
    """h: relief so far. Fills in hammer marks, dents and scratches, and colours by wear once the hollows are known."""
    r = Rand(seed + 11); h = h.copy(); smooth = np.exp(-np.abs(h - gaussian_filter(h, max(1, .003 / x.m))) / 1e-4)
    if hammer: h += planish(x, seed=seed) * hammer * 1.0
    A = np.ptp(x.u) * np.ptp(x.v)
    for _ in range(int(dents * A * 100)): # knocks from blades and falls
        c = np.array([r.uniform(x.u.min(), x.u.max()), r.uniform(x.v.min(), x.v.max())]); big = r.rand() < .10; w = r.uniform(.006, .013) if big else r.uniform(.002, .006); a = r.uniform(0, 3.14); el = r.uniform(1, 1.8) if big else r.uniform(1, 4.5); q = x.q - c; b = np.exp(-((q[..., 0] * np.cos(a) + q[..., 1] * np.sin(a)) / (w * el)) ** 2 - ((-q[..., 0] * np.sin(a) + q[..., 1] * np.cos(a)) / w) ** 2); h -= b * w * (r.uniform(.05, .10) if big else r.uniform(.05, .14))
    sc = scratches(x, scratch, seed=seed, ang=ang) if scratch else np.zeros(x.shape); deep = scratches(x, scratch * .09, (.012, .075), seed + 5, ang) if scratch else sc; h -= sc * 2.6e-5 + deep * 1.5e-4; edge = np.exp(-x.d / .0022) if x.d.max() < .9 else np.zeros(x.shape)
    pr = np.zeros(x.shape) # prints of fingers: small ovals of fine ridges, dull on the bright metal
    for _ in range(int(min(60, 9 * A * 100)) if not inner and x.m < .0012 else 0):
        c = np.array([r.uniform(x.u.min(), x.u.max()), r.uniform(x.v.min(), x.v.max())]); a = r.uniform(0, 3.14); q = x.q - c; X, Y = q[..., 0] * np.cos(a) + q[..., 1] * np.sin(a), -q[..., 0] * np.sin(a) + q[..., 1] * np.cos(a); pr = np.maximum(pr, sstep(1., .6, (X / .0085) ** 2 + (Y / .0125) ** 2) * r.uniform(.4, 1.) * (.62 + .38 * np.sin(np.hypot(X, Y * .7 + .004) / .00055 * 2 * np.pi * min(1., .0003 / x.m))))
    out = dict(h=h, c=np.zeros(x.shape + (3,)), r=np.zeros(x.shape), m=np.ones(x.shape))
    def finish(x):
        P = x.P; n1 = fbm(P, 16, 4, seed); n2 = fbm(P, 70, 3, seed + 4); n3 = fbm(P, 340, 2, seed + 9); st = max(1., .0022 / x.m); up = np.clip((h - gaussian_filter(h, st)) / 2.2e-4, -1, 1); hollow = np.clip((1 - x.cav) * 2.2 + np.clip(-up, 0, 1) * .5, 0, 1); high = np.clip(up, 0, 1)
        n1 = n1 * (1 - even); t = np.clip(tarnish + .55 * n1 + .22 * n2 * (1 - even) - .55 * high - .6 * edge * (.6 + .8 * n2) + .55 * (1 - x.ao) + (.45 if inner else 0), 0, 1); T = tone; c = lerp(T['bright'], T['mid'], sstep(.15, .85, t)[..., None]); c = lerp(c, T['brown'], (sstep(.62, 1.25, t + .35 * hollow) * .75)[..., None]); c = lerp(c, T['dark'], (sstep(.30, .95, hollow) * .82)[..., None])
        c = c * (1 + .05 * n3 + .04 * n2)[..., None]; c = lerp(c, T['bright'] * 1.06, (np.clip(sc * .34 + deep * 1.0, 0, 1) * (1 - hollow) * .85)[..., None])
        c = lerp(c, T['bright'] * 1.12, (np.clip(edge * (.75 + .9 * n2) + .35 * high, 0, 1) * (1 - hollow) * .55)[..., None]) # rubbed bright where it stands out
        ro = rough - .03 + .18 * t + .07 * np.abs(n2) * (1 - even) + .05 * n3 + .44 * hollow - .08 * high + .10 * sc + .16 * pr - .12 * edge + .22 * (1 - even) * sstep(.35, .75, fbm(P, 28, 4, seed + 20) * .5 + .5) + .10 * sstep(.1, .5, fbm(P * [1, .25, 1], 60, 3, seed + 21)) * (.6 if not inner else 1.2) * (1 - even) # hands and breath leave dull patches
        if silver is not None: k = np.clip(silver(x), 0, 1) * (1 - .8 * hollow); c = lerp(c, SILVER['bright'] * (1 - .25 * t)[..., None], k[..., None])
        me = 1 - .55 * sstep(.45, 1., hollow); du = np.clip(dust * (.20 + .9 * hollow + .5 * np.clip(x.N[..., 1], 0, 1) ** 2 + .7 * n2 * .5), 0, 1) * sstep(-.3, .5, n1 + .5 * n2 + .3) * (1 - .8 * even); c = lerp(c, DUST * .8, (du * .55)[..., None]); me = me * (1 - .6 * du); ro = lerp(ro, .85, du * .8); x.r.update(c=c, r=np.clip(ro, .12, .95), m=me)
    out['finish'] = finish; return out

# ---- cloth, leather, wood
def weave(x, u, v, p=.0011, amp=1.4e-4): # plain linen weave
    a = np.sin(np.pi * u / p), np.sin(np.pi * v / p); k = ((np.floor(u / p) + np.floor(v / p)) % 2); return amp * np.where(k > 0, np.abs(a[0]) * .6 + .5, np.abs(a[1]) * .6 + .35)
LINEN, LEATHER, WOOL = srgb('#d3c5a6'), srgb('#5a3319'), srgb('#7c1f1a')
def cloth(x, h, col=LINEN, seed=0, p=.0011, dirt=.5, sweat=.4, amp=1.4e-4, uv=None, soft=False, deep=False):
    u, v = (x.u, x.v) if uv is None else uv; big = x.m > p * .55; wob = fbm(x.P, 60, 3, seed) * .0009; h = h + (weave(x, u + wob, v + wob * .7, max(p, x.m * 2.2), amp) if not big else noise(np.stack([u / (2.2 * x.m), v / (6 * x.m)], -1), seed) * amp * .5) + fbm(np.stack([u * 1, v * .12], -1), 700, 2, seed + 2) * amp * .7
    def finish(x):
        if soft: x.ao = np.clip(gaussian_filter(x.ao, .009 / x.m), .42, 1) # folds that lie in each other would leave spots
        elif deep: x.ao = np.clip(.04 + 1.0 * gaussian_filter(x.ao, .005 / x.m), .36, 1); x.cav = 1 - .5 * (1 - x.cav)  # linen lets light through: no fold is black
        n1 = fbm(x.P, 14, 4, seed); n2 = fbm(x.P, 55, 3, seed + 3); hol = np.clip((1 - x.cav) * 1.6, 0, 1); thr = fbm(np.stack([u * .15, v], -1), 420, 2, seed + 6) * .5 + fbm(np.stack([u, v * .15], -1), 420, 2, seed + 7) * .5; c = np.asarray(col) * (1 + .10 * n1 + .16 * thr)[..., None]; d = np.clip(dirt * (.30 + .7 * n1 + (0 if deep or soft else .6) * hol + .3 * n2), 0, 1); c = lerp(c, srgb('#8a6d49') * c / np.maximum(np.asarray(col).mean(), .2) * .9 + srgb('#6b5236') * .25, (d * .75)[..., None]); s = sstep(.12, .5, fbm(x.P, 9, 3, seed + 12)) * sweat; c = lerp(c, c * srgb('#d9c08c') * .9, s[..., None]); e = np.clip(1 - np.abs(fbm(x.P, 9, 3, seed + 12) - .16) / .035, 0, 1) * sweat * .35; c = lerp(c, c * .72, e[..., None]); c = c if deep or soft else c * (.62 + .38 * x.cav)[..., None]; x.r.update(c=c, r=np.clip(.95 - .08 * s + .06 * n2, .8, 1), m=np.zeros(x.shape))
    return dict(h=h, c=np.zeros(x.shape + (3,)), r=np.ones(x.shape), m=np.zeros(x.shape), finish=finish)
def leather(x, h, col=LEATHER, seed=0, wear=.6, stitch=None, dust=.3):
    P = x.P; cr = np.abs(fbm(P, 190, 3, seed)); h = h + 7e-5 * noise(P * 900, seed) - 9e-5 * np.clip(1 - cr / .07, 0, 1) * (fbm(P, 30, 2, seed + 1) > -.1) + 1.6e-4 * fbm(P, 60, 3, seed + 2); st = 0.
    if stitch is not None: s, d = stitch; k = (s / .0045 % 1 - .5) * .0045; st = np.clip(1 - (k / .0016) ** 2 - (d / .00055) ** 2, 0, 1) ** .5; h = h - 2.2e-4 * np.clip(1 - np.abs(d) / .0011, 0, 1) + st * 3.2e-4
    def finish(x):
        n1 = fbm(P, 18, 4, seed); n2 = fbm(P, 90, 3, seed + 5); ed = np.clip(1 - x.d / .0022, 0, 1) if x.d.max() < .9 else 0 * x.u; hi = np.clip((h - gaussian_filter(h, max(1, .002 / x.m))) / 2e-4, 0, 1); hol = np.clip((1 - x.cav) * 1.7, 0, 1); c = np.asarray(col) * (1 + .22 * n1 + .15 * n2)[..., None]; w = np.clip(wear * (.7 * ed + .5 * hi + .35 * sstep(.1, .6, n1)), 0, 1); c = lerp(c, np.asarray(col) * 2.0 + .035, (w * .7)[..., None]); c = lerp(c, np.asarray(col) * .28, (hol * .8)[..., None]); du = np.clip(dust * (.25 + .7 * hol + .6 * n2), 0, 1); c = lerp(c, DUST * .8, (du * .5)[..., None]); grip = sstep(-.05, .45, fbm(P, 11, 3, seed + 31)) * (1 - du); c = c * (1 - .38 * grip * (1 - .7 * w))[..., None]; ro = .50 + .08 * n1 + .34 * du - .14 * w - .15 * grip # dark and smooth where hands and sweat have greased it, dull where dust lies
        if stitch is not None: c = lerp(c, srgb('#c9b48a') * .8, (st > .05)[..., None] * .9); ro = np.where(st > .05, .85, ro)
        x.r.update(c=c, r=ro, m=np.zeros(x.shape))
    return dict(h=h, c=np.zeros(x.shape + (3,)), r=np.ones(x.shape), m=np.zeros(x.shape), finish=finish)
def wood(x, h, col=srgb('#8a6238'), seed=0, axis=1, polish=.5, dust=.2):
    a, b = (x.u, x.v) if axis == 1 else (x.v, x.u); w = fbm(np.stack([a, b * .08], -1), 40, 3, seed) * .012; ring = noise(np.stack([(a + w) * 260, b * 2.2], -1), seed); fib = noise(np.stack([(a + w * .3) * 1900, b * 26], -1), seed + 1); por = np.clip(noise(np.stack([a * 2300, b * 60], -1), seed + 2) - .55, 0, 1); h = h + 5e-5 * fib + 6e-5 * ring - 2.0e-4 * por
    def finish(x):
        n1 = fbm(x.P, 12, 3, seed); hol = np.clip((1 - x.cav) * 1.5, 0, 1); c = np.asarray(col) * (1 + .30 * ring + .14 * fib + .15 * n1)[..., None]; c = lerp(c, np.asarray(col) * .35, (np.clip(por * 1.6 + hol * .7, 0, 1) * .7)[..., None]); x.r.update(c=lerp(c, DUST * .8, (np.clip(dust * (.4 + n1 + hol), 0, 1) * .5)[..., None]), r=np.clip(.76 - .38 * polish + .12 * n1 + .25 * por + .15 * dust * hol, .3, .95), m=np.zeros(x.shape))
    return dict(h=h, c=np.zeros(x.shape + (3,)), r=np.ones(x.shape), m=np.zeros(x.shape), finish=finish)
def worn_wood(x, h, col=srgb('#6b4a2e'), seed=0):
    """Turned wood that a sweating hand has gripped for years: oiled, never varnished. Dull, because the pores and the lines of the chisel stand open; greasy and dark where the hand rubs, grey and dry in the hollows, with
    cracks along the grain, dents, and pale bruises on what stands out. The smooth one shone like plastic."""
    r_ = wood(x, h, col, seed, polish=.25, dust=.35); a, b = x.u, x.v; lines = np.sin(b * 2 * np.pi / .0011 + 2.5 * noise(np.stack([a * 30, b * 300], -1), seed + 5)) * (.5 + .5 * noise(np.stack([a * 6, b * 420], -1), seed + 6))
    c0 = noise(np.stack([a * 210 + .8 * noise(np.stack([a * 60, b * 120], -1), seed + 9), b * 26], -1), seed + 7); crack = np.clip(1 - np.abs(c0) / .055, 0, 1) * np.clip(noise(np.stack([a * 70, b * 34], -1), seed + 8) * 2.2 - .35, 0, 1); dent = np.clip(noise(x.P * 330, seed + 10) - .42, 0, 1) * 2.; scuff = np.clip(noise(np.stack([a * 520 + b * 260, b * 90 - a * 60], -1), seed + 11) - .5, 0, 1) * 2.
    r_['h'] = r_['h'] + 2.2e-5 * lines - 3.2e-4 * crack - 2.6e-4 * dent - 4e-5 * scuff; base = r_['finish']
    def finish(x):
        base(x); out = np.clip((x.cav - .72) * 3.5, 0, 1); n2 = fbm(x.P, 70, 3, seed + 12); grease = np.clip(.45 + 1.1 * n2, 0, 1); c = x.r['c'] * (1 - .30 * grease)[..., None]; pale = np.clip(out * scuff * 1.3 + .2 * scuff, 0, 1) * .3; c = lerp(c, np.asarray(srgb('#a98a62')), pale[..., None]); c = lerp(c, np.asarray(col) * .10, (np.clip(crack * 1.2, 0, 1) * .85)[..., None]); c = lerp(c, DUST * .55, (np.clip(dent * .8 + .15 * np.clip(-n2, 0, 1), 0, 1) * .35)[..., None])
        x.r.update(c=c, r=np.clip(.80 - .17 * grease + .12 * scuff + .15 * crack + .05 * lines, .58, .96))
    r_['finish'] = finish; return r_
def flat(x, col, r=.7, m=0.): return dict(h=np.zeros(x.shape), c=np.broadcast_to(np.asarray(col, float), x.shape + (3,)).copy(), r=np.full(x.shape, r), m=np.full(x.shape, m))
_mo = {}
def _once(f):
    def g(*a):
        k = (f.__name__,) + a
        if k not in _mo: _mo[k] = f(*a)
        return _mo[k]
    return g
@_once
def leaf(): # a lobed leaf, stalk at the left
    X, Y = np.meshgrid(np.linspace(0, 1, 120), np.linspace(1, -1, 90)); w = .72 * np.sin(np.pi * X ** .75) ** .8 * (.74 + .26 * np.cos(X * 21)) + 1e-6; q = np.abs(Y) / w; return np.where(q < 1, (1 - q ** 2.5) ** .5, 0) * (.6 + .4 * np.clip(np.abs(Y) * 9, 0, 1)) * (1 - .22 * (np.abs(np.sin((X * 7 - np.abs(Y) * 2.4) * np.pi)) < .22))
@_once
def rosette(n=6):
    X, Y = np.meshgrid(np.linspace(-1, 1, 128), np.linspace(1, -1, 128)); r = np.hypot(X, Y); a = np.arctan2(Y, X); p = np.abs(np.cos(a * n / 2)) ** .5; q = r / (.55 + .43 * p); H = np.where(q < 1, (1 - q ** 3) ** .5 * (.55 + .45 * np.abs(np.sin(a * n / 2 + np.pi / 2)) ** .3), 0); b = np.sqrt(np.clip(1 - (r / .26) ** 2, 0, 1)); return np.maximum(H * .75 * (r > .30), b)

def strands(out): # the picture shared by crests and plumes: left half 4 columns of horsehair, right half a feather. Root at the bottom.
    W, H = 1024, 1024; S = 2; col = np.zeros((H * S, W * S, 3)); al = Image.new('L', (W * S, H * S)); hh = np.zeros((H * S, W * S)); r = Rand(1); cw = W * S // 8; I = Image.new('RGB', (W * S, H * S), (92, 20, 16)); dc, da = ImageDraw.Draw(I), ImageDraw.Draw(al); Z = Image.new('L', (W * S, H * S)); dz = ImageDraw.Draw(Z)
    for c in range(4):
        n = [30, 24, 34, 18][c]
        for i in range(n * 2):
            x0 = r.uniform(.06, .94); x1 = np.clip(x0 + r.normal() * .16, .03, .97); top = r.uniform(.0, .30) if i % 3 else r.uniform(.2, .6); t = np.linspace(0, 1, 40); f = r.uniform(1, 3); x = (x0 + (x1 - x0) * t ** 1.5 + .025 * np.sin(t * f * 6 + r.rand() * 6) * t) * cw + c * cw; y = (1 - t * (1 - top)) * H * S; b = r.uniform(.55, 1.45); base = np.array([.40, .055, .040]) * b * [1, r.uniform(.8, 1.3), r.uniform(.8, 1.2)]
            for k in range(39):
                g = .42 + .75 * t[k]; rgb = tuple(int(255 * v) for v in to_srgb(base * g)); w = max(1, int(round(r.uniform(3.4, 4.4) * (1 - .55 * t[k])))); seg = [(x[k], y[k]), (x[k + 1], y[k + 1])]; dc.line(seg, fill=rgb, width=w); da.line(seg, fill=255, width=w); dz.line(seg, fill=int(100 + 100 * r.rand()) if k == 0 else int(90 + 120 * b / 1.45), width=max(1, w - 2))
    # feather: a shaft, barbs that part here and there
    x0 = W * S // 2; cx = x0 + W * S // 4
    for sg in (1, -1):
        gaps = r.uniform(.1, .95, 5); y = .02
        while y < .985:
            t = y; w = .92 * np.sin(np.pi * np.clip(t * .90 + .07, 0, 1)) ** .5; jig = sum(np.exp(-((t - g) / .012) ** 2) * .10 for g in gaps); L = W * S * .25 * .92 * w * r.uniform(.94, 1.0) * (1 - jig * 2 * r.rand()); a = .62 + .25 * t; m = np.linspace(0, 1, 10); px = cx + sg * L * m; py = (1 - y) * H * S * .985 - np.tan(a * m * .62) * L * .62 * m + jig * 60 * m; b = r.uniform(.80, 1.06); tip = sstep(.70, .82, t + .05 * r.rand()); cc = lerp(np.array([.78, .73, .62]), np.array([.10, .065, .045]), tip) * b * (.78 if y < .1 else 1); down = y < .10
            pts = list(zip(px, py)); dc.line(pts, fill=tuple(int(255 * v) for v in to_srgb(cc)), width=4); da.line(pts, fill=255, width=4 if not down else 2); dz.line(pts, fill=int(150 + 70 * r.rand()), width=2); y += .0021 if not down else .006
    dc.polygon([(cx - 9, H * S), (cx + 9, H * S), (cx + 2, 60), (cx - 2, 60)], fill=(214, 196, 160)); da.polygon([(cx - 9, H * S), (cx + 9, H * S), (cx + 2, 60), (cx - 2, 60)], fill=255); dz.polygon([(cx - 6, H * S), (cx + 6, H * S), (cx + 1, 60), (cx - 1, 60)], fill=255)
    A = np.asarray(al) / 255.; C = np.asarray(I) / 255.; i = distance_transform_edt(A < .5, return_distances=False, return_indices=True); C = C[tuple(i)]; z = gaussian_filter(np.asarray(Z) / 255., 1.0); n = unit(np.stack([-np.gradient(z, axis=1) * 3, np.gradient(z, axis=0) * 3, np.ones_like(z)], -1)); im = Image.fromarray((np.dstack([C, A]) * 255).astype(np.uint8), 'RGBA').resize((W, H), Image.LANCZOS); im.save(out + '_c.webp', quality=86, alpha_quality=80, method=5); Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS).save(out + '_n.webp', quality=82, method=5); print('hair', os.path.getsize(out + '_c.webp') // 1024, os.path.getsize(out + '_n.webp') // 1024)
@_once
def palmette(n=9):
    X, Y = np.meshgrid(np.linspace(-1, 1, 180), np.linspace(1.75, -.1, 170)); H = np.zeros(X.shape)
    for i in range(n): a = (i - (n - 1) / 2) * .30; L = 1.55 - .11 * abs(i - (n - 1) / 2) ** 1.25; x = X * np.sin(a) + Y * np.cos(a); y = X * np.cos(a) - Y * np.sin(a); y = y - np.sign(a) * -.10 * (x / L) ** 2 * abs(a); w = .115 * np.sin(np.pi * np.clip(x / L, 0, 1) ** 1.5) ** .8 + 1e-6; q = np.abs(y) / w; H = np.maximum(H, np.where((x > .12) & (x < L) & (q < 1), np.sqrt(np.clip(1 - q ** 2, 0, 1)) * (.55 + .45 * np.clip(q * 3, 0, 1)), 0))
    r = np.hypot(X, Y); return np.maximum(H, np.sqrt(np.clip(1 - (r / .22) ** 2, 0, 1)))
def netting(out, cells=4, N=512): # square mesh hung by its corners, knotted; repeats without a seam
    S = 3; W = N * S; I = np.zeros((W, W)); T = np.zeros((W, W)); X, Y = np.meshgrid(np.arange(W) / W * cells, np.arange(W) / W * cells); wob = .035 * np.sin(2 * np.pi * Y / 2) + .03 * np.sin(2 * np.pi * X / 4); r = .034; H = np.zeros((W, W))
    for a, b in ((X + Y + wob, X - Y), (X - Y + wob, X + Y)): d = np.abs(a - np.round(a)) / 1.414; t = (b * 9 + (a - np.round(a)) * 9) % 1; H = np.maximum(H, np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * (.62 + .30 * np.abs(np.sin(np.pi * t)) ** .7))
    a, b = X + Y + wob, X - Y + wob; k = np.hypot(a - np.round(a), (b - np.round(b)) * .8); kn = np.sqrt(np.clip(1 - (k / .105) ** 2, 0, 1)); H = np.maximum(H, kn * (1.35 + .15 * np.sin((a - b) * 60))); A = np.clip((H - .25) * 6, 0, 1); n = unit(np.stack([-np.gradient(np.pad(H, 1, 'wrap'), axis=1)[1:-1, 1:-1] * 9, np.gradient(np.pad(H, 1, 'wrap'), axis=0)[1:-1, 1:-1] * 9, np.ones_like(H)], -1)); c = srgb('#a5895a') * (.45 + .55 * np.clip(H, 0, 1.2))[..., None] * (1 + .12 * noise(np.stack([X * 40, Y * 40], -1)))[..., None]
    im = Image.fromarray((np.dstack([to_srgb(c), A]) * 255).astype(np.uint8), 'RGBA').resize((N, N), Image.LANCZOS); im.save(out + '_c.webp', quality=84); Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS).save(out + '_n.webp', quality=80)

@_once
def eagle(): # spread wings, seen from the front, head turned to its right
    W, H = 360, 240; X, Y = np.meshgrid(np.linspace(-1.5, 1.5, W), np.linspace(1, -1, H)); x = Ctx(); x.q = np.stack([X, Y], -1)[::-1].transpose(1, 0, 2); x.u, x.v = x.q[..., 0], x.q[..., 1]; x.m = 3 / (W - 1); x.shape = x.u.shape; Z = np.zeros(x.shape); L = lambda p, r, h: line(x, Z, smoothpoly(p, 60, False) if len(p) > 3 else p, np.asarray(r), h)
    L([(0, -.50), (.02, -.1), (0, .25), (-.03, .45)], [.10, .22, .24, .17, .12], 1.); L([(-.03, .45), (-.10, .62), (-.16, .66)], [.12, .115, .10], .95); L([(-.20, .66), (-.30, .63), (-.34, .54)], [.06, .04, .012], .8)
    for i in range(7): a = (i - 3) * .17; L([(0, -.42), (np.sin(a) * .28, -.42 - np.cos(a) * .25), (np.sin(a) * .50, -.42 - np.cos(a) * .48)], [.04, .06, .055], .55 + .05 * (i % 2))
    for sg in (1, -1):
        for i in range(10): t = i / 9; b = np.array([sg * (.20 + .85 * t), .30 + .42 * np.sin(t * 2.0)]); e = b + np.array([sg * (.06 + .40 * t), -.62 + .30 * t]) * (1.0 - .12 * t); L([b, (b + e) / 2 + np.array([sg * .03, 0]), e], [.05, .062, .055, .03], .48 + .07 * (i % 2))
        for i in range(9): t = i / 8; b = np.array([sg * (.18 + .85 * t), .34 + .42 * np.sin(t * 2.0)]); e = b + np.array([sg * (.04 + .15 * t), -.27 + .1 * t]); L([b, e], [.05, .058, .035], .70 + .07 * (i % 2))
        L([(sg * .12, .28), (sg * .42, .56), (sg * .75, .74), (sg * 1.10, .70)], [.09, .085, .075, .05], .92); L([(sg * .10, -.42), (sg * .16, -.62)], [.05, .035], .8)
    return np.clip(gaussian_filter(Z, 1.0), 0, 1).T[::-1]
