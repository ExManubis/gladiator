"""Quick look with Blender's Cycles. items: [(verts, tris, rgb, smooth)]"""
import bpy, numpy as np, math
def render(items, path, eye=(0, 1.3, 3), look=(0, .9, 0), fov=30, size=(480, 720), samples=12, sun=(40, 0, 35)):
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = size; S.view_settings.view_transform = 'AgX'
    y = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    for k, it in enumerate(items):
        v, f, c = it[:3]; m = bpy.data.meshes.new(str(k)); m.from_pydata(y(np.asarray(v)).tolist(), [], np.asarray(f).tolist()); m.shade_smooth(); o = bpy.data.objects.new(str(k), m); S.collection.objects.link(o)
        t = bpy.data.materials.new(str(k)); t.use_nodes = True; b = t.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .8; m.materials.append(t)
        if hasattr(c, 'shape') and c.ndim == 2:
            a = m.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).ravel()); n = t.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'c'; t.node_tree.links.new(n.outputs[0], b.inputs[0])
        elif isinstance(c, bpy.types.Material): m.materials.clear(); m.materials.append(c)
        else: b.inputs[0].default_value = (*c, 1)
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .7, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = .01; l.color = (1, .94, .83); lo = bpy.data.objects.new('s', l); lo.rotation_euler = [math.radians(a) for a in sun]; S.collection.objects.link(lo)
    g = bpy.data.meshes.new('g'); g.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); S.collection.objects.link(bpy.data.objects.new('g', g))
    c = bpy.data.cameras.new('c'); c.angle = math.radians(fov); c.sensor_fit = 'VERTICAL'; co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co
    from mathutils import Vector
    e, a = Vector((eye[0], -eye[2], eye[1])), Vector((look[0], -look[2], look[1])); co.location = e; co.rotation_euler = (a - e).to_track_quat('-Z', 'Y').to_euler()
    S.render.filepath = path; bpy.ops.render.render(write_still=True)
