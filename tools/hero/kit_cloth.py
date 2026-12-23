"""Settles the loincloth (subligaculum) on the body with Blender's cloth. Run with the Blender Python: /home/user/bl/venv/bin/python tools/hero/kit_cloth.py
Needs body_murmillo.npz from kit_fit.py. Writes loincloth.npz in KIT_WORK: a wrap round the hips and the end of the cloth that hangs over in front."""
import bpy, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
W = os.environ.get('KIT_WORK', '/tmp/kit/work'); z = np.load(os.environ.get('KIT_BODY') or f'{W}/body_murmillo.npz'); v, f, Wt, names, J = z['v'], z['f'], z['W'], [str(x) for x in z['names']], z['J']
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.threads_mode = 'FIXED'; S.render.threads = 2; S.gravity = (0, 0, -9.81)
b = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); back = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1) # game y up <-> Blender z up
arm = Wt[:, [i for i, n in enumerate(names) if n[:-2] in ('upperarm', 'lowerarm', 'hand') or '_0' in n and 'spine' not in n and 'neck' not in n]].sum(1) > .3; ff = f[~arm[f].any(1)]
me = bpy.data.meshes.new('body'); me.from_pydata(b(v).tolist(), [], ff.tolist()); body = bpy.data.objects.new('body', me); S.collection.objects.link(body); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = .004; body.collision.cloth_friction = 12
from mathutils.bvhtree import BVHTree; from mathutils import Vector; T = BVHTree.FromPolygons([tuple(p) for p in b(v)], ff.tolist())
yw = J[names.index('spine_01')][1] + .012 # waist line, middle of the belt
cz = (v[(np.abs(v[:, 1] - yw) < .02) & ~arm][:, 2].max() + v[(np.abs(v[:, 1] - yw) < .02) & ~arm][:, 2].min()) / 2
def R(th, y): # outside of the trunk
    d = Vector((np.sin(th), -np.cos(th), 0)); o = Vector((0, -cz, y)) + d * .6; h = T.ray_cast(o, -d, .6); return .6 - h[3] if h[3] else .02
rng = np.random.RandomState(4)
def build(name, P, uv, pin, shape=None): # grid m x n of points, closed or not
    m, n = P.shape[:2]; i = np.arange(m * n).reshape(m, n); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); e = bpy.data.meshes.new(name); e.from_pydata(b(P).reshape(-1, 3).tolist(), [], q.tolist()); o = bpy.data.objects.new(name, e); S.collection.objects.link(o); g = o.vertex_groups.new(name='pin'); [g.add([int(k)], 1., 'REPLACE') for k in i[pin].ravel()]
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = 5; s.mass = .22; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 4; s.bending_stiffness = .22; s.tension_damping = 8; s.air_damping = 1.5; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; k = c.collision_settings; k.collision_quality = 2; k.distance_min = .004; k.use_self_collision = True; k.self_distance_min = .0035; k.self_friction = 6; k.friction = 12; return o, q, uv, (m, n)
def gather(P): # length along each row gives the flat cloth
    d = np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1); return np.r_[0, np.cumsum(d)]
# A: wrap round the hips. th from the left hip round the back to the left hip again with some overlap
m, n = MA, NA = 250, 24; th = np.linspace(-np.pi - .15, np.pi + .15, m); top = np.array([R(t, yw) for t in th]); hipR = np.array([max(R(t, y) for y in np.linspace(yw - .20, yw, 9)) for t in th]); a = np.abs((th + np.pi) % (2 * np.pi) - np.pi); L = .165 + .075 * np.exp(-(a / .60) ** 2) + .095 * np.exp(-((np.pi - a) / .95) ** 2); ph = np.cumsum(1 + .55 * np.interp(np.arange(m), np.arange(0, m + 12, 12), rng.uniform(-1, 1, len(np.arange(0, m + 12, 12))))) * .47; amp = .0135 * (1 + .4 * np.interp(np.arange(m), np.arange(0, m + 20, 20), rng.uniform(-1, 1, len(np.arange(0, m + 20, 20)))))
P = np.zeros((m, n, 3))
for j in range(n):
    t = j / (n - 1); y = yw + .035 - t * (L + .035); r = np.where(y > yw - .03, top + .011, 0); k = np.clip((yw - y) / .10, 0, 1); r = top * (1 - k) + (hipR + .022) * k + .011 + np.sin(ph) * amp * (.35 + .9 * k); s = th + -.62 * np.sin(th) * np.clip(t, 0, 1) ** 1.2 * np.clip(np.cos(th / 2), 0, 1); r = np.where(np.arange(m) < 19, r + .006, r); P[:, j] = np.stack([np.sin(s) * r, y, cz + np.cos(s) * r], 1)
u = gather(P[:, ::-1]); vv = np.linspace(0, 1, n)[None] * (L + .035)[:, None]; A = build('wrap', P, np.stack([np.broadcast_to(u[:, None], (m, n)), -vv], -1), np.s_[:, :6])
# B: the end drawn up between the legs, over the belt and down in front
m, n = MB, NB = 70, 42; w0 = .098; x = np.linspace(-1, 1, m); ph = np.cumsum(1 + .5 * np.interp(np.arange(m), np.arange(0, m + 9, 9), rng.uniform(-1, 1, len(np.arange(0, m + 9, 9))))) * .50; Q = np.zeros((m, n, 3)); LB = .365 - .045 * np.abs(x) ** 1.5 + .012 * x
fr = np.array([max(R(np.arctan2(q * w0, .11), y) for y in np.linspace(yw - .14, yw, 6)) for q in x])
for j in range(n):
    t = j / (n - 1); y = yw + .034 - t * (LB + .034); W_ = w0 * (.78 + .30 * t); q = x * W_; zz = np.sqrt(np.clip((fr * 0 + np.interp(y, [yw - .16, yw - .055], [fr.max() + .034, fr.min() + .016])) ** 2 - q ** 2, 0, None)); Q[:, j] = np.stack([q, y, cz + zz + .012 * np.sin(ph) * (.30 + .9 * t)], 1)
u = gather(Q[:, ::-1]); vv = np.linspace(0, 1, n)[None] * (LB + .034)[:, None]; Bc = build('end', Q, np.stack([np.broadcast_to(u[:, None], (m, n)), -vv], -1), np.s_[:, :5])
S.frame_end = int(os.environ.get('FRAMES', 45))
for o in (A[0], Bc[0]): o.modifiers['cloth'].point_cache.frame_end = S.frame_end
# the end lies on the wrap: let the wrap settle first, then collide with it
import time; t0 = time.time(); Bc[0].modifiers['cloth'].show_viewport = False
for fr_ in range(1, S.frame_end + 1): S.frame_set(fr_); fr_ % 5 or print(fr_, round(time.time() - t0, 1), flush=True)
dg = bpy.context.evaluated_depsgraph_get(); pa = np.array([p.co[:] for p in A[0].evaluated_get(dg).data.vertices]); print('wrap', round(time.time() - t0, 1), flush=True)
ma = bpy.data.meshes.new('still'); ma.from_pydata(pa.tolist(), [], A[1].tolist()); st = bpy.data.objects.new('still', ma); S.collection.objects.link(st); st.modifiers.new('c', 'COLLISION'); st.collision.thickness_outer = .003; st.collision.cloth_friction = 10; bpy.data.objects.remove(A[0]); Bc[0].modifiers['cloth'].show_viewport = True; S.frame_set(1)
for fr_ in range(1, S.frame_end + 1): S.frame_set(fr_); fr_ % 5 or print(fr_, round(time.time() - t0, 1), flush=True)
dg = bpy.context.evaluated_depsgraph_get(); pb = np.array([p.co[:] for p in Bc[0].evaluated_get(dg).data.vertices]); print('end', round(time.time() - t0, 1), flush=True)
np.savez(f'{W}/loincloth.npz', wrap=back(pa).reshape(MA, NA, 3), wrap_uv=A[2], end=back(pb).reshape(MB, NB, 3), end_uv=Bc[2], yw=yw, cz=cz)
