"""Cuts of the thraex (sica), the retiarius (trident) and the hoplomachus (spear). `cuts(C)` adds them to the dict C under 'kind/line'.
Hips, back and head begin with a recorded blow (`rider`); the great turn of the body, the arm and the weapon are laid on top as poses: guard, drawn back, on the way,
hit, carried through, home. The one-handed cuts are poses of the seven joints of the arm (`Arm`), so nothing between them can leave what an arm can do; `fit` found them from where fist, point
and edge have to be. The trident is led by the right fist and the direction of the shaft (`Track`). The speed of the point at the hit is given, so a cut is one sweep and never stops at a pose.
Everything about timing and paths is S: a reading of the weapons, no source describes a single cut. The end of each cut lies near the drawn-back pose of its partner
(cutR and cutL, cutD and cutU); `flow` is the second in the wind-up at which a man comes in from there."""
from scipy.interpolate import PchipInterpolator
from moves_react import *

TIP = dict(thraex=.384, hoplomachus=1.26, retiarius=1.46)  # from the fist to the point, metres, as in real_gear.json

# ---- one smooth run of the weapon through poses
class Track:
    """poses: dicts with w (wrist from the right shoulder, metres), a (direction of the weapon) and any other numbers; at: the second, or None for a pose that is only passed; v: speed of the point there, m/s.
    The way is measured along the path of the point, so v at the hit is what the point really has against the shoulder."""
    def __init__(s, kind, t, poses):
        from scipy.interpolate import Akima1DInterpolator as Curve, CubicHermiteSpline as Pace, PchipInterpolator as Even
        w = np.array([p['w'] for p in poses], float); a = unit(np.array([p['a'] for p in poses], float)); q = w + a * TIP[kind]; fine = np.linspace(0, len(w) - 1, 40 * (len(w) - 1) + 1); n = np.arange(len(w))
        c = Curve(n, q)(fine); u = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(c, axis=0), axis=1), 1e-4))][::40]; k = [i for i, p in enumerate(poses) if p.get('at') is not None]
        tk = np.array([poses[i]['at'] for i in k]); vk = np.array([poses[i].get('v', 0) for i in k], float); gap = np.diff(u[k]) / np.diff(tk)
        for i in range(len(k)): vk[i] = min([vk[i]] + [3 * gap[j] for j in (i - 1, i) if 0 <= j < len(gap)])  # never backwards on the way
        s.v = dict(zip(k, vk)); x = np.clip(Pace(tk, u[k], vk)(np.clip(t, tk[0], tk[-1])), 0, u[-1]); s.w = Curve(u, w)(x); s.a = unit(Curve(u, a)(x)); s.x = x; s.u = u; s.even = lambda name, d: Even(u, np.array([p.get(name, d) for p in poses], float))(x)
JOINT = ('a', 'b', 'c', 'flex', 'roll', 'side', 'thumb')
def turns(q, Rc):
    """An arm by its joints, degrees: a b c the upper arm against the breast (a turn vector on the T-pose), flex of the elbow, roll of the forearm, wrist to its back (+) or palm, wrist to the thumb (+) or the little finger.
    Poses given like this can be mixed freely and stay human; a hand led by places and directions can not. Gives the turns of upper arm, forearm without its roll, and hand."""
    q = q * D; U_ = Rc @ Rot.from_rotvec(q[:, :3]).as_matrix(); fore = U_ @ axis(Y, q[:, 3]); return U_, fore, fore @ axis(X, q[:, 4]) @ axis(Z, -q[:, 5]) @ axis(Y, q[:, 6])
def held(H, slant):
    """blade and leading edge of a weapon that lies aslant in the fist"""
    c, z = np.cos(slant * D)[..., None], np.sin(slant * D)[..., None]; return app(H, c * Z - z * X), app(H, -c * X - z * Z)
def joints_of(m, i=0):
    """the joints of the right arm in a clip that stands, for the first and last pose"""
    U_, L, H = (m.R[i, ID[f'{n}_r']] for n in ('upperarm', 'lowerarm', 'hand')); C = m.R[i, ID['spine_03']]; f = -(U_.T @ L[:, 0]); fl = np.arctan2(f[2], -f[0]); fore = U_ @ axis(Y, np.array([fl]))[0]; e = Rot.from_matrix(fore.T @ H).as_euler('XZY'); d = H.T @ m.W[i, :, 2]; return np.r_[Rot.from_matrix(C.T @ U_).as_rotvec(), fl, e[0], -e[1], e[2]] / D, np.degrees(np.arctan2(-d[0], d[2]))
def spline(t, at, q, v):
    from scipy.interpolate import CubicHermiteSpline
    return CubicHermiteSpline(at, q, v)(np.clip(t, at[0], at[-1]))

def still(kind):
    """the right arm of the guard, as every clip has it: joints, slant of the haft"""
    if kind not in _s: g = guard(kind); m = fighter(kind, source('Male2_E3_CrossLeft', True).cut(0, 4), legs=0); m.gaze(); m.legs(); m.weapon(tile(g['w'], 4), tile(g['aim'], 4), None, g['pole'], SHAFT[kind]); _s[kind] = joints_of(m)
    return _s[kind]
_s = {}
SLANT = 10.  # S  degrees by which the haft lies aslant in the fist while he cuts
class Arm:
    """the right arm through its poses: guard, drawn back (at rest), hit (in full flight), carried through (caught), on the way home, guard. at: seconds of the four in the middle, keys: their joints in degrees, fly: degrees a second at the hit"""
    def __init__(s, kind, at, end, keys, fly):
        q0, sl = still(kind); s.q0 = q0; k = np.asarray(keys, float); at = np.r_[0, at, end - .03]; Q = np.concatenate([q0[None], k, q0[None]]); V = np.zeros_like(Q); V[3 - 1] = np.asarray(fly, float); i = 4; V[i] = (Q[i + 1] - Q[i - 1]) / (at[i + 1] - at[i - 1]); s.sl = lambda t: sl + (SLANT - sl) * bump(t, 0, at[1] * .8, at[3], at[5]); s.q = lambda t: spline(t, at, Q, V)
def put(m, q, slant):
    """sets the arm; the shoulder blade goes along with the hand"""
    R = m.R; ids = [ID[f'{n}_r'] for n in ('upperarm', 'lowerarm', 'hand')]; U_, fore, H = turns(q, R[:, ID['spine_03']]); wr = m.J[:, ids[0]] + app(U_, SK.off[ids[1]]) + app(fore, SK.off[ids[2]]); m.shoulder('r', wr); R[:, ids[0]] = U_; R[:, ids[1]] = fore @ axis(X, q[:, 4] * D * .55); R[:, ids[2]] = H
    d, _ = held(H, slant); y = unit(-H[..., 1] - d * dot(-H[..., 1], d)); m.W = np.stack([np.cross(y, d), y, d], -1); m.curl[:, 1] = 1; m.grip = m.J[:, ids[2]] + app(H, np.array([-.085, -.026, 0]))

def trunk(kind, src, ready, hit, end, turn, hips, steps, amp=.45, share=.38, lag=.022, face=None, gaze=1., heel=20):
    """the man without his arms. src: (take, mirror, start, peak, back) as in strike(). turn: (second, heading, bend, lean) of the breast in degrees, against the guard; share: the part of it that the hips take, lag: seconds by which the breast follows them.
    hips: (second, left, up, forward) metres. steps: see stepping(). face: (second, heading, bend) of the head."""
    take, mirror, start, peak, back = src; m = rider(kind, take, mirror, ((0, max(0, start - 4)), (ready, start + .4), (hit, peak), (hit + .12, peak + 2.6), (end, back)), end, amp=amp); t = m.t; tr = run(t, *[(q[0], q[1:]) for q in turn])
    m.P += run(t, *[(q[0], q[1:]) for q in hips]); twist(m, tr[:, 0], tr[:, 1], tr[:, 2], hips=share, lag=lag); stepping(m, *steps); m.pitch[:, 1] = np.maximum(m.pitch[:, 1], heel * D * bump(t, ready * .8, hit, hit + .05, hit + .32) * m.on[:, 1]); m.gaze(at=(0, 1.42, 4), k=.86 * gaze)
    if face: q = run(t, *[(f[0], f[1:]) for f in face]); nod(m, q[:, 0], q[:, 1])
    for q in 'lr': m.R[:, ID[f'clavicle_{q}']] = m.R[:, 3] @ m.blade[q]
    m.legs(); return m
def close(m, name, ready, hit, **meta):
    fist = np.linalg.norm(np.gradient(m.J[:, ID['hand_r']], axis=0), axis=1) * FPS; n = int(round(hit * FPS)); tip = m.grip[n] + m.W[n, :, 2] * TIP[m.kind]; m.meta.update(ready=round(ready, 4), hit=round(hit, 4), by=round(hit - ready, 3), whoosh=round(hit - .11, 3), speed=round(float(fist.max()), 1), line=name.rstrip('2'), reach=round(float(tip[2]), 2), **meta); return m.done(f'{m.kind}/{name}')
def slash(kind, name, src, ready, hit, over, home, end, turn, hips, steps, shield, keys=None, fly=None, goal=None, body=None, **meta):
    """a cut of one hand. over: second at which the arm is caught, home: a second on the way back. keys, fly: see Arm; they were found by fit() from `goal`. shield: (second, c, n)"""
    m = trunk(kind, src, ready, hit, end, turn, hips, steps, **(body or {})); t = m.t; at = (ready, hit, over, home); z = run(t, *[(q[0], (*q[1], *q[2])) for q in shield])
    if FIT is not None and f'{kind}/{name}' in FIT: keys, fly = FIT[f'{kind}/{name}'] = fit(dress(m, c=z[:, :3], n=z[:, 3:]), at, end, goal, keys, fly)
    if keys is None: return None
    A = Arm(kind, at, end, keys, fly); m.joints = A.q(t); m.weapon = lambda *_: put(m, m.joints, A.sl(t)); dress(m, c=z[:, :3], n=z[:, 3:], w=tile(m.g['w'], m.F), aim=tile(m.g['aim'], m.F)); del m.weapon; return close(m, name, ready, hit, **meta)

# ---- what the player sees of it: an eye as src/fight/view.js places it, near enough to choose poses by
WIDE, TALL_ = 1.658, .9325  # half the width and height of the picture at one metre, 86 degrees upright, 16:9
CARRY = np.array([.07, .09, .18])  # S  metres by which view.js carries the hand of a man with a sica to his left, up and forward while the arm is back; the clip leaves room for it
def eye_of(m, at, pitch=-.22):
    """places of the eye and its axes (right, up, ahead) in the clip. at: seconds of drawn back, hit, caught, on the way home"""
    t = m.t; b = np.interp(t, [0, .12, at[0], at[0] + .10, at[2], at[3]], [0, .5, .5, 1, .9, .5]); h = gaussian_filter1d(m.J[:, ID['head']], 1.2, axis=0, mode='nearest'); return h + np.stack([.02 + .09 * b, .08 + .08 * b, .085 + .04 * (t > at[0]) * (t < at[1])], -1), np.array([[-1, 0, 0], [0, np.cos(pitch), -np.sin(pitch)], [0, np.sin(pitch), np.cos(pitch)]])
def spot(e, V, s): return e + (np.array([s[0] * WIDE, s[1] * TALL_, 1]) * s[2]) @ V  # a place in the picture (-1..1 to the right, -1..1 up, metres ahead) as a place in the world
# S  the four places where a cut of the thraex begins and ends, as he sees them: the fist, and where the blade looks (right, up, ahead). The end of one cut is the beginning of its partner, so the two flow
SEEN = dict(right=((.68, -.06, .32), (.34, .90, .10)), left=((-.38, -.36, .43), (-.22, .90, .38)), up=((.32, .34, .34), (.06, .90, .42)), down=((.58, -.34, .42), (.66, -.22, .70)), wide=((.70, -.12, .32), (.25, .70, .60)), hauled=((.66, -.22, .42), (-.25, .84, .48)), risen=((.12, .40, .50), (-.10, .97, -.10)))

FIT = None  # names of the cuts whose arm is to be found again; see the end of the file
LOW, HIGH = np.array([-200, -200, -200, 12, -78, -45, -32.]), np.array([200, 200, 200, 138, 82, 45, 17.])
def fit(m, at, end, goal, keys=None, fly=None, tries=5):
    """Finds the joints at the poses. goal: roll: how the forearm is turned at the four poses, if one of several ways is wanted; ready, over, home: (place of the fist, place of the point), hit: (place of the point, its speed, where the blade looks if that matters). Asked for besides: the edge goes ahead while the blade is fast, every joint stays at ease,
    the blade keeps away from his own head, breast and legs, and nothing jerks."""
    from scipy.optimize import least_squares
    from scipy.interpolate import CubicSpline
    from scipy.spatial.transform import Slerp
    kind = m.kind; L = TIP[kind]; r_ = 60; T_ = np.arange(0, end, 1 / r_); C = Slerp(m.t, Rot.from_matrix(m.R[:, ID['spine_03']]))(T_).as_matrix(); jp = lambda b: CubicSpline(m.t, m.J[:, ID[b]])(T_); J = {b: jp(b) for b in ('pelvis', 'spine_03', 'neck_01', 'head', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'upperarm_l', 'lowerarm_l', 'hand_l')}; sh = CubicSpline(m.t, m.J[:, ID['upperarm_r']])(T_)
    hd = J['head'] + CubicSpline(m.t, app(m.R[:, ID['head']], np.array([0, .09, .03])))(T_); n = [int(round(a * r_)) for a in at]; q0 = still(kind)[0]; aw = lambda v, x: np.maximum(0, x - v); body = [(hd, hd + [0, .02, 0], .24)] + [(J[a], J[b], r) for a, b, r in (('pelvis', 'spine_03', .19), ('spine_03', 'neck_01', .17), ('thigh_l', 'calf_l', .13), ('calf_l', 'foot_l', .10), ('thigh_r', 'calf_r', .12 if kind == 'thraex' else .17), ('upperarm_l', 'lowerarm_l', .10), ('lowerarm_l', 'hand_l', .10))]; back = dict(thraex=.09, hoplomachus=1.045)[kind]
    hw, hh = np.array(SHIELD[kind]) + .03; Sc = CubicSpline(m.t, m.c)(T_); Sr = Slerp(m.t, Rot.from_matrix(m.S))(T_).as_matrix(); line = lambda a, b, k: a[:, None] + (b - a)[:, None] * np.linspace(0, 1, k)[None, :, None]
    fast = slice(n[1] - 4, n[1] + 3); E, V = eye_of(m, at); E = CubicSpline(m.t, E)(T_); goal = dict(goal); back_ = lambda i: CARRY * (i == 0)
    for i, k in ((0, 'ready'), (2, 'over')):
        if isinstance(goal.get(k), str): f, d_ = SEEN[goal[k]]; w_ = spot(E[n[i]], V, f) - back_(i); goal[k] = (w_, w_ + unit(np.array(d_, float) @ V) * L); print(kind, k, 'fist', w_.round(2), 'from the shoulder', np.linalg.norm(w_ - sh[n[i]]).round(2), 'of', round(sum(SK.arm) + .085, 2)) if keys is None or i == 0 else None
    look = kind == 'thraex'; go = np.clip((T_ / at[0] - .25) * 4, 0, 1) * (T_ <= at[0]); add = CARRY * (np.interp(T_, [0, at[0], at[0] + .08], [1, 1, 0]))[:, None]  # the part of the way back in which the hand should be seen
    def picture(p): c = (p - E) @ V.T; z = np.maximum(c[:, 2], .06); return c[:, 0] / z / WIDE, c[:, 1] / z / TALL_, c[:, 2]
    def gap(p, q, a, b): k = np.linspace(0, 1, 9)[None, :, None]; P = p[:, None] + (q - p)[:, None] * k; e = (b - a)[:, None]; u = np.clip(np.sum((P - a[:, None]) * e, -1) / np.sum(e * e, -1), 0, 1); return np.linalg.norm(P - a[:, None] - e * u[..., None], axis=-1).min(1)
    def way(x):
        A = Arm(kind, at, end, x[:28].reshape(4, 7), x[28:] * 10); q = A.q(T_); U_, fore, H = turns(q, C); el = sh + app(U_, SK.off[ID['lowerarm_r']]); wr = el + app(fore, SK.off[ID['hand_r']]); g = wr + app(H, np.array([-.085, -.026, 0])); d, e = held(H, A.sl(T_)); return q, el, wr, g, d, e, g + d * L
    def miss(x):
        q, el, wr, g, d, e, tip = way(x); v = np.gradient(tip, 1 / r_, axis=0); mid = np.gradient(g + d * L * .8, 1 / r_, axis=0); mid = unit(mid - d * dot(mid, d)); sp = np.linalg.norm(v, axis=1); r = []
        for i, k in ((0, 'ready'), (2, 'over'), (3, 'home')):
            if goal.get(k): r += [(g[n[i]] - goal[k][0]) / .05, (unit(tip[n[i]] - g[n[i]]) - unit(np.array(goal[k][1], float) - goal[k][0])) / .28]
        r += [(tip[n[1]] - goal['hit'][0]) / [.02, .03, .025 if kind == 'thraex' else .05], (v[n[1]] - np.array(goal['hit'][1], float)) / 1.2]; r += [(d[n[1]] - unit(np.array(goal['hit'][2], float))) / .22] if len(goal['hit']) > 2 else []; r += [np.array([q[n[i]][4] - a for i, a in enumerate(goal['roll']) if a is not None]) / 12] if 'roll' in goal else []; r.append((1 - np.sum(e[fast] * mid[fast], 1)) * goal.get('edge', 14. if kind == 'thraex' else 7.))  # edge: 20 degrees off cost .3
        r += [(np.maximum(0, LOW - q)[::2, 3:] / 5).ravel(), (np.maximum(0, q - HIGH)[::2, 3:] / 5).ravel()]; u = np.einsum('tji,tj->ti', C, el - sh) / SK.arm[0]; r += [np.maximum(0, u[::2, 1] - .45) / .1, np.maximum(0, -u[::2, 2] - .75) / .06, np.maximum(0, u[::2, 0] - .62) / .06]
        r.append((q[n[0]:n[2]:4, 4:] / [90, 55, 45] * .35).ravel()); r += [aw(gap(g - d * back, tip, a, b), w)[::2] / .02 for a, b, w in body]; r.append(aw(np.linalg.norm(el - hd, axis=1), .2)[::3] / .03); r.append(aw(np.linalg.norm(wr - hd, axis=1), .21)[::3] / .02); r.append(np.maximum(0, np.linalg.norm(wr - sh, axis=1) / sum(SK.arm) - .96)[::2] / .01)
        v = np.einsum('tki,tij->tkj', np.concatenate([line(el, wr, 5), line(wr, g, 2), line(g, tip, 7)], 1) - Sc[:, None], Sr)[::2]; into = np.minimum(np.minimum(hw - np.abs(v[..., 0]), hh - np.abs(v[..., 1])), .07 - np.abs(v[..., 2] + .05 * (v[..., 0] / hw) ** 2)); r.append(np.maximum(0, into).max(1) / .015)  # his own board
        if look:
            a_, b_, c_ = picture(g + add); r += [go * np.maximum(0, np.abs(a_) - .84) / .10, go * np.maximum(0, np.abs(b_) - .80) / .12, go * np.maximum(0, .24 - c_) / .03]; a_, b_, c_ = picture(g + add * .5 + d * L * .55); k_ = (T_ > at[0] + .03) & (T_ < at[1] + .03); r += [k_ * np.maximum(0, np.abs(a_) - .72) / .07, k_ * np.maximum(0, np.abs(b_) - .74) / .10]
            for p_, near_ in ((el, .45), (.5 * (el + wr), .40)): x_ = p_ - E; r.append(np.maximum(0, near_ - np.linalg.norm(x_, axis=1))[n[0]::2] / .04)  # his own arm does not come before his eyes
            r.append(np.maximum(0, el[:, 1] - sh[:, 1] + .02)[n[1]::2] / .05)
        ac = np.diff(q, 2, axis=0)[::2] * r_ ** 2; r.append((ac / 34000 * [1, 1, 1, .8, .6, .8, .8]).ravel()); r.append(np.diff(sp[n[0]:n[1] + 1:3]).clip(None, 0) / 1.); r.append(np.maximum(0, sp[n[1] + 2:] - np.linalg.norm(goal['hit'][1]) * 1.05) / 2.); return np.concatenate([np.ravel(y) for y in r])
    rng = np.random.default_rng(5); best = None; starts = [np.r_[np.ravel(keys), np.ravel(fly) / 10]] if keys is not None else []
    for i in range(tries if keys is None else 1 + tries // 3): x = np.r_[np.tile(q0, 4) + rng.normal(0, 28, 28), rng.normal(0, 25, 7)]; x[4:28:7] = [x[4 + 7 * j] if a is None else a for j, a in enumerate(goal.get('roll', (None,) * 4))]; starts.append(x) if keys is None or i else None
    for x in starts:  # from several beginnings: the best of them
        o = least_squares(miss, x, loss='soft_l1', f_scale=2., max_nfev=45)
        if best is None or o.cost < best.cost: best = o
    q, el, wr, g, d, e, tip = way(best.x); print(m.kind, 'cost', round(best.cost, 1), 'point at the hit', tip[n[1]].round(2), 'edge off by', [int(round(np.degrees(np.arccos(np.clip(np.dot(e[i], u_ / np.linalg.norm(u_)), -1, 1))))) for i in range(n[1] - 4, n[1] + 4) for u_ in [(lambda v_: v_ - d[i] * np.dot(v_, d[i]))(np.gradient(g + d * L * .8, axis=0)[i])]], 'joints there', q[n[1]].round(0)); return best.x[:28].reshape(4, 7).round(1).tolist(), (best.x[28:] * 10).round(0).tolist()

# ---- thraex. One hand and a short bent blade: the wrist leads, the bent point comes after it and goes round what is in the way
HOOK_, FIST, BACKFIST, RISE = ('Male2_E5_HookLeft', True, 18, 29, 66), ('Male2_E3_CrossLeft', True, 15, 24, 60), ('Male2_E11_BackfistLeft', True, 14, 25, 56), ('Male2_E7_UppercutLeft', True, 21, 28, 60)
R_, H_, O_, B_ = 8 / FPS, 14 / FPS, 19 / FPS, 26 / FPS  # S  drawn back, hit, caught, on the way home: on a picture, so that the pose that lands is stored as it is
# joints of the arm in degrees (see JOINT) drawn back, at the hit, caught, on the way home; then degrees a second at the hit. Found by fit()
KEYS = {
    'thraex/cutR': (((-46.4, 78.7, 101.7, 91.5, 83.0, -20.2, -33.3), (-63.3, 67.3, 42.0, 32.8, -79.8, -19.3, -32.1), (-48.3, 74.1, 0.2, 43.6, -77.9, 26.9, -18.3), (-22.3, 3.4, 53.9, 79.9, -20.6, 10.9, -21.6)), (361.0, 437.0, 258.0, 293.0, 12.0, 282.0, -240.0)),
    'thraex/cutL': (((-25.4, 78.1, 5.5, 71.9, -79.2, 5.5, -30.4), (-67.6, 67.8, 85.7, 30.8, 84.4, 27.5, -32.7), (-74.7, 97.7, 51.6, 32.1, -51.7, -25.4, -29.5), (-46.3, 33.1, 63.1, 83.4, 2.1, -12.0, -26.4)), (-206.0, -767.0, 46.0, 59.0, -12.0, 1095.0, -125.0)),
    'thraex/cutD': (((-35.5, 88.9, 7.4, 67.5, -78.2, 8.4, -32.7), (-73.0, 52.5, 36.4, 33.5, -28.3, -11.8, -32.1), (-27.1, 19.0, -23.8, 50.4, 84.0, -40.5, -33.0), (-18.0, 18.6, 56.1, 73.2, 39.6, -18.0, -18.8)), (-233.0, -971.0, 633.0, -154.0, 890.0, -976.0, 1.0)),
    'thraex/cutU': (((-82.8, 88.1, 98.8, 41.8, -81.3, 17.0, -32.8), (-26.4, 21.7, -27.6, 45.1, 84.4, 24.4, -34.6), (-119.5, 44.1, 71.3, 32.1, 4.8, -45.1, -28.1), (-44.6, -14.3, 59.7, 83.4, 16.9, -16.1, -25.5)), (-1492.0, -88.0, 672.0, 442.0, 488.0, 89.0, -54.0)),
    'thraex/hook2': (((-61.6, 76.4, 90.5, 81.0, 83.6, -45.1, -33.2), (-45.4, 15.6, 29.6, 44.2, -78.2, -31.6, -29.5), (-96.5, 84.1, 56.4, 34.2, 73.5, 2.5, -31.9), (-63.3, 41.4, 58.3, 66.3, 51.7, 0.7, -28.6)), (156.0, -75.0, -184.0, 52.0, 182.0, -278.0, -55.0)),
    'hoplomachus/cutR': (((2.9, 24.6, -28.9, 117.8, -78.1, 31, -32.5), (-0.7, 20, 41.9, 70.7, -78.4, -28.5, -32.3), (48.9, -64.6, -5, 138.6, -78.1, -14.9, -8.6), (42.7, -16.8, 24.3, 116.5, -45.3, -2, -17.6)), (106, 66, 101, 368, -7, 212, -126)),
    'hoplomachus/cutL': (((-0.8, 59.3, -21.0, 104.6, -79.7, 45.1, -32.7), (18.1, 43.9, -39.3, 52.1, -52.0, 17.9, -28.8), (35.8, -8.5, 15.3, 139.3, -78.7, 3.9, -32.1), (38.8, -2.7, 30.0, 113.4, -45.5, 3.3, -24.2)), (-37.0, -621.0, 335.0, 520.0, 82.0, 159.0, 54.0)),
    'hoplomachus/cutD': (((-2.2, 34.7, -29.2, 116.8, -78.2, 25.3, -32.6), (6.0, 5.1, 6.1, 87.8, -74.1, 0.1, -28.3), (39.6, -57.7, -4.3, 137.7, -78.1, -0.9, -18.7), (39.9, -16.5, 24.5, 117.9, -45.3, 1.9, -20.4)), (399.0, -752.0, 79.0, 381.0, 84.0, -151.0, 50.0)),
}
def thraex():
    o = []; z = (0, 0, 0); k = lambda n: KEYS.get(f'thraex/{n}', (None, None))
    # from his right across: hips first, then the breast, the fist passes at the height of the collar bone and ends before the left shoulder
    a, f = k('cutR'); o.append(slash('thraex', 'cutR', HOOK_, R_, H_, O_, B_, 1.10, keys=a, fly=f, goal=dict(ready='right', hit=((.02, 1.23, 1.36), (12, -1.5, 0), (-.10, .62, .78)), over='left'), turn=((0, *z), (R_, -13, -3, 3), (H_, 15, 7, -2), (O_, 22, 6, -3), (.86, 6, 2, 0), (1.10, *z)), hips=((0, *z), (.23, -.03, -.03, -.01), (H_, -.02, -.085, .175), (O_, -.12, -.08, .165), (.90, 0, -.01, .0), (1.1, *z)), steps=((0, .22, .42, .02, .27), (0, .72, .94, -.02, -.27)),
        shield=((0, z, z), (.22, (.03, -.03, -.02), (.10, 0, 0)), (.42, (.13, -.17, -.05), (.35, .05, 0)), (.62, (.14, -.16, -.05), (.31, .06, 0)), (.92, (.03, -.02, .0), (.05, 0, 0)), (1.10, z, z)), aim='high', free=.80, flow=.13, **{'from': 'right'}))
    # back again from the left: the elbow goes first, the forearm opens like a door, the blade trails and is drawn through to the right
    a, f = k('cutL'); o.append(slash('thraex', 'cutL', BACKFIST, R_, H_, O_, B_, 1.06, keys=a, fly=f, goal=dict(ready='left', hit=((-.02, 1.20, 1.36), (-12, 0, 0), (.06, .62, .78)), over='right'), turn=((0, *z), (R_, 32, 5, -3), (H_, 24, 7, 1), (O_, -10, 4, 3), (.84, -4, 1, 1), (1.06, *z)), hips=((0, *z), (.23, .03, -.04, -.01), (H_, .0, -.085, .175), (O_, .02, -.075, .165), (.88, 0, -.01, 0), (1.06, *z)), steps=((0, .22, .42, -.01, .27), (0, .70, .90, .01, -.27)),
        shield=((0, z, z), (.20, (.12, -.18, -.05), (.30, .05, 0)), (H_, (.13, -.17, -.05), (.30, .05, 0)), (O_, (.06, -.06, -.02), (.15, .02, 0)), (.86, (.0, .02, .01), (.0, 0, 0)), (1.06, z, z)), aim='high', free=.78, flow=.20, **{'from': 'left'}))
    # down: the fist goes up beside the helmet, the back opens; then it falls with the whole breast and is drawn back past the right knee
    a, f = k('cutD'); o.append(slash('thraex', 'cutD', FIST, R_, H_, O_, B_, 1.10, keys=a, fly=f, goal=dict(ready='up', hit=((0, 1.22, 1.36), (.8, -12, 0), (.05, .62, .78)), over='down'), turn=((0, *z), (R_, -9, -8, 3), (H_, 19, 11, -2), (O_, 14, 14, 0), (.86, 1, 5, 0), (1.10, *z)), hips=((0, *z), (.24, -.02, .005, -.01), (H_, .01, -.09, .175), (O_, .01, -.11, .16), (.90, 0, -.015, 0), (1.10, *z)), steps=((0, .24, .44, .01, .27), (0, .74, .94, -.01, -.27)),
        shield=((0, z, z), (.24, (.04, .0, -.01), (.05, 0, 0)), (.44, (.15, -.12, -.05), (.30, .05, 0)), (.64, (.15, -.08, -.06), (.25, .05, 0)), (.92, (.02, .02, .02), z), (1.10, z, z)), aim='high', free=.82, flow=.20, **{'from': 'up'}))
    # up from low right: knees and hips give and rise again, the point goes under the rim and the fist ends before the brow
    a, f = k('cutU'); o.append(slash('thraex', 'cutU', RISE, R_, H_, O_, B_, 1.06, keys=a, fly=f, goal=dict(edge=30., ready='down', hit=((0, 1.12, 1.34), (5, 10, 0), (-.30, .35, .88)), over='risen'), turn=((0, *z), (R_, -10, 14, 6), (H_, 14, 8, -2), (O_, 18, -6, -5), (.84, 4, -1, 0), (1.06, *z)), hips=((0, *z), (.23, -.035, -.085, .0), (H_, .01, -.08, .175), (O_, .02, -.05, .165), (.88, 0, 0, .0), (1.06, *z)), steps=((0, .22, .42, .01, .27), (0, .70, .90, -.01, -.27)),
        shield=((0, z, z), (.23, (.03, .05, .0), (.05, 0, 0)), (H_, (.17, .04, -.03), (.35, 0, 0)), (.62, (.16, -.10, -.05), (.30, .05, 0)), (.88, (.02, .0, .0), z), (1.06, z, z)), aim='low', free=.78, flow=.20, **{'from': 'down'}))
    # the hook: the hand goes out to the right with the blade raised, swings the bent end in behind the rim, bites, and then hips, back and arm haul the board aside
    a, f = k('hook2'); o.append(slash('thraex', 'hook2', HOOK_, 5 / FPS, 11 / FPS, 18 / FPS, 26 / FPS, 1.2, keys=a, fly=f, goal=dict(edge=1.5, ready='wide', hit=((-.22, 1.08, 1.26), (5, 0, 0), (.12, .60, .79)), over='hauled'), turn=((0, *z), (.16, -14, -4, 3), (11 / FPS, 22, 8, 3), (18 / FPS, -34, 1, 6), (.84, -12, 1, 2), (1.2, *z)), hips=((0, *z), (.15, -.02, -.02, -.02), (11 / FPS, .0, -.07, .20), (18 / FPS, -.04, -.075, -.07), (.88, 0, -.01, -.01), (1.2, *z)), steps=((0, .12, .33, .0, .24), (0, .72, .94, 0, -.24)),
        shield=((0, z, z), (.15, (.02, .0, .0), (.05, 0, 0)), (11 / FPS, (.10, -.05, -.05), (.25, .0, 0)), (18 / FPS, (.05, -.03, .0), (-.05, 0, 0)), (.9, (.0, .02, .02), z), (1.2, z, z)), aim='rim', side=1, pull=[.38, .60], free=.80))
    return o

# ---- hoplomachus. One hand in the middle of a long shaft: small turns of the fist and the breast throw the point a long way; as much wood swings behind him, and it has to go past his hip
def hoplomachus():
    o = []; z = (0, 0, 0); k = lambda n: KEYS.get(f'hoplomachus/{n}', (None, None)); O = 18 / FPS; st = ((0, .22, .42, 0, .13), (0, .68, .88, 0, -.13))
    a, f = k('cutR'); o.append(slash('hoplomachus', 'cutR', HOOK_, R_, H_, O, 25 / FPS, 1.0, keys=a, fly=f, goal=dict(edge=3., ready=((-.46, 1.18, .06), (-.98, 1.42, 1.18)), hit=((0, 1.34, 1.74), (10.5, -1.5, 0), (.14, .20, .97)), over=((-.16, 1.16, .44), (.42, 1.14, 1.54))), turn=((0, *z), (R_, -18, -2, 2), (H_, 6, 4, -1), (O, 17, 5, -2), (.8, 4, 1, 0), (1.0, *z)), hips=((0, *z), (.23, -.02, -.025, -.03), (H_, .01, -.045, .08), (O, .02, -.04, .08), (.84, 0, -.01, .0), (1.0, *z)), steps=st,
        shield=((0, z, z), (.22, (.02, -.02, -.0), (.05, 0, 0)), (H_, (.10, -.10, -.04), (.22, 0, 0)), (O, (.11, -.13, -.05), (.25, .05, 0)), (.86, (.02, .0, .0), z), (1.0, z, z)), aim='high', free=.74, flow=.20, **{'from': 'right'}))
    a, f = k('cutL'); o.append(slash('hoplomachus', 'cutL', BACKFIST, R_, H_, O, 25 / FPS, 1.0, keys=a, fly=f, goal=dict(edge=3., ready=((-.12, 1.20, .42), (.36, 1.36, 1.56)), hit=((0, 1.34, 1.76), (-10.5, -.5, 0)), over=((-.46, 1.14, .24), (-.98, 1.28, 1.38))), turn=((0, *z), (R_, 18, 3, -2), (H_, 6, 4, 1), (O, -14, 2, 2), (.8, -4, 1, 0), (1.0, *z)), hips=((0, *z), (.23, .02, -.03, -.015), (H_, .0, -.045, .08), (O, -.02, -.035, .07), (.84, 0, -.01, .0), (1.0, *z)), steps=st,
        shield=((0, z, z), (.20, (.10, -.12, -.05), (.25, .05, 0)), (H_, (.10, -.11, -.04), (.22, 0, 0)), (O, (.05, -.04, -.02), (.10, 0, 0)), (.86, (.0, .02, .01), z), (1.0, z, z)), aim='high', free=.74, flow=.20, **{'from': 'left'}))
    a, f = k('cutD'); o.append(slash('hoplomachus', 'cutD', FIST, R_, H_, O, 25 / FPS, 1.0, keys=a, fly=f, goal=dict(edge=3., ready=((-.38, 1.26, .12), (-.22, 1.72, 1.36)), hit=((0, 1.36, 1.72), (.6, -10.5, 0)), over=((-.30, 1.04, .38), (-.06, .80, 1.60))), turn=((0, *z), (R_, -10, -8, 3), (H_, 6, 6, -1), (O, 9, 10, 0), (.8, 1, 3, 0), (1.0, *z)), hips=((0, *z), (.23, -.01, .0, -.03), (H_, .01, -.045, .08), (O, .01, -.06, .07), (.84, 0, -.01, .0), (1.0, *z)), steps=st,
        shield=((0, z, z), (.22, (.03, -.01, .0), (.05, 0, 0)), (H_, (.11, -.08, -.04), (.22, 0, 0)), (O, (.11, -.06, -.04), (.20, 0, 0)), (.86, (.02, .02, .01), z), (1.0, z, z)), aim='high', free=.74, flow=.20, **{'from': 'up'}))
    return o

# ---- retiarius. Both hands on the shaft: they are the two ends of a lever, the hips turn it. Placed by the right fist and the direction of the shaft; the left hand slides on it
def sweep(name, src, poses, ready, hit, end, turn, hips, steps, pole=None, body=None, **meta):
    """a blow of the trident. poses: see Track, with far: metres from the right fist to the left on the shaft; the guard is put in at both ends"""
    m = trunk('retiarius', src, ready, hit, end, turn, hips, steps, **(body or {})); t = m.t; F = m.F; g = m.g; s0 = SK.fk(g['P'], g['R'])[ID['upperarm_r']]; home = dict(w=np.array(g['w'], float) - s0, a=g['aim'], at=0., far=g['far'])
    k = Track('retiarius', t, [home] + poses + [{**home, 'at': end - .04}]); near = (1 - ease(t / .10) + ease((t - end + .16) / .12)).clip(0, 1)[:, None]; W = (m.J[:, ID['upperarm_r']] + k.w) * (1 - near) + (tile(g['w'], F) + rest_of(m)['r'] * .7) * near
    dress(m, w=W, aim=k.a, pole=tile(g['pole'], F) if pole is None else run(t, (0, g['pole']), *pole, (end, g['pole'])), far=k.even('far', g['far']))
    d = m.W[..., 2]; side = unit(X - d * dot(X, d)); up_ = np.cross(d, side); th = np.unwrap(np.arctan2(dot(m.W[..., 0], up_)[:, 0], dot(m.W[..., 0], side)[:, 0])); th -= 2 * np.pi * round(th[int(ready * FPS)] / 2 / np.pi); roll = -th * bump(t, .03, ready * .95, 19 / FPS + .06, end - .10)  # S  the round shaft turns in his fists until the three prongs lie side by side: going through they are seen as a fork, not as one line
    q = Rot.from_rotvec(d * roll[:, None]).as_matrix(); m.W = q @ m.W; return close(m, name, ready, hit, **meta)
def retiarius():
    p = lambda w, a, **k: dict(w=w, a=a, **k); o = []; z = (0, 0, 0); O = 19 / FPS; st = ((0, .22, .42, 0, .15), (0, .74, .94, 0, -.15))
    # from right to left: the hips turn the prongs out to his right, then hips and left hand pull them through on the level of a breast
    o.append(sweep('cutR', HOOK_, [p((-.03, -.22, -.13), (-.44, .26, .95), at=R_, v=1., far=.50), p((-.09, -.19, -.15), (.11, .19, .90), at=H_, v=11.5, far=.56), p((-.11, -.23, -.15), (.62, .24, .78), at=O, v=1.2, far=.60), p((-.12, -.29, -.07), (.37, .24, .92), at=.88, v=.8, far=.62)],
        R_, H_, 1.10, turn=((0, *z), (R_, -5, -1, 2), (H_, 8, 5, 0), (O, 18, 6, -2), (.88, 8, 1, 0), (1.10, *z)), hips=((0, *z), (.23, -.03, -.035, -.03), (H_, .0, -.055, .08), (O, -.03, -.05, .08), (.9, 0, -.01, 0), (1.10, *z)), steps=st, aim='high', free=.80, flow=.20, **{'from': 'right'}))
    # and back: the right hand draws, the left pushes
    o.append(sweep('cutL', BACKFIST, [p((-.17, -.25, -.05), (.95, .24, .70), at=R_, v=1., far=.56), p((-.13, -.20, -.10), (.32, .18, .99), at=H_, v=11.5, far=.56), p((-.03, -.14, -.04), (-.42, .20, .94), at=O, v=1.2, far=.50), p((-.06, -.30, -.02), (-.17, .27, .97), at=.86, v=.8, far=.58)],
        R_, H_, 1.08, turn=((0, *z), (R_, 30, 2, -3), (H_, 2, 5, 0), (O, -8, 4, 2), (.86, -3, 1, 0), (1.08, *z)), hips=((0, *z), (.23, .03, -.035, -.02), (H_, .0, -.055, .08), (O, -.03, -.045, .07), (.9, 0, -.01, 0), (1.08, *z)), steps=st, aim='high', free=.80, flow=.20, **{'from': 'left'}))
    # down on a rim or a helmet: the left hand throws the prongs up, the whole back brings them down, and the right hand comes up against it
    o.append(sweep('cutD', FIST, [p((-.12, -.29, -.04), (.0, .64, .80), at=R_, v=1., far=.52), p((-.06, -.22, -.06), (.12, .30, .97), at=H_, v=14, far=.58), p((-.02, -.05, -.11), (.10, -.23, 1.06), at=O, v=.8, far=.60), p((-.07, -.23, -.11), (.13, .11, .95), at=.88, v=.8, far=.62)],
        R_, H_, 1.10, turn=((0, *z), (R_, -3, -8, 2), (H_, 6, 8, 0), (O, 8, 13, 0), (.88, 2, 3, 0), (1.10, *z)), hips=((0, *z), (.24, -.01, .01, -.045), (H_, .01, -.065, .09), (O, .01, -.09, .07), (.9, 0, -.015, 0), (1.10, *z)), steps=st, aim='high', free=.82, flow=.20, **{'from': 'up'}))
    return o

def cuts(C):
    for m in filter(None, thraex() + hoplomachus() + retiarius()): C[m.name] = m
    return C

if __name__ == '__main__':  # MOCAP=... python3 tools/hero/moves_cuts_long.py thraex/cutR ...: finds the arm again after a change of its goal or of the body, prints lines for KEYS
    FIT = {n: None for n in sys.argv[1:]}; cuts({})
    for n, (q, v) in FIT.items(): print(f"    '{n}': ({tuple(map(tuple, q))}, {tuple(v)}),")
