import { useState, useEffect, useCallback } from "react"
import type { ProcessHistoryData } from "@/types/electron"

const DEFAULT_CATEGORIES = ["游戏", "办公", "娱乐"]

const CATEGORY_EMOJI: Record<string, string> = {
  "游戏": "🎮",
  "办公": "💼",
  "娱乐": "🎬",
}

export default function ProcessHistory() {
  const [history, setHistory] = useState<ProcessHistoryData>({
    version: 2,
    entries: [],
    categories: DEFAULT_CATEGORIES,
  })
  const [selected, setSelected] = useState<string | null>(null)
  const [editCategory, setEditCategory] = useState("")
  const [editNotes, setEditNotes] = useState("")
  const [classifying, setClassifying] = useState(false)
  const [statusMsg, setStatusMsg] = useState("")
  const [showCategoryMgmt, setShowCategoryMgmt] = useState(false)
  const [newCategory, setNewCategory] = useState("")

  const load = useCallback(async () => {
    const api = window.electronAPI
    if (!api) return
    const data = await api.getProcessHistory()
    if (!data.categories || data.categories.length === 0) {
      data.categories = [...DEFAULT_CATEGORIES]
    }
    data.entries.sort((a, b) => b.lastSeen - a.lastSeen)
    setHistory(data)
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (selected) {
      const entry = history.entries.find(e => e.processName === selected)
      if (entry) {
        setEditCategory(entry.category)
        setEditNotes(entry.userNotes)
      }
    }
  }, [selected, history.entries])

  const handleSave = async () => {
    const api = window.electronAPI
    if (!api || !selected) return
    const entries = history.entries.map(e =>
      e.processName === selected
        ? { ...e, category: editCategory, userNotes: editNotes }
        : e
    )
    const updated = { ...history, entries }
    await api.saveProcessHistory(updated)
    setHistory(updated)
    setStatusMsg("已保存")
    setTimeout(() => setStatusMsg(""), 1500)
  }

  const handleDelete = async () => {
    const api = window.electronAPI
    if (!api || !selected) return
    const entries = history.entries.filter(e => e.processName !== selected)
    const updated = { ...history, entries }
    await api.saveProcessHistory(updated)
    setHistory(updated)
    setSelected(null)
  }

  const handleClassify = async () => {
    const api = window.electronAPI
    if (!api) return
    const unclassified = history.entries.filter(e => !e.category).map(e => e.processName)
    if (unclassified.length === 0) {
      setStatusMsg("所有进程已分类")
      setTimeout(() => setStatusMsg(""), 2000)
      return
    }
    setClassifying(true)
    setStatusMsg("AI 分类中...")
    try {
      const result = await api.classifyProcesses(unclassified)
      const entries = history.entries.map(e => {
        const category = result[e.processName]
        return category ? { ...e, category } : e
      })
      const updated = { ...history, entries }
      await api.saveProcessHistory(updated)
      setHistory(updated)
      setStatusMsg(`分类完成：${Object.keys(result).length} 个进程`)
    } catch (err: any) {
      setStatusMsg(`分类失败: ${err.message || err}`)
      setClassifying(false)
      return // 错误消息显示更久
    }
    setClassifying(false)
    setTimeout(() => setStatusMsg(""), 3000)
  }

  const handleAddCategory = () => {
    const cat = newCategory.trim()
    if (!cat || history.categories.includes(cat)) return
    setHistory({ ...history, categories: [...history.categories, cat] })
    setNewCategory("")
  }

  const handleRemoveCategory = (cat: string) => {
    if (DEFAULT_CATEGORIES.includes(cat)) return
    setHistory({
      ...history,
      categories: history.categories.filter(c => c !== cat),
      entries: history.entries.map(e => (e.category === cat ? { ...e, category: "" } : e)),
    })
  }

  const handleSaveCategories = async () => {
    const api = window.electronAPI
    if (!api) return
    await api.saveProcessHistory(history)
    setStatusMsg("分类列表已保存")
    setTimeout(() => setStatusMsg(""), 2000)
  }

  const formatTime = (ts: number) => {
    const d = new Date(ts)
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
  }

  const getCategoryEmoji = (cat: string) => CATEGORY_EMOJI[cat] || "📦"

  const selectedEntry = selected ? history.entries.find(e => e.processName === selected) : null

  return (
    <div className="doc-manager">
      <div style={{ padding: "8px", borderBottom: "1px solid var(--border)", display: "flex", gap: "6px" }}>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleClassify} disabled={classifying}>
          {classifying ? "分类中..." : "🤖 AI 自动分类"}
        </button>
        <button className="btn btn-secondary" onClick={() => setShowCategoryMgmt(!showCategoryMgmt)}>
          🏷️ 管理分类
        </button>
      </div>

      {showCategoryMgmt && (
        <div style={{ padding: "10px", borderBottom: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
          <div style={{ fontSize: "12px", fontWeight: 600, marginBottom: "8px", color: "var(--text-primary)" }}>
            分类列表
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" }}>
            {history.categories.map(cat => (
              <span key={cat} style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 8px", borderRadius: "12px", fontSize: "12px", background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}>
                {getCategoryEmoji(cat)} {cat}
                {!DEFAULT_CATEGORIES.includes(cat) && (
                  <button onClick={() => handleRemoveCategory(cat)} style={{ cursor: "pointer", background: "none", border: "none", color: "var(--text-muted)", fontSize: "14px", padding: "0 2px", lineHeight: 1 }}>
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <input className="settings-input" style={{ flex: 1, fontSize: "12px" }} value={newCategory} onChange={e => setNewCategory(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAddCategory()} placeholder="自定义分类名称..." />
            <button className="btn btn-secondary" onClick={handleAddCategory} style={{ fontSize: "12px" }}>添加</button>
          </div>
          <div style={{ marginTop: "6px", display: "flex", justifyContent: "flex-end" }}>
            <button className="btn btn-primary" onClick={handleSaveCategories} style={{ fontSize: "12px" }}>保存分类</button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div style={{ padding: "6px 12px", fontSize: "12px", color: "var(--accent)", background: "var(--accent-dim)", textAlign: "center" }}>
          {statusMsg}
        </div>
      )}

      <div className="doc-list">
        {history.entries.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📊</div>
            <div className="empty-state-text">尚无进程记录<br />切换应用窗口后自动记录</div>
          </div>
        ) : (
          history.entries.map(entry => (
            <div key={entry.processName} className={`doc-item ${selected === entry.processName ? "rule-item" : ""}`} onClick={() => setSelected(entry.processName)} style={selected === entry.processName ? { borderColor: "var(--accent)" } : {}}>
              <div style={{ flex: 1 }}>
                <div className="doc-item-name" style={{ justifyContent: "space-between" }}>
                  <span>
                    <span style={{ fontSize: "14px", marginRight: "6px" }}>{getCategoryEmoji(entry.category)}</span>
                    <span style={{ fontWeight: 600 }}>{entry.processName}</span>
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{entry.visitCount} 次</span>
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", display: "flex", justifyContent: "space-between" }}>
                  <span>{entry.category || "-未分类-"}</span>
                  <span>{formatTime(entry.lastSeen)}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {selectedEntry && (
        <div style={{ padding: "10px", borderTop: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
          <div style={{ fontSize: "12px", fontWeight: 600, marginBottom: "8px", color: "var(--text-primary)" }}>
            {selectedEntry.processName}
          </div>
          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "8px" }}>
            最后窗口: {selectedEntry.windowTitle || "无"} · 访问 {selectedEntry.visitCount} 次
          </div>
          <div className="settings-field">
            <label className="settings-label">分类</label>
            <select className="settings-select" value={editCategory} onChange={e => setEditCategory(e.target.value)}>
              <option value="">-未分类-</option>
              {history.categories.map(c => (
                <option key={c} value={c}>{getCategoryEmoji(c)} {c}</option>
              ))}
            </select>
          </div>
          <div className="settings-field">
            <label className="settings-label">备注</label>
            <input className="settings-input" value={editNotes} onChange={e => setEditNotes(e.target.value)} placeholder="添加备注..." />
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>保存</button>
            <button className="btn btn-danger" onClick={handleDelete}>删除</button>
          </div>
        </div>
      )}
    </div>
  )
}
