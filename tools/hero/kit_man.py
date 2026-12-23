"""The bare body for the test stage only: tools/hero/tmp/man.glb (not part of the game)."""
import numpy as np, kit_fit
from kit_lib import *
B = kit_fit.load(); k = Kit('man'); k.node('man', 'pelvis', B.j('pelvis')); p = k.mesh('man', B.v, B.f, B.v[:, :2], W=B.W, mat='skin'); p.uv = np.zeros((len(B.v), 2)); glb(f'{kit_fit.HERE}/tmp/man.glb', k, B, {})
