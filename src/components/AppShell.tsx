import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from '../store/useStore'
import { savePersistedState } from '../store/storage'
import { applyTheme, INSPECTOR_WIDTH, savePrefs, SIDEBAR_WIDTH } from '../lib/prefs'
import { ViewRail } from './ViewRail'
import { AppHeader } from './TopBar'
import { CanvasSidebar, NotesSidebar } from './Sidebar'
import { MindMapSidebar } from './MindMapSidebar'
import { Toast } from './Toast'
import { ConfirmDialog } from './ConfirmDialog'
import { CommandPalette } from './CommandPalette'
import { ShortcutSheet } from './ShortcutSheet'
import { Icon } from './Icon'
import { downloadText } from '../lib/download'
import { NotesModule } from '../modules/notes/NotesModule'
import type { ViewMode } from '../types'

// 非默认视图按需加载：首屏只下载知识库，其余视图空闲时预取，切换时仍即时。
const loadCanvas = () => import('../modules/canvas/CanvasModule')
const loadMindMap = () => import('../modules/mindmap/MindMapModule')
const loadGraph = () => import('../modules/graph/GraphView')
const CanvasModule = lazy(() => loadCanvas().then((module) => ({ default: module.CanvasModule })))
const MindMapModule = lazy(() => loadMindMap().then((module) => ({ default: module.MindMapModule })))
const GraphView = lazy(() => loadGraph().then((module) => ({ default: module.GraphView })))

const VIEW_KEYS: Record<string, ViewMode> = { '1': 'notes', '2': 'canvas', '3': 'mindmap', '4': 'graph' }

function ViewLoading() {
  return (
    <div className="view-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      正在载入视图…
    </div>
  )
}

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
  const sidebarWidth = useStore((state) => state.sidebarWidth)
  const inspectorWidth = useStore((state) => state.inspectorWidth)
  const setPanelWidth = useStore((state) => state.setPanelWidth)
  const dataNotes = useStore((state) => state.data.notes)
  const dataCanvases = useStore((state) => state.data.canvases)
  const dataMindMaps = useStore((state) => state.data.mindmaps)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const [resizing, setResizing] = useState<'sidebar' | 'inspector' | null>(null)
  const resizingRef = useRef<'sidebar' | 'inspector' | null>(null)

  // 只有当前视图确实会渲染检查器时才显示遮罩/拖拽手柄，避免空数据时整屏被灰色遮罩盖住。
  const hasInspector =
    view !== 'graph' &&
    inspectorOpen[view] &&
    ((view === 'notes' && dataNotes.some((note) => note.id === activeNoteId)) ||
      (view === 'canvas' && dataCanvases.length > 0) ||
      (view === 'mindmap' && dataMindMaps.length > 0))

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

  // 非默认视图空闲预取，避免首次切换时出现空白等待。
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCanvas()
      void loadMindMap()
      void loadGraph()
    }, 900)
    return () => clearTimeout(timer)
  }, [])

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
      if (event.key === '?') {
        const target = event.target as HTMLElement | null
        const typing =
          target &&
          (target.closest('input, textarea, select') || target.isContentEditable)
        if (!typing) {
          event.preventDefault()
          useStore.getState().openShortcuts()
        }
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

  const persistPanelWidths = () => {
    const state = useStore.getState()
    savePrefs({ sidebarWidth: state.sidebarWidth, inspectorWidth: state.inspectorWidth })
  }

  const startResize = (side: 'sidebar' | 'inspector') => (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || window.innerWidth < 1024) return
    event.preventDefault()
    resizingRef.current = side
    setResizing(side)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onResizeMove = (side: 'sidebar' | 'inspector') => (event: React.PointerEvent<HTMLDivElement>) => {
    if (resizingRef.current !== side) return
    if (side === 'sidebar') {
      const railRight = document.querySelector('.rail')?.getBoundingClientRect().right ?? 52
      setPanelWidth('sidebar', event.clientX - railRight)
    } else {
      setPanelWidth('inspector', window.innerWidth - event.clientX)
    }
  }

  const endResize = (side: 'sidebar' | 'inspector') => (event: React.PointerEvent<HTMLDivElement>) => {
    if (resizingRef.current !== side) return
    resizingRef.current = null
    setResizing(null)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // 指针可能已被浏览器释放。
    }
    persistPanelWidths()
  }

  const onResizeKeyDown = (side: 'sidebar' | 'inspector') => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.key === 'ArrowRight' ? 16 : -16
    const state = useStore.getState()
    setPanelWidth(side, (side === 'sidebar' ? state.sidebarWidth : state.inspectorWidth) + (side === 'sidebar' ? step : -step))
    persistPanelWidths()
  }

  return (
    <div
      className={`app${resizing ? ' is-resizing' : ''}`}
      style={
        {
          '--sidebar-w': `${sidebarWidth}px`,
          '--inspector-w': `${inspectorWidth}px`,
        } as CSSProperties
      }
    >
      <ViewRail />
      {view !== 'graph' && sidebarOpen && (
        <>
          <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} />
          {view === 'notes' && <NotesSidebar />}
          {view === 'canvas' && <CanvasSidebar />}
          {view === 'mindmap' && <MindMapSidebar />}
          <div
            className="panel-resizer is-sidebar"
            role="separator"
            aria-orientation="vertical"
            aria-label="调整侧栏宽度"
            aria-valuemin={SIDEBAR_WIDTH.min}
            aria-valuemax={SIDEBAR_WIDTH.max}
            aria-valuenow={sidebarWidth}
            tabIndex={0}
            onPointerDown={startResize('sidebar')}
            onPointerMove={onResizeMove('sidebar')}
            onPointerUp={endResize('sidebar')}
            onPointerCancel={endResize('sidebar')}
            onKeyDown={onResizeKeyDown('sidebar')}
            onBlur={persistPanelWidths}
          />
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
          <Suspense fallback={<ViewLoading />}>
            {view === 'canvas' && <CanvasModule />}
            {view === 'mindmap' && <MindMapModule />}
            {view === 'graph' && <GraphView />}
          </Suspense>
          {hasInspector && (
            <div className="inspector-scrim" onClick={() => toggleInspector(view)} />
          )}
        </div>
      </div>
      {hasInspector && (
        <div
          className="panel-resizer is-inspector"
          role="separator"
          aria-orientation="vertical"
          aria-label="调整面板宽度"
          aria-valuemin={INSPECTOR_WIDTH.min}
          aria-valuemax={INSPECTOR_WIDTH.max}
          aria-valuenow={inspectorWidth}
          tabIndex={0}
          onPointerDown={startResize('inspector')}
          onPointerMove={onResizeMove('inspector')}
          onPointerUp={endResize('inspector')}
          onPointerCancel={endResize('inspector')}
          onKeyDown={onResizeKeyDown('inspector')}
          onBlur={persistPanelWidths}
        />
      )}
      <CommandPalette />
      <ShortcutSheet />
      <Toast />
      <ConfirmDialog />
    </div>
  )
}
