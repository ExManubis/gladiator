"""Builds the surface textures in assets/ from Poly Haven scans (CC0) and painted structure.

  python3 tools/textures.py [--scans DIR] [name ...]     sand needs crumbs after it, timber needs finer after it (once)

Needs numpy and Pillow. Missing scans are fetched into DIR (default /tmp/colosseum-scans).
Each surface gives name.jpg (colour) and name_n.jpg (red, green: normal towards +u, +v; blue: roughness).
Joints between blocks are not painted here. src/materials.js lays the blocks, so one texture serves every size of block.
"""
import json, os, sys, urllib.request
import numpy as np
from PIL import Image

args = sys.argv[1:]; SCANS = '/tmp/colosseum-scans'
if '--scans' in args: i = args.index('--scans'); SCANS = args[i + 1]; del args[i:i + 2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); S = 1024; rng = None
Image.MAX_IMAGE_PIXELS = 5000 * 5000

# ---------------------------------------------------------------- scans
def fetch(asset, kind):
    p = f'{SCANS}/{asset}_{kind}.jpg'
    if not os.path.exists(p):
        os.makedirs(SCANS, exist_ok=True)
        rd = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'game-asset-fetch'}), timeout=60).read()
        open(p, 'wb').write(rd(json.loads(rd(f'https://api.polyhaven.com/files/{asset}'))[kind]['2k']['jpg']['url']))
    return p
def image(asset, kind, crop=None):
    im = Image.open(fetch(asset, kind)).convert('RGB')
    return np.asarray(im.crop(crop) if crop else im, np.float32) / 255
def sharp_tile(a, m=0.18):
    """Crossfades the borders of a crop so that it repeats."""
    for ax in (0, 1):
        n = a.shape[ax]; k = int(n * m); a = np.moveaxis(a, ax, 0); w = np.linspace(0, 1, k)[(...,) + (None,) * (a.ndim - 1)]; w = w * w * (3 - 2 * w)
        b = a[:n - k].copy(); b[:k] = a[:k] * w + a[n - k:] * (1 - w); a = np.moveaxis(b, 0, ax)
    return a
def blend_ends(a, m=0.1):
    k = int(a.shape[1] * m); w = np.linspace(0, 1, k)[None, :, None]; b = a[:, :-k].copy(); b[:, :k] = a[:, :k] * w + a[:, -k:] * (1 - w); return b
def size(a, w, h=None):
    h = h or w
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.LANCZOS))
    return np.stack([size(a[..., i], w, h) for i in range(a.shape[-1])], -1)
def scan(asset, nx=1, ny=1, crop=None, turn=0):
    """The scan repeated nx by ny times over the texture: colour, slope towards +u and +v, roughness."""
    out = []
    for kind in ('Diffuse', 'nor_gl', 'Rough'):
        a = image(asset, kind, crop); a = sharp_tile(a) if crop else a
        if kind == 'nor_gl': n = a * 2 - 1; a = n[..., :2] / np.maximum(n[..., 2:], 0.25)
        if turn: a = np.rot90(a, turn); a = np.stack([-a[..., 1], a[..., 0]], -1) if kind == 'nor_gl' else a
        a = size(a, round(S / nx), round(S / ny)); a = np.tile(a, (int(np.ceil(ny)), int(np.ceil(nx)), 1)); out.append(size(a, S) if a.shape[:2] != (S, S) else a)
    return out[0], out[1], out[2][..., 0]

# ---------------------------------------------------------------- painting
def grid(): return np.meshgrid((np.arange(S) + .5) / S, (np.arange(S) + .5) / S, indexing='xy')
def noise(beta=1.0, sx=1.0, sy=1.0, lo=0, hi=1e9):
    """Repeating noise. Larger sx or sy means finer along that direction's frequency penalty, so longer shapes across it."""
    f = np.fft.rfft2(rng.standard_normal((S, S))); y, x = np.meshgrid(np.fft.fftfreq(S) * S * sy, np.fft.rfftfreq(S) * S * sx, indexing='ij')
    r = np.sqrt(x * x + y * y); r[0, 0] = 1; a = r ** -beta; a[(r < lo) | (r > hi)] = 0; a[0, 0] = 0
    n = np.fft.irfft2(f * a, s=(S, S)); return (n - n.mean()) / n.std()
def blur(a, px):
    y, x = np.meshgrid(np.fft.fftfreq(S), np.fft.rfftfreq(S), indexing='ij'); return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * px) ** 2 * (x * x + y * y)), s=(S, S))
def fine(a, px): return a - blur(a, px)
def norm(a): return (a - a.mean()) / (a.std() + 1e-6)
def ramp(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def warp(a, dx, dy):
    """Moves a by dx, dy pixels, with wrap and bilinear lookup."""
    y, x = np.mgrid[0:S, 0:S]; x = x + dx; y = y + dy; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x - x0; fy = y - y0
    if a.ndim == 3: fx = fx[..., None]; fy = fy[..., None]
    g = lambda j, i: a[(y0 + j) % S, (x0 + i) % S]
    return (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy
def slope(h, metres):
    """Slope of a height in metres, for a texture that covers so many metres."""
    p = 2 * metres / S; return np.stack([(np.roll(h, 1, 1) - np.roll(h, -1, 1)) / p, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / p], -1)
def lin(c): return np.asarray(c, np.float32) / 255
def blend(a, b, t): return a * (1 - t[..., None]) + b * t[..., None] if np.ndim(t) else a * (1 - t) + b * t
def grey(c): return c @ np.array([.3, .59, .11], np.float32)
def pack(name, r, g, b, q=88):
    """Three separate values in one picture. Kept at full resolution: JPEG would halve the last two."""
    Image.fromarray(np.uint8(np.clip(np.stack([r, g, b], -1), 0, 1) * 255 + .5)).save(f'{OUT}/{name}.jpg', quality=q, subsampling=0, optimize=True)
def save(name, col, sl=None, rough=0.8, q=92):
    Image.fromarray(np.uint8(np.clip(col, 0, 1) * 255 + .5)).save(f'{OUT}/{name}.jpg', quality=q, optimize=True)
    if sl is not None:
        n = np.concatenate([sl, np.ones((S, S, 1))], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        n = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(np.broadcast_to(rough, (S, S)), 0, 1)], -1)
        im = Image.fromarray(np.uint8(np.clip(n, 0, 1) * 255 + .5)); im = im.resize((1024, 1024), Image.BOX) if name == 'timber' else im # half size saves 17 MB of graphics memory
        im.save(f'{OUT}/{name}_n.jpg', quality=q, subsampling=0, optimize=True)
    print(name, *(f'{os.path.getsize(f"{OUT}/{f}") / 1e6:.2f} MB' for f in (f'{name}.jpg', f'{name}_n.jpg') if os.path.exists(f'{OUT}/{f}')), 'mean', np.round(np.clip(col, 0, 1).mean((0, 1)) * 255).astype(int))

# ---------------------------------------------------------------- surfaces
def travertine():
    """2.4 m. Pale Tivoli travertine: bedding along u, holes drawn out along the bedding and gathered in layers."""
    M = 2.4; wav = noise(2.2, 1, 1, 1, 12) * 14
    layer = lambda *a, **k: warp(noise(*a, **k), 0, wav)
    bed = layer(1.25, 1, .05, 2); thin = layer(.75, 1, .03, 14); cloud = noise(1.7)
    c1, s1, r1 = scan('white_stucco_02', 1, 3); c2, s2, _ = scan('rough_concrete', 2, 4); c3, s3, _ = scan('stadium_limestone_gravel_floor', 1, 2)
    roll = lambda a: warp(a, noise(2.4, 1, 1, 1, 8) * 60, wav)
    pit = roll(norm(-fine(grey(c1), 14))); grain = norm(fine(grey(c2), 10)); fleck = norm(fine(grey(c3), 20))
    porous = ramp(-.2, 1.3, bed * .6 + thin * .5 + noise(1.5) * .5)                     # where the stone is open
    hole = layer(.55, 1, .22, 12); big = layer(.8, 1, .2, 7, 90)
    pores = np.maximum(ramp(1.75, 2.35, hole + .75 * porous) * .8, ramp(2.0, 2.45, big + .8 * porous)); pores = np.maximum(pores, ramp(1.5, 3.0, pit) * (.25 + .55 * porous))
    pores = np.clip(pores * (1 + .25 * grain), 0, 1)
    c = blend(lin([233, 225, 208]), lin([214, 197, 168]), ramp(-1.2, 2.2, bed + .5 * cloud)); c = blend(c, lin([238, 233, 221]), ramp(.5, 2, -thin + .4 * cloud) * .6)
    v = 1 + .012 * thin + .014 * grain + .012 * fleck + .012 * cloud; c = c * v[..., None]
    c = blend(c, c * lin([150, 128, 98]), np.clip(blur(pores, 1.0) * .85, 0, 1)); c = blend(c, c * lin([238, 225, 200]), np.clip(blur(pores, 7) * 1.4, 0, 1))
    h = -pores * .0035 + thin * .00012 + blur(cloud, 3) * .0002
    save('travertine', c, np.clip(slope(blur(h, .8), M), -1.6, 1.6) + s2 * .16 + s1 * .10, .70 + .05 * grain * .4 + .2 * pores - .04 * ramp(0, 2, -bed))
def pavement():
    """2.4 m. The same stone cut along its bedding, as in floor slabs: cloudy, with scattered roundish holes, polished by feet."""
    M = 2.4; c1, s1, _ = scan('white_stucco_02', 2, 2); c2, s2, _ = scan('rough_concrete', 3, 3); c3, s3, _ = scan('stadium_limestone_gravel_floor', 2, 2); t = noise(2.3, 1, 1, 1, 8) * 40
    pit = warp(norm(-fine(grey(c1), 14)), t, t[::-1]); grain = norm(fine(grey(c2), 10)); fleck = warp(norm(fine(grey(c3), 24)), t, 0); cloud = noise(1.6); veil = noise(1.3, 1, 1, 3); open_ = ramp(-.2, 1.4, noise(1.5))
    pores = np.clip(np.maximum(ramp(1.9, 2.4, noise(.75, 1, 1.3, 14, 160) + .5 * open_) * .8, ramp(1.6, 3.2, pit) * (.2 + .5 * open_)), 0, 1)
    c = blend(lin([226, 215, 196]), lin([204, 187, 160]), ramp(-1.3, 2, cloud + .5 * veil)) * (1 + .014 * grain + .02 * fleck + .012 * veil)[..., None]; c = blend(c, c * lin([140, 120, 94]), np.clip(blur(pores, 1) * .8, 0, 1)); c = blend(c, c * lin([232, 220, 200]), np.clip(blur(pores, 8) * 1.3, 0, 1))
    save('pavement', c, np.clip(slope(blur(-pores * .0025 + blur(cloud, 3) * .0004, .8), M), -1.4, 1.4) + s2 * .10 + s1 * .10, .62 + .2 * pores - .04 * veil)
def marble():
    """2.4 m. White Luna marble: soft grey clouds drawn out along one direction, a few fine veins, dressed smooth."""
    M = 2.4; w = noise(2.2, 1, 1, 1, 14) * 46 + noise(1.6, 1, 1, 8) * 4; w2 = noise(2.2, 1, 1, 1, 14) * 46 + noise(1.6, 1, 1, 8) * 4; X, Y = grid()
    tilt = lambda a: warp(a, 0, w2 * .6 + np.sin(2 * np.pi * X) * 60)                 # the bedding wanders up and down
    drawn = lambda beta, sx, sy, lo: tilt(warp(noise(beta, sx, sy, lo), w, 0))
    haze = drawn(1.5, 1, .22, 2); streak = drawn(1.1, 1, .10, 10); gate = ramp(-.3, 1.5, noise(1.9))
    vein = lambda k, sx, sy, lo: np.exp(-np.abs(drawn(2.5, sx, sy, lo)) * k * (.6 + .5 * np.abs(noise(1.8))))
    v = .40 * ramp(.1, 2.2, haze + .35 * streak) + .12 * ramp(0, 2, streak) + (.62 * vein(20, 1, .35, 3) + .55 * vein(48, 1.2, .5, 7)) * gate + .5 * vein(70, 1, .8, 5) * ramp(.3, 1.5, noise(1.7))
    c, s, _ = scan('white_stucco_02', 2, 2); g, _, _ = scan('granite_tile_03', 4, 4, (150, 100, 640, 640)); grain = norm(fine(grey(g), 6)); wear = norm(fine(grey(c), 20))
    col = blend(lin([236, 234, 228]), lin([128, 134, 142]), np.clip(v, 0, 1) * .62) * (1 + .009 * grain + .007 * wear)[..., None]
    col = blend(col, col * lin([252, 246, 234]), ramp(-.5, 2, noise(1.9)) * .6)
    save('marble', col, s * .07 + slope(noise(1.6, 1, 1, 8, 120) * .00012, M), .36 + .035 * wear + .03 * noise(1.8))
def coloured():
    """1.5 m each. Column and panel marbles, colour only: they are polished, so the shader keeps them smooth."""
    w, w2 = (noise(2.3) * 30 + noise(1.7, 1, 1, 6) * 4 for _ in 'ab'); g = norm(fine(grey(scan('granite_tile_03', 3, 3, (150, 100, 640, 640))[0]), 5)); W = lambda a: warp(a, w, w2)
    a, b, c = noise(1.7), noise(1.5, 1, 1, 3), noise(1.6); ve = np.exp(-np.abs(W(noise(2.8, 1, 1.5, 4))) * 24); vf = np.exp(-np.abs(W(noise(2.8, 1, 1, 9))) * 22)
    col = blend(lin([214, 178, 118]), lin([230, 208, 164]), ramp(-1, 1.6, a)); col = blend(col, lin([198, 150, 100]), ramp(.8, 2.6, b) * .4); col = blend(col, lin([128, 66, 48]), ve * ramp(-.2, 1.2, c) * .75); col = blend(col, lin([246, 228, 188]), vf * .35)
    save('giallo', col * (1 + .012 * g)[..., None])
    cell = np.minimum(np.abs(W(noise(2.8, 1, 1.4, 4))), np.abs(W(noise(2.8, 1.4, 1, 4)))) + .03 * np.abs(noise(1.2, 1, 1, 10)); web = np.exp(-cell * 7) * ramp(-1, 1, noise(1.8)); fine_web = np.exp(-cell * 26)
    col = blend(lin([233, 226, 214]), lin([222, 206, 186]), ramp(-.5, 2, b)); col = blend(col, lin([132, 98, 112]), web * .7); col = blend(col, lin([82, 52, 68]), fine_web * ramp(-.4, 1.2, c) * .8)
    save('pavonazzetto', col * (1 + .01 * g)[..., None])
    band = warp(noise(1.05, 1, .07, 3), 0, noise(2.1) * 40); thin = warp(noise(.8, 1, .05, 16), 0, noise(2.1) * 30)
    col = blend(lin([198, 203, 192]), lin([128, 141, 131]), ramp(-.6, 2.0, band + .35 * thin)); col = blend(col, lin([220, 222, 212]), ramp(.6, 2.4, -band + .3 * thin) * .7)
    save('cipollino', np.rot90(col * (1 + .012 * g + .012 * thin)[..., None]))                       # bands run up the shaft
    s = scan('granite_tile_03', 2, 2, (150, 100, 640, 640))[0]; k = grey(s); k = (k - k.min()) / (np.percentile(k, 99.5) - k.min()); save('granite', blend(lin([58, 58, 60]), lin([188, 186, 182]), np.clip(k, 0, 1) ** .8))
SUN = np.array([0.6122888, 0.7880108, 0.0643542])                                    # src/sun.js: x, up, z. The shadows of clods and prints are painted for it
def normal(sl): n = np.concatenate([sl, np.ones((S, S, 1))], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n[..., 0] * .5 + .5, n[..., 1] * .5 + .5
def height(sl, metres):
    """The height whose slope is sl (least squares)."""
    ky, kx = np.meshgrid(np.fft.fftfreq(S) * S, np.fft.rfftfreq(S) * S, indexing='ij'); k = 2 * np.pi / metres; gx, gy = np.fft.rfft2(-sl[..., 0]), np.fft.rfft2(sl[..., 1]); d = kx * kx + ky * ky; d[0, 0] = 1
    return np.fft.irfft2((-1j * (kx * gx + ky * gy)) / (k * d), s=(S, S))
def sunlit(h, metres, turn=0.0, reach=.07, soft=.0016):
    """1 where the sun reaches the ground, 0 in the shadow of its own relief. turn: how the shader turns this copy."""
    u, v = SUN[0] * np.cos(turn) - SUN[2] * np.sin(turn), SUN[0] * np.sin(turn) + SUN[2] * np.cos(turn); l = np.hypot(u, v); tan = SUN[1] / l; px = metres / S; hid = np.full((S, S), -1.0); t = px * 1.2
    while t < reach: hid = np.maximum(hid, warp(h, np.full((S, S), u / l * t / px), np.full((S, S), -v / l * t / px)) - h - t * tan); t = t * 1.22 + px * .5
    return 1 - ramp(-soft * .3, soft, hid)
def open_sky(h, metres):
    """Hollows get less sky: compares each spot with its surroundings at three sizes."""
    px = metres / S; return np.prod([1 - np.clip((blur(h, r / px) - h) / (r * w), 0, .8) for r, w in ((.004, 1.3), (.012, 1.6), (.04, 2.2))], 0)
def sand():
    """5 m. Loose fine sand after the rakes and some feet: low heaps, old prints that have slumped until only soft bowls with round rims are left, small unevenness. Slopes, and tone: dry crests a trace paler, nothing darker than that; the sun in the shader makes the shadows."""
    M = 5.0; k = S // 3 + 1; lay = lambda a: size(np.tile(size(a, k), (3, 3)), S)
    raw = np.asarray(Image.open(fetch('playground_sand', 'Displacement')).convert('L'), np.float32) * .000303 * .81
    A, B = lay(raw), lay(np.rot90(raw, 1)); m = ramp(-.25, .25, noise(1.9, 1, 1, 1, 10)); round_ = lambda a: blur(a, 7.5) - blur(a, 80); trod = round_(A) * (1 - m) + round_(np.roll(B, (311, 173), (0, 1))) * m; trod = np.tanh(trod / .009) * .009; busy = ramp(-1.2, .9, noise(2.0, 1, 1, 1, 7))
    h = trod * (.35 + .75 * busy) + noise(2.1, 1, 1, 3, 40) * .0032 + noise(1.6, 1, 1, 30, 160) * .0008 + noise(1.1, 1, 1, 160, 700) * .00022
    sl = np.clip(slope(h, M), -1.2, 1.2); tone = .5 * (1 + 3 * np.clip(h - blur(h, 40), -.012, .012) + .012 * noise(1.3, 1, 1, 4) + .010 * noise(.6, 1, 1, 80)); u, v = normal(sl); pack('sand_n', u, v, tone); print('sand', 'slope', sl.std(), 'tone', tone.std())
def grit():
    """The grains, for the last steps before the eye: every grain has its own tone and lies its own way. Read at 0.3 m (grains of 1 mm) and at 0.9 m. Slopes, and tone (mean 0.5); above 0.95: a face of quartz that glints."""
    from scipy.spatial import cKDTree
    n = 330; g = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + .5 + rng.uniform(-.48, .48, (n * n, 2))) * S / n % S; y, x = np.mgrid[0:S, 0:S]; d, i = cKDTree(g, boxsize=S).query(np.stack([x.ravel() + .5, y.ravel() + .5], -1) % S); d = d.reshape(S, S) / (S / n); i = i.reshape(S, S)
    r = rng.random(n * n); t = np.exp(rng.normal(0, .13, n * n)); t[r < .035] *= .66; t[r > .95] *= 1.28; lean = rng.normal(0, .2, (n * n, 2)); high = rng.normal(0, 1, n * n); soft = blur(high[i], 1.2)
    sl = slope(blur(-(d ** 2) * 1.5 + .25 * soft, .6), S * .35) + lean[i] + slope(noise(1.6, 1, 1, 8, 60) * 1.1, S); sl = np.stack([blur(sl[..., k], .5) for k in (0, 1)], -1); tone = blur(t[i], .45) * (1 - .22 * np.clip(d - .3, 0, .6)) * (1 + .03 * noise(1.3, 1, 1, 6, 60)); tone = np.clip(tone / tone.mean() * .5, 0, .9); tone[(r > .9935)[i] & (d < .42)] = 1
    u, v = normal(np.clip(sl, -1.2, 1.2)); pack('grit', u, v, tone, 84); print('grit', 'slope', sl.std(), 'tone', tone.mean(), tone.std())
def grain():
    """1.25 m. The grains themselves, seen within a few steps: a scan of gravelly sand. Slopes, and tone with the small shadows in it (mean 0.5)."""
    M = 1.25; box = (988, 1000, 2036, 2048); c = grey(size(sharp_tile(image('gravelly_sand', 'Diffuse', box), .1), S)); n = sharp_tile(image('gravelly_sand', 'nor_gl', box), .1) * 2 - 1; sl = size(n[..., :2] / np.maximum(n[..., 2:], .3), S); sl = np.clip(sl - np.stack([blur(sl[..., i], 60) for i in (0, 1)], -1), -1.6, 1.6)
    h = height(sl, M); h = h - blur(h, 40); lit = sunlit(h * 2.2, M, 0, .03, .0007); sky = open_sky(h * 1.6, M); t = c / blur(c, 40); t = 1 + (t - 1) * 1.15; t = t * (.45 + .55 * sky) * (.62 + .38 * lit); u, v = normal(sl); pack('grain', u, v, np.clip(t / t.mean() * .5, 0, 1), 86)
def road():
    """8.2 m. Street of basalt: many-sided blocks 40 cm to 1 m across, worn round at the edges, dirt and fine gravel between them. Slopes and tone; tone below 0.22 is dirt."""
    M = 8.2; X, Y = grid(); pts = []; tries = 0
    while tries < 60000 and len(pts) < 220: # stones of uneven size, none much too close
        tries += 1; r = .5 * (.44 + .56 * rng.random() ** 1.5) * .92; p = rng.random(2) * M
        if all(np.hypot(*((p - q[:2] + M / 2) % M - M / 2)) > (r + q[2]) * .93 for q in pts): pts.append((*p, r))
    P = np.array(pts); wx, wy = X * M + noise(1.9, 1, 1, 2, 60) * .012, Y * M + noise(1.9, 1, 1, 2, 60) * .012; first = np.full((S, S), 1e9); who = np.zeros((S, S), int); off = lambda i: ((wx - P[i, 0] + M / 2) % M - M / 2, (wy - P[i, 1] + M / 2) % M - M / 2)
    for i in range(len(P)): dx, dy = off(i); d = dx * dx + dy * dy - P[i, 2] ** 2; b = d < first; first[b] = d[b]; who[b] = i
    acc = np.zeros((S, S)); K = .022                                                     # distance to the edge, with the corners rounded
    for j in range(len(P)):
        dx, dy = off(j); d = dx * dx + dy * dy - P[j, 2] ** 2; gap = np.hypot((P[who, 0] - P[j, 0] + M / 2) % M - M / 2, (P[who, 1] - P[j, 1] + M / 2) % M - M / 2); o = who != j; acc[o] += np.exp(-np.minimum((d - first)[o] / (2 * gap[o]), 1) / K)
    e = -K * np.log(np.maximum(acc, 1e-12)); q = rng.random((len(P), 6))[who]; dx, dy = np.zeros((S, S)), np.zeros((S, S))
    for i in range(len(P)): b = who == i; a = off(i); dx[b] = a[0][b]; dy[b] = a[1][b]
    chip = noise(1.3, 1, 1, 12, 160); e = e - .003 - .005 * q[..., 0] - .0045 * chip; face = ramp(-.002, .009, e); rim = np.exp(-np.maximum(e, 0) / (.035 + .03 * q[..., 1])); grit, gs, _ = scan('gravelly_sand', 4, 4); g = norm(fine(grey(grit), 16)); pit = ramp(1.5, 2.6, noise(.6, 1, 1, 60, 380)); c2 = norm(fine(grey(scan('rock_08', 5, 5)[0]), 20))
    h = face * (.022 - .019 * rim + (dx * (q[..., 2] - .5) + dy * (q[..., 3] - .5)) * .022 + noise(1.7, 1, 1, 6, 60) * .0016) - pit * face * .0016; sl = slope(blur(h, .9), M) + gs * (.45 * (1 - face) + .07 * face)[..., None]
    stone = .46 * (1 + .6 * (q[..., 4] - .5) + .05 * noise(1.5) + .045 * c2 + .03 * g) * (1 - .35 * rim ** 2) * (1 - .3 * pit); worn = ramp(.02, .13, e); stone = stone * (.88 + .16 * worn)
    dirt = np.clip(.12 * (1 + .22 * g + .1 * noise(1.1)), .03, .2); tone = dirt * (1 - face) + np.maximum(stone, .27) * face; u, v = normal(np.clip(sl, -1.4, 1.4)); pack('road', u, v, tone, 88); print('stones', len(P))
def plaster():
    """3 m. Lime plaster, trowelled smooth. Near white; paint is added in the shader."""
    M = 3.0; c, s, _ = scan('white_plaster_02', 3, 3); c2, s2, _ = scan('white_plaster_02', 3, 3, turn=1); t = ramp(-.6, .6, noise(2.0, 1, 1, 1, 12)); c = blend(c, c2, t); s = blend(s, s2, t); grain = norm(fine(grey(c), 16)); cloud = noise(1.6); sweep = noise(1.5, .6, 1.6, 5, 200)
    hair = np.exp(-np.abs(warp(noise(1.5, 1, 1, 2), noise(1.7) * 20, noise(1.7) * 20)) * 220) * ramp(.8, 1.8, noise(1.8))
    col = lin([233, 227, 214]) * (1 + .012 * grain + .022 * cloud + .008 * sweep)[..., None]; col = blend(col, col * lin([160, 148, 130]), np.clip(hair, 0, 1) * .35)
    save('plaster', col, s * .22 + slope(noise(1.9, .8, 1.4, 3, 90) * .0007 - blur(hair, .8) * .0004, M), .80 + .03 * grain - .03 * sweep)
def tuff():
    """1.5 m. Dressed grey-brown tuff with dark and pale inclusions."""
    c, s, r = scan('rock_08'); g = norm(fine(grey(c), 40)); lump = noise(.75, 1, 1, 14, 120); dark = ramp(1.5, 2.1, lump); pale = ramp(1.6, 2.2, -lump); cloud = noise(1.6)
    col = blend(lin([146, 126, 98]), lin([166, 144, 110]), ramp(-1.5, 1.5, cloud)) * (1 + .085 * g)[..., None]; col = blend(col, lin([78, 68, 58]), dark * .7); col = blend(col, lin([196, 180, 150]), pale * .6)
    save('tuff', col, np.clip(s * .8, -1, 1) + slope(blur(-dark * .0025 + pale * .001, 1), 1.5), .9)
def clay():
    """Fired clay colour, slope and tone shared by bricks and roof tiles."""
    c, s, _ = scan('terracotta_floor_tiles', 6, 6, (482, 522, 648, 688)); d, sd, _ = scan('rock_08', 1, 1); return norm(fine(grey(c), 20)), norm(fine(grey(d), 40)), s * .5 + sd * .35
def herringbone():
    """1.1 m. Opus spicatum: bricks on edge, 11 cm by 2.75 cm, on a square lattice that the shader turns by 45 degrees."""
    M, N, n = 1.1, 40, 4; X, Y = grid(); gx, gy = np.floor(X * N).astype(int), np.floor(Y * N).astype(int); a = (gx - gy) % (2 * n); flat = a < n; fx, fy = X * N % 1, Y * N % 1; pos = np.where(flat, a, 2 * n - 1 - a)
    ln, across = pos + np.where(flat, fx, fy), np.where(flat, fy, fx); wob = noise(1.1, 1, 1, 10, 200) * .035; edge = np.minimum(np.minimum(ln, n - ln), np.minimum(across, 1 - across)) + wob; bx, by = np.where(flat, gx - pos, gx) % N, np.where(flat, gy, gy - pos) % N
    q = rng.random((N, N, 3))[by, bx]; g, d, s = clay(); face = ramp(.06, .17, edge); col = blend(lin([164, 96, 66]), lin([196, 134, 92]), q[..., 0]); col = blend(col, lin([128, 70, 54]), ramp(.75, 1, q[..., 1]) * .8) * (1 + .05 * g + .06 * d)[..., None]
    mortar = lin([168, 156, 136]) * (1 + .06 * d + .04 * noise(.6))[..., None]; h = face * .0022 + q[..., 2] * face * .0012 + noise(1, 1, 1, 20) * .00012; save('herringbone', blend(mortar * .72, col, face), np.clip(slope(blur(h, 1), M), -1.2, 1.2) + s * .5, .84 + .08 * (1 - face))
def brickwork():
    """1.2 m. Brick-faced concrete: courses 5 cm high of thin bricks with lime joints."""
    M, R, C = 1.2, 24, 5; X, Y = grid(); r = np.floor(Y * R).astype(int); off = rng.random(R)[r]; jit = rng.uniform(-.22, .22, (R, C)); x = (X + off) * C; k = np.round(x).astype(int); p = k + jit[r, k % C]; b = np.where(x < p, k - 1, k) % C
    fy = Y * R % 1; wob = noise(1.1, 1, 1, 10, 200) * .0012; e = np.minimum(np.abs(x - p) / C * M, np.minimum(fy, 1 - fy) / R * M) - .0055 + wob; face = ramp(0, .003, e); q = rng.random((R, C, 2))[r, b]; g, d, s = clay()
    col = blend(lin([176, 104, 72]), lin([206, 150, 104]), q[..., 0]); col = blend(col, lin([140, 80, 60]), ramp(.8, 1, q[..., 1])) * (1 + .05 * g + .06 * d)[..., None]; save('brickwork', blend(lin([198, 188, 168]) * (1 + .05 * d)[..., None], col, face), slope(blur(face * .003, 1), M) + s * .5, .9)
def roof():
    """1.8 m. Flat tegulae 45 cm wide with half-round imbrices over the joints, 45 cm showing. v runs up the slope."""
    M = 1.8; X, Y = grid(); u, v = X * 4, (1 - Y) * 4; r = np.floor(v).astype(int); t = v % 1; cu = np.round(u); du = (u - cu) * .45 + noise(2, 1, 1, 1, 6) * .002; rad = .088 - .018 * t; qi = rng.random((4, 4, 3)); a = qi[r % 4, cu.astype(int) % 4]; b = rng.random((4, 4, 3))[r % 4, np.floor(u).astype(int) % 4]
    cover = np.abs(du) < rad; round_ = np.sqrt(np.clip(rad ** 2 - du ** 2, 0, None)) + .012 * (1 - t); pan = .022 * (1 - t); h = np.where(cover, round_ + .02, pan); g, d, s = clay(); q = np.where(cover[..., None], a, b)
    col = blend(lin([182, 104, 68]), lin([214, 152, 106]), q[..., 0]); col = blend(col, lin([150, 84, 60]), ramp(.7, 1, q[..., 1])); lichen = ramp(1.2, 2.4, noise(1.2)); col = blend(col * (1 + .05 * g + .07 * d)[..., None], lin([176, 164, 138]), lichen * .35)
    shade = np.where(cover, 1, .5 + .5 * ramp(.0, .05, np.abs(du) - rad)); lip = ramp(.94, 1.0, t); col = col * (shade * (1 - .45 * lip))[..., None]; save('roof', col, np.clip(slope(blur(h, 1), M), -2.2, 2.2) + s * .4, .86)
def timber():
    """1.92 m. Eight separate boards, each a strip of 24 cm of the texture, grain along u. The shader deals them out."""
    rows, cs, ns = 8, [], []; c, n = image('hinoki_planks', 'Diffuse'), image('hinoki_planks', 'nor_gl') * 2 - 1; c2, n2 = image('wood_planks', 'Diffuse'), image('wood_planks', 'nor_gl') * 2 - 1
    def strips(c, n, least):
        m = grey(c).mean(1); m = m - np.convolve(np.r_[m[-60:], m, m[:60]], np.ones(121) / 121, 'valid'); dark = np.flatnonzero(m < -2.2 * m.std()); cut = [0, *dark, len(m)]
        return [(c[a + 7:b - 6], n[a + 7:b - 6]) for a, b in zip(cut, cut[1:]) if b - a > least and a > 0 and b < len(m)]
    A, B = strips(c, n, 90), strips(c2, n2, 120); pick = [*(A[i * max(1, len(A) // 5) % len(A)] for i in range(5)), *(B[i % len(B)] for i in range(3))]; print('boards', len(A), len(B)); k = S // rows
    for j, (c, n) in enumerate(pick):                                                      # half the length of a board, so that knots stay round
        a = (j * 347) % (c.shape[1] // 2); c, n = (blend_ends(q[:, a:a + 1024]) for q in (c, n)); c = size(c, S, k); g = grey(c); g = (g - g.mean()) / max(g.std(), .03); cs.append(g); n = size(n[..., :2] / np.maximum(n[..., 2:], .3), S, k); ns.append(n - n.mean((0, 1)))
    g = np.concatenate(cs); g = np.where(g < 0, -1.5 * np.tanh(-g / 1.5), np.minimum(g, 2)); s = np.concatenate(ns); X, Y = grid(); q = rng.random(rows)[np.floor(Y * rows).astype(int)]; saw = noise(.4, 1, .1, 60) ; grey_ = ramp(-1.5, 2, noise(1.4, 1, .2))
    col = blend(lin([176, 138, 96]), lin([160, 144, 122]), .25 + .4 * grey_) * (1 + .11 * g + .015 * saw + .12 * (q - .5))[..., None]; save('timber', col, s * .9 + slope(noise(.7, 1, .06, 20) * .00012, 1.92), .76 + .05 * grey_ - .02 * g)
def linen():
    """0.6 m. Undyed linen weave; dyes are added in the shader."""
    c, s, r = scan('rough_linen', 2, 2); g = norm(fine(grey(c), 30)); save('linen', lin([232, 224, 204]) * (1 + .05 * g + .015 * noise(1.2))[..., None], s * .8, .92)

def crumbs():
    """Gives sand_n.jpg its tone again and leaves its slopes as they are: crumbs of 1 to 4 cm, clods of a hand's breadth, coarse dark grains gathered in the hollows, pale chips.
    With the sun behind the eye the slopes hardly show; this is what the ground is then seen by. The mean stays 0.5."""
    M = 5.0; a = np.asarray(Image.open(f'{OUT}/sand_n.jpg').convert('RGB'), np.float32) / 255; n = a[..., :2] * 2 - 1; sl = n / np.sqrt(np.maximum(1 - (n ** 2).sum(-1, keepdims=True), .08))
    h = height(sl, M); low = norm(blur(h, 3) - blur(h, 30)).clip(-2.5, 2.5); crumb = noise(.5, 1, 1, 110, 480); clod = noise(1.0, 1, 1, 24, 110); part = ramp(-1, 1.2, noise(1.6, 1, 1, 2, 16))
    fleck = ramp(2.1, 2.9, noise(.2, 1, 1, 260, 620)); chip = ramp(2.3, 3.1, noise(.2, 1, 1, 200, 520))
    t = 1 + .03 * low + (.035 + .05 * part) * crumb + .026 * clod - .3 * fleck * (.4 + part) + .26 * chip
    pack('sand_n', a[..., 0], a[..., 1], .5 * t / t.mean(), 90); print('tone', t.std())
def finer():
    """Once after timber: halves the grain. Each board of 24 cm keeps its place, but holds two narrower cuts of the same wood, grown together in the middle without a seam."""
    global S
    for name in ('timber', 'timber_n'):
        im = Image.open(f'{OUT}/{name}.jpg').convert('RGB'); a = np.asarray(im, np.float32) / 255; S = a.shape[0]; k = S // 8; out = []; half = size(a, S // 2)
        for j in range(8):
            cut = lambda i, turn: (np.tile(half[(i % 8) * k // 2:(i % 8 + 1) * k // 2], (1, 2, 1))[:, ::-1] if turn else np.tile(half[(i % 8) * k // 2:(i % 8 + 1) * k // 2], (1, 2, 1)))
            A, B = np.roll(cut(j, 0), j * 211 * S // 2048, 1), np.roll(cut(j + (3 if j < 5 else 1), 1), j * 377 * S // 2048, 1)
            if name == 'timber_n': B = B.copy(); B[..., 0] = 1 - B[..., 0]
            B = B + (A.mean((0, 1)) - B.mean((0, 1))); m = k // 8; pad = lambda q, e: np.concatenate([q, q[::-1][:m]] if e else [q[:m][::-1], q]); A, B = pad(A, 1), pad(B, 0); w = np.linspace(0, 1, 2 * m)[:, None, None]; w = w * w * (3 - 2 * w)
            if name == 'timber_n': A, B = (np.concatenate([(q[..., :2] - .502) * 2.6 + .502, q[..., 2:]], -1) for q in (A, B)) # the same ridges, closer together, are steeper
            out.append(np.concatenate([A[:k // 2 - m], A[k // 2 - m:] * (1 - w) + B[:2 * m] * w, B[2 * m:]]))
        Image.fromarray(np.uint8(np.clip(np.concatenate(out), 0, 1) * 255 + .5)).save(f'{OUT}/{name}.jpg', quality=90, subsampling=0 if name.endswith('_n') else 2, optimize=True); print(name, out[0].shape)

SETS = dict(travertine=(travertine, 2048), marble=(marble, 2048), coloured=(coloured, 1024), sand=(sand, 2048), plaster=(plaster, 2048), tuff=(tuff, 1024), herringbone=(herringbone, 1024), brickwork=(brickwork, 1024), roof=(roof, 1024), timber=(timber, 2048), linen=(linen, 1024), pavement=(pavement, 2048), grain=(grain, 1024), road=(road, 1536), grit=(grit, 1024), crumbs=(crumbs, 2048), finer=(finer, 2048))
for i, (name, (fn, px)) in enumerate(SETS.items()):
    if name not in args and (args or name == 'finer'): continue
    S = px; rng = np.random.default_rng(9500 + i); fn()
