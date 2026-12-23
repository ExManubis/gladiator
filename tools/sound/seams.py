# Checks that every loop joins without a click: around the join, the sound just after one full period must equal the start.
import json, sys
from lib import *
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/sound'); ix = json.load(open(f'{d}/index.json')); bad = 0
for n, P in ix['loops'].items():
    s = load(f'{d}/{n}.mp3', 2); a, w = int(.3 * SR), int(.05 * SR); p = int(round(P * SR)); q = np.concatenate([s[:, a + p - w:a + p], s[:, a:a + w]], 1)     # as it is heard across the join
    want = s[:, a - w:a + w]; err = 20 * np.log10((q - want).std() / want.std()); jump = np.abs(np.diff(q[:, w - 3:w + 3])).max() / (np.abs(np.diff(want[:, w - 20:w + 20])).max() + 1e-9); print(f'{n:14s} period {P:8.3f} s  mismatch {err:6.1f} dB  step at join {jump:.2f} of the steps beside it'); bad += err > -12 or jump > 1.5
print('ok' if not bad else f'{bad} bad seams'); sys.exit(bool(bad))
