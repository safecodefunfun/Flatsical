import type { AnchorSide, CanvasNode } from '../types'

export interface Point {
  x: number
  y: number
}

export const ANCHOR_SIDES: AnchorSide[] = ['top', 'right', 'bottom', 'left']

export function anchorPoint(node: CanvasNode, anchor: AnchorSide): Point {
  const cx = node.x + node.width / 2
  const cy = node.y + node.height / 2
  switch (anchor) {
    case 'top':
      return { x: cx, y: node.y }
    case 'right':
      return { x: node.x + node.width, y: cy }
    case 'bottom':
      return { x: cx, y: node.y + node.height }
    case 'left':
      return { x: node.x, y: cy }
    default:
      return { x: cx, y: cy }
  }
}

export function nodeCenter(node: CanvasNode): Point {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 }
}

export function nearestAnchor(node: CanvasNode, point: Point): AnchorSide {
  let best: AnchorSide = 'top'
  let bestDistance = Number.POSITIVE_INFINITY
  for (const anchor of ANCHOR_SIDES) {
    const p = anchorPoint(node, anchor)
    const distance = (p.x - point.x) ** 2 + (p.y - point.y) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = anchor
    }
  }
  return best
}

/** 与锚点方向匹配的控制点，让连线从节点边缘自然伸出。 */
function controlOffset(anchor: AnchorSide, distance: number): Point {
  switch (anchor) {
    case 'top':
      return { x: 0, y: -distance }
    case 'bottom':
      return { x: 0, y: distance }
    case 'left':
      return { x: -distance, y: 0 }
    case 'right':
      return { x: distance, y: 0 }
    default:
      return { x: 0, y: 0 }
  }
}

export function edgePath(from: Point, fromAnchor: AnchorSide, to: Point, toAnchor: AnchorSide): string {
  const distance = Math.max(40, Math.min(180, Math.hypot(to.x - from.x, to.y - from.y) * 0.45))
  const c1 = controlOffset(fromAnchor, distance)
  const c2 = controlOffset(toAnchor, distance)
  return `M ${from.x} ${from.y} C ${from.x + c1.x} ${from.y + c1.y}, ${to.x + c2.x} ${to.y + c2.y}, ${to.x} ${to.y}`
}

export function edgeMidpoint(from: Point, fromAnchor: AnchorSide, to: Point, toAnchor: AnchorSide): Point {
  const distance = Math.max(40, Math.min(180, Math.hypot(to.x - from.x, to.y - from.y) * 0.45))
  const c1 = { x: from.x + controlOffset(fromAnchor, distance).x, y: from.y + controlOffset(fromAnchor, distance).y }
  const c2 = { x: to.x + controlOffset(toAnchor, distance).x, y: to.y + controlOffset(toAnchor, distance).y }
  const t = 0.5
  const mt = 1 - t
  return {
    x: mt ** 3 * from.x + 3 * mt ** 2 * t * c1.x + 3 * mt * t ** 2 * c2.x + t ** 3 * to.x,
    y: mt ** 3 * from.y + 3 * mt ** 2 * t * c1.y + 3 * mt * t ** 2 * c2.y + t ** 3 * to.y,
  }
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function nodesBounds(nodes: CanvasNode[]): Bounds | null {
  if (nodes.length === 0) return null
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }
  return { minX, minY, maxX, maxY }
}
