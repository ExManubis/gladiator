"""The turns of a man's arms against his chest in a moment of a clip, for STANCE of kit_tunic.py. python tools/hero/kit_stance.py dump.json "referee/watch,.5" out.npz [l|r]   (one letter: only that arm, the other one hangs)
dump.json: DUMP=dump.json node tools/hero/poses.mjs x "who=referee" referee/watch,.5"""
import sys, json, numpy as np
b = json.load(open(sys.argv[1]))[sys.argv[2]]; M = {n: np.array(v).reshape(4, 4).T[:3, :3] for n, v in b.items()}; S = M['spine_03']; n = [f'{k}_{q}' for q in (sys.argv[4] if len(sys.argv) > 4 else 'lr') for k in ('clavicle', 'upperarm', 'lowerarm', 'hand')]; T = np.array([S.T @ M[k] for k in n]); np.savez(sys.argv[3], names=n, turn=T)
