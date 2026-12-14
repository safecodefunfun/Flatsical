import type { CanvasDoc, NodeColor } from '../types'
import { nodesBounds, nodeCenter } from '../lib/geometry'

const FILLS: Record<NodeColor, string> = {
  default: '#2b3442',
  blue: '#1e3a5f',
  green: '#1d3f33',
  yellow: '#4a3c14',
  red: '#4a2329',
  purple: '#382b52',
  gray: '#2a2f38',
}

const STROKES: Record<NodeColor, string> = {
  default: '#59667a',
  blue: '#5b9bd5',
  green: '#5fbf8f',
  yellow: '#e0b64f',
  red: '#e07a85',
  purple: '#a48be0',
  gray: '#7a8699',
}

export function CanvasThumbnail({ canvas, height = 120 }: { canvas: CanvasDoc; height?: number }) {
  const bounds = nodesBounds(canvas.nodes)
  if (!bounds) {
    return <div className="canvas-thumbnail empty">空白画布</div>
  }
  const padding = 30
  const width = Math.max(bounds.maxX - bounds.minX + padding * 2, 200)
  const viewHeight = Math.max(bounds.maxY - bounds.minY + padding * 2, 120)
  const byId = new Map(canvas.nodes.map((node) => [node.id, node]))

  return (
    <svg
      className="canvas-thumbnail"
      viewBox={`${bounds.minX - padding} ${bounds.minY - padding} ${width} ${viewHeight}`}
      style={{ height }}
      role="img"
      aria-label={`${canvas.title} 缩略图`}
    >
      {canvas.edges.map((edge) => {
        const from = byId.get(edge.from.nodeId)
        const to = byId.get(edge.to.nodeId)
        if (!from || !to) return null
        const a = nodeCenter(from)
        const b = nodeCenter(to)
        return (
          <line
            key={edge.id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="#46536a"
            strokeWidth={3}
          />
        )
      })}
      {canvas.nodes.map((node) => {
        const common = {
          fill: FILLS[node.color],
          stroke: STROKES[node.color],
          strokeWidth: 3,
        }
        if (node.shape === 'ellipse') {
          return (
            <ellipse
              key={node.id}
              cx={node.x + node.width / 2}
              cy={node.y + node.height / 2}
              rx={node.width / 2}
              ry={node.height / 2}
              {...common}
            />
          )
        }
        return (
          <rect
            key={node.id}
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={node.shape === 'text' ? 4 : 12}
            {...common}
          />
        )
      })}
    </svg>
  )
}
