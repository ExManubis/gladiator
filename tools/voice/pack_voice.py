#!/usr/bin/env python3
"""Joins the spoken takes into the files of the game.

  python3 -I tools/voice/pack_voice.py TAKES [--script tools/voice/script.json] [--out assets/voice] [--rate 88k] [--minutes 4]

TAKES: a folder of wav files named <id>__<n>.wav, id as in the script. A line with `voices` needs takes of each of them: <id>__<voice>_<n>.wav. Any rate, one or two channels. Needs ffmpeg and numpy.
Each take is trimmed, brought to -20 dBFS (rms of the parts where he speaks) and joined to others of the same speaker, with silence between.
Writes v0.mp3 ... and voice.json: { files, lines: { id: { cue, who, la, en, grade, takes: [[file, at, dur, voice], ...] } } }, seconds from the start of
the file; voice for multi-speaker lines and numbered spectators. An encoder puts some silence before everything and not every browser takes it away, so each file has a click at 0.1 s that
src/voice/store.js looks for. Macrons stay in the index; the game leaves them out on the screen.
"""
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np

RATE, CLICK, FIRST, GAP = 44100, 0.1, 0.4, 0.25     # Hz; seconds: the click, the first take, silence between takes
LEVEL, PEAK = -20.0, 0.89                           # dBFS rms while he speaks; the highest peak (-1 dBFS)
QUIET, HEAD, TAIL = -42.0, 0.02, 0.09               # dB under the loud parts that count as silence; seconds kept before and after
WHO = dict(ref='referee', herald='herald', crowd='crowd', foe='gladiator', me='me', editor='editor', train='trainer', gate='attendant', career='trainer')
CAREER = dict(doctor='doctor', died='comrade', sword='herald', eve='guest', oath='me')
ORDER = ['referee', 'gladiator', 'me', 'crowd', 'herald', 'editor', 'attendant', 'trainer', 'doctor', 'comrade', 'guest']  # in the order in which the game needs them
GROUPS = [('fight', r'(ref|crowd|foe|me|editor)\.'), ('herald', r'(herald|gate)\.'), ('school', r'train\.'), ('career', r'career\.')]  # a file holds lines of one group only: src/voice/store.js reads and frees them so
KEEP = ('cue', 'who', 'text', 'voice', 'number', 'to', 'when', 'needs', 'kinds', 'joins', 'not', 'solo', 'name', 'kind', 'n', 'la', 'en', 'grade')


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x - x.mean() if len(x) else x


def loudness(x, n=882):  # dB of each 20 ms
    m = max(1, len(x) // n); y = np.resize(x, m * n) if len(x) < n else x[:m * n]
    return 10 * np.log10(np.mean(y.reshape(m, n) ** 2, 1) + 1e-12), n


def clean(x):
    if len(x) < RATE * 0.05: return None
    db, n = loudness(x); top = np.percentile(db, 95)
    if top < -70: return None                       # nothing but silence
    on = np.flatnonzero(db > top + QUIET); a, b = on[0] * n - int(HEAD * RATE), (on[-1] + 1) * n + int(TAIL * RATE); x = x[max(0, a):b].copy()
    db, n = loudness(x); loud = db[db > db.max() - 25]; x *= 10 ** ((LEVEL - 10 * np.log10(np.mean(10 ** (loud / 10)))) / 20)
    over = np.abs(x) > 0.6; x[over] = np.sign(x[over]) * (0.6 + (PEAK - 0.6) * np.tanh((np.abs(x[over]) - 0.6) / (PEAK - 0.6)))  # only the tips of the peaks
    i, o = min(len(x), int(0.004 * RATE)), min(len(x), int(0.03 * RATE)); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o)
    return x


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); here = Path(__file__).resolve().parents[2]
    p.add_argument('takes', type=Path); p.add_argument('--script', type=Path, default=here / 'tools/voice/script.json'); p.add_argument('--out', type=Path, default=here / 'assets/voice'); p.add_argument('--rate', default='88k'); p.add_argument('--minutes', type=float, default=4)
    o = p.parse_args(); script = {l['id']: l for l in json.loads(o.script.read_text('utf-8'))['lines']}; found, strange = {}, []
    for f in sorted(o.takes.glob('*.wav')):
        m = re.fullmatch(r'(.+)__(\w+)', f.stem)
        voices = script[m[1]].get('voices') if m and m[1] in script else None
        if voices and m[2].split('_')[0] not in voices: strange.append(f.name)
        elif m and m[1] in script: found.setdefault(m[1], []).append(f)
        else: strange.append(f.name)
    if not found: sys.exit(f'no takes for the lines of {o.script} in {o.takes}')
    def who(l):
        a, b = (l['cue'] + '.').split('.')[:2]
        return l['who'] if l.get('who') in ORDER else CAREER.get(b, WHO[a]) if a == 'career' else WHO.get(a, 'attendant')
    group = lambda l: next((i for i, (_, r) in enumerate(GROUPS) if re.match(r, l['cue'])), 0)
    lines, files, empty, piece, at, now = {}, [], [], [], 0.0, None

    def close():
        nonlocal piece, at
        if piece: files.append(np.concatenate(piece))
        piece, at = [], 0.0

    for i in sorted(found, key=lambda i: (group(script[i]), ORDER.index(who(script[i])), script[i]['cue'], i)):
        l = {**script[i], 'who': who(script[i])}; takes = []
        for f in found[i]:
            x = clean(read(f))
            if x is None: empty.append(f.name); continue
            if (group(l), l['who']) != now or at + len(x) / RATE > o.minutes * 60: close(); now = (group(l), l['who'])
            if not piece:
                start = np.zeros(int(FIRST * RATE)); start[int(CLICK * RATE)] = 0.9; piece.append(start); at = len(start) / RATE
            suffix = f.stem.split('__')[-1]
            speaker = suffix.split('_')[0] if l.get('voices') else None
            if l['voice'] == 'crowd' and re.fullmatch('[1-8]', suffix):
                speaker = 'crowd' + suffix
            takes.append([len(files), round(at, 4), round(len(x) / RATE, 4)] + ([speaker] if speaker else []))
            piece += [x, np.zeros(int(GAP * RATE))]; at += (len(x) + int(GAP * RATE)) / RATE
        if takes: lines[i] = {**{k: l[k] for k in KEEP if l.get(k) is not None}, 'takes': takes}
    close(); o.out.mkdir(parents=True, exist_ok=True)
    for f in o.out.glob('v*.mp3'):
        if re.fullmatch(r'v\d+\.mp3', f.name): f.unlink()
    for k, x in enumerate(files):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-compression_level', '0', '-b:a', o.rate, str(o.out / f'v{k}.mp3')], input=x.astype(np.float32).tobytes(), check=True)
    (o.out / 'voice.json').write_text(json.dumps(dict(files=[f'v{k}.mp3' for k in range(len(files))], lines=lines), ensure_ascii=False, separators=(',', ':')), 'utf-8')
    size = sum(f.stat().st_size for f in o.out.iterdir()); secs = sum(len(x) for x in files) / RATE
    print(f'{len(lines)} lines, {sum(len(l["takes"]) for l in lines.values())} takes, {len(files)} files, {secs / 60:.1f} minutes, {size / 1e6:.1f} MB; unpacked in the browser about {secs * 32000 * 4 / 1e6:.0f} MB')
    for name, l in (('without a take', [i for i in script if i not in lines]), ('without a voice', [f'{i} {v}' for i, l in script.items() if i in lines for v in l.get('voices', []) if v not in {t[3] for t in lines[i]['takes']}]), ('not in the script', strange), ('silent', empty)):
        if l: print(f'{name}: {len(l)}: {" ".join(l[:40])}')


if __name__ == '__main__': main()
