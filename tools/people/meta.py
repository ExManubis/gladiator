"""Collects the small files of all built figures into assets/people/people.json."""
import json, glob, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(__file__)); from figure import LOOK; import hair; from PIL import Image
import body as B; OUT = B.ASSETS
WHO = {'senator1': ('Senator', 'R'), 'senator2': ('Magistrate', 'R'), 'knight1': ('Equestrian', 'R'), 'citizen1': ('Citizen', 'R'), 'citizen2': ('Citizen', 'R'), 'citizen3': ('Citizen', 'R'), 'citizen4': ('Citizen', 'R'), 'citizen5': ('Visitor from the East', 'R'), 'poor1': ('Poor man', 'R'), 'poor2': ('Poor man', 'R'), 'poor3': ('Poor man', 'R'), 'poor4': ('Man from the north', 'R'), 'lady1': ('Lady', 'R'), 'lady2': ('Married lady', 'R'), 'woman1': ('Woman', 'R'), 'woman2': ('Woman', 'R'), 'woman3': ('Old woman', 'R'), 'sailor': ('Sailor', 'S'), 'attendant': ('Attendant', 'R'), 'musician': ('Musician', 'R'), 'referee': ('Referee', 'R'), 'emperor': ('The emperor Domitian', 'S'), 'praetorian': ('Guardsman', 'S'), 'vestal': ('Vestal Virgin', 'R'), 'boy1': ('Boy', 'R'), 'boy2': ('Boy', 'R')}
l = []
for n in LOOK:
    p = f'{B.WORK}/out/{n}.json'
    if not os.path.exists(p): continue
    m = json.load(open(p)); m.pop('regions', None); m.pop('tails', None); m['label'], m['grade'] = WHO.get(n, (n.capitalize(), 'R')); m['hair'] = LOOK[n][1]; m['toga'] = 'toga' in LOOK[n][7] or 'palla' in LOOK[n][7] or 'stola' in LOOK[n][7]; m['wide'] = 'stola' in LOOK[n][7] or n.startswith('boy'); m['cloak'] = 'cloak' in LOOK[n][7]; m['shield'] = n in ('murmillo', 'thraex', 'secutor', 'hoplomachus', 'provocator'); m['pole'] = n == 'retiarius'; l.append(m)
far = f'{B.WORK}/out/_far.json'; far = json.load(open(far)) if os.path.exists(far) else None
json.dump(dict(outfits=l, impostors=far), open(f'{OUT}/people.json', 'w'), separators=(',', ':')); 
import head as Hd
for k in sorted(set(q.get('hairSheet', 'full') for q in l)):
    if not os.path.exists(f'{OUT}/hair_{k}.webp') or '-hair' in sys.argv: g, a = Hd.hair_picture(k); Image.fromarray((np.dstack([g, g, g, np.clip(a, 0, 1)]) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/hair_{k}.webp', quality=74, method=6, alpha_quality=70)
tot = sum(os.path.getsize(f) for f in glob.glob(OUT + '/*')); print(len(l), 'outfits', round(tot / 1e6, 2), 'MB')
