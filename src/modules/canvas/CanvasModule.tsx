import { useStore } from '../../store/useStore'
import { CanvasStage } from './CanvasStage'
import { CanvasInspector } from './CanvasInspector'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/Icon'
import { CANVAS_TEMPLATES, buildCanvasTemplate, type CanvasTemplateKind } from '../../lib/templates'
import type { CanvasDoc } from '../../types'

function CanvasTemplates({ canvas }: { canvas: CanvasDoc }) {
  const notes = useStore((state) => state.data.notes)
  const notify = useStore((state) => state.notify)

  const apply = (kind: CanvasTemplateKind) => {
    const { nodes, edges } = buildCanvasTemplate(kind, notes)
    if (nodes.length === 0) {
      notify('知识库还没有笔记，先写一篇再使用这个模板', { tone: 'danger' })
      return
    }
    useStore.getState().updateCanvas(
      canvas.id,
      (current) => ({ ...current, nodes: [...current.nodes, ...nodes], edges: [...current.edges, ...edges] }),
      true,
    )
    notify(`已插入模板：${CANVAS_TEMPLATES.find((item) => item.kind === kind)?.title ?? ''}`, {
      tone: 'success',
    })
  }

  return (
    <div className="canvas-templates">
      <div className="canvas-templates-inner">
        <div className="empty-icon" aria-hidden="true">
          <Icon name="canvas" size={22} />
        </div>
        <h2>空画布，从模板开始</h2>
        <p>也可以双击画布任意位置直接写一张便签。</p>
        <div className="template-grid">
          {CANVAS_TEMPLATES.map((template) => {
            const disabled = template.kind === 'notes' && notes.length === 0
            return (
              <button
                key={template.kind}
                type="button"
                className="template-card"
                disabled={disabled}
                title={disabled ? '先写一篇笔记，才能把笔记放到画布上' : undefined}
                onClick={() => apply(template.kind)}
              >
                <Icon name={template.icon} size={18} />
                <strong>{template.title}</strong>
                <span>{template.description}</span>
              </button>
            )
          })}
        </div>
        <span className="empty-hintline">
          滚轮平移 · <span className="kbd">⌘</span> + 滚轮缩放 · 拖锚点连线
        </span>
      </div>
    </div>
  )
}

export function CanvasModule() {
  const canvases = useStore((state) => state.data.canvases)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const inspectorOpen = useStore((state) => state.inspectorOpen.canvas)
  const createCanvas = useStore((state) => state.createCanvas)

  const canvas = canvases.find((item) => item.id === activeCanvasId) ?? canvases[0] ?? null

  if (!canvas) {
    return (
      <main className="canvas-main">
        <EmptyState
          icon="canvas"
          title="创建第一张画布"
          description="画布节点可以关联知识库笔记，随时在空间与文字之间切换。"
          primary={
            <button className="btn btn-primary" onClick={() => createCanvas()}>
              <Icon name="plus" size={14} />
              新建画布
            </button>
          }
        />
      </main>
    )
  }

  return (
    <>
      <main className="canvas-main">
        <CanvasStage canvas={canvas} />
        {canvas.nodes.length === 0 && <CanvasTemplates canvas={canvas} />}
      </main>
      {inspectorOpen && <CanvasInspector canvas={canvas} />}
    </>
  )
}
