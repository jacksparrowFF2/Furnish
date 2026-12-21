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
        bs.inputs['Roughness'].default_value=.45
        bs.inputs['Metallic'].default_value=.55 if col in ('#b1b3b6','#bf9761','#46474d') else 0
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

shell='#46474d';frame='#b1b3b6'; ink='#f3f4f3'
# Front is Blender -Y. Leave the connector bay open to the inset core.
block('Chassis',0,6,13.38,158,88,23.16,shell,bevel=1.1)
block('Lid',0,-43.9,22.35,158,12,5.3,shell,bevel=.45)
block('Base edge',0,-43.9,4.5,158,12,5.4,shell,bevel=.45)
for sign in [-1,1]:
    block('Fascia wing',sign*69,-43.9,13.45,20,12,13,shell,bevel=.4)
    for row in [-1,1]:
        block('Foot',sign*64,row*35,.9,11,9,1.8,dark,bevel=.6)
def label(text,x,z,height,top=False):
    bpy.ops.object.text_add(location=(x/1000,0 if top else -.04998,.024984 if top else z/1000),
                            rotation=(0 if top else math.pi/2,0,0))
    o=bpy.context.object;o.data.body=text;o.data.size=height/1000
    o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.extrude=.000016
    o.data.resolution_u=3
    bpy.ops.object.convert(target='MESH');o=bpy.context.object
    o.name='Mark '+text;o.data.materials.append(mat('#37383c' if top else ink))
if stage!='shape':
    block('Shield top',0,-44,19.35,118,12,.7,frame)
    block('Shield base',0,-44,7.6,118,12,.8,frame)
    for i in range(8):
        x=(i-3.5)*14.4
        key='RJ45-'+str(i+1)
        block(key+' well',x,-38,13.5,14.4,1,11,dark)
        block(key+' floor',x,-44,8.4,13,11.8,.8,coal)
        for side in [-1,1]:
            block(key+' rail',x+side*6.65,-44,13.5,1.1,12,11,frame)
            block(key+' latch',x+side*4.3,-44,17.8,3.6,12,2.4,frame)
            block(key+' step',x+side*3.5,-44,16.35,1.9,12,.5,coal)
        for j in range(8):
            block(key+' contact',x+(j-3.5)*1.02,-45,9.2,.42,8,.42,gold)
        block(key+' link',x-5.2,-49.8,18,1.1,.4,1.05,'#15261e',bevel=.12)
        label(str(i+1),x,4.95,2.8)
    for sign in [-1,1]:
        block('Frame end',sign*58.3,-44,13.5,1.4,12,11,frame)
    block('Power lens',-65,-49.7,10.3,2.1,.6,2.1,'#183127',bevel=.28)
    label('Power',-65,5,2.2)
    label('TP-LINK',-68,22.3,4.2)
    label('Ethernet Switch',-43,22.3,2.8)
    label('Link/Act',48,22.3,2.5)
    label('TL-SG1008D',69,22.3,2.35)
    label('TP-LINK',0,0,16,True)
if stage=='finish':
    for o in scene.objects:
        o['furnishStablePart']='switch-tplink-sg1008d-v1:'+o.name
    (out/'names.json').write_text(json.dumps([o.name for o in scene.objects]))
    sys.path.insert(0,str(pathlib.Path(__file__).parent/'lib'))
    from blender_asset_preflight import from_args
    from_args(scene)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'switch-tplink-sg1008d-v1.blend'))
    bpy.ops.export_scene.gltf(filepath=str(out/'switch-tplink-sg1008d-v1.glb'),export_format='GLB',export_extras=True)
    if '--result' in args:
        pathlib.Path(args[args.index('--result')+1]).write_text(json.dumps({'passed':True,'parts':len(scene.objects),'blender':bpy.app.version_string}))
scene.render.engine='CYCLES';scene.cycles.samples=5
scene.render.resolution_x=680;scene.render.resolution_y=430;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio');scene.world.color=(.32,.32,.32)
def aim(o):
    o.rotation_euler=(Vector((0,0,.013))-o.location).to_track_quat('-Z','Y').to_euler()
for loc in [(.25,.12,.3),(-.16,-.3,.28),(-.18,.25,.23)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    l=bpy.context.object;l.data.energy=2;l.data.shape='DISK';l.data.size=.19;aim(l)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.19;cam.data.clip_start=.001
for side,loc in [('rear',(.28,.43,.28)),('front',(0,-.52,.028)),('angle',(.10,-.52,.23))]:
    cam.location=loc;aim(cam);scene.render.filepath=str(out/(stage+'-'+side+'.png'));bpy.ops.render.render(write_still=True)
