"""What each figure wears. Every recipe returns the cloth parts in the standing and the seated pose, all simulated.
Sources and grades are in docs/PEOPLE.md."""
import sys, os, time, pickle
import numpy as np
import drape as D, body as B
from drape import *
d = np.pi / 180; CACHE = f'{B.WORK}/cloth'; os.makedirs(CACHE, exist_ok=True)
DOWN = {'r': ((-.2, -1, 0), (-.06, -1, .2)), 'l': ((.2, -1, 0), (.06, -1, .2))}
LAP = {'r': ((-.24, -1, .22), (.18, -.42, 1)), 'l': ((.24, -1, .22), (-.18, -.42, 1))}
mix = lambda A, C, t: {k: tuple(np.array(p, float) / np.linalg.norm(p) * (1 - t) + np.array(q, float) / np.linalg.norm(q) * t for p, q in zip(A[k], C[k])) for k in 'lr'}

def toga(sh, M, wr, h, seed=0, width=4.2, low=.18, sinus=.55, sw=2.4, waist=.98, back=1.0):
    """Curved cloth, about 4.5 m long: from the left foot over the left shoulder, round the back, under the right arm, across to the left shoulder and down behind.
    The overfold (sinus) hangs to the thigh in front, as on Flavian portraits and the Cancelleria reliefs."""
    s = wr.J[0][1] / .94; hem = lambda th: np.array([sh.arc(q, low) for q in th]); rw = sh.arc(270 * d, waist * s)
    top = lambda th: D.scurve([(-50 * d, .30), (-15 * d, .12), (20 * d, .02), (100 * d, 0), (170 * d, .10), (225 * d, .30), (265 * d, rw), (300 * d, rw - .05), (350 * d, .36), (395 * d, .06), (420 * d, 0), (500 * d, 0), (590 * d, .1)], th)
    bot = lambda th: np.where(th > 430 * d, np.minimum(hem(th), D.ev([(430 * d, 1.5), (520 * d, 1.2 * back), (590 * d, 1.0 * back)], th)), hem(th))
    main = D.wrap(sh, -50 * d, 560 * d, top, bot, width + .3, h=h, pleat=.12, seed=seed)
    k = sinus / .55; sb = lambda th: top(th) + D.scurve([(200 * d, .06), (250 * d, .30 * k), (300 * d, .55 * k), (345 * d, .52 * k), (400 * d, .30 * k), (440 * d, .2)], th)
    over = D.wrap(sh, 200 * d, 440 * d, top, sb, sw, h=h, pleat=.11, out0=.045, seed=seed + 3)
    a = np.where(over.flat[:, 1] < h * .5)[0]; b = np.where(main.flat[:, 1] < h * .5)[0]; j = b[np.abs(main.th[b][None] - over.th[a][:, None]).argmin(1)]
    cl = D.join([main, over], [(1, a, 0, j)]); sh1 = ((cl.th > 30 * d) & (cl.th < 115 * d) | (cl.th > 400 * d) & (cl.th < 480 * d)) & (cl.arc < .13)
    ids = np.where(sh1 | (cl.flat[:, 1] < h * .5) & (cl.part == 0))[0]; return cl, ids, np.where(sh1[ids], .15, .05), ['toga', 'sinus']

def mantle(sh, M, wr, h, seed=0, width=3.4, low=.35, over_right=False, hood=False):
    """Rectangular mantle (palla for women, pallium for men): left shoulder, round the back, across the front to the left arm."""
    s = wr.J[0][1] / .94; hem = lambda th: np.array([sh.arc(q, low * s) for q in th]); rw = sh.arc(270 * d, (1.22 if over_right else 1.0) * s); r = .02 if over_right else rw
    top = lambda th: D.scurve([(20 * d, .05), (90 * d, 0), (170 * d, .06 if over_right else .14), (235 * d, .05 if over_right else .34), (275 * d, r), (310 * d, .10 if over_right else rw), (355 * d, .40), (400 * d, .10), (430 * d, 0), (520 * d, .02)], th)
    bot = lambda th: np.where(th > 400 * d, np.minimum(hem(th), D.ev([(400 * d, 1.25), (520 * d, .9)], th)), hem(th)); cl = D.wrap(sh, 20 * d, 510 * d, top, bot, width, h=h, pleat=.13, seed=seed, out0=.01)
    g = ((cl.th > 30 * d) & (cl.th < 130 * d) | (cl.th > 400 * d) & (cl.th < 490 * d)) & (cl.arc < .13); ids = np.where(g | (cl.flat[:, 1] < h * .5))[0]; return cl, ids, np.where(g[ids], .25, .06), ['palla']

def cloak(sh, M, wr, h, seed=0, wide=.74, long=.98, neck=.24):
    """Paenula: a closed bell of thick dark wool with only a hole for the head. Two half ovals sewn along the top."""
    J = np.einsum('nij,nj->ni', M[:, :, :3], wr.J) + M[:, :, 3]; nu, nv = 2 * int(wide / h) + 3, int(long / h) + 2; U, V = np.meshgrid((np.arange(nu) - nu // 2) * h, np.arange(nv) * h, indexing='ij'); E = np.hypot(U / wide, V / long); f, idx = grid(nu, nv, (E < 1 + .5 * h / wide).ravel()); u, v, e = U.ravel()[idx], V.ravel()[idx], np.maximum(1, E.ravel()[idx]); u, v = u / e, v / e; n = len(u)
    dip = v < h * .5; a = np.abs(u); sy = np.interp(a, [0, .07, .19, .60], [J[IDX['neck_01'], 1] + .035, J[IDX['neck_01'], 1] + .03, J[IDX['upperarm_l'], 1] + .085, J[IDX['hand_l'], 1] + .10]); za = J[IDX['upperarm_l'], 2] - .01; x = np.zeros((2 * n, 3)); q = np.sqrt(np.minimum(1, v / .12)); wd = np.interp(a, [0, .2, .3, .7], [.17, .17, .12, .08]) + .05 * np.minimum(1, v / .5)
    for k, m in ((0, 1), (1, -1)): s = slice(k * n, (k + 1) * n); x[s, 0] = u; x[s, 1] = sy - v; x[s, 2] = za + m * wd * np.maximum(q, .06)
    ft = np.concatenate([f, f[:, ::-1] + n]); flat = np.concatenate([np.stack([u, v], 1)] * 2); rest = np.concatenate([flat, np.repeat([0., 50.], n)[:, None]], 1); sm = [(i, i + n) for i in range(n) if dip[i] and a[i] > neck / 2]; c = Cloth(x, ft, rest, seams=sm, bend=.12, thick=.012)
    c.flat = flat; c.th = np.where(np.repeat([0, 1], n) == 0, 0., np.pi); c.arc = flat[:, 1].copy(); ids = np.where((flat[:, 1] < h * 1.5) & (np.abs(flat[:, 0]) < neck / 2 + .06))[0]; return c, ids, np.full(len(ids), .02), ['cloak']

def stola(sh, M, wr, h, seed=0, width=2.4, low=.13):
    """Long sleeveless over-dress of married women, hung from the shoulders and belted under the breast."""
    hem = lambda th: np.array([sh.arc(q, low) + .02 for q in th]); top = lambda th: D.ev([(0, .20), (40 * d, .03), (90 * d, .30), (140 * d, .03), (180 * d, .14), (220 * d, .03), (270 * d, .30), (320 * d, .03), (360 * d, .20)], th % (2 * np.pi))
    cl = D.wrap(sh, .001, 2 * np.pi - .001, top, hem, width, h=h, pleat=.09, seed=seed, out0=.008, layer=0); e0 = np.where(cl.si == 0)[0]; e1 = np.where(cl.si == cl.nu - 1)[0]; n = min(len(e0), len(e1)); cl = D.join([cl], [(0, e0[:n], 0, e1[:n])])
    ids = np.where(cl.flat[:, 1] < h * .5)[0]; return cl, ids, np.full(len(ids), .3), ['stola']

def kilt(sh, M, wr, h, seed=0, width=1.9, len_=.40, waist=1.03):
    """Loincloth (subligaculum) of a gladiator, folded round the hips and held by a broad belt; longer in front."""
    s = wr.J[0][1] / .94; t = np.array([sh.arc(q, waist * s) for q in np.linspace(0, 2 * np.pi, 49)]); top = lambda th: np.interp(th % (2 * np.pi), np.linspace(0, 2 * np.pi, 49), t); bot = lambda th: top(th) + len_ * (.80 + .20 * np.cos(th)) + .10 * np.exp(-((np.sin(th / 2)) / .22) ** 2)
    cl = D.wrap(sh, -.25, 2 * np.pi + .25, top, bot, width, h=h, pleat=.08, seed=seed, out0=.0, layer=.012); ids = np.where(cl.flat[:, 1] < .06)[0]; return cl, ids, np.full(len(ids), .5), ['kilt']
OUTER = dict(toga=toga, mantle=mantle, cloak=cloak, stola=stola, kilt=kilt)

CLOAK = {'r': ((-.42, -1, .02), (-.25, -1, .25)), 'l': ((.42, -1, .02), (.25, -1, .25))}
def make(name, v, tun=None, outer=None, okw={}, stand=DOWN, sit=LAP, seat=True, spread=None, h=.018, sit_kw={}, stand_kw={}, second=None, skw={}):
    """tun: tunic options or None. outer/second: garments put on over it. Saves the result."""
    p = f'{CACHE}/{name}.pkl'; t0 = time.time(); wr = Wearer(v); hooks = []; parts = []; cl = None; an = None
    sp = spread or {'r': ((-1, -.25, .1), (-1, -.2, .2)), 'l': ((.16, -1, 0), (.05, -1, .15))}; full = {'r': ((-1, .06, 0), (-1, .06, .05)), 'l': ((1, .06, 0), (1, .06, .05))}; mu = dict(mu=.55, smu=.3)
    first = sp if outer else stand
    if tun is not None:
        cl, hooks = tunic(wr, **{'h': h, **tun}); hooks = list(hooks); parts = ['tunic']; cl.part = np.zeros(len(cl.x), int); run(wr, cl, [(.9, lambda t: wr.matrices(0, full, **stand_kw)), (1., lambda t: wr.matrices(0, mix(full, first, smooth(t)), **stand_kw)), (.8, lambda t: wr.matrices(0, first, **stand_kw))], hooks, **mu)
        print(name, 'tunic', len(cl.x), round(time.time() - t0), flush=True)
    todo = [(outer, okw)] * bool(outer) + [(second, skw)] * bool(second)
    for kind, kw in todo:
        sp_ = sp; M = wr.matrices(0, sp_, **stand_kw); drop = ('upperarm_r', 'lowerarm_r', 'hand_r') if kind in ('toga', 'mantle') and not kw.get('over_right') else ('upperarm_r', 'lowerarm_r', 'hand_r', 'upperarm_l', 'lowerarm_l', 'hand_l') if kind in ('stola', 'kilt') else (); ex = None
        if cl is not None: ex = cl.x if kind == 'cloak' or kw.get('over_right') else cl.x[np.abs(cl.x[:, 0] + .1) < .26]
        sh = Shell(wr, M, drop=drop, off=.012, extra=ex); c2, ids, k, nm = OUTER[kind](sh, M, wr, kw.get('h', h), **{a: b for a, b in kw.items() if a != 'h'}); c2.grown(.8); base = len(cl.x) if cl is not None else 0
        new = anchor(wr, c2, M, ids, k)
        if cl is None: cl = c2; cl.part = getattr(c2, 'part', np.zeros(len(c2.x), int)); an = new
        else:
            if not hasattr(cl, 'th'): cl.th = np.zeros(len(cl.x)); cl.arc = np.zeros(len(cl.x))
            fl = [cl.flat, c2.flat]; pt = [cl.part, getattr(c2, 'part', np.zeros(len(c2.x), int)) + cl.part.max() + 1]; pr = cl.v; Lo = [cl.L if not cl.grow else cl.L]; J = D.join([cl, c2]); J.part = np.concatenate(pt); J.v[:len(pr)] = pr; J.grown(.8)
            # the inner cloth keeps its size, only the new one grows
            an = new if an is None else tuple(np.concatenate([a, b]) for a, b in zip(an, new)); an = (np.concatenate([an[0][:len(an[0]) - len(ids)], ids + base]), *an[1:]); cl = J
        if kind == 'kilt': # drawn in by the broad belt
            q = np.where(cl.flat[:, 1] < .07)[0]; bf = belt_fn(wr, M, q, 1.0 * wr.J[0][1] / .94 + .03, .006); bf.off = -cl.flat[q, 1]; ck = [0]
            def cinch(M, c, t): ck[0] += 1; bf(M, c.x, min(1, ck[0] / 60)); c.v[q] *= .5
            hooks = hooks + [cinch]; an = (an[0], an[1], an[2], an[3] * .1)
        parts += nm; run(wr, cl, [(1.0, lambda t: M)], hooks, an, **mu); cl.grow = 0; print(name, kind, len(cl.x), round(time.time() - t0), flush=True)
    if outer: run(wr, cl, [(1.1, lambda t: wr.matrices(0, mix(sp, stand, smooth(t)), **stand_kw))], hooks, an, **mu)
    M0 = wr.matrices(0, stand, **stand_kw); run(wr, cl, [(1.2, lambda t: M0)], hooks, an, **mu); out = dict(f=cl.f, flat=cl.flat, part=cl.part, parts=parts, stand=cl.x.copy(), M0=M0, seams=np.array(sorted(cl.seams)) if hasattr(cl, 'seams') else None, belt=getattr(cl, 'belt', None), v=v)
    z = cl.k; m = (cl.L == 0); out['seams'] = cl.e[m]; pickle.dump(out, open(p, 'wb'))
    if seat:
        S = lambda t: wr.matrices(t, mix(stand, sit, t), **{k: a * t for k, a in sit_kw.items()}); M1 = S(1); q = IDX['calf_l']; z0 = (M1[q, :, :3] @ wr.J[q] + M1[q, :, 3])[2] - .11; run(wr, cl, [(1.4, lambda t: S(smooth(t)))], hooks, an, **mu)
        run(wr, cl, [(1.6, lambda t: M1)], hooks, an, seat=wr.seat - .02, z0=z0, damp=2.0, **mu); out.update(sit=cl.x.copy(), M1=M1)
    pickle.dump(out, open(p, 'wb')); print(name, 'done', len(cl.x), round(time.time() - t0), flush=True); return out

def refine(name, frames=22, grow=1.025):
    """Halves the cloth's mesh and lets it settle a little in its main pose, so that small wrinkles form."""
    import hair as H
    p = f'{CACHE}/{name}.pkl'; o = pickle.load(open(p, 'rb')); t0 = time.time(); wr = Wearer(o['v']); f = o['f']; n = len(o['stand']); prim = 'sit' if 'sit' in o else 'stand'; side = np.zeros(n)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); comp = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]; attrs = [o['stand'], o['flat'], o['part'].astype(float), comp.astype(float)] + ([o['stand']] if prim == 'stand' else [])
    x, g, A = H.subdivide(o[prim], f, attrs); x = H.smooth(x, g, 1, .5); st, flat, part, comp = A[0], A[1], np.round(A[2]).astype(int), A[3]; rest = np.concatenate([flat * grow, comp[:, None] * 60.], 1)
    # seams: midpoints between two sewn pairs are sewn as well
    q = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, _ = np.unique(q, axis=0, return_inverse=True); mid = {tuple(k): n + i for i, k in enumerate(u)}; s = o['seams']; mate = {}; [(mate.setdefault(a, []).append(b), mate.setdefault(b, []).append(a)) for a, b in s]; new = [tuple(k) for k in s]
    for (a, b), i in mid.items():
        for c in mate.get(a, []):
            for d_ in mate.get(b, []):
                j = mid.get((min(c, d_), max(c, d_)))
                if j is not None and i < j: new.append((i, j))
    cl = Cloth(x, g, rest, seams=new, bend=.015, thick=.006, shear=.3); M = o['M1' if prim == 'sit' else 'M0']; hold = np.where((flat[:, 1] < .03))[0] if o['parts'][0] == 'kilt' or len(o['parts']) > 1 else np.zeros(0, int); ids = np.concatenate([hold, np.where(np.isin(np.arange(len(x)), o['belt']))[0]]) if o.get('belt') is not None else hold; tgt = x[ids].copy(); pins = (ids, tgt, tgt, np.full(len(ids), .3)) if len(ids) else None; b = wr.points(M); kw = {}
    if prim == 'sit': k = IDX['calf_l']; kw = dict(seat=wr.seat - .02, z0=(M[k, :, :3] @ wr.J[k] + M[k, :, 3])[2] - .11)
    for i in range(frames): cl.step(b, b, wr.adj, dt=1 / 60, sub=6, iters=3, damp=6., mu=.6, smu=.3, pins=pins, **kw)
    o['fine'] = dict(f=g, flat=flat, part=part, seams=np.array(new).reshape(-1, 2), stand=st if prim == 'sit' else cl.x, **({'sit': cl.x} if prim == 'sit' else {})); pickle.dump(o, open(p, 'wb')); print(name, 'refined', len(x), round(time.time() - t0), flush=True)
