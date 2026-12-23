# Trumpet, horns and water organ, from recordings of real instruments (Versilian Studios, CC0). Melodies are invented (grade S).
from lib import *
rng = np.random.default_rng(7)

def pitch(x):                                           # Hz, from the autocorrelation; the shortest period that explains the wave
    x = x - x.mean(); X = np.fft.rfft(x * np.hanning(len(x)), 1 << 18); ac = np.fft.irfft(np.abs(X) ** 2); a, b = int(SR / 1300), int(SR / 38); i = a + np.argmax(ac[a:b]); j = i
    for d in range(2, 9):
        q = round(i / d)
        if q > a and ac[max(a, q - 3):q + 4].max() > 0.93 * ac[i]: j = q - 3 + np.argmax(ac[q - 3:q + 4])
    p, q, r = ac[j - 1:j + 2]; return SR / (j + 0.5 * (p - r) / (p - 2 * q + r)), x.std()
class Brass:
    """Recorded notes of one player. Each wanted note takes the nearest recorded one and shifts it the rest of the way."""
    def __init__(s, pattern, tube, bright):
        s.tube, s.notes = tube, []
        for f in files(pattern):
            x = load(f); i = np.argmax(np.abs(x) > .04 * np.abs(x).max()); x = x[max(0, i - 500):]
            if len(x) < 1.2 * SR: continue
            f0, _ = pitch(x[int(.4 * SR):int(1.1 * SR)]); s.notes.append((f0, shelf(x / loudest(x, .3), 1400, bright), len(x) / SR))
        print(os.path.basename(pattern), 'recorded notes at', ' '.join(f'{n[0]:.0f}' for n in sorted(s.notes, key=lambda n: n[0])), 'Hz')
    def note(s, h, d, a, slur):
        f = s.tube * h; far = lambda n: abs(np.log2(n[0] / f)) + (9 if n[2] * n[0] / f < d + .15 else 0); q, x, _ = min(s.notes, key=far); r = f / q * 2 ** (rng.normal(0, 5) / 1200); s.moved = max(getattr(s, 'moved', 0), abs(12 * np.log2(r))); y = speed(x, r)
        n = int(d * SR); m = int(.09 * SR); y = y[int(.06 * SR) if slur else 0:][:n + m].copy(); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
        if slur: k = int(.04 * SR); y[:k] *= np.sin(np.linspace(0, np.pi / 2, k))
        t = np.arange(len(y)) / SR; swell = 1 - .12 * np.exp(-t / .5) + .05 * np.sin(2 * np.pi * .4 * t); return shelf(y * swell, 1600, (a - 1) * 14) * a       # softer notes are also duller
    def play(s, notes):                                 # (overtone or 0 for a rest, seconds, loudness, slurred)
        out = np.zeros(int((sum(n[1] for n in notes) + .5) * SR), np.float32); t = 0
        for h, d, a, slur in notes:
            if h: add(out, s.note(h, d, a, slur), int((t + (0 if slur else abs(rng.normal(0, .006)))) * SR))
            t += d
        return out

def organ_pipes():
    pipes = []
    for f in files(f"{VCSL}/Aerophones/Edge-blown Aerophones/Renaissance Organ/4'/*rr1.wav"):
        x = load(f); i = np.argmax(np.abs(x) > .06 * np.abs(x).max()); x = x[max(0, i - 900):]; f0, _ = pitch(x[:int(1.6 * SR)]); pipes.append((f0, x / loudest(x, .5)))
    print('organ pipes at', ' '.join(f'{p[0]:.0f}' for p in sorted(pipes, key=lambda q: q[0]))); return pipes
def organ(pipes, notes, total):
    """notes: (start, seconds, frequency, loudness). Two ranks, an octave apart, as in the Aquincum organ's several rows."""
    out = np.zeros(int((total + 1.2) * SR), np.float32)
    for t, d, f, a in notes:
        for mul, g in ((1, 1), (2, .42)):
            q, x = min(pipes, key=lambda p: abs(np.log2(p[0] / (f * mul)))); y = speed(x, f * mul / q * 2 ** (rng.normal(0, 3) / 1200)); n = int(d * SR)
            if len(y) < n + 4000: n = len(y) - 4000
            y = y[:n + int(.08 * SR)].copy(); y[n:] *= np.linspace(1, 0, len(y) - n) ** 2; add(out, y * g * a, int((t + abs(rng.normal(0, .008))) * SR))
    return out

if __name__ == '__main__':
    B = f'{VSCO}/Brass'; put = lambda n, x, r=-17: save(n, fade(softclip(np.asarray(x, np.float32) * db(r) / loudest(x, .5), .8), .003, .25))
    # Tuba: a straight tube of 1.31 m sounds the overtones of about 131 Hz; 3 to 5 are 393, 524 and 655 Hz. Cornu: 3.3 m, in G, overtones of 49 Hz.
    tuba = Brass(f'{B}/Trumpet/sus/*_v3_rr1.wav', 131, 2); corn = Brass(f'{B}/F Horn/sus/*_v[34]_1.wav', 49, 5)
    put('tuba1', tuba.play([(3, .24, .85, 0), (0, .06, 0, 0), (3, .22, .85, 0), (0, .05, 0, 0), (4, .95, 1, 0), (0, .2, 0, 0), (3, .2, .85, 0), (4, .22, .9, 0), (5, 1.7, 1, 1)]))
    put('tuba2', tuba.play([(4, .8, 1, 0), (0, .12, 0, 0), (3, .5, .85, 0), (0, .1, 0, 0), (4, .18, .9, 0), (0, .05, 0, 0), (4, .18, .9, 0), (0, .05, 0, 0), (4, 1.5, 1, 0)]))
    put('tuba3', tuba.play([(3, .16, .85, 0), (0, .04, 0, 0), (3, .16, .85, 0), (0, .04, 0, 0), (3, .16, .9, 0), (0, .04, 0, 0), (5, 1.2, 1, 0), (0, .1, 0, 0), (4, .3, .9, 0), (3, 1.5, .95, 1)]))
    def both(a, b, late): n = max(len(a), len(b)) + int(late * SR); m = np.zeros(n, np.float32); m[:len(a)] += a; add(m, .8 * speed(b, 1.003), late * SR); return m
    put('cornua', both(corn.play([(4, .5, .85, 0), (0, .07, 0, 0), (4, .3, .85, 0), (5, .3, .9, 1), (6, 1.3, 1, 1), (0, .3, 0, 0), (6, .45, .9, 0), (5, .45, .9, 1), (4, 1.6, 1, 1)]), corn.play([(3, .5, .85, 0), (0, .09, 0, 0), (3, .3, .85, 0), (4, .3, .85, 1), (4, 1.3, 1, 0), (0, .32, 0, 0), (4, .45, .9, 0), (3, .45, .9, 1), (3, 1.55, 1, 0)]), .021))
    m = both(corn.play([(4, 1.1, .9, 0), (0, .1, 0, 0), (4, .5, .9, 0), (6, 1.2, 1, 1), (0, .15, 0, 0), (5, .7, .9, 0), (6, 2.2, 1, 1)]), corn.play([(3, 1.1, .9, 0), (0, .1, 0, 0), (3, .5, .9, 0), (4, 1.2, 1, 1), (0, .15, 0, 0), (4, .7, .9, 0), (4, 2.2, 1, 0)]), .016)
    tuba.tube = 49 * 8 / 3; add(m, .8 * tuba.play([(3, .3, .85, 0), (0, .06, 0, 0), (3, .3, .85, 0), (0, .06, 0, 0), (3, 1.1, 1, 0)]), 3.75 * SR); put('band', m)      # tuned to the horns
    print('brass moved by at most', round(tuba.moved, 1), 'and', round(corn.moved, 1), 'semitones')
    P = organ_pipes(); base = 196
    # Greek diatonic by pure fifths and fourths, from G: G A Bb C D Eb F G
    S = {k: base * v for k, v in dict(D0=3 / 4, F0=8 / 9, G=1, A=9 / 8, B=32 / 27, C=4 / 3, D=3 / 2, E=128 / 81, F=16 / 9, g=2, a=9 / 4).items()}
    def tune(line, drone, beat, acc=1): 
        t, out = 0, []
        for n, d in line: 
            if n: out.append((t, d * beat * .93, S[n], .8)); 
            t += d * beat
        for at, d, n in drone: out.append((at * beat, d * beat * .98, S[n], .55))
        return organ(P, out, t)
    put('organ1', tune([('G', 1), ('A', .5), ('B', .5), ('C', 1), ('D', 1.5), ('C', .5), ('B', 1), ('A', 1), ('B', .5), ('A', .5), ('G', 2), ('D', 1), ('E', .5), ('D', .5), ('C', 1), ('B', 1), ('A', .5), ('B', .5), ('C', .5), ('A', .5), ('G', 3)], [(0, 8.2, 'G'), (8.2, 4, 'D0'), (12.4, 6, 'G')], .46), -19)
    put('organ2', tune([('D', .5), ('D', .5), ('C', .5), ('D', .5), ('F', 1), ('D', 1), ('C', .5), ('B', .5), ('C', .5), ('D', .5), ('A', 2), ('g', .5), ('F', .5), ('D', 1), ('C', .5), ('D', .5), ('B', .5), ('A', .5), ('G', 2.5)], [(0, 6, 'G'), (6, 2, 'A'), (8, 6.5, 'G')], .4), -19)
