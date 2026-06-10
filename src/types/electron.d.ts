export type Provider = 'openai' | 'ollama' | 'kimi' | 'deepseek'

export interface ProcessInfo {
  name: string
  title: string
  owner: {
    name: string
    path: string
  }
}

export interface DocRule {
  processName: string
  docPath: string
  rolePrompt: string
}

// v0.2.1: 分类规则 — 按分类绑定规范文档
export interface CategoryRule {
  category: string
  docPath: string
  rolePrompt: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: number
}

export interface ChatRequest {
  model: string
  provider: Provider
  messages: Array<{ role: string; content: string }>
  apiKey?: string
  baseUrl?: string
}

export interface AppConfig {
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
  // v0.2.0: 旧规则（进程→文档映射，v0.2.1 迁移到 categoryRules）
  rules: DocRule[]
  // v0.2.1: 分类规则（分类→文档映射）
  categoryRules: CategoryRule[]
  // F7: 角色分析缓存
  personaCache: Record<string, { rolePrompt: string; timestamp: number }>
  // F10: 自动化 API 配置
  autoApiEnabled: boolean
  autoApiProvider: Provider
  autoApiModel: string
  autoApiKey: string
  autoApiBaseUrl: string
}

export interface AvailableModels {
  openai: string[]
  ollama: string[]
  kimi: string[]
  deepseek: string[]
}

// F7: 角色分析请求/响应
export interface PersonaRequest {
  processName: string
  windowTitle: string
}

export interface PersonaResult {
  rolePrompt: string
  cached: boolean
}

// F8: 进程历史条目
export interface ProcessHistoryEntry {
  processName: string
  windowTitle: string
  category: string
  firstSeen: number
  lastSeen: number
  visitCount: number
  userNotes: string
}

export interface ProcessHistoryData {
  version: number
  entries: ProcessHistoryEntry[]
  categories: string[]
}

export interface ElectronAPI {
  toggleWindow: () => void
  setAlwaysOnTop: (flag: boolean) => void
  onActiveProcess: (callback: (info: ProcessInfo | null) => void) => () => void
  loadDoc: (docPath: string) => Promise<string | null>
  saveDoc: (docPath: string, content: string) => Promise<boolean>
  listDocs: () => Promise<string[]>
  deleteDoc: (docPath: string) => Promise<boolean>
  getDocDir: () => Promise<string>
  getConfig: () => Promise<AppConfig>
  saveConfig: (config: Partial<AppConfig>) => Promise<boolean>
  chatStream: (
    request: ChatRequest,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError: (err: string) => void
  ) => void
  getAvailableModels: () => Promise<AvailableModels>

  // F7: 角色分析
  analyzePersona: (req: PersonaRequest) => Promise<PersonaResult>

  // F8: 进程历史
  getProcessHistory: () => Promise<ProcessHistoryData>
  saveProcessHistory: (data: ProcessHistoryData) => Promise<boolean>
  classifyProcesses: (processNames: string[]) => Promise<Record<string, string>>
  getProcessCategory: (processName: string) => Promise<string | null>

  // F9: AI 撰写规范
  generateSpec: (
    topic: string,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError: (err: string) => void
  ) => void
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
