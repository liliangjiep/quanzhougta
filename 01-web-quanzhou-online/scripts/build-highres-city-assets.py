"""
Blender 5.3.0 高精度构件与曲面建模脚本：
生成对标参考视频与《网上南宁》引擎的 6 款核心 3D 资产：
1. cbd-bamboo-tower.glb      —— 156m 海丝金融塔（连续回转抛物曲面 + 56根立体经线铝肋 + 36层环梁 + 镂空斜交钢构塔尖 + 9m斜撑柱廊玻璃大堂）
2. cbd-stepped-hq.glb        —— 98m 错层悬挑甲级写字楼（L型三体块咬合 + 立体明框立挺/层间梁 + 避难百叶层 + 镂空塔冠 + 7.2m花岗岩柱廊透明大堂）
3. cbd-twin-podium-tower.glb —— 84m 商业裙楼综合写字楼（三层石材立柱分隔橱窗商业裙楼 + 双子退台竖向遮阳翼片主塔）
4. supercar.glb              —— 曲面细分楔形宽体橙色超跑（轮拱掏空、车门侧进气道、溜背玻璃舱与百叶后盖、回旋镖LED尾灯、碳纤扩散器四出排气、五辐轮毂+红卡钳、闽C·QZ888蓝牌）
5. traffic-sedan.glb         —— 曲面细分现代流线轿跑交通车（支持 Car_Paint 动态换色）
6. lush-street-tree.glb      —— 自然分叉树干枝条 + 多层Alpha叶片纹理交叉树冠行道树
"""
import math
import os
import random
import tempfile
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models"))
TMP_TEX_DIR = os.path.join(tempfile.gettempdir(), "quanzhou_blender_tex")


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


def make_pbr_mat(
    name: str,
    color=(0.8, 0.8, 0.8),
    roughness=0.4,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    clearcoat=0.0,
    alpha=1.0,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and clearcoat > 0:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def create_obj_from_bmesh(name: str, bm: bmesh.types.BMesh, mat, smooth=False):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def append_metric_uv_box(
    bm: bmesh.types.BMesh,
    uv_layer,
    center: tuple,
    size: tuple,
    bay_w=2.4,
    floor_h=3.8,
):
    """添加带真实米制等比 UV 的长方体（1 UV = bay_w × floor_h，供前端 3D 假室内视差 Shader 直接采样）"""
    cx, cy, cz = center
    sx, sy, sz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    corners = [
        Vector((cx - sx, cy - sy, cz - sz)),
        Vector((cx + sx, cy - sy, cz - sz)),
        Vector((cx + sx, cy + sy, cz - sz)),
        Vector((cx - sx, cy + sy, cz - sz)),
        Vector((cx - sx, cy - sy, cz + sz)),
        Vector((cx + sx, cy - sy, cz + sz)),
        Vector((cx + sx, cy + sy, cz + sz)),
        Vector((cx - sx, cy + sy, cz + sz)),
    ]
    verts = [bm.verts.new(c) for c in corners]
    # 6 个面的顶点索引（外法线朝外）与水平切向轴
    face_defs = [
        ([0, 1, 5, 4], "x"),  # -Y (对应 Three.js +Z 正立面)
        ([2, 3, 7, 6], "x"),  # +Y (对应 Three.js -Z 背立面)
        ([1, 2, 6, 5], "y"),  # +X 右立面
        ([3, 0, 4, 7], "y"),  # -X 左立面
        ([4, 5, 6, 7], "top"),
        ([3, 2, 1, 0], "bot"),
    ]
    for idxs, kind in face_defs:
        f = bm.faces.new([verts[i] for i in idxs])
        for loop in f.loops:
            co = loop.vert.co
            if kind == "x":
                loop[uv_layer].uv = ((co.x - (cx - sx)) / bay_w, co.z / floor_h)
            elif kind == "y":
                loop[uv_layer].uv = ((co.y - (cy - sy)) / bay_w, co.z / floor_h)
            else:
                loop[uv_layer].uv = (co.x / bay_w, co.y / bay_w)


def add_simple_box(bm: bmesh.types.BMesh, center: tuple, size: tuple, rot_z=0.0, rot_x=0.0, rot_y=0.0):
    mat_rot = (
        Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Rotation(rot_y, 4, "Y")
        @ Matrix.Rotation(rot_x, 4, "X")
    )
    mat = Matrix.Translation(Vector(center)) @ mat_rot @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


# ==============================================================================
# 1. 156m 海丝金融塔（对标春笋大厦 crTower：连续回转曲面 + 56根立体经线铝肋 + 镂空尖顶塔冠 + 柱廊透明大堂）
# ==============================================================================
def build_cbd_bamboo_tower():
    clear_scene()

    glass_mat = make_pbr_mat(
        "GlassFacade_Bamboo",
        color=(0.34, 0.56, 0.74),
        roughness=0.08,
        metallic=0.86,
        clearcoat=0.9,
    )
    lobby_glass_mat = make_pbr_mat(
        "GlassFacade_Lobby",
        color=(0.55, 0.75, 0.88),
        roughness=0.06,
        metallic=0.35,
        alpha=0.58,
    )
    alum_rib_mat = make_pbr_mat("AlumMullions", color=(0.82, 0.86, 0.90), roughness=0.22, metallic=0.88)
    spandrel_mat = make_pbr_mat("DarkSpandrel", color=(0.14, 0.19, 0.26), roughness=0.36, metallic=0.72)
    granite_col_mat = make_pbr_mat("LobbyColumn", color=(0.24, 0.27, 0.32), roughness=0.35, metallic=0.45)
    warm_core_mat = make_pbr_mat(
        "WarmLobbyCore",
        color=(1.0, 0.88, 0.68),
        roughness=0.35,
        emission=(1.0, 0.82, 0.52),
        emission_strength=2.2,
    )
    beacon_mat = make_pbr_mat(
        "CrownBeacon",
        color=(0.95, 0.98, 1.0),
        roughness=0.2,
        emission=(0.75, 0.90, 1.0),
        emission_strength=3.0,
    )

    def radius_at_z(z: float) -> float:
        # 0m -> 13.8m, 38m -> 17.8m(微鼓腹), 136m -> 5.6m, 156m -> 0.55m(塔冠尖顶)
        if z <= 136.0:
            t = z / 136.0
            swell = math.sin(t * math.pi * 0.82 + 0.34)
            return max(4.5, 18.2 * swell * (1.0 - 0.36 * (t ** 1.25)))
        else:
            t2 = (z - 136.0) / 20.0
            r_base = radius_at_z(136.0)
            return max(0.35, r_base * (1.0 - t2 ** 0.88))

    # --- A. 连续平滑玻璃幕墙主体 (9.0m ~ 136.0m，绝无分段断层) ---
    bm_glass = bmesh.new()
    uv_layer = bm_glass.loops.layers.uv.new("UVMap")
    radial_segs = 56
    floor_h = 3.8
    z_levels = [9.0]
    cur_z = 9.0 + floor_h
    while cur_z < 135.5:
        z_levels.append(cur_z)
        cur_z += floor_h
    z_levels.append(136.0)

    rings = []
    for z in z_levels:
        r = radius_at_z(z)
        ring_verts = []
        for s in range(radial_segs + 1):
            ang = (s / radial_segs) * math.pi * 2.0
            vx = math.cos(ang) * r
            vy = math.sin(ang) * r
            ring_verts.append(bm_glass.verts.new((vx, vy, z)))
        rings.append((z, r, ring_verts))

    # 使用中段周长基准确保整栋塔竖向窗格严格对齐成 56 列
    u_cols = 56.0
    for rz_idx in range(len(rings) - 1):
        z0, _, v0 = rings[rz_idx]
        z1, _, v1 = rings[rz_idx + 1]
        for s in range(radial_segs):
            f = bm_glass.faces.new([v0[s], v0[s + 1], v1[s + 1], v1[s]])
            u0 = (s / radial_segs) * u_cols
            u1 = ((s + 1) / radial_segs) * u_cols
            f.loops[0][uv_layer].uv = (u0, z0 / floor_h)
            f.loops[1][uv_layer].uv = (u1, z0 / floor_h)
            f.loops[2][uv_layer].uv = (u1, z1 / floor_h)
            f.loops[3][uv_layer].uv = (u0, z1 / floor_h)

    # 封顶盖板 (136m)
    top_center = bm_glass.verts.new((0.0, 0.0, 136.0))
    _, _, top_ring = rings[-1]
    for s in range(radial_segs):
        f = bm_glass.faces.new([top_ring[s], top_ring[s + 1], top_center])
        for lp in f.loops:
            lp[uv_layer].uv = (0.5, 0.5)

    bmesh.ops.remove_doubles(bm_glass, verts=bm_glass.verts, dist=0.001)
    create_obj_from_bmesh("GlassFacade_BambooBody", bm_glass, glass_mat, smooth=True)

    # --- B. 56 根连续 3D 立体银白铝合金竖向密肋柱 (9m 直冲 156m 塔尖) + 镂空皇冠斜交肋 ---
    bm_ribs = bmesh.new()
    rib_z_steps = [9.0 + i * (147.0 / 34.0) for i in range(35)]
    for s in range(radial_segs):
        ang = (s / radial_segs) * math.pi * 2.0
        ca, sa = math.cos(ang), math.sin(ang)
        tx, ty = -sa, ca  # 切向
        # 竖肋截面半宽 0.085m，向外突出 0.24m
        prof_rings = []
        for z in rib_z_steps:
            r_in = radius_at_z(z) - 0.03
            r_out = radius_at_z(z) + (0.24 if z < 136.0 else 0.20)
            hw = 0.085 if z < 136.0 else 0.065
            p0 = bm_ribs.verts.new((ca * r_in - tx * hw, sa * r_in - ty * hw, z))
            p1 = bm_ribs.verts.new((ca * r_out - tx * hw * 0.7, sa * r_out - ty * hw * 0.7, z))
            p2 = bm_ribs.verts.new((ca * r_out + tx * hw * 0.7, sa * r_out + ty * hw * 0.7, z))
            p3 = bm_ribs.verts.new((ca * r_in + tx * hw, sa * r_in + ty * hw, z))
            prof_rings.append((p0, p1, p2, p3))
        for i in range(len(prof_rings) - 1):
            a0, a1, a2, a3 = prof_rings[i]
            b0, b1, b2, b3 = prof_rings[i + 1]
            bm_ribs.faces.new([a0, a1, b1, b0])
            bm_ribs.faces.new([a1, a2, b2, b1])
            bm_ribs.faces.new([a2, a3, b3, b2])

    # 塔冠斜交钢构环带 (136m ~ 156m 每 3.3m 一道镂空钢环)
    for cz in [136.2, 139.8, 143.2, 146.5, 149.8, 153.0, 155.6]:
        rc = radius_at_z(cz) + 0.14
        mat_ring = Matrix.Translation((0, 0, cz))
        bmesh.ops.create_cone(
            bm_ribs,
            cap_ends=False,
            cap_tris=False,
            segments=radial_segs,
            radius1=rc,
            radius2=rc * 0.985,
            depth=0.26,
            matrix=mat_ring,
        )
    # 顶部 6m 避雷针天线桅杆
    bmesh.ops.create_cone(
        bm_ribs,
        cap_ends=True,
        cap_tris=True,
        segments=12,
        radius1=0.32,
        radius2=0.08,
        depth=6.5,
        matrix=Matrix.Translation((0, 0, 158.8)),
    )
    create_obj_from_bmesh("Bamboo_AlumMullionRibs", bm_ribs, alum_rib_mat, smooth=False)

    # --- C. 35 道立体深灰层间铝扣板环梁 + 3 道避难层深色百叶环 ---
    bm_spandrel = bmesh.new()
    for idx, z in enumerate(z_levels[:-1]):
        is_refuge = idx in (10, 21, 30)
        band_h = 0.88 if is_refuge else 0.26
        r_band = radius_at_z(z) + (0.06 if is_refuge else 0.08)
        bmesh.ops.create_cone(
            bm_spandrel,
            cap_ends=True,
            cap_tris=False,
            segments=radial_segs,
            radius1=r_band,
            radius2=r_band,
            depth=band_h,
            matrix=Matrix.Translation((0, 0, z)),
        )
    create_obj_from_bmesh("Bamboo_SpandrelBands", bm_spandrel, spandrel_mat, smooth=True)

    # --- D. 底层 9m 双层挑高 V 型斜撑巨柱廊道 + 内退通透玻璃大堂 + 挑檐迎宾雨棚 ---
    bm_cols = bmesh.new()
    v_pairs = 14
    for i in range(v_pairs):
        ang_c = (i / v_pairs) * math.pi * 2.0
        ang_l = ang_c - 0.14
        ang_r = ang_c + 0.14
        r_bot = 14.3
        r_top = radius_at_z(9.0) + 0.12
        p_bot = Vector((math.cos(ang_c) * r_bot, math.sin(ang_c) * r_bot, 0.0))
        for ang_top in (ang_l, ang_r):
            p_top = Vector((math.cos(ang_top) * r_top, math.sin(ang_top) * r_top, 9.1))
            mid = (p_bot + p_top) * 0.5
            vec = p_top - p_bot
            length = vec.length
            quat = vec.normalized().to_track_quat("Z", "Y")
            mat_c = Matrix.Translation(mid) @ quat.to_matrix().to_4x4() @ Matrix.Diagonal((0.58, 0.58, length, 1.0))
            bmesh.ops.create_cube(bm_cols, size=1.0, matrix=mat_c)

    # 底部三级花岗岩台阶基座 + 朝向大道 (-Y 方向) 的挑檐金属玻璃雨棚
    bmesh.ops.create_cone(
        bm_cols,
        cap_ends=True,
        cap_tris=False,
        segments=56,
        radius1=16.8,
        radius2=16.2,
        depth=0.45,
        matrix=Matrix.Translation((0, 0, 0.22)),
    )
    add_simple_box(bm_cols, (0.0, -16.8, 5.2), (11.5, 6.2, 0.36))
    create_obj_from_bmesh("Bamboo_LobbyColumnsAndCanopy", bm_cols, granite_col_mat, smooth=False)

    # 内退透明大堂玻璃幕墙 (R = 11.8m, 高 9.0m)
    bm_lglass = bmesh.new()
    bmesh.ops.create_cone(
        bm_lglass,
        cap_ends=False,
        cap_tris=False,
        segments=40,
        radius1=11.8,
        radius2=11.8,
        depth=9.0,
        matrix=Matrix.Translation((0, 0, 4.5)),
    )
    create_obj_from_bmesh("GlassFacade_BambooLobby", bm_lglass, lobby_glass_mat, smooth=True)

    # 大堂内部暖光核心筒与吊顶灯环 + 塔冠内部发光晶核
    bm_warm = bmesh.new()
    bmesh.ops.create_cone(
        bm_warm,
        cap_ends=True,
        cap_tris=False,
        segments=28,
        radius1=7.6,
        radius2=7.6,
        depth=8.8,
        matrix=Matrix.Translation((0, 0, 4.4)),
    )
    bmesh.ops.create_cone(
        bm_warm,
        cap_ends=True,
        cap_tris=False,
        segments=36,
        radius1=11.4,
        radius2=11.4,
        depth=0.25,
        matrix=Matrix.Translation((0, 0, 8.6)),
    )
    create_obj_from_bmesh("Bamboo_WarmLobbyInterior", bm_warm, warm_core_mat, smooth=True)

    bm_beacon = bmesh.new()
    bmesh.ops.create_cone(
        bm_beacon,
        cap_ends=True,
        cap_tris=True,
        segments=20,
        radius1=3.2,
        radius2=0.25,
        depth=17.0,
        matrix=Matrix.Translation((0, 0, 145.0)),
    )
    create_obj_from_bmesh("Bamboo_CrownLightCore", bm_beacon, beacon_mat, smooth=True)

    export_glb("cbd-bamboo-tower.glb")


# ==============================================================================
# 2. 98m 错层咬合甲级写字楼（对标参考视频右侧多层玻璃幕墙建筑群：L型三体块 + 明框立挺 + 柱廊透明大堂）
# ==============================================================================
def build_cbd_stepped_hq():
    clear_scene()

    glass_mat = make_pbr_mat(
        "GlassFacade_SteppedHQ",
        color=(0.30, 0.51, 0.69),
        roughness=0.09,
        metallic=0.86,
        clearcoat=0.88,
    )
    lobby_glass_mat = make_pbr_mat(
        "GlassFacade_HQLobby",
        color=(0.56, 0.74, 0.86),
        roughness=0.06,
        metallic=0.3,
        alpha=0.55,
    )
    mullion_mat = make_pbr_mat("HQ_AlumMullion", color=(0.78, 0.83, 0.88), roughness=0.24, metallic=0.86)
    spandrel_mat = make_pbr_mat("HQ_DarkSpandrel", color=(0.13, 0.18, 0.24), roughness=0.38, metallic=0.7)
    stone_mat = make_pbr_mat("HQ_DarkGranite", color=(0.20, 0.23, 0.28), roughness=0.42, metallic=0.35)
    warm_lobby_mat = make_pbr_mat(
        "HQ_WarmInterior",
        color=(1.0, 0.88, 0.66),
        roughness=0.35,
        emission=(1.0, 0.83, 0.54),
        emission_strength=2.0,
    )
    crown_led_mat = make_pbr_mat(
        "HQ_CrownGlow",
        color=(0.82, 0.94, 1.0),
        roughness=0.2,
        emission=(0.56, 0.84, 1.0),
        emission_strength=2.4,
    )

    floor_h = 3.8
    bay_w = 2.4

    # 三个错层咬合玻璃幕墙体块（底部从 7.2m 二层开始，一层 0~7.2m 留给挑高立柱骑楼与透明大堂）
    blocks = [
        # (cx, cy, z_min, z_max, wx, wy)
        (-4.0, 2.0, 7.2, 94.6, 24.0, 22.0),   # 主高塔 (94.6m)
        (10.0, -2.5, 7.2, 68.0, 19.2, 19.2),  # 右前副塔 (68.0m 错层悬挑感)
        (-1.0, -5.5, 7.2, 22.4, 38.4, 14.4),  # 2~5层沿街悬挑玻璃裙房体块
    ]

    bm_glass = bmesh.new()
    uv_layer = bm_glass.loops.layers.uv.new("UVMap")
    for cx, cy, z0, z1, wx, wy in blocks:
        append_metric_uv_box(
            bm_glass,
            uv_layer,
            (cx, cy, (z0 + z1) * 0.5),
            (wx, wy, z1 - z0),
            bay_w=bay_w,
            floor_h=floor_h,
        )
    create_obj_from_bmesh("GlassFacade_HQVolumes", bm_glass, glass_mat, smooth=False)

    # --- 立体铝合金竖向明框立挺 + 屋顶镂空钢构门式塔冠 (94.6m ~ 102.2m) ---
    bm_mul = bmesh.new()
    for cx, cy, z0, z1, wx, wy in blocks:
        hz = (z1 - z0) * 0.5
        cz = (z0 + z1) * 0.5
        # 前后立面竖向铝肋
        nx = max(2, int(round(wx / bay_w)))
        for i in range(nx + 1):
            px = cx - wx * 0.5 + i * (wx / nx)
            for sy in (-1, 1):
                add_simple_box(bm_mul, (px, cy + sy * (wy * 0.5 + 0.08), cz), (0.13, 0.20, z1 - z0))
        # 左右立面竖向铝肋
        ny = max(2, int(round(wy / bay_w)))
        for j in range(ny + 1):
            py = cy - wy * 0.5 + j * (wy / ny)
            for sx in (-1, 1):
                add_simple_box(bm_mul, (cx + sx * (wx * 0.5 + 0.08), py, cz), (0.20, 0.13, z1 - z0))

    # 主塔屋顶镂空门式铝合金框架塔冠 (94.6m ~ 102.0m)
    tcx, tcy, twx, twy = -4.0, 2.0, 24.2, 22.2
    crown_h = 7.4
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_simple_box(
                bm_mul,
                (tcx + sx * twx * 0.48, tcy + sy * twy * 0.48, 94.6 + crown_h * 0.5),
                (0.75, 0.75, crown_h),
            )
    # 塔冠顶部横梁框与竖格栅
    for sy in (-1, 1):
        add_simple_box(bm_mul, (tcx, tcy + sy * twy * 0.48, 94.6 + crown_h), (twx, 0.65, 0.65))
        for k in range(-4, 5):
            add_simple_box(
                bm_mul,
                (tcx + k * 2.4, tcy + sy * twy * 0.48, 94.6 + crown_h * 0.5),
                (0.16, 0.28, crown_h),
            )
    for sx in (-1, 1):
        add_simple_box(bm_mul, (tcx + sx * twx * 0.48, tcy, 94.6 + crown_h), (0.65, twy, 0.65))

    create_obj_from_bmesh("HQ_MullionsAndCrownFrame", bm_mul, mullion_mat, smooth=False)

    # --- 每层 3.8m 立体深灰层间铝梁 + 避难层百叶腰线 + 屋顶核心机房 ---
    bm_sp = bmesh.new()
    for cx, cy, z0, z1, wx, wy in blocks:
        z = z0
        f_idx = 0
        while z <= z1 + 0.05:
            is_refuge = f_idx in (8, 17)
            bh = 0.78 if is_refuge else 0.24
            pad = 0.22 if is_refuge else 0.14
            add_simple_box(bm_sp, (cx, cy, z), (wx + pad, wy + pad, bh))
            z += floor_h
            f_idx += 1
    # 屋顶设备机房层与副塔露台女儿墙
    add_simple_box(bm_sp, (tcx, tcy, 94.6 + 2.4), (13.5, 11.5, 4.8))
    add_simple_box(bm_sp, (10.0, -2.5, 68.0 + 0.6), (19.5, 19.5, 1.2))
    create_obj_from_bmesh("HQ_SpandrelsAndPenthouse", bm_sp, spandrel_mat, smooth=False)

    # --- 一层 7.2m 双挑高深灰花岗岩方柱廊道 + 内退通透玻璃大堂 + 挑檐迎宾雨棚 ---
    bm_stone = bmesh.new()
    # 地面石材基座
    add_simple_box(bm_stone, (1.5, -1.0, 0.2), (42.0, 29.0, 0.4))
    # 沿街 (-Y 正立面) 7 根 7.2m 挑高方柱，形成真实骑楼柱廊灰空间
    for i in range(7):
        px = -19.2 + i * 6.4
        add_simple_box(bm_stone, (px, -12.3, 3.6), (0.92, 0.92, 7.2))
    # 两侧转角与后排承重方柱
    for px in (-19.2, 19.2):
        for py in (-5.0, 3.0, 11.5):
            add_simple_box(bm_stone, (px, py, 3.6), (0.92, 0.92, 7.2))
    # 一层门厅上方厚重石材压顶梁 + 挑出大道的现代金属雨棚
    add_simple_box(bm_stone, (-1.0, -12.3, 7.0), (39.4, 1.25, 0.55))
    add_simple_box(bm_stone, (-2.0, -14.8, 4.8), (16.5, 4.2, 0.28))
    create_obj_from_bmesh("HQ_GraniteColonnade", bm_stone, stone_mat, smooth=False)

    # 内退透明大堂落地玻璃 (y = -9.4m，向内退进 2.9m 形成立体骑楼门廊!)
    bm_lg = bmesh.new()
    add_simple_box(bm_lg, (0.0, -0.2, 3.6), (34.5, 18.4, 7.0))
    create_obj_from_bmesh("GlassFacade_HQLobbyBox", bm_lg, lobby_glass_mat, smooth=False)

    # 大堂内部暖光电梯厅背景墙、前台与发光天花灯带
    bm_warm = bmesh.new()
    add_simple_box(bm_warm, (0.0, 2.2, 3.5), (22.0, 9.5, 6.8))
    add_simple_box(bm_warm, (0.0, -4.5, 6.75), (30.0, 8.0, 0.22))
    create_obj_from_bmesh("HQ_WarmLobbyCore", bm_warm, warm_lobby_mat, smooth=False)

    # 塔冠顶部冷白/冰蓝轮廓发光灯条
    bm_led = bmesh.new()
    add_simple_box(bm_led, (tcx, tcy - twy * 0.49, 94.6 + crown_h), (twx - 0.8, 0.22, 0.28))
    add_simple_box(bm_led, (10.0, -2.5 - 9.75, 68.8), (18.8, 0.22, 0.26))
    create_obj_from_bmesh("HQ_CrownLedStrips", bm_led, crown_led_mat, smooth=False)

    export_glb("cbd-stepped-hq.glb")


# ==============================================================================
# 3. 84m 现代立柱商业裙楼 + 双子退台竖向翼片综合写字楼
# ==============================================================================
def build_cbd_twin_podium_tower():
    clear_scene()

    glass_mat = make_pbr_mat(
        "GlassFacade_TwinTower",
        color=(0.28, 0.48, 0.66),
        roughness=0.09,
        metallic=0.85,
        clearcoat=0.88,
    )
    shop_glass_mat = make_pbr_mat(
        "GlassFacade_RetailBay",
        color=(0.62, 0.78, 0.88),
        roughness=0.07,
        metallic=0.25,
        alpha=0.55,
    )
    stone_mat = make_pbr_mat("Podium_ChampagneStone", color=(0.56, 0.54, 0.50), roughness=0.48, metallic=0.22)
    fin_mat = make_pbr_mat("Tower_AlumFin", color=(0.80, 0.84, 0.88), roughness=0.24, metallic=0.86)
    dark_mat = make_pbr_mat("Tower_DarkFrame", color=(0.15, 0.19, 0.25), roughness=0.38, metallic=0.68)
    warm_shop_mat = make_pbr_mat(
        "Retail_WarmInterior",
        color=(1.0, 0.86, 0.62),
        roughness=0.35,
        emission=(1.0, 0.80, 0.48),
        emission_strength=2.1,
    )
    media_led_mat = make_pbr_mat(
        "Podium_MediaScreen",
        color=(0.20, 0.72, 0.96),
        roughness=0.2,
        emission=(0.18, 0.68, 0.95),
        emission_strength=1.9,
    )

    floor_h = 3.8
    bay_w = 2.4

    # --- A. 三层现代商业裙楼 (0 ~ 12.6m)：石材立柱分隔出 5 间独立通透玻璃商铺，绝非整块白板！ ---
    bm_stone = bmesh.new()
    add_simple_box(bm_stone, (0, 0, 0.2), (44.0, 28.0, 0.4))
    # 裙楼二三层顶部挑檐与水平层间石材腰梁
    for z_beam in (5.6, 9.2, 12.6):
        add_simple_box(bm_stone, (0, 0, z_beam), (42.8, 26.8, 0.65))
    # 沿街 6 根石材壁柱分隔 5 个独立店铺开间
    for i in range(6):
        px = -20.5 + i * 8.2
        add_simple_box(bm_stone, (px, -13.1, 6.3), (1.15, 1.1, 12.6))
        add_simple_box(bm_stone, (px, 13.1, 6.3), (1.15, 1.1, 12.6))
    # 两侧山墙框架柱
    for py in (-8.5, 0.0, 8.5):
        add_simple_box(bm_stone, (-21.0, py, 6.3), (1.1, 1.15, 12.6))
        add_simple_box(bm_stone, (21.0, py, 6.3), (1.1, 1.15, 12.6))
    create_obj_from_bmesh("Twin_PodiumStoneFrame", bm_stone, stone_mat, smooth=False)

    # 裙楼内退透明店铺橱窗与内部暖光货架吊顶（按开间有明有暗、有深色门框分隔）
    bm_shop_glass = bmesh.new()
    add_simple_box(bm_shop_glass, (0, 0, 6.2), (40.8, 24.8, 12.0))
    create_obj_from_bmesh("GlassFacade_PodiumShops", bm_shop_glass, shop_glass_mat, smooth=False)

    bm_warm = bmesh.new()
    for i in range(5):
        bx = -16.4 + i * 8.2
        # 每个独立商铺内部深浅错落的暖光展厅体块
        add_simple_box(bm_warm, (bx, 0.0, 2.7), (6.4, 21.6, 4.6))
        if i % 2 == 0:
            add_simple_box(bm_warm, (bx, 0.0, 7.3), (6.2, 21.2, 2.8))
    create_obj_from_bmesh("Twin_RetailInteriors", bm_warm, warm_shop_mat, smooth=False)

    # 裙楼转角立体包边折面商业媒体屏
    bm_media = bmesh.new()
    add_simple_box(bm_media, (-14.5, -13.55, 9.2), (11.0, 0.25, 5.2))
    create_obj_from_bmesh("Twin_CornerMediaScreen", bm_media, media_led_mat, smooth=False)

    # --- B. 裙楼上方的不对称双子玻璃幕墙写字楼 (12.6m ~ 84.8m & 12.6m ~ 62.0m) ---
    tower_vols = [
        (-9.5, 1.0, 12.6, 84.8, 19.2, 19.2),
        (11.5, -1.0, 12.6, 62.0, 16.8, 16.8),
    ]
    bm_tglass = bmesh.new()
    uv_layer = bm_tglass.loops.layers.uv.new("UVMap")
    for cx, cy, z0, z1, wx, wy in tower_vols:
        append_metric_uv_box(
            bm_tglass,
            uv_layer,
            (cx, cy, (z0 + z1) * 0.5),
            (wx, wy, z1 - z0),
            bay_w=bay_w,
            floor_h=floor_h,
        )
    create_obj_from_bmesh("GlassFacade_TwinTowers", bm_tglass, glass_mat, smooth=False)

    # 竖向铝合金遮阳翼片与层间深色横梁 + 屋顶悬挑平顶冠
    bm_fins = bmesh.new()
    bm_dark = bmesh.new()
    for cx, cy, z0, z1, wx, wy in tower_vols:
        cz = (z0 + z1) * 0.5
        hz = z1 - z0
        nx = int(round(wx / bay_w))
        for i in range(nx + 1):
            px = cx - wx * 0.5 + i * (wx / nx)
            for sy in (-1, 1):
                add_simple_box(bm_fins, (px, cy + sy * (wy * 0.5 + 0.12), cz), (0.12, 0.28, hz + 3.2))
        z = z0
        while z <= z1 + 0.1:
            add_simple_box(bm_dark, (cx, cy, z), (wx + 0.16, wy + 0.16, 0.24))
            z += floor_h
        # 屋顶冠顶挑檐框
        add_simple_box(bm_fins, (cx, cy, z1 + 3.2), (wx + 0.9, wy + 0.9, 0.55))
        add_simple_box(bm_dark, (cx, cy, z1 + 1.6), (wx * 0.62, wy * 0.62, 3.2))

    create_obj_from_bmesh("Twin_VerticalFins", bm_fins, fin_mat, smooth=False)
    create_obj_from_bmesh("Twin_DarkSpandrels", bm_dark, dark_mat, smooth=False)

    export_glb("cbd-twin-podium-tower.glb")


# ==============================================================================
# 4. 闽C·QZ888 车牌贴图生成（用 Blender Image API 纯原生像素绘制，零外部依赖）
# ==============================================================================
def create_license_plate_image() -> bpy.types.Image:
    os.makedirs(TMP_TEX_DIR, exist_ok=True)
    png_path = os.path.join(TMP_TEX_DIR, "min_c_plate.png")
    w, h = 256, 80
    img = bpy.data.images.new("MinCPlateTex", width=w, height=h, alpha=True)
    pixels = [0.0] * (w * h * 4)

    def set_px(px, py, r, g, b, a=1.0):
        if 0 <= px < w and 0 <= py < h:
            idx = (py * w + px) * 4
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = a

    # 蓝牌底色 + 白边框
    for py in range(h):
        for px in range(w):
            is_border = px < 5 or px >= w - 5 or py < 5 or py >= h - 5
            if is_border:
                set_px(px, py, 0.96, 0.98, 1.0)
            else:
                set_px(px, py, 0.08, 0.29, 0.82)

    def fill_rect(x0, y0, x1, y1):
        for yy in range(y0, y1):
            for xx in range(x0, x1):
                set_px(xx, yy, 0.97, 0.99, 1.0)

    # 精细像素字模绘制 "闽C·QZ888" (注意图像 y 向上)
    # 1) "闽" 门字框 + 虫简笔 (x: 18..46, y: 18..62)
    fill_rect(18, 18, 23, 62)
    fill_rect(41, 18, 46, 62)
    fill_rect(18, 57, 46, 62)
    fill_rect(26, 36, 38, 48)
    fill_rect(30, 23, 34, 52)
    fill_rect(25, 22, 39, 26)
    # 2) "C" (x: 54..76)
    fill_rect(54, 22, 60, 58)
    fill_rect(58, 54, 75, 60)
    fill_rect(58, 20, 75, 26)
    # 3) "·" 圆点 (x: 84..91)
    fill_rect(84, 37, 91, 44)
    # 4) "Q" (x: 100..124)
    fill_rect(100, 22, 106, 58)
    fill_rect(118, 22, 124, 58)
    fill_rect(100, 54, 124, 60)
    fill_rect(100, 20, 124, 26)
    fill_rect(113, 16, 126, 23)
    # 5) "Z" (x: 132..154)
    fill_rect(132, 54, 154, 60)
    fill_rect(132, 20, 154, 26)
    for step in range(22):
        fill_rect(133 + step, 24 + int(step * 1.4), 139 + step, 30 + int(step * 1.4))
    # 6) "888" (三个饱满 8 字: x=162, 190, 218)
    for bx in (162, 190, 218):
        fill_rect(bx, 20, bx + 5, 60)
        fill_rect(bx + 16, 20, bx + 21, 60)
        fill_rect(bx, 55, bx + 21, 60)
        fill_rect(bx, 38, bx + 21, 43)
        fill_rect(bx, 20, bx + 21, 25)

    img.pixels = pixels
    img.filepath_raw = png_path
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


# ==============================================================================
# 5. 曲面细分流线宽体超跑 supercar.glb（1:1 对标参考视频 ChituGT 橙色轿跑）
#    坐标约定：Blender -Y -> Three.js +Z (车头)，Blender +Y -> Three.js -Z (车尾)
# ==============================================================================
def add_detailed_sport_wheel(name_prefix: str, cx: float, cy: float, radius: float, width: float, tire_mat, rim_mat, caliper_mat):
    # 轮胎外圈（倒角宽胎）
    bm_tire = bmesh.new()
    bmesh.ops.create_cone(
        bm_tire,
        cap_ends=True,
        cap_tris=False,
        segments=28,
        radius1=radius,
        radius2=radius,
        depth=width,
        matrix=Matrix.Translation((cx, cy, radius)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    create_obj_from_bmesh(f"{name_prefix}_Tire", bm_tire, tire_mat, smooth=True)

    # 五辐立体铝合金轮毂 + 银色刹车盘
    bm_rim = bmesh.new()
    side_sign = 1.0 if cx > 0 else -1.0
    outer_x = cx + side_sign * (width * 0.46)
    bmesh.ops.create_cone(
        bm_rim,
        cap_ends=True,
        cap_tris=False,
        segments=24,
        radius1=radius * 0.68,
        radius2=radius * 0.68,
        depth=width * 0.82,
        matrix=Matrix.Translation((cx, cy, radius)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    for sp in range(5):
        ang = (sp / 5.0) * math.pi * 2.0
        dy = math.cos(ang) * radius * 0.34
        dz = math.sin(ang) * radius * 0.34
        add_simple_box(
            bm_rim,
            (outer_x, cy + dy, radius + dz),
            (0.045, 0.055, radius * 0.66),
            rot_x=ang - math.pi * 0.5,
        )
    create_obj_from_bmesh(f"{name_prefix}_Rim", bm_rim, rim_mat, smooth=True)

    # 红色高性能卡钳
    bm_cal = bmesh.new()
    add_simple_box(bm_cal, (cx + side_sign * (width * 0.32), cy - radius * 0.38, radius + 0.06), (0.09, 0.14, 0.18))
    create_obj_from_bmesh(f"{name_prefix}_Caliper", bm_cal, caliper_mat, smooth=False)


def build_sculpted_supercar():
    clear_scene()

    orange_paint = make_pbr_mat(
        "CarPaint_Body",
        color=(0.93, 0.31, 0.04),
        roughness=0.11,
        metallic=0.45,
        clearcoat=1.0,
    )
    carbon_mat = make_pbr_mat("Car_CarbonBlack", color=(0.06, 0.07, 0.09), roughness=0.32, metallic=0.45)
    cabin_glass = make_pbr_mat("CarGlass_Cabin", color=(0.03, 0.05, 0.09), roughness=0.05, metallic=0.88, clearcoat=1.0)
    tail_led = make_pbr_mat(
        "CarLight_Tail",
        color=(1.0, 0.08, 0.14),
        roughness=0.15,
        emission=(1.0, 0.06, 0.12),
        emission_strength=4.2,
    )
    head_led = make_pbr_mat(
        "CarLight_Head",
        color=(1.0, 0.98, 0.95),
        roughness=0.1,
        emission=(1.0, 0.96, 0.90),
        emission_strength=3.8,
    )
    chrome_mat = make_pbr_mat("Car_ChromeExhaust", color=(0.86, 0.89, 0.93), roughness=0.14, metallic=0.95)
    tire_mat = make_pbr_mat("Car_TireRubber", color=(0.05, 0.05, 0.06), roughness=0.82, metallic=0.05)

    # --- A. 13 道精细纵向截面放样流线宽体跑车车身 + Subdivision 曲面平滑 ---
    # 截面定义 (y, z_bottom, half_w_bottom, z_belt, half_w_belt, z_shoulder, half_w_shoulder, z_center_top)
    # y=-2.28 为尖鼻前唇(Three.js +Z)，y=+2.26 为宽体车尾(Three.js -Z)
    sections = [
        (-2.28, 0.17, 0.62, 0.30, 0.76, 0.36, 0.68, 0.34),  # 尖鼻前铲
        (-2.05, 0.16, 0.84, 0.42, 0.94, 0.50, 0.86, 0.46),  # 前保险杠大灯段
        (-1.62, 0.18, 0.97, 0.52, 1.02, 0.63, 0.94, 0.58),  # 前轮拱前缘
        (-1.35, 0.42, 0.98, 0.58, 1.04, 0.69, 0.95, 0.64),  # 前轮拱最高掏空处! (z_bottom 抬起形成轮眉弧线)
        (-1.02, 0.17, 0.96, 0.58, 1.01, 0.72, 0.91, 0.70),  # 前轮拱后缘 / 挡风玻璃根部
        (-0.52, 0.16, 0.91, 0.56, 0.94, 0.73, 0.86, 0.74),  # 车门前段 (收腰!)
        (0.05,  0.16, 0.90, 0.57, 0.92, 0.75, 0.85, 0.76),  # 车门中段深进气侧腰
        (0.62,  0.17, 0.96, 0.62, 1.01, 0.79, 0.92, 0.78),  # 后翼子板宽体肩线外扩!
        (1.12,  0.18, 1.00, 0.66, 1.05, 0.82, 0.95, 0.79),  # 后轮拱前缘
        (1.38,  0.44, 1.01, 0.68, 1.06, 0.83, 0.95, 0.78),  # 后轮拱最高掏空处!
        (1.68,  0.19, 0.99, 0.67, 1.04, 0.82, 0.93, 0.77),  # 后轮拱后缘
        (2.08,  0.22, 0.95, 0.66, 0.99, 0.81, 0.90, 0.78),  # 车尾微翘小鸭尾扰流唇
        (2.24,  0.26, 0.88, 0.62, 0.93, 0.77, 0.85, 0.75),  # 车尾收口立面
    ]

    bm_body = bmesh.new()
    ring_loops = []
    for y, zb, wb, zm, wm, zs, ws, zt in sections:
        # 顺时针闭合 10 点对称横截面（左底 -> 左腰 -> 左肩 -> 左内肩 -> 顶中 -> 右内肩 -> 右肩 -> 右腰 -> 右底 -> 底中）
        pts = [
            (0.0, y, zb),
            (-wb * 0.88, y, zb + 0.02),
            (-wm, y, zm),
            (-ws, y, zs),
            (-ws * 0.55, y, zt),
            (0.0, y, zt),
            (ws * 0.55, y, zt),
            (ws, y, zs),
            (wm, y, zm),
            (wb * 0.88, y, zb + 0.02),
        ]
        ring_loops.append([bm_body.verts.new(p) for p in pts])

    n_pts = len(ring_loops[0])
    for i in range(len(ring_loops) - 1):
        r0 = ring_loops[i]
        r1 = ring_loops[i + 1]
        for j in range(n_pts):
            jn = (j + 1) % n_pts
            bm_body.faces.new([r0[j], r0[jn], r1[jn], r1[j]])

    # 前鼻与车尾封口
    bm_body.faces.new(list(reversed(ring_loops[0])))
    bm_body.faces.new(ring_loops[-1])
    bmesh.ops.recalc_face_normals(bm_body, faces=bm_body.faces)

    body_obj = create_obj_from_bmesh("Supercar_Body", bm_body, orange_paint, smooth=True)
    sub = body_obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub.levels = 2
    sub.render_levels = 2

    # --- B. 水滴形流线黑玻溜背座舱 + 车顶橙色流线顶盖 + 外后视镜 ---
    cabin_secs = [
        (-0.98, 0.69, 0.72, 0.72, 0.68),  # 前挡风玻璃底边
        (-0.42, 0.72, 0.78, 1.13, 0.58),  # A柱顶点
        (0.22,  0.74, 0.77, 1.15, 0.56),  # 座舱最高点
        (0.95,  0.76, 0.72, 1.02, 0.50),  # 溜背 C 柱中段
        (1.75,  0.76, 0.60, 0.80, 0.44),  # 快背尾窗收尾
    ]
    bm_cab = bmesh.new()
    cab_rings = []
    for y, zb, wb, zt, wt in cabin_secs:
        pts = [
            (0.0, y, zb),
            (-wb, y, zb + 0.02),
            (-wt, y, zt - 0.02),
            (0.0, y, zt),
            (wt, y, zt - 0.02),
            (wb, y, zb + 0.02),
        ]
        cab_rings.append([bm_cab.verts.new(p) for p in pts])
    for i in range(len(cab_rings) - 1):
        r0, r1 = cab_rings[i], cab_rings[i + 1]
        for j in range(6):
            jn = (j + 1) % 6
            bm_cab.faces.new([r0[j], r0[jn], r1[jn], r1[j]])
    bm_cab.faces.new(list(reversed(cab_rings[0])))
    bm_cab.faces.new(cab_rings[-1])
    bmesh.ops.recalc_face_normals(bm_cab, faces=bm_cab.faces)
    cab_obj = create_obj_from_bmesh("Supercar_GlassCabin", bm_cab, cabin_glass, smooth=True)
    sub_c = cab_obj.modifiers.new(name="Subsurf", type="SUBSURF")
    sub_c.levels = 2
    sub_c.render_levels = 2

    # 橙色悬浮车顶饰板与流线双外后视镜
    bm_trim = bmesh.new()
    add_simple_box(bm_trim, (0.0, -0.06, 1.155), (1.02, 0.88, 0.035))
    for sx in (-1, 1):
        add_simple_box(bm_trim, (sx * 0.96, -0.58, 0.83), (0.20, 0.14, 0.085), rot_z=sx * 0.18)
        add_simple_box(bm_trim, (sx * 0.84, -0.56, 0.77), (0.12, 0.05, 0.10), rot_y=sx * 0.4)
    create_obj_from_bmesh("Supercar_RoofAndMirrors", bm_trim, orange_paint, smooth=True)

    # --- C. 碳纤维前唇、侧裙刀锋、轮拱黑色内衬、后置百叶散热格栅与尾部多鳍片扩散器 ---
    bm_carb = bmesh.new()
    # 前铲风刀 & 两侧空气动力学侧裙
    add_simple_box(bm_carb, (0.0, -2.23, 0.15), (1.76, 0.24, 0.04))
    for sx in (-1, 1):
        add_simple_box(bm_carb, (sx * 0.93, -0.05, 0.15), (0.14, 2.05, 0.045))
        # 车门侧面黑色三角进气风道格栅
        add_simple_box(bm_carb, (sx * 0.92, 0.28, 0.54), (0.07, 0.72, 0.24), rot_y=sx * 0.18)
    # 四个轮拱内部黑色防穿帮轮罩桶
    for wx, wy in [(-0.82, -1.35), (0.82, -1.35), (-0.84, 1.38), (0.84, 1.38)]:
        bmesh.ops.create_cone(
            bm_carb,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=0.36,
            radius2=0.36,
            depth=0.36,
            matrix=Matrix.Translation((wx, wy, 0.35)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
    # 后背斜置黑色散热百叶窗 (复刻视频跑车背部质感)
    for k in range(5):
        add_simple_box(
            bm_carb,
            (0.0, 0.82 + k * 0.20, 1.02 - k * 0.052),
            (0.96 - k * 0.04, 0.13, 0.028),
            rot_x=-0.22,
        )
    # 车尾内凹黑色蜂窝格栅面板 & 下方 4 鳍片赛道扩散器
    add_simple_box(bm_carb, (0.0, 2.21, 0.58), (1.74, 0.10, 0.26))
    add_simple_box(bm_carb, (0.0, 2.18, 0.26), (1.78, 0.18, 0.16))
    for fx in (-0.68, -0.24, 0.24, 0.68):
        add_simple_box(bm_carb, (fx, 2.22, 0.24), (0.035, 0.22, 0.18))
    create_obj_from_bmesh("Supercar_AeroCarbon", bm_carb, carbon_mat, smooth=False)

    # --- D. 参考视频同款回旋镖锐利双折线 LED 尾灯 (<══  ══>) + 前矩阵大灯 ---
    bm_tail = bmesh.new()
    for sx in (-1, 1):
        # 上横刃 + 外侧斜折回旋镖翼刃（完全复刻视频 00:00 科尔维特/迈凯伦风格尾灯！）
        add_simple_box(bm_tail, (sx * 0.56, 2.255, 0.64), (0.52, 0.04, 0.045), rot_y=sx * -0.08)
        add_simple_box(bm_tail, (sx * 0.78, 2.245, 0.59), (0.18, 0.04, 0.085), rot_y=sx * 0.45)
        add_simple_box(bm_tail, (sx * 0.54, 2.255, 0.56), (0.44, 0.04, 0.032), rot_y=sx * -0.05)
    create_obj_from_bmesh("Supercar_BoomerangTaillights", bm_tail, tail_led, smooth=False)

    bm_head = bmesh.new()
    for sx in (-1, 1):
        add_simple_box(bm_head, (sx * 0.68, -2.14, 0.44), (0.38, 0.14, 0.055), rot_z=sx * -0.28, rot_y=sx * 0.15)
    create_obj_from_bmesh("Supercar_Headlights", bm_head, head_led, smooth=False)

    # --- E. 双边大口径镀铬圆筒排气管 ---
    bm_exh = bmesh.new()
    for ex in (-0.58, -0.44, 0.44, 0.58):
        bmesh.ops.create_cone(
            bm_exh,
            cap_ends=False,
            cap_tris=False,
            segments=18,
            radius1=0.055,
            radius2=0.052,
            depth=0.22,
            matrix=Matrix.Translation((ex, 2.24, 0.27)) @ Matrix.Rotation(math.pi * 0.5, 4, "X"),
        )
    create_obj_from_bmesh("Supercar_QuadExhaust", bm_exh, chrome_mat, smooth=True)

    # --- F. 车尾正中高清「闽C·QZ888」蓝牌 ---
    plate_img = create_license_plate_image()
    plate_mat = bpy.data.materials.new("Car_LicensePlate")
    plate_mat.use_nodes = True
    nodes = plate_mat.node_tree.nodes
    links = plate_mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = plate_img
    bsdf.inputs["Roughness"].default_value = 0.3
    links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])

    bm_plate = bmesh.new()
    uv_p = bm_plate.loops.layers.uv.new("UVMap")
    pw, ph = 0.24, 0.078
    py_pos = 2.268  # 朝向 +Y (即 Three.js 中的 -Z 后方追尾相机)
    pz_pos = 0.41
    # 站在 +Y 往 -Y 看时，左侧是 +X，右侧是 -X！所以 u=0 放 +pw，u=1 放 -pw，文字正向不镜像！
    vp0 = bm_plate.verts.new((pw, py_pos, pz_pos - ph))
    vp1 = bm_plate.verts.new((-pw, py_pos, pz_pos - ph))
    vp2 = bm_plate.verts.new((-pw, py_pos, pz_pos + ph))
    vp3 = bm_plate.verts.new((pw, py_pos, pz_pos + ph))
    fp = bm_plate.faces.new([vp0, vp1, vp2, vp3])
    fp.loops[0][uv_p].uv = (0.0, 0.0)
    fp.loops[1][uv_p].uv = (1.0, 0.0)
    fp.loops[2][uv_p].uv = (1.0, 1.0)
    fp.loops[3][uv_p].uv = (0.0, 1.0)
    create_obj_from_bmesh("Supercar_PlateMinC", bm_plate, plate_mat, smooth=False)

    # --- G. 四只五辐立体凹面铝合金轮毂 + 红色刹车卡钳 + 宽胎 ---
    caliper_mat = make_pbr_mat("Car_RedCaliper", color=(0.88, 0.08, 0.08), roughness=0.25, metallic=0.6)
    add_detailed_sport_wheel("Wheel_FL", -0.89, -1.35, 0.34, 0.26, tire_mat, chrome_mat, caliper_mat)
    add_detailed_sport_wheel("Wheel_FR", 0.89, -1.35, 0.34, 0.26, tire_mat, chrome_mat, caliper_mat)
    add_detailed_sport_wheel("Wheel_RL", -0.92, 1.38, 0.355, 0.30, tire_mat, chrome_mat, caliper_mat)
    add_detailed_sport_wheel("Wheel_RR", 0.92, 1.38, 0.355, 0.30, tire_mat, chrome_mat, caliper_mat)

    export_glb("supercar.glb")


# ==============================================================================
# 6. 曲面细分现代流线轿跑交通车 traffic-sedan.glb（彻底淘汰马路方块 AI 车）
# ==============================================================================
def build_traffic_sedan():
    clear_scene()

    paint_mat = make_pbr_mat("Car_Paint", color=(0.92, 0.94, 0.96), roughness=0.14, metallic=0.45, clearcoat=1.0)
    glass_mat = make_pbr_mat("Sedan_Glass", color=(0.04, 0.07, 0.12), roughness=0.06, metallic=0.85, clearcoat=1.0)
    trim_mat = make_pbr_mat("Sedan_DarkTrim", color=(0.08, 0.09, 0.12), roughness=0.5, metallic=0.3)
    rim_mat = make_pbr_mat("Sedan_AlloyRim", color=(0.78, 0.82, 0.86), roughness=0.2, metallic=0.9)
    head_mat = make_pbr_mat("Sedan_Headlight", color=(1.0, 0.98, 0.92), roughness=0.1, emission=(1.0, 0.96, 0.88), emission_strength=3.6)
    tail_mat = make_pbr_mat("Sedan_Taillight", color=(1.0, 0.08, 0.16), roughness=0.15, emission=(1.0, 0.06, 0.14), emission_strength=3.2)

    # 注意：交通车同样以 Three.js +Z (即 Blender -Y) 为车头方向
    secs = [
        (-2.22, 0.20, 0.72, 0.46, 0.84, 0.62, 0.78),
        (-1.82, 0.19, 0.86, 0.56, 0.92, 0.74, 0.84),
        (-1.32, 0.40, 0.89, 0.62, 0.94, 0.80, 0.86),
        (-0.88, 0.19, 0.88, 0.64, 0.93, 0.84, 0.85),
        (0.0,   0.19, 0.88, 0.65, 0.93, 0.86, 0.85),
        (0.95,  0.20, 0.89, 0.67, 0.94, 0.88, 0.86),
        (1.34,  0.41, 0.89, 0.68, 0.94, 0.88, 0.85),
        (1.88,  0.22, 0.86, 0.66, 0.90, 0.86, 0.82),
        (2.18,  0.26, 0.78, 0.62, 0.84, 0.82, 0.76),
    ]
    bm = bmesh.new()
    rings = []
    for y, zb, wb, zm, wm, zs, ws in secs:
        pts = [
            (0.0, y, zb),
            (-wb, y, zb + 0.02),
            (-wm, y, zm),
            (-ws, y, zs),
            (0.0, y, zs + 0.02),
            (ws, y, zs),
            (wm, y, zm),
            (wb, y, zb + 0.02),
        ]
        rings.append([bm.verts.new(p) for p in pts])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(8):
            jn = (j + 1) % 8
            bm.faces.new([r0[j], r0[jn], r1[jn], r1[j]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = create_obj_from_bmesh("Car_Paint_Hull", bm, paint_mat, smooth=True)
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 2

    # 溜背全景玻璃车顶座舱
    cab_secs = [
        (-0.95, 0.82, 0.74, 0.85, 0.70),
        (-0.32, 0.84, 0.76, 1.34, 0.62),
        (0.42,  0.86, 0.76, 1.35, 0.61),
        (1.48,  0.86, 0.68, 0.94, 0.56),
    ]
    bm_c = bmesh.new()
    cr = []
    for y, zb, wb, zt, wt in cab_secs:
        pts = [(0, y, zb), (-wb, y, zb), (-wt, y, zt), (0, y, zt + 0.02), (wt, y, zt), (wb, y, zb)]
        cr.append([bm_c.verts.new(p) for p in pts])
    for i in range(len(cr) - 1):
        r0, r1 = cr[i], cr[i + 1]
        for j in range(6):
            jn = (j + 1) % 6
            bm_c.faces.new([r0[j], r0[jn], r1[jn], r1[j]])
    bm_c.faces.new(list(reversed(cr[0])))
    bm_c.faces.new(cr[-1])
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    c_obj = create_obj_from_bmesh("Sedan_GlassCabin", bm_c, glass_mat, smooth=True)
    c_obj.modifiers.new("Subsurf", "SUBSURF").levels = 1

    # 前大灯 + 贯穿式红尾灯 + 轮毂轮胎
    bm_h = bmesh.new()
    for sx in (-1, 1):
        add_simple_box(bm_h, (sx * 0.62, -2.14, 0.56), (0.36, 0.12, 0.09), rot_z=sx * -0.18)
    create_obj_from_bmesh("Sedan_Headlights", bm_h, head_mat, smooth=False)

    bm_t = bmesh.new()
    add_simple_box(bm_t, (0.0, 2.16, 0.72), (1.52, 0.08, 0.07))
    for sx in (-1, 1):
        add_simple_box(bm_t, (sx * 0.64, 2.15, 0.72), (0.32, 0.09, 0.12))
    create_obj_from_bmesh("Sedan_Taillights", bm_t, tail_mat, smooth=False)

    bm_w = bmesh.new()
    bm_r = bmesh.new()
    for wx, wy in [(-0.84, -1.32), (0.84, -1.32), (-0.84, 1.34), (0.84, 1.34)]:
        bmesh.ops.create_cone(
            bm_w,
            cap_ends=True,
            cap_tris=False,
            segments=20,
            radius1=0.33,
            radius2=0.33,
            depth=0.23,
            matrix=Matrix.Translation((wx, wy, 0.33)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
        bmesh.ops.create_cone(
            bm_r,
            cap_ends=True,
            cap_tris=False,
            segments=16,
            radius1=0.21,
            radius2=0.21,
            depth=0.245,
            matrix=Matrix.Translation((wx, wy, 0.33)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
    create_obj_from_bmesh("Sedan_Tires", bm_w, trim_mat, smooth=True)
    create_obj_from_bmesh("Sedan_Rims", bm_r, rim_mat, smooth=True)

    export_glb("traffic-sedan.glb")


# ==============================================================================
# 7. 自然分叉树干树枝 + 多层交叉叶片纹理行道树 lush-street-tree.glb
# ==============================================================================
def create_foliage_cluster_image() -> bpy.types.Image:
    os.makedirs(TMP_TEX_DIR, exist_ok=True)
    png_path = os.path.join(TMP_TEX_DIR, "foliage_cluster.png")
    sz = 256
    img = bpy.data.images.new("FoliageClusterTex", width=sz, height=sz, alpha=True)
    pixels = [0.0] * (sz * sz * 4)

    rng = random.Random(42)
    # 在画布上叠加 190 片椭圆叶片，顶部偏阳光嫩绿、底部偏深翠绿，边缘自然镂空透明
    leaves = []
    for _ in range(190):
        ang_pos = rng.uniform(0, math.pi * 2)
        dist = (rng.random() ** 0.62) * 96.0
        lx = sz * 0.5 + math.cos(ang_pos) * dist
        ly = sz * 0.5 + math.sin(ang_pos) * dist
        rx = rng.uniform(8.5, 16.5)
        ry = rng.uniform(5.5, 11.0)
        rot = rng.uniform(0, math.pi)
        # 根据高度与随机因子生成丰富叶色层次
        sun = max(0.0, min(1.0, (ly / sz) * 0.75 + rng.uniform(-0.15, 0.25)))
        r = 0.13 + sun * 0.22
        g = 0.32 + sun * 0.34
        b = 0.12 + sun * 0.11
        leaves.append((lx, ly, rx, ry, math.cos(rot), math.sin(rot), r, g, b))

    for lx, ly, rx, ry, cr, sr, r, g, b in leaves:
        x0 = max(0, int(lx - 18))
        x1 = min(sz, int(lx + 18))
        y0 = max(0, int(ly - 18))
        y1 = min(sz, int(ly + 18))
        for py in range(y0, y1):
            dy = py - ly
            for px in range(x0, x1):
                dx = px - lx
                ux = (dx * cr + dy * sr) / rx
                uy = (-dx * sr + dy * cr) / ry
                d2 = ux * ux + uy * uy
                if d2 <= 1.0:
                    shade = 0.85 + 0.22 * (1.0 - d2)
                    idx = (py * sz + px) * 4
                    pixels[idx] = min(1.0, r * shade)
                    pixels[idx + 1] = min(1.0, g * shade)
                    pixels[idx + 2] = min(1.0, b * shade)
                    pixels[idx + 3] = 1.0

    img.pixels = pixels
    img.filepath_raw = png_path
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


def add_tapered_limb(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, r0: float, r1: float, segs=8):
    vec = p1 - p0
    length = vec.length
    mid = (p0 + p1) * 0.5
    quat = vec.normalized().to_track_quat("Z", "Y")
    mat = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=mat,
    )


def build_lush_street_tree():
    clear_scene()

    bark_mat = make_pbr_mat("Tree_Bark", color=(0.31, 0.22, 0.16), roughness=0.88, metallic=0.0)

    leaf_img = create_foliage_cluster_image()
    leaf_mat = bpy.data.materials.new("Tree_LeafFoliage")
    leaf_mat.use_nodes = True
    leaf_mat.use_backface_culling = False
    if hasattr(leaf_mat, "blend_method"):
        leaf_mat.blend_method = "CLIP"
    if hasattr(leaf_mat, "alpha_threshold"):
        leaf_mat.alpha_threshold = 0.42
    nodes = leaf_mat.node_tree.nodes
    links = leaf_mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.68
    tex_node = nodes.new("ShaderNodeTexImage")
    tex_node.image = leaf_img
    links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex_node.outputs["Alpha"], bsdf.inputs["Alpha"])

    # --- A. 自然微曲主干 + 5 根一级分叉大枝 + 10 根二级侧枝 ---
    bm_bark = bmesh.new()
    p_root = Vector((0.0, 0.0, 0.0))
    p_mid = Vector((0.06, -0.04, 1.35))
    p_fork = Vector((0.02, 0.03, 2.45))
    add_tapered_limb(bm_bark, p_root, p_mid, 0.27, 0.21, segs=10)
    add_tapered_limb(bm_bark, p_mid, p_fork, 0.21, 0.17, segs=10)

    branch_tips = []
    primary_dirs = [
        Vector((1.05, 0.35, 1.45)),
        Vector((-0.95, 0.55, 1.50)),
        Vector((0.25, -1.10, 1.40)),
        Vector((-0.55, -0.85, 1.55)),
        Vector((0.35, 0.75, 1.85)),
    ]
    for idx, d in enumerate(primary_dirs):
        p_b1 = p_fork + d
        add_tapered_limb(bm_bark, p_fork, p_b1, 0.13, 0.075, segs=7)
        branch_tips.append(p_b1)
        # 二级分枝
        for sub_i in (-1, 1):
            ang = idx * 1.2 + sub_i * 0.75
            p_b2 = p_b1 + Vector((math.cos(ang) * 0.85, math.sin(ang) * 0.85, 0.78))
            add_tapered_limb(bm_bark, p_b1, p_b2, 0.07, 0.035, segs=6)
            branch_tips.append(p_b2)

    create_obj_from_bmesh("Tree_TrunkAndBranches", bm_bark, bark_mat, smooth=True)

    # --- B. 饱满多层交叉叶片簇（避免单调圆球，任何角度看都有真实树叶剪影与明暗进深） ---
    bm_leaves = bmesh.new()
    uv_l = bm_leaves.loops.layers.uv.new("UVMap")
    rng = random.Random(108)

    cluster_centers = list(branch_tips) + [
        Vector((0.0, 0.0, 4.85)),
        Vector((0.65, -0.45, 4.35)),
        Vector((-0.65, 0.45, 4.45)),
        Vector((0.0, 0.85, 3.85)),
        Vector((0.0, -0.85, 3.80)),
    ]
    for center in cluster_centers:
        # 每个枝头放置 3 张不同空间倾角的微拱叶片簇卡
        for card_i in range(3):
            sz = rng.uniform(1.45, 2.05)
            rot = Euler_mat = (
                Matrix.Rotation(rng.uniform(0, math.pi * 2), 4, "Z")
                @ Matrix.Rotation(rng.uniform(0.32, 1.18), 4, "X")
                @ Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, "Y")
            )
            hs = sz * 0.5
            local_pts = [
                Vector((-hs, -hs, -0.08)),
                Vector((hs, -hs, -0.08)),
                Vector((hs, hs, 0.10)),
                Vector((-hs, hs, 0.10)),
            ]
            w_verts = [bm_leaves.verts.new(center + (rot @ p)) for p in local_pts]
            f = bm_leaves.faces.new(w_verts)
            f.loops[0][uv_l].uv = (0.0, 0.0)
            f.loops[1][uv_l].uv = (1.0, 0.0)
            f.loops[2][uv_l].uv = (1.0, 1.0)
            f.loops[3][uv_l].uv = (0.0, 1.0)

    create_obj_from_bmesh("Tree_LeafCanopyCards", bm_leaves, leaf_mat, smooth=True)
    export_glb("lush-street-tree.glb")


def main():
    build_cbd_bamboo_tower()
    build_cbd_stepped_hq()
    build_cbd_twin_podium_tower()
    build_sculpted_supercar()
    build_traffic_sedan()
    build_lush_street_tree()
    print("=== 6 款高精度城市与载具 GLB 全部构建完成 ===")


if __name__ == "__main__":
    main()
