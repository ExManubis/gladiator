# The finished crowd beside untouched recordings of real crowds: tone (thirds of an octave), and how the loudness moves at each rate.
import sys; from lib import *; from analyse import modulation
REAL = dict(crowd_murmur=[354057, 354058, 399070, 244947], crowd_excited=[397434, 369419, 214147, 130568], crowd_near=[121877, 424866, 267251, 222993], crowd_clap=[57587, 40719, 381357, 381361], cheer1=[400587, 365132, 430046], groan1=[324890], habet1=[324895])
raw = lambda i: load(f'{CLIPS}/{i}.wav'); lvl = lambda b: b - 10 * np.log10((10 ** (b[3:23] / 10)).sum()); from scipy.stats import kurtosis
for n, ids in REAL.items():
    y = load(f'{OUT}/{n}.wav', 2)[0]; R = [raw(i) for i in ids]; B = np.array([lvl(bands(x)) for x in R]); b = lvl(bands(y)); s = slice(4, 24); d = b[s] - np.clip(b[s], B[:, s].min(0), B[:, s].max(0))
    M = np.array([modulation(x) for x in R]); m = modulation(y); fl = lambda x: [float(np.exp(np.log(p := np.abs(np.fft.rfft(x[int(len(x) * .3):][:8192] * np.hanning(8192)))[40:900] ** 2 + 1e-14).mean()) / p.mean())][0]
    print(f'{n:14s} tone outside the range of the real ones: mean {np.abs(d).mean():.1f} dB, worst {d[np.abs(d).argmax()]:+.1f} dB at {THIRD[s][np.abs(d).argmax()]:.0f} Hz'); print('   loudness movement at .5 1 2 4 8 16 Hz: ours', ' '.join(f'{v:.2f}' for v in m), '| real', ' '.join(f'{a:.2f}-{b:.2f}' for a, b in zip(M.min(0), M.max(0))), f'| flatness ours {fl(y):.3f} real', ' '.join(f'{fl(x):.3f}' for x in R))
