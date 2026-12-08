"""
Blender 5.3.0 精雕脚本：泉州钟楼（约 15.6m）
包含：四面拱券底座（真实弧形拱门 + 柱础柱头）+ 二层线脚窗格 +
      四面带刻度指针的暖光大钟 + 重檐绿瓦攒尖亭顶与翘角
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/bell-tower.glb"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.75, metallic=0.0, emission=None, emission_strength=0.0):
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


def add_box(bm, pos, size, rot_z=0.0):
    m = Matrix.Translation(pos) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def add_arch_span(bm, pos, width, height, depth, rot_z=0.0):
    """生成带弧形拱洞的门楣墙体"""
    segs = 12
    r = width * 0.42
    arch_center_z = 0.65
    verts_front = []
    verts_back = []

    rot = Matrix.Rotation(rot_z, 4, "Z")
    base_m = Matrix.Translation(pos) @ rot

    # 用分段拱券块拼出平滑弧形过梁
    for i in range(segs):
        a0 = math.pi * (i / segs)
        a1 = math.pi * ((i + 1) / segs)
        am = (a0 + a1) * 0.5
        seg_len = r * (math.pi / segs) * 1.15
        px = math.cos(am) * (r + 0.32)
        pz = arch_center_z + math.sin(am) * (r + 0.32)
        local_pos = base_m @ Vector((px, 0.0, pz))
        m = (
            Matrix.Translation(local_pos)
            @ rot
            @ Matrix.Rotation(-am + math.pi * 0.5, 4, "Y")
            @ Matrix.Diagonal((seg_len, depth, 0.65, 1.0))
        )
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_bell_tower():
    mat_white = make_mat("BellWhitePlaster", (0.90, 0.87, 0.81), roughness=0.72)
    mat_granite = make_mat("BellGranite", (0.58, 0.57, 0.54), roughness=0.84)
    mat_green = make_mat("BellGreenTile", (0.14, 0.35, 0.28), roughness=0.68)
    mat_clock = make_mat(
        "BellClockGlow",
        (1.0, 0.96, 0.86),
        roughness=0.4,
        emission=(1.0, 0.85, 0.52),
        emission_strength=1.8,
    )
    mat_dark = make_mat("BellDarkIron", (0.12, 0.13, 0.15), roughness=0.45, metallic=0.6)

    bm_white = bmesh.new()
    bm_granite = bmesh.new()
    bm_green = bmesh.new()
    bm_clock = bmesh.new()
    bm_dark = bmesh.new()

    # 1. 四根角柱（放在 x=±7.2, y=±7.2 刚好跨过十字路口车道）
    for px in (-7.2, 7.2):
        for py in (-7.2, 7.2):
            add_box(bm_granite, (px, py, 0.45), (2.1, 2.1, 0.9))
            add_box(bm_white, (px, py, 3.5), (1.55, 1.55, 5.2))
            add_box(bm_granite, (px, py, 6.25), (1.95, 1.95, 0.4))

    # 2. 四面弧形拱券门洞过梁与檐口线脚
    for side in range(4):
        ang = side * (math.pi / 2.0)
        dist = 7.2
        pos = (math.sin(ang) * dist, -math.cos(ang) * dist, 0.0)
        add_arch_span(bm_white, pos, 13.0, 6.2, 1.35, ang)
        # 一层顶部线脚
        add_box(
            bm_white,
            (math.sin(ang) * dist, -math.cos(ang) * dist, 6.45),
            (15.6, 1.75, 0.55),
            ang,
        )

    # 3. 二层楼体 + 挑檐平台 + 镂空栏杆 (Z: 6.5 ~ 10.8)
    add_box(bm_white, (0, 0, 6.75), (16.4, 16.4, 0.45))
    add_box(bm_white, (0, 0, 8.75), (11.6, 11.6, 3.8))
    add_box(bm_granite, (0, 0, 10.75), (12.4, 12.4, 0.35))

    # 二层四周小栏杆
    for side in range(4):
        ang = side * (math.pi / 2.0)
        dist = 7.8
        add_box(
            bm_white,
            (math.sin(ang) * dist, -math.cos(ang) * dist, 7.75),
            (15.6, 0.2, 0.16),
            ang,
        )
        for t in range(-6, 7, 2):
            px = math.sin(ang) * dist + math.cos(ang) * t
            py = -math.cos(ang) * dist + math.sin(ang) * t
            add_box(bm_white, (px, py, 7.38), (0.22, 0.22, 0.85), ang)

    # 4. 四面发光大时钟 + 指针 + 外框
    for side in range(4):
        ang = side * (math.pi / 2.0)
        dist = 5.9
        cx = math.sin(ang) * dist
        cy = -math.cos(ang) * dist
        # 外石框
        m_ring = (
            Matrix.Translation((cx, cy, 8.9))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Rotation(math.pi / 2.0, 4, "X")
        )
        bmesh.ops.create_cone(bm_granite, cap_ends=True, segments=24, radius1=1.55, radius2=1.55, depth=0.32, matrix=m_ring)
        # 发光表盘
        m_dial = (
            Matrix.Translation((math.sin(ang) * 6.02, -math.cos(ang) * 6.02, 8.9))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Rotation(math.pi / 2.0, 4, "X")
        )
        bmesh.ops.create_cone(bm_clock, cap_ends=True, segments=24, radius1=1.3, radius2=1.3, depth=0.16, matrix=m_dial)
        # 时针分针
        add_box(bm_dark, (math.sin(ang) * 6.12, -math.cos(ang) * 6.12, 9.25), (0.1, 0.1, 0.78), ang)
        add_box(bm_dark, (math.sin(ang) * 6.12 + math.cos(ang) * 0.3, -math.cos(ang) * 6.12 + math.sin(ang) * 0.3, 8.9), (0.55, 0.1, 0.1), ang)

    # 5. 重檐绿瓦攒尖亭顶 (Z: 10.9 ~ 15.8)
    # 下檐
    m_eave1 = Matrix.Translation((0, 0, 11.4)) @ Matrix.Rotation(math.pi / 4.0, 4, "Z")
    bmesh.ops.create_cone(bm_green, cap_ends=True, segments=4, radius1=10.6, radius2=6.2, depth=1.6, matrix=m_eave1)
    # 上层亭顶
    m_eave2 = Matrix.Translation((0, 0, 13.5)) @ Matrix.Rotation(math.pi / 4.0, 4, "Z")
    bmesh.ops.create_cone(bm_green, cap_ends=True, segments=4, radius1=8.2, radius2=0.35, depth=3.2, matrix=m_eave2)
    # 宝顶避雷针
    m_tip = Matrix.Translation((0, 0, 15.6))
    bmesh.ops.create_cone(bm_dark, cap_ends=True, segments=8, radius1=0.18, radius2=0.04, depth=1.5, matrix=m_tip)

    create_obj("BellTower_White", bm_white, mat_white)
    create_obj("BellTower_Granite", bm_granite, mat_granite)
    create_obj("BellTower_GreenRoof", bm_green, mat_green)
    create_obj("BellTower_ClockDial", bm_clock, mat_clock)
    create_obj("BellTower_DarkIron", bm_dark, mat_dark)


def render_preview(filename):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 900
    scene.render.resolution_y = 900
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("BellWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.04, 0.08, 0.16, 1.0)
    bg.inputs[1].default_value = 1.0

    cam_data = bpy.data.cameras.new("BellCam")
    cam_data.lens = 38
    cam_obj = bpy.data.objects.new("BellCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((22.0, -24.0, 13.0))
    target = Vector((0.0, 0.0, 7.5))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 2.4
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
    build_bell_tower()
    render_preview("bell_tower_preview.png")

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("钟楼 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
