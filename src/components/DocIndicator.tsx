import { useProcessStore } from '@/stores/processStore'

export default function DocIndicator() {
  const activeProcess = useProcessStore((s) => s.activeProcess)
  const activeRule = useProcessStore((s) => s.activeRule)

  return (
    <div className={`doc-indicator ${!activeRule ? 'inactive' : ''}`}>
      <span className="doc-indicator-icon">
        {activeProcess ? '🖥️' : '💤'}
      </span>
      <span className="doc-indicator-text">
        {activeRule
          ? `规则: ${activeRule.rolePrompt.slice(0, 35)}...`
          : activeProcess
            ? `活跃进程: ${activeProcess.name}`
            : '等待检测活跃进程...'}
      </span>
    </div>
  )
}
