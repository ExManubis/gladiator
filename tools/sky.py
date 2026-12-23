# Turns a Poly Haven HDRI into assets/sky.bin (smooth part, half floats) and assets/sky.jpg (fine detail, a ratio).
# python3 -I tools/sky.py in.hdr assets-folder sun-elevation-wanted     Needs numpy and Pillow.
import sys, numpy as np
from PIL import Image
def read(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); s = b[i:j].split(); h, w = int(s[1]), int(s[3]); o = j + 1; out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert b[o] == 2 and b[o + 1] == 2; o += 4
        for c in range(4):
            x = 0; row = bytearray()
            while x < w:
                n = b[o]; o += 1
                if n > 128: n -= 128; row += b[o:o + 1] * n; o += 1
                else: row += b[o:o + n]; o += n
                x += n
            out[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    e = out[..., 3].astype(np.float32); return out[..., :3] * np.exp2(e - 136)[..., None]
src, dst, want = sys.argv[1], sys.argv[2], float(sys.argv[3]); a = read(src); H, W = a.shape[:2]; L = a.max(2)
sy, sx = np.unravel_index(L.argmax(), L.shape); have = 90 - (sy + .5) / H * 180; print('sun at', have, 'wanted', want)
a = np.roll(a, W // 2 - sx, 1)
# elevations: -6 to 90 degrees over the height; bent so that the sun sits where the model wants it
LO = -6.0; h = round(W * 96 / 360); el = 90 - (np.arange(h) + .5) / h * 96
x = np.clip(el, 0, 90) / 90; k = np.log(have / 90) / np.log(want / 90); frm = np.where(el > 0, 90 * x ** k, el); fy = np.clip((90 - frm) / 180 * H - .5, 0, H - 2); y0 = fy.astype(int); t = (fy - y0)[:, None, None]; s = a[y0] * (1 - t) + a[y0 + 1] * t
# take out the disc and the glare of the lens: the page draws its own sun
az = (np.arange(W) + .5) / W * 360 - 180; E, A = np.meshgrid(np.radians(el), np.radians(az), indexing='ij'); w = np.radians(want)
ang = np.degrees(np.arccos(np.clip(np.sin(E) * np.sin(w) + np.cos(E) * np.cos(w) * np.cos(A), -1, 1)))
band = (ang > 5) & (ang < 6); edge = s[band].mean(0); print('ring', edge); glow = edge * (1 + 1.2 * np.exp(-(ang / 2.2) ** 2))[..., None]; m = np.clip((7.5 - ang) / 4, 0, 1)[..., None]; m = m * m * (3 - 2 * m); s = np.minimum(s, 40) * (1 - m) + glow * m
# scale: light on flat ground from the upper half = pi
c = np.cos(E) * np.sin(E) * (E > 0); lum = s @ np.array([.2126, .7152, .0722]); irr = (lum * c).sum() * np.radians(96 / h) * np.radians(360 / W); s = s * (np.pi / irr); col = (s * c[..., None]).sum((0, 1)); print('sky colour', col / (col @ [.2126, .7152, .0722]))
bw, bh = 128, 48; f = W // bw; fh = h / bh
rows = [s[int(i * fh):max(int(i * fh) + 1, int((i + 1) * fh))].mean(0) for i in range(bh)]; base = np.stack([r.reshape(bw, f, 3).mean(1) for r in rows]).astype(np.float32)
def up(b):
    u = (np.arange(W) + .5) / W * bw - .5; v = np.clip((np.arange(h) + .5) / h * bh - .5, 0, bh - 1); u0 = np.floor(u).astype(int); v0 = np.minimum(v.astype(int), bh - 2); fu = (u - u0)[None, :, None]; fv = (v - v0)[:, None, None]
    g = lambda j, i: b[j][:, i % bw]; return (g(v0, u0) * (1 - fu) + g(v0, u0 + 1) * fu) * (1 - fv) + (g(v0 + 1, u0) * (1 - fu) + g(v0 + 1, u0 + 1) * fu) * fv
ratio = np.log2(np.maximum(s, 1e-4) / up(base)); print('detail range', np.percentile(ratio, [0, .1, 50, 99.9, 100])); rng = np.random.default_rng(1)
q = np.clip(ratio / 3 + .5, 0, 1) * 255 + rng.random(ratio.shape[:2])[..., None] - .5   # one step is a 0.8 percent change; noise hides the steps
Image.fromarray(np.clip(np.round(q), 0, 255).astype(np.uint8)).save(dst + '/sky.jpg', quality=90, subsampling=1)
out = np.ones((bh, bw, 4), np.float16); out[..., :3] = base[::-1]; out.astype('<f2').tofile(dst + '/sky.bin'); print('horizon', base[-4].mean(0), 'zenith', base[1].mean(0), 'mean', base.mean((0, 1)))
