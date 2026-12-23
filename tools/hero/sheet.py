"""Quick contact sheets without a browser: capsules with painter's order. For looking at takes while they are made."""
import numpy as np
from PIL import Image, ImageDraw
from mocap import *
SEG = [('pelvis', 'spine_02', .125, 0), ('spine_02', 'spine_03', .12, 0), ('spine_03', 'neck_01', .125, 0), ('neck_01', 'head', .055, 0)]
for s in 'lr': SEG += [(f'spine_03', f'upperarm_{s}', .07, 1), (f'upperarm_{s}', f'lowerarm_{s}', .048, 1), (f'lowerarm_{s}', f'hand_{s}', .036, 1), (f'pelvis', f'thigh_{s}', .09, 2), (f'thigh_{s}', f'calf_{s}', .075, 2), (f'calf_{s}', f'foot_{s}', .048, 2), (f'foot_{s}', f'ball_{s}', .035, 3)]
COL = {0: (196, 150, 120), 1: (208, 160, 128), 2: (180, 135, 105), 3: (110, 80, 60), 'l': (120, 160, 215), 'r': (215, 130, 110), 'w': (90, 90, 100), 's': (150, 40, 40), 'b': (190, 170, 110)}
def draw(d, J, R, view, cx, cy, k, extra=()):
    """view: angle round the man in radians, 0 sees him from the front"""
    c, s = np.cos(view), np.sin(view); V = np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]]); pr = lambda p: V @ p; L = []
    for a, b, r, col in SEG:
        C = COL[b[-1]] if b[-2:] in ('_l', '_r') else COL[col]; L.append((pr(J[ID[a]]), pr(J[ID[b]]), r, C))
    h = J[ID['head']] + R[ID['head']] @ [0, .09, .02]; L.append((pr(h), pr(h), .1, COL[0])); L.append((pr(h + R[ID['head']] @ [0, -.0, .1]), pr(h + R[ID['head']] @ [0, -.02, .13]), .015, (60, 40, 30)))
    for f in ('l', 'r'): q = J[ID[f'hand_{f}']]; L.append((pr(q), pr(q + R[ID[f'hand_{f}']] @ [.08 if f == 'l' else -.08, 0, 0]), .035, COL[f])); q = J[ID[f'ball_{f}']]; L.append((pr(q), pr(q + R[ID[f'ball_{f}']] @ [0, 0, .07]), .028, COL[3]))
    out = [((a[2] + b[2]) / 2, 0, a, b, r, col) for a, b, r, col in L]
    for kind, pts, *q in extra:
        P = [pr(p) for p in pts]; z = np.mean([p[2] for p in P]); out.append((z, 1, kind, P, q, None))
    for o in sorted(out, key=lambda o: o[0]):
        if o[1]:
            _, _, kind, P, q, _ = o; xy = [(cx + p[0] * k, cy - p[1] * k) for p in P]
            if kind == 'poly': d.polygon(xy, fill=q[0], outline=(30, 20, 20))
            else: d.line(xy, fill=q[0], width=max(1, int(q[1] * k)))
            continue
        z, _, a, b, r, col = o; f = np.clip(.8 + z * .35, .5, 1.15); n = 9
        for shade, rr, dx in ((.55, 1, 0), (.85, .82, -.1), (1.0, .5, -.25)):
            C = tuple(int(min(255, v * f * shade)) for v in col)
            for i in range(n): p = a + (b - a) * i / (n - 1); x, y, w = cx + p[0] * k + dx * r * k, cy - p[1] * k + dx * r * k, r * k * rr; d.ellipse((x - w, y - w, x + w, y + w), fill=C)
def sheet(path, take, frames, views=(np.pi / 2, 0), extra=None, w=150, h=210, k=95, follow=True, label=''):
    J = take.J; im = Image.new('RGB', (w * len(frames), h * len(views)), (205, 195, 175)); d = ImageDraw.Draw(im)
    for r, v in enumerate(views):
        for c, f in enumerate(frames):
            f = int(f); o = np.array([J[f, 0, 0], 0, J[f, 0, 2]]) if follow else np.zeros(3); cx, cy = w * (c + .5), h * (r + 1) - 18; d.line((w * c, cy, w * (c + 1), cy), fill=(150, 135, 110)); d.line((w * c, h * r, w * c, h * (r + 1)), fill=(170, 160, 140))
            draw(d, J[f] - o, take.R[f], v, cx, cy, k, [(kd, [p - o for p in pts], *q) for kd, pts, *q in (extra(f) if extra else [])]); d.text((w * c + 3, h * r + 2), f'{label} {f}' if not c else str(f), fill=(0, 0, 0))
    im.save(path)
