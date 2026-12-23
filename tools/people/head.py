"""Heads: skin from photographs, eyes, lashes, brows, teeth and hair on cards, and the shapes a face can move into."""
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image
import body as B, cast, geo, hair as H, mhx
from body import *
HAIR = 1
# hair on cards: picture and mesh. women: a tight cap drawn back into a knot
CUTS = dict(crop=('hair_short01', 'hair_short01_dye.png'), full=('hair_short02', 'hair_short02_dye.png'), comb=('hair_culturalibre_hair_02', 'hair_culturalibre_hair_02_dye.png'), slick=('hair_short04', 'hair_short04_dye.png'), knot=('hair_rehmanpolanski_hair_bun_brown', 'hair_rehmanpolanski_hair_bun_brown_dye.png'))
CUT = dict(senator1='comb', senator2='full', knight1='full', citizen1='crop', citizen2='comb', citizen3='comb', citizen4='crop', citizen5='crop', poor1='full', poor2='slick', poor3='crop', poor4='full', sailor='crop', attendant='comb', musician='crop', referee='slick', retiarius='crop', emperor='full', praetorian='comb', boy1='full', boy2='full', lady1='knot', lady2='knot', woman1='knot', woman2='knot', woman3='knot', vestal='knot')
BROW = {'male': '001', 'female': '006'}
STRIP = 256; SHEET = 1024 # px: under each hair picture lies a strip with lashes, brows and a tuft of loose strands
def hair_picture(cut):
    """Grey value (0.5 on average) and cover."""
    im = np.asarray(mhx.image(CUTS[cut][1]).resize((SHEET, SHEET), Image.LANCZOS), np.float32) / 255; a = im[..., 3]; g = im[..., :3].mean(2); m = a > .6
    if cut == 'knot': # the band and the disc are not hair colour
        pass
    g = np.clip((g / g[m].mean()) * .5, 0, 1); from scipy.ndimage import gaussian_filter as gf; W_ = gf(m * 1., 24) + 1e-3; low = gf(g * m, 24) / W_; det = g - gf(g * m, 3) / (gf(m * 1., 3) + 1e-3); g = np.clip(.5 + (low - .5) * .7 + (g - low) * 1.5 + det * 1.5, .04, 1); strip = np.zeros((STRIP, SHEET, 2), np.float32)
    for i, n in enumerate(('eyelashes_eyelashes01', 'eyebrows_eyebrow001', 'eyebrows_eyebrow006')): q = np.asarray(mhx.image(n + '.png').resize((STRIP - 8, STRIP - 8), Image.LANCZOS), np.float32) / 255; strip[4:-4, i * STRIP + 4:(i + 1) * STRIP - 4, 0] = .08 if i == 0 else .30; strip[4:-4, i * STRIP + 4:(i + 1) * STRIP - 4, 1] = np.clip(q[..., 3] * (.95 if i == 0 else .75), 0, 1)
    sg, sa = H.strand_picture(512); t = lambda x: np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((STRIP, STRIP), Image.LANCZOS), np.float32) / 255; strip[:, 3 * STRIP:, 0] = t(sg) * .6 + .1; strip[:, 3 * STRIP:, 1] = t(sa)
    g, a = np.concatenate([g, strip[..., 0]]), np.concatenate([a, strip[..., 1]]); from scipy.ndimage import distance_transform_edt; i = distance_transform_edt(a < .1, return_distances=False, return_indices=True); return g[tuple(i)], a
FULL = SHEET + STRIP
def to_sheet(uv, slot=None): # uv of a source picture -> uv of the joined picture (v upwards)
    uv = np.clip(uv, 0, 1)
    if slot is None: return np.stack([uv[:, 0], 1 - (1 - uv[:, 1]) * SHEET / FULL], 1)
    k = (STRIP - 8) / STRIP; u = (slot + .5 + (uv[:, 0] - .5) * k) * STRIP / SHEET; v = 1 - (SHEET + (.5 + (.5 - uv[:, 1]) * k) * STRIP) / FULL; return np.stack([u, v], 1)

_br = {}
def brow(name, v, q):
    """How much brow lies over each point of the skin, 0 to 1. The strands come from the brow picture."""
    male = cast.BODY[name]['gender'] == 'male'; n = 'eyebrows_eyebrow' + BROW['male' if male else 'female']; p = mhx.Proxy(n); x = p.at(v); k = 14; g = [(i / k, j / k) for i in range(k + 1) for j in range(k + 1 - i)]; w = np.array([(1 - a - b, a, b) for a, b in g]); P = np.einsum('gk,tkj->tgj', w, x[p.f]).reshape(-1, 3); U = np.einsum('gk,tkj->tgj', w, p.uv[p.f]).reshape(-1, 2)
    e, i = cKDTree(P).query(q, k=4, distance_upper_bound=.006); ok = np.isfinite(e[:, 0]); o = np.zeros(len(q)); g = np.where(np.isfinite(e[ok]), 1 / (e[ok] + 2e-4), 0); uv = (U[np.minimum(i[ok], len(U) - 1)] * g[..., None]).sum(1) / g.sum(1, keepdims=True); im = np.asarray(mhx.image(n + '.png'), np.float32)[..., 3] / 255
    from scipy.ndimage import gaussian_filter; o[ok] = np.clip(tap(im, uv) * .75 + tap(gaussian_filter(im, 6), uv) * .30, 0, .9); return o

# ---- how a face can change: a second face, an open mouth with raised brows, closed eyes
RANGE = dict(nosehump=(-.4, .7), nosew=(-.5, .5), nosed=(-.3, .4), nosev=(-.3, .4), nosepoint=(-.6, .4), greek=(-.3, .5), mouthw=(-.4, .4), upper=(-.4, .5), lower=(-.4, .5), corners=(-.2, .4), jaw=(-.5, .5), chin=(-.5, .5), chinh=(-.4, .4), cleft=(0, .5), cheek=(-.5, .6), cheekv=(-.5, .5), inner=(-.4, .3), eyes=(-.3, .3), eyex=(-.3, .3), brow=(-.4, .4), browf=(-.2, .5), browa=(-.5, .5), headw=(-.4, .4), headv=(-.3, .3), fat=(-.3, .4), ears=(-.4, .7), wing=(-.2, .6), temple=(-.4, .4), brown=(-.3, .3))
def second(name): # another face on the same body
    b = dict(cast.BODY[name]); rng = np.random.default_rng(sum(map(ord, name)) * 7 + 3); keys = rng.choice(list(RANGE), 17, replace=False); new = cast.f(**{k: float(rng.uniform(*RANGE[k])) * 1.15 for k in keys}); form = rng.choice(['oval', 'round', 'long', 'square', 'tri']); new.update(cast.f(**{form: float(rng.uniform(.3, .6))}))
    for k in cast.f(age=.1, laugh=.1, bags=.1): new[k] = b['detail'].get(k, 0)
    new['eyes/{}-eye-height2-decr|eyes/{}-eye-height2-incr'] = .08; b['detail'] = new; return cast.shut(B.shape(prop=.62 if b['muscle'] > .8 else .5, **b))
def morphs(name, v):
    """Offsets for all points of the base mesh: n x 9 (second face, mouth, blink)."""
    b2 = second(name); hw = np.ones(len(v)); neck = joints(v)[0][IDX['neck_01'], 1]; hw[:13380] = np.clip((W[:13380, IDX['head']] - .15) / .6, 0, 1); hw[13380:] = v[13380:, 1] > neck; J = lambda q: q[14598:14742].mean(0); D = (b2 - v); D = (D - (J(b2) - J(v)) * .8) * hw[:, None]; X = 'expression/units/caucasian/'; M = np.zeros_like(v); K = np.zeros_like(v)
    for n, w, O in (('mouth-open', .75, M), ('mouth-corner-puller', .55, M), ('eyebrows-left-up', .5, M), ('eyebrows-right-up', .5, M), ('eye-left-closure', 1., K), ('eye-right-closure', 1., K)): i, d = target(X + n); O[i] += d * w * .1
    return np.concatenate([D, M, K], 1)

class Cards: # everything drawn with the hair picture
    def __init__(s): s.q = []
    def add(s, p, f, uv, n, m, hero=1., soft=1.): s.q.append((p, f, uv, n, m, np.full(len(p), hero), np.full(len(p), soft)))
    def close(s):
        if not s.q: return None
        o = np.cumsum([0] + [len(a[0]) for a in s.q]); g = lambda k: np.concatenate([a[k] for a in s.q]); return dict(p=g(0), f=np.concatenate([a[1] + b for a, b in zip(s.q, o)]), uv=g(2), n=g(3), m=g(4), grp=np.repeat(np.arange(len(s.q)), np.diff(o)))
def out_normals(p, f, c, k=.45):
    n = B.normals(p, f); w = geo.weld_ids(p); a = np.zeros((w.max() + 1, 3)); r = p - c; r /= np.linalg.norm(r, axis=1, keepdims=True); n *= np.sign((n * r).sum(1, keepdims=True) + 1e-9); np.add.at(a, w, n); n = a[w]; n /= np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True)); n = n * (1 - k) + r * k; return n / np.linalg.norm(n, axis=1, keepdims=True)
def cards(name, v, L, Mo, helm, beard, dp, old):
    """Hair, brows, lashes and beard strands of one figure."""
    s = Cards(); c = np.array([0, L['eye'][1] + .02, L['mid'][2]]); mv = lambda p: np.concatenate([p.at(v + Mo[:, k:k + 3]) - p.at(v) for k in (0, 3, 6)], 1); male = cast.BODY[name]['gender'] == 'male'
    for n, slot in (('eyelashes_eyelashes01', 0), ('eyebrows_eyebrow' + BROW['male' if male else 'female'], 1 if male else 2)):
        if helm and slot: pass
        p = mhx.Proxy(n); q = p.at(v); m = mv(p); q = q + [0, 0, .0004]; s.add(q, p.f, to_sheet(p.uv, slot), out_normals(q, p.f, c, .9), m)
    if not helm:
        cut = CUT[name]; p = mhx.Proxy(CUTS[cut][0]); q = p.at(v); s.add(q, p.f, to_sheet(p.uv), out_normals(q, p.f, c, .35), mv(p)); s.hair = len(s.q) - 1
    if beard:
        r = H.cards(v, L, 'none', dp, 0, 620, 7, beard)
        if r: q, f, uv, nn = r; near = cKDTree(v[:13380]).query(q)[1]; s.add(q, f, to_sheet(uv, 3), nn, Mo[near])
    return s.close()

# ---- skin
def lin(a): a = np.asarray(a, np.float32) / 255; return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
_pic = {}
def photo(name):
    b = cast.BODY[name]; g = b['gender']; r = 'african' if b['race'][0] > .6 else 'caucasian'; o = b['old']; age = 'old' if o > .78 else 'middleage' if o > .42 else 'young'; k = f'skin_{age}_{r}_{g}'; alt = age == 'young' and r == 'caucasian' and sum(map(ord, name)) % 2; k += ('2' if alt else '') + '_bare.jpg'
    if k not in _pic:
        im = lin(np.asarray(mhx.image(k, 'RGB'))); from scipy.ndimage import gaussian_filter; lu = im @ np.array([.3, .6, .1], np.float32); lo = gaussian_filter(lu, 9) + 1e-4; hp = np.clip(gaussian_filter(lu, .7) / lo - 1, -.5, .5); gy, gx = np.gradient(hp); _pic[k] = im, gx, gy
    return _pic[k]
def tap(im, uv):
    h, w = im.shape[:2]; x = np.clip(uv[:, 0] * w - .5, 0, w - 1.001); y = np.clip((1 - uv[:, 1]) * h - .5, 0, h - 1.001); i, j = y.astype(int), x.astype(int); a, b = (y - i), (x - j)
    if im.ndim == 3: a, b = a[:, None], b[:, None]
    return im[i, j] * (1 - a) * (1 - b) + im[i, j + 1] * (1 - a) * b + im[i + 1, j] * a * (1 - b) + im[i + 1, j + 1] * a * b
def tangents(p, f, uv): # direction of growing u and v on the surface
    e1, e2 = p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]; a, b = uv[f[:, 1]] - uv[f[:, 0]], uv[f[:, 2]] - uv[f[:, 0]]; d = a[:, 0] * b[:, 1] - b[:, 0] * a[:, 1]; d = np.where(np.abs(d) < 1e-12, 1e-12, d)[:, None]; T = (e1 * b[:, [1]] - e2 * a[:, [1]]) / d; Bt = (e2 * a[:, [0]] - e1 * b[:, [0]]) / d; o = []
    for q in (T, Bt): z = np.zeros_like(p); [np.add.at(z, f[:, k], q) for k in range(3)]; o.append(z / np.maximum(1e-9, np.linalg.norm(z, axis=1, keepdims=True)))
    return o
