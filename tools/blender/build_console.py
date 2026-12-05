"""Build the AI DJ Console's 3D parts in Blender: unit bodies, the booth (desk) and a library of
real-looking parts (knobs, pads, buttons, fader caps, keys, jog wheel), exported as one GLB.

    blender --background --factory-startup --python tools/blender/build_console.py -- \
        --blend tools/blender/console-v001.blend --glb public/models/console-v001.glb [--render renders/]

Names are the contract with public/js/console3d.js:
  Body_AIO                                             the all-in-one unit (two decks + mixer + screen,
                                                       laid out like the club all-in-one players); its main
                                                       top plane runs exactly from hF (front) to hB (back), so
                                                       the printed face plate drawn in JS sits on it; raised
                                                       strips at the back of each deck and a raised, tilted
                                                       housing for the centre screen (sizes in AIO below,
                                                       mirrored in console3d.js). Drawn at real size; the
                                                       page scales the whole unit by AIO_SCALE.
  Booth (Booth_Top, Booth_Armrest, Booth_Facade, Booth_Slats, Booth_Trim, Booth_LED, Booth_Logo)
  Knob_Skirt, Knob_Body, Knob_Cap, Knob_Line          designed for radius 0.011, base at 0
  Pad                                                  0.047 x 0.047, base at 0, top-down UVs
  Button_Round (diameter 1), Button_Square (1 x 0.62)  base at 0, scaled in JS
  Fader_Cap, Fader_Line                                base at 0
  Jog_Housing, Jog_Platter, Jog_Edge                   base at 0, platter radius 0.1
Units: metres. Blender is Z-up; the glTF exporter turns it into three.js Y-up (three z = -Blender y),
so "front" (towards the DJ, three +z) is Blender -y.
"""
import bpy, bmesh, json, math, sys, argparse
from pathlib import Path
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--blend", required=True)
ap.add_argument("--glb", required=True)
ap.add_argument("--render", default="")
ap.add_argument("--allow-overwrite", action="store_true")
ap.add_argument("--bake", action="store_true", help="bake shadows and surface detail with Cycles (tools/blender/bake_details.py)")
args = ap.parse_args(argv)
BLEND = Path(args.blend).resolve()
GLB = Path(args.glb).resolve()
if GLB.exists() and not args.allow_overwrite:
    raise SystemExit(f"refusing to overwrite {GLB} (bump the version or pass --allow-overwrite)")

# ---------------------------------------------------------------- clean start
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
    for d in list(coll):
        coll.remove(d)
scene = bpy.context.scene


# ---------------------------------------------------------------- materials
def mat(name, color, metal=0.0, rough=0.5, emit=None, emit_strength=0.0, coat=0.0, coat_rough=0.1):
    m = bpy.data.materials.new(name)
    m["managed"] = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if coat:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = coat_rough
    if emit:
        p.inputs["Emission Color"].default_value = (*emit, 1)
        p.inputs["Emission Strength"].default_value = emit_strength
    return m


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


M = {
    "body": mat("M_Body", srgb("#1c1e23"), metal=0.35, rough=0.38, coat=0.4, coat_rough=0.25),
    "base": mat("M_Base", srgb("#0a0a0c"), metal=0.1, rough=0.7),
    "rubber": mat("M_Rubber", srgb("#17181b"), metal=0.0, rough=0.62),
    "alu": mat("M_Aluminium", srgb("#b4b9c2"), metal=1.0, rough=0.28),
    "chrome": mat("M_Chrome", srgb("#e4e7ec"), metal=1.0, rough=0.1),
    "silicone": mat("M_Silicone", srgb("#5a5a5a"), metal=0.0, rough=0.55),
    "white": mat("M_White", srgb("#f2f2f2"), rough=0.4, emit=srgb("#ffffff"), emit_strength=0.6),
    "keyw": mat("M_KeyWhite", srgb("#e9e8e3"), rough=0.32, coat=0.6, coat_rough=0.15),
    "keyb": mat("M_KeyBlack", srgb("#0b0b0d"), rough=0.25, coat=0.8, coat_rough=0.1),
    "platter": mat("M_Platter", srgb("#0b0b0c"), metal=0.5, rough=0.25),
    "top": mat("M_TableTop", srgb("#0e0e10"), metal=0.0, rough=0.42, coat=0.5, coat_rough=0.3),
    "leather": mat("M_Leather", srgb("#121214"), metal=0.0, rough=0.48, coat=0.25, coat_rough=0.4),
    "stitch": mat("M_Stitch", srgb("#3a3b40"), metal=0.0, rough=0.8),
    "facade": mat("M_Facade", srgb("#0c0c0e"), metal=0.2, rough=0.55),
    "slat": mat("M_Slat", srgb("#2a1d16"), metal=0.0, rough=0.5, coat=0.35, coat_rough=0.3),
    "led": mat("M_LED", srgb("#00e5ff"), emit=srgb("#00e5ff"), emit_strength=6.0),
    "logo": mat("M_Logo", srgb("#050506"), metal=0.6, rough=0.3),
    "cable": mat("M_Cable", srgb("#0c0c0d"), metal=0.0, rough=0.45, coat=0.2, coat_rough=0.4),
    "plastic": mat("M_Plastic", srgb("#141416"), metal=0.0, rough=0.4, coat=0.3, coat_rough=0.3),
    "cushion": mat("M_Cushion", srgb("#0e0e10"), metal=0.0, rough=0.55),
}


# ---------------------------------------------------------------- helpers
def new_obj(name, bm, material, parent=None, smooth=True, sharp_deg=35, mods=()):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob["managed"] = True
    scene.collection.objects.link(ob)
    if isinstance(material, (list, tuple)):
        for m in material:
            me.materials.append(m)
    else:
        me.materials.append(material)
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sharp_deg))
    for kind, kw in mods:
        md = ob.modifiers.new(kind.lower(), kind)
        for k, v in kw.items():
            setattr(md, k, v)
    if parent:
        ob.parent = parent
    return ob


def bevel(width, segs=3, angle=35, harden=True):
    return [("BEVEL", dict(width=width, segments=segs, limit_method="ANGLE", angle_limit=math.radians(angle), harden_normals=harden)),
            ("WEIGHTED_NORMAL", dict(keep_sharp=True))]


def box(bm, cx, cy, cz, sx, sy, sz):
    m = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1))
    return bmesh.ops.create_cube(bm, size=1, matrix=m)["verts"]


def cyl(bm, r1, r2, z0, h, segs=48, cx=0, cy=0):
    m = Matrix.Translation((cx, cy, z0 + h / 2))
    return bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h, matrix=m)["verts"]


def lathe(bm, profile, segs=64):
    """Revolve a (radius, z) profile around Z; profile runs from the axis outwards and back."""
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profile])
    for i in range(segs):
        A, B = rings[i], rings[(i + 1) % segs]
        for k in range(len(profile) - 1):
            bm.faces.new((A[k], B[k], B[k + 1], A[k + 1]))
    return rings


def planar_uv(bm, w, d):
    """Top-down UVs over a w x d footprint (u along x, v from the back edge so canvas text reads from the front)."""
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            x, y = l.vert.co.x, l.vert.co.y
            l[uv].uv = (min(1, max(0, x / w + 0.5)), min(1, max(0, 0.5 - y / d)))


def wedge(bm, w, d, hF, hB, z0=0.0):
    """A box whose top falls from hB at the back (+y) to hF at the front (-y)."""
    vs = box(bm, 0, 0, 0.5, w, d, 1)
    for v in vs:
        front = v.co.y < 0
        v.co.y = -d / 2 if front else d / 2
        v.co.z = (hF if front else hB) if v.co.z > 0.5 else z0


ROOT = bpy.data.objects.new("Console", None)
ROOT["managed"] = True
scene.collection.objects.link(ROOT)

# ---------------------------------------------------------------- unit bodies
UNITS = {"AIO": (0.72, 0.42, 0.05, 0.072)}
# the raised parts of the all-in-one (Blender y = -three z; the back of the unit is +y):
AIO = dict(hood_d=0.072, hood_up=0.016, hood_w=0.236, deck_x=0.24,          # strips behind each deck
           scr_w=0.238, scr_front=0.165, scr_lift=0.012, scr_back_up=0.058)  # screen housing in the middle
AIO_SCALE = 1.3
def top_h(y, w, d, hF, hB):
    return hF + (hB - hF) * (y + d / 2) / d
for name, (w, d, hF, hB) in UNITS.items():
    bm = bmesh.new()
    wedge(bm, w, d, hF, hB, z0=0.007)
    if name == "AIO":
        # strips at the back of each deck (knobs and the name sit on them)
        for sx in (-1, 1):
            box(bm, sx * AIO["deck_x"], d / 2 - AIO["hood_d"] / 2, (0.007 + hB + AIO["hood_up"]) / 2,
                AIO["hood_w"], AIO["hood_d"], hB + AIO["hood_up"] - 0.007)
        # the screen housing: rises from just above the mixer towards the back, its face tilted to the DJ
        yf, yb = d / 2 - AIO["scr_front"], d / 2
        zf, zb = top_h(yf, w, d, hF, hB) + AIO["scr_lift"], hB + AIO["scr_back_up"]
        vs = box(bm, 0, (yf + yb) / 2, 0.5, AIO["scr_w"], yb - yf, 1)
        for v in vs:
            back = v.co.y > (yf + yb) / 2
            v.co.y = yb if back else yf
            v.co.z = (zb if back else zf) if v.co.z > 0.5 else 0.007
        # a lip under the front edge, as on the real units
        box(bm, 0, -d / 2 + 0.004, 0.012, w - 0.03, 0.012, 0.018)
    body = new_obj(f"Body_{name}", bm, M["body"], ROOT, mods=bevel(0.0045, 4))
    # a darker plinth set in from the edges: a shadow line under the shell, like real hardware
    bm = bmesh.new()
    box(bm, 0, 0, 0.0045, w - 0.012, d - 0.012, 0.009)
    new_obj(f"Body_{name}_Plinth", bm, M["base"], body, mods=bevel(0.002, 2))
    # vent slots on both sides near the back
    bm = bmesh.new()
    for sx in (-1, 1):
        for i in range(7):
            box(bm, sx * (w / 2 + 0.0002), d / 2 - 0.05 - i * 0.012, 0.007 + (min(hF, hB) - 0.007) * 0.5, 0.0012, 0.006, max(0.006, (min(hF, hB) - 0.007) * 0.42))
    new_obj(f"Body_{name}_Vents", bm, M["base"], body, smooth=False)

# ---------------------------------------------------------------- knob (r = 0.011)
R = 0.011
bm = bmesh.new()
lathe(bm, [(0, 0.0), (R * 1.26, 0.0), (R * 1.24, 0.0022), (R * 1.16, 0.0032), (R * 0.9, 0.0034), (0, 0.0034)], 64)
new_obj("Knob_Skirt", bm, M["rubber"], ROOT)
bm = bmesh.new()
N = 36  # grip ridges
prof = [(0, 0.003), (R * 0.98, 0.003), (R * 0.96, 0.017), (R * 0.9, 0.0188), (R * 0.82, 0.0192)]
rings = lathe(bm, prof, N * 2)
for i, ring in enumerate(rings):
    if i % 2:
        for k in (1, 2):
            ring[k].co.x *= 0.93
            ring[k].co.y *= 0.93
new_obj("Knob_Body", bm, M["rubber"], ROOT, sharp_deg=50)
bm = bmesh.new()
lathe(bm, [(0, 0.0187), (R * 0.4, 0.0189), (R * 0.78, 0.0196), (R * 0.82, 0.0194), (R * 0.84, 0.0186)], 64)
new_obj("Knob_Cap", bm, M["alu"], ROOT)
bm = bmesh.new()
box(bm, 0, R * 0.48, 0.0199, 0.0014, R * 0.62, 0.0007)
new_obj("Knob_Line", bm, M["white"], ROOT, smooth=False)

# ---------------------------------------------------------------- pad (0.047 square, silicone)
PW_, PH_ = 0.047, 0.011
bm = bmesh.new()
box(bm, 0, 0, PH_ / 2, PW_, PW_, PH_)
bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], cuts=2, use_grid_fill=True)
# a very slight dish in the middle of the top, as on real pads
for v in bm.verts:
    if v.co.z > PH_ - 1e-6:
        r = min(1, math.hypot(v.co.x, v.co.y) / (PW_ / 2))
        v.co.z -= 0.0006 * (1 - r * r)
planar_uv(bm, PW_, PW_)
new_obj("Pad", bm, M["silicone"], ROOT, mods=bevel(0.0034, 4, 30))

# ---------------------------------------------------------------- buttons (scaled in JS)
bm = bmesh.new()
lathe(bm, [(0, 0.0072), (0.3, 0.0071), (0.46, 0.0066), (0.5, 0.0056), (0.5, 0.0), (0, 0.0)], 64)
new_obj("Button_Round", bm, M["rubber"], ROOT)
bm = bmesh.new()
box(bm, 0, 0, 0.0035, 1, 0.62, 0.007)
new_obj("Button_Square", bm, M["rubber"], ROOT, mods=bevel(0.0018, 3, 30))

# ---------------------------------------------------------------- fader cap
bm = bmesh.new()
box(bm, 0, 0, 0.003, 0.012, 0.016, 0.006)       # stem block
box(bm, 0, 0, 0.0085, 0.013, 0.019, 0.006)      # grip head
for v in bm.verts:                               # a concave saddle across the grip, for the finger
    if v.co.z > 0.011:
        v.co.z -= 0.0015 * (1 - (abs(v.co.y) / 0.0095) ** 2)
new_obj("Fader_Cap", bm, M["rubber"], ROOT, mods=bevel(0.0016, 3, 30))
bm = bmesh.new()
box(bm, 0, 0, 0.0104, 0.0118, 0.0013, 0.0008)
new_obj("Fader_Line", bm, M["white"], ROOT, smooth=False)

# ---------------------------------------------------------------- jog wheel
bm = bmesh.new()
# a dark well with a polished chrome bezel rolling over its outer edge
lathe(bm, [(0, 0.001), (0.1035, 0.001), (0.1035, 0.0035), (0.1045, 0.012), (0.1065, 0.0158), (0.1095, 0.0166),
           (0.1125, 0.0152), (0.1138, 0.0115), (0.114, 0.0), (0, 0.0)], 128)
housing = new_obj("Jog_Housing", bm, [M["chrome"]], ROOT, sharp_deg=60)
bm = bmesh.new()
lathe(bm, [(0, 0.0005), (0.11, 0.0005), (0.11, 0.0012), (0, 0.0012)], 96)
new_obj("Jog_Housing_Floor", bm, M["base"], housing)
bm = bmesh.new()
# the platter: grooved top (canvas texture in JS), rounded edge, a recess for the round display
prof = [(0.0, 0.0128), (0.039, 0.0128), (0.0405, 0.0142), (0.094, 0.0142), (0.0985, 0.0136), (0.1, 0.0115), (0.1, 0.004), (0.098, 0.003), (0.0, 0.003)]
lathe(bm, prof, 128)
planar_uv(bm, 0.2, 0.2)
new_obj("Jog_Platter", bm, M["platter"], ROOT, sharp_deg=40)
bm = bmesh.new()
lathe(bm, [(0.1002, 0.0112), (0.1004, 0.0045), (0.0998, 0.0045), (0.0996, 0.0112)], 128)
new_obj("Jog_Edge", bm, M["alu"], ROOT)

# ---------------------------------------------------------------- the booth (desk)
# three.js layout: table top 2.24 x 0.74 centred at z 0.02, top surface at y 0; front of the booth at three z 0.39
booth = bpy.data.objects.new("Booth", None)
booth["managed"] = True
scene.collection.objects.link(booth)
booth.parent = ROOT
TW, TD, TY = 2.24, 0.74, -0.02                     # Blender y of the table centre (three z 0.02)
bm = bmesh.new()
box(bm, 0, TY, -0.025, TW, TD, 0.05)
new_obj("Booth_Top", bm, M["top"], booth, mods=bevel(0.008, 4, 30))
# padded leather armrest along the front edge, with a stitch line on top
FRONT = TY - TD / 2                                # Blender y of the front edge (-0.39)
bm = bmesh.new()
prof = [(-0.0, -0.06), (0.03, -0.06), (0.052, -0.045), (0.062, -0.02), (0.06, 0.006), (0.048, 0.024), (0.026, 0.032), (0.0, 0.033), (-0.022, 0.03), (-0.04, 0.022)]
loops = []
for xi in (-1, 1):
    x = xi * (TW / 2 + 0.01)
    loops.append([bm.verts.new((x, FRONT - (py), pz)) for py, pz in prof])
for k in range(len(prof) - 1):
    bm.faces.new((loops[0][k], loops[1][k], loops[1][k + 1], loops[0][k + 1]))
bm.faces.new(list(reversed(loops[0])))
bm.faces.new(loops[1])
new_obj("Booth_Armrest", bm, M["leather"], booth, mods=bevel(0.006, 3, 25))
bm = bmesh.new()
box(bm, 0, FRONT - 0.0, 0.0334, TW + 0.0, 0.0012, 0.0005)
new_obj("Booth_Stitch", bm, M["stitch"], booth, smooth=False)
# the front of the booth: dark panel with vertical wooden slats and a lit logo plate
bm = bmesh.new()
box(bm, 0, -0.07, -0.52, TW, 0.74, 0.92)                 # front face at y -0.44, flush under the armrest
new_obj("Booth_Facade", bm, M["facade"], booth, mods=bevel(0.004, 2))
bm = bmesh.new()
SL = 0.028
n = int((TW - 0.04) / (SL + 0.008))
x0 = -(n - 1) * (SL + 0.008) / 2
for i in range(n):
    box(bm, x0 + i * (SL + 0.008), -0.446, -0.53, SL, 0.012, 0.86)
new_obj("Booth_Slats", bm, M["slat"], booth, mods=bevel(0.003, 2))
# a recessed logo plate across the middle of the slats (the JS letters sit on it)
bm = bmesh.new()
box(bm, 0, -0.458, -0.22, 0.9, 0.006, 0.2)
new_obj("Booth_Logo", bm, M["logo"], booth, mods=bevel(0.004, 3))
# LED strip in a groove under the armrest
bm = bmesh.new()
box(bm, 0, -0.43, -0.063, TW - 0.02, 0.008, 0.005)
new_obj("Booth_LED", bm, M["led"], booth, smooth=False)
# brushed aluminium kick strip at the bottom
bm = bmesh.new()
box(bm, 0, -0.452, -0.955, TW, 0.012, 0.03)
new_obj("Booth_Trim", bm, M["alu"], booth, mods=bevel(0.003, 2))

# ---------------------------------------------------------------- cables and headphones on the desk
def tubes(name, paths, r, material, parent):
    """Round cables along smooth curves through the given points (one mesh for all of them)."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    cu.resolution_u = 10
    cu.use_fill_caps = True
    for pts in paths:
        sp = cu.splines.new("BEZIER")
        sp.bezier_points.add(len(pts) - 1)
        for bp, pt in zip(sp.bezier_points, pts):
            bp.co = pt
            bp.handle_left_type = bp.handle_right_type = "AUTO"
    tmp = bpy.data.objects.new(name + "_curve", cu)
    scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    me.name = name
    ob = bpy.data.objects.new(name, me)
    ob["managed"] = True
    scene.collection.objects.link(ob)
    me.materials.append(material)
    for poly in me.polygons:
        poly.use_smooth = True
    ob.parent = parent
    return ob

# where the units stand (Blender x, y = -three z) and their back edge; the cables leave the back panels,
# lie on the desk and drop over its back edge
CR = 0.0035
BACK = TY + TD / 2                                  # Blender y of the desk's back edge (0.35)
AW, AD = UNITS["AIO"][0], UNITS["AIO"][1]
plugs = [(x * AIO_SCALE, AD / 2 * AIO_SCALE) for x in (-0.3, -0.19, -0.06, 0.04, 0.17, 0.3)]
paths = []
for i, (x, yb) in enumerate(plugs):
    drift = 0.025 * math.sin(i * 2.3)
    paths.append([(x, yb + 0.004, 0.028), (x, yb + 0.035, 0.012), (x + drift * 0.5, yb + 0.08, CR),
                  (x + drift, BACK - 0.03, CR), (x + drift, BACK + 0.012, -0.012), (x + drift * 1.4, BACK + 0.02, -0.3),
                  (x + drift * 2, BACK + 0.03, -0.7)])
tubes("Booth_Cables", paths, CR, M["cable"], booth)

# DJ headphones lying flat behind the sampler: two cups with cushions, a padded band, metal yokes
HX, HY = -0.83, 0.25
bm = bmesh.new()
for sx in (-1, 1):
    cyl(bm, 0.043, 0.041, 0.0, 0.03, 48, HX + sx * 0.085, HY)
new_obj("Booth_Headphones", bm, M["plastic"], booth, mods=bevel(0.004, 3))
hp = bpy.data.objects["Booth_Headphones"]
bm = bmesh.new()
for sx in (-1, 1):
    rings = lathe(bm, [(0.017, 0.03), (0.04, 0.03), (0.046, 0.036), (0.046, 0.044), (0.04, 0.05), (0.022, 0.05), (0.017, 0.046)], 48)
    for ring in rings:
        for v in ring:
            v.co.x += HX + sx * 0.085
            v.co.y += HY
new_obj("Booth_Headphones_Cushions", bm, M["cushion"], hp)
pts = [(HX + 0.085 * math.cos(a), HY + 0.012 + 0.085 * math.sin(a), 0.022 + 0.01 * math.sin(a)) for a in [i * math.pi / 8 for i in range(9)]]
tubes("Booth_Headphones_Band", [pts], 0.0085, M["leather"], hp)
bm = bmesh.new()
for sx in (-1, 1):
    box(bm, HX + sx * 0.086, HY + 0.0, 0.031, 0.006, 0.05, 0.004)
new_obj("Booth_Headphones_Yokes", bm, M["alu"], hp, mods=bevel(0.0015, 2))
# the coiled cord from the left cup, lying on the desk
coil = [(HX - 0.12 - 0.006 * math.cos(t * 1.7), HY - 0.03 - t * 0.012, CR + 0.004 * (1 + math.sin(t * 1.7))) for t in range(0, 14)]
tubes("Booth_Headphones_Cord", [[(HX - 0.12, HY, 0.012)] + coil + [(HX - 0.1, HY - 0.2, CR)]], 0.0025, M["cable"], hp)

if args.bake:
    exec(compile(open(Path(__file__).with_name("bake_details.py")).read(), "bake_details.py", "exec"))

# ---------------------------------------------------------------- validate, save, export
report = {"objects": {}, "tris": 0}
dg = bpy.context.evaluated_depsgraph_get()
for ob in scene.objects:
    if ob.type != "MESH":
        continue
    me = ob.evaluated_get(dg).to_mesh()
    t = sum(len(p.vertices) - 2 for p in me.polygons)
    ob.evaluated_get(dg).to_mesh_clear()
    if t == 0:
        raise RuntimeError(f"empty mesh {ob.name}")
    report["objects"][ob.name] = t
    report["tris"] += t
BLEND.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True)

bpy.ops.object.select_all(action="DESELECT")
stack = [ROOT]
while stack:
    ob = stack.pop()
    stack.extend(ob.children)
    ob.select_set(True)
bpy.context.view_layer.objects.active = ROOT
GLB.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(GLB), export_format="GLB", use_selection=True, export_apply=True,
                          export_animations=False, export_cameras=False, export_lights=False, export_extras=True,
                          export_image_format="WEBP" if args.bake else "AUTO", export_image_quality=88,
                          export_draco_mesh_compression_enable=False)
report["glb_bytes"] = GLB.stat().st_size

# ---------------------------------------------------------------- optional check render (not saved)
if args.render:
    out = Path(args.render).resolve()
    out.mkdir(parents=True, exist_ok=True)
    # lay the parts out in a row so each can be seen; the bodies and booth stay where they are
    for i, nm in enumerate(["Knob_Skirt", "Pad", "Button_Round", "Fader_Cap", "Jog_Housing"]):
        pass
    r = scene.render
    r.engine = "BLENDER_EEVEE"
    r.resolution_x, r.resolution_y = 1600, 1000
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("W")
    scene.world = world
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.01, 0.01, 0.012, 1)
    for name, loc, e, size in [("Key", (0.3, -1.6, 2.2), 260, 1.6), ("Fill", (-1.8, -0.6, 1.0), 60, 1.2), ("Rim", (0.0, 1.6, 1.2), 120, 1.5)]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy, ld.size = e, size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    # put a few parts on the booth so the render shows them in place
    def place(name, x, y, z):
        src = bpy.data.objects[name]
        ob = src.copy()
        ob.data = src.data
        scene.collection.objects.link(ob)
        ob.parent = None
        ob.location = (x, y, z)
        return ob
    u = place("Body_AIO", 0, 0, 0)
    u.scale = (AIO_SCALE,) * 3
    for sx in (-1, 1):
        for nm in ("Jog_Housing", "Jog_Platter"):
            j_ = place(nm, sx * 0.25 * AIO_SCALE, 0.0, top_h(0, *UNITS["AIO"]) * AIO_SCALE)
            j_.scale = (0.8 * AIO_SCALE,) * 3
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 40
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for view, loc, tgt in [("hero", (0.0, -2.3, 1.45), (0, -0.05, -0.05)), ("close", (-0.25, -0.85, 0.6), (-0.2, 0.02, 0.04)), ("front", (0.0, -2.6, 0.05), (0, -0.2, -0.35))]:
        cam.location = loc
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        r.filepath = str(out / f"{view}.png")
        bpy.ops.render.render(write_still=True)
    report["renders"] = str(out)

print("CONSOLE_REPORT " + json.dumps(report))
