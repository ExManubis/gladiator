"""The cast: body, face, hair and dress of every figure."""
import numpy as np
import body as B
MED, NAF, NEA, NOR, SUB = (.08, .05, .87), (.35, .05, .60), (.12, .22, .66), (0, .02, .98), (.95, 0, .05)   # mix of the base mesh's three face types
def f(**k): # short names for face targets, minus|plus
    T = dict(nosehump='nose/nose-hump-decr|nose/nose-hump-incr', nosew='nose/nose-scale-horiz-decr|nose/nose-scale-horiz-incr', nosed='nose/nose-scale-depth-decr|nose/nose-scale-depth-incr', nosev='nose/nose-scale-vert-decr|nose/nose-scale-vert-incr', nosepoint='nose/nose-point-down|nose/nose-point-up', greek='nose/nose-greek-decr|nose/nose-greek-incr', flare='nose/nose-flaring-decr|nose/nose-flaring-incr',
      mouthw='mouth/mouth-scale-horiz-decr|mouth/mouth-scale-horiz-incr', upper='mouth/mouth-upperlip-volume-decr|mouth/mouth-upperlip-volume-incr', lower='mouth/mouth-lowerlip-volume-decr|mouth/mouth-lowerlip-volume-incr', corners='mouth/mouth-angles-down|mouth/mouth-angles-up', laugh='mouth/mouth-laugh-lines-out|mouth/mouth-laugh-lines-in',
      jaw='chin/chin-width-decr|chin/chin-width-incr', chin='chin/chin-prominent-decr|chin/chin-prominent-incr', chinh='chin/chin-height-decr|chin/chin-height-incr', cleft='chin/chin-cleft-decr|chin/chin-cleft-incr', cheek='cheek/{}-cheek-bones-decr|cheek/{}-cheek-bones-incr', cheekv='cheek/{}-cheek-volume-decr|cheek/{}-cheek-volume-incr', inner='cheek/{}-cheek-inner-decr|cheek/{}-cheek-inner-incr',
      eyes='eyes/{}-eye-scale-decr|eyes/{}-eye-scale-incr', bags='eyes/{}-eye-bag-decr|eyes/{}-eye-bag-incr', eyey='eyes/{}-eye-trans-down|eyes/{}-eye-trans-up', eyex='eyes/{}-eye-trans-in|eyes/{}-eye-trans-out', fold='eyes/{}-eye-eyefold-down|eyes/{}-eye-eyefold-up', brow='eyebrows/eyebrows-trans-down|eyebrows/eyebrows-trans-up', browf='eyebrows/eyebrows-trans-backward|eyebrows/eyebrows-trans-forward', browa='eyebrows/eyebrows-angle-down|eyebrows/eyebrows-angle-up',
      headw='head/head-scale-horiz-decr|head/head-scale-horiz-incr', headv='head/head-scale-vert-decr|head/head-scale-vert-incr', fat='head/head-fat-decr|head/head-fat-incr', age='head/head-age-decr|head/head-age-incr', square='head/head-square', oval='head/head-oval', round='head/head-round', long='head/head-rectangular', tri='head/head-invertedtriangular', ears='ears/{}-ear-scale-decr|ears/{}-ear-scale-incr', wing='ears/{}-ear-wing-decr|ears/{}-ear-wing-incr', neckd='neck/neck-double-decr|neck/neck-double-incr', neckw='neck/neck-scale-horiz-decr|neck/neck-scale-horiz-incr', brown='forehead/forehead-nubian-decr|forehead/forehead-nubian-incr', temple='forehead/forehead-temple-decr|forehead/forehead-temple-incr')
    return {T[a]: v for a, v in k.items()}
L = lambda *a, child=0., **k: dict(child=child, gender=a[0], old=a[1], muscle=a[2], weight=a[3], height=a[4], race=a[5], detail=f(**k))
BODY = {
 'senator1': L('male', .85, .42, .62, .42, MED, nosehump=.7, nosed=.4, bags=.6, laugh=.5, jaw=.3, cheekv=-.2, age=.5, neckd=.5, square=.5, upper=-.3, ears=.4),
 'senator2': L('male', .55, .5, .72, .44, MED, nosehump=.4, fat=.4, jaw=.4, neckd=.6, greek=.3, laugh=.3, square=.3, corners=-.3, browf=.3),
 'knight1': L('male', .35, .55, .52, .46, MED, nosehump=.5, greek=.4, jaw=.3, chin=.3, cheek=.3, long=.4, cleft=.4),
 'citizen1': L('male', .10, .52, .42, .45, MED, nosehump=.3, nosed=.2, cheek=.2, oval=.5, eyes=.1, browf=.2),
 'citizen2': L('male', .45, .5, .82, .41, MED, fat=.6, round=.5, neckd=.7, nosew=.3, nosepoint=-.3, bags=.3),
 'citizen3': L('male', .95, .35, .36, .40, MED, nosehump=.8, nosev=.3, bags=.7, laugh=.8, age=.7, inner=-.4, long=.4, chin=.3, ears=.6, wing=.3),
 'citizen4': L('male', .30, .55, .48, .44, NAF, nosew=.3, lower=.3, upper=.2, cheek=.3, browf=.2, tri=.3),
 'citizen5': L('male', .40, .5, .5, .43, NEA, nosehump=.9, nosed=.5, nosepoint=-.4, browf=.3, long=.3, eyes=.1),
 'poor1': L('male', .30, .6, .34, .40, MED, inner=-.4, cheek=.4, nosehump=.3, tri=.3, wing=.5, jaw=-.1),
 'poor2': L('male', .70, .5, .38, .38, MED, inner=-.5, age=.5, laugh=.6, nosew=.2, bags=.5, corners=-.3),
 'poor3': L('male', .15, .6, .45, .43, SUB, nosew=-.1, cheek=.2, oval=.3),
 'poor4': L('male', .25, .62, .5, .52, NOR, jaw=.4, square=.4, browf=.3, nosew=.1),
 'lady1': L('female', .20, .45, .48, .45, MED, greek=.3, oval=.5, eyes=.2, upper=.1, lower=.1, jaw=-.2, cheek=.2),
 'lady2': L('female', .65, .42, .66, .42, MED, nosehump=.3, fat=.3, neckd=.4, laugh=.4, bags=.3, round=.3),
 'woman1': L('female', .10, .48, .42, .44, MED, oval=.4, nosehump=.2, lower=.2, eyes=.1),
 'woman2': L('female', .40, .5, .60, .42, NAF, nosew=.2, lower=.3, cheek=.3, round=.3),
 'woman3': L('female', .92, .4, .5, .37, MED, age=.6, laugh=.8, bags=.6, inner=-.3, nosehump=.4, nosepoint=-.3),
 'sailor': L('male', .15, .72, .48, .46, NEA, nosehump=.5, jaw=.2, browf=.3, cheek=.2),
 'attendant': L('male', .12, .6, .45, .45, MED, nosehump=.2, oval=.3, jaw=.1),
 'musician': L('male', .35, .55, .5, .43, NAF, nosew=.2, cheekv=.2),
 'referee': L('male', .60, .62, .58, .47, MED, nosehump=.6, square=.5, jaw=.4, laugh=.4, bags=.3),
 # Domitian: tall, large eyes, hair receding, full in the body (Suetonius, Domitian 18). His portraits show a hooked nose and a drawn-in lower lip. Only roughly like him
 'emperor': L('male', .42, .5, .68, .49, MED, nosehump=.6, nosed=.3, nosepoint=-.3, eyes=.35, lower=-.3, upper=.2, chin=.2, fat=.3, neckd=.4, neckw=.2, browf=.3, square=.3, corners=-.1),
 'praetorian': L('male', .22, .68, .52, .50, MED, nosehump=.3, jaw=.4, square=.4, cheek=.2, neckw=.2),
 'vestal': L('female', .30, .45, .45, .45, MED, oval=.5, greek=.3, jaw=-.1, eyes=.1),
 'boy1': L('male', 0, .5, .45, .5, MED, child=1., ears=.3, round=.2), 'boy2': L('male', 0, .5, .55, .42, MED, child=.92, oval=.3, nosehump=.1, ears=.4),
 'murmillo': L('male', .25, .88, .68, .50, NOR, jaw=.5, square=.4, neckw=.4), 'thraex': L('male', .20, .85, .55, .46, MED, nosehump=.4, jaw=.3, neckw=.3), 'secutor': L('male', .28, .86, .62, .49, MED, jaw=.4, neckw=.4),
 'retiarius': L('male', .15, .84, .50, .50, NEA, nosehump=.5, cheek=.3, browf=.3, jaw=.3), 'hoplomachus': L('male', .22, .87, .58, .47, NAF, jaw=.3, neckw=.3), 'provocator': L('male', .32, .85, .64, .46, SUB, jaw=.3, neckw=.4),
}
def shut(v): # the base mesh keeps its lips a millimetre apart
    i, d = B.target('expression/units/caucasian/mouth-open'); v = v.copy(); y = lip_y(v); v[i] -= d * .1 * .075 * np.exp(-((v[i, 1] - y) / .016) ** 2)[:, None]; return v
def lip_y(v): i, d = B.target('mouth/mouth-lowerlip-volume-incr'); j, _ = B.target('mouth/mouth-upperlip-volume-incr'); return (v[i, 1].mean() + v[j, 1].mean()) / 2
def body(n): BODY[n]['detail'].setdefault('eyes/{}-eye-height2-decr|eyes/{}-eye-height2-incr', .08); return shut(B.shape(prop=.62 if BODY[n]['muscle'] > .8 else .5, **BODY[n]))
HOLD = {'r': ((-.24, -1, .22), (.18, -.42, 1)), 'l': ((.2, -1, .15), (-.35, -.18, 1))}
TOGA_ST = {'r': ((-.25, -1, 0), (-.08, -1, .35)), 'l': ((.2, -1, .05), (0, -.15, 1))}
FULL = {'r': ((-1, -.25, .1), (-1, -.2, .2)), 'l': ((1, -.25, .1), (1, -.2, .2))}
CK = {'r': ((-.42, -1, .02), (-.25, -1, .25)), 'l': ((.42, -1, .02), (.25, -1, .25))}
LEGS = dict(open_=.0)
def recipes():
    u = dict(width=.92, length=1.12, h=.022, blouse=.03)       # tunic under a toga
    tg = lambda seed, **k: dict(tun=u, outer='toga', okw=dict(seed=seed, h=.021, **k), stand=TOGA_ST, sit=HOLD, sit_kw=dict(open_=-.03))
    w = dict(width=.95, length=1.34, h=.022, blouse=.06, hole=.24)
    return {
     'senator1': tg(1, sinus=.62), 'senator2': tg(2, sinus=.60, width=4.4), 'knight1': tg(3), 'citizen1': tg(4, sinus=.45, sw=2.2), 'citizen2': tg(5, width=4.5), 'citizen3': tg(6, sinus=.50), 'citizen4': tg(7, sinus=.5, width=4.0), 'citizen5': dict(tun=u, outer='mantle', okw=dict(seed=8, h=.02), stand=TOGA_ST, sit=HOLD),
     'emperor': tg(9), 'vestal': dict(tun=w), 'praetorian': dict(tun=dict(width=.98, length=1.06, h=.018, blouse=.05), outer='cloak', okw=dict(h=.017, long=.98, wide=.72), spread=FULL), 'boy1': dict(tun=dict(width=.80, length=.92, h=.018, blouse=.03), stand=TOGA_ST, sit=HOLD), 'boy2': dict(tun=dict(width=.80, length=.86, h=.018, blouse=.03), stand=TOGA_ST, sit=HOLD),
     'poor1': dict(tun=dict(width=1.0, length=1.06, h=.018), outer='cloak', okw=dict(h=.017), spread=FULL), 'poor2': dict(tun=dict(width=1.0, length=1.10, h=.02), outer='cloak', okw=dict(h=.017, long=.90, wide=.70), spread=FULL), 'poor3': dict(tun=dict(width=.98, length=1.08, h=.015)), 'poor4': dict(tun=dict(width=1.1, length=1.12, h=.015, blouse=.09)),
     'lady1': dict(tun=w, outer='stola', okw=dict(seed=1, h=.018), second='mantle', skw=dict(seed=11, h=.021, low=.5, width=3.0)), 'lady2': dict(tun=w, outer='stola', okw=dict(seed=2, h=.018), second='mantle', skw=dict(seed=12, h=.021, low=.45, width=3.2)),
     'woman1': dict(tun={**w, 'h': .018}, outer='mantle', okw=dict(seed=13, h=.02, low=.6, width=2.9)), 'woman2': dict(tun={**w, 'h': .015, 'width': 1.1}), 'woman3': dict(tun=w, outer='mantle', okw=dict(seed=15, h=.02, low=.4, width=3.0, over_right=True)),
     'sailor': dict(tun=dict(width=.86, length=.98, h=.015, blouse=.10)), 'attendant': dict(tun=dict(width=.95, length=1.04, h=.015)), 'musician': dict(tun=dict(width=.98, length=1.10, h=.015)), 'referee': dict(tun=dict(width=1.05, length=1.24, h=.015, blouse=.04), seat=False),
     **{g: dict(outer='kilt', okw=dict(seed=i, h=.012), seat=False, spread=FULL) for i, g in enumerate(('murmillo', 'thraex', 'secutor', 'retiarius', 'hoplomachus', 'provocator'))},
    }
if __name__ == '__main__':
    import sys, garments
    R = recipes()
    for n in sys.argv[1:] or R:
        try: garments.make(n, body(n), **R[n])
        except Exception as e: import traceback; print('FAILED', n, e); traceback.print_exc()
