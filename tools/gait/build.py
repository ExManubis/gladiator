"""Real walking for everybody in the arena: recordings of one man (100STYLE, CC BY 4.0, see CREDITS.md) laid on the common skeleton
of tools/hero/mocap.py and written as one table of pictures for src/gait/. Nothing here is drawn by hand: the legs are the recorded ones.

    python tools/gait/build.py [folder with <Style>/<Style>_<Take>.bvh]      writes assets/hero/gait.bin and gait.json

Each picture (30 a second) holds the turns of 20 bones against their parents, the hips, both feet, and how the man travels.
  root    the hips with the sway of each step smoothed away; everything is measured from it, z ahead, x to his left
  print   where a foot stands or will stand: the place of its ball when the sole lies flat. Toes up, it turns about the heel; heel up, about the ball.
          So a standing foot has one unmoving print from the touch of the heel until the toes leave, whatever the ankle does.
"""
import json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, minimum_filter1d, binary_closing, binary_opening
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, f'{ROOT}/tools/hero')
import mocap as mc
from mocap import FPS, ID, PARENT, T, Skeleton, app, axis, calibrate, mat, mean_rot, quat, read_bvh, smooth_rot, unit, yaw_of

SOURCE = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/tools/hero/recordings/100style'
CORE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r']
NAMES = dict(pelvis='Hips', spine_01='Chest', spine_02='Chest2', spine_03='Chest4', neck_01='Neck', head='Head')
for s, S in (('l', 'Left'), ('r', 'Right')):
    for b, n in dict(clavicle='Collar', upperarm='Shoulder', lowerarm='Elbow', hand='Wrist', thigh='Hip', calf='Knee', foot='Ankle', ball='Toe').items(): NAMES[f'{b}_{s}'] = S + n
HEEL = 0.045  # the back edge of the sole lies this far behind the ankle

# set: who uses it. walk: upright, for everyone who is not in his guard; guard: crouched behind a shield; lame: a hurt left leg.
# trunk, arms: how much of that style's own carriage and swing stays; the rest is the plain walk's. Each take is cut to its valid part (Frame_Cuts.csv).
TAKES = [
    ('walk', 'Neutral', 'FW', 1, 1), ('walk', 'Neutral', 'TR1', 1, 1), ('walk', 'Neutral', 'BW', 1, 1), ('walk', 'Neutral', 'SW', 1, 1), ('walk', 'Neutral', 'ID', 1, 1),
    ('walk', 'Proud', 'FW', .5, .9), ('walk', 'Proud', 'TR1', .5, .9), ('walk', 'Angry', 'FW', .6, .62), ('walk', 'Angry', 'TR1', .6, .62),
    ('guard', 'ShieldedLeft', 'FW', 1, 1), ('guard', 'ShieldedLeft', 'BW', 1, 1), ('guard', 'ShieldedLeft', 'SW', 1, 1), ('guard', 'ShieldedLeft', 'TR1', 1, 1), ('guard', 'ShieldedLeft', 'ID', 1, 1),
    ('lame', 'LimpLeft', 'FW', 1, 1), ('lame', 'LimpLeft', 'BW', 1, 1), ('lame', 'LimpLeft', 'SW', 1, 1), ('lame', 'LimpLeft', 'TR1', 1, 1), ('lame', 'LimpLeft', 'ID', 1, 1),
]

ONLY = dict(FW=45, BW=25, SW=40, TR1=45, ID=5)  # seconds of each limping take: he is seldom seen, and the page has to load it

def cuts():
    rows = [l.strip().split(',') for l in open(f'{SOURCE}/Frame_Cuts.csv')]; head = rows[0]
    return {(r[0], h[:-6]): (int(r[i]), int(r[i + 1])) for r in rows[1:] for i, h in enumerate(head) if h.endswith('_START') and r[i] != 'N/A'}
def read(style, take):
    return read_bvh(f'{SOURCE}/{style}/{style}_{take}.bvh')

def lay(b, c, sk, span):
    """the recording on the common skeleton at 30 pictures a second: hips (F, 3), turns (F, 22, 3, 3), places of the source's ankles above the ground, all in its metres"""
    j = c['j']; a, z = span; w = 12; lo, hi = max(0, a - w), min(len(b['pos']), z + w); pos, rot = b['pos'][lo:hi], b['rot'][lo:hi]
    R = np.stack([rot[:, j[k]] @ c['K'][k] for k in mc.BONES], 1); R = smooth_rot(R, .8); pos = gaussian_filter1d(pos, .8, axis=0, mode='nearest')
    k = sk.leg / c['leg']; at = lambda n: (pos[:, j[n]] - [0, c['ground'], 0]) * k
    # the same length of leg between hip and ankle: the hips stand over the ankles as high as his did
    lift = sk.ankle - c['ankle'] * k; hips = (at('thigh_l') + at('thigh_r')) / 2; hips[:, 1] += lift; mid = (sk.off[ID['thigh_l']] + sk.off[ID['thigh_r']]) / 2; P = hips - app(R[:, 0], mid)
    A = [at(f'foot_{s}') + [0, lift, 0] for s in 'lr']; i = np.arange(a - lo, z - lo, 2); return P[i], R[i], [q[i] for q in A]

def foot(sk, A, F, s):
    """print x, z, height, heading, pitch of a foot, out of its ankle and its turn"""
    toe = sk.off[ID[f'ball_{s}']] @ np.eye(3); d = app(F, mc.Z); yaw = np.unwrap(np.arctan2(d[:, 0], d[:, 2])); pitch = -np.arcsin(np.clip(d[:, 1], -1, 1)); flat = sk.rest['ball_l'][1]
    n, y = ankle_from(np.zeros(len(A)), np.zeros(len(A)), pitch, toe, flat); c, q = np.cos(yaw), np.sin(yaw)  # ankle against its print, in the frame of the foot
    return np.stack([A[:, 0] - (n[:, 0] * c + n[:, 1] * q), A[:, 2] - (-n[:, 0] * q + n[:, 1] * c), A[:, 1] - y, yaw, pitch], 1)
def ankle_from(x, z, p, toe, flat):
    """where the ankle is when the sole turns by p about the heel (p < 0) or the ball (p > 0). The same as footAt() in src/gait/feet.js"""
    c, s = np.cos(p), np.sin(p); h = flat - toe[1]; up = p > 0  # h: height of the ankle over the sole
    # about the ball, that lies flat above the sole
    bz, by = -toe[2] * c - toe[1] * -s * -1, flat + (-toe[1]) * c + toe[2] * s
    bz = -(toe[1] * s + toe[2] * c); by = flat - (toe[1] * c - toe[2] * s)
    # about the heel on the ground
    hz, hy = -toe[2] - HEEL + (h * s + HEEL * c), h * c - HEEL * s
    return np.stack([x - toe[0], np.where(up, bz, hz) + z], 1), np.where(up, by, hy)

def runs(m):
    d = np.diff(np.r_[0, m.astype(int), 0]); return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))
def plant(f):
    """when the foot stands, and its print made still while it does"""
    v = np.hypot(np.gradient(gaussian_filter1d(f[:, 0], .7)), np.gradient(gaussian_filter1d(f[:, 1], .7))) * FPS; on = (v < .42) & (f[:, 2] < .035); on = binary_opening(binary_closing(np.pad(on, 4, mode='edge'), np.ones(3)), np.ones(4))[4:-4]
    g = f.copy(); keys = []
    for a, z in runs(on):
        m = np.median(f[a:z, [0, 1, 3]], 0); keys.append((a, z, m - f[a, [0, 1, 3]], m - f[z - 1, [0, 1, 3]])); g[a:z, [0, 1, 3]] = m; g[a:z, 2] = 0
    for (a0, z0, _, e), (a1, z1, s, _) in zip(keys, keys[1:]):  # what was moved at both ends goes over into the swing
        n = a1 - z0; u = (np.arange(n) + 1) / (n + 1); u = u * u * (3 - 2 * u); g[z0:a1, [0, 1, 3]] += e * (1 - u)[:, None] + s * u[:, None]
    for a, z in runs(~on): g[a:z, 2] = np.maximum(0, g[a:z, 2])
    return g, on

def runs_here(y, v):
    """pictures in which he jogs instead of walking (in the takes with changes of pace), and the second before: a walker never goes there"""
    bob = maximum_filter1d(y, 21) - minimum_filter1d(y, 21); m = ((bob > .075) & (np.hypot(*v.T) > .8)).astype(int); return np.max([np.r_[m[k:], np.zeros(k, int)] for k in range(0, 40, 3)] + [np.r_[np.zeros(k, int), m[:len(m) - k]] for k in range(0, 14, 3)], 0)

def local(R):
    q = np.zeros((len(R), len(CORE), 4))
    for i, b in enumerate(CORE):
        k = ID[b]; p = PARENT[k]; q[:, i] = quat(R[:, k] if p < 0 else T(R[:, p]) @ R[:, k])
    return q
def power(q, k):
    from scipy.spatial.transform import Rotation as Rot
    return Rot.from_rotvec(Rot.from_quat(q).as_rotvec() * k)
def mean_q(q):
    w = np.linalg.eigh(q.T @ q)[1][:, -1]; return w if w[3] > 0 else -w

SIDE = [i for i in range(len(CORE))]
for i, b in enumerate(CORE):
    if b.endswith('_l'): SIDE[i] = CORE.index(b[:-1] + 'r'); SIDE[SIDE[i]] = i
def mirror(r):
    """rows as his picture in a mirror would walk: left is right"""
    m = r.copy(); q = r[:, :80].reshape(-1, 20, 4)[:, SIDE] * [1, -1, -1, 1]; m[:, :80] = q.reshape(-1, 80); m[:, 80] = -r[:, 80]
    for a, b in ((83, 88), (88, 83)): m[:, a:a + 5] = r[:, b:b + 5] * [-1, 1, 1, -1, 1]
    m[:, 93] = -r[:, 93]; m[:, 95] = -r[:, 95]; on = r[:, 99].astype(int); m[:, 99] = (on >> 1 & 1) | (on & 1) << 1; return m
def even(rows, takes, speeds=(.75, 1.0, 1.3, 1.6), wide=.16, n=60, rounds=12):
    """Straight walking that goes on without end. The man was recorded in a small room, so few of his steps in a row are straight and alike, and a walk put together
    of single ones limps. So all his straight double steps near one speed are laid over each other, with their mirror images, as gait laboratories do; what comes out is his walk, equal on both sides."""
    found = []; u = np.arange(n) / n
    for t in takes:
        if t['set'] != 'walk' or t['name'][-3:] not in ('_FW', 'TR1'): continue
        r = rows[t['at']:t['at'] + t['n']].astype(float); r = r / np.r_[np.full(80, 32767.), np.full(3, 1e4), np.tile([1e4, 1e4, 1e4, 9000, 9000], 2), np.full(3, 5000.), 1000, 1000, 9000, 1]; on = r[:, 99].astype(int)
        for who, z in ((0, r), (1, mirror(r))):
            o = z[:, 99].astype(int); hit = [np.where(((o[1:] >> k) & 1) & ~(o[:-1] >> k) & 1)[0] + 1 for k in (0, 1)]
            for a, b in zip(hit[0], hit[0][1:]):
                m = hit[1][(hit[1] > a) & (hit[1] < b)]; w = z[a:b]
                if len(m) != 1 or not 24 <= b - a <= 50 or (on[a:b] & 4).any() or np.abs(w[:, 95].mean()) > .6 or np.abs(w[:, 93].mean()) > .15 or np.ptp(w[:, 94]) > .5: continue
                at = np.interp(u, [0, .5, 1], [a, m[0], b]); i = np.floor(at).astype(int); k = (at - i)[:, None]; i1 = np.minimum(i + 1, len(z) - 1); c = z[i] * (1 - k) + z[i1] * k; c[:, 99] = 0
                for f in (0, 1): c[:, 98 if f else 97] = (z[i, 99].astype(int) >> f) & 1
                found.append((w[:, 94].mean(), (b - a) / FPS, c))
    v = np.array([q[0] for q in found]); T = np.array([q[1] for q in found]); C = np.stack([q[2] for q in found]); out = []
    for goal in speeds:
        g = np.exp(-.5 * ((v - goal) / wide) ** 2); g[g < .05] = 0; g /= g.sum(); time = float(g @ T); q = np.einsum('i,ijk->jk', g, C)
        h = q.copy(); h[:, 99] = (q[:, 97] > .5) + 2 * (q[:, 98] > .5); h = mirror(np.roll(h, -n // 2, 0)); on2 = np.stack([np.roll(q[:, 98], -n // 2), np.roll(q[:, 97], -n // 2)], 1); on = (q[:, 97:99] + on2) / 2 > .5; q = (q + h) / 2
        # harmonics above the eighth are noise at the joins
        z = np.fft.rfft(q[:, :93], axis=0); z[9:] = 0; q[:, :93] = np.fft.irfft(z, n, 0); step = [q[0, 84] - q[0, 89], q[n // 2, 89] - q[n // 2, 84]]; speed = float(np.mean([-np.polyfit(np.arange(on[:, f].sum()) * time / n, np.roll(q[:, 84 + 5 * f], -int(np.where(on[:, f] & ~np.roll(on[:, f], 1))[0][0]))[:on[:, f].sum()], 1)[0] for f in (0, 1)]))
        F = int(time * FPS * rounds); ph = (np.arange(F) / (time * FPS)) % 1 * n; i = np.floor(ph).astype(int); k = (ph - i)[:, None]; big = q[i] * (1 - k) + q[(i + 1) % n] * k; o = on[i]
        way = np.arange(F) / FPS * speed; big[:, 93:96] = [0, speed, 0]
        for f in (0, 1):
            j = 83 + 5 * f; p = big[:, j:j + 5].copy(); p[:, 1] += way; keys = []
            for a, b in runs(o[:, f]): m = np.median(p[a:b][:, [0, 1, 3]], 0); keys.append((a, b, m - p[a, [0, 1, 3]], m - p[b - 1, [0, 1, 3]])); p[a:b, 0], p[a:b, 1], p[a:b, 3] = m; p[a:b, 2] = 0
            for (_, z0, _, e), (a1, _, s, _) in zip(keys, keys[1:]): d = np.arange(1, a1 - z0 + 1) / (a1 - z0 + 1); d = (d * d * (3 - 2 * d))[:, None]; p[z0:a1][:, [0, 1, 3]] += 0; p[np.ix_(range(z0, a1), [0, 1, 3])] += e * (1 - d) + s * d
            p[:, 2] = np.maximum(0, p[:, 2]); p[:, 1] -= way; big[:, j:j + 5] = p
        w = big[:, :80].reshape(F, 20, 4); w /= np.linalg.norm(w, axis=-1, keepdims=True); big[:, 96:] = np.stack([0 * way, way, 0 * way, o[:, 0] + 2 * o[:, 1]], 1); a, b = int(time * FPS), int(2 * time * FPS)  # the first and last round have loose ends
        big = big[a:-a]; big[:, 97] -= big[0, 97]; big = big * np.r_[np.full(80, 32767.), np.full(3, 1e4), np.tile([1e4, 1e4, 1e4, 9000, 9000], 2), np.full(3, 5000.), 1000, 1000, 9000, 1]; assert np.abs(big).max() < 32768
        knee = np.degrees(2 * np.arccos(np.clip(np.abs(w[:, 15, 3]), 0, 1))); print(f'even {goal}: of {(g > 0).sum()} double steps, speed {speed:.2f}, steps/min {120 / time:.0f}, step {step[0]:.3f} {step[1]:.3f} m, stands {on.mean():.2f}, knee {np.percentile(knee[o[:, 0]], 10):.0f}/{np.median(knee[o[:, 0]]):.0f}, bob {np.ptp(q[:, 81]) * 100:.1f} cm')
        out.append((f'Even_{round(goal * 100)}', np.round(big).astype('<i2')))
    return out

def main():
    from scipy.spatial.transform import Rotation as Rot
    mc.NAMES.clear(); mc.NAMES.update(NAMES); sk = Skeleton(); cut = cuts(); still = read('Neutral', 'ID'); a, z = cut['Neutral', 'ID']
    c = calibrate(still, slice(a + 60, z - 60), (read('Neutral', 'FW'),)); c['ankle'] = float(np.median(still['pos'][a:z, c['j']['foot_l'], 1]) + np.median(still['pos'][a:z, c['j']['foot_r'], 1])) / 2 - c['ground']
    out, takes, means = [], [], {}
    for name, style, take, trunk, arms in TAKES:
        a, z = cut[style, take]; z = min(z, a + 60 * ONLY[take]) if name == 'lame' else z; P, R, A = lay(read(style, take), c, sk, (a, z)); n = len(P); pel = R[:, 0]; side = app(pel, mc.X); yaw = np.unwrap(np.arctan2(-side[:, 2], side[:, 0]))
        sig = .16 * FPS; x, zz = gaussian_filter1d(P[:, 0], sig, mode='nearest'), gaussian_filter1d(P[:, 2], sig, mode='nearest'); yaw = gaussian_filter1d(yaw, sig, mode='nearest')
        if name == 'guard':  # his hips stand askew behind the shield: ahead is where he goes when he goes ahead
            if take == 'FW': vx, vz = np.gradient(x), np.gradient(zz); go = np.hypot(vx, vz) * FPS > .5; means['askew', style] = float(np.arctan2(*[np.mean(f(np.arctan2(vx, vz)[go] - yaw[go])) for f in (np.sin, np.cos)]))
            yaw = yaw + means['askew', style]
        Q = axis(mc.Y, -yaw); R = Q[:, None] @ R; hip = app(Q, P - np.stack([x, 0 * x, zz], 1)); f = []
        for i, s in enumerate('lr'):
            g, on = plant(foot(sk, A[i], np.einsum('nji,njk->nik', Q, R[:, ID[f'foot_{s}']]), s)); f.append((g, on))
        q = local(R)
        if style == 'Neutral' and take == 'FW': plain = [mean_q(q[:, i]) for i in range(len(CORE))]
        if name == 'walk' and (trunk, arms) != (1, 1):
            own = means.setdefault(style, [mean_q(q[:, i]) for i in range(len(CORE))])
            for i in range(1, 14):
                k = trunk if i < 6 else arms; m = Rot.from_quat(plain[i]) * power(quat((Rot.from_quat(plain[i]).inv() * Rot.from_quat(own[i])).as_matrix()[None])[0], .25 if i < 6 else .1); q[:, i] = (m * power(quat((Rot.from_quat(own[i]).inv() * Rot.from_quat(q[:, i])).as_matrix()), k if i > 5 else 1)).as_quat()
        v = np.stack([np.gradient(x), np.gradient(zz)], 1) * FPS; ca, sa = np.cos(yaw), np.sin(yaw); w = np.gradient(yaw) * FPS
        rel = lambda g: np.stack([(g[:, 0] - x) * ca - (g[:, 1] - zz) * sa, (g[:, 0] - x) * sa + (g[:, 1] - zz) * ca, g[:, 2], np.arctan2(np.sin(g[:, 3] - yaw), np.cos(g[:, 3] - yaw)), g[:, 4]], 1)
        F = np.concatenate([rel(f[0][0]), rel(f[1][0])], 1); q /= np.linalg.norm(q, axis=-1, keepdims=True); q *= np.where(q[..., 3:] < 0, -1, 1)
        row = np.concatenate([q.reshape(n, -1) * 32767, hip * 1e4, F * np.tile([1e4, 1e4, 1e4, 9000, 9000], 2), np.stack([v[:, 0] * ca - v[:, 1] * sa, v[:, 0] * sa + v[:, 1] * ca, w], 1) * 5000, np.stack([(x - x[0]) * 1000, (zz - zz[0]) * 1000, np.arctan2(np.sin(yaw), np.cos(yaw)) * 9000, f[0][1] + 2 * f[1][1] + 4 * runs_here(hip[:, 1], v)], 1)], 1)
        assert np.abs(row).max() < 32768, (style, take, np.abs(row).max(0)); at = sum(len(o) for o in out); out.append(np.round(row).astype('<i2')); takes.append(dict(set=name, name=f'{style}_{take}', at=at, n=n))
        knee = np.degrees(2 * np.arccos(np.clip(np.abs(q[:, 15, 3]), 0, 1))); sp = np.hypot(*v.T); on = f[0][1]; print(f'{style}_{take}: {n / FPS:.0f} s, speed {np.median(sp):.2f}, runs {runs_here(hip[:, 1], v).mean():.2f}, left foot stands {on.mean():.2f}, knee while it stands {np.percentile(knee[on], 10):.0f}/{np.median(knee[on]):.0f} deg, hips {np.median(hip[:, 1]) / sk.leg:.3f} of the leg, steps/min {60 * (len(runs(f[0][1])) + len(runs(f[1][1]))) / (n / FPS):.0f}')
    for name, r in even(np.concatenate(out), takes): takes.insert([t['set'] for t in takes].index('guard'), dict(set='walk', name=name, at=0, n=len(r), even=1)); out.insert(len(takes) - 1 - [t['set'] for t in takes[::-1]].index('walk'), r)
    at = 0
    for t in takes: t['at'] = at; at += t['n']
    D = np.concatenate(out); D.tofile(f'{ROOT}/assets/hero/gait.bin'); json.dump(dict(fps=FPS, row=D.shape[1], leg=round(float(sk.leg), 5), heel=HEEL, bones=CORE, takes=takes), open(f'{ROOT}/assets/hero/gait.json', 'w'), separators=(',', ':')); print(D.shape, f'{D.nbytes / 1e6:.1f} MB')
if __name__ == '__main__': main()
