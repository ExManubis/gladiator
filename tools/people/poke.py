"""Looks for skin that comes through the clothes, in every clip. usage: poke.py [-v] [outfit ...]
A point of the skin counts when cloth covers it in the rest pose, and in the clip it stands outside with the cloth close behind it."""
import sys, os, json, zlib, subprocess, numpy as np
import body as B; from body import BONES, IDX
from embreex import rtcore_scene; from embreex.mesh_construction import TriangleMesh
HERE = os.path.dirname(os.path.abspath(__file__)); SCALE = 2.6
def load(name, lod, m):
    b = zlib.decompress(open(f'{B.ASSETS}/{name}_{lod}.bin', 'rb').read()); n, t = m['lods'][lod]['verts'], m['lods'][lod]['tris']; o = 0
    def rd(T, k): nonlocal o; a = np.frombuffer(b, T, k, o); o += k * a.itemsize; return np.cumsum(a, dtype=T)
    p = np.stack([rd(np.int16, n) for _ in range(6)], 1) / 32767 * SCALE; [rd(np.int8, n) for _ in range(6)]; [rd(np.uint16, n) for _ in range(2)]; bo = np.stack([rd(np.uint8, n) for _ in range(4)], 1).astype(int); w = np.stack([rd(np.uint8, n) for _ in range(4)], 1) / 255; reg = rd(np.uint8, n); card = rd(np.uint8, n); [rd(np.uint8, n) for _ in range(2)]; [rd(np.int16, n) for _ in range(8)]; return p[:, :3], p[:, 3:], bo, w, reg, card, rd(np.uint16, t * 3).reshape(-1, 3).astype(int)
def pose(a, b, bo, w, M, s, sink=None):
    x = a * (1 - s) + b * s
    if sink is not None: x = x - sink * 4 * s * (1 - s)
    return np.einsum('nk,nkij,nj->ni', w, M[bo], np.c_[x, np.ones(len(x))])
def rays(P, D, X, f, far): R = rtcore_scene.EmbreeScene(); TriangleMesh(R, (X[f] * 100).astype(np.float32)); return R.run((P * 100).astype(np.float32), D.astype(np.float32), dists=np.full(len(P), far * 100, np.float32), query='OCCLUDED') >= 0
def test(m, lod='hero', per=6):
    a, b, bo, w, reg, card, f = load(m['name'], lod, m); fr = reg[f[:, 0]]; skin = f[(fr == 0) & (card[f[:, 0]] == 0)]; cloth = f[np.isin(fr, (2, 3, 4)) & (card[f[:, 0]] == 0)]; vs = np.unique(skin); mp = np.full(len(a), -1); mp[vs] = np.arange(len(vs)); g = mp[skin]
    fing = np.isin(bo[vs, 0], [IDX[q] for q in IDX if q.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'head', 'neck', 'foot', 'ball'))]); clips = json.loads(subprocess.run(['node', f'{HERE}/clip_all.mjs'], input=json.dumps(dict(joints=m['joints'], toga=m['toga'], cloak=m['cloak'], shield=m['shield'], pole=m['pole'], wide=m.get('wide', False), seated=m['seated'], seatUp=m['seatUp'], per=per)), capture_output=True, text=True, check=True).stdout); res = {}
    if not len(cloth): return {}
    hip = m['joints'][0][1]; st = lambda x, p, q: (lambda t: t * t * (3 - 2 * t))(np.clip((x - p) / (q - p), 0, 1)); sink = np.zeros_like(a); nr = B.normals(a[vs], g); sink[vs] = nr * (.035 * st(a[vs, 1], .12, .2) * st(a[vs, 1], hip * 1.02, hip * .9))[:, None] # as in people.js, RISE
    def one(M, s): X = pose(a, b, bo, w, np.array(M).reshape(-1, 3, 4), s, sink); N = B.normals(X[vs], g); return X, N
    X, N = one(*clips['sit_idle' if m['seated'] else 'stand_idle'][0]); cov = rays(X[vs] + N * .001, N, X, cloth, .08) & ~fing
    for c, fs in clips.items():
        k = 0; ids = []
        for M, s in fs: X, N = one(M, s); out = cov & ~rays(X[vs] + N * .0005, N, X, cloth, .12) & rays(X[vs], -N, X, cloth, .045); ar = np.linalg.norm(np.cross(X[skin[:, 1]] - X[skin[:, 0]], X[skin[:, 2]] - X[skin[:, 0]]), axis=1) / 2; q = ar[out[g].all(1)].sum() * 1e4; ids.append((q, out)); k = max(k, q)
        j = int(np.argmax([q for q, _ in ids])); bn = np.bincount(bo[vs[ids[j][1]], 0], minlength=len(BONES)); res[c] = (round(k, 1), [BONES[i] for i in np.argsort(-bn)[:2] if bn[i]])
    return res
if __name__ == '__main__':
    P = json.load(open(f'{B.ASSETS}/people.json'))['outfits']; want = [x for x in sys.argv[1:] if x[0] != '-']; bad = 0
    for m in P:
        if want and m['name'] not in want: continue
        r = test(m); q = {c: v for c, v in r.items() if v[0] > 3}; bad += len(q); print(f"{m['name']:12s} worst {max([v[0] for v in r.values()] or [0]):6.1f} cm2 ", ' '.join(f'{c}:{v[0]}({",".join(v[1])})' for c, v in (r if '-v' in sys.argv else q).items()), flush=True)
    print('clips with more than 3 cm2 of skin through the cloth:', bad)
