"""Workshop for the close-up kit: sheets, tubes and free meshes with maps in metres, an atlas, height fields to normals, occlusion, glTF.
A Sheet is a plate cut from a surface S(u,v) (u,v in metres on the flattened plate). Its mesh is cut to any outline with any holes, and its height field h(u,v)
both moves the vertices (large relief is real) and becomes the normal map (all of it), so the coarse and the fine mesh share one picture."""
import json, os, struct
import numpy as np
from scipy.ndimage import median_filter, gaussian_filter, map_coordinates, distance_transform_edt, zoom
from scipy.spatial import cKDTree, Delaunay
from PIL import Image, ImageDraw
THREADS = 2
def srgb(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def to_srgb(c): c = np.clip(c, 0, 1); return np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lerp(a, b, k): return a + (b - a) * k
class Rand(np.random.RandomState): pass

# ---- noise: value noise on a lattice, smooth, any dimension
import numba; numba.set_num_threads(THREADS)
@numba.njit(parallel=True, cache=True, fastmath=True)
def _noise(p, seed, out):
    n, D = p.shape; K = (np.uint64(73856093), np.uint64(19349663), np.uint64(83492791)); A = np.uint64(0x9E3779B97F4A7C15); S = np.uint64(seed * 7919 + 13)
    for q in numba.prange(n):
        s = 0.
        for c in range(1 << D):
            w = 1.; h = S
            for k in range(D):
                x = p[q, k]; i = np.floor(x); f = x - i; f = f * f * f * (f * (f * 6 - 15) + 10); b = (c >> k) & 1; w *= f if b else 1 - f; h = (h ^ (np.uint64(np.int64(i) + b) * K[k])) * A; h ^= h >> np.uint64(29)
            s += w * float((h >> np.uint64(20)) & np.uint64(0xFFFFF)) / 0xFFFFF
        out[q] = s * 2 - 1
def noise(p, seed=0): p = np.ascontiguousarray(np.asarray(p, float)); out = np.zeros(p.shape[:-1]); _noise(p.reshape(-1, p.shape[-1]), int(seed), out.reshape(-1)); return out
def fbm(p, f, o=4, seed=0): return sum(noise(np.asarray(p) * f * 2 ** k, seed + k) * .5 ** k for k in range(o)) / (2 - .5 ** (o - 1))

# ---- surfaces
class Table:
    """Smooth surface through a grid of points; call with u,v in metres. u0,u1,v0,v1 give the range the grid stands for."""
    def __init__(s, P, u, v): from scipy.ndimage import median_filter, spline_filter; s.P = np.stack([spline_filter(np.asarray(P, float)[..., k], order=3, mode='nearest') for k in range(3)], -1); s.u = u; s.v = v
    def __call__(s, q):
        q = np.asarray(q, float)
        if q.ndim == 1: return s(q[None])[0]
        i = (q[..., 0] - s.u[0]) / (s.u[1] - s.u[0]) * (s.P.shape[0] - 1); j = (q[..., 1] - s.v[0]) / (s.v[1] - s.v[0]) * (s.P.shape[1] - 1)
        return np.stack([map_coordinates(s.P[..., k], [i, j], order=3, mode='nearest', prefilter=False) for k in range(3)], -1)
def normal(S, q, e=4e-4): a = S(q + [e, 0]) - S(q - [e, 0]); b = S(q + [0, e]) - S(q - [0, e]); return unit(np.cross(a, b)) * getattr(S, 'sgn', 1)
class Surf:
    """A function as a surface; sgn -1 when u x v looks to the inside."""
    def __init__(s, f, sgn=1): s.f = f; s.sgn = sgn
    def __call__(s, q): return s.f(q)

def orient(S, q, c): # makes the normal look away from c
    q = np.asarray(q, float)[None]; S.sgn = 1; S.sgn = 1 if (normal(S, q)[0] @ (S(q)[0] - c)) > 0 else -1; return S

def dense(poly, h, closed=True):
    poly = np.asarray(poly, float); p = np.concatenate([poly, poly[:1]]) if closed else poly; d = np.linalg.norm(np.diff(p, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(d)]); n = max(3, int(np.ceil(s[-1] / h))); t = np.linspace(0, s[-1], n + 1)
    c = s[np.searchsorted(s, t - 1e-9).clip(0, len(s) - 1)]; r = np.stack([np.interp(t, s, p[:, k]) for k in range(2)], 1); return r[:-1] if closed else r
def smoothpoly(ctrl, n=160, closed=True):
    from scipy.interpolate import splprep, splev; c = np.asarray(ctrl, float); c = np.concatenate([c, c[:1]]) if closed else c; t, _ = splprep(c.T, s=0, per=closed, k=3); return np.stack(splev(np.linspace(0, 1, n, endpoint=not closed), t), 1)
def inside(poly, q):
    x, y = q[..., 0], q[..., 1]; r = np.zeros(x.shape, bool); a = np.asarray(poly); b = np.roll(a, -1, 0)
    for (x0, y0), (x1, y1) in zip(a, b):
        if y0 != y1: r ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return r
def circle(c, r, n=12, rot=0., sx=1.): a = np.linspace(0, 2 * np.pi, n, endpoint=False) + rot; return np.stack([c[0] + np.cos(a) * r * sx, c[1] + np.sin(a) * r], 1)

class Piece: pass
def cut(poly, holes, h, keep_boundary=False):
    """Triangles in the plane inside poly and outside holes. Returns points, faces, loops (index lists of the outline and of each hole)."""
    B = [np.asarray(poly) if keep_boundary else dense(poly, h)] + [np.asarray(q) for q in holes]; loops = []; o = 0
    for b in B: loops.append(np.arange(o, o + len(b))); o += len(b)
    bp = np.concatenate(B); lo, hi = B[0].min(0), B[0].max(0); gx = np.arange(lo[0], hi[0], h); gy = np.arange(lo[1], hi[1], h * .866); G = np.stack(np.meshgrid(gx, gy, indexing='ij'), -1); G[:, 1::2, 0] += h / 2; G = G.reshape(-1, 2)
    G = G[inside(B[0], G)]; d, _ = cKDTree(bp).query(G); G = G[d > h * .62]
    if holes:
        for q in B[1:]: c = q.mean(0); r = np.linalg.norm(q - c, axis=1).max(); m = np.linalg.norm(G - c, axis=1) < r + h; m[m] = inside(q, G[m]); G = G[~m]
    P = np.concatenate([bp, G]); f = Delaunay(P).simplices; c = P[f].mean(1); k = inside(B[0], c); own = np.full(len(P), -1); [own.__setitem__(l, i) for i, l in enumerate(loops)]
    if holes: s = own[f]; k &= ~((s[:, 0] > 0) & (s[:, 0] == s[:, 1]) & (s[:, 1] == s[:, 2]))
    e = P[f]; ar = (e[:, 1, 0] - e[:, 0, 0]) * (e[:, 2, 1] - e[:, 0, 1]) - (e[:, 1, 1] - e[:, 0, 1]) * (e[:, 2, 0] - e[:, 0, 0]); k &= np.abs(ar) > 1e-10; f = f[k]; ar = ar[k]; f[ar < 0] = f[ar < 0][:, ::-1]; return P, f, loops

class Kit:
    def __init__(s, name, lod=1.): s.name = name; s.lod = lod; s.p = []; s.nodes = {}; s.cover = []
    def node(s, name, bone=None, origin=(0, 0, 0), group='worn', **ex): s.nodes[name] = dict(bone=bone, origin=np.asarray(origin, float), group=group, extras=ex); return name
    def add(s, **k): p = Piece(); p.__dict__.update(dict(kind='bronze', dens=1., mat='hard', disp=True, W=None, opt={}, share=None, flip=False)); p.__dict__.update(k); s.p.append(p); return p
    def sheet(s, node, S, poly, holes=(), h=.005, th=.0012, back='inner', kind='bronze', dens=1., backdens=.45, backh=1.6, edge=True, W=None, wall=None, mat='hard', opt={}, keep=False, share=None, disp=True, th_fn=None, backopt=None, bevel=.0):
        """Plate with outside, inside and edge. S's normal is the outside. th_fn(q) can vary the thickness."""
        poly = np.asarray(poly); H = h * s.lod; q, f, loops = cut(poly, holes, H, keep); inv = getattr(S, 'sgn', 1) < 0; f = f[:, ::-1] if inv else f; N = normal(S, q); P = S(q); lo = poly.min(0) - .002; hi = poly.max(0) + .002
        a = s.add(node=node, P=P, N=N, F=f, q=q, S=S, lo=lo, hi=hi, poly=poly, holes=holes, kind=kind, dens=dens, W=W, mat=mat, opt=opt, share=share, disp=disp, side=1)
        T = (lambda q: np.full(len(q), th)) if th_fn is None else th_fn
        if back:
            if False: q2, f2, l2 = q, f, loops
            else: q2, f2, l2 = cut(poly, holes, H * backh); f2 = f2[:, ::-1] if inv else f2
            Sb = Surf(lambda q, S=S, T=T: S(q) - normal(S, q) * T(q.reshape(-1, 2)).reshape(q.shape[:-1] + (1,)), getattr(S, 'sgn', 1)); b = s.add(node=node, P=Sb(q2), N=-normal(S, q2), F=f2[:, ::-1], q=q2, S=Sb, lo=lo, hi=hi, poly=poly, holes=holes, kind=back, dens=dens * backdens, W=W, mat=mat, opt=opt if backopt is None else backopt, share=(share + '_b') if share else None, disp=disp, side=-1, flip=True)
        if edge:
            V, Nn, Q, F = [], [], [], []; o = 0
            for i, l in enumerate(loops):
                qq = q[l]; n = len(l); j = np.r_[np.arange(n), 0]; qq = qq[j]; e = np.roll(q[l], -1, 0) - np.roll(q[l], 1, 0); e = e[j]; e = unit(e); m = np.stack([e[:, 1], -e[:, 0]], 1); ar = np.sum(q[l][:, 0] * np.roll(q[l][:, 1], -1) - np.roll(q[l][:, 0], -1) * q[l][:, 1]); m *= np.sign(ar); m *= 1 if i == 0 else -1
                eps = 5e-4; d = unit(S(qq + m * eps) - S(qq - m * eps)); P0 = S(qq); N0 = normal(S, qq); t = T(qq)[:, None]; r = np.minimum(t * .5, .0006)
                ring = [(P0, unit(N0 + .3 * d)), (P0 - N0 * r + d * r * .6, d), (P0 - N0 * t, unit(d - N0 * .6))]; k = len(qq)
                for a_, b_ in ring: V.append(a_); Nn.append(b_); Q.append(qq - m * .0012)
                for r_ in range(2):
                    A = o + r_ * k + np.arange(k - 1); x = np.stack([A, A + k, A + k + 1], 1); y = np.stack([A, A + k + 1, A + 1], 1); F += [x, y]
                o += 3 * k
            V = np.concatenate(V); Nn = np.concatenate(Nn); Q = np.concatenate(Q); F = np.concatenate(F); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); w = (g * Nn[F].sum(1)).sum(1) < 0; F[w] = F[w][:, ::-1]
            s.add(node=node, P=V, N=Nn, F=F, q=Q, like=a, W=W, mat=mat, kind=kind, dens=dens)
        return a
    def tube(s, node, path, r, nv=8, h=.006, kind='bronze', dens=1., closed=False, cap=True, W=None, mat='hard', opt={}, share=None, flat=None, up=None, twist=0., resample=True, disp=True, lodv=True):
        """Tube or bar along a path. r: number or list along the path. flat: (a,b) cross-section factors in the frame (side, up)."""
        P = np.asarray(path, float); r = np.broadcast_to(np.asarray(r, float), (len(P),)) if np.ndim(r) == 0 else np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(r)), r)
        if closed: P = np.concatenate([P, P[:1]]); r = np.r_[r, r[0]]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = max(2, int(np.ceil(L[-1] / (h * s.lod)))) if resample else len(P) - 1; t = np.linspace(0, L[-1], n + 1) if resample else L
        from scipy.interpolate import CubicSpline, interp1d; sp = (lambda x: np.stack([np.interp(x, L, P[:, k]) for k in range(3)], 1)) if len(P) < 4 or not resample else CubicSpline(L, P, bc_type='periodic' if closed else 'natural'); P = sp(t); r = np.interp(t, L, r); T = np.gradient(P, axis=0)
        if closed: T[0] = T[-1] = P[1] - P[-2]
        T = unit(T); U = np.zeros_like(P); g = np.array(up if up is not None else ([0, 0, 1.] if abs(T[0, 2]) < .8 else [0, 1., 0]))
        for i in range(len(P)): g = g - T[i] * (g @ T[i]) if up is None else np.asarray(up) - T[i] * (np.asarray(up) @ T[i]); g = unit(g); U[i] = g
        if closed and up is None: # close the frame smoothly
            sd = np.cross(T, U); a = np.arctan2(U[-1] @ np.cross(T[0], U[0]), U[-1] @ U[0]) * -1; w = np.linspace(0, a, len(P)); U = U * np.cos(w)[:, None] + sd * np.sin(w)[:, None]
        sd = np.cross(U, T); nv = max(3 if lodv else nv, int(round(nv / (s.lod ** .5)))) if lodv else nv; a = np.linspace(0, 2 * np.pi, nv + 1) ; fa, fb = flat or (1, 1); tw = twist * t[:, None]; A = a[None] + tw
        c, si = np.cos(A)[..., None], np.sin(A)[..., None]; V = P[:, None] + (c * fa * sd[:, None] + si * fb * U[:, None]) * r[:, None, None]; N = unit(c / fa * sd[:, None] + si / fb * U[:, None]); rm = r.max() * (fa + fb) / 2; Q = np.stack(np.broadcast_arrays(a[None] * rm, t[:, None]), -1)
        full = (V, N, Q); n_ = len(P); cuts = np.linspace(0, n_ - 1, int(np.ceil(L[-1] / .78)) + 1).round().astype(int); out = None # long ones get several charts
        for ci in range(len(cuts) - 1):
            i0, i1 = cuts[ci], cuts[ci + 1] + 1; V, N, Q = full[0][i0:i1], full[1][i0:i1], full[2][i0:i1] - [0, t[i0]]; Li = t[i1 - 1] - t[i0]; grid = V.transpose(1, 0, 2)
            i = np.arange(V.shape[0] * (nv + 1)).reshape(-1, nv + 1); F = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)]); V, N, Q = V.reshape(-1, 3), N.reshape(-1, 3), Q.reshape(-1, 2)
            if cap and not closed:
                for e, k, on in ((0, -1, ci == 0), (-1, 1, ci == len(cuts) - 2)):
                    if on: o = len(V); ring = i[e]; e_ = i0 if e == 0 else i1 - 1; V = np.concatenate([V, V[ring], P[e_][None]]); N = np.concatenate([N, np.repeat(T[e_][None] * k, nv + 2, 0)]); Q = np.concatenate([Q, Q[ring], Q[ring[nv // 2]][None]]); j = np.arange(nv); F = np.concatenate([F, np.stack([o + j, o + j + 1, np.full(nv, o + nv + 1)], 1)])
            g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); w = (g * N[F].sum(1)).sum(1) < 0; F[w] = F[w][:, ::-1]; lo, hi = np.array([0, 0]), np.array([2 * np.pi * rm, Li])
            if grid.shape[1] < 4: grid = np.stack([zoom(grid[..., k_], (1, 4 / grid.shape[1]), order=1) for k_ in range(3)], -1)
            out = s.add(node=node, P=V, N=N, F=F, q=Q, S=orient(Table(grid, (0, hi[0]), (0, max(Li, 1e-4))), hi / 2, P[(i0 + i1) // 2]), lo=lo, hi=hi, poly=None, holes=(), kind=kind, dens=dens, W=W, mat=mat, opt=dict(opt, r=rm, L=Li), share=(share + str(ci)) if share else None, disp=disp, side=1)
        return out
    def dome(s, node, c, n, r, h=None, nv=10, rings=3, kind='bronze', share='rivet', W=None, mat='hard', opt={}, dens=1.):
        """Rivet head or boss: part of a sphere on a surface at c looking along n."""
        n = unit(np.asarray(n, float)); h = r * .6 if h is None else h; e = unit(np.cross(n, [.3, .9, .2])); g = np.cross(n, e); nv = max(5, int(nv / s.lod ** .5)); rings = max(1, int(rings / s.lod ** .5)); V = [c + n * h]; N = [n]; Q = [(r, r)]
        for i in range(1, rings + 1):
            t = i / rings * np.pi / 2
            for a in np.linspace(0, 2 * np.pi, nv, endpoint=False): d = np.cos(a) * e + np.sin(a) * g; V.append(c + d * r * np.sin(t) + n * h * np.cos(t)); N.append(unit(d * np.sin(t) / r + n * np.cos(t) / h)); Q.append((r + np.cos(a) * r * i / rings, r + np.sin(a) * r * i / rings))
        F = [(0, 1 + k, 1 + (k + 1) % nv) for k in range(nv)]
        for i in range(rings - 1):
            for k in range(nv): a, b = 1 + i * nv + k, 1 + i * nv + (k + 1) % nv; F += [(a, a + nv, b + nv), (a, b + nv, b)]
        Q = np.array(Q); S = lambda q, c=np.asarray(c), e=e, g=g, r=r, n=n, h=h: c + e * (q[..., :1] - r) + g * (q[..., 1:] - r) + n * h * np.sqrt(np.clip(1 - ((q - r) ** 2).sum(-1, keepdims=True) / r ** 2, 0, 1)); return s.add(node=node, P=np.array(V), N=np.array(N), F=np.array(F), q=Q, S=S, lo=np.zeros(2), hi=np.full(2, 2 * r), poly=circle((r, r), r, 24), holes=(), kind=kind, dens=dens, W=W, mat=mat, opt=dict(opt, r=r), share=f'{share}_{kind}_{r:.4f}', disp=False, side=1)
    def rivets(s, node, S, qs, r=.0025, h=None, W=None, **k):
        qs = np.atleast_2d(np.asarray(qs, float)); P, N = S(qs), normal(S, qs); [s.dome(node, a, b, r, h, W=None if W is None else W(a[None]), **k) for a, b in zip(P, N)]
    def mesh(s, node, V, F, uv, kind='bronze', dens=1., W=None, mat='hard', opt={}, share=None, N=None, high=None):
        """Free mesh with its own flat map uv in metres."""
        V = np.asarray(V, float)
        if N is None: g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, k], g) for k in range(3)]; k, i = np.unique(np.round(V, 6), axis=0, return_inverse=True); i = i.ravel(); M = np.zeros((len(k), 3)); np.add.at(M, i, N); N = unit(M[i])
        return s.add(node=node, P=V, N=N, F=np.asarray(F), q=np.asarray(uv, float), S=None, lo=uv.min(0) - .001, hi=uv.max(0) + .001, poly=None, holes=(), kind=kind, dens=dens, W=W, mat=mat, opt=opt, share=share, disp=False, side=1, high=high)

# ---- atlas
def pack(sizes, W, pad=4, turns=(0, 1), order=None):
    """Skyline packing of rectangles (w,h in pixels) into a square W, turning tall ones. Returns [(x,y,turned)] or None."""
    order = sorted(range(len(sizes)), key=lambda i: -max(sizes[i])) if order is None else order; sky = [(0, 0, W)]; out = [None] * len(sizes)
    for i in order:
        best = None
        for turn in turns:
            w, h = sizes[i][::-1] if turn else sizes[i]; w += pad; h += pad
            for k in range(len(sky)):
                x = sky[k][0]; y = 0; j = k; left = w
                if x + w > W: continue
                while left > 0 and j < len(sky): y = max(y, sky[j][1]); left -= sky[j][2] - (0 if j > k else 0); j += 1
                if left > 0 or y + h > W: continue
                if best is None or (y + h, x) < best[:2]: best = (y + h, x, y, w, h, turn)
        if best is None: return None
        _, x, y, w, h, turn = best; out[i] = (x + pad // 2, y + pad // 2, turn); new = []
        for (a, b, c) in sky:
            if a + c <= x or a >= x + w: new.append((a, b, c)); continue
            if a < x: new.append((a, b, x - a))
            if a + c > x + w: new.append((x + w, b, a + c - x - w))
        new.append((x, y + h, w)); new.sort(); sky = [new[0]]
        for n in new[1:]: sky[-1:] = [(sky[-1][0], sky[-1][1], sky[-1][2] + n[2])] if n[1] == sky[-1][1] else [sky[-1], n]
    return out
class Chart: pass
def charts(kits, res, mat='hard'):
    """One chart for each piece or shared name. Sizes come from metres, so an LOD built with the same recipe fits the same picture."""
    C = {}; L = []
    for k in kits:
        for i, p in enumerate(k.p):
            if hasattr(p, 'like') or p.mat != mat: continue
            key = p.share or f'{p.node}#{sum(1 for q in k.p[:i] if not hasattr(q, "like") and q.node == p.node)}'
            if key not in C: c = Chart(); c.key = key; c.p = p; c.size = p.hi - p.lo; c.dens = p.dens; C[key] = c; L.append(c)
            p.chart = C[key]
        for p in k.p:
            if hasattr(p, 'like') and p.mat == mat: p.chart = p.like.chart; p.lo = p.like.lo; p.hi = p.like.hi
    lo, hi = 100., 20000.; rs = Rand(4); orders = [sorted(range(len(L)), key=lambda i: -np.prod(L[i].size) * f[i]) for f in np.exp(rs.normal(size=(60, len(L))) * .8)]
    for _ in range(22):
        m = (lo * hi) ** .5; z = [tuple(int(np.ceil(x * m * c.dens)) + 2 for x in c.size) for c in L]; r = None if max(map(max, z)) > res - 6 else pack(z, res) if mat != 'board' else next((q for q in (pack(z, res, turns=(0,), order=o_) for o_ in orders) if q), None) # boards are never turned: the fibre runs along u, as in the tile of fine fibres in src/hero_body.js
        if r: lo = m; best = (m, z, r)
        else: hi = m
    m, z, r = best
    for c, s, (x, y, t) in zip(L, z, r): c.ppm = m * c.dens; c.w, c.h = s; c.x, c.y, c.turn = x, y, t
    print('atlas', res, 'charts', len(L), 'px/m', round(m), 'fill', round(sum(a * b for a, b in z) / res ** 2, 2), flush=True); return L
def touv(c, q, lo, res): # metres -> atlas uv, v down as in glTF
    a = (q - lo) * c.ppm + 1; a = a[:, ::-1] if c.turn else a; return (a + [c.x, c.y]) / res

# ---- pictures
class Ctx:
    """What a painter sees: u,v in metres, position P, direction N, distance d to the plate's edge, distance to holes e, pixel size m."""
def context(c, over=1):
    p = c.p; x = Ctx(); x.m = 1 / c.ppm; iu = (np.arange(c.w) - .5) / c.ppm + p.lo[0]; iv = (np.arange(c.h) - .5) / c.ppm + p.lo[1]; q = np.stack(np.meshgrid(iu, iv, indexing='ij'), -1); x.q = q; x.u, x.v = q[..., 0], q[..., 1]; x.shape = q.shape[:2]; x.key = c.key; x.kind = p.kind; x.opt = p.opt
    st = max(1, int(.002 * c.ppm)) # the surface is smooth: work it out every 2 mm
    if p.S is not None:
        iu2 = np.linspace(iu[0], iu[-1], max(4, c.w // st)); iv2 = np.linspace(iv[0], iv[-1], max(4, c.h // st)); g = np.stack(np.meshgrid(iu2, iv2, indexing='ij'), -1); P = p.S(g); N = normal(p.S, g) * (-1 if p.flip else 1); up = lambda A: np.stack([map_coordinates(A[..., k], np.meshgrid(np.linspace(0, A.shape[0] - 1, c.w), np.linspace(0, A.shape[1] - 1, c.h), indexing='ij'), order=1) for k in range(3)], -1); x.P = up(P); x.N = unit(up(N))
        x.mask = np.ones(x.shape, bool) if p.poly is None else raster([p.poly], p, c); x.d = distance_transform_edt(x.mask) * x.m if p.poly is not None else np.minimum(x.v - p.lo[1], p.hi[1] - x.v)
        if len(p.holes): H = raster(p.holes, p, c); x.e = distance_transform_edt(~H) * x.m; x.mask &= ~H
        else: x.e = np.full(x.shape, 1.)
    else: x.P, x.N, x.mask, x.hh = rasmesh(p, c); x.d = np.full(x.shape, 1.); x.e = x.d
    return x
def raster(polys, p, c):
    im = Image.new('L', (c.h, c.w)); d = ImageDraw.Draw(im)
    for q in polys: a = (np.asarray(q) - p.lo) * c.ppm + .5; d.polygon([(b, a_) for a_, b in a], fill=1)
    return np.array(im) > 0
def rasmesh(p, c):
    import numba
    a = (p.q - p.lo) * c.ppm + .5; h = p.high if p.high is not None else np.zeros(len(p.P)); D = np.concatenate([p.P, p.N, np.asarray(h).reshape(-1, 1)], 1); O = np.zeros((c.w, c.h, 7)); M = np.zeros((c.w, c.h), np.uint8); _tri(a, p.F.astype(np.int64), D, O, M); return O[..., :3], unit(O[..., 3:6]), M > 0, O[..., 6]
try:
    import numba
    @numba.njit(cache=True)
    def _tri(a, F, D, O, M):
        w, h = M.shape
        for t in range(len(F)):
            i, j, k = F[t]; x0, y0 = a[i]; x1, y1 = a[j]; x2, y2 = a[k]; A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
            if abs(A) < 1e-9: continue
            for x in range(max(0, int(min(x0, x1, x2)) - 1), min(w, int(max(x0, x1, x2)) + 3)):
                for y in range(max(0, int(min(y0, y1, y2)) - 1), min(h, int(max(y0, y1, y2)) + 3)):
                    b = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / A; g = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / A; e = 1 - b - g; s = -.6 / max(1., abs(A) ** .5) * 3
                    if b >= s and g >= s and e >= s and not (M[x, y] and min(b, g, e) < 0): O[x, y] = e * D[i] + b * D[j] + g * D[k]; M[x, y] = 1
except ImportError: pass
def grow(A, mask):
    if mask.all() or not mask.any(): return A
    i = distance_transform_edt(~mask, return_distances=False, return_indices=True); return A[tuple(i)]

class Occ:
    """Occlusion rays against the finished meshes of one group (what is worn, with the body; the shield; the weapon)."""
    def __init__(s, kits, group, body=None):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        s.sc = rs.EmbreeScene(); s.n = 0
        for k in kits:
            for p in k.p:
                if k.nodes[p.node]['group'] == group and p.kind not in ('hair', 'feather', 'net'): TriangleMesh(s.sc, p.P.astype('f4'), p.F.astype('i4')); s.n += 1
        if body is not None: TriangleMesh(s.sc, body.v.astype('f4'), body.f.astype('i4'))
        r = Rand(3); z = np.sqrt(1 - (np.arange(64) + .5) / 64); a = np.arange(64) * 2.399963; s.d = np.stack([np.cos(a) * np.sqrt(1 - z * z), np.sin(a) * np.sqrt(1 - z * z), z], 1)
    def __call__(s, P, N, far=.22, off=.0012, nd=48):
        sh = P.shape[:-1]; P, N = P.reshape(-1, 3), N.reshape(-1, 3); e = unit(np.cross(N, np.where(np.abs(N[:, :1]) < .7, [[1., 0, 0]], [[0, 1., 0]]))); g = np.cross(N, e); out = np.zeros(len(P)); r = Rand(5); J = r.rand(len(P)) * 6.283
        for i in range(0, 64, 64 // nd if nd < 64 else 1):
            d = s.d[i]; c, si = np.cos(J), np.sin(J); x = d[0] * c - d[1] * si; y = d[0] * si + d[1] * c; D = e * x[:, None] + g * y[:, None] + N * d[2]
            for k in range(0, len(P), 400000): t = s.sc.run((P[k:k + 400000] + N[k:k + 400000] * off).astype('f4'), D[k:k + 400000].astype('f4'), query='DISTANCE', dists=np.full(len(P[k:k + 400000]), far, 'f4')); out[k:k + 400000] += np.where(t < far * .999, (t / far) ** .5 * .75, 1)
        return (out / len(range(0, 64, 64 // nd if nd < 64 else 1))).reshape(sh)

def bake(kits, res, paint, out, body=None, mat='hard', lods=()):
    """Paints one set of maps for the pieces of kits, moves their vertices, writes <out>_c, _n, _m.webp."""
    L = charts(kits, res, mat); C = np.zeros((res, res, 3)); C[:] = .2; N = np.zeros((res, res, 3)); N[..., 2] = 1; M = np.zeros((res, res, 3)); M[:] = [1, .8, 0]; X = {}; full = np.zeros((res, res), bool)
    import kit_fit; hf = f'{kit_fit.WORK if mat != "board" else os.path.dirname(kit_fit.WORK)}/h_{kits[0].name}_{mat}_{res}.npz'; old = np.load(hf) if out is None and os.path.exists(hf) else None
    for c in L:
        if old is not None: c.ctx = Ctx(); c.ctx.mask = np.ones((c.w, c.h), bool); s_ = old[c.key.replace('/', '_')]; c.hh = zoom(s_.astype(float), (c.w / s_.shape[0], c.h / s_.shape[1]), order=1) if min(s_.shape) > 1 else np.zeros((c.w, c.h)); continue
        x = context(c); r = paint(x, c); x.r = r; X[c.key] = x; c.ctx = x; c.hh = r['h']
    if old is None: np.savez(hf, **{c.key.replace('/', '_'): grow(c.hh, c.ctx.mask)[::2, ::2].astype('f4') for c in L})
    kd = {id(p): k for k in list(kits) + list(lods) for p in k.p}
    allk = list(kits) + list(lods); S0 = {c.key: c for c in L}
    for k in lods: # same names give the same charts
        for i, p in enumerate(k.p):
            if hasattr(p, 'like') or p.mat != mat: continue
            p.chart = S0[p.share or f'{p.node}#{sum(1 for q in k.p[:i] if not hasattr(q, "like") and q.node == p.node)}']
        for p in k.p:
            if hasattr(p, 'like') and p.mat == mat: p.chart = p.like.chart; p.lo = p.like.lo; p.hi = p.like.hi
    for k in allk:
        for p in k.p:
            if p.mat in ('hair', 'net'): p.uv = p.q
            if p.mat != mat: continue
            c = p.chart; o_ = (p.like if hasattr(p, 'like') else p); fit_ = (c.p.hi - c.p.lo) / (o_.hi - o_.lo) if mat == 'board' else 1.; p_q = (p.q - p.lo) * fit_; p.uv = touv(c, p_q, 0., res) # the smaller shield of the provocator lies on the picture of the large one
            if p.disp:
                g = gaussian_filter(grow(c.hh, c.ctx.mask), max(.8, .0012 * c.ppm * (k.lod))); a = p_q * c.ppm + .5; h = map_coordinates(g, a.T, order=1, mode='nearest'); pin = (p.like if hasattr(p, 'like') else p).opt.get('pin'); h = h if pin is None else h * pin(p.q); p.P = p.P + (p.N if not hasattr(p, 'like') else normal(p.like.S, p.q)) * h[:, None]
    if out is None: return L
    occ = {}
    for k in kits:
        for p in k.p: g = k.nodes[p.node]['group']; occ.setdefault((k.name if g != 'x' else '', g), None)
    for c in L:
        x = c.ctx; p = c.p; k = kd[id(p)]; g = k.nodes[p.node]['group']; key = (k.name, g)
        if occ[key] is None: occ[key] = Occ([k], g, body if g == 'worn' else None)
        st = max(1, int(round(.0022 * c.ppm))); sl = np.s_[::st, ::st]; P = x.P + x.N * grow(x.r['h'], x.mask)[..., None]; ao = occ[key](P[sl], x.N[sl]) if p.node != 'galerus' and (not p.share or p.share.startswith('own')) else np.ones(P[sl].shape[:2]); md = median_filter(ao, 5); ao = np.where(ao < md * .62, md, ao); ao = map_coordinates(gaussian_filter(ao, .7), np.meshgrid(np.linspace(0, ao.shape[0] - 1, c.w), np.linspace(0, ao.shape[1] - 1, c.h), indexing='ij'), order=1, mode='nearest')
        h = grow(x.r['h'], x.mask); cav = np.ones_like(h); hc = grow(x.r.get('hc', x.r['h']), x.mask) # hc: the relief without folds, whose shade comes from the rays
        for s_, k_ in ((.0008, .5), (.003, .5), (.008, .35)): sg = max(.7, s_ * c.ppm); cav *= 1 - k_ * np.clip((gaussian_filter(hc, sg) - hc) / (s_ * .55), 0, 1)
        x.ao = ao; x.cav = cav; f = x.r.get('finish'); 
        if f: f(x)
        gx = np.gradient(h, axis=0) / x.m; gy = np.gradient(h, axis=1) / x.m
        # tangent frame: glTF u to the right, green up means against v; the picture may be turned
        nu, nv = -gx, -gy
        if p.flip: pass # the tangent frame follows the map, so nothing changes
        if c.turn: nu, nv = nv, nu
        n = unit(np.stack([nu, -nv, np.ones_like(nu)], -1)); o = np.stack([x.ao * cav, np.clip(x.r['r'], .05, 1), np.clip(x.r['m'], 0, 1)], -1); col = np.clip(x.r['c'], 0, 1)
        n, o, col = grow(n, x.mask) if not c.turn else grow(n, x.mask).transpose(1, 0, 2), grow(o, x.mask), grow(col, x.mask)
        if c.turn: o, col = o.transpose(1, 0, 2), col.transpose(1, 0, 2)
        w, hh = col.shape[:2]; s_ = np.s_[max(c.y - 1, 0):c.y + hh + 1, max(c.x - 1, 0):c.x + w + 1]; pad = lambda A: np.pad(A.transpose(1, 0, 2), ((1, 1), (1, 1), (0, 0)), 'edge')[(1 if c.y == 0 else 0):, (1 if c.x == 0 else 0):][:N[s_].shape[0], :N[s_].shape[1]]; C[s_], N[s_], M[s_] = pad(col), pad(n), pad(o); full[s_] = True
    if out is None: return L
    # the gaps between the pieces take the colour of the nearest piece, or their grey shows as a line along every seam when the picture is seen small
    dist, near_ = distance_transform_edt(~full, return_indices=True); gap = (dist > 0) & (dist < 24); src_ = tuple(near_[:, gap])
    for A_ in (C, N, M): A_[gap] = A_[src_]
    save(out + '_c', to_srgb(C), 88); save(out + '_n', N * .5 + .5, 84); save(out + '_m', M, 86, half=True); return L
def save(path, A, q, half=False):
    im = Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS) if half else im; im.save(path + '.webp', quality=q, method=5); print(os.path.basename(path), os.path.getsize(path + '.webp') // 1024, 'KB', flush=True)

# ---- glTF
def glb(path, kit, body, mats):
    """Rigid nodes: vertices are relative to their bone's joint in the rest pose, axes of the world. Soft nodes: skinned to a skeleton of named joints."""
    J = dict(asset=dict(version='2.0', generator='tools/hero'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[]); B = bytearray(); mi = {}; stats = {}
    def view(a, target=None, stride=None):
        while len(B) % 4: B.append(0)
        b = a.tobytes(); v = dict(buffer=0, byteOffset=len(B), byteLength=len(b)); v.update({'target': target} if target else {}); v.update({'byteStride': stride} if stride else {}); B.extend(b); J['bufferViews'].append(v); return len(J['bufferViews']) - 1
    def acc(a, ct, ty, target=None, stride=None, norm=False, mm=False, n=None):
        d = dict(bufferView=view(a, target, stride), componentType=ct, count=n or len(a), type=ty); d.update({'normalized': True} if norm else {}); d.update(dict(min=[float(x) for x in a[:, :3].min(0)], max=[float(x) for x in a[:, :3].max(0)]) if mm else {}); J['accessors'].append(d); return len(J['accessors']) - 1
    def mat(m):
        if m not in mi: mi[m] = len(J['materials']); e = mats.get(m, {}); d = dict(name=m, pbrMetallicRoughness=dict(metallicFactor=1, roughnessFactor=1), extras=e); d.update(dict(alphaMode='MASK', alphaCutoff=.4, doubleSided=True) if e.get('alpha') else {}); J['materials'].append(d)
        return mi[m]
    skin = None; soft = [n for n in kit.nodes if any(p.node == n and p.W is not None for p in kit.p)]
    if soft: # the skeleton
        base = len(J['nodes'])
        for i, b in enumerate(body.names2): pr = body.parent2[i]; J['nodes'].append(dict(name=b, translation=[float(x) for x in (body.J2[i] - (body.J2[pr] if pr >= 0 else 0))]))
        for i in range(len(body.names2)): pr = body.parent2[i]; (J['nodes'][base + pr].setdefault('children', []) if pr >= 0 else J['scenes'][0]['nodes']).append(base + i)
        ib = np.tile(np.eye(4, dtype='<f4'), (len(body.names2), 1, 1)); ib[:, 3, :3] = -body.J2; J['skins'] = [dict(joints=list(range(base, base + len(body.names2))), inverseBindMatrices=acc(ib.reshape(-1, 16), 5126, 'MAT4', n=len(ib)))]
    pub = lambda e: {a: b for a, b in e.items() if a != 'quat'}
    for n, nd in kit.nodes.items():
        ps = [p for p in kit.p if p.node == n]
        if not ps: J['scenes'][0]['nodes'].append(len(J['nodes'])); J['nodes'].append(dict(name=n, translation=[float(x) for x in nd['origin']], extras=dict(pub(nd['extras']), bone=nd['bone']))); continue
        prims = []; is_soft = n in soft; org = np.zeros(3) if is_soft else nd['origin']; allP = np.concatenate([p.P for p in ps]) - org; c = (allP.max(0) + allP.min(0)) / 2; sc = float(np.abs(allP - c).max()) + 1e-6
        if is_soft: c = np.zeros(3); sc = 1.
        for m in dict.fromkeys(p.mat for p in ps):
            P, N, U, F, W = [], [], [], [], []; o = 0
            for p in ps:
                if p.mat != m: continue
                P.append(p.P - org); N.append(p.N); U.append(p.uv); F.append(p.F + o); o += len(p.P); W.append(body.wide(p.W) if p.W is not None else np.zeros((len(p.P), len(body.names2))))
            P, N, U, F = map(np.concatenate, (P, N, U, F)); key = np.concatenate([np.round((P - c) / sc * 32767), np.round(unit(N) * 127) * 1, np.round(U * 65535)] + ([np.round(np.concatenate(W) * 255)] if is_soft else []), 1).astype(np.int32); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.argsort(np.argsort(i)); perm = np.sort(i); F = order[inv[F]]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
            F = cache_order(F, len(perm)); u, inv2 = np.unique(F.ravel(), return_index=True); rank = np.empty(len(perm), int); seq = u[np.argsort(inv2)]; rank[seq] = np.arange(len(seq)); perm = perm[seq]; F = rank[F]
            P, N, U = P[perm], unit(N[perm]), U[perm]; nn = np.zeros((len(P), 4), 'i1'); nn[:, :3] = np.round(N * 127); uu = np.round(np.clip(U, 0, 1) * 65535).astype('<u2')
            if is_soft: at = dict(POSITION=acc((np.round(P * 16384) / 16384).astype('<f4'), 5126, 'VEC3', 34962, mm=True))
            else: pp = np.zeros((len(P), 4), '<i2'); pp[:, :3] = np.round((P - c) / sc * 32767); at = dict(POSITION=acc(pp, 5122, 'VEC3', 34962, 8, True, True)); J['accessors'][at['POSITION']].update(min=[int(x) for x in pp[:, :3].min(0)], max=[int(x) for x in pp[:, :3].max(0)])
            at['NORMAL'] = acc(nn, 5120, 'VEC3', 34962, 4, True); at['TEXCOORD_0'] = acc(uu, 5123, 'VEC2', 34962, 4, True)
            if is_soft: w = np.concatenate(W)[perm]; j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww = ww / ww.sum(1, keepdims=True); wi = np.round(ww * 255).astype(int); wi[:, 0] += 255 - wi.sum(1); at['JOINTS_0'] = acc(j.astype('u1'), 5121, 'VEC4', 34962, 4); at['WEIGHTS_0'] = acc(wi.astype('u1'), 5121, 'VEC4', 34962, 4, True)
            ix = F.ravel().astype('<u2' if len(P) < 65535 else '<u4'); prims.append(dict(attributes=at, indices=acc(ix, 5123 if ix.dtype == np.dtype('<u2') else 5125, 'SCALAR', 34963), material=mat(m))); stats[n] = stats.get(n, 0) + len(F)
        J['meshes'].append(dict(name=n, primitives=prims)); q = dict(name=n, mesh=len(J['meshes']) - 1, extras=dict(pub(nd['extras']), bone=nd['bone'], soft=is_soft, joint=[float(x) for x in nd['origin']]))
        if is_soft: q['skin'] = 0
        else: q['extras'].update(); J['nodes'].append(dict(name=n + '_q', mesh=q.pop('mesh'), translation=[float(x) for x in c], scale=[sc] * 3)); q['children'] = [len(J['nodes']) - 1]; q['translation'] = [float(x) for x in nd['origin']]
        J['scenes'][0]['nodes'].append(len(J['nodes'])); J['nodes'].append(q)
    # grips and other named points become children of their rigid node
    for n, nd in kit.nodes.items():
        par = nd['extras'].get('parent')
        if par: a = next(i for i, x in enumerate(J['nodes']) if x.get('name') == n); b = next(i for i, x in enumerate(J['nodes']) if x.get('name') == par); J['scenes'][0]['nodes'].remove(a); J['nodes'][b].setdefault('children', []).append(a); J['nodes'][a]['translation'] = [float(x) for x in nd['origin'] - kit.nodes[par]['origin']]; q = nd['extras'].get('quat'); J['nodes'][a].update({'rotation': [float(x) for x in q]} if q is not None else {})
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; h = json.dumps(J, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); D = struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(B)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(B), 0x004E4942) + bytes(B); D = __import__('zlib').compress(D, 9) if path.endswith('.z') else D; open(path, 'wb').write(D); print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB', sum(stats.values()), 'triangles', stats, flush=True); return stats
def cache_order(F, n): # triangles near each other in the list: sort by smallest corner
    return F[np.lexsort((F.max(1), F.min(1)))]

def census(k):
    n = {}
    for p in k.p: a = f"{p.node}/{p.kind}/{p.opt.get('part', '') if hasattr(p, 'opt') else ''}{'+edge' if hasattr(p, 'like') else ''}"; n[a] = n.get(a, 0) + len(p.F)
    return '\n'.join(f'  {v:6d} {a}' for a, v in sorted(n.items(), key=lambda x: -x[1]))
