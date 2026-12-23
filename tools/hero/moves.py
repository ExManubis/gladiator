"""Builds assets/hero/moves.bin and moves.json from recorded movement. See mocap.py for reading, docs/MOVES.md for the format.
   tools/hero/build_moves.sh   (main builds the files again after a merge: CONTRIBUTING.md)
What is recorded: hips, back, head, legs, timing and speed of the blows, walking, kneeling, falling, raking, standing about.
What is laid on top: the arms of men who carry a shield or a weapon, their deeper stance, and the lunge of the front foot."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mocap import *

OUT = os.path.abspath(f'{HERE}/../../assets/hero')
SK = Skeleton(next((a for a in sys.argv[1:] if a.endswith('.json')), f'{HERE}/skeleton.json'))
D = np.pi / 180; U = SK.leg / .845  # lengths below are for a leg of 0.845 m
B = lambda *n: [ID[x] for x in n]
TORSO = B('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head')
SHAFT = {'murmillo': 26, 'secutor': 26, 'provocator': 26, 'thraex': 24, 'hoplomachus': 26, 'retiarius': 12, 'staff': 14}  # S  how far a grip may lie slanting in the fist, degrees. 42 until round four: the handle then lay across the finger tips and the blade seemed to float beside the fist
def ypr(yaw, pitch=0, roll=0):
    """turn about y, then x, then z: heading to his left, bending forward, leaning to his right"""
    return axis(Y, np.asarray(yaw, float) * D) @ axis(X, np.asarray(pitch, float) * D) @ axis(Z, np.asarray(roll, float) * D)
def power(R, k):
    """the same turn, k times as far"""
    v = Rot.from_matrix(R.reshape(-1, 3, 3)).as_rotvec().reshape(R.shape[:-2] + (3,)); k = np.asarray(k, float); k = k.reshape(k.shape + (1,) * (v.ndim - k.ndim)); return Rot.from_rotvec((v * k).reshape(-1, 3)).as_matrix().reshape(R.shape)
def tile(v, F): return np.tile(np.asarray(v, float), (F, 1))
def lerp(a, b, k): k = np.asarray(k)[..., None] if np.ndim(k) else k; return a + (b - a) * k
def bump(t, a, b, c, d): return ease((t - a) / max(b - a, 1e-6)) * (1 - ease((t - c) / max(d - c, 1e-6)))
def keys(t, *k):
    """smooth run through (time, value) pairs"""
    T_, V = np.array([q[0] for q in k], float), np.array([q[1] for q in k], float); i = np.clip(np.searchsorted(T_, t, 'right') - 1, 0, len(T_) - 2); u = ease((t - T_[i]) / (T_[i + 1] - T_[i])); u = u[:, None] if V.ndim > 1 else u; return V[i] + (V[i + 1] - V[i]) * u

# ---- limbs
def two_bones(a, t, u, l, pole):
    """joint, end and flexion axis of a chain from a to t; the joint goes to the side of the pole"""
    d = t - a; n = np.linalg.norm(d, axis=-1, keepdims=True); c = np.clip(n, max(abs(u - l) + .03, .62 * min(u, l)), (u + l) * .996); d = d / np.maximum(n, 1e-6)
    x = (u * u - l * l + c * c) / (2 * c); h = np.sqrt(np.maximum(u * u - x * x, 1e-8)); q = unit(pole - d * dot(pole, d)); e = a + d * x + q * h; return e, a + d * c, np.cross(q, d)
def swing_to(ax, R_from, limit):
    """no more than limit radians away from R_from"""
    v = Rot.from_matrix((T(R_from) @ ax)).as_rotvec(); n = np.linalg.norm(v, axis=1, keepdims=True); return R_from @ Rot.from_rotvec(v * np.minimum(1, limit / np.maximum(n, 1e-6))).as_matrix()
def grasp(f, n, d, m, slant, hint=None, wrap=False):
    """The hand on a shaft that points along d, thumb first. f: forearm, n: axis of the elbow. Of all ways to hold it, the one that bends and turns
    the wrist least, without jumps from picture to picture. slant: how far the shaft may lie aslant in the fist."""
    if wrap: k = len(f); q3 = lambda v: np.concatenate([v] * 3) if v is not None else None; return grasp(q3(f), q3(n), q3(d), m, slant, q3(hint))[k:2 * k]
    F, th, gs = len(f), np.arange(0, 360, 12) * D, np.array([0, .5, 1]) * slant; e = X * m; fore = frames(e, -Y * m, f, n); low = np.abs(d[:, 1:2]) < .9; u = np.where(low, Y, X); u = unit(u - d * dot(u, d))
    if low.any() and not low.all():  # a shaft that swings up past this limit would change its measuring stick in the middle of the swing: it carries one along instead
        for t in range(1, F): u[t] = unit(u[t - 1] - d[t] * np.dot(u[t - 1], d[t]))
    v = np.cross(d, u)
    b = u[:, None] * np.cos(th)[:, None] + v[:, None] * np.sin(th)[:, None]; b = np.repeat(b, len(gs), 1); g = np.tile(gs, len(th))[:, None]; S = b.shape[1]; q = np.repeat(np.arange(len(th)), len(gs))
    A = frame(np.cos(g) * Z + np.sin(g) * e, np.cos(g) * e - np.sin(g) * Z); H = frame(np.repeat(d[:, None], S, 1), b) @ T(A); rel = np.einsum('tji,tsjk->tsik', fore, H); w = np.degrees(np.arccos(np.clip(rel[..., 0, 0], -1, 1))); tw = np.degrees(np.arctan2(rel[..., 2, 1] - rel[..., 1, 2], rel[..., 1, 1] + rel[..., 2, 2]))
    c = (w / 40) ** 2 + (np.maximum(0, w - 58) / 10) ** 2 + (tw / 75) ** 2 + (np.maximum(0, np.abs(tw) - 85) / 12) ** 2 + .1 * g[:, 0] / max(slant, .01)
    if hint is not None: c = c + .8 * (1 - np.einsum('tk,tsk->ts', unit(hint), H @ e))
    dq = np.abs(q[:, None] - q[None]); dq = np.minimum(dq, len(th) - dq) * 12; step = (dq / 16.) ** 2 + ((g - g.T) / max(slant, .01)) ** 2 * .6; acc = c[0]; back = []
    for t in range(1, F): z = acc[None] + step; k = np.argmin(z, 1); back.append(k); acc = z[np.arange(S), k] + c[t]
    k = [int(np.argmin(acc))]
    for B_ in back[::-1]: k.append(int(B_[k[-1]]))
    k = np.array(k[::-1]); a = np.unwrap(th[q[k]]); a = gaussian_filter1d(a, 1.6, mode='nearest'); g = gaussian_filter1d(g[k, 0], 1.6, mode='nearest')[:, None]; return frame_from(np.cos(g) * Z + np.sin(g) * e, np.cos(g) * e - np.sin(g) * Z, d, u * np.cos(a)[:, None] + v * np.sin(a)[:, None])
def bent(H, f, m):
    """a hand that keeps within the reach of its wrist"""
    x = m * H[..., 0]; b = np.arccos(np.clip(dot(f, x), -1, 1))[:, 0]; ax = np.cross(x, f); ax /= np.maximum(np.linalg.norm(ax, axis=1, keepdims=True), 1e-6); return Rot.from_rotvec(ax * np.maximum(0, b - WRIST)[:, None]).as_matrix() @ H
WRIST = 62 * D  # S  a gripping hand bends no further, whatever the blade wants
class Move:
    """One clip in the making. Root: the ground between his feet; z towards the opponent, x to his left."""
    def __init__(s, take, wrap=False):
        s.mode = 'wrap' if wrap else 'nearest'; s.P, s.R, s.F = take.P.copy(), take.R.copy(), len(take); s.t = np.arange(s.F) / FPS; J = SK.fk(s.P, s.R); s.ball = J[:, B('ball_l', 'ball_r')].copy(); s.on = np.ones((s.F, 2), bool)
        f = s.R[:, B('foot_l', 'foot_r')]; z = f[..., 2]; s.yaw = np.unwrap(np.arctan2(z[..., 0], z[..., 2]), axis=0); s.pitch = -np.arcsin(np.clip(z[..., 1], -1, 1))
        k = J[:, B('calf_l', 'calf_r')]; h = J[:, B('thigh_l', 'thigh_r')]; a = J[:, B('foot_l', 'foot_r')]; d = unit(a - h); s.knee = gaussian_filter1d(np.clip((k - h - d * dot(k - h, d)) / .10, -1.2, 1.2), 1.2, axis=0, mode=s.mode); s.W = s.S = None; s.shaft = None; s.curl = np.ones((s.F, 2)) * .35; s.meta = {}; s.finger = 0; s.air = 64; s.heave = 0.
    @property
    def J(s): return SK.fk(s.P, s.R)
    # -- legs
    def plant(s, v0=.32, least=3, gap=2):
        """finds when each foot stands and holds it still there"""
        for i in range(2):
            b = gaussian_filter1d(s.ball[:, i], .6, axis=0, mode=s.mode); v = np.linalg.norm(np.gradient(b, axis=0), axis=1) * FPS; low = np.percentile(s.ball[:, i, 1], 8); on = (v < v0 * 1.4) & (s.ball[:, i, 1] < low + .045)
            on = runs(runs(on, True, gap), False, least); s.on[:, i] = on
        s.hold()
    def hold(s):
        for i in range(2):
            on = s.on[:, i]; tgt = s.ball[:, i].copy(); yaw = s.yaw[:, i].copy()
            for a, b in spans(on): tgt[a:b] = np.median(s.ball[a:b, i], 0); tgt[a:b, 1] = SK.rest['ball_l'][1]; yaw[a:b] = np.median(s.yaw[a:b, i])
            dl, dy = tgt - s.ball[:, i], yaw - s.yaw[:, i]
            for a, b in spans(~on):  # the correction runs out in the air
                k = (np.arange(a, b) - a + 1) / (b - a + 1); p = dl[a - 1] if a else dl[b % s.F] if b < s.F else 0; q = dl[b] if b < s.F else p; dl[a:b] = p + (q - p) * ease(k)[:, None] if b < s.F or a else 0; p = dy[a - 1] if a else dy[b] if b < s.F else 0; q = dy[b] if b < s.F else p; dy[a:b] = p + (q - p) * ease(k)
            s.ball[:, i] += dl; s.yaw[:, i] += dy; s.ball[:, i, 1] = np.maximum(s.ball[:, i, 1], SK.rest['ball_l'][1]); flat = np.abs(s.pitch[:, i]) < 6 * D; s.pitch[:, i] = np.where(on & flat, 0, s.pitch[:, i])
            s.pitch[:, i] = np.where(on, s.pitch[:, i], gaussian_filter1d(s.pitch[:, i], .7, mode=s.mode))
    def legs(s):
        """hips stay where they are unless a leg is too short; first the heel lifts, then the hips sink"""
        for turn in range(3):
            J = s.J; need = np.zeros(s.F)
            for i, q in enumerate('lr'):
                h = J[:, ID[f'thigh_{q}']]; L = SK.leg * .985
                for _ in range(14):
                    a = s.ankle(i); d = np.linalg.norm(a - h, axis=1); s.pitch[:, i] = np.where((d > L) & (s.pitch[:, i] < 52 * D) & (s.pitch[:, i] > -2 * D), s.pitch[:, i] + 3.5 * D, s.pitch[:, i])
                a = s.ankle(i); d = a - h; flat = np.linalg.norm(d[:, [0, 2]], axis=1); top = a[:, 1] + np.sqrt(np.maximum(L * L - flat ** 2, .05)); need = np.maximum(need, h[:, 1] - top)
            if need.max() < 1e-4: break
            s.P[:, 1] -= np.maximum(gaussian_filter1d(np.maximum(need, 0), 1.2, mode=s.mode), need)
        J = s.J
        for i, q in enumerate('lr'):
            s.pitch[:, i] = np.minimum(s.pitch[:, i], np.where(s.on[:, i], 44, s.air) * D); s.pitch[:, i] = np.where(s.pitch[:, i] > 0, gaussian_filter1d(s.pitch[:, i], .8, mode=s.mode), s.pitch[:, i]); h, a = J[:, ID[f'thigh_{q}']], s.ankle(i); u, l = (np.linalg.norm(SK.off[ID[f'{n}_{q}']]) for n in ('calf', 'foot')); toe = np.stack([np.sin(s.yaw[:, i]), 0 * s.yaw[:, i], np.cos(s.yaw[:, i])], -1)
            k, e, n = two_bones(h, a, u, l, s.knee[:, i] + .75 * toe + [0, .1, 0]); s.R[:, ID[f'thigh_{q}']] = frames(SK.off[ID[f'calf_{q}']], X, k - h, n); s.R[:, ID[f'calf_{q}']] = frames(SK.off[ID[f'foot_{q}']], X, e - k, n)
            s.R[:, ID[f'foot_{q}']] = s.footR(i); s.R[:, ID[f'ball_{q}']] = axis(Y, s.yaw[:, i]) @ axis(X, np.minimum(s.pitch[:, i], 0))
    def footR(s, i): return axis(Y, s.yaw[:, i]) @ axis(X, s.pitch[:, i])
    def ankle(s, i): return s.ball[:, i] - app(s.footR(i), SK.off[ID['ball_' + 'lr'[i]]])
    # -- arms. All places in the root's own frame, metres.
    def shoulder(s, q, tgt, lift=0):
        """the shoulder blade goes along with a far reach"""
        m = 1 if q == 'l' else -1; C, A = ID[f'clavicle_{q}'], ID[f'upperarm_{q}']; Rc = s.R[:, ID['spine_03']]; s.R[:, C] = Rc; a = s.J[:, A]; v = app(T(Rc), tgt - a); r = np.linalg.norm(v, axis=1) / sum(SK.arm); f = v[:, 2] / np.maximum(np.linalg.norm(v, axis=1), .05)
        yaw = -m * D * (np.clip((r - .72) * 80, 0, 21) * np.clip(f, 0, 1) - 8 * np.clip(-f * 2, 0, 1)); up = D * (np.clip(v[:, 1] * 60, 0, 22) + lift + s.heave); s.R[:, C] = Rc @ axis(Y, yaw) @ axis(Z, up * m); return s.J[:, A]
    def arm(s, q, tgt, pole, hand=None, twist=.5, calm=0):
        m = 1 if q == 'l' else -1; a = s.shoulder(q, tgt); e, w, n = two_bones(a, tgt, *SK.arm, pole)
        for _ in range(3 if calm else 0): e, w, n = two_bones(a, tgt, *SK.arm, gaussian_filter1d(e, calm, axis=0, mode=s.mode) - a)  # an elbow swings round, it does not jump
        u, l, h = (ID[f'{b}_{q}'] for b in ('upperarm', 'lowerarm', 'hand')); s.R[:, u] = frames(X * m, -Y * m, e - a, n); fore = frames(X * m, -Y * m, w - e, n); s.R[:, l] = fore
        if hand is None: s.R[:, h] = fore; return w
        H = hand(unit(w - e), n) if callable(hand) else hand; s.R[:, h] = H; rel = T(fore) @ H; tw = np.arctan2(rel[:, 2, 1] - rel[:, 1, 2], rel[:, 1, 1] + rel[:, 2, 2]); s.R[:, l] = fore @ axis(X, np.clip(tw, -110 * D, 110 * D) * twist); return w
    def shield(s, c, n, up=Y, elbow=(.55, -1, -.35), drop=0):
        """c: middle of the shield, n: where it faces. The fist holds the bar behind the boss, forearm as level as the shield lets it."""
        n = unit(tile(n, s.F) if np.ndim(n) < 2 else n); c = tile(c, s.F) if np.ndim(c) < 2 else c; up = tile(up, s.F) if np.ndim(up) < 2 else up; y = unit(up - n * dot(up, n)); x = np.cross(y, n); s.S = np.stack([x, y, n], -1); grip = c - n * .055; s.c = c
        tgt = grip - n * .06 - y * .0
        for _ in range(4):  # the wrist follows from the direction of the forearm, which follows from the wrist
            a = s.shoulder('l', tgt); e, w, _n = two_bones(a, tgt, *SK.arm, tile(elbow, s.F) if np.ndim(elbow) < 2 else elbow); f = unit(tgt - e); f = unit(f - x * dot(f, x)); k = np.clip(dot(f, n), .35, 1); g = f - n * dot(f, n); f = unit(n * k + unit(g + 1e-6) * np.sqrt(1 - k * k)); H = frames(X, Z, f, -x); tgt = grip - app(H, np.array([.085, -.022, 0]))
        s.arm('l', tgt, tile(elbow, s.F) if np.ndim(elbow) < 2 else elbow, H); s.curl[:, 0] = 1
    def weapon(s, wrist, aim, hint=None, pole=(-.6, -.7, -.7), slant=42):
        """wrist: where it goes, aim: where the point looks. hint: side to which the fingers close"""
        g = lambda v: tile(v, s.F) if np.ndim(v) < 2 else v; d = unit(g(aim)); s.slant = slant * D
        hand = lambda f, n: grasp(f, n, d, -1, s.slant, None if hint is None else g(hint), s.mode == 'wrap')
        a = s.shoulder('r', g(wrist)); w = s.arm('r', g(wrist), g(pole), hand, .55, calm=1.8); H = s.R[:, ID['hand_r']].copy()
        f = unit(w - s.J[:, ID['lowerarm_r']]); x = -H[..., 0]; b = np.arccos(np.clip(dot(f, x), -1, 1))[:, 0]; over = np.maximum(0, b - WRIST); over = gaussian_filter1d(over, .8, mode=s.mode); ax = np.cross(x, f); ax /= np.maximum(np.linalg.norm(ax, axis=1, keepdims=True), 1e-6); q = Rot.from_rotvec(ax * over[:, None]).as_matrix(); H = q @ H; s.R[:, ID['hand_r']] = H; d = app(q, d)  # the wrist has the last word: the blade goes with it
        y = unit(-H[..., 1] * 1.0 - d * dot(-H[..., 1], d)); s.W = np.stack([np.cross(y, d), y, d], -1); s.curl[:, 1] = 1; s.grip = w + app(H, np.array([-.085, -.026, 0]))
    def second(s, far, pole=(.75, -.8, .15)):
        """the left hand on the shaft, far metres in front of the right"""
        d = s.W[..., 2]
        if getattr(s, 'kind', None) == 'retiarius':  # the left hand slides back along the shaft before its arm is pulled out straight: a straight arm has no side for its elbow and spins
            far = np.full(s.F, far) if not np.ndim(far) else far; v = s.grip - s.J[:, ID['upperarm_l']]; L = .86 * sum(SK.arm); b = dot(v, d)[:, 0]; c = np.sum(v * v, 1) - L * L; most = -b + np.sqrt(np.maximum(b * b - c, 0)); over = np.maximum(0, far - np.clip(most, .13, None)); over = gaussian_filter1d(maximum_filter1d(over, 5, mode=s.mode), 1.6, mode=s.mode); far = far - over
        g = s.grip + d * (far[:, None] if np.ndim(far) else far); s.shaft = far if np.ndim(far) else np.full(s.F, far); a = s.shoulder('l', g)
        hand = lambda f, n: grasp(f, n, d, 1, 24 * D, None, s.mode == 'wrap')
        tgt = g
        for _ in range(5):
            e, w, n = two_bones(a, tgt, *SK.arm, tile(pole, s.F)); H = hand(unit(tgt - e), n); H = bent(H, unit(tgt - e), 1); tgt = g - app(H, np.array([.085, -.026, 0])); a = s.shoulder('l', tgt)
        s.arm('l', tgt, tile(pole, s.F), H); s.curl[:, 0] = 1
    def gaze(s, at=(0, 1.5, 6), k=.8, down=6):
        """the head keeps its small movements but looks to the opponent"""
        h, n = ID['head'], ID['neck_01']; J = s.J[:, h]; R = s.R[:, h]; v = np.asarray(at, float) - J; y, p = np.arctan2(v[:, 0], v[:, 2]), -np.arctan2(v[:, 1], np.hypot(v[:, 0], v[:, 2])) + down * D; f = R[..., 2]; y0, p0 = np.unwrap(np.arctan2(f[:, 0], f[:, 2])), -np.arcsin(f[:, 1]); y1 = y0 + (y - y0) * k; p1 = p0 + (p - p0) * k
        N_ = axis(Y, y1) @ axis(X, p1); up = R[..., 1]; r = N_ @ axis(Z, .3 * np.arctan2(-dot(up, N_[..., 0])[:, 0], dot(up, N_[..., 1])[:, 0])); s.R[:, h] = r; s.R[:, n] = slerp(s.R[:, ID['spine_03']], r, .5)
    def done(s, name, loop=False, **k): s.name, s.loop = name, loop; s.meta.update(k); return s
def frame_from(a0, b0, a1, b1):
    """per-picture version of frames for a grip that turns in the hand"""
    return frame(a1, b1) @ T(frame(a0, b0))
def spans(m):
    d = np.diff(np.concatenate([[0], m.astype(int), [0]])); return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))
def runs(m, value, least):
    """drops stretches of the other kind that are shorter than least"""
    m = m.copy()
    for a, b in spans(m != value):
        if b - a < least and a > 0 and b < len(m): m[a:b] = value
    return m
def warp(t, *k):
    """output times to source pictures through (seconds, picture) pairs, without kinks"""
    from scipy.interpolate import PchipInterpolator
    a = np.array(k, float); return PchipInterpolator(a[:, 0], a[:, 1])(np.clip(t, a[0, 0], a[-1, 0]))
def period(t, a, b, w=5):
    """the length of a cycle that fits best near b - a: pose and speed"""
    return a + min((n for n in range(b - a - w, b - a + w + 1) if a + n + 3 < len(t)), key=lambda n: np.linalg.norm(t.R[a:a + 3] - t.R[a + n:a + n + 3]) + 1.5 * np.linalg.norm((t.R[a + 2] - t.R[a]) - (t.R[a + n + 2] - t.R[a + n])))
def closed(take, L):
    """a loop: the last L pictures melt into those before the beginning. take has L pictures more than the loop"""
    n = len(take) - L; o = take.cut(0, n); k = ease((np.arange(L) + 1) / (L + 1)); o.P[:L] = lerp(take.P[n:], take.P[:L], k); o.R[:L] = slerp(take.R[n:], take.R[:L], k); return o

# ---- the guard of each type. Places are for a man of 1.75 m; R: from reliefs and finds, S: chosen here.
# pel, chest: heading, bend, lean. feet: left x, z, right x, z; toes: heading of the feet.
# c, n: middle and direction of the shield; w, aim: right wrist and direction of the weapon.
BASE = dict(hip=(.0, .845, -.035), pel=(-34, 7, 0), chest=(-24, 17, 1), feet=(.13, .27, -.15, -.27), toes=(-2, -46), c=(.05, .96, .47), n=(.02, .10, 1), w=(-.42, .97, -.03), aim=(.0, .11, 1), pole=(-.55, -.55, -.8), elbow=(.55, -1, -.35))
GUARD = {
    'murmillo': dict(hip=(.0, .832, -.035), chest=(-25, 19, 1), c=(.05, .955, .465)),
    'secutor': dict(hip=(.0, .812, -.01), pel=(-30, 8, 0), chest=(-20, 23, 1), feet=(.13, .26, -.15, -.28), c=(.02, .985, .44), n=(.0, .06, 1), w=(-.41, .92, -.05), aim=(.02, .15, 1)),
    'provocator': dict(hip=(.0, .865, -.03), pel=(-34, 5, 0), chest=(-26, 11, 1), c=(.06, 1.0, .46), w=(-.42, 1.0, .0), aim=(.0, .07, 1)),
    'thraex': dict(hip=(.0, .80, -.03), pel=(-36, 8, 0), chest=(-26, 21, 2), feet=(.14, .31, -.16, -.31), c=(.08, 1.06, .46), n=(.05, .12, 1), w=(-.47, 1.06, .07), aim=(.10, .50, .86), pole=(-.50, -1., -.42)),
    'hoplomachus': dict(hip=(.0, .84, -.04), pel=(-38, 6, 0), chest=(-30, 14, 1), c=(.10, 1.10, .46), n=(.05, .06, 1), w=(-.34, 1.02, -.06), aim=(.02, .16, 1), pole=(-.6, -.35, -1)),
    'retiarius': dict(hip=(.0, .80, -.04), pel=(-46, 9, 0), chest=(-40, 19, 0), feet=(.13, .33, -.16, -.33), toes=(-4, -58), w=(-.36, .90, -.10), aim=(.24, .24, 1), pole=(-.7, -.25, -1), far=.62)}
# S  a second way to wait, for the clips named here: the thraex lets the sica down beside his thigh, the point forward and a little up, and looks for the way under the rim
OTHER = {('thraex', 'guard2'): dict(w=(-.46, .86, -.02), aim=(.20, .10, 1), pole=(-.35, -.6, -1.), c=(.08, 1.09, .47), chest=(-22, 23, 2))}
TYPES = list(GUARD)
SHIELD = dict(murmillo=(.31, .50), secutor=(.31, .50), provocator=(.29, .42), thraex=(.28, .30), hoplomachus=(.19, .19))
def guard(kind, name=None):
    g = {**BASE, **GUARD[kind], **OTHER.get((kind, name), {})}; R = np.tile(np.eye(3), (N, 1, 1)); p, c = ypr(*g['pel']), ypr(*g['chest'])
    for i, k in ((0, 0), (1, .3), (2, .68), (3, 1)): R[i] = slerp(p[None], c[None], k)[0]
    h = ypr(-3, 7); R[5] = h; R[4] = slerp(c[None], h[None], .5)[0]; g['R'] = R; g['P'] = np.array(g['hip']) * [U, U, U]; return g

# ---- fighting moves: the recorded man turned into a gladiator of this type
FWD = 8 * D  # S  Male2 looks this much to the right of where he strikes (measured on his straight punches)
_t = {}
def source(name, mirror=False):
    k = (name, mirror)
    if k not in _t:
        t = load(name, SK); t = t.mirror() if mirror else t; _t[k] = t.turn(-np.median(yaw_of(t.bone('head'))[:8]) - FWD * (1 if name.startswith('Male2_E') else 0))
    return _t[k]
def fighter(kind, take, ref=None, amp=.8, legs=1.0, ends=True, head=1.0, name=None):
    """moves of the take, measured from its own stance, on the stance of this type"""
    g = guard(kind, name); F = len(take); r = ref or take.cut(0, 4); G = np.stack([mean_rot(r.R[:, i]) for i in range(N)]); J0 = r.J.mean(0); mid = (J0[ID['ball_l']] + J0[ID['ball_r']]) / 2 * [1, 0, 1]; o = Take(take.P.copy(), take.R.copy(), SK); m = Move(o, not ends)
    fade = np.ones(F)
    if ends: fade = 1 - ease((np.arange(F) - (F - 11)) / 10)
    for i in TORSO: k = amp * (head if i > 3 else 1); m.R[:, i] = power(take.R[:, i] @ G[i].T, k * fade) @ g['R'][i]
    m.P = g['P'] + (take.P - r.P.mean(0)) * (np.array([.85, 1, .85]) * amp ** .5)[None] * fade[:, None]; foot = g['feet']
    f0 = np.stack([J0[ID['ball_l']], J0[ID['ball_r']]]); y0 = np.stack([np.arctan2(G[ID[f'foot_{q}'], 0, 2], G[ID[f'foot_{q}'], 2, 2]) for q in 'lr'])
    for i in range(2):
        d = (m.ball[:, i] - f0[i]) * legs; d[:, 1] = m.ball[:, i, 1] - f0[i][1]; m.ball[:, i] = np.array([foot[i * 2], SK.rest['ball_l'][1], foot[i * 2 + 1]]) * [U, 1, U] + d * fade[:, None]
        m.yaw[:, i] = g['toes'][i] * D + np.angle(np.exp(1j * (m.yaw[:, i] - y0[i]))) * fade * .8; m.pitch[:, i] *= fade
    # pushed-off heel of the rear foot, as in every fighting stance
    m.air = 30; m.g = g; m.kind = kind; m.fist = {q: take.J[:, ID[f'hand_{q}']] - J0[ID[f'hand_{q}']] for q in 'lr'}; m.src = take; return m
def rest_of(m, k=1.0):
    """how far hips and shoulders have gone from the guard; the arms go along with part of it"""
    g = m.g; J = m.J; J0 = SK.fk(g['P'], g['R']); return {q: (J[:, ID[f'upperarm_{q}']] - J0[ID[f'upperarm_{q}']]) * k for q in 'lr'}
LONG = dict(hoplomachus=(1.2, .75), retiarius=(1.45, .55))  # shaft before and behind the right hand
def past_body(m, W, A):
    """the butt of a long shaft goes by his right side, not through him: the shaft turns about its own point, so the blow lands where it did"""
    f, b = LONG[m.kind]; q = np.linspace(-b, f * .3, 26); J = m.J; A = unit(A); g = m.grip; d = m.W[..., 2]; P = g[:, None] + d[:, None] * q[None, :, None]; need = np.zeros(m.F)
    for a, c, r in (('pelvis', 'spine_02', .13), ('spine_02', 'spine_03', .13), ('spine_03', 'neck_01', .12)):
        o, e = J[:, ID[a]][:, None], J[:, ID[c]][:, None] - J[:, ID[a]][:, None]; u = np.clip(dot(P - o, e) / dot(e, e), 0, 1); v = P - o - e * u; out = np.sqrt(np.maximum(r * r - v[..., 1] ** 2 - v[..., 2] ** 2, 0)) + v[..., 0]; inside = np.linalg.norm(v, axis=-1) < r; k = np.clip((f - q) / f, .3, None); need = np.maximum(need, np.where(inside, out / k, 0).max(1))
    if need.max() < .004: return None
    need = gaussian_filter1d(maximum_filter1d(np.minimum(need, .22), 5, mode=m.mode), 2., mode=m.mode); tip = W + A * f; W = W - np.stack([need, 0 * need, 0 * need], -1); return W, unit(tip - W)
def dress(m, c=None, n=None, w=None, aim=None, hint=None, pole=None, far=None, elbow=None, follow=.55, own=.18, roll=None):
    """arms: guard values plus what is given, plus a share of the movement of the shoulders and of the recorded fists"""
    g = m.g; F = m.F; go = rest_of(m); fl = {q: gaussian_filter1d(m.fist[q], .8, axis=0, mode=m.mode) for q in 'lr'}; lim = lambda v: v * (own / np.maximum(own, .0 + own)) ; soft = lambda v: .10 * np.tanh(v * own / .10)
    W = (tile(g['w'], F) if w is None else w) + (go['r'] * follow if w is None else 0) + (soft(fl['r']) if w is None else 0); A = tile(g['aim'], F) if aim is None else aim
    if w is None: A = A + np.stack([fl['r'][:, 0] * .5, fl['r'][:, 1] * .5, 0 * m.t], -1) * own * 3
    m.weapon(W, A, hint, g['pole'] if pole is None else pole, SHAFT[m.kind])
    for turn in range(3 if m.kind in LONG else 0):
        q = past_body(m, W, A)
        if q is None: break
        W, A = q; m.weapon(W, A, hint, g['pole'] if pole is None else pole, SHAFT[m.kind])
    if m.kind == 'retiarius': m.second(g['far'] if far is None else far); return m
    C = (tile(g['c'], F) if c is None else tile(g['c'], F) + c) + go['l'] * [.5, .8, .75] + soft(fl['l']) * [.6, .8, .8]; nn = tile(g['n'], F) + (0 if n is None else n); ch = m.R[:, ID['spine_03']] @ g['R'][3].T; nn = lerp(nn, app(ch, nn), .22)
    # the plate never touches face or front knee
    J = m.J; head = J[:, ID['head']] + app(m.R[:, ID['head']], np.array([0, .06, .13])); knee = J[:, ID['calf_l']]; hw, hh = SHIELD[m.kind]
    for p, r in ((head, .10), (knee, .12)):
        nu = unit(nn); d = C - p; along = dot(p - C, nu)[:, 0]; y = (p - C)[:, 1]; near = ease((hh + .12 - np.abs(y)) / .12); C = C + nu * (np.maximum(0, along + r) * near)[:, None]
    # and gives way to the sword arm: forwards, to his left or downwards, whichever is shortest
    for turn in range(3):
        m.shield(C, nn, elbow=g['elbow'] if elbow is None else elbow); J = m.J; lin = lambda a, b, k: a[:, None] + (b - a)[:, None] * np.linspace(0, 1, k)[None, :, None]; el, hd = J[:, ID['lowerarm_r']], J[:, ID['hand_r']]; q = np.concatenate([lin(J[:, ID['upperarm_r']], el, 5), lin(el, hd, 7), lin(m.grip, m.grip + m.W[..., 2] * (1.1 if m.kind == 'hoplomachus' else .5), 14)], 1); r = np.array([.055] * 5 + [.045] * 7 + [.022] * 14)
        v = np.einsum('tki,tij->tkj', q - m.c[:, None], m.S); x, y, z = v[..., 0], v[..., 1], v[..., 2]; bow = z + (.13 if hh > .4 else .05) * (x / hw) ** 2; hit = (np.abs(x) < hw + r * .5) & (np.abs(y) < hh + r * .5) & (np.abs(bow) < r); ways = np.stack([bow + r, x + hw + r, hh + r - y], -1); ways = np.where(ways > 0, ways, 9) * hit[..., None]; k = np.argmin(ways, -1); go = np.stack([np.where(k == i, ways[..., i], 0).max(1) for i in range(3)], -1); go = np.minimum(go, .09)
        if go.max() < 1e-3: break
        wide = maximum_filter1d(go, 5, axis=0, mode=m.mode); go = gaussian_filter1d(wide, 1.6, axis=0, mode=m.mode); C = C + m.S[..., 2] * go[:, :1] + m.S[..., 0] * go[:, 1:2] - m.S[..., 1] * go[:, 2:3]
    m.shield(C, nn, elbow=g['elbow'] if elbow is None else elbow); return m
def reach_of(take, q, a, b):
    """0 at the guard, 1 with the arm at its longest: the run of the recorded blow itself"""
    J = take.J; r = np.linalg.norm(J[:, ID[f'hand_{q}']] - J[:, ID[f'upperarm_{q}']], axis=1); lo = np.median(r[:4]); e = np.clip((r - lo) / (r.max() - lo), 0, 1); return gaussian_filter1d(e, .35, mode='nearest')

def raised(kind, g, k):
    """chest to chest the spear is drawn back and looks past the other man's shoulder, nearly level: ready for the moment they part"""
    return {} if kind != 'hoplomachus' else dict(aim=lerp(tile(g['aim'], len(k)), tile((-.17, .26, 1), len(k)), k), w=lerp(tile(g['w'], len(k)), tile((-.40, 1.06, -.14), len(k)), k), pole=lerp(tile(g['pole'], len(k)), tile((-.8, -.8, -.5), len(k)), k))
def g_P(kind): return guard(kind)['P']
def strike(kind, name, src, mirror, start, peak, back, aim='high', ready=.20, hit=.44, end=None, amp=.68, tgt=(-.04, -.02, 1), point=(.0, -.03, 1), wind=None, waim=None, arc=None, arc2=None, lunge=.17, sink=.045, side='r', shield=(.14, -.06, -.03), turn=(-.22, 0, 0), hint=None, pole=None, reach=.97, round_=(0, 0, 0), coil=9, step=0, short=1., stay=.02, through=None, load=(.014, .045), pull=.05, **meta):
    """start, peak, back: pictures of the source where the blow begins, lands and is over. ready: the arm is drawn back, hit: it lands; between
    them the arm goes out in one smooth run: a kilo of iron does not whip like an empty fist. step: the foot that goes forward, 1 for the right foot that
    passes the left (Vegetius: right foot forward at the reach of the sword). short: how much of the way a feint goes. coil: degrees by which
    the shoulders draw back first; hips, back and breast come forward one after the other. stay: seconds for which a point that struck is left there.
    load: how far hips sink and go back over the rear leg before the blow, pull: how far the shield is drawn in before it is the weapon, metres. through: what a cut does after it landed. w, aim: how far the wrist goes on and where the blade then looks; way, waya: wrist against the guard and
    blade half way home, on another road than the one it came; turn: degrees by which the shoulders go on; over, rest: seconds of the carry and of the stop at its end; c: the shield makes room."""
    end = end or hit + (.95 if step else .74); F = int(round(end * FPS)) + 1; t = np.arange(F) / FPS; s = source(src, mirror); lift_ = ready; by = hit - ready; ready = max(ready, hit - (.30 if through else .27)) if step else ready; run = hit - ready  # he passes with the arm drawn back, and it goes out as the foot comes down
    k = warp(t, (0, max(0, start - 5)), (ready, start + .4), (hit, peak), (hit + .1, peak + 2.2), (end, back)); take = s.at(k); ref = s.cut(max(0, start - 8), max(4, start - 3))
    e = np.interp(k, np.arange(len(s)), reach_of(s, side, start, peak)); full = .05 if step and not through else 0; stay = max(stay, full); x = np.clip((t - ready + .03) / (run + .03 - full), 0, 1)  # a passing thrust has the arm out a moment before it lands, or it lands with a bent elbow
    e = np.where(t < hit + .01, np.where(t < ready - .03, 0, .1 * e + .9 * (.55 * ease(x) + .45 * x)), np.where(t > hit + .55, e * (1 - ease((t - hit - .55) / .15)), e))
    e = np.where(t > hit, np.maximum(e, 1 - ease((t - hit - stay) / ((.26 if step else .30) if short > .9 else .24))), e); e = gaussian_filter1d(e, .9, mode='nearest') * short; u = bump(t, 0, ready, hit, hit + .16)
    m = fighter(kind, take, ref, amp=amp)
    for i, w_, till in ((0, .45, .45), (1, .6, .6), (2, .85, .75), (3, 1, .9)): m.R[:, i] = ypr(-coil * w_ * bump(t, .0, ready * .9, ready, ready + run * till), 0, 0) @ m.R[:, i]
    m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); a0 = lift_ - (.06 if step else .02); land = hit - (.0 if step else .02); r0, r1 = (hit + .24, hit + .60) if step else (hit + .24, hit + .46); go = bump(t, a0, hit, hit + .12, min(end - .06, r1 + .12))
    m.P += np.stack([0 * t, -sink * go, lunge * (.50 if step else .62) * go], -1) + np.stack([0 * t, -load[0] * u, -load[1] * u], -1) * (1 - np.minimum(e / short, 1))[:, None]
    if step:  # he passes: the right side comes to the front
        for i, w_ in ((0, 1), (1, .9), (2, .75), (3, .6)): m.R[:, i] = ypr(56 * w_ * go, 0, 0) @ m.R[:, i]
        m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
    # out of the lunge: from a tenth of a second after the hit the breast comes up, the hips go back behind the front foot, and only then the feet move. up_: he comes up a little higher than his guard and sinks into it again
    up_ = ease((t - hit - .02) / (.27 if not through else .32)); m.P = g_P(kind) + (m.P - g_P(kind)) * (1 - .93 * ease((t - hit - (.05 if step else .04)) / (.62 if step else .36)))[:, None]; tall = bump(t, hit + .16, hit + .38, hit + .42, end - .04)
    for i, w_ in ((0, .55), (1, .75), (2, .9), (3, 1)): m.R[:, i] = ypr(0, -3.5 * w_ * tall, 0) @ slerp(m.R[:, i], np.repeat(guard(kind)['R'][i][None], F, 0), .88 * w_ * up_)
    m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.P[:, 1] += .010 * tall
    if through: th = {**dict(over=.17, rest=.03, turn=8, c=(0, 0, -.08)), **through}; on_ = hit + th['over']; car = np.clip((t - hit) / th['over'], 0, 1); car = car * (2 - car) * (1 - ease((t - on_ - th['rest']) / (end - .06 - on_ - th['rest'])))
    if through:
        for i, w_ in ((0, .3), (1, .55), (2, .8), (3, 1)): m.R[:, i] = ypr(th['turn'] * w_ * car, 4 * w_ * car * (1 - up_), 0) @ m.R[:, i]
        m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
    q = step; o = 1 - q; swing = bump(t, a0, a0 + (land - a0) * .5, land - (land - a0) * .35, land) + (1. if step else .7) * bump(t, r0, r0 + (r1 - r0) * .4, r0 + (r1 - r0) * .6, r1); fw = ease((t - a0) / (land - a0)) - ease((t - r0) / (r1 - r0))
    m.ball[:, q] = m.ball[0, q]; m.ball[:, q, 2] += lunge * fw; m.ball[:, q, 1] += .055 * swing; m.ball[:, q, 0] += (.045 * fw if step else 0); m.pitch[:, q] = (.35 * swing * (t < hit) + 22 * D * bump(t, r0 - .06, r0 + .06, r0 + .10, r1) if step else m.pitch[:, q] - .12 * swing * (t < hit)); m.on[:, q] = swing < .04; m.on[:, o] = True; m.ball[:, o] = m.ball[0, o]
    m.yaw[:, o] = m.yaw[0, o] + (.8 if not step else .3) * (m.yaw[:, o] - m.yaw[0, o]); m.yaw[:, q] = m.yaw[0, q] + (38 * D * fw if step else 0); m.hold(); push = bump(t, a0, hit, hit + .06, hit + .34); m.pitch[:, o] = np.maximum(m.pitch[:, o] * (1 - ease((t - hit - .1) / .25)), (20 if step else 30) * D * push); m.gaze(); m.legs()
    g = m.g; sh = m.J[:, ID['upperarm_r']]; L = sum(SK.arm)
    if side == 'l':  # the shield itself is the weapon
        fw = np.stack([0 * t, .02 * e, .20 * e - pull * u * (1 - e)], -1); dress(m, c=fw, n=tile((0, 0, 0), F) + np.stack([0 * t, -.06 * e, 0 * t], -1), own=.1, **raised(kind, g, bump(t, 0, hit - .06, hit + .2, end - .06))); m.meta.update(aim='push')
    else:
        G = tile(g['w'], F) + rest_of(m)['r'] * .7; W0 = G + u[:, None] * np.asarray(wind if wind is not None else (-.02, .02, -.11), float); a = sh + unit(tile(tgt, F)) * L * reach; W0 = W0 - 4 * (u * (1 - u) * (t < hit))[:, None] * np.asarray(round_, float); W = lerp(W0, a, e); A = lerp(lerp(tile(g['aim'], F), tile(waim if waim is not None else g['aim'], F), u), tile(point, F), ease(np.minimum(1, e * 1.25)))
        if arc is not None: W += np.asarray(arc, float) * (4 * e * (1 - e) * (t <= hit))[:, None] + np.asarray(arc if arc2 is None else arc2, float) * ((2 if arc2 is None else 4) * e * (1 - e) * (t > hit))[:, None]
        if through:  # the blade does not stop where it struck: it is drawn on, down and across, and comes home low
            from scipy.interpolate import PchipInterpolator as Run
            n = int(round(hit * FPS)); at = np.array([(n - 2) / FPS, (n - 1) / FPS, n / FPS, on_, on_ + th['rest'], on_ + th['rest'] + .19, end - .10, end]); home = lambda v: [v[n - 2], v[n - 1], v[n]]; a1, a2 = unit(np.array(th['aim'], float)), unit(np.array(th['waya'], float)); A = unit(A); w1 = W[n] + np.asarray(th['w'], float); w2 = W0[n + 6] * .3 + G[0] * .7 + np.asarray(th['way'], float)
            Wn = Run(at, np.array(home(W) + [w1, w1 + .12 * (w2 - w1), w2, W0[-1], W0[-1]]))(t); An = unit(Run(at, np.array(home(A) + [a1, unit(lerp(a1, a2, .1)), a2, A[-1], A[-1]]))(t)); W = np.where((t >= hit)[:, None], Wn, W); A = np.where((t >= hit)[:, None], An, A)
        h = None; p = lerp(tile(g['pole'], F), tile(pole if pole is not None else (-.75, -.55, -.35), F), np.maximum(e, u if pole is not None else 0)); q_ = np.maximum(e, .4 * u)[:, None]; cover = (bump(t, hit + .34, hit + .48, hit + .52, end - .04) if through else bump(t, hit + .16, hit + .36, hit + .46, end - .05))[:, None] * ([-.02, .035, .02] if SHIELD.get(kind, (0, 1))[1] > .4 else [-.05, .035, .04])
        if kind == 'retiarius': dress(m, w=W, aim=A, hint=h, pole=p, far=g['far'] - .24 * e + .05 * u * (1 - e))
        else: dress(m, c=np.asarray(shield, float) * q_ + cover + (car[:, None] * np.asarray(th['c'], float) if through else 0), n=np.asarray(turn, float) * q_, w=W, aim=A, hint=h, pole=p)
        m.meta.update(aim=aim)
    v = np.linalg.norm(np.gradient(m.J[:, ID['hand_r' if side == 'r' else 'hand_l']], axis=0), axis=1) * FPS; m.meta.update(ready=lift_, hit=hit, free=round(min(end - .1, hit + (.42 if step else .30)), 3), by=round(by, 3), lead=q or None, whoosh=round(float(t[int(np.argmax(np.where(t < hit, v, 0)))]) - .05, 3), speed=round(float(v.max()), 1), **meta); return m.done(f'{kind}/{name}')
# S  the weapon behind a raised board: how far the hand goes from its place in the guard, metres, and where the point then looks. Sword men draw it to the ribs under the shoulder for a thrust over the rim, the sica goes up beside the helmet, the spear lies level at the shoulder
COCK = {'murmillo': ((-.05, .14, -.12), (.0, -.03, 1)), 'secutor': ((-.05, .13, -.12), (.02, .02, 1)), 'provocator': ((-.04, .13, -.16), (.03, -.05, 1)), 'thraex': ((-.05, .22, -.12), (-.14, .92, .36)), 'hoplomachus': ((-.06, .16, -.14), (.03, .03, 1))}
def defend(kind, name, src, mirror, start, peak, back, meet=.24, end=1.0, amp=.7, c=(0, 0, 0), n=(0, 0, 0), sink=.03, back_=.03, w=None, aim=None, far=0, hold=.16, legs=.5, most=None, after=None, **meta):
    F = int(round(end * FPS)) + 1; t = np.arange(F) / FPS; s = source(src, mirror); take = s.at(warp(t, (0, start), (meet, peak), (meet + hold, peak + 4), (end, back))); m = fighter(kind, take, s.cut(max(0, start - 5), start + 2), amp=amp, legs=legs)
    if most: d = m.P[:, 2] - guard(kind)['P'][2]; m.P[:, 2] -= np.where(d < 0, d + most * np.tanh(-d / most), 0)  # the feet stay, so the hips go no further back than the front leg can follow bent
    e = bump(t, 0, meet - .02, meet + hold, min(end - .08, meet + hold + .5)); jar = np.exp(-np.maximum(0, t - meet) * 11) * (t >= meet - .001) * np.cos(np.maximum(0, t - meet) * 26); m.P += np.stack([0 * t, -sink * e, -back_ * e - .02 * jar], -1); m.on[:] = True; m.ball[:] = m.ball[:1]; m.yaw[:] = m.yaw[:1]; m.pitch[:] = 0; m.hold(); m.gaze(); m.legs(); q = e[:, None]; J = jar[:, None]
    c = q * np.asarray(c, float) + (0 if after is None else bump(t, meet + .06, meet + .20, meet + hold + .22, end - .06)[:, None] * np.asarray(after, float))  # after: where the board goes as soon as the blow has landed on it: he wants to see again
    if kind in COCK and name in ('high', 'drop', 'side'):  # behind the raised board the arm with the weapon does not sleep: it is drawn back and up, ready for the answer, and comes a hand's breadth forward again before the guard is back
        dw, da = COCK[kind]; k = {'high': 1., 'drop': .8, 'side': .75}[name]; u = bump(t, .05, meet + .10, meet + hold + .12, end - .10)[:, None] * k; f = bump(t, meet + hold + .10, meet + hold + .34, meet + hold + .40, end)[:, None]; W = tile(m.g['w'], F) + rest_of(m)['r'] * .6 + u * np.asarray(dw, float) + f * [.01, .02, .07] + J * [0, .01, -.02]
        dress(m, c=c + J * [0, .012, -.045], n=q * np.asarray(n, float) + J * [.02, .05, 0], w=W, aim=unit(lerp(unit(tile(m.g['aim'], F)), unit(tile(da, F)), u[:, 0])))
    elif kind == 'retiarius': dress(m, w=tile(m.g['w'], F) + rest_of(m)['r'] * .6 + q * np.asarray(w if w is not None else (.03, .12, .12), float) + J * [0, .01, -.03], aim=tile(m.g['aim'], F) + q * np.asarray(aim if aim is not None else (.22, .30, 0), float), far=m.g['far'] + far * e)
    else: dress(m, c=c + J * [0, .012, -.045], n=q * np.asarray(n, float) + J * [.02, .05, 0], **(raised(kind, m.g, e) if name == 'brace' else {}))
    return m.done(f'{kind}/{name}', meet=meet, **meta)
def shift(kind, name, src, mirror, a, b, L=5, amp=.85):
    """one step of the front foot and one of the rear, as a loop on the spot; the game moves him"""
    s = source(src, mirror); b = period(s, a, b); take = s.cut(a, b + L); d = take.P[b - a] - take.P[0]; d[1] = 0; take = take.copy(); take.P -= d * (np.arange(len(take)) / (b - a))[:, None]
    Q = closed(take, L); ref = s.cut(0, 8); m = fighter(kind, Q, None, amp=amp, ends=False); F = m.F
    J0 = Q.J; real = s.cut(a, b); rb = real.J[:, B('ball_l', 'ball_r')]
    for i in range(2):
        v = np.linalg.norm(np.gradient(rb[:, i], axis=0)[:, [0, 2]], axis=1) * FPS; m.on[:, i] = runs(runs(v < .3, True, 2), False, 3); f = m.g['feet']
        for x, y in spans(~m.on[:, i]): m.ball[x:y, i, 1] = SK.rest['ball_l'][1] + np.maximum(.012, rb[x:y, i, 1] - np.percentile(rb[:, i, 1], 10)) * np.sin(np.pi * (np.arange(x, y) - x + 1) / (y - x + 1)) ** .3
        m.ball[m.on[:, i], i, 1] = SK.rest['ball_l'][1]
    # hips, back and head swing about the guard, not about the first picture
    for i in TORSO: m.R[:, i] = (power(Q.R[:, i] @ mean_rot(Q.R[:, i]).T, amp)) @ m.g['R'][i]
    m.P = m.g['P'] + (Q.P - Q.P.mean(0)) * [.9, .45 if name in ('dash', 'flee') else .8, .9]; m.gaze(k=.85)
    J = m.J  # a leg in the air is never pulled out straight: a straight knee has no side, and the shin spins when the clip is fitted to the ground he really covers
    if name in ('retreat', 'flee'): m.P[:, 1] -= .012
    for i, q in enumerate('lr'):
        d = m.ankle(i) - J[:, ID[f'thigh_{q}']]; far = np.linalg.norm(d, axis=1); pull = np.maximum(0, 1 - .95 * SK.leg / far) * 1.5; pull = gaussian_filter1d(np.where(m.on[:, i], 0, np.minimum(pull, .16)), 1., mode='wrap') * ~m.on[:, i]; m.ball[:, i, 0] -= d[:, 0] * pull; m.ball[:, i, 2] -= d[:, 2] * pull; m.ball[:, i, 1] += .06 * np.minimum(pull, .15) * ~m.on[:, i]
    m.legs(); m.fist = {q: v - v.mean(0) for q, v in m.fist.items()}; dress(m, own=.15); return m.done(f'{kind}/{name}', True, speed=round(float(np.linalg.norm(d)) / ((b - a) / FPS), 2), step=round(float(np.linalg.norm(d)), 3))
# S  how each type waits. beat: seconds of one shift from foot to foot; side, fore, dip: metres the hips travel; turn, bow: degrees of the breast; hand: metres the fist wanders; tip: how far the blade looks about (x, y);
# lift: metres the shield is eased up and let down; look: degrees of the glances; hold: how long he stays on a foot (1 a swing, 3 a step and a stay)
WAIT = {
    'murmillo': dict(beat=2.9, side=.022, fore=.016, dip=.010, turn=3.0, bow=1.6, hand=.036, tip=(.07, .11), lift=.020, look=(5, 4), hold=2.4),  # heavy: he sits on one leg, then on the other, and eases the weight of the shield
    'secutor': dict(beat=2.2, side=.014, fore=.028, dip=.012, turn=2.4, bow=2.4, hand=.036, tip=(.06, .11), lift=.014, look=(7, 3), hold=1.8),  # pushes forward again and again, looks out left and right of the rim: small eye holes
    'provocator': dict(beat=2.6, side=.018, fore=.018, dip=.007, turn=2.6, bow=1.2, hand=.032, tip=(.09, .08), lift=.014, look=(4, 5), hold=2.8),  # upright and quiet, the point draws a small circle
    'thraex': dict(beat=1.8, side=.024, fore=.022, dip=.014, turn=5.0, bow=2.2, hand=.042, tip=(.22, .16), lift=.020, look=(6, 5), hold=1.4),  # the bent blade never rests: the wrist rolls it out and in
    'hoplomachus': dict(beat=2.3, side=.020, fore=.022, dip=.009, turn=3.0, bow=1.4, hand=.032, tip=(.045, .06), lift=.030, look=(5, 5), hold=1.9),  # the long point searches for a gap, the small shield is always on the way
    'retiarius': dict(beat=1.6, side=.026, fore=.024, dip=.014, turn=3.6, bow=2.0, hand=.028, tip=(.07, .06), lift=0, look=(7, 6), hold=1.3)}  # on the balls of his feet, the prongs threaten now high, now low
def waiting(m, kind, seed, amp=1.0):
    """shift of the weight, breath, glances and a restless weapon, laid on the recorded stillness. Whole numbers of waves of unequal length, so the loop closes and no two seconds are alike"""
    w = WAIT[kind]; T0 = m.F / FPS; rs = np.random.default_rng(seed); x = 2 * np.pi * m.t / T0; n = max(2, round(T0 / w['beat'])); ph = rs.uniform(0, 2 * np.pi, 12)
    def wander(i, *q): return sum(a * np.sin(max(1, round(n * f)) * x + ph[(i + j) % 12] * (1 + j)) for j, (f, a) in enumerate(q)) / sum(a for _, a in q) * 1.25
    y = x + .55 / n * np.sin(x + ph[0]) + .35 / n * np.sin(2 * x + ph[1]); s = np.tanh(w['hold'] * np.sin(n * y)) / np.tanh(w['hold']); s = gaussian_filter1d(s, 2, mode='wrap'); late = lambda v, k: np.interp(m.t - k, m.t, v, period=T0); going = 1 - s * s
    size = 1 + .25 * np.sin(x + ph[2]); s = s * size; a = np.array(m.g['feet']); d = unit(np.array([a[2] - a[0], 0, a[3] - a[1]])[None])[0]  # s: 1 on the rear foot, -1 on the front foot
    nb = max(1, round(T0 / 2.6)); br = np.sin(nb * x + ph[3]) + .22 * np.sin(2 * nb * x + ph[3] + 1.1)
    m.P += amp * np.stack([-w['side'] * s + .3 * w['side'] * wander(4, (1.7, 1), (2.6, .5)), -w['dip'] * (1 - going) * .5 + .35 * w['dip'] * wander(5, (1.4, 1), (2.3, .6)) + .003 * br, -w['fore'] * s + .3 * w['fore'] * wander(6, (1.3, 1), (2.1, .6))], -1)
    tw, bo = late(s, .12) * w['turn'] + .4 * w['turn'] * wander(7, (1.6, 1), (2.7, .5)), -late(s, .10) * w['bow'] * .6 + .5 * w['bow'] * wander(8, (1.3, 1), (2.2, .6))
    for i, k in ((0, .35), (1, .55), (2, .8), (3, 1)): m.R[:, i] = ypr(-amp * tw * k, amp * bo * k - (1.1 * br if i > 1 else .3 * br), amp * 1.6 * late(s, .06) * (.5 - k)) @ m.R[:, i]
    m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.heave = 2.4 * late(br, .08)
    # glances: he looks somewhere for a third of a second and comes back
    gl = np.zeros((m.F, 2)); at = (np.arange(max(2, round(T0 / 2.4))) + rs.uniform(.2, .8, max(2, round(T0 / 2.4)))) / max(2, round(T0 / 2.4)); way = rs.permutation(len(at))
    for j, u in enumerate(at): q = (m.t / T0 - u + .5) % 1 - .5; q = q * T0; b = bump(q, -.12, 0, .22 + .2 * rs.random(), .62); o = [(1, .3), (-1, .2), (.2, 1), (-.4, -.7)][way[j] % 4]; gl += b[:, None] * np.array(o) * w['look']
    m.glance = gl; k = lambda i, *q: wander(i, *q); h = w['hand']; o = [-h * .6 * late(s, .16) + h * .7 * k(9, (1.3, 1), (2.4, .7)), h * .8 * k(10, (1.1, 1), (1.9, .8), (3.1, .3)) + .004 * br, h * .9 * k(11, (1.5, 1), (2.6, .6))]
    m.fidget = dict(w=amp * np.stack(o, -1), aim=amp * np.stack([w['tip'][0] * k(1, (1.2, 1), (2.3, .8), (3.4, .25)), w['tip'][1] * k(2, (1.5, 1), (2.5, .7)), 0 * x], -1), c=amp * np.stack([.35 * w['lift'] * k(3, (1.2, 1), (2.2, .6)), w['lift'] * k(5, (.8, 1), (1.7, .6)) + .004 * br, .5 * w['lift'] * k(8, (1.4, 1), (2.3, .5))], -1), n=amp * np.stack([1.6 * w['lift'] * k(6, (1.1, 1), (1.9, .7)), 1.4 * w['lift'] * k(0, (1.3, 1), (2.1, .6)), 0 * x], -1))
def idle(kind, name, src, a, b, L=24, amp=1.0, rate=1.0):
    """small shifts and breath of a man who waited in a crouch for minutes (CMU 140), on this type's guard"""
    s = source(src, True); take = s.cut(a, b + L); take = take.at(np.arange(0, len(take) - 1, rate)); Q = closed(take, L); m = fighter(kind, Q, None, amp=1, ends=False, name=name)
    for i in TORSO: q = Q.R[:, i] @ mean_rot(Q.R[:, i]).T; m.R[:, i] = power(q, .6 * amp) @ m.g['R'][i]
    m.P = m.g['P'] + np.tanh((Q.P - Q.P.mean(0)) * .8 * amp / .06) * .06; f = m.g['feet']; own = name.startswith('guard')
    if own: waiting(m, kind, sum(map(ord, kind + name)))
    for i in range(2): m.ball[:, i] = np.array([f[2 * i] * U, SK.rest['ball_l'][1], f[2 * i + 1] * U]); m.yaw[:, i] = m.g['toes'][i] * D; m.pitch[:, i] = 0
    m.pitch[:, 1] = 9 * D; m.gaze(k=.75)
    if own: m.R[:, 5] = ypr(m.glance[:, 0], -m.glance[:, 1]) @ m.R[:, 5]; m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
    m.legs(); m.fist = {q: v - v.mean(0) for q, v in m.fist.items()}
    if own: g = m.g; q = m.fidget; dress(m, own=.12, w=tile(g['w'], m.F) + rest_of(m)['r'] * .75 + q['w'], aim=tile(g['aim'], m.F) + q['aim'], c=q['c'], n=q['n'], far=g['far'] + .02 * np.sin(2 * np.pi * 3 * m.t / (m.F / FPS)) if kind == 'retiarius' else None)
    else: dress(m, own=.30, follow=.7)
    return m.done(f'{kind}/{name}', True)

# ---- everybody else, and gladiators who do not fight: recorded men, with props put into their hands
def person(name, src, a, b, L=0, mirror=False, feet=None, still=False, face=True, rate=1.0, gaze=None, sm=0):
    t = load(src, SK); t = t.mirror() if mirror else t; t = t.cut(a, b + L); t = t.at(np.arange(0, len(t) - .5, rate)) if rate != 1 else t
    if sm: t.R = smooth_rot(t.R, sm)
    if face: t = t.turn(-np.median(yaw_of(t.bone('pelvis'))) if L else -np.median(yaw_of(t.bone('pelvis'))[:5]))
    L = int(round(L / rate)); t = closed(t, L) if L else t; J = t.J; mid = (J[:, ID['ball_l']] + J[:, ID['ball_r']]).mean(0) / 2 if still else (J[0, ID['ball_l']] + J[0, ID['ball_r']]) / 2; t = t.move(-mid[0], -mid[2]); m = Move(t, bool(L))
    if still: m.on[:] = True; m.pitch[:] = 0; m.ball[:] = np.median(m.ball, 0); m.yaw[:] = np.median(m.yaw, 0); m.hold()
    else: m.plant()
    m.R[:, 5] = swing_to(m.R[:, 5], m.R[:, 3], 62 * D); m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5)
    if feet is not None:
        for i in range(2): m.ball[:, i, 0], m.ball[:, i, 2], m.yaw[:, i] = feet[i * 3], feet[i * 3 + 1], feet[i * 3 + 2] * D
        m.P[:, 0] += (feet[0] + feet[3]) / 2; m.P[:, 2] += (feet[1] + feet[4]) / 2 - .0
    if gaze: m.gaze(*gaze)
    m.legs(); m.src = t; return m.done(name, bool(L))
def walk(name, src, a, b, L=4, mirror=False, stride=None):
    """a walk of two steps on the spot, a: left heel comes down"""
    t = load(src, SK); t = t.mirror() if mirror else t; b = period(t, a, b); c = t.cut(a, b + L); y = np.unwrap(yaw_of(c.bone('pelvis'))); d = c.P[b - a] - c.P[0]; h = np.arctan2(d[0], d[2]); h += np.pi * (np.cos(h - y.mean()) < 0); c = c.turn(-h); d = c.P[b - a] - c.P[0]; d[1] = 0
    real = c.J[: b - a, B('ball_l', 'ball_r')]; c.P -= d * (np.arange(len(c)) / (b - a))[:, None]; q = closed(c, L); mid = q.P.mean(0); q = q.move(-mid[0], -mid[2]); m = Move(q, True)
    for i in range(2): v = np.linalg.norm(np.gradient(real[:, i], axis=0)[:, [0, 2]], axis=1) * FPS; m.on[:, i] = runs(runs(v < .38, True, 3), False, 3); m.ball[:, i, 1] = np.maximum(m.ball[:, i, 1], SK.rest['ball_l'][1])
    for i in range(2):  # the toes come down in good time: the game may end a first, short step a twentieth of a second early, and a ball of the foot still 7 cm up would drop like a stone
        a0 = next(a for a in range(m.F) if not m.on[a, i] and m.on[a - 1, i]); k = 0
        while not m.on[(a0 + k) % m.F, i]: k += 1
        for j in range(k): f = (a0 + j) % m.F; u = (j + 1) / (k + 1); y0 = SK.rest['ball_l'][1]; low = ease((u - .55) / .38); m.ball[f, i, 1] = y0 + (m.ball[f, i, 1] - y0) * (1 - .70 * low); m.ball[f, i, 2] -= low * max(0, m.ball[f, i, 2] - m.ball[(a0 + k) % m.F, i, 2] - .012); m.pitch[f, i] = max(m.pitch[f, i], -(30 - 8 * low) * D)
        for j in range(3): f = (a0 + k + j) % m.F; w_ = (3 - j) / 4; m.pitch[f, i] = max(m.pitch[f, i], -22 * w_ * D)
    m.legs(); m.src = q; return m.done(name, True, speed=round(float(np.linalg.norm(d)) / ((b - a) / FPS), 2), step=round(float(np.linalg.norm(d)), 3))
GO = {'go': ('Male2_B3_Walk', 53, 85, 1.0), 'goback': ('Male2_B5_WalkBackwards', 58, 94, .9), 'goside': ('Male2_B3_Walk', 53, 85, .7)}
def go(kind, name):
    """A walk behind the guard: hips, back and feet of a recorded walk, laid on the stance of this type. Each half of the recorded cycle is averaged with its own mirror image half a cycle later, so left and right are the same step:
    a man who was recorded has a stronger leg, and in a loop that is seen as a limp. The guard turns him sideways; the swing of hips and breast is that of a man who walks where his feet go."""
    src, a, b, amp = GO[name]; w = walk('x', src, a, b); q = w.src; n = 2 * int(round(w.F / 2)); at = np.arange(n) * w.F / n; loop = Take(np.concatenate([q.P, q.P[:2]]), np.concatenate([q.R, q.R[:2]]), SK).at(at); h = n // 2
    o = loop.mirror(); P = (loop.P + np.roll(o.P, h, 0)) / 2; Q = Take(P, slerp(loop.R, np.roll(o.R, h, 0), .5), SK); m = fighter(kind, Q, None, amp=1, ends=False); g = m.g; m.mode = 'wrap'
    for i in TORSO: m.R[:, i] = power(Q.R[:, i] @ mean_rot(Q.R[:, i]).T, amp * (1 if i < 4 else .5)) @ g['R'][i]
    m.P = g['P'] + (Q.P - Q.P.mean(0)) * [.8, .8, .5] + [0, .012, 0]; m.gaze(k=.85); each = lambda v: np.stack([np.interp(at, np.arange(w.F + 1), np.append(v[:, i], v[0, i])) for i in range(2)], -1); even = lambda v: np.stack([(v[:, 0] + np.roll(v[:, 1], h)) / 2, (np.roll(v[:, 0], h) + v[:, 1]) / 2], -1)
    tip, high, on = even(each(w.pitch)), even(each(w.ball[..., 1])), even(each(w.on.astype(float))) > .5; f = g['feet']
    for i in range(2): z = w.ball[:, i, 2]; z = np.interp(at, np.arange(w.F + 1), np.append(z, z[0])); m.ball[:, i] = np.stack([np.full(n, f[2 * i] * U), high[:, i], (z - z.mean()) * .8], -1); m.yaw[:, i] = g['toes'][i] * D * (.4 if i else 1)
    m.pitch, m.on = tip.copy(), on.copy(); m.knee[:] = 0; m.legs(); m.pitch = tip; m.fist = {k: v - v.mean(0) for k, v in m.fist.items()}; dress(m, own=.18); return m.done(f'{kind}/{name}', True, speed=1.3, step=1.2)
def chest(m, v):
    """from the frame of the breast to the root's"""
    return app(m.R[:, ID['spine_03']], np.asarray(v, float))
def hold(m, wr=None, aim=None, er=(-.6, -.6, -.6), slant=42, hint=None, c=None, n=None, hl=None, fl=None, pl=(-1, 0, 0), el=(.6, -.7, -.5), far=None, up=Y, breast=.5, swing=.0, pr=None, fr=None):
    """puts hands to use. wr, hl: wrist from the shoulder in arm lengths; aim: the weapon; c, n: shield from the left shoulder. Half in the frame of the breast."""
    L = sum(SK.arm); Rc = m.R[:, ID['spine_03']]; Q = slerp(axis(Y, yaw_of(m.R[:, 0])), Rc, breast); J = m.J; f = lambda v: app(Q, np.asarray(v, float)); fs = {q: gaussian_filter1d(app(T(Q), m.src.J[:, ID[f'hand_{q}']] - m.src.J[:, ID[f'upperarm_{q}']]), 1, axis=0, mode=m.mode) for q in 'lr'}; fs = {q: (v - v.mean(0)) * swing for q, v in fs.items()}
    if wr is not None:
        s = J[:, ID['upperarm_r']] + f(wr) * L + np.einsum('tij,tj->ti', Q, fs['r'])
        if aim is not None: m.weapon(s, f(aim), None if hint is None else f(hint), f(er), slant)
        else: m.arm('r', s, f(er), (lambda F_, n_: frames(-X, -Y, F_ * .5 + f(fr), f(pr))) if fr is not None else None); m.curl[:, 1] = .45
    if c is not None: m.shield(J[:, ID['upperarm_l']] + f(c) + np.einsum('tij,tj->ti', Q, fs['l']), f(n), f(up), f(el))
    elif far is not None: m.second(far)
    elif hl is not None: s = J[:, ID['upperarm_l']] + f(hl) * L + np.einsum('tij,tj->ti', Q, fs['l']); m.arm('l', s, f(el), (lambda F_, n_: frames(X, -Y, F_ * .5 + f(fl), f(pl))) if fl is not None else None); m.curl[:, 0] = .45
    return m

# ---- what each type does with its arms. Sources: a straight blow of the rear hand turns the whole man, one of the leading hand hardly at all
CROSS, CROSS2, JAB = ('Male2_E3_CrossLeft', True, 15, 24, 60), ('Male2_E4_CrossRight', False, 15, 21, 52), ('Male2_E1_JabLeft', True, 30, 35, 60); BODY, BODYJAB, BODYJAB2 = ('Male2_E13_BodyCrossLeft', True, 3, 11, 44), ('Male2_E16_BodyJabLeft', True, 17, 22, 50), ('Male2_E15_BodyJabRight', False, 18, 24, 46)
HOOK, BODYHOOK, UPPER, SHOVE = ('Male2_E5_HookLeft', True, 18, 29, 66), ('Male2_E9_BodyHookLeft', True, 29, 36, 62), ('Male2_E7_UppercutLeft', True, 21, 28, 60), ('Male2_E1_JabLeft', False, 28, 35, 62)
IDLE = dict(murmillo=(('guard', '140_06', 300, 500, .9), ('guard2', '140_06', 560, 840, 1.0), ('guard3', '140_07', 20, 250, .9)), secutor=(('guard', '140_07', 20, 250, 1.0), ('guard2', '140_06', 380, 600, 1.0), ('guard3', '140_06', 620, 860, 1.1)), provocator=(('guard', '140_06', 560, 800, .8), ('guard2', '140_07', 40, 260, .9), ('guard3', '140_06', 300, 480, .9)),
    thraex=(('guard', '140_06', 420, 640, 1.2), ('guard2', '140_07', 20, 240, 1.3), ('guard3', '140_06', 600, 850, 1.3)), hoplomachus=(('guard', '140_07', 50, 260, 1.0), ('guard2', '140_06', 330, 520, 1.1), ('guard3', '140_06', 560, 780, 1.1)), retiarius=(('guard', '140_06', 600, 840, 1.3), ('guard2', '140_06', 320, 520, 1.4), ('guard3', '140_07', 30, 250, 1.4)))
RATE = dict(murmillo=.85, secutor=1.0, provocator=.8, thraex=1.15, hoplomachus=1.0, retiarius=1.2)
PASS = dict(step=1, lunge=.81, sink=.05, amp=.5, coil=9)  # right foot from behind to 27 cm ahead of the left; the game adds what he is still travelling
def blows(k):
    """S  all timings and paths: a reading of the gear. The big shields thrust round or over their rim, the sica hooks, the spear and trident reach."""
    d = dict; big = k in ('murmillo', 'secutor', 'provocator')
    if k == 'retiarius':
        hi, lo = d(tgt=(.10, -.42, .72), point=(.02, .16, 1), reach=.78), d(tgt=(.10, -.52, .66), point=(.0, -.16, 1), reach=.78, aim='low')
        return d(thrust=(CROSS, d(**hi, ready=.20, hit=.42, lunge=.22, coil=10)), low=(BODY, d(**lo, ready=.18, hit=.40, sink=.05, lunge=.20, amp=.64)), thrust2=(CROSS2, d(**{**hi, 'reach': .86}, ready=.24, hit=.52, lunge=.36, sink=.09, coil=14, end=1.36)), low2=(BODYJAB, d(**lo, ready=.14, hit=.32, lunge=.10, coil=5)), feint=(JAB, d(**hi, ready=.12, hit=.30, lunge=.08, coil=4, short=.5, end=.80)))
    if k == 'hoplomachus':
        th, sh = d(tgt=(.05, -.10, 1), point=(.02, .0, 1)), d(shield=(.13, -.05, -.03)); ov = d(stay=.05, tgt=(.04, .10, 1), point=(.03, -.10, 1), wind=(-.08, .20, -.04), waim=(.03, .12, 1), arc=(-.02, .12, 0), arc2=(-.06, -.11, 0), pole=(-1, -.25, -.35), sink=.015, round_=(.10, 0, -.06), shield=(.12, -.17, -.04))
        return d(thrust=(CROSS2, d(**th, **sh, ready=.20, hit=.44, lunge=.26, coil=11)), low=(BODY, d(tgt=(.05, -.30, 1), point=(0, -.20, 1), reach=.96, aim='low', shield=(.13, .03, -.03), ready=.18, hit=.42, sink=.05, lunge=.2, amp=.64)), over=(CROSS, d(**ov, ready=.26, hit=.52)), thrust2=(JAB, d(**th, **sh, ready=.14, hit=.32, lunge=.12, coil=5)), bash=(SHOVE, d(side='l', ready=.20, hit=.41, amp=.8, lunge=.18, sink=.03, load=(.05, .09), pull=.10)), feint=(JAB, d(**th, **sh, ready=.12, hit=.30, lunge=.08, coil=4, short=.5, end=.80)))
    if k == 'thraex':
        cut = d(aim='side', tgt=(.22, .10, .95), point=(.62, -.10, .78), wind=(-.10, .34, -.10), waim=(-.45, .85, .2), arc=(-.16, .10, 0), pole=(-1, -.05, -.4), reach=.93, amp=.72); on = d(w=(.17, -.23, -.10), aim=(.72, -.46, .50), way=(.06, -.24, .30), waya=(.42, .02, .9), turn=25, over=.15, rest=.05, c=(.12, .06, -.03))
        return d(cut=(HOOK, d(**cut, ready=.24, hit=.50, coil=14, through=on)), cut2=(BODYHOOK, d(aim='low', tgt=(.20, -.34, .92), point=(.66, -.22, .72), wind=(-.16, .02, -.08), waim=(-.5, .2, .85), arc=(-.16, -.02, 0), pole=(-1, -.3, -.4), reach=.86, amp=.6, sink=.08, ready=.22, hit=.46, coil=12, shield=(.10, .04, -.02), through=d(w=(.23, -.16, -.14), aim=(.88, -.34, .32), way=(-.02, -.16, .30), waya=(.40, .10, .9), turn=22, over=.15, rest=.05, c=(.10, .14, -.05)))),
            low2=(UPPER, d(aim='low', tgt=(.08, -.22, .98), point=(.20, .28, .94), wind=(-.02, -.20, -.08), waim=(.05, .0, 1), arc=(0, -.10, 0), reach=.92, amp=.6, sink=.06, ready=.20, hit=.42, shield=(.13, .02, -.03))), thrust=(CROSS, d(tgt=(.06, -.04, 1), point=(.03, -.03, 1), shield=(.14, -.12, -.03), ready=.18, hit=.40, lunge=.2)), thrust2=(CROSS2, d(tgt=(.06, -.04, 1), point=(.03, -.03, 1), arc=(-.02, .02, 0), arc2=(-.14, -.10, .06), waim=(.02, .22, 1), pole=(-1, -.5, -.3), shield=(.05, -.13, -.01), **{**PASS, 'lunge': .89}, reach=1.08, ready=.20, hit=.56)), cut3=(HOOK, d(**{**cut, **PASS, 'lunge': .89, 'shield': (.11, -.06, .03)}, ready=.24, hit=.62, through={**on, 'w': (.14, -.24, -.08), 'aim': (.70, -.45, .52), 'way': (-.05, -.18, .34), 'waya': (-.02, .20, 1), 'turn': 31, 'c': (.14, .05, -.03)})), low=(BODY, d(tgt=(.05, -.30, 1), point=(0, -.20, 1), reach=.96, aim='low', sink=.05, amp=.64, shield=(.13, .03, -.03), ready=.18, hit=.40)),
            over=(CROSS, d(tgt=(.04, .22, 1), point=(.12, -.52, .9), wind=(-.05, .36, .02), waim=(-.18, .88, .42), arc=(-.02, .12, 0), arc2=(-.06, .02, 0), pole=(-1, .05, -.35), sink=.015, round_=(.10, 0, -.06), shield=(.12, -.17, -.04), ready=.26, hit=.52, through=d(w=(.12, -.34, -.14), aim=(.34, -.62, .70), way=(.02, -.24, .28), waya=(.20, .0, 1), turn=20, over=.15, rest=.04, c=(.08, .08, .03)))), bash=(SHOVE, d(side='l', ready=.18, hit=.38, amp=.8, lunge=.20, sink=.03, load=(.05, .09), pull=.10)), feint=(HOOK, d(**cut, ready=.18, hit=.36, short=.42, lunge=.08, coil=8, end=.92)))
    th, lo = d(tgt=(.06, -.04, 1), point=(.03, -.03, 1), shield=(.14, -.06, -.03)), d(tgt=(.05, -.30, 1), point=(0, -.20, 1), reach=.96, aim='low', shield=(.13, .03, -.03)); ov = d(tgt=(.04, .22, 1), point=(.03, -.40, 1), wind=(-.05, .35, .02), waim=(-.10, .78, .62), arc=(-.02, .12, 0), arc2=(-.06, .02, 0), pole=(-1, .05, -.35), sink=.015, round_=(.10, 0, -.06), shield=(.12, -.21, -.04), through=d(w=(.06, -.20, -.12), aim=(.08, -.42, .9), way=(-.01, -.10, .26), waya=(.06, .0, 1), turn=5, c=(.05, .03, .02))); push = d(side='l', amp=.8, lunge=.20, sink=.04, load=(.06, .11), pull=.12, coil=12); step = PASS
    if k == 'secutor': return d(thrust=(JAB, d(**{**th, 'shield': (.11, -.03, -.01)}, ready=.16, hit=.35, lunge=.20, coil=6)), low=(BODYJAB, d(**lo, ready=.16, hit=.36, sink=.05, coil=6)), over=(CROSS, d(**ov, ready=.24, hit=.50)), bash=(SHOVE, d(**{**push, 'lunge': .26}, ready=.20, hit=.43)), thrust2=(JAB, d(**{**th, 'shield': (.09, -.10, .02)}, **step, ready=.20, hit=.56)), low2=(BODY, d(**lo, ready=.20, hit=.44, sink=.07, amp=.64)), feint=(JAB, d(**th, ready=.12, hit=.28, lunge=.08, coil=4, short=.45, end=.78)))
    if k == 'provocator': return d(thrust=(CROSS2, d(**th, ready=.20, hit=.43, coil=10)), low=(BODYJAB2, d(**lo, ready=.20, hit=.44, sink=.04, amp=.64)), over=(CROSS, d(**ov, ready=.26, hit=.52)), bash=(SHOVE, d(**push, ready=.22, hit=.45)), thrust2=(JAB, d(**{**th, 'shield': (.09, -.10, .02)}, **step, ready=.22, hit=.60)), feint=(JAB, d(**th, ready=.12, hit=.30, lunge=.08, coil=4, short=.5, end=.80)))
    return d(thrust=(CROSS, d(**th, ready=.22, hit=.46, coil=12, lunge=.16)), low=(BODY, d(**lo, ready=.20, hit=.44, sink=.05, amp=.64)), over=(CROSS, d(**ov, ready=.28, hit=.54)), bash=(SHOVE, d(**{**push, 'sink': .05}, ready=.24, hit=.48)), thrust2=(CROSS, d(**{**th, 'shield': (.09, -.10, .02)}, **step, ready=.24, hit=.62)), low2=(BODYJAB, d(**lo, ready=.16, hit=.36, coil=6)), feint=(CROSS, d(**th, ready=.14, hit=.32, lunge=.08, coil=5, short=.45, end=.84)))

def defends(k):
    C = []; add = C.append; fork = k == 'retiarius'
    if fork: add(defend(k, 'parry', 'Male2_E16_BlockRightMiddle', True, 14, 27, 60, most=.06))
    else:
        add(defend(k, 'high', 'Male2_E13_BlockRightHigh', True, 12, 24, 66, c=(-.01, .13, .16), n=(0, .0, 0), after=(0, -.21, -.01), sink=.05, most=.06)); add(defend(k, 'drop', 'Male2_E14_BlockRightLow', True, 24, 34, 68, c=(0, -.10, .05), n=(0, -.10, 0), sink=.09, amp=.55, most=.06)); add(defend(k, 'side', 'Male2_E16_BlockRightMiddle', True, 14, 27, 60, c=(.08, .09, .02), n=(.36, .06, 0), most=.06)); add(defend(k, 'brace', 'Male2_E17_BlockMiddleHigh', True, 8, 19, 60, meet=.22, end=1.05, c=(0, .03, -.02), n=(0, .05, 0), sink=.05, back_=-.03, amp=.5, most=.06))
    add(defend(k, 'duck', 'Male2_E22_DuckRight', True, 10, 24, 46, meet=.36, end=1.1, amp=.9, sink=.02, legs=.3, c=(0, -.02, .02)))
    add(defend(k, 'hit1', 'Male2_E19_DodgeLeft', True, 18, 30, 58, meet=.2, end=.95, amp=1.0, sink=.02, back_=.07, c=(.05, -.05, -.06), n=(.15, .12, 0))); add(defend(k, 'hit2', 'Male2_E20_DodgeRight', True, 16, 30, 62, meet=.2, end=1.0, amp=1.0, sink=.05, back_=.05, c=(-.03, -.08, -.04), n=(-.15, -.08, 0)))
    return C

def build():
    C = []; add = C.append
    for k in TYPES:
        fork, spear, sica = k == 'retiarius', k == 'hoplomachus', k == 'thraex'
        # waiting: each type out of other stretches of the recordings, slower or livelier
        for n, src, x, y, amp in IDLE[k]: add(idle(k, n, src, x, y, amp=amp, rate=RATE[k]))
        if k in ('thraex', 'hoplomachus', 'retiarius'): add(idle(k, 'bounce', 'Male2_E8_Bounce', 80, 170, amp=dict(thraex=.7, hoplomachus=.5, retiarius=.9)[k]))
        add(shift(k, 'advance', 'Male2_E3_Advance', True, 38, 66)); add(shift(k, 'retreat', 'Male2_E5_Retreat', True, 64, 93)); add(shift(k, 'right', 'Male2_E9_SideStepLeft', True, 19, 50)); add(shift(k, 'left', 'Male2_E10_SideStepRight', True, 13, 46)); add(shift(k, 'dash', 'Male2_E4_QuickAdvance', True, 47, 60)); add(shift(k, 'flee', 'Male2_E6_QuickRetreat', True, 97, 110))
        for n in GO: add(go(k, n))
        for n, q in blows(k).items(): add(strike(k, n, *q[0], **q[1]))
        C += defends(k)
        # reeling back: quick steps of the recorded retreat with the hurt of a man who bends in the middle
        s = source('Male2_E6_QuickRetreat', True); q = s.cut(66, 138); d = q.P[-1] - q.P[0]; q = q.copy(); q.P -= d * (np.arange(len(q)) / (len(q) - 1))[:, None] * [1, 0, 1]; m = fighter(k, q, None, amp=1.25); b = bump(m.t, 0, .25, 1.1, 2.2)
        for i, w_ in ((1, .3), (2, .7), (3, 1), (4, .8), (5, .6)): m.R[:, i] = ypr(8 * b * w_, -16 * bump(m.t, 0, .12, .25, .7) * w_ + 14 * b * w_, 9 * b * w_) @ m.R[:, i]
        r = s.cut(66, 138).J[:, B('ball_l', 'ball_r')]
        for i in range(2): v = np.linalg.norm(np.gradient(r[:, i], axis=0)[:, [0, 2]], axis=1) * FPS; m.on[:, i] = runs(runs(v < .45, True, 2), False, 2)
        m.ball[..., 1] = np.maximum(m.ball[..., 1], SK.rest['ball_l'][1]); m.legs(); dress(m, c=np.array([.08, -.12, -.02]) * b[:, None], n=np.array([.3, .15, 0]) * b[:, None], own=.4); add(m.done(f'{k}/stagger', step=0, travel=round(float(d[2]), 2)))
        # the lowered guard, the threat at the beaten man, victory, walking in armour
        g = GUARD[k]; big = k in ('murmillo', 'secutor', 'provocator'); arm = dict(far=None, hl=(.16, -.93, .12), pl=(-1, 0, .1), fl=(0, -1, .15)) if fork else dict(c=(.21, -.38 if big else -.30, .29), n=(.72, .02, .70), el=(.7, -.6, -.5)); down = dict(wr=(-.22, -.86, .16), aim=(-.1, -.72, .7), slant=SHAFT[k]) if not (fork or spear) else dict(wr=(-.30, -.62, .30), aim=(-.02, 1, .10), slant=14, er=(-.6, -.6, -.7)); base = lambda n, f=(.13, .10, 6, -.13, -.10, -24), **o: person(f'{k}/{n}', '77_02', 10, 205, 25, still=True, feet=f, gaze=((0, 1.5, 5), .6, 4), **o)
        def lean(m, r):
            for i, w_ in ((0, .2), (1, .5), (2, .8), (3, 1)): m.R[:, i] = ypr(r[0] * w_, r[1] * w_, r[2] * w_) @ m.R[:, i]
            m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.legs(); return m
        add(hold(lean(base('lower'), (-10, 7, 0)), **down, **arm)); add(hold(lean(base('raise'), (-6, -5, 0)), wr=(-.20, .88, .22), aim=(-.05, 1, .06), er=(-1, -.2, .1), slant=30, **arm)); add(hold(lean(base('threat', (.13, .24, 0, -.15, -.22, -40)), (-20, 9, 0)), wr=(-.06, -.34, .78) if not fork else (-.24, -.60, .16), aim=(.06, -.32, 1), slant=SHAFT[k], **(arm if not fork else dict(far=.62))))
        w_ = walk(f'{k}/carry', 'Male2_B3_Walk', 53, 85); add(hold(lean(w_, (0, 4, 0)), **down, **arm, swing=.35 if not fork else .2)); w_ = walk(f'{k}/procession', '20_07', 9, 55, 3); add(hold(w_, **down, **arm, swing=.25))
        tired = idle(k, 'tired', '140_06', 300, 500, amp=1.3)
        for i, w_ in ((0, .3), (1, .55), (2, .85), (3, 1)): tired.R[:, i] = ypr(0, 13 * w_ + 2.2 * w_ * np.sin(tired.t * 2 * np.pi * round(tired.F / FPS / 1.6) / (tired.F / FPS)), 0) @ tired.R[:, i]
        tired.gaze(k=.6, down=12); tired.legs(); dress(tired, c=tile((.06, -.10, -.03), tired.F), n=tile((.1, .1, 0), tired.F)); add(tired)
    # -- shared by all: kneeling, the raised finger, falling
    free = dict(hl=(.10, -.80, .35), pl=(-1, -.2, 0), fl=(0, -.8, .4))
    def hang(m, k, sides='lr'):  # the recorded man swings his arms back to spring up again; a beaten one lets them hang, the left on the raised knee
        o = m.R.copy(); hold(m, wr=(-.12, -.90, .16), er=(-.7, 0, -.8), breast=.1); hold(m, hl=(.08, -.62, .52), el=(.8, -.4, -.5), breast=.1)
        for q in 'lr':
            for b in ('clavicle', 'upperarm', 'lowerarm', 'hand'): i = ID[f'{b}_{q}']; m.R[:, i] = slerp(o[:, i], m.R[:, i], np.asarray(k, float) if np.ndim(k) else np.full(m.F, float(k)))
        m.curl[:] = .4; return m
    def grounded(m): low = m.J[:, B('calf_l', 'calf_r'), 1].min(1); m.P[:, 1] += gaussian_filter1d(np.maximum(0, .062 - low), 2, mode=m.mode); m.legs(); return m  # the knee lies on the sand, not in it
    m = grounded(person('all/kneelDown', 'Male2_A7_Crouch', 36, 96, mirror=True)); add(hang(m, ease(m.t / .7))); add(hang(grounded(person('all/kneel', 'Male2_A7_Crouch', 88, 122, 9, mirror=True, rate=.42)), 1))
    m = grounded(person('all/appeal', 'Male2_A7_Crouch', 88, 122, 9, mirror=True, rate=.42))
    for i, w_ in ((1, .3), (2, .7), (3, 1)): m.R[:, i] = ypr(4 * w_, -16 * w_, -4 * w_) @ m.R[:, i]
    m.gaze((-1.2, 2.6, 5), .8, 0); hold(m, hl=(.22, .66, .52), el=(1, -.5, -.1), pl=(-.3, 0, 1), fl=(-.05, 1.6, .15), breast=.6); hold(m, wr=(-.12, -.90, .16), er=(-.7, 0, -.8), breast=.1); m.curl[:, 0] = .75; m.finger = 1; add(m)
    m = person('all/fall', '139_18', 6, 124); q = Take(m.P[::-1].copy(), m.R[::-1].copy(), SK).at(np.arange(0, 117, 1.75)); m = Move(q.turn(-yaw_of(q.R[:1, 0])[0])); o = m.ball[0].mean(0); m.P -= o * [1, 0, 1]; m.ball -= o * [1, 0, 1]; m.plant(); m.legs(); add(m.done('all/fall', aim=None))
    add(person('all/lie', '139_18', 0, 6).done('all/lie')); C[-1].name = 'all/lie'
    # -- people without arms: standing, looking, walking
    A = 'people/'; add(person(A + 'stand', '77_02', 10, 205, 25, still=True)); add(person(A + 'stand2', '113_21', 60, 310, 25, still=True)); add(person(A + 'folded', '111_28', 292, 396, 12, still=True, rate=.6))
    add(walk(A + 'walk', 'Male2_B3_Walk', 53, 85)); add(walk(A + 'walk2', 'Male1_B3_Walk', 14, 53)); add(walk(A + 'back', 'Male2_B5_WalkBackwards', 58, 94)); add(walk(A + 'hurtwalk', '105_26', 114, 152))
    m = person(A + 'hurt', '105_26', 10, 85, 12, still=True); add(m); m = person(A + 'tired', '113_21', 60, 310, 25, still=True)
    for i, w_ in ((0, .25), (1, .5), (2, .8), (3, 1)): m.R[:, i] = ypr(0, 17 * w_ + 2.4 * w_ * np.sin(m.t * 2 * np.pi * 5 / (m.F / FPS)), 0) @ m.R[:, i]
    m.legs(); add(m)
    side = lambda n, src, a, b, mir=False: walk(A + n, src, a, b, 4, mir)
    add(person(A + 'stepleft', 'Male1_B22_SideStepLeft', 44, 98).done(A + 'stepleft')); add(person(A + 'stepright', 'Male1_B22_SideStepLeft', 44, 98, mirror=True).done(A + 'stepright'))
    # -- referee: the staff in his right hand
    R_ = 'referee/'; st = dict(slant=14, er=(-.8, -.5, -.6)); stand = lambda n, src='77_02', a=10, b=205, f=(.14, .09, 8, -.15, -.08, -26), ga=((0, 1.35, 4), .6, 6): person(R_ + n, src, a, b, 25, still=True, feet=f, gaze=ga)
    def ready(m, bow, sink, turn=0.):  # S  a referee at work: on both feet, knees soft, bent forward from the hips
        for i, w_ in ((0, .45), (1, .6), (2, .85), (3, 1)): m.R[:, i] = ypr(turn * w_, bow * w_, 0) @ m.R[:, i]
        m.R[:, 4] = slerp(m.R[:, 3], m.R[:, 5], .5); m.P[:, 1] -= sink; m.P[:, 2] -= bow * .0022; m.legs(); return m
    f2 = (.17, .15, 10, -.19, -.13, -34)
    add(hold(ready(stand('watch', f=f2), 9, .045), wr=(-.12, -.66, .50), aim=(.34, -.30, .9), **st, hl=(.18, -.72, .46), pl=(-1, .1, -.2), fl=(-.1, -.5, 1), el=(.7, -.5, -.6), swing=.5)); add(hold(ready(stand('watch2', '113_21', 60, 310, f=f2), 12, .06, -6), wr=(.10, -.58, .55), aim=(.94, .10, .30), **st, far=.46))  # and with the staff across, in both hands
    add(hold(ready(stand('lean', f=(.20, .24, 8, -.19, -.22, -40)), 24, .12, -10), wr=(-.10, -.40, .74), aim=(.30, -.12, 1), **st, hl=(.36, -.42, .62), pl=(-.2, -1, .3), fl=(.2, .3, 1), el=(.9, -.5, -.1)))  # low, looking in between the two, the free hand out: ready to part them
    m = stand('bar', f=(.18, .20, 6, -.18, -.18, -32)); [m.R.__setitem__((slice(None), i), ypr(-8 * w_, 8 * w_, 0) @ m.R[:, i]) for i, w_ in ((0, .3), (1, .5), (2, .8), (3, 1))]; m.P[:, 1] -= .05; m.legs(); add(hold(m, wr=(-.10, -.12, .86), aim=(.92, .08, .5), slant=14, er=(-.9, -.5, -.3), hl=(.34, -.02, .66), pl=(0, 0, 1), fl=(0, 1, .2), el=(.9, -.6, 0)))
    add(hold(stand('show'), wr=(-.18, -.70, .40), aim=(.0, -.5, 1), **st, hl=(.52, .06, .76), pl=(0, 1, .1), fl=(.3, .1, 1), el=(.8, -.8, 0))); add(hold(stand('point'), wr=(-.10, .06, .93), aim=(.0, .02, 1), slant=40, er=(-.7, -.7, 0))); add(hold(stand('signal'), wr=(-.18, .86, .30), aim=(.05, 1, .15), slant=24, er=(-1, -.2, .1)))
    add(hold(walk(R_ + 'walk', 'Male2_B3_Walk', 53, 85), wr=(-.20, -.76, .34), aim=(.0, -.5, 1), **st, swing=.4)); add(hold(walk(R_ + 'back', 'Male2_B5_WalkBackwards', 58, 94), wr=(-.20, -.70, .40), aim=(.0, -.4, 1), **st, swing=.3))
    s = source('Male2_E3_Advance', True)  # steps in between the two with the staff across
    m = person(R_ + 'part', 'Male2_B24_WalkToCrouch', 0, 40); m = walk(R_ + 'part', 'Male2_B3_Walk', 53, 85); add(hold(m, wr=(-.12, -.14, .84), aim=(.90, .10, .5), slant=14, er=(-.9, -.5, -.3), hl=(.30, -.05, .66), pl=(0, 0, 1), fl=(0, 1, .2), el=(.9, -.6, 0)))
    # -- attendants: rake, load, palm
    T_ = 'staff/'; sh = lambda q: dict(slant=14, er=(-.9, -.4, -.8), far=q)
    def rake(n, a, b, w0, w1, a0, a1):
        m = person(T_ + n, '80_34', a, b, feet=(.11, .13, 6, -.13, -.11, -28), still=True, rate=.55); m.P[:, 1] -= .06; m.gaze((0, .1, 2), .7, 0); m.legs(); e = ease(m.t / m.t[-1]); sr = m.J[:, ID['upperarm_r']]; L = sum(SK.arm); m.weapon(sr + lerp(np.array(w0), np.array(w1), e) * L, lerp(np.array(a0), np.array(a1), e), None, (-.9, -.4, -.8), 14); m.second(.52); return m
    add(rake('rake0', 310, 320, (-.10, -.62, -.10), (.02, -.62, .36), (.10, -.5, 1), (.08, -.62, 1))); add(rake('rake1', 320, 334, (.02, -.62, .36), (-.12, -.60, -.14), (.08, -.62, 1), (.10, -.46, 1)))
    free_ = lambda n, **o: person(T_ + n, '77_02', 10, 205, 25, still=True, **o); wk = lambda n: walk(T_ + n, 'Male2_B3_Walk', 53, 85)
    for n, f in (('rakewalk', wk), ('rakestand', free_)): m = f(n); m.P[:, 1] -= .035 if n == 'rakewalk' else .02; m.legs(); hold(m, wr=(-.10, -.62, .30), aim=(.42, .8, .4), slant=14, er=(-.8, -.3, -.8)); m.second(.42); add(m)
    for n, f in (('loadwalk', wk), ('load', free_)): add(hold(f(n), wr=(-.16, -.88, .16), aim=(0, -.7, .7), slant=30, hl=(.22, -.90, .14), pl=(-1, 0, 0), fl=(0, -1, .1), swing=.3))
    for n, f in (('palmwalk', wk), ('palm', free_)): add(hold(f(n), wr=(-.12, -.54, .46), aim=(.1, 1, .25), slant=20, er=(-.7, -.7, -.3), swing=.2))
    add(hold(free_('give', gaze=((0, 1.5, 1.2), .7, 2)), wr=(-.02, -.26, .84), aim=(.2, 1, .25), slant=20, er=(-.7, -.8, -.1)))
    for n, f in (('holdwalk', wk), ('hold', free_)): add(hold(f(n), wr=(-.60, -.04, .30), er=(-.3, -1, .1), pr=(0, -1, 0), fr=(-.6, .1, .6), hl=(.10, -.52, .58), pl=(-1, 0, 0), fl=(-.2, .2, 1), el=(.6, -.8, -.2)))
    add(person(T_ + 'stoopDown', 'Male1_A5_PickUpBox', 24, 58)); add(person(T_ + 'stoop', 'Male1_A5_PickUpBox', 52, 64)); C[-1].loop = False
    # -- musicians
    M = 'music/'; m = hold(free_('x', gaze=((0, .9, .7), .7, 0)), wr=(.10, -.50, .66), er=(-1, -.2, -.4), pr=(0, -1, 0), fr=(0, -.1, 1), hl=(-.10, -.50, .66), el=(1, -.2, -.4), pl=(0, -1, 0), fl=(0, -.1, 1)); add(m.done(M + 'organ', True))
    blow = lambda w, a, q: hold(free_('x', gaze=((0, 1.7, 6), .8, 0)), wr=w, aim=a, slant=20, er=(-1, -.6, 0), far=q); m = blow((.16, .06, .50), (.0, .16, 1), .30); add(m.done(M + 'tuba', True)); m = hold(free_('x'), wr=(-.12, -.62, .36), aim=(.05, 1, .20), slant=20, er=(-.8, -.4, -.7)); add(m.done(M + 'tubaRest', True))
    m = hold(free_('x', gaze=((0, 1.7, 6), .8, 0)), wr=(.12, .06, .44), er=(-1, -.5, 0), pr=(.8, 0, .3), fr=(.2, .8, .4), hl=(.30, .20, .42), el=(1, -.4, 0), pl=(-1, 0, 0), fl=(-.1, .9, .3)); add(m.done(M + 'cornu', True)); m = hold(walk(M + 'cornuwalk', 'Male2_B3_Walk', 53, 85), wr=(.12, .04, .44), er=(-1, -.5, 0), pr=(.8, 0, .3), fr=(.2, .8, .4), hl=(.30, .18, .42), el=(1, -.4, 0), pl=(-1, 0, 0), fl=(-.1, .9, .3)); add(m)
    sys.modules['moves'] = sys.modules[__name__]; import moves_react; C += [m for k in TYPES for m in moves_react.extra(k)] + moves_react.shared()  # hit, falling, getting up, the end
    return C

# ---- writing. One picture: 21 turns against the parent, 48 bits each (three smallest parts), hip place, two feet, fingers, contact
STORE = [b for b in BONES if not b.startswith('ball')]
def pack_quat(q):
    q = q / np.linalg.norm(q, axis=-1, keepdims=True); i = np.argmax(np.abs(q), -1); s = np.sign(np.take_along_axis(q, i[..., None], -1)); s[s == 0] = 1; q = q * s; o = np.stack([np.concatenate([q[..., :k], q[..., k + 1:]], -1) for k in range(4)], -2); v = np.take_along_axis(o, i[..., None, None].repeat(3, -1), -2)[..., 0, :]
    v = np.round(v * np.sqrt(2) * 16383).astype(np.int32) + 16384; return np.stack([v[..., 0] | (i & 1) << 15, v[..., 1] | (i >> 1) << 15, v[..., 2]], -1).astype(np.uint16)
def rows(m):
    R = m.R; L = R.copy()
    for i in range(1, N): L[:, i] = T(R[:, PARENT[i]]) @ R[:, i]
    q = [pack_quat(quat(L[:, ID[b]])) for b in STORE]; F = m.F; I = np.tile(np.eye(3), (F, 1, 1)); q.append(pack_quat(quat(T(R[:, ID['hand_r']]) @ m.W if m.W is not None else I))); q.append(pack_quat(quat(T(R[:, ID['hand_l']]) @ m.S if m.S is not None else I)))
    mm = lambda v: np.clip(np.round(np.asarray(v) * 10000 / U), -32768, 32767).astype(np.int16).view(np.uint16); an = lambda v: np.clip(np.round(np.asarray(v) * 9000), -32768, 32767).astype(np.int16).view(np.uint16); hip = m.P.copy()
    f = []
    for i in range(2): b = m.ball[:, i].copy(); b[:, 1] -= SK.rest['ball_l'][1]; f += [mm(b), an(np.stack([np.angle(np.exp(1j * m.yaw[:, i])), m.pitch[:, i]], -1))]
    bits = (m.on[:, 0] * 1 + m.on[:, 1] * 2 + (np.clip(np.round(m.curl[:, 0] * 31), 0, 31).astype(int) << 2) + (np.clip(np.round(m.curl[:, 1] * 31), 0, 31).astype(int) << 7)).astype(np.uint16)[:, None]; sh = mm(m.shaft if m.shaft is not None else np.zeros(F))[:, None]
    return np.concatenate(q + [mm(hip)] + f + [bits, sh], -1)
def write(C, out=OUT):
    os.makedirs(out, exist_ok=True); at = 0; parts, js = [], {}
    for m in C:
        r = rows(m); steps = []
        for i in range(2):
            on = m.on[:, i]
            for a, b in spans(~on if not (m.loop and not on[0] and not on[-1]) else np.roll(~on, -int(np.argmax(on)))):
                o = int(np.argmax(on)) if m.loop and not on[0] and not on[-1] else 0; steps.append([i, round(((a + o) % m.F) / FPS, 3), round((b - a) / FPS, 3)])
        d = dict(at=at, n=m.F, loop=m.loop, steps=sorted(steps, key=lambda q: q[1]), **{k: v for k, v in m.meta.items() if v is not None}); d.update({k: 1 for k, v in (('weapon', m.W), ('shield', m.S), ('both', m.shaft)) if v is not None}); d.update(finger=1) if m.finger else None; js[m.name] = d; parts.append(r); at += m.F
    a = np.concatenate(parts).astype('<u2'); a.tofile(f'{out}/moves.bin'); head = dict(fps=FPS, frame=a.shape[1], bones=STORE, unit=U, leg=SK.leg, credit='Movement: ACCAD Open Motion Project, The Ohio State University (CC BY 3.0), and the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, NSF EIA-0196217); cut, retargeted and changed.', skeleton={k: [round(float(x), 4) for x in v] for k, v in SK.rest.items()}, clips=js)
    json.dump(head, open(f'{out}/moves.json', 'w'), separators=(',', ':')); print(len(C), 'clips', at, 'pictures', round(at / FPS), 's', os.path.getsize(f'{out}/moves.bin') // 1024, 'KB +', os.path.getsize(f'{out}/moves.json') // 1024, 'KB')
if __name__ == '__main__': write(build())
