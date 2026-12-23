"""Builds the close-up kit. python tools/hero/kit.py [hair] [parts=helmet,worn,arms] type ...   KIT_WORK holds work files, RES the picture size.
Order from nothing: kit_fit.py (body), kit_cloth.py (Blender: loincloth) or kit_tunic.py (Blender: tunic), then this. Manifest assets/hero/kit.json."""
import sys, os, json, time
import numpy as np
from kit_lib import *
import kit_paint as K, kit_fit, kit_helmet as H, kit_closed as C, kit_body as Y
try: import kit_arms as A
except ImportError: A = None
OUT = os.path.abspath(f'{kit_fit.HERE}/../../assets/hero'); os.makedirs(OUT, exist_ok=True)
TYPES = {
 'murmillo': dict(helmet='murmillo', manica='r', greave=dict(l=(False, 'minerva')), wraps=dict(r=(.13, .345)), arms='scutum gladius', linen='#cfbd98'),
 'secutor': dict(helmet='secutor', manica='r', greave=dict(l=(False, 'apollo')), wraps=dict(r=(.13, .345)), arms='scutum gladius', linen='#b9a27a'),
 'retiarius': dict(manica='l', wraps=dict(l=(.20, .345), r=(.20, .345)), galerus=True, arms='trident net dagger', linen='#c8b48c'),
 'thraex': dict(helmet='thraex', manica='r', greave=dict(l=(True, 'minerva'), r=(True, 'minerva')), arms='parmula sica', linen='#a9683c'),
 'hoplomachus': dict(helmet='hoplomachus', manica='r', greave=dict(l=(True, 'minerva'), r=(True, 'minerva')), arms='roundshield spear dagger', linen='#cdbb95'),
 'provocator': dict(helmet='provocator', manica='r', greave=dict(l=(True, 'ceres')), wraps=dict(r=(.13, .345)), breast=True, arms='scutum gladius', linen='#c4ae84'),
 'referee': dict(arms='staff', tunic=('#e4dac4', '#5f1a20')), 'attendant': dict(arms='dress', tunic=('#a98b60', None)), 'musician': dict(arms='tuba cornu')}
RES = {(w, 'arms'): 1664 for w in ('murmillo', 'secutor', 'provocator', 'thraex')} # the backs of their shields went to a picture of their own
FINE = dict(murmillo=1.03, thraex=1.15, hoplomachus=1.12, provocator=1.03) # coarser where a man wears more
def make(who, B, lod):
    t = TYPES[who]; k = Kit(who, lod); k.node('soft', None, (0, 0, 0)); kn = B.sleeve('l', Y.LEG)['L'][1]
    if 'helmet' in t: k.node('helmet', 'head', B.j('head')); C.build(k, B, t['helmet'])
    n0 = len(k.p)
    if 'manica' in t:
        Y.manica(k, B, t['manica'])
        for sd, (hi, des) in t.get('greave', {}).items(): k.node(f'greave_{sd}', f'calf_{sd}', B.j(f'calf_{sd}')); Y.padding(k, B, sd, kn - .205 if hi else kn + .022, kn + .392, cross=False, straps=Y.tied(kn, hi)); Y.greave(k, B, sd, hi, des, f'greave_{sd}')
        for sd, (a, b) in t.get('wraps', {}).items(): Y.wraps(k, B, sd, kn + a, kn + b)
        d = np.load(f'{K.WORK}/loincloth.npz'); Y.belt(k, B, float(d['yw']), float(d['cz'])); Y.loincloth(k, B, col=t['linen']); hip = float(B.j('thigh_l')[1]); k.cover.append(['hips', '', hip - .085, hip + .082]) # the skin that belt and loincloth hide
        if t.get('galerus'): k.node('galerus', 'upperarm_l', B.j('upperarm_l')); Y.galerus(k, B)
        if t.get('breast'): k.node('breast', 'spine_03', B.j('spine_03')); Y.breastplate(k, B)
    if 'tunic' in t: Y.tunic(k, B, col=t['tunic'][0], clavi=t['tunic'][1]); k.cover.append(['hips', '', round(float(B.j('thigh_l')[1]) - .2, 4), round(float(B.j('spine_03')[1]) + .03, 4)]) # nobody sees his trunk under it, but it came through at the hip
    for p in k.p[n0:]: p.mat = 'worn'
    n1 = len(k.p)
    if A: A.build(k, B, t['arms'].split(), who)
    for p in k.p[n1:]: p.mat = 'arms' if p.mat == 'hard' else p.mat
    for p in k.p[:n0]: p.mat = 'helmet' if p.mat == 'hard' else p.mat
    Y.soften(k, B); return k
def boards(B): # the backs of the shields, as one kit: the layout of its pictures serves every shield, near and far
    k = Kit('board', 1.); k.node('grip_l', None, (0, 0, 0)); [f(k, B, w, nd=n) for f, w, n in ((A.scutum, 'murmillo', 'shield'), (lambda k, B, w, nd: A.scutum(k, B, w, h=.55, arc=.66, rad=.34, nd=nd, tag='par'), 'thraex', 'shield2'))]; return k
def paint(x, c):
    if c.p.mat == 'board': return A.paint_board(x, c)
    m = c.p.mat
    return H.paint_helmet(x, c) if m == 'helmet' else Y.paint_body(x, c) if m == 'worn' else A.paint_arms(x, c)
def manifest():
    f = f'{OUT}/kit.json'; j = json.load(open(f)) if os.path.exists(f) else {}; return f, (j if 'types' in j else dict(files={}, types={}))
if __name__ == '__main__':
    B = kit_fit.load(); res = int(os.environ.get('RES', 2048)); a = sys.argv[1:]; only = next((x[6:].split(',') for x in a if x.startswith('parts=')), None)
    if 'hair' in a: K.strands(f'{OUT}/kit_hair'); K.netting(f'{OUT}/kit_net')
    if 'boards' in a: bake([boards(B)], 2048, paint, f'{OUT}/shield_back', mat='board'); import slim; slim.slim('shield') # before the types: they take the relief from it
    for who in [x for x in a if x in TYPES]:
        t = time.time(); fine = FINE.get(who, 1.); k0, k1 = make(who, B, fine), make(who, B, fine * 2.15); A_ = B.posed(np.load(f'{K.WORK}/tunic.npz')['body']) if 'tunic' in TYPES[who] else B; print(who, 'cut', round(time.time() - t, 1), sum(len(p.F) for p in k0.p), sum(len(p.F) for p in k1.p)); os.environ.get('CENSUS') and print(census(k0)); mats = [m for m in ('helmet', 'worn', 'arms', 'board') if any(p.mat == m for p in k0.p)]
        for m in mats:
            if m == 'board': bake([boards(B)], 2048, paint, None, mat='board', lods=[k0, k1]); continue
            if only is None or m in only: bake([k0], RES.get((who, m), res) if res == 2048 else res, paint, f'{OUT}/{who}_{m}', A_, mat=m, lods=[k1]); print(m, round(time.time() - t, 1), flush=True)
            else: # keep the pictures as they are, only place the pieces on them
                bake([k0], RES.get((who, m), res) if res == 2048 else res, paint, None, A_, mat=m, lods=[k1])
        for k_ in (k0, k1): Y.unpose(k_, B.up2)
        E = {m: dict(map=f'{who}_{m}' if m != 'board' else 'shield_back') for m in mats}; E['hair'] = dict(map='kit_hair', alpha=True); E['net'] = dict(map='kit_net', alpha=True, repeat=[10, 3.4]); s0 = glb(f'{OUT}/kit_{who}.glb.z', k0, B, E); s1 = glb(f'{OUT}/kit_{who}_lod.glb.z', k1, B, E); f, j = manifest(); used = {m for m in E if any(p.mat == m for p in k0.p)}
        for nm, s in ((f'kit_{who}', s0), (f'kit_{who}_lod', s1)): j['files'][nm] = dict(materials={m: E[m] for m in E if m in used}, triangles=s)
        j['types'][who] = dict(file=f'kit_{who}', lod=f'kit_{who}_lod', cover=[[c_ if isinstance(c_, str) else round(float(c_), 4) for c_ in v_] for v_ in k0.cover], nodes={n: dict(bone=d['bone'], soft=n == 'soft', **{a_: b_ for a_, b_ in d['extras'].items() if a_ != 'quat'}) for n, d in k0.nodes.items() if any(p.node == n for p in k0.p) or 'parent' in d['extras']}); json.dump(j, open(f, 'w'), indent=1); import slim; slim.slim(who); print(who, 'done', round(time.time() - t, 1), flush=True)
