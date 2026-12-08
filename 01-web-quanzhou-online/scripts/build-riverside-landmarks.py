"""
Blender 5.3.0 精雕脚本：泉州晋江南岸现代地标
1. 「泉州之眼」巨型摩天轮 (ferris-wheel.glb)：双 A 字钢架底座 + 可旋转发光轮辋/辐条/24座舱
2. 滨江 CBD 地标写字楼 (cbd-tower.glb)：裙楼商业底座 + 三段退台玻璃幕墙 + 纵向轮廓灯 + 发光塔冠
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


def make_mat(name, color, roughness=0.5, metallic=0.2, emission=None, emission_strength=0.0):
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


def add_beam(bm, p0, p1, thickness):
    vec = p1 - p0
    length = vec.length
    if length < 0.05:
        return
    mid = (p0 + p1) * 0.5
    quat = vec.normalized().to_track_quat("Z", "Y")
    m = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=thickness, radius2=thickness, depth=length, matrix=m)


def create_obj(name, bm, mat, parent=None, location=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    obj.location = location
    if parent is not None:
        obj.parent = parent
    bpy.context.collection.objects.link(obj)
    return obj


def build_ferris_wheel():
    """「泉州之眼」巨型摩天轮（总高约 62m，轮半径 26m）"""
    mat_steel = make_mat("WheelSteel", (0.85, 0.87, 0.90), roughness=0.35, metallic=0.6)
    mat_base = make_mat("WheelBaseConcrete", (0.45, 0.47, 0.50), roughness=0.82)
    mat_neon_pink = make_mat(
        "WheelNeonPink",
        (0.95, 0.35, 0.72),
        roughness=0.25,
        emission=(1.0, 0.32, 0.68),
        emission_strength=2.2,
    )
    mat_neon_cyan = make_mat(
        "WheelNeonCyan",
        (0.25, 0.85, 1.0),
        roughness=0.25,
        emission=(0.25, 0.82, 1.0),
        emission_strength=2.0,
    )
    mat_cabin_glow = make_mat(
        "CabinGlow",
        (1.0, 0.88, 0.62),
        roughness=0.2,
        emission=(1.0, 0.78, 0.38),
        emission_strength=1.8,
    )

    # 1. 固定底座与 A 字支架
    bm_base = bmesh.new()
    bm_legs = bmesh.new()
    add_box(bm_base, (0.0, 0.0, 1.2), (32.0, 14.0, 2.4), bevel=0.3)

    hub_z = 34.0
    for sy in (-4.8, 4.8):
        hub_pt = Vector((0.0, sy, hub_z))
        for sx in (-12.0, 12.0):
            foot_pt = Vector((sx, sy * 1.15, 2.0))
            add_beam(bm_legs, foot_pt, hub_pt, 0.75)
        # 横向连杆
        add_beam(bm_legs, Vector((-6.0, sy * 1.08, 18.0)), Vector((6.0, sy * 1.08, 18.0)), 0.4)

    # 轮毂中心轴
    add_beam(bm_legs, Vector((0.0, -5.6, hub_z)), Vector((0.0, 5.6, hub_z)), 1.35)

    create_obj("Wheel_Base", bm_base, mat_base)
    create_obj("Wheel_Legs", bm_legs, mat_steel)

    # 2. 旋转转轮节点（中心在 0, 0, 34，便于网页中绕 Y 轴转动）
    rotor = bpy.data.objects.new("Wheel_Rotor", None)
    rotor.location = (0.0, 0.0, hub_z)
    bpy.context.collection.objects.link(rotor)

    bm_rim = bmesh.new()
    bm_spokes = bmesh.new()
    bm_cabins = bmesh.new()

    r_out = 26.5
    r_in = 23.2
    segs = 24
    for i in range(segs):
        a0 = (i / segs) * math.pi * 2.0
        a1 = ((i + 1) / segs) * math.pi * 2.0
        for sy in (-2.4, 2.4):
            p0_out = Vector((math.cos(a0) * r_out, sy, math.sin(a0) * r_out))
            p1_out = Vector((math.cos(a1) * r_out, sy, math.sin(a1) * r_out))
            p0_in = Vector((math.cos(a0) * r_in, sy, math.sin(a0) * r_in))
            p1_in = Vector((math.cos(a1) * r_in, sy, math.sin(a1) * r_in))
            add_beam(bm_rim, p0_out, p1_out, 0.32)
            add_beam(bm_spokes, p0_in, p1_in, 0.24)
            add_beam(bm_spokes, Vector((0.0, sy, 0.0)), p0_out, 0.16)
            add_beam(bm_spokes, p0_in, p0_out, 0.14)

        # 横向支撑杆连接前后轮辋 + 悬挂座舱
        po_front = Vector((math.cos(a0) * r_out, -2.4, math.sin(a0) * r_out))
        po_back = Vector((math.cos(a0) * r_out, 2.4, math.sin(a0) * r_out))
        add_beam(bm_spokes, po_front, po_back, 0.16)

        cabin_pos = Vector((math.cos(a0) * (r_out + 1.2), 0.0, math.sin(a0) * (r_out + 1.2)))
        add_box(bm_cabins, cabin_pos, (2.2, 2.8, 2.4), bevel=0.35)

    create_obj("Wheel_RimGlow", bm_rim, mat_neon_pink, parent=rotor)
    create_obj("Wheel_Spokes", bm_spokes, mat_neon_cyan, parent=rotor)
    create_obj("Wheel_Cabins", bm_cabins, mat_cabin_glow, parent=rotor)


def build_cbd_tower():
    """泉州滨江 CBD 地标写字楼（三段式退台玻璃幕墙大厦，总高 84m）"""
    mat_podium = make_mat("CbdPodium", (0.36, 0.40, 0.46), roughness=0.72)
    mat_glass = make_mat("CbdGlass", (0.14, 0.24, 0.38), roughness=0.12, metallic=0.72)
    mat_mullion = make_mat("CbdMullion", (0.55, 0.58, 0.64), roughness=0.35, metallic=0.65)
    mat_glow_strip = make_mat(
        "CbdGlowStrip",
        (0.35, 0.80, 1.0),
        roughness=0.25,
        emission=(0.30, 0.75, 1.0),
        emission_strength=1.8,
    )
    mat_win_lit = make_mat(
        "CbdWinLit",
        (1.0, 0.86, 0.58),
        roughness=0.3,
        emission=(1.0, 0.80, 0.45),
        emission_strength=1.35,
    )

    bm_podium = bmesh.new()
    bm_glass = bmesh.new()
    bm_mullion = bmesh.new()
    bm_glow = bmesh.new()
    bm_lit = bmesh.new()

    # 1. 四层商业裙楼底座 (Z: 0 ~ 14m)
    add_box(bm_podium, (0.0, 0.0, 7.0), (32.0, 28.0, 14.0), bevel=0.25)
    add_box(bm_lit, (0.0, 0.0, 4.0), (32.2, 24.0, 4.5))
    add_box(bm_glow, (0.0, 0.0, 14.1), (32.4, 28.4, 0.35))

    # 2. 主塔楼三段退台 (Z: 14 ~ 78m)
    tiers = [
        (14.0, 38.0, 22.0, 20.0),
        (38.0, 62.0, 18.0, 16.5),
        (62.0, 78.0, 13.5, 12.5),
    ]
    for z0, z1, tw, td in tiers:
        hz = (z0 + z1) * 0.5
        hh = z1 - z0
        add_box(bm_glass, (0.0, 0.0, hz), (tw, td, hh))

        # 玻璃幕墙横向铝合金楼层腰线 + 亮灯层条
        for lz in range(int(z0) + 4, int(z1), 4):
            add_box(bm_mullion, (0.0, 0.0, lz), (tw + 0.3, td + 0.3, 0.45))
            if (lz // 4) % 3 != 0:
                add_box(bm_lit, (0.0, 0.0, lz + 1.8), (tw + 0.12, td + 0.12, 1.35))

        # 四角纵向发光肋条
        for sx in (-1.0, 1.0):
            for sy in (-1.0, 1.0):
                add_box(bm_glow, (sx * (tw * 0.5 + 0.1), sy * (td * 0.5 + 0.1), hz), (0.35, 0.35, hh))

    # 3. 顶部发光塔冠与信号尖塔 (Z: 78 ~ 88m)
    add_box(bm_mullion, (0.0, 0.0, 80.5), (9.5, 9.0, 5.0), bevel=0.2)
    add_box(bm_glow, (0.0, 0.0, 83.2), (9.8, 9.3, 0.45))
    add_beam(bm_mullion, Vector((0.0, 0.0, 83.0)), Vector((0.0, 0.0, 91.0)), 0.25)

    create_obj("CBD_Podium", bm_podium, mat_podium)
    create_obj("CBD_Glass", bm_glass, mat_glass)
    create_obj("CBD_Mullion", bm_mullion, mat_mullion)
    create_obj("CBD_GlowStrip", bm_glow, mat_glow_strip)
    create_obj("CBD_WinLit", bm_lit, mat_win_lit)


def render_preview(filename, cam_pos, target):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 900
    scene.render.resolution_y = 850
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("RiversideWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.03, 0.06, 0.14, 1.0)
    bg.inputs[1].default_value = 0.9

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 36
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 1.6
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

    clear_scene()
    build_ferris_wheel()
    render_preview("ferris_wheel_preview.png", Vector((48.0, -56.0, 34.0)), Vector((0.0, 0.0, 31.0)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "ferris-wheel.glb"), export_format="GLB", use_selection=False)

    clear_scene()
    build_cbd_tower()
    render_preview("cbd_tower_preview.png", Vector((66.0, -76.0, 48.0)), Vector((0.0, 0.0, 42.0)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "cbd-tower.glb"), export_format="GLB", use_selection=False)

    print("泉州之眼摩天轮与滨江 CBD 大厦 GLB 导出完成")


if __name__ == "__main__":
    main()
