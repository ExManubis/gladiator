"""Cuts: builds assets/hero/cuts.bin and cuts.json, the second pack of clips, in the format of moves.bin (docs/MOVES.md, docs/BLOWS.md).
   MOCAP=<folder> python3 -I tools/hero/moves_cuts.py             builds and writes
   ... -check [word]                                              numbers for each cut, nothing is written
   ... -sheet out.jpg kind/line[:from:to:count] ...               pictures: from the front, from his right side, and what he sees himself
moves_cuts_long.py (thraex, hoplomachus, retiarius) adds its clips through cuts(C), C = {name: Move}, if the file is there.
What is recorded: hips, back, head, their timing. What is laid on top: how far the trunk turns, the road of hand and blade, the step.
Every number here is S: nobody wrote down how these men cut."""
import sys, os, json, tempfile, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]; sys.modules.setdefault('moves_cuts', sys.modules[__name__])
import moves
from moves import *
from scipy.interpolate import PchipInterpolator
ARM = sum(SK.arm); BLADE_ = .47  # metres from the middle of the fist to the point

def run(t, k):
    """smooth run through {second: value}, which does not stop on the way and does not swing past a value"""
    a = sorted(k); return PchipInterpolator(a, np.array([k[q] for q in a], float))(np.clip(t, a[0], a[-1]))
def around(axis_, ref):
    """for each picture two directions square to the axis, carried along so that they never jump"""
    d = unit(axis_); u = np.zeros_like(d); u[0] = unit(ref - d[0] * np.dot(ref, d[0]))
    for i in range(1, len(d)): u[i] = unit(u[i - 1] - d[i] * np.dot(u[i - 1], d[i]))
    return u, np.cross(d, u)
PHI, ROLL = np.arange(0, 360, 12) * D, np.arange(-84, 85, 14) * D
def strain(toth, side): return np.hypot(toth / np.where(toth > 0, 24, 42), side / 58)  # 1: as far as a wrist with a fist round a hilt goes
def wield(m, wrist, aim, edge, firm, across=.3, pins=()):
    """The arm with a sword whose edge has to look a certain way. wrist: place, aim: where the point looks, edge: where the leading edge looks, firm: 0..1 how much
    that counts just then. Elbow, slant of the hilt in the fist and roll of the blade are chosen so that shoulder, elbow and wrist are the most at ease, without jumps:
    a wrist goes 24 degrees to the thumb, 42 to the little finger, 58 to either side; a forearm turns 85 each way. across: how far the elbow may come before the breast."""
    F, g = m.F, m.g; aim = unit(aim); still = getattr(m, 'rest_arm', None); a = m.shoulder('r', wrist); ax = wrist - a; u0, v0 = around(ax, -Y); SL = np.array([0, .5, 1]) * SHAFT[m.kind] * D
    P, S, Q = (q.ravel() for q in np.meshgrid(PHI, SL, ROLL, indexing='ij')); K = len(P); e0 = unit(edge - aim * dot(edge, aim)); n0 = np.cross(aim, e0); chest_ = m.R[:, ID['spine_03']]; J = m.J; sp = J[:, ID['spine_02']]
    def pose(p, s, r):  # p, s, r: (F, k)
        pole = u0[:, None] * np.cos(p)[..., None] + v0[:, None] * np.sin(p)[..., None]; el, w, n = two_bones(a[:, None], wrist[:, None], *SK.arm, pole); f = unit(w - el); fore = frame(f, n) @ T(frame(-X, Y)); ed = e0[:, None] * np.cos(r)[..., None] + n0[:, None] * np.sin(r)[..., None]; d = np.broadcast_to(aim[:, None], ed.shape)
        c, q = np.cos(s)[..., None], np.sin(s)[..., None]; H = frame(d, ed) @ T(frame(c * Z - q * X, -c * X - q * Z)); return el, w, n, f, fore, H, pole
    full = lambda v: np.broadcast_to(v, (F, K)); el, w, n, f, fore, H, pole = pose(full(P), full(S), full(Q)); over = lambda v, a_, b_: np.maximum(0, v - a_) / b_
    def ease_of(fore, H):
        rel = np.einsum('...ji,...jk->...ik', fore, H); h = -rel[..., 0]; toth = np.degrees(np.arcsin(np.clip(h[..., 2], -1, 1))); side = np.degrees(np.arctan2(h[..., 1], -h[..., 0])); tw = np.degrees(np.arctan2(rel[..., 2, 1] - rel[..., 1, 2], rel[..., 1, 1] + rel[..., 2, 2])); return toth, side, tw
    toth, side, tw = ease_of(fore, H); c = over(strain(toth, side), .85, .12) ** 2 + over(np.abs(tw), 74, 8) ** 2 + .25 * (side / 40) ** 2 + .15 * (toth / 25) ** 2 + .25 * (tw / 60) ** 2
    lo = np.einsum('tji,tkj->tki', chest_, el - a[:, None]) / SK.arm[0]; c = c + (over(lo[..., 1], .15, .12)) ** 2 + over(-lo[..., 2], .72, .12) ** 2 + over(lo[..., 0], across, .15) ** 2 + .35 * (1 + lo[..., 1])  # the elbow: not above the shoulder, not far behind the back, not across the breast, rather low
    r = np.linalg.norm((el - sp[:, None]) * [1, 0, 1], axis=-1); c = c + over(.21 - r, 0, .04) ** 2 * (np.abs(el[..., 1] - sp[:, None, 1]) < .3); c = c + (.15 + 3 * np.asarray(firm)[:, None]) * (full(Q) / (18 * D)) ** 2 + .1 * full(1 - S / SL[-1])
    if still is not None:
        for t in (0, F - 1): c[t] += 6 * (1 - np.sum(pole[t] * unit(still['pole'] - unit(ax[t]) * np.dot(still['pole'], unit(ax[t]))), -1)) + (full(Q)[t] / (12 * D)) ** 2
    for t, ref in pins:  # there the arm lies as it will when the next blow begins: elbow and turn of the forearm
        c[t] += 14 * (1 - np.sum(pole[t] * unit(ref['pole'] - unit(ax[t]) * np.dot(ref['pole'], unit(ax[t]))), -1)) + ((tw[t] - ref['tw']) / 14) ** 2
    dp = np.abs(P[:, None] - P[None]); dp = np.minimum(dp, 2 * np.pi - dp) / D; step = (dp / 14.) ** 2 + ((S[:, None] - S[None]) / SL[-1]) ** 2 * 2 + ((Q[:, None] - Q[None]) / (16 * D)) ** 2; acc = c[0]; back = []
    for t in range(1, F): z = acc[None] + step + (np.abs(tw[t][:, None] - tw[t - 1][None]) / 22) ** 2; k = np.argmin(z, 1); back.append(k); acc = z[np.arange(K), k] + c[t]
    k = [int(np.argmin(acc))]
    for b in back[::-1]: k.append(int(b[k[-1]]))
    k = np.array(k[::-1]); sm = lambda v: gaussian_filter1d(v, 1.3, mode='nearest')[:, None]; p, s, r = sm(np.unwrap(P[k])), sm(S[k]), sm(Q[k]); el, w, n, f, fore, H, pole = (q[:, 0] for q in pose(p, s, r))
    # the wrist has the last word: what it cannot do the blade does not do
    toth, side, tw = ease_of(fore, H); m.ease = (toth, side, tw); m.pole = el - a; q = 1 / np.maximum(strain(toth, side), 1); t2, s2 = toth * q * D, side * q * D; h = -unit(np.stack([-np.cos(s2) * np.cos(t2), np.sin(s2) * np.cos(t2), np.sin(t2)], -1)); h = app(fore, h); H = np.einsum('tij,tjk->tik', swing_(H[..., 0], h), H); rel = T(fore) @ H; calm = 1 - np.asarray(firm); H = slerp(H, fore @ smooth_rot(rel, 1.6), calm)
    if still is not None:  # the first and last pictures are the guard as it stands
        q = np.maximum(1 - ease(m.t / .10), ease((m.t - m.t[-1] + .16) / .16))
    else: q = 0 * m.t
    b = [ID[f'{x}_r'] for x in ('upperarm', 'lowerarm', 'hand')]; m.R[:, b[0]] = frames(-X, Y, el - a, n); tw_ = np.clip(tw, -100, 100) * D; m.R[:, b[1]] = fore @ axis(X, tw_ * .55); m.R[:, b[2]] = H
    if still is not None:
        for i, B_ in zip(b, still['R']): m.R[:, i] = slerp(m.R[:, i], np.repeat(B_[None], F, 0), q)
    H = m.R[:, b[2]]; w = m.J[:, b[2]]; c_, q_ = np.cos(s), np.sin(s); d = app(H, c_ * Z - q_ * X)
    if still is not None: d = unit(lerp(d, np.repeat(still['d'][None], F, 0), q))
    y = unit(-H[..., 1] - d * dot(-H[..., 1], d)); m.W = np.stack([np.cross(y, d), y, d], -1); m.curl[:, 1] = 1; m.grip = w + app(H, np.array([-.085, -.026, 0])); m.edge_off = r[:, 0] / D
def swing_(a, b): return np.stack([swing(x, y) for x, y in zip(a, b)])

def cut(kind, line, src, body, hand, blade, trunk, shield, ready, hit, over, rest_, end, flow, from_, eye=False, stride=0, lunge=.13, sink=.03, free=.36, amp=.5, aim='high', across=.3, plate=None, turned=None, way=0, turn_by=.10, into=None, step=0, name=None, **meta):
    """body: {second: picture of the source}. hand: {second: wrist from the right shoulder, metres: left, up, forward}, blade: {second: where the point looks}, both in the frame of the ground;
    trunk: {second: (heading of the hips, of the breast, bend of the breast, lean)} in degrees, as in GUARD. shield: {second: how far the board gives way}, plate: {second: how it turns}.
    step: metres that the right foot goes forward past the left one, which then stays (lead 1), lunge: how far the hips go with it. name: when it is not that of the line.
    into: the clip that flows out of this one, rest_: the second at which the blade lies as at its beginning. turned: where the edge looks once the blow is caught, when that is the side from which the next one would come; way: 1 or -1, which way round the hilt, 0: the shorter one, turn_by: seconds it takes. across: see wield. eye: hand and blade are given in his own picture. stride: metres a second by which the game carries him forward in the drive, for the way of the edge. ready, hit, over: seconds at which the arm is back, the blade crosses the middle, it is caught. flow: at which a man comes in whose blade lies on that side already."""
    F = int(round(end * FPS)) + 1; t = np.arange(F) / FPS; s = source(*src); a0 = sorted(body)[0]; m = fighter(kind, s.at(warp(t, *sorted(body.items()))), s.cut(max(0, body[a0] - 3), body[a0] + 2), amp=amp); g = m.g
    pins = []
    # the trunk: the recorded man, turned further where he does not turn as far as a cut does
    gp, gc = g['pel'], g['chest']; base_ = {0: (gp[0], gc[0], gc[1], gc[2]), end: (gp[0], gc[0], gc[1], gc[2])}; want = {**{k: v for k, v in trunk.items()}, **base_}; ks = sorted(want); have = np.stack([np.unwrap(yaw_of(m.R[:, 0])), np.unwrap(yaw_of(m.R[:, 3]))], -1) / D
    at = lambda k: np.array([np.interp(k, t, have[:, 0]), np.interp(k, t, have[:, 1])]); W4 = run(t, want); add = run(t, {k: np.array(want[k][:2]) - at(k) for k in ks}); bend, lean = W4[:, 2] - gc[1], W4[:, 3] - gc[2]
    for i, k_ in ((0, 0), (1, .3), (2, .68), (3, 1)): y_ = add[:, 0] * (1 - k_) + add[:, 1] * k_; m.R[:, i] = axis(Y, y_ * D) @ m.R[:, i]; h = axis(Y, yaw_of(m.R[:, i])); b_ = (.15 + .85 * k_); m.R[:, i] = h @ axis(X, bend * b_ * D) @ axis(Z, lean * b_ * D) @ T(h) @ m.R[:, i]
    m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
    # hips and the step of the left foot
    u = bump(t, 0, ready, ready + .04, hit); a1, land, r0, r1 = ready - .02, hit - .015, hit + .26, hit + .50; go = bump(t, a1, hit, hit + (.38 if step else .14), end - .06 if step else r1 + .10); m.P = g['P'] + (m.P - g['P']) * .7; m.P += np.stack([0 * t, -sink * go - .016 * u, lunge * .62 * go - .045 * u], -1)
    q, o = (1, 0) if step else (0, 1); a1 = ready - .06 if step else a1; way_ = step or lunge; r0, r1 = (hit + .38, end - .08) if step else (r0, r1); sw = bump(t, a1, a1 + (land - a1) * .5, land - (land - a1) * .35, land) + .7 * bump(t, r0, r0 + (r1 - r0) * .4, r0 + (r1 - r0) * .6, r1); fw = ease((t - a1) / (land - a1)) - ease((t - r0) / (r1 - r0)); m.on[:] = True
    for i in (0, 1): m.ball[:, i] = m.ball[0, i]; m.pitch[:, i] = 0
    m.yaw[:, q] = m.yaw[0, q]; m.ball[:, q, 2] += way_ * fw; m.ball[:, q, 0] -= .05 * sw * bool(step); m.ball[:, q, 1] += .05 * sw; m.on[:, q] = sw < .04; m.pitch[:, q] = -.10 * sw * (t < hit); piv = np.clip(W4[:, 0] - gp[0], -8, 40); m.yaw[:, o] = m.yaw[0, o] + (0 if step else .45) * piv * D; m.hold(); m.yaw[:, o] = m.yaw[0, o] + (0 if step else .45) * piv * D
    m.pitch[:, o] = 26 * D * bump(t, a1, hit, hit + .10, hit + .42) + 5 * D * np.clip(piv / 40, 0, 1); m.gaze(); m.legs()
    # the arm in the guard, as every other clip has it
    k = fighter(kind, source('Male2_E3_CrossLeft', True).cut(0, 4), legs=0); k.gaze(); k.legs(); k.weapon(tile(g['w'], k.F), tile(g['aim'], k.F), None, g['pole'], SHAFT[kind]); b = [ID[f'{x}_r'] for x in ('upperarm', 'lowerarm', 'hand')]; KJ = k.J[0]; m.rest_arm = dict(R=k.R[0, b], d=k.W[0, :, 2], pole=KJ[b[1]] - KJ[ID['upperarm_r']])
    if eye:  # hand and blade are given as he sees them himself: fist from his eye, metres to the right, up, ahead; blade: right, up, ahead. Here they become the wrist from the shoulder and a direction in the ground's frame
        m.R[:, ID['clavicle_r']] = m.R[:, 3]; b_ = run(t, {0: 0, ready: .42, hit - .05: .85, hit + .06: 1, hit + .22: .85, end: 0}); J_ = m.J; e_ = gaussian_filter1d(J_[:, ID['head']], 1, axis=0, mode='nearest') + np.stack([.09 * b_, .08 + .08 * b_, .075 + 0 * b_], -1); s_ = J_[:, ID['upperarm_r']]; q_ = np.array([-1, 1, 1])  # .09 and .08: CLEAR of view.js
        def wr(k, v): i = int(round(min(k, end) * FPS)); w = e_[i] + np.array(v, float) * q_ - s_[i]; n = np.linalg.norm(w); return unit(w) * min(n - .085, ARM * .985)
        hand = {k: wr(k, v) for k, v in hand.items()}; blade = {k: unit(np.array(v, float)) * q_ for k, v in blade.items()}
    if into is not None:  # the end of this blow is the beginning of the next: hand, blade and elbow lie as they do there when the arm is back
        n_, i_ = into, int(round(into.meta['ready'] * FPS)) - (3 if line == 'cutD' else 0); J_ = n_.J[i_]; hand = {**hand, rest_: J_[ID['hand_r']] - J_[ID['upperarm_r']]}; blade = {**blade, rest_: n_.W[i_, :, 2]}; turned = n_.W[i_, :, 0]; pins = [(int(round(rest_ * FPS)), dict(pole=n_.pole[i_], tw=n_.ease[2][i_]))]
    m.R[:, ID['clavicle_r']] = m.R[:, 3]; sh = m.J[:, ID['upperarm_r']]; sh0 = k.J[0, ID['upperarm_r']]; g0 = g['w'] - sh0; d0 = k.W[0, :, 2]; q_ = sorted(hand)[0]; soft_ = .55 if eye else .40; hand = {q_ * .45: g0 + (np.array(hand[q_]) - g0) * soft_, **hand}; blade = {q_ * .45: unit(d0 + (unit(np.array(blade[q_], float)) - d0) * soft_), **blade}  # he does not tear the arm back
    off = run(t, {0: g0, **hand, end - .08: g0, end: g0}); wrist = sh + off; A = unit(run(t, {0: d0, **{q_: unit(np.array(v, float)) for q_, v in blade.items()}, end - .08: d0, end: d0})); wrist = gaussian_filter1d(wrist, .55, axis=0, mode='nearest'); A = unit(gaussian_filter1d(A, .55, axis=0, mode='nearest'))
    # the edge goes ahead: where the forward part of the blade travels. In the wind-up it already lies as it will start
    fine = np.arange(0, end + 1e-6, 1 / 240); near = lambda v: PchipInterpolator(t, v)(fine); pt = near(wrist) + near(A) * .40; v = np.gradient(pt, fine, axis=0) + [0, 0, stride]; v = np.stack([np.interp(t, fine, v[:, i]) for i in range(3)], -1); v = v - A * dot(v, A); sp = np.linalg.norm(v, axis=1); e_ = unit(v); e0 = k.W[0, :, 0]; ia, ib, ic = (int(round(q_ * FPS)) for q_ in (ready + .07, hit, hit + .067)); E = {0: e0, end - .10: e0, end: e0}
    for i in range(ia, ic + 1): E[t[i]] = e_[i]
    E[ready] = e_[ia]; E[ready * .5] = unit(e0 * .5 + e_[ia] * .5); E[over + turn_by] = e_[ic] if turned is None else unit(np.array(turned, float)); edge = unit(run(t, E))
    if turned is not None:  # the fist turns over evenly about the hilt, from the way the cut went to the way the next one goes
        iz = int(round((over + turn_by) * FPS)); u_ = np.zeros((iz - ic + 1, 3)); u_[0] = unit(e_[ic] - A[ic] * np.dot(e_[ic], A[ic]))
        for i in range(1, len(u_)): u_[i] = unit(u_[i - 1] - A[ic + i] * np.dot(u_[i - 1], A[ic + i]))
        z_ = unit(np.array(turned, float) - A[iz] * np.dot(turned, A[iz])); th_ = np.arctan2(np.dot(np.cross(u_[-1], z_), A[iz]), np.dot(u_[-1], z_)); th_ += 2 * np.pi * way * (th_ * way < 0); q_ = th_ * ease(np.linspace(0, 1, len(u_)))[:, None]; edge[ic:iz + 1] = u_ * np.cos(q_) + np.cross(A[ic:iz + 1], u_) * np.sin(q_); m.over_ = th_ / D
    firm = bump(t, ready, ready + .08, hit + .05, over + .04)
    m.weapon = lambda W_, A_, *q_: wield(m, W_, A_, edge, firm, across, pins); z3 = (0, 0, 0); C = run(t, {0: z3, **shield, end - .05: z3, end: z3}); N_ = run(t, {0: z3, **(plate or {}), end - .05: z3, end: z3}); dress(m, c=C, n=N_, w=wrist, aim=A); del m.weapon
    tip = m.grip + m.W[..., 2] * BLADE_; v = np.linalg.norm(np.gradient(m.J[:, ID['hand_r']], axis=0), axis=1) * FPS; m.edge = edge
    m.meta.update(aim=aim, ready=ready, hit=round(hit, 4), free=round(hit + free, 3), by=round(hit - ready, 3), flow=flow, whoosh=round(hit - .10, 3), speed=round(float(v.max()), 1), line=line, reach=round(float(tip[int(round(hit * FPS)), 2]), 2), **{'from': from_}, **meta); return m.done(f'{kind}/{name or line}', **(dict(lead=1) if step else {}))

HOOK_, CROSS_, UPPER_ = ('Male2_E5_HookLeft', True), ('Male2_E3_CrossLeft', True), ('Male2_E7_UppercutLeft', True)
NEXT_ = dict(cutR='cutL', cutL='cutR', cutD='cutU', cutU='cutD')
# S  how each of them moves. murmillo: square and heavy behind the big board, short step, sinks into the blow, slow to come back. secutor: hunts forward, long step, bent over his front knee, quick again. provocator: upright and measured, shoulders more than hips, a small step.
# hips, turn: share of the turn of hips and shoulders; bend: degrees more bent forward; drop, wide: how much further the board sinks, and goes aside, to make room for the arm
MANNER = dict(murmillo=dict(hips=.65, turn=.80, bend=3, sink=.055, near=1, stride=-1.5, lunge=.09, end=40, free=.40, drop=.07, wide=1), secutor=dict(hips=1.15, turn=1.1, bend=6, sink=.03, near=.62, stride=2, lunge=.21, end=37, free=.33, drop=.10, wide=1.2), provocator=dict(hips=.85, turn=1.15, bend=-4, sink=.012, near=.9, stride=.4, lunge=.10, end=37, free=.35, drop=.03, wide=1))
def four(kind, into={}, passing=False):
    """The short straight sword of murmillo, secutor and provocator, laid out in the picture of the man who strikes (eye=True in cut): the arm goes back only as far as he still sees hand and blade at
    the edge of his view, the blade lies aslant to his look when it crosses the middle, point trailing, and it leaves on the other side. tools/hero/eye_check.mjs measures that in the real view."""
    f = 1 / 30; out = []; M_ = MANNER[kind]; r, h = (9 * f, 18 * f) if passing else (8 * f, 14 * f); o, s, e = h + 4 * f, h + 7 * f, (M_['end'] + 8 * passing) * f; HI = dict(eye=True, stride=M_['stride'], ready=r, hit=h, over=o, rest_=s, end=e, flow=round(r - 3 * f, 3), lunge=M_['lunge'], sink=M_['sink'], free=M_['free'])
    gp, gc = (GUARD[kind].get(q, BASE[q]) for q in ('pel', 'chest')); b0, l0 = M_['bend'], M_['drop']; body = lambda T_: {k: (gp[0] + (v[0] - gp[0]) * M_['hips'], gc[0] + (v[1] - gc[0]) * M_['turn'], min(v[2] + b0, 25), v[3]) for k, v in T_.items()}; board = lambda S_: {k: (v[0] * M_['wide'], v[1] - l0 * min(1, -v[1] / .1) * (v[1] < 0), v[2]) for k, v in S_.items()}
    a, b, c, d_ = dict(murmillo=(-.17, -.19, -.05, .20), secutor=(-.22, -.24, -.01, .26), provocator=(-.17, -.19, -.05, .19))[kind]  # how far each board makes room for the arm: it is as wide as the man
    n = M_['near']; R_, L_, U_, D_ = (.25 * n, -.13, .33), (-.17 * (.55 + .45 * n), -.23, .34), (.13 * n, .06, .32), (.24 * n, -.27, .37); r_, l_, u_, d__ = (.36 * n, .87, .30), (-.55 * n, .80, .22), (-.35, .75, .45), (.88, -.38, .28)  # the four places where the arm is back: fist, blade
    out.append(cut(kind, 'cutR', HOOK_, {0: 18, r: 24, h: 29, o: 32, e: 64}, {r - 4 * f: (.27 * n, -.20, .31), r: R_, r + 2 * f: (.28 * n, -.13, .38), h - 2 * f: (.18, -.19, .46), h: (-.15, -.23, .49), h + 2 * f: (-.27, -.23, .42), o: (-.25, -.21, .38), s: L_, s + 5 * f: (.05, -.32, .32), s + 10 * f: (.25, -.42, .20)},
        {r - 4 * f: (.08, .52, .85), r: r_, r + 2 * f: (.70, .66, .26), h - 2 * f: (.92, .32, .24), h: (.54, .17, .81), h + 2 * f: (-.55, .15, .80), o: (-.74, .52, .42), s: l_, s + 5 * f: (-.35, .70, .60), s + 10 * f: (0, .35, .95)},
        body({r - 3 * f: (-28, -23, 14, 2), r: (-28, -23, 12, 2), h - 2 * f: (-14, -14, 15, 1), h: (-4, 6, 18, 0), o: (2, 20, 19, -1), s: (0, 21, 18, -1), s + 6 * f: (-18, 2, 17, 0)} if not passing else {r - 3 * f: (-30, -25, 14, 2), r: (-28, -24, 12, 2), h - 2 * f: (-4, -8, 16, 1), h: (14, 14, 18, 0), o: (26, 30, 19, -1), s: (28, 32, 18, -1), s + 7 * f: (8, 14, 17, 0)}),
        board({r - 5 * f: (.03, -.07, -.03), r: (.04, -.09, -.03), h - f: (.10, -.12, -.05), o: (.14, a, c), s: (.14, b, c + .02), s + 4 * f: (.12, b + .04, c + .03), s + 10 * f: (.02, 0, .02)}), from_='right', way=-1, into=into.get('cutR'), **({**HI, 'step': .70, 'lunge': .42, 'sink': M_['sink'] + .03, 'name': 'cutR2', 'stride': 1.2} if passing else HI)))
    if passing: return out
    out.append(cut(kind, 'cutL', HOOK_, {0: 18, r: 32, h: 46, o: 54, e: 74}, {r - 4 * f: (.06, -.30, .36), r: L_, r + 2 * f: (-.18, -.17, .39), h - 2 * f: (-.10, -.18, .47), h: (.17, -.19, .50), h + 2 * f: (.38, -.18, .42), o: (.36, -.15, .37), s: R_, s + 8 * f: (.30, -.38, .16)},
        {r - 4 * f: (-.14, .52, .85), r: l_, r + 2 * f: (-.85, .50, .25), h - 2 * f: (-.90, .32, .32), h: (-.45, .12, .88), h + 2 * f: (.50, .08, .85), o: (.66, .58, .48), s: r_, s + 8 * f: (.10, .40, .90)},
        body({r - 3 * f: (-20, 6, 18, 0), r: (-10, 16, 18, -1), h - 2 * f: (-16, 6, 17, 0), h: (-22, -8, 17, 1), o: (-30, -24, 15, 2), s: (-28, -23, 14, 2)}),
        board({r - 3 * f: (.08, -.12, -.04), r: (.12, -.15, -.07), h: (.10, -.12, -.05), o: (.06, -.06, -.02), s + 6 * f: (.0, .0, .02)}), across=.75, turn_by=.14, from_='left', way=1, into=into.get('cutL'), **HI))
    out.append(cut(kind, 'cutD', CROSS_, {0: 15, r: 18, h: 23, o: 26, e: 60}, {r - 4 * f: (.26 * n, -.08, .29), r: U_, r + 2 * f: (.16, .06, .36), h - 2 * f: (.14, .03, .44), h: (.08, -.22, .47), h + 2 * f: (.06, -.40, .39), o: (.15, -.33, .38), s: D_, s + 8 * f: (.32, -.42, .20)},
        {r - 4 * f: (.02, .52, .85), r: u_, r + 2 * f: (-.25, .85, .40), h - 2 * f: (-.22, .90, .38), h: (-.12, .45, .88), h + 2 * f: (-.03, -.42, .90), o: (.30, -.38, .86), s: d__, s + 8 * f: (.10, .10, 1)},
        body({r - 3 * f: (-32, -26, 9, 3), r: (-28, -22, 6, 4), h - 2 * f: (-18, -12, 13, 1), h: (-10, 0, 21, 0), o: (-10, 0, 23, 1), s: (-18, -10, 22, 2)}),
        board({r: (.02, -.02, .0), h - f: (.10, -.12, .02), o: (.15, -.07, .03), s + 3 * f: (.12, -.05, .03), s + 10 * f: (.01, 0, .01)}), from_='up', way=1, into=into.get('cutD'), **HI))
    out.append(cut(kind, 'cutU', UPPER_, {0: 14, r: 21, h: 26, o: 28, e: 56}, {r - 4 * f: (.33, -.30, .27), r: D_, r + 2 * f: (.23 * n, -.29, .41), h - 2 * f: (.13, -.28, .46), h: (-.19, -.16, .49), h + 2 * f: (-.25, .05, .42), o: (-.15, .10, .38), s: U_, s + 7 * f: (.24, -.20, .24)},
        {r - 4 * f: (.40, .06, .90), r: d__, r + 2 * f: (.88, -.40, .25), h - 2 * f: (.90, -.36, .25), h: (.62, -.02, .78), h + 2 * f: (-.35, .55, .75), o: (-.45, .80, .35), s: u_, s + 7 * f: (.0, .60, .80)},
        body({r - 3 * f: (-32, -26, 22, 8), r: (-28, -23, 23, 10), h - 2 * f: (-20, -16, 22, 6), h: (-8, 0, 17, 1), o: (-6, 6, 10, -3), s: (-14, -6, 9, -3)}),
        board({r - 3 * f: (.05, -.06, .0), r: (.08, -.09, .0), h - f: (d_, -.08, -.04), o: (d_, -.12, -.05), s + 4 * f: (.08, -.10, -.02), s + 10 * f: (.01, 0, .01)}), aim='low', from_='down', way=-1, into=into.get('cutU'), **{**HI, 'lunge': HI['lunge'] + .10}))
    return out
def cuts(C):
    for kind in ('murmillo', 'secutor', 'provocator'):
        a = {m.meta['line']: m for m in four(kind)}
        for m in four(kind, {k: a[v] for k, v in NEXT_.items()}): C[m.name] = m
        for m in four(kind, {'cutR': a['cutL']}, passing=True): C[m.name] = m  # the same with a step of the right foot past the left
def build():
    C = {}; cuts(C)
    if os.path.exists(os.path.join(HERE, 'moves_cuts_long.py')): import moves_cuts_long; moves_cuts_long.cuts(C)
    return C
def store(C):
    d = tempfile.mkdtemp(); moves.write(list(C.values()), d)
    for q in ('bin', 'json'): shutil.move(f'{d}/moves.{q}', f'{OUT}/cuts.{q}')
    os.rmdir(d)

# ---- numbers and pictures
def seg(p, q, a, b):
    """nearest distance of the stretches p-q and a-b, for each picture, and the place along the first"""
    k = np.linspace(0, 1, 25); P, A_ = p[:, None] + (q - p)[:, None] * k[None, :, None], a[:, None] + (b - a)[:, None] * k[None, :, None]; d = np.linalg.norm(P[:, :, None] - A_[:, None], axis=-1).reshape(len(p), -1).min(1); return d
def measure(m):
    import clip_metrics
    J = m.J; j = lambda b: J[:, ID[b]]; g0, d = m.grip, m.W[..., 2]; root = g0 + d * .05; tip = g0 + d * BLADE_; M_ = m.meta; h, r = int(round(M_['hit'] * FPS)), int(round(M_['ready'] * FPS)); fine = np.arange(0, m.t[-1], 1 / 240); s = PchipInterpolator(m.t, tip)(fine); v = np.linalg.norm(np.gradient(s, fine, axis=0), axis=1); vh = float(np.interp(M_['hit'], fine, v))
    c = clip_metrics.measure(m, SHIELD, BLADE_); vt = np.gradient(g0 + d * .35, axis=0) * FPS; vt = vt - d * dot(vt, d); real = np.degrees(np.arccos(np.clip(np.abs(np.sum(unit(vt) * m.W[..., 0], 1)), 0, 1))); fast = (m.t > M_['ready'] + .09) & (m.t < M_['hit'] + .05)
    hd = j('head') + app(m.R[:, ID['head']], np.array([0, .09, .03])); body = {'head': seg(root, tip, hd - [0, .05, 0], hd + [0, .05, 0]) - .125, 'trunk': np.minimum(seg(root, tip, j('pelvis'), j('spine_02')), seg(root, tip, j('spine_02'), j('neck_01'))) - .14, 'armL': np.minimum(seg(root, tip, j('upperarm_l'), j('lowerarm_l')), seg(root, tip, j('lowerarm_l'), j('hand_l'))) - .05, 'legs': np.min([seg(root, tip, j(f'{a}_{q}'), j(f'{b}_{q}')) - .07 for q in 'lr' for a, b in (('thigh', 'calf'), ('calf', 'foot'))], 0), 'armR': seg(g0 + d * .15, tip, j('upperarm_r'), j('lowerarm_r')) - .05}
    print(f"{m.name:18s} ready {M_['ready']:.2f} hit {M_['hit']:.2f} free {M_['free']:.2f} flow {M_['flow']:.2f} end {m.t[-1]:.2f} | tip at hit x {tip[h, 0]:+.2f} y {tip[h, 1]:.2f} z {tip[h, 2]:.2f}, {vh:.1f} m/s, top {v.max():.1f} at {fine[v.argmax()]:.2f} | flat side {real[fast].max():.0f} deg at worst, {real[h]:.0f} at hit | free of " + ' '.join(f'{k} {x.min() * 100:.0f}@{x.argmin() / 30:.2f}' for k, x in body.items()))
    a, b, w = m.ease; bad = {k: round(float(x), 1) for k, x in c.items() if x > (70 if k == 'jerk' else check.LIMIT[k])}; print(f"      wrist at most {strain(a, b).max():.2f} of what it can, at the hit {strain(a, b)[h]:.2f}: thumb {a.max():.0f} little finger {-a.min():.0f} side {np.abs(b).max():.0f} forearm {w.min():.0f}..{w.max():.0f}; slide {c['slide']:.1f} cm; over the limit {bad} {getattr(m, 'worst', '')}")
def sheets(path, jobs, C, w=190, hh_=215, k=100):
    from sheet import draw; from PIL import Image, ImageDraw
    I = []
    for job in jobs:
        n, *q = job.split(':'); m = C[n]; a, b, c = (float(q[0]), float(q[1]), int(q[2])) if q else (0, m.t[-1], 12); fr = np.linspace(a * FPS, min(b * FPS, m.F - 1), c).round().astype(int); J = m.J; im = Image.new('RGB', (w * len(fr), hh_ * 2 + 150), (205, 195, 175)); d = ImageDraw.Draw(im); hw, hh = SHIELD.get(m.name.split('/')[0], (.3, .4)); nu = np.linspace(-1, 1, 7); tips = m.grip + m.W[..., 2] * BLADE_
        for x, f in enumerate(fr):
            for row, view in enumerate((0, np.pi / 2)):  # from the front, from his right side
                mid = np.array([0, 0, .15]); cx, cy = w * (x + .5), hh_ * (row + 1) - 12; ex = []
                if m.S is not None: B_, S = m.c[f] - mid, m.S[f]; ex.append(('poly', [B_ + S @ [u * hw, hh, -.12 * u * u * (hh > .4)] for u in nu] + [B_ + S @ [u * hw, -hh, -.12 * u * u * (hh > .4)] for u in nu[::-1]], (150, 40, 40)))
                g, D_ = m.grip[f] - mid, m.W[f]; e = D_[:, 0] * .035; L = BLADE_ if m.kind not in LONG else LONG[m.kind][0]; ex.append(('poly', [g + D_[:, 2] * .05 + e, g + D_[:, 2] * L * .9 + e, g + D_[:, 2] * L, g + D_[:, 2] * L * .9 - e, g + D_[:, 2] * .05 - e], (60, 62, 74))); draw(d, J[f] - mid, m.R[f], -view, cx, cy, k, ex); d.line((w * x, hh_ * row, w * x, hh_ * (row + 1)), fill=(150, 140, 120)); d.text((w * x + 3, hh_ * row + 2), (m.name + ' ' if not x else '') + f'{f / FPS:.2f}', fill=(0, 0, 0))
            # what he sees: 75 degrees upright, looking at the other man, a little down
            eye = J[f, ID['head']] + m.R[f, ID['head']] @ [0, .09, .10]; ox, oy, sc = w * (x + .5), hh_ * 2 + 75, 75 / np.tan(37.5 * D); V = axis(X, -8 * D); d.rectangle((w * x, hh_ * 2, w * (x + 1), hh_ * 2 + 150), fill=(170, 185, 200), outline=(90, 90, 90))
            def see(p): z_ = V @ (np.asarray(p) - eye); return None if z_[2] < .04 else (min(max(ox - z_[0] / z_[2] * sc, w * x), w * (x + 1)), min(max(oy - z_[1] / z_[2] * sc, hh_ * 2), hh_ * 2 + 150))
            def poly(P, col): P = [see(p) for p in P]; P = [p for p in P if p]; d.polygon(P, fill=col, outline=(20, 20, 20)) if len(P) > 2 else None
            if m.S is not None: B_, S = m.c[f], m.S[f]; poly([B_ + S @ [u * hw, hh, -.12 * u * u] for u in nu] + [B_ + S @ [u * hw, -hh, -.12 * u * u] for u in nu[::-1]], (150, 60, 50))
            for a_, b_, r_ in (('lowerarm_r', 'hand_r', .04),):
                for u in np.linspace(0, 1.25, 22):
                    p = J[f, ID[a_]] + (J[f, ID[b_]] - J[f, ID[a_]]) * u; q_ = see(p)
                    if q_: z_ = max(.1, (V @ (p - eye))[2]); d.ellipse((q_[0] - r_ / z_ * sc, q_[1] - r_ / z_ * sc, q_[0] + r_ / z_ * sc, q_[1] + r_ / z_ * sc), fill=(215, 130, 110))
            g, D_ = m.grip[f], m.W[f]; e = D_[:, 0] * .024; poly([g + D_[:, 2] * u + e for u in np.linspace(.05, BLADE_ * .9, 12)] + [g + D_[:, 2] * BLADE_] + [g + D_[:, 2] * u - e for u in np.linspace(BLADE_ * .9, .05, 12)], (225, 228, 235)); d.line((ox - 4, oy, ox + 4, oy), fill=(0, 0, 0)); d.line((ox, oy - 4, ox, oy + 4), fill=(0, 0, 0))
        I.append(im)
    o = Image.new('RGB', (max(i.width for i in I), sum(i.height for i in I))); y = 0
    for i in I: o.paste(i, (0, y)); y += i.height
    o.save(path, quality=88)
if __name__ == '__main__':
    C = build()
    if '-check' in ARGS or '-sheet' in ARGS:
        q = [a for a in ARGS if not a.startswith('-')]
        if '-sheet' in ARGS: sheets(q[0], q[1:], C)
        for m in C.values():
            if hasattr(m, 'ease') and ('-sheet' in ARGS and any(m.name == a.split(':')[0] for a in q) or '-check' in ARGS and (not q or q[-1] in m.name)): measure(m)
    else: store(C)
