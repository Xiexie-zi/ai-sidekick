interface Props {
  onMouseDown?: (e: React.MouseEvent) => void
}

export default function SidebarHeader({ onMouseDown }: Props) {
  const handleHide = () => {
    window.electronAPI?.toggleWindow()
  }

  const handleTogglePin = () => {
    // 切换置顶由托盘菜单控制，此处留作扩展
  }

  return (
    <div className="title-bar" onMouseDown={onMouseDown}>
      <div className="title-bar-left">
        <span className="title-bar-logo">⚡</span>
        <span className="title-bar-text">AI Sidekick</span>
      </div>
      <div className="title-bar-right">
        <button className="title-btn" onClick={handleTogglePin} title="置顶">
          📌
        </button>
        <button className="title-btn close" onClick={handleHide} title="隐藏 (Ctrl+Shift+A)">
          ✕
        </button>
      </div>
    </div>
  )
}
