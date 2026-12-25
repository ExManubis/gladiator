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
# Role, body on disk, name in portraits.bin.z, scalp if under a
# helmet, eye offset per side in millimetres, taper at the neck.
# Translate the entire eye socket and its guide together. Eye bones
# drive separate eyeballs with no influence on the skin.
cast = {
    'Raker':     ('att', 'att3', None, 3.20, 1.00),
    'Porter':    ('att2','att2', None,  .92,  .71),
    'Bearer':    ('att', 'att',  None, 4.85,  .45),
    'Veteran':   ('ref', 'ref',  None, 3.65,  .86),
    'Deputy':    ('ref2','ref2', None, 3.14,  .70),
    'Retiarius': ('ret', 'ret',  None, 5.36, 1.26),
    'Murmillo':  ('mur', 'mur',  'm1', 2.45,  .22),
    'Hoplomachus':('thr','hop','m1',4.41,1.08),
    'Murmillo2': ('mur', 'mur2', 'y1', 1.78, 0.30),
    'Secutor': ('sec', 'sec', 'r1', 5.31, 0.38),
    'Provocator': ('sec', 'pro', 'y1', 5.04, 0.71),
    'Provocator2': ('sec', 'pro2', 'm1', 4.68, 0.74),
    'Horn': ('att', 'horn', 'y1', 4.01, 1.10),
    'Horn2': ('att2', 'horn2', 'm1', 1.04, 0.55),
    'Trumpeter': ('att', 'tuba', 'r1', 5.01, 1.15),
    'Thraex':    ('thr', 'thr',  'y1', 4.69,  .34),
}
if not args or args[0] not in ('create', 'export') or (args[0]=='create' and len(args) not in (2,3)):
    raise SystemExit('Use -- create OUTPUT.blend [Role] or open an edited blend and use -- export')
creating = args[0]=='create'
role = (args[2] if len(args)>2 else 'Raker') if creating else bpy.context.scene.get('portrait','Raker')
base, label, scalp, spacing, lean = cast[role]
source = assets / f'body_{base}.bin.z'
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
    bpy.context.scene['socket_mm'] = spacing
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
        v[:,0] += (.001 if side=='l' else -.001)*spacing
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
        # Fill the plane over the brow ridge and soften the central
        # ridge of the nose. Keep its slight bend to the right.
        dz += 7.3*spot(0,47,51,18) - 3.15*spot(0,-22,13,28)
        dz += 1.82*spot(11,-45,15,12) + 1.3*spot(27,-43,12,16)
        dz -= 3.15*spot(0,-98,21,19) + 1.1*spot(9,-23,14,9)
        dx += side*(3.25*spot(24,-62,19,19) - 3.15*spot(24,-100,24,17))
        dy += 1.65*spot(0,-104,25,15) - 1.95*spot(0,-33,21,10)
        dy -= 1.78*spot(14,-72,17,13) + 1.75*spot(12,-54,16,5.7)
        dy += 1.2*spot(35,21,25,8)
        dz += 1.4*spot(11,-74,15,6) + 1.5*spot(10,-56,16,5.7)
        # Shape the jaw angle behind the cheek separately from the
        # front plane. Avoid flattening the ear or its attachment.
        masseter = spot(60,-55,19,39)*soft(-102,-57,z)*soft(-22,-45,z)
        dx -= side*(9.6*masseter + 3.7*spot(64,-19,20,16)*soft(-70,-18,z))
        dx += side*4.9*spot(48,-84,22,18)*soft(-8,-28,z)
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
        dz -= 3.55*spot(15,35,43,24)
        dx += side*(2.85*spot(52,-80,18,19) - 1.4*spot(22,-66,22,16))
        dy += 4.65*spot(0,-103,41,21) + 2.35*spot(0,-65,38,19)
        dz += 1.22*spot(0,-65,19,8) + 2.35*spot(0,-87,27,9)
        dy -= 1.26*spot(27,24,24,12)
        dz -= 1.47*spot(0,-105,29,19)
    elif role=='Veteran':
        # Heavier orbital shelf over a high cheek bone. One end of
        # the brow sits lower, following the bend in the broken nose.
        arch = spot(32,23+.019*x,34,19)
        fold = spot(13,19,14,15)
        temple = spot(58,26,22,22)
        glabella = spot(0,8,11,14)
        bridge = spot(2,-11,11,22)
        tip = spot(1,-29,13,16)*soft(23,39,z)
        wing = spot(17,-32,11,11)*soft(8,21,z)
        cheek = spot(43,-23,18,14)
        cheek_line = spot(20-.44*(y+39),-49,4.7,20)
        jowl = spot(49,-59,18,21)
        chin = spot(1,-98,30,18)
        jaw = spot(48,-81,23,23)
        corner = spot(26,-66,15,12)
        mouth = spot(0,-65,30,16)
        dx = side*(3.5*cheek-1.4*temple-2.3*jowl+4.4*jaw+1.25*spot(24,-95,27,19))
        dx += side*(.66*corner-.78*wing-1.7*spot(13,-15,11,19))
        dx -= 1.87*bridge - .86*tip
        dy = -5.3*arch-1.69*fold-.38*glabella-7.13*tip-1.73*wing
        dy += 1.36*cheek-.28*corner+.26*mouth+.44*x/30*arch
        dy -= 2.1*spot(43,23,13,16) + 1.2*spot(3,-58,17,5)
        dy += 1.2*spot(6,-73,19,7)
        dy += 2.42*spot(31,-111,30,17)-1.15*spot(0,-109,29,18)
        dz = 4.77*arch+1.4*fold+4.88*glabella+8.37*spot(14,47,38,20)
        dz += 3.75*bridge+2.53*tip-1.08*wing+2.51*spot(5,-51,11,9)
        dz += 5.1*cheek-2.03*jowl-1.89*cheek_line+2.6*spot(34,-43,12,16)
        dz += 2.12*mouth+1.68*corner+6.12*chin+3*jaw-4.3*spot(0,-122,40,17)
        dz += 1.17*spot(0,-83,27,8)-1.64*spot(0,21,3.8,9)
        dz += 1.12*spot(0,-10,7,6) + 2.39*spot(20,-19,17,11) - 1.1*spot(0,-64,21,5)
        dx -= side*(1.75*spot(30,-105,25,11)+2.75*spot(44,-89,17,10))
        dz += 1.9*spot(46,-43,25,31) - 1.1*spot(24,7,21,8)
        dz += 1.4*spot(0,-32,7,9) - 1.2*spot(0,-105,13,12)
        dy -= 1.3*spot(38,-84,16,16)
        # Keep a flat chin plane and soften the corner over the jaw.
        dx += side*(1.68*spot(25,-98,21,15)+1.4*spot(59,-27,17,17))
        dz += .97*spot(0,-87,23,11)+2.25*spot(46,-17,21,14)
        dz += 2.5*spot(14,56,30,17) - .82*spot(31,23,21,11)
    elif role=='Deputy':
        # The junior official has a broad, straight brow, a shorter
        # lower face, a square angle behind the ear and full cheeks.
        arch = spot(30,23-.023*x,31,16)
        medial = spot(14,22,12,16)
        plane = spot(20,49,39,22)
        temple = spot(63,19,17,25)
        bridge = spot(0,-11,11,23)
        tip = spot(0,-23,14,13)*soft(23,39,z)
        wing = spot(16,-32,11,11)*soft(10,23,z)
        cheek = spot(41,-22,23,17)
        hollow = spot(48,-45,15,21)
        chin = spot(0,-101,27,19)
        jaw = spot(44,-82,22,22)
        bow = spot(6,-60,11,8)
        corner = spot(25,-68,12,10)
        mouth = spot(3,-69,37,17)
        dx = side*(-2.7*temple-4.1*hollow+6.85*jaw+3.45*spot(22,-97,26,13))
        dx += side*(-3.05*spot(12,-16,11,19)+1.4*wing-1.57*corner)
        dx += .76*bridge-.34*tip
        dy = -5.71*arch-2.06*medial+1.12*plane-6.25*tip-.86*wing
        dy += 1.19*cheek+3.35*mouth-.42*corner-2.75*bow
        dy += 1.76*spot(1,-78,22,8)+1.33*spot(10,-111,26,19)
        dy += 2.82*spot(28,-122,37,20)-1.32*spot(42,-80,18,14)
        dz = 3.9*arch+2.28*medial+6.1*plane+2.37*spot(2,9,13,16)
        dz -= 2.35*bridge-.75*tip-.54*wing
        dz += 4.92*cheek+.7*hollow+3.08*spot(28,-45,11,16)
        dz -= 1.64*mouth-2.13*bow+.96*spot(4,-52,18,14)
        dz += 9.6*chin+5.5*jaw-6.6*spot(4,-125,45,19)
        dz -= 2.31*spot(0,-102,4.7,9)+2.25*spot(12,-84,18,6)
        dz += 1.57*spot(0,-65,22,4.1)+1.24*spot(0,-74,21,6)
        dz += 1.08*spot(24,-39,8,7)+1.86*spot(46,-16,18,11)
        dy -= 1.28*spot(7,-56,12,10)
        dx -= side*(2.18*spot(24,-101,26,13)+1.4*spot(33,-70,19,21))
        dx += side*1.52*spot(65,-40,15,12)
        dy -= 1.69*spot(0,-101,25,15)+1.03*spot(1,-78,29,6)
        dy += 1.73*spot(0,-57,22,6)+2.35*spot(16,-47,18,18)
        dy += 1.85*spot(26,-66,18,12)
        dz += 1.61*spot(7,-67,17,4.7)+.96*spot(2,-77,14,9)
        dz -= 2.2*spot(1,-106,16,14)
        dz += 1.35*spot(30,-43,12,25) + .87*spot(4,-17,8,19)
        dz += 1.66*spot(25,-14,23,13)+1.6*spot(47,-8,19,8)
        dz -= 1.5*spot(4,21,18,16)+1.16*spot(14,-82,22,6)
        dx -= side*(2.5*spot(47,-78,24,17)+3.9*spot(53,-68,14,19))
        dx += side*1.7*spot(51,-35,17,14)
        dy -= 1.22*spot(31,-88,23,15)
        dy += 1.63*spot(22,-67,16,11) + 1.38*spot(48,-45,15,16)
        dz += 1.31*spot(37,-60,18,29)+1.61*spot(7,-96,21,9)
        dz -= 1.4*spot(41,-18,18,13)
        dz += 1.34*spot(9,-66,18,6) + 1.16*spot(6,-78,19,6)
    elif role=='Bearer':
        # The second helmet is carried by a stockier man with full cheeks
        # and a cleft in his chin. A small deviation low in the bridge
        # carries through into the rounded tip of the nose.
        brow = spot(29,14,24,12)
        root = spot(4,4,9,10)
        bridge = spot(4,-11,11,16)
        tip = spot(1,-24,13.4,11)
        wing = spot(15,-31,10,9)
        cheek = spot(43,-30,29,25)
        softCheek = spot(40,-60,24,24)
        mouth = spot(9,-61,27,17)
        corner = spot(28,-61,12,10)
        chin = spot(10,-92,19,17)
        jaw = spot(43,-78,29,24)
        cleft = spot(0,-95,4,10)
        plane = spot(25,43,38,33)
        dx = side*(2.25*cheek+1.23*brow-.56*softCheek+4.45*jaw)
        dx += side*(1.9*mouth+.88*corner+3.82*chin)
        dx += side*(3.25*tip+1.31*bridge+2.35*wing)+.92*tip-1.6*bridge
        dy = -1.05*brow-0.65*root-6.46*tip-1.21*wing
        dy += 2.45*cheek+1.23*softCheek+2.15*mouth+.63*corner
        dy -= 2.73*chin+3.22*jaw+1.57*spot(24,-85,24,19)
        dy += 1.33*spot(0,-77,14,7)+.77*plane
        dy -= 1.17*spot(4,-52,17,5)
        dz = 2.22*brow+3.52*plane+2.31*spot(6,23,26,26)
        dz -= 3.13*tip+2.35*bridge-1.2*wing
        dz += 6.05*cheek+5.33*softCheek+2.92*spot(20,-19,16,14)
        dz += 3.06*mouth+2.02*corner+11.65*chin+4.78*jaw
        dz += 2.36*spot(8,-69,20,7)-1.77*spot(7,-78,19,6)-2.94*cleft
        dz -= 8.86*spot(7,-128,35,19)
        dz += 1.6*spot(25,-40,18,16)-1.27*spot(19,-44,7,9)
        dz += 1.35*spot(44,-14,14,10)
        # One cheek slightly higher and one corner a little looser.
        dy += np.tanh(x/17)*(.64*corner+1.24*cheek-.82*brow)
        # Shorter columella with rounder wings. The cleft starts
        # below the shadow of the lower lip and widens at the chin.
        dy -= 1.81*spot(12,-30,10,9)+2.46*spot(1,-11,11,14)
        dy += 1.92*spot(5,-35,7,5)+1.4*spot(22,-60,17,11)
        dz += 1.55*spot(4,-29,10,9)+2.35*spot(14,-30,8,7)
        dz -= 2.45*spot(3,-14,9,7)
        dz += 2.28*spot(1,-94,18,16)-2.87*spot(0,-95,3.8,11)
        dz += 1.85*spot(17,-80,22,14)+2.01*spot(33,-37,17,20)
        dz += 1.26*spot(28,-16,27,9)+1.04*spot(4,-63,16,6)
        dx -= side*(2.08*spot(28,-100,16,12)+2.16*spot(7,-62,21,14))
        dy += 1.04*spot(16,-98,20,16)+1.45*spot(24,-14,24,12)
        dy -= 1.2*spot(2,18,18,20)
        dy += 1.48*spot(14,15,12,10)-.87*spot(39,17,13,16)
        dy -= .99*np.tanh(x/15)*spot(33,16,19,14)
        dz += 1.18*spot(33,-14,22,10)+1.85*spot(49,-52,18,20)
        dz += 1.23*spot(7,-95,13,9)-1.81*spot(0,-95,4,10)
        dy -= .81*spot(2,-66,21,6)+2.4*spot(35,-79,19,17)
        dz -= 2.45*spot(34,-74,26,19)
        dx -= side*(2.5*spot(2,-92,29,25)+1.74*spot(36,-94,29,21))
        dz -= 2.25*spot(9,-101,20,13)
        dz += 1.25*spot(15,-90,26,11)-2.5*spot(13,-116,24,16)
        dx += side*1.95*spot(47,-22,27,17)
        dy += 2.1*spot(45,-25,19,13)
        dy -= .92*spot(46,-64,21,18)
        dy += 1.11*spot(14,15,12,8)-1.47*spot(42,19,17,14)
        dy += .68*spot(24,-64,15,14)-.56*spot(7,-62,21,13)
        dy -= 2.67*spot(1,-102,28,21)
        dz += 3.78*spot(7,-106,28,13)-1.84*spot(9,-94,18,8)
        dz -= 1.65*spot(13,11,14,9)
    elif role=='Retiarius':
        # The net fighter wears no helmet. Lower the arch medially,
        # project the zygoma and pull the plane beneath it back in.
        arch = spot(28,20,23,11)
        medial = spot(11,17,13,16)
        plane = spot(19,54,51,29)
        bridge = spot(3,-9,10,26)*soft(12,28,z)
        tip = spot(2,-24,14,16)*soft(13,28,z)
        wing = spot(15,-31,9,10)
        cheek = spot(44,-24,22,18)
        lower = spot(32,-19,23,13)
        hollow = spot(47,-55,19,17)
        mouth = spot(9,-64,27,19)
        corner = spot(26,-65,11,11)
        bow = spot(5,-54,16,6)
        chin = spot(6,-99,23,15)
        jaw = spot(45,-77,23,18)
        dx = side*(4.88*cheek-4.26*hollow-.71*jaw)
        dx -= side*(2.76*bridge+2.18*wing+1.23*tip)
        dx += 1.77*bridge-1.42*tip-1.06*wing
        dx -= side*(1.18*mouth+1.76*corner+2.43*spot(24,-101,17,16))
        dx += side*(1.47*arch+.69*medial-2.01*plane)
        dy = -6.2*arch-1.5*medial-6.82*tip-4.9*wing-1.15*bridge
        dy += 1.36*cheek+1.26*lower+.49*mouth+1.69*corner-2.3*bow
        dy += 2.19*spot(0,-77,22,7)-2.46*chin-1.75*jaw
        dy += 2.46*spot(22,-115,40,21)+1.9*spot(23,-47,10,16)
        dy += .86*np.tanh(x/15)*(arch+corner)
        dz = 3.42*arch+2.06*medial+7.82*plane+4.32*spot(3,10,18,21)
        dz += 1.46*bridge+4.14*tip+1.73*wing+2.53*spot(6,-8,6,9)
        dz += 6.85*cheek+4.55*lower-2.32*hollow+3.33*spot(26,-42,16,19)
        dz += 3.03*mouth+1.28*corner+1.94*bow+2.25*spot(8,-72,17,6)
        dz -= 2.61*spot(7,-82,20,7)
        dz += 8.86*chin+3.24*jaw-5.64*spot(3,-124,36,16)
        dz -= 2.03*spot(1,-96,5.1,10)
        dz += 1.94*spot(13,-63,12,4)-1.12*spot(4,-51,9,8)
        dz -= .94*spot(3,-17,9,8)
        # Tighten the broad middle of the face and leave a flatter
        # plane between the cheek and the corner of the jaw.
        dx += side*(-6.92*cheek+4.37*hollow+.72*jaw)
        dx -= side*(2.15*spot(18,-36,10,14)-.51*spot(44,-77,23,14))
        dy += 1.53*arch-.65*medial-3.12*tip-1.66*wing
        dy -= .89*mouth+.88*bow+1.23*jaw+.87*chin
        dy += 1.14*spot(24,-66,18,12)+2.02*spot(14,-46,16,10)
        dz += 1.37*medial-1.43*lower-1.71*cheek-1.74*spot(50,-28,14,13)
        dz -= 1.04*tip+1.53*bridge-1.33*spot(1,-2,7,17)
        dz += 1.81*spot(8,-61,17,5)+1.62*spot(3,-75,18,5)-3.4*chin
        dz += 1.24*spot(6,-83,17,6)+1.51*spot(3,-32,7,7)
        dx -= 1.43*bridge-.81*tip
        dx += 1.76*side*spot(22,-67,16,6)
        dy -= 1.35*spot(20,-24,24,16)
        dy += 1.17*spot(30,-56,16,16)
        # Hard edge on the ramus below the ear. The masseter bulges
        # at the back and the thin skin pulls inward along its front.
        dx -= side*(2.76*cheek+4.25*hollow+1.82*spot(24,-90,26,17))
        dz -= 2.8*hollow+1.89*spot(43,-38,18,14)
        dz += 4.2*chin+1.54*bow+2.67*spot(8,-72,20,7)
        dy -= 2.74*spot(9,-85,23,26)+2.35*spot(33,-74,24,16)
        dy += 1.58*spot(16,-33,14,9)
        dy -= 1.43*spot(11,-68,14,5)-1.21*spot(8,-75,18,6)
        dx -= 2.41*side*spot(8,-69,25,11)
        dz += 2.16*spot(23,-17,18,10)+1.61*spot(0,-39,6,9)
        dz -= 1.89*spot(3,-21,10,10)+2.26*spot(24,-72,12,10)
        dy += 2.63*spot(14,-60,18,10)+1.57*spot(8,-97,16,16)
        dy -= 1.94*spot(17,18,15,12)+1.08*spot(32,18,18,13)
        dz += .98*spot(26,18,23,13)+1.4*spot(44,23,16,14)
        # Less projection from the lip rims and the point of the
        # chin. Give the philtrum and the upper lip a softer meeting.
        dz -= 2.46*spot(7,-61,14,6)+2.07*spot(3,-74,19,5)
        dz += 1.57*spot(22,-72,10,9)+2.38*spot(8,-85,16,9)
        dz += 1.98*spot(7,-109,24,13)+2.1*spot(29,-94,23,14)
        dy -= 1.08*spot(4,-108,20,19)
        dy -= .87*spot(8,-76,14,5)+1.37*spot(14,-60,14,11)
        dy += 1.08*spot(0,-29,9,13)+1.32*spot(8,-53,13,9)
        dz += 1.24*spot(14,-32,7.8,8.5)+1.72*spot(3,-32,10,7)
        dx -= side*(2.68*spot(59,-46,16,24)+1.32*spot(4,-14,8,11))
        dx += side*1.63*spot(16,-32,10,11)
        dy += 2.45*spot(23,-16,28,10)+.67*spot(52,-24,18,15)
        dx -= 1.52*side*spot(25,-105,18,17)
        # Recess the brow at the inner canthus. The forehead and
        # cheek both turn inward just before the tear duct.
        dz -= 3.04*spot(14,9,13,16)+1.55*spot(28,12,25,11)
        dz += 1.58*spot(1,8,7,10)+.96*spot(32,-19,18,10)
        dy -= 2.34*spot(22,29,25,12)+1.24*spot(8,24,16,11)
        dy -= 2.41*spot(39,-7,14,9)
        dx -= .84*side*spot(33,-14,24,9)
        # A rounded tip over separate wings, avoiding compression
        # of the low nostril rim when the lips pull up.
        dx += 2.46*side*spot(14,-31,10,12)*soft(12,21,z)
        dz += 3.38*wing+2.63*spot(13,-36,8,6)-1.51*spot(7,-20,11,15)
        dy += 1.74*spot(5,-26,13,16)*soft(29,38,z)
        dy -= 1.71*spot(7,-41,15,12)*soft(21,27,z)
        dz += 1.48*spot(3,-49,14,10)
        dz += 1.51*spot(4,-95,16,8)-1.96*spot(4,-79,19,7)
        dy += 1.04*spot(21,-60,13,12)
        dy += 1.18*spot(8,-118,23,9)
        dx -= side*(2.45*spot(61,-61,24,20)+1.58*spot(38,-89,24,19))
        dz -= 1.88*spot(37,-60,17,14)
        dz += 1.38*spot(44,-29,24,19)
        # Reduce the lower orbital bulge before blending into the
        # cheek plane. The lip rolls forward above the chin.
        dz -= 5.57*spot(34,-14,18,8)+1.02*spot(30,-24,18,8)
        dy -= 1.78*spot(34,-16,19,6)+1.43*spot(37,-25,19,13)
        dy -= .95*spot(39,23,14,9)
        dz += 1.22*spot(42,-8,14,7)
        dz += 1.63*spot(9,-81,14,8)-1.83*spot(8,-72,17,6)
        dz -= 1.74*spot(4,-98,21,11)
        dz += 1.36*spot(12,-36,8,7)
        dx -= 1.34*side*spot(21,-102,15,12)
    elif role=='Murmillo':
        # The heavy shield fighter has a compact face and a broad
        # chin. His brow sits close over both eyes and his left
        # cheekbone sits a little higher. Keep the nose inside the
        # grille, even when the eyes squeeze shut.
        arch = spot(30,27+.016*x,33,19)
        root = spot(4,11,15,20)
        bridge = spot(6,-6,9,24)*soft(12,27,z)
        nose = spot(6,-22,13,16)*soft(19,31,z)
        wing = spot(15,-28,10,9)
        cheek = spot(47,-27,20,19)
        hollow = spot(49,-51,18,17)
        corner = spot(21,-60,13,16)
        jaw = spot(47,-79,21,24)
        mouth = spot(6,-55,31,20)
        chin = spot(8,-94,31,21)
        lower = spot(19,-118,37,19)
        dx = side*(2.18*cheek-4.12*hollow+5.73*jaw+2.7*chin)
        dx += side*(1.71*mouth+1.49*corner-2.51*spot(61,22,18,44))
        dx += side*(1.2*wing-1.42*bridge-1.53*spot(50,-64,16,19))
        dx -= 1.57*bridge+.68*wing-.87*nose
        dy = -9.83*arch-.83*root-1.97*spot(15,27,17,15)
        dy -= 5.32*nose+4.16*wing+2.11*spot(3,-42,27,13)
        dy += 2.37*cheek+side*(1.08*cheek+.71*corner+.65*arch)
        dy -= 3.71*mouth+2.83*jaw+3.1*chin-2.74*lower
        dy += 2.48*spot(4,-69,20,8)+.93*corner
        dz = 6.93*arch+3.18*root-4.18*spot(19,39,39,21)
        dz += 3.6*spot(26,15,27,9)+2.17*spot(56,36,19,23)
        dz += 1.87*bridge+2.56*nose+1.57*wing
        dz += 4.93*cheek+2.49*spot(26,-29,22,17)-1.81*hollow
        dz -= 5.63*mouth-3.48*corner+1.71*spot(8,-63,18,11)
        dz += 1.48*spot(8,-49,5,11)-1.4*spot(1,-43,4,11)
        dz += 10.83*chin+4.41*spot(11,-78,21,9)-6.96*lower
        dz -= 1.25*spot(3,-95,6,12)
        dz += 5.17*jaw+3.44*spot(38,-62,21,22)
        dy -= 2.19*spot(50,22,18,19)
        dz -= 2.71*arch+2.42*spot(22,16,19,12)
        dz += 1.94*spot(2,7,9,16)
        dy -= 1.41*spot(0,-29,22,13)+1.62*spot(9,-41,22,11)
        dz -= 2.6*spot(6,-15,14,20)
        dz += 1.48*spot(19,-33,12,16)
        dx -= side*(2.45*spot(10,-16,12,13)-1.34*spot(16,-29,14,8))
        dx -= side*(2.13*spot(59,-46,19,24)+1.77*spot(27,-60,18,17))
        dz -= 2.36*spot(33,-16,20,8)
        dz += 1.53*spot(17,-44,23,11)
        # Evert the wet edges and give the upper lip a longer
        # slope up to the nose. Keep the angles of the mouth quiet.
        dz += 3.11*spot(8,-53,18,9)+2.96*spot(5,-57,16,7)
        dz -= 3.09*spot(11,-68,18,10)+3.71*spot(9,-79,19,9)
        dz += 1.86*spot(21,-61,11,11)
        dy -= 1.44*spot(9,-58,17,15)
        dy += 1.87*spot(6,-70,16,9)
        dy -= 1.67*spot(10,-99,23,19)
        dx -= 1.78*side*spot(17,-101,17,20)
        dx -= 1.11*side*spot(51,-86,16,17)
        dz -= 1.15*spot(4,-96,21,16)
        dx += 1.36*side*spot(44,-50,21,12)
        # One cheek is flatter below the zygoma. The mouth has a
        # broad lower lip and a shallow crease below it.
        dy -= 2.25*spot(18,21,16,13)+1.15*spot(31,25,17,13)
        dy += 1.21*spot(45,34,21,18)
        dz += 3.14*spot(28,16,26,13)+1.42*spot(9,24,17,16)
        dz -= 3.12*spot(37,-25,19,17)+2.16*spot(18,-29,11,20)
        dz -= 1.51*spot(46,-43,16,17)
        dz += 1.92*spot(12,-34,11,11)+2.8*spot(4,-38,14,9)
        dx -= side*(2.08*spot(37,-36,23,20)+1.22*spot(42,-67,19,14))
        dy += .68*side*spot(20,-56,13,16)
        dy -= 1.48*spot(6,-72,22,12)
        dz += 3.35*spot(6,-70,18,8)+1.26*spot(12,-61,18,5)
        dz -= 1.71*spot(6,-52,18,10)
        dz -= 1.97*spot(2,-100,16,12)
        dx += side*1.04*spot(31,-87,17,14)
        dz -= 1.26*spot(53,-49+.1*x,14,16)
        # Keep the underside of his nose free of the moustache on
        # the speaking shapes. Smooth the transitions at his chin.
        dy += 2.19*spot(2,-34,11,7)
        dy -= 1.43*spot(16,-29,12,16)
        dz -= 2.17*spot(5,-34,9,7)*soft(36,28,z)
        dz -= 2.16*spot(7,-14,23,26)
        dz += 1.41*spot(14,-30,10,9)
        dx -= 1.37*side*spot(16,-14,14,19)
        dz -= 2.05*spot(8,-47,21,8)
        dz += 1.36*spot(4,-58,15,7)
        dz -= 1.11*spot(3,-70,18,8)
        dz += 1.89*spot(11,-78,21,8)+1.62*spot(12,-96,25,11)
        dy -= 1.08*spot(6,-64,21,16)
        dy -= 1.36*spot(4,-104,36,16)
        dy += 1.76*spot(15,26,12,13)-1.21*spot(46,27,19,12)
        dz += 1.34*spot(28,21,19,17)
        dz -= 2.35*spot(28,-14,17,7)
        dy += .82*spot(21,-62,9,13)
        dx -= 1.38*side*spot(24,-61,18,16)
        dx += 2.18*side*spot(23,-98,21,14)
    elif role=='Thraex':
        # The short swordsman. A broad bent bridge, low forehead,
        # prominent outer eyebrows, high cheeks and a wide jaw.
        arch=spot(29,27-.031*x,30,18)
        root=spot(9,15,16,16)
        bridge=spot(3,-9,12,22)*soft(12,31,z)
        breakline=spot(3,-15,14,9)*soft(15,26,z)
        nose=spot(2,-28,13,16)*soft(12,28,z)
        wing=spot(14,-28,12,11)
        cheek=spot(44,-29,21,19)
        hollow=spot(49,-51,18,19)
        corner=spot(23,-62,14,13)
        mouth=spot(6,-60,28,21)
        chin=spot(12,-96,25,17)
        jaw=spot(48,-84,22,22)
        low=spot(11,-119,37,18)
        dx=side*(4.88*cheek-1.6*hollow+9.73*jaw+4.41*chin)
        dx+=side*(2.5*wing+2.42*breakline+1.23*bridge)
        dx+=3.68*breakline-1.87*nose-.37*wing
        dx-=side*(2.22*mouth+1.21*corner+1.03*spot(61,24,16,33))
        dy=-9.24*arch-2.95*root-6.64*nose-2.34*wing
        dy-=2.49*spot(36,20,19,15)+3.03*spot(43,27,19,13)
        dy+=side*(1.07*cheek-.85*arch+.69*corner)
        dy+=1.36*cheek-1.59*chin-2.6*jaw+4.34*low
        dy+=2.21*spot(5,-73,21,9)-1.51*spot(12,-58,16,7)
        dy-=2.29*spot(6,-35,19,10)+2.02*breakline
        dz=7.33*arch+2.44*root+2.65*spot(22,16,17,14)
        dz+=3.43*bridge+1.61*breakline+4.44*nose+1.62*wing
        dz+=7.15*cheek+1.94*spot(21,-31,17,15)-1.52*hollow
        dz+=1.5*spot(33,-17,20,12)
        dz-=4.36*mouth+2.82*spot(9,-71,18,8)-2.11*corner
        dz-=1.73*spot(2,-44,7,10)+1.15*spot(1,-96,6,9)
        dz+=5.82*chin+4.79*jaw-7.73*low+3.16*spot(35,-67,17,23)
        dz+=2.32*spot(29,49,42,19)
        dx-=side*(4.41*cheek+7.82*jaw-5.03*hollow+3.1*chin)
        dx-=side*(1.9*wing+2.55*breakline+2.38*spot(11,-27,11,15))
        dx+=side*(2.44*spot(29,-55,19,14)+2.64*spot(43,-48,19,23))
        dy-=1.46*spot(20,25,24,17)
        dy+=2.09*spot(46,27,19,16)
        dy-=1.47*arch+.74*root
        dy+=3.23*spot(17,-92,33,26)+1.4*spot(10,-71,24,13)
        dy+=3.68*spot(8,-27,15,12)-.78*spot(11,-35,16,10)
        dy-=.92*spot(7,-64,21,7)+.62*spot(23,-15,15,18)
        dz-=2.61*nose+2.03*breakline+2.34*spot(39,-24,24,17)
        dz-=3.17*spot(11,-15,12,23)+1.78*spot(17,-29,14,10)
        dz-=3.46*jaw+2.41*chin
        dz+=3.85*mouth+1.9*spot(19,-60,14,9)
        dz-=2.36*spot(3,-53,18,8)+1.69*spot(14,-72,14,5)
        dz+=2.13*spot(8,-45,15,10)-2.15*spot(13,-82,22,10)
        dz+=2.28*spot(53,-12,16,21)
        dz-=3.21*spot(24,19,17,15)
        dx-=side*1.52*spot(49,20,20,21)
        # Lay the outer end of the brow down across the temple.
        # Tuck in the corner of the eye where the skin is folded.
        dy-=6.27*spot(46,32,14,15)
        dy+=2.63*spot(24,18,16,12)+1.62*spot(10,26,12,16)
        dz+=2.62*spot(40,25,19,18)
        dz-=4.01*spot(44,8,11,8)
        dz-=2.29*spot(17,21,15,12)
        dx+=1.67*side*spot(58,15,12,21)
        dx-=1.53*side*spot(50,-26,14,19)
        dx-=1.84*side*spot(13,-28,12,18)
        dy-=2.85*spot(9,-24,13,16)*soft(12,31,z)
        dz+=2.66*spot(4,-27,13,15)*soft(17,28,z)
        dz+=1.16*spot(15,-37,11,8)
        dx+=1.43*spot(8,-18,13,10)
        dy-=1.54*spot(8,-54,18,11)+.89*spot(4,-63,19,9)
        dy+=.92*spot(22,-62,13,11)
        dz-=2.66*spot(8,-51,18,11)+1.46*spot(3,-69,17,11)
        dz+=1.49*spot(13,-61,13,9)+2.16*spot(7,-88,18,10)
        dx-=2.41*side*spot(22,-62,14,17)
        dz-=1.63*spot(4,-105,16,10)
        dy-=2.06*spot(12,-100,24,16)
        dx+=1.18*side*spot(30,-91,17,15)
        dy-=2.21*spot(45,-77,23,26)
        dz-=1.13*spot(51,-35,19,21)
        # Plane beneath the philtrum and a fuller roll at the
        # lower lip. The chin sits behind its base.
        dy-=1.83*spot(9,-49,14,9)
        dy-=1.07*spot(8,-72,17,7)
        dy+=1.13*spot(1,-60,18,5)
        dy-=.86*spot(24,-66,12,10)
        dz+=1.05*spot(6,-58,17,7)+1.21*spot(4,-54,5,9)
        dz-=1.27*spot(8,-69,14,6)+2.3*spot(7,-96,21,16)
        dz+=1.68*spot(10,-79,19,10)
        dz-=1.04*spot(9,-49,14,9)
        dx+=1.08*side*spot(14,-66,16,10)
        dy-=2.19*spot(15,-109,24,17)
        dz-=2.8*spot(12,-110,27,17)
        dz+=1.51*spot(20,-19,12,11)
        dz+=2.02*spot(13,-33,12,11)
        dx+=1.45*side*spot(13,-32,12,10)
        dx-=1.58*side*spot(45,-51,20,19)
        dy-=1.11*spot(47,-26,21,16)
        dz-=1.29*spot(31,-29,21,21)
        dy+=1.37*spot(25,21,19,14)-.78*spot(18,30,17,13)
        dz+=1.4*spot(18,20,16,15)+1.45*spot(4,17,21,23)
        dy+=.89*spot(45,34,19,24)
        dz+=1.46*spot(6,-54,16,6)-1.21*spot(1,-62,13,9)
        dz+=2.66*spot(7,-73,17,7)-1.65*spot(4,-89,20,7)
        dy+=1.58*spot(5,-49,14,9)
        dy-=1.31*spot(3,-71,16,7)
        dy+=1.32*spot(8,-31,10,9)
        dz+=1.25*spot(8,-27,13,9)
        dx-=1.23*side*spot(14,-31,11,13)
        dy-=1.62*spot(24,22,17,10)+.93*spot(36,27,19,13)
        dx-=1.35*side*spot(27,22,16,15)
        dx+=1.96*side*spot(36,-85,21,21)
        dz+=1.26*spot(42,-30,21,19)
        dz-=2.13*spot(31,-16,16,7)
        dz+=2.26*spot(21,-45,16,12)
    elif role=='Hoplomachus':
        # Tall eye openings beneath a single low ridge. The lean
        # plane under each cheek turns in to the corner of the jaw.
        ridge=spot(29,26-.019*x,31,17)
        tail=spot(45,28,21,17)
        inner=spot(11,17,14,21)
        bridge=spot(3,-11,11,26)*soft(12,27,z)
        tip=spot(4,-27,13,16)*soft(14,32,z)
        wing=spot(15,-31,10,14)
        cheek=spot(43,-24,24,16)
        hollow=spot(47,-50,20,20)
        mouth=spot(8,-61,24,20)
        edge=spot(24,-62,15,12)
        chin=spot(8,-94,22,18)
        jaw=spot(39,-83,24,19)
        low=spot(4,-115,23,17)
        dx=side*(3.74*cheek-4.22*hollow+2.58*jaw+1.23*chin)
        dx+=side*(.91*wing-1.42*tip-.91*bridge-1.42*edge)
        dx+=side*(1.73*spot(59,28,18,32)-1.77*spot(51,3,13,16))
        dx+=1.13*tip-.84*bridge+.68*edge
        dy=-9.96*ridge-6.46*tail-2.84*inner
        dy-=6.14*tip+1.82*wing+1.62*bridge
        dy+=side*(.94*cheek-1.11*tail+.69*edge)
        dy+=1.65*cheek-1.51*chin+1.93*low-1.16*jaw
        dy+=1.75*spot(8,-72,16,8)-2.15*spot(7,-53,18,10)
        dy-=2.38*spot(5,-35,15,12)+1.55*spot(21,-26,15,12)
        dz=5.94*ridge+2.35*tail+3.89*inner-1.46*spot(47,9,13,11)
        dz+=3.86*bridge+7.13*tip+1.58*wing+1.11*spot(21,-19,18,12)
        dz+=6.23*cheek+1.64*spot(21,-37,18,18)-3.35*hollow
        dz-=4.16*mouth+2.11*spot(8,-72,16,9)-.77*edge
        dz-=2.13*spot(4,-48,8,7)+1.74*spot(9,-81,14,6)
        dz+=2.79*chin+4.81*jaw-5.73*low+2.42*spot(28,-68,11,21)
        dz+=2.14*spot(7,49,41,23)-2.61*spot(32,11,15,14)
        # Straighten the outer half of the brow, move the whole
        # plane of the nose back above the upper lip.
        dy-=3.83*spot(14,24,16,16)
        dy+=3.48*spot(43,26,17,14)
        dz-=4.18*spot(1,-21,14,17)*soft(19,31,z)
        dz-=1.84*spot(13,15,12,11)+2.36*spot(9,-35,16,13)
        dx-=1.13*side*spot(13,-27,11,14)
        dz-=3.95*spot(41,-26,20,16)
        dy+=1.96*spot(22,-62,14,14)
        dz+=1.86*spot(4,-66,15,13)-1.51*spot(2,-96,19,16)
        dy+=.81*spot(9,-56,16,9)-.92*spot(6,-67,16,9)
        dx+=1.3*side*spot(21,-62,16,12)
        dz+=3.36*spot(26,-53,18,24)
        dx-=1.44*side*spot(51,-28,18,18)
        dy-=2.38*spot(8,-94,23,17)
        dy+=2.16*spot(17,24,16,14)-.93*spot(45,28,21,17)
        dz-=2.29*spot(12,21,19,11)
        dz+=1.46*spot(58,-13,15,12)-2.11*spot(40,-29,18,19)
        dx-=1.56*side*spot(44,-24,25,21)
        dx+=1.23*side*spot(51,-47,16,12)
        dy-=1.68*spot(5,-62,21,16)
        dz+=.91*spot(15,-60,18,9)-1.51*spot(9,-71,16,9)
        dz-=2.52*spot(6,-32,14,13)*soft(18,34,z)
        dz+=1.95*spot(5,-10,11,15)*soft(11,26,z)
        dx-=1.67*side*spot(11,-27,11,12)
        dx+=1.37*side*spot(29,-84,17,18)
        dx-=1.11*side*spot(7,-24,14,12)
        dz-=2.38*spot(7,-36,12,9)
        dz+=1.54*spot(4,-25,11,11)*soft(12,29,z)
        dz+=1.36*spot(27,-18,18,14)
        dz-=1.83*spot(41,-27,20,16)
        dy+=2.16*spot(8,-30,18,16)
        dy-=1.33*spot(45,-38,24,16)
        dy+=1.66*spot(10,-53,18,13)
        dz+=.91*spot(26,-59,18,18)
        dz+=2.11*spot(6,-80,16,10)
        dy-=.86*spot(27,-78,18,15)
    elif role=='Murmillo2':
        # Wide-set, heavy lid, fleshy cheek, a creased glabella
        # and a blunt, short chin to match the low bridge.
        arch=spot(29,28-.027*x,31,16)
        tail=spot(47,30,17,17)
        root=spot(9,24,17,12)
        shelf=spot(24,16,19,12)
        ridge=spot(4,-11,11,22)*soft(13,28,z)
        tip=spot(1,-23,14,16)*soft(17,29,z)
        wing=spot(17,-26,11,14)
        cheek=spot(40,-29,26,22)
        temple=spot(58,18,18,28)
        mound=spot(48,-56,24,22)
        corner=spot(23,-58,11,11)
        lips=spot(8,-57,24,19)
        jaw=spot(47,-78,22,25)
        chin=spot(9,-95,29,18)
        low=spot(7,-116,24,17)
        dx=side*(2.73*wing+2.43*ridge+2.46*tip)
        dx+=side*(4.42*jaw+2.54*chin-2.88*temple-2.93*corner)
        dx+=side*(1.54*mound-1.42*spot(17,-47,13,16))
        dx+=.32*cheek-.92*tip+1.23*ridge+.73*corner
        dy=-9.34*arch-3.33*root-6.39*tail-1.84*shelf
        dy-=5.68*tip+4.79*wing+2.98*spot(4,-31,17,11)
        dy-=1.73*spot(8,-48,19,12)+1.55*jaw+1.71*chin
        dy+=3.21*spot(6,-68,18,8)-2.71*spot(8,-49,17,7)+1.23*low
        dy+=side*(1.34*arch-.86*cheek-.83*corner+1.41*jaw)
        dz=5.56*arch+2.98*tail+4.41*root-1.43*shelf
        dz-=2.68*spot(1,21,3,14)+2.32*spot(41,10,19,12)
        dz+=1.38*ridge+3.67*tip+4.56*wing
        dz+=7.12*cheek+2.98*mound+.78*spot(29,-17,22,12)
        dz+=2.63*spot(16,-28,12,16)+1.93*spot(22,-40,14,13)
        dz-=7.61*lips+2.72*spot(5,-69,20,10)+1.27*spot(4,-41,8,7)
        dz+=1.26*corner+3.91*spot(34,-61,18,20)
        dz+=6.15*chin+4.74*jaw-5.31*low-1.61*spot(4,-78,16,8)
        dz+=1.56*spot(11,47,38,19)-1.51*spot(11,66,34,21)
        dx-=2.57*side*spot(11,-25,11,16)
        dz-=2.08*spot(12,-29,14,14)+2.31*spot(2,-24,14,11)
        dz+=3.18*spot(21,17,18,14)
        dy+=2.29*spot(25,24,20,18)-1.26*spot(13,20,10,19)
        dy+=1.43*spot(23,-59,13,12)
        dz-=3.55*spot(6,-44,16,7)+1.58*spot(5,-72,16,8)
        dz+=1.99*spot(12,-84,18,9)
        dy-=2.21*spot(8,-89,22,18)
        dy-=3.46*spot(32,-83,24,23)
        dz-=2.86*spot(3,-107,23,13)
        dx-=1.93*side*spot(58,-50,20,24)
        dx+=1.44*side*spot(12,-24,13,16)
        dy+=2.36*spot(9,-38,15,12)
        dz-=2.55*spot(4,-21,12,16)*soft(14,32,z)
        dz-=3.17*spot(6,23,17,13)+1.85*spot(39,23,21,16)
        dz+=1.67*spot(4,21,4,19)
        dy+=1.28*spot(32,22,17,14)
        dz+=2.59*spot(4,-91,19,14)+2.22*spot(23,-81,14,18)
        dz+=1.23*spot(8,-53,18,8)-1.68*spot(8,-72,17,8)
        dz-=2.04*spot(46,-26,20,19)
    elif role=='Secutor':
        # The older pursuit fighter. A long ridged bridge, hooded
        # eyes and wide jaw with the chin a little further forward.
        inner=spot(12,21,18,14)
        arch=spot(28,20+.025*x,27,13)
        tail=spot(44,23,17,14)
        nose=spot(4,-25,11,17)*soft(18,30,z)
        wing=spot(16,-29,13,12)
        shelf=spot(4,-11,11,17)*soft(11,24,z)
        cheek=spot(43,-27,23,18)
        under=spot(29,-17,18,11)
        hollow=spot(46,-52,17,21)
        mouth=spot(11,-61,24,17)
        corner=spot(24,-62,13,12)
        jaw=spot(43,-83,21,17)
        chin=spot(9,-96,30,17)
        low=spot(15,-113,23,16)
        dx=side*(1.34*cheek-4.37*hollow+5.23*jaw+2.42*chin)
        dx-=side*(4.15*spot(59,12,22,32)+1.55*spot(63,-51,14,24))
        dx+=side*(1.36*wing+1.07*shelf+1.13*corner)
        dx+=1.36*shelf-.68*nose+.78*mouth-.5*jaw
        dy=-5.15*arch-2.42*inner-6.46*tail
        dy-=6.43*nose+4.41*wing+1.38*shelf
        dy-=2.2*spot(2,-37,14,9)+2.22*spot(9,-46,17,12)
        dy+=side*(.91*cheek+.43*corner-1.11*arch+.51*jaw)
        dy+=.75*cheek-2.1*chin-2.84*jaw-1.24*mouth+1.97*low
        dy-=1.5*spot(10,-53,18,8)-1.21*spot(9,-72,18,9)
        dz=5.84*arch+2.47*inner+1.56*tail-1.73*spot(2,20,5,14)
        dz-=2.71*spot(43,13,13,14)
        dz+=2.76*shelf+1.52*wing+.88*nose+2.38*spot(3,-34,11,9)
        dz+=7.24*cheek+1.13*under-1.06*hollow
        dz+=3.12*spot(23,-36,16,22)+3.42*spot(35,-63,21,19)
        dz+=4.5*mouth+2.74*corner+1.76*spot(9,-56,17,8)
        dz-=2.18*spot(4,-45,6,9)+1.41*spot(12,-79,19,8)
        dz+=1.56*spot(12,-70,18,10)
        dz+=4.18*chin+5.72*jaw-5.77*low-1.19*spot(1,-96,6,12)
        dz+=4.97*spot(19,54,39,22)+3.46*spot(4,38,22,15)
        dx-=3.42*side*spot(46,-26,24,16)
        dx+=1.36*side*spot(38,-52,19,21)
        dx-=1.93*side*spot(40,-84,24,19)
        dz-=4.36*spot(42,-26,21,17)
        dz+=1.63*spot(34,-61,18,24)+2.25*spot(13,-84,19,15)
        dz-=2.96*spot(9,-33,17,14)
        dz-=2.52*spot(10,11,16,13)
        dy+=1.92*spot(14,-31,17,11)
        dy+=1.38*spot(26,22,25,11)
        dy+=2.38*spot(7,-56,17,8)-1.94*spot(8,-67,17,9)
        dy-=1.87*spot(26,-65,11,13)
        dx-=1.73*side*spot(46,-26,24,16)
        dz+=1.17*spot(5,-70,18,8)-1.44*spot(8,-49,17,9)
        dz-=2.96*spot(11,-29,13,16)
        dz+=1.51*spot(4,-11,11,13)*soft(12,37,z)
        dz-=2.47*spot(18,19,21,14)+2.36*spot(44,-29,23,15)
        dy+=1.68*spot(27,25,24,13)
        dy-=1.27*spot(19,-53,18,10)
        dx-=1.63*side*spot(13,-26,13,13)
        dx+=1.16*side*spot(10,-62,21,19)
        dx-=1.29*side*spot(61,-61,18,26)
        dy-=1.63*spot(4,-21,14,12)
        dz+=1.46*spot(23,-42,17,17)
        dz+=1.35*spot(4,-26,14,16)*soft(17,35,z)
        dz-=2.49*spot(8,-94,18,16)
        dz+=2.79*spot(17,-37,14,13)+1.62*spot(28,-37,14,17)
        dz-=2.13*spot(5,-16,11,15)*soft(12,30,z)
        dz-=2.48*spot(40,8,14,10)
        dx+=1.46*side*spot(10,-28,11,13)
        dy-=1.31*spot(34,21,24,16)
        dy+=1.37*spot(17,-59,13,9)
        dy-=.92*spot(7,-73,17,7)
    elif role=='Provocator':
        # The older challenger. Receding temples, lean cheeks, long
        # narrow bridge with a heavy tip and a straight upper lip.
        arch=spot(29,21-.025*x,27,13)
        root=spot(8,21,16,16)
        tail=spot(44,23,17,14)
        nose=spot(2,-27,11,17)*soft(15,31,z)
        wing=spot(15,-32,13,13)
        bridge=spot(6,-11,11,17)*soft(11,24,z)
        cheek=spot(41,-27,23,18)
        hollow=spot(43,-52,17,21)
        mouth=spot(11,-61,24,17)
        corner=spot(24,-62,13,12)
        jaw=spot(46,-82,22,22)
        chin=spot(8,-98,21,17)
        low=spot(11,-115,29,17)
        dx=side*(2.94*cheek-4.43*hollow+1.23*jaw-1.42*chin)
        dx-=side*(4.75*spot(60,14,24,36)+3.62*spot(64,-49,17,32))
        dx-=side*(2.41*wing+2.17*bridge+1.92*corner)
        dx-=1.17*bridge-1.48*nose+.33*mouth
        dx-=2.84*side*spot(10,-21,14,14)
        dy=-4.25*arch-3.42*root-6.64*tail
        dy-=7.74*nose+3.99*wing+2.39*bridge
        dy-=2.64*spot(2,-37,14,9)+2.22*spot(9,-46,17,12)
        dy+=side*(.91*cheek+.37*corner-1.26*arch+.51*jaw)
        dy+=1.75*cheek-2.85*chin-2.84*jaw-2.86*mouth+1.22*low
        dy+=.75*spot(11,-54,18,8)-.67*spot(10,-69,17,9)
        dz=5.64*arch+2.16*root+1.76*tail-1.17*spot(1,21,5,14)
        dz-=2.74*spot(43,13,13,14)
        dz+=3.46*bridge-.72*wing+2.42*nose+3.16*spot(3,-34,11,9)
        dz+=6.61*cheek+1.55*spot(29,-17,18,11)-2.15*hollow
        dz+=4.53*spot(23,-36,16,22)+3.94*spot(35,-63,21,19)
        dz+=3.63*mouth+3.28*corner+1.63*spot(9,-56,17,8)
        dz-=1.76*spot(4,-45,6,9)+2.14*spot(12,-79,19,8)
        dz+=1.84*spot(12,-70,18,10)
        dz+=4.73*chin+4.81*jaw-6.27*low-1.13*spot(1,-96,6,12)
        dz+=5.92*spot(19,54,39,22)+3.04*spot(4,38,22,15)
    elif role=='Provocator2':
        # Wide low bridge, flared nostrils, jutting cheek bones and
        # broad chin. The corners of the mouth turn slightly up.
        root=spot(9,17,17,12)
        arch=spot(34,20+.016*x,27,12)
        outside=spot(46,23,17,14)
        tip=spot(4,-27,11,15)*soft(23,40,z)
        wing=spot(17,-32,13,13)
        bridge=spot(6,-6,16,19)*soft(12,21,z)
        cheek=spot(45,-25,22,18)
        hollow=spot(46,-51,20,19)
        mouth=spot(10,-61,24,17)
        corner=spot(24,-62,13,12)
        jaw=spot(44,-82,22,24)
        chin=spot(9,-98,21,17)
        low=spot(9,-114,29,17)
        dx=side*(4.32*cheek-4.46*hollow+3.46*jaw+2.35*chin)
        dx-=side*(4.85*spot(61,14,24,36)+1.87*spot(65,-48,17,34))
        dx+=side*(4.72*wing+2.24*bridge+2.48*corner)
        dx+=.68*bridge-.34*wing-.53*mouth
        dy=-3.14*arch-5.77*root-3.88*outside
        dy-=3.74*tip+1.23*wing+1.19*bridge
        dy+=side*(.56*cheek-.49*corner-1.11*arch+.74*jaw)
        dy+=1.75*cheek-4.85*chin-2.84*jaw+1.19*corner-1.48*mouth
        dy+=1.42*spot(11,-53,18,8)-2.13*spot(10,-69,17,9)
        dz=5.28*arch+2.58*root+1.52*outside-1.36*spot(2,19,6,12)
        dz-=2.34*spot(44,13,14,13)
        dz-=5.65*bridge+3.46*tip
        dz+=1.74*spot(16,-31,10,9)-3.31*spot(1,-37,11,9)
        dz+=7.27*cheek+1.72*spot(29,-17,18,11)-2.61*hollow
        dz+=3.86*spot(23,-36,16,22)+3.27*spot(35,-63,21,19)
        dz+=6.14*mouth+4.13*corner+2.43*spot(9,-56,17,8)
        dz-=1.43*spot(4,-45,6,9)+2.05*spot(12,-79,19,8)
        dz+=3.14*spot(12,-69,18,10)
        dz+=4.24*chin+4.04*jaw-6.57*low-1.18*spot(1,-96,6,12)
        dz+=5.92*spot(16,54,39,22)+3.41*spot(4,38,22,15)
        dx-=side*4.19*spot(62,-51,20,45)
        dx-=side*4.61*spot(47,-82,22,29)
        dx-=side*2.47*spot(27,-98,21,29)
        dy-=1.61*spot(19,-103,27,19)
        dz+=1.13*spot(13,-61,24,17)
        dz+=2.32*spot(29,-21,25,11)
        dz+=4.04*spot(44,40,25,35)
    elif role=='Horn':
        # The near cornu player. A prominent hooked tip and loose,
        # angular cheeks. The lips seal against the mouthpiece.
        brow=spot(27,16+.049*x,26,12)
        root=spot(6,7,14,13)
        tail=spot(42,14,19,12)
        tip=spot(3,-23,14,15)*soft(18,34,z)
        wing=spot(15,-31,10,9)
        bridge=spot(3,-5,10,15)
        cheek=spot(45,-25,19,15)
        hollow=spot(48,-56,19,24)
        mouth=spot(6,-59,18,14)
        corner=spot(22,-59,16,14)
        jaw=spot(44,-81,21,21)
        chin=spot(9,-95,23,19)
        dx=side*(2.49*cheek-6.49*hollow-3.23*jaw-2.95*chin-2.19*wing)
        dx-=side*(4.15*spot(59,12,22,32)+3.62*spot(64,-49,17,32))
        dx+=.94*bridge-1.42*tip-.34*chin
        dx-=side*(4.15*corner+1.83*spot(10,-22,13,16))
        dy=2.16*cheek-4.52*tip-1.93*wing-3.83*chin-2.71*mouth
        dy-=1.46*brow+3.46*root+2.34*tail+2.11*corner
        dy+=side*(.91*cheek+.37*corner-1.26*brow+.41*jaw)
        dy+=.81*spot(39,-106,29,26)
        dz=5.94*cheek-3.87*hollow+10.14*chin+4.32*brow+1.72*root
        dz+=2.17*bridge+2.08*wing-1.18*spot(10,-43,12,12)
        dz+=6.43*mouth+4.51*corner+1.78*jaw
        dz+=2.41*spot(6,-69,17,7)-1.96*spot(5,-78,18,6)
        dz+=1.04*spot(26,-29,17,19)+1.62*spot(49,-13,15,12)
        dz-=7.94*spot(8,-122,37,17)
        dz+=8.24*spot(5,49,44,21)+3.62*spot(34,32,28,21)
        dz+=1.12*spot(37,-54,19,29)+3.94*spot(36,-76,27,17)
        dz+=1.61*spot(25,-15,21,12)
        dz-=1.39*spot(1,-93,4,12)
        dz+=2.35*spot(8,-57,12,9)
        dy-=2.02*spot(13,-52,19,9)
        dy+=1.56*spot(8,-68,12,8)
        dz-=4.21*spot(7,-53,18,18)
        dz+=1.67*spot(43,-49,21,25)
        dy+=1.61*spot(21,19,23,18)
        dx+=2.76*side*spot(63,-14,18,38)
    elif role=='Horn2':
        # The older cornu player. A broad forehead and brow, low
        # eyelid folds, big square chin and the lower lip pushed up.
        arch=spot(31,25+.019*x,34,19)
        root=spot(2,11,15,19)
        outside=spot(44,23,19,17)
        cheek=spot(42,-25,23,18)
        jaw=spot(49,-77,23,27)
        chin=spot(6,-99,27,19)
        low=spot(19,-121,32,21)
        mouth=spot(9,-67,22,14)
        corner=spot(23,-65,13,16)
        tip=spot(5,-26,14,17)*soft(19,31,z)
        wing=spot(17,-35,12,10)
        hollow=spot(47,-54,18,24)
        dx=side*(3.46*cheek+5.33*jaw+2.42*chin+3.06*wing-3.76*corner)
        dx-=side*(2.63*hollow-1.42*outside+2.81*spot(7,-58,17,14))
        dx+=.83*tip-.33*corner-.61*wing
        dy=-5.87*arch-3.41*root-2.85*outside
        dy-=1.69*cheek+4.43*tip+1.79*wing+2.45*jaw-5.31*low
        dy+=1.51*mouth+2.61*spot(11,-74,24,12)-2.34*spot(11,-57,19,9)
        dy+=side*(.42*corner-.74*arch+.59*jaw)
        dz=5.52*arch+5.63*root+2.38*outside
        dz+=4.43*cheek-1.72*hollow+5.16*jaw+13.82*chin
        dz-=7.82*low+3.29*spot(39,44,43,32)
        dz+=3.91*tip+2.48*spot(6,-15,14,24)-1.51*wing
        dz+=2.76*spot(21,-47,16,19)+3.6*spot(36,-66,21,19)
        dz+=1.73*mouth+1.64*corner
        dz-=1.35*spot(6,-52,7,10)+1.62*spot(9,-80,17,8)
        dz+=1.44*spot(4,-69,17,11)+2.31*spot(8,-88,24,13)
        dz+=2.71*spot(28,-16,18,12)+2.24*spot(26,51,29,25)
        dz+=1.77*spot(15,27,29,15)-1.55*spot(1,21,6,12)
        dz+=1.98*spot(19,-22,27,23)+2.21*spot(21,17,28,21)
        dx-=1.32*side*spot(51,-61,18,37)
        dy+=2.74*spot(40,25,26,15)
        dx+=2.58*side*spot(56,-1,22,25)
        dz+=2.85*spot(42,-7,22,18)
        dz+=3.82*spot(9,-15,14,24)
        dz+=2.56*spot(11,-49,14,19)
        dz+=1.82*spot(41,-57,19,25)
        dy-=1.44*spot(28,-74,26,28)
    elif role=='Trumpeter':
        # A long angular midface, thin nose and inward cheeks.
        arch=spot(29,18+.033*x,29,14)
        root=spot(8,14,19,17)
        nose=spot(4,-22,13,16)*soft(18,33,z)
        wing=spot(14,-31,10,9)
        bridge=spot(6,-6,9,24)*soft(9,24,z)
        cheek=spot(42,-28,19,17)
        hollow=spot(45,-51,18,24)
        mouth=spot(8,-59,22,14)
        corner=spot(23,-59,16,15)
        jaw=spot(45,-80,23,19)
        chin=spot(11,-96,22,19)
        dx=side*(2.18*cheek-6.73*hollow-4.53*jaw-2.37*chin-2.41*wing)
        dx-=side*(4.68*spot(58,14,25,34)+4.69*spot(62,-47,21,32))
        dx+=1.17*bridge-1.42*nose-.37*chin-1.09*corner
        dx-=side*(2.14*corner+1.66*spot(11,-22,14,18))
        dy=1.83*cheek-9.83*nose-4.12*wing-6.36*chin-5.31*mouth
        dy-=2.36*arch+2.86*root+3.11*corner+3.74*jaw
        dy+=side*(.91*cheek-.53*corner-1.28*arch+.44*jaw)
        dy+=1.43*spot(31,-107,30,27)
        dz=5.72*cheek-3.63*hollow+9.71*chin+4.41*arch+1.79*root
        dz+=3.14*bridge+2.28*wing+3.83*nose-1.64*spot(10,-43,12,12)
        dz+=4.94*mouth+4.41*corner+2.24*jaw
        dz+=2.21*spot(7,-68,18,8)-1.96*spot(5,-78,18,6)
        dz+=.91*spot(26,-29,17,19)+1.62*spot(49,-13,15,12)
        dz-=7.94*spot(8,-122,37,17)
        dz+=6.29*spot(5,49,44,21)+3.62*spot(34,32,28,21)
        dz+=1.66*spot(37,-54,19,29)+3.94*spot(36,-76,27,17)
        dz+=2.71*spot(24,-12,21,11)-1.11*spot(2,22,6,16)
        dz-=1.39*spot(1,-93,4,12)
        dz+=2.35*spot(8,-57,12,9)
        dy-=1.48*spot(13,-52,19,9)
        dy+=1.71*spot(8,-68,12,8)
        dz-=4.38*spot(4,-25,14,24)
        dz-=1.88*spot(7,-53,18,18)
        dz+=1.71*spot(46,-43,26,27)
        dz+=2.21*spot(34,-63,27,19)
        dx+=2.16*side*spot(61,-61,18,29)
        dx+=2.43*side*spot(67,21,17,26)
        dy+=2.84*spot(28,-77,23,15)
        dy+=1.65*spot(15,-55,19,17)
    delta = np.column_stack([dx,dy,dz])*(face*lids)[:,None]

    # Hold the rims perfectly rigid, fading out well beyond the
    # last eyelid loop so lash anchors and blinks remain aligned.
    socket = np.sign(x)*spacing*soft(5,13,u)*soft(-13,2,z)*soft(
        34,16,np.hypot(u-eye,y*1.36))

    # Neck muscles run obliquely from below the ear to the clavicle.
    # Ease back into the existing rig well before the open boundary.
    neck = soft(-157,-131,y)*soft(-71,-108,y)*soft(-148,-91,z)*soft(-8,-44,z)
    diagonal = spot(46+.31*(y+96),-126,9,44)
    delta[:,0] -= lean*side*(5.6*spot(53,-122,37,35)-1.4*diagonal)*neck
    delta[:,0] -= side*((8.1 if role=='Raker' else 10.1)*below*spot(57,-102,42,45)+1.2*angle)
    delta[:,1] += 3.75*angle - 1.5*below
    delta[:,2] -= 2.3*angle
    # Move the throat forward under the jaw. Fade the correction
    # through the collar and into the muscles either side.
    delta[:,2] += (10.3 if role=='Raker' else 12.5)*spot(0,-131,35,24)*soft(-78,-34,z)*soft(-158,-140,y)
    delta[:,0] += 3.2*side*spot(46,-129,26,28)*neck
    if role=='Raker':
        # Bring the lobes in towards the jaw and turn the outer rim
        # forward. The lower ear shouldn't project farther than the helix.
        flank = soft(-109,-68,z)*soft(-17,-44,z)
        delta[:,0] -= side*4.2*spot(67,-41,18,24)*flank
        delta[:,0] += side*1.35*spot(52,-80,23,19)*flank
        helix = soft(65,79,u)*soft(-121,-92,z)*soft(-47,-69,z)
        delta[:,0] += side*helix*(2.4*spot(78,-6,16,19)-5.25*spot(79,-51,20,19))
        delta[:,1] += 4.35*helix*spot(79,-46,17,18)
        delta[:,2] += 5.2*helix*spot(78,-24,20,44)
        delta[:,0] -= 2.45*side*spot(55,-38,30,39)*soft(-47,-16,z)
        delta[:,1] += 1.65*spot(27,-60,18,11)*soft(4,17,z)
        delta[:,2] += (1.45*spot(30,-58,17,12)+1.85*spot(40,-13,15,12))*soft(2,7,z)*lids
    elif role=='Porter':
        # Tuck in the lobe, narrow the shoulders of the throat a fraction,
        # and lift the brow ridge away from the medial corner.
        delta[:,0] -= side*3*spot(75,-46,22,16)*soft(-51,-72,z)
        delta[:,0] -= side*3.1*spot(53,-131,25,24)*neck
        delta[:,1] += 2.45*spot(19,24,18,12)*soft(0,10,z)*lids
        delta[:,2] -= .94*spot(13,25,17,19)*soft(0,10,z)*lids
        delta[:,2] += 1.5*spot(9,-63,13,6)*soft(14,26,z)
        delta[:,2] -= 1.23*spot(0,-77,28,12)*soft(14,26,z)

    elif role=='Veteran':
        # Pronounced jaw angle and an older ear with a longer lobe.
        flank = soft(-104,-67,z)*soft(-5,-28,z)
        delta[:,0] += side*4.05*spot(55,-75,23,22)*flank
        delta[:,0] -= side*.72*spot(56,-115,18,17)*neck
        delta[:,0] += side*2.7*diagonal*neck
        helix = soft(60,77,u)*soft(-136,-86,z)*soft(-41,-66,z)
        delta[:,0] -= side*helix*3.4*spot(74,-44,17,21)
        delta[:,0] += side*helix*.33*spot(75,-8,17,16)
        delta[:,1] += helix*(1.1*spot(78,-3,19,24)-3.4*spot(76,-44,18,17))
        delta[:,2] += helix*3.9
        delta[:,0] += 2.8*side*spot(47,-123,21,26)*neck
        delta[:,2] -= 6.3*spot(13,-136,34,21)*soft(-67,-25,z)*soft(-157,-131,y)

    elif role=='Deputy':
        # Tuck the projecting helix towards the skull. The thin
        # lower lobe sits a little forward of the base of the ear.
        flank = soft(-104,-67,z)*soft(-5,-28,z)
        delta[:,0] += 4.52*side*spot(57,-76,22,21)*flank
        delta[:,0] -= 2.06*side*spot(62,-49,17,23)*flank
        delta[:,0] += 2.1*side*diagonal*neck
        helix = soft(61,78,u)*soft(-122,-91,z)*soft(-41,-68,z)
        delta[:,0] -= side*helix*(6.55*spot(79,-6,16,23)+9.2*spot(79,-51,22,20))
        delta[:,0] -= side*3.35*spot(78,-19,18,25)*soft(-53,-72,z)
        # A regular rotation and a little scale along the outer rim
        # preserve the thickness of the skin on both sides.
        delta[:,0] -= side*helix*soft(61,90,u)*(6.65+.76*spot(82,-16,23,19))
        delta[:,1] -= 2.45*helix*spot(84,-2,31,15)
        delta[:,0] -= side*1.1*spot(78,-5,9,7)*soft(-55,-84,z)*soft(-17,11,x)
        delta[:,1] += helix*(4.15*spot(76,-44,23,19)+2.1*spot(79,-15,21,19))
        delta[:,2] += 2.12*helix*spot(79,-28,20,34) - 3.61*helix*spot(76,-6,27,17)
        delta[:,2] -= 7.25*spot(14,-133,41,20)*soft(-67,-25,z)*soft(-157,-131,y)

    elif role=='Bearer':
        helix = soft(68,79,u)*soft(-115,-82,z)*soft(-43,-65,z)
        delta[:,0] += side*helix*(2.3*spot(81,-4,25,24)-4.5*spot(79,-46,17,19))
        delta[:,1] += 5.15*helix*spot(76,-24,25,34)
        delta[:,2] += helix*(4.17*spot(77,-25,19,21)-2.1*spot(76,-4,22,17))
        flank = soft(-116,-79,z)*soft(-33,-56,z)
        delta[:,0] -= 2.64*side*spot(66,-40,16,31)*flank
        delta[:,0] += 5.75*side*spot(51,-102,35,44)*soft(-137,-60,z)*soft(-26,-55,z)
        delta[:,1] -= 1.76*spot(43,-94,32,28)*soft(-85,-43,z)
        delta[:,2] -= 5.55*spot(12,-125,32,25)*soft(-55,-26,z)*soft(-154,-123,y)
        delta[:,0] += side*helix*(2.68*spot(79,-22,20,34)-3.5*spot(81,-2,18,11))
        delta[:,0] += side*helix*(3.52*spot(79,-43,18,16)+1.83*spot(81,-12,21,13))
        delta[:,1] += 2.23*helix*spot(81,-10,27,19)
        delta[:,2] += 2.72*helix*spot(79,-23,18,22)
        delta[:,2] += 4.8*helix*spot(80,-15,21,31)
        delta[:,1] += 1.17*helix*spot(78,-48,23,24)
        delta[:,2] -= 2.32*spot(17,-135,45,21)*soft(-76,-39,z)*soft(-156,-135,y)
        delta[:,2] += 5.12*spot(18,-121,34,17)*soft(-67,-36,z)*soft(-156,-132,y)
        delta[:,0] += 3.14*side*spot(35,-116,39,17)*soft(-67,-41,z)*soft(-156,-132,y)
    elif role=='Retiarius':
        # Shorter ears with a thick left rim. Taper along the neck
        # and pull the tissue behind the jaw up towards the skull.
        helix = soft(68,81,u)*soft(-131,-100,z)*soft(-42,-64,z)
        delta[:,0] -= side*helix*(2.36+3.65*spot(82,-11,25,17)+5.24*spot(81,-54,28,21))
        delta[:,1] += helix*(4.35*spot(79,-44,23,25)+.85*spot(79,-17,24,27))
        delta[:,2] += helix*(7.93*spot(80,-27,22,39)-2.12*spot(79,-5,25,22))
        flank=soft(-122,-66,z)*soft(-23,-58,z)
        delta[:,0] -= 6.41*side*spot(64,-58,27,34)*flank
        delta[:,0] -= 2.65*side*spot(62,-83,18,28)*soft(-139,-85,z)
        delta[:,0] -= 2.55*side*spot(64,39,34,36)*flank
        delta[:,0] -= 2.15*side*spot(55,-115,23,33)*neck
        delta[:,1] += 2.55*spot(42,-97,28,28)*soft(-126,-64,z)*soft(1,-29,z)
        delta[:,2] -= 6.24*spot(10,-127,42,19)*soft(-71,-34,z)*soft(-156,-128,y)
        delta[:,2] += 2.9*spot(0,-141,8,7)*soft(-63,-32,z)
        delta[:,0] += 3.13*side*spot(59,-75,20,20)*soft(-107,-51,z)
        delta[:,0] -= 2.52*side*spot(69,-25,19,21)*flank
        delta[:,0] -= side*helix*(2.13*spot(85,-6,22,17)-1.75*spot(79,-46,26,15))
        delta[:,1] += 7.8*helix*spot(79,-44,27,26)
        delta[:,2] += 2.77*helix*spot(80,-10,17,34)
        delta[:,0] += 3.72*side*spot(45,-108,28,21)*neck
        delta[:,2] -= 2.71*spot(20,-122,40,20)*soft(-64,-30,z)*soft(-154,-128,y)
        delta[:,0] -= 2.9*side*spot(61,-32,23,37)*soft(-83,-47,z)*soft(8,-26,z)
        delta[:,0] += 3.23*side*spot(57,-65,13,16)*soft(-91,-65,z)*soft(-12,-44,z)
        delta[:,0] += 3.96*side*helix*spot(80,-45,27,18)
        delta[:,1] += 2.93*helix*spot(79,-59,28,21)-2.87*helix*spot(80,-9,21,19)
        delta[:,2] += 3.78*helix*spot(78,-31,20,29)
        delta[:,0] -= side*4.86*spot(64,58,33,52)*soft(-151,-99,z)*soft(11,-34,z)
        delta[:,1] -= 4.24*spot(44,-88,16,12)*soft(-101,-63,z)*soft(-1,-30,z)
        # Keep a rounded ear in profile, with a tighter lobe on
        # the near side and no point at the top of the helix.
        delta[:,0] += side*helix*(4.36*spot(78,-52,19,16)-3.36*spot(83,-36,23,17))
        delta[:,0] += side*helix*spot(86,-13,17,17)*(1.3+.89*side)
        delta[:,1] += 4.77*helix*spot(82,-12,28,19)
        delta[:,1] -= 2.43*helix*spot(77,-46,17,17)
        delta[:,2] -= 7.72*spot(82,-21,23,23)*soft(-147,-104,z)*soft(-77,-100,z)
        delta[:,2] += 2.4*spot(78,-54,31,20)*soft(-116,-81,z)*soft(-52,-68,z)
        delta[:,0] += 1.63*side*spot(45,-107,19,31)*neck
        delta[:,2] -= 8.97*spot(4,-140,29,14)*soft(-64,-30,z)*soft(-162,-139,y)
        delta[:,2] += 1.47*spot(2,-132,8,10)*soft(-66,-36,z)
        delta[:,2] += 3.74*spot(77,-25,19,17)*soft(-120,-78,z)*soft(-54,-75,z)
        delta[:,1] -= 3.86*spot(80,-45,15,18)*soft(-124,-77,z)*soft(-48,-81,z)
        delta[:,0] -= 4.93*side*spot(51,-79,16,21)*soft(-112,-69,z)
        delta[:,0] += 1.71*side*spot(17,-109,24,18)*soft(-39,12,z)
        delta[:,2] -= 2.71*helix*spot(78,-48,18,22)
        delta[:,0] += 1.23*side*helix*spot(81,-37,15,16)
        delta[:,1] += 2.64*helix*spot(78,-53,18,14)
        delta[:,2] -= 3.04*spot(0,-140,17,13)*soft(-64,-30,z)*soft(-162,-139,y)
        dome=soft(47,114,y)
        delta[:,1] -= 15.58*dome
        delta[:,0] -= 3.2*side*soft(61,81,u)*soft(18,76,y)
        delta[:,2] += 2.87*spot(12,86,35,28)*soft(-41,-10,z)
    elif role=='Murmillo':
        flank=soft(-147,-84,z)*soft(-12,-47,z)
        helix = soft(70,80,u)*soft(-132,-89,z)*soft(-49,-73,z)
        delta[:,0] -= side*4.12*spot(65,-53,18,23)*flank
        delta[:,0] += side*4.89*spot(62,-82,20,16)*soft(-97,-58,z)*soft(5,-35,z)
        delta[:,0] -= side*4.99*spot(63,-105,22,19)*flank
        delta[:,0] -= side*3.86*spot(62,-113,23,19)*neck
        delta[:,1] += 3.3*spot(39,-114,39,17)*soft(-106,-61,z)*soft(-22,-47,z)
        delta[:,2] -= 13.88*spot(9,-129,37,22)*soft(-79,-24,z)*soft(-161,-136,y)
        delta[:,2] += 2.71*spot(12,-96,37,23)*soft(-42,-17,z)
        delta[:,1] += 5.56*helix*spot(81,-57,29,25)
        delta[:,2] += 4.8*helix*spot(81,-24,24,41)
        delta[:,0] -= 2.3*side*helix*spot(83,-43,21,19)
        delta[:,1] -= 21.76*soft(44,124,y)
        delta[:,1] += 3.37*helix*spot(80,-7,26,22)
        delta[:,1] -= 2.61*helix*spot(78,-48,19,17)
        delta[:,2] -= 2.73*helix*spot(82,-39,28,21)
        delta[:,0] += 3.97*side*helix*spot(79,-27,20,34)
        delta[:,2] -= 3.56*spot(12,-127,35,19)*soft(-72,-32,z)*soft(-160,-135,y)
        delta[:,0] -= 3.15*side*spot(57,-111,23,20)*soft(-114,-74,z)
        delta[:,2] += 3.7*spot(4,-109,24,17)*soft(-52,-5,z)
        delta[:,0] += 1.85*side*spot(54,-86,17,13)*soft(-77,-41,z)
        delta[:,0] -= 2.71*side*spot(63,19,18,24)*flank
        delta[:,0] += 1.98*side*spot(60,-91,15,12)*soft(-116,-75,z)*soft(-16,-49,z)
        delta[:,0] += 2.22*side*helix*spot(81,-23,18,26)
        delta[:,2] += 1.43*helix*spot(84,-26,19,35)
        delta[:,2] -= 2.3*spot(60,-47,21,16)*soft(-109,-68,z)*soft(-40,-67,z)
        delta[:,2] += 2.67*spot(13,-113,36,16)*soft(-61,-21,z)
        delta[:,2] -= 3.32*spot(13,-139,26,17)*soft(-63,-32,z)*soft(-163,-141,y)
        delta[:,2] -= 3.78*spot(7,66,50,21)*soft(-47,-7,z)
        delta[:,1] -= 2.73*soft(61,101,y)*soft(-108,-41,z)
        delta[:,1] += 1.77*helix*spot(81,-22,13,23)
        delta[:,2] += 4.68*spot(8,-129,35,18)*soft(-67,-35,z)*soft(-158,-130,y)
        delta[:,0] += 3.32*side*spot(57,-111,23,28)*soft(-129,-88,z)
        delta[:,1] -= 2.28*spot(14,-124,36,24)*soft(-63,-20,z)*soft(-159,-134,y)
        delta[:,0] += 2.03*side*helix*spot(81,-19,18,28)
        delta[:,1] -= 4.21*helix*spot(83,-41,18,31)
        delta[:,2] -= 1.76*helix*spot(80,-41,24,17)
        delta[:,1] -= 2.83*soft(44,91,y)*soft(-105,-36,z)
        delta[:,0] -= 3.54*side*soft(4,89,y)*soft(42,72,u)
        delta[:,2] -= 2.34*spot(11,54,49,32)*soft(-65,-14,z)
    elif role=='Thraex':
        # The left pinna folds forward, its outer rim thicker at the
        # top. The nape and jaw are wide without a double chin.
        flank=soft(-127,-76,z)*soft(-16,-54,z)
        delta[:,0]+=side*(.74*spot(59,-78,18,19)-2.34*spot(63,-53,18,21))*flank
        delta[:,0]+=1.31*side*spot(53,-91,20,16)*soft(-91,-50,z)
        delta[:,1]-=5.61*spot(51,-86,24,18)*soft(-117,-62,z)*soft(-10,-34,z)
        delta[:,0]-=2.22*side*spot(54,-108,24,17)*neck
        delta[:,2]-=12.78*spot(12,-130,37,21)*soft(-73,-29,z)*soft(-161,-136,y)
        delta[:,2]+=2.17*spot(4,-98,32,14)*soft(-47,8,z)
        delta[:,0]+=2.2*side*spot(64,27,19,33)*flank
        delta[:,1]-=16.78*soft(44,119,y)
        delta[:,2]+=1.97*spot(21,68,31,24)*soft(-59,-12,z)
        delta[:,0]-=2.9*side*spot(58,-65,22,18)*soft(-87,-42,z)*soft(12,-22,z)
        delta[:,2]+=1.29*spot(5,-126,34,18)*soft(-65,-25,z)*soft(-159,-139,y)
        delta[:,1]+=2.88*spot(32,70,26,19)*soft(-123,-57,z)
        helix=soft(61,74,u)*soft(-131,-102,z)*soft(-33,-68,z)
        delta[:,0]+=side*helix*(2.14*spot(77,-25,19,21)-1.12*spot(76,-45,15,12))
        delta[:,0]+=side*helix*5.96*spot(71,-53,14,15)
        delta[:,1]+=helix*(3.52*spot(78,-47,24,28)-1.94*spot(78,-9,24,16))
        delta[:,2]+=helix*(6.47*spot(80,-10,28,21)+1.82*spot(79,-27,22,23))
        delta[:,2]-=helix*5.77*spot(72,-52,20,16)
        delta[:,0]+=helix*(.76*spot(79,-12,17,23)+1.54*spot(79,-18,16,17))
        lobe=soft(57,67,u)*soft(-108,-93,z)*soft(-52,-68,z)
        delta[:,1]-=lobe*1.07*spot(68,-56,16,11)
        delta[:,1]+=5.28*spot(62,-55,9,10)*soft(-89,-79,z)*soft(-52,-68,z)
        delta[:,0]+=6.16*side*spot(60,-55,12,16)*soft(-121,-93,z)*soft(-32,-76,z)
        delta[:,0]-=4.95*side*spot(67,-57,8,7)*soft(-92,-77,z)*soft(-51,-67,z)
        delta[:,1]-=3.12*spot(75,-41,18,14)*soft(-121,-95,z)*soft(-55,-78,z)
        delta[:,2]+=lobe*1.17*spot(68,-54,13,15)
        delta[:,0]+=side*lobe*2.85*spot(73,-52,17,15)
        delta[:,1]-=helix*.8*spot(79,-35,16,12)
        delta[:,2]+=helix*1.21*spot(77,-41,18,16)
        delta[:,0]-=side*helix*1.72*spot(82,-33,17,15)
        delta[:,1]-=2.21*spot(36,-90,26,19)*soft(-88,-56,z)*soft(10,-21,z)
        delta[:,1]+=2.72*spot(30,71,26,18)*soft(-88,-39,z)
        delta[:,2]+=2.6*spot(30,70,26,19)*soft(-61,-21,z)
    elif role=='Hoplomachus':
        # Lift the back of the jaw clear of the sternocleidomastoid.
        flank=soft(-127,-76,z)*soft(-17,-54,z)
        pinna=soft(62,74,u)*soft(-131,-102,z)*soft(-33,-68,z)
        delta[:,0]+=side*(1.82*spot(58,-83,23,19)-2.35*spot(61,-57,16,21))*flank
        delta[:,0]-=side*1.83*spot(54,-99,18,15)*neck
        delta[:,1]-=1.89*spot(52,-82,20,15)*flank
        delta[:,1]-=10.61*soft(44,118,y)
        delta[:,0]+=side*pinna*(2.45*spot(76,-19,18,23)+1.9*spot(74,-44,16,18))
        delta[:,1]+=pinna*(2.39*spot(76,-42,15,18)-1.75*spot(79,-2,18,17))
        delta[:,2]+=pinna*(6.78*spot(79,-19,19,23)+1.25*spot(73,-46,17,23))
        delta[:,2]-=10.13*spot(6,-132,38,26)*soft(-74,-28,z)*soft(-160,-136,y)
        delta[:,2]+=2.14*spot(2,-100,24,15)*soft(-48,-8,z)
        delta[:,0]+=1.32*side*spot(61,14,19,28)*flank
        delta[:,0]+=2.53*side*spot(52,-80,23,23)*flank
        delta[:,1]-=4.37*spot(46,-90,26,22)*flank
        delta[:,2]-=4.58*spot(8,-125,29,25)*soft(-66,-28,z)*soft(-159,-134,y)
        delta[:,1]-=3.81*soft(44,119,y)
    elif role=='Murmillo2':
        # Substantial jaw, with the curve under the lobe softened
        # above a short, thick neck.
        flank=soft(-127,-76,z)*soft(-16,-54,z)
        helix=soft(68,82,u)*soft(-134,-100,z)*soft(-41,-69,z)
        delta[:,0]+=2.98*side*spot(59,-75,18,26)*flank
        delta[:,0]+=1.92*side*spot(54,-91,24,19)*soft(-91,-50,z)
        delta[:,1]-=5.97*spot(53,-80,24,20)*soft(-112,-59,z)*soft(-11,-31,z)
        delta[:,0]-=2.22*side*spot(63,-51,18,20)*flank
        delta[:,0]+=2.08*side*spot(57,-111,27,24)*neck
        delta[:,2]-=6.38*spot(11,-131,34,21)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,2]+=2.61*spot(3,-103,25,15)*soft(-49,-7,z)
        delta[:,0]-=3.14*side*spot(68,16,21,24)*flank
        delta[:,0]+=side*helix*(2.57*spot(78,-22,19,23)+1.92*spot(80,-45,15,12))
        delta[:,1]+=helix*(2.56*spot(75,-44,17,22)-1.45*spot(81,-7,14,18))
        delta[:,2]+=helix*(3.28*spot(82,-11,27,21)+1.72*spot(77,-25,19,22))
        delta[:,1]-=14.75*soft(43,119,y)
        delta[:,2]-=2.56*spot(13,69,55,26)*soft(-58,-12,z)
        delta[:,2]-=3.91*spot(12,-127,34,19)*soft(-72,-29,z)*soft(-158,-130,y)
        delta[:,1]-=3.12*spot(50,-77,23,18)*flank
        delta[:,0]-=1.94*side*spot(61,-61,18,22)*flank
        delta[:,1]-=5.28*soft(48,119,y)
        delta[:,0]-=1.44*side*spot(58,-89,24,18)*flank
        delta[:,2]-=2.86*spot(9,-116,27,17)*soft(-66,-22,z)
        delta[:,2]+=2.77*spot(14,-135,27,14)*soft(-61,-21,z)*soft(-159,-131,y)
        delta[:,0]+=2.82*side*spot(54,-119,24,19)*neck
    elif role=='Secutor':
        # Make room for the narrow bronze shell. Bring the ears closer
        # to the temples in a continuous arc over the back of the jaw.
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(64,97,u)*soft(-146,-104,z)*soft(-35,-67,z)
        delta[:,0]-=side*fold*(9.42*spot(91,-14,31,42)+3.87*spot(89,-43,23,21))
        delta[:,0]-=side*flank*(6.71*spot(82,-11,24,67)+3.18*spot(71,-52,21,26))
        delta[:,1]-=fold*(3.46*spot(97,-9,16,21)-.86*spot(83,-47,21,23))
        delta[:,2]+=fold*(5.93*spot(97,-9,29,25)+4.81*spot(87,-33,17,19))
        delta[:,0]+=2.87*side*spot(57,-86,17,19)*soft(-89,-49,z)
        delta[:,0]-=2.61*side*spot(61,-58,17,26)*soft(-124,-77,z)*soft(-11,-51,z)
        delta[:,1]-=5.87*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=10.63*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,0]+=3.14*side*spot(52,-120,27,27)*neck
        delta[:,1]-=13.98*soft(44,119,y)
        delta[:,0]-=4.55*side*soft(9,65,y)*soft(43,72,u)
        delta[:,2]+=5.81*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]+=2.91*side*spot(72,-43,18,24)*flank
        delta[:,0]-=3.12*side*spot(60,-81,20,19)*flank
        delta[:,0]+=3.27*side*spot(56,-112,25,23)*neck
        delta[:,2]-=2.61*spot(13,-112,32,14)*soft(-56,-11,z)
        delta[:,1]-=3.47*spot(43,-90,26,23)*soft(-81,-44,z)
        delta[:,0]-=1.91*side*spot(66,19,21,29)*flank
        delta[:,0]-=2.92*side*spot(62,-55,19,24)*flank
        delta[:,0]-=2.81*side*spot(59,-79,19,21)*flank
        delta[:,2]+=2.14*spot(12,-127,36,19)*neck
        delta[:,0]+=6.84*side*spot(58,-84,22,18)*flank
        delta[:,0]+=4.23*side*spot(63,-66,18,19)*flank
        delta[:,2]-=3.82*spot(60,-55,19,21)*flank
        delta[:,0]+=1.92*side*spot(62,-55,17,17)*flank
        delta[:,1]-=2.72*spot(73,-49,19,22)*flank
        delta[:,0]+=3.14*side*spot(67,-51,14,15)*flank
        delta[:,0]+=2.63*side*spot(79,-27,21,17)*fold
        delta[:,0]-=2.74*side*spot(60,-55,19,21)*flank
        delta[:,0]-=2.66*side*spot(63,-77,14,21)*flank
        delta[:,1]-=2.79*spot(86,-40,21,18)*fold
        delta[:,2]+=2.13*spot(79,-47,22,18)*flank
    elif role=='Provocator':
        # Left upper ear dented from a previous injury. The folded
        # edge turns in over the concha close to the temple.
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(64,97,u)*soft(-146,-104,z)*soft(-35,-67,z)
        delta[:,0]-=side*fold*(7.95*spot(91,-14,31,42)+3.79*spot(89,-43,23,21))
        delta[:,0]-=side*flank*(7.82*spot(82,-11,24,67)+4.31*spot(71,-52,21,26))
        delta[:,0]-=3.92*fold*spot(97,-9,16,14)*(1+side)
        delta[:,1]-=fold*(3.46*spot(97,-9,16,21)-.86*spot(83,-47,21,23))
        delta[:,2]+=fold*(5.93*spot(97,-9,29,25)+4.81*spot(87,-33,17,19))
        delta[:,2]+=2.73*fold*spot(93,-14,15,12)*(1+side)
        delta[:,0]+=2.87*side*spot(57,-86,17,19)*soft(-89,-49,z)
        delta[:,1]-=5.81*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=10.63*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,1]-=12.74*soft(44,119,y)
        delta[:,0]-=5.74*side*soft(9,65,y)*soft(43,72,u)
        delta[:,2]+=5.92*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]+=2.84*side*spot(58,-84,22,18)*flank
        delta[:,0]+=2.32*side*spot(63,-66,18,19)*flank
        delta[:,0]-=2.14*side*spot(60,-55,19,21)*flank
        delta[:,1]-=2.61*spot(73,-49,19,22)*flank
        delta[:,0]+=2.16*side*spot(67,-51,14,15)*flank
        delta[:,0]-=3.33*side*spot(66,-58,17,45)*soft(-66,-35,z)
        delta[:,0]-=2.11*side*spot(43,-81,24,17)*soft(-57,-29,z)
        delta[:,2]+=2.44*spot(27,-71,24,21)*soft(-12,10,z)
        delta[:,1]-=2.18*spot(13,-97,31,20)*soft(-5,17,z)
        delta[:,2]+=2.94*spot(13,-97,30,17)*soft(-5,17,z)
        delta[:,0]+=2.87*side*spot(83,-34,29,25)*fold
    elif role=='Provocator2':
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(64,97,u)*soft(-146,-104,z)*soft(-35,-67,z)
        delta[:,0]-=side*fold*(7.95*spot(91,-14,31,42)+3.79*spot(89,-43,23,21))
        delta[:,0]-=side*flank*(6.13*spot(82,-11,24,67)+4.31*spot(71,-52,21,26))
        delta[:,1]-=fold*(5.83*spot(97,-9,16,21)-.86*spot(83,-47,21,23))
        delta[:,2]+=fold*(3.28*spot(97,-9,29,25)+4.81*spot(87,-33,17,19))
        delta[:,0]+=2.87*side*spot(57,-86,17,19)*soft(-89,-49,z)
        delta[:,1]-=6.75*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=10.63*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,1]-=8.84*soft(44,119,y)
        delta[:,0]-=4.74*side*soft(9,65,y)*soft(43,72,u)
        delta[:,2]+=7.34*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]+=2.84*side*spot(58,-84,22,18)*flank
        delta[:,0]-=3.14*side*spot(60,-55,19,21)*flank
        delta[:,1]-=2.61*spot(73,-49,19,22)*flank
        delta[:,0]+=2.16*side*spot(67,-51,14,15)*flank
        delta[:,0]-=3.33*side*spot(66,-58,17,45)*soft(-66,-35,z)
        delta[:,0]-=2.11*side*spot(43,-81,24,17)*soft(-57,-29,z)
    elif role=='Horn':
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(59,81,u)*soft(-130,-104,z)*soft(-38,-61,z)
        delta[:,0]-=side*fold*(5.14*spot(81,-11,32,42)+3.69*spot(79,-46,19,21))
        delta[:,0]-=side*flank*(4.94*spot(68,-19,23,57)+2.76*spot(61,-54,22,24))
        delta[:,1]-=fold*(3.46*spot(80,-9,16,21)-.86*spot(81,-47,21,23))
        delta[:,2]+=fold*(3.83*spot(77,-9,29,25)+4.81*spot(77,-33,17,19))
        delta[:,0]+=2.87*side*spot(54,-86,17,19)*soft(-89,-49,z)
        delta[:,1]-=4.81*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=7.63*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,1]-=3.74*soft(44,119,y)
        delta[:,2]+=3.22*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]-=5.24*side*spot(57,-65,22,28)*flank
        delta[:,0]+=1.62*side*spot(62,-5,19,38)*flank
        delta[:,0]-=2.45*side*spot(64,-81,21,25)*soft(-73,-39,z)
        delta[:,2]+=2.72*spot(25,-96,25,27)*soft(-31,11,z)
        delta[:,0]+=6.47*side*spot(79,-27,18,38)*fold
        delta[:,2]+=4.61*spot(77,-25,19,32)*fold
        delta[:,0]+=2.39*side*spot(73,-19,20,69)*flank
    elif role=='Horn2':
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(59,79,u)*soft(-130,-104,z)*soft(-38,-61,z)
        delta[:,0]-=side*fold*(5.14*spot(81,-11,32,42)+3.69*spot(79,-46,19,21))
        delta[:,0]-=side*flank*(3.25*spot(68,-19,23,57)-1.24*spot(61,-54,22,24))
        delta[:,1]-=fold*(3.46*spot(80,-9,16,21)-.86*spot(81,-47,21,23))
        delta[:,2]+=fold*(3.83*spot(77,-9,29,25)+4.81*spot(77,-33,17,19))
        delta[:,0]+=2.87*side*spot(54,-86,17,19)*soft(-89,-49,z)
        delta[:,1]-=4.81*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=6.17*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,1]-=4.93*soft(44,119,y)
        delta[:,2]+=1.83*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]-=1.22*side*spot(57,-65,22,28)*flank
        delta[:,0]+=3.16*side*spot(62,-5,19,38)*flank
        delta[:,0]+=4.12*side*spot(58,-81,21,25)*soft(-73,-39,z)
        delta[:,2]+=2.72*spot(25,-96,25,27)*soft(-31,11,z)
    elif role=='Trumpeter':
        flank=soft(-148,-91,z)*soft(-29,-66,z)
        fold=soft(59,81,u)*soft(-130,-104,z)*soft(-38,-61,z)
        delta[:,0]-=side*fold*(2.86*spot(81,-11,32,42)+3.21*spot(79,-46,19,21))
        delta[:,0]-=side*flank*(4.96*spot(68,-19,23,57)+2.46*spot(61,-54,22,24))
        delta[:,1]-=fold*(2.56*spot(80,-9,16,21)-1.16*spot(81,-47,21,23))
        delta[:,2]+=fold*(8.83*spot(77,-9,29,25)+7.26*spot(77,-33,17,19))
        delta[:,0]+=2.87*side*spot(54,-86,17,19)*soft(-89,-49,z)
        delta[:,1]-=4.18*spot(52,-80,23,18)*soft(-107,-52,z)*soft(-9,-32,z)
        delta[:,2]-=6.86*spot(11,-126,39,19)*soft(-72,-29,z)*soft(-159,-134,y)
        delta[:,1]+=2.71*soft(44,119,y)
        delta[:,2]+=3.22*spot(13,66,55,26)*soft(-46,-12,z)
        delta[:,0]-=4.54*side*spot(57,-65,22,28)*flank
        delta[:,0]+=1.62*side*spot(62,-5,19,38)*flank
        delta[:,0]-=2.45*side*spot(64,-81,21,25)*soft(-73,-39,z)
        delta[:,2]+=2.72*spot(25,-96,25,27)*soft(-31,11,z)
        delta[:,0]+=3.48*side*spot(79,-27,18,38)*fold
        delta[:,0]-=1.41*side*spot(70,49,34,51)*flank
        delta[:,0]+=2.57*side*spot(67,-69,25,36)*flank
        delta[:,0]+=2.79*side*spot(78,-16,23,35)*fold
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
    weight = np.maximum(weight,.78*soft(-158,-130,y)*soft(-95,-116,y)*soft(-62,-28,z))
    if scalp or role in ('Veteran','Deputy','Bearer','Retiarius'):
        weight = np.maximum(weight,.45*spot(45,-77,33,38)*soft(-134,-84,z)*soft(18,4,z))
        weight = np.maximum(weight,.48*spot(26,16,28,12)*soft(-34,3,z)*lids)
        weight = np.maximum(weight,.92*soft(45,76,y))
        weight = np.maximum(weight,.37*spot(0,-130,35,27)*soft(-65,-22,z))
    if role=='Hoplomachus':
        weight = np.maximum(weight,.86*spot(46,8,13,11)*soft(-32,-2,z)*lids)
        weight = np.maximum(weight,.62*spot(27,18,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.56*spot(34,-17,24,9)*soft(-18,8,z)*lids)
        weight = np.maximum(weight,.46*spot(5,-36,11,15)*soft(18,30,z))
        weight = np.maximum(weight,.64*spot(74,-44,17,26)*soft(-131,-99,z)*soft(-43,-69,z))
        weight = np.maximum(weight,.36*spot(17,-66,22,13)*soft(6,23,z))
        weight = np.maximum(weight,.48*spot(48,-94,32,28)*soft(-85,-41,z))
    if role=='Murmillo2':
        weight = np.maximum(weight,.88*spot(24,16,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.74*spot(44,8,12,11)*soft(-22,-3,z)*lids)
        weight = np.maximum(weight,.43*spot(36,-14,22,7)*soft(-15,1,z)*lids)
        weight = np.maximum(weight,.55*spot(11,-64,21,13)*soft(18,33,z))
        weight = np.maximum(weight,.64*spot(75,-33,17,28)*soft(-134,-81,z)*soft(-47,-79,z))
        weight = np.maximum(weight,.81*spot(3,-36,16,15)*soft(13,29,z))
    if role=='Secutor':
        weight = np.maximum(weight,.83*spot(15,-37,12,11)*soft(6,23,z))
        weight = np.maximum(weight,.95*spot(43,8,12,11)*soft(-26,-3,z)*lids)
        weight = np.maximum(weight,.79*spot(67,-78,21,21)*soft(-119,-86,z)*soft(-22,-48,z))
        weight = np.maximum(weight,.76*spot(44,8,14,9)*soft(-32,-2,z)*lids)
        weight = np.maximum(weight,.71*spot(24,16,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.68*spot(34,-15,22,10)*soft(-22,5,z)*lids)
        weight = np.maximum(weight,.58*spot(5,-33,12,15)*soft(18,30,z))
        weight = np.maximum(weight,.65*spot(81,-39,23,19)*soft(-138,-94,z)*soft(-43,-69,z))
        weight = np.maximum(weight,.39*spot(21,-66,21,11)*soft(2,17,z))
        weight = np.maximum(weight,.74*spot(51,-94,32,28)*soft(-85,-43,z))
    if role=='Provocator':
        weight = np.maximum(weight,.86*spot(44,8,14,9)*soft(-32,-2,z)*lids)
        weight = np.maximum(weight,.74*spot(24,16,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.56*spot(34,-15,22,10)*soft(-22,5,z)*lids)
        weight = np.maximum(weight,.73*spot(5,-33,12,15)*soft(18,30,z))
        weight = np.maximum(weight,.68*spot(81,-39,23,19)*soft(-138,-94,z)*soft(-43,-69,z))
        weight = np.maximum(weight,.52*spot(21,-66,21,11)*soft(2,17,z))
        weight = np.maximum(weight,.73*spot(51,-94,32,28)*soft(-85,-43,z))
    if role=='Provocator2':
        weight = np.maximum(weight,.76*spot(46,8,14,9)*soft(-32,-2,z)*lids)
        weight = np.maximum(weight,.83*spot(24,16,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.54*spot(34,-15,22,10)*soft(-22,5,z)*lids)
        weight = np.maximum(weight,.55*spot(5,-33,12,15)*soft(18,30,z))
        weight = np.maximum(weight,.75*spot(86,-39,23,19)*soft(-138,-94,z)*soft(-43,-69,z))
        weight = np.maximum(weight,.61*spot(21,-66,21,11)*soft(2,17,z))
        weight = np.maximum(weight,.76*spot(51,-94,32,28)*soft(-85,-43,z))
    if role=='Horn':
        weight = np.maximum(weight,.89*spot(39,13,16,13)*soft(-26,-6,z)*lids)
        weight = np.maximum(weight,.67*spot(26,-15,23,9)*soft(-16,2,z)*lids)
        weight = np.maximum(weight,.71*spot(5,-30,13,13)*soft(18,30,z))
        weight = np.maximum(weight,.66*spot(18,-62,21,13)*soft(1,21,z))
        weight = np.maximum(weight,.55*spot(46,-90,26,23)*soft(-77,-41,z))
        weight = np.maximum(weight,.68*spot(81,-27,23,23)*soft(-138,-94,z)*soft(-43,-69,z))
    if role=='Horn2':
        weight = np.maximum(weight,.9*spot(39,13,16,13)*soft(-26,-6,z)*lids)
        weight = np.maximum(weight,.71*spot(26,-15,23,9)*soft(-16,2,z)*lids)
        weight = np.maximum(weight,.64*spot(5,-30,13,13)*soft(18,30,z))
        weight = np.maximum(weight,.48*spot(18,-62,21,13)*soft(1,21,z))
        weight = np.maximum(weight,.62*spot(46,-90,26,23)*soft(-77,-41,z))
        weight = np.maximum(weight,.68*spot(81,-27,23,23)*soft(-138,-94,z)*soft(-43,-69,z))
    if role=='Trumpeter':
        weight = np.maximum(weight,.89*spot(39,13,16,13)*soft(-26,-6,z)*lids)
        weight = np.maximum(weight,.54*spot(26,-15,23,9)*soft(-16,2,z)*lids)
        weight = np.maximum(weight,.61*spot(5,-30,13,13)*soft(18,30,z))
        weight = np.maximum(weight,.59*spot(18,-62,21,13)*soft(1,21,z))
        weight = np.maximum(weight,.64*spot(46,-90,26,23)*soft(-77,-41,z))
        weight = np.maximum(weight,.64*spot(81,-27,23,23)*soft(-138,-94,z)*soft(-43,-69,z))
    if role=='Thraex':
        weight = np.maximum(weight,.94*spot(45,9,13,11)*soft(-32,-2,z)*lids)
        weight = np.maximum(weight,.59*spot(24,16,24,16)*soft(-25,-2,z)*lids)
        weight = np.maximum(weight,.47*spot(35,-18,23,10)*soft(-18,8,z)*lids)
        weight = np.maximum(weight,.66*spot(5,-36,12,15)*soft(18,30,z))
        weight = np.maximum(weight,spot(68,-55,12,16)*soft(-102,-89,z)*soft(-45,-65,z))
        weight = np.maximum(weight,.69*spot(75,-39,18,24)*soft(-124,-88,z)*soft(-50,-76,z))
        weight = np.maximum(weight,.39*spot(17,-67,25,11)*soft(6,23,z))
        weight = np.maximum(weight,.62*spot(48,-94,32,28)*soft(-85,-41,z))
    if role=='Murmillo':
        weight = np.maximum(weight,.79*spot(7,-34,11,9)*soft(21,34,z))
        weight = np.maximum(weight,.54*spot(11,-69,17,8)*soft(18,33,z))
        weight = np.maximum(weight,.89*spot(21,13,22,15)*soft(-21,2,z)*lids)
        weight = np.maximum(weight,.96*spot(35,-14,22,7)*soft(-15,1,z)*lids)
        weight = np.maximum(weight,.38*spot(19,-63,19,21)*soft(6,23,z))
        weight = np.maximum(weight,.48*spot(73,-10,17,27)*soft(-113,-82,z)*soft(-55,-81,z))
    if role=='Retiarius':
        weight = np.maximum(weight,.91*spot(33,-14,20,7)*soft(-16,1,z)*lids)
        weight = np.maximum(weight,.59*spot(14,-28,9,16)*soft(6,23,z))
        weight = np.maximum(weight,.53*spot(25,11,28,14)*soft(-22,8,z)*lids)
        weight = np.maximum(weight,.54*spot(3,-110,28,16)*soft(-19,22,z))
        weight = np.maximum(weight,.32*spot(9,-61,27,17)*soft(12,27,z))
        weight = np.maximum(weight,.48*spot(84,-38,13,28)*soft(-115,-82,z)*soft(-41,-65,z))
    if role in ('Deputy','Retiarius'):
        age = spot(29,-46,16,23)+spot(23,-17,20,13)+spot(43,-96,17,22)
        weight = np.maximum(weight,.45*age*soft(-46,3,z)*lids)
        weight = np.maximum(weight,.26*spot(0,21,24,17)*soft(-16,4,z)*lids)
    for _ in range(7):
        unique = np.empty_like(reps)
        unique[shared.ravel()] = moved
        near = np.zeros_like(reps)
        np.add.at(near, i, unique[j])
        near[val] /= counts[:,None]
        moved += .38*weight[:,None]*(near[shared.ravel()]-moved)
    # Protect the eyelid thickness even where secondary jaw strokes
    # taper off. The nearest vertices move with the eye as a unit.
    rim = np.sqrt((u-eye)**2+y*y+z*z)
    keep = soft(16,12.25,rim)
    if role=='Veteran':
        keep = np.maximum(keep,.47*soft(18,9,rim)*soft(23,9,y))
    delta = (moved-mm)*(1-keep[:,None])
    delta[:,0] += socket
    return delta


def hair_roots():
    # The same base can wear several hairlines. Sample the scalp in
    # the blue channel of its own skin mask, in the unflipped game UVs.
    image = bpy.data.images.load(str(assets/f'skin_{scalp}_m.webp'))
    image.colorspace_settings.name = 'Non-Color'
    w, h0 = image.size
    pixels = np.empty(w*h0*4,'f')
    image.pixels.foreach_get(pixels)
    blue = pixels.reshape(h0,w,4)[::-1,:,2]
    # Separable Gaussian at the edge hides compression blocks.
    x = np.arange(-6,7)
    kernel = np.exp(-x*x/8)
    kernel /= kernel.sum()
    for axis in (0,1):
        blue = sum(k*np.roll(blue,d,axis) for k,d in zip(kernel,x))
    uv = decode('uv')/65535
    i,j = np.minimum((uv*[w,h0]).astype(int),[w-1,h0-1]).T
    head = (decode('bone') == h['bones'].index('head'))
    weight = (decode('share')*head).sum(axis=1)>140
    roots = np.rint(255*np.clip((blue[j,i]-.8)*5,0,1)*weight)
    if label=='pro2':
        u,v=(uv*4096-[1028,2352]).T
        edge=1472-195*soft(357,625,abs(u))
        roots=np.rint(roots*(1-soft(652,528,abs(u))*soft(971,1219,v)*soft(edge+42,edge-12,v)))
    if label=='pro':
        # The older man has lost most of the hair near the temples.
        u,v=(uv*4096-[1028,2352]).T
        retreat=1517+69*np.exp(-((abs(u)-349)/164)**2)
        roots=np.rint(roots*(1-soft(540,334,abs(u))*soft(1398,1485,v)*soft(retreat+56,retreat-15,v)))
    print(f'{label}: {np.count_nonzero(roots)} hair roots')
    return roots.astype('uint8')


def save_sculpt(body, delta, socket):
    # All additional heads share one small deflated archive in the normal
    # body array format. Store only non-zero moves, in body quantisation.
    path = assets/'portraits.bin.z'
    arrays = {}
    if path.exists():
        data = zlib.decompress(path.read_bytes())
        start = 4+struct.unpack_from('<I',data)[0]
        for name, spec in json.loads(data[4:start])['arrays'].items():
            size = spec['n']*spec['c']*np.dtype(spec['t']).itemsize
            at = start+spec['at']
            arrays[name] = (spec, data[at:at+size])
    moved = np.flatnonzero(delta.any(axis=1))
    for suffix, values, dtype in [('id',moved[:,None],'uint16'),('xyz',delta[moved],'int16')]:
        values = np.diff(values, axis=0, prepend=0).astype(dtype)
        arrays[body+'_'+suffix] = (dict(n=len(values),c=values.shape[1],t=dtype,d=1), values.T.tobytes())
    # Export an independent pivot offset with each head, in the same
    # scale as its vertices. Older sculpts are centred on the base pivots.
    q = np.array([socket],dtype=np.int16)
    arrays[body+'_socket'] = (dict(n=1,c=1,t='int16',d=0), q.tobytes())
    if scalp:
        roots = hair_roots()
        arrays[body+'_hair'] = (dict(n=len(roots),c=1,t='uint8',d=0), roots.tobytes())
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
    socket = round(bpy.context.scene.get('socket_mm',0)*.001/scale)
    if role=='Raker':
        # Keep the existing stand-alone variant compatible with the
        # original attendant blend file, which predates the shared archive.
        encode('pos',decode('pos')+delta)
        encode('mouth_pos',decode('mouth_pos')+delta[decode('mouth_like').ravel()])
        for side, sign in [('l',1),('r',-1)]:
            h['eye'][side][0] += sign*socket*scale
            h['joint'][h['bones'].index('eye_'+side)][0] = h['eye'][side][0]
        meta = json.dumps(h,separators=(',',':')).encode()
        raw = struct.pack('<I',len(meta))+meta+buf[offset:]
        (assets/'body_att3.bin.z').write_bytes(zlib.compress(raw,9))
    else:
        save_sculpt(label,delta,socket)


if creating:
    create()
export()
