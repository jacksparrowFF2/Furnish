"""DBP-10 installed, with separate cup, cartridge and hanging bracket. mm inputs."""
import json
import math
import pathlib
import sys
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
out = pathlib.Path(args[0])
out.mkdir(parents=True, exist_ok=True)
profile = 'filter-xiaoyuer-dbp10'
base = out / (profile + '-v1')
if base.with_suffix('.blend').exists() or base.with_suffix('.glb').exists():
    raise ValueError('Use a new authoring directory')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def finish(name, color, rough, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = [((int(color[n:n+2],16)/255+.055)/1.055)**2.4 for n in (0,2,4)]+[1]
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = m.diffuse_color
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    return m


milk = finish('White moulded PP', 'f3f3f1', .32)
cap = finish('Satin white head', 'eeeeec', .24)
metal = finish('Painted steel', 'dedfdd', .38, .24)
rubber = finish('Elastomer', '35383a', .69)
red = finish('Red release', 'ce362d', .3)
fiber = finish('PP cartridge', 'f2efe6', .85)
ink = finish('Graphite print', '383e41', .55)
brass = finish('Thread insert', 'a98a54', .34, .76)


def part(name, obj, mat):
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def box(name, x,y,z,w,d,h,mat,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=Vector((x,y,z))*.001)
    o = part(name, bpy.context.object, mat)
    o.dimensions = Vector((w,d,h))*.001
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        m = o.modifiers.new('Edge', 'BEVEL')
        m.width, m.segments = bevel*.001, 4
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def turn(name, path, mat, center=(0,-7,0), axis='z', segments=96):
    # Closed radial section including the inner wall, with no axial poles.
    v, f = [], []
    for radius, height in path:
        for i in range(segments):
            t = math.tau*i/segments
            x, y = radius*math.cos(t), radius*math.sin(t)
            local = (x,y,height) if axis=='z' else (height,x,y)
            v.append((Vector(center)+Vector(local))*.001)
    for j in range(len(path)):
        a, b = j*segments, (j+1)%len(path)*segments
        for i in range(segments):
            k = (i+1)%segments
            f.append((a+i,a+k,b+k,b+i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(v, [], f)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    for edge in mesh.edges:
        if edge.vertices[0]//segments == edge.vertices[1]//segments:
            edge.use_edge_sharp = True
    o = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(o)
    return part(name,o,mat)


def disc(name, x,y,z,r,h,mat,axis='z'):
    rot = {'z':(0,0,0),'x':(0,math.pi/2,0),'y':(math.pi/2,0,0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(vertices=80,radius=r*.001,depth=h*.001,
                                      location=Vector((x,y,z))*.001,rotation=rot)
    o = part(name,bpy.context.object,mat)
    for face in o.data.polygons:
        face.use_smooth = len(face.vertices)==4
    return o


def cut(o, tool):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('Opening','BOOLEAN')
    m.operation, m.solver, m.object = 'DIFFERENCE','EXACT',tool
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(tool,do_unlink=True)


# Bowl with rolled heel and hollow return. The seal, cup and PP element can be
# isolated in the source without scaling the filter head.
turn('Cup foot', [(42,0),(44,1),(44,6),(40,7),(39,0)], milk)
turn('Cup shell', [(35,3),(44,4),(47,4.8),(50,6),(52.8,7.5),(55,9.3),(57.2,11.5),(59,14),(60.6,17),(62,20.5),(62.7,24),(63,27),
                   (65,142),(67,155),(69,201),(73,205),(73,224),(61,224),
                   (57,30),(54,21),(46,15),(35,14)],milk)
disc('Cup floor',0,-7,8.5,36,11,milk)
turn('Cup heel seam',[(62.7,26),(63.25,26),(63.25,26.65),(62.7,26.65)],metal)
turn('PP element',[(55,17),(55,235),(16,235),(16,17)],fiber)
for i in range(8):
    a = math.tau*i/8
    rib = box('Cup fin '+str(i+1),72*math.sin(a),-7-72*math.cos(a),176,
              10,14,60,milk,1.5)
    rib.rotation_euler.z = a
    foot = box('Fin taper '+str(i+1),68*math.sin(a),-7-68*math.cos(a),144,
               9.8,13,18,milk,1.4)
    foot.rotation_euler = (.44,0,a)
turn('Lock ring',[(80,203),(83,203.7),(84.5,206),(84.5,246),(83.7,248),
                  (81,249),(74,249),(74,205)],cap)
turn('Seal',[(77,248.5),(81,248.5),(81,250),(77,250)],rubber)
# Flat cap with a recessed, rounded rectangular metallic inset.
head = disc('Head',0,-7,278,82,57,cap)


def inset(name,w,d,h,z,mat):
    outline = []
    for i,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        for j in range(13):
            a = (i+j/12)*math.pi/2
            outline.append((sx*(w/2-20)+20*math.cos(a),sy*(d/2-20)+20*math.sin(a)-7))
    n = len(outline)
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x*.001,y*.001,t*.001) for t in (z-h/2,z+h/2)
                      for x,y in outline],[],faces)
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    return part(name,obj,mat)


cut(head,inset('Recess',132,96,8,308,cap))
inset('Satin panel',131,95,2.1,305.05,finish('Satin silver','666d71',.47,.22))
for sign, label in [(-1,'Left'),(1,'Right')]:
    def socket(name, points, surface):
        path = [(r,sign*z) for r,z in points]
        turn(label+' '+name, path if sign==1 else path[::-1],surface,(0,-7,273),'x',64)
    socket('boss',[(21,78),(24,83),(24,90),(22,91.5),(16,91.5),(16,78)],milk)
    socket('insert',[(16,81),(16,90.5),(13,90.5),(13,81)],brass)
    for i in range(4):
        socket('thread '+str(i),[(13,83+i*1.8),(13,84+i*1.8),(12.35,83.5+i*1.8)],brass)
    disc(label+' bore',sign*82,-7,273,13.2,1,rubber,'x')
    saddle = box(label+' socket saddle',sign*79,-7,262,17,56,44,milk,7)
    cut(saddle,disc('Port',sign*80,-7,273,20,46,milk,'x'))
# Tangential release catch just below the collar.
catch = box('Red catch',-74,-36,201,8,30,5,red,1.8)
catch.rotation_euler.z = .41


plate = box('Hanger',0,89,298,90,5,94,metal,2.4)
for x in (-31,31):
    # Cut the complete keyhole once to avoid coincident boolean edges.
    angle = math.acos(2.8/5.5)
    outline = [(x+5.5*math.cos(t),321+5.5*math.sin(t))
               for t in [math.pi-angle+(math.pi+2*angle)*i/48 for i in range(49)]]
    outline += [(x+2.8*math.cos(i*math.pi/24),334+2.8*math.sin(i*math.pi/24))
                for i in range(25)]
    n = len(outline)
    mesh = bpy.data.meshes.new('keyhole')
    faces = [tuple(range(n)),tuple(reversed(range(n,n*2)))]
    faces.extend((i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n))
    mesh.from_pydata([(a*.001,y,b*.001) for y in (.081,.097) for a,b in outline],[],faces)
    mesh.update()
    tool = bpy.data.objects.new('cut',mesh)
    scene.collection.objects.link(tool)
    mesh.materials.append(metal)
    cut(plate,tool)
    box('Bridge '+str(x),x,74,278,16,29,28,metal,2)

# Printed fish symbol and the visible Chinese wordmark, following the collar.
def print_line(name, points, width):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = width*.0005
    curve.bevel_resolution = 2
    curve.use_fill_caps = True
    for line in points:
        spline = curve.splines.new('POLY')
        spline.points.add(len(line)-1)
        for v, (x,z) in zip(spline.points,line):
            t = x/84.5
            v.co = (.08452*math.sin(t), -.007-.08452*math.cos(t), .226+z*.001, 1)
    obj = bpy.data.objects.new(name,curve)
    scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.convert(target='MESH')
    part(name,bpy.context.object,ink)


print_line('Fish', [[(-28,-5),(-20,3),(-17,5),(-14,5),(-10,3),(-7,0),
                     (-10,-3),(-14,-5),(-17,-5),(-20,-3),(-28,5)],
                    [(-15,-.6),(-15,.6)]],1.9)
print_line('Wordmark',[[(-3,1),(-5,-2)],[(0,4),(0,-3),(-1,-3)],[(2,1),(4,-2)],
                        [(9,4),(6,1)],[(8,3),(12,3),(10,1)],[(7,1),(14,1),(14,-2),(7,-2),(7,1)],
                        [(10.5,1),(10.5,-2)],[(7,-.5),(14,-.5)],[(6,-3.6),(15,-3.6)],
                        [(20,4),(20,0),(19,-2),(17,-3.6)],[(24,4),(24,-3),(27,-3),(27,-1)]],.84)
# Follow the taper of the cup. The small text is not legible.
def label_point(x,z,offset):
    radius = 63+(z-27)*2/115
    return (x*.001,(-7-math.sqrt(radius**2-x**2)-offset)*.001,z*.001)


def badge(name, width, bottom, top, offset, mat):
    vertices, faces = [], []
    for i in range(-8,9):
        x = width*i/8
        vertices.extend([label_point(x,z,offset) for z in
                         (bottom, max(bottom+.25,top-abs(i)*(top-bottom)/8))])
        if i>-8:
            j = len(vertices)-4
            faces.append((j,j+2,j+3,j+1))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    part(name,obj,mat)
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new('Film','SOLIDIFY')
    m.thickness = .00018
    bpy.ops.object.modifier_apply(modifier=m.name)


badge('Warning outline',18,65,101,.15,ink)
badge('Warning field',14,67,96,.31,finish('Warning yellow','f5ce13',.43))
for i in range(3):
    a = i*math.pi/3
    bar = box('Snowflake '+str(i),0,-71.2,78,1.2,.8,13,ink,.22)
    bar.rotation_euler.y = a
for o in scene.objects:
    # Register the printed crest at the front extent, hanger against the back.
    if o.name != 'Hanger':
        o.location.y += .000676
    o['furnishStablePart'] = profile+'-v1:'+o.name
    o['furnishRecolor'] = False
bpy.context.view_layer.update()
points = [o.matrix_world @ v.co for o in scene.objects for v in o.data.vertices]
(out/'limits.json').write_text(json.dumps([[min(p[i] for p in points),max(p[i] for p in points)] for i in range(3)]))
names = [o.name for o in scene.objects]
(out/'names.json').write_text(json.dumps(names))
if '--preflight-contract' in args:
    sys.path.insert(0,str(pathlib.Path(__file__).parent/'lib'))
    from blender_asset_preflight import from_args
    from_args(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(base.with_suffix('.blend')))
    bpy.ops.export_scene.gltf(filepath=str(base.with_suffix('.glb')),export_format='GLB',export_extras=True)
    pathlib.Path(args[args.index('--result')+1]).write_text(json.dumps(
        {'passed':True,'parts':len(names),'blender':bpy.app.version_string}))

scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.cycles.use_denoising=True
scene.render.resolution_x=500
scene.render.resolution_y=650
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.13,.15,.17)


def aim(o):
    o.rotation_euler=(Vector((0,0,.1725))-o.location).to_track_quat('-Z','Y').to_euler()


for loc, energy in [((.27,.25,.54),6), ((-.28,-.36,.48),5), ((.28,-.23,.14),2)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.data.energy=energy
    light.data.shape='DISK'
    light.data.size=.3
    aim(light)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=.414
cam.data.clip_start=.001
for side,loc in [('photo',(-.58,-.47,.51)),('clay',(0,-.65,.166)),('front',(0,-.65,.166)),('angle',(.44,-.68,.386)),('rear',(.34,.62,.35))]:
    scene.view_layers[0].material_override=metal if side=='clay' else None
    cam.location=loc
    aim(cam)
    scene.render.filepath=str(out/(side+'.png'))
    bpy.ops.render.render(write_still=True)
