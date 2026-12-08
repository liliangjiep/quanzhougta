"""
Blender 5.3.0 无头运镜脚本：
导入泉州街区 .glb 白模（或生成街巷毛坯），设置第三人称跟拍路径并渲染灰模序列帧 / 视频。
用法示例：
  blender -b -P scripts/blender_render_walk.py -- --glb ../01-web-quanzhou-online/quanzhou-online-city.glb
"""
import math
import os
import sys
import bpy

def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    glb_path = None
    if "--glb" in argv:
        idx = argv.index("--glb")
        if idx + 1 < len(argv):
            glb_path = argv[idx + 1]
    return glb_path

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def setup_world_and_light():
    world = bpy.data.worlds.new("ClayWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.72, 0.76, 0.82, 1.0)
        bg.inputs[1].default_value = 1.0

    sun_data = bpy.data.lights.new(name="Sun", type="SUN")
    sun_data.energy = 3.2
    sun_obj = bpy.data.objects.new(name="Sun", object_data=sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(30))
    bpy.context.collection.objects.link(sun_obj)

def create_fallback_street():
    # 若未传 .glb，生成一条带两侧房屋体块与人物占位的毛坯街巷
    bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, 0))
    for i in range(-4, 5):
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(side * 10, i * 11, 4.2),
                scale=(7, 9, 8.4),
            )

def setup_camera_walk(frames=120):
    cam_data = bpy.data.cameras.new("WalkCam")
    cam_data.lens = 32
    cam_obj = bpy.data.objects.new("WalkCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    # 人物占位体沿街向前走，相机第三人称跟拍
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -24, 0.9), scale=(0.6, 0.4, 1.7))
    actor = bpy.context.active_object
    actor.name = "HeroProxy"

    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = frames

    actor.location = (0, -24, 0.9)
    actor.keyframe_insert(data_path="location", frame=1)
    actor.location = (0, 22, 0.9)
    actor.keyframe_insert(data_path="location", frame=frames)

    cam_obj.location = (1.6, -29.5, 2.2)
    cam_obj.rotation_euler = (math.radians(82), 0, math.radians(8))
    cam_obj.keyframe_insert(data_path="location", frame=1)
    cam_obj.location = (1.4, 16.5, 2.2)
    cam_obj.keyframe_insert(data_path="location", frame=frames)

def main():
    glb_path = parse_args()
    clear_scene()
    setup_world_and_light()

    if glb_path and os.path.exists(glb_path):
        bpy.ops.import_scene.gltf(filepath=glb_path)
    else:
        create_fallback_street()

    setup_camera_walk(frames=120)

    scene = bpy.context.scene
    avail_engines = {item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in avail_engines else "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.fps = 24
    if hasattr(scene.render.image_settings, "media_type"):
        scene.render.image_settings.media_type = "VIDEO"
    else:
        scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"

    out_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../output"))
    os.makedirs(out_dir, exist_ok=True)
    scene.render.filepath = os.path.join(out_dir, "quanzhou_clay_walk.mp4")
    bpy.ops.render.render(animation=True)
    print("Blender 灰模运镜视频已输出:", scene.render.filepath)

    # 额外输出第 1 帧静态图，供 ToAPIs 图生图做构图对齐
    scene.frame_set(scene.frame_start)
    if hasattr(scene.render.image_settings, "media_type"):
        scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    frame1_path = os.path.join(out_dir, "quanzhou_clay_frame1.png")
    scene.render.filepath = frame1_path
    bpy.ops.render.render(write_still=True)
    print("Blender 灰模首帧图已输出:", frame1_path)

if __name__ == "__main__":
    main()
