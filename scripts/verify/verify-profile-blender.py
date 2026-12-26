"""Read back every production part. --render reopens the API-downloaded BLEND."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'lib'))
from project_inputs import local_input, read_input
import bpy
import json
import math

args = sys.argv[sys.argv.index('--')+1:]
run = pathlib.Path(args[0])
render = '--render' in args
manifest = json.loads((run/('studio/studio.json' if render else 'browser/production.json')).read_text(encoding='utf-8'))
cases = manifest['views'] if render else manifest['exports']
results = []
for case in cases:
    if render:
        with local_input(run/'studio'/case['id']/'scene.blend') as scene_file:
            bpy.ops.wm.open_mainfile(filepath=str(scene_file))
        scene = bpy.context.scene
        assert scene.camera and scene.render.engine == 'CYCLES'
        assert scene.render.resolution_x == scene.render.resolution_y == 512
        assert scene.view_settings.view_transform == 'AgX'
        raw=read_input(run/'studio'/case['id']/'scene.glb')
        doc=json.loads(raw[20:20+int.from_bytes(raw[12:16],'little')])
        lighting=doc.get('scenes',[{}])[doc.get('scene',0)].get('extras',{}).get('furnish',{}).get('lighting')
        expected_exposure=math.log2(lighting['exposure']) if lighting else 0
        assert abs(scene.view_settings.exposure-expected_exposure) < 1e-6, ('exposure contract',scene.view_settings.exposure,expected_exposure)
        if lighting:
            background=scene.world.node_tree.nodes['Background']
            assert all(abs(background.inputs['Color'].default_value[i]-lighting['world'][i])<1e-6 for i in range(3))
            assert abs(background.inputs['Strength'].default_value-1)<1e-7
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        with local_input(run/'browser'/case['file']) as glb_file:
            bpy.ops.import_scene.gltf(filepath=str(glb_file))
    expected = case['geometry']['parts']
    owners = {p['id'] for p in expected}
    objects = [o for o in bpy.context.scene.objects if o.get('furnishId') in owners]
    actual = {(o.get('furnishId'), o.get('furnishPartKey')): o for o in objects}
    assert len(actual) == len(objects), 'Duplicate owner/part identities'
    assert len(actual) == len(expected), (case.get('id'), len(actual), len(expected))
    for part in expected:
        obj = actual[(part['id'], part['key'])]
        assert obj.type == 'MESH' and obj.get('furnishPartVersion') == 3
        points = [obj.matrix_world @ v.co for v in obj.data.vertices]
        xyz = [(p.x, p.z, -p.y) for p in points]
        bounds = [[fn(p[i] for p in xyz) for i in range(3)] for fn in (min, max)]
        assert all(abs(bounds[k][i]-part['bounds'][k][i]) < 2e-5 for k in range(2) for i in range(3)), (part['key'], bounds, part['bounds'])
        alphas = []
        for material in obj.data.materials:
            node = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if node:
                alphas.append(node.inputs['Alpha'].default_value)
                for description in part['materials']:
                    physical = description.get('physical', {})
                    for extension, field, socket in [
                        ('KHR_materials_clearcoat', 'clearcoatFactor', 'Coat Weight'),
                        ('KHR_materials_clearcoat', 'clearcoatRoughnessFactor', 'Coat Roughness'),
                        ('KHR_materials_transmission', 'transmissionFactor', 'Transmission Weight'),
                        ('KHR_materials_ior', 'ior', 'IOR')]:
                        if field in physical.get(extension, {}):
                            assert abs(node.inputs[socket].default_value-physical[extension][field]) < 1e-5, (part['key'], socket)
                    volume = physical.get('KHR_materials_volume')
                    if volume:
                        thickness = [s.default_value for n in material.node_tree.nodes if n.type == 'GROUP' for s in n.inputs if s.name == 'Thickness']
                        assert any(abs(v-volume['thicknessFactor']) < 1e-6 for v in thickness), (part['key'], 'optical thickness lost')
            else:
                assert any(m['unlit'] for m in part['materials']), (part['key'], 'PBR shader missing')
                alphas.append(material.diffuse_color[3])
        assert all(any(abs(a-b) < 1e-5 for b in alphas) for a in part['alphas']), (part['key'], alphas, part['alphas'])
    results.append(dict(case=case.get('id', case.get('mode', '')+'-'+case.get('state', '')), parts=len(actual), boundsAndAlpha=True))
result = dict(passed=True, profile=manifest['profile'], blender=bpy.app.version_string, source='downloaded-render-blend' if render else 'production-glb', results=results)
report = pathlib.Path(args[args.index('--report')+1]) if '--report' in args else run/('reopen.json' if render else 'readback.json')
report.write_text(json.dumps(result, indent=2), encoding='utf-8')
