#!/usr/bin/env python3
"""All spoken Latin of the game: Qwen3-TTS (Apache-2.0) reading classical Latin in Italian-style spelling, in invented voices.

  OMP_WAIT_POLICY=PASSIVE python render.py --script script.json --out DIR [--n 4] [--only id,id*] [--shard i/k] [--resume]

Each speaker is cloned from one invented reference clip (REFS: <voice>.flac + .txt, see design_voices.py), so he stays the same man in every
line. Every line is spoken n times, each time in another spelling (STYLES); score2.py hears the sounds, lengths and accents and the best takes
are kept: 2 per line, 3 where the cue is 'often', for a crowd the best of every throat, for 'voices' the best 2 of every man. A line whose
takes are all weak is tried once more, every word in the spelling that worked best. repair.py may mend a take, but only by small steps.
Writes <id>__<n>.wav (24 kHz mono, dry, trimmed) and <id>.json (scores; its presence means done, so stop and start again at will with
--resume); lines with no usable take go to weak.jsonl and get no wav. --takes-all keeps everything (tests).
"""
import argparse, fnmatch, json, os, re, sys, time, types, unicodedata, zlib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]; 
import numpy as np
from kit import HOME
REFS, SPK = os.path.join(HERE, 'refs'), HOME + '/resnet34.onnx'
THROATS = ['crowd%d' % i for i in range(1, 9)]
ORDER = ['ref.', 'crowd.', 'train.good', 'train.again', 'train.wrong', 'train.hit', 'train.washit', 'train.done', 'train.apart', 'foe.', 'herald.', 'gate.', 'editor.', 'career.', 'train.']
VOW = 'aeiouyɛɪɔʊʏ'
# w: how V is written; s: s between vowels; long: long vowels doubled; gn; h; k before e, i; ALL in the Italian of the model
STYLES = [dict(w='u', s='s', long=1, gn='ngn', h='h', k='k'), dict(w='w', s='ss', long=1, gn='nghn', h='h', k='k'), dict(w='u', s='ss', long=0, gn='ngn', h='kh', k='ch'), dict(w='w', s='s', long=1, gn='nn', h='hh', k='ch'),
          dict(w='ou', s='ss', long=1, gn='ng-n', h='h', k='k'), dict(w='w', s='s', long=0, gn='nghn', h='h', k='k')]


def spell(w, o):
    """One IPA word of latin.py -> letters."""
    w = unicodedata.normalize('NFD', w).replace('ʰ', '').replace('.', ''); w = re.sub('([aeiouɛɪɔʊ])\u0303ː?(?=ˈ?[tdn])', r'\1n', w); w = re.sub('([aeiouɛɪɔʊ])\u0303ː?(?=ˈ?[sf])', r'\1ːn', w); w = re.sub('\u0303ː?', '', w)
    w = w.replace('ae\u032f', 'aI').replace('oe\u032f', 'oI').replace('u\u032f', 'U').replace('\u032f', '').replace('kʷ', 'Q').replace('ɡʷ', 'ɡw'); i0 = w.find('ˈ'); n0 = len(re.findall(f'[{VOW}]', w[:max(i0, 0)])); w = re.sub('[ˈˌ]', '', w)
    total = len(re.findall(f'[{VOW}]', w)); n = 0; out = ''; M = {'ɛ': 'e', 'ɪ': 'i', 'ɔ': 'o', 'ʊ': 'u', 'ʏ': 'i', 'y': 'i', 'ɫ': 'l', 'ɾ': 'r', 'ɡ': 'g', 'β': o['w'], 'w': o['w'], 'I': 'i', 'U': 'u', 'h': o['h'], 'j': 'i', 'Q': 'qu'}; w = w.replace('QQ', 'kQ')
    w = w.replace('ŋn', 'N')
    for i, c in enumerate(w):
        nx, pv = w[i + 1:i + 2], w[i - 1:i]; l = M.get(c, c)
        if c == 'ː':
            if o['long'] and out: out += unicodedata.normalize('NFD', out[-1])[0]
            continue
        if c in VOW:
            if i0 >= 0 and total > 1 and n == n0: l = unicodedata.normalize('NFC', l + '\u0300')
            n += 1
        elif c == 's' and pv and nx and pv in VOW + 'ː' and nx in VOW: l = o['s']
        elif c == 'k' and nx and nx in 'eiɛɪyʏ': l = 'k' if pv == 'k' else o['k']
        elif c == 'ɡ' and nx and nx in 'eiɛɪyʏ': l = 'gh'
        elif c == 'ŋ': l = 'n'
        elif c == 'N': l = o['gn']
        out += l
    return out


def words(l):
    from latin import transcribe
    return [[w['ipa'] if not w.get('joined_to_previous') else '\u203f' + w['ipa'] for w in p['words']] for p in transcribe(l['text'], l['register'])['phrases']]


def compose(l, ch):
    """ch: one style, or a style for each word."""
    ends = re.findall(r'[.,!?;:]+', l['text']); out, k = [], 0
    for i, p in enumerate(words(l)):
        ws = []
        for w in p: ws.append(spell(w.replace('\u203f', ''), STYLES[ch if isinstance(ch, int) else ch[min(k, len(ch) - 1)]])); k += 1
        out.append(' '.join(ws) + (ends[i] if i < len(ends) else ''))
    s = ' '.join(out).replace(':', ','); s = re.sub(r'(^|[.!?] )(\w)', lambda m: m[1] + m[2].upper(), s); return re.sub(',$', '.', s) if s[-1:] in ',.!?' else s + '.'


class Spk:
    """Speaker embedding (Wespeaker ResNet34, only for measuring)."""
    def __init__(s):
        import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = 2; s.net = ort.InferenceSession(SPK, o, providers=['CPUExecutionProvider'])
    def __call__(s, x, sr):
        import torch, torchaudio; from scipy.signal import resample_poly
        y = resample_poly(x, 2, 3) if sr == 24000 else x; y = np.tile(y, int(np.ceil(16000 * 1.5 / len(y)))) if len(y) < 24000 else y
        f = torchaudio.compliance.kaldi.fbank(torch.tensor(y[None].astype('f4')) * 32768, num_mel_bins=80, frame_length=25, frame_shift=10, sample_frequency=16000, window_type='hamming'); f = f - f.mean(0)
        e = s.net.run(None, {s.net.get_inputs()[0].name: f.numpy()[None]})[0][0]; return e / np.linalg.norm(e)


class Voice:
    """Base model with one stored clone prompt per speaker."""
    def __init__(s, threads):
        import torch, transformers, qwen_fast as Q; transformers.logging.set_verbosity_error()
        s.t = torch; s.m = Q.load(Q.BASE, threads); s.p = {}; s.dec = s.m.model.speech_tokenizer; import gc; gc.collect(); s.tg = s.td = 0
    def prompt(s, v):
        if v not in s.p: s.p[v] = s.m.create_voice_clone_prompt(ref_audio=f'{REFS}/{v}.flac', ref_text=open(f'{REFS}/{v}.txt').read().strip())[0]
        return s.p[v]
    def say(s, jobs, seed, temperature=.8):
        """jobs: [(voice, text)] -> [(samples, finished)]. Only the last quarter second of the reference goes through the decoder again."""
        m, P = s.m, [s.prompt(v) for v, _ in jobs]; s.t.manual_seed(seed); mx = int(18 + max(len(t) for _, t in jobs) * 1.7)
        ids = m._tokenize_texts([m._build_assistant_text(t) for _, t in jobs]); rid = [m._tokenize_texts([m._build_ref_text(p.ref_text)])[0] for p in P]
        t0 = time.time()
        with s.t.inference_mode(): codes, _ = m.model.generate(input_ids=ids, ref_ids=rid, voice_clone_prompt=m._prompt_items_to_voice_clone_prompt(P), languages=['Italian'] * len(jobs), non_streaming_mode=True, max_new_tokens=mx, temperature=temperature, top_k=50, top_p=1., subtalker_dosample=True, subtalker_top_k=50, subtalker_temperature=.9, repetition_penalty=1.05)
        t1 = time.time(); s.tg += t1 - t0; c0 = 4; ix = sorted(range(len(jobs)), key=lambda i: len(codes[i])); out = [None] * len(jobs)
        for a in range(0, len(ix), 8):
            g = ix[a:a + 8]; w, sr = s.dec.decode([{'audio_codes': s.t.cat([P[i].ref_code[-c0:].to(codes[i].device), codes[i]])} for i in g])
            for i, x in zip(g, w): out[i] = (np.asarray(x[c0 * 1920:], 'f8'), len(codes[i]) < mx - 1 and len(codes[i]) > 1)
        s.td += time.time() - t1; return out


def tidy(x, sr=24000):
    """Silence off both ends (60 ms before, 120 ms after), soft edges, one loudness."""
    n = sr // 100; db = 20 * np.log10(np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, 1)) + 1e-6) if len(x) >= n else np.array([])
    if not len(db) or db.max() < -50: return None
    on = np.flatnonzero(db > db.max() - 38); a, b = max(0, on[0] * n - int(.06 * sr)), min(len(x), (on[-1] + 1) * n + int(.12 * sr)); early = on[0] * n < .01 * sr and db[0] > db.max() - 15; y = x[a:b].copy()
    k = min(int(.008 * sr), len(y) // 4); y[:k] *= np.linspace(0, 1, k); k = min(int(.04 * sr), len(y) // 4); y[-k:] *= np.linspace(1, 0, k); L = db[db > db.max() - 25]
    y *= 10 ** ((-20 - 10 * np.log10(np.mean(10 ** (L / 10)))) / 20); return y * min(1, .89 / np.abs(y).max()), early


_S = {}
def _init():
    q = types.ModuleType('pkg_resources'); q.get_distribution = lambda _: types.SimpleNamespace(version='0'); sys.modules['pkg_resources'] = q
    import score2 as S, repair as R; _S.update(S=S, R=R, ph=S.Phones(HOME + '/phones', 1), mos=S.Mos(), spk=Spk(), cent={}); import torch; torch.set_num_threads(1)


def same(x, voice):
    if voice not in _S['cent']: import soundfile as sf; y, sr = sf.read(f'{REFS}/{voice}.flac', dtype='float32'); _S['cent'][voice] = _S['spk'](y, sr)
    return float(_S['spk'](x, 24000) @ _S['cent'][voice])


def judge(q):
    """One take -> measures. Runs in a helper process."""
    x, ok, text, reg, voice = q; S = _S['S']
    t = tidy(x)
    if t is None: return None
    x, early = t
    try: m = S.measure(x, 24000, text, reg, _S['ph'], _S['mos'])
    except Exception as e: return None
    m['same'] = same(x, voice); m['voice'] = voice; m['faults'] += ([] if ok else ['endless']) + (['early'] if early else []) + (['voice'] if m['same'] < .38 else [])
    want = sum(e['ms'] for e in S.phones_of(text, reg)) / 1000
    if m['seconds'] > 2.6 * want + 1.6 or m['seconds'] < .4 * want: m['faults'].append('pace')
    m['total'] = S.total(m) - .6 * m['per'] + .4 * min(0, m['same'] - .6); return x, m


def mend(q):
    x, m, text, reg = q
    try: y, m2, notes = _S['R'].fix(x, 24000, text, reg, _S['ph'], _S['mos'], dict(m))
    except Exception: return x, m
    if not notes or _S['S'].total(m2) < _S['S'].total(m) + .06 or any(not isinstance(k, str) and not .7 <= float(k) <= 1.45 for _, k in notes): return x, m   # in doubt the take stays as it was spoken
    m2 = dict(m, **{k: m2[k] for k in m2 if k != 'faults'}, faults=[f for f in m['faults'] if f not in m2['faults']] + m2['faults'], repair=[str(a) + ' ' + str(b) for a, b in notes]); m2['same'] = same(y, m['voice']); m2['total'] = _S['S'].total(m2) - .6 * m2['per'] + .4 * min(0, m2['same'] - .6); return y, m2


def good(m): return m['per'] <= .34 and not set(m['faults']) & {'endless', 'voice', 'pace', 'early', 'clip'}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument('--script', required=True); p.add_argument('--out', required=True); p.add_argument('--n', type=int, default=4); p.add_argument('--only', default='')
    p.add_argument('--first', default='', help='ids to do before all others'); p.add_argument('--shard', default='0/1'); p.add_argument('--resume', action='store_true'); p.add_argument('--batch', type=int, default=32); p.add_argument('--threads', type=int, default=4); p.add_argument('--no-repair', action='store_true'); p.add_argument('--takes-all', action='store_true'); p.add_argument('--seed', type=int, default=1); a = p.parse_args()
    from concurrent.futures import ProcessPoolExecutor; import multiprocessing as mp, soundfile as sf
    os.makedirs(a.out, exist_ok=True); D = json.load(open(a.script, encoding='utf8')); si, sk = map(int, a.shard.split('/')); L = []
    for l in D['lines']:
        if a.only and not any(fnmatch.fnmatch(l['id'], o) for o in a.only.split(',')): continue
        vs = l.get('voices') or [l['voice']]; vs = THROATS if vs == ['crowd'] else vs
        L.append(dict(id=l['id'], register=l.get('register', 'formal'), text=l.get('say') or l['la'], voices=vs, crowd=vs is THROATS, keep=3 if D.get('cues', {}).get(l.get('cue'), {}).get('often') else 2, pr=-1 if l['id'] in a.first.split(',') else min([i for i, o in enumerate(ORDER) if (l['id'] + '.').startswith(o)], default=99)))
    L.sort(key=lambda l: (l['pr'], len(l['text']))); L = L[si::sk]; miss = {v for l in L for v in l['voices'] if not os.path.exists(f'{REFS}/{v}.flac')}
    if miss: sys.exit(f'no reference for {miss}')
    if a.resume: L = [l for l in L if not os.path.exists(f"{a.out}/{l['id']}.json")]
    if not L: return print('nothing to do')
    ex = ProcessPoolExecutor(3, mp_context=mp.get_context('spawn'), initializer=_init); V = Voice(a.threads); t0 = time.time(); secs = 0; done = 0
    def round_(todo):
        """todo: [(line, voice, choice)] -> results; similar lengths go together, so nobody waits for a long one."""
        nonlocal secs; J = sorted(((l, v, c, compose(l, c)) for l, v, c in todo), key=lambda q: len(q[3])); R = []
        for i in range(0, len(J), a.batch):
            g = J[i:i + a.batch]; w = V.say([(v, t) for _, v, _, t in g], zlib.crc32(f"{a.seed}{g[0][0]['id']}{i}{g[0][3]}".encode()) % 2 ** 31); secs += sum(len(x) for x, _ in w) / 24000
            R += [(l, c, t, ex.submit(judge, (x, ok, l['text'], l['register'], v))) for (l, v, c, t), (x, ok) in zip(g, w)]
        return [(l, c, t, f.result()) for l, c, t, f in R if f.result()]
    i = 0
    while i < len(L):
        G, k = [], 0; pr = L[i]['pr']
        while i < len(L) and (not G or k + len(L[i]['voices']) * (2 if L[i]['crowd'] else a.n) <= (3 if pr >= 0 else 9) * a.batch and (L[i]['pr'] < 0) == (pr < 0)): G.append(L[i]); k += len(L[i]['voices']) * (2 if L[i]['crowd'] else a.n); i += 1
        todo = []
        for l in G:
            for vi, v in enumerate(l['voices']): todo += [(l, v, (j + vi) % len(STYLES)) for j in range(2 if l['crowd'] else a.n)]
        P = {l['id']: [] for l in G}
        for l, c, t, (x, m) in round_(todo): P[l['id']].append((x, dict(m, style=c, sent=t)))
        again = []
        for l in G:  # weak: each word in its best spelling so far, and the styles not yet heard
            nw = sum(map(len, words(l))); ch = []
            for w in range(nw):
                s = {}; [s.setdefault(m['style'], []).append(m['word_per'][w]) for _, m in P[l['id']] if w < len(m['word_per'])]; ch.append(min(s, key=lambda c: np.mean(s[c])) if s else 0)
            for v in l['voices']:
                q = [m for _, m in P[l['id']] if m['voice'] == v and good(m)]
                if not q or min(m['per'] for m in q) > .2 or len(q) < 2 and not l['crowd']: again += [(l, v, c) for c in ([ch, ch, 4, 5] if not l['crowd'] else [ch, 4])]
        for l, c, t, (x, m) in (round_(again) if again else []): P[l['id']].append((x, dict(m, style=c, sent=t)))
        for l in G:
            out = []; allq = P[l['id']]
            for v in l['voices']:
                q = sorted((r for r in allq if r[1]['voice'] == v and good(r[1])), key=lambda r: -r[1]['total'])[:1 if l['crowd'] else 2 if len(l['voices']) > 1 else l['keep']]; lim = max([r[1]['total'] for r in q], default=0) - .35; out += [r for r in q if r[1]['total'] >= lim]
            if a.takes_all: out = allq
            elif not a.no_repair: out = list(ex.map(mend, [(x, m, l['text'], l['register']) for x, m in out]))
            for n, (x, m) in enumerate(out, 1): sf.write(f"{a.out}/{l['id']}__{n}.wav", x, 24000, subtype='PCM_16')
            b = max([m for _, m in out] or [m for _, m in allq], key=lambda m: m['total'], default=None)
            if not out: open(a.out + '/weak.jsonl', 'a').write(json.dumps(dict(id=l['id'], text=l['text'], best=b), ensure_ascii=False) + '\n')
            json.dump(dict(id=l['id'], text=l['text'], register=l['register'], spoken=len(allq), takes=[dict(m, n=n) for n, (_, m) in enumerate(out, 1)]), open(f"{a.out}/{l['id']}.tmp", 'w'), ensure_ascii=False); os.replace(f"{a.out}/{l['id']}.tmp", f"{a.out}/{l['id']}.json"); done += 1
            if b: print(f"{l['id']:22} takes {len(out)}/{len(allq)} per {b['per']:.2f} hit {b['hit']} same {b['same']:.2f} mos {b['mos']:.1f} {b['sent']} | {b['heard']}" + ('' if out else '  WEAK'), flush=True)
        el = time.time() - t0; print(f'-- {done}/{len(L)} lines, {secs:.0f} s of speech in {el:.0f} s ({el / max(secs, 1):.2f} s per s; model {V.tg:.0f}, decoder {V.td:.0f}), {el / done * (len(L) - done) / 60:.0f} min left', flush=True)


if __name__ == '__main__':
    try: main()
    except KeyboardInterrupt: sys.exit(130)
