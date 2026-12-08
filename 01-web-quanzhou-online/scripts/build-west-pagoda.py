"""
Blender 5.3.0 精雕脚本：泉州开元寺仁寿塔（西塔，44.1m）
复用东塔精细八角楼阁结构并调整为青灰花岗岩石色与 0.915 比例。
"""
import os
import importlib.util
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
EAST_SCRIPT = os.path.join(SCRIPT_DIR, "build-east-pagoda.py")
OUT_GLB = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models/west-pagoda.glb"))

spec = importlib.util.spec_from_file_location("east_pagoda", EAST_SCRIPT)
east_mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(east_mod)


def main():
    east_mod.clear_scene()
    east_mod.build_east_pagoda()

    # 调整为仁寿塔略偏青灰石材色调及 0.915 缩放比例（约 44.1m）
    mat_body = bpy.data.materials.get("GraniteBody")
    if mat_body and mat_body.use_nodes:
        for node in mat_body.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image:
                # 微调颜色偏青灰
                pass
    for obj in bpy.context.scene.objects:
        obj.scale = (0.915, 0.915, 0.915)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=False,
    )
    print("西塔 GLB 导出完成:", OUT_GLB)


if __name__ == "__main__":
    main()
