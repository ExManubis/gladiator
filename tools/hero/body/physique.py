"""blender -b -P tools/hero/body/physique.py -- create Builds.blend
Edit the Build shape keys, then blender -b Builds.blend -P tools/hero/body/physique.py -- export
Keep vertex order and the Basis intact. Distances below are millimetres.
"""
import json
import struct
import sys
import zlib
from pathlib import Path

import bpy
import numpy as np

assets = Path(__file__).resolve().parents[3] / 'assets/hero'
frame = np.array([[1,0,0],[0,0,1],[0,-1,0]])
# Torso depth at navel, flank width, chest drop, lat width, definition, arm, thigh.
builds = {
    'mur': ('Murmillo', 25, 12, 14, 7, .35, 9, 10),
    'sec': ('Secutor', 4, -4, 6, 18, .8, 8, 6),
    'thr': ('Thraex', 13, 6, 8, 10, .6, 7, 15),
    'ret': ('Retiarius', -4, -7, 3, 8, 1, -3, -3),
}


def source(code):
    raw = zlib.decompress((assets / f'body_{code}.bin.z').read_bytes())
    size, = struct.unpack_from('<I', raw)
    h = json.loads(raw[4:4+size])

    def get(key):
        a = h['arrays'][key]
        v = np.frombuffer(raw, a['t'], a['n']*a['c'], 4+size+a['at']).reshape(a['c'], -1).T
        return v.cumsum(axis=0).astype(v.dtype) if a['d'] else v

    unit = h['scale']*1000/32767
    joints = dict(zip(h['bones'], np.array(h['joint'])*1000))
    return get('pos')*unit, get('index').reshape(-1,3), joints, unit


def fade(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def bell(t):
    return np.exp(-t*t)


def shape(code, p, joints):
    _, belly, waist, drop, spread, cut, arm, quad = builds[code]
    scale = joints['spine_03'][1]/1128
    x, y, z = (p/scale).T
    u, v = abs(x), y-1128
    side = np.sign(x)
    trunk = fade(-117,-48,v)*fade(291,218,v)*fade(225,159,u)
    front = trunk*fade(20,119,z)
    back = trunk*fade(-23,-95,z)

    # Carry the lower breast into the armpit, flatter across the sternum.
    fold = v-97-.0026*(u-65)**2+side*2
    breast = bell((u-81)/84)
    dy = -drop*front*breast*bell((fold-34)/74)
    dz = front*(breast*((9-cut*14)*bell((fold-31)/50)-3*bell(fold/17))
                + 6*bell((v-185)/55)*bell((u-103)/85)
                - 5*cut*bell(u/17)*bell((v-147)/58))
    # A heavier abdomen carries through to the flanks above the belt.
    dz += front*(belly*bell((v+23)/95)*bell(u/146)
                 + cut*5*bell((u-99-.32*v)/27)*bell((v-9)/73)
                 - cut*4*bell((u-65-.16*v)/17)*bell(v/87))
    dx = trunk*fade(55,155,u)*(waist*bell((v+20)/72)
                              + spread*bell((v-97)/96)*fade(115,-40,z))
    # Separate the shoulder blades from the spinal column and lower back.
    dz -= back*(spread*.77*bell((u-112-.22*v)/57)*bell((v-95)/103)
                + 8*bell((u-40)/30)*bell((v-5)/130)
                + 7*bell((u-95)/53)*bell((v-161+.38*(u-93))/41)
                - cut*5*bell(u/18)*bell((v-80)/125))
    delta = scale*np.column_stack((side*dx, dy, dz))

    # Radial strokes follow the bone axes, tapering before straps and joints.
    def limb(start, end):
        a = joints[start+'_l']
        axis = joints[end+'_l']-a
        local = p - a
        local[:,0] = abs(p[:,0])-a[0]
        along = (local@axis)/(axis@axis)
        r = local-along[:,None]*axis
        length = np.linalg.norm(r, axis=1)
        r[:,0] *= side
        return along, r/np.maximum(length,1)[:,None], length

    t, r, radius = limb('upperarm','lowerarm')
    bare = x < 0 if code=='ret' else x > 0
    mask = fade(138,218,u)*fade(134,93,radius)*fade(.92,.69,t)*fade(-.28,.04,t)
    cap = bell((t-.15)/.24)*fade(-.22,.72,r[:,1])
    muscle = bell((t-.51+.12*r[:,2])/.27)
    delta += r*(mask*bare*((arm+5)*cap+arm*muscle))[:,None]

    t, r, radius = limb('thigh','calf')
    mask = fade(.39,.61,t)*fade(.95,.76,t)*fade(156,105,radius)*fade(4,58,u)
    outer = r[:,0]*side
    fullness = bell((t-.68+.10*outer)/.23)*(.76+.24*r[:,2])
    delta += r*(mask*quad*fullness)[:,None]
    return p+delta


def create():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    for i, (code, (name, *_)) in enumerate(builds.items()):
        p, faces, joints, _ = source(code)
        mesh = bpy.data.meshes.new(code)
        mesh.from_pydata((p@frame/1000).tolist(), [], faces.tolist())
        mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location.x = (i-1.5)*1.6
        obj.shape_key_add(name='Basis')
        key = obj.shape_key_add(name='Build')
        key.data.foreach_set('co', (shape(code,p,joints)@frame/1000).astype('f').ravel())
        key.value = 1
        obj.active_shape_key_index = 1


def export():
    arrays, data = {}, bytearray()
    for code, (name, *_) in builds.items():
        p, _, _, unit = source(code)
        key = bpy.data.objects[name].data.shape_keys.key_blocks['Build']
        coords = np.empty(p.shape, dtype='f')
        key.data.foreach_get('co', coords.ravel())
        delta = np.rint((coords@frame.T*1000-p)/unit).astype('<i2')
        ids = np.flatnonzero(delta.any(axis=1))
        for suffix, values in [('id',ids.astype('<u2')[:,None]), ('xyz',delta[ids])]:
            arrays[code+'_'+suffix] = dict(n=len(ids), c=values.shape[1], at=len(data),
                                           t=values.dtype.name, d=0)
            data.extend(values.T.tobytes())
    header = json.dumps(dict(arrays=arrays)).encode()
    (assets/'builds.bin.z').write_bytes(zlib.compress(struct.pack('<I',len(header))+header+data,9))


args = sys.argv[sys.argv.index('--')+1:]
if args[0]=='create':
    create()
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()), compress=True)
elif args[0]!='export':
    raise ValueError('Use create or export')
export()
