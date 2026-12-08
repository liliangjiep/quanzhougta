# 贡献指南 / Contributing to quanzhou-world

感谢你对 **quanzhou-world** 的关注与支持！欢迎提交 Issue、3D 资产优化或代码 PR。

## 1. 分支与提交规范

- 默认主分支为 `main`，请基于 `main` 拉取新分支进行开发（例如 `feat/west-street-shops`、`fix/scooter-collision`）。
- Commit 信息建议沿用简洁的 Conventional Commits 风格：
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
