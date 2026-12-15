import type { Folder, Note } from '../types'
import { extractNoteTargets, resolveNote } from './markdown'
import { folderPath } from './paths'

export interface GraphNode {
  id: string
  title: string
  degree: number
  x: number
  y: number
}

export interface GraphLink {
  source: string
  target: string
}

export interface NoteGraph {
  nodes: GraphNode[]
  links: GraphLink[]
}

/** 从笔记的 [[双链]] 构建无向关系图（去掉自环与重复边）。 */
export function buildNoteGraph(notes: Note[]): NoteGraph {
  const degree = new Map<string, number>()
  const linkKeys = new Set<string>()
  const links: GraphLink[] = []

  for (const note of notes) {
    degree.set(note.id, 0)
  }

  for (const note of notes) {
    for (const target of extractNoteTargets(note.content)) {
      const targetNote = resolveNote(notes, target)
      if (!targetNote || targetNote.id === note.id) continue
      const key = [note.id, targetNote.id].sort().join('::')
      if (linkKeys.has(key)) continue
      linkKeys.add(key)
      links.push({ source: note.id, target: targetNote.id })
      degree.set(note.id, (degree.get(note.id) ?? 0) + 1)
      degree.set(targetNote.id, (degree.get(targetNote.id) ?? 0) + 1)
    }
  }

  const nodes: GraphNode[] = notes.map((note) => ({
    id: note.id,
    title: note.title,
    degree: degree.get(note.id) ?? 0,
    x: 0,
    y: 0,
  }))

  return { nodes, links }
}

export interface LayoutOptions {
  width?: number
  height?: number
  iterations?: number
}export type GraphScope = 'all' | 'orphans' | 'current'

export interface SubgraphOptions {
  scope?: GraphScope
  activeNoteId?: string | null
  /** 从当前笔记出发保留的跳数（scope 为 current 时生效）。 */
  hops?: 1 | 2
}

/** 按范围提取子图：全部 / 孤立 / 当前笔记 N 跳邻域。 */
export function extractSubgraph(graph: NoteGraph, options: SubgraphOptions = {}): NoteGraph {
  const scope = options.scope ?? 'all'
  if (scope === 'all') return graph

  if (scope === 'orphans') {
    const kept = new Set(graph.nodes.filter((node) => node.degree === 0).map((node) => node.id))
    return { nodes: graph.nodes.filter((node) => kept.has(node.id)), links: [] }
  }

  const activeId = options.activeNoteId
  if (!activeId || !graph.nodes.some((node) => node.id === activeId)) {
    return { nodes: [], links: [] }
  }
  const hops = options.hops ?? 1
  const neighbors = new Map<string, Set<string>>()
  for (const link of graph.links) {
    if (!neighbors.has(link.source)) neighbors.set(link.source, new Set())
    if (!neighbors.has(link.target)) neighbors.set(link.target, new Set())
    neighbors.get(link.source)!.add(link.target)
    neighbors.get(link.target)!.add(link.source)
  }

  const kept = new Set<string>([activeId])
  let frontier = [activeId]
  for (let depth = 0; depth < hops; depth += 1) {
    const next: string[] = []
    for (const id of frontier) {
      for (const neighbor of neighbors.get(id) ?? []) {
        if (kept.has(neighbor)) continue
        kept.add(neighbor)
        next.push(neighbor)
      }
    }
    frontier = next
    if (frontier.length === 0) break
  }

  return {
    nodes: graph.nodes.filter((node) => kept.has(node.id)),
    links: graph.links.filter((link) => kept.has(link.source) && kept.has(link.target)),
  }
}

/** 轻量力导向布局：斥力 + 弹簧 + 向心引力，确定性、无外部依赖。 */
export function layoutGraph(
  nodes: GraphNode[],
  links: GraphLink[],
  options: LayoutOptions = {},
): GraphNode[] {
  const width = options.width ?? 960
  const height = options.height ?? 620
  const iterations = options.iterations ?? 320
  const count = nodes.length
  if (count === 0) return []
  if (count === 1) return [{ ...nodes[0], x: width / 2, y: height / 2 }]

  const cx = width / 2
  const cy = height / 2
  const area = width * height
  const k = Math.sqrt(area / count) * 0.85
  const positions = nodes.map((node, index) => {
    const angle = (index / count) * Math.PI * 2
    const radius = Math.min(width, height) * 0.3
    return {
      ...node,
      x: cx + Math.cos(angle) * radius + (index % 3) * 6,
      y: cy + Math.sin(angle) * radius + (index % 2) * 6,
    }
  })
  const indexById = new Map(positions.map((node, index) => [node.id, index]))
  const pairs = links
    .map((link) => ({
      a: indexById.get(link.source),
      b: indexById.get(link.target),
    }))
    .filter((pair): pair is { a: number; b: number } => pair.a !== undefined && pair.b !== undefined)

  let temperature = Math.min(width, height) * 0.1
  for (let step = 0; step < iterations; step += 1) {
    const dispX = new Array<number>(count).fill(0)
    const dispY = new Array<number>(count).fill(0)

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = positions[i].x - positions[j].x
        const dy = positions[i].y - positions[j].y
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 0.01)
        const force = (k * k) / dist
        const fx = (dx / dist) * force
        const fy = (dy / dist) * force
        dispX[i] += fx
        dispY[i] += fy
        dispX[j] -= fx
        dispY[j] -= fy
      }
    }

    for (const pair of pairs) {
      const dx = positions[pair.a].x - positions[pair.b].x
      const dy = positions[pair.a].y - positions[pair.b].y
      const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 0.01)
      const force = (dist * dist) / k
      const fx = (dx / dist) * force
      const fy = (dy / dist) * force
      dispX[pair.a] -= fx
      dispY[pair.a] -= fy
      dispX[pair.b] += fx
      dispY[pair.b] += fy
    }

    for (let i = 0; i < count; i += 1) {
      dispX[i] += (cx - positions[i].x) * 0.035
      dispY[i] += (cy - positions[i].y) * 0.035
      const length = Math.max(Math.hypot(dispX[i], dispY[i]), 0.01)
      const move = Math.min(length, temperature)
      positions[i].x += (dispX[i] / length) * move
      positions[i].y += (dispY[i] / length) * move
      positions[i].x = Math.max(50, Math.min(width - 50, positions[i].x))
      positions[i].y = Math.max(40, Math.min(height - 40, positions[i].y))
    }
    temperature *= 0.985
  }

  return positions
}

/** 图谱文件夹分组：0 表示未分类，1–5 为可区分的色板索引。 */
export interface FolderGroup {
  id: string | null
  name: string
  colorIndex: number
  noteIds: string[]
}

export const GRAPH_GROUP_COUNT = 5

export function folderColorIndex(folderId: string | null): number {
  if (!folderId) return 0
  let hash = 0
  for (let index = 0; index < folderId.length; index += 1) {
    hash = (hash * 31 + folderId.charCodeAt(index)) | 0
  }
  return (Math.abs(hash) % GRAPH_GROUP_COUNT) + 1
}

/** 按文件夹把笔记分组，用于图谱着色与图例；按笔记数降序，未分类排最后。 */
export function buildFolderGroups(notes: Note[], folders: Folder[]): FolderGroup[] {
  const groups = new Map<string | null, FolderGroup>()
  for (const note of notes) {
    const key = note.folderId
    let group = groups.get(key)
    if (!group) {
      group = {
        id: key,
        name: key ? folderPath(folders, key).join(' / ') || '未命名文件夹' : '未分类',
        colorIndex: folderColorIndex(key),
        noteIds: [],
      }
      groups.set(key, group)
    }
    group.noteIds.push(note.id)
  }
  return [...groups.values()].sort((a, b) => {
    if (a.id === null) return 1
    if (b.id === null) return -1
    return b.noteIds.length - a.noteIds.length
  })
}
