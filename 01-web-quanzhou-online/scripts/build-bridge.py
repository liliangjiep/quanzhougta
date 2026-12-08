"""
Blender 5.3.0 精雕脚本：泉州跨江双肋发光钢拱桥（引桥斜坡 + 两跨主桥）
坐标对齐 QuanzhouCompactCity：
- X 轴桥宽：-7.0..7.0 (14m)
- Y 轴方向：注意 Blender +Y 导出 glTF 为 -Z，Blender -Y 为 +Z。
  为了导出后直接对齐世界 Z: 92..318，我们在 Blender 中沿 -Y 方向铺设桥体（起点 Y=0 对应世界 Z=92，终点 Y=-226 对应世界 Z=318）。
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/bridge.glb"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.7, metallic=0.0, emission=None, emission_strength=0.0):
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


def add_box(bm, pos, size, rot_euler=(0.0, 0.0, 0.0)):
    rot = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def add_cyl(bm, pos, r1, r2, depth, segs=10, rot_euler=(0.0, 0.0, 0.0)):
    rot = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_bridge():
    mat_asphalt = make_mat("BridgeAsphalt", (0.14, 0.16, 0.20), roughness=0.88)
    mat_concrete = make_mat("BridgeConcrete", (0.62, 0.63, 0.65), roughness=0.82)
    mat_arch = make_mat(
        "BridgeArchGlow",
        (0.95, 0.38, 0.12),
        roughness=0.35,
        metallic=0.45,
        emission=(1.0, 0.42, 0.10),
        emission_strength=1.4,
    )
    mat_gold = make_mat(
        "BridgeGoldLamp",
        (1.0, 0.78, 0.30),
        roughness=0.25,
        emission=(1.0, 0.75, 0.25),
        emission_strength=1.8,
    )

    bm_asphalt = bmesh.new()
    bm_concrete = bmesh.new()
    bm_arch = bmesh.new()
    bm_gold = bmesh.new()

    # 1. 引桥斜坡 (Y: 0 -> -26, Z: 0 -> 6.5)
    ramp_len = math.hypot(26.0, 6.5)
    ramp_ang = math.atan2(6.5, 26.0)
    add_box(bm_asphalt, (0.0, -13.0, 3.05), (13.6, ramp_len, 0.55), (-ramp_ang, 0.0, 0.0))
    for sx in (-6.85, 6.85):
        add_box(bm_concrete, (sx, -13.0, 3.55), (0.45, ramp_len, 0.9), (-ramp_ang, 0.0, 0.0))

    # 2. 主桥面 (Y: -26 -> -226, Z: 6.5)
    add_box(bm_asphalt, (0.0, -126.0, 6.1), (14.2, 200.0, 0.8))
    # 中央双黄线 & 两侧护栏
    add_box(bm_gold, (0.0, -126.0, 6.52), (0.22, 200.0, 0.04))
    for sx in (-6.95, 6.95):
        add_box(bm_concrete, (sx, -126.0, 6.95), (0.5, 200.0, 1.0))
        add_box(bm_gold, (sx, -126.0, 7.52), (0.28, 200.0, 0.16))

    # 3. 承台桥墩 (在桥面下水里)
    for py in (-36.0, -126.0, -216.0):
        add_box(bm_concrete, (0.0, py, 2.2), (14.6, 4.2, 7.6))
        add_box(bm_concrete, (0.0, py, -1.2), (16.2, 6.0, 1.4))

    # 4. 两跨双肋钢拱圈 + 竖向吊杆 + 横撑 (Y中心: -76 和 -176, 每跨 90m)
    for cy in (-76.0, -176.0):
        span_half = 45.0
        arch_h = 26.0
        segs = 18

        for sx in (-6.4, 6.4):
            prev_pt = None
            for i in range(segs + 1):
                t = i / segs
                dy = -span_half + t * (span_half * 2.0)
                # 抛物线拱形
                norm = dy / span_half
                z = 6.5 + arch_h * (1.0 - norm * norm)
                pt = Vector((sx, cy + dy, z))
                if prev_pt is not None:
                    mid = (prev_pt + pt) * 0.5
                    vec = pt - prev_pt
                    ang_x = math.atan2(vec.z, vec.y)
                    # 外拱肋 + 副拱肋
                    add_box(bm_arch, mid, (1.1, vec.length * 1.05, 1.15), (ang_x, 0.0, 0.0))
                # 竖向吊杆
                if 1 < i < segs and i % 2 == 0:
                    rod_h = z - 6.5
                    add_cyl(bm_gold, (sx, cy + dy, 6.5 + rod_h * 0.5), 0.12, 0.12, rod_h, segs=6)
                prev_pt = pt

        # 拱顶 K 字横撑连接左右拱肋
        for ky in (-18.0, 0.0, 18.0):
            norm = ky / span_half
            kz = 6.5 + arch_h * (1.0 - norm * norm)
            add_box(bm_arch, (0.0, cy + ky, kz), (12.8, 0.9, 0.8))

    # 5. 桥面双排发光路灯柱
    for ly in range(-32, -222, 18):
        for sx in (-6.6, 6.6):
            add_cyl(bm_concrete, (sx, ly, 9.2), 0.14, 0.1, 4.4, segs=8)
            add_box(bm_gold, (sx - math.copysign(0.55, sx), ly, 11.2), (1.1, 0.25, 0.18))

    create_obj("Bridge_Asphalt", bm_asphalt, mat_asphalt)
    create_obj("Bridge_Concrete", bm_concrete, mat_concrete)
    create_obj("Bridge_ArchGlow", bm_arch, mat_arch)
    create_obj("Bridge_GoldLamp", bm_gold, mat_gold)


def render_preview(filename):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 650
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("BridgeWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.03, 0.06, 0.14, 1.0)
    bg.inputs[1].default_value = 1.0

    cam_data = bpy.data.cameras.new("BridgeCam")
    cam_data.lens = 34
    cam_obj = bpy.data.objects.new("BridgeCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((82.0, -35.0, 38.0))
    target = Vector((0.0, -125.0, 12.0))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 1.8
    so = bpy.data.objects.new("Sun", sd)
    so.rotation_euler = (math.radians(52), math.radians(15), math.radians(30))
    bpy.context.collection.objects.link(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(so, do_unlink=True)


def main():
    clear_scene()
    build_bridge()
    render_preview("bridge_preview.png")

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("跨江大桥 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
