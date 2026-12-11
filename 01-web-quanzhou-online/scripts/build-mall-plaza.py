"""
Blender 5.3.0 精雕脚本：泉州现代商业综合体（浦西万达 / 东海泰禾广场标准楼体）
特征：流线型裙楼商业 + 玻璃幕墙塔楼 + 暖色发光大屏与霓虹灯带
"""
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/mall-plaza.glb"))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.2, emission=None, emission_strength=0.0):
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


def build_mall():
    podium = make_mat("MallPodium", (0.82, 0.80, 0.76), roughness=0.65)
    glass = make_mat("CurtainGlass", (0.14, 0.25, 0.38), roughness=0.18, metallic=0.82)
    screen = make_mat("LedScreen", (0.98, 0.55, 0.18), roughness=0.2, emission=(0.98, 0.55, 0.18), emission_strength=2.2)
    neon = make_mat("CyanNeon", (0.22, 0.78, 0.98), roughness=0.2, emission=(0.22, 0.78, 0.98), emission_strength=2.4)
    win_glow = make_mat("ShopFrontGlow", (1.0, 0.86, 0.62), roughness=0.3, emission=(1.0, 0.86, 0.62), emission_strength=1.5)

    # 商业裙楼（68m x 42m x 16m）
    add_box("PodiumBase", (0, 0, 8.0), (68, 42, 16), podium)
    # 沿街一二层透光橱窗
    add_box("ShopWindowsF", (0, -21.1, 4.0), (60, 0.2, 6.2), win_glow)
    # 巨型外立面 LED 广告屏
    add_box("GiantScreen", (-12, -21.2, 11.2), (24, 0.3, 6.5), screen)
    # 水平霓虹灯带
    for z in (8.2, 15.6):
        add_box(f"NeonTrim_{z}", (0, -21.15, z), (68.4, 0.25, 0.35), neon)
    # 屋顶玻璃塔楼双子座
    add_box("TowerA", (-18, 4, 34), (20, 18, 36), glass)
    add_box("TowerB", (18, 4, 30), (20, 18, 28), glass)
    add_box("TowerACrown", (-18, 4, 52.5), (20.4, 18.4, 0.8), neon)
    add_box("TowerBCrown", (18, 4, 44.5), (20.4, 18.4, 0.8), neon)


def main():
    clear_scene()
    build_mall()
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)
    print("商业综合体 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
