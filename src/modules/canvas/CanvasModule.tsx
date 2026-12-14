import { useStore } from '../../store/useStore'
import { CanvasSidebar } from '../../components/Sidebar'
import { CanvasStage } from './CanvasStage'
import { CanvasInspector } from './CanvasInspector'
import { canvasMarkdownFor } from '../../lib/vault'
import { sanitizeFileName } from '../../lib/vault'
import { downloadText } from '../../lib/download'

export function CanvasModule() {
  const canvases = useStore((state) => state.data.canvases)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const renameCanvas = useStore((state) => state.renameCanvas)
  const createCanvas = useStore((state) => state.createCanvas)
  const data = useStore((state) => state.data)
  const notify = useStore((state) => state.notify)

  const canvas = canvases.find((item) => item.id === activeCanvasId) ?? canvases[0] ?? null

  if (!canvas) {
    return (
      <div className="module-layout">
        <CanvasSidebar />
        <main className="main-pane">
          <div className="empty-state">
            <div className="empty-mark">▦</div>
            <h2>还没有画布</h2>
            <p>创建一个画布，开始用节点和连线整理想法。</p>
            <button className="btn primary" onClick={() => createCanvas()}>
              新建画布
            </button>
          </div>
        </main>
      </div>
    )
  }

  const exportMarkdown = () => {
    const markdown = canvasMarkdownFor(data, canvas)
    downloadText(markdown, `${sanitizeFileName(canvas.title, '画布')}.md`)
    notify('画布已导出为 Markdown')
  }

  return (
    <div className="module-layout canvas-layout">
      <CanvasSidebar />
      <main className="main-pane canvas-main">
        <header className="canvas-head">
          <div className="canvas-title-block">
            <input
              className="canvas-title-input"
              value={canvas.title}
              onChange={(event) => renameCanvas(canvas.id, event.target.value)}
              aria-label="画布标题"
            />
            <span className="canvas-subtitle">
              {canvas.nodes.length} 节点 · {canvas.edges.length} 连线 · 本地自动保存
            </span>
          </div>
          <div className="canvas-head-actions">
            <button className="btn small" onClick={exportMarkdown}>
              导出 Markdown
            </button>
          </div>
        </header>
        <CanvasStage canvas={canvas} />
      </main>
      <CanvasInspector canvas={canvas} />
    </div>
  )
}
