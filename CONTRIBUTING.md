# 贡献指南

> [!IMPORTANT]
> **社区维护说明**：本项目是作者早期的 AI 作品，作者本人已**停止日常维护与更新**，现转为**社区维护模式**。欢迎社区开发者提交 Bug 修复、依赖升级与功能 Pull Request，或基于 Fork 进行二次开发（作者评审响应可能不定期，敬请理解）。

感谢你对 AI Sidekick 的关注！

## 开始之前

1. 先搜索 [已有 Issue](https://github.com/Xiexie-zi/ai-sidekick/issues)，确认你的问题或想法是否已被记录
2. 欢迎直接提交 Issue / Pull Request 参与社区共建，或 Fork 本仓库进行独立维护

## 开发设置

```bash
git clone https://github.com/Xiexie-zi/ai-sidekick.git
cd ai-sidekick
npm install
npm run dev
```

- **渲染进程**：Vite HMR，修改 `src/` 下的文件自动热更新
- **主进程**：修改 `electron/` 下的文件需要手动重启（`rs` 回车 或重新 `npm run dev`）

## 项目结构

```
electron/          # Electron 主进程 — Node.js 环境
src/               # React 渲染进程 — 浏览器环境
  components/      # UI 组件
  stores/          # Zustand 状态管理
  types/           # TypeScript 类型定义
docs/presets/      # 预设规范文档
```

## 添加新功能的标准步骤

1. **类型定义** — 在 `src/types/electron.d.ts` 添加接口
2. **IPC Handler** — 在 `electron/main.ts` 的 `registerIpc()` 中注册
3. **Preload 暴露** — 在 `electron/preload.ts` 的 `api` 对象中挂载
4. **Store 扩展** — 在对应 Zustand store 中添加状态/方法（如需要）
5. **组件实现** — 创建或修改 `src/components/` 下的组件
6. **App.tsx 集成** — 注册标签页、连接数据流

## 代码风格

- 使用 TypeScript 严格模式
- 函数组件 + Hooks，避免 Class 组件
- 使用路径别名 `@/` 代替相对路径
- 遵循项目现有的命名和代码组织方式

## 提交信息

```
<type>: <简短描述>

<详细说明（可选）>
```

类型示例：`feat`、`fix`、`refactor`、`docs`、`style`、`chore`

## 提 Issue

提交 Bug 报告时请包含：
- 操作系统和版本
- Node.js 版本
- 复现步骤
- 预期行为 vs 实际行为

## Pull Request 流程

1. Fork 本仓库
2. 创建功能分支：`git checkout -b feat/my-feature`
3. 提交更改：`git commit -m 'feat: add my feature'`
4. 推送到远端：`git push origin feat/my-feature`
5. 创建 Pull Request
