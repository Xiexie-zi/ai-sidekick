# AI Sidekick v0.2.0 更新需求文档（完整版）

**版本**: v0.1.0 → v0.2.0  
**日期**: 2026-06-09  
**状态**: 需求评审

---

## 1. 总览

| 类型 | 编号 | 标题 | 优先级 |
|------|------|------|--------|
| Bug | B1 | 聚焦侧边栏时进程变为 electron.exe | P0 |
| Bug | B2 | 界面文本无法选中/复制 | P0 |
| Bug | B3 | 模型/Provider 选择在切标签时丢失 | P0 |
| 功能 | F7 | 智能角色分析 (Smart Persona) | P1 |
| 功能 | F8 | 进程历史记录 + AI 分类 | P1 |
| 功能 | F9 | AI 自动撰写规范文档 | P2 |
| 功能 | F10 | 分类专用 API 配置 | P1 |

---

## 2. Bug 修复详情

### B1: 聚焦侧边栏时进程检测变为 electron.exe

**现象**: 用户在侧边栏输入框打字时，`active-win` 检测到前台窗口变为 AI Sidekick 自身，返回 `electron.exe`，导致进程感知功能误触发。

**根因**: [process-detector.ts](electron/process-detector.ts) 未过滤自身进程。`active-win` 返回当前前台窗口信息，侧边栏获得焦点后自然返回 `electron.exe`。

**方案**:

```
检测到 electron.exe → 判断当前是否侧边栏获得焦点
  ├── 是 → 保留上一个外部进程（不变更 activeProcess）
  └── 否 → 正常处理（用户可能在看另一个 Electron 应用）
```

**实现要点**:
1. `ProcessDetector` 构造函数接收 `ignoreNames: string[]` 参数，默认 `['electron.exe']`
2. 主进程通过 `mainWindow.isFocused()` 判断侧边栏是否在前台
3. 若侧边栏在前台且检测到自身进程，跳过更新，保留 `lastExternalProcess`
4. 新增 `lastExternalProcess` 字段缓存上一个外部进程

**改动文件**:
- [electron/process-detector.ts](electron/process-detector.ts) — 核心逻辑
- [electron/main.ts](electron/main.ts) — 传入 window 引用 + 自身进程名

**可行性**: 高。逻辑简单，仅需 ~20 行新增代码。

---

### B2: 界面文本无法选中/复制

**现象**: 聊天消息、AI 回复中的代码块、任何界面文本均无法选中复制。

**根因**: [App.css#L37](src/App.css#L37) 在全局 `html, body, #root` 上设置 `user-select: none`，影响所有子元素。

**方案**: 保持全局 `user-select: none`（防止拖拽窗口时误选），在以下区域开放选中：

| 区域 | CSS 选择器 | 行为 |
|------|-----------|------|
| 消息内容 | `.message-content` | `user-select: text` |
| 用户消息 | `.message.user .message-content` | `user-select: text` |
| AI 消息 | `.message.assistant .message-content` | `user-select: text` |
| 错误提示 | `.error-toast` | `user-select: text` |
| 文档编辑器 | `.doc-editor-textarea, .doc-editor-filename` | 保持默认（已经是 input/textarea） |
| 设置输入框 | `.settings-input` | 保持默认（已经是 input） |
| 代码块 | `.message-content pre, .message-content code` | `user-select: text` |

**改动文件**: 仅 [App.css](src/App.css)，约 10 行。

**可行性**: 极高。纯 CSS 改动，零风险。

---

### B3: 模型/Provider 在切标签时丢失

*(同上一版文档，此处简述)*

**根因**: [App.tsx#L109](src/App.tsx#L109) 条件渲染导致 ChatPanel 卸载重建。

**方案**: `selectedProvider` / `selectedModel` 提升到 `configStore` 全局状态。

**改动文件**: [App.tsx](src/App.tsx) + [ChatPanel.tsx](src/components/ChatPanel.tsx) + [configStore.ts](src/stores/configStore.ts)

**可行性**: 高。

---

## 3. 新功能详情

### F7: 智能角色分析 (Smart Persona)

*(同上一版文档，此处简述核心设计)*

```
进程切换 → rules 表精确匹配？
  ├── 命中 → 使用预设 rolePrompt（不动）
  └── 未命中 → 调用 AI 分析 → 生成动态 rolePrompt → 缓存 24h
```

**交互**:
- DocIndicator 显示 AI 分析结果 + `[采纳] [重新分析] [手动覆盖]`
- 分析失败静默降级为通用 prompt
- 使用当前选中的 Provider（与聊天同源，不增加配置）

**可行性**: 高。

---

### F8: 进程历史记录 + AI 分类

#### 8.1 功能描述

自动记录用户活跃过的所有进程，存储为本地文件。用户可编辑、分类。提供「AI 自动分类」按钮，一键将进程按类别分组（开发工具、办公软件、浏览器、设计工具等）。

#### 8.2 数据存储

**新建文件**: `{userData}/process-history.json`

```json
{
  "version": 1,
  "entries": [
    {
      "processName": "Code.exe",
      "windowTitle": "AI_Sidekick - Visual Studio Code",
      "category": "开发工具",
      "firstSeen": 1717920000000,
      "lastSeen": 1718000000000,
      "visitCount": 42,
      "userNotes": ""
    },
    {
      "processName": "chrome.exe",
      "windowTitle": "GitHub - Google Chrome",
      "category": "浏览器",
      "firstSeen": 1717920000000,
      "lastSeen": 1718000000000,
      "visitCount": 156,
      "userNotes": ""
    }
  ]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `processName` | string | 进程名（主键，去重依据） |
| `windowTitle` | string | 最近一次窗口标题 |
| `category` | string | 用户或 AI 分类标签 |
| `firstSeen` | number | 首次检测时间戳 |
| `lastSeen` | number | 最近一次检测时间戳 |
| `visitCount` | number | 累计检测次数（粗略活跃度） |
| `userNotes` | string | 用户备注 |

#### 8.3 记录逻辑

```
[1] 进程检测到 Code.exe
        ↓
[2] process-history.json 中查找 Code.exe
        ├── 存在 → 更新 lastSeen, visitCount++, windowTitle
        └── 不存在 → 新建条目，firstSeen = now
```

- 忽略自身进程（electron.exe）
- 忽略短暂进程（累计检测 < 3 次的不写入，避免噪音）
- 最多保留 200 条记录（LRU 淘汰）

#### 8.4 编辑界面

在「规范」标签旁新增「进程」标签，或集成到现有 DocManager 中：

```
┌────────────────────────────────────────────────────┐
│ [对话] [规范] [进程] [设置]                          │
├────────────────────────────────────────────────────┤
│                                                    │
│  进程历史记录                        [AI 自动分类]    │
│  ┌──────────────────────────────────────────────┐  │
│  │ Code.exe           开发工具        访问 42 次  │  │
│  │ chrome.exe         浏览器          访问 156 次 │  │
│  │ WINWORD.EXE        办公软件        访问 12 次  │  │
│  │ figma.exe          -未分类-        访问 8 次   │  │
│  │ ...                                          │  │
│  └──────────────────────────────────────────────┘  │
│                                                    │
│  编辑选中条目:                                       │
│  分类: [开发工具 ▾]        备注: [____________]      │
│              [保存] [删除]                           │
└────────────────────────────────────────────────────┘
```

**可行性**: 高。「进程」标签复用现有 TabButton 组件，编辑界面复用 DocManager 的列表+编辑模式。

#### 8.5 AI 自动分类

**触发**: 点击「AI 自动分类」按钮。

**流程**:

```
[1] 收集所有 category 为空的 entries
        ↓
[2] 构建分类 prompt:
    "请将以下进程按类别分组，返回 JSON 格式：
     { 'Code.exe': '开发工具', 'chrome.exe': '浏览器', ... }
     
     可用类别：开发工具, 办公软件, 浏览器, 设计工具,
     通讯工具, 媒体播放, 系统工具, 游戏, 其他"
        ↓
[3] 调用分类专用 API（F10）或当前聊天 API
        ↓
[4] 解析返回 JSON → 更新 process-history.json
        ↓
[5] 刷新列表
```

**容错**: JSON 解析失败时提示用户重试，不覆盖已有分类。

**可行性**: 高。复用现有 AI 调用基础设施。JSON 解析需 try-catch 包装。

---

### F9: AI 自动撰写规范文档

#### 9.1 功能描述

在「规范」管理页面新增「AI 自动撰写」按钮。用户输入主题（如「React 代码规范」），AI 自动生成完整的规范文档。

#### 9.2 交互流程

```
规范页面 → 点击「AI 自动撰写」
  → 弹出输入框: "输入规范主题..."
    → 用户输入: "React 函数组件最佳实践"
      → 调用 AI（使用分类专用 API 或聊天 API）
        → 流式输出到编辑器（同聊天流式）
          → 用户审阅 → [保存] 或 [放弃]
```

#### 9.3 生成 Prompt 模板

```
system: 你是一个技术文档撰写专家。请根据用户提供的主题，
        生成一份结构完整、内容专业的规范文档（Markdown 格式）。
        包含：概述、核心原则、具体规范、示例代码、常见误区。

user: 请撰写一份关于「{用户输入的主题}」的规范文档。
```

- 流式输出到 DocManager 编辑器（非聊天面板），实时预览
- 生成完成后自动填充文件名（主题 → 安全文件名）
- 用户可选择保存到 docs 目录

**可行性**: 高。核心是 prompt 工程 + 流式输出到编辑器，不涉及新的 IPC 通道。

---

### F10: 分类专用 API 配置

#### 10.1 动机

分类/分析/撰写等后台任务不应消耗聊天 API 的额度。用户可能想用便宜的 `gpt-4o-mini` 做分类，用 `deepseek-chat` 做聊天。

#### 10.2 配置项

在设置面板「API 配置」部分新增独立小节：

```
┌─────────────────────────────────────────────────┐
│ 自动化 API 配置（分类/分析/撰写）                   │
│                                                  │
│ 使用独立 API:        [开关]                        │
│   Provider:          [OpenAI ▾]                   │
│   Model:             [gpt-4o-mini ▾]              │
│   API Key:           [***************]            │
│                                                  │
│ （关闭时复用聊天 API 配置）                         │
└─────────────────────────────────────────────────┘
```

**存储字段**（electron-store）:

```json
{
  "autoApiEnabled": false,
  "autoApiProvider": "openai",
  "autoApiModel": "gpt-4o-mini",
  "autoApiKey": "",
  "autoApiBaseUrl": ""
}
```

**默认行为**: `autoApiEnabled = false` → 所有自动化任务复用聊天 API 配置。

**影响范围**: F7（角色分析）、F8（AI 分类）、F9（AI 撰写）均调用此 API。

**可行性**: 高。复用现有 OpenAI 流式调用代码，仅需透传不同 key/model。

---

## 4. 可行性评估矩阵

| 编号 | 标题 | 技术难度 | 工时估算 | 风险 | 可行性 |
|------|------|---------|---------|------|--------|
| B1 | 过滤自身进程 | 低 | 0.5h | 低 | **极高** |
| B2 | 文本可选中 | 低 | 0.5h | 低 | **极高** |
| B3 | 模型状态丢失 | 低 | 1h | 低 | **高** |
| F7 | 智能角色分析 | 中 | 3h | 中（API 质量不稳定） | **高** |
| F8 | 进程历史+AI分类 | 中 | 4h | 低 | **高** |
| F9 | AI自动撰写规范 | 低 | 2h | 低 | **极高** |
| F10 | 分类专用API | 低 | 2h | 低 | **极高** |

---

## 5. 改动范围汇总

| 文件 | B1 | B2 | B3 | F7 | F8 | F9 | F10 | 总改动 |
|------|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:------:|
| `electron/process-detector.ts` | ✓ | | | | | | | ~25 行 |
| `electron/main.ts` | ✓ | | | ✓ | ✓ | | ✓ | ~80 行 |
| `electron/preload.ts` | | | | ✓ | ✓ | ✓ | | ~15 行 |
| `src/types/electron.d.ts` | | | | ✓ | ✓ | ✓ | ✓ | ~30 行 |
| `src/App.tsx` | | | ✓ | | ✓ | | | ~15 行 |
| `src/App.css` | | ✓ | | | ✓ | ✓ | | ~25 行 |
| `src/stores/configStore.ts` | | | ✓ | | ✓ | | ✓ | ~35 行 |
| `src/stores/processStore.ts` | | | | ✓ | ✓ | | | ~20 行 |
| `src/components/ChatPanel.tsx` | | | ✓ | | | | | ~15 行 |
| `src/components/DocIndicator.tsx` | | | | ✓ | | | | ~50 行 |
| `src/components/SettingsPanel.tsx` | | | | | | | ✓ | ~30 行 |
| `src/components/DocManager.tsx` | | | | | | ✓ | | ~40 行 |
| `src/components/ProcessHistory.tsx` | | | | | ✓ | ✓ | | 新建 ~150 行 |
| `src/components/SmartSpecDialog.tsx` | | | | | | ✓ | | 新建 ~60 行 |
| `electron/process-history.ts` | | | | | ✓ | | | 新建 ~50 行 |
| **合计** | | | | | | | | **~640 行** |

---

## 6. 覆盖安装兼容性

| 项目 | 策略 |
|------|------|
| electron-store 旧数据 | defaults 自动补齐 `autoApiEnabled`、`personaCache` 等新字段 |
| process-history.json | 首次启动自动创建空文件 |
| NSIS 安装器 | 同 appId 覆盖安装，`%APPDATA%/ai-sidekick/` 用户数据不变 |
| 预设文档 | docs/presets 随安装包更新，用户修改版在 userData/docs 不受影响 |

---

## 7. 建议实施顺序

```
Phase 1 (Bug 修复，约 2h):
  B2 → B1 → B3
  理由：先修最简单的，立即可验证。B1 和 B3 是体验核心。

Phase 2 (自动化基础设施，约 3h):
  F10 → F7
  理由：先建好 API 配置基础，再在其上实现角色分析。

Phase 3 (进程历史，约 4h):
  F8（进程记录 + 编辑界面 + AI 分类）
  理由：核心差异化功能，新增标签页。

Phase 4 (AI 撰写 + 打磨，约 2h):
  F9 → 全量回归测试 → 打包
```
