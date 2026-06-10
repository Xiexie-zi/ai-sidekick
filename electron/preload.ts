import { contextBridge, ipcRenderer } from 'electron'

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

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface ChatRequest {
  model: string
  provider: Provider
  messages: ChatMessage[]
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
  rules: DocRule[]
  categoryRules: { category: string; docPath: string; rolePrompt: string }[]
  personaCache: Record<string, { rolePrompt: string; timestamp: number }>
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

export interface PersonaRequest {
  processName: string
  windowTitle: string
}

export interface PersonaResult {
  rolePrompt: string
  cached: boolean
}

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

const api = {
  // 窗口控制
  toggleWindow: () => ipcRenderer.send('window:toggle'),
  setAlwaysOnTop: (flag: boolean) => ipcRenderer.send('window:always-on-top', flag),

  // 进程检测
  onActiveProcess: (callback: (info: ProcessInfo | null) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, info: ProcessInfo | null) => callback(info)
    ipcRenderer.on('process:active', handler)
    return () => ipcRenderer.removeListener('process:active', handler)
  },

  // 文档管理
  loadDoc: (docPath: string) => ipcRenderer.invoke('doc:load', docPath),
  saveDoc: (docPath: string, content: string) => ipcRenderer.invoke('doc:save', docPath, content),
  listDocs: () => ipcRenderer.invoke('doc:list'),
  deleteDoc: (docPath: string) => ipcRenderer.invoke('doc:delete', docPath),
  getDocDir: () => ipcRenderer.invoke('doc:get-dir'),

  // 配置
  getConfig: () => ipcRenderer.invoke('config:get') as Promise<AppConfig>,
  saveConfig: (config: Partial<AppConfig>) => ipcRenderer.invoke('config:save', config),

  // AI 调用 (流式)
  chatStream: (
    request: ChatRequest,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError: (err: string) => void
  ) => {
    const channel = `chat:stream:${Date.now()}`
    ipcRenderer.on(channel, (_event, data: string) => {
      if (data === '__DONE__') {
        ipcRenderer.removeAllListeners(channel)
        onDone()
      } else if (data.startsWith('__ERROR__:')) {
        ipcRenderer.removeAllListeners(channel)
        onError(data.slice(10))
      } else {
        onChunk(data)
      }
    })
    ipcRenderer.send('chat:stream', { ...request, channel })
  },

  // 获取可用模型列表
  getAvailableModels: () => ipcRenderer.invoke('models:list') as Promise<AvailableModels>,

  // F7: 角色分析
  analyzePersona: (req: PersonaRequest) =>
    ipcRenderer.invoke('persona:analyze', req) as Promise<PersonaResult>,

  // F8: 进程历史
  getProcessHistory: () =>
    ipcRenderer.invoke('process-history:get') as Promise<ProcessHistoryData>,
  saveProcessHistory: (data: ProcessHistoryData) =>
    ipcRenderer.invoke('process-history:save', data),
  classifyProcesses: (processNames: string[]) =>
    ipcRenderer.invoke('process-history:classify', processNames) as Promise<Record<string, string>>,
  getProcessCategory: (processName: string) =>
    ipcRenderer.invoke('process-history:get-category', processName) as Promise<string | null>,

  // F9: AI 撰写规范
  generateSpec: (
    topic: string,
    onChunk: (chunk: string) => void,
    onDone: () => void,
    onError: (err: string) => void
  ) => {
    const channel = `spec:generate:${Date.now()}`
    ipcRenderer.on(channel, (_event, data: string) => {
      if (data === '__DONE__') {
        ipcRenderer.removeAllListeners(channel)
        onDone()
      } else if (data.startsWith('__ERROR__:')) {
        ipcRenderer.removeAllListeners(channel)
        onError(data.slice(10))
      } else {
        onChunk(data)
      }
    })
    ipcRenderer.send('spec:generate', { topic, channel })
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)

export type ElectronAPI = typeof api
