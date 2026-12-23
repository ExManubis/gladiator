# Sounds that go on: the street, the fountain, wind in the awning, the turning capstan. Seamless rings of real recordings.
from lib import *
from crowd import strand, ring_filter
rng = np.random.default_rng(312)
def sprinkle(y, i, a, b, g, at, r=1, why='street'): x = speed(clip(i, a, b, why), r); add_wrap(y, fade(x / loudest(x, .3) * g, .08, .4), int(at * SR))
def out(name, y, rms, hp): y = np.atleast_2d(y); y = np.stack([ring_filter(c, 'highpass', hp) for c in y]); y *= db(rms) / y.std(); save(name, softclip(y, .7), loop=True)
if __name__ == '__main__':
    TOWN = [(346960, 0, 12), (244947, 0, 16.4), (199340, 0, 14), (199340, 12, 25), (23640, 0, 13), (406160, 0, 8.4), (407097, 5, 14.6), (101797, 5.5, 10.8)]; y = []
    for c in range(2):
        s = strand(rng, TOWN, 40, (.92, 1.05), name='street') + .6 * strand(rng, TOWN, 40, (.95, 1.1), name='street'); s = np.array(s)
        sprinkle(s, 182504, 4, 17, 1.4 if c else .8, 6); sprinkle(s, 385913, 2.7, 3.9, 1.2 - .7 * c, 23); sprinkle(s, 385913, 5.0, 6.0, .9 - .5 * c, 33, .96); sprinkle(s, 182503, .1, 6, .25, 12 + 9 * c, why='birds'); y.append(s)
    out('street', y, -22, 110)
    out('fountain', strand(rng, [(156969, .3, 28), (156969, 5, 20)], 24, (.95, 1.05), name='fountain', lap=2) + .9 * strand(rng, [(193784, 0, 13.8), (193784, 1, 9)], 24, (.8, .95), name='fountain', lap=2) + .5 * strand(rng, [(348818, 1, 27), (348820, 1, 22)], 24, (.85, 1), name='fountain', lap=2), -23, 150)
    AIR, SAIL = [(350578, 1.5, 10.6), (180328, 0, 7)], [(280205, .3, 5.5), (280205, 4, 9.4), (78966, .4, 6.4)]
    out('wind', [strand(rng, AIR, 36, (.85, 1.1), name='wind', cut=(5, 9), lap=2.5) * .7 + strand(rng, SAIL, 36, (.6, .8), name='awning cloth', cut=(4, 7), lap=1.5) for _ in range(2)], -24, 65)
    c = strand(rng, [(395042, 0, 6.6), (395042, .5, 6.4), (395041, 0, 7.2)], 26, (.52, .6), name='capstan', cut=(7, 11), lap=.8)
    for k in range(7): sprinkle(c, 159645, *((.55, 1.0), (1.2, 2.0), (4.2, 4.7), (5.4, 6.2))[k % 4], 1.1, k * 3.7 + rng.uniform(0, 1.5), rng.uniform(.4, .55), 'capstan')
    out('capstan', c, -25, 55); used('places')
