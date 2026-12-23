#!/usr/bin/env python3
"""Between render.py and pack_voice.py: copies the takes and puts the speaker into the name where several men say the same line.

  stage_takes.py TAKES STAGED [--script tools/voice/script.json]
"""
import argparse, json, shutil
from pathlib import Path

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument('takes', type=Path); p.add_argument('staged', type=Path); p.add_argument('--script', type=Path, default=Path(__file__).with_name('script.json'))
o = p.parse_args(); lines = {l['id']: l for l in json.loads(o.script.read_text('utf-8'))['lines']}; o.staged.mkdir(parents=True, exist_ok=True); n = 0
for f in sorted(o.takes.glob('*.json')):
    d = json.loads(f.read_text('utf-8')); l = lines.get(f.stem)
    if not l or d.get('text') != (l.get('say') or l['la']): print('left out, the script has another text now:', f.stem); continue
    for t in d.get('takes', []):
        w = o.takes / f"{f.stem}__{t['n']}.wav"
        if w.exists(): shutil.copy(w, o.staged / (f"{f.stem}__{t['voice']}_{t['n']}.wav" if l.get('voices') else w.name)); n += 1
print(n, 'takes')
