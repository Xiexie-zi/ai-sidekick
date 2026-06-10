# AI Sidekick v0.2.1 问题分析与修复方案

**日期**: 2026-06-09  
**针对版本**: v0.2.0 → v0.2.1

---

## 问题清单总览

| # | 问题 | 严重度 | 类型 | 根因 |
|---|------|--------|------|------|
| 1 | autoApiEnabled 保存后切换标签丢失 | P0 | Bug | useCallback 依赖数组缺失 |
| 2 | AI 分类显示"0 个进程" | P0 | Bug | 级联问题 → 原因同 #1 |
| 3 | AI 分析显示"你是个智能助手..." | P1 | 体验 | 设计缺陷：分析失败应静默不展示 |
| 4 | 进程仍出现 electron | P0 | Bug | 过滤逻辑不完善 |
| 5 | 设置界面混乱 | P1 | 重构 | 单一层级无法承载多类配置 |
| 6 | 自动化 API 模型需手动输入 | P1 | 体验 | Provider 下拉后未对应切换模型列表 |
| 7 | 进程分类应该是 游戏/办公/娱乐 | P1 | 设计 | 分类体系设计需调整 |
| 8 | AI 撰写失败"请先配置 API Key" | P0 | Bug | 级联问题 → 原因同 #1 |
| 9 | 规范应该按分类而非按进程绑定 | P1 | 架构 | 设计需重构 |

---

## 详细分析

### #1 autoApiEnabled 保存后丢失（级联影响 #2、#8）

**现象**: 用户开启「使用独立 API 配置」并保存，切换到其他标签再切回，开关恢复关闭。

**根因**: [SettingsPanel.tsx](src/components/SettingsPanel.tsx#L92) 第 92 行 `handleSave` 的 `useCallback` 依赖数组中缺少 `autoApiEnabled`、`autoApiProvider`、`autoApiModel`、`autoApiKey`、`autoApiBaseUrl`。

```ts
// 当前代码（有问题）
const handleSave = useCallback(async () => {
    const updates = { ..., autoApiEnabled, autoApiProvider, ... }
    ...
}, [shortcut, ..., config])
// ❌ autoApiEnabled 等变量不在依赖数组中
// 导致闭包捕获的是首次渲染时的旧值
```

`useCallback` 未将 `autoApiEnabled` 等加入依赖数组，导致回调永远使用的是组件首次挂载时的默认值（`false`），用户修改后点保存实际保存的是旧值。

**级联影响**:
- **#2** AI 分类: `getAutoApiConfig()` 读到 `autoApiEnabled: false` → 回退到聊天 API → 若聊天 API Key 未提供 baseUrl 也会失败
- **#8** AI 撰写: 同样走 `getAutoApiConfig()`，若回退后聊天 API Key 为空 → 报错"请先配置 API Key"

**修复方案**: 将 `autoApiEnabled`、`autoApiProvider`、`autoApiModel`、`autoApiBaseUrl` 加入依赖数组。

```ts
}, [shortcut, ollamaUrl, kimiBaseUrl, deepseekBaseUrl, defaultModel, defaultProvider,
    opacity, alwaysOnTop, openaiKey, kimiKey, deepseekKey, config,
    autoApiEnabled, autoApiProvider, autoApiModel, autoApiBaseUrl, autoApiKey])
```

**或更优方案**: 移除 `useCallback`，用普通函数替代（性能影响可忽略），彻底避免闭包过期问题。

**可行性**: 极高，改动 1 行。

---

### #2 AI 分类显示"分类完成-0个进程"

**现象**: 点击 AI 分类后提示"分类完成：0 个进程"。

**根因**: 级联自 #1。`autoApiEnabled` 未保存为 `true` → `getAutoApiConfig()` 走回退路径 → 若聊天 API 也未配置或调用失败 → `handleClassifyProcesses` 捕获异常后静默返回 `{}`。

另外还有一个次要问题：ProcessHistory 组件中 `handleClassify` 函数：
```ts
const result = await api.classifyProcesses(unclassified)
```
若 API 调用失败，`classifyProcesses` 在 [main.ts](electron/main.ts) 中 catch 所有错误并返回 `{}`，用户界面只看到 `Object.keys({}).length = 0`。

**修复方案**:
1. 修复 #1 后回归验证
2. 增加明确的错误提示：`classifyProcesses` 返回 `{ error: string }` 或抛异常让 UI 感知

**可行性**: 极高。

---

### #3 AI 分析提示应回归 v0.1 样式

**现象**: DocIndicator 始终显示「🤖 AI分析: 你是一个智能助手...」，即使未命中分析。

**根因**: [App.tsx](src/App.tsx) 中进程变化逻辑：
```ts
// 未命中规则时 → 调用 analyzePersona
api.analyzePersona({...}).then(result => {
    setPersona({ rolePrompt: result.rolePrompt, isAuto: true })
    addMessage({ ... })
}).catch(() => {
    setPersona({ rolePrompt: '你是一个智能助手...', isAuto: false })
})
```

问题在于 `catch` 分支也会设置 `persona`，DocIndicator 无条件显示 persona。另外 `analyzePersona` 可能在没有 API Key 时返回降级 prompt（不算异常），也会被展示。

**设计缺陷**: AI 分析的结果不应无条件展示在指示器上。v0.1 的风格是「有匹配规则 → 显示规则，无匹配规则 → 仅显示进程名」。

**修复方案**:
- DocIndicator 仅在有匹配规则或手动覆盖时显示特殊样式
- AI 自动分析的结果**静默注入系统消息**，不在指示器上高亮显示
- 用户可通过「手动覆盖」查看/修改当前注入的 prompt

```
当前进程: chrome.exe → DocIndicator 显示 "活跃进程: chrome.exe (无匹配规则)"
系统消息中已注入: "你是一个网页浏览助手..."
```

**可行性**: 高。

---

### #4 进程仍出现 electron

**现象**: 进程历史中出现 electron.exe 条目。

**根因分析**:

1. **过滤时机问题**: [process-detector.ts](electron/process-detector.ts) 中的过滤逻辑：
   ```ts
   if (this.ignoreNames.includes(info.name.toLowerCase()) && this.isOwnWindowFocused()) {
       return  // 仅在窗口聚焦时跳过
   }
   ```
   当侧边栏被隐藏时 `isOwnWindowFocused()` 返回 `false`，此时 electron.exe 不被过滤。

2. **记录逻辑问题**: [main.ts](electron/main.ts) 中：
   ```ts
   if (info && info.name.toLowerCase() !== 'electron.exe') {
       recordProcess(info)
   }
   ```
   这里再次硬编码检查，但与 detector 逻辑不一致。

3. **窗口生命周期**: 侧边栏隐藏/显示瞬间，`active-win` 可能捕获到短暂的 electron.exe 聚焦。

**修复方案**:

```ts
// ProcessDetector: 始终忽略自身进程，不论窗口是否聚焦
if (this.ignoreNames.includes(info.name.toLowerCase())) {
    return  // 无条件跳过
}
```

同时 `recordProcess` 中的重复检查可以移除（detector 已保证不传出自身进程）。

**可行性**: 极高，改动 3 行。

---

### #5 设置界面重构

**现状问题**:
- 所有配置堆在单一滚动页面
- API 配置、模型、快捷键、外观、进程规则、自动化 API 全部混在一起
- 进程规则映射本质属于「规范」功能域，放在设置页不合理
- 后续还会增加更多配置，单页会越来越长

**重构方案**:

```
设置页改为二级导航：

┌─────────────────────────────────────────┐
│ 设置                                    │
├─────────────────────────────────────────┤
│ [API 配置] [模型] [外观] [自动化]        │  ← 子标签
├─────────────────────────────────────────┤
│                                         │
│  (当前子标签的内容)                       │
│                                         │
└─────────────────────────────────────────┘
```

各子标签内容：
| 子标签 | 内容 |
|--------|------|
| API 配置 | OpenAI/Kimi/DeepSeek/Ollama 的 API Key 和 Base URL |
| 模型 | 默认 Provider + Model |
| 外观 | 快捷键、透明度、置顶开关 |
| 自动化 | autoApiEnabled 开关 + 对应 Provider/Model/Key（新增模型下拉） |

**进程规则迁移到规范页**：

规则映射改为按**分类**（而非按进程名）绑定规范文档：

```
规范页 → 子标签 [文档列表] [分类规则]
```

分类规则编辑器：
```
┌─────────────────────────────────────────┐
│ 分类    │ 规范文档         │ 角色提示词   │
│ 办公    │ formal-writing.md│ 正式语气...  │
│ 游戏    │ casual-chat.md   │ 轻松随意...  │
│ 娱乐    │ casual-chat.md   │ 轻松随意...  │
│                              [+ 添加]    │
└─────────────────────────────────────────┘
```

**可行性**: 高。涉及 SettingsPanel 拆分为子组件 + App.tsx 标签结构调整。

---

### #6 自动化 API 模型选择改进

**现状**: 自动化 API 的 Model 字段是 `<input>` 文本框，用户需手动输入模型名。

**方案**: 改为下拉选择，模型列表根据选中的 Provider 动态切换：

```tsx
<select value={autoApiModel} onChange={...}>
  <optgroup label={autoApiProvider.toUpperCase()}>
    {models[autoApiProvider]?.map(m => (
      <option key={m} value={m}>{m}</option>
    ))}
  </optgroup>
</select>
```

复用 `models` (AvailableModels) 数据，与聊天面板模型选择器一致。

**可行性**: 极高。

---

### #7 进程分类体系重新设计

**现状**: 硬编码 9 个分类（开发工具, 办公软件, 浏览器, 设计工具, 通讯工具, 媒体播放, 系统工具, 游戏, 其他）。

**目标**: 初始仅 3 个核心分类，用户可自行增删，AI 据此分类。

**新分类体系**:

```json
// process-history.json 新增字段
{
  "categories": ["游戏", "办公", "娱乐"],
  "entries": [...]
}
```

**AI 分类 prompt 调整**:

```
请将以下进程归类到：游戏, 办公, 娱乐。
分类依据：根据进程名判断软件用途。
- 游戏：各类游戏进程
- 办公：文档、代码、邮件、会议等生产力工具
- 娱乐：视频、音乐、社交、购物等休闲应用

返回 JSON: { "Code.exe": "办公", "steam.exe": "游戏", ... }
```

**类别管理**: ProcessHistory 组件增加「管理分类」按钮，弹出列表可增删。

**可行性**: 高。

---

### #8 AI 撰写失败

**现象**: 点击「AI 撰写」→ 报错"生成失败: 请先配置 API Key"。

**根因**: 级联自 #1。`handleSpecGenerate` 调用 `getAutoApiConfig()`，因 `autoApiEnabled` 未保存为 `true`，回退到聊天 API 配置。若聊天 API 的 Key 为空 → 报错。

**修复**: 修复 #1 后回归验证。同时 `handleSpecGenerate` 应给出更友好的提示：
```
"请先在设置中配置 API Key（聊天 API 或自动化 API）"
```

**可行性**: 极高。

---

### #9 规范按分类绑定（架构重构）

**现状**: `config.rules` 是进程名 → 文档的 1:1 映射：
```json
{
  "processName": "Code.exe",
  "docPath": "code-standards.md",
  "rolePrompt": "你是代码助手..."
}
```

**问题**: 同类别多个进程（如 Code.exe、idea64.exe、devenv.exe）需重复配置。

**目标**: 规范按**分类**绑定，进程通过分类间接关联：
```
进程 → 分类 → 规范文档 + 角色提示词
```

**新数据结构**:

```json
// config.rules 改为 categoryRules
{
  "categoryRules": [
    {
      "category": "办公",
      "docPath": "formal-writing.md",
      "rolePrompt": "你是一个办公助手，使用专业正式的语气。"
    },
    {
      "category": "游戏",
      "docPath": "casual-chat.md", 
      "rolePrompt": "你是一个游戏伙伴，使用轻松随意的语气。"
    }
  ]
}

// process-history.json 中的 entries 已有 category 字段
// 匹配流程：
//   进程 → process-history.json 查 category → config.categoryRules 查 rule
```

**匹配流程变更**（App.tsx）:

```
进程检测到 Code.exe
  → process-history.json 中查找 → 分类: "办公" (来自用户手动分类或 AI 分类)
  → config.categoryRules 中查找 category="办公" → 找到 rule
  → 加载 doc + rolePrompt
```

**迁移**: v0.2.0 的 `rules` 数组可自动迁移——按 `processName` 查 `process-history.json` 中对应 entry 的 `category`，生成 `categoryRules`。

**可行性**: 高。需要改动 App.tsx 匹配逻辑、SettingsPanel 规则编辑器（迁移到规范页）、types 定义。

---

## 修改范围汇总

| 文件 | #1 | #3 | #4 | #5 | #6 | #7 | #9 | 总改动 |
|------|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:------:|
| `src/components/SettingsPanel.tsx` | ✓ | | | 拆分 | ✓ | | | 重构 |
| `src/components/DocIndicator.tsx` | | ✓ | | | | | | ~5 行 |
| `electron/process-detector.ts` | | | ✓ | | | | | ~5 行 |
| `electron/main.ts` | | | ✓ | | | ✓ | ✓ | ~40 行 |
| `src/components/ProcessHistory.tsx` | | | | | | ✓ | ✓ | ~40 行 |
| `src/App.tsx` | | ✓ | | ✓ | | | ✓ | ~30 行 |
| `src/stores/configStore.ts` | | | | | | | ✓ | ~20 行 |
| `src/types/electron.d.ts` | | | | | | ✓ | ✓ | ~20 行 |
| `src/components/CategoryRules.tsx` | | | | ✓ | | | ✓ | **新建** |
| `src/components/SettingsNav.tsx` | | | | ✓ | | | | **新建** |

**总改动量**: ~300 行，2 个新组件，SettingsPanel 拆分为多子标签。

---

## 建议实施顺序

```
Phase 1 — 关键 Bug 修复 (P0, ~1h):
  #1 → #4 → #2/#8 回归验证

Phase 2 — 体验优化 (P1, ~2h):
  #3 → #6

Phase 3 — 架构重构 (P1, ~3h):
  #5 (设置二级导航 + 规则迁移) → #7 (分类体系) → #9 (按分类绑定规范)

Phase 4 — 回归 + 打包:
  全量 TypeScript 编译 → Vite 构建 → electron-builder
```
