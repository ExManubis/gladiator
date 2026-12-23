# python3 tools/ui/portraits.py folder: the pictures of portraits.js, side by side, as assets/ui/faces.webp and assets/ui/kit.webp
import sys
from PIL import Image
d, out, kinds = sys.argv[1], 'assets/ui/', ['murmillo', 'thraex', 'secutor', 'retiarius']
faces, kit = Image.new('RGB', (4 * 320, 320)), Image.new('RGB', (12 * 256, 256))
for i, k in enumerate(kinds):
    faces.paste(Image.open(f'{d}/face_{k}.png').convert('RGB').crop((30, 40, 450, 460)).resize((320, 320), Image.LANCZOS), (i * 320, 0))
    for j in range(3):
        m = Image.open(f'{d}/gear_{k}_{j}.png').convert('RGB'); box = m.convert('L').point(lambda v: 255 * (v > 26)).getbbox(); m = m.crop(box); s = 226 / max(m.size); m = m.resize((max(1, round(m.width * s)), max(1, round(m.height * s))), Image.LANCZOS)
        kit.paste(m, ((i * 3 + j) * 256 + (256 - m.width) // 2, (256 - m.height) // 2))
faces.save(out + 'faces.webp', quality=86); kit.save(out + 'kit.webp', quality=88)
