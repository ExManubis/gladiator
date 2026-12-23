#!/usr/bin/env python3
"""One measure for every engine: sounds, vowel length, double consonants, stress, naturalness.

  score2.py DIR|files... [--best DIR] [--json out.json] [--redo] [--lines lines.txt]      (needs onnxruntime scipy numpy pyworld)

per    share of wrong sounds (phoneme recogniser against latin.py; near neighbours count as equal)
long   long : short vowel duration, phrase ends left out          gem  double : single consonant duration
stress share of words of 2+ syllables whose accented syllable is the most prominent one (pitch + loudness + length)
range  pitch movement in semitones (5-95 %)      mos  DNSMOS overall quality 1-5 (trained on phone calls: low for shouts)
Which take of a line is best is decided by 'total'. Results are kept in <take>.s2 (json).
"""
import argparse, glob, json, os, re, sys, unicodedata, wave
import numpy as np
from scipy.signal import resample_poly, stft

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from kit import HOME
from latin import transcribe
from score import SAME, VOW, Phones, acoustics, edit, norm_token
DNS = os.environ.get('DNSMOS', HOME + '/sig_bak_ovr.onnx')


def phones_of(text, register):
    """Expected sounds in order: c = class for the recogniser, k = v|c, nuc = syllable number of a vowel nucleus ..."""
    out, syl0 = [], 0
    for pi, p in enumerate(transcribe(text, register)['phrases']):
        for wi, w in enumerate(p['words']):
            for s in w['segments']:
                t = unicodedata.normalize('NFD', s['ipa']); t = re.sub('[ːʰ\u0303\u032f\u0361]', '', t); base = dict(
                    ipa=s['ipa'], kind=s['kind'][0], word=(pi, wi), syl=syl0 + s['syllable'], stressed=s['stressed'], long=bool(s['long']) or s['kind'] == 'vowel' and 'ː' in s['ipa'],
                    gem=False, ms=s['ms'], phrase=pi, nsyl=len(w['syllables']), cls=s['duration_class'], text=w['text'])
                if s['geminate'] and out and out[-1].get('half') and out[-1]['c'] == SAME.get(t[0], t[0]) and out[-1]['phrase'] == pi:
                    out[-1].update(gem=True, half=False, ms=out[-1]['ms'] + s['ms'], end_syl=syl0 + s['syllable']); continue
                for n, c in enumerate(t.replace('ʷ', 'w')):
                    c = SAME.get(c, c); e = dict(base, c=c, part=n)
                    if n: e['ms'] = 0 if e['kind'] == 'v' else 50
                    if n and e['kind'] == 'v' and False: pass
                    out.append(e)
                if s['geminate']: out[-1]['half'] = True
            syl0 += len(w['syllables'])
        k = max((i for i, e in enumerate(out) if e['kind'] == 'v' and e['phrase'] == pi), default=None)
        for e in out[k:] if k is not None else []: e['end'] = True
    return out


def flux(x, sr):
    n = int(.02 * sr); h = int(.005 * sr); f, t, S = stft(x, sr, nperseg=n, noverlap=n - h, nfft=max(1024, n), padded=False)
    a = np.abs(S[(f > 80) & (f < 7000)]); L = 20 * np.log10(a + 10 ** (-55 / 20) * a.max()); k = 3; F = np.zeros(L.shape[1])
    for i in range(k, L.shape[1] - k): F[i] = np.abs(L[:, i:i + k].mean(1) - L[:, i - k:i].mean(1)).mean()
    e = 10 * np.log10((a ** 2).sum(0) + 1e-12); return F, e - e.max()


def segment(ph, x, sr, exp, lp=None):
    """Start and end (s) of every expected sound: the recogniser says where each sound is, the strongest spectral change between two of them is the border."""
    y = resample_poly(x, 16000 // np.gcd(16000, sr), sr // np.gcd(16000, sr)) if sr != 16000 else x
    if lp is None: lp = ph.logp(y)
    F, en = flux(x, sr); on = np.where(en > -40)[0]; a0, a1 = on[0] * .005, on[-1] * .005; n = len(exp); st, en_ = np.zeros(n), np.zeros(n)
    ip = [e['phrase'] for e in exp]; P = ip[-1] + 1; q = np.append(en < -33, False); runs, s0 = [], None
    for i, v in enumerate(q):
        if v and s0 is None: s0 = i
        if not v and s0 is not None: runs.append((s0, i)); s0 = None
    gaps = sorted(sorted([r for r in runs if r[1] - r[0] >= 24 and r[0] * .005 > a0 + .05 and r[1] * .005 < a1 - .05], key=lambda r: r[0] - r[1])[:P - 1])
    cut = len(gaps) == P - 1; mid = []; fr = lambda t: int(round((t + .3) / .02))
    if cut:  # phrases are aligned one by one between the pauses
        edge = [a0] + [g[k] * .005 for g in gaps for k in (0, 1)] + [a1]
        for k in range(P):
            f0, f1 = max(0, fr(edge[2 * k]) - 3), min(len(lp), fr(edge[2 * k + 1]) + 4); part = [[e['c'], 0, ''] for e in exp if e['phrase'] == k]
            mid += [v + f0 for v in ph.align(lp[f0:f1], part)]
    else: mid = ph.align(lp, [[e['c'], 0, ''] for e in exp])
    mid = np.array(mid) * .02 - .3 + .0125
    for i in range(n):  # sounds the recogniser jumped over share the gap
        if np.isnan(mid[i]): mid[i] = np.nanmean([mid[i - 1] if i else a0, next((m for m in mid[i + 1:] if not np.isnan(m)), a1)])
    def border(lo, hi, last=None):
        i, j = int(max(lo, a0) / .005), int(hi / .005) + 1; w = F[i:j]
        return (lo + hi) / 2 if len(w) < 1 else (i + int(np.argmax(w))) * .005
    st[0] = a0
    for i in range(n - 1):
        A, B = exp[i], exp[i + 1]
        if A['phrase'] != B['phrase'] and cut: en_[i], st[i + 1] = (v * .005 for v in gaps[A['phrase']]); continue
        hi = min(mid[i + 1] + .06, (mid[i + 2] if i + 2 < n else a1)); b = border(max(mid[i + 1] - .03, st[i] + .02), max(hi, st[i] + .03)); en_[i] = st[i + 1] = b   # the recogniser fires near the start of a sound
    en_[-1] = a1; en_ = np.maximum(en_, st + .01)
    return st, en_, lp


def nuclei(exp, st, en):
    """One entry per syllable nucleus (a diphthong's two parts are one)."""
    d = {}
    for i, e in enumerate(exp):
        if e['kind'] == 'v': d.setdefault(e['syl'], []).append(i)
    return [dict(exp[ix[0]], i=ix, start=st[ix[0]], stop=en[ix[-1]], syl=s, end=exp[ix[0]].get('end', False)) for s, ix in sorted(d.items())]


def pitch(x, sr):
    if 'pkg_resources' not in sys.modules:  # pyworld asks setuptools for its own version number, nothing more
        import types
        q = types.ModuleType('pkg_resources'); q.get_distribution = lambda _: types.SimpleNamespace(version='0'); sys.modules['pkg_resources'] = q
    import pyworld as pw
    y = resample_poly(x, 1, max(1, sr // 16000)).astype(np.float64); r = sr // max(1, sr // 16000); f, t = pw.harvest(y, r, f0_floor=60, f0_ceil=600, frame_period=5); f = pw.stonemask(y, f, t, r)
    v = f[f > 0]
    if len(v) > 9:  # creak and octave slips are not melody
        c = np.median(v); f = np.where((f > c * .5) & (f < c * 2), f, 0)
    return f


def prominence(nu, f0, x, sr):
    """Per syllable: pitch peak (st), loudness peak (dB), length against what the sound needs without accent (log2). The accent is where the sum is highest."""
    h = int(.005 * sr); e = 10 * np.log10(np.convolve(x ** 2, np.ones(4 * h) / (4 * h), 'same')[::h] + 1e-10); v = f0[f0 > 0]; ref = np.median(v) if len(v) else 100
    for n in nu:
        a, b = int(n['start'] / .005), max(int(n['stop'] / .005), int(n['start'] / .005) + 3); p = f0[a:b]; p = p[p > 0]
        n['st'] = 12 * np.log2(np.percentile(p, 80) / ref) if len(p) > 1 else np.nan; n['db'] = float(e[a:b].max()) if len(e[a:b]) else -60.
        base = (190 if n['long'] or len(n['i']) > 1 else 90) * (1.45 if n['end'] else 1); n['len'] = float(np.log2((n['stop'] - n['start']) * 1000 / base))
    return nu


def stress(nu):
    hits = []
    for w in sorted({n['word'] for n in nu}):
        g = [n for n in nu if n['word'] == w]
        if len(g) < 2 or not any(n['stressed'] for n in g): continue
        f = np.array([n['st'] for n in g]); f = np.where(np.isnan(f), np.nanmin(f) if not np.isnan(f).all() else 0, f); t = np.array([n['start'] for n in g])
        s = (f + 3 * (t - t[0])) / 3 + np.array([n['db'] for n in g]) / 4 + np.array([n['len'] for n in g]) / .6   # +3 st/s: natural downdrift taken out
        k = int(np.argmax([n['stressed'] for n in g])); o = np.delete(s, k); hits.append(dict(word=g[0]['text'], ok=bool(s[k] >= o.max()), margin=float(s[k] - o.max()), n=len(g)))
    return hits


class Mos:
    def __init__(s):
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = 2; s.net = ort.InferenceSession(DNS, o, providers=['CPUExecutionProvider'])
    def __call__(s, y):
        n = int(9.01 * 16000); y = y / (np.abs(y).max() + 1e-9) * .6
        while len(y) < n: y = np.append(y, y)
        sig, bak, ovr = s.net.run(None, {s.net.get_inputs()[0].name: y[:n][None].astype(np.float32)})[0][0]
        return float(np.polyval([-.08397278, 1.22083953, .0052439], sig)), float(np.polyval([-.06766283, 1.11546468, .04602535], ovr))


def measure(x, sr, text, register, ph, mos=None, detail=False):
    exp = phones_of(text, register); st, en, lp = segment(ph, x, sr, exp); heard = ph.heard(lp); m = {}
    hs, es, own = [], [], []
    for c in (c for t in heard for c in norm_token(t)):
        if not hs or hs[-1] != c: hs.append(c)
    for i, e in enumerate(exp):
        if not es or es[-1] != e['c']: es.append(e['c']); own.append(e['word'])
    d, al = edit(es, hs); m['per'] = d / len(es); bad, tot, last = {}, {}, own[0]
    for i, j in al:
        if i is not None: last = own[i]; tot[last] = tot.get(last, 0) + 1
        if i is None or j is None or es[i] != hs[j]: bad[last] = bad.get(last, 0) + 1
    m['word_per'] = [round(bad.get(w, 0) / tot[w], 3) for w in sorted(tot)]; m['heard'] = ' '.join(heard)
    m['subs'] = [(es[i] if i is not None else '', hs[j] if j is not None else '') for i, j in al if i is None or j is None or es[i] != hs[j]]
    nu = prominence(nuclei(exp, st, en), pitch(x, sr), x, sr); D = lambda n: (n['stop'] - n['start']) * 1000
    L = [D(n) for n in nu if not n['end'] and (n['long'])]; S = [D(n) for n in nu if not n['end'] and not n['long'] and len(n['i']) == 1]
    dur = (en - st) * 1000; G = [min(dur[i], 300) for i, e in enumerate(exp) if e['gem'] and not e.get('end') and exp[i - 1]['phrase'] == e['phrase']]  # longer than that is a pause, not a sound
    C = [dur[i] for i, e in enumerate(exp) if e['kind'] == 'c' and not e['gem'] and not e.get('end') and 0 < i < len(exp) - 1 and exp[i - 1]['kind'] == exp[i + 1]['kind'] == 'v' and exp[i - 1]['phrase'] == e['phrase'] == exp[i + 1]['phrase']]
    med = lambda v: [round(float(q)) for q in v]
    m.update(L=med(L), S=med(S), G=med(G), C=med(C), long=float(np.mean(L) / np.mean(S)) if L and S else None, gem=float(np.mean(G) / np.mean(C)) if G and C else None)
    m['stress'] = stress(nu); m['hit'] = float(np.mean([h['ok'] for h in m['stress']])) if m['stress'] else None
    f = pitch(x, sr); f = f[f > 0]; m['f0'] = float(np.median(f)) if len(f) > 9 else 0; m['range'] = float(12 * np.log2(np.percentile(f, 95) / np.percentile(f, 5))) if len(f) > 9 else 0
    if mos: m['sig'], m['mos'] = mos(resample_poly(x, 16000 // np.gcd(16000, sr), sr // np.gcd(16000, sr)))
    ac = acoustics(x, sr); m['tilt'] = ac['tilt']; m['seconds'] = len(x) / sr
    m['faults'] = [n for n, b in (('clip', ac['clipped'] > 5), ('noise', ac['snr'] < 25), ('tail', ac['tail_db'] > -15)) if b]
    if detail: m['seg'] = [(e['ipa'], round(float(a), 3), round(float(b), 3)) for e, a, b in zip(exp, st, en)]
    return m


def total(m):
    return (1 - m['per'] - .5 * max(m['word_per'], default=0) * .3 + .25 * (min(m['long'], 2) - 1.5 if m['long'] else 0) + .15 * (min(m['gem'], 2) - 1.5 if m['gem'] else 0)
            + .3 * ((m['hit'] if m['hit'] is not None else .6) - .6) + .08 * (m.get('mos', 3) - 3) + .1 * min(m['range'] / 12, 1) - .3 * len(m['faults'])
            - .15 * max(0, (m['long'] or 0) - 2.6))  # twice as long is right, three times is a caricature


def read(f):
    with wave.open(f) as w: return np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, w.getnchannels()).mean(1) / 32768., w.getframerate()


def summary(name, ms):
    P = lambda k: [v for m in ms for v in m[k]]; r = lambda a, b: f'{np.mean(a) / np.mean(b):.2f}' if a and b else '-'
    h = [q['ok'] for m in ms for q in m['stress']]; w = [s for m in ms for s in m['subs']]
    return (f"{name:16} n={len(ms):3} per {np.mean([m['per'] for m in ms]):.3f} long {r(P('L'), P('S'))} gem {r(P('G'), P('C'))} stress {np.mean(h) if h else 0:.2f} ({len(h)}) "
            f"range {np.mean([m['range'] for m in ms]):.1f} st sig {np.mean([m.get('sig', 0) for m in ms]):.2f} mos {np.mean([m.get('mos', 0) for m in ms]):.2f} w>v {sum(s == ('w', 'v') for s in w)} s>z {sum(s == ('s', 'z') for s in w)} faults {sum(bool(m['faults']) for m in ms)}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('paths', nargs='+'); p.add_argument('--best', default=''); p.add_argument('--redo', action='store_true'); p.add_argument('--threads', type=int, default=4); p.add_argument('--phones', default=HOME + '/phones')
    p.add_argument('--lines', default='lines.txt'); p.add_argument('--name', default=''); p.add_argument('-q', action='store_true'); a = p.parse_args()
    fs = [f for q in a.paths for f in (sorted(glob.glob(q + '/*__*.wav')) if os.path.isdir(q) else [q])]; ref = {l.split('|')[0]: l.strip().split('|', 3) for l in open(a.lines, encoding='utf8') if l.strip()}
    ph = mos = None; rows = []
    for f in fs:
        i = os.path.basename(f).split('__')[0]; c = f[:-4] + '.s2'
        if os.path.exists(c) and not a.redo: m = json.load(open(c))
        else:
            if ph is None: ph, mos = Phones(a.phones, a.threads), Mos()
            x, sr = read(f); m = measure(x, sr, ref[i][3], ref[i][1], ph, mos)
            j = f[:-4] + '.json'
            if os.path.exists(j) and not json.load(open(j)).get('cut_ok', True): m['faults'].append('cut')
            json.dump(m, open(c, 'w'), ensure_ascii=False)
        m['total'] = total(m); rows.append((i, f, m))
    best = {}
    for i, f, m in rows:
        if i not in best or m['total'] > best[i][1]['total']: best[i] = (f, m)
    n = lambda v: '-' if v is None else f'{v:.2f}'
    if not a.q:
        for i, (f, m) in best.items(): print(f"  {i:8} {os.path.basename(f):26} per {m['per']:.2f} long {n(m['long'])} gem {n(m['gem'])} stress {n(m['hit'])} range {m['range']:.0f} mos {m['mos']:.1f} {','.join(m['faults'])} | {m['heard']}")
    print(summary(a.name + ' all', [m for *_, m in rows])); print(summary(a.name + ' best', [m for _, m in best.values()]))
    if a.best:
        import shutil; os.makedirs(a.best, exist_ok=True)
        for i, (f, _) in best.items(): shutil.copy(f, f'{a.best}/{i}.wav')


if __name__ == '__main__': main()
