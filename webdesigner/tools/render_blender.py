# Renders a room exported by tools/render.mjs with Cycles (CPU) and the built-in denoiser.
import bpy, sys, json, math, os, time
from mathutils import Vector, Matrix
glb, meta_file, out, W, H, SAMPLES, hdr_dir = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6]), sys.argv[7]
M = json.load(open(meta_file)); eve = M.get('eve', 0); night = eve > 0.5; outdoor = M['space'] == 'outdoor'
conv = lambda p: Vector((p[0], -p[2], p[1]))            # page axes (y up) to Blender axes (z up)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.samples = SAMPLES; C.use_denoising = True; C.use_adaptive_sampling = True; C.adaptive_threshold = 0.02
C.max_bounces = 8; C.diffuse_bounces = 5; C.glossy_bounces = 4; C.transmission_bounces = 8; C.sample_clamp_indirect = 8; C.caustics_reflective = False; C.caustics_refractive = False
S.render.threads_mode = 'FIXED'; S.render.threads = int(os.environ.get('THREADS', '3')); S.render.resolution_x = W; S.render.resolution_y = H; S.render.resolution_percentage = 100
def principled(mat):
    return next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat and mat.node_tree else None
def setin(node, names, val):
    for n in names:
        if n in node.inputs: node.inputs[n].default_value = val; return
def backface_clear(mat):   # walls let the camera look in from outside, but stay solid for light inside the room
    nt = mat.node_tree; outn = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if not outn or not outn.inputs['Surface'].links: return
    src = outn.inputs['Surface'].links[0].from_socket; mix = nt.nodes.new('ShaderNodeMixShader'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); geo = nt.nodes.new('ShaderNodeNewGeometry'); lp = nt.nodes.new('ShaderNodeLightPath'); mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    nt.links.new(geo.outputs['Backfacing'], mul.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mul.inputs[1]); nt.links.new(mul.outputs[0], mix.inputs[0]); nt.links.new(src, mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], outn.inputs['Surface'])
done = set()
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    part, _, mt = o.name.partition('|'); mt = mt.split('.')[0]
    for slot in o.material_slots:
        mat = slot.material
        if not mat: continue
        if mt.startswith('#') and mat.users > 1: mat = slot.material = mat.copy()
        p = principled(mat)
        if not p: continue
        if mt in ('#glass', '#clearbowl', '#bottle', '#frost', '#reeded'):
            setin(p, ['Transmission Weight', 'Transmission'], 1.0); p.inputs['Roughness'].default_value = {'#frost': 0.35, '#reeded': 0.12}.get(mt, 0.0); setin(p, ['IOR'], 1.45); setin(p, ['Alpha'], 1.0)
            if mt != '#bottle': p.inputs['Base Color'].default_value = (1, 1, 1, 1)
            for l in list(p.inputs['Alpha'].links): mat.node_tree.links.remove(l)
            o.visible_shadow = mt in ('#frost', '#reeded')
        elif mt in ('#bulb', '#opal'):
            k = (26 if mt == '#bulb' else 9) * (0.03 + 0.97 * eve); setin(p, ['Emission Color', 'Emission'], (1.0, 0.72, 0.42, 1)); setin(p, ['Emission Strength'], k)
        elif mt == '#mirror': p.inputs['Metallic'].default_value = 1; p.inputs['Roughness'].default_value = 0.0; p.inputs['Base Color'].default_value = (0.92, 0.94, 0.94, 1)
        elif mt == '#tv': p.inputs['Roughness'].default_value = 0.08
        if part in ('wall', 'floor') and mat.name not in done and not outdoor: backface_clear(mat); done.add(mat.name)
        if mt.startswith('@') or mt.startswith('w_') or mt.startswith('c_'): setin(p, ['Coat Weight', 'Clearcoat'], 0.0)
# world: the same sky capture the page uses (a larger copy if present), sun as a lamp, portals in the windows
world = bpy.data.worlds.new('w'); S.world = world; world.use_nodes = True; nt = world.node_tree; bg = nt.nodes['Background']
name = 'qwantani_dusk_2_puresky' if night else ('kloofendal_48d_partly_cloudy_puresky' if outdoor else 'residential_garden')
big = os.path.join(os.path.dirname(glb), name + '_4k.hdr'); hp = big if os.path.exists(big) else os.path.join(hdr_dir, name + '.hdr')
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hp); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value[2] = -M.get('bgRot', 0) + math.pi
nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], env.inputs['Vector']); nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = float(os.environ.get('SKY', '0.6' if night else '7'))
if M.get('sun') and not night:
    sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = float(os.environ.get('SUN', '9')); sd.angle = math.radians(1.5); sd.color = (1.0, 0.93, 0.82); so = bpy.data.objects.new('sun', sd); S.collection.objects.link(so)
    d = (conv(M['sun']['to']) - conv(M['sun']['from'])).normalized(); so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
for w in M.get('wins', []):
    a = bpy.data.lights.new('portal', 'AREA'); a.shape = 'RECTANGLE'; a.size = w['w']; a.size_y = w['h']; a.cycles.is_portal = True; ao = bpy.data.objects.new('portal', a); S.collection.objects.link(ao)
    ao.location = conv(w['pos']); d = (conv(w['dir']) - conv(w['pos'])).normalized(); ao.rotation_euler = d.to_track_quat('-Z', 'Z').to_euler()
for i, l in enumerate(M.get('lights', [])):
    if eve < 0.05: break
    pl = bpy.data.lights.new('fx%d' % i, 'POINT'); pl.energy = float(os.environ.get('LAMP', '55')) * l['power'] * eve; pl.shadow_soft_size = 0.05; pl.color = (1.0, 0.76, 0.5); po = bpy.data.objects.new('fx%d' % i, pl); S.collection.objects.link(po); po.location = conv(l['pos'])
# the rest of the house behind the camera: one large soft light, as if from the next room's windows
if not outdoor:
    fl = bpy.data.lights.new('fill', 'AREA'); fl.shape = 'RECTANGLE'; fl.size = M['size'][0] * 0.9; fl.size_y = 1.8; fl.energy = float(os.environ.get('FILL', '70')) * (0.25 if night else 1); fl.color = (0.75, 0.8, 1.0) if night else (1.0, 0.97, 0.93)
    fo = bpy.data.objects.new('fill', fl); S.collection.objects.link(fo); fo.location = Vector((0, -(M['size'][1] / 2 - 0.05), 1.5)); fo.rotation_euler = Vector((0, 1, -0.12)).normalized().to_track_quat('-Z', 'Z').to_euler(); fo.visible_camera = False
# camera: same place, same lens, verticals kept straight with lens shift
cm = M['cam']; cd = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cd); S.collection.objects.link(co); S.camera = co
cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24; cd.lens = 12 / math.tan(math.radians(cm['fov']) / 2); cd.shift_y = -cm.get('shiftY', 0) * H / max(W, H); cd.clip_start = 0.05
co.location = conv(cm['pos']); co.rotation_euler = conv(cm['dir']).to_track_quat('-Z', 'Y').to_euler()
cd.dof.use_dof = True; cd.dof.focus_distance = cm.get('focus', 4); cd.dof.aperture_fstop = float(os.environ.get('FSTOP', '5.6'))
try:
    S.view_settings.view_transform = 'AgX'; S.view_settings.look = os.environ.get('LOOK', 'AgX - Medium High Contrast')
except Exception as e: print('GC look', e)
S.view_settings.exposure = float(os.environ.get('EXPOSURE', '1.5' if night else '0.5'))
S.render.image_settings.file_format = 'JPEG' if out.lower().endswith('.jpg') else 'PNG'; S.render.image_settings.quality = 93; S.render.filepath = out
t = time.time(); bpy.ops.render.render(write_still=True); print('GC rendered', out, W, H, SAMPLES, round(time.time() - t, 1), 's')
