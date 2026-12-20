"""blender -b -t 4 -P scripts/render-companion.py -- model.glb 1 8 output
Supply an animated, grounded Z-up model facing -Y with feet centered at origin.
"""
import bpy, sys, math, json
from pathlib import Path
from mathutils import Vector
model,start,end,dest=sys.argv[sys.argv.index('--')+1:]
out=Path(dest).resolve()
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.render.film_transparent=True
scene.render.resolution_x=scene.render.resolution_y=256
scene.render.resolution_percentage=100
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.compression=95
if model.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=model)
else: bpy.ops.import_scene.gltf(filepath=model)
def aim(ob):
    ob.rotation_euler=(Vector((0,0,0.8))-ob.location).to_track_quat('-Z','Y').to_euler()
for loc,power in [((-3,-4,6),650),((4,-1,3),240),((1,4,5),440)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.data.energy=power
    light.data.size=4
    aim(light)
bpy.ops.object.camera_add()
cam=scene.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=3.6
bpy.ops.mesh.primitive_plane_add(size=30)
plane=bpy.context.object
plane.is_shadow_catcher=True
subjects=[o for o in scene.objects if o.type=='MESH' and o!=plane and o.visible_camera]
frames=[]
for direction in (45,135,225,315):
    angle=math.radians(direction)
    cam.location=(6*math.sin(angle),-6*math.cos(angle),4.264)
    aim(cam)
    for frame in range(int(start),int(end)+1):
        scene.frame_set(frame)
        name=f'{direction}-{frame}'
        plane.hide_render=True
        scene.render.filepath=str(out/(name+'.png'))
        bpy.ops.render.render(write_still=True)
        plane.hide_render=False
        for ob in subjects: ob.visible_camera=False
        scene.render.filepath=str(out/(name+'-shadow.png'))
        bpy.ops.render.render(write_still=True)
        for ob in subjects: ob.visible_camera=True
        frames.append(dict(direction=direction,frame=frame,file=name+'.png',shadow=name+'-shadow.png'))
(out/'frames.json').write_text(json.dumps(frames))
