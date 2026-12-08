# 03 - 本地 UE5 写实单机版方案（后续使用移动固态硬盘实施）

本目录当前**仅保存方案文档**，不占本机 D 盘空间。待接上 **移动固态硬盘（PSSD，USB 3.0/3.2，NTFS 格式，预留 60~100 GB）** 后按以下清单实施。

---

## 一、环境与硬盘部署规划（适配 RTX 4060 + 移动固态硬盘）

1. **安装路径**：
   - 将 Epic Games Launcher 与 **Unreal Engine 5.4 / 5.5 精简版**（仅勾选 Core Components + Windows Target Platform，约 25~35 GB）安装到移动固态硬盘，例如 `E:\UE_5.4`。
2. **避免撑爆 C 盘（关键）**：
   - 启动 UE5 后，在 `Edit -> Editor Preferences -> Global -> Derived Data Cache` 中，将 `Local Derived Data Cache` 路径改到移动固态硬盘（如 `E:\UE_DDC`）。
3. **工程定位**：
   - 纯单机（`Standalone`），不接任何多人联机服务器与付费。

---

## 二、核心模块设计

1. **写实泉州场景（Lumen + Nanite）**：
   - 基础街区轮廓：直接导入文件夹 1 导出的 `quanzhou-online-city.glb` 作为比例尺底模；
   - 写实地面与破旧质感：接入 Quixel Megascans（泥水路、杂草、青石板、红砖破损贴花 Decal）；
   - **`toapi` 写实贴图补齐**：用 `toapi` 批量生成泉州老店招、木格窗、红砖出砖入石 PBR 贴图导入 UE5 材质球；
   - 核心地标：东西塔与老房子替换成高精度扫描资产或 Blender 精修 FBX。
2. **本地 AI 机器人 NPC（不联网）**：
   - 放置 5~15 个独立运行的 NPC 角色，挂载：
     - `NavMeshBoundsVolume`（覆盖可走街道与广场）；
     - `AAIController` + `Behavior Tree`（行为树）：随机选取街区巡逻点 (`GetRandomReachablePointInRadius`) -> 移动 -> 停顿观察/拍照动作 -> 遇到主角自动让路。
3. **可控主角与载具**：
   - 第三人称写实角色（带头发/衣摆物理模拟与脚步踩水声），后续可加可骑行的小电驴 Blueprint。
