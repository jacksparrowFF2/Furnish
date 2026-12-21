"""Xiaomi XMZHP02LM from measured envelope and visible exterior references."""
import argparse
import json
import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = pathlib.Path(__file__).resolve().parent
PROFILE = 'panel-xiaomi-screen'
parser = argparse.ArgumentParser()
parser.add_argument('output', type=pathlib.Path)
parser.add_argument('--preflight-contract', required=True)
parser.add_argument('--result', type=pathlib.Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
out = args.output
out.mkdir(parents=True, exist_ok=True)
blend = out / (PROFILE + '-v1.blend')
glb = blend.with_suffix('.glb')
if blend.exists() or glb.exists():
    raise ValueError('Use a new authoring directory')

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def material(name, hex_rgb, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    rgb = [int(hex_rgb[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    bsdf.inputs['Base Color'].default_value = tuple(
        v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb
    ) + (1,)
    bsdf.inputs['Roughness'].default_value = roughness
    return m


def ring(x, y, w, h, radii):
    corners = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    points = []
    for corner, ((sx, sy), radius) in enumerate(zip(corners, radii)):
        cx, cy = x + sx * (w / 2 - radius), y + sy * (h / 2 - radius)
        for step in range(9):
            a = (corner + step / 8) * math.pi / 2
            points.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
    return points


def loft(name, x, y, w, h, radii, levels):
    vertices = [
        (px / 1000, -z / 1000, py / 1000)
        for z, inset in levels
        for px, py in ring(x, y, w - 2 * inset, h - 2 * inset,
                           [max(.025, r - inset) for r in radii])
    ]
    n = len(vertices) // len(levels)
    last = (len(levels) - 1) * n
    faces = [tuple(reversed(range(n))), tuple(range(last, last + n))]
    for a in range(0, last, n):
        faces.extend((a + i, a + (i + 1) % n, a + n + (i + 1) % n, a + n + i)
                     for i in range(n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def capsule(name, x, y, w, h, back, front):
    # Leave a small straight segment at the ends to avoid coincident ring vertices.
    radius = w * .47
    return loft(name, x, y, w, h, [radius] * 4, [(back, 0), (front, 0)])


def recess(obj, cutter):
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('Blind recess', 'BOOLEAN')
    modifier.operation = 'DIFFERENCE'
    modifier.solver = 'EXACT'
    modifier.object = cutter
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def finish(obj, surface):
    obj.data.materials.clear()
    obj.data.materials.append(surface)
    obj['furnishStablePart'] = PROFILE + '-v1:' + obj.name
    obj['furnishRecolor'] = False
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=1e-9)
    bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
    bmesh.ops.recalc_face_normals(mesh, faces=list(mesh.faces))
    for face in mesh.faces:
        face.material_index = 0
    if not all(edge.is_manifold for edge in mesh.edges) or any(
            face.calc_area() < 1e-15 for face in mesh.faces):
        raise ValueError('Open or degenerate mesh: ' + obj.name)
    mesh.to_mesh(obj.data)
    mesh.free()


white = material('Warm white satin PC', 'ecece9', .36)
rim = material('Edge return', 'c4c6c9', .33)
glass = material('White printed cover', 'fafaf8', .16)
black = material('Acoustic fabric', '20242c', .68)
oled = material('Midnight display', '050925', .105)
ink = material('Clock', 'faffff', .31)


def plate(name, x, y, w, h, radius, back, front, mat):
    obj = loft(name, x, y, w, h, [radius] * 4, [(back, 0), (front, 0)])
    finish(obj, mat)


plate('base', 0, 43, 84.8, 84.8, 2, -6.2, -5.6, rim)
case = loft('housing', 0, 43, 86, 86, [2.1]*4,
            [(-5.6, .48), (-5.35, .12), (-5.1, 0), (4.55, 0), (4.8, .22)])
for i in range(3):
    y = 60.6 + 6.7*i
    recess(case, loft('tool', -42.7, y, 2.8, 5.9, [.32]*4, [(-1.25, 0), (.6, 0)]))
    plate('speaker-'+str(i), -41.5, y, .34, 5.78, .12, -1.22, .57, black)
finish(case, white)
plate('gasket', 0, 43, 85.2, 85.2, 1.95, 4.8, 5, rim)
face = loft('bezel', 0, 43, 85.9, 85.9, [2.1]*4,
            [(5, .22), (5.16, 0), (5.84, 0), (6.04, .09), (6.2, .32)])
recess(face, loft('window', 0, 43.5, 69.3, 69.3, [1.45]*4, [(5.35, 0), (7, 0)]))
for x, side in [(-27, 'left'), (27, 'right')]:
    recess(face, capsule('tool', x, 4.72, .96, 1, 5.25, 7))
    plate(side+'-mic', x, 4.72, .9, .94, .44, 5.25, 5.86, black)
finish(face, glass)
plate('screen', 0, 43.5, 69.24, 69.24, 1.42, 5.35, 5.91, oled)

# Layered, clipped corner waves. Clock is a static raised inlay.
for j, color in enumerate(['0b1439', '162762', '164ab0']):
    wave = material('Cobalt '+str(j), color, .26)
    for i, (sx, sy) in enumerate([(-1,-1),(1,-1),(-1,1),(1,1)]):
        w = 20 - j*3 - (3 if sy > 0 else 0)
        h = 17 - j*3 - (5 if sy > 0 else 0)
        radii = [1.32]*4
        radii[[(-1,-1),(1,-1),(1,1),(-1,1)].index((sx, sy))] = h-1.52
        finish(loft(f'wave-{j}-{i}', sx*(34.5-w/2), 43.5+sy*(34.5-h/2),
                    w, h, radii, [(5.91+j*.045, 0), (5.955+j*.045, 0)]), wave)
def six(x, y):
    # A continuous upper hook and a lower bowl with its own rounded shoulder.
    contour = [(-6.1, -6.8)]

    def curve(a, b, end):
        start = contour[-1]
        for step in range(1, 13):
            t = step / 12
            u = 1 - t
            contour.append(tuple(u**3*start[k] + 3*u*u*t*a[k] +
                                 3*u*t*t*b[k] + t**3*end[k] for k in (0, 1)))

    contour.append((-6.1, 6.4))
    curve((-6.1, 15.4), (5.8, 15.5), (5.8, 7.0))
    contour.append((2.65, 7.0))
    curve((2.65, 11.35), (-2.8, 11.35), (-2.8, 6.35))
    contour.append((-2.8, 1.25))
    curve((.45, 4.7), (6.1, 2.9), (6.1, -2.9))
    contour.append((6.1, -6.8))
    curve((6.1, -15.33), (-6.1, -15.33), contour[0])
    contour.pop()
    n = len(contour)
    vertices = [((x+px)/1000, -z/1000, (y+py)/1000)
                for z in (5.91, 6.08) for px, py in contour]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    faces.extend((i, i+n, (i+1)%n+n, (i+1)%n) for i in range(n))
    mesh = bpy.data.meshes.new('digit-6')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('digit-6', mesh)
    scene.collection.objects.link(obj)
    recess(obj, capsule('tool', x, y-5.15, 5.6, 9.5, 5.5, 6.35))
    finish(obj, ink)


for digit, x in [('0', -23.5), ('8', -9.3)]:
    shape = loft('digit-'+digit, x, 43.5, 12.2, 26.4, [6]*4, [(5.91, 0), (6.08, 0)])
    if digit == '0':
        recess(shape, capsule('tool', x, 43.5, 5.6, 20, 5.5, 6.35))
    else:
        for y in [37.7, 49.3]:
            recess(shape, capsule('tool', x, y, 5.6, 8.6, 5.5, 6.35))
    finish(shape, ink)
six(22.8, 43.5)
plate('digit-1', 10, 43.5, 3.35, 26.4, .2, 5.91, 6.08, ink)
plate('flag', 7.15, 55.15, 2.35, 3.1, .12, 5.91, 6.08, ink)
for i in range(2):
    plate('dot-'+str(i), 1, 38.5+i*10, 3.6, 4.4, 1.78, 5.91, 6.08, ink)

sys.path.insert(0, str(ROOT / 'lib'))
from blender_asset_preflight import from_args

preflight = from_args(scene)
bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', export_extras=True,
                          export_cameras=False, export_lights=False)

# Fixed studio views for the whole silhouette and a lower-edge structure detail.
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.world.use_nodes = True
background = scene.world.node_tree.nodes.get('Background')
background.inputs['Color'].default_value = (.23, .25, .28, 1)
background.inputs['Strength'].default_value = .5
scene.view_settings.view_transform = 'AgX'


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat('-Z', 'Y').to_euler()


for loc, size, energy in [((-.09, -.15, .21), .12, 3.0), ((.075, -.13, -.085), .095, .35)]:
    bpy.ops.object.light_add(type='AREA', location=loc)
    light = bpy.context.object
    light.data.size, light.data.energy = size, energy
    aim(light, (0, 0, .043))

bpy.ops.object.camera_add()
camera = bpy.context.object
scene.camera = camera
camera.data.type = 'ORTHO'
camera.data.clip_start = .002
inspection_mat = material('Inspection clay', 'aaa9a8', .58)


def render(name, position, target, scale, clay):
    camera.location = position
    aim(camera, target)
    camera.data.ortho_scale = scale
    scene.view_layers[0].material_override = inspection_mat if clay else None
    scene.render.filepath = str(out / (name + '.png'))
    bpy.ops.render.render(write_still=True)


front = ((0, -.23, .043), (0, 0, .043), .108)
oblique = ((-.22, -.105, .058), (0, 0, .043), .112)
detail = ((-.18, -.085, .085), (-.04, 0, .067), .045)
render('clay-front', *front, True)
render('clay-oblique', *oblique, True)
render('clay-detail', *detail, True)
render('front', *front, False)
render('detail', *detail, False)
render('oblique', *oblique, False)
bpy.ops.wm.save_as_mainfile(filepath=str(blend))
args.result.write_text(json.dumps({'passed': True, 'profile': PROFILE,
                                  'parts': preflight['parts'], 'version': bpy.app.version_string}),
                       encoding='utf-8')
