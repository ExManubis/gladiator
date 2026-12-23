# Numbers for sounds nobody has listened to: third-octave spectrum, modulation, loudness, seams, peaks.
# python analyse.py file ...   (wav or mp3). Prints one block per file.
import sys, os
from lib import *
BANDS = [63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000]
def third(x):
    X = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); return np.array([X[(f >= b * 2 ** (-1 / 6)) & (f < b * 2 ** (1 / 6))].sum() for b in BANDS])
def modulation(x):          # depth of the loudness envelope in octave bands of modulation rate, for the 500-2000 Hz band
    e = np.sqrt(np.maximum(1e-12, filt(filt(x, 'bandpass', (500, 2000)) ** 2, 'lowpass', 40)))[::441]; m = e.mean(); E = np.abs(np.fft.rfft(e - m)) ** 2 / len(e) ** 2 * 2; f = np.fft.rfftfreq(len(e), 0.01)
    return [np.sqrt(E[(f >= c / 1.41) & (f < c * 1.41)].sum()) / m for c in (0.5, 1, 2, 4, 8, 16)]
if __name__ == '__main__':
    for f in sys.argv[1:]:
        s = load(f, 2); x = s.mean(0); T = third(s[0]) + third(s[1]); T = 10 * np.log10(T / T.max() + 1e-9); k = np.corrcoef(s[0], s[1])[0, 1]; n = os.path.basename(f)
        cr = 20 * np.log10(np.abs(x).max() / x.std()); ku = ((x - x.mean()) ** 4).mean() / x.var() ** 2
        print(f'{n}: {len(x) / SR:.2f} s  peak {np.abs(s).max():.2f}  rms {20 * np.log10(s.std()):.1f}  crest {cr:.0f} dB  kurtosis {ku:.1f}  L/R corr {k:.2f}  peak band {BANDS[int(T.argmax())]} Hz')
        print('   3rd oct', ' '.join(f'{b}:{v:.0f}' for b, v in zip(BANDS, T))); print('   mod .5 1 2 4 8 16 Hz', ' '.join(f'{m:.2f}' for m in modulation(s[0])))
