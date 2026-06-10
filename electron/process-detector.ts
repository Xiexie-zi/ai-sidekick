import activeWin from 'active-win'

export interface ProcessInfo {
  name: string
  title: string
  owner: {
    name: string
    path: string
  }
}

type ProcessCallback = (info: ProcessInfo | null) => void

export class ProcessDetector {
  private intervalId: NodeJS.Timeout | null = null
  private lastProcessName: string = ''
  private lastExternalProcess: ProcessInfo | null = null
  private callback: ProcessCallback | null = null
  private debounceTimer: NodeJS.Timeout | null = null
  private readonly POLL_INTERVAL = 1000
  private readonly DEBOUNCE_MS = 2000
  private readonly ignoreNames: string[]
  private isOwnWindowFocused: () => boolean

  constructor(ignoreNames: string[], isOwnWindowFocused: () => boolean) {
    // active-win 在 Windows 上返回的进程名不含 .exe 后缀，统一标准化
    this.ignoreNames = ignoreNames.map(n => n.toLowerCase().replace(/\.exe$/, ''))
    this.isOwnWindowFocused = isOwnWindowFocused
  }

  start(callback: ProcessCallback): void {
    this.callback = callback
    this.poll()
    this.intervalId = setInterval(() => this.poll(), this.POLL_INTERVAL)
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
      this.debounceTimer = null
    }
    this.callback = null
  }

  getLastExternalProcess(): ProcessInfo | null {
    return this.lastExternalProcess
  }

  private async poll(): Promise<void> {
    try {
      const win = await activeWin()
      if (!win) {
        this.emitSwitch(null)
        return
      }

      const info: ProcessInfo = {
        name: win.owner.name,
        title: win.title,
        owner: {
          name: win.owner.name,
          path: win.owner.path,
        },
      }

      // 始终忽略自身进程（侧边栏隐藏/显示时也可能短暂捕获到）
      if (this.ignoreNames.includes(info.name.toLowerCase())) {
        return
      }

      // 记录外部进程
      this.lastExternalProcess = info

      // 进程名变化时，防抖后再通知
      if (info.name !== this.lastProcessName) {
        this.lastProcessName = info.name
        if (this.debounceTimer) clearTimeout(this.debounceTimer)
        this.debounceTimer = setTimeout(() => {
          this.emitSwitch(info)
        }, this.DEBOUNCE_MS)
      }
    } catch {
      // active-win 在某些情况下可能抛异常，忽略
    }
  }

  private emitSwitch(info: ProcessInfo | null): void {
    if (this.callback) {
      this.callback(info)
    }
  }
}
