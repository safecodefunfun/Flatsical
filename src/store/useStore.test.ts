import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore'
import { createSeedData } from '../lib/seed'
import type { VaultData } from '../types'

beforeEach(() => {
  useStore.getState().replaceData(createSeedData())
})

describe('统一状态：画布与笔记', () => {
  it('添加节点后可撤销与重做', () => {
    const initial = useStore.getState()
    const canvasId = initial.activeCanvasId
    const before = initial.data.canvases.find((canvas) => canvas.id === canvasId)!.nodes.length

    const added = initial.addNodeAt('rounded', { x: 300, y: 300 })
    expect(added).not.toBeNull()
    expect(
      useStore.getState().data.canvases.find((canvas) => canvas.id === canvasId)!.nodes.length,
    ).toBe(before + 1)
    expect(useStore.getState().selectedNodeIds).toEqual([added!.nodeId])

    useStore.getState().undo(canvasId)
    expect(
      useStore.getState().data.canvases.find((canvas) => canvas.id === canvasId)!.nodes.length,
    ).toBe(before)

    useStore.getState().redo(canvasId)
    expect(
      useStore.getState().data.canvases.find((canvas) => canvas.id === canvasId)!.nodes.length,
    ).toBe(before + 1)
  })

  it('拖动记录历史，撤销恢复坐标', () => {
    const canvasId = useStore.getState().activeCanvasId
    const nodeId = 'node-hero'
    useStore.getState().pushHistory(canvasId)
    useStore.getState().moveNodes([{ id: nodeId, x: 500, y: 500 }])
    let node = useStore
      .getState()
      .data.canvases.find((canvas) => canvas.id === canvasId)!
      .nodes.find((item) => item.id === nodeId)!
    expect(node.x).toBe(500)
    useStore.getState().undo(canvasId)
    node = useStore
      .getState()
      .data.canvases.find((canvas) => canvas.id === canvasId)!
      .nodes.find((item) => item.id === nodeId)!
    expect(node.x).toBe(80)
    expect(node.y).toBe(170)
  })

  it('删除节点同时删除相连的连线，可撤销', () => {
    const canvasId = useStore.getState().activeCanvasId
    useStore.getState().selectNodes(['node-hero'])
    useStore.getState().deleteSelected()
    let canvas = useStore.getState().data.canvases.find((item) => item.id === canvasId)!
    expect(canvas.nodes.some((node) => node.id === 'node-hero')).toBe(false)
    expect(canvas.edges).toHaveLength(0)
    useStore.getState().undo(canvasId)
    canvas = useStore.getState().data.canvases.find((item) => item.id === canvasId)!
    expect(canvas.nodes).toHaveLength(4)
    expect(canvas.edges).toHaveLength(2)
  })

  it('复制选中节点会偏移并保留组内连线', () => {
    const canvasId = useStore.getState().activeCanvasId
    useStore.getState().selectNodes(['node-hero'])
    useStore.getState().duplicateSelected()
    const canvas = useStore.getState().data.canvases.find((item) => item.id === canvasId)!
    expect(canvas.nodes).toHaveLength(5)
    const cloneId = useStore.getState().selectedNodeIds[0]
    expect(cloneId).not.toBe('node-hero')
    const clone = canvas.nodes.find((node) => node.id === cloneId)!
    expect(clone.x).toBe(108)
    expect(clone.y).toBe(198)
  })

  it('连线去重并拒绝自环', () => {
    const state = useStore.getState()
    expect(
      state.addEdge(
        { nodeId: 'node-hero', anchor: 'top' },
        { nodeId: 'node-hero', anchor: 'left' },
      ),
    ).toBe(false)
    expect(
      state.addEdge(
        { nodeId: 'node-hero', anchor: 'top' },
        { nodeId: 'node-canvas', anchor: 'left' },
      ),
    ).toBe(false)
    expect(
      state.addEdge(
        { nodeId: 'node-canvas', anchor: 'bottom' },
        { nodeId: 'node-knowledge', anchor: 'top' },
      ),
    ).toBe(true)
    const canvas = useStore.getState().data.canvases[0]
    expect(canvas.edges).toHaveLength(3)
  })

  it('为画布节点创建笔记并保持关联', () => {
    const state = useStore.getState()
    const noteCount = state.data.notes.length
    const noteId = state.createNoteForNode('node-tip')
    expect(noteId).toBeTruthy()
    expect(useStore.getState().data.notes).toHaveLength(noteCount + 1)
    const canvas = useStore.getState().data.canvases[0]
    const node = canvas.nodes.find((item) => item.id === 'node-tip')!
    expect(node.noteId).toBe(noteId)
    expect(useStore.getState().view).toBe('canvas')
  })

  it('把笔记添加到画布会创建关联节点', () => {
    const state = useStore.getState()
    const before = state.data.canvases[0].nodes.length
    const nodeId = state.addNoteToCanvas('note-welcome')
    expect(nodeId).toBeTruthy()
    const canvas = useStore.getState().data.canvases[0]
    expect(canvas.nodes).toHaveLength(before + 1)
    expect(canvas.nodes.find((node) => node.id === nodeId)!.noteId).toBe('note-welcome')
    expect(useStore.getState().view).toBe('canvas')
  })

  it('删除笔记会清除画布节点上的关联', () => {
    const state = useStore.getState()
    state.deleteNote('note-welcome')
    const canvas = useStore.getState().data.canvases[0]
    expect(canvas.nodes.find((node) => node.id === 'node-hero')!.noteId).toBeNull()
  })

  it('合并导入不会覆盖同 id 数据', () => {
    const imported: VaultData = {
      version: 1,
      folders: [],
      canvases: [],
      notes: [
        {
          id: 'note-imported',
          title: '导入的笔记',
          content: '[[欢迎使用 Flatsical]]',
          folderId: null,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }
    const before = useStore.getState().data.notes.length
    useStore.getState().mergeData(imported)
    expect(useStore.getState().data.notes).toHaveLength(before + 1)
    useStore.getState().mergeData(imported)
    expect(useStore.getState().data.notes).toHaveLength(before + 1)
  })
})
