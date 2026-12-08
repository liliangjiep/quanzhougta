"""
Blender 5.3.0 精雕脚本：泉州开元寺镇国塔（东塔，总高约 48.2m）
包含：八角须弥座 + 镂空石栏杆 + 5层八角倚柱 + 四正门拱龛/四斜面雕龛 +
      逐层斗拱与平座小栏杆 + 带立体瓦垄与翼角翘尖的八角飞檐 + 七重相轮铜葫芦塔刹
同时渲染日间与夜景自检图，并导出 public/models/east-pagoda.glb
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/east-pagoda.glb"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_granite_texture():
    """在 Blender 内直接生成带条石接缝与风化斑驳的花岗岩贴图"""
    size = 512
    img = bpy.data.images.new("PagodaGraniteTex", width=size, height=size)
    pixels = [0.0] * (size * size * 4)
    row_h = size // 12
    col_w = size // 6
    for y in range(size):
        r_idx = y // row_h
        offset = (r_idx % 2) * (col_w // 2)
        in_row_seam = (y % row_h) < 2
        for x in range(size):
            c_idx = (x + offset) // col_w
            in_col_seam = ((x + offset) % col_w) < 2
            # 伪随机风化噪点
            n = ((x * 73856093 ^ y * 19349663 ^ r_idx * 83492791) & 0xFF) / 255.0
            block_var = (((r_idx * 17 + c_idx * 31) % 15) - 7) * 0.008
            if in_row_seam or in_col_seam:
                base = 0.42 + n * 0.06
            else:
                base = 0.66 + block_var + (n - 0.5) * 0.09
            idx = (y * size + x) * 4
            pixels[idx] = base * 1.02
            pixels[idx + 1] = base * 0.98
            pixels[idx + 2] = base * 0.90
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


def add_cylinder_bm(bm, radius_bottom, radius_top, height, segs, center_z, rot_z=0.0):
    m = Matrix.Translation((0.0, 0.0, center_z)) @ Matrix.Rotation(rot_z, 4, "Z")
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=height,
        matrix=m,
    )


def add_box_bm(bm, pos, size, rot_euler=(0.0, 0.0, 0.0)):
    rot_m = (
        Matrix.Rotation(rot_euler[2], 4, "Z")
        @ Matrix.Rotation(rot_euler[1], 4, "Y")
        @ Matrix.Rotation(rot_euler[0], 4, "X")
    )
    m = Matrix.Translation(pos) @ rot_m @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def add_octagonal_railing(bm, radius, base_z, height=0.85):
    """在指定八角半径上建一圈镂空石栏杆 + 望柱"""
    for side in range(8):
        a0 = side * (math.pi / 4.0) + math.pi / 8.0
        a1 = (side + 1) * (math.pi / 4.0) + math.pi / 8.0
        p0 = Vector((math.cos(a0) * radius, math.sin(a0) * radius, base_z))
        p1 = Vector((math.cos(a1) * radius, math.sin(a1) * radius, base_z))
        edge = p1 - p0
        length = edge.length
        mid = (p0 + p1) * 0.5
        ang = math.atan2(edge.y, edge.x)

        # 上下双横栏
        for rz in (height * 0.35, height * 0.82):
            add_box_bm(
                bm,
                (mid.x, mid.y, base_z + rz),
                (length, 0.14, 0.12),
                (0.0, 0.0, ang),
            )
        # 转角望柱 + 中间立柱
        for t in (0.0, 0.33, 0.66):
            pt = p0.lerp(p1, t)
            add_box_bm(bm, (pt.x, pt.y, base_z + height * 0.52), (0.2, 0.2, height * 1.05))
            # 望柱莲花头
            add_box_bm(bm, (pt.x, pt.y, base_z + height * 1.12), (0.24, 0.24, 0.16))


def create_part_object(name, bm, mat, auto_box_uv=False):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    if auto_box_uv:
        uv_layer = bm.loops.layers.uv.verify()
        for face in bm.faces:
            n = face.normal
            for loop in face.loops:
                co = loop.vert.co
                if abs(n.z) > 0.7:
                    loop[uv_layer].uv = (co.x * 0.18, co.y * 0.18)
                elif abs(n.x) > abs(n.y):
                    loop[uv_layer].uv = (co.y * 0.18, co.z * 0.18)
                else:
                    loop[uv_layer].uv = (co.x * 0.18, co.z * 0.18)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_east_pagoda():
    granite_img = make_granite_texture()
    # 花岗岩主石材（带条石风化贴图）、深青石檐瓦、内龛暖金灯、古铜金塔刹
    mat_granite = make_mat("GraniteBody", (0.72, 0.68, 0.62), roughness=0.86, image=granite_img)
    mat_eave = make_mat("DarkStoneEave", (0.30, 0.32, 0.35), roughness=0.80)
    mat_niche = make_mat(
        "WarmNicheGlow",
        (0.28, 0.16, 0.08),
        roughness=0.85,
        emission=(1.0, 0.62, 0.22),
        emission_strength=1.5,
    )
    mat_gold = make_mat("BronzeSpire", (0.85, 0.64, 0.22), roughness=0.28, metallic=0.88)

    bm_body = bmesh.new()
    bm_eave = bmesh.new()
    bm_niche = bmesh.new()
    bm_gold = bmesh.new()

    # =====================================================
    # 1. 八角须弥座台基 (Z: 0 ~ 3.2m)
    # =====================================================
    add_cylinder_bm(bm_body, 9.2, 8.9, 0.9, 8, 0.45, math.pi / 8.0)
    add_cylinder_bm(bm_body, 7.8, 7.8, 1.3, 8, 1.55, math.pi / 8.0)
    add_cylinder_bm(bm_eave, 8.6, 8.8, 0.55, 8, 2.47, math.pi / 8.0)
    # 台基转角8根力士石柱
    for side in range(8):
        ang = side * (math.pi / 4.0) + math.pi / 8.0
        add_box_bm(
            bm_eave,
            (math.cos(ang) * 7.85, math.sin(ang) * 7.85, 1.55),
            (0.55, 0.55, 1.35),
            (0.0, 0.0, ang),
        )
    add_octagonal_railing(bm_body, 8.2, 2.75, height=0.9)

    # =====================================================
    # 2. 五层八角楼阁式塔身 (Z: 2.75 ~ 39.2m)
    # =====================================================
    layer_heights = [7.1, 6.4, 5.7, 5.1, 4.5]
    layer_radii = [6.3, 5.65, 5.05, 4.5, 3.95]
    cur_z = 2.75

    for idx in range(5):
        h = layer_heights[idx]
        r = layer_radii[idx]

        # 2.1 塔壁主体（微收分）
        add_cylinder_bm(bm_body, r, r * 0.96, h, 8, cur_z + h * 0.5, math.pi / 8.0)

        # 2.2 八角倚柱（8根垂直圆柱贴在角上）
        for side in range(8):
            ang = side * (math.pi / 4.0) + math.pi / 8.0
            cx = math.cos(ang) * (r * 0.98)
            cy = math.sin(ang) * (r * 0.98)
            m = Matrix.Translation((cx, cy, cur_z + h * 0.5))
            bmesh.ops.create_cone(
                bm_body,
                cap_ends=True,
                segments=10,
                radius1=0.32,
                radius2=0.29,
                depth=h,
                matrix=m,
            )

        # 2.3 八面门龛（4正门深龛发光 + 4斜面浮雕假门框）
        apothem = r * math.cos(math.pi / 8.0)
        for side in range(8):
            ang = side * (math.pi / 4.0)
            nx = math.cos(ang)
            ny = math.sin(ang)
            is_main_door = (side % 2 == 0)

            door_w = r * (0.36 if is_main_door else 0.28)
            door_h = h * (0.58 if is_main_door else 0.48)
            door_z = cur_z + door_h * 0.5 + 0.35

            # 门框两侧石柱与加厚门额
            tangent_x = -ny
            tangent_y = nx
            for s in (-1, 1):
                px = nx * (apothem + 0.14) + tangent_x * (s * door_w * 0.56)
                py = ny * (apothem + 0.14) + tangent_y * (s * door_w * 0.56)
                add_box_bm(bm_eave, (px, py, door_z), (0.36, 0.30, door_h), (0.0, 0.0, ang))
            # 门额横梁与拱顶
            add_box_bm(
                bm_eave,
                (nx * (apothem + 0.18), ny * (apothem + 0.18), cur_z + door_h + 0.45),
                (0.45, door_w * 1.42, 0.34),
                (0.0, 0.0, ang),
            )
            # 门龛内衬 + 前方竖向格栅门扇
            target_bm = bm_niche if is_main_door else bm_eave
            add_box_bm(
                target_bm,
                (nx * (apothem + 0.01), ny * (apothem + 0.01), door_z),
                (0.14, door_w * 0.88, door_h * 0.90),
                (0.0, 0.0, ang),
            )
            if is_main_door:
                for bar_t in (-0.28, 0.0, 0.28):
                    bx = nx * (apothem + 0.12) + tangent_x * (bar_t * door_w)
                    by = ny * (apothem + 0.12) + tangent_y * (bar_t * door_w)
                    add_box_bm(bm_eave, (bx, by, door_z), (0.12, 0.12, door_h * 0.88), (0.0, 0.0, ang))

        # 2.4 塔壁顶部一圈斗拱挑块 (24组)
        corbel_z = cur_z + h - 0.2
        for k in range(24):
            ang = k * (math.pi * 2.0 / 24.0)
            dist = apothem + 0.25
            add_box_bm(
                bm_eave,
                (math.cos(ang) * dist, math.sin(ang) * dist, corbel_z),
                (0.65, 0.32, 0.38),
                (0.0, 0.0, ang),
            )

        # 2.5 八角飞檐（八面坡檐 + 立体筒瓦垄 + 8个高翘翼角）
        eave_z = cur_z + h + 0.35
        eave_r_in = r * 0.95
        eave_r_out = r * 1.36
        eave_h = 1.25

        for side in range(8):
            a0 = side * (math.pi / 4.0) + math.pi / 8.0
            a1 = (side + 1) * (math.pi / 4.0) + math.pi / 8.0

            p0_in = Vector((math.cos(a0) * eave_r_in, math.sin(a0) * eave_r_in, eave_z + eave_h))
            p1_in = Vector((math.cos(a1) * eave_r_in, math.sin(a1) * eave_r_in, eave_z + eave_h))
            p0_out = Vector((math.cos(a0) * eave_r_out, math.sin(a0) * eave_r_out, eave_z))
            p1_out = Vector((math.cos(a1) * eave_r_out, math.sin(a1) * eave_r_out, eave_z))

            # 屋檐上表面与下厚底面（加厚 0.22m 实体，仰视不透底）
            thick = Vector((0.0, 0.0, -0.22))
            v0 = bm_eave.verts.new(p0_in)
            v1 = bm_eave.verts.new(p1_in)
            v2 = bm_eave.verts.new(p1_out)
            v3 = bm_eave.verts.new(p0_out)
            b0 = bm_eave.verts.new(p0_in + thick)
            b1 = bm_eave.verts.new(p1_in + thick)
            b2 = bm_eave.verts.new(p1_out + thick)
            b3 = bm_eave.verts.new(p0_out + thick)
            bm_eave.faces.new((v0, v3, v2, v1))
            bm_eave.faces.new((b0, b1, b2, b3))
            bm_eave.faces.new((v3, b3, b2, v2))

            # 铺 4 条立体瓦垄脊线
            for t in (0.2, 0.4, 0.6, 0.8):
                top_pt = p0_in.lerp(p1_in, t)
                bot_pt = p0_out.lerp(p1_out, t)
                mid_pt = (top_pt + bot_pt) * 0.5 + Vector((0, 0, 0.08))
                vec = bot_pt - top_pt
                slope_ang = math.atan2(-vec.z, math.hypot(vec.x, vec.y))
                yaw = math.atan2(vec.y, vec.x)
                add_box_bm(
                    bm_eave,
                    mid_pt,
                    (vec.length, 0.14, 0.16),
                    (0.0, slope_ang, yaw),
                )

            # 8 个角脊与高高翘起的翼角
            wing_dir = Vector((math.cos(a0), math.sin(a0), 0.0))
            ridge_mid = (p0_in + p0_out) * 0.5 + Vector((0, 0, 0.12))
            r_vec = p0_out - p0_in
            add_box_bm(
                bm_eave,
                ridge_mid,
                (r_vec.length, 0.24, 0.24),
                (0.0, math.atan2(-r_vec.z, math.hypot(r_vec.x, r_vec.y)), a0),
            )
            # 翘角尖端（向上扬起 28 度）
            horn_pos = p0_out + wing_dir * 0.35 + Vector((0, 0, 0.28))
            add_box_bm(
                bm_eave,
                horn_pos,
                (0.95, 0.22, 0.22),
                (0.0, math.radians(-28), a0),
            )

        # 2.6 每层檐上平座石栏杆（前4层都有）
        if idx < 4:
            next_r = layer_radii[idx + 1]
            add_octagonal_railing(bm_body, next_r + 0.62, eave_z + eave_h, height=0.72)

        cur_z += h + 1.1

    # =====================================================
    # 3. 攒尖顶 + 七重相轮铜葫芦塔刹 (Z: 39.2 ~ 48.2m)
    # =====================================================
    top_r = layer_radii[-1] * 0.92
    roof_h = 3.2
    add_cylinder_bm(bm_eave, top_r, 0.35, roof_h, 8, cur_z + roof_h * 0.5, math.pi / 8.0)

    spire_base_z = cur_z + roof_h
    # 露盘
    add_cylinder_bm(bm_gold, 1.35, 1.15, 0.55, 12, spire_base_z + 0.25)
    # 中心刹柱
    add_cylinder_bm(bm_gold, 0.28, 0.14, 5.4, 12, spire_base_z + 2.8)
    # 七重相轮
    for i in range(7):
        ring_z = spire_base_z + 0.9 + i * 0.42
        ring_r = 0.95 - i * 0.08
        add_cylinder_bm(bm_gold, ring_r, ring_r * 0.92, 0.16, 16, ring_z)
    # 顶部铜葫芦宝珠
    m_gourd = Matrix.Translation((0.0, 0.0, spire_base_z + 4.4))
    bmesh.ops.create_uvsphere(bm_gold, u_segments=16, v_segments=12, radius=0.58, matrix=m_gourd)
    m_tip = Matrix.Translation((0.0, 0.0, spire_base_z + 5.15))
    bmesh.ops.create_uvsphere(bm_gold, u_segments=14, v_segments=10, radius=0.35, matrix=m_tip)

    create_part_object("Pagoda_GraniteBody", bm_body, mat_granite, auto_box_uv=True)
    create_part_object("Pagoda_StoneEaves", bm_eave, mat_eave)
    create_part_object("Pagoda_WarmNiches", bm_niche, mat_niche)
    create_part_object("Pagoda_BronzeSpire", bm_gold, mat_gold)


def render_preview(filename, is_night=False):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 1100
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if is_night:
        bg.inputs[0].default_value = (0.02, 0.04, 0.10, 1.0)
        bg.inputs[1].default_value = 0.8
    else:
        bg.inputs[0].default_value = (0.58, 0.72, 0.86, 1.0)
        bg.inputs[1].default_value = 1.2

    # 摄像机
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_pos = Vector((42.0, -48.0, 26.0))
    target = Vector((0.0, 23.0, 22.0))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    # 灯光
    lights = []
    if is_night:
        for lx, ly, lz in ((16, -18, 8), (-16, -18, 8), (0, 22, 18)):
            ld = bpy.data.lights.new("Spot", type="POINT")
            ld.energy = 14000.0
            ld.color = (1.0, 0.72, 0.38)
            lo = bpy.data.objects.new("Spot", ld)
            lo.location = (lx, ly, lz)
            bpy.context.collection.objects.link(lo)
            lights.append(lo)
    else:
        sd = bpy.data.lights.new("Sun", type="SUN")
        sd.energy = 3.2
        so = bpy.data.objects.new("Sun", sd)
        so.rotation_euler = (math.radians(48), math.radians(15), math.radians(32))
        bpy.context.collection.objects.link(so)
        lights.append(so)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)

    # 清理临时相机灯光，避免混入 GLB
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    for l in lights:
        bpy.data.objects.remove(l, do_unlink=True)


def main():
    clear_scene()
    build_east_pagoda()

    render_preview("east_pagoda_day.png", is_night=False)
    render_preview("east_pagoda_night.png", is_night=True)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=False,
    )
    print("东塔 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
