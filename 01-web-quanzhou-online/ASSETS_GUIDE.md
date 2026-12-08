# 外部真实 3D 模型（.glb）零代码替换指南

本工程已在 `QuanzhouCompactCity.ts` 和 `MiniGtaController.ts` 中预留了自动替换插槽。  
**不需要改任何代码**，只要把下载好的 `.glb` 模型重命名为下面对应的文件名，放进 `public/models/` 目录，刷新浏览器就会自动替换掉内置的简模/方块人。

---

## 一、推荐放置的文件名清单（`public/models/`）

| 放置路径 | 替换对象 | 推荐免费下载渠道与搜索关键词 |
| :--- | :--- | :--- |
| `public/models/player.glb` | 主角人物（支持自动播放骨骼动画） | **Mixamo** (`mixamo.com`) 或 **Quaternius** 下载带 Idle/Walk 动画的 `.glb` |
| `public/models/scooter.glb` | 小电驴载具 | **Sketchfab** 搜 `electric scooter` / `moped`（勾选 Downloadable，选 `.glb`） |
| `public/models/east-pagoda.glb` | 开元寺东塔（镇国塔） | **Sketchfab** 搜 `chinese pagoda` / `stone pagoda` |
| `public/models/west-pagoda.glb` | 开元寺西塔（仁寿塔） | 同上，或复制同一座古塔模型 |
| `public/models/bell-tower.glb` | 泉州钟楼 | **Sketchfab** 搜 `bell tower` / `clock tower` |

---

## 二、尺寸与方向提示
- 程序会自动按目标高度（如人物 `1.85m`、小电驴 `1.45m`、东塔 `48m`）等比缩放并贴齐地面，无需手动调大小。
- 如果模型在 Blender 里导出时朝向不对，在 Blender 中全选模型按 `R Z 90`（或 `180`）旋转并 `Ctrl+A -> Apply Rotation` 后重新导出即可。
