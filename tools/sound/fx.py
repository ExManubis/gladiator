# Single sounds cut from recordings: fights, feet, beasts, works. Everything goes into one file, fx.wav, with a list of places in it.
# Numbers are Freesound ids. A tick at 0.1 s lets the player find how much the mp3 decoder shifted the file.
from lib import *
rng = np.random.default_rng(95); idx, out = {}, []; pos = .25
def hits(i, a=0, b=None, dur=.8, gap=.12, floor=.12, why='', most=99, skip=()):      # every hit of a recording as a sound of its own
    x = clip(i, a, b, why); o = onsets(x, gap, floor); r = []
    for k, t in enumerate(o):
        if k in skip or len(r) >= most: continue
        end = min(t + dur, o[k + 1] - .012 if k + 1 < len(o) else 1e9); y = x[int(t * SR):int(end * SR)]
        if len(y) > .04 * SR: r.append(fade(tail(y), .0008, min(.06, len(y) / SR / 3)))
    return r
def one(i, a=0, b=None, why='', **k): r = hits(i, a, b, why=why, most=1, **k); return r[0] if r else fade(clip(i, a, b, why), .002, .03)
def mix(dur, *parts):                                   # parts: (sound, level, start) with the levels measured on their loudest 60 ms
    y = np.zeros(int(dur * SR), np.float32)
    for x, g, t in parts: add(y, x / loudest(x, .06) * g, t * SR)
    return y
# ---- the room out of the recordings: the engine adds the echo of the place, so nothing here may bring its own
def dry(x, T, wait=.035, floor=.1):
    """Suppresses late reverberation. T: echo time of the room in s, one number or {Hz: s}. What a room with that echo time still holds of the sound of `wait` seconds ago is taken out of each moment and pitch."""
    from scipy.signal import stft, istft
    n, h = 1024, 256; pad = np.r_[np.zeros(n), x, np.zeros(n)]; f, t, X = stft(pad, SR, nperseg=n, noverlap=n - h); P = np.abs(X) ** 2; k = max(1, round(wait * SR / h)); T = np.interp(np.log2(np.maximum(f, 40)), np.log2(list(T)), list(T.values()))[:, None] if isinstance(T, dict) else T
    S = P.copy(); a = np.exp(-13.8 * h / SR / T); a = np.broadcast_to(a, (len(f), 1))[:, 0]                # S: smoothed power that falls no faster than the room
    for j in range(1, S.shape[1]): S[:, j] = np.maximum(P[:, j], a * S[:, j - 1])
    late = np.zeros_like(P); late[:, k:] = S[:, :-k] * (a ** k)[:, None]; g = np.clip(1 - np.sqrt(late / (P + 1e-12)) * .9, floor, 1); g[:, 1:-1] = (g[:, :-2] + 2 * g[:, 1:-1] + g[:, 2:]) / 4
    return istft(X * g, SR, nperseg=n, noverlap=n - h)[1][n:n + len(x)].astype(np.float32)
def near(x, s=.05, hold=.03, loud=.32):                 # lets the sound die away with time constant s once its last loud moment is over
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); k = np.flatnonzero(e > loud * e.max())[-1] / SR + hold; return x * np.exp(-np.maximum(0, np.arange(len(x)) / SR - k) / s).astype(np.float32)
def ring(x, s=.05, hold=.04):
    """Struck metal: the narrow lines of its ring stay, the broad haze between them (the room) dies away with time constant s."""
    from scipy.signal import stft, istft
    from scipy.ndimage import median_filter
    n, h = 1024, 256; f, t, X = stft(np.r_[np.zeros(n), x, np.zeros(n)], SR, nperseg=n, noverlap=n - h); P = np.abs(X); k = P.sum(0).argmax(); w = np.sqrt((P[:, k + 6:k + 60] ** 2).mean(1)); line = np.clip((w / (median_filter(w, 31) + 1e-9) - 1.5) / 1.5, 0, 1)[:, None]
    fall = np.exp(-np.maximum(0, (np.arange(P.shape[1]) - k) * h / SR - hold) / s)[None]; return istft(X * (line + (1 - line) * fall), SR, nperseg=n, noverlap=n - h)[1][n:n + len(x)].astype(np.float32)
def damp(x, s, hold=.02): t = np.arange(len(x)) / SR; return x * np.exp(-np.maximum(0, t - hold) / s).astype(np.float32)
LEVEL = dict(clash=-16.6, helmet=-17.6, shield=-17.5, bash=-19.6, body=-24, fall=-12.8, whoosh=-14.5, effort=-11.2, pain=-11.2, breath=-17.9, armour=-18.3, sand=-19.2, tread=-19.3, stone=-25, marble=-23.8, wood=-22, roar=-7.8, neigh=-10.2, snort=-19.1, hoof=-20.3, sparrow=-16, swift=-14.7, wings=-29.9, creak=-21.4, gate=-14.1, chain=-20.4, lift=-14.6, flap=-15.8, rope=-23.7, drip=-16.8, call=-11.7,
    swing=-14.5, swing_big=-13, slice=-18, stab=-19, pull=-20, hack=-17, scrape=-18, drops=-24, spurt=-20, collapse_gear=-15, ui_move=-24, ui_pick=-21, ui_back=-22, ui_open=-20, ui_mark=-23)   # loudest 80 ms of the middle version, dB. The first line is what the file had before
def put(name, xs, peak=.85, end=.05, hp=60, start=.0008):
    global pos
    lv = [loudest(x, .08) for x in xs]; med = np.median(lv); ys = []
    for x, l in zip(xs, lv):
        x = filt(x, 'highpass', hp); x = x * (med / l) ** .6; x = fade(tail(x, .008), start, min(end, len(x) / SR / 2)); xs_peak = np.abs(x).max(); x = x / xs_peak * peak * min(1, (l / med) ** .4 + .1); ys.append(x)
    want = db(LEVEL[name] + .4) / .8; g = 1.0
    for _ in range(12): g *= want / np.median([loudest(softclip(np.clip(x * g, -4, 4), .6), .08) for x in ys])
    for x in ys:
        x = softclip(x * g, .6) * .8   # room for what the mp3 adds to the peaks
        idx.setdefault(name, []).append([round(pos, 4), round(len(x) / SR, 3)]); z = np.concatenate([x, np.zeros(int(.09 * SR), np.float32)]); out.append(z); pos += len(z) / SR
    print(f'{name:8s} {len(xs):2d}  lengths {min(len(x) for x in ys) / SR:.2f} to {max(len(x) for x in ys) / SR:.2f} s', flush=True)
P = lambda L: L[rng.integers(len(L))]; R = lambda a, b: rng.uniform(a, b)

# ---- raw material
swords = [damp(ring(one(i, dur=1.0, why='blade')), .13, .05) for i in (326782, 326795, 326800, 326838, 326841, 326848, 326851)] + hits(326802, dur=.45, gap=.1, why='blade', most=5); knives = [damp(ring(one(i, dur=.9, why='blade')), .1, .04) for i in (118799, 118796)]   # held in a hand, a blade rings short
plate = [damp(ring(one(i, dur=.6, why='helmet, blade')), .1, .04) for i in (386113, 386114, 386111, 386108)]; pans = [one(i, dur=.8, why='helmet') for i in (164573, 164574, 164578, 164579, 164581)]
thud = [near(one(i, dur=.4, why='shield, falls'), .04) for i in (13871, 13872, 13887, 13888, 164582, 164585)] + [near(x, .04) for x in hits(203086, dur=.3, gap=.3, why='shield, falls', most=2) + hits(386007, dur=.3, gap=.5, why='falls', most=2)]; clank = [one(i, dur=.7, why='shield boss') for i in (164561, 164562, 164219, 164220)]
planks = [near(dry(one(i, dur=.6, why='shield'), T), .05) for i, T in ((349264, .25), (349263, .3), (349265, .33), (349266, .33), (349269, .5), (349270, .26), (349272, 1.0), (386226, .5), (386224, .5))]; doors = [near(dry(x, .22), .06) for x in hits(336391, dur=.3, gap=.12, why='shield', most=8) + hits(178991, dur=.3, gap=.2, why='shield', most=8) + hits(389798, dur=.35, gap=.3, why='shield', most=2)]; knocks = [one(i, dur=.45, why='shield') for i in (406270, 406271, 406273, 406275, 406277)]
flesh = hits(413292, dur=.3, gap=.3, why='blow to the body', most=12); slaps = hits(326954, dur=.3, gap=.3, why='blow to the body', most=8); chops = hits(269484, dur=.35, gap=.3, why='blow to the body', most=5); cloth = [near(dry(one(389999, dur=.6, why='body'), 1.2), .05)]
falls = [near(dry(one(i, dur=.8, floor=.3, why='fall'), {250: .35, 1000: .7, 4000: 1.1}), .07) for i in (346692, 346693, 346694, 346695)] + [near(dry(one(i, dur=d, why='fall'), .4), .06) for i, d in ((187136, .3), (389665, .6))]
grit = [dry(x, .3) for x in hits(353799, dur=.6, gap=.45, why='sand', most=6)]
leather = [dry(clip(264653, .08, .5, 'armour'), .5), clip(396429, .3, .8, 'armour'), clip(396429, .75, 1.35, 'armour'), clip(389170, .08, .5, 'armour')]
jingle = [filt(speed(clip(i, a, b, 'armour'), r), 'highpass', 500) for i, a, b, r in ((137252, 5.9, 6.6, .55), (137252, 7.0, 7.7, .6), (95005, 2.0, 2.6, .55), (95005, 4.9, 5.5, .5), (182713, 9, 9.6, .5), (182713, 15, 15.7, .55))]
print('hits found: doors', len(doors), 'flesh', len(flesh), 'slaps', len(slaps), 'chops', len(chops), 'grit', len(grit), 'swords', len(swords))

# ---- the fight. Kitchen and training blades are lighter than a gladius, so they run slower and get weight from a struck plate.
put('clash', [mix(1.1, (speed(s, r := R(.74, .9)), 1, 0), (speed(P(plate), R(.7, .9)), .45, R(0, .003)), *([(speed(P(knives), R(.6, .75)), .3, .002)] if k % 3 == 0 else [])) for k, s in enumerate(swords)], end=.25, hp=120)
put('helmet', [mix(.8, (damp(speed(p, R(.62, .85)), R(.07, .14)), 1, 0), (damp(speed(P(plate), R(.65, .85)), .08), .6, .001), (damp(speed(P(swords), R(.8, .95)), .08), .35, 0), (speed(P(thud), R(.9, 1.2)), .5, 0)) for p in pans + pans], end=.12, hp=90)
wood = planks + doors[-4:]
put('shield', [mix(.75, (damp(speed(w, R(.82, 1.05)), R(.09, .2)), 1, 0), (speed(P(knocks), R(.8, 1)), .4, 0), (damp(speed(P(swords), R(.75, .92)), .06), .38, 0), (speed(P(thud), R(1, 1.35)), .5, 0), *([(damp(speed(P(clank), R(.9, 1.1)), .15), .45, .004)] if k % 3 == 1 else [])) for k, w in enumerate(wood[:12])], end=.1)
put('bash', [mix(.8, (speed(d, R(.75, .95)), 1, 0), (damp(speed(P(planks), R(.7, .9)), .2), .8, .003), (speed(P(flesh), R(.55, .7)), .6, .012), (damp(speed(P(clank), R(.7, .9)), .2), .5, 0)) for d in doors[:4] + doors[8:12]], end=.12, hp=50)
put('body', [mix(.5, (speed(f, R(.5, .68)), 1, 0), (speed(P(slaps + chops), R(.6, .8)), .5, .001), (speed(P(thud), R(1.1, 1.5)), .7, 0), (damp(cloth[0], .06), .4, .005)) for f in flesh[:10]], end=.08)
put('fall', [near(mix(1.1, (speed(f, R(.85, 1.02)), 1, 0), (speed(P(grit), R(.7, .9)), .45, .02), (near(speed(P(grit), R(.75, 1)), .06), .3, R(.15, .3)), (P(leather), .3, 0), (P(jingle), .16, R(0, .05)), *([(damp(speed(P(planks), .8), .15), .5, R(.12, .3))] if k % 2 else [])), .08, .06, .1) for k, f in enumerate(falls + falls[:3])], end=.2, hp=45)
def swish(i, a=0, b=None): x = filt(clip(i, a, b, 'whoosh'), 'highpass', 170, 3); e = np.convolve(np.abs(x), np.ones(2205) / 2205, 'same'); k = e.argmax(); return fade(x[max(0, k - int(.2 * SR)):k + int(.24 * SR)].copy(), .05, .12)
put('whoosh', [speed(swish(*a), R(.8, 1.0)) for a in ((60001,), (60004,), (60007,), (60009,), (60013,), (60002,), (427823,), (72189,), (263595, .4, .8), (263595, .9, 1.25), (380488, .9, 1.4), (380488, 2.2, 2.7))], peak=.7, start=.03, hp=170, end=.1)
grunts = [near(x, .05, .03, .1) for x in hits(427972, dur=.45, gap=.4, floor=.1, why='effort', most=13, skip=(1, 3, 10)) + hits(218894, dur=.45, gap=.3, floor=.1, why='effort', most=5)]   # both recorded close, in dry rooms
print('grunts', len(grunts), [round(len(g) / SR, 2) for g in grunts]); put('effort', [g for g in grunts if len(g) > .13 * SR][:14], end=.06, hp=90, start=.004)
hurt = clip(256603, why='pain'), clip(128227, why='pain'); put('pain', [near(x, .06, .03, .12) for x in (dry(clip(221543, .23, .65, 'pain'), .6), dry(clip(399626, .5, .95, 'pain'), .4), clip(416538, 0, .45, 'pain'), clip(416545, 0, .55, 'pain'), clip(391362, .05, .9, 'pain'), clip(391362, 1.35, 2.25, 'pain'), clip(50924, 0, .4, 'pain'), *[hurt[0][int(a * SR):int((a + .65) * SR)] for a in (.28, 3.65)], *[hurt[1][int(a * SR):int((a + .4) * SR)] for a in (2.19, 8.76)])], end=.15, hp=100, start=.006)
def breaths(i, L): return [quiet(clip(i, a, b, 'breath'), 0, .12) if False else fade(filt(clip(i, a, b, 'breath'), 'highpass', 140), .05, .1) for a, b in L]
put('breath', breaths(317477, ((1.0, 2.2), (2.3, 3.6), (4.3, 5.4))) + breaths(317478, ((0, 1.6), (2.5, 4.4), (4.8, 6.4))) + breaths(163383, ((.1, 1.2), (1.2, 2.5), (2.6, 4.1))), peak=.5, end=.1, hp=140, start=.03)
put('armour', [mix(.8, (speed(P(leather), R(.8, 1.05)), 1, 0), (jingle[k % 6] * np.hanning(len(jingle[k % 6])), .35, R(0, .1)), (P(leather), .5, R(.1, .25))) for k in range(8)], peak=.5, start=.02, end=.12, hp=110)

# ---- cuts and blood
cut = lambda i, a, b, why: fade(clip(i, a, b, why), .004, .02)
def lead(x, v=.07): e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); return x[max(0, np.flatnonzero(e > v * e.max())[0] - 200):].copy()   # nothing unheard before the sound begins
def stretch(x, k):                                      # k times longer at the same pitch: short overlapping pieces of the recording, each laid where it fits the last one best
    n, h = int(.05 * SR), int(.0125 * SR); w = np.hanning(n); m = int(len(x) * k); x = np.r_[np.zeros(300), x, np.zeros(n + 700)]; y = np.zeros(m + 2 * n); s = np.zeros(m + 2 * n); p = 300
    for j in range(0, m, h):
        a = 300 + int(j / k); near_ = x[p + h:p + h + n] if j else x[a:a + n]; best = a
        if j and len(near_) == n: q = [(x[a + d:a + d + n] @ near_) / (np.linalg.norm(x[a + d:a + d + n]) + 1e-6) for d in range(-280, 281, 14)]; best = a - 280 + 14 * int(np.argmax(q))
        y[j:j + n] += x[best:best + n] * w; s[j:j + n] += w; p = best
    return (y / np.maximum(s, .1))[:m].astype(np.float32)
def sweep(i, r, len_, k=1, a=0, b=None, why='swing', hp=80):  # a stick through the air, slowed down to the length of a sword or a trident; the loudest moment sits a little past the middle
    x = stretch(speed(filt(clip(i, a, b, why), 'highpass', hp / r, 3), r), k); e = np.convolve(np.abs(x), np.ones(2205) / 2205, 'same'); k = e.argmax(); n = int(len_ * SR); a = max(0, k - int(.5 * n)); x = lead(x[a:a + n]); return fade(x, min(.12, len(x) / SR * .3), min(.2, len(x) / SR * .4))
def pour(x, n): w = fade(filt(x, 'highpass', 900), .03, .08); return mix(n, (w, 1, 0)) if len(w) < n * SR else w[:int(n * SR)]
edge = [clip(i, why='swing') for i in (395264, 75544, 75542, 75536)]    # thin things, for the hiss of the edge
put('swing', [mix(.62, (x := sweep(i, r, .58, 1.75, hp=130), 1, 0), (shelf(x, 900, 9), .3, 0), (filt(sweep(e, .7, .4, 1.4, hp=700), 'lowpass', 6000), .28, .12)) for i, r, e in ((59990, 1.1, 395264), (60027, 1.05, 75544), (60016, 1.0, 75542), (60022, .95, 395264), (60024, .95, 75536), (60023, .95, 75544), (60030, 1.0, 75542), (59992, .92, 395264), (60029, .92, 75536), (59995, .8, 75544))], peak=.75, start=.05, hp=110, end=.12)
put('swing_big', [mix(.95, (x := sweep(i, r, .9, 1.7, hp=70), 1, 0), (shelf(x, 600, 8), .25, 0), (sweep(j, .8, .7, 1.6, hp=120), .5, .08)) for i, r, j in ((60027, .68, 60030), (59990, .74, 60016), (60016, .66, 60022), (60022, .66, 59990), (60030, .66, 60027), (59992, .62, 60024), (60024, .68, 59992), (60023, .64, 60029))], peak=.8, start=.08, hp=60, end=.2)
wet = [quiet(clip(328816, a - .1, b, 'cut'), 0, .06)[int(.1 * SR):] for a, b in ((.36, .72), (.85, 1.2), (4.84, 5.07), (1.2, 1.55), (8.3, 8.6), (9.08, 9.2), (7.18, 7.5), (10.2, 10.55), (13.0, 13.3))]   # a wet cloth; a man speaks in other parts of this clip
squelch = clip(148972, .165, .45, 'cut'); melon = [cut(411743, a, b, 'stab, cut') for a, b in ((.275, .39), (.475, .53), (.695, .76), (.945, 1.01), (1.255, 1.33), (1.695, 1.765))]; out_of = [cut(411743, a, b, 'pull') for a, b in ((.53, .62), (.775, .86), (1.02, 1.12), (1.44, 1.53))]
withdraw = [cut(269483, a, b, 'pull, cut') for a, b in ((1.33, 1.49), (1.87, 1.98), (2.11, 2.33), (2.64, 2.74))]; crackle = [cut(35214, a, b, 'cut') for a, b in ((.9, 1.27), (2.43, 2.83))]; tomato = cut(188192, 1.87, 2.1, 'cut'); fruit = cut(159663, .11, .3, 'cut'); slash = cut(35213, .02, .33, 'cut')
def tear(x, r, d): x = speed(x, r); n = min(len(x), int(d * SR)); return fade(x[:n].copy(), .012, d * .55)       # the drawn part of a cut: rises fast, thins out
drawn = [slash, squelch, wet[0], crackle[1], wet[3], slash, wet[6], squelch, wet[7], crackle[0]]
put('slice', [mix(.42, (shelf(tear(x, R(.72, .95), .3), 5000, -7), 1, .012), (speed(P(melon), R(.75, .95)), .7, 0), (shelf(tear(P(wet), R(.7, .9), .22), 4000, -4), .5, .05), (speed(P(flesh), R(.6, .8)), .3, .004)) for x in drawn], peak=.7, start=.003, end=.12, hp=110)
put('stab', [mix(.32, (speed(x, R(.62, .78)), 1, 0), (speed(P(flesh), R(.5, .62)), .8, .002), (speed(P(thud), R(1.0, 1.3)), .45, 0), (shelf(damp(P(wet + [squelch]), .04), 4000, -6), .3, .025)) for x in melon + [tomato] + melon[:3]], peak=.75, end=.08, hp=60)
put('pull', [lead(mix(.34, (shelf(fade(speed(x, R(.6, .8)), .025, .09), 3000, -8), 1, 0), (shelf(tear(P(wet), R(.6, .75), .25), 2500, -8), .55, R(.02, .06)))) for x in out_of + withdraw], peak=.5, start=.012, end=.12, hp=130)
axes = [near(dry(one(386222, a, a + .5, dur=.3, why='hack'), .6), .035, .015) for a in (2.98, 5.97, 8.91, 12.0, 14.98)] + [near(dry(one(386223, a, b, dur=.25, why='hack'), .65), .035, .015) for a, b in ((0, .35), (.38, .7))] + [near(one(196563, .2, .5, dur=.2, why='hack'), .04)] + [near(dry(one(419928, a, a + .4, dur=.25, why='hack'), .25), .04, .015) for a in (4.2, 6.45)]
bite = [filt(damp(speed(clip(159645, a, a + .16, 'hack'), .8), .05), 'highpass', 400) for a in (1.3, 1.6, 5.6)]    # wood that holds the edge gives a short creak
put('hack', [mix(.42, (speed(x, R(.82, 1.0)), 1, 0), (damp(speed(P(planks[:4]), R(.75, .95)), .06), .6, .002), (damp(P(swords), .03), .3, 0), (fade(P(bite), .02, .05), .14, R(.06, .11))) for x in axes], peak=.85, end=.08, hp=70)
rasp = [clip(i, a, b, 'scrape') for i, a, b in ((348082, .04, .35), (348083, .24, .43), (348083, .46, .71), (182694, 2.36, 2.73), (182694, 1.68, 2.07), (182694, 6.78, 7.33), (398396, .34, .72), (319532, .46, .72), (336590, .09, .31), (336592, .09, .31), (118795, .3, .56), (336586, .05, .32))]
put('scrape', [near(mix(.5, (shelf(fade(speed(x, R(.55, .75)), .015, .1), 5000, -7), 1, .004), (damp(speed(P(swords), R(.75, .95)), .04), .5, 0), (damp(speed(P(planks), 1.1), .03), .25, 0)), .05, .02, .2) for x in rasp], peak=.65, start=.002, end=.1, hp=220)
paper = [(i, t) for i, ts in ((336407, (.35, .93)), (336410, (.57, 1.25)), (336411, (.83, 1.02)), (336412, (.27,)), (336413, (.47, 2.12)), (336414, (.56,)), (336415, (.41, 1.23)), (336417, (.83, 1.4)), (336419, (.4, .98)), (336420, (.62, 1.34))) for t in ts]
drop = [near(filt(clip(i, t - .006, t + .09, 'drops'), 'highpass', 260, 3), .02, .006) for i, t in paper]
def specks(n, d): return [z for t in np.sort(rng.uniform(0, d, n)) for z in ((shelf(speed(P(drop), R(.6, .95)), 2500, -8), R(.45, 1), t), (damp(filt(speed(P(grit)[:int(.1 * SR)], R(.9, 1.2)), 'highpass', 500), .012), R(.12, .25), t + .003))]
put('drops', [mix(d + .14, *specks(n, d)) for n, d in ((3, .35), (2, .2), (4, .5), (3, .45), (5, .6), (2, .3), (4, .4), (3, .55))], peak=.5, start=.003, end=.06, hp=180)
spill = [clip(i, a, b, 'spurt') for i, a, b in ((174637, .2, .6), (174637, 1.76, 2.2), (174637, 3.62, 4.05), (174637, 5.15, 5.6), (186747, .005, .4), (166964, .03, .5), (166964, .35, .78), (319418, .3, .8))]
put('spurt', [near(lead(mix(.52, (shelf(fade(speed(x, R(.62, .8)), .03, .2)[:int(.48 * SR)], 2500, -11), 1, 0), (shelf(fade(P(wet).copy(), .02, .1), 3000, -8), .4, R(0, .08)), (P(drop), .3, R(.3, .42)))), .06, .03, .25) for x in spill], peak=.55, start=.015, end=.15, hp=150)
heavy = [near(dry(one(389630, dur=.5, why='gear'), .5), .06)] + [x for x in thud[-4:]]; iron = [near(ring(damp(one(i, dur=.5, why='gear'), .06, .03)), .05) for i in (386213, 386214, 386215)]
put('collapse_gear', [near(mix(1.0, (speed(P(heavy), R(.6, .75)), 1, 0), (damp(speed(planks[k], R(.62, .75)), .08), .75, .002), (speed(P(grit), R(.65, .8)), .5, .02), (shelf(speed(P(iron), R(.55, .7)), 4000, -6), .45, (t := R(.1, .22))), (speed(P(thud), .9), .4, t), (near(speed(P(grit), R(.8, 1)), .05), .28, t + .03), (damp(speed(P(planks), .7), .05), .3, t + R(.12, .2)), (P(jingle), .1, t)), .08, .06, .1) for k in range(8)], end=.15, hp=45)

# ---- menus: wood, leather, bronze, cloth, close and short
tap = [near(one(i, dur=.15, why='menu'), .015, .008) for i in (144943, 406273, 406275)] + [near(x, .015, .008) for x in hits(144947, dur=.12, gap=.12, why='menu', most=3)]; copper = [clip(331965, a, b, 'menu') for a, b in ((2.63, 2.72), (3.36, 3.46), (4.16, 4.25), (5.64, 5.76))]; hide = [clip(127555, a, b, 'menu') for a, b in ((1.32, 1.46), (3.85, 4.06), (4.56, 4.70), (4.80, 4.96), (5.36, 5.49))]; linen = [clip(14186, a, b, 'menu') for a, b in ((.1, .36), (1.66, 1.87), (2.0, 2.4))]
put('ui_move', [near(mix(.12, (shelf(speed(tap[k], 1.15), 3000, -6), .6, 0), (fade(speed(hide[k], 1.3), .004, .03), .5, .002)), .02, .01) for k in range(4)], peak=.4, end=.03, hp=160)
put('ui_pick', [near(mix(.24, (speed(tap[k + 1], .85), 1, 0), (damp(speed(copper[k], .42), .05), .32, .004), (fade(speed(hide[k + 1], 1), .004, .04), .3, .01)), .04, .02) for k in range(4)], peak=.5, end=.05, hp=110)
put('ui_back', [near(mix(.2, (fade(speed(linen[k], 1.1), .01, .08), .8, 0), (shelf(speed(tap[k], .62), 1500, -8), .8, .05)), .03, .02) for k in range(3)], peak=.45, end=.05, hp=90, start=.005)
put('ui_open', [near(mix(.55, (fade(hide[k + 1].copy(), .02, .05), .6, 0), (fade(speed(hide[k + 2], .8), .02, .06), .6, .16), (speed(tap[k + 2], .55), 1, .11), (damp(speed(copper[k], .3), .07), .22, .115), (fade(speed(linen[k], .9), .02, .1), .35, .05)), .05, .03) for k in range(3)], peak=.5, end=.08, hp=70, start=.008)

# ---- feet
dust = [quiet(x, max(0, len(x) / SR - .12), len(x) / SR) if len(x) > .3 * SR else x for x in hits(431893, dur=.42, gap=.3, floor=.2, why='sand', most=12)]
sand = [near(mix(.5, (speed(g, R(.72, .9)), 1, 0), (speed(P(dust), R(.8, 1)), .5, .005)), .05, .03) for g in grit] + [near(mix(.5, (speed(d, R(.75, .95)), 1, 0), (speed(P(grit), R(.7, .85)), .45, .01)), .05, .03) for d in dust[:8]]
soft = lambda xs, f, g: [shelf(x, f, g) for x in xs]
put('sand', soft(sand, 3500, -5), peak=.6, start=.003, end=.12); put('tread', soft([near(mix(.45, (speed(s, R(.75, .9)), 1, 0), (speed(P(thud), R(.8, 1.1)), .55, 0)), .05, .03) for s in sand[:12]], 3000, -6), peak=.6, start=.002, end=.12)
stone = hits(422756, dur=.3, gap=.2, why='stone') + hits(422762, dur=.3, gap=.2, why='stone') + [quiet(np.r_[x, x[-int(.05 * SR):]], len(x) / SR - .06, len(x) / SR)[:len(x)] for x in hits(219673, dur=.3, gap=.3, floor=.2, why='stone', most=9)]; put('stone', [near(x, .035, .02, .2) for x in stone], peak=.55, end=.06, hp=90)
put('marble', [near(x, .035, .02, .2) for x in hits(427684, dur=.32, gap=.3, floor=.2, why='marble', most=11)[1:]], peak=.5, end=.08, hp=90)
put('wood', [near(dry(x, .35), .045, .02, .2) for x in hits(392483, dur=.34, gap=.25, floor=.15, why='wood', most=8)] + [near(dry(x, .95), .04, .02, .2) for x in hits(405112, dur=.4, gap=.5, floor=.2, why='wood', most=7)], peak=.55, end=.08, hp=55)

# ---- beasts. Only recordings of the animals themselves.
def calls(i, L, why, T=0): return [fade(near(dry(clip(i, a, b, why), T), .08, .05, .12) if T else clip(i, a, b, why), .03, .15) for a, b in L]
put('roar', calls(223978, ((1.0, 2.0), (3.2, 5.4), (6.9, 9.1), (10.4, 12.3), (13.6, 15.4)), 'lion', .7) + calls(69571, ((1.5, 2.5), (4.6, 5.8), (7.3, 8.6), (9.8, 10.9)), 'lion'), end=.25, hp=50, start=.02)
put('neigh', calls(149024, ((3.35, 5.45), (5.4, 6.8)), 'horse') + calls(347036, ((1.35, 3.3),), 'horse'), end=.2, hp=120, start=.01)
put('snort', calls(397236, ((.35, 1.0), (1.85, 2.4)), 'horse') + [quiet(clip(400702, a, b, 'horse'), 0, .4)[int(.4 * SR):] for a, b in ((5.9, 7.2), (17.4, 18.7))] + calls(275388, ((.55, 1.1),), 'horse'), end=.12, hp=90, start=.01)
put('hoof', hits(159498, .3, 7.5, dur=.3, gap=.2, floor=.3, why='horse', most=8), peak=.6, end=.08)
put('sparrow', [fade(filt(x, 'highpass', 1800), .02, .06) for x in (clip(369546, 0, 1.0, 'sparrow'), clip(369546, .95, 2.0, 'sparrow'), clip(369546, 1.7, 2.8, 'sparrow'), clip(182503, .1, 1.3, 'birds'), clip(182503, 2.2, 4.1, 'birds'))], peak=.5, hp=1500, start=.02)
put('swift', [fade(filt(x, 'highpass', 2500), .15, .3) for x in (clip(395629, 2.3, 5.2, 'swift'), clip(395629, 11.0, 14.4, 'swift'))], peak=.5, hp=2500, start=.1, end=.3); put('wings', [filt(clip(207387, .25, 2.2, 'pigeon'), 'highpass', 350)], peak=.45, hp=300, end=.4)

# ---- timber, iron, rope, cloth, water
creaks = [near(speed(dry(clip(i, a, b, 'creak'), T), r), .08, .05, .2) for i, a, b, r, T in ((159645, .55, 1.0, .5, .25), (159645, 1.2, 2.0, .55, .25), (159645, 4.2, 4.7, .5, .25), (159645, 5.4, 6.2, .5, .25), (104102, .07, .75, .55, .5), (104103, 0, 1.5, .6, .8), (214872, 1.5, 3.4, .7, .5), (273466, .9, 2.6, .6, {250: .25, 2000: .35, 8000: 1.0}))]
put('creak', creaks, peak=.6, start=.03, end=.2, hp=70); slam = [near(dry(one(i, a, dur=d, floor=.3, why='gate'), T), .06) for i, a, d, T in ((402465, 2.9, .5, .35), (402464, 6.0, .5, .35), (216872, .1, .4, .1), (335764, .3, .4, .3), (335754, 0, .4, .3))]   # doors from ordinary rooms; the plank that fell in a hall is gone
put('gate', [mix(2.8, (creaks[a], .5, 0), (speed(slam[b], .78), 1, len(creaks[a]) / SR * .8), (speed(P(thud), .7), .7, len(creaks[a]) / SR * .8), (speed(P(clank), .7), .3, len(creaks[a]) / SR * .8 + .05)) for a, b in ((4, 0), (5, 1), (7, 3), (1, 4))], start=.02, end=.3, hp=45)
chains = [load(f'{VSCO}/Miscellania Raw/Misc 1/chain_grind.wav')]; chain = filt(chains[0], 'highpass', 120); n = len(chain) / SR; drag = clip(245462, 0, 8, 'chain')
put('chain', [fade(speed(drag[int(a * SR):int(b * SR)].copy(), .7), .05, .3) for a, b in ((.2, 1.3), (2, 3.2), (4.9, 6.0))] + [fade(chain[int(a * SR):int((a + 1.3) * SR)].copy(), .03, .3) for a in np.linspace(0, max(0, n - 1.4), 3)], peak=.55, start=.03, end=.3, hp=100)
crank = clip(395042, 0, 6.7, 'lift'); put('lift', [mix(4.2, (fade(speed(crank[int(a * SR):int((a + 2.4) * SR)].copy(), .6), .1, .4), 1, 0), (P(creaks[:6]), .4, R(.3, .8)), (P(creaks[:6]), .4, R(1.6, 2.4)), (fade(speed(drag[:2 * SR].copy(), .6), .2, .6), .25, .3), (speed(P(slam[:2]), .6), .9, 3.5)) for a in (0, 1.7, 3.6)], start=.05, end=.3, hp=45)
put('flap', [filt(near(dry(clip(i, a, b, 'awning'), .6), .07, .04, .2) if i in (389170, 244976, 244977, 244979) else clip(i, a, b, 'awning'), 'highpass', 70) for i, a, b in ((389170, 0, .62), (244976, 0, .65), (244977, 0, .7), (244979, 0, .5), (280205, 3.6, 5.0), (280205, 6.2, 7.6), (78966, 1.6, 3.0))], peak=.6, start=.02, end=.15, hp=70)
put('rope', [quiet(x, len(x) / SR * .7, len(x) / SR) for x in hits(181936, dur=.35, gap=.3, floor=.35, why='awning ropes', most=8)], peak=.45, hp=250, end=.1)
put('drip', [one(i, dur=.35, why='drip') for i in (166315, 166316, 166317, 166318, 166320, 166321)], peak=.5, hp=200)
put('call', [near(dry(x, T), .06, .04, .15) for x, T in ((clip(221548, .15, 1.95, 'far call'), .25), (clip(45603, 0, .5, 'far call'), .45), (clip(45604, 0, .5, 'far call'), .42), (clip(45605, 0, .43, 'far call'), .4))], hp=150, start=.01, end=.12)
put('ui_mark', [shelf(speed(clip(409608, a, b, 'menu'), r), 3000, -5) for a, b, r in ((.04, .52, 1.0), (.69, 1.25, 1.1), (.04, .52, .88))], peak=.45, start=.03, end=.12, hp=140)   # a brush over canvas
USED.pop('', None); tick = np.zeros(int(.25 * SR), np.float32); tick[int(.1 * SR)] = .9; save('fx', np.concatenate([tick] + out)); json.dump(idx, open(f'{OUT}/fx.json', 'w')); used('fx')
