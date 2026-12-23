"""The body the kit is fitted to. Everything that depends on the man goes through here: swap BODY, or give another body.npz, and the kit follows.
body.npz holds v (n,3), f (m,3), J (bones,3 heads), T (tails), W (n,bones), names. Metres, y up, facing +z, his left is +x."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.environ.get('KIT_WORK', '/tmp/kit/work'); os.makedirs(WORK, exist_ok=True)
def _make(name, path):
    sys.path.insert(0, f'{HERE}/../people'); import body as B, cast; v = cast.body(name); f, _ = B.tris(('body',)); J, T = B.joints(v); n = f.max() + 1
    np.savez(path, v=v[:n], f=f, J=J, T=T, W=B.weights()[:n], names=np.array(B.BONES), parent=np.array(B.PARENT))
def load(name='murmillo'):
    p = os.environ.get('KIT_BODY') or f'{WORK}/body_{name}.npz'
    if not os.path.exists(p): _make(name, p)
    return Body(np.load(p))
class Body:
    def __init__(s, z):
        s.v, s.f, s.J, s.T, s.W, s.names, s.parent = [z[k] for k in ('v', 'f', 'J', 'T', 'W', 'names', 'parent')]; s.names = [str(x) for x in s.names]; s.ix = {b: i for i, b in enumerate(s.names)}
        # all bones, with those that share the twist of a limb: what lies close on the skin has to turn as the skin does
        s.names2, s.J2, s.parent2, s.W2, s.up2 = s.names, s.J, s.parent, s.W, np.arange(len(s.names))
        if 'W2' in z: s.names2 = [str(x) for x in z['names2']]; s.J2, s.parent2, s.W2 = z['J2'], z['parent2'], z['W2']; s.up2 = np.array([s.ix[n if n in s.ix else s.names2[s.parent2[i]]] for i, n in enumerate(s.names2)])
        n = np.cross(s.v[s.f[:, 1]] - s.v[s.f[:, 0]], s.v[s.f[:, 2]] - s.v[s.f[:, 0]]); N = np.zeros_like(s.v); [np.add.at(N, s.f[:, k], n) for k in range(3)]; s.n = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        from scipy.spatial import cKDTree; s.tree = cKDTree(s.v); s.head = s.measure()
    def posed(s, v): # the same man in another pose; his joints stay where they were
        import copy; from scipy.spatial import cKDTree; o = copy.copy(s); o.v = v; n = np.cross(v[s.f[:, 1]] - v[s.f[:, 0]], v[s.f[:, 2]] - v[s.f[:, 0]]); N = np.zeros_like(v); [np.add.at(N, s.f[:, k], n) for k in range(3)]; o.n = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); o.tree = cKDTree(v); return o
    def j(s, b): return s.J[s.ix[b]]
    def tail(s, b): return s.T[s.ix[b]]
    def scene(s, mask=None):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        sc = rs.EmbreeScene(); f = s.f if mask is None else s.f[mask[s.f].all(1)]; TriangleMesh(sc, s.v.astype('f4'), f.astype('i4')); return sc
    def ray(s, o, d, mask=None, far=1.):
        """Distance along d (unit) from o to the FARTHEST skin crossing below far: the outside of the limb as seen from its axis."""
        sc = s.scene(mask); o = np.asarray(o, 'f4').reshape(-1, 3) + np.asarray(d, 'f4').reshape(-1, 3) * far; t = sc.run(o, -np.asarray(d, 'f4').reshape(-1, 3), query='DISTANCE'); return np.where(t < far, far - t, np.nan)
    def measure(s):
        """Size of the skull: half width, front and back from its centre, crown, chin, eyes."""
        h = s.W[:, s.ix['head']] > .7; v = s.v[h]; top = v[:, 1].max(); o = lambda y, d: s.ray([[0, y, zc]], [d], h)[0]; zc = s.j('head')[2] + .02
        # the nose is the point farthest forward; the chin the lowest skin in front
        nose = v[np.argmax(v[:, 2])]; ey = nose[1] + .04; fr = v[(np.abs(v[:, 0]) < .012) & (v[:, 2] > nose[2] - .05)]; chin = fr[np.argmin(fr[:, 1])]; up = v[v[:, 1] > ey + .015]
        cz = (up[:, 2].max() + up[:, 2].min()) / 2; return dict(c=np.array([0, ey + .022, cz]), rx=np.abs(up[:, 0]).max(), zf=up[:, 2].max() - cz, zb=cz - up[:, 2].min(), top=top - ey - .022, nose=nose, chin=chin, eye=ey)
    def weights(s, p, bones=None, k=6, all=False):
        """Skin weights for points near the skin, limited to some bones."""
        d, i = s.tree.query(p, k=k); w = 1 / (d + .004) ** 2; w /= w.sum(1, keepdims=True); W = np.einsum('ij,ijk->ik', w, (s.W2 if all else s.W)[i])
        if bones is not None: m = np.array([any(b.startswith(q) for q in bones) for b in s.names]); W = W * m; z = W.sum(1) < 1e-6; W[z] = 0; W[z, s.ix[bones[0]]] = 1
        o = np.argsort(-W, 1); np.put_along_axis(W, o[:, 4:], 0, 1); return W / W.sum(1, keepdims=True)
    def wide(s, W): # weights of the plain bones, as columns among all bones
        if W.shape[1] == len(s.names2): return W
        o = np.zeros((len(W), len(s.names2))); o[:, [s.names2.index(n) for n in s.names]] = W; return o
    def sleeve(s, side, bones, ns=80, na=48, smooth=1.2):
        """Radius of a limb about a bent axis through its joints: axis points C(ns,3), frames E1 E2, radius R(ns,na), length S."""
        from scipy.ndimage import gaussian_filter; ch = np.array([s.j(f'{b}_{side}') for b in bones]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ch, axis=0), axis=1))]); S = np.linspace(0, L[-1], ns)
        from scipy.interpolate import PchipInterpolator as P; C = np.stack([P(L, ch[:, i])(S) for i in range(3)], 1); from scipy.ndimage import gaussian_filter1d; C = gaussian_filter1d(C, ns / 30, axis=0, mode='nearest'); t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
        E1 = np.cross(t, np.cross([0, 0, 1.], t)) * 1; E1 = np.array([0, 0, 1.]) - t * t[:, 2:3]; E1 /= np.linalg.norm(E1, axis=1, keepdims=True); E2 = np.cross(t, E1); a = np.linspace(0, 2 * np.pi, na, endpoint=False)
        m = s.W[:, [i for i, b in enumerate(s.names) if b.endswith('_' + side) and not b.startswith('clav')]].sum(1) > .5; d = np.cos(a)[None, :, None] * E1[:, None] + np.sin(a)[None, :, None] * E2[:, None]; o = np.repeat(C[:, None], na, 1); R = s.ray(o.reshape(-1, 3), d.reshape(-1, 3), m, .16).reshape(ns, na)
        med = np.nanmedian(R, 1, keepdims=True); R = np.where(np.isnan(R), med, R); R = gaussian_filter(R, smooth, mode=('nearest', 'wrap')); return dict(C=C, E1=E1, E2=E2, t=t, R=R, S=S, L=L, a=a)
if __name__ == '__main__':
    b = load(); print({k: np.round(v, 3) for k, v in b.head.items()}); print('height', b.v[:, 1].max()); [print(n, np.round(b.j(n), 3)) for n in b.names if n[-2:] != '_r' and not n[-4:-2] in ('01', '02', '03')]
    for q in (('upperarm', 'lowerarm', 'hand'), ('thigh', 'calf', 'foot')): z = b.sleeve('l', q); print(q, np.round(z['L'], 3), np.round(z['R'].mean(1)[::8], 3))
