"""
Blender 5.3.0 精雕脚本：
1. 复古中式路灯 (street-lamp.glb)
2. 泉州大榕树 (banyan-tree.glb)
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


def create_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_street_lamp():
    mat_iron = make_mat("LampIron", (0.12, 0.14, 0.17), roughness=0.45, metallic=0.7)
    mat_glow = make_mat("LampGlow", (1.0, 0.92, 0.72), emission=(1.0, 0.78, 0.35), emission_strength=2.2)

    bm_iron = bmesh.new()
    bm_glow = bmesh.new()

    # 底座 + 灯杆 + 挑臂
    bmesh.ops.create_cone(bm_iron, cap_ends=True, segments=8, radius1=0.28, radius2=0.18, depth=0.65, matrix=Matrix.Translation((0, 0, 0.325)))
    bmesh.ops.create_cone(bm_iron, cap_ends=True, segments=10, radius1=0.10, radius2=0.07, depth=4.4, matrix=Matrix.Translation((0, 0, 2.5)))
    bmesh.ops.create_cube(bm_iron, size=1.0, matrix=Matrix.Translation((0, -0.45, 4.65)) @ Matrix.Diagonal((0.1, 1.0, 0.1, 1.0)))
    # 灯笼罩顶
    bmesh.ops.create_cone(bm_iron, cap_ends=True, segments=6, radius1=0.35, radius2=0.05, depth=0.24, matrix=Matrix.Translation((0, -0.88, 4.52)))
    # 发光灯芯
    bmesh.ops.create_uvsphere(bm_glow, u_segments=10, v_segments=8, radius=0.22, matrix=Matrix.Translation((0, -0.88, 4.25)))

    create_obj("StreetLamp_Iron", bm_iron, mat_iron)
    create_obj("StreetLamp_Glow", bm_glow, mat_glow)


def build_banyan_tree():
    mat_bark = make_mat("BanyanBark", (0.32, 0.22, 0.15), roughness=0.92)
    mat_leaf = make_mat("BanyanLeaf", (0.16, 0.42, 0.22), roughness=0.78)

    bm_bark = bmesh.new()
    bm_leaf = bmesh.new()

    # 主干 + 三根分枝 + 气根
    bmesh.ops.create_cone(bm_bark, cap_ends=True, segments=10, radius1=0.45, radius2=0.28, depth=2.8, matrix=Matrix.Translation((0, 0, 1.4)))
    for ang, tilt in ((0.0, 0.45), (2.1, 0.48), (4.2, 0.42)):
        m_br = Matrix.Translation((math.cos(ang) * 0.5, math.sin(ang) * 0.5, 2.8)) @ Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(tilt, 4, "Y")
        bmesh.ops.create_cone(bm_bark, cap_ends=True, segments=8, radius1=0.18, radius2=0.10, depth=1.6, matrix=m_br)

    # 层叠宽大榕树冠
    crowns = [
        ((0.0, 0.0, 4.2), 2.1),
        ((1.2, 0.7, 3.8), 1.55),
        ((-1.1, 0.8, 3.7), 1.6),
        ((0.2, -1.2, 3.9), 1.5),
    ]
    for pos, rad in crowns:
        m = Matrix.Translation(pos) @ Matrix.Diagonal((1.15, 1.15, 0.78, 1.0))
        bmesh.ops.create_icosphere(bm_leaf, subdivisions=2, radius=rad, matrix=m)

    create_obj("Banyan_Bark", bm_bark, mat_bark)
    create_obj("Banyan_Leaf", bm_leaf, mat_leaf)


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)
    clear_scene()
    build_street_lamp()
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "street-lamp.glb"), export_format="GLB", use_selection=False)

    clear_scene()
    build_banyan_tree()
    bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS_DIR, "banyan-tree.glb"), export_format="GLB", use_selection=False)
    print("路灯与榕树 GLB 导出完成")


if __name__ == "__main__":
    main()
