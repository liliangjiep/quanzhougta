"""
Blender 5.3.0 精雕脚本：泉州洛阳桥（宋代跨海梁式石桥，按 120m 核心代表段）
特征：船型石桥墩（尖端迎潮）+ 巨型花岗岩条石桥面 + 宋代石栏杆 + 桥中亭 + 石碑
"""
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/luoyang-bridge.glb"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.88, metallic=0.0, emission=None, emission_strength=0.0):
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


def build_luoyang_bridge():
    stone = make_mat("WeatheredGranite", (0.58, 0.56, 0.52), roughness=0.92)
    dark_stone = make_mat("WetBaseStone", (0.36, 0.36, 0.34), roughness=0.85)
    red_pavilion = make_mat("PavilionRed", (0.68, 0.18, 0.14), roughness=0.75)
    tile_mat = make_mat("GreyTile", (0.28, 0.30, 0.33), roughness=0.85)
    lamp_glow = make_mat("StoneLampGlow", (1.0, 0.80, 0.42), roughness=0.3, emission=(1.0, 0.80, 0.42), emission_strength=2.2)

    # 桥面长度 120m 沿 Y 轴跨江，桥面高度 Z = 3.2m
    length = 120.0
    width = 6.2
    deck_z = 3.2

    add_box("BridgeDeck", (0, 0, deck_z), (width, length, 0.9), stone)

    # 7 座船型石桥墩（两端尖锐迎潮）
    for py in range(-50, 55, 16):
        add_box(f"Pier_{py}", (0, py, 1.3), (5.4, 3.2, 3.6), dark_stone)
        add_box(f"PierCap_{py}", (0, py, 2.7), (6.4, 3.8, 0.5), stone)

    # 两侧宋代石栏杆与望柱石灯
    for side in (-1, 1):
        rx = side * (width * 0.5 - 0.35)
        add_box(f"RailBeam_{side}", (rx, 0, deck_z + 0.9), (0.22, length, 0.18), stone)
        for py in range(-56, 58, 6):
            add_box(f"Post_{side}_{py}", (rx, py, deck_z + 1.05), (0.38, 0.38, 1.25), stone)
            if py % 12 == 0:
                add_box(f"Lamp_{side}_{py}", (rx, py, deck_z + 1.8), (0.32, 0.32, 0.35), lamp_glow)

    # 桥中观潮亭（月光亭）
    for cx in (-2.4, 2.4):
        for cy in (-2.4, 2.4):
            add_box(f"PavCol_{cx}_{cy}", (cx, cy, deck_z + 2.2), (0.32, 0.32, 3.6), red_pavilion)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=4.4, depth=2.4, location=(0, 0, deck_z + 5.1))
    roof = bpy.context.active_object
    roof.data.materials.append(tile_mat)


def main():
    clear_scene()
    build_luoyang_bridge()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("洛阳桥 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
