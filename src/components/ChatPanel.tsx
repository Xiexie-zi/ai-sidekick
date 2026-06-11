import { useState, useRef, useEffect, useCallback } from 'react'
import { useChatStore, genId } from '@/stores/chatStore'
import { useConfigStore } from '@/stores/configStore'
import { useProcessStore } from '@/stores/processStore'
import MessageBubble from './MessageBubble'

import type { Provider } from '@/types/electron'

export default function ChatPanel() {
  const [input, setInput] = useState('')

  const messages = useChatStore((s) => s.messages)
  const isLoading = useChatStore((s) => s.isLoading)
  const error = useChatStore((s) => s.error)
  const addMessage = useChatStore((s) => s.addMessage)
  const setLoading = useChatStore((s) => s.setLoading)
  const setError = useChatStore((s) => s.setError)
  const appendToLastAssistant = useChatStore((s) => s.appendToLastAssistant)
  const finalizeStreaming = useChatStore((s) => s.finalizeStreaming)
  const clearMessages = useChatStore((s) => s.clearMessages)

  const models = useConfigStore((s) => s.models)
  const selectedProvider = useConfigStore((s) => s.activeProvider)
  const selectedModel = useConfigStore((s) => s.activeModel)
  const setActiveProvider = useConfigStore((s) => s.setActiveProvider)
  const setActiveModel = useConfigStore((s) => s.setActiveModel)

  const loadedDoc = useProcessStore((s) => s.loadedDoc)
  const activeRule = useProcessStore((s) => s.activeRule)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // 自动滚动到底部（即时定位，不产生动画）
  useEffect(() => {
    const el = messagesEndRef.current
    if (el) {
      el.scrollIntoView({ block: 'end' })
    }
  }, [messages])

  // 发送消息
  const handleSend = useCallback(async () => {
    const text = input.trim()
    if (!text || isLoading) return

    const api = window.electronAPI
    if (!api) {
      setError('Electron API 不可用')
      return
    }

    setInput('')
    setError(null)

    // 构建消息列表（排除 id 和 timestamp 字段）
    const apiMessages: Array<{ role: string; content: string }> = []

    // 如果有规范文档注入，添加系统消息
    if (loadedDoc && activeRule) {
      apiMessages.push({
        role: 'system',
        content: `${activeRule.rolePrompt}\n\n参考规范文档:\n${loadedDoc}`,
      })
    }

    // 添加历史消息（排除系统消息和 streaming 消息）
    for (const msg of messages) {
      if (msg.id === '__streaming__') continue
      if (msg.role === 'system') continue
      apiMessages.push({
        role: msg.role,
        content: msg.content,
      })
    }

    // 添加用户消息
    apiMessages.push({ role: 'user', content: text })

    // 添加到 UI
    addMessage({
      id: genId(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    })

    setLoading(true)

    // 流式调用
    api.chatStream(
      {
        model: selectedModel,
        provider: selectedProvider,
        messages: apiMessages,
      },
      (chunk) => {
        appendToLastAssistant(chunk)
      },
      () => {
        finalizeStreaming()
      },
      (err) => {
        setError(err)
        setLoading(false)
      }
    )
  }, [
    input, isLoading, selectedModel, selectedProvider,
    messages, loadedDoc, activeRule,
    addMessage, setLoading, setError, appendToLastAssistant, finalizeStreaming,
  ])

  // 快捷键发送
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // 提供者切换
  const handleProviderChange = (provider: Provider) => {
    setActiveProvider(provider)
    const modelList = models[provider]
    if (modelList && modelList.length > 0) {
      setActiveModel(modelList[0])
    }
  }

  return (
    <div className="chat-panel">
      {/* 模型选择器 */}
      <div className="model-bar">
        <select
          className="model-select"
          value={selectedProvider}
          onChange={(e) => handleProviderChange(e.target.value as Provider)}
        >
          <option value="openai">OpenAI</option>
          <option value="kimi">Kimi (月之暗面)</option>
          <option value="deepseek">DeepSeek</option>
          <option value="ollama">Ollama (本地)</option>
        </select>
        <select
          className="model-select"
          value={selectedModel}
          onChange={(e) => setActiveModel(e.target.value)}
        >
          <optgroup label={selectedProvider.toUpperCase()}>
            {models[selectedProvider]?.length > 0 ? (
              models[selectedProvider].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))
            ) : (
              <option value="">无可用模型</option>
            )}
          </optgroup>
        </select>
        <span className={`provider-badge ${selectedProvider}`}>
          {selectedProvider}
        </span>
      </div>

      {/* 错误提示 */}
      {error && (
        <div className="error-toast">
          <span>⚠ {error}</span>
          <button className="error-toast-close" onClick={() => setError(null)}>×</button>
        </div>
      )}

      {/* 消息列表 */}
      <div className="chat-messages">
        {messages.length === 0 && !isLoading && (
          <div className="empty-state">
            <div className="empty-state-icon">💬</div>
            <div className="empty-state-text">
              输入消息开始对话<br />
              Ctrl+Shift+A 呼出/隐藏侧边栏
            </div>
          </div>
        )}

        {messages.filter(m => m.role !== 'system').map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {isLoading && (
          <div className="loading-dots">
            <span />
            <span />
            <span />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 输入区域 */}
      <div className="chat-input-area">
        <div className="chat-input-row">
          <textarea
            ref={inputRef}
            className="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入消息... (Enter 发送, Shift+Enter 换行)"
            rows={1}
            disabled={isLoading}
          />
          <button
            className="chat-send-btn"
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
          >
            ➤
          </button>
        </div>
        <div className="chat-actions">
          <button className="chat-action-btn" onClick={clearMessages} disabled={isLoading}>
            清空对话
          </button>
          <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: 'auto', alignSelf: 'center' }}>
            {messages.filter(m => m.role !== 'system').length} 条消息
          </span>
        </div>
      </div>
    </div>
  )
}
