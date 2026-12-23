"""Arms and armour of gladiators in Flavian form, and the tools of the arena staff. Shapes follow the helmets and greaves from the gladiators'
barracks at Pompeii (before AD 79), the Zliten mosaic and the reliefs named in docs/PEOPLE.md. Sizes are read from photographs, so they are approximate."""
import json, subprocess, os
import numpy as np
import geo, body as B, hair as H
from body import *
import figure as Fg
HERE = os.path.dirname(os.path.abspath(__file__))
def clip(fig, name, t=0., pole=False):
    r = subprocess.run(['node', f'{HERE}/clip_pose.mjs'], input=json.dumps(dict(joints=joints(fig.v)[0].tolist(), clip=name, t=t, pole=pole)), capture_output=True, text=True); return np.array(json.loads(r.stdout)).reshape(-1, 3, 4)
def grid(P, closed=False): # points m x n -> verts, faces
    m, n = P.shape[:2]; i = np.arange(m * n).reshape(m, n); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); return P.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def solid(P, N, th): # plate with thickness and closed edges
    a, f = grid(P); b, _ = grid(P - N * th); n = len(a); m, k = P.shape[:2]; i = np.arange(n).reshape(m, k); rim = np.concatenate([i[0, :], i[1:, -1], i[-1, ::-1][1:], i[::-1, 0][1:]]); r, s = rim[:-1], rim[1:]; g = np.concatenate([f, f[:, ::-1] + n]); V = np.concatenate([a, b]); e = len(V); V = np.concatenate([V, a[rim], b[rim]]); L = len(rim); j = np.arange(L - 1); return V, np.concatenate([g, np.stack([e + j, e + L + j + 1, e + L + j], 1), np.stack([e + j, e + j + 1, e + L + j + 1], 1)])
def fixwind(p, f, c): # faces look away from c
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); return f[:, ::-1] if (n * (p[f].mean(1) - c)).sum() < 0 else f
class Kit:
    def __init__(s, fig): s.fig = fig; s.v = fig.v; s.J = joints(fig.v)[0]; s.L = fig.L; s.poses = {}
    def w(s, bone, n): w = np.zeros((n, len(BONES))); w[:, IDX[bone]] = 1; return w
    def put(s, kind, p, f, bone, uv=None, x=None, dens=1., imp=1.5, pose=None, weights=None):
        if kind == 'net' or (getattr(s, 'hang', 0) and bone == 'lowerarm_l' and kind == 'metal:iron'): kind = kind + ':hang'; M = s.pose(*pose); b = IDX['hand_l']; p = p - (M[b, :, :3] @ s.J[b] + M[b, :, 3]) + s.J[b]; pose = None; bone = 'hand_l'
        if pose is not None: M = s.pose(*pose); b = IDX[bone]; p = (p - M[b, :, 3]) @ M[b, :, :3]
        s.fig.add(kind, p, f, s.w(bone, len(p)) if weights is None else weights, uv if uv is not None else boxmap(p, f), Fg.PLAIN, dens, x=x if x is not None else p, imp=imp)
    def pose(s, name, t=0., pole=False):
        k = (name, t, pole)
        if k not in s.poses: s.poses[k] = clip(s.fig, *k)
        return s.poses[k]
    def at(s, name, bone, t=0., pole=False): M = s.pose(name, t, pole); b = IDX[bone]; return M[b, :, :3] @ s.J[b] + M[b, :, 3]
    def rod(s, kind, path, r, bone, pose=None, nv=8, dens=1., taper=None):
        path = np.array(path, float); n = len(path); t = np.gradient(path, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); h = np.array([0, 0, 1.]) if abs(t[0, 2]) < .8 else np.array([0, 1., 0]); P = []; UV = []; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); r = np.broadcast_to(r, (n,)) if taper is None else r * np.array(taper)
        for i in range(n):
            u = np.cross(t[i], h); u /= np.linalg.norm(u); h = np.cross(u, t[i])
            for a in np.linspace(0, 2 * np.pi, nv + 1): P.append(path[i] + (np.cos(a) * u + np.sin(a) * h) * r[i]); UV.append((a * r.max(), l[i]))
        p, f = grid(np.array(P).reshape(n, nv + 1, 3)); f = fixwind(p, f, path.mean(0)) if n < 4 else f; m = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); c = path[np.minimum(f.min(1) // (nv + 1), n - 1)]; f = f[:, ::-1] if (m * (p[f].mean(1) - c)).sum() < 0 else f; caps = [];
        s.put(kind, p, f, bone, np.array(UV), dens=dens, pose=pose, x=np.stack([np.array(UV)[:, 0], np.array(UV)[:, 1], np.zeros(len(p))], 1))
def boxmap(p, f):
    e = np.ptp(p, 0); i = np.argsort(-e); n = B.normals(p, f); side = (n[:, i[2]] > 0) * (e[i[0]] + .01); t = p[:, i[2]] - p[:, i[2]].mean(); return np.stack([p[:, i[0]] + side + .9 * t, p[:, i[1]] + .5 * t], 1) # a little aslant, so that thin edges get some room too

def helmet(k, kind):
    """Bronze helmet round the head, in the rest pose. kind: brim (murmillo, thraex, hoplomachus), secutor, provocator."""
    L = k.L; s = L['h'] / .225; c = np.array([0, L['eye'][1] + .030 * s, L['mid'][2] + .004]); hv = k.v[:13380][W[:13380, IDX['head']] > .7]; rx = np.abs(hv[hv[:, 1] > c[1], 0]).max() + .017; zf = hv[(hv[:, 1] > c[1] - .01) & (hv[:, 1] < c[1] + .03), 2].max() - c[2] + .018; zb = c[2] - hv[hv[:, 1] > c[1], 2].min() + .017; top = L['top'] - c[1] + .020; nose = hv[:, 2].max() - c[2] + .016; chin = c[1] - L['chin'] + .012
    R = lambda ph: 1 / np.sqrt((np.sin(ph) / rx) ** 2 + (np.cos(ph) / np.where(np.cos(ph) > 0, zf, zb)) ** 2); pt = lambda ph, r, y: np.stack([np.sin(ph) * r, y, np.cos(ph) * r], -1) + c
    ph = np.linspace(-np.pi, np.pi, 49); el = np.linspace(0, np.pi / 2, 13); PH, E = np.meshgrid(ph, el, indexing='ij'); dome = pt(PH, R(PH) * np.cos(E), top * np.sin(E) ** .92); p, f = grid(dome); f = fixwind(p, f, c); k.put('metal:bronze', p, f, 'head', np.stack([PH.ravel() * .1, E.ravel() * .12], 1), np.stack([PH.ravel(), E.ravel(), 0 * E.ravel()], 1), 1.6, 3.)
    if kind == 'brim': # broad brim, raised over the brow and dropped behind
        t = np.linspace(0, 1, 7); PH, T = np.meshgrid(ph, t, indexing='ij'); w = np.where(np.abs(PH) < 2.0, .070, .062) + .012 * np.cos(PH); y = -.004 - .030 * T * (1 - .9 * np.exp(-(PH / .55) ** 2)) - .055 * T * np.clip((np.abs(PH) - 1.9) / .8, 0, 1) + .012 * T * np.exp(-(PH / .5) ** 2); P = pt(PH, R(PH) + w * T, y); n = np.zeros_like(P); n[..., 1] = 1; p, f = solid(P, n, .003); f = fixwind(p, f, p.mean(0)); k.put('metal:bronze', p, f, 'head', dens=1.3, imp=3., x=p * 0)
    if kind in ('brim', 'provocator'): # two visor plates that meet at the middle, with round eye grilles
        a = np.linspace(-1.95, 1.95, 41); t = np.linspace(0, 1, 15); PH, T = np.meshgrid(a, t, indexing='ij'); depth = chin * (1 - .30 * np.clip((np.abs(PH) - .8) / 1.1, 0, 1)); fr = np.clip(np.cos(PH), 0, 1); r = R(PH) * (1 + .02 * np.sin(np.pi * T)); r = r + (nose - zf) * fr ** 3 * np.sin(np.pi * np.clip(T * 1.05, 0, 1)) ** .7 - .016 * T ** 3 * fr; P = pt(PH, r + .002, -.002 - depth * T); p, f = grid(P); f = fixwind(p, f, c - [0, .05, 0]); k.put('metal:grille', p, f, 'head', np.stack([PH.ravel() * .1, -T.ravel() * .16], 1), np.stack([PH.ravel(), T.ravel(), 0 * T.ravel()], 1), 2.2, 4.)
    if kind == 'secutor': # smooth egg closed to the chin; two small eye holes
        t = np.linspace(0, 1, 17); PH, T = np.meshgrid(ph, t, indexing='ij'); fr = np.clip(np.cos(PH), 0, 1); r = R(PH) + (nose - zf + .004) * fr ** 2 * np.sin(np.pi * np.clip(T, 0, 1)) ** .8 - .012 * T ** 3; back = np.clip((np.abs(PH) - 1.9) / .9, 0, 1); r = r + .045 * back * T ** 2.5; P = pt(PH, r, -(chin * (1 - .25 * back)) * T); p, f = grid(P); f = fixwind(p, f, c - [0, .06, 0]); k.put('metal:secutor', p, f, 'head', np.stack([PH.ravel() * .1, -T.ravel() * .16], 1), np.stack([PH.ravel(), T.ravel(), 0 * T.ravel()], 1), 2.2, 4.)
    if kind == 'provocator' or kind == 'brim': # neck guard behind
        a = np.linspace(1.85, 2 * np.pi - 1.85, 17); t = np.linspace(0, 1, 7); PH, T = np.meshgrid(a, t, indexing='ij'); w = (.060 if kind == 'provocator' else .018); P = pt(PH, R(PH) + w * T ** 2 * np.clip(-np.cos(PH) + .4, 0, 1), -.002 - .075 * T); p, f = grid(P); f = fixwind(p, f, c - [0, .03, 0]); k.put('metal:bronze', p, f, 'head', np.stack([PH.ravel() * .1, T.ravel() * .1], 1), x=p * 0, dens=1.2, imp=2.)
    # crest: outline in the middle plane, angle from front over the top to the back
    zmid = lambda a: np.array([0, top * np.sin(a) if np.sin(a) > 0 else 0, (zf if np.cos(a) > 0 else zb) * np.cos(a)]) + c; hs = {'murmillo': [(20, .012), (32, .085), (70, .090), (120, .078), (158, .050), (172, .010)], 'thraex': [(18, .02), (30, .060), (60, .070), (110, .062), (150, .040), (170, .012)], 'hoplomachus': [(20, .012), (34, .055), (70, .070), (120, .062), (160, .034), (172, .010)], 'secutor': [(35, .004), (60, .020), (100, .022), (150, .016), (170, .004)], 'provocator': []}[k.fig.name]
    if hs:
        a = np.linspace(hs[0][0], hs[-1][0], 25); h = np.interp(a, *zip(*hs)); ar = np.radians(a); inn = np.array([zmid(x) for x in ar]) - [0, .004, 0]; d = np.stack([0 * ar, np.sin(ar), np.cos(ar)], 1); out = inn + d * (h[:, None] + .004); th = .006; V = []
        for sg in (1, -1): V.append(np.stack([inn + [sg * th, 0, 0], (inn + out) / 2 + [sg * th * .8, 0, 0], out + [sg * th * .6, 0, 0]], 1))
        P = np.concatenate([V[0], V[1][:, ::-1]], 1); p, f = grid(P); f = fixwind(p, f, p.mean(0)); al_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]); w_ = np.linalg.norm(np.diff(P, axis=1), axis=2).max(0); cw_ = np.concatenate([[0], np.cumsum(w_)]); k.put('metal:bronze', p, f, 'head', np.stack([np.repeat(al_, 6), np.tile(cw_, len(al_))], 1), x=p * 0, dens=1.0, imp=2.)
        if k.fig.name == 'thraex': # griffin head at the front of the crest
            o = out[2]; k.rod('metal:bronze', [o + [0, -.030, -.004], o + [0, .006, .004], o + [0, .026, .016], o + [0, .024, .036], o + [0, .008, .050], o + [0, -.004, .048]], .011, 'head', nv=8, taper=[1.2, 1.1, 1.25, 1.1, .7, .15]); [k.rod('metal:bronze', [o + [e * .006, .028, .012], o + [e * .010, .052, .000]], .004, 'head', nv=5, taper=[1, .2]) for e in (1, -1)]
        else: # hair plume on the crest
            if k.fig.name == 'murmillo': # a continuous brush of dyed horsehair
                j = np.arange(3, 23); up = .058 * np.sin(np.pi * np.clip((j - 2.) / 21, 0, 1)) ** .5; base = out[j]; V = []
                for sg in (1, -1): V.append(np.stack([base + [sg * .006, 0, 0], base + d[j] * up[:, None] * .5 + [sg * .013, 0, 0] - [0, 0, .004], base + d[j] * up[:, None] + [sg * .009, 0, 0] - [0, 0, .012]], 1))
                P = np.concatenate([V[0], V[1][:, ::-1]], 1); p, f = grid(P); f = fixwind(p, f, p.mean(0)); T_, J_ = np.meshgrid([0, .5, 1, 1, .5, 0], j * .010); k.put('plume', p, f, 'head', np.stack([J_.ravel(), T_.ravel() * .05 + (np.arange(6) > 2)[None].repeat(len(j), 0).ravel() * .06], 1), np.stack([J_.ravel(), T_.ravel(), 0 * J_.ravel()], 1), 1.2, 2.)
    if k.fig.name in ('hoplomachus', 'provocator', 'thraex'):
        for e in (1, -1): b = c + [e * (rx + .004), .030, .012]; k.rod('metal:bronze', [b, b + [e * .006, .035, 0]], .006, 'head', nv=6); k.rod('feather', [b + [e * .006, .03, 0], b + [e * .012, .09, -.006], b + [e * .016, .16, -.018], b + [e * .014, .215, -.045]], .012, 'head', nv=6, dens=.8, taper=[.4, 1.1, 1.2, .3])

def sleeve(k, side, kind, bones, off, ridge, pitch, cut=(0., 1.), front=None, rigid=None):
    """A padded or metal cover grown from the skin of a limb. cut: from the start of the first bone to the end of the last."""
    f, _ = tris(('body',)); a = k.J[IDX[f'{bones[0]}_{side}']]; b = k.J[IDX[f'{bones[-1]}_{side}']]; chain = np.array([k.J[IDX[f'{q}_{side}']] for q in bones]); sl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(chain, axis=0), axis=1))]); v = k.v[:13380]; best = np.full(len(v), 9.); al = np.zeros(len(v))
    for i in range(len(chain) - 1):
        d = chain[i + 1] - chain[i]; t = ((v - chain[i]) @ d) / (d @ d); tc = np.clip(t, -.3 if i == 0 else 0, 1.3 if i == len(chain) - 2 else 1); r = np.linalg.norm(v - chain[i] - tc[:, None] * d, axis=1); m = r < best; best = np.where(m, r, best); al = np.where(m, sl[i] + tc * (sl[i + 1] - sl[i]), al)
    w = W[:13380][:, [IDX[f'{q}_{side}'] for q in (('clavicle', 'upperarm', 'lowerarm', 'hand') if 'upperarm' in bones else ('thigh', 'calf', 'foot'))]].sum(1); hs = W[:13380][:, [IDX[q] for q in FINGERS]].sum(1); T = sl[-1]; ok = (w > .55) & (al > cut[0] * T) & (al < cut[1] * T) & (hs < .4)
    if front is not None: ok &= (v[:, 2] > np.interp(al, sl, chain[:, 2]) + front)
    g = f[ok[f].all(1)]; u = np.unique(g); mp = np.full(len(v), -1); mp[u] = np.arange(len(u)); p, g = v[u], mp[g]; n = B.normals(v, f)[u]; ww = W[u]; A = al[u]; p, g, (n, ww, A) = H.subdivide(p, g, [n, ww, A[:, None]]); A = A[:, 0]
    if ridge: p, g, (n, ww, A) = H.subdivide(p, g, [n, ww, A[:, None]]); A = A[:, 0]
    if rigid: p = H.smooth(p, g, 12, .5) + 0
    n /= np.linalg.norm(n, axis=1, keepdims=True); edge = np.minimum(A - cut[0] * T, cut[1] * T - A); taper = np.clip(edge / .012, 0, 1) ** .5; p = p + n * (off * (.55 + .45 * taper) + ridge * np.abs(np.sin(np.pi * A / pitch)) ** .7 * taper)[:, None]
    if rigid: ww = k.w(f'{rigid}_{side}', len(p))
    ax = chain[-1] - chain[0]; ax /= np.linalg.norm(ax); q = p - np.stack([np.interp(A, sl, chain[:, i]) for i in range(3)], 1); e1 = np.cross(ax, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1); an = np.arctan2(q @ e1, -(q @ e2)); cutf = np.ptp(an[g], axis=1) < 3; g = g[cutf] if not front else g
    k.put(kind, p, g, 'pelvis', np.stack([an * .055, A], 1), np.stack([an, A, np.full(len(A), pitch)], 1), 1.0, 1.2, weights=ww)

def belt(k):
    waist = 1.0 * k.J[0][1] / .94 + .012; v = k.v[:13380]; m = W[:13380][:, [IDX[b] for b in ('pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r')]].sum(1) > .8; rows = []; a = np.linspace(-np.pi, np.pi, 41)
    for y in np.linspace(-.055, .055, 7):
        q = v[m & (np.abs(v[:, 1] - waist - y) < .02)][:, [0, 2]]; c = np.array([0, q[:, 1].mean()]); d = np.stack([np.sin(a), np.cos(a)], 1); from scipy.spatial import ConvexHull; e = ConvexHull(q - c).equations; t = d @ e[:, :2].T; r = np.where(t > 1e-6, -e[:, 2] / np.maximum(t, 1e-6), 9).min(1) + .013 + .004 * np.cos(y / .055 * np.pi / 2); rows.append(np.stack([c[0] + d[:, 0] * r, np.full(41, waist + y), c[1] + d[:, 1] * r], 1))
    p, f = grid(np.array(rows)); f = fixwind(p, f, [0, waist, p[:, 2].mean()]); w = np.zeros((len(p), len(BONES))); w[:, IDX['spine_01']] = .5; w[:, IDX['pelvis']] = .5; A, Y = np.meshgrid(a, np.linspace(0, 1, 7)); k.put('metal:belt', p, f, 'pelvis', np.stack([A.ravel() * .15, Y.ravel() * .11], 1), np.stack([A.ravel(), Y.ravel(), 0 * A.ravel()], 1), 1.2, 2., weights=w)

def scutum(k, h=1.0, w=.64, rad=.46, kind='shield:scutum', fwd=.10, drop=-.06, pose=('guard', 0.)):
    hand = k.at('guard', 'hand_l'); a = np.linspace(-w / 2, w / 2, 17) / rad; t = np.linspace(-h / 2, h / 2, 21); A, T = np.meshgrid(a, t, indexing='ij'); n = np.stack([np.sin(A), 0 * A, np.cos(A)], -1); P = n * rad - [0, 0, rad]; P[..., 1] = T; yaw = np.radians(-6); Ry = ry(np.degrees(yaw)); tilt = rx(6); o = hand + [-.06, drop, fwd]; Rm = Ry @ tilt; p, f = solid(P, n, .012); f = fixwind(p, f, p.mean(0)); uvx = np.stack([P[..., 0], P[..., 1], 0 * A], -1).reshape(-1, 3); nn = len(uvx); X = np.zeros((len(p), 3)); X[:nn] = np.stack([A.ravel() * rad / (w / 2), T.ravel() / (h / 2), np.full(nn, 1)], 1); X[nn:2 * nn] = np.stack([A.ravel() * rad / (w / 2), T.ravel() / (h / 2), np.full(nn, 2)], 1); q = p @ Rm.T + o; k.put(kind, q, f, 'lowerarm_l', x=X, dens=.8, imp=1.2, pose=pose)
    b = np.linspace(-1, 1, 9); u = np.linspace(-1, 1, 7); BB, U = np.meshgrid(b, u, indexing='ij'); hh = .055 * np.sqrt(np.clip(1 - np.maximum(np.abs(BB) ** 2, np.abs(U) ** 2) * .98, 0, 1)); sz = (.055, .13) if h > .7 else (.045, .045); P = np.stack([U * sz[0], BB * sz[1], hh * .9 + .004 - (U * sz[0]) ** 2 / (2 * rad)], -1); p, f = grid(P); f = fixwind(p, f, p.mean(0) - [0, 0, .05]); k.put('metal:bronze', p @ Rm.T + o, f, 'lowerarm_l', x=p * 0, dens=1., pose=pose, imp=1.5)
    for y in (-h / 2, h / 2): e = np.array([[np.sin(x) * rad, y, np.cos(x) * rad - rad - .006] for x in a]); k.rod('metal:bronze', e @ Rm.T + o, .009, 'lowerarm_l', pose=pose, nv=6)
    for x in (a[0], a[-1]): e = np.array([[np.sin(x) * rad, y, np.cos(x) * rad - rad - .006] for y in t[::2]]); k.rod('metal:bronze', e @ Rm.T + o, .009, 'lowerarm_l', pose=pose, nv=6)
def round_shield(k, r=.19):
    hand = k.at('guard', 'hand_l'); a = np.linspace(0, 2 * np.pi, 33); t = np.linspace(0, 1, 9); A, T = np.meshgrid(a, t, indexing='ij'); z = .075 * np.sqrt(np.clip(1 - T ** 2 * .96, 0, 1)); P = np.stack([np.cos(A) * r * T, np.sin(A) * r * T, z], -1); p, f = grid(P); f = fixwind(p, f, [0, 0, -.3]); back = P * [1, 1, .85]; k.put('metal:shield', p @ (ry(-6) @ rx(4)).T + hand + [-.02, 0, .045], f, 'hand_l', x=np.stack([A.ravel(), T.ravel(), 0 * A.ravel()], 1), dens=1.3, pose=('guard', 0.), imp=2.)
def blade(k, kind='gladius', length=.46, bone='hand_r', pose=('guard', 0.)):
    """In the guard pose the weapon points forward and a little up."""
    M = k.pose(*pose); b = IDX[bone]; s = bone[-1]; grip = np.mean([k.at(pose[0], f'{q}_02_{s}') if False else (M[IDX[f'{q}_02_{s}'], :, :3] @ k.J[IDX[f'{q}_02_{s}']] + M[IDX[f'{q}_02_{s}'], :, 3]) for q in ('index', 'pinky')], 0); g1 = np.mean([(M[IDX[f'{q}_01_{s}'], :, :3] @ k.J[IDX[f'{q}_01_{s}']] + M[IDX[f'{q}_01_{s}'], :, 3]) for q in ('index', 'pinky')], 0); idx = M[IDX[f'index_01_{s}'], :, :3] @ k.J[IDX[f'index_01_{s}']] + M[IDX[f'index_01_{s}'], :, 3]; pk = M[IDX[f'pinky_01_{s}'], :, :3] @ k.J[IDX[f'pinky_01_{s}']] + M[IDX[f'pinky_01_{s}'], :, 3]; ax = idx - pk; ax /= np.linalg.norm(ax); fd = g1 - (M[b, :, :3] @ k.J[b] + M[b, :, 3]); fd /= np.linalg.norm(fd); ax = ax * .80 + fd * .60; ax /= np.linalg.norm(ax); o = grip * .55 + g1 * .45 + (M[b, :, :3] @ np.zeros(3)); up = np.array([0, 1., 0]); sd = np.cross(ax, up); sd /= np.linalg.norm(sd); up = np.cross(sd, ax); k.grip = (o, ax, up, sd); F_ = lambda x, y, z: o + ax * x + up * y + sd * z
    if kind == 'none': return
    k.rod('wood', [F_(-.055, 0, 0), F_(-.02, 0, 0), F_(.02, 0, 0), F_(.055, 0, 0)], .0135, bone, pose, taper=[.9, 1.05, 1.05, .9]); k.rod('ivory', [F_(-.085, 0, 0), F_(-.07, 0, 0), F_(-.055, 0, 0)], .022, bone, pose, taper=[.3, 1, .6]); k.rod('ivory', [F_(.055, 0, 0), F_(.062, 0, 0), F_(.075, 0, 0)], .028, bone, pose, taper=[.6, 1, .7])
    n = 14; t = np.linspace(0, 1, n); w = (.024 * np.clip((1 - t) / .22, 0, 1) ** .7) if kind != 'sica' else .017 * np.clip((1 - t) / .4, 0, 1) ** .6; cy = 0 * t if kind != 'sica' else np.where(t > .5, (t - .5) ** 1.5 * .36, 0); X = .075 + t * length * (1 if kind != 'sica' else .92); ring = [np.stack([F_(X[i], cy[i] + w[i], 0), F_(X[i], cy[i], .0045 * (1 - .6 * t[i])), F_(X[i], cy[i] - w[i], 0), F_(X[i], cy[i], -.0045 * (1 - .6 * t[i])), F_(X[i], cy[i] + w[i], 0)]) for i in range(n)]; p, f = grid(np.array(ring)); m = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); ce = np.repeat([r[1:4:2].mean(0) for r in ring], 5, 0); f = f[:, ::-1] if (m * (p[f].mean(1) - ce[f].mean(1))).sum() < 0 else f; k.put('metal:iron', p, f, bone, np.stack([np.tile([0, .03, .06, .09, .12], n), np.repeat(X, 5)], 1), pose=pose, x=p * 0, imp=2.)
def pole(k, kind, length, back, pose=('guard', 0.), bone='hand_r', r=.013, two=None):
    blade(k, 'none', bone=bone, pose=pose); o, ax, up, sd = k.grip
    if two is not None: ax = two - o; ax /= np.linalg.norm(ax); sd = np.cross(ax, [0, 1., 0]); sd /= np.linalg.norm(sd); up = np.cross(sd, ax)
    F_ = lambda x, y=0, z=0: o + ax * x + up * y + sd * z; k.rod('wood', [F_(x) for x in np.linspace(-back, length - back, 7)], r, bone, pose); e = length - back
    if kind == 'spear': n = 7; t = np.linspace(0, 1, n); w = .019 * np.sin(np.pi * np.clip(t * .85 + .12, 0, 1)); k.rod('metal:iron', [F_(e - .06), F_(e + .02)], .015, bone, pose, taper=[1, .6]); p, f = grid(np.array([[F_(e + .02 + .17 * a, b), F_(e + .02 + .17 * a, 0, .004), F_(e + .02 + .17 * a, -b), F_(e + .02 + .17 * a, 0, -.004), F_(e + .02 + .17 * a, b)] for a, b in zip(t, w)])); k.put('metal:iron', p, f, bone, pose=pose, x=p * 0)
    if kind == 'trident':
        k.rod('metal:iron', [F_(e - .10), F_(e + .02)], .016, bone, pose)
        for z in (-1, 0, 1): k.rod('metal:iron', [F_(e, 0, 0), F_(e + .03, 0, z * .05), F_(e + .09, 0, z * .065), F_(e + .22, 0, z * .062), F_(e + .26, 0, z * .060)], .0065, bone, pose, taper=[1.3, 1.2, 1, .9, .1])
def galerus(k):
    a = k.J[IDX['upperarm_l']]; u = np.linspace(-1, 1, 13); t = np.linspace(0, 1, 11); U, T = np.meshgrid(u, t, indexing='ij'); th = U * 1.3; r = .083 + .012 * T + .035 * T ** 3; P = np.stack([a[0] - .012 + np.cos(th) * r, a[1] - .075 + .215 * T * (1 - .12 * U ** 2), a[2] + np.sin(th) * r], -1); n = np.stack([np.cos(th), 0 * U, np.sin(th)], -1); p, f = solid(P, n, .003); f = fixwind(p, f, p.mean(0)); w = np.zeros((len(p), len(BONES))); w[:, IDX['clavicle_l']] = .6; w[:, IDX['upperarm_l']] = .4; m = U.size; X = np.zeros((len(p), 3)); X[:2 * m] = np.tile(np.stack([U.ravel(), T.ravel(), 0 * U.ravel()], 1), (2, 1)); k.put('metal:galerus', p, f, 'clavicle_l', x=X, dens=1.2, weights=w, imp=2.)
def net(k):
    k.hang = 1
    """Throwing net gathered in the left hand."""
    o = k.at('guard', 'hand_l', pole=True); n = 13; t = np.linspace(0, 1, 13)
    for d in (1, -1):
        for i in range(n): a = 2 * np.pi * i / n + d * t * 5.0; r = .018 + .075 * np.sin(np.pi * np.clip(t * .8 + .05, 0, 1)) * (1 + .3 * np.sin(3 * a)); k.rod('net', np.stack([o[0] + np.cos(a) * r, o[1] - .02 - .62 * t, o[2] + .05 + np.sin(a) * r * .8], 1), .0022, 'lowerarm_l', ('guard', 0., True), nv=3, dens=.3)
    for i in range(n): a = 2 * np.pi * i / n + 5; k.rod('metal:iron', [o + [np.cos(a) * .05, -.63, .05 + np.sin(a) * .04], o + [np.cos(a) * .05, -.655, .05 + np.sin(a) * .04]], .006, 'lowerarm_l', ('guard', 0., True), nv=5, dens=.3)
def breastplate(k):
    v = k.v[:13380]; f, _ = tris(('body',)); from embreex import rtcore_scene; from embreex.mesh_construction import TriangleMesh; c = k.J[IDX['spine_03']] + [0, .115, 0]; u = np.linspace(-1, 1, 17); t = np.linspace(-1, 1, 15); U, T = np.meshgrid(u, t, indexing='ij'); X = U * .135; Y = c[1] + T * .105 - .02 * (T > .3) * (T - .3) * np.cos(U * np.pi) ; R = rtcore_scene.EmbreeScene(); TriangleMesh(R, (v[f] * 100).astype(np.float32)); o = np.stack([X, Y, np.full_like(X, .6)], -1).reshape(-1, 3); h = R.run((o * 100).astype(np.float32), np.tile([0, 0, -1], (len(o), 1)).astype(np.float32), query='DISTANCE'); Z = (.6 - np.asarray(h) / 100).reshape(U.shape); from scipy.ndimage import gaussian_filter, maximum_filter; Z = gaussian_filter(maximum_filter(Z, 3), 1.6) + .012; P = np.stack([X, Y, Z], -1); n = np.zeros_like(P); n[..., 2] = 1; p, g = solid(P, n, .004); g = fixwind(p, g, p.mean(0)); m = U.size; q = np.zeros((len(p), 3)); q[:2 * m] = np.tile(np.stack([U.ravel(), T.ravel(), 0 * U.ravel()], 1), (2, 1)); k.put('metal:breast', p, g, 'spine_03', x=q, dens=1.3, imp=2.)
    for e in (1, -1): # straps over the shoulder and round the back
        pts = []; J = k.J
        for y0, z0, x0 in ((c[1] + .09, .4, .11), (c[1] + .20, .4, .10)): pts.append((x0, y0, z0))
        tree = __import__('scipy.spatial', fromlist=['cKDTree']).cKDTree(v); N = B.normals(v, f); way = [[e * .115, c[1] + .09, Z.max() - .02], [e * .11, J[IDX['neck_01'], 1] - .035, J[IDX['neck_01'], 2] + .03], [e * .10, J[IDX['neck_01'], 1] - .03, J[IDX['neck_01'], 2] - .05], [e * .06, c[1] + .06, -.14], [-e * .06, c[1] - .06, -.14], [-e * .17, c[1] - .09, 0], [-e * .13, c[1] - .09, .12]]; w = np.array(way); s = np.linspace(0, len(w) - 1, 33); pth = np.stack([np.interp(s, range(len(w)), w[:, i]) for i in range(3)], 1); j = tree.query(pth)[1]; pth = v[j] + N[j] * .006; pth = np.array([pth[max(0, i - 2):i + 3].mean(0) for i in range(33)]); k.rod('leather', pth, .008, 'spine_03', nv=6)
def cornu(k):
    m = k.L['eye'] + [0, -.066, .032]; M = k.pose('blow', 2.5); b = IDX['head']; o = M[b, :, :3] @ m + M[b, :, 3]; a = np.linspace(0, 1, 40); R = .36; th = np.radians(-8 + 285 * a); C = o + np.array([0, -R * np.sin(np.radians(8)) * 0 - .02, .05]); pth = np.stack([o[0] + .10 * a + .06 * np.sin(a * np.pi), o[1] - R * .1 + R * np.sin(np.radians(-90) + th * 0 + np.radians(0)) * 0 - R * np.sin(th) * 1, o[2] + .02 + R * (1 - np.cos(th))], 1); pth[:, 2] = o[2] + R * 1.0 - R * np.cos(th); k.rod('metal:bronze', pth, .010, 'spine_03', ('blow', 2.5), nv=9, taper=(.7 + 1.0 * a + 7.0 * np.clip((a - .88) / .12, 0, 1) ** 2.4)); i, j = 6, 27; k.rod('wood', [pth[i], (pth[i] + pth[j]) / 2, pth[j]], .012, 'spine_03', ('blow', 2.5))

def dress(fig):
    k = Kit(fig); n = fig.name
    if n == 'referee': pole(k, 'staff', 1.55, .35, ('signal', 0.), r=.011); return
    if n == 'musician': cornu(k); return
    belt(k); m = {'retiarius': 'l'}.get(n, 'r'); sleeve(k, m, 'quilt', ('upperarm', 'lowerarm', 'hand'), .007, .006, .020, (.12, 1.0))
    if n == 'murmillo': helmet(k, 'brim'); scutum(k); blade(k); sleeve(k, 'l', 'quilt', ('calf', 'foot'), .007, .006, .024, (.18, .97)); sleeve(k, 'l', 'metal:greave', ('calf', 'foot'), .019, 0, 1, (.30, .95), -.022, 'calf'); sleeve(k, 'r', 'gaiter', ('calf', 'foot'), .005, .003, .018, (.72, 1.0))
    if n == 'secutor': helmet(k, 'secutor'); scutum(k, 1.0, .62); blade(k); sleeve(k, 'l', 'quilt', ('calf', 'foot'), .007, .006, .024, (.18, .97)); sleeve(k, 'l', 'metal:greave', ('calf', 'foot'), .019, 0, 1, (.30, .95), -.022, 'calf'); sleeve(k, 'r', 'gaiter', ('calf', 'foot'), .005, .003, .018, (.72, 1.0))
    if n == 'provocator': helmet(k, 'provocator'); scutum(k, .82, .56); blade(k); breastplate(k); sleeve(k, 'l', 'quilt', ('calf', 'foot'), .007, .006, .024, (.06, .97)); sleeve(k, 'l', 'metal:greave', ('calf', 'foot'), .019, 0, 1, (.08, .94), -.022, 'calf')
    if n in ('thraex', 'hoplomachus'):
        helmet(k, 'brim')
        for s in 'lr': sleeve(k, s, 'quilt', ('thigh', 'calf', 'foot'), .007, .006, .026, (.42, .98)); sleeve(k, s, 'metal:greave', ('calf', 'foot'), .020, 0, 1, (-.12, .94), -.024, 'calf')
        if n == 'thraex': scutum(k, .55, .52, .30, 'shield:parma', .07, 0.); blade(k, 'sica', .40)
        else: round_shield(k); pole(k, 'spear', 1.95, .85)
    if n == 'retiarius': galerus(k); net(k); h2 = k.at('guard', 'hand_l', pole=True); pole(k, 'trident', 1.75, .55, ('guard', 0., True), two=h2 + [0, .03, .06]); [sleeve(k, s, 'gaiter', ('calf', 'foot'), .005, .003, .018, (.72, 1.0)) for s in 'lr']

BRZ, IRON = Fg.srgb('#b98650'), Fg.srgb('#8f8b84')
def paint(kind, q, nn, X, a, m, col, rough, metal, N, F_):
    if kind.endswith(':hang'): kind = kind[:-5]; a = a * 0 + .8
    n1 = F_(q, 40, 3); n2 = F_(q, 260, 2); cav = np.clip(a * 1.4, 0, 1); lerp = lambda c, d, k: c * (1 - k[:, None]) + np.asarray(d) * k[:, None]
    if kind.startswith('metal'):
        t = kind[6:]; c = np.tile(IRON if t == 'iron' else Fg.srgb('#d8a94e') if t == 'gold' else BRZ, (len(q), 1)) * (1 + .10 * n1 + .05 * n2)[:, None]; r = .34 + .10 * n1 + .06 * n2 + .10 * np.clip(geo.noise(q * [40, 300, 40]) * 2 - .6, 0, 1); me = np.full(len(q), .95); nm = nn.copy(); u, v = X[:, 0], X[:, 1]; dark = np.clip(1.15 - cav * 1.1, 0, 1); c = lerp(c, Fg.srgb('#5a3f22'), dark * .75); me -= dark * .4; r += dark * .25
        if t not in ('iron', 'gold'): pa = np.clip(F_(q, 34, 4) * 1.6 - .25 + dark * .5, 0, 1) * .55; c = lerp(c, Fg.srgb('#6a5636'), pa); gr = pa * np.clip(F_(q, 90, 3) + .1, 0, 1) * .6; c = lerp(c, Fg.srgb('#5f7560'), gr); me -= .45 * pa; r += .28 * pa # brown film and a trace of green where the cloth does not reach
        if t == 'grille': # round openings before the eyes and mouth
            x, y = u * .105, v * .155; on = (np.abs(x) < .072) & (np.abs(x) > .006) & (v > .10) & (v < .62); p = .0125; gx = ((x + (np.floor(y / (p * .87)) % 2) * p / 2) / p) % 1 - .5; gy = (y / (p * .87)) % 1 - .5; d = np.hypot(gx, gy); hole = np.clip((.36 - d) / .06, 0, 1) * on; rim = np.exp(-((d - .42) / .06) ** 2) * on; c = lerp(c, [.006, .005, .004], hole); me *= 1 - hole; r = r * (1 - hole) + .95 * hole; c *= (1 + .25 * rim)[:, None]; seam = np.exp(-((x) / .0016) ** 2) + np.exp(-((v - .66) / .012) ** 2) * (np.abs(x) < .08); c = lerp(c, Fg.srgb('#4a3018'), np.clip(seam, 0, 1) * .8)
        if t == 'secutor': x, y = u * .108, v * .165; hole = np.clip((.0145 - np.hypot(np.abs(x) - .033, y - .046)) / .0012, 0, 1); rim = np.exp(-((np.hypot(np.abs(x) - .033, y - .046) - .0175) / .0022) ** 2); c = lerp(c, [.005, .004, .004], hole); me *= 1 - hole; r = r * (1 - hole) + .95 * hole; c *= (1 + .35 * rim)[:, None]; seam = np.exp(-((np.abs(x) - .098) / .0014) ** 2); c = lerp(c, Fg.srgb('#4a3018'), np.clip(seam, 0, 1) * .8)
        if t in ('belt', 'galerus', 'breast', 'greave'): # raised borders and bosses
            if t == 'belt': e = np.minimum(v, 1 - v); st = np.exp(-((e - .12) / .035) ** 2); b = np.exp(-(((u * 7 / np.pi) % 1 - .5) ** 2 * 60 + (v - .5) ** 2 * 60)); lea = np.clip((.09 - e) / .02, 0, 1); c = lerp(c, Fg.srgb('#5b3519'), lea); me *= 1 - lea; c *= (1 + .25 * st + .35 * b)[:, None]; r += .3 * lea
            elif t == 'greave': c *= (1 + .3 * np.exp(-((np.abs(u) - .06) / .05) ** 2))[:, None]; tr = np.exp(-(((v * 20) % 1 - .5) / .08) ** 2) * (np.abs(u) > .5) * .3; c = lerp(c, Fg.srgb('#5a3b1c'), tr)
            else: e = np.minimum(1 - np.abs(u), np.minimum(v if t == 'galerus' else 1 + v, 1 - v)); st = np.exp(-((e - .10) / .03) ** 2); c = lerp(c, Fg.srgb('#6b4820'), st * .6); md = np.hypot(u, (v - .5) * 1.6 if t == 'galerus' else v); c *= (1 + .3 * np.exp(-((md - .35) / .05) ** 2))[:, None]
        if t == 'shield': c *= (1 + .3 * np.exp(-((v - .9) / .03) ** 2) + .3 * np.exp(-((v - .45) / .03) ** 2))[:, None]
        if t == 'iron': r += .04
        c *= (.45 + .55 * cav)[:, None]; col[m] = c; rough[m] = np.clip(r, .12, 1); metal[m] = np.clip(me, 0, 1); N[m] = Fg.bump(q, nm, lambda z: 1.2e-4 * geo.noise(z * 120) + (0 if t == 'iron' else 1) * (4.5e-4 * np.abs(geo.noise(z * 62)) + 1.8e-3 * geo.noise(z * 14)), 1.); return
    base = {'quilt': '#cdbf9f', 'gaiter': '#a9906a', 'wood': '#7a5634', 'ivory': '#d9c9a4', 'leather': '#5b3519', 'plume': '#741a16', 'feather': '#e4dccb', 'net': '#a08b66'}.get(kind, '#8e2a1e'); c = np.tile(Fg.srgb(base), (len(q), 1)) * (1 + .14 * n1 + .10 * n2)[:, None]; r = np.full(len(q), .85)
    if kind == 'quilt': u, v, p = X[:, 0], X[:, 1], X[:, 2]; ph = np.abs(np.sin(np.pi * v / p)); c = lerp(c, Fg.srgb('#6d5a40'), np.clip(.35 - ph, 0, .35) * 2.2); tie = np.exp(-(((u + 2.2) % (np.pi / 1.5) - .5) / .06) ** 2); c = lerp(c, Fg.srgb('#5b3519'), tie * .85); fl = np.stack([u * .05, v, 0 * u], 1); c *= (1 + .07 * geo.noise(fl * 900))[:, None]
    if kind == 'wood': c *= (1 + .25 * geo.noise(np.stack([X[:, 0] * 400, X[:, 1] * 12, 0 * X[:, 0]], 1)))[:, None]; r[:] = .55
    if kind == 'plume': c *= (.75 + .6 * geo.noise(np.stack([X[:, 0] * 900, X[:, 1] * 3, X[:, 1] * 0], 1)) + .2 * X[:, 1])[:, None]; r[:] = .6
    if kind == 'feather': c *= (1 + .3 * geo.noise(q * [900, 200, 900]))[:, None]
    if kind == 'feather': c = lerp(c, Fg.srgb('#3b2a22'), np.clip((X[:, 1] - .13) / .03, 0, 1))
    if kind == 'ivory': r[:] = .4
    if kind.startswith('shield'):
        u, v, sd = X[:, 0], X[:, 1], X[:, 2]; front = np.abs(sd - 1) < .3; c = np.tile(Fg.srgb('#8c2c20' if kind.endswith('scutum') else '#2f5478'), (len(q), 1)); asp = 1.56 if kind.endswith('scutum') else 1.05; d = np.hypot(u, v * asp); gold = Fg.srgb('#d9a83f'); e = np.minimum(1 - np.abs(u), (1 - np.abs(v)) * asp); ln = lambda x, w: np.clip((w - np.abs(x)) / .006, 0, 1); k_ = np.maximum(ln(e - .14, .018), ln(d - .42, .020)); an = np.arctan2(u, v * asp); ray = np.clip((.07 * (1.15 - d) - np.abs(((an / (np.pi / 4)) + .5) % 1 - .5) * d * .5) / .006, 0, 1) * (d > .46) * (d < 1.05); k_ = np.maximum(k_, ray); leaf = ln(d - .60, .035) * (np.abs(((an * 14) % 1) - .5) < .32); k_ = np.maximum(k_, leaf * .0 + 0); c = lerp(c, gold, k_); c[~front] = Fg.srgb('#6b4b2c'); c *= (1 + .10 * n1 + .06 * n2)[:, None]; sc = np.clip(geo.noise(q * [30, 400, 30]) * geo.noise(q * 25) * 3 - .75, 0, 1); c = lerp(c, Fg.srgb('#a58a63'), sc * .6 * front); cut_ = np.clip((.05 - np.abs(((q[:, 1] * 3.1 + q[:, 0] * 1.7 + .12 * geo.noise(q * 9)) * 6) % 1 - .5)) / .03, 0, 1) * np.clip(geo.noise(q * 13 + 4) * 3 - 1.1, 0, 1); c = lerp(c, Fg.srgb('#c9b58e'), cut_ * .85 * front); ed_ = np.clip((.09 - e) / .09, 0, 1) * np.clip(F_(q, 70, 3) * 1.5 + .35, 0, 1); c = lerp(c, Fg.srgb('#7d6444'), ed_ * .8 * front); mud = np.clip((-.45 - v) / .5, 0, 1) * np.clip(F_(q, 22) + .5, 0, 1) * .55; c = lerp(c, Fg.srgb('#a58c66'), mud); nn = Fg.bump(q, nn, lambda z: 3e-4 * geo.noise(z * [160, 14, 160]) + 1.2e-3 * geo.noise(z * 7), 1.); N[m] = nn; r = .52 + .25 * sc + .15 * n1
    if kind == 'gaiter': c *= (.8 + .3 * np.abs(np.sin(np.pi * X[:, 1] / X[:, 2])))[:, None]
    c *= (.5 + .5 * cav)[:, None]; col[m] = c; rough[m] = r
