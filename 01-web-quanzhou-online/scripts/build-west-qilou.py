"""
Blender 5.3.0 精雕脚本：泉州西街闽南红砖骑楼（面宽 15m × 进深 12m × 高 11m）
纯 3D 实体构件精雕：
- 一层三连半圆拱券柱廊 + 花岗岩柱础 + 退进木格店门 + 门前红灯笼
- 二层程序化闽南红砖贴图墙体 + 出砖入石边角 + 3扇木百叶窗 + 挑出宝瓶栏杆阳台
- 顶部双坡灰瓦屋顶 + 立体筒瓦垄 + 闽南燕尾脊
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/west-qilou.glb"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_red_brick_image():
    size = 512
    img = bpy.data.images.new("MinnanRedBrick", width=size, height=size)
    pixels = [0.0] * (size * size * 4)
    row_h = size // 16
    col_w = size // 8
    for y in range(size):
        r = y // row_h
        off = (r % 2) * (col_w // 2)
        seam_y = (y % row_h) < 3
        for x in range(size):
            c = (x + off) // col_w
            seam_x = ((x + off) % col_w) < 3
            n = ((x * 73856093 ^ y * 19349663 ^ r * 83492791) & 0xFF) / 255.0
            idx = (y * size + x) * 4
            if seam_y or seam_x:
                pixels[idx : idx + 4] = [0.70, 0.67, 0.63, 1.0]
            else:
                tone = (((r * 13 + c * 7) % 11) - 5) * 0.015
                pixels[idx] = min(1.0, 0.64 + tone + (n - 0.5) * 0.08)
                pixels[idx + 1] = min(1.0, 0.22 + tone * 0.5 + (n - 0.5) * 0.05)
                pixels[idx + 2] = min(1.0, 0.15 + (n - 0.5) * 0.04)
                pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_mat(name, color, roughness=0.78, metallic=0.0, emission=None, emission_strength=0.0, image=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.extension = "REPEAT"
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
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


def create_obj(name, bm, mat, auto_box_uv=False):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    if auto_box_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for face in bm.faces:
            n = face.normal
            for loop in face.loops:
                co = loop.vert.co
                if abs(n.x) > abs(n.y):
                    loop[uv_layer].uv = (co.y * 0.25, co.z * 0.25)
                else:
                    loop[uv_layer].uv = (co.x * 0.25, co.z * 0.25)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_west_qilou():
    brick_img = make_red_brick_image()
    mat_brick = make_mat("QilouRedBrick", (0.65, 0.24, 0.16), roughness=0.84, image=brick_img)
    mat_granite = make_mat("QilouGranite", (0.74, 0.71, 0.65), roughness=0.82)
    mat_wood = make_mat("QilouWood", (0.34, 0.19, 0.11), roughness=0.72)
    mat_tile = make_mat("QilouGreyTile", (0.24, 0.27, 0.31), roughness=0.82)
    mat_win_glow = make_mat(
        "QilouWinGlow",
        (0.25, 0.18, 0.12),
        roughness=0.4,
        emission=(1.0, 0.72, 0.32),
        emission_strength=1.5,
    )
    mat_lantern = make_mat(
        "QilouLantern",
        (0.85, 0.12, 0.08),
        roughness=0.5,
        emission=(1.0, 0.28, 0.12),
        emission_strength=2.2,
    )

    bm_brick = bmesh.new()
    bm_granite = bmesh.new()
    bm_wood = bmesh.new()
    bm_tile = bmesh.new()
    bm_glow = bmesh.new()
    bm_lantern = bmesh.new()

    # 面宽 X: -7.5..7.5 (15m), 进深 Y: -6.0..6.0 (12m), 正面朝 -Y
    # 1. 台基
    add_box(bm_granite, (0, 0, 0.18), (15.2, 12.2, 0.36))

    # 2. 一层退进内墙与三连骑楼走廊 (走廊 Y: -6.0..-3.6)
    add_box(bm_brick, (0, 1.2, 2.25), (14.6, 9.6, 3.9))
    # 4 根花岗岩骑楼立柱 + 柱础柱头
    col_xs = (-7.1, -2.35, 2.35, 7.1)
    for cx in col_xs:
        add_box(bm_granite, (cx, -5.65, 0.55), (0.8, 0.8, 0.42))
        add_box(bm_granite, (cx, -5.65, 2.25), (0.58, 0.58, 3.2))
        add_box(bm_granite, (cx, -5.65, 3.95), (0.76, 0.76, 0.28))

    # 柱间三连半圆拱券（严格控制在二层底板 z=4.1 以下，不穿模）
    for span_cx in (-4.725, 0.0, 4.725):
        r = 1.85
        for s in range(10):
            a0 = math.pi * (s / 10.0)
            a1 = math.pi * ((s + 1) / 10.0)
            am = (a0 + a1) * 0.5
            px = span_cx + math.cos(am) * r
            pz = 2.15 + math.sin(am) * r
            add_box(bm_granite, (px, -5.65, pz), (0.72, 0.56, 0.36), (0.0, -am + math.pi * 0.5, 0.0))

    # 一层门面：木框格栅门扇 + 暖光橱窗
    for dx in (-4.7, 0.0, 4.7):
        add_box(bm_wood, (dx, -3.62, 1.95), (2.7, 0.18, 3.1))
        add_box(bm_glow, (dx, -3.66, 2.05), (2.2, 0.12, 2.6))
        for bar in (-0.65, 0.0, 0.65):
            add_box(bm_wood, (dx + bar, -3.72, 2.05), (0.12, 0.1, 2.6))
        # 走廊前挂红灯笼
        m_lan = Matrix.Translation((dx, -5.55, 3.45))
        bmesh.ops.create_uvsphere(bm_lantern, u_segments=12, v_segments=8, radius=0.32, matrix=m_lan)

    # 3. 二层立面 + 出砖入石角柱 + 阳台栏杆 (Z: 4.1 ~ 8.1)
    add_box(bm_granite, (0, -0.1, 4.28), (15.2, 12.1, 0.36))
    add_box(bm_brick, (0, 0.6, 6.2), (14.8, 10.6, 3.8))
    # 四角花岗岩出砖入石
    for cx in (-7.25, 7.25):
        for cz in range(5):
            add_box(bm_granite, (cx, -4.65, 4.7 + cz * 0.72), (0.55, 0.45, 0.32))

    # 二层前排走廊小柱与木栏杆 (Y = -5.65)
    for cx in col_xs:
        add_box(bm_wood, (cx, -5.65, 6.2), (0.36, 0.36, 3.6))
    add_box(bm_wood, (0, -5.65, 5.25), (14.6, 0.16, 0.14))
    for bx in range(-66, 68, 6):
        add_box(bm_wood, (bx * 0.1, -5.65, 4.82), (0.12, 0.12, 0.85))

    # 二层三扇百叶木窗
    for wx in (-4.7, 0.0, 4.7):
        add_box(bm_wood, (wx, -4.72, 6.35), (2.4, 0.2, 2.4))
        add_box(bm_glow, (wx, -4.76, 6.35), (1.95, 0.12, 2.05))
        add_box(bm_wood, (wx, -4.82, 6.35), (0.12, 0.1, 2.05))

    # 4. 灰瓦双坡屋顶 + 立体瓦垄 + 闽南燕尾脊 (Z: 8.1 ~ 11.1)
    roof_z = 8.1
    ridge_z = 10.75
    hw = 7.8
    hd = 6.2
    v0 = bm_tile.verts.new((-hw, -hd, roof_z))
    v1 = bm_tile.verts.new((hw, -hd, roof_z))
    v2 = bm_tile.verts.new((hw, hd, roof_z))
    v3 = bm_tile.verts.new((-hw, hd, roof_z))
    vr0 = bm_tile.verts.new((-hw, 0.0, ridge_z))
    vr1 = bm_tile.verts.new((hw, 0.0, ridge_z))
    bm_tile.faces.new((v0, v1, vr1, vr0))
    bm_tile.faces.new((v2, v3, vr0, vr1))
    bm_tile.faces.new((v0, v3, v2, v1))

    # 左右山墙三角改为红砖墙体（更贴近真实闽南古厝）
    gv0 = bm_brick.verts.new((-hw + 0.18, -hd + 0.25, roof_z))
    gv1 = bm_brick.verts.new((-hw + 0.18, hd - 0.25, roof_z))
    gv2 = bm_brick.verts.new((-hw + 0.18, 0.0, ridge_z - 0.05))
    bm_brick.faces.new((gv1, gv0, gv2))
    gv3 = bm_brick.verts.new((hw - 0.18, -hd + 0.25, roof_z))
    gv4 = bm_brick.verts.new((hw - 0.18, hd - 0.25, roof_z))
    gv5 = bm_brick.verts.new((hw - 0.18, 0.0, ridge_z - 0.05))
    bm_brick.faces.new((gv3, gv4, gv5))

    # 铺设立体筒瓦垄
    slope_len = math.hypot(hd, ridge_z - roof_z)
    slope_ang = math.atan2(ridge_z - roof_z, hd)
    for rx in range(-72, 74, 6):
        add_box(bm_tile, (rx * 0.1, -hd * 0.5, (roof_z + ridge_z) * 0.5 + 0.06), (0.16, slope_len, 0.16), (slope_ang, 0.0, 0.0))
        add_box(bm_tile, (rx * 0.1, hd * 0.5, (roof_z + ridge_z) * 0.5 + 0.06), (0.16, slope_len, 0.16), (-slope_ang, 0.0, 0.0))

    # 红砖正脊 + 两端燕尾脊
    add_box(bm_brick, (0, 0, ridge_z + 0.15), (15.8, 0.42, 0.36))
    for dir_x in (-1, 1):
        add_box(bm_brick, (dir_x * 8.15, 0, ridge_z + 0.65), (1.35, 0.34, 0.34), (0.0, math.radians(-dir_x * 38), 0.0))

    create_obj("Qilou_Brick", bm_brick, mat_brick, auto_box_uv=True)
    create_obj("Qilou_Granite", bm_granite, mat_granite)
    create_obj("Qilou_Wood", bm_wood, mat_wood)
    create_obj("Qilou_Tile", bm_tile, mat_tile)
    create_obj("Qilou_Glow", bm_glow, mat_win_glow)
    create_obj("Qilou_Lantern", bm_lantern, mat_lantern)


def render_preview(filename):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 900
    scene.render.resolution_y = 750
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("QilouWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.04, 0.08, 0.16, 1.0)
    bg.inputs[1].default_value = 1.0

    cam_data = bpy.data.cameras.new("QilouCam")
    cam_data.lens = 40
    cam_obj = bpy.data.objects.new("QilouCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((14.0, -20.0, 9.0))
    target = Vector((0.0, 0.0, 4.8))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    sd = bpy.data.lights.new("Sun", type="SUN")
    sd.energy = 2.6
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
    build_west_qilou()
    render_preview("west_qilou_preview.png")

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("西街骑楼 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
