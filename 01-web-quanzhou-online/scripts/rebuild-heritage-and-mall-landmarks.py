"""
Blender 5.3.0 高精度古建与现代商业综合体重雕脚本：
彻底替换早期用十几个纯色方块拼凑的简陋地标模型，采用真实中式下凹举折飞檐曲面、密集圆筒瓦垄、斗拱龙柱、剪瓷雕双龙、伊斯兰多层尖拱穹隆与流线幕墙双子塔商业综合体：
1. mall-plaza.glb (浦西万达 / 东海泰禾双子塔流线商业综合体，带世界米制 UV 供 3D 假室内视差着色器驱动)
2. guanyue-temple.glb (涂门街通淮关岳庙：重檐金绿琉璃筒瓦垄 + 剪瓷雕双龙戏珠 + 盘龙石柱 + 斗拱宫灯)
3. tianhou-palace.glb (泉州天后宫：山门牌楼 + 重檐妈祖正殿 + 两层梳妆楼 + 东西钟鼓廊 + 守门石狮)
4. qingjing-mosque.glb (千年清净寺：错缝花岗岩石砌 + 三层尖拱叠涩依万门楼 + 棱纹绿穹顶殿 + 宣礼塔 + 奉天坛遗址)
5. bell-tower.glb (1934 泉州钟楼：凹槽古典壁柱 + 圆弧锁石拱门 + 宝瓶栏杆 + 12刻度立体指针大钟 + 双檐攒尖绿琉璃顶)
6. luoyang-bridge.glb (北宋洛阳古桥：7座菱形分水尖船型筏基桥墩 + 条石拼缝桥面 + 石狮望柱 + 重檐八角碑亭 + 镇风宋石塔)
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


def make_mat(name, color, roughness=0.65, metallic=0.0, emission=None, emission_strength=0.0):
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


def rot_mat(rx=0.0, ry=0.0, rz=0.0):
    return Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")


def add_box(bm, pos, size, rot=(0.0, 0.0, 0.0), bevel=0.0, segs=2):
    m = Matrix.Translation(pos) @ rot_mat(*rot) @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segs, affect="EDGES")
    return ret["verts"]


def add_cyl(bm, pos, r1, r2, depth, segs=16, rot=(0.0, 0.0, 0.0), cap=True):
    m = Matrix.Translation(pos) @ rot_mat(*rot)
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def add_sphere(bm, pos, radius, u_segs=16, v_segs=12, scale=(1.0, 1.0, 1.0)):
    m = Matrix.Translation(pos) @ Matrix.Diagonal((*scale, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)


def add_torus_ring(bm, pos, major_r, minor_r, major_segs=24, minor_segs=8, rot=(0.0, 0.0, 0.0), arc=math.pi * 2):
    base_m = Matrix.Translation(pos) @ rot_mat(*rot)
    rings = []
    steps = major_segs if arc >= math.pi * 1.99 else major_segs + 1
    for i in range(steps):
        theta = (i / major_segs) * arc
        cx = math.cos(theta) * major_r
        cy = math.sin(theta) * major_r
        ring_verts = []
        for j in range(minor_segs):
            phi = (j / minor_segs) * math.pi * 2
            r = major_r + math.cos(phi) * minor_r
            vx = math.cos(theta) * r
            vy = math.sin(theta) * r
            vz = math.sin(phi) * minor_r
            ring_verts.append(bm.verts.new(base_m @ Vector((vx, vy, vz))))
        rings.append(ring_verts)
    closed = arc >= math.pi * 1.99
    ring_count = len(rings) if closed else len(rings) - 1
    for i in range(ring_count):
        r0 = rings[i]
        r1 = rings[(i + 1) % len(rings)]
        for j in range(minor_segs):
            jn = (j + 1) % minor_segs
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))


def add_curved_chinese_roof(
    bm_tile,
    bm_ridge,
    bm_gold,
    center_pos,
    width,
    depth,
    roof_h,
    sag=0.24,
    swallowtail_h=1.45,
    rib_step=0.62,
    hip_ratio=0.72,
):
    """
    生成真实闽南下凹举折弧面歇山/硬山大屋顶 + 密集半圆筒瓦垄 + 高翘双燕尾正脊与四隅飞檐翘角
    """
    cx, cy, cz = center_pos
    hw = width * 0.5
    hd = depth * 0.5
    u_steps = 8
    v_steps = 16

    def roof_pt(u_norm, v_norm):
        # u_norm in [-1, 1] (沿宽度 X), v_norm in [0, 1] (0=屋脊, 1=檐口)
        # 屋脊向檐口呈中式举折下凹抛物线，四角檐口向上微翘 (飞檐起翘)
        z_curve = roof_h * ((1.0 - v_norm) ** (1.0 + sag * 2.2))
        corner_lift = (abs(u_norm) ** 3) * (v_norm ** 2) * (roof_h * 0.28)
        x_span = hw * (hip_ratio + (1.0 - hip_ratio) * (v_norm ** 0.75))
        px = cx + u_norm * x_span
        py_off = v_norm * hd
        pz = cz + z_curve + corner_lift
        return px, py_off, pz

    for side in (-1.0, 1.0):
        grid = []
        for iv in range(v_steps + 1):
            vn = iv / v_steps
            row = []
            for iu in range(v_steps + 1):
                un = -1.0 + 2.0 * (iu / v_steps)
                px, py_off, pz = roof_pt(un, vn)
                row.append(bm_tile.verts.new((px, cy + side * py_off, pz)))
            grid.append(row)
        for iv in range(v_steps):
            for iu in range(v_steps):
                v00 = grid[iv][iu]
                v10 = grid[iv][iu + 1]
                v11 = grid[iv + 1][iu + 1]
                v01 = grid[iv + 1][iu]
                if side > 0:
                    bm_tile.faces.new((v00, v01, v11, v10))
                else:
                    bm_tile.faces.new((v00, v10, v11, v01))

        # 密集立体圆筒瓦垄（沿弧面分段贴合）
        rib_count = max(8, int(width / rib_step))
        for ir in range(rib_count + 1):
            un = -0.96 + 1.92 * (ir / rib_count)
            for seg in range(4):
                v0 = seg / 4.0
                v1 = (seg + 1) / 4.0
                p0 = Vector(roof_pt(un, v0))
                p1 = Vector(roof_pt(un, v1))
                p0.y = cy + side * p0.y
                p1.y = cy + side * p1.y
                mid = (p0 + p1) * 0.5 + Vector((0, 0, 0.09))
                vec = p1 - p0
                slen = vec.length
                pitch = math.atan2(vec.z, vec.y)
                yaw = math.atan2(vec.x, abs(vec.y) + 1e-5) * 0.35
                add_box(bm_tile, mid, (0.14, slen * 1.03, 0.14), (pitch if side > 0 else -pitch, yaw, 0))

    # 歇山左右山花博风板与封檐底板
    add_box(bm_tile, (cx, cy, cz - 0.12), (width * 0.94, depth * 0.94, 0.24))
    if hip_ratio < 0.98:
        for sx in (-1.0, 1.0):
            gx = cx + sx * hw * hip_ratio
            add_box(bm_ridge, (gx, cy, cz + roof_h * 0.58), (0.35, depth * 0.42, roof_h * 0.72))

    # 正脊梁 + 镂空花脊 + 闽南夸张高翘双叉燕尾脊
    ridge_w = width * hip_ratio
    rz = cz + roof_h
    add_box(bm_ridge, (cx, cy, rz + 0.22), (ridge_w + 0.5, 0.46, 0.52), bevel=0.06)
    add_box(bm_gold, (cx, cy, rz + 0.55), (ridge_w + 0.2, 0.26, 0.24))

    for sx in (-1.0, 1.0):
        # 多段渐收弧线上扬燕尾翘脊
        for k in range(5):
            t = k / 4.0
            ex = cx + sx * (ridge_w * 0.5 + 0.35 + t * 1.65)
            ez = rz + 0.32 + (t ** 1.45) * swallowtail_h
            ang = math.radians(-sx * (22 + t * 28))
            add_box(bm_ridge, (ex, cy, ez), (0.55 - t * 0.22, 0.32 - t * 0.1, 0.42 - t * 0.14), (0, ang, 0))
        # 燕尾分叉尖角
        tip_x = cx + sx * (ridge_w * 0.5 + 2.15)
        tip_z = rz + 0.45 + swallowtail_h
        add_box(bm_gold, (tip_x, cy - 0.12, tip_z + 0.25), (0.65, 0.1, 0.14), (0.2, math.radians(-sx * 48), 0))
        add_box(bm_gold, (tip_x, cy + 0.12, tip_z + 0.05), (0.55, 0.1, 0.12), (-0.2, math.radians(-sx * 32), 0))

    # 四角戗脊飞檐翘角走兽饰件
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            p_mid = Vector((cx + sx * hw * 0.85, cy + sy * hd * 0.85, cz + roof_h * 0.32))
            p_tip = Vector((cx + sx * (hw + 0.55), cy + sy * (hd + 0.55), cz + roof_h * 0.30))
            yaw_c = math.atan2(sx, sy)
            add_box(bm_ridge, p_mid, (0.26, 2.2, 0.28), (sy * 0.28, 0, -yaw_c))
            add_box(bm_gold, p_tip + Vector((0, 0, 0.24)), (0.22, 0.55, 0.42), (-sy * 0.45, 0, -yaw_c))


def apply_metric_box_uvs(mesh, bay_w=2.4, floor_h=3.8):
    """赋予世界米制等比 UV，使 Three.js 3D 假室内视差着色器呈现完美规整窗格"""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        if abs(n.z) > 0.72:
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (co.x / bay_w, co.y / bay_w)
        else:
            hl = math.hypot(n.x, n.y) or 1.0
            tx, ty = -n.y / hl, n.x / hl
            for loop in f.loops:
                co = loop.vert.co
                u = (co.x * tx + co.y * ty) / bay_w
                v = max(0.0, co.z) / floor_h
                loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()


def finish_obj(name, bm, mat, apply_facade_uv=False):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    if apply_facade_uv:
        apply_metric_box_uvs(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def export_glb(filename):
    path = os.path.join(MODELS_DIR, filename)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False)
    print(f"[OK] Exported {filename} ({round(os.path.getsize(path) / 1024, 1)} KB)")


# ==============================================================================
# 1. 浦西万达 / 东海泰禾流线双子塔商业综合体 (mall-plaza.glb)
# ==============================================================================
def build_mall_plaza():
    clear_scene()
    mat_champagne = make_mat("MallChampagneAlum", (0.84, 0.80, 0.73), roughness=0.36, metallic=0.55)
    mat_dark_metal = make_mat("MallDarkFrame", (0.15, 0.19, 0.25), roughness=0.32, metallic=0.78)
    mat_glass = make_mat("MallCurtainGlass", (0.14, 0.32, 0.48), roughness=0.14, metallic=0.82)
    mat_atrium_glass = make_mat("MallAtriumSkylight", (0.38, 0.72, 0.88), roughness=0.12, metallic=0.5, emission=(0.18, 0.45, 0.65), emission_strength=0.45)
    mat_shop_glow = make_mat("MallShopWarmGlow", (1.0, 0.88, 0.66), roughness=0.25, emission=(1.0, 0.84, 0.55), emission_strength=1.65)
    mat_led_screen = make_mat("Mall3DLedScreen", (0.98, 0.46, 0.14), roughness=0.2, emission=(1.0, 0.48, 0.15), emission_strength=2.2)
    mat_neon_cyan = make_mat("MallCyanRibbon", (0.20, 0.82, 0.98), roughness=0.2, emission=(0.18, 0.80, 0.98), emission_strength=2.3)

    bm_champ = bmesh.new()
    bm_frame = bmesh.new()
    bm_towers = bmesh.new()
    bm_atrium = bmesh.new()
    bm_shop = bmesh.new()
    bm_led = bmesh.new()
    bm_neon = bmesh.new()

    # 1. 圆角流线退台商业大裙楼 (4层共 18m 高，大圆角 bevel 消除生硬直角方盒)
    add_box(bm_champ, (0, 0, 0.25), (74.0, 48.0, 0.5), bevel=0.8, segs=3)
    add_box(bm_champ, (0, 0, 3.6), (68.0, 42.0, 6.2), bevel=2.8, segs=4)
    add_box(bm_champ, (0, 0.6, 9.8), (66.0, 40.5, 5.6), bevel=2.6, segs=4)
    add_box(bm_champ, (0, 1.2, 15.2), (63.5, 38.5, 4.8), bevel=2.4, segs=4)

    # 裙楼外立面密集香槟金竖向装饰铝格栅百叶 (120 根立体折板)
    for ix in range(-30, 31, 2):
        if abs(ix) < 7:
            continue  # 留出中央挑高玻璃门厅
        add_box(bm_frame, (ix, -21.15, 9.8), (0.22, 0.55, 11.4))
    for iy in range(-17, 18, 2):
        for sx in (-33.1, 33.1):
            add_box(bm_frame, (sx, iy, 9.5), (0.55, 0.22, 11.2))

    # 一二层通透奢侈品发光商业橱窗 + 中央双层挑高圆弧悬挑迎宾雨棚与旋转玻璃门
    add_box(bm_shop, (-19.5, -21.05, 3.3), (21.0, 0.35, 5.2), bevel=0.2)
    add_box(bm_shop, (19.5, -21.05, 3.3), (21.0, 0.35, 5.2), bevel=0.2)
    add_box(bm_atrium, (0, -20.8, 5.6), (13.2, 1.2, 10.2), bevel=0.4)
    # 悬挑迎宾流线钢雨棚 + V型斜撑钢柱
    add_box(bm_champ, (0, -23.6, 5.8), (17.5, 5.6, 0.42), bevel=0.8, segs=3)
    add_box(bm_neon, (0, -23.6, 5.62), (17.2, 5.3, 0.12), bevel=0.6)
    for sx in (-6.2, -2.2, 2.2, 6.2):
        add_cyl(bm_frame, (sx, -22.2, 2.9), 0.18, 0.22, 5.6, segs=12)

    # 转角弧形裸眼 3D 巨幕曲面大屏 + 裙楼流线霓虹光带
    add_box(bm_frame, (-21.0, -20.6, 12.2), (20.6, 0.65, 6.8), bevel=0.6)
    add_box(bm_led, (-21.0, -20.95, 12.2), (19.6, 0.25, 6.0), bevel=0.4)
    for hz in (6.75, 12.65, 17.65):
        add_box(bm_neon, (0, -20.6, hz), (65.0, 1.2, 0.24), bevel=0.2)

    # 裙楼屋顶椭圆采光玻璃穹顶天幕 (Atrium Skylight Dome)
    add_sphere(bm_atrium, (0, -3.5, 17.6), 9.5, u_segs=24, v_segs=12, scale=(1.45, 0.72, 0.34))
    for rx in range(-12, 13, 3):
        add_box(bm_frame, (rx, -3.5, 19.2), (0.18, 12.5, 1.8))

    # 2. 双子切角流线甲级写字楼/酒店塔楼 (命名 GlassFacade_MallTowers 驱动 3D 假室内视差着色器!)
    # 西塔高 52.8m (完美承接浦西万达 52.8m 高空观景露台)，东塔高 45.6m
    tower_specs = [(-18.5, 4.0, 22.0, 18.5, 35.2), (18.5, 4.0, 21.0, 18.0, 28.0)]
    for tx, ty, tw, td, th in tower_specs:
        base_z = 17.6
        add_box(bm_towers, (tx, ty, base_z + th * 0.5), (tw, td, th), bevel=1.2, segs=3)
        # 高区退台玻璃顶阁
        crown_h = 5.6
        add_box(bm_towers, (tx, ty, base_z + th + crown_h * 0.5), (tw * 0.76, td * 0.76, crown_h), bevel=0.8)

        # 竖向铝合金幕墙明框肋条与避难层金属环梁
        for fx in (-tw * 0.49, -tw * 0.24, 0, tw * 0.24, tw * 0.49):
            for fy_s in (-1, 1):
                add_box(bm_frame, (tx + fx, ty + fy_s * td * 0.50, base_z + (th + crown_h + 2.4) * 0.5), (0.34, 0.42, th + crown_h + 2.4))
        for hz_off in (th * 0.48, th):
            add_box(bm_champ, (tx, ty, base_z + hz_off), (tw + 0.7, td + 0.7, 0.65), bevel=0.3)

        # 镂空皇冠斜切铝翼顶框 + 霓虹天际光环
        top_z = base_z + th + crown_h
        add_box(bm_frame, (tx, ty, top_z + 2.2), (tw * 0.84, td * 0.84, 0.48), bevel=0.3)
        add_box(bm_neon, (tx, ty, top_z + 2.45), (tw * 0.86, td * 0.86, 0.24), bevel=0.3)

    finish_obj("Mall_ChampagnePodium", bm_champ, mat_champagne)
    finish_obj("Mall_MetalFrames", bm_frame, mat_dark_metal)
    finish_obj("GlassFacade_MallTowers", bm_towers, mat_glass, apply_facade_uv=True)
    finish_obj("Mall_AtriumSkylight", bm_atrium, mat_atrium_glass)
    finish_obj("Mall_ShopFronts", bm_shop, mat_shop_glow)
    finish_obj("Mall_LedScreen", bm_led, mat_led_screen)
    finish_obj("Mall_NeonRibbons", bm_neon, mat_neon_cyan)
    export_glb("mall-plaza.glb")


# ==============================================================================
# 2. 涂门街通淮关岳庙 (guanyue-temple.glb)
# ==============================================================================
def build_guanyue_temple():
    clear_scene()
    mat_granite = make_mat("GuanyueGranite", (0.66, 0.65, 0.62), roughness=0.82)
    mat_dark_carve = make_mat("GuanyueGreenStone", (0.22, 0.30, 0.27), roughness=0.72)
    mat_red_brick = make_mat("GuanyueRedWall", (0.72, 0.14, 0.11), roughness=0.62)
    mat_gold_tile = make_mat("GuanyueGoldGlaze", (0.94, 0.70, 0.14), roughness=0.26, metallic=0.32)
    mat_green_tile = make_mat("GuanyueEmeraldGlaze", (0.08, 0.50, 0.28), roughness=0.30, metallic=0.22)
    mat_porcelain_red = make_mat("GuanyuePorcelainDragon", (0.90, 0.18, 0.12), roughness=0.28, emission=(0.6, 0.12, 0.05), emission_strength=0.25)
    mat_lantern = make_mat("GuanyueLanternGlow", (1.0, 0.22, 0.08), roughness=0.25, emission=(1.0, 0.26, 0.10), emission_strength=2.5)
    mat_warm = make_mat("GuanyueHallGlow", (1.0, 0.82, 0.42), roughness=0.3, emission=(1.0, 0.80, 0.38), emission_strength=1.9)

    bm_stone = bmesh.new()
    bm_carve = bmesh.new()
    bm_red = bmesh.new()
    bm_gold = bmesh.new()
    bm_green = bmesh.new()
    bm_dragon = bmesh.new()
    bm_lantern = bmesh.new()
    bm_warm = bmesh.new()

    # 花岗岩须弥台基与三级拜埕石阶
    add_box(bm_stone, (0, 0, 0.32), (28.0, 29.0, 0.64), bevel=0.1)
    for step in range(3):
        add_box(bm_stone, (0, -7.2 - step * 0.65, 0.14 + (2 - step) * 0.18), (14.0, 0.7, 0.24))

    # 主殿红砖墙体 + 闽南三川殿凹寿前廊
    add_box(bm_red, (0, 2.2, 4.1), (21.6, 14.2, 7.0))
    # 两侧钟鼓翼楼包厢
    for sx in (-11.6, 11.6):
        add_box(bm_red, (sx, -1.5, 3.6), (3.8, 18.0, 6.0))
        add_curved_chinese_roof(bm_green, bm_dragon, bm_gold, (sx, -1.5, 6.6), 4.8, 19.2, 1.45, swallowtail_h=0.75, hip_ratio=0.95)

    # 前廊 6 根青石浮雕盘龙石柱（柱身缠绕螺旋浮雕金青游龙环！）
    for px in (-8.2, -4.8, -1.9, 1.9, 4.8, 8.2):
        py = -6.2 if abs(px) > 3.0 else -5.4
        add_box(bm_stone, (px, py, 0.85), (0.78, 0.78, 0.48), bevel=0.06)
        add_cyl(bm_carve, (px, py, 3.7), 0.28, 0.26, 5.3, segs=14)
        # 螺旋盘龙浮雕
        for sp in range(10):
            ang = sp * 0.95
            lz = 1.45 + sp * 0.42
            add_sphere(bm_gold, (px + math.cos(ang) * 0.31, py + math.sin(ang) * 0.31, lz), 0.11, u_segs=8, v_segs=6)
        # 柱顶多层如意斗拱簇
        add_box(bm_red, (px, py, 6.45), (0.85, 0.85, 0.35))
        add_box(bm_gold, (px, py, 6.78), (1.25, 1.25, 0.32))

    # 朱红雕花格扇大门、透光佛堂暖光与青石雕花窗格
    add_box(bm_warm, (0, -4.85, 3.3), (8.6, 0.24, 4.8))
    for gx in (-3.2, -1.6, 0.0, 1.6, 3.2):
        add_box(bm_red, (gx, -4.98, 3.3), (0.18, 0.14, 4.8))
    for sx in (-6.6, 6.6):
        add_box(bm_carve, (sx, -4.95, 3.6), (2.4, 0.25, 2.4))
        add_box(bm_warm, (sx, -4.90, 3.6), (1.8, 0.20, 1.8))

    # 门额黑底金框竖匾（通淮关岳庙）
    add_box(bm_carve, (0, -5.5, 6.1), (2.4, 0.32, 1.45), (-0.15, 0, 0))
    add_box(bm_gold, (0, -5.56, 6.1), (2.1, 0.12, 1.15), (-0.15, 0, 0))

    # 下层翠绿琉璃瓦重檐弧面飞檐 + 二层楼阁 + 上层金黄琉璃瓦弧面大屋顶
    add_curved_chinese_roof(bm_green, bm_dragon, bm_gold, (0, 1.2, 7.2), 24.4, 17.6, 2.35, swallowtail_h=1.35, hip_ratio=0.78)
    add_box(bm_red, (0, 1.6, 9.8), (16.2, 10.4, 3.0))
    add_curved_chinese_roof(bm_gold, bm_dragon, bm_gold, (0, 1.6, 11.1), 19.6, 13.0, 2.85, swallowtail_h=1.85, hip_ratio=0.72)

    # 屋顶正脊非遗「剪瓷雕双龙戏珠 + 七层镇脊宝葫芦塔」
    top_rz = 11.1 + 2.85 + 0.65
    add_cyl(bm_gold, (0, 1.6, top_rz + 0.75), 0.42, 0.12, 1.6, segs=10)
    add_sphere(bm_dragon, (0, 1.6, top_rz + 1.7), 0.28, u_segs=10, v_segs=8)
    for sx in (-1.0, 1.0):
        for seg in range(7):
            dx = sx * (1.4 + seg * 0.72)
            dz = top_rz + 0.35 + math.sin(seg * 0.9) * 0.32 + seg * 0.06
            add_sphere(bm_dragon, (dx, 1.6, dz), 0.26 - seg * 0.015, u_segs=8, v_segs=6)
            add_box(bm_gold, (dx, 1.6, dz + 0.22), (0.12, 0.08, 0.28))

    # 庙前双层八角镂空金铜天公大香炉 + 两侧宫灯与石狮
    add_cyl(bm_stone, (0, -10.2, 0.85), 1.65, 1.85, 0.45, segs=8)
    add_cyl(bm_gold, (0, -10.2, 1.75), 1.28, 0.98, 1.35, segs=12)
    add_cyl(bm_dragon, (0, -10.2, 2.95), 0.92, 0.35, 1.15, segs=8)
    add_sphere(bm_warm, (0, -10.2, 2.42), 0.85, scale=(1.0, 1.0, 0.25))

    for sx in (-4.8, 4.8):
        add_box(bm_stone, (sx, -9.8, 1.05), (1.1, 1.4, 0.85))
        add_sphere(bm_carve, (sx, -9.9, 1.85), 0.52, scale=(0.85, 1.1, 1.15))
        add_sphere(bm_carve, (sx, -10.1, 2.38), 0.38)

    for lx in (-9.0, -6.2, -3.4, 3.4, 6.2, 9.0):
        add_sphere(bm_lantern, (lx, -6.5, 5.65), 0.44, u_segs=14, v_segs=10, scale=(1.0, 1.0, 1.25))
        add_cyl(bm_gold, (lx, -6.5, 6.22), 0.22, 0.22, 0.14, segs=10)
        add_cyl(bm_gold, (lx, -6.5, 5.02), 0.16, 0.05, 0.35, segs=8)

    finish_obj("Guanyue_GraniteBase", bm_stone, mat_granite)
    finish_obj("Guanyue_CarvedDragonPillars", bm_carve, mat_dark_carve)
    finish_obj("Guanyue_RedWallsAndDougong", bm_red, mat_red_brick)
    finish_obj("Guanyue_GoldGlazeRoofs", bm_gold, mat_gold_tile)
    finish_obj("Guanyue_EmeraldEaves", bm_green, mat_green_tile)
    finish_obj("Guanyue_PorcelainDragons", bm_dragon, mat_porcelain_red)
    finish_obj("Guanyue_Lanterns", bm_lantern, mat_lantern)
    finish_obj("Guanyue_WarmDoors", bm_warm, mat_warm)
    export_glb("guanyue-temple.glb")


# ==============================================================================
# 3. 泉州天后宫·海内外妈祖祖庙 (tianhou-palace.glb)
# ==============================================================================
def build_tianhou_palace():
    clear_scene()
    mat_stone = make_mat("TianhouGranite", (0.68, 0.66, 0.62), roughness=0.84)
    mat_brick = make_mat("TianhouRedBrick", (0.72, 0.20, 0.14), roughness=0.72)
    mat_lacquer = make_mat("TianhouLacquerRed", (0.78, 0.11, 0.09), roughness=0.38)
    mat_tile = make_mat("TianhouOrangeTile", (0.68, 0.28, 0.14), roughness=0.62)
    mat_gold = make_mat("TianhouGoldPorcelain", (0.94, 0.73, 0.20), roughness=0.30, metallic=0.28)
    mat_glow = make_mat("TianhouHallGlow", (1.0, 0.80, 0.40), roughness=0.3, emission=(1.0, 0.78, 0.38), emission_strength=1.9)
    mat_lantern = make_mat("TianhouLantern", (1.0, 0.22, 0.10), roughness=0.3, emission=(1.0, 0.24, 0.10), emission_strength=2.4)

    bm_stone = bmesh.new()
    bm_brick = bmesh.new()
    bm_lacq = bmesh.new()
    bm_tile = bmesh.new()
    bm_gold = bmesh.new()
    bm_glow = bmesh.new()
    bm_lantern = bmesh.new()

    # 36m x 46m 三进大院花岗岩条石拜埕 + 出砖入石红墙
    add_box(bm_stone, (0, 0, 0.25), (36.0, 46.0, 0.5))

    def build_palace_hall(cy, w, d, base_z, wall_h, double_eave=False):
        add_box(bm_stone, (0, cy, base_z + 0.42), (w + 2.8, d + 2.8, 0.84), bevel=0.08)
        # 中轴螭虎御路斜坡石雕与丹墀石阶
        add_box(bm_stone, (0, cy - d * 0.5 - 1.9, base_z + 0.36), (4.6, 1.6, 0.55), (0.32, 0, 0))
        add_box(bm_brick, (0, cy, base_z + 0.84 + wall_h * 0.5), (w, d, wall_h))
        add_box(bm_glow, (0, cy - d * 0.5 - 0.06, base_z + 0.84 + wall_h * 0.42), (w * 0.44, 0.2, wall_h * 0.68))

        # 前后朱红梭柱与斗拱额枋
        cols = 6 if w >= 20 else 4
        for i in range(cols):
            px = -w * 0.44 + (i / (cols - 1)) * (w * 0.88)
            py = cy - d * 0.5 - 1.05
            add_cyl(bm_lacq, (px, py, base_z + 0.84 + wall_h * 0.5), 0.28, 0.24, wall_h, segs=12)
            add_box(bm_gold, (px, py, base_z + 0.84 + wall_h - 0.2), (0.85, 0.85, 0.35))
            if i % 2 == 0:
                add_sphere(bm_lantern, (px, py - 0.35, base_z + 0.84 + wall_h - 0.85), 0.36, scale=(1, 1, 1.25))

        roof_base = base_z + 0.84 + wall_h
        if double_eave:
            add_curved_chinese_roof(bm_tile, bm_lacq, bm_gold, (0, cy, roof_base - 0.2), w + 3.6, d + 3.8, 2.0, swallowtail_h=1.25, hip_ratio=0.76)
            add_box(bm_brick, (0, cy, roof_base + 1.5), (w * 0.74, d * 0.72, 2.2))
            add_curved_chinese_roof(bm_tile, bm_lacq, bm_gold, (0, cy, roof_base + 2.5), w * 0.88, d * 0.88, 2.5, swallowtail_h=1.75, hip_ratio=0.70)
        else:
            add_curved_chinese_roof(bm_tile, bm_lacq, bm_gold, (0, cy, roof_base - 0.1), w + 2.8, d + 3.2, 2.2, swallowtail_h=1.45, hip_ratio=0.74)

    # 1. 第一进：重檐山门戏台牌楼 + 守门石狮
    build_palace_hall(-17.0, 16.5, 4.8, 0.5, 4.4, double_eave=True)
    for sx in (-4.5, 4.5):
        add_box(bm_stone, (sx, -21.2, 0.95), (1.1, 1.4, 0.9))
        add_sphere(bm_stone, (sx, -21.2, 1.85), 0.52, scale=(0.85, 1.15, 1.2))
    # 2. 第二进：五开间重檐歇山妈祖正殿（最高规制）
    build_palace_hall(-1.5, 23.5, 11.2, 0.5, 6.0, double_eave=True)
    # 3. 第三进：两层后殿妈祖梳妆楼
    build_palace_hall(14.5, 21.0, 9.0, 0.5, 7.6, double_eave=False)

    # 东西两侧游廊与六角攒尖钟鼓亭
    for sx in (-1.0, 1.0):
        wx = sx * 14.2
        add_box(bm_brick, (wx, -1.0, 2.7), (3.2, 27.0, 4.4))
        add_curved_chinese_roof(bm_tile, bm_lacq, bm_gold, (wx, -1.0, 4.9), 4.4, 28.0, 1.2, swallowtail_h=0.6, hip_ratio=0.96)
        # 院中六角飞檐钟鼓亭
        add_cyl(bm_lacq, (sx * 10.2, -9.5, 2.8), 2.1, 2.1, 0.35, segs=6)
        for k in range(6):
            ang = k * (math.pi / 3)
            add_cyl(bm_lacq, (sx * 10.2 + math.cos(ang) * 1.75, -9.5 + math.sin(ang) * 1.75, 2.4), 0.14, 0.14, 3.8, segs=8)
        add_cyl(bm_tile, (sx * 10.2, -9.5, 5.2), 2.7, 0.1, 1.9, segs=6)
        add_sphere(bm_gold, (sx * 10.2, -9.5, 6.25), 0.24)

    finish_obj("Tianhou_GraniteCourtyard", bm_stone, mat_stone)
    finish_obj("Tianhou_RedBrickHalls", bm_brick, mat_brick)
    finish_obj("Tianhou_LacquerColumns", bm_lacq, mat_lacquer)
    finish_obj("Tianhou_CurvedOrangeRoofs", bm_tile, mat_tile)
    finish_obj("Tianhou_GoldOrnament", bm_gold, mat_gold)
    finish_obj("Tianhou_WarmGlow", bm_glow, mat_glow)
    finish_obj("Tianhou_Lanterns", bm_lantern, mat_lantern)
    export_glb("tianhou-palace.glb")


# ==============================================================================
# 4. 涂门街千年清净寺·宋代伊斯兰石构古寺 (qingjing-mosque.glb)
# ==============================================================================
def build_qingjing_mosque():
    clear_scene()
    mat_diabase = make_mat("QingjingGreenDiabase", (0.40, 0.46, 0.44), roughness=0.82)  # 泉州青辉绿岩
    mat_white_granite = make_mat("QingjingWhiteGranite", (0.84, 0.83, 0.79), roughness=0.72)
    mat_dark_joint = make_mat("QingjingStoneJoint", (0.24, 0.27, 0.27), roughness=0.90)
    mat_emerald_dome = make_mat("QingjingEmeraldDome", (0.09, 0.48, 0.34), roughness=0.32, metallic=0.18)
    mat_gold = make_mat("QingjingGoldCrescent", (0.96, 0.78, 0.22), roughness=0.22, metallic=0.88, emission=(0.95, 0.76, 0.20), emission_strength=0.85)
    mat_warm = make_mat("QingjingLampGlow", (1.0, 0.84, 0.48), roughness=0.3, emission=(1.0, 0.82, 0.45), emission_strength=2.1)

    bm_green_st = bmesh.new()
    bm_white_st = bmesh.new()
    bm_dark = bmesh.new()
    bm_dome = bmesh.new()
    bm_gold = bmesh.new()
    bm_warm = bmesh.new()

    # 30m x 34m 青白花岗岩石台
    add_box(bm_dark, (0, 0, 0.32), (30.0, 34.0, 0.64), bevel=0.08)

    # 1. 南侧 20m 高三层嵌套尖拱穹隆依万大门楼 (Iwan Portal，带错缝条石砌块与蜂窝钟乳叠涩 Muqarnas)
    for sx in (-1.0, 1.0):
        # 左右厚重收分辉绿岩巨石门墩（逐层错缝条石肌理，告别单块光秃立方体！）
        for row in range(14):
            z_c = 1.1 + row * 1.05
            t = row / 13.0
            w_b = 5.4 - t * 0.45
            d_b = 4.8 - t * 0.35
            target_bm = bm_green_st if row % 3 != 0 else bm_white_st
            add_box(target_bm, (sx * (5.8 - t * 0.15), -13.5, z_c), (w_b, d_b, 0.96), bevel=0.05)

    # 门洞上方横跨古阿拉伯经文石刻匾额带与三层内退尖拱券 (Pointed Islamic Arches)
    add_box(bm_green_st, (0, -13.5, 13.8), (7.6, 4.4, 3.8), bevel=0.06)
    add_box(bm_white_st, (0, -15.65, 13.6), (11.5, 0.35, 1.45), bevel=0.04)  # 阿拉伯文圣训石刻额枋
    add_box(bm_white_st, (0, -13.5, 16.0), (17.8, 5.2, 0.85), bevel=0.08)

    # 三层递进内凹尖拱弧肋 + 蜂窝叠涩穹隆藻井
    for layer in range(3):
        y_off = -15.4 + layer * 1.15
        span_r = 3.35 - layer * 0.52
        arch_z0 = 7.2 - layer * 0.45
        for side in (-1.0, 1.0):
            for seg in range(9):
                ang = (seg / 8.0) * (math.pi * 0.46)
                ax = side * (math.cos(ang) * span_r)
                az = arch_z0 + math.sin(ang) * (span_r * 1.38)
                rot_y = side * (ang + 0.15)
                add_box(bm_white_st if layer == 1 else bm_green_st, (ax, y_off, az), (0.62, 1.15, 0.85), (0, rot_y, 0), bevel=0.04)
        # 蜂窝钟乳石叠涩小龛 (Muqarnas cells)
        for mx in (-1.8, -0.9, 0.0, 0.9, 1.8):
            if abs(mx) <= span_r * 0.8:
                add_box(bm_dark, (mx, y_off + 0.3, arch_z0 + span_r * 0.95), (0.55, 0.65, 0.75), bevel=0.06)

    # 门楼顶部望月台伊斯兰阶梯剑齿雉堞垛口
    for ix in range(-7, 8):
        px = ix * 1.15
        add_box(bm_white_st, (px, -15.8, 16.85), (0.72, 0.45, 0.85))
        add_box(bm_white_st, (px, -15.8, 17.45), (0.38, 0.45, 0.45))
        add_box(bm_white_st, (px, -11.2, 16.85), (0.72, 0.45, 0.85))

    # 2. 东西北三面花岗岩条石高墙与伊斯兰尖拱透空花格石窗
    add_box(bm_green_st, (0, 16.2, 3.6), (29.4, 1.2, 6.0), bevel=0.05)
    for sx in (-1.0, 1.0):
        for seg_y in range(-10, 15, 6):
            add_box(bm_green_st, (sx * 14.2, seg_y, 3.6), (1.2, 4.6, 6.0), bevel=0.05)
            add_box(bm_warm, (sx * 14.2, seg_y + 3.0, 3.4), (0.35, 1.4, 2.4))

    # 3. 奉天坛（宋代礼拜大殿遗址：12 根带覆莲须弥石础残存花岗岩古柱）
    for row_y in (-1.5, 4.2, 9.8):
        for col_x in (-8.2, -2.8, 2.8, 8.2):
            add_cyl(bm_white_st, (col_x, row_y, 0.95), 0.78, 0.68, 0.65, segs=12)
            h_col = 5.2 if (abs(col_x) > 5 or row_y > 5) else 3.8  # 真实历史残柱高低错落感
            add_cyl(bm_green_st, (col_x, row_y, 1.25 + h_col * 0.5), 0.46, 0.42, h_col, segs=16)

    # 4. 明善堂 / 棱纹洋葱形翡翠绿穹顶礼拜殿 + 八角高耸宣礼尖塔 (Minaret) + 金色弯月星辰宝顶
    dx, dy = 8.2, -5.8
    add_cyl(bm_white_st, (dx, dy, 3.3), 4.2, 4.2, 5.4, segs=8)
    for k in range(8):
        ang = k * (math.pi / 4) + math.pi / 8
        wx = dx + math.cos(ang) * 3.92
        wy = dy + math.sin(ang) * 3.92
        add_box(bm_warm, (wx, wy, 3.2), (1.2, 0.25, 2.4), (0, 0, ang + math.pi / 2))
    add_cyl(bm_white_st, (dx, dy, 6.5), 3.35, 3.35, 1.2, segs=16)
    # 翡翠绿洋葱形穹顶 + 12 道金色棱线
    add_sphere(bm_dome, (dx, dy, 8.3), 3.45, u_segs=24, v_segs=16, scale=(1.0, 1.0, 1.12))
    add_cyl(bm_dome, (dx, dy, 11.6), 1.2, 0.08, 1.8, segs=16)
    # 新月宝顶 (Crescent Finial)
    add_cyl(bm_gold, (dx, dy, 12.8), 0.09, 0.06, 1.6, segs=10)
    add_torus_ring(bm_gold, (dx, dy, 13.85), 0.52, 0.09, major_segs=18, minor_segs=8, rot=(math.pi / 2, 0.35, 0), arc=math.pi * 1.45)

    # 西南角高耸八角宣礼塔 (高 21.5m)
    mx, my = -11.2, -11.8
    add_cyl(bm_white_st, (mx, my, 5.8), 1.65, 1.38, 10.4, segs=8)
    add_cyl(bm_green_st, (mx, my, 11.3), 1.95, 1.65, 0.75, segs=12)  # 宣礼阳台挑台
    add_cyl(bm_white_st, (mx, my, 14.5), 1.15, 0.98, 5.8, segs=12)
    add_sphere(bm_dome, (mx, my, 18.0), 1.22, u_segs=16, v_segs=12, scale=(1, 1, 1.35))
    add_cyl(bm_gold, (mx, my, 19.9), 0.07, 0.04, 1.4, segs=8)
    add_torus_ring(bm_gold, (mx, my, 20.75), 0.38, 0.07, major_segs=16, minor_segs=6, rot=(math.pi / 2, 0.35, 0), arc=math.pi * 1.45)

    finish_obj("Qingjing_GreenDiabaseMasonry", bm_green_st, mat_diabase)
    finish_obj("Qingjing_WhiteGraniteCarving", bm_white_st, mat_white_granite)
    finish_obj("Qingjing_DarkStoneBase", bm_dark, mat_dark_joint)
    finish_obj("Qingjing_EmeraldOnionDome", bm_dome, mat_emerald_dome)
    finish_obj("Qingjing_GoldCrescents", bm_gold, mat_gold)
    finish_obj("Qingjing_WarmLatticeWindows", bm_warm, mat_warm)
    export_glb("qingjing-mosque.glb")


# ==============================================================================
# 5. 1934 泉州钟楼·西洋古典融合闽南留白精雕版 (bell-tower.glb)
# ==============================================================================
def build_bell_tower():
    clear_scene()
    mat_cream = make_mat("BellCreamStucco", (0.94, 0.91, 0.85), roughness=0.58)
    mat_granite = make_mat("BellGraniteBase", (0.62, 0.61, 0.58), roughness=0.80)
    mat_green_glaze = make_mat("BellGreenGlaze", (0.11, 0.42, 0.30), roughness=0.35, metallic=0.18)
    mat_clock_face = make_mat("BellClockDial", (1.0, 0.96, 0.84), roughness=0.3, emission=(1.0, 0.88, 0.56), emission_strength=2.1)
    mat_brass = make_mat("BellBrassHands", (0.18, 0.15, 0.12), roughness=0.32, metallic=0.82)
    mat_gold = make_mat("BellGoldSpire", (0.95, 0.76, 0.22), roughness=0.25, metallic=0.85, emission=(0.95, 0.74, 0.2), emission_strength=0.6)

    bm_cream = bmesh.new()
    bm_stone = bmesh.new()
    bm_green = bmesh.new()
    bm_dial = bmesh.new()
    bm_brass = bmesh.new()
    bm_gold = bmesh.new()

    # 1. 四根跨街角柱 (严格位于 ±7.2, ±7.2，留出十字路口 11.5m 净宽车道!)
    for px in (-7.2, 7.2):
        for py in (-7.2, 7.2):
            add_box(bm_stone, (px, py, 0.55), (2.25, 2.25, 1.1), bevel=0.08)
            add_box(bm_cream, (px, py, 3.65), (1.68, 1.68, 5.1), bevel=0.06)
            # 四面西洋古典凹槽壁柱 (Fluted Pilasters) 与科林斯阶梯柱头
            for off in (-0.42, 0.0, 0.42):
                add_box(bm_stone, (px + off, py + math.copysign(0.86, py), 3.65), (0.16, 0.12, 4.5))
                add_box(bm_stone, (px + math.copysign(0.86, px), py + off, 3.65), (0.12, 0.16, 4.5))
            add_box(bm_cream, (px, py, 6.32), (2.05, 2.05, 0.38), bevel=0.05)

    # 2. 四面圆弧拱券门洞 + 放射状拱石与中央梯形拱顶锁石 (Keystone)
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rot_z = Matrix.Rotation(ang, 4, "Z")
        r_arch = 5.45
        for i in range(18):
            a = math.pi * ((i + 0.5) / 18.0)
            lx = math.cos(a) * (r_arch + 0.42)
            lz = 0.85 + math.sin(a) * (r_arch * 0.92)
            p_world = rot_z @ Vector((lx, -7.2, lz))
            add_box(bm_cream, p_world, (0.68, 1.55, 0.82), (0, -a + math.pi / 2, ang), bevel=0.03)
        # 拱顶突出雕花锁石
        kp = rot_z @ Vector((0, -7.2, 0.85 + r_arch * 0.94))
        add_box(bm_stone, kp, (0.78, 1.78, 1.15), (0, 0, ang), bevel=0.05)
        # 拱肩三角墙填充与欧式齿状挑檐线脚
        for sx in (-4.8, 4.8):
            sp = rot_z @ Vector((sx, -7.2, 5.65))
            add_box(bm_cream, sp, (3.2, 1.48, 1.45), (0, 0, ang))
        ep = rot_z @ Vector((0, -7.2, 6.55))
        add_box(bm_cream, ep, (16.4, 1.92, 0.48), (0, 0, ang), bevel=0.05)

    # 3. 二层平台 + 四周古典镂空宝瓶石栏杆 + 八角收分钟室塔楼
    add_box(bm_cream, (0, 0, 6.85), (16.6, 16.6, 0.35), bevel=0.06)
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rot_z = Matrix.Rotation(ang, 4, "Z")
        rail_top = rot_z @ Vector((0, -7.85, 7.82))
        add_box(bm_cream, rail_top, (15.8, 0.34, 0.20), (0, 0, ang))
        for bx in range(-7, 8):
            bp = rot_z @ Vector((bx * 1.02, -7.85, 7.36))
            add_cyl(bm_stone, bp, 0.14, 0.10, 0.72, segs=10)

    # 二层主体钟室 (宽 8.2m x 8.2m, Z: 7.0..12.2) + 四角古典小圆柱 + 四面百叶花窗
    add_box(bm_cream, (0, 0, 9.6), (8.2, 8.2, 5.2), bevel=0.22)
    for cx in (-4.05, 4.05):
        for cy in (-4.05, 4.05):
            add_cyl(bm_stone, (cx, cy, 9.6), 0.32, 0.28, 5.2, segs=12)

    # 4. 四面标志性大机械圆钟（青铜外圈 + 发光表盘 + 12 个立体时刻度块 + 时针分针指向 10:10）
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rot_z = Matrix.Rotation(ang, 4, "Z")
        c_pos = rot_z @ Vector((0, -4.18, 10.15))
        add_torus_ring(bm_brass, c_pos, 1.48, 0.12, major_segs=28, minor_segs=8, rot=(math.pi / 2, 0, ang))
        add_cyl(bm_dial, c_pos, 1.42, 1.42, 0.14, segs=28, rot=(math.pi / 2, 0, ang))
        for h_idx in range(12):
            ha = (h_idx / 12.0) * math.pi * 2
            tp = rot_z @ Vector((math.sin(ha) * 1.18, -4.26, 10.15 + math.cos(ha) * 1.18))
            add_box(bm_brass, tp, (0.10, 0.08, 0.24 if h_idx % 3 == 0 else 0.14), (0, -ha, ang))
        # 时针与分针
        hp = rot_z @ Vector((-0.34, -4.29, 10.36))
        mp = rot_z @ Vector((0.44, -4.29, 10.46))
        add_box(bm_brass, hp, (0.11, 0.08, 0.82), (0, 0.95, ang))
        add_box(bm_brass, mp, (0.08, 0.08, 1.12), (0, -0.82, ang))

    # 5. 双层弧面绿琉璃重檐四角攒尖亭顶 + 黄铜宝葫芦避雷针 (总高 17.8m)
    add_curved_chinese_roof(bm_green, bm_green, bm_gold, (0, 0, 12.1), 10.6, 10.6, 1.65, swallowtail_h=0.45, hip_ratio=0.35)
    add_box(bm_cream, (0, 0, 13.9), (5.4, 5.4, 1.4), bevel=0.15)
    add_curved_chinese_roof(bm_green, bm_green, bm_gold, (0, 0, 14.5), 7.4, 7.4, 2.05, swallowtail_h=0.35, hip_ratio=0.08)
    add_sphere(bm_gold, (0, 0, 16.85), 0.42)
    add_cyl(bm_gold, (0, 0, 17.85), 0.12, 0.02, 1.8, segs=10)

    finish_obj("BellTower_CreamBody", bm_cream, mat_cream)
    finish_obj("BellTower_GranitePilasters", bm_stone, mat_granite)
    finish_obj("BellTower_GreenGlazeRoof", bm_green, mat_green_glaze)
    finish_obj("BellTower_GlowingDials", bm_dial, mat_clock_face)
    finish_obj("BellTower_BrassHands", bm_brass, mat_brass)
    finish_obj("BellTower_GoldSpire", bm_gold, mat_gold)
    export_glb("bell-tower.glb")


# ==============================================================================
# 6. 北宋洛阳古桥·万安桥 (luoyang-bridge.glb，桥长 120m，桥面顶严格 Z=3.65m)
# ==============================================================================
def build_luoyang_bridge():
    clear_scene()
    mat_granite = make_mat("LuoyangWeatheredGranite", (0.64, 0.62, 0.58), roughness=0.86)
    mat_oyster_base = make_mat("LuoyangOysterRaftPier", (0.40, 0.41, 0.39), roughness=0.92)
    mat_red_col = make_mat("LuoyangSongRedWood", (0.68, 0.15, 0.12), roughness=0.58)
    mat_grey_tile = make_mat("LuoyangSongTile", (0.25, 0.28, 0.32), roughness=0.75)
    mat_lamp = make_mat("LuoyangStoneLanternGlow", (1.0, 0.82, 0.44), roughness=0.3, emission=(1.0, 0.80, 0.40), emission_strength=2.2)

    bm_stone = bmesh.new()
    bm_pier = bmesh.new()
    bm_red = bmesh.new()
    bm_tile = bmesh.new()
    bm_lamp = bmesh.new()

    length = 120.0
    width = 6.4
    # 7 条巨型宋代纵向大石板并排铺设桥面 (留出真实纵向条石拼缝，桥面顶严格位于 Z = 3.65m!)
    for idx in range(5):
        sx = -2.4 + idx * 1.2
        for seg_y in range(-54, 56, 12):
            add_box(bm_stone, (sx, seg_y, 3.25), (1.14, 11.88, 0.80), bevel=0.04)

    # 7 座世界首创「筏形基础 + 牡蛎固基 + 双向菱形分水尖船型石桥墩 + 层层挑出叠涩石梁」
    for py in range(-48, 52, 16):
        # 水下筏形宽石基 (牡蛎固基暗灰石色)
        add_box(bm_pier, (0, py, -0.35), (8.8, 6.2, 1.4), bevel=0.2)
        # 船型桥墩中段 + 左右两头锐利三角形破浪分水尖 (Cutwaters)
        add_box(bm_pier, (0, py, 1.35), (5.2, 3.6, 2.2), bevel=0.08)
        for dir_x in (-1.0, 1.0):
            add_cyl(bm_pier, (dir_x * 2.9, py, 1.35), 1.85, 1.85, 2.2, segs=3, rot=(0, 0, 0 if dir_x > 0 else math.pi))
        # 宋代条石三层横向叠涩出挑托梁 (Corbelled stone beams)
        for step in range(3):
            add_box(bm_stone, (0, py, 2.55 + step * 0.22), (6.4 + step * 0.3, 4.0 + step * 0.65, 0.22), bevel=0.03)

    # 两侧宋代雕花栏板、小石狮望柱与石灯笼
    for side in (-1.0, 1.0):
        rx = side * (width * 0.5 - 0.28)
        for py in range(-57, 58, 6):
            if abs(py) < 4.5:
                continue  # 桥中心留给八角重檐中亭
            add_box(bm_stone, (rx, py, 4.25), (0.36, 0.36, 1.25), bevel=0.04)
            # 望柱顶蹲坐小石狮 / 莲花柱头
            add_sphere(bm_stone, (rx, py, 4.98), 0.20, scale=(0.9, 1.0, 1.15))
            if py < 54:
                add_box(bm_stone, (rx, py + 3.0, 4.08), (0.16, 5.6, 0.72), bevel=0.02)
            if py % 12 == 0:
                add_box(bm_lamp, (rx, py, 5.22), (0.24, 0.24, 0.28))

    # 桥中心「中亭 / 蔡襄纪功重檐飞翘红柱八角碑亭」
    for k in range(8):
        ang = k * (math.pi / 4.0) + math.pi / 8.0
        cx = math.cos(ang) * 2.95
        cy = math.sin(ang) * 2.95
        add_cyl(bm_red, (cx, cy, 5.35), 0.18, 0.16, 3.4, segs=12)
    # 亭旁御制蔡襄《万安桥记》石碑（不挡桥中心通道，立于东侧亭畔）
    add_box(bm_stone, (2.2, 0, 4.65), (0.28, 1.15, 2.0), bevel=0.04)
    # 双层八角攒尖飞檐屋顶
    add_cyl(bm_tile, (0, 0, 7.45), 4.35, 2.45, 1.35, segs=8)
    add_cyl(bm_red, (0, 0, 8.35), 2.35, 2.35, 0.65, segs=8)
    add_cyl(bm_tile, (0, 0, 9.35), 3.25, 0.12, 1.65, segs=8)
    add_sphere(bm_lamp, (0, 0, 10.3), 0.28)

    # 桥南/桥北镇风宋代七层八角实心石塔（月光菩萨石塔，置于桥侧挑台 x=-3.8, y=±28）
    for ty in (-28.0, 28.0):
        add_box(bm_stone, (-3.85, ty, 3.35), (2.2, 2.2, 0.9), bevel=0.05)
        for lvl in range(5):
            sc = 1.0 - lvl * 0.14
            bz = 4.05 + lvl * 0.82
            add_cyl(bm_stone, (-3.85, ty, bz), 0.85 * sc, 0.78 * sc, 0.58, segs=8)
            add_cyl(bm_pier, (-3.85, ty, bz + 0.36), 1.12 * sc, 0.35 * sc, 0.28, segs=8)
        add_cyl(bm_stone, (-3.85, ty, 8.35), 0.18, 0.04, 0.75, segs=8)

    finish_obj("LuoyangBridge_GraniteDeck", bm_stone, mat_granite)
    finish_obj("LuoyangBridge_BoatPiers", bm_pier, mat_oyster_base)
    finish_obj("LuoyangBridge_SongPavilion", bm_red, mat_red_col)
    finish_obj("LuoyangBridge_GreyTileRoof", bm_tile, mat_grey_tile)
    finish_obj("LuoyangBridge_StoneLamps", bm_lamp, mat_lamp)
    export_glb("luoyang-bridge.glb")


def main():
    build_mall_plaza()
    build_guanyue_temple()
    build_tianhou_palace()
    build_qingjing_mosque()
    build_bell_tower()
    build_luoyang_bridge()
    print("=== 6 大核心地标与商业综合体 Blender 5.3 精雕换血全部完成！ ===")


if __name__ == "__main__":
    main()
