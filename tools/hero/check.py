"""Measures every clip: feet, joints, shield against body, seams of loops, sudden changes of speed. Used by moves.py -check and alone."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocap import *
SAG = .12  # depth of the curve of the big shields, metres
def through(m, hw, hh, sag, P, r):
    """how deep points P (F, k, 3) with radius r are inside the plate"""
    v = np.einsum('tji,tkj->tki', m.S, P - m.c[:, None]); a, b, d = v[..., 0] / hw, v[..., 1] / hh, v[..., 2]; q = r - np.abs(d + sag * a * a); return np.where((np.abs(a) < 1.02) & (np.abs(b) < 1.02), np.maximum(q, 0), 0)
def line(a, b, n): k = np.linspace(0, 1, n)[None, :, None]; return a[:, None] + (b - a)[:, None] * k
def check(m, SHIELD, blade=.5):
    J, R, out = m.J, m.R, {}; j = lambda b: J[:, ID[b]]; fps = FPS
    for i, q in enumerate('lr'):
        s = 0
        b = m.ball[:, i]; w = j(f'ball_{q}')
        for x, y in SPANS(m.on[:, i]): s = max(s, np.linalg.norm(w[x:y][:, [0, 2]] - w[x, [0, 2]], axis=1).max() if m.meta.get('step') is None else 0)  # the feet of walks are set down by the game
        out['slide'] = max(out.get('slide', 0), s * 100)
    out['under'] = max(0, (.012 - min(j('ball_l')[:, 1].min(), j('ball_r')[:, 1].min())) * 100)
    ang = lambda a, b: np.degrees(np.arccos(np.clip(np.sum(a * b, -1), -1, 1)))
    lim = {}
    for q, s in (('l', 1), ('r', -1)):
        up, lo, ha, th, ca, fo, ch, pe = (R[:, ID[f'{n}_{q}']] for n in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')) if 0 else [R[:, ID[f'{n}_{q}']] for n in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')] + [R[:, ID['spine_03']], R[:, 0]]
        lim['wrist'] = max(lim.get('wrist', 0), ang(lo[..., 0], ha[..., 0]).max()); rel = T(lo) @ ha; tw = np.degrees(np.arctan2(rel[:, 2, 1] - rel[:, 1, 2], rel[:, 1, 1] + rel[:, 2, 2])); lim['wristtwist'] = max(lim.get('wristtwist', 0), np.abs(tw).max()); lim['elbow'] = max(lim.get('elbow', 0), ang(up[..., 0], lo[..., 0]).max()); lim['knee'] = max(lim.get('knee', 0), ang(th[..., 1], ca[..., 1]).max())
        a = app(T(ch), up[..., 0] * s); lim['armback'] = max(lim.get('armback', 0), np.degrees(np.arctan2(-a[:, 2], np.hypot(a[:, 0], a[:, 1]))).max()); lim['armcross'] = max(lim.get('armcross', 0), np.degrees(np.arctan2(-a[:, 0] * s, np.hypot(a[:, 1], a[:, 2]))).max()); lim['ankle'] = max(lim.get('ankle', 0), np.abs(90 - ang(ca[..., 1], fo[..., 2])).max())
        t_ = T(pe) @ th; hipy = np.degrees(np.arctan2(t_[:, 0, 2], t_[:, 2, 2])); lim['hipturn'] = max(lim.get('hipturn', 0), np.abs(hipy).max() if ang(th[..., 1], pe[..., 1]).max() < 80 else 0)
    lim['neck'] = max(np.degrees(np.linalg.norm(Rot.from_matrix(T(R[:, ID['spine_03']]) @ R[:, ID['head']]).as_rotvec(), axis=1)).max(), 0); out.update(lim)
    if m.S is not None:
        k = m.name.split('/')[0]; hw, hh = SHIELD.get(k, (.3, .5)); sag = SAG if hh > .4 else .05; h = j('head')[:, None] + np.einsum('tij,kj->tki', R[:, ID['head']], np.array([[0, .06, .1], [0, .12, .1], [0, 0, .11], [0, .16, 0]])); t = lambda P, r: float(through(m, hw, hh, sag, P, r).max() * 100)
        out['sh-head'] = t(h, .05); out['sh-legs'] = max(t(line(j('thigh_l'), j('calf_l'), 6), .06), t(line(j('calf_l'), j('foot_l'), 5), .05), t(line(j('thigh_r'), j('calf_r'), 6), .06)); out['sh-arm'] = max(t(line(j('lowerarm_r'), j('hand_r'), 6), .03), t(line(j('upperarm_r'), j('lowerarm_r'), 5), .04))
        if m.W is not None: L = 1.2 if k == 'hoplomachus' else blade; g = m.grip; d = m.W[..., 2]; out['sh-blade'] = t(line(g, g + d * L, 14), .012)
        out['sh-torso'] = max(t(line(j('spine_01'), j('neck_01'), 6), .12), t(line(j('upperarm_l'), j('lowerarm_l'), 4), .04))
    # the turn of each bone, in degrees a picture: how much the speed jumps
    q = quat(R); w = 2 * np.degrees(np.arccos(np.clip(np.abs(np.sum(q[1:] * q[:-1], -1)), 0, 1))); v = Rot.from_matrix((R[1:] @ T(R[:-1])).reshape(-1, 3, 3)).as_rotvec().reshape(-1, N, 3) * 57.3; ac = np.linalg.norm(np.diff(v, axis=0), axis=2); use = [i for i in range(N) if not BONES[i].startswith('ball')]
    if len(ac): b = np.unravel_index(np.argmax(ac[:, use]), ac[:, use].shape); out['jerk'] = float(ac[:, use].max()); m.worst = (BONES[use[b[1]]], int(b[0]) + 1)
    if m.loop: e = np.linalg.norm(Rot.from_matrix((R[0] @ T(R[-1]))).as_rotvec(), axis=1)[use] * 57.3; out['seam'] = float((e - np.max([w[0], w[1], w[-1], w[-2]], 0)[use]).max()); out['seamP'] = float((np.linalg.norm(m.P[0] - m.P[-1]) - max(np.linalg.norm(m.P[1] - m.P[0]), np.linalg.norm(m.P[-1] - m.P[-2]))) * 100)
    return out
def SPANS(m): d = np.diff(np.concatenate([[0], m.astype(int), [0]])); return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))
LIMIT = dict(slide=1, under=.5, wrist=68, wristtwist=80, elbow=150, knee=150, armback=78, armcross=62, ankle=62, hipturn=72, neck=80, jerk=45, seam=4, seamP=1, **{'sh-head': .1, 'sh-legs': .1, 'sh-arm': .1, 'sh-blade': .1, 'sh-torso': .1})
def report(C, SHIELD, only=''):
    bad = {}; top = {}
    for m in C:
        if only and only not in m.name: continue
        r = check(m, SHIELD)
        for k, v in r.items():
            top[k] = max(top.get(k, (0, '')), (round(float(v), 2), m.name))
            if v > (70 if k == 'jerk' and 'hit' in m.meta else LIMIT[k]): bad.setdefault(m.name, {})[k] = round(float(v), 1) if k != 'jerk' else (round(v), *m.worst)  # a blow may be twice as sudden as the recorded punches (34)
    for n, b in bad.items(): print(n, b)
    print('worst', top); return bad
if __name__ == '__main__': a = sys.argv[1:]; sys.argv = sys.argv[:1]; import moves; report(moves.build(), moves.SHIELD, a[0] if a else '')
