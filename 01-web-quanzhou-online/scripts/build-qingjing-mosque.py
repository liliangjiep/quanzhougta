"""
Blender 5.3.0 精雕脚本：泉州清净寺（伊斯兰教古寺）
特征：20m 高青灰花岗岩尖拱依万大门楼 + 阿拉伯经文石刻门壁 + 绿白色穹顶亭 + 奉天坛石柱
"""
import math
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/qingjing-mosque.glb"))
PREVIEW_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../../02-video-blender-flow/output"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.78, metallic=0.0, emission=None, emission_strength=0.0):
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


def add_box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    return o


def add_cyl(name, loc, r1, r2, depth, verts, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=1.0, depth=depth, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (r1, r2, 1.0)
    o.data.materials.append(mat)
    return o


def build_mosque():
    granite = make_mat("Granite", (0.56, 0.58, 0.57), roughness=0.88)
    dark_stone = make_mat("DarkStone", (0.34, 0.36, 0.37), roughness=0.9)
    white_stone = make_mat("WhiteLimestone", (0.85, 0.84, 0.80), roughness=0.72)
    dome_green = make_mat("DomeGreen", (0.12, 0.45, 0.32), roughness=0.45, metallic=0.12)
    gold_crescent = make_mat("GoldCrescent", (0.95, 0.78, 0.25), roughness=0.25, metallic=0.85, emission=(0.95, 0.78, 0.25), emission_strength=0.9)
    warm_lamp = make_mat("WarmLamp", (1.0, 0.82, 0.45), roughness=0.3, emission=(1.0, 0.82, 0.45), emission_strength=2.2)

    # 石砌基台 (28m x 32m)
    add_box("BasePlaza", (0, 0, 0.3), (28, 32, 0.6), dark_stone)

    # 南侧依万大门楼（正面朝 +Y / -Y：置于 -Y 端，面向涂门街）
    # 左右厚实花岗岩门墩
    add_box("GateLeftPier", (-5.5, -13.0, 7.5), (5.0, 4.2, 14.2), granite)
    add_box("GateRightPier", (5.5, -13.0, 7.5), (5.0, 4.2, 14.2), granite)
    # 上方高耸尖拱门楣
    add_box("GateTopWall", (0, -13.0, 12.6), (6.4, 3.8, 4.4), granite)
    add_box("GateCornice", (0, -13.0, 15.1), (16.8, 4.6, 0.9), white_stone)
    # 门楼顶部垛口（伊斯兰风格雉堞）
    for i in range(-6, 7):
        add_box(f"Crenel_{i}", (i * 1.25, -13.0, 16.0), (0.7, 1.2, 0.9), white_stone)
    # 尖拱内嵌弧形装饰块
    for side in (-1, 1):
        for k in range(4):
            add_box(
                f"ArchStep_{side}_{k}",
                (side * (2.6 - k * 0.55), -13.0, 8.6 + k * 0.75),
                (1.1, 3.6, 0.8),
                dark_stone,
            )
    # 门洞两侧暖光壁灯
    for side in (-1, 1):
        add_box(f"GateLamp_{side}", (side * 3.4, -15.2, 4.2), (0.4, 0.3, 0.7), warm_lamp)

    # 东西两侧青灰石砌围墙
    add_box("WestWall", (-13.2, 0, 3.2), (1.2, 30.0, 5.6), granite)
    add_box("EastWall", (13.2, 0, 3.2), (1.2, 30.0, 5.6), granite)
    add_box("NorthWall", (0, 15.2, 3.2), (27.6, 1.2, 5.6), granite)

    # 奉天坛（礼拜殿遗址：整齐排列的12根高大花岗岩石柱 + 白石底座）
    for row in (-2.0, 3.5, 9.0):
        for col in (-7.5, -2.5, 2.5, 7.5):
            add_cyl(f"PillarBase_{row}_{col}", (col, row, 0.9), 0.7, 0.7, 0.7, 12, white_stone)
            add_cyl(f"Pillar_{row}_{col}", (col, row, 3.6), 0.45, 0.42, 4.8, 12, granite)
            add_box(f"PillarCap_{row}_{col}", (col, row, 6.1), (1.15, 1.15, 0.35), white_stone)

    # 东侧阿拉伯穹顶礼拜小亭（绿白穹顶+新月宝顶）
    add_box("DomePavilionBase", (7.8, -5.5, 3.2), (6.8, 6.8, 5.4), white_stone)
    add_cyl("DomeDrum", (7.8, -5.5, 6.4), 2.7, 2.7, 1.3, 20, white_stone)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=2.65, location=(7.8, -5.5, 7.0))
    dome = bpy.context.active_object
    dome.name = "GreenDome"
    dome.scale = (1.0, 1.0, 0.85)
    dome.data.materials.append(dome_green)
    # 穹顶新月塔尖
    add_cyl("FinialRod", (7.8, -5.5, 9.8), 0.08, 0.08, 1.4, 8, gold_crescent)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.28, location=(7.8, -5.5, 10.6))
    finial = bpy.context.active_object
    finial.data.materials.append(gold_crescent)


def main():
    clear_scene()
    build_mosque()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("清净寺 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
