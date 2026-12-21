"""Run headless Blender with -- <new output directory> [shape|detail|finish]."""
import bpy, json, sys, math, pathlib
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
out=pathlib.Path(args[0])
stage=args[1] if len(args)>1 and not args[1].startswith('--') else 'finish'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
materials={}
def mat(col):
    if col not in materials:
        m=bpy.data.materials.new(col)
        m.diffuse_color=[(int(col[i:i+2],16)/255)**2.2 for i in (1,3,5)]+[1]
        m.use_nodes=True
        bs=m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value=m.diffuse_color
        bs.inputs['Roughness'].default_value=.52
        m.roughness=.52
        materials[col]=m
    return materials[col]
coal='#1a1d20';shell='#282b30';dark='#080a0c';blue='#0874cc';gold='#bf9761'
def block(key,x,y,z,w,d,h,col=coal,angle=0,bevel=0):
    a=math.radians(angle)
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x*math.cos(a)-y*math.sin(a))*.001,(x*math.sin(a)+y*math.cos(a))*.001,z*.001))
    o=bpy.context.object;o.name=key;o.dimensions=(w*.001,d*.001,h*.001)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.z=a
    if bevel:
        m=o.modifiers.new('Edge','BEVEL');m.width=bevel*.001;m.segments=3
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.materials.append(mat(col if stage=='finish' else '#9198a1'))
    return o

block('Inner chassis',0,0,111,69,69,222,dark,0,2)
for angle in range(0,360,90):
    block('Skin',0,46,111,68,5,213,shell,angle,1.8)
    block('Underlay',0,38,111,64,11,214,coal,angle)
    if stage!='shape':
        for i in range(-8,9):
            for z in (3,219):
                block('Vent',i*3.75,40,z,1.3,16,6,coal,angle)
        for x in (-5,0,5):
            block('Spine rib',x,50,175 if angle==270 else 111,1.1,7,92 if angle==270 else 218,coal,45+angle)
if stage!='shape':
    # +45° about up takes the local +Y axis to the front left corner.
    def strip(name,x,r,z,w,d,h,c,back=True):
        return block(name,x,r,z,w,d,h,c, -45 if back else 135)
    strip('Rear inset',0,48,65,21,5,124,dark)
    bottom=4
    for i,z in enumerate([50,69,88,107]):
        c=blue if not i else coal
        label=['WAN','LAN1','LAN2','LAN3'][i]
        strip('Bridge',0,53,(bottom+z-7)/2,21,6,z-7-bottom,coal)
        for sign in (-1,1):
            strip(label+' cheek',sign*8.5,53,z,4,6,14,coal)
            strip(label+' jamb',sign*6,53,z,1,6,14,c)
            strip(label+' edge',0,53,z+sign*6.75,11,6,.5,c)
        strip(label+' cavity',0,50.6,z,11,.2,13,dark)
        for pin in range(8):
            strip(label+' pin',-4.7,51.8,z+pin-3.5,.42,2.4,.36,gold)
        bottom=z+7
    strip('Button surround',0,53,121,21,6,14,coal)
    for label,z,r in [('Mesh',122,3.4),('DC',32,2.7),('Reset',21,1)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r*.001,depth=.001,location=(.0396,.0396,z*.001),rotation=(math.pi/2,0,-math.pi/4))
        o=bpy.context.object;o.name=label;o.data.materials.append(mat(dark))
    strip('Front inset',0,53,111,10,3,215,coal,False)
    for z in (21,34):strip('Indicator',0,55,z,1.4,1,9,'#caedff',False)
    for i in range(6):
        block('Badge stroke',33.1,48.35,209-i*2.4,1.4,.3,.7,gold,180)
if stage=='finish':
    for o in scene.objects:
        o['furnishStablePart']='router-xiaomi-ra80-v1:'+o.name
    sys.path.insert(0,str(pathlib.Path(__file__).parent/'lib'))
    from blender_asset_preflight import from_args
    from_args(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'router-xiaomi-ra80-v1.blend'))
    bpy.ops.export_scene.gltf(filepath=str(out/'router-xiaomi-ra80-v1.glb'),export_format='GLB',export_extras=True)
    if '--result' in args:
        pathlib.Path(args[args.index('--result')+1]).write_text(json.dumps({'passed':True,'parts':len(scene.objects),'blender':bpy.app.version_string}))
scene.render.engine='CYCLES';scene.cycles.samples=5
scene.render.resolution_x=440;scene.render.resolution_y=540;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.32,.32,.32)
def aim(o):
    o.rotation_euler=(Vector((0,0,.111))-o.location).to_track_quat('-Z','Y').to_euler()
for loc in [(.25,.12,.3),(-.16,-.3,.28),(-.18,.25,.23)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    l=bpy.context.object;l.data.energy=2;l.data.shape='DISK';l.data.size=.19;aim(l)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.26;cam.data.clip_start=.001
for side,loc in [('rear',(.34,.29,.17)),('front',(-.31,-.31,.15)),('angle',(.46,-.1,.29))]:
    cam.location=loc;aim(cam);scene.render.filepath=str(out/(stage+'-'+side+'.png'));bpy.ops.render.render(write_still=True)
