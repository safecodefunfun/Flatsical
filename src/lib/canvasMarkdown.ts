import type { AnchorSide, CanvasDoc, CanvasNode, NodeShape } from '../types'

const SHAPE_LABELS: Record<NodeShape, string> = {
  rect: '矩形',
  rounded: '圆角矩形',
  ellipse: '椭圆',
  sticky: '便签',
  text: '文本',
}

const ANCHOR_LABELS: Record<AnchorSide, string> = {
  top: '上',
  right: '右',
  bottom: '下',
  left: '左',
}

function escapeCell(text: string): string {
  return text.replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|')
}

function nodeName(node: CanvasNode): string {
  const firstLine = node.text.split('\n').find((line) => line.trim()) ?? ''
  const name = firstLine.trim() || '未命名节点'
  return name.length > 24 ? `${name.slice(0, 24)}…` : name
}

function nodeNote(node: CanvasNode, noteTitles: Record<string, string>): string {
  if (!node.noteId) return '—'
  const title = noteTitles[node.noteId]
  return title ? `[[${title}]]` : `（已删除笔记 ${node.noteId}）`
}

/**
 * 把画布导出成可读的 Markdown：节点清单 + 节点详情 + 连线关系。
 * 节点关联的笔记使用 [[双链]] 表示，便于在知识库中回链。
 */
export function canvasToMarkdown(canvas: CanvasDoc, noteTitles: Record<string, string> = {}): string {
  const lines: string[] = []
  lines.push(`# ${canvas.title}`)
  lines.push('')
  lines.push(
    `> Flatsical 画布导出 · ${canvas.nodes.length} 个节点 · ${canvas.edges.length} 条连线`,
  )
  lines.push('')
  lines.push('## 节点清单')
  lines.push('')
  lines.push('| # | 类型 | 内容 | 位置 | 尺寸 | 关联笔记 |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  canvas.nodes.forEach((node, index) => {
    lines.push(
      `| ${index + 1} | ${SHAPE_LABELS[node.shape]} | ${escapeCell(nodeName(node))} | (${Math.round(
        node.x,
      )}, ${Math.round(node.y)}) | ${Math.round(node.width)} × ${Math.round(
        node.height,
      )} | ${nodeNote(node, noteTitles)} |`,
    )
  })
  lines.push('')
  lines.push('## 节点详情')
  lines.push('')
  if (canvas.nodes.length === 0) {
    lines.push('_画布为空。_')
    lines.push('')
  }
  canvas.nodes.forEach((node, index) => {
    lines.push(`### ${index + 1}. ${nodeName(node)}`)
    lines.push('')
    lines.push(`- ID：\`${node.id}\``)
    lines.push(`- 类型：${SHAPE_LABELS[node.shape]}`)
    lines.push(`- 位置：x=${Math.round(node.x)}, y=${Math.round(node.y)}`)
    lines.push(`- 尺寸：${Math.round(node.width)} × ${Math.round(node.height)}`)
    lines.push(`- 关联笔记：${nodeNote(node, noteTitles)}`)
    if (node.text.trim()) {
      lines.push('- 文本：')
      for (const line of node.text.split('\n')) {
        lines.push(`  > ${line}`)
      }
    }
    lines.push('')
  })
  lines.push('## 连线')
  lines.push('')
  if (canvas.edges.length === 0) {
    lines.push('_暂无连线。_')
  } else {
    const byId = new Map(canvas.nodes.map((node) => [node.id, node]))
    canvas.edges.forEach((edge, index) => {
      const from = byId.get(edge.from.nodeId)
      const to = byId.get(edge.to.nodeId)
      const fromLabel = from ? nodeName(from) : edge.from.nodeId
      const toLabel = to ? nodeName(to) : edge.to.nodeId
      const label = edge.label.trim() ? `（${edge.label.trim()}）` : ''
      lines.push(
        `${index + 1}. \`${fromLabel}\`（${ANCHOR_LABELS[edge.from.anchor]}） → \`${toLabel}\`（${
          ANCHOR_LABELS[edge.to.anchor]
        }）${label}`,
      )
    })
  }
  lines.push('')
  lines.push('---')
  lines.push('')
  lines.push(`由 Flatsical 于 ${new Date().toISOString()} 导出。`)
  lines.push('')
  return lines.join('\n')
}
