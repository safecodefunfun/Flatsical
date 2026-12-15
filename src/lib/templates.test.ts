import { describe, expect, it } from 'vitest'
import { CANVAS_TEMPLATES, buildCanvasTemplate } from './templates'
import type { Note } from '../types'

function makeNote(id: string, title: string): Note {
  return { id, title, content: '', folderId: null, createdAt: 0, updatedAt: 0 }
}

const notes = [makeNote('n1', '甲'), makeNote('n2', '乙'), makeNote('n3', '丙'), makeNote('n4', '丁')]

describe('画布模板', () => {
  it('提供三种模板', () => {
    expect(CANVAS_TEMPLATES.map((item) => item.kind)).toEqual(['wall', 'flow', 'notes'])
  })

  it('便签墙生成 6 张彩色便签且无连线', () => {
    const { nodes, edges } = buildCanvasTemplate('wall', notes)
    expect(nodes).toHaveLength(6)
    expect(edges).toHaveLength(0)
    expect(nodes.every((node) => node.shape === 'sticky')).toBe(true)
    expect(new Set(nodes.map((node) => node.color)).size).toBe(6)
  })

  it('流程图首尾为椭圆并串成 3 条连线', () => {
    const { nodes, edges } = buildCanvasTemplate('flow', notes)
    expect(nodes).toHaveLength(4)
    expect(nodes[0].shape).toBe('ellipse')
    expect(nodes[nodes.length - 1].shape).toBe('ellipse')
    expect(edges).toHaveLength(3)
    expect(edges[0].from.nodeId).toBe(nodes[0].id)
    expect(edges[0].to.nodeId).toBe(nodes[1].id)
  })

  it('画布 × 笔记模板把前 3 篇笔记放到画布上', () => {
    const { nodes, edges } = buildCanvasTemplate('notes', notes)
    expect(nodes).toHaveLength(3)
    expect(nodes.map((node) => node.noteId)).toEqual(['n1', 'n2', 'n3'])
    expect(nodes.map((node) => node.text)).toEqual(['甲', '乙', '丙'])
    expect(edges).toHaveLength(2)
  })

  it('没有笔记时「画布 × 笔记」不生成节点', () => {
    const { nodes, edges } = buildCanvasTemplate('notes', [])
    expect(nodes).toHaveLength(0)
    expect(edges).toHaveLength(0)
  })
})
