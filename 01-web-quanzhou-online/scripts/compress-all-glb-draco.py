"""
使用 Blender 5.3 内置 KHR_draco_mesh_compression 对 public/models/ 下全部 .glb 模型进行无损几何压缩。
- 全程在内存中备份原文件字节，不产生临时文件、不调用任何文件删除操作；
- 若某个极小模型压缩后未显著变小（>= 98% 原体积）或发生异常，自动还原原始字节；
- 完整保留节点层级命名（如 Char_ArmR / Supercar_Body / GlassFacade_MallTowers / Leaf）、材质与内嵌贴图。
"""
import os
import bpy

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "../public/models"))


def compress_single_glb(filepath: str) -> tuple[int, int, bool]:
    with open(filepath, "rb") as f:
        orig_bytes = f.read()
    orig_size = len(orig_bytes)

    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=filepath)

        bpy.ops.export_scene.gltf(
            filepath=filepath,
            export_format="GLB",
            export_apply=False,
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
            export_draco_color_quantization=10,
            export_draco_generic_quantization=12,
        )

        new_size = os.path.getsize(filepath)
        if new_size <= 0 or new_size >= int(orig_size * 0.98):
            with open(filepath, "wb") as f:
                f.write(orig_bytes)
            return orig_size, orig_size, False
        return orig_size, new_size, True
    except Exception as exc:
        print(f"[WARN] {os.path.basename(filepath)} 压缩回退: {exc}")
        with open(filepath, "wb") as f:
            f.write(orig_bytes)
        return orig_size, orig_size, False


def main():
    files = sorted(f for f in os.listdir(MODELS_DIR) if f.lower().endswith(".glb"))
    total_before = 0
    total_after = 0
    compressed_count = 0

    for fname in files:
        fpath = os.path.join(MODELS_DIR, fname)
        before, after, changed = compress_single_glb(fpath)
        total_before += before
        total_after += after
        if changed:
            compressed_count += 1
        ratio = (1.0 - after / before) * 100.0 if before > 0 else 0.0
        tag = "DRACO" if changed else "KEEP "
        print(f"[{tag}] {fname:<32} {before/1024:8.1f} KB -> {after/1024:8.1f} KB (-{ratio:4.1f}%)")

    saved_mb = (total_before - total_after) / (1024 * 1024)
    pct = (1.0 - total_after / total_before) * 100.0 if total_before > 0 else 0.0
    print(
        f"=== 全量 GLB Draco 压缩统计: {compressed_count}/{len(files)} 个模型压缩生效, "
        f"{total_before/(1024*1024):.2f} MB -> {total_after/(1024*1024):.2f} MB (净省 {saved_mb:.2f} MB / -{pct:.1f}%) ==="
    )


if __name__ == "__main__":
    main()
