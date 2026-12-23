"""Wrapped garments for close views: toga, pallium and palla. Each is made of single sheets that are laid one after the other.
A finished sheet turns to stone and carries the next one, so sheets can not tangle with each other.
The seated and the standing drape are made separately, in the poses of the clips, on the same mesh.
  skirt: round the hips and legs.  sash: from the left shoulder across the chest to the right hip and round the back.  fall: over the left shoulder and arm."""
import json, os, pickle, subprocess, sys, time
import numpy as np
from numba import njit
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import body as B, drape as D, hair as H, cloth as C
from body import *
d = np.pi / 180; HERE = os.path.dirname(os.path.abspath(__file__)); BF, _ = tris(('body',))

# ---- what the cloth rests on: distance to the nearest solid thing, on a grid
@njit(cache=True)
def _columns(v, f, lo, h, shape, W): # adds +1 / -1 where a vertical line enters or leaves the mesh; the running sum then tells inside from outside
    nx, ny, nz = shape
    for t in range(len(f)):
        a, b, c = v[f[t, 0]], v[f[t, 1]], v[f[t, 2]]; det = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        if abs(det) < 1e-14: continue
        i0 = max(0, int(np.ceil((min(a[0], b[0], c[0]) - lo[0]) / h))); i1 = min(nx - 1, int(np.floor((max(a[0], b[0], c[0]) - lo[0]) / h))); k0 = max(0, int(np.ceil((min(a[2], b[2], c[2]) - lo[2]) / h))); k1 = min(nz - 1, int(np.floor((max(a[2], b[2], c[2]) - lo[2]) / h)))
        for i in range(i0, i1 + 1):
            for k in range(k0, k1 + 1):
                x, z = lo[0] + i * h - a[0], lo[2] + k * h - a[2]; p = (x * (c[2] - a[2]) - (c[0] - a[0]) * z) / det; q = ((b[0] - a[0]) * z - x * (b[2] - a[2])) / det
                if p < 0 or q < 0 or p + q >= 1: continue
                j = int(np.ceil((a[1] + p * (b[1] - a[1]) + q * (c[1] - a[1]) - lo[1]) / h)); j = min(max(j, 0), ny - 1); W[i, j, k] += -1 if det > 0 else 1
class Field:
    def __init__(s, lo=(-.75, -.03, -.62), hi=(.80, 1.80, .98), h=.006): s.lo = np.array(lo, float) + .00037; s.h = h; s.n = tuple(int((b - a) / h) + 1 for a, b in zip(lo, hi)); s.solid = np.zeros(s.n, bool)
    def mesh(s, v, f): W_ = np.zeros(s.n, np.int16); _columns(v.astype(float), f, s.lo, s.h, s.n, W_); q = np.abs(np.cumsum(W_, 1)) > 0; q &= nd.binary_opening(q, np.ones((3, 3, 3))); s.solid |= q; return s
    def sheet(s, v, f, th=.006): # a laid sheet as a thin solid
        q = v[f]; l = max(1e-9, np.linalg.norm(q[:, 1] - q[:, 0], axis=1).max()); k = int(np.ceil(l / s.h * 1.3)); g = [(i / k, j / k) for i in range(k + 1) for j in range(k + 1 - i)]; w = np.array([(1 - a - b, a, b) for a, b in g]); p = np.einsum('gk,tkj->tgj', w, q).reshape(-1, 3); i = np.round((p - s.lo) / s.h).astype(int); ok = ((i >= 0) & (i < s.n)).all(1); m = np.zeros(s.n, bool); m[tuple(i[ok].T)] = True
        s.solid |= nd.binary_dilation(m, iterations=max(1, int(round(th / s.h)) - 1)) if th > s.h * 1.5 else m; return s
    def bench(s, seat, z0): y = np.arange(s.n[1]) * s.h + s.lo[1]; z = np.arange(s.n[2]) * s.h + s.lo[2]; s.solid |= ((y[:, None] < seat) & (z[None] < z0))[None]; return s
    def done(s): y = np.arange(s.n[1]) * s.h + s.lo[1]; q = s.solid | (y < 0)[None, :, None]; s.d = ((nd.distance_transform_edt(~q) - nd.distance_transform_edt(q)) * s.h + np.where(q, .5, -.5) * s.h).astype(np.float32); return s
    def at(s, p): i = (p - s.lo) / s.h; return nd.map_coordinates(s.d, i.T, order=1, mode='nearest')
@njit(cache=True, fastmath=True)
def _push(x, p, w, dist, lo, h, thick, mu):
    nx, ny, nz = dist.shape
    for i in range(len(x)):
        if w[i] == 0: continue
        a, b, c = (x[i, 0] - lo[0]) / h, (x[i, 1] - lo[1]) / h, (x[i, 2] - lo[2]) / h; ia, ib, ic = int(a), int(b), int(c)
        if a < 1 or b < 1 or c < 1 or ia > nx - 3 or ib > ny - 3 or ic > nz - 3: continue
        u, v, t = a - ia, b - ib, c - ic; e = dist[ia:ia + 2, ib:ib + 2, ic:ic + 2]
        x00 = e[0, 0, 0] * (1 - u) + e[1, 0, 0] * u; x10 = e[0, 1, 0] * (1 - u) + e[1, 1, 0] * u; x01 = e[0, 0, 1] * (1 - u) + e[1, 0, 1] * u; x11 = e[0, 1, 1] * (1 - u) + e[1, 1, 1] * u; s = (x00 * (1 - v) + x10 * v) * (1 - t) + (x01 * (1 - v) + x11 * v) * t
        if s >= thick: continue
        g0 = dist[ia + 1 + (u > .5) * 1, ib + (v > .5), ic + (t > .5)] - dist[ia - 1 + (u > .5) * 1, ib + (v > .5), ic + (t > .5)]; g1 = dist[ia + (u > .5), ib + 1 + (v > .5) * 1, ic + (t > .5)] - dist[ia + (u > .5), ib - 1 + (v > .5) * 1, ic + (t > .5)]; g2 = dist[ia + (u > .5), ib + (v > .5), ic + 1 + (t > .5) * 1] - dist[ia + (u > .5), ib + (v > .5), ic - 1 + (t > .5) * 1]
        l = np.sqrt(g0 * g0 + g1 * g1 + g2 * g2) + 1e-9; C._touch(x, p, i, min(thick - s, .02), g0 / l, g1 / l, g2 / l, 0., 0., 0., mu)

def settle(cl, field, seconds, thick=.007, mu=.5, smu=.25, damp=4., pins=None, sub=6, iters=3, gravity=9.8, vmax=1.6, pull=None):
    """Lets a sheet fall and come to rest. pull: extra force towards a place, function(x) -> acceleration."""
    dt = 1 / 60
    for fr in range(int(seconds * 60)):
        if fr % 2 == 0: pr = cKDTree(cl.x).query_pairs(cl.space * 1.3, output_type='ndarray'); d0 = np.linalg.norm(cl.rest[pr[:, 0]] - cl.rest[pr[:, 1]], axis=1); ok = d0 > .3 * cl.edge; cl.pr = pr[ok].astype(np.int64); cl.r0 = np.minimum(cl.space, d0[ok] * .8)
        for i in range(sub):
            h = dt / sub; p = cl.x.copy(); cl.v[:, 1] -= gravity * h
            if pull is not None: cl.v += pull(cl.x) * h
            cl.v *= np.exp(-damp * h); sp = np.linalg.norm(cl.v, axis=1, keepdims=True); cl.v *= np.minimum(1, vmax / np.maximum(sp, 1e-6)); cl.x = cl.x + cl.v * h * (cl.w[:, None] > 0)
            if pins is not None: cl.x[pins[0]] += (pins[1] - cl.x[pins[0]]) * pins[2][:, None]
            C._solve(cl.x, cl.w, cl.e, cl.L, cl.k, iters); C._self(cl.x, cl.w, cl.pr, cl.r0, None, smu, p); _push(cl.x, p, cl.w, field.d, field.lo, field.h, thick, mu); cl.v = (cl.x - p) / h
        if not np.isfinite(cl.x).all(): raise RuntimeError('cloth blew up')
    return cl

# ---- the sheets. Each is a grid of nu x nv points with a start shape for the pose; the cloth takes its size from that shape, folds included
def warp(n, k, seed, by=.35): # uneven spacing of folds: 0..n waves over 0..1
    r = np.random.default_rng(seed); q = np.concatenate([[0], np.cumsum(1 + by * r.uniform(-1, 1, 24))]); return lambda t: np.interp(np.clip(t, 0, 1), np.linspace(0, 1, 25), q / q[-1]) * n * 2 * np.pi
class Sheet:
    """P: start positions nu x nv x 3. closed: the first and last column are sewn. mask: grid points that exist."""
    def __init__(s, P, closed, keep=None): s.nu, s.nv = P.shape[:2]; s.closed = closed; s.f, s.idx = C.grid(s.nu, s.nv, None if keep is None else keep.ravel()); s.P = P.reshape(-1, 3)[s.idx]; s.i, s.j = np.unravel_index(s.idx, (s.nu, s.nv)); s.flat = s.measure(P)
    def measure(s, P): # flat pattern in metres, for the weave
        v = np.concatenate([np.zeros((s.nu, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1); mid = np.linalg.norm(np.diff(P, axis=0), axis=2); u = np.concatenate([[0], np.cumsum(np.median(mid, 1))]); return np.stack([np.repeat(u[:, None], s.nv, 1), v], 2).reshape(-1, 2)[s.idx]
    def seams(s):
        if not s.closed: return np.zeros((0, 2), int)
        m = np.full(s.nu * s.nv, -1); m[s.idx] = np.arange(len(s.idx)); a, b = m[:s.nv], m[-s.nv:]; q = (a >= 0) & (b >= 0); return np.stack([a[q], b[q]], 1)
    def cloth(s, bend=.10, shear=.25, stretch=1., slack=1.0):
        sm = s.seams(); g = s.P.copy(); rest = lambda a, b: np.linalg.norm(g[a] - g[b], axis=1) * slack; cl = C.Cloth(s.P, s.f, rest, bend=bend, shear=shear, stretch=stretch, seams=[tuple(q) for q in sm]); far = s.P.copy(); cl.rest = np.stack([s.i * 1., s.j * 1., 0. * s.i], 1); e = cl.e[:cl.ne]
        cl.edge = float(np.median(np.linalg.norm(g[s.f[:, 0]] - g[s.f[:, 1]], axis=1))); cl.rest *= cl.edge
        if s.closed: # neighbours across the seam are neighbours in the pattern as well: compare on a circle
            a = cl.rest[:, 0] / ((s.nu - 1) * cl.edge) * 2 * np.pi; r = (s.nu - 1) * cl.edge / (2 * np.pi); cl.rest = np.stack([np.cos(a) * r, np.sin(a) * r, cl.rest[:, 1]], 1)
        cl.space = cl.edge * .7; return cl
class Shape:
    """Outline of what is worn so far, as profile curves from the neck down (see drape.Shell)."""
    def __init__(s, wr, M, extra, drop=None, off=.012): s.sh = D.Shell(wr, M, drop=drop or [f'{b}_{q}' for q in 'lr' for b in ('upperarm', 'lowerarm', 'hand')], off=off, extra=extra); s.at, s.arc = s.sh.at, s.sh.arc

def skirt(sp, wr, M, seat, z0, low, seed, h, waist, full=1.25, n=24):
    """Round the hips and legs, from the waist to low (m above the floor)."""
    per = 2.5; nu = int(per * full / h); th = np.linspace(-180, 180, nu) * d; y1 = waist * wr.J[0][1] / .94 if not seat else seat + .27
    top = np.array([sp.arc(t, y1) for t in th]); a = np.abs(th) / d; hem = np.array([sp.arc(t, low) for t in th]); ls = np.array([sp.arc(t, seat - .02) for t in th]) + .05 if seat else hem; k = D.smooth(np.clip((78 - a) / 26, 0, 1)) if seat else 1; bot = ls * (1 - k) + hem * k
    nv = int(1.12 / h); T = np.linspace(0, 1, nv); A = top[:, None] + (bot - top)[:, None] * T; ph = warp(n, 1, seed)((th / d + 180) / 360); amp = .030 * D.smooth(np.clip(T * (1.8 if not seat else 1.2) - (.05 if not seat else .25), 0, 1)) + .004; TH = np.repeat(th[:, None], nv, 1); P = sp.at(TH.ravel(), A.ravel(), (.004 + amp[None] * (1 + np.sin(ph))[:, None]).ravel()).reshape(nu, nv, 3); return Sheet(P, True)

def stola(sp, wr, M, seat, z0, low, seed, h, full=1.35, n=26, top=1.27):
    """A long gown from under the arms to the feet, held by a cord under the breast."""
    s = wr.J[0][1] / .94; J = M[IDX['spine_02'], :, :3] @ wr.J[IDX['spine_02']] + M[IDX['spine_02'], :, 3]; y1 = J[1] + (top - 1.0) * s - .0; nu = int(2.5 * full / h); th = np.linspace(-180, 180, nu) * d; tp = np.array([sp.arc(t, y1) for t in th]); a = np.abs(th) / d; hem = np.array([sp.arc(t, low) for t in th])
    if seat: ls = np.array([sp.arc(t, seat - .02) for t in th]) + .03; k = D.smooth(np.clip((78 - a) / 26, 0, 1)); hem = ls * (1 - k) + hem * k
    nv = int(1.36 / h); T = np.linspace(0, 1, nv); A = tp[:, None] + (hem - tp)[:, None] * T; q = (th / d + 180) / 360; ph = warp(n, 1, seed)(q); sm = warp(n * 2, 1, seed + 1)(q); g = np.clip((T - .16) / .5, 0, 1); w = D.smooth(g); amp = (.034 - .014 * np.exp(-((T - .36) / .12) ** 2)) * w + .005; TH = np.repeat(th[:, None], nv, 1); up = .5 * np.clip(1 - T / .16, 0, 1) * .02
    return Sheet(sp.at(TH.ravel(), A.ravel(), (.004 + up[None] + amp[None] * ((1 + np.sin(ph))[:, None] * w[None] + (1 + np.sin(sm))[:, None] * (1 - w)[None])).ravel()).reshape(nu, nv, 3), True)
def veil(wr, M, seed, h, hood=.66, wide=.80, front=.055, lift=.055):
    """A cloth laid over the back of the head; it falls on the shoulders and the back."""
    b = IDX['head']; v = wr.v[:13380]; hd = v[W[:13380, b] > .9]; top = hd[:, 1].max(); mid = np.array([0, top, hd[:, 2].mean()]); R = M[b, :, :3]; o = R @ mid + M[b, :, 3]; nu, nv = int(wide / h), int(hood / h); X, Z = np.meshgrid(np.linspace(-wide / 2, wide / 2, nu), np.linspace(front, front - hood, nv), indexing='ij'); g = np.random.default_rng(seed); fold = .008 * np.sin(X * 46 + g.uniform(0, 6)) * np.clip(np.abs(X) * 6, 0, 1)
    ax = np.maximum(0, np.abs(X) - .10); az = np.maximum(0, -Z - .13); x = np.sign(X) * (np.minimum(np.abs(X), .10) + .10 * ax); z = np.maximum(Z, -.13) - .10 * az; y = lift - .95 * np.hypot(ax, az) + fold
    return Sheet(np.stack([x + o[0], y + o[1], z + o[2]], 2), False)

def sash(sp, wr, M, seat, z0, seed, h, sinus=.55, back=1., right=1.0, folds=11, chest=1.0, up=0.):
    """Closed ring that slants from the left shoulder to the right hip. Folds follow its upper edge."""
    s = wr.J[0][1] / .94; yh = M[IDX['spine_02'], :, :3] @ wr.J[IDX['spine_02']] + M[IDX['spine_02'], :, 3]; nu = int(2.3 / h); th = np.linspace(90, 90 - 360, nu) * d; q = 90 - th / d # 0 at the left shoulder, 90 front, 180 right, 270 back
    rw = sp.arc(270 * d, yh[1] + (right - 1.0) * s); top = D.scurve([(0, .012), (25, .030), (60, .13 * chest), (95, .25 * chest), (135, .36 * chest), (180, rw), (215, .34), (255, .17), (300, .045), (335, .015), (360, .012)], q)
    if seat: lap = lambda y: np.array([sp.arc(t, y) for t in th]); k = sinus / .55; over = D.scurve([(0, .55), (40, .52), (70, .60 * k), (110, .74 * k), (140, .70 * k), (175, .42 * k), (215, .5), (360, .55)], q); bk = lap(seat + .005) + .03; bot = np.where((q > 185) | (q < 45), bk, np.minimum(top + over, 9)); w = D.smooth(np.clip((q - 160) / 40, 0, 1)) + D.smooth(np.clip((62 - q) / 40, 0, 1)); w = np.clip(w, 0, 1); bot = bk * w + (top + over) * (1 - w)
    else: k = sinus / .55; over = D.scurve([(0, .50), (45, .50 * k), (90, .64 * k), (130, .68 * k), (175, .55 * k), (360, .5)], q); hem = np.array([sp.arc(t, .16) for t in th]); w = np.clip(D.smooth(np.clip((q - 185) / 40, 0, 1)) - D.smooth(np.clip((q - 325) / 35, 0, 1)), 0, 1) * back; bot = hem * w + (top + over) * (1 - w)
    full = 1.45; nv = int(.95 * full / h); T = np.linspace(0, 1, nv); A = top[:, None] + (bot - top)[:, None] * T ** 1.15; TH = np.repeat(th[:, None], nv, 1); f = warp(folds, 1, seed + 5)(T); g = np.random.default_rng(seed + 9); wob = np.interp(q, np.linspace(0, 360, 9), g.uniform(-.9, .9, 9)); amp = D.scurve([(0, .015), (60, .020), (120, .022), (180, .016), (240, .013), (360, .015)], q); fade = np.clip(T * 14, 0, 1) * (1 - .35 * T)
    out = .006 + (amp[:, None] * fade[None]) * (1 + np.sin(f[None] + wob[:, None])); return Sheet(sp.at(TH.ravel(), A.ravel(), out.ravel()).reshape(nu, nv, 3), True)

def fall(wr, M, seat, seed, h, front=.42, behind=.56, ridge=.21, wide=.50, folds=7, deep=.026, out=.10):
    """The end thrown over the left shoulder: gathered in deep folds on the shoulder, spreading in front over the arm and down the back."""
    at = lambda b: M[IDX[b], :, :3] @ wr.J[IDX[b]] + M[IDX[b], :, 3]; n, a = at('neck_01'), at('upperarm_l'); x0 = n[0] + .058; nu, nv = int(1.05 / h), int((front + behind) / h); S = np.linspace(0, 1, nu)[:, None]; T = np.linspace(-behind, front, nv)[None]; k = np.clip(np.abs(T) / .34, 0, 1); k = k * k * (3 - 2 * k)
    X = x0 + S * (ridge + (wide - ridge) * k) - .02 * k; f = warp(folds, 1, seed + 3)(S[:, 0])[:, None]; amp = (deep * (1 - k) + .021 * k) * np.minimum(1, S * 9 + .3); top = np.interp(X, [n[0] + .05, n[0] + .10, a[0], a[0] + .06, a[0] + .3], [n[1] + .055, n[1] + .02, a[1] + .085, a[1] + .06, a[1] + .02]) + .015; drop = np.maximum(0, np.abs(T) - .06); Y = top - .75 * drop ** 1.35 + amp * (1 + np.sin(f)); Z = a[2] + .005 + T + 0 * S
    return Sheet(np.stack([X, Y, Z], 2), False)

def finer(sheet, cl, h2=True): # twice as many points; the shape is smoothed a little
    f = sheet.f; n = len(cl.x); x, g, (flat, i, j, rest) = H.subdivide(cl.x, f, [sheet.flat, sheet.i.astype(float)[:, None], sheet.j.astype(float)[:, None], cl.rest]); return x, g, flat, i[:, 0], j[:, 0], rest
def sew(sm, f, n): # seams of the finer mesh
    q = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u = np.unique(q, axis=0); mid = {tuple(k): n + i for i, k in enumerate(u)}; mate = dict([tuple(s) for s in sm]); new = [tuple(s) for s in sm]
    for (a, b), i in mid.items():
        if a in mate and b in mate: c, e = sorted((mate[a], mate[b])); j = mid.get((c, e)); new += [(i, j)] if j is not None and i != j else []
    return np.array(new, int).reshape(-1, 2)

def pose(v, clip, toga=True, seatUp=None, wide=False): # bone matrices of the game's own clips
    J, _ = joints(v); r = subprocess.run(['node', f'{HERE}/clip_pose.mjs'], input=json.dumps(dict(joints=J.tolist(), clip=clip, t=0, toga=toga, wide=wide, seatUp=seatUp or .1)), capture_output=True, text=True); return np.array(json.loads(r.stdout)).reshape(-1, 3, 4)[:len(BONES)]

def recipe(name): # which sheets, with what cut
    T = lambda seed, **k: dict(skirt=dict(seed=seed, low=.07), sash=dict(seed=seed, **k), fall=dict(seed=seed)); G = lambda seed, low=.05, fall={}, **k: dict(stola=dict(seed=seed, low=low), sash=dict(seed=seed + 20, **k), fall=dict(seed=seed + 20, front=.36, behind=.50, wide=.44, folds=6, **fall))
    return {'senator1': T(1, sinus=.60), 'senator2': T(2, sinus=.62), 'knight1': T(3, sinus=.55), 'citizen1': T(4, sinus=.48), 'citizen2': T(5, sinus=.58), 'citizen3': T(6, sinus=.52), 'citizen4': T(7, sinus=.50), 'emperor': T(9, sinus=.60), 'citizen5': T(8, sinus=.40, folds=8),
        'lady1': G(1, sinus=.44, folds=9), 'lady2': G(2, sinus=.50, folds=10), 'woman1': G(3, sinus=.40, folds=8), 'woman3': dict(**G(5, sinus=.46, folds=9), veil=dict(seed=5)), 'vestal': dict(**G(6, sinus=.42, folds=9), veil=dict(seed=6, wide=.72, hood=.54)), 'boy1': T(10, sinus=.52), 'boy2': T(11, sinus=.50)}[name]
def calm(w): # cloth follows the upper arm, never the forearm or the fingers
    w = w.copy()
    for q in 'lr': low = [IDX[f'lowerarm_{q}'], IDX[f'hand_{q}']] + [IDX[f] for f in FINGERS if f[-1] == q]; w[:, IDX[f'upperarm_{q}']] += w[:, low].sum(1); w[:, low] = 0
    return w
PART = dict(skirt='toga', sash='sinus', fall='fall', stola='stola', veil='veil')
def make(name, h=.022, quick=False, r=None, poses=('sit', 'stand')):
    t0 = time.time(); c = pickle.load(open(f'{B.WORK}/cloth/{name}.pkl', 'rb')); v = c['v']; wr = D.Wearer(v); r = r or recipe(name); tf = c['fine']; keep = tf['part'] < c['parts'].index('tunic') + 1; tn = np.where(keep)[0]; mp = np.full(len(keep), -1); mp[tn] = np.arange(len(tn)); tF = mp[tf['f'][keep[tf['f']].all(1)]]
    P1 = skin(v[:13380], W[:13380], c['M1']); out = dict(v=v, sheets={}, tunic=dict(f=tF, flat=tf['flat'][tn], seams=mp[tf['seams'][keep[tf['seams']].all(1)]])); up = float((c['M1'][0, :, :3] @ joints(v)[0][0] + c['M1'][0, :, 3])[1] - .44)
    for ps in poses:
        old = c['M1' if ps == 'sit' else 'M0']; M = pose(v, 'sit_idle' if ps == 'sit' else 'stand_idle', True, up, 'stola' in r or name.startswith('boy')); x = tf[ps][tn]; p0 = skin(v[:13380], W[:13380], old); body = skin(v[:13380], W[:13380], M); bn = B.normals(body, BF); g = 1 / (cKDTree(p0).query(x, k=8)[0] + .01); ix = cKDTree(p0).query(x, k=8)[1]; w = calm(np.einsum('pk,pkb->pb', g / g.sum(1, keepdims=True), W[ix])); tun = skin(unskin(x, w, old), w, M); seat = .44 if ps == 'sit' else 0
        q = IDX['calf_l']; z0 = (M[q, :, :3] @ wr.J[q] + M[q, :, 3])[2] - .11 if seat else 0; out[ps] = dict(M=M, tunic=tun, z0=z0); arm = W[:13380][:, [IDX[f'{b}_{s}'] for s in 'lr' for b in ('upperarm', 'lowerarm', 'hand')] + [IDX[f] for f in FINGERS]].sum(1); noarm = BF[(arm[BF] < .5).all(1)]; leg = tun[(np.abs(tun[:, 0]) < .30)]
        base = Field().mesh(body, noarm).sheet(tun, tF[(np.abs(tun[tF][:, :, 0]) < .24).all(1)], .006); base.solid |= False
        if seat: base.bench(seat - .012, z0)
        base.done(); worn = [tun[np.abs(tun[:, 0]) < .22]]; laid = []
        for kind in ('skirt', 'stola', 'sash', 'fall', 'veil'):
            if kind not in r: continue
            kw = dict(r[kind]); ex = np.concatenate(worn)
            if kind == 'skirt': sh = skirt(Shape(wr, M, ex), wr, M, seat, z0, kw.pop('low'), h=h, waist=1.09, **kw)
            elif kind == 'stola': sh = stola(Shape(wr, M, ex), wr, M, seat, z0, kw.pop('low'), h=h, **kw)
            elif kind == 'veil': base.mesh(body, BF).done(); sh = veil(wr, M, h=h * .8, **kw)
            elif kind == 'sash': sh = sash(Shape(wr, M, ex, off=.016), wr, M, seat, z0, h=h, **kw)
            else: base.mesh(body, BF).done(); sh = fall(wr, M, seat, h=h, **kw)
            cl = sh.cloth(); T = sh.j / (sh.nv - 1)
            if kind == 'skirt': m = T < .03; pin = (np.where(m)[0], sh.P[m], np.full(m.sum(), .5)); secs = 1.1
            elif kind == 'stola': m = (T < .03) | (np.abs(T - .13) < .02); pin = (np.where(m)[0], sh.P[m], np.full(m.sum(), .4)); secs = 1.2
            elif kind == 'veil': m = (sh.j < 2) & (np.abs(sh.i / (sh.nu - 1) - .5) < .13); pin = (np.where(m)[0], sh.P[m] - [0, .022, 0], np.full(m.sum(), .3)); secs = 1.6
            elif kind == 'sash': m = (T < .02) | (sh.P[:, 1] > sh.P[:, 1].max() - .07) & (T < .25); pin = (np.where(m)[0], sh.P[m], np.where(T[m] < .02, .12, .05)); secs = 1.1
            else: m = np.abs(sh.P[:, 2] - sh.P[:, 2].min() - (sh.P[:, 2].max() - sh.P[:, 2].min()) * .588) < .05; pin = (np.where(m)[0], sh.P[m] * [1, 0, 1] + [0, 1, 0] * (sh.P[m] - .012), np.full(m.sum(), .10) * [1.]); secs = 1.5
            settle(cl, base, secs, thick=.022 if kind == 'veil' else .009, pins=pin, damp=5.); x, g, flat, gi, gj, rest = finer(sh, cl); sm = sew(sh.seams(), sh.f, len(cl.x)); x = H.smooth(x, g, 1, .4); L0 = H.subdivide(sh.P, sh.f, [])[0]
            fc = C.Cloth(x, g, lambda a, b: np.linalg.norm(L0[a] - L0[b], axis=1) * 1.012, bend=.05, shear=.3, seams=[tuple(q) for q in sm]); fc.rest = rest; fc.edge = cl.edge / 2; fc.space = fc.edge * .8; pk = np.isin(np.arange(len(x)), pin[0]); pin2 = (np.where(pk)[0], x[pk], np.full(pk.sum(), .3)); settle(fc, base, .5 if quick else .8, thick=.021 if kind == 'veil' else .008, pins=pin2, damp=7., iters=4)
            out[ps][kind] = fc.x; out['sheets'][kind] = dict(f=g, flat=flat, seams=sm, i=gi / (sh.nu - 1), j=gj / (sh.nv - 1)); worn.append(fc.x); base.sheet(fc.x, g, .009).done(); print(name, ps, kind, len(x), 'stretch', np.round(np.quantile(np.linalg.norm(fc.x[g[:, 0]] - fc.x[g[:, 1]], axis=1) / np.linalg.norm(L0[g[:, 0]] - L0[g[:, 1]], axis=1), [.05, .5, .95]), 2), round(time.time() - t0, 1), flush=True)
    os.makedirs(f'{B.WORK}/lay', exist_ok=True); pickle.dump(out, open(f'{B.WORK}/lay/{name}.pkl', 'wb')); return out
def merge(name, c): # the garments of a figure as figure.py wants them
    p = f'{B.WORK}/lay/{name}.pkl'
    if not os.path.exists(p): return c
    o = pickle.load(open(p, 'rb')); ks = [k for k in ('stola', 'skirt', 'sash', 'fall', 'veil') if k in o['sheets']]; parts = ['tunic'] + [PART[k] for k in ks]; S = [o['tunic']] + [o['sheets'][k] for k in ks]; n = np.cumsum([0] + [len(q['flat']) for q in S]); X = {ps: np.concatenate([o[ps]['tunic']] + [o[ps][k] for k in ks]) for ps in ('sit', 'stand') if ps in o}
    return dict(v=o['v'], M0=o['stand']['M'], **(dict(M1=o['sit']['M'], sit=X['sit']) if 'sit' in o else {}), stand=X['stand'], f=np.concatenate([q['f'] + a for q, a in zip(S, n)]), flat=np.concatenate([q['flat'] for q in S]), part=np.repeat(np.arange(len(S)), np.diff(n)), parts=parts, seams=np.concatenate([q['seams'] + a for q, a in zip(S, n)]), belt=None, laid=True, pi=np.concatenate([np.full(len(o['tunic']['flat']), -1.)] + [q['i'] for q in S[1:]]), pj=np.concatenate([np.full(len(o['tunic']['flat']), -1.)] + [q['j'] for q in S[1:]]))
def look(name, ps='sit', views=(((.5, 1.35, 2.6), (0, .72, .15)),), path=None):
    import preview as pv; o = pickle.load(open(f'{B.WORK}/lay/{name}.pkl', 'rb')); q = o[ps]; b = skin(o['v'][:13380], W[:13380], q['M']); it = [(b, BF, (.45, .25, .17)), (q['tunic'], o['tunic']['f'], (.5, .47, .4))] + [(q[k], o['sheets'][k]['f'], dict(skirt=(.66, .62, .53), sash=(.68, .64, .55), fall=(.67, .63, .54), stola=(.4, .1, .08), veil=(.6, .55, .5))[k]) for k in ('skirt', 'stola', 'sash', 'fall', 'veil') if k in q]
    if ps == 'sit': y, z = .43, q['z0']; it.append((np.array([[-.7, y, z], [.7, y, z], [.7, y, -.4], [-.7, y, -.4], [-.7, 0, z], [.7, 0, z]]), np.array([[0, 1, 2], [0, 2, 3], [0, 4, 5], [0, 5, 1]]), (.5, .45, .38)))
    for i, (e, a) in enumerate(views): pv.render(it, path or f'/tmp/folk/shot/lay_{name}_{ps}_{i}.png', eye=e, look=a, fov=36, size=(620, 760), samples=16)
if __name__ == '__main__':
    for n in sys.argv[1:]: make(n)
