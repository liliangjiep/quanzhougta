"""
Blender 5.3.0 高精度角色、特色载具、传统渔船与沿街商铺精雕脚本：
彻底消灭场景内所有用 Three.js BoxGeometry 临时拼凑的“方块火柴人”、“方块小白车”、“方块渔船”与“方块商亭”：
1. stylized-citizen.glb (圆润拟真 3D 潮流市民角色，带肩/胯精确关节枢轴，支持捏脸换装与行走挥手动画)
2. quanzhou-xiaobai.glb (泉州古城名片「小白」敞篷电动观光巴士：圆润流线车头、敞篷扶手、三排软包座椅、方向盘、五辐轮毂)
3. minnan-fishing-boat.glb (闽南蟳埔彩绘翘头福船渔船：逐截面放样流线弯曲船壳、龙目船眼、拱形竹篷驾驶舱、桅杆渔火灯笼)
4. minnan-street-stall.glb (闽南飞檐木构古早味小吃/茶铺亭：弧面青瓦燕尾顶、雕花挂落、双口不锈钢汤锅、玻璃配料柜、八仙桌圆凳)
5. modern-convenience-kiosk.glb (现代圆角铝板落地玻璃 24H 便利店：室内多层发光冷柜商品架、收银台、店外遮阳伞咖啡桌椅)
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def rot_mat(rx=0.0, ry=0.0, rz=0.0):
    return Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")


def add_box(bm, pos, size, rot=(0.0, 0.0, 0.0), bevel=0.0, segs=3):
    m = Matrix.Translation(pos) @ rot_mat(*rot) @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segs, affect="EDGES")
    return ret["verts"]


def add_cyl(bm, pos, r1, r2, depth, segs=16, rot=(0.0, 0.0, 0.0), cap=True):
    m = Matrix.Translation(pos) @ rot_mat(*rot)
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def add_sphere(bm, pos, radius, u_segs=18, v_segs=14, scale=(1.0, 1.0, 1.0), rot=(0.0, 0.0, 0.0)):
    m = Matrix.Translation(pos) @ rot_mat(*rot) @ Matrix.Diagonal((*scale, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)


def finish_obj(name, bm, mat, location=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def export_glb(filename):
    path = os.path.join(MODELS_DIR, filename)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False)
    print(f"[OK] Exported {filename} ({round(os.path.getsize(path) / 1024, 1)} KB)")


# ==============================================================================
# 1. 圆润拟真 3D 潮流市民角色 (stylized-citizen.glb，正面朝 -Y => Three.js +Z)
# ==============================================================================
def build_stylized_citizen():
    clear_scene()
    mat_skin = make_mat("CharSkin", (0.96, 0.80, 0.66), roughness=0.62)
    mat_hair = make_mat("CharHair", (0.11, 0.14, 0.20), roughness=0.72)
    mat_torso = make_mat("CharShirt", (0.85, 0.16, 0.16), roughness=0.65)
    mat_inner = make_mat("CharInnerTee", (0.95, 0.96, 0.98), roughness=0.6)
    mat_pants = make_mat("CharPants", (0.12, 0.22, 0.52), roughness=0.75)
    mat_shoe = make_mat("CharSneaker", (0.94, 0.95, 0.97), roughness=0.48)
    mat_dark = make_mat("CharEyeDark", (0.06, 0.08, 0.11), roughness=0.25)

    # 1. 头部与颈部 (Char_Head)
    bm_head = bmesh.new()
    add_cyl(bm_head, (0, 0, 1.44), 0.085, 0.095, 0.16, segs=14)  # 颈部
    add_sphere(bm_head, (0, 0, 1.66), 0.21, u_segs=22, v_segs=16, scale=(0.94, 0.96, 1.06))  # 圆润脸庞
    add_sphere(bm_head, (0, -0.205, 1.63), 0.032, u_segs=10, v_segs=8, scale=(0.85, 1.1, 1.0))  # 立体鼻头
    for sx in (-0.195, 0.195):
        add_sphere(bm_head, (sx, 0.01, 1.65), 0.042, u_segs=10, v_segs=8, scale=(0.55, 0.85, 1.15))  # 双耳
    finish_obj("Char_Head", bm_head, mat_skin)

    # 双眼与眉毛 (Char_Eyes)
    bm_eyes = bmesh.new()
    for sx in (-0.075, 0.075):
        add_sphere(bm_eyes, (sx, -0.192, 1.67), 0.026, u_segs=10, v_segs=8, scale=(0.9, 0.5, 1.15))
        add_box(bm_eyes, (sx, -0.194, 1.72), (0.058, 0.02, 0.014), (0, sx * 0.6, 0), bevel=0.005)
    finish_obj("Char_Eyes", bm_eyes, mat_dark)

    # 圆润分层立体发型 (Char_Hair)
    bm_hair = bmesh.new()
    add_sphere(bm_hair, (0, 0.02, 1.71), 0.224, u_segs=22, v_segs=16, scale=(0.98, 1.02, 0.96))
    # 蓬松前额斜刘海簇与鬓角
    for bx, by, bz, sc in [
        (-0.08, -0.16, 1.78, (0.11, 0.09, 0.07)),
        (0.05, -0.17, 1.79, (0.12, 0.09, 0.07)),
        (0.14, -0.13, 1.76, (0.08, 0.08, 0.08)),
        (-0.19, -0.05, 1.69, (0.05, 0.09, 0.11)),
        (0.19, -0.05, 1.69, (0.05, 0.09, 0.11)),
    ]:
        add_sphere(bm_hair, (bx, by, bz), 1.0, u_segs=12, v_segs=10, scale=sc)
    finish_obj("Char_Hair", bm_hair, mat_hair)

    # 2. 立体圆肩潮流夹克躯干 (Char_Torso) + 内搭白 T 恤领口 (Char_InnerShirt)
    bm_torso = bmesh.new()
    add_box(bm_torso, (0, 0, 1.13), (0.46, 0.26, 0.58), bevel=0.11, segs=4)
    # 立体翻领与肩部圆滑过渡
    for sx in (-1.0, 1.0):
        add_sphere(bm_torso, (sx * 0.22, 0, 1.34), 0.105, u_segs=12, v_segs=10, scale=(1.0, 0.95, 0.95))
        add_box(bm_torso, (sx * 0.09, -0.125, 1.33), (0.07, 0.04, 0.16), (0, sx * 0.32, 0), bevel=0.015)
    finish_obj("Char_Torso", bm_torso, mat_torso)

    bm_inner = bmesh.new()
    add_box(bm_inner, (0, -0.122, 1.24), (0.14, 0.04, 0.28), bevel=0.02)
    finish_obj("Char_InnerShirt", bm_inner, mat_inner)

    # 3. 左右手臂 (关节原点严格设在肩部 (±0.28, 0, 1.35)，向下沿 -Z 生长，Three.js 绕 X 旋转自然摆臂!)
    for side, name in [(-1.0, "Char_ArmL"), (1.0, "Char_ArmR")]:
        bm_arm = bmesh.new()
        add_cyl(bm_arm, (0, 0, -0.14), 0.068, 0.078, 0.30, segs=14)  # 上臂衣袖
        add_sphere(bm_arm, (0, 0, -0.29), 0.064, u_segs=12, v_segs=10)  # 肘部
        add_cyl(bm_arm, (0, -0.01, -0.42), 0.054, 0.062, 0.26, segs=14)  # 前臂
        add_sphere(bm_arm, (0, -0.015, -0.57), 0.058, u_segs=12, v_segs=10, scale=(0.82, 0.95, 1.15))  # 手掌
        finish_obj(name, bm_arm, mat_skin, location=(side * 0.28, 0.0, 1.35))

    # 4. 左右长裤腿与运动鞋 (关节原点严格设在胯部 (±0.115, 0, 0.84)，向下至 z=0 贴地!)
    for side, leg_name, shoe_name in [
        (-1.0, "Char_LegL", "Char_ShoeL"),
        (1.0, "Char_LegR", "Char_ShoeR"),
    ]:
        bm_leg = bmesh.new()
        add_sphere(bm_leg, (0, 0, 0), 0.095, u_segs=12, v_segs=10)
        add_cyl(bm_leg, (0, 0, -0.20), 0.078, 0.094, 0.38, segs=14)  # 大腿
        add_sphere(bm_leg, (0, 0, -0.39), 0.076, u_segs=12, v_segs=10)  # 膝盖
        add_cyl(bm_leg, (0, 0, -0.56), 0.066, 0.075, 0.34, segs=14)  # 小腿裤管
        leg_obj = finish_obj(leg_name, bm_leg, mat_pants, location=(side * 0.115, 0.0, 0.84))

        bm_shoe = bmesh.new()
        add_box(bm_shoe, (0, -0.045, -0.775), (0.145, 0.26, 0.13), bevel=0.048, segs=3)
        shoe_obj = finish_obj(shoe_name, bm_shoe, mat_shoe, location=(0.0, 0.0, 0.0))
        shoe_obj.parent = leg_obj

    export_glb("stylized-citizen.glb")


# ==============================================================================
# 2. 泉州古城「小白」敞篷电动观光巴士 (quanzhou-xiaobai.glb，车头朝 -Y => Three.js +Z)
# ==============================================================================
def build_quanzhou_xiaobai():
    clear_scene()
    mat_white = make_mat("XiaobaiPearlWhite", (0.96, 0.97, 0.99), roughness=0.22, metallic=0.15)
    mat_blue = make_mat("XiaobaiHaisiBlue", (0.05, 0.56, 0.88), roughness=0.26, metallic=0.25)
    mat_chrome = make_mat("XiaobaiChrome", (0.84, 0.87, 0.90), roughness=0.18, metallic=0.88)
    mat_seat = make_mat("XiaobaiLeatherSeat", (0.58, 0.34, 0.16), roughness=0.58)
    mat_dark = make_mat("XiaobaiTireDark", (0.10, 0.12, 0.15), roughness=0.82)
    mat_glass = make_mat("XiaobaiWindshield", (0.14, 0.26, 0.36), roughness=0.08, metallic=0.75)
    mat_headlight = make_mat("XiaobaiHeadLamp", (1.0, 0.98, 0.88), roughness=0.2, emission=(1.0, 0.96, 0.82), emission_strength=2.6)
    mat_taillight = make_mat("XiaobaiTailLamp", (1.0, 0.14, 0.16), roughness=0.2, emission=(1.0, 0.12, 0.15), emission_strength=2.4)
    mat_sign = make_mat("XiaobaiRoofSign", (0.08, 0.65, 0.96), roughness=0.25, emission=(0.08, 0.62, 0.95), emission_strength=1.5)

    bm_white = bmesh.new()
    bm_blue = bmesh.new()
    bm_chrome = bmesh.new()
    bm_seat = bmesh.new()
    bm_dark = bmesh.new()
    bm_glass = bmesh.new()
    bm_hl = bmesh.new()
    bm_tl = bmesh.new()
    bm_sign = bmesh.new()

    # 底盘与圆润流线前脸鼻锥 (-Y 为车头)
    add_box(bm_dark, (0, 0, 0.36), (1.66, 3.72, 0.16), bevel=0.05)
    add_box(bm_white, (0, -1.48, 0.74), (1.72, 0.96, 0.68), bevel=0.22, segs=4)  # 圆润萌系前机盖
    add_box(bm_white, (0, 1.62, 0.78), (1.72, 0.68, 0.76), bevel=0.18, segs=4)   # 圆角车尾背箱
    # 左右下护栏裙边与上车踏步缺口
    for sx in (-0.82, 0.82):
        add_box(bm_white, (sx, 0.08, 0.56), (0.12, 2.35, 0.36), bevel=0.05)
    # 标志性海丝蓝环车腰带与闽C绿牌底座
    add_box(bm_blue, (0, -1.52, 0.62), (1.75, 0.92, 0.18), bevel=0.14, segs=3)
    add_box(bm_blue, (0, 1.64, 0.62), (1.75, 0.66, 0.18), bevel=0.12, segs=3)
    add_box(bm_sign, (0, -1.97, 0.48), (0.46, 0.04, 0.14))
    add_box(bm_sign, (0, 1.97, 0.52), (0.46, 0.04, 0.14))

    # 微倾弧面全景前挡风玻璃 + 双侧圆耳后视镜 + 镀铬敞篷扶手立柱 + 流线顶棚
    add_box(bm_glass, (0, -1.16, 1.48), (1.58, 0.08, 0.88), (0.24, 0, 0), bevel=0.03)
    add_box(bm_white, (0, -1.16, 1.48), (1.66, 0.10, 0.94), (0.24, 0, 0), bevel=0.04)  # A柱外框（玻璃略突出双面）
    add_box(bm_glass, (0, -1.19, 1.48), (1.52, 0.06, 0.80), (0.24, 0, 0))
    for sx in (-1.0, 1.0):
        add_cyl(bm_chrome, (sx * 0.90, -1.18, 1.32), 0.02, 0.02, 0.24, segs=8, rot=(0, math.pi / 2, 0))
        add_box(bm_white, (sx * 0.98, -1.22, 1.36), (0.10, 0.16, 0.22), bevel=0.04)
        for py in (-1.04, 0.35, 1.72):
            add_cyl(bm_chrome, (sx * 0.78, py, 1.50), 0.028, 0.028, 1.15, segs=10)

    # 圆弧敞篷遮阳大车顶 + 车顶「泉州小白」发光路线灯牌
    add_box(bm_white, (0, 0.26, 2.04), (1.74, 3.36, 0.16), bevel=0.07, segs=3)
    add_box(bm_blue, (0, 0.26, 2.10), (1.56, 3.16, 0.08), bevel=0.04)
    add_box(bm_sign, (0, -1.12, 2.20), (0.86, 0.22, 0.22), bevel=0.06)

    # 驾驶台方向盘 + 三排焦糖棕皮革软包观光长椅
    add_box(bm_dark, (0, -1.02, 0.86), (1.46, 0.38, 0.46), bevel=0.06)
    add_cyl(bm_dark, (-0.38, -0.82, 1.12), 0.18, 0.18, 0.04, segs=16, rot=(0.65, 0, 0))  # 方向盘
    for row_y in (-0.42, 0.48, 1.36):
        add_box(bm_seat, (0, row_y, 0.66), (1.42, 0.46, 0.16), bevel=0.05)  # 坐垫
        add_box(bm_seat, (0, row_y + 0.19, 0.98), (1.40, 0.12, 0.46), (-0.12, 0, 0), bevel=0.04)  # 靠背
        for sx in (-0.72, 0.72):
            add_cyl(bm_chrome, (sx, row_y, 0.82), 0.02, 0.02, 0.28, segs=8)

    # 圆环萌系双前大灯与圆角红尾灯
    for sx in (-0.56, 0.56):
        add_cyl(bm_chrome, (sx, -1.95, 0.76), 0.16, 0.16, 0.06, segs=18, rot=(math.pi / 2, 0, 0))
        add_cyl(bm_hl, (sx, -1.97, 0.76), 0.13, 0.13, 0.05, segs=18, rot=(math.pi / 2, 0, 0))
        add_box(bm_tl, (sx, 1.96, 0.76), (0.28, 0.06, 0.15), bevel=0.04)

    # 四轮轮拱与五辐铝合金轮毂轮胎
    for wx in (-0.82, 0.82):
        for wy in (-1.22, 1.28):
            add_cyl(bm_dark, (wx, wy, 0.33), 0.33, 0.33, 0.22, segs=22, rot=(0, math.pi / 2, 0))
            add_cyl(bm_chrome, (wx + math.copysign(0.02, wx), wy, 0.33), 0.20, 0.20, 0.23, segs=16, rot=(0, math.pi / 2, 0))

    finish_obj("Xiaobai_WhiteBody", bm_white, mat_white)
    finish_obj("Xiaobai_BlueBelt", bm_blue, mat_blue)
    finish_obj("Xiaobai_ChromePolesAndRims", bm_chrome, mat_chrome)
    finish_obj("Xiaobai_LeatherSeats", bm_seat, mat_seat)
    finish_obj("Xiaobai_ChassisAndTires", bm_dark, mat_dark)
    finish_obj("Xiaobai_Windshield", bm_glass, mat_glass)
    finish_obj("Xiaobai_HeadLights", bm_hl, mat_headlight)
    finish_obj("Xiaobai_TailLights", bm_tl, mat_taillight)
    finish_obj("Xiaobai_RoofSign", bm_sign, mat_sign)
    export_glb("quanzhou-xiaobai.glb")


# ==============================================================================
# 3. 闽南蟳埔传统彩绘翘头福船木渔船 (minnan-fishing-boat.glb，船首朝 -Y)
# ==============================================================================
def build_minnan_fishing_boat():
    clear_scene()
    mat_hull_blue = make_mat("BoatHullSeaBlue", (0.10, 0.34, 0.64), roughness=0.52)
    mat_prow_red = make_mat("BoatProwCrimson", (0.76, 0.14, 0.11), roughness=0.48)
    mat_wood = make_mat("BoatTeakWood", (0.46, 0.28, 0.15), roughness=0.72)
    mat_bamboo = make_mat("BoatBambooCanopy", (0.72, 0.56, 0.30), roughness=0.80)
    mat_white = make_mat("BoatWhiteTrim", (0.94, 0.95, 0.96), roughness=0.45)
    mat_black = make_mat("BoatEyePupil", (0.08, 0.09, 0.11), roughness=0.3)
    mat_lantern = make_mat("BoatLanternGlow", (1.0, 0.62, 0.18), roughness=0.3, emission=(1.0, 0.58, 0.15), emission_strength=2.5)

    bm_hull = bmesh.new()
    bm_red = bmesh.new()
    bm_wood = bmesh.new()
    bm_bamboo = bmesh.new()
    bm_white = bmesh.new()
    bm_black = bmesh.new()
    bm_glow = bmesh.new()

    # 1. 逐横截面放样生成真实弯曲龙骨弧面木船壳 (长 10.6m: y from -5.4 尖翘船首 to +5.2 方翘船尾)
    sections = [
        (-5.4, 0.08, 0.35, 1.65),
        (-4.6, 0.52, 0.12, 1.38),
        (-3.2, 1.18, -0.12, 1.08),
        (-1.4, 1.56, -0.22, 0.96),
        (0.6, 1.60, -0.22, 0.94),
        (2.6, 1.46, -0.16, 1.02),
        (4.2, 1.24, -0.02, 1.18),
        (5.2, 0.98, 0.22, 1.38),
    ]
    prof_rings = []
    for y_pos, half_w, keel_z, gunwale_z in sections:
        pts = [
            Vector((0.0, y_pos, keel_z)),
            Vector((half_w * 0.62, y_pos, keel_z + (gunwale_z - keel_z) * 0.22)),
            Vector((half_w * 0.95, y_pos, keel_z + (gunwale_z - keel_z) * 0.65)),
            Vector((half_w, y_pos, gunwale_z)),
            Vector((-half_w, y_pos, gunwale_z)),
            Vector((-half_w * 0.95, y_pos, keel_z + (gunwale_z - keel_z) * 0.65)),
            Vector((-half_w * 0.62, y_pos, keel_z + (gunwale_z - keel_z) * 0.22)),
        ]
        prof_rings.append([bm_hull.verts.new(p) for p in pts])

    for i in range(len(prof_rings) - 1):
        r0 = prof_rings[i]
        r1 = prof_rings[i + 1]
        n = len(r0)
        for j in range(n):
            jn = (j + 1) % n
            bm_hull.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    # 封首尾端面
    bm_hull.faces.new(reversed(prof_rings[0]))
    bm_hull.faces.new(prof_rings[-1])

    # 甲板木地板 + 船舷护木条 + 朱红彩绘高翘船头包角 + 传统「福船龙目船眼」
    add_box(bm_wood, (0, -0.1, 0.72), (2.75, 8.6, 0.12), bevel=0.35)
    add_box(bm_red, (0, -4.55, 1.32), (1.08, 1.65, 0.52), (0.22, 0, 0), bevel=0.16)
    for sx in (-1.0, 1.0):
        # 闽南渔船白底黑瞳“船眼”
        add_sphere(bm_white, (sx * 0.56, -4.45, 1.32), 0.19, scale=(0.45, 1.0, 1.0))
        add_sphere(bm_black, (sx * 0.61, -4.48, 1.32), 0.10, scale=(0.45, 0.9, 0.9))
        # 船侧救生圈
        add_cyl(bm_red, (sx * 1.48, 0.8, 1.15), 0.34, 0.34, 0.10, segs=16, rot=(0, math.pi / 2, 0))
        add_cyl(bm_white, (sx * 1.50, 0.8, 1.15), 0.18, 0.18, 0.11, segs=16, rot=(0, math.pi / 2, 0))

    # 船中圆拱竹编船篷 + 船尾实木驾驶楼（带透光舷窗）+ 木桅杆与暖橙渔火灯笼
    add_cyl(bm_bamboo, (0, -0.65, 1.15), 1.18, 1.18, 2.85, segs=16, rot=(math.pi / 2, 0, 0))
    add_box(bm_white, (0, 2.35, 1.58), (2.05, 2.25, 1.55), bevel=0.12)
    add_box(bm_red, (0, 2.35, 2.42), (2.28, 2.52, 0.16), bevel=0.06)
    add_box(bm_glow, (0, 1.21, 1.78), (1.45, 0.08, 0.58))

    add_cyl(bm_wood, (0, -2.55, 2.75), 0.09, 0.06, 4.2, segs=10)  # 主木桅杆
    add_box(bm_wood, (0, -2.95, 4.45), (0.10, 0.95, 0.10))         # 挑灯横杆
    add_sphere(bm_glow, (0, -3.38, 4.15), 0.24, scale=(1.0, 1.0, 1.28))  # 船头渔火灯笼

    finish_obj("Boat_CurvedBlueHull", bm_hull, mat_hull_blue)
    finish_obj("Boat_CrimsonProwAndRings", bm_red, mat_prow_red)
    finish_obj("Boat_TeakDeckAndMast", bm_wood, mat_wood)
    finish_obj("Boat_BambooArchCanopy", bm_bamboo, mat_bamboo)
    finish_obj("Boat_WhiteCabinAndEyes", bm_white, mat_white)
    finish_obj("Boat_EyePupils", bm_black, mat_black)
    finish_obj("Boat_WarmLanternGlow", bm_glow, mat_lantern)
    export_glb("minnan-fishing-boat.glb")


# ==============================================================================
# 4. 闽南飞檐木构古早味小吃/茶铺亭 (minnan-street-stall.glb，正面朝 -Y)
# ==============================================================================
def build_minnan_street_stall():
    clear_scene()
    mat_wood = make_mat("StallDarkTeak", (0.38, 0.20, 0.09), roughness=0.68)
    mat_light_wood = make_mat("StallTableWood", (0.64, 0.42, 0.22), roughness=0.62)
    mat_tile = make_mat("StallGreyTile", (0.22, 0.25, 0.29), roughness=0.72)
    mat_red = make_mat("StallMinnanRed", (0.76, 0.14, 0.11), roughness=0.55)
    mat_steel = make_mat("StallStainlessPot", (0.86, 0.88, 0.91), roughness=0.20, metallic=0.88)
    mat_soup = make_mat("StallGoldenBroth", (1.0, 0.80, 0.34), roughness=0.25, emission=(1.0, 0.74, 0.24), emission_strength=1.45)
    mat_lantern = make_mat("StallRedLantern", (1.0, 0.20, 0.08), roughness=0.3, emission=(1.0, 0.24, 0.10), emission_strength=2.5)
    mat_glass = make_mat("StallDisplayCase", (0.82, 0.92, 0.96), roughness=0.10, metallic=0.3)

    bm_wood = bmesh.new()
    bm_lwood = bmesh.new()
    bm_tile = bmesh.new()
    bm_red = bmesh.new()
    bm_steel = bmesh.new()
    bm_soup = bmesh.new()
    bm_lantern = bmesh.new()
    bm_glass = bmesh.new()

    # 四根圆润朱红木亭柱 + 雕花雀替挂落
    for px in (-2.15, 2.15):
        for py in (-1.05, 1.05):
            add_cyl(bm_red, (px, py, 1.52), 0.09, 0.085, 3.04, segs=12)
            add_box(bm_wood, (px, py, 0.12), (0.28, 0.28, 0.24), bevel=0.03)
    add_box(bm_wood, (0, -1.05, 2.82), (4.4, 0.12, 0.26))
    for gx in range(-8, 9, 2):
        add_box(bm_wood, (gx * 0.24, -1.05, 2.62), (0.08, 0.08, 0.22))

    # 弧面下凹青瓦双坡飞檐亭顶 + 立体瓦垄 + 燕尾小翘脊
    for side in (-1.0, 1.0):
        add_box(bm_tile, (0, side * 0.78, 3.34), (5.1, 1.75, 0.16), (side * 0.36, 0, 0), bevel=0.03)
        for rx in range(-10, 11):
            add_box(bm_tile, (rx * 0.23, side * 0.78, 3.43), (0.09, 1.78, 0.09), (side * 0.36, 0, 0))
    add_box(bm_red, (0, 0, 3.68), (5.2, 0.28, 0.28), bevel=0.04)
    for sx in (-1.0, 1.0):
        add_box(bm_red, (sx * 2.82, 0, 3.92), (0.72, 0.20, 0.22), (0, -sx * 0.55, 0))
        # 檐下悬挂双流苏红灯笼
        add_sphere(bm_lantern, (sx * 1.95, -1.18, 2.42), 0.26, scale=(1.0, 1.0, 1.25))
        add_cyl(bm_soup, (sx * 1.95, -1.18, 2.04), 0.09, 0.03, 0.24, segs=8)

    # 实木卯榫料理车台 + 双口不锈钢滚汤大圆锅 + 玻璃八格卤味配料展示橱窗
    add_box(bm_wood, (0, 0.05, 0.54), (3.85, 1.18, 1.04), bevel=0.06)
    for pot_x in (-1.15, -0.35):
        add_cyl(bm_steel, (pot_x, -0.05, 1.22), 0.34, 0.31, 0.36, segs=20)
        add_cyl(bm_soup, (pot_x, -0.05, 1.38), 0.31, 0.31, 0.05, segs=20)
    # 右侧玻璃配料橱窗与卤味碟
    add_box(bm_glass, (0.95, -0.10, 1.28), (1.55, 0.76, 0.44), bevel=0.03)
    for dx in (0.45, 0.95, 1.45):
        add_cyl(bm_red, (dx, -0.10, 1.12), 0.19, 0.16, 0.09, segs=12)

    # 摊前两张传统实木八仙小方桌与圆木鼓凳
    for tx in (-1.45, 1.45):
        ty = -2.25
        add_box(bm_lwood, (tx, ty, 0.72), (0.96, 0.96, 0.08), bevel=0.03)
        for lx in (-0.40, 0.40):
            for ly in (-0.40, 0.40):
                add_cyl(bm_wood, (tx + lx, ty + ly, 0.36), 0.04, 0.035, 0.70, segs=8)
        for sx, sy in [(-0.72, 0), (0.72, 0), (0, -0.72)]:
            add_cyl(bm_red, (tx + sx, ty + sy, 0.44), 0.18, 0.16, 0.08, segs=14)
            add_cyl(bm_wood, (tx + sx, ty + sy, 0.22), 0.11, 0.14, 0.40, segs=10)

    finish_obj("Stall_TeakCounter", bm_wood, mat_wood)
    finish_obj("Stall_Tables", bm_lwood, mat_light_wood)
    finish_obj("Stall_CurvedTileRoof", bm_tile, mat_tile)
    finish_obj("Stall_RedColumnsAndStools", bm_red, mat_red)
    finish_obj("Stall_StainlessPots", bm_steel, mat_steel)
    finish_obj("Stall_GoldenSoup", bm_soup, mat_soup)
    finish_obj("Stall_Lanterns", bm_lantern, mat_lantern)
    finish_obj("Stall_GlassDisplay", bm_glass, mat_glass)
    export_glb("minnan-street-stall.glb")


# ==============================================================================
# 5. 现代圆角铝板落地玻璃 24H 便利店 (modern-convenience-kiosk.glb，正面朝 -Y)
# ==============================================================================
def build_modern_convenience_kiosk():
    clear_scene()
    mat_white_alum = make_mat("KioskWhiteAlum", (0.95, 0.96, 0.98), roughness=0.32, metallic=0.25)
    mat_red_brand = make_mat("KioskBrandRed", (0.88, 0.14, 0.14), roughness=0.28, emission=(0.85, 0.12, 0.12), emission_strength=0.65)
    mat_dark_frame = make_mat("KioskAnodizedFrame", (0.14, 0.17, 0.22), roughness=0.35, metallic=0.78)
    mat_glass = make_mat("KioskClearGlass", (0.72, 0.88, 0.96), roughness=0.06, metallic=0.25, alpha=0.38)
    mat_fridge_glow = make_mat("KioskFridgeGlow", (0.92, 0.98, 1.0), roughness=0.2, emission=(0.82, 0.95, 1.0), emission_strength=1.9)
    mat_umbrella = make_mat("KioskCafeUmbrella", (0.06, 0.52, 0.42), roughness=0.65)

    bm_white = bmesh.new()
    bm_red = bmesh.new()
    bm_frame = bmesh.new()
    bm_glass = bmesh.new()
    bm_glow = bmesh.new()
    bm_umb = bmesh.new()

    # 圆角流线地台 + 后侧与顶棚圆角白色铝板壳体
    add_box(bm_frame, (0, -0.3, 0.10), (8.6, 5.4, 0.20), bevel=0.35, segs=3)
    add_box(bm_white, (0, 1.85, 1.90), (7.6, 0.45, 3.4), bevel=0.18)  # 后墙
    add_box(bm_white, (0, -0.15, 3.65), (8.2, 4.8, 0.46), bevel=0.22, segs=4)  # 悬挑圆角顶棚
    add_box(bm_red, (0, -0.15, 3.82), (8.26, 4.86, 0.16), bevel=0.20, segs=3)  # 标志性亮红灯带顶线

    # 三面通透落地玻璃幕墙与自动感应门黑色铝框
    add_box(bm_glass, (-2.25, -1.85, 1.75), (2.5, 0.08, 3.1))
    add_box(bm_glass, (2.25, -1.85, 1.75), (2.5, 0.08, 3.1))
    for sx in (-3.68, 3.68):
        add_box(bm_glass, (sx, 0.0, 1.75), (0.08, 3.65, 3.1))
        add_box(bm_frame, (sx, -1.85, 1.75), (0.16, 0.16, 3.2))
    # 中央感应双开门框
    for dx in (-0.95, 0.95):
        add_box(bm_frame, (dx, -1.85, 1.55), (0.12, 0.14, 2.7))
    add_box(bm_frame, (0, -1.85, 2.92), (2.02, 0.14, 0.14))

    # 室内三组多层发光饮料冷藏柜与收银咖啡吧台
    for fx in (-2.2, 0.0, 2.2):
        add_box(bm_frame, (fx, 1.35, 1.45), (1.85, 0.68, 2.5), bevel=0.05)
        for shelf_z in (0.65, 1.15, 1.65, 2.15):
            add_box(bm_glow, (fx, 1.00, shelf_z), (1.68, 0.08, 0.36))
    # 右侧收银咖啡岛台
    add_box(bm_white, (2.25, -0.55, 0.62), (1.95, 0.72, 1.02), bevel=0.08)

    # 店外左侧现代咖啡遮阳伞与圆桌座椅
    ux, uy = -3.1, -2.85
    add_cyl(bm_frame, (ux, uy, 1.35), 0.04, 0.04, 2.5, segs=10)
    add_cyl(bm_umb, (ux, uy, 2.58), 1.45, 0.06, 0.55, segs=12)
    add_cyl(bm_white, (ux, uy, 0.76), 0.52, 0.52, 0.06, segs=16)
    for cx_off in (-0.76, 0.76):
        add_box(bm_frame, (ux + cx_off, uy, 0.44), (0.38, 0.38, 0.06), bevel=0.02)
        add_cyl(bm_frame, (ux + cx_off, uy, 0.22), 0.03, 0.16, 0.42, segs=8)

    finish_obj("Kiosk_WhiteShell", bm_white, mat_white_alum)
    finish_obj("Kiosk_BrandRedTrim", bm_red, mat_red_brand)
    finish_obj("Kiosk_DarkFrames", bm_frame, mat_dark_frame)
    finish_obj("Kiosk_GlassCurtain", bm_glass, mat_glass)
    finish_obj("Kiosk_GlowingFridges", bm_glow, mat_fridge_glow)
    finish_obj("Kiosk_OutdoorUmbrella", bm_umb, mat_umbrella)
    export_glb("modern-convenience-kiosk.glb")


def main():
    build_stylized_citizen()
    build_quanzhou_xiaobai()
    build_minnan_fishing_boat()
    build_minnan_street_stall()
    build_modern_convenience_kiosk()
    print("=== 5 款高精度角色、小白观光车、闽南渔船与沿街商铺 GLB 导出全部完成！ ===")


if __name__ == "__main__":
    main()
