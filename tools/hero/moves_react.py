"""Moves of men who are hit, give way, fall, get up, and of the end of a fight. Added to the clips of moves.py by its build().
Bodies are recorded (names in each call). Laid on top: how a blow runs through the body (knock), where the feet step (stepping), what shield and weapon do.
Everything starts and ends on guard(kind) of moves.py, so a new stance there changes these clips as well.

Travel: `path` in the facts of a clip is a list of [second, to his left, forward] in metres, the way the root goes. The feet in the clip are
counted from that moving root, so they stand still in the world only if the game moves the man by the path. Straight lines between the points are good enough: ten a second."""
from moves import *

# ---- small things
def ramp(t, a, b): return ease((t - a) / max(b - a, 1e-6))
def row(v, F): return np.asarray(v, float) if np.ndim(v) == 2 else tile(v, F)
def mix(a, b, k): return a + (b - a) * k
def quint(x): x = np.clip(x, 0, 1); return x ** 3 * (x * (6 * x - 15) + 10)
def knock(t, at=0, rise=.08, stay=.0, back=.36, over=.12):
    """a push that comes fast and dies away with one small swing past the middle"""
    u = np.clip(t - at - rise - stay, 0, None); up = np.clip((t - at) / rise, 0, 1); up = 1 - (1 - up) ** 2; w = 2 * np.pi / (back * 2.2); return up * ((1 - ease(u / back)) - over * np.sin(np.clip(u * w, 0, np.pi * 2)) * ease(u / (back * .6)) * (1 - ease((u - back * .9) / (back * .9))))
def run(t, *k):
    """a run through (second, value) points that never stops on the way"""
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator([q[0] for q in k], np.array([q[1] for q in k], float))(np.clip(t, k[0][0], k[-1][0]))
def cols(*v): return np.stack(np.broadcast_arrays(*[np.asarray(x, float) for x in v]), -1).astype(float)
WEIGHT = {1: .33, 2: .7, 3: 1.}
def twist(m, yaw=0, pitch=0, roll=0, hips=.25, lag=.03):
    """bends and turns the back about the root's own axes; hips take a share, higher bones follow a little later"""
    late = lambda v, s: np.interp(m.t - s, m.t, np.broadcast_to(np.asarray(v, float), (m.F,)), **(dict(period=m.F / FPS) if m.mode == 'wrap' else {}))
    for i, w in ((0, hips), (1, hips + (1 - hips) * .33), (2, hips + (1 - hips) * .7), (3, 1.)): s = lag * i / 3; m.R[:, i] = ypr(late(yaw, s) * w, late(pitch, s) * w, late(roll, s) * w) @ m.R[:, i]
    m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
def nod(m, yaw=0, pitch=0, roll=0):
    h, n = ID['head'], ID['neck_01']; m.R[:, h] = ypr(yaw, pitch, roll) @ m.R[:, h]; m.R[:, n] = slerp(m.R[:, 3], m.R[:, h], .5)
def road(m, *k):
    """the way of the root: (second, left, forward) points, run through smoothly"""
    a = np.array(k, float); i = np.clip(np.searchsorted(a[:, 0], m.t, 'right') - 1, 0, len(a) - 2); u = ease((m.t - a[i, 0]) / (a[i + 1, 0] - a[i, 0]))[:, None]; p = a[i, 1:] + (a[i + 1, 1:] - a[i, 1:]) * u; m.path = p; return p
def note_path(m):
    p = m.path; q = np.arange(0, m.t[-1] + .0999, .1); q = np.minimum(q, m.t[-1]); out = [[round(float(s), 2), round(float(np.interp(s, m.t, p[:, 0])), 3), round(float(np.interp(s, m.t, p[:, 1])), 3)] for s in q]; m.meta.update(path=out, travel=[out[-1][1], out[-1][2]])
def stepping(m, *q):
    """steps: (foot 0 left 1 right, from, to, left, forward, turn). Between steps a foot stands still in the world."""
    g = m.g['feet']; p = getattr(m, 'path', None); p = np.zeros((m.F, 2)) if p is None else p
    for i in range(2):
        x = np.zeros((m.F, 3)); lift = np.zeros(m.F); tip = np.zeros(m.F); on = np.ones(m.F, bool); at = np.zeros(3)
        for f, a, b, dx, dz, *yaw in q:
            if f != i: continue
            u = np.clip((m.t - a) / (b - a), 0, 1); d = np.array([dx, dz, yaw[0] if yaw else 0]); x += d * quint(u)[:, None]; size = np.hypot(dx, dz); h = np.sin(np.pi * u) ** 1.2; lift += h * (.03 + .09 * size); tip += (20 * np.sin(np.pi * np.clip(u * 1.6, 0, 1)) * min(1, size / .2) - 6 * np.sin(np.pi * np.clip(u * 1.6 - .6, 0, 1)) * (dz > .05)) * D; on &= ~((m.t > a + .5 / FPS) & (m.t < b - .5 / FPS))
        m.ball[:, i] = np.stack([g[2 * i] * U + x[:, 0] - p[:, 0], SK.rest['ball_l'][1] + lift, g[2 * i + 1] * U + x[:, 1] - p[:, 1]], -1); m.yaw[:, i] = (m.g['toes'][i] + x[:, 2]) * D; m.pitch[:, i] = tip; m.on[:, i] = on
def rider(kind, src, mirror, pts, end, amp=.6, cut=None):
    """a man of this type in his guard, with the back, hips and head of a recorded man laid on it. cut: a stretch of walking, taken on the spot"""
    F = int(round(end * FPS)) + 1; t = np.arange(F) / FPS; s = source(src, mirror); a = pts[0][1]; ref = s.cut(max(0, int(a) - 4), int(a) + 2)
    if cut: x, y = cut; d = (s.P[y] - s.P[x]) * [1, 0, 1]; s = s.copy(); s.P -= d * (np.clip((np.arange(len(s)) - x) / (y - x), 0, 1))[:, None]; ref = s.cut(x, x + 3)
    m = fighter(kind, s.at(warp(t, *pts)), ref, amp=amp, legs=0); k = fighter(kind, source('Male2_E3_CrossLeft', True).cut(0, 6), legs=0); m.knee = np.repeat(k.knee[:1], F, 0); m.blade = {q: k.R[0, 3].T @ k.R[0, ID[f'clavicle_{q}']] for q in 'lr'}; return m  # the knees look where those of the guard do, whatever way the recorded man stood
def finish(m, name, c=None, n=None, w=None, aim=None, far=None, pole=None, gaze=1., down=6, hang=None, at=(0, 1.5, 6), stand=True, **meta):
    """head, legs, then arms: c, n shield and w, aim weapon, all as changes against the guard (aim: as it is, mixed in by the caller)"""
    kind = m.kind; F = m.F; m.gaze(at=at, k=.8 * np.broadcast_to(np.asarray(gaze, float), (F,)), down=down)
    if hang is not None: nod(m, *hang)
    if stand: m.pitch[:, 1] = np.maximum(m.pitch[:, 1], 6 * D * m.on[:, 1]) if kind != 'x' else m.pitch[:, 1]
    for q in 'lr': m.R[:, ID[f'clavicle_{q}']] = m.R[:, 3] @ m.blade[q]
    m.legs(); g = m.g; z = np.zeros((F, 3)); W = tile(g['w'], F) + rest_of(m)['r'] * .7 + (z if w is None else w); A = tile(g['aim'], F) if aim is None else aim
    if kind == 'retiarius': dress(m, w=W, aim=A, far=g['far'] + (0 if far is None else far), pole=pole)
    else: dress(m, c=z if c is None else c, n=z if n is None else n, w=W, aim=A, pole=pole)
    if getattr(m, 'path', None) is not None: note_path(m)
    return m.done(f'{kind}/{name}', **meta)
def to(m, k, aim):
    """direction of the weapon: from the guard's to this one by the share k"""
    a = unit(tile(m.g['aim'], m.F)); b = unit(tile(aim, m.F)); return unit(lerp(a, b, k))
def big(kind): return kind in ('murmillo', 'secutor', 'provocator')

# ---- hit, and still standing. The blow lands as the clip begins: the push is at its height after 0.08 s
def regain(m, at, k=1.):
    """the end of every hurt: the foot has landed, the body comes after it and sinks onto it, and the guard goes up higher than it was, then settles"""
    a = bump(m.t, at - .10, at + .08, at + .12, at + .42) * k; g = bump(m.t, at + .02, at + .22, at + .27, at + .56) * k; m.P += cols(0, -.045 * a, .035 * a); twist(m, 0, 8 * a, 0); return g
def hits(k):
    """What the other man sees is the outline, not the angle. In the guard he bows 13 degrees, so a trunk thrown back by 25 only stands up straight, and that looks like a man at ease. Each wound therefore takes the breast well past upright
    or folds it over the hips, keeps it there for a third of a second, and the board sinks with the arm and comes home no higher than it was"""
    fork, spear = k == 'retiarius', k == 'hoplomachus'; o = []; up_ = .025; low = 1. if big(k) else 1.15
    # the helmet rings: head first, then the breast goes after it, far back and over to one side; one long step catches him. Then the knees give, he hangs over them with his chin down, and a short step to the side keeps him up
    m = rider(k, 'Male2_E20_DodgeRight', True, ((0, 18), (.14, 28), (.5, 48), (1.60, 62)), 1.60, .4); t = m.t; h = knock(t, 0, .06, .08, .44, .12); b = knock(t, .015, .12, .12, .36, .0); f = bump(t, .30, .54, .76, 1.18); reel = np.sin(np.clip((t - .34) / .62, 0, 1) * np.pi * 2) * bump(t, .32, .46, .80, 1.05); road(m, (0, 0, 0), (.04, 0, 0), (.44, -.05, -.40), (.70, -.05, -.42), (.92, -.12, -.44), (1.60, -.12, -.44)); stepping(m, (1, .05, .25, -.07, -.44), (0, .36, .58, -.06, -.36), (1, .68, .85, -.09, .0), (0, .98, 1.14, -.06, -.08))
    m.P += cols(-.05 * b - .035 * reel, -.05 * b - .115 * f, -.03 * b + .02 * f); twist(m, -20 * b + 7 * f, -37 * b + 23 * f, 13 * b - 7 * reel, hips=.24); up = regain(m, 1.10, .7); long = fork or spear; o_ = knock(t, .03, .13, .10, .46, .1)  # nobody minds his weapon while the helmet rings: the arm flies out to the side and hangs
    o.append(finish(m, 'hitHead', c=cols(.15 * b + .05 * f, (-.15 * b - .21 * f) * low + up_ * up, -.03 * b - .03 * f + .03 * up), n=cols(.50 * b + .16 * f, .04 * b + .06 * f, 0), w=cols(-.10 * b - (.05 if long else .20) * o_, -.08 * b + .02 * up + (.03 if long else .13) * o_ - (.05 if long else .17) * f, -.05 * b - .03 * up + (0 if long else .06) * o_), aim=to(m, .6 * b, (-.35, .5, .8)) if long else to(m, np.maximum(.85 * o_, .5 * f), (-.80, .38, .55)), pole=None if long else (-1, -.45, -.5), far=-.04 * b, gaze=1 - .85 * np.maximum(h, f), hang=(-20 * h + 8 * reel, -34 * h + 20 * f, 14 * h - 8 * reel), meet=.0, dazed=[.04, .74, 1.12], free=1.14))
    # a thrust high in the breast: that shoulder is driven back a hand's length and the trunk turns after it. Then the breast closes over the place, the chin comes down, the knees give and both arms sink: for half a second he has no guard
    m = rider(k, 'Male2_E19_DodgeLeft', True, ((0, 20), (.14, 27), (.45, 45), (1.55, 60)), 1.55, .25); t = m.t; b = knock(t, 0, .08, .08, .40, .04); s = knock(t, .02, .13, .06, .44, .0); fold = bump(t, .16, .38, .76, 1.18); road(m, (0, 0, 0), (.04, 0, 0), (.44, -.05, -.36), (.70, -.03, -.38), (.94, -.03, -.46), (1.55, -.03, -.46)); stepping(m, (1, .05, .25, -.07, -.42), (0, .40, .60, -.03, -.30), (1, .72, .90, .04, -.04), (0, .98, 1.14, .0, -.16))
    m.P += cols(-.03 * s, -.04 * s - .095 * fold, -.02 * s - .06 * fold); twist(m, -40 * b - 14 * fold, -26 * b * (1 - fold) + 33 * fold, 12 * b + 4 * fold, hips=.22, lag=.0); up = regain(m, 1.06, .7)
    o.append(finish(m, 'hitChest', c=cols(.05 * s - .03 * fold, (-.12 * s - .17 * fold) * low + up_ * up, .02 * s - .05 * fold + .03 * up), n=cols(.16 * s - .05 * fold, .05 * s + .06 * fold, 0), w=cols((-.04 if fork else -.14) * s + .04 * fold, (-.05 if fork else -.06) * s - (.06 if fork or spear else .20) * fold + .02 * up, -.03 * s - .03 * up), aim=to(m, .5 * s if not fork else .2 * s, (-.5, -.1, .8)), far=-.04 * s, gaze=1 - .8 * np.maximum(s, fold), hang=(12 * b, -12 * b + 20 * fold, 5 * fold), meet=.0, dazed=[.04, .74, 1.12], free=1.06))
    # the breath goes out of him: hips back, breast over, arms drawn in; he folds, stumbles back and unrolls from the hips upwards
    m = rider(k, 'Male2_E21_DuckLeft', True, ((0, 14), (.16, 24), (.5, 36), (1.6, 60)), 1.60, .3); t = m.t; b = knock(t, 0, .10, .36, .66, .0); road(m, (0, 0, 0), (.04, 0, -.01), (.52, .02, -.40), (.80, .03, -.42), (1.0, .02, -.48), (1.6, .02, -.48)); stepping(m, (1, .06, .26, .02, -.44), (0, .38, .62, .04, -.38), (1, .78, .94, .02, -.06), (0, 1.02, 1.18, -.02, -.10))
    m.P += cols(0, -.085 * b, -.12 * b); twist(m, 9 * b, 41 * b, -6 * b, hips=.32); up = regain(m, 1.08, .7)
    o.append(finish(m, 'hitBelly', c=cols(-.02 * b, -.17 * b * low + up_ * up, -.06 * b + .03 * up), n=cols(0, .10 * b, 0), w=cols(.04 * b, (-.10 if fork or spear else -.17) * b + .02 * up, .03 * b - .03 * up), aim=to(m, .55 * b, (.12, -.35, 1)), far=-.06 * b, gaze=1 - .8 * b, hang=(0, 18 * b, 0), meet=.0, dazed=[.05, .70, 1.10], free=1.10))
    # the arm with the weapon is knocked aside and the shoulder goes with it; he turns after it, half bent over the arm, steps, and brings the point back in front of him
    m = rider(k, 'Male2_E19_DodgeLeft', True, ((0, 20), (.14, 27), (.45, 45), (1.35, 60)), 1.35, .28); t = m.t; b = knock(t, 0, .10, .06, .50, .0); s = knock(t, .02, .15, .08, .46, .0); fold = bump(t, .14, .32, .52, .92); late = knock(t, .13, .14, .02, .42, .0) if spear else b; road(m, (0, 0, 0), (.06, 0, 0), (.48, -.10, -.26), (1.1, -.10, -.26)); stepping(m, (1, .06, .26, -.14, -.34), (0, .36, .55, -.10, -.26), (1, .74, .90, .04, .08)); m.P += cols(-.07 * s, -.05 * s - .05 * fold, -.045 * s); twist(m, -40 * s, 2 * s + 20 * fold, 19 * s, hips=.35); up = regain(m, .84, .7)
    o.append(finish(m, 'hitArmR', c=cols(.05 * s, -.10 * s - .06 * fold + up_ * up, .03 * s + .03 * up), n=cols(.12 * s, 0, 0), w=cols((-.16 if not fork else -.05) * late, (-.16 if not fork else -.07) * late - (0 if fork or spear else .12) * fold + .02 * up, (-.34 if spear else -.10 if not fork else -.05) * b - .03 * up), aim=to(m, .80 * b if not (fork or spear) else .5 * late if spear else .25 * b, (-.75, -.55, .55)), pole=(-1, -.4, -.5) if not (fork or spear) else None, gaze=1 - .6 * s, hang=(-14 * s, 12 * fold, 0), meet=.0, dazed=[.05, .48, .86], free=.88))
    # the front leg gives: he drops over it, takes the weight off it, draws it back, sets it down again with care
    m = rider(k, '139_19', False, ((0, 139), (.2, 148), (.6, 141), (1.5, 138)), 1.5, .22); t = m.t; b = knock(t, 0, .13, .22, .55, .0); lim = bump(t, .58, .78, .94, 1.28); road(m, (0, 0, 0), (.1, 0, 0), (.55, 0, -.16), (1.5, 0, -.16)); stepping(m, (0, .06, .26, -.03, -.24), (1, .34, .52, 0, -.16), (0, .72, .96, .03, .08))
    m.P += cols(-.05 * b, -.135 * b - .05 * lim, -.05 * b - .03 * lim); twist(m, 10 * b, 27 * b + 8 * lim, -13 * b + 4 * lim, hips=.3); up = regain(m, 1.0, .6)
    o.append(finish(m, 'hitLegL', c=cols(-.01 * b, (-.19 if big(k) else -.25) * b + up_ * up, .02 * b + .03 * up), n=cols(0, -.06 * b, 0), w=cols(-.05 * b, .03 * b + .02 * up, -.03 * up), aim=to(m, .35 * b, (-.1, .5, 1)), gaze=1 - .7 * b, hang=(0, 14 * b, 0), meet=.0, dazed=[.05, .44, .84], free=1.02))
    # the rear leg gives: the knee goes towards the sand, a short step to the side catches him
    m = rider(k, '139_19', True, ((0, 139), (.2, 148), (.6, 141), (1.5, 138)), 1.5, .22); t = m.t; b = knock(t, 0, .15, .18, .55, .0); road(m, (0, 0, 0), (.14, 0, 0), (.60, -.07, -.05), (1.5, -.07, -.05)); stepping(m, (1, .20, .40, -.12, .04), (0, .54, .70, -.07, -.05), (1, .86, 1.04, .05, -.09))
    m.P += cols(-.05 * b, -.20 * b, -.03 * b); twist(m, -15 * b, 20 * b, 20 * b, hips=.4); up = regain(m, .96, .7); catch = bump(t, .06, .22, .40, .86)
    o.append(finish(m, 'hitLegR', c=cols(.10 * catch, -.15 * b + up_ * up, .02 * b + .03 * up), n=cols(.20 * b, 0, 0), w=cols(-.13 * catch, -.03 * b + .02 * up, .02 * b - .03 * up), aim=to(m, .45 * b, (-.45, .25, 1)), gaze=1 - .6 * b, hang=(0, 12 * b, 0), meet=.0, dazed=[.05, .44, .84], free=1.0))
    # his own blow is beaten aside: the arm is far out, outwards and not past his own face, the shield turns a little with the breast: half a second of nothing in front of the right side
    m = rider(k, 'Male2_E16_BlockRightMiddle', True, ((0, 14), (.2, 24), (.55, 34), (1.1, 60)), 1.1, .3); t = m.t; b = knock(t, 0, .11 if not fork else .15, .10, .38, .04); stepping(m, (0, .20, .42, 0, 0)); m.P += cols(-.03 * b, -.03 * b, .055 * b); twist(m, -27 * b, 5 * b, 9 * b, hips=.35); up = regain(m, .48, .5)
    o.append(finish(m, 'foiled', c=cols(.05 * b, -.09 * b + .03 * up, -.05 * b + .04 * up), n=cols(.20 * b, 0, 0), w=cols((-.28 if not (fork or spear) else -.20 if spear else -.10) * b, (.02 if not fork else .05) * b, (.02 if not (fork or spear) else -.05 if spear else -.10) * b), aim=to(m, .92 * b if not (fork or spear) else .62 * b if spear else .40 * b, # both hands stay on the trident: a wider swing pulls the left arm straight and its elbow flips
         (-1, .10, .55)), pole=(-.9, -.6, -.7) if not (fork or spear) else None, gaze=1 - .15 * b, meet=.0, open=[.06, .44], free=.56)); return o

# ---- the blow that ends it: he does not kneel down, his legs fail him
def fails(k):
    """after the wound: a step back that does not carry him, the knee buckles almost to the sand, he comes only half up again and lurches to the side, the other foot drags after it, the second time he does not come up. The fist with the weapon goes to his side, the shield hangs from the arm and swings away from the breast"""
    fork, spear = k == 'retiarius', k == 'hoplomachus'; m = rider(k, '139_19', True, ((0, 141), (.28, 148), (.66, 142), (1.2, 139)), 1.2, .3); t = m.t; a = bump(t, .02, .24, .36, .70); b = ramp(t, .66, 1.12); h = ramp(t, .0, .26); sway = bump(t, .34, .62, .72, 1.15)
    road(m, (0, 0, 0), (.06, 0, 0), (.44, .08, -.30), (.74, .10, -.35), (1.2, .03, -.44)); stepping(m, (1, .03, .24, .05, -.46), (0, .48, .76, .13, -.18), (1, .86, 1.0, -.06, -.08))
    m.P += cols(.07 * a - .09 * sway, -.155 * a - .05 * h - .13 * b, .02 * a - .02 * b); twist(m, 18 * a - 14 * sway - 6 * b, 18 * h + 15 * a + 10 * b, -15 * a + 19 * sway, hips=.3)
    w = cols((.04 if fork else .10 if spear else .19) * h, (-.05 if fork else -.10 if spear else -.05) * h - .05 * b, (-.04 if fork or spear else -.10) * h); aim = to(m, .25 * h if fork else .35 * h if spear else .85 * h, (-.1, .75, .8) if fork or spear else (.42, -.62, .66))
    return [finish(m, 'fails', c=cols(.11 * h + .05 * sway, (-.15 if big(k) else -.24) * h - .04 * b, -.03 * h), n=cols(.34 * h + .16 * sway - .2 * b, -.08 * h, 0), w=w, aim=aim, gaze=1 - .8 * h, hang=(-8 * a + 10 * sway, 20 * h + 6 * b, -8 * a + 12 * sway), meet=.0, dazed=[.05, 9, 10], free=1.15)]

# ---- out of the way, with real steps
def voids(k):
    o = []; m = rider(k, 'Male2_E20_DodgeRight', True, ((0, 17), (.22, 30), (.42, 38), (.95, 62)), .95, .75); t = m.t; b = bump(t, 0, .18, .26, .62); road(m, (0, 0, 0), (.03, 0, 0), (.38, 0, -.50), (.95, 0, -.50)); stepping(m, (1, .02, .20, 0, -.50), (0, .17, .37, 0, -.50)); a = bump(t, 0, .13, .24, .52)  # the hips go first, the breast stays over the feet and comes last: he is hollow in front, and lands as wide as he stood
    m.P += cols(0, -.04 * b - .025 * bump(t, .36, .48, .5, .8), -.13 * a + .03 * bump(t, .40, .54, .58, .86)); twist(m, 4 * b, 23 * a, 0, hips=.30); o.append(finish(m, 'voidBack', c=cols(0, .03 * b, .03 * b), w=cols(0, .02 * b, .02 * b), far=-.02 * b, hang=(0, -8 * a, 0), meet=.24, free=.55))
    for name, s, src, first in (('slipLeft', 1, 'Male2_E20_DodgeRight', 0), ('slipRight', -1, 'Male2_E19_DodgeLeft', 1)):
        m = rider(k, src, True, ((0, 17), (.22, 29), (.38, 36), (.95, 60)), .95, .5); t = m.t; b = bump(t, 0, .20, .28, .66); road(m, (0, 0, 0), (.03, 0, 0), (.42, .42 * s, -.04), (.95, .42 * s, -.04)); f = first; stepping(m, (f, .02, .22, .42 * s, -.04), (1 - f, .19, .42, .42 * s, -.04))
        m.P += cols(.05 * s * bump(t, 0, .12, .2, .4), -.075 * b, 0); twist(m, (-6 if s > 0 else 9) * b, 5 * b, -10 * s * b, hips=.2); o.append(finish(m, name, c=cols(-.03 * s * b, .03 * b, 0), n=cols(-.10 * s * b, 0, 0), meet=.22, free=.55))
    # thrown out of the clinch: two steps he did not choose, arms wide, then he gathers himself
    m = rider(k, 'Male2_E6_QuickRetreat', True, ((0, 66), (.8, 96), (1.35, 118)), 1.35, .4, cut=(66, 118)); t = m.t; b = knock(t, 0, .12, .06, .5, .3); road(m, (0, 0, 0), (.08, 0, -.05), (.72, .04, -.80), (1.35, .04, -.80)); stepping(m, (1, .03, .23, 0, -.44), (0, .20, .45, .06, -.62), (1, .42, .64, .04, -.36), (0, .72, .90, -.02, -.18))
    m.P += cols(0, -.03 * b - .05 * bump(t, .6, .74, .78, 1.2), -.07 * b + .05 * bump(t, .55, .72, .8, 1.2)); twist(m, 6 * b, -13 * b + 9 * bump(t, .5, .7, .78, 1.2), 0, hips=.4); a = bump(t, -.02, .20, .5, 1.0)  # the shield is driven against his breast, the arm folds behind it
    o.append(finish(m, 'pushed', c=cols(-.01 * a, .02 * a, -.40 * a), n=cols(.10 * a, .10 * a, 0), w=cols(-.14 * a if k != 'retiarius' else -.05 * a, .04 * a, -.02 * a), aim=to(m, .45 * a, (-.6, .6, .7)), gaze=1 - .3 * b, hang=(0, 8 * b, 0), meet=.0, free=.9)); return o

# ---- the shield as a tool
def shields(k):
    o = []; hw, hh = SHIELD.get(k, (.3, .3)); L = (0, 0, 1)
    if k != 'retiarius':  # the upper rim is driven up and forward, at a chin or an arm
        m = rider(k, 'Male2_E7_UppercutLeft', False, ((0, 8), (.20, 20), (.42, 28), (.52, 31), (1.1, 48)), 1.1, .36); t = m.t; u = bump(t, 0, .17, .22, .40); e = ramp(t, .22, .42) * (1 - ramp(t, .50, .86)); stepping(m, (0, .20, .41, 0, .16), (0, .60, .80, 0, -.16)); m.P += cols(0, -.065 * u + .02 * e, -.035 * u + .10 * e); twist(m, 7 * u - 6 * e, 9 * u - 2 * e, 0); m.pitch[:, 1] = np.maximum(m.pitch[:, 1], 28 * D * e)
        y = .20 if big(k) else .26; tilt = -.62 if big(k) else -.8; o.append(finish(m, 'edge', c=cols(-.02 * e, -.11 * u + y * e, -.05 * u + .19 * e), n=cols(0, .10 * u + tilt * e, 0), **({} if k != 'hoplomachus' else dict(aim=to(m, .5 * e, (-.2, 1, .5)))), gaze=1.2, hit=.42, aim_='push', ready=.20, by=.18, free=.74, whoosh=.33, speed=5))
    # behind the other man's rim, and pulled aside: with the own rim, the bent blade or the prongs
    m = rider(k, 'Male2_E10_BodyHookRight' if k in ('thraex', 'retiarius') else 'Male2_E12_BackfistRight', True, ((0, 10), (.2, 17), (.36, 23), (.62, 31), (1.2, 55)), 1.2, .45); t = m.t; r = ramp(t, .14, .36) * (1 - ramp(t, .62, .98)); p = ramp(t, .38, .60) * (1 - ramp(t, .66, 1.05)); u = bump(t, 0, .13, .16, .32); stepping(m, (0, .14, .35, 0, .14), (0, .72, .92, 0, -.14)); m.P += cols(0, -.03 * r, .10 * r - .13 * p); meta = dict(hit=.36, ready=.15, by=.18, pull=[.38, .60], free=.80)
    if k == 'thraex':  # the hand goes out past the edge with the blade ahead of it, then the wrist turns in and the bent point stands behind the rim; the whole back pulls
        twist(m, 20 * r - 26 * p, 7 * r - 4 * p, 4 * r); f = tile((0, 0, 0), m.F); w = run(t, (0, (0, 0, 0)), (.12, (-.07, -.04, .02)), (.25, (-.20, -.07, .24)), (.36, (-.17, -.08, .46)), (.42, (-.13, -.08, .45)), (.60, (-.20, -.12, .18)), (.74, (-.16, -.13, .06)), (1.05, (0, 0, 0)), (1.2, (0, 0, 0)))
        a = run(t, (0, m.g['aim']), (.13, (-.12, .46, .9)), (.26, (-.08, .12, 1)), (.36, (.60, .0, .80)), (.44, (.86, -.02, .50)), (.60, (.92, -.02, .40)), (.76, (.62, .22, .76)), (1.05, m.g['aim']), (1.2, m.g['aim'])); q = finish(m, 'hook', c=cols(.05 * r, -.02 * r, -.05 * r), w=w, aim=unit(a), pole=(-.9, -.8, -.5), aim_='rim', side=1, **meta)
    elif k == 'retiarius': twist(m, 9 * r - 20 * p, 5 * r, 0); q = finish(m, 'hook', w=cols(.02 * r - .12 * p, .06 * r, .22 * r - .24 * p - .05 * u), aim=to(m, np.maximum(r, p), unit(np.array([.10, .14, 1.])) if 0 else (.16, .20, 1)) + cols(-.38 * p, .02 * p, 0), far=-.10 * r, aim_='rim', **meta)
    else: twist(m, -10 * r + 26 * p, 5 * r, 0); q = finish(m, 'hook', c=cols(-.13 * r + .24 * p, .02 * r, .13 * r - .11 * p), n=cols(-.40 * r + .72 * p, 0, 0), w=cols(0, 0, -.05 * r), **({} if k != 'hoplomachus' else dict(aim=to(m, .3 * r, (-.2, .6, 1)))), aim_='rim', **meta)
    o.append(q); return o

# ---- down on the back, on one knee, up again: whole recorded bodies
def aligned(take, at, g, foot=0, face=None):
    """turned so that he looks ahead at picture at, the front foot on its place in the guard"""
    q = take.turn(-(yaw_of(take.R[at:at + 1, 0])[0] if face is None else face)); b = q.cut(at, at + 1).J[0, ID['ball_l' if foot == 0 else 'ball_r']]; f = g['feet']; return q.move(f[2 * foot] * U - b[0], f[2 * foot + 1] * U - b[2])
_g = {}
def stance(kind, F):
    """the guard as a whole body, F times"""
    if kind not in _g or _g[kind].src_ is not GUARD[kind]: m = fighter(kind, source('Male2_E3_CrossLeft', True).cut(0, 8), legs=0); m.on[:] = True; m.gaze(); m.legs(); dress(m); m.src_ = GUARD[kind]; _g[kind] = m
    m = _g[kind]; o = Move(Take(np.repeat(m.P[:1], F, 0), np.repeat(m.R[:1], F, 0), SK)); o.ball = np.repeat(m.ball[:1], F, 0); o.yaw = np.repeat(m.yaw[:1], F, 0); o.pitch = np.repeat(m.pitch[:1], F, 0); o.knee = np.repeat(m.knee[:1], F, 0); o.g = m.g; o.kind = kind; o.c0 = m.c[0] if m.S is not None else None; o.S0 = m.S[0] if m.S is not None else None; o.w0 = m.J[0, ID['hand_r']]; o.W0 = m.W[0]; return o
def body(take, top=80):
    """a Move whose feet are read from their side axis: a foot that stands on its toes, or points to the sky, has no heading of its own"""
    m = Move(take); x, y, z = (m.R[:, B('foot_l', 'foot_r')][..., i] for i in range(3)); m.yaw = np.unwrap(np.arctan2(-x[..., 2], x[..., 0]), axis=0); m.pitch = np.clip(np.arctan2(-z[..., 1], y[..., 1]), -80 * D, top * D); return m  # past upright the ankle would fold to the wrong side
def between(kind, take, k, kf=None):
    """k: 0 the guard, 1 the recorded man. Feet by themselves with kf"""
    a = stance(kind, len(take)); b = body(take); m = Move(Take(lerp(a.P, take.P, k), slerp(a.R, take.R, k), SK)); m.g, m.kind, m.a = a.g, kind, a; kf = np.stack([k, k], -1) if kf is None else kf
    for i in range(2): m.ball[:, i] = lerp(a.ball[:, i], b.ball[:, i], kf[:, i]); m.yaw[:, i] = a.yaw[:, i] + np.angle(np.exp(1j * (b.yaw[:, i] - a.yaw[:, i]))) * kf[:, i]; m.pitch[:, i] = mix(a.pitch[:, i], b.pitch[:, i], kf[:, i]); m.knee[:, i] = lerp(a.knee[:, i], b.knee[:, i], kf[:, i])
    m.air = 95; m.on[:] = False; return m  # on: set after legs(), which lets no standing foot tip over as far as a kneeling one does
FLESH = [('pelvis', .115), ('spine_02', .12), ('spine_03', .13), ('head', .10), ('calf_l', .062), ('calf_r', .062)]
def above(m, s=1.5, flesh=FLESH):
    """nobody lies in the sand: lifts the hips until everything is on top of it"""
    J = m.J; need = np.max([np.maximum(0, r - J[:, ID[b], 1]) for b, r in flesh], 0); m.P[:, 1] += np.maximum(gaussian_filter1d(need, s, mode=m.mode), need * .9)
def standing(m):
    """which foot stands: low and still"""
    v = np.linalg.norm(np.gradient(m.ball, axis=0), axis=2) * FPS; m.on = (m.ball[..., 1] < SK.rest['ball_l'][1] + .03) & (v < .3)
    for i in range(2): m.on[:, i] = runs(runs(m.on[:, i], True, 2), False, 3)
def off_sand(kind, c, n, up):
    """the rim rests on the sand, not in it"""
    hw, hh = SHIELD[kind]; y = unit(up - n * dot(up, n)); x = np.cross(y, n); low = c[:, 1] - np.abs(y[:, 1]) * hh - np.abs(x[:, 1]) * hw * (1 if hh > .4 else .3); return c + np.stack([0 * low, np.maximum(0, .015 - low), 0 * low], -1)
BACK = dict(hoplomachus=(1.2, .75), retiarius=(1.45, .55))
def over_sand(kind, W, A):
    """neither end of a long shaft dips into the sand: first it lies flatter, then the hand goes up"""
    if kind not in BACK: return W, A
    f, b = BACK[kind]; h = np.maximum(W[:, 1] - .02, .05); y = np.clip(A[:, 1], -h / f, h / b); A = unit(np.stack([A[:, 0], y, A[:, 2]], -1)); need = np.maximum(0, np.maximum(b * A[:, 1], -f * A[:, 1]) + .02 - W[:, 1]); return W + np.stack([0 * need, need, 0 * need], -1), A
def limbs(m, kw, kc, w, aim, c, n, up=Y, elbow=None, pole=None, far=None, slant=None):
    """weapon and shield go from their place in the guard (0) to the given ones (1), all in the root's frame"""
    a = m.a; F = m.F; g = m.g; W = lerp(row(a.w0, F), row(w, F), kw); A = unit(lerp(row(a.W0[:, 2], F), unit(row(aim, F)), kw)); p = lerp(row(g['pole'], F), row(g['pole'] if pole is None else pole, F), kw); W, A = over_sand(m.kind, W, A); m.weapon(W, A, None, p, SHAFT[m.kind] if slant is None else slant)
    if m.kind == 'retiarius': m.second(np.full(F, g['far']) if far is None else far)
    else:
        n = unit(lerp(row(a.S0[:, 2], F), unit(row(n, F)), kc)); up = unit(lerp(row(a.S0[:, 1], F), unit(row(up, F)), kc)); m.shield(off_sand(m.kind, lerp(row(a.c0, F), row(c, F), kc), n, up), n, up, lerp(row(g['elbow'], F), row(g['elbow'] if elbow is None else elbow, F), kc))
def inbreast(m, v, frm='spine_03'): return app(m.R[:, ID[frm]], tile(v, m.F))
def lying_arms(m, kw, kc):
    """on his back: the shield over the breast, the arm with the weapon flung out on the sand"""
    k = m.kind; J = m.J; L = sum(SK.arm); sh, sl = J[:, ID['upperarm_r']], J[:, ID['upperarm_l']]; ch = J[:, ID['spine_03']]; f = lambda v: inbreast(m, v); w = sh + f((-.70, -.50, .06)) * L; w[:, 1] = np.maximum(w[:, 1], .075); aim = f((-.55, .80, .0)); aim[:, 1] = np.maximum(aim[:, 1], .02) * .4
    if k == 'retiarius': w = sh + f((.05, -.62, .42)) * L; aim = f((.62, .72, .16))
    hh = SHIELD.get(k, (.3, .3))[1]; c = ch + f((.12, .0 if hh > .4 else .03, .42 if hh > .4 else .34)); limbs(m, kw, kc, w, aim, c, f((.05, .24, 1)), up=f((.0, 1, .12)), elbow=f((.6, -1, 0)), pole=f((-1, -.5, -.1)), far=None if k != 'retiarius' else np.full(m.F, .5))
def knee_arms(m, kw, kc):
    """behind the shield on one knee"""
    k = m.kind; F = m.F; hh = SHIELD.get(k, (.3, .3))[1]; y = hh + .03 if hh > .4 else .74; J = m.J; fx = J[:, ID['calf_l']]; z = np.maximum(fx[:, 2] + (.17 if hh > .4 else .10), J[:, ID['head'], 2] + .26); c = cols(.04, y, z); limbs(m, kw, kc, J[:, ID['upperarm_r']] + np.array([-.13, -.42, .02]) if k != 'retiarius' else J[:, ID['upperarm_r']] + np.array([.0, -.40, .05]), (-.03, .22, 1) if k not in ('retiarius', 'hoplomachus') else (.10, .42, 1), c, (.02, .16, 1), pole=(-.8, -.4, -.8), far=np.full(F, .5) if k == 'retiarius' else None)
def splice(a, b, L):
    """the end of a runs into the beginning of b within L pictures; b is laid so that its front foot fits"""
    ja, jb = a.J[-L:], b.J[:L]; o = ja[:, ID['ball_l']].mean(0) - jb[:, ID['ball_l']].mean(0); b = b.move(o[0], o[2]); k = ease((np.arange(L) + 1) / (L + 1)); return Take(np.concatenate([a.P[:-L], lerp(a.P[-L:], b.P[:L], k), b.P[L:]]), np.concatenate([a.R[:-L], slerp(a.R[-L:], b.R[:L], k), b.R[L:]]), SK)
def look(m, k, at=(0, 1.35, 5)):
    """turns the head towards the other man by the share k, also when he lies on his back, and never further than a neck goes"""
    h = ID['head']; z = unit(np.asarray(at, float) - m.J[:, h] - [0, .1, 0]); goal = frame(z, m.R[:, 3, :, 1] + np.array([0, .6, 0])); goal = np.stack([goal[..., 2], goal[..., 1], goal[..., 0]], -1); goal[..., 0] = np.cross(goal[..., 1], goal[..., 2]); m.R[:, h] = swing_to(slerp(m.R[:, h], goal, np.broadcast_to(np.asarray(k, float), (m.F,))), m.R[:, 3], 62 * D); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, h], .5)
KNEEL = ('Male2_D14_ReadyToCrouch', True)
def downs(k):
    o = []; g = guard(k); T_ = lambda e: np.arange(int(round(e * FPS)) + 1) / FPS
    # knocked over backwards: the recorded man gets up from his back, seen in reverse and with the speed of a fall
    s = aligned(load('140_09', SK), 128, g); r = load('90_18', SK); r = r.turn(-yaw_of(r.R[14:20, 0]).mean()); b = r.J[17, B('ball_l', 'ball_r')].mean(0); r = r.move(-b[0], -b[2]); t = T_(1.6); q = r.at(warp(t, (0, 16.5), (.14, 19), (.34, 25), (.50, 29.5), (.60, 32), (.76, 35.5), (1.0, 40), (1.6, 44))); d = (s.P[19] - r.P[37]) * [1, 0, 1]; q.P += d * ramp(t, .05, .70)[:, None]; e = ramp(t, .74, 1.35); q = Take(lerp(q.P, np.repeat(s.P[19:20], len(t), 0), e), slerp(q.R, np.repeat(s.R[19:20], len(t), 0), e), SK); m = between(k, q, ramp(t, 0, .22), np.stack([ramp(t, .06, .34), ramp(t, .03, .28)], -1)); m.knee[..., 1] += 2.2 * ramp(t, .25, .55)[:, None]  # a straight leg on its back: the knee looks up
    above(m); look(m, .75 - .35 * ramp(t, .9, 1.4)); m.legs(); above(m, 1); m.legs(); standing(m); lying_arms(m, ramp(t, .10, .70), ramp(t, .06, .62)); o.append(m.done(f'{k}/downBack', meet=.0, land=[.58, .74], raw=1))
    e = np.arange(0, 96); q = aligned(load('140_09', SK), 128, g).at(18 + 1.2 * np.sin(e / 96 * 2 * np.pi)); m = between(k, q, np.ones(96)); m.knee[..., 1] += 2.2; m.mode = 'wrap'; br = np.sin(e / 96 * 2 * np.pi * 2)
    for i, w_ in ((2, .6), (3, 1)): m.R[:, i] = m.R[:, i] @ axis(X, -1.8 * D * w_ * br)
    above(m, 2); look(m, .40); m.legs(); standing(m); lying_arms(m, np.ones(96), np.ones(96)); o.append(m.done(f'{k}/down', True, raw=1))
    # up to one knee, the shield between him and the other
    kn = source(*KNEEL); kneel = kn.at(np.linspace(66, 74, 24)); up = splice(aligned(load('140_09', SK), 128, g).cut(18, 100), aligned(kneel, 4, g), 12); n = len(up); K = aligned(up.at(np.linspace(0, n - 1, n)), n - 1, g); t = T_(1.75); q = K.at(warp(t, (0, 0), (.25, 10), (.6, 34), (1.0, 60), (1.35, 80), (1.75, n - 1))); m = between(k, q, np.ones(len(t))); sw = bump(t, .95, 1.15, 1.25, 1.5); m.knee[..., 1] += 2.2 * (1 - ramp(t, .5, 1.0))[:, None]; m.P[:, 1] += .10 * sw; m.ball[..., 1] = np.maximum(m.ball[..., 1], SK.rest['ball_l'][1]); m.ball[:, 1, 1] += .03 * sw; above(m); look(m, .40 + .45 * ramp(t, .3, .9)); m.legs(); above(m, 1); m.legs(); standing(m)
    tw, tc = 1 - ramp(t, .45, 1.45), 1 - ramp(t, .35, 1.25); mixarms(m, tw, tc); o.append(m.done(f'{k}/downUp', free=1.6, raw=1))
    # and his guard there
    q = aligned(kn, 70, g).at(70 + 1.5 * np.sin(e / 96 * 2 * np.pi)); m = between(k, q, np.ones(96)); m.mode = 'wrap'
    for i, w_ in ((1, .3), (2, .6), (3, 1)): m.R[:, i] = ypr(0, 1.4 * w_ * br, .8 * w_ * np.sin(e / 96 * 2 * np.pi)) @ m.R[:, i]
    above(m, 2); look(m, .85); m.legs(); m.on[:] = True; knee_arms(m, np.ones(96), np.ones(96)); o.append(m.done(f'{k}/downGuard', True, raw=1))
    # from the guard to the knee, and up behind the shield
    t = T_(.75); q = aligned(kn, 70, g).at(warp(t, (0, 30), (.2, 40), (.55, 62), (.75, 70))); m = between(k, q, ramp(t, 0, .40), np.stack([0 * t + ramp(t, 0, .4), ramp(t, .06, .36)], -1)); m.ball[:, 1, 1] += .04 * np.sin(np.pi * np.clip((t - .06) / .3, 0, 1)); above(m); look(m, .85); m.legs(); above(m, 1); m.legs(); m.on[:] = True; m.on[:, 1] = (t < .06) | (t > .36); knee_arms(m, ramp(t, .05, .6), ramp(t, .0, .5)); o.append(m.done(f'{k}/dropKnee', meet=.5, raw=1))
    s = source('Male2_D13_CrouchToReady', True); t = T_(.95); q = aligned(s, 34, g).at(warp(t, (0, 31), (.22, 38), (.50, 50), (.95, 66))); first = aligned(kn, 70, g).at(np.full(len(t), 70.)); j = 1 - ramp(t, 0, .3); q = Take(lerp(q.P, first.P, j), slerp(q.R, first.R, j), SK); m = between(k, q, 1 - ramp(t, .30, .82)); f0 = body(first); kf = [1 - ramp(t, .5, .85), 1 - ramp(t, .40, .70)]
    for i in range(2): m.ball[:, i] = lerp(m.a.ball[:, i], f0.ball[:, i], kf[i]); m.pitch[:, i] = mix(m.a.pitch[:, i], f0.pitch[:, i], kf[i]); m.yaw[:, i] = m.a.yaw[:, i] + np.angle(np.exp(1j * (f0.yaw[:, i] - m.a.yaw[:, i]))) * kf[i]
    m.ball[:, 1, 1] += .05 * np.sin(np.pi * np.clip((t - .40) / .3, 0, 1)); above(m); look(m, .85); m.legs(); above(m, 1); m.legs(); m.on[:] = True; m.on[:, 1] = (t < .40) | (t > .70); knee_arms(m, 1 - ramp(t, .25, .8), 1 - ramp(t, .16, .70)); o.append(m.done(f'{k}/riseGuard', free=.8, raw=1)); return o
def m_copy(m): return Take(m.P.copy(), m.R.copy(), SK)
def mixarms(m, kw, kc):
    """from the arms of the lying man (1) to those of the kneeling one (0): both are set, then the turns are mixed"""
    a, b = Move(m_copy(m)), Move(m_copy(m))
    for q in (a, b): q.g, q.kind, q.a, q.mode = m.g, m.kind, m.a, m.mode
    one = np.ones(m.F); lying_arms(a, one, one); knee_arms(b, one, one)
    W = lerp(b.J[:, ID['hand_r']], a.J[:, ID['hand_r']], kw); A = unit(lerp(b.W[..., 2], a.W[..., 2], kw) + 1e-6); W, A = over_sand(m.kind, W, A); m.weapon(W, A, None, lerp(tile((-.8, -.4, -.8), m.F), inbreast(m, (-1, -.5, -.1)), kw), SHAFT[m.kind])
    if m.kind == 'retiarius': m.second(np.full(m.F, .5))
    else: S = slerp(b.S, a.S, kc); q = (4 * kc * (1 - kc))[:, None]; m.shield(off_sand(m.kind, lerp(b.c, a.c, kc) + q * [0, .32, .06], S[..., 2], S[..., 1]), S[..., 2], S[..., 1], lerp(tile(m.g['elbow'], m.F), inbreast(m, (.6, -1, 0)), kc))

# ---- shield to shield: a loop of two seconds, three heaves of unequal strength, the shoulder behind the plate, the weight on the front leg
def presses(k):
    fork, spear = k == 'retiarius', k == 'hoplomachus'; T0 = dict(murmillo=2.2, secutor=1.8, provocator=2.1, thraex=1.7, hoplomachus=1.9, retiarius=1.8)[k]; F = int(round(T0 * FPS)); m = fighter(k, source('Male2_E3_CrossLeft', True).at(np.full(F, 4.)), legs=0, ends=False); m.mode = 'wrap'; g = m.g; u = m.t / T0; ph = lambda n, q=0: np.sin(2 * np.pi * (n * u + q))
    def heave(at, up, down):  # quick into it, slowly out of it, round the seam of the loop
        x = (u - at + .5) % 1 - .5; return np.where(x < 0, ease(1 + x / up), 1 - ease(x / down)) * (x > -up)
    h = heave(.20, .10, .24) + .55 * heave(.52, .08, .18) + .8 * heave(.82, .09, .20); h = gaussian_filter1d(h, 1.2, mode='wrap'); lag = np.roll(h, 2); s = ph(1, .12); deep = dict(murmillo=.075, secutor=.085, provocator=.07, thraex=.055, hoplomachus=.06, retiarius=.05)[k]; f = g['feet']
    for i, (dx, dz) in enumerate(((.01, .03), (-.02, -.06))): m.ball[:, i] = np.array([(f[2 * i] + dx) * U, SK.rest['ball_l'][1], (f[2 * i + 1] + dz) * U]); m.yaw[:, i] = (g['toes'][i] + (0, 10)[i]) * D
    m.on[:] = True; m.P = tile(g['P'], F) + cols(.015 + .012 * s, -deep - .020 * h + .006 * ph(2, .3), .095 + .058 * h); twist(m, -5 - 11 * h + 5 * s, 11 + 9 * h, 2 + 4 * s - 3 * h, hips=.35, lag=.05); m.pitch[:, 0] = 0; m.pitch[:, 1] = (22 + 9 * h) * D; m.gaze(k=.7, down=10); nod(m, 3 * ph(1, .4), 3 * lag, 3 * s); m.legs()
    if fork: dress(m, w=tile(g['w'], F) + rest_of(m)['r'] * .7 + cols(.02 + .01 * s, .13 + .02 * h, .06 + .05 * h), aim=unit(cols(.40 + .05 * s, .28 + .05 * h, .85)), far=g['far'] - .04)
    else: dress(m, c=cols(-.03 + .012 * s, (.0 if big(k) else .06) + .016 * lag, -.10 + .012 * h), n=cols(-.02 + .06 * s, -.05 - .05 * h, 0), w=tile(g['w'], F) + rest_of(m)['r'] * .7 + (cols(-.05, .05 + .02 * lag, -.12 - .02 * h) if spear else cols(-.01, -.03 + .025 * lag, -.05 - .03 * h)), aim=unit(cols(-.16 - .02 * s, .24 + .04 * lag, 1)) if spear else unit(tile(g['aim'], F) + cols(.02 * s, .05 + .08 * lag, 0)), own=0)
    return [m.done(f'{k}/press', True)]

# ---- the beaten man sinks behind what he holds and leans on it: the rim stands on the sand and does not move again
def kneels(k):
    """kneelDown and the loop kneel, with shield and weapon still in his hands. Feet and place are those of all/kneel, so he can go over to it when he lets go"""
    o = []; fork, spear, sica = k == 'retiarius', k == 'hoplomachus', k == 'thraex'; hh = SHIELD.get(k, (.3, .3))[1]; kn = kneeling(); fin = body(Take(kn.P[:1], kn.R[:1], SK))  # the feet stay where they are when the hips come up
    def pose(F, sag):
        """the kneeling body, F times; sag: how heavily he hangs on the shield"""
        q = Take(np.repeat(kn.P[:1], F, 0), np.repeat(kn.R[:1], F, 0), SK); lift = .10 if big(k) else .12 if fork or spear else .035
        q.P += cols(-.0, lift - .025 * sag, .05 + .02 * sag); m = Move(q); m.g = guard(k); twist(m, -6, (-15 if lift else -4) + 7 * sag, 0, hips=.2); return Take(m.P, m.R, SK)
    def arms(m, kw, kc, sag, set_=None):
        F = m.F; z0 = .60 if big(k) else .55
        n = unit(cols(.03, (.07 if big(k) else .12) + .05 * sag, 1)); up = unit(tile(Y, F) - n * dot(tile(Y, F), n)); c = cols(.08, .014, z0) + up * hh  # the rim is the fixed point, the plate tips over it
        if spear: J = m.J; n = unit(cols(.10, .30, 1)); c = J[:, ID['calf_l']] + cols(-.04, .13, .13)  # a small round shield stands on the knee
        L = sum(SK.arm); sh = m.J[:, ID['upperarm_r']]
        if fork: W, A = cols(-.16, .57, .40), cols(.05, 1, .10)
        elif spear: W, A = cols(-.40, .80 - .01 * sag, .26), cols(.03, 1, .14)
        else: W, A = sh + cols(-.12, -.44, .10), cols(.05, -.42, 1)
        limbs(m, kw, kc, W, A, c, n, up=up, pole=(-.8, -.5, -.6), elbow=(.8, -.7, -.5), far=mix(m.g['far'], .40, kw) if fork else None)
    t = np.arange(int(round(1.3 * FPS)) + 1) / FPS; F = len(t); sag = ramp(t, .70, 1.0) * 1.0 + .5 * bump(t, .72, .92, .94, 1.28); src = person('x', 'Male2_A7_Crouch', 36, 96, mirror=True); w = src.at if hasattr(src, 'at') else None; end = pose(F, sag); body_ = Take(src.P.copy(), src.R.copy(), SK).at(warp(t, (0, 6), (.30, 16), (.62, 30), (.90, 44), (1.3, 58))); e = ramp(t, .35, .95); d = (kn.P[0] - body_.P[-1]) * [1, 0, 1]; body_.P += d
    q = Take(lerp(body_.P, end.P, e), slerp(body_.R, end.R, e), SK); m = between(k, q, ramp(t, 0, .50)); a = m.a; kf = [ramp(t, .0, .33), ramp(t, .02, .36)]  # his legs give way: whatever step he was in, both feet skim the sand to their places while he drops
    for i in range(2): m.ball[:, i] = lerp(a.ball[:, i], tile(fin.ball[0, i], F), kf[i]); m.yaw[:, i] = a.yaw[:, i] + np.angle(np.exp(1j * (fin.yaw[0, i] - a.yaw[:, i]))) * kf[i]; m.pitch[:, i] = mix(a.pitch[:, i], fin.pitch[0, i], kf[i]); m.ball[:, i, 1] += (.02, .05)[i] * np.sin(np.pi * kf[i])
    drop = knock(t, .60, .10, 0, .30, .0); m.P[:, 1] -= .02 * drop; twist(m, 0, 6 * drop, 0, hips=0); above(m); look(m, .55 - .25 * sag, (0, .6, 3)); m.legs(); above(m, 1); m.legs(); m.on[:] = True; m.on[:, 0] = t > .34; m.on[:, 1] = t > .37; arms(m, ramp(t, .0 if fork or spear else .10, 1.05 if fork or spear else .85), ramp(t, .05, .62), sag); o.append(m.done(f'{k}/kneelDown', raw=1))
    F = 84; x = 2 * np.pi * np.arange(F) / F; sag = 1 + .30 * np.sin(2 * x) + .15 * np.sin(x + 1); m = between(k, pose(F, sag), np.ones(F)); m.mode = 'wrap'; m.ball[:], m.yaw[:], m.pitch[:] = fin.ball[:1], fin.yaw[:1], fin.pitch[:1]; twist(m, 1.5 * np.sin(x), 0, 1.5 * np.sin(x + .8), hips=0); above(m, 2); look(m, .30, (0, .6, 3)); m.legs(); m.on[:] = True; arms(m, np.ones(F), np.ones(F), sag); o.append(m.done(f'{k}/kneel', True, raw=1)); return o
def rises():
    """up from the knee: the breast goes forward over the front foot, the hand pushes on the knee, the hips follow, he straightens, sways and draws the feet together. Begins on all/kneel, ends on people/tired"""
    kn = kneeling(); T1 = 1.75; t = np.arange(int(round(T1 * FPS)) + 1) / FPS; F = len(t); f0 = body(Take(kn.P[:1], kn.R[:1], SK)); s = source('Male2_D13_CrouchToReady', True); g = dict(feet=(f0.ball[0, 0, 0] / U, f0.ball[0, 0, 2] / U, f0.ball[0, 1, 0] / U, f0.ball[0, 1, 2] / U)); q = aligned(s, 34, g).at(warp(t, (0, 24), (.34, 31), (.62, 37), (.92, 44), (1.20, 53), (1.45, 60), (T1, 66))); j = 1 - ramp(t, 0, .38); e = person('x', '113_21', 60, 66, still=True)
    twb = lambda m: [m.R.__setitem__((slice(None), i), ypr(0, 17 * w_, 0) @ m.R[:, i]) for i, w_ in ((0, .25), (1, .5), (2, .8), (3, 1))]; twb(e); z = ramp(t, 1.02, 1.60); P = lerp(q.P, tile(kn.P[0], F), j); R = slerp(q.R, np.repeat(kn.R[:1], F, 0), j); P = lerp(P, tile(e.P[0], F), z); R = slerp(R, np.repeat(e.R[:1], F, 0), z); m = body(Take(P, R, SK)); m.g = g; m.src = Take(P, R, SK)
    lean = bump(t, .02, .36, .62, 1.05); m.P += cols(.02 * lean, -.035 * bump(t, .10, .32, .36, .60) - .018 * bump(t, 1.36, 1.50, 1.52, 1.75), .10 * lean + .05 * bump(t, .6, .9, 1.0, 1.4)); twist(m, 0, 15 * lean, 5 * lean, hips=.3); ends = [e.ball[0, i] for i in (0, 1)]; ye = [e.yaw[0, i] for i in (0, 1)]
    mid = np.array([ends[1][0], SK.rest['ball_l'][1], ends[1][2]]); up = [ramp(t, 1.24, 1.52), ramp(t, .70, 1.06)]; hi = [.035, .075]
    for i in range(2): m.ball[:, i] = lerp(tile(f0.ball[0, i], F), tile(ends[i], F), up[i]); m.ball[:, i, 1] = np.maximum(m.ball[:, i, 1], SK.rest['ball_l'][1]) + hi[i] * np.sin(np.pi * up[i]); m.yaw[:, i] = f0.yaw[0, i] + np.angle(np.exp(1j * (ye[i] - f0.yaw[0, i]))) * up[i]; m.pitch[:, i] = mix(f0.pitch[0, i], e.pitch[0, i], up[i] if i == 0 else ramp(t, .74, 1.02)); m.knee[:, i] = lerp(tile(f0.knee[0, i], F), tile(e.knee[0, i], F), ramp(t, .5, 1.1))
    m.pitch[:, 1] += 12 * D * bump(t, .3, .6, .66, .9); m.air = 95; above(m, 1.5, FLESH[:4] + [('calf_l', .062), ('calf_r', .080)]); look(m, .35 + .3 * ramp(t, .5, 1.2), (0, .9, 3)); m.legs(); m.on[:, 0] = (t < 1.24) | (t > 1.52); m.on[:, 1] = (t < .70) | (t > 1.06)
    # arms: the left hand on the raised knee until the elbow is straight, the right one swings forward for balance
    hand = ramp(t, .0, .20) * (1 - ramp(t, .86, 1.22)); own = m.R.copy(); hold(m, wr=(-.12, -.90, .16), er=(-.7, 0, -.8), breast=.1); hold(m, hl=(.08, -.62, .52), el=(.8, -.4, -.5), breast=.1); hang_ = m.R.copy(); J = m.J; sh = J[:, ID['upperarm_l']]; kneeP = J[:, ID['calf_l']] + cols(.01, .085, -.055)
    m.arm('l', kneeP, tile((1, .1, -.5), F), lambda f_, n_: frames(X, -Y, f_ * .3 + cols(0, -.25, 1), cols(-.2, -1, -.1)), calm=1.2); push = m.R.copy(); m.R = own; k1 = 1 - ramp(t, 0, .25)
    for b in ('clavicle', 'upperarm', 'lowerarm', 'hand'): i = ID[b + '_l']; far_ = np.repeat(e.R[:1, i], F, 0); rest_ = slerp(hang_[:, i], far_, ramp(t, .9, 1.55)); m.R[:, i] = slerp(rest_, push[:, i], hand)
    for b in ('clavicle', 'upperarm', 'lowerarm', 'hand'): i = ID[b + '_r']; m.R[:, i] = axis(X, -24 * D * bump(t, .25, .62, .75, 1.2) * (b != 'clavicle')) @ slerp(hang_[:, i], np.repeat(e.R[:1, i], F, 0), ramp(t, .9, 1.55))
    m.curl[:] = .4; return [m.done('all/rise', raw=1)]

# ---- the guard of a man with a bad leg, and of one who is spent
def bases(k):
    o = []; g = guard(k)
    m = idle(k, 'limp', '140_07', 20, 250, amp=1.2, rate=.8); m.P += np.array([-.05, -.03, -.10]); twist(m, -4, 11, 5); m.pitch[:, 0] = 24 * D; m.ball[:, 0, 2] -= .13; m.yaw[:, 0] += 8 * D; f = np.sin(m.t * 2 * np.pi * 2 / (m.F / FPS)); m.pitch[:, 0] += 5 * D * f; m.gaze(k=.75); m.legs(); dress(m, c=tile((.01, -.09, -.01), m.F), own=.3, follow=.7); o.append(m)
    m = idle(k, 'spent', '140_06', 300, 500, amp=1.4); n = max(1, round(m.F / FPS / 1.5)); b = np.sin(m.t * 2 * np.pi * n / (m.F / FPS)); m.P[:, 1] += -.012 + .006 * b; twist(m, -3, 11 + 2.6 * b, 1.5); m.gaze(k=.55, down=13); m.legs(); drop = -.19 if big(k) else -.26; dress(m, c=cols(.05, drop + .012 * b, -.05), n=cols(.16, .16, 0) if big(k) else cols(.2, .3, 0), w=tile(g['w'], m.F) + rest_of(m)['r'] * .7 + cols(-.02, -.13 + .01 * b, -.02), aim=unit(tile(g['aim'], m.F) + (np.array([-.05, -.55, 0]) if k not in ('retiarius',) else np.array([0, -.42, 0])))); o.append(m)
    # walks of the two
    armour = arms_of(k); w_ = walk(f'{k}/limpwalk', '105_24', 226, 272, 4, mirror=True); o.append(hold(w_, **armour, swing=.25)); w_ = walk(f'{k}/spentwalk', '105_10', 133, 206); s = np.sin(w_.t * 2 * np.pi * 2 / (w_.F / FPS)); twist(w_, 0, 13 + 1.5 * s, 0, hips=0); nod(w_, 0, 10); o.append(hold(w_, **{**armour, **({} if k == 'retiarius' else dict(c=(.24, -.45 if big(k) else -.42, .32)))}, swing=.3)); return o
def arms_of(k):
    """shield and weapon of a man who walks, as in carry of moves.py"""
    fork = k in ('retiarius', 'hoplomachus'); a = dict(far=None, hl=(.16, -.93, .12), pl=(-1, 0, .1), fl=(0, -1, .15)) if k == 'retiarius' else dict(c=(.21, -.38 if big(k) else -.30, .29), n=(.72, .02, .70), el=(.7, -.6, -.5)); return {**a, **(dict(wr=(-.22, -.86, .16), aim=(-.1, -.72, .7), slant=SHAFT[k]) if not fork else dict(wr=(-.30, -.62, .30), aim=(-.02, 1, .10), slant=14, er=(-.6, -.6, -.7)))}

# ---- the end. The beaten man kneels an arm's length ahead; one short stroke down behind the collar bone
def deathblow(k):
    fork, spear = k == 'retiarius', k == 'hoplomachus'; m = rider(k, 'Male2_E3_CrossLeft', True, ((0, 8), (.75, 13), (1.05, 24), (1.35, 26), (2.4, 60)), 2.4, .4); t = m.t; u = ramp(t, .1, .70) * (1 - ramp(t, .80, 1.05)); e = ramp(t, .80, 1.05) * (1 - ramp(t, 1.45, 1.95)); stepping(m, (0, .20, .48, 0, .10), (0, 1.75, 2.0, 0, -.10)); m.P += cols(0, .02 * u - .07 * e, .03 * u + .10 * e); twist(m, -8 * u + 16 * e, -3 * u + 13 * e, 0); m.pitch[:, 1] = np.maximum(m.pitch[:, 1], 24 * D * e); L = sum(SK.arm)
    mark = np.array([-.03, .93, 1.36 if fork else 1.26 if spear else .78]) * [1, U, 1]; reach = .06 if not (fork or spear) else .10; G = tile(m.g['w'], m.F) + rest_of(m)['r'] * .7
    if fork: top, a1 = np.array([-.20, 1.12, -.02]), unit(np.array([.14, -.12, 1.])); a2 = unit(np.array([.10, -.20, 1.])); hit = mark - a2 * 1.42
    elif spear: top, a1 = np.array([-.34, 1.50, -.02]), unit(np.array([.18, -.20, 1.])); a2 = unit(np.array([.14, -.36, 1.])); hit = mark - a2 * 1.16
    else: top, a1 = np.array([-.32, 1.46, .0]), unit(np.array([.16, -.22, 1.])); a2 = unit(np.array([.10, -.62, .78])); hit = mark - a2 * .50
    W = lerp(lerp(G, tile(top * [1, U, 1], m.F), ramp(t, .1, .62)), tile(hit, m.F), ramp(t, .80, 1.05)); W = lerp(W, G, ramp(t, 1.40, 2.25)); A = lerp(lerp(tile(unit(np.array(m.g['aim'], float)), m.F), tile(a1, m.F), ramp(t, .12, .62)), tile(a2, m.F), ramp(t, .72, 1.0)); A = unit(lerp(A, tile(unit(np.array(m.g['aim'], float)), m.F), ramp(t, 1.45, 2.3)))
    return finish(m, 'deathblow', c=cols(.13 * np.maximum(u, e), -.16 * np.maximum(u, e), -.05 * np.maximum(u, e)), n=cols(.30 * np.maximum(u, e), 0, 0), w=W - G, aim=A, far=-.10 * np.maximum(u, e), pole=(-1, -.1 if not (fork or spear) else -.5, -.35), at=(0, 1.05, .9 * 1.6), gaze=1, down=0, hit=1.05, ready=.70, by=.2, free=2.1, mark=[round(float(v), 2) for v in mark], aim_='down')
def extra(kind):
    """every new move of a type"""
    o = hits(kind) + fails(kind) + voids(kind) + shields(kind) + downs(kind) + presses(kind) + kneels(kind) + bases(kind) + [deathblow(kind)]
    if kind == 'retiarius': o += net()
    if kind == 'secutor': o += caught()
    for m in o:
        if 'aim_' in m.meta: m.meta['aim'] = m.meta.pop('aim_')
    return o
# ---- the net. It hangs from the right hand, the trident stands in the left: its place is written where others have the shield (z along the shaft)
def in_left(m, hand, aim, pole=(.8, -.8, -.1)):
    """the trident in the left hand alone"""
    F = m.F; d = unit(row(aim, F)); a = m.shoulder('l', row(hand, F)); m.arm('l', row(hand, F), row(pole, F), lambda f, n: grasp(f, n, d, 1, 24 * D, None, m.mode == 'wrap'), .55, calm=1.8); H = m.R[:, ID['hand_l']]; y = unit(-H[..., 1] - d * dot(-H[..., 1], d)); m.S = np.stack([np.cross(y, d), y, d], -1); m.c = m.J[:, ID['hand_l']]; m.curl[:, 0] = 1
def handing(m, w, hand, aim, k):
    """from the grip of the guard with both hands (0) to the one with the trident in the left alone (1)"""
    a = stance('retiarius', m.F); d = a.W0[:, 2]; m.arm('r', lerp(tile(a.w0, m.F), w, k), lerp(tile(m.g['pole'], m.F), row((-1, -.4, .3), m.F), k)); in_left(m, lerp(tile(_g['retiarius'].J[0, ID['hand_l']], m.F), row(hand, m.F), k), unit(lerp(tile(d, m.F), unit(row(aim, m.F)), k)), lerp(tile((.75, -.8, .15), m.F), row((.8, -.3, -.4), m.F), k)); z = m.S[..., 2]; y = a.W0[:, 1]; y = unit(y - z * dot(y, z)); m.W = np.stack([np.cross(y, z), y, z], -1); m.grip = m.c  # so that the shaft is where the guard has it when both hands close on it again
def net():
    k = 'retiarius'; o = []; m = rider(k, '141_11', False, ((0, 112), (.34, 122), (.66, 134), (1.0, 141), (1.7, 150)), 1.7, .55); t = m.t; u = bump(t, .02, .30, .38, .60); e = ramp(t, .44, .66) * (1 - ramp(t, .86, 1.35)); stepping(m, (0, .40, .66, 0, .22), (0, 1.15, 1.4, 0, -.22)); m.P += cols(0, -.02 * u - .03 * e, -.06 * u + .14 * e); twist(m, -20 * u + 30 * e, 2 * u + 9 * e, -3 * u); m.pitch[:, 1] = np.maximum(m.pitch[:, 1], 30 * D * e); m.gaze(); m.legs(); g = m.g
    w = keys(t, (0, (-.40, .92, .02)), (.30, (-.62, 1.10, -.34)), (.50, (-.62, 1.50, .02)), (.66, (-.14, 1.46, .66)), (.86, (.10, 1.12, .60)), (1.3, (-.28, .92, .22)), (1.7, (-.34, .90, .10))); handing(m, w * [1, U, 1], tile((.30, 1.02, .34), m.F) + cols(.05 * u, .03 * u, -.05 * u + .10 * e), (.02, .62, 1), ramp(t, 0, .40) * (1 - ramp(t, 1.15, 1.68))); m.curl[:, 1] = np.where((t > .64) & (t < .9), .05, .85); o.append(m.done(f'{k}/netCast', hit=.66, ready=.34, by=.2, free=1.2, aim='net', trident='left', whoosh=.52, speed=6))
    m = rider(k, 'Male2_E3_CrossLeft', True, ((0, 2), (1.8, 8)), 1.8, .1); t = m.t; ph = np.where(t < .85, t / .85, (t - .85) / .95); a = ramp(ph, 0, .38) * (1 - ramp(ph, .42, .95)); q = ramp(ph, .40, .80) * (1 - ramp(ph, .84, 1.0)); stepping(m); m.P += cols(0, -.03 * q, .05 * a - .07 * q); twist(m, 16 * a - 16 * q, 9 * a - 5 * q, 0); m.gaze(at=(0, .3, 3), k=.6); m.legs(); w = tile((-.34, .90, .10), m.F) + cols(.26 * a - .06 * q, .02 * a + .06 * q, .50 * a - .30 * q); handing(m, w * [1, U, 1], (.30, 1.02, .34), (.02, .62, 1), ramp(t, 0, .22) * (1 - ramp(t, 1.45, 1.8))); m.curl[:, 1] = np.where((ph > .05) & (ph < .33), .35, 1); o.append(m.done(f'{k}/netHaul', free=1.6, aim='haul', trident='left')); return o
def caught():
    """under the net: the cords hold arms and shield, he turns and lifts it off his helmet; then he cuts and throws it off"""
    k = 'secutor'; o = []; m = idle(k, 'caught', '140_07', 20, 116, amp=1.5); T0 = m.F / FPS; ph = lambda n, q=0: np.sin(2 * np.pi * n * m.t / T0 + q)
    # he tears at the cords: a jerk every third of a second, to and fro, no two alike; fast into it, slowly out of it. The shield goes first, the back a moment later
    n = max(4, 2 * int(round(T0 / .36 / 2))); size = (1, .75, 1.15, .6, .95, 1.1, .7, 1.05)
    def jerks(late=0.):
        x = np.zeros(m.F)
        for i in range(n): u = (m.t / T0 * n - i - late + n / 2) % n - n / 2; x += (-1) ** i * size[i % 8] * np.where(u < 0, ease(1 + u / .35), 1 - ease(u / .85)) * (u > -.35)
        return gaussian_filter1d(x, .7, mode='wrap')
    j, l = jerks(), jerks(.18); c, d = ph(2, .4), ph(1); m.P = m.P + cols(.05 * l, -.06 - .025 * np.abs(j) + .015 * c, .03 * d); twist(m, 17 * l + 4 * d, 14 + 8 * c + 4 * np.abs(j), 6 * l); nod(m, -9 * j + 6 * c, 9 * d, 5 * j); m.legs(); g = m.g
    dress(m, c=cols(.07 * j, .09 + .05 * np.abs(j), -.05 + .07 * np.maximum(j, 0)), n=cols(.30 * j, -.22 + .14 * c, 0), w=tile(g['w'], m.F) + rest_of(m)['r'] * .8 + cols(.05 - .09 * l, .12 + .10 * np.abs(l), .04 + .06 * l), aim=unit(tile((.05, .75, .7), m.F) + cols(.35 * l, .2 * c, 0)), own=.3); o.append(m)
    m = rider(k, 'Male2_E12_BackfistRight', True, ((0, 10), (.3, 17), (.62, 26), (1.4, 58)), 1.4, .4); t = m.t; u = bump(t, 0, .26, .34, .6); e = ramp(t, .40, .68) * (1 - ramp(t, .84, 1.34)); stepping(m, (1, .36, .60, 0, -.12), (1, .95, 1.15, 0, .12)); m.P += cols(0, -.07 * u, -.05 * e); twist(m, 10 * u - 24 * e, 16 * u - 7 * e, 0); o.append(finish(m, 'tearFree', c=cols(-.05 * u + .14 * e, .05 * u + .12 * e, -.09 * u + .02 * e), n=cols(.35 * e, -.3 * u - .15 * e, 0), w=cols(.10 * u - .16 * e, .10 * u + .42 * e, .10 * u + .12 * e), aim=to(m, np.maximum(u, e), (.1, 1, .5)), pole=(-1, -.2, -.3), hit=.66, ready=.34, free=1.1, aim_='net')); return o

# ---- all: the blow that ends it, taken on one knee. No struggle: he stiffens, sinks forward and lies on his face
def kneeling():
    """the first picture of all/kneel, on the same spot"""
    t = load('Male2_A7_Crouch', SK).mirror().cut(88, 94); t = t.turn(-np.median(yaw_of(t.bone('pelvis')))); J = t.J; q = (J[0, ID['ball_l']] + J[0, ID['ball_r']]) / 2; return t.move(-q[0], -q[2])
def limp_arms(m, k):
    """hanging arms (1) that go over into the recorded ones (0)"""
    o = m.R.copy(); hold(m, wr=(-.12, -.90, .16), er=(-.7, 0, -.8), breast=.1); hold(m, hl=(.08, -.62, .52), el=(.8, -.4, -.5), breast=.1)
    for q in 'lr':
        for b in ('clavicle', 'upperarm', 'lowerarm', 'hand'): i = ID[f'{b}_{q}']; m.R[:, i] = slerp(o[:, i], m.R[:, i], k)
    m.curl[:] = .35 + .1 * np.asarray(k)[:, None]
def shared():
    """moves that need no type: the beaten man's end, and the referee"""
    o = rises(); kn = kneeling(); r = load('140_01', SK); r = r.turn(-yaw_of(r.R[80:86, 0]).mean()); d = kn.P[0] - r.P[86]; r = r.move(d[0], d[2]); t = np.arange(61) / FPS; q = r.at(warp(t, (0, 88), (.30, 86), (.62, 76), (.88, 62), (1.08, 52), (1.4, 44), (2.0, 40))); a = ramp(t, .10, .62); q = Take(lerp(np.repeat(kn.P[:1], 61, 0), q.P, a), slerp(np.repeat(kn.R[:1], 61, 0), q.R, a), SK); m = body(q); m.src = q; m.knee[..., 1] -= 2.2 * ramp(t, .5, .9)[:, None]; m.air = 95; m.on[:] = False; m.ball[..., 1] = np.maximum(m.ball[..., 1], SK.rest['ball_l'][1])
    jolt_ = knock(t, 0, .07, .06, .40, 0); twist(m, 0, -7 * jolt_, 0, hips=0); nod(m, 0, -12 * jolt_ + 14 * ramp(t, .22, .45) * (1 - ramp(t, .85, 1.1)), 0); flesh = FLESH[:3] + [('head', .115)] + FLESH[4:]; above(m, 1.5, flesh); m.legs(); above(m, 1, flesh); m.legs(); standing(m); limp_arms(m, 1 - ramp(t, .30, .75)); o.append(m.done('all/takeblow', meet=.0, land=[1.0], aim=None, raw=1))
    e = Move(Take(np.repeat(m.P[-1:], 4, 0), np.repeat(m.R[-1:], 4, 0), SK)); e.curl[:] = .35; o.append(e.done('all/lieface', raw=1))
    # -- the referee
    R_ = 'referee/'; st = dict(slant=14); W0, A0, E0 = (-.20, -.66, .44), (-.02, -.42, 1), (-.8, -.5, -.6); W1, A1, E1 = (-.10, -.12, .86), (.92, .08, .5), (-.9, -.5, -.3); H0, H1 = (.16, -.88, .20), (.34, -.02, .66); mixv = lambda a, b, k: lerp(tile(a, len(k)), tile(b, len(k)), k)
    def walking(n, src, mir, pts, end, gaze_=(0, 1.35, 2)):
        """a recorded walk with its way taken out into the path of the root"""
        s = load(src, SK); s = s.mirror() if mir else s; t = np.arange(int(round(end * FPS)) + 1) / FPS; f = warp(t, *pts); dd = s.P[int(max(f))] - s.P[int(min(f))]; s = s.turn(-np.arctan2(dd[0], dd[2])); m = Move(s.at(f)); m.plant(); J = m.ball; mid = lambda i: J[i].mean(0); a, b = mid(0), mid(-1); p = gaussian_filter1d(m.P[:, [0, 2]], 5, axis=0, mode='nearest'); w = ramp(t, 0, t[-1])[:, None]; p = p + (a[[0, 2]] - p[0]) * (1 - w) + (b[[0, 2]] - p[-1]) * w; m.path = p - a[[0, 2]]
        for v in (m.P, m.ball[:, 0], m.ball[:, 1]): v[:, 0] -= p[:, 0]; v[:, 2] -= p[:, 1]
        m.gaze(gaze_, .7, 4); m.legs(); m.src = Take(m.P.copy(), m.R.copy(), SK); note_path(m); return m
    m = walking('stepIn', 'Male2_D2_WalkToReady', True, ((0, 64), (.85, 91), (1.35, 108)), 1.35); t = m.t; k = ramp(t, .12, .62); up = bump(t, .10, .34, .40, .62); m.P[:, 1] -= .03 * ramp(t, .6, 1.0); m.legs(); o.append(hold(m, wr=mixv(W0, W1, k) + cols(-.10 * up, .10 * up, .06 * up), aim=mixv(A0, A1, k) + cols(-.1 * up, .5 * up, 0), er=mixv(E0, E1, k), hl=mixv(H0, H1, k), pl=mixv((-1, 0, .1), (0, 0, 1), k), fl=mixv((0, -1, .15), (0, 1, .2), k), el=mixv((.6, -.7, -.5), (.9, -.6, 0), k), **st).done(R_ + 'stepIn', meet=.62, free=1.1))
    m = person(R_ + 'resume', '77_02', 10, 52, still=True, feet=(.18, .20, 6, -.18, -.18, -32), gaze=((0, 1.35, 3), .7, 4))
    t = m.t; g = dict(feet=(.18 / U, .20 / U, -.18 / U, -.18 / U), toes=(6, -32)); m.g = g; road(m, (0, 0, 0), (.30, 0, 0), (.95, 0, -.45), (t[-1], 0, -.45)); stepping(m, (0, .28, .56, -.04, -.55), (1, .58, .90, .03, -.36)); m.meta.pop('path', 0); m.P[:, 1] -= .05 * (1 - ramp(t, .3, .9)); m.P[:, 2] += -.05 * bump(t, .15, .35, .5, .8); up = ramp(t, .0, .38); dn = ramp(t, .44, .80); m.legs(); note_path(m)
    WU, AU, EU = (-.18, .80, .34), (.04, 1, .2), (-1, -.2, .1); w = lerp(mixv(W1, WU, up), tile(W0, m.F), dn) + cols(0, 0, .30 * 4 * dn * (1 - dn)); A = lerp(mixv(A1, AU, up), tile(A0, m.F), dn) + cols(0, 0, .5 * 4 * dn * (1 - dn)); o.append(hold(m, wr=w, aim=A, er=lerp(mixv(E1, EU, up), tile(E0, m.F), dn), hl=mixv(H1, H0, ramp(t, .1, .6)), pl=mixv((0, 0, 1), (-1, 0, .1), ramp(t, .1, .6)), fl=mixv((0, 1, .2), (0, -1, .15), ramp(t, .1, .6)), el=mixv((.9, -.6, 0), (.6, -.7, -.5), ramp(t, .1, .6)), **st).done(R_ + 'resume', hit=.64, free=1.0))
    m = person(R_ + 'holdBack', '113_21', 60, 310, 25, still=True, feet=(.13, .27, 4, -.16, -.26, -42), gaze=((0, 1.5, 1.2), .7, 2)); m.P[:, 1] -= .06; m.P[:, 2] += .05; twist(m, -14, 8, 0, hips=.4); m.gaze((0, 1.5, 1.2), .7, 2); m.legs(); o.append(hold(m, wr=(-.42, -.62, .10), aim=(-.75, -.12, .65), er=(-.8, -.5, -.6), hl=(.10, -.02, .93), pl=(0, .15, 1), fl=(0, 1, .12), el=(.9, -.7, 0), **st)); return o
