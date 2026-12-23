#!/usr/bin/env python3
"""Small repairs of a spoken Latin take: lengths of vowels and double consonants, and the accent. Works on the wave itself (pitch-synchronous
overlap-add), so untouched parts stay sample for sample what they were.

  repair.py in.wav out.wav --text "Pugnāte!" [--register formal]        or import fix()

Limits: time 0.6-1.7 x (silent closures of stops up to 3 x), pitch +2 semitones, loudness +3 dB. A repair is kept only if the measures of
score2.py improve and the predicted quality does not fall by more than 0.15.
"""
import argparse, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score2 as S
from kit import HOME


def marks(x, sr, f0):
    """Pitch marks: one per period where voiced (kept in step by correlation), every 5 ms elsewhere."""
    out, t = [0], 0; f = lambda t: f0[min(int(t / sr / .005), len(f0) - 1)]
    while t < len(x) - 1:
        v = f(t); T = int(sr / v) if v > 0 else int(.005 * sr); n = t + T
        if v > 0 and f(n) > 0 and t > T and n + 2 * T < len(x):
            a = x[t - T // 2:t + T // 2]; w = max(2, T // 8); c = [np.dot(a, x[n + d - T // 2:n + d - T // 2 + len(a)]) for d in range(-w, w + 1)]; n += int(np.argmax(c)) - w
        out.append(n); t = n
    return np.array(out[:-1])


def psola(x, sr, f0, edits, bends=()):
    """edits: (start, stop, ratio) in s, in order, not overlapping; bends: (start, stop, semitones, dB) with soft edges."""
    g = np.zeros(len(x)); b = np.zeros(len(x))
    for s0, s1, st, db in bends:
        i0, i1 = max(0, int((s0 - .03) * sr)), min(len(x), int((s1 + .03) * sr)); w = np.ones(i1 - i0); r = min(int(.04 * sr), len(w) // 2); w[:r] = np.sin(np.linspace(0, np.pi / 2, r)) ** 2; w[len(w) - r:] = w[:r][::-1]
        b[i0:i1] += st * w; g[i0:i1] += db * w
    x = x * 10 ** (g / 20); m = marks(x, sr, f0); k = np.ones(len(x))
    for s0, s1, q in edits: k[int(s0 * sr):int(s1 * sr)] = q
    warp = np.concatenate([[0], np.cumsum(k)]); N = int(warp[-1]); y = np.zeros(N + sr); W = np.zeros(N + sr); at = np.interp(np.arange(N + 1), warp, np.arange(len(warp)))
    t = 0.; last = -1; per = np.diff(np.append(m, len(x)))
    while t < N:
        u = at[int(t)]; j = int(np.searchsorted(m, u)); j = min(j, len(m) - 1); j = j - 1 if j and abs(m[j - 1] - u) < abs(m[j] - u) else j
        T = int(per[j]); L = int(per[j - 1]) if j else T; a = max(0, m[j] - L); c = min(len(x), m[j] + T); w = np.concatenate([np.linspace(0, 1, m[j] - a, endpoint=False), np.linspace(1, 0, c - m[j], endpoint=False)])
        w = .5 - .5 * np.cos(np.pi * w); s = x[a:c] * w; o = int(round(t)) - (m[j] - a); z = max(0, -o); y[o + z:o + len(s)] += s[z:]; W[o + z:o + len(s)] += w[z:]
        v = f0[min(int(m[j] / sr / .005), len(f0) - 1)] > 0; t += max(16, T / 2 ** (b[min(m[j], len(x) - 1)] / 12) if v else T)
    return (y / np.maximum(W, .3))[:N]


def plan(exp, st, en, nu, x, sr, hits, force=1.):
    dur = en - st; edits, notes = [], []; h = int(.005 * sr); e = 10 * np.log10(np.convolve(x ** 2, np.ones(2 * h) / (2 * h), 'same')[::h] + 1e-10); top = np.percentile(e, 98)
    s0 = np.median([(n['stop'] - n['start']) / (1.9 if n['long'] or len(n['i']) > 1 else 1) for n in nu if not n['end']] or [.1]); s0 = np.clip(s0, .06, .12)
    for n in nu:
        d = n['stop'] - n['start']; q = 1.
        if len(n['i']) > 1: continue
        if n['long'] and d < 1.8 * s0: q = min(1.7, 1.9 * s0 / d)
        elif not n['long'] and not n['end'] and d > 1.3 * s0: q = max(.6, 1.1 * s0 / d)
        if abs(q - 1) > .08: a = .12 * d; edits.append((n['start'] + a, n['stop'] - a, 1 + (q - 1) / .76 if q > 1 else max(.5, 1 + (q - 1) / .76))); notes.append((n['ipa'], round(q, 2)))
    cs = [dur[i] for i, c in enumerate(exp) if c['kind'] == 'c' and not c['gem'] and c['part'] == 0 and not c.get('end')]; c0 = np.clip(np.median(cs) if cs else .08, .06, .11)
    for i, c in enumerate(exp):
        if not c['gem'] or c.get('end') and i == len(exp) - 1: continue
        want = 1.9 * c0
        if dur[i] >= want: continue
        a, b = st[i], en[i]; mx = 1.7
        if c['c'] in 'pbtdkg':  # the closure: the quietest stretch of the sound
            k = np.arange(int(a / .005), max(int(b / .005), int(a / .005) + 2)); q = k[e[k] < min(top - 18, e[k].min() + 9)]
            if len(q) > 2: a, b = q[0] * .005, q[-1] * .005; mx = 3.
        else: a, b = a + .2 * (b - a), b - .2 * (b - a)
        q = min(mx, 1 + (want - dur[i]) / max(b - a, .01)); edits.append((a, b, q)); notes.append((c['ipa'] * 2, round(q, 2)))
    bends = []; bad = {t['word']: -t['margin'] for t in hits if t['margin'] < .3}
    for n in nu:
        if n['text'] in bad and n['nsyl'] > 1:
            k = min(1., .5 + bad[n['text']] / 3) * force
            if n['stressed']: bends.append((n['start'], n['stop'], 2 * k, 3 * k)); notes.append((n['text'], 'accent'))
            else: bends.append((n['start'], n['stop'], -1 * k, -2 * k))
    ed, last = [], 0
    for a, b, q in sorted(edits):
        a = max(a, last)
        if b - a > .012: ed.append((a, b, q)); last = b
    return ed, bends, notes


def fix(x, sr, text, register, ph, mos, m0=None):
    """(wave, measures, notes). Tries the full repair, then lengths only; keeps the best that passes."""
    m0 = m0 or S.measure(x, sr, text, register, ph, mos); exp = S.phones_of(text, register); st, en, _ = S.segment(ph, x, sr, exp); f0 = S.pitch(x, sr)
    nu = S.prominence(S.nuclei(exp, st, en), f0, x, sr); ed, be, no = plan(exp, st, en, nu, x, sr, S.stress(nu)); best = (S.total(m0), x, m0, [])
    for e, b in ((ed, be), (ed, []), ([], be)):
        if not e and not b: continue
        y = psola(x, sr, f0, e, b); y = y / max(1, np.abs(y).max() / .97); m = S.measure(y, sr, text, register, ph, mos); m['faults'] += [f for f in m0['faults'] if f == 'cut']
        if m['mos'] > m0['mos'] - .15 and m['per'] <= m0['per'] + .02 and S.total(m) > best[0]: best = (S.total(m), y, m, no)
    return best[1:]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument('src'); p.add_argument('dst'); p.add_argument('--text', required=True); p.add_argument('--register', default='formal')
    a = p.parse_args(); x, sr = S.read(a.src); from kit import save
    y, m, notes = fix(x, sr, a.text, a.register, S.Phones(HOME + '/phones', 4), S.Mos()); save(a.dst, y, sr); print(notes, S.summary('after', [m]))


if __name__ == '__main__': main()
