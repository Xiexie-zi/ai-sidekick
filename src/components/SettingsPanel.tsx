import { useState, useEffect } from 'react'
import { useConfigStore } from '@/stores/configStore'
import type { AppConfig, Provider } from '@/types/electron'

const SUB_TABS = [
  { id: 'api', label: 'API 配置', icon: '🔑' },
  { id: 'model', label: '模型', icon: '🧠' },
  { id: 'appearance', label: '外观', icon: '🎨' },
  { id: 'auto', label: '自动化', icon: '🤖' },
] as const

export default function SettingsPanel() {
  const config = useConfigStore((s) => s.config)
  const models = useConfigStore((s) => s.models)
  const setConfig = useConfigStore((s) => s.setConfig)

  const [subTab, setSubTab] = useState<string>('api')
  const [openaiKey, setOpenaiKey] = useState('')
  const [kimiKey, setKimiKey] = useState('')
  const [deepseekKey, setDeepseekKey] = useState('')
  const [shortcut, setShortcut] = useState('CommandOrControl+Shift+A')
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434')
  const [kimiBaseUrl, setKimiBaseUrl] = useState('https://api.moonshot.cn/v1')
  const [deepseekBaseUrl, setDeepseekBaseUrl] = useState('https://api.deepseek.com')
  const [defaultModel, setDefaultModel] = useState('gpt-4o-mini')
  const [defaultProvider, setDefaultProvider] = useState<Provider>('openai')
  const [opacity, setOpacity] = useState(0.95)
  const [alwaysOnTop, setAlwaysOnTop] = useState(true)
  const [saveStatus, setSaveStatus] = useState('')
  const [autoApiEnabled, setAutoApiEnabled] = useState(false)
  const [autoApiProvider, setAutoApiProvider] = useState<Provider>('openai')
  const [autoApiModel, setAutoApiModel] = useState('gpt-4o-mini')
  const [autoApiKey, setAutoApiKey] = useState('')
  const [autoApiBaseUrl, setAutoApiBaseUrl] = useState('')

  useEffect(() => {
    if (config) {
      setOpenaiKey(config.apiKeys?.openai || '')
      setKimiKey(config.apiKeys?.kimi || '')
      setDeepseekKey(config.apiKeys?.deepseek || '')
      setShortcut(config.shortcut)
      setOllamaUrl(config.ollamaBaseUrl)
      setKimiBaseUrl(config.kimiBaseUrl || 'https://api.moonshot.cn/v1')
      setDeepseekBaseUrl(config.deepseekBaseUrl || 'https://api.deepseek.com')
      setDefaultModel(config.defaultModel)
      setDefaultProvider(config.defaultProvider)
      setOpacity(config.opacity)
      setAlwaysOnTop(config.alwaysOnTop)
      setAutoApiEnabled(config.autoApiEnabled || false)
      setAutoApiProvider(config.autoApiProvider || 'openai')
      setAutoApiModel(config.autoApiModel || 'gpt-4o-mini')
      setAutoApiKey(config.autoApiKey || '')
      setAutoApiBaseUrl(config.autoApiBaseUrl || '')
    }
  }, [config])

  const handleSave = async () => {
    const api = window.electronAPI
    if (!api) return

    const currentConfig = useConfigStore.getState().config
    const updates: Partial<AppConfig> = {
      shortcut,
      ollamaBaseUrl: ollamaUrl,
      kimiBaseUrl,
      deepseekBaseUrl,
      defaultModel,
      defaultProvider,
      opacity,
      alwaysOnTop,
      autoApiEnabled,
      autoApiProvider,
      autoApiModel,
      autoApiBaseUrl,
    }

    const apiKeys: Record<string, string> = {}
    if (openaiKey && openaiKey !== '***configured***') apiKeys.openai = openaiKey
    if (kimiKey && kimiKey !== '***configured***') apiKeys.kimi = kimiKey
    if (deepseekKey && deepseekKey !== '***configured***') apiKeys.deepseek = deepseekKey
    if (Object.keys(apiKeys).length > 0) {
      updates.apiKeys = apiKeys
    }

    if (autoApiKey && autoApiKey !== '***configured***') {
      (updates as any).autoApiKey = autoApiKey
    }

    if (currentConfig) {
      updates.categoryRules = currentConfig.categoryRules
    }

    await api.saveConfig(updates)

    // 同步更新 Zustand 内存中的 config，防止界面回退
    const updatedConfig = { ...currentConfig!, ...updates }
    if (updates.apiKeys) {
      updatedConfig.apiKeys = { ...currentConfig!.apiKeys, ...updates.apiKeys }
    }
    setConfig(updatedConfig as AppConfig)

    setSaveStatus('已保存')
    setTimeout(() => setSaveStatus(''), 2000)
  }

  if (!config) {
    return (
      <div className="settings-panel">
        <div className="empty-state">
          <div className="empty-state-text">加载配置中...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="settings-panel">
      {/* 二级导航 */}
      <div className="tab-bar" style={{ padding: '4px 6px' }}>
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            className={`tab-btn ${subTab === t.id ? 'active' : ''}`}
            onClick={() => setSubTab(t.id)}
          >
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
          </button>
        ))}
      </div>

      <div className="tab-content">
        {/* API 配置 */}
        {subTab === 'api' && (
          <div className="settings-section">
            <div className="settings-section-title">API 配置</div>
            <div className="settings-field">
              <label className="settings-label">OpenAI API Key</label>
              <input
                className="settings-input"
                type="password"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder={config.apiKeys?.openai ? '已配置 (输入新密钥覆盖)' : 'sk-...'}
              />
            </div>
            <div className="settings-field">
              <label className="settings-label">Kimi (月之暗面) API Key</label>
              <input
                className="settings-input"
                type="password"
                value={kimiKey}
                onChange={(e) => setKimiKey(e.target.value)}
                placeholder={config.apiKeys?.kimi ? '已配置 (输入新密钥覆盖)' : 'sk-...'}
              />
            </div>
            <div className="settings-field">
              <label className="settings-label">Kimi Base URL</label>
              <input
                className="settings-input"
                value={kimiBaseUrl}
                onChange={(e) => setKimiBaseUrl(e.target.value)}
                placeholder="https://api.moonshot.cn/v1"
              />
            </div>
            <div className="settings-field">
              <label className="settings-label">DeepSeek API Key</label>
              <input
                className="settings-input"
                type="password"
                value={deepseekKey}
                onChange={(e) => setDeepseekKey(e.target.value)}
                placeholder={config.apiKeys?.deepseek ? '已配置 (输入新密钥覆盖)' : 'sk-...'}
              />
            </div>
            <div className="settings-field">
              <label className="settings-label">DeepSeek Base URL</label>
              <input
                className="settings-input"
                value={deepseekBaseUrl}
                onChange={(e) => setDeepseekBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com"
              />
            </div>
            <div className="settings-field">
              <label className="settings-label">Ollama 服务地址</label>
              <input
                className="settings-input"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                placeholder="http://localhost:11434"
              />
            </div>
          </div>
        )}

        {/* 默认模型 */}
        {subTab === 'model' && (
          <div className="settings-section">
            <div className="settings-section-title">默认模型</div>
            <div className="settings-field">
              <label className="settings-label">默认提供者</label>
              <select
                className="settings-select"
                value={defaultProvider}
                onChange={(e) => setDefaultProvider(e.target.value as Provider)}
              >
                <option value="openai">OpenAI</option>
                <option value="kimi">Kimi (月之暗面)</option>
                <option value="deepseek">DeepSeek</option>
                <option value="ollama">Ollama (本地)</option>
              </select>
            </div>
            <div className="settings-field">
              <label className="settings-label">默认模型名称</label>
              <select
                className="settings-select"
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
              >
                {models[defaultProvider]?.map(m => (
                  <option key={m} value={m}>{m}</option>
                )) || <option value={defaultModel}>{defaultModel}</option>}
              </select>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                ⓘ 设置新建对话时默认使用的大语言模型，已存在的历史对话不受此变更影响
              </span>
            </div>
          </div>
        )}

        {/* 外观 */}
        {subTab === 'appearance' && (
          <div className="settings-section">
            <div className="settings-section-title">快捷键</div>
            <div className="settings-field">
              <label className="settings-label">全局唤出快捷键</label>
              <input
                className="settings-input"
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder="CommandOrControl+Shift+A"
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                格式: CommandOrControl+Shift+Key
              </span>
            </div>

            <div className="settings-section-title" style={{ marginTop: '16px' }}>外观</div>
            <div className="settings-field">
              <label className="settings-label">
                窗口不透明度: {Math.round(opacity * 100)}%
              </label>
              <div className="settings-slider-row">
                <input
                  className="settings-slider"
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(opacity * 100)}
                  onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                />
                <span className="settings-slider-value">
                  {Math.round(opacity * 100)}%
                </span>
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                100% = 完全不透明，0% = 完全透明
              </span>
            </div>
            <div className="settings-toggle">
              <span className="settings-toggle-label">始终置顶</span>
              <div
                className={`settings-toggle-switch ${alwaysOnTop ? 'active' : ''}`}
                onClick={() => setAlwaysOnTop(!alwaysOnTop)}
              />
            </div>
          </div>
        )}

        {/* 自动化 */}
        {subTab === 'auto' && (
          <div className="settings-section">
            <div className="settings-section-title">自动化 API（分类/分析/撰写）</div>
            <div className="settings-toggle">
              <span className="settings-toggle-label">使用独立 API 配置</span>
              <div
                className={`settings-toggle-switch ${autoApiEnabled ? 'active' : ''}`}
                onClick={() => setAutoApiEnabled(!autoApiEnabled)}
              />
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', margin: '4px 0 10px 0' }}>
              关闭时自动复用上方聊天 API 配置
            </span>
            {autoApiEnabled && (
              <>
                <div className="settings-field">
                  <label className="settings-label">Provider</label>
                  <select
                    className="settings-select"
                    value={autoApiProvider}
                    onChange={(e) => setAutoApiProvider(e.target.value as Provider)}
                  >
                    <option value="openai">OpenAI</option>
                    <option value="kimi">Kimi</option>
                    <option value="deepseek">DeepSeek</option>
                    <option value="ollama">Ollama</option>
                  </select>
                </div>
                <div className="settings-field">
                  <label className="settings-label">Model</label>
                  <select
                    className="settings-select"
                    value={autoApiModel}
                    onChange={(e) => setAutoApiModel(e.target.value)}
                  >
                    {models[autoApiProvider]?.map(m => (
                      <option key={m} value={m}>{m}</option>
                    )) || <option value={autoApiModel}>{autoApiModel}</option>}
                  </select>
                </div>
                <div className="settings-field">
                  <label className="settings-label">API Key</label>
                  <input
                    className="settings-input"
                    type="password"
                    value={autoApiKey}
                    onChange={(e) => setAutoApiKey(e.target.value)}
                    placeholder={config.autoApiKey ? '已配置' : 'sk-...'}
                  />
                </div>
                <div className="settings-field">
                  <label className="settings-label">Base URL (可选)</label>
                  <input
                    className="settings-input"
                    value={autoApiBaseUrl}
                    onChange={(e) => setAutoApiBaseUrl(e.target.value)}
                    placeholder="留空使用默认地址"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* 保存按钮 */}
      <div style={{ padding: '10px 0 20px 0' }}>
        <button className="btn btn-primary" style={{ width: '100%' }} onClick={handleSave}>
          保存设置
        </button>
        {saveStatus && (
          <div style={{
            textAlign: 'center',
            fontSize: '12px',
            color: 'var(--success)',
            marginTop: '8px',
          }}>
            {saveStatus}
          </div>
        )}
      </div>
    </div>
  )
}
