import { create } from 'zustand'
import type { AppConfig, DocRule, CategoryRule, AvailableModels, Provider } from '@/types/electron'

interface ConfigState {
  config: AppConfig | null
  models: AvailableModels
  activeTab: 'chat' | 'docs' | 'process' | 'settings'
  activeProvider: Provider
  activeModel: string

  setConfig: (config: AppConfig) => void
  setModels: (models: AvailableModels) => void
  setActiveTab: (tab: 'chat' | 'docs' | 'process' | 'settings') => void
  setActiveProvider: (provider: Provider) => void
  setActiveModel: (model: string) => void
  // v0.2.0 rules (deprecated, kept for migration)
  updateRule: (index: number, rule: DocRule) => void
  addRule: (rule: DocRule) => void
  removeRule: (index: number) => void
  // v0.2.1 category rules
  updateCategoryRule: (index: number, rule: CategoryRule) => void
  addCategoryRule: (rule: CategoryRule) => void
  removeCategoryRule: (index: number) => void
}

export const useConfigStore = create<ConfigState>((set, get) => ({
  config: null,
  models: { openai: [], ollama: [], kimi: [], deepseek: [] },
  activeTab: 'chat',
  activeProvider: 'openai',
  activeModel: 'gpt-4o-mini',

  setConfig: (config) => {
    set({
      config,
      activeProvider: config.defaultProvider || 'openai',
      activeModel: config.defaultModel || 'gpt-4o-mini',
    })
  },
  setModels: (models) => set({ models }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setActiveProvider: (provider) => set({ activeProvider: provider }),
  setActiveModel: (model) => set({ activeModel: model }),

  // v0.2.0 rules (deprecated)
  updateRule: (index, rule) => {
    const config = get().config
    if (!config) return
    const rules = [...config.rules]
    rules[index] = rule
    set({ config: { ...config, rules } })
  },

  addRule: (rule) => {
    const config = get().config
    if (!config) return
    set({ config: { ...config, rules: [...config.rules, rule] } })
  },

  removeRule: (index) => {
    const config = get().config
    if (!config) return
    set({ config: { ...config, rules: config.rules.filter((_, i) => i !== index) } })
  },

  // v0.2.1 category rules
  updateCategoryRule: (index, rule) => {
    const config = get().config
    if (!config) return
    const categoryRules = [...(config.categoryRules || [])]
    categoryRules[index] = rule
    set({ config: { ...config, categoryRules } })
  },

  addCategoryRule: (rule) => {
    const config = get().config
    if (!config) return
    set({ config: { ...config, categoryRules: [...(config.categoryRules || []), rule] } })
  },

  removeCategoryRule: (index) => {
    const config = get().config
    if (!config) return
    set({ config: { ...config, categoryRules: (config.categoryRules || []).filter((_, i) => i !== index) } })
  },
}))
