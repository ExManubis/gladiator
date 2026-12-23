"""Garments: flat patterns put on a body in a spread pose, then settled standing and seated."""
import numpy as np
from body import *; import poses as P
from cloth import Cloth, grid
from scipy.spatial import cKDTree
BODYF, _ = tris(('body',))
class Wearer:
    def __init__(s, v, seat=0.44):
        s.v = v; s.J, s.T = joints(v); s.seat = seat; n = 13380; s.n = n; s.bw = W[:n]; s.f = BODYF
        lim = s.bw[:, [IDX[f] for f in FINGERS]].sum(1); keep = (lim < .5)[s.f].all(1); s.cv = np.unique(s.f[keep]); m = np.full(n, -1); m[s.cv] = np.arange(len(s.cv)); s.cf = m[s.f[keep]]
        e = np.unique(np.concatenate([np.concatenate([s.cf[:, [i, j]], s.cf[:, [j, i]]]) for i, j in ((0, 1), (1, 2), (2, 0))]), axis=0); s.adj = np.full((len(s.cv), 24), -1, np.int64); c = np.zeros(len(s.cv), int)
        for a, b in e:
            if c[a] < 24: s.adj[a, c[a]] = b; c[a] += 1
    def matrices(s, sit=0, arms=None, lift=0.0, **k):
        if lift: # arms towards the horizontal, for putting clothes on
            a = arms or {}; arms = {}
            for q, m in (('l', 1), ('r', -1)):
                u0, l0 = a.get(q, ((m * .22, -1, .02), (m * .10, -1, .22))); mix = lambda d, t: np.array(d, float) / np.linalg.norm(d) * (1 - lift) + np.array(t, float) * lift; arms[q] = (mix(u0, (m, .06, 0)), mix(l0, (m, .06, .05)))
        rot, _ = P.pose(s.J, s.T, sit, arms, **k); M, _ = P.ground(s.J, rot, sit, s.seat, s.v[:s.n], s.bw); return M
    def points(s, M):
        p = skin(s.v[:s.n], s.bw, M); return p[s.cv], normals(p, s.f)[s.cv]
smooth = lambda t: t * t * (3 - 2 * t)

def belt_fn(wr, M, ids, height, slack=.009):
    """Holds the vertices ids against the waist, following the spine."""
    b = IDX['spine_01']; n = wr.n; p = skin(wr.v[:n], wr.bw, M); inv = lambda M, x: (x - M[b, :, 3]) @ M[b, :, :3]; q = inv(M, p); y = height
    m = (abs(q[:, 1] - y) < .03) & (wr.bw[:, [IDX[k] for k in ('pelvis', 'spine_01', 'spine_02', 'spine_03')]].sum(1) > .8); q = q[m]; c = np.array([0, q[:, 2].mean()]); a = np.arctan2(q[:, 2] - c[1], q[:, 0] - c[0]); r = np.hypot(q[:, 2] - c[1], q[:, 0] - c[0]); bins = np.linspace(-np.pi, np.pi, 37); rr = np.array([r[(np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < .15)].max(initial=.12) for t in bins])
    def f(M, x, k=1.0):
        l = inv(M, x[ids]); d = l[:, [0, 2]] - c; t = np.arctan2(d[:, 1], d[:, 0]); h = np.hypot(*d.T); lim = np.interp(t, bins, rr) + slack; h2 = np.where(h > lim, h + (lim - h) * k, h); l[:, 0] = c[0] + np.cos(t) * h2; l[:, 2] = c[1] + np.sin(t) * h2; l[:, 1] += (y + f.off - l[:, 1]) * k; x[ids] = l @ M[b, :, :3].T + M[b, :, 3]
    f.off = 0; return f

def anchor(wr, cl, M, ids, k):
    """Ties cloth points to the nearest skin with stiffness k (0..1) per step."""
    p = skin(wr.v[:wr.n], wr.bw, M); ok = np.where(wr.bw[:, IDX['head']] < .5)[0]; w = np.array([wr.bw[ok[j]].mean(0) for j in cKDTree(p[ok]).query(cl.x[ids], k=12)[1]]); w /= w.sum(1, keepdims=True); return ids, w, unskin(cl.x[ids], w, M), np.broadcast_to(np.asarray(k, float), (len(ids),)).copy()
def held(an, M): return skin(an[2], an[1], M)
def run(wr, cl, keys, hooks=(), an=None, **kw):
    """keys: [(seconds, function(t in 0..1) -> matrices)]. hooks: called each frame with (matrices, cloth, time)."""
    T = 0
    for sec, fn in keys:
        n = max(1, int(sec * 60)); prev = wr.points(fn(0)); hp = an and held(an, fn(0))
        for i in range(n):
            M = fn((i + 1) / n); cur = wr.points(M)
            hc = an and held(an, M); cl.step(prev, cur, wr.adj, pins=an and (an[0], hp, hc, an[3]), **kw); hp = hc; prev = cur; T += 1 / 60
            for h in hooks: h(M, cl, T)
            if not np.isfinite(cl.x).all(): raise RuntimeError('cloth blew up')
    return M

def tunic(wr, width=1.02, length=1.12, neck=.17, hole=.25, blouse=.07, h=.014, belt=True, flare=0.0, sleeve=0.0, sleeve_w=.2, bend=.04):
    """Two sewn rectangles, open at the neck and the arms, belted."""
    M = wr.matrices(lift=1); J = np.einsum('nij,nj->ni', M[:, :, :3], wr.J) + M[:, :, 3]; top = J[IDX['upperarm_l'], 1] + .075; W2 = width / 2; full = W2 + sleeve
    nu, nv = int(2 * full / h) + 1, int(length / h) + 1; U, V = np.meshgrid(np.linspace(-full, full, nu), np.linspace(0, length, nv), indexing='ij'); u, v = U.ravel(), V.ravel(); keep = (np.abs(u) < W2 + h * .4) | (v < sleeve_w)
    f, idx = grid(nu, nv, keep); u, v = u[idx], v[idx]; n = len(u); wide = 1 + flare * np.clip((v - .35) / (length - .35), 0, 1); flat = np.stack([u * wide, v], 1)
    p = skin(wr.v[:wr.n], wr.bw, M); core = np.abs(p[:, 0]) < .22; zf = p[core & (p[:, 1] > .6), 2].max() + .03; zb = p[core & (p[:, 1] > .6), 2].min() - .03; x = np.zeros((2 * n, 3)); arm = np.clip((np.abs(u) - .16) / .1, 0, 1); za = J[IDX['upperarm_l'], 2]
    for k, z in ((0, zf), (1, zb)):
        s = slice(k * n, (k + 1) * n); x[s, 0] = u * (1 + .3 * flare * v); x[s, 1] = top - v - .02 * arm * 0; ease = np.minimum(1, v / .10 + .12); x[s, 2] = za + ((z * (1 - arm) + (za + (.075 if k == 0 else -.075)) * arm) - za) * np.sqrt(ease)
    ft = np.concatenate([f, f[:, ::-1] + n]); lift_ok = lambda a, b: None
    rest = np.concatenate([np.concatenate([flat, np.zeros((n, 1))], 1), np.concatenate([flat, np.full((n, 1), 50.)], 1)])
    up = v < h * .5; seam = [i for i in range(n) if (up[i] and abs(u[i]) > neck * .5 + .02)]; edge = np.where(v < sleeve_w - h * .5 if sleeve else np.zeros(n, bool), full, W2)
    side = [i for i in range(n) if (abs(abs(u[i]) - W2) < h * .6 and v[i] > hole and not sleeve)]
    if sleeve: gx = lambda i: (abs(v[i] - v[v < sleeve_w].max()) < h * .5 and abs(u[i]) > W2 - h) or (abs(abs(u[i]) - u[(v > sleeve_w)].max()) < h * .5 and v[i] >= sleeve_w); side = [i for i in range(n) if gx(i)]
    seams = [(i, i + n) for i in sorted(set(seam + side))]; cl = Cloth(x, ft, rest, seams=seams, bend=bend); cl.flat = np.concatenate([np.stack([u, v], 1)] * 2); cl.side = np.repeat([0, 1], n); cl.kind = 'tunic'
    # the two panels are far apart in the pattern, so contact between them stays on
    hooks = []; hw = wr.J[IDX['spine_02'], 1] - .015
    if belt:
        torso = top - (wr.J[IDX['spine_02'], 1] + 0) ; row = torso + blouse; ids = np.where(np.abs(cl.flat[:, 1] - row) < h * .8)[0]; cl.belt = ids; bf = belt_fn(wr, wr.matrices(), ids, hw, .012)
        clock = [0.]
        def hook(M, c, t):
            clock[0] += 1 / 60
            if clock[0] > 1.3: bf(M, c.x, min(1, .02 + (clock[0] - 1.3) * .12)); c.v[ids] *= .5
        hooks = [hook]
    return cl, hooks
def dress(wr, cl, hooks, arms=None, sit_arms=None, sit=True, settle=1.6, extra_hooks=(), stand_kw={}, sit_kw={}, start=1.0, **kw):
    """Put on, stand, sit. Returns matrices and cloth positions for both poses."""
    st = lambda t: wr.matrices(0, arms, lift=1 - smooth(t), **stand_kw); M0 = run(wr, cl, [(start, lambda t: wr.matrices(lift=1)), (1.0, st), (settle, lambda t: st(1))], hooks, **kw); out = [(M0, cl.x.copy())]
    if sit:
        s0, v0 = cl.x.copy(), cl.v.copy(); a0 = arms or {}; a1 = sit_arms or arms or {}
        def se(t):
            q = {}
            for k, m in (('l', 1), ('r', -1)):
                d = lambda s: ((m * .22, -1, .18 * s), (m * (.10 - .25 * s), -1 + .45 * s, .22 + .7 * s)); A, B_ = a0.get(k, d(0)), a1.get(k, d(1)); q[k] = tuple(np.array(x, float) / np.linalg.norm(x) * (1 - t) + np.array(y, float) / np.linalg.norm(y) * t for x, y in zip(A, B_))
            return wr.matrices(t, q, **sit_kw)
        # the bench appears once the sitter is down: its front edge is just behind the knees
        q = IDX['calf_l']; Ms = se(1); z0 = (Ms[q, :, :3] @ wr.J[q] + Ms[q, :, 3])[2] - .11
        run(wr, cl, [(1.3, lambda t: se(smooth(t)))], hooks, **kw); M1 = run(wr, cl, [(settle, lambda t: se(1))], hooks, **{**kw, 'seat': wr.seat - .02, 'z0': z0}); out.append((M1, cl.x.copy())); wr.z0 = z0
    return out

# ---- wrapped garments: toga, stola, palla, cloaks
from scipy.spatial import ConvexHull
NECK = .082 # m, radius of a neck opening
class Shell:
    """The outline of the body (with chosen limbs) as profile curves from the neck down, one for each direction."""
    def __init__(s, wr, M, drop=('upperarm_r', 'lowerarm_r', 'hand_r'), off=.02, hang=1.0, nth=96, low=.05, extra=None, head=False):
        n = wr.n; p = skin(wr.v[:n], wr.bw, M); no = [IDX[b] for b in drop] + [IDX[f] for f in FINGERS if any(d == 'hand_' + f[-1] for d in drop)]; ok = wr.bw[:, no].sum(1) < .3
        if not head: ok &= wr.bw[:, IDX['head']] < .3
        p = p[ok]; p = p if extra is None else np.concatenate([p, extra]); s.c = np.array([0, p[p[:, 1] > .9, 2].mean() - .01]); top = p[:, 1].max() if head else (M[IDX['neck_01'], :, :3] @ wr.J[IDX['neck_01']] + M[IDX['neck_01'], :, 3])[1] - .005
        s.y = np.arange(top, low, -.02); s.th = np.linspace(0, 2 * np.pi, nth, endpoint=False); d = np.stack([np.sin(s.th), np.cos(s.th)], 1); R = np.zeros((nth, len(s.y))) # angle 0 is the front, growing towards the left
        for j, y in enumerate(s.y):
            q = p[np.abs(p[:, 1] - y) < .025][:, [0, 2]] - s.c
            if len(q) < 4: R[:, j] = R[:, j - 1]; continue
            h = ConvexHull(q); A, b = h.equations[:, :2], -h.equations[:, 2]; t = d @ A.T; R[:, j] = np.where(t > 1e-6, b / np.maximum(t, 1e-6), 9).min(1)
        m = np.maximum.accumulate(R, 1); s.R = R + (m - R) * hang + off
        for _ in range(2): s.R = (np.roll(s.R, 1, 0) + 2 * s.R + np.roll(s.R, -1, 0)) / 4; s.R[:, 1:-1] = (s.R[:, :-2] + 2 * s.R[:, 1:-1] + s.R[:, 2:]) / 4
        if not head: # the shoulders: from close round the neck outwards, so that cloth lies on them instead of standing up
            k = np.linspace(0, 1, 7)[:-1]; r0 = NECK * (1 + .15 * np.abs(np.sin(s.th)))[:, None]; s.R = np.concatenate([np.minimum(r0, s.R[:, :1]) * (1 - k) + s.R[:, :1] * k, s.R], 1); s.y = np.concatenate([top + .045 * (1 - k) ** 1.3 + .004 * (1 - k), s.y])
        s.a = np.concatenate([np.zeros((nth, 1)), np.cumsum(np.hypot(np.diff(s.R, axis=1), np.diff(s.y)), 1)], 1)
    def at(s, th, a, out=0.):
        """Point at angle th and distance a along the profile from the neck."""
        t = (np.asarray(th) % (2 * np.pi)) / (2 * np.pi) * len(s.th); i = np.floor(t).astype(int) % len(s.th); k = t - np.floor(t); r = np.zeros(len(t)); y = np.zeros(len(t))
        for q, w in ((i, 1 - k), ((i + 1) % len(s.th), k)):
            for u in np.unique(q): m = q == u; r[m] += w[m] * np.interp(a[m], s.a[u], s.R[u]); y[m] += w[m] * np.interp(a[m], s.a[u], s.y)
        r = r + out; return np.stack([s.c[0] + np.sin(th) * r, y, s.c[1] + np.cos(th) * r], 1)
    def arc(s, th, y): # distance from the neck to height y
        i = int(round((th % (2 * np.pi)) / (2 * np.pi) * len(s.th))) % len(s.th); return float(np.interp(-y, -s.y, s.a[i]))

def ev(keys, x): return np.interp(x, *zip(*keys))
def scurve(keys, x):
    k = np.array(keys, float); i = np.clip(np.searchsorted(k[:, 0], x) - 1, 0, len(k) - 2); t = np.clip((x - k[i, 0]) / (k[i + 1, 0] - k[i, 0]), 0, 1); return k[i, 1] + (k[i + 1, 1] - k[i, 1]) * smooth(t)
def wrap(sh, th0, th1, top, bottom, width, h=.018, layer=.028, pleat=.10, out0=0., seed=0, thick=.014, bend=.05, space=None, shape=None):
    """Lay a cloth of the given width (m) round the body from angle th0 to th1 (radians). top, bottom: distance from the neck at each angle."""
    nu = int(width / h) + 1; s = np.linspace(0, 1, nu); th = th0 + (th1 - th0) * s; tp, bt = top(th), bottom(th); hmax = (bt - tp).max(); nv = int(hmax / h) + 1; S, V = np.meshgrid(np.arange(nu), np.arange(nv) * h, indexing='ij'); keep = (V <= (bt - tp)[:, None] + h * .5)
    ln = bt - tp; last = np.floor((ln + h * .5) / h) * h; V = np.where(np.abs(V - last[:, None]) < h * .01, ln[:, None], V); f, idx = grid(nu, nv, keep.ravel()); si, v = S.ravel()[idx], V.ravel()[idx]; TH = th[si]; a = tp[si] + v; rest = np.stack([si * h, v, np.zeros(len(v))], 1); turn = np.abs(th - th0)[si] / (2 * np.pi) * layer
    x = sh.at(TH, a, turn + out0); r = np.hypot(x[:, 0] - sh.c[0], x[:, 2] - sh.c[1]); e = h / np.maximum(1e-4, r * abs(th1 - th0) / (nu - 1)); rng = np.random.default_rng(seed); ph = np.cumsum(1 + .75 * np.interp(np.arange(nu), np.linspace(0, nu, 14), rng.uniform(-1, 1, 14))) * h / pleat * 2 * np.pi
    amp = np.minimum(pleat * .24, pleat / (2 * np.pi) * 2 * np.sqrt(np.maximum(0, e - 1))) * .8; x = sh.at(TH, a, turn + out0 + amp * (1 + np.sin(ph[si]))); c = Cloth(x, f, rest, thick=thick, bend=bend, space=space); c.flat = rest[:, :2]; c.th = TH; c.arc = a; c.si = si; c.nu = nu; return c
def join(cs, seams=()):
    """Several cloths in one simulation. seams: (cloth, ids, cloth, ids)."""
    o = np.cumsum([0] + [len(c.x) for c in cs]); r = [c.rest + [0, 0, 60. * i] for i, c in enumerate(cs)]; c = cs[0].__class__.__new__(cs[0].__class__); c.x = np.concatenate([q.x for q in cs]); c.v = np.zeros_like(c.x); c.w = np.concatenate([q.w for q in cs]); c.thick = np.concatenate([q.thick for q in cs]); c.f = np.concatenate([q.f + o[i] for i, q in enumerate(cs)]); c.rest = np.concatenate(r)
    e, L, k = [q.e + o[i] for i, q in enumerate(cs)], [q.L for q in cs], [q.k for q in cs]; sm = [np.stack([ia + o[a], ib + o[b]], 1) for a, ia, b, ib in seams]
    if sm: q = np.concatenate(sm); e.append(q); L.append(np.zeros(len(q))); k.append(np.full((len(q), 2), 1.))
    c.e, c.L, c.k = np.concatenate(e), np.concatenate(L), np.concatenate(k); p = np.random.default_rng(2).permutation(len(c.e)); c.e, c.L, c.k = c.e[p], c.L[p], c.k[p]; c.edge = cs[0].edge; c.space = min(q.space for q in cs); c.t = 0; c.th = np.concatenate([q.th for q in cs]); c.arc = np.concatenate([q.arc for q in cs]); c.part = np.repeat(np.arange(len(cs)), [len(q.x) for q in cs]); c.flat = np.concatenate([q.flat for q in cs]); c.off = o; return c
