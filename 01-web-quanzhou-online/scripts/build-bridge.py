"""
Blender 5.3.0 1:1 精雕脚本：泉州晋江大桥（世界首座“开”字形独塔双索面斜拉桥）
包含：
- 江心大型主承台 + 辅助桥墩
- “开”字形独塔：两根曲面收分主塔柱 + 下中上横梁 + 顶部两端高翘闽南燕尾脊
- 立体发光「晋江大桥」四个大字（南北双面挂载于主塔上横梁）
- 双索面 72 根扇形斜拉钢索
- 鱼腹式流线型桥身 + 引桥斜坡（兼容小电驴上桥）+ 车道标线 + 双排路灯与轮廓灯带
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


def add_cyl(bm, pos, r1, r2, depth, segs=10, rot_euler=(0.0, 0.0, 0.0)):
    rot = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def add_cable(bm, p0, p1, radius=0.09):
    vec = p1 - p0
    length = vec.length
    if length < 0.1:
        return
    mid = (p0 + p1) * 0.5
    quat = vec.normalized().to_track_quat("Z", "Y")
    m = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=radius, radius2=radius, depth=length, matrix=m)


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def create_bridge_sign_text(name, text, pos, rot_euler, mat):
    """在主塔上横梁创建 3D 立体「晋江大桥」大字"""
    curve = bpy.data.curves.new(name + "_Curve", type="FONT")
    curve.body = text
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = 3.05
    curve.space_character = 1.18
    curve.extrude = 0.24
    curve.bevel_depth = 0.03

    font_candidates = [
        "C:/Windows/Fonts/msyhbd.ttc",
        "C:/Windows/Fonts/simhei.ttf",
        "C:/Windows/Fonts/msyh.ttc",
    ]
    for fp in font_candidates:
        if os.path.exists(fp):
            curve.font = bpy.data.fonts.load(fp)
            break

    txt_obj = bpy.data.objects.new(name, curve)
    txt_obj.location = pos
    txt_obj.rotation_euler = rot_euler
    bpy.context.collection.objects.link(txt_obj)

    # 转为 Mesh 并赋材质
    bpy.context.view_layer.objects.active = txt_obj
    txt_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    txt_obj.data.materials.append(mat)
    txt_obj.select_set(False)
    return txt_obj


def build_jinjiang_bridge():
    mat_asphalt = make_mat("BridgeAsphalt", (0.15, 0.17, 0.21), roughness=0.88)
    mat_tower = make_mat("TowerConcrete", (0.84, 0.85, 0.87), roughness=0.68)
    mat_pier = make_mat("BridgePier", (0.58, 0.60, 0.63), roughness=0.82)
    mat_cable = make_mat(
        "StayCable",
        (0.88, 0.90, 0.94),
        roughness=0.32,
        metallic=0.75,
        emission=(0.85, 0.92, 1.0),
        emission_strength=0.45,
    )
    mat_neon_amber = make_mat(
        "BridgeNeonAmber",
        (1.0, 0.68, 0.22),
        roughness=0.25,
        emission=(1.0, 0.62, 0.16),
        emission_strength=1.8,
    )
    mat_sign_red = make_mat(
        "BridgeSignRed",
        (0.95, 0.18, 0.14),
        roughness=0.3,
        emission=(1.0, 0.22, 0.15),
        emission_strength=2.2,
    )
    mat_white = make_mat("BridgeRoadLine", (0.92, 0.93, 0.95), roughness=0.6)

    bm_asphalt = bmesh.new()
    bm_tower = bmesh.new()
    bm_pier = bmesh.new()
    bm_cable = bmesh.new()
    bm_amber = bmesh.new()
    bm_white = bmesh.new()

    # =====================================================
    # 1. 引桥斜坡 (Y: 0 -> -26, Z: 0 -> 6.5) + 主桥面 (Y: -26 -> -226, Z: 6.5)
    # =====================================================
    ramp_len = math.hypot(26.0, 6.5)
    ramp_ang = math.atan2(6.5, 26.0)
    add_box(bm_asphalt, (0.0, -13.0, 3.05), (14.0, ramp_len, 0.55), (-ramp_ang, 0.0, 0.0))
    for sx in (-7.1, 7.1):
        add_box(bm_pier, (sx, -13.0, 3.55), (0.45, ramp_len, 0.9), (-ramp_ang, 0.0, 0.0))

    # 主桥鱼腹式流线箱梁（略宽 15.6m 显大气，外侧斜面抗风箱梁）
    add_box(bm_asphalt, (0.0, -126.0, 6.22), (14.4, 200.0, 0.55))
    add_box(bm_pier, (0.0, -126.0, 5.55), (16.4, 200.0, 0.9), bevel=0.18)
    add_box(bm_pier, (0.0, -126.0, 4.9), (11.2, 200.0, 0.65))

    # 车道标线（双黄中心线 + 虚线 + 边线）
    add_box(bm_amber, (-0.16, -126.0, 6.51), (0.14, 200.0, 0.03))
    add_box(bm_amber, (0.16, -126.0, 6.51), (0.14, 200.0, 0.03))
    for sx in (-6.6, 6.6):
        add_box(bm_white, (sx, -126.0, 6.51), (0.14, 200.0, 0.03))
    for dy in range(-30, -222, 10):
        for lx in (-3.3, 3.3):
            add_box(bm_white, (lx, dy, 6.51), (0.12, 4.2, 0.03))

    # 护栏与桥侧连续夜景光带
    for sx in (-7.45, 7.45):
        add_box(bm_tower, (sx, -126.0, 6.95), (0.42, 200.0, 0.95))
        add_box(bm_amber, (sx + math.copysign(0.28, sx), -126.0, 5.75), (0.18, 200.0, 0.24))

    # =====================================================
    # 2. 江心主承台与辅助桥墩
    # =====================================================
    tower_y = -126.0
    # 主塔水下/水面大承台
    add_box(bm_pier, (0.0, tower_y, 0.2), (24.0, 12.0, 3.6), bevel=0.35)
    add_box(bm_pier, (0.0, tower_y, 3.4), (20.5, 7.5, 3.2), bevel=0.25)
    # 辅助桥墩
    for py in (-36.0, -76.0, -176.0, -216.0):
        for px in (-4.8, 4.8):
            add_box(bm_pier, (px, py, 2.2), (2.4, 2.4, 6.6))
        add_box(bm_pier, (0.0, py, -1.0), (14.0, 4.2, 1.4))

    # =====================================================
    # 3. 世界首创「开」字形独塔（带闽南燕尾脊翘角）
    # =====================================================
    # 两根主塔柱 (X: ±8.4m 底部 -> ±7.6m 顶部略内收，总高 58m)
    segs = 14
    for sx in (-1.0, 1.0):
        for i in range(segs):
            t0 = i / segs
            t1 = (i + 1) / segs
            z0 = 1.5 + t0 * 56.5
            z1 = 1.5 + t1 * 56.5
            x0 = sx * (8.8 - t0 * 1.1)
            x1 = sx * (8.8 - t1 * 1.1)
            w = 3.2 - t0 * 0.9
            d = 4.2 - t0 * 1.2
            add_box(
                bm_tower,
                ((x0 + x1) * 0.5, tower_y, (z0 + z1) * 0.5),
                (w, d, (z1 - z0) * 1.03),
                bevel=0.15,
            )
        # 主塔竖向轮廓灯带（严格贴合收分塔柱表面，不悬空）
        for i in range(segs):
            t0 = i / segs
            t1 = (i + 1) / segs
            z0 = 2.0 + t0 * 48.5
            z1 = 2.0 + t1 * 48.5
            x_cur = sx * (8.8 - ((t0 + t1) * 0.5) * 1.1)
            d_cur = (4.2 - ((t0 + t1) * 0.5) * 1.2) * 0.5 + 0.08
            add_box(bm_amber, (x_cur, tower_y - d_cur, (z0 + z1) * 0.5), (0.24, 0.14, (z1 - z0) * 1.02))
            add_box(bm_amber, (x_cur, tower_y + d_cur, (z0 + z1) * 0.5), (0.24, 0.14, (z1 - z0) * 1.02))

    # 「开」字形双道横梁：中横梁 (Z = 38m) 与 顶横梁 (Z = 50.5m)
    # 中横梁（拉通两主柱）
    add_box(bm_tower, (0.0, tower_y, 38.0), (18.2, 2.8, 2.6), bevel=0.18)
    add_box(bm_amber, (0.0, tower_y - 1.48, 38.0), (17.8, 0.14, 0.35))
    add_box(bm_amber, (0.0, tower_y + 1.48, 38.0), (17.8, 0.14, 0.35))

    # 顶横梁 + 两端高高翘起的闽南燕尾脊「翘角」（「开」字最上横！）
    add_box(bm_tower, (0.0, tower_y, 50.5), (25.0, 3.0, 3.2), bevel=0.22)
    add_box(bm_amber, (0.0, tower_y - 1.58, 51.8), (24.4, 0.16, 0.32))
    add_box(bm_amber, (0.0, tower_y + 1.58, 51.8), (24.4, 0.16, 0.32))

    # 两端闽南燕尾脊翘角（向上扬起约 28 度，极具辨识度）
    for sx in (-1.0, 1.0):
        add_box(
            bm_tower,
            (sx * 14.8, tower_y, 52.6),
            (6.2, 2.6, 2.2),
            (0.0, math.radians(-sx * 26), 0.0),
            bevel=0.18,
        )
        add_box(
            bm_amber,
            (sx * 14.9, tower_y - 1.38, 53.3),
            (5.8, 0.16, 0.28),
            (0.0, math.radians(-sx * 26), 0.0),
        )
        add_box(
            bm_amber,
            (sx * 14.9, tower_y + 1.38, 53.3),
            (5.8, 0.16, 0.28),
            (0.0, math.radians(-sx * 26), 0.0),
        )
        # 塔柱顶端小宝顶收头
        add_box(bm_tower, (sx * 7.7, tower_y, 59.2), (2.2, 2.8, 2.8), bevel=0.15)

    # =====================================================
    # 4. 双索面 72 根扇形斜拉钢索
    # =====================================================
    num_cables_per_side = 18
    for sx in (-1.0, 1.0):
        anchor_x = sx * 7.8
        deck_x = sx * 7.1
        for dir_y in (-1.0, 1.0):
            for k in range(num_cables_per_side):
                t = k / (num_cables_per_side - 1)
                # 塔上锚固高度 26m -> 49m
                az = 26.0 + t * 23.0
                # 桥面锚固距离 14m -> 88m
                dy = dir_y * (14.0 + t * 74.0)
                p_tower = Vector((anchor_x, tower_y, az))
                p_deck = Vector((deck_x, tower_y + dy, 6.6))
                add_cable(bm_cable, p_tower, p_deck, radius=0.085)

    # =====================================================
    # 5. 桥面双排高杆路灯
    # =====================================================
    for ly in range(-32, -222, 20):
        for sx in (-7.2, 7.2):
            add_cyl(bm_pier, (sx, ly, 9.6), 0.13, 0.09, 5.2, segs=8)
            add_box(bm_amber, (sx - math.copysign(0.65, sx), ly, 12.1), (1.3, 0.26, 0.18))

    create_obj("JinjiangBridge_Asphalt", bm_asphalt, mat_asphalt)
    create_obj("JinjiangBridge_Tower", bm_tower, mat_tower)
    create_obj("JinjiangBridge_Pier", bm_pier, mat_pier)
    create_obj("JinjiangBridge_Cables", bm_cable, mat_cable)
    create_obj("JinjiangBridge_AmberGlow", bm_amber, mat_neon_amber)
    create_obj("JinjiangBridge_RoadLines", bm_white, mat_white)

    # =====================================================
    # 6. 主塔上横梁「晋江大桥」立体发光大字（南北双面可见）
    # =====================================================
    create_bridge_sign_text(
        "Sign_North",
        "晋江大桥",
        (0.0, tower_y + 1.75, 50.35),
        (math.radians(90), 0.0, math.radians(180)),
        mat_sign_red,
    )
    create_bridge_sign_text(
        "Sign_South",
        "晋江大桥",
        (0.0, tower_y - 1.75, 50.35),
        (math.radians(90), 0.0, 0.0),
        mat_sign_red,
    )


def render_preview(filename, is_night=False):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1100
    scene.render.resolution_y = 680
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("JinjiangBridgeWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if is_night:
        bg.inputs[0].default_value = (0.02, 0.05, 0.12, 1.0)
        bg.inputs[1].default_value = 0.8
    else:
        bg.inputs[0].default_value = (0.55, 0.75, 0.92, 1.0)
        bg.inputs[1].default_value = 1.2

    cam_data = bpy.data.cameras.new("BridgeCam")
    cam_data.lens = 35
    cam_obj = bpy.data.objects.new("BridgeCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((88.0, -32.0, 42.0))
    target = Vector((0.0, -126.0, 26.0))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 0.8 if is_night else 2.8
    so = bpy.data.objects.new("Sun", sd)
    so.rotation_euler = (math.radians(52), math.radians(15), math.radians(32))
    bpy.context.collection.objects.link(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(so, do_unlink=True)


def main():
    clear_scene()
    build_jinjiang_bridge()
    render_preview("jinjiang_bridge_day.png", is_night=False)
    render_preview("jinjiang_bridge_night.png", is_night=True)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("泉州晋江大桥 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
