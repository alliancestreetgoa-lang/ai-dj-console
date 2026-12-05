# Turns Bebas Neue (SIL Open Font Licence 1.1) into a three.js typeface file for the 3D lettering.
# Run: blender --background --python tools/make_font.py -- <font.ttf> <out.json>
import bpy, sys, json
args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
font = bpy.data.fonts.load(src)
CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-.·!/'"
U = 1000.0
glyphs = {}
dg = bpy.context.evaluated_depsgraph_get()
for ch in CHARS:
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = ch
    cu.font = font
    cu.size = 1.0
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    curve = ob.evaluated_get(dg).to_curve(dg)
    cmds = []
    xs = []
    for sp in curve.splines:
        pts = sp.bezier_points
        if len(pts) < 2:
            continue
        for p in pts:
            xs.append(p.co.x)
        cmds.append(('m', pts[0].co.x, pts[0].co.y))
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            if i == n - 1 and not sp.use_cyclic_u:
                break
            straight = (a.handle_right - a.co).length < 1e-6 and (b.handle_left - b.co).length < 1e-6
            if a.handle_right_type == 'VECTOR' and b.handle_left_type == 'VECTOR' or straight:
                cmds.append(('l', b.co.x, b.co.y))
            else:
                cmds.append(('b', b.co.x, b.co.y, a.handle_right.x, a.handle_right.y, b.handle_left.x, b.handle_left.y))
    ob.to_curve_clear()
    xmin = min(xs) if xs else 0
    xmax = max(xs) if xs else 0.25
    bear = 0.035
    shift = bear - xmin
    parts = []
    for c in cmds:
        vals = list(c[1:])
        for k in range(0, len(vals), 2):
            vals[k] += shift
        parts.append(c[0] + ' ' + ' '.join(str(round(v * U)) for v in vals))
    glyphs[ch] = {'ha': round((xmax - xmin + 2 * bear) * U), 'x_min': round(bear * U), 'x_max': round((xmax - xmin + bear) * U), 'o': ' '.join(parts)}
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
glyphs[' '] = {'ha': 260, 'x_min': 0, 'x_max': 0, 'o': ''}
data = {'glyphs': glyphs, 'familyName': 'Bebas Neue', 'ascender': 900, 'descender': -100, 'underlinePosition': -100, 'underlineThickness': 50,
        'boundingBox': {'yMin': -100, 'xMin': 0, 'yMax': 900, 'xMax': 1000}, 'resolution': 1000,
        'original_font_information': {'copyright': 'Copyright 2019 The Bebas Neue Project Authors (https://github.com/dharmatype/Bebas-Neue)', 'licence_description': 'SIL Open Font License, Version 1.1'}}
json.dump(data, open(out, 'w'), separators=(',', ':'))
print('GLYPHS', len(glyphs), 'cmds sample A:', glyphs['A']['o'][:120])
