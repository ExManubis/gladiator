"""Eyes at rest. python lids.py body.bin.z ...   men.sh runs it after hands.py; a body that has been through it is left alone.
The scanned man held his eyes wide open, and the blink of the rig goes from there to shut in a straight line, right through the eyeball: half way the lids were torn and the whole iris still showed, so the men stared.
Here lids that hang as they do when a man looks calmly ahead become the shape at rest (LID, the same number as in src/hero_body.js), the edge of the lower lid is tucked in behind the eyeball (the scan had
painted the white of the eye on it), every other point and face of the lids is brought clear of the ball, in each expression, and a hole under the left lid is closed."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv, args = sys.argv[:1], sys.argv[1:]
from hands import read, write, normals
LID, LOW, DOWN = float(os.environ.get('LID', .5)), .1, float(os.environ.get('DOWN', 1.08)) # how far the upper and the lower lid have gone towards shut at rest; the lower one stays there, so the upper one has to come down further
GAP, TUCK = .00035, .0005 # metres: lids lie this far off the ball; the tucked edge lies this deep in it
W3 = np.array([[1, 1, 1], [2, 2, 0], [2, 0, 2], [0, 2, 2], [4, 1, 1], [1, 4, 1], [1, 1, 4]], float); W3 /= W3.sum(1, keepdims=True)
def paint(name, O, bz): # the picture of the skin: where the scan put the white of the eye or stray lashes on the lids, skin is painted in from round about
    import cv2
    H, o = read(bz); P = o['pos'] * H['scale'] / 32767; T = o['uv'] / 65535; F = o['index'].reshape(-1, 3).astype(int); p = f'{O}/skin_{name}_c.webp'; c = cv2.imread(p); S = len(c)
    for q in 'lr':
        l = np.linalg.norm(P - np.array(H['eye'][q]), axis=1); f = F[(l < .0185)[F].all(1)]; t = T[f] * S; a = np.maximum(t.reshape(-1, 2).min(0).astype(int) - 60, 0); b = t.reshape(-1, 2).max(0).astype(int) + 60; im = c[a[1]:b[1], a[0]:b[0]]; on = np.zeros(im.shape[:2], np.uint8)
        for x in t: cv2.fillConvexPoly(on, np.round(x - a).astype(np.int32), 1)
        lab = cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), 1.5).astype(np.float32) / 255, cv2.COLOR_BGR2LAB); red = lab[..., 1] + .5 * lab[..., 2]; L_ = lab[..., 0]; usual, tone = np.median(red[on > 0]), np.percentile(L_[on > 0], 60); inner = np.zeros(on.shape, np.uint8); [cv2.fillConvexPoly(inner, np.round(x * S - a).astype(np.int32), 1) for x in T[F[(l < .0152)[F].all(1)]]]; pale = (on > 0) & ((red < usual * .72) | (L_ < tone * .72) & (inner > 0)); pale = cv2.morphologyEx(pale.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); pale = cv2.dilate(pale, np.ones((19, 19), np.uint8)) & cv2.dilate(on, np.ones((7, 7), np.uint8))
        known = (on > 0) & (pale == 0); w = known.astype(np.float32); v = im.astype(np.float32) * w[..., None]; out = np.zeros_like(v); have = np.zeros_like(w) # from near first, then from further away
        for s_ in (4, 8, 16, 32, 64, 128): g = cv2.GaussianBlur(w, (0, 0), s_); u = cv2.GaussianBlur(v, (0, 0), s_) / np.maximum(g, 1e-6)[..., None]; k = np.clip((g - .06) / .12, 0, 1) * (1 - have); out += u * k[..., None]; have += k
        out += np.median(im[known], 0) * (1 - have)[..., None]; soft = cv2.GaussianBlur(pale.astype(np.float32), (0, 0), 3); new = out * .93 + np.random.default_rng(3).normal(size=im.shape[:2])[..., None] * 2; c[a[1]:b[1], a[0]:b[0]] = np.clip(im + (new - im) * np.clip(soft * 1.4, 0, 1)[..., None], 0, 255).astype(np.uint8); print(name, q, 'painted texels', int(pale.sum()), 'of', int(on.sum()))
    cv2.imwrite(p, c, [cv2.IMWRITE_WEBP_QUALITY, 91])
if args and args[0] == 'skin': paint(*args[1:4]); args = []
for bz in args:
    H, o = read(bz)
    if H.get('lids'): print(bz, 'has its lids'); continue
    k, mk = H['scale'] / 32767, H['morphScale'] / 32767; P = o['pos'] * k; F = o['index'].reshape(-1, 3).astype(int); one = np.unique(np.round(P * 5e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    e = o['eye_pos'] * .02 / 32767 * H['eyeScale']; r = np.linalg.norm(e, axis=1); th = np.arccos(e[:, 2] / r); R = np.array([r[np.abs(th - min(a, th.max())) < np.radians(12)].max() for a in np.linspace(0, np.pi, 91)]) # the cornea wanders with the look: the greatest radius within 12 degrees
    def dist(p, c): q = p - c; l = np.linalg.norm(q, axis=1); return l, np.interp(np.arccos(np.clip(q[:, 2] / np.maximum(l, 1e-9), -1, 1)), np.linspace(0, np.pi, 91), R)
    MO = {}
    for m in H['morphs']: d = np.zeros_like(P); d[o['mi_' + m].astype(int).ravel()] = o['md_' + m] * mk; MO[m] = d
    B = MO['blink']; Q = P.copy(); shut = P + B; tuck = np.zeros(len(P), bool); eyes = []; add = []
    for q in 'lr':
        C = np.array(H['eye'][q]); near = np.linalg.norm(P - C, axis=1) < .03; f = F[near[F].all(1)]; g = one[f]; w = F[(np.linalg.norm(P - C, axis=1) < .05)[F].all(1)]; ed = np.r_[w[:, :2], w[:, 1:], w[:, [2, 0]]]; ew = one[ed]; key = np.sort(ew, 1); u, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); free = (cnt[inv.ravel()] == 1) & (np.linalg.norm(P[ed[:, 0]] - C, axis=1) < .022)
        E = [(int(a), int(b), int(i)) for (a, b), i in zip(ew[free], ed[free][:, 0])]; to = {}; [(to.setdefault(a, set()).add(b), to.setdefault(b, set()).add(a)) for a, b, _ in E]; seen = set(); rim = []
        for a in to:
            if a in seen: continue
            l, wait = [], [a]
            while wait:
                x = wait.pop()
                if x not in seen: seen.add(x); l.append(x); wait += to[x]
            if len(l) == 3: n1 = {a: (b, i) for a, b, i in E if a in l}; x = l[0]; y = n1[x][0]; add.append([n1[n1[y][0]][1], n1[y][1], n1[x][1]]) # one face is missing
            elif len(l) > len(rim): rim = l
        rep = np.zeros(one.max() + 1, int); rep[one] = np.arange(len(P)); rp = rep[rim]; X = P[rp] - C; low = (B[rp][:, 1] > -.0005) & (np.abs(X[:, 0] - (X[:, 0].min() + X[:, 0].max()) / 2) < np.ptp(X[:, 0]) * .46)
        ring = {0: {int(x) for x, y in zip(rim, low) if y}}; done = set(rim)
        for j in (1, 2): t = np.array(sorted(ring[j - 1])); ring[j] = {int(x) for x in g[np.isin(g, t).any(1)].ravel()} - done; done |= ring[j]
        lower = near & (B[:, 1] > 0); up = near & ~lower; row = near & np.isin(one, sorted(ring[1])) & (B[:, 1] > 0); fall = LOW - .3 * np.clip((P[row, 1].mean() - C[1]) * 1000 + 1.5, 0, 1); Q[lower] = shut[lower] = P[lower] + B[lower] * fall; Q[up] = P[up] + B[up] * LID; shut[up] = P[up] + B[up] * DOWN; own = np.where(near)[0]; eyes.append((C, near, f)); mid = np.abs(P[:, 0] - C[0]) < .0125
        for j in (0, 1, 2):
            i = np.isin(one, sorted(ring[j])) & near & (mid | (j == 0)) & (B[:, 1] > -.0005); height = (P[i, 1].mean() - C[1]) * 1000
            if j == 2 and height < -1.: break # the pupil has to stay free
            l, need = dist(Q[i], C); Q[i] = C + (Q[i] - C) * (np.minimum(l, need - (TUCK if j == 0 else TUCK * .4)) / l)[:, None]; shut[i] = Q[i]; tuck |= i
        print(bz, q, 'rim', len(rim), 'lower', len(ring[0]), len(ring[1]))
    def clear(p, hold): # hold: points that stay where they are, in the ball
        p = p.copy()
        for C, near, f in eyes:
            f = f[~hold[f].any(1)]; l, need = dist(p, C); z = p[:, 2] - C[2]; b = near & ~hold & (l < .02) & (z > .001) & (l < need + GAP); p[b] = C + (p[b] - C) * ((need[b] + GAP) / l[b])[:, None]
            for _ in range(15):
                s = np.einsum('sk,fkj->fsj', W3, p[f]).reshape(-1, 3); l, need = dist(s, C); d = np.where((s[:, 2] - C[2] < .001) | (l > .02), 1, l - need).reshape(len(f), -1).min(1); bad = d < GAP / 2
                if not bad.any(): break
                lift = np.zeros(one.max() + 1); np.maximum.at(lift, one[f[bad]].ravel(), np.repeat(GAP / 2 + .0001 - d[bad], 3)); lift = lift[one] * (near & ~hold); v = p - C; p = p + v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9) * lift[:, None]
        return p
    if add: F = np.r_[F, np.array(add)]
    Q = clear(Q, tuck); N = normals(Q, F, one) - normals(P, F, one); nor = o['nor'] / 127. + N; o['nor'] = np.round(nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9) * 127); most = 0
    for m in H['morphs']:
        p = clear(shut, tuck) if m == 'blink' else clear(Q + MO[m], tuck); d = p - Q; i = np.where((np.abs(d) > mk).any(1))[0]; most = max(most, np.abs(d).max()); o['mi_' + m], o['md_' + m] = i[:, None], np.round(d[i] / mk)
    L, lb = o['lash_pos'] * k, o['lash_blink'] * mk; upper = lb[:, 1] <= 0; L2 = L + lb * np.where(upper, LID, LOW)[:, None]
    for C, _, _ in eyes: # lashes stay as far off the ball as they were
        for p, was in ((L2, L),): l, need = dist(p, C); l0, n0 = dist(was, C); b = (l < .024) & (p[:, 2] > C[2] + .001); want = need + np.maximum(GAP, np.minimum(l0 - n0, .0012)); b &= l < want; p[b] = C + (p[b] - C) * (want[b] / l[b])[:, None]
    o['lash_blink'] = np.round((L + lb - L2) / mk); o['lash_pos'] = np.round(L2 / k); o['pos'] = np.round(Q / k); o['index'] = F.reshape(-1, H['arrays']['index']['c']); H['lids'] = LID; assert most < H['morphScale']; write(bz, H, o); print(bz, 'faces added', len(add), 'triangles', len(F), 'tucked', tuck.sum(), 'largest way %.1f mm' % (most * 1000))
