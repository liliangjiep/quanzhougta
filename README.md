<div align="center">

# quanzhou-world

**泉州世界 · 开源 3D 泉州古城开放世界漫游**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6.svg)](01-web-quanzhou-online/package.json)
[![Three.js](https://img.shields.io/badge/Three.js-0.170-000000.svg)](01-web-quanzhou-online/package.json)

</div>

---

## 项目简介

`quanzhou-world` 是一个以**福建泉州古城**为原型的开源 Web 3D 城市探索与轻量开放世界项目，由 **链智科技** 发起并开源。项目基于 React + TypeScript + Three.js 构建，内置 Blender 精雕泉州地标模型、昼夜切换、晋江实时镜面水面倒影、小电驴骑行、外卖任务、烧香祈福与换装衣柜等玩法。

---

## 目录结构

```text
quanzhou-world/
├── 01-web-quanzhou-online/   # Web 3D 泉州古城在线漫游工程（React + Vite + Three.js）
│   ├── public/
│   │   ├── data/             # OSM 街道数据（quanzhou-west-street.json）
│   │   └── models/           # 精雕 .glb 资产（东西塔、钟楼、西街骑楼、跨江大桥、电驴等）
│   ├── scripts/              # Blender 建模脚本、OSM 拉取脚本、ToAPIs 贴图生成脚本
│   ├── src/                  # 前端 UI 与 Three.js 场景管理器
│   └── ASSETS_GUIDE.md       # 外部 .glb 模型零代码替换指南
├── CONTRIBUTING.md           # 贡献指南
└── LICENSE                   # MIT 开源协议（Copyright (c) 2026 链智科技）
```

---

## 核心特性（Web 3D 端）

- **泉州地标精雕资产**：已内置开元寺东西塔（镇国塔、仁寿塔）与山门/大殿、泉州钟楼、西街闽南骑楼、晋江跨江大桥、摩天轮、CBD 大楼、路灯、榕树、小电驴、汽车、主战坦克与军舰/游船等 `.glb` 模型。
- **昼夜氛围与水面倒影**：支持一键切换「白天 / 傍晚 / 夜景」，配合渐层星空夜穹与晋江实时镜面水面倒影。
- **轻量互动玩法**：
  - 步行、骑小电驴与一键召唤驾驶主战坦克，支持「第三人称漫游」与「5 机位全景航拍」平滑切换（全城 / 东西塔 / 西街 / 晋江大桥 / 摩天轮）
  - 西街面线糊外卖任务、开元寺烧香祈福、闽南币奖励与换装衣柜
  - 江边音乐喷泉、放烟花、放孔明灯与隐藏 UI 纯享拍照模式
  - 四个地标快捷传送（西街面线糊摊、开元寺东西塔、江边音乐喷泉、跨江大桥）
- **零代码模型替换与 AI 建模**：在 `01-web-quanzhou-online/public/models/` 放入对应命名 `.glb` 文件即可自动覆盖内置资产，也可配合 AI + Blender 脚本批量生成新建筑，详见 [ASSETS_GUIDE.md](01-web-quanzhou-online/ASSETS_GUIDE.md)。

---

## 快速开始

### 环境要求
- **Node.js >= 18**、**npm >= 9**（运行与打包前端 Web 3D 工程必需）
- **Git**（拉取仓库与提交 PR）
- **（可选）Blender 5.3.0**（仅自行运行或调试 `scripts/build-*.py` 建模脚本时需要）

### 协作者技能要求（按分工）
- **扩展玩法 / UI / 场景交互**：具备 `React + TypeScript + Three.js` 基础，核心代码位于 `01-web-quanzhou-online/src/App.tsx`、`src/scene/QuanzhouPreviewScene.ts`、`src/scene/QuanzhouCompactCity.ts`、`src/scene/MiniGtaController.ts`。
- **补充建筑 / 载具 / 道具模型**：会使用 **Blender** 手工建模并导出 `.glb`，或使用 **AI（Codex / Claude / ChatGPT 等）+ Python (`bpy`)** 编写程序化建模脚本（见 [ASSETS_GUIDE.md](01-web-quanzhou-online/ASSETS_GUIDE.md)）。

### 启动 Web 3D 场景

```powershell
cd 01-web-quanzhou-online
npm install
npm run dev
```

启动后在浏览器访问终端输出的本地地址（默认 `http://localhost:5173`）。

### 常用快捷键

| 按键 | 功能 |
| :--- | :--- |
| `W A S D` / 方向键 | 移动角色 / 驾驶小电驴或坦克（`Shift` 加速，`Space` 步行跳跃） |
| `F` | 上 / 下附近的小电驴或坦克 |
| `E` | 与附近摊位 / 香炉 / NPC 交互 |
| `Z` | 打开 / 关闭外卖任务面板 |
| `C` | 打开 / 关闭换装衣柜面板 |
| `V` | 切换第三人称漫游 / 全景航拍视角 |
| `G` | 燃放烟花 |
| `L` | 放飞孔明灯 |

### 辅助脚本说明（`01-web-quanzhou-online/scripts/`）

- `build-*.py`：Blender Python（`bpy`）程序化建模脚本，可通过无界面命令生成 `.glb` 到 `public/models/`，例如：
  ```powershell
  blender -b -P 01-web-quanzhou-online/scripts/build-bell-tower.py
  ```
- `fetch-quanzhou-osm.mjs`：从 OpenStreetMap 拉取泉州西街街道轮廓数据到 `public/data/`。
- `toapi-generate-assets.mjs`：调用 ToAPIs 生成街景招牌/骑楼立面贴图（需先设置环境变量 `TOAPIS_API_KEY`，切勿硬编码）。

### 构建生产版本

```powershell
cd 01-web-quanzhou-online
npm run build
```

---

## 改成你自己的城市（二次开发路线）

本项目也可直接作为**任何城市的 Web 3D 开放世界底座**，你可以 Fork 后按自己的节奏慢慢打磨替换：

1. **先保留底层框架**：步行/跳跃/小电驴/坦克驾驶（`MiniGtaController.ts`）、昼夜与水面倒影（`QuanzhouPreviewScene.ts`）、航拍与拍照 UI（`App.tsx`）都已现成，不用重写。
2. **用自己的城市替换核心元素**（建议从「一条主街 + 2~3 个地标 + 一座桥/水系」开始逐步迭代）：
   - 替换 `01-web-quanzhou-online/public/models/*.glb`（可用 Blender 手工建，或让 AI 写 `scripts/build-*.py` 批量生成并先出渲染图验收）；
   - 修改 `QuanzhouCompactCity.ts` 中的地标摆放与 `colliders` 碰撞盒；
   - 修改 `App.tsx`、`QuanzhouPreviewScene.ts`（传送坐标 `teleportTo` 与航拍机位 `flyAerialPreset`）和 `GameLoopManager.ts` 中的城市名称、美食外卖与打卡任务文案。

从**建模 → 渲染预览 → 放进网页 → 让 AI 重复这套步骤**的完整操作与可直接复制的 AI 提示词模板，请看：[ASSETS_GUIDE.md](01-web-quanzhou-online/ASSETS_GUIDE.md)。

---

## 参与贡献

仓库采用 **Fork + Pull Request 审核合入**机制：任何人均可自由 `git clone` / `git pull` 拉取代码，外部补充请先 Fork 本仓库后提交 PR 至 `dev`（测试集成）或 `main`（需维护者审核通过后合并），具体规范请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，版权所有 © 2026 **链智科技**。
