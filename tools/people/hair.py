"""Hair in Flavian fashion: a sculpted shell of locks for every distance, and thin cards of strands for close views."""
import numpy as np
from scipy.spatial import cKDTree
from body import *
import geo
def landmarks(v):
    J = lambda n: v[GR[n][0][0]:GR[n][0][1] + 1].mean(0); el, er = J('joint-l-eye'), J('joint-r-eye'); ear = np.unique(np.concatenate([(lambda t: t[0][np.linalg.norm(t[1], axis=1) > .85 * np.linalg.norm(t[1], axis=1).max()])(target(f'ears/{s}-ear-trans-up')) for s in 'lr'])); ear = ear[ear < 13380]; e = v[ear]; b = target('eyebrows/eyebrows-trans-up'); m = np.linalg.norm(b[1], axis=1); br = b[0][m > .72 * m.max()]; br = br[br < 13380]
    head = np.unique(F[G == 'body']); head = head[(W[head, IDX['head']] > .6)]; h = v[head]; top = h[:, 1].max(); chin = h[(h[:, 2] > el[2]) & (np.abs(h[:, 0]) < .02), 1].min()
    return dict(earp=e, el=el, er=er, eye=(el + er) / 2, ear=ear, eary=e[:, 1].mean(), eart=e[:, 1].max(), earb=e[:, 1].min(), earz=e[:, 2].mean(), earz0=e[:, 2].max(), brow=v[br], top=top, chin=chin, mid=np.array([0, e[:, 1].mean() + .02, e[:, 2].mean() + .01]), h=top - chin, back=h[:, 2].min())
def scalp_depth(p, L, recede=0., low=0.):
    """How far a point lies inside the hairline, in metres (negative outside)."""
    s = L['h'] / .23; q = p - L['mid']; phi = np.abs(np.arctan2(q[:, 0], q[:, 2])) * 180 / np.pi # 0 front, 180 back
    front = L['eye'][1] + (.066 + .030 * recede) * s; side = L['eye'][1] + .0 * s; nape = L['earb'] - (.020 + low) * s
    y = np.interp(phi, [0, 22, 40, 56, 66, 78, 92, 112, 128, 145, 180], [front, front + (.004 + .022 * recede) * s, front - (.004 - .016 * recede) * s, L['eye'][1] + .030 * s, side - .004, side - .022 * s, L['eary'], L['eary'] - .012, nape + .012, nape + .004, nape]); d = (p[:, 1] - y) * .8; return np.minimum(d, cKDTree(L['earp']).query(p)[0] - .004)
def crown(L): return np.array([.006, L['top'] - .012, L['mid'][2] - .045])
def comb(p, n, L, style):
    """Direction in which the hair lies."""
    q = p - crown(L); side = np.clip(np.abs(p[:, 0]) / .07, 0, 1); up = np.clip((p[:, 1] - L['eye'][1]) / (L['top'] - L['eye'][1]), 0, 1)
    if style in ('men', 'curly'): d = np.stack([q[:, 0] * .9 + .02 * np.sin(p[:, 2] * 90), -.02 - .10 * (1 - up), np.where(q[:, 2] > -.01, .09, .015) + 0 * side], 1)
    else: t = np.array([0, L['eary'] + .035, L['back'] - .012]); d = t - p; d[:, 1] += .05 * np.clip((p[:, 2] - L['mid'][2]) / .08, 0, 1) # swept back to the knot
    d = d - (d * n).sum(1, keepdims=True) * n; return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
def subdivide(p, f, attrs):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, i = np.unique(e, axis=0, return_inverse=True); i = i.ravel(); n = len(p); m = len(f); a, b, c = n + i[:m], n + i[m:2 * m], n + i[2 * m:]
    g = np.concatenate([np.stack(t, 1) for t in ((f[:, 0], a, c), (f[:, 1], b, a), (f[:, 2], c, b), (a, b, c))]); h = lambda x: np.concatenate([x, (x[u[:, 0]] + x[u[:, 1]]) / 2]); return h(p), g, [h(x) for x in attrs]
def smooth(x, f, it=1, k=.5, keep=None):
    n = len(x); from scipy.sparse import coo_matrix; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); d = np.maximum(1, np.asarray(A.sum(1)))
    for _ in range(it): y = x + k * (A @ x / d - x); x = y if keep is None else np.where(keep[:, None], x, y)
    return x
def torus(c, ax, R, r, nu=12, nv=6, turn=1.0, rise=0.):
    ax = ax / np.linalg.norm(ax); t = np.array([0, 1, 0]) if abs(ax[1]) < .9 else np.array([1, 0, 0]); a = np.cross(ax, t); a /= np.linalg.norm(a); b = np.cross(ax, a); U = np.linspace(0, 2 * np.pi * turn, nu + 1); V = np.linspace(0, 2 * np.pi, nv + 1); p = []; hu = []
    for i, u in enumerate(U):
        d = np.cos(u) * a + np.sin(u) * b; rr = r * (1 if turn <= 1 else np.sin(np.pi * np.clip(.08 + .84 * i / nu, 0, 1)) ** .5)
        for w in V: p.append(c + d * (R + rr * np.cos(w)) + ax * (rr * np.sin(w) + rise * u)); hu.append((w * r, u * R))
    i = np.arange((nu + 1) * (nv + 1)).reshape(nu + 1, nv + 1); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); return np.array(p), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), np.array(hu)
def locks(hu, hv, L_, w, seed):
    """Height of staggered, crescent shaped locks. hu across, hv along the hair, in metres."""
    row = np.floor(hv / L_); a = hu / w + .5 * (row % 2) + .35 * np.sin(row * 2.1 + seed) + .22 * np.sin(hv / L_ * 2 * np.pi); f = a - np.floor(a); t = hv / L_ - row; return (np.sin(np.pi * f) ** .6) * (.45 + .55 * np.sin(np.pi * np.clip(t * .8 + .2, 0, 1)))
def shell(v, L, style, recede=0., thick=.010, seed=0, beard=0.):
    """Returns a list of (points, faces, flow coordinates, scalp position) and the scalp mask of the skin."""
    f, _ = tris(('body',)); n = normals(v, f); out = []; hd = W[:, IDX['head']] + W[:, IDX['neck_01']] > .5; isear = np.zeros(len(v), bool); isear[L['ear']] = True; dp = scalp_depth(v, L, recede, .012 if style not in ('men', 'curly') else 0); dp[isear] = -1; dp[~hd] = -1; dp[v[:, 2] > L['eye'][2] + .012] = np.where(v[v[:, 2] > L['eye'][2] + .012, 1] > L['eye'][1] + .03, dp[v[:, 2] > L['eye'][2] + .012], -1)
    def grow(dp, height, style, lk, lw, amp):
        m = (dp[f] > -.006).all(1); g = f[m]; u = np.unique(g); mp = np.full(len(v), -1); mp[u] = np.arange(len(u)); p, g, D, N = v[u], mp[g], dp[u], n[u]
        for _ in range(3 if style != 'women' else 2): p, g, (D, N) = subdivide(p, g, [D, N])
        N /= np.linalg.norm(N, axis=1, keepdims=True); d = comb(p, N, L, style); c = crown(L); q = p - c
        if style in ('men', 'curly'): al = np.arctan2(q[:, 0], q[:, 2]); hv = np.linalg.norm(q, axis=1); hu = al * np.clip(hv, .03, .09)
        elif style == 'beard': hu = p[:, 0] * 1. + .3 * p[:, 2]; hv = -p[:, 1] + np.abs(p[:, 0]) * .2
        else: t = np.array([0, L['eary'] + .035, L['back'] - .012]); r = p - t; hv = np.linalg.norm(r, axis=1); hu = np.arctan2(p[:, 0], (p[:, 1] - L['mid'][1] + .06)) * .09 + .006 * np.sin(hv * 130)
        hu = hu + .004 * geo.noise(p * 60 + seed); k = np.clip((D + .004) / .016, 0, 1); k = k * k * (3 - 2 * k); hgt = height * k + (locks(hu, hv, lk, lw, seed) - .4) * amp * k + .0012 * geo.noise(p * 140 + seed) * k - .0025 * (1 - k)
        return p + N * hgt[:, None] + d * (amp * .6 * k)[:, None], g, np.stack([hu, hv], 1), p
    if style == 'men': out.append(grow(dp, thick, style, .026, .013, .0055))
    elif style == 'curly': out.append(grow(dp, thick * 1.2, style, .014, .013, .009))
    elif style != 'bald':
        out.append(grow(dp, thick * 1.1, 'women', .5, .008, .0028)); t = np.array([0, L['eary'] + .035, L['back'] - .010]); s = L['h'] / .22
        for R, r, z in ((.024, .012, 0), (.011, .011, -.012)): p, g, h = torus(t + [0, 0, z], np.array([0, .25, -1.]), R * s, r * s, 28, 12); p += .0016 * np.sin(h[:, [0]] / r * 5 + h[:, [1]] * 160) * (p - t) / .03; out.append((p, g, h, np.broadcast_to(t + [0, .01, .02], p.shape)))
        if style == 'flavian': # an arch of ring curls from ear to ear above the forehead (orbis comarum)
            rng = np.random.default_rng(seed); s = L['h'] / .22; rows = 5; q = v[:13380][np.abs(dp[:13380]) < .007]; qa = np.arctan2(q[:, 0], q[:, 2] - L['mid'][2]); A = np.linspace(-1.45, 1.45, 41); line = np.array([q[np.argsort(np.abs(qa - x))[:5]].mean(0) for x in A])
            for _ in range(4): line[1:-1] = (line[:-2] + line[1:-1] + line[2:]) / 3
            at = lambda x: np.array([np.interp(x, A, line[:, i]) for i in range(3)]); hgt = lambda x: .25 + .75 * np.clip(np.cos(x * 1.05), 0, 1) ** .7
            def spot(x, t): o = np.array([np.sin(x), 0, np.cos(x)]); return at(x) + np.array([0, 1., 0]) * (.066 * t * s * hgt(x)) + o * (.007 + .012 * np.sin(np.pi * min(1, t * .9 + .12)) - .024 * t * t) * s
            for j in range(rows):
                m = 15 - j
                for i in range(m):
                    x = ((i + .5) / m * 2 - 1) * 1.38; base = spot(x, (j + .35) / rows) + rng.normal(0, .0008, 3); ax = np.array([np.sin(x), .10 + .16 * j, np.cos(x)]); p, g, hu = torus(base, ax, .0068 * s, .0037 * s, 12, 6, 1.7, .0006); p += .0004 * np.sin(hu[:, [0]] * 2100); out.append((p, g, hu, np.broadcast_to(base, p.shape)))
            P = np.array([[spot(x, t) - np.array([np.sin(x), 0, np.cos(x)]) * (.005 + .014 * max(0, t - .6)) * s for t in np.linspace(-.12, 1.02, 7)] for x in np.linspace(-1.42, 1.42, 25)]); i = np.arange(25 * 7).reshape(25, 7); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); P = P.reshape(-1, 3); out.append((P, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), np.stack([P[:, 0], P[:, 1]], 1), P))
            # the mass behind the arch slopes back into the smooth hair
            P = np.array([[spot(x, 1.0) * (1 - t) + (at(x) + np.array([-np.sin(x) * .02, .030 * hgt(x), -.055 * np.cos(x)]) * s) * t - np.array([np.sin(x), 0, np.cos(x)]) * .008 * s for t in np.linspace(0, 1, 6)] for x in np.linspace(-1.42, 1.42, 25)]); i = np.arange(25 * 6).reshape(25, 6); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); P = P.reshape(-1, 3); out.append((P, np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), np.stack([P[:, 0], P[:, 1] + P[:, 2]], 1), P))
    if beard: b = beard_depth(v, L); b[~hd] = -1; out.append(grow(b, .0045 * beard, 'beard', .013, .006, .003 * min(1.5, beard)))
    return out, dp
def beard_depth(p, L):
    """Area where a man's beard grows, metres inside its edge."""
    s = L['h'] / .23; mouth = L['chin'] + .042 * s; x = np.abs(p[:, 0]); z = p[:, 2] - L['earz0']; line = np.interp(z / s, [-.01, .012, .035, .06, .075, .1], [L['eary'] + .004, L['eary'] - .030 * s, mouth + .000 * s, mouth + .006 * s, mouth + .015 * s, mouth + .013 * s]); d = line - p[:, 1]
    lip = np.hypot(x / (.027 * s), (p[:, 1] - mouth) / (.0095 * s)) - 1; d = np.minimum(d, np.where(p[:, 2] > L['eye'][2] - .02, lip * .009, 1)); d = np.minimum(d, p[:, 1] - (L['chin'] - .030 * s)); d = np.minimum(d, z + .012); return d
def cards(v, L, style, dp, recede, count, seed, beard=0., thick=.010):
    """Strips that carry a picture of strands. Returns points, faces, uv in the shared picture, normals."""
    f, _ = tris(('body',)); n = normals(v, f); rng = np.random.default_rng(seed); P, T, U, N = [], [], [], []
    def strew(D, cnt, ln, wd, lift, st, segs=3):
        m = (D[f] > (.0005 if st == 'beard' else .003)).all(1); g = f[m]; ar = np.linalg.norm(np.cross(v[g[:, 1]] - v[g[:, 0]], v[g[:, 2]] - v[g[:, 0]]), axis=1); i = rng.choice(len(g), cnt, p=ar / ar.sum()); r = rng.random((cnt, 2)); r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]; w = np.stack([1 - r.sum(1), r[:, 0], r[:, 1]], 1); p = np.einsum('ck,ckj->cj', w, v[g[i]]); nn = np.einsum('ck,ckj->cj', w, n[g[i]]); nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        tree = cKDTree(v[:13380][W[:13380, IDX['head']] > .3]); vh = v[:13380][W[:13380, IDX['head']] > .3]; nh = n[:13380][W[:13380, IDX['head']] > .3]
        if st == 'beard': d = np.stack([p[:, 0] * .4, np.full(cnt, -.05), np.full(cnt, .012)], 1); d -= (d * nn).sum(1, keepdims=True) * nn; d /= np.linalg.norm(d, axis=1, keepdims=True)
        else: d = comb(p, nn, L, st)
        turn = rng.normal(0, .35 if st != 'women' else .08, cnt); sd = np.cross(nn, d); d = d * np.cos(turn)[:, None] + sd * np.sin(turn)[:, None]; curl = rng.normal(0, 14 if st == 'men' else 45 if st == 'curly' else 3, cnt); l = ln * rng.uniform(.7, 1.25, cnt); wd_ = wd * rng.uniform(.7, 1.2, cnt); col = rng.integers(0, 4, cnt); x = p + nn * (thick * lift * rng.uniform(.5, 1.1, cnt))[:, None]; h0 = thick * lift * 1.0
        for s in range(segs + 1):
            sd = np.cross(nn, d); sd /= np.linalg.norm(sd, axis=1, keepdims=True); hw = (wd_ * .5 * (1 - .45 * s / segs))[:, None]; P.append(np.stack([x - sd * hw, x + sd * hw], 1)); U.append(np.stack([np.stack([(col + .02) / 4, np.full(cnt, 1 - s / segs)], 1), np.stack([(col + .98) / 4, np.full(cnt, 1 - s / segs)], 1)], 1)); N.append(np.stack([nn - sd * .45, nn + sd * .45], 1))
            k = curl * l / segs; d = d * np.cos(k)[:, None] + sd * np.sin(k)[:, None]; x = x + d * (l / segs)[:, None]; j = tree.query(x)[1]; nn = nh[j]; hh = ((x - vh[j]) * nn).sum(1); want = h0 * (1 + .25 * s) + .001; x = x + nn * (np.clip(want - hh, -.004, .008))[:, None]; d = d - (d * nn).sum(1, keepdims=True) * nn; d /= np.linalg.norm(d, axis=1, keepdims=True)
        base = sum(len(q) for q in T_n); 
        for s in range(segs):
            a = base + s * cnt * 2 + np.arange(cnt) * 2; b = a + cnt * 2; T.append(np.concatenate([np.stack([a, a + 1, b + 1], 1), np.stack([a, b + 1, b], 1)]))
        T_n.append(np.zeros((segs + 1) * cnt * 2))
    T_n = []
    if style == 'men': strew(dp, count, .027, .012, 1.05, 'men')
    if style == 'curly': strew(dp, count, .020, .012, 1.3, 'curly')
    if style in ('women', 'flavian'): strew(np.minimum(dp, np.where(v[:, 2] > L['mid'][2] - .06, 1, -1)), count, .055, .012, 1.25, 'women', 4)
    if beard: D = beard_depth(v, L); D[W[:, IDX['head']] < .3] = -1; strew(np.minimum(D, .02) - .001, int(count * .9), .009 + .006 * beard, .0065, .42 * beard, 'beard', 2)
    if not T: return None
    N = np.concatenate([q.reshape(-1, 3) for q in N]); return np.concatenate([q.reshape(-1, 3) for q in P]), np.concatenate(T), np.concatenate([q.reshape(-1, 2) for q in U]), N / np.linalg.norm(N, axis=1, keepdims=True)
def strand_picture(size=512, seed=2):
    """Four tufts of fine strands, root at the bottom. Grey value and cover."""
    rng = np.random.default_rng(seed); a = np.zeros((size, size)); g = np.zeros((size, size)); W4 = size // 4; Y = np.arange(size)
    for c in range(4):
        for k in range(150):
            x0 = rng.normal(.5, .17); x1 = .5 + (x0 - .5) * rng.uniform(.3, .9) + rng.normal(0, .06); ln = rng.uniform(.55, 1.0) if k > 40 else rng.uniform(.8, 1); b = rng.normal(0, .06); t = Y / size / ln; w = rng.uniform(.8, 1.7) * (1 - np.clip(t, 0, 1) ** 3); x = (x0 + (x1 - x0) * t + b * np.sin(t * 3.1)) * W4 * .94 + W4 * .03; s = rng.uniform(.45, 1.0)
            for o in (-1, 0, 1):
                xi = np.floor(x).astype(int) + o; cov = np.clip(w * .75 - np.abs(xi + .5 - x) + .35, 0, 1) * (t < 1); ok = (xi >= 1) & (xi < W4 - 1) & (cov > 0); y = Y[ok]; xx = xi[ok] + c * W4; cc = cov[ok]; g[y, xx] = g[y, xx] * (1 - cc) + s * cc; a[y, xx] = np.maximum(a[y, xx], cc)
    from scipy.ndimage import distance_transform_edt; i = distance_transform_edt(a < .05, return_distances=False, return_indices=True); g = g[tuple(i)]; return g[::-1], a[::-1] # image rows from the top
