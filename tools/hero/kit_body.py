"""What is worn below the neck: arm guard, padding, greaves, belt, loincloth, leg bands, shoulder guard, breastplate."""
import numpy as np, os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from kit_lib import *
import kit_paint as K
from kit_helmet import band, K_round, zlib, D, hexholes
WORK = K.WORK
class Limb:
    """Surface round a limb. Map: u = angle from the middle line times rm, v = minus the distance from the first joint, so up on the map is up the limb."""
    def __init__(s, B, side, bones, pad, mid=0., rm=.055, smooth=1.2, grow=None):
        z = B.sleeve(side, bones, 110, 72, smooth); s.L = z['L']; s.rm = rm; s.z = z; s.mid = mid; na = 72; a = np.linspace(-np.pi, np.pi, na + 13)[:]; da = 2 * np.pi / na; a = np.arange(-6, na + 7) * da - np.pi; R = z['R']; S_ = z['S']; i = ((a + mid) / da) % na; j = np.floor(i).astype(int); fr = i - j; Ra = R[:, j % na] * (1 - fr) + R[:, (j + 1) % na] * fr; q = np.cos(a + mid)[None, :, None] * z['E1'][:, None] + np.sin(a + mid)[None, :, None] * z['E2'][:, None]; A, SS = np.meshgrid(a, S_); rr = Ra + (pad(A, SS) if callable(pad) else pad)
        if grow is not None: rr = grow(rr, A, SS)
        P = z['C'][:, None] + q * rr[..., None]; s.P = P[::-1].transpose(1, 0, 2); s.t = Table(s.P, (a[0] * rm, a[-1] * rm), (-S_[-1], -S_[0])); orient(s.t, (0, -S_[-1] / 2), z['C'][len(S_) // 2])
    def poly(s, a0, a1, s0, s1, n=40): a = np.linspace(a0, a1, n) * s.rm; return np.concatenate([np.stack([a, 0 * a - s1], 1), np.stack([a[::-1], 0 * a - s0], 1)])
def strap(k, node, L, s0, w=.014, a=(-np.pi, np.pi), tilt=0., lift=.001, th=.0022, buckle=None, kind='leather', S=None, dens=.8):
    t = np.linspace(a[0], a[1], 60); S = S or L.t; q = np.stack([t * L.rm, -s0 + tilt * np.sin(t)], 1); band(k, node, S, q, w, lift=lift, th=th, h=.0065, kind=kind, back=None, dens=dens, opt=dict(part='strap'), disp=True)
    if buckle is not None: buckle_at(k, node, S, np.array([buckle * L.rm, -s0 + tilt * np.sin(buckle)]), w, lift + th * .6)
def buckle_at(k, node, S, q, w, lift, ang=0.):
    """A bronze buckle: a D-shaped ring, its bar and tongue, and a keeper."""
    p = S(q[None])[0]; n = normal(S, q[None])[0]; e = unit(S(q[None] + [1e-3, 0])[0] - S(q[None] - [1e-3, 0])[0]); f = np.cross(n, e); W = w * .72; t = np.linspace(-np.pi / 2, np.pi / 2, 9); ring = np.concatenate([np.stack([np.cos(t) * W * .8, np.sin(t) * W], 1), np.array([[-W * .15, W], [-W * .15, 0], [-W * .15, -W]])]); P = p + n * (lift + .0014) + ring[:, :1] * e + ring[:, 1:] * f; k.tube(node, P, .0013, nv=6, h=.003, closed=True, share='own_buckle', opt=dict(part='bead')); k.tube(node, p + n * (lift + .0022) + np.array([-W * .2, W * .35, W * .85])[:, None] * e, [.0011, .0010, .0006], nv=5, h=.005, share='own_tongue', opt=dict(part='bead')); j = np.linspace(-1, 1, 7); k.tube(node, p + n * (lift + .0012 - .0014 * np.abs(j) ** 4)[:, None] - e * W * 1.5 + f * (j * w * .56)[:, None], .0016, nv=6, h=.004, flat=(1, .55), share='own_keeper', opt=dict(part='bead'))

def manica(k, B, side='r', high=.050, node='soft'):
    """Quilted linen wound tightly round the sword arm, from below the shoulder to the back of the hand, laced on the inside of the forearm, tied with thongs that cross over the elbow.
    The binding presses soft flesh in: a quarter slimmer than the first one, which stood 13 mm off the skin all the way and hid the hand from the man himself."""
    bones = ('upperarm', 'lowerarm', 'hand', 'middle_01'); h, i, p, m2 = [B.j(f'{b}_{side}') for b in ('hand', 'index_01', 'pinky_01', 'middle_03')]; back = unit(np.cross(i - h, p - h)); m1 = B.j(f'middle_01_{side}'); dr_ = m2 - m1; al_ = unit(m1 - h); dr_ = dr_ - al_ * (dr_ @ al_); back = back if back @ dr_ < 0 else -back; # the fingers droop to the palm, measured across the middle bone of the hand: the plain direction of the finger gave the wrong side, and the flap lay in the palm
    z = B.sleeve(side, bones, 110, 72); e = np.array([z['E1'][-20] @ back, z['E2'][-20] @ back]); mid = np.arctan2(e[1], e[0]); Ll, Lw = z['L'][1:3]; Le = z['L'][-1]
    el, sh = B.j(f'lowerarm_{side}'), B.j(f'upperarm_{side}'); d = unit((sh + h) / 2 - el); j_ = np.argmin(np.abs(z['S'] - Ll)); crook = (np.arctan2(z['E2'][j_] @ d, z['E1'][j_] @ d) - mid + np.pi) % (2 * np.pi) - np.pi # the side to which the elbow bends
    ua = unit(el - sh); pit = B.j('spine_02') - sh; pit = unit(pit - ua * (pit @ ua)); jp = np.argmin(np.abs(z['S'] - .08)); a_pit = (np.arctan2(z['E2'][jp] @ pit, z['E1'][jp] @ pit) - mid + np.pi) % (2 * np.pi) - np.pi; slant = .058; top = lambda a_: high + slant * np.clip(np.cos(a_ - a_pit), 0, 1) ** 1.5 # the upper edge runs lower in the armpit, where arm and chest are not yet apart
    def grow(r, A, S): # r: the skin. Pressed in most on the forearm, not at all at the two ends, where bare skin comes out from under the linen
        hi = top(A); sq = .055 * sstep(hi + .02, hi + .08, S) + .045 * sstep(Ll - .07, Ll + .05, S); sq = sq * sstep(Lw - .012, Lw - .055, S); hand = sstep(Lw - .005, Lw + .02, S)
        r = r * (1 - sq) + .0030 + .0010 * sstep(hi + .02, hi, S) + .0045 * np.clip(np.cos(A - a_pit), 0, 1) * sstep(hi + .07, hi + .02, S); return r * (1 - hand) + hand * (np.minimum(r, .034 + .008 * np.abs(np.sin(A))) - .0002) # the flap lies on the skin, 3 mm of linen and its quilting above it; let into the skin it looked painted on
    L = Limb(B, side, bones, 0., mid=mid, rm=.044, smooth=1.6, grow=grow); w0 = np.pi + .025; a = np.linspace(-w0, w0, 60) * L.rm
    cuff = Lw + .002; Le = Lw + .74 * (Le - Lw); dh = Le - Lw; hand = [(-1.95, cuff + .001), (-1.58, cuff + .004), (-1.30, Lw + .022), (-1.20, Lw + .60 * dh), (-.98, Le - .008), (-.5, Le), (.5, Le), (.98, Le - .008), (1.20, Lw + .60 * dh), (1.30, Lw + .022), (1.58, cuff + .004), (1.95, cuff + .001)]; lo = np.array([(x * L.rm, -s) for x, s in [(-w0, cuff - .004)] + hand + [(w0, cuff - .004)]]); lo = np.concatenate([smoothpoly(lo[:7], 40, False), smoothpoly(lo[6:], 40, False)[1:]]); poly = np.concatenate([lo, np.stack([a[::-1], -top(a[::-1] / L.rm)], 1)])
    ties = [(high + .018, slant, a_pit), (high + .5 * (Ll - .055 - high) + .02, .006, 1.), (Ll - .055, .005, crook), (Ll + .058, -.005, crook), (Lw - .075, .005, 2.), (Lw - .016, .002, 0.)] # where each thong goes round, how much it slants, and where it is highest
    k.cover.append(['arm', side, high, cuff, slant, *pit]); k.cover.append(['flap', side, cuff, Le, *back]); k.sheet(node, L.t, poly, h=.0080, th=.0048, back=None, kind='quilt', opt=dict(part='manica', arm=side, pitch=.0175, ties=ties, elbow=(Ll, crook), rm=L.rm, line=poly))
    k.tube(node, L.t(lo) - normal(L.t, lo) * .0004, .0019, nv=6, h=.0055, kind='leather', dens=.6, opt=dict(part='thong', arm=True)) # the lower edge is bound with leather all the way round, and lies on the skin
    g_ = np.stack(np.meshgrid(np.linspace(-1.95, 1.95, 90) * L.rm, np.linspace(-Le, -cuff, 60), indexing='ij'), -1).reshape(-1, 2); g_ = g_[inside(poly, g_)]; palm_strap(k, B, side, node, h, al_, back, .66 * dh, L.t(g_) + normal(L.t, g_) * .0036)
    path = lambda s, tl, ph, t: np.stack([t * L.rm, -(s + tl * bow(t - ph, tl))], 1)
    for j, (s, tl, ph) in enumerate(ties): # two turns side by side, a knot and its two ends
        for o in (-.0032, .0032) if j in (0, 2, 3, 5) else (0.,): thong(k, node, L, path(s + o, tl if o < 0 or j == 0 else -tl * .4, ph, np.linspace(-np.pi, np.pi, 60)))
        t0 = [1.0, 1.7, 2.1, 1.5, 1.9, 1.35][j] * (1 if side == 'r' else -1); q = path(s, tl, ph, np.array([t0])); P0 = L.t(q)[0]; N0 = normal(L.t, q)[0]; k.dome(node, P0 + N0 * .0014, N0, .0046, .0036, rings=2, nv=7, share='knot', kind='leather', opt=dict(part='knot'))
        for sg in (1, -1): r_ = np.linspace(0, 1, 6); lace(k, node, L, q[0] + np.stack([sg * (.004 + .010 * r_), -(.022 + .006 * sg) * r_ ** 1.3], 1), .0011, .0026)
    for sg in (1, -1): r_ = np.linspace(-1, 1, 24); thong(k, node, L, np.stack([((crook + np.pi + sg * 1.05 * r_ + np.pi) % (2 * np.pi) - np.pi) * L.rm, -(Ll + .0015 + .0565 * r_)], 1), lift=.0022) # crossed over the point of the elbow
    ys = np.arange(Ll + .072, cuff - .014, .0205); Z = [] # lacing along the seam: eyelets on both sides and a thong through them
    for j, s in enumerate(ys):
        for sg in (-1, 1): q = np.array([sg * (np.pi - .24) * L.rm, -s]); k.dome(node, L.t(q[None])[0] + normal(L.t, q[None])[0] * .0026, normal(L.t, q[None])[0], .0028, .0008, rings=1, nv=6, share='eyelet', kind='leather', opt=dict(part='eyelet'))
        Z += [((-1) ** j * (np.pi - .24), s)]
    for ph in (1, -1): q = np.array([[a_ * ph * L.rm, -s] for a_, s in Z]); lace(k, node, L, q, .0011, .0038)
    return L
def palm_strap(k, B, side, node, h, al, back, s, flap): # flap: points on the outside of the linen
    """The strap that holds the flap on the back of the hand: over the linen, round the edge of the hand and through the palm behind the roots of the fingers, where the hilt lies on it."""
    ac = np.cross(al, back); ix = [i for i, n in enumerate(B.names) if n.endswith('_' + side) and n.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky')]; m = B.W[:, ix].sum(1) > .72; a = np.linspace(0, 2 * np.pi, 73); sd = np.sign((B.j(f'index_01_{side}') - h) @ ac)
    at = s + .013 * np.sin(a) * sd; d = np.cos(a)[:, None] * back + np.sin(a)[:, None] * ac; o = h + al * at[:, None] - back * .002; w = .0042; R = [B.ray(o + al * x, d, m, .07) for x in (-w, 0, w)]; r = np.nanmax(np.where(np.isnan(R), -1, R), 0); ok = r > 0; r = np.interp(a, a[ok], r[ok], period=2 * np.pi) + .0013 # no skin of the hand where the thumb begins: the strap goes straight across
    X = flap[None] - o[:, None]; t_ = (X * d[:, None]).sum(2); x_ = np.abs(X @ al); y_ = np.linalg.norm(X - d[:, None] * t_[..., None] - al * (X @ al)[..., None], axis=2); r = np.maximum(r, np.where((x_ < w + .0025) & (y_ < .0035) & (t_ > 0), t_, 0).max(1) + .0006); r = gaussian_filter1d(r[:-1], .9, mode='wrap'); r = np.r_[r, r[0]]; P = o + d * r[:, None]; g = P[:, None] + al[None, None] * np.linspace(-w, w, 5)[None, :, None]; Ln = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); T = Table(g, (0, Ln), (-w, w)); orient(T, (Ln / 2, 0), h + al * s); k.sheet(node, T, [(0, -w), (Ln, -w), (Ln, w), (0, w)], h=.0055, th=.0019, back=None, kind='leather', opt=dict(part='strap', arm=True), dens=1.); l_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; buckle_at(k, node, T, np.array([np.interp(.62 if sd > 0 else 2 * np.pi - .62, a, l_), 0]), .0105, .0006)
bow = lambda a, tl: np.clip(np.cos(a), 0, 1) ** 1.5 if tl > .03 else np.cos(a)
def thong(k, node, L, q, w=.0030, lift=.0014): # a flat strip of leather along the line q of the map, drawn into the linen
    P = np.array([L.t(x[None])[0] + normal(L.t, x[None])[0] * lift for x in q]); N = np.array([normal(L.t, x[None])[0] for x in q]); return strip(k, node, P, N, w)
def strip(k, node, P, N, w, th=.0013): # the strip as a low roof of two faces: from outside it cannot be told from a band with four
    T = unit(np.gradient(P, axis=0)); S = np.cross(N, T); g = np.stack([P + S * w - N * th, P + S * w * .55 + N * th * .8, P - S * w * .55 + N * th * .8, P - S * w - N * th], 1); L_ = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); T_ = Table(g, (0, L_), (-w, w)); orient(T_, (L_ / 2, 0), P[len(P) // 2] - N[len(P) // 2] * .05); n = max(3, int(np.ceil(L_ / (.0085 * k.lod)))) + 1; u = np.linspace(0, L_, n); v = np.linspace(-w, w, 4 if k.lod < 1.5 else 3); q = np.stack(np.meshgrid(u, v, indexing='ij'), -1).reshape(-1, 2); i = np.arange(len(q)).reshape(n, -1); F = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)]); F = F[:, ::-1] if T_.sgn < 0 else F
    return k.add(node=node, P=T_(q), N=normal(T_, q), F=F, q=q, S=T_, lo=np.array([0, -w]), hi=np.array([L_, w]), poly=None, holes=(), kind='leather', dens=.55, opt=dict(part='thong', r=w, arm=True), side=1)
def lace(k, node, L, q, r, lift):
    pts = []
    for a, b in zip(q[:-1], q[1:]): # over the seam: go round the outside when the ends lie on different sides
        for t in np.linspace(0, 1, 6)[:-1]:
            u0 = a[0] / L.rm; u1 = b[0] / L.rm; u1 = u1 + 2 * np.pi if u0 > 1 and u1 < -1 else u1 - 2 * np.pi if u0 < -1 and u1 > 1 else u1; x = u0 + (u1 - u0) * t; x = (x + np.pi) % (2 * np.pi) - np.pi; Q = np.array([[x * L.rm, a[1] + (b[1] - a[1]) * t]]); pts.append(L.t(Q)[0] + normal(L.t, Q)[0] * lift)
    k.tube(node, np.array(pts), r, nv=5, h=.007, kind='leather', dens=.5, opt=dict(part='thong'))

LEG = ('thigh', 'calf', 'foot')
def padding(k, B, side, s0, s1, node='soft', pad=.0085, pitch=.0205, cross=False, straps=()):
    k.cover.append(['leg', side, s0, s1])
    L = Limb(B, side, LEG, lambda A, S: pad + .002 * sstep(s0 + .03, s0, S) + .002 * sstep(s1 - .03, s1, S), rm=.062, smooth=1.6); k.sheet(node, L.t, L.poly(-np.pi, np.pi, s0, s1), h=.0096, th=.0095, back=None, kind='quilt', opt=dict(part='pad', pitch=pitch, straps=[s0 + .006, s0 + .013, *straps], rm=L.rm, cross=cross), dens=.75); strap(k, node, L, s0 + .0085, .018, lift=.0058, th=.0040, kind='leather'); return L # the upper edge is bound with leather
def wraps(k, B, side, s0, s1, node='soft'): # bands of wool or linen wound round the shin and ankle
    k.cover.append(['leg', side, s0, s1])
    L = Limb(B, side, LEG, lambda A, S: .0062 + .0012 * sstep(s0 + .02, s0, S), rm=.055, smooth=1.4); k.sheet(node, L.t, L.poly(-np.pi, np.pi, s0, s1), h=.0100, th=.0068, back=None, kind='wrap', opt=dict(pitch=.030, rm=L.rm), dens=.75); [lace(k, node, L, np.array([[(-np.pi + 2 * np.pi * ((j * .5) % 1)) * L.rm * ph, -(s0 + .015 + (s1 - s0 - .03) * j / 7)] for j in range(8)]), .0016, .0052) for ph in ()]; return L
def tied(kn, high): return [kn + .085, kn + .20, kn + .315] + ([kn - .115] if high else []) # where the straps of a greave go round the leg
def greave(k, B, side, high, design, node):
    """Bronze shin guard over the padding: short for the bearers of the great shield, to the thigh for the small."""
    kn = B.sleeve(side, LEG)['L'][1]; L2 = B.sleeve(side, LEG)['L'][2]
    def grow(r, A, S): r = gaussian_filter(r, (5, 5), mode=('nearest', 'nearest')); c = np.clip(np.cos(A), 0, 1); r = r + .0045 * np.exp(-np.abs(A) / .16) * sstep(kn - .0, kn + .06, S) + .004 * np.abs(np.sin(A)) ; return r + (.010 * np.exp(-((S - kn) / .035) ** 2 - (A / .75) ** 2) + .0042 * np.exp(-((S - kn + .066) / .032) ** 2) + .030 * sstep(kn - .06, kn - .19, S) * (.4 + .6 * c) if high else 0) + .006 * sstep(L2 - .07, L2 - .03, S)
    L = Limb(B, side, LEG, .0175, rm=.062, smooth=2., grow=grow); top = kn + .040 if not high else kn - .185; c = [(0, top - .012), (.8, top + .004), (1.35, top + .035), (1.60, top + .10), (1.66, kn + .19), (1.60, kn + .29), (1.35, kn + .352), (.75, kn + .372), (0, kn + .358)]
    if high: c = [(0, top), (.75, top + .008), (1.15, top + .035), (1.32, kn - .10), (1.38, kn - .01), (1.52, kn + .09), (1.60, kn + .19), (1.55, kn + .29), (1.30, kn + .352), (.75, kn + .372), (0, kn + .358)]
    c = c + [(-a, s) for a, s in c[-2:0:-1]]; line = smoothpoly([(a * L.rm, -s) for a, s in c], 200); far = cKDTree(smoothpoly(line, 1500)); hollow = lambda q: .0014 + .0034 * sstep(.003, .022, far.query(q)[0]) # thin at the rim, more room between plate and coarse inside further in
    k.sheet(node, L.t, line, h=.0078, th=.0014, th_fn=hollow, back='inner', backdens=.25, backh=1.6, opt=dict(part='greave', high=high, design=design, line=line, kn=kn, rm=L.rm), dens=1.0); ln = line[::2]; k.tube(node, L.t(line) , .0019, nv=6, h=.007, closed=True, dens=.5, opt=dict(part='bead'))
    fascia(k, L, line, 1.2 if high else 1.45, node)
    Lp = Limb(B, side, LEG, .0122, rm=.062, smooth=1.6); ss = tied(kn, high)
    for s in ss: # rings on the edges and a strap behind
        i = np.argmin(np.abs(-line[:, 1] - s) + (line[:, 0] < 0) * 9); ea = line[i, 0] / L.rm; t = np.linspace(ea - .16, 2 * np.pi - ea + .16, 50); q = np.stack([((t + np.pi) % (2 * np.pi) - np.pi) * L.rm, 0 * t - s], 1); f = sstep(ea - .16, ea + .22, t) * sstep(2 * np.pi - ea + .16, 2 * np.pi - ea - .22, t); P0, P1 = L.t(q) + normal(L.t, q) * .0022, Lp.t(q) + normal(Lp.t, q) * .0016; P = P0 * (1 - f[:, None]) + P1 * f[:, None]; up = L.z['t'][np.argmin(np.abs(L.z['S'] - s))]; w = .0065; g = P[:, None] + up[None, None] * np.linspace(w, -w, 5)[None, :, None]; Ln = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); T = Table(g, (0, Ln), (-w, w)); orient(T, (Ln / 2, 0), L.z['C'][np.argmin(np.abs(L.z['S'] - s))]); k.sheet(node, T, [(0, -w), (Ln, -w), (Ln, w), (0, w)], h=.0065, th=.002, back=None, kind='leather', opt=dict(part='strap'), dens=.8)
        for sg in (1, -1): q = np.array([[sg * (ea - .10) * L.rm, -s]]); k.dome(node, L.t(q)[0] + normal(L.t, q)[0] * .0040, normal(L.t, q)[0], .0042, .0022)
        buckle_at(k, node, T, np.array([Ln * .22, 0]), .013, .0006)
    return L

def fascia(k, L, line, wide, node):
    """A roll of linen that is stuffed into the mouth of the greave: from the rim inwards, to deep in the leg. A bent knee draws the leg back from the bronze, and one looked into a black hole there."""
    a, s = line[:, 0] / L.rm, -line[:, 1]; m = (np.abs(a) < wide) & (s < s.min() + .10); o = np.argsort(a[m]); q = np.linspace(-1, 1, 41) * np.abs(a[m]).max(); s = np.interp(q, a[m][o], s[m][o]); P0 = L.t(np.stack([q * L.rm, -s], 1)); at = lambda A: np.stack([np.interp(s, L.z['S'], A[:, i]) for i in range(3)], 1); C, T_ = at(L.z['C']), unit(at(L.z['t'])); d = C - P0; d = d - T_ * (d * T_).sum(1)[:, None]; r = np.linalg.norm(d, axis=1); d = d / r[:, None]
    v = np.linspace(0, 1, 13); v = v ** 1.3; D = v[None] * (r * .72)[:, None]; side = sstep(1., .75, np.abs(q) / np.abs(q).max())[:, None]; up = .0005 + (.0095 * np.sin(np.pi * np.clip(D / .030, 0, 1)) * (.3 + .7 * side)) - .30 * np.clip(D - .030, 0, 1); P = P0[:, None] + d[:, None] * (D + .0014)[..., None] - T_[:, None] * up[..., None]; Lu = np.linalg.norm(np.diff(P0, axis=0), axis=1).sum(); Lv = float(r.mean() * .72); T = Table(P, (0, Lu), (0, Lv)); T.sgn = 1; T.sgn = 1 if normal(T, np.array([[Lu / 2, .012]]))[0] @ -T_[20] > 0 else -1; k.sheet(node, T, [(0, 0), (Lu, 0), (Lu, Lv), (0, Lv)], h=.0085, back=None, edge=False, kind='quilt', opt=dict(part='fascia', Lv=Lv), dens=.5)
def belt(k, B, yw, cz, node='soft', h=.112, seed=0, pad=.0140):
    """Broad belt of leather with bronze plates over the loincloth."""
    arm = B.W[:, [i for i, n in enumerate(B.names) if n[:-2] in ('upperarm', 'lowerarm', 'hand')]].sum(1) < .2; a = np.linspace(-np.pi, np.pi, 97); y = np.linspace(-.075, .075, 13); A, Y = np.meshgrid(a, y, indexing='ij'); d = np.stack([np.sin(A), 0 * A, np.cos(A)], -1); o = np.stack([0 * A, yw + Y, 0 * A + cz], -1); R = B.ray(o.reshape(-1, 3), d.reshape(-1, 3), arm, .5).reshape(A.shape); R = np.where(np.isnan(R), np.nanmedian(R), R); R = gaussian_filter(np.maximum(R, R[:, np.abs(y) < h / 2].max(1, keepdims=True) - .013), (2., 2.), mode=('wrap', 'nearest')) + pad; rm = R.mean(); s = Table(o + d * R[..., None], (-np.pi * rm, np.pi * rm), (-.075, .075)); orient(s, (0, 0), [0, yw, cz]); L = 2 * np.pi * rm; k.belt = s; k.belt_rm = rm
    poly = [(-L / 2, -h / 2), (L / 2, -h / 2), (L / 2, h / 2), (-L / 2, h / 2)]; k.sheet(node, s, poly, h=.0098, th=.0045, back='leatherback', backh=1.8, backdens=.25, kind='belt', opt=dict(part='belt', h=h, rm=rm, seed=seed), dens=.95)
    n = 9; w = .070
    for i in range(n): # round-headed nails at the corners of the plates
        c = (i - (n - 1) / 2) * w * 1.06
        for sx in (-1, 1):
            for sy in (-1, 1): k.rivets(node, Surf(lambda q: s(q) + normal(s, q) * .0016, s.sgn), [(c + sx * (w / 2 - .006), sy * (h / 2 - .0145))], .0028)
    for y in (-.030, .030): # two straps with buckles close it behind
        t = np.linspace(-.55, .55, 24); band(k, node, s, np.stack([((t + np.pi + np.pi) % (2 * np.pi) - np.pi) * rm, 0 * t + y], 1)[np.argsort(((t + 2 * np.pi) % (2 * np.pi) - np.pi))] if False else np.stack([(np.pi - .02 - np.linspace(.9, 0, 24)) * rm, 0 * t + y], 1), .020, lift=.0006, th=.0025, h=.007, kind='leather', back=None, opt=dict(part='strap')); buckle_at(k, node, s, np.array([(np.pi - .45) * rm, y]), .020, .003)
    return s
def tuck(k, P, yw, cz, gap): # flat under the belt, free again below it
    s = k.belt; h = .056; x, z = P[..., 0], P[..., 2] - cz; r = np.hypot(x, z); a = np.arctan2(x, z); q = np.stack([a * k.belt_rm, np.clip(P[..., 1] - yw, -.07, .07)], -1); b = s(q); lim = np.hypot(b[..., 0], b[..., 2] - cz) - .0055 - gap + .20 * sstep(yw - h - .002, yw - h - .085, P[..., 1]) ** 1.3; r2 = np.minimum(r, lim); return np.stack([x * r2 / r, P[..., 1], cz + z * r2 / r], -1)
def loincloth(k, B, node='soft', col='#d8ccb2', edge=None):
    d = np.load(f'{WORK}/loincloth.npz')
    for nm in ('wrap', 'end'):
        P = d[nm]; P = gaussian_filter(P, (1.3, 1.6, 0) if nm == 'wrap' else (2.6, 4.2, 0), mode='nearest'); P = tuck(k, P, float(d['yw']), float(d['cz']), .0045 if nm == 'wrap' else .0015); Lx = np.linalg.norm(np.diff(P[:, ::6], axis=0), axis=2).sum(0).mean(); Ly = np.linalg.norm(np.diff(P[::6], axis=1), axis=2).sum(1).mean(); T = Table(P[:, ::-1], (0, Lx), (0, Ly)); orient(T, (Lx / 2, Ly / 2), [0, P[..., 1].mean(), float(d['cz'])]); e = .004; k.sheet(node, T, [(e, e), (Lx - e, e), (Lx - e, Ly - e), (e, Ly - e)], h=.0112, th=.0016, back='linen', backh=1.3, backdens=.45, kind='linen', opt=dict(part=nm, col=col, Lx=Lx, Ly=Ly, stripe=edge), dens=.62)
    # between the legs: the cloth lies close to the body
    m = (B.v[:, 1] < float(d['yw']) - .10) & (B.v[:, 1] > B.j('thigh_l')[1] - .095) & (np.abs(B.v[:, 0]) < .075); f = B.f[m[B.f].all(1)]; u = np.unique(f); mp = np.full(len(B.v), -1); mp[u] = np.arange(len(u)); V = B.v[u] + B.n[u] * .006; f = mp[f]; import scipy.sparse as sp; q = np.stack([V[:, 0], V[:, 2]], 1); k.mesh(node, V, f, q, kind='linen', opt=dict(part='crotch', col=col), dens=.3); return d

FOLD = float(os.environ.get('FOLD', .7)); SOFT = [float(x) for x in os.environ.get('SOFT', '.4,1.3').split(',')]
def tunic(k, B, node='soft', col='#e2d8c2', clavi=None):
    """Tunic of two rectangles, draped by kit_tunic.py on a man with his arms down. It is cut, painted and shaded in that pose; unpose() takes it back to the rest pose of the skeleton, so that
    the game, which lowers the arms again, gets the folds as they fell. clavi: colour of the two upright stripes, or None."""
    d = np.load(f'{WORK}/tunic.npz'); Lx = float(d['width']); ra = int(d['ra']); B.pose = d['pose']; A = B.posed(d['body']); k.pose = d['pose']; F, Bk = d['front'], d['back']; m, n = F.shape[:2]; Ly = float(d['length']); sl = np.abs(np.linspace(-Lx / 2, Lx / 2, m)); shut = sl > float(d['slit']) / 2; side = np.arange(n) >= ra
    def hem_even(F, Bk): # a hem is a straight thread: the raw edge of the cloth is evened all the way round, over the seams of the two pieces, and the rows beside it go with it. Each piece by itself left a notch at the seam on the shoulder
        F, Bk = F.copy(), Bk.copy(); r = 7; w_ = np.cos(np.linspace(0, np.pi / 2, r + 1)[:-1]) ** 2; ev = lambda c: gaussian_filter1d(c, 2.6, axis=0, mode='wrap'); low_ = sstep(ra, ra - 3, np.arange(ra + 1))[:, None]
        for q, sg in ((0, 1), (-1, -1)):
            c = np.concatenate([F[q, :ra + 1], Bk[q, :ra + 1][::-1]]); d_ = ev(c) - c
            for P, g in ((F, d_[:ra + 1]), (Bk, d_[ra + 1:][::-1])):
                for i_ in range(r): P[q + sg * i_, :ra + 1] += g * low_ * w_[i_]
        c = np.concatenate([F[:, -1], Bk[::-1, -1]]); d_ = ev(c) - c
        for P, g in ((F, d_[:m]), (Bk, d_[m:][::-1])):
            for i_ in range(r): P[:, -1 - i_] += g * w_[i_]
        return F, Bk
    F, Bk = hem_even(F, Bk)
    def smooth(s1, s0): # the two pieces are one cloth where they are sewn: shoulder and side
        o = []
        for P, Q in ((F, Bk), (Bk, F)):
            r = 12; top = np.where(shut[:, None, None], Q[:, 1:r + 1][:, ::-1], 2 * P[:, :1] - P[:, 1:r + 1][:, ::-1]); X = np.concatenate([top, P, 2 * P[:, -1:] - P[:, -r - 1:-1][:, ::-1]], 1); Qx = np.concatenate([Q[:, :1].repeat(r, 1), Q, Q[:, -1:].repeat(r, 1)], 1); ok = np.r_[np.zeros(r, bool), side, np.ones(r, bool)][None, :, None]
            le = np.where(ok, Qx[1:r + 1][::-1], 2 * X[:1] - X[1:r + 1][::-1]); ri = np.where(ok, Qx[-r - 1:-1][::-1], 2 * X[-1:] - X[-r - 1:-1][::-1]); X = np.concatenate([le, X, ri], 0); X = gaussian_filter(X, (s0, s1, 0), mode='nearest')[r:-r, r:-r]; o.append(X)
        a, b = o; e = (a[:, 0] + b[:, 0]) / 2; a[shut, 0] = b[shut, 0] = e[shut]
        for q in (0, -1): e = (a[q] + b[q]) / 2; a[q, side] = b[q, side] = e[side]
        return a, b
    fine, low = smooth(.5, 1.), smooth(SOFT[0], SOFT[1]) # more along the folds than across them: they run clean, and do not crumple. A cell is 9 mm: with 1.35 across, nine tenths of a fold 4 cm wide were gone, and the cloth stood round him like a shell
    # the folds a little deeper than they fell: a cell of 9 mm rounds them off, and from three steps away a tunic lives by the shadow in its folds. More outwards than inwards, where the skin is; not at the rims, the seams and the belt, nor on the skirt, whose narrow pleats would cut into each other
    broad_ = smooth(4., 4.); away_ = lambda c, r_: sstep(1, r_, c); ro_, co_ = np.arange(n), np.arange(m); q_ = (np.where(ro_ > int(d['rb']), 0, 1) * away_(ro_, 9) * away_(n - 1 - ro_, 5) * sstep(3, 10, np.abs(ro_ - int(d['rb']))))[None] * (sstep(5, 24, co_) * sstep(5, 24, m - 1 - co_))[:, None]
    for i_ in (0, 1):
        N_ = unit(gaussian_filter(np.cross(np.gradient(low[i_], axis=0), np.gradient(low[i_], axis=1)), (3, 3, 0))); N_ *= np.sign(((low[i_] - [0, 0, float(d['cz'])]) * [1, 0, 1] * N_).sum()); a_ = ((low[i_] - broad_[i_]) * N_).sum(-1); a_ = np.clip(np.where(a_ > 0, FOLD * a_, FOLD * .5 * a_), -.004, .012) * q_; low[i_][:] += N_ * a_[..., None]; fine[i_][:] += N_ * a_[..., None]; print('folds deeper by up to', round(float(a_.max() * 1e3), 1), 'mm, mean', round(float(np.abs(a_).mean() * 1e3), 2))
    # the rim of the neck lies on the skin, neither under it, which made it look torn at the two ends of the slit, nor off it; and what hangs over the belt lies outside the belt
    cell_ = Ly / (n - 1); deep_ = np.arange(n) * cell_; half_ = float(d['slit']) / 2; rim_ = sstep(.055, 0, deep_)[None] * sstep(half_ + .045, half_ + .005, sl)[:, None]; reach_ = (sstep(.16, .10, deep_)[None] * sstep(half_ + .16, half_ + .10, sl)[:, None])
    belt_ = (lambda n_: (belt(k, B, float(d['hip']), float(d['cz']), h=.034, pad=.026), k.p.__delitem__(slice(n_, None)))[0])(len(k.p)); rows_ = np.arange(n)[None] < int(d['rb']) - 3
    for i_ in (0, 1):
        for _ in range(4):
            P_ = low[i_]; dd, ii = A.tree.query(P_.reshape(-1, 3), k=4); w_ = 1 / (dd + .003) ** 2; w_ /= w_.sum(1, keepdims=True); N_ = unit((A.n[ii] * w_[..., None]).sum(1)); gap_ = (((P_.reshape(-1, 3)[:, None] - A.v[ii]) * N_[:, None]).sum(2) * w_).sum(1).reshape(m, n); mv = np.where(gap_ < .0045, (.0045 - gap_) * reach_, -np.clip(gap_ - .0055, 0, .03) * rim_) * (dd[:, 0].reshape(m, n) < .06); mv = gaussian_filter(mv, (1.2, 1.2), mode='nearest'); D_ = N_.reshape(m, n, 3) * mv[..., None]; low[i_][:] += D_; fine[i_][:] += D_
        P_ = low[i_]; x_, z_ = P_[..., 0], P_[..., 2] - float(d['cz']); r_ = np.hypot(x_, z_); v_ = P_[..., 1] - float(d['hip']); q_ = belt_(np.stack([np.arctan2(x_, z_) * k.belt_rm, np.clip(v_, -.017, .017)], -1)); R_ = np.hypot(q_[..., 0], q_[..., 2] - float(d['cz'])); turn_ = np.argmin(np.where(np.arange(n)[None] < int(d['rb']), P_[..., 1], 9), 1)[:, None]; outer = np.arange(n)[None] <= turn_; f_ = sstep(.034, .022, np.abs(v_)); push = np.where(outer, np.clip(R_ + .0135 - r_, 0, .065), np.minimum(R_ + .0065 - r_, 0) * rows_) * f_; up_ = gaussian_filter(push, (1.2, .7), mode='nearest') # the pouch hangs down over the belt and comes back up under it: the outer layer stays outside the inner one
        D_ = np.stack([x_ / r_, 0 * x_, z_ / r_], -1) * up_[..., None]; low[i_][:] += D_; fine[i_][:] += D_; print('neck: off the skin at most', round(float((gap_ * (rim_ > .5)).max() * 1e3), 1), 'mm, in it', round(float(-(gap_ * (reach_ > .5)).min() * 1e3), 1), 'mm; over the belt moved', round(float(up_.max() * 1e3), 1), 'mm')
    e_ = (low[0][shut, 0] + low[1][shut, 0]) / 2; low[0][shut, 0] = low[1][shut, 0] = e_
    for q_, e_ in (('l', -1), ('r', 0)) if low[0][-1, 0, 0] > 0 else (('l', 0), ('r', -1)): # the skin well inside the sleeve is not drawn: cloth is held half by the chest, and a raised arm came through it
        M_ = d['pose']; at_ = lambda b_: (M_[B.ix[b_]] @ np.r_[B.j(b_), 1])[:3]; o_, x_ = at_(f'upperarm_{q_}'), at_(f'lowerarm_{q_}'); rim_ = np.concatenate([low[0][e_, :ra], low[1][e_, :ra]]); to_ = float(np.percentile((rim_ - o_) @ unit(x_ - o_), 3)); print('sleeve', q_, 'ends', round(to_, 3)); k.cover.append(['sleeve', q_, .012, to_ - .014])
    # bone weights belong to the cloth, not to the nearest skin: spread along the weave, over the shoulder and round the seams, so that nothing tears between arm and chest. Below the arm hole the cloth is the chest's
    ring = np.concatenate([low[0], low[1][::-1]]); WR = tunic_weights(A, ring.reshape(-1, 3)).reshape(2 * m, n, -1); dn = np.arange(n) / (ra or 1); keep = (1 - sstep(.45, 1.15, dn))[None] * sstep(.10, .24, np.r_[sl, sl[::-1]])[:, None]; ch = B.ix['spine_04' if 'spine_04' in B.ix else 'spine_03']
    for b in ('upperarm_l', 'upperarm_r', 'clavicle_l', 'clavicle_r'): cut = WR[..., B.ix[b]] * (1 - keep if b[0] == 'u' else (1 - sstep(1.6, .6, dn))[None]); WR[..., B.ix[b]] -= cut; WR[..., ch] += cut
    WR = np.concatenate([WR[::-1, ::-1], WR], 1); WR = gaussian_filter1d(gaussian_filter1d(WR, 5., axis=0, mode='wrap'), 5., axis=1, mode='nearest')[:, n:]; WG = (WR[:m].copy(), WR[m:][::-1].copy())
    for sl_ in ((shut, 0), (0, side), (-1, side)): e = (WG[0][sl_] + WG[1][sl_]) / 2; WG[0][sl_] = WG[1][sl_] = e # one and the same at the seams
    near_ = lambda P_: tunic_weights(A, P_.reshape(-1, 3)).reshape(m, n, -1); hf = float(d['slit']) / 2; k_ = (sstep(.075, .015, np.arange(n) * Ly / (n - 1))[None] * sstep(hf + .07, hf + .01, sl)[:, None])[..., None]; WG = tuple(w_ * (1 - k_) + near_(low[i_]) * k_ for i_, w_ in enumerate(WG)) # the rim of the neck goes with the skin it lies on
    for sl_ in ((shut, 0),): e = (WG[0][sl_] + WG[1][sl_]) / 2; WG[0][sl_] = WG[1][sl_] = e
    s_ = sstep(-2, 3, np.arange(n) - int(d['rb']))[None, :, None]; pv = np.eye(WG[0].shape[-1])[B.ix['pelvis']]; WG = tuple(w_ * (1 - s_) + pv * s_ for w_ in WG) # below the girdle all of it hangs from the hips; the game does the rest (SWAY.skirt in hero_body.js)
    # what hangs over the belt goes with the waist, and not with the thighs or the chest: they drew it through the belt at every step. A tenth goes to the spine, because the game takes what the hips hold alone for the skirt
    waist = .90 * np.eye(WG[0].shape[-1])[B.ix['pelvis']] + .10 * np.eye(WG[0].shape[-1])[B.ix['spine_01']]; WG = list(WG)
    for i_ in (0, 1): f_ = (sstep(.115, .035, low[i_][..., 1] - float(d['hip'])) * (np.arange(n) < int(d['rb']) - 1))[..., None]; w_ = WG[i_].copy(); th_ = w_[..., B.ix['thigh_l']] * (np.arange(n) < int(d['rb'])), w_[..., B.ix['thigh_r']] * (np.arange(n) < int(d['rb'])); w_[..., B.ix['thigh_l']] -= th_[0]; w_[..., B.ix['thigh_r']] -= th_[1]; w_[..., B.ix['pelvis']] += th_[0] + th_[1]; WG[i_] = w_ * (1 - f_) + waist * f_
    from scipy.interpolate import RegularGridInterpolator as RG
    for i, nm in enumerate(('front', 'back')):
        P = low[i][:, ::-1]; T = Table(P, (0, Lx), (0, Ly)); T.sgn = 1; g_ = np.stack(np.meshgrid(np.linspace(.15, .85, 15) * Lx, np.linspace(.08, .92, 25) * Ly, indexing='ij'), -1).reshape(-1, 2); T.sgn = 1 if np.sum(normal(T, g_) * unit((T(g_) - [0, 0, float(d['cz'])]) * [1, 0, 1])) > 0 else -1; print('tunic', nm, 'outside', T.sgn); gu = np.gradient(P, axis=0); gv = np.gradient(P, axis=1); N = unit(np.cross(gu, gv)) * T.sgn; res = np.clip(((fine[i][:, ::-1] - P) * N).sum(-1), -.004, .004); e = 1e-4
        k.sheet(node, T, [(e, e), (Lx - e, e), (Lx - e, Ly - e), (e, Ly - e)], h=.0088, th=.0010, back=None, kind='linen', opt=dict(part='tunic', col=col, Lx=Lx, Ly=Ly, clavi=clavi, res=res, slit=float(d['slit']), hole=Ly * ra / (n - 1), pin=lambda q, Lx=Lx, Ly=Ly, sw=float(d['slit']) / 2, hl=Ly * ra / (n - 1): 1 - np.maximum(sstep(.012, .001, Ly - q[:, 1]) * sstep(sw - .01, sw, np.abs(q[:, 0] - Lx / 2)), sstep(.012, .001, np.minimum(q[:, 0], Lx - q[:, 0])) * sstep(hl - .01, hl, Ly - q[:, 1])), wf=RG((np.linspace(0, Lx, m), np.linspace(0, Ly, n)), WG[i][:, ::-1], bounds_error=False, fill_value=None)), dens=.55) # one layer, drawn from both sides: a second one inside would come through in the sharp folds
        # the hems are rolled and sewn, so every open edge is a soft cord of cloth and not the cut of a knife
        wq = RG((np.linspace(0, Lx, m), np.linspace(0, Ly, n)), WG[i][:, ::-1], bounds_error=False, fill_value=None); hl_ = Ly * ra / (n - 1); half = float(d['slit']) / 2
        for q0, q1 in (((0, e), (Lx, e)), ((e, Ly - hl_), (e, Ly)), ((Lx - e, Ly - hl_), (Lx - e, Ly)), ((Lx / 2 - half - .014, Ly - e), (Lx / 2 + half + .014, Ly - e))):
            neck = q0[1] > Ly / 2 and q1[1] > Ly / 2 and q0[0] != q1[0] # the hem of the neck is turned twice: a thick cord that runs on past the ends of the slit and closes them
            Ln = float(np.hypot(q1[0] - q0[0], q1[1] - q0[1])); g = np.linspace(q0, q1, max(8, int(Ln / .008))); C = T(g); C = np.stack([gaussian_filter1d(C[:, a_], .8, mode='nearest') for a_ in range(3)], 1); k.tube(node, C, .0027 if neck else .0023, nv=8 if neck else 6, h=.0095, kind='linen', cap=True, dens=.35, opt=dict(part='hem', col=col, path=C, w=np.clip(wq(np.clip(g, 0, [Lx, Ly])), 0, None)), disp=False)
    return d
def unpose(k, up): # from the pose it was draped in to the rest pose of the bones, with the very weights the game will use
    M = getattr(k, 'pose', None)
    if M is None: return
    for p in k.p:
        if p.W is None: continue
        if p.W.shape[1] > len(M): p.W = np.stack([p.W[:, up == i].sum(1) for i in range(len(M))], 1)
        o = np.argsort(-p.W, 1)[:, :4]; w = np.take_along_axis(p.W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255); w[:, 0] += 255 - w.sum(1); X = np.einsum('ij,ijkl->ikl', w / 255, M[o]); R = np.linalg.inv(X[:, :3, :3]); p.P = np.einsum('ikl,il->ik', R, p.P - X[:, :3, 3]); p.N = unit(np.einsum('ilk,il->ik', X[:, :3, :3], p.N))

def galerus(k, B, node='galerus', design='sea'):
    """Bronze shoulder guard on the left upper arm: about 33 cm high and wide, standing 12 to 13 cm above the shoulder."""
    a, b = B.j('upperarm_l'), B.j('lowerarm_l'); t = unit(a - b); o = unit(np.array([1., .25, .10]) - t * (np.array([1., .25, .10]) @ t)); w = np.cross(t, o); r0 = .078; U = .112
    def f(q): v = q[..., 1]; an = q[..., 0] / U; fl = sstep(-.02, .175, v); r = r0 + .010 * sstep(-.02, -.16, v) * 0 + .046 * fl ** 1.6 + .012 * np.cos(an) * sstep(-.10, .03, v); sp = 1 - .30 * fl; an = an * sp; return a + t * (v + .010)[..., None] * 1. + (o * np.cos(an)[..., None] + w * np.sin(an)[..., None]) * r[..., None] - o * .018 + o * (.02 * fl ** 2)[..., None]
    S = Surf(f); orient(S, (0, 0), a - o * .1); line = smoothpoly([(-.060, -.172), (0, -.178), (.060, -.172), (.112, -.150), (.146, -.095), (.156, -.020), (.158, .060), (.150, .118), (.105, .140), (.055, .150), (0, .153), (-.055, .150), (-.105, .140), (-.150, .118), (-.158, .060), (-.156, -.020), (-.146, -.095), (-.112, -.150)], 220); k.sheet(node, S, line, h=.0074, th=.0014, back='inner', backdens=.5, backh=2., opt=dict(part='galerus', line=line, design=design), dens=1.); k.tube(node, S(line), .0024, nv=8, h=.007, closed=True, dens=.6, opt=dict(part='bead'))
    for sg in (1, -1): # loops for the thongs that tie it to the arm guard
        for v in (-.115, -.045):
            q = np.array([[sg * .118, v]]); p, n = S(q)[0], normal(S, q)[0]; x = np.linspace(0, np.pi, 9); k.tube(node, p + n * (np.sin(x) * .008)[:, None] + t * (np.cos(x) * .008)[:, None], .0017, nv=6, h=.004, share='own_loop', opt=dict(part='bead')); k.dome(node, p + t * .0085, n, .0034, .0014); k.dome(node, p - t * .0085, n, .0034, .0014)
    for v in (-.115, -.045): # straps round the arm
        A = np.linspace(1.15, 2 * np.pi - 1.15, 40); L = .075; P = np.array([a + t * (v + .010) + (o * np.cos(x) + w * np.sin(x)) * (r0 + .004 - .010 * sstep(1.0, 1.9, min(x, 2 * np.pi - x))) - o * .018 for x in A]); g = P[:, None] + t[None, None] * np.linspace(-.007, .007, 5)[None, :, None]; Ln = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); T = Table(g, (0, Ln), (-.007, .007)); orient(T, (Ln / 2, 0), a + t * v); k.sheet(node, T, [(0, -.007), (Ln, -.007), (Ln, .007), (0, .007)], h=.007, th=.0022, back='leatherback', kind='leather', opt=dict(part='strap'))
    return S
def breastplate(k, B, node='breast'):
    """Small curved bronze plate over the upper chest on crossing straps."""
    arm = B.W[:, [i for i, n in enumerate(B.names) if n[:-2] in ('upperarm', 'lowerarm', 'hand')]].sum(1) < .2; cy = B.j('spine_03')[1] + .125; x = np.linspace(-.17, .17, 41); y = np.linspace(-.14, .14, 33); X, Y = np.meshgrid(x, y, indexing='ij'); Z = B.ray(np.stack([X, Y + cy, 0 * X], -1).reshape(-1, 3), np.tile([0, 0, 1.], (X.size, 1)), arm, .4).reshape(X.shape); Z = np.where(np.isnan(Z), np.nanmin(Z), Z); Z = np.maximum(gaussian_filter(Z, 5), Z + .002); Z = gaussian_filter(Z, 3) + .013 + .006 * np.exp(-(X / .10) ** 2); S = Table(np.stack([X, Y + cy, Z], -1), (-.17, .17), (-.14, .14)); orient(S, (0, 0), [0, cy, 0]); w, h = .128, .098
    line = K_round([(-w, -h * .82), (-w * .5, -h), (w * .5, -h), (w, -h * .82), (w * 1.02, h * .86), (w * .52, h * .98), (0, h * .80), (-w * .52, h * .98), (-w * 1.02, h * .86)], .030, 9); k.sheet(node, S, line, h=.0062, th=.0014, back='inner', backdens=.4, backh=1.8, opt=dict(part='breast', line=line)); k.tube(node, S(line), .0021, nv=7, h=.007, closed=True, dens=.6, opt=dict(part='bead'))
    from embreex import rtcore_scene; tr = B.tree; P0 = {}; 
    for sg in (1, -1): # over the shoulder, down the back, under the other arm
        nk = B.j('neck_01'); cl = B.j(f'clavicle_{"l" if sg > 0 else "r"}'); s0 = S(np.array([[sg * w * .80, h * .86]]))[0]; e0 = S(np.array([[-sg * w * .97, -h * .55]]))[0]; way = np.array([s0, [sg * .105, nk[1] - .040, nk[2] + .055], [sg * .102, nk[1] - .022, nk[2] + .0], [sg * .085, nk[1] - .075, nk[2] - .075], [0, cy + .015, nk[2] - .13], [-sg * .10, cy - .070, nk[2] - .11], [-sg * .165, cy - .085, nk[2] + .0], e0]); from scipy.interpolate import CubicSpline; g = np.r_[0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]; t = np.linspace(0, g[-1], 90); c = CubicSpline(g, way)(t); sel = np.where(arm)[0]; from scipy.spatial import cKDTree as KT; q = KT(B.v[sel])
        for _ in range(6): d, i = q.query(c, k=5); base = B.v[sel][i].mean(1); n = unit(B.n[sel][i].mean(1)); h_ = ((c - base) * n).sum(1); f = np.ones(90); f[:6] = 0; f[-6:] = 0; f = gaussian_filter(f, 3.); c = c + n * ((.0085 - h_) * f)[:, None]; c = np.stack([gaussian_filter(c[:, j_], 1.6, mode='nearest') for j_ in range(3)], 1); c[0], c[-1] = s0, e0
        T = unit(np.gradient(c, axis=0)); n = np.stack([gaussian_filter(n[:, j_], 4, mode='nearest') for j_ in range(3)], 1); n[:5] = normal(S, np.array([[sg * w * .8, h * .8]])); n[-5:] = normal(S, np.array([[-sg * w * .9, -h * .5]])); sd = unit(np.cross(T, unit(n))); G = c[:, None] + sd[:, None] * np.linspace(-.0095, .0095, 5)[None, :, None] + unit(n)[:, None] * .0022; Ln = np.linalg.norm(np.diff(c, axis=0), axis=1).sum(); Tb = Table(G, (0, Ln), (-.0095, .0095)); orient(Tb, (Ln * .45, 0), c[40] - n[40]); k.sheet('soft', Tb, [(0, -.0095), (Ln, -.0095), (Ln, .0095), (0, .0095)], h=.0075, th=.0026, back='leatherback', kind='leather', opt=dict(part='strap')); buckle_at(k, 'soft', Tb, np.array([Ln * .86, 0]), .019, .0004); [k.dome(node, S(np.array([q_]))[0] + normal(S, np.array([q_]))[0] * .0032, normal(S, np.array([q_]))[0], .0052, .0026) for q_ in ((sg * w * .80, h * .83), (-sg * w * .93, -h * .55))]
    return S

def tunic_weights(B, P):
    y0 = B.j('thigh_l')[1]; Wn = B.weights(P, None, 14)
    for i, b in enumerate(B.names): # few bones, so that four are enough for each point
        to = 'upperarm' + b[-2:] if b[:-2] in ('lowerarm', 'hand') or (b[-2:] in ('_l', '_r') and '_0' in b) else 'spine_04' if b.startswith(('neck', 'head', 'jaw')) else None
        if to: Wn[:, B.ix[to]] += Wn[:, i]; Wn[:, i] = 0
    W = np.zeros_like(Wn); kx = sstep(-.12, .12, P[:, 0]); dn = sstep(y0 + .06, y0 - .20, P[:, 1]) * .92; W[:, B.ix['pelvis']] = 1 - dn; W[:, B.ix['thigh_l']] = dn * kx; W[:, B.ix['thigh_r']] = dn * (1 - kx); t = sstep(B.j('spine_01')[1] + .07, B.j('spine_01')[1] - .05, P[:, 1])[:, None]; return Wn * (1 - t) + W * t
def soften(k, B, node='soft'):
    """Skin weights: near the skin from the body; cloth that hangs follows the hips and, lower down, both thighs."""
    for p in k.p:
        if p.node != node: continue
        P = p.P; pt = (p.opt if hasattr(p, 'opt') else {}).get('part'); pt = p.like.opt.get('part') if hasattr(p, 'like') else pt
        if pt in ('wrap', 'end', 'crotch'):
            y0 = B.j('thigh_l')[1]; W = np.zeros((len(P), len(B.names))); kx = sstep(-.10, .10, P[:, 0]); dn = sstep(y0 + .06, y0 - .16, P[:, 1]) * dict(wrap=.70, end=.50, crotch=.35)[pt]; W[:, B.ix['pelvis']] = 1 - dn; W[:, B.ix['thigh_l']] = dn * kx; W[:, B.ix['thigh_r']] = dn * (1 - kx); p.W = W; continue
        if pt == 'hem':
            from scipy.spatial import cKDTree as KD; o_ = p.opt if hasattr(p, 'opt') and 'path' in p.opt else p.like.opt; W = o_['w'][KD(o_['path']).query(P)[1]].copy(); o = np.argsort(-W, 1); np.put_along_axis(W, o[:, 4:], 0, 1); p.W = W / W.sum(1, keepdims=True); continue
        if pt == 'tunic':
            wf = (p.opt if hasattr(p, 'opt') and 'wf' in p.opt else p.like.opt)['wf']; W = np.clip(wf(np.clip(p.q, [wf.grid[0][0], wf.grid[1][0]], [wf.grid[0][-1], wf.grid[1][-1]])), 0, None); o = np.argsort(-W, 1); np.put_along_axis(W, o[:, 4:], 0, 1); p.W = W / W.sum(1, keepdims=True); continue
        q = P.mean(0)[None].repeat(len(P), 0) if np.ptp(P, 0).max() < .035 else P; ex = ('pelvis', 'spine_01', 'spine_02') if pt == 'belt' or (hasattr(p, 'opt') and np.abs(P[:, 1].mean() - B.j('spine_01')[1]) < .07 and np.abs(P[:, 0]).max() < .23) else None; p.W = B.weights(q, ex, 6, all=ex is None)
        if (p.opt if not hasattr(p, 'like') else p.like.opt).get('arm') or pt in ('knot', 'eyelet') or (pt == 'thong' and np.abs(P[:, 0]).min() > .15): # the sleeve goes with the arm alone, or its upper edge is torn between arm and chest when he lifts it
            nm = B.names2 if p.W.shape[1] == len(B.names2) else B.names; W = p.W * np.array([('arm' in n or 'hand' in n or '_0' in n and 'spine' not in n and 'neck' not in n) for n in nm]); t_ = W.sum(1, keepdims=True); one = np.zeros(len(nm)); one[nm.index('upperarm_' + ('l' if P[:, 0].mean() > 0 else 'r'))] = 1; W = W + (1 - np.clip(t_ / .5, 0, 1)) * one * .5; W = .72 * W / W.sum(1, keepdims=True) + .28 * p.W; np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1); p.W = W / W.sum(1, keepdims=True)
        if pt == 'pad': # the bronze is held by the plain shin bone, so the padding beneath it must not turn with the skin, or it comes through the plate; only its lower edge does
            d = B.j('calf_l')[1] - P[:, 1]; f = (sstep(-.02, .05, d) * sstep(.388, .350, d))[:, None]; W = p.W * (1 - f) + B.wide(B.weights(q, None, 6)) * f; np.put_along_axis(W, np.argsort(-W, 1)[:, 4:], 0, 1); p.W = W / W.sum(1, keepdims=True)

# ---- painters
def mix(x, A, Bb, mask): # two materials on one plate; mask 1 gives A
    h = np.where(mask > .5, A['h'], Bb['h'])
    def finish(x):
        r0 = x.r; o = []
        for R in (A, Bb): x.r = dict(R, h=h); (R.get('finish') or (lambda x: None))(x); o.append(x.r)
        m = np.clip(mask, 0, 1); x.r = r0; x.r.update(c=lerp(o[1]['c'], o[0]['c'], m[..., None]), r=lerp(o[1]['r'], o[0]['r'], m), m=lerp(o[1]['m'], o[0]['m'], m))
    return dict(h=h, c=A['c'], r=A['r'], m=A['m'], finish=finish)
def turns(x, o, s): # bands of old linen, a good 3 cm wide, wound up the arm so that each turn covers the edge of the last: flat cloth with one raised edge, not a row of stuffed ribs. Every band is drawn a little differently and lies in slanting creases
    circ = 2 * np.pi * o['rm']; a = x.u / o['rm']; t = -x.v / .0315 + x.u / circ + .16 * noise(np.stack([-x.v * 21, 0 * x.u], -1), s + 1) + .085 * noise(np.stack([-x.v * 30, a * .9], -1), s + 2) + .018 * fbm(x.P, 60, 3, s); n = np.floor(t); f = t - n; R = lambda k: noise(np.stack([n * 1.7 + .3, 0 * n], -1), s + k)
    lip = sstep(0., .045, f); h = .0030 * lip * (1 - .74 * f ** .8) * (1 + .25 * R(3)) + .00055 * np.exp(-((f - .085) / .035) ** 2) * (1 + .6 * noise(np.stack([a * 9, n], -1), s + 4)) # the folded edge, thicker than the rest
    sl = .35 + .5 * R(5); q = np.stack([x.u * .30 + x.v * sl * .3, x.v - x.u * sl * .35], -1); cr = fbm(q, 170, 3, s + 6); ridge = 1 - np.abs(noise(q * 95, s + 7)) * 2.4; on = sstep(-.2, .5, noise(np.stack([a * 1.6, n * 1.3], -1), s + 8)); h = h + (.0010 * cr + .0021 * np.clip(ridge, 0, 1) * on) * sstep(0., .12, f) + .0011 * fbm(x.P, 38, 2, s + 9)
    x.band = (f, R(11), np.clip(ridge, 0, 1) * on); return h, f, sstep(.0, .2, f)
def quilt(x, s):
    o = x.opt; p = o['pitch']; arm = o['part'] == 'manica'; circ = 2 * np.pi * o['rm']; wob = fbm(x.P, 26, 3, s) * (.16 if arm else .10); t = -x.v / p + x.u / circ + wob; n = np.floor(t); f = t - n; amp = (.0037 if arm else .0052) * (1 + .30 * noise(np.stack([n * 1.7, x.u * 14], -1), s)); prof = np.sqrt(np.clip(1 - (2 * f ** .82 - 1) ** 2, 0, 1)); h = amp * prof
    if arm: h, f, prof = turns(x, o, s); p = .0315
    if o.get('cross'): t2 = -x.v / p - x.u / circ * 5 + .5; f2 = t2 - np.floor(t2); h = np.minimum(h, .0052 * np.sqrt(np.clip(1 - (2 * f2 - 1) ** 2, 0, 1)) + .0012)
    if 'elbow' in o: # in the crook the linen is pushed together into a few soft folds (narrow sharp ones read as zigzags in his own view) that run out like a fan to both sides; over the point of the elbow it is drawn smooth
        Le, a0 = o['elbow']; y = -x.v - Le; c = np.cos(x.u / o['rm'] - a0); near = np.exp(-(y / .036) ** 2); fan = near * np.clip(c + .25, 0, 1) ** .8; g = y / (.0165 * (.45 + .55 * np.clip(c, 0, 1))) + .5 * fbm(x.P, 34, 2, s + 21); fold = .5 - .5 * np.cos(2 * np.pi * g); h = lerp(h, .0030 * fold - .0004, np.clip(fan * 1.25, 0, 1)); h = h * (1 - .55 * near * np.clip(-c, 0, 1))
        for sg in (1, -1): e_ = (x.u / o['rm'] - a0) % (2 * np.pi) - np.pi; h = h * (1 - .85 * np.exp(-((y - .0015 - sg * .0565 * e_ / 1.05) / .0075) ** 4) * (np.abs(e_) < 1.1))
        pull = np.exp(-((y - .03 * np.sign(y)) / .055) ** 2) * np.clip(1 - np.abs(c), 0, 1); h = h + pull * .0011 * np.sin((y + .022 * c * np.sign(y)) * 2 * np.pi / .019 + 2 * fbm(x.P, 30, 2, s + 22)) # slanting pulls beside it
    wr = fbm(np.stack([x.u * 1., x.v * .25], -1), 150, 3, s + 3); h = h + .00055 * wr * prof + .0010 * fbm(x.P, 70, 2, s + 8) * prof
    for q in o.get('straps', ()): h = h * (1 - .72 * np.exp(-((-x.v - q) / .0085) ** 2)) + .0012 * np.exp(-((np.abs(-x.v - q) - .013) / .005) ** 2) # drawn in by the straps
    for q, tl, ph in o.get('ties', ()): d = -x.v - q - tl * bow(x.u / o['rm'] - ph, tl); k_ = np.exp(-(d / .0062) ** 4); pk = noise(np.stack([x.u * 210, d * 20], -1), s + 19); h = h * (1 - .95 * k_) - .0014 * k_ + (.0013 * np.exp(-((np.abs(d) - .0115) / .0050) ** 2) + .0011 * pk * np.exp(-((np.abs(d) - .010) / .0080) ** 2)) * (1 - k_) # and by the thongs, with small puckers beside them
    f3 = (x.u / .0034 % 1 - .5) * .0034; st = np.clip(1 - (f3 / .0012) ** 2, 0, 1) * np.clip(1 - np.abs(f - .13) * p / .0007, 0, 1); h = h + st * (.00012 if arm else .00035)
    if arm: h = h * (.12 + .88 * sstep(.0012, .0085, x.d)) # towards its bound edge the quilting is sewn flat
    if arm:
        out = K.cloth(x, h, K.srgb('#bfa983'), s, dirt=.75, sweat=.8, p=.0015, amp=2.6e-4, soft=True); fin = out['finish']; f, tone, rid = x.band
        def finish(x): fin(x); g = .42 * np.exp(-np.minimum(f, 1 - f) / .035) * (f > .5) + .22 * sstep(.10, .0, f); n1 = fbm(x.P, 13, 4, s + 40); pale = .10 * rid + .10 * np.exp(-((f - .08) / .04) ** 2); x.r['c'] = x.r['c'] * ((1 + .13 * tone + .14 * n1 + pale) * (1 - g))[..., None] * lerp(np.array([1., 1., 1.]), np.array([.80, .70, .58]), np.clip(.35 * sstep(.1, .6, n1) + .5 * g, 0, 1)[..., None]); x.r['r'] = np.clip(x.r['r'] - .05 * sstep(.1, .5, n1), .78, 1)
        out['finish'] = finish; return out
    return K.cloth(x, h, K.srgb('#cdbb95') if arm else K.srgb('#c2ae88'), s, dirt=.55, sweat=.7, p=.0015, amp=2.2e-4, soft=arm)
def paint_body(x, c):
    o = x.opt; pt = o.get('part'); s = zlib(x.key); h = np.zeros(x.shape); kd = x.kind
    if pt == 'fascia': f = x.u / .0125 + .25 * noise(np.stack([x.u * 30, x.v * 40], -1), s); h = .0017 * np.abs(np.sin(np.pi * f)) ** .7 * (.5 + .5 * noise(np.stack([np.floor(f) * 1.7, 0 * f], -1), s)) + .0016 * fbm(x.P, 60, 3, s); return K.cloth(x, h, K.srgb('#a8946e'), s, dirt=.7, sweat=.8, p=.0015, amp=2.2e-4)
    if kd == 'quilt': return quilt(x, s)
    if kd == 'padback': return K.cloth(x, h, K.srgb('#9c8a68'), s, dirt=.8)
    if kd == 'wrap':
        p = o['pitch']; circ = 2 * np.pi * o['rm']; t = -x.v / p + x.u / circ + .10 * fbm(x.P, 20, 2, s); f = t - np.floor(t); h = .0016 * np.clip(f / .06, 0, 1) * (1 - .55 * f) + .0007 * fbm(np.stack([x.u * .2, x.v], -1), 130, 3, s) + .0004 * np.clip(1 - np.abs(f - .10) * p / .0012, 0, 1); return K.cloth(x, h, K.srgb('#b49d78'), s, dirt=.75, p=.0017, amp=2.4e-4)
    if kd == 'linen':
        e = np.minimum(np.minimum(x.u, o.get('Lx', 9) - x.u), np.minimum(x.v, o.get('Ly', 9) - x.v)) if 'Lx' in o else x.u * 0 + 1
        if 'hole' in o: e = np.minimum(np.minimum(x.v, np.where(np.abs(x.u - o['Lx'] / 2) < o['slit'] / 2, o['Ly'] - x.v, 1)), np.where(o['Ly'] - x.v < o['hole'], np.minimum(x.u, o['Lx'] - x.u), 1)) # hems only where the cloth is open
        tu = pt == 'tunic'; h = (.0011 * K.sstep(.0175, .0155, e) if tu else .0009 * K.sstep(.0135, .0120, e)) + 2.0e-4 * np.clip(1 - np.abs(e - (.0142 if tu else .0105)) / .0007, 0, 1) * (np.sin(x.u / .0016 * np.pi) * np.sin(x.v / .0016 * np.pi) > -.2) + 5e-4 * fbm(x.P, 60, 3, s); cl = K.srgb(o['col'])
        if o.get('clavi'): st = np.max([K.sstep(.0155, .0145, np.abs(np.abs(x.u - o['Lx'] / 2) - .105))], 0)[..., None]; cl = cl * (1 - st) + K.srgb(o['clavi']) * st
        hc = h
        if 'res' in o: r_ = o['res']; h = h + map_coordinates(r_, [np.clip(x.u / o['Lx'], 0, 1) * (r_.shape[0] - 1), np.clip(x.v / o['Ly'], 0, 1) * (r_.shape[1] - 1)], order=3, mode='nearest') + 6e-4 * fbm(np.stack([x.u, x.v * .35], -1), 55, 3, s + 31) # creases finer than the mesh, and those that were pressed in before
        out = K.cloth(x, h, cl, s, dirt=.26, sweat=.35, p=.0013, amp=1.8e-4, soft=pt != 'tunic', deep=pt == 'tunic'); out['hc'] = out['h'] - (h - hc); return out
    if kd == 'leatherback': return K.leather(x, h, K.srgb('#6b4526'), s, wear=.2)
    if kd == 'leather':
        if pt == 'strap': d = np.minimum(np.abs(x.v - x.q[0, :, 1].min() - .002), 1); w = np.ptp(x.v) / 2 - .002; e = w - np.abs(x.v); h = .0005 * K.sstep(0, .0016, e); return K.leather(x, h, K.srgb('#5e3519'), s, wear=.7, stitch=(x.u, e - .0026) if w > .005 else None)
        if pt == 'knot': return K.leather(x, .0009 * np.sin((x.u + x.v) / o['r'] * 5), K.srgb('#5a3218'), s, wear=.6)
        if pt == 'eyelet': r = np.hypot(x.u - o['r'], x.v - o['r']); return K.leather(x, -.0012 * (r < .0013), K.srgb('#4a2a15'), s)
        return K.leather(x, h, K.srgb('#4e2c17'), s)
    if kd == 'belt':
        n = 9; w = .070 * 1.06; i = np.round(x.u / w); X = x.u - i * w; Y = x.v; H = o['h']; pw, ph = .0335, H / 2 - .0085; dx, dy = pw - np.abs(X), ph - np.abs(Y); d = np.minimum(dx, dy); on = (d > 0) & (np.abs(i) <= (n - 1) / 2); F = np.zeros(x.shape); F = np.maximum(F, K.cord(d - .0030, .0011)); F = np.maximum(F, K.bead(np.where(dx < dy, Y, X), d - .0062, .0042, .0013))
        for j in range(-4, 5):
            c_ = (j * w, 0.); F = K.stamp(x, F, K.rosette(8) if j % 2 else K.picture('gorgon'), c_, (.046, .046) if j % 2 else (.054, .056), 0 if j % 2 else 0, .0024 if j % 2 else .0052)
            for sy in (-1, 1): 
                for sx in (-1, 1): F = K.stamp(x, F, K.leaf(), (j * w + sx * .013, sy * .0345), (.022, .011), sy * sx * .5 + (np.pi if sx < 0 else 0), .0014)
        e = H / 2 - np.abs(Y); le = K.leather(x, .0005 * K.sstep(0, .002, e), K.srgb('#4a2813'), s, stitch=(x.u, e - .0040)); me = K.metal(x, .0012 + F, seed=s, hammer=.7, rough=.20, dents=8, tarnish=.30, dust=.3); return mix(x, me, le, on.astype(float))
    if kd == 'inner': return K.metal(x, h, seed=s, hammer=2., rough=.36, dents=2, scratch=8, tarnish=.75, dust=.4, inner=True)
    if pt in ('greave', 'galerus', 'breast'):
        sd, d, L = K.along(x, o['line']); d = np.abs(d); h = np.maximum(h, K.cord(d - .0068, .0011)); h = np.maximum(h, K.rope(sd, d - .0105, K.fit(L, .0050), .0014)); h = np.maximum(h, K.cord(d - .0142, .0008)); F = np.zeros(x.shape)
        if pt == 'greave':
            kn = o['kn']; hi = o['high']; Y = -x.v
            if hi: # mask on the knee cap in a ring
                c_ = (0, -kn + .004); r = np.hypot(x.u, x.v - c_[1]); F = np.maximum(F, K.cord(r - .040, .0015)); F = np.maximum(F, K.bead(np.arctan2(x.u, x.v - c_[1]) * .0455, r - .0455, 2 * np.pi * .0455 / 52, .0018)); F = K.stamp(x, F, K.picture('gorgon'), c_, (.070, .072), 0, .0085)
                F = K.stamp(x, F, K.palmette(), (0, -kn + .118), (.080, .075), 0, .0024)
            img = K.picture('fig:' + o['design']); a = img.shape[1] / img.shape[0]; H = .205 if hi else .195; F = K.stamp(x, F, img, (0, -kn - (.200 if hi else .205)), (H * a, H), 0, .0065)
            for sg in (1, -1): X = x.u * sg - .064 - .008 * np.sin((Y - kn - .1) / .22 * np.pi); F = np.maximum(F, K.laurel(x.v, X, .0195, .030) * .0017 * K.sstep(kn + .075, kn + .085, Y) * K.sstep(kn + .325, kn + .31, Y))
        if pt == 'galerus':
            def L_(p, r, hh=.0024, t=None): nonlocal F; F = K.line(x, F, p, r if t is None else np.asarray(t), hh)
            # trident between two dolphins; anchor and rudder below, a crab above (after the piece with the sea signs, Naples 5639)
            L_([(0, -.135), (0, .055)], .0034); L_([(-.026, .062), (-.024, .048), (0, .040), (.024, .048), (.026, .062)][0:], .0030); [L_([(q, .045), (q, .105)], .003, t=[.0032, .0030, .0034, .0008]) for q in (-.026, 0, .026)]
            for sg in (1, -1):
                b = K.smoothpoly([(sg * .098, .070), (sg * .072, .078), (sg * .052, .058), (sg * .050, .028), (sg * .066, .004), (sg * .092, -.010)], 60, False); L_(b, 0, .0042, [.0025, .0080, .0105, .0100, .0075, .0040, .0016]); L_([(sg * .104, .067), (sg * .097, .070)], .0020); L_([(sg * .092, -.010), (sg * .106, -.004)], 0, .0024, [.0014, .0042, .0010]); L_([(sg * .092, -.010), (sg * .096, -.026)], 0, .0024, [.0014, .0042, .0010]); L_([(sg * .051, .042), (sg * .036, .030)], 0, .0024, [.0045, .0008]); L_([(sg * .062, .066), (sg * .066, .048)], 0, .0026, [.0035, .0010])
            L_([(-.075, -.125), (-.075, -.050)], .0030); L_([(-.092, -.056), (-.058, -.056)], .0026); L_(K.smoothpoly([(-.104, -.098), (-.094, -.122), (-.075, -.130), (-.056, -.122), (-.046, -.098)], 40, False), 0, .0028, [.0008, .0034, .0036, .0034, .0008]); F = np.maximum(F, K.cord(np.hypot(x.u + .075, x.v + .043) - .0055, .0017))
            L_([(.052, -.048), (.094, -.128)], .0026); L_([(.074, -.090), (.092, -.124)], 0, .0024, [.0060, .0100, .0085]); L_([(.046, -.056), (.060, -.046)], .0022)
            q = np.sqrt((x.u / .017) ** 2 + ((x.v - .124) / .0105) ** 2); F = np.maximum(F, .0036 * np.sqrt(np.clip(1 - q ** 2, 0, 1)))
            for sg in (1, -1):
                L_(K.smoothpoly([(sg * .014, .128), (sg * .026, .134), (sg * .034, .126), (sg * .028, .119)], 30, False), 0, .0024, [.0018, .0022, .0040, .0008]); [L_([(sg * .014, .120 - j * .002), (sg * (.026 + .002 * j), .112 - j * .005), (sg * (.030 - .002 * j), .104 - j * .004)], .0012, .0014) for j in range(3)]
            F *= d > .0165
        if pt == 'breast':
            F = K.stamp(x, F, K.picture('gorgon'), (0, -.006), (.086, .088), 0, .0085); r = np.hypot(x.u, x.v + .006); F = np.maximum(F, K.cord(r - .052, .0014)); 
            for sg in (1, -1): X = x.u * sg - .088; F = np.maximum(F, K.laurel(x.v, X, .0195, .030) * .0018 * K.sstep(.058, .050, np.abs(x.v + .004)))
        h = np.maximum(h, F * (d > .0155)); return K.metal(x, h, seed=s, hammer=1.1, rough=.19, dents=12 if pt == 'greave' else 9, tarnish=.27, dust=.40 if pt == 'greave' else .28)
    return K.metal(x, h, seed=s, hammer=.3, rough=.2, dents=0, scratch=14, tarnish=.25)
