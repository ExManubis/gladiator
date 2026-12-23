# The audience, from recordings of real crowds. Several recordings lie over each other at slightly different speeds, so that
# single voices and words drown. Numbers are Freesound ids, then the seconds that may be used (clean of loudspeakers, beeps, near words).
from lib import *
rng = np.random.default_rng(80)
# Recordings made in the open come first. Halls (concert, theatre, basketball, vaulted gate) are out: their echo cannot be taken away again.
LOWCUT = {198329: 260, 198344: 260, 198938: 200, 198939: 200, 102101: 200, 102104: 200, 233582: 380, 242861: 260, 37812: 220, 360620: 150, 380400: 160, 274516: 170, 199340: 120, 407097: 150}   # Hz: firework rumble, engines, wind on the microphone
def clip(i, a=0.0, b=None, why='', _raw=clip): x = _raw(i, a, b, why); return filt(x, 'highpass', LOWCUT[i], 4) if i in LOWCUT else x
MURMUR = [(354057, .6, 5), (354057, 5.8, 10.4), (354058, 2, 10.5), (244947, 0, 16.4), (199340, 10, 25), (23640, 0, 13), (340928, 0, 6.2), (340969, 0, 6.4), (340971, 0, 9.4), (189822, 4.3, 15.5), (274516, 3.7, 6.6)]
NEAR = [(199340, 0, 14), (199340, 12, 25), (23640, 0, 13), (340966, 0, 6.1), (340967, 0, 7.5), (340969, 0, 6.4), (340971, 0, 9.4), (244947, 0, 16.4), (346960, 0, 12), (406160, 0, 8.4)]
ROAR = [(397434, .5, 18.5), (397434, 5, 20), (369419, 0, 14), (369419, 12, 27), (214147, 0, 13.5), (410866, 0, 6), (18365, 0, 9.5), (242861, 0, 6.2), (380398, .3, 4.3)]
KEEN = [(380400, 0, 9), (380398, .3, 4.3), (410868, .2, 3.5), (360620, 0, 6.3), (346685, 0, 10), (346685, 9, 20), (346689, 4.4, 18), (365132, .5, 8.5), (139973, .3, 11)]
CLAPS = [(57587, 0, 5.7), (198320, 0, 11), (198938, .9, 9.8), (198939, 0, 10.8), (102101, 2.1, 6.8), (102104, 3.3, 7.8), (360620, 0, 6.3), (414292, 9, 17), (261617, 5, 17), (37812, 3.2, 7.9), (233582, 12, 20.5), (346684, 4.6, 8.4)]
CRISP = [(397434, 2, 11.5), (397434, 9.5, 20), (360620, 0, 6.3), (380398, .3, 4.3), (410868, .2, 3.5), (346684, .2, 8.5)]      # single claps and voices stand out in these
ref = lambda ids: np.median([(lambda b: b - b[10:20].mean())(bands(clip(i, a, b, 'tone'))) for i, a, b in ids], 0)
TALK, SHOUT = ref([(354057, .6, 10), (354058, 2, 10.5), (199340, 10, 25), (340971, 0, 9.4)]), ref([(397434, .5, 18.5), (369419, 0, 27), (214147, 0, 13.5)])

def strand(rng, pool, dur, rate=(.94, 1.06), tone=None, name='', cut=(4, 9), lap=1.4):
    """One seamless ring of sound out of pieces of real recordings that fade into each other."""
    n = int(dur * SR); out = np.zeros(n, np.float32); t = 0; last = None; at0 = rng.integers(n); L = int(lap * SR)
    while t < n:
        k = rng.integers(len(pool))
        if pool[k][0] == last and len({p[0] for p in pool}) > 1: continue
        i, a, b = pool[k]; last = i; r = rng.uniform(*rate); d = min(rng.uniform(*cut), (b - a) / r); left = (n - t) / SR
        if left - (d - lap) < lap * 1.6: d = min((b - a) / r, left + lap); 
        s = rng.uniform(a, max(a, b - d * r)); x = speed(clip(i, s, s + d * r, name), r); x = x[:n - t + L]; x = match(x, tone) if tone is not None else x; x /= x.std() + 1e-9
        m = min(L, len(x) // 2); w = np.sin(np.linspace(0, np.pi / 2, m)); x[:m] *= w; x[-m:] *= w[::-1]; add_wrap(out, x, at0 + t); t += len(x) - m
    return out
def ring_filter(x, kind, f): return filt(np.r_[x[-SR:], x], kind, f)[SR:]
def bed(name, dur, layers, tone, rms, low=85):
    y = np.stack([sum(g * strand(rng, pool, dur, tone=tone, name=name, **o) for pool, g, o in layers) for _ in range(2)])      # left and right share no piece at the same moment
    y = np.stack([ring_filter(c, 'highpass', low) for c in y]); y *= db(rms) / y.std(); save(name, softclip(y, .75), loop=True); return y

if __name__ == '__main__':
    bed('crowd_murmur', 52, [(MURMUR, 1, {}), (MURMUR, .6, dict(rate=(.9, 1.0))), (MURMUR, .35, dict(rate=(1.0, 1.12)))], TALK, -21)
    bed('crowd_excited', 52, [(ROAR, 1, {}), (CRISP, .7, dict(rate=(.92, 1.02))), (KEEN, .5, dict(rate=(.88, 1.04)))], SHOUT, -19)
    bed('crowd_near', 46, [(NEAR, 1, dict(rate=(.93, 1.0))), (NEAR, .9, dict(rate=(1.0, 1.08))), (NEAR, .7, dict(rate=(.9, 1.1)))], None, -21)
    bed('crowd_clap', 38, [(CLAPS, 1, {}), (CLAPS, .6, dict(rate=(.9, 1.0))), (KEEN, .3, {})], None, -22.4, 170)

    # ---- the whole house at once: one large crowd carries it, many smaller ones answer within half a second
    BIG = [(397434, 0, 9.5), (397434, 9.5, 20), (369419, 0, 9), (369419, 12, 19), (214147, 0, 15.5), (242861, 0, 6.2)]
    SMALL = [(380398, .3, 4.3), (380400, 0, 4), (380400, 0, 9), (410868, .2, 3.5), (360620, 0, 6.3), (346685, 3.8, 10), (346685, 9.4, 19), (346689, 4.4, 13), (346689, 9.4, 18), (346684, .2, 8.5), (365132, .5, 9), (139971, .2, 8.5), (139972, .2, 7), (139973, .2, 12), (333404, 0, 3.2), (333405, 0, 4.6), (333420, .1, 2.8), (354038, .05, 3.7)]
    OOH = [(324890, .8, 4.3), (324890, 6.2, 9.8), (324890, 11.7, 15.4), (198329, .35, 2.6), (198344, 1.65, 4.2), (333398, .2, 2.6), (333399, .7, 3.2)]
    BOO = [(333391, 0, 6), (333393, 0, 2.7), (316640, 0, 7), (316640, 4, 11)]
    GASP = [(324895, .7, 2.2), (324895, 3.3, 4.8), (324895, 5.8, 7), (232263, .33, 1.1), (349692, .8, 1.36), (333396, .05, 1), (333402, .05, 1.1), (333412, .1, 2.4)]
    TRIM = dict(cheer4=-.8, groan1=-1.5, mitte=-.4, iugula=-.3)      # dB, so that each file keeps the loudness that the mix was set for
    def house(name, dur, parts, rms=-15, end=3.2):
        """parts: (pool, how many, level, first moment, spread of the moments, slowest and fastest speed, seconds to swell)"""
        n = int(dur * SR); y = np.zeros((2, n), np.float32)
        for c in range(2):
            for pool, many, g, t0, spread, r0, r1, swell in parts:
                for k in rng.permutation(len(pool)).tolist()[:many] + rng.integers(0, len(pool), max(0, many - len(pool))).tolist():
                    i, a, b = pool[k]; r = rng.uniform(r0, r1); x = speed(clip(i, a, b, name), r); x = match(x, SHOUT, .4, 6); at = t0 + rng.uniform(0, spread); x = x[:max(1, n - int(at * SR))]; far = rng.uniform(0, 1); x = shelf(x, 2500, -5 * far); x = fade(x / loudest(x, .8), max(.04, swell), min(2.5, len(x) / SR * .6)); add(y[c], x * g * (1 - .45 * far), at * SR)
        y = np.stack([filt(c, 'highpass', 100) for c in y]); y = fade(y * db(rms + TRIM.get(name, 0)) / loudest(y, .8), .02, end); save(name, softclip(y, .7))
    for k, d in enumerate((7.5, 8.5, 6.5, 9.5, 5.5, 7.0)): house(f'cheer{k + 1}', d, [(BIG, 1, 1.0, 0, .1, .94, 1.05, .12), (CRISP, 2, .9, 0, .2, .94, 1.05, .08), (SMALL, 6, .65, 0, .6, .88, 1.06, .06)])
    for k, d in enumerate((3.8, 4.4, 5.0)): house(f'groan{k + 1}', d, [(OOH, 10, .8, 0, .4, .84, 1.06, .05), (BOO if k == 2 else ROAR, 2, .28, .1, .4, .9, 1, .5)], end=2.3)
    for k, d in enumerate((2.6, 2.8)): house(f'gasp{k + 1}', d, [(GASP, 9, .8, 0, .28, .86, 1.08, .02), (MURMUR, 2, .15, .2, .3, .9, 1, .4)], -17, 1.2)
    for k, d in enumerate((7.0, 9.5)): house(f'applause{k + 1}', d, [(CLAPS, 5, .9, 0, .9, .92, 1.05, .5), (SMALL, 4, .3, 0, .8, .9, 1.04, .1)], -17, 2.6)
    for k in range(2): house('habet' + '12'[k], 5.8, [(GASP, 6, .8, 0, .2, .88, 1.05, .02), (OOH, 5, .6, .15, .3, .88, 1.04, .05), (BIG, 1, .9, .5, .3, .95, 1.05, .5), (CRISP, 1, .8, .5, .3, .95, 1.05, .4), (SMALL, 5, .45, .5, .6, .9, 1.05, .15)])
    house('mitte', 6.5, [(ROAR, 2, .9, 0, .4, .94, 1.04, 1.6), (CRISP, 1, .7, 0, .4, .94, 1.04, 1.4), (KEEN, 5, .6, 0, 1.2, .9, 1.06, 1.0)], -15, 2.2); house('iugula', 6, [(BOO, 6, .7, 0, .5, .84, 1.0, .25), (ROAR, 2, .8, .1, .5, .9, 1.0, .9), (CRISP, 1, .7, .1, .5, .9, 1.0, .9)], -15, 2)

    # ---- small groups that answer from one spot of the seating
    LOCAL = dict(c_cheer=[(380400, 0, 3.6), (380398, .3, 4.3), (410868, .2, 3.5), (360620, 0, 5.2), (346685, 3.8, 8.6), (346685, 9.4, 14.2), (346689, 4.4, 9), (346684, .2, 5), (365132, .6, 6), (139972, .2, 5.6), (333405, 0, 4.8), (354038, .05, 3.7), (430046, .2, 6)],
                 c_whoop=[(333418, 0, .62), (333418, .58, 1.1), (333420, .1, 2.8), (346689, 9.4, 12.5), (333404, 0, 2.2), (221548, .1, 1.9), (45603, 0, .5), (45604, 0, .5)],
                 c_ooh=[(324890, .8, 4.2), (324890, 6.2, 9.7), (324890, 11.7, 15.3), (198329, .35, 2.6), (198344, 1.65, 4.2), (333398, .1, 2.6)], c_gasp=[(324895, .7, 2.1), (324895, 3.3, 4.7), (333396, 0, 1), (333402, 0, 1.05), (333412, .05, 2.4)],
                 c_boo=[(333391, 0, 3), (333391, 2.6, 5.6), (333393, 0, 2.2), (316640, 1, 5)], c_clap=[(57587, .2, 5.4), (198939, .2, 6.2), (391326, 1, 7.4), (37812, 3.2, 7.9), (414292, 9, 15.4), (102104, 3.3, 7.8)], c_rhythm=[(18364, 0, 3.9)], c_laugh=[(324894, 0, 3), (403058, .2, 4.4), (333400, .3, 3.7)])
    out, at, idx = [], .25, {}
    for name, L in LOCAL.items():
        for i, a, b in L:
            x = clip(i, a, b, name); x = filt(x, 'highpass', 130); x = norm(fade(x * db(-17) / loudest(x, .4), .02, min(.5, len(x) / SR * .4)), min(.85, np.abs(x).max() * db(-17) / loudest(x, .4))); idx.setdefault(name, []).append([round(at, 4), round(len(x) / SR, 3)]); out += [x, np.zeros(int(.12 * SR), np.float32)]; at += (len(x) + int(.12 * SR)) / SR
    tick = np.zeros(int(.25 * SR), np.float32); tick[int(.1 * SR)] = .9; save('local', np.concatenate([tick] + out)); json.dump(idx, open(f'{OUT}/local.json', 'w')); used('crowd')
