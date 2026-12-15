import { useEffect, useRef, useState } from 'react'
import { nodesBounds, type Point } from '../../lib/geometry'
import type { CanvasNode } from '../../types'

const WIDTH = 172
const HEIGHT = 108
const PAD = 10

interface MiniMapProps {
  nodes: CanvasNode[]
  transform: { x: number; y: number; scale: number }
  /** 画布视口元素，用于换算当前可见区域。 */
  viewportRef: React.RefObject<HTMLDivElement>
  onJump: (world: Point) => void
}

/** 画布小地图：缩略显示全部节点与当前视口，点击/拖动即可跳转。 */
export function MiniMap({ nodes, transform, viewportRef, onJump }: MiniMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    setSize({ width: element.clientWidth, height: element.clientHeight })
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [viewportRef])

  const bounds = nodesBounds(nodes)
  if (!bounds || nodes.length === 0) return null

  const worldWidth = Math.max(bounds.maxX - bounds.minX, 1)
  const worldHeight = Math.max(bounds.maxY - bounds.minY, 1)
  const scale = Math.min((WIDTH - PAD * 2) / worldWidth, (HEIGHT - PAD * 2) / worldHeight)
  const offsetX = (WIDTH - worldWidth * scale) / 2
  const offsetY = (HEIGHT - worldHeight * scale) / 2
  const project = (x: number, y: number) => ({
    x: offsetX + (x - bounds.minX) * scale,
    y: offsetY + (y - bounds.minY) * scale,
  })

  const toWorld = (clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const localX = ((clientX - rect.left) / rect.width) * WIDTH
    const localY = ((clientY - rect.top) / rect.height) * HEIGHT
    return {
      x: bounds.minX + (localX - offsetX) / scale,
      y: bounds.minY + (localY - offsetY) / scale,
    }
  }

  const origin = project(-transform.x / transform.scale, -transform.y / transform.scale)
  const viewWidth = size.width / transform.scale
  const viewHeight = size.height / transform.scale

  return (
    <div className="mini-map">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mini-map-svg"
        role="group"
        aria-label="画布小地图，点击或拖动跳转到对应位置"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          onJump(toWorld(event.clientX, event.clientY))
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          onJump(toWorld(event.clientX, event.clientY))
        }}
        onPointerUp={(event) => {
          try {
            event.currentTarget.releasePointerCapture(event.pointerId)
          } catch {
            // 指针可能已被浏览器释放。
          }
        }}
      >
        <rect width={WIDTH} height={HEIGHT} className="mini-map-bg" rx={6} />
        {nodes.map((node) => {
          const point = project(node.x, node.y)
          return (
            <rect
              key={node.id}
              x={point.x}
              y={point.y}
              width={Math.max(node.width * scale, 2)}
              height={Math.max(node.height * scale, 2)}
              rx={1}
              className={`mini-map-node color-${node.color}`}
            />
          )
        })}
        <rect
          x={origin.x}
          y={origin.y}
          width={Math.max(viewWidth * scale, 4)}
          height={Math.max(viewHeight * scale, 4)}
          className="mini-map-viewport"
        />
      </svg>
      <span className="mini-map-label" aria-hidden="true">
        小地图
      </span>
    </div>
  )
}
