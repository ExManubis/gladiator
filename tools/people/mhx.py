"""Reads the CC0 MakeHuman skins, eyes, lashes, brows and hair (npm package ara3d-data, see CREDITS.md). They are bound to the base mesh, so they fit every face."""
import gzip, json, os, struct
import numpy as np
import body as B
from PIL import Image
AR = os.environ.get('ARA', '/tmp/folk/ara/package/assets')
def pack(name):
    b = gzip.decompress(open(f'{AR}/proxies/{name}.pack', 'rb').read()); L = struct.unpack('<I', b[4:8])[0]; m = json.loads(b[8:8 + L]); o = 8 + L; o += -o % 4; T = dict(Uint32Array='<u4', Float32Array='<f4', Uint8Array='u1', Uint16Array='<u2', Int32Array='<i4')
    return m['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in m['arrays']}
class Proxy:
    """Points tied to three body points each. at(v) places them on a body; f, uv: corners split at texture seams."""
    def __init__(s, name):
        m, a = pack(name); s.meta = m; s.r = a['refs'].reshape(-1, 3).astype(int); s.w = a['weights'].reshape(-1, 3).astype(float); s.o = a['offsets'].reshape(-1, 3).astype(float); fs = a['faceSizes'].astype(int); v, t = a['faceVerts'].astype(int), a['faceUVs'].astype(int); uv = a['uvs'].reshape(-1, 2).astype(float)
        st = np.concatenate([[0], np.cumsum(fs)]) if fs.sum() == len(v) else np.arange(len(fs) + 1) * 4; F = []; 
        for i, n in enumerate(fs):
            q = st[i]
            for k in range(1, n - 1): F.append((q, q + k, q + k + 1))
        F = np.array(F); key = v * 1000000 + t; u, inv = np.unique(key, return_inverse=True); inv = inv.ravel(); s.vi = u // 1000000; s.uv = uv[u % 1000000]; s.f = inv[F]; q = s.vi[s.f]; s.f = s.f[(q[:, 0] != q[:, 1]) & (q[:, 1] != q[:, 2]) & (q[:, 0] != q[:, 2])]
    def at(s, v): # v: whole base mesh in metres
        k = np.array([abs(v[a, i] - v[b, i]) / d for i, (a, b, d) in enumerate(s.meta['scale'])]); return ((v[s.r] * s.w[:, :, None]).sum(1) + s.o * k)[s.vi]
def image(name, mode='RGBA'):
    return Image.open(f'{AR}/textures/{name}').convert(mode)
