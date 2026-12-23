# Cuts the pictures of tools/ui/tiles.js into the tiles of the choice. python3 -I tools/ui/tiles.py folder-with-pictures assets/ui
# In the folder: face-<kind>.png and arm-<kind>-<thing>.jpg, 1280 x 720; net.png: any picture of the retiarius with his net.
import sys
from PIL import Image
src, out = sys.argv[1:3]
FACES = {'murmillo': (625, 330), 'thraex': (625, 330), 'secutor': (590, 380), 'retiarius': (610, 400)}  # middle of the head
ARMS = {'scutum': 'murmillo-shield', 'scutum2': 'secutor-shield', 'parma': 'thraex-shield', 'gladius': 'murmillo-sword', 'sica': 'thraex-sword', 'trident': 'retiarius-trident', 'dagger': 'retiarius-dagger'}
H, W = 640, 580
for k, (x, y) in FACES.items():
    y = max(H // 2, min(720 - H // 2, y)); Image.open(f'{src}/face-{k}.png').convert('RGB').crop((x - W // 2, y - H // 2, x + W // 2, y + H // 2)).resize((290, 320), Image.LANCZOS).save(f'{out}/face-{k}.jpg', quality=88)
for n, f in ARMS.items():
    p = Image.open(f'{src}/arm-{f}{"-b" if "shield" in f else ""}.jpg').convert('RGB'); x0, y0, x1, y1 = p.convert('L').point(lambda v: 255 * (v > 24)).getbbox()
    if n == 'trident': x0 = x1 - (y1 - y0) * 2.1  # its head
    w = max(x1 - x0, (y1 - y0) * 1.575) * 1.02; h = w / 1.575; x, y = (x0 + x1) / 2, (y0 + y1) / 2; c = Image.new('RGB', (int(w), int(h)), (4, 2, 1)); c.paste(p, (int(w / 2 - x), int(h / 2 - y))); c.resize((252, 160), Image.LANCZOS).save(f'{out}/{n}.jpg', quality=88)
Image.open(f'{src}/net.png').convert('RGB').crop((190, 556, 442, 716)).point(lambda v: int(v * 0.62)).save(f'{out}/net.jpg', quality=88)
