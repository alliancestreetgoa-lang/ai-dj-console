"""Bake real-looking detail into the console model with Cycles (run from build_console.py with --bake;
it shares that script's globals: bpy, bmesh, math, scene, M, ROOT, booth, TW, TD, TY, UNITS, Path, args).

What it bakes, into image textures that travel inside the GLB:
  - soft shadows where things meet (ambient occlusion): the units standing on the desk, the cables and the
    headphones on it, the slats against the front panel, the armrest's folds, each unit's own plinth and vents
  - walnut grain on the front slats (colour and a fine groove relief)
  - leather grain on the armrest (relief)
  - a satin finish on the desk top: faint smudges in its shine, a very fine speckle in its colour
Everything is procedural (Blender nodes) and baked on this Mac: nothing is downloaded, nothing is paid for.
"""
import numpy as np

TEX = Path(args.blend).resolve().parent / "tex"
TEX.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- Cycles on the Mac's graphics chip
scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
except Exception as e:  # CPU works too, only slower
    print("BAKE: GPU not available:", e)
scene.render.bake.margin = 12
world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.light_settings.distance = 0.12            # how far the soft shadows reach (metres)


# ---------------------------------------------------------------- helpers
def make_real(ob):
    """Apply the modifiers so the UVs and the bakes see the final rounded shape."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    me.name = ob.name
    if old.users == 0:
        bpy.data.meshes.remove(old)


def fresh_uv(ob):
    me = ob.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    return me.uv_layers.new(name="UVMap")


def uv_front(ob, z0=-0.98, z1=-0.04):
    """Front projection over the whole booth front (u along x, v up)."""
    uv = fresh_uv(ob)
    me = ob.data
    for poly in me.polygons:
        hidden = poly.normal.y > 0.3          # faces turned away from the front would bake over the front's pixels
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (0.0005, 0.0005) if hidden else ((co.x + TW / 2) / TW, (co.z - z0) / (z1 - z0))


def uv_top(ob):
    """Top projection over the desk (u along x, v from the front edge to the back edge)."""
    uv = fresh_uv(ob)
    me = ob.data
    for poly in me.polygons:
        hidden = poly.normal.z < -0.3         # the underside would bake over the top's pixels
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (0.0005, 0.0005) if hidden else ((co.x + TW / 2) / TW, (co.y - (TY - TD / 2)) / TD)


def uv_roll(ob, yc, zc):
    """Wrap around the armrest roll (u along its length, v around it; the seam is at the back, under the desk)."""
    uv = fresh_uv(ob)
    me = ob.data
    L = TW + 0.02
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = math.atan2(co.z - zc, -(co.y - yc))
            uv.data[li].uv = ((co.x + L / 2) / L, (a + math.pi) / (2 * math.pi))


def uv_smart(ob):
    fresh_uv(ob)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def float_img(name, w, h):
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    return img


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def save_img(name, arr, srgb_encode):
    """Write a final 8-bit texture (sRGB colour, or raw data for roughness and normals) next to the .blend."""
    h, w = arr.shape[:2]
    out = np.ones((h, w, 4), np.float32)
    rgb = np.clip(arr[..., :3], 0, 1)
    if srgb_encode:
        rgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - 0.055)
    out[..., :3] = rgb
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = "sRGB" if srgb_encode else "Non-Color"
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = str(TEX / f"{name}.png")
    img.file_format = "PNG"
    img.save()
    return img


VISIBLE = set()


def only(*obs):
    """Render (and bake) only these objects and their children."""
    keep = set()
    for ob in obs:
        stack = [ob]
        while stack:
            o = stack.pop()
            keep.add(o.name)
            stack.extend(o.children)
    for o in scene.objects:
        o.hide_render = o.type == "MESH" and o.name not in keep


def bake(ob, img, kind, samples, material=None, **kw):
    """Bake one pass of ob into img (optionally through a temporary material)."""
    me = ob.data
    keep = list(me.materials)
    if material is not None:
        me.materials.clear()
        me.materials.append(material)
    nodes = []
    for m in me.materials:
        nt = m.node_tree
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = img
        nt.nodes.active = n
        nodes.append((nt, n))
    scene.cycles.samples = samples
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.bake(type=kind, use_clear=True, margin=12, **kw)
    for nt, n in nodes:
        nt.nodes.remove(n)
    if material is not None:
        me.materials.clear()
        for m in keep:
            me.materials.append(m)
    return pixels(img)


def node_mat(name, build, emit=True):
    """A temporary material: build(nt, N, L) returns the socket to bake (as light for EMIT, as relief for NORMAL)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    L = nt.links.new
    out = N("ShaderNodeOutputMaterial")
    sock = build(nt, N, L)
    if emit:
        em = N("ShaderNodeEmission")
        L(sock, em.inputs["Color"])
        L(em.outputs[0], out.inputs["Surface"])
    else:  # sock is a height: turn it into a bumped surface for the normal bake
        bump = N("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 1.0
        bump.inputs["Distance"].default_value = 0.0004
        L(sock, bump.inputs["Height"])
        p = N("ShaderNodeBsdfPrincipled")
        L(bump.outputs["Normal"], p.inputs["Normal"])
        L(p.outputs[0], out.inputs["Surface"])
    return m


def obj_coords(N, L):
    tc = N("ShaderNodeTexCoord")
    return tc.outputs["Object"]


def wood_color(nt, N, L):
    co = obj_coords(N, L)
    sep = N("ShaderNodeSeparateXYZ"); L(co, sep.inputs[0])
    # each slat gets its own shade, like real boards
    div = N("ShaderNodeMath"); div.operation = "DIVIDE"; div.inputs[1].default_value = 0.036; L(sep.outputs["X"], div.inputs[0])
    fl = N("ShaderNodeMath"); fl.operation = "FLOOR"; L(div.outputs[0], fl.inputs[0])
    wn = N("ShaderNodeTexWhiteNoise"); wn.noise_dimensions = "1D"; L(fl.outputs[0], wn.inputs["W"])
    # grain: wavy vertical lines, offset per slat
    off = N("ShaderNodeCombineXYZ"); L(wn.outputs["Value"], off.inputs["Y"])
    add = N("ShaderNodeVectorMath"); add.operation = "ADD"; L(co, add.inputs[0]); L(off.outputs[0], add.inputs[1])
    wave = N("ShaderNodeTexWave"); wave.wave_type = "BANDS"; wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 140; wave.inputs["Distortion"].default_value = 9
    wave.inputs["Detail"].default_value = 4; wave.inputs["Detail Scale"].default_value = 1.4
    L(add.outputs[0], wave.inputs["Vector"])
    ramp = N("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.15; ramp.color_ramp.elements[0].color = (*srgb("#1c120b"), 1)
    ramp.color_ramp.elements[1].position = 0.9; ramp.color_ramp.elements[1].color = (*srgb("#4e331f"), 1)
    L(wave.outputs["Fac"], ramp.inputs["Fac"])
    shade = N("ShaderNodeMapRange"); shade.inputs["To Min"].default_value = 0.78; shade.inputs["To Max"].default_value = 1.2
    L(wn.outputs["Value"], shade.inputs["Value"])
    mul = N("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs["Factor"].default_value = 1
    L(ramp.outputs["Color"], mul.inputs[6]); L(shade.outputs[0], mul.inputs[7])
    return mul.outputs[2]


def wood_relief(nt, N, L):
    co = obj_coords(N, L)
    wave = N("ShaderNodeTexWave"); wave.wave_type = "BANDS"; wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 140; wave.inputs["Distortion"].default_value = 9
    wave.inputs["Detail"].default_value = 4; wave.inputs["Detail Scale"].default_value = 1.4
    L(co, wave.inputs["Vector"])
    m = N("ShaderNodeMath"); m.operation = "MULTIPLY"; m.inputs[1].default_value = 0.35; L(wave.outputs["Fac"], m.inputs[0])
    return m.outputs[0]


def leather_relief(nt, N, L):
    co = obj_coords(N, L)
    vor = N("ShaderNodeTexVoronoi"); vor.feature = "DISTANCE_TO_EDGE"; vor.inputs["Scale"].default_value = 330
    L(co, vor.inputs["Vector"])
    ramp = N("ShaderNodeMapRange"); ramp.inputs["From Max"].default_value = 0.12; L(vor.outputs["Distance"], ramp.inputs["Value"])
    noise = N("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 60; L(co, noise.inputs["Vector"])
    mix = N("ShaderNodeMath"); mix.operation = "MULTIPLY_ADD"; mix.inputs[1].default_value = 0.85
    L(ramp.outputs[0], mix.inputs[0]); L(noise.outputs["Fac"], mix.inputs[2])
    return mix.outputs[0]


def satin_rough(nt, N, L):
    co = obj_coords(N, L)
    n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 7; n.inputs["Detail"].default_value = 6
    L(co, n.inputs["Vector"])
    r = N("ShaderNodeMapRange"); r.inputs["From Min"].default_value = 0.35; r.inputs["From Max"].default_value = 0.7
    r.inputs["To Min"].default_value = 0.34; r.inputs["To Max"].default_value = 0.6
    L(n.outputs["Fac"], r.inputs["Value"])
    return r.outputs[0]


def speckle(nt, N, L):
    co = obj_coords(N, L)
    n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 900; n.inputs["Detail"].default_value = 2
    L(co, n.inputs["Vector"])
    r = N("ShaderNodeMapRange"); r.inputs["To Min"].default_value = 0.88; r.inputs["To Max"].default_value = 1.12
    L(n.outputs["Fac"], r.inputs["Value"])
    return r.outputs[0]


def base_rgb(m):
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    return np.array(p.inputs["Base Color"].default_value[:3], np.float32)


def finish(ob, name, albedo=None, rough=None, normal=None, normal_strength=1.0):
    """Give ob its own copy of its material with the baked textures plugged in."""
    m = ob.data.materials[0].copy()
    m.name = name
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    if albedo is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = albedo
        nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    if rough is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = rough
        nt.links.new(t.outputs["Color"], p.inputs["Roughness"])
    if normal is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = normal
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    ob.data.materials.clear()
    ob.data.materials.append(m)


def soften(ao, k):
    """How dark the soft shadows may get (k = 1: full strength)."""
    return 1 - k * (1 - ao[..., :3])


BAKES = {}
import time
t0 = time.time()

# ---------------------------------------------------------------- the four unit bodies (each on its own)
bodies = [bpy.data.objects[f"Body_{n}"] for n in UNITS]
for b in bodies:
    make_real(b)
    uv_smart(b)
for b in bodies:
    only(b, bpy.data.objects["Booth_Top"])
    ao = bake(b, float_img(b.name + "_ao", 1024, 1024), "AO", 128)
    sp = bake(b, float_img(b.name + "_sp", 1024, 1024), "EMIT", 8, node_mat("tmp_speckle", speckle))
    col = base_rgb(b.data.materials[0]) * soften(ao, 0.85) * sp[..., :1]
    finish(b, "M_" + b.name, albedo=save_img(b.name + "_albedo", col, True))
    BAKES[b.name] = round(time.time() - t0, 1)

# ---------------------------------------------------------------- the desk, with the units standing on it
B = {n: bpy.data.objects[n] for n in ("Booth_Top", "Booth_Armrest", "Booth_Facade", "Booth_Slats", "Booth_Logo")}
for ob in B.values():
    make_real(ob)
uv_top(B["Booth_Top"])
uv_roll(B["Booth_Armrest"], TY - TD / 2 - 0.022, -0.012)
for n in ("Booth_Facade", "Booth_Slats", "Booth_Logo"):
    uv_front(B[n])

# stand-ins for the units where the page puts them (three x, z -> Blender x, -y), so they shade the desk
spots = {"Player": [(-0.385, 0.0), (0.385, 0.0)], "Mixer": [(0.0, 0.0)], "Sampler": [(-0.8, -0.06)], "Synth": [(0.81, -0.1)]}
standins = []
for n, places in spots.items():
    body = bpy.data.objects[f"Body_{n}"]
    plinth = bpy.data.objects[f"Body_{n}_Plinth"]
    for (x, y) in places:
        for src in (body, plinth):
            c = src.copy()
            c.data = src.data
            c.parent = None
            c.matrix_world = Matrix.Translation((x, y, 0))
            scene.collection.objects.link(c)
            standins.append(c)
only(booth, *standins)

ao = bake(B["Booth_Top"], float_img("top_ao", 2048, 1024), "AO", 160)
sp = bake(B["Booth_Top"], float_img("top_sp", 2048, 1024), "EMIT", 8, node_mat("tmp_speckle2", speckle))
rough = bake(B["Booth_Top"], float_img("top_r", 2048, 1024), "EMIT", 8, node_mat("tmp_satin", satin_rough))
finish(B["Booth_Top"], "M_Booth_Top",
       albedo=save_img("Booth_Top_albedo", base_rgb(B["Booth_Top"].data.materials[0]) * soften(ao, 0.9) * sp[..., :1], True),
       rough=save_img("Booth_Top_rough", np.repeat(rough[..., :1], 3, axis=2), False))
BAKES["Booth_Top"] = round(time.time() - t0, 1)

ao = bake(B["Booth_Armrest"], float_img("arm_ao", 4096, 512), "AO", 128)
nrm = bake(B["Booth_Armrest"], float_img("arm_n", 4096, 512), "NORMAL", 8, node_mat("tmp_leather", leather_relief, emit=False), normal_space="TANGENT")
finish(B["Booth_Armrest"], "M_Booth_Armrest",
       albedo=save_img("Booth_Armrest_albedo", base_rgb(B["Booth_Armrest"].data.materials[0]) * soften(ao, 0.8), True),
       normal=save_img("Booth_Armrest_normal", nrm, False), normal_strength=0.8)
BAKES["Booth_Armrest"] = round(time.time() - t0, 1)

ao = bake(B["Booth_Slats"], float_img("slat_ao", 2048, 1024), "AO", 128)
wood = bake(B["Booth_Slats"], float_img("slat_c", 2048, 1024), "EMIT", 8, node_mat("tmp_wood", wood_color))
nrm = bake(B["Booth_Slats"], float_img("slat_n", 2048, 1024), "NORMAL", 8, node_mat("tmp_woodn", wood_relief, emit=False), normal_space="TANGENT")
finish(B["Booth_Slats"], "M_Booth_Slats",
       albedo=save_img("Booth_Slats_albedo", wood[..., :3] * soften(ao, 0.85), True),
       normal=save_img("Booth_Slats_normal", nrm, False), normal_strength=0.6)
BAKES["Booth_Slats"] = round(time.time() - t0, 1)

for n in ("Booth_Facade", "Booth_Logo"):
    ao = bake(B[n], float_img(n + "_ao", 1024, 512), "AO", 128)
    finish(B[n], "M_" + n, albedo=save_img(n + "_albedo", base_rgb(B[n].data.materials[0]) * soften(ao, 0.95), True))
    BAKES[n] = round(time.time() - t0, 1)

# tidy up: stand-ins and temporary materials go, everything renders again
for c in standins:
    bpy.data.objects.remove(c, do_unlink=True)
for m in list(bpy.data.materials):
    if m.name.startswith("tmp_"):
        bpy.data.materials.remove(m)
for img in list(bpy.data.images):
    if img.name.endswith(("_ao", "_sp", "_r", "_c", "_n")):
        bpy.data.images.remove(img)
for o in scene.objects:
    o.hide_render = False
print("BAKE_REPORT", json.dumps(BAKES), "total", round(time.time() - t0, 1), "s")
