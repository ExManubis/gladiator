# Lays new sounds behind the last one in fx.mp3 or local.mp3 without touching what is there: mp3 frames are simply put one after the other, and the places in index.json are moved to match.
# append.py assets-folder pack new.mp3 new.json      new.mp3 has the same rate and channels and was made with -reservoir 0. Doing it twice replaces the first time.
import json, struct, sys
folder, pack, new, places = sys.argv[1:]; index = json.load(open(f'{folder}/index.json')); table = index[pack]; add = json.load(open(places))
KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
def frames(b):                                           # start and length of every frame, MPEG 1 layer 3 at 44.1 kHz
    i, out = 10 + sum((b[6 + k] & 127) << (21 - 7 * k) for k in range(4)) if b[:3] == b'ID3' else 0, []
    while i + 4 <= len(b) and b[i] == 255 and b[i + 1] & 0xFE == 0xFA: n = 144000 * KBPS[b[i + 2] >> 4] // 44100 + (b[i + 2] >> 1 & 1); out.append((i, n)); i += n
    return out
tag = lambda b, f: next((k for k in (b.find(b'Info', f[0], sum(f)), b.find(b'Xing', f[0], sum(f))) if k > 0), None)
def crc(b):
    c = 0
    for v in b:
        c ^= v
        for _ in range(8): c = c >> 1 ^ (0xA001 if c & 1 else 0)
    return c
old, more = open(f'{folder}/{pack}.mp3', 'rb').read(), open(new, 'rb').read(); a, b = frames(old), frames(more); t = tag(old, a[0]); b = b[1:] if tag(more, b[0]) else b
kept = index.get('added', {}).get(pack)                  # frames that were there before the first time
if kept: a = a[:kept]; [table.pop(k, None) for k in add]
index.setdefault('added', {})[pack] = len(a); out = bytearray(old[:a[-1][0] + a[-1][1]] + b''.join(more[i:i + n] for i, n in b)); start = a[0][0]
struct.pack_into('>II', out, t + 8, len(a) - 1 + len(b), len(out) - start); struct.pack_into('>I', out, t + 144, len(out) - start); struct.pack_into('>H', out, t + 154, crc(out[start:t + 154]))    # the first frame says how many there are
# The first new frame begins where the old ones end. Both start 1105 samples late (encoder and decoder), and the player takes this out by the tick at 0.1 s; so do not count it twice.
from_ = (len(a) - 1) * 1152 / 44100
for k, l in add.items(): table[k] = [[round(from_ + at, 4), d] for at, d in l]
open(f'{folder}/{pack}.mp3', 'wb').write(out); json.dump(index, open(f'{folder}/index.json', 'w'), separators=(',', ':')); print(pack, 'now', len(out), 'bytes,', len(a) - 1 + len(b), 'frames; new sounds from', round(from_, 2), 's')
