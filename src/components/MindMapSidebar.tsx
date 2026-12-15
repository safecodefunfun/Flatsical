import { useState } from 'react'
import { useStore } from '../store/useStore'

export function MindMapSidebar() {
  const mindmaps = useStore((state) => state.data.mindmaps)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const setActiveMindMap = useStore((state) => state.setActiveMindMap)
  const createMindMap = useStore((state) => state.createMindMap)
  const renameMindMap = useStore((state) => state.renameMindMap)
  const deleteMindMap = useStore((state) => state.deleteMindMap)
  const [renamingId, setRenamingId] = useState<string | null>(null)

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="sidebar-title">思维导图</span>
        <div className="sidebar-actions">
          <button
            className="icon-btn"
            title="新建空白思维导图"
            onClick={() => createMindMap()}
          >
            +
          </button>
        </div>
      </div>

      <button
        className="mindmap-template-card"
        onClick={() => createMindMap()}
        title="使用模板创建思维导图"
      >
        <span className="mindmap-template-icon">◈</span>
        <span className="mindmap-template-body">
          <strong>思维导图模板</strong>
          <span>中心主题 + 4 个分支 · 自动布局</span>
        </span>
        <span className="mindmap-template-action">使用</span>
      </button>

      <div className="tree-section-label">我的导图</div>
      <div className="tree-scroll">
        {mindmaps.length === 0 && (
          <div className="mindmap-empty-list">
            还没有思维导图
            <br />
            点击上方模板卡片即可开始。
          </div>
        )}
        {mindmaps.map((mindmap) => (
          <div
            key={mindmap.id}
            className={`canvas-list-item${mindmap.id === activeMindMapId ? ' active' : ''}`}
            onClick={() => setActiveMindMap(mindmap.id)}
          >
            <span className="canvas-list-icon mindmap-list-icon">⌘</span>
            <div className="canvas-list-body">
              {renamingId === mindmap.id ? (
                <input
                  className="inline-input"
                  autoFocus
                  defaultValue={mindmap.title}
                  onClick={(event) => event.stopPropagation()}
                  onBlur={(event) => {
                    renameMindMap(mindmap.id, event.target.value)
                    setRenamingId(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
                  }}
                />
              ) : (
                <span
                  className="canvas-list-title"
                  title="双击重命名"
                  onDoubleClick={(event) => {
                    event.stopPropagation()
                    setRenamingId(mindmap.id)
                  }}
                >
                  {mindmap.title}
                </span>
              )}
              <span className="canvas-list-meta">
                {mindmap.nodes.length} 个主题 · 自动布局
              </span>
            </div>
            <button
              className="tree-action"
              title="删除思维导图"
              onClick={(event) => {
                event.stopPropagation()
                if (window.confirm(`删除思维导图「${mindmap.title}」？`)) {
                  deleteMindMap(mindmap.id)
                }
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      <div className="sidebar-foot">
        思维导图按层级自动排布，不能自由拖动节点；与画布、笔记共用本地数据。
      </div>
    </aside>
  )
}
