import { useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { canvasToMarkdown } from '../lib/canvasMarkdown'
import { folderPath, sanitizeFileName } from '../lib/paths'
import { mindMapToMarkdown } from '../lib/mindmap'
import { downloadBlob, downloadText } from '../lib/download'
import { ACCENT_PRESETS, DENSITY_OPTIONS } from '../lib/prefs'
import { Icon } from './Icon'
import { Menu, type MenuItemSpec } from './Menu'
import { ImportButton } from './ImportButton'
import { SaveStatus } from './SaveStatus'

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const VIEW_LABEL = {
  notes: '知识库',
  canvas: '画布',
  mindmap: '思维导图',
  graph: '关系图谱',
} as const

/** 页头：面包屑 + 保存状态 + 面板开关 + 更多。视图导航已交给左侧 Rail。 */
export function AppHeader() {
  const view = useStore((state) => state.view)
  const data = useStore((state) => state.data)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const inspectorOpen = useStore((state) => state.inspectorOpen)
  const toggleInspector = useStore((state) => state.toggleInspector)
  const openPalette = useStore((state) => state.openPalette)
  const sidebarOpen = useStore((state) => state.sidebarOpen)
  const toggleSidebar = useStore((state) => state.toggleSidebar)
  const renameCanvas = useStore((state) => state.renameCanvas)
  const renameMindMap = useStore((state) => state.renameMindMap)
  const notify = useStore((state) => state.notify)
  const density = useStore((state) => state.density)
  const accent = useStore((state) => state.accent)
  const setDensity = useStore((state) => state.setDensity)
  const setAccent = useStore((state) => state.setAccent)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState('')

  const note = data.notes.find((item) => item.id === activeNoteId) ?? null
  const canvas = data.canvases.find((item) => item.id === activeCanvasId) ?? null
  const mindmap = data.mindmaps.find((item) => item.id === activeMindMapId) ?? null
  const path = note ? folderPath(data.folders, note.folderId) : []

  const exportZip = async () => {
    try {
      // JSZip 体积较大，导出时再加载，避免进入首屏包。
      const { buildVaultZip } = await import('../lib/vault')
      const blob = await buildVaultZip(data)
      downloadBlob(blob, `flatsical-vault-${today()}.zip`)
      notify('已导出知识库 ZIP（Markdown + JSON）', { tone: 'success' })
    } catch (error) {
      notify(error instanceof Error ? error.message : '导出失败', { tone: 'danger' })
    }
  }

  const exportJson = () => {
    downloadText(
      JSON.stringify(data, null, 2),
      `flatsical-vault-${today()}.json`,
      'application/json;charset=utf-8',
    )
    notify('已导出 JSON 快照', { tone: 'success' })
  }

  const exportCanvas = () => {
    if (!canvas) return
    const noteTitles = Object.fromEntries(data.notes.map((item) => [item.id, item.title]))
    downloadText(canvasToMarkdown(canvas, noteTitles), `${sanitizeFileName(canvas.title, '画布')}.md`)
    notify('已导出当前画布 Markdown', { tone: 'success' })
  }

  const exportMindMap = () => {
    if (!mindmap) return
    downloadText(mindMapToMarkdown(mindmap), `${sanitizeFileName(mindmap.title, '思维导图')}.md`)
    notify('已导出当前导图 Markdown', { tone: 'success' })
  }

  const startRename = (title: string) => {
    setDraft(title)
    setRenaming(true)
  }

  const commitRename = () => {
    setRenaming(false)
    if (view === 'canvas' && canvas && draft.trim() && draft.trim() !== canvas.title) {
      renameCanvas(canvas.id, draft)
    }
    if (view === 'mindmap' && mindmap && draft.trim() && draft.trim() !== mindmap.title) {
      renameMindMap(mindmap.id, draft)
    }
  }

  const items: MenuItemSpec[] = []
  if (view === 'canvas' || view === 'mindmap') {
    items.push({
      label: view === 'canvas' ? '重命名当前画布' : '重命名当前导图',
      icon: 'edit',
      onSelect: () => startRename((view === 'canvas' ? canvas?.title : mindmap?.title) ?? ''),
    })
  }
  items.push({ label: '导出知识库 ZIP（Markdown）', icon: 'download', onSelect: exportZip })
  items.push({ label: '导出完整 JSON 快照', icon: 'download', onSelect: exportJson })
  if (canvas) {
    items.push({ label: '导出当前画布 Markdown', icon: 'canvas', onSelect: exportCanvas })
  }
  if (mindmap) {
    items.push({ label: '导出当前导图 Markdown', icon: 'mindmap', onSelect: exportMindMap })
  }

  return (
    <header className="topbar">
      <nav className="crumbs" aria-label="位置">
        <span className="crumb-link">{VIEW_LABEL[view]}</span>
        {view === 'notes' &&
          path.map((segment, index) => (
            <span key={`${segment}-${index}`} className="crumb-group">
              <span className="crumb-sep">/</span>
              <span>{segment}</span>
            </span>
          ))}
        <span className="crumb-sep">/</span>
        {view === 'notes' && <span className="current">{note?.title ?? '没有打开的笔记'}</span>}
        {view === 'graph' && <span className="current">全部笔记</span>}
        {view !== 'notes' && view !== 'graph' && (
          <span className="current crumb-rename">
            {renaming ? (
              <input
                className="crumb-input"
                autoFocus
                value={draft}
                aria-label="重命名标题"
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return
                  if (event.key === 'Enter') commitRename()
                  if (event.key === 'Escape') setRenaming(false)
                }}
              />
            ) : (
              (view === 'canvas' ? canvas?.title : mindmap?.title) ?? '未命名'
            )}
          </span>
        )}
      </nav>

      <div className="top-actions">
        <SaveStatus onExportBackup={exportJson} />
        <button
          type="button"
          className="icon-btn"
          aria-label="命令面板"
          title="命令面板 (⌘K)"
          onClick={openPalette}
        >
          <Icon name="search" />
        </button>
        {view !== 'graph' && (
          <button
            type="button"
            className={`icon-btn top-sidebar-toggle${sidebarOpen ? ' is-active' : ''}`}
            aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'}
            aria-pressed={sidebarOpen}
            title="收起 / 展开侧栏 (⌘\\)"
            onClick={toggleSidebar}
          >
            <Icon name="sidebar" />
          </button>
        )}
        {view !== 'graph' && (
          <button
            type="button"
            className={`icon-btn${inspectorOpen[view] ? ' is-active' : ''}`}
            aria-label={inspectorOpen[view] ? '收起面板' : '展开面板'}
            aria-pressed={inspectorOpen[view]}
            title="收起 / 展开面板 (⌘⇧\\)"
            onClick={() => toggleInspector()}
          >
            <Icon name="panel" />
          </button>
        )}
        <div className="menu-anchor">
          <button
            type="button"
            className="icon-btn"
            aria-label="更多操作"
            aria-expanded={menuOpen}
            onClick={(event) => {
              menuAnchor.current = event.currentTarget
              setMenuOpen((value) => !value)
            }}
          >
            <Icon name="more" />
          </button>
          {menuOpen && (
            <Menu
              label="更多操作"
              onClose={() => setMenuOpen(false)}
              anchorRef={menuAnchor}
              header={
                <ImportButton
                  className="menu-item"
                  icon={<Icon name="upload" />}
                  label="导入 .json / .zip / .md…"
                  onDone={() => setMenuOpen(false)}
                />
              }
              items={items}
              extra={
                <div className="pref-panel">
                  <div className="pref-row">
                    <span className="pref-label">强调色</span>
                    <div className="accent-swatches" role="group" aria-label="强调色">
                      {ACCENT_PRESETS.map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          className={`accent-swatch${accent === preset.key ? ' is-active' : ''}`}
                          data-accent-key={preset.key}
                          aria-label={preset.label}
                          aria-pressed={accent === preset.key}
                          title={preset.label}
                          onClick={() => setAccent(preset.key)}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="pref-row">
                    <span className="pref-label">密度</span>
                    <div className="segmented" role="group" aria-label="界面密度">
                      {DENSITY_OPTIONS.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          className={density === item.key ? 'is-active' : ''}
                          aria-pressed={density === item.key}
                          onClick={() => setDensity(item.key)}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              }
            />
          )}
        </div>
      </div>
    </header>
  )
}
