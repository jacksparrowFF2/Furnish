"""DL09 Max desk. Millimetres: X width, Y up, Z toward user."""
import bpy
import pathlib
import sys

args = sys.argv[sys.argv.index('--')+1:]
out = pathlib.Path(args[0])
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

def material(name, rgb, rough, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    def linear(v):
        s = v/255
        return s/12.92 if s <= .04045 else ((s+.055)/1.055)**2.4
    bsdf.inputs['Base Color'].default_value = (*map(linear,bytes.fromhex(rgb)),1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return mat

oak = material('Natural oak','c1a17c',.48)
white = material('Powder coat','f2f1ec',.35,.12)
slide = material('Satin sliding sleeve','e8e9e7',.29,.24)
seal = material('Nylon guide','b5b9b9',.55)
black = material('Control housing','26292c',.48)
glass = material('Display lens','10181c',.17)
key = material('Keys','53585c',.33)
silver = material('Fasteners','999fa2',.24,.76)

def part(name, size, pos, mat, bevel=1, oval=False):
    x,y,z = pos
    loc = (x/1000,-z/1000,y/1000)
    if oval:
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, location=loc)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    ob = bpy.context.object
    ob.name = name
    ob.dimensions = (size[0]/1000,size[2]/1000,size[1]/1000)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat)
    ob['furnishStablePart'] = 'desk-dl09-max-v1:'+name
    ob['furnishRecolor'] = mat == oak
    mod = ob.modifiers.new('Rolled edge','BEVEL')
    mod.width = bevel/1000
    mod.segments = 3
    ob.modifiers.new('Normals','WEIGHTED_NORMAL').keep_sharp = True
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

part('top',(1400,25,650),(0,732.5,0),oak,5)
part('bridge',(520,34,144),(0,693,0),slide,3)
part('control-box',(268,36,86),(0,656,0),white,5)
part('handset',(156,27,58),(438,706.5,295),white,5)
part('screen',(43,17,2),(389,706,324),glass,.8)
for i in range(6):
    part('key-'+str(i),(12,12,2),(424+15*i,706,324),key,.9)
for sign, side in [(-1,'left-'),(1,'right-')]:
    x = sign*(1200-86)/2  # 1200 mm layout setting between the outer saddle edges
    def leg(n,s,y,z=0,mat=white,b=1,oval=False):
        part(side+n,s,(x,y,z),mat,b,oval)
    leg('foot',(82,26,580),22,b=10)
    for a,k in [(-1,'a'),(1,'b')]:
        leg('pad-'+k,(47,9,47),4.5,a*248,black,2,True)
        leg('bolt-'+k,(11,3,11),36.5,a*76,silver,.7,True)
        part(side+'rail-'+k,(407,43,34),(sign*310,697,a*55),white,3)
    leg('lower',(60,430,90),250,b=2,oval=True)
    leg('collar',(62,7,92),464,mat=seal,oval=True)
    leg('middle',(53,430,83),351,mat=slide,oval=True)
    leg('guide',(55,7,85),566,mat=seal,oval=True)
    leg('upper',(46,430,76),453,oval=True)
    part(side+'motor',(182,52,126),(x-sign*48,694,0),white,7)
    leg('saddle',(86,6,575),717,b=2)
    leg('flange',(78,9,124),39.5,b=3)
    leg('bracket',(74,44,172),692,b=4)
sys.path.insert(0,str(pathlib.Path(__file__).parent/'lib'))
from blender_asset_preflight import from_args
from_args(scene)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'desk-dl09-max-v1.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'desk-dl09-max-v1.glb'),export_format='GLB',export_extras=True,export_cameras=False,export_lights=False)
pathlib.Path(args[args.index('--result')+1]).write_text('{"passed":true}')
