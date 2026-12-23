"""Strips of clips from two sides without a browser: python -I tools/hero/react_sheet.py out.jpg murmillo/hitHead[:from:to:count] ...
The ground marks (every 25 cm) stand still in the world, so a foot that slides shows. Red poly: shield, dark line: weapon. all: every clip whose name holds the word."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); A_ = sys.argv[1:]; sys.argv = sys.argv[:1]
from moves import *; import moves_react as MR; from sheet import *
import check
BL = dict(murmillo=(.55, 0), secutor=(.55, 0), provocator=(.5, 0), thraex=(.5, 0), hoplomachus=(1.2, .75), retiarius=(1.45, .55), referee=(1.15, .35))
def strip(m, fr, w=128, h=168, k=78, views=(np.pi / 2 * 1.0 - .15, -.25)):
    J = m.J; p = getattr(m, 'path', np.zeros((m.F, 2))); kd = m.name.split('/')[0]; im = Image.new('RGB', (w * len(fr), h * len(views)), (205, 195, 175)); d = ImageDraw.Draw(im); hw, hh = SHIELD.get(kd, (.3, .4)); L = BL.get(kd, (1., .3)); wide = max(1, np.ptp(J[:, 0, 2] + p[:, 1]))
    for r, v in enumerate(views):
        for c, f in enumerate(fr):
            f = int(f); o = np.array([-p[f, 0], 0, -p[f, 1]]); cy = h * (r + 1) - 14; cx = w * (c + .5); mid = np.array([J[f, 0, 0], 0, J[f, 0, 2]]); cs, sn = np.cos(v), np.sin(v)
            for q in np.arange(-3, 3.01, .25):
                for a, b in ((q, None), (None, q)):
                    P = np.array([a if a is not None else 0, 0, b if b is not None else 0.]) + o - mid; x = cx + (cs * P[0] - sn * P[2]) * k
                    if abs((cs if a is not None else sn)) > .6 and w * c < x < w * (c + 1): d.line((x, cy, x, cy + 6), fill=(90, 80, 60))
            ex = []
            if 'trident' in m.meta: g = m.c[f] - mid; dd = m.S[f, :, 2]; ex.append(('line', [g - dd * L[1], g + dd * L[0]], (50, 50, 60), .025))
            elif m.S is not None: C, S = m.c[f] - mid, m.S[f]; ex.append(('poly', [C + S @ [sx * hw, sy * hh, -(.12 if hh > .4 else .04) * abs(sx)] for sx, sy in ((-1, -1), (0, -1), (1, -1), (1, 1), (0, 1), (-1, 1))], (150, 40, 40)))
            if m.W is not None: g = m.grip[f] - mid; dd = m.W[f, :, 2]; ex.append(('line', [g - dd * L[1], g + dd * L[0]], (50, 50, 60), .025))
            d.line((w * c, cy, w * (c + 1), cy), fill=(150, 135, 110)); draw(d, J[f] - mid, m.R[f], v, cx, cy, k, ex); d.text((w * c + 3, h * r + 2), (m.name + f' {f / FPS:.2f}') if not c else f'{f / FPS:.2f}', fill=(0, 0, 0))
    return im
def all_of(kind): return (MR.extra(kind) if kind in TYPES else MR.shared())
if __name__ == '__main__':
    cache = {}; I = []; done = []
    for a in A_[1:]:
        n, *q = a.split(':'); kd = n.split('/')[0]; C = cache.setdefault(kd, all_of(kd)); hit = [m for m in C if m.name == n] or [m for m in C if n in m.name]
        for m in hit: x, y, c = (float(q[0]), float(q[1]), int(q[2])) if q else (0, m.t[-1], 12); I.append(strip(m, np.linspace(x * FPS, min(y * FPS, m.F - 1), c).round())); done.append(m)
    o = Image.new('RGB', (max(i.width for i in I), sum(i.height for i in I)), (205, 195, 175)); y = 0
    for i in I: o.paste(i, (0, y)); y += i.height
    o.save(A_[0], quality=88)
    for m in done:  # how far a standing foot moves in the world, and what check.py says
        p = getattr(m, 'path', None); r = check.check(m, SHIELD) if (m.W is not None or m.S is not None) and 'trident' not in m.meta else {}
        if p is not None and m.meta.get('step') is None:
            s = 0; b = m.J[:, B('ball_l', 'ball_r')][..., [0, 2]] + p[:, None]
            for i in range(2):
                for x, y in spans(m.on[:, i]): s = max(s, np.linalg.norm(b[x:y, i] - b[x, i], axis=1).max())
            r['slide'] = s * 100
        J = m.J; bad = {k_: round(float(v), 1) for k_, v in r.items() if v > (70 if k_ == 'jerk' else check.LIMIT[k_])}; low = J[..., 1].min(); print(m.name, m.F, f'{m.t[-1]:.2f}s', {k: v for k, v in m.meta.items() if k != 'path'}, 'BAD' if bad else 'ok', bad, getattr(m, 'worst', '') if 'jerk' in bad else '', f'low {low:.2f}')
