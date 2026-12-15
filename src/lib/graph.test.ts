import { describe, expect, it } from 'vitest'
import { buildNoteGraph, extractSubgraph, layoutGraph } from './graph'
import type { Note } from '../types'

const notes: Note[] = [
  { id: 'a', title: 'A', content: '[[B]] [[C]]', folderId: null, createdAt: 1, updatedAt: 1 },
  { id: 'b', title: 'B', content: '[[A]]', folderId: null, createdAt: 1, updatedAt: 1 },
  { id: 'c', title: 'C', content: '[[B]] [[C]]', folderId: null, createdAt: 1, updatedAt: 1 },
  { id: 'd', title: 'D', content: '孤立', folderId: null, createdAt: 1, updatedAt: 1 },
]

describe('笔记关系图谱', () => {
  it('解析双链、去重并忽略自环', () => {
    const graph = buildNoteGraph(notes)
    expect(graph.nodes).toHaveLength(4)
    expect(graph.links).toHaveLength(3)
    const degrees = Object.fromEntries(graph.nodes.map((node) => [node.id, node.degree]))
    expect(degrees).toEqual({ a: 2, b: 2, c: 2, d: 0 })
  })

  it('力导向布局输出有限坐标且位于画布范围内', () => {
    const graph = buildNoteGraph(notes)
    const laidOut = layoutGraph(graph.nodes, graph.links, {
      width: 600,
      height: 400,
      iterations: 120,
    })
    expect(laidOut).toHaveLength(4)
    for (const node of laidOut) {
      expect(Number.isFinite(node.x)).toBe(true)
      expect(Number.isFinite(node.y)).toBe(true)
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.x).toBeLessThanOrEqual(600)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeLessThanOrEqual(400)
    }
  })
})

describe('图谱子图提取', () => {
  const graph = buildNoteGraph(notes)

  it('全部范围保持原图', () => {
    const sub = extractSubgraph(graph, { scope: 'all' })
    expect(sub.nodes).toHaveLength(4)
    expect(sub.links).toHaveLength(3)
  })

  it('只保留孤立笔记', () => {
    const sub = extractSubgraph(graph, { scope: 'orphans' })
    expect(sub.nodes.map((node) => node.id)).toEqual(['d'])
    expect(sub.links).toHaveLength(0)
  })

  it('当前笔记 1 跳邻居', () => {
    const sub = extractSubgraph(graph, { scope: 'current', activeNoteId: 'a', hops: 1 })
    expect(sub.nodes.map((node) => node.id).sort()).toEqual(['a', 'b', 'c'])
    expect(sub.links.every((link) => link.source !== 'd' && link.target !== 'd')).toBe(true)
  })

  it('2 跳包含间接邻居，孤立节点不出现', () => {
    const sub = extractSubgraph(graph, { scope: 'current', activeNoteId: 'a', hops: 2 })
    expect(sub.nodes.map((node) => node.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('当前笔记不存在时返回空图', () => {
    const sub = extractSubgraph(graph, { scope: 'current', activeNoteId: 'missing', hops: 1 })
    expect(sub.nodes).toHaveLength(0)
    expect(sub.links).toHaveLength(0)
  })
})
