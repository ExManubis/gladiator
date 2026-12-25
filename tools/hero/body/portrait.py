"""Blender 4.3. Preserve the rig and UVs while sculpting an arena portrait."""
import bpy
import json
import struct
import sys
import zlib
from pathlib import Path

import numpy as np

assets = Path(__file__).resolve().parents[3] / 'assets/hero'
args = sys.argv[sys.argv.index('--')+1:]
cast = {'Raker': 'att', 'Porter': 'att2'}
if not args or args[0] not in ('create', 'export') or (args[0]=='create' and len(args) not in (2,3)):
    raise SystemExit('Use -- create OUTPUT.blend [Role] or open an edited blend and use -- export')
creating = args[0]=='create'
role = (args[2] if len(args)>2 else 'Raker') if creating else bpy.context.scene.get('portrait','Raker')
source = assets / f'body_{cast[role]}.bin.z'
buf = bytearray(zlib.decompress(source.read_bytes()))
offset = 4 + struct.unpack_from('<I', buf)[0]
h = json.loads(buf[4:offset])


def array(key):
    a = h['arrays'][key]
    return np.frombuffer(buf, a['t'], a['n']*a['c'], offset+a['at']).reshape(a['c'], -1).T


def decode(key):
    q = array(key)
    return q.cumsum(axis=0).astype(q.dtype) if h['arrays'][key]['d'] else q.copy()


def encode(key, values):
    q = array(key)
    q[:] = np.diff(values, axis=0, prepend=0) if h['arrays'][key]['d'] else values


scale = h['scale'] / 32767
pos = decode('pos') * scale
origin = np.mean(list(h['eye'].values()), axis=0)
# The face looks down -Y in Blender. Work about the midpoint of the eyes.
frame = np.array([[1,0,0],[0,0,1],[0,-1,0]])
faces = decode('index')
faces = faces[((pos[faces,1] > origin[1]-.165) & (abs(pos[faces,0]) < .14)).all(axis=1)]
ids, triangles = np.unique(faces, return_inverse=True)
local = pos[ids] - origin


def create():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene['portrait'] = role
    bpy.context.preferences.filepaths.save_version = 0
    mesh = bpy.data.meshes.new(f'{role} • original UVs')
    mesh.from_pydata((local @ frame).tolist(), [], triangles.reshape(-1,3).tolist())
    mesh.update()
    uv = decode('uv')[ids]/65535
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        u,v = uv[loop.vertex_index]
        layer.data[loop.index].uv = (u,1-v)
    obj = bpy.data.objects.new('Portrait', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.shape_key_add(name='Basis')
    key = obj.shape_key_add(name=role)
    key.data.foreach_set('co', ((local + sculpt(local*1000)*.001) @ frame).astype('f').ravel())
    key.value = 1
    obj.active_shape_key_index = 1

    # Eye guides and expression keys are for inspecting the volume only.
    # Their runtime counterparts keep the game's animation and lid fitting.
    guides = bpy.data.collections.new('Socket guides')
    bpy.context.scene.collection.children.link(guides)
    for side, eye in h['eye'].items():
        ball = bpy.data.meshes.new('Cornea.'+side)
        v = decode('eye_pos')*(.02*h['eyeScale']/32767)+(np.array(eye)-origin)
        ball.from_pydata((v @ frame).tolist(), [], decode('eye_index').tolist())
        ball.update()
        for polygon in ball.polygons:
            polygon.use_smooth = True
        guide = bpy.data.objects.new('Eye.'+side,ball)
        guides.objects.link(guide)
        guide.hide_select = True
    for name in h['morphs']:
        d = np.zeros_like(pos)
        d[decode('mi_'+name).ravel()] = decode('md_'+name)*(h['morphScale']/32767)
        shape = obj.shape_key_add(name='Expression • '+name, from_mix=False)
        shape.data.foreach_set('co',((local+d[ids]) @ frame).astype('f').ravel())
    obj.active_shape_key_index = 1
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.overlay.show_floor = False
            view.overlay.show_axis_x = view.overlay.show_axis_y = False
            view.overlay.show_cursor = False
            view.clip_start = .001
            view.region_3d.view_distance = .55
            view.region_3d.view_location = (0,.055,-.014)
            view.region_3d.view_rotation = (.7071068,.7071068,0,0)
            view.region_3d.view_perspective = 'ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()), compress=True)


def soft(a,b,t):
    w = np.clip((t-a)/(b-a),0,1)
    return w*w*(3-2*w)


def sculpt(mm):
    x,y,z = mm.T
    u = abs(x)
    side = np.tanh(x/12)

    def spot(cx,cy,w,r):
        return np.exp(-((u-cx)/w)**2-((y-cy)/r)**2)

    # Work in millimetres. Hold the bases of ears, the lid rims and the
    # edge at the collar. Change the front of the neck below the jaw.
    face = soft(-83,-32,z)*soft(-150,-104,y)*soft(82,47,y)*soft(83,62,u)
    eye = (h['eye']['l'][0]-h['eye']['r'][0])*500
    lids = soft(1,1.56,np.hypot((u-eye)/17,y/8))
    # A shallow fold beneath the jaw line lets the neck sit behind
    # the chin instead of flaring outward in the forward-looking pose.
    below = soft(-153,-131,y)*soft(-57,-98,y)*soft(-155,-86,z)*soft(-11,-68,z)
    angle = spot(52,-87,23,21)*soft(-109,-75,z)*soft(2,-24,z)
    if role=='Raker':
        cheek = spot(45,-25,19,15)
        hollow = spot(53,-53,18,21)
        chin = spot(0,-95,27,17)
        tip = spot(0,-24,14,12)*soft(26,42,z)
        bridge = spot(0,0,9,22)
        brow = spot(28,15+.055*x,25,11)
        dx = side*(2*cheek - 7*hollow - 3*spot(54,-80,24,24) - 4*spot(40,-106,30,29))
        dy = 3*cheek - 5*tip - 2*chin + 9*spot(28,-121,44,21) - .8*brow
        dz = 4*cheek - 5*hollow + 6*chin + 4*brow + 4.5*bridge + 1.6*tip
        dz -= 10*spot(0,-127,50,20) + 2.4*spot(22,-49,12,16)
        # A narrower mid-face, slightly bent bridge and lean jaw.
        dx += side*(-1.95*spot(13,-28,12,15) - 3.8*spot(46,-63,24,33))
        dx += 1.35*spot(0,-13,13,16) - .77*tip
        dy += 1.15*tip - 2.1*spot(0,-89,38,21)
        dy -= 1.5*spot(0,-72,32,12) + 1.35*spot(0,-56,13,6)
        dx -= side*(3.25*spot(52,-41,25,24)+1.7*spot(56,15,24,24))
        dx += side*(4.7*spot(42,-83,29,23) - 2*spot(55,-27,22,17))
        dy += 1.05*spot(42,-17,27,17)
        dz += 1.6*spot(0,-64,21,6)+1.2*spot(6,-54,7,5)
        dz += 3*spot(0,-88,23,17) - 2.7*spot(21,8,24,13)
        dz += 1.55*spot(0,-61,27,11) - 2.7*spot(0,-29,18,20)
        dz -= 2.9*spot(42,-67,17,28)
    elif role=='Porter':
        # Lower the arch into the plane of the forehead. A narrower skin
        # fold and projecting orbital rim leave the lid itself free.
        arch = spot(30,27+.025*x,36,19)
        root = spot(0,11,15,19)
        cheek = spot(43,-24,20,19)
        jaw = spot(47,-81,20,28)
        chin = spot(0,-99,27,18)
        lower = spot(23,-121,42,21)
        mouth = spot(0,-68,34,19)
        bow = spot(0,-56,19,8)
        nostril = spot(17,-35,9,9)
        dx = side*(.8*arch + 2.7*cheek + 3.8*jaw + 1.8*chin)
        dx += side*(1.9*spot(20,-68,16,14) + 1.7*nostril - 2*spot(52,-52,17,16))
        dx -= .95*spot(0,-21,14,23)
        dx += side*(1.9*spot(44,-57,16,19)-1.9*spot(53,21,19,32))
        dy = -11.85*arch - .7*root + .32*x/30*cheek + 1.65*cheek
        dy += .1*spot(0,20,12,19) - 1.9*spot(48,24,18,18)
        dy -= 2.25*spot(14,26,10,14)
        dy += 1.8*mouth - 1.2*chin + 6*lower + 1.5*nostril
        dy += 1.25*spot(0,-75,23,8) - 2.1*bow
        dz = 6.1*arch + 4.6*root + 2.9*cheek + 1.7*jaw + 9.6*chin
        dz -= 3.9*mouth + .25*bow + 8.9*lower + 1.5*spot(43,-56,22,18)
        dz += 1.7*spot(0,-25,13,16) - 1.25*nostril + 2*spot(15,49,46,16)
        dz += .95*spot(8,-61,5,11) - .95*spot(0,-54,4,10)
    delta = np.column_stack([dx,dy,dz])*(face*lids)[:,None]

    # Neck muscles run obliquely from below the ear to the clavicle.
    # Ease back into the existing rig well before the open boundary.
    lean = {'Raker':1, 'Porter':.71}[role]
    neck = soft(-157,-131,y)*soft(-71,-108,y)*soft(-148,-91,z)*soft(-8,-44,z)
    diagonal = spot(46+.31*(y+96),-126,9,44)
    delta[:,0] -= lean*side*(5.6*spot(53,-122,37,35)-1.4*diagonal)*neck
    delta[:,0] -= side*((8.1 if role=='Raker' else 10.1)*below*spot(57,-102,42,45)+1.2*angle)
    delta[:,1] += 3.75*angle - 1.5*below
    delta[:,2] -= 2.3*angle
    delta[:,2] += lean*(2.5*diagonal-6.2*spot(19,-128,35,34)+2.4*spot(0,-134,12,7))*neck
    # Ease the neck surface, maintaining coincident vertices at UV cuts.
    # Average the full position so local bumps on the original scan soften.
    f = triangles.reshape(-1,3)
    reps, shared = np.unique(mm,axis=0,return_inverse=True)
    links = shared.ravel()[f]
    i = np.concatenate((links[:,0],links[:,1],links[:,2]))
    j = np.concatenate((links[:,1],links[:,2],links[:,0]))
    weight = soft(-154,-126,y)*soft(-35,-82,y)*soft(-147,-102,z)*soft(11,-39,z)
    moved = mm+delta
    val, counts = np.unique(i,return_counts=True)
    for _ in range(5):
        unique = np.empty_like(reps)
        unique[shared.ravel()] = moved
        near = np.zeros_like(reps)
        np.add.at(near, i, unique[j])
        near[val] /= counts[:,None]
        moved += .38*weight[:,None]*(near[shared.ravel()]-moved)
    return moved-mm


def save_sculpt(body, delta):
    # All additional heads share one small deflated archive in the normal
    # body array format. Store only non-zero moves, in body quantisation.
    path = assets/'portraits.bin.z'
    arrays = {}
    if path.exists():
        data = zlib.decompress(path.read_bytes())
        start = 4+struct.unpack_from('<I',data)[0]
        for name, spec in json.loads(data[4:start])['arrays'].items():
            size = spec['n']*spec['c']*2
            at = start+spec['at']
            arrays[name] = (spec, data[at:at+size])
    moved = np.flatnonzero(delta.any(axis=1))
    for suffix, values, dtype in [('id',moved[:,None],'uint16'),('xyz',delta[moved],'int16')]:
        values = np.diff(values, axis=0, prepend=0).astype(dtype)
        arrays[body+'_'+suffix] = (dict(n=len(values),c=values.shape[1],t=dtype,d=1), values.T.tobytes())
    packed = bytearray()
    header = {}
    for key in sorted(arrays):
        spec, raw = arrays[key]
        header[key] = dict(spec, at=len(packed))
        packed.extend(raw)
    meta = json.dumps(dict(arrays=header), separators=(',',':')).encode()
    file = zlib.compress(struct.pack('<I',len(meta))+meta+packed,9)
    tmp = path.with_suffix('.tmp')
    tmp.write_bytes(file)
    tmp.replace(path)
    print(f'{body}: {len(moved)} sculpted vertices, {len(file)} bytes for all portraits')


def export():
    mesh = (bpy.data.objects.get('Portrait') or bpy.data.objects['Attendant']).data
    keys = mesh.shape_keys.key_blocks

    def coords(k):
        a = np.empty((len(k.data),3),'f')
        k.data.foreach_get('co',a.ravel())
        return a @ frame.T

    basis = coords(keys['Basis'])
    if not np.allclose(basis,local,atol=1e-6):
        raise ValueError('Keep Basis and vertex order unchanged')
    changed = pos.copy()
    changed[ids] += coords(keys[role]) - basis
    delta = np.rint((changed-pos)/scale).astype(int)
    if role=='Raker':
        # Keep the existing stand-alone variant compatible with the
        # original attendant blend file, which predates the shared archive.
        encode('pos',decode('pos')+delta)
        encode('mouth_pos',decode('mouth_pos')+delta[decode('mouth_like').ravel()])
        (assets/'body_att3.bin.z').write_bytes(zlib.compress(buf,9))
    else:
        save_sculpt(cast[role],delta)


if creating:
    create()
export()
