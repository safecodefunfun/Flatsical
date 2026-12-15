import { useStore } from '../../store/useStore'
import { CanvasStage } from './CanvasStage'
import { CanvasInspector } from './CanvasInspector'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/Icon'
import { uid } from '../../lib/id'
import type { CanvasDoc, CanvasEdge, CanvasNode, Note } from '../../types'

type TemplateKind = 'wall' | 'flow' | 'notes'

const TEMPLATES: { kind: TemplateKind; title: string; description: string; icon: 'sticky' | 'rounded' | 'canvas' }[] = [
  { kind: 'wall', title: '便签墙', description: '6 张彩色便签，适合头脑风暴', icon: 'sticky' },
  { kind: 'flow', title: '流程图', description: '4 步流程与连线，适合梳理顺序', icon: 'rounded' },
  { kind: 'notes', title: '画布 × 笔记', description: '把已有笔记放到画布上并互相连接', icon: 'canvas' },
]

function buildTemplate(
  kind: TemplateKind,
  notes: Note[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (kind === 'wall') {
    const colors: CanvasNode['color'][] = ['yellow', 'blue', 'green', 'purple', 'red', 'gray']
    const texts = ['想法 1', '想法 2', '想法 3', '想法 4', '想法 5', '想法 6']
    const nodes = texts.map((text, index) => ({
      id: uid('node'),
      shape: 'sticky' as const,
      x: 80 + (index % 3) * 240,
      y: 80 + Math.floor(index / 3) * 200,
      width: 200,
      height: 160,
      text,
      color: colors[index],
      noteId: null,
    }))
    return { nodes, edges: [] }
  }
  if (kind === 'flow') {
    const steps = ['开始', '处理', '确认', '结束']
    const nodes = steps.map((text, index) => ({
      id: uid('node'),
      shape: index === 0 || index === steps.length - 1 ? ('ellipse' as const) : ('rounded' as const),
      x: 80 + index * 260,
      y: 180,
      width: 200,
      height: 100,
      text,
      color: (index === 0 ? 'green' : index === steps.length - 1 ? 'blue' : 'default') as CanvasNode['color'],
      noteId: null,
    }))
    const edges = nodes.slice(0, -1).map((node, index) => ({
      id: uid('edge'),
      from: { nodeId: node.id, anchor: 'right' as const },
      to: { nodeId: nodes[index + 1].id, anchor: 'left' as const },
      label: '',
    }))
    return { nodes, edges }
  }
  const picked = notes.slice(0, 3)
  const nodes = picked.map((note, index) => ({
    id: uid('node'),
    shape: 'rounded' as const,
    x: 100 + index * 260,
    y: 160 + (index % 2) * 140,
    width: 220,
    height: 110,
    text: note.title,
    color: 'purple' as CanvasNode['color'],
    noteId: note.id,
  }))
  const edges = nodes.slice(0, -1).map((node, index) => ({
    id: uid('edge'),
    from: { nodeId: node.id, anchor: 'right' as const },
    to: { nodeId: nodes[index + 1].id, anchor: 'left' as const },
    label: '',
  }))
  return { nodes, edges }
}

function CanvasTemplates({ canvas }: { canvas: CanvasDoc }) {
  const notes = useStore((state) => state.data.notes)
  const notify = useStore((state) => state.notify)

  const apply = (kind: TemplateKind) => {
    const { nodes, edges } = buildTemplate(kind, notes)
    useStore.getState().updateCanvas(
      canvas.id,
      (current) => ({ ...current, nodes: [...current.nodes, ...nodes], edges: [...current.edges, ...edges] }),
      true,
    )
    notify(`已插入模板：${TEMPLATES.find((item) => item.kind === kind)?.title ?? ''}`, {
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
          {TEMPLATES.map((template) => (
            <button
              key={template.kind}
              type="button"
              className="template-card"
              onClick={() => apply(template.kind)}
            >
              <Icon name={template.icon} size={18} />
              <strong>{template.title}</strong>
              <span>{template.description}</span>
            </button>
          ))}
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
