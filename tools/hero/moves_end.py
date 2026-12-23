"""Moves for the ending of a bout: assets/hero/end.bin and end.json, read beside moves.bin by loadMoves. The same bones, the same picture.
   python -I tools/hero/moves_end.py [word]      (word: only show what these clips measure, write nothing)
Beaten men start from the one knee of all/kneel. The falls are not acted: a jointed body of flesh and bone weights drops in MuJoCo while its muscles let go one after the other (fall)."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); ONLY = sys.argv[1:]; sys.argv = sys.argv[:1]
import moves; from moves_react import *
LA = sum(SK.arm); BALL = SK.rest['ball_l'][1]
def secs(e): return np.arange(int(round(e * FPS)) + 1) / FPS
def row(v, F):
    """a place or direction for each picture; its parts may be numbers or runs"""
    return v if isinstance(v, np.ndarray) and v.ndim == 2 else np.stack([np.broadcast_to(np.asarray(x, float), (F,)) for x in v], -1)
# facts of a clip, more than those in docs/MOVES.md: own: it breathes by itself, the game adds little. limp [from, to]: he lets go of his head and his breath. dead: 1 a pose of the dead. to: the pose that follows
def noise(F, hz, seed, wrap=True):
    """a small unrest between -1 and 1 that closes when it is a loop"""
    r = np.random.default_rng(seed); T0 = F / FPS; x = 2 * np.pi * np.arange(F) / F; n = np.arange(max(1, int(hz * .6 * T0)), int(hz * 1.5 * T0) + 2) if wrap else np.linspace(hz * .6, hz * 1.5, 9) * T0; v = sum(np.sin(k * x + p) for k, p in zip(n, r.uniform(0, 6.28, len(n)))); return v / np.sqrt(len(n) / 2) / 1.8
def gasp(x):
    """breath of a spent man, x in breaths: in quickly through the mouth, out slower, a moment of nothing. 1: full"""
    u = x % 1; return np.where(u < .36, ease(u / .36), 1 - ease((u - .36) / .52))
def rounds(F, n, uneven=.10, seed=1):
    """n breaths in a loop, no two of the same length"""
    x = np.arange(F) / F; p = np.random.default_rng(seed).uniform(0, 6.28, 3); return n * x + uneven * (np.sin(2 * np.pi * x + p[0]) - np.sin(p[0]) + .6 * np.sin(4 * np.pi * x + p[1]) - .6 * np.sin(p[1]))
def back(m, pel, chest, head):
    """hips, breast and head as they stand in the world: (heading, bow, lean) in degrees, numbers or runs"""
    f = lambda q: ypr(*[np.broadcast_to(np.asarray(v, float), (m.F,)) for v in q]); a, b, h = f(pel), f(chest), f(head)
    for i, k in ((0, 0), (1, .28), (2, .66), (3, 1)): m.R[:, i] = slerp(a, b, np.full(m.F, float(k)))
    m.R[:, 5] = h; m.R[:, 4] = slerp(b, h, np.full(m.F, .5))
    for q in 'lr': m.R[:, ID[f'clavicle_{q}']] = b
def fresh(F, wrap=False):
    kn = KN(); m = Move(Take(np.repeat(kn.P[:1], F, 0), np.repeat(kn.R[:1], F, 0), SK), wrap); f = body(Take(kn.P[:1], kn.R[:1], SK)); m.ball[:], m.yaw[:], m.pitch[:], m.knee[:] = f.ball[:1], f.yaw[:1], f.pitch[:1], f.knee[:1]; m.air = 95; m.on[:] = True; return m
_kn = []
def KN():
    if not _kn: _kn.append(kneeling())
    return _kn[0]
def reach(m, q, to, pole, fingers=None, palm=None, curl=.4, calm=0, own=.35):
    """wrist to a place in the root's frame; fingers, palm: where they point there. own: how much of the line of the forearm the hand keeps"""
    s = 1 if q == 'l' else -1; F = m.F; m.arm(q, row(to, F), row(pole, F), None if fingers is None else (lambda f, n: frames(X * s, -Y, unit(f * (own if np.ndim(own) == 0 else np.asarray(own)[:, None]) + unit(row(fingers, F))), row(palm, F))), calm=calm); m.curl[:, 0 if q == 'l' else 1] = curl
def armset(m, qs='lr'): return {ID[f'{b}_{q}']: m.R[:, ID[f'{b}_{q}']].copy() for q in qs for b in ('clavicle', 'upperarm', 'lowerarm', 'hand')}
def armmix(m, a, b, k):
    k = np.broadcast_to(np.asarray(k, float), (m.F,))
    for i in a: m.R[:, i] = slerp(a[i], b[i], k)
def settle_(m, s=1.5): above(m, s, FLESH[:4] + [('calf_l', .062), ('calf_r', .066)]); m.legs(); above(m, 1, FLESH[:4] + [('calf_l', .062), ('calf_r', .066)]); m.legs()
def hung(m, q, out=.10, fore=.10, down=.93, curl=.42):
    """an arm that only hangs, whatever the trunk does"""
    s = 1 if q == 'l' else -1; sh = m.J[:, ID[f'upperarm_{q}']]; reach(m, q, sh + cols(s * out, -down, fore) * LA, (s * .5, .15, -1), (0, -1, .25), (-s, 0, -.15), curl, own=.8)

# ---- the beaten man on his knee
def spent_knee(m, br, tw, sw, k=1.):
    """one knee, spent: the left forearm over the raised knee carries him, the right hand props him on the other thigh, the head hangs. br: breath 0 to 1, tw: trembling, sw: slow swaying, k: how much of it"""
    F = m.F; m.P[:] = KN().P[0] + cols(-.012 + .010 * sw, .075 + .013 * br, .030 - .012 * br); late = np.roll(br, 2) if m.mode == 'wrap' else np.interp(m.t - .07, m.t, br)
    back(m, (2, 21 - 3 * br, -3), (-5 + 2.0 * sw, 47 - 9 * br + .5 * tw, -4 + 1.5 * sw), (-2 + 3 * sw, 66 - 8 * late + 1.2 * tw, 5 + 3 * sw)); m.heave = 9 * br; settle_(m)
def spent_arms(m, br, tw):
    J = m.J; F = m.F; kn, hip = J[:, ID['calf_l']], J[:, ID['thigh_l']]; reach(m, 'l', kn + cols(-.030 + .003 * tw, .050, .165 + .003 * tw), (1, .02, -.55), (-.25, -.9, .35), (-.3, -.2, -1), .38, own=.5)
    on_thigh(m)
def on_thigh(m, k=.46):
    """the right hand on the thigh it kneels on, elbow out: a prop"""
    J = m.J; reach(m, 'r', *THIGH(J, k), .34, own=.2)
def THIGH(J, k): return lerp(J[:, ID['calf_r']], J[:, ID['thigh_r']], k) + cols(-.075, .040, .060), (-1, .05, -.75), (.30, -.72, .60), (.62, -.35, -.75)
def breathe():
    F = 288; m = fresh(F, True); x = np.arange(F) / F; ph = rounds(F, 7); size = 1 + .22 * np.sin(2 * np.pi * x + .6) + .12 * np.sin(4 * np.pi * x + 2); br = gasp(ph) * size; br = gaussian_filter1d(br, 1.0, mode='wrap'); tw = noise(F, 6, 3) * (.7 + .3 * np.sin(2 * np.pi * x)); sw = np.sin(2 * np.pi * x + 1) + .35 * np.sin(4 * np.pi * x)
    spent_knee(m, br, tw, sw); spent_arms(m, br, tw); return m.done('all/breathe', True, raw=1, own=1)
BOX_AT = (-.4, 30)  # S  he looks up to the box: heading, degrees above level. The game turns his eyes there itself (watch)
def plea(m, br, tw, sag):
    """upright on one knee, the first finger of the left hand up. sag: the arm grows heavy, 0 to 1"""
    F = m.F; m.P[:] = KN().P[0] + cols(-.005, .125 + .010 * br, .055 - .008 * br); back(m, (0, 7 - 2 * br, 0), (3 - 2 * sag, 2 - 6 * br + 5 * sag + .4 * tw, -3 - 2 * sag), (-2, -21 - 3 * br + 5 * sag + .7 * tw, -2 - 2 * sag)); m.heave = 7 * br; settle_(m)
def plea_arms(m, br, tw, sag):
    F = m.F; sh = m.J[:, ID['upperarm_l']]; reach(m, 'l', sh + cols(.55 + .02 * sag + .020 * tw, .785 - .05 * sag + .010 * np.roll(tw, 1), .24 + .05 * sag + .020 * np.roll(tw, 2)) * LA, (1, -.7 - .3 * sag, -.35), (.10, 1, .10 + .10 * sag), (-.35, .0, 1), .95, own=.25)  # S  held clear of crest and brim: the wide brims are 20 cm out from the middle of the head
    kn, hip = m.J[:, ID['calf_r']], m.J[:, ID['thigh_r']]; reach(m, 'r', lerp(kn, hip, .36) + cols(-.045, .02, .125), (-1, -.1, -.6), (.42, -.55, .65), (.30, -.62, -.72), .40, own=.3)
def sagging(F):
    x = np.arange(F) / F; a = np.where(x < .72, ease(x / .72) ** 1.2, 1 - ease((x - .72) / .17)); return gaussian_filter1d(a, 2.5, mode='wrap')
def pleaHigh():
    F = 252; m = fresh(F, True); br = gaussian_filter1d(gasp(rounds(F, 6, seed=2)), 1, mode='wrap'); s = sagging(F); tw = noise(F, 6, 5) * (.5 + .9 * s); plea(m, br, tw, s); plea_arms(m, br, tw, s); m.finger = 1; return m.done('all/pleaHigh', True, raw=1, own=1)
def relief():
    """he hears it. For a moment nothing, then everything goes out of him: arm, breath, head, back; a second, deep breath that shakes on its way out"""
    t = secs(3.6); F = len(t); a = fresh(F); b = fresh(F); one = np.ones(F); go = ramp(t, .30, 1.35); z = 0 * t
    br = .8 * (1 - ramp(t, .26, 1.15)) + 1.45 * bump(t, 1.45, 2.05, 2.15, 3.15); shake = noise(F, 7, 8, False) * bump(t, 2.1, 2.3, 2.7, 3.2) + .4 * noise(F, 6, 9, False); plea(a, .8 * one, .4 * shake, .8 * one); plea_arms(a, .8 * one, .4 * shake, .8 * one); spent_knee(b, br, shake, 0 * t + .84); spent_arms(b, br, shake)
    m = fresh(F); d = ramp(t, .30, 1.25); m.P = lerp(a.P, b.P, d) + cols(0, -.028 * bump(t, .7, 1.1, 1.15, 1.75), 0)
    for i, (x, y) in {0: (.34, 1.2), 1: (.32, 1.2), 2: (.30, 1.2), 3: (.28, 1.25), 4: (.16, .85), 5: (.12, .80)}.items(): m.R[:, i] = slerp(a.R[:, i], b.R[:, i], ramp(t, x, y))
    nod(m, 7 * bump(t, .9, 1.25, 1.3, 1.6) - 6 * bump(t, 1.3, 1.6, 1.7, 2.0), 5 * bump(t, .6, .95, 1.0, 1.6)); m.heave = 9 * br; settle_(m); L, R_ = armset(m, 'l'), None
    # the arm comes down of its own weight: the elbow first, the hand after it, and lands on the knee
    J = m.J; sh = J[:, ID['upperarm_l']]; kn = J[:, ID['calf_l']]; up = a.J[0, ID['hand_l']] - a.J[0, ID['upperarm_l']]; f = np.clip((t - .24) / .78, 0, 1) ** 1.7; land = .012 * np.sin(np.clip((t - 1.02) / .22, 0, 1) * np.pi); end = kn + cols(-.030, .050 + land, .165); w = lerp(sh + up, end, f) + cols(.10, .0, .10) * (4 * f * (1 - f))[:, None]
    reach(m, 'l', w, lerp(tile((1, -.8, -.1), F), tile((1, .02, -.55), F), f), unit(lerp(tile((-.02, 1, .2), F), tile((-.25, -.9, .35), F), np.clip(f * 1.15 - .05, 0, 1)) + cols(.0, 0, .7 * 4 * f * (1 - f))), unit(lerp(tile((-.25, 0, 1), F), tile((-.3, -.2, -1), F), f) + cols(-.5 * 4 * f * (1 - f), -.6 * 4 * f * (1 - f), 0)), .8 - .42 * f, own=.4)
    kr, hr = J[:, ID['calf_r']], J[:, ID['thigh_r']]; g = ramp(t, .45, 1.10); to_, po, fi, pa = THIGH(J, .46); f_ = lambda v: row(v, F); w = lerp(lerp(kr, hr, .36) + cols(-.045, .02, .125), to_, g) + cols(-.05, .03, .04) * (4 * g * (1 - g))[:, None]; reach(m, 'r', w, lerp(f_((-1, -.1, -.6)), f_(po), g), lerp(f_((.42, -.55, .65)), f_(fi), g), lerp(f_((.30, -.62, -.72)), f_(pa), g), .38, own=.28 - .08 * g)
    return m.done('all/relief', raw=1, own=1, meet=.30, free=2.6, to='breathe')
def rewarp(m, k):
    """a finished clip at other moments (pictures, may be broken numbers): feet, knees and all"""
    k = np.clip(np.asarray(k, float), 0, m.F - 1); o = Move(Take(m.P, m.R, SK).at(k)); f = lambda v: np.stack([np.interp(k, np.arange(m.F), v.reshape(m.F, -1)[:, j]) for j in range(v.reshape(m.F, -1).shape[1])], -1).reshape((len(k),) + v.shape[1:])
    o.ball, o.yaw, o.pitch, o.knee, o.curl = f(m.ball), f(m.yaw), f(m.pitch), f(m.knee), f(m.curl); o.on = m.on[np.round(k).astype(int)]; o.air = m.air; return o
def helped():
    """up with a man at his left arm: he gathers himself, the first try sinks back, then the hand on the thigh pushes, the hips come up, he stands bent, sways to his helper, straightens as far as he can. Ends on people/tired"""
    t = secs(3.5); F = len(t); r = rises()[0]; m = rewarp(r, warp(t, (0, 0), (.45, 3.2), (.80, 5.0), (1.10, 7.5), (1.55, 15), (2.0, 24), (2.5, 34), (3.0, 45), (3.5, r.F - 1))); k0 = ramp(t, .15, .95); a = fresh(F); br = .5 + .5 * np.sin(2 * np.pi * t / 1.3 + 1); spent_knee(a, br, 0 * t, 0 * t + .84); spent_arms(a, br, 0 * t)
    m.P = lerp(a.P, m.P, k0); m.R = slerp(a.R, m.R, k0); try_ = bump(t, .30, .62, .68, .98); m.P += cols(.02 * try_, .050 * try_, .05 * try_) + cols(.045 * bump(t, 1.5, 2.0, 2.3, 3.2), 0, 0); twist(m, 0, 4 * try_ + 5 * bump(t, 1.2, 1.7, 2.1, 3.0), -7 * bump(t, 1.0, 1.7, 2.3, 3.2) + 3 * bump(t, 2.5, 2.8, 2.85, 3.3), hips=.25); nod(m, 0, -9 * bump(t, .35, .6, .7, 1.1) + 12 * bump(t, 1.2, 1.7, 2.0, 2.8), 0)
    settle_(m); own = armset(m); J = m.J; kn, hip = J[:, ID['calf_l']], J[:, ID['thigh_l']]; sl, sr = J[:, ID['upperarm_l']], J[:, ID['upperarm_r']]
    # left: the helper has him above the elbow and at the wrist
    reach(m, 'l', sl + cols(.20 + .04 * try_, -.40 + .05 * try_, .62) * LA, (1, -.35, -.6), (-.1, .1, 1), (-1, -.3, 0), .7, own=.8); L1 = armset(m, 'l'); hung(m, 'l', .12, .12, .92); L2 = armset(m, 'l'); a0 = {i: a.R[:, i] for i in L1}; armmix(m, a0, L1, ramp(t, .05, .42)); L3 = armset(m, 'l'); armmix(m, L3, {i: slerp(L2[i], own[i], np.full(F, .4)) for i in L2}, ramp(t, 2.75, 3.4))
    # right: across to the raised thigh, just above the knee
    p = lerp(kn, hip, .20) + cols(-.045, .128 + .05 * bump(t, .15, .38, .40, .65), .0); reach(m, 'r', p, (-1, .15, -.2), (.55, -.35, .75), (.15, -.95, -.35), .25, own=.25); R1 = armset(m, 'r'); hung(m, 'r', .12, .16, .92); R2 = armset(m, 'r'); a0 = {i: a.R[:, i] for i in R1}; armmix(m, a0, R1, ramp(t, .12, .52)); R3 = armset(m, 'r'); armmix(m, R3, {i: slerp(R2[i], own[i], np.full(F, .4)) for i in R2}, ramp(t, 2.05, 2.75)); m.curl[:] = .42
    return m.done('all/helped', raw=1, own=1, meet=.35, free=3.2, to='tired')
# ---- he offers his neck: on both knees, upright, chin up and turned to his left so that the throat is bare
BACK_Z = -.274
def two_knees(m, br, tw, k, lean=None):
    """k: 0 on one knee, 1 on both"""
    k = np.broadcast_to(np.asarray(k, float), (m.F,)); F = m.F; f = fresh(1); foot = np.array([.115, BALL, BACK_Z - .01]); s = np.clip(k * 1.0, 0, 1); m.ball[:, 0] = lerp(tile(f.ball[0, 0], F), tile(foot, F), s) + cols(.05, .075, 0) * np.sin(np.pi * s)[:, None]; m.yaw[:, 0] = mix(f.yaw[0, 0], 4 * D, s); m.pitch[:, 0] = mix(0, 86 * D, ease(np.clip(s * 1.5, 0, 1))); m.knee[:, 0] = lerp(tile(f.knee[0, 0], F), tile((.25, -2.2, 1), F), ramp(s, .3, .95)); m.knee[:, 1] = lerp(tile(f.knee[0, 1], F), tile((-.25, -2.2, 1), F), s)
THROAT = (22, -34, 6)  # S  degrees: he looks away to his left, chin up, the head a little to that shoulder: the right side of the throat and the pit of the neck lie free (Seneca, letter 30.8: he offers his throat)
def kneeling2(m, br, tw):
    m.P[:] = cols(.0, .505 + .006 * br, .150 - .006 * br); back(m, (0, 3 - 2 * br, 0), (-3, -3 - 4 * br + .35 * tw, -1), (*THROAT[:1], THROAT[1] - 3 * br + .8 * tw, THROAT[2])); m.heave = 5 * br; settle_(m)
def low_arms(m, tw):
    for q, s in (('l', 1), ('r', -1)): sh = m.J[:, ID[f'upperarm_{q}']]; reach(m, q, sh + cols(s * (.13 + .006 * tw), -.95, -.20 + .008 * tw) * LA, (s * .5, 0, -1), (0, -1, .12), (-s * .35, .0, -1), .32, own=.7)
def offerHold():
    F = 216; m = fresh(F, True); br = gaussian_filter1d(gasp(rounds(F, 5, .07, 4)), 1, mode='wrap') * .9; tw = noise(F, 6, 11); two_knees(m, br, tw, np.ones(F)); kneeling2(m, br, tw); low_arms(m, tw); return m.done('all/offerHold', True, raw=1, own=1)
def offer():
    """he gathers his breath, comes up off the heel, draws the front foot back beside the other, lets the arms go and lifts his chin last"""
    t = secs(2.8); F = len(t); a, b = fresh(F), fresh(F); z = 0 * t; br = .9 * bump(t, .1, .6, .7, 1.4) + .8 * bump(t, 1.8, 2.3, 2.4, 2.8); tw = .7 * noise(F, 6, 12, False); spent_knee(a, br, tw, z + .84); spent_arms(a, br, tw); two_knees(b, br, tw, 1); kneeling2(b, br, tw); low_arms(b, tw)
    m = fresh(F); k = ramp(t, .72, 1.42); two_knees(m, br, tw, k); m.on[:, 0] = (k < .001) | (k > .999); up = ramp(t, .22, .95); over = bump(t, .35, .80, 1.05, 1.6); m.P = lerp(a.P, b.P, up) + cols(-.045 * over, .012 * over - .02 * bump(t, 1.34, 1.46, 1.48, 1.75), .015 * over)
    for i, (x, y) in {0: (.2, 1.0), 1: (.22, 1.1), 2: (.25, 1.25), 3: (.3, 1.4)}.items(): m.R[:, i] = slerp(a.R[:, i], b.R[:, i], ramp(t, x, y))
    twist(m, 0, 0, 5 * over, hips=.4); h1 = np.repeat(ypr(0, 4, 0)[None], F, 0); m.R[:, 5] = slerp(slerp(a.R[:, 5], h1, ramp(t, .15, 1.0)), b.R[:, 5], ramp(t, 1.65, 2.55)); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.heave = 6 * br; settle_(m)
    J = m.J; kn = J[:, ID['calf_l']]; g = ramp(t, .25, .95); sl = J[:, ID['upperarm_l']]; w0 = a.J[:, ID['hand_l']]; [hung(m, q, .10 + .28 * bump(t, .4, .85, 1.1, 1.6) * (q == 'l'), -.02) for q in 'lr']; H1 = armset(m); low_arms(m, tw); A1 = armset(m); A1 = {i: slerp(H1[i], A1[i], ramp(t, 1.2, 1.9)) for i in A1}; a0 = {i: a.R[:, i] for i in A1}
    reach(m, 'l', kn + cols(.0, .125, -.02), (1, .1, -.5), (-.1, -.35, 1), (-.2, -1, -.3), .3, own=.3); push = armset(m, 'l'); armmix(m, {i: a0[i] for i in push}, push, ramp(t, .10, .38)); q = armset(m, 'l'); armmix(m, q, {i: A1[i] for i in q}, ramp(t, .56, 1.10)); R_ = {i: A1[i] for i in A1 if i not in q}; armmix(m, {i: a0[i] for i in R_}, R_, ramp(t, .20, 1.15)); m.curl[:] = .36
    return m.done('all/offer', raw=1, own=1, free=2.6, to='offerHold')

# ---- death: a body that nobody holds up any more
MASS = dict(pelvis=(.10, .115), spine_01=(.055, .105), spine_02=(.09, .12), spine_03=(.19, .125), head=(.095, .105), upperarm=(.031, .045), lowerarm=(.024, .036), thigh=(.115, .075), calf=(.044, .052), foot=(.016, .038))  # share of the weight, radius in metres
def ragdoll(R0, P0, tone, push=(), T1=3.2, kg=82., helmet=0., damp=1., seed=0, lay=None):
    """lets a body fall that stands as R0, P0. tone: {part: (k, from, to, rest)}: a muscle holds the first pose with stiffness k (N m a radian) until `from`, and has let go at `to` down to the share rest.
    push: (part, from, to, force in newtons, point in that bone). lay: (from, full at, gone at, {part: (stiffness, turn against the part above it in degrees about x, y, z, or the bend of elbow and knee)}): what sinews, skin and the weight of loose limbs do to a body that lies: a hip that is folded to its end opens, knees do not stay drawn up. Gives back P, R at 30 pictures a second"""
    import mujoco
    parts = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'head'] + [f'{b}_{q}' for q in 'lr' for b in ('upperarm', 'lowerarm', 'thigh', 'calf', 'foot')]; up = dict(spine_01='pelvis', spine_02='spine_01', spine_03='spine_02', head='spine_03'); up.update({f'{b}_{q}': (f'{a}_{q}' if a in ('upperarm', 'thigh', 'calf') else a) for q in 'lr' for b, a in (('upperarm', 'spine_03'), ('lowerarm', 'upperarm'), ('thigh', 'pelvis'), ('calf', 'thigh'), ('foot', 'calf'))})
    J0 = SK.fk(P0[None], R0[None])[0]; qs = lambda R: ' '.join(f'{v:.6f}' for v in np.roll(Rot.from_matrix(R).as_quat(), 1)); vs = lambda v: ' '.join(f'{x:.5f}' for x in v); loc = lambda b, p: R0[ID[b]].T @ (p - J0[ID[b]])
    def geoms(b):
        n, s = (b[:-2], 1 if b[-1] == 'l' else -1) if b[-2:] in ('_l', '_r') else (b, 0); m, r = MASS[n]; g = lambda a, c, r_, k=1: f'<geom type="capsule" fromto="{vs(a)} {vs(c)}" size="{r_}" mass="{m * kg * k:.3f}"/>' if np.linalg.norm(np.subtract(a, c)) > 1e-3 else f'<geom type="sphere" pos="{vs(a)}" size="{r_}" mass="{m * kg * k:.3f}"/>'
        if b == 'pelvis': return g((-.07, -.03, -.01), (.07, -.03, -.01), .105)
        if b == 'spine_01': return g((-.05, .05, 0), (.05, .05, 0), .10)
        if b == 'spine_02': return g((-.06, .06, 0), (.06, .06, 0), .115)
        if b == 'spine_03': return g((-.085, .07, .0), (.085, .07, .0), .125, .6) + g((-.10, .165, -.0), (.10, .165, -.0), .062, .4)
        if b == 'head': return f'<geom type="ellipsoid" pos="0 .085 .02" size="{.085 + helmet:.3f} {.12 + helmet:.3f} {.105 + helmet:.3f}" mass="{m * kg:.3f}"/>'
        e = SK.off[ID[{'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot', 'foot': 'ball'}[n] + b[-2:]]]
        if n == 'lowerarm': return g((0, 0, 0), e, r, .75) + g(e + np.array([s * .04, 0, 0]), e + np.array([s * .13, 0, 0]), .024, .25)
        if n == 'foot': return g((0, -.045, -.03), e + np.array([0, .02, .05]), .036)
        return g(e * .06, e * .96, r)
    HINGE = {'lowerarm_l': (0, -1, 0), 'lowerarm_r': (0, 1, 0), 'calf_l': (1, 0, 0), 'calf_r': (1, 0, 0)}; LIM = dict(spine_01=22, spine_02=24, spine_03=26, head=62, upperarm=125, thigh=105, foot=48)
    def xml(b):
        n = b[:-2] if b[-2:] in ('_l', '_r') else b; p = up.get(b); o = f'<body name="{b}" pos="{vs(P0 if p is None else loc(p, J0[ID[b]]))}" quat="{qs(R0[ID[b]] if p is None else np.eye(3))}">'
        if p is None: o += '<freejoint name="root"/>'
        elif b in HINGE:
            ax = HINGE[b]; o += f'<joint name="{b}" type="hinge" axis="{vs(ax)}" range="2 142" limited="true" damping="{1.0 * damp if n == "calf" else .35 * damp}" armature=".01"/>'
            if n == 'lowerarm': o += f'<joint name="{b}_x" type="hinge" axis="1 0 0" range="-85 85" limited="true" damping=".25" armature=".004"/>'
        else: o += f'<joint name="{b}" type="ball" range="0 {LIM[n]}" limited="true" damping="{dict(spine_01=7, spine_02=6, spine_03=5, head=1.1, upperarm=.8, thigh=2.2, foot=.5)[n] * damp}" armature=".012"/>'
        return o + geoms(b) + ''.join(xml(c) for c in parts if up.get(c) == b) + '</body>'
    near = {(a, b) for b, a in up.items()} | {('spine_02', 'pelvis'), ('spine_03', 'spine_01'), ('pelvis', 'thigh_l')} | {(f'thigh_{q}', 'spine_01') for q in 'lr'} | {(f'upperarm_{q}', 'spine_02') for q in 'lr'} | {(f'upperarm_{q}', 'head') for q in 'lr'} | {(f'foot_{q}', f'thigh_{q}') for q in 'lr'}
    doc = f'<mujoco><compiler angle="degree"/><option timestep=".001" gravity="0 -9.81 0" integrator="implicitfast" cone="elliptic" impratio="4"/><default><geom friction=".85 .02 .004" solref=".018 1.1" solimp=".88 .97 .008" condim="4"/><joint solreflimit=".03 1.2"/></default><worldbody><geom type="plane" size="9 9 .1" euler="-90 0 0" friction=".95 .03 .01"/>{xml("pelvis")}</worldbody><contact>' + ''.join(f'<exclude body1="{a}" body2="{b}"/>' for a, b in near) + '</contact></mujoco>'
    M = mujoco.MjModel.from_xml_string(doc); D_ = mujoco.MjData(M); jn = {b: mujoco.mj_name2id(M, mujoco.mjtObj.mjOBJ_JOINT, b) for b in parts if b != 'pelvis'}; bi = {b: mujoco.mj_name2id(M, mujoco.mjtObj.mjOBJ_BODY, b) for b in parts}; goal = {}
    for b in parts[1:]:
        rel = R0[ID[up[b]]].T @ R0[ID[b]]; a = M.jnt_qposadr[jn[b]]
        if b in HINGE:
            ax = np.array(HINGE[b], float)
            if b.startswith('calf'): D_.qpos[a] = goal[b] = np.clip(np.dot(Rot.from_matrix(rel).as_rotvec(), ax), .04, 2.5)
            else: d = rel @ X; bend = np.arccos(np.clip(d[0], -1, 1)); goal[b] = max(bend, .04); D_.qpos[a] = goal[b]; tw = Rot.from_rotvec(ax * bend).as_matrix().T @ rel; D_.qpos[a + 1] = np.clip(np.arctan2(tw[2, 1], tw[1, 1]), -1.4, 1.4)
        else: q = np.roll(Rot.from_matrix(rel).as_quat(), 1); D_.qpos[a:a + 4] = q; goal[b] = Rot.from_matrix(rel)
    n = int(T1 * FPS) + 1; P = np.zeros((n, 3)); Rr = np.repeat(R0[None], n, 0); sub = 1000 // FPS; rs = np.random.default_rng(seed); lim = lambda s, a, b: 1 - ease((s - a) / max(b - a, 1e-3)); k = 0
    for i in range(int((n - 1) * 1000 / FPS) + 40):
        s = i / 1000
        if k < n and i == round(k * 1000 / FPS):
            mujoco.mj_kinematics(M, D_); W = {b: D_.xmat[bi[b]].reshape(3, 3).copy() for b in parts}; P[k] = D_.xpos[bi['pelvis']]
            for b in parts: Rr[k, ID[b]] = W[b]
            Rr[k, 4] = slerp(W['spine_03'][None], W['head'][None], np.array([.5]))[0]
            for q in 'lr': Rr[k, ID[f'clavicle_{q}']] = W['spine_03'] @ (R0[3].T @ R0[ID[f'clavicle_{q}']]); Rr[k, ID[f'hand_{q}']] = W[f'lowerarm_{q}'] @ (R0[ID[f'lowerarm_{q}']].T @ R0[ID[f'hand_{q}']]); Rr[k, ID[f'ball_{q}']] = W[f'foot_{q}']
            k += 1
        D_.qfrc_applied[:] = 0; D_.xfrc_applied[:] = 0
        for b in parts[1:]:
            n_ = b[:-2] if b[-2:] in ('_l', '_r') else b; q = tone.get(b, tone.get(n_)); 
            if q is None: continue
            K, a, e, rest = q; f = K * (rest + (1 - rest) * lim(s, a, e)); j = M.jnt_dofadr[jn[b]]; p = M.jnt_qposadr[jn[b]]
            if b in HINGE: D_.qfrc_applied[j] = f * (goal[b] - D_.qpos[p]) - .06 * f * D_.qvel[j]
            else: cur = Rot.from_quat(np.roll(D_.qpos[p:p + 4], -1)); D_.qfrc_applied[j:j + 3] = f * (cur.inv() * goal[b]).as_rotvec() - .06 * f * D_.qvel[j:j + 3]
        if lay:
            w = float(ramp_(s, lay[0], lay[1]) * (1 - .9 * ramp_(s, lay[2] - .7, lay[2])))
            D_.qfrc_applied[6:] -= 5. * float(ramp_(s, lay[2] - .2, lay[2] + .7)) * D_.qvel[6:]  # and then he lies still
            for b, (K, to) in lay[3].items():
                f = K * w; j = M.jnt_dofadr[jn[b]]; p = M.jnt_qposadr[jn[b]]
                if b in HINGE: D_.qfrc_applied[j] += f * (to * D - D_.qpos[p]) - .12 * f * D_.qvel[j]
                else: cur = Rot.from_quat(np.roll(D_.qpos[p:p + 4], -1)); D_.qfrc_applied[j:j + 3] += f * (cur.inv() * Rot.from_euler('xyz', to, degrees=True)).as_rotvec() - .12 * f * D_.qvel[j:j + 3]
        for b, a, e, F_, at in push:
            if a <= s < e: Rb = D_.xmat[bi[b]].reshape(3, 3); fv = np.array(F_, float) * np.sin(np.pi * (s - a) / (e - a)); D_.xfrc_applied[bi[b], :3] = fv; D_.xfrc_applied[bi[b], 3:] = np.cross(Rb @ np.array(at) + D_.xpos[bi[b]] - D_.xipos[bi[b]], fv)
        mujoco.mj_step(M, D_)
    return P, Rr
def ramp_(s, a, b): return ease(np.clip((s - a) / max(b - a, 1e-3), 0, 1))
LIMBS = [(b + q, r) for q in ('_l', '_r') for b, r in (('thigh', .08), ('calf', .058), ('lowerarm', .045), ('hand', .036))]
def hands_up(m, least=.048):
    """the wrist gives until the finger tips lie on the sand and not in it"""
    for _ in range(3):
        J = m.J
        for q, s in (('l', 1), ('r', -1)):
            i = ID[f'hand_{q}']; w = J[:, i]; x = m.R[:, i] @ (X * s); tip = w + x * .17; low = np.maximum(0, least - tip[:, 1]); a = gaussian_filter1d(np.maximum(low, gaussian_filter1d(low, 1.5)), 1.) / .17; ax = np.cross(x, Y); ax /= np.maximum(np.linalg.norm(ax, axis=1, keepdims=True), 1e-6); m.R[:, i] = Rot.from_rotvec(ax * np.minimum(a, 1.)[:, None]).as_matrix() @ m.R[:, i]
def flat_feet(m, P, R):
    """a clip knows no roll of the foot. A foot that lies on its side came out standing on its toes, and shin and thigh hung over the sand with it: the pitch is taken from how high the ankle really lies"""
    J = SK.fk(P, R)
    for i, q in enumerate('lr'):
        up, along = SK.rest[f'foot_{q}'][1] - SK.rest[f'ball_{q}'][1], np.hypot(*(SK.rest[f'ball_{q}'] - SK.rest[f'foot_{q}'])[[0, 2]]); r = np.hypot(up, along); y = np.maximum(m.ball[:, i, 1], BALL); want = np.arcsin(np.clip((J[:, ID[f'foot_{q}'], 1] - y) / r, -.95, .95)) - np.arctan2(up, along)
        old = m.pitch[:, i].copy(); k = 1 - np.abs(R[:, ID[f'foot_{q}']][:, 1, 1]); k = gaussian_filter1d(ramp(k, .25, .7), 3, mode='nearest'); m.pitch[:, i] = gaussian_filter1d(mix(old, np.clip(want, -30 * D, 80 * D), k), 3.5, mode='nearest')
        p = m.pitch[:, i]; reach = along * np.cos(p) - up * np.sin(p); toe = np.stack([np.sin(m.yaw[:, i]), np.cos(m.yaw[:, i])], -1); m.ball[:, i][:, [0, 2]] = mix(m.ball[:, i][:, [0, 2]], J[:, ID[f'foot_{q}']][:, [0, 2]] + toe * reach[:, None], k[:, None])  # and the ankle over its true place, or the leg is too short for it
def fallen(name, P, R, m0, F, blend=(.0, .12), **meta):
    """the fall as a clip"""
    R = smooth_rot(R[:F], .7); P = gaussian_filter1d(P[:F], .7, axis=0, mode='nearest'); m = body(Take(P, R, SK)); a = m0; k = ramp(m.t, *blend); n = min(F, a.F)
    for i in (0, 1): m.yaw[:, i] = a.yaw[0, i] + np.unwrap(np.angle(np.exp(1j * (m.yaw[:, i] - a.yaw[0, i])))); m.ball[:, i] = lerp(tile(a.ball[0, i], F), m.ball[:, i], k); m.pitch[:, i] = mix(a.pitch[0, i], m.pitch[:, i], k); m.yaw[:, i] = mix(a.yaw[0, i], m.yaw[:, i], k)
    w = np.stack([np.hypot(m.R[:, ID[f'foot_{q}']][..., 0, 0], m.R[:, ID[f'foot_{q}']][..., 2, 0]) ** 4 + 1e-3 for q in 'lr'], -1)  # a foot that lies on its side has no heading: there it keeps the one before and after
    for i in (0, 1): m.yaw[:, i] = gaussian_filter1d(gaussian_filter1d(w[:, i] * m.yaw[:, i], 3, mode='nearest') / gaussian_filter1d(w[:, i], 3, mode='nearest'), 2.2, mode='nearest'); m.pitch[:, i] = gaussian_filter1d(m.pitch[:, i], 1.5, mode='nearest')
    flat_feet(m, P, R)
    J = m.J  # the knee stays where the fall has it
    for i, q in enumerate('lr'): h, c, f = J[:, ID[f'thigh_{q}']], J[:, ID[f'calf_{q}']], J[:, ID[f'foot_{q}']]; d = unit(f - h); v = c - h; v = unit(v - d * dot(v, d)); toe = np.stack([np.sin(m.yaw[:, i]), 0 * m.t, np.cos(m.yaw[:, i])], -1); m.knee[:, i] = gaussian_filter1d(v * 3 - .75 * toe - [0, .1, 0], 1, axis=0, mode='nearest')
    m.ball[..., 1] = np.maximum(m.ball[..., 1], BALL); m.air = 95; m.on[:] = False; own = armset(m); above(m, 1); m.legs(); [(above(m, 1, LIMBS), m.legs()) for _ in range(3)]; hands_up(m); standing(m); m.on &= np.linalg.norm(np.gradient(m.ball, axis=0), axis=2) * FPS < .06; m.curl[:] = .40; m.P0, m.R0 = P, R; return m.done(name, raw=1, **meta)
def falls():
    """three ways down from offerHold. A push stands for the point that goes in and for the way in which the weight happens to tip"""
    a = offerHold(); R0, P0 = a.R[0], a.P[0].copy(); O = (0, 0, 0); C = (0, .12, 0); out = []; blade = lambda z: ('spine_03', 0, .12, (0, -240, z), (0, .18, .05))
    soft = dict(thigh=(260, .20, .55, .01), calf=(120, .05, .30, .01), foot=(20, .2, .6, .1), spine_01=(420, .25, .85, .02), spine_02=(380, .25, .80, .02), spine_03=(320, .25, .75, .02), head=(38, .34, .80, .02), upperarm=(16, .10, .40, .03), lowerarm=(8, .10, .40, .05)); late = {**soft, 'thigh': (260, .5, 1.0, .02), 'spine_01': (420, .5, 1.1, .03), 'spine_02': (380, .5, 1.1, .03), 'spine_03': (320, .5, 1.1, .03), 'head': (38, .15, .5, .02)}
    legs = lambda l, r_, kl, kr, K=90: {'thigh_l': (K, l), 'thigh_r': (K, r_), 'calf_l': (K * .6, kl), 'calf_r': (K * .6, kr)}; arms_ = lambda l, r_, el, er: {'upperarm_l': (7, l), 'upperarm_r': (7, r_), 'lowerarm_l': (2.5, el), 'lowerarm_r': (2.5, er)}  # S
    LAY = dict(collapse=(.9, 1.6, 2.6, {**legs((-38, 0, 4), (-14, 0, -8), 62, 28), **arms_((0, 20, 5), (0, 0, 20), 30, 40)}), collapse2=(.75, 1.7, 2.9, {**legs((-10, 0, 12), (-24, 0, -14), 14, 46, 130), **arms_((0, 0, -42), (0, 0, 18), 30, 62)}), collapse3=(.8, 1.6, 2.6, {**legs((-34, 0, 6), (-12, 0, -8), 55, 22), **arms_((0, 0, -20), (0, 0, 40), 45, 60)}))
    for n, to_, T1, tone, push in (
        ('collapse', 'lieside', 3.8, soft, [blade(0), ('pelvis', .04, .50, (-70, -60, -230), O), ('spine_03', .30, .90, (-95, 0, -45), C)]),  # he sinks into himself and goes over to his right, away from the board that lies before him
        ('collapse2', 'lieback', 4.1, late, [blade(-60), ('pelvis', .04, .55, (30, -60, -260), O), ('spine_03', .15, .70, (50, 0, -160), C)]),  # he sits down on his heels and goes over backwards; the knees stand for a moment and tip to his left
        ('collapse3', 'lieleft', 3.8, late, [blade(-60), ('pelvis', .04, .45, (110, -80, -160), O), ('spine_03', .20, .80, (70, 0, -130), C)])):  # he tips over to his left like a felled tree
        P, R = ragdoll(R0, P0, tone, push, T1, helmet=.035, lay=LAY[n]); m = fallen(f'all/{n}', P, R, a, len(P), meet=.0, to=to_, limp=[.12, .45]); m.meta['land'] = [round(float(m.t[np.argmax(m.J[:, ID['spine_03'], 1] < .24)]), 2)]; out.append(m)
        e = Move(Take(np.repeat(m.P[-1:], 4, 0), np.repeat(m.R[-1:], 4, 0), SK)); e.ball[:], e.yaw[:], e.pitch[:], e.knee[:], e.on[:] = m.ball[-1:], m.yaw[-1:], m.pitch[-1:], m.knee[-1:], True; e.curl[:] = .40; out.append(e.done(f'all/{to_}', raw=1, dead=1))
    return out

# ---- the winner, and men who stand
def upright(name, F, loop, feet=(.13, .10, 6, -.13, -.10, -24), src=('113_21', 60)):
    """a recorded man who only stands, F pictures long"""
    m = person(name, src[0], src[1], src[1] + F, 20 if loop else 0, still=True, feet=feet); assert m.F == F, (name, m.F); return m
SWORD = dict(wr=(-.22, -.86, .16), aim=(-.1, -.72, .7), slant=26); LONGS = dict(hoplomachus=dict(wr=(-.30, -.62, .30), aim=(-.02, 1, .10), slant=14, er=(-.6, -.6, -.7)), retiarius=dict(wr=(-.30, -.62, .30), aim=(-.02, 1, .10), slant=14, er=(-.6, -.6, -.7)))
def stalk(m, w, aim, pole=(1, -.35, -.15)):
    """the left fist round an upright stalk: the stalk is the z of the hand (thumb side), 0.085 along the fingers from the wrist"""
    F = m.F; d = unit(row(aim, F)); m.arm('l', row(w, F), row(pole, F), lambda f, n: bent(grasp(f, n, d, 1, 3 * D, None, m.mode == 'wrap'), f, 1), .55, calm=1.6); m.curl[:, 0] = 1
def triumph(m, br, x, tired=1., run=0.):
    """the breast comes up, the back is hollow, but the breath is still short"""
    twist(m, 0, -5 - 2.4 * br * tired + 5 * run, 0, hips=.1); m.heave = 5 * br * tired
def palm_arm(m, x, sway=1., low=0.):
    """x: 0 to 1 through the loop. The arm is up and heavy: the hand drifts, sinks and is pushed up again"""
    s = m.J[:, ID['upperarm_l']]; Q = axis(Y, yaw_of(m.R[:, 3]) * .6); sink = .5 - .5 * np.cos(2 * np.pi * x + .8); w = np.sin(2 * np.pi * 2 * x + .4) * sway; stalk(m, s + app(Q, cols(.57 + .02 * w + .01 * sink, .755 - .03 * sink - low, .26 + .03 * np.sin(2 * np.pi * x))) * LA, cols(.16 + .12 * w, 1, -.10 + .08 * np.sin(2 * np.pi * 2 * x + 1.4) * sway))
def palms():
    o = []
    for k in ('all', 'hoplomachus', 'retiarius'):
        arm = LONGS.get(k, SWORD); F = 195; m = upright(f'{k}/palmHigh', F, True); x = np.arange(F) / F; br = gaussian_filter1d(gasp(rounds(F, 3, .05, 6)), 1.5, mode='wrap'); triumph(m, br, x); look9 = np.sin(2 * np.pi * x + 2); m.R[:, 5] = ypr(16 * look9, -13 - 2 * br + 5 * np.sin(4 * np.pi * x), 0); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs(); hold(m, **arm); palm_arm(m, x); o.append(m.done(m.name, True, stalk='left', own=1))
        m = walk(f'{k}/palmWalk', 'Male2_B3_Walk', 53, 85); x = np.arange(m.F) / m.F; triumph(m, .5 + .4 * np.sin(2 * np.pi * x), x, .6); m.R[:, 5] = slerp(m.R[:, 5], ypr(0 * x, -9 + 0 * x, 0 * x), .6); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs(); hold(m, **arm, swing=.2 if k != 'all' else .35); palm_arm(m, x * 0 + .1, 0.); J = m.J; o.append(m.done(m.name, True, stalk='left'))
        m = jog(f'{k}/palmRun'); x = np.arange(m.F) / m.F; hold(m, **({**arm, 'wr': (-.30, -.55, .42), 'aim': (-.05, 1, .35)} if k != 'all' else dict(wr=(-.30, -.62, .34), aim=(-.12, -.10, 1), slant=26, er=(-.8, -.4, -.8))), swing=.35); palm_arm(m, x * 0 + .1, 0., .02); o.append(m.done(m.name, True, stalk='left'))
    return o
def jog(name, a=7, b=31):
    """a run in heavy kit: the recorded run, slower and closer to the ground, with the feet down for longer than in the recording"""
    t = load('Male2_C3_Run', SK); n = b - a; L = 4; c = t.cut(a, b + L); d = c.P[n] - c.P[0]; c = c.turn(-np.arctan2(d[0], d[2])); d = c.P[n] - c.P[0]; d[1] = 0; c.P -= d * (np.arange(len(c)) / n)[:, None]; q = closed(c, L); mid = q.P.mean(0); q = q.move(-mid[0], -mid[2]); q = Take(np.concatenate([q.P, q.P[:1]]), np.concatenate([q.R, q.R[:1]]), SK).at(np.arange(0, n - 1e-6, n / 25)); F = len(q)
    y = q.P[:, 1]; q.P[:, 1] = y.mean() - .055 + (y - y.mean()) * .6; m = Move(q, True); i0 = np.arange(F)
    for i in (0, 1):  # the foot is down from a little before the recorded stand to a little after it
        z = m.ball[:, i, 1]; mid_ = int(np.argmin(gaussian_filter1d(z, 1.5, mode='wrap'))); u = (i0 - mid_ + F / 2) % F - F / 2; m.on[:, i] = np.abs(u) <= 5; hi = ease((np.abs(u) - 5) / 7); m.ball[:, i, 1] = BALL + np.maximum(z - BALL, .02) * hi * .85; m.pitch[:, i] = np.where(m.on[:, i], np.clip(m.pitch[:, i], -8 * D, 30 * D), np.clip(m.pitch[:, i], -25 * D, 75 * D)); m.pitch[:, i] = gaussian_filter1d(m.pitch[:, i], 1.6, mode='wrap'); m.yaw[:, i] = gaussian_filter1d(m.yaw[:, i], 1.5, mode='wrap'); m.ball[:, i] = gaussian_filter1d(m.ball[:, i], .8, axis=0, mode='wrap')
    m.air = 75; twist(m, 0, 4, 0, hips=.3); m.gaze((0, 1.9, 6), .6, 0); m.legs(); m.src = q; return m.done(name, True, speed=2.3, step=round(2.3 * F / FPS, 3))
def takes():
    """the left hand goes out, waits a moment for the weight, takes it"""
    o = []
    for n, e in (('takeThing', 1.7), ('takePalm', 2.5)):
        t = secs(e); F = len(t); m = upright(f'all/{n}', F, False); g = bump(t, .10, .68, .90, 1.45) if n == 'takeThing' else bump(t, .10, .68, .90, 1.5); twist(m, -9 * g, 9 * g + (0 if n == 'takeThing' else -5 * ramp(t, 1.0, 2.2)), 0, hips=.3); m.P += cols(.0, -.012 * g, .035 * g); back_ = m.R[:, 5].copy(); look(m, .75 * bump(t, .05, .35, 1.0, 1.6), (.10, 1.12, .75)); m.legs(); hold(m, **SWORD)
        s = m.J[:, ID['upperarm_l']]; h0 = (.12, -.93, .14); f_ = lambda v: tile(v, F)
        if n == 'takeThing':
            w = keys(t, (0, h0), (.36, (.10, -.62, .52)), (.70, (-.12, -.34, .90)), (.86, (-.12, -.36, .90)), (1.35, (.02, -.62, .52)), (e, (.02, -.64, .50))); k = ramp(t, .15, .6); reach(m, 'l', s + w * LA, (1, -.6, -.5), lerp(f_((0, -1, .2)), f_((-.12, .10, 1)), k), lerp(f_((-1, 0, 0)), f_((-.35, .93, 0)), k), .35, own=.4); m.curl[:, 0] = keys(t, (0, .4), (.35, .12), (.68, .12), (.82, .72), (e, .72))
        else:
            w = keys(t, (0, h0), (.36, (.10, -.60, .55)), (.70, (-.10, -.24, .92)), (.86, (-.10, -.24, .92)), (1.45, (.16, -.02, .72)), (2.15, (.56, .72, .29)), (e, (.57, .745, .27))); k = ramp(t, .12, .55); stalk(m, s + w * LA, lerp(f_((.1, -.2, 1)), f_((.20, 1, -.06)), k), (1, -.6, -.4)); m.curl[:, 0] = keys(t, (0, .4), (.35, .12), (.68, .12), (.82, 1), (e, 1)); m.meta['stalk'] = 'left'
        j = int(.78 * FPS); H = m.J[j, ID['hand_l']] + m.R[j, ID['hand_l']] @ np.array([.085, -.026, 0]); o.append(m.done(m.name, half=.15, meet=.78, free=e - .25, mark=[round(float(v), 2) for v in H], to='palmHigh' if n == 'takePalm' else None))
    m = o[0]; q = Move(Take(m.P, m.R, SK).mirror()); q.ball, q.yaw, q.pitch, q.knee, q.on = m.ball[:, ::-1] * [-1, 1, 1], -m.yaw[:, ::-1], m.pitch[:, ::-1], m.knee[:, ::-1] * [-1, 1, 1], m.on[:, ::-1]; q.curl = m.curl[:, ::-1]; f = upright('x', q.F, False); d = f.ball[:1] - q.ball[:1]  # the right hand: the same man in the glass, on the feet of the others
    q.ball[:], q.yaw[:] = f.ball[:1], f.yaw[:1]; q.P += cols(*(d.mean((0, 1)) * [1, 0, 1])); q.legs(); hung(q, 'l'); o.append(q.done('all/takeThingR', **{**m.meta, 'mark': [-m.meta['mark'][0], *m.meta['mark'][1:]]})); return o
def salute():
    """the arm with the weapon goes up to the box, stays, comes down"""
    t = secs(3.0); F = len(t); m = upright('all/salute', F, False); g = bump(t, .10, .80, 1.95, 2.8); twist(m, 5 * g, -6 * g, 0, hips=.2); m.R[:, 5] = slerp(m.R[:, 5], ypr(0 * t, -14 + 0 * t, 0 * t), ramp(t, .05, .6) * (1 - ramp(t, 2.0, 2.7))); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs(); s = m.J[:, ID['upperarm_r']]
    w = keys(t, (0, (-.22, -.86, .16)), (.42, (-.30, -.30, .66)), (.86, (-.16, .74, .54)), (1.05, (-.16, .76, .52)), (1.95, (-.16, .74, .52)), (2.45, (-.28, -.30, .62)), (3.0, (-.22, -.86, .16))); a = keys(t, (0, (-.1, -.72, .7)), (.42, (-.12, .25, 1)), (.86, (0, 1, .32)), (1.95, (0, 1, .32)), (2.45, (-.12, .15, 1)), (3.0, (-.1, -.72, .7))); m.weapon(s + w * LA, unit(a), None, lerp(tile((-.7, -.6, -.6), F), tile((-1, -.3, .1), F), g), 24); hung(m, 'l'); return m.done('all/salute', meet=.9, free=2.7)
# ---- referee and attendants
def referee():
    st = dict(slant=14); f = (.14, .09, 8, -.15, -.08, -26); t = secs(1.5); F = len(t); m = upright('referee/grant', F, False, f, ('77_02', 10)); k = ramp(t, .08, .85); up = 1 + .04 * np.sin(np.clip((t - .85) / .4, 0, 1) * np.pi); twist(m, 0, -6 * k, 0, hips=.2); nod(m, 0, -5 * k); m.legs(); f_ = lambda a, b: lerp(tile(a, F), tile(b, F), k); arc = (4 * k * (1 - k))
    hold(m, wr=f_((-.20, -.66, .44), (-.16, .86, .28)) * up[:, None] + cols(-.12 * arc, 0, .30 * arc), aim=f_((-.02, -.42, 1), (.05, 1, .12)) + cols(0, 0, .6 * arc), er=f_((-.8, -.5, -.6), (-1, -.2, .1)), hl=f_((.16, -.88, .20), (.42, .66, .46)) + cols(.10 * arc, 0, .25 * arc), pl=f_((-1, 0, .1), (0, .1, 1)), fl=f_((0, -1, .15), (.15, 1, .1)), el=f_((.6, -.7, -.5), (1, -.5, -.1)), **st); m.curl[:, 0] = .4 - .3 * k; o = [m.done(m.name, meet=.8, free=1.2)]
    F = 180; m = upright('referee/holdArm', F, True, (.13, .20, 10, -.15, -.16, -36), ('77_02', 10)); x = np.arange(F) / F; twist(m, -8, 5, 0, hips=.3); m.gaze((.25, 1.45, .8), .5, 0); m.legs(); s = np.sin(2 * np.pi * x); H = cols(.19 + .006 * s, 1.10 + .006 * np.sin(4 * np.pi * x), .50); hold(m, wr=(-.20, -.70, .36), aim=(.05, 1, .10), er=(-.8, -.5, -.6), **st); reach(m, 'l', H, (1, -.7, -.2), (-.45, .10, .9), (.0, -1, .15), .62, own=.4); o.append(m.done(m.name, True, mark=[.17, 1.06, .59])); return o
OFFER_AT = (.0, 1.02, .50)
def offering():
    """holds out a tray or a bag on both flat hands, a little bowed: he stands below the man he serves"""
    o = []; F = 180
    for n in ('offerThing', 'offerWalk'):
        m = upright(f'staff/{n}', F, True, src=('77_02', 10)) if n == 'offerThing' else walk(f'staff/{n}', 'Male2_B3_Walk', 53, 85); x = np.arange(m.F) / m.F; twist(m, 0, 8 if n == 'offerThing' else 3, 0, hips=.4); nod(m, 0, 6); m.legs(); y = .006 * np.sin(2 * np.pi * 2 * x)
        for q, s in (('l', 1), ('r', -1)): reach(m, q, cols(s * .135, OFFER_AT[1] - .035 + y, OFFER_AT[2] - .13), (s, -.7, -.3), (-s * .12, .05, 1), (-s * .42, 1, 0), .18, own=.3)
        o.append(m.done(m.name, True, mark=list(OFFER_AT)))
    return o
BESIDE = .66  # S  metres from the helper to the man he lifts, who stands or kneels at his right hand and looks the same way. attend.js puts him there
def helpers():
    """the man who helps: his left hand under the other's left elbow, the right flat on his back. helpUp runs together with all/helped and both hands stay on him"""
    o = []; h = helped(); T = h.F
    def grip(m, el, ba, lean_):  # el: his elbow, ba: his back, both in the frame of the helper
        reach(m, 'l', el + cols(.105, -.045, .045), (.8, -1, -.35), (-1, .25, .18), (-.25, 1, .1), .55, own=.25); reach(m, 'r', ba + cols(.10, -.01, -.035), (.2, -.7, -1), (-1, .22, .10), (-.05, .05, 1), .16, own=.25)
    def pts(k): J, R = h.J[k], h.R[k]; at = np.array([-BESIDE, 0, 0]); return J[:, ID['lowerarm_l']] + at, J[:, ID['spine_03']] + (R[:, 3] @ np.array([.03, .05, -.135])) + at
    def stooped(m, d, br=0.):  # d: 1 bent down to a kneeling man, 0 upright
        d = np.broadcast_to(np.asarray(d, float), (m.F,)); m.P += cols(0 * d, -.03 - .17 * d, -.05 * d); twist(m, -16 - 8 * d, 5 + 30 * d + 1.2 * br, 7 * d, hips=.45); m.R[:, 5] = ypr(-42 + 0 * d, 20 + 14 * d, 0 * d); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs()
    feet = (.15, .13, 6, -.13, -.14, -20); d0 = 1 - ramp(np.arange(T) / FPS, .9, 3.0)
    F = 120; m = upright('staff/helpLow', F, True, feet); x = np.arange(F) / F; stooped(m, 1., np.sin(4 * np.pi * x)); z = np.full(F, 12); grip(m, *pts(z), 1); o.append(m.done(m.name, True))
    m = upright('staff/helpUp', T, False, feet); stooped(m, d0); grip(m, *pts(np.maximum(np.arange(T), 12)), d0); o.append(m.done(m.name, meet=.35, to='helpArm'))
    F = 180; m = upright('staff/helpArm', F, True, feet); x = np.arange(F) / F; stooped(m, 0., np.sin(4 * np.pi * x)); grip(m, *pts(np.full(F, T - 1)), 0); o.append(m.done(m.name, True))
    m = walk('staff/helpWalk', 'Male2_B3_Walk', 53, 85); twist(m, -9, 5, 0, hips=.1); m.R[:, 5] = ypr(-14 + 0 * m.t, 8 + 0 * m.t, 0 * m.t); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs(); grip(m, *pts(np.full(m.F, T - 1)), 0); o.append(m.done(m.name, True)); return o
POLE = (.27, .765, .02)  # S  where the fists close round the poles of the bier, both men alike: half the distance between the poles, height, forward
def bier():
    """two men carry, arms straight, shoulders drawn down by the weight, short steps. The hands stay where the poles are; the bodies move above them"""
    o = []; Q = {}
    def fists(m, h=POLE, y=0.):
        for q, s in (('l', 1), ('r', -1)):
            to_ = cols(s * h[0], row((0, h[1], 0), m.F)[:, 1] + y, h[2]) if np.ndim(h[1]) == 0 else cols(s * h[0], h[1] + y, h[2]); d = tile((0, 0, 1), m.F); g = to_ + cols(0, .085, 0) + cols(s * .012, 0, 0); m.arm(q, g, tile((s, .1, -.7), m.F), lambda f, n: frames(X * s, -Y, tile((-s * .18, -1, .0), m.F), tile((-s, .18, 0), m.F)), calm=1.0); m.curl[:, 0 if q == 'l' else 1] = 1
    def load_(m, br, front, k=1.):
        twist(m, 0, k * (7 if front else 5), 0, hips=.45); m.heave = -7 * k + 2 * br; m.gaze((0, 1.5, 7) if front else (0, .85, 1.6), .55, 3)
    for n, front in (('Front', 1), ('Back', 0)):
        F = 180; m = upright(f'staff/bier{n}', F, True, (.14, .09, 8, -.14, -.07, -18), ('113_21', 60) if front else ('77_02', 10)); x = np.arange(F) / F; br = np.sin(2 * np.pi * 2 * x); m.P[:, 1] -= .025; load_(m, br, front); m.legs(); fists(m, y=.004 * br); o.append(m.done(m.name, True, pole=list(POLE))); Q[n] = m
        m = walk(f'staff/bier{n}Walk', 'Male1_B20_WalkWithBox', 62, 99); x = np.arange(m.F) / m.F; m.P[:, 1] -= .02; m.P[:, 1] = m.P[:, 1].mean() + (m.P[:, 1] - m.P[:, 1].mean()) * .7; load_(m, 0 * x, front); m.legs(); y = m.J[:, B('upperarm_l', 'upperarm_r'), 1].mean(1); y = y - y.mean(); fists(m, y=.5 * y); o.append(m.done(m.name, True, pole=list(POLE)))
    # down to the poles and up with them: knees and hips, the back stays long; the weight comes onto the arms before anything moves
    for n, front in (('lift', 1), ('lower', 1)):
        t = secs(3.1); F = len(t); u = t if n == 'lift' else t[::-1]; m = upright(f'staff/{n}', F, False, (.14, .09, 8, -.14, -.07, -18)); d = ramp(u, .10, 1.0) * (1 - ramp(u, 1.42, 2.55)); heave = bump(u, 1.30, 1.55, 1.75, 2.5); on = ramp(u, 1.22, 1.50); m.P += cols(0, -.40 * d - .025 * ramp(u, 1.3, 2.6), -.135 * d + .02 * heave); twist(m, 0, 33 * d + 7 * on * (1 - d) + 5 * heave, 0, hips=.55); nod(m, 0, -4 * d); m.R[:, 5] = swing_to(m.R[:, 5], m.R[:, 3], 58 * D); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.knee[:, 0] = lerp(m.knee[:, 0], tile((.45, .2, 1), F), d); m.knee[:, 1] = lerp(m.knee[:, 1], tile((-.45, .2, 1), F), d); m.heave = -7 * on; m.legs()
        hung(m, 'l', .12 + .26 * d, .10); hung(m, 'r', .12 + .26 * d, .10); free_ = armset(m); y = lerp(tile((0, .13, 0), F), tile((0, POLE[1], 0), F), ramp(u, 1.42, 2.62))[:, 1]; fists(m, (POLE[0], y, POLE[2])); armmix(m, free_, armset(m), ramp(u, .35, .98)); m.curl[:] = np.where(u < 1.15, .3, 1)[:, None] if n == 'lift' else np.where(u < 1.10, .3, 1)[:, None]; o.append(m.done(m.name, meet=round(1.42 if n == 'lift' else 3.1 - 1.42, 2), pole=list(POLE), low=.13, to='bierFront' if n == 'lift' else None))
    return o
# ---- the other thrust: from close by, the blade upright, point down, behind the collar bone. The fist is above the head and only sinks
def blow2(k):
    fork, spear = k == 'retiarius', k == 'hoplomachus'; m = rider(k, 'Male2_E3_CrossLeft', True, ((0, 8), (.9, 12), (1.35, 20), (1.6, 23), (2.9, 60)), 2.9, .3); t = m.t; F = m.F; a, h = .95, 1.36; u = ramp(t, .12, a); e = ramp(t, h - .19, h); e2 = e * (1 - ramp(t, 1.72, 2.35)); off = ramp(t, 1.72, 2.65); stepping(m, (0, .16, .46, .0, .12), (0, 2.25, 2.5, .0, -.12)); raise_ = u * (1 - e)
    m.P += cols(0, .025 * raise_ - .085 * e2, .05 * u * (1 - off) + .06 * e2); twist(m, -10 * raise_ + 9 * e2, -5 * raise_ + 19 * e2, -3 * raise_, hips=.3); m.pitch[:, 1] = np.maximum(m.pitch[:, 1], 20 * D * e2)
    mark = np.array([-.03, .93 * U, 1.22 if fork else 1.08 if spear else .74]); G = tile(m.g['w'], F) + rest_of(m)['r'] * .7; g0 = unit(np.array(m.g['aim'], float)); L = 1.42 if fork else 1.16 if spear else .50
    a2 = unit(np.array([.05, -.42, 1.])) if fork else unit(np.array([.06, -.72, 1.])) if spear else unit(np.array([.06, -1, .16])); hit = mark - a2 * L - (0 if fork or spear else np.array([0, -.04, 0])); top = hit - a2 * (.34 if fork else .30 if spear else .21); top = top if not fork else hit - a2 * .26; mid = np.array([-.44, 1.20 * U, .18]) if not (fork or spear) else lerp(m.g['w'], top, .5)
    W = keys(t, (0, m.g['w']), (.45, mid), (a, top), (h - .19, top), (h, hit), (1.72, hit), *([(2.15, lerp(hit, np.asarray(m.g['w'], float), .55) + np.array([-.02, .04, 0]))] if fork else [(2.10, top - np.array([0, .06, .06])), *([] if spear else [(2.45, lerp(np.asarray(m.g['w'], float), top, .4) + np.array([-.10, 0, 0]))])]), (2.9, m.g['w'])); W = W + (G - tile(m.g['w'], F)) * (1 - u + off * u)[:, None]; A = unit(keys(t, (0, g0), (.45, (-.1, .55, 1) if not (fork or spear) else lerp(g0, a2, .5)), (a, a2), (1.85 if fork else 2.05, a2), (2.7 if fork else 2.8, g0), (2.9, g0))) if fork or spear else unit(keys(t, (0, g0), (.50, (.30, -.25, 1)), (a, a2), (2.05, a2), (2.45, (.25, -.35, 1)), (2.9, g0)))
    q = np.maximum(u * (1 - off), 0); m_ = finish(m, 'deathblow2', c=cols(.16 * q, -.20 * q, -.06 * q), n=cols(.40 * q, 0, 0), w=W - G, aim=A, far=(.30 if fork else -.06) * q, pole=lerp(tile(m.g['pole'], F), tile((-1, .15, -.2) if not (fork or spear) else (-1, -.3, -.35), F), q), at=(0, .95, 1.3), gaze=1, down=0, hit=h, ready=a, by=.19, free=2.6, mark=[round(float(v), 2) for v in mark], aim_='down'); m_.meta['aim'] = m_.meta.pop('aim_'); return m_
def blows2(): return [blow2(k) for k in TYPES if k != 'retiarius']  # his net arm flips at the elbow when the trident is raised: he keeps the old deathblow
# ---- the box: a man of 43 on a chair 0.47 m high, in a toga. The left arm carries its fold and hardly moves. Root: the ground between his feet, the same when he stands
SEAT = -.40
def emperor():
    o = []; feet = [np.array([.13, BALL, .10]), np.array([-.14, BALL, .02])]; toes = (9, -14)
    def man(F, loop, up, bow, turn=0, look_=(0, 6, 0), fwd=0., pel=None, side=0.):
        """up: 0 sits, 1 stands. bow, turn: his breast; look_: his face"""
        m = fresh(F, loop); up = np.broadcast_to(np.asarray(up, float), (F,)); go = ease(np.clip(up * 1.35, 0, 1)); rise = ease(np.clip((up - .16) / .84, 0, 1)); st = SK.hip - .018; m.P[:] = cols(-.005 + side, .565 + (st - .565) * rise, SEAT + fwd + (.035 - SEAT) * go); pelv = -7 * (1 - up) + 3 * up if pel is None else pel; b = lambda v: np.broadcast_to(np.asarray(v, float), (F,)); back(m, (b(turn) * .25, b(pelv) + b(bow) * .45, 0), (b(turn), b(bow) + 4, 0), look_)
        for i in (0, 1): m.ball[:, i] = feet[i]; m.yaw[:, i] = toes[i] * D; m.pitch[:, i] = 0; m.knee[:, i] = (.12 if i == 0 else -.16, .3, 1)
        m.legs(); return m
    def fold(m, sit): s = m.J[:, ID['upperarm_l']]; k = np.broadcast_to(np.asarray(sit, float), (m.F,)); reach(m, 'l', s + app(axis(Y, yaw_of(m.R[:, 3])), lerp(row((-.10, -.42, .62), m.F), row((-.14, -.56, .60), m.F), k)) * LA, (.8, -1, -.3), (-.65, .12, .75), (-.4, -.25, -1), .55, own=.6)
    def lap(m, out=0.): kn, hp = m.J[:, ID['calf_r']], m.J[:, ID['thigh_r']]; return lerp(kn, hp, .30) + cols(-.015, .095, .0)
    def rest(m): reach(m, 'r', lap(m), LAP[0], LAP[1], LAP[2], .22, own=.3)
    LAP = ((-1, -.5, -.6), (.10, -.10, 1), (0, -1, 0)); x_ = lambda F: np.arange(F) / F; wave = lambda x, *q: sum(a * np.sin(2 * np.pi * n * x + p) for n, a, p in q)
    F = 240; x = x_(F); br = np.sin(2 * np.pi * 2 * x); m = man(F, True, 0, 5 + .8 * br, 1.5 * wave(x, (1, 1, 0)), (6 * wave(x, (1, 1, .6), (2, .5, 2)), 9 + 2 * wave(x, (2, 1, 0)), 0)); fold(m, 1); rest(m); o.append(m.done('box/sit', True, raw=1, own=1))
    F = 330; x = x_(F); hd = np.tanh(2.2 * np.sin(2 * np.pi * x)) * 42 + 7 * np.sin(2 * np.pi * 3 * x + 1); hd = gaussian_filter1d(hd, 5, mode='wrap'); lag = np.roll(hd, 6); m = man(F, True, 0, 8 + np.sin(2 * np.pi * 3 * x), .28 * lag, (hd, 9 - 5 * np.abs(hd) / 42 + 2 * np.sin(2 * np.pi * 2 * x), 0)); fold(m, 1); rest(m); o.append(m.done('box/look', True, raw=1, own=1))
    F = 240; x = x_(F); br = np.sin(2 * np.pi * 2 * x); m = man(F, True, 0, 33 + br, 4 * np.sin(2 * np.pi * x), (5 * wave(x, (1, 1, 1)), 17 + 2 * wave(x, (2, 1, 0)), 2), fwd=.02); fold(m, .7); kn = m.J[:, ID['calf_r']]; reach(m, 'r', kn + cols(.02, .095, .09), (-1, -.5, -.6), (.25, -.45, 1), (0, -1, -.4), .3, own=.4); o.append(m.done('box/lean', True, raw=1, own=1))
    F = 240; x = x_(F); br = np.sin(2 * np.pi * 2 * x); STAND = (-.13, -.90, .16)
    def hang(m, k=1.): s = m.J[:, ID['upperarm_r']]; reach(m, 'r', s + row(STAND, m.F) * LA, (-.7, -.2, -.8), (0, -1, .15), (1, 0, .1), .4, own=.8)
    m = man(F, True, 1, 1 + .6 * br, 1.5 * np.sin(2 * np.pi * x), (4 * np.sin(2 * np.pi * x + .7), 11, 0), side=.008 * np.sin(2 * np.pi * x)); fold(m, 0); hang(m); o.append(m.done('box/stand', True, raw=1, own=1))
    for n, rev in (('rise', 0), ('down', 1)):  # the breast goes over the knees, the hand pushes on the thigh, then the knees; no haste
        t = secs(2.4 if not rev else 2.6); F = len(t); u = t / t[-1] * 2.4; u = u if not rev else 2.4 - u; up = ramp(u, .45, 1.85); bow = 5 + 30 * bump(u, .05, .72, .80, 1.75) - 4 * ramp(u, 1.4, 2.2); m = man(F, False, up, bow, 0, (0, 9 + 6 * bump(u, .2, .7, .9, 1.7), 0)); fold(m, 1 - up); rest(m); A1 = armset(m, 'r'); hang(m); armmix(m, A1, armset(m, 'r'), ramp(u, .95, 1.75)); o.append(m.done(f'box/{n}', raw=1, to='boxStand' if not rev else 'boxSit'))
    # let go: the open hand goes out to them over the sand, forward and a little down, and stays there
    t = secs(2.2); F = len(t); k = ramp(t, .15, 1.15); ov = .02 * np.sin(np.clip((t - 1.1) / .6, 0, 1) * np.pi); m = man(F, False, 1, 1 + 7 * k, 8 * k, (0 * t, 11 + 6 * k, 0)); fold(m, 0); s = m.J[:, ID['upperarm_r']]; w = keys(t, (0, STAND), (.62, (-.20, -.38, .62)), (1.18, (.02, -.06, .955)), (2.2, (.02, -.09, .95))); reach(m, 'r', s + w * LA, (-1, -.6, -.3), lerp(tile((0, -1, .15), F), tile((.02, .02, 1), F), ramp(t, .2, 1.0)), lerp(tile((1, 0, .1), F), tile((.55, .80, 0), F), ramp(t, .35, 1.1)), .4 - .28 * ramp(t, .5, 1.1), own=.4); o.append(m.done('box/grant', raw=1, meet=1.15))
    # refused: the hand, half raised, is drawn back to the breast and closes; he has turned away before it gets there
    t = secs(2.8); F = len(t); g = bump(t, .10, .70, .95, 1.55); tn = ramp(t, .85, 2.1); m = man(F, False, 1, 1 + 4 * g - 2 * tn, 6 * g + 30 * tn, (44 * ramp(t, .75, 1.7), 11 + 3 * tn, -2 * tn), side=.02 * tn); fold(m, 0); s = m.J[:, ID['upperarm_r']]; Qy = axis(Y, yaw_of(m.R[:, 3])); w = keys(t, (0, STAND), (.72, (-.02, -.26, .74)), (.92, (-.02, -.25, .74)), (1.50, (.24, -.38, .44)), (2.8, (.22, -.44, .42))); v = lambda a: app(Qy, tile(a, F)); reach(m, 'r', s + app(Qy, w) * LA, v((-1, -.8, -.2)), lerp(lerp(v((0, -1, .15)), v((.1, .25, 1)), ramp(t, .1, .7)), v((1, .15, .15)), ramp(t, .95, 1.5)), lerp(lerp(v((1, 0, .1)), v((.3, -1, .2)), ramp(t, .1, .7)), v((.1, -.1, -1)), ramp(t, .95, 1.5)), .3 + .35 * ramp(t, 1.0, 1.6), own=.4); o.append(m.done('box/refuse', raw=1, meet=1.2)); return o

FIRST = [breathe, pleaHigh, relief, helped, offer, offerHold, falls, palms, takes, salute, referee, offering, helpers, bier, blows2, emperor]
def build(names=None): return [m for f in FIRST for m in (lambda r: r if isinstance(r, list) else [r])(f())]
def store(C):
    import tempfile
    d = tempfile.mkdtemp(); moves.write(C, d); h = json.load(open(f'{d}/moves.json')); os.replace(f'{d}/moves.json', f'{OUT}/end.json'); open(f'{OUT}/end.bin', 'wb').write(open(f'{d}/moves.bin', 'rb').read())
if __name__ == '__main__': store(build())
