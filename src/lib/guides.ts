import type { Bounds } from './geometry'

export interface GuideLine {
  axis: 'x' | 'y'
  /** 世界坐标中的对齐位置 */
  position: number
  /** 参考线在世界坐标中的可视范围 */
  start: number
  end: number
}

export interface SnapResult {
  dx: number
  dy: number
  guides: GuideLine[]
}

const DEFAULT_THRESHOLD = 8

function edges(bounds: Bounds, axis: 'x' | 'y'): number[] {
  if (axis === 'x') {
    return [bounds.minX, (bounds.minX + bounds.maxX) / 2, bounds.maxX]
  }
  return [bounds.minY, (bounds.minY + bounds.maxY) / 2, bounds.maxY]
}

function crossRange(bounds: Bounds, axis: 'x' | 'y'): { start: number; end: number } {
  if (axis === 'x') return { start: bounds.minY, end: bounds.maxY }
  return { start: bounds.minX, end: bounds.maxX }
}

interface AxisSnap {
  delta: number
  guide: GuideLine | null
}

function snapAxis(
  moving: Bounds,
  targets: Bounds[],
  axis: 'x' | 'y',
  threshold: number,
): AxisSnap {
  const movingEdges = edges(moving, axis)
  let best: AxisSnap = { delta: 0, guide: null }
  let bestDistance = threshold

  for (const target of targets) {
    const targetEdges = edges(target, axis)
    for (let index = 0; index < movingEdges.length; index += 1) {
      const targetEdge = targetEdges[index]
      const delta = targetEdge - movingEdges[index]
      const distance = Math.abs(delta)
      // 同距离时保留最先命中的左/上边缘，视觉上更符合「对齐到边」的直觉。
      if (distance >= bestDistance) continue
      bestDistance = distance
      const movingRange = crossRange(moving, axis)
      const targetRange = crossRange(target, axis)
      best = {
        delta,
        guide: {
          axis,
          position: targetEdge,
          start: Math.min(movingRange.start, targetRange.start),
          end: Math.max(movingRange.end, targetRange.end),
        },
      }
    }
  }

  return best
}

/**
 * 计算拖动时的对齐吸附：把移动区域的边/中线吸附到其他节点的边/中线。
 * 纯函数，阈值内的最小偏移胜出；返回需要施加的位移与参考线。
 */
export function snapBounds(
  moving: Bounds,
  targets: Bounds[],
  threshold = DEFAULT_THRESHOLD,
): SnapResult {
  if (targets.length === 0) return { dx: 0, dy: 0, guides: [] }
  const x = snapAxis(moving, targets, 'x', threshold)
  const y = snapAxis(moving, targets, 'y', threshold)
  const guides: GuideLine[] = []
  if (x.guide) guides.push(x.guide)
  if (y.guide) guides.push(y.guide)
  return { dx: x.delta, dy: y.delta, guides }
}

/** 合并多个节点的包围盒，用于多选拖动时的吸附。 */
export function unionBounds(rects: Bounds[]): Bounds | null {
  if (rects.length === 0) return null
  return rects.reduce<Bounds>(
    (acc, rect) => ({
      minX: Math.min(acc.minX, rect.minX),
      minY: Math.min(acc.minY, rect.minY),
      maxX: Math.max(acc.maxX, rect.maxX),
      maxY: Math.max(acc.maxY, rect.maxY),
    }),
    { ...rects[0] },
  )
}
