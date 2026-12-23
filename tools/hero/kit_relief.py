"""Small pictures of height for the embossed work, taken from this project's own posed bodies and statues (MakeHuman CC0, Marble Bust 01 CC0) or drawn."""
import numpy as np, json, os
from kit_lib import *
import kit_fit
ROOT = os.path.abspath(f'{kit_fit.HERE}/../..')
def statue(name):
    b = open(f'{ROOT}/assets/statues/statues.bin', 'rb').read(); n = int(np.frombuffer(b[:4], '<u4')[0]); m = [x for x in json.loads(b[4:4 + n]) if x['name'] == name and x['lod'] == 0][0]; o = 4 + n; q = np.frombuffer(b, '<u2', m['n'] * 8, o + m['at']).reshape(-1, 8); return q[:, :3] / 65535 * 3 + [-1, -.2, -1], np.frombuffer(b, '<u2', m['count'], o + m['index']).reshape(-1, 3).astype(int)
def depth(v, f, box, n, yaw=0.): # looks along -z. box: x0,x1,y0,y1. Returns height above the farthest hit
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; c, s = np.cos(yaw), np.sin(yaw); v = v @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]]); sc = rs.EmbreeScene(); TriangleMesh(sc, v.astype('f4'), f.astype('i4')); h = int(n * (box[3] - box[2]) / (box[1] - box[0])); X, Y = np.meshgrid(np.linspace(box[0], box[1], n), np.linspace(box[3], box[2], h)); o = np.stack([X, Y, np.full(X.shape, 5.)], -1).reshape(-1, 3).astype('f4'); t = sc.run(o, np.tile(np.array([[0, 0, -1]], 'f4'), (len(o), 1)), query='DISTANCE').reshape(X.shape); return np.where(t < 50, 5 - t, np.nan)
def bas(z, front, back, gam=.75, detail=.5, sg=6): # flattens a figure to bas relief, keeps the small forms
    m = np.isfinite(z); a = np.clip((np.where(m, z, back) - back) / (front - back), 0, 1); g = np.where(m, a, 0); w = gaussian_filter(m.astype(float), sg) + 1e-3; b = gaussian_filter(g, sg) / w; h = np.where(m, .22 + .78 * b ** gam + detail * (a - b), 0); e = distance_transform_edt(m); return np.clip(h, 0, 1.2) * np.clip(e / 5, 0, 1) ** .5
def head(): B = kit_fit.load(); return B
def hairlocks(H, m, c, n, r0, r1, seed, w=5, wav=.5): # wavy locks that run out from the face
    yy, xx = np.mgrid[:H.shape[0], :H.shape[1]].astype(float); r = Rand(seed)
    im = Image.new('F', (H.shape[1], H.shape[0])); 
    for ring in range(3):
        for i in range(n):
            a = 2 * np.pi * (i + r.rand() * .6 + ring * .33) / n; k = r.uniform(2.5, 4.5); ph = r.rand() * 6.28; t = np.linspace(0, 1, 400); R = (r0 * (1 + .06 * ring) + (r1 - r0) * t * (1 - .22 * ring) * r.uniform(.8, 1.1)); A = a + wav * np.sin(k * t * 2 + ph) * .28 * t; px, py = c[0] + np.cos(A) * R, c[1] + np.sin(A) * R * 1.05
            d, j = cKDTree(np.stack([px, py], 1)).query(np.stack([xx.ravel(), yy.ravel()], 1), distance_upper_bound=w * 1.5); ww = w * (1 - .75 * t[j.clip(0, 399)]); q = np.where(d < ww, np.sqrt(np.clip(1 - (d / ww) ** 2, 0, 1)), 0).reshape(H.shape); H = np.maximum(H, np.where(m, 0, q * (.35 + .12 * ring) * (1 - .25 * np.abs(np.sin(np.arange(1)))[0]) + (q > 0) * .12))
    return H
def make(name, path):
    if name == 'gorgon': # Medusa from the front, wild hair, small snakes tied below the chin
        B = head(); v = B.v; h = B.head; n = 300; box = (-.16, .16, h['c'][1] - .20, h['c'][1] + .14); z = depth(v, B.f, box, n); back = h['c'][2] + .015; yy, xx = np.mgrid[:z.shape[0], :z.shape[1]]; cx, cy = n / 2, (box[3] - (h['nose'][1] + .015)) / .32 * n; face = np.isfinite(z) & (z > back) & (((xx - cx) / (.070 / .32 * n)) ** 2 + ((yy - cy) / (.098 / .32 * n)) ** 2 < 1); H = np.where(face, .30 + .70 * np.clip((np.nan_to_num(z) - back) / (h['nose'][2] - back), 0, 1) ** .8, 0); e = distance_transform_edt(face); H *= np.clip(e / 3, 0, 1) ** .5; H = hairlocks(H, face, (cx, cy), 22, .062 / .32 * n, .135 / .32 * n, 4, 8, 1.2); H = gaussian_filter(H, .7)
    elif name == 'hercules': # bust in profile three quarters
        v, f = statue('hercules'); top = v[:, 1].max(); z = depth(v, f, (-.25, .25, top - .46, top + .02), 320, .0); fz = np.nanmax(z); H = bas(z, fz, fz - .32, .8, .9, 9)
    elif name.startswith('fig:'): # standing figure
        v, f = statue(name[4:]); lo, hi = v.min(0), v.max(0); w = max(hi[0], -lo[0]) + .02; z = depth(v, f, (-w, w, lo[1] + .055, hi[1] + .01), 320); H = bas(z, np.nanmax(z), np.nanmin(z), .8, 1.1, 7)
    np.save(path, H.astype('f4')); Image.fromarray((np.clip(H, 0, 1) * 255).astype(np.uint8)).save(path[:-4] + '.png'); print('relief', name, H.shape, flush=True)
if __name__ == '__main__':
    import sys
    for n in sys.argv[1:]: make(n, f'{kit_fit.WORK}/relief_{n.replace(":", "_")}.npy')
