"""Bodies from the MakeHuman base mesh (CC0): shape, skeleton, skin weights, skinning. Metres, y up, facing +z."""
import json, os, re
import numpy as np
SRC = os.environ.get('MH', '/tmp/people/dl'); MH = f'{SRC}/mh/makehuman/data'; MPFB = f'{SRC}/mpfb2/src/mpfb/data'; WORK = os.environ.get('PEOPLE_WORK', '/tmp/folk'); CACHE = f'{WORK}/cache'; ASSETS = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../../assets/people')
FINGERS = [f'{f}_0{i}_{s}' for s in 'lr' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [f'{b}_{s}' for s in 'lr' for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')] + FINGERS
IDX = {b: i for i, b in enumerate(BONES)}

def _obj():
    v, vt, f, ft, g, grp = [], [], [], [], [], ''
    for l in open(f'{MH}/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': grp = p[1]
        elif p[0] == 'f':
            q = [x.split('/') for x in p[1:]]; f.append([int(x[0]) - 1 for x in q]); ft.append([int(x[1]) - 1 for x in q]); g.append(grp)
    return np.array(v), np.array(vt), np.array(f), np.array(ft), np.array(g)
V0, VT, F, FT, G = _obj()

def target(name):
    c = f'{CACHE}/{name.replace("/", "_")}.npz'
    if os.path.exists(c): z = np.load(c); return z['i'], z['d']
    a = [l.split() for l in open(f'{MH}/targets/{name}.target') if l.strip() and l[0] != '#']
    i = np.array([int(x[0]) for x in a], int); d = np.array([[float(y) for y in x[1:4]] for x in a]).reshape(-1, 3); np.savez(c, i=i, d=d); return i, d

def shape(gender='male', old=0.0, muscle=0.5, weight=0.5, height=0.5, prop=0.5, race=(0, 0, 1), detail={}, child=0.0):
    """muscle, weight, height, prop in 0..1 (0.5 average). race: african, asian, caucasian."""
    v = V0.copy(); g = gender
    def add(n, w):
        if abs(w) > 1e-4: i, d = target(n); v[i] += d * w
    def lohi(x, lo, mid, hi): return [(lo, max(0, 1 - 2 * x)), (mid, 1 - abs(2 * x - 1)), (hi, max(0, 2 * x - 1))]
    M, W = lohi(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'), lohi(weight, 'minweight', 'averageweight', 'maxweight')
    for age, wa in (('young', (1 - old) * (1 - child)), ('old', old), ('child', child)): # child 1: about ten years
        for r, wr in zip(('african', 'asian', 'caucasian'), race): add(f'macrodetails/{r}-{g}-{age}', wa * wr)
        for m, wm in M:
            for w, ww in W:
                k = wa * wm * ww; add(f'macrodetails/universal-{g}-{age}-{m}-{w}', k)
                add(f'macrodetails/height/{g}-{age}-{m}-{w}-{"max" if height > .5 else "min"}height', k * abs(2 * height - 1))
                add(f'macrodetails/proportions/{g}-{age}-{m}-{w}-{"ideal" if prop > .5 else "uncommon"}proportions', k * abs(2 * prop - 1))
    for n, w in detail.items():  # name with a slash; {} for both sides; 'a|b' for minus|plus
        lo, _, hi = n.partition('|'); t = (hi if w > 0 else lo) if hi else lo; w = abs(w)
        for s in (('l', 'r') if '{}' in t else ('',)): add(t.replace('{}', s), w)
    v *= 0.1; v[:, 1] -= v[:13380, 1].min(); return v

RIG = json.load(open(f'{MPFB}/rigs/standard/rig.game_engine.json')); GR = json.load(open(f'{MPFB}/mesh_metadata/basemesh_vertex_groups.json'))
PARENT = [IDX.get(RIG[b]['parent'], -1) for b in BONES]
def joints(v):
    """Head and tail of every bone."""
    def at(e):
        s = e['strategy']
        if s == 'CUBE': a, b = GR[e['cube_name']][0]; return v[a:b + 1].mean(0)
        if s == 'VERTEX': return v[e['vertex_index']]
        if s == 'MEAN': return v[e['vertex_indices']].mean(0)
        raise ValueError(s)
    return np.array([at(RIG[b]['head']) for b in BONES]), np.array([at(RIG[b]['tail']) for b in BONES])

def weights():
    w = json.load(open(f'{MPFB}/rigs/standard/weights.game_engine.json'))['weights']; W = np.zeros((len(V0), len(BONES)))
    for b, l in w.items():
        if b in IDX:
            for i, x in l: W[i, IDX[b]] += x
    s = W.sum(1); W[s > 0] /= s[s > 0, None]; W[s == 0, 0] = 1; return W
W = weights()

def tris(groups=('body',)):
    m = np.isin(G, groups); q, t = F[m], FT[m]; return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), np.concatenate([t[:, [0, 1, 2]], t[:, [0, 2, 3]]])
def normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.zeros_like(v)
    for k in range(3): np.add.at(o, f[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)

# ---- poses. A pose gives each bone a rotation in world axes, relative to the rest pose and to its parent:
# R_world[b] = R_world[parent] @ rot[b]. Rotation axes are the model's own x (left +), y (up), z (front).
def rx(a): a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def about(axis, a): a = np.radians(a); k = np.asarray(axis, float) / np.linalg.norm(axis); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); d = a @ b
    if np.linalg.norm(c) < 1e-8: return np.eye(3)
    return about(c, np.degrees(np.arctan2(np.linalg.norm(c), d)))
def matrices(J, rot, root=(0, 0, 0)):
    """Skinning matrices 3x4 from the rest pose. rot: {bone: 3x3 relative to parent}."""
    n = len(BONES); R = np.zeros((n, 3, 3)); P = np.zeros((n, 3))
    for i, b in enumerate(BONES):
        r = rot.get(b, np.eye(3)); p = PARENT[i]
        if p < 0: R[i] = r; P[i] = J[i] + root
        else: R[i] = R[p] @ r; P[i] = P[p] + R[p] @ (J[i] - J[p])
    return np.concatenate([R, (P - np.einsum('nij,nj->ni', R, J))[:, :, None]], 2)
def skin(v, w, M): return np.einsum('vb,bij,vj->vi', w, M[:, :, :3], v, optimize=True) + w @ M[:, :, 3]
def unskin(v, w, M):
    A = np.einsum('vb,bij->vij', w, M); return np.linalg.solve(A[:, :, :3], (v - A[:, :, 3])[:, :, None])[:, :, 0]
