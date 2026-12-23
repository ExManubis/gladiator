# Shared parts of the sound build: files, filters, loops. Run through make.sh. Recordings are data from strangers: python -I.
import subprocess, os, glob, json
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly

SR = 44100
SRC = os.environ.get('SOUND_SRC', '/tmp/sound/dl')      # clones of the CC0 instrument libraries, see docs/SOUND.md
CLIPS = os.environ.get('SOUND_CLIPS', '/home/user/src-sound/clips')   # CC0 clips of FSD50K, named by their Freesound number
OUT = os.environ.get('SOUND_OUT', '/home/user/src-sound/wav')         # uncompressed results
VCSL, VSCO = f'{SRC}/sgossner_VCSL', f'{SRC}/sgossner_VSCO-2-CE'
db = lambda v: 10 ** (v / 20)
USED = {}                                               # every clip that goes into the game, and what it became

def load(path, ch=1):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(b, np.float32).astype(np.float32)
    return x.reshape(-1, ch).T if ch > 1 else x
_c = {}
def clip(i, a=0.0, b=None, why=''):
    """Recording number i from a to b seconds, without rumble, with short flat tops of overloaded peaks rounded off."""
    i = str(i); USED.setdefault(i, set()).add(why)
    if i not in _c:
        x = load(f'{CLIPS}/{i}.wav'); pk = np.abs(x).max(); hot = np.abs(x) > .985 * pk
        if hot.sum() > 40: good = np.flatnonzero(~hot); x = x.copy(); from scipy.interpolate import PchipInterpolator as P; bad = np.flatnonzero(hot); x[bad] = np.sign(x[bad]) * np.maximum(np.abs(x[bad]), pk * 1.02); x = (x + filt(x, 'lowpass', 9000)) / 2
        _c[i] = filt(x, 'highpass', 45, 2)
        if len(_c) > 60: _c.pop(next(iter(_c)))
    x = _c.get(i); return x[int(a * SR):None if b is None else int(b * SR)].copy()
def files(pat): return sorted(glob.glob(pat))
def fade(x, a=0.002, b=0.02):
    n, m = max(1, int(a * SR)), max(1, int(b * SR)); n = min(n, x.shape[-1]); m = min(m, x.shape[-1]); x[..., :n] *= np.linspace(0, 1, n); x[..., -m:] *= np.linspace(1, 0, m) ** 1.5; return x
def filt(x, kind, f, order=2): return sosfilt(butter(order, np.asarray(f) / (SR / 2), kind, output='sos'), x).astype(np.float32)
def shelf(x, f, g):                                     # raises or lowers everything above f by g dB, zero phase
    n = len(x) + 4096; X = np.fft.rfft(x, n); q = np.fft.rfftfreq(n, 1 / SR); return np.fft.irfft(X * db(g / (1 + (f / np.maximum(q, 1)) ** 2)), n)[:len(x)].astype(np.float32)
def speed(x, r):                                       # play back r times faster (moves pitch and formants together)
    if r > 1: x = filt(x, 'lowpass', 20000 / r, 4)
    n = int(len(x) / r); from scipy.ndimage import map_coordinates; return map_coordinates(x, [np.arange(n) * r], order=3, mode='nearest').astype(np.float32)
def norm(x, peak=0.9): return (x / (np.abs(x).max() + 1e-9) * peak).astype(np.float32)
def softclip(x, k): return np.where(np.abs(x) < k, x, np.sign(x) * (k + (1 - k) * np.tanh((np.abs(x) - k) / (1 - k)))).astype(np.float32)
def loudest(x, win):                                    # highest short-time rms
    c = np.cumsum(np.r_[0, (np.atleast_2d(x).astype(np.float64) ** 2).mean(0)]); w = min(int(win * SR), len(c) - 1); return np.sqrt((c[w:] - c[:-w]).max() / w) + 1e-9
def onsets(x, gap=0.12, floor=0.12, pre=0.004):         # moments where a hit begins
    e = np.sqrt(np.convolve(filt(x, 'highpass', 150) ** 2, np.ones(88) / 88, 'same'))[::22]; th = floor * np.percentile(e, 99.9); out, last = [], -9
    base = np.array([e[max(0, k - 40):max(1, k - 6)].min() for k in range(len(e))])
    for k in np.flatnonzero((e > th) & (e > 3 * base)):
        t = k * 22 / SR
        if t - last > gap: out.append(max(0, t - pre))
        last = t if t - last < 0.05 or t - last > gap else last
    return out
def tail(x, floor=0.012):                               # end of what can be heard
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); i = np.flatnonzero(e > floor * e.max()); return x[:min(len(x), i[-1] + int(.02 * SR))] if len(i) else x
def quiet(x, a, b, n=1024, depth=0.12):
    """Takes steady background noise out, using the seconds a to b as its measure (spectral gate). Only for close single sounds."""
    from scipy.signal import stft, istft
    f, t, N = stft(x[int(a * SR):int(b * SR)], SR, nperseg=n); N = np.sqrt((np.abs(N) ** 2).mean(1))[:, None]; f, t, X = stft(x, SR, nperseg=n); M = np.abs(X); g = np.clip(1 - 1.6 * N / (M + 1e-9), depth, 1); return istft(X * g, SR, nperseg=n)[1][:len(x)].astype(np.float32)
def save(name, x, loop=False):
    """Write float wav. A loop is written with 0.5 s of itself wrapped round both ends, so that any start inside the
    file plus exactly one period is seamless whatever delay the mp3 encoder and decoder add."""
    x = np.atleast_2d(x).astype(np.float32); pad = SR // 2
    if loop: x = np.concatenate([x[:, -pad:], x, x[:, :pad]], 1)
    os.makedirs(OUT, exist_ok=True); raw = x.T.tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'pcm_f32le', f'{OUT}/{name}.wav'], input=raw, check=True)
    print(f'{name:16s} {x.shape[1] / SR:6.2f} s  ch {x.shape[0]}  peak {np.abs(x).max():.2f}  rms {20 * np.log10(x.std() + 1e-9):.1f} dB', flush=True)
def add_wrap(buf, x, at):                              # add x into a circular buffer
    n = len(buf); at %= n
    while len(x): m = min(n - at, len(x)); buf[at:at + m] += x[:m]; x = x[m:]; at = 0
def add(buf, x, at):
    at = int(at)
    if at < 0: x = x[-at:]; at = 0
    m = min(len(buf) - at, len(x))
    if m > 0: buf[at:at + m] += x[:m]
def used(name): json.dump({k: sorted(v) for k, v in USED.items()}, open(f'{OUT}/used_{name}.json', 'w'))

THIRD = 1000 * 2 ** (np.arange(-13, 14) / 3)            # 50 Hz to 20 kHz
def bands(x):                                           # dB in each third of an octave
    n = 8192; from scipy.signal import welch; f, p = welch(x, SR, nperseg=min(n, len(x))); return np.array([10 * np.log10(p[(f >= b * .89) & (f < b * 1.123)].sum() + 1e-14) if ((f >= b * .89) & (f < b * 1.123)).any() else -140 for b in THIRD])
def match(x, want, how=0.7, limit=9, wrap=False):       # leans the tone of x towards a wanted spectrum
    have = bands(x); d = want - have; mid = (THIRD > 200) & (THIRD < 4000); d = np.clip((d - d[mid].mean()) * how, -limit, limit); d = np.convolve(np.pad(d, 1, 'edge'), [.25, .5, .25], 'valid')
    n = len(x) if wrap else len(x) + 8192; f = np.fft.rfftfreq(n, 1 / SR); return np.fft.irfft(np.fft.rfft(x, n) * db(np.interp(np.log2(np.maximum(f, 20)), np.log2(THIRD), d)), n)[:len(x)].astype(np.float32)
