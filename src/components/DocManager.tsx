import { useState, useEffect, useCallback } from 'react'
import CategoryRules from '@/components/CategoryRules'

const SUB_TABS = [
  { id: 'list', label: '文档列表', icon: '📋' },
  { id: 'rules', label: '分类规则', icon: '🏷️' },
] as const

export default function DocManager() {
  const [subTab, setSubTab] = useState<string>('list')
  const [docs, setDocs] = useState<string[]>([])
  const [editingDoc, setEditingDoc] = useState<string | null>(null)
  const [editorContent, setEditorContent] = useState('')
  const [editorFilename, setEditorFilename] = useState('')
  const [isNew, setIsNew] = useState(false)

  // F9: AI 撰写
  const [showSpecDialog, setShowSpecDialog] = useState(false)
  const [specTopic, setSpecTopic] = useState('')
  const [generating, setGenerating] = useState(false)

  const loadDocs = useCallback(async () => {
    const api = window.electronAPI
    if (!api) return
    const list = await api.listDocs()
    setDocs(list)
  }, [])

  useEffect(() => {
    loadDocs()
  }, [loadDocs])

  const handleOpen = async (filename: string) => {
    const api = window.electronAPI
    if (!api) return
    const content = await api.loadDoc(filename)
    if (content !== null) {
      setEditorFilename(filename)
      setEditorContent(content)
      setEditingDoc(filename)
      setIsNew(false)
    }
  }

  const handleNew = () => {
    setEditorFilename('new-doc.md')
    setEditorContent('')
    setEditingDoc('__new__')
    setIsNew(true)
  }

  const handleSave = async () => {
    const api = window.electronAPI
    if (!api) return
    if (!editorFilename.trim()) return

    let filename = editorFilename
    if (!filename.match(/\.(md|txt|json)$/i)) {
      filename += '.md'
      setEditorFilename(filename)
    }

    await api.saveDoc(filename, editorContent)
    setEditingDoc(null)
    setIsNew(false)
    loadDocs()
  }

  const handleDelete = async (filename: string) => {
    const api = window.electronAPI
    if (!api) return
    await api.deleteDoc(filename)
    if (editingDoc === filename) {
      setEditingDoc(null)
    }
    loadDocs()
  }

  const handleCancel = () => {
    setEditingDoc(null)
    setIsNew(false)
  }

  // F9: AI 撰写
  const handleGenerateSpec = () => {
    const api = window.electronAPI
    if (!api) return
    const topic = specTopic.trim()
    if (!topic) return

    setShowSpecDialog(false)
    setGenerating(true)

    const safeName = topic
      .replace(/[<>:"/\\|?*]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 40) + '.md'

    setEditorFilename(safeName)
    setEditingDoc('__generating__')
    setIsNew(true)
    setEditorContent('')

    api.generateSpec(
      topic,
      (chunk) => {
        setEditorContent((prev) => prev + chunk)
      },
      () => {
        setGenerating(false)
        setSpecTopic('')
      },
      (err) => {
        setGenerating(false)
        setEditorContent((prev) => prev + `\n\n---\n生成失败: ${err}`)
      }
    )
  }

  if (editingDoc) {
    return (
      <div className="doc-manager">
        <div className="doc-editor">
          <div className="doc-editor-header">
            <input
              className="doc-editor-filename"
              value={editorFilename}
              onChange={(e) => setEditorFilename(e.target.value)}
              placeholder="文档名称.md"
              disabled={generating}
            />
          </div>
          <textarea
            className="doc-editor-textarea"
            value={editorContent}
            onChange={(e) => setEditorContent(e.target.value)}
            placeholder={generating ? 'AI 正在撰写中...' : '输入文档内容... (支持 Markdown 格式)'}
            readOnly={generating}
          />
          <div className="doc-editor-actions">
            <button className="btn btn-secondary" onClick={handleCancel} disabled={generating}>
              取消
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={generating}>
              {isNew ? '创建' : '保存'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="doc-manager">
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

      {subTab === 'list' && (
        <>
          <div style={{
            padding: '10px 12px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
          }}>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <strong>规范文档</strong>是 AI 助手的「行为手册」。
              当检测到活跃进程时，系统根据进程分类自动加载对应文档，
              将其作为对话上下文注入给 AI，确保回复风格符合当前场景要求。
            </div>
          </div>

          <div style={{ padding: '8px', borderBottom: '1px solid var(--border)', display: 'flex', gap: '6px' }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleNew}>
              + 新建
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 1, background: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}
              onClick={() => setShowSpecDialog(true)}
            >
              🤖 AI 撰写
            </button>
          </div>

          {showSpecDialog && (
            <div style={{
              padding: '12px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--bg-secondary)',
            }}>
              <div style={{ fontSize: '12px', marginBottom: '8px', color: 'var(--text-secondary)' }}>
                输入场景主题，AI 将生成该场景下的助手行为规范
              </div>
              <input
                className="settings-input"
                value={specTopic}
                onChange={(e) => setSpecTopic(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleGenerateSpec()}
                placeholder="例如: 编程开发、游戏陪伴、学术写作"
                autoFocus
              />
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setShowSpecDialog(false)}>
                  取消
                </button>
                <button className="btn btn-primary" onClick={handleGenerateSpec} disabled={!specTopic.trim()}>
                  开始生成
                </button>
              </div>
            </div>
          )}

          <div className="doc-list">
            {docs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📋</div>
                <div className="empty-state-text">
                  还没有规范文档<br />
                  点击上方按钮创建或 AI 撰写
                </div>
              </div>
            ) : (
              docs.map((doc) => (
                <div key={doc} className="doc-item" onClick={() => handleOpen(doc)}>
                  <div className="doc-item-name">
                    <span className="doc-item-icon">
                      {doc.endsWith('.md') ? '📝' : doc.endsWith('.txt') ? '📄' : '📋'}
                    </span>
                    {doc}
                  </div>
                  <div className="doc-item-actions">
                    <button
                      className="doc-item-btn"
                      onClick={(e) => { e.stopPropagation(); handleOpen(doc) }}
                      title="编辑"
                    >
                      ✏️
                    </button>
                    <button
                      className="doc-item-btn delete"
                      onClick={(e) => { e.stopPropagation(); handleDelete(doc) }}
                      title="删除"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {subTab === 'rules' && <CategoryRules />}
    </div>
  )
}
