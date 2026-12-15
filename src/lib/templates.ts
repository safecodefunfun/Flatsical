import { uid } from './id'
import type { CanvasEdge, CanvasNode, Note, NodeColor } from '../types'

export type CanvasTemplateKind = 'wall' | 'flow' | 'notes'

export interface CanvasTemplateSpec {
  kind: CanvasTemplateKind
  title: string
  description: string
  icon: 'sticky' | 'rounded' | 'canvas'
}

export const CANVAS_TEMPLATES: CanvasTemplateSpec[] = [
  { kind: 'wall', title: '便签墙', description: '6 张彩色便签，适合头脑风暴', icon: 'sticky' },
  { kind: 'flow', title: '流程图', description: '4 步流程与连线，适合梳理顺序', icon: 'rounded' },
  {
    kind: 'notes',
    title: '画布 × 笔记',
    description: '把已有笔记放到画布上并互相连接',
    icon: 'canvas',
  },
]

const WALL_COLORS: NodeColor[] = ['yellow', 'blue', 'green', 'purple', 'red', 'gray']

function makeNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: NodeColor,
  shape: CanvasNode['shape'] = 'sticky',
  noteId: string | null = null,
): CanvasNode {
  return { id: uid('node'), shape, x, y, width, height, text, color, noteId }
}

function connect(nodes: CanvasNode[]): CanvasEdge[] {
  return nodes.slice(0, -1).map((node, index) => ({
    id: uid('edge'),
    from: { nodeId: node.id, anchor: 'right' as const },
    to: { nodeId: nodes[index + 1].id, anchor: 'left' as const },
    label: '',
  }))
}

/** 生成模板内容：纯函数，方便单测与后续扩展更多模板。 */
export function buildCanvasTemplate(
  kind: CanvasTemplateKind,
  notes: Note[],
): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  if (kind === 'wall') {
    const nodes = WALL_COLORS.map((color, index) =>
      makeNode(
        `想法 ${index + 1}`,
        80 + (index % 3) * 240,
        80 + Math.floor(index / 3) * 200,
        200,
        160,
        color,
      ),
    )
    return { nodes, edges: [] }
  }

  if (kind === 'flow') {
    const steps = ['开始', '处理', '确认', '结束']
    const nodes = steps.map((text, index) =>
      makeNode(
        text,
        80 + index * 260,
        180,
        200,
        100,
        index === 0 ? 'green' : index === steps.length - 1 ? 'blue' : 'default',
        index === 0 || index === steps.length - 1 ? 'ellipse' : 'rounded',
      ),
    )
    return { nodes, edges: connect(nodes) }
  }

  const picked = notes.slice(0, 3)
  const nodes = picked.map((note, index) =>
    makeNode(
      note.title,
      100 + index * 260,
      160 + (index % 2) * 140,
      220,
      110,
      'purple',
      'rounded',
      note.id,
    ),
  )
  return { nodes, edges: connect(nodes) }
}
