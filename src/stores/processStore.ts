import { create } from 'zustand'
import type { ProcessInfo, DocRule } from '@/types/electron'

interface PersonaInfo {
  rolePrompt: string
  isAuto: boolean
}

interface ProcessState {
  activeProcess: ProcessInfo | null
  activeRule: DocRule | null
  loadedDoc: string | null
  persona: PersonaInfo | null

  setActiveProcess: (info: ProcessInfo | null) => void
  setActiveRule: (rule: DocRule | null) => void
  setLoadedDoc: (doc: string | null) => void
  setPersona: (p: PersonaInfo | null) => void
}

export const useProcessStore = create<ProcessState>((set) => ({
  activeProcess: null,
  activeRule: null,
  loadedDoc: null,
  persona: null,

  setActiveProcess: (info) => set({ activeProcess: info }),
  setActiveRule: (rule) => set({ activeRule: rule }),
  setLoadedDoc: (doc) => set({ loadedDoc: doc }),
  setPersona: (p) => set({ persona: p }),
}))
