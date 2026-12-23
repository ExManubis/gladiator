"""Drapes a Roman tunic with Blender's cloth: two rectangles, sewn on the shoulders on both sides of the neck slit and down the sides below the arm holes. No sleeves are cut: the width
beyond the shoulders falls over the upper arms. Three steps:
 1  the cloth is put over a man with his arms straight out; he lowers them, and it slides and sags from neck and shoulders;
 2  the girdle draws the whole width in to the waist and lifts the cloth: folds run up and down from it, and the slack hangs over it in a pouch;
 3  it comes to rest;
 4  with STANCE the arms move to where he holds them in the game (tools/hero/kit_stance.py), or the sleeve stands off the raised arm like a balloon.
The man stands as he does in the game (DOWN: angle of the upper arm from the plumb line), so the folds are right where they are seen. kit_body.py takes the cloth back to the rest pose of the skeleton.
Run with the Blender Python; KIT_BODY and KIT_WORK as for kit_cloth.py. Writes tunic.npz: front, back (columns x rows x 3), the pose and the girdle.
TW width, NECK slit, POUCH slack above the girdle, SKIRT length below it (metres), SEED, FINE=1 for the real thing, less for a trial. TIDY=1 repeats only the last step."""
import bpy, os, time, numpy as np
E = lambda k, d: float(os.environ.get(k, d)); W = os.environ['KIT_WORK']; z = np.load(os.environ['KIT_BODY']); v, f, names, J, parent = z['v'], z['f'], [str(x) for x in z['names']], z['J'], z['parent']; j = lambda n: J[names.index(n)]
WD, SLIT, ARM, POUCH, SK, DOWN, FINE = E('TW', .92), E('NECK', .38), E('HOLE', .27), E('POUCH', .06), E('SKIRT', .42), E('DOWN', 22), E('FINE', 1); rng = np.random.default_rng(int(E('SEED', 3)))
b = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1); back = lambda p: np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1); unit = lambda a: a / np.linalg.norm(a)
def turn(ax, a): ax = unit(np.asarray(ax, float)); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def pose(down): # matrices of all bones when the upper arms hang at this angle; the forearm keeps its bend
    M = np.tile(np.eye(4), (len(names), 1, 1))
    for i, n in enumerate(names):
        p = parent[i]; M[i] = M[p] if p >= 0 else M[i]
        if n[:-2] in ('upperarm', 'lowerarm'):
            if n[:-2] == 'upperarm': d = j('lowerarm' + n[-2:]) - J[i]; a = np.arctan2(abs(d[0]), -d[1]) - np.radians(down); R = turn([0, 0, 1], a * (-1 if n[-1] == 'l' else 1)) @ turn([1, 0, 0], np.arctan2(d[2], -d[1]) * .5)
            else: d = M[i][:3, :3] @ (j('hand' + n[-2:]) - J[i]); a = np.arctan2(abs(d[0]) * np.sign(d[0] * J[i][0]), -d[1]) - np.radians(min(down, 90) * .8); R = turn([0, 0, 1], a * (-1 if n[-1] == 'l' else 1)) if down < 60 else np.eye(3)
            T = np.eye(4); c = (M[i] @ np.r_[J[i], 1])[:3]; T[:3, :3] = R; T[:3, 3] = c - R @ c; M[i] = T @ M[i]
    return M
def stance(t): # from the hanging arms (t = 0) to the arms as this man holds them in the game (t = 1): STANCE is a file with the turns of collar bone, upper arm, forearm and hand against the chest
    from mathutils import Matrix, Quaternion; A = pose(DOWN); q0 = lambda R: Matrix(R.tolist()).to_quaternion(); M = A.copy(); K = np.load(os.environ['STANCE']); ks = list(K['names'])
    for q in {k[-1] for k in ks}:
        for b_ in ('clavicle', 'upperarm', 'lowerarm', 'hand'):
            i = names.index(f'{b_}_{q}'); p = parent[i]; c = (M[p] @ np.r_[J[i], 1])[:3]; a, e = q0(A[i][:3, :3]), q0(K['turn'][ks.index(f'{b_}_{q}')]); R = np.array((a.slerp(e, t) if a.dot(e) > 0 else a.slerp(-e, t)).to_matrix()); M[i] = np.eye(4); M[i][:3, :3] = R; M[i][:3, 3] = c - R @ J[i]
        for i, n in enumerate(names):
            if '_0' in n and n.endswith(q) and 'spine' not in n and 'neck' not in n: M[i] = M[names.index(f'hand_{q}')]
    return M
def skin(M): A = np.einsum('ij,jkl->ikl', z['W'], M); return np.einsum('ikl,il->ik', A, np.c_[v, np.ones(len(v))])[:, :3]
KEYS = [90, 76, 62, 49, 37, 28, DOWN]; bodies = [skin(pose(a)) for a in KEYS]; stand = bodies[-1]; STEPS = [skin(stance(t)) for t in (0, .2, .4, .6, .8, 1)] if 'STANCE' in os.environ else None
arm = z['W'][:, [i for i, q in enumerate(names) if q[:-2] in ('upperarm', 'lowerarm', 'hand') or '_0' in q and 'spine' not in q and 'neck' not in q]].sum(1) > .35; tr = v[~arm]; hip = float(j('spine_01')[1] + .035); w_ = tr[np.abs(tr[:, 1] - hip) < .015]; cz = float((w_[:, 2].max() + w_[:, 2].min()) / 2)
sh = j('upperarm_l'); y0 = v[(np.abs(np.abs(v[:, 0]) - .15) < .02)][:, 1].max() + .030; L = (y0 - hip) + .025 + POUCH + SK; cell = .0076 / FINE; m, n = int(WD / cell) // 2 * 2 + 1, int(L / (cell * 1.12)) + 1; sl = np.linspace(-WD / 2, WD / 2, m); w = np.linspace(0, L, n); rb = int(round((L - SK) / L * (n - 1))); ra = int(ARM / L * (n - 1)); print('cloth', m, 'x', n, 'x 2, length', round(L, 3), 'girdle row', rb, 'at', round(hip, 3))
# ---- laid over him like a tent: deep enough for chest and back, closed at the sides
P = np.zeros((2, m, n, 3)); zn = j('neck_01')[2]; t = sl / (WD / 2); deep = lambda s: (.175 if s == 0 else .175) * np.sqrt(np.clip(1 - np.abs(t) ** 3.2, 0, 1))
for s in (0, 1):
    sg = 1 - 2 * s; k = np.clip(w / .16, 0, 1); k = np.sqrt(k * (2 - k)); base = np.where(np.abs(sl) < SLIT / 2, .092 * np.sqrt(np.clip(1 - (sl / (SLIT / 2)) ** 2, 0, 1)), 0); zz = base[:, None] * (1 - k) + deep(s)[:, None] * k; drop = np.clip(np.abs(sl) - .13, 0, 1)[:, None] * .10; P[s] = np.stack([np.broadcast_to(sl[:, None] * .97, zz.shape), y0 - w[None] - .10 * (1 - np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1))) * 0 - drop * 0, zn * (1 - k) + (cz + .005) * k + sg * zz], -1)
idx = np.arange(2 * m * n).reshape(2, m, n); o1 = np.abs(sl) > SLIT / 2; idx[1, o1, 0] = idx[0, o1, 0]; idx[1, 0, ra:] = idx[0, 0, ra:]; idx[1, -1, ra:] = idx[0, -1, ra:]; u, inv = np.unique(idx, return_inverse=True); inv = inv.reshape(idx.shape)
flat = np.broadcast_to(np.stack(np.broadcast_arrays(sl[:, None], -w[None], np.zeros((m, n))), -1), (2, m, n, 3)).reshape(-1, 3)[u]; q = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4)[:, ::s] for g, s in ((inv[0], 1), (inv[1], -1))])
ed = np.concatenate([np.stack([g[:-1], g[1:]], -1).reshape(-1, 2) for g in inv] + [np.stack([g[:, :-1], g[:, 1:]], -1).reshape(-1, 2) for g in inv]); l0 = np.linalg.norm(flat[ed[:, 0]] - flat[ed[:, 1]], axis=1); tight = lambda p: np.percentile(np.linalg.norm(p[ed[:, 0]] - p[ed[:, 1]], axis=1) / l0, [2, 50, 98]).round(3)
t0 = time.time()
def run(V, frames, moving, pin, to=None, tk=(1, 1), KEYS=KEYS, bodies=bodies, stand=stand): # pin: list of (points, how firmly they are held)
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.threads_mode = 'FIXED'; S.render.threads = 2; S.gravity = (0, 0, -9.81); S.frame_end = frames
    me = bpy.data.meshes.new('body'); me.from_pydata(b(bodies[0] if moving else stand).tolist(), [], f.tolist()); o = bpy.data.objects.new('body', me); S.collection.objects.link(o)
    if moving:
        o.shape_key_add(name='Basis'); n0, n1 = moving; at = np.linspace(n0, n1, len(KEYS))
        for i in range(1, len(KEYS)):
            sk = o.shape_key_add(name=str(i)); sk.data.foreach_set('co', b(bodies[i]).ravel())
            for fr, val in ((at[i - 1], 0), (at[i], 1)) + (((at[i + 1], 0),) if i + 1 < len(KEYS) else ()): sk.value = val; sk.keyframe_insert('value', frame=float(fr))
        for fc in (o.data.shape_keys.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if hasattr(o.data.shape_keys.animation_data.action, 'layers') else o.data.shape_keys.animation_data.action.fcurves):
            for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .004; o.collision.cloth_friction = 4
    me = bpy.data.meshes.new('tunic'); me.from_pydata(b(V).tolist(), [], q.tolist()); c_ = bpy.data.objects.new('tunic', me); S.collection.objects.link(c_); c_.shape_key_add(name='Basis'); fl = c_.shape_key_add(name='flat'); fl.data.foreach_set('co', b(flat).ravel()); fl.value = 0; grp = c_.vertex_groups.new(name='pin')
    if to is not None:
        k2 = c_.shape_key_add(name='girdle'); k2.data.foreach_set('co', b(to).ravel()); a, e = tk
        for fr, val in ((a, 0), (e, 1)): k2.value = val; k2.keyframe_insert('value', frame=fr)
    for p_, k_ in pin: grp.add([int(i) for i in p_], float(k_), 'REPLACE')
    c = c_.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = int(E('Q', 7)); s.mass = E('MASS', .12); s.tension_stiffness = s.compression_stiffness = E('STIFF', 25); s.shear_stiffness = 2; s.bending_stiffness = E('BEND', .3); s.tension_damping = s.compression_damping = 6; s.shear_damping = 2; s.bending_damping = .5; s.air_damping = 1.2; s.rest_shape_key = fl
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    k_ = c.collision_settings; k_.collision_quality = 3; k_.distance_min = .004; k_.use_self_collision = True; k_.self_distance_min = E('THIN', .0030); k_.self_friction = 3; k_.friction = 4; c.point_cache.frame_end = frames
    for fr in range(1, frames + 1): S.frame_set(fr); fr % 10 or print(fr, round(time.time() - t0, 1), flush=True)
    p = np.array([x_.co[:] for x_ in c_.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]); p = back(p); print('stretch', tight(p), 'box', p.min(0).round(2), p.max(0).round(2), flush=True); return p
if os.environ.get('TIDY'): raw_ = np.load(f'{W}/tunic2.npz')['raw']; run = lambda *a, **k: raw_.copy() # only the last step again
# where the slit ends the cloth lies on the shoulder nearer to the neck than it is wide: the edge has slack, and sags between the two points
from mathutils.bvhtree import BVHTree; from mathutils import Vector; T_ = BVHTree.FromPolygons([tuple(p) for p in stand], f.tolist()); V0 = P.reshape(-1, 3)[u]; on = float(E('POINT', .128)); hold = []
for sg in (-1, 1):
    k = np.where((sl * sg > SLIT / 2) & (sl * sg < SLIT / 2 + .022))[0]; rim = v[(np.abs(v[:, 0] - sg * on) < .012) & (v[:, 1] > sh[1] - .02)]; top = rim[np.argmax(rim[:, 1])]; tops = np.array([T_.ray_cast(Vector((sg * (on + (abs(x_) - SLIT / 2) * .9), 2.2, top[2])), Vector((0, -1, 0)))[0][1] for x_ in sl[k]]); hold.append(inv[0, k, 0]); V0[hold[-1]] = np.stack([sg * (on + (sl[k] * sg - SLIT / 2) * .9), tops + .0045, np.full(len(k), top[2])], 1)
near = np.clip(1 - w / .20, 0, 1); shrink = on / (SLIT / 2)
for s in (0, 1): x_ = np.abs(sl)[:, None]; k = 1 - (1 - shrink) * near[None] * np.where(x_ < SLIT / 2, 1, np.clip(1 - (x_ - SLIT / 2) / .2, 0, 1)) ; row = np.setdiff1d(inv[s], np.concatenate(hold)); full = np.zeros(len(V0)); full[inv[s]] = k; V0[row, 0] *= full[row]; sag = np.zeros(len(V0)); sag[inv[s]] = near[None] ** 2 * np.clip(1 - (x_ / (SLIT / 2)) ** 2, 0, 1) * (.05 if s == 0 else .02); V0[row, 1] -= sag[row]
hold = [(h_, 1.) for h_ in hold]; A = run(V0, int(E('F1', 62)), (8, 40), hold); np.savez(f'{W}/tunic1.npz', front=A[inv[0]], back=A[inv[1]], body=stand, f=f)
# ---- the girdle: the row that lies at the waist goes to a ring close to the body, gathered in pleats of uneven size
ring = np.concatenate([inv[0, :, rb], inv[1, ::-1, rb][1:-1]]); C = len(ring); th = np.linspace(-np.pi, np.pi, 145)[:-1]; band = tr[np.abs(tr[:, 1] - hip) < .022][:, [0, 2]] - [0, cz]; dr = np.stack([np.sin(th), np.cos(th)], 1); sup = (band @ dr.T).max(0); hull = np.min(sup[None] / np.maximum(np.cos(th[:, None] - th[None]), 1e-3) + 9 * (np.cos(th[:, None] - th[None]) < .05), 1)
al = np.linspace(0, 2 * np.pi, 6000, endpoint=False); per = lambda k, a: sum(a_ * np.sin(k_ * al + p_) for k_, a_, p_ in zip(k, a, rng.uniform(0, 7, len(k)))); NF = int(E('FOLDS', 18)); IR = E('UNEVEN', 1); ph = NF * al + IR * per([1, 2, 3, 5, 7], [1.7, 1.5, 1.2, .8, .5]); dep = np.clip(1 + IR * per([2, 3, 5, 8, 11], [.3, .3, .3, .25, .25]), .25 / IR, 2. * IR ** .5) # UNEVEN: above 1 broad and narrow folds lie side by side, as cloth falls by itself; at 1 they looked pressed in with an iron
a = al - np.pi / 2; R = np.interp((a + np.pi) % (2 * np.pi) - np.pi, np.r_[th, np.pi], np.r_[hull, hull[0]]) + .009 + .0045 * dep * (1 + np.sin(ph)); tn = -.0085 * dep * np.sin(2 * ph); c = np.stack([np.sin(a) * R + np.cos(a) * tn, np.cos(a) * R - np.sin(a) * tn], 1); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0, append=c[:1]), axis=1))]
# the middle of the front stays in the middle; columns share the length of the pleated ring evenly
g = lambda s0, s1, x: np.interp(s0 + (s1 - s0) * x, s_, np.arange(6001)); qf = g(0, s_[3000], np.linspace(0, 1, m)); qb = g(s_[3000], s_[-1], np.linspace(0, 1, m))[1:-1]; at = np.r_[qf, qb]; G = np.stack([np.interp(at, np.arange(6001), np.r_[c[:, k], c[0, k]]) for k in (0, 1)], 1); print('girdle ring', round(s_[-1], 3), 'of cloth', round(2 * WD, 3))
def pleats(y, amp): # closed curve of folds round hips and thighs, y below the girdle
    e = np.clip(y / .15, 0, 1); e = e * e * (3 - 2 * e); q2 = tr[(tr[:, 1] < hip - .3 * y + .01) & (tr[:, 1] > hip - y - .015)][:, [0, 2]] - [0, cz]; s2 = (q2 @ dr.T).max(0); h2 = np.min(s2[None] / np.maximum(np.cos(th[:, None] - th[None]), 1e-3) + 9 * (np.cos(th[:, None] - th[None]) < .05), 1); h2 = np.interp((a + np.pi) % (2 * np.pi) - np.pi, np.r_[th, np.pi], np.r_[h2, h2[0]])
    R2 = h2 + .009 + .004 * e + amp * dep * (1 + np.sin(ph)); t2 = -.45 * amp * dep * np.sin(2 * ph); c2 = np.stack([np.sin(a) * R2 + np.cos(a) * t2, np.cos(a) * R2 - np.sin(a) * t2], 1); return c2, np.r_[0, np.cumsum(np.linalg.norm(np.diff(c2, axis=0, append=c2[:1]), axis=1))], e
rows = lambda d: np.concatenate([inv[0, :, rb + d], inv[1, ::-1, rb + d][1:-1]]); to = A.copy(); pin = list(hold); step = L / (n - 1)
for d in (-1, 0, 1): to[rows(d)] = np.stack([G[:, 0], np.full(C, hip - d * step), G[:, 1] + cz], 1); pin.append((rows(d), 1.))
B_ = run(A, int(E('F2', 50)), None, pin, to, (1, 30))
# ---- below the girdle the cloth is hung up anew, in folds that have its true length from the start: pulled in from all sides it would only crumple. Then all of it settles
for d in range(2, n - rb):
    y = (d - 1) * step; lo, hi = .0015, .06; full = 2 * WD
    for _ in range(20): md = (lo + hi) / 2; c2, s2, e = pleats(y, md); lo, hi = (md, hi) if s2[-1] < full * (.62 + .38 * e) else (lo, md)
    c2, s2, e = pleats(y, min(lo, .042)); g2 = lambda s0, s1, x: np.interp(s0 + (s1 - s0) * x, s2, np.arange(6001)); at2 = np.r_[g2(0, s2[3000], np.linspace(0, 1, m)), g2(s2[3000], s2[-1], np.linspace(0, 1, m))[1:-1]]; B_[rows(d)] = np.stack([np.interp(at2, np.arange(6001), np.r_[c2[:, 0], c2[0, 0]]), np.full(C, hip - d * step), np.interp(at2, np.arange(6001), np.r_[c2[:, 1], c2[0, 1]]) + cz], 1)
B_ = run(B_, int(E('F3', 40)), None, pin); D = pose(DOWN)
if STEPS and not os.environ.get('TIDY'): # the arms go where this man holds them; girdle and shoulders stay
    pin2 = [(rows(d), 1.) for d in (-1, 0, 1)] + [(h_, .6) for h_, _ in hold]; B_ = run(B_, int(E('F4', 55)), (2, 26), pin2, KEYS=STEPS, bodies=STEPS, stand=STEPS[-1])
if STEPS: D = stance(1); stand = STEPS[-1]; T_ = BVHTree.FromPolygons([tuple(p) for p in stand], f.tolist())
np.savez(f'{W}/tunic2.npz', raw=B_)
# ---- tidied: the two points on the shoulder would stand up like ears, and here and there the cloth is crushed finer than any weave would be
nb = [[] for _ in range(len(B_))]; ed2 = np.unique(np.sort(ed, 1), axis=0); dg = np.bincount(ed2.ravel(), minlength=len(B_))[:, None]
def even(p, k, times): # each point goes towards the middle of its neighbours, as far as k says
    for _ in range(times): s_ = np.zeros_like(p); np.add.at(s_, ed2[:, 0], p[ed2[:, 1]]); np.add.at(s_, ed2[:, 1], p[ed2[:, 0]]); p = p + .6 * k[:, None] * (s_ / dg - p)
    return p
ear = np.zeros(len(B_))
for h_, _ in hold: c_ = flat[h_].mean(0); ear = np.maximum(ear, np.exp(-(np.linalg.norm(flat - c_, axis=1) / .035) ** 2))
rough = np.linalg.norm(B_ - even(B_, np.ones(len(B_)), 1), axis=1) / .6; crush = np.clip(rough / (.6 * cell) - 1, 0, 1)
for _ in range(6): s_ = np.zeros(len(B_)); np.maximum.at(s_, ed2[:, 0], crush[ed2[:, 1]]); np.maximum.at(s_, ed2[:, 1], crush[ed2[:, 0]]); crush = np.maximum(crush, .75 * s_)
print('crushed', round(float((crush > .5).mean()), 3)); B_ = even(even(B_, np.clip(ear * 1.6, 0, 1), 40), crush * .8, 9)
for i_ in range(len(B_)): # and nothing in the skin
    if B_[i_, 1] < hip - .05: continue
    p_, n_, _, d_ = T_.find_nearest(Vector(B_[i_])); gap = (Vector(B_[i_]) - p_).dot(n_)
    if d_ < .03 and gap < .005: B_[i_] += np.array(n_) * (.005 - gap)
# the ends of the neck slit lie on the shoulder: standing off, they left a dark notch there
for g_ in inv:
    for i_, k_ in ((i_, k_) for i_ in np.where((np.abs(sl) > SLIT * .20) & (np.abs(sl) < SLIT * .5 + .05))[0] for k_ in range(int(.06 / cell))):
        q_ = g_[i_, k_]; p_, n_, _, d_ = T_.find_nearest(Vector(B_[q_])); gap = (Vector(B_[q_]) - p_).dot(n_); f_ = np.clip((abs(sl[i_]) / SLIT - .20) / .16, 0, 1) * np.clip((SLIT * .5 + .05 - abs(sl[i_])) / .05, 0, 1) * (1 - k_ * cell / .06)
        if gap > .006 and d_ < .06: B_[q_] -= np.array(n_) * (gap - .006) * f_
np.savez(f'{W}/tunic.npz', front=B_[inv[0]], back=B_[inv[1]], hip=hip, cz=cz, slit=SLIT, width=WD, length=L, rb=rb, ra=ra, pose=D, body=stand, f=f); print('done', round(time.time() - t0))
