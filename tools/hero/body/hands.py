"""Hands that hold something. python hands.py body.bin.z ...   men.sh runs it after body.py; a body that has been through it is left alone.
In the game nearly every hand is a fist round a haft. Bent by the bones alone, the knuckles folded into sharp corners and the roots of the fingers caved in, on a net of points 4 to 9 mm apart.
Here the long edges of the hands are cut in two, the hand is closed as Fist in src/hero.js closes it (FIST: turns of its bones on the hilt of a sword, right hand), the skin near the joints is let
go and comes to rest like flesh, each patch as little bent and stretched as it can be (as-rigid-as-possible), and the shape is then taken back to the open hand with the very weights the game uses."""
import sys, json, zlib, struct, numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import splu
FIST = {'index_01': [.1985, .2054, .4188, .862], 'index_02': [.2361, .3653, .6306, .6428], 'index_03': [.0878, .1358, .2344, .9586], 'middle_01': [.1781, .2312, .567, .7703], 'middle_02': [.1759, .2895, .5626, .7542], 'middle_03': [.134, .2204, .4283, .866], 'ring_01': [.1131, .1393, .5793, .7951], 'ring_02': [.11, .2224, .573, .7811], 'ring_03': [.0881, .1781, .4588, .866], 'pinky_01': [.0699, .0107, .452, .8892], 'pinky_02': [.1155, .2356, .6129, .7453], 'pinky_03': [.061, .1243, .3233, .9361], 'thumb_01': [.0818, .5677, -.3647, .7335], 'thumb_02': [.3659, -.2872, .2191, .8577], 'thumb_03': [.3983, -.3126, .2385, .8287]}
LONG, MOST = .0046, .0055  # metres: edges longer than this are cut; as far as a point may move
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def mat(q): x, y, z, w = np.array(q) / np.linalg.norm(q); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def read(p):
    d = zlib.decompress(open(p, 'rb').read()); n = struct.unpack('<I', d[:4])[0]; H = json.loads(d[4:4 + n]); b = d[4 + n:]; o = {}
    for k, a in H['arrays'].items(): q = np.frombuffer(b, a['t'], a['n'] * a['c'], a['at']).reshape(a['c'], -1); o[k] = (np.cumsum(q.astype(np.int64), axis=1).astype(a['t']) if a['d'] else q).T
    return H, o
def write(p, H, o):
    B = bytearray()
    for k, a in H['arrays'].items():
        q = np.ascontiguousarray(o[k].astype(a['t'])).reshape(-1, a['c']).T; q = np.diff(q.astype(np.int64), axis=1, prepend=0).astype(a['t']) if a['d'] else q
        while len(B) % 4: B.append(0)
        a.update(at=len(B), n=q.shape[1]); B.extend(q.tobytes())
    h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(p, 'wb').write(zlib.compress(struct.pack('<I', len(h)) + h + bytes(B), 9))
def normals(P, F, one): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros((one.max() + 1, 3)); [np.add.at(N, one[F[:, k]], n) for k in range(3)]; return unit(N)[one]
def split(F, P, N, long): # each long edge is cut once, on the curve of the surface
    e = np.unique(np.sort(np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]], 1), axis=0); e = e[(np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) > long) & near[e].all(1)]; a, b = e.T; m = (P[a] + P[b]) / 2; pr = lambda p, n: m - ((m - p) * n).sum(1)[:, None] * n; m = m * .25 + .375 * (pr(P[a], N[a]) + pr(P[b], N[b])); k = {(int(x), int(y)): len(P) + i for i, (x, y) in enumerate(e)}; g = lambda x, y: k.get((min(x, y), max(x, y)), -1); o = []
    for a_, b_, c_ in F.tolist():
        x, y, z = g(a_, b_), g(b_, c_), g(c_, a_); n = (x >= 0) + (y >= 0) + (z >= 0)
        if n == 0: o.append((a_, b_, c_)); continue
        if n == 3: o += [(a_, x, z), (x, b_, y), (z, y, c_), (x, y, z)]; continue
        while not (x >= 0 and (n == 1 or y >= 0)): a_, b_, c_, x, y, z = b_, c_, a_, y, z, x
        o += [(a_, x, c_), (x, b_, c_)] if n == 1 else [(x, b_, y), (a_, x, y), (a_, y, c_)]
    return np.array(o), e, m
def elastic(R, P, F, free, times=30): # R: at rest, P: bent by the bones. The points of free look for the place where the patches round them are least bent
    e = np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]]; o = np.r_[F[:, 2], F[:, 0], F[:, 1]]; u, v = R[e[:, 0]] - R[o], R[e[:, 1]] - R[o]; c = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12), .05, 5) / 2; n = len(R); W = sp.coo_matrix((np.r_[c, c], (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); L = (sp.diags(np.asarray(W.sum(1)).ravel()) - W).tocsc(); i = np.where(free)[0]; f = np.where(~free)[0]; S = splu(L[i][:, i].tocsc()); Lf = L[i][:, f]; W = W.tocoo(); a, b, w = W.row, W.col, W.data; X = P.copy(); r = R[a] - R[b]
    for _ in range(times):
        x = X[a] - X[b]; C = np.zeros((n, 3, 3)); np.add.at(C, a, w[:, None, None] * r[:, :, None] * x[:, None, :]); U, _, V = np.linalg.svd(C); Q = V.transpose(0, 2, 1) @ U.transpose(0, 2, 1); bad = np.linalg.det(Q) < 0; V[bad, 2] *= -1; Q = V.transpose(0, 2, 1) @ U.transpose(0, 2, 1); g = np.zeros((n, 3)); np.add.at(g, a, w[:, None] * .5 * np.einsum('ijk,ik->ij', Q[a] + Q[b], r)); X[i] = S.solve(g[i] - Lf @ X[f])
    return X
for p in sys.argv[1:]:
    H, o = read(p)
    if H.get('hands'): print(p, 'has its hands already'); continue
    B = H['bones']; J = np.array(H['joint']); par = H['parent']; k = H['scale'] / 32767; P = o['pos'] * k; F = o['index'].reshape(-1, 3).astype(int); N = o['nor'] / 127.; T = o['uv'] / 65535; n0, f0 = len(P), len(F); W = np.zeros((n0, len(B))); np.add.at(W, (np.arange(n0)[:, None], o['bone'].astype(int)), o['share'] / 255.)
    near = W[:, [i for i, b in enumerate(B) if b.split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]].sum(1) > .5; F, e, m = split(F, P, N, LONG); half = lambda A: np.r_[A, (A[e[:, 0]] + A[e[:, 1]]) / 2]; P = np.r_[P, m]; N = unit(half(N)); T = half(T); W = half(W)
    q = np.argsort(-W, 1)[:, :4]; s = np.take_along_axis(W, q, 1); s = np.round(s / s.sum(1, keepdims=True) * 255); s[:, 0] += 255 - s.sum(1); W = np.zeros_like(W); np.add.at(W, (np.arange(len(P))[:, None], q), s / 255); one = np.unique(np.round(P * 5e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); far = 0
    for sd in 'lr':
        M = np.tile(np.eye(4), (len(B), 1, 1))
        for i, b in enumerate(B):
            if par[i] >= 0: M[i] = M[par[i]]
            if b[:-2] in FIST and b.endswith(sd): x, y, z, w = FIST[b[:-2]]; R = mat([x, y, z, w] if sd == 'r' else [x, -y, -z, w]); L = np.eye(4); L[:3, :3] = R; L[:3, 3] = J[i] - R @ J[i]; M[i] = M[i] @ L
        own = [i for i, b in enumerate(B) if b.endswith('_' + sd) and b.split('_')[0] in ('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')]; h = W[:, own].sum(1) > .5; f = F[h[F].all(1)]; ids = np.unique(one[f]); back = np.full(one.max() + 1, -1); back[ids] = np.arange(len(ids)); rep = np.zeros(len(ids), int); hv = np.where(h & (back[one] >= 0))[0]; rep[back[one[hv]]] = hv; g = back[one[f]]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        X = np.einsum('ij,jkl->ikl', W[rep], M); A, t = X[:, :3, :3], X[:, :3, 3]; R = P[rep]; D = np.einsum('ikl,il->ik', A, R) + t; free = W[rep].max(1) < .965; rim = np.zeros(len(ids), bool); c = np.unique(np.sort(np.r_[g[:, :2], g[:, 1:], g[:, [2, 0]]], 1), axis=0, return_counts=True); rim[c[0][c[1] == 1]] = True; free &= ~rim; Y = elastic(R, D, g, free); inv = np.linalg.inv(A); d = np.einsum('ikl,il->ik', inv, Y - t) - R; l = np.linalg.norm(d, axis=1, keepdims=True); d = d * MOST * np.tanh(l / MOST) / np.maximum(l, 1e-9); far = max(far, l.max()); R2 = R + d; P[hv] = R2[back[one[hv]]]
        D2 = np.einsum('ikl,il->ik', A, R2) + t; n_ = np.cross(D2[g[:, 1]] - D2[g[:, 0]], D2[g[:, 2]] - D2[g[:, 0]]); Nn = np.zeros_like(D2); [np.add.at(Nn, g[:, k_], n_) for k_ in range(3)]; Nn = unit(np.einsum('ikl,il->ik', inv, unit(Nn))); u = hv[~rim[back[one[hv]]]]; N[u] = Nn[back[one[u]]] # lit as the fist is shaped
    o.update(pos=np.round(P / k), nor=np.round(N * 127), uv=np.round(T * 65535), bone=q, share=s, index=F.reshape(-1, H['arrays']['index']['c'])); H['hands'] = 1; write(p, H, o); print(p, 'points', n0, '->', len(P), 'triangles', f0, '->', len(F), 'moved at most %.1f mm' % (far * 1000), flush=True)
