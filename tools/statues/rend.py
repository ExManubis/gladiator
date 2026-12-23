import bpy,math,sys
from mathutils import Vector
def setup(res=(500,700),samples=24,sun=(50,0,-40)):
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=samples;s.cycles.use_denoising=True;s.cycles.device='CPU'
    s.render.threads_mode='FIXED';s.render.threads=3
    s.render.resolution_x,s.render.resolution_y=res;s.render.resolution_percentage=100
    s.view_settings.view_transform='AgX'
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.6,.75,1,1);b.inputs[1].default_value=.55
    l=bpy.data.lights.new('sun','SUN');l.energy=3.2;l.angle=.01;o=bpy.data.objects.new('sun',l);bpy.context.collection.objects.link(o);o.rotation_euler=[math.radians(a) for a in sun]
def stone():
    m=bpy.data.materials.new('stone');m.use_nodes=True;n=m.node_tree.nodes['Principled BSDF'];n.inputs['Base Color'].default_value=(.72,.68,.6,1);n.inputs['Roughness'].default_value=.55;return m
def shoot(path,target,dist,az=0,el=0,lens=70):
    # az 0 looks at the front, which faces -Y in Blender
    s=bpy.context.scene;c=s.camera
    if not c:
        c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));bpy.context.collection.objects.link(c);s.camera=c
    c.data.lens=lens;a=math.radians(az);e=math.radians(el);t=Vector(target)
    p=t+Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*dist
    c.location=p;c.rotation_euler=(t-p).to_track_quat('-Z','Y').to_euler();s.render.filepath=path;bpy.ops.render.render(write_still=True)
