"""Blender 4.3: import an arena head and export a topology-preserving face key."""
import bpy
import sys, zlib, json, struct
from pathlib import Path
import numpy as np

assets = Path(__file__).resolve().parents[3] / 'assets/hero'
args = sys.argv[sys.argv.index('--')+1:]
source = assets / 'body_att.bin.z'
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
# Blender looks down +Y from the front. Work about the midpoint of the eyes.
frame = np.array([[1,0,0],[0,0,1],[0,-1,0]])
faces = decode('index')
faces = faces[((pos[faces,1] > origin[1]-.165) & (abs(pos[faces,0]) < .14)).all(axis=1)]
ids, triangles = np.unique(faces, return_inverse=True)
local = pos[ids] - origin

def create():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh = bpy.data.meshes.new('Head • original UVs')
    mesh.from_pydata((local @ frame).tolist(), [], triangles.reshape(-1,3).tolist())
    mesh.update()
    uv = decode('uv')[ids]/65535
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        u,v = uv[loop.vertex_index]
        layer.data[loop.index].uv = (u,1-v)
    obj = bpy.data.objects.new('Attendant', mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth()
    obj.shape_key_add(name='Basis')
    key = obj.shape_key_add(name='Raker')
    key.data.foreach_set('co', ((local + sculpt(local*1000)*.001) @ frame).astype('f').ravel())
    key.value = 1
    obj.active_shape_key_index = 1
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[1]).resolve()))

def sculpt(mm):
    x,y,z = mm.T
    u = abs(x)
    def soft(a,b,t):
        w = np.clip((t-a)/(b-a),0,1)
        return w*w*(3-2*w)
    def spot(cx,cy,w,r):
        return np.exp(-((u-cx)/w)**2-((y-cy)/r)**2)
    # Keep eyeballs, lids, ears and the cut at the collar fixed.
    face = soft(-78,-25,z)*soft(-150,-104,y)*soft(70,40,y)*soft(82,60,u)
    lids = soft(1,1.65,np.hypot((u-27)/17,y/8))
    jaw = spot(54,-80,24,24)
    cheek = spot(45,-25,19,15)
    hollow = spot(53,-53,18,21)
    chin = spot(0,-95,27,17)
    tip = spot(0,-24,14,12)*soft(26,42,z)
    bridge = spot(0,0,9,22)
    brow = spot(28,15+.055*x,25,11)
    # Pull in the full lower cheek and cut a firmer plane under the jaw.
    dx = np.tanh(x/12)*(2*cheek - 7*hollow - 3*jaw - 4*spot(40,-106,30,29))
    dy = 3*cheek - 5*tip - 2*chin + 9*spot(28,-121,44,21) - .8*brow
    dz = 4*cheek - 5*hollow + 6*chin + 4*brow + 4.5*bridge + 1.6*tip
    dz -= 10*spot(0,-127,50,20) + 2.4*spot(22,-49,12,16)
    return np.column_stack([dx,dy,dz])*(face*lids)[:,None]

def export():
    mesh = bpy.data.objects['Attendant'].data
    keys = mesh.shape_keys.key_blocks
    def coords(k):
        a = np.empty((len(k.data),3),'f')
        k.data.foreach_get('co',a.ravel())
        return a @ frame.T
    basis = coords(keys['Basis'])
    if not np.allclose(basis,local,atol=1e-6):
        raise ValueError('Keep Basis and vertex order unchanged')
    changed = pos.copy()
    changed[ids] += coords(keys['Raker']) - basis
    delta = np.rint((changed-pos)/scale).astype(int)
    encode('pos',decode('pos')+delta)
    encode('mouth_pos',decode('mouth_pos')+delta[decode('mouth_like').ravel()])
    # The game's attendant loader recomputes smooth normals for every expression.
    (assets/'body_att3.bin.z').write_bytes(zlib.compress(buf,9))

if not args or args[0] not in ('create', 'export') or (args[0]=='create' and len(args)!=2):
    raise SystemExit('Use -- create OUTPUT.blend or open an edited blend and use -- export')
if args[0]=='create':
    create()
export()
