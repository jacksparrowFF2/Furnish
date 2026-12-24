"""Build the JCD10TA hood with a rigid top-hinged glass panel.
The fixed authoring spec is supplied by the shared Furnish product/core rules.
"""
import bpy
import json
import math
import pathlib
import sys

args=sys.argv[sys.argv.index('--')+1:]
out=pathlib.Path(args[0]).resolve()
profile=args[args.index('--profile')+1] if '--profile' in args else 'hood'
spec=json.loads(pathlib.Path(args[args.index('--spec')+1]).read_text(encoding='utf-8'))
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system='METRIC'
def position(v):
    return (v[0]/1000,-v[2]/1000,v[1]/1000)
def linear(v):
    v=v/255
    return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
materials={}
for name,hexcolor,rough,metal in [('white','f1f0ed',.4,.12),('dark','303234',.55,0),('shelf','d8dce0',.55,0),('screen','292e30',.3,0),('ink','c2d4d4',.5,0),('black','17191b',.4,.25),('glass','101214',.13,.28),('iron','252729',.55,.5),('steel','aeb2b5',.27,.8),('gold','ba8839',.35,.55),('lamp','f1e9d7',.2,.1)]:
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    node=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    node.inputs['Base Color'].default_value=(*[linear(int(hexcolor[i:i+2],16)) for i in (0,2,4)],1)
    node.inputs['Roughness'].default_value=rough;node.inputs['Metallic'].default_value=metal
    materials[name]=mat
parents={}
for motion in spec['motions']:
    pivot=bpy.data.objects.new('motion-'+motion['role'],None);bpy.context.collection.objects.link(pivot)
    pivot.location=position(motion['pivot']);pivot['furnishMotionRole']=motion['role'];pivot['furnishHingeAxis']=motion['axis'];parents[motion['role']]=pivot
def annular_mesh(part):
    diameter, height, _ = part['localSize']
    radius = diameter/2000
    span = height/1000
    corrugated = part['shape']=='corrugated'
    cycles = round(height/20) if corrugated else 0
    stations = cycles*4 if corrugated else 1
    sides = 24
    vertices = []
    for i in range(stations+1):
        turn = i/stations
        ripple = .002*(1-math.cos(2*math.pi*cycles*turn)) if corrugated else 0
        for r in [radius-ripple,radius-ripple-.001]:
            vertices.extend((r*math.cos(2*math.pi*j/sides),r*math.sin(2*math.pi*j/sides),(turn-.5)*span) for j in range(sides))
    def v(i, wall, j):
        return (i*2+wall)*sides+j%sides
    faces = []
    for j in range(sides):
        for i in range(stations):
            faces.append((v(i,0,j),v(i,0,j+1),v(i+1,0,j+1),v(i+1,0,j)))
            faces.append((v(i,1,j+1),v(i,1,j),v(i+1,1,j),v(i+1,1,j+1)))
        faces.append((v(0,1,j),v(0,1,j+1),v(0,0,j+1),v(0,0,j)))
        faces.append((v(stations,0,j),v(stations,0,j+1),v(stations,1,j+1),v(stations,1,j)))
    return vertices,faces

for part in spec['parts']:
    a,b,c=part['localSize'];shape=part.get('shape','box')
    if shape=='wedge':
        vs=[(x/1000,-z/1000,y/1000) for x in [-a/2,a/2] for y,z in [(-b/2,-c/2),(-b/2,part.get('toe',-95)),(b/2,part.get('topFront',c/2)),(b/2,-c/2)]]
        mesh=bpy.data.meshes.new(part['name']);mesh.from_pydata(vs,[],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]);mesh.update();obj=bpy.data.objects.new(part['name'],mesh);bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
    elif shape in ('tube','corrugated'):
        vs,fs=annular_mesh(part)
        mesh=bpy.data.meshes.new(part['name']);mesh.from_pydata(vs,[],fs);mesh.update()
        obj=bpy.data.objects.new(part['name'],mesh);bpy.context.collection.objects.link(obj)
        for polygon in mesh.polygons: polygon.use_smooth=True
    elif shape=='ring':
        bpy.ops.mesh.primitive_torus_add(major_radius=.010,minor_radius=.001,major_segments=40,minor_segments=8);obj=bpy.context.object;obj.rotation_euler[0]=1.5707963267948966;bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1);obj=bpy.context.object;obj.dimensions=(a/1000,c/1000,b/1000);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.name=part['name'];obj.rotation_euler[0]=part['rotation']
    center=position(part['localCenter']);parent=parents.get(part['role']);obj.parent=parent;obj.location=tuple(center[i]-(parent.location[i] if parent else 0) for i in range(3))
    obj.data.materials.append(materials[part['material']]);obj['furnishStablePart']=profile+'-v1:'+part['name'];obj['furnishRecolor']=False
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent/'lib'))
from blender_asset_preflight import from_args as declared_preflight
from appliance_materials import configure
def finish_cover(cover):
    bpy.ops.object.select_all(action='DESELECT')
    cover.select_set(True)
    bpy.context.view_layer.objects.active = cover
    for face in cover.data.polygons:
        face.use_smooth = True
    bevel = cover.modifiers.new('Cover edge', 'BEVEL')
    bevel.width = .0003
    bevel.segments = 3
    bevel.limit_method = 'ANGLE'
    bevel.angle_limit = math.radians(35)
    bevel.miter_outer = 'MITER_ARC'
    bevel.harden_normals = True
    normals = cover.modifiers.new('Cover normals', 'WEIGHTED_NORMAL')
    normals.mode = 'FACE_AREA'
    normals.keep_sharp = True
    # Bake only this mesh so the saved source and static export agree.
    for modifier in (bevel, normals):
        bpy.ops.object.modifier_apply(modifier=modifier.name)

if profile=='hood':
    configure(materials, 'hood')
    finish_cover(bpy.data.objects['chimney-cover'])
else:
    # The 03 has four separate walls. Its duct retains its own foil material.
    fan = materials['steel'].copy()
    fan.name = 'fan-metal'
    from appliance_materials import PROFILES
    finish = PROFILES['hood'][1]['steel']
    shader = next(n for n in fan.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = finish['roughness']
    shader.inputs['Metallic'].default_value = finish['metallic']
    for part in spec['parts']:
        if part.get('section') == 'fan':
            wall = bpy.data.objects[part['name']]
            wall.data.materials[0] = fan
            finish_cover(wall)
    for name,roughness,metallic in [('black',.40,0),('glass',.14,0),('steel',.34,.82)]:
        node=next(n for n in materials[name].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        node.inputs['Roughness'].default_value=roughness
        node.inputs['Metallic'].default_value=metallic
declared_preflight(bpy.context.scene)
bpy.ops.wm.save_as_mainfile(filepath=str(out/(profile+'-v1.blend')))
bpy.ops.export_scene.gltf(filepath=str(out/(profile+'-v1.glb')),export_format='GLB',export_extras=True,export_cameras=False,export_lights=False)
if '--result' in args:
    pathlib.Path(args[args.index('--result')+1]).write_text(json.dumps({'passed':True,'blender':bpy.app.version_string,'parts':len(spec['parts']),'motions':len(parents)}),encoding='utf-8')
