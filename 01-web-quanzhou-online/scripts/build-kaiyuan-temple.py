"""
Blender 5.3.0 精雕脚本：泉州开元寺核心建筑群
1. 开元寺山门 (kaiyuan-gate.glb)：三开间通透门洞 + 朱红立柱 + 歇山灰瓦大屋顶 + 燕尾脊
2. 大雄宝殿 / 百柱殿 (kaiyuan-hall.glb)：双层花岗岩台基 + 石阶栏杆 + 朱红柱廊 + 重檐歇山双层大屋顶 + 暖金佛光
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


def add_box(bm, pos, size, rot_euler=(0.0, 0.0, 0.0)):
    rot = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def add_cyl(bm, pos, r1, r2, depth, segs=12):
    m = Matrix.Translation(pos)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m)


def add_xieshan_roof(bm_tile, bm_red, bm_gold, center_z, width, depth, roof_h, ridge_len_ratio=0.62):
    """生成带立体瓦垄与燕尾脊的中式歇山式双坡大屋顶"""
    hw = width * 0.5
    hd = depth * 0.5
    rhw = hw * ridge_len_ratio
    rz = center_z + roof_h

    # 四角檐口顶点 + 屋脊两端顶点
    v_fl = bm_tile.verts.new((-hw, -hd, center_z))
    v_fr = bm_tile.verts.new((hw, -hd, center_z))
    v_br = bm_tile.verts.new((hw, hd, center_z))
    v_bl = bm_tile.verts.new((-hw, hd, center_z))
    v_rl = bm_tile.verts.new((-rhw, 0.0, rz))
    v_rr = bm_tile.verts.new((rhw, 0.0, rz))

    bm_tile.faces.new((v_fl, v_fr, v_rr, v_rl))  # 前坡
    bm_tile.faces.new((v_br, v_bl, v_rl, v_rr))  # 后坡
    bm_tile.faces.new((v_bl, v_fl, v_rl))        # 左坡
    bm_tile.faces.new((v_fr, v_br, v_rr))        # 右坡
    bm_tile.faces.new((v_fl, v_bl, v_br, v_fr))  # 封底

    # 立体筒瓦垄（前后坡）
    slope_len = math.hypot(hd, roof_h)
    slope_ang = math.atan2(roof_h, hd)
    steps = max(8, int(width * 0.8))
    for i in range(steps + 1):
        t = i / steps
        x = -rhw + t * (rhw * 2.0)
        add_box(
            bm_tile,
            (x, -hd * 0.5, center_z + roof_h * 0.5 + 0.08),
            (0.16, slope_len, 0.16),
            (slope_ang, 0.0, 0.0),
        )
        add_box(
            bm_tile,
            (x, hd * 0.5, center_z + roof_h * 0.5 + 0.08),
            (0.16, slope_len, 0.16),
            (-slope_ang, 0.0, 0.0),
        )

    # 正脊 + 闽南燕尾翘角
    add_box(bm_red, (0.0, 0.0, rz + 0.18), (rhw * 2.0 + 0.4, 0.45, 0.42))
    for dir_x in (-1.0, 1.0):
        add_box(
            bm_gold,
            (dir_x * (rhw + 0.55), 0.0, rz + 0.72),
            (1.45, 0.32, 0.36),
            (0.0, math.radians(-dir_x * 38), 0.0),
        )


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_gate():
    """开元寺山门（正面朝 -Y，中间留出 5.6m 通透门洞）"""
    mat_red = make_mat("GateRed", (0.58, 0.11, 0.09), roughness=0.76)
    mat_granite = make_mat("GateGranite", (0.72, 0.70, 0.65), roughness=0.84)
    mat_tile = make_mat("GateTile", (0.24, 0.27, 0.31), roughness=0.80)
    mat_wood = make_mat("GateWood", (0.30, 0.16, 0.09), roughness=0.72)
    mat_gold = make_mat(
        "GateGold",
        (0.92, 0.70, 0.22),
        roughness=0.30,
        metallic=0.75,
        emission=(1.0, 0.74, 0.24),
        emission_strength=1.2,
    )

    bm_red = bmesh.new()
    bm_granite = bmesh.new()
    bm_tile = bmesh.new()
    bm_wood = bmesh.new()
    bm_gold = bmesh.new()

    # 1. 左右花岗岩台基（中间留 5.8m 平坦入口通道不堵脚）
    for sx in (-6.8, 6.8):
        add_box(bm_granite, (sx, 0.0, 0.25), (7.6, 8.6, 0.5))
        # 两侧实墙
        add_box(bm_red, (sx, 0.5, 2.85), (6.8, 6.2, 4.7))
        # 侧墙朱红木窗
        add_box(bm_wood, (sx, -2.65, 2.9), (2.4, 0.18, 2.2))

    # 2. 前后 8 根朱红立柱 + 石柱础
    for px in (-10.0, -3.1, 3.1, 10.0):
        for py in (-3.6, 3.6):
            add_cyl(bm_granite, (px, py, 0.45), 0.52, 0.45, 0.5, segs=10)
            add_cyl(bm_red, (px, py, 2.95), 0.34, 0.32, 4.6, segs=12)

    # 3. 门楣过梁、一圈斗拱与「紫云」金匾
    add_box(bm_wood, (0.0, -3.6, 5.25), (20.8, 0.65, 0.55))
    add_box(bm_wood, (0.0, 3.6, 5.25), (20.8, 0.65, 0.55))
    for dx in range(-95, 96, 15):
        add_box(bm_wood, (dx * 0.1, -3.85, 5.55), (0.45, 0.65, 0.38))
        add_box(bm_wood, (dx * 0.1, 3.85, 5.55), (0.45, 0.65, 0.38))

    # 「紫云」门匾 + 门口一对红灯笼
    add_box(bm_gold, (0.0, -3.95, 4.65), (3.4, 0.18, 1.15))
    for lx in (-2.8, 2.8):
        m_l = Matrix.Translation((lx, -3.95, 4.15))
        bmesh.ops.create_uvsphere(bm_gold, u_segments=10, v_segments=8, radius=0.34, matrix=m_l)

    # 4. 歇山灰瓦大屋顶
    add_xieshan_roof(bm_tile, bm_red, bm_gold, 5.75, 23.2, 10.2, 3.6)

    create_obj("Gate_Red", bm_red, mat_red)
    create_obj("Gate_Granite", bm_granite, mat_granite)
    create_obj("Gate_Tile", bm_tile, mat_tile)
    create_obj("Gate_Wood", bm_wood, mat_wood)
    create_obj("Gate_Gold", bm_gold, mat_gold)


def build_main_hall():
    """开元寺大雄宝殿 / 百柱殿（面宽 34m × 进深 20m × 总高 17.5m）"""
    mat_red = make_mat("HallRed", (0.60, 0.11, 0.09), roughness=0.76)
    mat_granite = make_mat("HallGranite", (0.72, 0.70, 0.65), roughness=0.84)
    mat_tile = make_mat("HallTile", (0.23, 0.26, 0.30), roughness=0.80)
    mat_wood = make_mat("HallWood", (0.30, 0.16, 0.09), roughness=0.72)
    mat_gold = make_mat(
        "HallGold",
        (0.95, 0.74, 0.24),
        roughness=0.28,
        metallic=0.78,
        emission=(1.0, 0.72, 0.22),
        emission_strength=1.5,
    )

    bm_red = bmesh.new()
    bm_granite = bmesh.new()
    bm_tile = bmesh.new()
    bm_wood = bmesh.new()
    bm_gold = bmesh.new()

    # 1. 双层花岗岩须弥座大台基 + 正面三阶踏步 + 围栏
    add_box(bm_granite, (0.0, 0.0, 0.65), (36.0, 22.0, 1.3))
    add_box(bm_granite, (0.0, 0.0, 1.65), (34.4, 20.4, 0.7))
    # 正面石阶
    for s in range(4):
        add_box(bm_granite, (0.0, -11.4 - s * 0.55, 1.65 - s * 0.42), (9.2, 0.6, 0.42))
    # 台基左右石栏杆
    for sx in (-10.8, 10.8):
        add_box(bm_granite, (sx, -10.0, 2.55), (12.4, 0.2, 0.16))
        for rx in range(-5, 6, 2):
            add_box(bm_granite, (sx + rx * 1.1, -10.0, 2.25), (0.2, 0.2, 0.75))

    # 2. 殿身红墙 + 环廊朱红大圆柱 (Z: 2.0 ~ 8.2)
    add_box(bm_red, (0.0, 0.8, 5.1), (28.5, 14.5, 6.2))
    # 8 根前廊朱红大柱
    for i in range(8):
        px = -14.0 + i * 4.0
        add_cyl(bm_granite, (px, -8.4, 2.18), 0.56, 0.48, 0.36, segs=10)
        add_cyl(bm_red, (px, -8.4, 5.25), 0.38, 0.35, 5.8, segs=12)

    # 三扇透出暖金佛光的雕花殿门
    for dx in (-5.0, 0.0, 5.0):
        add_box(bm_wood, (dx, -6.48, 4.4), (3.4, 0.2, 4.4))
        add_box(bm_gold, (dx, -6.54, 4.4), (2.7, 0.14, 3.8))
        # 挂红灯笼
        m_l = Matrix.Translation((dx, -8.4, 6.6))
        bmesh.ops.create_uvsphere(bm_gold, u_segments=10, v_segments=8, radius=0.42, matrix=m_l)

    # 3. 重檐歇山式双层大屋顶
    # 下层飞檐环绕 (Z: 8.1 ~ 10.6)
    add_xieshan_roof(bm_tile, bm_red, bm_gold, 8.1, 35.5, 20.5, 2.5, ridge_len_ratio=0.72)
    # 上层重檐收进殿身 + 主歇山大屋顶 (Z: 10.4 ~ 17.5)
    add_box(bm_red, (0.0, 0.5, 11.4), (23.0, 12.0, 2.2))
    add_xieshan_roof(bm_tile, bm_red, bm_gold, 12.4, 28.0, 16.0, 4.4, ridge_len_ratio=0.60)

    create_obj("Hall_Red", bm_red, mat_red)
    create_obj("Hall_Granite", bm_granite, mat_granite)
    create_obj("Hall_Tile", bm_tile, mat_tile)
    create_obj("Hall_Wood", bm_wood, mat_wood)
    create_obj("Hall_Gold", bm_gold, mat_gold)


def render_preview(filename, cam_pos, target):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1000
    scene.render.resolution_y = 680
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("TempleWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.14, 0.19, 0.28, 1.0)
    bg.inputs[1].default_value = 1.1

    cam_data = bpy.data.cameras.new("TempleCam")
    cam_data.lens = 38
    cam_obj = bpy.data.objects.new("TempleCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 2.6
    so = bpy.data.objects.new("Sun", sd)
    so.rotation_euler = (math.radians(50), math.radians(15), math.radians(32))
    bpy.context.collection.objects.link(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(so, do_unlink=True)


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)

    clear_scene()
    build_gate()
    render_preview("kaiyuan_gate_preview.png", Vector((18.0, -24.0, 9.5)), Vector((0.0, 0.0, 4.2)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "kaiyuan-gate.glb"), export_format="GLB", use_selection=False)

    clear_scene()
    build_main_hall()
    render_preview("kaiyuan_hall_preview.png", Vector((28.0, -36.0, 15.0)), Vector((0.0, 0.0, 7.5)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "kaiyuan-hall.glb"), export_format="GLB", use_selection=False)

    print("开元寺山门与大雄宝殿 GLB 导出完成")


if __name__ == "__main__":
    main()
