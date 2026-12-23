"""Smaller maps where nobody sees the difference. python tools/hero/slim.py [type ...]: roughness, metal and light maps (_m) at 1024, since scratches and prints come from a tile in
src/hero_body.js; everything of shoes and belts (arms of referee and attendant) at 1024. kit.py calls it for each type it builds."""
import sys, os, glob
from PIL import Image
OUT = os.path.abspath(f'{os.path.dirname(os.path.abspath(__file__))}/../../assets/hero')
def slim(who):
    n = 0
    for f in sorted(glob.glob(f'{OUT}/{who}_*_[cnm].webp')):
        if f.endswith('_m.webp') or os.path.basename(f).startswith(('referee_arms', 'attendant_arms', 'musician_arms')):
            a = Image.open(f)
            if a.width > 1024: a.resize((1024, 1024), Image.BOX if a.width == 2048 else Image.LANCZOS).save(f, quality=90, method=5); n += 1
    print(who, 'maps made smaller:', n)
if __name__ == '__main__': [slim(w) for w in sys.argv[1:]]
