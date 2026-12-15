import type { MindMapDoc, MindMapNode } from '../types'
import { uid } from './id'

const ROOT_WIDTH = 190
const ROOT_HEIGHT = 60
const DEPTH_WIDTHS = [190, 160, 146, 136]
const DEPTH_HEIGHTS = [60, 44, 40, 38]
const H_GAP = 42
const ROW_SLOT = 78
const TEXT_LINE_HEIGHT = 19
const TEXT_V_PADDING = 16

export type MindMapDirection = 'both' | 'right' | 'left'

export interface MindMapLayoutOptions {
  /** 布局方向：左右分叉（默认）、仅右侧、仅左侧。 */
  direction?: MindMapDirection
}

function widthAt(depth: number): number {
  return DEPTH_WIDTHS[Math.min(depth, DEPTH_WIDTHS.length - 1)]
}

function heightAt(depth: number): number {
  return DEPTH_HEIGHTS[Math.min(depth, DEPTH_HEIGHTS.length - 1)]
}

/** 粗略估算文本行数（1–3 行），用于让节点高度随内容增长。 */
function textLineCount(text: string, width: number, fontSize: number): number {
  const usable = Math.max(width - 24, 40)
  let units = 0
  for (const char of text) {
    units += /[\u3000-\u9fff\uff00-\uffef]/.test(char) ? fontSize : fontSize * 0.56
  }
  if (units === 0) return 1
  return Math.min(3, Math.max(1, Math.ceil(units / usable)))
}

function nodeHeightAt(depth: number, text: string): number {
  const base = heightAt(depth)
  const fontSize = depth === 0 ? 17 : depth === 1 ? 13 : 12
  const lines = textLineCount(text || '未命名主题', widthAt(depth), fontSize)
  return Math.max(base, lines * TEXT_LINE_HEIGHT + TEXT_V_PADDING)
}

export interface MindMapLayoutNode {
  id: string
  parentId: string | null
  text: string
  collapsed: boolean
  depth: number
  side: 'root' | 'left' | 'right'
  branchIndex: number
  x: number
  y: number
  width: number
  height: number
  hasChildren: boolean
  childCount: number
}

export interface MindMapLayoutEdge {
  parentId: string
  childId: string
  branchIndex: number
  path: string
}

export interface MindMapBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface MindMapLayout {
  nodes: MindMapLayoutNode[]
  edges: MindMapLayoutEdge[]
  bounds: MindMapBounds
  hiddenCount: number
}

function edgePath(
  parent: MindMapLayoutNode,
  child: MindMapLayoutNode,
  side: 'left' | 'right',
): string {
  const py = parent.y + parent.height / 2
  const cy = child.y + child.height / 2
  if (side === 'right') {
    const sx = parent.x + parent.width
    const ex = child.x
    const dx = Math.max(28, (ex - sx) * 0.5)
    return `M ${sx} ${py} C ${sx + dx} ${py}, ${ex - dx} ${cy}, ${ex} ${cy}`
  }
  const sx = parent.x
  const ex = child.x + child.width
  const dx = Math.max(28, (sx - ex) * 0.5)
  return `M ${sx} ${py} C ${sx - dx} ${py}, ${ex + dx} ${cy}, ${ex} ${cy}`
}

/**
 * 思维导图自动布局：根节点居中，一级分支左右分开，子树按叶子槽位纵向排布。
 * 节点位置完全由层级推导，不支持自由拖拽。
 */
export function layoutMindMap(doc: MindMapDoc, options: MindMapLayoutOptions = {}): MindMapLayout {
  const direction = options.direction ?? 'both'
  const byId = new Map(doc.nodes.map((node) => [node.id, node]))
  const root = byId.get(doc.rootId)
  if (!root) {
    return {
      nodes: [],
      edges: [],
      bounds: { minX: -ROOT_WIDTH / 2, minY: -ROOT_HEIGHT / 2, maxX: ROOT_WIDTH / 2, maxY: ROOT_HEIGHT / 2 },
      hiddenCount: doc.nodes.length,
    }
  }

  const childrenOf = new Map<string, MindMapNode[]>()
  for (const node of doc.nodes) {
    if (!node.parentId || !byId.has(node.parentId)) continue
    const list = childrenOf.get(node.parentId) ?? []
    list.push(node)
    childrenOf.set(node.parentId, list)
  }

  const allRootChildren = childrenOf.get(root.id) ?? []
  const rootChildren = root.collapsed ? [] : allRootChildren
  const splitIndex = Math.max(1, Math.ceil(rootChildren.length / 2))
  const rightBranches =
    direction === 'left' ? [] : direction === 'right' ? rootChildren : rootChildren.slice(0, splitIndex)
  const leftBranches =
    direction === 'both'
      ? rootChildren.slice(splitIndex)
      : direction === 'left'
        ? rootChildren
        : []

  const maxDepth = Math.max(...doc.nodes.map((node) => {
    let depth = 0
    let cursor: MindMapNode | undefined = node
    const seen = new Set<string>()
    while (cursor?.parentId && byId.has(cursor.parentId) && !seen.has(cursor.id)) {
      seen.add(cursor.id)
      depth += 1
      cursor = byId.get(cursor.parentId)
    }
    return depth
  }), 2)

  const rightX: number[] = []
  let cursorX = ROOT_WIDTH / 2 + H_GAP
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    rightX[depth] = cursorX
    cursorX += widthAt(depth) + H_GAP
  }
  const leftRightEdge: number[] = []
  cursorX = -ROOT_WIDTH / 2 - H_GAP
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    leftRightEdge[depth] = cursorX
    cursorX -= widthAt(depth) + H_GAP
  }

  const laidOut: MindMapLayoutNode[] = []

  const placeSide = (
    branches: MindMapNode[],
    side: 'left' | 'right',
    branchOffset: number,
  ) => {
    if (branches.length === 0) return
    let cursorY = 0
    const placed: MindMapLayoutNode[] = []
    const visiting = new Set<string>()

    const place = (node: MindMapNode, depth: number, branchIndex: number): number => {
      if (visiting.has(node.id)) return cursorY
      visiting.add(node.id)
      const width = widthAt(depth)
      const height = nodeHeightAt(depth, node.text)
      const allChildren = childrenOf.get(node.id) ?? []
      const children = node.collapsed ? [] : allChildren
      let centerY: number
      if (children.length === 0) {
        centerY = cursorY
        cursorY += ROW_SLOT
      } else {
        const centers = children.map((child) => place(child, depth + 1, branchIndex))
        centerY = (centers[0] + centers[centers.length - 1]) / 2
      }
      const x =
        side === 'right' ? rightX[depth] : leftRightEdge[depth] - width
      placed.push({
        id: node.id,
        parentId: node.parentId,
        text: node.text,
        collapsed: node.collapsed,
        depth,
        side,
        branchIndex,
        x,
        y: centerY - height / 2,
        width,
        height,
        hasChildren: allChildren.length > 0,
        childCount: allChildren.length,
      })
      visiting.delete(node.id)
      return centerY
    }

    branches.forEach((branch, index) => place(branch, 1, branchOffset + index))

    const centers = placed.map((node) => node.y + node.height / 2)
    const middle = (Math.min(...centers) + Math.max(...centers)) / 2
    for (const node of placed) node.y -= middle
    laidOut.push(...placed)
  }

  placeSide(rightBranches, 'right', 0)
  placeSide(leftBranches, 'left', rightBranches.length)

  laidOut.push({
    id: root.id,
    parentId: null,
    text: root.text,
    collapsed: root.collapsed,
    depth: 0,
    side: 'root',
    branchIndex: -1,
    x: -ROOT_WIDTH / 2,
    y: -ROOT_HEIGHT / 2,
    width: ROOT_WIDTH,
    height: nodeHeightAt(0, root.text),
    hasChildren: allRootChildren.length > 0,
    childCount: allRootChildren.length,
  })

  const laidById = new Map(laidOut.map((node) => [node.id, node]))
  const edges: MindMapLayoutEdge[] = []
  for (const node of laidOut) {
    const source = byId.get(node.id)
    if (!source?.parentId) continue
    const parentLayout = laidById.get(source.parentId)
    if (!parentLayout) continue
    edges.push({
      parentId: parentLayout.id,
      childId: node.id,
      branchIndex: node.branchIndex,
      path: edgePath(parentLayout, node, node.side === 'left' ? 'left' : 'right'),
    })
  }

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const node of laidOut) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }

  return {
    nodes: laidOut,
    edges,
    bounds: { minX, minY, maxX, maxY },
    hiddenCount: doc.nodes.length - laidOut.length,
  }
}

function nodeText(node: MindMapNode): string {
  return node.text.replace(/\r?\n/g, ' ').trim() || '未命名主题'
}

/** 导出为嵌套 Markdown 列表；折叠的分支也会完整导出。 */
export function mindMapToMarkdown(map: MindMapDoc): string {
  const byId = new Map(map.nodes.map((node) => [node.id, node]))
  const childrenOf = new Map<string, MindMapNode[]>()
  for (const node of map.nodes) {
    if (!node.parentId || !byId.has(node.parentId)) continue
    const list = childrenOf.get(node.parentId) ?? []
    list.push(node)
    childrenOf.set(node.parentId, list)
  }
  const root = byId.get(map.rootId)
  const lines: string[] = [
    `# ${map.title}`,
    '',
    `> Flatsical 思维导图导出 · ${map.nodes.length} 个主题`,
    '',
  ]

  const walk = (parentId: string, depth: number) => {
    const children = childrenOf.get(parentId) ?? []
    for (const child of children) {
      lines.push(`${'  '.repeat(depth)}- ${nodeText(child)}`)
      walk(child.id, depth + 1)
    }
  }

  if (root) {
    lines.push(`- ${nodeText(root)}`)
    walk(root.id, 1)
  }
  lines.push('')
  return lines.join('\n')
}

/** 通用初始模板：中心主题 + 4 个一级分支（含少量二级主题）。 */
export function createMindMapTemplate(now = Date.now(), title = '思维导图'): MindMapDoc {
  const rootId = uid('mmnode')
  const nodes: MindMapNode[] = [{ id: rootId, parentId: null, text: '中心主题', collapsed: false }]

  const add = (parentId: string, text: string): string => {
    const id = uid('mmnode')
    nodes.push({ id, parentId, text, collapsed: false })
    return id
  }

  add(rootId, '背景与目标')
  const ideas = add(rootId, '关键想法')
  add(ideas, '值得探索的方向')
  add(ideas, '可复用的经验')
  const actions = add(rootId, '行动计划')
  add(actions, '下一步')
  add(rootId, '风险与问题')

  return {
    id: uid('mindmap'),
    title,
    rootId,
    nodes,
    createdAt: now,
    updatedAt: now,
  }
}
