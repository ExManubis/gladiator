"""What the player sees of his cuts, as line pictures from eye_check.mjs -json: python3 -I tools/hero/eye_sheet.py in.json out.jpg [every, 1/60 s: 2] [pictures: 24] [name ...]
Blade light with a dark leading side, forearm and upper arm brown, his board red, the other man grey, the edge of his helmet dark. One second in half a second to draw."""
import sys, json
from PIL import Image, ImageDraw
src, out, *rest = sys.argv[1:]; step = int(rest[0]) if rest else 2; most = int(rest[1]) if len(rest) > 1 else 24; names = rest[2:]; W, H, COLS = 256, 144, 8
def px(p): return None if p is None else (max(-3000, min(3000, (p[0] + 1) * W / 2)), max(-3000, min(3000, (1 - p[1]) * H / 2)))
films = [f for f in json.load(open(src)) if not names or f['name'] in names]; L = []
for f in films:
    first = f['blows'][0]['a'] if f['blows'] else 0; marks = {q['h']: 'HIT ' + q['line'] for q in f['blows']} | {q['b']: 'drive' for q in f['blows']}
    ims = []
    for i in range(first, len(f['rows']), step):
        if len(ims) >= most: break
        r = f['rows'][i]; im = Image.new('RGB', (W, H), (196, 184, 160)); d = ImageDraw.Draw(im); d.rectangle((0, 0, W, H * .46), fill=(170, 182, 196))
        a, b = (px(q) for q in r['foe']); z = r['foe'][0][2] if r['foe'][0] else 1
        if a and b: k = H / 2 * 1.07 / z; d.line((*a, *b), fill=(110, 112, 118), width=int(.3 * k)); d.ellipse((a[0] - .12 * k, a[1] - .14 * k, a[0] + .12 * k, a[1] + .14 * k), fill=(90, 92, 98))
        if r.get('board'):
            P = [px(q) for q in r['board']]
            if all(P): d.polygon(P, fill=(150, 62, 50))
        def limb(p, q, r0, r1, col):
            if not p or not q: return
            a, b = px(p), px(q)
            for u in range(41): u /= 40; zz = 1 / (1 / p[2] * (1 - u) + 1 / q[2] * u); R = (r0 + (r1 - r0) * u) / max(.05, zz) * 1.07 * H / 2; x, y = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u; d.ellipse((x - R, y - R, x + R, y + R), fill=col)
        limb(r['sh'], r['el'], .055, .047, (150, 104, 78)); limb(r['el'], r['wr'], .05, .036, (178, 124, 92)); limb(r['wr'], r['hand'], .042, .042, (205, 146, 112))
        g, p = r['root'], r['tip']
        if g and p: A, B = px(g), px(p); wa, wb = .045 / g[2] * H / 2 * 1.07, .035 / p[2] * H / 2 * 1.07; dx, dy = B[0] - A[0], B[1] - A[1]; n = (dx * dx + dy * dy) ** .5 or 1; nx, ny = -dy / n / 2, dx / n / 2; d.polygon([(A[0] + nx * wa, A[1] + ny * wa), (B[0] + nx * wb, B[1] + ny * wb), (B[0] + dx / n * 3, B[1] + dy / n * 3), (B[0] - nx * wb, B[1] - ny * wb), (A[0] - nx * wa, A[1] - ny * wa)], fill=(238, 241, 246), outline=(40, 40, 48))
        d.line((W / 2 - 4, H / 2, W / 2 + 4, H / 2), fill=(0, 0, 0)); d.line((W / 2, H / 2 - 4, W / 2, H / 2 + 4), fill=(0, 0, 0)); d.rectangle((0, 0, W - 1, H - 1), outline=(60, 60, 60))
        if f['kind'] == 'secutor':
            for y in range(0, H, 2):
                Y = 1 - y / H * 2 + .03; hw = .42 + (.93 ** 2 - Y * Y) ** .5 if abs(Y) < .93 else 0; x = hw / (16 / 9) * W / 2; d.rectangle((0, y, W / 2 - x, y + 1), fill=(40, 32, 24)); d.rectangle((W / 2 + x, y, W, y + 1), fill=(40, 32, 24))
        else: d.rectangle((0, 0, W, H * .07), fill=(40, 32, 24))
        near = next((marks[j] for j in range(i, i + step) if j in marks), ''); d.text((4, 1), f"{(i - first) / 60:.2f} {r['state']} {near}", fill=(255, 255, 255)); d.rectangle((0, H - 3, W, H), fill=(230, 60, 40)) if 'HIT' in near else None; ims.append(im)
    L.append((f['name'], ims))
rows = sum((len(q) + COLS - 1) // COLS for _, q in L); o = Image.new('RGB', (W * COLS, rows * H + 14 * len(L)), (255, 255, 255)); d = ImageDraw.Draw(o); y = 0
for n, q in L:
    d.text((4, y + 1), n, fill=(0, 0, 0)); y += 14
    for i, im in enumerate(q): o.paste(im, (i % COLS * W, y + i // COLS * H))
    y += (len(q) + COLS - 1) // COLS * H
o.save(out, quality=88)
