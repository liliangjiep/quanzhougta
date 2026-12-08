# 02 - Blender 毛坯 + ToAPIs + Flow V2V 实拍化短片工作流

本文件夹用于零研发门槛产出「电影级实拍感泉州漫游视频」，适合发抖音 / 小红书引流或做概念演示。

## 第一步：用 Blender 5.3.0 渲染 3D 灰模运镜视频与首帧
在终端运行（可直接传入文件夹 1 导出的 `.glb` 文件；若 `blender` 未加入 `PATH`，可使用完整路径如 `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"`）：
```powershell
blender -b -P scripts/blender_render_walk.py
```
输出文件：
- `output/quanzhou_clay_walk.mp4`（灰模运镜视频）
- `output/quanzhou_clay_frame1.png`（第 1 帧灰模图，用于下一步构图对齐）

## 第二步：用 ToAPIs 生成写实首帧参考图（可选但强烈推荐）
设置环境变量 `IMAGE_API_KEY` 或 `TOAPIS_API_KEY` 后运行（若存在 `output/quanzhou_clay_frame1.png`，脚本会自动上传并走图生图对齐构图）：
```powershell
node scripts/toapi_generate_keyframe.mjs
```
输出文件：`output/quanzhou_flow_keyframe.png`

## 第三步：进 Flow / Runway / ComfyUI 做 V2V 实拍化
将 `quanzhou_clay_walk.mp4` 作为运动/结构引导视频，配合 `quanzhou_flow_keyframe.png` 作为首帧风格参考，使用以下提示词：
> **推荐 Prompt**：`Photorealistic UE5 real-time game footage, third-person back view of a woman with Quanzhou Xunpu floral hairpin walking along damp stone alley, weathered Minnan red brick walls, wooden shutters, hanging red lanterns, parked electric scooter, Kaiyuan pagoda in distance, overcast natural daylight, puddle reflections, 4K realistic detail`
