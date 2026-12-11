"""
Blender 5.3.0 精雕脚本：泉州通淮关岳庙
特征：重檐金黄琉璃瓦 + 翠绿琉璃剪边 + 朱红大门 + 庙前大金香炉与红灯笼矩阵
"""
import math
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/guanyue-temple.glb"))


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


def add_box(name, loc, size, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def build_guanyue():
    stone = make_mat("Granite", (0.62, 0.60, 0.58), roughness=0.88)
    crimson = make_mat("TempleCrimson", (0.76, 0.11, 0.11), roughness=0.55)
    gold_tile = make_mat("GoldGlazeTile", (0.90, 0.68, 0.14), roughness=0.32, metallic=0.25)
    green_trim = make_mat("GreenGlazeTrim", (0.10, 0.52, 0.30), roughness=0.38, metallic=0.18)
    lantern_glow = make_mat("LanternGlow", (1.0, 0.25, 0.10), roughness=0.3, emission=(1.0, 0.30, 0.12), emission_strength=2.6)
    warm_glow = make_mat("TempleGlow", (1.0, 0.80, 0.36), roughness=0.3, emission=(1.0, 0.80, 0.36), emission_strength=2.0)

    # 台基
    add_box("Plaza", (0, 0, 0.3), (26, 28, 0.6), stone)
    # 主殿红墙殿身
    add_box("MainBody", (0, 2.0, 4.0), (20, 14, 6.8), crimson)
    # 发光大门与两侧窗格
    add_box("DoorGlow", (0, -5.05, 2.8), (6.5, 0.2, 4.2), warm_glow)
    for sx in (-6.5, 6.5):
        add_box(f"WinGlow_{sx}", (sx, -5.05, 3.3), (2.6, 0.2, 2.4), warm_glow)

    # 重檐下层屋顶（绿琉璃瓦）
    add_box("LowerRoofF", (0, -1.8, 7.6), (23.6, 9.2, 0.5), green_trim, (math.radians(22), 0, 0))
    add_box("LowerRoofB", (0, 5.8, 7.6), (23.6, 9.2, 0.5), green_trim, (math.radians(-22), 0, 0))

    # 二层楼阁收分
    add_box("UpperBody", (0, 2.0, 9.4), (15.5, 9.5, 3.0), crimson)
    # 上层金黄琉璃瓦重檐大顶
    add_box("UpperRoofF", (0, -0.8, 11.4), (19.0, 7.0, 0.5), gold_tile, (math.radians(24), 0, 0))
    add_box("UpperRoofB", (0, 4.8, 11.4), (19.0, 7.0, 0.5), gold_tile, (math.radians(-24), 0, 0))
    add_box("TopRidge", (0, 2.0, 12.8), (19.6, 0.65, 0.75), gold_tile)
    for side in (-1, 1):
        add_box(f"Swallow_{side}", (side * 10.6, 2.0, 13.7), (2.4, 0.45, 0.45), gold_tile, (0, math.radians(-side * 32), 0))

    # 前埕大金香炉与成排红灯笼
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.4, depth=2.0, location=(0, -9.2, 1.6))
    censer = bpy.context.active_object
    censer.data.materials.append(gold_tile)
    for lx in (-8.5, -5.5, -2.5, 2.5, 5.5, 8.5):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.55, location=(lx, -6.2, 5.6))
        lamp = bpy.context.active_object
        lamp.data.materials.append(lantern_glow)


def main():
    clear_scene()
    build_guanyue()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("关岳庙 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
