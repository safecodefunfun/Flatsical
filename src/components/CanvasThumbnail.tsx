import type { CanvasDoc } from '../types'
import { nodesBounds, nodeCenter } from '../lib/geometry'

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
        return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="thumb-edge" />
      })}
      {canvas.nodes.map((node) => {
        const className = `thumb-node color-${node.color}`
        if (node.shape === 'ellipse') {
          return (
            <ellipse
              key={node.id}
              className={className}
              cx={node.x + node.width / 2}
              cy={node.y + node.height / 2}
              rx={node.width / 2}
              ry={node.height / 2}
            />
          )
        }
        return (
          <rect
            key={node.id}
            className={className}
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={node.shape === 'text' ? 4 : 12}
          />
        )
      })}
    </svg>
  )
}
