import { useState, useEffect, useCallback } from 'react'
import { useConfigStore } from '@/stores/configStore'
import type { CategoryRule } from '@/types/electron'

export default function CategoryRules() {
  const config = useConfigStore((s) => s.config)
  const updateCategoryRule = useConfigStore((s) => s.updateCategoryRule)
  const addCategoryRule = useConfigStore((s) => s.addCategoryRule)
  const removeCategoryRule = useConfigStore((s) => s.removeCategoryRule)
  const [saveStatus, setSaveStatus] = useState('')
  const [processCategories, setProcessCategories] = useState<Record<string, string>>({})
  const [historyCategories, setHistoryCategories] = useState<string[]>([])

  // 加载进程分类统计
  useEffect(() => {
    async function load() {
      const api = window.electronAPI
      if (!api) return
      const history = await api.getProcessHistory()
      const map: Record<string, string> = {}
      for (const entry of history.entries) {
        if (entry.category) {
          map[entry.processName] = entry.category
        }
      }
      setProcessCategories(map)
      setHistoryCategories(history.categories || [])
    }
    load()
  }, [])

  const handleSave = useCallback(async () => {
    const api = window.electronAPI
    if (!api || !config) return
    const updates = { categoryRules: config.categoryRules || [] }
    await api.saveConfig(updates)
    setSaveStatus('已保存')
    setTimeout(() => setSaveStatus(''), 2000)
  }, [config])

  const categoryRules = config?.categoryRules || []

  const getCategoryEmoji = (cat: string) => {
    if (cat === '游戏') return '🎮'
    if (cat === '办公') return '💼'
    if (cat === '娱乐') return '🎬'
    return '📦'
  }

  const getProcessCount = (category: string) => {
    return Object.values(processCategories).filter(c => c === category).length
  }

  // 找出进程分类中有但规则中未配置的分类
  const ruleCategories = categoryRules.map(r => r.category)
  const missingCategories = historyCategories.filter(c => !ruleCategories.includes(c))

  return (
    <div className="doc-manager">
      <div style={{ padding: '10px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px' }}>
          按分类绑定规范文档和角色提示词。进程通过分类自动匹配对应规则。
        </div>
      </div>

      <div className="doc-list">
        {categoryRules.length === 0 && missingCategories.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <div className="empty-state-text">
              暂无分类规则<br />
              点击下方添加按钮创建
            </div>
          </div>
        )}

        {categoryRules.map((rule, idx) => (
          <div key={idx} className="rule-item" style={{ padding: '10px' }}>
            <div className="rule-item-header" style={{ marginBottom: '8px' }}>
              <span className="rule-item-index" style={{ fontSize: '13px' }}>
                {getCategoryEmoji(rule.category)} {rule.category}
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                  {getProcessCount(rule.category)} 个进程
                </span>
              </span>
              <button
                className="rule-item-remove"
                onClick={() => removeCategoryRule(idx)}
              >
                移除
              </button>
            </div>
            <div className="rule-field">
              <div className="rule-field-label">分类名</div>
              <input
                className="rule-field-input"
                value={rule.category}
                onChange={(e) =>
                  updateCategoryRule(idx, { ...rule, category: e.target.value })
                }
              />
            </div>
            <div className="rule-field">
              <div className="rule-field-label">规范文档路径</div>
              <input
                className="rule-field-input"
                value={rule.docPath}
                onChange={(e) =>
                  updateCategoryRule(idx, { ...rule, docPath: e.target.value })
                }
              />
            </div>
            <div className="rule-field">
              <div className="rule-field-label">角色提示词</div>
              <input
                className="rule-field-input"
                value={rule.rolePrompt}
                onChange={(e) =>
                  updateCategoryRule(idx, { ...rule, rolePrompt: e.target.value })
                }
              />
            </div>
          </div>
        ))}

        {/* 未配置规则的分类提示 */}
        {missingCategories.length > 0 && (
          <>
            <div style={{
              padding: '6px 10px',
              fontSize: '11px',
              color: 'var(--text-muted)',
              borderTop: '1px solid var(--border)',
              borderBottom: '1px solid var(--border)',
              background: 'var(--bg-tertiary)',
            }}>
              以下分类尚未配置规则，点击可快速添加：
            </div>
            {missingCategories.map(cat => (
              <div
                key={cat}
                style={{
                  padding: '8px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px dashed var(--border)',
                  cursor: 'pointer',
                  background: 'var(--bg-secondary)',
                }}
                onClick={() =>
                  addCategoryRule({
                    category: cat,
                    docPath: '',
                    rolePrompt: '',
                  })
                }
              >
                <span style={{ fontSize: '13px' }}>
                  {getCategoryEmoji(cat)} {cat}
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '8px' }}>
                    {getProcessCount(cat)} 个进程
                  </span>
                </span>
                <span style={{ fontSize: '12px', color: 'var(--accent)' }}>
                  + 添加规则
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      <div style={{ padding: '8px', borderTop: '1px solid var(--border)', display: 'flex', gap: '6px' }}>
        <button
          className="btn btn-secondary"
          style={{ flex: 1 }}
          onClick={() =>
            addCategoryRule({
              category: '新分类',
              docPath: '',
              rolePrompt: '',
            })
          }
        >
          + 添加分类规则
        </button>
        <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
          保存规则
        </button>
      </div>

      {saveStatus && (
        <div style={{
          padding: '6px 12px',
          fontSize: '12px',
          color: 'var(--success)',
          textAlign: 'center',
          background: 'var(--bg-secondary)',
        }}>
          {saveStatus}
        </div>
      )}
    </div>
  )
}
