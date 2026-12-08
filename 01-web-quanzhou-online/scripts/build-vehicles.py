"""
Blender 5.3.0 精雕脚本：
1. 外卖小电驴（scooter.glb）：曲面车头挡风板 + 坐垫 + 踏板 + 后座外卖保温箱 + 轮毂 + 发光大灯
2. 现代小汽车（car.glb）：流线型车身 + 倾斜挡风玻璃 + 四轮毂 + 前后大灯
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.4, metallic=0.2, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(bm, pos, size, rot_euler=(0.0, 0.0, 0.0), bevel=0.0):
    rot = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES")


def add_wheel(bm_tire, bm_rim, pos, radius, width):
    rot = Matrix.Rotation(math.pi / 2.0, 4, "Y")
    m = Matrix.Translation(pos) @ rot
    bmesh.ops.create_cone(bm_tire, cap_ends=True, segments=18, radius1=radius, radius2=radius, depth=width, matrix=m)
    bmesh.ops.create_cone(bm_rim, cap_ends=True, segments=14, radius1=radius * 0.58, radius2=radius * 0.58, depth=width * 1.05, matrix=m)


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_scooter():
    """在 Blender 中正面朝 -Y（导出 glTF 后为 +Z）"""
    mat_body = make_mat("ScooterBlue", (0.08, 0.62, 0.92), roughness=0.28, metallic=0.35)
    mat_dark = make_mat("ScooterDark", (0.10, 0.11, 0.13), roughness=0.75)
    mat_rim = make_mat("ScooterRim", (0.78, 0.80, 0.84), roughness=0.25, metallic=0.85)
    mat_box = make_mat("DeliveryBox", (0.96, 0.68, 0.08), roughness=0.45)
    mat_lamp = make_mat("ScooterLamp", (1.0, 0.98, 0.85), emission=(1.0, 0.92, 0.65), emission_strength=2.5)
    mat_tail = make_mat("ScooterTail", (0.9, 0.1, 0.1), emission=(1.0, 0.15, 0.1), emission_strength=2.0)

    bm_body = bmesh.new()
    bm_dark = bmesh.new()
    bm_rim = bmesh.new()
    bm_box = bmesh.new()
    bm_lamp = bmesh.new()
    bm_tail = bmesh.new()

    # 前后轮
    add_wheel(bm_dark, bm_rim, (0.0, -0.68, 0.25), 0.25, 0.14)
    add_wheel(bm_dark, bm_rim, (0.0, 0.68, 0.25), 0.25, 0.14)

    # 踏板与车尾外壳
    add_box(bm_dark, (0.0, 0.0, 0.30), (0.48, 0.72, 0.08), bevel=0.02)
    add_box(bm_body, (0.0, 0.42, 0.56), (0.50, 0.78, 0.36), bevel=0.06)
    # 黑色皮革坐垫
    add_box(bm_dark, (0.0, 0.22, 0.80), (0.38, 0.56, 0.14), bevel=0.04)

    # 前倾斜挡风板 + 龙头车把 + 后视镜
    add_box(bm_body, (0.0, -0.58, 0.72), (0.44, 0.24, 0.68), (math.radians(-16), 0, 0), bevel=0.05)
    add_box(bm_dark, (0.0, -0.48, 1.12), (0.76, 0.08, 0.08), bevel=0.02)
    for sx in (-0.34, 0.34):
        add_box(bm_dark, (sx, -0.48, 1.24), (0.03, 0.03, 0.18))
        add_box(bm_dark, (sx, -0.48, 1.34), (0.14, 0.05, 0.09), bevel=0.01)

    # 车头灯 & 尾灯
    add_box(bm_lamp, (0.0, -0.71, 0.88), (0.22, 0.08, 0.14), bevel=0.02)
    add_box(bm_tail, (0.0, 0.82, 0.64), (0.24, 0.06, 0.10), bevel=0.01)

    # 后座亮黄色外卖保温箱
    add_box(bm_box, (0.0, 0.66, 0.98), (0.46, 0.44, 0.40), bevel=0.03)

    create_obj("Scooter_Body", bm_body, mat_body)
    create_obj("Scooter_Dark", bm_dark, mat_dark)
    create_obj("Scooter_Rim", bm_rim, mat_rim)
    create_obj("Scooter_Box", bm_box, mat_box)
    create_obj("Scooter_Lamp", bm_lamp, mat_lamp)
    create_obj("Scooter_Tail", bm_tail, mat_tail)


def build_car():
    """流线型现代小汽车（正面朝 -Y）"""
    mat_paint = make_mat("CarPaint", (0.85, 0.88, 0.92), roughness=0.22, metallic=0.55)
    mat_glass = make_mat("CarGlass", (0.10, 0.14, 0.20), roughness=0.08, metallic=0.75)
    mat_dark = make_mat("CarDark", (0.08, 0.09, 0.10), roughness=0.82)
    mat_rim = make_mat("CarRim", (0.80, 0.82, 0.86), roughness=0.22, metallic=0.9)
    mat_lamp = make_mat("CarLamp", (1.0, 0.98, 0.88), emission=(1.0, 0.95, 0.72), emission_strength=2.5)
    mat_tail = make_mat("CarTail", (0.9, 0.1, 0.1), emission=(1.0, 0.15, 0.1), emission_strength=2.2)

    bm_paint = bmesh.new()
    bm_glass = bmesh.new()
    bm_dark = bmesh.new()
    bm_rim = bmesh.new()
    bm_lamp = bmesh.new()
    bm_tail = bmesh.new()

    # 下车身（带圆润倒角）
    add_box(bm_paint, (0.0, 0.0, 0.62), (1.84, 4.18, 0.62), bevel=0.12)
    # 黑色底盘防擦条
    add_box(bm_dark, (0.0, 0.0, 0.30), (1.78, 4.10, 0.16), bevel=0.03)
    # 上座舱（略微收窄并后移）
    add_box(bm_glass, (0.0, 0.25, 1.15), (1.56, 2.25, 0.56), bevel=0.14)
    # 车顶盖
    add_box(bm_paint, (0.0, 0.28, 1.42), (1.42, 1.55, 0.08), bevel=0.03)

    # 4 轮子
    for wx in (-0.88, 0.88):
        for wy in (-1.28, 1.28):
            add_wheel(bm_dark, bm_rim, (wx, wy, 0.34), 0.34, 0.22)

    # 前大灯 + 进气格栅 + 尾灯
    add_box(bm_dark, (0.0, -2.10, 0.54), (0.86, 0.06, 0.22), bevel=0.02)
    for sx in (-0.64, 0.64):
        add_box(bm_lamp, (sx, -2.09, 0.66), (0.34, 0.08, 0.16), bevel=0.02)
        add_box(bm_tail, (sx, 2.09, 0.68), (0.36, 0.08, 0.14), bevel=0.02)

    create_obj("Car_Paint", bm_paint, mat_paint)
    create_obj("Car_Glass", bm_glass, mat_glass)
    create_obj("Car_Dark", bm_dark, mat_dark)
    create_obj("Car_Rim", bm_rim, mat_rim)
    create_obj("Car_Lamp", bm_lamp, mat_lamp)
    create_obj("Car_Tail", bm_tail, mat_tail)


def render_preview(filename, cam_pos, target):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 800
    scene.render.resolution_y = 600
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("VehWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.14, 0.18, 0.25, 1.0)
    bg.inputs[1].default_value = 1.1

    cam_data = bpy.data.cameras.new("VehCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("VehCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 2.5
    so = bpy.data.objects.new("Sun", sd)
    so.rotation_euler = (math.radians(52), math.radians(15), math.radians(30))
    bpy.context.collection.objects.link(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(so, do_unlink=True)


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)

    # 1. 小电驴
    clear_scene()
    build_scooter()
    render_preview("scooter_preview.png", Vector((2.2, -2.4, 1.4)), Vector((0.0, 0.0, 0.65)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "scooter.glb"), export_format="GLB", use_selection=False)

    # 2. 小汽车
    clear_scene()
    build_car()
    render_preview("car_preview.png", Vector((4.2, -5.0, 2.1)), Vector((0.0, 0.0, 0.75)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "car.glb"), export_format="GLB", use_selection=False)

    print("小电驴与小汽车 GLB 导出完成")


if __name__ == "__main__":
    main()
