"""Build the AE59120-2 from the same-SKU dimensions and detail photos, with dimensions in mm."""
import math
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

OUTPUT = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
OUTPUT.mkdir(parents=True, exist_ok=True)
KIT = '--kit' in sys.argv
NAME = 'arrow-ae59120-2-v2' + ('-kit' if KIT else '')
# Stable names preserve the identity of parts carried over from the first mesh.
IDENTITY = 'arrow-ae59120-2-v1:'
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
cup = finish('smoke-tinted trap cup', (.16, .17, .18), .16, .17, .35)
overflow_seal = finish('blue overflow gasket', (.025, .28, .35), .45)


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
    obj['furnishStablePart'] = IDENTITY + name
    obj.data.materials.append(material)
    for face in data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return obj


def rings(name, frames, material, *, sides=32, closed=False, radial=(1, 0, 0)):
    vertices = []
    for frame in frames:
        center, axis, radius = frame[:3]
        gain = frame[3] if len(frame) > 3 else 0
        x = Vector(radial)
        y = axis.cross(x).normalized()
        x = y.cross(axis).normalized()
        for i in range(sides):
            angle = math.tau * i / sides
            rib = max(0, (math.cos(12 * angle) - .02) / .98)
            offset = math.cos(angle) * x + math.sin(angle) * y
            vertices.append(point(*(center + (radius + rib * gain) * offset)))
    count = len(frames)
    faces = [(j*sides+i, j*sides+(i+1)%sides, ((j+1)%count)*sides+(i+1)%sides, ((j+1)%count)*sides+i)
             for j in range(count if closed else count-1) for i in range(sides)]
    if not closed:
        faces.extend([tuple(reversed(range(sides))), tuple(range((count-1)*sides, count*sides))])
    return mesh(name, vertices, faces, material)


def profile(name, origin, axis, points, material, *, closed=False, sides=32):
    direction = Vector(axis).normalized()
    radial = (0, 0, 1) if abs(direction.x) > .9 else (1, 0, 0)
    frames = [(Vector(origin) + direction * length, direction, radius, *gain) for length, radius, *gain in points]
    return rings(name, frames, material, sides=sides, closed=closed, radial=radial)


def union(name, origin, axis, bore, crest, length):
    # The nut is open through its bore. Twelve external grips share its mesh.
    return profile(name, origin, axis, [
        (0, bore), (0, crest-2), (2, crest, 2.2), (length-2, crest, 2.2),
        (length, crest-2), (length, bore)
    ], gray, sides=48, closed=True)


def hollow(name, frames, wall, material, *, sides=32, radial=(1, 0, 0)):
    inner = [(pos, axis, r-wall) for pos, axis, r in reversed(frames)]
    return rings(name, frames+inner, material, sides=sides, closed=True, radial=radial)


def cubic(control, stations):
    a, b, c, d = map(Vector, control)
    for i in range(stations+1):
        t = i/stations
        u = 1-t
        yield t, u**3*a + 3*u*u*t*b + 3*u*t*t*c + t**3*d, (u*u*(b-a) + 2*u*t*(c-b) + t*t*(d-c)).normalized()


def hose(name, control, radius, ribs, *, radial=(1, 0, 0)):
    frames = []
    for t, center, tangent in cubic(control, ribs*4):
        depth = 1.35 * (1-math.cos(math.tau*t*ribs))/2
        frames.append((center, tangent, radius-depth))
    return hollow(name, frames, 2.5, dark, sides=16, radial=radial)


vertical, rear, front = (0, 1, 0), (0, 0, -1), (0, 0, 1)
trap_z = -126
profile('top-flange', (0, SEAT, 0), vertical,
        [(0, 51), (0, 54.3), (1, 55), (3, 54.3), (3, 49), (1, 49)], steel, closed=True)
profile('top-strainer', (0, SEAT, 0), vertical,
        [(-4, 46), (-2, 48.5), (1, 48.5), (2, 46), (2.5, 12), (6, 9), (7, 7)], steel)
profile('seat-gasket', (0, SEAT, 0), vertical,
        [(-7, 53), (-6, 54), (-1, 54), (0, 53), (0, 48), (-7, 48)], rubber, closed=True)
profile('basket-housing', (0, SEAT, 0), vertical,
        [(-99, 28), (-96, 40), (-90, 47), (-82, 49), (-12, 50), (-10, 53), (-7, 53),
         (-7, 49), (-83, 45), (-92, 38), (-95, 28)], gray)
profile('side-branch', (0, 265, -32), rear,
        [(0, 27), (15, 28.5), (39, 27), (50, 29), (50, 24), (0, 24)], gray, closed=True)
union('basket-union', (0, 265, -70), rear, 28, 35, 15)
elbow = [(center, tangent, 30-3*t) for t, center, tangent in
         cubic([(0, 265, -78), (0, 265, -111), (0, 248, trap_z), (0, 216, trap_z)], 18)]
hollow('trap-inlet', elbow, 4, gray)
union('trap-union', (0, 204, trap_z), vertical, 25, 31, 16)
profile('trap-body', (0, 0, trap_z), vertical,
        [(150, 36), (153, 39), (179, 39), (187, 37), (193, 30), (215, 25.5),
         (215, 21), (193, 23), (183, 33), (152, 33), (150, 34)], gray, closed=True)
profile('trap-seal', (0, 0, trap_z), vertical,
        [(148, 37), (149, 40), (152, 40), (153, 37), (151, 34), (148, 34)], rubber, closed=True)
profile('trap-cup', (0, 0, trap_z), vertical,
        [(96.5, 14), (98, 25), (105, 32), (115, 36), (132, 38), (151, 38),
         (151, 35), (132, 35), (115, 33), (108, 29), (101, 22), (100, 14)], cup)
profile('trap-inner', (0, 0, trap_z), vertical,
        [(111, 18), (114, 22), (151, 22), (171, 23), (171, 19), (111, 18.5)], gray, closed=True)

# The two upper branches are at different ports of the inlet elbow.
overflow_origin = Vector((0, 252, -135))
overflow_axis = Vector((0, .57, -.82)).normalized()
profile('overflow-union', overflow_origin, overflow_axis,
        [(0, 15), (16, 15.5), (23, 14), (39, 14), (39, 10), (0, 10)], gray, closed=True)
aux_origin = (-20, 244, -119)
profile('auxiliary-port', aux_origin, (-1, 0, 0),
        [(0, 16), (10, 15.5), (26, 11.5), (32, 11.5), (32, 9.5), (0, 9.5)], gray, closed=True)
profile('auxiliary-cap', aux_origin, (-1, 0, 0),
        [(28, 12.5), (33, 12.5), (35, 11.2), (35.6, 2)], gray)

# The lower swivel is depicted facing sideways in the cabinet. The separate
# kit view gives the hoses the merchandising pose in the reference drawing.
outlet_axis = front if KIT else (1, 0, 0)
outlet_origin = (0, 174, trap_z)
outlet_radial = (1, 0, 0) if KIT else (0, 0, 1)
profile('outlet-neck', outlet_origin, outlet_axis,
        [(22, 26), (39, 27), (44, 28), (69, 25), (69, 20), (22, 21)], gray, closed=True)
union('outlet-union', Vector(outlet_origin)+Vector(outlet_axis)*40, outlet_axis, 26, 34, 16)


def tail(origin):
    # Two nominal pipe interfaces on one stepped end, kept hollow.
    return profile('outlet-tail', origin, vertical,
                   [(0, 15.8), (3, 17), (8, 20), (17, 20), (17, 24.6), (20, 25),
                    (36, 25), (36, 21), (40, 21), (40, 15), (0, 13)], gray, closed=True)


if KIT:
    hose('outlet-bellows', [(0, 174, -59), (0, 174, 110), (0, 35, 136), (0, -62, 136)], 22, 40)
    profile('outlet-smooth', (0, 0, 136), vertical,
            [(-106, 20), (-60, 20), (-60, 16), (-106, 16)], gray, closed=True)
    hose('outlet-lower-bellows', [(0, -104, 136), (0, -125, 136), (0, -152, 136), (0, -172, 136)], 21, 15)
    profile('outlet-adapter-neck', (0, 0, 136), vertical,
            [(-202, 21), (-171, 20), (-171, 16), (-202, 16)], gray, closed=True)
    tail((0, -239, 136))
    inlet = overflow_origin + 37*overflow_axis
    hose('overflow-bellows', [inlet, (0, 314, -223), (0, 380, -238), (0, 429, -238)], 11.8, 32)
    profile('overflow-smooth', (0, 0, -238), vertical,
            [(426, 11), (452, 11), (452, 8), (426, 8)], gray, closed=True)
    hose('overflow-upper-bellows', [(0, 450, -238), (0, 499, -238), (0, 540, -238), (0, 569, -238)], 11.8, 22)
    profile('overflow-stem', (0, 0, -238), vertical, [(567, 10), (620, 11), (620, 8), (567, 8)], gray, closed=True)

    def rectangle(name, planes, finish, closed=False):
        vertices = [point(-238-z, y+height/2*dy, -238+x*width/2) for z, y, width, height in planes
                    for x, dy in [(-1,-1), (1,-1), (1,1), (-1,1)]]
        count = len(planes)
        faces = [(4*j+i, 4*j+(i+1)%4, 4*((j+1)%count)+(i+1)%4, 4*((j+1)%count)+i)
                 for j in range(count if closed else count-1) for i in range(4)]
        if not closed:
            faces.extend([(3,2,1,0), tuple(range(4*(count-1), 4*count))])
        return mesh(name, vertices, faces, finish)
    rectangle('overflow-head', [(-251, 634, 49, 33), (-243, 635, 49, 36), (-227, 635, 48, 34)], gray)
    rectangle('overflow-head-gasket', [(-226, 636, 49, 35), (-222, 636, 49, 35),
                                      (-222, 636, 38, 26), (-226, 636, 38, 26)], overflow_seal, True)
else:
    hose('outlet-bellows', [(67, 174, trap_z), (159, 174, trap_z), (176, 101, trap_z), (176, 39, trap_z)],
         22, 29, radial=outlet_radial)
    tail((176, 0, trap_z))

bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / (NAME + '.blend')))
bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (NAME + '.glb')), export_extras=True)

if '--render' in sys.argv:
    def photo(name, location, target):
        bpy.ops.object.camera_add(location=point(*location))
        camera = bpy.context.object
        camera.rotation_euler = (Vector(point(*target)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = 1.05 if KIT else .475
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
    if KIT:
        photo('kit-side', (-1200, 320, -30), (0, 208, -48))
    else:
        photo('product-side', (-600, 270, 10), (0, 173, -19))
        photo('product-three-quarter', (-480, 410, 260), (0, 173, -19))
        photo('product-under', (490, 158, 315), (55, 170, -65))
