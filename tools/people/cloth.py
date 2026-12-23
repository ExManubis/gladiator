"""A small cloth solver: position based, with body contact, friction and contact between layers."""
import numpy as np
from numba import njit
from scipy.spatial import cKDTree

@njit(cache=True, fastmath=True)
def _solve(x, w, e, L, k, iters):
    for _ in range(iters):
        for c in range(len(e)):
            a, b = e[c, 0], e[c, 1]; wa, wb = w[a], w[b]; s = wa + wb
            if s == 0: continue
            dx, dy, dz = x[a, 0] - x[b, 0], x[a, 1] - x[b, 1], x[a, 2] - x[b, 2]; d = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
            q = (d - L[c]) / d
            if q < 0: q *= k[c, 1]
            else: q *= k[c, 0]
            q /= s; x[a, 0] -= wa * q * dx; x[a, 1] -= wa * q * dy; x[a, 2] -= wa * q * dz; x[b, 0] += wb * q * dx; x[b, 1] += wb * q * dy; x[b, 2] += wb * q * dz

@njit(cache=True, fastmath=True)
def _walk(x, near, bp, adj):
    """Move each cloth point's nearest body vertex along the body mesh."""
    for i in range(len(x)):
        q = near[i]; best = (x[i, 0] - bp[q, 0]) ** 2 + (x[i, 1] - bp[q, 1]) ** 2 + (x[i, 2] - bp[q, 2]) ** 2
        for _ in range(12):
            m = -1
            for j in range(adj.shape[1]):
                r = adj[q, j]
                if r < 0: break
                d = (x[i, 0] - bp[r, 0]) ** 2 + (x[i, 1] - bp[r, 1]) ** 2 + (x[i, 2] - bp[r, 2]) ** 2
                if d < best: best = d; m = r
            if m < 0: break
            q = m
        near[i] = q

@njit(cache=True, fastmath=True)
def _touch(x, p, i, c, n0, n1, n2, v0, v1, v2, mu):
    x[i, 0] += c * n0; x[i, 1] += c * n1; x[i, 2] += c * n2
    ux, uy, uz = x[i, 0] - p[i, 0] - v0, x[i, 1] - p[i, 1] - v1, x[i, 2] - p[i, 2] - v2; un = ux * n0 + uy * n1 + uz * n2; ux -= un * n0; uy -= un * n1; uz -= un * n2
    f = min(1.0, mu * c / (np.sqrt(ux * ux + uy * uy + uz * uz) + 1e-9)); x[i, 0] -= f * ux; x[i, 1] -= f * uy; x[i, 2] -= f * uz

@njit(cache=True, fastmath=True)
def _body(x, p, w, near, bp, bn, bv, thick, mu, reach, seat, z0):
    for i in range(len(x)):
        if w[i] == 0: continue
        q = near[i]; rx, ry, rz = x[i, 0] - bp[q, 0], x[i, 1] - bp[q, 1], x[i, 2] - bp[q, 2]; n0, n1, n2 = bn[q]; d = rx * n0 + ry * n1 + rz * n2
        if d < thick[i] and d > -reach and rx * rx + ry * ry + rz * rz - d * d < reach * reach: _touch(x, p, i, thick[i] - d, n0, n1, n2, bv[q, 0], bv[q, 1], bv[q, 2], mu)
        if x[i, 1] < thick[i]: _touch(x, p, i, thick[i] - x[i, 1], 0., 1., 0., 0., 0., 0., mu)
        if seat > 0 and x[i, 1] < seat + thick[i] and x[i, 2] < z0 + thick[i]: # a bench with its front edge at z0
            a, b = seat + thick[i] - x[i, 1], z0 + thick[i] - x[i, 2]
            if a < b: _touch(x, p, i, a, 0., 1., 0., 0., 0., 0., mu)
            else: _touch(x, p, i, b, 0., 0., 1., 0., 0., 0., mu)

@njit(cache=True, fastmath=True)
def _self(x, w, pairs, r0, layer, mu, p):
    for c in range(len(pairs)):
        a, b = pairs[c, 0], pairs[c, 1]; s = w[a] + w[b]
        if s == 0: continue
        dx, dy, dz = x[a, 0] - x[b, 0], x[a, 1] - x[b, 1], x[a, 2] - x[b, 2]; d2 = dx * dx + dy * dy + dz * dz; r = r0[c]
        if d2 < r * r and d2 > 1e-12:
            d = np.sqrt(d2); q = 0.5 * (r - d) / d / s; x[a, 0] += w[a] * q * dx; x[a, 1] += w[a] * q * dy; x[a, 2] += w[a] * q * dz; x[b, 0] -= w[b] * q * dx; x[b, 1] -= w[b] * q * dy; x[b, 2] -= w[b] * q * dz
            for k in range(3): # friction between layers
                m = 0.5 * mu * ((x[a, k] - p[a, k]) - (x[b, k] - p[b, k])); x[a, k] -= m * w[a] / s; x[b, k] += m * w[b] / s

class Cloth:
    def __init__(s, x, f, rest, stretch=1.0, shear=0.35, bend=0.04, thick=0.006, weight=None, seams=(), space=None):
        """x: start positions. rest: flat pattern (2d) or function(a, b) -> rest length. seams: pairs held together."""
        s.x = x.astype(np.float64).copy(); s.f = f; n = len(x); s.v = np.zeros_like(s.x); s.w = np.ones(n) if weight is None else weight.astype(float); s.thick = np.full(n, float(thick)) if np.isscalar(thick) else thick.astype(float)
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); e = np.unique(e, axis=0); s.rest = rest
        # bending: the two corners opposite each shared edge
        key = {}; bend_e = []
        for t in f:
            for i in range(3):
                a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; q = (a, b) if a < b else (b, a)
                if q in key: bend_e.append((key[q], c))
                else: key[q] = c
        be = np.array(bend_e, int).reshape(-1, 2); L = lambda q: np.linalg.norm(rest[q[:, 0]] - rest[q[:, 1]], axis=1) if isinstance(rest, np.ndarray) else rest(q[:, 0], q[:, 1])
        le, lb = L(e), L(be); s.edge = float(np.median(le)); E = [e, be]; LL = [le, lb]
        # long edges of the grid are its diagonals: they resist less, like the bias of woven cloth
        diag = le > 1.2 * s.edge if np.ptp(le) > .1 * s.edge else np.zeros(len(le), bool)
        k = [np.stack([np.where(diag, shear, stretch), np.where(diag, shear * .3, stretch * .5)], 1), np.stack([np.full(len(be), bend * 2), np.full(len(be), bend)], 1)]
        if len(seams): q = np.array(seams, int); E.append(q); LL.append(np.zeros(len(q))); k.append(np.ones((len(q), 2)))
        s.e, s.L, s.k = np.concatenate(E).astype(np.int64), np.concatenate(LL), np.concatenate(k); s.ne = len(e); o = np.random.default_rng(1).permutation(len(s.e)); s.e, s.L, s.k = s.e[o], s.L[o], s.k[o]
        s.seams = {tuple(q) for q in np.sort(np.array(seams, int).reshape(-1, 2), 1)}; s.space = space or s.edge * 0.75; s.t = 0
    def step(s, body, body2, adj, dt=1 / 60, sub=7, iters=2, gravity=9.8, mu=0.45, damp=0.6, selfc=True, reach=0.06, smu=0.2, seat=0., z0=0., pins=None):
        """body: (points, normals) of the mesh now, body2: at the end of the step. adj: neighbours of each body vertex."""
        (b0, n0), (b1, n1) = body, body2; h = dt / sub; bv = (b1 - b0) / sub
        if s.grow: g = min(1., (s.t + 1) / s.grow); L = s.L0 + (s.L - s.L0) * g * g * (3 - 2 * g)
        else: g = 1.; L = s.L
        if s.t % 30 == 0: s.near = cKDTree(b0).query(s.x)[1].astype(np.int64)
        if selfc and s.t % 2 == 0:
            pr = cKDTree(s.x).query_pairs(s.space * 1.35, output_type='ndarray'); d0 = np.linalg.norm(s.rest[pr[:, 0]] - s.rest[pr[:, 1]], axis=1); ok = d0 > .05 * s.edge; s.pr = pr[ok].astype(np.int64); s.r0 = np.minimum(s.space * (.4 + .6 * g), d0[ok] * .8 * g)
        for i in range(sub):
            t = (i + 1) / sub; bp = b0 + (b1 - b0) * t; bn = n0 + (n1 - n0) * t; p = s.x.copy()
            if i % 3 == 0: _walk(s.x, s.near, bp, adj)
            s.v[:, 1] -= gravity * h; s.v *= np.exp(-damp * h); sp = np.linalg.norm(s.v, axis=1, keepdims=True); s.v *= np.minimum(1, 3.0 / np.maximum(sp, 1e-6)); s.x = s.x + s.v * h * (s.w[:, None] > 0)
            if pins is not None: a = pins[1] + (pins[2] - pins[1]) * t; s.x[pins[0]] += (a - s.x[pins[0]]) * pins[3][:, None]
            _solve(s.x, s.w, s.e, L, s.k, iters)
            if selfc: _self(s.x, s.w, s.pr, s.r0, None, smu, p)
            _body(s.x, p, s.w, s.near, bp, bn, bv, s.thick, mu, reach, seat, z0)
            s.v = (s.x - p) / h
        s.t += 1
    grow = 0
    def grown(s, seconds): s.grow = int(seconds * 60); s.L0 = np.linalg.norm(s.x[s.e[:, 0]] - s.x[s.e[:, 1]], axis=1); return s

def grid(nu, nv, keep=None):
    """Triangles of a nu x nv grid; keep: mask of vertices. Returns faces and old->new index."""
    i = np.arange(nu * nv).reshape(nu, nv); a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; alt = (np.add.outer(np.arange(nu - 1), np.arange(nv - 1)) % 2 == 0)
    f = np.concatenate([np.stack([a[alt], b[alt], c[alt]], 1), np.stack([a[alt], c[alt], d[alt]], 1), np.stack([a[~alt], b[~alt], d[~alt]], 1), np.stack([b[~alt], c[~alt], d[~alt]], 1)])
    if keep is None: return f, np.arange(nu * nv)
    f = f[keep[f].all(1)]; u = np.unique(f); m = np.full(nu * nv, -1); m[u] = np.arange(len(u)); return m[f], u
