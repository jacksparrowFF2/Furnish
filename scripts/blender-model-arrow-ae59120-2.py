"""Build the AE59120-2 from the archived product photo, with dimensions in mm."""
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

OUTPUT = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
OUTPUT.mkdir(parents=True, exist_ok=True)
NAME = 'arrow-ae59120-2-v1'
if (OUTPUT / (NAME + '.blend')).exists() or (OUTPUT / (NAME + '.glb')).exists():
    raise RuntimeError('Use an empty authoring directory')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
# Furnish local coordinates are X, up, front. The rim seat is at height 340.
SEAT = 340


def point(x, y, z):
    return x / 1000, -z / 1000, y / 1000


def finish(name, rgb, roughness, metalness=0, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = (*rgb, 1)
    node.inputs['Roughness'].default_value = roughness
    node.inputs['Metallic'].default_value = metalness
    node.inputs['Alpha'].default_value = alpha
    mat.diffuse_color = (*rgb, 1)
    return mat


steel = finish('stainless steel', (.58, .60, .62), .25, .82)
gray = finish('charcoal PVC', (.13, .145, .16), .31)
dark = finish('dark corrugated PVC', (.065, .072, .08), .36)
rubber = finish('gasket rubber', (.027, .030, .033), .76)
cup = finish('smoke-tinted trap cup', (.085, .091, .096), .19, .25, .35)


def mesh(name, vertices, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    topology = bmesh.new()
    topology.from_mesh(data)
    bmesh.ops.recalc_face_normals(topology, faces=topology.faces)
    topology.to_mesh(data)
    topology.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj['furnishStablePart'] = NAME + ':' + name
    obj.data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


def rings(name, frames, material, *, sides=32, closed=False):
    vertices = []
    for center, axis, radius in frames:
        y = axis.cross(Vector((1, 0, 0)))
        for i in range(sides):
            angle = 2 * math.pi * i / sides
            offset = Vector((math.cos(angle), 0, 0)) + math.sin(angle) * y
            vertices.append(point(*(center + radius * offset)))
    count = len(frames)
    faces = [(j*sides+i, j*sides+(i+1)%sides, ((j+1)%count)*sides+(i+1)%sides, ((j+1)%count)*sides+i)
             for j in range(count if closed else count-1) for i in range(sides)]
    if not closed:
        faces.extend([tuple(reversed(range(sides))), tuple(range((count-1)*sides, count*sides))])
    return mesh(name, vertices, faces, material)


def profile(name, origin, axis, points, material, *, closed=False, sides=32):
    direction = Vector(axis).normalized()
    frames = [(Vector(origin) + direction*length, direction, radius) for length, radius in points]
    return rings(name, frames, material, sides=sides, closed=closed)


vertical, rear, front = (0, 1, 0), (0, 0, -1), (0, 0, 1)
profile('top-flange', (0, SEAT, 0), vertical,
        [(0, 51), (0, 54.3), (1, 55), (3, 54.3), (3, 49), (1, 49)], steel, closed=True)
profile('top-strainer', (0, SEAT, 0), vertical,
        [(-4, 46), (-2, 48.5), (1, 48.5), (2, 46), (2.5, 12), (6, 9), (7, 7)], steel)
profile('seat-gasket', (0, SEAT, 0), vertical,
        [(-7, 53), (-6, 54), (-1, 54), (0, 53), (0, 48), (-7, 48)], rubber, closed=True)
profile('basket-housing', (0, SEAT, 0), vertical,
        [(-93, 29), (-89, 42), (-84, 47), (-69, 50), (-12, 50), (-10, 53), (-7, 53)], gray)
profile('side-branch', (0, 271, -22), rear,
        [(0, 28), (43, 27), (51, 29), (72, 29)], gray)
profile('basket-union', (0, 271, -71), rear,
        [(0, 31), (2, 34), (12, 34), (14, 31)], gray, sides=16)
profile('trap-inlet', (0, 0, -105), vertical,
        [(186, 24), (194, 26), (226, 23), (241, 26), (267, 35), (293, 28), (297, 22)], gray)
profile('trap-union', (0, 0, -105), vertical,
        [(208, 26), (211, 32), (226, 32), (229, 27)], gray, sides=16)
profile('trap-body', (0, 0, -105), vertical,
        [(151, 36), (154, 39), (183, 39), (190, 37), (194, 28)], gray)
profile('trap-seal', (0, 0, -105), vertical,
        [(149, 37), (150, 40), (154, 40), (155, 38)], rubber)
profile('trap-cup', (0, 0, -105), vertical,
        [(100, 14), (102, 25), (108, 32), (117, 36), (134, 38), (151, 38),
         (151, 35), (134, 35), (117, 33), (109, 29), (104, 21), (104, 14)], cup)
profile('trap-inner', (0, 0, -105), vertical, [(116, 15), (119, 23), (140, 23), (152, 28)], gray)
profile('outlet-union', (0, 173, -82), front,
        [(0, 27), (13, 27), (14, 36), (29, 36), (31, 30), (34, 27), (70, 25)], gray, sides=16)
profile('overflow-union', (0, 267, -118), (0, .53, -.85),
        [(0, 17), (10, 18), (24, 14), (37, 14)], gray)


def flex(name, control, nominal, stations, periods):
    a, b, c, d = map(Vector, control)
    frames = []
    for index in range(stations + 1):
        t = index / stations
        u = 1 - t
        center = u**3*a + 3*u*u*t*b + 3*u*t*t*c + t**3*d
        tangent = (u*u*(b-a) + 2*u*t*(c-b) + t*t*(d-c)).normalized()
        groove = (1-math.cos(2*math.pi*t*periods))/2
        frames.append((center, tangent, nominal - 1.35*groove))
    return rings(name, frames, dark, sides=16)


flex('outlet-bellows', [(0, 173, -14), (0, 173, 99), (0, 82, 136), (0, 24, 136)], 25, 112, 28)
profile('outlet-tail', (0, 0, 136), vertical, [(0, 24.5), (2, 25), (25, 25), (25, 21), (0, 21)], gray, closed=True)
flex('overflow-bellows', [(0, 286, -148), (0, 299, -172), (0, 311, -191), (0, 331, -196)],
     13.5, 48, 12)

bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / (NAME + '.blend')))
bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (NAME + '.glb')), export_extras=True)

if '--render' in sys.argv:
    def photo(name, location, target):
        bpy.ops.object.camera_add(location=point(*location))
        camera = bpy.context.object
        camera.rotation_euler = (Vector(point(*target)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = .475
        scene.camera = camera
        scene.render.filepath = str(OUTPUT / (name + '.png'))
        bpy.ops.render.render(write_still=True)

    # Render the exact source meshes exported above, with no scenery in the GLB.
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new('neutral studio')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .35
    for location, watts, size in [((330, 500, -280), 2.5, .32), ((-300, 270, 200), 1.9, .30), ((140, 470, 300), 2.1, .23)]:
        bpy.ops.object.light_add(type='AREA', location=point(*location))
        light = bpy.context.object
        light.rotation_euler = (Vector(point(0, 170, 0))-light.location).to_track_quat('-Z', 'Y').to_euler()
        light.data.energy = watts
        light.data.shape = 'DISK'
        light.data.size = size
    photo('product-side', (-600, 270, 10), (0, 173, -19))
    photo('product-three-quarter', (-480, 410, 260), (0, 173, -19))
