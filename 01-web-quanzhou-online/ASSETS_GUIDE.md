# 3D 资产（.glb）替换与 AI + Blender 建模操作指南

本工程已在 `QuanzhouCompactCity.ts` 和 `MiniGtaController.ts` 中接入了外部 `.glb` 模型加载逻辑。  
你可以**直接下载现成 `.glb` 替换**，也可以让 **AI 编写 Blender Python (`bpy`) 脚本**生成新建筑/载具并接入场景。

---

## 一、现有 `public/models/` 模型清单（共 17 个）

把同名的 `.glb` 放进 `01-web-quanzhou-online/public/models/` 即可替换内置资产：

| 文件名 | 对应对象 | 说明 / 下载关键词参考 |
| :--- | :--- | :--- |
| `east-pagoda.glb` | 开元寺东塔（镇国塔） | `chinese pagoda` / `stone pagoda` |
| `west-pagoda.glb` | 开元寺西塔（仁寿塔） | 同上 |
| `kaiyuan-gate.glb` | 开元寺山门 | 中式寺院山门 |
| `kaiyuan-hall.glb` | 开元寺大雄宝殿 | 中式古建大殿 |
| `bell-tower.glb` | 泉州钟楼 | `bell tower` / `clock tower` |
| `qilou.glb` | 通用闽南骑楼 | 南洋/闽南骑楼 |
| `west-qilou.glb` | 西街红砖骑楼 | 西街红砖坡顶骑楼 |
| `bridge.glb` | 晋江跨江大桥 | 斜拉桥 / 跨江大桥 |
| `ferris-wheel.glb` | 东海摩天轮 | `ferris wheel` |
| `cbd-tower.glb` | 现代 CBD 高楼 | `skyscraper` / `modern tower` |
| `banyan-tree.glb` | 闽南大榕树 | `banyan tree` |
| `street-lamp.glb` | 复古路灯 | `vintage street lamp` |
| `scooter.glb` | 外卖小电驴 | `electric scooter` / `moped` |
| `car.glb` | 街道小汽车 | `low poly car` |
| `tank.glb` | 主战坦克（巡逻 & 玩家可召唤驾驶） | `main battle tank` |
| `warship.glb` | 晋江巡逻军舰 | `warship` / `destroyer` |
| `cruise-boat.glb` | 晋江游船 | `cruise boat` |
| `player.glb`（可选槽位） | 主角人物（支持骨骼动画） | **Mixamo** 或 **Quaternius** 下载带 Idle/Walk 动画的 `.glb` |

---

## 二、怎么让 AI 配合 Blender 脚本建模（推荐）

不会手搓 Blender 界面也没关系，仓库 `01-web-quanzhou-online/scripts/` 里已有 12 个现成的 Blender Python 脚本（如 `build-bell-tower.py`、`build-east-pagoda.py`、`build-kaiyuan-temple.py`、`build-bridge.py`、`build-military-and-boats.py` 等）。

### 第 1 步：准备环境
- 安装 **Blender 5.3.0**（建议将 `blender.exe` 所在目录加入系统 `PATH`，或运行时写完整路径）。
- 确认 `01-web-quanzhou-online/scripts/` 下的参考脚本可运行：
  ```powershell
  blender -b -P 01-web-quanzhou-online/scripts/build-bell-tower.py
  ```
  - `-b` 表示后台无界面运行；
  - `-P` 指定要执行的 Python 建模脚本；
  - 运行后会自动把 `.glb` 导出到 `01-web-quanzhou-online/public/models/`。

### 第 2 步：给 AI 的标准建模提示词模板
当你要让 AI（如 Codex / Claude / ChatGPT 等）帮你新增一个泉州地标或载具时，**把下面模板发给 AI，并让它先阅读 `scripts/build-bell-tower.py` 作为范本**：

> 请参考 `01-web-quanzhou-online/scripts/build-bell-tower.py` 的代码结构，帮我写一个新的 Blender Python (`bpy`) 脚本 `01-web-quanzhou-online/scripts/build-<模型名>.py`，建模对象是【例如：泉州清净寺门楼 / 洛阳桥 / 蟳埔蚵壳厝】。
>
> 请严格遵守以下规范：
> 1. 开头调用 `bpy.ops.wm.read_factory_settings(use_empty=True)` 清空场景；
> 2. 比例按 **1 单位 = 1 米**，模型底部贴齐地面（Z = 0），水平居中在原点 (0, 0)；如果是载具，车头朝向 **+Y**（Blender 导出 glTF 默认 Y-up 后对应 Three.js 的 +Z）；
> 3. 材质统一使用 `Principled BSDF`（合理设置 `Base Color`、`Roughness`、`Metallic`，夜景发光窗/灯笼设置 `Emission Color` 与 `Emission Strength`）；
> 4. 面数尽量轻量，适合网页实时渲染；
> 5. 结尾使用 `bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False)` 导出到 `01-web-quanzhou-online/public/models/<模型名>.glb`。

### 第 3 步：运行生成并接入网页场景
1. 运行 AI 写好的脚本生成 `.glb`：
   ```powershell
   blender -b -P 01-web-quanzhou-online/scripts/build-<模型名>.py
   ```
2. **如果只是替换已有模型**：只要文件名与上表一致，直接刷新网页 `http://localhost:5173` 即可生效。
3. **如果是新增地标/建筑**：
   - 在 `01-web-quanzhou-online/src/scene/QuanzhouCompactCity.ts` 中使用 `GLTFLoader` 加载 `/models/<模型名>.glb`，摆放到对应坐标；
   - 如需防穿墙，同步在 `colliders` 中登记该建筑的包围盒（`minX`, `maxX`, `minZ`, `maxZ`）；
   - 如果是可驾驶载具，参考 `01-web-quanzhou-online/src/scene/MiniGtaController.ts` 中的 `playerTankGroup` 写法接入。

---

## 三、手工导出 .glb 注意事项
- 在 Blender 中调整完模型后，务必全选按 `Ctrl + A -> Apply Rotation & Scale` 应用旋转与缩放；
- 如果导入网页后朝向差 90°/180°，在 Blender 中全选按 `R Z 90`（或 `180`）旋转并再次 `Ctrl + A -> Apply Rotation` 后重新导出。
- 导出时控制单模型贴图与体积大小，避免影响浏览器首屏加载速度。

---

## 四、改成你自己的城市：从建模、渲染到放进网页的完整迭代闭环

如果你想把这套工程改成**自己的城市风格**（例如柳州、长沙、成都、厦门等），并一点点长期打磨，建议严格按以下 **4 步闭环**推进，不要一上来铺整座城，而是“**一条街、一栋楼、一座桥**”逐步替换：

### 1. 拆解目标城市（确定先换什么）
- **第一批（最小可玩骨架）**：1 条代表性商业街/骑楼街 + 2 个城市地标塔/楼 + 1 座跨江大桥或水系广场。
- **第二批（特色交通与氛围）**：特色载具（电驴/巴士/游船）、夜间灯牌/灯光秀、专属城市美食或打卡任务文案。

### 2. Blender 建模 + 先渲染预览图自检（关键：别盲目直接导进网页）
参考 `scripts/build-bell-tower.py` 的做法，**同一个建模脚本里同时做「建模 + 渲染预览图 + 导出 `.glb`」**：
1. 在脚本里写 `render_preview("xxx_preview.png")`，摆好太阳光和机位，调用 `bpy.ops.render.render(write_still=True)` 输出一张 PNG 预览图；
2. 运行命令：
   ```powershell
   blender -b -P 01-web-quanzhou-online/scripts/build-<模型名>.py
   ```
3. 先打开生成的 PNG 看效果：**结构比例对不对、屋檐/窗框/栏杆有没有穿帮、夜晚发光材质够不够亮**；
4. 不满意就继续让 AI 改这个 `.py` 脚本重新跑渲染，直到预览图满意为止。

### 3. 放进网页场景并配好碰撞与城市信息
- **情况 A（原地替换泉州既有地标）**：直接覆盖 `01-web-quanzhou-online/public/models/` 对应文件名（如 `bell-tower.glb`、`bridge.glb`、`west-qilou.glb`），`tryReplaceWithGlb` 或加载器会自动替换，**无需改代码**。
- **情况 B（新增地标或重排街道）**：
  1. 在 `01-web-quanzhou-online/src/scene/QuanzhouCompactCity.ts` 中用 `new GLTFLoader().loadAsync('/models/<模型名>.glb')` 加载并设置 `position` / `rotation` / `scale`；
  2. 为新建筑添加防穿墙碰撞盒：`this.colliders.push({ minX, maxX, minZ, maxZ })`；
  3. 如果是跨江/高架坡道，同步在 `MiniGtaController.ts` 的 `getFloorHeight(x, z)` 补充高度函数，确保人物和车辆能走上去。
- **情况 C（改城市名称、传送与任务）**：
  - `src/App.tsx`：修改左上角城市标题、快捷传送按钮文字、航拍按钮名称；
  - `src/scene/QuanzhouPreviewScene.ts`：修改 `teleportTo` 坐标和 `flyAerialPreset` 航拍机位；
  - `src/scene/GameLoopManager.ts`：把外卖/打卡点名称、奖励名称改成你城市的内容。

### 4. 浏览器实景验证与慢迭代
1. 执行 `npm run dev` 打开 `http://localhost:5173`；
2. 依次切换 **白天 / 傍晚 / 夜景** 与 **全景航拍**，检查：模型是否贴地不悬空、门面朝向是否面向街道、路人与车辆是否会穿墙、水面倒影和帧率是否流畅；
3. 发现局部瑕疵后回到第 2 步微调脚本重导，每次改完跑一次 `npm run build` 确保无报错。

### 5. 一键让 AI 重复以上全套步骤的提示词模板
把下面整段复制给 AI（Codex / Claude / Antigravity 等），只需替换 `【】` 里的内容，AI 就会按本项目同款流水线帮你做完「建模 → 渲染图自检 → 放进网页 → 编译验证」：

> 我想把这个项目逐步改造成【目标城市名称】风格。现在请先帮我制作并接入第【1】个地标：【地标名称，例如：广州塔 / 长沙岳麓书院 / 解放碑】。
>
> 请严格按以下流程执行：
> 1. 先阅读 `01-web-quanzhou-online/scripts/build-bell-tower.py`、`01-web-quanzhou-online/src/scene/QuanzhouCompactCity.ts` 与 `01-web-quanzhou-online/ASSETS_GUIDE.md` 了解现有规范；
> 2. 编写 Blender Python 脚本 `01-web-quanzhou-online/scripts/build-<模型名>.py`，按 1 单位 = 1 米、底部贴地、材质使用 `Principled BSDF`（含夜景发光）建模，同时内置 `render_preview()` 渲染预览图，并导出 `.glb` 到 `01-web-quanzhou-online/public/models/<模型名>.glb`；
> 3. 运行 `blender -b -P 01-web-quanzhou-online/scripts/build-<模型名>.py` 生成预览图与 `.glb`，检查预览图确认造型、比例、发光无穿帮；
> 4. 将模型接入 `QuanzhouCompactCity.ts`（并配置 `colliders.push` 防穿墙），必要时在 `QuanzhouPreviewScene.ts` 与 `App.tsx` 同步新增传送点或航拍机位；
> 5. 在 `01-web-quanzhou-online` 执行 `npm run build` 验证编译通过，汇报改动点与测试结果。
