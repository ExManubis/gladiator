"""Puts one figure together: body, hair, dress, shoes and gear -> levels of detail, one texture sheet, binary file."""
import sys, os, json, pickle, zlib, time
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import body as B, geo, hair as H, cast, lay as layers, head as Hd, mhx
from body import *
SKIN, HAIR, CLOTH1, CLOTH2, PLAIN, EYE = range(6)
def srgb(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def enc(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
UVM = {}
def mask(n):
    if n not in UVM: UVM[n] = np.asarray(Image.open(f'{MPFB}/textures/mpfb_{n}.jpg').convert('L'), np.float32) / 255
    return UVM[n]
def sample(n, uv): m = mask(n); h, w = m.shape; x = np.clip(uv[:, 0] * w - .5, 0, w - 1.001); y = np.clip((1 - uv[:, 1]) * h - .5, 0, h - 1.001); i, j = y.astype(int), x.astype(int); a, b = y - i, x - j; return m[i, j] * (1 - a) * (1 - b) + m[i, j + 1] * (1 - a) * b + m[i + 1, j] * a * (1 - b) + m[i + 1, j + 1] * a * b
def comps(f, n): e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]

class Figure:
    def __init__(s, name): s.name = name; s.o = dict(a=[], b=[], w=[], uv=[], reg=[], kind=[], x=[], weld=[], dens=[], mo=[]); s.f = []; s.n = 0; s.nw = 0; s.kinds = []; s.fk = []
    def add(s, kind, a, f, w, uv, reg, dens=1., b=None, x=None, weld=None, imp=1., mo=None):
        """a, b: rest positions for standing and seated. uv in metres. x: four free values for painting."""
        n = len(a); o = s.o; k = len(s.kinds); s.kinds.append((kind, imp)); o['a'].append(a); o['b'].append(a if b is None else b); o['w'].append(w); o['mo'].append(np.zeros((n, 9)) if mo is None else mo); o['uv'].append(uv); o['reg'].append(np.full(n, reg)); o['kind'].append(np.full(n, k)); X = np.zeros((n, 4)); X[:, :0 if x is None else x.shape[1]] = 0 if x is None else x; o['x'].append(X); weld = geo.weld_ids(a) if weld is None else weld; o['weld'].append(weld + s.nw); s.nw += weld.max() + 1; o['dens'].append(np.broadcast_to(np.asarray(dens, float), (n,)).copy()); s.f.append(f + s.n); s.n += n; return s.n - n, s.n
    def close(s):
        for k, v in s.o.items(): setattr(s, k, np.concatenate(v))
        s.f = np.concatenate(s.f)

def nearest_weights(p, body_p, bw, k=8, fingers=False):
    w = bw.copy()
    if not fingers:
        for q in 'lr': w[:, IDX[f'hand_{q}']] += w[:, [IDX[f] for f in FINGERS if f[-1] == q]].sum(1)
        w[:, [IDX[f] for f in FINGERS]] = 0
    d, i = cKDTree(body_p).query(p, k=k); g = 1 / (d + .01); g /= g.sum(1, keepdims=True); return np.einsum('pk,pkb->pb', g, w[i])
def spread_weights(w, f, it): # soften over the cloth
    n = len(w); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); d = np.maximum(1, np.asarray(A.sum(1)))
    for _ in range(it): w = .4 * w + .6 * (A @ w) / d
    return w / w.sum(1, keepdims=True)
def unskin_n(n, w, M): A = np.einsum('vb,bij->vij', w, M[:, :, :3]); r = np.linalg.solve(A, n[:, :, None])[:, :, 0]; return r / np.maximum(1e-9, np.linalg.norm(r, axis=1, keepdims=True))
def covered(P, N, X, f, reach=.15, back=.012): # is there cloth over each point? back: also finds cloth the point has come through
    back = np.broadcast_to(np.asarray(back, float), (len(P),))[:, None]
    from embreex import rtcore_scene; from embreex.mesh_construction import TriangleMesh
    R = rtcore_scene.EmbreeScene(); TriangleMesh(R, (X[f] * 100).astype(np.float32)); return (R.run(((P - N * back) * 100).astype(np.float32), N.astype(np.float32), dists=((back[:, 0] + reach) * 100).astype(np.float32), query='OCCLUDED') >= 0).astype(float)
def tube(path, r, nv=8, closed=True, flat=1.):
    """Sweep a round (or flattened) section along a path. flat < 1 makes a strap lying on the surface normal N."""
    n = len(path); t = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    if not closed: t[0] = path[1] - path[0]; t[-1] = path[-1] - path[-2]
    t /= np.linalg.norm(t, axis=1, keepdims=True); c = path.mean(0); u = path - c; u -= (u * t).sum(1, keepdims=True) * t; u /= np.maximum(1e-9, np.linalg.norm(u, axis=1, keepdims=True)); v = np.cross(t, u); V = np.linspace(0, 2 * np.pi, nv + 1); m = n + 1 if closed else n; P = []; UV = []; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([path, path[:1]]), axis=0), axis=1))])
    for i in range(m):
        k = i % n
        for a in V: P.append(path[k] + u[k] * np.cos(a) * r * flat + v[k] * np.sin(a) * r); UV.append((a / (2 * np.pi) * r * 6, L[i]))
    i = np.arange(m * (nv + 1)).reshape(m, nv + 1); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); return np.array(P), np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]), np.array(UV)

LOOK = {  # skin (sRGB), hair colour, hair style, receding, beard, stubble, shoe, colours of the cloth parts, options
 'senator1': ('#c08a68', '#8d8780', 'men', .8, 0, .5, 'calceus_red', dict(tunic='#ddd3bf', toga='#ddd3bf', sinus='#ddd3bf'), dict(clavus='broad')),
 'senator2': ('#bd8462', '#4a3c30', 'men', .3, 0, .6, 'calceus_red', dict(tunic='#ddd3bf', toga='#ddd3bf', sinus='#ddd3bf'), dict(clavus='broad', border=True)),
 'knight1': ('#ba8260', '#2c211a', 'men', .1, 0, .6, 'calceus', dict(tunic='#dbd0ba', toga='#dbd0ba', sinus='#dbd0ba'), dict(clavus='narrow')),
 'citizen1': ('#be8a66', '#2a1e16', 'curly', 0, 0, .35, 'calceus', dict(tunic='#d8c9ae', toga='#d8ccb4', sinus='#d8ccb4'), {}), 'citizen2': ('#c48c6a', '#3a2c22', 'men', .5, 0, .6, 'calceus', dict(tunic='#dccdb0', toga='#d6cab2', sinus='#d6cab2'), {}),
 'citizen3': ('#bf8b6b', '#c9c4bb', 'men', 1., 0, .4, 'calceus', dict(tunic='#d9ccb4', toga='#d5cab4', sinus='#d5cab4'), {}), 'citizen4': ('#9a6846', '#1b1410', 'curly', 0, 0, .5, 'calceus', dict(tunic='#d6b98a', toga='#d9ceb8', sinus='#d9ceb8'), {}), 'citizen5': ('#b07a56', '#1d1511', 'curly', .1, 1.2, .8, 'sandal', dict(tunic='#d9cdb5', toga='#c9b48c', sinus='#c9b48c'), {}),
 'poor1': ('#b27c58', '#30241b', 'men', 0, 0, .9, 'sandal', dict(tunic='#a58e6c', cloak='#3b2f28'), dict(tan=.8, grime=.7)), 'poor2': ('#b47e5c', '#7b7168', 'men', .7, .8, 1., 'boot', dict(tunic='#8f7a5e', cloak='#4a3a2c'), dict(tan=.7, grime=.8)), 'poor3': ('#5d3d2a', '#100c0a', 'curly', 0, 0, .3, 'sandal', dict(tunic='#b9a27c'), dict(grime=.5)), 'poor4': ('#cf9c7c', '#8a6238', 'men', 0, 1.1, .6, 'boot', dict(tunic='#8c7a62'), dict(tan=.4, grime=.5, eye='grey')),
 'lady1': ('#d3a180', '#3a2417', 'flavian', 0, 0, 0, 'soft', dict(tunic='#efe3c8', stola='#9c4a3a', palla='#d8b05a'), dict(border2=True)), 'lady2': ('#cf9a78', '#54402f', 'flavian', 0, 0, 0, 'soft', dict(tunic='#eee5d2', stola='#6d3f63', palla='#5e7a86'), dict(border2=True)),
 'woman1': ('#c8926e', '#2d1e15', 'women', 0, 0, 0, 'soft', dict(tunic='#c9805a', stola='#c9805a', palla='#d9c8a4'), {}), 'woman2': ('#a06c4a', '#1c1410', 'women', 0, 0, 0, 'sandal', dict(tunic='#7c8f6a'), {}), 'woman3': ('#c08c6c', '#b4aea6', 'women', 0, 0, 0, 'soft', dict(tunic='#a8977c', stola='#a8977c', palla='#5a4a42'), dict(eye='brown')),
 'sailor': ('#a87450', '#211812', 'curly', 0, .7, .9, 'bare', dict(tunic='#6f8796'), dict(tan=1., grime=.3)), 'attendant': ('#ba8460', '#2b1f17', 'men', 0, 0, .4, 'sandal', dict(tunic='#e6dcc6'), {}), 'musician': ('#96643f', '#1b1410', 'curly', .1, 0, .6, 'sandal', dict(tunic='#e2d3b4'), dict(clavus='narrow')),
 'referee': ('#b98060', '#5a4c40', 'men', .4, 0, .6, 'boot', dict(tunic='#ddd4c0'), dict(clavus='referee')),
 'emperor': ('#c48a66', '#4a3423', 'men', .75, 0, .35, 'calceus_red', dict(tunic='#d9cdb8', toga='#4f1b34', sinus='#4f1b34', fall='#4f1b34'), dict(clavus='broad', border='gold', wreath=1)), 'praetorian': ('#ba8058', '#33261b', 'men', .1, 0, .7, 'boot', dict(tunic='#cfc4ae', cloak='#6e4a30'), {}),
 'vestal': ('#d0a080', '#3b2a1f', 'women', 0, 0, 0, 'soft', dict(tunic='#ddd5c4', stola='#dcd3c1', sinus='#ded6c6', fall='#ded6c6', veil='#e0d9ca'), dict(veil=1)), 'boy1': ('#cc9672', '#4a3324', 'men', 0, 0, 0, 'calceus', dict(tunic='#d9ceb8', toga='#dbd1bd', sinus='#dbd1bd'), dict(border=True)), 'boy2': ('#c08a64', '#2b1e16', 'men', 0, 0, 0, 'calceus', dict(tunic='#d9ceb8', toga='#d8cdb7', sinus='#d8cdb7'), dict(border=True)),
 'murmillo': ('#bd8159', '#5f4426', 'men', 0, 0, .7, 'bare', dict(kilt='#7c3226'), dict(oil=1)), 'thraex': ('#a86c47', '#261b14', 'men', 0, 0, .7, 'bare', dict(kilt='#e6dcc4'), dict(oil=1)), 'secutor': ('#ae744e', '#2b1f17', 'men', 0, 0, .8, 'bare', dict(kilt='#4a6078'), dict(oil=1)),
 'retiarius': ('#ac7650', '#1b1410', 'curly', 0, 0, .8, 'bare', dict(kilt='#c2a05a'), dict(oil=1)), 'hoplomachus': ('#91603f', '#17110e', 'curly', 0, 0, .6, 'bare', dict(kilt='#8f4a30'), dict(oil=1)), 'provocator': ('#5a3a28', '#100c0a', 'curly', 0, 0, .4, 'bare', dict(kilt='#e2d8c2'), dict(oil=1)),
}
def curls(u, v, size=.0165):
    """Rows of snail curls: height (m), and how light the hair is, 0 to 1."""
    j = np.round(v / (size * .86)); uu = u + (j % 2) * size / 2; i = np.round(uu / size); h_ = np.sin(i * 12.9898 + j * 78.233) * 43758.5453; h_ = h_ - np.floor(h_); du = uu - i * size + (h_ - .5) * .003; dv = v - j * size * .86 + (h_ * 7 % 1 - .5) * .003; d = np.hypot(du, dv); a = np.arctan2(dv, du); w = np.sqrt(np.clip(1 - (d / (size * .56)) ** 2, 0, 1)); s = .5 + .5 * np.cos(2 * np.pi * (d / .0042) + a * np.where(h_ > .5, 1, -1) + h_ * 6); hole = np.clip(1 - d / .0022, 0, 1); return .0062 * w + .0009 * s * w - .003 * hole, np.clip(.25 + .75 * w, 0, 1) * (.55 + .45 * s) * (1 - .8 * hole)
def shoes(v, f, kind, name):
    """Closed shoe or boot grown from the foot: the toes are smoothed together, then lifted off the skin and soled."""
    n = B.normals(v, f); hi = {'calceus_red': .20, 'calceus': .19, 'boot': .22, 'soft': .085, 'sandal': .02}[kind]; out = []
    for m in (1, -1):
        sel = (v[:, 0] * m > .02) & (v[:, 1] < hi + .012 * np.sin(v[:, 2] * 40)); g = f[sel[f].all(1)]; u = np.unique(g); mp = np.full(len(v), -1); mp[u] = np.arange(len(u)); p, g = v[u], mp[g]; toe = np.clip((p[:, 2] - np.quantile(p[:, 2], .55)) / .03, 0, 1)
        if kind != 'sandal':
            q = H.smooth(p, g, 40, .6); q = p + (q - p) * toe[:, None]; q = q + B.normals(q, g) * (.004 + .004 * toe)[:, None]; # smoothing shrinks the toe, so restore the length
            q[:, 2] += toe * (p[:, 2].max() + .004 - q[:, 2].max()); q[:, 1] = np.maximum(q[:, 1], .0 + .002)
            q = q + .0016 * geo.noise(q * [70, 90, 70])[:, None] * B.normals(q, g); out.append((q, g, u, np.full(len(q), 1.)))
        # sole
        low = p[p[:, 1] < .05]; from scipy.spatial import ConvexHull; h = low[ConvexHull(low[:, [0, 2]]).vertices][:, [0, 2]]; c = h.mean(0); a = np.linspace(0, 2 * np.pi, 33)[:-1]; e = ConvexHull(h).equations; d = np.stack([np.cos(a), np.sin(a)], 1); t = d @ e[:, :2].T; r = np.where(t > 1e-6, (-(e[:, 2] + e[:, :2] @ c)) / np.maximum(t, 1e-6), 9).min(1) + .005; ring = lambda y, k: np.stack([c[0] + d[:, 0] * r * k, np.full(32, y), c[1] + d[:, 1] * r * k], 1); P = np.concatenate([ring(.004, .0), ring(.006, .97), ring(.004, 1.), ring(-.008, 1.), ring(-.009, .5)]); i = np.arange(160).reshape(5, 32); j = np.roll(i, -1, 1); q = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4); out.append((P, np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]), None, np.zeros(len(P))))
    return out

def assemble(name, gear=None):
    c = pickle.load(open(f'{B.WORK}/cloth/{name}.pkl', 'rb')); belt0 = (c['stand'], c.get('sit', c['stand'])); c.update(c.get('fine', {})); c = layers.merge(name, c); v1_ = cast.body(name); print(name, 'body changed by', round(float(np.abs(v1_ - c['v']).max()), 4)); v = c['v'] = v1_ if np.abs(v1_ - c['v'])[:, 1].max() < .02 else c['v']; look = LOOK[name]; style, recede, beard = look[2], look[3], look[4]; L = H.landmarks(v); fig = Figure(name); Mo = Hd.morphs(name, v); near_ = lambda p: Mo[cKDTree(v[:13380]).query(p)[1]]; fig.v = v; fig.L = L; fig.cloth = c; M0 = c['M0']; M1 = c.get('M1', M0); fig.M0, fig.M1 = M0, M1; seated = 'sit' in c; fig.seated = seated
    fb, tb = tris(('body',)); bn = B.normals(v, fb)
    # inside of the mouth is not needed
    comp = comps(tb, len(VT)); mouth = comp[tb[np.where((v[fb].mean(1) - [0, L['chin'] + .045, L['eye'][2] - .02] < .02).all(1))[0][0], 0]] if False else None
    # what the clothes hide in both poses
    P0, P1 = skin(v[:13380], W[:13380], M0), skin(v[:13380], W[:13380], M1); hid = np.ones(13380, bool); cf = c['f']; opn = []
    for P, X in ((P0, c['stand']), (P1, c.get('sit', c['stand']))): o = geo.occlusion(P, B.normals(P, fb), cf, 32, .5, extra=None) if False else geo.occlusion(np.concatenate([P, X]), np.concatenate([B.normals(P, fb), B.normals(X, cf)]), np.concatenate([fb, cf + 13380]), 32, .6)[:13380]; s = geo.occlusion(P, B.normals(P, fb), fb, 32, .35); hid &= (o < .22) & (o < s * .6); opn.append(o)
    ff = tris(('body',))[0]; neckw = W[:13380, IDX['head']] + W[:13380, IDX['neck_01']]; bk = np.where(W[:13380][:, [IDX[f] for f in FINGERS] + [IDX[q] for q in ('hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r')]].sum(1) > .3, .008, .035); cvp = [H.smooth(np.where(neckw > .3, 0, covered(P, B.normals(P, ff), X, cf, .07, bk) * np.clip((.55 - o) / .2, 0, 1))[:, None], ff, 3, .5)[:, 0] for P, X, o in ((P0, c['stand'], opn[0]), (P1, c.get('sit', c['stand']), opn[1]))]; cvs = np.minimum(*cvp); hid |= cvs > .9; hid[neckw > .15] = False; shin = W[:13380][:, [IDX['calf_l'], IDX['calf_r'], IDX['thigh_l'], IDX['thigh_r']]].sum(1) * (v[:13380, 1] < .72); hid[shin > .5] = True if 'toga' in c['parts'] or 'palla' in c['parts'] or c.get('laid', False) else (cvs[shin > .5] > .93) & ('kilt' not in c['parts']); # a leg that is covered both seated and standing would come through while rising
    hid[(shin > .5) & (v[:13380, 1] < SHIN)] = False; vis = ~hid[fb].all(1)
    hands = W[:13380][:, [IDX[f] for f in FINGERS] + [IDX['hand_l'], IDX['hand_r']]].sum(1); feet = W[:13380][:, [IDX[f'{q}_{k}'] for q in ('foot', 'ball') for k in 'lr']].sum(1)
    shoe = look[6]
    if shoe not in ('bare', 'sandal'): vis &= ~((v[fb][:, :, 1] < .075).all(1))
    fb, tb = fb[vis], tb[vis]
    key = fb.ravel() * 100000 + tb.ravel(); u, inv = np.unique(key, return_inverse=True); bi, ti = u // 100000, u % 100000; g = inv.reshape(-1, 3); uv = VT[ti].copy()
    for k in range(comp.max() + 1): # islands in metres
        m = comp[tb[:, 0]] == k
        if m.sum() < 3: continue
        a3 = np.linalg.norm(np.cross(v[fb[m, 1]] - v[fb[m, 0]], v[fb[m, 2]] - v[fb[m, 0]]), axis=1).sum(); q = VT[tb[m]]; d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; a2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum(); i = comp[ti] == k; uv[i] *= np.sqrt(a3 / a2)
    dens = np.where(neckw[bi] > .5, 3.4, np.where(hands[bi] > .5, 1.7, np.where(feet[bi] > .5, 1.0, 1.0 if 'kilt' in c['parts'] else .8))); helm = name in ('murmillo', 'thraex', 'secutor', 'hoplomachus', 'provocator'); ho, dp = H.shell(v, L, 'bald' if helm else style, recede, seed=sum(map(ord, name)), beard=beard); under = np.maximum(dp, H.beard_depth(v, L) if beard else -1)[:len(v)]
    wh = W[bi]; imp = np.where(neckw[bi] > .5, 5., np.where(hands[bi] > .5, 14., 1.)); face = (v[bi, 2] > L['earz0'] + .02) & (neckw[bi] > .5); face |= np.isin(bi, L['ear']); imp = np.where(face, 60., imp); lipd = np.hypot(v[bi, 1] - cast.lip_y(v), np.maximum(np.abs(v[bi, 0]) - .024, 0)); imp = np.where(face & (lipd < .009), 400., imp); inm = (VT[ti][:, 1] < .14) & (VT[ti][:, 0] > .757); imp[inm] = 6.; dens = np.where(inm, .5, dens)
    vs, vs1 = [v[:13380] - B.normals(v[:13380], ff) * (np.clip(cq * 2 - 1, 0, 1) * np.where(hands > .3, 0, np.where(W[:13380][:, [IDX[q] for q in ("thigh_l", "thigh_r", "calf_l", "calf_r", "pelvis")]].sum(1) > .5, np.where(shin > .5, .014, .034), .022)))[:, None] for cq in cvp]
    fig.add('skin', vs[bi], g, wh, uv, SKIN, dens, b=vs1[bi], x=np.concatenate([VT[ti], np.stack([under[bi], np.zeros(len(bi))], 1)], 1), weld=np.unique(bi, return_inverse=True)[1].ravel(), imp=imp, mo=Mo[bi])
    # eyes
    fe, te = tris(('helper-l-eye', 'helper-r-eye')); key = fe.ravel() * 100000 + te.ravel(); u, inv = np.unique(key, return_inverse=True); ei = u // 100000; cen = np.array([v[14598:14670].mean(0), v[14670:14742].mean(0)]); s = (ei >= 14670).astype(int); g = inv.reshape(-1, 3); fr = v[ei][g].mean(1) - cen[s[g[:, 0]]]; g = g[fr[:, 2] > -.002]; q = v[ei] - cen[s]; R = np.linalg.norm(q, axis=1); a = np.arccos(np.clip(q[:, 2] / R, -1, 1)); fig.eyec = cen; fig.eyeR = R.mean()
    mv = lambda p: np.concatenate([p.at(v + Mo[:, k:k + 3]) - p.at(v) for k in (0, 3, 6)], 1); hb = lambda n: np.tile(np.eye(len(BONES))[IDX['head']], (n, 1))
    p = mhx.Proxy('eyes_high-poly'); ea = np.asarray(mhx.image('eyes_brown.png'))[..., 3] / 255.; g = p.f[Hd.tap(ea, p.uv[p.f].mean(1)) > .5]; q = p.at(v); fr = q[g].mean(1)[:, 2] - np.where(q[g[:, 0], 0] > 0, cen[:, 2].max(), cen[:, 2].max()); g = g[fr > -.003]; fig.add('eye', q, g, hb(len(q)), p.uv * .045, EYE, 5.5, x=p.uv, imp=7., mo=mv(p))
    p = mhx.Proxy('teeth_teeth_base'); q = p.at(v); g = p.f[q[p.f].mean(1)[:, 2] > np.quantile(q[:, 2], .35)]; fig.add('teeth', q - [0, 0, .0015], g, hb(len(q)), p.uv * .08, PLAIN, 1.2, x=p.uv, imp=.8, mo=mv(p))
    # hair
    Wh = np.zeros((1, len(BONES))); Wh[0, IDX['head']] = 1
    ho = [(q, 'hair') for q in ([])] + [(q, 'beard') for q in ho[len(ho) - bool(beard):]]
    for (p, g, hu, root), kd_ in ho: w = np.repeat(Wh, len(p), 0); fig.add(kd_, p, g, w, unwrap(root, g, L, hu), HAIR, 1.5, x=np.concatenate([hu, np.zeros((len(p), 2))], 1), imp=2., mo=near_(root))
    fig.cards = Hd.cards(name, v, L, Mo, helm, beard, dp, cast.BODY[name]['old'])
    if style == 'flavian': # a high bank of small round curls over the brow, as on portraits of about AD 80 to 100
        c0 = np.array([0, L['eye'][1] + .030, L['mid'][2]]); hv = v[:13380][W[:13380, IDX['head']] > .7]; q = hv - c0; rr = np.linalg.norm(q, axis=1); tree = cKDTree(q / rr[:, None]); nu, nv = 171, 30; ph = np.linspace(-1.42, 1.42, nu); T = np.linspace(0, 1, nv); PH, TT = np.meshgrid(ph, T, indexing='ij'); th = (.62 - .50 * (np.abs(PH) / 1.42) ** 2.2) + (.80 - .15 * np.abs(PH) / 1.42) * TT; D_ = np.stack([np.sin(PH) * np.cos(th), np.sin(th), np.cos(PH) * np.cos(th)], -1); dd, ii = tree.query(D_.reshape(-1, 3), k=6); r = rr[ii].mean(1).reshape(nu, nv); U_ = PH * .105; V_ = TT * .085; end = np.clip((1.42 - np.abs(PH)) / .35, 0, 1) ** .5
        lift = .004 + .026 * np.sin(np.pi * np.clip(TT * .93 + .05, 0, 1)) ** .55 * (.35 + .65 * end) * (.6 + .4 * np.cos(PH * .8)); R_ = r + np.where((TT == 0) | (TT == 1), -.006, lift + 1.0 * curls(U_, V_)[0]); P = (D_ * R_[..., None] + c0).reshape(-1, 3); i = np.arange(nu * nv).reshape(nu, nv); f4 = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); G = np.concatenate([f4[:, [0, 1, 2]], f4[:, [0, 2, 3]]]); n_ = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]); G = G[:, ::-1] if (n_ * (P[G].mean(1) - c0)).sum() < 0 else G; uv_ = np.stack([U_.ravel(), V_.ravel()], 1); fig.add('curls', P, G, np.repeat(Wh, len(P), 0), uv_, HAIR, 3.2, x=uv_, imp=4., mo=near_(P))
    if look[8].get('wreath'): # laurel of gold leaf, tied behind
        hv = v[:13380][W[:13380, IDX['head']] > .7]; c0 = np.array([0, 0, L['mid'][2]]); P = []; G = []; U = []; rg = np.random.default_rng(5); hair_ = Mo[:0] if fig.cards is None else fig.cards['p'][fig.cards['grp'] == 2]; hh = np.concatenate([hv, hair_])
        def rim(a, y): q = hh[np.abs(hh[:, 1] - y) < .010] - c0; b = np.arctan2(q[:, 0], q[:, 2]); k = np.abs((b - a + np.pi) % (2 * np.pi) - np.pi) < .16; return np.quantile(np.hypot(q[k, 0], q[k, 2]), .9) if k.any() else .09
        for sg in (1, -1):
            for i in range(19):
                for lay_ in (-1, 0, 1):
                    a = sg * (.16 + i * .155 + .03 * lay_); y = L['eye'][1] + .062 - .030 * np.clip(abs(a) / np.pi, 0, 1) + .008 * lay_; r = rim(a, y) + .003 + .003 * (lay_ == 0); o = np.array([np.sin(a) * r, y, np.cos(a) * r]) + c0; n = np.array([np.sin(a), .15, np.cos(a)]); n /= np.linalg.norm(n); t = np.cross([0, 1, 0], n) * -sg; t = t + np.array([0, .55 * lay_ + rg.uniform(-.12, .12), 0]) + n * rg.uniform(.10, .32); t /= np.linalg.norm(t); w_ = np.cross(n, t); l_ = .040 * rg.uniform(.85, 1.1); k = len(P) * 7
                    P.append(np.array([o, o + t * l_ * .35 + w_ * .0085, o + t * l_ * .7 + w_ * .007, o + t * l_, o + t * l_ * .7 - w_ * .007, o + t * l_ * .35 - w_ * .0085, o + t * l_ * .5 + n * .0025])); G += [[k + j, k + (j + 1) % 6, k + 6] for j in range(6)]; U.append(np.stack([[0, .014, .028, .04, .028, .014, .02], [0, .0085, .007, 0, -.007, -.0085, 0]], 1) + [.05 * (i % 6), .02 * lay_])
        P = np.concatenate(P); G = np.array(G); nn_ = np.cross(P[G[:, 1]] - P[G[:, 0]], P[G[:, 2]] - P[G[:, 0]]); G = np.where(((nn_ * (P[G].mean(1) - [0, L['mid'][1], L['mid'][2]])).sum(1) < 0)[:, None], G[:, ::-1], G); fig.add('metal:gold', P, G, np.repeat(Wh, len(P), 0), np.concatenate(U), PLAIN, 2.5, x=P * 0, imp=8., mo=near_(P))
    # shoes
    if shoe != 'bare':
        fa, _ = tris(('body',)); fh = np.unique(fa)
        for p, g, u, k in shoes(v[:13380], fa, shoe, name):
            w = W[u] if u is not None else nearest_weights(p, v[:13380], W[:13380], 6, True); q = np.stack([p[:, 0] - p[:, 0].mean(), p[:, 2]], 1) if u is None else np.stack([np.arctan2(p[:, 0] - p[:, 0].mean(), p[:, 1] - .03) * .05, p[:, 2] * .8 + p[:, 1] * .8], 1); fig.add('sole' if u is None else 'shoe', p, g, w, box_uv(p, g), PLAIN, .8, x=p)
    # clothes
    X0, X1 = H.smooth(c['stand'], cf, 2, .4), H.smooth(c.get('sit', c['stand']), cf, 2, .4); sm = c['seams']; n = len(X0); cc = connected_components(coo_matrix((np.ones(len(sm)), (sm[:, 0], sm[:, 1])), (n, n)), False)[1] if len(sm) else np.arange(n); cnt = np.bincount(cc)
    for X in (X0, X1): m = np.zeros((cc.max() + 1, 3)); np.add.at(m, cc, X); X[:] = (m / cnt[:, None])[cc]
    if c.get('laid') and 'sinus' in c['parts']: # the lower edge of the outer sheet stands off a little, or folds beneath would cut through it once both are simplified
        ps_ = c['part'] == c['parts'].index('sinus'); gs = cf[ps_[cf[:, 0]]]; k_ = np.clip((c['pj'] - .55) / .35, 0, 1); k_ = np.where(ps_, k_ * k_ * (3 - 2 * k_), 0)[:, None]
        for X, off_ in ((X0, .020), (X1, .007)): n_ = B.normals(X, gs); ax_ = X[ps_] - X[ps_].mean(0); n_ = n_ if (n_[ps_] * ax_ * [1, 0, 1]).sum() > 0 else -n_; X += n_ * k_ * off_
    okb = neckw < .6; wrapw = {}; low = [IDX[f'{q}_{k}'] for q in ('lowerarm', 'hand') for k in 'lr'] + [IDX[f] for f in FINGERS]; leftarm = [IDX['lowerarm_l'], IDX['hand_l']]
    def cw(arms): # arms: forearm bones this cloth may follow
        bad = [i for i in low if i not in arms]; wt = W[:13380].copy(); keep = okb & (wt[:, bad].sum(1) < .3); wt[:, bad] = 0; wt /= np.maximum(1e-6, wt.sum(1, keepdims=True)); return .5 * (nearest_weights(X0, P0[keep], wt[keep], 10) + nearest_weights(X1, P1[keep], wt[keep], 10))
    names = np.array([c['parts'][i] for i in c['part']]); wrapped = np.isin(names, ('toga', 'sinus', 'palla')); w = np.where((names == 'cloak')[:, None], cw(low[:4]), np.where(wrapped[:, None], cw(leftarm), cw(low[:4] if cast.BODY[name]['gender'] == 'female' and not c.get('laid') else []))); w = spread_weights(w, cf, 5)
    if c.get('laid'): # each sheet follows only the bones that carry it, evenly: then folds bend but never crumple
        LEG = [f'{q}_{k}' for q in ('thigh', 'calf') for k in 'lr']; CARRY = dict(toga=['pelvis', 'spine_01'] + LEG, sinus=['pelvis', 'spine_01', 'spine_02', 'spine_03'] + LEG, fall=['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'upperarm_l', 'lowerarm_l'], stola=['pelvis', 'spine_01', 'spine_02', 'spine_03'] + LEG, veil=['head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r'])
        for nm, bones in CARRY.items():
            t = names == nm
            if not t.any(): continue
            al = [IDX[b] for b in bones]; wt = np.zeros_like(W[:13380]); wt[:, al] = W[:13380][:, al]; keep = wt.sum(1) > .5; wt /= np.maximum(1e-6, wt.sum(1, keepdims=True)); w[t] = .5 * (nearest_weights(X0[t], P0[keep], wt[keep], 24) + nearest_weights(X1[t], P1[keep], wt[keep], 24))
        g = cf[np.isin(names, list(CARRY))[cf[:, 0]]]; u = np.unique(g); mp = np.full(n, -1); mp[u] = np.arange(len(u)); w[u] = spread_weights(w[u], mp[g], 60); mm = np.zeros((cc.max() + 1, w.shape[1])); np.add.at(mm, cc, w); w = (mm / cnt[:, None])[cc]
    w4 = top4(w); A, Bp = unskin(X0, w4, M0), unskin(X1, w4, M1); fig.stand_x, fig.sit_x = X0, X1; pc = comps(cf, n)
    LAYER = dict(tunic=0, kilt=0, stola=1, cloak=2, toga=2, palla=2, sinus=3, fall=4, veil=5); lay = np.array([LAYER[c['parts'][i]] for i in c['part']]); fl_ = lay[cf[:, 0]]
    for i, nm in enumerate(c['parts']):
        t = c['part'][cf[:, 0]] == i; g = cf[t]; tn = np.cross(X0[g[:, 1]] - X0[g[:, 0]], X0[g[:, 2]] - X0[g[:, 0]]); ax_ = X0[g].mean(1) - [0, 0, P0[:, 2].mean()]; g = g[:, ::-1] if (tn * ax_ * [1, 0, 1]).sum() < 0 else g; up_ = fl_ > LAYER[nm]; ht_ = v[:13380, 1].max(); g = g[~((X0[:, 1] < UNDER * ht_) | c.get('laid', False) & (X0[:, 0] > .02) & (X0[:, 1] < .70 * ht_))[g].all(1)] if nm == 'tunic' and ('toga' in c['parts'] or c.get('laid')) else g; sk_ = up_.any() and not (c.get('laid') and nm not in ('tunic', 'stola'))
        if c.get('laid') and nm == 'toga': g = g[~((c['pi'] < .19) | (c['pi'] > .80))[g].all(1)] # hidden under the back of the sash
        if up_.any() and not (c.get('laid') and nm != 'tunic' and nm != 'stola'):
            cvq = [H.smooth(np.maximum(covered(X, B.normals(X, g), X, cf[up_], .06, .05), 0)[:, None], g, 4, .5)[:, 0] for X in (X0, X1)]; cv = np.minimum(*cvq); op = np.maximum(*[geo.occlusion(X, B.normals(X, g), cf, 24, .5) for X in (X0, X1)]); g = g[~((cv > .8) & (op < .2) if not c.get('laid') else (cv > .5) & (op < .5))[g].all(1)]; g = big(g, X0, cc, .03)
            skA, skB = [np.clip(q * 2.2 - 1, 0, 1)[:, None] * .045 for q in cvq]; nA = B.normals(X0, g); nB = B.normals(X1, g)
            if len(g) == 0: continue
        else: nA = nB = np.zeros_like(X0); skA = skB = 0
        u = np.unique(g); mp = np.full(n, -1); mp[u] = np.arange(len(u)); reg = CLOTH2 if nm == 'tunic' and len(c['parts']) > 1 else CLOTH1
        if nm == 'stola': reg = CLOTH2
        if nm == 'tunic' and len(c['parts']) > 2: reg = CLOTH2 if look[7].get('stola') == look[7]['tunic'] else PLAIN
        k = pc[u]; fig.outward = 1; k = np.unique(k, return_inverse=True)[1].ravel(); fuv = c['flat'][u] + np.stack([k * 9., 0 * k], 1); fig.add('cloth:' + nm, unskin(X0 - nA * skA, w4, M0)[u] if sk_ else A[u], mp[g], w4[u], fuv, reg, .62, b=unskin(X1 - nB * skB, w4, M1)[u] if sk_ else Bp[u], x=np.concatenate([c['flat'][u], np.stack([k, np.zeros(len(u))], 1)], 1), weld=np.unique(cc[u], return_inverse=True)[1].ravel())
    # belt cord over a girt tunic
    if c.get('belt') is not None and 'tunic' in c['parts'] and not any(p in c['parts'] for p in ('toga', 'stola')):
        ids = c['belt']; ring = []
        for X, M in ((belt0[0], M0), (belt0[1], M1)): b = IDX['spine_01']; q = (X[ids] - M[b, :, 3]) @ M[b, :, :3]; cx = q.mean(0); a = np.arctan2(q[:, 0] - cx[0], q[:, 2] - cx[2]); r = np.hypot(q[:, 0] - cx[0], q[:, 2] - cx[2]); T = np.linspace(-np.pi, np.pi, 41)[:-1]; rr = np.array([np.quantile(r[np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < .2], .8) if (np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < .2).any() else .15 for t in T]); rr = (np.roll(rr, 1) + rr + np.roll(rr, -1)) / 3 + .010; ring.append(np.stack([cx[0] + np.sin(T) * rr, np.full(40, cx[1]) + .002 * np.sin(T * 3), cx[2] + np.cos(T) * rr], 1))
        wb = np.zeros((40 * 9 + 9, len(BONES))); wb[:, IDX['spine_01']] = 1; p, g, q = tube(ring[0], .0065); p2, _, _ = tube(ring[1], .0065); fig.add('belt', p, g, wb, q, PLAIN, .8, b=p2, x=q)
    if gear is None and ('kilt' in c['parts'] or name in ('referee', 'musician')): import gear as gr; gr.dress(fig)
    fig.close(); fig.w = top4(fig.w); return fig
def top4(w): i = np.argsort(-w, 1)[:, 4:]; w = w.copy(); np.put_along_axis(w, i, 0, 1); return w / w.sum(1, keepdims=True)
def unwrap(p, g, L, hu):
    if len(p) < 700 or np.ptp(hu[:, 0]) < .13: return hu + 0
    q = p - H.crown(L); al = np.arctan2(q[:, 0], q[:, 2]); return np.stack([np.sin(al), np.cos(al)], 1) * np.linalg.norm(q, axis=1)[:, None] # polar, from the crown
def box_uv(p, g): n = B.normals(p, g); return np.stack([np.where(p[:, 0] > p[:, 0].mean(), 1, -1) * (p[:, 1] + .06) + 0 * n[:, 0], p[:, 2]], 1)

def layout(fig, size):
    """Places all texture islands on the sheet. Returns uv in 0..1."""
    c = comps(fig.f, fig.n); u, c = np.unique(c, return_inverse=True); c = c.ravel(); used = np.zeros(fig.n, bool); used[fig.f] = True; ks = [k for k in range(len(u))]; lo = np.full((len(u), 2), 1e9); hi = -lo; dn = np.zeros(len(u)); np.minimum.at(lo, c[used], fig.uv[used]); np.maximum.at(hi, c[used], fig.uv[used]); np.maximum.at(dn, c[used], fig.dens[used]); ks = [k for k in ks if dn[k] > 0]
    # identical small islands (curls) share one place
    grp = {}; key = []
    for k in ks: q = (tuple(np.round((hi - lo)[k], 4)), fig.reg[c == k][0]) if fig.reg[c == k][0] == HAIR and (hi - lo)[k].max() < .06 else k; key.append(grp.setdefault(q, k))
    kk = sorted(set(key)); a, b = 50., 9000.; rot = {k: (hi - lo)[k][0] < (hi - lo)[k][1] * 1. and False for k in kk}
    for _ in range(18):
        m = (a * b) ** .5; r = geo.pack([tuple((hi - lo)[k] * dn[k] * m) for k in kk], size, size, 8)
        if r: a = m; best = r
        else: b = m
    pos = dict(zip(kk, best)); out = np.zeros((fig.n, 2))
    for k, r in zip(ks, key): i = c == k; out[i] = ((fig.uv[i] - lo[k]) * dn[k] * a + pos[r]) / size
    fig.texel = a; return out

def bump(p, n, fn, k):
    """Tilt normals by the slope of a height function (metres) of space."""
    e = 2e-4; h = fn(p); g = np.stack([(fn(p + d) - h) / e for d in np.eye(3) * e], 1); g -= (g * n).sum(1, keepdims=True) * n; r = n - g * k; return r / np.linalg.norm(r, axis=1, keepdims=True)
PURPLE = srgb('#5e1b38')
def paint(fig, size):
    look = LOOK[fig.name]; L = fig.L; opt = look[8]; b = cast.BODY[fig.name]; old = b['old']; male = b['gender'] == 'male'; s_ = L['h'] / .23; uv = fig.uv01; P = geo.Paint(uv, fig.f, size, size, 6); fig.P = P; get = P.get
    prim = fig.b if fig.seated else fig.a; M = fig.M1 if fig.seated else fig.M0; posed = skin(prim, fig.w, M); np_ = weldn(posed, fig.f, fig.weld); fig.n_prim = unskin_n(np_, fig.w, M); pa = skin(fig.a, fig.w, fig.M0); fig.na = unskin_n(weldn(pa, fig.f, fig.weld), fig.w, fig.M0); fig.nb = fig.n_prim if fig.seated else fig.na
    hc = fig.cards; hd_ = np.eye(len(BONES))[[IDX['head']]]; ex = lambda M: None if hc is None else (skin(hc['p'], np.repeat(hd_, len(hc['p']), 0), M), hc['f'][hc['grp'][hc['f'][:, 0]] == 2] if (hc['grp'] == 2).any() else hc['f'][:1])
    ao = geo.occlusion(posed, np_, fig.f, 64, .45, extra=ex(M)); ao = np.clip(ao / .92, 0, 1); fig.aoS = np.clip(geo.occlusion(pa, weldn(pa, fig.f, fig.weld), fig.f, 40, .45, extra=ex(fig.M0)) / .92, 0, 1) if fig.seated else ao; bk_ = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0].startswith('cloth:')]); ao = np.where(bk_, np.maximum(ao, .75 * np.clip(geo.occlusion(posed, -np_, fig.f, 32, .45) / .92, 0, 1)), ao); fig.aoS = np.where(bk_, np.maximum(fig.aoS, .75 * np.clip(geo.occlusion(pa, -weldn(pa, fig.f, fig.weld), fig.f, 32, .45) / .92, 0, 1)), fig.aoS) if fig.seated else ao; # a fold may show its back
    kd = fig.kind[P.idx[:, 0]]; n = len(kd); p = get(fig.a); N = get(fig.n_prim); N /= np.linalg.norm(N, axis=1, keepdims=True); A = get(ao); x = get(fig.x); col = np.full((n, 3), .5, np.float32); rough = np.full(n, .9, np.float32); metal = np.zeros(n, np.float32); skinc = srgb(look[0]); hairc = srgb(look[1]); seed = sum(map(ord, fig.name)); F_ = lambda q, f, o=4: geo.fbm(q * f + seed, o)
    sk0 = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0] == 'skin']); fore = fig.w[:, [IDX[f'{q}_{s}'] for q in ('lowerarm', 'hand') for s in 'lr'] + [IDX[f] for f in FINGERS]].sum(1); upp = fig.w[:, [IDX['upperarm_l'], IDX['upperarm_r']]].sum(1); fl_ = np.where(sk0, .55 * np.clip(fore, 0, 1) + .32 * upp, 0); ao = np.maximum(ao, fl_); fig.aoS = np.maximum(fig.aoS, fl_) # arms move out of the shade they rest in
    A = get(ao)
    def tang(k): fk = fig.f[fig.kind[fig.f[:, 0]] == k]; return [get(t) for t in Hd.tangents(fig.b if fig.seated else fig.a, fk, fig.x[:, :2])]
    for k, (kind, _) in enumerate(fig.kinds):
        m = kd == k
        if not m.any(): continue
        q, nn, X, a = p[m], N[m], x[m], A[m]
        if kind == 'skin':
            ph, gx, gy = Hd.photo(fig.name); c = Hd.tap(ph, X[:, :2]); e = L['eye']; ax = np.abs(q[:, 0]); head = q[:, 1] > L['chin'] - .02; front = q[:, 2] > L['earz0']; G_ = lambda cx, cy, r: np.exp(-(((ax - cx * s_) ** 2 + (q[:, 1] - (e[1] + cy * s_)) ** 2) / (r * s_) ** 2)) * front * head
            mid_ = np.median(c[front & head & (q[:, 1] < e[1] + .05)], 0); lu = c @ [.3, .6, .1] / (mid_ @ [.3, .6, .1]); sk_t = skinc * .84 + (skinc @ [.3, .6, .1]) * .16; c = c * np.clip(sk_t / mid_, .3, 1.6); dark = skinc.mean() < .12; c *= (1 + .07 * F_(q, 22) + .04 * F_(q, 90, 3))[:, None]; c *= 1 + np.outer(F_(q, 48, 3), [.05, -.03, -.06])
            ear = cKDTree(fig.v[L['ear']]).query(q)[0] < .004; red = .5 * G_(.040, -.036, .022) + .7 * G_(0, -.040, .014) + .4 * ear; Jn = np.array([L_ for b_, L_ in zip(BONES, joints(fig.v)[0]) if b_ in FINGERS or b_[:8] in ('lowerarm', 'calf_l', 'calf_r')]); red += .25 * np.exp(-(cKDTree(Jn).query(q)[0] / .012) ** 2); c *= 1 + np.outer(red * (.5 if dark else 1), [.14, -.12, -.14])
            tan = opt.get('tan', 0); c *= (1 - tan * (.10 + .16 * np.clip(F_(q, 9, 2) + .4, 0, 1)))[:, None]; lips = sample('lips', X[:, :2]); c = c * (1 - .35 * lips[:, None]) + (c * ([.92, .66, .62] if male else [1.0, .55, .54])) * .35 * lips[:, None]
            if male: bd = np.clip(H.beard_depth(q, L) / .012 + .3, 0, 1) * (1 - lips) * head * (~ear) * look[5]; sp = np.clip(geo.noise(q * 1700) * 1.8 + .45, 0, 1); c = c * (1 - bd[:, None] * (.20 + .26 * sp[:, None])) + hairc * bd[:, None] * (.08 + .10 * sp[:, None])
            for ce in fig.eyec: rr = np.linalg.norm(q - ce, axis=1) / fig.eyeR; c *= (1 - .55 * np.clip((1.07 - rr) / .04, 0, 1) * (q[:, 2] > ce[2] + .3 * fig.eyeR))[:, None]
            un = np.clip(X[:, 2] / .010 + .2, 0, 1) * (look[2] != 'bald'); un = un * np.clip(.75 + .5 * geo.noise(q * [900, 260, 260]), 0, 1) * (1 if male else .75); c = c * (1 - .8 * un[:, None]) + hairc * .5 * .8 * un[:, None]
            inm = (X[:, 1] < .14) & (X[:, 0] > .757); c[inm] *= .55
            bw = Hd.brow(fig.name, fig.v, q); bh = hairc * .8 + skinc * .10; c = c * (1 - bw[:, None]) + bh * bw[:, None]
            foot = q[:, 1] < .10; dirt = np.clip(foot * np.clip(.5 + F_(q, 60), 0, 1) * .5 + opt.get('grime', 0) * np.clip(F_(q, 26) * .9 + .25, 0, 1) * .55, 0, .8); c = c * (1 - dirt[:, None]) + srgb('#6e5a42') * .7 * dirt[:, None]
            if opt.get('oil'): du = np.clip((.55 - q[:, 1]) / .5, 0, 1) * np.clip(F_(q, 30) + .45, 0, 1) * .55 + .20 * np.clip(F_(q, 14) - .15, 0, 1); c = c * (1 - du[:, None]) + srgb('#c2a57c') * .62 * du[:, None]
            Tu, Tv = tang(k); s_u, s_v = Hd.tap(gx, X[:, :2]), -Hd.tap(gy, X[:, :2]); nn = nn - np.clip(1.7 * s_u, -.25, .25)[:, None] * Tu[m] - np.clip(1.7 * s_v, -.25, .25)[:, None] * Tv[m]; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
            hgt = lambda z: 5e-5 * geo.noise(z * 900) + 3.5e-5 * geo.noise(z * 1500 + 3) + 2.5e-5 * geo.noise(z * 330); nn = bump(q, nn, hgt, 1.0); rr = np.full(len(q), .53 - .15 * opt.get('oil', 0)); rr -= .10 * G_(0, -.03, .02) + .08 * G_(0, .05, .04) + .05 * G_(.03, -.03, .02); rr = rr * (1 - lips) + .38 * lips + .04 * F_(q, 260, 2)
            if opt.get('oil'): rr += .30 * du - .06 * np.clip(F_(q, 60), 0, 1)
            col[m] = c; rough[m] = rr + .25 * un + .2 * dirt; N[m] = nn
        elif kind == 'curls':
            h0, li = curls(X[:, 0], X[:, 1]); st = geo.noise(np.stack([X[:, 0] * 300, X[:, 1] * 2500, X[:, 0] * 0 + seed], 1)); col[m] = hairc * ((.30 + 1.15 * li) * (1 + .25 * st))[:, None] * (.35 + .65 * a)[:, None]; rough[m] = .62; Tu, Tv = tang(k); e_ = 2e-4; N[m] = nn - .8 * ((curls(X[:, 0] + e_, X[:, 1])[0] - h0) / e_).clip(-1.2, 1.2)[:, None] * Tu[m] - .8 * ((curls(X[:, 0], X[:, 1] + e_)[0] - h0) / e_).clip(-1.2, 1.2)[:, None] * Tv[m]
        elif kind == 'eye':
            im = Hd.lin(np.asarray(mhx.image({'brown': 'eyes_brown.png', 'dark': 'eyes_darkbrown.png', 'grey': 'eyes_grey.png', 'light': 'eyes_brownlight.png'}[opt.get('eye', 'brown' if seed % 3 else 'dark')], 'RGB'))); c = Hd.tap(im, X[:, :2]); sat = c.max(1) - c.min(1); c = np.where((sat > .06)[:, None], c * [.85, .95, 1.], c * [.80, .74, .70]); col[m] = c; rough[m] = .10
        elif kind == 'teeth':
            c = Hd.tap(Hd.lin(np.asarray(mhx.image('teeth_teeth_base.png', 'RGB'))), X[:, :2]); col[m] = c * [.60, .54, .44]; rough[m] = .35
        elif kind in ('hair', 'beard'):
            hu, hv = X[:, 0], X[:, 1]; st = geo.noise(np.stack([hu * 900, hv * 45, 0 * hu + seed], 1)); s2 = geo.noise(np.stack([hu * 2300, hv * 90, 0 * hu + 5], 1)); grey = old > .8; c = hairc * (1 + .42 * st + .30 * s2 + (.25 * geo.noise(q * 90)))[:, None]; c = np.clip(c, .004, 1); col[m] = c; rough[m] = .5 + .1 * st
            t1 = np.cross(nn, [0, 1., 0]); t1 /= np.maximum(1e-6, np.linalg.norm(t1, axis=1, keepdims=True)); N[m] = nn + t1 * (.30 * st + .25 * s2)[:, None]
        elif kind in ('shoe', 'sole', 'belt'):
            base = {'calceus_red': '#7c2a20', 'calceus': '#3d2618', 'boot': '#5a3c26', 'soft': '#c9a978', 'sandal': '#6b4527', 'bare': '#6b4527'}[look[6]] if kind != 'belt' else '#6a4a2c' if fig.name not in ('referee', 'attendant') else '#c8b48c'
            if kind == 'sole': base = '#4a3320'
            c = srgb(base) * (1 + .22 * F_(q, 60) + .12 * F_(q, 400, 2))[:, None]
            if kind == 'shoe': # laces wound up the shin
                y = q[:, 1]; ln = np.abs(((y * 1.0 + .010 * np.sin(np.arctan2(q[:, 0] - np.sign(q[:, 0]) * .12, q[:, 2]) * 2)) / .022) % 1 - .5); la = np.clip((.16 - ln) / .06, 0, 1) * (y > .085); c = c * (1 - .45 * la[:, None]) + srgb('#2a1a10') * .45 * la[:, None]; d_ = np.clip((.03 - y) / .03, 0, 1) * .5; c = c * (1 - d_[:, None]) + srgb('#a08a6c') * d_[:, None]
            nn = bump(q, nn, lambda z: 2.0e-4 * geo.noise(z * 350) + 4e-4 * geo.noise(z * 90), 1.); N[m] = nn; col[m] = c * (.5 + .5 * a)[:, None]; rough[m] = .62 + .12 * F_(q, 90, 2)
        elif kind.startswith('cloth:'):
            nm = kind[6:]; c = np.tile(srgb(look[7].get(nm) or look[7].get('sinus') or look[7]['palla']), (len(q), 1)); u, v = X[:, 0], X[:, 1]; ed = X[:, 3]; fl = np.stack([u, v, 0 * u + seed], 1); c *= (1 + .05 * geo.fbm(fl * 9, 3) + .035 * geo.noise(fl * [500, 18, 1]) + .035 * geo.noise(fl * [18, 500, 1]))[:, None]; cl = opt.get('clavus')
            if nm == 'tunic' and cl:
                hw = {'broad': .036, 'narrow': .014, 'referee': .020}[cl]; at = {'broad': .085, 'narrow': .085, 'referee': .15}[cl]; k_ = np.clip((hw - np.abs(np.abs(u) - at)) / .0015, 0, 1); pc = PURPLE if cl != 'referee' else srgb('#8c2a20'); c = c * (1 - k_[:, None]) + pc * k_[:, None] * (1 + .15 * geo.noise(fl * 300))[:, None]
            if opt.get('border') and nm in ('sinus', 'toga', 'fall'): k_ = np.clip((.070 - ed) / .002, 0, 1) * (ed >= 0); k_ = k_ if nm == 'toga' else np.clip((.070 - u) / .002, 0, 1) if nm == 'fall' else k_ * (v > .5 * v.max()); c = c * (1 - k_[:, None]) + (PURPLE if opt['border'] != 'gold' else srgb('#c79a45')) * k_[:, None] * (1 + .15 * geo.noise(fl * 300))[:, None]
            if opt.get('border2') and nm in ('stola', 'palla'): k_ = np.clip((.045 - np.abs(ed - .055)) / .002, 0, 1) if nm == 'stola' else np.clip((.012 - np.abs(ed - .05)) / .002, 0, 1); bc = srgb('#e2c27a') if nm == 'stola' else srgb('#7a2f3f'); c = c * (1 - k_[:, None]) + bc * k_[:, None]
            if nm == 'tunic' and 'stola' in look[7] and look[7]['stola'] != look[7]['tunic']: k_ = np.clip((.017 - np.abs(np.abs(u) - .115)) / .0015, 0, 1); c = c * (1 - k_[:, None]) + srgb(look[7]['stola']) * k_[:, None] # shoulder straps of the stola
            if opt.get('veil') and nm == 'veil': k_ = np.clip((.030 - ed) / .002, 0, 1); c = c * (1 - k_[:, None]) + PURPLE * k_[:, None]
            low = np.clip((.22 - q[:, 1]) / .22, 0, 1) * np.clip(.5 + geo.fbm(fl * 14, 3), 0, 1) * .35; c = c * (1 - low[:, None]) + srgb('#8d785c') * low[:, None]; g_ = opt.get('grime', 0) * np.clip(geo.fbm(fl * 6 + 3, 3) + .35, 0, 1) * .5; c = c * (1 - g_[:, None]) + srgb('#6b5840') * .8 * g_[:, None]; col[m] = c; rough[m] = .90
            Tu, Tv = tang(k); cr = lambda z: .0030 * (1 - np.abs(geo.noise(z * 9 + 5))) ** 3 * (.5 + geo.noise(z * 3.1 + 11)) + .0011 * (1 - np.abs(geo.noise(z * [31, 19, 1] + 2))) ** 3 * (.6 + geo.noise(z * 6 + 1)) + .00035 * geo.noise(z * [140, 90, 1]) + .00016 * geo.noise(z * [420, 60, 1]) + .00016 * geo.noise(z * [60, 420, 1]); e_ = 1.2e-3; h0 = cr(fl); k0 = .8 * opt.get('crease', 1); N[m] = nn - k0 * ((cr(fl + [e_, 0, 0]) - h0) / e_)[:, None] * Tu[m] - k0 * ((cr(fl + [0, e_, 0]) - h0) / e_)[:, None] * Tv[m]
        else: import gear; gear.paint(kind, q, nn, X, a, m, col, rough, metal, N, F_)
    N /= np.linalg.norm(N, axis=1, keepdims=True); out = {}
    fill = lambda im, bg: im
    alb = P.image(col); nor = P.image(N * .5 + .5, .5); orm = P.image(np.stack([A, np.clip(rough, .05, 1), metal], 1)); ok = P.ok[::-1]; bgc = col.mean(0)
    from scipy.ndimage import distance_transform_edt as edt_; dn_, ix_ = edt_(~ok, return_indices=True); near = (dn_ < 60) & ~ok; ix_ = tuple(k[near] for k in ix_); alb[~ok] = bgc; orm[~ok] = [1, .8, 0]
    for im in (alb, nor, orm): im[near] = im[ix_] # colours run on past the edge, for faces that cut a corner of the outline
    fig.ao = ao; return (enc(alb) * 255 + .5).astype(np.uint8), (nor * 255 + .5).astype(np.uint8), (np.clip(orm, 0, 1) * 255 + .5).astype(np.uint8)
def weldn(p, f, w): n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); o = np.zeros((w.max() + 1, 3)); [np.add.at(o, w[f[:, k]], n) for k in range(3)]; o = o[w]; return o / np.maximum(1e-12, np.linalg.norm(o, axis=1, keepdims=True))

SCALE = 2.6; MORPH = .25
def pack_lod(fig, faces, cards=None, colour=None):
    u, inv = np.unique(faces, return_inverse=True); g = inv.reshape(-1, 3); a, b, na, nb, w, reg = fig.a[u], fig.b[u], fig.na[u], fig.nb[u], fig.w[u], fig.reg[u].astype(float); uv = fig.uv01[u]; card = np.zeros(len(u))
    # order triangles by first use so that vertices are read in runs
    aos = [fig.aoS[u], fig.ao[u]]; mo = fig.mo[u]
    if cards is not None: cp, cf, cu, cn, cm = cards; k = len(cp); g = np.concatenate([g, cf + len(u)]); a, b = np.concatenate([a, cp]), np.concatenate([b, cp]); na, nb = np.concatenate([na, cn]), np.concatenate([nb, cn]); wc = np.zeros((k, w.shape[1])); wc[:, IDX['head']] = 1; w = np.concatenate([w, wc]); reg = np.concatenate([reg, np.full(k, HAIR)]); uv = np.concatenate([uv, cu]); card = np.concatenate([card, np.ones(k)]); aos = [np.concatenate([q, np.full(k, .8)]) for q in aos]; mo = np.concatenate([mo, cm])
    i = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, i, 1); q /= q.sum(1, keepdims=True); q8 = np.floor(q * 255 + .5).astype(int); q8[:, 0] += 255 - q8.sum(1); i[q8 == 0] = 0; hg = np.isin(np.concatenate([fig.kind[u], np.full(len(a) - len(u), -1)]), [z for z, t in enumerate(fig.kinds) if t[0].endswith(':hang')]); i[hg] = [52, 0, 0, 0]; q8[hg] = [255, 0, 0, 0]; i16 = lambda x: np.clip(np.round(x / SCALE * 32767), -32767, 32767).astype(np.int16); i8 = lambda x: np.clip(np.round(x * 127), -127, 127).astype(np.int8)
    if colour is None: tx = np.clip(np.round(uv * 65535), 0, 65535).astype(np.uint16)
    else: tx = np.frombuffer(np.concatenate([colour[0][u], colour[1]] if cards is not None else [colour[0][u]]).astype(np.uint8).tobytes(), np.uint16).reshape(-1, 2)
    n = len(a); assert n < 65536; streams = [*i16(a).T, *i16(b).T, *i8(na).T, *i8(nb).T, *tx.T, *i.T.astype(np.uint8), *q8.T.astype(np.uint8), reg.astype(np.uint8), (card * 255).astype(np.uint8), *[np.clip(q * 255, 0, 255).astype(np.uint8) for q in aos]]
    if colour is None: M_ = np.concatenate([mo[:, :3], mo[:, [7]], mo[:, 3:6], mo[:, [8]]], 1); streams += [np.clip(np.round(c_ / MORPH * 32767 / 8) * 8, -32760, 32760).astype(np.int16) for c_ in M_.T]
    raw = b''
    for s in streams: raw += np.diff(s, prepend=s.dtype.type(0)).tobytes() if colour is None or s.dtype != np.uint16 else s.tobytes()
    raw += np.diff(g.ravel().astype(np.uint16), prepend=np.uint16(0)).tobytes(); return raw, dict(verts=n, tris=len(g))
def reorder(faces, key): return faces[np.argsort(key[faces].min(1), kind='stable')]
SHIN = .30 # m; above this the legs of people in a toga or mantle are left out, because a knee may slip through the cloth when they sit
FAR, MID, MID_WRAP = 800, 2500, 4000 # triangles
UNDER = .52 # share of the height; below it the tunic under a toga is left out, it only pokes through
def big(g, X, cc, least): # leaves out scraps smaller than this (m2) that are left where two layers cross
    if not len(g): return g
    q = cc[g]; n = cc.max() + 1; c = connected_components(coo_matrix((np.ones(2 * len(q)), (np.r_[q[:, 0], q[:, 1]], np.r_[q[:, 1], q[:, 2]])), (n, n)), False)[1][q[:, 0]]; a = np.linalg.norm(np.cross(X[g[:, 1]] - X[g[:, 0]], X[g[:, 2]] - X[g[:, 0]]), axis=1) / 2; return g[np.bincount(c, a)[c] > least]
def scraps(fig, m, least): # coarse levels: without loose bits of cloth, straps
    q3 = fig.weld[m]; nk = fig.weld.max() + 1; cp = connected_components(coo_matrix((np.ones(2 * len(m)), (np.r_[q3[:, 0], q3[:, 1]], np.r_[q3[:, 1], q3[:, 2]])), (nk, nk)), False)[1][q3[:, 0]]; ar = np.linalg.norm(np.cross(fig.a[m[:, 1]] - fig.a[m[:, 0]], fig.a[m[:, 2]] - fig.a[m[:, 0]]), axis=1) / 2
    cloth = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0].startswith('cloth:')])[m[:, 0]] | (least > .01); return m[(np.bincount(cp, ar)[cp] > least) | ~cloth]
def true_hem(fig, part): # edges of the whole cloth, not those of the holes cut where it is hidden
    c = fig.cloth; sm = c['seams']; n = len(c['stand']); cc = connected_components(coo_matrix((np.ones(len(sm)), (sm[:, 0], sm[:, 1])), (n, n)), False)[1] if len(sm) else np.arange(n)
    f = c['f'][np.isin(c['part'][c['f'][:, 0]], [i for i, p in enumerate(c['parts']) if p == part])]; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); _, inv, cnt = np.unique(np.sort(cc[e], 1), axis=0, return_inverse=True, return_counts=True); i = np.unique(e[cnt[inv.ravel()] == 1]); return cKDTree(c['flat'][i])
def build(name, out=B.ASSETS, size=2048, hero=20500, gear=None, save=True):
    t0 = time.time(); fig = assemble(name, gear); print(name, 'mesh', len(fig.f), round(time.time() - t0, 1), flush=True)
    # distance from each cloth point to its hem, for borders
    for k, (kind, _) in enumerate(fig.kinds):
        if not kind.startswith('cloth:'): continue
        i = np.where(fig.kind == k)[0]; f = fig.f[fig.kind[fig.f[:, 0]] == k]; e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); q = np.sort(fig.weld[e], 1); _, inv, cnt = np.unique(q, axis=0, return_inverse=True, return_counts=True); bd = np.unique(e[cnt[inv.ravel()] == 1]); xx = fig.x; bd = bd[xx[bd, 1] > .06]; bd = bd[true_hem(fig, kind[6:]).query(xx[bd, :2])[0] < 1e-4]; fig.x[i, 3] = cKDTree(xx[bd, :2] + xx[bd, 2:3] * 9).query(xx[i, :2] + xx[i, 2:3] * 9)[0] if len(bd) else 9
    fig.uv01 = layout(fig, size); alb, nor, orm = paint(fig, size); print(name, 'paint', round(time.time() - t0, 1), 'px/m', round(fig.texel), flush=True)
    look = LOOK[name]; hc = fig.cards; thin_ = lambda t, imp: geo.decimate(hc['p'], hc['f'], geo.weld_ids(hc['p']) if False else np.arange(len(hc['p'])), t, imp, 3.); gi = hc['grp']; isH = gi >= 2; cfh = np.concatenate([hc['f'][~isH[hc['f'][:, 0]]], geo.decimate(hc['p'], hc['f'][isH[hc['f'][:, 0]]], np.arange(len(gi)), 2700, None, 3.)]) if isH.any() else hc['f']
    cfm = geo.decimate(hc['p'], cfh[gi[cfh[:, 0]] >= 1], np.arange(len(gi)), 480, np.where(gi == 1, 3., 1.), 3.); cff = geo.decimate(hc['p'], cfh[gi[cfh[:, 0]] == 2], np.arange(len(gi)), 130, None, 3.) if (gi == 2).any() and name in Hd.CUT else None
    cap = cff is not None and len(cff) > 200 # many loose cards do not simplify: far away the scalp itself swells and takes the colour of the hair
    if cap: cff = None
    def sub(f): u_, i_ = np.unique(f, return_inverse=True); return hc['p'][u_], i_.reshape(-1, 3), hc['uv'][u_], hc['n'][u_], hc['m'][u_]
    CD = dict(hero=sub(cfh), mid=sub(cfm), far=None if cff is None else sub(cff))
    P6 = np.concatenate([fig.a, fig.b], 1) if fig.seated else fig.a; imp = np.array([fig.kinds[k][1] if np.isscalar(fig.kinds[k][1]) else 0 for k in fig.kind], float)
    for k, (kind, w) in enumerate(fig.kinds):
        if not np.isscalar(w): imp[fig.kind == k] = w
    small = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0] in ('sole',)]); imp[small] *= .4; res = {}; far_f = None
    levels = {}; full = fig.a.copy(), fig.b.copy(); thin = list(full); SINK = .016 # coarse levels: the body draws back a little under the cloth, or flat triangles would let it show through
    isb = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0] in ('body', 'skin')]); isc = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0].startswith('cloth:')])
    if isc.any() and isb.any():
        fb_ = fig.f[isb[fig.f[:, 0]]]; wd = fig.weld
        for j, X in enumerate(full):
            fn = np.cross(X[fb_[:, 1]] - X[fb_[:, 0]], X[fb_[:, 2]] - X[fb_[:, 0]]); acc = np.zeros((wd.max() + 1, 3)); [np.add.at(acc, wd[fb_[:, c_]], fn) for c_ in range(3)]; nb = acc[wd]; nb /= np.linalg.norm(nb, axis=1, keepdims=True) + 1e-12
            d = cKDTree(X[isc]).query(X[isb])[0]; sk = np.zeros(len(X)); sk[isb] = SINK * np.clip((.035 - d) / .02, 0, 1); lo = np.full(wd.max() + 1, 9.); np.minimum.at(lo, wd, sk); thin[j] = X - nb * lo[wd][:, None]
    is_ = lambda *n: np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0] in n]); scalp = np.where(is_('skin'), np.clip(fig.x[:, 2] / .008 + .3, 0, 1), 0) * (fig.x[:, 2] > 0) * cap; sw = np.zeros(fig.weld.max() + 1); np.maximum.at(sw, fig.weld, scalp); sw = sw[fig.weld][:, None] * .013; farX = [thin[0] + weldn(thin[0], fig.f, fig.weld) * sw, thin[1] + weldn(thin[1], fig.f, fig.weld) * sw]
    hd = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0] in ('skin', 'hair', 'beard', 'curls')]) & (fig.a[:, 1] > joints(fig.v)[0][IDX['neck_01'], 1]); helm_ = np.isin(fig.kind, [k for k, q in enumerate(fig.kinds) if q[0].startswith('metal')])
    for lod, tgt in (('hero', hero - len(cfh)), ('mid', (MID_WRAP if fig.cloth.get('laid') else MID) - len(cfm)), ('far', FAR - (0 if cff is None else len(cff)))):
        if lod != 'hero': P6 = np.concatenate(thin, 1) if fig.seated else thin[0]
        if lod == 'far': P6 = np.concatenate(farX, 1) if fig.seated else farX[0]
        if lod == 'far': # colour per corner: texture seams do not matter any more
            m = scraps(fig, levels['mid'], .012); rep = np.full(fig.weld.max() + 1, -1); rep[fig.weld[m.ravel()]] = m.ravel(); fw = rep[fig.weld[m]]; g = geo.decimate(P6, fw, np.arange(fig.n), tgt, np.where(hd, 200., np.where(helm_, 6., np.where(fig.kind == [q[0] for q in fig.kinds].index('skin'), 5., 1.5))), 3.)
        else: src = scraps(fig, fig.f, .004) if lod == 'hero' else levels['hero'][~np.isin(fig.kind[levels['hero'][:, 0]], [k for k, q in enumerate(fig.kinds) if q[0] in ('beard', 'teeth')])]; src = src if lod == 'hero' else scraps(fig, src, .008); g = geo.decimate(P6, src, fig.weld, tgt, imp if lod == 'hero' else np.where(hd, 40., np.where(fig.reg == HAIR, 5., np.minimum(imp, 12.))), 3.)
        levels[lod] = g; print(name, lod, len(g), round(time.time() - t0, 1), flush=True)
    sm = np.asarray(Image.fromarray(alb).resize((96, 96), Image.BOX)); ij = lambda uv: (np.clip(((1 - uv[:, 1]) * 96), 0, 95).astype(int), np.clip(uv[:, 0] * 96, 0, 95).astype(int)); A2 = np.asarray(Image.fromarray(alb).resize((256, 256), Image.BOX)); i2 = (np.clip((1 - fig.uv01[:, 1]) * 256, 0, 255).astype(int), np.clip(fig.uv01[:, 0] * 256, 0, 255).astype(int)); colour = np.concatenate([A2[i2], (np.where(fig.seated, fig.ao, fig.aoS)[:, None] * 255).astype(np.uint8)], 1); hcol = (np.append(enc(srgb(look[1]) * .85), .8) * 255).astype(np.uint8); colour[scalp > .4, :3] = hcol[:3]; colour = (colour, np.tile(hcol, (0 if cff is None else len(CD['far'][0]), 1)))
    blob = b''; meta = dict(name=name, seated=fig.seated, texel=round(fig.texel / size, 6), hairSheet=Hd.CUT.get(name, 'full'), lods={})
    for lod in ('mid', 'far', 'hero'):
        fig.a, fig.b = full if lod == 'hero' else farX if lod == 'far' else thin
        raw, d = pack_lod(fig, reorder(levels[lod], np.arange(fig.n)), CD[lod], colour if lod == 'far' else None); z = zlib.compress(raw, 9)
        if save: open(f'{out}/{name}_{lod}.bin', 'wb').write(z)
        meta['lods'][lod] = dict(**d, bytes=len(z))
    J, T = joints(fig.v); meta['joints'] = J.round(4).tolist(); meta['tails'] = [T[IDX[b]].round(4).tolist() for b in ('head', 'hand_l', 'hand_r', 'ball_l', 'ball_r')]
    rel = lambda M: 0; feet = np.linalg.norm(0); lowp = fig.v[:13380][np.isin(np.argmax(W[:13380], 1), [IDX['pelvis'], IDX['thigh_l'], IDX['thigh_r']])]; lp = skin(fig.v[:13380], W[:13380], fig.M1); pj = fig.M1[0, :, :3] @ J[0] + fig.M1[0, :, 3]; meta['seatUp'] = round(float(pj[1] - .44), 4)
    if save:
        q = dict(method=6)
        for lod, sz, qa, qn, qo in (('hero', size, 78, 48, 60), ('mid', 512, 80, 74, 65)):
            f = lambda im, s: Image.fromarray(im).resize((s, s), Image.LANCZOS) if s != im.shape[0] else Image.fromarray(im)
            f(alb, sz).save(f'{out}/{name}_{lod}_c.webp', quality=qa, **q); f(nor, sz).save(f'{out}/{name}_{lod}_n.webp', quality=qn, **q); f(orm, sz // 2).save(f'{out}/{name}_{lod}_m.webp', quality=qo, **q)
        json.dump(meta, open(f'{B.WORK}/out/{name}.json', 'w'))
    pickle.dump(dict(fig=None, levels=levels), open(f'{B.WORK}/out/{name}_lv.pkl', 'wb')); print(name, 'built', round(time.time() - t0, 1), {k: (v['tris'], v['bytes']) for k, v in meta['lods'].items()}, 'textures', sum(os.path.getsize(f'{out}/{name}_{l}_{c}.webp') for l in ('hero', 'mid') for c in 'cnm') if save else '', flush=True); return fig, levels, alb
def fig_dp(fig): return H.shell(fig.v, fig.L, 'none' if False else LOOK[fig.name][2], LOOK[fig.name][3])[1]
if __name__ == '__main__':
    for n in sys.argv[1:]:
        try: build(n)
        except Exception: import traceback; print('FAILED', n); traceback.print_exc()
