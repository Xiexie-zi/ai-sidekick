# AI Sidekick v0.2.2 问题分析与修复方案

**日期**: 2026-06-10  
**针对版本**: v0.2.1 → v0.2.2

---

## 问题 1: 进程识别仍会识别到自身 (P0)

### 现状
打包后的 exe 名称为 `AI Sidekick.exe`，但 `ProcessDetector` 的忽略列表只包含 `electron.exe`。`active-win` 库在打包环境下返回的进程名是 `AI Sidekick.exe`，导致自身进程未被过滤。

### 根因

```typescript
// electron/main.ts:166-168 — 忽略列表硬编码为 electron.exe
const detector = new ProcessDetector(
  ['electron.exe'],
  () => mainWindow?.isFocused() ?? false
)
```

### 修改方案
将打包后的进程名也加入忽略列表：

```typescript
const detector = new ProcessDetector(
  ['electron.exe', 'ai sidekick.exe'],
  () => mainWindow?.isFocused() ?? false
)
```

**文件**: `electron/main.ts` (约第 166 行)

### 影响范围
- `electron/main.ts` — 仅修改 ProcessDetector 初始化参数

---

## 问题 2: 手动覆盖按钮无实际用处 (P1)

### 现状
`DocIndicator` 中有一个「手动覆盖」按钮，点击后切换 `manualOverride` 标志。当 `manualOverride = true` 时，App.tsx 中的进程监听回调直接 `return`，不再处理进程切换。但用户无法在手动覆盖模式下选择或设置具体的规则/角色，因此这个按钮只是冻结了当前状态，没有实际意义。

### 涉及代码

```
src/components/DocIndicator.tsx    — 手动覆盖按钮 UI
src/stores/processStore.ts         — manualOverride, manualDoc 状态
src/App.tsx                        — manualOverride 判断 + manualDoc useEffect
```

### 修改方案
完全移除手动覆盖功能：

1. **DocIndicator.tsx**: 移除按钮，简化指示器为纯信息展示（进程名 / 匹配规则）
2. **processStore.ts**: 移除 `manualOverride`、`manualDoc`、`setManualOverride`、`setManualDoc`、`clearOverride`
3. **App.tsx**: 移除 `manualOverride` 相关逻辑（`if (manualOverride) return` 及 `manualOverride/manualDoc` 的 useEffect）
4. **types/electron.d.ts** (如需要): 移除相关类型

### 影响范围
- 3 个文件需要修改
- 不影响核心功能（进程匹配、AI 分析、系统消息注入均正常工作）

---

## 问题 3: 规范文档列表功能说明缺失 (P2)

### 现状
规范页的「文档列表」子标签直接展示文件列表，没有任何说明。用户不清楚这些文档做什么用、和什么功能关联。

### 修改方案
在 DocManager 的 `subTab === 'list'` 区域内，文件列表上方添加一段简洁的引导说明：

> **这里存储你的规范文档**（Markdown 格式）。  
> 当检测到活跃进程时，系统根据该进程的分类自动加载对应的规范文档，  
> 将其作为 AI 对话的上下文参考，确保 AI 的回答风格符合该场景的要求。

同时在空状态也增加类似说明。

**文件**: `src/components/DocManager.tsx`

### 影响范围
- 1 个文件，仅 UI 文案修改

---

## 问题 4: AI 撰写内容泛化 (P1)

### 现状

```typescript
// electron/main.ts:634 — 当前 systemPrompt
const systemPrompt = `你是一个技术文档撰写专家。请根据用户提供的主题，生成一份结构完整、内容专业的规范文档（Markdown格式）。
包含以下部分：
1. 概述
2. 核心原则
3. 具体规范
4. 示例（如适用）
5. 常见误区
使用清晰的标题层级、列表和代码块。`
```

这个 prompt 会生成任何技术文档（API 规范、代码风格、架构设计等），而不是专门针对 AI 助手行为规范的文档。

### 需求
AI 撰写的文档应该是**AI 助手响应规范**，即定义 AI 在特定场景下：
- 使用什么语气（专业/轻松/正式/随意）
- 应用什么领域知识
- 遵循什么回答风格
- 注意什么边界限制

### 修改方案

```typescript
const systemPrompt = `你是一个 AI 助手行为规范撰写专家。请根据用户提供的场景主题，生成一份指导 AI 助手在该场景下如何回复的规范文档（Markdown 格式）。

文档应包含：
1. **场景描述**：该场景的简要说明
2. **角色定位**：AI 在该场景中扮演什么角色
3. **语气规范**：应使用的语气（专业/轻松/正式等）及示例
4. **回答策略**：优先关注哪些领域、如何组织回答结构
5. **边界限制**：不应回答的内容类型、安全限制
6. **参考格式**：给出 1-2 个典型问答示例

注意：这是写给 AI 使用的行为指南，不是写给开发者的技术文档。`
```

### 影响范围
- `electron/main.ts` — `handleSpecGenerate` 中的 `systemPrompt` 常量

---

## 问题 5: 新增进程分类未同步到分类规则 (P1)

### 现状
用户在「进程」页通过「管理分类」添加自定义分类（如「设计」）后，切换到「规范 → 分类规则」子标签时，新分类并未显示。用户需要手动在分类规则页点「添加分类规则」，再手动输入相同的分类名。两个模块的分类数据源是分开的：

- `process-history.json` → `categories` 字段（ProcessHistory 管理分类）
- `config.categoryRules` → 每条规则有 `category` 字段（CategoryRules 管理分类规则）

### 根因
两个模块独立维护各自的分类列表，没有同步机制。

### 修改方案

**方案**: CategoryRules 读取 ProcessHistory 的分类列表，在规则列表底部显示「未配置规则的分类」，提示用户一键添加规则。

具体实现：
1. CategoryRules 通过 `getProcessHistory()` 获取全部分类
2. 对比 `config.categoryRules` 中的分类，找出未配置规则的分类
3. 在规则列表底部以一条横线分隔，显示 `分类「XXX」尚未配置规则 [点击添加]`
4. 点击后自动调用 `addCategoryRule({ category: xxx, docPath: '', rolePrompt: '' })`

伪代码逻辑：
```typescript
// 获取需要提醒的分类
const historyCategories = history.categories  // ['游戏', '办公', '娱乐', '设计']
const ruleCategories = (config?.categoryRules || []).map(r => r.category)
const missing = historyCategories.filter(c => !ruleCategories.includes(c))
```

UI 渲染：
```tsx
{missing.map(cat => (
  <div key={cat} className="rule-item" style={虚线边框样式}>
    <span>{cat} 尚未配置规则</span>
    <button onClick={() => addCategoryRule({ category: cat, docPath: '', rolePrompt: '' })}>
      点击添加
    </button>
  </div>
))}
```

**文件**: `src/components/CategoryRules.tsx`

### 影响范围
- 1 个文件，增加约 20 行逻辑

---

## 修改优先级与实施顺序

| 优先级 | 问题 | 难度 | 文件数 |
|--------|------|------|--------|
| P0 | #1 进程识别自身 | 低 | 1 |
| P1 | #4 AI 撰写内容泛化 | 低 | 1 |
| P1 | #2 移除手动覆盖 | 中 | 3 |
| P1 | #5 分类同步 | 中 | 1 |
| P2 | #3 文档列表说明 | 低 | 1 |

**建议顺序**: #1 → #4 → #2 → #5 → #3（先 P0，再易后难）

---

## 回归验证清单

实施完毕后需验证：
- [ ] 程序启动后切换窗口，不会识别到 `AI Sidekick.exe` 自身
- [ ] DocIndicator 只显示进程名/规则，无手动覆盖按钮
- [ ] 规范 → 文档列表 → 顶部显示功能说明
- [ ] AI 撰写生成的文档内容是「AI 助手行为规范」而非通用技术文档
- [ ] 进程 → 新增分类 → 规范 → 分类规则 → 能看到未配置规则的提示
- [ ] 点击提示 → 自动添加分类规则 → 可编辑保存
