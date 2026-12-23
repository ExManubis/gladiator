"""Knuckles. python knuckles.py body.bin.z ...            shapes the hands; a body that has been through it is left alone.
          python knuckles.py skin name assets_dir body.bin.z   shades the picture of the skin to match; once for each new skin.
A fist seen from the man's own eyes is a row of four knuckles with valleys between them. The relaxed skin of hands.py had smoothed them into one roll, like a mitten: here each knuckle is raised by up to 2.5 mm and the
gaps between them are sunk by up to 3.5 mm, with the tendons that run back to the wrist. men.sh runs it last."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv, args = sys.argv[:1], sys.argv[1:]
from hands import read, write, normals, unit
st = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1)); g = lambda x, w: np.exp(-(x / w) ** 2)
def field(H, P, N, W): # millimetres: how far each point is raised, how deep it lies in a valley, how far it is on a knuckle
    B = H['bones']; J = np.array(H['joint']) * 1000; P = P * 1000; up, deep, top = np.zeros(len(P)), np.zeros(len(P)), np.zeros(len(P))
    for s in 'lr':
        j = lambda b: J[B.index(f'{b}_{s}')]; hd = j('hand'); al = unit(j('middle_01') - hd); ac = j('index_01') - j('pinky_01'); ac = unit(ac - al * (ac @ al)); out = np.cross(ac, al); dr = j('middle_03') - j('middle_01'); out = out if out @ (dr - al * (dr @ al)) < 0 else -out
        own = [i for i, b in enumerate(B) if b.endswith('_' + s) and b.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky')]; on = st(.4, .8, W[:, own].sum(1)) * st(-.05, .45, N @ out); F = ('index', 'middle', 'ring', 'pinky'); q0 = [j(f'{f}_01') for f in F]; size = (1.1, 1.15, 1., .85)
        for f, q, k in zip(F, q0, size):
            d = unit(j(f'{f}_02') - q); y = unit(np.cross(out, d)); a, c = (P - q) @ d, (P - q) @ y; t = g(a - 1, 8.) * g(c, 5.6) * on; up += 2.5 * k * t; top = np.maximum(top, t)
            for n, h in (('02', 1.3), ('03', .8)): o = j(f'{f}_{n}'); mine = W[:, [B.index(f'{f}_0{i}_{s}') for i in (1, 2, 3)]].sum(1); a, c = (P - o) @ d, (P - o) @ y; t = g(a, 5.5) * g(c, 5.) * on * mine; up += h * k * t; top = np.maximum(top, .8 * t)
            e = unit(hd + ac * ((q - hd) @ ac) * .35 - q); a = (P - q) @ e; y = unit(np.cross(out, e)); c = (P - q) @ y; up += .9 * k * g(c, 2.6) * st(4, 14, a) * st(62, 30, a) * on
        for p, q in zip(q0[:-1], q0[1:]):
            m = (p + q) / 2; y = unit(q - p); d = unit(al - y * (al @ y)); a, c = (P - m) @ d, (P - m) @ y; v = g(c, 3.4) * np.where(a > 3, g(a - 3, 13.), g(a - 3, 11.)) * on; up -= 3.5 * v; deep = np.maximum(deep, v)
    return up / 1000, deep, top
def parts(p): H, o = read(p); P = o['pos'] * H['scale'] / 32767; W = np.zeros((len(P), len(H['bones']))); np.add.at(W, (np.arange(len(P))[:, None], o['bone'].astype(int)), o['share'] / 255.); return H, o, P, o['nor'] / 127., o['index'].reshape(-1, 3).astype(int), W
def paint(name, O, bz):
    import cv2; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    H, o, P, N, F, W = parts(bz); _, deep, top = field(H, P, N, W); T = o['uv'] / 65535; F = F[((deep + top)[F].max(1) > .02)]; sc = rs.EmbreeScene(); TriangleMesh(sc, np.c_[T, 0 * T[:, :1]].astype('f4'), F.astype('i4'))
    for k, q in (('c', 91), ('m', 86)):
        f = f'{O}/skin_{name}_{k}.webp'; im = cv2.imread(f).astype(np.float32); S = len(im); u0, v0 = np.floor(T[F].reshape(-1, 2).min(0) * S).astype(int); u1, v1 = np.ceil(T[F].reshape(-1, 2).max(0) * S).astype(int) + 1; xs, ys = np.meshgrid(np.arange(u0, u1), np.arange(v0, v1)); h = sc.run(np.stack([(xs + .5) / S, (ys + .5) / S, 0 * xs + 1], -1).reshape(-1, 3).astype('f4'), np.tile(np.array([[0, 0, -1.]], 'f4'), (xs.size, 1)), output=1); t = h['primID'].astype(int); ok = t >= 0; b = np.stack([1 - h['u'] - h['v'], h['u'], h['v']], 1)[ok]; lay = lambda A: (A[F[t[ok]]] * b).sum(1); de, to = np.zeros(xs.size, np.float32), np.zeros(xs.size, np.float32); de[ok], to[ok] = lay(deep), lay(top); de, to = [cv2.GaussianBlur(a.reshape(xs.shape), (0, 0), S / 2048) for a in (de, to)]
        r = im[v0:v1, u0:u1]
        if k == 'c': r *= (1 - .30 * de[..., None] * np.array([1.15, 1.05, .85], np.float32)) * (1 + to[..., None] * np.array([.0, .01, .07], np.float32)) # blue, green, red: the valley dark and warm, the knuckle a little redder
        else: r[..., 2] *= 1 - .42 * de; r[..., 1] *= 1 - .10 * to # occlusion; the stretched skin shines
        cv2.imwrite(f, np.clip(im + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    print(name, 'knuckles painted')
if args[0] == 'skin': paint(*args[1:4])
else:
    for p in args:
        H, o, P, N, F, W = parts(p)
        if H.get('knuckles'): print(p, 'has its knuckles already'); continue
        up, _, _ = field(H, P, N, W); one = np.unique(np.round(P * 5e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); m = np.zeros(one.max() + 1); np.add.at(m, one, up); up = (m / np.bincount(one))[one]; Q = P + N * up[:, None]; n = unit(N + normals(Q, F, one) - normals(P, F, one)); t = np.abs(up) > 1e-6; N[t] = n[t]; o['pos'] = np.round(Q / H['scale'] * 32767); o['nor'] = np.round(N * 127); H['knuckles'] = 1; write(p, H, o); print(p, 'points moved', int(t.sum()), 'up %.1f down %.1f mm' % (up.max() * 1000, -up.min() * 1000))
