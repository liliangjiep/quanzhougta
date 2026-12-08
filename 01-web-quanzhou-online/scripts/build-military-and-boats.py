"""
Blender 5.3.0 精雕脚本：
1. 现代驱逐舰 (warship.glb)：隐身尖艏船体 + 舰首主炮 + 垂发 + 阶梯舰桥 + 雷达桅杆 + 直升机甲板
2. 观光游船 (cruise-boat.glb)：流线船体 + 双层暖光玻璃客舱 + 观景护栏
3. 主战坦克 (tank.glb)：履带负重轮 + 侧裙板 + 倾斜车体 + 楔形炮塔 + 长炮管 + 车长塔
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


def make_mat(name, color, roughness=0.65, metallic=0.2, emission=None, emission_strength=0.0):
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


def add_cyl(bm, pos, r1, r2, depth, segs=12, rot_euler=(0.0, 0.0, 0.0)):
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


def build_warship():
    """现代导弹驱逐舰（舰长 66m，舰宽 9.2m，舰首朝 +X）"""
    mat_grey = make_mat("NavyGrey", (0.44, 0.48, 0.53), roughness=0.58, metallic=0.35)
    mat_deck = make_mat("NavyDeck", (0.22, 0.25, 0.29), roughness=0.82)
    mat_red_hull = make_mat("HullRed", (0.45, 0.14, 0.12), roughness=0.72)
    mat_radar = make_mat("RadarPanel", (0.62, 0.65, 0.68), roughness=0.4, metallic=0.5)
    mat_glow = make_mat("ShipGlow", (1.0, 0.90, 0.65), emission=(1.0, 0.82, 0.45), emission_strength=1.8)

    bm_grey = bmesh.new()
    bm_deck = bmesh.new()
    bm_red = bmesh.new()
    bm_radar = bmesh.new()
    bm_glow = bmesh.new()

    # 1. 多段尖艏船体（X: -32..34）
    add_box(bm_red, (0.0, 0.0, -0.4), (54.0, 8.2, 1.4))
    add_box(bm_grey, (-2.0, 0.0, 1.6), (52.0, 9.2, 2.8), bevel=0.3)
    # 尖锐舰首 (X: 24..35)
    for i in range(6):
        t = i / 5.0
        w = 8.6 * (1.0 - t * 0.88)
        x = 24.0 + i * 2.0
        add_box(bm_grey, (x, 0.0, 1.8 + t * 0.6), (2.4, w, 2.8 + t * 0.5), bevel=0.15)
        add_box(bm_red, (x - 0.3, 0.0, -0.3), (2.2, w * 0.85, 1.2))

    # 主甲板与直升机甲板标线
    add_box(bm_deck, (-1.0, 0.0, 3.05), (52.0, 8.4, 0.14))
    # 舰尾白色 H 标线
    add_box(bm_radar, (-23.0, -1.6, 3.15), (4.2, 0.35, 0.05))
    add_box(bm_radar, (-23.0, 1.6, 3.15), (4.2, 0.35, 0.05))
    add_box(bm_radar, (-23.0, 0.0, 3.15), (0.35, 3.2, 0.05))

    # 2. 舰首 130mm 隐身主炮 + 垂发单元
    add_box(bm_deck, (17.5, 0.0, 3.22), (4.8, 3.8, 0.25))  # 垂发盖板
    add_box(bm_grey, (23.0, 0.0, 3.75), (2.8, 2.4, 1.2), bevel=0.22)  # 炮塔
    add_cyl(bm_grey, (25.8, 0.0, 3.85), 0.14, 0.11, 4.4, segs=10, rot_euler=(0.0, math.radians(78), 0.0))

    # 3. 多层阶梯舰桥 + 暖光弦窗 + 相控阵雷达 + 主桅杆
    add_box(bm_grey, (6.0, 0.0, 4.8), (18.0, 6.8, 3.4), bevel=0.2)
    add_box(bm_grey, (7.5, 0.0, 7.6), (11.5, 5.6, 2.4), bevel=0.18)
    add_box(bm_glow, (13.3, 0.0, 7.9), (0.2, 4.4, 0.75))  # 驾驶室观景窗
    # 相控阵雷达板
    for side in (-1.0, 1.0):
        add_box(bm_radar, (9.5, side * 2.85, 7.5), (1.8, 0.22, 1.8))
    # 一体化桅杆
    add_cyl(bm_grey, (6.5, 0.0, 12.2), 1.35, 0.55, 7.2, segs=4, rot_euler=(0.0, 0.0, math.radians(45)))
    add_box(bm_radar, (6.5, 0.0, 15.8), (0.4, 3.6, 0.35))
    add_cyl(bm_radar, (6.5, 0.0, 17.2), 0.12, 0.04, 2.8, segs=8)
    # 烟囱与机库
    add_box(bm_grey, (-4.5, 0.0, 5.4), (4.8, 3.8, 4.2), bevel=0.2)
    add_box(bm_deck, (-4.5, 0.0, 7.6), (3.4, 2.6, 0.3))
    add_box(bm_grey, (-13.0, 0.0, 4.4), (7.5, 6.0, 2.6), bevel=0.15)

    create_obj("Warship_Grey", bm_grey, mat_grey)
    create_obj("Warship_Deck", bm_deck, mat_deck)
    create_obj("Warship_Red", bm_red, mat_red_hull)
    create_obj("Warship_Radar", bm_radar, mat_radar)
    create_obj("Warship_Glow", bm_glow, mat_glow)


def build_cruise_boat():
    """晋江双层观光游船（长 16m × 宽 4.4m，船头朝 +X）"""
    mat_white = make_mat("BoatWhite", (0.94, 0.95, 0.96), roughness=0.42)
    mat_hull = make_mat("BoatNavy", (0.12, 0.22, 0.38), roughness=0.55)
    mat_wood = make_mat("BoatDeckWood", (0.56, 0.36, 0.20), roughness=0.75)
    mat_glow = make_mat("BoatCabinGlow", (1.0, 0.90, 0.68), emission=(1.0, 0.78, 0.38), emission_strength=1.8)

    bm_white = bmesh.new()
    bm_hull = bmesh.new()
    bm_wood = bmesh.new()
    bm_glow = bmesh.new()

    # 流线船体
    add_box(bm_hull, (-0.5, 0.0, 0.55), (12.5, 4.2, 1.3), bevel=0.25)
    for i in range(4):
        w = 4.0 * (1.0 - i * 0.22)
        add_box(bm_hull, (5.8 + i * 1.0, 0.0, 0.68 + i * 0.08), (1.3, w, 1.2), bevel=0.15)
    add_box(bm_wood, (-0.5, 0.0, 1.25), (12.0, 3.8, 0.14))

    # 一层暖光玻璃客舱 + 二层露天观景台
    add_box(bm_glow, (-1.0, 0.0, 2.15), (9.2, 3.4, 1.6), bevel=0.1)
    add_box(bm_white, (-1.0, 0.0, 3.05), (9.8, 3.8, 0.22), bevel=0.05)
    add_box(bm_white, (2.2, 0.0, 3.75), (2.8, 2.8, 1.2), bevel=0.15)  # 驾驶舱
    add_box(bm_glow, (3.65, 0.0, 3.85), (0.15, 2.2, 0.65))
    # 二层护栏
    for sy in (-1.75, 1.75):
        add_box(bm_white, (-2.5, sy, 3.45), (6.5, 0.12, 0.65))

    create_obj("Boat_White", bm_white, mat_white)
    create_obj("Boat_Hull", bm_hull, mat_hull)
    create_obj("Boat_Wood", bm_wood, mat_wood)
    create_obj("Boat_Glow", bm_glow, mat_glow)


def build_tank():
    """主战坦克（全长 7.4m，宽 3.4m，正面朝 -Y，导出 glTF 后为 +Z）"""
    mat_olive = make_mat("TankOlive", (0.28, 0.34, 0.24), roughness=0.72, metallic=0.25)
    mat_dark = make_mat("TankTrack", (0.12, 0.13, 0.14), roughness=0.85, metallic=0.35)
    mat_lamp = make_mat("TankLamp", (1.0, 0.96, 0.80), emission=(1.0, 0.90, 0.55), emission_strength=2.0)

    bm_olive = bmesh.new()
    bm_dark = bmesh.new()
    bm_lamp = bmesh.new()

    # 1. 左右履带与 6 对负重轮
    for sx in (-1.38, 1.38):
        add_box(bm_dark, (sx, 0.0, 0.52), (0.64, 6.2, 0.96), bevel=0.18)
        # 侧裙板
        add_box(bm_olive, (sx + math.copysign(0.18, sx), 0.0, 0.85), (0.36, 6.3, 0.48), bevel=0.04)
        for wy in (-2.4, -1.44, -0.48, 0.48, 1.44, 2.4):
            add_cyl(bm_olive, (sx + math.copysign(0.08, sx), wy, 0.42), 0.36, 0.36, 0.58, segs=12, rot_euler=(0.0, math.pi / 2.0, 0.0))

    # 2. 倾斜复合装甲车体
    add_box(bm_olive, (0.0, 0.1, 0.96), (2.25, 6.1, 0.92), bevel=0.14)
    # 车首倾斜防浪板
    add_box(bm_olive, (0.0, -3.05, 0.88), (2.2, 1.1, 0.42), (math.radians(-22), 0.0, 0.0), bevel=0.06)
    # 车头灯
    for lx in (-0.95, 0.95):
        add_box(bm_lamp, (lx, -3.15, 1.15), (0.24, 0.14, 0.18))
    # 车尾双附加油桶
    for fx in (-0.65, 0.65):
        add_cyl(bm_olive, (fx, 3.35, 1.05), 0.32, 0.32, 0.95, segs=12, rot_euler=(0.0, math.pi / 2.0, 0.0))

    # 3. 楔形炮塔 + 长身管 125mm 主炮 + 车长机枪塔
    add_box(bm_olive, (0.0, 0.15, 1.82), (2.45, 3.1, 0.78), bevel=0.22)
    add_box(bm_olive, (0.0, -1.45, 1.80), (1.7, 0.95, 0.62), (math.radians(-18), 0.0, 0.0), bevel=0.12)
    # 主炮管 + 抽烟装置
    add_cyl(bm_olive, (0.0, -3.85, 1.86), 0.13, 0.10, 4.6, segs=12, rot_euler=(math.pi / 2.0, 0.0, 0.0))
    add_cyl(bm_olive, (0.0, -3.35, 1.86), 0.20, 0.20, 0.85, segs=12, rot_euler=(math.pi / 2.0, 0.0, 0.0))
    # 车长塔与高射机枪
    add_cyl(bm_olive, (0.65, 0.45, 2.35), 0.42, 0.38, 0.35, segs=10)
    add_cyl(bm_dark, (0.65, -0.35, 2.62), 0.05, 0.04, 1.25, segs=8, rot_euler=(math.pi / 2.0, 0.0, 0.0))

    create_obj("Tank_Olive", bm_olive, mat_olive)
    create_obj("Tank_Dark", bm_dark, mat_dark)
    create_obj("Tank_Lamp", bm_lamp, mat_lamp)


def render_preview(filename, cam_pos, target):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("MilWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.14, 0.20, 0.30, 1.0)
    bg.inputs[1].default_value = 1.1

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 38
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 2.6
    so = bpy.data.objects.new("Sun", sd)
    so.rotation_euler = (math.radians(52), math.radians(15), math.radians(32))
    bpy.context.collection.objects.link(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(so, do_unlink=True)


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)

    clear_scene()
    build_warship()
    render_preview("warship_preview.png", Vector((44.0, -48.0, 22.0)), Vector((0.0, 0.0, 4.0)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "warship.glb"), export_format="GLB", use_selection=False)

    clear_scene()
    build_cruise_boat()
    render_preview("cruise_boat_preview.png", Vector((14.0, -16.0, 7.0)), Vector((0.0, 0.0, 1.8)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "cruise-boat.glb"), export_format="GLB", use_selection=False)

    clear_scene()
    build_tank()
    render_preview("tank_preview.png", Vector((6.2, -7.8, 3.6)), Vector((0.0, -0.5, 1.3)))
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "tank.glb"), export_format="GLB", use_selection=False)

    print("军舰、游船与主战坦克 GLB 导出完成")


if __name__ == "__main__":
    main()
