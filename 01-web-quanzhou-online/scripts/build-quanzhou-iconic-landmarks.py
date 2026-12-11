"""
Blender 5.3.0 泉州三大新增标志性地标构件级精雕脚本：
1. quanzhou-bay-bridge.glb —— 泉州湾跨海大桥主航道双塔斜拉桥（H型海丝门式索塔 + 32对扇形斜拉钢索 + 双向六车道桥面护栏路灯）
2. laojun-rock.glb         —— 清源山宋代老君岩道教石雕造像（多面体精雕盘坐老君像 + 天然花岗岩基座 + 石阶拜台香案 + 摩崖石坊）
3. xunpu-oyster-house.glb  —— 蟳埔民俗村千年蚝壳厝聚落（层叠灰白蚝壳山墙 + 闽南红砖镜面墙 + 燕尾脊灰瓦 + 簪花木架庭院）
"""
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_glb(filename: str):
    os.makedirs(MODELS_DIR, exist_ok=True)
    out_path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[GLB OK] {filename} ({size_kb:.1f} KB) -> {out_path}")


def make_mat(name, color, roughness=0.5, metallic=0.1, emission=None, emission_strength=0.0):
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


def create_obj(name, bm, mat, smooth=False):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_box(bm, center, size, rx=0.0, ry=0.0, rz=0.0):
    rot = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")
    mat = Matrix.Translation(Vector(center)) @ rot @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_strut(bm, p0: Vector, p1: Vector, radius: float, segs=8):
    vec = p1 - p0
    length = vec.length
    if length < 1e-4:
        return
    mid = (p0 + p1) * 0.5
    quat = vec.normalized().to_track_quat("Z", "Y")
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segs,
        radius1=radius,
        radius2=radius,
        depth=length,
        matrix=mat,
    )


# ==============================================================================
# 1. 泉州湾跨海大桥主桥（总长 320m 跨海主跨，沿 X 轴延伸衔接东海滨海大道）
# ==============================================================================
def build_quanzhou_bay_bridge():
    clear_scene()

    concrete_mat = make_mat("Bridge_TowerConcrete", (0.86, 0.88, 0.91), roughness=0.45, metallic=0.1)
    asphalt_mat = make_mat("Bridge_RoadAsphalt", (0.14, 0.17, 0.22), roughness=0.28, metallic=0.18)
    cable_mat = make_mat("Bridge_StayCables", (0.90, 0.93, 0.97), roughness=0.22, metallic=0.85)
    yellow_mat = make_mat("Bridge_YellowLine", (0.98, 0.75, 0.15), roughness=0.35, emission=(0.85, 0.55, 0.05), emission_strength=0.4)
    neon_gold = make_mat("Bridge_NightContour", (1.0, 0.78, 0.35), roughness=0.2, emission=(1.0, 0.72, 0.25), emission_strength=2.2)

    deck_len = 320.0
    deck_w = 22.0
    deck_z = 8.5  # 桥面距海平面高度（左侧设引桥缓坡与东海大道平顺相接）

    # --- A. 主桥箱梁、引桥缓坡与跨海桥墩 + 双塔 H 型海丝门式主索塔 (高 82m) ---
    bm_conc = bmesh.new()
    # 西侧 60m 上桥引坡 (-160m .. -100m, z 从 0.2m 缓升至 8.5m)
    ramp_len = 60.5
    ramp_pitch = -math.atan2(deck_z - 0.2, 60.0)
    add_box(bm_conc, (-130.0, 0.0, (deck_z + 0.2) * 0.5 - 0.55), (ramp_len, deck_w + 1.6, 1.3), ry=ramp_pitch)
    # 主跨水平钢箱梁 (-100m .. +160m)
    add_box(bm_conc, (30.0, 0.0, deck_z - 0.65), (260.0, deck_w + 1.6, 1.4))
    # 两侧防撞护栏
    for sy in (-1, 1):
        add_box(bm_conc, (30.0, sy * (deck_w * 0.5 + 0.45), deck_z + 0.55), (260.0, 0.55, 1.15))

    # 海中承台与两座 82m 高 H 型双柱门式主索塔 (位于 x = -35m 与 x = +95m)
    tower_xs = [-35.0, 95.0]
    for tx in tower_xs:
        # 菱形防撞出水承台
        add_box(bm_conc, (tx, 0.0, 1.6), (14.0, 32.0, 3.6))
        for sy in (-1, 1):
            py = sy * (deck_w * 0.5 + 2.1)
            # 微微向内收拢的主塔柱 (0m -> 82m)
            p_bot = Vector((tx, py, 2.0))
            p_top = Vector((tx, py * 0.78, 82.0))
            add_strut(bm_conc, p_bot, p_top, 1.85, segs=8)
        # 上中下三道门式横梁
        add_box(bm_conc, (tx, 0.0, 7.2), (3.4, deck_w + 5.2, 2.4))
        add_box(bm_conc, (tx, 0.0, 52.0), (2.8, deck_w * 0.86 + 3.0, 2.6))
        add_box(bm_conc, (tx, 0.0, 74.0), (2.6, deck_w * 0.80 + 2.6, 2.8))

    # 辅助副桥墩
    for px in (-98.0, 152.0):
        add_box(bm_conc, (px, 0.0, deck_z * 0.5 - 0.5), (4.2, deck_w - 2.0, deck_z))

    create_obj("BayBridge_Structure", bm_conc, concrete_mat, smooth=False)

    # --- B. 沥青桥面铺装与中央双黄标线 ---
    bm_road = bmesh.new()
    add_box(bm_road, (-130.0, 0.0, (deck_z + 0.2) * 0.5 + 0.12), (ramp_len, deck_w, 0.14), ry=ramp_pitch)
    add_box(bm_road, (30.0, 0.0, deck_z + 0.08), (260.0, deck_w, 0.16))
    create_obj("BayBridge_Asphalt", bm_road, asphalt_mat, smooth=False)

    bm_line = bmesh.new()
    for y_off in (-0.25, 0.25):
        add_box(bm_line, (30.0, y_off, deck_z + 0.18), (258.0, 0.15, 0.03))
    create_obj("BayBridge_Lines", bm_line, yellow_mat, smooth=False)

    # --- C. 64 根扇形斜拉钢索 + 夜景暖金景观灯带 ---
    bm_cables = bmesh.new()
    for tx in tower_xs:
        for sy in (-1, 1):
            anchor_y_top = sy * (deck_w * 0.5 + 2.1) * 0.81
            anchor_y_deck = sy * (deck_w * 0.5 + 0.55)
            for idx in range(1, 9):
                z_anchor = 54.0 + idx * 3.1
                span_dx = 10.0 + idx * 6.8
                for side_x in (-1, 1):
                    p_top = Vector((tx, anchor_y_top, z_anchor))
                    p_deck = Vector((tx + side_x * span_dx, anchor_y_deck, deck_z + 0.8))
                    if -102.0 <= p_deck.x <= 158.0:
                        add_strut(bm_cables, p_top, p_deck, 0.09, segs=6)
    create_obj("BayBridge_StayCables", bm_cables, cable_mat, smooth=True)

    bm_glow = bmesh.new()
    for sy in (-1, 1):
        add_box(bm_glow, (30.0, sy * (deck_w * 0.5 + 0.76), deck_z + 0.95), (260.0, 0.12, 0.16))
    for tx in tower_xs:
        add_box(bm_glow, (tx - 1.45, 0.0, 74.0), (0.18, deck_w * 0.80 + 2.2, 0.35))
        add_box(bm_glow, (tx + 1.45, 0.0, 74.0), (0.18, deck_w * 0.80 + 2.2, 0.35))
    create_obj("BayBridge_NightLights", bm_glow, neon_gold, smooth=False)

    export_glb("quanzhou-bay-bridge.glb")


# ==============================================================================
# 2. 清源山·宋代老君岩道教石雕造像 (laojun-rock.glb)
# ==============================================================================
def build_laojun_rock():
    clear_scene()

    granite_statue = make_mat("Laojun_WeatheredGranite", (0.68, 0.65, 0.59), roughness=0.84, metallic=0.04)
    moss_rock = make_mat("Laojun_NaturalBoulder", (0.46, 0.50, 0.43), roughness=0.90, metallic=0.02)
    red_wood = make_mat("Laojun_PavilionRed", (0.62, 0.14, 0.12), roughness=0.65)
    incense_gold = make_mat("Laojun_IncenseGlow", (0.95, 0.72, 0.22), roughness=0.35, emission=(1.0, 0.65, 0.15), emission_strength=1.6)

    # --- A. 宋代老君岩巨型盘坐造像（高约 5.8m，宽 7.6m，凭几盘膝、长髯慈眉、道冠束发，SubD有机花岗岩块面） ---
    bm_s = bmesh.new()
    # 盘膝宽厚道袍下座
    bmesh.ops.create_icosphere(
        bm_s,
        subdivisions=2,
        radius=3.6,
        matrix=Matrix.Translation((0.0, 0.0, 1.85)) @ Matrix.Diagonal((1.15, 0.85, 0.52, 1.0)),
    )
    # 宽袖胸腹躯干与右臂凭几姿态
    bmesh.ops.create_icosphere(
        bm_s,
        subdivisions=2,
        radius=2.35,
        matrix=Matrix.Translation((0.0, 0.15, 3.65)) @ Matrix.Diagonal((1.05, 0.78, 0.92, 1.0)),
    )
    bmesh.ops.create_icosphere(
        bm_s,
        subdivisions=2,
        radius=1.25,
        matrix=Matrix.Translation((-2.15, -0.35, 2.75)) @ Matrix.Diagonal((0.95, 1.15, 0.82, 1.0)),
    )
    bmesh.ops.create_icosphere(
        bm_s,
        subdivisions=2,
        radius=1.2,
        matrix=Matrix.Translation((2.05, -0.25, 2.65)) @ Matrix.Diagonal((0.90, 1.10, 0.78, 1.0)),
    )
    # 饱满额头头部、大耳垂肩、飘逸胸前长髯与头顶混元道髻
    bmesh.ops.create_icosphere(
        bm_s,
        subdivisions=2,
        radius=1.22,
        matrix=Matrix.Translation((0.0, 0.0, 5.45)) @ Matrix.Diagonal((0.92, 0.88, 1.12, 1.0)),
    )
    # 道冠发髻
    bmesh.ops.create_cone(
        bm_s,
        cap_ends=True,
        cap_tris=True,
        segments=14,
        radius1=0.52,
        radius2=0.36,
        depth=0.72,
        matrix=Matrix.Translation((0.0, 0.05, 6.72)),
    )
    # 垂胸长胡须与双侧长耳
    bmesh.ops.create_cone(
        bm_s,
        cap_ends=True,
        cap_tris=True,
        segments=12,
        radius1=0.62,
        radius2=0.18,
        depth=1.75,
        matrix=Matrix.Translation((0.0, -0.78, 4.35)) @ Matrix.Rotation(0.22, 4, "X"),
    )
    for sx in (-1, 1):
        bmesh.ops.create_icosphere(
            bm_s,
            subdivisions=1,
            radius=0.38,
            matrix=Matrix.Translation((sx * 1.12, 0.0, 5.28)) @ Matrix.Diagonal((0.45, 0.55, 1.45, 1.0)),
        )
    statue_obj = create_obj("Laojun_StoneStatue", bm_s, granite_statue, smooth=True)
    statue_obj.modifiers.new("Subsurf", "SUBSURF").levels = 1

    # --- B. 后靠清源山天然巨石群与前方花岗岩石阶拜台 (-Y 为正面朝向玩家) ---
    bm_rock = bmesh.new()
    rng = random.Random(77)
    for bx, by, bz, rx, ry, rz in [
        (-5.5, 4.2, 3.2, 3.4, 2.8, 3.6),
        (5.8, 4.0, 3.5, 3.8, 2.6, 4.0),
        (0.0, 5.5, 4.8, 5.2, 2.5, 5.2),
    ]:
        bmesh.ops.create_icosphere(
            bm_rock,
            subdivisions=2,
            radius=1.0,
            matrix=Matrix.Translation((bx, by, bz)) @ Matrix.Diagonal((rx, ry, rz, 1.0)),
        )
    # 拜台石坪与五级登山花岗岩石阶
    add_box(bm_rock, (0.0, -3.5, 0.35), (16.0, 14.0, 0.7))
    for step_i in range(5):
        add_box(bm_rock, (0.0, -11.2 - step_i * 0.8, 0.62 - step_i * 0.13), (7.6, 0.85, 0.22))
    create_obj("Laojun_CliffAndTerrace", bm_rock, moss_rock, smooth=False)

    # --- C. 山门「老君岩」双柱石牌坊与青铜香炉 ---
    bm_gate = bmesh.new()
    for sx in (-3.4, 3.4):
        add_box(bm_gate, (sx, -10.2, 2.6), (0.52, 0.52, 5.2))
    add_box(bm_gate, (0.0, -10.2, 4.85), (8.4, 0.62, 0.65))
    add_box(bm_gate, (0.0, -10.2, 5.45), (9.2, 1.15, 0.42))
    create_obj("Laojun_EntranceArch", bm_gate, red_wood, smooth=False)

    bm_inc = bmesh.new()
    bmesh.ops.create_cone(
        bm_inc,
        cap_ends=True,
        cap_tris=False,
        segments=16,
        radius1=0.68,
        radius2=0.82,
        depth=0.95,
        matrix=Matrix.Translation((0.0, -6.2, 1.15)),
    )
    create_obj("Laojun_IncenseBurner", bm_inc, incense_gold, smooth=True)

    export_glb("laojun-rock.glb")


# ==============================================================================
# 3. 蟳埔民俗村·千年蚝壳厝聚落 (xunpu-oyster-house.glb)
# ==============================================================================
def build_xunpu_oyster_house():
    clear_scene()

    oyster_wall_mat = make_mat("Xunpu_OysterShellWall", (0.83, 0.82, 0.78), roughness=0.88, metallic=0.05)
    red_brick_mat = make_mat("Xunpu_MinnanRedBrick", (0.69, 0.23, 0.16), roughness=0.72)
    grey_tile_mat = make_mat("Xunpu_RoofGreyTile", (0.24, 0.27, 0.31), roughness=0.76)
    ridge_red_mat = make_mat("Xunpu_SwallowtailRidge", (0.76, 0.20, 0.15), roughness=0.55)
    flower_pink = make_mat("Xunpu_ZanhuaBougainvillea", (0.94, 0.28, 0.56), roughness=0.6, emission=(0.9, 0.2, 0.5), emission_strength=0.45)
    lantern_glow = make_mat("Xunpu_LanternGlow", (1.0, 0.22, 0.15), roughness=0.3, emission=(1.0, 0.25, 0.12), emission_strength=2.2)

    bm_oyster = bmesh.new()
    bm_brick = bmesh.new()
    bm_tile = bmesh.new()
    bm_ridge = bmesh.new()

    # 两进错落蚝壳厝院落（主厝 + 侧护龙厢房 + 石埕院墙）
    houses = [
        (0.0, 2.0, 14.5, 9.2, 5.2),
        (-11.5, -2.5, 7.2, 11.5, 4.5),
        (11.5, -2.5, 7.2, 11.5, 4.5),
    ]
    for cx, cy, wx, wy, h in houses:
        # 下碱花岗岩条石 + 主体灰白层叠蚝壳墙体
        add_box(bm_oyster, (cx, cy, h * 0.5), (wx, wy, h))
        # 立体层叠蚝壳鳞片凹凸水平横纹带（还原真实大生蚝壳斜嵌墙面的立体鳞片肌理！）
        for z_row in [1.1, 1.8, 2.5, 3.2, 3.9]:
            if z_row < h - 0.3:
                add_box(bm_oyster, (cx, cy, z_row), (wx + 0.14, wy + 0.14, 0.16))

        # 闽南红砖窗框立柱包边（红白相间“出砖入蚝”特色）
        for sx in (-1, 1):
            for sy in (-1, 1):
                add_box(bm_brick, (cx + sx * wx * 0.48, cy + sy * wy * 0.48, h * 0.5), (0.65, 0.65, h + 0.1))
        add_box(bm_brick, (cx, cy - wy * 0.505, 1.45), (2.2, 0.22, 2.7))

        # 双坡硬山灰瓦屋顶 + 高翘闽南红砖燕尾脊
        half_d = wy * 0.58
        for side in (-1, 1):
            add_box(
                bm_tile,
                (cx, cy + side * wy * 0.25, h + 0.85),
                (wx + 1.4, half_d, 0.26),
                rx=side * 0.36,
            )
        add_box(bm_ridge, (cx, cy, h + 1.72), (wx + 1.8, 0.36, 0.42))
        # 两端高翘燕尾脊尖角
        for sx in (-1, 1):
            add_box(
                bm_ridge,
                (cx + sx * (wx * 0.5 + 1.15), cy, h + 2.22),
                (1.1, 0.28, 0.32),
                ry=sx * -0.58,
            )

    # 前院蚝壳矮围墙与花岗岩晒鱼石埕地面
    add_box(bm_oyster, (0.0, -1.5, 0.12), (32.0, 18.0, 0.24))
    for sx in (-8.5, 8.5):
        add_box(bm_oyster, (sx, -9.2, 0.95), (9.5, 0.45, 1.9))
    add_box(bm_brick, (-3.6, -9.2, 1.4), (0.65, 0.65, 2.8))
    add_box(bm_brick, (3.6, -9.2, 1.4), (0.65, 0.65, 2.8))

    create_obj("Xunpu_OysterWalls", bm_oyster, oyster_wall_mat, smooth=False)
    create_obj("Xunpu_RedBrickFrames", bm_brick, red_brick_mat, smooth=False)
    create_obj("Xunpu_GreyTileRoofs", bm_tile, grey_tile_mat, smooth=False)
    create_obj("Xunpu_SwallowtailRidges", bm_ridge, ridge_red_mat, smooth=False)

    # 院门三角梅与簪花围花团簇 + 红灯笼
    bm_fl = bmesh.new()
    for fx, fy, fz in [(-5.2, -9.0, 2.1), (-4.3, -9.1, 2.35), (4.5, -9.0, 2.15), (5.5, -9.1, 2.0)]:
        bmesh.ops.create_icosphere(bm_fl, subdivisions=1, radius=0.68, matrix=Matrix.Translation((fx, fy, fz)))
    create_obj("Xunpu_Bougainvillea", bm_fl, flower_pink, smooth=True)

    bm_lan = bmesh.new()
    for lx in (-2.8, 2.8):
        bmesh.ops.create_icosphere(bm_lan, subdivisions=2, radius=0.34, matrix=Matrix.Translation((lx, -2.8, 3.6)))
    create_obj("Xunpu_RedLanterns", bm_lan, lantern_glow, smooth=True)

    export_glb("xunpu-oyster-house.glb")


def main():
    build_quanzhou_bay_bridge()
    build_laojun_rock()
    build_xunpu_oyster_house()
    print("=== 泉州湾跨海大桥、清源山老君岩、蟳埔蚝壳厝 3 款新地标 GLB 导出完成 ===")


if __name__ == "__main__":
    main()
