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

- **泉州地标精雕资产**：已内置开元寺东塔（镇国塔）、西塔（仁寿塔）、泉州钟楼、西街闽南骑楼、晋江跨江大桥、路灯、榕树、外卖小电驴与汽车等 `.glb` 模型。
- **昼夜氛围与水面倒影**：支持一键切换「白天 / 傍晚 / 夜景」，配合渐层星空夜穹与晋江实时镜面水面倒影。
- **轻量互动玩法**：
  - 步行与小电驴骑行漫游，支持「第一人称/第三人称漫游」与「全景航拍」切换
  - 西街面线糊外卖任务、开元寺烧香祈福、闽南币奖励与换装衣柜
  - 江边音乐喷泉、放烟花、放孔明灯与隐藏 UI 纯享拍照模式
  - 四个地标快捷传送（西街面线糊摊、开元寺东西塔、江边音乐喷泉、跨江大桥）
- **零代码模型替换**：在 `01-web-quanzhou-online/public/models/` 放入对应命名 `.glb` 文件即可自动覆盖内置资产，详见 [ASSETS_GUIDE.md](01-web-quanzhou-online/ASSETS_GUIDE.md)。

---

## 快速开始

### 环境要求
- Node.js >= 18
- npm >= 9
- （可选）Blender 5.3.0（仅运行建模/运镜脚本时需要）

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
| `Z` | 打开 / 关闭外卖任务面板 |
| `C` | 打开 / 关闭换装衣柜面板 |
| `V` | 切换第三人称漫游 / 全景航拍视角 |
| `G` | 燃放烟花 |
| `L` | 放飞孔明灯 |

### 构建生产版本

```powershell
cd 01-web-quanzhou-online
npm run build
```

---

## 参与贡献

欢迎通过 Issue 或 Pull Request 参与建设，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，版权所有 © 2026 **链智科技**。
