import { describe, expect, it } from 'vitest'
import { canvasToMarkdown } from './canvasMarkdown'
import type { CanvasDoc } from '../types'

const canvas: CanvasDoc = {
  id: 'canvas-1',
  title: '测试画布',
  createdAt: 1,
  updatedAt: 2,
  nodes: [
    {
      id: 'n1',
      shape: 'sticky',
      x: 100,
      y: 120,
      width: 200,
      height: 160,
      text: '想法 | 灵感\n第二行',
      color: 'yellow',
      noteId: 'note-1',
    },
    {
      id: 'n2',
      shape: 'ellipse',
      x: 420,
      y: 160,
      width: 180,
      height: 100,
      text: '结论',
      color: 'blue',
      noteId: null,
    },
  ],
  edges: [
    {
      id: 'e1',
      from: { nodeId: 'n1', anchor: 'right' },
      to: { nodeId: 'n2', anchor: 'left' },
      label: '推导',
    },
  ],
}

describe('canvasToMarkdown', () => {
  it('导出标题、节点清单、详情与连线', () => {
    const markdown = canvasToMarkdown(canvas, { 'note-1': '相关笔记' })
    expect(markdown).toContain('# 测试画布')
    expect(markdown).toContain('2 个节点 · 1 条连线')
    expect(markdown).toContain('便签')
    expect(markdown).toContain('(100, 120)')
    expect(markdown).toContain('[[相关笔记]]')
    expect(markdown).toContain('想法 \\| 灵感')
    expect(markdown).toContain('`想法 | 灵感`（右） → `结论`（左）（推导）')
  })

  it('空画布给出可读提示', () => {
    const empty: CanvasDoc = { ...canvas, nodes: [], edges: [] }
    const markdown = canvasToMarkdown(empty)
    expect(markdown).toContain('_画布为空。_')
    expect(markdown).toContain('_暂无连线。_')
  })
})
