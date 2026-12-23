# look.py out.png obj tex  ex,ey,ez  tx,ty,tz  fov
import bpy,sys,math
from mathutils import Vector
a=sys.argv[1:]; out,obj,tex=a[:3]; e=Vector(map(float,a[3].split(','))); t=Vector(map(float,a[4].split(','))); fov=float(a[5])
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
bpy.ops.wm.obj_import(filepath=obj,forward_axis='Y',up_axis='Z'); o=bpy.context.selected_objects[0]
mn=[min(v[i] for v in o.bound_box) for i in range(3)];mx=[max(v[i] for v in o.bound_box) for i in range(3)];print('box',mn,mx,o.rotation_euler,o.scale)
m=bpy.data.materials.new('m');m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];i=n.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(tex);n.links.new(i.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.55;o.data.materials.clear();o.data.materials.append(m)
for p in o.data.polygons:p.use_smooth=True
w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.75,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=3.5;l.data.angle=.01;l.rotation_euler=(.8,.1,2.6);s.collection.objects.link(l)
c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(c);s.camera=c;c.location=e;c.rotation_euler=(t-e).to_track_quat('-Z','Y').to_euler();c.data.angle=math.radians(fov)
s.render.engine='CYCLES';s.cycles.samples=24;s.cycles.use_denoising=True;s.render.threads_mode='FIXED';s.render.threads=4;s.render.resolution_x=900;s.render.resolution_y=1100;s.render.filepath=out;s.view_settings.view_transform='AgX';bpy.ops.render.render(write_still=True)
