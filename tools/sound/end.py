# Sounds for the ending of a bout: coins, a last breath, the heart, a lame foot; and people in the seating who call for him or against him.
# They are laid behind what fx.mp3 and local.mp3 already hold (append.py), so nothing that is there changes. Run through make.sh, or: make.sh end
# The Latin words cannot be had: no recording exists. What is kept of them is how many beats a call has and where the weight lies: MIT-te, two; iu-GU-la, three. The voices say nothing that can be understood.
from lib import *
rng = np.random.default_rng(1928); R = lambda a, b: rng.uniform(a, b); P = lambda L: L[rng.integers(len(L))]
def near(x, s=.05, hold=.03, loud=.32): e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); k = np.flatnonzero(e > loud * e.max())[-1] / SR + hold; return x * np.exp(-np.maximum(0, np.arange(len(x)) / SR - k) / s).astype(np.float32)   # as in fx.py
def mix(dur, *parts):
    y = np.zeros(int(dur * SR), np.float32)
    for x, g, t in parts: add(y, x / loudest(x, .06) * g, t * SR)
    return y
packs = {'fx': ([], {}), 'local': ([], {})}
def put(pack, name, xs, level, win, end, start=.002, hp=60):      # level: loudest `win` seconds of each, dB
    out, idx = packs[pack]
    for x in xs:
        x = fade(tail(filt(x, 'highpass', hp), .008), start, min(end, len(x) / SR / 2)); x = softclip(x / loudest(x, win) * db(level), .6) * .85; idx.setdefault(name, []).append([round(sum(len(z) for z in out) / SR, 4), round(len(x) / SR, 3)]); out += [x, np.zeros(int(.12 * SR), np.float32)]
    print(f'{name:8s} {len(xs):2d}  lengths {min(len(x) for x in xs) / SR:.2f} to {max(len(x) for x in xs) / SR:.2f} s', flush=True)

# ---- things and bodies
# aurei: small, 7 to 8 g of nearly pure gold, softer and duller than modern coins; so a little slower and with less top. Poured into a bag or a hand, a few late ones after.
pour = [clip(i, a, b, 'coins') for i, a, b in ((336571, 0, .5), (367273, 0, .7), (187148, 0, 1.0), (367273, 1.62, 2.35), (187148, 1.0, 1.9))]; bag = [clip(i, 0, .5, 'coins') for i in (336572, 336575, 336573)]; hand = [clip(235268, .05, .75, 'coins')]
put('fx', 'coins', [mix(1.5, (shelf(speed(a, R(.72, .85)), 5000, -7), 1, 0), (shelf(speed(P(bag), R(.7, .85)), 5000, -6), .8, R(.1, .25)), (shelf(speed(P(bag + hand), R(.75, .9)), 5000, -7), .55, R(.4, .6)), (speed(P(bag), R(.6, .7)), .25, R(.8, .95))) for a in pour], -19, .08, .15, hp=300)
air = [clip(399642, 1.25, 2.75, 'exhale'), clip(409853, 0, .53, 'exhale'), clip(340984, .25, 1.02, 'exhale'), clip(363629, 0, .75, 'exhale')]
slow = lambda x, r: fade(speed(x, r), .06, .35 * len(x) / SR / r)
put('fx', 'exhale', [slow(air[0], .82), slow(air[2], .62), slow(air[0], .92), slow(air[2], .74), slow(air[3], .8)], -18, .2, .4, .05, hp=90)
knock = [near(one, .05) for one in (clip(389999, .79, 1.15, 'heart'), clip(389999, .79, 1.15, 'heart'))]     # a thud on cloth, slowed until it is felt more than heard
put('fx', 'heart', [mix(.75, (filt(speed(knock[0], r), 'lowpass', 260), 1, 0), (filt(speed(knock[1], r * 1.18), 'lowpass', 300), .62, .27)) for r in (.42, .45, .4)], -15, .08, .12, .008, hp=28)
dust = clip(431893, 0, None, 'drag'); grit = clip(353799, 0, None, 'drag')
put('fx', 'drag', [mix(.62, (fade(speed(dust[int(a * SR):int((a + .42) * SR)].copy(), R(.7, .85)), .09, .2), 1, 0), (fade(speed(grit[int(b * SR):int((b + .3) * SR)].copy(), R(.65, .8)), .05, .15), .6, R(.1, .2))) for a, b in ((.1, .3), (1.0, 1.35), (1.7, 2.5), (2.6, 3.35), (4.1, 4.35), (5.4, .3))], -21, .08, .15, .05, hp=120)

# ---- voices in the seating
def beats(x, L):                                         # lays the weight of a word on a shout: (start, length, level) of each beat
    y = np.zeros(int((L[-1][0] + L[-1][1] + .15) * SR), np.float32); at = 0
    for t, d, g in L: z = x[at:at + int((d + .06) * SR)].copy(); at += int(d * SR * .8); add(y, fade(z, .025, min(.16, d * .6)) * g / loudest(z, .1), t * SR)
    return y
def crowd(n, dur, make):                                 # n people or knots of people: not quite together, not equally near
    y = np.zeros(int((dur + .4) * SR), np.float32)
    for _ in range(n): z = make(); far = R(0, 1); add(y, shelf(z, 2200, -5 * far) / loudest(z, .2) * (1 - .5 * far), max(0, rng.normal(.09, .055)) * SR)
    return y
# for him: 500 people in Hungary who call an artist back, a word of two beats with the weight on the first, as in mitte; and groups of men
CALL = [2.47, 3.3, 4.12, 4.95, 6.45]; men = [(274510, 0, 1.3), (393402, .15, 1.0), (264377, 3, 4.4), (264377, 9, 10.4), (264377, 15, 16.4), (333418, 0, .62), (45603, 0, .5), (45604, 0, .5), (45605, 0, .44)]
def yes(): i, a, b = P(men[:5]); return beats(speed(clip(i, a, b, 'c_yes'), R(.86, 1.04)), [(0, .2, 1), (.3, .42, .85)])
put('local', 'c_yes', [mix(1.3 if k < 5 else 1.9, (fade(speed(clip(400589, t, t + (.84 if k < 5 else 1.62), 'c_yes'), R(.93, 1.06)), .03, .2), 1, 0), (crowd(4, .9, yes), .5, 0)) for k, t in enumerate(CALL + [2.47, 4.12])] + [crowd(7, 1.0, yes) for _ in range(5)], -17, .3, .3, .02, hp=130)
# against him: an angry crowd and men who boo, lower, three beats with the weight on the second, as in iugula
def no():
    i, a, b = P([(316640, 1, 2.4), (316640, 4, 5.4), (316640, 8, 9.4), (333391, .5, 1.9), (333391, 2.2, 3.6), (333393, .25, 1.1), (343955, .05, 1.4), (249807, .4, 1.5)]); return beats(speed(clip(i, a, b, 'c_no'), R(.78, .92)), [(0, .15, .6), (.2, .3, 1), (.58, .34, .7)])
put('local', 'c_no', [crowd(9 if k % 2 else 6, 1.15, no) for k in range(12)], -17, .3, .3, .02, hp=110)
one = [clip(249807, .4, 1.6, 'c_lone'), clip(45603, 0, .5, 'c_lone'), clip(45604, 0, .5, 'c_lone'), clip(45605, 0, .44, 'c_lone'), clip(343955, .05, 1.0, 'c_lone')]
put('local', 'c_lone', [beats(speed(one[0], .95), [(0, .2, 1), (.3, .45, .8)]), beats(speed(one[4], .8), [(0, .16, .6), (.22, .3, 1), (.6, .3, .6)]), speed(one[1], .82), speed(one[2], .8), speed(one[3], .84), beats(speed(one[0], 1.05), [(0, .16, .6), (.22, .3, 1), (.6, .3, .6)])], -19, .15, .15, .01, hp=150)
put('local', 'c_cough', [near(clip(i, a, b, 'c_cough'), .07, .05, .15) for i, a, b in ((154434, 0, .38), (325569, .95, 1.9), (325569, 2.8, 3.4), (98676, .5, 1.5), (319363, .1, .95), (390361, .5, 1.3), (432380, .85, 1.75))], -20, .15, .15, .008, hp=150)
os.makedirs(OUT, exist_ok=True)
for k, (out, idx) in packs.items(): save(f'end_{k}', np.concatenate(out)); json.dump(idx, open(f'{OUT}/end_{k}.json', 'w'))
USED.pop('', None); used('end')
