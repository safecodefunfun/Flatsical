import { useStore } from '../../store/useStore'
import { MindMapSidebar } from '../../components/MindMapSidebar'
import { MindMapStage } from './MindMapStage'
import { MindMapInspector } from './MindMapInspector'
import { mindMapToMarkdown } from '../../lib/mindmap'
import { sanitizeFileName } from '../../lib/vault'
import { downloadText } from '../../lib/download'

export function MindMapModule() {
  const mindmaps = useStore((state) => state.data.mindmaps)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const createMindMap = useStore((state) => state.createMindMap)
  const renameMindMap = useStore((state) => state.renameMindMap)
  const notify = useStore((state) => state.notify)

  const mindmap = mindmaps.find((item) => item.id === activeMindMapId) ?? mindmaps[0] ?? null

  if (!mindmap) {
    return (
      <div className="module-layout">
        <MindMapSidebar />
        <main className="main-pane">
          <div className="empty-state">
            <div className="empty-mark">◈</div>
            <h2>用模板开始一张思维导图</h2>
            <p>
              自动生成中心主题和 4 个可编辑分支，按层级自动布局。
              无需手动建节点，打开即可输入。
            </p>
            <button className="btn primary" onClick={() => createMindMap()}>
              使用思维导图模板
            </button>
          </div>
        </main>
      </div>
    )
  }

  const exportMarkdown = () => {
    downloadText(
      mindMapToMarkdown(mindmap),
      `${sanitizeFileName(mindmap.title, '思维导图')}.md`,
    )
    notify('思维导图已导出为嵌套 Markdown 列表')
  }

  return (
    <div className="module-layout mindmap-layout">
      <MindMapSidebar />
      <main className="main-pane mindmap-main">
        <header className="canvas-head">
          <div className="canvas-title-block">
            <input
              className="canvas-title-input"
              value={mindmap.title}
              onChange={(event) => renameMindMap(mindmap.id, event.target.value)}
              aria-label="思维导图标题"
            />
            <span className="canvas-subtitle">
              {mindmap.nodes.length} 个主题 · 自动层级布局 · 本地自动保存
            </span>
          </div>
          <div className="canvas-head-actions">
            <span className="mindmap-mode-pill">思维导图模式</span>
            <button className="btn small" onClick={exportMarkdown}>
              导出 Markdown
            </button>
          </div>
        </header>
        <MindMapStage mindmap={mindmap} />
      </main>
      <MindMapInspector mindmap={mindmap} />
    </div>
  )
}
