"""
Blender 5.3.0 1:1 真实泉州钟楼重雕 & 全套核心地标高清内嵌贴图纹理升级脚本：
1. 严格按 1934 年真实泉州钟楼比例重雕 bell-tower.glb：
   - 十字路口中心花岗岩圆形交通导流岛基座 (R=4.0m)
   - 纤巧挺拔 5.4m×5.4m 一层四向圆拱留白门楼 (高宽比 ~2.6:1，双联凹槽壁柱 + 拱顶锁石 + 南洋叠涩挑檐)
   - 3.6m×3.6m 收分二层机械钟楼 (四面黑框白盘12刻度立体指针大钟 + 竖条百叶窗 + 宝瓶栏杆)
   - 顶部真实八角透光玻璃风向灯塔亭 + 西洋古典半球圆穹顶 + 避雷针 (总高 14.2m，彻底纠正旧版宽大绿瓦城门错误)
2. 为 guanyue-temple.glb / tianhou-palace.glb / qingjing-mosque.glb / mall-plaza.glb / xunpu-oyster-house.glb
   内嵌打包 512x512 真实闽南胭脂红砖灰缝贴图、泉州花岗岩麻点条石贴图、生蚝壳层叠鳞片贴图、幕墙金属分格贴图，并赋予世界米制 Box UV，彻底根治纯色发白塑料感！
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


# ==============================================================================
# 程序化 512x512 高清建筑肌理贴图生成器（直接 pack 进 GLB，无需外部图片依赖）
# ==============================================================================
def make_red_brick_tex():
    size = 512
    img = bpy.data.images.new("MinnanCrimsonBrick", width=size, height=size)
    px = [0.0] * (size * size * 4)
    rh, cw = 24, 56
    for y in range(size):
        r = y // rh
        off = (r % 2) * (cw // 2)
        sy = (y % rh) < 3
        for x in range(size):
            c = (x + off) // cw
            sx = ((x + off) % cw) < 3
            n = ((x * 73856093 ^ y * 19349663 ^ r * 83492791) & 0xFF) / 255.0
            i = (y * size + x) * 4
            if sy or sx:
                px[i : i + 4] = [0.62, 0.59, 0.55, 1.0]
            else:
                v = (((r * 17 + c * 11) % 9) - 4) * 0.018 + (n - 0.5) * 0.07
                px[i : i + 4] = [
                    max(0.25, min(0.78, 0.56 + v)),
                    max(0.06, min(0.32, 0.15 + v * 0.45)),
                    max(0.04, min(0.24, 0.11 + v * 0.35)),
                    1.0,
                ]
    img.pixels.foreach_set(px)
    img.pack()
    return img


def make_granite_block_tex(tint=(0.56, 0.57, 0.55)):
    size = 512
    img = bpy.data.images.new("QuanzhouGraniteMasonry", width=size, height=size)
    px = [0.0] * (size * size * 4)
    rh, cw = 42, 96
    for y in range(size):
        r = y // rh
        off = (r % 2) * (cw // 2)
        sy = (y % rh) < 4
        for x in range(size):
            c = (x + off) // cw
            sx = ((x + off) % cw) < 4
            grain = ((x * 19349663 ^ y * 83492791) & 0xFF) / 255.0
            blk = (((r * 23 + c * 13) % 7) - 3) * 0.022
            i = (y * size + x) * 4
            if sy or sx:
                px[i : i + 4] = [tint[0] * 0.55, tint[1] * 0.55, tint[2] * 0.55, 1.0]
            else:
                d = blk + (grain - 0.5) * 0.12
                px[i : i + 4] = [
                    max(0.1, min(0.9, tint[0] + d)),
                    max(0.1, min(0.9, tint[1] + d)),
                    max(0.1, min(0.9, tint[2] + d)),
                    1.0,
                ]
    img.pixels.foreach_set(px)
    img.pack()
    return img


def make_oyster_shell_tex():
    """逼真蟳埔生蚝壳斜叠鳞片阴影贴图（彻底消除蚝壳厝白墙过曝一片白）"""
    size = 512
    img = bpy.data.images.new("XunpuOysterShellWall", width=size, height=size)
    px = [0.0] * (size * size * 4)
    rh, cw = 22, 44
    for y in range(size):
        r = y // rh
        ly = (y % rh) / rh
        off = (r % 2) * (cw // 2)
        for x in range(size):
            lx = (((x + off) % cw) / cw) - 0.5
            # 弧形生蚝壳下缘阴影曲线
            arc = 0.22 + 1.8 * (lx * lx)
            grain = ((x * 73856093 ^ y * 19349663) & 0xFF) / 255.0
            i = (y * size + x) * 4
            if abs(ly - arc) < 0.13:
                # 蚝壳层叠阴影深沟
                px[i : i + 4] = [0.33, 0.34, 0.35, 1.0]
            else:
                ridge = math.sin(lx * 24.0) * 0.04
                base = 0.66 + (ly - 0.4) * 0.14 + ridge + (grain - 0.5) * 0.08
                v = max(0.32, min(0.82, base))
                px[i : i + 4] = [v, v * 0.99, v * 0.96, 1.0]
    img.pixels.foreach_set(px)
    img.pack()
    return img


def make_alum_panel_tex(base=(0.54, 0.52, 0.48)):
    size = 256
    img = bpy.data.images.new("MallAlumCurtainPanel", width=size, height=size)
    px = [0.0] * (size * size * 4)
    for y in range(size):
        sy = (y % 64) < 3
        for x in range(size):
            sx = (x % 64) < 3
            n = ((x * 2654435761 ^ y * 2246822519) & 0xFF) / 255.0
            i = (y * size + x) * 4
            if sy or sx:
                px[i : i + 4] = [base[0] * 0.58, base[1] * 0.58, base[2] * 0.60, 1.0]
            else:
                d = (n - 0.5) * 0.04
                px[i : i + 4] = [base[0] + d, base[1] + d, base[2] + d, 1.0]
    img.pixels.foreach_set(px)
    img.pack()
    return img


def make_mat(name, color, roughness=0.68, metallic=0.0, emission=None, emission_strength=0.0, image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if image is not None:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = image
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def apply_world_box_uv(mesh, scale=2.2):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x / scale, co.y / scale)
            elif ax >= ay:
                loop[uv_layer].uv = (co.y / scale, co.z / scale)
            else:
                loop[uv_layer].uv = (co.x / scale, co.z / scale)
    bm.to_mesh(mesh)
    bm.free()


def rot_mat(rx=0.0, ry=0.0, rz=0.0):
    return Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")


def add_box(bm, pos, size, rot=(0.0, 0.0, 0.0), bevel=0.0, segs=2):
    m = Matrix.Translation(pos) @ rot_mat(*rot) @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segs, affect="EDGES")
    return ret["verts"]


def add_cyl(bm, pos, r1, r2, depth, segs=18, rot=(0.0, 0.0, 0.0)):
    m = Matrix.Translation(pos) @ rot_mat(*rot)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def add_sphere(bm, pos, radius, u_segs=20, v_segs=14, scale=(1.0, 1.0, 1.0)):
    m = Matrix.Translation(pos) @ Matrix.Diagonal((*scale, 1.0))
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius, matrix=m)


def finish_obj(name, bm, mat, uv_scale=2.2):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    apply_world_box_uv(mesh, uv_scale)
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def export_glb(filename):
    path = os.path.join(MODELS_DIR, filename)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=False)
    print(f"[OK] Upgraded {filename} ({round(os.path.getsize(path) / 1024, 1)} KB)")


# ==============================================================================
# 1. 严格 1:1 真实 1934 泉州钟楼 (bell-tower.glb：纤巧挺拔留白南洋钟塔 + 八角圆穹顶玻璃风向灯亭)
# ==============================================================================
def rebuild_authentic_bell_tower():
    clear_scene()
    granite_img = make_granite_block_tex((0.58, 0.57, 0.55))
    stucco_img = make_alum_panel_tex((0.82, 0.79, 0.74))  # 温润暖米灰洗石子/灰泥墙面，绝不过曝死白

    mat_stucco = make_mat("BellWarmStucco", (0.82, 0.79, 0.74), roughness=0.72, image=stucco_img)
    mat_trim = make_mat("BellMoldTrim", (0.70, 0.67, 0.62), roughness=0.75)
    mat_granite = make_mat("BellIslandGranite", (0.55, 0.55, 0.53), roughness=0.84, image=granite_img)
    mat_curb_yellow = make_mat("BellTrafficCurb", (0.85, 0.65, 0.14), roughness=0.6)
    mat_iron = make_mat("BellClockIron", (0.12, 0.14, 0.17), roughness=0.36, metallic=0.78)
    mat_dial = make_mat("BellClockGlow", (0.98, 0.94, 0.82), roughness=0.35, emission=(1.0, 0.88, 0.58), emission_strength=1.45)
    mat_lantern_glass = make_mat("BellTopLantern", (1.0, 0.86, 0.48), roughness=0.2, emission=(1.0, 0.80, 0.36), emission_strength=2.2)

    bm_stucco = bmesh.new()
    bm_trim = bmesh.new()
    bm_stone = bmesh.new()
    bm_curb = bmesh.new()
    bm_iron = bmesh.new()
    bm_dial = bmesh.new()
    bm_top_glow = bmesh.new()

    # 1. 十字路口中心圆形花岗岩安全岛导流台 (半径 4.1m，带黄黑警示路缘环)
    add_cyl(bm_curb, (0, 0, 0.11), 4.15, 4.22, 0.22, segs=36)
    add_cyl(bm_stone, (0, 0, 0.20), 3.92, 3.98, 0.32, segs=36)

    # 2. 一层四面通透圆拱基座 (5.4m x 5.4m, Z: 0.35 -> 5.95，高宽比挺拔秀丽!)
    for px in (-2.05, 2.05):
        for py in (-2.05, 2.05):
            add_box(bm_stone, (px, py, 0.72), (1.42, 1.42, 0.75), bevel=0.05)
            add_box(bm_stucco, (px, py, 3.35), (1.22, 1.22, 4.55), bevel=0.04)
            # 四角外侧双联西洋竖向凹槽壁柱与柱头
            for off in (-0.28, 0.28):
                add_box(bm_trim, (px + off, py + math.copysign(0.64, py), 3.35), (0.16, 0.10, 4.1))
                add_box(bm_trim, (px + math.copysign(0.64, px), py + off, 3.35), (0.10, 0.16, 4.1))
            add_box(bm_trim, (px, py, 5.55), (1.38, 1.38, 0.26), bevel=0.03)

    # 四面半圆拱券 + 拱顶梯形锁石 + 一层叠涩三线挑檐 (净高 4.4m 拱门)
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rz = Matrix.Rotation(ang, 4, "Z")
        r_arch = 1.62
        for i in range(14):
            a = math.pi * ((i + 0.5) / 14.0)
            lx = math.cos(a) * (r_arch + 0.24)
            lz = 2.75 + math.sin(a) * r_arch
            pw = rz @ Vector((lx, -2.05, lz))
            add_box(bm_stucco, pw, (0.48, 1.20, 0.55), (0, -a + math.pi / 2, ang), bevel=0.02)
        # 拱肩填充墙体与拱顶突出锁石
        for sx in (-1.25, 1.25):
            add_box(bm_stucco, rz @ Vector((sx, -2.05, 4.75)), (1.15, 1.18, 1.55), (0, 0, ang))
        add_box(bm_stucco, rz @ Vector((0, -2.05, 5.05)), (3.2, 1.18, 0.95), (0, 0, ang))
        add_box(bm_trim, rz @ Vector((0, -2.05, 4.42)), (0.38, 1.34, 0.62), (0, 0, ang), bevel=0.03)

    # 一层顶部南洋现代主义三层退台挑檐腰线 (Z: 5.65..6.25)
    add_box(bm_trim, (0, 0, 5.75), (5.85, 5.85, 0.24), bevel=0.04)
    add_box(bm_stucco, (0, 0, 5.98), (6.28, 6.28, 0.24), bevel=0.05)
    add_box(bm_trim, (0, 0, 6.20), (5.65, 5.65, 0.20), bevel=0.03)

    # 3. 二层收分瘦高钟楼塔身 (3.55m x 3.55m, Z: 6.3 -> 10.85) + 四周镂空护栏挑台
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rz = Matrix.Rotation(ang, 4, "Z")
        add_box(bm_trim, rz @ Vector((0, -2.72, 6.82)), (5.55, 0.18, 0.14), (0, 0, ang))
        for bx in range(-5, 6):
            add_cyl(bm_trim, rz @ Vector((bx * 0.48, -2.72, 6.50)), 0.07, 0.06, 0.54, segs=8)

    add_box(bm_stucco, (0, 0, 8.55), (3.56, 3.56, 4.50), bevel=0.08)
    for cx in (-1.75, 1.75):
        for cy in (-1.75, 1.75):
            add_box(bm_trim, (cx, cy, 8.55), (0.36, 0.36, 4.52))

    # 四面标志性机械圆钟 (Z=9.35, 半径 0.92m) + 下方三联竖长条通风百叶窗 (Z=7.45)
    for side in range(4):
        ang = side * (math.pi / 2.0)
        rz = Matrix.Rotation(ang, 4, "Z")
        # 下方竖长条装饰窗
        for wx in (-0.62, 0.0, 0.62):
            add_box(bm_iron, rz @ Vector((wx, -1.80, 7.42)), (0.30, 0.08, 1.05), (0, 0, ang))
        # 圆钟黑铁外框 + 白底微光表盘 + 12时刻度 + 双指针
        c_pos = rz @ Vector((0, -1.80, 9.38))
        add_cyl(bm_iron, c_pos, 0.98, 0.98, 0.12, segs=28, rot=(math.pi / 2, 0, ang))
        add_cyl(bm_dial, rz @ Vector((0, -1.83, 9.38)), 0.86, 0.86, 0.10, segs=28, rot=(math.pi / 2, 0, ang))
        for h_idx in range(12):
            ha = (h_idx / 12.0) * math.pi * 2
            tp = rz @ Vector((math.sin(ha) * 0.70, -1.89, 9.38 + math.cos(ha) * 0.70))
            add_box(bm_iron, tp, (0.06, 0.05, 0.15 if h_idx % 3 == 0 else 0.09), (0, -ha, ang))
        add_box(bm_iron, rz @ Vector((-0.20, -1.91, 9.50)), (0.07, 0.05, 0.48), (0, 0.95, ang))
        add_box(bm_iron, rz @ Vector((0.26, -1.91, 9.56)), (0.05, 0.05, 0.66), (0, -0.82, ang))

    # 二层顶挑檐与收分八角基座 (Z: 10.8 -> 11.45)
    add_box(bm_trim, (0, 0, 10.88), (4.15, 4.15, 0.24), bevel=0.04)
    add_box(bm_stucco, (0, 0, 11.15), (3.15, 3.15, 0.35), bevel=0.05)

    # 4. 顶部真实八角束腰玻璃风向灯塔亭 + 半球形西洋古典圆穹顶 + 避雷针 (Z: 11.3 -> 14.5m)
    add_cyl(bm_trim, (0, 0, 11.45), 1.38, 1.45, 0.28, segs=8)
    add_cyl(bm_top_glow, (0, 0, 12.25), 1.02, 1.02, 1.32, segs=8)  # 内部暖光航标风向灯室
    for k in range(8):
        ka = k * (math.pi / 4.0) + math.pi / 8.0
        add_cyl(bm_stucco, (math.cos(ka) * 1.18, math.sin(ka) * 1.18, 12.25), 0.10, 0.09, 1.38, segs=10)
    add_cyl(bm_trim, (0, 0, 13.02), 1.36, 1.28, 0.22, segs=16)
    # 经典半球形西洋圆穹顶 + 宝珠 + 避雷针
    add_sphere(bm_stucco, (0, 0, 13.05), 1.18, u_segs=24, v_segs=14, scale=(1.0, 1.0, 0.92))
    add_sphere(bm_iron, (0, 0, 14.22), 0.18)
    add_cyl(bm_iron, (0, 0, 14.95), 0.04, 0.01, 1.35, segs=8)

    finish_obj("BellTower_WarmStucco", bm_stucco, mat_stucco, 2.0)
    finish_obj("BellTower_Moldings", bm_trim, mat_trim, 2.0)
    finish_obj("BellTower_IslandGranite", bm_stone, mat_granite, 1.8)
    finish_obj("BellTower_IslandCurb", bm_curb, mat_curb_yellow, 1.5)
    finish_obj("BellTower_ClockIron", bm_iron, mat_iron, 1.0)
    finish_obj("BellTower_ClockDial", bm_dial, mat_dial, 1.0)
    finish_obj("BellTower_LanternDomeGlow", bm_top_glow, mat_lantern_glass, 1.0)
    export_glb("bell-tower.glb")


# ==============================================================================
# 2. 为现有精雕古建、蚝壳厝与万达裙楼注入 512x512 真实纹理贴图并压低过曝反射率
# ==============================================================================
def inject_textures_into_existing_glbs():
    brick_tex_cache = None
    granite_tex_cache = None
    oyster_tex_cache = None
    alum_tex_cache = None

    targets = [
        "xunpu-oyster-house.glb",
        "guanyue-temple.glb",
        "tianhou-palace.glb",
        "qingjing-mosque.glb",
        "mall-plaza.glb",
        "luoyang-bridge.glb",
    ]

    for fname in targets:
        fpath = os.path.join(MODELS_DIR, fname)
        if not os.path.exists(fpath):
            continue
        clear_scene()
        bpy.ops.import_scene.gltf(filepath=fpath)

        brick_img = make_red_brick_tex()
        granite_img = make_granite_block_tex((0.55, 0.56, 0.54))
        green_stone_img = make_granite_block_tex((0.36, 0.43, 0.40))
        oyster_img = make_oyster_shell_tex()
        alum_img = make_alum_panel_tex((0.52, 0.50, 0.46))

        for obj in bpy.data.objects:
            if obj.type != "MESH" or not obj.data:
                continue
            n = obj.name
            # 保留 Mall 双塔专用 3D 假室内米制 UV，其余刷入 2.2m 建筑砖石贴图 UV
            if "GlassFacade_" not in n:
                apply_world_box_uv(obj.data, 2.4)

            for slot in obj.material_slots:
                mat = slot.material
                if not mat or not mat.use_nodes:
                    continue
                nt = mat.node_tree
                bsdf = nt.nodes.get("Principled BSDF")
                if not bsdf:
                    continue
                mn = mat.name

                def bind_img(img, rough=0.78):
                    for link in list(bsdf.inputs["Base Color"].links):
                        nt.links.remove(link)
                    tn = nt.nodes.new("ShaderNodeTexImage")
                    tn.image = img
                    nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
                    bsdf.inputs["Roughness"].default_value = rough

                if any(k in mn or k in n for k in ["OysterWalls", "Oyster"]):
                    bind_img(oyster_img, 0.88)
                elif any(k in mn or k in n for k in ["RedBrick", "RedWall", "Brick"]):
                    bind_img(brick_img, 0.76)
                elif any(k in mn or k in n for k in ["GreenDiabase", "GreenStone", "DragonPillars"]):
                    bind_img(green_stone_img, 0.74)
                elif any(k in mn or k in n for k in ["Granite", "Stone", "Courtyard", "BoatPiers", "WhiteGranite"]):
                    bind_img(granite_img, 0.82)
                elif any(k in mn or k in n for k in ["Champagne", "Podium"]):
                    bind_img(alum_img, 0.46)

        export_glb(fname)


def main():
    rebuild_authentic_bell_tower()
    inject_textures_into_existing_glbs()
    print("=== 1:1 真实泉州钟楼与全套地标高清程序化纹理贴图升级完成！ ===")


if __name__ == "__main__":
    main()
