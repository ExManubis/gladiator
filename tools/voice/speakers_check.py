#!/usr/bin/env python3
"""Is every speaker the same man in all his lines, and no two alike?  speakers_check.py DIR   (takes of render.py; embeddings of a foreign model)"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, render as R, soundfile as sf
spk = R.Spk(); E = {}
for j in sorted(glob.glob(sys.argv[1] + '/*.json')):
    d = json.load(open(j))
    for t in d['takes']:
        x, sr = sf.read(f"{j[:-5]}__{t['n']}.wav")
        if len(x) > .9 * sr: E.setdefault(t['voice'], []).append((d['id'], spk(x, sr)))
V = sorted(E); same, diff, dd = [], [], {}
for a in V:
    s = [float(x @ y) for i, (p, x) in enumerate(E[a]) for q, y in E[a][i + 1:] if p != q]; tk = [float(x @ y) for i, (p, x) in enumerate(E[a]) for q, y in E[a][i + 1:] if p == q]; o = {b: float(np.mean([x @ y for _, x in E[a] for _, y in E[b]])) for b in V if b != a}; same += s; n = max(o, key=o.get) if o else ''
    for b in V:
        if b > a: diff += [float(x @ y) for _, x in E[a] for _, y in E[b]]
    print(f"{a:11} {len(E[a]):3} takes; other lines of his {np.mean(s) if s else float('nan'):.2f}, other takes of a line {np.mean(tk) if tk else float('nan'):.2f}; nearest other man {n} {o.get(n, 0):.2f}, mean of others {np.mean(list(o.values())):.2f}")
if same:
    th = min(np.linspace(0, 1, 201), key=lambda t: abs(np.mean(np.array(same) < t) - np.mean(np.array(diff) >= t))); print(f'same man {np.mean(same):.2f}, different men {np.mean(diff):.2f}, equal error rate {np.mean(np.array(diff) >= th):.2f} at {th:.2f}')
