"""
Blender 5.3.0 精雕脚本：泉州天后宫（闽南妈祖祖庙）
特征：三进红砖殿宇 + 夸张双翘燕尾脊 + 朱红廊柱 + 山门牌楼 + 石埕台阶
"""
import math
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/tianhou-palace.glb"))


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


def add_cyl(name, loc, r, depth, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=r, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def build_minnan_hall(prefix, center_y, width, depth, base_z, wall_h, red_wall, red_pillar, roof_mat, ridge_mat, glow_mat):
    # 台基
    add_box(f"{prefix}_Platform", (0, center_y, base_z + 0.4), (width + 2.4, depth + 2.4, 0.8), make_mat(f"{prefix}_Stone", (0.68, 0.66, 0.62)))
    # 殿身红砖墙
    add_box(f"{prefix}_Body", (0, center_y, base_z + 0.8 + wall_h * 0.5), (width, depth, wall_h), red_wall)
    # 发光窗格/正门
    add_box(f"{prefix}_GlowDoor", (0, center_y - depth * 0.5 - 0.05, base_z + 2.5), (width * 0.42, 0.2, wall_h * 0.55), glow_mat)
    # 前廊朱红圆柱
    for cx in (-width * 0.42, -width * 0.2, width * 0.2, width * 0.42):
        add_cyl(f"{prefix}_Col_{cx}", (cx, center_y - depth * 0.5 - 1.1, base_z + 0.8 + wall_h * 0.5), 0.26, wall_h, red_pillar)
    # 双坡闽南屋顶
    roof_z = base_z + 0.8 + wall_h + 1.1
    slope_w = width + 2.6
    slope_d = depth * 0.62 + 1.8
    add_box(f"{prefix}_RoofF", (0, center_y - depth * 0.26, roof_z), (slope_w, slope_d, 0.45), roof_mat, (math.radians(24), 0, 0))
    add_box(f"{prefix}_RoofB", (0, center_y + depth * 0.26, roof_z), (slope_w, slope_d, 0.45), roof_mat, (math.radians(-24), 0, 0))
    # 正脊 + 夸张燕尾翘角
    ridge_z = roof_z + 1.35
    add_box(f"{prefix}_Ridge", (0, center_y, ridge_z), (slope_w + 0.6, 0.55, 0.65), ridge_mat)
    for side in (-1, 1):
        add_box(
            f"{prefix}_Swallow_{side}",
            (side * (slope_w * 0.5 + 1.1), center_y, ridge_z + 0.95),
            (2.8, 0.42, 0.45),
            ridge_mat,
            (0, math.radians(-side * 34), 0),
        )


def build_tianhou():
    red_wall = make_mat("MinnanRedBrick", (0.72, 0.22, 0.16), roughness=0.82)
    red_pillar = make_mat("LacquerRed", (0.78, 0.12, 0.10), roughness=0.4)
    roof_mat = make_mat("OrangeTile", (0.64, 0.26, 0.15), roughness=0.72)
    ridge_mat = make_mat("PorcelainRidge", (0.92, 0.72, 0.22), roughness=0.35, metallic=0.25)
    glow_mat = make_mat("WarmHallGlow", (1.0, 0.78, 0.38), roughness=0.3, emission=(1.0, 0.78, 0.38), emission_strength=2.0)
    stone_mat = make_mat("PlazaStone", (0.58, 0.56, 0.53), roughness=0.9)

    # 宫前宽阔石埕
    add_box("Courtyard", (0, 0, 0.25), (34, 44, 0.5), stone_mat)
    # 1. 前山门牌楼
    build_minnan_hall("Gate", -16.5, 16.0, 4.2, 0.5, 4.2, red_wall, red_pillar, roof_mat, ridge_mat, glow_mat)
    # 2. 正殿（妈祖殿）
    build_minnan_hall("Main", -2.0, 22.0, 10.5, 0.5, 6.2, red_wall, red_pillar, roof_mat, ridge_mat, glow_mat)
    # 3. 后殿（梳妆楼/高台）
    build_minnan_hall("Rear", 13.5, 20.0, 8.5, 0.5, 8.0, red_wall, red_pillar, roof_mat, ridge_mat, glow_mat)

    # 东西厢房连廊
    for side in (-1, 1):
        add_box(f"SideWing_{side}", (side * 13.5, 2.0, 2.8), (3.4, 24.0, 4.6), red_wall)
        add_box(f"SideWingRoof_{side}", (side * 13.5, 2.0, 5.4), (4.4, 24.6, 0.5), roof_mat)


def main():
    clear_scene()
    build_tianhou()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("天后宫 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
