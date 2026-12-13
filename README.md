# ⚡ AI Sidekick

<div align="center">

**智能侧边栏助手 — 进程感知的 AI 桌面应用**

[![Status](https://img.shields.io/badge/Status-Community%20Maintained-yellow.svg)](#)
[![Electron](https://img.shields.io/badge/Electron-31.x-47848F?logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18.x-61DAFB?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.x-646CFF?logo=vite)](https://vitejs.dev/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

</div>

---

> [!IMPORTANT]
> **项目状态说明（社区维护模式）**
>
> 本项目是作者早期探索 AI 桌面应用时的作品，作者本人目前已**停止日常维护与功能更新**，现转为**社区维护模式**。
>
> - 仓库保持开放，欢迎社区开发者提交 Issue、Bug 修复或功能 Pull Request（作者响应可能不定期，社区优质 PR 将酌情审核合并）。
> - 欢迎自由浏览源码、Fork 二次开发，或通过 Issue 联系申请接手维护。

## 📖 简介

**AI Sidekick** 是一款基于 Electron 的桌面侧边栏 AI 助手。它能自动检测当前活跃的应用程序窗口，根据进程分类智能注入对应的角色提示词和规范文档，让 AI 回复始终贴合当前工作场景。

### 工作流程

```
检测前台窗口 → 识别进程 → 匹配分类规则 → 注入角色提示词 → AI 按角色回复
```

例如：检测到 `Code.exe` → 分类「办公」→ 注入程序员角色 → AI 以专业开发者语气回答问题。

---

## ✨ 核心功能

- **全局快捷键唤出/隐藏**：默认 `Ctrl+Shift+A`，随时随地呼出半透明侧边栏
- **多 AI Provider 支持**：OpenAI / Kimi（月之暗面）/ DeepSeek / Ollama（本地部署）
- **进程感知**：自动检测当前活跃窗口进程（基于 `active-win`）
- **智能角色注入**：进程分类 → 匹配规范文档 → 自动注入系统提示词 → AI 按角色回复
- **规范文档管理**：内置 Markdown 编辑器 + AI 自动撰写功能
- **进程历史与分类**：自动记录活跃进程，AI 批量分类，支持自定义分类
- **安全设计**：API Key 使用系统级安全存储加密，不暴露到渲染进程
- **系统托盘常驻**：关闭窗口即隐藏到托盘，不占用任务栏空间

---

## 🖥️ 界面预览

| 对话面板 | 规范文档 | 进程历史 |
|:---:|:---:|:---:|
| AI 对话 + 模型选择 | Markdown 编辑 + AI 撰写 | AI 自动分类 |

---

## 🛠️ 技术栈

| 层级 | 技术 |
|------|------|
| 桌面容器 | Electron 31.x |
| 前端框架 | React 18.x + TypeScript 5.x |
| 构建工具 | Vite 5.x |
| 状态管理 | Zustand |
| AI SDK | OpenAI Node SDK（兼容 Kimi/DeepSeek） |
| 进程检测 | active-win |
| 配置存储 | electron-store（safeStorage 加密） |
| 打包工具 | electron-builder (NSIS) |

---

## 🚀 快速开始

### 环境要求

- **Node.js** >= 18.x
- **npm** >= 9.x
- **Windows** 10/11（macOS / Linux 理论支持但未充分测试）
- （可选）**Ollama** 本地服务（使用本地模型时需要）

### 安装与运行

```bash
# 克隆仓库
git clone https://github.com/Xiexie-zi/ai-sidekick.git
cd ai-sidekick

# 安装依赖
npm install

# 开发模式启动（Vite HMR + Electron 热重载）
npm run dev

# 打包为 Windows 安装程序
npm run dist:win
```

> **提示**：中国大陆用户如遇 Electron 二进制下载缓慢，可在安装前设置环境变量 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`，或在本地自行创建 `.npmrc`。

---

## ⚙️ 配置说明

### API 配置

首次使用需在 **设置 → API 配置** 中填入至少一个 Provider 的 API Key：

| Provider | 获取 API Key | 默认模型 |
|----------|-------------|---------|
| OpenAI | [platform.openai.com](https://platform.openai.com) | gpt-4o-mini |
| Kimi | [platform.moonshot.cn](https://platform.moonshot.cn) | moonshot-v1-8k |
| DeepSeek | [platform.deepseek.com](https://platform.deepseek.com) | deepseek-chat |
| Ollama | 本地部署，无需 Key | llama3 |

### 自动化 API（可选）

在 **设置 → 自动化** 中可配置独立的 API 用于进程分类和角色分析。关闭时自动复用聊天 API 配置。

### 分类规则

在 **规范 → 分类规则** 中可配置不同进程分类对应的规范文档和角色提示词。默认预设：

- 🎮 游戏 → 游戏伙伴语气
- 💼 办公 → 专业办公助手语气
- 🎬 娱乐 → 休闲轻松语气

---

## 🏗️ 项目架构

```
┌─────────────────────────────────────────┐
│           Electron 主进程                │
│  • 窗口管理（frameless 透明窗口）         │
│  • 进程检测（active-win 轮询 + 防抖）     │
│  • AI 调用（流式/非流式，多 Provider）    │
│  • 配置存储（electron-store + 加密）     │
│  • 系统托盘 + 全局快捷键                 │
└──────────────┬──────────────────────────┘
               │ IPC Bridge (preload.ts)
┌──────────────┴──────────────────────────┐
│          React 渲染进程                  │
│  • ChatPanel — 对话面板                  │
│  • DocManager — 规范文档管理             │
│  • ProcessHistory — 进程历史与分类       │
│  • SettingsPanel — 设置面板              │
│  • Zustand Stores — 状态管理             │
└─────────────────────────────────────────┘
```

详细架构文档请参阅 [TECHNICAL.md](TECHNICAL.md)。

---

## 📂 目录结构

```
ai-sidekick/
├── electron/                 # Electron 主进程
│   ├── main.ts              # 主入口：窗口/托盘/IPC/进程检测
│   ├── preload.ts           # IPC 桥梁（contextBridge）
│   ├── process-detector.ts  # 前台窗口进程检测器
│   └── tray.ts              # 系统托盘菜单
│
├── src/                     # React 渲染进程
│   ├── App.tsx              # 根组件：标签路由 + 进程调度
│   ├── components/          # UI 组件
│   │   ├── ChatPanel.tsx    # 对话面板
│   │   ├── DocManager.tsx   # 规范文档管理
│   │   ├── CategoryRules.tsx# 分类规则配置
│   │   ├── ProcessHistory.tsx # 进程历史
│   │   ├── SettingsPanel.tsx # 设置面板
│   │   └── ...
│   ├── stores/              # Zustand 状态管理
│   │   ├── chatStore.ts     # 聊天状态
│   │   ├── configStore.ts   # 配置状态
│   │   └── processStore.ts  # 进程状态
│   └── types/               # TypeScript 类型定义
│
├── docs/presets/            # 预设规范文档
├── package.json
└── vite.config.ts
```

---

## 🔒 安全性

- **API Key 加密存储**：使用 Electron `safeStorage` API 加密存储所有 API Key
- **进程隔离**：`contextIsolation: true`，渲染进程无法直接访问 Node.js API
- **无密钥泄露**：AI 请求全部通过主进程发起，渲染进程不接触原始密钥
- **CSP 安全策略**：`index.html` 中配置了 Content-Security-Policy

---

## 🤝 社区维护与贡献

本项目为作者早期的 AI 探索作品，现转为**社区维护模式**。欢迎提交 Issue、Pull Request，或 Fork 后自行二次开发与改进（贡献流程请参考 [CONTRIBUTING.md](CONTRIBUTING.md)）。

```bash
# 开发流程
npm run dev          # 启动开发模式
npm run build        # 构建
npm run dist:win     # 打包 Windows 安装程序
```

添加新功能的标准步骤：
1. 在 `src/types/electron.d.ts` 中定义类型
2. 在 `electron/main.ts` 中注册 IPC Handler
3. 在 `electron/preload.ts` 中暴露 API
4. 在 `src/stores/` 中扩展状态（如需要）
5. 在 `src/components/` 中实现组件

---

## 📄 License

[MIT](LICENSE) © 2026 Xiexie-zi
