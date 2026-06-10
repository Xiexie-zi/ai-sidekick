import { useEffect } from 'react'
import { useChatStore } from '@/stores/chatStore'
import { useConfigStore } from '@/stores/configStore'
import { useProcessStore } from '@/stores/processStore'
import ChatPanel from '@/components/ChatPanel'
import DocManager from '@/components/DocManager'
import SettingsPanel from '@/components/SettingsPanel'
import ProcessHistory from '@/components/ProcessHistory'
import DocIndicator from '@/components/DocIndicator'
import SidebarHeader from '@/components/SidebarHeader'

export default function App() {
  const activeTab = useConfigStore((s) => s.activeTab)
  const setConfig = useConfigStore((s) => s.setConfig)
  const setModels = useConfigStore((s) => s.setModels)
  const config = useConfigStore((s) => s.config)
  const setActiveProcess = useProcessStore((s) => s.setActiveProcess)
  const setActiveRule = useProcessStore((s) => s.setActiveRule)
  const setLoadedDoc = useProcessStore((s) => s.setLoadedDoc)
  const setPersona = useProcessStore((s) => s.setPersona)
  const addMessage = useChatStore((s) => s.addMessage)

  // 初始化：加载配置和模型列表
  useEffect(() => {
    async function init() {
      const api = window.electronAPI
      if (!api) return

      const cfg = await api.getConfig()
      setConfig(cfg)

      const models = await api.getAvailableModels()
      setModels(models)
    }
    init()
  }, [setConfig, setModels])

  // 监听活跃进程变化 — 按分类匹配规则
  useEffect(() => {
    const api = window.electronAPI
    if (!api) return

    const unsub = api.onActiveProcess((info) => {
      setActiveProcess(info)

      if (info && config) {
        // 步骤1: 查进程的分类
        api.getProcessCategory(info.name).then((category) => {
          if (category) {
            // 步骤2: 查分类对应的规则
            const categoryRule = (config.categoryRules || []).find(
              (r) => r.category === category
            )
            if (categoryRule) {
              setActiveRule(categoryRule as any)
              setPersona(null)
              api.loadDoc(categoryRule.docPath).then((content) => {
                if (content) {
                  const truncated = content.length > 2000
                    ? content.slice(0, 2000) + '\n\n...(文档内容已截断)'
                    : content
                  setLoadedDoc(truncated)

                  addMessage({
                    id: `sys_${Date.now()}`,
                    role: 'system',
                    content: `${categoryRule.rolePrompt}\n\n参考规范文档:\n${truncated}`,
                    timestamp: Date.now(),
                  })
                }
              })
              return
            }
          }

          // 未命中规则 → AI 自动分析（静默注入系统消息）
          setActiveRule(null)
          setLoadedDoc(null)
          setPersona(null)
          api.analyzePersona({
            processName: info.name,
            windowTitle: info.title,
          }).then((result) => {
            addMessage({
              id: `sys_${Date.now()}`,
              role: 'system',
              content: result.rolePrompt,
              timestamp: Date.now(),
            })
          }).catch(() => {
            // 静默失败
          })
        })
      }
    })

    return unsub
  }, [config, setActiveProcess, setActiveRule, setLoadedDoc, addMessage, setPersona])

  return (
    <div className="app-container">
      <SidebarHeader />

      <div className="tab-bar">
        <TabButton tab="chat" label="对话" icon="💬" />
        <TabButton tab="docs" label="规范" icon="📋" />
        <TabButton tab="process" label="进程" icon="📊" />
        <TabButton tab="settings" label="设置" icon="⚙️" />
      </div>

      <DocIndicator />

      <div className="tab-content">
        {activeTab === 'chat' && <ChatPanel />}
        {activeTab === 'docs' && <DocManager />}
        {activeTab === 'process' && <ProcessHistory />}
        {activeTab === 'settings' && <SettingsPanel />}
      </div>
    </div>
  )
}

function TabButton({ tab, label, icon }: { tab: string; label: string; icon: string }) {
  const activeTab = useConfigStore((s) => s.activeTab)
  const setActiveTab = useConfigStore((s) => s.setActiveTab)
  const isActive = activeTab === tab

  return (
    <button
      className={`tab-btn ${isActive ? 'active' : ''}`}
      onClick={() => setActiveTab(tab as 'chat' | 'docs' | 'process' | 'settings')}
    >
      <span className="tab-icon">{icon}</span>
      <span className="tab-label">{label}</span>
    </button>
  )
}
