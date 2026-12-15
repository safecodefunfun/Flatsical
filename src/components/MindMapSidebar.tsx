import { useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { ContextSidebar } from './ContextSidebar'
import { Menu, type MenuItemSpec } from './Menu'
import { Icon } from './Icon'
import { SaveStatus } from './SaveStatus'

export function MindMapSidebar() {
  const mindmaps = useStore((state) => state.data.mindmaps)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const setActiveMindMap = useStore((state) => state.setActiveMindMap)
  const createMindMap = useStore((state) => state.createMindMap)
  const renameMindMap = useStore((state) => state.renameMindMap)
  const deleteMindMap = useStore((state) => state.deleteMindMap)
  const setSidebarOpen = useStore((state) => state.setSidebarOpen)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const menuAnchor = useRef<HTMLButtonElement | null>(null)

  return (
    <ContextSidebar
      title="思维导图"
      count={mindmaps.length}
      actions={
        <button
          type="button"
          className="icon-btn"
          aria-label="新建思维导图"
          title="新建思维导图"
          onClick={() => createMindMap()}
        >
          <Icon name="plus" />
        </button>
      }
      footer={
        <>
          <SaveStatus compact />
          <span className="grow" />
          <span>{mindmaps.length} 张</span>
        </>
      }
    >
      {mindmaps.map((mindmap) => {
        const items: MenuItemSpec[] = [
          { label: '重命名', icon: 'edit', onSelect: () => setRenamingId(mindmap.id) },
          {
            label: '删除导图',
            icon: 'trash',
            danger: true,
            separated: true,
            onSelect: () => deleteMindMap(mindmap.id),
          },
        ]
        return (
          <div
            key={mindmap.id}
            className={`list-item${mindmap.id === activeMindMapId ? ' is-active' : ''}`}
          >
            <button
              type="button"
              className="list-item-main"
              aria-current={mindmap.id === activeMindMapId ? 'true' : undefined}
              onClick={() => {
                setActiveMindMap(mindmap.id)
                if (window.innerWidth < 1024) setSidebarOpen(false)
              }}
            >
              <Icon name="mindmap" />
              <span className="list-item-body">
                {renamingId === mindmap.id ? (
                  <input
                    className="inline-input"
                    autoFocus
                    defaultValue={mindmap.title}
                    aria-label="导图名称"
                    onClick={(event) => event.stopPropagation()}
                    onBlur={(event) => {
                      renameMindMap(mindmap.id, event.target.value)
                      setRenamingId(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
                      if (event.key === 'Escape') setRenamingId(null)
                    }}
                  />
                ) : (
                  <span className="list-item-title">{mindmap.title}</span>
                )}
                <span className="list-item-meta">{mindmap.nodes.length} 个主题 · 自动布局</span>
              </span>
            </button>
            <div className="row-actions">
              <div className="menu-anchor">
                <button
                  type="button"
                  className="icon-btn is-sm"
                  aria-label={`${mindmap.title} 的更多操作`}
                  aria-expanded={menuId === mindmap.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    menuAnchor.current = event.currentTarget
                    setMenuId(menuId === mindmap.id ? null : mindmap.id)
                  }}
                >
                  <Icon name="more" size={14} />
                </button>
                {menuId === mindmap.id && (
                  <Menu
                    label={`${mindmap.title} 操作`}
                    items={items}
                    onClose={() => setMenuId(null)}
                    anchorRef={menuAnchor}
                  />
                )}
              </div>
            </div>
          </div>
        )
      })}
      {mindmaps.length === 0 && (
        <div className="side-empty">
          <p>还没有思维导图。</p>
          <button className="btn btn-sm" onClick={() => createMindMap()}>
            使用模板新建
          </button>
        </div>
      )}
    </ContextSidebar>
  )
}
