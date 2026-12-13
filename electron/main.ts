import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  safeStorage,
} from 'electron'
import path from 'path'
import fs from 'fs'
import Store from 'electron-store'
import { ProcessDetector, ProcessInfo } from './process-detector'
import { createTray, destroyTray } from './tray'

// ---- 配置存储 ----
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

type Provider = 'openai' | 'ollama' | 'kimi' | 'deepseek'

interface AppConfig {
  shortcut: string
  apiKeys: Record<string, string>
  defaultModel: string
  defaultProvider: Provider
  ollamaBaseUrl: string
  kimiBaseUrl: string
  deepseekBaseUrl: string
  theme: 'light' | 'dark'
  opacity: number
  alwaysOnTop: boolean
  rules: DocRule[]
  categoryRules: CategoryRule[]
  personaCache: Record<string, { rolePrompt: string; timestamp: number }>
  autoApiEnabled: boolean
  autoApiProvider: Provider
  autoApiModel: string
  autoApiKey: string
  autoApiBaseUrl: string
}

const PROVIDER_BASE_URLS: Record<string, string> = {
  openai: 'https://api.openai.com/v1',
  kimi: 'https://api.moonshot.cn/v1',
  deepseek: 'https://api.deepseek.com/v1',
}

// 各 Provider 的默认模型（回退时使用）
const PROVIDER_DEFAULT_MODELS: Record<string, string> = {
  openai: 'gpt-4o-mini',
  kimi: 'moonshot-v1-8k',
  deepseek: 'deepseek-v4-flash',
  ollama: 'llama3',
}

const store = new Store<AppConfig>({
  defaults: {
    shortcut: 'CommandOrControl+Shift+A',
    apiKeys: {},
    defaultModel: 'gpt-4o-mini',
    defaultProvider: 'openai',
    ollamaBaseUrl: 'http://localhost:11434',
    kimiBaseUrl: 'https://api.moonshot.cn/v1',
    deepseekBaseUrl: 'https://api.deepseek.com/v1',
    theme: 'dark',
    opacity: 0.95,
    alwaysOnTop: true,
    rules: [],
    categoryRules: [
      {
        category: '办公',
        docPath: 'code-standards.md',
        rolePrompt: '你是一个专业的办公助手，请使用专业、正式的语气回答所有问题。',
      },
      {
        category: '游戏',
        docPath: 'casual-chat.md',
        rolePrompt: '你是一个游戏伙伴，请使用轻松随意的语气交流。',
      },
      {
        category: '娱乐',
        docPath: 'casual-chat.md',
        rolePrompt: '你是一个休闲助手，请使用轻松愉快的语气。',
      },
    ],
    personaCache: {},
    autoApiEnabled: false,
    autoApiProvider: 'openai',
    autoApiModel: 'gpt-4o-mini',
    autoApiKey: '',
    autoApiBaseUrl: '',
  },
})

// ---- 窗口管理 ----
let mainWindow: BrowserWindow | null = null
let forceQuit = false
const isDev = !app.isPackaged

function createWindow(): BrowserWindow {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 720,
    x: undefined,
    y: undefined,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: store.get('alwaysOnTop'),
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  const opacity = store.get('opacity')
  mainWindow.setOpacity(opacity)

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist-renderer', 'index.html'))
  }

  mainWindow.hide()

  mainWindow.on('close', (e) => {
    if (!forceQuit) {
      e.preventDefault()
      mainWindow?.hide()
    }
  })

  return mainWindow
}

// ---- 全局快捷键 ----
function registerShortcut(): void {
  const shortcut = store.get('shortcut')
  try {
    globalShortcut.register(shortcut, () => {
      if (!mainWindow) return
      if (mainWindow.isVisible()) {
        mainWindow.hide()
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
    })
  } catch {
    console.error(`快捷键注册失败: ${shortcut}`)
  }
}

// ---- 进程检测 + 历史记录 ----
const detector = new ProcessDetector(
  ['electron.exe', 'ai sidekick.exe'],
  () => mainWindow?.isFocused() ?? false
)

interface HistoryEntry {
  processName: string
  windowTitle: string
  category: string
  firstSeen: number
  lastSeen: number
  visitCount: number
  userNotes: string
}

const processHistoryPath = path.join(app.getPath('userData'), 'process-history.json')

function loadProcessHistory(): { version: number; entries: HistoryEntry[]; categories: string[] } {
  try {
    if (fs.existsSync(processHistoryPath)) {
      return JSON.parse(fs.readFileSync(processHistoryPath, 'utf-8'))
    }
  } catch { /* ignore */ }
  return { version: 2, entries: [], categories: ['游戏', '办公', '娱乐'] }
}

function saveProcessHistorySync(data: { version: number; entries: HistoryEntry[]; categories: string[] }): void {
  try {
    fs.writeFileSync(processHistoryPath, JSON.stringify(data, null, 2), 'utf-8')
  } catch { /* ignore */ }
}

function recordProcess(info: ProcessInfo): void {
  const history = loadProcessHistory()
  const existing = history.entries.find(
    e => e.processName.toLowerCase() === info.name.toLowerCase()
  )
  const now = Date.now()

  if (existing) {
    existing.windowTitle = info.title
    existing.lastSeen = now
    existing.visitCount++
  } else {
    history.entries.push({
      processName: info.name,
      windowTitle: info.title,
      category: '',
      firstSeen: now,
      lastSeen: now,
      visitCount: 1,
      userNotes: '',
    })
  }

  // LRU: 最多 200 条
  if (history.entries.length > 200) {
    history.entries.sort((a, b) => b.lastSeen - a.lastSeen)
    history.entries = history.entries.slice(0, 200)
  }

  saveProcessHistorySync(history)
}

function startProcessDetection(): void {
  detector.start((info: ProcessInfo | null) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('process:active', info)
    }
    // 记录外部进程历史（detector 已过滤自身进程）
    if (info) {
      recordProcess(info)
    }
  })
}

// ---- 文档管理 ----
const docsDir = path.join(app.getPath('userData'), 'docs')
const presetDocsDir = path.join(__dirname, '..', 'docs', 'presets')

function ensureDocsDir(): void {
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true })
    if (fs.existsSync(presetDocsDir)) {
      const presets = fs.readdirSync(presetDocsDir)
      for (const file of presets) {
        const src = path.join(presetDocsDir, file)
        const dest = path.join(docsDir, file)
        if (!fs.existsSync(dest)) {
          fs.copyFileSync(src, dest)
        }
      }
    }
  }
}

// ---- API 加密存储 ----
function encryptApiKey(key: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return safeStorage.encryptString(key).toString('base64')
  }
  return Buffer.from(key).toString('base64')
}

function decryptApiKey(encrypted: string): string {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
    }
    return Buffer.from(encrypted, 'base64').toString('utf-8')
  } catch {
    return ''
  }
}

// ---- 获取自动化 API 配置 ----
function getAutoApiConfig(): { provider: Provider; model: string; apiKey: string; baseUrl: string } {
  if (store.get('autoApiEnabled')) {
    const key = store.get('autoApiKey')
    return {
      provider: store.get('autoApiProvider'),
      model: store.get('autoApiModel'),
      apiKey: key ? decryptApiKey(key) : '',
      baseUrl: store.get('autoApiBaseUrl') || PROVIDER_BASE_URLS[store.get('autoApiProvider')] || '',
    }
  }
  // 回退到聊天配置
  const provider = store.get('defaultProvider')
  const keys = store.get('apiKeys')
  const fallbackModel = store.get('defaultModel') || PROVIDER_DEFAULT_MODELS[provider] || 'gpt-4o-mini'
  return {
    provider,
    model: fallbackModel,
    apiKey: keys[provider] ? decryptApiKey(keys[provider]) : '',
    baseUrl: PROVIDER_BASE_URLS[provider] || store.get(`${provider}BaseUrl` as keyof AppConfig) as string || '',
  }
}

// ---- OpenAI 兼容的非流式调用 ----
async function openaiCompletion(
  provider: Provider,
  model: string,
  apiKey: string,
  baseUrl: string,
  messages: Array<{ role: string; content: string }>
): Promise<string> {
  const { OpenAI } = await import('openai')
  const openai = new OpenAI({ apiKey, baseURL: baseUrl })
  const response = await openai.chat.completions.create({
    model,
    messages: messages as Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    stream: false,
  })
  return response.choices[0]?.message?.content || ''
}

// ---- AI 流式调用 ----
async function handleChatStream(event: Electron.IpcMainEvent, data: {
  model: string
  provider: Provider
  messages: Array<{ role: string; content: string }>
  apiKey?: string
  baseUrl?: string
  channel: string
}): Promise<void> {
  const { model, provider, messages, apiKey, baseUrl, channel } = data
  const openaiCompatible = provider === 'openai' || provider === 'kimi' || provider === 'deepseek'

  try {
    if (openaiCompatible) {
      const { OpenAI } = await import('openai')
      const key = apiKey || decryptApiKey(store.get('apiKeys')[provider] || '')
      if (!key) {
        const names: Record<string, string> = { openai: 'OpenAI', kimi: 'Kimi', deepseek: 'DeepSeek' }
        event.sender.send(channel, `__ERROR__:请先在设置中配置 ${names[provider]} API Key`)
        return
      }
      const effectiveBaseUrl = baseUrl || PROVIDER_BASE_URLS[provider] || store.get(`${provider}BaseUrl` as keyof AppConfig) as string

      const openai = new OpenAI({ apiKey: key, baseURL: effectiveBaseUrl })
      const stream = await openai.chat.completions.create({
        model,
        messages: messages as Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
        stream: true,
      })

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content
        if (content) event.sender.send(channel, content)
      }
    } else if (provider === 'ollama') {
      const ollamaUrl = baseUrl || store.get('ollamaBaseUrl')
      const response = await fetch(`${ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: true }),
      })

      if (!response.ok) {
        event.sender.send(channel, `__ERROR__:Ollama 请求失败: ${response.statusText}`)
        return
      }

      const reader = response.body?.getReader()
      if (!reader) {
        event.sender.send(channel, '__ERROR__:无法读取 Ollama 响应流')
        return
      }

      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const json = JSON.parse(line)
            if (json.message?.content) {
              event.sender.send(channel, json.message.content)
            }
          } catch { /* ignore */ }
        }
      }
    }

    event.sender.send(channel, '__DONE__')
  } catch (err: any) {
    event.sender.send(channel, `__ERROR__:${err.message || '未知错误'}`)
  }
}

// ---- 模型列表 ----
async function getAvailableModels() {
  const result = {
    openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
    ollama: [] as string[],
    kimi: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
    deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  }

  try {
    const ollamaUrl = store.get('ollamaBaseUrl')
    const response = await fetch(`${ollamaUrl}/api/tags`)
    if (response.ok) {
      const data: any = await response.json()
      result.ollama = (data.models || []).map((m: any) => m.name)
    }
  } catch { /* ignore */ }

  return result
}

// ---- F7: 角色分析 ----
async function handlePersonaAnalyze(_event: Electron.IpcMainInvokeEvent, req: {
  processName: string; windowTitle: string
}): Promise<{ rolePrompt: string; cached: boolean }> {
  const cache = store.get('personaCache')
  const cacheKey = req.processName.toLowerCase()

  // 检查缓存（24h 有效）
  const cached = cache[cacheKey]
  if (cached && (Date.now() - cached.timestamp) < 86400000) {
    return { rolePrompt: cached.rolePrompt, cached: true }
  }

  // 获取自动化 API 配置
  const autoCfg = getAutoApiConfig()
  if (!autoCfg.apiKey) {
    return { rolePrompt: '你是一个智能助手，根据当前应用场景提供帮助。', cached: false }
  }

  const openaiCompat = autoCfg.provider === 'openai' || autoCfg.provider === 'kimi' || autoCfg.provider === 'deepseek'

  try {
    if (openaiCompat) {
      const content = await openaiCompletion(
        autoCfg.provider, autoCfg.model, autoCfg.apiKey, autoCfg.baseUrl,
        [
          {
            role: 'system',
            content: '你是一个角色分析器。用户正在使用一个应用程序，请用一句话（不超过40字）描述该场景下AI助手应采用的角色语气。只输出角色描述，不要解释。',
          },
          {
            role: 'user',
            content: `进程名: ${req.processName}\n窗口标题: ${req.windowTitle}\n请描述AI的角色语气：`,
          },
        ]
      )
      const rolePrompt = content.trim() || '你是一个智能助手，根据当前应用场景提供帮助。'

      // 缓存
      cache[cacheKey] = { rolePrompt, timestamp: Date.now() }
      store.set('personaCache', cache)

      return { rolePrompt, cached: false }
    }
    // Ollama 回退
    const ollamaUrl = autoCfg.baseUrl || store.get('ollamaBaseUrl')
    const response = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: autoCfg.model,
        messages: [
          {
            role: 'system',
            content: '你是一个角色分析器。请用一句话描述该场景下AI助手应采用的角色语气。只输出角色描述。',
          },
          {
            role: 'user',
            content: `进程: ${req.processName}, 窗口: ${req.windowTitle}\n角色语气：`,
          },
        ],
        stream: false,
      }),
    })

    if (response.ok) {
      const data: any = await response.json()
      const rolePrompt = data.message?.content?.trim() || '你是一个智能助手。'
      cache[cacheKey] = { rolePrompt, timestamp: Date.now() }
      store.set('personaCache', cache)
      return { rolePrompt, cached: false }
    }
  } catch { /* ignore */ }

  return { rolePrompt: '你是一个智能助手，根据当前应用场景提供帮助。', cached: false }
}

// ---- F8: 进程分类 ----
async function handleClassifyProcesses(_event: Electron.IpcMainInvokeEvent, processNames: string[]): Promise<Record<string, string>> {
  if (processNames.length === 0) return {}

  const autoCfg = getAutoApiConfig()
  if (!autoCfg.apiKey) {
    throw new Error('请先在设置中配置 API Key（聊天 API 或自动化 API）')
  }

  // 获取用户自定义分类列表
  const history = loadProcessHistory()
  const categories = history.categories.length > 0 ? history.categories : ['游戏', '办公', '娱乐']
  const categoryList = categories.join(', ')

  const openaiCompat = autoCfg.provider === 'openai' || autoCfg.provider === 'kimi' || autoCfg.provider === 'deepseek'

  try {
    if (openaiCompat) {
      const content = await openaiCompletion(
        autoCfg.provider, autoCfg.model, autoCfg.apiKey, autoCfg.baseUrl,
        [{
          role: 'system',
          content: `你是进程分类器。请将以下进程归类，返回纯JSON对象（不含markdown标记）。
可用类别：${categoryList}
- 游戏：steam、各类游戏exe等游戏进程
- 办公：文档、代码、邮件、会议、设计等生产力工具
- 娱乐：视频、音乐、社交、购物、浏览器等休闲应用

示例返回格式: {"Code.exe": "办公", "steam.exe": "游戏"}`,
        }, {
          role: 'user',
          content: `请分类: ${processNames.join(', ')}`,
        }]
      )

      // 提取 JSON（兼容 markdown 代码块包裹）
      let jsonStr = content
      const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (codeBlockMatch) {
        jsonStr = codeBlockMatch[1].trim()
      } else {
        const braceMatch = content.match(/\{[\s\S]*\}/)
        if (!braceMatch) {
          throw new Error(`AI 返回格式异常，未找到JSON对象。返回内容: ${content.slice(0, 200)}`)
        }
        jsonStr = braceMatch[0]
      }

      try {
        const parsed = JSON.parse(jsonStr)
        if (typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
          throw new Error('AI 返回了空分类结果')
        }
        // 过滤掉不在用户分类列表中的类别
        const valid: Record<string, string> = {}
        for (const [name, cat] of Object.entries(parsed)) {
          if (typeof cat === 'string' && categories.some(c => c === cat)) {
            valid[name] = cat
          } else if (typeof cat === 'string') {
            // 尝试匹配最相似的分类
            const matched = categories.find(c => cat.includes(c) || c.includes(cat))
            valid[name] = matched || cat
          }
        }
        return valid
      } catch (parseErr: any) {
        throw new Error(`AI 返回的JSON解析失败: ${parseErr.message}。原始内容: ${jsonStr.slice(0, 200)}`)
      }
    }

    // Ollama 回退
    const ollamaUrl = autoCfg.baseUrl || store.get('ollamaBaseUrl')
    const response = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: autoCfg.model,
        messages: [{
          role: 'system',
          content: `分类以下进程，返回JSON。类别：${categoryList}。格式: {"进程名": "类别"}`,
        }, {
          role: 'user',
          content: processNames.join(', '),
        }],
        stream: false,
      }),
    })

    if (!response.ok) {
      throw new Error(`Ollama 请求失败: ${response.status} ${response.statusText}`)
    }

    const data: any = await response.json()
    const text = data.message?.content || ''
    if (!text) throw new Error('Ollama 返回了空响应')

    let jsonStr = text
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (codeBlockMatch) {
      jsonStr = codeBlockMatch[1].trim()
    } else {
      const braceMatch = text.match(/\{[\s\S]*\}/)
      if (!braceMatch) {
        throw new Error(`Ollama 返回格式异常: ${text.slice(0, 200)}`)
      }
      jsonStr = braceMatch[0]
    }

    try {
      const parsed = JSON.parse(jsonStr)
      const valid: Record<string, string> = {}
      for (const [name, cat] of Object.entries(parsed)) {
        if (typeof cat === 'string' && categories.some(c => c === cat)) {
          valid[name] = cat
        } else if (typeof cat === 'string') {
          const matched = categories.find(c => cat.includes(c) || c.includes(cat))
          valid[name] = matched || cat
        }
      }
      return valid
    } catch {
      throw new Error('Ollama 返回的JSON解析失败')
    }
  } catch (err: any) {
    // 重新抛出，让 UI 层展示具体错误
    throw new Error(err.message || '分类请求失败，请检查 API 配置和网络连接')
  }
}

// ---- F9: 规范文档生成 ----
async function handleSpecGenerate(event: Electron.IpcMainEvent, data: { topic: string; channel: string }): Promise<void> {
  const { topic, channel } = data
  const autoCfg = getAutoApiConfig()

  try {
    const systemPrompt = `你是一个 AI 助手行为规范撰写专家。请根据用户提供的场景主题，生成一份指导 AI 助手在该场景下如何回复的规范文档（Markdown 格式）。

文档应包含：
1. **场景描述**：该场景的简要说明
2. **角色定位**：AI 在该场景中扮演什么角色
3. **语气规范**：应使用的语气（专业/轻松/正式等）及示例
4. **回答策略**：优先关注哪些领域、如何组织回答结构
5. **边界限制**：不应回答的内容类型、安全限制
6. **参考格式**：给出 1-2 个典型问答示例

注意：这是写给 AI 使用的行为指南，不是写给开发者的技术文档。`

    if (autoCfg.provider === 'ollama') {
      const ollamaUrl = autoCfg.baseUrl || store.get('ollamaBaseUrl')
      const response = await fetch(`${ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: autoCfg.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: `请撰写一份关于「${topic}」的规范文档。` },
          ],
          stream: true,
        }),
      })

      if (!response.ok) {
        event.sender.send(channel, `__ERROR__:请求失败: ${response.statusText}`)
        return
      }

      const reader = response.body?.getReader()
      if (!reader) {
        event.sender.send(channel, '__ERROR__:无法读取响应流')
        return
      }

      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (!line.trim()) continue
          try {
            const json = JSON.parse(line)
            if (json.message?.content) {
              event.sender.send(channel, json.message.content)
            }
          } catch { /* ignore */ }
        }
      }
    } else {
      const { OpenAI } = await import('openai')
      if (!autoCfg.apiKey) {
        event.sender.send(channel, '__ERROR__:请先配置 API Key')
        return
      }
      const openai = new OpenAI({ apiKey: autoCfg.apiKey, baseURL: autoCfg.baseUrl })
      const stream = await openai.chat.completions.create({
        model: autoCfg.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `请撰写一份关于「${topic}」的规范文档。` },
        ],
        stream: true,
      })

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content
        if (content) event.sender.send(channel, content)
      }
    }

    event.sender.send(channel, '__DONE__')
  } catch (err: any) {
    event.sender.send(channel, `__ERROR__:${err.message || '未知错误'}`)
  }
}

// ---- IPC 注册 ----
function registerIpc(): void {
  // 窗口控制
  ipcMain.on('window:toggle', () => {
    if (!mainWindow) return
    if (mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  ipcMain.on('window:always-on-top', (_event, flag: boolean) => {
    mainWindow?.setAlwaysOnTop(flag)
    store.set('alwaysOnTop', flag)
  })

  // 文档
  ipcMain.handle('doc:load', async (_event, docPath: string) => {
    const fullPath = path.join(docsDir, docPath)
    if (!fs.existsSync(fullPath)) return null
    return fs.readFileSync(fullPath, 'utf-8')
  })

  ipcMain.handle('doc:save', async (_event, docPath: string, content: string) => {
    const fullPath = path.join(docsDir, docPath)
    fs.writeFileSync(fullPath, content, 'utf-8')
    return true
  })

  ipcMain.handle('doc:list', async () => {
    ensureDocsDir()
    return fs.readdirSync(docsDir).filter(f => /\.(md|txt|json)$/i.test(f))
  })

  ipcMain.handle('doc:delete', async (_event, docPath: string) => {
    const fullPath = path.join(docsDir, docPath)
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath)
    return true
  })

  ipcMain.handle('doc:get-dir', () => docsDir)

  // 配置
  ipcMain.handle('config:get', () => {
    const config = store.store
    return {
      ...config,
      apiKeys: Object.keys(config.apiKeys).reduce((acc, key) => {
        acc[key] = config.apiKeys[key] ? '***configured***' : ''
        return acc
      }, {} as Record<string, string>),
      autoApiKey: config.autoApiKey ? '***configured***' : '',
    }
  })

  ipcMain.handle('config:save', (_event, partial: Partial<AppConfig>) => {
    if (partial.apiKeys) {
      const currentKeys = store.get('apiKeys')
      for (const [key, value] of Object.entries(partial.apiKeys)) {
        if (value && value !== '***configured***') {
          currentKeys[key] = encryptApiKey(value)
        }
      }
      store.set('apiKeys', currentKeys)
      delete partial.apiKeys
    }

    // 加密自动化 API key
    if (partial.autoApiKey && partial.autoApiKey !== '***configured***') {
      store.set('autoApiKey', encryptApiKey(partial.autoApiKey))
      delete partial.autoApiKey
    }

    for (const [key, value] of Object.entries(partial)) {
      store.set(key as keyof AppConfig, value as any)
    }

    if (partial.shortcut) {
      globalShortcut.unregisterAll()
      registerShortcut()
    }

    if (partial.opacity !== undefined && mainWindow) {
      mainWindow.setOpacity(partial.opacity)
    }

    return true
  })

  // AI 流式
  ipcMain.on('chat:stream', handleChatStream)

  // 模型列表
  ipcMain.handle('models:list', getAvailableModels)

  // F7: 角色分析
  ipcMain.handle('persona:analyze', handlePersonaAnalyze)

  // F8: 进程历史
  ipcMain.handle('process-history:get', () => loadProcessHistory())
  ipcMain.handle('process-history:save', (_event, data) => {
    saveProcessHistorySync(data)
    return true
  })
  ipcMain.handle('process-history:classify', handleClassifyProcesses)
  ipcMain.handle('process-history:get-category', (_event, processName: string) => {
    const history = loadProcessHistory()
    const entry = history.entries.find(
      e => e.processName.toLowerCase() === processName.toLowerCase()
    )
    return entry?.category || null
  })

  // F9: 规范生成
  ipcMain.on('spec:generate', handleSpecGenerate)
}

// ---- 配置迁移 v0.2.0 → v0.2.1 ----
function migrateConfig(): void {
  const rules = store.get('rules')
  const categoryRules = store.get('categoryRules')

  // 如果还有旧 rules 且 categoryRules 为空，执行迁移
  if (rules && rules.length > 0 && (!categoryRules || categoryRules.length === 0)) {
    const history = loadProcessHistory()
    const migrated: CategoryRule[] = []
    const seen = new Set<string>()

    for (const rule of rules) {
      const entry = history.entries.find(
        e => e.processName.toLowerCase() === rule.processName.toLowerCase()
      )
      const category = entry?.category || '办公'
      if (!seen.has(category)) {
        seen.add(category)
        migrated.push({
          category,
          docPath: rule.docPath,
          rolePrompt: rule.rolePrompt,
        })
      }
    }

    store.set('categoryRules', migrated)
  }
}

// ---- 应用生命周期 ----
app.on('before-quit', () => {
  forceQuit = true
})

app.whenReady().then(() => {
  ensureDocsDir()
  migrateConfig()
  createWindow()
  createTray(mainWindow!)
  registerShortcut()
  registerIpc()
  startProcessDetection()
})

app.on('window-all-closed', () => {
  // 不退出，保持在托盘
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  detector.stop()
  destroyTray()
})

app.on('activate', () => {
  if (!mainWindow) {
    createWindow()
    createTray(mainWindow!)
  } else {
    mainWindow.show()
  }
})
