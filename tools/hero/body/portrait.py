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
cast = {'Raker': 'att', 'Porter': 'att2', 'Veteran': 'ref', 'Deputy':'ref2', 'Bearer':'att'}
# Translate the entire eye socket and its guide together, in millimetres.
# Eye bones drive separate eyeballs with no influence on the skin.
spacing = {'Raker': 3.2, 'Porter': .92, 'Veteran': 3.65, 'Deputy':3.14, 'Bearer':4.85}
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
    bpy.context.scene['socket_mm'] = spacing.get(role,0.)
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
        v[:,0] += (.001 if side=='l' else -.001)*spacing.get(role,0.)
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
    delta = np.column_stack([dx,dy,dz])*(face*lids)[:,None]

    # Hold the rims perfectly rigid, fading out well beyond the
    # last eyelid loop so lash anchors and blinks remain aligned.
    socket = np.sign(x)*spacing.get(role,0.)*soft(5,13,u)*soft(-13,2,z)*soft(
        34,16,np.hypot(u-eye,y*1.36))

    # Neck muscles run obliquely from below the ear to the clavicle.
    # Ease back into the existing rig well before the open boundary.
    lean = {'Raker':1, 'Porter':.71, 'Veteran':.86, 'Deputy':.70, 'Bearer':.45}[role]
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
    if role in ('Veteran','Deputy','Bearer'):
        weight = np.maximum(weight,.45*spot(45,-77,33,38)*soft(-134,-84,z)*soft(18,4,z))
        weight = np.maximum(weight,.48*spot(26,16,28,12)*soft(-34,3,z)*lids)
        weight = np.maximum(weight,.92*soft(45,76,y))
        weight = np.maximum(weight,.37*spot(0,-130,35,27)*soft(-65,-22,z))
    if role=='Deputy':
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


def save_sculpt(body, delta, socket):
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
    # Export an independent pivot offset with each head, in the same
    # scale as its vertices. Older sculpts are centred on the base pivots.
    q = np.array([socket],dtype=np.int16)
    arrays[body+'_socket'] = (dict(n=1,c=1,t='int16',d=0), q.tobytes())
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
        save_sculpt(cast[role],delta,socket)


if creating:
    create()
export()
