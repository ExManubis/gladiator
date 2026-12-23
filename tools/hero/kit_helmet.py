"""Helmets of the Flavian arena, after the bronzes from the gladiators' barracks at Pompeii. All sizes hang on the head of the man (kit_fit.Body.head)."""
import numpy as np
from kit_lib import *
import kit_paint as K
D = np.radians; H_PITCH = .0103
def ell(ph, rx, zf, zb): return 1 / np.sqrt((np.sin(ph) / rx) ** 2 + (np.cos(ph) / np.where(np.cos(ph) > 0, zf, zb)) ** 2)
class Bowl:
    """Bowl and brim beaten from one sheet: for each direction ph (0 in front, + to his left) a line from the crown to the edge of the brim."""
    def __init__(s, B, pad=.026, crown=.034, root=lambda a: 0 * a, brim=lambda a: 0 * a + .06, slope=lambda a: 0 * a + 10, fil=.010, nape=.004, front=0.):
        h = B.head; s.c = h['c']; s.rx, s.zf, s.zb, s.top = h['rx'] + pad, h['zf'] + pad - .008 + front, h['zb'] + pad - .006, h['top'] + crown; n = 361; s.ph = np.linspace(-np.pi, np.pi, n); s.root, s.brim, s.slope = root, brim, slope; T = np.zeros((n, 700, 3)); s.sr = np.zeros(n); s.se = np.zeros(n); s.smax = .42; from scipy.ndimage import gaussian_filter1d
        for i, a in enumerate(s.ph):
            R = ell(a, s.rx, s.zf, s.zb); th = np.linspace(0, np.pi / 2, 120); r = R * np.sin(th) ** .97; y = s.top * np.cos(th) ** .97; yr = float(root(a)); sl = D(float(slope(a))); w = float(brim(a)); m = max(2, int(abs(yr) / .001)); k = np.linspace(0, 1, m)[1:]
            # below the widest line the wall runs down to the root of the brim, drawn in a little over the nape
            if yr <= 0: r = np.r_[r, R - nape * k * max(0, -np.cos(a))]; y = np.r_[y, yr * k]
            else: q = y > yr; r, y = np.r_[r[q], np.interp(yr, y[::-1], r[::-1])], np.r_[y[q], yr]
            R0 = r[-1]; p = np.linspace(0, 1, 40)[1:]; r = np.r_[r, R0 + (w * np.cos(sl)) * p]; y = np.r_[y, yr - w * np.sin(sl) * p]; L = np.r_[0, np.cumsum(np.hypot(np.diff(r), np.diff(y)))]; t = np.linspace(0, L[-1], 600); br = L[-40]; sg = fil * .55 / (L[-1] / 599) + 1e-6; pad_ = int(4 * sg) + 1; rr, yy = np.interp(t, L, r), np.interp(t, L, y)
            if w > .003 or yr < -.03: ext = lambda q: np.r_[q, q[-1] + (q[-1] - q[-2]) * np.arange(1, pad_ + 1)]; r2 = gaussian_filter1d(np.r_[-rr[pad_:0:-1], ext(rr)], sg)[pad_:-pad_]; y2 = gaussian_filter1d(np.r_[yy[pad_:0:-1], ext(yy)], sg)[pad_:-pad_]; rr, yy = r2, y2
            L2 = np.r_[0, np.cumsum(np.hypot(np.diff(rr), np.diff(yy)))]; s.sr[i] = np.interp(br, t, L2); s.se[i] = L2[-1]; g = np.linspace(0, s.smax, 700); e = lambda q: np.where(g <= L2[-1], np.interp(g, L2, q), q[-1] + (q[-1] - q[-6]) / (L2[-1] - L2[-6]) * (g - L2[-1])); R_ = e(rr); T[i] = np.stack([np.sin(a) * R_, e(yy), np.cos(a) * R_], 1) + s.c
        s.sr = gaussian_filter1d(s.sr, 2, mode='wrap'); s.sr[-1] = s.sr[0]; s.T = np.concatenate([T[-6:-1], T, T[1:6]]); d = s.ph[1] - s.ph[0]; s.tab = Table(s.T, (-np.pi - 5 * d, np.pi + 5 * d), (0, s.smax)); s.rm = float(np.mean([ell(a, s.rx, s.zf, s.zb) for a in s.ph])) + .03; s.dome = Surf(s._dome, -1); s.rim = Surf(s._rim, -1)
    def M(s, a, r): return s.tab(np.stack(np.broadcast_arrays((np.asarray(a) + np.pi) % (2 * np.pi) - np.pi, r), -1))
    def rootlen(s, a): return np.interp((np.asarray(a) + np.pi) % (2 * np.pi) - np.pi, s.ph, s.sr)
    def edgelen(s, a): return np.interp((np.asarray(a) + np.pi) % (2 * np.pi) - np.pi, s.ph, s.se)
    def _dome(s, q): a = np.arctan2(q[..., 0], q[..., 1]); return s.M(a, np.hypot(q[..., 0], q[..., 1]))
    def _rim(s, q): a = q[..., 0] / s.rm; return s.M(a, s.rootlen(a) + q[..., 1])
    def pin0(s, q): return sstep(0, .006, s.rootlen(np.arctan2(q[..., 0], q[..., 1])) - np.hypot(q[..., 0], q[..., 1])) # nothing moves where bowl and brim meet
    def pin1(s, q): return sstep(0, .006, q[..., 1]) * sstep(0, .006, np.pi * s.rm - np.abs(q[..., 0]))
    def outline(s, n=220, inset=0.): a = np.linspace(-np.pi, np.pi, n, endpoint=False); return np.stack([np.sin(a), np.cos(a)], 1) * (s.rootlen(a) - inset)[:, None]
    def rimline(s, n=221, inset=0.): a = np.linspace(-np.pi, np.pi, n); w = s.edgelen(a) - s.rootlen(a); lo = np.stack([a * s.rm, 0 * a], 1); hi = np.stack([a * s.rm, w - inset], 1); return np.concatenate([lo, hi[::-1]]), w
    def on(s, a, l): # dome map point for direction a, l metres above the root of the brim
        r = s.rootlen(a) - l; return np.stack([np.sin(a) * r, np.cos(a) * r], -1)
class Visor:
    """Curved face plate below the brim. Map: u = ph * .125, v = height above the eyes' line +.022."""
    U = .125
    def __init__(s, bowl, B, push=.022, keel=.005, flare=.010, jaw=.018, low=-.172, off=.0032):
        s.b = bowl; h = B.head; a = np.linspace(-2.3, 2.3, 185); y = np.linspace(-.20, .05, 101); A, Y = np.meshgrid(a, y, indexing='ij'); R = ell(A, bowl.rx, bowl.zf, bowl.zb) + off; fr = np.exp(-(A / .70) ** 2); t = sstep(.012, -.055, Y) * (1 - .75 * sstep(-.085, -.165, Y)); R = R + fr * push * t - (1 - fr) * jaw * sstep(-.05, -.15, Y) - .022 * fr * sstep(-.10, -.17, Y) + keel * np.exp(-np.abs(A) / .10) * t + flare * sstep(low + .024, low - .004, Y - .0 * A) ** 1.5; s.t = Table(np.stack([np.sin(A) * R, Y, np.cos(A) * R], -1) + bowl.c, (a[0] * s.U, a[-1] * s.U), (y[0], y[-1])); s.low = low
    def S(s, q): return s.t(q)
    def off(s, o): return lambda q: s.t(q) + normal(s.t, q) * o
def clipy(p, f, lo=True): return p
def hexholes(poly, pitch, r, n=10, inset=.0, rot=0.):
    lo, hi = poly.min(0), poly.max(0); nx = int((hi[0] - lo[0]) / pitch) + 3; ny = int((hi[1] - lo[1]) / (pitch * .866)) + 3; c = (lo + hi) / 2; H = []
    for j in range(-ny, ny + 1):
        for i in range(-nx, nx + 1): p = c + [(i + (j % 2) * .5 - .25) * pitch, j * pitch * .866]; (inside(poly, circle(p, r + inset, 12)).all()) and H.append(circle(p, r, n, rot))
    return H
def band(k, node, S, line, w, lift=.0008, th=.0010, h=.004, closed=False, **kw):
    """A strip of sheet metal that follows a line on a surface. Map: u along, v across."""
    p = np.asarray(line, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(8, int(L[-1] / .004)); t = np.linspace(0, L[-1], n); from scipy.interpolate import CubicSpline; f = CubicSpline(L, p); T = unit(f(t, 1)); m = np.stack([-T[:, 1], T[:, 0]], 1); v = np.linspace(-w / 2, w / 2, 7); g = f(t)[:, None] + m[:, None] * v[None, :, None]; P = S(g) + normal(S, g) * (lift(g) if callable(lift) else lift); S2 = Table(P, (0, L[-1]), (-w / 2, w / 2)); S2.sgn = np.sign((normal(S2, np.array([[L[-1] / 2, 0.]])) * normal(S, f(L[-1] / 2)[None])).sum()); return k.sheet(node, S2, [(0, -w / 2), (L[-1], -w / 2), (L[-1], w / 2), (0, w / 2)], h=h, th=th, **kw), L[-1]

def feather(k, node, root, d, side, L=.19, w=.034, bend=.05, n=1, seed=0, kind='feather'):
    """A plume: a quill with a curved vane, both sides."""
    d = unit(np.asarray(d, float)); side = unit(np.asarray(side, float)); nn = np.cross(d, side); t = np.linspace(0, 1, 14); c = root + d * (t * L)[:, None] + nn * (bend * t ** 2)[:, None]; u = np.linspace(-1, 1, 5); wd = w * .5 * np.clip(np.sin(np.pi * np.clip(t * .93 + .05, 0, 1)) ** .55, .03, 1); P = c[:, None] + side * (u[None] * wd[:, None])[..., None] - nn * ((np.abs(u)[None] ** 1.6) * wd[:, None] * .35)[..., None]; Q = np.stack(np.broadcast_arrays(.53 + (u[None] + 1) / 2 * .44, .985 - t[:, None] * .97), -1)
    i = np.arange(70).reshape(14, 5); F = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)]); p = k.mesh(node, P.reshape(-1, 3), F, Q.reshape(-1, 2), kind='feather', mat='hair', W=None); k.tube(node, c - nn * .0004, [.0016, .0013, .0005], nv=5, h=.02, kind='quill', share=None, dens=.2); return p
def hair(k, node, roots, dirs, side, L, w=.011, seg=4, seed=0, droop=.35, spread=.25, wind=(0, 0, -1), cols=4):
    """Horsehair: many narrow cards of strands (picture 'hair', cols columns)."""
    r = Rand(seed); n = len(roots); V, N, Q, F = [], [], [], []; o = 0; t = np.linspace(0, 1, seg + 1)
    for i in range(n):
        d = unit(dirs[i] + r.normal(size=3) * spread * .5); s = unit(side[i] + r.normal(size=3) * .9); s = unit(s - d * (s @ d)); l = L[i] * r.uniform(.82, 1.08); g = np.asarray(wind) * droop * r.uniform(.4, 1.5) + np.array([r.normal() * .22, -.10, 0]); c = roots[i] + d * (t * l)[:, None] + g * (t ** 2.1 * l)[:, None] + s * (np.sin(t * r.uniform(2, 5) + r.rand() * 6) * .0018)[:, None]; ww = w * r.uniform(.6, 1.2) * (1 - .35 * t); nn = unit(np.cross(s, d) + d * .5 + side[i] * np.sign((roots[i] - roots.mean(0)) @ side[i] + 1e-9) * .8); u0 = r.randint(cols) / cols * .5
        for a in (-.5, .5): V.append(c + s * (a * ww)[:, None]); N.append(np.repeat(nn[None], seg + 1, 0)); Q.append(np.stack([np.full(seg + 1, u0 + ((a + .5) * .94 + .03) * .5 / cols), .99 - .98 * t], 1))
        a = o + np.arange(seg); F += [np.stack([a, a + 1, a + seg + 2], 1), np.stack([a, a + seg + 2, a + seg + 1], 1)]; o += 2 * (seg + 1)
    p = k.mesh(node, np.concatenate(V), np.concatenate(F), np.concatenate(Q), kind='hair', mat='hair', N=np.concatenate(N)); return p

def loft(*xy): from scipy.interpolate import PchipInterpolator as P; x, y = zip(*xy); f = P(D(np.array(x, float)), y); return lambda a: f(np.abs(np.asarray(a, float)))

def welt(k, b): j = b.outline(120); k.tube('helmet', b.dome(j) - normal(b.dome, j) * .0042, .0034, nv=5, h=.012, closed=True, dens=.3, opt=dict(part='bead')) # over the joint of bowl and brim inside: keeps the light out
def brimmed(k, B, who='murmillo'):
    """The great brimmed helmet. who sets crest, relief and plumes."""
    nd = 'helmet'; c = B.head['c']; b = Bowl(B, root=loft((0, .012), (35, .010), (62, -.004), (90, -.034), (125, -.074), (150, -.088), (180, -.092)), brim=loft((0, .078), (40, .072), (90, .058), (130, .056), (180, .062)), slope=loft((0, 1), (40, 6), (75, 24), (110, 34), (180, 30)))
    ns = 180 if k.lod < 1.5 else 100; k.sheet(nd, b.dome, b.outline(ns), h=.0066, th=.0016, back='inner', backh=2.4, edge=False, keep=True, dens=1., opt=dict(part='bowl', b=b, who=who, pin=b.pin0))
    rl, w = b.rimline(ns + 1); k.sheet(nd, b.rim, rl, h=.0066, th=.0014, keep=True, back='inner', backdens=.6, backh=1.4, edge=False, opt=dict(part='brim', b=b, who=who, pin=b.pin1))
    welt(k, b)
    a = np.linspace(-np.pi, np.pi, 260, endpoint=False); e = b.M(a, b.edgelen(a)); k.tube(nd, e, .0024, nv=7, h=.0072, closed=True, dens=.6, opt=dict(part='bead')) # rolled edge
    # lining: a quilted cap of linen and wool, open at the face
    f = Surf(lambda q: b.dome(q) - normal(b.dome, q) * .0085, -1); k.sheet(nd, f, b.outline(120, .012), h=.017, th=.004, back='lining', backdens=.9, backh=.8, kind='lining', dens=.12, edge=False, opt=dict(part='lining'))
    v = Visor(b, B); visor(k, b, v, who); crest(k, b, who, v)
    for sg in (1, -1): # tubes for a plume on each side
        q = b.on(D(72) * sg, .020); p = b.dome(q); n = normal(b.dome, q); up = unit(np.array([.10 * sg, 1, -.12])); o = p + n * .007; socket(k, nd, o, up, n)
        if who != 'murmillo': feather(k, nd, o + up * .030, up + n * .10, [0, 0, 1], L=.20 if who == 'hoplomachus' else .17, bend=-.05 * sg, seed=sg)
    return b, v
def socket(k, nd, o, up, n):
    k.tube(nd, o + up * np.linspace(-.012, .036, 8)[:, None], [.0030, .0042, .0048, .0052, .0058, .0066], nv=10, h=.006, opt=dict(part='tube'), dens=.8)
    for y in (-.004, .024): k.tube(nd, o + up * y + np.array([np.cos(t) * unit(np.cross(up, n)) + np.sin(t) * unit(np.cross(up, np.cross(up, n))) for t in np.linspace(0, 6.283, 14, endpoint=False)]) * (.0056 if y < 0 else .0066), .0013, nv=6, h=.005, closed=True, dens=.4, opt=dict(part='bead'), share='own_ring')

def grille(k, nd, v, m, sg):
    fr = K_round([(.0052, -.0035), (.094, -.0065), (.095, -.0800), (.0052, -.0845)], .006); gr = K_round([(.0125, -.0095), (.0865, -.0125), (.0868, -.0725), (.0125, -.0770)], .010); H = [m(q) for q in hexholes(gr, H_PITCH, .0040, 10 if k.lod < 1.5 else 6, -.0005)]
    k.sheet(nd, v.off(.0021), m(fr), H, h=.006, th=.0016, opt=dict(part='grille', gr=m(gr), fr=m(fr), sg=sg), dens=1.05); 
    k.rivets(nd, v.off(.0021), m([(.0090, -.0075), (.0905, -.0105), (.0912, -.0758), (.0090, -.0802), (.0500, -.0072), (.0500, -.0820)]), .0026)
def visor(k, b, v, who):
    nd = 'helmet'; U = v.U; top = lambda ph: b.root(ph) - .0065 + .004 * np.exp(-(ph / .3) ** 2) * 0
    for sg in (1, -1):
        m = lambda p: np.asarray(p, float) * [sg, 1]; g = .0009; ph = np.linspace(g / U, 1.86, 60); up = np.stack([ph * U, top(ph)], 1); lowc = loft((0, v.low), (25, v.low + .002), (55, v.low + .016), (80, v.low + .040), (100, v.low + .062)); ph2 = np.linspace(1.80, g / U, 60); lo = np.stack([ph2 * U, lowc(ph2)], 1); poly = np.concatenate([up, lo])
        op = circle((.0385, -.0235), .0160, 30) if who == 'secutor' else K_round([(.0125, -.008), (.086, -.012), (.087, -.074), (.0125, -.078)], .008) # opening behind the grille
        cheek = k.sheet(nd, v.S, m(poly), [m(op)], h=.0060, th=.0015, backh=2.2, opt=dict(part='cheek', open=m(op), who=who, sg=sg, line=m(poly)))
        if who == 'secutor': k.tube(nd, v.S(m(op)) + normal(v.S, m(op)) * .0004, .0018, nv=6, h=.0045, closed=True, dens=.7, opt=dict(part='bead'))
        else: grille(k, nd, v, m, sg)
        z = np.linspace(-.004, v.low + .010, 30); p = v.S(np.stack([0 * z + sg * .0024, z], 1)); n = normal(v.S, np.stack([0 * z + sg * .0024, z], 1)); k.tube(nd, p + n * .0012, .0021, nv=7, h=.006, flat=(.9, 1.6), dens=.5, opt=dict(part='flange')) # standing edge where the halves meet
        e = np.concatenate([lo[::-1][2:], ]); q = m(e); k.tube(nd, v.S(q), .0021, nv=6, h=.0075, dens=.6, opt=dict(part='bead')) # turned lower edge
        # hinge at the temple
        hp = [(1.735 * U, y) for y in np.linspace(-.050, -.092, 6)]
        for i in range(5): y0, y1 = hp[i][1], hp[i + 1][1]; q = m([(1.735 * U, y0 - .0004), (1.735 * U, (y0 + y1) / 2), (1.735 * U, y1 + .0004)]); k.tube(nd, v.S(q) + normal(v.S, q) * .0036, .0032 if i % 2 == 0 else .0029, nv=9, h=.004, share='own_knuckle%d%d' % (i, sg), opt=dict(part='tube'), dens=.7)
        for s_ in (-1, 1): lf = K_round([(1.735 * U + s_ * .0025, -.0515), (1.735 * U + s_ * .021, -.055), (1.735 * U + s_ * .021, -.087), (1.735 * U + s_ * .0025, -.0905)], .003); k.sheet(nd, v.off(.0018), m(lf), h=.006, th=.0012, back=None, opt=dict(part='plain')); k.rivets(nd, v.off(.0018), m([(1.735 * U + s_ * .014, -.0600), (1.735 * U + s_ * .014, -.0820)]), .0024)
    for y in (-.092, -.135): # pins that lock the two halves
        q = np.array([[0, y]]); p = v.S(q)[0]; n = normal(v.S, q)[0]; k.tube(nd, p + n * .0045 + np.array([[-.0055, 0, 0], [0, 0, 0], [.0055, 0, 0]]), .0016, nv=8, h=.006, dens=.5, opt=dict(part='bead'), share='own_pin'); [k.dome(nd, p + n * .0045 + [x * .0056, 0, 0], [x, 0, 0], .0030, .0022) for x in (-1, 1)]
def K_round(poly, r, n=6): # rounds the corners of a polygon
    p = np.asarray(poly, float); o = []
    for i in range(len(p)): a, b_, c = p[i - 1], p[i], p[(i + 1) % len(p)]; u, w = unit(a - b_), unit(c - b_); s, e = b_ + u * r, b_ + w * r; t = np.linspace(0, 1, n)[:, None]; o.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b_ + t * t * e)
    return np.concatenate(o)

def corner(a, b, c, n=12): t = np.linspace(0, 1, n)[1:-1, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c
CREST = dict(murmillo=[(.100, .060), (.112, .082), (.134, .116), (.154, .150), (.150, .163), (.120, .170), (.070, .178), (.010, .180), (-.050, .170), (-.095, .143), (-.128, .098), (-.146, .045), (-.146, .010)],
             thraex=[(.108, .066), (.124, .074), (.132, .092), (.121, .114), (.090, .137), (.045, .156), (0, .162), (-.050, .152), (-.092, .124), (-.124, .078), (-.138, .030), (-.139, .004)],
             hoplomachus=[(.112, .034), (.122, .055), (.121, .080), (.100, .108), (.068, .132), (.030, .147), (-.010, .150), (-.055, .139), (-.095, .110), (-.123, .066), (-.135, .022), (-.136, .002)])
def crest(k, b, who, v):
    """Hollow crest of two plates and a broad edge strip, riveted to the bowl; horsehair in the slot on top."""
    nd = 'helmet'; c = b.c; pts = np.array(CREST[who]) * [1, 1]; o = smoothpoly(pts, 150, False) if who != 'murmillo' else np.concatenate([smoothpoly(pts[:4], 40, False), corner(pts[3], pts[4], pts[5]), smoothpoly(pts[5:], 100, False)])
    # inner line: the bowl's own middle line, a little inside it
    s = np.linspace(0, .3, 400); f = b.M(0., s) - c; g = b.M(np.pi, s) - c; mid = np.concatenate([f[::-1], g[1:]])[:, [2, 1]]; i0 = np.argmin(np.linalg.norm(mid - o[0], axis=1)); i1 = np.argmin(np.linalg.norm(mid - o[-1], axis=1)); base = mid[i0:i1 + 1][::4]; inner = base * (1 - .004 / np.linalg.norm(base, axis=1, keepdims=True)); poly = np.concatenate([o, inner[::-1]]); tr = cKDTree(base); to = cKDTree(o); th0, th1 = (.0110, .0085)
    def thick(q): d, _ = tr.query(q.reshape(-1, 2)); e, _ = to.query(q.reshape(-1, 2)); t = d / (d + e + 1e-6); return (lerp(th0, th1, t) + .006 * np.exp(-d / .004)).reshape(q.shape[:-1])
    for sg in (1, -1): S2 = Surf(lambda q, sg=sg: np.stack([sg * thick(q * [-sg, 1]), q[..., 1] + c[1], q[..., 0] * -sg + c[2]], -1)); orient(S2, base[len(base) // 2] * [-sg, 1.2], c); k.sheet(nd, S2, poly * ([1, 1] if sg < 0 else [-1, 1]), h=.0062, th=.001, back=None, edge=False, opt=dict(part='crest', who=who, sg=sg, o=o * ([1, 1] if sg < 0 else [-1, 1]), base=base * ([1, 1] if sg < 0 else [-1, 1]), b=b))
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]; T = unit(np.gradient(o, axis=0)); n = np.stack([-T[:, 1], T[:, 0]], 1); n *= np.sign((n * o).sum(1).mean()); w = .0115; u = np.linspace(-1, 1, 7); P = np.stack([np.broadcast_to(u[None] * w, (len(o), 7)), (o[:, 1] + n[:, 1] * .0012)[:, None] + c[1] - n[:, 1:2] * .003 * np.abs(u) ** 3, (o[:, 0] + n[:, 0] * .0012)[:, None] + c[2] - n[:, :1] * .003 * np.abs(u) ** 3], -1)
    S = orient(Table(P, (0, L[-1]), (-w, w)), (L[-1] / 2, 0), c); k.sheet(nd, S, [(0, -w), (L[-1], -w), (L[-1], w), (0, w)], h=.0056, th=.0013, back='inner', opt=dict(part='edge', who=who, L=L[-1]))
    for sg in (1, -1): k.tube(nd, np.stack([0 * o[:, 0] + sg * w, o[:, 1] + c[1] - n[:, 1] * .0020, o[:, 0] + c[2] - n[:, 0] * .0020], 1), .0018, nv=5, h=.008, dens=.4, opt=dict(part='bead'))
    if who == 'murmillo' or who == 'hoplomachus': # horsehair in the slot
        a = np.interp([.30 if who == 'murmillo' else .20, .96], [0, 1], [0, L[-1]]); N = int((820 if who == 'murmillo' else 640) / k.lod ** 1.6); r = Rand(7); t = np.sort(r.uniform(a[0], a[1], N)); z = np.interp(t, L, o[:, 0]); y = np.interp(t, L, o[:, 1]); nz, ny = np.interp(t, L, n[:, 0]), np.interp(t, L, n[:, 1]); x = r.uniform(-.0065, .0065, N); root = np.stack([x, y + c[1] + ny * .0005, z + c[2] + nz * .0005], 1); d = np.stack([x * 14, ny, nz * .75], 1); f = (t - a[0]) / (a[1] - a[0]); ln = (.082 if who == 'murmillo' else .10) * (np.sin(np.pi * np.clip(f * .80 + .20, 0, 1)) ** .5 * .75 + .3); hair(k, nd, root, d, np.tile([1., 0, 0], (N, 1)), ln, w=.011 * k.lod ** .8, droop=.40)
    for sg in (1, -1): # rivets along the foot of the crest
        q = base[6:-6][::max(1, len(base) // 11)]; [k.dome(nd, np.array([sg * (thick(p[None])[0] + .0012), p[1] + c[1] + (p[1] > 0) * .0040 * p[1] / np.hypot(*p), p[0] + c[2] + .0040 * p[0] / np.hypot(*p)]), unit(np.array([sg * .9, p[1], p[0]]) / [1, .2, .2]), .0026) for p in q]

# ---- relief and colour of the helmet
def paint_helmet(x, c):
    o = x.opt; pt = o.get('part'); h = np.zeros(x.shape); who = o.get('who'); s = zlib(x.key)
    if x.kind == 'inner': return K.metal(x, h, seed=s, hammer=2.2, rough=.36, dents=2, scratch=8, tarnish=.75, dust=.35, inner=True)
    if x.kind == 'lining': d = np.minimum(np.abs((x.u + x.v) / .0226 % 1 - .5), np.abs((x.u - x.v) / .0226 % 1 - .5)) * .016; return K.cloth(x, .0028 * (1 - np.exp(-(d / .0032) ** 2)), K.srgb('#b8a583'), s, dirt=.8, sweat=.9)
    if pt == 'bowl':
        a = np.arctan2(x.u, x.v); r = np.hypot(x.u, x.v); b = o['b']; e = b.rootlen(a) - r; ss = a * .115; h = np.maximum(h, K.cord(e - .009, .0016)); h += K.groove(e - .0125, .0007) * 2.5e-4 + K.groove(e - .0055, .0007) * 2.5e-4
        if who == 'murmillo': # laurel in front of the ears, a mask of Medusa over the brow
            m = K.sstep(1.05, .95, np.abs(a)); p = 2 * 1.05 * .115 / 14
            q = np.sign(a) ; h = np.maximum(h, K.laurel(np.abs(a) * .115, e - .029, .0165, .023) * .0017 * K.sstep(.30, .33, np.abs(a)) * K.sstep(1.06, 1.03, np.abs(a))); h = np.maximum(h, K.cord(e - .0455, .0011) * K.sstep(1.06, 1.05, np.abs(a)) * K.sstep(.29, .31, np.abs(a)))
            img = K.picture('gorgon'); h = K.stamp(x, h, np.rot90(img, 0), b.on(np.array(0.), .0315), (.052, .054), np.pi, .0062); [K.stamp(x, h, K.rosette(8), b.on(np.array(1.135 * q_), .031), (.021, .021), 0, .0020) for q_ in (-1, 1)]
        if who == 'thraex': h = K.stamp(x, h, K.picture('gorgon'), b.on(np.array(0.), .036), (.058, .060), np.pi, .0062)
        if who == 'hoplomachus': h = np.maximum(h, K.laurel(np.abs(a) * .115, e - .027, .0165, .021) * .0016 * K.sstep(.10, .15, np.abs(a)) * K.sstep(1.12, 1.06, np.abs(a)))
        if who == 'secutor': h = K.groove(e - .010, .0008) * 2.5e-4
        if who == 'provocator': h = K.stamp(x, h, K.eagle(), b.on(np.array(0.), .058), (.120, .080), np.pi, .0036)
        return K.metal(x, h, seed=s, hammer=1.3 if who == 'secutor' else 1.0, rough=.17, dents=16 if who == 'secutor' else 6, tarnish=.22)
    if pt == 'brim':
        b = o['b']; a = x.u / b.rm; w = b.edgelen(a) - b.rootlen(a); d = w - x.v; L = 2 * np.pi * b.rm; h = np.maximum(K.cord(d - .0085, .0009), 0) + K.groove(d - .0062, .0006) * 2.2e-4 + K.groove(d - .0108, .0006) * 2.2e-4; p = K.fit(L, .0052); h = np.maximum(h, K.bead(x.u, d - .0135, p, .0017)); h = np.maximum(h, K.cord(d - .0172, .0007)); return K.metal(x, h, seed=s, hammer=1., rough=.18, dents=16, tarnish=.22)
    if pt == 'plainbrim': b = o['b']; a = x.u / b.rm; d = b.edgelen(a) - b.rootlen(a) - x.v; return K.metal(x, K.groove(d - .0065, .0008) * 2.5e-4, seed=s, hammer=1.2, rough=.18, dents=14, tarnish=.24)
    if pt == 'fin': d = np.abs(K.along(x, o['base'], False)[1]); return K.metal(x, K.cord(d - .0125, .0008), seed=s, hammer=.8, rough=.19, dents=14, tarnish=.28)
    if pt == 'griffin': # feathers down the neck
        Z = -x.u * o['sg']; Y = x.v; p = .0062; rw = np.floor(Y / (p * .55)); F = np.zeros(x.shape)
        for dr in (0, 1): r_ = rw + dr; cx = (np.floor(Z / p + (r_ % 2) * .5) + .5 - (r_ % 2) * .5) * p; dd = np.hypot(Z - cx, (Y - r_ * p * .55) * .8); q = (dd < p * .58) & (F == 0); F = np.where(q, .35 + .65 * (dd / (p * .58)) ** 1.5, F)
        return K.metal(x, F * .0007 * K.sstep(.034, .026, Y) * K.sstep(.004, -.002, Z), seed=s, hammer=.2, rough=.2, dents=0, scratch=20, tarnish=.30)
    if pt == 'cheek' and who == 'secutor': sd, d, L = K.along(x, o['line']); d = np.abs(d); return K.metal(x, np.maximum(K.cord(d - .0065, .0009), 0) + K.groove(x.e - .0052, .0008) * 2.5e-4, seed=s, hammer=1.3, rough=.18, dents=26, scratch=80, tarnish=.24)
    if pt == 'cheek':
        sd, d, L = K.along(x, o['line']); d = np.abs(d); sg = o['sg']; e = x.e; h = np.maximum(h, K.cord(d - .0062, .0011)); h = np.maximum(h, K.cord(e - .0105, .0009)); U = x.u * sg; low = x.v < -.086
        # field below the grille: scroll of vine with a rosette; behind it a standing figure
        F = np.zeros(x.shape); m = lambda p: np.asarray(p) * [sg, 1]
        F = K.line(x, F, m(K.smoothpoly([(.012, -.158), (.030, -.140), (.046, -.112), (.066, -.098), (.090, -.104), (.108, -.122), (.128, -.112), (.150, -.090)], 80, False)), np.linspace(.0014, .0009, 6), .0012)
        for cx, cy, r0, a0, tn in ((.032, -.112, .0165, -1.2, -1.6), (.060, -.130, .0170, 1.7, 1.7), (.092, -.1255, .0125, 2.0, 1.6), (.118, -.0990, .0135, -2.0, -1.6), (.146, -.107, .0085, 1.9, 1.5)):
            F = K.line(x, F, m(K.spiral((cx, cy), r0, .0032, tn, a0)), np.linspace(.0011, .0008, 5), .0011); F = K.stamp(x, F, K.rosette(), m((cx, cy)), (r0 * .82, r0 * .82), 0, .0016)
            for j in range(5): t = a0 + tn * 2 * np.pi * (.08 + j * .13); rr = r0 * (1.12 - j * .05); F = K.stamp(x, F, K.leaf(), m((cx + np.cos(t) * rr, cy + np.sin(t) * rr)), (.0105, .0056), (t + np.sign(tn) * 1.0) if sg > 0 else np.pi - (t + np.sign(tn) * 1.0), .0011)
        F *= (d > .009) & (e > .013); h = np.maximum(h, F); return K.metal(x, h, seed=s, hammer=.8, rough=.19, dents=9, tarnish=.28)
    if pt == 'grille':
        s1, d1, L = K.along(x, o['fr']); d1 = np.abs(d1); s2, d2, L2 = K.along(x, o['gr']); out = ~inside(o['gr'], x.q); h = .0007 * out * K.sstep(0, .0012, np.abs(d2)); h = np.maximum(h, out * (.0006 + K.bead(s2, np.abs(d2) - .0030, K.fit(L2, .0040), .0014))); rim = np.clip(1 - np.abs(x.e - .0006) / .0006, 0, 1) * .00025; h = np.maximum(h, rim * ~out); return K.metal(x, h, seed=s, hammer=.5, rough=.20, dents=8, tarnish=.30)
    if pt == 'crest':
        s1, d1, L = K.along(x, o['o'], False); d1 = np.abs(d1); s2, d2, L2 = K.along(x, o['base'], False); d2 = np.abs(d2); h = np.maximum(h, K.cord(d1 - .017, .0010)); h = np.maximum(h, K.cord(d2 - .0135, .0010)); fld = (d1 > .0185) & (d2 > .0148); 
        if who == 'murmillo': # scales, the fish that gave the type its name
            p = .0100; R = np.hypot(x.u, x.v); A = np.arctan2(x.v, x.u) * .15; row = np.floor(R / (p * .52)); F = np.zeros(x.shape)
            for dr in (0, 1): rw = row + dr; cx = (np.floor(A / p + (rw % 2) * .5) + .5 - (rw % 2) * .5) * p; dd = np.hypot(A - cx, (R - rw * p * .52)); k_ = (dd < p * .56) & (F == 0); F = np.where(k_, .35 + .65 * (dd / (p * .56)) ** 1.6 - .25 * np.exp(-((A - cx) / .0006) ** 2), F)
            h = np.maximum(h, F * .0009 * fld * K.sstep(.0185, .0200, d1))
        else: h = np.maximum(h, K.laurel(s2, d2 - .024, .015, .016) * .0013 * fld)
        r = K.metal(x, h, seed=s, hammer=.6, rough=.20, dents=6, tarnish=.30, silver=(lambda q: fld * .0)); return r
    if pt == 'edge': d = np.abs(x.v); slot = (d < .0068) & (x.u > .27 * o['L']) & (x.u < .97 * o['L']); h = np.where(slot, -.0015, 0) + K.cord(d - .0082, .0008); h = np.maximum(h, K.rope(x.u, d - .0105, K.fit(o['L'], .0042), .0012)); r = K.metal(x, h, seed=s, hammer=.4, rough=.2, dents=5, tarnish=.3); return r
    if pt in ('tube', 'flange'): t = np.zeros(x.shape); t = K.groove((x.v / .006 % 1 - .5) * .006 + x.u * .15, .0006) * 2e-4 if pt == 'tube' else t; return K.metal(x, t, seed=s, hammer=.2, rough=.2, dents=0, scratch=10, tarnish=.35)
    return K.metal(x, h, seed=s, hammer=.3, rough=.18, dents=0, scratch=14, tarnish=.22)
def zlib(k): import zlib as z; return z.crc32(k.encode()) % 997

