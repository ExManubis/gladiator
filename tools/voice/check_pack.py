#!/usr/bin/env python3
"""Verify the spoken Latin index and every MP3 section. Needs ffmpeg and numpy.

python3 -I tools/voice/check_pack.py [folder with voice.json]
"""
import argparse
import json
import subprocess
from collections import Counter
from pathlib import Path

import numpy as np


ROOT = Path(__file__).resolve().parents[2]
RATE = 32000  # the OfflineAudioContext in src/voice/store.js


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check(folder):
    index = json.loads((folder / 'voice.json').read_text('utf-8'))
    script = json.loads((ROOT / 'tools/voice/script.json').read_text('utf-8'))
    lines = {l['id']: l for l in script['lines']}
    files = index['files']
    require(len(files) == len(set(files)) and files, 'Missing or duplicate files')
    require(set(files) == {f.name for f in folder.glob('v[0-9]*.mp3')}, 'MP3 list differs from index')
    sections = [[] for _ in files]
    speakers = Counter()
    for key, row in index['lines'].items():
        require(key in lines and row['takes'], f'{key} missing from script or empty')
        original = lines[key]
        for field in ('cue', 'la', 'en', 'voice', 'text', 'kinds', 'name', 'kind', 'n', 'when', 'to', 'needs'):
            require(row.get(field) == original.get(field), f'{key} differs from script in {field}')
        for file, start, duration, *actor in row['takes']:
            require(0 <= file < len(files) and duration > 0, f'{key} invalid offset or length')
            name = actor[0] if actor else row['voice']
            if original.get('voices'):
                require(name in original['voices'], f'{key} unexpected speaker {name}')
            elif row['voice'] == 'crowd':
                require(name in {'crowd', *(f'crowd{i}' for i in range(1, 9))}, f'{key} invalid spectator')
            else:
                require(name == row['voice'], f'{key} wrong voice {name}')
            speakers[name] += 1
            sections[file].append((start, duration, key))
    for i, name in enumerate(files):
        require(sections[i], f'No takes use {name}')
        buf = subprocess.run(['ffmpeg', '-v', 'error', '-xerror', '-i', str(folder / name),
                              '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                             check=True, stdout=subprocess.PIPE).stdout
        x = np.frombuffer(buf, '<f4')
        require(len(x) > RATE * 0.4 and np.isfinite(x).all(), f'{name} malformed')
        click = np.argmax(abs(x[:RATE // 5]))
        require(abs(x[click]) > 0.05 and abs(click / RATE - 0.1) < 0.06, f'{name} missing sync click')
        shift = click - RATE // 10
        last = shift + RATE // 5
        high, low = 0, 0
        for at, duration, key in sorted(sections[i]):
            start = round(RATE * at) + shift
            end = start + round(RATE * duration)
            require(start >= last + RATE * 0.1 and end <= len(x), f'{name} {key} overlaps or out of file')
            require(np.max(abs(x[last + 320:start - 320])) < 0.01, f'{name} sound in gap before {key}')
            y = x[start:end]
            peak = np.max(abs(y))
            rms = 10 * np.log10(np.mean(y * y) + 1e-12)
            require(0.03 < peak < 1 and -40 < rms < -11, f'{name} {key} level {rms:.2f} peak {peak:.3f}')
            high, low, last = max(high, peak), min(low, rms), end
        require(len(x) - last > RATE * 0.1, f'{name} missing last tail')
        print(f'{name:8} {len(sections[i]):3} takes  {len(x)/RATE:6.1f} s  peak {high:.3f}  lowest RMS {low:.1f} dB')
    cast = set(script_line['voice'] for script_line in lines.values()) - {'crowd'}
    cast.update(v for line in lines.values() for v in line.get('voices', []))
    cast.update('crowd' + str(i) for i in range(1, 9))
    missing = cast - set(speakers)
    require(not missing, f'No recordings for {sorted(missing)}')
    print(f'{len(cast)} cast voices, {sum(speakers.values())} takes, {len(index["lines"])}/{len(lines)} script entries.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, nargs='?', default=ROOT / 'assets/voice')
    check(parser.parse_args().folder)
