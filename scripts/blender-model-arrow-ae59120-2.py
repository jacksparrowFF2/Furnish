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
NAME = 'arrow-ae59120-2-v5' + ('-kit' if KIT else '')
# Stable names preserve the identity of parts carried over from the first mesh.
IDENTITY = 'arrow-ae59120-2-v1:'
if (OUTPUT / (NAME + '.blend')).exists() or (OUTPUT / (NAME + '.glb')).exists():
    raise RuntimeError('Use an empty authoring directory')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
# Furnish local coordinates are X, up, front. The authored seat is 340 before rebasing.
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
gray = finish('charcoal PVC', (.205, .22, .245), .29)
dark = finish('dark corrugated PVC', (.105, .115, .13), .39)
rubber = finish('gasket rubber', (.027, .030, .033), .76)
cup = finish('smoke-tinted trap cup', (.32, .34, .37), .18, .1, .35)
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


def rings(name, frames, material, *, sides=48, closed=False, radial=(1, 0, 0)):
    vertices = []
    for frame in frames:
        center, axis, radius = frame[:3]
        gain = frame[3] if len(frame) > 3 else 0
        x = Vector(radial) if not vertices else x
        y = axis.cross(x).normalized()
        x = y.cross(axis).normalized()
        for i in range(sides):
            angle = math.tau * i / sides
            rib = min(1, max(0, (math.cos(10 * angle) - .38) * 3))
            offset = math.cos(angle) * x + math.sin(angle) * y
            vertices.append(point(*(center + (radius + rib * gain) * offset)))
    count = len(frames)
    faces = [(j*sides+i, j*sides+(i+1)%sides, ((j+1)%count)*sides+(i+1)%sides, ((j+1)%count)*sides+i)
             for j in range(count if closed else count-1) for i in range(sides)]
    if not closed:
        faces.extend([tuple(reversed(range(sides))), tuple(range((count-1)*sides, count*sides))])
    return mesh(name, vertices, faces, material)


def profile(name, origin, axis, points, material, *, closed=False, sides=48):
    direction = Vector(axis).normalized()
    radial = (0, 0, 1) if abs(direction.x) > .9 else (1, 0, 0)
    frames = [(Vector(origin) + direction * length, direction, radius, *gain) for length, radius, *gain in points]
    return rings(name, frames, material, sides=sides, closed=closed, radial=radial)


def union(name, origin, axis, bore, crest, length):
    # Open bore, separate compression washer and ten rounded grip lands.
    profile(name+'-washer', origin, axis,
            [(-1, bore-1), (-1, crest-4), (.6, crest-4), (.6, bore-1)], rubber, closed=True)
    return profile(name, origin, axis, [
        (0, bore), (0, crest-1.5), (.7, crest), (1.7, crest), (2, crest-1),
        (2.6, crest-1, 2.2), (length-2.6, crest-1, 2.2), (length-2, crest-1),
        (length-1.6, crest), (length-.6, crest), (length, crest-1), (length, bore)
    ], gray, sides=100, closed=True)


def hollow(name, frames, wall, material, *, sides=48, radial=(1, 0, 0)):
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
    for t, center, tangent in cubic(control, ribs*6):
        depth = 1.85 * (1-math.cos(math.tau*t*ribs))/2
        frames.append((center, tangent, radius-depth))
    return hollow(name, frames, 2.5, dark, sides=24, radial=radial)


vertical, rear, front = (0, 1, 0), (0, 0, -1), (0, 0, 1)
# The product drawing gives vertical drop but no horizontal offset.
# The installed side view shows ~230 px between axes for a ~320 px drop.
trap_z = -175
profile('top-flange', (0, SEAT, 0), vertical,
        [(0, 49), (0, 54.3), (.35, 54.9), (1, 55), (2.4, 54.8), (3, 54.3), (3, 50), (2, 49), (1, 49)], steel, closed=True)
profile('top-strainer', (0, SEAT, 0), vertical,
        [(-4, 46), (-2, 48.5), (1, 48.5), (2, 46), (2.3, 40), (2.7, 28), (3, 16), (4, 13), (6, 10), (7, 7)], steel)
profile('seat-gasket', (0, SEAT, 0), vertical,
        [(-7, 53), (-6, 54), (-1, 54), (0, 53), (0, 48), (-7, 48)], rubber, closed=True)
profile('basket-housing', (0, SEAT, 0), vertical,
        [(-99, 21), (-98, 31), (-96, 39), (-94, 42), (-90, 44), (-85, 44.5),
         (-13, 46), (-12, 49), (-11, 52), (-10, 53), (-7, 53),
         (-7, 43), (-85, 41.5), (-90, 40), (-94, 34), (-96, 21)], gray, sides=80)
profile('basket-lock', (0, SEAT, 0), vertical,
        [(-13, 46), (-12, 52), (-11, 53), (-9, 53), (-8, 52), (-8, 46)], steel, closed=True)
profile('basket-seat-ring', (0, SEAT, 0), vertical,
        [(-8, 48), (-8, 53.6), (-7, 53.6), (-7, 48)], rubber, closed=True)
profile('side-branch', (0, 265, -32), rear,
        [(0, 25), (18, 26), (19, 27), (68, 27), (70, 29), (76, 29), (77, 27), (90, 27), (90, 22), (0, 22)], gray, closed=True)
union('basket-union', (0, 265, -105), rear, 28, 32, 16)
elbow = [(center, tangent, 28-3*t) for t, center, tangent in
         cubic([(0, 265, -120), (0, 265, -164), (0, 246, trap_z), (0, 216, trap_z)], 28)]
hollow('trap-inlet', elbow, 4, gray)
union('trap-union', (0, 203, trap_z), vertical, 25, 32, 18)
profile('trap-body', (0, 0, trap_z), vertical,
        [(150, 36), (152, 38), (154, 38), (155, 36), (183, 36), (186, 35),
         (189, 32), (192, 25), (194, 23), (204, 23), (205, 25), (214, 25),
         (214, 20), (193, 20), (184, 32), (154, 32), (150, 33)], gray, closed=True)
profile('trap-seal', (0, 0, trap_z), vertical,
        [(148, 37), (149, 40), (152, 40), (153, 37), (151, 34), (148, 34)], rubber, closed=True)
profile('trap-cup', (0, 0, trap_z), vertical,
        [(96.5, 15), (97, 22), (99, 27), (102, 30), (107, 33), (114, 35), (137, 36),
         (138, 36.8), (146, 36.8), (148, 38), (150, 38), (150, 33), (137, 33),
         (114, 32), (108, 30), (103, 26), (100, 20), (99.5, 15)], cup, sides=80)
profile('trap-collar', (0, 0, trap_z), vertical,
        [(143, 36), (143, 37.5), (146, 38), (148, 38), (148, 36)], gray, closed=True)
profile('trap-inner-seal', (0, 0, trap_z), vertical,
        [(139, 31), (140, 33), (142, 33), (143, 31)], rubber, closed=True)
thread = [(131, 28), (131, 30)]
for i in range(4):
    y = 132 + 3*i
    thread.extend([(y, 30), (y+.8, 32), (y+1.6, 32), (y+2, 30)])
profile('trap-thread', (0, 0, trap_z), vertical, thread+[(150, 30), (150, 28)], gray, closed=True)
profile('trap-inner', (0, 0, trap_z), vertical,
        [(113, 16), (113, 18), (115, 18), (149, 19), (171, 23), (171, 19), (149, 16)], gray, closed=True)

# The two upper branches are at different ports of the inlet elbow.
overflow_origin = Vector((0, 252, trap_z-9) if KIT else (-16, 264, trap_z+39))
overflow_axis = Vector((0, .57, -.82) if KIT else (-.75, .48, .46)).normalized()
profile('overflow-union', overflow_origin, overflow_axis,
        [(0, 15), (16, 15.5), (23, 14), (39, 14), (39, 10), (0, 10)], gray, closed=True)
aux_origin = (20, 244, trap_z+7)
profile('auxiliary-port', aux_origin, (1, 0, 0),
        [(0, 16), (10, 15.5), (26, 11.5), (32, 11.5), (32, 9.5), (0, 9.5)], gray, closed=True)
profile('auxiliary-cap', aux_origin, (1, 0, 0),
        [(28, 12.5), (29, 13), (32, 13), (33, 12.5), (35, 11.2), (35.6, 9)], gray)
profile('auxiliary-seal', aux_origin, (1, 0, 0),
        [(26, 11.5), (26, 12), (28, 12), (28, 11.5)], rubber, closed=True)

# The lower swivel is depicted facing sideways in the cabinet. The separate
# kit view gives the hoses the merchandising pose in the reference drawing.
outlet_axis = front if KIT else (1, 0, 0)
outlet_origin = (0, 174, trap_z)
outlet_radial = (1, 0, 0) if KIT else (0, 0, 1)
profile('outlet-neck', outlet_origin, outlet_axis,
        [(22, 22), (39, 24), (44, 26), (55, 25), (60, 21), (69, 21), (69, 17), (22, 18)], gray, closed=True)
union('outlet-union', Vector(outlet_origin)+Vector(outlet_axis)*40, outlet_axis, 25, 30, 17)


def tail(origin, name='outlet-tail'):
    # Two nominal pipe interfaces on one stepped end, kept hollow.
    return profile(name, origin, vertical,
                   [(0, 15.8), (3, 17), (8, 17), (8, 20), (17, 20), (17, 24.6), (20, 25),
                    (36, 25), (36, 21), (40, 21), (40, 15), (0, 13)], gray, closed=True)


def arc_length(curve):
    samples = [v for t, v, tangent in cubic(curve, 512)]
    return sum((a-b).length for a, b in zip(samples, samples[1:]))


def rectangle(name, planes, finish, closed=False):
    vertices = [point(x, y+height/2*dy, z+dx*width/2) for x, y, z, width, height in planes
                for dx, dy in [(-1,-1), (1,-1), (1,1), (-1,1)]]
    count = len(planes)
    faces = [(4*j+i, 4*j+(i+1)%4, 4*((j+1)%count)+(i+1)%4, 4*((j+1)%count)+i)
             for j in range(count if closed else count-1) for i in range(4)]
    if not closed:
        faces.extend([(3,2,1,0), tuple(range(4*(count-1), 4*count))])
    return mesh(name, vertices, faces, finish)


if KIT:
    # Developed centreline from the union face to the end of the tail.
    # Solve the straight sections after measuring the bent sections.
    bend = [(0, 174, trap_z+67), (0, 174, 102), (0, 60, 136), (0, -62, 136)]
    tail_y = -62 - (630 - (67-40) - arc_length(bend))
    hose('outlet-bellows', bend, 21, 65)
    profile('outlet-smooth', (0, 0, 136), vertical,
            [(-106, 20), (-60, 20), (-60, 16), (-106, 16)], gray, closed=True)
    hose('outlet-lower-bellows', [(0, -104, 136), (0, -142, 136), (0, tail_y+130, 136),
                                   (0, tail_y+85, 136)], 21, 33)
    profile('outlet-adapter-neck', (0, 0, 136), vertical,
            [(tail_y+37, 21), (tail_y+87, 20), (tail_y+87, 16), (tail_y+37, 16)], gray, closed=True)
    tail((0, tail_y, 136))
    inlet = overflow_origin + 37*overflow_axis
    curve = [inlet, inlet+76*overflow_axis, (0, 364, -238), (0, 429, -238)]
    head_y = 429 + (450 - 37 - arc_length(curve)) - 18
    hose('overflow-bellows', curve, 11.8, 46)
    profile('overflow-smooth', (0, 0, -238), vertical,
            [(426, 11), (452, 11), (452, 8), (426, 8)], gray, closed=True)
    hose('overflow-upper-bellows', [(0, 450, -238), (0, 483, -238), (0, head_y-100, -238),
                                     (0, head_y-72, -238)], 11.8, 27)
    profile('overflow-stem', (0, 0, -238), vertical,
            [(head_y-75, 10), (head_y-16, 11), (head_y-16, 8), (head_y-75, 8)], gray, closed=True)
    print('Developed mm', 37+arc_length(curve)+head_y+18-429, 27+arc_length(bend)-62-tail_y)

    rectangle('overflow-head', [(13, head_y-1, -238, 49, 33), (5, head_y, -238, 49, 36), (-11, head_y, -238, 48, 34)], gray)
    profile('overflow-fastener', (0, head_y, -238), (-1, 0, 0),
            [(10, 5), (15, 6), (17, 5), (18, 2)], steel)
    rectangle('overflow-head-gasket', [(-12, head_y, -238, 49, 35), (-16, head_y, -238, 49, 35),
                                      (-16, head_y, -238, 38, 26), (-12, head_y, -238, 38, 26)], overflow_seal, True)
else:
    # Short turn behind the cup, long straight drop and second flex section.
    hose('outlet-bellows', [(67, 174, trap_z), (128, 174, trap_z), (144, 118, trap_z), (144, 12, trap_z)],
         21, 49, radial=outlet_radial)
    profile('outlet-smooth', (144, 0, trap_z), vertical,
            [(-23, 20), (13, 20), (13, 17), (-23, 17)], gray, closed=True)
    hose('outlet-lower-bellows', [(144, -22, trap_z), (144, -43, trap_z), (144, -65, trap_z),
                                   (144, -86, trap_z)], 21, 15, radial=outlet_radial)
    tail((144, -125, trap_z))

    # Other bowls retain their short installation pose, sharing the union.
    hose('compact-bellows', [(67, 174, trap_z), (159, 174, trap_z), (176, 101, trap_z), (176, 39, trap_z)],
         21, 39, radial=outlet_radial)
    tail((176, 0, trap_z), 'compact-tail')

    # AE5575459G23-YNC only. Slot centre (-347,-40,0) relative to the rim.
    # Transport the radial direction continuously through both bends.
    start = overflow_origin + 37*overflow_axis
    sections = [
        ([start, start+46*overflow_axis, (-150, 315, -2), (-166, 332, 31)], 51),
        ([(-166, 332, 31), (-174, 340.5, 47.5), (-173, 352, 75), (-173, 379, 75)], 16),
        ([(-173, 379, 75), (-173, 409, 75), (-173, 442, 75), (-173, 468, 75)], 23)]
    frames = []
    for control, ribs in sections:
        for t, pos, axis in cubic(control, 6*ribs):
            if frames and t == 0:
                continue
            frames.append((pos, axis, 11.8-.9*(1-math.cos(math.tau*t*ribs))))
    run = sum(arc_length(c) for c, _ in sections) + 540-468
    print('Overflow installed mm from union face', run)
    assert run <= 450
    hollow('return750-bellows', frames, 1.5, dark, sides=24, radial=(0, 1, .2))
    profile('return750-stem', (-173, 0, 75), vertical,
            [(466, 12), (469, 12), (470, 11), (512, 11), (522, 15), (527, 15), (527, 8), (466, 8)], gray, closed=True)
    # The 750 shell tapers from -349 at depth 10 to -344 at depth 185.
    # Keep the high flange within the counter opening, step the back below it.
    rectangle('return750-head', [(-187, 527, 75, 42, 20), (-182, 526, 75, 48, 26),
                                 (-163, 526, 75, 48, 26)], gray)
    rectangle('return750-flange', [(-164, 536, 75, 51, 40), (-158, 536, 75, 51, 40),
                                   (-158, 540, 75, 45, 14), (-164, 540, 75, 45, 14)], gray, True)
    rectangle('return750-back', [(-166, 540, 75, 49, 29), (-164, 540, 75, 49, 29)], dark)
    gasket = rectangle('return750-gasket', [(-158, 540, 75, 51, 32), (-153, 540, 75, 51, 32),
                                            (-153, 540, 75, 45, 14), (-158, 540, 75, 45, 14)], overflow_seal, True)
    for vertex in gasket.data.vertices:
        if vertex.co.x > -.155:
            vertex.co.x = (-154 + (570-1000*vertex.co.z)/35)/1000
    # Rebase the installed mesh so its lowest point is at zero.
    for obj in scene.objects:
        for v in obj.data.vertices:
            v.co.z += .125

for obj in scene.objects:
    check = bmesh.new()
    check.from_mesh(obj.data)
    if any(not e.is_manifold for e in check.edges) or any(f.calc_area() < 1e-13 for f in check.faces):
        raise ValueError('Non-manifold or degenerate mesh: '+obj.name)
    check.free()
# Keep alternate hose poses out of the default authoring view. Export both.
for obj in scene.objects:
    if obj.name.startswith('compact-'):
        obj.hide_render = True
        obj.hide_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT / (NAME + '.blend')))
bpy.ops.export_scene.gltf(filepath=str(OUTPUT / (NAME + '.glb')), export_extras=True)

if '--render' in sys.argv:
    def photo(name, location, target):
        bpy.ops.object.camera_add(location=point(*location))
        camera = bpy.context.object
        camera.rotation_euler = (Vector(point(*target)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = 1.21 if KIT else .80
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
        photo('kit-side', (-1200, 225, -30), (0, 157, -48))
    else:
        photo('product-side', (-840, 225, -38), (0, 340, -58))
        photo('product-three-quarter', (-610, 180, 230), (0, 340, -58))
        photo('product-under', (490, 165, 315), (0, 340, -58))
