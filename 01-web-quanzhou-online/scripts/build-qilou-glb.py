"""
Blender 5.3.0 无头脚本：
构建带骑楼柱廊、双坡屋顶与燕尾脊的 3D 闽南骑楼，
将 toapi 生成的 quanzhou_qilou_3d_ref.png 通过相机视角 UV 投影贴合到模型上，
背面与后坡使用图内红砖/灰瓦区域无缝平铺，最终导出内嵌贴图的 public/models/qilou.glb。
"""
import math
import os
import bpy
import bmesh
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
IMG_PATH = os.path.abspath(
    os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output/quanzhou_qilou_3d_ref.png")
)
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/qilou.glb"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_camera_for_projection():
    cam_data = bpy.data.cameras.new("ProjCam")
    cam_data.lens = 90
    cam_obj = bpy.data.objects.new("ProjCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)

    # 匹配 quanzhou_qilou_3d_ref.png 的 3/4 视角（建筑正面朝 -Y，右侧朝 +X）
    cam_pos = Vector((19.5, -27.5, 11.5))
    target = Vector((0.3, 0.0, 4.9))
    direction = target - cam_pos
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return cam_obj


def add_box(bm, cx, cy, cz, sx, sy, sz):
    mat = (
        math.Matrix.Translation((cx, cy, cz))
        if hasattr(math, "Matrix")
        else None
    )
    from mathutils import Matrix

    m = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def build_qilou_mesh():
    mesh = bpy.data.meshes.new("MinnanQilouMesh")
    obj = bpy.data.objects.new("MinnanQilou", mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()

    # 总尺寸约：面宽 X = 15.6m (-7.8..7.8), 进深 Y = 10.4m (-5.2..5.2), 檐口高 Z = 8.4m
    # 1. 台基 (Z: 0 ~ 0.45)
    add_box(bm, 0.0, 0.0, 0.225, 15.8, 10.6, 0.45)

    # 2. 一层退进内墙体 (Y: -3.2 ~ 5.2, Z: 0.45 ~ 4.35) —— 留出前方 2m 真实骑楼走廊凹槽
    add_box(bm, 0.0, 1.0, 2.4, 15.2, 8.4, 3.9)

    # 3. 一层前排 4 根柱子 (Y = -4.85, X = -7.25, -2.4, 2.4, 7.25)
    for px in (-7.25, -2.4, 2.4, 7.25):
        add_box(bm, px, -4.85, 2.4, 0.68, 0.68, 3.9)
    # 柱间过梁
    add_box(bm, 0.0, -4.85, 4.15, 15.4, 0.65, 0.6)

    # 4. 二层主体（覆盖骑楼上方 Y: -5.2 ~ 5.2, Z: 4.35 ~ 8.35）
    #    前排做轻微走廊凹进以呼应二层阳台
    add_box(bm, 0.0, 0.5, 6.35, 15.4, 9.4, 4.0)
    # 二层前排栏杆柱与阳台底板
    add_box(bm, 0.0, -4.7, 4.5, 15.5, 1.1, 0.3)
    add_box(bm, 0.0, -5.05, 5.15, 15.5, 0.25, 1.0)
    for px in (-7.25, -2.4, 2.4, 7.25):
        add_box(bm, px, -5.05, 6.4, 0.55, 0.45, 3.8)

    # 5. 双坡屋顶 + 山墙（用棱柱顶点构建）
    roof_base_z = 8.35
    ridge_z = 11.05
    half_w = 8.05
    half_d = 5.65

    v_fl = bm.verts.new((-half_w, -half_d, roof_base_z))
    v_fr = bm.verts.new((half_w, -half_d, roof_base_z))
    v_bl = bm.verts.new((-half_w, half_d, roof_base_z))
    v_br = bm.verts.new((half_w, half_d, roof_base_z))
    v_rl = bm.verts.new((-half_w, 0.0, ridge_z))
    v_rr = bm.verts.new((half_w, 0.0, ridge_z))

    bm.faces.new((v_fl, v_fr, v_rr, v_rl))  # 前坡
    bm.faces.new((v_br, v_bl, v_rl, v_rr))  # 后坡
    bm.faces.new((v_bl, v_fl, v_rl))        # 左山墙三角
    bm.faces.new((v_fr, v_br, v_rr))        # 右山墙三角
    bm.faces.new((v_fl, v_bl, v_br, v_fr))  # 屋顶底面

    # 6. 正脊与两端燕尾脊
    add_box(bm, 0.0, 0.0, ridge_z + 0.15, 16.3, 0.42, 0.35)
    for sx in (-1.0, 1.0):
        add_box(bm, sx * 8.35, 0.0, ridge_z + 0.55, 0.9, 0.36, 0.9)

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    return obj


def setup_materials_and_uv(obj, cam_obj):
    if not os.path.exists(IMG_PATH):
        raise FileNotFoundError(f"找不到贴图文件: {IMG_PATH}")

    img = bpy.data.images.load(IMG_PATH)

    # 材质 0：正面/右侧 3/4 相机投影写实贴图
    mat_front = bpy.data.materials.new("MinnanQilou_FrontProj")
    mat_front.use_nodes = True
    nt0 = mat_front.node_tree
    bsdf0 = nt0.nodes.get("Principled BSDF")
    tex0 = nt0.nodes.new("ShaderNodeTexImage")
    tex0.image = img
    tex0.extension = "EXTEND"
    bsdf0.inputs["Roughness"].default_value = 0.82
    nt0.links.new(tex0.outputs["Color"], bsdf0.inputs["Base Color"])

    # 材质 1：背面/左侧红砖区域贴图
    mat_back = bpy.data.materials.new("MinnanQilou_BackBrick")
    mat_back.use_nodes = True
    nt1 = mat_back.node_tree
    bsdf1 = nt1.nodes.get("Principled BSDF")
    tex1 = nt1.nodes.new("ShaderNodeTexImage")
    tex1.image = img
    tex1.extension = "REPEAT"
    bsdf1.inputs["Roughness"].default_value = 0.88
    nt1.links.new(tex1.outputs["Color"], bsdf1.inputs["Base Color"])

    obj.data.materials.append(mat_front)
    obj.data.materials.append(mat_back)

    # 计算建筑所有顶点在相机中的投影边界，将其对齐到图片主体区域
    scene = bpy.context.scene
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()

    cam_dir = (Vector((0.3, 0.0, 4.9)) - cam_obj.location).normalized()

    u_min, u_max = 1e9, -1e9
    v_min, v_max = 1e9, -1e9
    proj_cache = {}
    for v in bm.verts:
        co_cam = world_to_camera_view(scene, cam_obj, obj.matrix_world @ v.co)
        proj_cache[v.index] = (co_cam.x, co_cam.y)
        u_min = min(u_min, co_cam.x)
        u_max = max(u_max, co_cam.x)
        v_min = min(v_min, co_cam.y)
        v_max = max(v_max, co_cam.y)

    u_span = max(u_max - u_min, 1e-5)
    v_span = max(v_max - v_min, 1e-5)

    # 图片中建筑主体占据的 UV 矩形范围
    img_u0, img_u1 = 0.025, 0.972
    img_v0, img_v1 = 0.06, 0.96

    for face in bm.faces:
        # 朝向相机的面使用相机投影，背向相机的面使用红砖局部贴图
        facing = face.normal.dot(-cam_dir) > -0.05
        face.material_index = 0 if facing else 1
        for loop in face.loops:
            if facing:
                cu, cv = proj_cache[loop.vert.index]
                nu = img_u0 + ((cu - u_min) / u_span) * (img_u1 - img_u0)
                nv = img_v0 + ((cv - v_min) / v_span) * (img_v1 - img_v0)
                loop[uv_layer].uv = (nu, nv)
            else:
                # 映射到右侧山墙干净红砖小块 (u: 0.81..0.90, v: 0.36..0.52)
                co = loop.vert.co
                bx = (co.x + co.y) * 0.08
                bz = co.z * 0.08
                loop[uv_layer].uv = (0.81 + (bx % 1.0) * 0.09, 0.36 + (bz % 1.0) * 0.16)

    bm.to_mesh(obj.data)
    bm.free()


def main():
    clear_scene()
    cam_obj = create_camera_for_projection()
    obj = build_qilou_mesh()
    setup_materials_and_uv(obj, cam_obj)

    # 移除辅助相机，只导出建筑模型
    bpy.data.objects.remove(cam_obj, do_unlink=True)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_image_format="AUTO",
        use_selection=False,
    )
    print("已导出写实骑楼模型:", OUT_GLB)


if __name__ == "__main__":
    main()
