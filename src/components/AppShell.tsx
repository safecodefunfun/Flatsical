import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { savePersistedState } from '../store/storage'
import { applyTheme } from '../lib/prefs'
import { ViewRail } from './ViewRail'
import { AppHeader } from './TopBar'
import { CanvasSidebar, NotesSidebar } from './Sidebar'
import { MindMapSidebar } from './MindMapSidebar'
import { Toast } from './Toast'
import { ConfirmDialog } from './ConfirmDialog'
import { CommandPalette } from './CommandPalette'
import { Icon } from './Icon'
import { downloadText } from '../lib/download'
import { NotesModule } from '../modules/notes/NotesModule'
import { CanvasModule } from '../modules/canvas/CanvasModule'
import { MindMapModule } from '../modules/mindmap/MindMapModule'
import { GraphView } from '../modules/graph/GraphView'
import type { ViewMode } from '../types'

const VIEW_KEYS: Record<string, ViewMode> = { '1': 'notes', '2': 'canvas', '3': 'mindmap', '4': 'graph' }

export function AppShell() {
  const view = useStore((state) => state.view)
  const theme = useStore((state) => state.theme)
  const sidebarOpen = useStore((state) => state.sidebarOpen)
  const setView = useStore((state) => state.setView)
  const toggleSidebar = useStore((state) => state.toggleSidebar)
  const toggleInspector = useStore((state) => state.toggleInspector)
  const setSaveStatus = useStore((state) => state.setSaveStatus)
  const notify = useStore((state) => state.notify)
  const openPalette = useStore((state) => state.openPalette)
  const inspectorOpen = useStore((state) => state.inspectorOpen)
  const setSidebarOpen = useStore((state) => state.setSidebarOpen)
  const loadIssue = useStore((state) => state.loadIssue)
  const dismissLoadIssue = useStore((state) => state.dismissLoadIssue)

  const exportRawSnapshot = () => {
    if (!loadIssue) return
    downloadText(
      loadIssue.raw,
      `flatsical-raw-snapshot-${new Date().toISOString().slice(0, 10)}.txt`,
      'text/plain;charset=utf-8',
    )
    notify('已导出原始快照（内容未做修改）', { tone: 'success' })
  }

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // 窄屏（<1024）首次进入时把侧栏收进抽屉，避免遮罩盖住内容。
  useEffect(() => {
    const sync = () => {
      if (window.innerWidth < 1024) setSidebarOpen(false)
    }
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [setSidebarOpen])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openPalette()
        return
      }
      if (event.altKey && VIEW_KEYS[event.key]) {
        event.preventDefault()
        setView(VIEW_KEYS[event.key])
        return
      }
      if (mod && event.key === '\\') {
        event.preventDefault()
        if (event.shiftKey) toggleInspector()
        else toggleSidebar()
        return
      }
      if (event.key === 'Escape' && window.innerWidth < 1024) {
        if (useStore.getState().sidebarOpen) setSidebarOpen(false)
      }
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault()
        const ok = savePersistedState(useStore.getState())
        setSaveStatus(ok ? 'saved' : 'error')
        notify(ok ? '已保存到本地浏览器' : '保存失败：本地存储不可用', {
          tone: ok ? 'success' : 'danger',
        })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notify, openPalette, setSaveStatus, setSidebarOpen, setView, toggleInspector, toggleSidebar])

  return (
    <div className="app">
      <ViewRail />
      {view !== 'graph' && sidebarOpen && (
        <>
          <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />
          {view === 'notes' && <NotesSidebar />}
          {view === 'canvas' && <CanvasSidebar />}
          {view === 'mindmap' && <MindMapSidebar />}
        </>
      )}
      <div className="main-column">
        <AppHeader />
        {loadIssue && (
          <div className="data-alert" role="alert">
            <Icon name="alert" size={13} />
            <span>本地快照无法读取，已保留原始内容并载入示例数据。</span>
            <button type="button" className="data-alert-action" onClick={exportRawSnapshot}>
              导出原始快照
            </button>
            <button
              type="button"
              className="icon-btn is-sm"
              aria-label="关闭快照提示"
              onClick={dismissLoadIssue}
            >
              <Icon name="x" size={12} />
            </button>
          </div>
        )}
        <div className="work-area">
          {view === 'notes' && <NotesModule />}
          {view === 'canvas' && <CanvasModule />}
          {view === 'mindmap' && <MindMapModule />}
          {view === 'graph' && <GraphView />}
          {view !== 'graph' && inspectorOpen[view] && (
            <div className="inspector-scrim" onClick={() => toggleInspector(view)} />
          )}
        </div>
      </div>
      <CommandPalette />
      <Toast />
      <ConfirmDialog />
    </div>
  )
}
