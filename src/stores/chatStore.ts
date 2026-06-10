import { create } from 'zustand'
import type { ChatMessage } from '@/types/electron'

interface ChatState {
  messages: ChatMessage[]
  isLoading: boolean
  streamingContent: string
  error: string | null

  addMessage: (msg: ChatMessage) => void
  setStreaming: (content: string) => void
  setLoading: (loading: boolean) => void
  setError: (err: string | null) => void
  clearMessages: () => void
  appendToLastAssistant: (chunk: string) => void
  finalizeStreaming: () => void
}

let msgId = 0
function genId(): string {
  return `msg_${Date.now()}_${++msgId}`
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  isLoading: false,
  streamingContent: '',
  error: null,

  addMessage: (msg) =>
    set((s) => ({ messages: [...s.messages, msg] })),

  setStreaming: (content) => set({ streamingContent: content }),

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (err) => set({ error: err }),

  clearMessages: () => {
    // 保留系统消息（规范注入）
    const systemMsgs = get().messages.filter(m => m.role === 'system')
    set({ messages: systemMsgs, streamingContent: '', error: null })
  },

  appendToLastAssistant: (chunk) => {
    const msgs = get().messages
    const last = msgs[msgs.length - 1]
    if (last && last.role === 'assistant' && last.id === '__streaming__') {
      set({
        messages: [
          ...msgs.slice(0, -1),
          { ...last, content: last.content + chunk },
        ],
      })
    } else {
      // 创建新的 streaming 消息
      set({
        messages: [
          ...msgs,
          {
            id: '__streaming__',
            role: 'assistant',
            content: chunk,
            timestamp: Date.now(),
          },
        ],
      })
    }
  },

  finalizeStreaming: () => {
    const msgs = get().messages
    const last = msgs[msgs.length - 1]
    if (last && last.id === '__streaming__') {
      set({
        messages: [
          ...msgs.slice(0, -1),
          { ...last, id: genId() },
        ],
      })
    }
    set({ isLoading: false, streamingContent: '' })
  },
}))

export { genId }
