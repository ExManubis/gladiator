"""Recorded movement, read from BVH files and laid on one common skeleton.

A Take holds, for every picture (30 a second), the place of the pelvis and the turn of each bone in the world,
measured against a T-pose (arms straight out to the sides with palms down, legs straight, feet forward; x to the man's left,
y up, z forward). A bone at rest in the T-pose has the unit matrix. So a take fits any body: see fit() for a rest pose.
"""
import json, os, re, subprocess
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.spatial.transform import Rotation as Rot

FPS = 30
HERE = os.path.dirname(os.path.abspath(__file__))
MOCAP = os.environ.get('MOCAP', f'{HERE}/recordings')  # only the takes that are used; the whole collections: CREDITS.md
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
         'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
         'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
ID = {b: i for i, b in enumerate(BONES)}
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
N = len(BONES)
X, Y, Z = np.eye(3)

# ---- small vector kit; everything works on stacks (..., 3) and (..., 3, 3)
def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def dot(a, b):
    return np.sum(a * b, axis=-1, keepdims=True)
def app(R, v):
    return np.einsum('...ij,...j->...i', R, v)
def T(R):
    return np.swapaxes(R, -1, -2)
def axis(k, a):
    """turn about the axis k by a radians"""
    k = unit(np.asarray(k, float)); a = np.asarray(a, float)
    return Rot.from_rotvec((k * a[..., None]).reshape(-1, 3)).as_matrix().reshape(a.shape + (3, 3)) if a.ndim or k.ndim > 1 else Rot.from_rotvec(k * a).as_matrix()
def swing(a, b):
    """the shortest turn that takes direction a to direction b"""
    a, b = np.broadcast_arrays(unit(np.asarray(a, float)), unit(np.asarray(b, float)))
    v = np.cross(a, b); c = dot(a, b)[..., 0]; K = np.zeros(v.shape + (3,))
    K[..., 0, 1] = -v[..., 2]; K[..., 0, 2] = v[..., 1]; K[..., 1, 0] = v[..., 2]; K[..., 1, 2] = -v[..., 0]; K[..., 2, 0] = -v[..., 1]; K[..., 2, 1] = v[..., 0]
    return np.eye(3) + K + K @ K / np.maximum(1 + c, 1e-6)[..., None, None]
def frame(a, b):
    """columns: a, the part of b square to a, their cross product"""
    a = unit(a); b = unit(b - a * dot(a, b)); return np.stack([a, b, np.cross(a, b)], -1)
def frames(a0, b0, a1, b1):
    return frame(a1, b1) @ T(frame(np.asarray(a0, float), np.asarray(b0, float)))
def ortho(M):
    U, _, V = np.linalg.svd(M); d = np.linalg.det(U @ V); U = U.copy(); U[..., :, 2] *= d[..., None] if np.ndim(d) else d; return U @ V
def mean_rot(M):
    return ortho(M.mean(0))
def quat(R):
    q = Rot.from_matrix(R.reshape(-1, 3, 3)).as_quat().reshape(R.shape[:-2] + (4,))
    if q.ndim > 1:  # no jumps of sign along the time axis
        s = np.sign(np.sum(q[1:] * q[:-1], -1)); s[s == 0] = 1; q[1:] *= np.cumprod(s, 0)[..., None]
    return q
def mat(q):
    return Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(q.shape[:-1] + (3, 3))
def slerp(A, B, k):
    """from A to B by the share k (scalar or one for each picture)"""
    v = Rot.from_matrix((T(A) @ B).reshape(-1, 3, 3)).as_rotvec().reshape(A.shape[:-2] + (3,))
    k = np.asarray(k, float); k = k.reshape(k.shape + (1,) * (v.ndim - k.ndim)); return A @ Rot.from_rotvec((v * k).reshape(-1, 3)).as_matrix().reshape(A.shape)
def smooth_rot(R, sigma):
    q = gaussian_filter1d(quat(R), sigma, axis=0, mode='nearest'); return mat(unit(q))
def yaw_of(R):
    """heading of a turned man: where his z axis points on the ground"""
    f = app(R, Z); return np.arctan2(f[..., 0], f[..., 2])
def ease(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

# ---- BVH
def read_bvh(path):
    cmu = f'{MOCAP}/cmu/{os.path.basename(path)}'; path = cmu if os.path.exists(cmu) else path  # a new take: put its .bvh there
    txt = open(path, encoding='latin1').read() if os.path.exists(path) else subprocess.run(['git', '-C', f'{MOCAP}/cmu-mocap', 'show', f'HEAD:{path}'], capture_output=True, check=True).stdout.decode('latin1')
    head, body = txt.split('MOTION'); names, par, off, chan, stack, end = [], [], [], [], [], 0
    for line in head.splitlines():
        w = line.split()
        if not w: continue
        if w[0] in ('ROOT', 'JOINT'): names.append(w[1]); par.append(stack[-1] if stack else -1); stack.append(len(names) - 1); off.append(None); chan.append([])
        elif w[0] == 'End': names.append(names[stack[-1]] + '_end'); par.append(stack[-1]); stack.append(len(names) - 1); off.append(None); chan.append([])
        elif w[0] == 'OFFSET': off[stack[-1]] = [float(x) for x in w[1:4]]
        elif w[0] == 'CHANNELS': chan[stack[-1]] = w[2:]
        elif w[0] == '}': stack.pop()
    lines = body.strip().splitlines(); dt = float(lines[1].split(':')[1]); data = np.array([l.split() for l in lines[2:] if l.strip()], float)
    F = len(data); pos = np.zeros((F, len(names), 3)); rot = np.zeros((F, len(names), 3, 3)); c = 0
    for j, ch in enumerate(chan):
        t = np.tile(np.array(off[j]), (F, 1)); R = np.tile(np.eye(3), (F, 1, 1))
        for k in ch:
            v = data[:, c]; c += 1
            if k.endswith('position'): t[:, 'XYZ'.index(k[0])] = v
            else: R = R @ Rot.from_euler(k[0].lower(), v[:, None], degrees=True).as_matrix()
        p = par[j]
        if p < 0: pos[:, j], rot[:, j] = t, R
        else: pos[:, j] = pos[:, p] + app(rot[:, p], t); rot[:, j] = rot[:, p] @ R
    return dict(names=names, pos=pos, rot=rot, fps=1 / dt)

NAMES = dict(pelvis='Hips', spine_01=('ToSpine', 'LowerBack'), spine_02='Spine', spine_03='Spine1', neck_01=('Neck1', 'Neck'), head='Head')
for s, S in (('l', 'Left'), ('r', 'Right')):
    for b, n in dict(clavicle='Shoulder', upperarm='Arm', lowerarm='ForeArm', hand='Hand', thigh='UpLeg', calf='Leg', foot='Foot', ball='ToeBase').items(): NAMES[f'{b}_{s}'] = S + n

# ---- the common skeleton
class Skeleton:
    """Lengths of one body, brought into the T-pose. rest: {bones: {name: [x, y, z]}} in any rest pose, turns: optional rest turns."""
    def __init__(self, path=f'{HERE}/skeleton.json'):
        d = json.load(open(path)) if isinstance(path, str) else path; self.rest = {k: np.array(v, float) for k, v in d['joints'].items()}; J = self.rest; self.height = d.get('height', 1.75)
        self.C = tpose(J); self.off = np.zeros((N, 3)); sp = spine_names(J)
        for b in BONES:
            p = PARENT[ID[b]]
            if p < 0: continue
            self.off[ID[b]] = self.C[BONES[p]] @ (J[b] - J[BONES[p]]) if b in J else 0
        # a spine of five is measured at thirds of its length
        if len(sp) > 3:
            P = np.array([J['pelvis']] + [J[s] for s in sp]); at = np.interp([1, 2, 3], np.linspace(0, 3, len(sp) + 1), range(len(sp) + 1)); Q = [np.array([np.interp(a, range(len(P)), P[:, k]) for k in range(3)]) for a in at]
            Q = [J['pelvis']] + Q
            for i in range(3): self.off[1 + i] = Q[i + 1] - Q[i]
            for b in ('neck_01', 'clavicle_l', 'clavicle_r'): self.off[ID[b]] = J[b] - Q[3]
        self.leg = np.linalg.norm(self.off[ID['calf_l']]) + np.linalg.norm(self.off[ID['foot_l']]); self.arm = (np.linalg.norm(self.off[ID['lowerarm_l']]), np.linalg.norm(self.off[ID['hand_l']]))
        self.ankle = J['foot_l'][1]; self.ball = self.off[ID['ball_l']]; self.hip = J['pelvis'][1]
        self.palm = float(np.linalg.norm(J['middle_01_l'] - J['hand_l'])) if 'middle_01_l' in J else 0.09
    def fk(self, P, R):
        pos = np.zeros(R.shape[:-2] + (3,)); pos[..., 0, :] = P
        for i in range(1, N): pos[..., i, :] = pos[..., PARENT[i], :] + app(R[..., PARENT[i], :, :], self.off[i])
        return pos
def spine_names(J):
    return [f'spine_0{i}' for i in range(1, 8) if f'spine_0{i}' in J]
def tpose(J):
    """for each bone the turn that takes it from the rest pose J into the T-pose"""
    C = {b: np.eye(3) for b in BONES}
    for b in spine_names(J): C[b] = np.eye(3)
    for s, m in (('l', 1), ('r', -1)):
        c = np.eye(3)
        for b, e in (('upperarm', 'lowerarm'), ('lowerarm', 'hand')): c = swing(c @ (J[f'{e}_{s}'] - J[f'{b}_{s}']), X * m) @ c; C[f'{b}_{s}'] = c
        C[f'hand_{s}'] = c
        if f'middle_01_{s}' in J:
            f = J[f'middle_01_{s}'] - J[f'hand_{s}']; a = J[f'pinky_01_{s}'] - J[f'index_01_{s}']; C[f'hand_{s}'] = frames(f, np.cross(a, f) * m, X * m, -Y)
        c = np.eye(3)
        for b, e in (('thigh', 'calf'), ('calf', 'foot')): c = swing(c @ (J[f'{e}_{s}'] - J[f'{b}_{s}']), -Y) @ c; C[f'{b}_{s}'] = c
        f = J[f'ball_{s}'] - J[f'foot_{s}']; C[f'foot_{s}'] = C[f'ball_{s}'] = axis(Y, -np.arctan2(f[0], f[2]))
    return C

# ---- calibration: how a bone of the recording is turned against the common one
def calibrate(b, still, others=()):
    """b: reading of a man who stands still. others: readings in which elbows and knees bend."""
    n = b['names']; j = {k: next(n.index(q) for q in ((v,) if isinstance(v, str) else v) if q in n) for k, v in NAMES.items()}
    P, R = b['pos'][still], b['rot'][still]; K = {}; at = lambda k: P[:, j[k]]
    side = unit((at('thigh_l') - at('thigh_r')) * [1, 0, 1]); wide = unit((at('upperarm_l') - at('upperarm_r')) * [1, 0, 1]); up = np.tile(Y, (len(P), 1))
    fr = lambda s: np.stack([s, up, np.cross(s, up)], -1); hips, chest = fr(side), fr(wide); mid = fr(unit(side + wide))
    for k, D in dict(pelvis=hips, spine_01=mid, spine_02=mid, spine_03=chest, neck_01=chest, head=mid, clavicle_l=chest, clavicle_r=chest).items(): K[k] = mean_rot(T(R[:, j[k]]) @ D)
    for s, m in (('l', 1), ('r', -1)):
        for up_, lo, en, d, h in (('upperarm', 'lowerarm', 'hand', X * m, -Y * m), ('thigh', 'calf', 'foot', -Y, X)):
            a, c, e = (j[f'{q}_{s}'] for q in (up_, lo, en)); ax = {up_: [], lo: []}; dr = {up_: [], lo: []}
            for q in (b, *others):
                p, r = q['pos'], q['rot']; u, f = unit(p[:, c] - p[:, a]), unit(p[:, e] - p[:, c]); w = np.cross(u, f); l = np.linalg.norm(w, axis=1); ok = (l > 0.35)
                for k, i, v in ((up_, a, u), (lo, c, f)): dr[k].append(app(T(r[:, i]), v)); ax[k].append(app(T(r[ok, i]), w[ok]))
            for k, i in ((up_, a), (lo, c)):
                D, A = unit(np.concatenate(dr[k]).mean(0)), np.concatenate(ax[k]).sum(0)
                if len(np.concatenate(ax[k])) < 12: A = R[0, i].T @ (h if up_ == 'thigh' else h)  # hardly bends: trust the T-pose
                K[f'{k}_{s}'] = frames(d, h, D, A)
        K[f'hand_{s}'] = mean_rot(T(R[:, j[f'hand_{s}']]) @ (R[:, j[f'lowerarm_{s}']] @ K[f'lowerarm_{s}']))
        f = (at(f'ball_{s}') - at(f'foot_{s}')) * [1, 0, 1]; D = np.stack([np.cross(up, unit(f)), up, unit(f)], -1)
        for q in ('foot', 'ball'): K[f'{q}_{s}'] = mean_rot(T(R[:, j[f'{q}_{s}']]) @ D)
    legs = [np.linalg.norm(b['pos'][0, j[p]] - b['pos'][0, j[q]]) for p, q in (('thigh_l', 'calf_l'), ('calf_l', 'foot_l'))]
    ground = np.median(np.minimum(P[:, j['ball_l'], 1], P[:, j['ball_r'], 1])); return dict(j=j, K=K, leg=sum(legs), stand=np.median(P[:, j['pelvis'], 1]) - ground, ground=ground, ball=ground)

class Take:
    """P: pelvis (F, 3), R: turns (F, bones, 3, 3), J: joints on the common skeleton."""
    def __init__(self, P, R, sk): self.P, self.R, self.sk = np.asarray(P, float), np.asarray(R, float), sk
    def __len__(self): return len(self.P)
    @property
    def J(self): return self.sk.fk(self.P, self.R)
    def copy(self): return Take(self.P.copy(), self.R.copy(), self.sk)
    def cut(self, a, b): return Take(self.P[a:b].copy(), self.R[a:b].copy(), self.sk)
    def bone(self, b): return self.R[:, ID[b]]
    def turn(self, a):
        """turns the whole take about the upright through the origin"""
        Q = axis(Y, np.asarray(a, float)); return Take(app(Q, self.P), Q[..., None, :, :] @ self.R if np.ndim(a) else Q @ self.R, self.sk)
    def move(self, x, z, y=0): return Take(self.P + np.array([x, y, z]), self.R, self.sk)
    def mirror(self):
        M = np.diag([-1., 1, 1]); R = M @ self.R @ M; swap = [ID[re.sub('_[lr]$', lambda m: '_r' if m[0] == '_l' else '_l', b)] for b in BONES]; return Take(self.P * [-1, 1, 1], R[:, swap], self.sk)
    def at(self, t):
        """the take at the times t (in pictures, may be broken numbers)"""
        t = np.clip(np.asarray(t, float), 0, len(self) - 1); i = np.minimum(t.astype(int), max(0, len(self) - 2)); k = t - i; j = np.minimum(i + 1, len(self) - 1)
        return Take(self.P[i] + (self.P[j] - self.P[i]) * k[:, None], slerp(self.R[i], self.R[j], k), self.sk)
    def rev(self): return Take(self.P[::-1].copy(), self.R[::-1].copy(), self.sk)

_cal = {}
def subject(name):
    if name in _cal: return _cal[name]
    if name.startswith('Male'):
        d = f'{MOCAP}/accad/{name}_bvh/{name}_'; b = read_bvh(d + 'A1_Stand.bvh'); o = [read_bvh(d + q + '.bvh') for q in (['A7_Crouch', 'A3_SwingArms', 'E1_JabLeft', 'E4_CrossRight', 'E6_HookRight', 'E5_HookLeft'] if name == 'Male2' else ['A7_Crouch', 'A3_SwingArms', 'A5_PickUpBox'])]; _cal[name] = (0.01, calibrate(b, slice(None), o))
    return _cal.get(name)
def load(name, sk):
    """name: Male2_E4_CrossRight or a CMU number such as 02_07"""
    if name.startswith('Male'):
        b = read_bvh(f'{MOCAP}/accad/{name[:5]}_bvh/{name}.bvh'); unit_, c = subject(name[:5])
    else:
        s = name.split('_')[0]; b = read_bvh(f'data/{int(s):03d}/{name}.bvh'); unit_ = 0.056444; c = _cal.get(name) or calibrate(b, slice(0, 1), (b,)); _cal[name] = c
        b['pos'], b['rot'] = b['pos'][1:], b['rot'][1:]  # the first picture is a T-pose that was put in later
    j, F = c['j'], len(b['pos']); R = np.stack([b['rot'][:, j[k]] @ c['K'][k] for k in BONES], 1); P = b['pos'][:, 0].copy()
    if not name.startswith('Male'): c['ground'] = np.percentile(np.minimum(b['pos'][:, j['ball_l'], 1], b['pos'][:, j['ball_r'], 1]), 5)
    k = sk.leg / c['leg']; P[:, 1] -= c['ground']; P *= k; step = b['fps'] / FPS
    if step > 1.5: s = step * 0.35; P = gaussian_filter1d(P, s, axis=0, mode='nearest'); R = smooth_rot(R, s)
    t = Take(P, R, sk).at(np.arange(0, F - 1e-6, step)); J = t.J; low = np.minimum(J[:, ID['ball_l'], 1], J[:, ID['ball_r'], 1]); t.P[:, 1] -= np.percentile(low, 10) - sk.rest['ball_l'][1]; t.name = name; return t
