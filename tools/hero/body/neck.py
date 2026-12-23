"""Necks. python neck.py body.bin.z ...                       shapes neck and collar bones; a body that has been through it is left alone.
       python neck.py skin name assets_dir body.bin.z         works on the pictures of the skin; once for each new skin. men.sh runs both last.
Shape: the necks of the men who do not fight measured 34 to 37 cm round, thinner than their heads allow, and ran into the shoulders like a funnel, with no muscle and no bone in them. GIRTH is what a man of
their build has at the narrowest place. The muscle from behind the ear to the breast bone (sternomastoid) with its two heads, the collar bones and the hollow above them, the notch between them and the Adam's
apple are strokes on the skin, as in muscle.py. Pictures: the same edges, finer, in the normals; pale scratches and a crease that the scans left on the side of the neck are taken out."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv, args = sys.argv[:1], sys.argv[1:]
from hands import read, write, normals
from muscle import Man, unit
GIRTH = {'ref': 38., 'ref2': 38.5, 'att': 38.5, 'att2': 41., 'ret': 39.}  # cm. Fit men of today have 37 to 40
st = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
def body(p):
    H, o = read(p); P = o['pos'] * H['scale'] / 327.67; F = o['index'].reshape(-1, 3).astype(int); J = np.array(H['joint']) * 100; W = np.zeros((len(P), len(J))); np.add.at(W, (np.arange(len(P))[:, None], o['bone'].astype(int)), o['share'] / 255.)
    one = np.unique(np.round(P * 500).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); return H, o, P, F, J, W, one, H['bones'].index
def round_neck(P, F, J, W, i): # the narrowest girth: a tape across the axis of the neck, moved up and down
    from scipy.spatial import ConvexHull
    a, b = J[i('neck_01')], J[i('head')]; n = unit((b - a) * [0, 1, 1]); w = np.cross(n, [1., 0, 0]); f = F[(W[:, [k for k in range(len(J)) if i('clavicle_l') <= k]].sum(1) < .4)[F].all(1)]; best = 1e9
    for t in np.linspace(.4, .95, 12):
        d = (P - a - (b - a) * t) @ n; q = []
        for j, k in ((0, 1), (1, 2), (2, 0)): x, y = f[:, j], f[:, k]; c = d[x] * d[y] < 0; x, y = x[c], y[c]; s = (d[x] / (d[x] - d[y]))[:, None]; q.append(P[x] * (1 - s) + P[y] * s)
        q = np.concatenate(q); q = np.c_[q[:, 0], q @ w]; r = q[ConvexHull(q).vertices]; best = min(best, np.linalg.norm(r - np.roll(r, 1, 0), axis=1).sum())
    return best
def marks(P, J, W, i): # breast bone, place behind the ear, tip of the chin
    hd = W[:, i('head')] > .95; h = np.where(hd)[0]; E = {s: P[h[np.argsort(-s * P[h, 0])[:40]]].mean(0) for s in (1, -1)}; c = np.where((np.abs(P[:, 0]) < .8) & (P[:, 2] > J[i('head')][2] + 4) & (W[:, i('head')] + W[:, i('jaw')] > .95))[0]; return J[i('clavicle_l')][1] + 3.6, E, P[c[np.argmin(P[c, 1])]]
def strokes(P, F, J, W, i, names, k=1., fine=False):
    m = Man(P, F, J, names); y0, E, chin = marks(P, J, W, i); a, b = J[i('neck_01')], J[i('head')]; axis = lambda y: a + (b - a) * ((y - a[1]) / (b[1] - a[1]))[:, None]
    def ring(pts, amp, w, n=30): # a line through points in space, laid on the skin of the neck as seen from its axis
        q = np.array(pts, float); t = np.linspace(0, len(q) - 1, n); q = np.stack([np.interp(t, np.arange(len(q)), q[:, c]) for c in range(3)], 1); o = axis(q[:, 1]); o[:, 0] = 0; m.add(*m.hit(o, (q - o) * [1, .0, 1], 14.), amp, w)
    def bone(pts, amp, w, d=(0, .2, .98), n=30): q = np.array(pts, float); t = np.linspace(0, len(q) - 1, n); q = np.stack([np.interp(t, np.arange(len(q)), q[:, c]) for c in range(3)], 1); m.add(*m.hit(q, np.array(d), 12.), amp, w)
    z = a[2]; S = J[i('upperarm_l')]
    for s in (1, -1):
        e = E[s] + [-1.4 * s, -3.4, -1.6]; low = np.array([1.5 * s, y0 + .9, z + 7]); out = np.array([4.6 * s, y0 + 1.6, z + 5]); mid = e * .45 + low * .55
        c = lambda x, y, zz: (x * s, y0 + y, zz); T = S[1] - y0 + 2.9; X = S[0]
        if not fine:
            ring([e, mid, low], [.25 * k, .55 * k, .7 * k, .75 * k], [1.3, 1.1, .75]); ring([mid, out], [.1 * k, .28 * k, .2 * k], 1.0)
            ring([mid + [1.9 * s, 0, -1.6], out + [1.6 * s, 1., -1.2]], [-.12 * k, -.5 * k], 1.4); ring([mid + [-2.0 * s, 1.2, 1.5], low + [-.9 * s, 2.2, .5]], [-.2 * k, -.35 * k], .9)
            bone([c(1.9, .1, 4), c(5, .6, 3.6), c(9, 1.2, 1), c(X - 1.5, T, -2)], [.6 * k, .6 * k, .5 * k, .25 * k], .8); bone([c(4.4, 1.0, 3.), c(7.5, 1.6, 1), c(X - 4.5, T + .2, -2)], [-.45 * k, -.75 * k, -.2 * k], 1.4, (0, .8, .6)); bone([c(3.5, -1.9, 4), c(9, -1.4, 2), c(X - 3, T - 3.2, 0)], [-.14 * k, -.26 * k, -.2 * k], 1.3)
        else:
            ring([mid, low], [.03, .11, .13], .42); ring([mid + [-.95 * s, .2, .8], low + [-.8 * s, .3, .3]], [-.03, -.10], .4); ring([e + [1.2 * s, 0, -1.2], mid + [1.3 * s, 0, -1.1]], [-.04, -.05], .5); bone([c(1.8, .25, 4), c(5, .8, 3.6), c(9, 1.4, 1), c(X - 2, T, -2)], [.12, .10, .08, .04], .5); bone([c(3, .7, 3), c(8, 1.5, 1), c(X - 4, T + .3, -2)], [-.07, -.10, -.04], .6, (0, .7, .7))
    y = lambda u: y0 + (chin[1] - y0) * u; o = np.array([0., 0, z])
    if not fine: ring([(0, y(.62), z + 9), (0, y(.50), z + 9)], [.42 * k, .5 * k], .85); ring([(0, y(.46), z + 9), (0, y(.24), z + 9)], [.10 * k, .16 * k], .9); ring([(0, y0 + .9, z + 9)], -.8 * k, 1.05, 1)
    else: ring([(0, y(.64), z + 9), (0, y(.52), z + 9)], [.05, .10], .45); ring([(-.8, y(.45), z + 9), (.8, y(.45), z + 9)], [.05, .05], .3); ring([(-1.2, y0 + .6, z + 9), (1.2, y0 + .6, z + 9)], [-.10, -.10], .6)
    return m
def shape(p):
    H, o, P, F, J, W, one, i = body(p); name = H['name']
    if H.get('neck') or name not in GIRTH: print(p, 'neck left alone'); return
    nk = st(.02, .7, W[:, [i('neck_01'), i('neck_02')]].sum(1)); g0 = round_neck(P, F, J, W, i); Q = P.copy(); a, b = J[i('neck_01')], J[i('head')]; n1 = one.max() + 1; E = np.sort(np.r_[one[F[:, :2]], one[F[:, 1:]], one[F[:, [2, 0]]]], 1); E = np.unique(E[E[:, 0] != E[:, 1]], axis=0); deg = np.maximum(np.bincount(E.ravel(), minlength=n1), 1)
    def soft(v, r): # evened out over the net of the skin
        c = np.zeros((n1,) + v.shape[1:]); c[one] = v
        for _ in range(r): s = np.zeros_like(c); np.add.at(s, E[:, 0], c[E[:, 1]]); np.add.at(s, E[:, 1], c[E[:, 0]]); c = .5 * c + .5 * s / (deg if c.ndim == 1 else deg[:, None])
        return c[one]
    y0 = J[i('clavicle_l')][1] + 3.6; nk = soft(nk * (1 - st(-1, 4, P[:, 2] - a[2]) * st(y0 + 3, y0 - 2, P[:, 1])), 14); # the throat runs down into the notch without a step
    back = P[(np.abs(P[:, 0]) < 1) & (np.abs(P[:, 1] - (a + b)[1] / 2) < 1.5)]; mid = (back[:, 2].min() + back[:, 2].max()) / 2; ax = unit(b - a); k = 1.
    for _ in range(6): k *= GIRTH[name] / round_neck(Q, F, J, W, i); c = np.c_[0 * P[:, 0], P[:, 1], mid + (P[:, 1] - (a + b)[1] / 2) * ax[2] / ax[1]]; Q = P + (P - c) * [1, 0, 1] * (nk * (k - 1))[:, None]
    m = strokes(Q, F, J, W, i, H['bones']); N = o['nor'] / 127.; d = m(Q, N) * (1 - W[:, [i('jaw')]].sum(1)) * st(.98, .6, W[:, i('head')]); d = np.clip(soft(d, 2), -1.1, .9); Q = Q + N * d[:, None]
    n = N + normals(Q, F, one) - normals(P, F, one); n = unit(n); t = np.linalg.norm(Q - P, axis=1) > .004; N[t] = n[t]; o['pos'] = np.round(Q / 100 / H['scale'] * 32767); o['nor'] = np.round(N * 127); H['neck'] = 1; write(p, H, o)
    print(p, 'girth %.1f -> %.1f cm, moved at most %.1f mm' % (g0, round_neck(Q, F, J, W, i), 10 * np.linalg.norm(Q - P, axis=1).max()))
def skin(name, O, bz):
    import cv2; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    H, o, P, F, J, W, one, i = body(bz); T = o['uv'] / 65535.; Nv = o['nor'] / 127.; sc = rs.EmbreeScene(); TriangleMesh(sc, np.c_[T, 0 * T[:, :1]].astype('f4'), F.astype('i4')); rd = lambda k: cv2.imread(f'{O}/skin_{name}_{k}.webp').astype(np.float32); C, N, M = rd('c'), rd('n'), rd('m'); S = len(N); blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
    xs, ys = np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S); q = sc.run(np.stack([xs, ys, 0 * xs + 1], -1).reshape(-1, 3).astype('f4'), np.tile(np.array([[0, 0, -1.]], 'f4'), (S * S, 1)), output=1); t = q['primID'].astype(int); ok = t >= 0; w = np.stack([1 - q['u'] - q['v'], q['u'], q['v']], 1)[ok]; f = F[t[ok]]
    def lay(a, e=0.): r = np.full((S * S, a.shape[1]), e, np.float32); r[ok] = (a[f] * w[..., None]).sum(1); return r.reshape(S, S, -1)
    X, Q = lay(P, -999), lay(Nv); nw = lay(W[:, [i('neck_01'), i('neck_02')]].sum(1)[:, None])[..., 0]; hd = lay(W[:, [i('head'), i('jaw')]].sum(1)[:, None])[..., 0]; okm = ok.reshape(S, S).astype(np.float32); hair = st(.72, .8, cv2.resize(M[..., 0], (S, S)) / 255)
    a = J[i('neck_01')]; y1 = J[i('head')][1]; back = np.degrees(np.abs(np.arctan2(X[..., 0], X[..., 2] - a[2] - (X[..., 1] - a[1]) * .3))); tx = np.median(np.linalg.norm(np.diff(X, axis=1), axis=2)[(nw[:, 1:] > .3) & (nw[:, :-1] > .3)]) # cm for each texel
    side = (st(.06, .5, nw) * st(62, 84, back) * st(y1 + 2, y1 - 1, X[..., 1]) * (1 - hair) * okm).astype(np.float32); side = blur(side, .3 / tx) * okm # creases and scratches, with the shade that the light of the scan left round them
    s4 = cv2.resize(side, C.shape[1::-1], interpolation=cv2.INTER_LINEAR)[..., None]; px = len(C) / S / tx; ok4 = cv2.resize(okm * (1 - hair).astype(np.float32), C.shape[1::-1], interpolation=cv2.INTER_LINEAR); lin = (C / 255) ** 2.2; even = lambda r: (lambda z: cv2.resize(blur(z(lin * ok4[..., None]), r * px / 4) / np.maximum(blur(z(ok4), r * px / 4), 1e-3)[..., None], C.shape[1::-1], interpolation=cv2.INTER_LINEAR))(lambda v: cv2.resize(v, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)); lo, wide = even(.35), even(2.2); fine = np.clip(lin / np.maximum(blur(lin, .06 * px), 1e-3), .85, 1.15); new = (lo * .35 + wide * .65) * fine; lin = lin + (new - lin) * s4
    # throat and nape were a shade darker or paler than the breast below them in broad patches: half of it goes
    ring = blur((st(.1, .6, nw) * (1 - hair) * okm).astype(np.float32), .4 / tx); lin = lin * (1 + (np.clip(wide / np.maximum(even(1.1), 1e-3), .8, 1.25) - 1) * (.5 * cv2.resize(ring, C.shape[1::-1]))[..., None])
    # face and breast come from different light, and on the dark man from different men: the neck goes from one to the other, not over a third colour
    big = lambda a: cv2.resize(a.astype(np.float32), C.shape[1::-1], interpolation=cv2.INTER_LINEAR); y = X[..., 1]; med = lambda z: np.median(lin[::2, ::2][(big(z)[::2, ::2] > .5)], 0); cheek = med((hd > .9) & (back < 70) & (y < y1 + 3) & (y > y1 - 4) & (hair < .1)); breast = med((nw < .1) & (hd < .1) & (back < 60) & (np.abs(X[..., 0]) < 12) & (y > a[1] - 9) & (y < a[1] - 2)); t = big(st(a[1], y1 + 1, y))[..., None]; lin = lin * (1 + ((breast * (1 - t) + cheek * t) / np.maximum(wide, 1e-3) - 1).clip(-.6, 1.2) * ({'m1': .75}.get(name, .3) * cv2.resize(ring, C.shape[1::-1]))[..., None]); print(name, 'cheek', cheek.round(3), 'breast', breast.round(3))
    m = strokes(P, F, J, W, i, H['bones'], {'m1': .8}.get(name, 1.), True); on = ok.reshape(S, S) & (X[..., 1] > a[1] - 9) & (hd < .9); h = np.zeros((S, S), np.float32); h[on] = m(X[on].astype(float), unit(Q[on].astype(float))); h = h * (1 - hd); h = blur(h, .06 / tx) / tx; gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 8; edge = cv2.erode(okm, np.ones((5, 5))); v = N[..., ::-1] / 127.5 - 1; v[..., :2] *= (1 - .75 * side)[..., None]; v[..., 0] -= gx * edge * 1.1; v[..., 1] += gy * edge * 1.1; v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6)
    fur = np.clip(-h * tx / .1, 0, 1); lin = lin * np.exp(-(cv2.resize(fur, C.shape[1::-1]) * .10)[..., None] * np.array([1.2, 1.05, .7], np.float32)); print(name, 'texel %.2f mm' % (tx * 10), 'slope at most %.2f' % np.abs(gx * edge).max())
    for k, z, r in (('c', np.clip(lin, 0, 1) ** (1 / 2.2) * 255, 91), ('n', (v[..., ::-1] + 1) * 127.5, 92)): cv2.imwrite(f'{O}/skin_{name}_{k}.webp', np.clip(z + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, r])
if __name__ == '__main__':
    if args[0] == 'skin': skin(*args[1:])
    else: [shape(p) for p in args]
