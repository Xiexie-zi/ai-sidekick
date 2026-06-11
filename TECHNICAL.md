# AI Sidekick — 技术文档

**版本**: v0.2.5 | **更新日期**: 2026-06-11

---

## 目录

1. [项目概述](#1-项目概述)
2. [技术栈](#2-技术栈)
3. [项目结构](#3-项目结构)
4. [架构概览](#4-架构概览)
5. [Electron 主进程详解](#5-electron-主进程详解)
6. [渲染进程 — React 组件详解](#6-渲染进程--react-组件详解)
7. [状态管理 — Zustand Stores](#7-状态管理--zustand-stores)
8. [IPC 通信协议](#8-ipc-通信协议)
9. [核心数据流](#9-核心数据流)
10. [配置系统](#10-配置系统)
11. [AI 提供商适配](#11-ai-提供商适配)
12. [构建与打包](#12-构建与打包)
13. [开发工作流](#13-开发工作流)
14. [已知问题与设计决策](#14-已知问题与设计决策)

---

## 1. 项目概述

AI Sidekick 是一款 **Electron 桌面应用**，作为智能侧边栏助手运行。核心能力：

- **全局快捷键唤出/隐藏**：`Ctrl+Shift+A` 呼出 frameless 半透明侧边栏
- **多 AI Provider 支持**：OpenAI / Kimi（月之暗面）/ DeepSeek / Ollama（本地）
- **进程感知**：自动检测当前活动窗口进程
- **智能角色注入**：根据进程分类自动加载规范文档 → 注入系统消息 → AI 按角色回复
- **规范文档管理**：内置 Markdown 编辑器 + AI 自动撰写功能
- **进程历史与分类**：记录活跃进程，AI 自动分类，用户可自定义

### 运行模式

| 模式 | 命令 | 说明 |
|------|------|------|
| 开发 | `npm run dev` | Vite HMR + Electron 实时编译 |
| 打包 | `npm run dist:win` | 生成 NSIS 安装包 `release/AI Sidekick Setup x.x.x.exe` |

---

## 2. 技术栈

### 核心框架

| 层级 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 桌面容器 | Electron | 31.x | 窗口管理、系统托盘、全局快捷键、IPC |
| 前端框架 | React | 18.x | UI 组件 |
| 构建工具 | Vite | 5.x | 渲染进程打包、开发服务器 |
| 语言 | TypeScript | 5.x | 全栈类型安全 |

### 关键依赖

| 包名 | 用途 | 进程 |
|------|------|------|
| `zustand` | 全局状态管理（轻量级 Redux 替代） | 渲染 |
| `openai` | OpenAI SDK（兼容 OpenAI/Kimi/DeepSeek API） | 主进程 |
| `active-win` | 获取 Windows/macOS 前台窗口进程信息 | 主进程 |
| `electron-store` | 持久化 JSON 配置存储（含加密） | 主进程 |
| `react-markdown` + `remark-gfm` | Markdown 渲染（GitHub 风格） | 渲染 |
| `react-syntax-highlighter` + `Prism.js` | 代码块语法高亮 | 渲染 |
| `electron-builder` | NSIS/DMG/AppImage 安装包构建 | 构建 |
| `concurrently` | 并行启动 Vite 和 Electron | 构建 |

### 编译配置

项目使用两套 `tsconfig`：

| 文件 | 目标 | Module | 输出 |
|------|------|--------|------|
| `tsconfig.json` | 渲染进程 (React/JSX) | ESNext | `noEmit`（由 Vite 处理） |
| `tsconfig.electron.json` | 主进程 (Node.js) | CommonJS | `dist-electron/` |

路径别名 `@/` → `src/` 在 `tsconfig.json` 和 `vite.config.ts` 中均有配置。

---

## 3. 项目结构

```
AI_Sidekick/
├── electron/                    # Electron 主进程（Node.js 环境）
│   ├── main.ts                  # 【核心】主进程入口：窗口/托盘/IPC/进程检测
│   ├── preload.ts               # 预加载脚本：暴露安全的 IPC API 到渲染进程
│   ├── process-detector.ts      # 前台窗口进程检测器
│   └── tray.ts                  # 系统托盘菜单
│
├── src/                         # 渲染进程（浏览器环境）
│   ├── main.tsx                 # React 入口
│   ├── App.tsx                  # 【核心】根组件：标签路由 + 进程匹配调度
│   ├── App.css                  # 全局样式（CSS 变量 + 组件样式）
│   │
│   ├── components/
│   │   ├── ChatPanel.tsx        # 对话面板：模型选择 + 消息列表 + 输入
│   │   ├── MessageBubble.tsx    # 消息气泡：Markdown 渲染 + 代码高亮
│   │   ├── DocManager.tsx       # 规范文档管理：列表/编辑/新建/删除
│   │   ├── CategoryRules.tsx    # 分类规则：按分类绑定规范文档与角色提示词
│   │   ├── ProcessHistory.tsx   # 进程历史：AI 分类 + 自定义分类 + 备注
│   │   ├── SettingsPanel.tsx    # 设置面板：二级导航（API/模型/外观/自动化）
│   │   ├── DocIndicator.tsx     # 指示器：显示当前活跃进程/匹配规则
│   │   └── SidebarHeader.tsx    # 侧边栏头部：标题栏 + 隐藏按钮
│   │
│   ├── stores/
│   │   ├── chatStore.ts         # 聊天状态：消息列表、流式追加、加载态
│   │   ├── configStore.ts       # 配置状态：AppConfig、模型列表、激活标签
│   │   └── processStore.ts      # 进程状态：活跃进程、匹配规则、系统消息
│   │
│   └── types/
│       └── electron.d.ts        # 全局类型声明 + contextBridge API 类型
│
├── docs/
│   └── presets/                 # 预设规范文档（打包时复制到 app.asar）
│       ├── code-standards.md    # 代码规范示例
│       └── formal-writing.md    # 正式写作指南示例
│
├── release/                     # 构建输出（安装包 .exe）
├── dist-renderer/               # Vite 构建输出
├── dist-electron/               # TypeScript 编译输出（main.ts → main.js）
│
├── package.json                 # 依赖 + 脚本 + electron-builder 配置
├── tsconfig.json                # 渲染进程 TS 配置
├── tsconfig.electron.json       # 主进程 TS 配置
├── vite.config.ts               # Vite 配置（端口、别名、输出目录）
└── index.html                   # 入口 HTML（含 CSP 安全策略）
```

### 数据存储（运行时产生）

| 文件/路径 | 存储内容 | 管理器 |
|-----------|----------|--------|
| `electron-store` config.json | 全局配置（API Key、快捷键、规则等） | `electron-store` |
| `userData/docs/` | 用户创建的规范文档 (*.md) | 直接 fs 读写 |
| `userData/process-history.json` | 进程历史记录 + 自定义分类列表 | `JSON.parse/stringify` |

---

## 4. 架构概览

```
┌─────────────────────────────────────────────────────────┐
│                    Electron 主进程                        │
│                                                          │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │ ProcessDetec-│  │   main.ts    │  │    tray.ts    │  │
│  │    tor.ts    │  │  窗口管理     │  │   托盘菜单     │  │
│  │ 前台进程检测  │  │  IPC 注册    │  │   显示/退出    │  │
│  │  2s 防抖     │  │  全局快捷键   │  │               │  │
│  └──────┬───────┘  └──────┬───────┘  └───────────────┘  │
│         │                 │                              │
│         │  active-win     │  ipcMain.handle              │
│         │  轮询 1s        │  chat:stream                  │
│         ▼                 ▼  config:save                 │
│  ┌─────────────────────────────────────┐                 │
│  │        IPC Bridge (preload.ts)      │                 │
│  │     contextBridge.exposeInMainWorld │                 │
│  └─────────────────┬───────────────────┘                 │
└────────────────────┼─────────────────────────────────────┘
                     │  window.electronAPI
┌────────────────────┼─────────────────────────────────────┐
│           Electron 渲染进程 (BrowserWindow)               │
│                    │                                      │
│  ┌─────────────────▼───────────────────┐                 │
│  │           App.tsx (根组件)          │                 │
│  │  标签路由 + 进程匹配调度             │                 │
│  │  监听 process:active IPC 事件       │                 │
│  └───┬─────────┬──────────┬───────────┘                 │
│      │         │          │                              │
│  ┌───▼──┐ ┌───▼───┐ ┌───▼──────┐                       │
│  │Chat  │ │Docs   │ │Settings  │                       │
│  │Panel │ │Manager│ │Panel     │                       │
│  └──────┘ └───────┘ └──────────┘                       │
│      │                                                    │
│  ┌───▼──────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ chatStore    │  │ configStore  │  │ processStore │  │
│  │ 消息列表      │  │ 全局配置      │  │ 进程/规则     │  │
│  │ 流式追加      │  │ 模型列表      │  │ 手动覆盖      │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
└──────────────────────────────────────────────────────────┘
```

### 进程间通信（IPC）模式

主进程 ↔ 渲染进程通过两类 IPC：

| 类型 | 方向 | 用例 |
|------|------|------|
| `ipcMain.handle` + `ipcRenderer.invoke` | 渲染→主→渲染 | 请求-响应：获取配置、保存文件、AI 调用 |
| `webContents.send` + `ipcRenderer.on` | 主→渲染 | 推送：进程切换通知、流式 AI 回调 |

通信在 [preload.ts](electron/preload.ts) 中通过 `contextBridge.exposeInMainWorld` 暴露为 `window.electronAPI`。

---

## 5. Electron 主进程详解

### 5.1 main.ts — 主入口

**文件**: [electron/main.ts](electron/main.ts)

这是整个应用的核心，约 900 行。按功能分为以下模块：

#### 5.1.1 配置存储

```typescript
const store = new Store<AppConfig>({
  defaults: {
    shortcut: 'CommandOrControl+Shift+A',
    defaultProvider: 'openai',
    defaultModel: 'gpt-4o-mini',
    ollamaBaseUrl: 'http://localhost:11434',
    kimiBaseUrl: 'https://api.moonshot.cn/v1',
    deepseekBaseUrl: 'https://api.deepseek.com/v1',
    opacity: 0.95,
    alwaysOnTop: true,
    theme: 'dark',
    categoryRules: [
      { category: '办公', docPath: 'code-standards.md', rolePrompt: '...' },
      { category: '游戏', docPath: 'casual-chat.md', rolePrompt: '...' },
      { category: '娱乐', docPath: 'casual-chat.md', rolePrompt: '...' },
    ],
  },
})
```

`electron-store` 自动将配置序列化为 JSON 文件。**API Key 加密存储**：使用 `safeStorage.encryptString()`，调用 `decryptApiKey()` 读取时解密。

#### 5.1.2 窗口管理

```typescript
function createWindow(): void {
  mainWindow = new BrowserWindow({
    frame: false,          // 无边框窗口
    transparent: true,     // 透明背景（实现半透明效果）
    alwaysOnTop: true,     // 默认置顶
    skipTaskbar: true,     // 不在任务栏显示（仅托盘）
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // 安全隔离
      nodeIntegration: false,  // 不暴露 Node API
    },
  })
}
```

**关键行为**：
- 关闭按钮 → 隐藏而非退出（`close` 事件 → `preventDefault() + hide()`）
- `before-quit` 事件设置 `forceQuit = true`，允许正常退出
- `opacity` 通过 `win.setOpacity()` 动态设置

#### 5.1.3 全局快捷键

```typescript
function registerShortcut(): void {
  globalShortcut.register(shortcut, () => {
    if (mainWindow?.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow?.show()
      mainWindow?.focus()
    }
  })
}
```

快捷键由用户可配置，默认 `Ctrl+Shift+A`。

#### 5.1.4 进程检测与历史记录

```typescript
const detector = new ProcessDetector(
  ['electron.exe', 'ai sidekick.exe'],
  () => mainWindow?.isFocused() ?? false
)

function startProcessDetection(): void {
  detector.start((info: ProcessInfo | null) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('process:active', info)
    }
    if (info) {
      recordProcess(info)  // 写入 process-history.json
    }
  })
}
```

- `ProcessDetector` 每 1s 轮询 `active-win`
- 检测到窗口切换时，2s 防抖后才通知渲染进程
- `recordProcess()` 记录访问次数、首次/末次时间、窗口标题

#### 5.1.5 AI 调用函数

所有 AI 请求统一通过主进程发起（不暴露 API Key 到渲染进程）。

**`getAutoApiConfig()`** — 获取自动化 API 配置：
```
优先级：autoApiEnabled=true → 使用独立 API 配置
回退：  autoApiEnabled=false → 使用聊天 API 配置
       Provider 默认模型映射：DeepSeek→deepseek-v4-flash, Kimi→moonshot-v1-8k
```

**`openaiCompletion()`** — OpenAI 兼容 API 非流式调用：
```typescript
async function openaiCompletion(
  provider: Provider,
  model: string,
  apiKey: string,
  baseUrl: string,
  messages: OpenAIMessage[]
): Promise<string>
```
  - 使用 OpenAI SDK 的 `client.chat.completions.create()`
  - Base URL 映射：OpenAI/kimi/deepseek → `/v1`

**`handlePersonaAnalyze()`** — AI 自动分析进程场景角色：
```typescript
ipcMain.handle('persona:analyze', async (_e, data: { processName, windowTitle }) => {
  // System prompt: 你是一个AI角色分析专家，根据进程名推断用户场景
  // 返回 { rolePrompt: string }
})
```

**`handleClassifyProcesses()`** — AI 自动分类进程：
```typescript
ipcMain.handle('process-history:classify', async (_e, processNames: string[]) => {
  // System prompt 从 process-history.json 动态读取用户自定义分类列表
  // 返回 { "code.exe": "办公", "steam.exe": "游戏" }
  // 错误不再静默吞掉，会 throw 到 UI 层展示
})
```

**`handleSpecGenerate()`** — AI 自动撰写规范文档：
```typescript
ipcMain.on('spec:generate', async (event, { topic, channel }) => {
  // System prompt: "你是一个 AI 助手行为规范撰写专家..."
  // 流式输出到渲染进程的指定 channel
})
```

#### 5.1.6 配置迁移

```typescript
function migrateConfig(): void {
  // v0.2.0 → v0.2.1: rules[] → categoryRules[]
  // 查找每个旧规则的进程归属分类 → 去重后生成 categoryRules
}
```

在 `app.whenReady()` 中先于其他逻辑执行。

#### 5.1.7 生命周期

```
app.whenReady()
  → ensureDocsDir()          // 创建 userData/docs/
  → migrateConfig()          // 配置迁移
  → createWindow()           // 创建 BrowserWindow
  → createTray(mainWindow!)  // 创建系统托盘
  → registerShortcut()       // 注册全局快捷键
  → registerIpc()            // 注册所有 IPC handler
  → startProcessDetection()  // 启动进程检测

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  detector.stop()
  destroyTray()
})
```

### 5.2 process-detector.ts — 进程检测器

**文件**: [electron/process-detector.ts](electron/process-detector.ts)

类 `ProcessDetector` 的完整工作流程：

```
轮询间隔 1s → activeWin() 获取前台窗口
  │
  ├─ 窗口不存在 → emitSwitch(null)
  │
  ├─ 进程名在 ignoreNames 中（已标准化去 .exe）→ 跳过
  │
  ├─ 进程名变化 → 启动 2s 防抖计时器
  │                └─ 到期后 → emitSwitch(info) + 记录 lastExternalProcess
  │
  └─ 进程名未变化 → 不触发
```

**关键设计决策**：
- `ignoreNames` 在构造函数中统一 `toLowerCase().replace(/\.exe$/, '')` 标准化，因为 `active-win` 在 Windows 上返回的进程名不含 `.exe` 后缀
- 防抖避免用户 Alt+Tab 快速切换时频繁触发 AI 分析
- `getLastExternalProcess()` 在侧边栏隐藏时保留最后的外部进程

### 5.3 preload.ts — IPC 桥梁

**文件**: [electron/preload.ts](electron/preload.ts)

通过 `contextBridge.exposeInMainWorld('electronAPI', { ... })` 暴露以下 API：

```
getConfig()             → ipcRenderer.invoke('config:get')
saveConfig(partial)     → ipcRenderer.invoke('config:save', partial)
getAvailableModels()    → ipcRenderer.invoke('models:available')
chatStream(params, onChunk, onDone, onError) → ipcRenderer.invoke('chat:stream', ...)
analyzePersona(data)    → ipcRenderer.invoke('persona:analyze', data)
listDocs()              → ipcRenderer.invoke('docs:list')
loadDoc(filename)       → ipcRenderer.invoke('docs:load', filename)
saveDoc(filename, content) → ipcRenderer.invoke('docs:save', ...)
deleteDoc(filename)     → ipcRenderer.invoke('docs:delete', filename)
generateSpec(topic, onChunk, onDone, onError) → ipcRenderer.on('spec:chunk', ...)
getProcessHistory()     → ipcRenderer.invoke('process-history:get')
saveProcessHistory(data) → ipcRenderer.invoke('process-history:save', data)
classifyProcesses(names) → ipcRenderer.invoke('process-history:classify', names)
getProcessCategory(name) → ipcRenderer.invoke('process-history:get-category', name)
toggleWindow()          → ipcRenderer.invoke('window:toggle')
onActiveProcess(cb)     → ipcRenderer.on('process:active', cb) + 取消订阅函数
```

### 5.4 tray.ts — 系统托盘

**文件**: [electron/tray.ts](electron/tray.ts)

托盘菜单项：
- **AI Sidekick**（标签）
- **显示窗口** → 显示 mainWindow 并聚焦
- **切换置顶** → 切换 alwaysOnTop 状态
- **退出** → `app.quit()`（先触发 `before-quit` 设置 `forceQuit=true`）

`destroyTray()` 在 `will-quit` 中调用，确保资源清理。

---

## 6. 渲染进程 — React 组件详解

### 6.1 App.tsx — 根组件（核心调度）

**文件**: [src/App.tsx](src/App.tsx)

**职责**：
1. **初始化**：加载配置 → 加载模型列表 → 初始化 Zustand stores
2. **进程匹配调度**：监听 `process:active` → 查分类 → 查规则 → 加载文档 → 注入系统消息 / AI 自动分析
3. **标签路由**：chat / docs / process / settings 四个标签页

**进程匹配完整流程**：
```
process:active 事件触发
  │
  ├─ setActiveProcess(info)  ← 更新进程状态
  │
  └─ 查进程分类：getProcessCategory(processName)
       │
       ├─ 找到分类 → 查 categoryRules
       │     │
       │     ├─ 找到规则 → setActiveRule + loadDoc + addMessage(system)
       │     │              └─ 消息内容: rolePrompt + 截断后的规范文档
       │     │
       │     └─ 未找到规则（有分类但无规则）→ AI 自动分析
       │           └─ analyzePersona → addMessage(system)
       │
       └─ 未分类 → AI 自动分析
             └─ analyzePersona → addMessage(system)
                  └─ 失败时静默，不报错
```

**标签配置**：
```
💬 对话   → ChatPanel
📋 规范   → DocManager（含子标签：文档列表 | 分类规则）
📊 进程   → ProcessHistory
⚙️ 设置   → SettingsPanel（含子标签：API配置 | 模型 | 外观 | 自动化）
```

**依赖的 Stores**：`configStore`、`processStore`、`chatStore`

### 6.2 ChatPanel.tsx — 对话面板

**文件**: [src/components/ChatPanel.tsx](src/components/ChatPanel.tsx)

**功能**：
- 顶部：Provider 下拉 + Model 下拉，Provider 切换时自动选第一个可用模型
- 中间：消息列表（过滤掉系统消息不显示），自动滚动底部
- 底部：`textarea` 输入框，Enter 发送 / Shift+Enter 换行

**消息发送流程**：
```
用户输入 → handleSend()
  │
  ├─ 构建 apiMessages：
  │   1. 如果有 loadedDoc + activeRule → 插入 system 消息
  │   2. 拼接历史消息（排除 system 和 __streaming__）
  │   3. 添加当前 user 消息
  │
  ├─ addMessage(user)     → UI 立即渲染用户消息
  ├─ setLoading(true)
  │
  └─ api.chatStream(params, onChunk, onDone, onError)
       ├─ onChunk → appendToLastAssistant(chunk) → 流式更新 UI
       ├─ onDone  → finalizeStreaming() → 将 __streaming__ 转为正式消息
       └─ onError → setError(err)
```

**流式更新机制**：
- 首个 chunk → `appendToLastAssistant` 创建 `id: '__streaming__'` 的消息
- 后续 chunk → 找到 `__streaming__` 消息，追加内容
- 完成 → `finalizeStreaming` 将 `__streaming__` 的 id 替换为正式 `genId()`

### 6.3 MessageBubble.tsx — 消息气泡

**文件**: [src/components/MessageBubble.tsx](src/components/MessageBubble.tsx)

**角色标签**：user → "你"，assistant → "AI"，system → "系统"

**渲染策略**：
- `role === 'system'`：纯文本 + 小字体 + `pre-wrap`
- 其他角色：ReactMarkdown + remarkGfm + Prism.js 代码高亮

**代码高亮实现**：
```typescript
components={{
  code({ className, children, ...props }) {
    const match = /language-(\w+)/.exec(className || '')
    const isInline = !match && !props.node  // 判断是否行内代码
    if (isInline) return <code>{children}</code>
    return <SyntaxHighlighter language={match[1] || 'text'} style={oneDark} />
  }
}}
```

### 6.4 DocManager.tsx — 规范文档管理

**文件**: [src/components/DocManager.tsx](src/components/DocManager.tsx)

**子标签**：
- **文档列表**：展示 `docs/` 目录下所有文件，支持新建/编辑/删除
- **分类规则**：嵌入 `CategoryRules` 组件

**功能说明横幅**：
> 规范文档是 AI 助手的「行为手册」。当检测到活跃进程时，系统根据进程分类自动加载对应文档，将其作为对话上下文注入给 AI，确保回复风格符合当前场景要求。

**AI 撰写流程**：
```
用户输入主题 → 点击"开始生成"
  │
  ├─ 创建空编辑器（readonly）
  │
  └─ ipcRenderer.on('spec:chunk', onChunk)
       └─ 逐 chunk 填充 editorContent → 流式显示
  └─ onDone → 解锁编辑
  └─ onError → append 错误信息
```

**编辑器状态机**：
- `null` → 列表视图
- `'__new__'` → 新建文档
- `'__generating__'` → AI 撰写中（textarea 只读）
- 文件名 → 编辑已有文档

### 6.5 CategoryRules.tsx — 分类规则

**文件**: [src/components/CategoryRules.tsx](src/components/CategoryRules.tsx)

**数据结构**：
```typescript
interface CategoryRule {
  category: string   // 分类名（如 "办公"、"游戏"）
  docPath: string    // 规范文档文件名
  rolePrompt: string // AI 角色提示词
}
```

**核心逻辑**：
1. 从 `process-history.json` 读取全部分类列表 (`historyCategories`)
2. 从 `config.categoryRules` 读取已配置规则
3. 计算差值 `missingCategories`：有分类但无规则的项
4. 差值项显示为虚线边框提示条，点击自动添加规则

**保存**：`handleSave` 将 `config.categoryRules` 序列化保存到 electron-store。

### 6.6 ProcessHistory.tsx — 进程历史

**文件**: [src/components/ProcessHistory.tsx](src/components/ProcessHistory.tsx)

**功能**：
- 进程列表：按最近使用降序，显示图标/名称/分类/访问次数/最后时间
- 选中进程：可编辑分类、添加备注、删除记录
- AI 自动分类：发送未分类进程名到 AI → 解析 JSON → 更新
- 分类管理：默认 3 类（游戏/办公/娱乐），支持自定义添加/删除

**分类系统**：
- `process-history.json.categories`：用户自定义分类列表
- 默认分类不可删除（`DEFAULT_CATEGORIES` 保护）
- 删除自定义分类时会清除该分类下所有进程的归属

### 6.7 SettingsPanel.tsx — 设置面板

**文件**: [src/components/SettingsPanel.tsx](src/components/SettingsPanel.tsx)

**二级导航**：API 配置 / 模型 / 外观 / 自动化

**保存机制**：
```typescript
const handleSave = async () => {
  // 1. 收集所有字段到 updates
  // 2. api.saveConfig(updates) → 写入 electron-store
  // 3. setConfig(updatedConfig) → 同步更新 Zustand（防止界面回退）
}
```

**自动化 API 配置**：
- 开关控制是否使用独立 API Key/Provider/Model
- 关闭时：分类/分析/撰写自动复用聊天 API 配置
- Model 字段为下拉选择（从 `models` store 动态读取）

### 6.8 DocIndicator.tsx — 指示器

**文件**: [src/components/DocIndicator.tsx](src/components/DocIndicator.tsx)

纯信息展示组件，无交互按钮：

```
🖥️ 活跃进程: Code.exe              ← 无规则匹配时
🖥️ 规则: 你是一个专业的办公助手...  ← 命中分类规则时
💤 等待检测活跃进程...              ← 无活跃进程时
```

### 6.9 SidebarHeader.tsx — 侧边栏头部

**文件**: [src/components/SidebarHeader.tsx](src/components/SidebarHeader.tsx)

- 标题栏：`⚡ AI Sidekick`
- 置顶按钮（📌）：预留扩展
- 隐藏按钮（✕）：调用 `api.toggleWindow()`

---

## 7. 状态管理 — Zustand Stores

项目使用 Zustand 进行轻量级全局状态管理，无 Provider 包裹，直接通过 hook 访问。

### 7.1 chatStore.ts

**文件**: [src/stores/chatStore.ts](src/stores/chatStore.ts)

| 状态 | 类型 | 说明 |
|------|------|------|
| `messages` | `ChatMessage[]` | 所有消息（含 system 和 streaming） |
| `isLoading` | `boolean` | AI 是否正在生成 |
| `streamingContent` | `string` | 当前流式内容（未使用，由 messages 中的 `__streaming__` 代替） |
| `error` | `string \| null` | 错误信息 |

| 操作 | 说明 |
|------|------|
| `addMessage(msg)` | 追加消息到列表末尾 |
| `clearMessages()` | 清除除系统消息外的所有消息 |
| `appendToLastAssistant(chunk)` | 流式追加：首次创建 `__streaming__` 消息，后续追加内容 |
| `finalizeStreaming()` | 将 `__streaming__` 转为正式 id，`isLoading = false` |

**ID 生成**：`msg_${timestamp}_${autoIncrement}`，通过闭包变量 `msgId` 保证唯一性。

### 7.2 configStore.ts

**文件**: [src/stores/configStore.ts](src/stores/configStore.ts)

| 状态 | 类型 | 说明 |
|------|------|------|
| `config` | `AppConfig \| null` | 全局配置对象 |
| `models` | `AvailableModels` | 各 Provider 可用模型列表 `{ openai: ['gpt-4o', ...], ... }` |
| `activeTab` | `'chat' \| 'docs' \| 'process' \| 'settings'` | 当前标签页 |
| `activeProvider` | `Provider` | 当前选中的 AI 提供商 |
| `activeModel` | `string` | 当前选中的模型名称 |

| 操作 | 说明 |
|------|------|
| `setConfig(cfg)` | 设置配置并初始化 `activeProvider`/`activeModel` |
| `updateRule` / `addRule` / `removeRule` | v0.2.0 遗留（进程规则），保留兼容 |
| `updateCategoryRule` / `addCategoryRule` / `removeCategoryRule` | v0.2.1 分类规则 CRUD |

**关键设计**：`activeProvider` 和 `activeModel` 存储在全局 store 而非 ChatPanel 的 local state，避免了切换标签页后模型选择丢失的问题。

### 7.3 processStore.ts

**文件**: [src/stores/processStore.ts](src/stores/processStore.ts)

| 状态 | 类型 | 说明 |
|------|------|------|
| `activeProcess` | `ProcessInfo \| null` | 当前活跃进程 |
| `activeRule` | `DocRule \| null` | 匹配到的分类规则 |
| `loadedDoc` | `string \| null` | 已加载的规范文档内容 |
| `persona` | `{ rolePrompt, isAuto } \| null` | AI 自动分析结果（当前未在 UI 展示） |

---

## 8. IPC 通信协议

### 8.1 请求-响应协议（ipcMain.handle）

| channel | 参数 | 返回值 | 用途 |
|---------|------|--------|------|
| `config:get` | — | `AppConfig` | 获取全局配置 |
| `config:save` | `Partial<AppConfig>` | `boolean` | 保存配置（API Key 自动加密） |
| `models:available` | — | `AvailableModels` | 获取各 Provider 模型列表 |
| `chat:stream` | `{ model, provider, messages }` + 回调 channel | void | 流式聊天（结果通过回调 push） |
| `persona:analyze` | `{ processName, windowTitle }` | `{ rolePrompt }` | AI 分析进程场景 |
| `docs:list` | — | `string[]` | 列出规范文档 |
| `docs:load` | `filename` | `string \| null` | 读取文档内容 |
| `docs:save` | `filename, content` | `boolean` | 保存文档 |
| `docs:delete` | `filename` | `boolean` | 删除文档 |
| `process-history:get` | — | `ProcessHistoryData` | 读取进程历史 |
| `process-history:save` | `ProcessHistoryData` | `boolean` | 保存进程历史 |
| `process-history:classify` | `string[]` | `Record<string, string>` | AI 分类进程 |
| `process-history:get-category` | `string` | `string \| null` | 查询单个进程分类 |
| `window:toggle` | — | void | 切换窗口显示/隐藏 |

### 8.2 推送协议（webContents.send）

| channel | 数据 | 用途 |
|---------|------|------|
| `process:active` | `ProcessInfo \| null` | 前台进程变化通知 |
| `chat:chunk` | `string` | 聊天流式 chunk |
| `chat:done` | — | 流式完成 |
| `chat:error` | `string` | 流式错误 |
| `spec:chunk` | `string` | AI 撰写流式 chunk |
| `spec:done` | — | 撰写完成 |
| `spec:error` | `string` | 撰写错误 |

---

## 9. 核心数据流

### 9.1 进程检测 → AI 角色注入（完整链路）

```
ProcessDetector.poll() (1s 间隔)
  │
  ├─ activeWin() 获取前台窗口
  │   返回: win.owner.name ("Code"), win.title ("App.tsx - AI_Sidekick")
  │
  ├─ 标准化过滤: name 转为小写 → 检查 ignoreNames
  │   ignoreNames = ['electron', 'ai sidekick'] (已去 .exe 后缀)
  │
  ├─ 防抖: 2s 内无新变化才向下传递
  │
  └─ webContents.send('process:active', info)
       │
       ▼
  App.tsx useEffect 回调
       │
       ├─ setActiveProcess(info)
       │
       ├─ getProcessCategory(info.name)
       │    ↓ 查 process-history.json
       │    找到 → "办公"
       │
       ├─ 查 config.categoryRules
       │    找到 r.category === "办公"
       │    r.docPath = "code-standards.md"
       │    r.rolePrompt = "你是一个专业的办公助手..."
       │
       ├─ loadDoc("code-standards.md")
       │    ↓ 截断 2000 字符
       │
       └─ addMessage({
            role: 'system',
            content: `${rolePrompt}\n\n参考规范文档:\n${docContent}`
          })
            │
            ▼
     ChatPanel 发送消息时 → apiMessages 中插入此 system 消息
       │
       ▼
     AI 回复 → 遵循角色提示词 + 参考规范文档
```

### 9.2 流式聊天（完整链路）

```
ChatPanel.handleSend()
  │
  ├─ 构建 apiMessages = [system, ...history, user]
  │
  └─ ipcRenderer.invoke('chat:stream', { model, provider, messages })
       │
       ▼
  main.ts handleChatStream()
       │
       ├─ getConfig() → 根据 provider 获取 apiKey + baseUrl
       │
       ├─ OpenAI 兼容 Provider:
       │   new OpenAI({ apiKey, baseURL }) → client.chat.completions.create({
       │     model, messages, stream: true
       │   })
       │   for await (const chunk of stream) {
       │     event.sender.send('chat:chunk', chunk.choices[0]?.delta?.content || '')
       │   }
       │
       └─ Ollama Provider:
            fetch(`${baseUrl}/api/chat`, { stream: true })
              → 逐行读取 NDJSON → parse → send('chat:chunk', delta)
       │
       ▼
  preload.ts onChunk(chunk) 回调
       │
       ▼
  ChatPanel:
    appendToLastAssistant(chunk)
       ├─ 首次: 创建 { id: '__streaming__', role: 'assistant', content: chunk }
       └─ 后续: 找到 __streaming__ → 追加 content
       │
       ▼
  finalizeStreaming():
    __streaming__ → { id: genId(), ... }
    isLoading = false
```

### 9.3 AI 进程分类（完整链路）

```
ProcessHistory.handleClassify()
  │
  ├─ 筛选未分类进程 → ['steam.exe', 'Code.exe', ...]
  │
  └─ ipcRenderer.invoke('process-history:classify', processNames)
       │
       ▼
  main.ts handleClassifyProcesses()
       │
       ├─ getAutoApiConfig() → { provider, model, apiKey, baseUrl }
       ├─ 读取 process-history.json.categories → ['游戏','办公','娱乐']
       │
       ├─ System prompt:
       │   "你是进程分类器。可用类别：游戏, 办公, 娱乐
       │    示例: {\"Code.exe\": \"办公\"}"
       │
       ├─ User prompt: "请分类: steam.exe, Code.exe, ..."
       │
       ├─ openaiCompletion → AI 返回 JSON 字符串
       │
       ├─ 提取 JSON（兼容 ```json``` 包裹和裸 { ... }）
       │
       ├─ 验证：过滤不在 categories 中的类别，模糊匹配相似名称
       │
       └─ return { "steam.exe": "游戏", "Code.exe": "办公" }
            │
            ▼
  ProcessHistory:
    更新 entries → saveProcessHistory → 刷新 UI
```

---

## 10. 配置系统

### 10.1 AppConfig 完整类型

```typescript
interface AppConfig {
  shortcut: string                      // 全局快捷键
  defaultProvider: Provider             // 默认 AI 提供商
  defaultModel: string                  // 默认模型
  ollamaBaseUrl: string                 // Ollama 地址
  kimiBaseUrl: string                   // Kimi Base URL
  deepseekBaseUrl: string               // DeepSeek Base URL
  apiKeys: Record<Provider, string>     // 已加密的 API Keys
  theme: 'light' | 'dark'              // 主题（保留）
  opacity: number                       // 窗口不透明度 (0.5-1.0)
  alwaysOnTop: boolean                  // 是否置顶
  rules: DocRule[]                      // v0.2.0 旧规则（保留兼容）
  categoryRules: CategoryRule[]         // v0.2.1 分类规则
  autoApiEnabled: boolean               // 是否启用独立自动化 API
  autoApiProvider: Provider             // 自动化 API Provider
  autoApiModel: string                  // 自动化 API Model
  autoApiKey: string                    // 自动化 API Key（加密存储）
  autoApiBaseUrl: string                // 自动化 API Base URL
  personaCache: Record<string, { rolePrompt, timestamp }>  // 角色分析缓存
}
```

### 10.2 API Key 安全

```typescript
function decryptApiKey(encrypted: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return safeStorage.decryptString(Buffer.from(encrypted, 'hex'))
  }
  return atob(encrypted)  // 降级方案
}

function encryptApiKey(plain: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return safeStorage.encryptString(plain).toString('hex')
  }
  return btoa(plain)
}
```

`electron-store` 配置本身使用内置加密，API Key 额外使用 `safeStorage` 二次加密。

### 10.3 Provider 默认模型映射

当自动化 API 关闭（回退到聊天配置）时，各 Provider 使用专属默认模型：

```typescript
const PROVIDER_DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  kimi: 'moonshot-v1-8k',
  deepseek: 'deepseek-v4-flash',
  ollama: 'llama3',
}
```

避免将 `gpt-4o-mini` 发送到 DeepSeek API 导致 400 错误。

### 10.4 文档存储

- 用户文档：`app.getPath('userData')/docs/` — 运行时 `ensureDocsDir()` 创建
- 预设文档：`docs/presets/` — 打包时通过 `extraResources` 复制到 `resources/docs/presets/`
- 进程历史：`userData/process-history.json` — JSON 文件

---

## 11. AI 提供商适配

### 11.1 Base URL 映射

```typescript
const PROVIDER_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  kimi: 'https://api.moonshot.cn/v1',
  deepseek: 'https://api.deepseek.com/v1',
}
```

OpenAI SDK 会在 baseURL 后拼接 `/chat/completions`，所以必须包含 `/v1`。

### 11.2 流式调用差异

**OpenAI / Kimi / DeepSeek**（统一）：
```typescript
const client = new OpenAI({ apiKey, baseURL })
const stream = await client.chat.completions.create({
  model, messages, stream: true
})
for await (const chunk of stream) {
  const content = chunk.choices[0]?.delta?.content || ''
  event.sender.send('chat:chunk', content)
}
```

**Ollama**（自定义）：
```typescript
const response = await fetch(`${baseUrl}/api/chat`, { stream: true })
// 逐行读取 NDJSON → JSON.parse → message.content → send chunk
```

### 11.3 模型列表获取

- **OpenAI**：`client.models.list()` → 过滤 `gpt-` 前缀 → 排序
- **Kimi**：不调用 API，返回预设列表 `['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k']`
- **DeepSeek**：`client.models.list()` 失败 → 回退预设 `['deepseek-v4-pro', 'deepseek-v4-flash']`
- **Ollama**：`fetch('http://localhost:11434/api/tags')` → 解析 → 失败返回 `['llama3']`

这些模型列表在应用启动时通过 `config:save` 回调自动获取并存入 Zustand。

---

## 12. 构建与打包

### 12.1 构建流程

```
npm run dist:win
  ├─ build:renderer    → vite build            → dist-renderer/
  ├─ build:electron    → tsc -p tsconfig.electron.json → dist-electron/
  └─ electron-builder --win
       ├─ 复制 dist-electron/ + dist-renderer/ + docs/presets/
       ├─ 打包为 ASAR
       ├─ 生成 NSIS 安装程序
       └─ 输出到 release/
```

### 12.2 electron-builder 配置关键项

| 配置 | 值 | 说明 |
|------|-----|------|
| `npmRebuild` | `false` | 跳过 native 模块编译（`active-win` 预编译了 win32-x64） |
| `signAndEditExecutable` | `false` | 跳过代码签名（未配置证书） |
| `oneClick` | `false` | 允许用户选择安装目录 |
| `perMachine` | `false` | 仅当前用户安装 |
| `output` | `release` | 安装包输出目录 |

### 12.3 开发模式

```
npm run dev
  └─ concurrently
       ├─ vite (port 5173, strictPort) → HMR 前端
       └─ wait-on http://localhost:5173
            └─ tsc -p tsconfig.electron.json
                 └─ electron .
```

Vite 严格绑定 5173 端口（`strictPort: true`），避免自动跳转到其他端口。如果端口被占用需手动清理。

---

## 13. 开发工作流

### 13.1 新增功能的标准步骤

1. **类型定义**：在 [electron.d.ts](src/types/electron.d.ts) 添加接口/类型
2. **IPC Handler**（如需要）：在 `main.ts` 的 `registerIpc()` 中注册
3. **preload 暴露**：在 `preload.ts` 中挂载到 `electronAPI`
4. **Store 扩展**（如需要）：在对应 Zustand store 中添加状态/方法
5. **组件实现**：创建/修改 `src/components/` 下的文件
6. **App.tsx 集成**：注册标签、连接数据流
7. **TypeScript 检查**：`npx tsc --noEmit`

### 13.2 调试技巧

- **主进程日志**：`console.log` 输出到 Electron 终端
- **渲染进程调试**：`Ctrl+Shift+I` 打开 DevTools（需在 `main.ts` 临时注释 `frame: false`）
- **配置调试**：`electron-store` 数据在 `%APPDATA%/ai-sidekick/` 下

### 13.3 常见问题排查

| 问题 | 可能原因 | 排查步骤 |
|------|----------|----------|
| AI 调用失败 | API Key 未配置/无效 | 检查设置 → API 配置 → 确认 Key 已保存 |
| 进程不切换 | Electron 自身被识别 | 确认 ignoreNames 包含 `electron` 和 `ai sidekick` |
| 设置保存后回退 | Zustand 未同步更新 | `handleSave` 必须同时 `setConfig()` |
| 端口 5173 被占用 | 上次 dev 未完全退出 | `taskkill /F /IM node.exe` |

---

## 14. 已知问题与设计决策

### 14.1 设计决策记录

| 决策 | 原因 |
|------|------|
| AI 调用走主进程 | 避免 API Key 暴露到渲染进程的安全风险 |
| `contextIsolation: true` | Electron 安全最佳实践，渲染进程只能通过 preload 访问主进程功能 |
| 窗口关闭=隐藏、托盘退出=真正退出 | 侧边栏助手需要后台运行，用户通过快捷键或托盘控制 |
| Zustand 而非 Redux | 项目规模小，Zustand 无需 Provider，学习成本低 |
| 流式 AI 通过 IPC 回调实现 | Electron IPC 不支持 streaming response，使用 chunk-by-chunk callback |
| `process-history.json` 用 JSON 而非 electron-store | 存储结构较复杂（嵌套数组），分离存储便于迁移和导出 |
| `active-win` 的 `.exe` 后缀问题 | Windows 上该库返回的进程名不含 `.exe`，需在 constructor 中统一标准化 |

### 14.2 当前已知限制

1. **Kimi/DeepSeek 模型列表**部分使用预设列表而非实时 API 查询（API 兼容性问题）
2. **窗口透明度**在 `alwaysOnTop: false` 时可能导致置顶功能无法正常切换
3. **NPX 错误 `ELECTRON_MIRROR`**：`.npmrc` 中的环境配置与新版 npm 不兼容，不影响功能
4. **Dev 端口冲突**：`strictPort: true` 后端口被占会导致启动失败，需手动清理

---

## 附录 A: 类型系统速查

所有公共类型定义在 [src/types/electron.d.ts](src/types/electron.d.ts)：

```typescript
type Provider = 'openai' | 'ollama' | 'kimi' | 'deepseek'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

interface ProcessInfo {
  name: string
  title: string
  owner: { name: string; path: string }
}

interface DocRule {
  processName: string
  docPath: string
  rolePrompt: string
}

interface CategoryRule {
  category: string
  docPath: string
  rolePrompt: string
}

interface ProcessHistoryEntry {
  processName: string
  windowTitle: string
  category: string
  firstSeen: number
  lastSeen: number
  visitCount: number
  userNotes: string
}

interface ProcessHistoryData {
  version: number
  entries: ProcessHistoryEntry[]
  categories: string[]
}

interface AvailableModels {
  openai: string[]
  ollama: string[]
  kimi: string[]
  deepseek: string[]
}
```

## 附录 B: CSS 变量体系

定义在 `App.css` 的 `:root` 中：

```css
--bg-primary: #1a1b23      /* 主背景 */
--bg-secondary: #22232d    /* 次级背景 */
--bg-tertiary: #2a2b37     /* 三级背景 */
--text-primary: #e4e4ef    /* 主文字 */
--text-secondary: #9d9db5  /* 次级文字 */
--text-muted: #6b6b80      /* 弱化文字 */
--accent: #6c5ce7          /* 主题色（紫色） */
--accent-hover: #7c6ff0    /* 主题色悬停 */
--border: #33344a          /* 边框 */
--danger: #e74c3c          /* 危险色 */
--success: #2ecc71         /* 成功色 */
--radius: 8px              /* 圆角 */
--font-mono: 'Cascadia Code', 'Fira Code', ...  /* 等宽字体 */
```
