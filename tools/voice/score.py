#!/usr/bin/env python3
"""Measure spoken Latin takes and pick the best of each line.

  score.py DIR [--best DIR/best] [--whisper small-dir] [--phones wav2vec2-dir] [--glob '*__*.wav']

Needs <take>.json next to <take>.wav (written by render.py) and: numpy scipy onnxruntime faster-whisper.
per = phoneme error rate against latin.py, cer = character error of a Latin speech recogniser, long = how much longer a long
vowel lasts than a short one (x), gem = the same for double consonants. tilt = level of 1-5 kHz against 50 Hz-1 kHz (dB; higher = more effort).
"""
import argparse, glob, json, os, re, shutil, unicodedata, wave
import numpy as np
from scipy.signal import resample_poly
from kit import HOME, latin_ipa, level

# coarse classes: the recogniser was trained on espeak labels of modern languages, so near neighbours count as equal
SAME = {'ɪ': 'i', 'ɛ': 'e', 'ɔ': 'o', 'ʊ': 'u', 'ʏ': 'y', 'ɫ': 'l', 'ɾ': 'r', 'ɹ': 'r', 'ʁ': 'r', 'ʀ': 'r', 'ɡ': 'g', 'ɐ': 'a', 'ɑ': 'a', 'æ': 'a', 'ʌ': 'a',
        'ə': 'e', 'ɜ': 'e', 'ɚ': 'e', 'ʋ': 'w', 'β': 'w', 'd̪': 'd', 't̪': 't', 's̪': 's', 'ɒ': 'o', 'ɵ': 'o', 'ɨ': 'i', 'ɯ': 'u', 'ʉ': 'u', 'ɬ': 'l', 'ç': 'h', 'ɦ': 'h', 'ʂ': 's'}
VOW = 'aeiouy'


def expected(text, register):
    """[[symbol, long, mark]] for the phone comparison."""
    s = unicodedata.normalize('NFD', latin_ipa(text, register)); out = []
    s = re.sub('[ˈˌ\u203f\u0303\u032f ]', '', s)
    for c in s + '|':
        if c == '|':  # the last vowel of a phrase and what follows it stretch into the pause: not used for lengths
            k = max((i for i, e in enumerate(out) if e[0] in VOW), default=0)
            for e in out[k:]: e[2] = 'end'
            continue
        if c == 'ː': out[-1][1] = True
        elif c == 'ʰ': out[-1][2] = 'asp'
        elif c == 'ʷ': out.append(['w', False, ''])
        else:
            c = SAME.get(c, c)
            if out and out[-1][0] == c and c not in VOW: out[-1][1] = True; out[-1][2] = 'gem'
            else: out.append([c, False, ''])
    return out


def norm_token(t):
    t = unicodedata.normalize('NFD', t); t = re.sub('[ˈˌː\u0303\u032f\u032aʲʰ.ˑ0-9]', '', t)
    return [SAME.get(c, c) for c in t]


def edit(a, b):
    """Edit distance plus the aligned pairs (index in a, index in b)."""
    D = np.zeros((len(a) + 1, len(b) + 1)); D[:, 0] = range(len(a) + 1); D[0] = range(len(b) + 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            D[i + 1, j + 1] = min(D[i, j] + (x != y), D[i, j + 1] + 1, D[i + 1, j] + 1)
    i, j, al = len(a), len(b), []
    while i or j:
        if i and j and D[i, j] == D[i - 1, j - 1] + (a[i - 1] != b[j - 1]): i -= 1; j -= 1; al.append((i, j))
        elif i and D[i, j] == D[i - 1, j] + 1: i -= 1; al.append((i, None))
        else: j -= 1; al.append((None, j))
    return D[-1, -1], al[::-1]


class Phones:
    def __init__(s, folder, threads):
        import onnxruntime as ort
        o = ort.SessionOptions(); o.intra_op_num_threads = threads
        s.net = ort.InferenceSession(os.path.join(folder, 'model_q4.onnx'), o, providers=['CPUExecutionProvider'])
        v = json.load(open(os.path.join(folder, 'vocab.json'), encoding='utf8')); s.id = {i: t for t, i in v.items()}
        s.blank = v['<pad>']; s.skip = {i for t, i in v.items() if t.startswith('<') or t == '|'}
        s.cls = {}
        for t, i in v.items():
            if i not in s.skip:
                for n, c in enumerate(norm_token(t)[:1]): s.cls.setdefault(c, []).append(i)

    def logp(s, x):
        x = np.pad(x, 4800); x = (x - x.mean()) / (x.std() + 1e-7)
        y = s.net.run(None, {s.net.get_inputs()[0].name: x[None].astype(np.float32)})[0][0]
        return y - np.logaddexp.reduce(y, 1, keepdims=True)

    def heard(s, lp):
        out, prev = [], None
        for i in lp.argmax(1):
            if i != prev and i not in s.skip: out.append(s.id[i])
            prev = i
        return out

    def align(s, lp, exp):
        """Viterbi of the expected phones; start frame (20 ms) of each."""
        states = [None]
        for e in exp: states += [e[0], None]
        em = np.stack([lp[:, s.blank] if c is None else (np.logaddexp.reduce(lp[:, s.cls[c]], 1) if c in s.cls else np.full(len(lp), -12.)) for c in states], 1)
        T, N = em.shape; D = np.full((T, N), -1e9); B = np.zeros((T, N), int); D[0, :2] = em[0, :2]
        for t in range(1, T):
            for n in range(N):
                c = [(D[t - 1, n], n)] + ([(D[t - 1, n - 1], n - 1)] if n else [])
                if n > 1 and states[n] is not None and states[n - 2] != states[n]: c.append((D[t - 1, n - 2], n - 2))
                D[t, n], B[t, n] = max(c); D[t, n] += em[t, n]
        n = N - 1 if D[-1, -1] >= D[-1, -2] else N - 2; path = [n]
        for t in range(T - 1, 0, -1): n = B[t, n]; path.append(n)
        path = np.array(path[::-1]); mid = []
        for k in range(len(exp)):
            f = np.where(path == 2 * k + 1)[0]; mid.append(float(f[0]) if len(f) else np.nan)
        return mid


def f0_track(x, sr):
    y = resample_poly(x, 1, max(1, sr // 11025)); r = sr / max(1, sr // 11025); n = int(.04 * r); out = []
    top = np.abs(y).max()
    for i in range(0, len(y) - 2 * n, int(.01 * r)):
        w = y[i:i + 2 * n]; w = w - w.mean()
        if np.abs(w).max() < .08 * top: continue
        f = np.fft.rfft(w * np.hanning(len(w)), 4 * n); ac = np.fft.irfft(np.abs(f) ** 2)
        wa = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(len(w)), 4 * n)) ** 2); lo, hi = int(r / 450), int(r / 60)
        q = ac[lo:hi] / (wa[lo:hi] + 1e-9) / (ac[0] / wa[0] + 1e-12); k = int(np.argmax(q > .9 * q.max()))
        while k + 1 < len(q) and q[k + 1] > q[k]: k += 1
        if q[k] > .55: out.append(r / (lo + k))
    return np.array(out)


def acoustics(x, sr):
    db = level(x, sr); S = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / sr)
    band = lambda a, b: 10 * np.log10(S[(f >= a) & (f < b)].sum() + 1e-12)
    p = f0_track(x, sr); p = p if len(p) > 5 else np.array([0., 0.])
    return dict(peak=float(np.abs(x).max()), clipped=int((np.abs(x) > .985).sum()), rms_db=float(db[db > db.max() - 25].mean()),
                snr=float(np.percentile(db, 95) - np.percentile(db, 3)), tail_db=float(db[-4:].max() - db.max()), start_db=float(db[0] - db.max()),
                f0=float(np.median(p)), f0_lo=float(np.percentile(p, 10)), f0_hi=float(np.percentile(p, 90)), tilt=float(band(1000, 5000) - band(50, 1000)))


def plain(t):
    t = ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if c.isalpha())
    for a, b in (('v', 'u'), ('j', 'i'), ('ph', 'f'), ('th', 't'), ('ch', 'c'), ('ae', 'e'), ('k', 'c'), ('y', 'i')): t = t.replace(a, b)
    return re.sub(r'(.)\1', r'\1', t)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('dir'); p.add_argument('--best', default=''); p.add_argument('--glob', default='*__*.wav'); p.add_argument('--threads', type=int, default=2)
    p.add_argument('--whisper', default=HOME + '/whisper-small'); p.add_argument('--phones', default=HOME + '/phones'); p.add_argument('--redo', action='store_true')
    a = p.parse_args(); ph = wh = None; rows = []
    for f in sorted(glob.glob(os.path.join(a.dir, a.glob))):
        j = f[:-4] + '.json'
        if not os.path.exists(j): continue
        m = json.load(open(j, encoding='utf8'))
        if 'score' not in m or a.redo:
            if ph is None:
                from faster_whisper import WhisperModel
                ph = Phones(a.phones, a.threads); wh = WhisperModel(a.whisper, device='cpu', compute_type='int8', cpu_threads=a.threads)
            with wave.open(f) as w: sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768.
            y = resample_poly(x, 160, 441) if sr == 44100 else x
            exp = expected(m['text'], m['register']); lp = ph.logp(y); heard = ph.heard(lp)
            hs = [c for t in heard for c in norm_token(t)]; es = [e[0] for e in exp]
            hs = [c for k, c in enumerate(hs) if not k or hs[k - 1] != c]; es2 = [c for k, c in enumerate(es) if not k or es[k - 1] != c]
            d, _ = edit(es2, hs); m['per'] = d / len(es2); m['heard'] = ' '.join(heard)
            st = ph.align(lp, exp); dur = [(st[k + 1] - st[k]) * 20 if k + 1 < len(st) else np.nan for k in range(len(st))]
            m['dur_ms'] = [[e[0], e[1], e[2], None if np.isnan(q) else q] for e, q in zip(exp, dur)]
            med = lambda sel: float(np.median(sel)) if sel else None
            ok = [(e, q) for e, q in zip(exp, dur) if not np.isnan(q) and e[2] != 'end']
            L, S = med([q for e, q in ok if e[0] in VOW and e[1]]), med([q for e, q in ok if e[0] in VOW and not e[1]])
            G, H = med([q for e, q in ok if e[2] == 'gem']), med([q for e, q in ok if e[0] not in VOW and e[2] != 'gem'])
            m['long'] = L / S if L and S else None; m['gem'] = G / H if G and H else None
            seg, _ = wh.transcribe(y.astype(np.float32), language='la', beam_size=3, condition_on_previous_text=False, without_timestamps=True)
            m['asr'] = ' '.join(s.text.strip() for s in seg); e = plain(m['text']); m['cer'] = edit(e, plain(m['asr']))[0] / len(e)
            m.update(acoustics(x, sr))
            faults = [n for n, bad in (('carrier', not m['cut_ok']), ('clip', m['clipped'] > 5), ('noise', m['snr'] < 30), ('tail', m['tail_db'] > -18), ('start', m['start_db'] > -8)) if bad]
            lo = m['long'] if m['long'] else 1.4
            m['faults'] = faults; m['score'] = 1 - m['per'] - .4 * min(m['cer'], 1) + .25 * min(lo - 1, .8) + .004 * (m['f0_hi'] - m['f0_lo'] > 40) * 20 - .3 * len(faults)
            json.dump(m, open(j, 'w'), ensure_ascii=False)
        rows.append((m, f))
    best = {}
    for m, f in rows:
        if m['id'] not in best or m['score'] > best[m['id']][0]['score']: best[m['id']] = (m, f)
    n = lambda v, d=2: '-' if v is None else f'{v:.{d}f}'
    for k in best:
        g = [m for m, _ in rows if m['id'] == k]; m, f = best[k]
        print(f"{k:7} n={len(g):2} per med {np.median([q['per'] for q in g]):.2f} best {m['per']:.2f} | cer {np.median([q['cer'] for q in g]):.2f}/{m['cer']:.2f} | long {n(m['long'])} gem {n(m['gem'])} | "
              f"{m['seconds']:.1f}s F0 {m['f0_lo']:.0f}-{m['f0']:.0f}-{m['f0_hi']:.0f} tilt {m['tilt']:.0f} rms {m['rms_db']:.0f} snr {m['snr']:.0f} {','.join(m['faults']) or 'clean'} | {os.path.basename(f)} | {m['asr']} | {m['heard']}")
        if a.best:
            os.makedirs(a.best, exist_ok=True); shutil.copy(f, os.path.join(a.best, k + '.wav'))
    if rows: print(f"all: per {np.mean([m['per'] for m, _ in rows]):.3f} cer {np.mean([m['cer'] for m, _ in rows]):.3f} long {np.mean([m['long'] for m, _ in rows if m['long']]):.2f} faults {sum(bool(m['faults']) for m, _ in rows)}/{len(rows)}")


if __name__ == '__main__':
    main()
