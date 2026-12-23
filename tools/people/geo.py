"""Mesh tools: edge collapse that keeps texture seams and two poses, painting in texture space, soft shadow by ray casting."""
import heapq
import numpy as np
from numba import njit
from numba.typed import List

@njit(cache=True)
def _quad(P, f, imp, D):
    n = len(P); Q = np.zeros((n, D * D + D + 1))
    for t in range(len(f)):
        a, b, c = P[f[t, 0]], P[f[t, 1]], P[f[t, 2]]; e1 = b - a; l1 = np.sqrt((e1 * e1).sum())
        if l1 < 1e-9: continue
        e1 = e1 / l1; e2 = c - a; e2 = e2 - (e2 * e1).sum() * e1; l2 = np.sqrt((e2 * e2).sum())
        if l2 < 1e-9: continue
        e2 = e2 / l2; ar = l1 * l2 * .5 * (imp[f[t, 0]] + imp[f[t, 1]] + imp[f[t, 2]]) / 3; pe, qe = (a * e1).sum(), (a * e2).sum(); q = np.zeros(D * D + D + 1)
        for i in range(D):
            for j in range(D): q[i * D + j] = (1. if i == j else 0.) - e1[i] * e1[j] - e2[i] * e2[j]
            q[D * D + i] = pe * e1[i] + qe * e2[i] - a[i]
        q[-1] = (a * a).sum() - pe * pe - qe * qe
        for k in range(3): Q[f[t, k]] += q * ar
    return Q
@njit(cache=True)
def _cost(Q, x, D):
    s = Q[-1]
    for i in range(D):
        s += 2 * Q[D * D + i] * x[i]
        for j in range(D): s += Q[i * D + j] * x[i] * x[j]
    return max(s, 0.)
@njit(cache=True)
def _decimate(P, f, wd, imp, seam, target, D, border_w):
    """P: points in D dimensions by welded index. f: welded faces. wd: corner index into the attributes. seam: welded points on a texture seam."""
    n = len(P); m = len(f); f = f.copy(); wd = wd.copy(); alive = np.ones(m, np.bool_); Q = _quad(P, f, imp, D)
    deg = np.zeros(n + 1, np.int64)
    for t in range(m):
        for k in range(3): deg[f[t, k] + 1] += 1
    vf = List()
    for i in range(n): vf.append(List.empty_list(np.int64))
    for t in range(m):
        for k in range(3): vf[f[t, k]].append(t)
    # open edges get a stiff extra term: a plane through the edge, across the face
    border = np.zeros(n, np.bool_)
    for t in range(m):
        for k in range(3):
            a, b = f[t, k], f[t, (k + 1) % 3]; c = 0
            for u in vf[a]:
                if f[u, 0] == b or f[u, 1] == b or f[u, 2] == b: c += 1
            if c == 1:
                border[a] = border[b] = True; d = P[b] - P[a]; L = np.sqrt((d * d).sum())
                if L < 1e-9: continue
                d = d / L; pe = (P[a] * d).sum(); q = np.zeros(D * D + D + 1)
                for i in range(D):
                    for j in range(D): q[i * D + j] = (1. if i == j else 0.) - d[i] * d[j]
                    q[D * D + i] = pe * d[i] - P[a][i]
                q[-1] = (P[a] * P[a]).sum() - pe * pe; w = L * L * border_w * imp[a]; Q[a] += q * w; Q[b] += q * w
    ver = np.zeros(n, np.int64); heap = [(0., 0, 0, 0, 0)]; heap.pop()
    def push(a, b):
        q = Q[a] + Q[b]; c = _cost(q, P[b], D); d = P[a] - P[b]; heapq.heappush(heap, (c + 1e-9 * (d * d).sum(), a, b, ver[a], ver[b]))
    for t in range(m):
        for k in range(3): a, b = f[t, k], f[t, (k + 1) % 3]; push(a, b); push(b, a)
    left = m; dead = np.zeros(n, np.bool_)
    while left > target and len(heap):
        c, a, b, va, vb = heapq.heappop(heap)
        if dead[a] or dead[b] or ver[a] != va or ver[b] != vb: continue
        # faces on the edge, and the corner index change on each
        cnt = 0; m1 = np.full(4, -1, np.int64); m2 = np.full(4, -1, np.int64); nm = 0
        for u in vf[a]:
            if not alive[u]: continue
            ia = ib = -1
            for k in range(3):
                if f[u, k] == a: ia = k
                if f[u, k] == b: ib = k
            if ia >= 0 and ib >= 0:
                cnt += 1; new = True
                for z in range(nm):
                    if m1[z] == wd[u, ia]:
                        new = False
                        if m2[z] != wd[u, ib]: cnt = 9 # a texture seam ends here: moving the point would stretch a face across the sheet
                if new and nm < 4: m1[nm] = wd[u, ia]; m2[nm] = wd[u, ib]; nm += 1
        if cnt == 0 or cnt > 2: continue
        if border[a] and cnt != 1: continue
        if seam[a] and not seam[b]: continue
        ok = True; na = 0
        for u in vf[a]: # every corner of a needs a partner on b, and no face may turn over
            if not alive[u]: continue
            na += 1; hb = False; ia = 0
            for k in range(3):
                if f[u, k] == b: hb = True
                if f[u, k] == a: ia = k
            if hb: continue
            g = -1
            for z in range(nm):
                if m1[z] == wd[u, ia]: g = z
            if g < 0: ok = False; break
            p, q = P[f[u, (ia + 1) % 3]], P[f[u, (ia + 2) % 3]]
            for o in range(0, D, 3):
                n0 = np.cross(p[o:o + 3] - P[a][o:o + 3], q[o:o + 3] - P[a][o:o + 3]); n1 = np.cross(p[o:o + 3] - P[b][o:o + 3], q[o:o + 3] - P[b][o:o + 3]); l0 = np.sqrt((n0 * n0).sum()); l1 = np.sqrt((n1 * n1).sum())
                if (n0 * n1).sum() < .25 * l0 * l1 or l1 < .02 * l0: ok = False; break
            if not ok: break
        if not ok: continue
        # shared neighbours must be exactly the faces on the edge
        nb = 0
        for u in vf[a]:
            if not alive[u]: continue
            for k in range(3):
                x = f[u, k]
                if x == a or x == b: continue
                for w in vf[b]:
                    if alive[w] and (f[w, 0] == x or f[w, 1] == x or f[w, 2] == x): nb += 1; break
        if nb > 2 * cnt + (0): continue
        for u in vf[a]:
            if not alive[u]: continue
            ia = ib = -1
            for k in range(3):
                if f[u, k] == a: ia = k
                if f[u, k] == b: ib = k
            if ib >= 0: alive[u] = False; left -= 1; continue
            for z in range(nm):
                if m1[z] == wd[u, ia]: wd[u, ia] = m2[z]; break
            f[u, ia] = b; vf[b].append(u)
        Q[b] += Q[a]; dead[a] = True; ver[b] += 1; border[b] |= border[a]
        for u in vf[b]:
            if not alive[u]: continue
            for k in range(3):
                x = f[u, k]
                if x != b: push(b, x); push(x, b)
    return wd[alive]
def decimate(pos, faces, weld, target, importance=None, border=4.):
    """pos: N x 3 or N x 6 (two poses). faces index pos. weld: shared id of points that coincide. Returns faces using a subset of the points."""
    k = weld.max() + 1; first = np.full(k, -1); first[weld[::-1]] = np.arange(len(weld))[::-1]; P = pos[first].astype(float); f = weld[faces]; good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0]); f = f[good]; wd = faces[good].astype(np.int64)
    used = np.unique(wd); cnt = np.bincount(weld[used], minlength=k); seam = cnt > 1; imp = np.ones(k) if importance is None else importance[first].astype(float)
    return _decimate(P, f.astype(np.int64), wd, imp, seam, int(target), P.shape[1], border)
def weld_ids(p, tol=1e-5): _, i = np.unique(np.round(p / tol).astype(np.int64), axis=0, return_inverse=True); return i.ravel()

@njit(cache=True, fastmath=True)
def _raster(uv, f, W, H, pad):
    tri = np.full((H, W), -1, np.int64); bar = np.zeros((H, W, 3), np.float32); best = np.full((H, W), 1e9, np.float32)
    for t in range(len(f)):
        a, b, c = uv[f[t, 0]], uv[f[t, 1]], uv[f[t, 2]]; ax, ay, bx, by, cx, cy = a[0] * W - .5, a[1] * H - .5, b[0] * W - .5, b[1] * H - .5, c[0] * W - .5, c[1] * H - .5; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        h1 = max(1e-6, np.hypot(bx - cx, by - cy)); h2 = max(1e-6, np.hypot(ax - cx, ay - cy)); h3 = max(1e-6, np.hypot(ax - bx, ay - by)); ad = abs(d)
        for y in range(max(0, int(min(ay, by, cy)) - pad), min(H, int(max(ay, by, cy)) + pad + 2)):
            for x in range(max(0, int(min(ax, bx, cx)) - pad), min(W, int(max(ax, bx, cx)) + pad + 2)):
                l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d; l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; l3 = 1 - l1 - l2
                o = max(0., -l1 * ad / h1, -l2 * ad / h2, -l3 * ad / h3) # distance outside, in texels
                if o <= pad and o < best[y, x]:
                    best[y, x] = o; l1 = min(1., max(0., l1)); l2 = min(1., max(0., l2)); l3 = min(1., max(0., l3)); s = l1 + l2 + l3; tri[y, x] = t; bar[y, x, 0] = l1 / s; bar[y, x, 1] = l2 / s; bar[y, x, 2] = l3 / s
    return tri, bar
class Paint:
    """Texture space: tells for every texel which point of the mesh it shows. v = 0 is the bottom row."""
    def __init__(s, uv, f, W, H, pad=6): s.tri, s.bar = _raster(uv.astype(float), f.astype(np.int64), W, H, pad); s.f = f; s.ok = s.tri >= 0; s.idx = s.f[s.tri[s.ok]]; s.b = s.bar[s.ok]; s.shape = (H, W)
    def get(s, a): a = np.asarray(a, np.float32); q = a[s.idx]; return np.einsum('tk,tk...->t...', s.b, q)
    def image(s, val, bg=0.): o = np.full((*s.shape, val.shape[1] if val.ndim > 1 else 1), bg, np.float32); o[s.ok] = val.reshape(len(val), -1); return o[::-1]

def occlusion(v, n, f, rays=48, reach=.6, extra=None, seed=0, chunk=20000):
    """Share of open sky over each point: (even, weighted by the cosine)."""
    from embreex import rtcore_scene; from embreex.mesh_construction import TriangleMesh
    V, F = v, f
    if extra is not None: V = np.concatenate([v, extra[0]]); F = np.concatenate([f, extra[1] + len(v)])
    R = rtcore_scene.EmbreeScene(); TriangleMesh(R, (V[F] * 100).astype(np.float32)); i = np.arange(rays) + .5; z = np.sqrt(1 - i / rays); ph = np.pi * (1 + 5 ** .5) * i; L = np.stack([np.cos(ph) * np.sqrt(1 - z * z), np.sin(ph) * np.sqrt(1 - z * z), z], 1)
    t = np.where(np.abs(n[:, [0]]) > .9, [[0, 1, 0]], [[1, 0, 0]]); a = np.cross(n, t); a /= np.maximum(1e-9, np.linalg.norm(a, axis=1, keepdims=True)); b = np.cross(n, a); out = np.zeros(len(v))
    for s in range(0, len(v), chunk):
        e = slice(s, s + chunk); d = L[:, 0, None, None] * a[e] + L[:, 1, None, None] * b[e] + L[:, 2, None, None] * n[e]; o = np.broadcast_to(v[e] + n[e] * .0025, d.shape); q = d.reshape(-1, 3).astype(np.float32); p = o.reshape(-1, 3).astype(np.float32)
        h = R.run(p * 100, q, dists=np.full(len(p), reach * 100, np.float32), query='OCCLUDED') >= 0; out[e] = 1 - h.reshape(rays, -1).mean(0)
    return out

# value noise in 3d, for skin and dirt
_P = np.random.default_rng(5).random((64, 64, 64)).astype(np.float32)
def noise(p):
    i = np.floor(p).astype(np.int64); t = (p - i).astype(np.float32); t = t * t * (3 - 2 * t); r = np.zeros(len(p), np.float32)
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r += (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2]) * _P[(i[:, 0] + a) % 64, (i[:, 1] + b) % 64, (i[:, 2] + c) % 64]
    return r * 2 - 1
def fbm(p, o=4): return sum(noise(p * 2 ** i + 7.3 * i) / 2 ** i for i in range(o)) / 1.9

def pack(sizes, W, H, gap):
    """Shelf packing of w x h boxes; returns positions or None."""
    for key in (lambda i: -sizes[i][1], lambda i: -max(sizes[i]), lambda i: -sizes[i][0] * sizes[i][1], lambda i: -sizes[i][0]):
        r = _pack(sizes, W, H, gap, sorted(range(len(sizes)), key=key))
        if r: return r
def _pack(sizes, W, H, gap, o):
    sky = [(0, 0, W)]; pos = [None] * len(sizes) # skyline: x, y, width
    for i in o:
        w, h = sizes[i][0] + gap, sizes[i][1] + gap; best = None
        for k in range(len(sky)):
            x = sky[k][0]; r = w; y = 0; j = k
            if x + w > W: continue
            while r > 0: y = max(y, sky[j][1]); r -= sky[j][2]; j += 1
            if y + h <= H and (best is None or (y, x) < best): best = (y, x)
        if best is None: return None
        y, x = best; pos[i] = (x + gap / 2, y + gap / 2); new = []
        for sx, sy, sw in sky:
            if sx + sw <= x or sx >= x + w: new.append((sx, sy, sw)); continue
            if sx < x: new.append((sx, sy, x - sx))
            if sx + sw > x + w: new.append((x + w, sy, sx + sw - x - w))
        new.append((x, y + h, w)); sky = sorted(new)
    return pos
