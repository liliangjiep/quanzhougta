# 贡献指南 / Contributing to quanzhou-world

感谢你对 **quanzhou-world** 的关注与支持！欢迎提交 Issue、3D 资产优化或代码 PR。

## 1. 仓库权限与审核合入流程（Fork + PR）

为了保证主项目质量、防止未审核修改直接污染主线：

- **只读拉取**：任何人都可以直接 `git clone` / `git pull` 拉取代码在本地运行或研究，但默认没有直接 `git push` 到本仓库的权限。
- **分支说明**：
  - `main`：受保护的主分支，仅存放已审核并构建通过的稳定版本。
  - `dev`：日常集成与测试分支，推荐外部 PR 优先提交至 `dev`（也可直接提交至 `main`，统一由仓库维护者审核通过后合入）。
- **提交流程**：
  1. 点击仓库右上角 **Fork**，将项目复制到你自己的 GitHub 账号下；
  2. 在你自己的仓库新建功能分支（例如 `feat/west-street-shops`、`assets/xunpu-house`）；
  3. 完成修改并通过本地 `npm run build` 检查后，向本仓库发起 **Pull Request（PR）**；
  4. 仓库维护者审核代码/模型无误并点击 Merge 后，你的贡献才会进入主项目。

### Commit 信息规范

- `feat: ...` 新增功能或场景地标
- `fix: ...` 修复问题
- `docs: ...` 文档补充与修订
- `assets: ...` 模型、贴图或 Blender 脚本调整

## 2. 本地开发与验证

修改 `01-web-quanzhou-online` 中的前端或场景代码后，提交前请先在 `01-web-quanzhou-online` 目录执行构建检查：

```powershell
cd 01-web-quanzhou-online
npm install
npm run build
```

确保 `tsc && vite build` 无报错后再提交 PR。

## 3. 3D 资产（.glb）贡献规范

- 新增或替换地标 `.glb` 模型请放置于 `01-web-quanzhou-online/public/models/`，相关命名约定与尺寸说明请参考 [ASSETS_GUIDE.md](01-web-quanzhou-online/ASSETS_GUIDE.md)。
- 导出 `.glb` 前请在 Blender 中应用旋转与缩放（`Ctrl+A -> Apply Rotation & Scale`），并尽量控制面数与贴图体积，保证网页端实时加载流畅。
- 请勿提交未授权的第三方商业模型或含版权争议的扫描资产。

## 4. 安全与隐私

- 切勿在代码中硬编码任何 API Key（如 `TOAPIS_API_KEY`）或个人本地路径，请统一使用 `.env` 或环境变量（`.env` 已被 `.gitignore` 忽略）。
