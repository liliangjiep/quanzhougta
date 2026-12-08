"""
Blender 5.3.0 无头脚本（分面正交 UV 映射版）：
避免 3/4 斜视图直接投影造成的上下颠倒与斜拉变形，
将 quanzhou_qilou_3d_ref.png 的「正面骑楼 / 灰瓦屋顶 / 红砖侧墙」分别精准映射到对应 3D 结构面上，
并导出内嵌贴图的 public/models/qilou.glb。
"""
import os
import bpy
import bmesh
from mathutils import Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
IMG_PATH = os.path.abspath(
    os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output/quanzhou_qilou_3d_ref.png")
)
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/qilou.glb"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_box(bm, cx, cy, cz, sx, sy, sz):
    m = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)


def build_qilou_mesh():
    mesh = bpy.data.meshes.new("MinnanQilouMesh")
    obj = bpy.data.objects.new("MinnanQilou", mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()

    # 台基 (Z: 0 ~ 0.45)
    add_box(bm, 0.0, 0.0, 0.225, 15.8, 10.6, 0.45)
    # 主体建筑外框（X: -7.6..7.6, Y: -5.0..5.0, Z: 0.45..8.35）
    # 一层退进内墙 (Y: -3.2..5.0, Z: 0.45..4.35)
    add_box(bm, 0.0, 0.9, 2.4, 15.2, 8.2, 3.9)
    # 一层 4 根骑楼柱
    for px in (-7.25, -2.4, 2.4, 7.25):
        add_box(bm, px, -4.75, 2.4, 0.68, 0.68, 3.9)
    add_box(bm, 0.0, -4.75, 4.15, 15.4, 0.65, 0.6)

    # 二层主体 (Y: -5.0..5.0, Z: 4.35..8.35)
    add_box(bm, 0.0, 0.0, 6.35, 15.4, 10.0, 4.0)

    # 双坡屋顶
    roof_base_z = 8.35
    ridge_z = 11.15
    half_w = 8.1
    half_d = 5.65

    v_fl = bm.verts.new((-half_w, -half_d, roof_base_z))
    v_fr = bm.verts.new((half_w, -half_d, roof_base_z))
    v_bl = bm.verts.new((-half_w, half_d, roof_base_z))
    v_br = bm.verts.new((half_w, half_d, roof_base_z))
    v_rl = bm.verts.new((-half_w, 0.0, ridge_z))
    v_rr = bm.verts.new((half_w, 0.0, ridge_z))

    bm.faces.new((v_fl, v_fr, v_rr, v_rl))
    bm.faces.new((v_br, v_bl, v_rl, v_rr))
    bm.faces.new((v_bl, v_fl, v_rl))
    bm.faces.new((v_fr, v_br, v_rr))
    bm.faces.new((v_fl, v_bl, v_br, v_fr))

    # 正脊与燕尾脊
    add_box(bm, 0.0, 0.0, ridge_z + 0.14, 16.4, 0.38, 0.32)
    for sx in (-1.0, 1.0):
        add_box(bm, sx * 8.4, 0.0, ridge_z + 0.5, 0.85, 0.32, 0.85)

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    return obj


def clamp01(val):
    return max(0.0, min(1.0, val))


def apply_clean_uv_mapping(obj):
    if not os.path.exists(IMG_PATH):
        raise FileNotFoundError(f"找不到贴图文件: {IMG_PATH}")

    img = bpy.data.images.load(IMG_PATH)

    mat = bpy.data.materials.new("MinnanQilou_Mat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "EXTEND"
    bsdf.inputs["Roughness"].default_value = 0.84
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.append(mat)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()

    for face in bm.faces:
        n = face.normal
        # 1. 屋顶斜坡面（法线明显朝上且非水平底面）-> 映射到图内灰瓦屋顶纹理区
        if abs(n.z) > 0.35 and n.z > 0 and max(v.co.z for v in face.verts) > 8.4:
            for loop in face.loops:
                co = loop.vert.co
                tx = clamp01((co.x + 8.1) / 16.2)
                tz = clamp01((co.z - 8.35) / (11.15 - 8.35))
                u = 0.14 + tx * (0.68 - 0.14)
                v = 0.56 + tz * (0.76 - 0.56)
                loop[uv_layer].uv = (u, v)
        # 2. 正面 / 背面朝向墙体 (|n.y| > |n.x|) -> 映射到正面骑楼与二层木窗区
        elif abs(n.y) >= abs(n.x) and abs(n.y) > 0.5:
            for loop in face.loops:
                co = loop.vert.co
                tx = clamp01((co.x + 7.7) / 15.4)
                tz = clamp01(co.z / 8.35)
                u = 0.08 + tx * (0.68 - 0.08)
                v = 0.09 + tz * (0.55 - 0.09)
                loop[uv_layer].uv = (u, v)
        # 3. 左右山墙 (|n.x| > 0.5) -> 映射到右侧红砖带窗山墙区
        elif abs(n.x) > 0.5:
            for loop in face.loops:
                co = loop.vert.co
                ty = clamp01((co.y + 5.2) / 10.4)
                tz = clamp01(co.z / 8.35)
                u = 0.77 + ty * (0.94 - 0.77)
                v = 0.11 + tz * (0.56 - 0.11)
                loop[uv_layer].uv = (u, v)
        # 4. 其余底面/柱脚/屋脊 -> 映射到干净石基/红砖色块
        else:
            for loop in face.loops:
                loop[uv_layer].uv = (0.83, 0.42)

    bm.to_mesh(obj.data)
    bm.free()


def main():
    clear_scene()
    obj = build_qilou_mesh()
    apply_clean_uv_mapping(obj)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_image_format="AUTO",
        use_selection=False,
    )
    print("已重新导出分面正交 UV 骑楼模型:", OUT_GLB)


if __name__ == "__main__":
    main()
