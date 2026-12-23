"""The standing and seated poses used while draping cloth. Movement itself is in src/people_clips.js."""
import numpy as np
from body import *
def aim(J, T, rot, bone, child, d):
    """Turn bone (in world) so that it points along d; returns the rotation relative to its parent."""
    i, p = IDX[bone], PARENT[IDX[bone]]; R = np.eye(3); chain = []
    while p >= 0: chain.append(p); p = PARENT[p]
    for q in reversed(chain): R = R @ rot.get(BONES[q], np.eye(3))
    r = (J[IDX[child]] if child else T[i]) - J[i]; rot[bone] = R.T @ between(R @ r, np.asarray(d, float)) @ R
def pose(J, T, sit=0.0, arms=None, legs=None, lean=0.0, open_=0.0):
    """sit 0..1. arms: {'l': (upper direction, lower direction)}. Directions are x left, y up, z front."""
    rot = {}; s = sit
    rot['pelvis'] = rx(-10 * s + lean * .5); rot['spine_01'] = rx(6 * s + lean * .3); rot['spine_02'] = rx(4 * s + lean * .3); rot['neck_01'] = rx(-lean * .4); rot['head'] = rx(-lean * .4)
    for k, m in (('l', 1), ('r', -1)):
        a = np.radians(88 * s); w = (.10 + .16 * s + open_); aim(J, T, rot, f'thigh_{k}', f'calf_{k}', (m * w * (.4 + .6 * s), -np.cos(a) - .0, np.sin(a) + .0))
        aim(J, T, rot, f'calf_{k}', f'foot_{k}', (m * .02, -1, -.06 - .10 * s)); aim(J, T, rot, f'foot_{k}', f'ball_{k}', (m * .25, -.42, .9))
        u, l = (arms or {}).get(k, ((m * .22, -1, .0 + .18 * s), (m * (.10 - .25 * s), -1 + .45 * s, .22 + .7 * s))); aim(J, T, rot, f'upperarm_{k}', f'lowerarm_{k}', u); aim(J, T, rot, f'lowerarm_{k}', f'hand_{k}', l)
        for f in ('index', 'middle', 'ring', 'pinky'):
            for i in (1, 2, 3): rot[f'{f}_0{i}_{k}'] = about((0, 0, 1) if False else np.cross(J[IDX['middle_01_' + k]] - J[IDX['hand_' + k]], J[IDX['pinky_01_' + k]] - J[IDX['index_01_' + k]]) * m, 0)
    M = matrices(J, rot); return rot, M
def ground(J, rot, sit, seat, v, w):
    """Root shift that puts the feet on y = 0 (standing) or the pelvis on the seat."""
    M = matrices(J, rot); p = skin(v, w, M); feet = w[:, [IDX['foot_l'], IDX['foot_r'], IDX['ball_l'], IDX['ball_r']]].sum(1) > .5; y0 = -p[feet, 1].min(); b = w[:, [IDX['pelvis'], IDX['thigh_l'], IDX['thigh_r']]].sum(1) > .5
    y1 = seat - p[b & (p[:, 2] < J[0][2] + .15), 1].min(); q = matrices(J, rot)[0]; pz = (q[:, :3] @ J[0] + q[:, 3]); r = np.array([0, y0 + (y1 - y0) * sit, 0]); return matrices(J, rot, r), r
