"""The close helmets of secutor and provocator, and the griffin of the thraex."""
import numpy as np
from kit_lib import *
import kit_paint as K
from kit_helmet import welt, Bowl, Visor, visor, loft, socket, feather, brimmed, D
def shell(k, b, who): # bowl, brim, rolled edge and lining
    nd = 'helmet'; ns = 180 if k.lod < 1.5 else 100; k.sheet(nd, b.dome, b.outline(ns), h=.0066, th=.0016, back='inner', backh=2.4, edge=False, keep=True, opt=dict(part='bowl', b=b, who=who, pin=b.pin0)); rl, w = b.rimline(ns + 1); k.sheet(nd, b.rim, rl, h=.0066, th=.0014, keep=True, back='inner', backdens=.6, backh=1.4, edge=False, opt=dict(part='brim' if who != 'secutor' else 'plainbrim', b=b, who=who, pin=b.pin1))
    welt(k, b)
    a = np.linspace(-np.pi, np.pi, 260, endpoint=False); k.tube(nd, b.M(a, b.edgelen(a)), .0024, nv=7, h=.0072, closed=True, dens=.6, opt=dict(part='bead')); f = Surf(lambda q: b.dome(q) - normal(b.dome, q) * .0085, -1); k.sheet(nd, f, b.outline(120, .012), h=.017, th=.004, back='lining', backdens=.9, backh=.8, kind='lining', dens=.12, edge=False, opt=dict(part='lining'))
def secutor(k, B, who):
    """Smooth helmet with a low fin and two small round eye holes, so that a net slides off (form of Naples 5642)."""
    b = Bowl(B, crown=.030, root=loft((0, .014), (40, .010), (65, -.004), (92, -.036), (125, -.076), (150, -.090), (180, -.094)), brim=loft((0, .0035), (60, .0035), (85, .006), (108, .030), (140, .046), (180, .050)), slope=loft((0, 60), (70, 60), (105, 44), (180, 36))); shell(k, b, who); v = Visor(b, B, push=.021, keel=.004, flare=.007, off=.0020); visor(k, b, v, who)
    nd = 'helmet'; c = b.c; s = np.linspace(0, .33, 500); f = b.M(0., s) - c; g = b.M(np.pi, s) - c; mid = np.concatenate([f[::-1], g[1:]])[:, [2, 1]]; L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]; i0 = np.argmin(np.abs(L - (L[499] - .148))); i1 = np.argmin(np.abs(L - (L[499] + .185))); base = mid[i0:i1:5]; t = np.linspace(0, 1, len(base)); T = unit(np.gradient(base, axis=0)); n = np.stack([-T[:, 1], T[:, 0]], 1); n *= np.sign((n * base).sum(1))[:, None]; hh = .036 * np.sin(np.pi * np.clip(t, 0, 1) ** .85) ** .62; o = base + n * hh[:, None]; inner = base - n * .003; poly = np.concatenate([o, inner[::-1]]); tr = cKDTree(base)
    def thick(q): d, _ = tr.query(q.reshape(-1, 2)); return (.0042 - .0016 * np.clip(d / .036, 0, 1) + .0022 * np.exp(-d / .0040)).reshape(q.shape[:-1])
    for sg in (1, -1): S2 = Surf(lambda q, sg=sg: np.stack([sg * thick(q * [-sg, 1]), q[..., 1] + c[1], q[..., 0] * -sg + c[2]], -1)); orient(S2, base[len(base) // 2] * [-sg, 1.1], c); m = [-sg, 1]; k.sheet(nd, S2, poly * m, h=.0062, th=.001, back=None, edge=False, opt=dict(part='fin', o=o * m, base=base * m))
    k.tube(nd, np.stack([0 * o[:, 0], o[:, 1] + c[1], o[:, 0] + c[2]], 1), .0030, nv=8, h=.0075, dens=.6, opt=dict(part='bead'))
    for sg in (1, -1): x = .0058; an = np.arctan2(sg * x, base[:, 0]); y = np.abs(base[:, 1]); q = base * [1, 1]; P = np.stack([0 * t + sg * x, base[:, 1] + c[1], base[:, 0] + c[2]], 1) - np.stack([0 * t, n[:, 1], n[:, 0]], 1) * .0004; k.tube(nd, P, .0030, nv=6, h=.0085, dens=.4, opt=dict(part='bead')) # solder along the foot
    return b, v
def provocator(k, B, who):
    """Close helmet without crest or broad brim: a short peak over the brow, a neck guard, grilles, a feather on each side."""
    b = Bowl(B, crown=.030, root=loft((0, .016), (35, .013), (62, -.002), (90, -.034), (125, -.074), (150, -.088), (180, -.092)), brim=loft((0, .030), (30, .026), (62, .014), (90, .012), (120, .036), (180, .058)), slope=loft((0, 4), (62, 20), (110, 40), (180, 32))); shell(k, b, who); v = Visor(b, B, off=.0026); visor(k, b, v, who)
    for sg in (1, -1): q = b.on(D(78) * sg, .024); p = b.dome(q); n = normal(b.dome, q); up = unit(np.array([.16 * sg, 1, -.10])); o = p + n * .007; socket(k, 'helmet', o, up, n); feather(k, 'helmet', o + up * .030, up + n * .12, [0, 0, 1], L=.20, bend=-.05 * sg, seed=sg)
    return b, v
def biggest(W, F): # only the largest connected piece
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n, l = connected_components(coo_matrix((np.ones(len(F) * 2), (F[:, :2].ravel(), F[:, 1:].ravel())), (len(W), len(W))), False); m = l == np.bincount(l).argmax(); i = np.cumsum(m) - 1; return W[m], i[F[m[F[:, 0]]]]
def griffin(k, b):
    """Head of a griffin on the front of the crest: hooked beak, pricked ears, a comb down the neck."""
    from skimage.measure import marching_cubes; c = b.c; o = np.array([.112, .122]) # z, y on the crest
    def cap(P, a, b_, r0, r1): d = b_ - a; t = np.clip(((P - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (r0 + (r1 - r0) * t)
    def smin(a, b_, k_): h = np.clip(.5 + .5 * (b_ - a) / k_, 0, 1); return b_ + (a - b_) * h - k_ * h * (1 - h)
    V = lambda *q: np.array(q, float) / 1000
    def f(P):
        X = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1); d = cap(X, V(0, -16, -22), V(0, 14, -12), .0150, .0125); d = smin(d, cap(X, V(0, 14, -12), V(0, 36, -2), .0125, .0125), .010); d = smin(d, cap(X, V(0, 40, 2), V(0, 38, 16), .0135, .0095), .008) # neck and skull
        d = smin(d, cap(X, V(0, 41, 18), V(0, 38, 33), .0098, .0066), .005); d = smin(d, cap(X, V(0, 37, 33), V(0, 22, 39.5), .0064, .0014), .003); d = smin(d, cap(X, V(0, 28, 14), V(0, 23, 28), .0062, .0024), .004); d = np.maximum(d, -cap(X, V(0, 30, 22), V(0, 29, 40), .0024, .0040)) # open beak
        d = smin(d, cap(X, V(7, 45, 11), V(9, 45, 14), .0040, .0034), .0025); d = np.minimum(d, np.linalg.norm(X - V(9.2, 44, 12.5), axis=-1) - .0030); d = smin(d, cap(X, V(5, 50, 14), V(9, 49, 4), .0026, .0022), .002) # eye and brow
        d = smin(d, cap(X, V(7, 48, -4), V(12, 68, -11), .0052, .0012), .003); d = np.maximum(d, -cap(X, V(9.5, 52, -1.5), V(12.5, 66, -7.5), .0026, .0006)) # ears
        for i in range(7): t = i / 6; q = lerp(V(0, 54, -9), V(0, -8, -36), t); e = unit(np.array([0, .55 - .5 * t, -1.])); d = smin(d, cap(X, q - e * .004, q + e * (.013 - .004 * t), .0034, .0010), .002)
        return d
    st = .0017 * (1 if k.lod < 1.5 else 2.2); g = [np.arange(-.020, .0201, st), np.arange(-.034, .075, st), np.arange(-.055, .045, st)]; G = np.stack(np.meshgrid(*g, indexing='ij'), -1); W, F, _, _ = marching_cubes(f(G), 0., spacing=(st,) * 3); W, F = biggest(W, F); W = W + [g[0][0], g[1][0], g[2][0]]; e = 3e-4; N = unit(np.stack([f(W + np.eye(3)[i] * e) - f(W - np.eye(3)[i] * e) for i in range(3)], -1)); w = (np.cross(W[F[:, 1]] - W[F[:, 0]], W[F[:, 2]] - W[F[:, 0]]) * N[F].sum(1)).sum(1) < 0; F[w] = F[w][:, ::-1]; org = c + [0, o[1], o[0]]; side = W[F].mean(1)[:, 0] >= 0
    for sg, m in ((1, side), (-1, ~side)): u = np.unique(F[m]); mp = np.full(len(W), -1); mp[u] = np.arange(len(u)); p = k.mesh('helmet', W[u] + org, mp[F[m]], np.stack([W[u, 2] * -sg, W[u, 1]], 1), N=N[u], opt=dict(part='griffin', sg=sg), dens=1.25); p.lo = np.array([-.058, -.036]) if sg < 0 else np.array([-.048, -.036]); p.hi = p.lo + [.106, .114]
def build(k, B, who):
    r = dict(secutor=secutor, provocator=provocator).get(who, brimmed)(k, B, who)
    if who == 'thraex': griffin(k, r[0])
    return r
